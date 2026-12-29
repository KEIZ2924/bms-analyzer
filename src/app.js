// BMS Difficulty — 7K EASY & LR2 HARD Dual-Head Explorer + Local V4.2 Client-Side Analyzer

const options = new URLSearchParams(location.search);
const preview = options.get("model") === "19d";
let use19 = preview && options.get("view") !== "v42";
let hc19;
const BMS_EXT_RE = /\.(bms|bme|bml|bmx)$/i;

import { judge, ratio, fmtRatio, tnBand, offset, extrapolation, hasIr, pct, lnLabel, parseTableLevel, compareTableLevels, tableLevels, filters } from "./catalog.js?v=20261216rating";

const mobile = matchMedia("(max-width: 860px)");
const byId = id => document.getElementById(id);
const prefsKey = "bms_diff_visible_v2";
const defaultColumns = ["t", "e", "d", "he", "f", "bpm", "rat", "tbl", "n"];
const mobileKeys = ["t", "e", "d", "he", "n", "tbl", "bpm", "rat"];
const fixedColumns = ["t", "e", "d"];
const selectedFilters = new Set();
const allFilters = filters.flatMap(([, options]) => options);
const visible = new Set(defaultColumns);
const FILTER_CONFLICTS = [
    ["outside", "regular"], ["hard_easier", "hard_harder"],
    ["low_tot", "high_tot"], ["ln_any", "no_ln"], ["ln_heavy", "no_ln"],
];

const GROUP_LABELS = {
    Main: "Main tables",
    Special: "Specialized tables",
    Curated: "Curated collections",
    Mapper: "Personal tables",
    Archive: "Archives",
};

function fmtLevel(y) {
    if (y === null || y === undefined || !Number.isFinite(y)) return "—";
    if (y >= -0.005) return `st${Math.max(0, y).toFixed(2)}`;
    if (y >= -13.005) return `sl${Math.max(0, y + 13).toFixed(2)}`;
    return `sr${(y + 26).toFixed(2)}`;
}

