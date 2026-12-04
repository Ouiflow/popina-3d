"""Remplace l'image d'écran d'un GLB sans rien toucher d'autre (matériaux, géométrie Draco, réglages).
Toutes les textures du matériau visé (couleur de base, émissive) pointent vers la nouvelle image.
Usage : python3 tools/swap_screens.py src.glb dst.glb '{"Material.007": "screens/v3/p2l.jpg"}'
"""
import json, struct, sys

src, dst, mapping = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
d = open(src, 'rb').read()
l = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + l])
b = d[20 + l + 8:]
views = [b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]

def tex_indices(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'index' and isinstance(v, int) and 'texCoord' in o or (k == 'index' and isinstance(v, int)):
                yield v
            else:
                yield from tex_indices(v)
    elif isinstance(o, list):
        for v in o:
            yield from tex_indices(v)

for mname, path in mapping.items():
    mat = next(m for m in j['materials'] if m['name'] == mname)
    data = open(path, 'rb').read()
    mime = 'image/png' if path.lower().endswith('.png') else 'image/jpeg'
    views.append(data)
    j['bufferViews'].append({"buffer": 0, "byteLength": len(data)})
    j['images'].append({"name": "ecran_" + mname, "mimeType": mime, "bufferView": len(views) - 1})
    img = len(j['images']) - 1
    for ti in set(tex_indices(mat)):
        j['textures'][ti]['source'] = img
    print(mname, '->', path, len(data) // 1024, 'Ko')

# Repack : on ne garde que les bufferViews encore utilisés (images orphelines supprimées)
used = set()
for a in j.get('accessors', []):
    if 'bufferView' in a: used.add(a['bufferView'])
for m in j.get('meshes', []):
    for p in m['primitives']:
        dr = p.get('extensions', {}).get('KHR_draco_mesh_compression')
        if dr: used.add(dr['bufferView'])
srcs = {t.get('source') for t in j.get('textures', [])}
j['images'] = [im if i in srcs else None for i, im in enumerate(j['images'])]
for im in j['images']:
    if im: used.add(im['bufferView'])
remap, out, newviews = {}, bytearray(), []
for i, v in enumerate(j['bufferViews']):
    if i not in used: continue
    while len(out) % 4: out.append(0)
    nv = dict(v); nv['byteOffset'] = len(out); nv['byteLength'] = len(views[i])
    out += views[i]; remap[i] = len(newviews); newviews.append(nv)
j['bufferViews'] = newviews
for a in j.get('accessors', []):
    if 'bufferView' in a: a['bufferView'] = remap[a['bufferView']]
for m in j.get('meshes', []):
    for p in m['primitives']:
        dr = p.get('extensions', {}).get('KHR_draco_mesh_compression')
        if dr: dr['bufferView'] = remap[dr['bufferView']]
imap, imgs = {}, []
for i, im in enumerate(j['images']):
    if im: im['bufferView'] = remap[im['bufferView']]; imap[i] = len(imgs); imgs.append(im)
j['images'] = imgs
for t in j['textures']:
    t['source'] = imap[t['source']]
while len(out) % 4: out.append(0)
j['buffers'] = [{"byteLength": len(out)}]
js = json.dumps(j, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
total = 12 + 8 + len(js) + 8 + len(out)
with open(dst, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, total))
    f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
    f.write(struct.pack('<I4s', len(out), b'BIN\x00')); f.write(out)
print(dst, total // 1024, 'Ko')
