/* Socle — salons multijoueur (repris de SMOUT : objet M, multiAccueil, rejoindreSalon, creerSalon, salon), communs aux jeux.
   Données du jeu, sous /<jeu>/ (modèle de règles : regles/modele_jeu.json) :
   index/<code> (liste des salons), secrets/<code> (empreinte du mot de passe), demandes/<code>/<uid> (entrer en cours de partie),
   lobbies/<code> : status (waiting | playing), maj, settings (host_id, version, visible + réglages du jeu), players/<uid>
   (name, score, last_seen, arrivee), spectateurs/<uid>, donnees/<uid> (écrit par son joueur), partie (règles fournies par le jeu).
   Le jeu fournit Socle.demarrer({ multi: { reglages, panneau(ctx), lancer?(valeurs, joueurs, fiches), partie() } }) :
   - reglages : valeurs par défaut des réglages du salon ;
   - panneau({ valeurs, changer(valeurs) }) : élément des réglages du salon, avec .maj(valeurs, estHote) (appelé à chaque relecture) ;
   - lancer(valeurs, joueurs, fiches) : ce qui s'ajoute aux réglages au lancement (graine du tirage, ordre des tours…) ; joueurs : uid des
     joueurs actifs par ordre d'arrivée ; fiches : { uid: { name… } } (ex. garder le nom d'un joueur qui partira) ;
   - salon: { actions(ctx) } : éléments ajoutés dans l'écran du salon, au-dessus de « Lancer » (ex. un bouton propre au jeu) ; ctx = { code,
     estHote, spectateur, joueurs } ; un élément peut avoir .maj(ctx), appelé à chaque relecture du salon ;
   - reprise() : données du jeu en plus mémorisées avec « Reprendre » (ex. graine d'un tirage) ; rendues dans Socle.Salons.repriseExtra ;
   - apresInvitation(ami, code) : appelée après l'écriture d'une invitation (ex. notification sur le téléphone) ;
   Invitations : <jeu>/invitations/<ami>/<code> = { de, pseudo, t } ; panneau « Inviter des amis » dans le salon, bandeau « t'invite » et
   « Rejoindre » sur la ligne d'un ami qui est dans un salon (options du panneau Amis par défaut ; jeu.amis les remplace une à une).
   - partie() : écran de la partie (status = playing) ; il lit le salon avec Socle.Salons.lireSalon() et revient au salon
     avec Socle.Salons.salon() quand status redevient « waiting » (l'hôte : Socle.Salons.ramenerAuSalon()). */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
