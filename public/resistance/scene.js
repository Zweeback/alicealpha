// RESISTANCE MVP-0 · Vertikaler Slice: Deck (Don Karnage) -> harter Cut -> Nano-Lunge.
// Art Direction (Benjamin, 18.12.2026): Ghost in the Shell + Rumpelstilzchen.
// Kalt, hart, dunkel, bedrohlich. Stahl/Schiefer, tiefe Schattenbaender, rotes + cyan Neon.
import * as THREE from 'three';
import {
  createCellShadeMaterial, addInkOutline, updateOutlineResolution, syncLightsToCamera, CELL_SHADE_VERSION,
} from './shaders/cellShade.js';

const params = new URLSearchParams(location.search);
const vrmUrl = params.get('vrm'); // optional, z. B. ?vrm=../nyx/Nyx-A.vrm — alice.vrm wird nie geladen
const startLevel = params.get('level') === 'lung' ? 'lung' : 'deck';

const canvas = document.getElementById('c');
const statsEl = document.getElementById('stats');
const errEl = document.getElementById('err');
const levelNameEl = document.getElementById('levelname');
const errors = [];
window.addEventListener('error', (e) => { errors.push(String(e.message)); errEl.textContent = errors.join('\n'); });

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 400);

// Kaltes, hartes Key-Licht + cyan Rim.
const KEY_DIR = new THREE.Vector3(-0.45, 0.8, 0.4);
const RIM_DIR = new THREE.Vector3(0.7, 0.25, -0.65);

const cellMaterials = [];
const outlines = [];
function shade(mesh, color, opts = {}) {
  const m = createCellShadeMaterial({
    color, keyDir: KEY_DIR, rimDir: RIM_DIR,
    shadowTint: opts.shadowTint ?? 0x3a4660, rimColor: opts.rimColor ?? 0x2fd8ff,
    bands: opts.bands ?? 3, specStep: opts.specStep ?? 0.5, rimStep: opts.rimStep ?? 0.22,
    side: opts.side, opacity: opts.opacity,
  });
  mesh.material = m;
  cellMaterials.push(m);
  if (opts.outline !== false) outlines.push(addInkOutline(mesh, { thicknessPx: opts.thicknessPx ?? 2.4, inkColor: 0x02030a }));
  return mesh;
}
function M(geo, color, opts) { return shade(new THREE.Mesh(geo, null), color, opts); }
function neon(geo, color, opacity = 1) {
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

let seed = 4711;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

// =====================================================================
// LEVEL 1 · Don-Karnage-Luftschiff-Deck
// =====================================================================
const deck = new THREE.Group(); deck.name = 'level-deck';
scene.add(deck);
const deckAnim = [];

// Himmel: stuermische, kalte Kuppel mit dunklen Wolkenbaendern
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vP;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec3 d = normalize(vP);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(vec3(0.10, 0.13, 0.18), vec3(0.015, 0.02, 0.04), smoothstep(0.35, 0.9, h));
          float n = noise(d.xz * 6.0 / (abs(d.y) + 0.35) + vec2(3.0, 1.0));
          float bands = step(0.55, n) * 0.5 + step(0.72, n) * 0.5;
          col = mix(col, vec3(0.03, 0.035, 0.055), bands * 0.8);
          // ferner roter Wetterleucht-Schein am Horizont
          col += vec3(0.35, 0.03, 0.05) * (1.0 - smoothstep(0.0, 0.12, abs(d.y - 0.02))) * step(0.2, d.x);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  sky.name = 'sturm-himmel';
  deck.add(sky);
}

// Decksplanken: verwittertes, dunkles Holz
const plankColors = [0x3a2c24, 0x33271f, 0x40312a, 0x2c221c];
for (let i = -14; i <= 14; i++) {
  const p = M(new THREE.BoxGeometry(46, 0.35, 0.92), plankColors[(i + 14) % 4], { bands: 3, shadowTint: 0x2a3040, thicknessPx: 1.4, rimColor: 0x1fa8cc, specStep: 1.1 });
  p.position.set(0, -0.17, i * 1.0);
  deck.add(p);
}
// Stahlplatten als Flicken
for (const [x, z, w, d] of [[-12, 4, 6, 3], [9, -6, 5, 4], [14, 7, 4, 3]]) {
  const plate = M(new THREE.BoxGeometry(w, 0.12, d), 0x3b4552, { bands: 3, shadowTint: 0x252c3a });
  plate.position.set(x, 0.06, z);
  deck.add(plate);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bolt = M(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), 0x6b7684, { outline: false });
    bolt.position.set(x + sx * (w / 2 - 0.3), 0.14, z + sz * (d / 2 - 0.3));
    deck.add(bolt);
  }
}

