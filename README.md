# Popina · modèles 3D

Modèles 3D (GLB, compression Draco) du matériel Popina affichés dans la section « Tout le matériel Popina » de la home du site Popina (Webflow).

| Fichier | Produit |
|---|---|
| `glb/caisse_sunmi_D3.glb` | Caisse sur Sunmi D3 (fiche actuelle de la home) |
| `glb/caisse_popina_T3_avec_ecran.glb` | Caisse T3 (ancienne fiche, conservée) |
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
pas dans ce fichier. Le CSS de mise en page (`dist/materiel3d.css`) est copié dans l'embed « CSS Matériel 3D » du component
(il doit s'appliquer avant le script) ; les styles visuels sont des classes Webflow `materiel3d_*`.
Si `dist/materiel3d.css` change, recoller son contenu dans cet embed (entre `<style data-materiel3d-css>` et `</style>`).

Branchement : script hébergé enregistré dans Webflow (« Materiel3D »), appliqué à la page en pied de page (Webflow n'accepte pas `defer` sur les scripts enregistrés),
URL jsDelivr figée sur un commit + hash d'intégrité SRI.

Mettre à jour le script :
1. modifier `dist/materiel3d.js`, commit + push ;
2. dans Webflow, enregistrer une nouvelle version du script « Materiel3D » (nouvelle URL de commit + nouveau hash SRI) puis l'appliquer à la page
   (`openssl dgst -sha384 -binary dist/materiel3d.js | openssl base64 -A`), puis republier.

## Historique des modèles

- `caisse_sunmi_D3.glb` (01/12/2026) : export `CAISSE_D3.glb` fourni par Popina, textures opaques recompressées en JPEG
  (texture striée 2764→2048 px). 2,8 Mo → 712 Ko, rendu identique. Réglages fiche : rotation Y 1.5708, cadrage 1.35.
- `caisse_sunmi_D3.glb` (01/12/2026, v2) : écrans refaits. Avant : interface de caisse Popina (table 12, ticket, « Encaisser ») ;
  arrière : afficheur client (total, QR code). Textures bloquées au bord (plus de liseré), écrans émissifs sans diffus,
  reflet réduit (`KHR_materials_specular` 0,25). 597 Ko. Sources dans `screens/` : `shoot.py` génère les JPEG depuis
  `front.html` / `back.html`, puis
  `python3 screens/patch_screens.py src.glb glb/caisse_sunmi_D3.glb '{"ecran_milieu":"screens/front.jpg","ecran_milieu.003":"screens/back.jpg"}' 1.0 0.5 0.0 0.25`
  (à appliquer sur l'export d'origine optimisé, pas sur ce fichier).

- Matériaux revus (01/12/2026, v1.5.0) sur `SUNMI_P3H`, `P2LITE_SE`, `TONE_P2SE` et `borne_sunmi_v2` :
  écrans émissifs sans diffus (texture bloquée au bord), vitres et cadres noirs sortis du mode miroir
  (métallique à 0, rugosité relevée), protège-écrans en noir mat marqués `extras.m3dFront`.
  Le script dessine les écrans puis ces vitres devant la coque (`polygonOffset`) : supprime les vagues noires
  du P2 Lite SE, dues à des surfaces qui se croisent. Borne : nouvel écran Popina (`screens/kiosk.html`, 1200×1920,
  sans marque tierce) à la place de la capture 800×1280. Réglages par modèle dans `screens/materiaux/*.json` :
  `python3 screens/patch_materials.py glb_source.glb glb/xxx.glb screens/materiaux/xxx.json` (sur l'export d'origine).
- Écrans des terminaux (01/12/2026, v1.6.0) : chaque appareil montre son usage au lieu du même écran « Débit ».
  P3H : demande de paiement (fond bleu Popina, sans contact) ; P2 Lite SE : prise de commande (Table 7, « Envoyer en cuisine ») ;
  P2 Mini : paiement accepté. Sources `screens/p3h.html`, `p2l.html`, `tone.html` (1080×2160), appliquées par `screens/materiaux/*.json`.
- v1.7.0 (01/12/2026) : écrans hors tone mapping, 100 % émissifs et sans reflet. Les couleurs de l'image
  s'affichent à l'identique (bleu #0036ED mesuré #0036EE au rendu, écart dû au JPEG).
- v1.8.0 (01/12/2026), performances :
  - modèles chargés à la demande (fiche affichée + voisines pendant les temps morts, les 5 seulement à l'approche
    de la vue d'ensemble) : 1,16 Mo au lieu de 2,45 Mo à la première fiche ;
  - un seul contexte WebGL : les vignettes sont rendues par le moteur principal (avant : un second moteur qui
    rechargeait modèles, textures et shaders sur le GPU) ;
  - textures et shaders préparés pendant les temps morts, pas au moment où le modèle apparaît ;
  - 30 images/s sur écran tactile (batterie) ;
  - parents de la section : `overflow-x: clip` au lieu de `visible`, le débordement horizontal reste masqué.
- v1.9.0 (01/12/2026), retours Popina :
  - D3 et borne : retour aux interfaces réelles fournies par Popina (D3 : capture d'origine en PNG 2732×2048 ;
    borne : capture d'origine 800×1280), toujours en écran émissif aux couleurs exactes. Les illustrations
    `screens/front.html` et `screens/kiosk.html` ne sont plus utilisées. Réglages : `screens/materiaux/d3.json`,
    `borne_orig.json` (sources : commit ee41e3f pour la D3, ff01924 pour la borne).
  - Éclairage plus contrasté (ambiance réduite, lumière principale renforcée) : coques anthracite, plus proches
    des rendus Blender. Netteté ×2 sur écran Retina d'ordinateur.
- v1.10.0 (01/12/2026) : écrans recréés en vectoriel dans le style des interfaces Popina, simplifiés et nets.
  D3 : interface de caisse (rail, catégories teintées, tuiles pêche, ticket sombre), au format 5:3 de la dalle
  (l'original 4:3 était étiré) ; borne : fiche produit (illustration sans marque) ; P3H : écran popina pay
  « Débit / paiement accepté » ; P2 Mini : « Débit / présentez votre carte » ; P2 Lite SE : ticket de commande.
  Sources `screens/*v2.html`, export : `python3 screens/shot1.py screens/d3v2.html 2400 1441 screens/d3v2.jpg`
  (depuis `screens/`, logo `../screens/popina_logo.svg`). Arrière de la D3 : `screens/back.jpg` (afficheur client).
- v1.11.0 (01/12/2026) : écran du P2 Lite SE sombre bord à bord (le fond gris clair formait un liseré dans la façade noire).
- v1.12.0 (01/12/2026) : écrans des 3 terminaux sur fond noir pur (#000), comme la façade : plus de rectangle gris autour du contenu.
- v1.13.0 (01/12/2026) : vignettes de la vue d'ensemble nettes (rendu suréchantillonné ×2 puis réduit, filtrage anisotrope ×8 sur les textures d'écran, appareils cadrés un peu plus grand).

- v1.15.0 (04/12/2026) : écrans redessinés d'après les captures de l'app Popina fournies par Fabien, en gros et sans éléments coupés.
  P2 Lite SE : prise de commande (Table 2, grille des cafés) ; P2 Mini : liste des commandes (tables colorées) ;
  arrière de la D3 : afficheur client (ticket et total 42,00 €). Sources `screens/p2lv3.html`, `tonev3.html`, `d3backv3.html`
  (export `python3 shot1.py …` depuis `screens/`), appliquées par `tools/swap_screens.py` (remplace seulement l'image d'un matériau).
  Les captures brutes restent dans `screens/v3/` ; l'essai avec captures brutes (`glb/ecrans-v3/`, `dist/materiel3d-ecrans.js`) est abandonné.

## Qualité des modèles (02/12/2026, v1.14.0)

Retour Popina : textures pixellisées sur le pied de la D3, bande « popina » derrière l'écran trop claire, gris différent
de leur fichier. Analyse du `.blend` d'origine (`tools/` et notes ci-dessous) :
- les matériaux du GLB sont identiques à ceux du `.blend` ; l'écart venait de l'éclairage et du rendu des couleurs :
  Blender = Cycles + **AgX** + HDRI **studio_small_06** + 2 area lights ; le site = éclairage de pièce générique + ACES ;
- la texture « striée » (pied + bande arrière) était une **photo floue d'un Sunmi P3H** (2764×496, texte « SUNMI P3H »
  et icône iOS compris).

Corrections :
- `glb/studio_256.hdr` : leur HDRI (Poly Haven, CC0) réduite à 256×128 (108 Ko, rendu identique à la 512) ;
- `dist/materiel3d.js` : AgX (porté de three r160, MIT), 2 lumières placées comme leurs area lights (repère caméra),
  le modèle n'apparaît qu'une fois l'éclairage prêt (sinon visuel de repli), éclairage générique en secours ;
- `screens/brushed_anthracite.jpg` : aluminium brossé anthracite généré (`tools/brushed.py`), remplace la photo sur
  `texture_strie` et `texture_strie.001` (métal 0,5, rugosité 0,38). D3 : 685 → 668 Ko.
- Outils : `tools/render.py` (rendu identique au site, variable RCFG pour tester un éclairage),
  `tools/brushed.py`. Patch : `screens/patch_materials.py` accepte `texture` (remplacement de texture, images dédoublonnées).

## Version expérimentale « réalisme » (03/12/2026)

`dist/materiel3d-exp.js`, branché uniquement sur la page Webflow `/test-3d-realiste` (script « Materiel3DTest »).
La home reste sur `dist/materiel3d.js`. Ajouts par rapport à la v1.14.0 :
- grain microbillé procédural sur les coques (relief 0,00015 u, fréquence 360, variation de brillance ±5 %),
  calculé dans le shader : aucun fichier de texture en plus ;
- ombre de contact douce sous l'appareil (dégradé radial généré dans le navigateur) ;
- vitre sur les écrans (vernis clearcoat) : reflets du studio sur l'écran ;
- HDRI 512 (`glb/studio_512.hdr`, 425 Ko au lieu de 108 Ko) pour des reflets plus nets.
Tests de réglages : `tools/render.py` avec RCFG `grain`, `gscale`, `rvar`, `shadow`, `glass`.
