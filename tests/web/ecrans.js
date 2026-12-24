// Écrans communs du socle sur la démo : accueil, thèmes (choix conservé), réglages (section du jeu), retour.
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const p = await b.newPage(); const erreurs = [];
  p.on("pageerror", e => erreurs.push(String(e))); p.on("console", m => m.type() === "error" && erreurs.push(m.text()));
  await p.setViewport({ width: 1000, height: 800 });
  await p.goto(BASE + "demo/index.html?test=1", { waitUntil: "networkidle0" });
  const texte = () => p.evaluate(() => document.body.innerText);

  // accueil : logo, 2 cartes, avatar du profil
  assert.ok((await texte()).includes("DÉMO"), "logo");
  assert.strictEqual((await p.$$(".carte-menu")).length, 2, "2 cartes d'entrée");
  assert.strictEqual((await p.$$(".bouton-amis .avatar")).length, 1, "avatar du profil");
  assert.strictEqual(await p.evaluate(() => getComputedStyle(document.body).userSelect), "none", "texte non sélectionnable");
  assert.ok(!(await texte()).includes("Un faux jeu"), "pas de slogan quand le jeu n'en donne pas");

  // accueilBas : bloc du jeu (même asynchrone) sous les cartes, par exemple un classement
  await p.evaluate(() => { Socle.jeu.accueilBas = () => new Promise(r => setTimeout(() => r(Socle.dom.h("div.test-bas", {}, "Classement du jeu")), 50)); Socle.accueil(); });
  await p.waitForSelector(".centre .accueil-bas .test-bas");
  assert.ok((await p.evaluate(() => document.querySelector(".centre").lastElementChild.classList.contains("accueil-bas"))), "le bloc est sous les cartes");
  await p.evaluate(() => { delete Socle.jeu.accueilBas; Socle.accueil(); });
  assert.ok(!(await p.$(".accueil-bas")), "sans accueilBas : rien");

  // série de jours du joueur (jeu.serie) : pastille 🔥 à côté de l'avatar de l'accueil
  await p.evaluate(() => { Socle.jeu.serie = () => 4; Socle.accueil(); });
  assert.strictEqual(await p.evaluate(() => (document.querySelector(".avatar-accueil .flamme.sur-avatar") || {}).textContent), "🔥 4", "flamme à côté de l'avatar");
  await p.evaluate(() => { Socle.jeu.serie = () => 0; Socle.accueil(); });
  assert.ok(!(await p.$(".avatar-accueil .flamme")), "pas de flamme à zéro");
  await p.evaluate(() => { delete Socle.jeu.serie; });

  // sousTitre peut être une fonction (texte recalculé à chaque affichage de l'accueil)
  await p.evaluate(() => { let n = 0; Socle.jeu.entrees[0].sousTitre = () => "Affichage " + (++n); Socle.accueil(); Socle.accueil(); });
  assert.strictEqual(await p.evaluate(() => document.querySelector(".carte-menu .s").textContent), "Affichage 2", "sousTitre fonction : recalculé");

  // écrans du socle reconnaissables par le jeu (data-ecran) : il peut y ramener le joueur après un rechargement ; l'accueil n'en a pas
  assert.deepStrictEqual(await p.evaluate(() => { const nom = () => document.querySelector("#app > .page").dataset.ecran || null, l = []; Socle.themes(); l.push(nom()); Socle.reglages(); l.push(nom()); Socle.accueil(); l.push(nom()); return l; }), ["themes", "reglages", null]);

  // thèmes : choisir un autre thème, l'appliquer, recharger : il est conservé
  await p.click('[aria-label="Thèmes"]'); await sleep(200);
  const cartes = await p.$$(".carte-theme"); assert.ok(cartes.length >= 40, "40 thèmes listés");
  const avant = await p.evaluate(() => Socle.themeActuel);
  await cartes[5].click(); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll("button")].find(x => /Appliquer/.test(x.textContent)).click()); await sleep(200);
  const apres = await p.evaluate(() => Socle.themeActuel);
  assert.notStrictEqual(apres, avant, "le thème a changé");
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.demo_config).theme), apres, "enregistré avec les réglages du jeu (un thème par jeu)");
  await p.reload({ waitUntil: "networkidle0" });
  assert.strictEqual(await p.evaluate(() => Socle.themeActuel), apres, "thème conservé après rechargement");

  // réglages : la section du jeu est affichée ; retour à l'accueil
  await p.click('[aria-label="Réglages"]'); await sleep(200);
  assert.ok((await texte()).toLowerCase().includes("réglage du faux jeu"), "section du jeu");
  // notifications (le jeu les active) : sans compte, on propose d'en créer un
  assert.ok(await p.evaluate(() => Socle.Notifs.actif()), "notifications actives pour ce jeu");
  assert.ok((await texte()).includes("Avec un compte seulement"), "section Notifications sans compte");
  // notification touchée : « ?ouvrir=amis » ouvre le panneau Amis (hors partie)
  await p.evaluate(() => Socle.Notifs.ouvrir("?ouvrir=amis")); await sleep(300);
  assert.ok(await p.evaluate(() => !!document.querySelector(".ti-onglet")), "panneau Amis ouvert");
  await p.evaluate(() => document.querySelectorAll(".voile, .tiroir").forEach(x => x.remove()));
  await p.click('[aria-label="Réglages"]').catch(() => {}); await sleep(100);
  await p.click(".retour-pill"); await sleep(200);
  assert.strictEqual((await p.$$(".carte-menu")).length, 2, "retour à l'accueil");
  // retour du téléphone en partie : le jeu gère lui-même sa confirmation (une seule fenêtre, pas deux)
  await p.evaluate(() => { Socle.dom.ecran(Socle.dom.h("div", {}, "Partie")); Socle.enJeu = true; window.__q = 0; Socle.quitterJeu = () => { window.__q++; }; });
  await p.evaluate(() => history.back()); await sleep(300);
  assert.strictEqual(await p.evaluate(() => window.__q), 1, "quitterJeu appelé une fois");
  assert.strictEqual((await p.$$(".voile:not(.cache)")).length, 0, "pas de seconde confirmation du socle");
  assert.deepStrictEqual(erreurs, [], "erreurs console : " + erreurs.join(" | "));
  await b.close(); console.log("écrans : OK");
})().catch(e => { console.error("écrans : ÉCHEC", e.message); process.exit(1); });
