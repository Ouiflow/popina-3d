import os, sys
from playwright.sync_api import sync_playwright
from PIL import Image
src,w,h,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
svg=open('../screens/popina_logo.svg').read()
with sync_playwright() as pw:
    b=pw.chromium.launch(); pg=b.new_page(viewport={'width':w,'height':h})
    pg.goto('file://'+os.path.abspath(src)); pg.wait_for_load_state('networkidle')
    pg.evaluate("s=>{document.querySelectorAll('.logo').forEach(e=>{e.innerHTML=s; const v=e.querySelector('svg'); v.style.width='100%'; v.style.height='auto'; v.style.display='block';})}", svg)
    pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500); pg.screenshot(path=out+'.png'); b.close()
Image.open(out+'.png').convert('RGB').save(out,quality=88,optimize=True)
Image.open(out+'.png').resize((w//2,h//2)).save(out+'.prev.png')
print(out, os.path.getsize(out)//1024,'Ko')
