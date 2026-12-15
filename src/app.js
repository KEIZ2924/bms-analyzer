// BMS Difficulty — 7K EASY & LR2 HARD Dual-Head Explorer + Local V4.1 Client-Side Analyzer

const DATA_URL = "data/charts.json";
const BMS_EXT_RE = /\.(bms|bme|bml|bmx)$/i;

const RANK_LABELS = {
    0: "VERY HARD (±8/24/40ms)",
    1: "HARD (±15/30/60ms)",
    2: "NORMAL (±18/40/100ms)",
    3: "EASY (±21/60/120ms)",
    4: "VERY EASY (±25/70/140ms)",
};

const GROUP_LABELS = {
    Main: "主流综合 / 现代发狂",
    Special: "特殊键型 / LN / 癖谱",
    Curated: "整合表 (不放逸)",
    Mapper: "个人 / 精选表",
    Archive: "大型聚合库",
};

function fmtLevel(y) {
    if (y === null || y === undefined || !Number.isFinite(y)) return "—";
    if (y >= -0.005) return `st${Math.max(0, y).toFixed(2)}`;
    if (y >= -13.005) return `sl${Math.max(0, y + 13).toFixed(2)}`;
    return `sr${(y + 26).toFixed(2)}`;
}

function parseLevelInput(str) {
    const s = (str || "").trim().toLowerCase();
    if (!s) return null;
    let m = s.match(/^st\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return parseFloat(m[1]);
    m = s.match(/^sl\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return parseFloat(m[1]) - 13;
    m = s.match(/^sr\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return parseFloat(m[1]) - 26;
    const v = parseFloat(s);
    return Number.isFinite(v) ? v : null;
}

function fmtDur(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function fmtBpm(b) {
    if (b === undefined || b === null) return "—";
    if (Array.isArray(b)) return `${b[0]}–${b[1]}`;
    return `${b}`;
}

function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}

function buildSpecialBadges(c, compact = true) {
    const frag = document.createDocumentFragment();
    const f = c.f || 0;
    const items = [];
    if (c._uploaded) items.push([compact ? "LOCAL" : "本地 V4.1 实测", "b-up"]);
    if (f & 1) {
        const pct = c.ln ? Math.round(c.ln[0]) : 0;
        items.push([pct >= 60 ? "Full LN" : (compact ? "LN" : `Heavy LN (${pct}%)`), "b-ln"]);
    } else if (f & 2) {
        const pct = c.ln ? Math.round(c.ln[0]) : 0;
        items.push([compact ? "MixLN" : `Mixed LN (${pct}%)`, "b-mln"]);
    }
    if (f & 4) items.push([compact ? "SCR" : `Scratch (${c.sc || 0}%)`, "b-scr"]);
    if (f & 8) items.push([compact ? "VIBRO" : `Vibro (${c.vb || 0}%)`, "b-vib"]);
    if (f & 64) items.push([c.r === 0 ? "R0" : "R1", "b-rk"]);
    if (f & 16) items.push([compact ? "LowTOT" : `Low TOTAL (${c.rat})`, "b-lt"]);
    if (f & 32) items.push([compact ? "HiTOT" : `High TOTAL (${c.rat})`, "b-ht"]);
    if (f & 128) items.push(["SOFLAN", "b-sf"]);
    if (f & 256) items.push(["MINE", "b-mn"]);

    const limit = compact ? 3 : items.length;
    for (let i = 0; i < Math.min(limit, items.length); i++) {
        frag.appendChild(el("span", `badge ${items[i][1]}`, items[i][0]));
    }
    if (compact && items.length > limit) {
        frag.appendChild(el("span", "badge", `+${items.length - limit}`));
    }
    return frag;
}

const state = {
    meta: null,
    tables: [],
    catalog: [],
    catalogByMd5: new Map(),
    uploaded: [],
    mode: "catalog", // "catalog" | "uploaded"
    filtered: [],
    sortKey: "e",
    sortAsc: false,
    page: 1,
    pageSize: 100,
    selectedMd5: null,
    worker: null,
    jobSeq: 0,
    pendingJobs: 0,
    totalBatchJobs: 0,
    doneBatchJobs: 0,
    batchErrors: [],
};

const dom = {
    modelBadge: document.getElementById("modelBadge"),
    fileInput: document.getElementById("fileInput"),
    dirInput: document.getElementById("dirInput"),
    uploadBtn: document.getElementById("uploadBtn"),
    uploadDirBtn: document.getElementById("uploadDirBtn"),
    sdkBtn: document.getElementById("sdkBtn"),
    sdkModal: document.getElementById("sdkModal"),
    closeSdkModal: document.getElementById("closeSdkModal"),
    sdkTitle: document.getElementById("sdkTitle"),
    sdkMeta: document.getElementById("sdkMeta"),
    dlWeightsLink: document.getElementById("dlWeightsLink"),
    releasesLink: document.getElementById("releasesLink"),
    copyShaBtn: document.getElementById("copyShaBtn"),
    uploadBanner: document.getElementById("uploadBanner"),
    uploadSummary: document.getElementById("uploadSummary"),
    addMoreBtn: document.getElementById("addMoreBtn"),
    backCatalogBtn: document.getElementById("backCatalogBtn"),
    filter: document.getElementById("filter"),
    tableFilter: document.getElementById("tableFilter"),
    specialFilter: document.getElementById("specialFilter"),
    rangeTarget: document.getElementById("rangeTarget"),
    minLvl: document.getElementById("minLvl"),
    maxLvl: document.getElementById("maxLvl"),
    resetBtn: document.getElementById("resetBtn"),
    count: document.getElementById("count"),
    statusBar: document.getElementById("statusBar"),
    results: document.getElementById("results"),
    tbody: document.querySelector("#results tbody"),
    ths: [...document.querySelectorAll("#results th[data-sort]")],
    pager: document.getElementById("pager"),
    firstPage: document.getElementById("firstPage"),
    prevPage: document.getElementById("prevPage"),
    nextPage: document.getElementById("nextPage"),
    lastPage: document.getElementById("lastPage"),
    pageLabel: document.getElementById("pageLabel"),
    pageSize: document.getElementById("pageSize"),
    detail: document.getElementById("detail"),
    closeDetail: document.getElementById("closeDetail"),
    detailTitle: document.getElementById("detailTitle"),
    detailArtist: document.getElementById("detailArtist"),
    detailHero: document.getElementById("detailHero"),
    detailIr: document.getElementById("detailIr"),
    detailBadges: document.getElementById("detailBadges"),
    detailStats: document.getElementById("detailStats"),
    detailTablesLabel: document.getElementById("detailTablesLabel"),
    detailTables: document.getElementById("detailTables"),
    detailLinks: document.getElementById("detailLinks"),
    footerInfo: document.getElementById("footerInfo"),
};

function enrichRow(c) {
    const tb = c.tb || [];
    const tv = c.tv || c.tl || [];
    const tvMap = new Map();
    for (let i = 0; i < tb.length; i++) {
        if (i < tv.length) tvMap.set(tb[i], tv[i]);
    }
    return {
        ...c,
        _he: Math.round((c.d - c.e) * 100) / 100,
        _tbSet: new Set(tb),
        _tvMap: tvMap,
        _q: `${c.t} ${c.s || ""} ${c.a || ""} ${c.h} ${tv.join(" ")} ${c._file || ""}`.toLowerCase(),
    };
}

function parseTableLevel(tag, sym) {
    if (!tag) return { hasNum: false, num: -Infinity, raw: "" };
    let rest = (sym && tag.startsWith(sym)) ? tag.slice(sym.length) : tag;
    rest = rest.trim();
    const m = rest.match(/^(-?\d+(?:\.\d+)?)([+-])?$/);
    if (m) {
        let num = parseFloat(m[1]);
        if (m[2] === "+") num += 0.5;
        else if (m[2] === "-") num -= 0.25;
        return { hasNum: true, num, raw: rest };
    }
    const m2 = rest.match(/(-?\d+(?:\.\d+)?)/);
    if (m2) return { hasNum: true, num: parseFloat(m2[1]), raw: rest };
    return { hasNum: false, num: -Infinity, raw: rest };
}

function getRowPrimaryTable(c) {
    const tb = c.tb || [];
    for (let i = 0; i < tb.length; i++) {
        const tid = tb[i];
        const tm = state.tables[tid];
        if (tm && tm.group !== "Archive") return tid;
    }
    return tb.length ? tb[0] : -1;
}

function getDisplayTags(c, activeTid) {
    const out = [];
    const seen = new Set();
    if (activeTid >= 0 && c._tvMap.has(activeTid)) {
        const cur = c._tvMap.get(activeTid);
        out.push({ tag: cur, current: true });
        seen.add(cur);
    }
    const tb = c.tb || [];
    const hasCurated = tb.some((tid) => state.tables[tid] && state.tables[tid].group !== "Archive");
    for (let i = 0; i < tb.length && out.length < 3; i++) {
        const tid = tb[i];
        if (tid === activeTid) continue;
        const tm = state.tables[tid];
        if (hasCurated && tm && tm.group === "Archive") continue;
        const tag = c._tvMap.get(tid);
        if (tag && !seen.has(tag)) {
            seen.add(tag);
            out.push({ tag, current: false });
        }
    }
    if (!out.length && c.tl && c.tl.length) {
        for (const tag of c.tl.slice(0, 3)) out.push({ tag, current: false });
    }
    return out;
}

function activeSource() {
    return state.mode === "uploaded" ? state.uploaded : state.catalog;
}

function populateTableSelect(tables) {
    const groups = new Map();
    for (const t of tables) {
        if (!t.count) continue;
        if (!groups.has(t.group)) groups.set(t.group, []);
        groups.get(t.group).push(t);
    }
    for (const [grp, list] of groups.entries()) {
        const og = document.createElement("optgroup");
        og.label = GROUP_LABELS[grp] || grp;
        for (const t of list) {
            const opt = document.createElement("option");
            opt.value = String(t.id);
            opt.textContent = `【${t.sym}】${t.name} (${t.count.toLocaleString()})`;
            og.appendChild(opt);
        }
        dom.tableFilter.appendChild(og);
    }
}

function applyFilters() {
    const src = activeSource();
    const q = dom.filter.value.trim().toLowerCase();
    const tidStr = dom.tableFilter.value;
    const tid = (state.mode === "catalog" && tidStr !== "") ? Number(tidStr) : -1;
    const sp = dom.specialFilter.value;
    const rKey = dom.rangeTarget.value;
    const minV = parseLevelInput(dom.minLvl.value);
    const maxV = parseLevelInput(dom.maxLvl.value);

    const out = [];
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (tid >= 0 && !c._tbSet.has(tid)) continue;
        if (sp) {
            const f = c.f || 0;
            if (sp === "ln_heavy" && !(f & 1)) continue;
            if (sp === "ln_any" && !(f & 3)) continue;
            if (sp === "scr" && !(f & 4)) continue;
            if (sp === "vibro" && !(f & 8)) continue;
            if (sp === "hard_easier" && c._he > -1.2) continue;
            if (sp === "hard_harder" && c._he < 1.2) continue;
            if (sp === "rank_tight" && !(f & 64)) continue;
            if (sp === "low_tot" && !(f & 16)) continue;
            if (sp === "high_tot" && !(f & 32)) continue;
            if (sp === "soflan" && !(f & 128)) continue;
            if (sp === "mine" && !(f & 256)) continue;
            if (sp === "has_ir" && !(c.ir && (c.ir[1] !== null || c.ir[2] !== null))) continue;
        }
        if (minV !== null && c[rKey] < minV) continue;
        if (maxV !== null && c[rKey] > maxV) continue;
        if (q && !c._q.includes(q)) continue;
        out.push(c);
    }

    state.filtered = out;
    sortFiltered();
    state.page = 1;
    renderTable();
}

function getActiveTid() {
    const tidStr = dom.tableFilter.value;
    return (state.mode === "catalog" && tidStr !== "") ? Number(tidStr) : -1;
}

function sortFiltered() {
    const k = state.sortKey;
    const dir = state.sortAsc ? 1 : -1;
    const activeTid = getActiveTid();

    if (k === "tbl") {
        state.filtered.sort((a, b) => {
            if (activeTid >= 0) {
                const sym = state.tables[activeTid]?.sym || "";
                const ka = parseTableLevel(a._tvMap.get(activeTid), sym);
                const kb = parseTableLevel(b._tvMap.get(activeTid), sym);
                if (ka.hasNum !== kb.hasNum) return ka.hasNum ? -1 : 1;
                if (ka.hasNum && ka.num !== kb.num) return dir * (ka.num - kb.num);
                if (ka.raw !== kb.raw) return dir * ka.raw.localeCompare(kb.raw, "ja");
                return b.e - a.e;
            }
            const ta = getRowPrimaryTable(a);
            const tb = getRowPrimaryTable(b);
            if (ta !== tb) {
                if (ta < 0) return 1;
                if (tb < 0) return -1;
                return ta - tb;
            }
            if (ta >= 0) {
                const sym = state.tables[ta]?.sym || "";
                const ka = parseTableLevel(a._tvMap.get(ta), sym);
                const kb = parseTableLevel(b._tvMap.get(ta), sym);
                if (ka.hasNum !== kb.hasNum) return ka.hasNum ? -1 : 1;
                if (ka.hasNum && ka.num !== kb.num) return dir * (ka.num - kb.num);
            }
            return b.e - a.e;
        });
        return;
    }

    state.filtered.sort((a, b) => {
        if (k === "t") return dir * a.t.localeCompare(b.t, "ja");
        if (k === "a") {
            const aa = a.a || "";
            const ba = b.a || "";
            if (!aa && !ba) return b.e - a.e;
            if (!aa) return 1;
            if (!ba) return -1;
            const cmp = aa.localeCompare(ba, "ja");
            return cmp !== 0 ? dir * cmp : (b.e - a.e);
        }
        const va = k === "he" ? a._he : (a[k] ?? -999);
        const vb = k === "he" ? b._he : (b[k] ?? -999);
        if (va !== vb) return dir * (va - vb);
        return b.e - a.e;
    });
}

function updateSortHeaders() {
    for (const th of dom.ths) {
        const k = th.dataset.sort;
        const base = th.dataset.label || th.textContent.replace(/[ ↑↓]+$/g, "");
        th.dataset.label = base;
        if (k === state.sortKey) {
            th.classList.add("active-sort");
            th.textContent = `${base} ${state.sortAsc ? "↑" : "↓"}`;
        } else {
            th.classList.remove("active-sort");
            th.textContent = base;
        }
    }
}

function renderTable() {
    updateSortHeaders();
    const src = activeSource();
    const total = state.filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * state.pageSize;
    const end = Math.min(total, start + state.pageSize);

    dom.count.textContent = `${total.toLocaleString()} / ${src.length.toLocaleString()} 首`;
    dom.pageLabel.textContent = `第 ${state.page} / ${totalPages} 页`;
    dom.firstPage.disabled = dom.prevPage.disabled = state.page <= 1;
    dom.nextPage.disabled = dom.lastPage.disabled = state.page >= totalPages;
    dom.pager.hidden = total <= state.pageSize;

    const activeTid = getActiveTid();
    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
        const c = state.filtered[i];
        const tr = document.createElement("tr");
        if (c.h === state.selectedMd5) tr.classList.add("active");
        tr.addEventListener("click", () => openDetail(c, tr));

        const tdChart = el("td");
        tdChart.appendChild(el("span", "chart-title", c.t));
        if (c.s) tdChart.appendChild(el("span", "chart-sub", c.s));
        tdChart.title = `${c.t}${c.s ? " " + c.s : ""}${c._file ? " (" + c._file + ")" : ""}`;
        tr.appendChild(tdChart);

        const tdArt = el("td", "col-artist", c.a || "—");
        if (c.a) tdArt.title = c.a;
        tr.appendChild(tdArt);

        tr.appendChild(el("td", "num val-easy", fmtLevel(c.e)));
        tr.appendChild(el("td", "num val-hard", fmtLevel(c.d)));

        const he = c._he;
        const heCls = he <= -1.0 ? "he-neg" : he >= 1.0 ? "he-pos" : "he-mid";
        tr.appendChild(el("td", `num ${heCls}`, `${he >= 0 ? "+" : ""}${he.toFixed(2)}`));

        const tdSp = el("td");
        tdSp.appendChild(buildSpecialBadges(c, true));
        tr.appendChild(tdSp);

        const tdTb = el("td");
        for (const item of getDisplayTags(c, activeTid)) {
            tdTb.appendChild(el("span", item.current ? "t-chip current" : "t-chip", item.tag));
        }
        tr.appendChild(tdTb);

        tr.appendChild(el("td", "num", c.n.toLocaleString()));
        tr.appendChild(el("td", "num", fmtDur(c.l)));

        frag.appendChild(tr);
    }
    dom.tbody.replaceChildren(frag);
    dom.results.hidden = false;
}

function makeHero(lbl, num, sub, cls) {
    const card = el("div", "hero-card");
    card.appendChild(el("div", "lbl", lbl));
    card.appendChild(el("div", `num ${cls || ""}`, num));
    card.appendChild(el("div", "sub", sub));
    return card;
}

function openDetail(c, trEl) {
    state.selectedMd5 = c.h;
    for (const row of dom.tbody.querySelectorAll("tr.active")) row.classList.remove("active");
    if (trEl) trEl.classList.add("active");

    dom.detailTitle.textContent = c.s ? `${c.t} ${c.s}` : c.t;
    dom.detailArtist.textContent = c._file
        ? `${c.a || "—"}  ·  ${c._file}`
        : (c.a || "—");

    const he = c._he;
    const heHint = he <= -1.5 ? "低TOTAL/尾杀 · HARD更易"
        : he >= 1.5 ? "中段硬墙 · HARD杀手"
        : Math.abs(he) <= 0.5 ? "EASY / HARD 均衡"
        : he < 0 ? "HARD 略易" : "HARD 略难";
    const heCls = he <= -1.0 ? "he-neg" : he >= 1.0 ? "he-pos" : "he-mid";

    dom.detailHero.replaceChildren(
        makeHero("EASY", fmtLevel(c.e), `raw ${c.e.toFixed(2)}`, "val-easy"),
        makeHero("HARD", fmtLevel(c.d), "LR2 HARD 标尺", "val-hard"),
        makeHero("H - E", `${he >= 0 ? "+" : ""}${he.toFixed(2)}`, heHint, heCls),
    );

    if (c.ir && c.ir[0] > 0) {
        dom.detailIr.hidden = false;
        const head = el("div", "ir-head");
        head.appendChild(el("span", "", "LR2IR 历史人类实测参考"));
        head.appendChild(el("span", "", `${c.ir[0].toLocaleString()} 人`));
        const row = el("div", "ir-row");
        if (c.ir[1] !== null) row.appendChild(el("span", "", `人类 EASY: ${fmtLevel(c.ir[1])}`));
        if (c.ir[2] !== null) row.appendChild(el("span", "", `人类 HARD: ${fmtLevel(c.ir[2])}`));
        if (c.ir[1] === null && c.ir[2] === null) row.appendChild(el("span", "", "样本未达 IRT 置信阈值"));
        dom.detailIr.replaceChildren(head, row);
    } else {
        dom.detailIr.hidden = true;
    }

    dom.detailBadges.replaceChildren(buildSpecialBadges(c, false));

    const stats = [
        ["Notes / 时长", `${c.n.toLocaleString()} · ${fmtDur(c.l)}`],
        ["BPM", fmtBpm(c.b)],
        ["#TOTAL / 回复率", `${c.tot ? c.tot : "默认"} (ratio ${c.rat.toFixed(3)})`],
        ["#RANK 判定", RANK_LABELS[c.r] || `RANK ${c.r}`],
        ["LN 占比 / 覆盖", c.ln ? `${c.ln[0]}% / ${c.ln[1]}%` : "0%"],
        ["皿 / Vibro", `SCR ${c.sc || 0}% · Vibro ${c.vb || 0}%`],
    ];
    if (c.sf) {
        stats.push(["变速 / 停顿 / 地雷", `span ${c.sf[0]} · stop ${c.sf[1]} · mine ${c.sf[2]}`]);
    }
    const sFrag = document.createDocumentFragment();
    for (const [k, v] of stats) {
        const box = el("div");
        box.appendChild(el("dt", "", k));
        box.appendChild(el("dd", "", v));
        sFrag.appendChild(box);
    }
    dom.detailStats.replaceChildren(sFrag);

    const tFrag = document.createDocumentFragment();
    for (const tid of c.tb || []) {
        const tm = state.tables[tid];
        if (!tm) continue;
        const lvlTag = c._tvMap.get(tid);
        const label = (lvlTag && lvlTag !== tm.sym) ? `【${tm.sym}】${tm.name} · ${lvlTag}` : `【${tm.sym}】${tm.name}`;
        const chip = el("span", "t-chip clickable", label);
        chip.title = `点击筛选 ${tm.name}`;
        chip.addEventListener("click", () => {
            if (state.mode !== "catalog") switchToCatalog();
            dom.tableFilter.value = String(tid);
            applyFilters();
        });
        tFrag.appendChild(chip);
    }
    dom.detailTablesLabel.hidden = tFrag.childNodes.length === 0;
    dom.detailTables.replaceChildren(tFrag);

    const bmsIr = el("a", "link-btn", "BMS-IR ↗");
    bmsIr.href = `https://www.bms-ir.org/new/song?songmd5=${c.h}`;
    bmsIr.target = "_blank"; bmsIr.rel = "noopener noreferrer";

    const lr2Ir = el("a", "link-btn", "LR2IR Archive ↗");
    lr2Ir.href = `https://lr2ir.com/charts/${c.h}`;
    lr2Ir.target = "_blank"; lr2Ir.rel = "noopener noreferrer";

    const copyBtn = el("button", "ghost md5-btn", `MD5: ${c.h.slice(0, 10)}…`);
    copyBtn.type = "button";
    copyBtn.title = `点击复制完整 MD5: ${c.h}`;
    copyBtn.addEventListener("click", () => {
        navigator.clipboard?.writeText(c.h);
        copyBtn.textContent = "已复制 MD5 ✓";
        setTimeout(() => { copyBtn.textContent = `MD5: ${c.h.slice(0, 10)}…`; }, 1500);
    });

    dom.detailLinks.replaceChildren(bmsIr, lr2Ir, copyBtn);
    dom.detail.hidden = false;
}

// ==================== CLIENT-SIDE UPLOAD & V4.1 WORKER ====================
function ensureWorker() {
    if (state.worker) return state.worker;
    const w = new Worker(new URL("./v41Worker.js?v=20261215b", import.meta.url), { type: "module" });
    w.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === "status") {
            dom.uploadSummary.textContent = msg.text;
            return;
        }
        if (msg.type === "result") {
            let rec = msg.record;
            const known = state.catalogByMd5.get(rec.h);
            if (known) {
                rec = {
                    ...rec,
                    tb: known.tb || [],
                    tv: known.tv || [],
                    ir: known.ir || undefined,
                };
            }
            const row = enrichRow(rec);
            const existIdx = state.uploaded.findIndex((x) => x.h === row.h && x._file === row._file);
            if (existIdx >= 0) state.uploaded[existIdx] = row;
            else state.uploaded.push(row);

            state.doneBatchJobs++;
            state.pendingJobs = Math.max(0, state.pendingJobs - 1);
            updateUploadBanner();
            applyFilters();
            if (state.uploaded.length === 1 || state.pendingJobs === 0) {
                const target = state.filtered.find((x) => x.h === row.h) || row;
                openDetail(target, null);
            }
            return;
        }
        if (msg.type === "error") {
            state.batchErrors.push(`${msg.filename}: ${msg.message}`);
            state.doneBatchJobs++;
            state.pendingJobs = Math.max(0, state.pendingJobs - 1);
            updateUploadBanner();
        }
    };
    w.onerror = (err) => {
        dom.uploadSummary.textContent = `本地推理引擎出错：${err.message || "Worker error"}`;
        state.pendingJobs = 0;
    };
    state.worker = w;
    return w;
}

