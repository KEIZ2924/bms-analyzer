# BMS Difficulty

7K BMS dual-head difficulty explorer (**EASY** & **LR2 HARD**) covering **41,868** unique 7K charts across **44** difficulty tables (`Stella`, `Satellite`, `Starlight`, `Dystopia`, `発狂BMS`, `Overjoy`, `Luminous (LN)`, `連打難易度表(第二期)`, `腕ガチ難易度表`, `gachimijoy`, `ディレイjoy`, `皿難易度表(3rd)`, `癖譜面ライブラリー`, `不放逸`, `発狂難易度DB`, `Stella Uploader`, etc.), plus **100% client-side browser analysis** for any uploaded `.bms / .bme / .bml / .bmx` chart.

**Live site: <https://keiz2924.github.io/bms-analyzer/>**  
[How the ratings work (中文)](https://keiz2924.github.io/bms-analyzer/guide.html) · [Read the Markdown version](docs/GUIDE.md) · [Vibro / Gachi handoff (中文)](docs/VIBRO_HANDOFF.md)

Why does *the lost dedicated [life normal]* show EASY st11.82 and HARD st9.78? Compare green lamps with other green lamps and white lamps with other white lamps. A lower HARD rating means this chart ranks lower among HARD clears. It can still take more skill to get the white lamp.

```bash
node tools/serve.mjs          # http://127.0.0.1:4173/
```

**V4.2 Step 4** is the default for the catalog and both SDKs. [Evaluation and limitations (中文)](docs/STEP4.md). V4.1 clients keep their original update channel.

## Features

- The browser starts on **Stella**. Click **All charts** to search all 41,868 charts from 44 tables. **Reset** returns to Stella. Combine filters with **Filters**. Results must satisfy every checked option. Min and Max filter predicted ratings and start empty. Leave either blank for an open-ended range.
- Desktop users can resize columns and choose **Columns** to change the visible fields. On a phone, tap a card to see the same chart details in a bottom sheet.
- **Rating guide** explains the two gauges and the rating colors for predictions below sr1 (teal) and above st12 (amber).
- **Upload / Drag-and-Drop Chart Analysis (100% Local in Browser)**: click **Analyze files** / **Open folder** or drag `.bms/.bme/.bml/.bmx` files anywhere onto the page. Everything runs locally in a Web Worker using the full 30-model V4.2 dual-head ensemble (`models/v42_weights.bin`, 2.25 MiB) — nothing is uploaded to any server.

## Columns

| Column | Meaning |
| --- | --- |
| **Chart** | Song title and chart `#SUBTITLE` |
| **EASY** | 7K EASY / standard gauge difficulty on the canonical `sr / sl / st` scale (`st0 = 0`, `sl0 = -13`, `sr1 = -25`) |
| **HARD** | All-chart LR2 HARD gauge ranking aligned back to the `st` scale (`#TOTAL >= 240` physically invariant; `#TOTAL < 240` and `#RANK 0..4` modeled; equal-level HARD requires roughly `+3` levels higher player ability than EASY) |
| **H-E** | `HARD - EASY` offset: compare HARD ratings among charts with similar EASY ratings. Negative suggests a relatively approachable white lamp, positive a tougher one |
| **Chart features** | LN, Scratch and Vibro percentages are available in chart details. SOFLAN indicates scroll speed changes. VH JUDGE and HARD JUDGE indicate #RANK 0 and 1. |
| **Tables** | Official table-level memberships (click any table chip in the detail sidebar to filter) |
| **Notes / Length** | Total playable notes and chart duration |

**Vibro** marks charts where at least 12% of non-scratch notes belong to steady runs of five or more hits on the same key with the same chord shape. The cutoff is 170 BPM in 16ths (11.33 hits/s per key). It is a heuristic for the badge and SDK `vibroFrac`. V4.2 keeps the V4.1 repetition features and adds separate hand and lane features for scoring.

**TOTAL(T/N)** is visible by default. The value in parentheses is TOTAL divided by the note count, before model clipping. Sorting uses the unrounded T/N.

**Low T/N** and **High T/N** use the reference median for the predicted EASY level. Values below 0.80× the median are low and values above 1.25× are high. The site compares the displayed T/N with the displayed limits. Both endpoints count as normal, including 0.160 and 0.250 at st0 and above.

**Optional fields.** Judge shows the judgement setting (#RANK 0–4). LR2IR (E / H) lists estimates derived from player histories, with player counts in the detail view. The count is not a clear count.

**LN filtering.** Any LN includes any effective hold, even if it falls below badge thresholds. Web badges use note share / hold coverage thresholds of 20% / 40% for LN and 5% / 15% for mixed LN. Meeting either threshold is sufficient. The in-game LN routing uses 15% / 45%.

## Key Files

```text
index.html              Single-page explorer, upload & Model/SDK download modal
guide.html              Player guide, V4.1 training methods and illustrated examples
docs/GUIDE.md           Markdown guide and illustrated chart case studies
src/styles.css          High-density dark theme, sticky headers & detail sidebar
src/catalog.js          Display rules, gauge comparison and filter predicates
src/app.js              Catalog filtering/sorting/detail panel + upload & SDK modal
src/v41Parser.js        Pure-JS LR2-tolerant 7K BMS parser (incl. BPM/#STOP/mines & MD5)
src/v41Features.js      Pure-JS V4.2 dual-physics & Vibro/Gachi feature extractor
src/v42Patterns.js      V4.2 hand, minijack and stagger features
src/v41Model.js         Pure-JS 30-model V4.2 neural ensemble forward engine
src/v41Worker.js        Off-main-thread Web Worker for client-side chart inference
models/v42_weights.bin  Full 30-model V4.2 int8 weights (2.25 MiB)
models/latest-v42.json  Stable release & auto-update manifest (version + SHA-256)
sdk/js/bms-diff.mjs     Zero-dependency Node.js 18+ CLI & ESM SDK (with --update)
sdk/python/bms_diff.py  Standalone pure-NumPy Python CLI & SDK (no PyTorch, with --update)
MODEL_SPEC.md           V41W binary container & cross-language porting specification
data/charts.json        Precomputed V4.2 dataset (41,868 7K charts, 44 tables, about 10 MiB)
tools/serve.mjs         Zero-dependency local static server (http://127.0.0.1:4173/)
LICENSE                 MIT License (code and model weights)
```

## Local Integration & Stable Updates

```bash
# Node.js (zero dependencies, Node 18+)
node sdk/js/bms-diff.mjs chart.bms
node sdk/js/bms-diff.mjs --update

# Python (pure NumPy, no PyTorch)
pip install numpy
python sdk/python/bms_diff.py chart.bms
python sdk/python/bms_diff.py --update
```

See [MODEL_SPEC.md](MODEL_SPEC.md), [sdk/js/README.md](sdk/js/README.md), and [sdk/python/README.md](sdk/python/README.md).
