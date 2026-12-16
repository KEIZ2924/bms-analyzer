// Display values come from the chart. The model's clamped ratio stays in c.rat.
export const judges = [
    ["VH JUDGE", 8, 24, 40],
    ["HARD JUDGE", 15, 30, 60],
    ["Normal", 18, 40, 100],
    ["Easy", 21, 60, 120],
    ["Very Easy", 25, 70, 140],
];

export function judge(c) {
    const [name, pg, gr, gd] = judges[c.r] || [];
    if (!name) return ["Custom", "Custom judge (#RANK " + c.r + ")", "The model uses the nearest supported timing setting."];
    const label = c.r === 0 ? "VH JUDGE (Very Hard)" : c.r === 1 ? name : name + " judge";
    return [name, `${label} · #RANK ${c.r}`,
        `PGREAT ±${pg} ms · GREAT ±${gr} ms · GOOD ±${gd} ms`];
}

export function ratio(c) {
    // LR2 default TOTAL follows gaugeParams() in v41Features.js.
    const total = c.tot ?? 160 + 0.16 * (c.n + Math.min(200, Math.max(0, c.n - 400)));
    return c.n > 0 ? total / c.n : null;
}

export function fmtRatio(value) {
    if (value == null) return "—";
    return value > 0 && value < 0.01 ? Number(value.toPrecision(3)).toString() : value.toFixed(3);
}

// Empirical T/N (TOTAL ÷ notes) medians across official sr1–st12 levels.
// Normal band is [0.80×, 1.25×] of the predicted EASY level median, inclusive at display precision.
export const TN_MEDIAN_KNOTS = [
    [-25, 2.292], // sr1
    [-24, 1.181], // sr2
    [-23, 0.733], // sr3
    [-22, 0.602], // sr4
    [-20, 0.536], // sr6
    [-18, 0.458], // sr8
    [-16, 0.391], // sr10
    [-14, 0.353], // sr12
    [-13, 0.324], // sl0
    [-12, 0.270], // sl1
    [-10, 0.234], // sl3
    [-7,  0.218], // sl6
    [-3,  0.209], // sl10
    [-1,  0.204], // sl12
    [0,   0.200], // st0+
];
export const TN_LOW_FACTOR = 0.80;
export const TN_HIGH_FACTOR = 1.25;

export function tnMedian(level) {
    if (level == null || !Number.isFinite(level)) return 0.200;
    if (level <= TN_MEDIAN_KNOTS[0][0]) return TN_MEDIAN_KNOTS[0][1];
    const last = TN_MEDIAN_KNOTS[TN_MEDIAN_KNOTS.length - 1];
    if (level >= last[0]) return last[1];
    for (let i = 0; i < TN_MEDIAN_KNOTS.length - 1; i++) {
        const [x0, y0] = TN_MEDIAN_KNOTS[i];
        const [x1, y1] = TN_MEDIAN_KNOTS[i + 1];
        if (level >= x0 && level <= x1) {
            return y0 + (y1 - y0) * ((level - x0) / (x1 - x0));
        }
    }
    return 0.200;
}

export function tnBand(c) {
    const r = c._ratio !== undefined ? c._ratio : ratio(c);
    const med = tnMedian(c.e);
    // Match the numbers in chart details, including values that round to a boundary.
    const low = Number(fmtRatio(med * TN_LOW_FACTOR));
    const high = Number(fmtRatio(med * TN_HIGH_FACTOR));
    if (r == null) return { status: "unknown", med, low, high };
    const displayed = Number(fmtRatio(r));
    if (displayed < low) return { status: "low", med, low, high };
    if (displayed > high) return { status: "high", med, low, high };
    return { status: "normal", med, low, high };
}

export function offset(diff) {
    if (diff <= -1.2) return ["Easier white lamp", "he-neg"];
    if (diff >= 1.2) return ["Harder white lamp", "he-pos"];
    if (Math.abs(diff) <= 0.5) return ["Similar ranks", "he-mid"];
    return [diff < 0 ? "Slightly easier" : "Slightly harder", "he-mid"];
}

export const extrapolation = score => score < -25 ? "low" : score > 12 ? "high" : null;
export const outside = score => extrapolation(score) !== null;
export const hasIr = c => c.ir?.[1] != null || c.ir?.[2] != null;
export const hasLn = c => !!(c.ln?.[0] || c.ln?.[1] || (c.f & 3));

export function pct(v) {
    if (v == null) return "<5%";
    if (v > 0 && v < 0.1) return "<0.1%";
    return Number(v.toFixed(1)) + "%";
}

