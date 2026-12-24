// Socle 1.21, compte et synchronisation (demo/options.html, faux serveur Firebase, vraies règles /socle) : session gardée pendant une
// panne, partie finie juste avant de fermer, deux appareils du même compte, changement de compte sur un appareil, coupures de réseau.
const puppeteer = require("puppeteer-core");
const assert = require("node:assert");
const { demarrer } = require("../fb/serveur");
const BASE = process.env.SOCLE_SITE || "http://127.0.0.1:8100/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REGLES = { rules: Object.assign({}, require("../fb/regles_v7_extrait.json").rules, require("../../database.rules.json").rules) };

(async () => {
  const fb = await demarrer({ regles: REGLES });
  const FB = `http://127.0.0.1:${fb.port}/`, URL = BASE + "demo/options.html?test=1&fb=" + encodeURIComponent(FB);
  const admin = async (chemin, opts) => (await fetch(FB + chemin, opts)).json();
  const etat = () => admin("__admin");
  const ecrire = (chemin, v) => admin("__ecrire?chemin=" + chemin, { method: "POST", body: JSON.stringify(v) });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [];
  async function appareil(q = "&mode=reunir") {
    const c = await b.createBrowserContext(), p = await c.newPage();
    p.on("pageerror", e => erreurs.push(String(e)));
    p.on("console", m => m.type() === "error" && !/40[013]|50\d|Permission|ERR_INTERNET|ERR_FAILED/.test(m.text()) && erreurs.push(m.text()));
    await p.setViewport({ width: 1000, height: 800 }); await p.goto(URL + q, { waitUntil: "networkidle0" }); return p;
  }
  // blocs indépendants (chacun ses comptes et ses navigateurs), lancés ensemble ; tous les échecs sont affichés
  const blocs = [], bloc = (nom, f) => blocs.push([nom, f]);
  const attendre = async (p, f, msg, ms = 8000, ...a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f, ...a).catch(() => false)) return; await sleep(60); } throw new Error("délai dépassé : " + msg); };
  const compte = async (uid, jeu = "opt") => { const c = ((await etat()).socle.comptes || {})[uid]; return c && c[jeu] ? JSON.parse(c[jeu].donnees) : null; };
  const creer = (p, mail) => p.evaluate(async m => { const e = await Socle.Compte.creer(m, "secret1"); if (e) throw new Error(e); return Socle.FB.uid; }, mail);
  const connecter = (p, mail) => p.evaluate(async m => { const e = await Socle.Compte.connecter(m, "secret1"); if (e) throw new Error(e); return Socle.FB.uid; }, mail);

  // ---- S1. renouvellement de la connexion : seul un vrai refus déconnecte ; une panne passagère du serveur garde le compte
  bloc("S1. renouvellement de la connexion", async () => {
    const A = await appareil(), uid = await creer(A, "panne@test.fr");
    const panne = (statut, message) => A.evaluate(async (statut, message) => {
      const f = window.fetch; window.fetch = (u, o) => /v1\/token/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify({ error: { code: statut, message } }), { status: statut })) : f(u, o);
      while (Socle.FB.enCours) await Socle.FB.enCours;   // (renouvellement déjà parti en arrière-plan)
      Socle.FB.jetonId = null; Socle.FB.expire = 0; const t = await Socle.FB.jeton(); window.fetch = f;
      return { t, email: Socle.Compte.email(), uid: Socle.FB.uid, expire: !!Socle.session.lire().compte_expire };
    }, statut, message);
    for (const [s, m] of [[503, "Backend Error"], [429, "QUOTA_EXCEEDED"], [403, "Requests from referer are blocked."]])
      assert.deepStrictEqual(await panne(s, m), { t: null, email: "panne@test.fr", uid, expire: false }, `erreur ${s} au renouvellement : le compte reste connecté`);
    assert.strictEqual(await A.evaluate(() => Socle.FB.jeton()), "tok-" + uid, "serveur revenu : même joueur");
    const r = await panne(400, "TOKEN_EXPIRED"); assert.strictEqual(r.email, null, "connexion refusée (mot de passe changé) : déconnecté"); assert.ok(r.expire, "« Ta session a expiré »");
  });

  const jouer = (p, n, jour = "10") => p.evaluate((n, jour) => Socle.Stats.enregistrer("opt_stats", { date: `2026-12-${jour}T10:00:0${n}.000Z`, n }), n, jour);
  const regler = (p, v) => p.evaluate(v => { Socle.config.maj(v); }, v);
  const pousser = p => p.evaluate(() => Socle.Compte.pousser()), tirer = p => p.evaluate(() => Socle.Compte.tirer());
  const local = p => p.evaluate(() => { const c = Socle.config.lire(); return { a: c.a ?? null, b: c.b ?? null, parties: Socle.Stats.lire("opt_stats").parties.map(x => x.n) }; });
  const surCompte = async uid => { const c = await compte(uid) || {}; return { a: (c.opt_config || {}).a ?? null, b: (c.opt_config || {}).b ?? null, parties: ((c.opt_stats || {}).parties || []).map(x => x.n) }; };
  const maj = async uid => ((await etat()).socle.comptes[uid].opt || {}).maj;
  const attendreCompte = async (uid, voulu, msg) => { let v; for (let i = 0; i < 60; i++) { v = await surCompte(uid); if (JSON.stringify(v) === JSON.stringify(voulu)) return; await sleep(100); } assert.deepStrictEqual(v, voulu, msg); };

  // ---- S2. partie finie juste avant de fermer la page : elle part à l'ouverture suivante
  bloc("S2. partie finie juste avant de fermer la page", async () => {
    const A = await appareil(), uid = await creer(A, "fermer@test.fr"); await regler(A, { a: 1 }); await jouer(A, 1); await pousser(A);
    await jouer(A, 2); await regler(A, { a: 2 }); await A.reload({ waitUntil: "load" });
    await attendreCompte(uid, { a: 2, b: null, parties: [2, 1] }, "partie et réglage d'avant la fermeture envoyés à la réouverture");
    const m = await maj(uid); await A.reload({ waitUntil: "load" }); await sleep(1500); assert.strictEqual(await maj(uid), m, "rien de neuf : rien n'est renvoyé");
    // première ouverture après la mise à jour du socle (aucune empreinte gardée) : pareil
    await A.evaluate(() => { const s = Socle.session.lire(); delete s.compte_base; localStorage.setItem("socle_session", JSON.stringify(s)); }); await jouer(A, 3); await A.reload({ waitUntil: "load" });
    await attendreCompte(uid, { a: 2, b: null, parties: [3, 2, 1] }, "sans empreinte gardée (ancienne version) : envoyé aussi");
  });

  // ---- S3. deux appareils ouverts sur le même compte : rien ne se perd
  bloc("S3. deux appareils ouverts sur le même compte", async () => {
    const A = await appareil(), uid = await creer(A, "deux@test.fr"); await regler(A, { a: 1, b: 1 }); await jouer(A, 1); await pousser(A);
    const B = await appareil(); await connecter(B, "deux@test.fr"); assert.deepStrictEqual(await local(B), { a: 1, b: 1, parties: [1] }, "le compte arrive sur le 2e appareil");
    await regler(A, { a: 2 }); await jouer(A, 2); await pousser(A);   // B ne le sait pas encore
    await regler(B, { b: 2 }); await jouer(B, 3); await pousser(B);
    const tout = { a: 2, b: 2, parties: [3, 2, 1] };
    await attendreCompte(uid, tout, "le compte a ce qu'ont fait les deux appareils"); assert.deepStrictEqual(await local(B), tout, "le 2e appareil aussi");
    await A.reload({ waitUntil: "load" }); await attendre(A, () => Socle.config.lire().b === 2, "le 1er appareil reçoit la suite"); assert.deepStrictEqual(await local(A), tout);
    // rien de neuf : les deux appareils ne se renvoient pas l'avancement sans fin
    await sleep(500); const m = await maj(uid); for (const p of [B, A, B, A]) { await tirer(p); await pousser(p); } assert.strictEqual(await maj(uid), m, "pas d'aller-retour sans fin");
    // le même réglage changé des deux côtés : celui arrivé en premier sur le compte
    await regler(A, { a: 7 }); await pousser(A); await regler(B, { a: 8 }); await pousser(B); await sleep(300); assert.strictEqual((await surCompte(uid)).a, 7); assert.strictEqual((await local(B)).a, 7);
  });

  // ---- S12. changer de compte sur un appareil : l'avancement ne passe jamais d'un compte à l'autre
  bloc("S12. changer de compte sur un appareil", async () => {
    await admin("__compte?email=paul@test.fr&mdp=secret1&uid=UPAUL", { method: "POST" });
    const A = await appareil(), uid = await creer(A, "lea@test.fr"); await regler(A, { a: 1 }); await jouer(A, 1); await pousser(A);
    await A.evaluate(() => Socle.Compte.deconnecter()); await connecter(A, "paul@test.fr"); await sleep(500);
    assert.deepStrictEqual(await local(A), { a: null, b: null, parties: [] }, "un compte sans avancement repart de zéro, pas de celui du compte d'avant");
    assert.deepStrictEqual(await surCompte("UPAUL"), { a: null, b: null, parties: [] }, "rien de l'autre joueur sur son compte");
    await jouer(A, 5); await pousser(A); await A.evaluate(() => Socle.Compte.deconnecter()); await connecter(A, "lea@test.fr");
    assert.deepStrictEqual(await local(A), { a: 1, b: null, parties: [1] }, "de retour sur le 1er compte : le sien, sans la partie de l'autre");
    await A.evaluate(() => Socle.Compte.deconnecter()); const neuf = await creer(A, "neuf@test.fr"); await sleep(300);
    assert.deepStrictEqual(await surCompte(neuf), { a: null, b: null, parties: [] }, "nouveau compte créé après une déconnexion : de zéro aussi");
    // joueur sans compte : son avancement part dans le compte qu'il crée ou dans un compte encore vide
    const C = await appareil(); await regler(C, { a: 4 }); await jouer(C, 4); const uc = await creer(C, "anonyme@test.fr"); await attendreCompte(uc, { a: 4, b: null, parties: [4] }, "joueur sans compte : son avancement le suit");
    await admin("__compte?email=vide@test.fr&mdp=secret1&uid=UVIDE", { method: "POST" });
    const D = await appareil(); await regler(D, { a: 6 }); await jouer(D, 6); await connecter(D, "vide@test.fr"); await attendreCompte("UVIDE", { a: 6, b: null, parties: [6] }, "compte encore vide : celui de l'appareil");
    // session expirée puis reconnexion au même compte : ce qui a été joué entre-temps est gardé
    await C.evaluate(() => { Socle.session.maj({ compte_email: null, compte_expire: true, auth_refresh: null }); }); await jouer(C, 7); await connecter(C, "anonyme@test.fr");
    await attendreCompte(uc, { a: 4, b: null, parties: [7, 4] }, "partie jouée pendant la déconnexion gardée");
  });

  // ---- envoi en arrière-plan pendant la connexion : l'avancement du compte n'est jamais écrasé avant d'avoir été lu
  bloc("envoi en arrière-plan pendant la connexion", async () => {
    await admin("__compte?email=ana@test.fr&mdp=secret1&uid=UANA", { method: "POST" });
    for (const mode of ["reunir", "normal"]) {
      await ecrire("socle/comptes/UANA/opt", { maj: Date.now() - 60000, donnees: JSON.stringify({ opt_config: { a: 50, b: 51 }, opt_stats: { parties: [] } }) });
      const A = await appareil("&mode=" + mode); await regler(A, { a: 3 });
      await A.evaluate(async () => {
        const orig = Socle.FB.req.bind(Socle.FB); Socle.FB.req = async (m, p, x) => { if (m === "GET" && p.startsWith("profils/")) await new Promise(r => setTimeout(r, 500)); return orig(m, p, x); };
        const c = Socle.Compte.connecter("ana@test.fr", "secret1"); while (!Socle.Compte.email()) await new Promise(r => setTimeout(r, 10));
        await Socle.Compte.pousser(); await c; Socle.FB.req = orig;
      });
      await sleep(400); assert.strictEqual((await surCompte("UANA")).a, 50, `${mode} : le compte garde son avancement`); assert.strictEqual((await local(A)).a, 50, `${mode} : et l'appareil le reçoit`);
    }
  });

  // ---- quitter le compte : le dernier avancement part d'abord, et cet appareil ne reçoit plus les notifications de ce compte
  bloc("se déconnecter", async () => {
    const A = await appareil(), uid = await creer(A, "partir@test.fr"); await A.evaluate(() => clearInterval(Socle.Amis.minuteur)); await jouer(A, 1); await pousser(A);
    await ecrire(`socle/push/${uid}/abos`, Object.fromEntries(["aCEJEU", "aAUTREJEU", "aTELEPHONE"].map(k => [k, { e: "https://x/" + k, k: "k", a: "a", j: "opt" }]))); await A.evaluate(() => Socle.configJeu("socle_notifs").maj({ abo_opt: "aCEJEU", abo_autre: "aAUTREJEU" }));
    await jouer(A, 2); await A.evaluate(() => Socle.Compte.deconnecter());
    assert.deepStrictEqual(await surCompte(uid), { a: null, b: null, parties: [2, 1] }, "partie finie juste avant de se déconnecter");
    assert.deepStrictEqual(Object.keys((await etat()).socle.push[uid].abos), ["aTELEPHONE"], "abonnements de cet appareil retirés, celui du téléphone reste");
    assert.deepStrictEqual(await A.evaluate(() => [Socle.Compte.email(), Socle.FB.uid]), [null, ""]);
    // hors ligne : on peut quand même se déconnecter, sans attendre longtemps
    const B = await appareil(); await connecter(B, "partir@test.fr"); await jouer(B, 3); await B.setOfflineMode(true); const t0 = Date.now(); await B.evaluate(() => Socle.Compte.deconnecter()); assert.ok(Date.now() - t0 < 6000); assert.strictEqual(await B.evaluate(() => Socle.Compte.email()), null);
  });

  // ---- page mise en arrière-plan puis reprise (appli laissée ouverte) : envoi en partant, relecture en revenant
  bloc("arrière-plan", async () => {
    const A = await appareil(), uid = await creer(A, "fond@test.fr"), B = await appareil(); await connecter(B, "fond@test.fr"); for (const p of [A, B]) await p.evaluate(() => clearInterval(Socle.Amis.minuteur));
    const cacher = (p, v, avance = 0) => p.evaluate((v, avance) => { const D = Date.now; if (avance) Date.now = () => D() + avance; Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); }, v, avance);
    await jouer(A, 1); await cacher(A, true); await attendreCompte(uid, { a: null, b: null, parties: [1] }, "envoyé en quittant l'écran");
    await cacher(B, true); await sleep(50); await cacher(B, false, 20000); await attendre(B, () => Socle.Stats.lire("opt_stats").parties.length === 1, "relu au retour sur la page", 3000);
  });

  // ---- jeu qui complète la réunion du socle (reunir: true et fusionner, sans synchroCles) : comme RÉMOMY
  bloc("fusionner qui complète la réunion", async () => {
    const champs = p => p.evaluate(() => { const c = Socle.config.lire(); return [c.a ?? null, c.b ?? null, c.jour ?? null]; });
    const A = await appareil("&mode=fusionner"); await creer(A, "completer@test.fr"); await regler(A, { a: 1, b: 1, jour: "2026-12-20" }); await pousser(A);
    const B = await appareil("&mode=fusionner"); await connecter(B, "completer@test.fr"); await regler(B, { b: 2, jour: "2026-12-19" }); await pousser(B);
    await regler(A, { a: 5 }); await tirer(A); assert.deepStrictEqual(await champs(A), [5, 2, "2026-12-20"], "chacun son champ, et la règle du jeu (jour)");
    await pousser(A); await tirer(B); assert.deepStrictEqual(await champs(B), [5, 2, "2026-12-20"]);
    // un autre compte sur cet appareil : rien ne reste du joueur précédent, même les champs que ce compte n'a pas
    const C = await appareil("&mode=fusionner"); await creer(C, "completer2@test.fr"); await regler(C, { b: 9 }); await pousser(C);
    await A.evaluate(() => Socle.Compte.deconnecter()); await connecter(A, "completer2@test.fr"); assert.deepStrictEqual(await champs(A), [null, 9, null]);
  });

  // ---- thème perso supprimé sur un appareil : il ne revient pas par l'autre
  bloc("thème perso supprimé ailleurs", async () => {
    const A = await appareil(), uid = await creer(A, "themes@test.fr"), B = await appareil(), T = { bg: "#101010", type: "PERSO" };
    await regler(A, { custom_themes: { MIEN: T, AUTRE: T } }); await pousser(A); await connecter(B, "themes@test.fr"); assert.ok(await B.evaluate(() => !!Socle.THEMES.MIEN && !!Socle.THEMES.AUTRE), "reçus");
    await regler(A, { custom_themes: { AUTRE: T } }); await pousser(A); await tirer(B); assert.deepStrictEqual(await B.evaluate(() => Object.keys(Socle.THEMES).filter(n => Socle.THEMES[n].type === "PERSO")), ["AUTRE"]);
  });

  const rates = (await Promise.all(blocs.map(([nom, f]) => f().then(() => null, e => `${nom}\n   ${e.message}`)))).filter(Boolean);
  if (erreurs.length) rates.push("erreurs JavaScript : " + erreurs.join(" | "));
  await b.close(); fb.fermer();
  if (rates.length) { console.error("synchronisation : ÉCHEC\n" + rates.join("\n")); process.exit(1); }
  console.log("synchronisation : OK"); process.exit(0);
})().catch(e => { console.error("synchronisation : ÉCHEC", e.message); process.exit(1); });
