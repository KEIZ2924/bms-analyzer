"""Rebuild lossless table level labels (`tv`) in data/charts.json from song.db `playlist_entry.folder`.

Fixes missing suffixes (`10-`, `10+`, `0-`, `★★4?`, `隔離`, `?`, `???`, `提案`, `地力`, `BEGINNER`,
`DELAYMASTER`, `重発狂`, `◆`, `◎`, `鷺`, etc.) and wrong numeric fallbacks (`joverjoy`, `flora`,
`DELAY Training`) caused by reading only `playlist_entry.level`.

Strictly preserves all V4.1 scores, flags (including updated VIBRO), metadata, and chart order.
Read-only against song.db (`mode=ro`).

Usage:
    python -B tools/refresh-table-tags.py           # dry-run audit only
    python -B tools/refresh-table-tags.py --write   # rewrite data/charts.json in place
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHARTS_JSON = ROOT / "data" / "charts.json"
DEFAULT_SONG_DB = Path(r"E:\_BMS_\_OpenLR2_\LR2files\Database\song.db")

# Exact mapping from web catalog table key -> song.db playlist_id
KEY_TO_PID = {
    "st": 74, "sl": 78, "sr": 93, "dy": 81, "ins": 66,
    "oj": 31, "oj3": 39, "oj_old": 32, "oj_iso": 33, "oj3_iso": 40,
    "st_sub": 76, "sr_sub": 96, "dy_sub": 85, "so": 75, "sn": 77,
    "ng": 29, "mod": 73, "sol": 51, "sing": 52, "wei": 95,
    "exo": 27, "flora": 82, "ham": 92, "ln": 30, "vibro": 67,
    "ude": 84, "gachi": 55, "dl": 83, "dl_tr": 59, "scr": 68,
    "sb": 53, "randa": 87, "kuse": 61, "manji": 88, "manji_old": 91,
    "jov": 54, "c_ins": 50, "akai": 23, "gekkou": 48, "witch": 45,
    "tyrcs": 46, "monsta": 47, "db": 62, "su": 71,
}


def _decode_lr2_text(b: bytes) -> str:
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        try:
            return b.decode("cp932")
        except UnicodeDecodeError:
            return b.decode("utf-8", errors="replace")


def fmt_folder_tag(pid: int, sym: str, folder: str | None, lvl: str | None) -> str:
    # Stella Uploader (71): folder is upload month ("2025/08"), not a difficulty tier -> keep concise "sU".
    if pid == 71:
        return sym

    f = (folder or "").strip().replace("？", "?")
    if f:
        if pid == 33:  # oj_iso: "★★6" -> "★★隔6"
            return sym + f[2:] if f.startswith("★★") else f"{sym}{f}"
        if pid == 40:  # oj3_iso: "★★隔離5" -> "★★隔5"
            if f.startswith("★★隔離"):
                return sym + f[4:]
            return sym + f[2:] if f.startswith("★★") else f"{sym}{f}"
        if pid == 76:  # st_sub: "st(sub)1" -> "st(s)1"
            return sym + f[7:] if f.startswith("st(sub)") else (f if f.startswith(sym) else f"{sym}{f}")
        if pid == 96:  # sr_sub: "sr10" -> "sr(s)10"
            return sym + f[2:] if f.startswith("sr") and not f.startswith("sr(s)") else (f if f.startswith(sym) else f"{sym}{f}")
        if pid == 85:  # dy_sub: "dy(sub)0", "dy(sub)?" -> "dy(s)0", "dy(s)?"
            return sym + f[7:] if f.startswith("dy(sub)") else (f if f.startswith(sym) else f"{sym}{f}")
        if pid == 51:  # sol: "Solomon25", "Solomon提案" -> "✡25", "✡提案"
            return sym + f[7:] if f.startswith("Solomon") else (f if f.startswith(sym) else f"{sym}{f}")
        if pid == 83:  # dl: "*dl10", "*dl BEGINNER", "*subdl5", "*sub dl0", "*保留", "*査定中"
            s = f.lstrip("*").strip()
            if s.startswith("sub dl"):
                return f"dl(s){s[6:].strip()}"
            if s.startswith("subdl"):
                rest = s[5:].strip()
                return f"dl(s){rest}" if (rest and rest[0] in "-0123456789") else f"dl(s) {rest}".strip()
            if s.startswith("dl"):
                return s
            return f"dl{s}"
        if pid == 59:  # dl_tr: "速い 24", "速い ?" -> "速24", "速?"
            if f.startswith("速い"):
                return sym + f[2:].strip()
            return f if f.startswith(sym) else f"{sym}{f}"
        if pid == 87:  # randa: "*乱打4", "*sub乱打4", "*重発狂2", "*sub重発狂2", "*保留", "*査定中"
            s = f.lstrip("*").strip()
            if s.startswith("sub乱打"):
                return f"乱打(s){s[5:]}"
            if s.startswith("sub重発狂"):
                return f"重発狂(s){s[6:]}"
            if s.startswith("乱打") or s.startswith("重発狂"):
                return s
            return f"乱打{s}"
        if pid == 91:  # manji_old: "Lv-1", "Lv0" -> "旧卍-1", "旧卍0"
            return sym + f[2:].strip() if f.startswith("Lv") else (f if f.startswith(sym) else f"{sym}{f}")
        if pid == 23:  # akai: "LEVEL 22", "LEVEL ◎" -> "赤22", "赤◎"
            return sym + f[5:].strip() if f.startswith("LEVEL") else (f if f.startswith(sym) else f"{sym}{f}")
        if pid == 45:  # witch: "魔st10", "魔st◆18" -> "魔10", "魔◆18"
            return sym + f[3:] if f.startswith("魔st") else (f if f.startswith(sym) else f"{sym}{f}")
        return f if f.startswith(sym) else f"{sym}{f}"

    s = ("" if lvl is None else str(lvl)).strip()
    if s.endswith(".0"):
        s = s[:-2]
    if not s or s.lower() == "none":
        return sym
    return s if s.startswith(sym) else f"{sym}{s}"


_PURE_NUM_RE = re.compile(r"^(-?\d+(?:\.\d+)?)([+-])?$")
_ANY_NUM_RE = re.compile(r"(-?\d+(?:\.\d+)?)")


def _tag_rank(tag: str, sym: str) -> tuple[int, float, str]:
    """Deterministic tie-breaker when a chart appears in multiple folders of the same playlist.
    Higher tuple wins: pure main tier (2) > sub/special numeric (1) > named/tentative (0) > bare sym (-1).
    """
    if not tag or tag == sym:
        return (-1, -1e9, "")
    rest = tag[len(sym):].strip() if sym and tag.startswith(sym) else tag.strip()
    m = _PURE_NUM_RE.match(rest)
    if m:
        num = float(m.group(1))
        if m.group(2) == "+":
            num += 0.5
        elif m.group(2) == "-":
            num -= 0.25
        return (2, num, rest)
    m2 = _ANY_NUM_RE.search(rest)
    if m2:
        return (1, float(m2.group(1)), rest)
    return (0, 0.0, rest)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--song-db", type=Path, default=DEFAULT_SONG_DB)
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()

    payload = json.loads(CHARTS_JSON.read_text(encoding="utf-8"))
    tables = payload["tables"]
    tid_to_pid = {}
    tid_to_sym = {}
    for t in tables:
        tid = t["id"]
        tid_to_pid[tid] = KEY_TO_PID[t["key"]]
        tid_to_sym[tid] = t["sym"]
    pid_to_sym = {KEY_TO_PID[t["key"]]: t["sym"] for t in tables}
    pids = list(pid_to_sym.keys())

    con = sqlite3.connect(f"file:{args.song_db}?mode=ro", uri=True)
    con.text_factory = _decode_lr2_text
    ph = ",".join("?" * len(pids))
    best_tag: dict[tuple[int, str], str] = {}
    for pid, md5, folder, lvl in con.execute(
        f"SELECT playlist_id, md5, folder, level FROM playlist_entry WHERE playlist_id IN ({ph}) AND COALESCE(is_removed,0)=0 AND md5 IS NOT NULL",
        pids,
    ):
        ml = md5.lower()
        sym = pid_to_sym[pid]
        tag = fmt_folder_tag(pid, sym, folder, lvl)
        key = (pid, ml)
        prev = best_tag.get(key)
        if prev is None or _tag_rank(tag, sym) > _tag_rank(prev, sym):
            best_tag[key] = tag
    con.close()

    changed_charts = 0
    changed_tags = 0
    per_table_changes: dict[str, Counter] = defaultdict(Counter)
    bare_before = Counter()
    bare_after = Counter()

    for c in payload["charts"]:
        h = c["h"]
        tb = c["tb"]
        old_tv = c["tv"]
        new_tv = []
        dirty = False
        for i, tid in enumerate(tb):
            pid = tid_to_pid[tid]
            sym = tid_to_sym[tid]
            old_t = old_tv[i] if i < len(old_tv) else sym
            new_t = best_tag.get((pid, h), old_t)
            if old_t == sym:
                bare_before[tables[tid]["key"]] += 1
            if new_t == sym:
                bare_after[tables[tid]["key"]] += 1
            if new_t != old_t:
                dirty = True
                changed_tags += 1
                per_table_changes[tables[tid]["key"]][(old_t, new_t)] += 1
            new_tv.append(new_t)
        if dirty:
            changed_charts += 1
            c["tv"] = new_tv

    print(f"Charts updated: {changed_charts:,} / {len(payload['charts']):,} | Total tag entries updated: {changed_tags:,}")
    print("\nPer-table summary (bare sym count before -> after, top transitions):")
    for t in tables:
        k = t["key"]
        if k in per_table_changes or bare_before[k] != bare_after[k]:
            tot_c = sum(per_table_changes[k].values())
            top = ", ".join(f"{a}->{b}({n})" for (a, b), n in per_table_changes[k].most_common(6))
            print(f"  {k:9s} ({t['sym']:5s}): {tot_c:5d} changed | bare {bare_before[k]:4d}->{bare_after[k]:4d} | {top}")

    # Check any remaining bare tags (excluding sU)
    rem_bare = {k: v for k, v in bare_after.items() if k != "su" and v > 0}
    print("\nRemaining bare tags (excluding sU):", rem_bare)

    if args.write:
        text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        CHARTS_JSON.write_text(text, encoding="utf-8")
        print(f"\n[WRITE] Updated {CHARTS_JSON} ({len(text)/1024/1024:.2f} MiB)")
    else:
        print("\n[DRY-RUN] Re-run with --write to update data/charts.json.")


if __name__ == "__main__":
    main()