function updateUploadBanner() {
    dom.uploadBanner.hidden = false;
    const errSuffix = state.batchErrors.length
        ? ` · 跳过 ${state.batchErrors.length} 首（${state.batchErrors.slice(0, 2).join("；")}${state.batchErrors.length > 2 ? "…" : ""}）`
        : "";
    if (state.pendingJobs > 0) {
        dom.uploadSummary.textContent = `本地 V4.1 推理中：${state.doneBatchJobs} / ${state.totalBatchJobs} 首（纯浏览器本地计算，不上传服务器）${errSuffix}`;
    } else {
        dom.uploadSummary.textContent = `本地 V4.1 分析完成：共 ${state.uploaded.length} 首（纯浏览器本地推理，不上传服务器）${errSuffix}`;
    }
}

async function handleFiles(fileList) {
    const files = [...fileList].filter((f) => BMS_EXT_RE.test(f.name));
    if (!files.length) {
        dom.uploadBanner.hidden = false;
        dom.uploadSummary.textContent = "未发现 .bms / .bme / .bml / .bmx 谱面文件。";
        return;
    }

    if (state.mode !== "uploaded") {
        state.mode = "uploaded";
        dom.tableFilter.disabled = true;
        dom.filter.value = "";
        dom.specialFilter.value = "";
        dom.minLvl.value = "";
        dom.maxLvl.value = "";
    }
    state.batchErrors = [];
    state.totalBatchJobs = files.length;
    state.doneBatchJobs = 0;
    state.pendingJobs += files.length;
    updateUploadBanner();

    const worker = ensureWorker();
    for (const file of files) {
        try {
            const buf = await file.arrayBuffer();
            const id = ++state.jobSeq;
            worker.postMessage({ type: "analyze", id, filename: file.name, buffer: buf }, [buf]);
        } catch (err) {
            state.batchErrors.push(`${file.name}: 读取失败`);
            state.doneBatchJobs++;
            state.pendingJobs = Math.max(0, state.pendingJobs - 1);
            updateUploadBanner();
        }
    }
}