const { h, ecran, bouton, icone, svg, informer, confirmer, superposition, boutonRetour, interrupteur, segments, ligneReglage, remplacer } = Socle.dom;
const FB = Socle.FB, SV = { ".sv": "timestamp" };
const MAX = 8, DELAI_ABANDON_MS = 1800000, DELAI_REPRISE = 7200;
const PAS_DE_RESEAU = "Connexion au serveur impossible. Vérifie ta connexion internet.";
const J = p => `/${Socle.jeu.id}/${p}`;
// couleur principale du thème du joueur, publiée avec lui (players/<uid>/theme/c) : anneau autour de son nom dans le salon (comme SMOUT)
const themeJoueur = () => ({ c: Socle.P.accent });
const couleurOk = c => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);
const cap = n => Socle.capitaliser(n);
const multi = () => Socle.jeu.multi || {};
const version = () => String(Socle.jeu.version);
// réglages de départ d'un salon : multi.reglages (fonction : valeurs du moment, ex. les paramètres du solo ; objet : valeurs par
// défaut, remplacées par celles du dernier salon de cet appareil)
const defauts = () => typeof multi().reglages === "function" ? Object.assign({}, multi().reglages()) : Object.assign({}, multi().reglages || {}, Socle.config.lire().salon_reglages || {});
const salonDe = nom => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(nom) ? "Salon d'" : "Salon de ") + nom;
async function sha256hex(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
const preuveSalon = async (code, mdp) => mdp ? (await sha256hex(`${code}:${mdp}`)).slice(0, 32) : null;
// joueur qui reprend le rôle d'hôte : le premier arrivé (heure « arrivee »), hors « exclu »
function successeur(joueurs, exclu = null, actifs = null) {
  const c = (actifs || Object.keys(joueurs)).filter(p => p !== exclu && p in joueurs);
  if (!c.length) return null;
  const cle = p => ((joueurs[p] || {}).arrivee || 9e15);
  return c.sort((a, b) => cle(a) - cle(b) || (a < b ? -1 : a > b ? 1 : 0))[0];
}
// applique un événement du flux Firebase (« put » sur un chemin) à la copie locale ; renvoie la nouvelle racine
function appliquerFlux(racine, chemin, val) {
  const k = String(chemin).split("/").filter(Boolean);
  if (!k.length) return val === undefined ? null : val;
  if (!racine || typeof racine !== "object") racine = {};
  let n = racine;
  for (const x of k.slice(0, -1)) { if (!n[x] || typeof n[x] !== "object") n[x] = {}; n = n[x]; }
  if (val === null || val === undefined) delete n[k[k.length - 1]]; else n[k[k.length - 1]] = val;
  return racine;
}

/* ---- état commun du salon */
const M = Socle.Salons = {
  lobby: "", repriseExtra: null, estHote: false, spectateur: false, score: 0, reglages: {}, joueurs: {}, mdp: "", visible: true,   // joueurs : ceux du salon à l'ouverture de la partie
  nbJoueurs: 1, statut: "waiting", gen: 0, battement: null, vuOk: 0, dernierRetour: 0, reprise: false,
  MAX, successeur, salonDe, preuveSalon, chemin: J,
  /* un seul appareil (ou onglet) par compte dans un salon : chaque page a son identifiant, écrit sur le joueur (players/<uid>/appareil) à
     chaque entrée. Une page qui lit un autre identifiant que le sien, après avoir vu le sien confirmé, quitte le salon sans libérer la
     place (l'autre appareil la garde). La confirmation évite qu'une page qui arrive s'expulse en lisant l'ancienne valeur. */
  appareil: "a" + Math.random().toString(36).slice(2, 12).padEnd(10, "0"), appareilVu: false,
  // lecture du salon ; si on n'y figure plus pendant 10 s (salon fermé, exclu après une longue veille) : retour au menu multijoueur.
  // Pas de réponse du serveur (coupure) : null, et on n'en conclut rien, même si elle dure : la partie continue quand le réseau revient.
  async lireSalon() {
    if (!this.lobby) return null;
    const lobby = this.lobby, lu = await this.lireDonnees(lobby), d = lu.data;
    if (lobby !== this.lobby || !lu.ok) return null;
    if (d && d.players && d.players[FB.uid]) {
      const a = d.players[FB.uid].appareil;
      if (a === this.appareil) this.appareilVu = true;
      else if (a && this.appareilVu && !this.spectateur) return this.remplace();
      this.vuOk = Date.now(); return d;
    }
    if (this.spectateur) {
      if (d && d.spectateurs && d.spectateurs[FB.uid]) { this.vuOk = Date.now(); return d; }
      if (this.vuOk && Date.now() - this.vuOk > 10000) return this.perdu();
      return d;
    }
    // retiré du salon (longue mise en veille) : on s'y réinscrit tout seul
    if (Date.now() - this.dernierRetour > 3000) {
      this.dernierRetour = Date.now();
      const moi = { name: Socle.pseudo(), score: this.score, last_seen: SV, arrivee: SV, theme: themeJoueur(), appareil: M.appareil }, preuve = await preuveSalon(lobby, this.mdp);
      if (preuve) moi.preuve = preuve;
      const e = await FB.req("PUT", J(`lobbies/${lobby}/players/${FB.uid}`), moi);
      if (!e.ok && !FB.refuse(e)) return null;   // coupure
      if (e.ok) {
        if (lobby === this.lobby) this.vuOk = Date.now();
        const d2 = await FB.get(J(`lobbies/${lobby}`));
        if (lobby === this.lobby && d2 && d2.players && d2.players[FB.uid]) return d2;
      }
    }
    if (this.vuOk && Date.now() - this.vuOk > 10000) return this.perdu();
    return d;
  },
  // le compte a repris sa place depuis un autre appareil ou onglet : on sort sans toucher au salon (sa place reste à l'autre page)
  remplace() {
    this.lobby = ""; this.gen++; this.estHote = false; this.spectateur = false; this.vuOk = 0; this.appareilVu = false; this.repriseExtra = null; this.fermerFlux();
    ecran(); setTimeout(() => { M.accueil(); informer("Tu as rejoint ce salon depuis un autre appareil ou un autre onglet.", "Salon"); }, 0);
    return null;
  },
  perdu() {
    this.lobby = ""; this.gen++; this.estHote = false; this.spectateur = false; this.vuOk = 0; this.fermerFlux();
    ecran(); setTimeout(() => { M.accueil(); informer("Ce salon n'existe plus.", "Salon fermé"); }, 0);
    return null;
  },
  /* flux temps réel du salon (EventSource) : chaque changement arrive aussitôt. Relecture classique en secours : flux pas encore
     prêt, coupé, muet, ou juste après une de nos écritures que le flux n'a pas encore montrée.
     lireDonnees : { ok, data } ; ok faux : pas de réponse ; data null : on n'est pas dans ce salon, ou il n'existe plus (lecture refusée). */
  flux: null, ecrit: 0, reveils: new Set(), fluxEchec: 0,
  async lireDonnees(lobby) {
    const f = this.flux;
    if (f && f.code !== lobby) this.fermerFlux();
    else if (f && f.pret && Date.now() - f.vu < 70000 && (f.vu > this.ecrit || Date.now() - this.ecrit > 1500)) return { ok: true, data: structuredClone(f.data) };
    this.ouvrirFlux(lobby);
    const r = await FB.req("GET", J(`lobbies/${lobby}`)); return { ok: r.ok || FB.refuse(r), data: r.ok ? r.data : null };
  },
  async ouvrirFlux(code) {
    if (!window.EventSource || this.flux || Date.now() - this.fluxEchec < 3000) return;
    const f = this.flux = { code, pret: false, vu: 0, data: null, es: null };
    const t = await FB.jeton(); if (!t || this.flux !== f || this.lobby !== code) { if (this.flux === f) this.flux = null; return; }
    const es = f.es = new EventSource(FB.url(J(`lobbies/${code}`), t));
    const recevoir = (ev, patch) => {
      if (this.flux !== f) return;
      if (this.lobby !== f.code) return this.fermerFlux();
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || typeof m.path !== "string") return;
      if (patch) for (const k in m.data || {}) f.data = appliquerFlux(f.data, m.path + "/" + k, m.data[k]);
      else f.data = appliquerFlux(f.data, m.path, m.data);
      f.pret = true; f.vu = Date.now(); this.reveiller();
    };
    es.addEventListener("put", ev => recevoir(ev, false)); es.addEventListener("patch", ev => recevoir(ev, true));
    es.addEventListener("keep-alive", () => { if (this.flux === f) f.vu = Date.now(); });
    const couper = () => { if (this.flux === f) { this.fluxEchec = Date.now(); this.fermerFlux(); } };
    es.addEventListener("cancel", couper); es.addEventListener("auth_revoked", couper); es.onerror = couper;
  },
  fermerFlux() { if (this.flux) { try { this.flux.es && this.flux.es.close(); } catch (e) {} this.flux = null; } this.reveiller(); },
  // attente entre deux lectures : écourtée dès que le flux apporte un changement (au plus tôt après `mini` ms)
  attendre(ms, mini = 150) {
    const debut = Date.now();
    return new Promise(r => {
      const fin = () => { const reste = mini - (Date.now() - debut); if (reste > 0) { setTimeout(fin, reste); return; } clearTimeout(t); this.reveils.delete(fin); r(); };
      const t = setTimeout(() => { this.reveils.delete(fin); r(); }, ms);
      if (this.flux && this.flux.pret) this.reveils.add(fin);
    });
  },
  reveiller() { if (this.reveilProg) return; this.reveilProg = setTimeout(() => { this.reveilProg = null; const r = [...this.reveils]; this.reveils.clear(); r.forEach(f => f()); }, 20); },
  // écriture dans le salon (chemin relatif à lobbies/<code>) : la relecture suivante ne se fie pas au flux tant qu'il ne l'a pas montrée
  async ecrire(methode, chemin, val) { return (await this.envoyer(methode, chemin, val)).ok; },
  // la même écriture, avec la réponse entière { ok, statut, data } : statut 0 = pas de réseau, data = ce qui est enregistré (heures du serveur comprises)
  async envoyer(methode, chemin, val) {
    // un spectateur n'écrit rien dans la partie ni dans les données des joueurs (en plus des règles et du garde de FB.req)
    const interdit = this.spectateur && (/^(partie|donnees)(\/|$)/.test(chemin || "") || (!chemin && val && typeof val === "object" && ("partie" in val || "donnees" in val)));
    if (!this.lobby || interdit) return { ok: false, statut: 0 };
    this.ecrit = Date.now(); return FB.req(methode, J(`lobbies/${this.lobby}${chemin ? "/" + chemin : ""}`), val);
  },
  // signe de vie toutes les 5 s (et heure du serveur) ; l'hôte tient la liste des salons à jour
  demarrerBattement() { if (!this.battement) this.battement = setInterval(() => this.battre(), 5000); this.battre(); },
  async battre() {
    if (!this.lobby) return;
    if (this.spectateur) { FB.req("PATCH", J(`lobbies/${this.lobby}/spectateurs/${FB.uid}`), { last_seen: SV, name: Socle.pseudo() }); return; }
    const uid = FB.uid; this.memoriser();
    const r = await FB.req("PATCH", J(`lobbies/${this.lobby}`), { maj: SV, [`players/${uid}/last_seen`]: SV, [`players/${uid}/name`]: Socle.pseudo(), [`players/${uid}/score`]: this.score });
    if (r.ok && r.data && typeof r.data.maj === "number") FB.offset = (r.data.maj - (r.avant + r.rtt / 2)) / 1000;
    if (this.estHote) this.majIndex();
  },
  majIndex() {
    if (!this.lobby) return;
    FB.req("PATCH", J(`index/${this.lobby}`), { owner: FB.uid, hote: Socle.pseudo().slice(0, 20), nb: this.nbJoueurs, prive: !!this.mdp, visible: !!this.visible, status: this.statut, version: version(), maj: SV });
  },
  async supprimerSalon(code) {
    if (await FB.ok("DELETE", J(`lobbies/${code}`))) { await FB.ok("DELETE", J(`secrets/${code}`)); await FB.ok("DELETE", J(`index/${code}`)); return true; }
    return false;
  },
  // garde le salon en mémoire : si la page se ferme ou plante, « Reprendre » permet d'y revenir
  // multi.reprise() : données du jeu en plus (ex. graine d'un tirage), rendues dans M.repriseExtra quand le joueur « Reprend »
  memoriser() {
    if (!this.lobby || this.spectateur) return;
    const pe = { code: this.lobby, mdp: this.mdp, t: Date.now() / 1000, score: this.score };
    if (multi().reprise) { try { const x = multi().reprise(); if (x !== undefined) pe.extra = x; } catch (e) {} }
    // rien de neuf depuis moins d'une minute : pas réécrit (appelé toutes les 5 s ; chaque changement renvoie l'avancement entier au compte)
    const a = Socle.config.lire().partie_en_cours; if (a && Math.abs(pe.t - a.t) < 60 && Socle.Synchro.empreinte({ ...a, t: 0 }) === Socle.Synchro.empreinte({ ...pe, t: 0 })) return;
    Socle.config.maj({ partie_en_cours: pe });
  },
  oublier() { Socle.config.maj({ partie_en_cours: null }); },
  // hôte inactif ou parti : le premier arrivé des joueurs actifs reprend le rôle ; renvoie l'hôte retenu
  verifierHote(d) {
    const s = d.settings || {}, p = d.players || {};
    const serveur = Math.max(0, ...Object.values(p).map(x => x.last_seen || 0));
    let actifs = Object.keys(p).filter(pid => !serveur || serveur - (p[pid].last_seen || 0) <= 25000); if (!actifs.length) actifs = Object.keys(p);
    let hid = s.host_id;
    if (!actifs.includes(hid)) { hid = successeur(p, null, actifs); if (hid === FB.uid) this.ecrire("PATCH", "settings", { host_id: hid }); }
    this.estHote = s.host_id === FB.uid || hid === FB.uid; this.nbJoueurs = Object.keys(p).length; this.statut = d.status || "waiting";
    return { hid, serveur, actifs };
  },
  // hôte : tout le monde retourne au salon (partie effacée, scores remis à zéro)
  async ramenerAuSalon() {
    const d = await this.lireSalon(); if (!d || !this.estHote) return;
    this.score = 0; this.statut = "waiting";
    const maj = { status: "waiting", maj: SV, partie: null, donnees: null };
    for (const pid of Object.keys(d.players || {})) maj[`players/${pid}/score`] = 0;
    await this.ecrire("PATCH", "", maj); this.majIndex();
  },
  // mise en pause : on garde sa place (« Reprendre » y ramène) ; un hôte en pause est relayé comme un hôte inactif
  pause() { if (!this.lobby) return; this.memoriser(); this.lobby = ""; this.gen++; this.fermerFlux(); },
  async quitter(keepalive = false) {
    if (!this.lobby) return; const code = this.lobby; this.lobby = ""; this.repriseExtra = null; this.gen++; this.fermerFlux(); if (!keepalive) { this.oublier(); this.signalerSalon(); }
    if (this.spectateur) { this.spectateur = false; await FB.req("DELETE", J(`lobbies/${code}/spectateurs/${FB.uid}`)); return; }
    const d = await FB.get(J(`lobbies/${code}`));
    if (!d) return;
    const joueurs = d.players || {};
    if ((d.settings || {}).host_id === FB.uid && Object.keys(joueurs).length > 1) {
      const nouvel = successeur(joueurs, FB.uid);
      await FB.ok("PATCH", J(`lobbies/${code}/settings`), { host_id: nouvel }); await FB.ok("PATCH", J(`index/${code}`), { owner: nouvel, hote: String((joueurs[nouvel] || {}).name || "").slice(0, 20) });
    }
    if (joueurs[FB.uid]) { await FB.req("DELETE", J(`lobbies/${code}/players/${FB.uid}`)); delete joueurs[FB.uid]; }
    if (!Object.keys(joueurs).length) await this.supprimerSalon(code);
    this.estHote = false;
  },
};
window.addEventListener("pagehide", () => {
  if (M.lobby && FB.jetonId) fetch(FB.url(J(`lobbies/${M.lobby}/${M.spectateur ? "spectateurs" : "players"}/${FB.uid}`), FB.jetonId), { method: "DELETE", keepalive: true }).catch(() => {});
});

