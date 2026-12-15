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

export function offset(diff) {
    if (diff <= -1.2) return ["Easier white lamp", "he-neg"];
    if (diff >= 1.2) return ["Harder white lamp", "he-pos"];
    if (Math.abs(diff) <= 0.5) return ["Similar ranks", "he-mid"];
    return [diff < 0 ? "Slightly easier" : "Slightly harder", "he-mid"];
}

export const outside = score => score < -25 || score > 12;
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

export const filters = [
    ["Ratings", [
        ["regular", "Both within sr1–st12", c => !outside(c.e) && !outside(c.d)],
        ["outside", "Outside sr1–st12", c => outside(c.e) || outside(c.d)],
        ["hard_easier", "H−E ≤ −1.2 · Easier white lamp", c => offset(c._he)[1] === "he-neg"],
        ["hard_harder", "H−E ≥ +1.2 · Harder white lamp", c => offset(c._he)[1] === "he-pos"],
        ["has_ir", "Has LR2IR estimates", hasIr],
    ]],
    ["Chart features", [
        ["ln_any", "Any LN", hasLn],
        ["ln_heavy", "High LN share or coverage", c => c.f & 1],
        ["no_ln", "No LN", c => !hasLn(c)],
        ["scr", "Scratch ≥ 15%", c => c.f & 4],
        ["vibro", "Vibro ≥ 12%", c => c.f & 8],
        ["soflan", "SOFLAN (SV) or frequent stops", c => c.f & 128],
        ["mine", "20+ mines", c => c.f & 256],
    ]],
    ["Judge and T/N", [
        ["rank_tight", "HARD JUDGE / VH JUDGE", c => c.r === 0 || c.r === 1],
        ["low_tot", "Low T/N (< 0.14)", c => c._ratio != null && c._ratio < 0.14],
        ["high_tot", "High T/N (> 0.45)", c => c._ratio > 0.45],
    ]],
];