function switchToCatalog() {
    state.mode = "catalog";
    dom.uploadBanner.hidden = true;
    dom.tableFilter.disabled = false;
    dom.detail.hidden = true;
    state.selectedMd5 = null;
    applyFilters();
}

function bindEvents() {
    let timer = 0;
    const debounced = () => { clearTimeout(timer); timer = setTimeout(applyFilters, 120); };
    dom.filter.addEventListener("input", debounced);
    dom.minLvl.addEventListener("input", debounced);
    dom.maxLvl.addEventListener("input", debounced);
    dom.tableFilter.addEventListener("change", applyFilters);
    dom.specialFilter.addEventListener("change", applyFilters);
    dom.rangeTarget.addEventListener("change", applyFilters);

    dom.resetBtn.addEventListener("click", () => {
        dom.filter.value = "";
        dom.tableFilter.value = "";
        dom.specialFilter.value = "";
        dom.minLvl.value = "";
        dom.maxLvl.value = "";
        state.sortKey = "e";
        state.sortAsc = false;
        applyFilters();
    });

    // Upload buttons & inputs
    dom.uploadBtn.addEventListener("click", () => { dom.fileInput.value = ""; dom.fileInput.click(); });
    dom.addMoreBtn.addEventListener("click", () => { dom.fileInput.value = ""; dom.fileInput.click(); });
    dom.uploadDirBtn.addEventListener("click", () => { dom.dirInput.value = ""; dom.dirInput.click(); });
    dom.fileInput.addEventListener("change", (e) => { if (e.target.files?.length) handleFiles(e.target.files); });
    dom.dirInput.addEventListener("change", (e) => { if (e.target.files?.length) handleFiles(e.target.files); });
    dom.backCatalogBtn.addEventListener("click", switchToCatalog);

    // Model / SDK modal
    let manifestLoaded = false;
    let currentSha = "7c160642a65b23a8bcf9870c76960c693895d0d14d9844aac418fdb1c08ef67a";
    dom.sdkBtn.addEventListener("click", async () => {
        dom.sdkModal.showModal();
        if (!manifestLoaded) {
            manifestLoaded = true;
            try {
                const r = await fetch("models/latest.json");
                if (r.ok) {
                    const m = await r.json();
                    const mb = ((m.size_bytes || 0) / 1048576).toFixed(2);
                    dom.sdkTitle.textContent = `模型下载与本地接入 · v${m.latest}`;
                    dom.sdkMeta.textContent = `${m.license || "MIT"} 协议 · 发布于 ${m.released} · 全 ${m.models_count || 30} 模型（${mb} MiB）· 纯本地零后端推理`;
                    if (m.weights_file) {
                        dom.dlWeightsLink.href = `models/${m.weights_file}`;
                        dom.dlWeightsLink.download = m.weights_file;
                        dom.dlWeightsLink.textContent = `⬇ 下载权重 (${m.weights_file})`;
                    }
                    if (m.releases_page) dom.releasesLink.href = m.releases_page;
                    if (m.sha256) {
                        currentSha = m.sha256;
                        dom.copyShaBtn.textContent = `SHA-256: ${currentSha.slice(0, 12)}…`;
                        dom.copyShaBtn.title = `点击复制完整 SHA-256: ${currentSha}`;
                    }
                }
            } catch {}
        }
    });
    dom.closeSdkModal.addEventListener("click", () => dom.sdkModal.close());
    dom.sdkModal.addEventListener("click", (e) => { if (e.target === dom.sdkModal) dom.sdkModal.close(); });
    dom.copyShaBtn.addEventListener("click", () => {
        navigator.clipboard?.writeText(currentSha);
        const orig = dom.copyShaBtn.textContent;
        dom.copyShaBtn.textContent = "已复制 SHA-256 ✓";
        setTimeout(() => { dom.copyShaBtn.textContent = orig; }, 1500);
    });
    for (const btn of document.querySelectorAll(".copy-snip")) {
        btn.addEventListener("click", () => {
            const pre = document.getElementById(btn.dataset.copy);
            if (!pre) return;
            navigator.clipboard?.writeText(pre.textContent);
            btn.textContent = "已复制 ✓";
            setTimeout(() => { btn.textContent = "复制"; }, 1400);
        });
    }

    // Drag & drop anywhere on page
    let dragDepth = 0;
    window.addEventListener("dragenter", (e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
            e.preventDefault();
            dragDepth++;
            document.body.classList.add("dragging");
        }
    });
    window.addEventListener("dragover", (e) => {
        if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    });
    window.addEventListener("dragleave", () => {
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) document.body.classList.remove("dragging");
    });
    window.addEventListener("drop", (e) => {
        dragDepth = 0;
        document.body.classList.remove("dragging");
        if (e.dataTransfer?.files?.length) {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
        }
    });

    for (const th of dom.ths) {
        th.addEventListener("click", () => {
            const k = th.dataset.sort;
            if (state.sortKey === k) state.sortAsc = !state.sortAsc;
            else {
                state.sortKey = k;
                state.sortAsc = (k === "t" || k === "a");
            }
            sortFiltered();
            state.page = 1;
            renderTable();
        });
    }

    dom.firstPage.addEventListener("click", () => { state.page = 1; renderTable(); window.scrollTo(0, 0); });
    dom.prevPage.addEventListener("click", () => { state.page--; renderTable(); window.scrollTo(0, 0); });
    dom.nextPage.addEventListener("click", () => { state.page++; renderTable(); window.scrollTo(0, 0); });
    dom.lastPage.addEventListener("click", () => {
        state.page = Math.max(1, Math.ceil(state.filtered.length / state.pageSize));
        renderTable(); window.scrollTo(0, 0);
    });
    dom.pageSize.addEventListener("change", () => {
        state.pageSize = Number(dom.pageSize.value) || 100;
        state.page = 1;
        renderTable();
    });
    dom.closeDetail.addEventListener("click", () => {
        dom.detail.hidden = true;
        state.selectedMd5 = null;
        for (const row of dom.tbody.querySelectorAll("tr.active")) row.classList.remove("active");
    });
}

async function init() {
    bindEvents();
    try {
        const resp = await fetch(DATA_URL);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        state.meta = data;
        state.tables = data.tables || [];
        state.catalog = (data.charts || []).map(enrichRow);
        state.catalogByMd5 = new Map(state.catalog.map((c) => [c.h, c]));

        populateTableSelect(state.tables);
        const activeTableCount = state.tables.filter((t) => t.count > 0).length;
        const tcEl = document.getElementById("tableCountMeta");
        if (tcEl && activeTableCount > 0) tcEl.textContent = String(activeTableCount);
        dom.statusBar.hidden = true;
        dom.footerInfo.textContent =
            `${data.model || "Model V4.1"} · ${state.catalog.length.toLocaleString()} charts · ${activeTableCount} tables · updated ${(data.generated || "").slice(0, 10)}`;
        if (state.mode === "catalog") applyFilters();
    } catch (err) {
        dom.statusBar.textContent = `加载数据失败：${err.message}（请确认已生成 data/charts.json）`;
        dom.statusBar.style.color = "var(--danger)";
    }
}

init();
