// BMS Difficulty — 7K EASY & LR2 HARD Dual-Head Explorer (Static GitHub Pages)

const DATA_URL = "data/charts.json";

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

// Format canonical Stella scale:
//   y >= 0      -> st0.00 .. st12+
//  -13 <= y < 0 -> sl0.00 .. sl12.99 (sl0 = -13, sl12 = -1)
//   y < -13     -> sr1.00 .. sr12.99 (sr1 = -25, sr12 = -14)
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
    all: [],
    filtered: [],
    sortKey: "e",
    sortAsc: false,
    page: 1,
    pageSize: 100,
    selectedMd5: null,
};

const dom = {
    modelBadge: document.getElementById("modelBadge"),
    subtitle: document.getElementById("subtitle"),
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
    detailTables: document.getElementById("detailTables"),
    detailLinks: document.getElementById("detailLinks"),
    footerInfo: document.getElementById("footerInfo"),
};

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
            opt.textContent = `${t.sym} ${t.name} (${t.count.toLocaleString()})`;
            og.appendChild(opt);
        }
        dom.tableFilter.appendChild(og);
    }
}

function applyFilters() {
    const q = dom.filter.value.trim().toLowerCase();
    const tidStr = dom.tableFilter.value;
    const tid = tidStr === "" ? -1 : Number(tidStr);
    const sp = dom.specialFilter.value;
    const rKey = dom.rangeTarget.value;
    const minV = parseLevelInput(dom.minLvl.value);
    const maxV = parseLevelInput(dom.maxLvl.value);

    const out = [];
    for (let i = 0; i < state.all.length; i++) {
        const c = state.all[i];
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

function sortFiltered() {
    const k = state.sortKey;
    const dir = state.sortAsc ? 1 : -1;
    state.filtered.sort((a, b) => {
        if (k === "t") return dir * a.t.localeCompare(b.t, "ja");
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
    const total = state.filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * state.pageSize;
    const end = Math.min(total, start + state.pageSize);

    dom.count.textContent = `${total.toLocaleString()} / ${state.all.length.toLocaleString()} 首`;
    dom.pageLabel.textContent = `第 ${state.page} / ${totalPages} 页`;
    dom.firstPage.disabled = dom.prevPage.disabled = state.page <= 1;
    dom.nextPage.disabled = dom.lastPage.disabled = state.page >= totalPages;
    dom.pager.hidden = total <= state.pageSize;

    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
        const c = state.filtered[i];
        const tr = document.createElement("tr");
        if (c.h === state.selectedMd5) tr.classList.add("active");
        tr.addEventListener("click", () => openDetail(c, tr));

        // 1) Chart
        const tdChart = el("td");
        tdChart.appendChild(el("span", "chart-title", c.t));
        if (c.s) tdChart.appendChild(el("span", "chart-sub", c.s));
        tdChart.title = `${c.t} ${c.s || ""}${c.a ? " — " + c.a : ""}`;
        tr.appendChild(tdChart);

        // 2) EASY
        const tdE = el("td", "num val-easy", fmtLevel(c.e));
        tr.appendChild(tdE);

        // 3) HARD
        const tdH = el("td", "num val-hard", fmtLevel(c.d));
        tr.appendChild(tdH);

        // 4) H-E
        const he = c._he;
        const heCls = he <= -1.0 ? "he-neg" : he >= 1.0 ? "he-pos" : "he-mid";
        const tdHe = el("td", `num ${heCls}`, `${he >= 0 ? "+" : ""}${he.toFixed(2)}`);
        tr.appendChild(tdHe);

        // 5) Special badges
        const tdSp = el("td");
        tdSp.appendChild(buildSpecialBadges(c, true));
        tr.appendChild(tdSp);

        // 6) Tables
        const tdTb = el("td");
        for (const tag of (c.tl || []).slice(0, 3)) {
            tdTb.appendChild(el("span", "t-chip", tag));
        }
        tr.appendChild(tdTb);

        // 7) Notes
        tr.appendChild(el("td", "num", c.n.toLocaleString()));

        // 8) Length
        tr.appendChild(el("td", "num", fmtDur(c.l)));

        frag.appendChild(tr);
    }
    dom.tbody.replaceChildren(frag);
    dom.results.hidden = false;
}

function openDetail(c, trEl) {
    state.selectedMd5 = c.h;
    for (const row of dom.tbody.querySelectorAll("tr.active")) row.classList.remove("active");
    if (trEl) trEl.classList.add("active");

    dom.detailTitle.textContent = c.s ? `${c.t} ${c.s}` : c.t;
    dom.detailArtist.textContent = c.a || "—";

    // Hero cards: EASY, HARD, H-E
    const he = c._he;
    const heHint = he <= -1.5 ? "低TOTAL/尾杀 · HARD更易"
        : he >= 1.5 ? "中段硬墙 · HARD杀手"
        : Math.abs(he) <= 0.5 ? "EASY / HARD 均衡"
        : he < 0 ? "HARD 略易" : "HARD 略难";
    const heCls = he <= -1.0 ? "he-neg" : he >= 1.0 ? "he-pos" : "he-mid";

    dom.detailHero.replaceChildren(
        makeHero("EASY", fmtLevel(c.e), `raw ${c.e.toFixed(2)}`, "val-easy"),
        makeHero("HARD", fmtLevel(c.d), `LR2 HARD 标尺`, "val-hard"),
        makeHero("H - E", `${he >= 0 ? "+" : ""}${he.toFixed(2)}`, heHint, heCls),
    );

    // LR2IR Human Reference (if available)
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

    // Full badges
    dom.detailBadges.replaceChildren(buildSpecialBadges(c, false));

    // Physics stats grid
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

    // Table chips (clickable to filter!)
    const tFrag = document.createDocumentFragment();
    for (const tid of c.tb || []) {
        const tm = state.tables[tid];
        if (!tm) continue;
        const chip = el("span", "t-chip clickable", `${tm.sym} ${tm.name}`);
        chip.title = `点击筛选 ${tm.name}`;
        chip.addEventListener("click", () => {
            dom.tableFilter.value = String(tid);
            applyFilters();
        });
        tFrag.appendChild(chip);
    }
    dom.detailTables.replaceChildren(tFrag);

    // External links + MD5 copy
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

function makeHero(lbl, num, sub, cls) {
    const card = el("div", "hero-card");
    card.appendChild(el("div", "lbl", lbl));
    card.appendChild(el("div", `num ${cls || ""}`, num));
    card.appendChild(el("div", "sub", sub));
    return card;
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

    for (const th of dom.ths) {
        th.addEventListener("click", () => {
            const k = th.dataset.sort;
            if (state.sortKey === k) state.sortAsc = !state.sortAsc;
            else {
                state.sortKey = k;
                state.sortAsc = k === "t";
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
        state.all = (data.charts || []).map((c) => ({
            ...c,
            _he: Math.round((c.d - c.e) * 100) / 100,
            _tbSet: new Set(c.tb || []),
            _q: `${c.t} ${c.s || ""} ${c.a || ""} ${c.h} ${(c.tl || []).join(" ")}`.toLowerCase(),
        }));

        populateTableSelect(state.tables);
        const activeTableCount = state.tables.filter((t) => t.count > 0).length;
        const tcEl = document.getElementById("tableCountMeta");
        if (tcEl && activeTableCount > 0) tcEl.textContent = String(activeTableCount);
        dom.statusBar.hidden = true;
        dom.footerInfo.textContent =
            `${data.model || "Model V4.1"} · ${state.all.length.toLocaleString()} charts · ${activeTableCount} tables · updated ${(data.generated || "").slice(0, 10)}`;
        applyFilters();
    } catch (err) {
        dom.statusBar.textContent = `加载数据失败：${err.message}（请确认已生成 data/charts.json）`;
        dom.statusBar.style.color = "var(--danger)";
    }
}

init();