/* ---- entrer dans un salon
   rejoindre, entrerSpectateur, demanderARegarder : true, false (refusé : salon disparu ou mauvais mot de passe) ou null (pas de réponse du
   serveur : le message est déjà affiché, et l'appelant ne doit rien oublier : « Reprendre », l'invitation). */
const sansReseau = () => { informer(PAS_DE_RESEAU, "Pas de connexion"); return null; };
async function avecPseudo(suite) {
  if (!Socle.pseudoAnonyme()) return suite();
  Socle.exigerPseudo(true, suite);
}
async function rejoindre(c, motDePasse, silencieux = false, score = null) {
  const joueur = { name: Socle.pseudo(), score: score || 0, last_seen: SV, arrivee: SV, theme: themeJoueur(), appareil: M.appareil }, preuve = await preuveSalon(c, motDePasse);
  if (preuve) joueur.preuve = preuve;
  if (score === null) M.repriseExtra = null;
  if (score === null) {  // pas pour « Reprendre » (on y a gardé sa place) : partie en cours → demande à l'hôte ; salon plein → spectateur
    const r = await FB.req("GET", J(`index/${c}`)); if (!r.ok) return sansReseau();
    const idx = r.data || {};
    if (idx.status === "playing") return demanderARegarder(c, motDePasse, preuve, silencieux);
    if ((idx.nb || 0) >= MAX) return entrerSpectateur(c, motDePasse, preuve, silencieux);
  }
  const e = await FB.req("PUT", J(`lobbies/${c}/players/${FB.uid}`), joueur);
  if (!e.ok) { if (!FB.refuse(e)) return sansReseau(); if (!silencieux) informer("Ce salon est introuvable.", "Salon introuvable"); return false; }
  const d = await FB.get(J(`lobbies/${c}`)) || {};
  if (Object.keys(d.players || {}).length > MAX) { await FB.ok("DELETE", J(`lobbies/${c}/players/${FB.uid}`)); return entrerSpectateur(c, motDePasse, preuve, silencieux); }
  Object.assign(M, { appareilVu: false, spectateur: false, estHote: false, lobby: c, score: score || 0, reprise: score !== null, vuOk: Date.now(), mdp: motDePasse, visible: (d.settings || {}).visible !== false });
  M.signalerSalon(); M.demarrerBattement(); salon();
  return true;
}
// salon plein (avant la partie) → on entre comme spectateur ; « Prendre la place » dès qu'une place se libère
async function entrerSpectateur(c, motDePasse, preuve, silencieux = false) {
  const fiche = { name: Socle.pseudo(), last_seen: SV, arrivee: SV }; if (preuve) fiche.preuve = preuve;
  const e = await FB.req("PUT", J(`lobbies/${c}/spectateurs/${FB.uid}`), fiche);
  if (!e.ok) { if (!FB.refuse(e)) return sansReseau(); if (!silencieux) informer("Impossible d'entrer dans ce salon.", "Salon introuvable"); return false; }
  Object.assign(M, { spectateur: true, estHote: false, lobby: c, score: 0, reprise: false, vuOk: Date.now(), mdp: motDePasse });
  M.demarrerBattement(); salon();
  return true;
}
// partie en cours → demande à l'hôte de la regarder ; fenêtre d'attente jusqu'à sa réponse
async function demanderARegarder(c, motDePasse, preuve, silencieux = false) {
  const chemin = J(`demandes/${c}/${FB.uid}`), dem = { name: Socle.pseudo(), t: SV }; if (preuve) dem.preuve = preuve;
  const e = await FB.req("PUT", chemin, dem);
  if (!e.ok) { if (!FB.refuse(e)) return sansReseau(); if (!silencieux) informer("Ce salon est introuvable.", "Salon introuvable"); return false; }  // mauvais mot de passe ou salon disparu
  const idx = await FB.get(J(`index/${c}`)) || {};
  let fini = false;
  const quitter = bouton("Quitter", async () => {
    if (!(await confirmer("Annuler la demande ?", "L'hôte ne verra plus ta demande.", "Annuler la demande", "Attendre"))) return;
    fini = true; o.remove(); FB.ok("DELETE", chemin);
  }, { variante: "discret", largeur: 200 });
  quitter.classList.add("quitter-attente");
  const o = superposition(h("div.attente", {}, h("div.rond"), h("div.titre", { style: { fontSize: "24px" } }, "En attente de l'hôte"),
    h("div.t2", {}, `${cap(idx.hote || "L'hôte")} doit accepter ta demande. Tu regarderas la partie en spectateur, puis tu pourras prendre une place au retour au salon.`), quitter), 440);
  document.querySelectorAll(".voile:not(.cache)").forEach(v => v !== o && v.classList.add("cache"));
  o.classList.add("attente-hote"); o.fermer = () => quitter.click(); o.montrer();
  const gen = M.gen; let n = 0;
  while (!fini) {
    await new Promise(r => setTimeout(r, 1500)); if (fini) break;
    if (gen !== M.gen) { fini = true; FB.ok("DELETE", chemin); break; }
    // la demande puis la place, dans cet ordre : l'hôte qui accepte écrit la place avant d'effacer la demande
    const encore = await FB.req("GET", chemin), place = await FB.req("GET", J(`lobbies/${c}/spectateurs/${FB.uid}`));
    if (fini) break;
    if (place.ok && place.data) {  // accepté
      fini = true; o.remove();
      Object.assign(M, { spectateur: true, estHote: false, lobby: c, score: 0, reprise: false, vuOk: Date.now(), mdp: motDePasse });
      M.demarrerBattement(); salon(); return true;
    }
    // refusée ; ou plus personne dans la partie (salon supprimé, ou plus de signe de vie) : on n'attend pas pour rien
    const lu = await FB.req("GET", J(`index/${c}`)), ix = lu.data || {}, partis = lu.ok && FB.maintenant() * 1000 - (ix.maj || 0) > 30000;
    if (fini) break;
    if ((encore.ok && place.ok && !encore.data) || partis) { fini = true; o.remove(); if (partis) FB.ok("DELETE", chemin); informer("L'hôte a refusé ta demande, ou la partie est terminée.", "Demande refusée"); return true; }
    if (lu.ok && ix.status === "waiting") { fini = true; o.remove(); await FB.ok("DELETE", chemin); return rejoindre(c, motDePasse); }
    if (++n % 3 === 0) FB.req("PATCH", chemin, { t: SV });  // la demande reste « active » pour l'hôte
  }
  return true;
}
// hôte, pendant la partie : demandes pour regarder (cartes en bas de l'écran) ; Accepter = spectateur
let veilleDemandes = null;
function surveillerDemandes() {
  if (veilleDemandes) return;
  const boite = h("div.demandes-salon.cache"); document.body.append(boite);
  const traitees = new Set();
  const arreter = () => { clearInterval(veilleDemandes); veilleDemandes = null; boite.remove(); };
  veilleDemandes = setInterval(async () => {
    if (!M.lobby || M.statut !== "playing") return arreter();
    if (!M.estHote) { boite.classList.add("cache"); return; }
    const code = M.lobby, d = await FB.get(J(`demandes/${code}`)) || {};
    if (code !== M.lobby) return;
    const recentes = Object.entries(d).filter(([u, v]) => v && !traitees.has(u) && FB.maintenant() * 1000 - (v.t || 0) < 15000);
    remplacer(boite, ...recentes.map(([u, v]) => h("div.demande", { "data-uid": u }, h("div", {}, h("b", {}, cap(v.name || "?")), " veut regarder la partie"),
      h("div.btns", {},
        bouton("Refuser", async () => { traitees.add(u); await FB.ok("DELETE", J(`demandes/${code}/${u}`)); }, { variante: "discret" }),
        bouton("Accepter", async () => { traitees.add(u); if (await M.ecrire("PUT", `spectateurs/${u}`, { name: v.name || "?", last_seen: SV, arrivee: SV })) await FB.ok("DELETE", J(`demandes/${code}/${u}`)); })))));
    boite.classList.toggle("cache", !recentes.length);
  }, 2000);
}
function ouvrirPartie() { if (multi().demandes !== false) surveillerDemandes(); (multi().partie || (() => {}))(); }

