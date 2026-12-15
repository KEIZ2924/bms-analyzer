# VIBRO 与拍砖判定交接

2026-12-15 · 7K · V4.1 · 对照提交 `4d6e638` → `3296dc4`

**本轮修正了选曲标签。V4.1 的 EASY / HARD 评分、模型输入和权重都沿用原版。** 训练时的重复权重仍可能让某些低速大同押谱获得过多负荷折扣。下一步先用折外预测验证这个假设，再决定是否重训。

## 从两张谱入手

打开 [选曲页](../index.html)，切到 **All charts**，按下表的完整 MD5 搜索。默认 Stella 在这份快照里没有命中 VIBRO 的谱面。

| 谱面 | 标称 BPM | 旧重复权重均值 | 新高速重复占比 | MD5 |
|---|---:|---:|---:|---|
| Bendashtainer! [HEARTLESS] | 134 | 55.6% | 0% | `cb59859380e9d532bc07ae9b11ca7dec` |
| fragmentation [≡] | 175 | 33.1% | 42.1% | `bdb04337e3ad5da43ca2f1eb7b8150af` |
| アイム・マイヒーロー [ガチオシ・ヒーロー] | 138 | 53.4% | 0% | `45a1df43cfb349d2043fd242bbda4d23` |
| theme of Maia -maniac- | 232 | 25.1% | 0% | `bbddc2d9fec5b477bb1d61f30b43dff5` |
| Nan [7KEYS ANOTHER] | 93.9 | 34.5% | 32.9% | `1816fd905c84c395e0d26fb65e465c01` |
| GOODTEK [NNK≡] | 95–190 | 74.0% | 68.1% | `11c67a83aac0791cf62b850b118bec2d` |

先比较前两张。七键里任意两排不同的六押都共享五键，相似度 5/7 ≈ 0.714，超过旧算法的 0.66。即使每排换指，也有机会被当作稳定重复。旧算法的速度权重在排间隔 ≤ 220 ms 时已给满，134 BPM 十六分约 112 ms，很容易通过。

再看 Maia 和 Nan。Maia 主要是 232 BPM 八分同键连打，等效 116 BPM 十六分。Nan 标称只有 93.9 BPM，实际却有高速同键重复。按曲头 BPM 一刀切会同时判错这两类谱。两列百分比的分子不同，不能把差值解释为难度修正量。

## 当前判定规则

1. 按实际击打时间聚合和弦。以每排首键为起点，21 ms 内的不同键可以归入同一排。同键再次出现就另起一排。排除皿。
2. 每个键分别取连续 5 次击打。5 次对应的整排键位掩码必须完全相同。两组不重叠的键交替出现时，每组按自己的回返速度计算。
3. 四个间隔均须为正，最长间隔 ≤ 最短间隔 × 1.2。首尾跨度 ≤ `ceil(60,000,000 / 170)` 微秒，等效每键至少 11.33 次/秒，平均间隔约 88.2 ms。90 BPM 三十二分也能通过。
4. 对合格窗口里的音符取并集，除以全谱非皿音符数。原始占比 ≥ 12% 才显示 **VIBRO**。只在详情和悬浮提示展示比例。

170 BPM 十六分是暂定的选曲阈值。玩家的实际打法、腕震起始速度和通关难度需要独立证据。固定手型条件尤其容易漏掉一只手持续腕震、另一只手换型的混合段。未命中 VIBRO 也不能直接归为 Gachi。

## 全库对照

同一批 44 表、41,868 张去重谱面，逐谱按 MD5 对齐。表间有重叠，各行不可相加。

| 范围（表 ID） | 修正前 | 修正后 | 保留 | 移除 | 新增 |
|---|---:|---:|---:|---:|---:|
| 全库 | 1,131 | 184 | 168 | 963 | 16 |
| Stella (0) | 33 | 0 | 0 | 33 | 0 |
| 発狂 (4) | 5 | 0 | 0 | 5 | 0 |
| 連打 (24) | 84 | 37 | 37 | 47 | 0 |
| 腕ガチ (25) | 43 | 0 | 0 | 43 | 0 |
| 不放逸 (33) | 459 | 95 | 83 | 376 | 12 |
| 発狂 DB (42) | 566 | 115 | 104 | 462 | 11 |

固定其余规则，速度门槛取 150 / 160 / 170 / 180 BPM 十六分时，全库分别命中 **280 / 220 / 184 / 164** 张。尚无人工真值，命中数只能说明覆盖范围。特别要复核 Stella、腕ガチ 清零和 16 张新增谱。

## 从哪里接手

