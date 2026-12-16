"""Pure NumPy V4.1 / V4.2 Dual-Head (EASY + LR2 HARD) neural ensemble (zero PyTorch required!)."""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path

import numpy as np

ALPHAS = np.array([0.45, 0.20, 0.05], dtype=np.float32)
EMA_TAUS = (2.0, 6.0, 16.0)
EMA_KLEN = 48


def _build_ema_kernels():
    fwds, bwds = [], []
    idx = np.arange(EMA_KLEN, dtype=np.float32)[::-1]
    for tau in EMA_TAUS:
        alpha = 1.0 - math.exp(-1.0 / tau)
        kf = alpha * ((1.0 - alpha) ** idx)
        kf = (kf / kf.sum()).astype(np.float32)
        fwds.append(kf)
        bwds.append(kf[::-1].copy())
    return fwds, bwds


EMA_FWD, EMA_BWD = _build_ema_kernels()


def _silu(x: np.ndarray) -> np.ndarray:
    return x / (1.0 + np.exp(-np.clip(x, -60.0, 60.0)))


def _norm_z(x: np.ndarray, mu: np.ndarray, sd: np.ndarray) -> np.ndarray:
    z = (x - mu) / sd
    az = np.abs(z)
    excess = np.maximum(0.0, az - 4.5)
    damped = np.sign(z) * (4.5 + 2.5 * np.log1p(excess / 2.5))
    return np.where(az <= 4.5, z, damped).astype(np.float32)


def _softmax(x: np.ndarray, axis: int = -1) -> np.ndarray:
    m = np.max(x, axis=axis, keepdims=True)
    e = np.exp(x - m)
    return e / np.sum(e, axis=axis, keepdims=True)


def _concat_neighbors(h: np.ndarray, step: int) -> np.ndarray:
    T, C = h.shape
    left = np.zeros_like(h)
    right = np.zeros_like(h)
    if T > step:
        left[step:] = h[:-step]
        right[:-step] = h[step:]
    return np.concatenate([h, left, right], axis=-1)


def _readout_heads(z: np.ndarray, x_raw: np.ndarray, p: dict[str, np.ndarray], prefix: str) -> np.ndarray:
    y = (z @ p[f"{prefix}.readout.head.weight"].T + p[f"{prefix}.readout.head.bias"]).reshape(z.shape[0], 3, 2)
    d = y[:, :, 0] + x_raw @ p[f"{prefix}.readout.x_skip.weight"].T
    a = y[:, :, 1]
    logit = a + np.clip(d, -10.0, 16.0) * ALPHAS[None, :]
    w = _softmax(logit, axis=0)
    return 2.0 * np.sum(w * d, axis=0) + p[f"{prefix}.readout.bias"][0]


def _encode_free_conv(x: np.ndarray, p: dict[str, np.ndarray], prefix: str) -> np.ndarray:
    h = _silu(x @ p[f"{prefix}.in1.weight"].T + p[f"{prefix}.in1.bias"])
    h = _silu(h @ p[f"{prefix}.in2.weight"].T + p[f"{prefix}.in2.bias"])
    T, C = h.shape
    for b, dil in enumerate((1, 2, 4, 8)):
        dw_w = p[f"{prefix}.blocks.{b}.dw.weight"].reshape(C, 3)
        dw_b = p[f"{prefix}.blocks.{b}.dw.bias"]
        pw_w = p[f"{prefix}.blocks.{b}.pw.weight"].reshape(C, C)
        pw_b = p[f"{prefix}.blocks.{b}.pw.bias"]
        gamma = p[f"{prefix}.blocks.{b}.gamma"].reshape(1, C)

        acc = h * dw_w[:, 1][None, :] + dw_b[None, :]
        if T > dil:
            acc[dil:] += h[:-dil] * dw_w[:, 0][None, :]
            acc[:-dil] += h[dil:] * dw_w[:, 2][None, :]
        u = _silu(acc) @ pw_w.T + pw_b
        h = h + gamma * u

    z = _silu(_concat_neighbors(h, 1) @ p[f"{prefix}.local_mix.weight"].T + p[f"{prefix}.local_mix.bias"])
    return _readout_heads(z, x, p, prefix)


