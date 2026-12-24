import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { START, STEP, integrate, changeSpeed, scoreUpload, probeStart, validateOverlay } from "../src/hc19.js";

test("the native branch makes no speed queries, even exactly at the limit", () => {
    for (const value of [-25, 0, 9.99, 10]) {
        const out = integrate(value, 12, () => assert.fail("Unexpected speed probe"));
        assert.equal(out.hc, value);
        assert.equal(out.grid.length, 0);
    }
    assert.throws(() => integrate(NaN, 1, () => 4));
    assert.throws(() => integrate(11, 1, () => Infinity));
    assert.equal(integrate(11, -13).status, "outside_grid");
    assert.equal(integrate(11, 1, () => 14).status, "no_anchor");
    assert.equal(integrate(11, 1, () => 8).status, "boundary");
    assert.equal(integrate(11, 1, () => 8).hc, 10);
    assert.equal(scoreUpload([], {}, 12).status, "short");
});

test("fixed unit slope and monotone continuation when the native input increases", () => {
    let last = -Infinity;
    for (let i = -40; i <= 200; i++) {
        const t = i / 10;
        const out = integrate(10 + t, t, k => 10 + k * STEP);
        assert.ok(Math.abs(out.hc - (10 + t)) < 1e-9);
        const result = integrate(10 + t, t, k => 10 + k * STEP + 1.8 * Math.sin(k));
        assert.ok(result.hc >= last - 1e-9);
        last = result.hc;
    }
});

test("time scaling uses a density-dependent starting speed and preserves judge and TOTAL", () => {
    const notes = [[0, 2, 5, 1], [5, 7, 0, 1], [7, 4, 0, 1]];
    const meta = { bpm: 140, rank: 3, total: 515, duration_us: 11,
        gimmicks: { bpm_tl: [[5, 100]], stops: [[7, 9]], mines: [[11, 1, 3]] } };
    const shifted = changeSpeed(notes, meta, 12);
    assert.deepEqual(shifted.notes, [[0, 2, 2, 1], [2, 7, 0, 1], [4, 4, 0, 1]]);
    assert.deepEqual(shifted.meta, { ...meta, bpm: 280, duration_us: 6,
        gimmicks: { bpm_tl: [[2, 200]], stops: [[4, 4.5]], mines: [[6, 1, 3]] } });
    assert.equal(notes[0][2], 5);
    for (const n of [24, 48]) {
        const ev = Array.from({ length: n + 1 }, (_, j) => [Math.round(j * 1e6 / n), j % 7, 0, 1]);
        let seen;
        const result = scoreUpload(ev, meta, 12, (events, scaled) => {
            seen ??= scaled.bpm;
            return 13;
        });
        assert.equal(probeStart(result), n === 24 ? -12 : -24);
        assert.equal(seen, meta.bpm * 12 / n);
    }
});

test("sparse overlay rejects stale, incomplete, inconsistent and extraneous records", () => {
    const catalog = { generated: "now", count: 2, charts: [{h:"a",d:10},{h:"b",d:12}] };
    const make = (native, z) => ({...integrate(native, z, k => 10 + k * STEP), flags:[]});
    const overlay = {schema:"hc-19d-v1",catalogDate:"now",count:2,active:2,pending:0,
        rows:{a:make(10.001, .1),b:make(12,2)}};
    assert.equal(validateOverlay(catalog, overlay).a.raw, 10.001);
    assert.throws(() => validateOverlay(catalog, {...overlay, pending:1}));
    assert.throws(() => validateOverlay(catalog, {...overlay, catalogDate:"yesterday"}));
    assert.throws(() => validateOverlay(catalog, {...overlay, active:1, rows:{a:overlay.rows.a}}));
    assert.throws(() => validateOverlay(catalog, {...overlay, active:3, rows:{...overlay.rows,c:overlay.rows.b}}));
    const altered = structuredClone(overlay);
    altered.rows.b.grid[-START] += 3;
    assert.throws(() => validateOverlay(catalog, altered));
});

test("local upload worker measures a new high chart with the bundled weights only", async () => {
    const messages = [];
    const oldFetch = globalThis.fetch;
    globalThis.self = {postMessage: m => messages.push(m)};
    globalThis.fetch = async url => {
        assert.equal(url.href, new URL("../models/v42_weights.bin", import.meta.url).href);
        const bytes = readFileSync(url);
        return {ok:true, arrayBuffer:async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)};
    };
    try {
        await import("../src/v41Worker.js");
        const fixture = new TextEncoder().encode(["#TITLE HC 19d", "#BPM 260", "#RANK 3", "#TOTAL 500",
            ...Array.from({length:20}, (_,i) => [11,12,13,14,15,18,19].map((channel,k) =>
                "#" + String(i+1).padStart(3,"0") + channel + ":" +
                Array.from({length:16}, (_,j) => (k + i + j*3) % 7 < 5 ? "01" : "00").join(""))).flat()].join("\n"));
        await self.onmessage({ data: {type:"analyze", id:1, filename:"fixture.bms", buffer:fixture.buffer} });
        const base = messages.at(-1);
        assert.equal(base.type, "result", base.message);
        assert.deepEqual([base.record.e, base.record.d], [17.31, 17.92]);
        assert.equal(base.record._hc19, undefined);
        assert.ok(!messages.some(m => m.text?.includes("different speeds")));
        await self.onmessage({ data: {type:"analyze", id:2, filename:"fixture.bms", buffer:fixture.buffer, preview:true} });
        const final = messages.at(-1);
        assert.equal(final.type, "result", final.message);
        const probe = final.record._hc19;
        assert.deepEqual([final.record.e, final.record.d], [17.31, 17.92]);
        assert.ok(probe.raw > 10 && probe.grid.length > 1 && Number.isFinite(probe.hc));
        const replay = integrate(probe.raw, probe.z, k => probe.grid[k - START]);
        assert.equal(probe.hc, replay.hc);
        assert.equal(Math.round(probe.raw * 100)/100, final.record.d);
        await self.onmessage({ data: {type:"analyze", id:3, filename:"fixture.bms", buffer:fixture.buffer, preview:false} });
        assert.deepEqual(messages.at(-1).record, base.record);
    } finally {
        globalThis.fetch = oldFetch;
        delete globalThis.self;
    }
});
