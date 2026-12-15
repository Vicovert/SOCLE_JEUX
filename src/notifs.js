/* Socle — vraies notifications (Web Push), même appli fermée : demande d'ami, ami accepté, invitation dans un salon,
   rappel quotidien d'un jeu (s'il en déclare un). Repris de SMOUT (10.0 à 11.17), commun aux jeux.
   Un jeu les active avec Socle.demarrer({ notifications: { rappel?: { nom, defaut? }, ouvrir?(page) } }) (ou notifications: true),
   et charge socle/sw_notifs.js dans son service worker (importScripts).
   L'appareil s'abonne pour ce jeu (/socle/push/<uid>/abos/<id> = { e, k, a, t, j: jeu, d: appareil }) ; après une demande d'ami,
   une acceptation ou une invitation, l'expéditeur prévient le serveur (Socle.Notifs.URL, serveur/notifs), qui vérifie l'événement
   dans la base avant d'envoyer. Préférences du compte, communes aux jeux : /socle/push/<uid>/prefs (rappel_<jeu> pour le rappel d'un jeu).
   Une seule notification par appareil pour les amis (celle du jeu utilisé en dernier), les invitations vont au jeu du salon. */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
const { h, bouton, superposition, informer, interrupteur, ligneReglage, groupeReglages, svg } = Socle.dom;
const SV = { ".sv": "timestamp" }, PAS_DE_RESEAU = "Connexion au serveur impossible. Vérifie ta connexion internet.";
const FB = () => Socle.FB, Compte = () => Socle.Compte;
const cfg = () => Socle.configJeu("socle_notifs");   // réglages de l'appareil, communs aux jeux du même site (même localStorage)
const jeu = () => (Socle.jeu && Socle.jeu.notifications) ? Socle.jeu : null;
const opts = () => { const n = jeu() && jeu().notifications; return n && typeof n === "object" ? n : {}; };
const PREFS = { ami: true, accepte: true, invitation: true, heure: 19 };
async function fetchLimite(url, o = {}, ms = 12000) {
  const ac = new AbortController(), m = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, Object.assign({}, o, { signal: ac.signal })); } finally { clearTimeout(m); }
}

