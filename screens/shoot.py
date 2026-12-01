import sys
from playwright.sync_api import sync_playwright
from PIL import Image
svg=open('screens/popina_logo.svg').read()
jobs=[('screens/front.html',2048,1230,'screens/front.jpg'),('screens/back.html',1280,892,'screens/back.jpg'),('screens/kiosk.html',1200,1920,'screens/kiosk.jpg'),('screens/p3h.html',1080,2160,'screens/p3h.jpg'),('screens/p2l.html',1080,2160,'screens/p2l.jpg'),('screens/tone.html',1080,2160,'screens/tone.jpg')]
with sync_playwright() as pw:
    b=pw.chromium.launch(); 
    for src,w,h,out in jobs:
        pg=b.new_page(viewport={'width':w,'height':h})
        pg.goto('file://'+__import__('os').path.abspath(src)); pg.wait_for_load_state('networkidle')
        pg.evaluate("s=>{document.querySelectorAll('#logo').forEach(e=>{e.innerHTML=s; const v=e.querySelector('svg'); v.style.width='100%'; v.style.height='auto'; v.style.display='block';})}", svg)
        pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(400)
        pg.screenshot(path='/tmp/_s.png' if False else out+'.png')
        Image.open(out+'.png').convert('RGB').save(out,quality=86,optimize=True,progressive=False)
        print(out, __import__('os').path.getsize(out)//1024,'Ko')
    b.close()
