"""Rotation précalculée (Cycles) de la D3 depuis le .blend de Popina, avec les écrans recréés et l'alu brossé.
Usage : blender -b --disable-autoexec --factory-startup caisse_D3.blend --python tools/turntable.py -- DOSSIER_SORTIE NB_IMAGES RESOLUTION ECHANTILLONS [indices]
Ex. test : ... -- out 36 1000 128 0      (rend seulement l'image 0)"""
import bpy, os, sys, math, mathutils, time
a = sys.argv[sys.argv.index("--") + 1:]
out, n, res, spp = a[0], int(a[1]), int(a[2]), int(a[3])
only = [int(x) for x in a[4].split(",")] if len(a) > 4 else None
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sc = bpy.context.scene

# --- Cycles sur GPU (Metal) si disponible
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = "GPU"
except Exception as e:
    print("GPU indisponible, CPU", e); sc.cycles.device = "CPU"
sc.render.engine = "CYCLES"; sc.cycles.samples = spp; sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.render.resolution_x = sc.render.resolution_y = res; sc.render.resolution_percentage = 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "AgX"
if os.environ.get("LENS"): sc.camera.data.lens = float(os.environ["LENS"])   # cadrage plus serré

def img(path):
    return bpy.data.images.load(path, check_existing=True)

def screen(matname, path, strength=1.0):
    m = bpy.data.materials[matname]; nt = m.node_tree
    bsdf = next(nd for nd in nt.nodes if nd.type == "BSDF_PRINCIPLED")
    for l in list(bsdf.inputs["Base Color"].links): nt.links.remove(l)
    tex = next((nd for nd in nt.nodes if nd.type == "TEX_IMAGE"), None) or nt.nodes.new("ShaderNodeTexImage")
    tex.image = img(path); tex.extension = "EXTEND"
    bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = strength
    bsdf.inputs["Roughness"].default_value = 0.04          # vitre
    bsdf.inputs["Metallic"].default_value = 0.0

def brushed(matname):
    m = bpy.data.materials[matname]; nt = m.node_tree
    bsdf = next(nd for nd in nt.nodes if nd.type == "BSDF_PRINCIPLED")
    tex = next(nd for nd in nt.nodes if nd.type == "TEX_IMAGE")
    tex.image = img(os.path.join(root, "screens", "brushed_anthracite.jpg"))
    bsdf.inputs["Metallic"].default_value = 0.5; bsdf.inputs["Roughness"].default_value = 0.38

screen("ecran_milieu", os.path.join(root, "screens", "d3v2.jpg"))
screen("ecran_milieu.003", os.path.join(root, "screens", "back.jpg"))
brushed("texture_strie"); brushed("texture_strie.001")

# --- pivot au centre de l'appareil
dev = bpy.data.objects["Empty.008"]
pts = [o.matrix_world @ mathutils.Vector(c) for o in dev.children_recursive if o.type == "MESH" for c in o.bound_box]
ctr = sum(pts, mathutils.Vector()) / len(pts)
piv = bpy.data.objects.new("pivot_turntable", None); sc.collection.objects.link(piv); piv.location = (ctr.x, ctr.y, ctr.z)
bpy.context.view_layer.update()
mw = dev.matrix_world.copy(); dev.parent = piv; dev.matrix_world = mw

os.makedirs(out, exist_ok=True)
for i in range(n):
    if only is not None and i not in only: continue
    piv.rotation_euler = (0, 0, 2 * math.pi * i / n)
    sc.render.filepath = os.path.join(out, f"f{i:02d}.png")
    t = time.time(); bpy.ops.render.render(write_still=True)
    print(f"IMAGE {i} {time.time()-t:.1f}s", flush=True)
