"""Visuels de repli (grand visuel 1200 px + vignette 480 px, WebP) avec l'éclairage studio du site.
Usage : python3 tools/posters.py dossier_sortie suffixe   (ex. : out v9)"""
import json, os, subprocess, sys, hashlib
from PIL import Image
out, suf = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
os.environ["RCFG"] = json.dumps({"tone": "agx", "expo": 1.15, "envI": 1, "hdr": os.path.join(root, "glb", "studio_256.hdr"),
                                 "lights": [[-0.73, 0.12, 0.67, 0.6], [0.4, 0.79, -0.47, 1.0]], "amb": 0})
P = {"sunmi-d3": ("caisse_sunmi_D3.glb", 0, 1.5708, 1.35, 0.1, 0), "sunmi-p3h": ("SUNMI_P3H.glb", 1.5708, 0, 1.3, 0.1, 0),
     "p2-lite-se": ("P2LITE_SE.glb", 0, 1.5708, 1.3, 0.1, 0), "p2-mini": ("TONE_P2SE.glb", 0, 0, 1.3, 0.1, 0),
     "borne": ("borne_sunmi_v2.glb", 0, 1.5708, 0.58, 0.52, 0.58)}
procs = []
for n, (g, rx, ry, fit, cy, ly) in P.items():
    main = {"id": "main", "rotX": rx, "rotY": ry, "fit": fit, "camY": cy, "lookY": ly}
    mini = {"id": "mini", "rotX": rx, "rotY": ry, "fit": max(1.15, fit * 0.98), "camY": 0.1, "lookY": 0}
    procs.append(subprocess.Popen([sys.executable, os.path.join(here, "render.py"), os.path.join(root, "glb", g), os.path.join(out, n + "_"), json.dumps([main]), "1200"]))
    procs.append(subprocess.Popen([sys.executable, os.path.join(here, "render.py"), os.path.join(root, "glb", g), os.path.join(out, n + "_"), json.dumps([mini]), "960"]))
for p in procs: p.wait()
for n in P:
    for kind, size in (("main", 1200), ("mini", 480)):
        f = os.path.join(out, f"popina-3d-{n}-{suf}-{kind}.webp")
        Image.open(os.path.join(out, f"{n}_{kind}.png")).resize((size, size), Image.LANCZOS).save(f, quality=85, method=6)
        print(os.path.basename(f), hashlib.md5(open(f, "rb").read()).hexdigest(), os.path.getsize(f) // 1024, "Ko")
