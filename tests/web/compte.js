// Compte, pseudo et amis du socle sur la démo, contre le faux serveur Firebase qui applique les vraies règles
// (/socle du dépôt + extrait de /v7 de SMOUT). Deux joueurs (deux navigateurs séparés), plus un ancien joueur de SMOUT.
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const path = require("path");
const { demarrer } = require("../fb/serveur");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REGLES = { rules: Object.assign({}, require("../fb/regles_v7_extrait.json").rules, require("../../database.rules.json").rules) };
// ancien joueur de SMOUT (uid S7) : pseudo, code ami, un ami (V7AMI), une demande reçue ; ZOE (pseudo pris dans SMOUT par un autre)
const V7 = { v7: {
  pseudos: { ZOE: "Z9", COPAIN: "V7AMI" },  // ANCIEN : pseudo jamais réservé dans SMOUT (choisi avant les pseudos uniques) codes_amis: { ANCIEN: "S7" },
  profils: { S7: { pseudo: "ANCIEN", code: "ANCIE2", cree: 1700000000000, vu: 1 }, V7AMI: { pseudo: "COPAIN", code: "COPAI2", vu: 1 } },
  amis: { S7: { V7AMI: true }, V7AMI: { S7: true } }, amis_demandes: { S7: { DEM: { pseudo: "DEMANDEUR", t: 1 } } } } };
V7.v7.codes_amis = { ANCIE2: "S7", COPAI2: "V7AMI" };

