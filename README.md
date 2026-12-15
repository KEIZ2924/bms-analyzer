# BMS Difficulty

7K BMS dual-head difficulty explorer (**EASY** & **LR2 HARD**) covering **41,874** unique 7K charts across **45** difficulty tables (`Stella`, `Satellite`, `Starlight`, `Dystopia`, `発狂BMS`, `Overjoy`, `Luminous (LN)`, `連打難易度表(第二期)`, `腕ガチ難易度表`, `gachimijoy`, `ディレイjoy`, `皿難易度表(3rd)`, `癖譜面ライブラリー`, `1.不放逸`, `発狂難易度DB`, `Stella Uploader`, etc.).

**Live site: <https://keiz2924.github.io/bms-analyzer/>**

```bash
node tools/serve.mjs          # http://127.0.0.1:4173/
```

## What it shows

| Column | Meaning |
| --- | --- |
| **Chart** | Song title and chart `#SUBTITLE` |
| **EASY** | 7K EASY / standard gauge difficulty on the canonical `sr / sl / st` scale (`st0 = 0`, `sl0 = -13`, `sr1 = -25`) |
| **HARD** | All-chart LR2 HARD gauge ranking aligned back to the `st` scale (`#TOTAL >= 240` physically invariant; `#TOTAL < 240` and `#RANK 0..4` modeled; equal-level HARD requires roughly `+3` levels higher player ability than EASY) |
| **H-E** | `HARD - EASY` offset: negative highlights low-`#TOTAL` / endurance charts that are relatively easier on HARD; positive highlights mid-chart hard-wall / burst killers |
| **Special** | Automatic chart property badges (`LN` / `MixLN`, `SCR`, `VIBRO`, `R0`/`R1` tight judge, `LowTOT`/`HiTOT`, `SOFLAN`, `MINE`) |
| **Tables** | Official table-level memberships (click any table chip in the detail sidebar to filter) |
| **Notes / Len** | Total playable notes and chart duration |

Click any row to open the detail panel with `#TOTAL` / recovery ratio, `#RANK` ms timing windows, LN / Scratch / Vibro / Soflan metrics, historical LR2IR human reference (when available), clickable table chips, and direct links to `BMS-IR` and `LR2IR Archive`.

## Model & Data (`Model V4.1`)

- **Pure chart-only inference**: predictions are computed strictly from BMS note/event timelines and chart headers (`#TOTAL`, `#RANK`, `#BPM`, `#STOP`, mines) using a 3-architecture × 5-fold (15-model per head) scale-preserving neural ensemble — zero human IR records are required to score new charts.
- **Training anchor**: EASY head anchored to canonical `sr / sl / st` tables + pure native LR2 historical clear lamps (`lr2ir-archive-v3.db`, 11.47M plays, 47,916 players); HARD head trained on coupled 4-lamp IRT estimates with strict `TOTAL >= 240` feature isolation.
- **Data file**: `data/charts.json` (~10.4 MiB raw, ~2.2 MiB gzipped on GitHub Pages) generated offline via `score_tier_c_v41.py` from read-only `song.db`.

## Key Files

```text
index.html          Single-page explorer shell
src/styles.css      Dark theme layout, sticky table headers & detail sidebar
src/app.js          Client-side filtering, sorting, sr/sl/st range parser, pagination & detail panel
data/charts.json    Precomputed V4.1 EASY & HARD dataset (41,874 7K charts, 45 tables)
tools/serve.mjs     Zero-dependency local static server (http://127.0.0.1:4173/)
```
