/* Piano : choix de l'instrument (guitare / piano), clavier SVG, accords au piano et son de piano.
   Partagé par le Songbook, Song Detect et Maqam. */
(() => {
  "use strict";
  const KEY = "instrument";
  const mod = (x, n) => ((x % n) + n) % n;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BLACK = [1, 3, 6, 8, 10];
  const isBlack = (m) => BLACK.includes(mod(m, 12));
  const EN = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

  let inst = "guitar";
  try { inst = localStorage.getItem(KEY) === "piano" ? "piano" : "guitar"; } catch (e) { /* stockage indisponible */ }

  // ---------- Clavier ----------
  // o : from, to (midi entiers, de préférence un Do et un Si), ww (largeur touche blanche), wh (hauteur),
  //     marks : Map(touche -> { fill, text, textFill, up, exact, dim }), box : [bas, haut], y0 (marge du haut)
  function keyboard(o) {
    const ww = o.ww, wh = o.wh, bw = ww * 0.62, bh = wh * 0.62, y0 = o.y0 || 0;
    const keys = [];
    let x = 0;
    for (let m = o.from; m <= o.to; m++) {
      if (isBlack(m)) keys.push({ m, x: x - bw / 2, b: true });
      else { keys.push({ m, x, b: false }); x += ww; }
    }
    const marks = o.marks || new Map();
    let s = "";
    if (o.box) {
      const a = keys.find((k) => k.m >= o.box[0] && !k.b), z = [...keys].reverse().find((k) => k.m <= o.box[1] && !k.b);
      if (a && z) s += `<rect x="${a.x - 3}" y="${y0 - 4}" width="${z.x + ww - a.x + 6}" height="${wh + 8}" rx="6" fill="none" stroke="#F7C948" stroke-width="3.5" stroke-dasharray="7 4"/>`;
    }
    const keyRect = (k) => {
      const mk = marks.get(k.m);
      const pm = mk && mk.exact !== undefined ? mk.exact : k.m;
      return k.b
        ? `<rect class="pk" data-pm="${pm}" x="${k.x}" y="${y0}" width="${bw}" height="${bh}" rx="1.5" fill="#2B1B0E"/>`
        : `<rect class="pk" data-pm="${pm}" x="${k.x}" y="${y0}" width="${ww}" height="${wh}" rx="2" fill="#FFF8EC" stroke="#2B1B0E" stroke-width="1"/>`;
    };
    keys.filter((k) => !k.b).forEach((k) => (s += keyRect(k)));
    keys.filter((k) => k.b).forEach((k) => (s += keyRect(k)));
    // repère : le Do central
    const c4 = keys.find((k) => k.m === 60);
    if (c4 && o.c4) s += `<text x="${c4.x + ww / 2}" y="${y0 + wh + 11}" text-anchor="middle" font-size="9" fill="#5C4630">دو 4</text>`;
    keys.forEach((k) => {
      const mk = marks.get(k.m);
      if (!mk) return;
      const r = Math.min(ww * 0.42, 11);
      const cx = k.b ? k.x + bw / 2 : k.x + ww / 2;
      const cy = y0 + (k.b ? bh - r - 3 : wh - r - 4);
      s += `<g pointer-events="none" opacity="${mk.dim ? 0.3 : 1}">`;
      s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${mk.fill}" stroke="#2B1B0E" stroke-width="1"/>`;
      if (mk.text) {
        const fs = Math.min(r * (mk.text.length > 3 ? 0.78 : mk.text.length > 2 ? 0.95 : 1.15), 10);
        s += `<text x="${cx}" y="${cy + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${mk.textFill || "#2B1B0E"}">${esc(mk.text)}</text>`;
      }
      if (mk.up) s += `<text x="${cx}" y="${cy - r - 3}" text-anchor="middle" font-size="${Math.max(9, r)}" font-weight="800" fill="${k.b ? "#F7C948" : "#B5530F"}">↑</text>`;
      s += `</g>`;
    });
    const width = keys.filter((k) => !k.b).length * ww;
    return { svg: s, width };
  }

  // ---------- Accord : main gauche (basse) + main droite (accord en position fondamentale) ----------
  // q : 0 majeur, 1 mineur, 2 septième, 3 diminué, 4 quinte, 5 bourdon
  const IV = { 0: [0, 4, 7], 1: [0, 3, 7], 2: [0, 4, 7, 10], 3: [0, 3, 6], 4: [0, 7], 5: [0, 7] };
  const FING = { 1: ["1"], 2: ["1", "5"], 3: ["1", "3", "5"], 4: ["1", "2", "3", "5"] };
  // Basse entre Fa 2 et Mi 3, accord entre Fa 3 et Mi 4 : le clavier reste compact
  function chordNotes(pc, q) {
    pc = mod(pc, 12);
    const iv = IV[q] || IV[0];
    const r = pc >= 5 ? 48 + pc - 12 : 48 + pc;
    return { lh: r, rh: iv.map((i) => r + 12 + i), iv };
  }
  // Orthographe des notes de l'accord à partir du nom de la fondamentale (B -> D#, pas Eb)
  const LET_EN = ["C", "D", "E", "F", "G", "A", "B"], LET_FR = ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"], LET_AR = ["دو", "ري", "مي", "فا", "صول", "لا", "سي"];
  const NAT = [0, 2, 4, 5, 7, 9, 11];
  const LETSTEP = { 0: 0, 3: 2, 4: 2, 6: 4, 7: 4, 10: 6 };
  function spell(rootName, rootPc, semis) {
    const ar = /^(دو|ري|مي|فا|صول|لا|سي)/.exec(rootName);
    const fr = !ar && /^(Do|Ré|Re|Mi|Fa|Sol|La|Si)/.exec(rootName);
    const en = /^[A-G]/.exec(rootName);
    if (!ar && !fr && !en) return null;
    const li = ar ? LET_AR.indexOf(ar[1]) : fr ? LET_FR.indexOf(fr[1] === "Re" ? "Ré" : fr[1]) : LET_EN.indexOf(en[0]);
    const tl = (li + LETSTEP[semis]) % 7;
    const diff = mod(rootPc + semis - NAT[tl] + 6, 12) - 6;
    if (Math.abs(diff) > 2) return null;
    const uni = /[♭♯]/.test(rootName) || spell.uni;
    const acc = diff > 0 ? (uni ? "♯" : "#").repeat(diff) : (uni ? "♭" : "b").repeat(-diff);
    return (ar ? LET_AR : fr ? LET_FR : LET_EN)[tl] + acc;
  }
  function chord(pc, q, o) {
    o = o || {};
    const name = o.name || ((p) => EN[mod(p, 12)]);
    const { lh, rh, iv } = chordNotes(pc, q);
    const top = Math.max(...rh);
    let from = lh; while (![0, 5].includes(mod(from, 12))) from--;
    let to = top + 1; while (![4, 11].includes(mod(to, 12))) to++;
    let whites = 0; for (let m = from; m <= to; m++) if (!isBlack(m)) whites++;
    const ww = 11.5, W = Math.max(150, whites * ww), wh = 52, y0 = 22;
    const marks = new Map();
    marks.set(lh, { fill: "#1565A8", text: "5", textFill: "#FFF8EC" });
    const f = FING[rh.length];
    rh.forEach((m, i) => marks.set(m, { fill: i === 0 ? "#E63946" : "#F7C948", text: f[i], textFill: i === 0 ? "#FFF8EC" : "#2B1B0E" }));
    const kb = keyboard({ from, to, ww, wh, marks, y0 });
    const off = (W - kb.width) / 2;
    const H = y0 + wh + (o.sub ? 44 : 32);
    const all = [lh].concat(rh).join(" ");
    let s = `<svg class="pchord" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="أكورد ${esc(o.label || "")} على البيانو" data-pm="${all}" data-arp="1">`;
    s += `<text x="${W / 2}" y="15" text-anchor="middle" font-size="14" font-weight="700" fill="#2B1B0E">${esc(o.label || name(pc))}</text>`;
    s += `<g transform="translate(${off} 0)">${kb.svg}</g>`;
    const rn = name(pc);
    spell.uni = !!o.uni;
    const rhNames = iv.map((i) => (i === 0 ? rn : spell(rn, mod(pc, 12), i) || name(pc + i))).join(" ");
    s += `<text x="2" y="${y0 + wh + 14}" font-size="10.5" font-weight="700" fill="#1565A8">MG : ${esc(name(pc))}</text>`;
    s += `<text x="${W - 2}" y="${y0 + wh + 14}" text-anchor="end" font-size="10.5" font-weight="700" fill="#B71C2C">MD : ${esc(rhNames)}</text>`;
    s += `<text x="${W / 2}" y="${y0 + wh + 27}" text-anchor="middle" font-size="9" fill="#5C4630">doigts MD ${f.join("-")} · MG 5</text>`;
    if (o.sub) s += `<text x="${W / 2}" y="${H - 4}" text-anchor="middle" font-size="10" fill="#B5530F">${esc(o.sub)}</text>`;
    return s + "</svg>";
  }

  // ---------- Gamme sur le clavier ----------
  // notes : [{ c (cents depuis Do, 0..1199, quarts de ton possibles), fill, label }] ; box : [bas, haut] midi
  function scale(notes, o) {
    o = o || {};
    const from = o.from || 48, to = o.to || 83, ww = o.ww || 30, wh = o.wh || 130, y0 = 16;
    const marks = new Map();
    for (let base = from - 12; base <= to; base += 12) {
      if (mod(base, 12)) continue;
      notes.forEach((n) => {
        const exact = base + n.c / 100, k = Math.floor(exact + 1e-6);
        if (k < from || k > to) return;
        const quarter = Math.abs(exact - k) > 0.01;
        marks.set(k, {
          fill: n.fill, text: n.label, up: quarter, exact,
          dim: o.box ? k < o.box[0] || k > o.box[1] : false,
        });
      });
    }
    const kb = keyboard({ from, to, ww, wh, marks, box: o.box, y0, c4: true });
    const W = kb.width, H = y0 + wh + 16;
    return `<svg class="pscale" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="السلّم على لوحة المفاتيح">${kb.svg}</svg>`;
  }

  // ---------- Son de piano (synthèse simple) ----------
  let ctx = null;
  function audio() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const PART = [1, 0.5, 0.28, 0.14, 0.08, 0.04];
  function tone(midi, at, dur, vol) {
    const c = audio(), v = vol || 0.18;
    const f0 = 440 * Math.pow(2, (midi - 69) / 12);
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(v, at + 0.006);
    out.gain.exponentialRampToValueAtTime(v * 0.35, at + 0.25);
    out.gain.exponentialRampToValueAtTime(0.0006, at + dur);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.setValueAtTime(Math.min(12000, f0 * 9), at); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f0 * 2.5), at + dur);
    lp.connect(out); out.connect(c.destination);
    PART.forEach((a, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = i === 0 ? "triangle" : "sine";
      o.frequency.value = f0 * (i + 1) * (1 + i * i * 0.0004); // légère inharmonicité
      g.gain.value = a;
      o.connect(g).connect(lp);
      o.start(at); o.stop(at + dur + 0.05);
    });
  }
  function play(midis, arp) {
    const c = audio(), t = c.currentTime + 0.03;
    midis.forEach((m, i) => tone(m, t + (arp ? i * 0.07 : 0), arp ? 2.2 : 1.6, midis.length > 1 ? 0.12 : 0.2));
    if (arp) midis.forEach((m) => tone(m, t + midis.length * 0.07 + 0.25, 2.4, 0.08));
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest(".pk[data-pm]");
    if (k) { play([+k.dataset.pm]); return; }
    const ch = e.target.closest("svg.pchord[data-pm]");
    if (ch) play(ch.dataset.pm.split(" ").map(Number), true);
  });

  // ---------- Choix de l'instrument (barre du haut) ----------
  const listeners = [];
  function apply() {
    document.body.classList.toggle("piano", inst === "piano");
    document.querySelectorAll("[data-inst]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.inst === inst));
  }
  function set(v) {
    if (v === inst) return;
    inst = v;
    try { localStorage.setItem(KEY, v); } catch (e) { /* stockage indisponible */ }
    apply();
    listeners.forEach((fn) => fn(inst));
  }
  function mount() {
    const bar = document.querySelector(".topbar");
    if (!bar || bar.querySelector(".inst")) return;
    const g = document.createElement("div");
    g.className = "seg inst";
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", "الآلة");
    g.innerHTML = `<button type="button" data-inst="guitar">🎸 غيتار</button><button type="button" data-inst="piano">🎹 بيانو</button>`;
    bar.insertBefore(g, bar.querySelector(".switch"));
    g.addEventListener("click", (e) => { const b = e.target.closest("[data-inst]"); if (b) set(b.dataset.inst); });
    apply();
  }
  mount();

  window.Piano = {
    get: () => inst,
    isPiano: () => inst === "piano",
    set,
    onChange: (fn) => listeners.push(fn),
    chord, chordNotes, scale, play,
  };
})();
