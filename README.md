# BMS Difficulty

7K BMS dual-head difficulty explorer (**EASY** & **LR2 HARD**) covering **41,868** unique 7K charts across **44** difficulty tables (`Stella`, `Satellite`, `Starlight`, `Dystopia`, `発狂BMS`, `Overjoy`, `Luminous (LN)`, `連打難易度表(第二期)`, `腕ガチ難易度表`, `gachimijoy`, `ディレイjoy`, `皿難易度表(3rd)`, `癖譜面ライブラリー`, `不放逸`, `発狂難易度DB`, `Stella Uploader`, etc.), plus **100% client-side browser analysis** for any uploaded `.bms / .bme / .bml / .bmx` chart.

**Live site: <https://keiz2924.github.io/bms-analyzer/>**  
[How the ratings work (中文)](https://keiz2924.github.io/bms-analyzer/whitepaper.html) · [Read the Markdown version](docs/WHITEPAPER_V1_TO_V41.md)

Why does *the lost dedicated [life normal]* show EASY st11.96 and HARD st9.58? Compare green lamps with other green lamps and white lamps with other white lamps. A lower HARD rating means this chart ranks lower among HARD clears. It can still take more skill to get the white lamp.

```bash
node tools/serve.mjs          # http://127.0.0.1:4173/
```

## Features

- **Precomputed Catalog (41,868 charts / 44 tables)**: high-density sortable table with table dropdown, 12 special attribute filters (`LN`, `SCR`, `VIBRO`, `HARD 显著更易`, `HARD 硬墙杀手`, `辛判定`, `Soflan`, `Mines`, etc.), `sr / sl / st` level range filter, and sticky detail sidebar.
- **Upload / Drag-and-Drop Chart Analysis (100% Local in Browser)**: click **上传谱面分析** / **选择文件夹** or drag `.bms/.bme/.bml/.bmx` files anywhere onto the page. Everything runs locally in a Web Worker using the full 30-model V4.1 dual-head ensemble (`models/v41_weights.bin`, 2.14 MiB) — nothing is uploaded to any server.

## Columns

| Column | Meaning |
| --- | --- |
| **Chart** | Song title and chart `#SUBTITLE` |
| **EASY** | 7K EASY / standard gauge difficulty on the canonical `sr / sl / st` scale (`st0 = 0`, `sl0 = -13`, `sr1 = -25`) |
| **HARD** | All-chart LR2 HARD gauge ranking aligned back to the `st` scale (`#TOTAL >= 240` physically invariant; `#TOTAL < 240` and `#RANK 0..4` modeled; equal-level HARD requires roughly `+3` levels higher player ability than EASY) |
| **H-E** | `HARD - EASY` offset: compare HARD ratings among charts with similar EASY ratings. Negative suggests a relatively approachable white lamp, positive a tougher one |
| **Special** | Automatic chart property badges (`LN` / `MixLN`, `SCR`, `VIBRO`, `R0`/`R1`, `LowTOT`/`HiTOT`, `SOFLAN`, `MINE`) |
| **Tables** | Official table-level memberships (click any table chip in the detail sidebar to filter) |
| **Notes / Len** | Total playable notes and chart duration |

## Key Files

```text
index.html              Single-page explorer, upload & Model/SDK download modal
whitepaper.html         Player guide, model history and technical notes
docs/WHITEPAPER_V1_TO_V41.md  Markdown article and illustrated examples
src/styles.css          High-density dark theme, sticky headers & detail sidebar
src/app.js              Catalog filtering/sorting/detail panel + upload & SDK modal
src/v41Parser.js        Pure-JS LR2-tolerant 7K BMS parser (incl. BPM/#STOP/mines & MD5)
src/v41Features.js      Pure-JS V4.1 dual-physics & Vibro/Gachi feature extractor
src/v41Model.js         Pure-JS 30-model V4.1 neural ensemble forward engine
src/v41Worker.js        Off-main-thread Web Worker for client-side chart inference
models/v41_weights.bin  Full 30-model V4.1 int8 weights (2.14 MiB, max |Δ| < 0.01 vs PyTorch)
models/latest.json      Stable release & auto-update manifest (version + SHA-256)
sdk/js/bms-diff.mjs     Zero-dependency Node.js 18+ CLI & ESM SDK (with --update)
sdk/python/bms_diff.py  Standalone pure-NumPy Python CLI & SDK (no PyTorch, with --update)
MODEL_SPEC.md           V41W binary container & cross-language porting specification
data/charts.json        Precomputed V4.1 dataset (41,868 7K charts, 44 tables, 9.9 MiB)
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

