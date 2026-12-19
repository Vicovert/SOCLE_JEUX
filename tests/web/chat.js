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

  // 1. A (grand écran) crée un salon, B (téléphone) le rejoint
  const A = await joueur(1400);
  await multi(A);
  await cliquerTexte(A, ".action .t", "Créer un salon"); await pseudo(A, "LEA");
  await attendreTexte(A, "Visibilité"); await cliquerTexte(A, ".btn", "Créer le salon");
  await attendreTexte(A, "Salon de Lea");
  const code = await A.$eval(".code-salon", e => e.textContent.trim());
  const B = await joueur(390);
  await multi(B); await cliquerTexte(B, ".action .t", "Rejoindre un salon"); await pseudo(B, "BOB");
  await attendreTexte(B, "Salon de Lea"); await cliquerTexte(B, ".carte-salon .t", "Salon de Lea");
  await attendreTexte(B, "En attente du lancement par l'hôte");

  // 2. grand écran : panneau fixe à droite, jeu décalé ; téléphone : bouton 💬 sans fil ouvert
  await attendre(A, () => !!document.querySelector(".chat") && getComputedStyle(document.querySelector(".chat")).position === "fixed", "panneau chat PC");
  assert.ok(await A.evaluate(() => { const r = document.querySelector(".chat").getBoundingClientRect(); return r.width === 290 && r.right === innerWidth && r.height === innerHeight; }), "panneau de 290 px à droite, toute la hauteur");
  assert.ok(await A.evaluate(() => parseFloat(getComputedStyle(document.body).paddingRight) === 290), "le contenu se décale à gauche");
  assert.ok(await A.evaluate(() => getComputedStyle(document.querySelector(".chat-bouton")).display === "none"), "pas de bouton sur grand écran");
  await attendre(B, () => !!document.querySelector(".chat-bouton") && getComputedStyle(document.querySelector(".chat-bouton")).display !== "none", "bouton sur téléphone");
  assert.ok(await B.evaluate(() => document.querySelector(".chat").getBoundingClientRect().top >= innerHeight - 1), "fil fermé : hors de l'écran");

  // 3. A écrit : B voit la pastille et la bulle de 4 s ; B ouvre, répond par un message rapide
  await A.type(".chat-champ", "Salut Bob"); await A.keyboard.press("Enter");
  await attendre(B, () => document.querySelector(".chat-pastille") && !document.querySelector(".chat-pastille").classList.contains("cache") && document.querySelector(".chat-pastille").textContent === "1", "pastille 1");
  assert.ok((await B.$eval(".chat-bulle", e => e.textContent)).includes("Lea · Salut Bob"), "bulle du message reçu");
  await attendre(B, () => document.querySelector(".chat-bulle").classList.contains("cache"), "bulle disparue", 7000);
  await B.click(".chat-bouton"); await sleep(400);
  assert.ok(await B.evaluate(() => [...document.querySelectorAll(".chat-texte")].some(x => x.textContent === "Salut Bob")), "message lu dans le fil");
  assert.ok(await B.evaluate(() => document.querySelector(".chat-pastille").classList.contains("cache")), "pastille retirée");
  await cliquerTexte(B, ".chat-rapide", "GG");
  await attendre(A, () => [...document.querySelectorAll(".chat-texte")].some(x => x.textContent === "GG"), "A voit GG");
  assert.ok(await A.evaluate(() => [...document.querySelectorAll(".chat-msg")].find(x => x.textContent.includes("Salut Bob")).classList.contains("moi")), "mes messages à droite");

  // 4. anti-spam (1 message / 2 s), filtre du jeu, 120 caractères, format dans la base
  await sleep(2100); await A.type(".chat-champ", "un"); await A.keyboard.press("Enter");
  await A.type(".chat-champ", "trop vite"); await A.keyboard.press("Enter");
  assert.ok((await A.$eval(".chat-err", e => e.textContent)).includes("Doucement"), "anti-spam");
  await sleep(2100); await A.evaluate(() => { document.querySelector(".chat-champ").value = ""; });
  await A.type(".chat-champ", "message INTERDIT"); await A.keyboard.press("Enter");
  assert.ok((await A.$eval(".chat-err", e => e.textContent)).includes("pas autorisé"), "filtre du jeu");
  assert.strictEqual(await A.$eval(".chat-champ", e => e.maxLength), 120, "120 caractères");
  const d = await etat(); const msgs = Object.values(d.demo.lobbies[code].chat);
  assert.strictEqual(msgs.length, 3, "3 messages écrits : " + JSON.stringify(msgs));
  assert.ok(msgs.every(m => m.uid && m.pseudo && m.texte && typeof m.t === "number"), "format des messages");

  // 5. seuls les 50 derniers sont gardés
  await A.evaluate(async code => { for (let i = 0; i < 52; i++) await Socle.FB.ok("PUT", `/demo/lobbies/${code}/chat/z${String(i).padStart(3, "0")}`, { uid: Socle.FB.uid, pseudo: "Lea", texte: "m" + i, t: { ".sv": "timestamp" } }); }, code);
  await A.waitForFunction(() => Object.keys(Socle.Chat.derniers || {}).length >= 55, { timeout: 5000 });   // le tour de lecture (1 s) a vu les 52 écritures : le ménage se fait sur des données à jour
  await A.evaluate(() => { Socle.Chat.dernierEnvoi = 0; document.querySelector(".chat-champ").value = ""; }); await A.type(".chat-champ", "dernier"); await A.keyboard.press("Enter"); await sleep(1500);
  const n = Object.keys((await etat()).demo.lobbies[code].chat).length;
  assert.ok(n <= 51, "au plus 50 gardés (+ marge d'une écriture) : " + n);

  // 6. à la sortie du salon, le chat disparaît
  await cliquerTexte(B, ".chat-fermer", "✕").catch(() => {}); await B.evaluate(() => { document.querySelector(".chat-fermer").click(); });
  await B.evaluate(() => Socle.Salons.quitter()).catch(() => {}); await sleep(1800);
  assert.ok(!(await B.$(".chat")), "chat retiré hors du salon");

  assert.deepStrictEqual(erreurs, [], "erreurs : " + erreurs.join(" | "));
  await b.close(); fb.arreter && fb.arreter(); console.log("chat : OK"); process.exit(0);
})().catch(e => { console.error("chat : ÉCHEC", e.message); process.exit(1); });
