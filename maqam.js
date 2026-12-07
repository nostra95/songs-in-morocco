(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const mod = (x, n) => ((x % n) + n) % n;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("maqam:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("maqam:" + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } },
  };

  // ---------- Données ----------
  // Ordre d'affichage par famille, qarar traditionnel (en cents depuis Do)
  const FAMILIES = [
    ["Rast", ["rast", "mahur", "suznak"]],
    ["Bayati", ["bayati", "bayati_shuri"]],
    ["Hijaz", ["hijaz", "hijazkar", "hijazkar_kurd"]],
    ["Nahawand", ["nahawand", "nahawand_h"]],
    ["Kurd", ["kurd"]],
    ["Saba", ["saba"]],
    ["Sikah", ["sikah", "huzam"]],
    ["Ajam", ["ajam", "jiharkah"]],
    ["Nikriz", ["nikriz", "nawa_athar", "athar_kurd"]],
  ];
  const HOME = { rast: 0, mahur: 0, suznak: 0, bayati: 200, bayati_shuri: 200, hijaz: 200, hijazkar: 0, hijazkar_kurd: 0,
    nahawand: 0, nahawand_h: 0, kurd: 200, saba: 200, sikah: 350, huzam: 350, ajam: 1000, jiharkah: 500, nikriz: 0, nawa_athar: 0, athar_kurd: 0 };
  const ROOTS = [0, 100, 200, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1050, 1100];
  const AR_JINS = { Rast: "راست", Bayati: "بياتي", Hijaz: "حجاز", Nahawand: "نهاوند", Kurd: "كرد", Saba: "صبا", Sikah: "سيكاه", Ajam: "عجم", Nikriz: "نكريز" };
  const TIPS = {
    rast: "Base majeure, mais la 3ce et la 7e sont des demi-bémols : joue la case du dessous et tire d'un quart (↑). Très présent dans le chaâbi et la musique andalouse.",
    mahur: "Comme Rast en bas, mais avec une vraie 7e majeure en haut : plus brillant, presque comme une gamme majeure.",
    suznak: "Rast en bas, Hijaz en haut : la 6te mineure et la 7e majeure donnent une montée très orientale.",
    bayati: "Base mineure, mais la 2de est un demi-bémol : joue la case de la 2de mineure et tire d'un quart (↑). C'est le maqam le plus chanté dans le monde arabe.",
    bayati_shuri: "Bayati en bas, Hijaz posé sur la 4te : la 5te est abaissée, très émouvant.",
    hijaz: "Sans quart de ton : c'est le mode phrygien dominant (5e mode de la mineure harmonique). La couleur rai et orientale classique à la guitare.",
    hijazkar: "Sans quart de ton : gamme « double harmonique » (2de mineure, 3ce majeure, 6te mineure, 7e majeure). Deux jins Hijaz l'un sur l'autre.",
    hijazkar_kurd: "Sans quart de ton : Kurd en bas, Hijaz en haut. Sombre puis très oriental.",
    nahawand: "Sans quart de ton : la gamme mineure naturelle. La pentatonique mineure passe toujours dessus.",
    nahawand_h: "Sans quart de ton : la mineure harmonique. La 7e majeure (sensible) mène au qarar, comme dans beaucoup de chansons de ta setlist.",
    kurd: "Sans quart de ton : le mode phrygien (mineur avec 2de mineure). Sombre et intime.",
    saba: "2de demi-bémol (↑) et 4te diminuée : très expressif et triste. Reste près du qarar, c'est un maqam qui monte peu.",
    sikah: "Le qarar lui-même est un quart de ton : tire la corde (↑) sur chaque note jaune, qarar compris.",
    huzam: "Sikah en bas puis Hijaz : un des maqamat les plus colorés, difficile mais très beau à la guitare avec les tirés.",
    ajam: "Sans quart de ton : la gamme majeure. La pentatonique majeure passe toujours dessus.",
    jiharkah: "Ajam en bas, mais la 7e est un demi-bémol (↑) : un majeur « oriental ».",
    nikriz: "Sans quart de ton : 3ce mineure puis 4te augmentée. Très présent dans la musique populaire.",
    nawa_athar: "Sans quart de ton : Nikriz en bas, Hijaz en haut. Deux secondes augmentées, très oriental.",
    athar_kurd: "Sans quart de ton : Kurd sur le qarar puis 4te augmentée : dramatique.",
  };

  // ---------- Réglages ----------
  const st = {
    mq: store.get("mq", "hijaz"),
    root: store.get("root", 900),
    capo: store.get("capo", 0),
    pos: store.get("pos", "all"),
    fr: store.get("fr", false),
  };
  if (!SD.MAQAMAT[st.mq]) st.mq = "hijaz";
  $("notation").checked = st.fr;
  const save = () => Object.entries(st).forEach(([k, v]) => store.set(k, v));

  const NM = (n) => (st.fr ? n.fr : n.west);
  const rootName = (c) => NM(SD.noteName(c));

  $("mq").innerHTML = FAMILIES.map(([fam, keys]) => `<optgroup label="${esc(fam)}">${keys.map((k) => {
    const [ar, lat] = SD.MAQAMAT[k];
    return `<option value="${k}">${esc(lat)} · ${esc(ar)}</option>`;
  }).join("")}</optgroup>`).join("");
  function fillRoots() {
    $("root").innerHTML = ROOTS.map((c) => `<option value="${c}">${esc(rootName(c))}${c % 100 ? " (quart de ton)" : ""}${HOME[st.mq] === c ? " · traditionnel" : ""}</option>`).join("");
    $("root").value = st.root;
  }
  let capoOpts = "";
  for (let c = 0; c <= 7; c++) capoOpts += `<option value="${c}">${c === 0 ? "Sans capo (standard)" : "Capo case " + c}</option>`;
  $("capo").innerHTML = capoOpts;

  $("mq").addEventListener("change", (e) => { st.mq = e.target.value; st.root = HOME[st.mq]; save(); render(); });
  $("root").addEventListener("change", (e) => { st.root = +e.target.value; save(); render(); });
  $("capo").addEventListener("change", (e) => { st.capo = +e.target.value; save(); render(); });
  document.querySelectorAll("[data-pos]").forEach((b) => b.addEventListener("click", () => { st.pos = b.dataset.pos; save(); render(); }));
  $("notation").addEventListener("change", (e) => { st.fr = e.target.checked; save(); render(); });

  // ---------- Calculs ----------
  function scale() {
    const [ar, lat, degs] = SD.MAQAMAT[st.mq];
    const letter = "CDEFGAB".indexOf(SD.noteName(st.root).west[0]);
    const notes = degs.concat([1200]).map((d, i) => ({ d, c: st.root + d, note: SD.spelled(st.root + d, letter + i) }));
    return { ar, lat, degs, notes };
  }
  // Ajnas de chaque maqam (jins du bas / jins du haut et son degré de départ)
  const AJ = {
    rast: ["Rast", "Rast", 5], mahur: ["Rast", "Ajam", 5], suznak: ["Rast", "Hijaz", 5],
    bayati: ["Bayati", "Nahawand", 4], bayati_shuri: ["Bayati", "Hijaz", 4],
    hijaz: ["Hijaz", "Nahawand", 4], hijazkar: ["Hijaz", "Hijaz", 5], hijazkar_kurd: ["Kurd", "Hijaz", 5],
    nahawand: ["Nahawand", "Kurd", 5], nahawand_h: ["Nahawand", "Hijaz", 5], kurd: ["Kurd", "Nahawand", 4],
    saba: ["Saba", "Hijaz", 3], sikah: ["Sikah", "Rast", 3], huzam: ["Sikah", "Hijaz", 3],
    ajam: ["Ajam", "Ajam", 5], jiharkah: ["Ajam", "Rast", 5],
    nikriz: ["Nikriz", "Nahawand", 5], nawa_athar: ["Nikriz", "Hijaz", 5], athar_kurd: ["Nikriz", "Hijaz", 5],
  };
  function ajnas() { const a = AJ[st.mq]; return { low: a[0], up: a[1], at: a[2] - 1 }; }
  const stepTxt = (c) => ({ 50: "¼", 100: "½", 150: "¾", 200: "1", 250: "1¼", 300: "1½" }[c] || (c / 200).toFixed(2));

  // Position du qarar : 5 cases autour du qarar sur la corde de Mi grave (ou de La)
  function boxRange() {
    const fretOn = (open) => { let f = mod(Math.floor(mod(st.root, 1200) / 100) - open, 12); while (f < st.capo) f += 12; return f; };
    let f = fretOn(4), str = "Mi grave";
    if (f > 9) { f = fretOn(9); str = "La"; }
    return { from: Math.max(st.capo, f - 1), to: f + 4, f, str };
  }

  // ---------- Manche ----------
  const TUNING = [64, 59, 55, 50, 45, 40]; // e B G D A E
  function neck(sc) {
    const FRETS = 15, left = 46, fw = 54, top = 26, gap = 26;
    const W = left + FRETS * fw + 16, H = top + 5 * gap + 44;
    const box = st.pos === "box" ? boxRange() : null;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notes du maqam sur le manche">`;
    s += `<rect x="${left}" y="${top - 8}" width="${FRETS * fw}" height="${5 * gap + 16}" rx="6" fill="#6B4226"/>`;
    if (box) {
      const x1 = box.from === 0 ? left - 34 : left + (box.from - 1) * fw, x2 = left + box.to * fw;
      s += `<rect x="${x1}" y="${top - 14}" width="${x2 - x1}" height="${5 * gap + 28}" rx="10" fill="none" stroke="#F7C948" stroke-width="4" stroke-dasharray="8 5"/>`;
    }
    [3, 5, 7, 9, 15].forEach((f) => (s += `<circle cx="${left + (f - 0.5) * fw}" cy="${top + 2.5 * gap}" r="5" fill="#8A5A35"/>`));
    s += `<circle cx="${left + 11.5 * fw}" cy="${top + 1.5 * gap}" r="5" fill="#8A5A35"/><circle cx="${left + 11.5 * fw}" cy="${top + 3.5 * gap}" r="5" fill="#8A5A35"/>`;
    for (let f = 0; f <= FRETS; f++) {
      const x = left + f * fw;
      s += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + 5 * gap + 8}" stroke="${f === 0 ? "#FFF8EC" : "#C9A27A"}" stroke-width="${f === 0 ? 4 : 1.5}"/>`;
      if (f > 0) s += `<text x="${left + (f - 0.5) * fw}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#5C4630">${f}</text>`;
    }
    ["e", "B", "G", "D", "A", "E"].forEach((n, i) => {
      const y = top + i * gap;
      s += `<line x1="${left}" y1="${y}" x2="${left + FRETS * fw}" y2="${y}" stroke="#EADBC0" stroke-width="${0.8 + i * 0.3}"/>`;
      s += `<text x="1" y="${y + 4}" font-size="10" fill="#5C4630">${n}</text>`;
    });
    if (st.capo > 0) {
      const cx = left + (st.capo - 0.5) * fw;
      s += `<rect x="${cx - 7}" y="${top - 14}" width="14" height="${5 * gap + 28}" rx="7" fill="#2B1B0E" opacity=".55"/>`;
      s += `<text x="${cx}" y="${top - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="#2B1B0E">CAPO</text>`;
    }
    const deg = sc.notes.slice(0, 7).map((n, i) => ({ c: mod(n.c, 1200), note: n.note, i }));
    TUNING.forEach((open, si) => {
      const y = top + si * gap;
      for (let f = st.capo; f <= FRETS; f++) {
        const c = mod((open + f) * 100, 1200);
        for (const d of deg) {
          const quarter = mod(d.c, 100) === 50;
          if ((quarter ? mod(d.c - 50, 1200) : d.c) !== c) continue;
          const x = f === 0 ? left - 20 : left + (f - 0.5) * fw;
          const fill = d.i === 0 ? "#E63946" : quarter ? "#F7C948" : "#FFF8EC";
          const dim = box && (f < box.from || f > box.to) ? .28 : 1;
          const label = NM(d.note).replace("½♭", "").replace("½♯", "");
          const midi = open + f + (quarter ? .5 : 0);
          s += `<g class="nt" data-m="${midi}" opacity="${dim}" tabindex="0" role="button" aria-label="${esc(NM(d.note))}, corde ${["e", "B", "G", "D", "A", "E"][si]}, case ${f}">`;
          s += `<circle cx="${x}" cy="${y}" r="11" fill="${fill}" stroke="#2B1B0E" stroke-width="1"/>`;
          s += `<text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="${label.length > 3 ? 7.5 : 9.5}" font-weight="700" fill="#2B1B0E">${esc(label)}</text>`;
          if (quarter) s += `<text x="${x + 13}" y="${y - 6}" font-size="11" font-weight="700" fill="#F7C948">↑</text>`;
          s += `</g>`;
        }
      }
    });
    return s + "</svg>";
  }

  // ---------- Rendu ----------
  function render() {
    $("mq").value = st.mq;
    fillRoots();
    $("capo").value = st.capo;
    document.querySelectorAll("[data-pos]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pos === st.pos));
    const sc = scale(), aj = ajnas();
    const q = sc.notes[0].note;
    $("mq-title").innerHTML = `<span lang="ar" dir="rtl">${esc(sc.ar)}</span> ${esc(sc.lat)} <small>sur ${esc(NM(q))}</small>`;
    $("root-hint").textContent = HOME[st.mq] === st.root ? `Qarar traditionnel du ${sc.lat} : ${NM(q)}.` : `Qarar traditionnel du ${sc.lat} : ${rootName(HOME[st.mq])}. Ici transposé sur ${NM(q)}.`;
    $("ajnas").innerHTML = [aj.low ? `Jins du bas : <b>${aj.low}</b> <span lang="ar">${AR_JINS[aj.low]}</span>` : "",
      aj.up ? `Jins du haut : <b>${aj.up}</b> <span lang="ar">${AR_JINS[aj.up]}</span> sur le ${aj.at + 1}e degré` : ""].filter(Boolean).join(" · ");
    $("degrees").innerHTML = sc.notes.map((n, i) => {
      const quarter = mod(n.c, 100) === 50;
      const step = i ? `<em>+${stepTxt(n.d - sc.notes[i - 1].d)} ton</em>` : `<em>qarar</em>`;
      return `<div class="deg${quarter ? " q" : ""}${i === 0 || i === 7 ? " root" : ""}"><span class="deg-n">${i + 1}</span><b>${esc(NM(n.note))}</b><span lang="ar">${esc(n.note.ar)}</span>${step}</div>`;
    }).join("");
    $("tip").textContent = TIPS[st.mq] || "";
    const box = boxRange();
    $("capo-line").innerHTML = (st.capo ? `<b>Capo en case ${st.capo}</b> · accordage standard (Mi La Ré Sol Si Mi). Les cases avant le capo ne se jouent pas ; les numéros sont ceux du manche.` : `<b>Sans capo</b> · accordage standard (Mi La Ré Sol Si Mi).`)
      + (st.pos === "box" ? ` Position du qarar : cases ${box.from} à ${box.to}, qarar sur la corde de ${box.str} case ${box.f}.` : "");
    $("neck").innerHTML = neck(sc);
  }

  // ---------- Son (oud, comme dans Nabra) ----------
  let ctx = null, nodes = [], timers = [];
  function audio() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const SPEC = [1, .62, .24, .11, .055];
  function pluck(midi, at, dur) {
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, at);
    env.gain.exponentialRampToValueAtTime(.2, at + .015);
    env.gain.exponentialRampToValueAtTime(.05, at + .35);
    env.gain.exponentialRampToValueAtTime(.0008, at + dur);
    env.connect(ctx.destination);
    const f0 = 440 * Math.pow(2, (midi - 69) / 12);
    SPEC.forEach((a, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f0 * (i + 1), at); g.gain.value = a / (1 + i * .22);
      o.connect(g).connect(env); o.start(at); o.stop(at + dur + .05); nodes.push(o);
    });
  }
  function stop() {
    timers.forEach(clearTimeout); timers = [];
    nodes.forEach((o) => { try { o.stop(); } catch (e) { /* déjà arrêté */ } }); nodes = [];
    document.querySelectorAll(".deg.on").forEach((d) => d.classList.remove("on"));
  }
  $("stop").addEventListener("click", stop);
  $("play").addEventListener("click", () => {
    audio(); stop();
    const sc = scale();
    // qarar entre Do3 et Si3 (registre de la guitare)
    let base = 48 + mod(st.root, 1200) / 100;
    if (base >= 60) base -= 12;
    const seq = sc.notes.map((n, i) => ({ m: base + n.d / 100, i }));
    const all = seq.concat(seq.slice(0, -1).reverse());
    const beat = .42;
    all.forEach((n, k) => {
      const at = ctx.currentTime + .1 + k * beat;
      pluck(n.m, at, k === all.length - 1 ? 1.6 : .9);
      timers.push(setTimeout(() => {
        document.querySelectorAll(".deg.on").forEach((d) => d.classList.remove("on"));
        const el = $("degrees").children[n.i]; if (el) el.classList.add("on");
      }, (at - ctx.currentTime) * 1000));
    });
    timers.push(setTimeout(() => document.querySelectorAll(".deg.on").forEach((d) => d.classList.remove("on")), (all.length * beat + 1.2) * 1000));
  });
  function playNote(g) { audio(); pluck(+g.dataset.m, ctx.currentTime + .02, 1.1); }
  $("neck").addEventListener("click", (e) => { const g = e.target.closest(".nt"); if (g) playNote(g); });
  $("neck").addEventListener("keydown", (e) => { const g = e.target.closest(".nt"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); playNote(g); } });

  render();
})();
