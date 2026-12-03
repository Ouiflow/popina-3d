/*!
 * Popina · section « Matériel 3D » — VERSION EXPÉRIMENTALE « réalisme » (page /test-3d-realiste uniquement)
 * Ajouts : grain microbillé sur les coques, ombre douce au sol, vitre sur les écrans, HDRI 512.
 * Dépôt : github.com/Ouiflow/popina-3d · fichier dist/materiel3d.js
 *
 * Le contenu (textes, visuels, réglages 3D) vit dans les components Webflow.
 * Ce script ne fait que le comportement : défilement épinglé, fiches actives,
 * rendu 3D (Three.js r147), vue d'ensemble et images de secours.
 *
 * Structure attendue (générée par Webflow) :
 *   section[data-materiel3d]
 *     .materiel3d_stage > .materiel3d_inner
 *       .materiel3d_layout
 *         .materiel3d_list > [data-materiel3d-product] × N   (data-glb, data-rot-x, data-rot-y, data-fit, data-cam-y, data-look-y)
 *         .materiel3d_viz
 *         [data-materiel3d-prev] [data-materiel3d-next]
 *       .materiel3d_overview > .materiel3d_overview-head, .materiel3d_overview-grid, .materiel3d_overview-cta
 */
(() => {
  "use strict";
  if (window.__materiel3dInit) return;
  const section = document.querySelector("[data-materiel3d]");
  if (!section) return;
  window.__materiel3dInit = true;

  /* ============ CONFIG ============ */
  const GLB_BASE = "https://cdn.jsdelivr.net/gh/Ouiflow/popina-3d@090779ed909f5d3a95a3018270e0a3efcd766ec9/glb/";
  const THREE_BASE = "https://cdn.jsdelivr.net/npm/three@0.147.0/";
  const THREE_QUARTER = -0.55;
  /* Défilement : chaque produit occupe un écran de scroll. Vue d'ensemble : sur desktop, courte pause
     avant de rendre la main ; sur mobile, la liste défile directement, sans temps mort au début ni à la fin. */
  const OVERVIEW_HOLD_DESKTOP = 0.4;
  const OVERVIEW_LEAD_MOBILE = 0.05;
  const MOBILE_MQ = window.matchMedia("(max-width: 991px)");
  const REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  /* Écrans tactiles (téléphones, tablettes) : 30 images/s suffisent pour la rotation lente, la batterie dure plus */
  const MIN_FRAME_MS = FINE_POINTER ? 0 : 1000 / 30 - 2;

  /* Le CSS de mise en page (épinglage, fiche active, mobile) est dans le component
     Webflow (embed de style) : il s'applique dès le rendu, sans attendre ce script.
     Source : dist/materiel3d.css */
  
  /* ============ DOM ============ */
  const stage = section.querySelector(".materiel3d_stage");
  const layout = section.querySelector(".materiel3d_layout");
  const list = section.querySelector(".materiel3d_list");
  const viz = section.querySelector(".materiel3d_viz");
  const overview = section.querySelector(".materiel3d_overview");
  const overviewGrid = section.querySelector(".materiel3d_overview-grid");
  const prevBtn = section.querySelector("[data-materiel3d-prev]");
  const nextBtn = section.querySelector("[data-materiel3d-next]");
  const navbar = document.querySelector(".top-wrapper");
  const productEls = Array.from(section.querySelectorAll("[data-materiel3d-product]"));
  if (!stage || !layout || !list || !viz || !overview || !productEls.length) return;

  const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
  const text = (el, sel) => { const n = el.querySelector(sel); return n ? n.textContent.trim() : ""; };
  const imgSrc = (img) => img ? (img.currentSrc || img.getAttribute("src") || "") : "";

  const products = productEls.map((el, i) => ({
    i, el,
    id: "p" + i,
    name: text(el, ".materiel3d_product-title") || text(el, ".materiel3d_product-label"),
    chip: text(el, ".tag"),
    glb: (el.getAttribute("data-glb") || "").trim(),
    rotX: num(el.getAttribute("data-rot-x"), 0),
    rotY: num(el.getAttribute("data-rot-y"), 0),
    fit: num(el.getAttribute("data-fit"), 1.3),
    camY: num(el.getAttribute("data-cam-y"), 0.1),
    lookY: num(el.getAttribute("data-look-y"), 0),
    posterImg: el.querySelector(".materiel3d_product-poster"),
    thumbImg: el.querySelector(".materiel3d_product-thumb")
  }));
  const N = products.length;
  const OVERVIEW = N;
  const TOTAL = N + 1;

  /* Images de secours de la vue principale : copies des visuels Webflow (srcset compris) */
  const posters = products.map(p => {
    let img;
    if (p.posterImg) {
      img = p.posterImg.cloneNode(true);
      img.removeAttribute("id");
      img.className = "m3d-poster";
      img.setAttribute("sizes", "(max-width: 991px) 100vw, 60vw");
    } else {
      img = document.createElement("img");
      img.className = "m3d-poster";
    }
    img.setAttribute("aria-hidden", "true");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    viz.appendChild(img);
    return img;
  });

  /* Vue d'ensemble : une carte par produit (nom en <p> : les H3 sont dans les fiches) */
  const miniCanvases = products.map((p, i) => {
    const card = document.createElement("div");
    card.className = "m3d-card";
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", p.name);
    canvas.dataset.thumb = imgSrc(p.thumbImg);
    const chip = document.createElement("div");
    chip.className = "tag is-plain";
    chip.textContent = p.chip;
    const name = document.createElement("p");
    name.className = "m3d-card-name";
    name.textContent = p.name;
    card.append(canvas, chip, name);
    card.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") minis[i].hovered = true; });
    card.addEventListener("pointerleave", () => { minis[i].hovered = false; });
    if (overviewGrid) overviewGrid.appendChild(card);
    return canvas;
  });

  const canvas3d = document.createElement("canvas");
  canvas3d.className = "m3d-canvas";
  canvas3d.setAttribute("aria-label", "Visuel 3D du produit sélectionné");
  viz.appendChild(canvas3d);

  section.classList.add("is-ready");

  /* ============ ÉTAT ============ */
  let state = 0;
  let threeReady = false, threePromise = null;
  let renderer = null, scene = null, camera = null, loader = null, currentModel = null;
  const loaded = new Map(), loading = new Map(), ready3d = new Set();
  const rotation = { y: THREE_QUARTER };
  let crossfade = 1, camDist = 3.4, camDistT = 3.4, camY = 0.1, camYT = 0.1, lookY = 0, lookYT = 0;
  let enterDir = 1, entryY = 0, entrySpin = 0;
  let tiltX = 0, tiltY = 0, tiltXT = 0, tiltYT = 0;
  let userRot = 0, userVel = 0, dragging = false, zoom = 1, zoomT = 1;
  let visible = false, loopRunning = false, lastTs = 0;
  let mainW = 0, mainH = 0, mainRatio = 0;
  let navH = 0, stageH = 0, slot = 0, ovOverflow = 0, ovOffset = 0;
  let navSource = "scroll", scrollTarget = null, scrollTimer = null;
  let envTex = null, miniScene = null, miniCamera = null, minisReady = false, bufSize = null;
  const minis = products.map(() => ({ model: null, rot: THREE_QUARTER, speed: 0, hovered: false, dirty: true, ctx: null, w: 0, h: 0 }));

  /* ============ THREE ============ */
  /* Netteté : jusqu'à ×2 sur ordinateur (écrans Retina), ×1,5 sur tactile (GPU de téléphone, batterie) */
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, FINE_POINTER ? 2 : 1.5);
  /* Éclairage « studio » repris du fichier Blender de Popina (caisse_D3.blend) :
     HDRI studio_small_06 (Poly Haven, CC0) réduite à 256 px, 2 lumières placées comme leurs area lights
     (principale à gauche devant, contre-jour en haut à droite derrière), rendu des couleurs AgX comme Blender. */
  const STUDIO = { hdr: GLB_BASE + "studio_512.hdr", exposure: 1.15, env: 1, lights: [[-0.73, 0.12, 0.67, 0.6], [0.4, 0.79, -0.47, 1.0]] };
  /* AgX (tone mapping par défaut de Blender), absent de Three.js r147 : version de three r160, sous licence MIT */
  const AGX_GLSL = `vec3 agxContrast(vec3 x){vec3 x2=x*x;vec3 x4=x2*x2;return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232;}
vec3 CustomToneMapping(vec3 color){
 const mat3 S2R=mat3(vec3(0.6274,0.0691,0.0164),vec3(0.3293,0.9195,0.0880),vec3(0.0433,0.0113,0.8956));
 const mat3 R2S=mat3(vec3(1.6605,-0.1246,-0.0182),vec3(-0.5876,1.1329,-0.1006),vec3(-0.0728,-0.0083,1.1187));
 const mat3 Ins=mat3(vec3(0.856627153315983,0.137318972929847,0.11189821299995),vec3(0.0951212405381588,0.761241990602591,0.0767994186031903),vec3(0.0482516061458583,0.101439036467562,0.811302368396859));
 const mat3 Outs=mat3(vec3(1.1271005818144368,-0.1413297634984383,-0.14132976349843826),vec3(-0.11060664309660323,1.157823702216272,-0.11060664309660294),vec3(-0.016493938717834573,-0.016493938717834257,1.2519364065950405));
 color*=toneMappingExposure; color=S2R*color; color=Ins*color; color=max(color,1e-10); color=log2(color);
 color=(color+12.47393)/16.5; color=clamp(color,0.,1.); color=agxContrast(color); color=Outs*color;
 color=pow(max(vec3(0.),color),vec3(2.2)); color=R2S*color; return clamp(color,0.,1.);}`;
  let envPromise = null;
  /* Réalisme : grain microbillé (relief + légère variation de brillance, procédural, accroché à l'objet),
     ombre de contact douce sous l'appareil, vitre (vernis) sur les écrans. */
  const REAL = { grain: 0.00015, grainScale: 360, roughVar: 0.1, shadow: 0.45, glass: 1 };
  const GRAIN_GLSL = `varying vec3 vGrainPos;
float gh(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float gn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  function addGrain(m) {
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrainPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrainPos=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + GRAIN_GLSL)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(1.0+" + REAL.roughVar.toFixed(3) + "*(gn(vGrainPos*" + (REAL.grainScale / 4).toFixed(1) + ")-0.5)),0.04,1.0);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ float h=gn(vGrainPos*${REAL.grainScale.toFixed(1)})*0.6+gn(vGrainPos*${(REAL.grainScale * 2.7).toFixed(1)})*0.4;
  vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition); float hx=dFdx(h),hy=dFdy(h);
  vec3 r1=cross(dpy,normal),r2=cross(normal,dpx); float det=dot(dpx,r1);
  vec3 g=sign(det)*(hx*r1+hy*r2); normal=normalize(abs(det)*normal-g*${REAL.grain.toFixed(6)}); }`);
    };
    m.customProgramCacheKey = () => "m3d-grain";
  }
  /* Rotation précalculée (rendu Cycles depuis le .blend de Popina) : une série d'images remplace le modèle
     temps réel pour les produits listés ici. Image i = appareil tourné de i × 360/n degrés. */
  const TURN = { "caisse_sunmi_D3.glb": { url: GLB_BASE + "turntable/d3/f", n: 72, ext: ".webp", start: 0 } };
  const seqs = new Map();
  let activeSeq = null;
  function seqFor(p) {
    const t = TURN[p.glb]; if (!t) return null;
    let sq = seqs.get(p.id); if (sq) return sq;
    // canevas 2D : images décodées une fois (ImageBitmap) puis fondu entre les deux images voisines
    const el = document.createElement("canvas");
    el.className = "m3d-poster m3d-seq"; el.setAttribute("aria-hidden", "true");
    viz.insertBefore(el, canvas3d);
    // fichiers gardés compressés (blobs) ; seules les images proches de l'angle affiché sont décodées
    sq = { t, el, ctx: el.getContext("2d"), blobs: new Array(t.n), bmps: new Array(t.n), dec: new Set(), pos: -1, w: 0, h: 0, first: null, all: null };
    const pad = i => String(i).padStart(2, "0");
    const load = i => fetch(t.url + pad(i) + t.ext).then(r => r.blob())
      .then(b => { sq.blobs[i] = b; if (i === t.start) return decodeSeq(sq, i); }).catch(() => {});
    sq.first = load(t.start).then(() => sq);
    // le reste par lots de 6 pour ne pas saturer le réseau
    sq.all = sq.first.then(async () => {
      const rest = Array.from({ length: t.n }, (_, i) => (t.start + i) % t.n).slice(1);
      for (let j = 0; j < rest.length; j += 6) await Promise.all(rest.slice(j, j + 6).map(load));
      return sq;
    });
    seqs.set(p.id, sq);
    return sq;
  }
  const SEQ_KEEP = 8;
  function decodeSeq(sq, i) {
    if (sq.bmps[i] || sq.dec.has(i) || !sq.blobs[i]) return;
    sq.dec.add(i);
    return createImageBitmap(sq.blobs[i]).then(bm => { sq.bmps[i] = bm; sq.pos = -1; }).catch(() => {}).finally(() => sq.dec.delete(i));
  }
  function keepNear(sq, i0) {
    const n = sq.t.n, dist = j => Math.min((j - i0 + n) % n, (i0 - j + n) % n);
    for (let d = -2; d <= 3; d++) decodeSeq(sq, (i0 + d + n) % n);
    sq.bmps.forEach((bm, j) => { if (bm && j !== sq.t.start && dist(j) > SEQ_KEEP) { bm.close && bm.close(); sq.bmps[j] = undefined; } });
  }
  function nearestBmp(sq, i) {
    const n = sq.t.n;
    for (let d = 0; d < n; d++) { const a = sq.bmps[(i + d) % n] || sq.bmps[(i - d + n) % n]; if (a) return a; }
    return null;
  }
  function drawSeq(sq, pos) {
    const el = sq.el, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
    if (!w || !h) return;
    if (w !== sq.w || h !== sq.h) { el.width = sq.w = w; el.height = sq.h = h; sq.pos = -1; }
    if (Math.abs(pos - sq.pos) < 0.004) return;
    sq.pos = pos;
    const n = sq.t.n, i0 = Math.floor(pos) % n, i1 = (i0 + 1) % n, f = pos - Math.floor(pos);
    if (i0 !== sq.i0) { sq.i0 = i0; keepNear(sq, i0); }
    const A = sq.bmps[i0], B = sq.bmps[i1];
    const c = sq.ctx; c.clearRect(0, 0, w, h);
    const base = A || nearestBmp(sq, i0); if (!base) return;
    const k = Math.min(w / base.width, h / base.height), dw = base.width * k, dh = base.height * k, x = (w - dw) / 2, y = (h - dh) / 2;
    c.imageSmoothingQuality = "high";
    if (A && B && f > 0.01) {
      c.globalAlpha = 1; c.drawImage(A, x, y, dw, dh);
      c.globalAlpha = f; c.drawImage(B, x, y, dw, dh);
      c.globalAlpha = 1;
    } else c.drawImage(base, x, y, dw, dh);
  }
  function drawSeqMini(i) {
    const sq = seqs.get(products[i].id), m = minis[i];
    if (!sq || !m.ctx || !m.w) return;
    const im = sq.bmps[sq.t.start]; if (!im) return;
    const k = Math.min(m.w / im.width, m.h / im.height);
    const w = im.width * k, h = im.height * k;
    m.ctx.clearRect(0, 0, m.w, m.h); m.ctx.drawImage(im, (m.w - w) / 2, (m.h - h) / 2, w, h);
    const c = miniCanvases[i]; c.dataset.drawn = "1"; c.style.backgroundImage = "none";
  }
  let shadowTexture = null;
  function contactShadow(model) {
    if (!shadowTexture) {
      const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.45, "rgba(0,0,0,0.55)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(0, 0, 256, 256); shadowTexture = new THREE.CanvasTexture(c);
    }
    const bb = new THREE.Box3().setFromObject(model), sz = bb.getSize(new THREE.Vector3());
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture, color: 0x000000, transparent: true, opacity: REAL.shadow, depthWrite: false, toneMapped: false }));
    pl.rotation.x = -Math.PI / 2; pl.position.y = bb.min.y + 0.002; pl.scale.set(sz.x * 1.35, sz.z * 1.35, 1); pl.renderOrder = -1;
    return pl;
  }
  /* Vignettes : rendues 2× plus grandes puis réduites (texte des écrans net, rendu seulement quand elles bougent) */
  const MINI_SS = 2;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function showThumbs() {
    miniCanvases.forEach(c => { if (!c.dataset.drawn && c.dataset.thumb) c.style.backgroundImage = "url(\"" + c.dataset.thumb + "\")"; });
  }

  function loadThree() {
    if (threePromise) return threePromise;
    showThumbs();
    threePromise = loadScript(THREE_BASE + "build/three.min.js")
      .then(() => Promise.all([
        loadScript(THREE_BASE + "examples/js/loaders/GLTFLoader.js"),
        loadScript(THREE_BASE + "examples/js/loaders/DRACOLoader.js"),
        loadScript(THREE_BASE + "examples/js/environments/RoomEnvironment.js"),
        loadScript(THREE_BASE + "examples/js/loaders/RGBELoader.js")
      ]))
      .then(initThree)
      .catch(err => console.warn("materiel3d : Three.js non chargé, images de secours conservées", err));
    return threePromise;
  }

  /* Environnement studio (HDRI) ; si le fichier ne charge pas, éclairage de pièce générique */
  function loadEnvironment(r) {
    return new Promise(resolve => {
      const pm = new THREE.PMREMGenerator(r);
      const fallback = () => { const t = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; pm.dispose(); resolve(t); };
      try {
        new THREE.RGBELoader().load(STUDIO.hdr, hdr => {
          hdr.mapping = THREE.EquirectangularReflectionMapping;
          const t = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose(); resolve(t);
        }, undefined, err => { console.warn("materiel3d : HDRI non chargée, éclairage de secours", err); fallback(); });
      } catch (e) { fallback(); }
    });
  }

  /* Mêmes lumières pour la vue principale et les vignettes : les shaders compilés une fois servent aux deux scènes */
  function addLights(s) {
    STUDIO.lights.forEach(([x, y, z, i]) => { const l = new THREE.DirectionalLight(0xffffff, i); l.position.set(x, y, z); s.add(l); });
  }

  function setupRenderer(r) {
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.CustomToneMapping;
    r.toneMappingExposure = STUDIO.exposure;
    r.setClearColor(0x000000, 0);
  }

  function initThree() {
    THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment
      .replace("vec3 CustomToneMapping( vec3 color ) { return color; }", AGX_GLSL);
    renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, alpha: true, powerPreference: "high-performance" });
    setupRenderer(renderer);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    envPromise = loadEnvironment(renderer).then(t => { envTex = t; scene.environment = t; if (miniScene) miniScene.environment = t; return t; });
    addLights(scene);
    const draco = new THREE.DRACOLoader();
    draco.setDecoderPath(THREE_BASE + "examples/js/libs/draco/gltf/");
    loader = new THREE.GLTFLoader();
    loader.setDRACOLoader(draco);
    threeReady = true;
    sizeRenderer();
    showProduct(Math.min(state, N - 1), false);
    camDist = camDistT; camY = camYT; lookY = lookYT;
    if (state === OVERVIEW) enterOverview();
    prefetchAround(state);
    startLoop();
  }

  function loadProduct(p) {
    if (loaded.has(p.id)) return Promise.resolve(loaded.get(p.id));
    if (loading.has(p.id)) return loading.get(p.id);
    const promise = new Promise(resolve => {
      if (!p.glb) { resolve(null); return; }
      loader.load(GLB_BASE + p.glb, gltf => {
        const root = new THREE.Group();
        const model = gltf.scene;
        model.rotation.set(p.rotX, p.rotY, 0);
        model.updateMatrixWorld(true);
        const meshes = [];
        model.traverse(n => {
          if (!n.isMesh) return;
          meshes.push({ n, box: new THREE.Box3().setFromObject(n) });
          // Surfaces quasi coplanaires (évite les vagues noires) : l'écran (image émissive) passe devant tout,
          // puis les vitres marquées extras.m3dFront dans le GLB passent devant la coque.
          (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => {
            if (!m) return;
            if (m.emissiveMap) {
              // Écran : couleurs exactes de l'image (bleu #0036ED…) → hors tone mapping, 100 % émissif, sans lumière ni reflet ajoutés
              m.toneMapped = false;
              if (m.color) m.color.setRGB(0, 0, 0);
              m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 1;
              m.envMapIntensity = 0; m.roughness = 1;
              if (m.specularIntensity !== undefined) m.specularIntensity = 0;
              m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8;
              if (m.isMeshPhysicalMaterial) { m.clearcoat = 1; m.clearcoatRoughness = 0.06; m.envMapIntensity = REAL.glass; } // vitre
              // Texte net même quand l'écran est vu en biais ou en petit (vignettes)
              const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
              [m.emissiveMap, m.map].forEach(t => { if (t && t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; } });
            }
            else {
              m.envMapIntensity = STUDIO.env;
              if (!/^material\d/.test(m.name || "") && !m.transparent) addGrain(m); // pas sur les logos en relief
              if (m.userData && m.userData.m3dFront) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }
            }
          });
        });
        if (meshes.length) {
          const diag = b => b.getSize(new THREE.Vector3()).length();
          const main = meshes.reduce((a, m) => diag(m.box) > diag(a.box) ? m : a, meshes[0]);
          const zone = main.box.clone().expandByScalar(diag(main.box) * 0.25);
          meshes.forEach(m => { if (!zone.containsPoint(m.box.getCenter(new THREE.Vector3())) && m.n.parent) m.n.parent.remove(m.n); });
        }
        const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
        model.scale.setScalar(1.8 / Math.max(size.x, size.y, size.z));
        const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
        model.position.sub(center);
        root.add(model);
        root.add(contactShadow(model));
        const entry = { root, p };
        loaded.set(p.id, entry);
        warmUp(root);
        resolve(entry);
      }, undefined, err => { console.warn("materiel3d : modèle non chargé", p.glb, err); resolve(null); });
    });
    loading.set(p.id, promise);
    return promise;
  }

  const idle = window.requestIdleCallback ? (cb => window.requestIdleCallback(cb, { timeout: 1500 })) : (cb => setTimeout(cb, 200));

  /* Envoie textures et shaders au GPU pendant un temps mort, pas au moment où le modèle apparaît (évite l'à-coup) */
  function warmUp(root) {
    idle(() => {
      if (!renderer) return;
      root.traverse(n => {
        if (!n.isMesh) return;
        (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => {
          if (!m) return;
          ["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "aoMap"].forEach(k => { if (m[k]) renderer.initTexture(m[k]); });
        });
      });
      const inScene = root.parent === scene;
      if (!inScene) scene.add(root);
      renderer.compile(scene, camera);
      if (!inScene) scene.remove(root);
    });
  }

  /* Chargement à la demande : le produit affiché + le suivant (et le précédent) pendant les temps morts.
     Les 5 modèles ne sont tous chargés qu'à l'approche de la vue d'ensemble. */
  function prefetchAround(idx) {
    if (!threeReady) return;
    const wanted = idx >= N - 1 ? products.map(p => p.i) : [idx + 1, idx - 1];
    wanted.forEach(k => {
      const p = products[k];
      if (p && TURN[p.glb]) { idle(() => seqFor(p)); return; }
      if (p && !loading.has(p.id)) idle(() => loadProduct(p));
    });
  }

  /* ============ VUE PRINCIPALE ============ */
  function updatePosters() {
    const idx = Math.min(state, N - 1);
    posters.forEach((img, i) => img.classList.toggle("is-shown", i === idx && !ready3d.has(i)));
    seqs.forEach(sq => sq.el.classList.toggle("is-shown", sq === activeSeq && state !== OVERVIEW));
  }

  function targetCamera(p) {
    camDistT = (0.9 / Math.tan(camera.fov * Math.PI / 360)) * p.fit;
    camYT = p.camY;
    lookYT = p.lookY;
  }

  function sizeRenderer() {
    if (!renderer) return;
    const w = Math.max(1, canvas3d.clientWidth), h = Math.max(1, canvas3d.clientHeight), r = pixelRatio();
    if (w === mainW && h === mainH && r === mainRatio) return;
    mainW = w; mainH = h; mainRatio = r;
    renderer.setPixelRatio(r);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function showProduct(idx, smooth) {
    if (!threeReady || idx >= N) return;
    const p = products[idx];
    targetCamera(p);
    const sq = seqFor(p);
    if (sq) {
      // produit en rotation précalculée : pas de modèle temps réel
      if (currentModel) { scene.remove(currentModel); currentModel = null; }
      activeSeq = sq;
      sq.first.then(() => {
        if (state !== idx) return;
        ready3d.add(idx); updatePosters();
        userRot = 0; userVel = 0; rotation.y = THREE_QUARTER;
      });
      return;
    }
    activeSeq = null; updatePosters();
    if (currentModel && !loaded.has(p.id)) { scene.remove(currentModel); currentModel = null; }
    // le modèle n'apparaît qu'avec l'éclairage studio prêt (sinon il changerait d'aspect à l'écran)
    Promise.all([loadProduct(p), envPromise]).then(([entry]) => {
      if (!entry || state !== idx) return;
      if (currentModel && currentModel !== entry.root) scene.remove(currentModel);
      currentModel = entry.root;
      scene.add(currentModel);
      ready3d.add(idx);
      updatePosters();
      const animate = smooth && !REDUCE_MOTION;
      crossfade = smooth ? 0 : 1;
      entryY = animate ? enterDir * -0.55 : 0;
      entrySpin = animate ? enterDir * 0.5 : 0;
      userRot = 0; userVel = 0; zoomT = 1;
      rotation.y = THREE_QUARTER;
    });
  }

  function renderMain(dt) {
    const k = 1 - Math.exp(-dt * 8.5);
    camDist += (camDistT - camDist) * k;
    camY += (camYT - camY) * k;
    lookY += (lookYT - lookY) * k;
    crossfade += (1 - crossfade) * k;
    zoom += (zoomT - zoom) * k;
    camera.position.set(0, camY, camDist * zoom);
    camera.lookAt(0, lookY, 0);
    if (!dragging && !REDUCE_MOTION) rotation.y += dt * 0.12;
    if (!dragging) { userRot += userVel * dt; userVel *= Math.exp(-dt * 3.5); }
    const kt = 1 - Math.exp(-dt * 5);
    tiltX += (tiltXT - tiltX) * kt;
    tiltY += (tiltYT - tiltY) * kt;
    entryY *= Math.exp(-dt * 6);
    entrySpin *= Math.exp(-dt * 5);
    if (activeSeq) {
      const n = activeSeq.t.n, a = rotation.y + userRot + tiltY - THREE_QUARTER;
      const pos = ((activeSeq.t.start + a / (2 * Math.PI / n)) % n + n) % n;
      drawSeq(activeSeq, pos);
    }
    if (currentModel) {
      currentModel.rotation.y = rotation.y + userRot + tiltY + entrySpin;
      currentModel.rotation.x = tiltX;
      currentModel.position.y = entryY;
      currentModel.scale.setScalar(REDUCE_MOTION ? 1 : 0.94 + 0.06 * crossfade);
    }
    renderer.render(scene, camera);
  }

  /* ============ VIGNETTES ============
     Rendues avec le même moteur WebGL que la vue principale (un seul contexte : modèles, textures et shaders
     ne sont envoyés qu'une fois au GPU), dans un coin du canevas principal (masqué en vue d'ensemble),
     puis copiées dans le canevas 2D de chaque carte. */
  function initMinis() {
    if (minisReady) return;
    minisReady = true;
    bufSize = new THREE.Vector2();
    miniScene = new THREE.Scene();
    miniScene.environment = envTex;
    addLights(miniScene);
    miniCamera = new THREE.PerspectiveCamera(28, 11 / 12, 0.1, 100);
    miniCamera.position.set(0, 0.1, (0.9 / Math.tan(miniCamera.fov * Math.PI / 360)) * 1.15);
    miniCamera.lookAt(0, 0, 0);
    miniCanvases.forEach((c, i) => {
      const m = minis[i];
      m.ctx = c.getContext("2d");
      m.ctx.imageSmoothingEnabled = true; m.ctx.imageSmoothingQuality = "high";
      const sq = seqFor(products[i]);
      if (sq) { sq.first.then(() => drawSeqMini(i)); return; }
      loadProduct(products[i]).then(entry => {
        if (!entry) return;
        const clone = entry.root.clone(true);
        clone.position.set(0, 0, 0);
        clone.rotation.set(0, m.rot, 0);
        clone.scale.setScalar(1);
        clone.visible = false;
        miniScene.add(clone);
        m.model = clone;
        m.dirty = true;
      });
    });
  }

  function measureMinis() {
    const r = pixelRatio();
    miniCanvases.forEach((c, i) => {
      const w = Math.max(1, Math.round(c.clientWidth * r)), h = Math.max(1, Math.round(c.clientHeight * r));
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      minis[i].w = w; minis[i].h = h; minis[i].dirty = true;
      drawSeqMini(i);
    });
  }

  function enterOverview() {
    if (!threeReady) return;
    initMinis();
    measureMinis();
  }

  function renderMinis(dt) {
    if (!minisReady) return;
    let started = false;
    minis.forEach((m, i) => {
      if (!m.model || !m.w) return;
      if (m.hovered && !REDUCE_MOTION) {
        m.speed += (0.4 - m.speed) * (1 - Math.exp(-dt * 3));
        m.rot += m.speed * dt;
        m.dirty = true;
      } else {
        m.speed = 0;
        const target = THREE_QUARTER + Math.round((m.rot - THREE_QUARTER) / (Math.PI * 2)) * Math.PI * 2;
        const gap = target - m.rot;
        if (Math.abs(gap) > 0.001) { m.rot += gap * (1 - Math.exp(-dt * 4)); m.dirty = true; }
      }
      if (!m.dirty) return;
      if (!started) { started = true; beginMiniPass(); }
      m.dirty = false;
      // Suréchantillonnage : rendu MINI_SS fois plus grand puis réduit dans la carte → texte des écrans net
      const pr = renderer.getPixelRatio(), rw = m.w * MINI_SS, rh = m.h * MINI_SS;
      renderer.setViewport(0, 0, rw / pr, rh / pr);
      renderer.setScissor(0, 0, rw / pr, rh / pr);
      miniCamera.aspect = m.w / m.h;
      miniCamera.updateProjectionMatrix();
      // cadrage serré, desserré pour les appareils larges (caisse) : même marge que la vue principale
      miniCamera.position.z = (0.9 / Math.tan(miniCamera.fov * Math.PI / 360)) * Math.max(1.15, products[i].fit * 0.98);
      m.model.rotation.y = m.rot;
      m.model.visible = true;
      renderer.render(miniScene, miniCamera);
      m.model.visible = false;
      m.ctx.clearRect(0, 0, m.w, m.h);
      // WebGL dessine depuis le bas : la vignette est dans le coin inférieur gauche du canevas
      m.ctx.drawImage(renderer.domElement, 0, bufSize.y - rh, rw, rh, 0, 0, m.w, m.h);
      const c = miniCanvases[i];
      if (!c.dataset.drawn) { c.dataset.drawn = "1"; c.style.backgroundImage = "none"; }
    });
    if (started) renderer.setScissorTest(false);
  }

  /* Le canevas principal doit être au moins aussi grand que la plus grande vignette */
  function beginMiniPass() {
    const needW = Math.max(...minis.map(m => m.w)) * MINI_SS, needH = Math.max(...minis.map(m => m.h)) * MINI_SS;
    renderer.getDrawingBufferSize(bufSize);
    if (bufSize.x < needW || bufSize.y < needH) {
      const pr = renderer.getPixelRatio();
      renderer.setSize(Math.max(bufSize.x, needW) / pr, Math.max(bufSize.y, needH) / pr, false);
      renderer.getDrawingBufferSize(bufSize);
      mainW = 0; // la vue principale reprendra sa taille au retour
    }
    renderer.setScissorTest(true);
  }

  function leaveOverview() {
    if (!renderer) return;
    renderer.setScissorTest(false);
    mainW = 0;
    sizeRenderer();
  }

  /* ============ BOUCLE ============ */
  function startLoop() {
    if (loopRunning || !threeReady || !visible) return;
    loopRunning = true;
    lastTs = 0;
    requestAnimationFrame(tick);
  }

  function tick(ts) {
    if (!visible) { loopRunning = false; return; }
    if (lastTs && ts - lastTs < MIN_FRAME_MS) { requestAnimationFrame(tick); return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (state === OVERVIEW) renderMinis(dt); else renderMain(dt);
    requestAnimationFrame(tick);
  }

  /* ============ INTERACTIONS 3D ============ */
  const pointers = new Map();
  let lastX = 0, lastT = 0, pinchStart = 0, zoomAtPinch = 1;

  stage.addEventListener("pointermove", e => {
    if (!FINE_POINTER || REDUCE_MOTION) return;
    const r = stage.getBoundingClientRect();
    tiltYT = (((e.clientX - r.left) / r.width) * 2 - 1) * 0.22;
    tiltXT = (((e.clientY - r.top) / r.height) * 2 - 1) * 0.1;
  });
  stage.addEventListener("pointerleave", () => { tiltXT = 0; tiltYT = 0; });

  canvas3d.addEventListener("pointerdown", e => {
    canvas3d.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragging = true; userVel = 0; lastX = e.clientX; lastT = performance.now();
      canvas3d.classList.add("is-dragging");
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAtPinch = zoomT;
    }
  });
  canvas3d.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) zoomT = Math.min(1.6, Math.max(0.65, zoomAtPinch * pinchStart / d));
      return;
    }
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX;
    userRot += dx * 0.008;
    userVel = (dx * 0.008) / Math.max(1, now - lastT) * 1000;
    lastX = e.clientX; lastT = now;
  });
  const endPointer = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    if (pointers.size === 0) { dragging = false; canvas3d.classList.remove("is-dragging"); }
  };
  canvas3d.addEventListener("pointerup", endPointer);
  canvas3d.addEventListener("pointercancel", endPointer);
  canvas3d.addEventListener("wheel", e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    zoomT = Math.min(1.6, Math.max(0.65, zoomT * Math.exp(e.deltaY * 0.01)));
  }, { passive: false });
  canvas3d.addEventListener("dblclick", () => { zoomT = 1; userRot = 0; userVel = 0; });

  /* ============ MISE EN PAGE ============ */
  function measureNav() {
    navH = navbar ? navbar.offsetHeight : 0;
    section.style.setProperty("--m3d-nav-h", navH + "px");
  }

  function updateLayout(widthChanged) {
    measureNav();
    stageH = stage.offsetHeight;
    const mobile = MOBILE_MQ.matches;
    ovOverflow = mobile ? Math.max(0, overview.offsetHeight - stageH) : 0;
    if (widthChanged || !slot) {
      slot = stageH;
      const overviewScroll = mobile ? slot * OVERVIEW_LEAD_MOBILE * 2 + ovOverflow : slot * OVERVIEW_HOLD_DESKTOP;
      section.style.height = Math.round(stageH + N * slot + overviewScroll) + "px";
    }
    if (!mobile) setOverviewOffset(0);
  }

  /* Le défilement épinglé (position: sticky) exige qu'aucun parent ne crée de zone de défilement.
     overflow-x: clip coupe toujours le débordement horizontal (pas de scroll latéral sur mobile)
     sans créer de zone de défilement, contrairement à hidden. */
  function fixStickyParents() {
    let el = section.parentElement;
    while (el && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      if (/(hidden|auto|scroll)/.test(cs.overflowX + " " + cs.overflowY)) {
        const clipX = /(hidden|auto|scroll|clip)/.test(cs.overflowX);
        el.style.setProperty("overflow-y", "visible", "important");
        el.style.setProperty("overflow-x", clipX ? "clip" : "visible", "important");
      }
      el = el.parentElement;
    }
  }

  function measureCardHeight() {
    if (!MOBILE_MQ.matches) { section.style.removeProperty("--m3d-card-h"); return; }
    let max = 0;
    products.forEach(p => {
      const copy = p.el.cloneNode(true);
      copy.classList.add("is-active");
      copy.removeAttribute("data-m3d-role");
      copy.style.cssText = "position:absolute;visibility:hidden;height:auto;bottom:auto;transition:none";
      list.appendChild(copy);
      max = Math.max(max, copy.offsetHeight);
      copy.remove();
    });
    section.style.setProperty("--m3d-card-h", max + "px");
  }

  function slideCards() {
    const idx = Math.min(state, N - 1), mobile = MOBILE_MQ.matches;
    products.forEach((p, k) => {
      if (!mobile) { p.el.removeAttribute("data-m3d-role"); p.el.inert = false; p.el.removeAttribute("aria-hidden"); return; }
      p.el.setAttribute("data-m3d-role", k === idx ? "active" : k < idx ? "before" : "after");
      p.el.inert = k !== idx;
      if (k !== idx) p.el.setAttribute("aria-hidden", "true"); else p.el.removeAttribute("aria-hidden");
    });
  }

  let lastWidth = window.innerWidth, resizeQueued = false;
  function onResize() {
    resizeQueued = false;
    const widthChanged = window.innerWidth !== lastWidth;
    if (widthChanged) { lastWidth = window.innerWidth; measureCardHeight(); }
    updateLayout(widthChanged);
    sizeRenderer();
    if (state === OVERVIEW && minisReady) measureMinis();
    onScroll();
  }
  const queueResize = () => { if (resizeQueued) return; resizeQueued = true; requestAnimationFrame(onResize); };
  const forceRelayout = () => { lastWidth = -1; queueResize(); };

  window.addEventListener("resize", queueResize);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(queueResize);
    ro.observe(stage);
    if (navbar) ro.observe(navbar);
  }
  MOBILE_MQ.addEventListener("change", () => { slideCards(); forceRelayout(); });
  if (document.fonts) document.fonts.ready.then(forceRelayout);

  /* ============ DÉFILEMENT ============ */
  const scrollStart = () => window.scrollY + section.getBoundingClientRect().top - navH;

  function isPinned() {
    const r = section.getBoundingClientRect();
    return r.top <= navH + 1 && r.bottom >= navH + stageH - 1;
  }

  function setOverviewOffset(off) {
    const v = Math.round(off);
    if (v === ovOffset) return;
    ovOffset = v;
    overview.style.transform = v ? "translateY(" + (-v) + "px)" : "";
  }

  function releaseScroll() {
    clearTimeout(scrollTimer);
    scrollTarget = null;
    navSource = "scroll";
  }

  function scrollToY(y) {
    scrollTarget = y;
    navSource = "ui";
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(releaseScroll, 1200);
    window.scrollTo({ top: y, behavior: REDUCE_MOTION ? "auto" : "smooth" });
  }

  function onScroll() {
    if (scrollTarget !== null && Math.abs(window.scrollY - scrollTarget) < 2) releaseScroll();
    if (slot <= 0) return;
    const progress = (window.scrollY - scrollStart()) / slot;
    const idx = Math.max(0, Math.min(TOTAL - 1, Math.floor(progress)));
    if (idx !== state && navSource === "scroll") applyState(idx);
    if (MOBILE_MQ.matches) setOverviewOffset(Math.max(0, Math.min(ovOverflow, (progress - OVERVIEW - OVERVIEW_LEAD_MOBILE) * slot)));
  }

  let scrollQueued = false;
  window.addEventListener("scroll", () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; onScroll(); });
  }, { passive: true });
  window.addEventListener("scrollend", () => { if (scrollTarget !== null) releaseScroll(); });

  /* ============ NAVIGATION ============ */
  function setArrow(btn, disabled) {
    if (!btn) return;
    btn.setAttribute("aria-disabled", disabled ? "true" : "false");
    btn.tabIndex = disabled ? -1 : 0;
  }

  function applyState(next, smooth = true) {
    const prev = state;
    enterDir = next >= prev ? 1 : -1;
    state = next;
    const isOverview = next === OVERVIEW;
    section.setAttribute("data-m3d-state", isOverview ? "overview" : "product");
    layout.inert = isOverview;
    overview.inert = !isOverview;
    if (isOverview) { layout.setAttribute("aria-hidden", "true"); overview.removeAttribute("aria-hidden"); }
    else { overview.setAttribute("aria-hidden", "true"); layout.removeAttribute("aria-hidden"); }
    const activeIdx = Math.min(next, N - 1);
    products.forEach((p, k) => p.el.classList.toggle("is-active", k === activeIdx));
    setArrow(prevBtn, next === 0);
    setArrow(nextBtn, next === TOTAL - 1);
    slideCards();
    updatePosters();
    if (isOverview) enterOverview();
    else {
      if (prev === OVERVIEW) leaveOverview();
      showProduct(next, smooth);
    }
    prefetchAround(next);
  }

  function goTo(i) {
    const target = Math.max(0, Math.min(TOTAL - 1, i));
    if (target === state) return;
    applyState(target);
    scrollToY(scrollStart() + slot * (target + 0.15));
  }

  function bindArrow(btn, dir) {
    if (!btn) return;
    btn.addEventListener("click", e => { e.preventDefault(); goTo(state + dir); });
    btn.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goTo(state + dir); }
    });
  }
  bindArrow(prevBtn, -1);
  bindArrow(nextBtn, 1);

  document.addEventListener("keydown", e => {
    if (!isPinned()) return;
    const dir = e.key === "ArrowDown" || e.key === "PageDown" ? 1 : e.key === "ArrowUp" || e.key === "PageUp" ? -1 : 0;
    const next = state + dir;
    if (!dir || next < 0 || next >= TOTAL) return;
    e.preventDefault();
    goTo(next);
  });

  /* ============ INIT ============ */
  measureCardHeight();
  updateLayout(true);
  fixStickyParents();
  applyState(0, false);
  onScroll();

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (visible) startLoop();
    }).observe(section);
    new IntersectionObserver((entries, obs) => {
      if (!entries[0].isIntersecting) return;
      obs.disconnect();
      loadThree();
    }, { rootMargin: "100% 0px" }).observe(section);
  } else {
    visible = true;
    loadThree();
  }
})();
