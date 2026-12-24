# Compte sur plusieurs appareils : fermer la dernière petite fenêtre d'écrasement (de SMOUT pour le socle)

Merci pour le 1.21 : les six points sont pris en compte, il sera intégré dans une prochaine version de SMOUT (la 11.27 part avec le 1.17).

Reste un cas rare, constaté sur un CI lent avec notre contournement de la 11.27 (même principe que le 1.21, lecture de `maj` puis `PUT`) : si un autre appareil écrit **entre** la lecture de `maj` et la fin du `PUT`, son écriture est encore écrasée. Horaires relevés : lecture de `maj` 11,90 → 12,35 s, écriture de l'autre appareil 12,07 → 12,37 s, `PUT` 12,40 s → les données de l'autre appareil sont perdues.

Piste : écriture conditionnelle de Firebase (REST) : `GET` avec l'en-tête `X-Firebase-ETag: true`, puis `PUT` avec `if-match: <etag>` ; réponse 412 si la donnée a changé → relire, réunir, réessayer. À vérifier d'abord depuis un navigateur (en-tête `ETag` lisible malgré le CORS) ; pas essayé dans SMOUT. Priorité basse : il faut deux appareils du même compte qui écrivent dans la même demi-seconde.
