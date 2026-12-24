import { compareTableLevels, extrapolation, fmtRatio, ratio } from "./catalog.js";
import { median, panelData, panels, primaryTag, scores, stepAt } from "./v5Review.js?v=19d";
import { START, STEP, loadCatalog19, methods, probeLabel, retained } from "./hc19.js";
import { appendPatternScopeLink } from "./patternScope.js";

const $ = id => document.getElementById(id);
const pageSize = 75;
const collator = new Intl.Collator("ja", { numeric: true });
const url = new URL(location.href);
const columns = [
    ["title", "Chart"], ["tag", "Table"], ["oldE", "V4.2 EASY"], ["e", "V5 EASY"],
    ["de", "Δ EASY"], ["oldH", "V4.2 HARD"], ["h", "V5 HARD"], ["dh", "Δ HARD"], ["gap", "V5 H−E"], ["method", "HC method"],
];
const speeds = { hc: 0, freq: 4, sing: 1, catalog: 0, legacy: 0 };
const notes = {
    catalog: "Full five-fold catalog · EASY stays fixed. Select a chart for its measured speeds. The other tabs show earlier experiments.",
    hc: "Five-fold HC calibration on V4.2 catalog scores. EASY stays fixed. Levels use the st scale (dy + 5).",
    freq: "Held-out models on Modern and Dystopia charts. V5 uses st11–12 FREQ recovery. Scores can differ from the full catalog.",
    sing: "Full ensemble on 53 sampled Singularity charts. V5 uses st11–12 FREQ recovery at original speed and FREQ +1.",
};
let catalog, review, data, panel, pool, filtered, freq, page, level, openHash, column, direction;

function el(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    return node;
}

function button(text, action, pressed) {
    const btn = el("button", "", text);
    btn.type = "button";
    if (pressed != null) btn.setAttribute("aria-pressed", String(pressed));
    btn.onclick = action;
    return btn;
}

function rating(v) {
    if (v == null) return "—";
    if (v >= -.005) return "st" + Math.max(0, v).toFixed(2);
    if (v >= -13.005) return "sl" + Math.max(0, v + 13).toFixed(2);
    return "sr" + (v + 26).toFixed(2);
}

function signed(v) {
    return (v >= .005 ? "+" : v <= -.005 ? "−" : "") + Math.abs(v).toFixed(2);
}

function delta(v, step = false) {
    const tone = step ? (v < 0 ? "up" : "") : (v >= .005 ? "up" : v <= -.005 ? "down" : "zero");
    const cell = el("td", tone, signed(v));
    cell.title = v.toFixed(5);
    return cell;
}

function scoreCell(v, name) {
    const side = extrapolation(v);
    const cell = el("td", name, rating(v));
    cell.title = v.toFixed(5);
    if (side) cell.classList.add("extrapolated-" + side);
    return cell;
}

function tagFor(c, id) {
    const pos = c.tb.indexOf(id);
    return pos < 0 ? "" : c.tv[pos];
}

function selectPanel(next, hash = "", speed = 0) {
    panel = next;
    freq = Number.isInteger(speed) && speed >= 0 && speed <= speeds[panel] ? speed : 0;
    openHash = hash;
    const current = panel === "catalog";
    column = current ? "dh" : "h";
    direction = current ? 1 : -1;
    $("workspace").dataset.panel = panel;
    for (const option of $("change").querySelectorAll("[data-current]")) {
        option.hidden = option.disabled = !current;
    }
    const names = current ? { oldE: "EASY", h: "19d HARD", gap: "19d H−E" } : {};
    for (const [i, [key, name]] of columns.entries()) {
        const hide = current ? ["e", "de"].includes(key) : key === "method";
        const th = $("columns").children[i];
        th.hidden = hide;
        th.firstElementChild.textContent = names[key] || name;
        for (const sign of [-1, 1]) {
            const opt = $("sortMobile").querySelector('[value="' + key + ':' + sign + '"]');
            opt.hidden = opt.disabled = hide;
            opt.textContent = (names[key] || name) + (sign < 0 ? " ↓" : " ↑");
        }
    }
    $("query").value = hash;
    $("change").value = "";
    $("panels").replaceChildren();
    for (const [key, name] of Object.entries(panels)) {
        const btn = button(name, () => selectPanel(key), panel === key);
        btn.append(el("span", "", data[key].length.toLocaleString("en-US")));
        $("panels").append(btn);
    }
    $("basis").textContent = notes[panel] ||
        "HC preview on cached V4.2 scores. Above st9, HARD = 9 + " + review.previewSlope.toFixed(4) +
        " × (HARD − 9). No FREQ recovery or new model run.";
    const primary = panel === "hc" || panel === "freq";
    const table = $("table");
    table.replaceChildren(new Option(primary ? "All source tables" : "All tables", ""));
    table.hidden = panel === "sing";
    for (const t of catalog.tables) {
        const key = t.key === "mod" ? "modern" : t.key;
        const n = primary ? data[panel].filter(r => r.source === key).length : t.count;
        if (n) table.add(new Option(t.name + " · " + t.sym + " (" + n.toLocaleString("en-US") + ")", String(t.id)));
    }
    drawSpeeds();
    changeTable();
}

