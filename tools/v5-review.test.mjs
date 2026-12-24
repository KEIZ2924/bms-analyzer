import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateOverlay, retained, methods } from "../src/hc19.js";
import { calibratedHC, median, panelData, primaryTag, scores, stepAt } from "../src/v5Review.js";

const read = file => JSON.parse(readFileSync(new URL("../data/" + file, import.meta.url)));
const catalog = read("charts.json");
const review = read("v5-review.json");
const overlay = read("hc-19d.json");
const verified = validateOverlay(catalog, overlay);
const data = panelData(catalog, review, verified);
const fixed = v => +v.toFixed(3);

test("only pair results with their original snapshot and chart hashes", () => {
    assert.throws(() => panelData({ ...catalog, generated: "changed" }, review, verified));
    assert.deepEqual([data.hc.length, data.freq.length, data.sing.length], [841, 76, 53]);
    assert.equal(new Set([...data.hc, ...data.freq, ...data.sing].map(x => x.chart.h)).size, 886);
    assert.equal(primaryTag({source: "dy", level: 12}, catalog.tables), "dy7");
});

test("held-out HC medians reproduce the experiment without changing EC", () => {
    const medians = [9, 10, 11, 12].map(level => {
        const rows = data.hc.filter(c => c.level === level).map(c => scores(c, 0, review.previewSlope));
        assert.ok(rows.every(s => s.de === 0 && s.h <= s.oldH + 1e-7));
        return fixed(median(rows.map(s => s.h)));
    });
    assert.deepEqual(medians, [9.132, 9.942, 11.017, 11.889]);
});

test("the historical linear panel stays separate from 19d", () => {
    assert.equal(calibratedHC(9, review.previewSlope), 9);
    assert.equal(calibratedHC(-21, review.previewSlope), -21);
    assert.equal(fixed(calibratedHC(14, review.previewSlope)), 11.934);
    const c = data.legacy[0];
    assert.equal(c.chart.d, scores(c, 0, review.previewSlope).oldH);
    assert.equal(stepAt(c, 0), null);
    assert.throws(() => scores(c, 1, review.previewSlope));
});

test("all 19d rows use the original catalog, verified grids and unrounded threshold", () => {
    const bytes = readFileSync(new URL("../data/charts.json", import.meta.url));
    assert.equal(overlay.catalogSHA256, createHash("sha256").update(bytes).digest("hex"));
    assert.equal(data.catalog.length, 41868);
    assert.equal(overlay.active, 2063);
    assert.equal(data.catalog.filter(r => r.chart.d === 10 && r.result).length, 4);
    for (const item of data.catalog) {
        const s = scores(item, 0, NaN);
        assert.equal(s.e, item.chart.e);
        assert.equal(s.de, 0);
        assert.equal(s.gap, s.h - s.e);
        if (item.result) {
            assert.ok(Object.hasOwn(methods, item.result.status));
            assert.equal(s.h, item.result.hc);
            assert.equal(s.oldH, item.result.raw);
            if (retained(item.result.status)) assert.equal(s.dh, 0);
            assert.ok(s.h >= 10);
        } else {
            assert.equal(s.h, item.chart.d);
            assert.equal(s.dh, 0);
        }
    }
});

test("same-speed comparisons and one-step changes use separate baselines", () => {
    for (const [panel, length] of [["freq", 5], ["sing", 2]]) {
        for (const item of data[panel]) {
            assert.equal(item.points.length, length);
            for (let i = 0; i < length; i++) {
                const s = scores(item, i);
                assert.equal(s.oldE, item.points[i].easy[0]);
                assert.equal(s.dh, item.points[i].hard[2] - item.points[i].hard[0]);
                assert.ok(Object.values(s).every(Number.isFinite));
                if (i === length - 1) assert.equal(stepAt(item, i), null);
                else assert.equal(stepAt(item, i).hard, scores(item, i + 1).h - s.h);
            }
        }
    }
    const sample = data.sing.find(x => x.chart.h.startsWith("025310fd"));
    assert.equal(fixed(stepAt(sample, 0).hard), 0.976);
    for (const [lamp, n, delta] of [["easy", 57, 1.009], ["hard", 55, 0.967]]) {
        const changes = data.freq.flatMap(item => {
            const from = item.points.slice(0, -1).findIndex(x => x[lamp][1] >= 12);
            return from < 0 ? [] : [stepAt(item, from)[lamp]];
        });
        assert.equal(changes.length, n);
        assert.equal(fixed(median(changes)), delta);
    }
});
