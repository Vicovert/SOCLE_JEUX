// Options du socle 1.5 (demandées par SMOUT) sur demo/options.html, contre le faux serveur Firebase (vraies règles /socle) :
// A. brancher / demarrer({ retour: false }) ; B. options du panneau Amis ; C. synchronisation (synchroCles, fusionner, reprise,
// session d'un autre stockage) ; D. profil fiable (une lecture ratée n'écrase rien, une seule exécution à la fois).
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const { demarrer } = require("../fb/serveur");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REGLES = { rules: Object.assign({}, require("../fb/regles_v7_extrait.json").rules, require("../../database.rules.json").rules,
  { opt_ancien: { comptes: { $uid: { ".read": "auth != null && auth.uid === $uid" } } } }) };

(async () => {
  const fb = await demarrer({ regles: REGLES });
  const FB = `http://127.0.0.1:${fb.port}/`, URL = BASE + "demo/options.html?test=1&fb=" + encodeURIComponent(FB);
  const admin = async (chemin, opts) => (await fetch(FB + chemin, opts)).json();
  const etat = () => admin("__admin");
  const ecrire = (chemin, v) => admin("__ecrire?chemin=" + chemin, { method: "POST", body: JSON.stringify(v) });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [];
  async function joueur(q = "") {
    const c = await b.createBrowserContext(), p = await c.newPage();
    p.on("pageerror", e => erreurs.push(String(e))); p.on("console", m => m.type() === "error" && !/401|403|Permission/.test(m.text()) && erreurs.push(m.text()));
    await p.setViewport({ width: 1000, height: 800 }); await p.goto(URL + q, { waitUntil: "networkidle0" }); return p;
  }
  const attendre = async (p, f, msg, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f, arg).catch(() => false)) return; await sleep(100); } throw new Error("délai dépassé : " + msg); };
  const texte = p => p.evaluate(() => document.body.innerText);

  // ---- A. se brancher sans prendre les écrans
  {
    const t = await joueur("&mode=brancher");
    const av = await t.evaluate(() => ({ jeu: Socle.jeu && Socle.jeu.id, ecran: document.getElementById("app").children.length, n: history.length, etat: history.state, accueil: Socle.enAccueil }));
    assert.strictEqual(av.jeu, "opt", "Socle.jeu posé par brancher"); assert.strictEqual(av.ecran, 0, "brancher ne dessine pas l'accueil"); assert.ok(!av.accueil);
    await t.mouse.click(20, 20); await t.keyboard.press("a"); await sleep(200);
    const ap = await t.evaluate(() => { dispatchEvent(new PopStateEvent("popstate", { state: null })); return { n: history.length, etat: history.state, ecran: document.getElementById("app").children.length }; });
    assert.strictEqual(ap.n, av.n, "brancher : aucun pushState au premier clic ou à la première touche"); assert.strictEqual(ap.ecran, 0, "brancher : popstate n'est pas traité par le socle");
    const s = await joueur("&mode=sans-retour"); const n0 = await s.evaluate(() => history.length);
    assert.ok(await s.evaluate(() => document.getElementById("app").children.length > 0), "demarrer({ retour: false }) dessine l'accueil");
    await s.mouse.click(20, 20); await sleep(200); assert.strictEqual(await s.evaluate(() => history.length), n0, "retour: false : pas de pushState");
    const d = await joueur(""); const m0 = await d.evaluate(() => history.length);
    await d.mouse.click(20, 20); await sleep(200); assert.strictEqual(await d.evaluate(() => history.length), m0 + 1, "demarrer normal : retour du téléphone armé (comme avant)");
  }

  // ---- B. panneau Amis : options du jeu ; D. profil fiable
  const A = await joueur("&salon=777&notifs=3");
  await A.evaluate(async () => { await Socle.Compte.creer("lea@test.fr", "secret1"); await Socle.Pseudos.reserver("LEA"); await Socle.Amis.assurerProfil(); });
  const uidA = await A.evaluate(() => Socle.FB.uid);
  let d = await etat();
  assert.strictEqual(d.socle.profils[uidA].salon, "777", "profil() du jeu : salon écrit dans le profil");
  const code0 = d.socle.profils[uidA].code, cree0 = d.socle.profils[uidA].cree; assert.ok(code0 && cree0);
  await ecrire(`socle/amis/${uidA}/UBOB`, true); await ecrire(`socle/amis/UBOB/${uidA}`, true);
  await ecrire("socle/profils/UBOB", { pseudo: "BOB", code: "BOBBY2", vu: 1, jeu: "opt", salon: "4321" });
  await A.evaluate(() => Socle.panneauProfil("amis"));
  await attendre(A, () => document.querySelector(".ti-ami"), "ligne d'ami");
  const t = await texte(A);
  assert.ok(t.includes("Dans un salon · 4321"), "statut(profil) du jeu avant le statut commun");
  assert.ok(await A.$(".rejoindre-ami"), "actions(uid, profil) du jeu sur la ligne de l'ami"); assert.ok(await A.$(".ti-ami .btn, .ti-ami .lien"), "« Retirer » toujours là");
  assert.ok(t.includes("Invitations du jeu"), "sections() du jeu en haut de l'onglet Amis");
  assert.strictEqual(await A.$eval(".ti-onglet .bd", e => e.textContent), "3", "notifications() du jeu ajoutées à la pastille");
  await A.click(".rejoindre-ami"); await A.click(".ti-ami .n");
  assert.deepStrictEqual(await A.evaluate(() => OPT.ouverts), ["rejoindre:4321", "fiche:BOB"], "ouvrir(uid, profil) au clic sur l'ami");
  // bandeau du jeu avant celui des demandes d'ami
  await ecrire(`socle/amis_demandes/${uidA}/UXAV`, { pseudo: "XAVIER", t: Date.now() });
  await A.evaluate(() => document.querySelector(".tiroir-profil .ti-x button, .tiroir-profil .ti-x [aria-label='Fermer']").click());
  await A.evaluate(async () => { OPT.bandeau = true; await Socle.Amis.relever(); });
  assert.ok(!(await A.$(".bandeau-ami")), "le bandeau du jeu passe avant : pas de bandeau de demande d'ami");
  await A.evaluate(() => { OPT.bandeau = false; Socle.Amis.signaler(); });
  assert.ok(await A.$(".bandeau-ami"), "sans bandeau du jeu : celui des demandes d'ami");
  // sans options : le panneau est celui d'avant (jeu de démo)
  { const dm = await b.createBrowserContext().then(c => c.newPage()); await dm.setViewport({ width: 1000, height: 800 });
    await dm.goto(BASE + "demo/index.html?test=1&fb=" + encodeURIComponent(FB), { waitUntil: "networkidle0" });
    assert.ok(await dm.evaluate(() => !Socle.jeu.amis), "la démo n'a pas d'options amis"); }

  // D. profil fiable
  assert.ok(await A.evaluate(() => Socle.Amis.assurerProfil() === Socle.Amis.assurerProfil()), "une seule exécution à la fois");
  await A.evaluate(async () => { await Socle.Amis.assurerProfil(); });
  const rate = await A.evaluate(async () => {
    const orig = Socle.FB.req.bind(Socle.FB); let n = 0, ecritures = 0;
    Socle.FB.req = async (m, p, x) => { if (m !== "GET") ecritures++; return m === "GET" && p.startsWith("profils/") && n++ < 1 ? { ok: false } : orig(m, p, x); };
    await Socle.Amis.assurerProfil(); const e1 = ecritures;
    await Socle.Amis.assurerProfil(); Socle.FB.req = orig; return { e1, e2: ecritures };
  });
  assert.strictEqual(rate.e1, 0, "lecture du profil ratée : rien n'est écrit"); assert.ok(rate.e2 > 0, "lecture réussie : le profil est mis à jour");
  d = await etat(); assert.strictEqual(d.socle.profils[uidA].code, code0, "même code ami"); assert.strictEqual(d.socle.profils[uidA].cree, cree0, "même date d'arrivée");
  const nbCodes = Object.keys(d.socle.codes_amis).length;
  await A.reload({ waitUntil: "load" }); await A.evaluate(() => Socle.panneauProfil("amis")); await sleep(1500);
  d = await etat(); assert.strictEqual(d.socle.profils[uidA].code, code0, "rechargement puis Amis aussitôt : même code"); assert.strictEqual(d.socle.profils[uidA].cree, cree0, "même date");
  assert.strictEqual(Object.keys(d.socle.codes_amis).length, nbCodes, "aucun nouveau code ami");

  // ---- C. synchronisation : synchroCles, fusionner, reprise, garde en cas de lecture ratée
  const D1 = await joueur();
  await D1.evaluate(async () => { localStorage.setItem("opt_config", JSON.stringify({ a: 1, b: 2, secret: "s1", jour: "2026-12-09" })); await Socle.Compte.creer("sync@test.fr", "secret1"); await Socle.Compte.pousser(true); });
  const uidS = await D1.evaluate(() => Socle.FB.uid);
  d = await etat(); assert.deepStrictEqual(JSON.parse(d.socle.comptes[uidS].opt.donnees), { opt_config: { a: 1, b: 2, jour: "2026-12-09" } }, "synchroCles : seuls ces champs partent (pas « secret »)");
  const D2 = await joueur();
  await D2.evaluate(async () => { localStorage.setItem("opt_config", JSON.stringify({ secret: "s2", jour: "2026-12-10", a: 9 })); await Socle.Compte.connecter("sync@test.fr", "secret1"); });
  const c2 = await D2.evaluate(() => JSON.parse(localStorage.getItem("opt_config")));
  assert.deepStrictEqual(c2, { secret: "s2", jour: "2026-12-10", a: 1, b: 2 }, "fusionner : le compte apporte a et b, le jour joué sur l'appareil reste, « secret » n'est pas touché");
  await sleep(800); d = await etat();
  assert.strictEqual(JSON.parse(d.socle.comptes[uidS].opt.donnees).opt_config.jour, "2026-12-10", "le résultat de la fusion est renvoyé au compte");
  await ecrire(`socle/comptes/${uidS}/opt`, { maj: Date.now() + 1000, donnees: JSON.stringify({ opt_config: { a: 1, b: 2, jour: "2026-12-10", deblocage: "2026-12-10" } }) });
  const D3 = await joueur();
  await D3.evaluate(async () => { await Socle.Compte.connecter("sync@test.fr", "secret1"); });
  assert.strictEqual(await D3.evaluate(() => JSON.parse(localStorage.getItem("opt_config")).vu_deblocage), "2026-12-10", "champ du compte hors synchroCles lu par fusionner");
  // reprise d'un ancien emplacement (jamais modifié)
  await admin("__compte?email=ancien@test.fr&mdp=secret1&uid=U9", { method: "POST" });
  const ancien = { maj: 1700000000000, donnees: JSON.stringify({ a: 5, jour: "2026-01-01", stats: { x: 1 } }) };
  await ecrire("opt_ancien/comptes/U9", ancien);
  const R = await joueur();
  await R.evaluate(async () => { await Socle.Compte.connecter("ancien@test.fr", "secret1"); });
  assert.deepStrictEqual(await R.evaluate(() => JSON.parse(localStorage.getItem("opt_config"))), { a: 5, jour: "2026-01-01" }, "reprise : l'ancien avancement est appliqué (champs de synchroCles)");
  await sleep(800); d = await etat();
  assert.deepStrictEqual(d.opt_ancien.comptes.U9, ancien, "l'ancien emplacement n'est jamais modifié");
  assert.strictEqual(JSON.parse(d.socle.comptes.U9.opt.donnees).opt_config.a, 5, "copie sous /socle/comptes/<uid>/<jeu>");
  // garde : lecture du compte ratée → rien n'est écrasé
  const garde = await R.evaluate(async () => {
    const orig = Socle.FB.req.bind(Socle.FB);
    Socle.FB.req = async (m, p, x) => m === "GET" && p.startsWith("comptes/") ? { ok: false } : orig(m, p, x);
    localStorage.setItem("opt_config", JSON.stringify({ a: 99, jour: "2026-01-01" }));
    const t = await Socle.Compte.tirer(), inc = Socle.Compte.incertain, p = await Socle.Compte.pousser(true);
    Socle.FB.req = orig; return { t, inc, p };
  });
  assert.deepStrictEqual(garde, { t: false, inc: true, p: false }, "lecture ratée : pas de poussée"); d = await etat();
  assert.strictEqual(JSON.parse(d.socle.comptes.U9.opt.donnees).opt_config.a, 5, "le compte n'est pas écrasé");
  assert.ok(await R.evaluate(() => Socle.Compte.pousser(true)), "lecture rétablie : la poussée reprend"); d = await etat();
  assert.strictEqual(JSON.parse(d.socle.comptes.U9.opt.donnees).opt_config.a, 99);

  // session d'un autre stockage
  const S = await joueur("&mode=brancher");
  const rs = await S.evaluate(() => {
    localStorage.removeItem("socle_session");
    localStorage.setItem("smout_config", JSON.stringify({ auth_refresh: "r-S9", compte_email: "paul@test.fr", pseudo: "PAUL", autre: "x" }));
    const autre = Socle.session.lireAutre("smout_config"), out = { autre, cmp0: Socle.session.comparer(autre) };
    out.r1 = Socle.session.importer(autre); out.apres1 = Socle.session.lire();
    const autre2 = { auth_refresh: "r-S8", compte_email: "zoe@test.fr", pseudo: "ZOE" };
    out.r2 = Socle.session.importer(autre2); out.apres2 = Socle.session.lire().compte_email;
    out.r3 = Socle.session.importer(autre2, { ecraserAnonyme: true }); out.apres3 = Socle.session.lire().compte_email;
    out.r4 = Socle.session.importer(autre2, { ecraser: true }); out.apres4 = Socle.session.lire().compte_email;
    localStorage.setItem("socle_session", JSON.stringify({ auth_refresh: "r-anon" }));
    out.cmp5 = Socle.session.comparer(autre); out.r5 = Socle.session.importer(autre, { ecraserAnonyme: true }); out.apres5 = Socle.session.lire().compte_email;
    out.vide = Socle.session.importer({});
    return out;
  });
  assert.deepStrictEqual(rs.autre, { auth_refresh: "r-S9", compte_email: "paul@test.fr", pseudo: "PAUL" }, "lireAutre : champs de session connus seulement");
  assert.strictEqual(rs.cmp0.existe, false); assert.strictEqual(rs.r1, "importe"); assert.strictEqual(rs.apres1.compte_email, "paul@test.fr");
  assert.strictEqual(rs.r2, "existe"); assert.strictEqual(rs.apres2, "paul@test.fr", "session existante jamais écrasée sans choix");
  assert.strictEqual(rs.r3, "existe"); assert.strictEqual(rs.apres3, "paul@test.fr", "ecraserAnonyme ne remplace pas une session avec e-mail");
  assert.strictEqual(rs.r4, "importe"); assert.strictEqual(rs.apres4, "zoe@test.fr", "ecraser : choix explicite");
  assert.strictEqual(rs.cmp5.anonyme, true); assert.strictEqual(rs.r5, "importe"); assert.strictEqual(rs.apres5, "paul@test.fr", "ecraserAnonyme remplace une session de joueur sans compte");
  assert.strictEqual(rs.vide, "vide");

  assert.deepStrictEqual(erreurs, [], "aucune erreur JavaScript : " + erreurs.join(" | "));
  console.log("socle 1.5 : OK (brancher, retour, panneau Amis du jeu, profil fiable, synchroCles, fusionner, reprise, session d'un autre stockage)");
  await b.close(); fb.fermer(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