function drawSpeeds() {
    const bar = $("freqBar");
    bar.replaceChildren();
    bar.hidden = !speeds[panel];
    const drop = $("change").querySelector('[value="drop"]');
    drop.hidden = drop.disabled = freq >= speeds[panel];
    if (drop.disabled && $("change").value === "drop") $("change").value = "";
    if (bar.hidden) return;
    bar.append(el("strong", "", "FREQ"));
    for (let i = 0; i <= speeds[panel]; i++) {
        bar.append(button(i ? "+" + i : "0", () => {
            freq = i;
            drawSpeeds();
            apply();
        }, freq === i));
    }
    bar.append(el("span", "", "×" + (2 ** (freq / 12)).toFixed(3)));
}

function changeTable() {
    level = "";
    const table = catalog.tables.find(t => String(t.id) === $("table").value);
    const source = table?.key === "mod" ? "modern" : table?.key;
    const primary = panel === "hc" || panel === "freq";
    const sing = catalog.tables.find(t => t.key === "sing");
    pool = [];
    for (const item of data[panel]) {
        const c = item.chart;
        if (table && (primary ? item.source !== source : !c.tb.includes(table.id))) continue;
        const tag = primary ? primaryTag(item, catalog.tables) : panel === "sing" ? tagFor(c, sing.id)
            : table ? tagFor(c, table.id) : c.tv[0];
        const title = [c.t, c.s].filter(Boolean).join(" ");
        const filterLevel = primary ? "st" + item.level : tag;
        const method = methods[item.result?.status ?? "native"];
        pool.push({ item, c, title, tag: tag || "—", filterLevel, method,
            search: [title, c.a, c.h, filterLevel, ...c.tv].join(" ").toLowerCase() });
    }
    const counts = new Map();
    if (primary || table || panel === "sing") {
        for (const row of pool) counts.set(row.filterLevel, (counts.get(row.filterLevel) || 0) + 1);
    }
    const sym = primary ? "st" : table?.sym ?? sing.sym;
    const bar = $("levels");
    bar.replaceChildren();
    bar.hidden = counts.size < 2;
    const keys = [...counts.keys()].sort((a, b) => compareTableLevels(a, b, sym, 1));
    for (const key of ["", ...keys]) {
        const b = button(key || "All levels", () => {
            level = key;
            for (const node of bar.children) node.setAttribute("aria-pressed", String(node === b));
            apply();
        }, !key);
        b.title = (counts.get(key) || pool.length) + " charts";
        bar.append(b);
    }
    apply();
}

function apply() {
    page = 0;
    const query = $("query").value.trim().toLowerCase();
    const change = $("change").value;
    filtered = [];
    for (const row of pool) {
        if (level && row.filterLevel !== level || query && !row.search.includes(query)) continue;
        const v = scores(row.item, freq, review.previewSlope);
        const result = row.item.result;
        if (change === "active" && !result) continue;
        if (change === "recovered" && !["transition", "extrapolated"].includes(result?.status)) continue;
        if (change === "extreme" && Math.abs(v.dh) < 3) continue;
        if (change === "boundary" && result?.status !== "boundary") continue;
        if (change === "fallback" && !retained(result?.status)) continue;
        if (change === "unverified" && !result?.flags.length) continue;
        if ((change === "down" && v.dh > -.005) || (change === "up" && v.dh < .005)) continue;
        if (change === "outside" && Math.max(v.e, v.h) <= 12) continue;
        if (change === "large" && Math.max(Math.abs(v.de), Math.abs(v.dh)) < 1) continue;
        if (change === "drop") {
            const step = stepAt(row.item, freq);
            if (!step || Math.min(step.easy, step.hard) >= 0) continue;
        }
        filtered.push(Object.assign(row, v));
    }
    summarize();
    sort();
}

