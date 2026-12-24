// Coupures de réseau et pseudos, contre le faux serveur Firebase (vraies règles) : rien ne disparaît de l'écran quand une lecture échoue,
// le message dit « pas de connexion » et jamais autre chose, et un pseudo changé sur un appareil n'est pas remis par un autre.
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const { demarrer } = require("../fb/serveur");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REGLES = { rules: Object.assign({}, require("../fb/regles_v7_extrait.json").rules, require("../../database.rules.json").rules) };

(async () => {
  const fb = await demarrer({ regles: REGLES }), FB = `http://127.0.0.1:${fb.port}/`;
  const admin = (chemin, o) => fetch(FB + chemin, o), etat = async () => (await admin("__admin")).json();
  const ecrire = (chemin, v) => admin("__ecrire?chemin=" + encodeURIComponent(chemin), { method: "POST", body: JSON.stringify(v) });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [], blocs = [], bloc = (nom, f) => blocs.push([nom, f]);
  async function appareil() {
    const c = await b.createBrowserContext(), p = await c.newPage(); p.on("pageerror", e => erreurs.push(String(e)));
    await p.setViewport({ width: 390, height: 844 }); await p.goto(BASE + "demo/options.html?test=1&fb=" + encodeURIComponent(FB), { waitUntil: "load" }); return p;
  }
  const attendre = async (p, f, msg, ms = 8000, ...a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f, ...a).catch(() => false)) return; await sleep(80); } throw new Error("délai dépassé : " + msg); };
  const creer = async (p, nom) => { await p.evaluate(async n => { await Socle.FB.jeton(); const e = await Socle.Pseudos.reserver(n) || await Socle.Compte.creer(n.toLowerCase() + "@test.fr", "secret1"); if (e) throw new Error(e); }, nom);
    await attendre(p, () => Socle.Amis.code.length === 6, "code ami"); return p.evaluate(() => Socle.FB.uid); };
  const connecter = async (p, nom) => assert.strictEqual(await p.evaluate(n => Socle.Compte.connecter(n.toLowerCase() + "@test.fr", "secret1"), nom), null);
  const RESEAU = "Connexion au serveur impossible. Vérifie ta connexion internet.";

  // ---- amis : liste, demandes et messages pendant une coupure
  bloc("amis pendant une coupure", async () => {
    const A = await appareil(), uid = await creer(A, "ANA");
    await ecrire(`socle/amis/${uid}/AMI1`, true); await ecrire(`socle/amis/AMI1/${uid}`, true); await ecrire("socle/profils/AMI1", { pseudo: "COPAIN", vu: Date.now(), code: "ABCDEF" });
    await ecrire(`socle/amis_demandes/${uid}/AMI2`, { pseudo: "ZOE", t: Date.now() }); await ecrire("socle/profils/AMI2", { pseudo: "ZOE", vu: Date.now(), code: "GHJKLM" }); await ecrire("socle/codes_amis/GHJKLM", "AMI2");
    await A.evaluate(() => Socle.panneauProfil("amis"));
    const vu = () => A.evaluate(() => ({ amis: (document.querySelector(".tiroir-profil").innerText.match(/MES AMIS \((\d+)\)/i) || [])[1], nom: document.querySelector(".tiroir-profil").innerText.includes("Copain"), demandes: (document.querySelector(".tiroir-profil").innerText.match(/REÇUES \((\d+)\)/i) || [])[1], badge: Socle.Amis.nbNotifications() }));
    await attendre(A, () => document.querySelector(".tiroir-profil").innerText.includes("Zoe") && document.querySelector(".tiroir-profil").innerText.includes("Copain"), "panneau rempli");
    const avant = await vu(); assert.deepStrictEqual(avant, { amis: "1", nom: true, demandes: "1", badge: 1 });
    await A.setOfflineMode(true);
    await A.evaluate(async () => { await Socle.Amis.charger(); await Socle.Amis.relever(); }); await sleep(8500);   // un passage du panneau (8 s) compris
    assert.deepStrictEqual(await vu(), avant, "coupure : la liste, les demandes et la pastille restent");
    assert.strictEqual(await A.evaluate(() => Socle.Amis.ajouter("GHJKLM")), RESEAU, "ajouter un ami");
    assert.strictEqual(await A.evaluate(() => Socle.Amis.demander("AMI3")), RESEAU, "demander un ami (fiche)");
    // accepter, refuser, retirer : rien ne change à l'écran si le serveur n'a pas reçu, et le joueur le sait
    const cliquer = t => A.evaluate(t => [...document.querySelectorAll(".tiroir-profil button")].find(x => x.textContent.trim() === t).click(), t);
    await cliquer("Accepter"); await attendre(A, () => document.querySelector(".tiroir-profil").innerText.includes("Connexion au serveur impossible"), "message sous le code ami");
    assert.deepStrictEqual(await vu(), avant, "accepter sans réseau : la demande reste");
    assert.strictEqual(await A.evaluate(() => Socle.Amis.refuser("AMI2")), RESEAU); assert.strictEqual(await A.evaluate(() => Socle.Amis.retirer("AMI1")), RESEAU);
    assert.deepStrictEqual(await A.evaluate(() => [Object.keys(Socle.Amis.demandes), Object.keys(Socle.Amis.liste)]), [["AMI2"], ["AMI1"]]);
    await A.setOfflineMode(false);
    assert.strictEqual(await A.evaluate(() => Socle.Amis.ajouter("ZZZZZZ")), "Aucun joueur avec ce code.", "réseau revenu : vrai message");
    assert.strictEqual(await A.evaluate(() => Socle.Amis.accepter("AMI2")), null); assert.strictEqual(await A.evaluate(() => Socle.Amis.retirer("AMI1")), null);
    const d = await etat(); assert.deepStrictEqual(Object.keys(d.socle.amis[uid]), ["AMI2"]); assert.ok(d.socle.amis.AMI2[uid]); assert.ok(!(d.socle.amis.AMI1 || {})[uid]);
  });

  // ---- pseudo : « déjà pris » seulement quand il l'est
  bloc("pseudo pendant une coupure", async () => {
    const A = await appareil(); await creer(A, "BASILE"); await ecrire("socle/pseudos/PRIS", "QUELQUUN");
    assert.strictEqual(await A.evaluate(() => Socle.Pseudos.reserver("PRIS")), "Ce pseudo est déjà pris.");
    await A.setOfflineMode(true); assert.strictEqual(await A.evaluate(() => Socle.Pseudos.reserver("LIBRE")), RESEAU); await A.setOfflineMode(false);
    // coupure entre la vérification et l'écriture
    assert.strictEqual(await A.evaluate(async () => { const orig = Socle.FB.req; Socle.FB.req = function (m, p, d) { return m === "PUT" && p.startsWith("pseudos/") ? Promise.resolve({ ok: false }) : orig.call(Socle.FB, m, p, d); }; const e = await Socle.Pseudos.reserver("LIBRE"); Socle.FB.req = orig; return e; }), RESEAU);
    assert.strictEqual(await A.evaluate(() => Socle.pseudo()), "BASILE"); assert.strictEqual(await A.evaluate(() => Socle.Pseudos.reserver("LIBRE")), null);
  });

  // ---- pseudo changé sur un appareil : l'autre le reprend, et ne remet jamais l'ancien
  bloc("pseudo changé sur un autre appareil", async () => {
    const A = await appareil(), uid = await creer(A, "CARLA"), B = await appareil(); await connecter(B, "CARLA"); assert.strictEqual(await B.evaluate(() => Socle.pseudo()), "CARLA");
    assert.strictEqual(await B.evaluate(() => Socle.Pseudos.reserver("NOUVEAU")), null); await sleep(200);
    const profil = async () => (await etat()).socle.profils[uid].pseudo; assert.strictEqual(await profil(), "NOUVEAU");
    await A.evaluate(async () => { Socle.Amis.n = 0; await Socle.Amis.tic(); }); await sleep(300); assert.strictEqual(await profil(), "NOUVEAU", "le signe de vie de l'autre appareil ne remet pas l'ancien pseudo");
    await A.reload({ waitUntil: "load" }); await attendre(A, () => Socle.pseudo() === "NOUVEAU", "l'autre appareil prend le nouveau pseudo"); assert.strictEqual(await profil(), "NOUVEAU");
    assert.strictEqual(await A.evaluate(() => Socle.session.lire().pseudo_reserve), "NOUVEAU");
    // profil pas mis à jour au moment du changement (coupure) : il l'est au signe de vie suivant
    await A.evaluate(async () => { const orig = Socle.FB.req; Socle.FB.req = function (m, p, d) { return m === "PATCH" && p.startsWith("profils/") ? Promise.resolve({ ok: false }) : orig.call(Socle.FB, m, p, d); }; await Socle.Pseudos.reserver("ENCORE"); await new Promise(r => setTimeout(r, 200)); Socle.FB.req = orig; });
    assert.strictEqual(await profil(), "NOUVEAU"); await A.evaluate(async () => { Socle.Amis.n = 0; await Socle.Amis.tic(); }); await sleep(300); assert.strictEqual(await profil(), "ENCORE", "profil rattrapé");
    await A.reload({ waitUntil: "load" }); await attendre(A, () => Socle.Amis.code, "profil relu"); assert.strictEqual(await A.evaluate(() => Socle.pseudo()), "ENCORE");
  });

  // ---- joueur sans compte qui se connecte à son compte : son pseudo provisoire est rendu (sinon « déjà pris » pour toujours, par personne)
  bloc("pseudo d'un joueur sans compte", async () => {
    const A = await appareil(); await creer(A, "DAVID");
    const B = await appareil(); assert.strictEqual(await B.evaluate(async () => { await Socle.FB.jeton(); return Socle.Pseudos.reserver("DAVE"); }), null);
    await connecter(B, "DAVID"); await sleep(200); assert.strictEqual(await B.evaluate(() => Socle.pseudo()), "DAVID");
    assert.strictEqual(await B.evaluate(() => Socle.Pseudos.reserver("DAVE")), null, "il peut le prendre pour son compte");
    // connexion juste après l'ouverture de la page (aucune requête n'est encore partie) : rendu aussi
    const C = await appareil(); assert.strictEqual(await C.evaluate(async () => { await Socle.FB.jeton(); return Socle.Pseudos.reserver("DAVY"); }), null); await C.reload({ waitUntil: "load" });
    await connecter(C, "DAVID"); assert.ok(!(await etat()).socle.pseudos.DAVY, "pseudo provisoire rendu");
    // déconnexion : le pseudo du compte lui reste
    await B.evaluate(() => Socle.Compte.deconnecter()); await connecter(B, "DAVID"); await sleep(200); assert.ok((await etat()).socle.pseudos.DAVE); assert.strictEqual(await B.evaluate(() => Socle.pseudo()), "DAVE");
  });

  // ---- appli ouverte sans réseau : le panneau ne dit pas « pas encore d'amis » (on n'en sait rien)
  bloc("panneau Amis ouvert sans réseau", async () => {
    const A = await appareil(), uid = await creer(A, "EDGAR"); await ecrire(`socle/amis/${uid}/AMI9`, true); await ecrire("socle/profils/AMI9", { pseudo: "YANN", vu: Date.now() });
    const texte = () => A.evaluate(() => document.querySelector(".tiroir-profil").innerText);
    await A.reload({ waitUntil: "load" }); await A.evaluate(() => { const r = Socle.FB.req; window.REQ = r; Socle.FB.req = async () => ({ ok: false, statut: 0 }); Socle.Amis.reinitialiser(); Socle.panneauProfil("amis"); }); await sleep(600);
    assert.ok(!/pas encore d'amis/i.test(await texte()), "pas d'affirmation fausse"); assert.ok((await texte()).includes(RESEAU), "le panneau dit pourquoi il est vide : " + await texte());
    await A.evaluate(() => { Socle.FB.req = window.REQ; }); await attendre(A, () => document.querySelector(".tiroir-profil").innerText.includes("Yann"), "réseau revenu", 10000); assert.ok(!(await texte()).includes(RESEAU));
  });

  // ---- jeton que le serveur juge périmé (horloge du téléphone changée) : renouvelé aussitôt, ce n'est pas un refus des règles
  bloc("jeton périmé", async () => {
    const A = await appareil(), uid = await creer(A, "FLORE"); await admin("__perimer?uid=" + uid, { method: "POST" });
    assert.deepStrictEqual(await A.evaluate(async uid => { const r = await Socle.FB.req("GET", "profils/" + uid); return [r.ok, r.statut, (r.data || {}).pseudo]; }, uid), [true, 200, "FLORE"]);
    // un vrai refus des règles reste un refus
    assert.deepStrictEqual(await A.evaluate(async () => { const r = await Socle.FB.req("GET", "amis/AUTRE"); return [r.ok, r.statut, Socle.FB.refuse(r)]; }), [false, 401, true]);
  });

  // ---- préférences des notifications : seul ce que le joueur touche est envoyé (la lecture peut être lente, ou avoir raté)
  bloc("préférences des notifications", async () => {
    const A = await appareil(), uid = await creer(A, "GASPARD"), prefs = async () => { const x = Object.assign({}, (await etat()).socle.push[uid].prefs); delete x.fuseau; return x; };
    await ecrire(`socle/push/${uid}/prefs`, { ami: false, accepte: true, invitation: true, heure: 8 });
    const page = await A.evaluate(() => { Socle.jeu.notifications = { rappel: { nom: "Rappel" } }; window.CARTE = t => [...document.querySelectorAll(".rg-l")].find(x => x.textContent.includes(t)); window.ETAT = t => { const e = CARTE(t).querySelector("button, [role=switch], input"); return e.valeur !== undefined ? !!e.valeur : e.getAttribute("aria-checked") === "true"; }; return true; }); assert.ok(page);
    await A.evaluate(() => { const g = Socle.FB.req; window.REQ = g; Socle.FB.req = async function (m, c, d) { if (m === "GET" && /\/prefs$/.test(c)) await new Promise(r => setTimeout(r, 700)); return g.call(Socle.FB, m, c, d); }; Socle.reglages(); });
    await A.evaluate(() => CARTE("Invitations").querySelector("button, [role=switch], input").click()); await sleep(1500);
    assert.deepStrictEqual(await prefs(), { ami: false, accepte: true, invitation: false, heure: 8 }, "touché avant la fin de la lecture : le reste ne change pas");
    assert.deepStrictEqual(await A.evaluate(() => [ETAT("Demandes d'ami"), ETAT("Invitations"), ETAT("Ami accepté"), document.querySelector(".rg-heure select").value]), [false, false, true, "8"], "affiché");
    // lecture ratée, puis réseau revenu
    await A.evaluate(() => { Socle.FB.req = async function (m, c, d) { return m === "GET" && /\/prefs$/.test(c) ? { ok: false, statut: 0 } : REQ.call(Socle.FB, m, c, d); }; Socle.reglages(); }); await sleep(200);
    await A.evaluate(() => CARTE("Ami accepté").querySelector("button, [role=switch], input").click()); await sleep(700); assert.deepStrictEqual(await prefs(), { ami: false, accepte: false, invitation: false, heure: 8 });
    // pas de réseau : le joueur sait que ce n'est pas enregistré
    await A.evaluate(() => { Socle.FB.req = async () => ({ ok: false, statut: 0 }); CARTE("Rappel").querySelector("button, [role=switch], input").click(); }); await attendre(A, () => document.body.innerText.includes("Connexion au serveur impossible"), "message");
  });

  const rates = (await Promise.all(blocs.map(([nom, f]) => f().then(() => null, e => `${nom}\n   ${e.message}`)))).filter(Boolean);
  if (erreurs.length) rates.push("erreurs JavaScript : " + erreurs.join(" | "));
  await b.close(); fb.fermer();
  if (rates.length) { console.error("réseau et pseudos : ÉCHEC\n" + rates.join("\n")); process.exit(1); }
  console.log("réseau et pseudos : OK"); process.exit(0);
})().catch(e => { console.error("réseau et pseudos : ÉCHEC", e.message); process.exit(1); });
