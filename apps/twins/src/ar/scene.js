// One shared 3D scene: two VRM personas stand in a real (WebXR) or fake (desktop) room scan.
// The VRM file is loaded unchanged from /alice/alice.vrm; look changes are runtime-only.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { LipSync, mixMouth, SHAPES } from '../lipsync.js';
import { RoomScan } from './scan/index.js';

export const VRM_URL = '/alice/alice.vrm';
const VRM_BYTES = 6430112;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const Q = new URLSearchParams(location.search);

// deterministic visuals (Codacy flags Math.random and large literals)
let _seed = 0x5eed1e;
function rnd() { _seed ^= _seed << 13; _seed ^= _seed >>> 17; _seed ^= _seed << 5; return (_seed >>> 0) / 2 ** 32; }

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.28, 'rgba(180,100,255,0.4)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const HSV = `
vec3 tw_rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
  vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1.0/1000000.0;
  return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)), d/(q.x+e), q.x); }
vec3 tw_hsv2rgb(vec3 c){ vec4 K=vec4(1.,2./3.,1./3.,3.); vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www); return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y); }
`;

// alice: keep the VRM's own red hair / blue eyes (no hair recolor). sami: black hair, darker outfit.
const LOOKS = {
  alice: { hair: -1, irisHue: 0.58, irisSat: 1.05, irisVal: 1.02, outfitDark: 0.0 },
  sami: { hair: 1, irisHue: 0.62, irisSat: 0.28, irisVal: 0.92, outfitDark: 0.85 },
};

function tuneTwin(twin, neckY) {
  const look = LOOKS[twin.id];
  twin.vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m.userData.__ar) continue; m.userData.__ar = true;
      const n = m.name || '';
      if (n.startsWith('Mouth_Teeth')) {
        m.color.multiply(new THREE.Color(0.70, 0.66, 0.62)); m.roughness = 0.7;
        m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed.z -= 0.0040;'); };
        m.customProgramCacheKey = () => 'ar-teeth'; m.needsUpdate = true; continue;
      }
      if (n.startsWith('Mouth_Cavity') || n.startsWith('Mouth_Tongue')) { m.color.multiplyScalar(0.8); continue; }
      const isBody = n.startsWith('Alice_Body'), isFace = n.startsWith('Alice_Face'), isEye = n.startsWith('Alice_Eye');
      if (!isBody && !isFace && !isEye) continue;
      if (isFace) m.roughness = Math.max(m.roughness ?? 0.6, 0.62);
      if (twin.id === 'sami' && isBody) m.roughness = 0.45;
      m.customProgramCacheKey = () => `ar-${twin.id}-${n}`;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, {
          uFadeLo: { value: neckY - (isBody ? 0.02 : 0.02) }, uFadeHi: { value: neckY - 0.01 },
          uShoulder: { value: 1.0 }, uWarm: { value: isBody ? 0.0 : 1.0 }, uSide: { value: 0.0 },
          uHX: { value: twin.headLocalX }, uEyeY: { value: neckY + 0.075 }, uNeckY: { value: neckY },
          uHairMode: { value: look.hair }, uHairOn: { value: (isEye || look.hair < 0) ? 0.0 : 1.0 },
          uIris: { value: new THREE.Vector3(look.irisHue, look.irisSat, look.irisVal) },
          uIrisOn: { value: look.hair < 0 ? 0.0 : 1.0 },
          uOutfitDark: { value: isBody ? look.outfitDark : 0.0 },
        });
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
varying vec3 vWP;
uniform float uFadeLo, uFadeHi, uShoulder, uWarm, uSide, uHX, uEyeY, uNeckY, uHairMode, uHairOn, uOutfitDark, uIrisOn;
uniform vec3 uIris;
${HSV}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 s = pow(max(diffuseColor.rgb, 0.0), vec3(1.0/2.2));
  vec3 h = tw_rgb2hsv(s);
  float faceOvalEarly = 1.0 - smoothstep(0.05, 0.075, length((vWP.xy - vec2(uHX, uEyeY - 0.045)) * vec2(1.3, 0.72)));
  float hueOK = max(smoothstep(-0.002, 0.012, h.x), smoothstep(0.975, 0.995, h.x)) * (1.0 - smoothstep(0.115, 0.15, h.x) * step(h.x, 0.5));
  float satOK = max(smoothstep(0.36, 0.50, h.y), smoothstep(0.22, 0.32, h.y) * (1.0 - smoothstep(0.45, 0.62, h.z)));
  float hairM = max(hueOK * satOK, (1.0 - smoothstep(0.10, 0.24, h.z)) * (1.0 - faceOvalEarly * (1.0 - smoothstep(uEyeY + 0.01, uEyeY + 0.04, vWP.y))) * smoothstep(uNeckY - 0.01, uNeckY + 0.02, vWP.y)) * uHairOn;
  float faceOval = 1.0 - smoothstep(0.05, 0.075, length((vWP.xy - vec2(uHX, uEyeY - 0.045)) * vec2(1.3, 0.72)));
  hairM *= 1.0 - faceOval * (1.0 - smoothstep(uEyeY + 0.01, uEyeY + 0.04, vWP.y));
  hairM *= 1.0 - (1.0 - smoothstep(0.04, 0.052, abs(vWP.x - uHX))) * (1.0 - smoothstep(uNeckY - 0.02, uNeckY + 0.0, vWP.y));
  vec3 black = vec3(0.04, 0.038, 0.052) * (0.45 + 1.4 * h.z) + vec3(0.004, 0.0, 0.016);
  float irisM = smoothstep(0.48, 0.52, h.x) * (1.0 - smoothstep(0.64, 0.68, h.x)) * smoothstep(0.14, 0.26, h.y) * uIrisOn;
  vec3 irisC = tw_hsv2rgb(vec3(uIris.x, clamp(h.y * uIris.y, 0.0, 1.0), clamp(h.z * uIris.z, 0.0, 1.0)));
  float skin = (1.0 - smoothstep(0.10, 0.13, h.x)) * smoothstep(0.10, 0.16, h.y) * (1.0 - smoothstep(0.55, 0.7, h.y));
  float body = (1.0 - smoothstep(uNeckY - 0.07, uNeckY - 0.03, vWP.y)) * (1.0 - hairM);
  vec3 outC = s * vec3(0.10, 0.09, 0.12);
  s = mix(s, black, hairM);
  s = mix(s, irisC, irisM);
  s = mix(s, outC, uOutfitDark * body * (1.0 - skin));
  diffuseColor.rgb = pow(s, vec3(2.2));
}`)
          .replace('#include <dithering_fragment>', `
  float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(1.06, 0.97, 0.93) + vec3(0.018, 0.006, 0.004) * (1.0 - lum), uWarm * 0.5);
  #include <dithering_fragment>`);
      };
      m.needsUpdate = true;
    }
  });
}

