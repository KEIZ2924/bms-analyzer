// V5 review scores. Never replace a held-out baseline with a catalog score.
export const panels = {
    catalog: "19d catalog",
    hc: "Earlier HC fit",
    freq: "Earlier FREQ sweeps",
    sing: "Earlier Singularity",
    legacy: "Old linear preview",
};

export function calibratedHC(hard, slope) {
    return hard <= 9 ? hard : 9 + (hard - 9) * slope;
}

export function median(values) {
    if (!values.length) return null;
    values.sort((a, b) => a - b);
    const m = Math.floor(values.length / 2);
    return values.length % 2 ? values[m] : (values[m - 1] + values[m]) / 2;
}

export function panelData(catalog, review, overlay) {
    if (catalog.generated !== review.catalogDate || !(review.previewSlope > 0 && review.previewSlope < 1)) {
        throw new Error("Catalog and V5 review snapshots do not match.");
    }
    const byHash = new Map(catalog.charts.map(chart => [chart.h, chart]));
    if (!overlay) throw new Error("Missing 19d catalog.");
    const data = {
        catalog: catalog.charts.map(chart => ({ chart, current: true, result: overlay[chart.h] })),
        legacy: catalog.charts.map(chart => ({ chart })),
    };
    for (const panel of ["hc", "freq", "sing"]) {
        data[panel] = Object.entries(review[panel]).map(([hash, item]) => {
            const chart = byHash.get(hash);
            if (!chart) throw new Error("Missing catalog chart " + hash);
            return { chart, ...item };
        });
    }
    return data;
}

export function scores(item, freq, slope) {
    const { chart, points } = item;
    if (points) {
        const point = points[freq];
        if (!point) throw new RangeError("FREQ step not measured");
        const [oldE, , e] = point.easy;
        const [oldH, center, h] = point.hard;
        return { oldE, oldH, e, h, center, de: e - oldE, dh: h - oldH, gap: h - e };
    }
    if (freq !== 0) throw new RangeError("No speed probes in this panel");
    const { e, d } = chart;
    if (item.current) {
        const oldH = item.result?.raw ?? d;
        const h = item.result?.hc ?? oldH;
        return { oldE: e, oldH, e, h, center: h, de: 0, dh: h - oldH, gap: h - e };
    }
    const h = item.hard ?? calibratedHC(d, slope);
    return { oldE: e, oldH: d, e, h, center: h, de: 0, dh: h - d, gap: h - e };
}

export function stepAt(item, freq) {
    const start = item.points?.[freq];
    const end = item.points?.[freq + 1];
    if (!end) return null;
    return {
        easy: end.easy[2] - start.easy[2],
        hard: end.hard[2] - start.hard[2],
        oldEasy: end.easy[0] - start.easy[0],
        oldHard: end.hard[0] - start.hard[0],
    };
}

export function primaryTag(item, tables) {
    if (item.level == null) return null;
    const key = item.source === "modern" ? "mod" : item.source;
    const symbol = tables.find(t => t.key === key).sym;
    return symbol + (item.level - (key === "dy" ? 5 : 0));
}
