"""Corrige les matériaux d'un GLB (géométrie Draco intacte).
Usage : python3 patch_materials.py src.glb dst.glb config.json
config : {"NomMatériau": {"screen": "keep" | "image.jpg", "emissive": 1.0, "rough": 0.45, "metal": 0, "spec": 0.25}, ...}
- screen : l'image (existante ou nouvelle) devient émissive, couleur de base noire, texture bloquée au bord
- texture : remplace la texture de couleur (tint : facteur de couleur optionnel)
- front : marqué extras.m3dFront, le script materiel3d.js le dessine devant la coque (surfaces quasi coplanaires)
- hide : matériau rendu invisible (géométrie parasite qui traverse une autre surface)
- rough / metal / spec : rugosité, métallique, intensité spéculaire (KHR_materials_specular)
Les images qui ne servent plus sont retirées du fichier."""
import struct, json, sys
src, dst, cfg = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
d = open(src, 'rb').read(); l = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + l]); b = d[20 + l + 8:]
views = [b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
j.setdefault('samplers', []).append({"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071})
clamp = len(j['samplers']) - 1
_imgcache = {}
def add_image(path, name):
    """Ajoute une image une seule fois, même si plusieurs matériaux l'utilisent."""
    if path in _imgcache: return _imgcache[path]
    data = open(path, 'rb').read(); views.append(data)
    j['bufferViews'].append({"buffer": 0, "byteLength": len(data)})
    j['images'].append({"name": name, "mimeType": 'image/png' if path.endswith('.png') else 'image/jpeg', "bufferView": len(j['bufferViews']) - 1})
    _imgcache[path] = len(j['images']) - 1
    return _imgcache[path]
def use_ext(n):
    if n not in j.setdefault('extensionsUsed', []): j['extensionsUsed'].append(n)
for name, c in cfg.items():
    mats = [m for m in j['materials'] if m.get('name') == name]
    if not mats: print('  !! matériau introuvable :', name); continue
    for mat in mats:
        pbr = mat.setdefault('pbrMetallicRoughness', {})
        if 'screen' in c:
            if c['screen'] == 'keep':
                ti = pbr.get('baseColorTexture', mat.get('emissiveTexture', {})).get('index')
                img = j['textures'][ti]['source']
            else:
                data = open(c['screen'], 'rb').read(); views.append(data)
                j['bufferViews'].append({"buffer": 0, "byteLength": len(data)})
                j['images'].append({"name": "ecran_" + name, "mimeType": 'image/png' if c['screen'].endswith('.png') else 'image/jpeg', "bufferView": len(j['bufferViews']) - 1})
                img = len(j['images']) - 1
            j['textures'].append({"sampler": clamp, "source": img}); t = len(j['textures']) - 1
            pbr['baseColorTexture'] = {"index": t}; pbr['baseColorFactor'] = [0, 0, 0, 1]
            mat['emissiveTexture'] = {"index": t}; e = c.get('emissive', 1.0); mat['emissiveFactor'] = [e, e, e]
            mat.get('extensions', {}).pop('KHR_materials_emissive_strength', None)
            c = {"rough": 0.5, "metal": 0, "spec": 0.25, **c}
        if 'texture' in c:
            # remplace la texture de couleur (répétition conservée) : ex. photo floue → texture propre
            img = add_image(c['texture'], "tex_" + name)
            old = pbr.get('baseColorTexture', {}).get('index')
            samp = j['textures'][old].get('sampler', 0) if old is not None else 0
            j['textures'].append({"sampler": samp, "source": img})
            pbr['baseColorTexture'] = {"index": len(j['textures']) - 1}
            if 'tint' in c: pbr['baseColorFactor'] = [c['tint'], c['tint'], c['tint'], 1]
        if c.get('front'):
            mat.setdefault('extras', {})['m3dFront'] = True
        if c.get('hide'):
            pbr['baseColorFactor'] = [0, 0, 0, 0]; mat['alphaMode'] = 'BLEND'
        if 'rough' in c: pbr['roughnessFactor'] = c['rough']
        if 'metal' in c: pbr['metallicFactor'] = c['metal']
        if 'spec' in c:
            mat.setdefault('extensions', {})['KHR_materials_specular'] = {'specularFactor': c['spec']}; use_ext('KHR_materials_specular')
        if not mat.get('extensions'): mat.pop('extensions', None)
        print(f"  {name}: {({k: v for k, v in c.items()})}")
used_tex = set()
for m in j['materials']:
    for v in m.get('pbrMetallicRoughness', {}).values():
        if isinstance(v, dict) and 'index' in v: used_tex.add(v['index'])
    for k in ('normalTexture', 'emissiveTexture', 'occlusionTexture'):
        if k in m: used_tex.add(m[k]['index'])
    for e in m.get('extensions', {}).values():
        for v in (e.values() if isinstance(e, dict) else []):
            if isinstance(v, dict) and 'index' in v: used_tex.add(v['index'])
used_img = {j['textures'][t]['source'] for t in used_tex}
for i, im in enumerate(j['images']):
    if i not in used_img and views[im['bufferView']]:
        views[im['bufferView']] = b''; print('  image retirée :', im.get('name'))
newb = bytearray()
for i, v in enumerate(views):
    while len(newb) % 4: newb.append(0)
    j['bufferViews'][i]['byteOffset'] = len(newb); j['bufferViews'][i]['byteLength'] = len(v); newb += v
while len(newb) % 4: newb.append(0)
j['buffers'][0]['byteLength'] = len(newb)
js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
while len(js) % 4: js += b' '
total = 28 + len(js) + len(newb)
open(dst, 'wb').write(struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(newb), 0x004E4942) + bytes(newb))
print(f"  {len(d)//1024} Ko -> {total//1024} Ko")
