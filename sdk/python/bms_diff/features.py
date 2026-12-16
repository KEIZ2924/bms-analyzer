"""V4 Unified Physics & Vibro/Gachi-Decoupled Feature Extractor (EASY + HARD).

Major upgrades over V3.2 (extract_v31_features.py):
  1. Orthogonal 7-bit Chord-Mask Vibro vs Gachi vs 6-7K Full-Press Decomposition:
     - Computes 4 parallel load streams: raw, non_vibro (body), dof (biomechanical wrist-DOF),
       and vibro_67k (6-7K full-press static jacks), plus per-second unique-mask count,
       mask-change rate, Hamming key-switch rate, changing-chordjack rate, and vibro Hz.
     - Distinguishes playable low-level vibro (fragmentation [≡], GOODTEK, りりくろ！) from
       high-level gachi with 6-7K jacks (the lost dedicated, テキトウInfinite love [HEARTLESS]).
  2. Fixes ratio upper-clip bug: unclips normal_pg from 0.50 -> 2.50 (accurate EASY recovery on
     TOTAL=1200..2000 charts like Nan [HYPER] and りりくろ！).
  3. Exact LR2 #RANK millisecond timing windows (RANK 0..4 -> real PG/GR/GD ms half-widths)
     propagated cleanly into both gauge simulators and sequence/global features.
  4. Physically TOTAL-Isolated LR2 HARD Gauge Simulator:
     - Uses exact LR2 HARD mechanics (+0.10%/note fixed recovery, -8% blended BAD/POOR damage
       halved below 30% HP, hard_damage = max(mul(TOTAL), short(notes)) which is identically 1.0
       for ALL charts with TOTAL >= 240 and notes >= 1000!).
     - Splits output cleanly into:
         * HARD-safe tensors (sec_common, evt_x, glob_common): ZERO leakage of TOTAL when TOTAL >= 240!
         * EASY-only TOTAL/gauge tensors (sec_easy, glob_easy): full EASY TOTAL monotonicity.

100% deterministic pure float/int math, directly portable to C++/CUDA.
"""

from __future__ import annotations

import math
import numpy as np

from .parser import gauge_parameters as parameters

MIN_REAL_LN_US = 50_000
GAUGE_SKILLS_EASY = (6.0, 12.0, 20.0, 30.0, 42.0, 56.0, 74.0)
GAUGE_SKILLS_HARD = (8.0, 16.0, 26.0, 38.0, 52.0, 68.0, 88.0)

# Exact LR2 judge half-windows in milliseconds: (PG, GR, GD)
# RANK 0=VERY HARD, 1=HARD, 2=NORMAL, 3=EASY, 4=VERY EASY
LR2_RANK_MS = {
    0: (8.0, 24.0, 40.0),
    1: (15.0, 30.0, 60.0),
    2: (18.0, 40.0, 100.0),
    3: (21.0, 60.0, 120.0),
    4: (25.0, 70.0, 140.0),
}


def lr2_rank_physics(rank_raw: float | int | None) -> tuple[float, float, float, float, float]:
    """Return (rank_clamped, inv_gd, inv_gr, easy_rank_mult, hard_rank_mult)."""
    r_int = 2 if rank_raw is None else int(round(float(rank_raw)))
    r_int = max(0, min(4, r_int))
    pg_ms, gr_ms, gd_ms = LR2_RANK_MS[r_int]
    inv_gd = 100.0 / gd_ms  # RANK3=0.833, RANK2=1.000, RANK1=1.667, RANK0=2.500
    inv_gr = 40.0 / gr_ms   # RANK3=0.667, RANK2=1.000, RANK1=1.333, RANK0=1.667
    # Smooth, strictly monotone physical miss-rate multipliers for gauge simulators:
    # Tighter GD window raises POOR/BAD probability nonlinearly, especially on HARD!
    easy_mult = 1.0 + 0.35 * (inv_gd - 1.0)
    hard_mult = 1.0 + 0.55 * (inv_gd - 1.0)
    return float(r_int), inv_gd, inv_gr, max(0.75, easy_mult), max(0.75, hard_mult)


# ==================== EXACT STREAM LAYOUTS & SINGLE-LOG1P MASKS ====================
# sec_common [T, 146] — 100% TOTAL-invariant whenever TOTAL >= 240!
#   [0:63]    core V3.1 raw counts/loads/nps + multi-scale (0.3..24s) + future (1,4,12s) load/notes -> LOG1P
#   [63:68]   r/n, rank, inv_gd, inv_gr, log1p(dur) (5 dims) -> ID
#   [68:78]   slow gap/dt counts (10 dims) -> LOG1P
#   [78:80]   chord_frac (ID), sqrt(notes_3s) (LOG1P)
#   [80:87]   ultra-fast dt<50ms, hh<55ms, gap<25ms (LOG1P), burst_local (LOG1P),
#             peak_ratio (ID), local_rhythm_irreg (ID), jack_conc (ID)
#   [87:98]   11-dim LN channels ([87:96] LOG1P, [96:98] ID)
#   [98:114]  16-dim ORTHOGONAL VIBRO / GACHI / ENTROPY channels
#   [114:135] 7-cap LR2 HARD gauge trajectories (7*3=21 dims) -> ID
#   [135:138] self-normalized HARD gauge at cap=s*_hard_dof (3 dims) -> ID
#   [138:143] log1p(s*_hard_raw), log1p(s*_hard_dof), log1p(s*_hard_nv), log(hard_damage) (ID),
#             rel_load_hard = load_dof/(s*_hard_dof+1) (LOG1P)
#   [143:151] 8-dim V4.1 SOFLAN / #STOP / #MINE visual gimmick channels (100% TOTAL-invariant!):
#             143: scroll_dev_1s (ID), 144: scroll_fast_1s (ID), 145: scroll_slow_1s (ID),
#             146: bpm_jumps_1s (LOG1P), 147: stop_cnt_1s (LOG1P), 148: stop_dur_1s (LOG1P),
#             149: mines_1s (LOG1P), 150: mine_near_1s (LOG1P)
SEC_COMMON_DIM = 151
SEC_COMMON_LOG_MASK = np.zeros(SEC_COMMON_DIM, dtype=bool)
SEC_COMMON_LOG_MASK[0:63] = True
SEC_COMMON_LOG_MASK[68:78] = True
SEC_COMMON_LOG_MASK[79] = True
SEC_COMMON_LOG_MASK[80:84] = True
SEC_COMMON_LOG_MASK[87:96] = True
for _i in (98, 99, 100, 101, 102, 104, 106, 108, 109, 111, 112, 113, 142, 146, 147, 148, 149, 150):
    SEC_COMMON_LOG_MASK[_i] = True

# sec_easy [T, 37] — EASY-only TOTAL/ratio, future recovery, & EASY gauge trajectories (NEVER fed to HARD head!)
#   [0:3]     future (1, 4, 12s) recovery (e_idx - r) * ratio -> LOG1P
#   [3:8]     ratio, log1p(ratio), log1p(rem*ratio), exp(-rem*ratio/30), ratio/n -> ID
#   [8:29]    7-cap EASY gauge trajectories (7*3=21 dims) -> ID
#   [29:32]   self-normalized EASY gauge at cap=s*_easy_dof (3 dims) -> ID
#   [32:37]   tail_deficit_at_s* (LOG1P), rel_load_easy (LOG1P),
#             log1p(s*_easy_raw) (ID), log1p(s*_easy_dof) (ID), log1p(s*_easy_nv) (ID)
SEC_EASY_DIM = 37
SEC_EASY_LOG_MASK = np.zeros(SEC_EASY_DIM, dtype=bool)
SEC_EASY_LOG_MASK[0:3] = True
SEC_EASY_LOG_MASK[32] = True
SEC_EASY_LOG_MASK[33] = True

SEC_FULL_DIM = SEC_COMMON_DIM + SEC_EASY_DIM  # 176
SEC_FULL_LOG_MASK = np.concatenate([SEC_COMMON_LOG_MASK, SEC_EASY_LOG_MASK])

# evt_common [E, 82] — 24-press event stream, 100% TOTAL-invariant whenever TOTAL >= 240!
# evt_easy   [E,  6] — EASY-only TOTAL/credit/s*_easy event channels (NEVER fed to HARD head!)
EVT_COMMON_DIM = 82
EVT_EASY_DIM = 6
EVT_FULL_DIM = EVT_COMMON_DIM + EVT_EASY_DIM  # 88

EVT_COMMON_LOG_MASK = np.zeros(EVT_COMMON_DIM, dtype=bool)
for _i in (
    0, 1, 3, 4, 6, 7, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19,
    21, 22, 23, 24, 25, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 58,
    76, 77, 78,
):
    EVT_COMMON_LOG_MASK[_i] = True
