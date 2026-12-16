/* Instruments de la page Voix — les mêmes sons que « Nabra » (coach vocal) :
   - Piano : vrais enregistrements (Salamander Grand Piano, Alexander Holm, CC-BY 3.0), transposés
     depuis la note enregistrée la plus proche (sounds/piano/<midi>.mp3, une note sur trois).
   - Oud / Qanun / Guitare : modèle physique de cordes pincées (Karplus–Strong, accord fin par passe-tout,
     chœurs de cordes doublées / triplées, résonance de caisse). Fréquences exactes.
   Ajouts pour les exercices : notes programmées dans le temps, notes tenues (cordes repincées)
   et glissés (sirène, « ng », « ou ») par variation de vitesse de lecture. */
(() => {
  "use strict";
  const ROOTS = [45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const NAMES = { piano: "بيانو", oud: "عود", qanun: "قانون", guitar: "قيتارة" };

  const MODELS = {
    oud: {
      length: 2.4,
      courses: [[-1.6, 0.55, 0], [1.6, 0.5, 0.0035]],
      t60: (f) => Math.min(2.6, Math.max(0.55, 1.7 * Math.pow(220 / f, 0.35))),
      brightness: 0.42, pluckPosition: 0.14, pick: 0.10,
      body: [["peaking", 105, 1.1, 5], ["peaking", 270, 1.3, 3.5], ["peaking", 1150, 1.6, 2], ["lowpass", 3900, 0.7, 0]],
      gain: 0.72,
    },
    // Guitare folk (cordes acier) : une seule corde par note, attaque nette, caisse ronde
    guitar: {
      length: 3.0,
      courses: [[0, 0.9, 0]],
      t60: (f) => Math.min(3.2, Math.max(0.9, 2.6 * Math.pow(196 / f, 0.4))),
      brightness: 0.6, pluckPosition: 0.19, pick: 0.12,
      body: [["peaking", 98, 1.0, 4], ["peaking", 210, 1.4, 3], ["peaking", 2600, 1.1, 1.5], ["lowpass", 5200, 0.7, 0]],
      gain: 0.75,
    },
    qanun: {
      length: 3.2,
      courses: [[-2.2, 0.36, 0], [0, 0.36, 0.0018], [2.4, 0.33, 0.0045]],
      t60: (f) => Math.min(3.6, Math.max(0.8, 2.9 * Math.pow(220 / f, 0.3))),
      brightness: 0.78, pluckPosition: 0.075, pick: 0.2,
      body: [["peaking", 440, 1.2, 3], ["highshelf", 3200, 0.7, 3], ["lowpass", 7600, 0.7, 0]],
      gain: 0.7,
    },
  };

  let ctx = null, dest = null, outRef = null;
  const piano = new Map();
  let loading = null;
  const strCache = new Map();
  const bodies = {};
  let live = [];

  function init(audioCtx, output) {
    if (ctx === audioCtx && outRef === output) return;
    ctx = audioCtx; outRef = output;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(output);
    dest = comp;
    for (const k in bodies) delete bodies[k];
  }

  // ---------- Cordes pincées ----------
  function renderString(freq, model) {
    const sr = ctx.sampleRate, total = Math.floor(sr * model.length);
    const out = new Float32Array(total);
    for (const [cents, amp, onset] of model.courses) {
      const f = freq * Math.pow(2, cents / 1200);
      const period = sr / f;
      let N = Math.floor(period - 0.5);
      let frac = period - 0.5 - N;
      if (frac < 0.15) { N -= 1; frac += 1; }
      const C = (1 - frac) / (1 + frac);
      const g = Math.pow(10, -3 / (model.t60(f) * f));
      const line = new Float32Array(N), noise = new Float32Array(N);
      let lp = 0;
      for (let i = 0; i < N; i++) { lp += model.brightness * ((Math.random() * 2 - 1) - lp); noise[i] = lp; }
      const pos = Math.max(1, Math.round(model.pluckPosition * N));
      let mean = 0, peak = 1e-9;
      for (let i = 0; i < N; i++) { line[i] = noise[i] - (i >= pos ? noise[i - pos] : 0); mean += line[i]; }
      mean /= N;
      for (let i = 0; i < N; i++) { line[i] -= mean; peak = Math.max(peak, Math.abs(line[i])); }
      for (let i = 0; i < N; i++) line[i] /= peak;
      let idx = 0, prev = 0, apX = 0, apY = 0;
      for (let t = Math.floor(onset * sr); t < total; t++) {
        const x = line[idx];
        const avg = 0.5 * (x + prev); prev = x;
        const y = C * avg + apX - C * apY; apX = avg; apY = y;
        line[idx] = g * y;
        idx = idx + 1 === N ? 0 : idx + 1;
        out[t] += amp * x;
      }
    }
    const pickLen = Math.floor(sr * 0.006);
    let last = 0;
    for (let i = 0; i < pickLen; i++) { const w = Math.random() * 2 - 1, hp = w - last; last = w; out[i] += model.pick * hp * Math.exp(-i / (pickLen / 4)); }
    let peak = 1e-9;
    for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(out[i]));
    const fadeIn = Math.floor(sr * 0.0015), fadeOut = Math.floor(sr * 0.12);
    for (let i = 0; i < total; i++) {
      let v = out[i] / peak * 0.9;
      if (i < fadeIn) v *= i / fadeIn;
      if (i > total - fadeOut) v *= (total - i) / fadeOut;
      out[i] = v;
    }
    const buf = ctx.createBuffer(1, total, sr);
    buf.getChannelData(0).set(out);
    return buf;
  }
  function stringBuffer(inst, m) {
    const key = inst + ":" + m.toFixed(2);
    if (!strCache.has(key)) {
      if (strCache.size > 120) strCache.delete(strCache.keys().next().value);
      strCache.set(key, renderString(hz(m), MODELS[inst]));
    }
    return strCache.get(key);
  }
  function body(inst) {
    if (bodies[inst]) return bodies[inst];
    if (inst === "piano") return (bodies.piano = dest);
    let node = dest;
    for (const [type, frequency, Q, gain] of MODELS[inst].body.slice().reverse()) {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = frequency; f.Q.value = Q; f.gain.value = gain;
      f.connect(node); node = f;
    }
    return (bodies[inst] = node);
  }

  // ---------- Piano (échantillons) ----------
  function preload(inst) {
    if (inst !== "piano") return Promise.resolve(true);
    if (piano.size === ROOTS.length) return Promise.resolve(true);
    if (loading) return loading;
    const queue = ROOTS.filter((r) => !piano.has(r));
    const worker = async () => {
      while (queue.length) {
        const r = queue.shift();
        const res = await fetch("sounds/piano/" + r + ".mp3");
        if (!res.ok) throw new Error("HTTP " + res.status);
        piano.set(r, await ctx.decodeAudioData(await res.arrayBuffer()));
      }
    };
    loading = Promise.all([worker(), worker(), worker()]).then(() => true).catch(() => { loading = null; return false; });
    return loading;
  }
  const nearestRoot = (m) => ROOTS.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));

  // Source tamponnée pour la note m ; base = note réellement enregistrée / rendue
  function source(inst, m) {
    if (inst === "piano") {
      const r = nearestRoot(m), b = piano.get(r);
      return b ? { buffer: b, base: r } : null;
    }
    const base = Math.round(m * 2) / 2; // cordes : rendu au quart de ton près
    return { buffer: stringBuffer(inst, base), base };
  }
  const levelOf = (inst) => (inst === "piano" ? 0.85 : MODELS[inst].gain);

  // Une note pincée / frappée à l'instant at, qui sonne dur secondes
  function note(inst, m, at, dur, vol) {
    const s = source(inst, m);
    if (!s) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = s.buffer;
    src.playbackRate.value = Math.pow(2, (m - s.base) / 12);
    const ring = inst === "piano" ? Math.max(0.4, dur) + 0.35 : Math.min(s.buffer.duration, Math.max(0.35, dur) + 0.45);
    const v = levelOf(inst) * (vol || 1);
    g.gain.setValueAtTime(v, at);
    g.gain.setTargetAtTime(0, at + ring - 0.12, 0.05);
    src.connect(g).connect(body(inst));
    src.start(at); src.stop(at + ring + 0.3);
    track(src, at + ring + 0.3);
  }
  // Note tenue : le piano est refrappé toutes les 2 s, les cordes repincées doucement (trémolo lent)
  function sustain(inst, m, at, dur) {
    const step = inst === "piano" ? 2 : 0.55;
    if (dur <= step + 0.2) return note(inst, m, at, dur);
    for (let t = 0, k = 0; t < dur - 0.15; t += step, k++) note(inst, m, at + t, Math.min(step, dur - t) + 0.05, k ? 0.62 : 1);
  }
  // Glissé de m1 à m2 (demi-tons, linéaire) : segments repincés dont la vitesse de lecture suit la courbe
  function slide(inst, m1, m2, at, dur) {
    const step = inst === "piano" ? 0.7 : 0.45;
    const mAt = (t) => m1 + (m2 - m1) * Math.min(1, Math.max(0, t / dur));
    for (let t = 0, k = 0; t < dur - 0.05; t += step, k++) {
      const t1 = Math.min(dur, t + step), a = mAt(t), b = mAt(t1);
      const s = source(inst, a);
      if (!s) continue;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = s.buffer;
      src.playbackRate.setValueAtTime(Math.pow(2, (a - s.base) / 12), at + t);
      src.playbackRate.linearRampToValueAtTime(Math.pow(2, (b - s.base) / 12), at + t1);
      const v = levelOf(inst) * (k ? 0.6 : 1);
      g.gain.setValueAtTime(v, at + t);
      g.gain.setTargetAtTime(0, at + t1, 0.06);
      src.connect(g).connect(body(inst));
      src.start(at + t); src.stop(at + t1 + 0.4);
      track(src, at + t1 + 0.4);
    }
  }
  function track(src, end) {
    live.push(src);
    src.onended = () => { const i = live.indexOf(src); if (i >= 0) live.splice(i, 1); };
  }
  function stop() {
    live.forEach((s) => { try { s.stop(); } catch (e) { /* déjà arrêtée */ } });
    live = [];
  }

  window.Inst = { NAMES, init, preload, note, sustain, slide, stop };
})();
