#!/usr/bin/env python3
"""CLI for BMS Difficulty Model V4.1 (pure NumPy, zero PyTorch required).

Usage:
  python sdk/python/bms_diff.py <chart.bms | folder> [...] [--json] [--weights path]
  python sdk/python/bms_diff.py --check-update [--manifest URL]
  python sdk/python/bms_diff.py --update [--weights path] [--manifest URL]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bms_diff import (
    DEFAULT_MANIFEST_URL,
    DEFAULT_WEIGHTS,
    BmsDiffAnalyzer,
    check_model_update,
    update_weights,
)

BMS_EXTS = {".bms", ".bme", ".bml", ".bmx"}


def collect_bms_files(targets: list[str]) -> list[Path]:
    out: list[Path] = []
    for t in targets:
        p = Path(t)
        if p.is_dir():
            for f in sorted(p.rglob("*")):
                if f.is_file() and f.suffix.lower() in BMS_EXTS:
                    out.append(f)
        elif p.is_file() and p.suffix.lower() in BMS_EXTS:
            out.append(p)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="BMS Difficulty V4.1 CLI (EASY + LR2 HARD, pure NumPy)")
    ap.add_argument("targets", nargs="*", help=".bms/.bme/.bml/.bmx files or folders")
    ap.add_argument("--json", action="store_true", dest="as_json", help="Output JSON")
    ap.add_argument("--weights", default=str(DEFAULT_WEIGHTS), help="Path to v41_weights.bin")
    ap.add_argument("--manifest", default=DEFAULT_MANIFEST_URL, help="Update manifest URL")
    ap.add_argument("--check-update", action="store_true", help="Check latest stable release")
    ap.add_argument("--update", action="store_true", help="Download and SHA-256 verify latest stable weights")
    args = ap.parse_args()

    if args.check_update:
        res = check_model_update(args.weights, args.manifest)
        if args.as_json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            m = res["manifest"]
            print(f"Latest stable: v{m['latest']} ({m['released']})")
            print(f"Status: {'UP TO DATE' if res['upToDate'] else 'UPDATE AVAILABLE'}")
            print(f"Remote SHA-256: {m['sha256']}")
            print(f"Local  SHA-256: {res['localSha'] or '(not found)'}")
        return 0

    if args.update:
        res = update_weights(args.weights, args.manifest)
        if args.as_json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        elif res["updated"]:
            print(f"Updated weights to v{res['version']} ({res['bytes']} bytes, sha256={res['sha256']})")
        else:
            print(f"Already up to date (v{res['version']}, sha256={res['sha256']})")
        return 0

    if not args.targets:
        ap.print_help()
        return 1

    analyzer = BmsDiffAnalyzer(args.weights)
    files = collect_bms_files(args.targets)
    results = []
    for f in files:
        try:
            r = analyzer.analyze_file(f)
            results.append(r)
            if not args.as_json:
                he_s = f"{r['he']:+6.2f}"
                tags_s = f" [{','.join(r['tags'])}]" if r["tags"] else ""
                full_title = f"{r['title']} {r['subtitle']}".strip()
                print(f"{r['easyLabel']:>7} | {r['hardLabel']:>7} ({he_s}) | n={r['notes']:>4} | {full_title}{tags_s}")
        except Exception as ex:
            if args.as_json:
                results.append({"file": str(f), "error": str(ex)})
            else:
                print(f"[SKIP] {f}: {ex}", file=sys.stderr)

    if args.as_json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
