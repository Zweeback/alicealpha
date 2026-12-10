// Avatare: VRM laden, Idle (Atmung, Hüftschwung, Blinzeln), Gesten beim Sprechen, Lippen (aa/oh), Kopf- und Blickrichtung, Ausdrücke.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { clamp, lerp, damp } from './util.js';

export const NAMES = { A: 'Nyx-A', B: 'Nyx-B', C: 'Nyx-C' };
export const FILES = { A: 'Nyx-A.vrm', B: 'Nyx-B.vrm', C: 'Nyx-C.vrm' };
// Ausdrücke per Blendshape. Index 0 = neutral. Smirk = halbes Lächeln + halb geschlossenes linkes Auge.
export const EXPR = [
  { name: 'neutral', w: {} },
  { name: 'happy', w: { happy: 1 } },
  { name: 'relaxed', w: { relaxed: 1 } },
  { name: 'surprised', w: { surprised: 1 } },
  { name: 'smirk', w: { happy: 0.45, relaxed: 0.25, blinkLeft: 0.55, ee: 0.14 } },
];
const EXPR_KEYS = ['happy', 'relaxed', 'surprised', 'sad', 'angry', 'blinkLeft', 'blinkRight', 'ee', 'ih', 'ou'];

const loader = new GLTFLoader(); loader.register(p => new VRMLoaderPlugin(p));

export async function loadAvatar(id, url, onProgress) {
  const gltf = await loader.loadAsync(url, onProgress);
  const vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons && VRMUtils.combineSkeletons(gltf.scene);
  vrm.scene.traverse(o => { o.frustumCulled = false; });
  return new Avatar(id, vrm);
}

const _hw = new THREE.Vector3(), _hl = new THREE.Vector3(), _tl = new THREE.Vector3();

export class Avatar {
  constructor(id, vrm) {
    this.id = id; this.vrm = vrm; this.scene = vrm.scene; this.scene.visible = false;
    this.x = 0; this.ry = 0; this.goalX = 0; this.goalRy = 0; this.placed = false;
    this.t0 = Math.random() * 10; this.nextBlink = 1 + Math.random() * 3; this.blinkT = -1;
    this.expr = 0; this.cur = {}; this.tgt = {}; this.hold = 0;
    this.yaw = 0; this.pitch = 0; this.tilt = 0; this.tiltV = 0; this.nod = 0; this.nodV = 0; this.tiltDir = id === 'B' ? -1 : 1;
    this.speaking = false; this.speakT = 0; this.mouth = { aa: 0, oh: 0 }; this.pulseAmp = 0; this.energy = 0;
    this.gest = { t: 99, dur: 1, type: 0, arm: 1 }; this.nextGest = 0.5; this.gAmt = 0;
    this.lookObj = new THREE.Object3D(); this.lookObj.position.set(0, 1.4, 4);   // eigener Blickpunkt (Weltkoordinaten)
    if (vrm.lookAt) vrm.lookAt.target = this.lookObj;
    for (const k of EXPR_KEYS) this.cur[k] = 0;
  }
  head(out) { const h = this.vrm.humanoid.getNormalizedBoneNode('head'); return h ? h.getWorldPosition(out) : out.set(this.x, 1.4, 0); }
  setExpression(idx) {
    this.expr = idx % EXPR.length; this.tgt = EXPR[this.expr].w; this.hold = this.expr ? 7 : 0;
    this.tiltV += 2.6 * this.tiltDir; this.nodV += 1.2; this.tiltDir = -this.tiltDir;
  }
  /** Sprechzeit starten/stoppen. Beim Start Geste und kleiner Nicker. */
  setSpeaking(on) { this.speaking = on; if (on) { this.speakT = 0; this.nodV += 0.8; this.nextGest = 0.2; } }
  wordPulse() { this.pulseAmp = 1; }
  /** lookWorld: Punkt (im Koordinatensystem der Bühne `world`), auf den geschaut wird. */
  update(dt, T, lookWorld) {
    const vrm = this.vrm, g = n => vrm.humanoid.getNormalizedBoneNode(n), em = vrm.expressionManager;
    this.x = damp(this.x, this.goalX, 6, dt); this.ry = damp(this.ry, this.goalRy, 6, dt);
    const sway = Math.sin(T * 0.7 + this.t0), br = Math.sin(T * 1.6 + this.t0);
    this.scene.position.x = this.x + sway * 0.006;
    this.scene.rotation.y = this.ry + Math.sin(T * 0.45 + this.t0) * 0.03;
    this.lookObj.position.lerp(lookWorld, Math.min(1, dt * 6));

    // Sprechenergie und Gesten
    this.energy = damp(this.energy, this.speaking ? 1 : 0, 6, dt);
    if (this.speaking) {
      this.speakT += dt; this.nextGest -= dt;
      if (this.nextGest <= 0) { this.gest = { t: 0, dur: 0.9 + Math.random() * 0.8, type: Math.floor(Math.random() * 3), arm: Math.random() < 0.5 ? 1 : -1 }; this.nextGest = 1.2 + Math.random() * 1.6; if (Math.random() < 0.5) { this.nodV += 0.7; } }
    }
    this.gest.t += dt;
    const gp = this.gest.t < this.gest.dur ? Math.sin((this.gest.t / this.gest.dur) * Math.PI) : 0;   // 0..1..0
    this.gAmt = gp * (0.3 + 0.7 * this.energy);

    // Körper: Atmung, Hüfte, Arme (mit Gesten)
    const hips = g('hips'); hips && (hips.rotation.z = sway * 0.018 + this.gAmt * 0.02 * this.gest.arm);
    hips && (hips.rotation.y = Math.sin(T * 0.3 + this.t0) * 0.03);
    g('spine') && (g('spine').rotation.x = br * 0.012);
    g('chest') && (g('chest').rotation.x = br * 0.014 + this.energy * 0.02);
    g('upperChest') && (g('upperChest').rotation.x = br * 0.01);
    const gA = this.gAmt, side = this.gest.arm, ty = this.gest.type;
    const L = g('leftUpperArm'), Rr = g('rightUpperArm'), LL = g('leftLowerArm'), RL = g('rightLowerArm');
    const liftL = (side < 0 || ty === 2) ? gA : 0, liftR = (side > 0 || ty === 2) ? gA : 0;
    L && (L.rotation.z = -1.22 + br * 0.02 + liftL * 0.55); L && (L.rotation.x = -liftL * 0.35);
    Rr && (Rr.rotation.z = 1.22 - br * 0.02 - liftR * 0.55); Rr && (Rr.rotation.x = -liftR * 0.35);
    LL && (LL.rotation.z = -0.15); LL && (LL.rotation.y = liftL * 1.0 * (ty === 1 ? 0.5 : 1));
    RL && (RL.rotation.z = 0.15); RL && (RL.rotation.y = -liftR * 1.0 * (ty === 1 ? 0.5 : 1));

    // Kopf zum Blickpunkt, dazu Federn für Neigung und Nicken
    const head = g('head'), neck = g('neck');
    if (head) {
      head.getWorldPosition(_hw); _hl.copy(_hw); this.scene.worldToLocal(_hl);
      this.lookObj.getWorldPosition(_tl); this.scene.worldToLocal(_tl);
      const dx = _tl.x - _hl.x, dy = _tl.y - _hl.y, dz = Math.max(_tl.z - _hl.z, 0.3);
      const yawG = clamp(Math.atan2(dx, dz), -0.9, 0.9), pitchG = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.5);
      this.yaw = damp(this.yaw, yawG, 5, dt); this.pitch = damp(this.pitch, pitchG, 5, dt);
      this.tiltV += (-60 * this.tilt - 7 * this.tiltV) * dt; this.tilt += this.tiltV * dt * 0.12;
      this.nodV += (-70 * this.nod - 8 * this.nodV) * dt; this.nod += this.nodV * dt * 0.1;
      const talkNod = this.speaking ? Math.sin(T * 5.2 + this.t0) * 0.025 * this.energy : 0;
      head.rotation.y = this.yaw * 0.5; head.rotation.x = -this.pitch * 0.5 + this.nod + talkNod; head.rotation.z = this.tilt + (this.speaking ? Math.sin(T * 1.9) * 0.03 * this.energy : 0);
      if (neck) { neck.rotation.y = this.yaw * 0.25; neck.rotation.x = -this.pitch * 0.2; neck.rotation.z = this.tilt * 0.4; }
    }