function renderRating(node, score) {
    node.textContent = fmtLevel(score);
    const side = extrapolation(score);
    if (side) {
        node.classList.add("extrapolated-" + side);
        node.title = side === "low" ? "Below sr1. Use with caution." : "Above st12. Use with caution.";
    }
    return node;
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
    return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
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

const COL_STORAGE_KEY = "bms_diff_col_widths_v2";
const COL_DEFS = [
    { key: "t",   def: 315, min: 125, max: 720 },
    { key: "a",   def: 154, min: 85,  max: 420 },
    { key: "e",   def: 84, min: 70,  max: 110 },
    { key: "d",   def: 84, min: 70,  max: 110 },
    { key: "he",  def: 70, min: 58,  max: 100 },
    { key: "ir",  def: 154, min: 100,  max: 210 },
    { key: "f",   def: 190, min: 100,  max: 420 },
    { key: "bpm", def: 105, min: 72,  max: 140 },
    { key: "rat", def: 133, min: 106, max: 200 },
    { key: "r",   def: 110, min: 100,  max: 144  },
    { key: "tbl", def: 216, min: 105,  max: 520 },
    { key: "n",   def: 78, min: 65,  max: 100 },
    { key: "l",   def: 67, min: 54,  max: 85  },
];

const badgeStyles = {
    "In range": "b-up", "Outside": "b-ht", "LR2IR": "b-up",
    "H−E ≤ −1.2": "b-lt", "H−E ≥ +1.2": "b-rk",
    "Any LN": "b-mln", "Light LN": "b-mln", "Mixed LN": "b-mln", "LN": "b-ln", "LN-heavy": "b-ln",
    "Scratch": "b-scr", "Vibro": "b-vib", "SOFLAN": "b-sf", "Stops": "b-sf", "Mines": "b-mn",
    "HARD JUDGE": "b-rk", "VH JUDGE": "b-vh", "Low T/N": "b-lt", "High T/N": "b-ht", "Local": "b-up",
};

function badge(name, hint = "") {
    const tag = el("span", "badge " + (badgeStyles[name] || "b-neutral"), name);
    if (hint) tag.title = hint;
    return tag;
}

function buildSpecialBadges(c, mode = "table") {
    const frag = document.createDocumentFragment();
    const add = (name, hint) => frag.appendChild(badge(name, hint));
    const f = c.f || 0;
    if (c._uploaded) add("Local");
    if (c.ln && ((f & 3) || mode === "detail" || selectedFilters.has("ln_any"))) {
        add(lnLabel(c), `LN notes ${pct(c.ln[0])}, hold time ${pct(c.ln[1])}`);
    }
    if (f & 4) add("Scratch", "Open chart details for the scratch percentage");
    if (f & 8) add("Vibro", `Fast fixed-shape repeats (5+ strikes per key at 170 BPM 16ths or faster): ${pct(c.vb ?? 0)}`);
    if (c.r === 0 || c.r === 1) {
        const [name, label, windows] = judge(c);
        add(name, label + " · " + windows);
    }
    const tn = tnBand(c);
    if (tn.status === "low" || tn.status === "high") {
        const low = tn.status === "low";
        const threshold = low ? `< ${fmtRatio(tn.low)}` : `> ${fmtRatio(tn.high)}`;
        const medianHint = mode === "detail" ? "" : ` · level median ${fmtRatio(tn.med)}`;
        add(low ? "Low T/N" : "High T/N", `T/N ${fmtRatio(c._ratio)} (${threshold}${medianHint})`);
    }
    if (f & 128) {
        if (c.sf?.[0] >= 0.4) add("SOFLAN", "Scroll speed changes");
        if (c.sf?.[1] >= 5) add("Stops", c.sf[1] + " stops");
    }
    if (f & 256) add("Mines", (c.sf?.[2] ?? "20+") + " mines");
    return frag;
}

function filterBadges(names) {
    const group = el("span", "filter-badges");
    for (const name of [names].flat()) {
        if (group.childElementCount) group.append(" or ");
        group.append(badge(name));
    }
    return group;
}

function updateFilters() {
    for (const box of byId("filterChoices").querySelectorAll("input")) {
        box.checked = selectedFilters.has(box.value);
    }
    const active = byId("activeFilters");
    active.replaceChildren();
    for (const [key, names, , note] of allFilters) {
        if (!selectedFilters.has(key)) continue;
        const btn = el("button", "filter-chip");
        const tags = filterBadges(names);
        btn.setAttribute("aria-label", "Remove filter " + tags.textContent);
        if (note) btn.title = note;
        btn.append(tags, "×");
        btn.onclick = () => {
            selectedFilters.delete(key);
            updateFilters();
        };
        active.appendChild(btn);
    }
    applyFilters();
}

function initControls() {
    for (const btn of document.querySelectorAll("[data-dialog]")) {
        const panel = byId(btn.dataset.dialog);
        btn.onclick = () => panel.showModal();
        panel.onclick = event => { if (event.target === panel) panel.close(); };
    }
    byId("allCharts").onclick = () => {
        dom.tableFilter.value = dom.tableFilter.value ? "" : stellaId();
        applyFilters();
    };
    for (const [title, choices] of filters) {
        const list = el("div", "choices");
        byId("filterChoices").append(el("h3", "", title), list);
        for (const [key, names, , note] of choices) {
            const label = el("label");
            const box = el("input");
            box.type = "checkbox";
            box.value = key;
            box.onchange = () => {
                if (box.checked) {
                    for (const pair of FILTER_CONFLICTS) {
                        if (pair.includes(key)) selectedFilters.delete(pair.find(k => k !== key));
                    }
                    selectedFilters.add(key);
                } else selectedFilters.delete(key);
                updateFilters();
            };
            const content = el("span", "filter-option");
            content.append(filterBadges(names));
            if (note) content.append(el("span", "filter-note", note));
            label.append(box, content);
            list.appendChild(label);
        }
    }
    byId("clearFilters").onclick = () => {
        selectedFilters.clear();
        updateFilters();
    };
    try {
        const saved = JSON.parse(localStorage.getItem(prefsKey));
        if (Array.isArray(saved)) {
            visible.clear();
            for (const key of [...fixedColumns, ...saved]) visible.add(key);
        }
    } catch {}
    for (const th of dom.ths) {
        const key = th.dataset.col;
        const name = th.textContent;
        th.tabIndex = 0;
        th.onkeydown = onEnter;
        const box = el("input");
        box.type = "checkbox";
        box.value = key;
        box.disabled = fixedColumns.includes(key);
        box.checked = visible.has(key);
        box.onchange = () => {
            if (box.checked) visible.add(key);
            else visible.delete(key);
            try { localStorage.setItem(prefsKey, JSON.stringify([...visible])); } catch {}
            refreshColumns();
        };
        const label = el("label");
        label.append(box, name);
        byId("columnChoices").appendChild(label);
        if (mobileKeys.includes(key)) {
            for (const dir of ["↓", "↑"]) byId("mobileSort").add(new Option(name + " " + dir, key + dir));
        }
    }
    byId("mobileSort").onchange = event => {
        state.sortKey = event.target.value.slice(0, -1);
        state.sortAsc = event.target.value.endsWith("↑");
        sortFiltered();
        state.page = 1;
        renderTable();
    };
    mobile.onchange = () => {
        closeDetail();
        refreshColumns();
    };
    const sheet = byId("mobileSheet");
    sheet.onclick = event => { if (event.target === sheet) closeDetail(); };
    sheet.addEventListener("cancel", e => { e.preventDefault(); closeDetail(); });
    document.addEventListener("keydown", e => {
        if (e.key !== "Escape") return;
        if (!document.querySelector("dialog[open]")) closeDetail();
    });
}

function onEnter(e) {
    if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.currentTarget.click();
    }
}

function stellaId() {
    return String(state.tables.find(t => t.key === "st")?.id ?? "");
}