/* ---- écran Multijoueur : créer ou rejoindre, reprendre une partie interrompue */
M.accueil = function multiAccueil() {
  M.gen++;
  const zoneReprise = h("div");
  function afficherReprise() {
    zoneReprise.innerHTML = ""; const pe = Socle.config.lire().partie_en_cours;
    if (!pe || Date.now() / 1000 - (pe.t || 0) > DELAI_REPRISE) return;
    zoneReprise.append(h("div.panneau.ligne.reprise", { style: { marginBottom: "18px", padding: "14px 18px", gap: "10px", flexWrap: "wrap", boxShadow: "inset 0 0 0 1.5px var(--mal)" } },
      h("div.gras", { style: { fontSize: "16px", flex: 1, minWidth: "190px" } }, `Partie interrompue · salon ${pe.code}`),
      bouton("Reprendre", () => reprendre(pe), { largeur: 150, hauteur: 44 }), bouton("Ignorer", () => { M.oublier(); afficherReprise(); }, { variante: "discret", largeur: 110, hauteur: 44 })));
  }
  async function reprendre(pe) {
    if (!(await FB.jeton())) return sansReseau();
    M.repriseExtra = pe.extra === undefined ? null : pe.extra;
    if (await rejoindre(pe.code, pe.mdp || "", true, Number(pe.score) || 0) === false) { M.oublier(); afficherReprise(); informer("Cette partie est terminée ou le salon n'existe plus.", "Partie terminée"); }
  }
  const tuile = (cls, ic, t, st, f) => h("button.action." + cls, { onclick: f }, h("span.ico", { html: svg(ic, 24) }), h("div", {}, h("div.t", {}, t), h("div.s", {}, st)));
  ecran(h("div.entete", {}, boutonRetour(Socle.accueil, "Accueil"), h("div.milieu"), Socle.pucePseudo ? Socle.pucePseudo(M.accueil) : h("div")),
    h("div.centre", { style: { paddingBottom: "40px" } }, h("div.page-multi", { style: { width: "min(800px, 94vw)" } },
      h("div.rg-titre", {}, "Multijoueur"), zoneReprise,
      h("div.actions", {},
        tuile("a-creer", "plus", "Créer un salon", "Choisis les réglages et invite tes amis", () => avecPseudo(creerSalon)),
        tuile("a-rejoindre", "entrer", "Rejoindre un salon", "Avec un code ou depuis la liste", () => avecPseudo(rejoindreSalon))))));
  afficherReprise();
};
Socle.nommerEcran(M.accueil, "Multijoueur");

/* ---- rejoindre : code ou liste des salons publics */
function rejoindreSalon() {
  M.gen++;
  const code = h("input.champ.mono", { placeholder: "CODE", inputmode: "numeric", style: { flex: 1, minWidth: "0", height: "52px", fontSize: "22px" }, maxlength: 4 });
  code.addEventListener("input", () => { code.value = code.value.replace(/\D/g, "").slice(0, 4); });
  code.addEventListener("keydown", e => e.key === "Enter" && code.value && tenterRejoindre(code.value));
  const liste = h("div.liste-salons", { style: { width: "100%" } });
  const mdp = h("input.champ", { type: "password", style: { width: "400px", maxWidth: "80vw" } });
  const erreurMdp = h("div.gras", { style: { color: "var(--danger)", minHeight: "22px", marginTop: "8px", fontSize: "14px" } });
  let codeCible = "", vueMdp = null;
  const contenuMdp = h("div.col.fenetre-mdp", {}, h("div.titre", { style: { fontSize: "28px" } }, "Salon protégé"), h("div.t2", { style: { margin: "4px 0 14px" } }, "Entre le mot de passe donné par l'hôte."), mdp, erreurMdp,
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "10px", marginTop: "12px" } }, bouton("Annuler", () => vueMdp.cacher(), { variante: "discret", largeur: 130 }), bouton("Rejoindre", verifierMdp, { largeur: 150 })));
  mdp.addEventListener("keydown", e => e.key === "Enter" && verifierMdp());
  async function verifierMdp() { if (await rejoindre(codeCible, mdp.value.trim(), true) === false) erreurMdp.textContent = "Mot de passe incorrect"; }
  ecran(h("div.entete", {}, boutonRetour(M.accueil, "Multijoueur")),
    h("div.centre", {}, h("div", { style: { width: "min(748px, 94vw)" } },
      h("div.titre", { style: { fontSize: "min(46px, 10vw)", margin: "6px 0 20px" } }, "Rejoindre un salon"),
      h("div.ligne.rejoindre", { style: { marginTop: "0" } }, h("span.gras", {}, "Code du salon"), code,
        bouton("Rejoindre", () => code.value && tenterRejoindre(code.value), { variante: "tuile-b", largeur: 130, hauteur: 52 })),
      h("div.ligne", { style: { margin: "30px 0 10px" } }, h("div.caps", {}, "Salons publics"), h("div", { style: { marginLeft: "auto" } }, icone("rafraichir", charger, false, "Actualiser"))),
      liste)));
  vueMdp = superposition(contenuMdp, 460);
  async function charger() {
    liste.replaceChildren(h("div.t2", { style: { padding: "10px 0", fontSize: "15px" } }, "Chargement…"));
    const r = (await FB.jeton()) ? (await FB.synchro(), await FB.req("GET", J("index"))) : { ok: false };
    if (!r.ok) { liste.replaceChildren(h("div.t2", { style: { padding: "10px 0", fontSize: "16px" } }, "Pas de connexion au serveur : le multijoueur a besoin d'internet.")); return; }
    const data = r.data || {};
    liste.innerHTML = ""; let n = 0, autres = 0;
    for (const [c, v] of Object.entries(data).sort()) {
      if (!v || typeof v !== "object") continue;
      const age = FB.maintenant() * 1000 - (v.maj || 0);
      if (age > DELAI_ABANDON_MS + 10000) { M.supprimerSalon(c); continue; }  // salon abandonné : n'importe quel joueur le supprime
      if (!v.visible || v.status !== "waiting" || age >= 30000) continue;
      if (v.version !== version()) { autres++; continue; }
      liste.append(h("button.carte-salon", { onclick: () => tenterRejoindre(c) }, h("div", {}, h("div.t", {}, salonDe(cap(v.hote || "ANONYME"))), h("div.s", {}, `Code ${c}` + (v.prive ? "  ·  mot de passe" : ""))), h("div.d", {}, `${v.nb || 1}/${MAX}`)));
      n++;
    }
    if (!n) liste.append(h("div.t2", { style: { padding: "10px 0", fontSize: "16px" } }, "Aucun salon public pour le moment. Crée le tien !"));
    if (autres) liste.append(h("div.t2", { style: { padding: "6px 0", fontSize: "14px", color: "var(--danger)" } }, `${autres} salon${autres > 1 ? "s" : ""} d'une autre version du jeu (la tienne : ${version()}). Recharge la page ou mets ${Socle.jeu.nom} à jour.`));
  }
  async function tenterRejoindre(c) {
    if (!(await FB.jeton())) return sansReseau();
    await FB.synchro();
    const r = await FB.req("GET", J(`index/${c}`)); if (!r.ok) return sansReseau();
    const idx = r.data;
    if (!idx || FB.maintenant() * 1000 - (idx.maj || 0) > 30000) return informer("Aucun salon actif avec ce code.", "Salon introuvable");
    if (idx.version !== version()) return informer(`Ce salon utilise une autre version du jeu (${idx.version || "?"}). Mets ${Socle.jeu.nom} à jour.`, "Autre version");
    codeCible = c;
    if (idx.prive) { mdp.value = ""; erreurMdp.textContent = ""; vueMdp.montrer(); mdp.focus(); } else rejoindre(c, "");
  }
  FB.jeton().then(charger);
}
Socle.nommerEcran(rejoindreSalon, "Rejoindre");

