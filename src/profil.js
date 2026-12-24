/* Socle — écrans du compte, repris de SMOUT : avatar de l'accueil (pastille des demandes d'amis), panneau sur le côté
   (onglets Amis et Profil), fenêtre « Mon compte » (se connecter, créer un compte, mot de passe oublié),
   choix obligatoire du pseudo pour un compte qui n'en a pas, bandeau d'une demande d'ami reçue. */
"use strict";
var Socle = globalThis.Socle = globalThis.Socle || {};
(function () {
const { h, svg, icone, bouton, superposition, confirmer, ajouterNettoyage, remplacer } = Socle.dom;
const { Compte, Amis, Pseudos, FB } = Socle;
const capitaliser = s => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
const COULEURS_AVATAR = ["#F5B83D", "#8FB3FF", "#7ED6A8", "#F2A1C5", "#C4A7FF", "#FFB38A"];

// couleurs des avatars tirées du thème (6 teintes, la 1re = couleur principale du thème), comme SMOUT
function couleurAvatar(index) {
  const P = Socle.P, m = Socle.couleurs.melanger;
  if (!P.accent) return COULEURS_AVATAR[index % 6];
  return [P.accent, P.bien, P.succes, m(P.mal, P.texte, 0.35), m(P.bien, P.fond, 0.35), m(P.succes, P.texte, 0.4)][((index % 6) + 6) % 6];
}
function avatar(nom, taille = 44, index = 0, onclick = null) {
  const c = couleurAvatar(index);
  return h("div.avatar", { onclick, style: { width: taille + "px", height: taille + "px", background: c, color: Socle.couleurs.contraste(c), cursor: onclick ? "pointer" : null, fontSize: Math.round(taille * 0.42) + "px" } },
    (capitaliser(nom || "?") || "?").charAt(0));
}
Socle.avatar = avatar; Socle.capitaliser = capitaliser; Socle.couleurAvatar = couleurAvatar;

// avatar de l'accueil : ouvre le panneau ; pastille rouge = demandes d'amis reçues
Socle.boutonProfil = () => {
  const b = h("div.avatar-accueil.bouton-amis", {}, avatar(Socle.pseudo(), 46, 0, () => panneauProfil()), (Socle.jeu && typeof Socle.jeu.serie === "function" && Socle.jeu.serie() > 0) ? h("span.flamme.sur-avatar", {}, "🔥 " + Socle.jeu.serie()) : null, h("span.badge.cache"));   // jeu.serie() : série de jours en cours (pastille comme SMOUT)
  b.firstChild.setAttribute("role", "button"); b.firstChild.setAttribute("aria-label", "Profil et amis");
  setTimeout(majPastille, 0); return b;
};
// puce « pseudo + crayon » (écran Multijoueur, comme SMOUT) : ouvre le panneau profil + amis, puis revient à l'écran `retour`
Socle.pucePseudo = retour => {
  const nom = Socle.pseudo();
  const b = h("button.puce-pseudo.bouton-amis", { type: "button", title: "Profil et amis", onclick: () => panneauProfil("amis", retour) },
    nom ? avatar(nom, 30, 0) : null, h("span", {}, nom ? capitaliser(nom) : "Choisir un pseudo"), h("span.crayon", { html: svg("crayon", 16) }), h("span.badge.cache"));
  setTimeout(majPastille, 0); return b;
};
function majPastille() {
  const n = Amis.nbNotifications();
  document.querySelectorAll(".bouton-amis .badge").forEach(b => { b.textContent = String(n); b.classList.toggle("cache", !n); });
  majBandeau();
}
Amis.surChangement(majPastille);

// compte sans pseudo : on demande d'en choisir un, libre, avant de continuer ; force : même sans compte (multijoueur), puis apres()
function exigerPseudo(force = false, apres = null) {
  if (force !== true) { force = false; apres = null; }
  if ((!force && !Compte.email()) || !Socle.pseudoAnonyme() || (!force && Socle.enJeu) || document.querySelector(".voile:not(.cache) .pseudo-oblig")) return;
  const ch = h("input.champ.mono", { maxlength: 10, autocomplete: "nickname", style: { width: "100%", fontSize: "18px", height: "48px" } });
  const msg = h("div.gras", { style: { fontSize: "14px", minHeight: "20px", color: "var(--danger)" } });
  ch.addEventListener("input", () => { const x = Socle.nettoyerPseudo(ch.value); if (x !== ch.value) ch.value = x; msg.textContent = ""; });
  let o;
  const valider = async () => {
    const t = Socle.nettoyerPseudo(ch.value).trim();
    if (!t || t === "ANONYME") { msg.textContent = "Choisis un pseudo."; return; }
    b.disabled = true; msg.style.color = "var(--texte2)"; msg.textContent = "Vérification…";
    const err = await Pseudos.reserver(t); b.disabled = false;
    if (err) { msg.style.color = "var(--danger)"; msg.textContent = err; return; }
    o.remove(); Amis.assurerProfil(); if (apres) apres(); else if (Socle.enAccueil) Socle.accueil();
  };
  ch.addEventListener("keydown", e => e.key === "Enter" && valider());
  const b = bouton("Valider", valider, { largeur: 160 });
  o = superposition(h("div.col.pseudo-oblig", { style: { gap: "10px" } }, h("div.titre", { style: { fontSize: "26px" } }, "Choisis ton pseudo"),
    h("div.t2", {}, force ? "Il apparaît auprès des autres joueurs. Deux joueurs ne peuvent pas avoir le même." : "Il apparaît auprès de tes amis. Deux joueurs ne peuvent pas avoir le même."), ch, msg,
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "10px" } }, force ? bouton("Annuler", () => o.remove(), { variante: "discret", largeur: 120 }) : null, b)), 420);
  o.montrer(); ch.focus();
}
Socle.exigerPseudo = exigerPseudo;