// Rumpf / Reling: Stahl + rote Mechanik
for (const side of [-1, 1]) {
  const hull = M(new THREE.BoxGeometry(48, 2.2, 0.6), 0x2a313c, { bands: 3, shadowTint: 0x20283a });
  hull.position.set(0, 0.9, side * 14.6);
  deck.add(hull);
  const rail = M(new THREE.CylinderGeometry(0.12, 0.12, 48, 10), 0x8e1c26, { bands: 2, shadowTint: 0x3a2030 });
  rail.rotation.z = Math.PI / 2; rail.position.set(0, 2.3, side * 14.6);
  deck.add(rail);
  for (let x = -23; x <= 23; x += 3.3) {
    const post = M(new THREE.BoxGeometry(0.22, 1.5, 0.22), 0x6e1822, { bands: 2 });
    post.position.set(x, 1.6, side * 14.6);
    deck.add(post);
  }
  // cyan Neon-Gefahrenstreifen an der Bordwand
  const strip = neon(new THREE.BoxGeometry(48, 0.08, 0.06), 0x27e0ff);
  strip.position.set(0, 0.35, side * 14.25);
  deck.add(strip);
}
for (const end of [-1, 1]) {
  const hull = M(new THREE.BoxGeometry(0.6, 2.2, 29), 0x2a313c, { bands: 3, shadowTint: 0x20283a });
  hull.position.set(end * 23.3, 0.9, 0);
  deck.add(hull);
  const rail = M(new THREE.CylinderGeometry(0.12, 0.12, 29, 10), 0x8e1c26, { bands: 2 });
  rail.rotation.x = Math.PI / 2; rail.position.set(end * 23.3, 2.3, 0);
  deck.add(rail);
}

// Maschinengehaeuse + Schornstein (Backbord achtern)
{
  const engine = M(new THREE.BoxGeometry(6, 4.2, 5), 0x343d49, { bands: 3, shadowTint: 0x222a3a });
  engine.position.set(-16, 2.1, -9); deck.add(engine);
  const housing = M(new THREE.CylinderGeometry(1.8, 2.0, 2.2, 18), 0x7a1a24, { bands: 3, shadowTint: 0x3a2030 });
  housing.rotation.x = Math.PI / 2; housing.position.set(-16, 2.4, -6.2); deck.add(housing);
  for (let i = 0; i < 3; i++) {
    const pipe = M(new THREE.CylinderGeometry(0.28, 0.28, 5.5, 10), 0x4a5563, { bands: 2 });
    pipe.position.set(-18 + i * 1.6, 6.6, -10.5); deck.add(pipe);
  }
  const stack = M(new THREE.CylinderGeometry(1.1, 1.3, 6, 16), 0x2c333d, { bands: 3 });
  stack.position.set(-19, 6.8, -7); deck.add(stack);
  const stackRing = neon(new THREE.TorusGeometry(1.15, 0.09, 8, 28), 0xff2233);
  stackRing.rotation.x = Math.PI / 2; stackRing.position.set(-19, 9.2, -7); deck.add(stackRing);
  // rote Warnleuchte
  const beacon = neon(new THREE.SphereGeometry(0.35, 14, 10), 0xff1f33);
  beacon.position.set(-16, 4.5, -9); deck.add(beacon);
  const beaconLight = new THREE.PointLight(0xff1f33, 30, 18, 2);
  beaconLight.position.copy(beacon.position); deck.add(beaconLight);
  deckAnim.push((t) => { const k = Math.sin(t * 4) > 0 ? 1 : 0.25; beacon.material.color.setRGB(k, 0.08 * k, 0.12 * k); beaconLight.intensity = 30 * k; });
  // Zahnraeder
  for (const [gx, gy, gr] of [[-13.2, 2.6, 1.1], [-12.2, 1.2, 0.7]]) {
    const gear = M(new THREE.CylinderGeometry(gr, gr, 0.3, 12), 0x8a1e28, { bands: 2 });
    gear.rotation.x = Math.PI / 2; gear.position.set(gx, gy, -6.3); deck.add(gear);
    deckAnim.push((t) => { gear.rotation.y = t * (gr > 1 ? 0.8 : -1.2); });
  }
}

// Propeller am Heck
{
  const hub = M(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 14), 0x4a5563, { bands: 2 });
  hub.rotation.z = Math.PI / 2; hub.position.set(24.2, 3.2, 0); deck.add(hub);
  const prop = new THREE.Group(); prop.position.set(24.6, 3.2, 0); deck.add(prop);
  for (let i = 0; i < 3; i++) {
    const blade = M(new THREE.BoxGeometry(0.12, 4.6, 0.7), 0x6b2028, { bands: 2, shadowTint: 0x3a2030 });
    blade.position.y = 2.3;
    const pivot = new THREE.Group(); pivot.rotation.x = (i / 3) * Math.PI * 2; pivot.add(blade);
    prop.add(pivot);
  }
  deckAnim.push((t) => { prop.rotation.x = t * 6; });
  const mast = M(new THREE.CylinderGeometry(0.35, 0.45, 3.2, 10), 0x2c333d, { bands: 2 });
  mast.position.set(24.2, 1.6, 0); deck.add(mast);
}

