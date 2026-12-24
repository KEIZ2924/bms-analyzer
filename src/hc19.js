// V5 19d. Match integral19.py on the fixed demand grid. No table grades or player data.
export const START = -15;
export const STEP = 0.8;
const LIMIT = 10;
const HIGH = 12;

export const methods = {
    native: "V4.2 retained",
    extrapolated: "FREQ extrapolation",
    transition: "Transition",
    boundary: "At st10 boundary",
    outside_grid: "Below grid",
    no_anchor: "No lower anchor",
    short: "No time span",
    resource: "Browser size limit",
};

export const retained = status => ["outside_grid", "no_anchor", "short", "resource"].includes(status);

function weight(x) {
    const u = Math.min(1, Math.max(0, (x - 7) / 5));
    return u * u * (3 - 2 * u);
}

function area(x) {
    if (x >= HIGH) return x - 9.5;
    const u = Math.max(0, (x - 7) / 5);
    return 5 * u ** 3 * (1 - u / 2);
}

export function integrate(raw, z, read) {
    if (!Number.isFinite(raw) || !Number.isFinite(z)) throw new Error("Invalid initial HC or grid coordinate.");
    const grid = [];
    const result = (hc, status) => ({ raw, hc, status, z, grid });
    if (raw <= LIMIT) return result(raw, "native");
    if (z < START * STEP) return result(raw, "outside_grid");
    function sample(k) {
        const value = read(k);
        if (!Number.isFinite(value)) throw new Error("Invalid or missing HC probe.");
        grid.push(value);
        return value;
    }
    let x = sample(START);
    if (x > LIMIT) return result(raw, "no_anchor");
    let t = START * STEP;
    let hc = LIMIT;
    for (let k = START + 1; k <= Math.ceil(z / STEP); k++) {
        if (x >= HIGH) return result(hc + z - t, "extrapolated");
        const next = Math.min(k * STEP, z);
        const dt = next - t;
        const y = x + Math.max(0, sample(k) - x) * (dt / STEP);
        if (y > LIMIT) {
            const a = Math.max(x, LIMIT);
            const span = x < LIMIT ? dt * (y - LIMIT) / (y - x) : dt;
            const dx = y - a;
            const w = dx > 1e-7 ? (area(y) - area(a)) / dx : weight(a);
            const share = Math.max(0, Math.min(1, w));
            hc += dx * (1 - share) + span * share;
        }
        t = next;
        x = y;
    }
    return result(hc, x >= HIGH ? "extrapolated" : x > LIMIT ? "transition" : "boundary");
}

// Python round() and NumPy rint() use ties to even.
function nearest(v) {
    const low = Math.floor(v);
    return v - low === 0.5 ? low + Math.abs(low % 2) : Math.round(v);
}

export function changeSpeed(notes, meta, freq) {
    if (!freq) return { notes, meta };
    const scale = 2 ** (freq / 12);
    const us = value => nearest(value / scale);
    const g = meta.gimmicks || {};
    return {
        notes: notes.map(([t, lane, end, type]) => [us(t), lane, us(end), type]),
        meta: {
            ...meta,
            bpm: meta.bpm * scale,
            duration_us: us(meta.duration_us),
            gimmicks: {
                ...g,
                bpm_tl: (g.bpm_tl || []).map(([t, bpm]) => [us(t), bpm * scale]),
                stops: (g.stops || []).map(([t, duration]) => [us(t), duration / scale]),
                mines: (g.mines || []).map(([t, lane, value]) => [us(t), lane, value]),
            },
        },
    };
}

export function scoreUpload(notes, meta, raw, predictHard) {
    if (raw <= LIMIT) return integrate(raw, 0);
    const duration = notes.length < 2 ? 0 : (notes.at(-1)[0] - notes[0][0]) * 1e-6;
    if (duration <= 0) return { raw, hc: raw, status: "short", grid: [] };
    const z = 12 * Math.log2((notes.length - 1) / (24 * duration));
    // Bound the longest synthesized sequence in the browser worker to one hour.
    if ((notes.length - 1) / 12 > 3600) return { raw, hc: raw, status: "resource", z, grid: [] };
    return integrate(raw, z, k => {
        const shifted = changeSpeed(notes, meta, k * STEP - z);
        return predictHard(shifted.notes, shifted.meta);
    });
}

export function probeStart(item) {
    return item?.grid?.length ? START * STEP - item.z : null;
}

export function probeLabel(item) {
    const f = probeStart(item);
    if (f == null) return methods[item?.status ?? "native"];
    return "FREQ " + f.toFixed(2) + " (" + (100 * 2 ** (f / 12)).toFixed(1) +
        "% speed) · " + item.grid.length + (item.grid.length === 1 ? " probe" : " probes");
}

// Sparse rows contain the original unrounded HC, including values just above 10.000.
export function validateOverlay(catalog, overlay) {
    if (overlay.schema !== "hc-19d-v1" || overlay.catalogDate !== catalog.generated ||
        overlay.count !== catalog.charts.length || overlay.count !== catalog.count ||
        overlay.pending !== 0 || Object.keys(overlay.rows).length !== overlay.active) {
        throw new Error("Incomplete or stale 19d catalog.");
    }
    let hits = 0;
    for (const c of catalog.charts) {
        const r = overlay.rows[c.h];
        if (!r) {
            if (c.d > LIMIT) throw new Error("Missing 19d result for " + c.h);
            continue;
        }
        hits++;
        if (!(r.raw > LIMIT) || Math.abs(r.raw - c.d) > .005001 || !Number.isFinite(r.hc) ||
            !Array.isArray(r.grid) || !Array.isArray(r.flags)) {
            throw new Error("19d baseline mismatch for " + c.h);
        }
        const replay = integrate(r.raw, r.z, k => r.grid[k - START]);
        if (replay.status !== r.status || Math.abs(replay.hc - r.hc) > 1e-7 ||
            replay.grid.length !== r.grid.length) throw new Error("Inconsistent 19d probes for " + c.h);
    }
    if (hits !== overlay.active) throw new Error("19d result outside catalog.");
    return overlay.rows;
}

export async function loadCatalog19() {
    const [base, overlay] = await Promise.all(["charts", "hc-19d"].map(async name => {
        const response = await fetch("data/" + name + ".json", { cache: "no-cache" });
        if (!response.ok) throw new Error(name + " · HTTP " + response.status);
        return name === "charts" ? response.arrayBuffer() : response.json();
    }));
    const hash = await crypto.subtle.digest("SHA-256", base);
    const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
    if (hex !== overlay.catalogSHA256) throw new Error("19d and V4.2 catalog snapshots differ.");
    const catalog = JSON.parse(new TextDecoder().decode(base));
    return { catalog, rows: validateOverlay(catalog, overlay) };
}
