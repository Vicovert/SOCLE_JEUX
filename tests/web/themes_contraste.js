// Lisibilité des 40 thèmes (socle) : sur chaque écran commun, tout texte (et toute icône) doit se détacher de son fond.
// Pour chaque thème et chaque page, on mesure le contraste (WCAG) entre la couleur du texte et le fond réellement dessiné derrière
// (fonds semi-transparents, dégradés et opacité compris). Moins de 3:1 = texte caché (ÉCHEC) ; entre 3:1 et 4,5:1 = faible (signalé).
// Usage : node themes_contraste.js [nom_du_theme ...]  (sans argument : tous les thèmes ; THEMES_PART=k/n : un thème sur n)
// Variables : SOCLE_SITE (défaut http://127.0.0.1:8100/), SOCLE_PAGE (défaut demo/index.html), CHROME.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/", PAGE = process.env.SOCLE_PAGE || "demo/index.html";
const SEUIL = 3, FAIBLE = 4.5;
const SCAN = () => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const parse = s => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const sur = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const rapport = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = c => "#" + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const visible = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) < 0.05) return false; } return true; };
  const chemin = e => { const t = []; for (let x = e; x && x !== document.body && t.length < 3; x = x.parentElement) t.unshift(x.tagName.toLowerCase() + (x.className && typeof x.className === "string" ? "." + x.className.trim().split(/\s+/).slice(0, 2).join(".") : "")); return t.join(" > "); };
  const fonds = e => {  // fonds possibles derrière l'élément (plusieurs si dégradé)
    const chaine = []; for (let x = e; x; x = x.parentElement) chaine.unshift(x);
    let cand = [[255, 255, 255, 1]];
    for (const x of chaine) { const s = getComputedStyle(x), bg = parse(s.backgroundColor), img = s.backgroundImage;
      if (img && img !== "none" && /gradient/.test(img)) { const cs = (img.match(/rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|color\([^)]*\)/g) || []).map(parse); if (cs.length) cand = cs.flatMap(c => cand.map(b => sur(c, b))); }
      else if (bg[3] > 0) cand = cand.map(b => sur(bg, b)); }
    return cand; };
  const opacite = e => { let o = 1; for (let x = e; x; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); return o; };
  const out = [], vus = new Set();
  const noter = (e, texte, couleur) => {
    const c = parse(couleur); if (c[3] === 0) return; c[3] *= opacite(e);
    let pire = 99, fg = null, bg = null;
    for (const b of fonds(e)) { const f = sur(c, b), r = rapport(f, b); if (r < pire) { pire = r; fg = f; bg = b; } }
    const cle = chemin(e) + "|" + texte; if (vus.has(cle)) return; vus.add(cle);
    out.push({ el: chemin(e), texte: texte.slice(0, 40), r: Math.round(pire * 100) / 100, fg: hex(fg), bg: hex(bg) });
  };
  const racine = document.querySelector(".voile:not(.cache)") || document.body;  // fenêtre ouverte : on ne mesure qu'elle (le reste est assombri derrière)
  for (const e of racine.querySelectorAll("*")) {
    if (e.closest('.cache, script, style, noscript, [aria-disabled="true"]') || e.disabled || !visible(e)) continue;  // 10.0 : réglages grisés (inactifs) exclus, comme les boutons désactivés
    const tag = e.tagName.toLowerCase();
    if (tag === "svg") { const s = getComputedStyle(e); const c = s.stroke !== "none" ? s.stroke : s.fill !== "none" ? s.fill : null; if (c) noter(e, "[icône]", c); continue; }
    if (e.closest("svg")) continue;
    if (tag === "input" || tag === "textarea") { if (e.value) noter(e, e.value, getComputedStyle(e).color); else if (e.placeholder) noter(e, e.placeholder, getComputedStyle(e, "::placeholder").color); continue; }
    const propre = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").replace(/\s+/g, " ").trim();
    if (propre) noter(e, propre, getComputedStyle(e).color);
  }
  return out;
};
// pages mesurées : [nom, préparation exécutée dans la page]. Un jeu peut en ajouter via window.PAGES_CONTRASTE = [[nom, () => ...]].
const PAGES = [
  ["accueil", () => Socle.accueil()], ["réglages", () => Socle.reglages()], ["thèmes", () => Socle.themes()],
  ["créateur de thème", () => Socle.createurTheme()],
  ["fenêtre info", () => { Socle.accueil(); Socle.dom.informer("Message de test pour vérifier la lisibilité du texte.", "Information"); }],
  ["fenêtre choix", () => { Socle.accueil(); Socle.dom.dialogue("Quitter ?", "Veux-tu vraiment quitter cette partie en cours ?", [["Annuler", false, "discret"], ["Quitter", true]]); }],
  ["panneau sans compte", () => { Socle.accueil(); Socle.panneauProfil("amis"); }],
  ["fenêtre compte", () => { Socle.accueil(); Socle.ouvrirCompte(); }],
  // compte simulé (sans serveur) : amis en ligne et hors ligne, une demande reçue
  ["panneau amis", () => { const A = Socle.Amis; Socle.session.maj({ compte_email: "lea@exemple.fr", pseudo: "LEA", pseudo_reserve: "LEA" });
    A.assurerProfil = async () => { A.code = "ABCD23"; }; A.relever = async () => { A.demandes = { u3: { pseudo: "ZOE", t: 1 } }; };
    A.charger = async () => { A.liste = { u1: true, u2: true }; A.profils = { u1: { pseudo: "BOB", vu: Date.now(), jeu: "remomy" }, u2: { pseudo: "CAM", vu: 1 } }; };
    Socle.accueil(); Socle.panneauProfil("amis"); }],
  ["panneau profil", () => { Socle.accueil(); Socle.panneauProfil("profil"); }],
  // salons (sans serveur : salon simulé, 3 joueurs dont un déconnecté, un spectateur)
  ["multijoueur", () => { Socle.config.maj({ partie_en_cours: { code: "4821", t: Date.now() / 1000 } }); Socle.Salons.accueil(); }],
  ["pseudo multijoueur", () => { Socle.session.maj({ pseudo: null, pseudo_reserve: null }); Socle.Salons.accueil(); Socle.exigerPseudo(true, () => {}); }],
  ["créer un salon", () => Socle.Salons.ecranCreer()],
  ["rejoindre", () => Socle.Salons.ecranRejoindre()],
  ["salon (hôte)", () => { const M = Socle.Salons, t = Date.now(), HOTE = "u1";
    Socle.FB.uid = "u1"; M.lobby = "4821"; M.spectateur = false; M.visible = false;
    M.lireSalon = async () => ({ status: "waiting", settings: { host_id: HOTE, version: "0.0", manches: 3 },
      players: { u1: { name: "LEA", last_seen: t, arrivee: 1 }, u2: { name: "BOB", last_seen: t, arrivee: 2 }, u3: { name: "CAM", last_seen: t - 60000, arrivee: 3 } }, spectateurs: { u4: { name: "ZOE", last_seen: t } } });
    M.salon(); }],
  ["salon (invité)", () => { const M = Socle.Salons, t = Date.now(), HOTE = "u2";
    Socle.FB.uid = "u1"; M.lobby = "4821"; M.spectateur = false; M.visible = false;
    M.lireSalon = async () => ({ status: "waiting", settings: { host_id: HOTE, version: "0.0", manches: 3 },
      players: { u1: { name: "LEA", last_seen: t, arrivee: 1 }, u2: { name: "BOB", last_seen: t, arrivee: 2 }, u3: { name: "CAM", last_seen: t - 60000, arrivee: 3 } }, spectateurs: { u4: { name: "ZOE", last_seen: t } } });
    M.salon(); }],
];
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], p = await b.newPage(); await p.setViewport({ width: 1280, height: 860 });
  p.on("pageerror", e => err.push(e.message));
  await p.goto(SITE + PAGE, { waitUntil: "networkidle0" });
  const noms = await p.evaluate(() => Object.keys(Socle.THEMES).filter(n => Socle.THEMES[n].type !== "PERSO"));
  const [pk, pn] = (process.env.THEMES_PART || "0/1").split("/").map(Number);
  const choisis = process.argv.slice(2).length ? process.argv.slice(2) : noms.filter((_, i) => i % pn === pk);
  const pages = PAGES.concat(await p.evaluate(() => (window.PAGES_CONTRASTE || []).map(x => x[0])).then(l => l.map((nom, i) => [nom, i])));
  const problemes = {}, faibles = {}, sansEcran = new Set(); let nbPages = 0;
  for (const n of choisis) {
    await p.evaluate(n => Socle.changerTheme(n), n);
    for (const [nom, prep] of pages) {
      try {
        if (typeof prep === "number") await p.evaluate(i => window.PAGES_CONTRASTE[i][1](), prep); else await p.evaluate(prep);
        await sleep(250);
        const l = await p.evaluate(SCAN); nbPages++;
        for (const x of l) {
          if (x.r < SEUIL) (problemes[`${nom} · ${x.el} · « ${x.texte} »`] ||= []).push([n, x.r, x.fg, x.bg]);
          else if (x.r < FAIBLE) (faibles[`${nom} · ${x.el} · « ${x.texte} »`] ||= []).push([n, x.r]);
        }
        await p.evaluate(() => document.querySelectorAll(".voile").forEach(x => x.remove()));
      } catch (e) { sansEcran.add(`${nom} : ${String(e && e.stack || e).slice(0, 300)}`); }
    }
    process.stdout.write(`${n} `);
  }
  console.log("\n");
  const tri = o => Object.entries(o).sort((a, b) => b[1].length - a[1].length);
  console.log(`=== ${choisis.length} thèmes · ${nbPages} pages mesurées`);
  if (sansEcran.size) console.log("Pages non mesurées :\n  " + [...sansEcran].join("\n  "));
  console.log(`\n=== TEXTES CACHÉS (contraste < ${SEUIL}:1) : ${Object.keys(problemes).length} éléments`);
  for (const [k, v] of tri(problemes)) console.log(`ÉCHEC ${k}\n        ${v.length} thème(s) : ` + v.slice(0, 12).map(([t, r, f, bg]) => `${t} ${r} (${f} sur ${bg})`).join(" ; ") + (v.length > 12 ? " …" : ""));
  console.log(`\n=== FAIBLES (entre ${SEUIL} et ${FAIBLE}:1) : ${Object.keys(faibles).length} éléments (info)`);
  for (const [k, v] of tri(faibles).slice(0, 15)) console.log(`  ${k} — ${v.length} thème(s)`);
  console.log(err.length ? "ERREURS JS : " + err.join(" | ") : "aucune erreur JavaScript");
  const echec = Object.keys(problemes).length || sansEcran.size || err.length;
  console.log(echec ? "RÉSULTAT : ÉCHEC" : "RÉSULTAT : 0 texte caché");
  await b.close(); process.exit(echec ? 1 : 0);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
