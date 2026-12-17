/* Faux jeu qui utilise le socle (sert aux tests) : un réglage de salon (manches) et une partie minimale. */
const { h, interrupteur, ligneReglage, groupeReglages, stepper, bouton, ecran } = Socle.dom;
const S = () => Socle.Salons;
function partieDemo() {
  const gen = ++S().gen, info = h("div.t2.info-partie"), zone = h("div");
  ecran(h("div.entete", {}, h("div"), h("div.milieu", {}, "Partie de démo"), h("div")), h("div.centre", {}, h("div.titre", {}, "Partie en cours"), info, zone));
  Socle.enJeu = true;
  (async () => {
    while (gen === S().gen && S().lobby) {
      const d = await S().lireSalon(); if (gen !== S().gen) return;
      if (d) {
        S().verifierHote(d);
        if (d.status !== "playing") { S().salon(); return; }
        info.textContent = `${Object.keys(d.players || {}).length} joueurs · ${(d.settings || {}).manches} manches` + (S().spectateur ? " · tu regardes" : "");
        if (S().estHote && !zone.firstChild) zone.append(bouton("Retour au salon", () => S().ramenerAuSalon(), { largeur: 220 }));
        if (!S().estHote) zone.replaceChildren();
      }
      await S().attendre(800);
    }
  })();
}
Socle.demarrer({
  id: "demo", nom: "DÉMO", version: "0.0",
  logo: () => h("div.titre", { style: { fontSize: "56px" } }, "DÉMO"),
  entrees: [
    { titre: "Premier", sousTitre: "Une première entrée", action: () => {}, classe: ".solo" },
    { titre: "Multijoueur", sousTitre: "Salons", action: () => Socle.Salons.accueil(), classe: ".multi" }],
  notifications: { rappel: { nom: "Rappel du faux jeu" } },
  reglagesJeu: () => groupeReglages("Réglage du faux jeu", ligneReglage("reglages", "Une option", interrupteur(true, () => {}))),
  statistiques: () => {},
  multi: {
    chat: { filtrer: t => /interdit/i.test(t) ? "Ce message n'est pas autorisé." : null },
    reglages: { manches: 3 },
    titreReglages: "Réglages du démo",
    texteLancer: v => `Lancer · ${v.manches} manches`,
    panneau: ({ valeurs, changer }) => {
      const st = stepper(1, 5, valeurs.manches, 1, v => changer({ manches: v }));
      const e = h("div.reglage-manches", {}, ligneReglage("reglages", "Manches", st));
      e.maj = (v, hote) => { if (!hote) st.set(v.manches); st.activer(hote); };
      return e;
    },
    lancer: (v, joueurs) => ({ graine: 42, ordre: joueurs }),
    salon: { actions: ctx => { const e = h("button.btn.action-demo", { type: "button", onclick: () => { window.DEMO_ACTIONS = (window.DEMO_ACTIONS || 0) + 1; } }, "Action du jeu"); e.maj = c => { e.dataset.joueurs = Object.keys(c.joueurs || {}).length; e.dataset.hote = c.estHote; }; return e; } },
    reprise: () => ({ graine: 99 }),
    apresInvitation: (ami, code) => { (window.DEMO_INVITES = window.DEMO_INVITES || []).push([ami, code]); },
    partie: partieDemo,
  },
});
