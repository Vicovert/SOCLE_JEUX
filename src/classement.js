/* Socle — bloc « classement » commun (même présentation que celui de SMOUT) : titre, intitulés de colonnes, lignes avec rang, avatar, pseudo,
   détail sous le pseudo et pastilles de couleur ; ma ligne surlignée ; 5 lignes visibles, le reste en défilant.
   Socle.classement({ titre, icone?, colonnes: ["Erreurs", "Temps moy."], lignes: [{ rang, pseudo, det?, moi?, cellules: [{ texte, ton? }] }], note?, vide? }) → élément
   ton : "ok" (vert) · "pas" (neutre) · "rate" (rouge) · "temps" (gris) · "serie" (jaune) */
"use strict";
(function () {
  const { h, svg } = Socle.dom;
  Socle.classement = function (o) {
    const colonnes = o.colonnes || [], lignes = o.lignes || [];
    const tete = colonnes.length ? h("div.cl-tete", {}, h("span.n", {}), ...colonnes.map((c, i) => h("span.cl-col", {}, c))) : null;
    const ligne = l => h("div.cl-l.cl-2l" + (l.rang === 1 ? ".top1" : "") + (l.moi ? ".moi" : ""), {},
      h("span.r", {}, String(l.rang)), Socle.avatar(l.pseudo || "?", 24, (l.rang || 1) - 1),
      h("div.nm", {}, h("span.n", {}, Socle.capitaliser(l.pseudo || "?")), l.det ? h("span.det", {}, l.det) : null),
      ...(l.cellules || []).map(c => h("span.cl-col", {}, h("span.puce.p-" + (c.ton || "pas"), {}, c.texte))));
    const corps = h("div.cl-corps", {}, ...(lignes.length ? lignes.map(ligne) : [h("div.t2", { style: { fontSize: "13px", padding: "6px 8px" } }, o.vide || "Personne pour le moment.")]));
    const b = h("div.classement", {}, h("div.tt", {}, h("span", { html: svg(o.icone || "stats", 18) }), o.titre || "Classement"), tete, corps, h("div.cl-note", {}, o.note || ""));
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
