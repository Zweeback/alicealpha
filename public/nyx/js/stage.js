// Bühne: Renderer, Violett-Neon-Tunnel mit pulsierenden Ringen, Nebel, Rim-Lichter, Bloom und Stimmungs-Übergänge je nach Sprecher.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, damp } from './util.js';

// Stimmungen: Farbe der Ringe, Rim-Lichter, Nebel, Spot. Referenz nur für Licht/Farbe: Violett/Magenta mit kalten Highlights.
const MOODS = {
  idle: { ring: 0x9b5cff, rimL: 0xa040ff, rimR: 0x7a3cff, fog: 0x06020d, spotA: 0x7a3cff, spotB: 0x7a3cff, bloom: 0.6 },
  A:    { ring: 0xff4fe0, rimL: 0xff4fe0, rimR: 0x8f5cff, fog: 0x14031c, spotA: 0xff6df0, spotB: 0x5a2cc0, bloom: 0.85 },
  B:    { ring: 0x5a6bff, rimL: 0x6a3cff, rimR: 0xff2a6a, fog: 0x050414, spotA: 0x3a2c90, spotB: 0x8a7cff, bloom: 0.8 },
  user: { ring: 0xc9a0ff, rimL: 0xc39bff, rimR: 0xc39bff, fog: 0x0a0618, spotA: 0x9b6cff, spotB: 0x9b6cff, bloom: 0.7 },
};

