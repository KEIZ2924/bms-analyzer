"""Standalone LR2-tolerant 7K BMS V4.1 parser + LR2 gauge parameters (zero external deps)."""

from __future__ import annotations

import math
import re
from pathlib import Path
from typing import Any

ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
ALPHABET_IDX = {ch: i for i, ch in enumerate(ALPHABET)}
LANE_CHARS = "12345896"
MIN_REAL_LN_US = 50_000
MARATHON_US = 1_200_000_000

_LEADING_NUM_RE = re.compile(r"^[ \t\r\n\v\f]*(-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)")
_CHANNEL_RE = re.compile(r"^[0-9A-Za-z]*$")


def gauge_parameters(n: int, total: float | None) -> dict[str, float]:
    if n <= 0:
        raise ValueError("notes")
    if total is None:
        total = 160.0 + 0.16 * (n + min(200, max(0, n - 400)))
    if total < 0:
        raise ValueError("total")
    mul = next(
        v
        for k, v in (
            (240, 1.0), (230, 1.11), (210, 1.25), (200, 1.5), (180, 1.666),
            (160, 2.0), (150, 2.5), (130, 3.333), (120, 5.0), (0, 10.0),
        )
        if total >= k
    )
    short = (
        1.0
        if n >= 1000
        else next(
            a + (hi - n) * s
            for lo, hi, a, s in (
                (500, 1000, 1.0, 0.002), (250, 500, 2.0, 0.004), (125, 250, 3.0, 0.008),
                (60, 125, 4.0, 1.0 / 65.0), (30, 60, 5.0, 1.0 / 15.0), (20, 30, 8.0, 0.2), (0, 20, 10.0, 0.0),
            )
            if n >= lo
        )
    )
    return {
        "total_used": float(total),
        "easy_pg": 1.2 * total / n,
        "normal_pg": total / n,
        "hard_pg": 0.1,
        "hard_damage": float(max(mul, short)),
    }


def decode_bytes(raw: bytes) -> str:
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw[3:].decode("utf-8", "replace")
    if raw.startswith(b"\xff\xfe"):
        return raw[2:].decode("utf-16-le", "replace")
    if raw.startswith(b"\xfe\xff"):
        return raw[2:].decode("utf-16-be", "replace")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        pass
    text = raw.decode("cp932", "replace")
    if "\ufffd" not in text:
        return text
    try:
        return raw.decode("mbcs", "replace")
    except LookupError:
        return text


def parse_leading_number(text: str) -> float | None:
    m = _LEADING_NUM_RE.match(text)
    if not m:
        return None
    try:
        v = float(m.group(1))
    except ValueError:
        return None
    return v if math.isfinite(v) else None


def ident_to_int(token: str, base: int) -> int:
    if len(token) != 2:
        return 0
    if base == 62:
        a = ALPHABET_IDX.get(token[0])
        b = ALPHABET_IDX.get(token[1])
        return a * 62 + b if (a is not None and b is not None) else 0
    try:
        return int(token, 36)
    except ValueError:
        return 0


def _is_channel_char(c: str) -> bool:
    o = ord(c)
    return (48 <= o <= 57) or (65 <= o <= 90) or (97 <= o <= 122)


def _match_main_data(line: str) -> tuple[int, str, str] | None:
    if len(line) < 8 or line[0] != "#":
        return None
    if not (line[1:4].isascii() and line[1:4].isdigit()):
        return None
    if not (_is_channel_char(line[4]) and _is_channel_char(line[5])):
        return None
    if line[6] != ":":
        return None
    return int(line[1:4]), line[4:6].upper(), line[7:]


def _find_header_sep(line: str) -> int:
    for i, c in enumerate(line):
        if c in " \t\r:":
            return i
    return -1


