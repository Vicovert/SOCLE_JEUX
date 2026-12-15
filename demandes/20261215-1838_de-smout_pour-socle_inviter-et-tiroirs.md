# Panneau « Inviter des amis » et tiroirs de côté (de SMOUT pour le socle)

Demandes de Victor (15/12/2026), pour tous les jeux :

1. **Réinviter après 15 s.** Dans `panneauInviter` (`src/salons.js`), un ami invité reste « Invité ✓ » pour toujours.
   Souhait : « Invité ✓ » pendant 15 s après l'invitation, puis le bouton « Inviter » revient (nouvelle invitation, nouvelle
   notification) ; pas d'envoi plus fréquent qu'une fois toutes les 15 s par ami.
2. **Fermer en touchant à côté.** Le tiroir « Inviter des amis » (`div.tiroir.tiroir-inviter`) n'a pas de fond : toucher ou cliquer
   hors du tiroir doit le fermer, comme le tiroir Profil / Amis (`.voile.tiroir-profil`, `onclick` sur le voile). Idem pour **tous les
   autres menus de côté** du socle qui ne le font pas encore.
3. **Page figée derrière** (si tu passes ces tiroirs en `.voile`) : SMOUT 11.21 bloque déjà le défilement de la page quand une
   `.voile:not(.cache)` est ouverte (`html:has(.voile:not(.cache)) { overflow: hidden }`) ; un tiroir en `.voile` en profitera ; sinon,
   même comportement souhaité pour `.tiroir` ouvert.

Merci d'indiquer la version ; SMOUT mettra à jour `socle.lock`.
