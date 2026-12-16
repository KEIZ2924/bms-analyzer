"""V4.2 expF additions. Keep the original 21 ms training-time clustering."""
import numpy as np

POP_LUT = np.array([i.bit_count() for i in range(128)], dtype=np.int32)

SEC_LOG = np.isin(np.arange(19), [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 18])
EVT_LOG = np.isin(np.arange(10), [2, 3])


def _calc_run_lens(flag: np.ndarray) -> np.ndarray:
    R = len(flag)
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


def _analyze_v42_patterns(t_us: np.ndarray, k: np.ndarray) -> dict:
    """Compute orthogonal V4.2 Region B (Hand-Decoupled Vibro/Gachi) & Region C (Minijack/Delay)."""
    n = len(t_us)
    k_idx = np.flatnonzero(k < 7)
    n_k = len(k_idx)

    def _empty():
        z_n = np.zeros(n, dtype=np.float64)
        z_r = np.zeros(0, dtype=np.float64)
        return {
            "row_t_s": z_r, "row_m": np.zeros(0, dtype=np.int32), "row_c": np.zeros(0, dtype=np.int32),
            "row_ham": z_r, "row_ex_ov": z_r, "row_hand_sw": z_r, "row_gachi4_chg": z_r,
            "row_f67_chg": z_r, "row_f67_same": z_r, "row_spread_ms": z_r,
            "note_w_dof": z_n, "note_w_vib_fast": z_n, "note_pk_vib": z_n,
            "note_w_110_140": z_n, "note_w_140_170": z_n, "note_w_170p": z_n,
            "note_vib_1k": z_n, "note_vib_mk": z_n, "note_vib_hz": z_n, "note_max_run": z_n,
            "note_dof_scale": np.ones(n, dtype=np.float64), "note_vibro67": z_n,
            "note_ham": z_n, "note_ex_ov": z_n, "note_hand_sw": z_n, "note_full67_same": z_n,
            "note_mj2": z_n, "note_mj3": z_n, "note_mj4": z_n, "note_mj23_90": z_n,
            "note_mj_force": z_n, "note_mj_inter": z_n,
            "note_micro_stag": z_n, "note_delay_stag": z_n, "note_delay_burst": z_n,
            "ex_ov_all": 0.0, "hand_sw_all": 0.0,
        }

    if n_k < 2:
        return _empty()

    kt = t_us[k_idx]
    kl = k[k_idx]

    # 1) 21ms non-repeating-lane chord clustering + exact intra-row spread
    row_t = []
    row_m = []
    row_c = []
    row_spread_us = []
    note_to_row = np.empty(n_k, dtype=np.int32)
    ct = int(kt[0])
    ct_max = ct
    cm = 1 << int(kl[0])
    cc = 1
    r_id = 0
    note_to_row[0] = 0
    for i in range(1, n_k):
        ti = int(kt[i])
        li = int(kl[i])
        bit = 1 << li
        if (ti - ct <= 21_000) and ((cm & bit) == 0):
            cm |= bit
            cc += 1
            if ti > ct_max:
                ct_max = ti
            note_to_row[i] = r_id
        else:
            row_t.append(ct)
            row_m.append(cm)
            row_c.append(cc)
            row_spread_us.append(ct_max - ct)
            r_id += 1
            ct = ti
            ct_max = ti
            cm = bit
            cc = 1
            note_to_row[i] = r_id
    row_t.append(ct)
    row_m.append(cm)
    row_c.append(cc)
    row_spread_us.append(ct_max - ct)

    R = len(row_t)
    rt = np.array(row_t, dtype=np.int64)
    rm = np.array(row_m, dtype=np.int32)
    rc = np.array(row_c, dtype=np.int32)
    rt_s = (rt - t_us[0]) / 1e6
    rdt = np.diff(rt, prepend=rt[0] - 1_000_000) / 1e6
    rspread_ms = np.array(row_spread_us, dtype=np.float64) / 1000.0

    # 2) Region B: Hand-Decoupled Fixed-Mask Vibro (LH3, RH3, LH4, RH4)
    nw_dof = np.zeros(n_k, dtype=np.float64)
    nw_fast = np.zeros(n_k, dtype=np.float64)
    nw_110_140 = np.zeros(n_k, dtype=np.float64)
    nw_140_170 = np.zeros(n_k, dtype=np.float64)
    nw_170p = np.zeros(n_k, dtype=np.float64)
    nv_hz = np.zeros(n_k, dtype=np.float64)
    nv_ch = np.zeros(n_k, dtype=np.float64)
    nv_run = np.ones(n_k, dtype=np.float64)
    ndof_scale = np.ones(n_k, dtype=np.float64)

    row_hand_sw = np.zeros(R, dtype=np.float64)
    row_hand_sw_cnt = np.zeros(R, dtype=np.float64)
    hand_sw_sum = 0.0
    hand_sw_cnt = 0

    row_note_starts = np.searchsorted(note_to_row, np.arange(R))
    row_note_ends = np.searchsorted(note_to_row, np.arange(R), side="right")

    for hmask, is_primary in ((0b0000111, True), (0b1110000, True), (0b0001111, False), (0b1111000, False)):
        sub_m_all = rm & hmask
        active_rows = np.flatnonzero(sub_m_all > 0)
        Rh = len(active_rows)
        if Rh < 2:
            continue
        ht = rt[active_rows]
        hm = sub_m_all[active_rows]
        hc = POP_LUT[hm]
        hdt = np.diff(ht, prepend=ht[0] - 1_000_000) / 1e6

        if is_primary and Rh > 1:
            fast_h = hdt[1:] <= 0.165
            if fast_h.any():
                f_idx = np.flatnonzero(fast_h) + 1
                h_chg = (hm[f_idx] != hm[f_idx - 1]).astype(np.float64)
                hand_sw_sum += float(h_chg.sum())
                hand_sw_cnt += len(f_idx)
                orig_r = active_rows[f_idx]
                row_hand_sw[orig_r] += h_chg
                row_hand_sw_cnt[orig_r] += 1.0

        if Rh < 5:
            continue

        h_steady = np.ones(Rh, dtype=bool)
        h_steady[2:] = np.abs(hdt[2:] - hdt[1:-1]) <= np.maximum(0.015, 0.22 * hdt[2:])
        h_same = np.zeros(Rh, dtype=bool)
        h_same[1:] = (hm[1:] == hm[:-1]) & (hdt[1:] <= 0.175) & h_steady[1:]
        h_run = _calc_run_lens(h_same)

        hdt_eff = hdt.copy()
        if Rh > 1:
            idx_rs = np.flatnonzero((h_run >= 4) & (~h_same))
            idx_rs = idx_rs[idx_rs + 1 < Rh]
            hdt_eff[idx_rs] = hdt[idx_rs + 1]

        w_run = np.clip((h_run.astype(np.float64) - 4.0) / 5.0, 0.0, 1.0)
        g_dof = np.clip((0.175 - hdt_eff) / 0.030, 0.0, 1.0)
        w_dof_h = w_run * g_dof
        g_fast = np.clip((0.118 - hdt_eff) / 0.028, 0.0, 1.0)
        w_fast_h = w_run * g_fast

        bpm16 = 15.0 / np.maximum(0.015, hdt_eff)
        b_110_140 = w_run * ((bpm16 >= 110.0) & (bpm16 < 140.0))
        b_140_170 = w_run * ((bpm16 >= 140.0) & (bpm16 < 170.0))
        b_170p = w_run * (bpm16 >= 170.0)
        hz_h = np.minimum(40.0, 1.0 / np.maximum(0.025, hdt_eff))

        hit_idx = np.flatnonzero(w_dof_h > 0.0)
        for hi in hit_idx:
            r_orig = int(active_rows[hi])
            ch_h = float(hc[hi])
            wd = float(w_dof_h[hi])
            wf = float(w_fast_h[hi])
            hr_v = float(h_run[hi])
            eff_dof_h = 1.15 + 0.15 * max(0.0, ch_h - 3.0)
            scale_h = (1.0 - wd) + wd * min(1.0, eff_dof_h / max(1.0, ch_h))
            for ni in range(int(row_note_starts[r_orig]), int(row_note_ends[r_orig])):
                if (hmask >> int(kl[ni])) & 1:
                    if wd > nw_dof[ni]:
                        nw_dof[ni] = wd
                    if scale_h < ndof_scale[ni]:
                        ndof_scale[ni] = scale_h
                    if hr_v > nv_run[ni]:
                        nv_run[ni] = hr_v
                    if wf > nw_fast[ni]:
                        nw_fast[ni] = wf
                        nv_hz[ni] = float(hz_h[hi])
                        nv_ch[ni] = ch_h
                    if b_110_140[hi] > nw_110_140[ni]:
                        nw_110_140[ni] = float(b_110_140[hi])
                    if b_140_170[hi] > nw_140_170[ni]:
                        nw_140_170[ni] = float(b_140_170[hi])
                    if b_170p[hi] > nw_170p[ni]:
                        nw_170p[ni] = float(b_170p[hi])

    row_hand_sw = np.where(row_hand_sw_cnt > 0, row_hand_sw / np.maximum(1.0, row_hand_sw_cnt), 0.0)

    # Per-lane steady fast laser vibro (<=111ms, same row mask or <=2K)
    npk_vib = np.zeros(n_k, dtype=np.float64)
    for lane in range(7):
        lpos = np.flatnonzero(kl == lane)
        L = len(lpos)
        if L < 5:
            continue
        lt_s = (kt[lpos] - t_us[0]) / 1e6
        l_dt = np.diff(lt_s, prepend=lt_s[0] - 1.0)
        l_rm = rm[note_to_row[lpos]]
        l_rc = rc[note_to_row[lpos]]
        l_steady = np.ones(L, dtype=bool)
        l_steady[2:] = np.abs(l_dt[2:] - l_dt[1:-1]) <= np.maximum(0.014, 0.20 * l_dt[2:])
        l_ok = np.zeros(L, dtype=bool)
        l_ok[1:] = (l_dt[1:] <= 0.111) & l_steady[1:] & ((l_rm[1:] == l_rm[:-1]) | ((l_rc[1:] <= 2) & (l_rc[:-1] <= 2)))
        l_run = _calc_run_lens(l_ok)
        w_pk = np.clip((l_run.astype(np.float64) - 4.0) / 5.0, 0.0, 1.0)
        npk_vib[lpos] = np.maximum(npk_vib[lpos], w_pk)

    # Row-level Gachi discriminators (Hypergeometric Excess Overlap + 4-7K changing chords)
    row_ham = np.zeros(R, dtype=np.float64)
    row_ex_ov = np.zeros(R, dtype=np.float64)
    row_gachi4_chg = np.zeros(R, dtype=np.float64)
    row_f67_chg = np.zeros(R, dtype=np.float64)
    row_f67_same = np.zeros(R, dtype=np.float64)
    ex_ov_all = 0.0
    if R > 1:
        m0 = rm[:-1] & 127
        m1 = rm[1:] & 127
        ov = POP_LUT[m0 & m1]
        ham = POP_LUT[m0 ^ m1]
        row_ham[1:] = ham.astype(np.float64)
        c0 = rc[:-1].astype(np.float64)
        c1 = rc[1:].astype(np.float64)
        fast_r = rdt[1:] <= 0.165
        multi_r = fast_r & (c0 >= 2) & (c1 >= 2)
        if multi_r.any():
            e_rand = (c0[multi_r] * c1[multi_r]) / 7.0
            denom = np.maximum(0.25, np.minimum(c0[multi_r], c1[multi_r]) - e_rand)
            ex_vals = np.clip((ov[multi_r] - e_rand) / denom, -2.5, 1.0)
            row_ex_ov[1:][multi_r] = ex_vals
            ex_ov_all = float(np.mean(ex_vals))
        row_gachi4_chg[1:] = (fast_r & (rc[1:] >= 4) & (ham >= 1)).astype(np.float64)
        row_f67_chg[1:] = (fast_r & (rc[1:] >= 6) & (ham >= 1)).astype(np.float64)
        row_f67_same[1:] = (fast_r & (rc[1:] >= 6) & (rm[1:] == rm[:-1])).astype(np.float64)

    # 3) Region C: Per-Lane Exact Minijack (2/3/4) + Nonlinear Force + Interleaved + Stagger/Delay
    t_s = (t_us - t_us[0]) / 1e6
    nmj2 = np.zeros(n_k, dtype=np.float64)
    nmj3 = np.zeros(n_k, dtype=np.float64)
    nmj4 = np.zeros(n_k, dtype=np.float64)
    nmj23_90 = np.zeros(n_k, dtype=np.float64)
    nmj_force = np.zeros(n_k, dtype=np.float64)
    nmj_inter = np.zeros(n_k, dtype=np.float64)

    for lane in range(7):
        lpos = np.flatnonzero(kl == lane)
        if len(lpos) < 2:
            continue
        lt = t_s[k_idx[lpos]]
        lr = note_to_row[lpos]
        dts = np.diff(lt)
        rjumps = np.diff(lr)
        jflag = np.zeros(len(lpos), dtype=bool)
        jflag[1:] = dts < 0.135
        l_run = _calc_run_lens(jflag)
        for j in range(1, len(lpos)):
            d = float(dts[j - 1])
            if d < 0.135:
                p_cur = int(lpos[j])
                p_prv = int(lpos[j - 1])
                rl = int(l_run[j])
                if rl == 2:
                    nmj2[p_cur] = 1.0
                    nmj2[p_prv] = 1.0
                elif rl == 3:
                    nmj3[p_cur] = 1.0
                    nmj3[p_prv] = 1.0
                elif rl == 4:
                    nmj4[p_cur] = 1.0
                    nmj4[p_prv] = 1.0
                if rl <= 4:
                    if d < 0.090:
                        nmj23_90[p_cur] = 1.0
                    f_nl = max(0.0, min(5.0, (0.105 / max(0.040, d)) ** 2 - 0.52))
                    nmj_force[p_cur] = f_nl
                    if rjumps[j - 1] >= 2:
                        nmj_inter[p_cur] = f_nl

    g_us = np.diff(kt, prepend=kt[0] - 1_000_000)
    nmicro_stag = ((g_us > 0) & (g_us <= 21_000)).astype(np.float64)
    ndelay_stag = ((g_us > 21_000) & (g_us <= 55_000)).astype(np.float64)
    g_s_pos = np.where((g_us > 0) & (g_us <= 55_000), g_us / 1e6, 1.0)
    ndelay_burst = np.where((g_us > 0) & (g_us <= 55_000), 0.030 / np.maximum(0.015, g_s_pos), 0.0)

    # Map key-note arrays back to full note array length n
    def _lift(arr_k: np.ndarray, default: float = 0.0) -> np.ndarray:
        out = np.full(n, default, dtype=np.float64)
        out[k_idx] = arr_k
        return out

    nw_vib_comb = np.maximum(nw_fast, npk_vib)
    return {
        "row_t_s": rt_s, "row_m": rm, "row_c": rc,
        "row_ham": row_ham, "row_ex_ov": row_ex_ov, "row_hand_sw": row_hand_sw,
        "row_gachi4_chg": row_gachi4_chg, "row_f67_chg": row_f67_chg,
        "row_f67_same": row_f67_same, "row_spread_ms": rspread_ms,
        "note_w_dof": _lift(nw_dof),
        "note_w_vib_fast": _lift(nw_vib_comb),
        "note_pk_vib": _lift(npk_vib),
        "note_w_110_140": _lift(nw_110_140),
        "note_w_140_170": _lift(nw_140_170),
        "note_w_170p": _lift(nw_170p),
        "note_vib_1k": _lift(nw_vib_comb * (nv_ch <= 1.0)),
        "note_vib_mk": _lift(nw_vib_comb * (nv_ch >= 2.0)),
        "note_vib_hz": _lift(nv_hz),
        "note_max_run": _lift(nv_run, 1.0),
        "note_dof_scale": _lift(ndof_scale, 1.0),
        "note_vibro67": _lift(nw_vib_comb * (rc[note_to_row] >= 6)),
        "note_ham": _lift(row_ham[note_to_row] / np.maximum(1.0, rc[note_to_row])),
        "note_ex_ov": _lift(row_ex_ov[note_to_row]),
        "note_hand_sw": _lift(row_hand_sw[note_to_row]),
        "note_full67_same": _lift(row_f67_same[note_to_row]),
        "note_mj2": _lift(nmj2),
        "note_mj3": _lift(nmj3),
        "note_mj4": _lift(nmj4),
        "note_mj23_90": _lift(nmj23_90),
        "note_mj_force": _lift(nmj_force),
        "note_mj_inter": _lift(nmj_inter),
        "note_micro_stag": _lift(nmicro_stag),
        "note_delay_stag": _lift(ndelay_stag),
        "note_delay_burst": _lift(ndelay_burst),
        "ex_ov_all": ex_ov_all,
        "hand_sw_all": float(hand_sw_sum / max(1, hand_sw_cnt)),
    }