// Bruecke / Steuerhaus vorn
{
  const bridge = M(new THREE.BoxGeometry(7, 4.5, 6), 0x303844, { bands: 3, shadowTint: 0x222a3a });
  bridge.position.set(17, 2.25, 8.5); deck.add(bridge);
  for (let i = 0; i < 3; i++) {
    const win = neon(new THREE.PlaneGeometry(1.2, 0.9), 0x2fd8ff);
    win.position.set(13.49, 3.0, 6.8 + i * 1.7); win.rotation.y = -Math.PI / 2; deck.add(win);
  }
  const roof = M(new THREE.BoxGeometry(7.6, 0.4, 6.6), 0x1f252e, { bands: 2 });
  roof.position.set(17, 4.7, 8.5); deck.add(roof);
}

// Mast mit zerrissenem Wimpel
{
  const mast = M(new THREE.CylinderGeometry(0.25, 0.35, 14, 10), 0x2a211b, { bands: 2 });
  mast.position.set(2, 7, -12.5); deck.add(mast);
  const spar = M(new THREE.BoxGeometry(7, 0.25, 0.25), 0x2a211b, { bands: 2 });
  spar.position.set(2, 12.5, -12.5); deck.add(spar);
  const flag = M(new THREE.PlaneGeometry(3.2, 1.4), 0x5a121a, { bands: 2, side: THREE.DoubleSide, outline: false });
  flag.position.set(3.8, 11.6, -12.5); deck.add(flag);
  deckAnim.push((t) => { flag.rotation.y = Math.sin(t * 3) * 0.25; });
}

// Anker-Bake: hier bleibt der Koerper des Jungen verankert
const anchorBeacon = new THREE.Group(); anchorBeacon.name = 'anker-bake';
deck.add(anchorBeacon);
{
  const base = M(new THREE.CylinderGeometry(1.6, 1.9, 0.5, 8), 0x2c333d, { bands: 3 });
  base.position.set(-8, 0.25, -3); anchorBeacon.add(base);
  const column = neon(new THREE.CylinderGeometry(0.18, 0.18, 3.2, 10), 0x27e0ff, 0.85);
  column.position.set(-8, 2.0, -3); anchorBeacon.add(column);
  const ring = neon(new THREE.TorusGeometry(1.25, 0.06, 8, 40), 0x27e0ff);
  ring.rotation.x = Math.PI / 2; ring.position.set(-8, 0.55, -3); anchorBeacon.add(ring);
  const runeRing = neon(new THREE.TorusGeometry(0.9, 0.04, 8, 6), 0xff2a3c);
  runeRing.rotation.x = Math.PI / 2; runeRing.position.set(-8, 3.7, -3); anchorBeacon.add(runeRing);
  const light = new THREE.PointLight(0x27e0ff, 25, 14, 2); light.position.set(-8, 2.5, -3); anchorBeacon.add(light);
  deckAnim.push((t) => { runeRing.rotation.z = t * 0.8; ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05); });
}

// =====================================================================
// LEVEL 2 · Nano-Lunge (kalt, dunkel, organisch-industriell)
// =====================================================================
const lung = new THREE.Group(); lung.name = 'level-lunge';
scene.add(lung);
const pulsing = [];
const veins = [];

const lfloor = M(new THREE.CylinderGeometry(26, 27, 1.2, 64), 0x4a2230, { bands: 3, shadowTint: 0x2a2f45, rimColor: 0x2fd8ff });
lfloor.position.y = -0.6; lfloor.name = 'bronchien-boden';
lung.add(lfloor);
// Bronchial-Rippen im Boden
for (let i = 0; i < 9; i++) {
  const a = (i / 9) * Math.PI * 2;
  const rib = M(new THREE.TorusGeometry(6 + (i % 3) * 5, 0.18, 8, 60), 0x5e2a38, { bands: 2, outline: false });
  rib.rotation.x = Math.PI / 2; rib.position.y = 0.02;
  lung.add(rib);
}

