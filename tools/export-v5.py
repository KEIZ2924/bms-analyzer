"""Export the local V5 review panels from the frozen HC/FREQ experiment."""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[1]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def export(folder):
    def rows(name):
        with (folder / name).open(encoding="utf-8-sig", newline="") as f:
            yield from csv.DictReader(f)

    snapshot = (ROOT / "data/charts.json").read_bytes()
    digests = json.loads((folder / "inputs.json").read_text(encoding="utf-8"))
    expected = next(v for k, v in digests.items() if k.endswith("/data/charts.json"))
    require(hashlib.sha256(snapshot).hexdigest() == expected, "Catalog differs from the experiment")
    data = json.loads(snapshot)
    catalog = {c["h"]: c for c in data["charts"]}
    require(len(catalog) == len(data["charts"]), "Duplicate catalog hash")
    hc, freq, sing = {}, {}, {}
    fit = {10: [], 11: []}
    for r in rows("native_predictions.csv"):
        grade = int(r["y"])
        if grade < 9:
            continue
        h = r["md5"]
        c = catalog[h]
        require(h not in hc and c["e"] == float(r["easy"]) and c["d"] == float(r["raw"]),
                f"Invalid HC baseline for {h}")
        if grade in fit and r["reserved"] == "False":
            fit[grade].append(c["d"])
        hc[h] = dict(level=grade, source=r["source"], hard=float(r["hc_map"]))
    # Keep the single pooled catalog preview rule separate from fold results.
    slope = 5 / (median(fit[10]) - 9 + 2 * (median(fit[11]) - 9))

    for r in rows("probe_predictions.csv"):
        f = float(r["freq"])
        if r["method"] != "band" or not f.is_integer():
            continue
        h = r["md5"]
        require(h in hc and r["status"] in ("cross", "native"), f"Unresolved probe for {h}")
        rec = freq.setdefault(h, dict(level=int(r["level"]), source=r["source"],
                                      points=[{} for _ in range(5)]))
        point = rec["points"][int(f)]
        lamp = r["lamp"]
        require(lamp not in point and 0 <= f <= 4, f"Invalid step for {h}")
        point[lamp] = [float(r[key]) for key in ("raw", "center", "score")]

    for r in rows("singularity_pairs.csv"):
        if r["method"] not in ("raw", "center", "band"):
            continue
        h = r["md5"]
        require(h in catalog and r["fallback"] == r["partial"] == "False", f"Missing step for {h}")
        rec = sing.setdefault(h, dict(points=[{}, {}]))
        for i, key in enumerate(("start", "end")):
            lamp = rec["points"][i].setdefault(r["lamp"], [None] * 3)
            j = ("raw", "center", "band").index(r["method"])
            require(lamp[j] is None, f"Duplicate step for {h}")
            lamp[j] = float(r[key])
    for h, rec in [*freq.items(), *sing.items()]:
        for point in rec["points"]:
            require(set(point) == {"easy", "hard"} and
                    all(math.isfinite(v) for lamp in point.values() for v in lamp), f"Missing score for {h}")
        if h in sing:
            for lamp, col in [("easy", "e"), ("hard", "d")]:
                require(abs(rec["points"][0][lamp][0] - catalog[h][col]) < .00501, "Wrong ensemble")
    require((len(hc), len(freq), len(sing)) == (841, 76, 53) and freq.keys().isdisjoint(sing),
            "Unexpected panel sizes or overlapping speed families")
    result = dict(catalogDate=data["generated"], previewSlope=slope, hc=hc, freq=freq, sing=sing)
    out = ROOT / "data/v5-review.json"
    out.write_text(json.dumps(result, allow_nan=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"Exported {len(hc)} HC charts, {len(freq)} FREQ sweeps, {len(sing)} Singularity pairs. k={slope:.6f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("experiment", type=Path)
    export(parser.parse_args().experiment)