const Notifs = Socle.Notifs = {
  // adresse du serveur ; en mode test (?test=1), aucun appel sauf adresse donnée (?notifs=<url>) : les robots ne préviennent personne
  URL: (q => q.get("notifs") || (q.get("test") === "1" ? "" : "https://socle-notifs.vicdosreis.workers.dev"))(new URLSearchParams(location.search)),
  actif() { return !!jeu() && !!Socle.Compte; },
  possible() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext; },
  iosNavigateur() { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches; },
  bloquees() { return "Notification" in window && Notification.permission === "denied"; },
  id(e) { let x = 0; for (const c of e) x = (x * 31 + c.charCodeAt(0)) >>> 0; return "a" + x.toString(36) + e.length.toString(36); },
  // identifiant de l'appareil (même valeur pour tous les jeux du site) : une seule notification d'ami par appareil
  appareil() { let a = cfg().lire().appareil; if (!a) { a = "p" + Math.random().toString(36).slice(2, 12); cfg().maj({ appareil: a }); } return a; },
  cle(k) { return `${k}_${jeu().id}`; },   // réglage de l'appareil propre au jeu (abonnement voulu, abonnement enregistré…)
  async abonnement() {
    try { const r = await navigator.serviceWorker.getRegistration(); return r ? await r.pushManager.getSubscription() : null; } catch (e) { return null; }
  },
  async actives() { return this.possible() && Notification.permission === "granted" && !!(await this.abonnement()); },
  async activer() {  // renvoie null (activées) ou un message d'erreur
    try {
      if (await Notification.requestPermission() !== "granted") return "Notifications refusées : autorise-les pour ce site dans les réglages du navigateur.";
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8000))]);
      if (!reg) return "Le jeu n'est pas encore installé sur cet appareil : recharge la page puis réessaie.";
      if (!(await this.abonner(reg))) return PAS_DE_RESEAU;
      cfg().maj({ [this.cle("voulues")]: true }); return null;
    } catch (e) { return "Impossible d'activer les notifications sur cet appareil."; }
  },
  // abonnement de l'appareil (le même s'il existe déjà) enregistré dans la base : true si c'est fait
  async abonner(reg, neuf = false) {
    let abo = await reg.pushManager.getSubscription();
    if (abo && neuf) { try { await abo.unsubscribe(); } catch (e) {} abo = null; }  // abonnement mort (refusé par le service de notifications)
    if (!abo) {
      const cle = (await (await fetchLimite(`${this.URL}/cle`)).json()).cle;
      const brut = atob(cle.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - cle.length % 4) % 4));
      abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(brut, c => c.charCodeAt(0)) });
    }
    const j = abo.toJSON(), id = this.id(j.endpoint);
    const ok = await FB().ok("PUT", `push/${FB().uid}/abos/${id}`, { e: j.endpoint, k: j.keys.p256dh, a: j.keys.auth, j: jeu().id, d: this.appareil(), t: SV });
    if (ok) cfg().maj({ [this.cle("abo")]: id });  // abonnement enregistré par cet appareil pour ce jeu
    return ok;
  },
  // le serveur efface un abonnement que le service de notifications refuse (410) : si c'est celui de cet appareil, on en prend un neuf
  async mort(reg) {
    const abo = await reg.pushManager.getSubscription(); if (!abo) return false;
    const id = this.id(abo.toJSON().endpoint); if (cfg().lire()[this.cle("abo")] !== id) return false;
    const r = await FB().req("GET", `push/${FB().uid}/abos/${id}`); return !!r.ok && r.data === null;
  },
  /* notifications activées sur cet appareil mais abonnement perdu ou effacé par le serveur : on se réabonne sans rien demander,
     au lancement puis au premier geste si le navigateur l'exige. Réenregistrer l'abonnement met aussi à jour « le jeu utilisé en dernier ». */
  async reparer(quand = "lancement") {
    if (!this.actif() || !this.URL || this.enReparation || !this.possible() || !Compte().email()) return;
    const perm = Notification.permission, voulues = cfg().lire()[this.cle("voulues")];
    if (perm !== "granted" || voulues === false) { if (quand === "lancement") this.noter(voulues === false ? "coupees" : "perm"); return; }
    this.enReparation = true; let etape = "jeton", avant = "?";
    try {
      if (!FB().uid) await FB().jeton();
      etape = "sw"; const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8000))]);
      if (!reg) throw new Error("service worker pas prêt");
      etape = "lecture"; const abo = await reg.pushManager.getSubscription(), mort = abo ? await this.mort(reg) : false;
      avant = !abo ? "absent" : mort ? "mort" : "present";
      etape = "abonner"; if (!(await this.abonner(reg, mort))) throw new Error("enregistrement refusé ou réseau");
      this.repare = true; if (avant !== "present" || quand === "lancement") this.noter(`ok:${quand}`, avant);
      return;
    } catch (e) { this.noter(`echec:${etape}:${quand}`, avant, String((e && e.message) || e)); } finally { this.enReparation = false; }
    if (!this.geste) { this.geste = true; document.addEventListener("pointerdown", () => { if (!this.repare) this.reparer("geste"); }, { once: true }); }
  },
  // relevé de l'état des notifications de cet appareil (diagnostic) : autorisation, abonnement trouvé, étape réussie ou ratée
  noter(etape, abo, err) {
    if (!FB().uid || !Compte().email()) return;
    const d = { t: SV, v: String((Socle.jeu && Socle.jeu.version) || "?").slice(0, 10), j: jeu().id, perm: String(("Notification" in window && Notification.permission) || "?").slice(0, 10), etape: String(etape).slice(0, 30) };
    if (abo) d.abo = String(abo).slice(0, 12); if (err) d.err = String(err).slice(0, 120);
    FB().ok("PUT", `push/${FB().uid}/diag/${this.appareil()}${jeu().id}`.slice(0, 200), d);
  },
  /* invitation à activer les notifications (accueil, une fois par lancement, au plus tous les 7 jours) : la fenêtre mène aux Réglages ;
     « Ne plus me demander » la supprime pour de bon. Pas pour qui les a coupées lui-même, ni si le navigateur les bloque. */
  async inviter() {
    if (!this.actif() || this.invitee || !Socle.enAccueil || !Compte().email() || document.querySelector(".voile:not(.cache)")) return;
    if (/[?&]test=1/.test(location.search) && !/[?&]invite=1/.test(location.search)) return;  // les robots de test ne sont pas dérangés
    const c = cfg().lire(); if (c[this.cle("invite_non")] || c[this.cle("voulues")] === false || Date.now() - (Number(c[this.cle("invite_t")]) || 0) < 7 * 864e5) return;
    if (!(this.possible() || this.iosNavigateur()) || this.bloquees() || await this.actives()) return;
    if (!Socle.enAccueil || document.querySelector(".voile:not(.cache)")) return;
    this.invitee = true; cfg().maj({ [this.cle("invite_t")]: Date.now() });
    let jamais = false;
    const v = await new Promise(fin => {
      const fermer = x => { o.remove(); fin(x); };
      const o = superposition(h("div.col.dialogue", {}, h("div.titre", { style: { fontSize: "25px" } }, "Activer les notifications ?"),
        h("div.t2", { style: { margin: "6px 0 14px" } }, opts().rappel ? `Reçois une alerte pour ${opts().rappel.alerte || "le rappel du jour"}, les invitations et les demandes d'amis.` : "Reçois une alerte pour les invitations et les demandes d'amis."),
        ligneReglage("cloche", "Ne plus me demander", interrupteur(false, x => { jamais = x; })),
        h("div.ligne", { style: { gap: "10px", justifyContent: "flex-end", flexWrap: "wrap", marginTop: "16px" } },
          bouton("Plus tard", () => fermer(false), { variante: "discret", largeur: 130 }), bouton("Activer", () => fermer(true), { largeur: 130 }))), 480);
      Socle.dom.ajouterNettoyage(() => fermer(false)); o.montrer();
    });
    if (jamais) cfg().maj({ [this.cle("invite_non")]: true });
    if (v) Socle.reglages();
  },
  async desactiver() {
    cfg().maj({ [this.cle("voulues")]: false });
    const a = await this.abonnement(); if (!a) return;
    await FB().ok("DELETE", `push/${FB().uid}/abos/${this.id(a.endpoint)}`); try { await a.unsubscribe(); } catch (e) {}
  },
  prefsDefaut() { const p = Object.assign({}, PREFS); if (opts().rappel) p[this.cle("rappel")] = opts().rappel.defaut !== false; return p; },
  async lirePrefs() { return Object.assign(this.prefsDefaut(), Compte().email() ? await FB().get(`push/${FB().uid}/prefs`) || {} : {}); },
  enregistrerPrefs(p) {
    let fuseau = "Europe/Paris"; try { fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || fuseau; } catch (e) {}
    const d = {}; for (const [k, v] of Object.entries(p)) if (typeof v === "boolean" && /^[a-z0-9_]{2,30}$/.test(k)) d[k] = v;
    return FB().ok("PATCH", `push/${FB().uid}/prefs`, Object.assign(d, { heure: p.heure, fuseau: fuseau.slice(0, 60) }));  // PATCH : les préférences des autres jeux restent
  },
  // l'expéditeur prévient le serveur (sans attendre : le jeu continue même s'il ne répond pas)
  async envoyer(type, cible, code) {
    if (!this.actif() || !this.URL || !Compte().email() || !cible) return;
    try { const t = await FB().jeton(); if (t) fetch(`${this.URL}/notifier`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ type, cible, jeu: jeu().id, code: code ? String(code) : undefined }) }).catch(() => {}); } catch (e) {}
  },
  async tester() {  // { delai } (secondes avant la notification) ou { erreur }
    try {
      if (!this.URL) return { erreur: "Serveur de notifications absent (mode test)." };
      if (!(await this.abonnement())) return { erreur: "Cet appareil n'est pas abonné : coupe puis réactive l'interrupteur." };
      await this.reparer("test"); const t = await FB().jeton(); if (!t) return { erreur: PAS_DE_RESEAU };
      const r = await fetchLimite(`${this.URL}/tester`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ jeu: jeu().id }) }), j = await r.json().catch(() => ({}));
      if (r.ok) return { delai: Number(j.delai) || 20 };
      return { erreur: j.erreur === "trop_vite" ? "Attends quelques secondes avant de retester." : j.erreur === "aucun_abonnement" ? "Le serveur n'a aucun abonnement pour cet appareil : coupe puis réactive l'interrupteur." : "Le serveur de notifications ne répond pas." };
    } catch (e) { return { erreur: PAS_DE_RESEAU }; }
  },
  // rappel quotidien d'un jeu : le jeu dit qu'il a été joué aujourd'hui (date AAAA-MM-JJ, série de jours) → pas de rappel ce jour-là
  publierJoue(date, serie = 0) {
    if (!this.actif() || !Compte().email() || !FB().uid || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return Promise.resolve(false);
    return FB().ok("PUT", `push/${FB().uid}/joue/${jeu().id}`, { date, serie: Math.max(0, Number(serie) || 0) });
  },
  // notification touchée : ouvre la bonne page (sauf en pleine partie)
  ouvrir(lien) {
    const q = new URLSearchParams(String(lien || "").replace(/^.*\?/, "")), salon = q.get("salon"), page = q.get("ouvrir");
    if (Socle.enJeu || !(salon || page)) return;
    if (salon && /^[0-9A-Z]{3,10}$/.test(salon)) { if (Compte().email() && Socle.Salons) Socle.Salons.entrerParCode(salon, true); }
    else if (page === "amis" && Socle.panneauProfil) Socle.panneauProfil("amis");
    else if (opts().ouvrir) opts().ouvrir(page);
  },

  /* ---- section « Notifications » de la page Réglages (comme SMOUT) : cet appareil (interrupteur, test), me prévenir pour… */
  section() {
    const page = [];
    if (!Compte().email()) {
      return groupeReglages("Notifications", ligneReglage("cloche", "Notifications", h("button.rg-puce", { type: "button", onclick: () => Socle.panneauProfil && Socle.panneauProfil("profil") }, "Créer un compte"), { desc: "Avec un compte seulement" }));
    }
    const appareil = h("div.rg-carte"), tPrev = h("div.rg-gt", {}, "Me prévenir pour"), prevenir = h("div.rg-carte");
    page.push(h("div.rg-gt", {}, "Cet appareil"), appareil, tPrev, prevenir);
    const griser = g => [tPrev, prevenir].forEach(x => { x.classList.toggle("grise", g); x.setAttribute("aria-disabled", String(g)); });
    // notification de test envoyée par le serveur après un délai : on peut fermer l'appli pour voir si elle arrive « appli fermée »
    const ligneTest = () => {
      const d = h("div.rg-d", {}, "Une notification arrive dans quelques secondes : tu peux fermer l'appli"), b = bouton("Tester", async () => {
        b.disabled = true; d.textContent = "Envoi de la demande…";
        const r = await this.tester();
        if (r.erreur) { d.textContent = r.erreur; b.disabled = false; return; }
        let reste = r.delai; d.textContent = `Notification dans ${reste} s… tu peux fermer l'appli`;
        const tic = setInterval(() => { reste--; if (!document.body.contains(d)) return clearInterval(tic);
          if (reste > 0) d.textContent = `Notification dans ${reste} s… tu peux fermer l'appli`; else { clearInterval(tic); d.textContent = `Envoyée. Si rien n'est arrivé : vérifie que les notifications ne sont pas bloquées pour ${Socle.jeu.nom} sur ce téléphone.`; b.disabled = false; } }, 1000);
      }, { variante: "discret", largeur: 100 });
      return ligneReglage("cloche", "Test", b, { desc: d });
    };
    const dessinerAppareil = async () => {
      const raison = !this.possible() ? (this.iosNavigateur() ? `Sur iPhone : ajoute ${Socle.jeu.nom} à l'écran d'accueil (Partager → « Sur l'écran d'accueil »)` : "Ce navigateur ne les reçoit pas")
        : this.bloquees() ? "Bloquées : autorise-les pour ce site dans les réglages du navigateur" : null;
      if (raison) { griser(true); return appareil.replaceChildren(ligneReglage("cloche", "Notifications", h("span"), { desc: raison })); }
      const on = await this.actives(); griser(!on);
      appareil.replaceChildren(ligneReglage("cloche", "Notifications", interrupteur(on, async v => {
        const err = v ? await this.activer() : (await this.desactiver(), null);
        if (err) informer(err, "Notifications"); dessinerAppareil();
      })), ...(on ? [ligneTest()] : []));
    };
    dessinerAppareil();
    // les choix s'affichent aussitôt (valeurs par défaut) puis se mettent à jour quand la base répond
    let touche = false;
    const types = [["ami", "Demandes d'ami", "amis"], ["invitation", "Invitations à une partie", "enveloppe"], ["accepte", "Ami accepté", "ami_ok"]];
    if (opts().rappel) types.push([this.cle("rappel"), opts().rappel.nom || "Rappel du jour", "calendrier"]);
    const dessinerPrefs = p => {
      p.heure = Math.max(8, Math.min(22, Math.round(Number(p.heure) || 19)));
      let attente = null; const sauver = () => { touche = true; clearTimeout(attente); attente = setTimeout(() => this.enregistrerPrefs(p), 300); };
      prevenir.replaceChildren(...types.map(([k, t, ic]) => ligneReglage(ic, t, interrupteur(p[k] !== false, v => { p[k] = v; sauver(); }))),
        ...(opts().rappel ? [ligneReglage("horloge", "Heure du rappel", choixHeure(p.heure, v => { p.heure = v; sauver(); }))] : []));
    };
    dessinerPrefs(this.prefsDefaut());
    this.lirePrefs().then(p => { if (!touche && document.body.contains(prevenir)) dessinerPrefs(p); }).catch(() => {});
    return page;
  },
};
function choixHeure(valeur, onchange) {  // heure du rappel : petit menu « 19 h ▾ »
  const s = h("select", { "aria-label": "Heure du rappel", onchange: () => onchange(Number(s.value)) });
  for (let n = 8; n <= 22; n++) s.append(h("option", { value: String(n) }, `${n} h`));
  s.value = String(valeur); return h("label.rg-heure", {}, s, h("span", { html: svg("chevron", 14) }));
}

