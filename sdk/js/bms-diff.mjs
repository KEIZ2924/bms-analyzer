#!/usr/bin/env node
// Zero-dependency Node.js 18+ SDK & CLI for BMS Difficulty Model V4.2 (EASY + LR2 HARD).
//
// Library usage:
//   import { createAnalyzer, fmtLevel, checkModelUpdate } from "./sdk/js/bms-diff.mjs";
//   const analyzer = createAnalyzer();
//   const res = analyzer.analyzeFile("path/to/chart.bms");
//
// CLI usage:
//   node sdk/js/bms-diff.mjs <chart.bms | folder> [...] [--json] [--weights path/to/v42_weights.bin]
//   node sdk/js/bms-diff.mjs --check-update [--manifest URL]
//   node sdk/js/bms-diff.mjs --update [--weights path/to/v42_weights.bin]

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseV41, md5Hex } from "../../src/v41Parser.js";
import { extractBundle } from "../../src/v41Features.js";
import { V41Ensemble } from "../../src/v41Model.js";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_WEIGHTS = resolve(__filename, "../../../models/v42_weights.bin");
const DEFAULT_MANIFEST_URL = "https://keiz2924.github.io/bms-analyzer/models/latest-v42.json";
const BMS_EXT_RE = /\.(bms|bme|bml|bmx)$/i;

export function fmtLevel(y) {
    if (y === null || y === undefined || !Number.isFinite(y)) return "—";
    if (y >= -0.005) return `st${Math.max(0, y).toFixed(2)}`;
    if (y >= -13.005) return `sl${Math.max(0, y + 13).toFixed(2)}`;
    return `sr${(y + 26).toFixed(2)}`;
}

export function sha256File(filePath) {
    const h = createHash("sha256");
    h.update(readFileSync(filePath));
    return h.digest("hex");
}

function buildFlags(meta, diag) {
    const lnr = meta.ln_ratio || 0;
    const lnc = meta.ln_coverage || 0;
    const scr = meta.scratch_ratio || 0;
    const vbf = diag.vibFrac || 0;
    const rat = diag.ratio || 0;
    const rnk = Math.round(diag.rank ?? 2);
    const bsp = diag.bpmSpanLog || 0;
    const stp = diag.stops || 0;
    const mns = diag.mines || 0;
    const tags = [];
    if (lnr >= 0.20 || lnc >= 0.40) tags.push(lnr >= 0.60 ? "FullLN" : "LN");
    else if (lnr >= 0.05 || lnc >= 0.15) tags.push("MixLN");
    if (scr >= 0.15) tags.push("SCR");
    if (vbf >= 0.12) tags.push("VIBRO");
    if (rnk <= 1) tags.push(`R${rnk}`);
    if (rat < 0.14) tags.push("LowTOT");
    else if (rat > 0.45) tags.push("HiTOT");
    if (bsp >= 0.40 || stp >= 5) tags.push("SOFLAN");
    if (mns >= 20) tags.push("MINE");
    return tags;
}

