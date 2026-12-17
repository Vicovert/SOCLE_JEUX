// Socle 1.6 sur la démo (faux serveur Firebase, vraies règles /socle + modèle du jeu « demo ») : invitations (panneau « Inviter des
// amis », bandeau « t'invite », « Rejoindre » sur la ligne de l'ami), multi.salon.actions, multi.reprise, spectateur sans écriture.
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const path = require("path");
const { execFileSync } = require("child_process");
const { demarrer } = require("../fb/serveur");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const JEU = JSON.parse(execFileSync("python3", [path.join(__dirname, "../../outils/regles_jeu.py"), "demo"], { encoding: "utf8" }));
const REGLES = { rules: Object.assign({}, require("../fb/regles_v7_extrait.json").rules, require("../../database.rules.json").rules, JEU.rules) };

(async () => {
  const fb = await demarrer({ regles: REGLES });
  const FB = `http://127.0.0.1:${fb.port}/`, URL = BASE + "demo/index.html?test=1&fb=" + encodeURIComponent(FB);
  const admin = async (chemin, opts) => (await fetch(FB + chemin, opts)).json();
  const etat = () => admin("__admin");
  const ecrire = (chemin, v) => admin("__ecrire?chemin=" + chemin, { method: "POST", body: JSON.stringify(v) });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [];
  async function joueur(nom, email) {
    const c = await b.createBrowserContext(), p = await c.newPage();
    p.on("pageerror", e => erreurs.push(String(e))); p.on("console", m => m.type() === "error" && !/401|403|Permission|EventSource/.test(m.text()) && erreurs.push(m.text()));
    await p.setViewport({ width: 1000, height: 800 }); await p.goto(URL, { waitUntil: "load" }); await sleep(300);
    await p.evaluate(async (nom, email) => { await Socle.Compte.creer(email, "secret1"); await Socle.Pseudos.reserver(nom); await Socle.Amis.assurerProfil(); }, nom, email);
    return p;
  }
  const attendre = async (p, f, msg, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f).catch(() => false)) return; await sleep(100); } throw new Error("délai dépassé : " + msg + "\n" + (await p.evaluate(() => document.body.innerText)).slice(0, 600)); };
  const cliquerTexte = (p, sel, t) => p.evaluate((sel, t) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent && x.textContent.trim() === t); if (!e) throw new Error("introuvable : " + t); e.click(); }, sel, t);
  const A = await joueur("LEA", "lea@test.fr"), B = await joueur("BOB", "bob@test.fr");
  const uidA = await A.evaluate(() => Socle.FB.uid), uidB = await B.evaluate(() => Socle.FB.uid);
  await ecrire(`socle/amis/${uidA}/${uidB}`, true); await ecrire(`socle/amis/${uidB}/${uidA}`, true);

  // A crée un salon : action du jeu présente, panneau « Inviter des amis » avec B
  await A.evaluate(() => Socle.Salons.accueil()); await attendre(A, () => document.body.innerText.includes("Créer un salon"), "accueil multi");
  await cliquerTexte(A, ".action .t", "Créer un salon"); await attendre(A, () => document.body.innerText.includes("Visibilité"), "réglages du salon");
  await cliquerTexte(A, ".btn", "Créer le salon"); await attendre(A, () => document.body.innerText.includes("Vous êtes l'hôte"), "salon créé");
  const code = await A.evaluate(() => Socle.Salons.lobby);
  assert.ok((await A.evaluate(() => document.body.innerText)).toLowerCase().includes("réglages du démo"), "multi.titreReglages");
  assert.ok(!(await A.evaluate(() => document.body.innerText)).toLowerCase().includes("réglages de la partie"), "titre par défaut remplacé");
  assert.ok(await A.$(".actions-salon .action-demo"), "multi.salon.actions : élément du jeu dans le salon");
  await attendre(A, () => document.querySelector(".action-demo").dataset.hote === "true", "maj(ctx) de l'action");
  await attendre(A, () => document.querySelector(".btn-inviter-amis"), "bouton Inviter des amis");
  await A.click(".btn-inviter-amis"); await attendre(A, () => document.querySelector(".tiroir-inviter .ami"), "tiroir : ligne d'ami");
  assert.ok((await A.evaluate(() => document.querySelector(".tiroir-inviter").innerText)).includes("Bob"), "l'ami est proposé dans le tiroir");
  let d = await etat(); assert.strictEqual(d.socle.profils[uidA].salon, code, "le profil dit dans quel salon on est");

  // « Reprendre » mémorise les données du jeu (multi.reprise)
  assert.deepStrictEqual(await A.evaluate(() => { Socle.Salons.memoriser(); return Socle.config.lire().partie_en_cours.extra; }), { graine: 99 }, "reprise() mémorisée");

  // « Inviter » : invitation écrite au bon format, apresInvitation appelée
  assert.strictEqual(await A.evaluate(() => Socle.Salons.delaiInviter), 15000, "« Invité ✓ » dure 15 s");
  await A.evaluate(() => { Socle.Salons.delaiInviter = 700; });  // (réduit pour le test)
  await A.click(".tiroir-inviter .btn-inviter"); await attendre(A, () => document.querySelector(".invite-ok"), "Invité ✓");
  await attendre(A, () => (window.DEMO_INVITES || []).length === 1, "apresInvitation");
  d = await etat(); const inv = d.demo.invitations[uidB][code];
  assert.strictEqual(inv.de, uidA); assert.strictEqual(inv.pseudo, "LEA"); assert.ok(typeof inv.t === "number", "format { de, pseudo, t }");
  // après le délai, « Inviter » revient et réinvite (nouvelle invitation)
  await attendre(A, () => !document.querySelector(".invite-ok") && document.querySelector(".tiroir-inviter .btn-inviter"), "le bouton Inviter revient");
  await A.click(".tiroir-inviter .btn-inviter"); await attendre(A, () => (window.DEMO_INVITES || []).length === 2, "deuxième invitation");
  // page figée derrière le tiroir ; toucher à côté le ferme
  assert.strictEqual(await A.evaluate(() => getComputedStyle(document.documentElement).overflow), "hidden", "page figée derrière le tiroir");
  await A.evaluate(() => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  await attendre(A, () => document.querySelector(".tiroir-inviter").classList.contains("cache"), "tiroir fermé en touchant à côté");
  assert.notStrictEqual(await A.evaluate(() => getComputedStyle(document.documentElement).overflow), "hidden", "page libérée");
  await A.evaluate(() => Socle.dom.ecran()); assert.ok(!(await A.$(".tiroir-inviter")), "le tiroir se ferme avec l'écran");
  // B voit l'invitation dans son panneau Amis (section Invitations) et le bandeau, « Rejoindre » le fait entrer dans le salon
  await attendre(B, () => document.querySelector(".bandeau-inv"), "bandeau d'invitation chez B");
  assert.ok((await B.evaluate(() => document.querySelector(".bandeau-inv").innerText)).includes("t'invite"));
  await B.evaluate(() => Socle.panneauProfil("amis")); await attendre(B, () => /invitations \(1\)[\s\S]*t'invite · salon/i.test(document.body.innerText), "section Invitations du panneau Amis");
  await B.evaluate(() => document.querySelector(".tiroir-profil .ti-x button, .tiroir-profil [aria-label='Fermer']")?.click()); await sleep(300); await B.evaluate(() => Socle.Amis.signaler()); await attendre(B, () => document.querySelector(".bandeau-inv"), "bandeau de retour");
  await B.evaluate(() => [...document.querySelectorAll(".bandeau-inv .btn")].find(x => x.textContent.trim() === "Rejoindre").click());
  await attendre(B, c => Socle.Salons.lobby === c, "B dans le salon", 10000, code).catch(async () => { await attendre(B, () => !!Socle.Salons.lobby, "B dans le salon"); });
  assert.strictEqual(await B.evaluate(() => Socle.Salons.lobby), code);
  d = await etat(); assert.ok(!(d.demo.invitations && d.demo.invitations[uidB] && d.demo.invitations[uidB][code]), "invitation consommée");
  assert.ok(d.demo.lobbies[code].players[uidB], "B est joueur du salon");

  // écriture d'un spectateur refusée sous partie et donnees (client)
  const C = await joueur("CAT", "cat@test.fr");
  await A.evaluate(() => Socle.Salons.lancer && 0);
  const refus = await C.evaluate(async c => { Socle.Salons.spectateur = true; const r = await Socle.FB.req("PUT", `/demo/lobbies/${c}/partie/x`, 1); const r2 = await Socle.FB.req("PUT", `/demo/lobbies/${c}/donnees/zz`, 1); Socle.Salons.spectateur = false; return [r.ok, r2.ok]; }, code);
  assert.deepStrictEqual(refus, [false, false], "spectateur : écriture refusée sous partie et donnees");

  // thème du joueur publié avec lui et dessiné autour de son nom dans le salon
  d = await etat(); assert.ok(/^#[0-9a-f]{6}$/i.test(d.demo.lobbies[code].players[uidA].theme.c), "players/<uid>/theme/c publié");
  await attendre(B, () => { const l = [...document.querySelectorAll(".joueur.plein")]; return l.length === 2 && l.every(e => /inset/.test(e.style.boxShadow)); }, "anneau de couleur autour des joueurs du salon");
  // amis.nom(uid, profil) : élément après le nom d'un ami dans le panneau
  await B.evaluate(() => { Socle.jeu.amis = { nom: (u, p) => Socle.dom.h("span.serie-test", {}, " 🔥 " + p.pseudo.length) }; Socle.panneauProfil("amis"); });
  await attendre(B, () => document.querySelector(".ti-ami .serie-test"), "amis.nom : élément après le nom");
  assert.ok((await B.evaluate(() => document.querySelector(".ti-ami .n").textContent)).includes("🔥 3"));
  // toucher le haut du panneau Profil/Amis (hors croix) ouvre ma fiche via amis.ouvrir(mon uid), compte connecté seulement
  const fiche = await B.evaluate(() => { const r = {}; const e0 = Socle.Compte.email; Socle.jeu.amis = { ouvrir: (u) => { r.u = u; } };
    Socle.Compte.email = () => ""; Socle.panneauProfil("amis"); document.querySelector(".tiroir-profil .ti-tete").click(); r.sansCompte = r.u === undefined;
    Socle.Compte.email = () => "moi@test.fr"; Socle.panneauProfil("amis"); const t = document.querySelector(".tiroir-profil .ti-tete");
    r.curseur = t.style.cursor; t.querySelector(".ti-x button").click(); r.croix = r.u === undefined; Socle.panneauProfil("amis"); document.querySelector(".tiroir-profil .ti-tete .nom").click(); r.ok = r.u === Socle.FB.uid;
    Socle.Compte.email = e0; document.querySelector(".tiroir-profil")?.remove(); return r; });
  assert.deepStrictEqual([fiche.sansCompte, fiche.curseur, fiche.croix, fiche.ok], [true, "pointer", true, true], "en-tête du panneau Profil : ouvre ma fiche");
  // options d'apparence du jeu : lettres des pastilles de thème, aperçu propre, roue des Réglages masquée sans réglagesJeu
  const ap = await A.evaluate(() => { Socle.jeu.lettresTheme = ["R", "É", "M", "O", "Y"]; Socle.jeu.apercuTheme = () => { window.APERCU = 1; }; Socle.themes();
    const l = [...document.querySelector(".carte-theme .mt").children].map(e => e.textContent).join(""), a = window.APERCU; delete Socle.jeu.apercuTheme;
    const rg = Socle.jeu.reglagesJeu, nt = Socle.jeu.notifications; Socle.jeu.reglagesJeu = null; Socle.jeu.notifications = null; Socle.accueil(); const sans = !!document.querySelector('[aria-label="Réglages"]'); Socle.jeu.reglagesJeu = rg; Socle.jeu.notifications = nt; Socle.accueil(); return [l, a, sans, !!document.querySelector('[aria-label="Réglages"]')]; });
  assert.deepStrictEqual(ap, ["RÉMOY", 1, false, true], "lettresTheme, apercuTheme, roue des réglages seulement avec reglagesJeu ou notifications");
  // ligne d'ami dans un salon : « Dans un salon » + Rejoindre
  await ecrire(`socle/amis/${uidA}/${await C.evaluate(() => Socle.FB.uid)}`, true);
  assert.deepStrictEqual(erreurs, [], "aucune erreur de page : " + erreurs.join(" | "));
  await b.close(); fb.arreter && fb.arreter(); console.log("socle 1.6-1.7 : OK"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