function summarize() {
    $("count").textContent = filtered.length.toLocaleString("en-US") + " / " +
        data[panel].length.toLocaleString("en-US") + " charts";
    const summary = $("summary");
    summary.hidden = filtered.length === 0;
    summary.replaceChildren();
    if (summary.hidden) return;
    const summarizeValues = $("stat").value === "mean" ?
        values => values.reduce((total, v) => total + v, 0) / values.length : median;
    for (const [key, old, name] of [["e", "oldE", "EASY"], ["h", "oldH", "HARD"]]) {
        const before = summarizeValues(filtered.map(row => row[old]));
        const after = summarizeValues(filtered.map(row => row[key]));
        const span = el("span", "", name + "  ");
        if (panel !== "catalog" || key === "h") span.append(el("b", "", rating(before)), " → ");
        span.append(el("b", key, rating(after)));
        summary.append(span);
    }
    if (panel === "catalog") {
        const n = condition => filtered.filter(condition).length.toLocaleString("en-US");
        summary.append(el("span", "", n(r => r.item.result) + " rechecked · " +
            n(r => Math.abs(r.dh) >= 1) + " shifted ≥1 · " + n(r => retained(r.item.result?.status)) + " fallbacks"));
    }
    if (speeds[panel] > freq) {
        const steps = filtered.map(row => stepAt(row.item, freq));
        const span = el("span", "", "V5 at next FREQ · Δ EASY / HARD  ");
        span.append(el("b", "e", signed(summarizeValues(steps.map(s => s.easy)))), " / ",
                    el("b", "h", signed(summarizeValues(steps.map(s => s.hard)))));
        summary.append(span);
    }
}

function sort() {
    filtered.sort((a, b) => {
        if (column === "tag" || column === "title" || column === "method")
            return direction * collator.compare(a[column], b[column]);
        return direction * (a[column] - b[column]) || b.h - a.h;
    });
    $("sortMobile").value = column + ":" + direction;
    const index = openHash ? filtered.findIndex(row => row.c.h === openHash) : -1;
    page = index < 0 ? 0 : Math.floor(index / pageSize);
    for (const th of $("columns").children) {
        if (th.dataset.key === column) th.setAttribute("aria-sort", direction < 0 ? "descending" : "ascending");
        else th.removeAttribute("aria-sort");
    }
    render();
}

function details(row) {
    const { c, item } = row;
    const box = el("div", "expanded");
    const meta = el("div", "review-meta");
    const title = el("strong", "", row.title);
    const tags = el("div", "tags");
    for (const tag of c.tv) tags.append(el("span", "t-chip", tag));
    const info = [c.a, c.n + " notes", (Array.isArray(c.b) ? c.b.join("–") : c.b) + " BPM",
        "T/N " + fmtRatio(ratio(c)), "RANK " + c.r].filter(Boolean);
    if (item.level != null) info.push("Reference st" + item.level);
    meta.append(title, el("div", "", info.join(" · ")), tags, el("code", "", c.h));
    const links = el("div", "jump");
    appendPatternScopeLink(links, c.h);
    for (const [key, name] of Object.entries(panels)) {
        if (key === panel || !["catalog", "legacy"].includes(key) && !review[key][c.h]) continue;
        links.append(button(name + " ↗", () => selectPanel(key, c.h)));
    }
    meta.append(links);
    box.append(meta);
    if (item.current) showProbes(row, box, meta);
    if (item.points) {
        const detail = el("div", "sweep");
        const grid = el("table", "trajectory");
        const header = grid.createTHead().insertRow();
        for (const label of ["FREQ", "V5 EASY", "Step", "HC only", "V5 HARD", "Step"]) {
            header.append(el("th", "", label));
        }
        const rows = grid.createTBody();
        for (let i = 0; i < item.points.length; i++) {
            const point = scores(item, i);
            const step = i && stepAt(item, i - 1);
            const tr = rows.insertRow();
            if (freq === i) tr.className = "current";
            tr.append(el("td", "", i ? "+" + i : "0"), scoreCell(point.e, "e"),
                i ? delta(step.easy, true) : el("td", "", "—"), scoreCell(point.center, ""),
                scoreCell(point.h, "h"), i ? delta(step.hard, true) : el("td", "", "—"));
        }
        detail.append(grid, el("p", "", "Step = rise from the previous FREQ. HC only = HARD before speed recovery."));
        box.append(detail);
    }
    return box;
}

