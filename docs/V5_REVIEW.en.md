# V5 Preview · HARD ratings for high-level charts

[简体中文](V5_REVIEW.md) · [V4.2 home](https://keiz2924.github.io/bms-analyzer/) · [V5 Preview](https://keiz2924.github.io/bms-analyzer/?model=19d) · [Chart comparison](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog)

## How much does the white lamp change?

The home page and its file analyzer use **V4.2**. Choose **V5 Preview** in the header to try 19d. Switch between **V4.2** and **V5 19d** while keeping your table and filters. HARD, H−E, sorting and filtering update together. EASY stays on V4.2. **Exit preview** returns to the default page. The SDK and weights remain on V4.2.

Open a title and choose **Compare catalog HC** to see its readings at different speeds. Try [Stella st12](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog&table=0&level=st12), [shifts of at least three levels](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog&change=extreme) or [fallbacks](https://keiz2924.github.io/bms-analyzer/v5.html?panel=catalog&change=fallback). Mean and median cover all filtered pages. Δ HARD uses unrounded values. Other tabs preserve earlier experiments with their own baselines.

## How slow is the first measurement?

19d checks charts with unrounded V4.2 HARD above st10. The first speed targets about 12 presses per second using the press count and the time between the first and last press. A chart averaging 24 presses per second starts at FREQ −12, and one averaging 48 starts at −24. Each step adds 0.8 FREQ. The last measurement may be slightly faster than the original speed for interpolation.

As measured HARD rises from st10 to st12, speed gradually carries more weight. From st12 onward the estimate rises **one level per FREQ +1**. Limited player clear data leaves this convention unverified. Treat short, extreme bursts, unusual patterns and very long charts with particular care.

## Catalog snapshot

Of 41,868 charts in the 2026-12-16 V4.2 catalog, 39,805 keep their ratings directly. Of the 2,063 rechecked charts, 1,065 reached extrapolation, 872 remained in transition and 42 stayed at the st10 boundary because the grid had yet to cross st10. Another 84 retained the original rating because the slowest probe was too hard or the chart fell below the grid. For 52 charts, HARD shifted by at least three levels. Four rechecked charts display st10.00 after rounding.

- The home page reads only the V4.2 catalog. The preview also reads `data/hc-19d.json` and checks the catalog digest, coverage and individual calculations. Earlier comparisons live in `data/v5-review.json`.
- File analysis runs in the browser. Files and their results stay out of the public catalog. The preview takes longer on high-level charts because it evaluates several speeds. Quantized browser weights may differ slightly from precomputed scores. If the slowest simulation exceeds one hour, the browser uses a catalog result matching the MD5 when available and keeps the V4.2 score otherwise.
- Run `npm run review:v5` and open the [local preview](http://127.0.0.1:4195/?model=19d). Run `npm run check:v5` to check the catalog and browser analysis logic.
