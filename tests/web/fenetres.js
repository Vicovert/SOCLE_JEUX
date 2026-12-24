// Fenêtres, boutons et salons malmenés, sur la démo contre le faux serveur Firebase (vraies règles) : retour du téléphone, fenêtre ouverte
// pendant que l'accueil se met à jour, double appui, boutons qui ne sont pas redessinés sous le doigt, mise en veille, coupures, chat.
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
  const fb = await demarrer({ regles: REGLES }), FB = `http://127.0.0.1:${fb.port}/`, URL = BASE + "demo/index.html?test=1&fb=" + encodeURIComponent(FB);
  const etat = async () => (await fetch(FB + "__admin")).json(), ecrire = (chemin, v) => fetch(FB + "__ecrire?chemin=" + encodeURIComponent(chemin), { method: "POST", body: JSON.stringify(v) });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const erreurs = [], blocs = [], bloc = (nom, f) => blocs.push([nom, f]);
  const attendre = async (p, f, msg, ms = 9000, ...a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(f, ...a).catch(() => false)) return; await sleep(70); } throw new Error("délai dépassé : " + msg + "\n   page : " + (await p.evaluate(() => document.body.innerText)).slice(0, 250).replace(/\n+/g, " / ")); };
  const cliquer = (p, t, sel = "button") => p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].filter(x => x.offsetParent && x.textContent.trim() === t).pop(); if (!e) throw new Error("bouton introuvable : " + t); e.click(); }, t, sel);
  async function joueur(nom, { compte = false, largeur = 390 } = {}) {
    const c = await b.createBrowserContext(), p = await c.newPage(); p.on("pageerror", e => erreurs.push(`${nom} : ${e}`));
    await p.setViewport({ width: largeur, height: 844 }); await p.goto(URL, { waitUntil: "load" });
    await p.evaluate(async (nom, compte) => { await Socle.FB.jeton(); const e = await Socle.Pseudos.reserver(nom) || (compte ? await Socle.Compte.creer(nom.toLowerCase() + "@test.fr", "secret1") : null); if (e) throw new Error(e); }, nom, compte);
    if (compte) await attendre(p, () => Socle.Amis.code.length === 6, "compte prêt");
    await p.mouse.click(5, 5); return p;   // premier appui : le retour du téléphone est armé
  }
  async function salonDe(A, ...autres) {
    await A.evaluate(() => Socle.Salons.ecranCreer()); await cliquer(A, "Créer le salon"); await attendre(A, () => !!document.querySelector(".code-salon"), "salon créé");
    const code = await A.evaluate(() => Socle.Salons.lobby);
    for (const p of autres) { await p.evaluate(c => Socle.Salons.rejoindre(c, ""), code); await attendre(p, () => !!document.querySelector(".code-salon"), "salon rejoint"); }
    await attendre(A, n => Socle.Salons.nbJoueurs === n, "tout le monde est là", 9000, autres.length + 1); return code;
  }
  const retour = async p => { await p.evaluate(() => history.back()); await sleep(350); };
  const lancer = async (...ps) => { await ps[0].evaluate(() => document.querySelector(".btn-lancer").click()); for (const p of ps) await attendre(p, () => document.body.innerText.includes("Partie en cours"), "partie lancée"); };

  // ---- retour du téléphone : ferme ce qui est ouvert, et seulement ça
  bloc("retour du téléphone", async () => {
    const A = await joueur("ANA", { compte: true });
    await A.evaluate(() => { Socle.accueil(); Socle.panneauProfil("amis"); }); await sleep(200); await retour(A);
    assert.strictEqual(await A.evaluate(() => document.querySelectorAll(".tiroir-profil").length), 0, "panneau Profil vraiment fermé (pas seulement caché)");
    assert.ok(await A.evaluate(() => Socle.enAccueil), "toujours sur l'accueil");
    await salonDe(A);
    await A.evaluate(() => document.querySelector(".btn-inviter-amis").click()); await attendre(A, () => document.querySelector(".tiroir-inviter:not(.cache)"), "tiroir Inviter ouvert"); await retour(A);
    assert.deepStrictEqual(await A.evaluate(() => [!!Socle.Salons.lobby, !!document.querySelector(".tiroir-inviter:not(.cache)")]), [true, false], "tiroir Inviter fermé, sans quitter le salon");
    // panneau de côté d'un jeu (demandes de SMOUT, par exemple) : fermé par son propre bouton « Fermer », pour que le jeu fasse son ménage
    await A.evaluate(() => { window.menage = 0; const t = Socle.dom.h("div.tiroir", {}, Socle.dom.icone("fermer", () => { menage++; t.classList.add("cache"); }, false, "Fermer")); document.body.append(t); }); await retour(A);
    assert.deepStrictEqual(await A.evaluate(() => [!!Socle.Salons.lobby, menage, document.querySelectorAll(".tiroir:not(.cache)").length]), [true, 1, 0], "panneau d'un jeu fermé par son bouton, sans quitter le salon");
    await attendre(A, () => !!document.querySelector(".chat-bouton"), "bouton du chat"); await A.evaluate(() => Socle.Chat.basculer(true)); await sleep(200); await retour(A);
    assert.deepStrictEqual(await A.evaluate(() => [!!Socle.Salons.lobby, Socle.Chat.ouvert]), [true, false], "chat fermé, sans quitter le salon");
    await retour(A); await attendre(A, () => !Socle.Salons.lobby, "rien d'ouvert : le retour quitte le salon");
  });

  // ---- l'accueil se met à jour (avancement reçu du compte) pendant qu'une fenêtre est ouverte
  bloc("fenêtre ouverte sur l'accueil", async () => {
    const A = await joueur("BEA", { compte: true }), uid = await A.evaluate(() => Socle.FB.uid);
    await A.evaluate(() => { Socle.accueil(); document.querySelector(".page").id = "avant"; Socle.dom.informer("Fenêtre du joueur", "Test"); });
    await ecrire(`socle/comptes/${uid}/demo`, { maj: Date.now() + 1000, donnees: JSON.stringify({ demo_config: { theme: "NUIT", recu: 1 } }) });
    await A.evaluate(() => Socle.Compte.tirer()); await sleep(900);
    assert.strictEqual(await A.evaluate(() => Socle.config.lire().recu), 1, "avancement reçu"); assert.ok(await A.evaluate(() => !!document.querySelector(".dialogue")), "la fenêtre reste ouverte");
    await cliquer(A, "OK"); await attendre(A, () => Socle.enAccueil && !document.getElementById("avant"), "accueil mis à jour une fois la fenêtre fermée", 3000);
  });

  // ---- double appui
  bloc("double appui", async () => {
    const A = await joueur("CLEO"); const lent = p => p.evaluate(() => { const r = Socle.FB.req.bind(Socle.FB); Socle.FB.req = async (...a) => { await new Promise(x => setTimeout(x, 100)); return r(...a); }; });
    await lent(A); await A.evaluate(() => { Socle.Salons.ecranCreer(); const x = [...document.querySelectorAll("button")].find(e => e.textContent.trim() === "Créer le salon"); x.click(); setTimeout(() => x.click(), 60); });
    await attendre(A, () => !!Socle.Salons.lobby, "salon créé"); await sleep(1500);
    const uid = await A.evaluate(() => Socle.FB.uid), miens = async () => Object.values((await etat()).demo.lobbies).filter(l => l.settings.host_id === uid).length;
    assert.strictEqual(await miens(), 1, "« Créer le salon » appuyé deux fois : un seul salon");
    // compte : deux appuis (ou Entrée puis le bouton) = une seule connexion au serveur
    const B = await joueur("DORA"); await B.evaluate(() => { window.IDENTITE = []; const f = Socle.Compte.identite; Socle.Compte.identite = async function (op, c) { window.IDENTITE.push(op); await new Promise(r => setTimeout(r, 200)); return f.call(this, op, c); }; Socle.accueil(); Socle.ouvrirCompte(); });
    await B.type(".fenetre-compte input[type=email]", "dora@test.fr"); await B.type(".fenetre-compte input[type=password]", "secret1");
    await cliquer(B, "Créer le compte"); await sleep(60); await cliquer(B, "Créer le compte").catch(() => {}); await B.keyboard.press("Enter"); await attendre(B, () => Socle.Compte.email() && !document.querySelector(".voile:not(.cache)"), "compte créé"); await sleep(400);
    assert.deepStrictEqual(await B.evaluate(() => window.IDENTITE), ["signUp"]);
    // toutes les requêtes ont une durée limitée, celles du compte aussi
    assert.deepStrictEqual(await B.evaluate(async () => { const vus = []; const f = window.fetch; window.fetch = (u, o) => { vus.push(!!(o && o.signal)); return f(u, o); }; await Socle.Compte.reinitialiser("dora@test.fr"); await Socle.FB.get("profils/x"); window.fetch = f; return vus; }), [true, true]);
  });

  // ---- boutons gardés d'une relecture à l'autre : redessinés pendant un appui, ils perdraient le clic
  bloc("boutons gardés", async () => {
    const [A, B, C] = await Promise.all([joueur("ELSA", { compte: true, largeur: 1000 }), joueur("FANNY"), joueur("GABIN")]);
    const uid = await A.evaluate(() => Socle.FB.uid); await ecrire(`socle/amis_demandes/${uid}/AMI2`, { pseudo: "ZOE", t: Date.now() }); await ecrire("socle/profils/AMI2", { pseudo: "ZOE", vu: Date.now() });
    const code = await salonDe(A, B); await sleep(500);
    const suivre = (p, sel, ms) => p.evaluate(async (sel, ms) => { const vus = new Set(), t0 = Date.now(); while (Date.now() - t0 < ms) { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent); if (e) vus.add(e); await new Promise(r => setTimeout(r, 25)); } return vus.size; }, sel, ms);
    assert.deepStrictEqual(await Promise.all([suivre(B, ".action-place", 3500), suivre(A, ".donner-hote", 3500)]), [1, 1], "« Passer spectateur » et « Donner l'hôte »");
    assert.ok(await A.evaluate(() => document.querySelector(".joueur.plein .hote")), "l'hôte est indiqué");
    // un vrai changement est bien affiché
    await B.evaluate(() => Socle.Pseudos.reserver("FANFAN")); await attendre(A, () => document.querySelector(".salon-joueurs").innerText.includes("Fanfan"), "nouveau pseudo vu par l'hôte");
    // panneau Amis : relu toutes les 8 s
    await A.evaluate(() => { document.querySelector(".joueur"); Socle.panneauProfil("amis"); }); await attendre(A, () => [...document.querySelectorAll(".tiroir-profil button")].some(x => x.textContent.trim() === "Accepter"), "demande d'ami");
    assert.strictEqual(await suivre(A, ".tiroir-profil .ti-ami .btn", 9000), 1, "« Accepter » du panneau Amis"); await A.evaluate(() => document.querySelector(".tiroir-profil .ti-x button").click());
    // demandes pour regarder la partie
    await lancer(A, B); C.evaluate(c => Socle.Salons.rejoindre(c, ""), code).catch(() => {}); await attendre(A, () => !!document.querySelector(".demandes-salon .demande"), "demande vue par l'hôte");
    assert.strictEqual(await suivre(A, ".demandes-salon .btn", 4500), 1, "carte « veut regarder la partie »");
    // coupure chez celui qui attend : ce n'est pas un refus ; puis l'hôte accepte
    await C.evaluate(() => { const g = Socle.FB.req; window.REQ = g; Socle.FB.req = function (m, c, d) { return m === "GET" && /\/demandes\//.test(c) ? Promise.resolve({ ok: false, statut: 0 }) : g.call(Socle.FB, m, c, d); }; }); await sleep(3300);
    assert.ok(await C.evaluate(() => !!document.querySelector(".attente") && !document.body.innerText.includes("refusé")), "coupure : il attend toujours");
    await C.evaluate(() => { Socle.FB.req = window.REQ; }); await cliquer(A, "Accepter", ".demandes-salon .btn"); await attendre(C, () => document.body.innerText.includes("tu regardes"), "spectateur une fois accepté");
  });

  // ---- appareil en veille pendant que l'hôte ramène au salon puis relance : il rejoint la nouvelle partie ; écran de fin sans classement
  bloc("mise en veille sur l'écran de fin", async () => {
    const [A, B] = await Promise.all([joueur("HUGO"), joueur("INES")]); await salonDe(A, B); await lancer(A, B);
    await B.evaluate(() => Socle.Salons.resultats({ classement: [{ uid: "x", nom: "HUGO", points: 2 }, { uid: Socle.FB.uid, nom: "INES", points: 1 }] }));
    await sleep(1500); assert.ok(await B.evaluate(() => !!document.querySelector(".podium")), "résultats affichés tant que rien ne change");
    await B.evaluate(() => { const l = Socle.Salons.lireSalon; window.VEILLE = true; Socle.Salons.lireSalon = async function () { while (window.VEILLE) await new Promise(r => setTimeout(r, 60)); return l.call(this); }; }); await sleep(1200);
    await A.evaluate(() => Socle.Salons.ramenerAuSalon()); await attendre(A, () => document.querySelector(".btn-lancer") && !document.querySelector(".btn-lancer").disabled, "retour au salon"); await lancer(A);
    await B.evaluate(() => { window.VEILLE = false; }); await attendre(B, () => document.body.innerText.includes("Partie en cours"), "nouvelle partie rejointe");
    assert.strictEqual(await B.evaluate(() => { try { Socle.Salons.resultats({ cooperatif: true, titre: "Gagné ensemble" }); return document.querySelector(".centre > .titre").textContent + (document.querySelector(".podium") ? " + podium" : ""); } catch (e) { return "PLANTAGE " + e.message; } }), "Gagné ensemble");
  });

  // ---- chat : on peut relire le haut du fil ; l'avertissement s'efface ; une lecture ratée ne vide rien
  bloc("chat", async () => {
    const A = await joueur("JADE"), code = await salonDe(A), mess = (id, texte, t) => ecrire(`demo/lobbies/${code}/chat/${id}`, { uid: "x", pseudo: "BOB", texte, t });
    for (let i = 0; i < 30; i++) await mess(`m${String(i).padStart(3, "0")}`, "message " + i, Date.now() - 60000 + i * 100);
    await attendre(A, () => Socle.Chat.messages.length >= 30, "messages lus"); await A.evaluate(() => Socle.Chat.basculer(true)); await sleep(300);
    const pos = () => A.evaluate(() => { const l = document.querySelector(".chat-liste"); return { haut: Math.round(l.scrollTop), bas: l.scrollHeight - l.scrollTop - l.clientHeight < 5 }; });
    assert.ok((await pos()).bas, "ouvert sur les derniers messages");
    await A.evaluate(() => { document.querySelector(".chat-liste").scrollTop = 40; }); await mess("n1", "nouveau", Date.now()); await attendre(A, () => Socle.Chat.messages.some(m => m.id === "n1"), "nouveau message"); await sleep(150);
    assert.strictEqual((await pos()).haut, 40, "un message arrivé pendant qu'on relit ne ramène pas en bas");
    await A.type(".chat-champ", "moi"); await A.keyboard.press("Enter"); await sleep(200); assert.ok((await pos()).bas, "mon message : on descend");
    await mess("n2", "encore", Date.now()); await attendre(A, () => Socle.Chat.messages.some(m => m.id === "n2"), "message"); await sleep(150); assert.ok((await pos()).bas, "en bas du fil : il suit les nouveaux");
    await A.evaluate(() => { Socle.Chat.dernierEnvoi = Date.now(); }); await A.type(".chat-champ", "vite"); await A.keyboard.press("Enter"); const err = () => A.$eval(".chat-err", e => e.textContent);
    assert.ok((await err()).includes("Doucement")); await sleep(2300); assert.strictEqual(await err(), "", "l'avertissement s'efface dès qu'on peut écrire");
    await A.evaluate(() => { const g = Socle.FB.req; Socle.Salons.ouvrirFlux = async () => {}; Socle.Salons.fermerFlux(); Socle.FB.req = function (m, c, d) { return m === "GET" && /\/chat$/.test(c) ? Promise.resolve({ ok: false, statut: 0 }) : g.call(Socle.FB, m, c, d); }; }); await sleep(4500);
    assert.ok(await A.evaluate(() => document.querySelectorAll(".chat-msg").length) >= 30, "coupure : le fil reste affiché");
  });

  // ---- coupure de plus de 10 s dans un salon, puis réveil du téléphone avec un réseau qui tarde : on n'est pas mis dehors
  const RESEAU = "Connexion au serveur impossible", couper = (p, motif = ".") => p.evaluate(motif => { const g = window.REQ || Socle.FB.req, r = new RegExp(motif); window.REQ = g; Socle.FB.req = function (m, c, d) { return r.test(m + " " + c) ? Promise.resolve({ ok: false, statut: 0 }) : g.call(Socle.FB, m, c, d); }; }, motif), retablir = p => p.evaluate(() => { Socle.FB.req = window.REQ; });
  bloc("coupure dans un salon", async () => {
    const [A, B] = await Promise.all([joueur("KIM"), joueur("LUC")]), code = await salonDe(A, B); await lancer(A, B);
    await couper(B); await B.evaluate(() => { Socle.Salons.ouvrirFlux = async () => {}; Socle.Salons.fermerFlux(); }); await sleep(12500);
    assert.deepStrictEqual(await B.evaluate(() => [Socle.Salons.lobby, document.body.innerText.includes("n'existe plus")]), [code, false], "coupure de 12 s : toujours dans la partie");
    await retablir(B); await sleep(1500); assert.ok(await B.evaluate(() => document.body.innerText.includes("Partie en cours")), "réseau revenu : la partie continue");
    // salon vraiment fermé : là, il sort
    await B.evaluate(() => { Socle.Salons.vuOk = Date.now() - 11000; }); await A.evaluate(async c => { await Socle.Salons.quitter(); await Socle.FB.ok("DELETE", `/demo/lobbies/${c}/players/${"x"}`); }, code);
    await ecrire(`demo/lobbies/${code}`, null); await attendre(B, () => document.body.innerText.includes("Ce salon n'existe plus."), "salon fermé : sorti", 16000);
  });

  // ---- partie finie (tout le monde est parti) pendant qu'on attend l'accord de l'hôte : on n'attend pas pour rien
  bloc("attendre l'hôte d'une partie finie", async () => {
    const [A, B, C] = await Promise.all([joueur("OLGA"), joueur("PAUL"), joueur("ROSE")]), code = await salonDe(A, B); await lancer(A, B); await sleep(300);
    C.evaluate(c => Socle.Salons.rejoindre(c, ""), code).catch(() => {}); await attendre(C, () => !!document.querySelector(".attente"), "C attend l'hôte");
    await B.evaluate(() => Socle.Salons.quitter()); await A.evaluate(() => Socle.Salons.quitter()); assert.ok(!(await etat()).demo.lobbies || !(await etat()).demo.lobbies[code], "salon supprimé");
    await attendre(C, () => !document.querySelector(".attente") && document.body.innerText.includes("la partie est terminée"), "C prévenu", 6000);
    await sleep(300); assert.ok(!((await etat()).demo.demandes || {})[code], "sa demande est effacée");
  });

  // ---- ce que le jeu trouve en ouvrant la partie, et ce qui part au compte pendant un salon
  bloc("ouverture de la partie", async () => {
    const A = await joueur("NINA", { compte: true }), B = await joueur("OTTO"), code = await salonDe(A, B);
    // « Reprendre » est mémorisé une fois, pas toutes les 5 s (chaque changement renverrait tout l'avancement au compte)
    const t = p => p.evaluate(() => Socle.config.lire().partie_en_cours.t), t0 = await t(A); await sleep(6500); assert.strictEqual(await t(A), t0, "rien de neuf : pas réécrit"); assert.strictEqual(await A.evaluate(() => Socle.config.lire().partie_en_cours.code), code);
    await A.evaluate(() => { Socle.Salons.score = 3; Socle.Salons.memoriser(); }); assert.strictEqual(await A.evaluate(() => Socle.config.lire().partie_en_cours.score), 3, "nouveau score : mémorisé"); await A.evaluate(() => { Socle.Salons.score = 0; });
    for (const p of [A, B]) await p.evaluate(() => { const f = Socle.jeu.multi.partie; Socle.jeu.multi.partie = () => { window.VUS = Object.values(Socle.Salons.joueurs).map(j => j.name).sort(); return f(); }; });
    await A.evaluate(() => { const f = Socle.jeu.multi.lancer; Socle.jeu.multi.lancer = (v, joueurs, fiches) => { window.FICHES = joueurs.map(u => fiches[u].name); return f(v, joueurs, fiches); }; });
    await lancer(A, B); assert.deepStrictEqual(await A.evaluate(() => window.FICHES), ["NINA", "OTTO"], "lancer reçoit les fiches des joueurs");
    for (const p of [A, B]) assert.deepStrictEqual(await p.evaluate(() => window.VUS), ["NINA", "OTTO"], "joueurs connus dès l'ouverture de la partie");
    const r = await A.evaluate(async () => { const x = await Socle.Salons.envoyer("PATCH", "", { maj: { ".sv": "timestamp" } }); return [x.ok, x.statut, typeof x.data.maj]; }); assert.deepStrictEqual(r, [true, 200, "number"], "réponse entière : heure du serveur");
    assert.strictEqual(await A.evaluate(() => Socle.Salons.ecrire("PATCH", "", { maj: { ".sv": "timestamp" } })), true, "ecrire : vrai ou faux");
  });

  // ---- pas de réseau en entrant dans un salon : le message le dit, et ni « Reprendre » ni l'invitation ne sont perdus
  bloc("pas de réseau pour entrer dans un salon", async () => {
    const [A, B] = await Promise.all([joueur("MIA"), joueur("NOE", { compte: true })]), code = await salonDe(A), uid = await B.evaluate(() => Socle.FB.uid);
    const texte = () => B.evaluate(() => document.body.innerText), ok = async () => { await cliquer(B, "OK"); await sleep(50); };
    await B.evaluate(c => Socle.config.maj({ partie_en_cours: { code: c, mdp: "", t: Date.now() / 1000, score: 0 } }), code); await B.evaluate(() => Socle.Salons.accueil());
    await couper(B, "/demo/"); await cliquer(B, "Reprendre"); await sleep(500); assert.ok((await texte()).includes(RESEAU), "Reprendre sans réseau : " + (await texte()).slice(0, 200)); await ok();
    assert.ok(await B.evaluate(() => !!Socle.config.lire().partie_en_cours && !!document.querySelector(".reprise")), "« Reprendre » reste proposé");
    await B.evaluate(() => Socle.Salons.ecranRejoindre()); await sleep(600); assert.ok(!(await texte()).includes("Aucun salon public"), "liste : pas « aucun salon » quand on n'en sait rien"); assert.ok(/pas de connexion/i.test(await texte()));
    await B.type(".rejoindre input", code); await cliquer(B, "Rejoindre"); await sleep(500); assert.ok((await texte()).includes(RESEAU), "code tapé sans réseau"); await ok();
    await ecrire(`demo/invitations/${uid}/${code}`, { de: "x", pseudo: "MIA", t: Date.now() });
    B.evaluate(c => Socle.Salons.entrerParCode(c, true), code).catch(() => {}); await sleep(500); assert.ok((await texte()).includes(RESEAU), "invitation sans réseau"); await ok();
    await retablir(B); assert.ok(((await etat()).demo.invitations[uid] || {})[code], "l'invitation reste");
    // écriture ratée seulement (lecture passée juste avant la coupure)
    await couper(B, "PUT /demo/lobbies"); await B.evaluate(() => Socle.Salons.accueil()); await cliquer(B, "Reprendre"); await sleep(500); assert.ok((await texte()).includes(RESEAU)); await ok(); assert.ok(await B.evaluate(() => !!Socle.config.lire().partie_en_cours));
    await retablir(B); await cliquer(B, "Reprendre"); await attendre(B, () => !!document.querySelector(".code-salon"), "repris une fois le réseau revenu");
    // 2e salon de la session : « Reprendre » est mémorisé tout de suite
    await B.evaluate(() => Socle.Salons.quitter()); await A.evaluate(() => Socle.Salons.quitter()); const code2 = await salonDe(A); await sleep(300);
    assert.strictEqual(await A.evaluate(() => (Socle.config.lire().partie_en_cours || {}).code), code2, "nouveau salon mémorisé aussitôt");
    // salon disparu : là, « Reprendre » s'efface
    await B.evaluate(() => { Socle.config.maj({ partie_en_cours: { code: "9999", mdp: "", t: Date.now() / 1000, score: 0 } }); Socle.Salons.accueil(); }); await cliquer(B, "Reprendre"); await attendre(B, () => document.body.innerText.includes("Cette partie est terminée"), "salon disparu"); assert.ok(await B.evaluate(() => !Socle.config.lire().partie_en_cours));
  });

  const rates = (await Promise.all(blocs.map(([nom, f]) => f().then(() => null, e => `${nom}\n   ${e.message}`)))).filter(Boolean);
  if (erreurs.length) rates.push("erreurs JavaScript : " + erreurs.join(" | "));
  await b.close(); fb.fermer();
  if (rates.length) { console.error("fenêtres et salons : ÉCHEC\n" + rates.join("\n")); process.exit(1); }
  console.log("fenêtres et salons : OK"); process.exit(0);
})().catch(e => { console.error("fenêtres et salons : ÉCHEC", e.message); process.exit(1); });
