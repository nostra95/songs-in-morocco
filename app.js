(() => {
  "use strict";

  // ---------- Notes ----------
  const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
  const FR = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"];
  const PC = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };


  const SCALES = {
    penta:    { label: "Pentatonique mineure", steps: [0, 3, 5, 7, 10] },
    natural:  { label: "Mineure naturelle", steps: [0, 2, 3, 5, 7, 8, 10] },
    harmonic: { label: "Mineure harmonique (couleur orientale)", steps: [0, 2, 3, 5, 7, 8, 11] },
  };

  const state = {
    section: "all",
    query: "",
    fr: false,
    open: new Set(),
    capo: {},   // n -> capo (guitare : aide pour jouer, ne change pas le son)
    tr: {},     // n -> transposition en demi-tons (-6..+6) : change le son, les accords et les notes
    mode: {},   // n -> 'penta' | 'full'
  };

  const SH_EN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FL_EN = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const SH_FR = ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
  const FL_FR = ["Do", "Réb", "Ré", "Mib", "Mi", "Fa", "Solb", "Sol", "Lab", "La", "Sib", "Si"];
  const mod = (x) => ((x % 12) + 12) % 12;
  const noteName = (pc) => (state.fr ? FR : EN)[mod(pc)];
  // Orthographe d'une note dans une tonalité mineure (sensible toujours en dièse)
  const FLAT_MINOR = [0, 2, 3, 5, 7, 10]; // Do, Ré, Mib, Fa, Sol, Sib mineur
  function keyNote(pc, root, step) {
    const flat = FLAT_MINOR.includes(mod(root)) && step !== 11;
    const arr = state.fr ? (flat ? FL_FR : SH_FR) : (flat ? FL_EN : SH_EN);
    return arr[mod(pc)];
  }

  function parseChord(name) {
    const m = /^([A-G])([b#]?)(m?)$/.exec(name);
    if (!m) return null;
    return { root: PC[m[1] + m[2]], minor: m[3] === "m" };
  }
  function chordLabel(name, shift) {
    const c = parseChord(name);
    if (!c) return name;
    const pc = mod(c.root + shift);
    // Ab plutôt que G# pour l'accord majeur (G#m reste en dièse)
    const root = !c.minor && pc === 8 ? (state.fr ? "Lab" : "Ab") : noteName(pc);
    return root + (c.minor ? "m" : "");
  }
  function chordsOf(grid) {
    const seen = [];
    (grid.match(/[A-G][b#]?m?(?![a-z])/g) || []).forEach((c) => { if (!seen.includes(c)) seen.push(c); });
    return seen;
  }
  // Analyse de la grille : tonique (premier accord) + gamme
  function analyse(grid) {
    const chords = chordsOf(grid);
    const tonic = parseChord(chords[0]);
    const fifth = (tonic.root + 7) % 12;
    const hasMajorV = chords.some((c) => { const p = parseChord(c); return p && !p.minor && p.root === fifth; });
    return { tonic: tonic.root, full: hasMajorV ? "harmonic" : "natural", chords, fifthName: EN[fifth] };
  }

  // ---------- SVG : diagramme d'accord (forme ouverte si elle existe, sinon barré) ----------
  const OPEN = {
    "0:0": [-1, 3, 2, 0, 1, 0], "2:0": [-1, -1, 0, 2, 3, 2], "2:1": [-1, -1, 0, 2, 3, 1],
    "4:0": [0, 2, 2, 1, 0, 0], "4:1": [0, 2, 2, 0, 0, 0], "7:0": [3, 2, 0, 0, 0, 3],
    "9:0": [-1, 0, 2, 2, 2, 0], "9:1": [-1, 0, 2, 2, 1, 0],
  };
  const isOpen = (root, minor) => !!OPEN[mod(root) + ":" + (minor ? 1 : 0)];
  function shapeFor(root, minor) {
    const k = mod(root) + ":" + (minor ? 1 : 0);
    if (OPEN[k]) return { frets: OPEN[k] };
    const fE = mod(root - 4) || 12, fA = mod(root - 9) || 12;
    if (fE <= fA) {
      const f = fE;
      return { frets: minor ? [f, f + 2, f + 2, f, f, f] : [f, f + 2, f + 2, f + 1, f, f], barre: { fret: f, from: 0, to: 5 } };
    }
    const f = fA;
    return { frets: minor ? [-1, f, f + 2, f + 2, f + 1, f] : [-1, f, f + 2, f + 2, f + 2, f], barre: { fret: f, from: 1, to: 5 } };
  }
  // name : accord de la grille ; shapeShift : décalage de la forme jouée ; soundShift : décalage du son (affiché si ≠ forme)
  function chordSVG(name, shapeShift, soundShift) {
    const c = parseChord(name);
    const W = 84, H = 112, x0 = 16, sx = 11, y0 = 32, fy = 15;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Accord ${esc(chordLabel(name, shapeShift))}">`;
    s += `<text x="${W / 2}" y="14" text-anchor="middle" font-size="14" font-weight="700" fill="#2B1B0E">${esc(chordLabel(name, shapeShift))}</text>`;
    if (!c) return s + `<text x="${W / 2}" y="60" text-anchor="middle" font-size="11" fill="#6B5236">?</text></svg>`;
    const sh = shapeFor(c.root + shapeShift, c.minor);
    const played = sh.frets.filter((f) => f > 0);
    const minF = played.length ? Math.min(...played) : 1, maxF = played.length ? Math.max(...played) : 1;
    const base = maxF > 4 ? minF : 1;
    for (let i = 0; i < 6; i++) s += `<line x1="${x0 + i * sx}" y1="${y0}" x2="${x0 + i * sx}" y2="${y0 + 4 * fy}" stroke="#6B5236"/>`;
    for (let j = 0; j <= 4; j++) s += `<line x1="${x0}" y1="${y0 + j * fy}" x2="${x0 + 5 * sx}" y2="${y0 + j * fy}" stroke="#6B5236" stroke-width="${j === 0 && base === 1 ? 3 : 1}"/>`;
    if (base > 1) s += `<text x="${x0 - 4}" y="${y0 + fy * 0.5 + 4}" text-anchor="end" font-size="10" fill="#B5530F">${base}</text>`;
    if (sh.barre) {
      const y = y0 + (sh.barre.fret - base + 0.5) * fy;
      s += `<rect x="${x0 + sh.barre.from * sx - 5}" y="${y - 5}" width="${(sh.barre.to - sh.barre.from) * sx + 10}" height="10" rx="5" fill="#E63946"/>`;
    }
    sh.frets.forEach((f, i) => {
      const x = x0 + i * sx;
      if (f === -1) s += `<text x="${x}" y="${y0 - 6}" text-anchor="middle" font-size="9" fill="#6B5236">×</text>`;
      else if (f === 0) s += `<circle cx="${x}" cy="${y0 - 9}" r="3" fill="none" stroke="#6B5236" stroke-width="1.2"/>`;
      else if (!(sh.barre && f === sh.barre.fret)) s += `<circle cx="${x}" cy="${y0 + (f - base + 0.5) * fy}" r="4.6" fill="#E63946"/>`;
    });
    if (soundShift !== null && soundShift !== undefined && soundShift !== shapeShift) s += `<text x="${W / 2}" y="${H - 2}" text-anchor="middle" font-size="10" fill="#B5530F">son : ${esc(chordLabel(name, soundShift))}</text>`;
    return s + `</svg>`;
  }
  // Capo qui donne le plus de formes ouvertes pour la tonalité choisie
  function bestCapo(chords, tr) {
    let best = { capo: 0, n: -1 };
    for (let c = 0; c <= 7; c++) {
      const n = chords.filter((x) => { const p = parseChord(x); return p && isOpen(p.root + tr - c, p.minor); }).length;
      if (n > best.n) best = { capo: c, n };
    }
    return best;
  }

  // ---------- SVG : manche avec la gamme ----------
  const TUNING = [64, 59, 55, 50, 45, 40]; // e B G D A E (haut -> bas, comme une tablature)
  function neckSVG(rootPc, steps, capo) {
    const FRETS = 15, left = 46, fw = 54, top = 26, gap = 26;
    const W = left + FRETS * fw + 16, H = top + 5 * gap + 44;
    const pcs = steps.map((st) => (rootPc + st) % 12);
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gamme sur le manche">`;
    s += `<rect x="${left}" y="${top - 8}" width="${FRETS * fw}" height="${5 * gap + 16}" rx="6" fill="#6B4226"/>`;
    // repères
    [3, 5, 7, 9, 15].forEach((f) => s += `<circle cx="${left + (f - 0.5) * fw}" cy="${top + 2.5 * gap}" r="5" fill="#8A5A35"/>`);
    s += `<circle cx="${left + 11.5 * fw}" cy="${top + 1.5 * gap}" r="5" fill="#8A5A35"/><circle cx="${left + 11.5 * fw}" cy="${top + 3.5 * gap}" r="5" fill="#8A5A35"/>`;
    // frettes
    for (let f = 0; f <= FRETS; f++) {
      const x = left + f * fw;
      s += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + 5 * gap + 8}" stroke="${f === 0 ? "#FFF8EC" : "#C9A27A"}" stroke-width="${f === 0 ? 4 : 1.5}"/>`;
      if (f > 0) s += `<text x="${left + (f - 0.5) * fw}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#5C4630">${f}</text>`;
    }
    // cordes
    const sName = ["e", "B", "G", "D", "A", "E"];
    TUNING.forEach((_, i) => {
      const y = top + i * gap;
      s += `<line x1="${left}" y1="${y}" x2="${left + FRETS * fw}" y2="${y}" stroke="#EADBC0" stroke-width="${0.8 + i * 0.3}"/>`;
      s += `<text x="1" y="${y + 4}" font-size="10" fill="#5C4630">${sName[i]}</text>`;
    });
    // capo
    if (capo > 0) {
      const x = left + (capo - 0.5) * fw;
      s += `<rect x="${x - 7}" y="${top - 14}" width="14" height="${5 * gap + 28}" rx="7" fill="#2B1B0E" opacity=".55"/>`;
      s += `<text x="${x}" y="${top - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="#2B1B0E">CAPO</text>`;
    }
    // notes
    const r = state.fr ? 12 : 10.5, fs = state.fr ? 8.5 : 10;
    TUNING.forEach((open, i) => {
      const y = top + i * gap;
      for (let f = capo; f <= FRETS; f++) {
        const pc = (open + f) % 12;
        const idx = pcs.indexOf(pc);
        if (idx === -1) continue;
        const step = steps[idx];
        const x = f === 0 ? left - 20 : left + (f - 0.5) * fw;
        const fill = step === 0 ? "#E63946" : step === 11 ? "#F7C948" : "#FFF8EC";
        s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
        s += `<text x="${x}" y="${y + fs / 2.8}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#2B1B0E">${keyNote(pc, rootPc, step)}</text>`;
      }
    });
    return s + `</svg>`;
  }

  // ---------- Rendu ----------
  function esc(t) { return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  const PI = () => window.Piano && Piano.isPiano();
  // Accord au piano : l'accord qui sonne (forme + capo / transposition)
  function pianoChord(name, shift) {
    const c = parseChord(name);
    if (!c) return `<svg width="84" height="40"><text x="42" y="24" text-anchor="middle">${esc(name)}</text></svg>`;
    return Piano.chord(c.root + shift, c.minor ? 1 : 0, { label: chordLabel(name, shift), name: (pc) => noteName(pc) });
  }
  function pianoScale(root, steps) {
    const notes = steps.map((st) => ({ c: mod(root + st) * 100, fill: st === 0 ? "#E63946" : st === 11 ? "#F7C948" : "#FFF8EC", label: keyNote(root + st, root, st) }));
    let lo = 60 + mod(root); if (lo >= 67) lo -= 12;
    return Piano.scale(notes, { box: [lo, lo + 12] });
  }
  const trTxt = (t) => (t === 0 ? "tonalité d'origine" : `transposé ${t > 0 ? "+" : "−"}${Math.abs(t)} (${["", "½ ton", "1 ton", "1 ton ½", "2 tons", "2 tons ½", "3 tons"][Math.abs(t)]} plus ${t > 0 ? "haut" : "bas"})`);
  function capoLine(capo, tr) {
    if (PI()) return `<b>Piano</b> · ${trTxt(tr || 0)}. Joue la gamme à la main droite dans l'octave encadrée (autour du Do 4).`;
    return capo
      ? `<b>Capo en case ${capo}</b> · accordage standard (Mi La Ré Sol Si Mi). Les cases avant le capo ne se jouent pas ; les numéros sont ceux du manche.`
      : `<b>Sans capo</b> · accordage standard (Mi La Ré Sol Si Mi).`;
  }
  function scalePanel(song) {
    const [n, , , , grid] = song;
    const a = analyse(grid);
    const capo = PI() ? 0 : state.capo[n] || 0;
    const tr = state.tr[n] || 0;
    const mode = state.mode[n] || "penta";
    const key = mode === "penta" ? "penta" : a.full;
    const sc = SCALES[key];
    const root = mod(a.tonic + tr);
    const notes = sc.steps.map((st) => keyNote(root + st, root, st)).join(" · ");
    const fretOn = (openPc) => { let f = mod(root - openPc); if (f < capo) f += 12; return f; };
    let box = { f: fretOn(4), str: "Mi grave" };
    if (box.f > 9) box = { f: fretOn(9), str: "La" };
    const vName = chordLabel(a.chords.find((c) => { const p = parseChord(c); return p && !p.minor && p.root === mod(a.tonic + 7); }) || a.fifthName, tr);
    const sens = keyNote(root + 11, root, 11);
    const b3 = keyNote(root + 3, root, 3);
    const tonicName = keyNote(root, root, 0);


    const tips = [];
    tips.push(`Tonalité jouée : <b>${tonicName} mineur</b>. Termine tes phrases sur la tonique (en rouge).`);
    if (mode === "penta" && PI()) {
      tips.push(`Main droite : joue la gamme dans l'octave encadrée, en partant du <b>${tonicName}</b> ; main gauche : la basse de chaque accord (sa première note).`);
      if (a.full === "harmonic") tips.push(`Sur l'accord <b>${vName}</b>, ne t'arrête pas sur le ${b3}. Passe en « Complète » pour jouer le ${sens} à la place.`);
      else tips.push(`Sur cette grille, toutes ces notes passent : idéal pour improviser en sécurité.`);
    } else if (mode === "penta") {
      tips.push(`Position conseillée : cases ${box.f} à ${box.f + 3} (tonique sur la corde de ${box.str}, case ${box.f}).`);
      if (a.full === "harmonic") {
        tips.push(`Ça passe sur toute la grille, sauf un piège : sur l'accord <b>${vName}</b>, ne t'arrête pas sur le ${b3}. Passe en « Complète » pour jouer le ${sens} à la place.`);
      } else {
        tips.push(`Sur cette grille, toutes ces notes passent : idéal pour improviser en sécurité.`);
      }
    } else if (a.full === "harmonic") {
      tips.push(`Sur l'accord <b>${vName}</b>, joue le <b>${sens}</b> (en jaune) : c'est la note qui donne la couleur orientale / rai.`);
      tips.push(`Sur les autres accords, évite le ${sens} et préfère la pentatonique.`);
    } else {
      tips.push(`Toutes les notes affichées passent sur toute la grille. Appuie-toi sur les notes des accords pour des phrases plus chantantes.`);
    }

    return `<div class="scale-panel">
      <div class="scale-controls">
        <div class="seg" role="group" aria-label="Gamme">
          <button type="button" data-mode="${n}" data-val="penta" aria-pressed="${mode === "penta"}">Facile</button>
          <button type="button" data-mode="${n}" data-val="full" aria-pressed="${mode === "full"}">Complète</button>
        </div>
      </div>
      <p class="scale-name"><span>${tonicName}</span> – ${sc.label}</p>
      <p class="scale-notes">${notes}</p>
      <p class="capo-line">${capoLine(capo, tr)}</p>
      ${PI() ? `<div class="kbd-wrap">${pianoScale(root, sc.steps)}</div>` : `<div class="neck-wrap">${neckSVG(root, sc.steps, capo)}</div>`}
      <ul class="tips">${tips.map((t) => `<li>${t}</li>`).join("")}</ul>
    </div>`;
  }

  function detail(song) {
    const [n, title, artist, section, grid, rhythm] = song;
    const capo = PI() ? 0 : state.capo[n] || 0;
    const tr = state.tr[n] || 0;
    const open = state.open.has(n);
    const chords = chordsOf(grid);
    const shapeShift = tr - capo;
    const gridOf = (sh) => grid.replace(/[A-G][b#]?m?(?![a-z])/g, (c) => chordLabel(c, sh));
    const gridTxt = gridOf(shapeShift);
    const a0 = analyse(grid);
    let tro = "";
    for (let t = -6; t <= 6; t++) tro += `<option value="${t}"${t === tr ? " selected" : ""}>${t === 0 ? "0 · tonalité d'origine" : `${t > 0 ? "+" : "−"}${Math.abs(t)} · ${["", "½ ton", "1 ton", "1 ton ½", "2 tons", "2 tons ½", "3 tons"][Math.abs(t)]} plus ${t > 0 ? "haut" : "bas"}`}</option>`;
    let co = "";
    for (let c = 0; c <= 7; c++) co += `<option value="${c}"${c === capo ? " selected" : ""}>${c === 0 ? "Sans capo" : "Capo " + c}</option>`;
    const bc = bestCapo(chords, tr);
    const capoTip = !PI() && bc.capo !== capo && bc.n > chords.filter((x) => { const p = parseChord(x); return p && isOpen(p.root + shapeShift, p.minor); }).length
      ? `<button type="button" class="linkish" data-setcapo="${n}" data-val="${bc.capo}">Astuce : ${bc.capo ? "capo " + bc.capo : "sans capo"} → ${bc.n} accord${bc.n > 1 ? "s" : ""} en forme ouverte</button>` : "";
    const keyOf = (t) => noteName(a0.tonic + t) + "m";
    const idx = VISIBLE.findIndex((s) => s[0] === n);
    const prev = VISIBLE[idx - 1], next = VISIBLE[idx + 1];
    return `<div class="sheet-head">
        <span class="big-num">${n}</span>
        <div class="title-wrap">
          <h2 id="sheet-title">${esc(title)}</h2>
          <p class="artist">${artist ? esc(artist) + " · " : ""}${SECTIONS[section]} · ${esc(rhythm)}</p>
        </div>
        <button type="button" class="icon-btn" data-close aria-label="Fermer">✕</button>
      </div>
      <div class="tr-row">
        <label class="tr-sel">Transposer <select data-tr="${n}">${tro}</select></label>
        <label class="tr-sel g-only">Capo <select data-capo="${n}">${co}</select></label>
        <span class="tr-key">Tonalité : <b>${esc(keyOf(0))}</b>${tr ? ` → <b class="tr-new">${esc(keyOf(tr))}</b>` : ""}</span>
      </div>
      <p class="grid-line">${capo ? "Formes à jouer" : "Grille de base"} <b>${esc(gridTxt)}</b>${capo ? ` <span class="capo-tag">capo ${capo}</span>` : ""}${tr ? ` <span class="capo-tag tr-tag">${tr > 0 ? "+" : "−"}${Math.abs(tr)}</span>` : ""}</p>
      ${capo ? `<p class="hint">Son réel : <b>${esc(gridOf(tr))}</b></p>` : ""}
      ${capoTip ? `<p class="hint">${capoTip}</p>` : ""}
      ${PI() ? `<p class="hint">Au piano : main gauche (bleu) = la basse, main droite = l'accord (la fondamentale en rouge). Touche un accord pour l'entendre.</p>` : ""}
      <div class="chords">${chords.map((c) => `<div class="chord">${PI() ? pianoChord(c, tr) : chordSVG(c, shapeShift, tr)}</div>`).join("")}</div>
      <div class="sheet-actions">
        <button type="button" class="btn" data-toggle="${n}" aria-expanded="${open}">${open ? "Masquer la gamme" : "Afficher la gamme / solo"}</button>
        <a class="btn btn-link" href="detect.html?q=${encodeURIComponent((title.replace(/\s*\(medley\)/i, "") + " " + artist).trim())}">Vrais accords (Song Detect) →</a>
      </div>
      ${open ? scalePanel(song) : ""}
      <div class="sheet-nav">
        ${prev ? `<button type="button" class="ghost" data-go="${prev[0]}">← ${prev[0]}. ${esc(prev[1])}</button>` : "<span></span>"}
        ${next ? `<button type="button" class="ghost" data-go="${next[0]}">${next[0]}. ${esc(next[1])} →</button>` : "<span></span>"}
      </div>`;
  }

  function matches(song) {
    const [, title, artist, section] = song;
    if (state.section !== "all" && section !== state.section) return false;
    if (!state.query) return true;
    const q = state.query.toLowerCase();
    return title.toLowerCase().includes(q) || artist.toLowerCase().includes(q) || String(song[0]) === q;
  }

  let VISIBLE = SONGS;
  let current = null;
  const list = document.getElementById("list");
  const sheet = document.getElementById("sheet");
  const sheetBody = document.getElementById("sheet-body");

  function render() {
    VISIBLE = SONGS.filter(matches);
    document.getElementById("count").textContent = `${VISIBLE.length} chanson${VISIBLE.length > 1 ? "s" : ""}`;
    if (!VISIBLE.length) { list.innerHTML = `<p class="empty">Aucune chanson trouvée.</p>`; return; }
    let html = "", last = null;
    VISIBLE.forEach((s) => {
      if (s[3] !== last) {
        if (last !== null) html += `</ol>`;
        html += `<h2 class="section-title">${SECTIONS[s[3]]}</h2><ol class="rows">`;
        last = s[3];
      }
      html += `<li><button type="button" class="row" data-open="${s[0]}">
        <span class="row-n">${s[0]}</span>
        <span class="row-t">${esc(s[1])}${s[2] ? `<small>${esc(s[2])}</small>` : ""}</span>
        <span class="row-k">${esc(s[5])}</span>
      </button></li>`;
    });
    list.innerHTML = html + `</ol>`;
  }

  function openSong(n, push) {
    const song = SONGS.find((s) => s[0] === n);
    if (!song) return;
    current = n;
    sheetBody.innerHTML = detail(song);
    if (!sheet.classList.contains("on")) {
      sheet.classList.add("on");
      document.body.classList.add("locked");
    }
    sheetBody.scrollTop = 0;
    if (push !== false && location.hash !== "#chanson-" + n) history.replaceState(null, "", "#chanson-" + n);
    sheetBody.querySelector("[data-close]").focus({ preventScroll: true });
  }
  function closeSong() {
    if (!sheet.classList.contains("on")) return;
    sheet.classList.remove("on");
    document.body.classList.remove("locked");
    const back = list.querySelector(`[data-open="${current}"]`);
    current = null;
    history.replaceState(null, "", location.pathname + location.search);
    if (back) back.focus({ preventScroll: true });
  }
  function refresh() { if (current) { const top = sheetBody.scrollTop; sheetBody.innerHTML = detail(SONGS.find((s) => s[0] === current)); sheetBody.scrollTop = top; } }

  // ---------- Interactions ----------
  const chips = document.getElementById("chips");
  chips.innerHTML = [["all", "Tout"], ...Object.entries(SECTIONS)]
    .map(([k, v]) => `<button type="button" class="chip" data-section="${k}" aria-pressed="${k === "all"}">${v}</button>`).join("");
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("[data-section]");
    if (!b) return;
    state.section = b.dataset.section;
    chips.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b));
    render();
  });
  document.getElementById("search").addEventListener("input", (e) => { state.query = e.target.value.trim(); render(); });
  document.getElementById("notation").addEventListener("change", (e) => { state.fr = e.target.checked; refresh(); });

  list.addEventListener("click", (e) => {
    const r = e.target.closest("[data-open]");
    if (r) openSong(+r.dataset.open);
  });
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet || e.target.closest("[data-close]")) return closeSong();
    const t = e.target.closest("[data-toggle]");
    if (t) { const n = +t.dataset.toggle; state.open.has(n) ? state.open.delete(n) : state.open.add(n); refresh(); return; }
    const sc = e.target.closest("[data-setcapo]");
    if (sc) { state.capo[+sc.dataset.setcapo] = +sc.dataset.val; refresh(); return; }
    const m = e.target.closest("[data-mode]");
    if (m) { state.mode[+m.dataset.mode] = m.dataset.val; refresh(); return; }
    const g = e.target.closest("[data-go]");
    if (g) openSong(+g.dataset.go);
  });
  sheet.addEventListener("change", (e) => {
    const c = e.target.closest("[data-capo]");
    if (c) { state.capo[+c.dataset.capo] = +c.value; refresh(); }
    const t = e.target.closest("[data-tr]");
    if (t) { state.tr[+t.dataset.tr] = +t.value; refresh(); }
  });
  document.addEventListener("keydown", (e) => {
    if (!current) return;
    if (e.key === "Escape") closeSong();
    const idx = VISIBLE.findIndex((s) => s[0] === current);
    if (e.key === "ArrowRight" && VISIBLE[idx + 1] && !e.target.closest("select")) openSong(VISIBLE[idx + 1][0]);
    if (e.key === "ArrowLeft" && VISIBLE[idx - 1] && !e.target.closest("select")) openSong(VISIBLE[idx - 1][0]);
  });
  function fromHash() {
    const m = /^#chanson-(\d+)$/.exec(location.hash);
    if (m) openSong(+m[1], false); else closeSong();
  }
  window.addEventListener("hashchange", fromHash);

  if (window.Piano) Piano.onChange(refresh);
  render();
  fromHash();
})();
