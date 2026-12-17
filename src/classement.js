/* Socle — bloc « classement » commun (même présentation que celui de SMOUT) : titre, bloc « Semaine dernière » (facultatif), intitulés de colonnes,
   lignes avec rang, avatar, pseudo + pastilles (🔥 série, 🏆 semaines gagnées…), détail sous le pseudo, cellules ; ma ligne surlignée ; 5 lignes visibles, le reste en défilant.
   Socle.classement({ titre, icone?, colonnes: ["Sem. dernière", "Jours", …],
     precedent?: { titre, podium: ["🥇 Léa", …], moi?: "2e" },
     lignes: [{ rang, pseudo, det?, detTon?: "ok" | "rate", moi?, ouvrir?() (toucher la ligne : fiche du joueur), badges?: [{ classe: "flamme" | "coupe", texte, titre? }],
                cellules: [{ texte, ton?, medaille?, brut? }] }], note?, vide? }) → élément
   cellule : ton = pastille de couleur "ok" (vert) · "pas" (neutre) · "moyen" · "rate" (rouge) · "temps" (gris) · "serie" (jaune) ; brut: true = texte simple sans pastille
   (medaille : emoji avant le texte). */
"use strict";
(function () {
  const { h, svg } = Socle.dom;
  Socle.classement = function (o) {
    const colonnes = o.colonnes || [], lignes = o.lignes || [];
    const tete = colonnes.length ? h("div.cl-tete", {}, h("span.n", {}), ...colonnes.map((c, i) => h("span.cl-col.c" + (i + 1) + (lignes[0] && lignes[0].cellules && lignes[0].cellules[i] && lignes[0].cellules[i].brut ? ".cl-brut" : ""), {}, c))) : null;
    const cellule = (c, i) => h("span.cl-col.c" + (i + 1) + (c.brut ? ".cl-brut" : ""), {}, c.brut ? [c.medaille ? h("span.med", {}, c.medaille) : null, c.texte] : h("span.puce.p-" + (c.ton || "pas"), {}, c.texte));
    const ligne = l => h("div.cl-l.cl-2l" + (l.rang === 1 ? ".top1" : "") + (l.moi ? ".moi" : "") + (l.ouvrir ? ".ouvrable" : ""), l.ouvrir ? { onclick: l.ouvrir } : {},
      h("span.r", {}, String(l.rang)), Socle.avatar(l.pseudo || "?", 24, (l.rang || 1) - 1),
      h("div.nm", {}, h("span.n", {}, h("span.pn", {}, Socle.capitaliser(l.pseudo || "?")), ...(l.badges || []).map(b => h("span." + b.classe, b.titre ? { title: b.titre } : {}, b.texte))),
        l.det ? h("span.det" + (l.detTon ? ".j-" + l.detTon : ""), {}, l.det) : null),
      ...(l.cellules || []).map(cellule));
    const prec = o.precedent ? h("div.cl-prec", {}, h("div.cl-prec-t", {}, h("b", {}, o.precedent.titre || "Semaine dernière")),
      h("div.cl-prec-p", {}, h("div.cl-prec-g", {}, ...(o.precedent.podium || []).map(t => h("span", {}, t))), o.precedent.moi ? h("span.cl-prec-m", {}, "Toi : ", h("b", {}, o.precedent.moi)) : null)) : null;
    const corps = h("div.cl-corps", {}, ...(lignes.length ? lignes.map(ligne) : [h("div.t2", { style: { fontSize: "13px", padding: "6px 8px" } }, o.vide || "Personne pour le moment.")]));
    const b = h("div.classement.cl-n" + colonnes.length, {}, h("div.tt", {}, h("span", { html: svg(o.icone || "stats", 18) }), o.titre || "Classement"), prec, tete, corps, h("div.cl-note", {}, o.note || ""));
    // cadre de 5 lignes exactement (la 6e et la suite défilent)
    const ajuster = () => {
      const l = corps.querySelectorAll(".cl-l"); if (l.length <= 5) { corps.style.maxHeight = "none"; return; }
      const bas = l[4].offsetTop - l[0].offsetTop + l[4].offsetHeight; if (bas > 0) corps.style.maxHeight = Math.ceil(bas) + "px";
    };
    b.ajuster = ajuster; setTimeout(ajuster, 0); setTimeout(ajuster, 400);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajuster);
    return b;
  };
})();