export function createStage(canvas, { pixelRatio = 1.5, bloom = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;           // für die Materialisierungs-Intro
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x06020d);
  scene.fog = new THREE.Fog(0x06020d, 6, 22);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80);
  scene.add(camera);
  const world = new THREE.Group(); scene.add(world);   // Bühne, in VR verschiebbar

  // Licht
  world.add(new THREE.HemisphereLight(0xe4defa, 0x1c0c2a, 1.2));
  const key = new THREE.DirectionalLight(0xfaf6ff, 2.0); key.position.set(0.8, 2.6, 3); world.add(key);
  const rimL = new THREE.DirectionalLight(0xa040ff, 1.4); rimL.position.set(-3, 2.2, -2.5); world.add(rimL);
  const rimR = new THREE.DirectionalLight(0x7a3cff, 1.2); rimR.position.set(3, 1.8, -2.5); world.add(rimR);
  const mkSpot = x => { const s = new THREE.SpotLight(0x7a3cff, 8, 9, 0.45, 0.6, 1.5); s.position.set(x, 3.6, 1.2); s.target.position.set(x, 0.9, 0); world.add(s, s.target); return s; };
  const spotA = mkSpot(-0.5), spotB = mkSpot(0.5);

  // Boden und Glühkreis
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x07030f, roughness: 0.35, metalness: 0.4 }));
  floor.rotation.x = -Math.PI / 2; world.add(floor);
  const grid = new THREE.GridHelper(60, 120, 0xb04dff, 0x6a22c8); grid.position.y = 0.002; grid.material.transparent = true; grid.material.opacity = 0.7; world.add(grid);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(1.7, 64), new THREE.MeshBasicMaterial({ color: 0x5a1aa8, transparent: true, opacity: 0.38 }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.004; world.add(halo);

  // Tunnel: Ringe laufen auf die Figuren zu und pulsieren, dazu Längslinien
  const RINGS = 16, SPACING = 1.7, Z0 = -2.6, R = 3.4, CY = 1.5;
  const ringGeo = new THREE.TorusGeometry(R, 0.028, 6, 72);
  const rings = [];
  for (let i = 0; i < RINGS; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x9b5cff, fog: true }));
    m.position.set(0, CY, Z0 - i * SPACING); world.add(m); rings.push(m);
  }
  const pts = []; const N = 28;
  for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2; const x = Math.cos(a) * R, y = CY + Math.sin(a) * R; pts.push(x, y, Z0 + 1, x, y, Z0 - RINGS * SPACING); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x6a22c8, transparent: true, opacity: 0.55 })); world.add(lines);
  // Funken im Tunnel
  const sparkN = 140, sp = new Float32Array(sparkN * 3);
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(11);
  for (let i = 0; i < sparkN; i++) { const a = rnd() * 6.283, r = 0.8 + rnd() * 2.4; sp[i * 3] = Math.cos(a) * r; sp[i * 3 + 1] = CY + Math.sin(a) * r * 0.8; sp[i * 3 + 2] = -1 - rnd() * 24; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffe9a8, size: 0.035, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); world.add(sparks);

  // Post-Processing
  const composer = new EffectComposer(renderer); composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.4, 0.9);
  if (bloom) composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // Stimmung
  const cur = { ring: new THREE.Color(MOODS.idle.ring), rimL: new THREE.Color(MOODS.idle.rimL), rimR: new THREE.Color(MOODS.idle.rimR), fog: new THREE.Color(MOODS.idle.fog), spotA: new THREE.Color(MOODS.idle.spotA), spotB: new THREE.Color(MOODS.idle.spotB), bloom: 0.6 };
  const st = { mood: 'idle', level: 0, spotLevel: { A: 0, B: 0 }, speaker: null, speed: 0.6, flash: 0 };
  const tmp = new THREE.Color();
  /** speaker: 'A' | 'B' | 'user' | null; level 0..1 = Lautstärke/Energie des Sprechers */
  function setSpeaker(id) { st.speaker = id; st.mood = id && MOODS[id] ? id : 'idle'; }
  function pulse(amount = 1) { st.flash = Math.min(1.5, st.flash + amount); }

  function update(dt, T, level = 0) {
    const M = MOODS[st.mood]; const k = 3 * dt;
    st.level = damp(st.level, level, 8, dt); st.flash = damp(st.flash, 0, 3, dt);
    for (const key2 of ['ring', 'rimL', 'rimR', 'fog', 'spotA', 'spotB']) cur[key2].lerp(tmp.set(M[key2]), clamp(k, 0, 1));
    cur.bloom += (M.bloom - cur.bloom) * clamp(k, 0, 1);
    bloomPass.strength = cur.bloom + st.level * 0.15 + st.flash * 0.2;
    rimL.color.copy(cur.rimL); rimR.color.copy(cur.rimR); rimL.intensity = 1.3 + st.level * 0.8 + st.flash * 0.6; rimR.intensity = 1.1 + st.level * 0.7;
    scene.fog.color.copy(cur.fog); scene.background.copy(cur.fog);
    spotA.color.copy(cur.spotA); spotB.color.copy(cur.spotB);
    const tA = st.speaker === 'A' ? 1 : 0.35, tB = st.speaker === 'B' ? 1 : 0.35;
    st.spotLevel.A = damp(st.spotLevel.A, tA, 5, dt); st.spotLevel.B = damp(st.spotLevel.B, tB, 5, dt);
    spotA.intensity = 2.5 + 2.5 * st.spotLevel.A * (0.6 + 0.4 * st.level); spotB.intensity = 2.5 + 2.5 * st.spotLevel.B * (0.6 + 0.4 * st.level);
    // Ringe: laufen nach vorne, pulsieren als Welle, schneller und heller wenn jemand spricht
    st.speed = damp(st.speed, 0.6 + st.level * 2.2, 3, dt);
    const span = RINGS * SPACING;
    for (let i = 0; i < RINGS; i++) {
      const r = rings[i]; r.position.z += st.speed * dt; if (r.position.z > Z0 + 0.6) r.position.z -= span;
      const wave = 0.5 + 0.5 * Math.sin(r.position.z * 0.9 - T * (2.2 + st.level * 4));
      const bright = 0.35 + wave * (0.9 + st.level * 1.6) + st.flash * 0.6;
      r.material.color.copy(cur.ring).multiplyScalar(bright);
      const sc = 1 + 0.025 * wave * (1 + st.level * 2); r.scale.set(sc, sc, 1);
    }
    lines.material.color.copy(cur.ring).multiplyScalar(0.55 + st.level * 0.4);
    const pos = sg.attributes.position;
    for (let i = 0; i < sparkN; i++) { let z = pos.getZ(i) + st.speed * 1.4 * dt; if (z > -0.5) z -= 24; pos.setZ(i, z); }
    pos.needsUpdate = true;
    halo.material.color.copy(cur.ring).multiplyScalar(0.35); halo.material.opacity = 0.3 + st.level * 0.25;
  }
  function resize(w, h) { renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const render = () => composer.render();
  return { renderer, scene, camera, world, composer, update, resize, render, setSpeaker, pulse, MOODS };
}
