import { PATTERNS_CONFIG } from "./config.js";
import { calculatePrimitives } from "./primitives.js";
import {
    CorePattern,
    CORE_CHORDSTREAM,
    CORE_COORDINATION,
    CORE_DENSITY,
    CORE_JACKS,
    CORE_STREAM,
    CORE_WILDCARD,
    SPECIFIC_4K,
    SPECIFIC_7K,
    SPECIFIC_OTHER,
} from "./patternsDef.js";

function pickSpecificFirst(specificList, remaining) {
    for (const [name, p] of specificList) {
    const n = p(remaining);
    if (n !== 0) return [n, name];
    }
    return null;
}

function pickSpecificAll(specificList, remaining) {
    const matched = [];
    for (const [name, p] of specificList) {
    const n = p(remaining);
    if (n !== 0) matched.push([n, name, p]);
    }
    return matched;
}

function resolvedMspb(pattern, specificType, meanMspb) {
    if (pattern === CorePattern.Density && specificType === "Inverse") {
    return 0.0;
    }
    return meanMspb;
}

// Recognize a repeated rhythm using the surrounding chart, rather than the
// short matcher window (which may start or end in the middle of a cycle).
function repeatingRhythmRows(rows) {
    const result = new Set();
    const tolerance = PATTERNS_CONFIG.PATTERN_STABILITY_THRESHOLD;
    for (let period = 2; period <= 8 && period * 3 <= rows.length; period++) {
        let runStart = period;
        for (let i = period; i <= rows.length; i++) {
            if (i < rows.length && Math.abs(rows[i].MsPerBeat - rows[i - period].MsPerBeat) < tolerance) continue;
            if (i - runStart >= period * 2) {
                const start = runStart - period;
                const cycle = rows.slice(start, runStart).map(row => row.MsPerBeat);
                const shortest = Math.min(...cycle);
                if (Math.max(...cycle) - shortest >= tolerance) {
                    for (let j = start; j < i; j++) result.add(rows[j]);
                    // The row before this cycle can be its entry hit after a rest.
                    if (start > 0 && rows[start - 1].MsPerBeat > Math.max(4 * 250, 2.5 * shortest)) {
                        result.add(rows[start - 1]);
                    }
                }
            }
            runStart = i + 1;
        }
    }
    return result;
}

function mixedRows(rows, mean) {
    const deviation = PATTERNS_CONFIG.PATTERN_STABILITY_THRESHOLD;
    const isMixed = (row, average) => Math.abs(row.MsPerBeat - average) >= deviation;
    if (rows.length < 2 || rows.every(row => !isMixed(row, mean))) return [];

    const intervals = rows.map(row => row.MsPerBeat).sort((a, b) => a - b);
    // MsPerBeat represents four times the actual row interval.
    const restThreshold = Math.max(4 * 250, 2.5 * intervals[(intervals.length - 1) >> 1]);
    const result = [];
    let start = 0;
    for (let end = 0; end <= rows.length; end++) {
        if (end < rows.length && rows[end].MsPerBeat <= restThreshold) continue;
        const segment = rows.slice(start, end);
        if (segment.length >= 2) {
            const average = segment.reduce((sum, row) => sum + row.MsPerBeat, 0) / segment.length;
            result.push(...segment.filter(row => isMixed(row, average)));
        }
        start = end + 1;
    }
    return result;
}

function appendFoundPattern(results, pattern, specificType, n2, remaining, lastNote, includeMixedRows, repeatingRows) {
    const d = remaining.slice(0, n2);
    const meanMspb = d.reduce((sum, x) => sum + x.MsPerBeat, 0) / d.length;
    const deviations = mixedRows(d, meanMspb).filter(row => !repeatingRows.has(row));
    const mixed = deviations.length > 0;

    const start = remaining[0].Time;
    let end;

    if (pattern === CorePattern.Jacks) {
    const endCandidate = n2 < remaining.length ? remaining[n2].Time : lastNote;
    end = Math.max(remaining[0].Time + remaining[0].MsPerBeat * 0.5, endCandidate);
    } else {
    end = n2 < remaining.length ? remaining[n2].Time : lastNote;
    }

    results.push({
    Pattern: pattern,
    SpecificType: specificType,
    Mixed: mixed,
    Start: start,
    End: end,
    MsPerBeat: resolvedMspb(pattern, specificType, meanMspb),
    ...(includeMixedRows && mixed && { MixedRows: deviations }),
    });
}

