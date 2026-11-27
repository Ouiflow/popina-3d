/*!
 * Popina · section « Matériel 3D » (component Webflow « Matériel 3D [Section] »)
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
  const GLB_BASE = "https://cdn.jsdelivr.net/gh/Ouiflow/popina-3d@58c044aa9afef06a867b023fdaab3f039576e61c/glb/";
  const THREE_BASE = "https://cdn.jsdelivr.net/npm/three@0.147.0/";
  const THREE_QUARTER = -0.55;
  const MOBILE_MQ = window.matchMedia("(max-width: 991px)");
  const REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* ============ CSS DE COMPORTEMENT ============ */
  /* Les styles visuels de base sont des classes Webflow. Ici : uniquement ce qui dépend
     de l'état (épinglage, fiche active, vue d'ensemble, mobile en carrousel). */
  const CSS = `
.section_materiel3d{--m3d-ease:cubic-bezier(.23,1,.32,1)}
.section_materiel3d.is-ready .materiel3d_stage{position:sticky;top:var(--m3d-nav-h,0px);height:calc(100vh - var(--m3d-nav-h,0px));height:calc(100dvh - var(--m3d-nav-h,0px));overflow:hidden;overflow:clip}
.section_materiel3d.is-ready .materiel3d_inner{height:100%}
.section_materiel3d.is-ready .materiel3d_layout,.section_materiel3d.is-ready .materiel3d_overview{position:absolute;top:0;left:0;right:0;bottom:0;min-height:0}
.section_materiel3d.is-ready .materiel3d_layout{transition:opacity 300ms var(--m3d-ease),transform 520ms var(--m3d-ease)}
.section_materiel3d.is-ready .materiel3d_overview{opacity:0;pointer-events:none;transition:opacity 360ms var(--m3d-ease)}
.section_materiel3d.is-ready[data-m3d-state="overview"] .materiel3d_layout{opacity:0;pointer-events:none;transform:scale(.96) translateY(-12px)}
.section_materiel3d.is-ready[data-m3d-state="overview"] .materiel3d_overview{opacity:1;pointer-events:auto}
.section_materiel3d.is-ready .materiel3d_list{align-self:center;max-height:calc(100dvh - var(--m3d-nav-h,0px) - 96px)}
.section_materiel3d.is-ready .materiel3d_product{padding:1.25rem;cursor:default;user-select:none}
.section_materiel3d.is-ready .materiel3d_product.is-active{padding:1.5rem}
.section_materiel3d.is-ready .materiel3d_product-label{display:block}
.section_materiel3d.is-ready .materiel3d_product.is-active .materiel3d_product-label{display:none}
.section_materiel3d.is-ready .materiel3d_product-content{grid-template-rows:0fr;opacity:0}
.section_materiel3d.is-ready .materiel3d_product.is-active .materiel3d_product-content{grid-template-rows:1fr;opacity:1;transition-delay:60ms}
.m3d-poster{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;opacity:0;pointer-events:none;user-select:none;transition:opacity 400ms var(--m3d-ease)}
.m3d-poster.is-shown{opacity:1}
.m3d-canvas{position:absolute;top:0;left:0;width:100%!important;height:100%!important;display:block;cursor:grab;touch-action:pan-y}
.m3d-canvas.is-dragging{cursor:grabbing}
.materiel3d_arrow{user-select:none;-webkit-tap-highlight-color:transparent}
.materiel3d_arrow:hover{background-color:var(--color-brand--secondary,#f2f2e5)}
.materiel3d_arrow.is-next:hover{background-color:#0028c1}
.materiel3d_arrow:active{transform:scale(.94)}
.materiel3d_arrow:focus-visible{outline:2px solid var(--color-brand--primary,#0036ed);outline-offset:3px}
.materiel3d_arrow[aria-disabled="true"]{opacity:.35;cursor:not-allowed;pointer-events:none}
.materiel3d_arrow.is-next[aria-disabled="true"]{background-color:rgba(0,54,237,.3)}
.m3d-card{display:flex;flex-direction:column;align-items:center;gap:14px;padding:24px 16px 20px;border-radius:var(--_responsive---border-radius--normal,1rem);background-color:var(--color-brand--secondary,#f2f2e5);cursor:default;transition:background-color 320ms var(--m3d-ease),transform 320ms var(--m3d-ease)}
.m3d-card:hover{background-color:#ececdc;transform:translateY(-2px)}
.m3d-card canvas{display:block;width:100%;aspect-ratio:11/12;background:center/contain no-repeat}
.m3d-card .tag{align-self:center}
.m3d-card-name{margin:0;font-family:var(--_typography---font-family--secondary-font,inherit);font-size:1.125rem;font-weight:700;line-height:1.25;text-align:center}
.section_materiel3d.is-ready .materiel3d_overview-head,.section_materiel3d.is-ready .m3d-card,.section_materiel3d.is-ready .materiel3d_overview-cta{opacity:0;transform:translateY(24px) scale(.98);transition:opacity 220ms var(--m3d-ease),transform 220ms var(--m3d-ease)}
.section_materiel3d.is-ready[data-m3d-state="overview"] .materiel3d_overview-head,.section_materiel3d.is-ready[data-m3d-state="overview"] .m3d-card,.section_materiel3d.is-ready[data-m3d-state="overview"] .materiel3d_overview-cta{opacity:1;transform:none;transition:opacity 480ms var(--m3d-ease),transform 600ms var(--m3d-ease)}
.section_materiel3d.is-ready[data-m3d-state="overview"] .materiel3d_overview-head{transition-delay:40ms}
.section_materiel3d.is-ready[data-m3d-state="overview"] .m3d-card:nth-child(1){transition-delay:90ms}
.section_materiel3d.is-ready[data-m3d-state="overview"] .m3d-card:nth-child(2){transition-delay:130ms}
.section_materiel3d.is-ready[data-m3d-state="overview"] .m3d-card:nth-child(3){transition-delay:170ms}
.section_materiel3d.is-ready[data-m3d-state="overview"] .m3d-card:nth-child(4){transition-delay:210ms}
.section_materiel3d.is-ready[data-m3d-state="overview"] .m3d-card:nth-child(5){transition-delay:250ms}
.section_materiel3d.is-ready[data-m3d-state="overview"] .materiel3d_overview-cta{transition-delay:300ms}
@media (max-width:991px){
.section_materiel3d.is-ready .materiel3d_layout{grid-template-rows:minmax(0,1fr) auto auto;align-items:stretch;padding:max(16px,env(safe-area-inset-top,0px)) 0 max(20px,env(safe-area-inset-bottom,0px));transition:none}
.section_materiel3d.is-ready .materiel3d_viz{height:auto;min-height:0}
.section_materiel3d.is-ready .materiel3d_list{position:relative;display:block;height:var(--m3d-card-h,300px);max-height:none;min-width:0;padding:0;overflow:visible}
.section_materiel3d.is-ready .materiel3d_product,.section_materiel3d.is-ready .materiel3d_product.is-active{--m3d-card-w:min(420px,calc(100vw - 48px));position:absolute;bottom:0;left:50%;width:var(--m3d-card-w);height:var(--m3d-card-h,300px);margin-left:calc(var(--m3d-card-w)/-2);min-height:0;padding:1.5rem;justify-content:flex-start;overflow:hidden;transition:opacity 320ms var(--m3d-ease),transform 420ms var(--m3d-ease)}
.section_materiel3d.is-ready .materiel3d_product .materiel3d_product-label{display:none}
.section_materiel3d.is-ready .materiel3d_product .materiel3d_product-content{grid-template-rows:1fr;opacity:1;transition:none}
.section_materiel3d.is-ready .materiel3d_product:not(.is-active){opacity:0;pointer-events:none}
.section_materiel3d.is-ready .materiel3d_product[data-m3d-role="before"]{transform:translateX(-32px)}
.section_materiel3d.is-ready .materiel3d_product[data-m3d-role="after"]{transform:translateX(32px)}
.section_materiel3d.is-ready .materiel3d_overview{bottom:auto;min-height:100%;will-change:transform}
.m3d-card,.m3d-card:hover{display:grid;grid-template-columns:minmax(0,1fr) 112px;grid-template-areas:"name viz" "chip viz";column-gap:12px;row-gap:12px;align-items:center;padding:12px 12px 12px 16px;border:1px solid rgba(28,28,28,.1);border-radius:.75rem;background-color:var(--color-neutral--white,#fdfdfc);transform:none;pointer-events:none}
.m3d-card canvas{grid-area:viz;width:112px;height:112px;aspect-ratio:auto}
.m3d-card-name{grid-area:name;align-self:end;text-align:left}
.m3d-card .tag{grid-area:chip;align-self:start;justify-self:start}
}
@media (prefers-reduced-motion:reduce){
.section_materiel3d,.section_materiel3d *{transition-duration:.01ms!important}
.section_materiel3d.is-ready .materiel3d_layout,.section_materiel3d.is-ready .materiel3d_overview-head,.section_materiel3d.is-ready .m3d-card,.section_materiel3d.is-ready .materiel3d_overview-cta{transform:none!important}
}`;
  const styleEl = document.createElement("style");
  styleEl.setAttribute("data-materiel3d-css", "");
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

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
  let navH = 0, stageH = 0, slot = 0, ovOverflow = 0, ovExtra = 0, ovOffset = 0;
  let navSource = "scroll", scrollTarget = null, scrollTimer = null;
  let miniRenderer = null, miniScene = null, miniCamera = null, miniW = 0, miniH = 0;
  const minis = products.map(() => ({ model: null, rot: THREE_QUARTER, speed: 0, hovered: false, dirty: true, ctx: null, w: 0, h: 0 }));

  /* ============ THREE ============ */
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 1.5);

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
        loadScript(THREE_BASE + "examples/js/environments/RoomEnvironment.js")
      ]))
      .then(initThree)
      .catch(err => console.warn("materiel3d : Three.js non chargé, images de secours conservées", err));
    return threePromise;
  }

  function envTexture(r) {
    const pm = new THREE.PMREMGenerator(r);
    const t = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    pm.dispose();
    return t;
  }

  function addLights(s, key, fill, amb) {
    const k = new THREE.DirectionalLight(0xffffff, key); k.position.set(2, 3, 2); s.add(k);
    if (fill > 0) { const f = new THREE.DirectionalLight(0xffffff, fill); f.position.set(-2, 1, -2); s.add(f); }
    s.add(new THREE.AmbientLight(0xffffff, amb));
  }

  function setupRenderer(r) {
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.setClearColor(0x000000, 0);
  }

  function initThree() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, alpha: true, powerPreference: "high-performance" });
    setupRenderer(renderer);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    scene.environment = envTexture(renderer);
    addLights(scene, 1.2, 0.6, 0.3);
    const draco = new THREE.DRACOLoader();
    draco.setDecoderPath(THREE_BASE + "examples/js/libs/draco/gltf/");
    loader = new THREE.GLTFLoader();
    loader.setDRACOLoader(draco);
    threeReady = true;
    sizeRenderer();
    showProduct(Math.min(state, N - 1), false);
    camDist = camDistT; camY = camYT; lookY = lookYT;
    if (state === OVERVIEW) enterOverview();
    preloadRest();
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
        model.traverse(n => { if (n.isMesh) meshes.push({ n, box: new THREE.Box3().setFromObject(n) }); });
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
        const entry = { root, p };
        loaded.set(p.id, entry);
        resolve(entry);
      }, undefined, err => { console.warn("materiel3d : modèle non chargé", p.glb, err); resolve(null); });
    });
    loading.set(p.id, promise);
    return promise;
  }

  function preloadRest() {
    const next = products.find(p => !loading.has(p.id));
    if (!next) return;
    const idle = window.requestIdleCallback || (cb => setTimeout(cb, 200));
    idle(() => loadProduct(next).then(preloadRest));
  }

  /* ============ VUE PRINCIPALE ============ */
  function updatePosters() {
    const idx = Math.min(state, N - 1);
    posters.forEach((img, i) => img.classList.toggle("is-shown", i === idx && !ready3d.has(i)));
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
    if (currentModel && !loaded.has(p.id)) { scene.remove(currentModel); currentModel = null; }
    loadProduct(p).then(entry => {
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
    if (currentModel) {
      currentModel.rotation.y = rotation.y + userRot + tiltY + entrySpin;
      currentModel.rotation.x = tiltX;
      currentModel.position.y = entryY;
      currentModel.scale.setScalar(REDUCE_MOTION ? 1 : 0.94 + 0.06 * crossfade);
    }
    renderer.render(scene, camera);
  }

  /* ============ VIGNETTES ============ */
  function initMinis() {
    if (miniRenderer) return;
    miniRenderer = new THREE.WebGLRenderer({ canvas: document.createElement("canvas"), antialias: true, alpha: true });
    miniRenderer.setPixelRatio(1);
    setupRenderer(miniRenderer);
    miniScene = new THREE.Scene();
    miniScene.environment = envTexture(miniRenderer);
    addLights(miniScene, 1.0, 0, 0.4);
    miniCamera = new THREE.PerspectiveCamera(28, 11 / 12, 0.1, 100);
    miniCamera.position.set(0, 0.1, (0.9 / Math.tan(miniCamera.fov * Math.PI / 360)) * 1.3);
    miniCamera.lookAt(0, 0, 0);
    miniCanvases.forEach((c, i) => {
      const m = minis[i];
      m.ctx = c.getContext("2d");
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
    });
  }

  function enterOverview() {
    if (!threeReady) return;
    initMinis();
    measureMinis();
  }

  function renderMinis(dt) {
    if (!miniRenderer) return;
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
      m.dirty = false;
      if (miniW !== m.w || miniH !== m.h) {
        miniW = m.w; miniH = m.h;
        miniRenderer.setSize(m.w, m.h, false);
        miniCamera.aspect = m.w / m.h;
        miniCamera.updateProjectionMatrix();
      }
      m.model.rotation.y = m.rot;
      m.model.visible = true;
      miniRenderer.render(miniScene, miniCamera);
      m.model.visible = false;
      m.ctx.clearRect(0, 0, m.w, m.h);
      m.ctx.drawImage(miniRenderer.domElement, 0, 0);
      const c = miniCanvases[i];
      if (!c.dataset.drawn) { c.dataset.drawn = "1"; c.style.backgroundImage = "none"; }
    });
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
      ovExtra = mobile ? Math.max(0, ovOverflow - slot * 0.4) : 0;
      section.style.height = Math.round(slot * (TOTAL + 1) + ovExtra) + "px";
    }
    if (!mobile) setOverviewOffset(0);
  }

  /* Le défilement épinglé (position: sticky) exige qu'aucun parent ne coupe le débordement */
  function fixStickyParents() {
    let el = section.parentElement;
    while (el && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      if (/(hidden|auto|scroll)/.test(cs.overflowY + cs.overflow)) el.style.setProperty("overflow", "visible", "important");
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
    if (state === OVERVIEW && miniRenderer) measureMinis();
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
    if (MOBILE_MQ.matches) setOverviewOffset(Math.max(0, Math.min(ovOverflow, (progress - OVERVIEW - 0.3) * slot)));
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
    else showProduct(next, smooth);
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
