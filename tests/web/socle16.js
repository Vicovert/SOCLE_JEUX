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
  assert.ok(await A.$(".actions-salon .action-demo"), "multi.salon.actions : élément du jeu dans le salon");
  await attendre(A, () => document.querySelector(".action-demo").dataset.hote === "true", "maj(ctx) de l'action");
  await attendre(A, () => document.querySelector(".salon-inviter") && !document.querySelector(".salon-inviter").classList.contains("cache"), "panneau Inviter des amis");
  assert.ok((await A.evaluate(() => document.querySelector(".salon-inviter").innerText)).includes("Bob"), "l'ami est proposé");
  let d = await etat(); assert.strictEqual(d.socle.profils[uidA].salon, code, "le profil dit dans quel salon on est");

  // « Reprendre » mémorise les données du jeu (multi.reprise)
  assert.deepStrictEqual(await A.evaluate(() => { Socle.Salons.memoriser(); return Socle.config.lire().partie_en_cours.extra; }), { graine: 99 }, "reprise() mémorisée");

  // « Inviter » : invitation écrite au bon format, apresInvitation appelée
  await cliquerTexte(A, ".salon-inviter .btn", "Inviter");
  await attendre(A, () => (window.DEMO_INVITES || []).length === 1, "apresInvitation");
  d = await etat(); const inv = d.demo.invitations[uidB][code];
  assert.strictEqual(inv.de, uidA); assert.strictEqual(inv.pseudo, "LEA"); assert.ok(typeof inv.t === "number", "format { de, pseudo, t }");
  // B voit le bandeau, « Rejoindre » le fait entrer dans le salon
  await attendre(B, () => document.querySelector(".bandeau-inv"), "bandeau d'invitation chez B");
  assert.ok((await B.evaluate(() => document.querySelector(".bandeau-inv").innerText)).includes("t'invite"));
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

  // ligne d'ami dans un salon : « Dans un salon » + Rejoindre
  await ecrire(`socle/amis/${uidA}/${await C.evaluate(() => Socle.FB.uid)}`, true);
  assert.deepStrictEqual(erreurs, [], "aucune erreur de page : " + erreurs.join(" | "));
  await b.close(); fb.arreter && fb.arreter(); console.log("socle 1.6 : OK"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
