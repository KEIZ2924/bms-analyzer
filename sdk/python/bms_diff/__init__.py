"""BMS Difficulty Model V4.2 — Pure-NumPy Python SDK (zero PyTorch required)."""

from __future__ import annotations

import hashlib
import json
import math
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np

from .features import (
    EVT_COMMON_LOG_MASK,
    EVT_FULL_LOG_MASK,
    SEC_COMMON_LOG_MASK,
    SEC_FULL_LOG_MASK,
    apply_transform,
    extract_chart_v4,
)
from .model import V41NumpyEnsemble
from .parser import parse_v41

DEFAULT_WEIGHTS = Path(__file__).resolve().parents[3] / "models" / "v42_weights.bin"
DEFAULT_MANIFEST_URL = "https://keiz2924.github.io/bms-analyzer/models/latest-v42.json"


def fmt_level(y: float | None) -> str:
    if y is None or not math.isfinite(y):
        return "—"
    if y >= -0.005:
        return f"st{max(0.0, y):.2f}"
    if y >= -13.005:
        return f"sl{max(0.0, y + 13.0):.2f}"
    return f"sr{y + 26.0:.2f}"


def sha256_file(path: str | Path) -> str:
    h = hashlib.sha256()
    h.update(Path(path).read_bytes())
    return h.hexdigest()


def _build_tags(meta: dict[str, Any], diag: dict[str, Any], bpm_span: float, stops: int, mines: int) -> list[str]:
    lnr = float(meta.get("ln_ratio", 0.0))
    lnc = float(meta.get("ln_coverage", 0.0))
    scr = float(meta.get("scratch_ratio", 0.0))
    vbf = float(diag.get("vib_frac", 0.0))
    rat = float(diag.get("ratio", 0.0))
    rnk = int(round(float(meta["rank"]))) if meta.get("rank") is not None else 2
    tags = []
    if lnr >= 0.20 or lnc >= 0.40:
        tags.append("FullLN" if lnr >= 0.60 else "LN")
    elif lnr >= 0.05 or lnc >= 0.15:
        tags.append("MixLN")
    if scr >= 0.15:
        tags.append("SCR")
    if vbf >= 0.12:
        tags.append("VIBRO")
    if rnk <= 1:
        tags.append(f"R{rnk}")
    if rat < 0.14:
        tags.append("LowTOT")
    elif rat > 0.45:
        tags.append("HiTOT")
    if bpm_span >= 0.40 or stops >= 5:
        tags.append("SOFLAN")
    if mines >= 20:
        tags.append("MINE")
    return tags


