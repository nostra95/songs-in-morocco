/* Encyclopédie des maqamat : piano avec quarts de ton, écoute en entier avec les notes allumées,
   ajnas, définition (d'après MaqamWorld), origine du nom et chansons. */
(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mod = (x, n) => ((x % n) + n) % n;
  const store = {
    get(k, d) { try { const v = localStorage.getItem("maqamat:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("maqamat:" + k, JSON.stringify(v)); } catch (e) { /* */ } },
  };
  const MQ = SD.MAQAMAT;
  const MW = (k) => `https://www.maqamworld.com/en/maqam/${k}.php`;

  // Qarar traditionnel (cents au-dessus de Do)
  const HOME = { rast: 0, mahur: 0, suznak: 0, bayati: 200, bayati_shuri: 200, hijaz: 200, hijazkar: 0, hijazkar_kurd: 0,
    nahawand: 0, nahawand_h: 0, kurd: 200, saba: 200, sikah: 350, huzam: 350, ajam: 1000, jiharkah: 500, nikriz: 0, nawa_athar: 0, athar_kurd: 0 };
  // Familles (MaqamWorld) : ordre d'affichage
  const FAMS = [
    ["Rast", ["rast", "mahur", "suznak"]],
    ["Bayati", ["bayati", "bayati_shuri"]],
    ["Sikah", ["sikah", "huzam"]],
    ["Hijaz", ["hijaz", "hijazkar"]],
    ["Nahawand", ["nahawand", "nahawand_h"]],
    ["Kurd", ["kurd", "hijazkar_kurd"]],
    ["Ajam", ["ajam"]],
    ["Nikriz", ["nikriz", "nawa_athar", "athar_kurd"]],
    ["Sans famille", ["saba", "jiharkah"]],
  ];
  // ajnas : [nom du jins, degré de départ (0 = qarar), nombre de notes]
  const INFO = {
    rast: { fam: "Principal maqam de la famille Rast",
      def: "L'un des maqamat les plus joués du répertoire arabe, et la base de toute sa famille. Sa tierce et sa septième sont des demi-bémols : ni majeur ni mineur.",
      ajnas: [["Rast", 0, 5], ["Rast supérieur (en montant) ou Nahawand (en descendant)", 4, 4]], gh: 4,
      sayr: "La mélodie s'installe sur le jins Rast du qarar, monte s'appuyer sur la quinte (ghammaz), puis redescend. En descente, la 7e devient souvent un vrai si♭ (jins Nahawand sur la quinte).",
      origin: "Du persan « rāst » : droit, juste. C'est le maqam de référence, celui d'où l'on part.",
      mood: "Noble, chaleureux, majestueux.",
      songs: ["Ya Mal El Sham – Sabah Fakhri (quiz)", "Muwashshah Ya Shadi al-Alhan – Sabah Fakhri, musique de Sayed Darwish", "Waqtach Tghanni Ya Qalbi – Mohamed El Hayani (quiz)", "Ma Ana Illa Bashar – Abdelwahab Doukkali (quiz)"] },
    mahur: { fam: "Famille Rast",
      def: "Un Rast dont le haut est en Ajam : la 7e devient une vraie septième majeure (si♮ sur Do).",
      ajnas: [["Rast", 0, 5], ["Ajam supérieur", 4, 4]], gh: 4,
      sayr: "Même départ que le Rast ; en montant vers l'octave, la sensible si♮ éclaire tout le haut du maqam.",
      origin: "Porte le nom d'un mode (dastgah) de la musique persane, Mâhur.",
      mood: "Brillant, festif.",
      songs: ["Muwashshah Hayyar al-Afkar Badri – Cheikh Sayyed al-Safti", "Muwashshah Bi Sifatin Ja'alatni – Charbel Rouhana"] },
    suznak: { fam: "Famille Rast",
      def: "La modulation la plus courante du Rast : un Hijaz sur la quinte, presque obligatoire dans un taqsim ou un mawwal qui commence en Rast.",
      ajnas: [["Rast", 0, 5], ["Hijaz", 4, 4]], gh: 4,
      sayr: "Le bas est un Rast ; en montant, la-bémol puis si♮ créent la seconde augmentée du Hijaz sur la quinte.",
      origin: "Du persan : « sūz » évoque la brûlure, l'ardeur.",
      mood: "Chaleureux en bas, oriental et intense en haut.",
      songs: ["Ghannili Shwaya Shwaya – Oum Kalthoum (quiz)", "Qadd Malik Ya Hilwa – Muhammad Khayri", "Dawr Asl il-Gharam – Nour el-Hoda"] },
    bayati: { fam: "Principal maqam de la famille Bayati",
      def: "L'un des maqamat les plus populaires du monde arabe. Sa 2de, un ¾ de ton au-dessus du qarar, lui donne sa couleur douce et orientale.",
      ajnas: [["Bayati", 0, 4], ["Nahawand ou Rast", 3, 5]], gh: 3,
      sayr: "La mélodie tourne autour du qarar, puis s'appuie sur la quarte (ghammaz). Le Muhayyar est un Bayati qui commence par l'octave et redescend.",
      origin: "Son nom est généralement rattaché aux Bayat, une tribu turkmène.",
      mood: "Tendre, populaire, terrien.",
      songs: ["Noura Ya Noura – Farid El Atrache (quiz)", "Ba'id Annak – Oum Kalthoum (quiz)", "Marsoul El Hob – Abdelwahab Doukkali (quiz)", "Sallimli Alayh – Fairouz (quiz)", "Waed Menni – Rahma Riad (quiz)"] },
    bayati_shuri: { fam: "Famille Bayati",
      def: "Un Bayati dont la quinte est abaissée : un Hijaz se pose sur la quarte. Un maqam à part entière, très aimé dans les muwashshahat et les adwar.",
      ajnas: [["Bayati", 0, 4], ["Hijaz", 3, 4]], gh: 3,
      sayr: "Départ en Bayati ; au-dessus de la quarte, le Hijaz (sol, la♭, si, do sur Ré) apporte une tension très expressive.",
      origin: "« Shuri » rappelle le Shur, mode de la musique persane.",
      mood: "Émouvant, plaintif.",
      songs: ["Muwashshah Hibbi Da'ani lil-Wisal – Sabah Fakhri, musique de Sayed Darwish", "Muwashshah Talaffata al-Dhabiyu – Sabah Fakhri"] },
    sikah: { fam: "Famille Sikah",
      def: "Le qarar lui-même est un quart de ton (mi½♭). Le Sikah « pur » est assez rare : dans sa famille, c'est le Huzam qui domine.",
      ajnas: [["Sikah", 0, 3], ["Rast supérieur", 2, 4], ["Rast", 5, 3]], gh: 2,
      sayr: "La mélodie se pose sur un qarar « entre deux », monte vers un Rast sur la 3e, puis un autre Rast sur la 6e.",
      origin: "Du persan « segâh », troisième position : son qarar est le 3e degré du Rast (mi½♭).",
      mood: "Mystique, méditatif ; très présent dans les chants religieux.",
      songs: ["Yalli Ta'abna Snin Fi Hawah – George Wassouf (quiz)", "Inti Fakrani – Oum Kalthoum, musique d'al-Qasabgi", "El-Ward Gamil – Oum Kalthoum"] },
    huzam: { fam: "Famille Sikah (le plus courant)",
      def: "Le maqam le plus courant de la famille Sikah, sur mi½♭ : un Sikah, puis un Hijaz sur la 3e. Transposé sur si½♭, il s'appelle Rahat al-Arwah, avec le même sayr.",
      ajnas: [["Sikah", 0, 3], ["Hijaz", 2, 4], ["Rast", 5, 3]], gh: 2,
      sayr: "Le qarar en quart de ton, puis tout de suite la seconde augmentée du Hijaz : le Huzam réunit les deux couleurs orientales.",
      origin: "Branche du Sikah ; Rahat al-Arwah signifie « le repos des âmes ».",
      mood: "Coloré, intense, très tarab.",
      songs: ["Jadaka El Ghaith – Sabah Fakhri (quiz)", "Muwashshah Ayyuha al-Saqi – Sabah Fakhri", "Marmar Zamani – Fairouz"] },
    hijaz: { fam: "Principal maqam de la famille Hijaz",
      def: "Le maqam oriental le plus reconnaissable : le saut d'un ton et demi entre la 2e et la 3e note (ré, mi♭, fa♯ sur Ré).",
      ajnas: [["Hijaz", 0, 4], ["Nahawand ou Rast", 3, 5]], gh: 3,
      sayr: "La mélodie joue avec la tension du Hijaz près du qarar (elle aime la note juste en dessous), puis s'appuie sur la quarte.",
      origin: "Le Hijaz est la région de l'ouest de l'Arabie (La Mecque, Médine). On l'entend très souvent dans l'appel à la prière.",
      mood: "Nostalgique, solennel, désertique.",
      songs: ["Bahlam Bik – Abdel Halim Hafez (quiz)", "Mabrouk – Balqees (quiz)", "Muwashshah Ma Ahtiyali – Al Turath Ensemble"] },
    hijazkar: { fam: "Famille Hijaz",
      def: "La variante la plus courante du Hijaz : un Hijaz en bas, un Nikriz sur la quarte et un Hijazkar à l'octave. Sur Sol grave, il s'appelle Shadd 'Araban ; sur La grave, Suzidil ; sur Ré, Shahnaz.",
      ajnas: [["Hijaz", 0, 4], ["Hijaz (Hijazkar à l'octave)", 4, 4]], gh: 4,
      sayr: "Deux secondes augmentées, en bas et en haut : la couleur « double harmonique », très orientale du début à la fin.",
      origin: "Nom formé sur Hijaz.",
      mood: "Dramatique, flamboyant.",
      songs: ["Harramt Ahebbak – Warda (quiz)"] },
    nahawand: { fam: "Principal maqam de la famille Nahawand",
      def: "La couleur mineure du monde arabe. Sur la quinte, le haut est un Hijaz (en montant, avec la sensible) ou un Kurd (en descendant). Transposé sur Sol, il s'appelle Farahfaza.",
      ajnas: [["Nahawand", 0, 5], ["Kurd (descente) ou Hijaz (montée)", 4, 4]], gh: 4,
      sayr: "La mélodie monte souvent avec la 7e haussée (si♮ sur Do), puis redescend avec si♭ et la♭.",
      origin: "Nahavand est une ville de l'ouest de l'Iran.",
      mood: "Romantique, lyrique ; proche du mineur occidental.",
      songs: ["Lamma Bada Yatathanna – Sabah Fakhri (quiz)", "Zidini Ishqan – Kadim Al Sahir (quiz)", "Alf Leila wa Leila – Oum Kalthoum, musique de Baligh Hamdi"] },
    nahawand_h: { fam: "Famille Nahawand (version du site)",
      def: "Sur ce site, le Nahawand « avec sensible » : un Hijaz sur la quinte, gardé en montant et en descendant. C'est la gamme mineure harmonique, très présente dans le raï et les grilles Am – Dm – E.",
      ajnas: [["Nahawand", 0, 5], ["Hijaz", 4, 4]], gh: 4,
      sayr: "La sensible (si♮ sur Do) tire la mélodie vers le qarar ; entre la♭ et si♮, le saut d'un ton et demi donne la couleur orientale.",
      origin: "Une manière de jouer le Nahawand, que le site garde à part pour la guitare et le piano.",
      mood: "Tendu, oriental, dramatique.",
      songs: ["Les grilles Am – Dm – E du Songbook"] },
    kurd: { fam: "Principal maqam de la famille Kurd",
      def: "Un mineur sombre sans quart de ton, avec un demi-ton juste au-dessus du qarar. Le maqam dominant de la variété arabe moderne.",
      ajnas: [["Kurd", 0, 4], ["Nahawand", 3, 5]], gh: 3,
      sayr: "La mélodie retombe sur le qarar par le demi-ton, ce qui lui donne sa douceur ; elle s'appuie sur la quarte.",
      origin: "Porte le nom des Kurdes.",
      mood: "Tendre, intime, mélancolique.",
      songs: ["Enta Omri – Oum Kalthoum (quiz)", "El Nahr El Khaled – Mohamed Abdel Wahab (quiz)", "Awwedt Einy – Oum Kalthoum", "Nassam Alayna El Hawa – Fairouz (quiz)", "Yamurru Ujban – Sabah Fakhri (quiz)", "Ana La Habibi (quiz)"] },
    hijazkar_kurd: { fam: "Famille Kurd",
      def: "Une version ancienne du Kurd, avec un Hijazkar à l'octave : Kurd sur le qarar, Nahawand sur la quarte, et une sensible qui mène à l'octave.",
      ajnas: [["Kurd", 0, 4], ["Hijaz (vers l'octave)", 4, 4]], gh: 3,
      sayr: "Sombre en bas comme le Kurd, puis une montée brillante (la♭, si♮, do sur Do) vers l'octave.",
      origin: "Nom formé sur Hijazkar et Kurd.",
      mood: "Sombre puis éclatant.",
      songs: ["Muwashshah Tif Ya Durri – chorale de l'université de Kaslik", "Yamurru Ujban – Sabah Fakhri (MuSikah le classe en Hijazkar Kurd, MaqamWorld en Kurd)"] },
    ajam: { fam: "Principal maqam de la famille Ajam",
      def: "Aussi appelé Ajam égyptien : la gamme majeure. En haut, un Ajam supérieur ou un Nahawand sur la quinte.",
      ajnas: [["Ajam", 0, 5], ["Ajam supérieur ou Nahawand", 4, 4]], gh: 4,
      sayr: "Une mélodie claire, souvent festive, qui s'appuie sur la quinte et se pose franchement sur le qarar.",
      origin: "« Ajam » désigne en arabe les non-Arabes, en particulier les Persans.",
      mood: "Lumineux, joyeux.",
      songs: ["Lessa Faker – Oum Kalthoum (quiz)", "Ya Tayr – Fairouz (quiz)", "3 Daqat – Abu ft. Yousra (quiz)", "Zuruni Kull Sana Marra – Sayed Darwish"] },
    jiharkah: { fam: "Sans famille (sur ce site, rangé près de l'Ajam)",
      def: "Un maqam assez rare sur Fa : un jins Jiharkah (majeur avec une 7e demi-bémol) sur le qarar, puis un Rast supérieur sur la quinte.",
      ajnas: [["Jiharkah", 0, 5], ["Rast supérieur", 4, 4]], gh: 4,
      sayr: "Comme un majeur, mais la 7e en quart de ton voile le haut du maqam.",
      origin: "Du persan « chahârgâh », quatrième position : son qarar est le 4e degré du Rast (Fa).",
      mood: "Majeur « oriental », un peu voilé.",
      songs: ["Muwashshah Kallili Ya Suhbu – ensemble Abdel Halim Noueira", "Al-Rozana – Sabah Fakhri"] },
    nikriz: { fam: "Principal maqam de la famille Nikriz",
      def: "Un jins Nikriz sur le qarar (do, ré, mi♭, fa♯, sol) : la seconde augmentée tombe entre la 3e et la 4te. En haut, un Nahawand sur la quinte.",
      ajnas: [["Nikriz", 0, 5], ["Nahawand", 4, 4]], gh: 4,
      sayr: "Le fa♯ (sur Do) tire vers la quinte ; le jins Nikriz sert aussi souvent de passage dans d'autres maqamat.",
      origin: "Nom d'origine persane.",
      mood: "Populaire, dansant, un peu sombre.",
      songs: ["Dawr il-Alb Yama Intazar – Mohamed Abdel Wahab"] },
    nawa_athar: { fam: "Famille Nikriz",
      def: "Un maqam populaire de la famille Nikriz : Nikriz sur le qarar, puis un Hijazkar centré sur la quinte.",
      ajnas: [["Nikriz", 0, 5], ["Hijaz", 4, 4]], gh: 4,
      sayr: "Deux secondes augmentées (mi♭–fa♯ et la♭–si sur Do) : un maqam très dramatique.",
      origin: "« Nawa » est le nom arabe ancien de la note Sol.",
      mood: "Dramatique, intense.",
      songs: ["Gamil Gamal – Farid El Atrache", "Fakkaruni – Oum Kalthoum", "Ruba'iyyat al-Khayyam – Oum Kalthoum"] },
    athar_kurd: { fam: "Famille Nikriz",
      def: "Un maqam très rare, apparemment développé au XXe siècle : un jins Athar Kurd sur le qarar puis un Hijazkar autour de la quinte. C'est un hybride entre Nawa Athar et Kurd, d'où son nom.",
      ajnas: [["Athar Kurd", 0, 5], ["Hijaz", 4, 4]], gh: 4,
      sayr: "La 2de mineure du Kurd et la 4te augmentée du Nawa Athar se suivent : sombre puis très tendu.",
      origin: "Nom formé sur Nawa Athar et Kurd.",
      mood: "Sombre, tendu, rare.",
      songs: ["Ya Msafir w Albi Ma'ak – Leila Mourad", "El-Hobb Kida – Oum Kalthoum"] },
    saba: { fam: "Sans famille",
      def: "Un maqam très populaire et très expressif : sa quarte est abaissée (sol♭ sur Ré). Un Hijaz chevauche le Saba sur la 3e, puis un Ajam ou un Nikriz se pose sur la 6e.",
      ajnas: [["Saba", 0, 4], ["Hijaz", 2, 4]], gh: 2,
      sayr: "La mélodie reste près du qarar et monte peu : la quarte basse la fait « retomber » au moment de s'élever. Au-dessus, l'octave est souvent abaissée elle aussi (ré♭ sur Ré), ce qui empêche de se poser sur l'octave.",
      origin: "En arabe, « ṣabā » est le vent d'est, la brise du matin.",
      mood: "Le plus triste des maqamat : plainte, deuil, nostalgie.",
      songs: ["Al Amaken – Mohammed Abdu (quiz)", "Huwa Sahih il-Hawa Ghallab – Oum Kalthoum", "Qadd Ya m-As'ad el-Sabahiyya – Sabah Fakhri"] },
  };

  // ---------- Réglages ----------
  const st = { inst: store.get("inst", "piano"), tempo: store.get("tempo", 100), fr: store.get("fr", true), all: false, open: store.get("open", "rast") };
  $("inst").value = st.inst; $("tempo").value = st.tempo; $("tempo-v").textContent = st.tempo; $("notation").checked = st.fr;

  // ---------- Audio ----------
  let ctx = null, master = null, playId = 0, timers = [];
  async function audio() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = .9; master.connect(ctx.destination); }
    if (ctx.state === "suspended") await ctx.resume();
    Inst.init(ctx, master);
    if (st.inst === "piano") await Inst.preload("piano");
  }
  function stop() {
    playId++; timers.forEach(clearTimeout); timers = [];
    if (ctx) Inst.stop();
    document.querySelectorAll(".mqx-card .on").forEach((e) => e.classList.remove("on"));
    document.querySelectorAll("[data-play].playing").forEach((b) => { b.classList.remove("playing"); b.textContent = b.dataset.label; });
  }

  // ---------- Notes d'un maqam ----------
  const m0Of = (k) => 60 + HOME[k] / 100; // qarar entre Do4 et Si♭4 : l'octave tient sur le clavier
  function degs(k) { return MQ[k][2].concat([1200]); } // 8 degrés, octave comprise
  function noteNames(k) { return SD.spellScale(HOME[k], degs(k)).map((n) => (st.fr ? n.fr : n.west)); }
  const ORD = ["Qarar", "2e", "3e", "4te", "5te", "6te", "7e", "Octave"];

  // ---------- Piano (Do4 → Do6) ----------
  const LO = 60, HI = 84;
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(mod(m, 12));
  const WHITES = []; for (let m = LO; m <= HI; m++) if (!isBlack(m)) WHITES.push(m);
  const xOf = (m) => { // centre horizontal d'une hauteur (en % de la largeur), quarts de ton compris
    const f = Math.floor(m), r = m - f;
    const cx = (k) => { if (!isBlack(k)) return (WHITES.indexOf(k) + .5) / WHITES.length * 100; return (WHITES.indexOf(k + 1)) / WHITES.length * 100; };
    return r ? cx(f) + (cx(f + 1) - cx(f)) * r : cx(f);
  };
  function piano(k) {
    const m0 = m0Of(k), notes = noteNames(k), ds = degs(k);
    const inMq = new Map(); const isQ = (c) => (HOME[k] + c) % 100 !== 0; // quart de ton : hauteur absolue entre deux touches
    ds.forEach((c, i) => { const m = m0 + c / 100; if (!isQ(c)) inMq.set(m, i); });
    const nm = (m) => { const n = SD.noteName(mod(m, 12) * 100); return st.fr ? n.fr : n.west; };
    let h = WHITES.map((m) => { const i = inMq.get(m); return `<button type="button" class="pk w ${i !== undefined ? "in" + (i === 0 || i === 7 ? " root" : "") : "out"}" data-m="${m}" ${i !== undefined ? `data-deg="${i}"` : ""}><span>${esc(i !== undefined ? notes[i] : nm(m))}</span></button>`; }).join("");
    for (let m = LO; m <= HI; m++) if (isBlack(m)) {
      const i = inMq.get(m);
      h += `<button type="button" class="pk b ${i !== undefined ? "in" : "out"}" data-m="${m}" ${i !== undefined ? `data-deg="${i}"` : ""} style="left:${xOf(m) - 32 / WHITES.length}%;width:${64 / WHITES.length}%"><span>${i !== undefined ? esc(notes[i]) : ""}</span></button>`;
    }
    const qt = ds.map((c, i) => [c, i]).filter(([c]) => isQ(c)).map(([c, i]) => `<button type="button" class="pk qt in" data-m="${m0 + c / 100}" data-deg="${i}" style="left:${xOf(m0 + c / 100)}%"><b>↑</b><span>${esc(notes[i])}</span></button>`).join("");
    return `<div class="mqx-piano" dir="ltr"><div class="qt-row">${qt}</div><div class="keys">${h}</div></div>`;
  }

  // ---------- Fiches ----------
  function card(k) {
    const I = INFO[k], ds = degs(k), notes = noteNames(k), [ar, lat] = MQ[k];
    const jins = I.ajnas.map(([name, d, n]) => `<li><b>${esc(name)}</b> sur ${esc(notes[d])} (${ORD[d]}) : ${notes.slice(d, Math.min(8, d + n)).map(esc).join(" – ")}
      <button type="button" class="btn btn-link mini" data-play="${k}" data-from="${d}" data-n="${n}" data-label="▶ Écouter">▶ Écouter</button></li>`).join("");
    const steps = ds.slice(1).map((c, i) => c - ds[i]);
    const stepTxt = steps.map((s) => (s === 100 ? "½" : s === 150 ? "¾" : s === 200 ? "1" : s === 250 ? "1¼" : s === 300 ? "1½" : (s / 200).toString())).join(" · ");
    return `<details class="panel paper mqx-card" id="mq-${k}" data-k="${k}" ${st.open === k ? "open" : ""}>
      <summary><span class="mqx-name">${esc(lat)} <span class="ar-t" lang="ar">${esc(ar)}</span></span><span class="mqx-fam">${esc(I.fam)}</span>
        <span class="mqx-notes">${notes.slice(0, 7).map((n, i) => `<i class="${(HOME[k] + ds[i]) % 100 ? "qt" : ""}">${esc(n)}</i>`).join("")}</span></summary>
      <div class="mqx-body">
        <p class="mqx-def">${esc(I.def)}</p>
        <div class="mqx-play">
          <button type="button" class="btn btn-solid" data-play="${k}" data-label="▶ Jouer le maqam">▶ Jouer le maqam</button>
          <span class="hint">Montée puis descente, sur son qarar traditionnel (${esc(notes[0])}). Les notes s'allument pendant qu'elles sonnent.</span>
        </div>
        ${piano(k)}
        <p class="mqx-steps"><b>Écarts</b> (en tons) : ${stepTxt}</p>
        <div class="mqx-grid">
          <div><h3>Ajnas</h3><ul class="mqx-ajnas">${jins}</ul>
            <p><b>Qarar</b> : ${esc(notes[0])} · <b>Ghammaz</b> : ${esc(notes[I.gh])} (${ORD[I.gh]})</p></div>
          <div><h3>Le chemin (sayr)</h3><p>${esc(I.sayr)}</p>
            <h3>Origine du nom</h3><p>${esc(I.origin)}</p>
            <h3>Couleur</h3><p>${esc(I.mood)}</p></div>
        </div>
        <h3>Pour l'entendre</h3><ul class="mqx-songs">${I.songs.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
        <p class="mqx-links"><a href="${MW(k === "nahawand_h" ? "nahawand" : k)}" target="_blank" rel="noopener">Fiche MaqamWorld ↗</a>
          <a href="maqam.html">Le jouer à la guitare ou au piano →</a> <a href="oreille.html">S'entraîner à le reconnaître →</a></p>
      </div>
    </details>`;
  }
  function render() {
    $("index").innerHTML = FAMS.map(([f, ks]) => `<div class="mqx-fi"><span>${esc(f)}</span>${ks.map((k) => `<a class="chip" href="#mq-${k}" data-go="${k}">${esc(MQ[k][1])}</a>`).join("")}</div>`).join("");
    $("cards").innerHTML = FAMS.map(([f, ks]) => `<h2 class="mqx-famh">Famille ${esc(f === "Sans famille" ? "— sans famille" : f)}</h2>` + ks.map(card).join("")).join("");
    document.body.classList.toggle("all-keys", st.all);
  }

  // ---------- Lecture ----------
  async function playNote(m, el) {
    stop(); await audio();
    Inst.note(st.inst, m, ctx.currentTime + .02, 1.4);
    if (el) { el.classList.add("on"); timers.push(setTimeout(() => el.classList.remove("on"), 600)); }
  }
  async function playSeq(k, from, n, btn) {
    stop();
    const id = playId;
    await audio(); if (id !== playId) return;
    const cardEl = $("mq-" + k), m0 = m0Of(k), ds = degs(k), beat = 60 / st.tempo * .62;
    let seq = from === undefined ? [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0] : [];
    if (from !== undefined) { const up = []; for (let d = from; d < Math.min(8, from + n); d++) up.push(d); seq = up.concat(up.slice(0, -1).reverse()); }
    // Rast : septième en si♭ dans la descente (jins Nahawand sur la quinte)
    const t0 = ctx.currentTime + .08;
    if (btn) { btn.classList.add("playing"); btn.textContent = "■ Stop"; }
    seq.forEach((d, i) => {
      let c = ds[d];
      const down = from === undefined && i > 7;
      if (down && k === "rast" && d === 6) c = 1000;
      const m = m0 + c / 100, at = t0 + i * beat, last = i === seq.length - 1;
      Inst.note(st.inst, m, at, last ? beat * 2.5 : beat * 1.15);
      timers.push(setTimeout(() => {
        cardEl.querySelectorAll(".on").forEach((e) => e.classList.remove("on"));
        const el = cardEl.querySelector(`.pk[data-m="${m}"]`) || cardEl.querySelector(`.pk[data-deg="${d}"]`);
        if (el) el.classList.add("on");
        const nn = cardEl.querySelectorAll(".mqx-notes i")[d % 7]; // résumé
        if (nn) { cardEl.querySelectorAll(".mqx-notes i.on").forEach((e) => e.classList.remove("on")); nn.classList.add("on"); }
      }, Math.max(0, (at - ctx.currentTime) * 1000)));
    });
    timers.push(setTimeout(() => { if (id === playId) stop(); }, ((t0 - ctx.currentTime) + seq.length * beat + beat * 2) * 1000));
  }

  // ---------- Événements ----------
  $("cards").addEventListener("click", (e) => {
    const p = e.target.closest("[data-play]");
    if (p) { if (p.classList.contains("playing")) { stop(); return; } playSeq(p.dataset.play, p.dataset.from !== undefined ? +p.dataset.from : undefined, +p.dataset.n || 0, p); return; }
    const key = e.target.closest(".pk");
    if (key && (!key.classList.contains("out") || st.all)) playNote(+key.dataset.m, key);
  });
  $("cards").addEventListener("toggle", (e) => {
    const d = e.target; if (!d.classList || !d.classList.contains("mqx-card") || !d.open) return;
    st.open = d.dataset.k; store.set("open", st.open);
  }, true);
  $("index").addEventListener("click", (e) => {
    const a = e.target.closest("[data-go]"); if (!a) return;
    const d = $("mq-" + a.dataset.go); if (d) d.open = true;
  });
  $("inst").addEventListener("change", (e) => { st.inst = e.target.value; store.set("inst", st.inst); });
  $("tempo").addEventListener("input", (e) => { st.tempo = +e.target.value; $("tempo-v").textContent = st.tempo; store.set("tempo", st.tempo); });
  $("all-keys").addEventListener("change", (e) => { st.all = e.target.checked; document.body.classList.toggle("all-keys", st.all); });
  $("notation").addEventListener("change", (e) => { st.fr = e.target.checked; store.set("fr", st.fr); stop(); render(); });

  render();
  if (location.hash.startsWith("#mq-")) { const d = document.querySelector(location.hash); if (d) { d.open = true; d.scrollIntoView(); } }
  window.Maqamat = { INFO, noteNames, m0Of };
})();