function appendCoreMatches(results, pattern, coreN, specificList, remaining, lastNote, includeMixedRows, repeatingRows) {
    if (coreN === 0) return;

    if (PATTERNS_CONFIG.ENABLE_MULTI_LABEL_SAME_WINDOW) {
    const matched = pickSpecificAll(specificList, remaining);
    if (!matched.length) {
            appendFoundPattern(results, pattern, null, coreN, remaining, lastNote, includeMixedRows, repeatingRows);
            return;
    }

    // A matcher marked exclusive (Brackets) claims the window outright, so the
    // same rows are not reported as a dense or general chordstream as well.
    const exclusive = matched.find((entry) => entry[2] && entry[2].exclusive);
    for (const [m, specificType] of (exclusive ? [exclusive] : matched)) {
            appendFoundPattern(results, pattern, specificType, Math.max(coreN, m), remaining, lastNote, includeMixedRows, repeatingRows);
    }
    return;
    }

    const picked = pickSpecificFirst(specificList, remaining);
    if (picked == null) {
    appendFoundPattern(results, pattern, null, coreN, remaining, lastNote, includeMixedRows, repeatingRows);
    return;
    }

    const [m, specificType] = picked;
    appendFoundPattern(results, pattern, specificType, Math.max(coreN, m), remaining, lastNote, includeMixedRows, repeatingRows);
}

function matches(specificPatterns, lastNote, primitives, includeMixedRows) {
    const results = [];
    const repeatingRows = repeatingRhythmRows(primitives);
    // The longest fixed rule checks eight rows. Keep one extra row for End.
    const lookahead = 1 + Math.max(8, PATTERNS_CONFIG.RELEASE_SCAN_ROWS, PATTERNS_CONFIG.JACKY_CONTEXT_WINDOW);

    for (let start = 0; start < primitives.length; start++) {
    const remaining = primitives.slice(start, start + lookahead);
    appendCoreMatches(results, CorePattern.Stream, CORE_STREAM(remaining), specificPatterns.Stream, remaining, lastNote, includeMixedRows, repeatingRows);
    appendCoreMatches(results, CorePattern.Chordstream, CORE_CHORDSTREAM(remaining), specificPatterns.Chordstream, remaining, lastNote, includeMixedRows, repeatingRows);
    appendCoreMatches(results, CorePattern.Jacks, CORE_JACKS(remaining), specificPatterns.Jack, remaining, lastNote, includeMixedRows, repeatingRows);
    appendCoreMatches(results, CorePattern.Coordination, CORE_COORDINATION(remaining), specificPatterns.Coordination, remaining, lastNote, includeMixedRows, repeatingRows);
    appendCoreMatches(results, CorePattern.Density, CORE_DENSITY(remaining), specificPatterns.Density, remaining, lastNote, includeMixedRows, repeatingRows);
    appendCoreMatches(results, CorePattern.Wildcard, CORE_WILDCARD(remaining), specificPatterns.Wildcard, remaining, lastNote, includeMixedRows, repeatingRows);

    }

    return results;
}

export function find(chart, { includeMixedRows = false } = {}) {
    const primitives = calculatePrimitives(chart);
    let keymodePatterns;

    if (chart.Keys === 4) keymodePatterns = SPECIFIC_4K();
    else if (chart.Keys === 7) keymodePatterns = SPECIFIC_7K();
    else keymodePatterns = SPECIFIC_OTHER();

    return matches(keymodePatterns, chart.LastNote - chart.FirstNote, primitives, includeMixedRows);
}