// Bronchien-Boegen aus kaltem Gewebe mit roten Adern
for (let i = 0; i < 7; i++) {
  const a = (i / 7) * Math.PI * 2 + 0.3;
  const r = 11 + rnd() * 4;
  const arch = M(new THREE.TorusGeometry(2.2 + rnd() * 0.8, 0.55, 12, 28, Math.PI), i % 2 ? 0x5a2c3c : 0x45304a, { bands: 3, shadowTint: 0x262c42 });
  arch.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  arch.rotation.y = -a + Math.PI / 2;
  lung.add(arch);
  const vein = neon(new THREE.TorusGeometry(2.2 + (i % 2) * 0.8, 0.07, 6, 28, Math.PI), i % 2 ? 0xff2438 : 0x27e0ff);
  vein.position.copy(arch.position); vein.rotation.copy(arch.rotation);
  lung.add(vein); veins.push(vein);
}

// Bronchien-Roehren
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + 1.1;
  const tube = M(new THREE.CylinderGeometry(1.1, 1.5, 5 + rnd() * 2, 20, 1, true), 0x53303e, { bands: 3, side: THREE.DoubleSide, shadowTint: 0x262c42 });
  tube.position.set(Math.cos(a) * 17, 2.4, Math.sin(a) * 17);
  tube.rotation.z = (rnd() - 0.5) * 0.3;
  lung.add(tube);
  const rim = neon(new THREE.TorusGeometry(1.12, 0.09, 8, 28), 0x27e0ff);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(tube.position.x, tube.position.y + 2.6, tube.position.z);
  lung.add(rim);
}

// Alveolen: pulsierende Kuppeln, dunkel-karmin mit Schiefer-Schatten
function alveolusCluster(cx, cz, count, scale) {
  for (let i = 0; i < count; i++) {
    const s = (0.7 + rnd() * 0.9) * scale;
    const dome = M(new THREE.SphereGeometry(s, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), i % 3 === 0 ? 0x6e2c3a : 0x58283a, { bands: 3, shadowTint: 0x252b40 });
    const ang = rnd() * Math.PI * 2, dist = rnd() * 1.8 * scale;
    dome.position.set(cx + Math.cos(ang) * dist, 0, cz + Math.sin(ang) * dist);
    dome.userData.phase = rnd() * Math.PI * 2;
    pulsing.push(dome);
    lung.add(dome);
  }
}
[[-6, -4], [6.5, -5], [-8, 4], [7.5, 5], [0, -9], [-13, -1], [13, 1], [3, 9], [-4, 9], [0, 13]]
  .forEach(([x, z], i) => alveolusCluster(x, z, 4 + (i % 3), 0.9 + (i % 2) * 0.3));

// Leuchtadern ueber den Boden
for (let i = 0; i < 10; i++) {
  const a = rnd() * Math.PI * 2, r0 = 3 + rnd() * 6;
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const rr = r0 + k * 2.2;
    pts.push(new THREE.Vector3(Math.cos(a + Math.sin(k) * 0.25) * rr, 0.05, Math.sin(a + Math.sin(k) * 0.25) * rr));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const v = neon(new THREE.TubeGeometry(curve, 24, 0.06, 6, false), i % 3 === 0 ? 0x27e0ff : 0xff2438);
  lung.add(v); veins.push(v);
}

// Hoehlenwand
const lwall = new THREE.Mesh(new THREE.SphereGeometry(30, 40, 24), new THREE.MeshBasicMaterial({ color: 0x1c0f1a, side: THREE.BackSide }));
lwall.position.y = -1;
lung.add(lwall);

// ---------- Glyphen-Pathogene (Grimm / Rumpelstilzchen) ----------
function glyphTexture(glyph, color, ring) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = ring; g.lineWidth = 10;
  g.beginPath();
  if (ring === 'virus') { /* placeholder */ }
  g.stroke();
  g.strokeStyle = color; g.lineWidth = 8;
  if (ring === 'hex') {
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; const x = 128 + Math.cos(a) * 108, y = 128 + Math.sin(a) * 108; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.stroke();
  } else {
    g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 86, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); g.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); g.stroke(); }
  }
  g.fillStyle = color;
  g.shadowColor = color; g.shadowBlur = 24;
  g.font = 'bold 140px "Noto Sans Runic", "Segoe UI Symbol", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(glyph, 128, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const pathogens = [];