// panneau sur le côté : amis (code ami, demandes reçues, liste) et profil (pseudo, compte)
function panneauProfil(onglet = "amis", apres = null) {
  document.querySelector(".tiroir-profil")?.remove(); document.querySelector(".bandeau-inv")?.remove();
  let ouvert = true;
  const fermer = () => { if (!ouvert) return; ouvert = false; v.remove(); clearInterval(minuteur); arreter(); if (apres) apres(); else if (Socle.enAccueil) Socle.accueil(); };
  const corps = h("div.ti-corps"), nomTete = h("div.nom"), sousTete = h("div.s");
  const tete = h("div.ti-tete", {}, avatar(Socle.pseudo(), 52, 0), h("div", { style: { minWidth: 0 } }, nomTete, sousTete), h("span.ti-x", {}, icone("fermer", fermer, false, "Fermer")));
  // toucher le haut du panneau (hors croix) ouvre ma fiche, la même que celle d'un joueur du classement, si le jeu fournit amis.ouvrir(uid) ; compte connecté seulement
  if (Amis.options().ouvrir && Socle.Compte.email && Socle.Compte.email()) {
    tete.style.cursor = "pointer";
    tete.addEventListener("click", e => { if (e.target.closest(".ti-x")) return; try { Amis.options().ouvrir(FB.uid, { pseudo: Socle.pseudo() }, { fermer, rafraichir: () => {} }); } catch (err) {} });
  }
  const majTete = () => { nomTete.textContent = capitaliser(Socle.pseudo()); tete.firstChild.replaceWith(avatar(Socle.pseudo(), 52, 0)); };
  const badge = h("span.bd.cache");
  const bProfil = h("button.ti-onglet", { onclick: () => montrer("profil") }, "Profil"), bAmis = h("button.ti-onglet", { onclick: () => montrer("amis") }, "Amis", badge);
  const v = h("div.voile.tiroir-profil", { onclick: e => { if (e.target === v) fermer(); } }, h("div.ti", {}, tete, h("div.ti-onglets", {}, bAmis, bProfil), corps));
  v.fermer = fermer;   // retour du téléphone
  document.body.append(v); ajouterNettoyage(() => { ouvert = false; v.remove(); clearInterval(minuteur); arreter(); });
  nomTete.textContent = capitaliser(Socle.pseudo());
  if (Compte.email() && FB.uid) FB.get(`profils/${FB.uid}`).then(pr => { const c = pr && pr.cree; if (c && ouvert) sousTete.textContent = "Joueur depuis " + new Date(c).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); }).catch(() => {});
  const majBadge = () => { const n = Amis.nbNotifications(); badge.textContent = String(n); badge.classList.toggle("cache", !n); };
  let dessinerAmis = null;
  const arreter = Amis.surChangement(() => { majBadge(); });
  function montrer(o) {
    onglet = o; bProfil.classList.toggle("on", o === "profil"); bAmis.classList.toggle("on", o === "amis"); majBadge(); dessinerAmis = null;
    corps.replaceChildren(...(o === "profil" ? contenuProfil() : contenuAmis()).filter(Boolean));
  }
  function contenuProfil() {
    const ch = h("input.champ.mono", { maxlength: 10, style: { flex: 1, minWidth: 0, height: "48px" }, value: Socle.nettoyerPseudo(Socle.session.lire().pseudo) });
    const bulle = h("div.bulle-pseudo.cache");
    const dire = (t, ok) => { bulle.textContent = t; bulle.classList.toggle("ok", !!ok); bulle.classList.remove("cache"); clearTimeout(dire.t); dire.t = setTimeout(() => bulle.classList.add("cache"), ok ? 1600 : 3500); };
    const enregistrer = async () => {
      const t = Socle.nettoyerPseudo(ch.value).trim(); if (!t) return dire("Choisis un pseudo.");
      if (t === Socle.pseudo() && Socle.session.lire().pseudo_reserve === t) return dire("Enregistré ✓", true);
      bEnr.disabled = true; const err = await Pseudos.reserver(t); bEnr.disabled = false;
      if (err) return dire(err);
      majTete(); dire("Enregistré ✓", true);
    };
    ch.addEventListener("input", () => { const x = Socle.nettoyerPseudo(ch.value); if (x !== ch.value) ch.value = x; bulle.classList.add("cache"); });
    ch.addEventListener("keydown", e => e.key === "Enter" && enregistrer());
    const bEnr = h("button.btn-enr-pseudo", { onclick: enregistrer, title: "Enregistrer le pseudo", "aria-label": "Enregistrer le pseudo", html: svg("check", 22) });
    const s = Socle.session.lire(), em = s.compte_email;
    const compte = em
      ? [h("div.ligne", { style: { gap: "10px", alignItems: "center" } }, h("div", { style: { fontSize: "14px", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" } }, `Connecté : ${em}`),
          h("button.btn-deconnexion", { title: "Se déconnecter", "aria-label": "Se déconnecter", html: svg("deconnexion", 22),
            onclick: async () => { if (await confirmer("Se déconnecter ?", "Tu quittes le compte sur cet appareil. Ton avancement reste enregistré sur le compte.", "Se déconnecter")) { await Compte.deconnecter(); if (ouvert) { majTete(); montrer("profil"); } } } }))]
      : [s.compte_expire ? h("div.gras", { style: { color: "var(--danger)", fontSize: "14px" } }, "Ta session a expiré : reconnecte-toi.") : null,
         h("div.t2", { style: { fontSize: "12.5px" } }, "Crée un compte pour retrouver ton avancement sur tous tes appareils, et pour avoir des amis. C'est le même compte dans tous les jeux."),
         bouton("Se connecter ou créer un compte", () => { fermer(); ouvrirCompte(apres || Socle.accueil); }, { variante: "secondaire", largeur: 290, hauteur: 42 })];
    return [h("div.ti-sect", {}, "Pseudo"), h("div.zone-pseudo", {}, h("div.ligne", { style: { gap: "8px" } }, ch, bEnr), bulle), h("div.ti-sect", {}, "Compte"), ...compte];
  }
  function contenuAmis() {
    if (!Compte.email()) return [h("div.titre", { style: { fontSize: "20px", marginTop: "6px" } }, "Crée un compte pour avoir des amis"),
      h("div.t2", { style: { fontSize: "13px" } }, "Les amis suivent ton compte : tu les retrouves sur tous tes appareils et dans tous les jeux."),
      bouton("Se connecter ou créer un compte", () => { fermer(); ouvrirCompte(apres || Socle.accueil); }, { largeur: 290, hauteur: 42 })];
    const lblCode = h("div.c", {}, Amis.code || "······"), champ = h("input.champ.mono", { placeholder: "CODE AMI", maxlength: 6, style: { flex: 1, minWidth: 0, height: "44px" } });
    const msg = h("div.gras", { style: { minHeight: "18px", fontSize: "13px" } }), zoneJeu = h("div.col.zone-jeu", { style: { gap: "4px" } }), zoneDem = h("div.col", { style: { gap: "4px" } }), zoneAmis = h("div.col", { style: { gap: "4px" } });
    champ.addEventListener("input", () => { champ.value = champ.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); });
    const ajouter = async () => { if (!champ.value) return; msg.style.color = "var(--danger)"; const e = await Amis.ajouter(champ.value);
      if (e && !e.startsWith("✓")) msg.textContent = e; else { msg.style.color = "var(--succes)"; msg.textContent = e ? e.slice(2) + " ✓" : "Demande envoyée ✓"; champ.value = ""; dessiner(); } };
    champ.addEventListener("keydown", e => e.key === "Enter" && ajouter());
    // options du jeu pour le panneau (Socle.demarrer/brancher({ amis: { statut, actions, ouvrir, sections, notifications, bandeau, profil } })) : toutes facultatives
    const ja = () => Amis.options();
    const apresNom = (u, p) => { if (!ja().nom) return null; try { return ja().nom(u, p, ctx()) || null; } catch (e) { return null; } };  // jeu.amis.nom(uid, profil, ctx) : élément après le nom
    const ctx = () => ({ fermer, rafraichir: () => dessinerAmis && dessinerAmis() });
    const ligne = (n, i, st, cls, act, ouvrir, apres) => {
      const av = avatar(n, 34, i, ouvrir), nom = h("div", { style: { minWidth: 0, cursor: ouvrir ? "pointer" : null }, onclick: ouvrir }, h("div.n", {}, capitaliser(n), apres || null), h("div.st", {}, h("span.pt." + cls), st));
      return h("div.ti-ami" + (ouvrir ? ".ouvrable" : ""), {}, av, nom, h("div.act", {}, ...[].concat(act || [])));
    };
    const agir = async action => { const e = await action; msg.style.color = "var(--danger)"; msg.textContent = typeof e === "string" ? e : ""; dessiner(); };   // accepter, refuser, retirer
    async function dessiner() {
      if (!Amis.code) await Amis.assurerProfil(); lblCode.textContent = Amis.code || "······";
      const lus = await Amis.charger(); await Amis.relever();
      if (!ouvert || dessinerAmis !== dessiner) return;
      if (!lus && !Object.keys(Amis.liste).length) return remplacer(zoneAmis, h("div.ti-sect", {}, "Mes amis"), h("div.t2", { style: { fontSize: "13px" } }, Compte.PAS_DE_RESEAU));   // jamais lus : on ne dit pas « pas encore d'amis »
      if (ja().sections) { let x = []; try { x = [].concat(ja().sections(ctx()) || []).filter(Boolean); } catch (e) {} remplacer(zoneJeu, ...x); }
      const dem = Object.entries(Amis.demandes);
      remplacer(zoneDem, ...(dem.length ? [h("div.ti-sect", {}, `Demandes reçues (${dem.length})`), ...dem.map(([u, x], i) => ligne(x.pseudo || "?", i + 2, "veut être ton ami", "off",
        [bouton("Accepter", () => agir(Amis.accepter(u)), { largeur: 92 }), bouton("Refuser", () => agir(Amis.refuser(u)), { variante: "discret", largeur: 86 })], null, apresNom(u, x)))] : []));
      const ids = Object.keys(Amis.liste).sort((a, b) => Number(Amis.statut(Amis.profils[b])[2]) - Number(Amis.statut(Amis.profils[a])[2]));
      remplacer(zoneAmis, h("div.ti-sect", {}, `Mes amis (${ids.length})`), ...(ids.length ? ids.map((u, i) => { const p = Amis.profils[u] || {}, [st, cls] = Amis.statut(p);
        const act = h("button.lien.retirer-ami", { style: { color: "var(--texte2)", fontSize: "13px" }, onclick: async () => { if (await confirmer("Retirer cet ami ?", `${capitaliser(p.pseudo || "?")} ne sera plus dans ta liste (et toi plus dans la sienne).`, "Retirer")) agir(Amis.retirer(u)); } }, "Retirer");
        let plus = []; if (ja().actions) { try { plus = [].concat(ja().actions(u, p, ctx()) || []).filter(Boolean); } catch (e) {} }
        const ouvrir = ja().ouvrir ? () => { try { ja().ouvrir(u, p, ctx()); } catch (e) {} } : null;
        const remplace = plus.some(e => e.classList && e.classList.contains("remplace-retirer"));  // « Rejoindre » / « Inviter » du jeu à la place de « Retirer »
        return ligne(p.pseudo || "?", i, st, cls, remplace ? plus : [...plus, act], ouvrir, apresNom(u, p)); }) : [h("div.t2", { style: { fontSize: "13px" } }, "Pas encore d'amis : donne ton code ami ou entre celui d'un ami.")]));
    }
    dessinerAmis = dessiner; dessiner();
    return [h("div.ti-code.code-ami", {}, h("div", { style: { flex: 1 } }, h("div.ti-sect", { style: { margin: 0 } }, "Mon code ami"), lblCode),
        icone("copier", () => { navigator.clipboard?.writeText(Amis.code); msg.style.color = "var(--succes)"; msg.textContent = "Code copié ✓"; }, true, "Copier")),
      h("div.ligne.ecran-amis", { style: { gap: "8px" } }, champ, bouton("Ajouter", ajouter, { largeur: 96, hauteur: 44 })), msg, zoneJeu, zoneDem, zoneAmis];
  }
  const minuteur = setInterval(() => { if (ouvert && dessinerAmis) dessinerAmis(); }, 8000);
  montrer(onglet);
}
Socle.panneauProfil = panneauProfil;

// connexion à un compte existant, création d'un compte (le joueur de cet appareil y est rattaché) ou mot de passe oublié
function ouvrirCompte(apres) {
  if (typeof apres !== "function") apres = Socle.accueil;
  const champ = (type, auto) => h("input.champ", { type, autocomplete: auto, style: { width: "420px", maxWidth: "80vw", fontSize: "16px" } });
  const mail = champ("email", "email"), mdp = champ("password", "current-password");
  // pseudo choisi à la création du compte (unique) ; demandé seulement si le joueur n'en a pas encore
  const chPseudo = h("input.champ.mono", { maxlength: 10, autocomplete: "nickname", style: { width: "420px", maxWidth: "80vw", fontSize: "16px" } });
  chPseudo.addEventListener("input", () => { const x = Socle.nettoyerPseudo(chPseudo.value); if (x !== chPseudo.value) chPseudo.value = x; });
  const blocPseudo = h("div.col.cache", {}, h("div.t2.gras", { style: { fontSize: "14px", margin: "10px 0 2px" } }, "Pseudo (visible par tes amis)"), chPseudo);
  const montrerPseudo = v => { blocPseudo.classList.remove("cache"); if (v !== undefined) chPseudo.value = Socle.nettoyerPseudo(v); chPseudo.focus(); };
  let occupe = false;   // deux appuis, ou Entrée puis le bouton : une seule demande au serveur
  const seul = f => async (...a) => { if (occupe) return; occupe = true; try { await f(...a); } finally { occupe = false; } };
  const creer = seul(async () => {
    const p = Socle.nettoyerPseudo(blocPseudo.classList.contains("cache") ? Socle.pseudo() : chPseudo.value).trim();
    if (!p || p === "ANONYME") { montrerPseudo(""); return dire("Choisis ton pseudo : deux joueurs ne peuvent pas avoir le même."); }
    dire("Vérification du pseudo…", "var(--texte2)");
    const e = await Pseudos.reserver(p); if (e) { montrerPseudo(p); return dire(e); }
    await agir(Compte.creer);
  }), connecter = seul(() => agir(Compte.connecter));
  const msg = h("div.gras", { style: { fontSize: "14px", minHeight: "20px", marginTop: "6px", color: "var(--danger)" } });
  const dire = (t, c = "var(--danger)") => { msg.textContent = t; msg.style.color = c; };
  async function agir(action) {
    dire("Connexion…", "var(--texte2)");
    const err = await action.call(Compte, mail.value, mdp.value);
    if (err) return dire(err);
    o.cacher(); Socle.chargerTheme(); apres();
  }
  async function oublie() {
    if (!mail.value.includes("@")) return dire("Entre d'abord ton adresse e-mail.");
    const err = await Compte.reinitialiser(mail.value);
    dire(err || `Un e-mail pour choisir un nouveau mot de passe a été envoyé à ${mail.value.trim()}.`, err ? "var(--danger)" : "var(--succes)");
  }
  mdp.addEventListener("keydown", e => e.key === "Enter" && connecter());
  const lab = t => h("div.t2.gras", { style: { fontSize: "14px", margin: "10px 0 2px" } }, t);
  const o = superposition(h("div.col.fenetre-compte", {}, h("div.titre", { style: { fontSize: "28px" } }, "Mon compte"),
    h("div.t2", { style: { margin: "4px 0 6px" } }, "Le même compte sur ton téléphone, ta tablette et ton ordinateur, et dans tous les jeux : tu retrouves partout ton avancement et tes amis."),
    blocPseudo, lab("E-mail"), mail, lab("Mot de passe (6 caractères minimum)"), mdp, msg,
    h("button.lien", { style: { alignSelf: "flex-start", marginTop: "6px" }, onclick: oublie }, "Mot de passe oublié ?"),
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "8px", marginTop: "18px", flexWrap: "wrap" } },
      bouton("Annuler", () => o.cacher(), { variante: "discret", largeur: 110 }),
      bouton("Créer le compte", creer, { variante: "secondaire", largeur: 160 }),
      bouton("Se connecter", connecter, { largeur: 150 }))), 480);
  o.montrer(); mail.focus();
}
Socle.ouvrirCompte = ouvrirCompte;