function wireMat(opacity = 0.35) {
  return new THREE.MeshBasicMaterial({ color: 0xb35cff, wireframe: true, transparent: true, opacity, depthWrite: false, toneMapped: false });
}

function buildFakeScan(scene) {
  const root = new THREE.Group(); root.name = 'fake-scan';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 5, 16, 16), wireMat(0.28));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0; root.add(floor);
  const floorHit = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ visible: false }));
  floorHit.rotation.x = -Math.PI / 2; floorHit.name = 'floor-hit'; root.add(floorHit);

  const wallH = 2.4, wallMat = wireMat(0.18);
  const walls = [
    { p: [0, wallH / 2, -2.5], r: [0, 0, 0], s: [5, wallH] },
    { p: [0, wallH / 2, 2.5], r: [0, Math.PI, 0], s: [5, wallH] },
    { p: [-2.5, wallH / 2, 0], r: [0, Math.PI / 2, 0], s: [5, wallH] },
    { p: [2.5, wallH / 2, 0], r: [0, -Math.PI / 2, 0], s: [5, wallH] },
  ];
  for (const w of walls) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w.s[0], w.s[1], 10, 6), wallMat);
    m.position.set(...w.p); m.rotation.set(...w.r); root.add(m);
  }
  // crude furniture as scan stand-ins
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x1a1224, roughness: 0.9, metalness: 0.05, transparent: true, opacity: 0.35 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xb35cff, transparent: true, opacity: 0.5 });
  function furniture(geo, x, y, z) {
    const m = new THREE.Mesh(geo, boxMat); m.position.set(x, y, z); root.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat); e.position.copy(m.position); root.add(e);
  }
  furniture(new THREE.BoxGeometry(1.6, 0.55, 0.7), -1.3, 0.28, -1.6);
  furniture(new THREE.BoxGeometry(0.9, 0.4, 0.6), 1.1, 0.2, -0.9);

  // purple point cloud sampled on room surfaces
  const N = 1800, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const pal = [new THREE.Color(0xb46bff), new THREE.Color(0x8a3ce0), new THREE.Color(0xd9a54a)];
  for (let i = 0; i < N; i++) {
    const k = rnd();
    let x, y, z;
    if (k < 0.35) { x = (rnd() - 0.5) * 5; y = 0.01; z = (rnd() - 0.5) * 5; } // floor
    else if (k < 0.7) { // walls
      const side = (rnd() * 4) | 0;
      const t = (rnd() - 0.5) * 5, h = rnd() * wallH;
      if (side === 0) { x = t; y = h; z = -2.5; }
      else if (side === 1) { x = t; y = h; z = 2.5; }
      else if (side === 2) { x = -2.5; y = h; z = t; }
      else { x = 2.5; y = h; z = t; }
    } else { // furniture
      x = (rnd() < 0.5 ? -1.3 : 1.1) + (rnd() - 0.5) * 1.4;
      y = rnd() * 0.55;
      z = (rnd() < 0.5 ? -1.6 : -0.9) + (rnd() - 0.5) * 0.6;
    }
    pos.set([x, y, z], i * 3);
    const c = pal[(rnd() * (rnd() < 0.12 ? 3 : 2)) | 0];
    col.set([c.r, c.g, c.b], i * 3);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.025, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  root.add(pts);

  // gold/purple network just above the floor
  const M = 70, nodes = [];
  for (let i = 0; i < M; i++) nodes.push(new THREE.Vector3((rnd() - 0.5) * 4.6, 0.02 + rnd() * 0.04, (rnd() - 0.5) * 4.6));
  const lp = [], lc = []; const gold = new THREE.Color(0xd9a54a), vio = new THREE.Color(0x9b4dff);
  for (let i = 0; i < M; i++) for (let j = i + 1; j < M; j++) {
    if (nodes[i].distanceTo(nodes[j]) < 0.7) {
      lp.push(...nodes[i].toArray(), ...nodes[j].toArray());
      const c = rnd() < 0.3 ? gold : vio; lc.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  root.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })));

  scene.add(root);
  return { root, floorHit, pts };
}