class BmsDiffAnalyzer:
    """High-level 7K BMS EASY + LR2 HARD analyzer backed by V41NumpyEnsemble."""

    def __init__(self, weights_path: str | Path = DEFAULT_WEIGHTS):
        self.weights_path = Path(weights_path)
        self.ensemble = V41NumpyEnsemble(self.weights_path)
        self.version = self.ensemble.version

    def analyze_bytes(self, raw: bytes, filename: str = "") -> dict[str, Any]:
        md5 = hashlib.md5(raw).hexdigest()
        meta, notes = parse_v41(raw, path=filename or None)
        if meta.get("is_marathon"):
            raise ValueError("Marathon chart (>=20 min) is not supported")

        patterns = None
        sc, sf = SEC_COMMON_LOG_MASK, SEC_FULL_LOG_MASK
        ec_mask, ef_mask = EVT_COMMON_LOG_MASK, EVT_FULL_LOG_MASK
        if self.version == "v42":
            from .patterns_v42 import _analyze_v42_patterns, SEC_LOG, EVT_LOG
            a = np.asarray(notes, dtype=np.int64)
            patterns = _analyze_v42_patterns(a[:, 0], a[:, 1])
            sc = np.r_[sc, SEC_LOG]
            sf = np.r_[sc, sf[len(SEC_COMMON_LOG_MASK):]]
            ec_mask = np.r_[ec_mask, EVT_LOG]
            ef_mask = np.r_[ec_mask, ef_mask[len(EVT_COMMON_LOG_MASK):]]
        elif self.version != "v41":
            raise ValueError(f"Unsupported feature layout {self.version}")

        phases = [extract_chart_v4(notes, meta, offset=o, skip_evt_glob=o != 0, patterns=patterns)
                  for o in (0.0, 0.25, 0.50, 0.75)]
        f0 = phases[0]
        sc_phases = [apply_transform(x["sec_common"], sc) for x in phases]
        sf_phases = [apply_transform(np.column_stack([x["sec_common"], x["sec_easy"]]), sf) for x in phases]
        ec = apply_transform(f0["evt_common"], ec_mask)
        ef = apply_transform(np.column_stack([f0["evt_common"], f0["evt_easy"]]), ef_mask)
        gc = f0["glob_common"].astype(np.float32)
        gf = np.concatenate([f0["glob_common"], f0["glob_easy"]], axis=0).astype(np.float32)

        easy_raw, hard_raw = self.ensemble.predict(sc_phases, sf_phases, ec, ef, gc, gf)
        easy = round(easy_raw, 2)
        hard = round(hard_raw, 2)
        he = round(hard - easy, 2)

        gim = meta.get("gimmicks") or {}
        btl = [float(x[1]) for x in (gim.get("bpm_tl") or []) if x[1] and x[1] > 0]
        min_bpm = round(min(btl), 1) if btl else round(float(meta.get("bpm") or 0), 1)
        max_bpm = round(max(btl), 1) if btl else min_bpm
        stops = len(gim.get("stops") or [])
        mines = len(gim.get("mines") or [])
        bpm_span = float(gc[48])
        diag = f0["diag"]
        rnk = int(round(float(meta["rank"]))) if meta.get("rank") is not None else 2

        return {
            "md5": md5,
            "file": filename or None,
            "title": meta["title"],
            "subtitle": meta.get("subtitle", ""),
            "artist": meta.get("artist", ""),
            "easy": easy,
            "hard": hard,
            "he": he,
            "easyLabel": fmt_level(easy),
            "hardLabel": fmt_level(hard),
            "notes": int(meta["notes"]),
            "durationSec": int(round(float(meta.get("duration_us", 0)) / 1e6)),
            "total": meta.get("total"),
            "ratio": round(float(diag["ratio"]), 3),
            "rank": rnk,
            "minBpm": min_bpm,
            "maxBpm": max_bpm,
            "lnRatio": round(float(meta.get("ln_ratio", 0.0)), 3),
            "lnCoverage": round(float(meta.get("ln_coverage", 0.0)), 3),
            "scratchRatio": round(float(meta.get("scratch_ratio", 0.0)), 3),
            "vibroFrac": round(float(diag["vib_frac"]), 3),
            "stops": stops,
            "mines": mines,
            "tags": _build_tags(meta, diag, bpm_span, stops, mines),
            "modelVersion": self.version,
        }

    def analyze_file(self, path: str | Path) -> dict[str, Any]:
        p = Path(path)
        return self.analyze_bytes(p.read_bytes(), filename=p.name)


def check_model_update(
    weights_path: str | Path = DEFAULT_WEIGHTS,
    manifest_url: str = DEFAULT_MANIFEST_URL,
    timeout: float = 15.0,
) -> dict[str, Any]:
    with urllib.request.urlopen(manifest_url, timeout=timeout) as resp:
        manifest = json.loads(resp.read().decode("utf-8"))
    wp = Path(weights_path)
    local_sha = sha256_file(wp) if wp.exists() else None
    up_to_date = bool(local_sha and manifest.get("sha256") and local_sha.lower() == manifest["sha256"].lower())
    return {"upToDate": up_to_date, "localSha": local_sha, "manifest": manifest}


def update_weights(
    weights_path: str | Path = DEFAULT_WEIGHTS,
    manifest_url: str = DEFAULT_MANIFEST_URL,
    timeout: float = 60.0,
) -> dict[str, Any]:
    info = check_model_update(weights_path, manifest_url, timeout=15.0)
    if info["upToDate"]:
        return {"updated": False, "version": info["manifest"]["latest"], "sha256": info["localSha"]}
    manifest = info["manifest"]
    urls = [u for u in (manifest.get("pages_mirror"), manifest.get("release_url")) if u]
    data = None
    last_err = None
    for u in urls:
        try:
            with urllib.request.urlopen(u, timeout=timeout) as resp:
                data = resp.read()
            break
        except Exception as ex:
            last_err = ex
    if data is None:
        raise RuntimeError(f"Failed to download weights: {last_err}")
    got_sha = hashlib.sha256(data).hexdigest()
    exp_sha = (manifest.get("sha256") or "").lower()
    if exp_sha and got_sha != exp_sha:
        raise RuntimeError(f"SHA-256 mismatch: expected {exp_sha}, got {got_sha}")
    wp = Path(weights_path)
    wp.parent.mkdir(parents=True, exist_ok=True)
    tmp = wp.with_suffix(wp.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(wp)
    return {"updated": True, "version": manifest["latest"], "sha256": got_sha, "bytes": len(data)}


__all__ = [
    "BmsDiffAnalyzer",
    "DEFAULT_MANIFEST_URL",
    "DEFAULT_WEIGHTS",
    "check_model_update",
    "fmt_level",
    "sha256_file",
    "update_weights",
]