    // Ausdruck weich, nach 7 s zurück zu neutral
    if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) { this.expr = 0; this.tgt = {}; } }
    for (const k of EXPR_KEYS) { this.cur[k] = lerp(this.cur[k], this.tgt[k] || 0, Math.min(1, dt * 9)); em.setValue(k, this.cur[k]); }

    // Lippen: aa (offen) und oh (rund) aus der Sprechzeit, Wortgrenzen geben einen Extra-Impuls
    this.pulseAmp = damp(this.pulseAmp, 0, 9, dt);
    let aaT = 0, ohT = 0;
    if (this.speaking) {
      const env = 0.35 + 0.65 * Math.abs(Math.sin(this.speakT * 11 + this.t0)) * (0.6 + 0.4 * Math.sin(this.speakT * 3.1));
      const amp = clamp(env + this.pulseAmp * 0.3, 0, 1), m1 = 0.5 + 0.5 * Math.sin(this.speakT * 4.3 + this.t0);
      aaT = amp * 0.85 * (0.35 + 0.65 * m1); ohT = amp * 0.6 * (1 - m1);
    }
    this.mouth.aa = damp(this.mouth.aa, aaT, 24, dt); this.mouth.oh = damp(this.mouth.oh, ohT, 24, dt);
    em.setValue('aa', this.mouth.aa); em.setValue('oh', this.mouth.oh);

    // Blinzeln, gelegentlich doppelt
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.nextBlink = Math.random() < 0.2 ? 0.25 : 2.2 + Math.random() * 3.5; }
    let bl = 0;
    if (this.blinkT >= 0) { this.blinkT += dt; const p = this.blinkT / 0.17; bl = p < 1 ? Math.sin(p * Math.PI) : 0; if (p >= 1) this.blinkT = -1; }
    em.setValue('blink', bl);
    vrm.update(dt);   // Federknochen (Haare), Blick, Ausdrücke
  }
}