/* ---- création : visibilité et mot de passe (les réglages de la partie se font dans le salon) */
function creerSalon() {
  let pub = true;
  const vis = segments(["Public", "Privé"], "Public", v => { pub = v === "Public"; });
  vis.classList.add("rg-seg-texte"); vis.querySelectorAll("button")[1].insertAdjacentHTML("afterbegin", svg("cadenas", 16));
  const champ = h("input.champ", { placeholder: "Mot de passe", style: { width: "100%" } });
  const ligneMdp = h("div.rg-l.cache", {}, champ);
  const caseMdp = interrupteur(false, v => { ligneMdp.classList.toggle("cache", !v); if (v) champ.focus(); else champ.value = ""; });
  const valider = async () => {
    if (!(await FB.jeton())) return sansReseau();
    const motDePasse = caseMdp.valeur ? champ.value.trim() : "", uid = FB.uid;
    const valeurs = defauts();
    for (let i = 0; i < 10; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const r = await FB.req("GET", J(`index/${code}`)); if (!r.ok) break;   // pas de réponse : inutile d'essayer dix codes
      if (r.data && FB.maintenant() * 1000 - (r.data.maj || 0) < 30000) continue;
      if (!(await FB.ok("DELETE", J(`lobbies/${code}`)))) continue;  // refusé si le salon existe et est actif
      const preuve = await preuveSalon(code, motDePasse);
      if (!(preuve ? await FB.ok("PUT", J(`secrets/${code}`), preuve) : await FB.ok("DELETE", J(`secrets/${code}`)))) continue;
      const hote = { name: Socle.pseudo(), score: 0, last_seen: SV, arrivee: SV, theme: themeJoueur(), appareil: M.appareil }; if (preuve) hote.preuve = preuve;
      if (await FB.ok("PUT", J(`lobbies/${code}`), { status: "waiting", maj: SV, settings: Object.assign({}, valeurs, { host_id: uid, visible: pub, version: version() }), players: { [uid]: hote } })) {
        Object.assign(M, { lobby: code, appareilVu: false, estHote: true, spectateur: false, score: 0, vuOk: Date.now(), nbJoueurs: 1, statut: "waiting", mdp: motDePasse, visible: pub, reprise: false }); M.signalerSalon();
        M.majIndex(); M.demarrerBattement(); salon(); return;
      }
    }
    informer("Impossible de créer le salon. Vérifie ta connexion internet.", "Pas de connexion");
  };
  ecran(h("div.entete", {}, boutonRetour(M.accueil, "Multijoueur")), h("div.rg.page-creer", {}, h("div.rg-titre", {}, "Créer un salon"),
    h("div.rg-gt", {}, "Salon"), h("div.rg-carte", {}, ligneReglage("oeil", "Visibilité", vis), ligneReglage("cadenas", "Mot de passe", caseMdp), ligneMdp),
    h("div", { style: { height: "22px" } }), (b => { b.style.width = "100%"; return b; })(bouton("Créer le salon", valider, { grand: true, largeur: 9999 }))));
}

/* ---- bouton « Lobby » de l'hôte (en pleine partie ou sur l'écran de fin) : ramène tout le monde au salon, après confirmation.
   Visible pour l'hôte seulement ; l'appelant le place dans sa barre du haut et appelle .maj() quand l'hôte peut changer. */
M.boutonLobby = function boutonLobby(question = "Ramener tous les joueurs au salon ?") {
  const b = h("button.btn-salon.cache", { type: "button", title: "Ramener tous les joueurs au salon", onclick: async () => { if (M.estHote && await confirmer("Retour au salon ?", question, "Ramener tout le monde")) M.ramenerAuSalon(); } },
    h("span.ico", { html: svg("salon", 18) }), "Lobby");
  b.maj = () => b.classList.toggle("cache", !M.estHote); b.maj(); return b;
};

/* ---- écran de fin de partie commun : podium (ex aequo = même marche), tableau des points, récapitulatif du jeu, boutons.
   o : { classement: [{ uid, nom, points }] (déjà trié, le plus de points d'abord), unite: "pt", titre (texte : sinon « X remporte la partie » / « Égalité : A et B »),
         entete (élément au-dessus du titre, ex. dernier mot), recap (élément sous le tableau), maj(donnees) (appelée à chaque relecture du salon),
         cooperatif (pas de classement : titre, entete et recap seulement) }.
   Boutons : « Rejouer dans ce salon » (hôte ; sinon « En attente de l'hôte… ») et « Retour à l'accueil » ; le salon revient quand l'hôte relance. */
M.resultats = function resultats(o = {}) {
  const gen = ++M.gen, cl = o.classement || [], sansClassement = !!o.cooperatif || !cl.length, debut = (M.reglages || {}).debut, unite = o.unite || "pt", nombre = n => Socle.nombre ? Socle.nombre(n) : String(n);
  const rang = {}; let r = 0; cl.forEach((x, i) => { if (i > 0 && x.points < cl[i - 1].points) r = i; rang[x.uid] = r; });
  const gagnants = cl.filter(x => rang[x.uid] === 0).map(x => cap(x.nom));
  const icoHote = uid => h("span.ico-hote", { "data-uid": uid, style: { color: "var(--texte2)", marginLeft: "6px", fontWeight: 400, fontSize: "14px" } });
  const ordinal = n => `${n}<sup style="font-size:.45em;margin-left:1px;vertical-align:top;position:relative;top:.25em">${n === 1 ? "er" : "ème"}</sup>`;  // 1er, 2ème, 3ème (podium seulement : le tableau garde le chiffre seul)
  const pts = n => `${nombre(n)} ${unite}${n > 1 ? "s" : ""}`;
  const ordre = cl.length >= 3 ? [1, 0, 2] : cl.length === 2 ? [1, 0] : [0], hauteurs = [150, 110, 84];
  const podium = sansClassement ? null : h("div.podium", {}, ordre.map(k => { const x = cl[k], premier = rang[x.uid] === 0;
    return h("div.centre", {}, premier ? h("div", { style: { color: "var(--mal-t)" }, html: `<svg viewBox="0 0 24 24" style="width:30px;height:30px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linejoin:round">${Socle.dom.SVG.couronne}</svg>` }) : null,
      h("div.gras.nom-podium", { style: { fontSize: "17px", margin: "6px 0 12px" } }, cap(x.nom), icoHote(x.uid)),
      h("div.marche", { style: { height: hauteurs[rang[x.uid]] + "px", background: premier ? "var(--mal)" : "var(--tuile)", color: premier ? "var(--sur-mal)" : "var(--texte)" } },
        h("div.rang", { html: ordinal(rang[x.uid] + 1) }), h("div.gras", { style: { fontSize: "16px" } }, pts(x.points)))); }));
  const tab = h("div.tableau", {}, h("div.r.h", {}, h("span", { style: { width: "62px" } }, "#"), h("span", {}, "Joueur"), h("span.p", {}, "Points")),
    cl.map(x => h("div.r" + (x.uid === FB.uid ? ".moi" : ""), {}, h("span", { style: { width: "62px" } }, String(rang[x.uid] + 1)), h("span.nom", {}, cap(x.nom) + (x.uid === FB.uid ? " (vous)" : ""), icoHote(x.uid)), h("span.p", {}, nombre(x.points)))));
  const lobby = M.boutonLobby(), haut = h("div.barre-haut", {}, boutonRetour(() => { M.quitter(); M.accueil(); }, "Quitter", "Quitter"), lobby, h("div.titre", { style: { fontSize: "24px" } }, Socle.jeu.nom));
  const zoneBoutons = h("div.ligne", { style: { gap: "16px", marginTop: "10px", flexWrap: "wrap", justifyContent: "center" } });
  const majBoutons = () => {
    lobby.maj();
    let rejouer; if (M.estHote) rejouer = bouton("Rejouer dans ce salon", () => M.ramenerAuSalon(), { largeur: 280, grand: true });
    else { rejouer = bouton("En attente de l'hôte…", () => {}, { largeur: 280, grand: true, variante: "discret" }); rejouer.disabled = true; }
    zoneBoutons.replaceChildren(rejouer, bouton("Retour à l'accueil", () => { M.quitter(); M.accueil(); }, { largeur: 240, grand: true, variante: "discret" }));
  };
  const titre = o.titre || (sansClassement ? "Partie terminée" : gagnants.length === 1 ? `${gagnants[0]} remporte la partie` : "Égalité : " + gagnants.join(" et "));
  ecran(haut, h("div.centre", { style: { padding: "18px 0 30px", gap: "0" } },
    o.entete || null, h("div.titre", { style: { fontSize: "46px", margin: "0 0 14px", textAlign: "center" } }, titre),
    podium, sansClassement ? null : h("div", { style: { height: "18px" } }), sansClassement ? null : tab,
    h("div", { style: { height: "14px" } }), o.recap || null, zoneBoutons));
  majBoutons();
  (async () => {
    let hote = M.estHote;
    while (gen === M.gen && M.lobby) {
      await M.attendre(1000); if (gen !== M.gen || !M.lobby) return;
      const d = await M.lireSalon(); if (gen !== M.gen || !d) continue;
      M.verifierHote(d);
      if (d.status === "waiting" || (d.settings || {}).debut !== debut) { M.score = 0; M.salon(); return; }   // retour au salon, ou partie déjà relancée pendant une mise en veille (le salon y emmène)
      const hid = (d.settings || {}).host_id;
      document.querySelectorAll(".ico-hote").forEach(e => { e.textContent = e.dataset.uid === hid ? "(hôte)" : ""; });
      if (hote !== M.estHote) { hote = M.estHote; majBoutons(); }
      if (o.maj) { try { o.maj(d); } catch (e) {} }
    }
  })();
};

