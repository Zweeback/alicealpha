// RESISTANCE MVP-0 · Issue 1: Cell-Shade-Szene mit Lungen-Gewebe und Jungen-Platzhalter.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createCellShadeMaterial, addInkOutline, updateOutlineResolution, syncLightsToCamera, CELL_SHADE_VERSION,
} from './shaders/cellShade.js';

const params = new URLSearchParams(location.search);
const camPreset = params.get('cam') || 'wide';
const vrmUrl = params.get('vrm'); // optionaler VRM-Hook, z. B. ?vrm=../nyx/Nyx-A.vrm (alice.vrm wird nie geladen)

const canvas = document.getElementById('c');
const statsEl = document.getElementById('stats');
const errEl = document.getElementById('err');
const errors = [];
window.addEventListener('error', (e) => { errors.push(String(e.message)); errEl.textContent = errors.join('\n'); });

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x5a2444);
scene.fog = new THREE.Fog(0x5a2444, 34, 70);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
const PRESETS = {
  wide:  { pos: [11, 7.5, 15],  target: [0, 2.2, 0] },
  close: { pos: [2.4, 3.1, 4.2], target: [0, 2.3, 0.2] },
};
const preset = PRESETS[camPreset] || PRESETS.wide;
camera.position.set(...preset.pos);

const controls = new OrbitControls(camera, canvas);
controls.target.set(...preset.target);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 2;
controls.maxDistance = 40;

// Licht-Richtungen in Weltkoordinaten (zum Licht hin): starkes warmes Key, kuehles Rim.
const KEY_DIR = new THREE.Vector3(0.55, 0.85, 0.45);
const RIM_DIR = new THREE.Vector3(-0.6, 0.35, -0.7);

const cellMaterials = [];
const outlines = [];
function shade(mesh, color, opts = {}) {
  const m = createCellShadeMaterial({ color, keyDir: KEY_DIR, rimDir: RIM_DIR, ...opts });
  mesh.material = m;
  cellMaterials.push(m);
  if (opts.outline !== false) outlines.push(addInkOutline(mesh, { thicknessPx: opts.thicknessPx ?? 2.6, inkColor: opts.inkColor }));
  mesh.castShadow = false;
  return mesh;
}
function M(geo, color, opts) { return shade(new THREE.Mesh(geo, null), color, opts); }

// ---------- Deterministischer Zufall ----------
let seed = 1337;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

const lung = new THREE.Group(); lung.name = 'lungen-gewebe';
scene.add(lung);
const pulsing = [];

// Boden: organisches Lungengewebe (rosa), flach cell-shaded
const floor = M(new THREE.CylinderGeometry(26, 27, 1.2, 64), 0xd9637f, { bands: 3, shadowTint: 0x9a6a9a });
floor.position.y = -0.6; floor.name = 'gewebe-boden';
lung.add(floor);

// Bronchien-Boegen: Torbögen aus halben Tori
const archColors = [0xe88aa0, 0xf0a0a8, 0xc9557a];
for (let i = 0; i < 7; i++) {
  const a = (i / 7) * Math.PI * 2 + 0.3;
  const r = 11 + rnd() * 4;
  const arch = M(new THREE.TorusGeometry(2.2 + rnd() * 0.8, 0.55, 12, 28, Math.PI), archColors[i % 3], { bands: 3 });
  arch.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  arch.rotation.y = -a + Math.PI / 2;
  arch.name = 'bronchien-bogen-' + i;
  lung.add(arch);
}

// Bronchien-Roehren, die aus dem Boden ragen
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + 1.1;
  const tube = M(new THREE.CylinderGeometry(1.1, 1.5, 5 + rnd() * 2, 20, 1, true), 0xf2b3b0, { bands: 3, side: THREE.DoubleSide });
  tube.position.set(Math.cos(a) * 17, 2.4, Math.sin(a) * 17);
  tube.rotation.z = (rnd() - 0.5) * 0.3;
  lung.add(tube);
  const rim = M(new THREE.TorusGeometry(1.1, 0.22, 10, 28), 0xbfe9ff, { bands: 2, outline: true, thicknessPx: 2 });
  rim.rotation.x = Math.PI / 2;
  rim.position.set(tube.position.x, tube.position.y + 2.6, tube.position.z);
  rim.name = 'schleimhaut-rand';
  lung.add(rim);
}

