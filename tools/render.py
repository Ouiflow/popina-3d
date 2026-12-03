"""Rend un GLB local exactement comme le site (Three.js r147, mêmes réglages que dist/materiel3d.js v1.13) :
nettoyage des meshes éloignés, écrans émissifs hors tone mapping, éclairage LIGHT, filtrage anisotrope.
Éclairage via la variable RCFG (JSON) : tone aces|agx, expo, envI, hdr (chemin .hdr ou null), lights [[x,y,z,intensité]], amb.
Usage : python3 tools/render.py fichier.glb prefixe '[{"id":"a","rotX":0,"rotY":1.5708,"fit":1.35,"camY":0.1,"lookY":0}]' [taille=1200]
Sorties : prefixe{id}.png (taille×taille, fond transparent)."""
import base64, io, json, sys
from playwright.sync_api import sync_playwright
from PIL import Image
glb, prefix, variants = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
size = int(sys.argv[4]) if len(sys.argv) > 4 else 1200
HTML = """<!doctype html><html><body style="margin:0">
<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/GLTFLoader.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/DRACOLoader.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/environments/RoomEnvironment.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/RGBELoader.js"></script>
<script>
const C=JSON.parse('%CFG%');
const AGX=`vec3 agxContrast(vec3 x){vec3 x2=x*x;vec3 x4=x2*x2;return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232;}
vec3 CustomToneMapping(vec3 color){
 const mat3 S2R=mat3(vec3(0.6274,0.0691,0.0164),vec3(0.3293,0.9195,0.0880),vec3(0.0433,0.0113,0.8956));
 const mat3 R2S=mat3(vec3(1.6605,-0.1246,-0.0182),vec3(-0.5876,1.1329,-0.1006),vec3(-0.0728,-0.0083,1.1187));
 const mat3 Ins=mat3(vec3(0.856627153315983,0.137318972929847,0.11189821299995),vec3(0.0951212405381588,0.761241990602591,0.0767994186031903),vec3(0.0482516061458583,0.101439036467562,0.811302368396859));
 const mat3 Outs=mat3(vec3(1.1271005818144368,-0.1413297634984383,-0.14132976349843826),vec3(-0.11060664309660323,1.157823702216272,-0.11060664309660294),vec3(-0.016493938717834573,-0.016493938717834257,1.2519364065950405));
 color*=toneMappingExposure; color=S2R*color; color=Ins*color; color=max(color,1e-10); color=log2(color);
 color=(color+12.47393)/(4.026069+12.47393); color=clamp(color,0.,1.); color=agxContrast(color); color=Outs*color;
 color=pow(max(vec3(0.),color),vec3(2.2)); color=R2S*color; return clamp(color,0.,1.);}`;
if(C.tone==='agx') THREE.ShaderChunk.tonemapping_pars_fragment=THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',AGX);
const L={env:C.envI};
const GRAIN_FN=`varying vec3 vGrainPos;
float gh(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float gn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
function addGrain(m,strength,scale,rvar){
 m.onBeforeCompile=sh=>{ sh.uniforms.uGrain={value:strength}; sh.uniforms.uScale={value:scale}; sh.uniforms.uRvar={value:rvar};
  sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>\nvarying vec3 vGrainPos;`).replace('#include <begin_vertex>',`#include <begin_vertex>\nvGrainPos=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>\nuniform float uGrain;uniform float uScale;uniform float uRvar;\n`+GRAIN_FN)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*(1.0+uRvar*(gn(vGrainPos*uScale*0.25)-0.5)),0.04,1.0);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 { float h=gn(vGrainPos*uScale)*0.6+gn(vGrainPos*uScale*2.7)*0.4;
   vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition); float hx=dFdx(h),hy=dFdy(h);
   vec3 r1=cross(dpy,normal),r2=cross(normal,dpx); float det=dot(dpx,r1);
   vec3 g=sign(det)*(hx*r1+hy*r2); normal=normalize(abs(det)*normal-g*uGrain); }`); };
 m.customProgramCacheKey=()=>'grain'+strength+'_'+scale; m.needsUpdate=true; }
function shadowTex(){ const c=document.createElement('canvas'); c.width=c.height=256; const x=c.getContext('2d');
 const g=x.createRadialGradient(128,128,0,128,128,128); g.addColorStop(0,'rgba(0,0,0,1)'); g.addColorStop(0.45,'rgba(0,0,0,0.55)'); g.addColorStop(1,'rgba(0,0,0,0)');
 x.fillStyle=g; x.fillRect(0,0,256,256); const t=new THREE.CanvasTexture(c); return t; }
const draco=new THREE.DRACOLoader(); draco.setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/gltf/");
const loader=new THREE.GLTFLoader(); loader.setDRACOLoader(draco);
window.go=async(ps,size)=>{ const out={};
 const canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
 const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true}); r.setPixelRatio(1); r.setSize(size,size,false);
 r.outputEncoding=THREE.sRGBEncoding; r.toneMapping=C.tone==='agx'?THREE.CustomToneMapping:THREE.ACESFilmicToneMapping; r.toneMappingExposure=C.expo; r.setClearColor(0,0);
 const pm=new THREE.PMREMGenerator(r); let env; if(C.hdr){ const h=await new Promise((res,rej)=>new THREE.RGBELoader().load('https://local.test/env.hdr',res,undefined,rej)); h.mapping=THREE.EquirectangularReflectionMapping; env=pm.fromEquirectangular(h).texture; h.dispose(); } else env=pm.fromScene(new THREE.RoomEnvironment(),0.04).texture;
 const aniso=Math.min(8,r.capabilities.getMaxAnisotropy());
 for(const p of ps){
  const gltf=await new Promise((res,rej)=>loader.load("https://local.test/model.glb",res,undefined,rej));
  const model=gltf.scene; model.rotation.set(p.rotX,p.rotY,0); model.updateMatrixWorld(true); const meshes=[];
  model.traverse(n=>{ if(!n.isMesh) return; meshes.push({n,box:new THREE.Box3().setFromObject(n)});
   (Array.isArray(n.material)?n.material:[n.material]).forEach(m=>{ if(!m) return;
    if(m.emissiveMap){ m.toneMapped=false; if(m.color) m.color.setRGB(0,0,0); m.emissive.setRGB(1,1,1); m.emissiveIntensity=1; m.envMapIntensity=0; m.roughness=1; if(m.specularIntensity!==undefined) m.specularIntensity=0; m.polygonOffset=true; m.polygonOffsetFactor=-2; m.polygonOffsetUnits=-8; }
    else { m.envMapIntensity=L.env; if(m.userData&&m.userData.m3dFront){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-4;} }
    ["map","emissiveMap"].forEach(k=>{ if(m[k]){ m[k].anisotropy=aniso; m[k].needsUpdate=true; } });
    if(m.emissiveMap && C.glass){ m.clearcoat=1; m.clearcoatRoughness=0.06; m.envMapIntensity=C.glass; }
    if(!m.emissiveMap && C.grain && !(m.name||'').startsWith('material')){ const metal=(m.metalness||0)>0.3; addGrain(m, C.grain*(metal?0.6:1), C.gscale||90, C.rvar||0.25); }
   }); });
  const diag=b=>b.getSize(new THREE.Vector3()).length(); const main=meshes.reduce((a,m)=>diag(m.box)>diag(a.box)?m:a,meshes[0]);
  const zone=main.box.clone().expandByScalar(diag(main.box)*0.25);
  meshes.forEach(m=>{ if(!zone.containsPoint(m.box.getCenter(new THREE.Vector3()))&&m.n.parent) m.n.parent.remove(m.n); });
  const s=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()); model.scale.setScalar(1.8/Math.max(s.x,s.y,s.z));
  model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()));
  const holder=new THREE.Group(); holder.add(model);
  if(C.shadow){ const bb=new THREE.Box3().setFromObject(model); const sz=bb.getSize(new THREE.Vector3());
   const pl=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadowTex(),transparent:true,opacity:C.shadow,depthWrite:false,toneMapped:false,color:0x000000}));
   pl.rotation.x=-Math.PI/2; pl.position.y=bb.min.y+0.002; pl.scale.set(sz.x*1.35,sz.z*1.35,1); pl.renderOrder=-1; holder.add(pl); }
  const sc=new THREE.Scene(); sc.environment=env;
  C.lights.forEach(([x,y,z,i])=>{ const l=new THREE.DirectionalLight(0xffffff,i); l.position.set(x,y,z); sc.add(l); }); if(C.amb) sc.add(new THREE.AmbientLight(0xffffff,C.amb)); if(C.envRot) sc.environment && (env.rotation=C.envRot);
  const g=new THREE.Group(); g.add(holder); g.rotation.y=-0.55; sc.add(g);
  const cam=new THREE.PerspectiveCamera(28,1,0.1,100); cam.position.set(0,p.camY,(0.9/Math.tan(14*Math.PI/180))*p.fit); cam.lookAt(0,p.lookY,0);
  r.render(sc,cam); out[p.id]=canvas.toDataURL('image/png'); }
 return out; };
</script></body></html>"""
import os
CFG = os.environ.get("RCFG", '{"tone":"aces","expo":1,"envI":0.45,"hdr":null,"lights":[[2,3,2,1.6],[-2,1,-2,0.35]],"amb":0.1}')
HTML = HTML.replace("%CFG%", CFG)
hdr = json.loads(CFG).get("hdr")
hdrdata = open(hdr, "rb").read() if hdr else b""
data = open(glb, "rb").read()
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page()
    pg.route("https://local.test/model.glb", lambda r: r.fulfill(status=200, body=data, headers={"Content-Type": "model/gltf-binary", "Access-Control-Allow-Origin": "*"}))
    pg.route("https://local.test/env.hdr", lambda r: r.fulfill(status=200, body=hdrdata, headers={"Content-Type": "application/octet-stream", "Access-Control-Allow-Origin": "*"}))
    pg.set_content(HTML, wait_until="networkidle")
    pg.wait_for_function("!!(window.THREE && THREE.RoomEnvironment && THREE.GLTFLoader && THREE.RGBELoader)")
    imgs = pg.evaluate("([p,s]) => window.go(p,s)", [variants, size]); b.close()
for k, u in imgs.items():
    Image.open(io.BytesIO(base64.b64decode(u.split(",", 1)[1]))).save(f"{prefix}{k}.png")
print("ok", sorted(imgs))