function refreshColumns() {
    if (mobile.matches ? !mobileKeys.includes(state.sortKey) : !visible.has(state.sortKey)) {
        state.sortKey = "e";
        state.sortAsc = false;
        sortFiltered();
    }
    applyColWidths();
    renderTable();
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
    selectedChart: null,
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
    tableLevels: byId("tableLevels"),
    specialFilter: document.getElementById("specialFilter"),
    rangeTarget: document.getElementById("rangeTarget"),
    minLvl: document.getElementById("minLvl"),
    maxLvl: document.getElementById("maxLvl"),
    resetBtn: document.getElementById("resetBtn"),
    resetColsBtn: document.getElementById("resetColsBtn"),
    colGroup: document.getElementById("colGroup"),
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

function updateHard(row) {
    row.d = use19 && row._hc19 ? Number(row._hc19.hc.toFixed(2)) : row._baseHard;
    row._he = Math.round((row.d - row.e) * 100) / 100;
    return row;
}

function setHardVersion(enabled) {
    if (use19 !== enabled) {
        closeDetail();
        use19 = enabled;
        state.catalog.forEach(updateHard);
        state.uploaded.forEach(updateHard);
        const url = new URL(location.href);
        if (enabled) url.searchParams.delete("view");
        else url.searchParams.set("view", "v42");
        history.replaceState(null, "", url);
        applyFilters();
    }
    byId("nativeHC").setAttribute("aria-pressed", String(!enabled));
    byId("freqHC").setAttribute("aria-pressed", String(enabled));
}

function enrichRow(c) {
    const tb = c.tb || [];
    const tv = c.tv || c.tl || [];
    const tvMap = new Map();
    for (let i = 0; i < tb.length; i++) {
        if (i < tv.length) tvMap.set(tb[i], tv[i]);
    }
    return updateHard({
        ...c,
        _baseHard: c.d,
        _ratio: ratio(c),
        _tbSet: new Set(tb),
        _tvMap: tvMap,
        _q: `${c.t} ${c.s || ""} ${c.a || ""} ${c.h} ${tv.join(" ")} ${c._file || ""}`.toLowerCase(),
    });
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

function getDisplayTags(c, activeTid, maxTags = 5) {
    const out = [];
    const seen = new Set();
    if (activeTid >= 0 && c._tvMap.has(activeTid)) {
        const cur = c._tvMap.get(activeTid);
        out.push({ tag: cur, current: true });
        seen.add(cur);
    }
    const tb = c.tb || [];
    const hasCurated = tb.some((tid) => state.tables[tid] && state.tables[tid].group !== "Archive");
    for (let i = 0; i < tb.length && out.length < maxTags; i++) {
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
        for (const tag of c.tl.slice(0, maxTags)) out.push({ tag, current: false });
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
            opt.textContent = `${t.name} · ${t.sym} (${t.count.toLocaleString()})`;
            og.appendChild(opt);
        }
        dom.tableFilter.appendChild(og);
    }
}

function syncTableLevels(tid) {
    const bar = dom.tableLevels;
    if (bar.dataset.tid !== String(tid)) {
        bar.dataset.tid = String(tid);
        bar.replaceChildren();
        const table = state.tables[tid];
        const levels = table ? tableLevels(state.catalog, table) : [];
        bar.hidden = levels.length < 2;
        if (bar.hidden) return "";

        for (const [tag, count] of [["", table.count], ...levels]) {
            const label = el("label");
            const radio = el("input");
            radio.type = "radio";
            radio.name = "tableLevel";
            radio.value = tag;
            radio.checked = !tag;
            label.title = `${table.name} · ${count.toLocaleString()} ${count === 1 ? "chart" : "charts"}`;
            label.append(radio, el("span", "", tag || "All levels"));
            bar.appendChild(label);
        }
    }
    return bar.querySelector("input:checked")?.value || "";
}

function applyFilters() {
    const src = activeSource();
    const q = dom.filter.value.trim().toLowerCase();
    const tid = getActiveTid();
    const level = syncTableLevels(tid);
    const rules = allFilters.filter(([key]) => selectedFilters.has(key));
    const rKey = dom.rangeTarget.value;
    const minV = parseLevelInput(dom.minLvl.value);
    const maxV = parseLevelInput(dom.maxLvl.value);

    const hint = byId("rangeHint");
    const invalid = (dom.minLvl.value.trim() && minV == null) || (dom.maxLvl.value.trim() && maxV == null);
    const reversed = minV != null && maxV != null && minV > maxV;
    hint.hidden = !invalid && !reversed;
    hint.textContent = invalid ? "Enter a rating such as sr10, sl8 or st5." : reversed ? "Minimum cannot exceed maximum." : "";
    byId("scope").hidden = state.mode !== "catalog";
    dom.resetBtn.title = state.mode === "catalog" ? "Clear filters and return to Stella" : "Clear filters";
    byId("allCharts").textContent = tid < 0 ? "Stella" : "All charts";
    dom.specialFilter.textContent = selectedFilters.size ? "Filters (" + selectedFilters.size + ")" : "Filters";
    const out = [];
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (tid >= 0 && !c._tbSet.has(tid)) continue;
        if (level && c._tvMap.get(tid) !== level) continue;
        if (!rules.every(([, , test]) => test(c))) continue;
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
                const cmp = compareTableLevels(a._tvMap.get(activeTid), b._tvMap.get(activeTid), sym, dir);
                if (cmp !== 0) return cmp;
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
                const cmp = compareTableLevels(a._tvMap.get(ta), b._tvMap.get(ta), sym, dir);
                if (cmp !== 0) return cmp;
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
        if (k === "ir") {
            const ia = (a.ir && (a.ir[2] !== null || a.ir[1] !== null)) ? (a.ir[1] ?? a.ir[2]) : null;
            const ib = (b.ir && (b.ir[2] !== null || b.ir[1] !== null)) ? (b.ir[1] ?? b.ir[2]) : null;
            if (ia === null && ib === null) return b.e - a.e;
            if (ia === null) return 1;
            if (ib === null) return -1;
            return ia !== ib ? dir * (ia - ib) : (b.e - a.e);
        }
        if (k === "rat") return dir * (a._ratio - b._ratio) || b.e - a.e;
        if (k === "bpm") {
            const ba = Array.isArray(a.b) ? a.b[1] : (a.b || 0);
            const bb = Array.isArray(b.b) ? b.b[1] : (b.b || 0);
            return ba !== bb ? dir * (ba - bb) : (b.e - a.e);
        }
        const va = k === "he" ? a._he : (a[k] ?? -999);
        const vb = k === "he" ? b._he : (b[k] ?? -999);
        if (va !== vb) return dir * (va - vb);
        return b.e - a.e;
    });
}

