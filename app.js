(() => {
  "use strict";

  // ---------- Notes ----------
  const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
  const FR = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"];
  const PC = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

  // Formes d'accords ouvertes (corde grave -> aiguë), -1 = non jouée
  const SHAPES = {
    Am: { frets: [-1, 0, 2, 2, 1, 0] },
    Dm: { frets: [-1, -1, 0, 2, 3, 1] },
    E:  { frets: [0, 2, 2, 1, 0, 0] },
    G:  { frets: [3, 2, 0, 0, 0, 3] },
    C:  { frets: [-1, 3, 2, 0, 1, 0] },
    F:  { frets: [1, 3, 3, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
    Bb: { frets: [-1, 1, 3, 3, 3, 1], barre: { fret: 1, from: 1, to: 5 } },
    A:  { frets: [-1, 0, 2, 2, 2, 0] },
  };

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
    capo: {},   // n -> capo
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
    const root = noteName(c.root + shift);
    if (state.fr) return root + (c.minor ? "m" : "");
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

  // ---------- SVG : diagramme d'accord ----------
  function chordSVG(shapeName, shift) {
    const shape = SHAPES[shapeName];
    const W = 84, H = 104, x0 = 14, sx = 11.2, y0 = 26, fy = 15;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Accord ${shapeName}">`;
    s += `<text x="${W / 2}" y="13" text-anchor="middle" font-size="13" font-weight="700" fill="#EDEFE6">${chordLabel(shapeName, 0)}</text>`;
    if (!shape) return s + `<text x="${W / 2}" y="60" text-anchor="middle" font-size="11" fill="#9FB8A6">?</text></svg>`;
    // cordes et frettes
    for (let i = 0; i < 6; i++) s += `<line x1="${x0 + i * sx}" y1="${y0}" x2="${x0 + i * sx}" y2="${y0 + 4 * fy}" stroke="#9FB8A6" stroke-width="1"/>`;
    for (let j = 0; j <= 4; j++) s += `<line x1="${x0}" y1="${y0 + j * fy}" x2="${x0 + 5 * sx}" y2="${y0 + j * fy}" stroke="#9FB8A6" stroke-width="${j === 0 ? 3 : 1}"/>`;
    if (shape.barre) {
      const b = shape.barre, y = y0 + (b.fret - 0.5) * fy;
      s += `<rect x="${x0 + b.from * sx - 5}" y="${y - 5}" width="${(b.to - b.from) * sx + 10}" height="10" rx="5" fill="#3BB143"/>`;
    }
    shape.frets.forEach((f, i) => {
      const x = x0 + i * sx;
      if (f === -1) s += `<text x="${x}" y="${y0 - 5}" text-anchor="middle" font-size="9" fill="#9FB8A6">×</text>`;
      else if (f === 0) s += `<circle cx="${x}" cy="${y0 - 8}" r="3" fill="none" stroke="#9FB8A6" stroke-width="1.2"/>`;
      else if (!(shape.barre && f === shape.barre.fret)) s += `<circle cx="${x}" cy="${y0 + (f - 0.5) * fy}" r="4.6" fill="#3BB143"/>`;
    });
    if (shift) s += `<text x="${W / 2}" y="${H - 2}" text-anchor="middle" font-size="10" fill="#F2C230">son : ${chordLabel(shapeName, shift)}</text>`;
    return s + `</svg>`;
  }

  // ---------- SVG : manche avec la gamme ----------
  const TUNING = [64, 59, 55, 50, 45, 40]; // e B G D A E (haut -> bas, comme une tablature)
  function neckSVG(rootPc, steps, capo) {
    const FRETS = 15, left = 46, fw = 54, top = 26, gap = 26;
    const W = left + FRETS * fw + 16, H = top + 5 * gap + 44;
    const pcs = steps.map((st) => (rootPc + st) % 12);
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gamme sur le manche">`;
    s += `<rect x="${left}" y="${top - 8}" width="${FRETS * fw}" height="${5 * gap + 16}" rx="6" fill="#10251A"/>`;
    // repères
    [3, 5, 7, 9, 15].forEach((f) => s += `<circle cx="${left + (f - 0.5) * fw}" cy="${top + 2.5 * gap}" r="5" fill="#23442F"/>`);
    s += `<circle cx="${left + 11.5 * fw}" cy="${top + 1.5 * gap}" r="5" fill="#23442F"/><circle cx="${left + 11.5 * fw}" cy="${top + 3.5 * gap}" r="5" fill="#23442F"/>`;
    // frettes
    for (let f = 0; f <= FRETS; f++) {
      const x = left + f * fw;
      s += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + 5 * gap + 8}" stroke="${f === 0 ? "#EDEFE6" : "#4E7A5D"}" stroke-width="${f === 0 ? 4 : 1.5}"/>`;
      if (f > 0) s += `<text x="${left + (f - 0.5) * fw}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#9FB8A6">${f}</text>`;
    }
    // cordes
    const sName = ["e", "B", "G", "D", "A", "E"];
    TUNING.forEach((_, i) => {
      const y = top + i * gap;
      s += `<line x1="${left}" y1="${y}" x2="${left + FRETS * fw}" y2="${y}" stroke="#9FB8A6" stroke-width="${0.8 + i * 0.3}"/>`;
      s += `<text x="1" y="${y + 4}" font-size="10" fill="#4E7A5D">${sName[i]}</text>`;
    });
    // capo
    if (capo > 0) {
      const x = left + (capo - 0.5) * fw;
      s += `<rect x="${x - 7}" y="${top - 14}" width="14" height="${5 * gap + 28}" rx="7" fill="#E8E3D3" opacity=".35"/>`;
      s += `<text x="${x}" y="${top - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="#E8E3D3">CAPO</text>`;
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
        const fill = step === 0 ? "#3BB143" : step === 11 ? "#F2C230" : "#EDEFE6";
        s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
        s += `<text x="${x}" y="${y + fs / 2.8}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#08130D">${keyNote(pc, rootPc, step)}</text>`;
      }
    });
    return s + `</svg>`;
  }

  // ---------- Rendu ----------
  function esc(t) { return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  function scalePanel(song) {
    const [n, , , , grid] = song;
    const a = analyse(grid);
    const capo = state.capo[n] || 0;
    const mode = state.mode[n] || "penta";
    const key = mode === "penta" ? "penta" : a.full;
    const sc = SCALES[key];
    const root = (a.tonic + capo) % 12;
    const notes = sc.steps.map((st) => keyNote(root + st, root, st)).join(" · ");
    const fretOn = (openPc) => { let f = mod(root - openPc); if (f < capo) f += 12; return f; };
    let box = { f: fretOn(4), str: "Mi grave" };
    if (box.f > 9) box = { f: fretOn(9), str: "La" };
    const vName = chordLabel(a.chords.find((c) => { const p = parseChord(c); return p && !p.minor && p.root === mod(a.tonic + 7); }) || a.fifthName, capo);
    const sens = keyNote(root + 11, root, 11);
    const b3 = keyNote(root + 3, root, 3);
    const tonicName = keyNote(root, root, 0);

    let opts = "";
    for (let c = 0; c <= 7; c++) opts += `<option value="${c}"${c === capo ? " selected" : ""}>${c === 0 ? "Sans capo" : "Capo " + c}</option>`;

    const tips = [];
    tips.push(`Tonalité jouée : <b>${tonicName} mineur</b>. Termine tes phrases sur la tonique (en vert).`);
    if (mode === "penta") {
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
        <label>Capo <select data-capo="${n}">${opts}</select></label>
        <div class="seg" role="group" aria-label="Gamme">
          <button type="button" data-mode="${n}" data-val="penta" aria-pressed="${mode === "penta"}">Facile</button>
          <button type="button" data-mode="${n}" data-val="full" aria-pressed="${mode === "full"}">Complète</button>
        </div>
      </div>
      <p class="scale-name"><span>${tonicName}</span> – ${sc.label}</p>
      <p class="scale-notes">${notes}</p>
      <div class="neck-wrap">${neckSVG(root, sc.steps, capo)}</div>
      <ul class="tips">${tips.map((t) => `<li>${t}</li>`).join("")}</ul>
    </div>`;
  }

  function detail(song) {
    const [n, title, artist, section, grid, rhythm] = song;
    const capo = state.capo[n] || 0;
    const open = state.open.has(n);
    const chords = chordsOf(grid);
    const gridTxt = grid.replace(/[A-G][b#]?m?(?![a-z])/g, (c) => chordLabel(c, 0));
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
      <p class="grid-line">Grille de base <b>${esc(gridTxt)}</b>${capo ? ` <span class="capo-tag">capo ${capo}</span>` : ""}</p>
      <div class="chords">${chords.map((c) => `<div class="chord">${chordSVG(c, capo)}</div>`).join("")}</div>
      <button type="button" class="btn" data-toggle="${n}" aria-expanded="${open}">${open ? "Masquer la gamme" : "Afficher la gamme / solo"}</button>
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
    const m = e.target.closest("[data-mode]");
    if (m) { state.mode[+m.dataset.mode] = m.dataset.val; refresh(); return; }
    const g = e.target.closest("[data-go]");
    if (g) openSong(+g.dataset.go);
  });
  sheet.addEventListener("change", (e) => {
    const c = e.target.closest("[data-capo]");
    if (c) { state.capo[+c.dataset.capo] = +c.value; refresh(); }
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

  render();
  fromHash();

  // ---------- Fumée (canvas) ----------
  const cv = document.getElementById("smoke");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (cv && cv.getContext) {
    const ctx = cv.getContext("2d");
    let W = 0, H = 0;
    const puff = document.createElement("canvas");
    puff.width = puff.height = 256;
    const pc = puff.getContext("2d");
    const g = pc.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(210,235,215,0.55)");
    g.addColorStop(0.4, "rgba(150,200,160,0.22)");
    g.addColorStop(1, "rgba(120,180,130,0)");
    pc.fillStyle = g; pc.fillRect(0, 0, 256, 256);
    const parts = [];
    function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
    function spawn(initial) {
      return {
        x: Math.random() * W, y: initial ? Math.random() * H : H + 150,
        r: 160 + Math.random() * 260, vx: (Math.random() - 0.5) * 0.25, vy: -(0.15 + Math.random() * 0.35),
        a: 0.04 + Math.random() * 0.07, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.002,
        tint: Math.random() < 0.18,
      };
    }
    size(); addEventListener("resize", size);
    const N = innerWidth < 600 ? 14 : 26;
    for (let k = 0; k < N; k++) parts.push(spawn(true));
    function frame() {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y < -p.r) Object.assign(p, spawn(false));
        ctx.save(); ctx.globalAlpha = p.a; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.tint) ctx.filter = "sepia(1) saturate(3) hue-rotate(5deg)";
        ctx.drawImage(puff, -p.r, -p.r, p.r * 2, p.r * 2);
        ctx.restore();
      }
      if (!reduce) requestAnimationFrame(frame);
    }
    frame();
  }
})();
