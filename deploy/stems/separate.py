"""Séparation voix / musique sur processeur (onnxruntime), en stéréo 44,1 kHz.

  fast  Spleeter 2 pistes (Deezer, licence MIT)            ~ 0,8 × la durée, tout compris, sur l'Atom d'anashome
  fine  MDX-Net 9703 (Ultimate Vocal Remover, licence MIT)  ~ 7 × la durée (processeur chaud), voix 3 dB plus propre
Dans les deux cas voix + musique = la chanson d'origine, à l'échantillon près.
"""
import os

import numpy as np
import onnxruntime as ort

SR = 44100
MODELS = os.environ.get("MODELS_DIR", "/models")
THREADS = int(os.environ.get("THREADS", "3"))


def _session(name):
    so = ort.SessionOptions()
    so.intra_op_num_threads = THREADS
    so.enable_cpu_mem_arena = False      # rend la mémoire entre deux morceaux
    return ort.InferenceSession(os.path.join(MODELS, name), so, providers=["CPUExecutionProvider"])


def _stft(x, n, hop):
    """x [canaux, T] → [canaux, trames, n/2+1], fenêtre de Hann, trames centrées."""
    x = np.pad(x, ((0, 0), (n // 2, n // 2)), mode="reflect")
    w = np.hanning(n + 1)[:-1].astype(np.float32)
    fr = np.lib.stride_tricks.sliding_window_view(x, n, axis=1)[:, ::hop]
    return np.fft.rfft(fr * w, axis=2).astype(np.complex64)


def _istft(S, n, hop, length):
    w = np.hanning(n + 1)[:-1].astype(np.float32)
    fr = np.fft.irfft(S, n, axis=2).astype(np.float32) * w
    T = n + hop * (S.shape[1] - 1)
    y, norm = np.zeros((S.shape[0], T), np.float32), np.zeros(T, np.float32)
    for i in range(S.shape[1]):
        y[:, i * hop:i * hop + n] += fr[:, i]
        norm[i * hop:i * hop + n] += w * w
    y = (y / np.maximum(norm, 1e-6))[:, n // 2:n // 2 + length]
    return np.pad(y, ((0, 0), (0, length - y.shape[1])))


def _chunks(x, size, over, run, tick):
    """Découpe en blocs qui se recouvrent, fondu enchaîné entre les blocs."""
    T = x.shape[1]
    step = size - over
    out, norm = np.zeros_like(x), np.zeros(T, np.float32)
    ramp = np.minimum(1, np.minimum(np.arange(1, size + 1), np.arange(size, 0, -1)) / max(1, over)).astype(np.float32)
    starts = list(range(0, max(1, T - over), step))
    for k, s in enumerate(starts):
        b = x[:, s:s + size]
        m = b.shape[1]
        y = run(np.pad(b, ((0, 0), (0, size - m))))[:, :m]
        out[:, s:s + m] += y * ramp[:m]
        norm[s:s + m] += ramp[:m]
        tick((k + 1) / len(starts))
    return out / np.maximum(norm, 1e-6)


def spleeter(mix, tick):
    n, hop, F, TT = 4096, 1024, 1024, 512
    voc, acc = _session("spleeter-vocals.onnx"), _session("spleeter-accompaniment.onnx")
    size = hop * (TT - 1)

    def run(b):
        S = _stft(b, n, hop)[:, :TT]                                   # [2, 512, 2049]
        m = np.abs(S[:, :, :F])[:, None].astype(np.float32)            # [2, 1, 512, 1024]
        v = voc.run(None, {voc.get_inputs()[0].name: m})[0].reshape(2, TT, F)
        a = acc.run(None, {acc.get_inputs()[0].name: m})[0].reshape(2, TT, F)
        k = (v ** 2 + 5e-11) / (v ** 2 + a ** 2 + 1e-10)
        full = np.zeros(S.shape, np.float32)                           # au-dessus de 11 kHz : masque moyen du haut du spectre
        full[:, :, :F] = k
        full[:, :, F:] = k[:, :, -F // 4:].mean(2, keepdims=True)
        return _istft(S * full, n, hop, b.shape[1])

    return _chunks(mix, size, SR, run, tick)


# n = 6144 : les métadonnées du modèle annoncent 4096, mais le SDR mesuré est de 12,2 dB contre 8,9
def mdx(mix, tick, n=int(os.environ.get("MDX_NFFT", "6144"))):
    hop, F, TT = 1024, 2048, 256
    s = _session("mdx-vocals.onnx")
    name = s.get_inputs()[0].name
    size = hop * (TT - 1)

    def run(b):
        S = _stft(b, n, hop)[:, :TT, :F]                               # [2, 256, 2048]
        x = np.stack([S[0].real, S[0].imag, S[1].real, S[1].imag]).transpose(0, 2, 1)[None]
        x[:, :, :3] = 0
        y = s.run(None, {name: x.astype(np.float32)})[0][0].transpose(0, 2, 1)
        V = np.zeros((2, TT, n // 2 + 1), np.complex64)
        V[0, :, :F], V[1, :, :F] = y[0] + 1j * y[1], y[2] + 1j * y[3]
        return _istft(V, n, hop, b.shape[1])

    return _chunks(mix, size, SR // 2, run, tick)


def separate(mix, quality, tick):
    """mix [2, T] float32 → (voix, musique)."""
    voice = (mdx if quality == "fine" else spleeter)(mix, tick)
    return voice, mix - voice
