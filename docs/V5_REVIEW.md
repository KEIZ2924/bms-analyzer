# V5 预览 · 高难谱的 HARD 推定

[English](V5_REVIEW.en.md) · [V4.2 首页](https://keiz2924.github.io/bms-analyzer/) · [V5 Preview](https://keiz2924.github.io/bms-analyzer/?model=19d) · [逐谱对照](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog)

## 同一张谱，白灯差多少？

首页和默认文件分析使用 **V4.2**。点击页首的 **V5 Preview** 进入 19d 实验版。在同一难度表和筛选条件下，点 **V4.2** 和 **V5 19d** 切换 HARD。H−E、排序和筛选会一起更新，EASY 始终沿用 V4.2。**Exit preview** 回到默认页。SDK 和权重保持 V4.2。

点谱名展开详情，再点 **Compare catalog HC** 查看这张谱在不同速度下的推定值。也可以直接查看 [Stella st12](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog&table=0&level=st12)、[变动至少 3 级的谱](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog&change=extreme) 或 [保留原值的异常情况](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog&change=fallback)。对照页的平均值与中位数覆盖筛选后的所有页。Δ HARD 使用取整前的数值计算。其他选项卡保留早期实验，各自使用当时的基准。

## 降速从哪里开始？

19d 只复核 V4.2 原始 HARD 高于 st10 的谱面。根据首尾按键之间的时长和按键数，先把平均密度调到约每秒 12 个按键。原谱平均每秒 24 个按键时从 FREQ −12 开始，48 个时从 −24 开始。之后每次加 0.8 FREQ。最后一个测点可能略快于原速，用来插值。

测得的 HARD 从 st10 到 st12 时逐步提高速度对推定值的影响。达到 st12 后按 **FREQ +1 约升一级** 外推。这是高难区的估算约定，仍缺少足够的玩家白灯成绩验证。短时极端爆发、特殊配置和超长谱尤其需要人工判断。

## 本次数据

2026-12-16 的 V4.2 曲库有 41,868 张谱，39,805 张直接沿用原值。其余 2,063 张中，1,065 张进入外推，872 张处于过渡区，42 张在网格上尚未越过 st10，按 st10 处理。另有 84 张因未找到低速参考点或低于网格而保留原值。52 张的 HARD 变动达到 3 级或以上。参与复核的谱中有 4 张显示为 st10.00，取整前实际略高于 st10。

- 首页只读取 V4.2 曲库。预览页额外读取 `data/hc-19d.json`，校验曲库摘要、覆盖数量和逐谱计算结果。早期对照数据单独保存在 `data/v5-review.json`。
- 文件分析在浏览器内完成，文件和结果不会写入公开曲库。预览模式会对高难谱追加变速计算，耗时更长。浏览器的量化权重可能与预计算结果有小幅差异。若最低速度下模拟时长超过一小时，优先使用相同 MD5 的曲库预计算结果，未匹配时保留 V4.2。
- 本地运行 `npm run review:v5` 后打开 [预览页](http://127.0.0.1:4195/?model=19d)。运行 `npm run check:v5` 检查曲库与浏览器分析逻辑。