// Alveolen: pulsierende Kuppeln in Trauben
function alveolusCluster(cx, cz, count, scale) {
  for (let i = 0; i < count; i++) {
    const s = (0.7 + rnd() * 0.9) * scale;
    const dome = M(new THREE.SphereGeometry(s, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), i % 3 === 0 ? 0xffb0b8 : 0xf58fa4, { bands: 3, shadowTint: 0xa06a98 });
    const ang = rnd() * Math.PI * 2, dist = rnd() * 1.8 * scale;
    dome.position.set(cx + Math.cos(ang) * dist, 0, cz + Math.sin(ang) * dist);
    dome.userData.phase = rnd() * Math.PI * 2;
    dome.userData.base = s;
    pulsing.push(dome);
    lung.add(dome);
  }
}
const clusters = [[-6, -4], [6.5, -5], [-8, 4], [7.5, 5], [0, -9], [-13, -1], [13, 1], [3, 9], [-4, 9], [0, 13]];
clusters.forEach(([x, z], i) => alveolusCluster(x, z, 4 + (i % 3), 0.9 + (i % 2) * 0.3));

// Hintergrund-Gewebekuppel (Lungenwand) mit Rippen
// Lungenwand: flache Grundfarbe, damit der Rim-Step sie nicht komplett einfaerbt.
const wall = new THREE.Mesh(new THREE.SphereGeometry(30, 40, 24), new THREE.MeshBasicMaterial({ color: 0x8e3a5e, side: THREE.BackSide }));
wall.position.y = -1;
lung.add(wall);

// ---------- Fluffiger 3D-Junge (VRM-Platzhalter) ----------
const boy = new THREE.Group(); boy.name = 'junge-platzhalter';
scene.add(boy);

const SKIN = 0xf6c9a8, HAIR = 0x5a3a2a, JACKET = 0x3f7fd6, PANTS = 0x2d3a5c, SCARF = 0xf2c230, SHOE = 0x3a2a2a;
function part(geo, color, x, y, z, opts = {}) {
  const m = M(geo, color, { bands: 3, thicknessPx: 2.8, ...opts });
  m.position.set(x, y, z);
  boy.add(m);
  return m;
}
// Beine + Schuhe
part(new THREE.CapsuleGeometry(0.2, 0.7, 6, 14), PANTS, -0.26, 0.75, 0);
part(new THREE.CapsuleGeometry(0.2, 0.7, 6, 14), PANTS, 0.26, 0.75, 0);
part(new THREE.SphereGeometry(0.26, 16, 12), SHOE, -0.26, 0.2, 0.08).scale.set(1, 0.7, 1.4);
part(new THREE.SphereGeometry(0.26, 16, 12), SHOE, 0.26, 0.2, 0.08).scale.set(1, 0.7, 1.4);
// Fluffiger, rundlicher Koerper (Jacke)
const torso = part(new THREE.SphereGeometry(0.78, 28, 20), JACKET, 0, 1.75, 0);
torso.scale.set(1.05, 1.0, 0.95);
// Arme
const armL = part(new THREE.CapsuleGeometry(0.19, 0.6, 6, 14), JACKET, -0.92, 1.75, 0); armL.rotation.z = 0.35;
const armR = part(new THREE.CapsuleGeometry(0.19, 0.6, 6, 14), JACKET, 0.92, 1.75, 0); armR.rotation.z = -0.35;
part(new THREE.SphereGeometry(0.2, 14, 10), SKIN, -1.08, 1.28, 0.02);
part(new THREE.SphereGeometry(0.2, 14, 10), SKIN, 1.08, 1.28, 0.02);
// Schal
const scarf = part(new THREE.TorusGeometry(0.5, 0.17, 12, 28), SCARF, 0, 2.42, 0); scarf.rotation.x = Math.PI / 2;
const scarfTail = part(new THREE.BoxGeometry(0.26, 0.8, 0.1), SCARF, 0.28, 2.0, 0.62); scarfTail.rotation.z = -0.15;
// Kopf, gross und rund
const head = part(new THREE.SphereGeometry(0.72, 32, 24), SKIN, 0, 3.05, 0);
// Haare: Kappe + fluffige Bueschel
const hairCap = part(new THREE.SphereGeometry(0.76, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42), HAIR, 0, 3.1, -0.06);
for (let i = 0; i < 7; i++) {
  const a = -Math.PI * 0.1 + (i / 6) * Math.PI * 1.2;
  const tuft = part(new THREE.ConeGeometry(0.2, 0.55, 8), HAIR, Math.cos(a) * 0.55, 3.62 + Math.sin(a) * 0.18, 0.25 + Math.sin(a) * 0.1, { thicknessPx: 2.2 });
  tuft.rotation.z = -Math.cos(a) * 0.9;
  tuft.rotation.x = -0.3;
}
const fringe = part(new THREE.SphereGeometry(0.3, 16, 12), HAIR, 0.2, 3.55, 0.5); fringe.scale.set(1.6, 0.6, 0.8);
// Augen (einfach, ohne Outline) + Wangen
for (const x of [-0.25, 0.25]) {
  const eye = M(new THREE.SphereGeometry(0.09, 14, 10), 0x14101c, { bands: 2, outline: false });
  eye.position.set(x, 3.0, 0.69); eye.scale.set(1, 1.3, 0.5); boy.add(eye);
  const cheek = M(new THREE.SphereGeometry(0.11, 12, 8), 0xf08a8a, { bands: 2, outline: false });
  cheek.position.set(x * 1.9, 2.88, 0.58); cheek.scale.set(1.2, 0.7, 0.3); boy.add(cheek);
}
// Anker-Glow: Ring unter den Fuessen (Koerper bleibt Anker auf dem Deck)
const anchor = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 10, 48), new THREE.MeshBasicMaterial({ color: 0x7fffd4 }));
anchor.rotation.x = Math.PI / 2; anchor.position.y = 0.05; anchor.name = 'anker-glow';
boy.add(anchor);
const anchorDisc = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshBasicMaterial({ color: 0x7fffd4, transparent: true, opacity: 0.22, depthWrite: false }));
anchorDisc.rotation.x = -Math.PI / 2; anchorDisc.position.y = 0.03;
boy.add(anchorDisc);

