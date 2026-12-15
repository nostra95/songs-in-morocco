/* Voix modèle de la page Voix : une voix chantée synthétisée (source glottique + formants), pour
   les exemples à écouter avant chaque exercice et comme modèle « صوت » pendant les exercices.
   Elle sait faire ce que le piano, l'oud et le qanun ne savent pas : voyelles (ah, ouh, ih, eh),
   bouche fermée (mmm, ng), vibrato dosé, crescendo / decrescendo continus, « brrr » des lèvres,
   souffle (soupir, inspiration, « sss »).
   Les courbes (voyelles, vibrato, volume) sont en temps normalisé 0 → 1 sur la durée de la note. */
(() => {
  "use strict";
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // Formants : [fréquence Hz, largeur de bande Hz, amplitude]
  const F = {
    a: [[730, 90, 1], [1090, 110, .5], [2440, 160, .22]],
    o: [[570, 80, 1], [840, 90, .45], [2410, 160, .14]],
    u: [[330, 70, 1], [820, 90, .3], [2240, 160, .07]],
    i: [[290, 60, 1], [2250, 120, .32], [3010, 180, .22]],
    e: [[480, 80, 1], [1850, 110, .42], [2550, 160, .22]],
    m: [[260, 60, 1], [1000, 160, .07], [2200, 220, .025]], // bouche fermée « mmm »
    n: [[310, 70, 1], [1250, 150, .16], [2500, 200, .05]],  // nasal « ng »
  };
  const LEVEL = { a: .9, o: 1, u: 1.15, i: 1, e: .95, m: 1.4, n: 1.25 };
  let ctx = null, out = null, noiseBuf = null, live = [];

  function init(audioCtx, output) {
    if (ctx === audioCtx && out === output) return;
    ctx = audioCtx; out = output;
    const n = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  // Courbe par points [[u, valeur], …] → valeur en u (linéaire)
  function at(pts, u) {
    if (!pts || !pts.length) return null;
    if (u <= pts[0][0]) return pts[0][1];
    for (let k = 1; k < pts.length; k++) {
      if (u <= pts[k][0]) { const [u0, v0] = pts[k - 1], [u1, v1] = pts[k]; return u1 === u0 ? v1 : v0 + (v1 - v0) * (u - u0) / (u1 - u0); }
    }
    return pts[pts.length - 1][1];
  }
  // Programme une courbe sur un AudioParam, à partir de u0 (début réel de la note)
  function curve(param, pts, u0, t0, dur, map) {
    param.setValueAtTime(map(at(pts, u0)), t0);
    pts.forEach(([u, v]) => { if (u > u0) param.linearRampToValueAtTime(map(v), t0 + (u - u0) * dur); });
  }
  // Voyelles : chaîne « a », ou liste [[u, "a"], [u, "u"], …] (on passe d'une voyelle à l'autre en 0,16 s)
  const vowelsOf = (v) => (Array.isArray(v) ? v : [[0, v || "a"]]);
  function vowelAt(v, u) { const l = vowelsOf(v); let cur = l[0][1]; l.forEach(([x, w]) => { if (u >= x) cur = w; }); return cur; }

  /* Chante une note.
     e = { m, m2 (glissé vers), d (durée totale, s), v (voyelle(s)), vib [[u, cents]], dyn [[u, 0..1]], fx }
     fx : "trill" (brrr des lèvres), "breathy" (souffle), "staccato", "cover" (ouh couvert, gorge ouverte)
     off : on commence à off secondes dans la note (changement d'instrument en cours de note) */
  function sing(e, t0, off) {
    if (!ctx) return;
    off = Math.max(0, off || 0);
    const D = Math.max(.08, e.d), dur = D - off;
    if (dur <= .03) return;
    const u0 = off / D, fx = e.fx || "";
    const m2 = e.m2 === undefined ? e.m : e.m2;
    const mAt = (u) => e.m + (m2 - e.m) * u;
    const end = t0 + dur;

    // Source : dent de scie adoucie (glotte) + souffle
    const osc = ctx.createOscillator(); osc.type = "sawtooth";
    osc.frequency.setValueAtTime(hz(mAt(u0)), t0);
    if (m2 !== e.m) osc.frequency.exponentialRampToValueAtTime(hz(m2), end);
    const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = fx === "cover" ? 1800 : 3400; soft.Q.value = .5;
    const src = ctx.createGain(); src.gain.value = 1;
    osc.connect(soft).connect(src);
    const noise = ctx.createBufferSource(); noise.buffer = noiseBuf; noise.loop = true;
    const ng = ctx.createGain(); ng.gain.value = fx === "breathy" ? .35 : .04;
    noise.connect(ng).connect(src);

    // Vibrato (en cents → Hz autour de la fréquence moyenne) + petites variations naturelles
    const lfo = ctx.createOscillator(); lfo.frequency.value = fx === "trill" ? 23 : 5.6;
    const lg = ctx.createGain();
    const fMid = hz((e.m + m2) / 2), c2hz = (c) => fMid * (Math.pow(2, c / 1200) - 1);
    if (fx === "trill") lg.gain.value = c2hz(18);
    else if (e.vib) curve(lg.gain, e.vib, u0, t0, D, c2hz);
    else lg.gain.value = 0;
    lfo.connect(lg).connect(osc.frequency);

    // Formants (filtres passe-bande en parallèle), avec passage d'une voyelle à l'autre
    const mix = ctx.createGain();
    const vl = vowelsOf(e.v);
    const starts = vl.filter(([u]) => u > u0).map(([u, w]) => [t0 + (u - u0) * D, w]);
    const v0 = vowelAt(e.v, u0);
    for (let k = 0; k < 3; k++) {
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass";
      const g = ctx.createGain();
      const set = (w, t, ramp) => {
        const [f, bw, a] = F[w][k];
        if (ramp) { bp.frequency.linearRampToValueAtTime(f, t); bp.Q.linearRampToValueAtTime(f / bw, t); g.gain.linearRampToValueAtTime(a * 2.4, t); }
        else { bp.frequency.setValueAtTime(f, t); bp.Q.setValueAtTime(f / bw, t); g.gain.setValueAtTime(a * 2.4, t); }
      };
      set(v0, t0, false);
      let prev = v0;
      starts.forEach(([t, w]) => {
        const [pf, pbw, pa] = F[prev][k];
        bp.frequency.setValueAtTime(pf, Math.max(t0, t - .08)); bp.Q.setValueAtTime(pf / pbw, Math.max(t0, t - .08)); g.gain.setValueAtTime(pa * 2.4, Math.max(t0, t - .08));
        set(w, t + .08, true); prev = w;
      });
      src.connect(bp).connect(g).connect(mix);
    }
    // Bouche fermée : on coupe les aigus en plus
    const mouth = ctx.createBiquadFilter(); mouth.type = "lowpass";
    mouth.frequency.value = /[mn]/.test(vl.map((x) => x[1]).join("")) ? 1400 : 9000;
    mix.connect(mouth);

    // Volume : attaque, courbe de nuances, relâchement
    const env = ctx.createGain();
    const lvl = .2 * (LEVEL[v0] || 1);
    const dyn = e.dyn || [[0, 1], [1, 1]];
    const att = off ? .03 : fx === "staccato" ? .02 : .07;
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(lvl * at(dyn, u0), t0 + att);
    const rel = fx === "staccato" ? .04 : .09;
    dyn.forEach(([u, v]) => { const t = t0 + (u - u0) * D; if (u > u0 && t > t0 + att && t < end - rel) env.gain.linearRampToValueAtTime(lvl * v, t); });
    env.gain.setValueAtTime(lvl * at(dyn, 1), Math.max(t0 + att, end - rel));
    env.gain.linearRampToValueAtTime(0, end);
    mouth.connect(env);

    // « Brrr » : les lèvres coupent le son ~23 fois par seconde
    let last = env;
    if (fx === "trill") {
      const trem = ctx.createGain(); trem.gain.value = .55;
      const tl = ctx.createGain(); tl.gain.value = .45;
      lfo.connect(tl).connect(trem.gain);
      env.connect(trem); last = trem;
    }
    last.connect(out);
    [osc, noise, lfo].forEach((s) => { s.start(t0); s.stop(end + .05); });
    track([osc, noise, lfo], end + .05);
  }

  // Souffle seul : inspiration (bruit grave qui monte), « sss » (bruit aigu), soupir
  function breath(kind, t0, dur, vol) {
    if (!ctx) return;
    const noise = ctx.createBufferSource(); noise.buffer = noiseBuf; noise.loop = true;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    if (kind === "sss") { f.type = "bandpass"; f.frequency.value = 6500; f.Q.value = 1.4; }
    else { f.type = "bandpass"; f.frequency.setValueAtTime(700, t0); f.frequency.linearRampToValueAtTime(1300, t0 + dur); f.Q.value = .7; }
    const v = (vol || 1) * (kind === "sss" ? .22 : .12);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(v, t0 + (kind === "in" ? dur * .6 : .15));
    g.gain.setValueAtTime(v, t0 + dur - .25);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    noise.connect(f).connect(g).connect(out);
    noise.start(t0); noise.stop(t0 + dur + .05);
    track([noise], t0 + dur + .05);
  }

  function track(srcs, endT) {
    const item = { srcs, endT };
    live.push(item);
    srcs[0].onended = () => { const i = live.indexOf(item); if (i >= 0) live.splice(i, 1); };
  }
  function stop() {
    live.forEach((it) => it.srcs.forEach((s) => { try { s.stop(); } catch (e) { /* déjà arrêtée */ } }));
    live = [];
  }

  window.Voice = { init, sing, breath, stop, VOWELS: { a: "آه", u: "أوه", i: "إي", e: "إيه", o: "أو", m: "مممم", n: "نغ" } };
})();