function updateSortHeaders() {
    for (const th of dom.ths) {
        if (th.dataset.sort === state.sortKey) {
            th.setAttribute("aria-sort", state.sortAsc ? "ascending" : "descending");
        } else {
            th.removeAttribute("aria-sort");
        }
    }
}

function renderTable() {
    updateSortHeaders();
    byId("mobileSort").value = state.sortKey + (state.sortAsc ? "↑" : "↓");
    const src = activeSource();
    const total = state.filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * state.pageSize;
    const end = Math.min(total, start + state.pageSize);
    if (state.selectedChart && !state.filtered.slice(start, end).includes(state.selectedChart)) closeDetail();

    byId("empty").hidden = total !== 0;
    byId("showMatches").textContent = "Show " + total.toLocaleString() + (total === 1 ? " chart" : " charts");
    dom.count.textContent = `${total.toLocaleString()} / ${src.length.toLocaleString()} ${src.length === 1 ? "chart" : "charts"}`;
    dom.pageLabel.textContent = `${state.page} / ${totalPages}`;
    dom.firstPage.disabled = dom.prevPage.disabled = state.page <= 1;
    dom.nextPage.disabled = dom.lastPage.disabled = state.page >= totalPages;
    dom.pager.hidden = total <= state.pageSize;

    const activeTid = getActiveTid();
    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
        const c = state.filtered[i];
        const tr = document.createElement("tr");
        if (c === state.selectedChart) tr.classList.add("active");
        tr.addEventListener("click", () => {
            if (state.selectedChart === c) closeDetail();
            else openDetail(c, tr);
        });

        tr.tabIndex = 0;
        tr.onkeydown = onEnter;
        tr.setAttribute("aria-label", `View ${c.t} ${c.s || ""}, EASY ${fmtLevel(c.e)}, HARD ${fmtLevel(c.d)}`);
        const cell = (key, text = "", cls = "") => {
            const td = el("td", cls, text);
            td.dataset.key = key;
            if (mobile.matches || visible.has(key)) tr.appendChild(td);
            return td;
        };
        const chart = cell("t");
        chart.appendChild(el("span", "chart-title", c.t));
        if (c.s) chart.appendChild(el("span", "chart-sub", c.s));
        chart.title = `${c.t} ${c.s || ""} ${c._file || ""}`.trim();
        if (!mobile.matches && visible.has("a")) cell("a", c.a || "—", "col-artist").title = c.a || "";
        for (const [key, lamp, cls] of [["e", "EASY", "val-easy"], ["d", "HARD", "val-hard"]]) {
            const td = cell(key, "", "num " + cls);
            td.dataset.lamp = lamp;
            renderRating(td, c[key]);
        }
        const he = c._he;
        const [hint, heCls] = offset(he);
        cell("he", (he > 0 ? "+" : "") + he.toFixed(2), "num " + heCls).title = hint + " compared with other charts in the same EASY tier";

        if (!mobile.matches && visible.has("ir")) {
            const ir = cell("ir", "", "num col-ir");
            if (hasIr(c)) {
                ir.textContent = fmtLevel(c.ir[1]) + " / " + fmtLevel(c.ir[2]);
                ir.title = `EASY / HARD estimates from ${c.ir[0].toLocaleString()} player records`;
            } else {
                ir.classList.add("col-ir-dim");
                ir.textContent = c.ir?.[0] ? `${c.ir[0].toLocaleString()} players · Unrated` : "—";
            }
        }
        if (mobile.matches || visible.has("f")) {
            const features = cell("f");
            if (mobile.matches) appendTableTags(features, c, activeTid, 2);
            features.appendChild(buildSpecialBadges(c));
        }
        if (mobile.matches || visible.has("bpm")) cell("bpm", fmtBpm(c.b), "num col-meta");
        if (mobile.matches || visible.has("rat")) {
            cell("rat", `${c.tot ?? "Default"} (${fmtRatio(c._ratio)})`, "num col-meta").title = "TOTAL ÷ notes before model clipping";
        }
        if (!mobile.matches && visible.has("r")) {
            const [rank, label, timing] = judge(c);
            const judgeCell = cell("r", "", "col-meta");
            judgeCell.append(c.r === 0 || c.r === 1 ? badge(rank) : rank);
            judgeCell.title = label + " · " + timing;
        }
        if (!mobile.matches && visible.has("tbl")) appendTableTags(cell("tbl"), c, activeTid, 5);
        if (mobile.matches || visible.has("n")) cell("n", c.n.toLocaleString(), "num col-meta");
        if (!mobile.matches && visible.has("l")) cell("l", fmtDur(c.l), "num col-meta");

        frag.appendChild(tr);
    }
    dom.tbody.replaceChildren(frag);
    dom.results.parentElement.scrollTop = 0;
    dom.results.hidden = false;
}