function makePathogen(type, x, z, phase) {
  const grp = new THREE.Group();
  const isVirus = type === 'virus';
  const color = isVirus ? '#ff2a3c' : '#27e0ff';
  const tex = glyphTexture(isVirus ? '\u16c9' : '\u16a6', color, isVirus ? 'spike' : 'hex');
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.setScalar(isVirus ? 2.4 : 2.0);
  grp.add(sprite);
  // Koerper darunter: Bakterium = Kapsel/Stab, Virus = Ikosaeder mit Stacheln
  if (isVirus) {
    const core = M(new THREE.IcosahedronGeometry(0.55, 0), 0x5a1220, { bands: 2, thicknessPx: 2 });
    core.position.y = -1.6; grp.add(core);
    for (let i = 0; i < 8; i++) {
      const st = M(new THREE.ConeGeometry(0.09, 0.5, 6), 0xff2a3c, { outline: false, bands: 2 });
      const a = (i / 8) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.7, -1.6 + Math.sin(a * 2) * 0.3, Math.sin(a) * 0.7);
      st.lookAt(grp.position.clone().set(Math.cos(a) * 3, st.position.y + Math.sin(a * 2), Math.sin(a) * 3));
      st.rotateX(Math.PI / 2);
      grp.add(st);
    }
  } else {
    const rod = M(new THREE.CapsuleGeometry(0.32, 1.1, 6, 12), 0x1d4a5a, { bands: 2, thicknessPx: 2, rimColor: 0x27e0ff });
    rod.rotation.z = Math.PI / 2; rod.position.y = -1.4; grp.add(rod);
  }
  grp.position.set(x, 3.0, z);
  grp.userData = { type, phase, home: new THREE.Vector3(x, 3.0, z), radius: 3 + rnd() * 3, state: 'patrouille' };
  lung.add(grp);
  pathogens.push(grp);
  return grp;
}
makePathogen('bacterium', -6, -3, 0);
makePathogen('bacterium', 7, 4, 2.1);
makePathogen('bacterium', -3, 8, 4.0);
makePathogen('virus', 5, -6, 1.0);
makePathogen('virus', -9, 2, 3.3);