function showProbes(row, box, meta) {
    const r = row.item.result;
    if (!r) {
        meta.append(el("p", "", "HARD was at or below st10. V4.2 retained without extra inference."));
        return;
    }
    const reason = {
        no_anchor: "Even the slowest probe was above st10. V4.2 retained.",
        outside_grid: "This chart starts below the speed grid. V4.2 retained.",
        boundary: "The original score passed st10 before the speed grid did. 19d returns st10.",
        transition: "The grid crossed st10. The rise blends measured changes and speed increments.",
        extrapolated: "The grid reached st12. Each further FREQ step adds one level by design.",
    };
    meta.append(el("div", "", reason[r.status] || methods[r.status]));
    if (Math.abs(row.dh) >= 3) meta.append(el("strong", "warning", "Large shift. Review this chart manually."));
    if (r.flags.length) {
        const labels = { raw_ln: "LN", has_random: "RANDOM", has_mines: "mines", is_marathon: "marathon",
            judge: "judge other than RANK 3", scratch: "scratch above 15%", ln_chart: "LN-heavy" };
        meta.append(el("div", "warning", "Outside study conditions · " + r.flags.map(k => labels[k] || k).join(", ")));
    }
    if (!r.grid.length) return;
    meta.append(el("div", "", "First probe · " + probeLabel(r)));
    const panel = el("div", "probes");
    const grid = el("table", "trajectory");
    const head = grid.createTHead().insertRow();
    for (const label of ["FREQ", "Speed", "V4.2 HARD"]) head.append(el("th", "", label));
    const body = grid.createTBody();
    r.grid.forEach((value, i) => {
        const f = STEP * (START + i) - r.z;
        const tr = body.insertRow();
        tr.append(el("td", "", signed(f)), el("td", "", (100 * 2 ** (f / 12)).toFixed(1) + "%"),
            scoreCell(value, "old"));
        if (value >= 10) tr.className = "current";
    });
    panel.append(grid);
    box.append(panel);
}

function updateLink() {
    url.search = "";
    url.searchParams.set("panel", panel);
    if ($("table").value) url.searchParams.set("table", $("table").value);
    if (level) url.searchParams.set("level", level);
    if (freq) url.searchParams.set("freq", freq);
    if ($("change").value) url.searchParams.set("change", $("change").value);
    if (openHash) url.searchParams.set("chart", openHash);
    history.replaceState(null, "", url);
}

