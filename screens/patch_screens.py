"""Remplace / ajoute les images des écrans d'un GLB (géométrie Draco intacte).
- texture bloquée au bord (CLAMP_TO_EDGE) : supprime le liseré dû à la répétition
- écran « allumé » : l'image est aussi émissive, couleur de base sombre, rugosité relevée (moins de reflet miroir)
Usage : python3 patch_screens.py src.glb dst.glb '{"ecran_milieu": "front.jpg", "ecran_milieu.003": "back.jpg"}' [emissive=0.95] [roughness=0.45] [base=0.18] [specular]
"""
import struct, json, sys

src, dst = sys.argv[1], sys.argv[2]
mapping = json.loads(sys.argv[3])
emissive = float(sys.argv[4]) if len(sys.argv) > 4 else 0.95
rough = float(sys.argv[5]) if len(sys.argv) > 5 else 0.45
base = float(sys.argv[6]) if len(sys.argv) > 6 else 0.18
spec = float(sys.argv[7]) if len(sys.argv) > 7 else None

d = open(src, 'rb').read()
l = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + l])
b = d[20 + l + 8:]
views = [b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]

j.setdefault('samplers', [])
j['samplers'].append({"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071})
clamp = len(j['samplers']) - 1

for mname, img_path in mapping.items():
    mat = next(m for m in j['materials'] if m['name'] == mname)
    data = open(img_path, 'rb').read()
    mime = 'image/png' if img_path.lower().endswith('.png') else 'image/jpeg'
    views.append(data)
    j['bufferViews'].append({"buffer": 0, "byteLength": len(data)})
    j['images'].append({"name": f"ecran_{mname}", "mimeType": mime, "bufferView": len(j['bufferViews']) - 1})
    j['textures'].append({"sampler": clamp, "source": len(j['images']) - 1})
    t = len(j['textures']) - 1
    pbr = mat.setdefault('pbrMetallicRoughness', {})
    pbr['baseColorTexture'] = {"index": t}
    pbr['baseColorFactor'] = [base, base, base, 1]
    pbr['metallicFactor'] = 0
    pbr['roughnessFactor'] = rough
    mat['emissiveTexture'] = {"index": t}
    mat['emissiveFactor'] = [emissive, emissive, emissive]
    if spec is not None:
        mat.setdefault('extensions', {})['KHR_materials_specular'] = {'specularFactor': spec}
        if 'KHR_materials_specular' not in j.setdefault('extensionsUsed', []): j['extensionsUsed'].append('KHR_materials_specular')
    print(f"  {mname}: {img_path.split('/')[-1]} ({len(data)//1024} Ko), émissif {emissive}, rugosité {rough}")

# images devenues inutilisées : on les retire du buffer (textures non référencées)
used_tex = set()
for m in j['materials']:
    for k, v in m.get('pbrMetallicRoughness', {}).items():
        if isinstance(v, dict) and 'index' in v: used_tex.add(v['index'])
    for k in ('normalTexture', 'emissiveTexture', 'occlusionTexture'):
        if k in m: used_tex.add(m[k]['index'])
used_img = {j['textures'][t]['source'] for t in used_tex}
for i, im in enumerate(j['images']):
    if i not in used_img:
        views[im['bufferView']] = b''
        print(f"  image retirée (plus utilisée) : {im.get('name')}")

newb = bytearray()
for i, v in enumerate(views):
    while len(newb) % 4: newb.append(0)
    j['bufferViews'][i]['byteOffset'] = len(newb)
    j['bufferViews'][i]['byteLength'] = len(v)
    newb += v
while len(newb) % 4: newb.append(0)
j['buffers'][0]['byteLength'] = len(newb)
js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
while len(js) % 4: js += b' '
total = 12 + 8 + len(js) + 8 + len(newb)
open(dst, 'wb').write(struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js +
                      struct.pack('<II', len(newb), 0x004E4942) + bytes(newb))
print(f"total : {len(d)//1024} Ko -> {total//1024} Ko")
