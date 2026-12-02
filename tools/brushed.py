"""Texture d'aluminium brossé anthracite, nette et sans motif répété visible (remplace la photo floue du P3H).
Usage : python3 tools/brushed.py sortie.jpg [largeur=2764] [hauteur=496] [teinte=58]"""
import sys, random
from PIL import Image, ImageChops, ImageFilter, ImageEnhance
out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 2764; H = int(sys.argv[3]) if len(sys.argv) > 3 else 496
tone = int(sys.argv[4]) if len(sys.argv) > 4 else 58
random.seed(7)
def streaks(stretch, sigma):
    # bruit étiré horizontalement : fines stries continues
    n = Image.effect_noise((max(2, W // stretch), H), sigma).resize((W, H), Image.BICUBIC)
    return n
a = streaks(48, 40)            # stries fines
b = streaks(8, 18).filter(ImageFilter.GaussianBlur(0.6))   # grain plus court
c = Image.effect_noise((W, H), 10)                          # micro-grain
mix = ImageChops.add(ImageChops.multiply(a, Image.new("L", (W, H), 150)), ImageChops.multiply(b, Image.new("L", (W, H), 70)))
mix = ImageChops.add(mix, ImageChops.multiply(c, Image.new("L", (W, H), 30)))
mix = ImageEnhance.Contrast(mix).enhance(0.4)
# recentrage sur la teinte voulue
from PIL import ImageStat
m = ImageStat.Stat(mix).mean[0]
mix = mix.point(lambda v: max(0, min(255, int(tone + (v - m)))))
rgb = Image.merge("RGB", (mix, mix, mix.point(lambda v: min(255, v + 2))))
rgb.save(out, quality=90, optimize=True, subsampling=0)
print(out, rgb.size, "moyenne", [round(x) for x in ImageStat.Stat(rgb).mean])