/* ---- salon : joueurs, code, réglages du jeu, lancement */
function salon() {
  const gen = ++M.gen;
  const droite = h("div.droite");
  const barre = h("div.barre-haut", {}, boutonRetour(() => { M.quitter(); M.accueil(); }, "Quitter", "Quitter"), h("div.titre", { style: { fontSize: "24px" } }, Socle.jeu.nom), droite);
  const titre = h("div.titre", { style: { fontSize: "34px" } }, "Salon"), statut = h("div.t2", { style: { fontSize: "15px", marginTop: "2px" } });
  const lblCode = h("div.caps", {}, "Code du salon");
  const boite = h("div.code-boite", {}, h("div", {}, lblCode, h("div.chiffres.code-salon", { style: { fontSize: "40px", color: "var(--mal-t)" } }, M.lobby)),
    icone("copier", () => { navigator.clipboard?.writeText(M.lobby); lblCode.textContent = "Code copié ✓"; setTimeout(() => lblCode.textContent = "Code du salon", 1500); }, true, "Copier le code"));
  const slots = Array.from({ length: MAX }, () => h("div.joueur"));
  const nbSpect = h("div.nb-spect.t2.cache");
  // réglages du jeu : l'hôte les change, les autres les voient
  let valeurs = defauts(), adopte = false;  // adopte : l'hôte a repris les réglages du salon (à la première lecture)
  const changer = v => {
    if (!M.estHote || gen !== M.gen) return;
    valeurs = Object.assign({}, valeurs, v); if (typeof multi().reglages !== "function") Socle.config.maj({ salon_reglages: valeurs });
    M.ecrire("PATCH", "settings", Object.assign({}, valeurs, { host_id: FB.uid, visible: M.visible, version: version() }));
  };
  const panneauJeu = multi().panneau ? multi().panneau({ valeurs: Object.assign({}, valeurs), changer }) : h("div");
  const lancer = bouton("Lancer la partie", lancerPartie, { grand: true, largeur: 9999 }); lancer.style.width = "100%"; lancer.disabled = true; lancer.classList.add("btn-lancer");
  const texteLancer = () => { try { return (multi().texteLancer && multi().texteLancer(Object.assign({}, valeurs))) || "Lancer la partie"; } catch (e) { return "Lancer la partie"; } };
  const noteInvite = h("div.t2.note-invite", { style: { fontSize: "14px", marginTop: "14px" } }, "L'hôte choisit les réglages.");
  // éléments du jeu au-dessus de « Lancer » (multi.salon.actions) ; panneau « Inviter des amis » (comptes seulement)
  const ctxSalon = { get code() { return M.lobby; }, get estHote() { return M.estHote; }, get spectateur() { return M.spectateur; }, joueurs: {} };
  let extra = []; if (multi().salon && multi().salon.actions) { try { extra = [].concat(multi().salon.actions(ctxSalon) || []).filter(Boolean); } catch (e) {} }
  const zoneActions = h("div.actions-salon", { style: { display: extra.length ? "flex" : "none", gap: "10px", flexWrap: "wrap", marginTop: "14px" } }, ...extra);
  let tiroirInviter = null; const btnInviter = bouton("Inviter des amis", () => (tiroirInviter = tiroirInviter || panneauInviter()).ouvrir(), { variante: "secondaire", largeur: 190, hauteur: 44 });
  btnInviter.classList.add("btn-inviter-amis");
  const panneauPartie = h("div.panneau.salon-partie", { style: { flex: 1, minWidth: "min(300px, 100%)", padding: "22px" } },
    ...(multi().titreReglages === false ? [] : [h("div.caps.section", { style: { marginBottom: "10px" } }, multi().titreReglages || "Réglages de la partie")]), panneauJeu, noteInvite, zoneActions, h("div.barre-lancer", { style: { marginTop: "18px" } }, lancer));
  ecran(barre, h("div", { style: { padding: "18px 4vw 30px" } },
    h("div.ligne.salon-tete", {}, h("div", { style: { minWidth: "0" } }, titre, statut), h("div.ligne", { style: { marginLeft: "auto", gap: "12px", flexWrap: "wrap", justifyContent: "flex-end" } }, btnInviter, boite)),
    h("div.ligne", { style: { marginTop: "20px", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" } },
      h("div.panneau.salon-joueurs", { style: { width: "320px", maxWidth: "100%" } }, h("div.gras", { style: { fontSize: "18px", marginBottom: "4px" } }, "Joueurs"), slots, nbSpect),
      panneauPartie)));
  function dessinerJoueur(slot, i, nom, hote, deco, moi, donner, action, libres, couleur, uid = "") {
    const vu = JSON.stringify([uid, nom, hote, deco, moi, !!donner, action && action[0], libres, couleur, Socle.P.accent, Socle.P.texte]);
    if (slot.vu === vu) return; slot.vu = vu;   // rien de neuf : le bouton reste en place (redessiné pendant qu'on appuie dessus, il perdrait le clic)
    const cj = nom && couleurOk(couleur) ? couleur : Socle.couleurAvatar ? Socle.couleurAvatar(i) : "var(--accent)";
    const avatar = (n, t, k) => { const e = Socle.avatar(n, t, k); if (couleurOk(couleur)) { e.style.background = cj; e.style.color = Socle.couleurs.contraste(cj); } return e; };
    slot.className = "joueur" + (nom ? " plein" : ""); slot.innerHTML = ""; slot.style.setProperty("--jc", cj); slot.style.boxShadow = nom && couleurOk(couleur) ? `inset 0 0 0 2px ${cj}` : "";
    const lienAction = action ? h("button.lien.action-place", { style: { color: "var(--mal-t)", fontWeight: 600, fontSize: "14px", marginLeft: "auto" }, onclick: action[1] }, action[0]) : null;
    if (!nom) { slot.className = "joueur libre"; slot.append(h("span.n", { style: { color: "var(--texte2)" } }, libres > 1 ? `+ ${libres} places libres` : "+ 1 place libre"), lienAction || ""); return; }
    const nomTxt = cap(nom) + (moi ? " (vous)" : "");
    if (lienAction && !hote && !donner && !deco) { slot.append(avatar(nom, 36, i), h("span.n", {}, nomTxt), lienAction); return; }
    slot.append(...[avatar(nom, 36, i), h("span.n", {}, nomTxt),
      donner ? h("button.lien.r.donner-hote", { style: { color: "var(--mal-t)", fontWeight: 600, fontSize: "14px" }, onclick: donner }, "Donner l'hôte") :
      deco ? h("span.r", { style: { color: "var(--danger)", fontWeight: 400 } }, "Déconnecté") :
      hote ? h("span.r.ligne.hote", { style: { color: "var(--mal-t)", gap: "6px" }, html: `${svg("couronne", 18)}Hôte` }) : null].filter(Boolean));
  }
  async function donnerHote(pid, nom) {
    if (!M.estHote || !(await confirmer("Donner l'hôte ?", `${cap(nom)} devient l'hôte : c'est lui qui choisira les réglages et lancera la partie.`, "Donner l'hôte"))) return;
    if (await M.ecrire("PATCH", "settings", { host_id: pid })) { M.estHote = false; FB.req("PATCH", J(`index/${M.lobby}`), { owner: pid }); }
  }
  async function passerSpectateur() {
    if (M.estHote || M.spectateur) return;
    const preuve = await preuveSalon(M.lobby, M.mdp), fiche = { name: Socle.pseudo(), last_seen: SV, arrivee: SV }; if (preuve) fiche.preuve = preuve;
    if (!(await M.ecrire("PUT", `spectateurs/${FB.uid}`, fiche))) return informer("Impossible de passer spectateur pour le moment.", "Spectateur");
    M.dernierRetour = Date.now();  // pas de réinscription automatique comme joueur pendant le changement
    M.spectateur = true; await M.ecrire("DELETE", `players/${FB.uid}`); M.oublier();
  }
  async function prendrePlace() {
    if (!M.spectateur) return;
    const r = await FB.req("GET", J(`lobbies/${M.lobby}`)); if (!r.ok) return sansReseau();
    const d = r.data || {};
    if (d.status !== "waiting" || Object.keys(d.players || {}).length >= MAX) return informer("Plus de place libre pour le moment.", "Salon complet");
    const preuve = await preuveSalon(M.lobby, M.mdp), j = { name: Socle.pseudo(), score: 0, last_seen: SV, arrivee: SV, theme: themeJoueur(), appareil: M.appareil }; if (preuve) j.preuve = preuve;
    M.spectateur = false;
    if (!(await M.ecrire("PUT", `players/${FB.uid}`, j))) { M.spectateur = true; return informer("Impossible de prendre la place.", "Salon"); }
    await M.ecrire("DELETE", `spectateurs/${FB.uid}`); M.score = 0;
  }
  let lance = 0;   // partie lancée, pas encore vue par la relecture du salon : un 2e appui en lancerait une autre
  async function lancerPartie() {
    if (!M.estHote || M.nbJoueurs < 2 || Date.now() - lance < 3000) return;
    // joueurs actifs, par ordre d'arrivée (le jeu en tire l'ordre des tours…)
    const d = await M.lireSalon(); if (!d || gen !== M.gen) return;
    const p = d.players || {}, serveur = Math.max(0, ...Object.values(p).map(x => x.last_seen || 0));
    let joueurs = Object.keys(p).filter(u => !serveur || serveur - (p[u].last_seen || 0) <= 25000); if (!joueurs.length) joueurs = Object.keys(p);
    joueurs.sort((a, b) => ((p[a].arrivee || 9e15) - (p[b].arrivee || 9e15)) || (a < b ? -1 : 1));
    const ns = Object.assign({}, valeurs, multi().lancer ? multi().lancer(Object.assign({}, valeurs), joueurs, p) : {}, { host_id: FB.uid, visible: M.visible, version: version(), debut: FB.maintenant() });
    M.reglages = ns; M.statut = "playing"; M.majIndex();
    if (await M.ecrire("PATCH", "", { status: "playing", settings: ns, partie: null, donnees: null })) lance = Date.now();
  }
  async function boucle() {
    while (gen === M.gen && M.lobby) {
      const d = await M.lireSalon();
      if (gen !== M.gen) return;
      if (d) {
        const s = d.settings || {}, p = d.players || {};
        if (!Object.keys(p).length) { M.quitter(); M.accueil(); return; }
        const { hid, serveur } = M.verifierHote(d);
        const hn = (p[hid] || {}).name;
        titre.textContent = hn ? salonDe(cap(hn)) : "Salon";
        droite.textContent = M.spectateur ? "Tu es spectateur" : M.estHote ? "Vous êtes l'hôte" : "L'hôte règle la partie";
        if (!M.estHote || !adopte) { valeurs = defauts(); Object.keys(valeurs).forEach(k => { if (k in s) valeurs[k] = s[k]; }); adopte = M.estHote; }
        if (panneauJeu.maj) panneauJeu.maj(Object.assign({}, valeurs), M.estHote);
        if (d.status === "playing") { M.reglages = s; M.joueurs = p; ouvrirPartie(); return; }
        const pids = Object.keys(p).sort((a, b) => ((p[a].arrivee || 9e15) - (p[b].arrivee || 9e15)) || (a < b ? -1 : 1)), n = pids.length;
        const sp = Object.entries(d.spectateurs || {}).filter(([, v]) => !serveur || serveur - ((v || {}).last_seen || 0) <= 25000).length;
        nbSpect.textContent = `👁  ${sp} spectateur${sp > 1 ? "s" : ""}`; nbSpect.classList.toggle("cache", !sp);
        let libreVu = false; const nLibres = slots.length - n;
        slots.forEach((sl, i) => {
          const pid = pids[i];
          if (pid) dessinerJoueur(sl, i, p[pid].name, pid === hid, serveur > 0 && (serveur - (p[pid].last_seen || 0)) / 1000 > 12, pid === FB.uid,
            M.estHote && pid !== FB.uid && pid !== hid ? () => donnerHote(pid, p[pid].name) : null, pid === FB.uid && !M.estHote ? ["Passer spectateur", passerSpectateur] : null, 0, (p[pid].theme || {}).c || (pid === FB.uid ? Socle.P.accent : null), pid);
          else if (libreVu) { sl.className = "joueur cache"; sl.innerHTML = ""; sl.vu = ""; }
          else { dessinerJoueur(sl, i, null, false, false, false, null, M.spectateur ? ["Prendre la place", prendrePlace] : null, nLibres); libreVu = true; }
        });
        ctxSalon.joueurs = p; extra.forEach(e => { if (typeof e.maj === "function") { try { e.maj(ctxSalon); } catch (x) {} } });
        btnInviter.classList.toggle("cache", !!M.spectateur);
        statut.textContent = `En attente des joueurs · ${n} sur ${MAX}` + (M.visible ? "" : "  ·  salon privé");
        noteInvite.classList.toggle("cache", M.estHote);
        if (M.estHote) { lancer.className = "btn grand btn-lancer " + (n < 2 ? "discret" : "lancer"); lancer.disabled = n < 2; lancer.textContent = n < 2 ? "En attente d'un 2e joueur…" : texteLancer(); }
        else { lancer.className = "btn grand discret btn-lancer"; lancer.textContent = M.spectateur ? "Tu regarderas la partie en spectateur" : "En attente du lancement par l'hôte…"; lancer.disabled = true; }
      }
      await M.attendre(800);
    }
  }
  boucle();
}
/* ---- invitations : <jeu>/invitations/<cible>/<code> = { de, pseudo, t }, écrite par un joueur du salon pour un de ses amis (10 min) */
const DELAI_INVITATION = 10 * 60000;
M.lireInvitations = async function () {   // null : pas de réponse
  const r = await FB.req("GET", J(`invitations/${FB.uid}`)), now = FB.maintenant() * 1000; if (!r.ok) return null;
  return Object.fromEntries(Object.entries(r.data || {}).filter(([, x]) => x && now - (x.t || 0) < DELAI_INVITATION));
};
M.delaiInviter = 15000;  // un même ami ne peut être invité qu'une fois toutes les 15 s
const dernieresInvitations = {};
M.inviter = async function (ami) {
  const code = M.lobby; if (!code || M.spectateur || !ami) return false;
  if (Date.now() - (dernieresInvitations[code + ami] || 0) < M.delaiInviter) return false;
  dernieresInvitations[code + ami] = Date.now();
  const ok = await FB.ok("PUT", J(`invitations/${ami}/${code}`), { de: FB.uid, pseudo: Socle.pseudo(), t: SV });
  if (ok && Socle.Notifs) Socle.Notifs.envoyer("invitation", ami, code);  // vraie notification sur le téléphone de l'ami (si le jeu les active)
  if (ok && multi().apresInvitation) { try { multi().apresInvitation(ami, code); } catch (e) {} }
  return ok;
};
// le profil dit dans quel salon on est (les amis y voient « Dans un salon » et « Rejoindre »)
M.signalerSalon = function () {
  if (Socle.Compte && Socle.Compte.email() && FB.uid && FB.jetonId) FB.ok("PATCH", `profils/${FB.uid}`, Object.assign({ vu: SV }, Socle.Amis.champsJeu()));
};
function demanderMotDePasse() {
  return new Promise(res => {
    const ch = h("input.champ", { type: "password", style: { width: "400px", maxWidth: "80vw" } });
    let fini = false;
    const fin = v => { if (fini) return; fini = true; o.remove(); res(v); };
    ch.addEventListener("keydown", e => e.key === "Enter" && fin(ch.value.trim()));
    const o = superposition(h("div.col.fenetre-mdp", {}, h("div.titre", { style: { fontSize: "28px" } }, "Salon protégé"), h("div.t2", { style: { margin: "4px 0 14px" } }, "Entre le mot de passe donné par l'hôte."), ch,
      h("div.ligne", { style: { justifyContent: "flex-end", gap: "10px", marginTop: "14px" } }, bouton("Annuler", () => fin(null), { variante: "discret", largeur: 120 }), bouton("Valider", () => fin(ch.value.trim()), { largeur: 140 }))), 440);
    o.fermer = () => fin(null); o.montrer(); ch.focus();
  });
}
// rejoindre un salon par son code, sans le taper (invitation ou ami en salon) ; le mot de passe reste demandé.
// invitation : partie en cours → spectateur directement (l'invitation le permet) ; sinon, comme un joueur qui tape le code
M.entrerParCode = async function (code, invitation = false) {
  if (!(await FB.jeton())) return sansReseau();
  await FB.synchro();
  const r = await FB.req("GET", J(`index/${code}`)); if (!r.ok) return sansReseau();   // l'invitation reste
  const idx = r.data;
  if (!idx || FB.maintenant() * 1000 - (idx.maj || 0) > 30000) { if (invitation) FB.ok("DELETE", J(`invitations/${FB.uid}/${code}`)); return informer("Ce salon n'existe plus.", "Salon fermé"); }
  if (idx.version !== version()) return informer(`Ce salon utilise une autre version du jeu (${idx.version || "?"}). Mets ${Socle.jeu.nom} à jour.`, "Autre version");
  return avecPseudo(async () => {
    if (M.lobby) await M.quitter();
    let mdp = "";
    for (;;) {
      if (idx.prive) { mdp = await demanderMotDePasse(); if (mdp === null) return; }
      const preuve = await preuveSalon(code, mdp);
      const ok = invitation && idx.status === "playing" ? await entrerSpectateur(code, mdp, preuve, true) : await rejoindre(code, mdp, true);
      if (ok === null) return;
      if (ok) { if (invitation) FB.ok("DELETE", J(`invitations/${FB.uid}/${code}`)); return; }
      if (!idx.prive) return informer("Impossible de rejoindre ce salon.", "Salon");
      await informer("Mot de passe incorrect.", "Salon protégé");
    }
  });
};
// panneau « Inviter des amis » du salon (comme SMOUT) : tiroir à droite, amis en ligne d'abord, « Inviter » écrit l'invitation
function panneauInviter() {
  const liste = h("div.liste-inv"), t = h("div.tiroir.tiroir-inviter.cache", {}, h("div.tete-tiroir", {}, h("span", {}, "Inviter des amis"), icone("fermer", () => t.classList.add("cache"), false, "Fermer")), liste);
  const invites = new Set(), A = () => Socle.Amis;
  // toucher ou cliquer hors du tiroir le ferme (comme le tiroir Profil / Amis)
  const dehors = e => { if (!t.isConnected) return document.removeEventListener("pointerdown", dehors, true); if (!t.classList.contains("cache") && !t.contains(e.target) && !(e.target.closest && e.target.closest(".btn-inviter-amis"))) t.classList.add("cache"); };
  document.addEventListener("pointerdown", dehors, true);
  t.ouvrir = async () => {
    t.classList.remove("cache"); await A().charger();
    const ids = Object.keys(A().liste).sort((a, b) => Number(A().statut(A().profils[b])[2]) - Number(A().statut(A().profils[a])[2]));
    liste.replaceChildren(...(ids.length ? ids.map((u, i) => { const p = A().profils[u] || {}, [st, cls, on] = A().statut(p), zone = h("div.act");
      const maj = () => zone.replaceChildren(invites.has(u) ? h("span.t2.invite-ok", { style: { fontSize: "14px", color: "var(--succes)" } }, "Invité ✓")
        : (b => { b.classList.add("btn-inviter"); return b; })(bouton("Inviter", async () => { if (await M.inviter(u)) { invites.add(u); maj(); setTimeout(() => { invites.delete(u); if (liste.isConnected) maj(); }, M.delaiInviter); } }, { variante: on ? undefined : "discret", largeur: 92 })));
      maj(); return h("div.ami", {}, Socle.avatar(p.pseudo || "?", 32, i), h("div", {}, h("div.n", {}, cap(p.pseudo || "?")), h("div.st", {}, h("span.pt." + cls), st)), zone); })
      : [h("div.t2", { style: { fontSize: "14px" } }, Socle.Compte && Socle.Compte.email() ? "Pas encore d'amis : ajoute-les depuis l'écran Amis." : "Crée un compte pour avoir des amis.")]));
  };
  document.body.append(t); return t;
}
// options du panneau Amis fournies par le module (jeu.amis les remplace une à une) : salon de l'ami, invitations reçues
const enLigne = p => FB.maintenant() * 1000 - ((p || {}).vu || 0) < 75000;
const dansSalon = p => !!(p && p.jeu === Socle.jeu.id && p.salon && enLigne(p));
function bandeauInvitation() {
  const A = Socle.Amis; let b = document.querySelector(".bandeau-jeu");
  const inv = Object.entries(A.invitations || {}).find(([c]) => !A.vues.has("i" + c) && c !== M.lobby);
  if (!inv) { if (b) b.remove(); return false; }
  const cle = "i" + inv[0]; if (b && b.dataset.cle === cle) return true; if (b) b.remove();
  const nom = cap(inv[1].pseudo || "?");
  b = h("div.bandeau-inv.bandeau-jeu", { "data-cle": cle }, Socle.avatar(nom, 34, 1), h("div.txt", {}, h("b", {}, nom), " t'invite dans son salon"),
    bouton("Rejoindre", () => { A.vues.add(cle); b.remove(); M.entrerParCode(inv[0], true); }, { largeur: 110 }),
    bouton("Ignorer", () => { A.vues.add(cle); b.remove(); delete A.invitations[inv[0]]; FB.ok("DELETE", J(`invitations/${FB.uid}/${inv[0]}`)); A.signaler(); }, { variante: "discret", largeur: 96 }));
  document.body.append(b); return true;
}
M.optionsAmis = {
  profil: () => ({ salon: M.lobby && !M.spectateur ? String(M.lobby) : "" }),
  statut: p => dansSalon(p) ? [`Dans un salon · ${p.salon}`, "jeu", true] : null,
  // comme SMOUT : « Rejoindre » (ami en salon) ou « Inviter » (ami en ligne, si je suis dans un salon) prennent la place de « Retirer »
  actions: (uid, p, ctx) => {
    const r = b => { b.classList.add("remplace-retirer"); return b; };
    if (dansSalon(p) && p.salon !== M.lobby) return r(bouton("Rejoindre", () => { ctx.fermer(); M.entrerParCode(p.salon); }, { variante: "discret", largeur: 100 }));
    if (M.lobby && !M.spectateur && Socle.Amis.statut(p)[2] && (!p.jeu || p.jeu === Socle.jeu.id) && !dansSalon(p)) return r(bouton("Inviter", () => M.inviter(uid), { largeur: 90 }));
    return null;
  },
  sections: ctx => {
    const inv = Object.entries(Socle.Amis.invitations || {}).filter(([c]) => c !== M.lobby); if (!inv.length) return null;
    return [h("div.ti-sect", {}, `Invitations (${inv.length})`), ...inv.map(([c, x], i) => h("div.ti-ami", {}, Socle.avatar(x.pseudo || "?", 34, i + 4), h("div", { style: { minWidth: 0 } }, h("div.n", {}, cap(x.pseudo || "?")), h("div.st", {}, h("span.pt.jeu"), `t'invite · salon ${c}`)),
      h("div.act", {}, bouton("Rejoindre", () => { ctx.fermer(); Socle.Amis.vues.add("i" + c); M.entrerParCode(c, true); }, { largeur: 92 }),
        bouton("Ignorer", () => { Socle.Amis.vues.add("i" + c); delete Socle.Amis.invitations[c]; FB.ok("DELETE", J(`invitations/${FB.uid}/${c}`)); Socle.Amis.signaler(); ctx.rafraichir(); }, { variante: "discret", largeur: 86 }))))];
  },
  notifications: () => Object.keys(Socle.Amis.invitations || {}).filter(c => c !== M.lobby).length,
  bandeau: bandeauInvitation,
};
M.salon = salon; M.rejoindre = rejoindre; M.ecranCreer = creerSalon; M.ecranRejoindre = rejoindreSalon;
})();
if (typeof module !== "undefined") module.exports = Socle;
