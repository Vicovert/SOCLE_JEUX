/* Faux jeu qui utilise le socle (sert aux tests). */
const { h, ecran, bouton, icone, stepper, segments, interrupteur, caseACocher, ligneReglage, entete } = Socle.dom;
Socle.chargerTheme();
ecran(
  entete("Démo", null),
  h("div.col", { style: { gap: "14px", padding: "20px" } },
    bouton("Un bouton", () => {}),
    stepper(1, 9, 3, 1, () => {}),
    segments([2, 3, 4], 2, () => {}),
    interrupteur(true, () => {}),
    caseACocher("Une case", true, () => {}),
    ligneReglage("reglages", "Une ligne de réglage", interrupteur(false, () => {}), { desc: "Sous-titre" }),
    icone("palette", () => {}, true, "Thèmes")));