export function createAnalyzer(weightsPath = DEFAULT_WEIGHTS) {
    const buf = readFileSync(weightsPath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const ensemble = new V41Ensemble(ab);

    function analyzeBytes(bytes, filename = "") {
        const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        const md5 = md5Hex(u8);
        const { meta, notes } = parseV41(u8, filename);
        if (meta.is_marathon) throw new Error("Marathon chart (>=20 min) is not supported");
        const bundle = extractBundle(notes, meta, ensemble.version);
        const pred = ensemble.predict(bundle);
        const easy = Math.round(pred.easy * 100) / 100;
        const hard = Math.round(pred.hard * 100) / 100;
        const he = Math.round((hard - easy) * 100) / 100;
        const btl = ((meta.gimmicks && meta.gimmicks.bpm_tl) || []).map((x) => Number(x[1])).filter((v) => Number.isFinite(v) && v > 0);
        const minBpm = btl.length ? Math.round(Math.min(...btl) * 10) / 10 : Math.round((meta.bpm || 0) * 10) / 10;
        const maxBpm = btl.length ? Math.round(Math.max(...btl) * 10) / 10 : minBpm;

        return {
            md5,
            file: filename || null,
            title: meta.title,
            subtitle: meta.subtitle || "",
            artist: meta.artist || "",
            easy,
            hard,
            he,
            easyLabel: fmtLevel(easy),
            hardLabel: fmtLevel(hard),
            notes: meta.notes,
            durationSec: Math.round((meta.duration_us || 0) / 1e6),
            total: meta.total,
            ratio: Math.round(bundle.diag.ratio * 1000) / 1000,
            rank: Math.round(bundle.diag.rank ?? 2),
            minBpm,
            maxBpm,
            lnRatio: Math.round((meta.ln_ratio || 0) * 1000) / 1000,
            lnCoverage: Math.round((meta.ln_coverage || 0) * 1000) / 1000,
            scratchRatio: Math.round((meta.scratch_ratio || 0) * 1000) / 1000,
            vibroFrac: Math.round((bundle.diag.vibFrac || 0) * 1000) / 1000,
            stops: bundle.diag.stops || 0,
            mines: bundle.diag.mines || 0,
            tags: buildFlags(meta, bundle.diag),
            modelVersion: ensemble.version,
        };
    }

    function analyzeFile(filePath) {
        const bytes = readFileSync(filePath);
        return analyzeBytes(bytes, basename(filePath));
    }

    return { version: ensemble.version, weightsPath, analyzeBytes, analyzeFile };
}

export async function checkModelUpdate(weightsPath = DEFAULT_WEIGHTS, manifestUrl = DEFAULT_MANIFEST_URL) {
    const resp = await fetch(manifestUrl);
    if (!resp.ok) throw new Error(`Manifest fetch failed: HTTP ${resp.status}`);
    const manifest = await resp.json();
    let localSha = null;
    try { localSha = sha256File(weightsPath); } catch {}
    const upToDate = Boolean(localSha && manifest.sha256 && localSha.toLowerCase() === manifest.sha256.toLowerCase());
    return { upToDate, localSha, manifest };
}

export async function updateWeights(weightsPath = DEFAULT_WEIGHTS, manifestUrl = DEFAULT_MANIFEST_URL) {
    const info = await checkModelUpdate(weightsPath, manifestUrl);
    if (info.upToDate) return { updated: false, version: info.manifest.latest, sha256: info.localSha };
    const urls = [info.manifest.pages_mirror, info.manifest.release_url].filter(Boolean);
    let data = null;
    let lastErr = null;
    for (const u of urls) {
        try {
            const r = await fetch(u);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            data = Buffer.from(await r.arrayBuffer());
            break;
        } catch (err) {
            lastErr = err;
        }
    }
    if (!data) throw new Error(`Failed to download weights: ${lastErr?.message || "unknown error"}`);
    const gotSha = createHash("sha256").update(data).digest("hex");
    if (info.manifest.sha256 && gotSha !== info.manifest.sha256.toLowerCase()) {
        throw new Error(`SHA-256 mismatch: expected ${info.manifest.sha256}, got ${gotSha}`);
    }
    const tmp = `${weightsPath}.tmp`;
    writeFileSync(tmp, data);
    renameSync(tmp, weightsPath);
    return { updated: true, version: info.manifest.latest, sha256: gotSha, bytes: data.length };
}

function collectBmsFiles(targets) {
    const files = [];
    const walk = (p) => {
        const st = statSync(p);
        if (st.isDirectory()) {
            for (const ent of readdirSync(p, { withFileTypes: true })) {
                walk(join(p, ent.name));
            }
        } else if (st.isFile() && BMS_EXT_RE.test(p)) {
            files.push(p);
        }
    };
    for (const t of targets) walk(t);
    return files;
}

async function runCli() {
    const args = process.argv.slice(2);
    let weightsPath = DEFAULT_WEIGHTS;
    let manifestUrl = DEFAULT_MANIFEST_URL;
    let asJson = false;
    let doCheck = false;
    let doUpdate = false;
    const targets = [];

    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--json") asJson = true;
        else if (a === "--check-update") doCheck = true;
        else if (a === "--update") doUpdate = true;
        else if (a === "--weights" && args[i + 1]) weightsPath = resolve(args[++i]);
        else if (a === "--manifest" && args[i + 1]) manifestUrl = args[++i];
        else if (a === "-h" || a === "--help") {
            console.log(
                "BMS Difficulty V4.2 CLI (zero-dependency Node.js 18+)\n\n" +
                "Usage:\n" +
                "  node sdk/js/bms-diff.mjs <chart.bms | folder> [...] [--json] [--weights path]\n" +
                "  node sdk/js/bms-diff.mjs --check-update [--manifest URL]\n" +
                "  node sdk/js/bms-diff.mjs --update [--weights path] [--manifest URL]\n"
            );
            return;
        } else {
            targets.push(a);
        }
    }

    if (doCheck) {
        const res = await checkModelUpdate(weightsPath, manifestUrl);
        if (asJson) console.log(JSON.stringify(res, null, 2));
        else {
            console.log(`Latest stable: v${res.manifest.latest} (${res.manifest.released})`);
            console.log(`Status: ${res.upToDate ? "UP TO DATE" : "UPDATE AVAILABLE"}`);
            console.log(`Remote SHA-256: ${res.manifest.sha256}`);
            console.log(`Local  SHA-256: ${res.localSha || "(not found)"}`);
        }
        return;
    }

    if (doUpdate) {
        const res = await updateWeights(weightsPath, manifestUrl);
        console.log(asJson ? JSON.stringify(res, null, 2) : (
            res.updated
                ? `Updated weights to v${res.version} (${res.bytes} bytes, sha256=${res.sha256})`
                : `Already up to date (v${res.version}, sha256=${res.sha256})`
        ));
        return;
    }

    if (!targets.length) {
        console.error("Error: specify at least one .bms/.bme/.bml file or folder (or --help).");
        process.exitCode = 1;
        return;
    }

    const analyzer = createAnalyzer(weightsPath);
    const files = collectBmsFiles(targets);
    const results = [];
    for (const f of files) {
        try {
            const r = analyzer.analyzeFile(f);
            results.push(r);
            if (!asJson) {
                const heStr = `${r.he >= 0 ? "+" : ""}${r.he.toFixed(2)}`;
                const tagStr = r.tags.length ? ` [${r.tags.join(",")}]` : "";
                const fullTitle = r.subtitle ? `${r.title} ${r.subtitle}` : r.title;
                console.log(`${r.easyLabel.padStart(7)} | ${r.hardLabel.padStart(7)} (${heStr.padStart(6)}) | n=${String(r.notes).padStart(4)} | ${fullTitle}${tagStr}`);
            }
        } catch (err) {
            if (!asJson) console.error(`[SKIP] ${f}: ${err.message}`);
            else results.push({ file: f, error: err.message });
        }
    }
    if (asJson) console.log(JSON.stringify(results, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
    runCli().catch((err) => {
        console.error(err.message || err);
        process.exitCode = 1;
    });
}
