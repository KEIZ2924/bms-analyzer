# BMS Difficulty Model V4.2 — Format & Distribution Spec (`V41W`)

License: **MIT** (applies to both code and model weights).

## 1. Stable Release & Auto-Update Protocol

For V4.2, use the versioned manifest below. The V4.1 SDK does not enforce `min_sdk`, so `models/latest.json` stays on the V4.1 layout. The binary magic remains `V41W`. Dispatch by header version (`v41` or `v42`) before building features. The extra common columns precede the EASY-only suffix.

- **Update manifest**: `https://keiz2924.github.io/bms-analyzer/models/latest-v42.json`
- **Pages mirror**: `https://keiz2924.github.io/bms-analyzer/models/v42_weights.bin`
- **Releases archive**: `https://github.com/KEIZ2924/bms-analyzer/releases`

Third-party tools (OpenLR2 / beatoraja plugins, Discord bots, table scripts) can check updates by:
1. Fetching `models/latest-v42.json` (~1 KB).
2. Comparing `sha256` against the local weights file (or `latest` vs local semver).
3. Downloading from `pages_mirror` (fallback `release_url`) and verifying exact SHA-256 before atomically replacing the local file.

Both official SDKs implement this out of the box via `--check-update` and `--update`.

## 2. Binary Weight Container (`V41W`)

All 30 checkpoints (**15 EASY + 15 HARD** across 3 scale-preserving architectures × 5 folds) are packed into a single little-endian binary file (`2,362,460` bytes for `v4.2.0`):

```text
Offset  Size        Field
0       4 bytes     ASCII magic "V41W"
4       uint32      header_len (UTF-8 JSON manifest, space-padded to 4-byte alignment)
8       header_len  JSON manifest: { version, dims, models: [...] }
8+hl    remaining   4-byte aligned binary tensor payload
```

Each entry in `manifest.models` describes one fold of one branch (`V4_FreeConv`, `V4_FreeBiEMA`, or `V4_FreeLocalMLP`) for `task ∈ {"easy", "hard"}` with ensemble `weight` (`sum(weight) = 1.0` per head).

Each tensor descriptor `{ n, s, q, o }` gives:
- `n`: parameter name (`norm_s_mu`, `norm_s_sd`, `sec.in1.weight`, …)
- `s`: tensor shape array
- `o`: byte offset inside the binary payload
- `q`: encoding kind
  - `q = 0`: exact `float32[numel]` (used for all norms, biases, gammas, `x_skip`, `glob_lin`, and all tensors with `numel <= 1024`)
  - `q = 1`: per-output-row symmetric `int8` quantization: `float32 scales[s[0]]` immediately followed by `int8 data[numel]`, reconstructed as `w[row, col] = data[row, col] * scales[row]`.

Across 16 cached charts, mean absolute differences from the float32 PyTorch ensemble were 0.00173 for EASY and 0.00213 for HARD. Maximum differences were 0.00586 and 0.00627 respectively.

## 3. Input Streams & Normalization

For any 7K BMS chart, 4 phase offsets (`0.00, 0.25, 0.50, 0.75` s) are extracted and averaged per model:

| Head | `sec` dim (`T` frames) | `evt` dim (`E` 24-note blocks) | `glob` dim | `#TOTAL >= 240` behavior |
| --- | ---: | ---: | ---: | --- |
| **EASY** | 207 (`170 common + 37 easy`) | 98 (`92 common + 6 easy`) | 106 (`74 common + 32 easy`) | No inversions in 6,408 tested cases |
| **HARD** | 170 (`common` only) | 92 (`common` only) | 74 (`common` only) | **Exactly invariant (`Δ = 0.0`)** |

Feature channels marked in `*_LOG_MASK` undergo signed `log1p`: `sign(x) * log1p(|x|)`.
Before entering each network, features are normalized with C1-smooth tail-damped z-score (`knee = 4.5, scale = 2.5`):
```text
z = (x - mu) / sd
out = z   if |z| <= 4.5   else sign(z) * (4.5 + 2.5 * log1p((|z| - 4.5) / 2.5))
```

## 4. Reference Implementations

- **JavaScript (Browser + Node.js 18+, zero dependencies)**: `src/v41Parser.js`, `src/v41Features.js`, `src/v42Patterns.js`, `src/v41Model.js`, `sdk/js/bms-diff.mjs`
- **Python (3.10+, pure `numpy`, zero PyTorch)**: `sdk/python/bms_diff/` & `sdk/python/bms_diff.py`

## 5. Golden Verification Vectors (`v4.2.0`)

Use these reference outputs to verify any third-party port (tolerance `±0.02`):

| Chart | MD5 | Notes | EASY | HARD | H-E |
| --- | --- | ---: | ---: | ---: | ---: |
| `the lost dedicated [life normal]` | `fed59d3b700499c9207c4995d160cc9a` | 4,271 | `11.82` (`st11.82`) | `9.78` (`st9.78`) | `-2.04` |
| `fragmentation[≡]` | `bdb04337e3ad5da43ca2f1eb7b8150af` | 1,893 | `4.92` (`st4.92`) | `4.39` (`st4.39`) | `-0.53` |