function render() {
    const start = page * pageSize;
    const rows = filtered.slice(start, start + pageSize);
    const body = $("rows");
    if (!rows.some(r => r.c.h === openHash)) openHash = "";
    body.replaceChildren();
    for (const row of rows) {
        const { c } = row;
        const tr = el("tr", "entry");
        const title = el("td", "track");
        const btn = el("button", "", c.t);
        btn.type = "button";
        if (c.s) btn.append(el("span", "", " " + c.s));
        btn.title = row.title;
        const toggle = () => {
            const prev = body.querySelector(".expanded-row");
            if (prev) {
                prev.previousElementSibling.querySelector("button").setAttribute("aria-expanded", "false");
                prev.previousElementSibling.classList.remove("selected");
                prev.remove();
            }
            openHash = openHash === c.h ? "" : c.h;
            if (openHash) expand();
            updateLink();
        };
        const expand = () => {
            tr.classList.add("selected");
            btn.setAttribute("aria-expanded", "true");
            const extra = el("tr", "expanded-row");
            const td = el("td");
            td.colSpan = [...$("columns").children].filter(th => !th.hidden).length;
            td.append(details(row));
            extra.append(td);
            tr.after(extra);
        };
        btn.setAttribute("aria-expanded", "false");
        tr.onclick = toggle;
        title.append(btn);
        const tag = el("td", "tag");
        tag.append(el("span", "t-chip current", row.tag));
        tag.title = c.tv.join(" · ");
        tr.append(title, tag, scoreCell(row.oldE, "old"), scoreCell(row.e, "e"), delta(row.de),
            scoreCell(row.oldH, "old"), scoreCell(row.h, "h"), delta(row.dh), el("td", "", signed(row.gap)));
        const largeShift = panel === "catalog" && Math.abs(row.dh) >= 3;
        const method = el("td", "method", largeShift ? "Review shift" : row.method);
        if (largeShift || retained(row.item.result?.status)) method.classList.add("warning");
        else if (row.item.result) method.classList.add("active-hc");
        method.title = largeShift ? row.method + " · Shift ≥3 levels · " + probeLabel(row.item.result) : probeLabel(row.item.result);
        tr.append(method);
        for (let i = 2; i < columns.length; i++) {
            const th = $("columns").children[i];
            tr.cells[i].hidden = th.hidden;
            tr.cells[i].dataset.name = th.firstElementChild.textContent;
        }
        body.append(tr);
        if (openHash === c.h) expand();
    }
    $("none").hidden = !!filtered.length;
    $("prev").disabled = !page;
    $("next").disabled = start + pageSize >= filtered.length;
    $("pages").hidden = filtered.length <= pageSize;
    $("position").textContent = (page + 1) + " / " + Math.ceil(filtered.length / pageSize);
    document.querySelector(".grid-wrap").scrollTop = 0;
    updateLink();
}

async function init() {
    const [snapshot, earlier] = await Promise.all([loadCatalog19(), fetch("data/v5-review.json")]);
    if (!earlier.ok) throw new Error("Missing earlier review snapshot.");
    catalog = snapshot.catalog;
    review = await earlier.json();
    data = panelData(catalog, review, snapshot.rows);
    for (const [key, label] of columns) {
        const th = el("th");
        th.scope = "col";
        th.dataset.key = key;
        th.append(button(label, () => {
            direction = column === key ? -direction : ["title", "tag", "dh", "de"].includes(key) ? 1 : -1;
            column = key;
            sort();
        }));
        $("columns").append(th);
    }
    $("table").onchange = changeTable;
    $("change").onchange = apply;
    let timer;
    $("query").oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(apply, 120);
    };
    $("clear").onclick = () => selectPanel(panel);
    $("prev").onclick = () => { page--; render(); };
    $("next").onclick = () => { page++; render(); };
    $("stat").onchange = summarize;
    for (const [key, name] of columns) {
        for (const order of [-1, 1])
            $("sortMobile").add(new Option(name + (order < 0 ? " ↓" : " ↑"), key + ":" + order));
    }
    $("sortMobile").onchange = () => {
        const [key, order] = $("sortMobile").value.split(":");
        column = key;
        direction = Number(order);
        sort();
    };
    const params = new URLSearchParams(url.search);
    const hash = params.get("chart")?.toLowerCase() || "";
    const active = params.get("panel");
    const initial = Object.hasOwn(panels, active) ? active : "catalog";
    selectPanel(initial, /^[a-f0-9]{32}$/.test(hash) ? hash : "", Number(params.get("freq")));
    if (params.has("table") && [...$("table").options].some(o => o.value === params.get("table"))) {
        $("table").value = params.get("table");
        changeTable();
    }
    if (params.has("level")) {
        [...$("levels").children].find(btn => btn.textContent === params.get("level"))?.click();
    }
    if (params.has("change") && [...$("change").options].some(o => !o.disabled && o.value === params.get("change"))) {
        $("change").value = params.get("change");
        apply();
    }
    $("workspace").hidden = false;
    $("message").hidden = true;
}

init().catch(err => {
    $("message").textContent = "Unable to load the review. " + err.message;
});
