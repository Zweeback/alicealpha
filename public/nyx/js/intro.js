// "Alien Self-Assembly": Die Figur wird von unten nach oben materialisiert. Ein Scan-Ring wandert hoch, darüber glimmt ein
// Wireframe-Geist (geklontes Skelett), und Partikel strömen aus einem Portal im Tunnel auf den Ring zu, als würden sie aus einem anderen Universum gezogen.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { clamp } from './util.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const ease = t => t * t * (3 - 2 * t);

function setClip(avatar, planes) {
  avatar.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.clippingPlanes = planes; m.clipShadows = false; m.needsUpdate = true; }); });
}

/** Spielt die Intro für eine Liste Avatare. Gibt ein Promise zurück, das nach dem Ende auflöst. opts.duration in Sekunden. */
export function playIntro(stage, avatars, { duration = 4.6, portalZ = -5.5 } = {}) {
  const { world } = stage; const T0 = performance.now() / 1000;
  const group = new THREE.Group(); world.add(group);
  const H = 2.45;                                         // Höhe, ab der alles sichtbar ist (Hörner inklusive)
  const items = avatars.map((a, i) => {
    const planeReal = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const planeLo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), planeHi = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    setClip(a, [planeReal]); a.scene.visible = true;
    // Wireframe-Geist
    const ghost = cloneSkinned(a.scene);
    const wire = new THREE.MeshBasicMaterial({ color: 0xc9a0ff, wireframe: true, transparent: true, opacity: 0.9, clippingPlanes: [planeLo, planeHi], fog: false });
    ghost.traverse(o => { if (o.isMesh || o.isSkinnedMesh) { o.material = wire; o.frustumCulled = false; } });
    const pairs = []; const A = [], B = []; a.scene.traverse(o => A.push(o)); ghost.traverse(o => B.push(o));
    for (let k = 0; k < Math.min(A.length, B.length); k++) pairs.push([A[k], B[k]]);
    group.add(ghost);
    // Scan-Ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    ring.rotation.x = Math.PI / 2; group.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: 0xb565ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    disc.rotation.x = Math.PI / 2; group.add(disc);
    return { a, planeReal, planeLo, planeHi, ghost, wire, pairs, ring, disc, delay: 0.7 + i * 0.55 };
  });
  // Portal: ein großer Ring weit hinten, der aufflammt
  const portal = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.04, 8, 96), new THREE.MeshBasicMaterial({ color: 0xe9c6ff, transparent: true, opacity: 0, fog: false }));
  portal.position.set(0, 1.5, portalZ); group.add(portal);
  // Partikel
  const PN = 420 * Math.max(1, avatars.length);
  const geo = new THREE.BufferGeometry(); const pos = new Float32Array(PN * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const col = new Float32Array(PN * 3); const c1 = new THREE.Color(0xc77dff), c2 = new THREE.Color(0xffe9a8), tc = new THREE.Color();
  for (let i = 0; i < PN; i++) { tc.copy(c1).lerp(c2, Math.random() < 0.3 ? Math.random() : 0); col[i * 3] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pm = new THREE.PointsMaterial({ size: 0.045, vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const points = new THREE.Points(geo, pm); points.frustumCulled = false; group.add(points);
  const P = Array.from({ length: PN }, (_, i) => ({ item: i % avatars.length, s: new THREE.Vector3(), ph: Math.random(), dur: rnd(0.9, 1.6), off: new THREE.Vector3(rnd(-0.3, 0.3), 0, rnd(-0.15, 0.15)), last: 1 }));
  const seed = p => { const ang = rnd(0, 6.283), r = rnd(0.3, 1.5); p.s.set(Math.cos(ang) * r, 1.5 + Math.sin(ang) * r, portalZ + rnd(-0.5, 0.5)); };
  P.forEach(seed);

  let t = 0, ended = false;
  return new Promise(resolve => {
    const finish = () => {
      if (ended) return; ended = true; stage.__introHook = null;
      items.forEach(it => { setClip(it.a, null); group.remove(it.ghost); it.wire.dispose(); it.ring.geometry.dispose(); it.disc.geometry.dispose(); });
      world.remove(group); geo.dispose(); pm.dispose(); portal.geometry.dispose(); resolve();
    };
    stage.__introHook = (_dt, real) => {
      const dt = real; t += dt;
      portal.material.opacity = clamp(Math.sin(clamp(t / 2.2, 0, 1) * Math.PI) * 1.2, 0, 1); portal.rotation.z += dt * 1.2; portal.scale.setScalar(1 + 0.08 * Math.sin(t * 9));
      if (t < 1.2) stage.pulse(dt * 2);
      for (const it of items) {
        const k = clamp((t - it.delay) / 2.5, 0, 1), h = ease(k) * H;
        it.planeReal.constant = h; it.planeLo.constant = -h; it.planeHi.constant = h + 0.5;
        const ax = it.a.scene.position.x;
        for (const [src, dst] of it.pairs) { dst.position.copy(src.position); dst.quaternion.copy(src.quaternion); dst.scale.copy(src.scale); }
        it.ghost.updateMatrixWorld(true);
        const live = k > 0 && k < 1;
        it.ring.visible = it.disc.visible = live; it.ring.position.set(ax, h, 0); it.disc.position.set(ax, h, 0);
        it.ring.scale.setScalar(1 + 0.15 * Math.sin(t * 14)); it.ghost.visible = k > 0;
        it.wire.opacity = 0.9 * (1 - ease(clamp((t - it.delay - 1.8) / 0.8, 0, 1)));
      }
      // Partikel: vom Portal zum Scan-Ring der zugehörigen Figur
      const fadeOut = 1 - clamp((t - (duration - 0.9)) / 0.9, 0, 1); pm.opacity = fadeOut;
      for (let i = 0; i < PN; i++) {
        const p = P[i], it = items[p.item]; const ph = (t * 0.7 / p.dur + p.ph) % 1;
        if (ph < p.last) seed(p); p.last = ph;
        const k = clamp((t - it.delay) / 2.5, 0, 1), h = ease(k) * H;
        const e = ease(ph); const ax = it.a.scene.position.x;
        const tx = ax + p.off.x, ty = Math.max(0.05, h * (0.6 + 0.4 * p.off.z * 3)) , tz = p.off.z;
        pos[i * 3] = p.s.x + (tx - p.s.x) * e + Math.sin(ph * 9 + i) * 0.12 * (1 - e);
        pos[i * 3 + 1] = p.s.y + (ty - p.s.y) * e + Math.cos(ph * 7 + i) * 0.12 * (1 - e);
        pos[i * 3 + 2] = p.s.z + (tz - p.s.z) * e;
      }
      geo.attributes.position.needsUpdate = true;
      if (t > duration) finish();
    };
  });
}