def parse_v41(raw: bytes, *, path: str | Path | None = None) -> tuple[dict[str, Any], list[list[int]]]:
    if path is not None and str(path).lower().endswith(".pms"):
        raise ValueError("PMS (9K) charts are not supported")
    if not raw:
        raise ValueError("empty")

    text = decode_bytes(raw)
    headers: list[tuple[str, str]] = []
    objects: list[tuple[int, float, str, str]] = []
    bars = [1.0] * 1001
    base = 36
    ln_type = 1

    has_random = False
    has_mines = False
    quirks: set[str] = set()

    if_stack: list[int] = []
    switch_taken: list[int] = []
    switch_active: list[int] = []
    skip_count = 0

    for line in text.split("\n"):
        if not line or line[0] != "#":
            continue
        matched = _match_main_data(line)
        if matched is None:
            sep = _find_header_sep(line)
            name = line[1:] if sep < 0 else line[1:sep]
            key = name.upper()
            val = "" if sep < 0 else line[sep + 1 :].strip(" \t\r\n\v\f")

            if key == "IF":
                has_random = True
                branch = parse_leading_number(val)
                take = (skip_count == 0) and (branch is None or int(branch) <= 1)
                if_stack.append(1 if take else 0)
                if not take:
                    skip_count += 1
                continue
            if key in ("ELSEIF", "ELSE"):
                has_random = True
                if if_stack and if_stack[-1] == 1:
                    if_stack[-1] = 0
                    skip_count += 1
                continue
            if key == "ENDIF":
                if if_stack:
                    if if_stack[-1] == 0:
                        skip_count -= 1
                    if_stack.pop()
                continue
            if key in ("SWITCH", "SETSWITCH"):
                has_random = True
                switch_taken.append(0)
                switch_active.append(0)
                continue
            if key in ("CASE", "DEF"):
                if switch_active:
                    if switch_active[-1] == 0:
                        if switch_taken[-1] == 0 and skip_count == 0:
                            switch_taken[-1] = 1
                            switch_active[-1] = 1
                        else:
                            skip_count += 1
                            switch_active[-1] = 2
                    elif switch_active[-1] == 1:
                        switch_active[-1] = 2
                        skip_count += 1
                continue
            if key == "SKIP":
                if switch_active and switch_active[-1] == 1:
                    switch_active[-1] = 2
                    skip_count += 1
                continue
            if key == "ENDSW":
                if switch_active:
                    if switch_active[-1] == 2:
                        skip_count -= 1
                    switch_active.pop()
                    switch_taken.pop()
                continue
            if key in ("RANDOM", "SETRANDOM", "ENDRANDOM"):
                has_random = True
                continue

            if skip_count > 0 or sep < 0:
                continue
            if key == "BASE":
                bval = parse_leading_number(val)
                if bval is None or int(bval) not in (16, 36, 62):
                    raise ValueError("base")
                if int(bval) == 16:
                    quirks.add("base16")
                base = 62 if int(bval) == 62 else 36
            elif key == "LNTYPE":
                tval = parse_leading_number(val)
                if tval is not None and int(tval) == 2:
                    ln_type = 2
                    quirks.add("lntype2")
                else:
                    ln_type = 1
            headers.append((name, val))
            continue

        if skip_count > 0:
            continue
        bar, ch, data = matched
        data = data.strip(" \t\r\n\v\f")
        if ch == "02":
            meter = parse_leading_number(data)
            if meter is not None and meter > 0.0:
                bars[bar] = meter
            else:
                quirks.add("bad_meter")
            continue
        if ch[0] in ("2", "6"):
            if data.strip("0"):
                raise ValueError("DP (14K) charts are not supported")
            continue
        is_1p_mine = (ch[0] == "D") and (ch[1] in LANE_CHARS)
        if ch[0] in ("D", "E"):
            if data.strip("0"):
                has_mines = True
            if not is_1p_mine:
                continue
        elif ch not in ("03", "08", "09") and not (ch[0] in ("1", "5") and ch[1] in LANE_CHARS):
            continue
        if not _CHANNEL_RE.match(data):
            quirks.add("bad_data_line")
            continue
        usable = len(data) & ~1
        if usable == 0:
            continue
        if len(data) != usable:
            quirks.add("odd_data_len")
        keep_zero = ln_type == 2 and ch[0] == "5"
        for i in range(0, usable, 2):
            tok = data[i : i + 2]
            if not keep_zero and tok == "00":
                continue
            objects.append((bar, float(i) / usable, ch, tok))

    def ident(s: str) -> str:
        return s if base == 62 else s.upper()

    header: dict[str, str] = {}
    for name, value in headers:
        key = name.upper()
        if (len(key) == 5 and (key.startswith("BPM") or key.startswith("WAV"))) or (
            len(key) == 6 and key.startswith("STOP")
        ):
            key = key[:-2] + ident(name[-2:])
        header[key] = value

    ln_obj = ident(header.get("LNOBJ", ""))

    def get_num(key: str, fallback: float) -> float:
        raw_v = header.get(key)
        if raw_v is None:
            return fallback
        v = parse_leading_number(raw_v)
        return v if v is not None else fallback

    rank_val = get_num("RANK", 2.0)
    total_val = get_num("TOTAL", 0.0)
    bpm = get_num("BPM", 0.0)
    if bpm < 0.0:
        bpm = -bpm
        quirks.add("neg_bpm")

    objects.sort(key=lambda o: (o[0], o[1], o[2] == "09", o[2]))

    scales = list(bars)
    acc = 0.0
    for idx in range(len(bars)):
        nxt = acc + bars[idx]
        bars[idx] = acc
        acc = nxt

    last = [-1] * 8
    hold = [-1] * 8
    tick = 0.0
    ms = 0.0
    out_bpm = 0.0
    changes = 0
    silent = 0
    notes: list[list[int]] = []
    bpm_tl: list[tuple[int, float]] = []
    stops: list[tuple[int, float]] = []
    mines: list[tuple[int, int, float]] = []

    if bpm > 0.0:
        bpm_tl.append((0, bpm))

    for bar, frac, ch, raw_tok in objects:
        v = ident(raw_tok)
        at = bars[bar] + frac * scales[bar]
        if bpm <= 0.0 and (at != 0.0 or ch not in ("03", "08")):
            bpm = 130.0
            quirks.add("default_bpm")
            bpm_tl.append((int(round(ms * 1000.0)), bpm))
        if bpm > 0.0:
            ms += (at - tick) * 240000.0 / bpm
        tick = at
        if not math.isfinite(ms) or ms < 0.0 or ms > 1e10:
            raise ValueError("time")
        if not out_bpm:
            out_bpm = bpm

        if ch in ("03", "08"):
            next_bpm = 0.0
            if ch == "03":
                try:
                    hv = int(v, 16)
                    if hv > 0:
                        next_bpm = float(hv)
                except ValueError:
                    pass
            else:
                next_bpm = get_num("BPM" + v, 0.0)
                if next_bpm < 0.0:
                    next_bpm = -next_bpm
                    quirks.add("neg_bpm")
            if next_bpm > 0.0:
                bpm = next_bpm
                if not out_bpm:
                    out_bpm = bpm
                changes += 1
                bpm_tl.append((int(round(ms * 1000.0)), bpm))
            continue

        if ch == "09":
            stop = get_num("STOP" + v, 0.0)
            if stop > 0.0:
                dur_ms = stop * 240000.0 / (192.0 * bpm)
                stops.append((int(round(ms * 1000.0)), min(30_000.0, dur_ms)))
                ms += dur_ms
                changes += 1
            continue

        if ch[0] == "D":
            lane = LANE_CHARS.index(ch[1])
            us = int(round(ms * 1000.0))
            try:
                dmg = min(100.0, int(v, 36) * 0.5)
            except ValueError:
                dmg = 5.0
            mines.append((us, lane, dmg))
            continue

        lane = LANE_CHARS.index(ch[1])
        us = int(round(ms * 1000.0))

        if ln_type == 2 and ch[0] == "5":
            if v == "00":
                if hold[lane] >= 0 and us > notes[hold[lane]][0]:
                    notes[hold[lane]][2] = us
                    hold[lane] = -1
                continue
            if hold[lane] >= 0:
                continue
            if last[lane] >= 0 and notes[last[lane]][0] == us and not notes[last[lane]][2]:
                hold[lane] = last[lane]
                continue
            if last[lane] >= 0 and max(notes[last[lane]][0], notes[last[lane]][2]) >= us:
                continue
            has_wav = ("WAV" + v) in header
            if not has_wav:
                silent += 1
            last[lane] = len(notes)
            hold[lane] = last[lane]
            notes.append([us, lane, 0, ident_to_int(v, base) if has_wav else 0])
            continue

        if (ch[0] == "5" and hold[lane] >= 0) or (ch[0] == "1" and ln_obj and v == ln_obj):
            j = last[lane]
            if j < 0 or notes[j][2] or us <= notes[j][0] or (ch[0] == "1" and hold[lane] >= 0):
                quirks.add("orphan_ln")
                continue
            notes[j][2] = us
            hold[lane] = -1
            continue

        if ch[0] == "5" and hold[lane] < 0 and last[lane] >= 0 and notes[last[lane]][0] == us and not notes[last[lane]][2]:
            hold[lane] = last[lane]
            quirks.add("shared_ln_head")
            continue

        if hold[lane] >= 0:
            quirks.add("tap_inside_ln")
            continue

        if last[lane] >= 0:
            prev_end = max(notes[last[lane]][0], notes[last[lane]][2])
            if us < prev_end or (us == prev_end and notes[last[lane]][0] == us):
                quirks.add("collision_dedup")
                continue

        has_wav = ("WAV" + v) in header
        if not has_wav:
            silent += 1
        last[lane] = len(notes)
        if ch[0] == "5":
            hold[lane] = last[lane]
        notes.append([us, lane, 0, ident_to_int(v, base) if has_wav else 0])

    if any(h >= 0 for h in hold):
        quirks.add("open_ln")
    if len(notes) < 10:
        raise ValueError("too short")
    notes.sort(key=lambda e: (e[0], e[1]))
    if not any(e[1] in (5, 6) for e in notes):
        raise ValueError("no 7K lanes")

    duration_us = notes[-1][0] - notes[0][0]
    if duration_us <= 0:
        raise ValueError("duration")

    raw_ln = micro_ln = effective_ln = scratch = 0
    start_us = notes[0][0]
    right_us = start_us
    covered_us = 0
    for us, lane, end_us, _ in notes:
        if lane == 7:
            scratch += 1
        if end_us:
            if end_us <= us:
                raise ValueError("invalid LN")
            raw_ln += 1
            if end_us - us >= MIN_REAL_LN_US:
                effective_ln += 1
                if end_us > right_us:
                    covered_us += end_us - max(right_us, us)
                    right_us = end_us
            else:
                micro_ln += 1

    n_notes = len(notes)
    ln_ratio = effective_ln / n_notes
    span_us = max(right_us, notes[-1][0]) - start_us
    ln_coverage = (covered_us / span_us) if (effective_ln and span_us > 0) else 0.0
    scratch_ratio = scratch / n_notes
    is_marathon = duration_us >= MARATHON_US

    raw_title = header.get("TITLE", "")
    raw_sub = header.get("SUBTITLE", "")
    raw_artist = header.get("ARTIST", "")
    raw_subart = header.get("SUBARTIST", "")
    if not bpm_tl:
        bpm_tl = [(0, out_bpm if out_bpm > 0 else 130.0)]

    meta = {
        "title": raw_title or (Path(path).name if path else "(Untitled)"),
        "subtitle": raw_sub,
        "artist": (f"{raw_artist} / {raw_subart}".strip(" /")) if raw_subart else raw_artist,
        "base": base,
        "lntype": ln_type,
        "bpm": out_bpm,
        "changes": changes,
        "notes": n_notes,
        "scratch": scratch,
        "scratch_ratio": scratch_ratio,
        "silent": silent,
        "raw_ln": raw_ln,
        "micro_ln": micro_ln,
        "effective_ln": effective_ln,
        "ln_ratio": ln_ratio,
        "ln_coverage": ln_coverage,
        "duration_us": duration_us,
        "is_marathon": is_marathon,
        "total": total_val if total_val > 0 else None,
        "rank": rank_val,
        "has_random": has_random,
        "has_mines": has_mines,
        "quirks": sorted(quirks),
        "gimmicks": {
            "bpm_tl": bpm_tl,
            "stops": stops,
            "mines": mines,
            "has_neg_bpm": "neg_bpm" in quirks,
        },
    }
    return meta, notes
