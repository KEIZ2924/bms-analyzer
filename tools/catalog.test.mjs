import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { judge, lnLabel, ratio, fmtRatio, tnMedian, tnBand, offset, outside, filters, hasIr } from "../src/catalog.js";

const match = Object.fromEntries(filters.flatMap(([, group]) =>
    group.map(([id, , predicate]) => [id, predicate])));

test("judge badges distinguish judgement windows from the gauge", () => {
    assert.deepEqual([0, 1, 2, 3, 4].map(r => judge({ r })[0]),
        ["VH JUDGE", "HARD JUDGE", "Normal", "Easy", "Very Easy"]);
    assert.match(judge({ r: 1 })[2], /PGREAT ±15 ms/);
    assert.equal(judge({ r: 5 })[0], "Custom");
});

test("raw gauge gain is separate from model clipping", () => {
    assert.equal(fmtRatio(ratio({ n: 774912, tot: 590, rat: 0.05 })), "0.000761");
    assert.equal(ratio({ n: 1000 }), 0.352);
    assert.equal(fmtRatio(ratio({ n: 0 })), "—");
});

test("Low and High T/N use level-adaptive medians (0.18-0.25 normal on Stella)", () => {
    assert.equal(tnMedian(0), 0.2);
    assert.equal(tnMedian(12), 0.2);
    assert.ok(tnMedian(-13) > tnMedian(-5) && tnMedian(-5) > tnMedian(0));
    assert.ok(tnMedian(-24) > tnMedian(-16) && tnMedian(-16) > tnMedian(-13));

    assert.equal(tnBand({ e: 5, _ratio: 0.179 }).status, "low");
    assert.equal(tnBand({ e: 5, _ratio: 0.180 }).status, "normal");
    assert.equal(tnBand({ e: 5, _ratio: 0.200 }).status, "normal");
    assert.equal(tnBand({ e: 5, _ratio: 0.250 }).status, "normal");
    assert.equal(tnBand({ e: 5, _ratio: 0.251 }).status, "high");

    // On sr6 (median 0.536), 0.500 is normal, NOT High T/N, whereas 0.400 is Low T/N
    assert.equal(tnBand({ e: -20, _ratio: 0.500 }).status, "normal");
    assert.equal(tnBand({ e: -20, _ratio: 0.400 }).status, "low");
    assert.equal(tnBand({ e: -20, _ratio: 0.700 }).status, "high");

    assert.ok(match.low_tot({ e: 12, _ratio: 0.075 }));
    assert.ok(!match.low_tot({ e: 12, _ratio: 0.185 }));
    assert.ok(match.high_tot({ e: 5, _ratio: 0.286 }));
    assert.ok(!match.high_tot({ e: -20, _ratio: 0.500 }));
});

test("H−E and IR filters use the displayed thresholds", () => {
    for (const _he of [-1.21, -1.2, -1.19, -0.5, 0, 0.5, 1.19, 1.2, 1.21]) {
        assert.equal(match.hard_easier({ _he }), _he <= -1.2);
        assert.equal(match.hard_harder({ _he }), _he >= 1.2);
        assert.equal(offset(_he)[1] === "he-mid", Math.abs(_he) < 1.2);
    }
    assert.ok(hasIr({ ir: [51, null, 0] }));
    assert.ok(!hasIr({ ir: [51, null, null] }));
    assert.deepEqual([-25.1, -25, 12, 12.1].map(outside), [true, false, false, true]);
});

test("catalog retains sparse holds and keeps percentages out of LN badges", () => {
    assert.equal(lnLabel({ f: 1, ln: [0.1, 48] }), "LN");
    assert.equal(lnLabel({ f: 2, ln: [6, 20] }), "Mixed LN");
    const data = JSON.parse(readFileSync(new URL("../data/charts.json", import.meta.url), "utf8"));
    const st = data.tables.find(t => t.key === "st");
    assert.equal(data.charts.filter(c => c.tb.includes(st.id)).length, st.count);
    assert.ok(data.charts.some(c => c.ln && c.ln[0] < 1 && c.ln[1] < 2));
    for (const c of data.charts) {
        assert.equal(match.ln_any(c), Boolean(c.ln), c.h);
        assert.equal(match.no_ln(c), !c.ln, c.h);
        assert.equal(match.regular(c), !match.outside(c), c.h);
        if (c.ln) assert.doesNotMatch(lnLabel(c), / 0%$/, c.h);
    }
});
