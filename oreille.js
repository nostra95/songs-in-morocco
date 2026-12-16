/* Page Oreille : quiz notes / accords (guitare, piano, oud, qanoun) et quiz maqamat
   (extraits générés au quart de ton près, puis chansons connues intégrées depuis YouTube). */
(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("oreille:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("oreille:" + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } },
  };
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const mod = (x, n) => ((x % n) + n) % n;

  // ---------- Réglages ----------
  const st = {
    tab: store.get("tab", "nc"),
    mode: store.get("mode", { nc: "notes", mq: "gen" }),
    level: store.get("level", { notes: 1, chords: 1, gen: 1, songs: 1 }),
    inst: store.get("inst", { notes: "piano", chords: "guitar", gen: "oud" }),
    genre: store.get("genre", "all"),
    fr: store.get("fr", true),
  };
  const save = () => ["tab", "mode", "level", "inst", "genre", "fr"].forEach((k) => store.set(k, st[k]));
  const stats = store.get("stats", {}); // clé « mode:niveau » → { best, passes }
  const allTime = store.get("all", { ok: 0, n: 0, best: 0 });

  // ---------- Audio ----------
  let ctx = null, master = null;
  async function audio(inst) {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") await ctx.resume();
    Inst.init(ctx, master);
    if (inst === "piano") await Inst.preload("piano");
    return ctx;
  }
  const INSTS = { guitar: "Guitare", piano: "Piano", oud: "Oud", qanun: "Qanoun" };
  let playId = 0;
  function stopSound() { playId++; if (ctx) Inst.stop(); }

  // ---------- Noms ----------
  const N_FR = ["Do", "Do♯", "Ré", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "Si♭", "Si"];
  const N_EN = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"];
  const pcName = (pc) => (st.fr ? N_FR : N_EN)[mod(pc, 12)];
  const pcBoth = (pc) => `${N_FR[mod(pc, 12)]} (${N_EN[mod(pc, 12)]})`;
  const NAT = [0, 2, 4, 5, 7, 9, 11];

  // ---------- Accords ----------
  const Q = {
    maj: { iv: [0, 4, 7], sym: "", fr: "Majeur", why: "fondamentale + tierce majeure (4 demi-tons) + quinte : stable et lumineux." },
    min: { iv: [0, 3, 7], sym: "m", fr: "Mineur", why: "fondamentale + tierce mineure (3 demi-tons) + quinte : plus sombre, mélancolique." },
    dim: { iv: [0, 3, 6], sym: "dim", fr: "Diminué (°)", why: "deux tierces mineures empilées, quinte diminuée : très tendu, il veut se résoudre." },
    aug: { iv: [0, 4, 8], sym: "aug", fr: "Augmenté (+)", why: "deux tierces majeures empilées, quinte augmentée : flottant, comme en suspens." },
    dom7: { iv: [0, 4, 7, 10], sym: "7", fr: "Septième (7)", why: "accord majeur + 7e mineure : la tension de la dominante, qui appelle l'accord suivant (le E7 avant Am)." },
    maj7: { iv: [0, 4, 7, 11], sym: "maj7", fr: "Majeur 7 (maj7)", why: "accord majeur + 7e majeure (un demi-ton sous l'octave) : doux, rêveur, jazzy." },
    m7: { iv: [0, 3, 7, 10], sym: "m7", fr: "Mineur 7 (m7)", why: "accord mineur + 7e mineure : mineur adouci, souple, très soul." },
    sus2: { iv: [0, 2, 7], sym: "sus2", fr: "Sus2", why: "pas de tierce, une seconde à la place : ouvert, ni majeur ni mineur." },
    sus4: { iv: [0, 5, 7], sym: "sus4", fr: "Sus4", why: "pas de tierce, une quarte à la place : suspendu, il « attend » de redescendre sur la tierce." },
  };
  const chordName = (root, q) => `${pcName(root)}${st.fr && Q[q].sym ? " " : ""}${Q[q].sym}`;
  // Tonalité de La mineur : les accords des grilles Am – G – F – E de la setlist
  const KEY_AM = [
    { r: 9, q: "min", deg: "i", fn: "l'accord de repos (tonique) : tout revient à lui." },
    { r: 2, q: "min", deg: "iv", fn: "la sous-dominante mineure : elle s'éloigne doucement de Am." },
    { r: 4, q: "maj", deg: "V", fn: "la dominante majeure (sol♯ = sensible) : elle appelle le retour à Am. C'est le E de tes grilles Am – G – F – E." },
    { r: 4, q: "dom7", deg: "V7", fn: "la dominante avec 7e : encore plus de tension vers Am." },
    { r: 7, q: "maj", deg: "VII", fn: "un ton sous Am : la descente Am – G – F – E commence par lui." },
    { r: 5, q: "maj", deg: "VI", fn: "l'accord majeur sur la 6e : chaleureux, il prépare souvent le E." },
    { r: 0, q: "maj", deg: "III", fn: "le relatif majeur de Am : la même couleur que Do majeur, plus lumineux." },
  ];

  // ---------- Maqamat ----------
  const MQ = SD.MAQAMAT; // clé → [arabe, latin, degrés en cents]
  const MAIN8 = ["rast", "bayati", "hijaz", "nahawand", "kurd", "saba", "sikah", "ajam"];
  const ALL = Object.keys(MQ);
  const FAMILY = { rast: "rast", mahur: "rast", suznak: "rast", bayati: "bayati", bayati_shuri: "bayati", hijaz: "hijaz", hijazkar: "hijaz", hijazkar_kurd: "kurd",
    nahawand: "nahawand", nahawand_h: "nahawand", kurd: "kurd", saba: "saba", sikah: "sikah", huzam: "sikah", ajam: "ajam", jiharkah: "ajam", nikriz: "nikriz", nawa_athar: "nikriz", athar_kurd: "nikriz" };
  // Qarar traditionnel (cents au-dessus de Do)
  const HOME = { rast: 0, mahur: 0, suznak: 0, bayati: 200, bayati_shuri: 200, hijaz: 200, hijazkar: 0, hijazkar_kurd: 0,
    nahawand: 0, nahawand_h: 0, kurd: 200, saba: 200, sikah: 350, huzam: 350, ajam: 1000, jiharkah: 500, nikriz: 0, nawa_athar: 0, athar_kurd: 0 };
  const SIG = {
    rast: "Tierce « entre deux » (sur Do : do ré mi½♭ fa) : ni majeure ni mineure, chaleureuse et noble. Le même jins revient sur la quinte, avec une 7e elle aussi demi-bémol.",
    mahur: "Rast en bas (tierce demi-bémol), mais une vraie 7e majeure en haut : plus brillant que le Rast.",
    suznak: "Rast en bas, Hijaz sur la quinte (sur Do : sol la♭ si♮ do) : début chaleureux, puis une montée très orientale.",
    bayati: "Seconde courte de ¾ de ton au départ (sur Ré : ré mi½♭ fa sol) : mineur doux et oriental. La mélodie aime se poser sur la quarte.",
    bayati_shuri: "Bayati en bas, puis un Hijaz posé sur la quarte : la quinte est abaissée, très émouvant.",
    hijaz: "Un grand saut d'un ton et demi entre la 2e et la 3e note (sur Ré : ré mi♭ fa♯ sol) : la couleur « orientale » la plus reconnaissable, tendue et nostalgique.",
    hijazkar: "Deux jins Hijaz l'un sur l'autre (sur Do : do ré♭ mi fa / sol la♭ si do) : la seconde augmentée en bas et en haut.",
    hijazkar_kurd: "Kurd en bas (sur Do : do ré♭ mi♭ fa), Hijaz en haut (sol la♭ si do) : sombre, puis une montée brillante vers l'octave.",
    nahawand: "La gamme mineure (sur Do : do ré mi♭ fa sol la♭ si♭), souvent avec la 7e haussée en montant : couleur romantique, proche du mineur occidental.",
    nahawand_h: "Mineur harmonique : la sensible (si♮ sur Do) crée un saut d'un ton et demi avec la 6e, et mène fort vers le qarar.",
    kurd: "Un demi-ton juste au-dessus du qarar (sur Ré : ré mi♭ fa sol) : mineur sombre et doux, sans quart de ton. Le maqam dominant de la variété arabe moderne.",
    saba: "Une 4te abaissée (sur Ré : ré mi½♭ fa sol♭) : la mélodie semble tomber d'un cran au moment de monter. Le maqam le plus triste, il monte peu.",
    sikah: "Le qarar lui-même est un quart de ton (mi½♭) : la note de repos sonne « entre deux ». Très présent dans le tarab et les chants religieux.",
    huzam: "Sikah en bas (qarar en quart de ton), puis un Hijaz sur la 3e : quart de ton et seconde augmentée réunis, très coloré.",
    ajam: "La gamme majeure (sur Si♭ : si♭ do ré mi♭ fa sol la) : lumineux, festif, sans quart de ton.",
    jiharkah: "Majeur, mais avec une 7e demi-bémol : un majeur « oriental », un peu voilé en haut.",
    nikriz: "Seconde augmentée entre la 3e et la 4te (sur Do : do ré mi♭ fa♯ sol) : très présent dans la musique populaire.",
    nawa_athar: "Nikriz en bas, Hijaz en haut : deux secondes augmentées, très dramatique.",
    athar_kurd: "Kurd sur le qarar puis une 4te augmentée : sombre et dramatique, rare.",
  };
  const mqLabel = (k) => `${MQ[k][1]} · ${MQ[k][0]}`;
  // Noms des notes d'un maqam posé sur un qarar donné (orthographe arabe : une lettre par degré)
  function mqNotes(k, tonic) {
    return SD.spellScale(tonic, MQ[k][2]).map((n) => (st.fr ? n.fr : n.west));
  }

  // Phrase mélodique idiomatique (degrés : -1 = sous le qarar, 7 = octave)
  const OPEN = [[0, 1, 2, 3, 2, 1, 2], [0, 1, 2, 1, 2, 3, 4, 3], [4, 3, 2, 3, 4, 5, 4], [0, 2, 1, 3, 2, 4], [-1, 0, 1, 2, 1, 2, 3], [2, 3, 4, 5, 6, 5, 4]];
  const CLOSE = [[3, 2, 1, 0], [4, 3, 2, 1, 0], [2, 1, 0, -1, 0], [3, 2, 1, 2, 1, 0], [5, 4, 3, 2, 1, 0]];
  function degCents(k, d) {
    const g = MQ[k][2];
    if (d === 7) return 1200;
    if (d < 0) return g[mod(d, 7)] - 1200;
    if (d > 7) return 1200 + g[d - 7];
    return g[d];
  }
  // need : degrés qui distinguent ce maqam des autres choix ; la phrase passe forcément par eux
  function mqEvents(k, kind, tonic, beat, need) {
    // tonic (cents au-dessus de Do) → hauteur MIDI du qarar entre Ré3 et Ré4
    let m0 = 48 + tonic / 100; while (m0 < 50) m0 += 12; while (m0 >= 62) m0 -= 12;
    const ev = [];
    let t = 0;
    const add = (d, len, vol) => { ev.push({ m: m0 + degCents(k, d) / 100, t, d: len * beat, v: vol || 1 }); t += len * beat; };
    if (kind === "scale") {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((d, i) => add(d, i === 7 ? 1.5 : 1));
      [6, 5, 4, 3, 2, 1, 0].forEach((d, i) => add(d, i === 6 ? 2 : 1));
    } else {
      let a = pick(OPEN).slice();
      const b = pick(CLOSE), used = new Set(a.concat(b));
      const miss = (need || []).filter((d) => !used.has(d));
      if (miss.some((d) => d >= 4)) a = a.concat([4, 5, 6, 7, 6, 5, 4, 3]);
      if (miss.some((d) => d < 4)) a = a.concat([0, 1, 2, 3, 2, 1]);
      const rhythm = [1, .5, .5, 1, .5, .5, 1, 1, .5, .5];
      a.forEach((d, i) => add(d, rhythm[i % rhythm.length]));
      t += .5 * beat;
      b.forEach((d, i) => add(d, i === b.length - 1 ? 2.2 : (i % 2 ? .5 : 1)));
    }
    return { ev, m0, len: t };
  }

  // ---------- Chansons (maqam sourcé, vidéo sur YouTube) ----------
  const GENRES = { all: "Tous les styles", eg: "Tarab égyptien", lb: "Libanais", sy: "Syrien", ma: "Tarab marocain", ar: "Variété arabe" };
  const SRC = {
    ml: (page, label) => [label || "Sami Abu Shumays, maqamlessons.com (analyse phrase par phrase)", "https://maqamlessons.com/analysis/" + page],
    noon: ["Noon Post, « هيمنة الكرد » (exemples de chansons par maqam)", "https://www.noonpost.com/37687/"],
    mw: ["Mawdoo3, « شرح مقام الكرد » (liste de chansons en Kurd)", "https://mawdoo3.com/%D8%B4%D8%B1%D8%AD_%D9%85%D9%82%D8%A7%D9%85_%D8%A7%D9%84%D9%83%D8%B1%D8%AF"],
    yt: (id, label) => [label, "https://www.youtube.com/watch?v=" + id],
  };
  const SONGS = [
    { id: "enta-omri", t: "Enta Omri", ar: "انت عمري", a: "Oum Kalthoum (musique : M. Abdel Wahab)", g: "eg", mq: "kurd", tonic: 900, yt: "mvJOkNKib00",
      why: "La célèbre introduction est en Kurd sur La : la – si♭ – do – ré – mi – fa – sol. Écoute la phrase d'ouverture qui tourne autour de la et sol, puis monte la, si♭, do, ré : le si♭ un demi-ton au-dessus du qarar donne cette couleur mineure sombre et tendre, sans aucun quart de ton.",
      src: [["Wikipédia (EN), « Inta Omri » : maqam Kurd", "https://en.wikipedia.org/wiki/Inta_Omri"], SRC.yt("m8fJ5h8td0w", "Partition de l'introduction note par note (Maestro Ahmed Baraou) : « مقام الكرد على لا »")] },
    { id: "nahr", t: "El Nahr El Khaled", ar: "النهر الخالد", a: "Mohamed Abdel Wahab", g: "eg", mq: "kurd", yt: "OFcq7KMWOKI",
      why: "Mélodie en Kurd : écoute comme chaque phrase redescend vers le qarar par un demi-ton (la 2de mineure), sans note « entre deux ». C'est ce demi-ton au-dessus de la note de repos qui distingue le Kurd du Nahawand (un ton entier) et du Bayati (¾ de ton).",
      src: [SRC.noon] },
    { id: "bahlam", t: "Bahlam Bik", ar: "بحلم بيك", a: "Abdel Halim Hafez", g: "eg", mq: "hijaz", yt: "zvSVQzCl8ec",
      why: "Le Hijaz s'entend dès que la mélodie monte du qarar : petite seconde, puis un grand saut d'un ton et demi (ré – mi♭ – fa♯ sur Ré). Ce saut, typique des musiques orientales, donne la tension douce-amère de la chanson.",
      src: [SRC.noon] },
    { id: "ghannili", t: "Ghannili Shwaya Shwaya", ar: "غنيلي شوي شوي", a: "Oum Kalthoum (musique : Zakariya Ahmad)", g: "eg", mq: "suznak", yt: "Ik9I7OZr5x8",
      why: "Famille Rast : le bas est un Rast (tierce demi-bémol, mi½♭ sur Do), mais quand la mélodie monte au-dessus de la quinte, elle prend un Hijaz (la♭ puis si♮ sur Do) au lieu du Rast supérieur. C'est ce Hijaz sur la quinte qui fait le Suznak. MaqamWorld la donne comme exemple de Suznak (1945) ; maqamlessons la range parmi les chansons de la famille Rast.",
      src: [["MaqamWorld, page Suznak (exemple : « Ghannili Shwayy », 1945)", "https://www.maqamworld.com/en/maqam/suznak.php"], SRC.ml("rast.html", "maqamlessons.com : page Rast (« Ghannili Shwayya »)")], avoid: ["rast", "mahur"] },
    { id: "lissa", t: "Lessa Faker", ar: "لسه فاكر", a: "Oum Kalthoum", g: "eg", mq: "ajam", yt: "Zp9g7sZ6guY",
      why: "Le début et la fin sont en Ajam (gamme majeure). Au milieu, la mélodie voyage : Hijaz et Bayati sur la quinte, un passage en Saba, puis le retour à l'Ajam, souvent annoncé par une 6te haussée. Le maqam principal est celui où la chanson commence et se termine : l'Ajam.",
      src: [SRC.ml("lissafakir.html")] },
    { id: "baeed", t: "Ba'id Annak", ar: "بعيد عنك", a: "Oum Kalthoum", g: "eg", mq: "bayati", tonic: 900, yt: "5jyhKjwbSQA",
      why: "Bayati sur La : la – si½♭ – do – ré. La 2de, trop basse pour un si, trop haute pour un si♭, est la signature du Bayati. La chanson alterne entre le Bayati sur le qarar et un Nahawand posé sur la quarte (ré), avec des montées en Ajam sur la 6e.",
      src: [SRC.ml("ba3eed3annak.html"), SRC.yt("0nuNpXqxFeI", "Partition note par note (Maestro Ahmed Baraou) : « مقام البياتي على لا »")] },
    { id: "nora", t: "Noura Ya Noura", ar: "نورا يا نورا", a: "Farid El Atrache", g: "eg", mq: "bayati", yt: "J0ZWTTnWADY",
      why: "Farid El Atrache composait beaucoup en Bayati. Ici, le refrain se pose sur le Bayati du qarar (2de de ¾ de ton) ; les couplets montent sur la quarte en Rast ou en Nahawand, et le mawwal reste longtemps en Rast sur la quarte avant de revenir au Bayati.",
      src: [SRC.ml("bayati.html", "maqamlessons.com : page Bayati (« Nura Nura »)")] },
    { id: "ya-tair", t: "Ya Tayr", ar: "يا طير", a: "Fairouz", g: "lb", mq: "ajam", yt: "U5eLSMTXCUk",
      why: "Mélodie en Ajam, c'est-à-dire en majeur : toutes les notes se jouent au piano, la tierce est franchement majeure. C'est cette clarté, sans tension orientale, qui donne le côté chant d'oiseau lumineux.",
      src: [SRC.noon] },
    { id: "sallimli", t: "Sallimli Alayh", ar: "سلملي عليه", a: "Fairouz", g: "lb", mq: "bayati", yt: "a7G6jXr65Ek",
      why: "Bayati : écoute la note juste au-dessus du qarar, plus basse qu'au piano (¾ de ton). La mélodie oscille entre le qarar et la quarte, le mouvement typique du Bayati.",
      src: [SRC.noon] },
    { id: "nassam", t: "Nassam Alayna El Hawa", ar: "نسّم علينا الهوى", a: "Fairouz", g: "lb", mq: "kurd", yt: "PY1Ue0ykOrA",
      why: "Kurd : la mélodie retombe sur le qarar par un demi-ton, sans quart de ton, ce qui donne la nostalgie douce de la chanson. Compare avec le Bayati : la même descente y est plus large (¾ de ton) et plus « orientale ».",
      src: [SRC.mw] },
    { id: "ana-la-habibi", t: "Ana La Habibi", ar: "أنا لحبيبي", a: "Fairouz", g: "lb", mq: "kurd", yt: "5UAMf21kPk4",
      why: "Kurd : petite seconde (un demi-ton) juste au-dessus de la note de repos, puis une gamme mineure. Pas de saut oriental ni de quart de ton : c'est la simplicité du Kurd.",
      src: [SRC.mw] },
    { id: "mal-sham", t: "Ya Mal El Sham", ar: "يا مال الشام", a: "Sabah Fakhri", g: "sy", mq: "rast", yt: "xM4ZHV8P2g0",
      why: "Un classique alépin en Rast (en Syrie, on dit : « si ta nuit doit être longue, chante en Rast »). Tierce demi-bémol au-dessus du qarar, appuis sur la quinte : écoute la tierce du refrain, ni majeure ni mineure.",
      src: [SRC.ml("rast.html", "maqamlessons.com : page Rast (« Ya Maal ish-Sham »)")] },
    { id: "lamma-bada", t: "Lamma Bada Yatathanna", ar: "لما بدا يتثنى", a: "Sabah Fakhri", g: "sy", mq: "nahawand", yt: "-FT2x_HFJAc",
      why: "Muwashshah en Nahawand (rythme samai thaqil à 10 temps). C'est une couleur mineure, avec une 7e haussée qui mène au qarar (mineur harmonique). Aucun quart de ton : la mélodie se joue entièrement au piano.",
      src: [["Wikipédia (EN), « Lamma Bada Yatathanna » : maqam Nahawand", "https://en.wikipedia.org/wiki/Lamma_Bada_Yatathanna"]] },
    { id: "jadaka", t: "Jadaka El Ghaith", ar: "جادك الغيث", a: "Sabah Fakhri", g: "sy", mq: "huzam", yt: "MWyo0R88Oug",
      why: "Famille Sikah : le qarar lui-même est un quart de ton (mi½♭). Écoute le grand saut d'un ton et demi juste au-dessus de la 3e (un jins Hijaz posé sur la 3e) : c'est ce Hijaz qui fait du Sikah un Huzam. La fin de chaque couplet revient se poser sur le qarar « entre deux ».",
      src: [SRC.yt("79_uX5-Hjvg", "MuSikah (fiche du muwashshah) : « Maqam Huzam (famille Sikah) »"), SRC.ml("sikah.html", "maqamlessons.com : analyse Sikah 1 / Hijaz 3")], avoid: ["sikah"] },
    { id: "yamurru", t: "Yamurru Ujban", ar: "يمر عجبا", a: "Sabah Fakhri", g: "sy", mq: "kurd", yt: "DLYHDzaWU_E",
      why: "Kurd : un demi-ton juste au-dessus du qarar, aucune note « entre deux », et un Nahawand sur la quarte. Les phrases redescendent se poser sur le qarar par ce demi-ton. MaqamWorld et Mawdoo3 la classent en Kurd ; la fiche MuSikah parle de Hijazkar Kurd, la variante ancienne du Kurd avec une sensible vers l'octave.",
      src: [["MaqamWorld, page Kurd (exemple : « Yamurru 'Ujuban »)", "https://www.maqamworld.com/en/maqam/kurd.php"], SRC.mw, SRC.yt("c5pi-SOlXQc", "MuSikah (fiche du muwashshah) : « Maqam Hijaz-Kar Kurd (famille Kurd) »")], avoid: ["hijazkar_kurd"] },
    { id: "yalli", t: "Yalli Ta'abna Snin Fi Hawah", ar: "يلي تعبنا سنين في هواه", a: "George Wassouf", g: "sy", mq: "sikah", yt: "dCaditHErFw",
      why: "Sikah : la note de repos est elle-même un quart de ton. La voix de Wassouf finit ses phrases sur une note qui semble légèrement « fausse » au piano : c'est le qarar du Sikah, entre mi♭ et mi.",
      src: [SRC.noon] },
    { id: "zidini", t: "Zidini Ishqan", ar: "زيديني عشقا", a: "Kadim Al Sahir", g: "ar", mq: "nahawand", yt: "ACXtwSqQOxw",
      why: "Nahawand : une gamme mineure, ample et romantique, sans quart de ton. La mélodie monte en mineur et la 7e haussée revient souvent vers le qarar, une couleur proche de la musique classique occidentale.",
      src: [SRC.noon] },
    { id: "amaken", t: "Al Amaken", ar: "الأماكن", a: "Mohammed Abdu", g: "ar", mq: "saba", yt: "DRBUHKmElkY",
      why: "Saba : la 4te est abaissée, la mélodie semble « tomber » au moment où elle devrait monter. C'est le maqam de la plainte et de la nostalgie, et la chanson reste dans le grave du maqam, comme le Saba le veut.",
      src: [SRC.noon] },
    { id: "3daqat", t: "3 Daqat", ar: "ثلاث دقات", a: "Abu ft. Yousra", g: "ar", mq: "ajam", yt: "ejvpVhvKesM",
      why: "Ajam, c'est-à-dire la gamme majeure : la tierce majeure franche et l'absence de tension orientale donnent ce côté joyeux et dansant. Une des chansons arabes les plus écoutées, la preuve qu'un succès peut sortir du Kurd.",
      src: [SRC.noon] },
    { id: "waed", t: "Waed Menni", ar: "وعد مني", a: "Rahma Riad", g: "ar", mq: "bayati", yt: "qqVsf_k1yN8",
      why: "Bayati : la 2de au-dessus du qarar est un ¾ de ton, plus basse qu'au piano. C'est cette note qui donne à la chanson sa couleur orientale, sur une production pop.",
      src: [SRC.noon] },
    { id: "sattar", t: "Ya Sattar", ar: "يا ستار", a: "Mohamed Hamaki", g: "ar", mq: "bayati", yt: "FBo8LCQqODQ",
      why: "Bayati dans la pop égyptienne : écoute la note juste au-dessus du qarar, un peu basse. Le refrain s'appuie sur la quarte puis redescend au qarar, le chemin classique du Bayati.",
      src: [SRC.noon] },
    { id: "harramt", t: "Harramt Ahebbak", ar: "حرمت أحبك", a: "Warda", g: "ar", mq: "hijazkar", yt: "JG7fhlJO3X4",
      why: "La chanson s'ouvre et se ferme en Hijazkar (le Hijaz sur l'octave, avec une 7e majeure). Au milieu, Warda descend en Nikriz sur la quarte, puis en Hijaz sur le qarar, avec un Nahawand marqué sur la quarte dans les couplets.",
      src: [SRC.ml("hijazandhijazkar.html")], avoid: ["hijaz"] },
    { id: "mabrouk", t: "Mabrouk", ar: "مبروك", a: "Balqees", g: "ar", mq: "hijaz", yt: "Rh9M8EBs6bw",
      why: "Hijaz : le grand saut d'un ton et demi entre la 2e et la 3e note de la mélodie. C'est le son « oriental » que tout le monde reconnaît.",
      src: [SRC.noon] },
    { id: "ma-ana", t: "Ma Ana Illa Bashar", ar: "ما أنا إلا بشر", a: "Abdelwahab Doukkali", g: "ma", mq: "rast", tonic: 500, yt: "QIkuxDfUVW4",
      why: "Rast sur Fa : fa – sol – la½♭ – si♭ – do – ré – mi½♭ – fa. Le la demi-bémol (la tierce) n'existe pas au piano. Écoute « ما أنا إلا بشر » qui part de fa et sol : quand la mélodie touche le la, il sonne « entre deux ». En descendant, le mi devient un vrai mi♭, comme le veut le Rast.",
      src: [SRC.yt("WfG3Ii752hk", "Partition note par note (Maestro Ahmed Baraou) : « مقام الراست على فا »")] },
    { id: "marsoul", t: "Marsoul El Hob", ar: "مرسول الحب", a: "Abdelwahab Doukkali", g: "ma", mq: "bayati", tonic: 700, yt: "9ERqo9x2zJc",
      why: "Bayati sur Sol : sol – la½♭ – si♭ – do – ré – mi♭ – fa. L'introduction tourne autour de sol et du la demi-bémol juste au-dessus, une seconde de ¾ de ton. C'est la signature du Bayati, le maqam le plus chanté.",
      src: [SRC.yt("sNlfwqG5x0M", "Partition note par note (Maestro Ahmed Baraou) : « مقام البياتي على صول »")] },
    { id: "waqtach", t: "Waqtach Tghanni Ya Qalbi", ar: "وقتاش تغني يا قلبي", a: "Mohamed El Hayani", g: "ma", mq: "rast", tonic: 0, yt: "ClgDRv8Kdqc",
      why: "Rast sur Do : do – ré – mi½♭ – fa – sol – la – si½♭. L'introduction joue mi½♭, fa, sol, fa, mi, ré, do autour de cette tierce « entre deux ». Un passage module en Suznak (la♭ et si♮ en haut) avant de revenir au Rast.",
      src: [SRC.yt("A72uHmjRKy0", "Partition note par note (Maestro Ahmed Baraou) : « مقام الراست على دو » + passage Suznak")] },
  ];

  // ---------- Exercices et niveaux ----------
  const MODES = {
    nc: [["notes", "Notes"], ["chords", "Accords"]],
    mq: [["gen", "Extraits générés"], ["songs", "Chansons"]],
  };
  const LEVELS = {
    notes: [
      { n: 1, t: "Naturelles", d: "Un Do de référence, puis une note blanche (Do à Si) : laquelle ?" },
      { n: 2, t: "Chromatique", d: "Un Do de référence, puis n'importe laquelle des 12 notes." },
      { n: 3, t: "Deux octaves", d: "Référence Do, puis une note sur deux octaves : retrouve son nom, quelle que soit l'octave." },
      { n: 4, t: "Sans référence", d: "Aucune référence : reconnais la note blanche « à froid » (oreille absolue)." },
    ],
    chords: [
      { n: 1, t: "Maj / min / dim", d: "Majeur, mineur ou diminué ? La couleur de base des accords." },
      { n: 2, t: "+ 7 et sus4", d: "Majeur, mineur, septième ou sus4." },
      { n: 3, t: "Enrichis", d: "Neuf couleurs : maj7, m7, 7, dim, aug, sus2, sus4…" },
      { n: 4, t: "En La mineur", d: "L'accord Am de référence, puis un accord de la tonalité : Am, Dm, E, E7, G, F ou C (les grilles de ta setlist)." },
    ],
    gen: [
      { n: 1, t: "Gammes · 8 grands", d: "La gamme montante et descendante des 8 grands maqamat : Rast, Bayati, Sikah, Saba, Hijaz, Nahawand, Kurd, Ajam (quarts de ton compris)." },
      { n: 2, t: "Phrases · 8 grands", d: "Une courte phrase mélodique, comme une taqsima, sur l'un des 8 grands maqamat, avec un qarar qui change." },
      { n: 3, t: "Gammes · les 19", d: "Les gammes des 19 maqamat du site : les 8 grands et leurs branches (Mahur, Suznak, Bayati Shuri, Hijazkar, Huzam, Nikriz…)." },
      { n: 4, t: "Phrases · les 19", d: "Phrases sur les 19 maqamat, avec des choix de la même famille : le niveau expert." },
    ],
    songs: [{ n: 1, t: "Chansons", d: "Écoute le début du chant et la fin des phrases, là où la mélodie se pose sur le qarar, puis choisis le maqam." }],
  };

  // ---------- État du quiz ----------
  let q = null;            // question en cours
  let series = null;       // { key, list: [bool], total }
  let songQueue = [];
  const SERIES = 10;
  const curMode = () => st.mode[st.tab];
  const curLevel = () => st.level[curMode()] || 1;
  const keyOf = () => `${curMode()}:${curMode() === "songs" ? st.genre : curLevel()}`;

  // ---------- Génération des questions ----------
  function choicesFrom(answer, pool, n) {
    const others = shuffle(pool.filter((x) => x !== answer)).slice(0, n - 1);
    return shuffle([answer, ...others]);
  }
  function makeQuestion() {
    const mode = curMode(), lv = curLevel();
    if (mode === "notes") {
      const pool = lv === 2 ? [...Array(12).keys()] : NAT;
      const pc = pick(pool);
      let m = 60 + pc;
      if (lv === 3) m = pick([48, 60]) + pc;
      const opts = choicesFrom(pc, lv === 2 ? [...Array(12).keys()] : NAT, 4);
      return { mode, ans: pc, opts, m, ref: lv !== 4, label: (x) => pcName(x) };
    }
    if (mode === "chords") {
      if (lv === 4) {
        const ch = pick(KEY_AM.slice(1).concat(KEY_AM.slice(0, 1)));
        const ids = KEY_AM.map((c, i) => i), ai = KEY_AM.indexOf(ch);
        return { mode, key: true, ans: ai, opts: choicesFrom(ai, ids, 4), ch, label: (i) => chordName(KEY_AM[i].r, KEY_AM[i].q) };
      }
      const pool = lv === 1 ? ["maj", "min", "dim"] : lv === 2 ? ["maj", "min", "dom7", "sus4"] : Object.keys(Q);
      const qq = pick(pool), root = rnd(12);
      return { mode, ans: qq, opts: choicesFrom(qq, pool, lv === 1 ? 3 : 4), root, label: (x) => Q[x].fr };
    }
    if (mode === "gen") {
      const pool = lv <= 2 ? MAIN8 : ALL;
      const k = pick(pool);
      let opts;
      if (lv === 4) {
        const fam = ALL.filter((x) => x !== k && (FAMILY[x] === FAMILY[k] || MQ[x][2].slice(0, 4).join() === MQ[k][2].slice(0, 4).join()));
        const near = shuffle(fam).slice(0, 2);
        opts = shuffle([k, ...near, ...shuffle(ALL.filter((x) => x !== k && !near.includes(x))).slice(0, 3 - near.length)]);
      } else opts = choicesFrom(k, pool, 4);
      const kind = lv === 1 || lv === 3 ? "scale" : "phrase";
      const tonic = kind === "phrase" ? pick([0, 200, 500, 700, 900, 1000].concat([HOME[k]])) : HOME[k];
      const beat = kind === "scale" ? .42 : .3;
      // degrés où la bonne réponse diffère d'au moins un autre choix
      const need = [1, 2, 3, 4, 5, 6].filter((d) => opts.some((o) => o !== k && MQ[o][2][d] !== MQ[k][2][d]));
      return { mode, ans: k, opts, tonic, kind, beat, mel: mqEvents(k, kind, tonic, beat, need), label: (x) => mqLabel(x) };
    }
    // chansons
    if (!songQueue.length) songQueue = shuffle(SONGS.filter((s) => st.genre === "all" || s.g === st.genre));
    const s = songQueue.shift();
    const pool = MAIN8.filter((x) => x !== s.mq && !(s.avoid || []).includes(x) && FAMILY[x] !== FAMILY[s.mq]);
    const opts = shuffle([s.mq, ...shuffle(pool).slice(0, 3)]);
    return { mode, ans: s.mq, opts, song: s, label: (x) => mqLabel(x) };
  }

  // ---------- Lecture ----------
  const instOf = () => st.inst[curMode()] || "piano";
  async function playNote(m, at, inst, len) { Inst.note(inst, m, at, len || 1.4); }
  function chordNotes(root, iv, inst) {
    // Guitare/cordes : basse grave + accord ouvert ; piano : basse + accord serré au médium
    let r = 40 + mod(root - 4, 12); // de Mi2 à Ré#3
    const up = iv.map((x) => r + 12 + x);
    const notes = [r, ...up];
    if (iv.length === 3) notes.push(r + 24);
    return inst === "piano" ? notes.map((x) => x + 12) : notes;
  }
  function strum(notes, at, inst, gap, len) { notes.forEach((m, i) => Inst.note(inst, m, at + i * gap, (len || 2.2) - i * gap, i ? .75 : .9)); }
  async function playQuestion(opt) {
    if (!q) return;
    const o = opt || {};
    const inst = q.mode === "songs" ? "oud" : instOf();
    stopSound();
    const id = playId;
    await audio(inst);
    if (id !== playId) return;
    const t0 = ctx.currentTime + .08;
    if (q.mode === "notes") {
      let t = t0;
      if (q.ref && !o.noRef) { playNote(60, t, inst, 1.1); t += 1.3; }
      if (!o.refOnly) playNote(q.m, t, inst, 1.6);
    } else if (q.mode === "chords") {
      const gap = o.arp ? .32 : inst === "piano" ? .012 : inst === "guitar" ? .028 : .06;
      let t = t0;
      if (q.key) {
        if (!o.noRef) { strum(chordNotes(9, Q.min.iv, inst), t, inst, inst === "piano" ? .012 : .028, 1.6); t += 1.9; }
        if (!o.refOnly) strum(chordNotes(q.ch.r, Q[q.ch.q].iv, inst), t, inst, gap, 2.4);
      } else strum(chordNotes(q.root, Q[q.ans].iv, inst), t, inst, gap, 2.6);
    } else if (q.mode === "gen") {
      const k = o.as || q.ans, slow = o.slow ? 1.5 : 1;
      // pour comparer : la même phrase, degré par degré, dans l'autre maqam
      const ev = o.as ? q.mel.ev.map((e) => Object.assign({}, e, { m: q.mel.m0 + degCents(k, degreeIndex(q.ans, e.m - q.mel.m0)) / 100 })) : q.mel.ev;
      Inst.note(inst, q.mel.m0 - 12, t0, 2.5, .5);
      ev.forEach((e) => Inst.note(inst, e.m, t0 + e.t * slow, e.d * slow + .15, e.v));
      const end = Math.max(...ev.map((e) => e.t + e.d)) * slow;
      Inst.note(inst, q.mel.m0 - 12, t0 + end - .3, 2.2, .45);
    } else if (q.mode === "songs" && o.scale) {
      const k = o.as || q.ans, s = q.song;
      const mel = mqEvents(k, "scale", s.tonic !== undefined ? s.tonic : HOME[k], .38);
      mel.ev.forEach((e) => Inst.note(inst, e.m, t0 + e.t, e.d + .15, e.v));
    }
  }
  // degré (0..7, -1) le plus proche d'un intervalle en cents dans un maqam
  function degreeIndex(k, semis) {
    const c = semis * 100; let best = 0, err = 1e9;
    for (let d = -1; d <= 8; d++) { const e = Math.abs(degCents(k, d) - c); if (e < err) { err = e; best = d; } }
    return best;
  }

  // ---------- Affichage ----------
  function renderTabs() {
    document.querySelectorAll(".ear-tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === st.tab)));
    const lab = st.tab === "lab";
    document.querySelector(".ear-setup").hidden = lab; $("quiz").hidden = lab; $("ear-how").hidden = lab; $("labo").hidden = !lab;
    if (lab) return;
    $("modes").innerHTML = `<div class="seg">${MODES[st.tab].map(([k, t]) => `<button type="button" data-mode="${k}" aria-pressed="${k === curMode()}">${t}</button>`).join("")}</div>`;
    const mode = curMode(), lv = LEVELS[mode];
    $("levels").hidden = mode === "songs";
    $("levels").innerHTML = mode === "songs" ? "" : lv.map((l) => {
      const s = stats[`${mode}:${l.n}`];
      const badge = s && s.best >= 8 ? `<i class="lv-ok" title="Validé : ${s.best}/10">✓</i>` : s ? `<i class="lv-best">${s.best}/10</i>` : "";
      return `<button type="button" class="lv" data-level="${l.n}" aria-pressed="${l.n === curLevel()}"><b>Niveau ${l.n}</b><span>${l.t}</span>${badge}</button>`;
    }).join("");
    const cur = mode === "songs" ? LEVELS.songs[0] : lv.find((l) => l.n === curLevel());
    $("lvl-desc").textContent = cur.d;
    $("inst-f").hidden = mode === "songs";
    $("inst").innerHTML = Object.entries(INSTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    $("inst").value = instOf();
    $("genre-f").hidden = mode !== "songs";
    $("genre").innerHTML = Object.entries(GENRES).map(([k, v]) => {
      const n = k === "all" ? SONGS.length : SONGS.filter((s) => s.g === k).length;
      return `<option value="${k}">${v} (${n})</option>`;
    }).join("");
    $("genre").value = st.genre;
    $("mq-lib").hidden = st.tab !== "mq";
    $("keys").hidden = mode !== "notes";
    renderLib(); renderKeys();
  }

  // ---------- Bibliothèque des maqamat (écoute libre) ----------
  const FAM_ORDER = [["rast", "Rast"], ["bayati", "Bayati"], ["sikah", "Sikah"], ["saba", "Saba"], ["hijaz", "Hijaz"], ["nahawand", "Nahawand"], ["kurd", "Kurd"], ["ajam", "Ajam"], ["nikriz", "Nikriz"]];
  let libOn = null;
  function renderLib() {
    $("lib-list").innerHTML = FAM_ORDER.map(([f, t]) => `<div class="lib-fam"><span class="lib-ft">${t}</span>${ALL.filter((k) => FAMILY[k] === f).sort((x, y) => (y === f) - (x === f))
      .map((k) => `<button type="button" class="chip lib-b" data-lib="${k}" aria-pressed="${libOn === k}">${esc(MQ[k][1])} <span lang="ar">${esc(MQ[k][0])}</span></button>`).join("")}</div>`).join("");
  }
  async function playLib(k) {
    const inst = st.inst.gen || "oud";
    libOn = k; renderLib();
    const notes = mqNotes(k, HOME[k]);
    $("lib-info").innerHTML = `<b>${esc(MQ[k][1])}</b> <span class="ar-t" lang="ar">${esc(MQ[k][0])}</span> sur ${esc(notes[0])} : ${notes.map((n, i) => `<span class="${MQ[k][2][i] % 100 ? "qt" : ""}">${esc(n)}</span>`).join(" ")}<br>${esc(SIG[k])}`;
    stopSound(); const id = playId;
    await audio(inst); if (id !== playId) return;
    const mel = mqEvents(k, "scale", HOME[k], .36), t0 = ctx.currentTime + .06;
    Inst.note(inst, mel.m0 - 12, t0, 2.4, .45);
    mel.ev.forEach((e) => Inst.note(inst, e.m, t0 + e.t, e.d + .15, e.v));
  }

  // ---------- Clavier de toutes les notes (Do4 → Do5) ----------
  const kbTimers = [];
  function renderKeys() {
    const whites = [0, 2, 4, 5, 7, 9, 11, 12], blacks = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
    $("kb").innerHTML = whites.map((pc) => `<button type="button" class="kw" data-key="${pc}"><span>${esc(pcName(pc))}</span></button>`).join("")
      + blacks.map(([pc, pos]) => `<button type="button" class="kbk" data-key="${pc}" style="left:calc(${pos} * 100% / 8 - 100% / 32)"><span>${esc(pcName(pc))}</span></button>`).join("");
  }
  function flashKey(pc, at) {
    kbTimers.push(setTimeout(() => {
      const b = document.querySelector(`#kb [data-key="${pc}"]`); if (!b) return;
      b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 380);
    }, Math.max(0, (at - ctx.currentTime) * 1000)));
  }
  async function playKeys(list, step) {
    const inst = instOf();
    stopSound(); kbTimers.splice(0).forEach(clearTimeout);
    const id = playId;
    await audio(inst); if (id !== playId) return;
    const t0 = ctx.currentTime + .05;
    list.forEach((pc, i) => { Inst.note(inst, 60 + pc, t0 + i * step, step + .5, .9); flashKey(pc, t0 + i * step); });
  }
  function renderScore() {
    const s = series || { list: [] };
    const ok = s.list.filter(Boolean).length;
    $("sc-ok").textContent = ok; $("sc-n").textContent = s.list.length;
    let streak = 0; for (let i = s.list.length - 1; i >= 0 && s.list[i]; i--) streak++;
    $("sc-streak").textContent = streak; $("sc-best").textContent = allTime.best;
    const total = s.total || SERIES;
    $("dots").innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < s.list.length ? (s.list[i] ? "ok" : "bad") : i === s.list.length ? "cur" : ""}"></i>`).join("");
  }
  function startSeries(autoplay) {
    stopSound();
    if (st.tab === "lab") return;
    songQueue = [];
    const total = curMode() === "songs" ? Math.min(SERIES, SONGS.filter((s) => st.genre === "all" || s.g === st.genre).length) : SERIES;
    series = { key: keyOf(), list: [], total };
    $("q-end").hidden = true;
    nextQuestion(autoplay);
  }
  function ytFacade(s) {
    return `<div class="yt-box"><button type="button" class="yt" data-yt="${s.yt}" style="background-image:url('https://i.ytimg.com/vi/${s.yt}/hqdefault.jpg')" aria-label="Lire « ${esc(s.t)} » sur YouTube"><span>▶</span></button></div>
      <p class="yt-meta"><a href="https://www.youtube.com/watch?v=${s.yt}" target="_blank" rel="noopener">Ouvrir sur YouTube ↗</a></p>`;
  }
  function nextQuestion(autoplay) {
    q = makeQuestion();
    const mode = q.mode;
    $("reveal").hidden = true; $("reveal").innerHTML = ""; $("q-next").hidden = true;
    $("q-ref").hidden = !(mode === "notes" && q.ref) && !(mode === "chords" && q.key);
    $("q-slow").hidden = !(mode === "chords" || mode === "gen");
    $("q-slow").textContent = mode === "chords" ? "♪ En arpège" : "🐢 Plus lent";
    $("q-play").hidden = mode === "songs";
    const n = series.list.length + 1;
    const titles = {
      notes: q.ref ? "Quelle est la 2e note ?" : "Quelle est cette note ?",
      chords: q.key ? "Quel accord suit Am ?" : "Quel type d'accord ?",
      gen: q.kind === "scale" ? "Quel maqam pour cette gamme ?" : "Dans quel maqam est cette phrase ?",
      songs: "Quel est le maqam de cette chanson ?",
    };
    $("q-title").textContent = `${n}. ${titles[mode]}`;
    $("q-sub").innerHTML = mode === "songs"
      ? `<b>${esc(q.song.t)}</b> <span class="ar-t" lang="ar">${esc(q.song.ar)}</span> · ${esc(q.song.a)} <span class="g-chip">${esc(GENRES[q.song.g])}</span>`
      : mode === "notes" && q.ref ? "La première note est un Do (référence)." : mode === "chords" && q.key ? "Le premier accord est Am (référence)." : "";
    $("q-media").innerHTML = mode === "songs" ? ytFacade(q.song) : "";
    $("choices").innerHTML = q.opts.map((o, i) => `<button type="button" class="ch" data-ans="${esc(o)}"><kbd>${i + 1}</kbd><span>${esc(q.label(o))}</span></button>`).join("");
    $("choices").classList.toggle("three", q.opts.length === 3);
    renderScore();
    if (autoplay !== false && mode !== "songs") playQuestion();
  }
  function answer(val) {
    if (!q || q.done) return;
    q.done = true;
    const ok = String(val) === String(q.ans);
    series.list.push(ok);
    allTime.n++; if (ok) allTime.ok++;
    let streak = 0; for (let i = series.list.length - 1; i >= 0 && series.list[i]; i--) streak++;
    allTime.best = Math.max(allTime.best, streak); store.set("all", allTime);
    document.querySelectorAll("#choices .ch").forEach((b) => {
      b.disabled = true;
      if (b.dataset.ans === String(q.ans)) b.classList.add("ok");
      else if (b.dataset.ans === String(val)) b.classList.add("bad");
    });
    q.picked = val;
    showReveal(ok, val);
    renderScore();
    if (series.list.length >= series.total) endSeries();
    else { $("q-next").hidden = false; $("q-next").focus({ preventScroll: true }); }
  }
  function srcList(s) {
    return `<ul class="src">${s.src.map(([l, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a></li>`).join("")}</ul>`;
  }
  function showReveal(ok, val) {
    const head = `<p class="rv-head ${ok ? "ok" : "bad"}">${ok ? "✓ Bonne réponse" : "✗ Pas tout à fait"}</p>`;
    let body = "", btns = "";
    if (q.mode === "notes") {
      body = `<p class="rv-ans">C'était <b>${pcBoth(q.ans)}</b>${q.mode === "notes" && curLevel() === 3 ? `, à l'octave ${q.m < 60 ? "3 (grave)" : "4 (médium)"}` : ""}.</p>`;
      if (!ok) { const d = mod(+val - q.ans, 12), up = d <= 6, n = up ? d : 12 - d; body += `<p>Tu as répondu ${pcBoth(+val)} : ${n} demi-ton${n > 1 ? "s" : ""} ${up ? "au-dessus" : "en dessous"} de la bonne note.</p>`; }
      btns = `<button type="button" class="btn btn-link" data-cmp="ans">▶ La bonne note</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="pick">▶ Ta réponse</button>`}`;
    } else if (q.mode === "chords") {
      if (q.key) {
        const c = q.ch;
        body = `<p class="rv-ans">C'était <b>${chordName(c.r, c.q)}</b> (degré ${c.deg}) : ${esc(c.fn)}</p>`;
      } else body = `<p class="rv-ans">C'était un accord <b>${Q[q.ans].fr}</b> (${chordName(q.root, q.ans)}) : ${Q[q.ans].why}</p>`;
      if (!ok && !q.key) body += `<p>Ta réponse, ${Q[val].fr} : ${Q[val].why}</p>`;
      btns = `<button type="button" class="btn btn-link" data-cmp="ans">▶ Le bon accord</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="pick">▶ Ta réponse</button>`}`;
    } else {
      const k = q.ans;
      const tonic = q.mode === "gen" ? q.tonic : (q.song.tonic !== undefined ? q.song.tonic : null);
      const notes = tonic !== null ? mqNotes(k, tonic) : null;
      body = `<p class="rv-ans">Maqam <b>${esc(MQ[k][1])}</b> <span class="ar-t" lang="ar">${esc(MQ[k][0])}</span>${notes ? ` sur ${esc(notes[0])}` : ""}</p>`;
      if (notes) body += `<p class="rv-notes">${notes.map((n, i) => `<span class="${MQ[k][2][i] % 100 ? "qt" : ""}">${esc(n)}</span>`).join("")}</p>`;
      if (q.mode === "songs") body += `<p class="rv-why"><b>Pourquoi :</b> ${esc(q.song.why)}</p><p class="rv-sig"><b>À retenir du ${esc(MQ[k][1])} :</b> ${esc(SIG[k])}</p><div class="rv-src"><b>Sources :</b>${srcList(q.song)}</div>`;
      else body += `<p class="rv-why"><b>À l'oreille :</b> ${esc(SIG[k])}</p>`;
      if (!ok) body += `<p class="rv-pick">Ta réponse, <b>${esc(MQ[val][1])}</b> : ${esc(SIG[val])}</p>`;
      btns = q.mode === "gen"
        ? `<button type="button" class="btn btn-link" data-cmp="ans">▶ Réécouter (${esc(MQ[k][1])})</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="pick">▶ La même phrase en ${esc(MQ[val][1])}</button>`}`
        : `<button type="button" class="btn btn-link" data-cmp="scale">▶ La gamme du ${esc(MQ[k][1])}${notes ? ` sur ${esc(notes[0])}` : ""}</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="scale-pick">▶ La gamme du ${esc(MQ[val][1])}</button>`}`;
      btns += ` <a class="btn btn-link" href="maqam.html">Voir sur la page Maqam ↗</a>`;
    }
    $("reveal").innerHTML = head + body + `<div class="rv-btns">${btns}</div>`;
    $("reveal").hidden = false;
  }
  function endSeries() {
    const ok = series.list.filter(Boolean).length, key = series.key;
    const s = stats[key] || { best: 0, passes: 0 };
    s.best = Math.max(s.best, ok); if (ok >= 8) s.passes++;
    stats[key] = s; store.set("stats", stats);
    const mode = curMode(), lv = curLevel(), more = mode !== "songs" && lv < LEVELS[mode].length;
    const msg = ok >= 8 ? (more ? "Niveau validé ! Tu peux passer au suivant, ou refaire une série pour confirmer." : "Excellent, niveau validé.")
      : ok >= 5 ? "Pas mal : refais une série en prenant le temps de comparer après chaque erreur." : "Reste sur ce niveau : réécoute plusieurs fois avant de répondre, et compare toujours ta réponse avec la bonne.";
    $("q-end").innerHTML = `<p class="end-score"><b>${ok}/${series.total}</b></p><p>${msg}</p>
      <div class="rv-btns"><button type="button" class="btn btn-solid" data-again>↻ Nouvelle série</button>${ok >= 8 && more ? `<button type="button" class="btn btn-link" data-up>Niveau ${lv + 1} →</button>` : ""}</div>`;
    $("q-end").hidden = false;
    renderTabs();
  }

  // ---------- Événements ----------
  document.querySelector(".ear-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]"); if (!b || b.dataset.tab === st.tab) return;
    if (st.tab === "lab" && window.Labo) window.Labo.stop();
    st.tab = b.dataset.tab; save(); renderTabs(); startSeries();
  });
  $("modes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]"); if (!b) return;
    st.mode[st.tab] = b.dataset.mode; save(); renderTabs(); startSeries();
  });
  $("levels").addEventListener("click", (e) => {
    const b = e.target.closest("[data-level]"); if (!b) return;
    st.level[curMode()] = +b.dataset.level; save(); renderTabs(); startSeries();
  });
  $("inst").addEventListener("change", (e) => { st.inst[curMode()] = e.target.value; save(); if (q && !q.done) playQuestion(); });
  $("genre").addEventListener("change", (e) => { st.genre = e.target.value; save(); startSeries(); });
  $("notation").checked = st.fr;
  $("notation").addEventListener("change", (e) => {
    st.fr = e.target.checked; save(); renderKeys();
    if (!q) return;
    document.querySelectorAll("#choices .ch span").forEach((s, i) => { s.textContent = q.label(q.opts[i]); });
    if (q.done) showReveal(String(q.picked) === String(q.ans), q.picked);
  });
  $("q-play").addEventListener("click", () => playQuestion());
  $("q-ref").addEventListener("click", () => playQuestion({ refOnly: true }));
  $("q-slow").addEventListener("click", () => playQuestion(q && q.mode === "chords" ? { arp: true, noRef: true } : { slow: true }));
  $("q-next").addEventListener("click", () => nextQuestion());
  $("kb").addEventListener("click", (e) => { const b = e.target.closest("[data-key]"); if (b) playKeys([+b.dataset.key], .9); });
  $("kb-chrom").addEventListener("click", () => playKeys([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], .45));
  $("kb-nat").addEventListener("click", () => playKeys([0, 2, 4, 5, 7, 9, 11, 12], .5));
  $("lib-list").addEventListener("click", (e) => { const b = e.target.closest("[data-lib]"); if (b) playLib(b.dataset.lib); });
  $("choices").addEventListener("click", (e) => { const b = e.target.closest("[data-ans]"); if (b) answer(b.dataset.ans); });
  $("q-media").addEventListener("click", (e) => {
    const b = e.target.closest("[data-yt]"); if (!b) return;
    stopSound();
    b.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0&playsinline=1" title="Lecteur YouTube" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  });
  $("reveal").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cmp]"); if (!b || !q) return;
    const c = b.dataset.cmp;
    if (q.mode === "notes") {
      const m = c === "ans" ? q.m : (q.m - q.ans) + mod(+q.picked, 12);
      stopSound(); audio(instOf()).then(() => Inst.note(instOf(), m, ctx.currentTime + .05, 1.6));
    } else if (q.mode === "chords") {
      const inst = instOf();
      stopSound();
      audio(inst).then(() => {
        const t = ctx.currentTime + .05;
        if (q.key) { const ch = KEY_AM[c === "ans" ? q.ans : +q.picked]; strum(chordNotes(ch.r, Q[ch.q].iv, inst), t, inst, .028, 2.4); }
        else strum(chordNotes(q.root, Q[c === "ans" ? q.ans : q.picked].iv, inst), t, inst, .028, 2.4);
      });
    } else if (q.mode === "gen") playQuestion(c === "ans" ? {} : { as: q.picked });
    else playQuestion({ scale: true, as: c === "scale-pick" ? q.picked : null });
  });
  $("q-end").addEventListener("click", (e) => {
    if (e.target.closest("[data-again]")) startSeries();
    if (e.target.closest("[data-up]")) { st.level[curMode()] = curLevel() + 1; save(); renderTabs(); startSeries(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, textarea, iframe") || e.ctrlKey || e.metaKey || e.altKey || st.tab === "lab") return;
    if (/^[1-4]$/.test(e.key) && q && !q.done) { const b = document.querySelectorAll("#choices .ch")[+e.key - 1]; if (b) { e.preventDefault(); answer(b.dataset.ans); } }
    else if (e.key === " " && q && q.mode !== "songs" && !e.target.closest("button, a")) { e.preventDefault(); playQuestion(); }
    else if (e.key === "Enter" && q && q.done && !$("q-next").hidden && !e.target.closest("button, a")) { e.preventDefault(); nextQuestion(); }
  });

  renderTabs();
  startSeries(false);
  window.Oreille = { SONGS, MQ, mqEvents, mqNotes, makeQuestion, state: () => ({ q, series, st }) };
})();
