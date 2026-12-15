// Web Worker running the full 30-model V4.1 Dual-Head (EASY + HARD) ensemble locally in the browser.

import { parseV41, md5Hex } from "./v41Parser.js";
import { extractV41Bundle } from "./v41Features.js";
import { V41Ensemble } from "./v41Model.js";

let ensemblePromise = null;

async function getEnsemble() {
    if (!ensemblePromise) {
        ensemblePromise = (async () => {
            self.postMessage({ type: "status", text: "正在加载 V4.1 本地推理权重（2.14 MiB，仅首次加载）..." });
            const url = new URL("../models/v41_weights.bin", import.meta.url);
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`权重加载失败: HTTP ${resp.status}`);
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
    if (rat < 0.14) flags |= 16;
    else if (rat > 0.45) flags |= 32;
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
        r: rnk,
        rat: Math.round(rat * 1000) / 1000,
        f: flags,
        tb: [],
        tl: ["上传"],
        _uploaded: true,
        _file: filename,
    };
    if (meta.subtitle) rec.s = meta.subtitle;
    if (meta.artist) rec.a = meta.artist;
    if (meta.total && meta.total > 0) rec.tot = Math.round(meta.total * 10) / 10;
    if (bmin > 0 || bmax > 0) rec.b = Math.abs(bmax - bmin) < 0.5 ? bmin : [bmin, bmax];
    if (lnr >= 0.01 || lnc >= 0.02) rec.ln = [Math.round(lnr * 1000) / 10, Math.round(lnc * 1000) / 10];
    if (scr >= 0.05) rec.sc = Math.round(scr * 1000) / 10;
    if (vbf >= 0.05) rec.vb = Math.round(vbf * 1000) / 10;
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
        if (meta.is_marathon) throw new Error("暂不支持超长 Marathon（≥20 分钟）谱面");
        const bundle = extractV41Bundle(notes, meta);
        const pred = ens.predict(bundle);
        const record = buildRecord(md5, msg.filename, meta, bundle.diag, pred);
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
