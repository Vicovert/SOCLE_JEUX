// Salons multijoueur du socle sur la démo, contre le faux serveur Firebase qui applique les vraies règles (/socle + modèle de
// règles du jeu « demo »). Plusieurs joueurs (navigateurs séparés) : créer, liste publique, réglages de l'hôte, lancement,
// demande d'entrée en cours de partie (spectateur), retour au salon, départ de l'hôte, rechargement + Reprendre, mot de passe.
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
  const etat = async () => (await fetch(FB + "__admin")).json();
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [];
  async function joueur(largeur = 1000) {
    const c = await b.createBrowserContext(), p = await c.newPage();
    p.on("pageerror", e => erreurs.push(String(e))); p.on("console", m => m.type() === "error" && !/401|Permission|EventSource/.test(m.text()) && erreurs.push(m.text()));
    await p.setViewport({ width: largeur, height: 800 }); await p.goto(URL, { waitUntil: "networkidle0" }); return p;
  }
  const texte = p => p.evaluate(() => document.body.innerText);
  const cliquerTexte = (p, sel, t) => p.evaluate((sel, t) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent && x.textContent.trim() === t); if (!e) throw new Error("introuvable : " + t); e.click(); }, sel, t);
  const attendreTexte = async (p, t, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await texte(p)).includes(t)) return; await sleep(100); } throw new Error(`délai dépassé : « ${t} » ; page : ${(await texte(p)).slice(0, 400)}`); };
  const attendre = async (p, f, msg, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f).catch(() => false)) return; await sleep(100); } throw new Error("délai dépassé : " + msg); };
  async function pseudo(p, nom) {
    await attendre(p, () => !!document.querySelector(".pseudo-oblig input"), "fenêtre du pseudo");
    await p.type(".pseudo-oblig input", nom); await cliquerTexte(p, ".pseudo-oblig .btn", "Valider");
  }
  async function multi(p) { await cliquerTexte(p, ".carte-menu .t", "Multijoueur"); await attendreTexte(p, "Créer un salon"); }

  // 1. A crée un salon public (pseudo demandé d'abord, même sans compte)
  const A = await joueur();
  await multi(A);
  await cliquerTexte(A, ".action .t", "Créer un salon"); await pseudo(A, "LEA");
  await attendreTexte(A, "Visibilité"); await cliquerTexte(A, ".btn", "Créer le salon");
  await attendreTexte(A, "Salon de Lea"); await attendreTexte(A, "Vous êtes l'hôte");
  const code = await A.$eval(".code-salon", e => e.textContent.trim());
  assert.match(code, /^\d{4}$/);
  let d = await etat();
  assert.strictEqual(d.demo.lobbies[code].settings.manches, 3, "réglages par défaut du jeu");
  assert.strictEqual(d.demo.index[code].hote, "LEA"); assert.strictEqual(d.demo.index[code].version, "0.0");
  assert.ok(!d.socle.lobbies && !d.lobbies, "rien hors du dossier du jeu");
  assert.ok(await A.$eval(".btn-lancer", e => e.disabled), "Lancer : 2 joueurs minimum");

  // 2. B rejoint depuis la liste publique ; l'hôte change les manches, B le voit
  const B = await joueur(390);
  await multi(B); await cliquerTexte(B, ".action .t", "Rejoindre un salon"); await pseudo(B, "BOB");
  await attendreTexte(B, "Salon de Lea"); await cliquerTexte(B, ".carte-salon .t", "Salon de Lea");
  await attendreTexte(B, "En attente du lancement par l'hôte");
  await attendreTexte(A, "Bob");
  await attendre(A, () => !document.querySelector(".btn-lancer").disabled, "Lancer actif");
  await A.click(".reglage-manches button[aria-label='Plus'], .reglage-manches .icone:last-of-type");
  await attendre(B, () => document.querySelector(".reglage-manches .v").textContent === "4", "manches vues par B");
  assert.ok(await B.$eval(".reglage-manches .icone", e => e.disabled), "B ne change pas les réglages");

  // 3. lancement : les deux passent à la partie ; C demande à regarder, l'hôte accepte
  await cliquerTexte(A, ".btn", "Lancer · 4 manches");
  await attendreTexte(A, "Partie en cours"); await attendreTexte(B, "Partie en cours");
  d = await etat(); assert.strictEqual(d.demo.lobbies[code].status, "playing"); assert.strictEqual(d.demo.lobbies[code].settings.graine, 42); assert.strictEqual(d.demo.lobbies[code].settings.manches, 4);
  assert.deepStrictEqual(d.demo.lobbies[code].settings.ordre, [d.socle.pseudos.LEA, d.socle.pseudos.BOB], "joueurs par ordre d'arrivée");
  const C = await joueur();
  await multi(C); await cliquerTexte(C, ".action .t", "Rejoindre un salon"); await pseudo(C, "CHLOE"); await attendre(C, () => !!document.querySelector(".rejoindre input"), "écran Rejoindre");
  await C.type(".rejoindre input", code); await cliquerTexte(C, ".rejoindre .btn", "Rejoindre");
  await attendreTexte(C, "En attente de l'hôte");
  await attendre(A, () => !!document.querySelector(".demandes-salon .demande"), "demande vue par l'hôte");
  assert.ok((await texte(A)).includes("Chloe veut regarder la partie"));
  await cliquerTexte(A, ".demandes-salon .btn", "Accepter");
  await attendreTexte(C, "tu regardes");
  assert.ok(!(await B.$(".demandes-salon .demande")), "seul l'hôte voit les demandes");

  // 4. retour au salon : tout le monde y revient, le spectateur peut prendre une place
  await cliquerTexte(A, ".btn", "Retour au salon");
  for (const p of [A, B, C]) await attendreTexte(p, "En attente des joueurs");
  assert.strictEqual((await etat()).demo.lobbies[code].status, "waiting");
  await attendreTexte(C, "Tu es spectateur"); await cliquerTexte(C, ".action-place", "Prendre la place");
  await attendreTexte(A, "Chloe"); await attendreTexte(C, "En attente du lancement par l'hôte");

  // 5. B recharge la page : « Reprendre » le ramène dans le salon
  await B.reload({ waitUntil: "networkidle0" });
  await multi(B); await attendreTexte(B, `Partie interrompue · salon ${code}`);
  await cliquerTexte(B, ".reprise .btn", "Reprendre"); await attendreTexte(B, "Salon de Lea");

  // 6. l'hôte quitte : le rôle passe au premier arrivé encore là (C : B est revenu après son rechargement)
  await cliquerTexte(A, "button.icone", "Quitter"); await attendreTexte(A, "Créer un salon");
  await attendreTexte(C, "Vous êtes l'hôte"); await attendreTexte(B, "Salon de Chloe");
  d = await etat(); assert.ok(!d.demo.lobbies[code].players[d.socle.pseudos.LEA], "A n'est plus dans le salon");

  // 7. salon protégé : mauvais mot de passe refusé, bon accepté
  await cliquerTexte(A, ".action .t", "Créer un salon"); await attendreTexte(A, "Visibilité");
  await cliquerTexte(A, ".rg-seg button", "Privé"); await A.click(".rg-sw"); await A.type(".rg-l input", "secret");
  await cliquerTexte(A, ".btn", "Créer le salon"); await attendreTexte(A, "salon privé");
  const code2 = await A.$eval(".code-salon", e => e.textContent.trim());
  d = await etat(); assert.ok(d.demo.secrets[code2], "empreinte du mot de passe"); assert.ok(!JSON.stringify(d).includes("secret\""), "mot de passe jamais écrit en clair");
  const E = await joueur();
  await multi(E); await cliquerTexte(E, ".action .t", "Rejoindre un salon"); await pseudo(E, "EVE"); await attendre(E, () => document.querySelector(".liste-salons") && !document.body.innerText.includes("Chargement"), "liste chargée");
  assert.ok(!(await texte(E)).includes(`Code ${code2}`), "salon privé absent de la liste");
  await E.type(".rejoindre input", code2); await cliquerTexte(E, ".rejoindre .btn", "Rejoindre");
  await attendreTexte(E, "Entre le mot de passe donné par l'hôte.");
  await E.type(".fenetre-mdp input", "faux"); await cliquerTexte(E, ".fenetre-mdp .btn", "Rejoindre"); await attendreTexte(E, "Mot de passe incorrect");
  await E.$eval(".fenetre-mdp input", e => { e.value = ""; }); await E.type(".fenetre-mdp input", "secret"); await cliquerTexte(E, ".fenetre-mdp .btn", "Rejoindre");
  await attendreTexte(E, "Salon de Lea"); await attendreTexte(A, "Eve");

  // un seul appareil (onglet) par compte : un 2e onglet du même compte (même contexte) rejoint le salon de E : le 1er onglet sort
  // (message), le 2e garde la place, le joueur reste inscrit une seule fois
  const E2 = await E.browserContext().newPage();
  E2.on("pageerror", e => erreurs.push(String(e)));
  await E2.setViewport({ width: 1000, height: 800 }); await E2.goto(URL, { waitUntil: "networkidle0" });
  await E2.evaluate(c => Socle.Salons.rejoindre(c, "secret"), code2);
  await attendreTexte(E2, "Salon de Lea");
  await attendreTexte(E, "depuis un autre appareil ou un autre onglet", 12000);
  assert.strictEqual(await E.evaluate(() => Socle.Salons.lobby), "", "1er onglet sorti du salon");
  await sleep(1500);
  d = await etat(); const uidE = await E2.evaluate(() => Socle.FB.uid);
  assert.ok(d.demo.lobbies[code2].players[uidE], "la place reste au 2e onglet");
  assert.strictEqual(d.demo.lobbies[code2].players[uidE].appareil, await E2.evaluate(() => Socle.Salons.appareil), "identifiant du 2e onglet");
  assert.strictEqual(await E2.evaluate(() => Socle.Salons.lobby), code2, "2e onglet toujours dans le salon");

  assert.deepStrictEqual(erreurs, [], "erreurs dans les pages");
  console.log("salons : OK (un appareil par compte, création, liste, réglages, lancement, demande d'entrée, retour au salon, reprise, départ de l'hôte, mot de passe)");
  await b.close(); fb.fermer(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