def _ema_block(h: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    T, C = h.shape
    g = C // 3
    fwd = np.empty_like(h)
    bwd = np.empty_like(h)
    ones = np.ones(T, dtype=np.float32)

    for grp in range(3):
        kf = EMA_FWD[grp]
        kb = EMA_BWD[grp]
        # Exact causal & anti-causal normalized conv matching PyTorch F.conv1d with padding
        # Note: np.correlate(pad_left(x, K-1), kf, mode='valid') == PyTorch F.conv1d(pad(x,(K-1,0)), kf)
        mf = np.maximum(1e-6, np.correlate(np.pad(ones, (EMA_KLEN - 1, 0)), kf, mode="valid"))[:, None]
        mb = np.maximum(1e-6, np.correlate(np.pad(ones, (0, EMA_KLEN - 1)), kb, mode="valid"))[:, None]

        # Vectorized Hankel/Toeplitz via sliding_window_view (zero Python channel loop!)
        c0, c1 = grp * g, (grp + 1) * g
        sub = h[:, c0:c1]  # [T, g]
        pad_f = np.pad(sub, ((EMA_KLEN - 1, 0), (0, 0)))
        win_f = np.lib.stride_tricks.sliding_window_view(pad_f, EMA_KLEN, axis=0)  # [T, g, K]
        fwd[:, c0:c1] = np.tensordot(win_f, kf, axes=([2], [0])) / mf

        pad_b = np.pad(sub, ((0, EMA_KLEN - 1), (0, 0)))
        win_b = np.lib.stride_tricks.sliding_window_view(pad_b, EMA_KLEN, axis=0)  # [T, g, K]
        bwd[:, c0:c1] = np.tensordot(win_b, kb, axes=([2], [0])) / mb
    return fwd, bwd


def _encode_free_biema(x: np.ndarray, p: dict[str, np.ndarray], prefix: str) -> np.ndarray:
    h = _silu(x @ p[f"{prefix}.in1.weight"].T + p[f"{prefix}.in1.bias"])
    h = _silu(h @ p[f"{prefix}.in2.weight"].T + p[f"{prefix}.in2.bias"])

    fwd, bwd = _ema_block(h)
    m1 = _silu(np.concatenate([h, fwd, bwd], axis=-1) @ p[f"{prefix}.merge1.weight"].T + p[f"{prefix}.merge1.bias"])
    h1 = h + p[f"{prefix}.gamma1"].reshape(1, -1) * m1

    fwd2, bwd2 = _ema_block(h1)
    m2 = _silu((0.5 * (fwd2 + bwd2)) @ p[f"{prefix}.merge2.weight"].T + p[f"{prefix}.merge2.bias"])
    h2 = h1 + p[f"{prefix}.gamma2"].reshape(1, -1) * m2

    z = _silu(_concat_neighbors(h2, 1) @ p[f"{prefix}.mix_nb.weight"].T + p[f"{prefix}.mix_nb.bias"])
    return _readout_heads(z, x, p, prefix)


def _encode_free_local_mlp(x: np.ndarray, p: dict[str, np.ndarray], prefix: str) -> np.ndarray:
    h = _silu(x @ p[f"{prefix}.in1.weight"].T + p[f"{prefix}.in1.bias"])
    h = _silu(h @ p[f"{prefix}.in2.weight"].T + p[f"{prefix}.in2.bias"])
    z1 = _silu(_concat_neighbors(h, 1) @ p[f"{prefix}.mix1.weight"].T + p[f"{prefix}.mix1.bias"])
    m2 = _silu(_concat_neighbors(z1, 2) @ p[f"{prefix}.mix2.weight"].T + p[f"{prefix}.mix2.bias"])
    z2 = h + p[f"{prefix}.gamma"].reshape(1, -1) * m2
    return _readout_heads(z2, x, p, prefix)


def _encode_stream(branch: str, x: np.ndarray, p: dict[str, np.ndarray], prefix: str) -> np.ndarray:
    if branch == "V4_FreeConv":
        return _encode_free_conv(x, p, prefix)
    if branch == "V4_FreeBiEMA":
        return _encode_free_biema(x, p, prefix)
    if branch == "V4_FreeLocalMLP":
        return _encode_free_local_mlp(x, p, prefix)
    raise ValueError(f"Unknown branch: {branch}")


def _fuse_dual(s_heads: np.ndarray, e_heads: np.ndarray, gx: np.ndarray, p: dict[str, np.ndarray]) -> float:
    all_h = np.concatenate([s_heads, e_heads], axis=0)
    ctx = np.concatenate([gx, np.clip(all_h - all_h.mean(), -4.0, 4.0)], axis=0)
    g = _silu(ctx @ p["gate_net.0.weight"].T + p["gate_net.0.bias"])
    g = _silu(g @ p["gate_net.3.weight"].T + p["gate_net.3.bias"])
    gw = _softmax(g @ p["gate_net.5.weight"].T + p["gate_net.5.bias"], axis=0)
    base = float(np.dot(all_h, gw))

    r = _silu(gx @ p["resid_net.0.weight"].T + p["resid_net.0.bias"])
    r = _silu(r @ p["resid_net.3.weight"].T + p["resid_net.3.bias"])
    r_out = float((r @ p["resid_net.5.weight"].T + p["resid_net.5.bias"])[0])
    gl_out = float(np.dot(gx, p["glob_lin.weight"].reshape(-1)))
    return base + r_out + gl_out


class V41NumpyEnsemble:
    """Loads V41W binary (30 models, per-row int8) and runs exact 4-phase EASY + HARD inference in NumPy."""

    def __init__(self, weights_path: str | Path):
        raw = Path(weights_path).read_bytes()
        if raw[:4] != b"V41W":
            raise ValueError(f"Invalid V41W magic: {raw[:4]!r}")
        header_len = struct.unpack("<I", raw[4:8])[0]
        manifest = json.loads(raw[8 : 8 + header_len].decode("utf-8"))
        payload = memoryview(raw)[8 + header_len :]

        self.version: str = manifest["version"]
        self.dims: dict[str, int] = manifest["dims"]
        self.easy: list[tuple[str, float, dict[str, np.ndarray]]] = []
        self.hard: list[tuple[str, float, dict[str, np.ndarray]]] = []

        for m_meta in manifest["models"]:
            params: dict[str, np.ndarray] = {}
            for t in m_meta["tensors"]:
                shape = tuple(t["s"])
                off = t["o"]
                numel = int(np.prod(shape))
                if t["q"] == 0:
                    arr = np.frombuffer(payload, dtype=np.float32, count=numel, offset=off).reshape(shape).copy()
                else:
                    out_dim = shape[0]
                    scales = np.frombuffer(payload, dtype=np.float32, count=out_dim, offset=off)
                    q = np.frombuffer(payload, dtype=np.int8, count=numel, offset=off + out_dim * 4).reshape(out_dim, -1)
                    arr = (q.astype(np.float32) * scales[:, None]).reshape(shape)
                params[t["n"]] = arr
            entry = (m_meta["branch"], float(m_meta["weight"]), params)
            if m_meta["task"] == "easy":
                self.easy.append(entry)
            else:
                self.hard.append(entry)

    def predict(
        self,
        sc_phases: list[np.ndarray],
        sf_phases: list[np.ndarray],
        ec: np.ndarray,
        ef: np.ndarray,
        gc: np.ndarray,
        gf: np.ndarray,
    ) -> tuple[float, float]:
        pred_hard = 0.0
        for branch, w, p in self.hard:
            en = _norm_z(ec, p["norm_e_mu"], p["norm_e_sd"])
            gn = _norm_z(gc, p["norm_g_mu"], p["norm_g_sd"])
            e_heads = _encode_stream(branch, en, p, "evt")
            p4 = 0.0
            for sc in sc_phases:
                sn = _norm_z(sc, p["norm_s_mu"], p["norm_s_sd"])
                s_heads = _encode_stream(branch, sn, p, "sec")
                p4 += _fuse_dual(s_heads, e_heads, gn, p)
            pred_hard += w * (p4 / len(sc_phases))

        pred_easy = 0.0
        for branch, w, p in self.easy:
            en = _norm_z(ef, p["norm_e_mu"], p["norm_e_sd"])
            gn = _norm_z(gf, p["norm_g_mu"], p["norm_g_sd"])
            e_heads = _encode_stream(branch, en, p, "evt")
            p4 = 0.0
            for sf in sf_phases:
                sn = _norm_z(sf, p["norm_s_mu"], p["norm_s_sd"])
                s_heads = _encode_stream(branch, sn, p, "sec")
                p4 += _fuse_dual(s_heads, e_heads, gn, p)
            pred_easy += w * (p4 / len(sf_phases))

        return float(pred_easy), float(pred_hard)