def second_columns(p, agg, keys, left, right):
    def rows(name, mean=True):
        cs = np.cumsum(np.r_[0.0, p["row_" + name]])
        out = cs[right] - cs[left]
        return out / np.maximum(1, right - left) if mean else out

    def notes(name):
        return agg(p["note_" + name])

    return np.column_stack([
        notes("mj2"), notes("mj3"), notes("mj4"), notes("mj23_90"),
        notes("mj_force"), notes("mj_inter"), notes("micro_stag"), rows("spread_ms"),
        notes("delay_stag"), notes("delay_burst"), notes("w_vib_fast"), notes("pk_vib"),
        *(notes(x) / np.maximum(1, keys) for x in ("w_140_170", "w_170p", "vib_1k", "vib_mk")),
        rows("ex_ov"), rows("hand_sw"), rows("gachi4_chg", False),
    ]).astype(np.float32)


def event_columns(p, agg_e):
    return np.column_stack([agg_e(x) / 24.0 for x in (
        p["note_mj2"], p["note_mj3"] + p["note_mj4"], p["note_mj_force"],
        p["note_mj_inter"], p["note_micro_stag"], p["note_delay_stag"],
        p["note_w_vib_fast"], p["note_pk_vib"], p["note_ex_ov"], p["note_hand_sw"],
    )]).astype(np.float32)


def global_columns(p, sec, k, hard_mj):
    def mean(name):
        return p["note_" + name].sum() / max(1, np.count_nonzero(k < 7))

    def peak(j):
        return np.percentile(sec[:, j].astype(np.float64), 95)

    return np.array([
        np.log1p(max(0., hard_mj)), mean("mj2"), mean("mj3") + mean("mj4"), mean("mj23_90"),
        np.log1p(peak(4)), np.log1p(peak(5)), mean("micro_stag"), peak(7) / 21,
        mean("delay_stag"), np.log1p(peak(9)), mean("w_vib_fast"), mean("pk_vib"),
        mean("w_140_170"), mean("w_170p"), mean("vib_1k"), mean("vib_mk"),
        p["ex_ov_all"], p["hand_sw_all"], np.log1p(peak(18)),
    ], dtype=np.float32)