// bandeau en haut de l'écran (sauf en pleine partie) : demande d'ami reçue
function majBandeau() {
  let b = document.querySelector(".bandeau-ami"); const fermer = () => { if (b) b.remove(); };
  if (Socle.enJeu || !Amis.actif() || document.querySelector(".tiroir-profil")) { document.querySelector(".bandeau-jeu")?.remove(); return fermer(); }
  // bandeau propre au jeu (ex. invitation à un salon) : s'il en affiche un (renvoie vrai), celui des demandes d'ami attend
  const ja = Amis.options();
  if (ja.bandeau) { let pris = false; try { pris = !!ja.bandeau(); } catch (e) {} if (pris) return fermer(); }
  const dem = Object.entries(Amis.demandes).find(([u]) => !Amis.vues.has("d" + u));
  if (!dem) return fermer();
  const cle = "d" + dem[0]; if (b && b.dataset.cle === cle) return; fermer();
  const nom = capitaliser(dem[1].pseudo || "?");
  b = h("div.bandeau-inv.bandeau-ami", { "data-cle": cle }, avatar(nom, 34, 1), h("div.txt", {}, h("b", {}, nom), " veut être ton ami"),
    bouton("Voir", () => { Amis.vues.add(cle); b.remove(); panneauProfil("amis"); }, { largeur: 110 }),
    bouton("Ignorer", () => { Amis.vues.add(cle); b.remove(); majBandeau(); }, { variante: "discret", largeur: 96 }));
  document.body.append(b);
}
})();