// ---------- Resistenz-Tabelle ----------
let resistanceTable = null;
async function loadTable() {
  try {
    const res = await fetch('./data/resistance-table.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    resistanceTable = await res.json();
  } catch (e) {
    console.warn('[resistance] Tabelle nicht geladen, Fallback:', e?.message || e);
    resistanceTable = { pathogens: [
      { id: 'bacterium', name: 'Bazillen-Rune', resistenz: 0.35, tempo: 1.6, aggression: 0.25, verhalten: 'Patrouille' },
      { id: 'virus', name: 'Viren-Siegel', resistenz: 0.72, tempo: 2.4, aggression: 0.8, verhalten: 'zieht zum Jungen' },
    ] };
  }
  renderTable();
}
function tableEntry(id) { return resistanceTable?.pathogens?.find((p) => p.id === id); }
function renderTable() {
  const el = document.getElementById('tablebody');
  if (!resistanceTable) return;
  const table = document.createElement('table');
  const head = table.insertRow();
  for (const h of ['Erreger', 'Resistenz', 'Tempo', 'Aggr.']) { const th = document.createElement('th'); th.textContent = h; head.appendChild(th); }
  for (const p of resistanceTable.pathogens) {
    const row = table.insertRow();
    for (const v of [String(p.name), Number(p.resistenz).toFixed(2), Number(p.tempo).toFixed(1), Number(p.aggression).toFixed(2)]) {
      const td = row.insertCell(); td.textContent = v;
    }
  }
  const note = document.createElement('div');
  note.style.cssText = 'margin-top:6px;color:#7fb8cc';
  note.textContent = 'Resistenz erh\u00f6ht Tempo & Aggression der KI.';
  el.replaceChildren(table, note);
}

// =====================================================================
// JUNGE · schaerfere Silhouette, taktisches Visier, kalter Anker
// =====================================================================
const boy = new THREE.Group(); boy.name = 'junge';
scene.add(boy);
const boyRig = new THREE.Group(); boy.add(boyRig);

const SKIN = 0xb9a79c, HAIR = 0x14121a, COAT = 0x232a36, PANTS = 0x171c26, SCARF = 0x8c1622, BOOT = 0x0d0f14;
const legs = [];
function part(geo, color, x, y, z, opts = {}) {
  const m = M(geo, color, { bands: 3, thicknessPx: 2.6, shadowTint: 0x343c52, ...opts });
  m.position.set(x, y, z);
  boyRig.add(m);
  return m;
}
for (const s of [-1, 1]) {
  const pivot = new THREE.Group(); pivot.position.set(s * 0.26, 1.15, 0); boyRig.add(pivot);
  const leg = M(new THREE.CapsuleGeometry(0.19, 0.7, 6, 14), PANTS, { bands: 3, thicknessPx: 2.6 });
  leg.position.y = -0.45; pivot.add(leg);
  const boot = M(new THREE.BoxGeometry(0.36, 0.26, 0.62), BOOT, { bands: 2, thicknessPx: 2.2 });
  boot.position.set(0, -1.02, 0.1); pivot.add(boot);
  legs.push(pivot);
}
// Mantel: kantig, nach unten ausgestellt
const coat = part(new THREE.CylinderGeometry(0.55, 0.95, 1.5, 8), COAT, 0, 1.75, 0);
coat.rotation.y = Math.PI / 8;
const chest = part(new THREE.BoxGeometry(0.95, 0.6, 0.62), 0x2c3442, 0, 2.35, 0);
// cyan Reissverschluss-Linie
const zip = neon(new THREE.BoxGeometry(0.05, 1.3, 0.03), 0x27e0ff);
zip.position.set(0, 1.85, 0.72); boyRig.add(zip);
// Arme, leicht nach vorn (angespannte Haltung)
const armL = part(new THREE.CapsuleGeometry(0.17, 0.65, 6, 14), COAT, -0.78, 1.95, 0.12); armL.rotation.z = 0.28; armL.rotation.x = -0.35;
const armR = part(new THREE.CapsuleGeometry(0.17, 0.65, 6, 14), COAT, 0.78, 1.95, 0.12); armR.rotation.z = -0.28; armR.rotation.x = -0.35;
part(new THREE.BoxGeometry(0.26, 0.26, 0.3), 0x0d0f14, -0.9, 1.5, 0.32);
part(new THREE.BoxGeometry(0.26, 0.26, 0.3), 0x0d0f14, 0.9, 1.5, 0.32);
// Kragen hoch + roter Schal, flatternd
const collar = part(new THREE.CylinderGeometry(0.5, 0.42, 0.45, 8), 0x1a202b, 0, 2.72, -0.05);
const scarf = part(new THREE.TorusGeometry(0.42, 0.13, 10, 24), SCARF, 0, 2.66, 0); scarf.rotation.x = Math.PI / 2;
const scarfTail = part(new THREE.BoxGeometry(0.22, 0.95, 0.08), SCARF, -0.25, 2.2, -0.55); scarfTail.rotation.x = 0.35;
// Kopf, kantiger
const head = part(new THREE.SphereGeometry(0.62, 20, 16), SKIN, 0, 3.22, 0);
head.scale.set(0.95, 1.05, 0.95);
// Haare: scharfe, nach hinten gerissene Zacken
const hairCap = part(new THREE.SphereGeometry(0.66, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.36), HAIR, 0, 3.28, -0.08);
for (let i = 0; i < 8; i++) {
  const a = -Math.PI * 0.15 + (i / 7) * Math.PI * 1.3;
  const tuft = part(new THREE.ConeGeometry(0.13, 0.8, 4), HAIR, Math.cos(a) * 0.45, 3.78 + Math.sin(a) * 0.12, -0.2 - Math.sin(a) * 0.15, { thicknessPx: 2 });
  tuft.rotation.x = -0.9; tuft.rotation.z = -Math.cos(a) * 0.6;
}
// Taktisches Visier: cyan Band mit rotem Scan-Schlitz
const visor = neon(new THREE.BoxGeometry(1.02, 0.2, 0.12), 0x06202a);
visor.position.set(0, 3.22, 0.56); boyRig.add(visor);
const visorGlow = neon(new THREE.BoxGeometry(0.9, 0.07, 0.04), 0x27e0ff);
visorGlow.position.set(0, 3.22, 0.63); boyRig.add(visorGlow);
const visorStrap = part(new THREE.TorusGeometry(0.63, 0.05, 6, 24), 0x0d0f14, 0, 3.22, 0, { outline: false }); visorStrap.rotation.x = Math.PI / 2;
// Anker-Ring: kalt cyan mit rotem Kern
const anchor = neon(new THREE.TorusGeometry(1.1, 0.05, 8, 48), 0x27e0ff);
anchor.rotation.x = Math.PI / 2; anchor.position.y = 0.05; anchor.name = 'anker-glow';
boy.add(anchor);
const anchorInner = neon(new THREE.TorusGeometry(0.8, 0.03, 6, 6), 0xff2a3c);
anchorInner.rotation.x = Math.PI / 2; anchorInner.position.y = 0.05;
boy.add(anchorInner);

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
        shade(o, col, { bands: 3, thicknessPx: 2.2 });
      }
    });
    boyRig.visible = false;
    boy.add(vrm.scene);
    vrmLoaded = true;
  } catch (e) {
    console.warn('[resistance] VRM-Hook fehlgeschlagen, Platzhalter bleibt:', e?.message || e);
  }
}

