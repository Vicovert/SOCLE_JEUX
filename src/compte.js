/* Socle — compte, pseudo et amis communs à tous les jeux (repris de SMOUT : FB, Compte, Pseudos, Amis), rangés sous /socle.
   Sans compte : un joueur anonyme par appareil. « Créer un compte » rattache ce joueur à l'e-mail (même identifiant) ;
   « Se connecter » ailleurs reprend ce joueur. Même projet Firebase que SMOUT : même e-mail = même joueur dans tous les jeux.
   Première connexion d'un ancien joueur de SMOUT : son pseudo, son code ami, ses amis et ses demandes sont recopiés depuis /v7.
   Depuis SMOUT 11.6, les données de SMOUT sont sous /smout et /v7 est son archive en lecture seule ; le compte public
   (pseudos, codes amis, profils, amis, demandes) n'a pas été copié sous /smout (il est sous /socle depuis SMOUT 11.5) :
   les anciens comptes se lisent donc toujours sous /v7. Rien n'est jamais écrit sous /v7 ni sous /smout. Session (connexion, pseudo) commune aux jeux : clé socle_session.
   Avancement d'un jeu (ses clés de stockage) copié sous /socle/comptes/<uid>/<jeu>, envoyé quand il change, relu au chargement. */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
  // ---- adresses (le mode test peut viser un faux serveur : ?test=1&fb=http://127.0.0.1:port/)
  const q = new URLSearchParams(location.search), faux = q.get("test") === "1" && q.get("fb");
  const CLE_API = "AIzaSyCUliQiMhKmHZzxrMK6k35Gt0z7zBfZP3g";  // clé publique du projet smout-multi (la même que SMOUT)
  const URLS = faux
    ? { base: faux, identite: faux + "v1/accounts:", jeton: faux + "v1/token" }
    : { base: "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/", identite: "https://identitytoolkit.googleapis.com/v1/accounts:", jeton: "https://securetoken.googleapis.com/v1/token" };
  const cle = faux ? "" : `?key=${CLE_API}`;
  // tests, ou site ouvert sur cette machine, sans faux serveur : jamais de requête vers le vrai projet Firebase
  const horsLigne = !faux && (q.get("test") === "1" || /^(127\.|localhost$|\[?::1)/.test(location.hostname));
  const RACINE = "socle";
  const SV = { ".sv": "timestamp" };
  const ALPHA_AMI = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const PAS_DE_RESEAU = "Connexion au serveur impossible. Vérifie ta connexion internet.";
  Socle.NOMS_JEUX = { smout: "SMOUT", remomy: "RÉMOMY" };

  // ---- session commune aux jeux du socle
  const lireS = () => { try { const v = JSON.parse(localStorage.getItem("socle_session")); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  const majS = v => { const c = Object.assign(lireS(), v); try { localStorage.setItem("socle_session", JSON.stringify(c)); } catch (e) {} return c; };
  // session d'un jeu qui avait la sienne (ex. connexion et pseudo dans smout_config) : lecture, comparaison, import unique.
  // Jamais d'écrasement d'une session existante sans { ecraser: true } (le choix revient au joueur ou à Victor).
  const CHAMPS_SESSION = ["auth_refresh", "compte_email", "pseudo", "pseudo_reserve"];
  const vide = o => !o || (!o.auth_refresh && !o.compte_email);
  const champsAutre = (cle, champs) => {   // champs : liste de noms identiques, ou { champDuSocle: champDeLAutre }
    let src = {}; try { const v = JSON.parse(localStorage.getItem(cle)); if (v && typeof v === "object" && !Array.isArray(v)) src = v; } catch (e) {}
    const corr = Array.isArray(champs) ? Object.fromEntries(champs.map(c => [c, c])) : (champs || Object.fromEntries(CHAMPS_SESSION.map(c => [c, c])));
    const o = {};
    for (const [mien, autre] of Object.entries(corr)) if (CHAMPS_SESSION.includes(mien) && typeof src[autre] === "string" && src[autre]) o[mien] = src[autre];
    return o;
  };
  Socle.session = {
    lire: lireS, maj: majS,
    lireAutre: champsAutre,
    // existe : une session (connexion) est déjà là ; anonyme : elle n'a pas d'e-mail (joueur sans compte) ; memeCompte : même connexion des deux côtés
    comparer(autre) { const e = lireS(); return { existe: !vide(e), anonyme: !!e.auth_refresh && !e.compte_email, existante: { compte_email: e.compte_email || "", pseudo: e.pseudo || "" }, autre: { compte_email: autre.compte_email || "", pseudo: autre.pseudo || "" }, memeCompte: !!autre.auth_refresh && autre.auth_refresh === e.auth_refresh }; },
    // "importe" | "existe" (session déjà là, rien n'est changé) | "vide" (rien à importer).
    // ecraser : remplace aussi une session avec e-mail ; ecraserAnonyme : remplace seulement une session de joueur sans compte.
    importer(autre, { ecraser = false, ecraserAnonyme = false } = {}) {
      if (!autre || (vide(autre) && !autre.pseudo)) return "vide";
      const e0 = lireS();
      if (!vide(e0) && !ecraser && !(ecraserAnonyme && !e0.compte_email)) return "existe";
      const maj = {}; for (const c of CHAMPS_SESSION) if (autre[c]) maj[c] = autre[c];
      maj.compte_sync = {};   // autre joueur : la date de la dernière synchronisation de l'ancien ne vaut plus
      majS(maj);
      if (Socle.Amis) Socle.Amis.reinitialiser();
      if (Socle.Compte) Socle.Compte.envoye = "";
      return "importe";
    },
  };

  // pseudo : lettres (accents compris), chiffres, espaces ; majuscules ; 10 caractères au plus (comme SMOUT)
  const nettoyerPseudo = p => String(p || "").toUpperCase().normalize("NFC").replace(/[^\p{L}0-9 ]/gu, "").replace(/ {2,}/g, " ").replace(/^ +/, "").slice(0, 10);
  const pseudo = () => nettoyerPseudo(lireS().pseudo).trim() || "ANONYME";
  const pseudoAnonyme = () => { const p = nettoyerPseudo(lireS().pseudo || "").trim(); return !p || p === "ANONYME"; };
  Socle.nettoyerPseudo = nettoyerPseudo; Socle.pseudo = pseudo; Socle.pseudoAnonyme = pseudoAnonyme;

  // ---- requêtes limitées dans le temps (une requête lancée avant une mise en veille est abandonnée au retour)
  const enVol = new Set(); let cacheeDepuis = 0;
  async function fetchLimite(url, opts = {}, ms = 12000) {
    const ac = new AbortController(), e = { ac, t: Date.now() }, m = setTimeout(() => ac.abort(), ms);
    enVol.add(e);
    try { return await fetch(url, Object.assign({}, opts, { signal: ac.signal })); } finally { clearTimeout(m); enVol.delete(e); }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cacheeDepuis = Date.now(); return; }
    for (const e of [...enVol]) if (e.t <= cacheeDepuis + 500) e.ac.abort();
  });

  const FB = Socle.FB = {
    uid: "", jetonId: null, refresh: lireS().auth_refresh || null, expire: 0, offset: 0, enCours: null, urls: URLS,
    async jeton() {
      const rt = lireS().auth_refresh || null;
      if (rt !== this.refresh) { this.refresh = rt; this.jetonId = null; this.expire = 0; }
      if (horsLigne) return null;
      if (this.jetonId && Date.now() / 1000 < this.expire - 120) return this.jetonId;
      if (this.enCours) return this.enCours;
      this.enCours = (async () => {
        try {
          if (this.refresh) {
            const r = await fetchLimite(URLS.jeton + cle, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(this.refresh)}` });
            if (r.ok) { const d = await r.json(); this.appliquer(d.id_token, d.refresh_token, d.user_id, d.expires_in); return this.jetonId; }
            if (lireS().compte_email) majS({ compte_email: null, compte_expire: true });  // session refusée (mot de passe changé…) : déconnecté
          }
          const r = await fetchLimite(URLS.identite + "signUp" + cle, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) });
          if (r.ok) { const d = await r.json(); this.appliquer(d.idToken, d.refreshToken, d.localId, d.expiresIn); }
        } catch (e) {}
        return this.jetonId;
      })();
      try { return await this.enCours; } finally { this.enCours = null; }
    },
    appliquer(t, r, uid, exp) {
      if (r && r !== this.refresh) majS({ auth_refresh: r });
      if (uid && uid !== this.uid && this.uid) Amis.reinitialiser();
      this.jetonId = t; this.refresh = r; this.uid = uid; this.expire = Date.now() / 1000 + Number(exp);
    },
    // chemin relatif à /socle, ou absolu s'il commence par « / » (lecture de /v7 pour la reprise de SMOUT ; dossier du jeu : salons)
    url(path, t) { const p = path.startsWith("/") ? path.slice(1) : `${RACINE}/${path}`; return `${URLS.base}${p}.json?auth=${t}`; },
    async req(method, path, data) {
      if (!path || path.endsWith("/") || path.includes("//")) return { ok: false };
      if (method !== "GET" && path.startsWith("/") && !(Socle.jeu && path.startsWith(`/${Socle.jeu.id}/`))) return { ok: false };  // écriture : /socle et le dossier du jeu seulement
      // un spectateur n'écrit rien dans la partie ni dans les données des joueurs (en plus des règles)
      if (method !== "GET" && Socle.Salons && Socle.Salons.spectateur && /^\/[a-z0-9_]+\/lobbies\/[0-9]{4}\/(partie|donnees)(\/|$)/.test(path)) return { ok: false };
      try {
        const t = await this.jeton(); if (!t) return { ok: false };
        const avant = Date.now();
        const r = await fetchLimite(this.url(path, t), { method, headers: { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
        let j = null; try { j = await r.json(); } catch (e) {}
        return { ok: r.ok, data: j, rtt: Date.now() - avant, avant };
      } catch (e) { return { ok: false }; }
    },
    async synchro() {  // aligne l'heure locale sur celle du serveur
      try { const r = await this.req("PUT", `horloge/${this.uid}`, SV); if (r.ok && typeof r.data === "number") this.offset = (r.data - (r.avant + r.rtt / 2)) / 1000; } catch (e) {}
    },
    async get(path) { const r = await this.req("GET", path); return r.ok ? r.data : null; },
    async ok(method, path, data) { return (await this.req(method, path, data)).ok; },
    maintenant() { return Date.now() / 1000 + this.offset; },
  };

  // ---- compte
  const ERREURS = {
    EMAIL_EXISTS: "Cette adresse a déjà un compte : utilise « Se connecter ».", INVALID_EMAIL: "Adresse e-mail invalide.", MISSING_PASSWORD: "Entre un mot de passe.",
    WEAK_PASSWORD: "Mot de passe trop court (6 caractères minimum).", INVALID_LOGIN_CREDENTIALS: "E-mail ou mot de passe incorrect.",
    INVALID_PASSWORD: "E-mail ou mot de passe incorrect.", EMAIL_NOT_FOUND: "E-mail ou mot de passe incorrect.", USER_DISABLED: "Ce compte est désactivé.",
    TOO_MANY_ATTEMPTS_TRY_LATER: "Trop d'essais : réessaie dans quelques minutes.", OPERATION_NOT_ALLOWED: "Les comptes ne sont pas encore activés sur le serveur.",
    CREDENTIAL_TOO_OLD_LOGIN_AGAIN: "Reconnecte-toi puis réessaie." };
  const Compte = Socle.Compte = {
    minuteur: null, bloque: false, envoye: "", incertain: false,
    email() { return lireS().compte_email || null; },
    async identite(op, corps) {
      if (horsLigne) return { ok: false, d: null };
      const r = await fetch(URLS.identite + op + cle, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
      let d = null; try { d = await r.json(); } catch (e) {} return { ok: r.ok, d };
    },
    erreur(d) { const c = String((((d || {}).error) || {}).message || "").split(" ")[0]; return ERREURS[c] || (c ? "Erreur du serveur : " + c : PAS_DE_RESEAU); },
    async creer(mail, mdp) {
      mail = (mail || "").trim().toLowerCase();
      try {
        const t = await FB.jeton(); if (!t) return PAS_DE_RESEAU;
        const { ok, d } = await this.identite("signUp", { idToken: t, email: mail, password: mdp || "", returnSecureToken: true });
        if (!ok) return this.erreur(d);
        if (d.idToken) FB.appliquer(d.idToken, d.refreshToken, d.localId, d.expiresIn || 3600);
        majS({ compte_email: mail, compte_expire: null }); await this.pousser(true); Amis.relancer(); return null;
      } catch (e) { return PAS_DE_RESEAU; }
    },
    // connexion : l'avancement du compte remplace celui de l'appareil (s'il n'en a pas, celui de l'appareil est envoyé)
    async connecter(mail, mdp) {
      mail = (mail || "").trim().toLowerCase();
      try {
        const { ok, d } = await this.identite("signInWithPassword", { email: mail, password: mdp || "", returnSecureToken: true });
        if (!ok) return this.erreur(d);
        FB.appliquer(d.idToken, d.refreshToken, d.localId, d.expiresIn || 3600);
        majS({ compte_email: mail, compte_expire: null, compte_sync: {}, pseudo: null, pseudo_reserve: null });
        await Amis.assurerProfil();  // pseudo du compte (ou repris de SMOUT)
        if (!(await this.tirer())) await this.pousser(true);
        Amis.relancer(); return null;
      } catch (e) { return PAS_DE_RESEAU; }
    },
    async reinitialiser(mail) {
      try { const { ok, d } = await this.identite("sendOobCode", { requestType: "PASSWORD_RESET", email: (mail || "").trim().toLowerCase() }); return ok ? null : this.erreur(d); }
      catch (e) { return PAS_DE_RESEAU; }
    },
    // quitte le compte sur cet appareil : l'avancement local reste, un nouveau joueur anonyme sera créé au besoin
    deconnecter() {
      majS({ compte_email: null, compte_sync: {}, auth_refresh: null, pseudo: null, pseudo_reserve: null });
      FB.jetonId = null; FB.refresh = null; FB.uid = ""; FB.expire = 0; Amis.reinitialiser();
    },
    // clés de stockage du jeu à synchroniser : <jeu>_config et ce qu'il déclare dans demarrer({ synchro: [...] }).
    // Option synchroCles: [...] : seuls ces champs de <jeu>_config sont envoyés (sinon tout <jeu>_config, y compris ce qui est propre à l'appareil).
    cles() { const j = Socle.jeu; return j ? [j.id + "_config"].concat(j.synchro || []) : []; },
    lireCle(k) { try { const v = localStorage.getItem(k); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; } },
    donnees() {
      const o = {}, j = Socle.jeu || {};
      for (const k of this.cles()) {
        let v = this.lireCle(k); if (v === undefined) continue;
        if (k === j.id + "_config" && Array.isArray(j.synchroCles) && v && typeof v === "object") v = Object.fromEntries(j.synchroCles.filter(c => c in v).map(c => [c, v[c]]));
        o[k] = v;
      }
      return JSON.stringify(o);
    },
    // état distant : { ok, d } ; absent sous /socle et reprise demandée par le jeu (demarrer({ reprise: { chemin: uid => "/smout/comptes/" + uid, convertir? } })) :
    // l'ancien emplacement est lu (jamais modifié) et copié sous /socle/comptes/<uid>/<jeu> avec sa date d'origine. ok:false = lecture ratée (on n'écrit rien).
    async distant() {
      const j = Socle.jeu, r = await FB.req("GET", `comptes/${FB.uid}/${j.id}`);
      if (!r.ok) return { ok: false };
      if (r.data || !j.reprise || typeof j.reprise.chemin !== "function") return { ok: true, d: r.data };
      const chemin = j.reprise.chemin(FB.uid);
      if (typeof chemin !== "string" || !chemin.startsWith("/")) return { ok: true, d: null };
      const a = await FB.req("GET", chemin);
      if (!a.ok) return { ok: false };
      if (!a.data || typeof a.data.maj !== "number") return { ok: true, d: null };
      let brut; try { brut = JSON.parse(a.data.donnees || "{}"); } catch (e) { return { ok: true, d: null }; }
      let conv; try { conv = j.reprise.convertir ? j.reprise.convertir(brut) : { [j.id + "_config"]: brut }; } catch (e) { return { ok: true, d: null }; }
      const d = { maj: a.data.maj, donnees: JSON.stringify(conv) };
      if (!(await FB.ok("PUT", `comptes/${FB.uid}/${j.id}`, d))) return { ok: false };
      return { ok: true, d };
    },
    async pousser(force = false) {
      const j = Socle.jeu; if (!j || !this.email() || !(await FB.jeton())) return false;
      // une lecture du compte a raté : on ne pousse rien (on écraserait peut-être un avancement qu'on n'a pas vu) avant de l'avoir relu
      if (this.incertain && ((await this.tirer()) || this.incertain)) return false;
      const d = this.donnees(); if (!force && d === this.envoye) return true;
      if (!(await FB.ok("PUT", `comptes/${FB.uid}/${j.id}`, { maj: SV, donnees: d }))) return false;
      this.envoye = d;
      const m = await FB.get(`comptes/${FB.uid}/${j.id}/maj`);
      if (typeof m === "number") majS({ compte_sync: Object.assign({}, lireS().compte_sync, { [j.id]: m }) });
      return true;
    },
    // relit l'avancement du jeu : s'il est plus récent que la dernière synchronisation, il remplace celui de l'appareil (true si appliqué).
    // Le jeu peut fournir fusionner(local, compte) → champs à écrire dans <jeu>_config (null = supprimer) : local et compte sont les
    // objets <jeu>_config de l'appareil et du compte (le compte complet, y compris des champs hors synchroCles).
    async tirer() {
      const j = Socle.jeu; if (!j || !this.email() || !(await FB.jeton())) return false;
      const { ok, d } = await this.distant();
      this.incertain = !ok; if (!ok) return false;
      if (!d || typeof d.maj !== "number" || d.maj <= ((lireS().compte_sync || {})[j.id] || 0)) return false;
      let o = {}; try { o = JSON.parse(d.donnees || "{}"); } catch (e) {}
      this.bloque = true;
      try { this.appliquer(o); } finally { this.bloque = false; }
      this.envoye = this.donnees();
      majS({ compte_sync: Object.assign({}, lireS().compte_sync, { [j.id]: d.maj }) });
      if (j.apresSynchro) try { j.apresSynchro(); } catch (e) {}
      if (j.fusionner || j.reprise) this.pousser(true);   // la fusion a pu changer l'appareil : le compte reçoit le résultat
      return true;
    },
    appliquer(o) {
      const j = Socle.jeu, cfg = j.id + "_config";
      for (const k of this.cles()) {
        try {
          if (k === cfg && (Array.isArray(j.synchroCles) || j.fusionner)) {
            const local = this.lireCle(k) || {}, compte = o[k] && typeof o[k] === "object" ? o[k] : {};
            let maj = null; if (j.fusionner) { try { maj = j.fusionner(local, compte); } catch (e) {} }
            if (!maj || typeof maj !== "object") maj = Object.fromEntries((j.synchroCles || Object.keys(compte)).map(c => [c, c in compte ? compte[c] : null]));
            const nouveau = Object.assign({}, local);
            for (const [c, v] of Object.entries(maj)) { if (v === null || v === undefined) delete nouveau[c]; else nouveau[c] = v; }
            localStorage.setItem(k, JSON.stringify(nouveau));
          } else if (k in o) localStorage.setItem(k, JSON.stringify(o[k]));
          else localStorage.removeItem(k);
        } catch (e) {}
      }
    },
    async demarrer() {
      this.envoye = this.donnees();
      if (this.email() && (await this.tirer())) { Socle.chargerTheme(); if (Socle.enAccueil) Socle.accueil(); }
    },
  };

  // ---- pseudos uniques (pseudos/<PSEUDO> = uid), en tenant compte de ceux de SMOUT tant qu'il n'est pas passé au socle
  const Pseudos = Socle.Pseudos = {
    async reserver(p) {
      const k = nettoyerPseudo(p).trim(); if (!k) return "Choisis un pseudo.";
      if (!(await FB.jeton())) return PAS_DE_RESEAU;
      const [v, v7] = await Promise.all([FB.get(`pseudos/${encodeURIComponent(k)}`), FB.get(`/v7/pseudos/${encodeURIComponent(k)}`)]);
      if ((v && v !== FB.uid) || (v7 && v7 !== FB.uid)) return "Ce pseudo est déjà pris.";
      if (!(await FB.ok("PUT", `pseudos/${encodeURIComponent(k)}`, FB.uid))) return "Ce pseudo est déjà pris.";
      const ancien = lireS().pseudo_reserve;
      if (ancien && ancien !== k) FB.ok("DELETE", `pseudos/${encodeURIComponent(ancien)}`);
      majS({ pseudo: k, pseudo_reserve: k });
      if (Amis.code) FB.ok("PATCH", `profils/${FB.uid}`, { pseudo: k });
      return null;
    },
  };

  // ---- amis (code ami, demandes, présence), comme SMOUT
  const ecouteurs = new Set();
  const Amis = Socle.Amis = {
    code: "", liste: {}, profils: {}, demandes: {}, invitations: {}, vues: new Set(), minuteur: null, n: 0, uidCode: "", enCours: null,
    actif() { return !!Compte.email() && !!FB.uid; },
    surChangement(f) { ecouteurs.add(f); return () => ecouteurs.delete(f); },
    signaler() { for (const f of [...ecouteurs]) { try { f(); } catch (e) {} } },
    reinitialiser() { this.code = ""; this.liste = {}; this.profils = {}; this.demandes = {}; this.uidCode = ""; this.couper(); this.signaler(); },
    relancer() { this.uidCode = ""; this.tic(); },
    // profil du joueur ; à la première connexion d'un joueur de SMOUT : reprise de son pseudo, de son code, de ses amis et demandes.
    // Une seule exécution à la fois (le tic et l'écran Amis l'appellent en même temps). Une lecture qui échoue (réseau, jeton pas
    // prêt, appareil qui se réveille) n'est JAMAIS prise pour « pas de profil » : on n'écrit rien et on réessaie au tic suivant.
    assurerProfil() {
      if (!this.enCours) this.enCours = this.assurer().finally(() => { this.enCours = null; });
      return this.enCours;
    },
    // options du panneau Amis : celles du jeu (jeu.amis) par-dessus celles du module Salons (invitations, salon de l'ami) si le jeu a un multijoueur
    options() {
      const j = Socle.jeu || {};
      return Object.assign({}, j.multi && Socle.Salons ? Socle.Salons.optionsAmis : {}, j.amis || {});
    },
    // champs du jeu ajoutés au profil (jeu.amis.profil()) : seul « salon » (8 caractères au plus) est accepté par les règles
    champsJeu() {
      const a = this.options(); let o = {};
      try { o = (a && a.profil && a.profil()) || {}; } catch (e) {}
      return typeof o.salon === "string" ? { salon: o.salon.slice(0, 8) } : {};
    },
    async assurer() {
      if (!Compte.email() || !(await FB.jeton())) return;
      const r = await FB.req("GET", `profils/${FB.uid}`);
      if (!r.ok) return;
      let pr = r.data;
      if (!pr) { pr = await this.reprendreSmout(); if (pr === undefined) return; }
      pr = pr || {};
      if (pr.pseudo && pseudoAnonyme()) majS({ pseudo: pr.pseudo, pseudo_reserve: pr.pseudo });
      let code = pr.code || "";
      if (code) {
        const p = await FB.req("GET", `codes_amis/${code}`);
        if (!p.ok) return;
        if (p.data !== FB.uid) code = "";
      }
      if (!code) {
        for (let i = 0; i < 8 && !code; i++) {
          const c = Array.from({ length: 6 }, () => ALPHA_AMI[Math.floor(Math.random() * ALPHA_AMI.length)]).join("");
          const [l7, l] = await Promise.all([FB.req("GET", `/v7/codes_amis/${c}`), FB.req("GET", `codes_amis/${c}`)]);
          if (!l7.ok || !l.ok) return;
          if (!l7.data && !l.data && await FB.ok("PUT", `codes_amis/${c}`, FB.uid)) code = c;
        }
      }
      this.code = code; this.uidCode = FB.uid;
      const maj = Object.assign({ pseudo: pseudo(), code, vu: SV, jeu: (Socle.jeu || {}).id || "", salon: "" }, this.champsJeu());
      if (!pr.cree) maj.cree = SV;
      await FB.ok("PATCH", `profils/${FB.uid}`, maj);
      this.signaler();
    },
    // renvoie le profil repris, null s'il n'y a rien à reprendre, undefined si une lecture a échoué (rien n'est alors écrit)
    async reprendreSmout() {
      const r7 = await FB.req("GET", `/v7/profils/${FB.uid}`);
      if (!r7.ok) return undefined;
      const p7 = r7.data;
      if (!p7) return null;
      const ps = nettoyerPseudo(p7.pseudo || "").trim();
      // pseudo repris s'il est à lui dans SMOUT, ou réservé par personne (pseudos choisis avant que SMOUT ne les réserve)
      const [rp, ra, rd] = await Promise.all([
        ps && ps !== "ANONYME" ? FB.req("GET", `/v7/pseudos/${encodeURIComponent(ps)}`) : { ok: true, data: "?" },
        FB.req("GET", `/v7/amis/${FB.uid}`), FB.req("GET", `/v7/amis_demandes/${FB.uid}`)]);
      if (!rp.ok || !ra.ok || !rd.ok) return undefined;
      const pr = {};
      if ((!rp.data || rp.data === FB.uid) && await FB.ok("PUT", `pseudos/${encodeURIComponent(ps)}`, FB.uid)) {
        pr.pseudo = ps; majS({ pseudo: ps, pseudo_reserve: ps });
      }
      if (p7.code && await FB.ok("PUT", `codes_amis/${p7.code}`, FB.uid)) pr.code = p7.code;
      if (typeof p7.cree === "number") pr.cree = p7.cree;
      await Promise.all(Object.keys(ra.data || {}).map(u => FB.ok("PUT", `amis/${FB.uid}/${u}`, true)));
      await Promise.all(Object.entries(rd.data || {}).filter(([, x]) => x && x.pseudo && typeof x.t === "number").map(([u, x]) => FB.ok("PUT", `amis_demandes/${FB.uid}/${u}`, { pseudo: String(x.pseudo).slice(0, 30), t: x.t })));
      await FB.ok("PATCH", `profils/${FB.uid}`, Object.assign({ pseudo: pr.pseudo || pseudo(), vu: SV }, pr.code ? { code: pr.code } : {}, pr.cree ? { cree: pr.cree } : { cree: SV }));
      return pr;
    },
    async tic() {  // signe de vie (toutes les 30 s), relevé des demandes (toutes les 10 s), envoi de l'avancement s'il a changé
      if (!Compte.email()) { if (this.code) this.reinitialiser(); return; }
      if (!FB.uid && !(await FB.jeton())) return;
      if (!this.code || this.uidCode !== FB.uid) await this.assurerProfil();
      else if (this.n++ % 3 === 0) FB.ok("PATCH", `profils/${FB.uid}`, Object.assign({ pseudo: pseudo(), vu: SV, jeu: (Socle.jeu || {}).id || "" }, this.champsJeu()));
      if (!Socle.enJeu) Compte.pousser();
      await this.relever(); this.ecouter();
    },
    async relever() {
      this.demandes = await FB.get(`amis_demandes/${FB.uid}`) || {};
      if (Socle.Salons && Socle.jeu && Socle.jeu.multi) this.invitations = await Socle.Salons.lireInvitations();   // invitations à un salon (module Salons)
      this.signaler();
    },
    async ecouter() {  // flux Firebase : une demande ou une invitation s'affiche aussitôt (le relevé toutes les 10 s reste en secours)
      if (this.flux && this.uidFlux === FB.uid) return;
      this.couper(); if (!window.EventSource || !Compte.email()) return;
      const t = await FB.jeton(); if (!t || this.flux) return;
      this.uidFlux = FB.uid;
      const chemins = [`amis_demandes/${FB.uid}`]; if (Socle.jeu && Socle.jeu.multi) chemins.push(`/${Socle.jeu.id}/invitations/${FB.uid}`);
      const vite = () => { clearTimeout(this.attente); this.attente = setTimeout(() => this.relever(), 150); };
      this.flux = chemins.map(c => {
        const es = new EventSource(FB.url(c, t));
        es.addEventListener("put", vite); es.addEventListener("patch", vite);
        es.addEventListener("cancel", () => this.couper()); es.addEventListener("auth_revoked", () => this.couper());
        es.onerror = () => this.couper();
        return es;
      });
    },
    couper() { for (const e of [].concat(this.flux || [])) e.close(); this.flux = null; },
    demarrer() { if (!this.minuteur) { this.minuteur = setInterval(() => this.tic(), 10000); this.tic(); } },
    async ajouter(codeBrut) {
      const code = String(codeBrut || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code.length !== 6) return "Un code ami fait 6 caractères.";
      // ou ancien code de SMOUT d'un joueur qui n'a pas encore ouvert un jeu à jour (comme SMOUT)
      const uid = await FB.get(`codes_amis/${code}`) || await FB.get(`/v7/codes_amis/${code}`);
      if (!uid) return "Aucun joueur avec ce code.";
      if (uid === FB.uid) return "C'est ton propre code.";
      return this.demander(uid);
    },
    // déjà amis → refusé ; il m'avait déjà demandé → on devient amis ; demande déjà envoyée → pas de doublon.
    // Renvoie null (demande envoyée), un message commençant par « ✓ » (réussite) ou un message d'erreur.
    async demander(uid) {
      if (!uid || uid === FB.uid) return "C'est toi.";
      const [deja, recue, envoyee] = await Promise.all([FB.get(`amis/${FB.uid}/${uid}`), FB.get(`amis_demandes/${FB.uid}/${uid}`), FB.get(`amis_demandes/${uid}/${FB.uid}`)]);
      if (deja) { this.liste[uid] = true; return "Vous êtes déjà amis."; }
      if (recue) { await this.accepter(uid); return "✓ Vous êtes maintenant amis"; }
      if (envoyee) return "Demande déjà envoyée : elle attend sa réponse.";
      if (!(await FB.ok("PUT", `amis_demandes/${uid}/${FB.uid}`, { pseudo: pseudo(), t: SV }))) return PAS_DE_RESEAU;
      return null;
    },
    async accepter(de) {
      await FB.ok("PUT", `amis/${FB.uid}/${de}`, true); await FB.ok("PUT", `amis/${de}/${FB.uid}`, true);
      await FB.ok("DELETE", `amis_demandes/${FB.uid}/${de}`); delete this.demandes[de]; this.liste[de] = true; this.signaler();
    },
    async refuser(de) { await FB.ok("DELETE", `amis_demandes/${FB.uid}/${de}`); delete this.demandes[de]; this.signaler(); },
    async retirer(ami) { await FB.ok("DELETE", `amis/${FB.uid}/${ami}`); await FB.ok("DELETE", `amis/${ami}/${FB.uid}`); delete this.liste[ami]; this.signaler(); },
    async charger() {
      this.liste = await FB.get(`amis/${FB.uid}`) || {};
      const ids = Object.keys(this.liste), pr = await Promise.all(ids.map(u => FB.get(`profils/${u}`)));
      // ami qui ne joue encore qu'à SMOUT (pas de profil dans le socle) : son profil de SMOUT (pseudo, dernière visite)
      const v7 = await Promise.all(ids.map((u, i) => pr[i] ? null : FB.get(`/v7/profils/${u}`)));
      ids.forEach((u, i) => this.profils[u] = pr[i] || (v7[i] ? { pseudo: v7[i].pseudo, vu: v7[i].vu, jeu: "smout" } : {}));
    },
    statut(p) {  // [texte, classe de la pastille, en ligne ?] ; le jeu peut fournir le sien (jeu.amis.statut(profil)), avant le statut commun
      const a = this.options();
      if (a && a.statut) { try { const x = a.statut(p || {}); if (Array.isArray(x) && x.length) return x; } catch (e) {} }
      const age = FB.maintenant() * 1000 - ((p || {}).vu || 0);
      if (age < 75000) return [p.jeu && Socle.NOMS_JEUX[p.jeu] ? `Joue à ${Socle.NOMS_JEUX[p.jeu]}` : "En ligne", "on", true];
      const j = Math.floor(age / 86400000), hh = Math.floor(age / 3600000), mn = Math.max(1, Math.floor(age / 60000));
      return [(p && p.vu) ? `Hors ligne · il y a ${j ? j + " j" : hh ? hh + " h" : mn + " min"}` : "Hors ligne", "off", false];
    },
    nbNotifications() {  // demandes d'amis reçues + ce que le jeu ajoute (jeu.amis.notifications() : ex. invitations reçues)
      if (!this.actif()) return 0;
      const a = this.options(); let n = 0;
      if (a && a.notifications) { try { n = Number(a.notifications()) || 0; } catch (e) {} }
      return Object.keys(this.demandes).length + n;
    },
  };

  Socle.Compte.PAS_DE_RESEAU = PAS_DE_RESEAU;
})();
