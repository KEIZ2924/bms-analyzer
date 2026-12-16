# BMS Difficulty V4.2 — Node.js SDK & CLI

Zero-dependency ESM library and CLI for Node.js 18+ (no `npm install` required).

## CLI Usage

```bash
# Score a single chart
node sdk/js/bms-diff.mjs path/to/chart.bms

# Batch score a folder recursively as JSON
node sdk/js/bms-diff.mjs "E:\_BMS_\SONGS\MyPack" --json > scores.json

# Check for stable model updates (via models/latest-v42.json)
node sdk/js/bms-diff.mjs --check-update

# Auto-download & SHA-256 verify latest stable weights
node sdk/js/bms-diff.mjs --update
```

## Library Usage

```js
import { createAnalyzer, checkModelUpdate } from "./sdk/js/bms-diff.mjs";

const analyzer = createAnalyzer(); // defaults to models/v42_weights.bin
const res = analyzer.analyzeFile("path/to/chart.bms");

console.log({
  title: `${res.title} ${res.subtitle}`.trim(),
  easy: res.easyLabel,   // e.g. "st11.82"
  hard: res.hardLabel,   // e.g. "st9.78"
  he: res.he,            // -2.38
  tags: res.tags,        // ["LowTOT"]
  md5: res.md5,
});
```
