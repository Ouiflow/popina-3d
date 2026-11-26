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
