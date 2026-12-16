/* Song Detect – moteur d'analyse audio (navigateur, Web Worker ou Node).
   Entrée : signal mono Float32Array. Sortie : accordage, tempo et temps, accords (temps par temps),
   tonalité occidentale, maqam (19 modèles au quart de ton), qarar, note de basse.
   Port JavaScript du « Song Lab » de Nabra (song_lab.py) + détection d'accords type Chordify. */
(function (root) {
  "use strict";
  const SR = 11025;

  // ---------- Outils ----------
  const mod = (x, m) => ((x % m) + m) % m;
  const circ = (a, b) => { const d = Math.abs(a - b) % 1200; return Math.min(d, 1200 - d); };
  function median(arr) { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function quantile(arr, q) { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]; }

  // Rééchantillonnage vers 11 025 Hz (filtre passe-bas sinc fenêtré + interpolation linéaire)
  function resample(x, srIn, srOut) {
    srOut = srOut || SR;
    if (srIn === srOut) return Float32Array.from(x);
    const ratio = srIn / srOut, outLen = Math.floor(x.length / ratio), y = new Float32Array(outLen);
    if (ratio <= 1) { for (let i = 0; i < outLen; i++) { const p = i * ratio, j = p | 0, f = p - j; y[i] = x[j] * (1 - f) + (x[j + 1] || 0) * f; } return y; }
    const fc = 0.45 / ratio, half = Math.ceil(8 * ratio), taps = new Float64Array(2 * half + 1);
    let sum = 0;
    for (let k = -half; k <= half; k++) {
      const s = k === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * k) / (Math.PI * k);
      const w = 0.5 + 0.5 * Math.cos(Math.PI * k / (half + 1));
      taps[k + half] = s * w; sum += s * w;
    }
    for (let k = 0; k < taps.length; k++) taps[k] /= sum;
    const n = x.length;
    for (let i = 0; i < outLen; i++) {
      const c = Math.round(i * ratio);
      let acc = 0;
      const a = Math.max(0, c - half), b = Math.min(n - 1, c + half);
      for (let j = a; j <= b; j++) acc += x[j] * taps[j - c + half];
      y[i] = acc;
    }
    return y;
  }

  // FFT radix-2 en place, tables pré-calculées par taille
  const FFT_CACHE = {};
  function fftTables(n) {
    if (FFT_CACHE[n]) return FFT_CACHE[n];
    const rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(-2 * Math.PI * i / n); sin[i] = Math.sin(-2 * Math.PI * i / n); }
    const win = new Float64Array(n);
    for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
    return (FFT_CACHE[n] = { rev, cos, sin, win, re: new Float64Array(n), im: new Float64Array(n) });
  }
  // Spectre d'amplitude d'une trame (fenêtre de Hann) -> mag (longueur n/2+1)
  function magSpectrum(x, start, n, out) {
    const T = fftTables(n), re = T.re, im = T.im;
    for (let i = 0; i < n; i++) { const v = x[start + i]; re[T.rev[i]] = (v === undefined ? 0 : v) * T.win[i]; im[T.rev[i]] = 0; }
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < h; k++) {
          const wr = T.cos[k * step], wi = T.sin[k * step], a = i + k, b = a + h;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    }
    for (let k = 0; k <= n / 2; k++) out[k] = Math.hypot(re[k], im[k]);
    return out;
  }

  // ---------- Noms de notes (système arabe à 24 quarts de ton) ----------
  const LETTERS = [["دو", "C", "Do", 0], ["ري", "D", "Ré", 200], ["مي", "E", "Mi", 400], ["فا", "F", "Fa", 500], ["صول", "G", "Sol", 700], ["لا", "A", "La", 900], ["سي", "B", "Si", 1100]];
  const ACC = { 0: ["", "", ""], "-50": [" نصف بيمول", "½♭", "½♭"], "-100": [" بيمول", "♭", "♭"], 50: [" نصف دييز", "½♯", "½♯"], 100: [" دييز", "♯", "♯"] };
  const PREF = [0, -100, -50, 50, 100];
  const accOf = (cents, natural) => Math.round((mod(cents - natural + 600, 1200) - 600) / 50) * 50;
  function noteName(cents) {
    const q = mod(Math.round(cents / 50) * 50, 1200);
    for (const a of PREF) for (const [ar, w, fr, nat] of LETTERS) if (accOf(q, nat) === a) return { ar: ar + ACC[a][0], west: w + ACC[a][1], fr: fr + ACC[a][2], cents: q };
    return { ar: "?", west: "?", fr: "?", cents: q };
  }
  function tonicLetter(cents) { for (const a of PREF) for (let i = 0; i < 7; i++) if (accOf(cents, LETTERS[i][3]) === a) return i; return 0; }
  function spelled(cents, letter) {
    const [ar, w, fr, nat] = LETTERS[mod(letter, 7)], a = accOf(cents, nat);
    if (!(a in ACC)) return noteName(cents);
    return { ar: ar + ACC[a][0], west: w + ACC[a][1], fr: fr + ACC[a][2], cents: mod(Math.round(cents / 50) * 50, 1200) };
  }

  // Gamme écrite note par note (une lettre par degré) : la lettre du qarar est choisie pour éviter les doubles altérations
  function spellScale(tonic, degs) {
    const order = [];
    for (const a of PREF) for (let i = 0; i < 7; i++) if (accOf(tonic, LETTERS[i][3]) === a) order.push(i);
    for (const L of order) {
      if (degs.every((d, k) => accOf(tonic + d, LETTERS[mod(L + k, 7)][3]) in ACC)) return degs.map((d, k) => spelled(tonic + d, L + k));
    }
    return degs.map((d, k) => spelled(tonic + d, (order[0] || 0) + k));
  }

  // ---------- Maqamat (degrés ascendants en cents depuis le qarar) ----------
  const MAQAMAT = {
    rast: ["راست", "Rast", [0, 200, 350, 500, 700, 900, 1050]],
    mahur: ["ماهور", "Mahur", [0, 200, 350, 500, 700, 900, 1100]],
    suznak: ["سوزناك", "Suznak", [0, 200, 350, 500, 700, 800, 1100]],
    bayati: ["بياتي", "Bayati", [0, 150, 300, 500, 700, 800, 1000]],
    bayati_shuri: ["بياتي شوري", "Bayati Shuri", [0, 150, 300, 500, 600, 900, 1000]],
    hijaz: ["حجاز", "Hijaz", [0, 100, 400, 500, 700, 800, 1000]],
    hijazkar: ["حجاز كار", "Hijazkar", [0, 100, 400, 500, 700, 800, 1100]],
    hijazkar_kurd: ["حجاز كار كرد", "Hijazkar Kurd", [0, 100, 300, 500, 700, 800, 1100]],
    nahawand: ["نهاوند", "Nahawand", [0, 200, 300, 500, 700, 800, 1000]],
    nahawand_h: ["نهاوند (الحساس)", "Nahawand (sensible)", [0, 200, 300, 500, 700, 800, 1100]],
    kurd: ["كرد", "Kurd", [0, 100, 300, 500, 700, 800, 1000]],
    saba: ["صبا", "Saba", [0, 150, 300, 400, 700, 800, 1000]],
    sikah: ["سيكاه", "Sikah", [0, 150, 350, 550, 700, 850, 1050]],
    huzam: ["هزام", "Huzam", [0, 150, 350, 450, 750, 850, 1050]],
    ajam: ["عجم", "Ajam", [0, 200, 400, 500, 700, 900, 1100]],
    jiharkah: ["جهاركاه", "Jiharkah", [0, 200, 400, 500, 700, 900, 1050]],
    nikriz: ["نكريز", "Nikriz", [0, 200, 300, 600, 700, 900, 1000]],
    nawa_athar: ["نوأثر", "Nawa Athar", [0, 200, 300, 600, 700, 800, 1100]],
    athar_kurd: ["أثر كرد", "Athar Kurd", [0, 100, 300, 600, 700, 800, 1100]],
  };
  const AJNAS = { "راست": [0, 200, 350, 500], "بياتي": [0, 150, 300, 500], "حجاز": [0, 100, 400, 500], "نهاوند": [0, 200, 300, 500], "كرد": [0, 100, 300, 500], "صبا": [0, 150, 300, 400], "سيكاه": [0, 150, 350], "عجم": [0, 200, 400, 500], "نكريز": [0, 200, 300, 600] };
  const W = { fit: 1.0, off: 0.6, cover: 0.2, tonic: 0.10, final: 0.05, common: 0.04, chord: 0.06 };
  const COMMON = new Set(["rast", "bayati", "hijaz", "nahawand", "kurd", "saba", "sikah", "ajam"]);
  function jinsName(deg) {
    let best = null, err = 1e9;
    for (const [name, ref] of Object.entries(AJNAS)) {
      const n = Math.min(ref.length, deg.length); let e = 0;
      for (let i = 0; i < n; i++) e += Math.abs(deg[i] - ref[i]);
      e /= n; if (e < err) { best = name; err = e; }
    }
    return err <= 40 ? best : null;
  }

  // ---------- Accords ----------
  const PCN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const QUAL = [["", [0, 4, 7]], ["m", [0, 3, 7]], ["7", [0, 4, 7, 10]]];
  function chordTemplate(rootPc, intervals) {
    const t = new Float64Array(12);
    intervals.forEach((iv, i) => {
      const n = rootPc + iv, w = i === 3 ? 0.75 : 1;
      t[mod(n, 12)] += w; t[mod(n, 12)] += 0.6 * w; t[mod(n + 7, 12)] += 0.36 * w; t[mod(n, 12)] += 0.22 * w;
    });
    let s = 0; for (let i = 0; i < 12; i++) s += t[i] * t[i]; s = Math.sqrt(s);
    for (let i = 0; i < 12; i++) t[i] /= s;
    return t;
  }
  const STATES = [];
  for (let q = 0; q < QUAL.length; q++) for (let r = 0; r < 12; r++) STATES.push({ root: r, q, label: PCN[r] + QUAL[q][0], tpl: chordTemplate(r, QUAL[q][1]) });
  const KS_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KS_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function corr(a, b) {
    const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
    let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
    return num / (Math.sqrt(da * db) || 1);
  }
  function detectKey(pc12) {
    let best = { r: -2 };
    for (let k = 0; k < 12; k++) for (const [mode, prof] of [["major", KS_MAJ], ["minor", KS_MIN]]) {
      const rolled = prof.map((_, i) => prof[mod(i - k, 12)]);
      const r = corr(pc12, rolled);
      if (r > best.r) best = { r, tonic: k, mode };
    }
    return best;
  }
  // Accords "attendus" dans une tonalité (diatoniques + V majeur et bVII en mineur)
  function keyChords(key) {
    const set = new Set(), t = key.tonic;
    const add = (iv, q) => set.add(mod(t + iv, 12) + ":" + q);
    if (key.mode === "major") { add(0, 0); add(5, 0); add(7, 0); add(2, 1); add(4, 1); add(9, 1); add(7, 2); add(4, 0); }
    else { add(0, 1); add(5, 1); add(7, 0); add(7, 1); add(3, 0); add(8, 0); add(10, 0); add(7, 2); add(5, 0); add(0, 0); }
    return set;
  }

  // ---------- Tempo et temps ----------
  function onsetEnvelope(y) {
    const n = 512, hop = 128, nb = n / 2 + 1, kMax = Math.min(nb, Math.round(5000 * n / SR));
    const frames = Math.max(1, Math.floor((y.length - n) / hop) + 1);
    const env = new Float64Array(frames), mag = new Float64Array(nb);
    let prev = new Float64Array(kMax), cur = new Float64Array(kMax);
    for (let f = 0; f < frames; f++) {
      magSpectrum(y, f * hop, n, mag);
      let s = 0;
      for (let k = 1; k < kMax; k++) { cur[k] = Math.log1p(100 * mag[k]); const d = cur[k] - prev[k]; if (d > 0) s += d; }
      env[f] = s; const t = prev; prev = cur; cur = t;
    }
    env[0] = 0;
    // retirer la tendance locale (≈ 0,5 s) puis normaliser
    const fps = SR / hop, w = Math.round(0.25 * fps), out = new Float64Array(frames);
    let acc = 0, cnt = 0;
    for (let i = 0; i < Math.min(frames, w); i++) { acc += env[i]; cnt++; }
    for (let i = 0; i < frames; i++) {
      if (i + w < frames) { acc += env[i + w]; cnt++; }
      if (i - w - 1 >= 0) { acc -= env[i - w - 1]; cnt--; }
      out[i] = Math.max(0, env[i] - acc / cnt);
    }
    let sd = 0; for (let i = 0; i < frames; i++) sd += out[i] * out[i]; sd = Math.sqrt(sd / frames) || 1;
    for (let i = 0; i < frames; i++) out[i] /= sd;
    return { env: out, fps };
  }
  function estimateTempo(env, fps) {
    const minL = Math.floor(60 * fps / 220), maxL = Math.ceil(60 * fps / 50), n = env.length;
    const ac = new Float64Array(maxL * 2 + 2);
    for (let l = minL >> 1; l < ac.length && l < n; l++) { let s = 0; for (let i = l; i < n; i++) s += env[i] * env[i - l]; ac[l] = s / (n - l); }
    let best = minL, bestS = -1;
    const score = new Float64Array(maxL + 1);
    for (let l = minL; l <= maxL; l++) {
      const bpm = 60 * fps / l;
      const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 110) / 0.9, 2));
      score[l] = (ac[l] + 0.5 * (ac[2 * l] || 0) + 0.25 * (ac[Math.round(l / 2)] || 0)) * prior;
      if (score[l] > bestS) { bestS = score[l]; best = l; }
    }
    let lag = best;
    if (best > minL && best < maxL) { const a = score[best - 1], b = score[best], c = score[best + 1], d = a - 2 * b + c; if (d < 0) lag = best + 0.5 * (a - c) / d; }
    return 60 * fps / lag;
  }
  // Suivi des temps par programmation dynamique (Ellis 2007)
  function trackBeats(env, fps, bpm) {
    const n = env.length, P = 60 * fps / bpm, tight = 100;
    const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
    const lo = Math.round(P / 2), hi = Math.round(2 * P);
    for (let t = 0; t < n; t++) {
      let bestV = 0, bestI = -1;
      for (let d = lo; d <= hi; d++) {
        const tp = t - d; if (tp < 0) break;
        const v = score[tp] - tight * Math.pow(Math.log(d / P), 2);
        if (bestI < 0 || v > bestV) { bestV = v; bestI = tp; }
      }
      score[t] = env[t] + (bestI >= 0 ? Math.max(0, bestV) : 0);
      back[t] = bestI >= 0 && bestV > 0 ? bestI : -1;
    }
    // point de départ : meilleur score dans la dernière période
    let end = n - 1, bv = -Infinity;
    for (let t = Math.max(0, n - Math.round(P)); t < n; t++) if (score[t] > bv) { bv = score[t]; end = t; }
    const beats = [];
    for (let t = end; t >= 0; t = back[t]) { beats.push(t / fps); if (back[t] < 0) break; }
    beats.reverse();
    return beats;
  }

  // ---------- Analyse principale ----------
  function analyze(x, opts) {
    opts = opts || {};
    const progress = opts.progress || (() => {});
    const maxSec = opts.maxSeconds || 360;
    const y = x.length > maxSec * SR ? x.subarray(0, maxSec * SR) : x;
    const duration = y.length / SR;
    if (duration < 6) throw new Error("Extrait trop court : il faut au moins 6 secondes.");
    // normaliser le niveau
    let peak = 0; for (let i = 0; i < y.length; i++) { const a = Math.abs(y[i]); if (a > peak) peak = a; }
    if (peak < 1e-4) throw new Error("Aucun son détecté dans l'extrait.");

    // 1. Spectre trame par trame : pics (accordage, profil des notes, chroma) + saillance mélodique
    const N = 4096, HOP = 512, NB = N / 2 + 1, fps = SR / HOP;
    const frames = Math.max(1, Math.floor((y.length - N) / HOP) + 1);
    const mag = new Float64Array(NB), cmp = new Float64Array(NB);
    const MAXP = 24, pkC = new Float32Array(frames * MAXP), pkM = new Float32Array(frames * MAXP), pkN = new Uint8Array(frames);
    const energy = new Float64Array(frames);
    // grille des candidats f0 pour la mélodie (A2..A5, pas de 10 cents)
    const C0 = 4500, C1 = 8100, NC = (C1 - C0) / 10 + 1, NH = 6;
    const candBin = new Float64Array(NC * NH);
    for (let c = 0; c < NC; c++) { const f0 = 440 * Math.pow(2, (C0 + c * 10 - 6900) / 1200); for (let h = 0; h < NH; h++) candBin[c * NH + h] = (h + 1) * f0 * N / SR; }
    const hw = new Float64Array(NH); for (let h = 0; h < NH; h++) hw[h] = Math.pow(0.8, h);
    const f0c = new Float32Array(frames), sal = new Float32Array(frames);
    const kLo = Math.floor(40 * N / SR), kHi = Math.ceil(2100 * N / SR);
    for (let f = 0; f < frames; f++) {
      magSpectrum(y, f * HOP, N, mag);
      let e = 0, mx = 0;
      for (let k = kLo; k <= kHi; k++) { e += mag[k] * mag[k]; if (mag[k] > mx) mx = mag[k]; cmp[k] = Math.sqrt(mag[k]); }
      energy[f] = e;
      // pics locaux
      const cand = [];
      for (let k = kLo + 1; k < kHi; k++) {
        const m = mag[k];
        if (m > mag[k - 1] && m >= mag[k + 1] && m > 0.03 * mx) {
          const a = Math.log(mag[k - 1] + 1e-12), b = Math.log(m + 1e-12), c = Math.log(mag[k + 1] + 1e-12), d = a - 2 * b + c;
          const off = d < 0 ? 0.5 * (a - c) / d : 0;
          const fr = (k + off) * SR / N;
          cand.push([1200 * Math.log2(fr / 440) + 6900, m]);
        }
      }
      cand.sort((p, q) => q[1] - p[1]);
      const np = Math.min(MAXP, cand.length);
      for (let i = 0; i < np; i++) { pkC[f * MAXP + i] = cand[i][0]; pkM[f * MAXP + i] = cand[i][1]; }
      pkN[f] = np;
      // saillance harmonique (mélodie dominante)
      let bs = 0, bc = 0;
      for (let c = 0; c < NC; c++) {
        let s = 0;
        for (let h = 0; h < NH; h++) {
          const p = candBin[c * NH + h]; if (p >= NB - 1) break;
          const j = p | 0, fr = p - j; s += hw[h] * (cmp[j] * (1 - fr) + cmp[j + 1] * fr);
        }
        if (s > bs) { bs = s; bc = c; }
      }
      f0c[f] = C0 + bc * 10; sal[f] = bs;
      if (f % 200 === 0) progress(0.05 + 0.45 * f / frames, "Écoute des notes…");
    }
    const eThr = 0.02 * quantile(Array.from(energy), 0.9);

    // 2. Accordage : moyenne circulaire des écarts au quart de ton (période 50 cents)
    let sx = 0, sy = 0, sx2 = 0, sy2 = 0;
    for (let f = 0; f < frames; f++) {
      if (energy[f] < eThr) continue;
      for (let i = 0; i < pkN[f]; i++) {
        const c = pkC[f * MAXP + i], m = pkM[f * MAXP + i];
        if (c < 4000 || c > 8400) continue;
        const ang = 2 * Math.PI * mod(c, 50) / 50;
        sx += m * Math.cos(ang); sy += m * Math.sin(ang);
        const ang2 = 2 * Math.PI * mod(c, 100) / 100;
        sx2 += m * Math.cos(ang2); sy2 += m * Math.sin(ang2);
      }
    }
    // période 50 (quarts de ton) pour la finesse, puis on choisit le représentant le plus proche de la période 100 (demi-tons)
    let t50 = Math.atan2(sy, sx) / (2 * Math.PI) * 50; if (t50 >= 25) t50 -= 50; if (t50 < -25) t50 += 50;
    let t100 = Math.atan2(sy2, sx2) / (2 * Math.PI) * 100; if (t100 >= 50) t100 -= 100;
    let tuning = t50;
    for (const c of [t50 - 50, t50 + 50]) if (Math.abs(c - t100) < Math.abs(tuning - t100) && Math.abs(c) < 50) tuning = c;
    const a4 = 440 * Math.pow(2, tuning / 1200);

    // 3. Profil des notes : mélodie stable + pics de l'accompagnement (10 cents, une octave)
    const hist = new Float64Array(120), acc = new Float64Array(120), cad = new Float64Array(120);
    const deposit = (h, c, w, spread) => { const k = c / 10; for (let j = -6; j <= 6; j++) { const b = Math.round(k) + j; h[mod(b, 120)] += w * Math.exp(-0.5 * Math.pow((b - k) / spread, 2)); } };
    const salThr = 0.35 * quantile(Array.from(sal).filter((v, i) => energy[i] >= eThr), 0.9);
    const mel = new Float64Array(frames).fill(NaN);
    for (let f = 0; f < frames; f++) if (energy[f] >= eThr && sal[f] >= salThr) mel[f] = f0c[f] - tuning;
    const stable = new Uint8Array(frames);
    for (let f = 1; f < frames - 1; f++) {
      const a = mel[f - 1], b = mel[f], c = mel[f + 1];
      if (isFinite(a) && isFinite(b) && isFinite(c) && Math.abs(a - b) < 40 && Math.abs(c - b) < 40) stable[f] = 1;
    }
    const idx = [];
    for (let f = 0; f < frames; f++) if (stable[f]) { idx.push(f); deposit(hist, mod(mel[f], 1200), Math.min(1, sal[f] / (2 * salThr)), 2); }
    const gap = Math.round(0.25 * fps), foldMed = (arr) => { const r = arr[0]; return mod(r + median(arr.map((v) => mod(v - r + 600, 1200) - 600)), 1200); };
    const ends = idx.filter((f, n) => n + 1 === idx.length || idx[n + 1] - f > gap);
    for (const e of ends) {
      const seg = idx.filter((f) => f <= e && f > e - Math.round(0.4 * fps));
      if (seg.length >= 3) deposit(cad, foldMed(seg.map((f) => mel[f])), 1, 3);
    }
    let final = null;
    if (ends.length) { const e = ends[ends.length - 1], seg = idx.filter((f) => f <= e && f > e - Math.round(0.8 * fps)); if (seg.length >= 3) final = foldMed(seg.map((f) => mel[f])); }
    for (let f = 0; f < frames; f++) {
      if (energy[f] < eThr) continue;
      let tot = 0; for (let i = 0; i < pkN[f]; i++) { const c = pkC[f * MAXP + i]; if (c >= 4300 && c <= 8000) tot += pkM[f * MAXP + i]; }
      if (!tot) continue;
      for (let i = 0; i < pkN[f]; i++) { const c = pkC[f * MAXP + i]; if (c >= 4300 && c <= 8000) deposit(acc, mod(c - tuning, 1200), pkM[f * MAXP + i] / tot, 2); }
    }
    const norm = (h) => { let s = 0; for (const v of h) s += v; const o = new Float64Array(h.length); if (s) for (let i = 0; i < h.length; i++) o[i] = h[i] / s; return o; };
    const accMed = median(Array.from(acc)); for (let i = 0; i < 120; i++) acc[i] = Math.max(0, acc[i] - accMed);
    const melN = norm(hist), accN = norm(acc), cadN = norm(cad);
    const hasMel = idx.length > 20;
    const combo = new Float64Array(120); for (let i = 0; i < 120; i++) combo[i] = hasMel ? 0.72 * melN[i] + 0.28 * accN[i] : accN[i];
    progress(0.55, "Recherche du maqam…");

    progress(0.65, "Recherche du tempo…");

    // 5. Basse (40–160 Hz) et chroma par trame
    const chroma = new Float32Array(frames * 12), bassC = new Float32Array(frames * 12), bassQ = new Float64Array(24);
    for (let f = 0; f < frames; f++) {
      if (energy[f] < eThr) continue;
      for (let i = 0; i < pkN[f]; i++) {
        const c = pkC[f * MAXP + i] - tuning, m = pkM[f * MAXP + i], pc = mod(Math.round(c / 100), 12);
        if (c >= 2800 && c < 5100) { bassC[f * 12 + pc] += Math.pow(m, 0.6); bassQ[mod(Math.round(c / 50), 24)] += m; }
        if (c >= 4800 && c <= 8700) chroma[f * 12 + pc] += Math.pow(m, 0.6);
      }
    }
    // basse au demi-ton (le grave est trop flou pour les quarts de ton)
    const bass12 = new Float64Array(12); for (let i = 0; i < 24; i++) { if (i % 2) { bass12[(i - 1) / 2] += bassQ[i] / 2; bass12[mod((i + 1) / 2, 12)] += bassQ[i] / 2; } else bass12[i / 2] += bassQ[i]; }
    let bq = 0; for (let i = 1; i < 12; i++) if (bass12[i] > bass12[bq]) bq = i;
    const bassSum = bass12.reduce((a, b) => a + b, 0) || 1;
    const bassOrder = Array.from(bass12.keys()).sort((a, b) => bass12[b] - bass12[a]).slice(0, 3).map((i) => noteName(i * 100));

    // 6. Tempo et temps
    const { env, fps: ofps } = onsetEnvelope(y);
    const bpm = estimateTempo(env, ofps);
    let beats = trackBeats(env, ofps, bpm);
    const iv = []; for (let i = 1; i < beats.length; i++) iv.push(beats[i] - beats[i - 1]);
    const medIv = median(iv) || 60 / bpm;
    const steady = iv.length > 8 && (Math.sqrt(iv.reduce((s, v) => s + (v - medIv) ** 2, 0) / iv.length) / medIv) < 0.12;
    const bpmOut = iv.length >= 8 ? 60 / medIv : bpm;
    // grille de segments pour les accords : les temps (ou 0,5 s si pas de pulsation nette)
    let grid = beats.filter((t) => t < duration);
    if (grid.length < 8 || !steady && grid.length < duration) { grid = []; for (let t = 0; t < duration; t += 0.5) grid.push(t); }
    if (grid[0] > 0.05) grid.unshift(0);
    if (duration - grid[grid.length - 1] > 0.1) grid.push(duration);
    progress(0.8, "Lecture des accords…");

    // 7. Accords : chroma synchronisée sur les temps + Viterbi
    const segs = [];
    const totalChroma = new Float64Array(12);
    for (let s = 0; s + 1 < grid.length; s++) {
      const t0 = grid[s], t1 = grid[s + 1];
      let f0 = Math.max(0, Math.round(t0 * fps - N / HOP / 2)), f1 = Math.min(frames, Math.max(f0 + 1, Math.round(t1 * fps - N / HOP / 2)));
      const c = new Float64Array(12), b = new Float64Array(12); let e = 0, cnt = 0;
      for (let f = f0; f < f1; f++) { for (let k = 0; k < 12; k++) { c[k] += chroma[f * 12 + k]; b[k] += bassC[f * 12 + k]; } e += energy[f]; cnt++; }
      for (let k = 0; k < 12; k++) totalChroma[k] += c[k];
      segs.push({ t0, t1, c, b, e: cnt ? e / cnt : 0 });
    }
    const key = detectKey(Array.from(totalChroma));
    const inKey = keyChords(key);
    const eMed = median(segs.map((s) => s.e));
    const NS = STATES.length + 1, NOCH = STATES.length;
    const obs = segs.map((sg) => {
      const o = new Float64Array(NS);
      let n = 0; for (const v of sg.c) n += v * v; n = Math.sqrt(n);
      let bs = 0; for (const v of sg.b) bs += v;
      const silent = sg.e < 0.05 * eMed || n === 0;
      for (let i = 0; i < STATES.length; i++) {
        const st = STATES[i];
        let cs = 0; if (n) for (let k = 0; k < 12; k++) cs += st.tpl[k] * sg.c[k] / n;
        const bassFit = bs ? sg.b[st.root] / bs : 0;
        o[i] = cs + 0.25 * bassFit + (inKey.has(st.root + ":" + st.q) ? 0.05 : 0) - (st.q === 2 ? 0.04 : 0);
      }
      o[NOCH] = silent ? 2 : 0.35;
      return o;
    });
    const TEMP = 14, SWITCH = 0.4;
    const T = obs.length, dp = new Float64Array(NS), bp = [];
    for (let i = 0; i < NS; i++) dp[i] = TEMP * (T ? obs[0][i] : 0);
    for (let t = 1; t < T; t++) {
      let bi = 0; for (let i = 1; i < NS; i++) if (dp[i] > dp[bi]) bi = i;
      const nd = new Float64Array(NS), b = new Int16Array(NS), PEN = SWITCH * TEMP;
      for (let i = 0; i < NS; i++) {
        const stay = dp[i], sw = dp[bi] - PEN;
        if (stay >= sw) { nd[i] = stay; b[i] = i; } else { nd[i] = sw; b[i] = bi; }
        nd[i] += TEMP * obs[t][i];
      }
      bp.push(b); dp.set(nd);
    }
    const path = new Int16Array(T);
    if (T) { let bi = 0; for (let i = 1; i < NS; i++) if (dp[i] > dp[bi]) bi = i; path[T - 1] = bi; for (let t = T - 1; t > 0; t--) path[t - 1] = bp[t - 1][path[t]]; }
    const chordSegs = [];
    for (let t = 0; t < T; t++) {
      const s = path[t], lab = s === NOCH ? "N" : STATES[s].label;
      const last = chordSegs[chordSegs.length - 1];
      if (last && last.label === lab) { last.t1 = segs[t].t1; last.beats++; }
      else chordSegs.push({ t0: segs[t].t0, t1: segs[t].t1, label: lab, root: s === NOCH ? -1 : STATES[s].root, q: s === NOCH ? -1 : STATES[s].q, beats: 1 });
    }
    // Résumé : durée par accord + boucle la plus fréquente
    const dur = {};
    for (const s of chordSegs) if (s.label !== "N") dur[s.label] = (dur[s.label] || 0) + (s.t1 - s.t0);
    const totDur = Object.values(dur).reduce((a, b) => a + b, 0) || 1;
    const summary = Object.entries(dur).sort((a, b) => b[1] - a[1]).map(([label, d]) => ({ label, share: +(d / totDur).toFixed(3) }));
    const seq = chordSegs.filter((s) => s.label !== "N" && s.beats >= 2).map((s) => s.label);
    const seqC = []; for (const l of seq) if (seqC[seqC.length - 1] !== l) seqC.push(l);
    let loop = null;
    for (const L of [2, 3, 4, 5, 6, 7, 8]) {
      const cnt = {};
      for (let i = 0; i + L <= seqC.length; i++) {
        const g = seqC.slice(i, i + L); if (new Set(g).size < 2) continue;
        // une boucle qui n'est que la répétition d'une boucle plus courte ne compte pas
        let periodic = false;
        for (let per = 1; per < L && !periodic; per++) { let ok = true; for (let j = 0; j + per < L; j++) if (g[j] !== g[j + per]) { ok = false; break; } periodic = ok && per <= L / 2; }
        if (periodic) continue;
        // forme canonique : rotation qui commence par l'accord le plus présent
        const k = g.join(" "); cnt[k] = (cnt[k] || 0) + 1;
      }
      const bestL = Object.entries(cnt).sort((a, b) => b[1] - a[1] || 0)[0];
      if (bestL && bestL[1] >= 2 && (!loop || (L > loop.chords.length && bestL[1] >= 0.8 * loop.count))) loop = { chords: bestL[0].split(" "), count: bestL[1] };
    }
    // Accord principal (le plus long) : sert d'indice pour la tonique et le qarar
    const mainLab = summary.length ? summary[0].label : null;
    const mainChord = mainLab ? STATES.find((st) => st.label === mainLab) : null;
    if (mainChord && summary[0].share >= 0.2) {
      if (key.mode === "major" && mainChord.q === 1 && mainChord.root === mod(key.tonic + 9, 12)) { key.tonic = mainChord.root; key.mode = "minor"; }
      else if (key.mode === "minor" && mainChord.q !== 1 && mainChord.root === mod(key.tonic + 3, 12)) { key.tonic = mainChord.root; key.mode = "major"; }
    }
    if (loop && loop.chords.length > 2 && loop.chords[0] === loop.chords[loop.chords.length - 1]) loop.chords.pop();   // cycle refermé
    if (loop) {
      const tonicLab = PCN[key.tonic] + (key.mode === "minor" ? "m" : "");
      const at = loop.chords.indexOf(tonicLab);
      if (at > 0) loop.chords = loop.chords.slice(at).concat(loop.chords.slice(0, at));
    }
    // 4. Maqam × qarar sur la grille des quarts de ton
    const ranked = [];
    for (const [key, [ar, lat, degs]] of Object.entries(MAQAMAT)) {
      for (let tonic = 0; tonic < 1200; tonic += 50) {
        const pts = degs.map((d) => mod(tonic + d, 1200));
        let fit = 0, off = 0, tonicCue = 0;
        for (let k = 0; k < 120; k++) {
          let dist = 1e9; for (const p of pts) dist = Math.min(dist, circ(k * 10, p));
          const near = Math.exp(-0.5 * Math.pow(dist / 28, 2));
          fit += combo[k] * near; if (near < 0.15) off += combo[k];
          tonicCue += cadN[k] * Math.exp(-0.5 * Math.pow(circ(k * 10, tonic) / 30, 2));
        }
        let cover = 0; for (const p of pts) cover += Math.min(1, combo[mod(Math.round(p / 10), 120)] / (0.35 / degs.length)); cover /= pts.length;
        const finalCue = final !== null ? Math.exp(-0.5 * Math.pow(circ(final, tonic) / 35, 2)) : 0;
        const chordCue = mainChord ? Math.exp(-0.5 * Math.pow(circ(mainChord.root * 100, tonic) / 30, 2)) * ((degs[2] < 375) === (mainChord.q === 1) ? 1 : 0.4) : 0;
        const score = W.fit * fit - W.off * off + W.cover * cover + W.tonic * tonicCue + W.final * finalCue + W.chord * chordCue + (COMMON.has(key) ? W.common : 0);
        ranked.push({ key, ar, lat, tonic, score });
      }
    }
    ranked.sort((a, b) => b.score - a.score);
    const best = [];
    for (const r of ranked) { if (!best.some((b) => b.key === r.key)) best.push(r); if (best.length === 3) break; }
    const top = best[0], margin = best.length > 1 ? top.score - best[1].score : 1;
    const degs = MAQAMAT[top.key][2], tl = tonicLetter(top.tonic), cmax = Math.max(...combo) || 1;
    const measured = degs.map((d, di) => {
      const center = mod(top.tonic + d, 1200);
      let bk = 0, bm = -1;
      for (let k = 0; k < 120; k++) if (circ(k * 10, center) <= 70 && combo[k] > bm) { bm = combo[k]; bk = k; }
      let ws = 0, ps = 0; for (let j = -3; j <= 3; j++) { const w = combo[mod(bk + j, 120)]; ws += w; ps += w * (bk * 10 + j * 10); }
      let rel = mod(mod(ps / (ws || 1), 1200) - top.tonic, 1200); if (d === 0 && rel > 600) rel -= 1200;
      return { theory: d, measured: Math.round(rel), diff: Math.round(rel - d), strength: +(bm / cmax).toFixed(2), note: spelled(top.tonic + d, tl + di) };
    });
    const gh = (["saba", "sikah", "huzam"].includes(top.key) && [500, 550, 450].includes(degs[3])) ? 3 : 4;
    const upperDeg = measured.slice(gh).map((m) => m.measured - measured[gh].measured).concat([1200 - measured[gh].measured]);
    progress(1, "Terminé");

    const pc12 = Array.from({ length: 12 }, (_, k) => { let s = 0; for (let j = -3; j <= 3; j++) s += combo[mod(k * 10 + j, 120)]; return s; });
    const conf = margin > 0.05 ? "haute" : margin > 0.02 ? "moyenne" : "faible";
    return {
      duration: +duration.toFixed(1),
      tuning: { a4: +a4.toFixed(1), cents: +tuning.toFixed(1) },
      tempo: { bpm: +bpmOut.toFixed(1), half: +(bpmOut / 2).toFixed(1), double: +(bpmOut * 2).toFixed(1), steady, beats: beats.map((b) => +b.toFixed(3)) },
      key: { tonic: key.tonic, mode: key.mode, name: PCN[key.tonic] + (key.mode === "minor" ? " mineur" : " majeur"), r: +key.r.toFixed(3), melodyKey: (() => { const k = detectKey(pc12); return PCN[k.tonic] + (k.mode === "minor" ? " mineur" : " majeur"); })() },
      maqam: {
        key: top.key, ar: top.ar, lat: top.lat, tonic: top.tonic, confidence: conf, margin: +margin.toFixed(3),
        lowerJins: jinsName(measured.slice(0, 4).map((m) => m.measured)), upperJins: jinsName(upperDeg.slice(0, 4)),
        degrees: measured, candidates: best.map((b) => ({ key: b.key, ar: b.ar, lat: b.lat, tonic: noteName(b.tonic), score: +b.score.toFixed(3) })),
        fromMelody: hasMel,
      },
      // Courbe de la mélodie dominante (cents, La4 = 6900, accordage du morceau retiré ; null = pas de mélodie)
      melody: { fps, t0: N / 2 / SR, c: Array.from(mel, (v) => (isFinite(v) ? Math.round(v) : null)) },
      root: Object.assign(noteName(top.tonic), { finalNote: final !== null ? noteName(final) : null }),
      bass: Object.assign(noteName(bq * 100), { share: +(bass12[bq] / bassSum).toFixed(2), top: bassOrder, sameAsRoot: circ(bq * 100, top.tonic) <= 50 }),
      chords: { segments: chordSegs.map((s) => ({ t0: +s.t0.toFixed(2), t1: +s.t1.toFixed(2), label: s.label, root: s.root, q: s.q })), summary, loop },
      histogram: Array.from(combo, (v) => +v.toFixed(5)),
    };
  }

  const api = { SR, analyze, resample, noteName, spelled, spellScale, MAQAMAT, PCN };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SongDetect = api;
})(typeof self !== "undefined" ? self : this);
