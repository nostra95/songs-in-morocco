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

  // ---------- Maqamat ----------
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
  const AR_JINS = { Rast: "راست", Bayati: "بياتي", Hijaz: "حجاز", Nahawand: "نهاوند", Kurd: "كرد", Saba: "صبا", Sikah: "سيكاه", Ajam: "عجم", Nikriz: "نكريز" };
  const AJ = {
    rast: ["Rast", "Rast", 5], mahur: ["Rast", "Ajam", 5], suznak: ["Rast", "Hijaz", 5],
    bayati: ["Bayati", "Nahawand", 4], bayati_shuri: ["Bayati", "Hijaz", 4],
    hijaz: ["Hijaz", "Nahawand", 4], hijazkar: ["Hijaz", "Hijaz", 5], hijazkar_kurd: ["Kurd", "Hijaz", 5],
    nahawand: ["Nahawand", "Kurd", 5], nahawand_h: ["Nahawand", "Hijaz", 5], kurd: ["Kurd", "Nahawand", 4],
    saba: ["Saba", "Hijaz", 3], sikah: ["Sikah", "Rast", 3], huzam: ["Sikah", "Hijaz", 3],
    ajam: ["Ajam", "Ajam", 5], jiharkah: ["Ajam", "Rast", 5],
    nikriz: ["Nikriz", "Nahawand", 5], nawa_athar: ["Nikriz", "Hijaz", 5], athar_kurd: ["Nikriz", "Hijaz", 5],
  };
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

  // ---------- Gammes guitare ----------
  // [nom, degrés en cents, lettres (pour l'orthographe), maqam équivalent, conseil]
  // [nom, degrés en cents, lettres (orthographe), maqam lié, lien ("=" mêmes notes, "⊂" contenue dans, "≈" le plus proche), conseil]
  const GUITAR = {
    g_penta_min: ["Pentatonique mineure", [0, 300, 500, 700, 1000], [0, 2, 3, 4, 6], "nahawand", "⊂", "5 notes, aucune fausse note sur une grille mineure : la base de toute improvisation. Ses notes sont toutes dans Nahawand et dans Kurd : elle passe sur ces deux maqamat. Apprends les 5 positions une par une."],
    g_penta_maj: ["Pentatonique majeure", [0, 200, 400, 700, 900], [0, 1, 2, 4, 5], "ajam", "⊂", "La version majeure : joyeuse et sans risque sur une grille majeure. Ses notes sont toutes dans Ajam. Mêmes formes que la pentatonique mineure, décalées de 3 cases."],
    g_blues: ["Blues", [0, 300, 500, 600, 700, 1000], [0, 2, 3, 4, 4, 6], "nahawand", "≈", "La pentatonique mineure + la « blue note » (la quinte diminuée, en passage). Proche de Nahawand, avec une note de passage en plus. Glisse dessus, ne t'y arrête pas."],
    g_minor: ["Mineure naturelle (éolien)", [0, 200, 300, 500, 700, 800, 1000], [0, 1, 2, 3, 4, 5, 6], "nahawand", "=", "La gamme mineure de base."],
    g_harm: ["Mineure harmonique", [0, 200, 300, 500, 700, 800, 1100], [0, 1, 2, 3, 4, 5, 6], "nahawand_h", "=", "La 7e majeure (sensible) crée l'écart oriental entre la 6te et la 7e. C'est la gamme du rai et de la plupart des grilles Am – Dm – E de ta setlist."],
    g_mel: ["Mineure mélodique", [0, 200, 300, 500, 700, 900, 1100], [0, 1, 2, 3, 4, 5, 6], "nahawand", "≈", "Mineure avec 6te et 7e majeures : plus jazz, très lisse en montée. Le plus proche en maqam : Nahawand en montée."],
    g_phrdom: ["Phrygien dominant", [0, 100, 400, 500, 700, 800, 1000], [0, 1, 2, 3, 4, 5, 6], "hijaz", "=", "Le 5e mode de la mineure harmonique : sur l'accord E d'une grille en La mineur, joue cette gamme depuis Mi."],
    g_major: ["Majeure (ionien)", [0, 200, 400, 500, 700, 900, 1100], [0, 1, 2, 3, 4, 5, 6], "ajam", "=", "La gamme majeure."],
    g_dorian: ["Dorien", [0, 200, 300, 500, 700, 900, 1000], [0, 1, 2, 3, 4, 5, 6], "bayati", "≈", "Mineur avec une 6te majeure : plus lumineux que la mineure naturelle. Le plus proche en maqam : Bayati (la famille Husseini), qui a la même allure mais avec des quarts de ton."],
    g_phryg: ["Phrygien", [0, 100, 300, 500, 700, 800, 1000], [0, 1, 2, 3, 4, 5, 6], "kurd", "=", "Mineur avec une 2de mineure : sombre, couleur flamenco."],
    g_mixo: ["Mixolydien", [0, 200, 400, 500, 700, 900, 1000], [0, 1, 2, 3, 4, 5, 6], "rast", "≈", "Majeur avec une 7e mineure. C'est Rast sans ses quarts de ton : la version « guitare » de Rast."],
    g_dblharm: ["Double harmonique", [0, 100, 400, 500, 700, 800, 1100], [0, 1, 2, 3, 4, 5, 6], "hijazkar", "=", "Deux secondes augmentées : la gamme la plus « orientale » de la guitare."],
  };
  const LINK = { "=": "Mêmes notes que le maqam", "⊂": "Toutes ses notes sont dans le maqam", "≈": "Le plus proche en maqam" };
  const GHOME = { g_major: 0, g_penta_maj: 0, g_mixo: 700 };

  // ---------- Enchaînements (racine en cents depuis le qarar, qualité) ----------
  // qualités : 0 majeur, 1 mineur, 2 septième, 3 diminué, 4 quinte (power chord), 5 bourdon
  const PROGS = {
    rast: [[[0, 4], [500, 0], [700, 0], [0, 4]], [[0, 4], [500, 0], [0, 4]]],
    mahur: [[[0, 4], [500, 0], [700, 0], [0, 4]], [[0, 4], [200, 1], [700, 0], [0, 4]]],
    suznak: [[[0, 4], [800, 0], [700, 0], [0, 4]], [[0, 4], [500, 0], [700, 0], [0, 4]]],
    bayati: [[[0, 4], [1000, 0], [800, 0], [1000, 0], [0, 4]], [[0, 4], [500, 1], [0, 4]]],
    bayati_shuri: [[[0, 4], [500, 0], [0, 4]]],
    hijaz: [[[0, 0], [100, 0], [0, 0]], [[500, 1], [100, 0], [0, 0]], [[0, 0], [500, 1], [1000, 1], [0, 0]]],
    hijazkar: [[[0, 0], [100, 0], [0, 0]], [[0, 0], [500, 1], [100, 0], [0, 0]]],
    hijazkar_kurd: [[[0, 1], [100, 0], [0, 1]], [[0, 1], [500, 1], [100, 0], [0, 1]]],
    nahawand: [[[0, 1], [800, 0], [300, 0], [1000, 0]], [[0, 1], [1000, 0], [800, 0], [1000, 0]], [[0, 1], [500, 1], [700, 1], [0, 1]]],
    nahawand_h: [[[0, 1], [500, 1], [700, 0], [0, 1]], [[0, 1], [800, 0], [500, 1], [700, 0]]],
    kurd: [[[0, 1], [100, 0], [0, 1]], [[0, 1], [1000, 0], [100, 0], [0, 1]], [[0, 1], [500, 1], [0, 1]]],
    saba: [[[0, 5]], [[0, 5], [800, 0], [0, 5]]],
    sikah: [[[850, 4], [150, 0], [850, 4]]],
    huzam: [[[850, 4], [350, 0], [850, 4]]],
    ajam: [[[0, 0], [500, 0], [700, 0], [0, 0]], [[0, 0], [900, 1], [500, 0], [700, 0]]],
    jiharkah: [[[0, 0], [500, 0], [700, 4], [0, 0]]],
    nikriz: [[[0, 1], [200, 0], [0, 1]], [[0, 1], [700, 1], [200, 0], [0, 1]]],
    nawa_athar: [[[0, 1], [700, 0], [0, 1]], [[0, 1], [800, 0], [700, 0], [0, 1]]],
    athar_kurd: [[[0, 1], [800, 0], [0, 1]], [[0, 1], [100, 4], [0, 1]]],
    g_penta_min: [[[0, 1], [500, 1], [700, 1], [0, 1]], [[0, 1], [800, 0], [1000, 0], [0, 1]]],
    g_penta_maj: [[[0, 0], [500, 0], [700, 0], [0, 0]], [[0, 0], [900, 1], [500, 0], [700, 0]]],
    g_blues: [[[0, 0], [500, 0], [0, 0], [700, 0], [500, 0], [0, 0]]],
    g_mel: [[[0, 1], [500, 0], [700, 0], [0, 1]]],
    g_dorian: [[[0, 1], [500, 0], [0, 1]], [[0, 1], [1000, 0], [500, 0], [0, 1]]],
    g_mixo: [[[0, 0], [1000, 0], [500, 0], [0, 0]]],
  };
  const PROG_ALIAS = { g_minor: "nahawand", g_harm: "nahawand_h", g_phrdom: "hijaz", g_major: "ajam", g_phryg: "kurd", g_dblharm: "hijazkar" };

  const ROOTS = [0, 100, 200, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1050, 1100];

  // ---------- Réglages ----------
  const st = {
    mq: store.get("mq", "hijaz"),
    root: store.get("root", 900),
    capo: store.get("capo", 0),
    pos: store.get("pos2", "all"),
    fr: store.get("fr", false),
    tempo: store.get("tempo", 90),
  };
  const isG = (k) => k.startsWith("g_");
  if (!SD.MAQAMAT[st.mq] && !GUITAR[st.mq]) st.mq = "hijaz";
  $("notation").checked = st.fr;
  $("tempo").value = st.tempo; $("tempo-v").textContent = st.tempo;
  const save = () => Object.entries(st).forEach(([k, v]) => store.set(k === "pos" ? "pos2" : k, v));
  const homeOf = (k) => (isG(k) ? (k in GHOME ? GHOME[k] : 900) : HOME[k]);

  const NM = (n) => (st.fr ? n.fr : n.west);
  const rootName = (c) => NM(SD.noteName(c));

  $("mq").innerHTML = `<optgroup label="Maqamat">` + FAMILIES.map(([, keys]) => keys.map((k) => {
    const [ar, lat] = SD.MAQAMAT[k];
    return `<option value="${k}">${esc(lat)} · ${esc(ar)}</option>`;
  }).join("")).join("") + `</optgroup><optgroup label="Gammes guitare">` +
    Object.entries(GUITAR).map(([k, g]) => `<option value="${k}">${esc(g[0])} · ${g[4] === "=" ? "=" : "≈"} ${esc(SD.MAQAMAT[g[3]][0])}</option>`).join("") + `</optgroup>`;
  function fillRoots() {
    const list = isG(st.mq) ? ROOTS.filter((c) => c % 100 === 0) : ROOTS;
    if (!list.includes(st.root)) st.root = homeOf(st.mq);
    $("root").innerHTML = list.map((c) => `<option value="${c}">${esc(rootName(c))}${c % 100 ? " (quart de ton)" : ""}${homeOf(st.mq) === c && !isG(st.mq) ? " · traditionnel" : ""}</option>`).join("");
    $("root").value = st.root;
  }
  let capoOpts = "";
  for (let c = 0; c <= 7; c++) capoOpts += `<option value="${c}">${c === 0 ? "Sans capo (standard)" : "Capo case " + c}</option>`;
  $("capo").innerHTML = capoOpts;

  // ---------- Gamme ----------
  function scale() {
    const letter = "CDEFGAB".indexOf(SD.noteName(st.root).west[0]);
    let ar = "", lat, degs, letters, equiv = null, tip;
    if (isG(st.mq)) { const g = GUITAR[st.mq]; lat = g[0]; degs = g[1]; letters = g[2]; equiv = [g[3], g[4]]; tip = g[5]; }
    else { [ar, lat, degs] = SD.MAQAMAT[st.mq]; letters = degs.map((_, i) => i); tip = TIPS[st.mq]; }
    const notes = degs.concat([1200]).map((d, i) => ({ d, c: st.root + d, note: SD.spelled(st.root + d, letter + (i < degs.length ? letters[i] : 7)) }));
    return { ar, lat, degs, notes, equiv, tip };
  }
  const stepTxt = (c) => ({ 50: "¼", 100: "½", 150: "¾", 200: "1", 250: "1¼", 300: "1½" }[c] || (c / 200).toFixed(2));

  // Positions : une zone de 4 ou 5 cases par note de la gamme sur la corde de Mi grave, en partant du qarar
  function positions(sc) {
    const span = sc.degs.length <= 6 ? 3 : 4;
    const fretOf = (d) => { let f = mod(Math.floor(mod(st.root + d, 1200) / 100) - 4, 12); while (f < st.capo) f += 12; return f; };
    const q = fretOf(0);
    return sc.degs.map((d, i) => ({ i, rel: mod(fretOf(d) - q, 12) }))
      .sort((a, b) => a.rel - b.rel)
      .map((p, k) => {
        let f = q + p.rel;
        if (f + span > 15 && f - 12 >= st.capo) f -= 12;
        return { n: k + 1, from: f, to: f + span, f, deg: p.i + 1 };
      });
  }

  // ---------- Manche ----------
  const TUNING = [64, 59, 55, 50, 45, 40]; // e B G D A E
  function neck(sc, box) {
    const FRETS = 15, left = 46, fw = 54, top = 26, gap = 26;
    const W = left + FRETS * fw + 16, H = top + 5 * gap + 44;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notes sur le manche">`;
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
    const deg = sc.notes.slice(0, sc.degs.length).map((n, i) => ({ c: mod(n.c, 1200), note: n.note, i }));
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

  // ---------- Accords ----------
  const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const FRN = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"];
  const QSUF = ["", "m", "7", "°", "5", ""];
  let CUR = null; // gamme affichée (pour l'orthographe des accords)
  function rootLabel(pc) {
    if (CUR) { const n = CUR.notes.find((x) => mod(x.c, 1200) === mod(pc, 12) * 100); if (n) return NM(n.note); }
    return (st.fr ? FRN : EN)[mod(pc, 12)];
  }
  const chordName = (pc, q) => rootLabel(pc) + QSUF[q] + (q === 5 ? " (bourdon)" : "");
  const shapeName = (pc, q) => (st.fr ? FRN : EN)[mod(pc, 12)] + QSUF[q];
  const OPEN = {
    "0:0": [-1, 3, 2, 0, 1, 0], "0:2": [-1, 3, 2, 3, 1, 0],
    "2:0": [-1, -1, 0, 2, 3, 2], "2:1": [-1, -1, 0, 2, 3, 1], "2:2": [-1, -1, 0, 2, 1, 2], "2:4": [-1, -1, 0, 2, 3, -1],
    "4:0": [0, 2, 2, 1, 0, 0], "4:1": [0, 2, 2, 0, 0, 0], "4:2": [0, 2, 0, 1, 0, 0], "4:4": [0, 2, 2, -1, -1, -1],
    "7:0": [3, 2, 0, 0, 0, 3], "7:2": [3, 2, 0, 0, 0, 1],
    "9:0": [-1, 0, 2, 2, 2, 0], "9:1": [-1, 0, 2, 2, 1, 0], "9:2": [-1, 0, 2, 0, 2, 0], "9:4": [-1, 0, 2, 2, -1, -1],
    "11:2": [-1, 2, 1, 2, 0, 2],
  };
  // Formes simples : ouverte (si elle existe) puis barré ; sinon les deux barrés (corde de Mi et corde de La)
  function shapesFor(pc, q) {
    if (q === 5) q = 4; // le bourdon se montre comme une quinte
    const out = [], k = mod(pc, 12) + ":" + q;
    if (OPEN[k]) out.push({ frets: OPEN[k], kind: "ouvert" });
    const fE = mod(pc - 4, 12) || 12, fA = mod(pc - 9, 12) || 12;
    let e, a;
    if (q === 4) {
      e = { frets: [fE, fE + 2, fE + 2, -1, -1, -1], kind: "corde de Mi" };
      a = { frets: [-1, fA, fA + 2, fA + 2, -1, -1], kind: "corde de La" };
    } else {
      e = { frets: q === 0 ? [fE, fE + 2, fE + 2, fE + 1, fE, fE] : [fE, fE + 2, fE + 2, fE, fE, fE], barre: { fret: fE, from: 0, to: 5 }, kind: "barré" };
      a = { frets: q === 0 ? [-1, fA, fA + 2, fA + 2, fA + 2, fA] : [-1, fA, fA + 2, fA + 2, fA + 1, fA], barre: { fret: fA, from: 1, to: 5 }, kind: "barré" };
    }
    const bars = fE <= fA ? [e, a] : [a, e];
    return out.length ? [out[0], bars[0]] : bars;
  }
  function chordSVG(pc, q, sh) {
    const played = sh.frets.filter((f) => f > 0);
    const minF = played.length ? Math.min(...played) : 1, maxF = played.length ? Math.max(...played) : 1;
    const base = maxF > 4 ? minF : 1;
    const W = 84, H = 128, x0 = 16, sx = 11, y0 = 32, fy = 15;
    const qq = q === 5 ? 4 : q;
    const top = st.capo ? shapeName(pc - st.capo, qq) : chordName(pc, qq);
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Accord ${esc(chordName(pc, q))}, ${esc(sh.kind)}">`;
    s += `<text x="${W / 2}" y="14" text-anchor="middle" font-size="14" font-weight="700" fill="#2B1B0E">${esc(top)}</text>`;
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
    const cap = sh.barre ? `barré case ${sh.barre.fret}` : sh.kind;
    s += `<text x="${W / 2}" y="${y0 + 4 * fy + 15}" text-anchor="middle" font-size="10" font-weight="700" fill="#5C4630">${esc(cap)}</text>`;
    if (st.capo) s += `<text x="${W / 2}" y="${H - 3}" text-anchor="middle" font-size="10" fill="#B5530F">son : ${esc(chordName(pc, qq))}</text>`;
    return s + "</svg>";
  }
  const PI = () => window.Piano && Piano.isPiano();
  function pianoKeys(sc) {
    const notes = sc.notes.slice(0, sc.degs.length).map((n, i) => {
      const c = mod(n.c, 1200);
      return { c, fill: i === 0 ? "#E63946" : mod(c, 100) === 50 ? "#F7C948" : "#FFF8EC", label: NM(n.note).replace("½♭", "").replace("½♯", "") };
    });
    let lo = 60 + Math.floor(mod(st.root, 1200) / 100); if (lo >= 67) lo -= 12;
    return Piano.scale(notes, { box: [lo, lo + 12] });
  }
  const chordPair = (pc, q) => PI()
    ? `<div class="chord">${Piano.chord(pc, q, { label: chordName(pc, q === 5 ? 4 : q), name: (p) => rootLabel(p), uni: true })}</div>`
    : shapesFor(pc - st.capo, q).map((sh) => `<div class="chord">${chordSVG(pc, q, sh)}</div>`).join("");
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  // Accord construit sur chaque degré, avec la tierce et la quinte prises dans la gamme
  function degreeChords(sc) {
    if (sc.degs.length !== 7) return null;
    const at = (i) => sc.degs[i % 7] + (i >= 7 ? 1200 : 0);
    return sc.degs.map((d, i) => {
      const third = at(i + 2) - d, fifth = at(i + 4) - d;
      const pc = (st.root + d) / 100;
      let q = null, why = "";
      if ((st.root + d) % 100) why = "Note en quart de ton : pas d'accord, note de passage.";
      else if (fifth === 700 && third === 400) q = 0;
      else if (fifth === 700 && third === 300) q = 1;
      else if (fifth === 700) { q = 4; why = "Tierce en quart de ton : accord de quinte (2 doigts, sans tierce)."; }
      else if (fifth === 600 || fifth === 800) why = "Pas d'accord simple sur ce degré : garde la note en mélodie.";
      else why = "Quinte en quart de ton : pas d'accord.";
      let rn = ROMAN[i];
      if (q === 1) rn = rn.toLowerCase();
      if (q === 4) rn += "5";
      return { i, pc, q, why, rn };
    });
  }

  // ---------- Rendu ----------
  let progList = [];
  function capoLine() {
    return st.capo ? `<b>Capo en case ${st.capo}</b> · accordage standard (Mi La Ré Sol Si Mi). Les cases avant le capo ne se jouent pas ; les numéros sont ceux du manche.` : `<b>Sans capo</b> · accordage standard (Mi La Ré Sol Si Mi).`;
  }
  function render() {
    $("mq").value = st.mq;
    fillRoots();
    $("capo").value = st.capo;
    const sc = scale();
    CUR = sc;
    const q = sc.notes[0].note;
    const arT = sc.ar || (sc.equiv ? (sc.equiv[1] === "=" ? "" : "≈ ") + SD.MAQAMAT[sc.equiv[0]][0] : "");
    $("mq-title").innerHTML = (arT ? `<span lang="ar" dir="rtl">${esc(arT)}</span> ` : "") + `${esc(sc.lat)} <small>sur ${esc(NM(q))}</small>`;
    if (isG(st.mq)) {
      $("root-hint").textContent = "Gamme guitare : choisis la tonalité de ta chanson comme note de base.";
      const eq = SD.MAQAMAT[sc.equiv[0]];
      $("ajnas").innerHTML = `${LINK[sc.equiv[1]]} <b>${esc(eq[1])}</b> <span lang="ar" class="ar-eq">${esc(eq[0])}</span>${sc.equiv[0] === "nahawand" && sc.equiv[1] === "⊂" ? ` et dans <b>Kurd</b> <span lang="ar" class="ar-eq">كرد</span>` : ""} · <button type="button" class="linkish" data-goto="${esc(sc.equiv[0])}">Voir ce maqam</button>`;
    } else {
      const a = AJ[st.mq];
      $("root-hint").textContent = homeOf(st.mq) === st.root ? `Qarar traditionnel du ${sc.lat} : ${NM(q)}.` : `Qarar traditionnel du ${sc.lat} : ${rootName(homeOf(st.mq))}. Ici transposé sur ${NM(q)}.`;
      $("ajnas").innerHTML = `Jins du bas : <b>${a[0]}</b> <span lang="ar">${AR_JINS[a[0]]}</span> · Jins du haut : <b>${a[1]}</b> <span lang="ar">${AR_JINS[a[1]]}</span> sur le ${a[2]}e degré`;
    }
    $("degrees").style.setProperty("--n", sc.notes.length);
    $("degrees").innerHTML = sc.notes.map((n, i) => {
      const quarter = mod(n.c, 100) === 50;
      const step = i ? `<em>+${stepTxt(n.d - sc.notes[i - 1].d)} ton</em>` : `<em>${isG(st.mq) ? "tonique" : "qarar"}</em>`;
      return `<div class="deg${quarter ? " q" : ""}${i === 0 || i === sc.notes.length - 1 ? " root" : ""}"><span class="deg-n">${i + 1}</span><b>${esc(NM(n.note))}</b><span lang="ar">${esc(n.note.ar)}</span>${step}</div>`;
    }).join("");
    $("tip").textContent = sc.tip || "";

    const pos = positions(sc);
    if (st.pos !== "all" && !pos.find((p) => "p" + p.n === st.pos)) st.pos = "all";
    $("pos-seg").innerHTML = `<button type="button" data-pos="all" aria-pressed="${st.pos === "all"}">Tout le manche</button>` +
      pos.map((p) => `<button type="button" data-pos="p${p.n}" aria-pressed="${st.pos === "p" + p.n}">Pos. ${p.n}</button>`).join("");
    const box = st.pos === "all" ? null : pos.find((p) => "p" + p.n === st.pos);
    if (PI()) {
      const qr = NM(sc.notes[0].note);
      const hasQ = sc.notes.some((n) => mod(n.c, 100) === 50);
      $("capo-line").innerHTML = `<b>Piano</b> · l'octave encadrée commence sur le ${isG(st.mq) ? "tonique" : "qarar"} <b>${esc(qr)}</b> (main droite, autour du Do 4). Joue-la en montant puis en descendant, en revenant toujours au ${esc(qr)}.` +
        (hasQ ? ` Les notes jaunes (↑) sont des quarts de ton, entre deux touches : un piano ne peut pas les jouer, mais le site te les fait entendre. Sur un clavier oriental ou un synthé, monte la touche montrée d'un quart de ton.` : "");
      $("neck").innerHTML = `<div class="kbd-wrap">${pianoKeys(sc)}</div>`;
      renderChords(sc);
      return;
    }
    $("capo-line").innerHTML = capoLine() + (box ? ` <b>Position ${box.n}</b> : cases ${box.from} à ${box.to}, à partir du ${box.deg}${box.deg === 1 ? "er" : "e"} degré sur la corde de Mi grave (case ${box.f}).` : "");
    $("neck").innerHTML = neck(sc, box);
    renderChords(sc);
  }
  const uniq = (p) => p.filter((ch, i) => p.findIndex((x) => x.pc === ch.pc && x.q === ch.q) === i);
  function renderChords(sc) {
    const dc = degreeChords(sc);
    $("chords-capo").innerHTML = PI() ? `<b>Piano</b> : chaque accord en position fondamentale. <b>Main gauche</b> (bleu) : la basse, avec le 5e doigt. <b>Main droite</b> : l'accord, doigts 1-3-5 (la fondamentale en rouge). Touche un accord pour l'entendre.` : st.capo ? `Avec le <b>capo en case ${st.capo}</b> : en haut de chaque diagramme, la forme à jouer (ouverte ou barrée) ; en bas, l'accord qui sonne. Seulement des accords majeurs, mineurs et de quinte.` : `<b>Sans capo</b> : pour chaque accord, la forme ouverte (la plus simple) et la forme barrée. Seulement des accords majeurs, mineurs et de quinte.`;
    if (dc) {
      $("deg-chords").hidden = false;
      $("deg-chords-list").innerHTML = dc.map((c) => `<div class="dchord${c.q === null ? " none" : ""}">
          <span class="rn">${esc(c.rn)}</span>
          ${c.q === null ? `<b class="nochord">${esc(NM(sc.notes[c.i].note))}</b>` : `<div class="pair">${chordPair(c.pc, c.q)}</div>`}
          ${c.why ? `<small>${esc(c.why)}</small>` : ""}
        </div>`).join("");
    } else {
      $("deg-chords").hidden = true;
    }
    const key = PROGS[st.mq] ? st.mq : PROG_ALIAS[st.mq];
    progList = (PROGS[key] || []).map((p) => p.map(([c, qq]) => ({ pc: mod(st.root + c, 1200) / 100, q: qq })))
      .filter((p) => p.every((ch) => Number.isInteger(ch.pc)));
    $("progs").innerHTML = progList.length ? progList.map((p, k) => `<div class="prog">
        <div class="prog-head">
          <div class="prog-chips">${p.map((ch, j) => `<span class="pchip" data-p="${k}" data-j="${j}">${esc(chordName(ch.pc, ch.q))}</span>`).join('<span class="arr">→</span>')}</div>
          <button type="button" class="btn btn-solid" data-loop="${k}">▶ Base en boucle</button>
        </div>
        <div class="chords">${uniq(p).map((ch) => `<div class="pair">${chordPair(ch.pc, ch.q)}</div>`).join("")}</div>
      </div>`).join("") : `<p class="hint">Pas d'enchaînement simple sur ce qarar en quart de ton : choisis le qarar traditionnel, ou joue un bourdon sur la note la plus proche.</p>`;
    $("progs-note").textContent = isG(st.mq) ? "Lance une base, puis improvise avec la gamme du dessus : commence par la position 1, et finis tes phrases sur la tonique." : "Les maqamat viennent d'une musique mélodique : à la guitare, on harmonise surtout le qarar et les degrés sans quart de ton. Sur les degrés en quart de ton, joue un accord de quinte ou un bourdon.";
  }

  // ---------- Son ----------
  let ctx = null, nodes = [], timers = [], loopTimer = null;
  function audio() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const SPEC = [1, .62, .24, .11, .055];
  function pluck(midi, at, dur, vol) {
    const env = ctx.createGain(), v = vol || .2;
    env.gain.setValueAtTime(.0001, at);
    env.gain.exponentialRampToValueAtTime(v, at + .015);
    env.gain.exponentialRampToValueAtTime(v / 4, at + .35);
    env.gain.exponentialRampToValueAtTime(.0008, at + dur);
    env.connect(ctx.destination);
    const f0 = 440 * Math.pow(2, (midi - 69) / 12);
    SPEC.forEach((a, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f0 * (i + 1), at); g.gain.value = a / (1 + i * .22);
      o.connect(g).connect(env); o.start(at); o.stop(at + dur + .05);
      nodes.push(o);
      o.onended = () => { const k = nodes.indexOf(o); if (k >= 0) nodes.splice(k, 1); };
    });
  }
  function stopAll() {
    timers.forEach(clearTimeout); timers = [];
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
    nodes.slice().forEach((o) => { try { o.stop(); } catch (e) { /* déjà arrêté */ } }); nodes = [];
    document.querySelectorAll(".deg.on, .pchip.on").forEach((d) => d.classList.remove("on"));
    document.querySelectorAll("[data-loop]").forEach((b) => { b.textContent = "▶ Base en boucle"; });
  }
  $("stop").addEventListener("click", stopAll);
  $("stop2").addEventListener("click", stopAll);
  $("play").addEventListener("click", () => {
    audio(); stopAll();
    const sc = scale();
    let base = 48 + mod(st.root, 1200) / 100;
    if (base >= 60) base -= 12;
    const seq = sc.notes.map((n, i) => ({ m: base + n.d / 100, i }));
    const all = seq.concat(seq.slice(0, -1).reverse());
    const beat = 60 / st.tempo * .7;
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

  // Accord joué : basse + accord gratté, dans le registre de la guitare
  function chordNotes(pc, q) {
    let r = 48 + mod(pc, 12); if (r > 55) r -= 12;
    const iv = q === 0 ? [0, 4, 7, 12] : q === 1 ? [0, 3, 7, 12] : q === 2 ? [0, 4, 7, 10] : q === 3 ? [0, 3, 6, 12] : q === 4 ? [0, 7, 12] : [0, 12];
    return { bass: r - 12, notes: iv.map((x) => r + x) };
  }
  // Base en boucle : une mesure de 4 temps par accord ; basse sur 1 et 3, accord gratté à chaque temps
  function startLoop(k, btn) {
    audio(); stopAll();
    const prog = progList[k];
    if (!prog) return;
    btn.textContent = "■ Arrêter la base";
    let bar = 0, next = ctx.currentTime + .15;
    const schedBar = () => {
      const j = bar % prog.length, ch = prog[j], b = 60 / st.tempo;
      const { bass, notes } = chordNotes(ch.pc, ch.q);
      if (ch.q === 5) { pluck(bass, next, 4 * b, .22); pluck(bass + 12, next, 4 * b, .12); pluck(bass + 7, next + 2 * b, 2 * b, .08); }
      else {
        pluck(bass, next, 2 * b, .22);
        pluck(bass + 7, next + 2 * b, 2 * b, .14);
        for (let beat = 0; beat < 4; beat++) notes.forEach((m, i) => pluck(m, next + beat * b + i * .018, b * 1.5, beat % 2 ? .045 : .085));
      }
      const at = next;
      timers.push(setTimeout(() => {
        document.querySelectorAll(".pchip.on").forEach((c) => c.classList.remove("on"));
        const el = document.querySelector(`.pchip[data-p="${k}"][data-j="${j}"]`); if (el) el.classList.add("on");
      }, Math.max(0, (at - ctx.currentTime) * 1000)));
      if (timers.length > 40) timers = timers.slice(-20);
      next += 4 * b; bar++;
    };
    schedBar();
    loopTimer = setInterval(() => { while (next < ctx.currentTime + 1.2) schedBar(); }, 200);
  }

  // ---------- Événements ----------
  $("mq").addEventListener("change", (e) => { stopAll(); st.mq = e.target.value; st.root = homeOf(st.mq); st.pos = "all"; save(); render(); });
  $("root").addEventListener("change", (e) => { stopAll(); st.root = +e.target.value; save(); render(); });
  $("capo").addEventListener("change", (e) => { st.capo = +e.target.value; save(); render(); });
  $("pos-seg").addEventListener("click", (e) => { const b = e.target.closest("[data-pos]"); if (b) { st.pos = b.dataset.pos; save(); render(); } });
  $("notation").addEventListener("change", (e) => { st.fr = e.target.checked; save(); render(); });
  $("tempo").addEventListener("input", (e) => { st.tempo = +e.target.value; $("tempo-v").textContent = st.tempo; save(); });
  $("ajnas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-goto]");
    if (!b) return;
    stopAll(); st.mq = b.dataset.goto; st.pos = "all"; save(); render();
  });
  $("progs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-loop]");
    if (!b) return;
    if (loopTimer && b.textContent.startsWith("■")) { stopAll(); return; }
    startLoop(+b.dataset.loop, b);
  });

  if (window.Piano) Piano.onChange(() => { stopAll(); render(); });
  render();
})();
