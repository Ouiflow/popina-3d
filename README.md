# Popina · modèles 3D

Modèles 3D (GLB, compression Draco) du matériel Popina affichés dans la section « Tout le matériel Popina » de la home du site Popina (Webflow).

| Fichier | Produit |
|---|---|
| `glb/caisse_popina_T3_avec_ecran.glb` | Caisse T3 |
| `glb/SUNMI_P3H.glb` | Sunmi P3H (terminal de paiement) |
| `glb/P2LITE_SE.glb` | P2 Lite SE (pad de commande) |
| `glb/TONE_P2SE.glb` | P2 Mini (mini TPE de poche) |
| `glb/borne_sunmi_v2.glb` | Popina Kiosk (borne de commande) |

## Utilisation

Le site charge les fichiers via jsDelivr, **figés sur un commit** :

```
https://cdn.jsdelivr.net/gh/Ouiflow/popina-3d@<hash-du-commit>/glb/<fichier>.glb
```

- Le dépôt doit rester **public** (jsDelivr ne sert que les dépôts publics).
- Pour mettre à jour un modèle : pousser le nouveau fichier, puis remplacer le hash dans la constante `duoGlbBase` de l'embed `3d-embed-script` (home Webflow) et republier.
- Si un modèle est modifié, régénérer aussi l'image de secours correspondante (assets Webflow `popina-3d-*-main.webp` / `-mini.webp`).

Source d'origine : `Emmanuelbernabe/popina-3d`, commit `e85b9f7` (19/11/2026).

## Script de la section (`dist/materiel3d.js`)

Comportement de la section Webflow `Matériel 3D [Section]` : défilement épinglé, fiche active, rendu 3D (Three.js r147),
vue d'ensemble, images de secours. Le contenu (textes, visuels, réglages 3D) est dans les components Webflow,
pas dans ce fichier. Le CSS de comportement est injecté par le script (styles visuels = classes Webflow `materiel3d_*`).

Branchement : script hébergé enregistré dans Webflow (« Materiel3D »), appliqué à la page en pied de page,
URL jsDelivr figée sur un commit + hash d'intégrité SRI.

Mettre à jour le script :
1. modifier `dist/materiel3d.js`, commit + push ;
2. dans Webflow, mettre à jour le script enregistré avec la nouvelle URL (nouveau hash de commit) et le nouveau hash SRI
   (`openssl dgst -sha384 -binary dist/materiel3d.js | openssl base64 -A`), puis republier.