| 入口 | 作用 |
|---|---|
| [JS 特征提取](../src/v41Features.js) | `groupKeyRows` 聚合和弦，`fastRepeatShare` 计算标签占比，`vibroShare(notes, bpm)` 可单独扫阈值。模型仍使用 `noteWVib` 和 `vibNoteFracAll` |
| [网页 Worker](../src/v41Worker.js) · [Node SDK](../sdk/js/bms-diff.mjs) | 使用 `diag.vibFrac`。SDK 返回 `vibroFrac`，范围 0–1 |
| [Python 特征](../sdk/python/bms_diff/features.py) · [Python SDK](../sdk/python/bms_diff/__init__.py) | 对应 `_fast_repeat_share` 和 `diag["vib_frac"]`。两端的速度、手型和占比条件须一起验证 |
| [预计算曲库](../data/charts.json) · [刷新脚本](../tools/refresh-vibro.py) | `vb` 单位为百分数，当前快照缺省为 0。标签位是 `f & 8`。用未舍入的占比打标，避免显示舍入改变边界 |
| [测试](../tools/vibro.test.mjs) · [玩家指南](GUIDE.md) | 回归用例和案例解读。网页指南同步维护在 [guide.html](../guide.html#c-vibro) |

从旧目录或旧评分库重新导出时，旧版 `vb` 可能缺省为低于 5%，也可能仍代表模型重复权重。务必从音符重算。修改浏览器模块后还要核对 `index.html`、`app.js` 和 Worker 的版本参数，避免缓存混用。

## 复现与验收

在网页仓库根目录运行。无需原谱即可执行以下测试和对照，历史对照需要本地有两个提交。

```powershell
node --test tools/catalog.test.mjs tools/vibro.test.mjs
node tools/serve.mjs
```

本地预览为 [127.0.0.1:4173](http://127.0.0.1:4173/)。另开终端，将下面的 Python 代码保存到临时脚本运行，输出列顺序与上方表格一致。断言会检查所有谱面的评分、其他标签和元数据。

```python
import json, subprocess
def snapshot(rev):
    raw = subprocess.check_output(["git", "show", rev + ":data/charts.json"])
    return {c["h"]: c for c in json.loads(raw)["charts"]}
old, new = snapshot("4d6e638"), snapshot("3296dc4")
assert old.keys() == new.keys()
def stable(c):
    return {**c, "vb": None, "f": c["f"] & ~8}
assert all(stable(old[h]) == stable(new[h]) for h in old)
def tagged(rows, tid=None):
    return {h for h,c in rows.items() if c["f"] & 8 and (tid is None or tid in c["tb"])}
for tid in [None, 0, 4, 24, 25, 33, 42]:
    a, b = tagged(old, tid), tagged(new, tid)
    print(tid, len(a), len(b), len(a & b), len(a - b), len(b - a))
```

有授权的本地谱库时，可准备一份私有 UTF-8 JSON 对象，键为小写 MD5，值为本机谱面路径。使用 Python 3.10+ 和 Node 18+。先将环境变量 `BMS_PATH_MAP` 指向私有映射文件。下面的 PowerShell 命令默认只核对，脚本会校验文件 MD5 和音符数。

```powershell
python -c "import pathlib,sys,json; print(json.dumps(json.loads(pathlib.Path(sys.argv[1]).read_bytes())))" $env:BMS_PATH_MAP | python -B tools/refresh-vibro.py
```

当前快照预期输出 `41868 charts, 184 -> 184 VIBRO, +0 -0`。确认要刷新目录时才在命令末尾追加 `--write`。该选项会重写 `data/charts.json`。私有映射、原谱和数据库均留在本地。

本轮已通过 9 项测试。另抽查 8 张真实谱，JS 与 Python 占比一致，JS 各模型输入张量与修正前完全一致。网页上传实测覆盖 Bendashtainer! 和 fragmentation。上述抽查不代表全库跨语言一致性。

## 下一轮实验的起点

1. **先做人工复核。** 从保留、移除、新增和两版均未命中的谱里分层抽样。记录谱面 MD5、起止时间、左右手、同键间隔、固定或换型、人工判断与不确定项。把同曲差分放在同一组，留出未参与阈值选择的曲组。报告精确率、召回率和样本数。
2. **再查难度偏差。** 以 V4.1 折外预测为基准，分别统计 EASY 和 HARD 的 `预测 − 目标`、MAE、绝对误差 ≥ 3 级的比例。重点比较低速 5–7 押换型、固定大同押、高速 1–2 键纵连和单手混合段。控制等级和样本支持度，避免从单谱推断整体低估。
3. **有证据再重训。** 先单独试连续同键速度特征，再试扣除高同押自然重合、左右手分别建模。用相同曲组、折号、训练预算做消融，按曲组配对计算置信区间。复查变速倍率、TOTAL 和 RANK 的单调性。保留原特征缓存和权重，避免把网页的 170 BPM 硬阈值直接代入训练张量。