export function lnLabel(c) {
    if (!hasLn(c)) return "";
    if (c.ln?.[0] >= 60) return "LN-heavy";
    return c.f & 1 ? "LN" : c.f & 2 ? "Mixed LN" : "Light LN";
}

export function parseTableLevel(tag, sym) {
    if (!tag) return { group: 3, sub: "", num: -Infinity, raw: "" };
    let rest = (sym && tag.startsWith(sym)) ? tag.slice(sym.length) : tag;
    rest = rest.trim();
    if (!rest) return { group: 3, sub: "", num: -Infinity, raw: "" };
    // Group 0: pure main numeric tier with optional +/- suffix (e.g. "10-", "10", "10+", "0-", "05", "-2")
    const m = rest.match(/^(-?\d+(?:\.\d+)?)([+-])?$/);
    if (m) {
        let num = parseFloat(m[1]);
        if (m[2] === "+") num += 0.5;
        else if (m[2] === "-") num -= 0.25;
        return { group: 0, sub: "", num, raw: rest };
    }
    // Group 1: sub-series or special-prefix numeric tier (e.g. "★★4?", "(s)5", "重発狂3", "◆18")
    const m2 = rest.match(/^(.*?)(-?\d+(?:\.\d+)?)([+-?]*)$/);
    if (m2) {
        let num = parseFloat(m2[2]);
        if (m2[3].includes("+")) num += 0.5;
        else if (m2[3].includes("-")) num -= 0.25;
        return { group: 1, sub: m2[1].trim(), num, raw: rest };
    }
    // Group 2: named / symbolic special tier (e.g. "隔離", "?", "???", "提案", "地力", "BEGINNER")
    return { group: 2, sub: "", num: -Infinity, raw: rest };
}

export function compareTableLevels(tagA, tagB, sym, dir = -1) {
    const ka = parseTableLevel(tagA, sym);
    const kb = parseTableLevel(tagB, sym);
    if (ka.group !== kb.group) return ka.group - kb.group;
    if (ka.sub !== kb.sub) return ka.sub.localeCompare(kb.sub, "ja");
    if (ka.group <= 1 && ka.num !== kb.num) return dir * (ka.num - kb.num);
    if (ka.raw !== kb.raw) return dir * ka.raw.localeCompare(kb.raw, "ja");
    return 0;
}

// Use the exact tag from this table. Different tables can share a symbol.
export function tableLevels(charts, table) {
    const counts = new Map();
    for (const chart of charts) {
        const tag = chart._tvMap.get(table.id);
        if (tag) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return [...counts].sort(([a], [b]) => compareTableLevels(a, b, table.sym, 1));
}

// Each option has a key, badge name(s), predicate and optional explanation.
// Multiple badges on one checkbox are alternatives.
export const filters = [
    ["Ratings", [
        ["regular", "In range", c => !outside(c.e) && !outside(c.d), "Both ratings in sr1–st12"],
        ["outside", "Outside", c => outside(c.e) || outside(c.d), "Either rating beyond sr1–st12"],
        ["hard_easier", "H−E ≤ −1.2", c => offset(c._he)[1] === "he-neg", "Easier white lamp"],
        ["hard_harder", "H−E ≥ +1.2", c => offset(c._he)[1] === "he-pos", "Harder white lamp"],
        ["has_ir", "LR2IR", hasIr, "Has rating estimates"],
    ]],
    ["Chart features", [
        ["ln_any", "Any LN", hasLn, "Includes light holds"],
        ["ln_heavy", "LN", c => c.f & 1, "≥20% of notes or ≥40% hold time"],
        ["no_ln", "No LN", c => !hasLn(c)],
        ["scr", "Scratch", c => c.f & 4, "≥15% of notes"],
        ["vibro", "Vibro", c => c.f & 8, "≥12% of key notes"],
        ["soflan", ["SOFLAN", "Stops"], c => c.f & 128, "5+ stops"],
        ["mine", "Mines", c => c.f & 256, "20 or more"],
    ]],
    ["Judge and T/N", [
        ["rank_tight", [judges[1][0], judges[0][0]], c => c.r === 0 || c.r === 1, "Tighter timing windows"],
        ["low_tot", "Low T/N", c => tnBand(c).status === "low", `< ${TN_LOW_FACTOR.toFixed(2)}× EASY level median`],
        ["high_tot", "High T/N", c => tnBand(c).status === "high", `> ${TN_HIGH_FACTOR.toFixed(2)}× EASY level median`],
    ]],
];