// Optionales VRM: ersetzt den Platzhalter nur, wenn ?vrm=... angegeben ist.
let vrmLoaded = false;
async function tryLoadVrm() {
  if (!vrmUrl) return;
  if (/alice\.vrm(\?|$)/i.test(vrmUrl)) { console.warn('[resistance] alice.vrm ist gesperrt, Hook ignoriert.'); return; }
  try {
    const [{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'), import('@pixiv/three-vrm'),
    ]);
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    const gltf = await loader.loadAsync(vrmUrl);
    const vrm = gltf.userData.vrm;
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => {
      if (o.isMesh) {
        const col = o.material?.color ? o.material.color.getHex() : 0xffffff;
        shade(o, col, { bands: 3, thicknessPx: 2.2, skinning: !!o.isSkinnedMesh });
      }
    });
    for (const c of [...boy.children]) if (c !== anchor && c !== anchorDisc) c.visible = false;
    boy.add(vrm.scene);
    vrmLoaded = true;
  } catch (e) {
    console.warn('[resistance] VRM-Hook fehlgeschlagen, Platzhalter bleibt:', e?.message || e);
  }
}

// ---------- Resize ----------
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  updateOutlineResolution(scene, innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

// ---------- Loop ----------
const clock = new THREE.Clock();
let frames = 0, fps = 0, fpsT = performance.now(), ready = false;
function meshCount() { let n = 0; scene.traverse((o) => { if (o.isMesh && !o.userData.isInkOutline) n++; }); return n; }

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  for (const d of pulsing) {
    const k = 1 + Math.sin(t * 1.6 + d.userData.phase) * 0.06;
    d.scale.set(k, 1 + (k - 1) * 1.6, k);
  }
  boy.position.y = Math.sin(t * 1.8) * 0.06;
  anchor.material.color.setHSL(0.45, 1, 0.6 + Math.sin(t * 3) * 0.12);
  anchor.rotation.z = t * 0.6;
  controls.update();
  camera.updateMatrixWorld();
  syncLightsToCamera(cellMaterials, camera, KEY_DIR, RIM_DIR);
  renderer.render(scene, camera);

  frames++;
  const now = performance.now();
  if (now - fpsT > 500) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; }
  const info = renderer.info;
  statsEl.textContent = `FPS ${fps}\nDrawcalls ${info.render.calls}\nDreiecke ${info.render.triangles}\nMeshes ${meshCount()}\nOutlines ${outlines.length}`;

  if (!ready && renderer.info.render.frame > 3) {
    ready = true;
    window.__RESISTANCE_READY__ = true;
  }
  window.__RESISTANCE_STATS__ = {
    fps, drawCalls: info.render.calls, triangles: info.render.triangles,
    meshes: meshCount(), outlines: outlines.length, cellMaterials: cellMaterials.length,
    shaderVersion: CELL_SHADE_VERSION, camera: camPreset, vrmLoaded, errors: errors.slice(),
  };
}

await tryLoadVrm();
animate();
