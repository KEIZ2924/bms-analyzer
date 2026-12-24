import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { patternScopeUrl } from "../src/patternScope.js";
import { judge, lnLabel, ratio, fmtRatio, tnMedian, tnBand, offset, extrapolation, outside, filters, hasIr, parseTableLevel, compareTableLevels, tableLevels } from "../src/catalog.js";

const match = Object.fromEntries(filters.flatMap(([, group]) =>
    group.map(([id, , predicate]) => [id, predicate])));

test("PatternScope opens each chart by its lowercase MD5 fragment only", () => {
    const charts = JSON.parse(readFileSync(new URL("../data/charts.json", import.meta.url), "utf8")).charts;
    for (const chart of charts) {
        assert.equal(patternScopeUrl(chart.h), `http://127.0.0.1:8767/#${chart.h}`);
    }
    const md5 = "85cee7e7e4a3cd07230d7b4cb4c98be8";
    assert.equal(patternScopeUrl(md5.toUpperCase()), patternScopeUrl(md5));
    for (const value of [undefined, null, [], "", md5.slice(1), md5 + "@123", "g".repeat(32)]) {
        assert.equal(patternScopeUrl(value), null);
    }
});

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

test("Low and High T/N use level-adaptive medians (0.16-0.25 normal on Stella)", () => {
    assert.equal(tnMedian(0), 0.2);
    assert.equal(tnMedian(12), 0.2);
    assert.ok(tnMedian(-13) > tnMedian(-5) && tnMedian(-5) > tnMedian(0));
    assert.ok(tnMedian(-24) > tnMedian(-16) && tnMedian(-16) > tnMedian(-13));

    assert.equal(tnBand({ e: 5, _ratio: 0.159 }).status, "low");
    assert.equal(tnBand({ e: 5, _ratio: 0.160 }).status, "normal");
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

test("T/N badges and filters compare the ratio and both bounds as displayed", () => {
    for (const [e, value, status] of [
        [5, 0.1594, "low"], [5, 0.1596, "normal"], [5, 0.179, "normal"],
        [5, 1155 / 4612, "normal"], [5, 0.2506, "high"],
        [-20, 0.4284, "low"], [-20, 0.4286, "normal"], [-20, 0.6704, "normal"],
        [-13, 0.2591, "normal"], [-13, 0.4056, "high"],
        [5, null, "unknown"],
    ]) {
        const c = { e, _ratio: value };
        assert.equal(tnBand(c).status, status);
        assert.equal(match.low_tot(c), status === "low");
        assert.equal(match.high_tot(c), status === "high");
    }
    assert.deepEqual(tnBand({ e: -20, n: 1000, tot: 429 }),
        { status: "normal", med: 0.536, low: 0.429, high: 0.670 });
});

test("H−E and IR filters use the displayed thresholds", () => {
    for (const _he of [-1.21, -1.2, -1.19, -0.5, 0, 0.5, 1.19, 1.2, 1.21]) {
        assert.equal(match.hard_easier({ _he }), _he <= -1.2);
        assert.equal(match.hard_harder({ _he }), _he >= 1.2);
        assert.equal(offset(_he)[1] === "he-mid", Math.abs(_he) < 1.2);
    }
    assert.ok(hasIr({ ir: [51, null, 0] }));
    assert.ok(!hasIr({ ir: [51, null, null] }));
    const scores = [-25.02, -25, 12, 12.01];
    assert.deepEqual(scores.map(extrapolation), ["low", null, null, "high"]);
    assert.deepEqual(scores.map(outside), [true, false, false, true]);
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

test("level menu counts exact folders from the selected table only", () => {
    const charts = [
        [[0, "卍10+"], [1, "卍10"]],
        [[0, "卍隔離"]],
        [[0, "卍10"]],
        [[0, "卍10-"]],
        [[0, "卍10+"], [1, "卍9"]],
        [[0, "卍★★4?"]],
        [[1, "卍11"]],
    ].map(tags => ({ _tvMap: new Map(tags) }));
    assert.deepEqual(tableLevels(charts, { id: 0, sym: "卍" }), [
        ["卍10-", 1], ["卍10", 1], ["卍10+", 2], ["卍★★4?", 1], ["卍隔離", 1],
    ]);
    assert.deepEqual(tableLevels(charts, { id: 1, sym: "卍" }), [
        ["卍9", 1], ["卍10", 1], ["卍11", 1],
    ]);
});

test("table tags preserve folder suffixes and sort +/-, special prefixes, and named folders cleanly", () => {
    // Ascending order: 卍9 < 卍10- < 卍10 < 卍10+ < 卍11- < 卍★★4? < 卍★★7? < 卍隔離
    const asc = ["卍隔離", "卍★★7?", "卍10+", "卍10-", "卍10", "卍9", "卍★★4?", "卍11-"]
        .sort((a, b) => compareTableLevels(a, b, "卍", 1));
    assert.deepEqual(asc, ["卍9", "卍10-", "卍10", "卍10+", "卍11-", "卍★★4?", "卍★★7?", "卍隔離"]);

    // Descending order keeps main numeric tiers highest-first, then ★★? sub-tiers, then 卍隔離
    const desc = ["卍隔離", "卍★★4?", "卍10-", "卍10+", "卍10", "卍★★7?"]
        .sort((a, b) => compareTableLevels(a, b, "卍", -1));
    assert.deepEqual(desc, ["卍10+", "卍10", "卍10-", "卍★★7?", "卍★★4?", "卍隔離"]);

    assert.ok(compareTableLevels("▼0-", "▼0", "▼", 1) < 0);
    assert.equal(parseTableLevel("卍隔離", "卍").group, 2);
    assert.equal(parseTableLevel("卍★★4?", "卍").group, 1);

    // Verify catalog data preserves lossless folder tags with zero bare symbols (except sU)
    const data = JSON.parse(readFileSync(new URL("../data/charts.json", import.meta.url), "utf8"));
    const byId = new Map(data.tables.map(t => [t.id, t]));
    const manjiId = data.tables.find(t => t.key === "manji").id;
    const manjiTags = new Set();
    for (const c of data.charts) {
        for (let i = 0; i < c.tb.length; i++) {
            const tm = byId.get(c.tb[i]);
            const tag = c.tv[i];
            if (tm.key !== "su") {
                assert.notEqual(tag, tm.sym, `Bare table symbol ${tag} on ${c.h}`);
            }
            if (c.tb[i] === manjiId) manjiTags.add(tag);
        }
    }
    for (const expected of ["卍10-", "卍10+", "卍11-", "卍11+", "卍12-", "卍12+", "卍★★4?", "卍隔離"]) {
        assert.ok(manjiTags.has(expected), `Missing expected tag ${expected}`);
    }
});
