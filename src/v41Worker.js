// Web Worker running the full 30-model V4.2 Dual-Head (EASY + HARD) ensemble locally in the browser.

import { parseV41, md5Hex } from "./v41Parser.js?v=20261215ui3";
import { extractBundle } from "./v41Features.js?v=42";
import { V41Ensemble } from "./v41Model.js?v=19d";
import { tnBand } from "./catalog.js?v=20261216tn";

let ensemblePromise = null;

async function getEnsemble() {
    if (!ensemblePromise) {
        ensemblePromise = (async () => {
            self.postMessage({ type: "status", text: "Loading the local V4.2 model (2.25 MiB)…" });
            const url = new URL("../models/v42_weights.bin", import.meta.url);
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`Model download failed · HTTP ${resp.status}`);
            const ab = await resp.arrayBuffer();
            return new V41Ensemble(ab);
        })();
    }
    return ensemblePromise;
}

function buildRecord(md5, filename, meta, diag, pred) {
    const lnr = meta.ln_ratio || 0;
    const lnc = meta.ln_coverage || 0;
    const scr = meta.scratch_ratio || 0;
    const vbf = diag.vibFrac || 0;
    const rat = diag.ratio || 0;
    const rnk = Math.round(diag.rank ?? 2);
    const bsp = diag.bpmSpanLog || 0;
    const stp = diag.stops || 0;
    const mns = diag.mines || 0;
    const hrnd = (meta.has_random || (meta.gimmicks && meta.gimmicks.has_neg_bpm)) ? 1 : 0;

    let flags = 0;
    if (lnr >= 0.20 || lnc >= 0.40) flags |= 1;
    else if (lnr >= 0.05 || lnc >= 0.15) flags |= 2;
    if (scr >= 0.15) flags |= 4;
    if (vbf >= 0.12) flags |= 8;
    if (rnk <= 1) flags |= 64;
    if (bsp >= 0.40 || stp >= 5) flags |= 128;
    if (mns >= 20) flags |= 256;

    const btl = ((meta.gimmicks && meta.gimmicks.bpm_tl) || []).map((x) => Number(x[1])).filter((v) => Number.isFinite(v) && v > 0);
    let bmin = btl.length ? Math.min(...btl) : Number(meta.bpm || 0);
    let bmax = btl.length ? Math.max(...btl) : Number(meta.bpm || 0);
    bmin = Math.round(bmin * 10) / 10;
    bmax = Math.round(bmax * 10) / 10;

    const rec = {
        h: md5,
        t: meta.title || filename,
        e: Math.round(pred.easy * 100) / 100,
        d: Math.round(pred.hard * 100) / 100,
        n: meta.notes,
        l: Math.round((meta.duration_us || 0) / 1e6),
        r: meta.rank ?? rnk,
        rat: Math.round(rat * 1000) / 1000,
        f: flags,
        tb: [],
        tl: [],
        _uploaded: true,
        _file: filename,
    };
    if (meta.subtitle) rec.s = meta.subtitle;
    if (meta.artist) rec.a = meta.artist;
    if (meta.total && meta.total > 0) rec.tot = Math.round(meta.total * 10) / 10;
    // Classify the same rounded EASY level and TOTAL as the catalog UI.
    const tn = tnBand(rec);
    if (tn.status === "low") rec.f |= 16;
    else if (tn.status === "high") rec.f |= 32;
    if (bmin > 0 || bmax > 0) rec.b = Math.abs(bmax - bmin) < 0.5 ? bmin : [bmin, bmax];
    if (lnr > 0 || lnc > 0) rec.ln = [lnr * 100, lnc * 100];
    rec.sc = scr * 100;
    rec.vb = vbf * 100;
    if (bsp >= 0.15 || stp >= 2 || mns >= 5 || hrnd) rec.sf = [Math.round(bsp * 100) / 100, stp, mns, hrnd];
    return rec;
}

self.onmessage = async (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "analyze") return;
    try {
        const ens = await getEnsemble();
        const u8 = new Uint8Array(msg.buffer);
        const md5 = md5Hex(u8);
        const { meta, notes } = parseV41(u8, msg.filename);
        if (meta.is_marathon) throw new Error("Charts 20 minutes or longer are not supported.");
        const bundle = extractBundle(notes, meta, ens.version);
        const pred = ens.predict(bundle);
        const record = buildRecord(md5, msg.filename, meta, bundle.diag, pred);
        if (msg.preview === true && pred.hard > 10) {
            const { scoreUpload } = await import("./hc19.js");
            self.postMessage({ type: "status", text: "Measuring HARD at different speeds locally…" });
            record._hc19 = scoreUpload(notes, meta, pred.hard, (events, header) =>
                ens.predict(extractBundle(events, header, ens.version), { hardOnly: true }).hard);
        }
        self.postMessage({ type: "result", id: msg.id, record });
    } catch (err) {
        self.postMessage({
            type: "error",
            id: msg.id,
            filename: msg.filename,
            message: err && err.message ? err.message : String(err),
        });
    }
};