// =====================================================================
// LEVEL-WECHSEL · harter Cut mit Glyphen-Bruecke
// =====================================================================
let level = startLevel;
let camYaw = Math.PI * 0.8;
const LEVELS = {
  deck: { bg: 0x070a12, fog: [0x0a0f1a, 40, 120], bound: 21.5, label: 'Level 1 · Don-Karnage-Luftschiff · Deck', spawn: [-2, 0, 2] },
  lung: { bg: 0x120a14, fog: [0x160c18, 26, 62], bound: 23, label: 'Level 2 · Nano-Ebene · Lunge', spawn: [0, 0, 3] },
};
function applyLevel(next) {
  level = next;
  deck.visible = level === 'deck';
  lung.visible = level === 'lung';
  const L = LEVELS[level];
  scene.background = new THREE.Color(L.bg);
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]);
  levelNameEl.textContent = L.label;
  boy.position.set(L.spawn[0], 0, L.spawn[2]);
  boy.rotation.y = level === 'deck' ? Math.PI * 0.85 : Math.PI;
  camYaw = level === 'deck' ? Math.PI * 0.8 : Math.PI * 0.12;
}
applyLevel(startLevel);

const bridgeEl = document.getElementById('bridge');
const flashEl = document.getElementById('flash');
const glyphEl = document.getElementById('glyph');
let cutting = false;
function hardCut() {
  if (cutting) return;
  cutting = true;
  const next = level === 'deck' ? 'lung' : 'deck';
  glyphEl.textContent = next === 'lung' ? '\u16b1 \u16df \u16d7' : '\u16c9 \u16da \u16be';
  glyphEl.style.color = next === 'lung' ? '#ff2a3c' : '#27e0ff';
  // Bruecke: Glyphen-Runen aufblenden, dann harter Schnitt (Weissblitz), dann neues Level.
  bridgeEl.style.transition = 'opacity 120ms linear';
  bridgeEl.style.opacity = '1';
  setTimeout(() => {
    flashEl.style.transition = 'none'; flashEl.style.opacity = '1';
    applyLevel(next);
    setTimeout(() => { flashEl.style.transition = 'opacity 180ms linear'; flashEl.style.opacity = '0'; bridgeEl.style.opacity = '0'; cutting = false; }, 90);
  }, 420);
}
document.getElementById('cut').addEventListener('click', hardCut);

const tableEl = document.getElementById('table');
function toggleTable() { tableEl.style.display = tableEl.style.display === 'block' ? 'none' : 'block'; }
document.getElementById('tbl').addEventListener('click', toggleTable);

// =====================================================================
// INPUT · WASD / Pfeile / Touch-Joystick
// =====================================================================
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if ((k === 'e' || k === 'tab') && !e.repeat) { e.preventDefault(); hardCut(); }
  if (k === 'r' && !e.repeat) toggleTable();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

const joy = { x: 0, y: 0, id: null };
const joyEl = document.getElementById('joy');
const knobEl = document.getElementById('knob');
function joyUpdate(t) {
  const r = joyEl.getBoundingClientRect();
  let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
  const len = Math.hypot(dx, dy), max = 40;
  if (len > max) { dx *= max / len; dy *= max / len; }
  joy.x = dx / max; joy.y = dy / max;
  knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
}
joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyUpdate(e); });
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyUpdate(e); });
const joyEnd = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; knobEl.style.transform = ''; } };
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);

// Maus-/Touch-Orbit (auf dem Canvas, nicht auf dem Joystick)
let camPitch = 0.32, camDist = 9;
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  camYaw -= (e.clientX - drag.x) * 0.006;
  camPitch = THREE.MathUtils.clamp(camPitch + (e.clientY - drag.y) * 0.004, 0.05, 1.2);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => { camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.01, 4, 20); e.preventDefault(); }, { passive: false });