// démarrage (appelé par Socle.demarrer / Socle.brancher) : abonnement réparé, invitation à les activer, notification touchée
Notifs.demarrer = function () {
  if (!this.actif() || this.demarre) return; this.demarre = true;
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.socle === "ouvrir") this.ouvrir(e.data.lien); });
  setTimeout(() => this.reparer(), 2500); setTimeout(() => this.inviter(), 4000);
  // jeu ouvert par une notification touchée (appli fermée) : adresse ?salon=CODE ou ?ouvrir=page
  const q = new URLSearchParams(location.search), lien = q.get("salon") ? `?salon=${q.get("salon")}` : q.get("ouvrir") ? `?ouvrir=${q.get("ouvrir")}` : "";
  if (lien) { q.delete("salon"); q.delete("ouvrir"); try { history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "")); } catch (e) {}
    setTimeout(() => this.ouvrir(lien), 1200); }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !this.repare) this.reparer("retour"); });
  // demande d'ami et acceptation : l'ami est prévenu
  const A = Socle.Amis; if (A && !A.avecNotifs) {
    A.avecNotifs = true; const demander = A.demander, accepter = A.accepter;
    A.demander = async function (uid) { const r = await demander.call(this, uid); if (r === null) Notifs.envoyer("ami", uid); return r; };
    A.accepter = async function (de) { await accepter.call(this, de); Notifs.envoyer("accepte", de); };
  }
};
})();
