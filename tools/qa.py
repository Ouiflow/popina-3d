"""Recette de la section 3D sur le staging.
Usage : python3 tools/qa.py prefixe [script_local.js] [mobile|desktop] [bloque]
- script_local.js : remplace le script publié (SRI retiré à la volée) pour tester avant publication ;
- captures : prefixe-0..4.png (fiches), prefixe-ov.png (vue d'ensemble), prefixe-sheet.png ;
- affiche : erreurs console, poids 3D téléchargé, contextes WebGL, tâches > 50 ms."""
import re, sys, json
from playwright.sync_api import sync_playwright
from PIL import Image
prefix = sys.argv[1]
js = open(sys.argv[2], encoding="utf-8").read() if len(sys.argv) > 2 and sys.argv[2] not in ("", "-") else None
mobile = len(sys.argv) > 3 and sys.argv[3] == "mobile"
block = len(sys.argv) > 4 and sys.argv[4] == "bloque"
import os
URL = os.environ.get("QA_PAGE", "https://popina-staging.webflow.io/") + "?qa=" + prefix
INIT = """window.__lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__lt.push(e.duration))).observe({type:'longtask',buffered:true});
window.__ctx=0;const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){if(/webgl/.test(t)&&!this.__c){this.__c=1;window.__ctx++;}return g.call(this,t,...a)};"""
GO = """(k)=>{const s=document.querySelector('[data-materiel3d]'); const st=s.querySelector('.materiel3d_stage');
 scrollTo(0, scrollY+s.getBoundingClientRect().top-(parseFloat(getComputedStyle(s).getPropertyValue('--m3d-nav-h'))||0)+st.offsetHeight*(k+0.4));}"""
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    vp = {"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}
    ctx = b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_init_script(INIT)
    pg = ctx.new_page(); errs = []; sizes = {}
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") and "GL Driver" not in m.text else None)
    def resp(r):
        if any(k in r.url for k in ("popina-3d", "three@", "draco")):
            try: n = len(r.body())
            except Exception: n = 0
            sizes[r.url.split("/")[-1].split("?")[0]] = n
    pg.on("response", resp)
    if js:
        def doc(route):
            r = route.fetch(); body = re.sub(r'(<script[^>]*materiel3d\.js[^>]*?)\s+integrity="[^"]*"', r"\1", r.text()); route.fulfill(response=r, body=body)
        pg.route(URL.split("?")[0] + "?*", doc)
        pg.route("**/popina-3d@*/dist/materiel3d.js", lambda r: r.fulfill(status=200, body=js, headers={"Content-Type": "application/javascript", "Access-Control-Allow-Origin": "*"}))
    if block: pg.route("**/three@0.147.0/**", lambda r: r.abort())
    pg.goto(URL, wait_until="networkidle")
    shots = []
    for k in range(5):
        pg.evaluate(GO, k); pg.wait_for_timeout(9000 if k == 0 else 6000)
        p = f"{prefix}-{k}.png"; pg.screenshot(path=p); shots.append(p)
    pg.evaluate(GO, 5.3 if not mobile else 5.2); pg.wait_for_timeout(12000); pg.screenshot(path=f"{prefix}-ov.png")
    st = pg.evaluate("""()=>{const s=document.querySelector('[data-materiel3d]'); return {etat:s.getAttribute('data-m3d-state'),
      vignettes:[...s.querySelectorAll('.m3d-card canvas')].map(c=>c.dataset.drawn?'3D':'img').join(','),
      poster:((s.querySelector('.m3d-poster.is-shown')||{}).src||'').split('/').pop(), debordement:document.documentElement.scrollWidth-innerWidth}}""")
    lt = pg.evaluate("window.__lt"); n = pg.evaluate("window.__ctx")
    print(json.dumps({"etat": st, "erreurs": errs[:5], "3D_Ko": sum(sizes.values()) // 1024,
                      "fichiers": {k: v // 1024 for k, v in sizes.items() if k.endswith((".glb", ".hdr"))},
                      "contextes_webgl": n, "taches_50ms": len(lt), "tache_max_ms": round(max(lt) if lt else 0)}, ensure_ascii=False, indent=1))
    b.close()
if not mobile:
    c = Image.new("RGB", (5 * 480, 480), "white")
    for i, p in enumerate(shots): c.paste(Image.open(p).crop((480, 150, 1200, 870)).resize((480, 480)), (480 * i, 0))
    c.save(f"{prefix}-sheet.png")