(async () => {
  const fb = await demarrer({ regles: REGLES, donnees: V7 });
  const FB = `http://127.0.0.1:${fb.port}/`, URL = BASE + "demo/index.html?test=1&fb=" + encodeURIComponent(FB);
  const admin = async (chemin, opts) => (await fetch(FB + chemin, opts)).json();
  await admin("__compte?email=ancien@smout.fr&mdp=secret1&uid=S7", { method: "POST" });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [];
  async function joueur() {
    const c = await b.createBrowserContext(), p = await c.newPage();
    p.on("pageerror", e => erreurs.push(String(e))); p.on("console", m => m.type() === "error" && !/401|Permission/.test(m.text()) && erreurs.push(m.text()));
    await p.setViewport({ width: 1000, height: 800 }); await p.goto(URL, { waitUntil: "networkidle0" }); return p;
  }
  const texte = p => p.evaluate(() => document.body.innerText);
  const cliquerTexte = (p, sel, t) => p.evaluate((sel, t) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent && x.textContent.trim() === t); if (!e) throw new Error("introuvable : " + t); e.click(); }, sel, t);
  const attendre = async (p, f, msg, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f).catch(() => false)) return; await sleep(100); } console.log(await p.evaluate(() => document.querySelector(".ti")?.innerText)); throw new Error("délai dépassé : " + msg); };
  async function creerCompte(p, pseudo, email) {
    await p.click(".bouton-amis .avatar"); await sleep(200);
    await cliquerTexte(p, ".ti .btn", "Se connecter ou créer un compte"); await sleep(200);
    const ch = await p.$$(".fenetre-compte input");
    await ch[1].type(email); await ch[2].type("motdepasse");
    await cliquerTexte(p, ".fenetre-compte .btn", "Créer le compte"); await sleep(300);
    await ch[0].type(pseudo); await cliquerTexte(p, ".fenetre-compte .btn", "Créer le compte");
    await attendre(p, () => !document.querySelector(".fenetre-compte") || !document.querySelector(".fenetre-compte").offsetParent, "compte créé");
  }
  const etat = () => admin("__admin");

  // 1. joueur A : sans compte, le panneau propose d'en créer un ; création avec pseudo
  const A = await joueur();
  assert.ok(await A.$(".bouton-amis .avatar"), "avatar sur l'accueil");
  await A.click(".bouton-amis .avatar"); await sleep(200);
  assert.ok((await texte(A)).includes("Crée un compte pour avoir des amis"));
  await A.click(".ti-x button, .ti-x .icone, .ti-x [aria-label='Fermer']"); await sleep(200);
  await creerCompte(A, "LEA", "lea@test.fr");
  let d = await etat();
  const uidA = d.socle.pseudos.LEA;
  assert.ok(uidA, "pseudo réservé sous /socle");
  await attendre(A, () => Socle.Amis.code.length === 6, "code ami");
  d = await etat(); assert.strictEqual(d.socle.profils[uidA].pseudo, "LEA"); assert.strictEqual(d.socle.profils[uidA].jeu, "demo");
  const codeA = d.socle.profils[uidA].code;

  // 2. joueur B : pseudo pris (dans le socle, puis dans SMOUT) refusé, puis demande d'ami à A
  const B = await joueur();
  await B.click(".bouton-amis .avatar"); await sleep(200);
  await cliquerTexte(B, ".ti .btn", "Se connecter ou créer un compte"); await sleep(200);
  let ch = await B.$$(".fenetre-compte input");
  await ch[1].type("bob@test.fr"); await ch[2].type("motdepasse");
  await cliquerTexte(B, ".fenetre-compte .btn", "Créer le compte"); await sleep(300);
  for (const pris of ["LEA", "ZOE"]) {
    await ch[0].click({ clickCount: 3 }); await ch[0].type(pris); await cliquerTexte(B, ".fenetre-compte .btn", "Créer le compte");
    await attendre(B, () => document.body.innerText.includes("Ce pseudo est déjà pris."), "refus de " + "pseudo");
    await B.evaluate(() => { [...document.querySelectorAll(".fenetre-compte .gras")].forEach(e => e.textContent = ""); });
  }
  await ch[0].click({ clickCount: 3 }); await ch[0].type("BOB"); await cliquerTexte(B, ".fenetre-compte .btn", "Créer le compte");
  await attendre(B, () => !document.querySelector(".fenetre-compte")?.offsetParent, "compte de B");
  await B.click(".bouton-amis .avatar"); await sleep(300);
  await B.type(".ecran-amis input", codeA); await cliquerTexte(B, ".ecran-amis .btn", "Ajouter");
  await attendre(B, () => document.body.innerText.includes("Demande envoyée"), "demande envoyée");
  // code ami de SMOUT d'un joueur qui n'a pas encore ouvert un jeu à jour (pas de code sous /socle) : la demande part quand même
  await B.evaluate(() => { document.querySelector(".ecran-amis input").value = ""; });
  await B.type(".ecran-amis input", "COPAI2"); await cliquerTexte(B, ".ecran-amis .btn", "Ajouter");
  { const t0 = Date.now(); while (!((await etat()).socle.amis_demandes || {}).V7AMI && Date.now() - t0 < 6000) await sleep(100); }
  assert.strictEqual(((await etat()).socle.amis_demandes.V7AMI || {})[(await etat()).socle.pseudos.BOB]?.pseudo, "BOB", "demande au joueur de SMOUT par son ancien code");

  // 3. A reçoit la demande (pastille et bandeau), l'accepte : amis des deux côtés
  await attendre(A, () => document.querySelector(".bouton-amis .badge:not(.cache)")?.textContent === "1", "pastille de A", 15000);
  assert.ok(await A.$(".bandeau-inv"), "bandeau de la demande");
  await A.click(".bouton-amis .avatar"); await attendre(A, () => document.querySelector(".ti")?.innerText.includes("veut être ton ami"), "demande listée");
  await cliquerTexte(A, ".ti .btn", "Accepter");
  await attendre(A, () => document.body.innerText.toLowerCase().includes("mes amis (1)"), "ami accepté");
  d = await etat(); const uidB = d.socle.pseudos.BOB;
  assert.ok(d.socle.amis[uidA][uidB] && d.socle.amis[uidB][uidA], "amis des deux côtés"); assert.ok(!(d.socle.amis_demandes || {})[uidA], "demande effacée");
  assert.ok(/Bob\s+En ligne/.test(await A.evaluate(() => document.querySelector(".ti").innerText)), "statut de l'ami");

  // 4. ancien joueur de SMOUT : connexion, reprise du pseudo, du code, des amis et de la demande ; /v7 intact
  const v7avant = JSON.stringify((await etat()).v7);
  const C = await joueur();
  await C.click(".bouton-amis .avatar"); await sleep(200);
  await cliquerTexte(C, ".ti .btn", "Se connecter ou créer un compte"); await sleep(200);
  ch = await C.$$(".fenetre-compte input"); await ch[1].type("ancien@smout.fr"); await ch[2].type("secret1");
  await cliquerTexte(C, ".fenetre-compte .btn", "Se connecter");
  await attendre(C, () => !document.querySelector(".fenetre-compte")?.offsetParent, "connexion de l'ancien joueur");
  d = await etat();
  assert.strictEqual(d.socle.pseudos.ANCIEN, "S7", "pseudo repris"); assert.strictEqual(d.socle.codes_amis.ANCIE2, "S7", "code ami repris");
  assert.ok(d.socle.amis.S7.V7AMI, "ami repris"); assert.strictEqual(d.socle.amis_demandes.S7.DEM.pseudo, "DEMANDEUR", "demande reprise");
  assert.strictEqual(d.socle.profils.S7.cree, 1700000000000, "date d'arrivée reprise");
  assert.strictEqual(JSON.stringify(d.v7), v7avant, "rien d'écrit sous /v7");
  assert.strictEqual(await C.evaluate(() => Socle.pseudo()), "ANCIEN");
  // son ami ne joue qu'à SMOUT (pas de profil dans le socle) : son pseudo de SMOUT s'affiche, pas « ? »
  await C.click(".bouton-amis .avatar"); await attendre(C, () => /Copain/.test(document.querySelector(".ti")?.innerText || ""), "ami de SMOUT affiché");

  // 5. synchronisation : réglage du jeu (thème) changé par A, retrouvé sur un autre appareil connecté au même compte
  await A.evaluate(() => { Socle.changerTheme(Object.keys(Socle.THEMES).find(n => n !== Socle.themeActuel)); });
  const themeA = await A.evaluate(() => Socle.themeActuel);
  await A.evaluate(() => Socle.Compte.pousser());
  const A2 = await joueur();
  await A2.click(".bouton-amis .avatar"); await sleep(200);
  await cliquerTexte(A2, ".ti .btn", "Se connecter ou créer un compte"); await sleep(200);
  ch = await A2.$$(".fenetre-compte input"); await ch[1].type("lea@test.fr"); await ch[2].type("motdepasse");
  await cliquerTexte(A2, ".fenetre-compte .btn", "Se connecter");
  await attendre(A2, () => !document.querySelector(".fenetre-compte")?.offsetParent, "connexion de A sur un 2e appareil");
  assert.strictEqual(await A2.evaluate(() => Socle.themeActuel), themeA, "thème du compte appliqué");
  assert.strictEqual(await A2.evaluate(() => Socle.pseudo()), "LEA", "pseudo du compte");

  // 6. déconnexion : retour à un joueur anonyme
  await A2.click(".bouton-amis .avatar"); await sleep(200); await cliquerTexte(A2, ".ti-onglet", "Profil"); await sleep(100);
  await A2.click(".btn-deconnexion"); await sleep(200); await cliquerTexte(A2, ".dialogue .btn", "Se déconnecter"); await sleep(200);
  assert.ok((await texte(A2)).includes("Se connecter ou créer un compte"), "déconnecté");
  assert.strictEqual(await A2.evaluate(() => Socle.Compte.email()), null);

  assert.deepStrictEqual(erreurs, [], "aucune erreur dans la page");
  await b.close(); fb.fermer();
  console.log("compte : OK");
})().catch(e => { console.log("compte : ÉCHEC", e.message); process.exit(1); });