function appendTableTags(container, chart, activeTid, limit) {
    for (const item of getDisplayTags(chart, activeTid, limit)) {
        container.appendChild(el("span", item.current ? "t-chip current" : "t-chip", item.tag));
    }
}

function makeHero(lbl, num, sub) {
    const card = el("div", "hero-card");
    card.appendChild(el("div", "lbl", lbl));
    card.appendChild(num);
    card.appendChild(el("div", "sub", sub));
    return card;
}

function openDetail(c, trEl) {
    state.selectedChart = c;
    for (const row of dom.tbody.querySelectorAll("tr.active")) row.classList.remove("active");
    if (trEl) trEl.classList.add("active");

    dom.detailTitle.textContent = c.s ? `${c.t} ${c.s}` : c.t;
    dom.detailArtist.textContent = c._file
        ? `${c.a || "—"}  ·  ${c._file}`
        : (c.a || "—");

    const he = c._he;
    const [heHint, heCls] = offset(he);
    dom.detailHero.replaceChildren(
        makeHero("EASY", renderRating(el("div", "num val-easy"), c.e), "Green lamp"),
        makeHero("HARD", renderRating(el("div", "num val-hard"), c.d), "White lamp"),
        makeHero("H−E", el("div", "num " + heCls, (he > 0 ? "+" : "") + he.toFixed(2)), heHint),
    );
    byId("lampNote").textContent = "H−E compares white lamps within the same EASY tier." +
        (c.d >= 10 ? " HARD clears are scarce at this level." : "");
    if (use19 && c._hc19) {
        const entry = c._hc19;
        const note = byId("lampNote");
        if (hc19.retained(entry.status)) note.textContent += " V4.2 retained · " + hc19.methods[entry.status] + ".";
        else if (Math.abs(entry.hc - entry.raw) >= 3) note.textContent += " Large extrapolation shift. Review manually.";
        if (entry.flags?.length) note.textContent += " Outside the regular-chart study sample.";
    }

    if (c.ir?.[0]) {
        dom.detailIr.hidden = false;
        const head = el("div", "ir-head");
        head.append(el("span", "", "LR2IR estimates"), el("span", "", c.ir[0].toLocaleString() + " players"));
        const row = el("div", "ir-row");
        if (hasIr(c)) {
            row.append(el("span", "", "EASY " + fmtLevel(c.ir[1])), el("span", "", "HARD " + fmtLevel(c.ir[2])));
        } else row.textContent = "Not enough evidence to estimate a rating.";
        dom.detailIr.replaceChildren(head, row);
    } else dom.detailIr.hidden = true;

    dom.detailBadges.replaceChildren(buildSpecialBadges(c, "detail"));
    const [, label, timing] = judge(c);
    const tn = tnBand(c);
    const tnNote = tn.status === "low" ? "Low" : tn.status === "high" ? "High" : "";
    const tnRange = `${fmtRatio(tn.low)}–${fmtRatio(tn.high)}`;
    const tnSummary = tnNote ? `${tnNote} (normal ${tnRange})` : `Normal (${tnRange})`;
    const stats = [
        ["Notes / Length", c.n.toLocaleString() + " / " + fmtDur(c.l)],
        ["BPM", fmtBpm(c.b)],
        ["TOTAL", String(c.tot ?? "Default")],
        ["T/N (TOTAL ÷ notes)", `${fmtRatio(c._ratio)} · ${tnSummary}`],
        ["LN notes / Hold time", c.ln ? pct(c.ln[0]) + " / " + pct(c.ln[1]) : "No long notes"],
        ["Scratch / Vibro", pct(c.sc) + " / " + pct(c.vb ?? 0)],
        [label, timing],
    ];
    if (c._hc19) {
        const r = c._hc19;
        stats.push(["V4.2 → 19d HARD", fmtLevel(c._baseHard) + " → " + fmtLevel(r.hc)],
            ["19d method", hc19.methods[r.status]]);
        if (r.grid.length) stats.push(["First speed", hc19.probeLabel(r)]);
        if (c._usedCatalogHC) stats.push(["19d source", "Matching catalog MD5 · CUDA result"]);
    }
    if (c.sf) {
        stats.push(["Stops / Mines", c.sf[1] + " / " + c.sf[2]]);
    }
    if (c._ratio != null && (c._ratio < 0.05 || c._ratio > 2.5)) {
        stats.push(["T/N used by the model (clipped)", fmtRatio(c.rat)]);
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
        const label = (lvlTag && lvlTag !== tm.sym) ? `${tm.name} · ${lvlTag}` : tm.name;
        const chip = el("button", "t-chip clickable", label);
        chip.title = `Filter by ${tm.name}`;
        chip.addEventListener("click", () => {
            closeDetail();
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
    copyBtn.title = `Copy full MD5 • ${c.h}`;
    copyBtn.addEventListener("click", () => {
        navigator.clipboard?.writeText(c.h);
        copyBtn.textContent = "MD5 copied";
        setTimeout(() => { copyBtn.textContent = `MD5: ${c.h.slice(0, 10)}…`; }, 1500);
    });

    dom.detailLinks.replaceChildren(bmsIr, lr2Ir, copyBtn);
    if (preview && state.catalogByMd5.has(c.h)) {
        const review = el("a", "link-btn", "Compare catalog HC ↗");
        review.href = "v5.html?panel=catalog&chart=" + encodeURIComponent(c.h);
        review.target = "_blank";
        review.rel = "noopener";
        dom.detailLinks.appendChild(review);
    }
    dom.detail.hidden = false;
    dom.detail.scrollTop = 0;
    if (mobile.matches) {
        const sheet = byId("mobileSheet");
        sheet.appendChild(dom.detail);
        if (!sheet.open) sheet.showModal();
        sheet.scrollTop = 0;
    }
}

function closeDetail() {
    const sheet = byId("mobileSheet");
    if (sheet.open) sheet.close();
    if (dom.detail.parentElement === sheet) document.querySelector("main").appendChild(dom.detail);
    dom.detail.hidden = true;
    state.selectedChart = null;
    for (const row of dom.tbody.querySelectorAll("tr.active")) row.classList.remove("active");
}

// ==================== CLIENT-SIDE UPLOAD & V4.2 WORKER ====================
function ensureWorker() {
    if (state.worker) return state.worker;
    const w = new Worker(new URL("./v41Worker.js?v=20261224preview", import.meta.url), { type: "module" });
    w.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || state.mode !== "uploaded" || state.worker !== w) return;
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
                if (rec._hc19?.status === "resource" && known._hc19) {
                    rec._hc19 = known._hc19;
                    rec._usedCatalogHC = true;
                }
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
                if (state.filtered.includes(row) && (state.uploaded.length === 1 || !mobile.matches)) {
                    openDetail(row, null);
                }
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
        if (state.worker !== w || state.mode !== "uploaded") return;
        dom.uploadSummary.textContent = `Analysis failed. ${err.message || "Worker error"}`;
        state.pendingJobs = 0;
        w.terminate();
        state.worker = null;
    };
    state.worker = w;
    return w;
}

function updateUploadBanner() {
    dom.uploadBanner.hidden = false;
    const chartCount = n => n + (n === 1 ? " chart" : " charts");
    const errSuffix = state.batchErrors.length
        ? ` · Skipped ${chartCount(state.batchErrors.length)} (${state.batchErrors.slice(0, 2).join(" · ")}${state.batchErrors.length > 2 ? "…" : ""})`
        : "";
    if (state.pendingJobs > 0) {
        dom.uploadSummary.textContent = `Analyzing locally · ${state.doneBatchJobs} / ${chartCount(state.totalBatchJobs)}${errSuffix}`;
    } else {
        dom.uploadSummary.textContent = `Local analysis complete · ${chartCount(state.uploaded.length)}${errSuffix}`;
    }
}

async function handleFiles(fileList) {
    const files = [...fileList].filter((f) => BMS_EXT_RE.test(f.name));
    if (!files.length) {
        dom.uploadBanner.hidden = false;
        dom.uploadSummary.textContent = "No .bms, .bme, .bml or .bmx files found.";
        return;
    }

    if (state.mode !== "uploaded") {
        closeDetail();
        state.catalogTable = dom.tableFilter.value;
        state.mode = "uploaded";
        dom.tableFilter.disabled = true;
        dom.filter.value = "";
        dom.minLvl.value = "";
        dom.maxLvl.value = "";
        selectedFilters.clear();
        updateFilters();
    }
    if (!state.pendingJobs) {
        state.batchErrors = [];
        state.doneBatchJobs = 0;
        state.totalBatchJobs = 0;
    }
    state.totalBatchJobs += files.length;
    state.pendingJobs += files.length;
    updateUploadBanner();

    const worker = ensureWorker();
    for (const file of files) {
        try {
            const buf = await file.arrayBuffer();
            if (worker !== state.worker || state.mode !== "uploaded") break;
            const id = ++state.jobSeq;
            worker.postMessage({ type: "analyze", id, filename: file.name, buffer: buf, preview }, [buf]);
        } catch (err) {
            state.batchErrors.push(`${file.name}: Could not read file`);
            state.doneBatchJobs++;
            state.pendingJobs = Math.max(0, state.pendingJobs - 1);
            updateUploadBanner();
        }
    }
}

function switchToCatalog() {
    closeDetail();
    if (state.pendingJobs) {
        state.worker?.terminate();
        state.worker = null;
        state.pendingJobs = 0;
    }
    state.mode = "catalog";
    dom.uploadBanner.hidden = true;
    dom.tableFilter.disabled = false;
    dom.tableFilter.value = state.catalogTable ?? stellaId();
    dom.filter.value = dom.minLvl.value = dom.maxLvl.value = "";
    selectedFilters.clear();
    updateFilters();
}

let colWidths = {};
let colEls = new Map();
let justResizedAt = 0;

function loadColWidths() {
    const out = {};
    for (const c of COL_DEFS) out[c.key] = c.def;
    try {
        const saved = JSON.parse(localStorage.getItem(COL_STORAGE_KEY) || "{}");
        for (const c of COL_DEFS) {
            const v = Number(saved[c.key]);
            if (Number.isFinite(v)) out[c.key] = Math.min(c.max, Math.max(c.min, Math.round(v)));
        }
    } catch {}
    return out;
}

function saveColWidths() {
    try { localStorage.setItem(COL_STORAGE_KEY, JSON.stringify(colWidths)); } catch {}
}

function applyColWidths() {
    // Shrink untouched columns to fit the sidebar. Explicit user widths win.
    const defs = COL_DEFS.filter(c => visible.has(c.key));
    const flex = c => colWidths[c.key] === c.def ? c.def - c.min : 0;
    const natural = defs.reduce((sum, c) => sum + colWidths[c.key], 0);
    const spare = defs.reduce((sum, c) => sum + flex(c), 0);
    const viewport = dom.results.parentElement.clientWidth;
    const shrink = spare ? Math.min(1, Math.max(0, natural - viewport) / spare) : 0;
    let total = 0;
    const cols = [];
    for (const th of dom.ths) th.hidden = !visible.has(th.dataset.col);
    for (const c of defs) {
        cols.push(colEls.get(c.key));
        const w = Math.floor(colWidths[c.key] - shrink * flex(c));
        total += w;
        const colEl = colEls.get(c.key);
        if (colEl) colEl.style.width = `${w}px`;
    }
    if (dom.colGroup.children.length !== cols.length ||
        cols.some((col, i) => dom.colGroup.children[i] !== col)) {
        dom.colGroup.replaceChildren(...cols);
    }
    dom.results.style.width = `${total}px`;
}

function initResizableColumns() {
    colWidths = loadColWidths();
    colEls = new Map();
    for (const c of COL_DEFS) {
        const col = document.createElement("col");
        col.dataset.col = c.key;
        colEls.set(c.key, col);
    }
    applyColWidths();

    new ResizeObserver(applyColWidths).observe(dom.results.parentElement);
    const defByKey = new Map(COL_DEFS.map((c) => [c.key, c]));
    for (const th of dom.ths) {
        const key = th.dataset.col;
        const def = defByKey.get(key);
        if (!def) continue;

        const handle = el("span", "col-resizer");
        handle.title = "Drag to resize or double-click to reset";
        handle.addEventListener("click", (e) => e.stopPropagation());
        handle.addEventListener("dblclick", (e) => {
            e.stopPropagation();
            colWidths[key] = def.def;
            applyColWidths();
            saveColWidths();
            justResizedAt = Date.now();
        });
        handle.addEventListener("mousedown", (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const startX = e.clientX;
            const startW = Math.round(th.getBoundingClientRect().width);
            handle.classList.add("active");
            document.body.classList.add("col-resizing");

            const onMove = (me) => {
                const nextW = Math.min(def.max, Math.max(def.min, Math.round(startW + (me.clientX - startX))));
                if (nextW !== colWidths[key]) {
                    colWidths[key] = nextW;
                    applyColWidths();
                }
            };
            const onUp = () => {
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("mouseup", onUp);
                handle.classList.remove("active");
                document.body.classList.remove("col-resizing");
                saveColWidths();
                justResizedAt = Date.now();
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
        });
        th.appendChild(handle);
    }

    dom.resetColsBtn?.addEventListener("click", () => {
        for (const c of COL_DEFS) colWidths[c.key] = c.def;
        visible.clear();
        for (const key of defaultColumns) visible.add(key);
        for (const box of byId("columnChoices").querySelectorAll("input")) box.checked = visible.has(box.value);
        try { localStorage.removeItem(prefsKey); } catch {}
        refreshColumns();
        try { localStorage.removeItem(COL_STORAGE_KEY); } catch {}
    });
}

function bindEvents() {
    let timer = 0;
    const debounced = () => { clearTimeout(timer); timer = setTimeout(applyFilters, 120); };
    dom.filter.addEventListener("input", debounced);
    dom.minLvl.addEventListener("input", debounced);
    dom.maxLvl.addEventListener("input", debounced);
    dom.tableFilter.addEventListener("change", applyFilters);
    dom.tableLevels.addEventListener("change", applyFilters);
    dom.rangeTarget.addEventListener("change", applyFilters);

    dom.resetBtn.addEventListener("click", () => {
        dom.filter.value = "";
        dom.tableFilter.value = stellaId();
        const allLevels = dom.tableLevels.querySelector('input[value=""]');
        if (allLevels) allLevels.checked = true;
        dom.rangeTarget.value = "e";
        dom.minLvl.value = dom.maxLvl.value = "";
        state.sortKey = "e";
        state.sortAsc = false;
        selectedFilters.clear();
        updateFilters();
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
    let currentSha = "ab755251f3a3d198b9e3cd6fc5b062407588d40acd843f5e9ad7a9c442f83bc4";
    dom.sdkBtn.addEventListener("click", async () => {
        dom.sdkModal.showModal();
        if (!manifestLoaded) {
            manifestLoaded = true;
            try {
                const r = await fetch("models/latest-v42.json");
                if (r.ok) {
                    const m = await r.json();
                    const mb = ((m.size_bytes || 0) / 1048576).toFixed(2);
                    dom.sdkTitle.textContent = `Model and SDK downloads · v${m.latest}`;
                    dom.sdkMeta.textContent = `${m.license || "MIT"} license · Released ${m.released} · ${m.models_count || 30} models (${mb} MiB) · Runs offline`;
                    if (m.weights_file) {
                        dom.dlWeightsLink.href = `models/${m.weights_file}`;
                        dom.dlWeightsLink.download = m.weights_file;
                        dom.dlWeightsLink.textContent = `⬇ Download weights (${m.weights_file})`;
                    }
                    if (m.releases_page) dom.releasesLink.href = m.releases_page;
                    if (m.sha256) {
                        currentSha = m.sha256;
                        dom.copyShaBtn.textContent = `SHA-256: ${currentSha.slice(0, 12)}…`;
                        dom.copyShaBtn.title = `Copy full SHA-256 • ${currentSha}`;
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
        dom.copyShaBtn.textContent = "SHA-256 copied";
        setTimeout(() => { dom.copyShaBtn.textContent = orig; }, 1500);
    });
    for (const btn of document.querySelectorAll(".copy-snip")) {
        btn.addEventListener("click", () => {
            const pre = document.getElementById(btn.dataset.copy);
            if (!pre) return;
            navigator.clipboard?.writeText(pre.textContent);
            btn.textContent = "Copied";
            setTimeout(() => { btn.textContent = "Copy"; }, 1400);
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
            if (Date.now() - justResizedAt < 180) return;
            const k = th.dataset.sort;
            if (state.sortKey === k) state.sortAsc = !state.sortAsc;
            else {
                state.sortKey = k;
                state.sortAsc = (k === "t" || k === "a" || k === "r");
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
    dom.closeDetail.addEventListener("click", closeDetail);
    dom.detailTitle.addEventListener("click", closeDetail);
}

async function loadExplorer() {
    if (!preview) {
        const resp = await fetch("data/charts.json?v=v42");
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return { catalog: await resp.json() };
    }
    document.title = "V5 Preview · BMS Difficulty";
    dom.modelBadge.textContent = "V5 Preview";
    byId("previewLink").hidden = true;
    for (const id of ["hcSelector", "compareHC", "exitPreview"]) byId(id).hidden = false;
    byId("subtitle").textContent = "Experimental HARD above st10. Switch ratings to compare. EASY stays on V4.2.";
    byId("nativeHC").onclick = () => setHardVersion(false);
    byId("freqHC").onclick = () => setHardVersion(true);
    setHardVersion(use19);
    hc19 = await import("./hc19.js");
    return hc19.loadCatalog19();
}

async function init() {
    initControls();
    initResizableColumns();
    bindEvents();
    try {
        const { catalog: data, rows } = await loadExplorer();
        state.meta = data;
        state.tables = data.tables || [];
        state.catalog = rows ? data.charts.map(c => enrichRow({ ...c, _hc19: rows[c.h] })) : data.charts.map(enrichRow);
        state.catalogByMd5 = new Map(state.catalog.map((c) => [c.h, c]));

        populateTableSelect(state.tables);
        dom.tableFilter.value = stellaId();
        if (state.mode !== "catalog") state.catalogTable = stellaId();
        const activeTableCount = state.tables.filter((t) => t.count > 0).length;
        const tcEl = document.getElementById("tableCountMeta");
        if (tcEl && activeTableCount > 0) tcEl.textContent = String(activeTableCount);
        dom.statusBar.hidden = true;
        dom.footerInfo.textContent = (preview ? "V5 19d preview" : "V4.2") + " · " + state.catalog.length.toLocaleString() +
            " charts · " + activeTableCount + " tables · Updated " + data.generated.slice(0, 10);
        if (state.mode === "catalog") applyFilters();
    } catch (err) {
        dom.statusBar.textContent = location.protocol === "file:" ? "Open the site over HTTP to load the catalog." :
            preview ? "V5 Preview unavailable. Use Exit preview to return to V4.2. " + err.message :
            `Could not load chart data. ${err.message} (check data/charts.json)`;
        dom.statusBar.style.color = "var(--danger)";
    }
}

init();
