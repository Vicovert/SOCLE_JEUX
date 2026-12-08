/* Faux jeu qui utilise le socle (sert aux tests). */
const { h, interrupteur, ligneReglage, groupeReglages } = Socle.dom;
Socle.demarrer({
  id: "demo", nom: "DÉMO", version: "0.0", slogan: "Un faux jeu pour tester le socle.",
  logo: () => h("div.titre", { style: { fontSize: "56px" } }, "DÉMO"),
  entrees: [
    { titre: "Premier", sousTitre: "Une première entrée", action: () => {}, classe: ".solo" },
    { titre: "Second", sousTitre: "Une seconde entrée", action: () => {}, classe: ".multi" }],
  reglagesJeu: () => groupeReglages("Réglage du faux jeu", ligneReglage("reglages", "Une option", interrupteur(true, () => {}))),
  statistiques: () => {},
});