function makeFootRing() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.26, 48), new THREE.MeshBasicMaterial({ color: 0xb35cff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
  g.userData.ring = ring;
  return g;
}

const XR_OPTIONAL = ['hit-test', 'plane-detection', 'depth-sensing', 'mesh-detection', 'anchors', 'dom-overlay', 'local-floor'];

export class ArScene {
  constructor(canvas, overlay) {
    this.canvas = canvas; this.overlay = overlay;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.xr.enabled = true;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    this.scene = new THREE.Scene();
    this.bg = new THREE.Color(0x0a0710);
    this.scene.background = this.bg;
    this.scene.fog = new THREE.FogExp2(0x0a0710, 0.06);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.scene.add(new THREE.HemisphereLight(0xf3e8ff, 0x1a1220, 0.7));
    const key = new THREE.DirectionalLight(0xfff0e6, 2.0); key.position.set(1.4, 2.4, 1.8);
    const fill = new THREE.DirectionalLight(0xc9b8ff, 0.6); fill.position.set(-1.6, 1.6, 1.2);
    const rim = new THREE.DirectionalLight(0xa64dff, 1.6); rim.position.set(-0.8, 2.2, -1.6);
    this.scene.add(key, fill, rim);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.02, 40);
    this.camera.position.set(0, 1.5, 3.15);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.9, 0);
    this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 0.8; this.controls.maxDistance = 8;

    this.fake = buildFakeScan(this.scene);
    this.scanGroup = new THREE.Group(); this.scanGroup.name = 'xr-scan'; this.scene.add(this.scanGroup);
    this.scan = new RoomScan(this.scene);
    this.scan.onChange = () => this.notify();

    this.xrPlanes = new Map(); this.xrMeshes = new Map();
    this.depthCloud = null;

    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.09, 32), new THREE.MeshBasicMaterial({ color: 0xe08bff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false }));
    this.reticle.rotation.x = -Math.PI / 2; this.reticle.visible = false; this.scene.add(this.reticle);

    this.twins = [
      { id: 'alice', name: 'Alice', placed: false, addressedAt: 0, home: new THREE.Vector3(), group: new THREE.Group() },
      { id: 'sami', name: 'Sami', placed: false, addressedAt: 0, home: new THREE.Vector3(), group: new THREE.Group() },
    ];
    for (const t of this.twins) {
      t.lip = new LipSync({ attack: 0.055, release: 0.13 });
      t.analyser = null; t.speaking = false; t.vol = 0; t.happy = 0;
      t.time = rnd() * 8; t.nextBlink = 1 + rnd() * 2; t.blinkT = -1; t.bones = {};
      t.forceMouth = null; t.anchor = null; t.path = null; t.pathI = 0; t.sitting = false; t.sitUntil = 0; t.standY = 0; t.ring = makeFootRing(); t.group.add(t.ring);
      t.group.visible = false; this.scene.add(t.group);
    }

    this.clock = new THREE.Clock(); this.time = 0;
    this.silent = new Float32Array(512); this.td = new Float32Array(2048);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.onProgress = null; this.onChange = null; this.ready = false;
    this.xrSession = null; this.xrRef = null; this.hitSource = null; this.viewerSpace = null;
    this.features = { supported: false, granted: [] };
    this.placing = 'alice'; this.selected = null;
    this.hoverHit = null;
    this._loop = this._loop.bind(this);
    this._onSelect = this._onSelect.bind(this);
    this._onSessionEnd = this._onSessionEnd.bind(this);
    this.renderer.setAnimationLoop(this._loop);
  }

  notify() { if (this.onChange) this.onChange(); }

  async load() {
    const resp = await fetch(VRM_URL);
    if (!resp.ok) throw new Error('VRM HTTP ' + resp.status);
    const total = +resp.headers.get('content-length') || VRM_BYTES;
    let buf;
    if (resp.body && resp.body.getReader) {
      const rd = resp.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; this.onProgress && this.onProgress(Math.min(1, got / total)); }
      const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } buf = out.buffer;
    } else buf = await resp.arrayBuffer();
    this.vrmBytes = buf.byteLength;
    const loader = new GLTFLoader(); loader.register((p) => new VRMLoaderPlugin(p));
    for (const t of this.twins) {
      const gltf = await new Promise((res, rej) => loader.parse(buf.slice(0), '/alice/', res, rej));
      const vrm = gltf.userData.vrm; t.vrm = vrm;
      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = false; });
      t.group.add(vrm.scene);
      const h = vrm.humanoid;
      for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftShoulder', 'rightShoulder'])
        t.bones[n] = h.getNormalizedBoneNode(n);
      this._pose(t, 0, 0); vrm.update(0); t.group.updateMatrixWorld(true);
      const hp = new THREE.Vector3(); h.getRawBoneNode('head').getWorldPosition(hp);
      t.headY = hp.y + 0.08; t.headLocalX = hp.x; t.neckY = hp.y;
      const box = new THREE.Box3().setFromObject(vrm.scene);
      t.footY = box.min.y; // shift so feet sit on the floor
      vrm.scene.position.y = -t.footY;
      tuneTwin(t, t.neckY - t.footY);
      if (vrm.lookAt) vrm.lookAt.autoUpdate = true;
    }
    this.ready = true;
    if (Q.get('place') === 'auto') {
      this.placeAt(this.twins[0], new THREE.Vector3(-0.48, 0, 0.05));
      this.placeAt(this.twins[1], new THREE.Vector3(0.48, 0, 0.05));
      this.placing = null;
    }
    this.notify();
  }

  resize(w, h, dpr) {
    this.cssW = w; this.cssH = h;
    if (this.renderer.xr.isPresenting) return;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(h, 1); this.camera.updateProjectionMatrix();
    if (!this.renderer.xr.isPresenting) {
      const portrait = this.camera.aspect < 0.85;
      this.camera.position.z = portrait ? 3.55 : 3.15;
      this.controls.target.set(0, portrait ? 0.95 : 0.9, 0);
    }
  }

  twin(id) { return this.twins.find((t) => t.id === id); }

  placeAt(t, point, anchor = null) {
    let p = point.clone ? point.clone() : new THREE.Vector3(point.x, point.y, point.z);
    if (this.scan && this.scan.nav && this.scan.mode === 'ready') {
      const s = this.scan.snapToNav(p.x, p.z);
      if (s.ok) p.set(s.x, s.y, s.z);
    }
    t.group.position.copy(p);
    t.group.position.y = p.y;
    t.standY = p.y;
    t.sitting = false;
    t.home.copy(t.group.position);
    t.group.visible = true;
    t.placed = true;
    t.anchor = anchor;
    // face roughly toward the origin / user
    const cam = this._cam();
    const dx = cam.position.x - t.group.position.x, dz = cam.position.z - t.group.position.z;
    t.group.rotation.y = Math.atan2(dx, dz);
    this.notify();
  }

  select(id) {
    this.selected = id;
    const t = id && this.twin(id);
    if (t) t.addressedAt = this.time;
    this.notify();
  }

  // ---------- XR ----------
  async probeXr() {
    const out = { immersiveAr: false, features: [] };
    try {
      if (navigator.xr && navigator.xr.isSessionSupported) out.immersiveAr = await navigator.xr.isSessionSupported('immersive-ar');
    } catch (e) { out.error = String(e && e.message || e); }
    this.features = { ...this.features, supported: out.immersiveAr, probe: out };
    this.notify();
    return out;
  }

  async startXr() {
    if (!navigator.xr) throw new Error('Dieser Browser kennt WebXR nicht.');
    const overlay = this.overlay;
    const attempts = [
      { requiredFeatures: ['local-floor'], optionalFeatures: XR_OPTIONAL, domOverlay: { root: overlay }, depthSensing: { usagePreference: ['cpu-optimized', 'gpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] } },
      { requiredFeatures: ['local-floor'], optionalFeatures: XR_OPTIONAL.filter((f) => f !== 'depth-sensing'), domOverlay: { root: overlay } },
      { requiredFeatures: ['local-floor'], optionalFeatures: ['hit-test', 'plane-detection', 'anchors', 'dom-overlay'] },
      { requiredFeatures: ['local'], optionalFeatures: ['hit-test', 'dom-overlay', 'plane-detection'] },
    ];
    let session = null, last = null, used = null;
    for (const opt of attempts) {
      try { session = await navigator.xr.requestSession('immersive-ar', opt); used = opt; break; }
      catch (e) { last = e; }
    }
    if (!session) throw last || new Error('immersive-ar wurde abgelehnt');
    this.xrSession = session;
    this.features.granted = (session.enabledFeatures && Array.from(session.enabledFeatures)) || (used.optionalFeatures || []);
    session.addEventListener('end', this._onSessionEnd);
    session.addEventListener('select', this._onSelect);
    await this.renderer.xr.setSession(session);
    this.scene.background = null; this.scene.fog.density = 0;
    this.fake.root.visible = false;
    this.controls.enabled = false;
    try { this.xrRef = await session.requestReferenceSpace('local-floor'); }
    catch (e) { this.xrRef = await session.requestReferenceSpace('local'); }
    this.renderer.xr.setReferenceSpace(this.xrRef);
    if (session.enabledFeatures?.includes?.('hit-test') || used.optionalFeatures?.includes('hit-test')) {
      try {
        this.viewerSpace = await session.requestReferenceSpace('viewer');
        this.hitSource = await session.requestHitTestSource({ space: this.viewerSpace });
      } catch (e) { this.hitSource = null; }
    }
    this.notify();
    return this.features.granted;
  }

  async endXr() { if (this.xrSession) { try { await this.xrSession.end(); } catch (e) {} } }

  _onSessionEnd() {
    this.xrSession = null; this.hitSource = null; this.xrRef = null;
    this.reticle.visible = false;
    this.scene.background = this.bg; this.scene.fog.density = 0.06;
    this.fake.root.visible = !(this.scan && this.scan.mode === 'ready');
    this.controls.enabled = true;
    this.scanGroup.clear(); this.xrPlanes.clear(); this.xrMeshes.clear();
    this.notify();
  }

  _onSelect(ev) {
    if (!this.ready) return;
    const frame = ev.frame;
    // prefer input-source pose hit, else reticle, else skip
    let point = null;
    if (frame && ev.inputSource && this.xrRef) {
      try {
        const space = ev.inputSource.targetRaySpace;
        if (this.hitSource && frame.getHitTestResultsForInputSource) {
          /* not always present */
        }
        const pose = frame.getPose(space, this.xrRef);
        if (pose) {
          // short ray from controller/touch
          const o = pose.transform.position;
          const q = pose.transform.orientation;
          const quat = new THREE.Quaternion(q.x, q.y, q.z, q.w);
          const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
          this.ray.set(new THREE.Vector3(o.x, o.y, o.z), dir);
          const hit = this._intersectPersonas(this.ray);
          if (hit) { this.select(hit.id); return; }
        }
      } catch (e) { /* fall through */ }
    }
    if (this.reticle.visible) point = this.reticle.position.clone();
    this._handlePlaceOrSelect(point, this.ray);
  }

  _handlePlaceOrSelect(point, ray) {
    if (this.scan && this.scan.mode === 'relocalize' && point) {
      const cam = this._cam();
      const yaw = Math.atan2(cam.position.x - point.x, cam.position.z - point.z);
      this.scan.applyRelocalize(point, yaw);
      return;
    }
    if (this.scan && this.scan.mode === 'capturing' && point && !this.scan.reference) {
      this.scan.reference = { x: point.x, y: point.y, z: point.z };
    }
    const phit = ray ? this._intersectPersonas(ray) : null;
    const next = this.twins.find((t) => !t.placed);
    if (phit && !next) { this.select(phit.id); return; }
    if (point && next) {
      this.placeAt(next, point);
      if (!this.twins.find((t) => !t.placed)) this.placing = null;
      else this.placing = this.twins.find((t) => !t.placed).id;
      this.notify();
      return;
    }
    if (phit) this.select(phit.id);
  }

  _intersectPersonas(ray) {
    const hits = [];
    for (const t of this.twins) {
      if (!t.placed || !t.vrm) continue;
      const box = new THREE.Box3().setFromObject(t.vrm.scene);
      if (ray.ray.intersectsBox(box)) hits.push({ id: t.id, d: box.distanceToPoint(ray.ray.origin) });
    }
    hits.sort((a, b) => a.d - b.d);
    return hits[0] || null;
  }

  // pointer on the canvas (fallback + also works before XR)
  pointer(cssX, cssY, kind) {
    if (!this.ready || this.renderer.xr.isPresenting) return;
    const w = this.cssW || 1, h = this.cssH || 1;
    this.ndc.set((cssX / w) * 2 - 1, -(cssY / h) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    if (kind === 'down') { this._ptr = { x: cssX, y: cssY }; return; }
    if (kind === 'move') return;
    if (kind === 'up' && this._ptr && Math.hypot(cssX - this._ptr.x, cssY - this._ptr.y) > 8) return;
    let point = null;
    if (this.fake.root.visible) {
      const floorHits = this.ray.intersectObject(this.fake.floorHit, false);
      if (floorHits[0]) point = floorHits[0].point;
    }
    if (!point && this.scan) point = this.scan.floorHit(this.ray);
    if (!point && this.scan && this.scan.nav) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.scan.nav.floorY);
      const hit = new THREE.Vector3();
      if (this.ray.ray.intersectPlane(plane, hit)) point = hit;
    }
    this._handlePlaceOrSelect(point, this.ray);
  }

  autoPlace() {
    if (!this.ready) return;
    this.placeAt(this.twins[0], new THREE.Vector3(-0.48, 0, 0.05));
    this.placeAt(this.twins[1], new THREE.Vector3(0.48, 0, 0.05));
    this.placing = null; this.notify();
  }

  // export a simple XYZ of the currently visible scan points (fallback cloud or XR depth)
  exportScan() {
    const lines = ['# alice-ar scan export', '# x y z'];
    const push = (x, y, z) => lines.push(`${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)}`);
    const walk = (obj) => {
      if (obj.isPoints && obj.geometry && obj.geometry.getAttribute('position')) {
        const p = obj.geometry.getAttribute('position');
        obj.updateMatrixWorld(true);
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(obj.matrixWorld); push(v.x, v.y, v.z); }
      }
      for (const c of obj.children) walk(c);
    };
    if (this.renderer.xr.isPresenting) walk(this.scanGroup); else walk(this.fake.root);
    if (this.scan && this.scan.mesh && this.scan.mesh.positions) {
      const p = this.scan.mesh.positions;
      for (let i = 0; i < p.length; i += 3) lines.push(`${p[i].toFixed(4)} ${p[i + 1].toFixed(4)} ${p[i + 2].toFixed(4)}`);
    }

    return lines.join('\n');
  }

  _cam() { return this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera; }

  _pose(t, time, talk) {
    const b = t.bones, ph = t.id === 'sami' ? 1.6 : 0, sideTilt = t.id === 'alice' ? 0.02 : -0.03;
    if (b.leftUpperArm) b.leftUpperArm.rotation.set(0.05, 0, -1.22);
    if (b.rightUpperArm) b.rightUpperArm.rotation.set(0.05, 0, 1.22);
    if (b.leftLowerArm) b.leftLowerArm.rotation.set(0, -0.25, -0.12);
    if (b.rightLowerArm) b.rightLowerArm.rotation.set(0, 0.25, 0.12);
    if (b.leftShoulder) b.leftShoulder.rotation.z = -0.06;
    if (b.rightShoulder) b.rightShoulder.rotation.z = 0.06;
    const br = Math.sin(time * (t.id === 'sami' ? 1.1 : 1.35) + ph);
    if (b.chest) b.chest.rotation.x = br * 0.014;
    if (b.spine) b.spine.rotation.x = br * 0.006;
    if (b.neck) { b.neck.rotation.y = Math.sin(time * 0.37 + ph) * 0.02; b.neck.rotation.x = t.id === 'sami' ? 0.05 : 0.03; }
    if (b.head) {
      b.head.rotation.y = Math.sin(time * 0.53 + 1 + ph) * 0.03;
      b.head.rotation.x = Math.sin(time * 0.41 + ph) * 0.015 + talk * 0.04 * (0.6 + 0.4 * Math.sin(time * 6.1));
      b.head.rotation.z = Math.sin(time * 0.29 + 2 + ph) * 0.02 + sideTilt;
    }
    if (t.sitting) {
      if (b.spine) b.spine.rotation.x += 0.18;
      if (b.hips) b.hips.rotation.x += 0.28;
    }
  }

  _lookAtUser(t, cam) {
    if (!t.vrm || !t.placed) return;
    const target = cam.position;
    const dx = target.x - t.group.position.x, dz = target.z - t.group.position.z;
    const want = Math.atan2(dx, dz);
    let d = want - t.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    t.group.rotation.y += d * 0.08;
    if (t.vrm.lookAt) {
      try { t.vrm.lookAt.lookAt(target); } catch (e) { /* some VRM builds expect an Object3D */ }
    }
  }


  _hideFakeForScan() {
    if (this.fake && this.fake.root) this.fake.root.visible = false;
  }

  async runSyntheticScan() {
    this._hideFakeForScan();
    const st = await this.scan.runSynthetic();
    // snap already placed twins onto the navmesh and let them walk the room
    for (const t of this.twins) {
      if (!t.placed) continue;
      const s = this.scan.snapToNav(t.group.position.x, t.group.position.z);
      if (s.ok) {
        t.group.position.set(s.x, s.y, s.z);
        t.standY = s.y;
        t.home.copy(t.group.position);
      }
      t.path = null; t.pathI = 0; t.sitting = false;
    }
    this.notify();
    return st;
  }

  _sitDown(t, seat) {
    t.sitting = true;
    t.sitUntil = this.time + 4.5 + rnd() * 2;
    t.path = null;
    t.group.position.x = seat.x;
    t.group.position.z = seat.z;
    t.group.position.y = (t.standY || 0) - 0.32;
  }

  _standUp(t) {
    t.sitting = false;
    t.group.position.y = t.standY || (this.scan && this.scan.nav ? this.scan.nav.floorY : 0);
  }

  // Walk along a navmesh path, wander, and sit on detected seat-height surfaces.
  // On desktop this is a room tour (orbit camera is not the user). In XR, Sami's
  // path is set by _samiProximity; Alice still wanders and may sit.
  _stepLocomotion(t, cam, dt) {
    if (!t.placed || !this.scan || this.scan.mode !== 'ready' || !this.scan.nav) return;
    if (t.sitting) {
      if (this.time >= t.sitUntil) this._standUp(t);
      else return;
    }
    const pos = t.group.position;
    const speed = t.id === 'sami' ? 0.55 : 0.62;
    if (t.path && t.pathI < t.path.length) {
      const g = t.path[t.pathI];
      const dx = g.x - pos.x, dz = g.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) {
        t.pathI += 1;
        if (t.pathI >= t.path.length && t.pendingSit) {
          this._sitDown(t, t.pendingSit);
          t.pendingSit = null;
        }
        return;
      }
      const step = Math.min(dist, speed * dt);
      pos.x += dx / dist * step;
      pos.z += dz / dist * step;
      pos.y = this.scan.nav.floorY;
      t.standY = pos.y;
      // yaw toward motion a little; look-at still pulls toward the user
      let d = Math.atan2(dx, dz) - t.group.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      t.group.rotation.y += d * 0.15;
      return;
    }
    // Sami in XR waits for proximity to assign a path
    if (t.id === 'sami' && this.renderer.xr.isPresenting) return;
    const from = { x: pos.x, z: pos.z };
    let goal = null;
    t.pendingSit = null;
    if (this.scan.nav.seats.length && rnd() < 0.4) {
      const seat = this.scan.sitNear(from.x, from.z);
      if (seat) { goal = seat; t.pendingSit = seat; }
    }
    if (!goal) goal = this.scan.wander(() => rnd());
    if (!goal) return;
    t.path = this.scan.path(from.x, from.z, goal.x, goal.z);
    t.pathI = 0;
  }

  // Sami: approach only when addressed or user is within 1.5 m; otherwise hold ~2.1 m.
  _samiProximity(t, cam, dt) {
    // In the desktop preview the camera is a third-person view, not the user's head.
    // Walking toward it swallows the frame; selective proximity applies in real AR.
    if (t.id !== 'sami' || !t.placed || !this.renderer.xr.isPresenting) return;
    if (t.sitting) return;
    const pos = t.group.position;
    const ux = cam.position.x, uz = cam.position.z;
    const dx = ux - pos.x, dz = uz - pos.z;
    const dist = Math.hypot(dx, dz);
    const addressed = (this.time - (t.addressedAt || -99)) < 45 || this.selected === 'sami' || t.speaking;
    const close = dist < 1.5;
    let goal = dist;
    if (addressed || close) goal = 1.0;
    else if (dist < 2.0) goal = 2.1;
    else return;
    if (this.scan && this.scan.nav && this.scan.mode === 'ready') {
      const g = this.scan.proximityGoal(ux, uz, pos.x, pos.z, goal);
      if (g && g.ok) {
        // repath occasionally or when the goal moved
        const need = !t.path || t.pathI >= (t.path.length || 0) || Math.hypot((t.goalX || 0) - g.x, (t.goalZ || 0) - g.z) > 0.25;
        if (need) {
          t.path = this.scan.path(pos.x, pos.z, g.x, g.z);
          t.pathI = 0;
          t.goalX = g.x; t.goalZ = g.z;
        }
      }
      return; // _stepLocomotion follows the path and stays off furniture
    }
    const step = 0.45 * dt;
    const diff = dist - goal;
    if (Math.abs(diff) < 0.04) return;
    const nx = dx / (dist || 1), nz = dz / (dist || 1);
    const move = Math.max(-step, Math.min(step, diff));
    pos.x += nx * move; pos.z += nz * move;
  }

  _syncXrScan(frame) {
    if (!frame || !this.xrRef) return;
    const parent = this.scanGroup;
    // planes
    if (frame.detectedPlanes) {
      const seen = new Set();
      for (const plane of frame.detectedPlanes) {
        seen.add(plane);
        const pose = frame.getPose(plane.planeSpace, this.xrRef);
        if (!pose) continue;
        let rec = this.xrPlanes.get(plane);
        const poly = plane.polygon || [];
        if (!rec || rec.n !== poly.length) {
          if (rec) parent.remove(rec.mesh);
          const shape = new THREE.Shape();
          poly.forEach((p, i) => { const x = p.x ?? p[0], z = p.z ?? p[1] ?? p.y; if (i === 0) shape.moveTo(x, z); else shape.lineTo(x, z); });
          const geo = poly.length >= 3 ? new THREE.ShapeGeometry(shape) : new THREE.PlaneGeometry(0.5, 0.5);
          const mesh = new THREE.Mesh(geo, wireMat(0.32));
          mesh.rotation.x = -Math.PI / 2;
          rec = { mesh, n: poly.length }; this.xrPlanes.set(plane, rec); parent.add(mesh);
        }
        rec.mesh.position.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
        rec.mesh.quaternion.set(pose.transform.orientation.x, pose.transform.orientation.y, pose.transform.orientation.z, pose.transform.orientation.w);
        rec.mesh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
      }
      for (const [p, rec] of this.xrPlanes) if (!seen.has(p)) { parent.remove(rec.mesh); this.xrPlanes.delete(p); }
    }
    // meshes (Quest 3)
    if (frame.detectedMeshes) {
      const seen = new Set();
      for (const mesh of frame.detectedMeshes) {
        seen.add(mesh);
        const pose = frame.getPose(mesh.meshSpace, this.xrRef);
        if (!pose) continue;
        let rec = this.xrMeshes.get(mesh);
        const changed = !rec || rec.t !== mesh.lastChangedTime;
        if (changed) {
          if (rec) parent.remove(rec.obj);
          const verts = mesh.vertices || mesh.meshVertices; const idx = mesh.indices || mesh.meshIndices;
          const geo = new THREE.BufferGeometry();
          if (verts && idx) {
            const arr = verts instanceof Float32Array ? verts : new Float32Array(verts);
            geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
            geo.setIndex(Array.from(idx));
            geo.computeVertexNormals();
          }
          const obj = new THREE.Mesh(geo, wireMat(0.22));
          rec = { obj, t: mesh.lastChangedTime }; this.xrMeshes.set(mesh, rec); parent.add(obj);
        }
        rec.obj.position.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
        rec.obj.quaternion.set(pose.transform.orientation.x, pose.transform.orientation.y, pose.transform.orientation.z, pose.transform.orientation.w);
      }
      for (const [m, rec] of this.xrMeshes) if (!seen.has(m)) { parent.remove(rec.obj); this.xrMeshes.delete(m); }
    }
    // sparse depth point cloud
    try {
      const views = this.renderer.xr.getCamera().cameras || [];
      const view = views[0];
      if (view && frame.getDepthInformation) {
        const info = frame.getDepthInformation(view);
        if (info && info.getDepthInMeters) {
          const W = 32, H = 24, pos = [];
          for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
            const u = (i + 0.5) / W, v = (j + 0.5) / H;
            const d = info.getDepthInMeters(u, v);
            if (!d || d < 0.15 || d > 6) continue;
            // approximate camera-space point; good enough as a scan hint
            const fov = view.fov || 50, asp = view.aspect || 1;
            const th = Math.tan((fov * Math.PI / 180) / 2);
            const x = (u * 2 - 1) * th * asp * d, y = (1 - v * 2) * th * d, z = -d;
            pos.push(x, y, z);
          }
          if (pos.length) {
            if (!this.depthCloud) {
              const g = new THREE.BufferGeometry();
              g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
              this.depthCloud = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc27bff, size: 0.02, transparent: true, opacity: 0.7, depthWrite: false }));
              parent.add(this.depthCloud);
            } else {
              this.depthCloud.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            }
            const pose = view.matrixWorld;
            if (pose) this.depthCloud.matrixWorld.copy(pose), this.depthCloud.matrixAutoUpdate = false;
          }
        }
      }
    } catch (e) { /* depth is optional */ }

    const views = this.renderer.xr.getCamera().cameras || [];
    const xrView = views[0];
    if (xrView) {
      if (this.scan && this.scan.mode === 'capturing') this.scan.integrateXr(frame, xrView);
      else if (this.scan) this.scan.updateLiveDepth(frame, xrView);
    }

    if (this.hitSource) {
      const hits = frame.getHitTestResults(this.hitSource);
      if (hits && hits.length) {
        const pose = hits[0].getPose(this.xrRef);
        if (pose) {
          this.reticle.visible = !!this.twins.find((t) => !t.placed);
          this.reticle.position.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
          this.hoverHit = this.reticle.position.clone();
        }
      } else this.reticle.visible = false;
    }
  }

  _loop(time, frame) {
    const dt = Math.min(this.clock.getDelta(), 0.1); this.time += dt;
    if (frame) this._syncXrScan(frame);
    if (!this.renderer.xr.isPresenting) this.controls.update();
    const cam = this._cam();
    if (this.ready) {
      for (const t of this.twins) {
        if (!t.vrm) continue;
        t.time += dt;
        let w;
        if (t.speaking && t.analyser) {
          t.analyser.getFloatTimeDomainData(this.td);
          const sr = t.analyser.context.sampleRate, n = Math.min(this.td.length, Math.round(sr * 0.032));
          w = t.lip.update(this.td.subarray(this.td.length - n), sr, dt);
        } else w = t.lip.update(this.silent, 16000, dt);
        t.vol += (t.lip.volume - t.vol) * (1 - Math.exp(-dt / 0.15));
        const em = t.vrm.expressionManager;
        const mouth = t.forceMouth || mixMouth(w);
        for (const k of SHAPES) em.setValue(k, clamp01(mouth[k] || 0));
        const ht = t.speaking ? (t.id === 'sami' ? 0.05 : 0.14) : (t.id === 'sami' ? 0.02 : 0.08);
        t.happy += (ht - t.happy) * (1 - Math.exp(-dt * 2)); em.setValue('happy', t.happy);
        if (t.id === 'sami') em.setValue('relaxed', 0.22);
        let blink = 0;
        if (t.blinkT < 0 && t.time > t.nextBlink) t.blinkT = 0;
        if (t.blinkT >= 0) {
          t.blinkT += dt; const q = t.blinkT / 0.12;
          blink = q < 0.4 ? q / 0.4 : Math.max(0, 1 - (q - 0.4) / 0.6);
          if (q >= 1) { t.blinkT = -1; blink = 0; t.nextBlink = t.time + 2.6 + rnd() * 4.5; if (rnd() < 0.15) t.nextBlink = t.time + 0.25; }
        }
        em.setValue('blink', blink);
        this._pose(t, t.time, t.speaking ? t.vol : 0);
        this._samiProximity(t, cam, dt);
        this._stepLocomotion(t, cam, dt);
        this._lookAtUser(t, cam);
        t.vrm.update(dt);
        const ring = t.ring.userData.ring;
        const on = this.selected === t.id || t.speaking;
        ring.material.opacity += ((on ? 0.9 : 0.0) - ring.material.opacity) * (1 - Math.exp(-dt * 8));
        ring.material.color.setHex(t.speaking ? 0xe08bff : 0xb35cff);
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.frames = (this.frames || 0) + 1;
  }
}
