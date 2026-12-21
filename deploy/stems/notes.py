"""Mélodie chantée → notes, au quart de ton (numpy seul).

  1. f0      YIN toutes les 10 ms sur la voix isolée ; Viterbi sur les candidats (pas de saut d'octave)
  2. la      accordage du morceau, mesuré sur la musique (et non supposé à 440 Hz)
  3. notes   Viterbi sur la grille de 24 quarts de ton : une note tient malgré le vibrato, change si la voix change
Hauteurs en cents, La4 = 6900, accordage du morceau retiré (même convention que detect-core.js).
"""
import numpy as np

SR = 16000
HOP = 160            # 10 ms
FPS = SR / HOP
FMIN, FMAX = 65.0, 1100.0
WIN = 800            # 50 ms : assez court pour suivre les ornements


def _frames(y, size):
    """Trames centrées : la trame i est centrée sur i * HOP."""
    y = np.pad(y, (size // 2, size))
    n = (len(y) - size) // HOP
    return np.lib.stride_tricks.sliding_window_view(y, size)[::HOP][:n]


def pitch(y, cand=6):
    """f0 (Hz, NaN = pas de chant) toutes les 10 ms."""
    tmin, tmax = int(SR / FMAX), int(np.ceil(SR / FMIN)) + 1
    size = WIN + tmax + 1
    nfft = 1 << int(np.ceil(np.log2(size + WIN)))
    fr = _frames(y.astype(np.float32), size)
    n = min(len(fr), int(np.ceil(len(y) / HOP)))
    F = np.full((n, cand), np.nan)
    D = np.full((n, cand), np.inf)
    rms = np.zeros(n)
    lags = np.arange(tmax + 1)
    for s in range(0, n, 1024):
        x = fr[s:min(n, s + 1024)].astype(np.float64)
        rms[s:s + len(x)] = np.sqrt((x ** 2).mean(1))
        # d(tau) = E(0) + E(tau) - 2 r(tau), par FFT
        r = np.fft.irfft(np.fft.rfft(x, nfft) * np.conj(np.fft.rfft(x[:, :WIN], nfft)), nfft)[:, :tmax + 1]
        c = np.concatenate([np.zeros((len(x), 1)), np.cumsum(x ** 2, 1)], 1)
        e = c[:, lags + WIN] - c[:, lags]
        d = np.maximum(e[:, :1] + e - 2 * r, 0)
        d[:, 0] = 0
        cm = np.ones_like(d)
        cm[:, 1:] = d[:, 1:] * lags[1:] / np.maximum(np.cumsum(d[:, 1:], 1), 1e-9)
        a, b, g = cm[:, tmin - 1:tmax - 1], cm[:, tmin:tmax], cm[:, tmin + 1:tmax + 1]
        dip = np.where((b <= a) & (b < g), b, np.inf)
        # candidats triés avec le même avantage aux périodes courtes : une note aiguë a plus de creux que de places
        idx = np.argsort(dip + .15 * np.arange(tmin, tmax) / tmax, 1)[:, :cand]
        rows = np.arange(len(x))[:, None]
        v = dip[rows, idx]
        ok = np.isfinite(v)
        # minimum affiné par une parabole : précision de quelques cents
        A, B, G = a[rows, idx], b[rows, idx], g[rows, idx]
        den = A + G - 2 * B
        sh = np.where(den > 1e-12, (A - G) / (2 * np.where(den > 1e-12, den, 1)), 0)
        tau = idx + tmin + np.clip(sh, -.5, .5)
        # creux réel entre deux échantillons : sans cela, une note aiguë semble moins périodique que son octave basse
        v = np.where(ok, np.maximum(v - np.where(den > 1e-12, (A - G) ** 2 / (8 * np.where(den > 1e-12, den, 1)), 0), 0), np.inf)
        F[s:s + len(x)] = np.where(ok, SR / tau, np.nan)
        # léger avantage aux périodes courtes : évite l'octave du dessous
        D[s:s + len(x)] = np.where(ok, v + .15 * tau / tmax, np.inf)
    return _track(F, D, rms)


def _track(F, D, rms):
    n, k = F.shape
    ref = np.percentile(rms, 95) if n else 0
    gate = max(ref * .035, 1e-4)      # sous -29 dB du chant fort : reste de séparation, pas du chant
    L = np.log2(np.where(np.isfinite(F), F, 1.0))
    cost = np.where(np.isfinite(D), D, 9.0)
    unv = np.where(rms < gate, -5.0, .30)
    C = np.zeros((n, k + 1))
    back = np.zeros((n, k + 1), np.int16)
    prev = np.zeros(k + 1)
    for i in range(n):
        if i:
            T = np.empty((k + 1, k + 1))
            T[:k, :k] = np.minimum(np.abs(L[i][None, :] - L[i - 1][:, None]) * 2.2, 1.6)
            T[k, :k] = .12
            T[:k, k] = .12
            T[k, k] = 0
            tot = prev[:, None] + T
            back[i] = tot.argmin(0)
            prev = tot.min(0)
        prev = prev + np.append(cost[i], unv[i])
        prev -= prev.min()
        C[i] = prev
    out = np.full(n, np.nan)
    if not n:
        return out, rms
    j = int(C[-1].argmin())
    for i in range(n - 1, -1, -1):
        if j < k and np.isfinite(F[i, j]):
            out[i] = F[i, j]
        j = int(back[i, j])
    return out, rms


def runs(mask):
    m = np.concatenate([[False], mask, [False]]).astype(np.int8)
    d = np.diff(m)
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def clean(c):
    """Enlève les éclats de moins de 40 ms et lisse sur 3 trames."""
    c = c.copy()
    for a, b in runs(np.isfinite(c)):
        if b - a < 4:
            c[a:b] = np.nan
        elif b - a >= 3:
            s = c[a:b].copy()
            c[a + 1:b - 1] = np.median(np.stack([s[:-2], s[1:-1], s[2:]]), 0)
    return c


def tuning(music, cents_voice):
    """Écart du morceau au La 440, en cents. Raies de la musique d'abord ; la voix si la musique est trop pauvre."""
    n, hop = 8192, 8192
    pos, w = [], []
    if len(music) > n * 4:
        win = np.hanning(n)
        for s in range(0, len(music) - n, hop):
            m = np.abs(np.fft.rfft(music[s:s + n] * win))
            lo, hi = int(110 * n / SR), int(1800 * n / SR)
            b = np.arange(lo, hi)
            pk = b[(m[b] > m[b - 1]) & (m[b] >= m[b + 1])]
            if not len(pk) or m[pk].max() < 1e-3:
                continue
            pk = pk[np.argsort(-m[pk])[:12]]
            la, lb, lc = np.log(m[pk - 1] + 1e-9), np.log(m[pk] + 1e-9), np.log(m[pk + 1] + 1e-9)
            f = (pk + .5 * (la - lc) / np.minimum(la - 2 * lb + lc, -1e-9)) * SR / n
            pos.append(1200 * np.log2(f / 440))
            w.append(np.sqrt(m[pk]))
    if len(pos) < 8:
        v = cents_voice[np.isfinite(cents_voice)]
        if len(v) < 100:
            return 0.0
        pos, w = [v], [np.ones(len(v))]
    p, w = np.concatenate(pos), np.concatenate(w)
    # la phase sur 50 cents ignore les quarts de ton ; celle sur 100 cents choisit entre les deux grilles possibles
    z = (w * np.exp(2j * np.pi * p / 50)).sum()
    t = float(np.angle(z) / (2 * np.pi) * 50)
    alt = t - 50 if t > 0 else t + 50
    near = lambda x: float((w * np.exp(-.5 * (((p - x + 50) % 100 - 50) / 12) ** 2)).sum())
    return alt if near(alt) > 3 * near(t) else t


def _segment(c, prior):
    """Suite de quarts de ton la plus vraisemblable pour un passage chanté sans coupure."""
    lo = int(np.floor(np.nanmin(c) / 50)) - 1
    hi = int(np.ceil(np.nanmax(c) / 50)) + 1
    grid = np.arange(lo, hi + 1)
    E = np.minimum(np.abs(c[:, None] - grid[None, :] * 50) / 40.0, 4.0) + prior[grid % 24][None, :]
    n, sw = len(c), 5.0
    back = np.zeros(E.shape, np.int32)
    prev = E[0].copy()
    for i in range(1, n):
        j = int(prev.argmin())
        m = prev[j] + sw
        stay = prev <= m
        back[i] = np.where(stay, np.arange(len(grid)), j)
        prev = np.where(stay, prev, m) + E[i]
    j = int(prev.argmin())
    out = np.zeros(n, int)
    for i in range(n - 1, -1, -1):
        out[i] = grid[j]
        j = back[i, j]
    return out


def notes(c, rms=None):
    """Notes [début, fin, quart de ton (cents), écart (cents)] ; c = hauteur en cents, NaN = silence."""
    c = c.copy()
    # une consonne très brève (≤ 50 ms) au milieu d'une note ne la coupe pas
    segs = runs(np.isfinite(c))
    for (a0, b0), (a1, b1) in zip(segs, segs[1:]):
        if a1 - b0 <= 5 and abs(np.median(c[max(a0, b0 - 5):b0]) - np.median(c[a1:min(b1, a1 + 5)])) < 60:
            c[b0:a1] = np.interp(np.arange(b0, a1), [b0 - 1, a1], [c[b0 - 1], c[a1]])
    prior = np.zeros(24)
    res = []
    for turn in range(2):
        res = []
        for a, b in runs(np.isfinite(c)):
            q = _segment(c[a:b], prior)
            cut = [0] + [i for i in range(1, b - a) if q[i] != q[i - 1]] + [b - a]
            part = []
            for s, e in zip(cut, cut[1:]):
                x = c[a + s:a + e]
                m = len(x) // 5            # le cœur de la note, sans l'attaque ni le glissé de sortie
                med = float(np.median(x[m:len(x) - m] if len(x) >= 10 else x))
                cost = np.abs(med - (np.round(med / 50) + np.array([-1, 0, 1])) * 50) / 40 + prior[(np.round(med / 50).astype(int) + np.array([-1, 0, 1])) % 24]
                k = int(np.round(med / 50)) + int(cost.argmin()) - 1
                part.append([a + s, a + e, k, med])
            # morceaux voisins de même nom : une seule note
            merged = []
            for p in part:
                if merged and merged[-1][2] == p[2]:
                    l = merged[-1]
                    wl, wp = l[1] - l[0], p[1] - p[0]
                    l[3] = (l[3] * wl + p[3] * wp) / (wl + wp)
                    l[1] = p[1]
                else:
                    merged.append(p)
            res += [p for p in merged if p[1] - p[0] >= 7]
        if turn == 0:
            # les notes vraiment tenues dans la chanson départagent les cas limites (deuxième passage)
            h = np.full(24, .02)
            for a, b, k, med in res:
                h[k % 24] += max(0, b - a - 8) / FPS
            h /= h.sum()
            prior = np.clip(-np.log(h / h.max()) * .12, 0, .5)
    return [[round(a / FPS, 2), round(b / FPS, 2), int(k * 50), int(round(med - k * 50))] for a, b, k, med in res]


def analyze(voice, music):
    f, rms = pitch(voice)
    raw = 1200 * np.log2(np.where(np.isfinite(f), f, np.nan) / 440.0) + 6900
    raw = clean(raw)
    t = tuning(music, raw - 6900)
    c = raw - t
    return {
        "fps": FPS, "tuning": round(t, 1), "a4": round(440 * 2 ** (t / 1200), 1),
        "f0": [None if not np.isfinite(v) else int(round(v)) for v in c],
        "notes": notes(c, rms),
    }