// =====================================================================
// RESIZE + LOOP
// =====================================================================
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  updateOutlineResolution(scene, innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let frames = 0, fps = 0, fpsT = performance.now(), ready = false;
let walkPhase = 0, speed = 0;
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();

function meshCount() {
  let n = 0;
  scene.traverse((o) => { if ((o.isMesh || o.isSprite) && !o.userData.isInkOutline && o.visible) n++; });
  return n;
}

function updateBoy(dt) {
  let ix = 0, iz = 0;
  if (keys.has('w') || keys.has('arrowup')) iz -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iz += 1;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
  if (keys.has('d') || keys.has('arrowright')) ix += 1;
  ix += joy.x; iz += joy.y;
  const len = Math.hypot(ix, iz);
  const target = Math.min(len, 1);
  if (len > 0.01 && !cutting) {
    ix /= len; iz /= len;
    // kamerarelativ
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const dx = fx * -iz + rx * ix, dz = fz * -iz + rz * ix;
    const v = 6.5 * target;
    boy.position.x += dx * v * dt;
    boy.position.z += dz * v * dt;
    const want = Math.atan2(dx, dz);
    let diff = want - boy.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    boy.rotation.y += diff * Math.min(1, dt * 12);
    walkPhase += dt * 11 * target;
  }
  speed += (target - speed) * Math.min(1, dt * 10);
  const b = LEVELS[level].bound;
  if (level === 'deck') {
    boy.position.x = THREE.MathUtils.clamp(boy.position.x, -b, b);
    boy.position.z = THREE.MathUtils.clamp(boy.position.z, -13.6, 13.6);
  } else {
    const r = Math.hypot(boy.position.x, boy.position.z);
    if (r > b) { boy.position.x *= b / r; boy.position.z *= b / r; }
  }
  const swing = Math.sin(walkPhase) * 0.6 * speed;
  legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
  boyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.08 * speed;
}

function updatePathogens(t, dt) {
  if (level !== 'lung') return;
  for (const p of pathogens) {
    const u = p.userData;
    const e = tableEntry(u.type) || { tempo: 1.5, aggression: 0.3, resistenz: 0.3 };
    const sp = e.tempo * (0.6 + e.resistenz);
    const toBoy = new THREE.Vector3().subVectors(boy.position, p.position); toBoy.y = 0;
    const dist = toBoy.length();
    if (u.type === 'virus' && dist < 9 && dist > 2.2) {
      u.state = 'zieht-zum-jungen';
      toBoy.normalize();
      p.position.addScaledVector(toBoy, sp * e.aggression * dt);
    } else if (u.type === 'bacterium' && dist < 3.2) {
      u.state = 'weicht-aus';
      toBoy.normalize();
      p.position.addScaledVector(toBoy, -sp * 0.6 * dt);
    } else {
      u.state = 'patrouille';
      const a = t * sp * 0.25 + u.phase;
      const tx = u.home.x + Math.cos(a) * u.radius;
      const tz = u.home.z + Math.sin(a * (u.type === 'virus' ? 2 : 1)) * u.radius;
      p.position.x += (tx - p.position.x) * Math.min(1, dt * 1.5);
      p.position.z += (tz - p.position.z) * Math.min(1, dt * 1.5);
    }
    p.position.y = 3.0 + Math.sin(t * 2 + u.phase) * 0.35;
  }
}

function updateCamera(dt) {
  const focus = new THREE.Vector3(boy.position.x, boy.position.y + 2.3, boy.position.z);
  const off = new THREE.Vector3(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch)).multiplyScalar(camDist);
  camPos.copy(focus).add(off);
  camera.position.lerp(camPos, Math.min(1, dt * 8));
  camTarget.lerp(focus, Math.min(1, dt * 10));
  camera.lookAt(camTarget);
}
camera.position.set(boy.position.x + 3, 5, boy.position.z + 9);
camTarget.set(boy.position.x, 2.3, boy.position.z);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  updateBoy(dt);
  updatePathogens(t, dt);
  updateCamera(dt);
  if (level === 'deck') for (const f of deckAnim) f(t);
  if (level === 'lung') {
    for (const d of pulsing) {
      const k = 1 + Math.sin(t * 1.6 + d.userData.phase) * 0.06;
      d.scale.set(k, 1 + (k - 1) * 1.6, k);
    }
    veins.forEach((v, i) => { const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.4 + i)); v.material.opacity = k; v.material.transparent = true; });
  }
  anchor.rotation.z = t * 0.6;
  anchorInner.rotation.z = -t * 1.1;
  visorGlow.material.color.setHSL(0.52, 1, 0.5 + Math.sin(t * 5) * 0.1);

  camera.updateMatrixWorld();
  syncLightsToCamera(cellMaterials, camera, KEY_DIR, RIM_DIR);
  renderer.render(scene, camera);

  frames++;
  const now = performance.now();
  if (now - fpsT > 500) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; }
  const info = renderer.info;
  statsEl.textContent = `FPS ${fps}\nDrawcalls ${info.render.calls}\nDreiecke ${info.render.triangles}\nObjekte ${meshCount()}\nLevel ${level}`;

  if (!ready && renderer.info.render.frame > 3 && resistanceTable) {
    ready = true;
    window.__RESISTANCE_READY__ = true;
  }
  window.__RESISTANCE_STATS__ = {
    fps, drawCalls: info.render.calls, triangles: info.render.triangles,
    objects: meshCount(), outlines: outlines.length, cellMaterials: cellMaterials.length,
    shaderVersion: CELL_SHADE_VERSION, level, cutting, vrmLoaded,
    boy: { x: +boy.position.x.toFixed(2), z: +boy.position.z.toFixed(2) },
    pathogens: pathogens.map((p) => ({ type: p.userData.type, state: p.userData.state })),
    tableLoaded: !!resistanceTable, errors: errors.slice(),
  };
}
window.__RESISTANCE__ = { hardCut, toggleTable, getLevel: () => level, scene, deck, lung, anchorBeacon };

await Promise.all([tryLoadVrm(), loadTable()]);
animate();
