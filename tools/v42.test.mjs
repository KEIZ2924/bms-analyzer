import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createAnalyzer} from "../sdk/js/bms-diff.mjs";
import {extractBundle} from "../src/v41Features.js";
import {V41Ensemble} from "../src/v41Model.js";

const read = name => readFileSync(new URL("../models/" + name, import.meta.url));
const manifest = JSON.parse(read("latest-v42.json"));
const bytes = read(manifest.weights_file);
const model = new V41Ensemble(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

test("expF manifest matches the int8 ensemble, and legacy SDKs stay on V4.1", () => {
    assert.equal(JSON.parse(read("latest.json")).weights_file, "v41_weights.bin");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), manifest.sha256);
    assert.equal(bytes.length, manifest.size_bytes);
    assert.equal(model.version, "v42");
    assert.equal(model.hard.length, 15);
    assert.equal(model.easy.length, 15);
    assert.deepEqual(model.dims, {sec_common:170, sec_full:207, evt_common:92, evt_full:98, glob_common:74, glob_full:106});
});

test("V4.2 appends common features without changing V4.1 or leaking TOTAL into HARD", () => {
    const notes = [];
    for (let i = 0; i < 96; i++) {
        for (const lane of [0, 2, i % 2 ? 4 : 5]) notes.push([i * 83000, lane, 0, 1]);
        notes.push([i * 83000 + (i % 2 ? 35000 : 9000), 6, 0, 1]);
    }
    const features = (total, version) => extractBundle(notes, {bpm: 180, rank: 2, total}, version);
    const old = features(240, "v41"), now = features(240, "v42"), high = features(600, "v42");
    assert.throws(() => model.predict(old), /layout/);
    assert.deepEqual(now.gc.slice(0, 55), old.gc);
    assert.deepEqual(now.gf.slice(74), old.gf.slice(55));
    for (const key of ["scPhases", "ec", "gc"]) assert.deepEqual(now[key], high[key]);
    for (const [i, {T, data}] of now.scPhases.entries()) {
        for (let t = 0; t < T; t++) {
            assert.deepEqual(data.slice(t * 170, t * 170 + 151), old.scPhases[i].data.slice(t * 151, (t+1) * 151));
        }
    }
    assert.ok(now.gc[61] > 0 && now.gc[63] > 0); // micro and delay staggers
    assert.ok(now.gc[68] > 0 && now.gc[70] > 0); // 170+ and multi-key hand runs
    const a = model.predict(now), b = model.predict(high);
    assert.ok(Number.isFinite(a.easy) && Number.isFinite(a.hard));
    assert.equal(a.hard, b.hard);
});

test("default SDK uses V4.2 and accepts V4.1 weights explicitly", () => {
    const fixture = Buffer.from(["#TITLE STEP4", "#BPM 180", "#RANK 2", "#TOTAL 300",
        ...Array.from({length:12}, (_,i) => [11,12,18,19].map(channel =>
            "#" + String(i+1).padStart(3,"0") + channel + ":" +
            (channel === 19 ? "01000000" : "01010101").repeat(4))).flat()].join("\n"));
    for (const path of [undefined, new URL("../models/v41_weights.bin", import.meta.url)]) {
        const result = createAnalyzer(path).analyzeBytes(fixture, "fixture.bms");
        assert.equal(result.modelVersion, path ? "v41" : "v42");
        assert.ok(Number.isFinite(result.easy) && Number.isFinite(result.hard));
        assert.deepEqual([result.easy, result.hard], path ? [5.82, 5.55] : [5.90, 5.47]);
    }
});
