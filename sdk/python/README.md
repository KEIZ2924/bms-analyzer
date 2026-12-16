# BMS Difficulty V4.2 — Pure-NumPy Python SDK & CLI

Standalone Python 3.10+ SDK and CLI for 7K BMS **EASY** & **LR2 HARD** inference.
Only requires `numpy` — **no PyTorch or CUDA installation needed**.

```bash
pip install numpy
```

## CLI Usage

```bash
# Score a single chart
python sdk/python/bms_diff.py path/to/chart.bms

# Batch score a folder recursively as JSON
python sdk/python/bms_diff.py "E:\_BMS_\SONGS\MyPack" --json > scores.json

# Check for stable model updates (via models/latest-v42.json)
python sdk/python/bms_diff.py --check-update

# Auto-download & SHA-256 verify latest stable weights
python sdk/python/bms_diff.py --update
```

## Library Usage

```python
import sys
sys.path.insert(0, "sdk/python")
from bms_diff import BmsDiffAnalyzer

analyzer = BmsDiffAnalyzer()  # defaults to models/v42_weights.bin
res = analyzer.analyze_file("path/to/chart.bms")
print(res["easyLabel"], res["hardLabel"], res["he"], res["tags"])
```
