import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractV41Bundle, vibroShare } from "../src/v41Features.js";

function phrase(bpm16, count, pattern, scratch = false) {
    const notes = [];
    for (let i = 0; i < count; i++) {
        const us = Math.round(i * 15_000_000 / bpm16);
        for (const key of pattern[i % pattern.length]) notes.push([us, key, 0, 1]);
        if (scratch) notes.push([us, 7, 0, 2]);
    }
    return notes;
}

test("same-lane speed, not chord density or chart BPM, gates VIBRO", () => {
    const full = [[0, 1, 2, 3, 4, 5, 6]];
    assert.equal(vibroShare(phrase(134, 32, full)), 0);
    assert.equal(vibroShare(phrase(169, 32, full)), 0);
    assert.equal(vibroShare(phrase(170, 32, full, true)), 1);
    const alternating = [[0, 2, 4], [1, 3, 5]];
    assert.equal(vibroShare(phrase(190, 24, alternating)), 0);
    assert.equal(vibroShare(phrase(340, 24, alternating)), 1);
    const notes = phrase(180, 32, [[0, 2, 4, 6]]);
    const { diag } = extractV41Bundle(notes, { bpm: 90, rank: 2 });
    assert.equal(diag.vibFrac, 1);
});

test("rotating six-key chords, short jacks and uneven runs do not qualify", () => {
    const rotating = [[0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]];
    assert.equal(vibroShare(phrase(185, 28, rotating)), 0);
    assert.equal(vibroShare(phrase(200, 4, [[0]])), 0);
    assert.equal(vibroShare(phrase(200, 5, [[0]])), 1);
    assert.equal(vibroShare(phrase(200, 12, [[7]])), 0);
    assert.equal(vibroShare([0, 40, 150, 190, 300].map(ms => [ms * 1000, 0])), 0);
});

test("overlapping windows count once and pauses split runs", () => {
    const notes = phrase(180, 8, [[1]], true);
    notes.push([2_000_000, 1], [2_070_000, 1]);
    assert.equal(vibroShare(notes), 0.8);
});

test("catalog uses the same VIBRO threshold for fast jacks and dense Gachi", () => {
    const { charts } = JSON.parse(readFileSync(new URL("../data/charts.json", import.meta.url)));
    for (const c of charts) assert.equal(Boolean(c.f & 8), (c.vb ?? 0) >= 12, c.h);
    for (const [title, subtitle, expected] of [
        ["Bendashtainer!", "[HEARTLESS]", false],
        ["fragmentation", "[≡]", true],
        ["GOODTEK", "[NNK≡]", true],
        ["Nan", "[7KEYS ANOTHER]", true],
    ]) {
        const chart = charts.find(c => c.t === title && c.s === subtitle);
        assert.ok(chart, title);
        assert.equal(Boolean(chart.f & 8), expected, title);
    }
});