EVT_EASY_LOG_MASK = np.zeros(EVT_EASY_DIM, dtype=bool)
EVT_FULL_LOG_MASK = np.concatenate([EVT_COMMON_LOG_MASK, EVT_EASY_LOG_MASK])

# glob_common [55] — 100% TOTAL-invariant whenever TOTAL >= 240! (48 base + 7 Soflan/STOP/MINE)
GLOB_COMMON_DIM = 55
# glob_easy [32] — EASY-only TOTAL/ratio & EASY gauge summary (NEVER fed to HARD head!)
GLOB_EASY_DIM = 32
GLOB_FULL_DIM = GLOB_COMMON_DIM + GLOB_EASY_DIM  # 87


def apply_transform(x: np.ndarray, log_mask: np.ndarray) -> np.ndarray:
    out = x.astype(np.float32, copy=True)
    if log_mask.any():
        v = out[..., log_mask]
        out[..., log_mask] = np.sign(v) * np.log1p(np.abs(v))
    return out


# ==================== EXACT LR2 EASY GAUGE SIMULATOR ====================
def _sim_easy_trajectory(
    load_1s: np.ndarray,
    load_03s: np.ndarray,
    notes_1s: np.ndarray,
    ratio: float,
    rank_mult: float,
    cap: float,
    g_init: float = 20.0,
    return_traj: bool = False,
):
    T = len(load_1s)
    tail_start = max(0, T - 20)
    ramp_end = min(T - 1, max(3, T // 8))
    g = g_init
    min_g = g_init
    min_after_ramp = 100.0
    min_tail = 100.0
    below80 = 0
    denom_scale = 0.55 * cap + 1.5
    traj = np.empty((T, 3), dtype=np.float32) if return_traj else None

    for t_i in range(T):
        n_t = float(notes_1s[t_i])
        if n_t > 0.0:
            exc = max(0.0, float(load_1s[t_i]) - cap) + 0.35 * max(0.0, float(load_03s[t_i]) - 1.35 * cap)
            p_miss = (exc * rank_mult) / (exc * rank_mult + denom_scale)
            dg = (1.0 - p_miss) * n_t * ratio - p_miss * n_t * 3.8
            new_g = min(100.0, max(2.0, g + dg))
            actual_dg = new_g - g
            g = new_g
        else:
            actual_dg = 0.0
        if g < min_g:
            min_g = g
        if t_i >= ramp_end and g < min_after_ramp:
            min_after_ramp = g
        if t_i >= tail_start and g < min_tail:
            min_tail = g
        if g < 80.0:
            below80 += 1
        if return_traj:
            traj[t_i, 0] = g / 100.0
            traj[t_i, 1] = actual_dg / 20.0
            traj[t_i, 2] = max(0.0, 80.0 - g) / 80.0

    summ = np.array(
        [g / 100.0, min_after_ramp / 100.0, below80 / max(1, T)],
        dtype=np.float32,
    )
    return g, min_tail, min_g, summ, traj


def _solve_easy_critical(
    load_1s: np.ndarray,
    load_03s: np.ndarray,
    notes_1s: np.ndarray,
    ratio: float,
    rank_mult: float,
) -> tuple[float, float, float]:
    max_load = max(float(load_1s.max()), float(load_03s.max()) / 1.35, 1.0)
    tot_n = float(notes_1s.sum())
    g_init_solve = max(20.0, min(79.5, 81.0 - tot_n * 0.05))
    hi_cap = max(8.0, max_load * 1.35 + 2.0)

    def _bsearch(check_fn, hi_val: float) -> float:
        lo, hi = 0.0, hi_val
        if not check_fn(hi):
            hi *= 2.0
        for _ in range(18):
            mid = 0.5 * (lo + hi)
            if check_fn(mid):
                hi = mid
            else:
                lo = mid
        return 0.5 * (lo + hi)

    s_easy = _bsearch(
        lambda c: _sim_easy_trajectory(load_1s, load_03s, notes_1s, ratio, rank_mult, c, g_init=g_init_solve)[0] >= 80.0,
        hi_cap,
    )
    s_tail20 = _bsearch(
        lambda c: _sim_easy_trajectory(load_1s, load_03s, notes_1s, ratio, rank_mult, c, g_init=g_init_solve)[1] >= 65.0,
        hi_cap,
    )
    s_wall = _bsearch(
        lambda c: _sim_easy_trajectory(load_1s, load_03s, notes_1s, ratio, rank_mult, c, g_init=80.0)[2] >= 35.0,
        hi_cap,
    )
    return s_easy, s_tail20, s_wall


# ==================== EXACT LR2 HARD GAUGE SIMULATOR (TOTAL-ISOLATED FOR TOTAL>=240!) ====================
def _sim_hard_trajectory(
    load_1s: np.ndarray,
    load_03s: np.ndarray,
    notes_1s: np.ndarray,
    hard_damage: float,
    rank_mult: float,
    cap: float,
    return_traj: bool = False,
):
    """Exact LR2 HARD gauge physics:
      - Starts at 100.0%
      - Fixed recovery +0.10%/note (INDEPENDENT of #TOTAL!)
      - Blended BAD(-6%)/POOR(-10%) = -8.2% * hard_damage, HALVED below 30.0% HP!
      - Clear condition: survives whole chart (min_g > 0.0%)!
    """
    T = len(load_1s)
    g = 100.0
    min_g = 100.0
    below30 = 0
    dead = False
    denom_scale = 0.50 * cap + 1.5
    dmg_high = 8.2 * hard_damage
    dmg_low = 4.1 * hard_damage
    traj = np.empty((T, 3), dtype=np.float32) if return_traj else None

    for t_i in range(T):
        n_t = float(notes_1s[t_i])
        if dead:
            actual_dg = 0.0
            g = 0.0
        elif n_t > 0.0:
            exc = max(0.0, float(load_1s[t_i]) - cap) + 0.40 * max(0.0, float(load_03s[t_i]) - 1.35 * cap)
            p_miss = (exc * rank_mult) / (exc * rank_mult + denom_scale)
            gain = (1.0 - p_miss) * n_t * 0.10
            # Exact piecewise step across the 30% low-HP armor boundary
            if g >= 30.0:
                net_hi = gain - p_miss * n_t * dmg_high
                if g + net_hi >= 30.0:
                    new_g = min(100.0, g + net_hi)
                else:
                    # Fraction f of the second brings g from current down to 30.0; remainder (1-f) uses low-HP armor!
                    f = (g - 30.0) / max(1e-9, -net_hi)
                    rem_net = (1.0 - f) * (gain - p_miss * n_t * dmg_low)
                    new_g = min(100.0, max(0.0, 30.0 + rem_net))
            else:
                net_lo = gain - p_miss * n_t * dmg_low
                if g + net_lo <= 30.0:
                    new_g = max(0.0, g + net_lo)
                else:
                    f = (30.0 - g) / max(1e-9, net_lo)
                    rem_net = (1.0 - f) * (gain - p_miss * n_t * dmg_high)
                    new_g = min(100.0, max(0.0, 30.0 + rem_net))
            actual_dg = new_g - g
            g = new_g
            if g <= 1e-6:
                g = 0.0
                dead = True
        else:
            actual_dg = 0.0

        if g < min_g:
            min_g = g
        if g < 30.0:
            below30 += 1
        if return_traj:
            traj[t_i, 0] = g / 100.0
            traj[t_i, 1] = actual_dg / 20.0
            traj[t_i, 2] = max(0.0, 30.0 - g) / 30.0

    summ = np.array(
        [g / 100.0, min_g / 100.0, below30 / max(1, T)],
        dtype=np.float32,
    )
    return g, min_g, dead, summ, traj


def _solve_hard_critical(
    load_1s: np.ndarray,
    load_03s: np.ndarray,
    notes_1s: np.ndarray,
    hard_damage: float,
    rank_mult: float,
) -> tuple[float, float]:
    """Return (s*_hard_survive [min_g > 2%], s*_hard_safe [min_g >= 30%])."""
    max_load = max(float(load_1s.max()), float(load_03s.max()) / 1.35, 1.0)
    hi_cap = max(8.0, max_load * 1.40 + 2.0)

    def _bsearch(min_thresh: float) -> float:
        lo, hi = 0.0, hi_cap
        if _sim_hard_trajectory(load_1s, load_03s, notes_1s, hard_damage, rank_mult, hi)[1] < min_thresh:
            hi *= 2.0
        for _ in range(18):
            mid = 0.5 * (lo + hi)
            _, mg, dead, _, _ = _sim_hard_trajectory(load_1s, load_03s, notes_1s, hard_damage, rank_mult, mid)
            if (not dead) and mg >= min_thresh:
                hi = mid
            else:
                lo = mid
        return 0.5 * (lo + hi)

    return _bsearch(2.0), _bsearch(30.0)


# ==================== CHORD-MASK VIBRO / GACHI DECOMPOSITION ====================
def _fast_repeat_share(times, lanes, masks, bpm=170):
    """Display only. Five regular strikes of one key with a fixed chord shape."""
    if len(times) < 5:
        return 0.0
    max_span = (60_000_000 + bpm - 1) // bpm
    hits = 0
    for lane in range(7):
        ix = np.flatnonzero(lanes == lane)
        if len(ix) < 5:
            continue
        ts = times[ix]
        starts = np.flatnonzero(ts[4:] - ts[:-4] <= max_span)
        if not len(starts):
            continue
        windows = starts[:, None] + np.arange(5)
        chord = masks[ix[windows]]
        gaps = np.diff(ts[windows], axis=1)
        lo = gaps.min(axis=1)
        valid = ((chord == chord[:, :1]).all(axis=1)
                 & (lo > 0) & (gaps.max(axis=1) <= 1.2 * lo))
        hits += np.unique(windows[valid]).size
    return hits / len(times)


def _analyze_chord_masks(t_us: np.ndarray, k: np.ndarray) -> dict[str, np.ndarray]:
    """Compute exact per-row & per-note 7-bit chord-mask Vibro / Gachi features."""
    n = len(t_us)
    km = k < 7
    k_idx = np.flatnonzero(km)

    note_w_vib1 = np.zeros(n, dtype=np.float64)
    note_w_vib2 = np.zeros(n, dtype=np.float64)
    note_w_vib = np.zeros(n, dtype=np.float64)
    note_dof_scale = np.ones(n, dtype=np.float64)
    note_vibro67 = np.zeros(n, dtype=np.float64)
    note_ham = np.zeros(n, dtype=np.float64)
    note_chg_jack = np.zeros(n, dtype=np.float64)
    note_full67_same = np.zeros(n, dtype=np.float64)

    if len(k_idx) < 2:
        return {
            "vibro_share": 0.0,
            "row_t_s": np.zeros(0, dtype=np.float64),
            "row_m": np.zeros(0, dtype=np.int32),
            "row_c": np.zeros(0, dtype=np.int32),
            "row_rdt": np.zeros(0, dtype=np.float64),
            "row_ham": np.zeros(0, dtype=np.float64),
            "row_chg_jack": np.zeros(0, dtype=np.float64),
            "row_jack": np.zeros(0, dtype=np.float64),
            "row_f67_chg": np.zeros(0, dtype=np.float64),
            "row_f67_same": np.zeros(0, dtype=np.float64),
            "row_w_vib": np.zeros(0, dtype=np.float64),
            "row_max_run": np.zeros(0, dtype=np.float64),
            "note_w_vib1": note_w_vib1,
            "note_w_vib2": note_w_vib2,
            "note_w_vib": note_w_vib,
            "note_dof_scale": note_dof_scale,
            "note_vibro67": note_vibro67,
            "note_ham": note_ham,
            "note_chg_jack": note_chg_jack,
            "note_full67_same": note_full67_same,
        }

    kt = t_us[k_idx]
    kl = k[k_idx]

    # V4.1 Anmitsu-aware non-repeating-lane chord clustering (<= 21ms exact LR2 PGREAT window AND distinct lane!).
    # Catches micro-strummed/delayed vibro (e.g. 13ms [2+7]<->[4+5] in Nan) while preventing 30ms->27ms
    # stair-merge discontinuities under 1.10x speedup!
    row_t = []
    row_m = []
    row_c = []
    note_to_row = np.empty(len(k_idx), dtype=np.int32)
    ct = int(kt[0])
    cm = 1 << int(kl[0])
    cc = 1
    r_id = 0
    note_to_row[0] = 0
    for idx_i in range(1, len(k_idx)):
        ti = int(kt[idx_i])
        li = int(kl[idx_i])
        bit = 1 << li
        if (ti - ct <= 21_000) and ((cm & bit) == 0):
            cm |= bit
            cc += 1
            note_to_row[idx_i] = r_id
        else:
            row_t.append(ct)
            row_m.append(cm)
            row_c.append(cc)
            r_id += 1
            ct = ti
            cm = bit
            cc = 1
            note_to_row[idx_i] = r_id
    row_t.append(ct)
    row_m.append(cm)
    row_c.append(cc)

    R = len(row_t)
    rt = np.array(row_t, dtype=np.int64)
    rm = np.array(row_m, dtype=np.int32)
    rc = np.array(row_c, dtype=np.int32)
    rt_s = (rt - t_us[0]) / 1e6
    rdt = np.diff(rt, prepend=rt[0] - 1_000_000) / 1e6

    # V4.1 SPEED-MONOTONE VIBRO DETECTION:
    # Break repeating-mask runs ONLY on real phrase pauses (rdt > 0.28s, i.e., <3.6 Hz), NOT at 0.145s!
    # Then apply a smooth speed gate across [0.22, 0.28]s -> for ALL jacks faster than 4.5 Hz,
    # w_vib is 100% invariant to 1.10x speedup, eliminating 1.10x speedup boundary inversions!
    cont = rdt <= 0.280
    fast_jck = rdt <= 0.155
    steady = np.ones(R, dtype=bool)
    if R > 2:
        steady[2:] = np.abs(rdt[2:] - rdt[1:-1]) <= np.maximum(0.016, 0.24 * rdt[2:])

    same1 = np.zeros(R, dtype=bool)
    same1[1:] = (rm[1:] == rm[:-1]) & cont[1:]
    same2 = np.zeros(R, dtype=bool)
    if R > 2:
        same2[2:] = (rm[2:] == rm[:-2]) & cont[2:] & cont[1:-1] & steady[2:]

    pop_lut = np.array([bin(x).count("1") for x in range(128)], dtype=np.int32)
    ov = np.zeros(R, dtype=np.int32)
    ham = np.zeros(R, dtype=np.int32)
    un = np.ones(R, dtype=np.int32)
    if R > 1:
        m0 = rm[:-1] & 127
        m1 = rm[1:] & 127
        ov[1:] = pop_lut[m0 & m1]
        ham[1:] = pop_lut[m0 ^ m1]
        un[1:] = np.maximum(1, pop_lut[m0 | m1])
    jac = ov / un
    near1 = (jac >= 0.66) & cont & steady

    jack_row = (ov >= 1) & fast_jck
    chg_jack_row = (ov >= 1) & (ham >= 1) & fast_jck
    f67_chg = (rc >= 6) & (ham >= 1) & fast_jck
    f67_same = (rc >= 6) & same1 & fast_jck

    def calc_run_lens(flag: np.ndarray) -> np.ndarray:
        lens = np.ones(R, dtype=np.int32)
        cur = 1
        for i in range(1, R):
            if flag[i]:
                cur += 1
            else:
                if cur >= 2:
                    lens[i - cur : i] = cur
                cur = 1
        if cur >= 2:
            lens[R - cur : R] = cur
        return lens

    run_s1 = calc_run_lens(same1)
    run_n1 = calc_run_lens(near1)
    run_12 = calc_run_lens(same1 | same2)

    # Smooth fade ONLY in slow [0.22..0.28]s band; flat 1.0 everywhere above 4.5 Hz!
    speed_gate = np.clip((0.28 - rdt) / 0.06, 0.0, 1.0)
    w_vib1 = np.clip((np.maximum(run_s1, 0.85 * run_n1) - 3.0) / 6.0, 0.0, 1.0) * speed_gate
    w_vib2 = np.clip((run_12 - 5.0) / 8.0, 0.0, 1.0) * speed_gate
    w_vib = np.maximum(w_vib1, 0.85 * w_vib2)

    # Biomechanical wrist-DOF factor per row:
    # - 1..4K static vibro collapses ch keys -> ~1.15 DOF
    # - 5..7K full-press retains extra two-hand force factor (1.15 + 0.25*(ch-4))
    eff_dof = 1.15 + 0.25 * np.maximum(0.0, rc.astype(np.float64) - 4.0)
    row_dof_scale = (1.0 - w_vib) + w_vib * np.minimum(1.0, eff_dof / np.maximum(1.0, rc.astype(np.float64)))

    # Map back to 7K notes
    note_w_vib1[k_idx] = w_vib1[note_to_row]
    note_w_vib2[k_idx] = w_vib2[note_to_row]
    note_w_vib[k_idx] = w_vib[note_to_row]
    note_dof_scale[k_idx] = row_dof_scale[note_to_row]
    note_vibro67[k_idx] = w_vib[note_to_row] * (rc[note_to_row] >= 6)
    note_ham[k_idx] = ham[note_to_row] / np.maximum(1.0, rc[note_to_row])
    note_chg_jack[k_idx] = chg_jack_row[note_to_row].astype(np.float64)
    note_full67_same[k_idx] = f67_same[note_to_row].astype(np.float64)

    return {
        "vibro_share": _fast_repeat_share(kt, kl, rm[note_to_row]),
        "row_t_s": rt_s,
        "row_m": rm,
        "row_c": rc,
        "row_rdt": rdt,
        "row_ham": ham.astype(np.float64),
        "row_chg_jack": chg_jack_row.astype(np.float64),
        "row_jack": jack_row.astype(np.float64),
        "row_f67_chg": f67_chg.astype(np.float64),
        "row_f67_same": f67_same.astype(np.float64),
        "row_w_vib": w_vib,
        "row_max_run": np.maximum(run_s1, run_12).astype(np.float64),
        "note_w_vib1": note_w_vib1,
        "note_w_vib2": note_w_vib2,
        "note_w_vib": note_w_vib,
        "note_dof_scale": note_dof_scale,
        "note_vibro67": note_vibro67,
        "note_ham": note_ham,
        "note_chg_jack": note_chg_jack,
        "note_full67_same": note_full67_same,
    }


def _ln_second_features(
    a: np.ndarray,
    t: np.ndarray,
    k: np.ndarray,
    clock: np.ndarray,
    ln_ratio: float,
    ln_coverage: float,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    T = len(clock)
    n = len(a)
    ends_us = a[:, 2]
    dur_us = ends_us - a[:, 0]
    eff_mask = (ends_us > 0) & (dur_us >= MIN_REAL_LN_US)

    if not eff_mask.any():
        return (
            np.zeros((T, 11), dtype=np.float32),
            np.zeros(n, dtype=np.float32),
            np.zeros(n, dtype=np.float32),
        )

    t0 = a[0, 0]
    starts = (a[eff_mask, 0] - t0) / 1e6
    ends = (ends_us[eff_mask] - t0) / 1e6
    lanes = k[eff_mask]
    durs = ends - starts

    sec_feats = np.zeros((T, 11), dtype=np.float32)
    r_head = np.clip(np.searchsorted(clock, starts - 1e-7), 0, T - 1)
    r_tail = np.clip(np.searchsorted(clock, ends - 1e-7), 0, T - 1)

    short_mask = durs < 0.25
    np.add.at(sec_feats[:, 0], r_head, 1.0)
    np.add.at(sec_feats[:, 1], r_tail, 1.0)
    np.add.at(sec_feats[:, 7], r_head[short_mask], 1.0)
    np.add.at(sec_feats[:, 8], r_head[~short_mask], 1.0)

    bin_l = clock - 1.0
    bin_r = clock
    active_at_note = np.zeros(n, dtype=np.float32)
    same_hand_lock = np.zeros(n, dtype=np.float32)

    for s_t, e_t, ln_lane in zip(starts, ends, lanes):
        j0 = max(0, int(np.searchsorted(bin_r, s_t + 1e-9)))
        j1 = min(T - 1, int(np.searchsorted(bin_l, e_t - 1e-9)) - 1)
        if j1 < j0:
            j1 = j0
        if j0 < T:
            sl = np.maximum(bin_l[j0 : j1 + 1], s_t)
            sr = np.minimum(bin_r[j0 : j1 + 1], e_t)
            ov = np.maximum(0.0, sr - sl)
            sec_feats[j0 : j1 + 1, 2] += ov
            if ln_lane == 7:
                sec_feats[j0 : j1 + 1, 4] += ov

        ni0 = int(np.searchsorted(t, s_t + 1e-6))
        ni1 = int(np.searchsorted(t, e_t - 1e-6))
        if ni1 > ni0:
            active_at_note[ni0:ni1] += 1.0
            if ln_lane <= 2:
                same_hand_lock[ni0:ni1] += (k[ni0:ni1] <= 2)
            elif 4 <= ln_lane <= 6:
                same_hand_lock[ni0:ni1] += ((k[ni0:ni1] >= 4) & (k[ni0:ni1] <= 6))

    ev_t = np.concatenate([starts, ends])
    ev_d = np.concatenate([np.ones(len(starts), dtype=np.int32), -np.ones(len(ends), dtype=np.int32)])
    order = np.argsort(ev_t, kind="mergesort")
    cur = 0
    for et, ed in zip(ev_t[order], ev_d[order]):
        cur += int(ed)
        ji = min(T - 1, max(0, int(np.searchsorted(bin_r, et))))
        if cur > sec_feats[ji, 3]:
            sec_feats[ji, 3] = float(cur)
    sec_feats[:, 3] = np.maximum(sec_feats[:, 3], np.ceil(sec_feats[:, 2] - 1e-6))

    r_idx = np.searchsorted(t, clock + 1e-7)
    l_idx = np.searchsorted(t, clock - 1.0 + 1e-7)
    cs_tap = np.cumsum(np.r_[0.0, (active_at_note > 0).astype(np.float64)])
    cs_hand = np.cumsum(np.r_[0.0, (same_hand_lock > 0).astype(np.float64)])
    sec_feats[:, 5] = (cs_tap[r_idx] - cs_tap[l_idx]).astype(np.float32)
    sec_feats[:, 6] = (cs_hand[r_idx] - cs_hand[l_idx]).astype(np.float32)
    sec_feats[:, 9] = float(ln_ratio)
    sec_feats[:, 10] = float(ln_coverage)

    return sec_feats, active_at_note, eff_mask.astype(np.float32)


def _build_easy_outputs(
    *,
    ratio: float,
    n: int,
    t_last: float,
    clock: np.ndarray,
    r: np.ndarray,
    fut_notes_raw: list[np.ndarray],
    load_raw_1s: np.ndarray,
    load_raw_03s: np.ndarray,
    load_dof_1s: np.ndarray,
    load_dof_03s: np.ndarray,
    load_nv_1s: np.ndarray,
    load_nv_03s: np.ndarray,
    notes_1s: np.ndarray,
    easy_rank_mult: float,
    remaining: np.ndarray | None = None,
    sec_i: np.ndarray | None = None,
    need_evt_glob: bool = True,
) -> tuple[np.ndarray, np.ndarray | None, np.ndarray | None, tuple[float, float, float]]:
    T = len(clock)
    s_easy_raw, s_easy_raw_t20, s_easy_raw_wall = _solve_easy_critical(load_raw_1s, load_raw_03s, notes_1s, ratio, easy_rank_mult)
    s_easy_dof, s_easy_dof_t20, s_easy_dof_wall = _solve_easy_critical(load_dof_1s, load_dof_03s, notes_1s, ratio, easy_rank_mult)
    s_easy_nv, _, _ = _solve_easy_critical(load_nv_1s, load_nv_03s, notes_1s, ratio, easy_rank_mult)

    easy_per_sec = np.empty((T, len(GAUGE_SKILLS_EASY) * 3), dtype=np.float32)
    easy_summ = np.empty(len(GAUGE_SKILLS_EASY) * 3, dtype=np.float32)
    for si, cap in enumerate(GAUGE_SKILLS_EASY):
        _, _, _, sm, tr = _sim_easy_trajectory(load_dof_1s, load_dof_03s, notes_1s, ratio, easy_rank_mult, cap, g_init=20.0, return_traj=True)
        easy_per_sec[:, si * 3 : (si + 1) * 3] = tr
        easy_summ[si * 3 : (si + 1) * 3] = sm
    _, _, _, _, easy_traj_sstar = _sim_easy_trajectory(
        load_dof_1s, load_dof_03s, notes_1s, ratio, easy_rank_mult, s_easy_dof, g_init=20.0, return_traj=True
    )

    rem = n - r
    easy_cols: list[np.ndarray] = [fn * ratio for fn in fut_notes_raw] + [
        np.full(T, ratio),
        np.full(T, math.log1p(ratio)),
        np.log1p(rem * ratio),
        np.exp(-rem * ratio / 30.0),
        np.full(T, ratio / max(1, n)),
    ]
    for j in range(easy_per_sec.shape[1]):
        easy_cols.append(easy_per_sec[:, j].astype(np.float64))
    for j in range(3):
        easy_cols.append(easy_traj_sstar[:, j].astype(np.float64))
    tail_weight = np.exp(-np.maximum(0.0, t_last - clock) / 18.0)
    easy_cols.append(easy_traj_sstar[:, 2].astype(np.float64) * tail_weight)
    easy_cols.append(load_dof_1s / (s_easy_dof + 1.0))
    easy_cols.append(np.full(T, math.log1p(max(0.0, s_easy_raw))))
    easy_cols.append(np.full(T, math.log1p(max(0.0, s_easy_dof))))
    easy_cols.append(np.full(T, math.log1p(max(0.0, s_easy_nv))))
    sec_easy = np.stack(easy_cols, axis=1).astype(np.float32)

    if not need_evt_glob:
        return sec_easy, None, None, (s_easy_raw, s_easy_dof, s_easy_nv)

    E = len(remaining)
    credit = ratio * remaining
    evt_easy = np.column_stack([
        np.exp(-credit / 40.0),
        np.log1p(credit / 10.0),
        np.full(E, ratio),
        np.full(E, math.log1p(ratio)),
        easy_traj_sstar[sec_i, 2].astype(np.float64),
        np.full(E, math.log1p(max(0.0, s_easy_dof))),
    ]).astype(np.float32)

    glob_easy = np.concatenate([
        easy_summ,
        np.array([
            ratio,
            math.log1p(ratio),
            math.log1p(1.0 / max(0.05, ratio)),
            math.log1p(max(0.0, s_easy_raw)),
            math.log1p(max(0.0, s_easy_dof)),
            math.log1p(max(0.0, s_easy_nv)),
            math.log1p(max(0.0, s_easy_dof_t20)),
            math.log1p(max(0.0, s_easy_dof_wall)),
            math.log1p(max(0.0, s_easy_raw_t20)),
            math.log1p(max(0.0, s_easy_raw_wall)),
            math.log1p(max(0.0, s_easy_raw) / (max(0.0, s_easy_dof) + 1.0)),
        ], dtype=np.float32),
    ]).astype(np.float32)
    return sec_easy, evt_easy, glob_easy, (s_easy_raw, s_easy_dof, s_easy_nv)


def extract_chart_v4(
    events: list[list[int]],
    h: dict,
    *,
    total_override: float | None = None,
    ratio_override: float | None = None,
    rank_override: int | None = None,
    offset: float = 0.0,
    extra_ratios: list[float] | None = None,
    skip_evt_glob: bool = False,
    patterns=None,
) -> dict:
    """Extract V4 dual-physics feature bundle:
       - sec_common [T, 142]: HARD-safe (TOTAL-invariant when TOTAL >= 240!)
       - sec_easy   [T,  34]: EASY-only TOTAL & EASY gauge channels
       - evt_x      [E,  85]: shared event-level stream (100% TOTAL-invariant)
       - glob_common[48]    : HARD-safe global vector (TOTAL-invariant when TOTAL >= 240!)
       - glob_easy  [32]    : EASY-only global vector
    """
    a = np.asarray(events, dtype=np.int64)
    n = len(a)
    t_us = a[:, 0]
    t = (t_us - t_us[0]) / 1e6
    k = a[:, 1]
    s = a[:, 3]
    sc = (k == 7)

    # Exact LR2 gauge parameters (fixing ratio upper clip 0.50 -> 2.50!)
    total_val = total_override if total_override is not None else (h["total"] if (h.get("total") or 0) > 0 else None)
    gp = parameters(n, total_val)
    if ratio_override is not None:
        ratio = float(np.clip(ratio_override, 0.05, 2.5))
    else:
        ratio = float(np.clip(gp["normal_pg"], 0.05, 2.5))
    hard_damage = float(gp["hard_damage"])  # IDENTICALLY 1.0 whenever total>=240 and notes>=1000!

    rank_in = rank_override if rank_override is not None else h.get("rank")
    rank_f, inv_gd, inv_gr, easy_rank_mult, hard_rank_mult = lr2_rank_physics(rank_in)

    # Per-lane intervals
    dt = np.full(n, 5.0, dtype=np.float64)
    prev = dt.copy()
    trip = dt.copy()
    repeat = np.zeros(n, dtype=np.float64)
    for lane in range(8):
        b = np.flatnonzero(k == lane)
        if len(b) > 1:
            dt[b[1:]] = np.diff(t[b])
            prev[b[1:]] = dt[b[:-1]]
            trip[b[1:]] = prev[b[:-1]]
            repeat[b[1:]] = (s[b[1:]] > 0) & (s[b[1:]] == s[b[:-1]])

    points, _, inv, counts = np.unique(t, return_index=True, return_inverse=True, return_counts=True)
    gap = np.diff(points, prepend=-1.0)[inv]
    gap_rc = np.diff(points, prepend=-5.0)[inv]
    ch = counts[inv].astype(np.float64)

    # 7-bit chord-mask Vibro / Gachi decomposition
    vm = _analyze_chord_masks(t_us, k)

    # ==================== STREAM 1: SECOND-WINDOW ====================
    clock = t[-1] + offset - np.arange(int(t[-1] + offset) + 1, dtype=np.float64)[::-1]
    T = len(clock)
    r = np.searchsorted(t, clock + 1e-7)
    l = np.searchsorted(t, clock - 1.0 + 1e-7)

    def agg(v: np.ndarray, left: np.ndarray = l, right: np.ndarray = r) -> np.ndarray:
        cs = np.cumsum(np.r_[0.0, v])
        return cs[right] - cs[left]

    hh = np.maximum(dt, prev)
    ht = np.maximum(hh, trip)
    pressure = np.clip((0.19 - dt) / 0.095, 0.0, 2.0)
    load_raw = 1.0 + 0.3 * pressure + 0.55 * np.maximum(0.0, (0.16 - hh) / 0.09) + 0.6 * sc
    load_nv = load_raw * (1.0 - vm["note_w_vib"])
    load_dof = load_raw * vm["note_dof_scale"]
    load_v67 = load_raw * vm["note_vibro67"]

    # Core 63 raw channels (identical to V3.1 [0:63])
    cols: list[np.ndarray] = []
    for num in (0.067, 0.083, 0.096, 0.108, 0.120, 0.14, 0.16, 0.19):
        cols.append(agg((dt < num).astype(np.float64)))
        cols.append(agg((hh < num).astype(np.float64)))
    for v in (0.09, 0.12, 0.15):
        cols.append(agg((ht < v).astype(np.float64)))
    for v in (0.035, 0.055, 0.076, 0.09, 0.112, 0.13):
        cols.append(agg((gap < v) / ch))
    for i in range(1, 6):
        cols.append(agg((ch >= i) / ch))
    load_raw_1s = agg(load_raw)
    load_nv_1s = agg(load_nv)
    load_dof_1s = agg(load_dof)
    load_v67_1s = agg(load_v67)
    for arr in (
        sc.astype(np.float64),
        (sc & (dt < 0.185)).astype(np.float64),
        sc * (ch - 1.0),
        repeat * (dt < 0.15),
        load_raw,
        (dt < 0.10) * ch,
        (hh < 0.13) * ch,
    ):
        cols.append(agg(arr))
    keys_1s = agg((~sc).astype(np.float64))
    cols.append(keys_1s)
    rhythm_diff = np.abs(gap - np.roll(gap, 1)).clip(0.0, 0.12)
    cols.append(agg(rhythm_diff))

    lanes_1s = np.array([agg(load_raw * (k == key)) for key in range(7)])
    cols.append(lanes_1s.max(0))
    cols.append(lanes_1s.min(0))
    cols.append(lanes_1s.std(0))
    cols.append(np.abs(lanes_1s[:3].sum(0) - lanes_1s[4:].sum(0)))

    notes_1s = (r - l).astype(np.float64)
    load_raw_03s = load_raw_12s = notes_3s = None
    for w in (0.3, 0.6, 1.6, 3.0, 6.0, 12.0, 24.0):
        lo = np.searchsorted(t, clock - w + 1e-7)
        lw = agg(load_raw, lo, r) / w
        nw = (r - lo) / w
        if w == 0.3:
            load_raw_03s = lw
            load_nv_03s = agg(load_nv, lo, r) / w
            load_dof_03s = agg(load_dof, lo, r) / w
        if w == 3.0:
            notes_3s = nw
        if w == 12.0:
            load_raw_12s = lw
        cols.append(lw)
        cols.append(nw)

    fut_notes_raw: list[np.ndarray] = []
    for w in (1.0, 4.0, 12.0):
        e_idx = np.searchsorted(t, clock + w + 1e-7)
        cols.append(agg(load_raw, r, e_idx) / w)
        cols.append((e_idx - r).astype(np.float64) / w)  # HARD-safe future note density (+0.10%/note)
        fut_notes_raw.append((e_idx - r).astype(np.float64))
    assert len(cols) == 63, f"expected 63 core cols, got {len(cols)}"

    # [63:68]: r/n, rank, inv_gd, inv_gr, log1p(dur)
    dur_log = math.log1p(max(1.0, float(t[-1])))
    cols.append(r / max(1, n))
    cols.append(np.full(T, rank_f))
    cols.append(np.full(T, inv_gd))
    cols.append(np.full(T, inv_gr))
    cols.append(np.full(T, dur_log))

    # [68:78]: slow gap/dt counts (10 dims, exact V3.1)
    for u in (0.16, 0.20, 0.26, 0.34, 0.50):
        cols.append(agg((gap_rc < u) / ch))
        cols.append(agg((dt < u).astype(np.float64)))

    # [78:80]: chord_frac, sqrt(notes_3s)
    cols.append(agg((ch > 1.0).astype(np.float64)) / np.maximum(1.0, notes_1s))
    cols.append(np.sqrt(np.maximum(0.0, notes_3s)))

    # [80:87]: ultra-fast & irregularity (7 dims)
    cols.append(agg((dt < 0.050).astype(np.float64)))
    cols.append(agg((hh < 0.055).astype(np.float64)))
    cols.append(agg((gap < 0.025) / ch))
    cols.append(np.maximum(0.0, load_raw_03s - load_raw_1s))
    cols.append(load_raw_1s / (load_raw_12s + 1.0))
    cols.append(agg(rhythm_diff) / np.maximum(1.0, notes_1s))
    cols.append(lanes_1s.max(0) / np.maximum(1.0, load_raw_1s))

    # [86:97]: 11-dim LN channels
    ln_sec, ln_active_note, ln_is_head = _ln_second_features(
        a, t, k, clock, float(h.get("ln_ratio", 0.0)), float(h.get("ln_coverage", 0.0))
    )
    for j in range(11):
        cols.append(ln_sec[:, j].astype(np.float64))

    # [97:113]: 16-dim ORTHOGONAL VIBRO / GACHI / ENTROPY channels!
    rt_s = vm["row_t_s"]
    rm = vm["row_m"]
    rc = vm["row_c"]
    rdt = vm["row_rdt"]
    r_r = np.searchsorted(rt_s, clock + 1e-7)
    r_l = np.searchsorted(rt_s, clock - 1.0 + 1e-7)

    uniq_masks_1s = np.zeros(T, dtype=np.float64)
    mask_chg_rate_1s = np.zeros(T, dtype=np.float64)
    vibro_hz_1s = np.zeros(T, dtype=np.float64)
    vibro_ch_mean_1s = np.zeros(T, dtype=np.float64)
    max_run_1s = np.zeros(T, dtype=np.float64)
    if len(rt_s) > 0:
        for ti in range(T):
            a0, a1 = int(r_l[ti]), int(r_r[ti])
            if a1 <= a0:
                continue
            ms = rm[a0:a1]
            uniq_masks_1s[ti] = float(len(set(ms.tolist())))
            if a1 - a0 > 1:
                mask_chg_rate_1s[ti] = float(np.mean(ms[1:] != ms[:-1]))
            wv = vm["row_w_vib"][a0:a1]
            max_run_1s[ti] = float(vm["row_max_run"][a0:a1].max())
            vmask = wv > 0.2
            if vmask.any():
                med_dt = float(np.median(rdt[a0:a1][vmask]))
                vibro_hz_1s[ti] = min(40.0, 1.0 / max(0.025, med_dt))
                vibro_ch_mean_1s[ti] = float(np.mean(rc[a0:a1][vmask]))

    def ragg(v: np.ndarray) -> np.ndarray:
        if len(v) == 0:
            return np.zeros(T, dtype=np.float64)
        cs = np.cumsum(np.r_[0.0, v])
        return cs[r_r] - cs[r_l]

    vib1_1s = agg(vm["note_w_vib1"])
    vib2_1s = agg(vm["note_w_vib2"])
    vib_frac_1s = agg(vm["note_w_vib"]) / np.maximum(1.0, notes_1s)
    ham_1s = ragg(vm["row_ham"])
    chg_jck_1s = ragg(vm["row_chg_jack"])
    jck_1s = ragg(vm["row_jack"])
    chg_jck_frac_1s = chg_jck_1s / np.maximum(1.0, jck_1s)
    f67_chg_1s = ragg(vm["row_f67_chg"])
    f67_same_1s = ragg(vm["row_f67_same"])

    cols.extend([
        load_nv_1s,         # 97
        load_dof_1s,        # 98
        load_v67_1s,        # 99
        vib1_1s,            # 100
        vib2_1s,            # 101
        vib_frac_1s,        # 102
        vibro_hz_1s,        # 103
        vibro_ch_mean_1s,   # 104
        uniq_masks_1s,      # 105
        mask_chg_rate_1s,   # 106
        ham_1s,             # 107
        chg_jck_1s,         # 108
        chg_jck_frac_1s,    # 109
        f67_chg_1s,         # 110
        f67_same_1s,        # 111
        max_run_1s,         # 112
    ])

    # [113:142]: LR2 HARD Gauge Physics (TOTAL-isolated whenever TOTAL >= 240!)
    s_hard_raw, s_hard_raw_safe = _solve_hard_critical(load_raw_1s, load_raw_03s, notes_1s, hard_damage, hard_rank_mult)
    s_hard_dof, s_hard_dof_safe = _solve_hard_critical(load_dof_1s, load_dof_03s, notes_1s, hard_damage, hard_rank_mult)
    s_hard_nv, _ = _solve_hard_critical(load_nv_1s, load_nv_03s, notes_1s, hard_damage, hard_rank_mult)

    hard_per_sec = np.empty((T, len(GAUGE_SKILLS_HARD) * 3), dtype=np.float32)
    hard_summ = np.empty(len(GAUGE_SKILLS_HARD) * 3, dtype=np.float32)
    for si, cap in enumerate(GAUGE_SKILLS_HARD):
        _, _, _, sm, tr = _sim_hard_trajectory(load_dof_1s, load_dof_03s, notes_1s, hard_damage, hard_rank_mult, cap, return_traj=True)
        hard_per_sec[:, si * 3 : (si + 1) * 3] = tr
        hard_summ[si * 3 : (si + 1) * 3] = sm
    _, _, _, _, hard_traj_sstar = _sim_hard_trajectory(
        load_dof_1s, load_dof_03s, notes_1s, hard_damage, hard_rank_mult, s_hard_dof, return_traj=True
    )

    for j in range(hard_per_sec.shape[1]):
        cols.append(hard_per_sec[:, j].astype(np.float64))
    for j in range(3):
        cols.append(hard_traj_sstar[:, j].astype(np.float64))
    cols.append(np.full(T, math.log1p(max(0.0, s_hard_raw))))
    cols.append(np.full(T, math.log1p(max(0.0, s_hard_dof))))
    cols.append(np.full(T, math.log1p(max(0.0, s_hard_nv))))
    cols.append(np.full(T, math.log(max(1.0, hard_damage))))
    cols.append(load_dof_1s / (s_hard_dof + 1.0))

    # [143:151]: V4.1 Soflan / #STOP / #MINE visual gimmick channels (100% TOTAL-invariant!)
    gim = h.get("gimmicks") or {}
    t0_us = int(t_us[0])
    bpm_tl = gim.get("bpm_tl") or []
    stops_l = gim.get("stops") or []
    mines_l = gim.get("mines") or []

    scroll_dev_1s = np.zeros(T, dtype=np.float64)
    scroll_fast_1s = np.zeros(T, dtype=np.float64)
    scroll_slow_1s = np.zeros(T, dtype=np.float64)
    bpm_jumps_1s = np.zeros(T, dtype=np.float64)
    stop_cnt_1s = np.zeros(T, dtype=np.float64)
    stop_dur_1s = np.zeros(T, dtype=np.float64)
    mines_1s = np.zeros(T, dtype=np.float64)
    mine_near_1s = np.zeros(T, dtype=np.float64)

    bpm_span_log = 0.0
    soflan_note_frac = 0.0
    n_bpm_jumps = 0
    n_stops = len(stops_l)
    n_mines = len(mines_l)
    n_mine_near = 0

    if len(bpm_tl) >= 2:
        bt_us = np.array([x[0] for x in bpm_tl], dtype=np.int64)
        bt_val = np.clip(np.array([float(x[1]) for x in bpm_tl], dtype=np.float64), 1.0, 1e6)
        b_idx = np.clip(np.searchsorted(bt_us, t_us, side="right") - 1, 0, len(bt_val) - 1)
        note_bpm = bt_val[b_idx]
        # Note-weighted modal BPM (median log BPM across actual notes = player's HI-SPEED anchor!)
        log_nb = np.log(note_bpm)
        med_log_b = float(np.median(log_nb))
        rel_log = np.clip(log_nb - med_log_b, -4.0, 4.0)
        abs_rel = np.abs(rel_log)
        soflan_note_frac = float(np.mean(abs_rel >= 0.22))
        bpm_span_log = float(min(6.0, np.percentile(log_nb, 98) - np.percentile(log_nb, 2)))

        denom_n = np.maximum(1.0, notes_1s)
        scroll_dev_1s = agg(abs_rel) / denom_n
        scroll_fast_1s = agg(np.maximum(0.0, rel_log)) / denom_n
        scroll_slow_1s = agg(np.maximum(0.0, -rel_log)) / denom_n

        # Significant BPM jumps >= 8%
        dlog = np.abs(np.diff(np.log(bt_val)))
        j_mask = dlog >= 0.08
        n_bpm_jumps = int(j_mask.sum())
        if n_bpm_jumps > 0:
            jt = (bt_us[1:][j_mask] - t0_us) / 1e6
            jr = np.searchsorted(jt, clock + 1e-7)
            jl = np.searchsorted(jt, clock - 1.0 + 1e-7)
            bpm_jumps_1s = (jr - jl).astype(np.float64)

    if stops_l:
        st_s = np.array([(x[0] - t0_us) / 1e6 for x in stops_l], dtype=np.float64)
        sd_s = np.array([min(10.0, float(x[1]) / 1000.0) for x in stops_l], dtype=np.float64)
        sr_i = np.searchsorted(st_s, clock + 1e-7)
        sl_i = np.searchsorted(st_s, clock - 1.0 + 1e-7)
        stop_cnt_1s = (sr_i - sl_i).astype(np.float64)
        cs_sd = np.cumsum(np.r_[0.0, sd_s])
        stop_dur_1s = cs_sd[sr_i] - cs_sd[sl_i]

    if mines_l:
        mt_s = np.array([(x[0] - t0_us) / 1e6 for x in mines_l], dtype=np.float64)
        mt_s.sort()
        mr_i = np.searchsorted(mt_s, clock + 1e-7)
        ml_i = np.searchsorted(mt_s, clock - 1.0 + 1e-7)
        mines_1s = (mr_i - ml_i).astype(np.float64)
        # Lethal mines within +/-150ms of any real note
        pos_n = np.searchsorted(t, mt_s)
        d_right = np.where(pos_n < n, np.abs(t[np.minimum(pos_n, n - 1)] - mt_s), 9.0)
        d_left = np.where(pos_n > 0, np.abs(mt_s - t[np.maximum(pos_n - 1, 0)]), 9.0)
        near_m = (np.minimum(d_left, d_right) <= 0.150).astype(np.float64)
        n_mine_near = int(near_m.sum())
        cs_nm = np.cumsum(np.r_[0.0, near_m])
        mine_near_1s = cs_nm[mr_i] - cs_nm[ml_i]

    cols.extend([
        scroll_dev_1s,   # 143
        scroll_fast_1s,  # 144
        scroll_slow_1s,  # 145
        bpm_jumps_1s,    # 146 (LOG1P)
        stop_cnt_1s,     # 147 (LOG1P)
        stop_dur_1s,     # 148 (LOG1P)
        mines_1s,        # 149 (LOG1P)
        mine_near_1s,    # 150 (LOG1P)
    ])

    sec_common = np.stack(cols, axis=1).astype(np.float32)
    assert sec_common.shape == (T, SEC_COMMON_DIM), sec_common.shape
    if patterns is not None:
        from .patterns_v42 import second_columns
        extra = second_columns(patterns, agg, keys_1s, r_l, r_r)
        sec_common = np.column_stack([sec_common, extra])

    # ==================== EASY-ONLY SECOND + EVT + GLOB (REUSING COMMON!) ====================
    if skip_evt_glob:
        sec_easy, _, _, (s_easy_raw, s_easy_dof, s_easy_nv) = _build_easy_outputs(
            ratio=ratio, n=n, t_last=float(t[-1]), clock=clock, r=r, fut_notes_raw=fut_notes_raw,
            load_raw_1s=load_raw_1s, load_raw_03s=load_raw_03s,
            load_dof_1s=load_dof_1s, load_dof_03s=load_dof_03s,
            load_nv_1s=load_nv_1s, load_nv_03s=load_nv_03s,
            notes_1s=notes_1s, easy_rank_mult=easy_rank_mult, need_evt_glob=False,
        )
        extras = {}
        if extra_ratios:
            for er in extra_ratios:
                se_e, _, _, _ = _build_easy_outputs(
                    ratio=float(np.clip(er, 0.05, 2.5)), n=n, t_last=float(t[-1]), clock=clock, r=r, fut_notes_raw=fut_notes_raw,
                    load_raw_1s=load_raw_1s, load_raw_03s=load_raw_03s,
                    load_dof_1s=load_dof_1s, load_dof_03s=load_dof_03s,
                    load_nv_1s=load_nv_1s, load_nv_03s=load_nv_03s,
                    notes_1s=notes_1s, easy_rank_mult=easy_rank_mult, need_evt_glob=False,
                )
                extras[er] = {"sec_easy": se_e}
        return {"sec_common": sec_common, "sec_easy": sec_easy, "extras": extras}

    # ==================== STREAM 2: 24-PRESS EVENT-WINDOW (SPLIT HARD-SAFE vs EASY-ONLY!) ====================
    def pressure_rc(x: np.ndarray) -> np.ndarray:
        return np.clip((0.175 - x) / 0.085, 0.0, 1.8)

    jack_rc = pressure_rc(dt)
    chain_rc = jack_rc * pressure_rc(prev)
    cost_rc = 1.0 + 0.42 * jack_rc + 0.48 * chain_rc + 0.55 * sc + 0.12 * (gap_rc < 0.06)

    end = np.arange(n - 1, -1, -24, dtype=np.int64)[::-1]
    start = np.maximum(0, end - 23)
    E = len(end)

    def agg_e(v: np.ndarray, lo: np.ndarray = start, hi: np.ndarray = end) -> np.ndarray:
        cs = np.cumsum(np.r_[0.0, v])
        return cs[hi + 1] - cs[lo]

    ecols: list[np.ndarray] = []
    # [0:20] multi-window rates & peak loads (identical to V3.1)
    for w in (24, 48, 120, 300):
        lo = np.maximum(0, end - w + 1)
        d = t[end] - t[lo] + 0.046
        ecols.append((end - lo + 1) / d)
        ecols.append(agg_e(cost_rc, lo) / d)
        ecols.append((end - lo + 1) / float(w))
    for ms in (0.35, 1.0, 3.0, 8.0):
        l_ms = np.searchsorted(t, t - ms + 1e-6)
        r_ms = np.searchsorted(t, t, side="right") - 1
        load_ms = agg_e(cost_rc, l_ms, r_ms) / ms
        dens_ms = (r_ms - l_ms + 1) / ms
        ecols.append(np.maximum.reduceat(load_ms, start))
        ecols.append(np.maximum.reduceat(dens_ms, start))

    # [20:41] 21-dim pattern rates (identical to V3.1)
    for arr in (
        sc.astype(np.float64),
        sc * (ch - 1.0),
        sc * jack_rc,
        jack_rc,
        chain_rc,
        repeat * jack_rc,
        1.0 / ch,
        (ch >= 4.0).astype(np.float64),
        (ch >= 6.0).astype(np.float64),
        ch,
        (gap_rc < 0.05).astype(np.float64),
        (gap_rc < 0.088).astype(np.float64),
        (gap_rc > 0.19).astype(np.float64),
        ((dt < 0.12) & (prev < 0.12)).astype(np.float64),
        ((dt < 0.15) & (prev < 0.15)).astype(np.float64),
        (dt < 0.08).astype(np.float64),
        (dt < 0.20).astype(np.float64),
        (dt < 0.105).astype(np.float64),
        (dt < 0.055).astype(np.float64),
        ((gap_rc < 0.07) & (ch <= 2.0)).astype(np.float64),
        ((gap_rc < 0.11) & (ch == 1.0)).astype(np.float64),
    ):
        ecols.append(agg_e(arr) / 24.0)

    # [41:52] per-lane loads + balance + max_chain (11 dims, identical to V3.1)
    lanes_e = np.array([agg_e((1.0 + 0.5 * jack_rc + 0.6 * chain_rc) * (k == i)) for i in range(7)])
    for j in range(7):
        ecols.append(lanes_e[j] / 24.0)
    ecols.append(np.abs(lanes_e[:3].sum(0) - lanes_e[4:].sum(0)) / 24.0)
    ecols.append(lanes_e.max(0) / 24.0)
    ecols.append(lanes_e.std(0) / 24.0)
    ecols.append(np.maximum.reduceat(chain_rc, start))

    # [52:59] HARD-safe global/context event channels (7 dims; NO ratio/credit!)
    remaining = n - end - 1
    ecols.append(end / float(n))                                            # 52
    ecols.append((remaining == 0).astype(np.float64))                       # 53
    ecols.append(np.full(E, rank_f))                                        # 54
    ecols.append(np.full(E, math.log1p(float(h.get("changes", 0)))))        # 55
    ecols.append(np.full(E, math.log(max(1, n))))                           # 56
    ecols.append(np.log1p(t[end]))                                          # 57
    ecols.append(agg_e(cost_rc, np.searchsorted(t, t[end] - 18.0)) / 18.0)  # 58 (LOG1P)

    # [59:74] slow gap/dt + span + hand_alt + LN + HARD s* deficit + ultra-fast + log1p(s*_hard_dof) (15 dims)
    for u in (0.16, 0.22, 0.30, 0.45):
        ecols.append(agg_e((gap_rc < u).astype(np.float64)) / 24.0)
    for u in (0.24, 0.34, 0.50):
        ecols.append(agg_e((dt < u).astype(np.float64)) / 24.0)
    ecols.append(np.log1p(np.maximum(0.0, t[end] - t[start])))
    hand = np.where(k <= 2, -1, np.where((k >= 4) & (k <= 6), 1, 0))
    hand_alt = np.zeros(n, dtype=np.float64)
    hand_alt[1:] = ((hand[1:] * hand[:-1]) < 0).astype(np.float64)
    ecols.append(agg_e(hand_alt) / 24.0)
    ecols.append(agg_e(ln_active_note.astype(np.float64)) / 24.0)
    ecols.append(agg_e(ln_is_head.astype(np.float64)) / 24.0)
    sec_i = np.clip(np.searchsorted(clock, t[end] - 1e-7), 0, T - 1)
    ecols.append(hard_traj_sstar[sec_i, 2].astype(np.float64))
    ecols.append(agg_e((dt < 0.042).astype(np.float64)) / 24.0)
    ecols.append(agg_e((gap_rc < 0.025).astype(np.float64)) / 24.0)
    ecols.append(np.full(E, math.log1p(max(0.0, s_hard_dof))))

    # [74:82] 8 new event-level Vibro / Gachi / Entropy / RANK channels!
    ecols.append(agg_e(vm["note_w_vib1"]) / 24.0)         # 74
    ecols.append(agg_e(vm["note_w_vib2"]) / 24.0)         # 75
    ecols.append(agg_e(load_nv) / 24.0)                   # 76 (LOG1P)
    ecols.append(agg_e(load_dof) / 24.0)                  # 77 (LOG1P)
    ecols.append(agg_e(vm["note_ham"]) / 24.0)            # 78 (LOG1P)
    ecols.append(agg_e(vm["note_chg_jack"]) / 24.0)       # 79
    ecols.append(agg_e(vm["note_full67_same"]) / 24.0)    # 80
    ecols.append(np.full(E, inv_gd))                      # 81

    evt_common = np.column_stack(ecols).astype(np.float32)
    assert evt_common.shape == (E, EVT_COMMON_DIM), evt_common.shape

    # Build EASY-only outputs for actual ratio + any extra_ratios in one pass (ZERO redundant HARD/common work!)
    sec_easy, evt_easy, glob_easy, (s_easy_raw, s_easy_dof, s_easy_nv) = _build_easy_outputs(
        ratio=ratio, n=n, t_last=float(t[-1]), clock=clock, r=r, fut_notes_raw=fut_notes_raw,
        load_raw_1s=load_raw_1s, load_raw_03s=load_raw_03s,
        load_dof_1s=load_dof_1s, load_dof_03s=load_dof_03s,
        load_nv_1s=load_nv_1s, load_nv_03s=load_nv_03s,
        notes_1s=notes_1s, easy_rank_mult=easy_rank_mult,
        remaining=remaining, sec_i=sec_i, need_evt_glob=True,
    )
    assert sec_easy.shape == (T, SEC_EASY_DIM), sec_easy.shape
    assert evt_easy.shape == (E, EVT_EASY_DIM), evt_easy.shape
    assert glob_easy.shape == (GLOB_EASY_DIM,), glob_easy.shape

    extras = {}
    if extra_ratios:
        for er in extra_ratios:
            se_e, ee_e, ge_e, _ = _build_easy_outputs(
                ratio=float(np.clip(er, 0.05, 2.5)), n=n, t_last=float(t[-1]), clock=clock, r=r, fut_notes_raw=fut_notes_raw,
                load_raw_1s=load_raw_1s, load_raw_03s=load_raw_03s,
                load_dof_1s=load_dof_1s, load_dof_03s=load_dof_03s,
                load_nv_1s=load_nv_1s, load_nv_03s=load_nv_03s,
                notes_1s=notes_1s, easy_rank_mult=easy_rank_mult,
                remaining=remaining, sec_i=sec_i, need_evt_glob=True,
            )
            extras[er] = {"sec_easy": se_e, "evt_easy": ee_e, "glob_easy": ge_e}

    # ==================== STREAM 3: GLOBAL CONTEXT (SPLIT HARD-SAFE vs EASY-ONLY!) ====================
    # Compute top-10% dense-second Vibro/Gachi summary
    top_k = max(3, T // 10)
    top_idx = np.argsort(load_raw_1s)[-top_k:]
    vib_note_frac_all = float(vm["note_w_vib"][k < 7].mean()) if (k < 7).any() else 0.0
    vib1_note_frac_all = float(vm["note_w_vib1"][k < 7].mean()) if (k < 7).any() else 0.0
    vib2_note_frac_all = float(vm["note_w_vib2"][k < 7].mean()) if (k < 7).any() else 0.0
    chg_jack_all = float(vm["row_chg_jack"].sum() / max(1.0, vm["row_jack"].sum()))
    max_run_all = float(vm["row_max_run"].max()) if len(vm["row_max_run"]) else 0.0

    glob_common = np.concatenate([
        hard_summ,  # 21 dims (7-cap HARD gauge summary)
        np.array([
            math.log1p(n),
            dur_log,
            rank_f,
            inv_gd,
            inv_gr,
            math.log(max(1.0, hard_damage)),
            float(h.get("ln_ratio", 0.0)),
            float(h.get("ln_coverage", 0.0)),
            float(h.get("scratch_ratio", 0.0)),
            math.log1p(max(0.0, s_hard_raw)),
            math.log1p(max(0.0, s_hard_dof)),
            math.log1p(max(0.0, s_hard_nv)),
            math.log1p(max(0.0, s_hard_dof_safe)),
            math.log1p(max(0.0, float(np.percentile(load_raw_1s, 95)))),
            math.log1p(max(0.0, float(np.percentile(load_dof_1s, 95)))),
            math.log1p(max(0.0, float(np.percentile(load_nv_1s, 90)))),
            math.log1p(max(0.0, float(load_v67_1s.max()))),
            vib_note_frac_all,
            vib1_note_frac_all,
            vib2_note_frac_all,
            chg_jack_all,
            math.log1p(max_run_all),
            math.log1p(float(np.mean(uniq_masks_1s[top_idx]))),
            float(np.mean(mask_chg_rate_1s[top_idx])),
            math.log1p(float(np.mean(ham_1s[top_idx]))),
            float(np.mean(vib_frac_1s[top_idx])),
            math.log1p(float(vibro_hz_1s.max())),
            # V4.1 7-dim Soflan / #STOP / #MINE global summary (100% TOTAL-invariant!)
            bpm_span_log,
            soflan_note_frac,
            math.log1p(n_bpm_jumps),
            math.log1p(n_stops),
            math.log1p(n_mines),
            math.log1p(n_mine_near),
            1.0 if (h.get("has_random") or gim.get("has_neg_bpm")) else 0.0,
        ], dtype=np.float32),
    ]).astype(np.float32)
    assert glob_common.shape == (GLOB_COMMON_DIM,), glob_common.shape
    if patterns is not None:
        from .patterns_v42 import event_columns, global_columns
        load_mj = (load_raw + 0.35 * patterns["note_mj_force"]) * patterns["note_dof_scale"]
        lo = np.searchsorted(t, clock - 0.3 + 1e-7)
        hard_mj, _ = _solve_hard_critical(agg(load_mj), agg(load_mj, lo, r) / 0.3,
                                         notes_1s, hard_damage, hard_rank_mult)
        glob_common = np.r_[glob_common, global_columns(patterns, extra, k, hard_mj)]
        evt_common = np.column_stack([evt_common, event_columns(patterns, agg_e)])

    return {
        "sec_common": sec_common,
        "sec_easy": sec_easy,
        "evt_common": evt_common,
        "evt_easy": evt_easy,
        "glob_common": glob_common,
        "glob_easy": glob_easy,
        "extras": extras,
        "diag": {
            "ratio": ratio,
            "hard_damage": hard_damage,
            "s_easy_raw": s_easy_raw,
            "s_easy_dof": s_easy_dof,
            "s_easy_nv": s_easy_nv,
            "s_hard_raw": s_hard_raw,
            "s_hard_dof": s_hard_dof,
            "s_hard_nv": s_hard_nv,
            "vib_frac": vm["vibro_share"],
            "chg_jack": chg_jack_all,
        },
    }
