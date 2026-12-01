// Three.js engine: one WebGL canvas, two VRM twins, rendered as two call tiles (scissor viewports).
// The VRM file is loaded unchanged from /alice/alice.vrm; all look changes happen at runtime in shaders.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { LipSync, mixMouth, SHAPES } from './lipsync.js';

const Q = new URLSearchParams(location.search);
// small deterministic PRNG for visuals (particles, blink timing); not used for anything security related
let _seed = 0x5eed1e;
function rnd() { _seed = (_seed + 0x6D2B79F5) | 0; let t = _seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const VRM_URL = '/alice/alice.vrm';
const VRM_BYTES = 6430112;

// ---------- glow sprite texture ----------
function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(190,110,255,0.35)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner); r.addColorStop(0.25, mid); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- shader snippets for runtime tinting (hair, eyes, outfit) ----------
const HSV = `
vec3 tw_rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
  vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-6;
  return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)), d/(q.x+e), q.x); }
vec3 tw_hsv2rgb(vec3 c){ vec4 K=vec4(1.,2./3.,1./3.,3.); vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www); return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y); }
`;

// twin look presets: hairMode 0 = platinum blonde, 1 = wet black
const LOOKS = {
  alice: { hair: 0, irisHue: 0.775, irisSat: 1.25, irisVal: 1.05, outfitDark: 0.0 },
  lisa: { hair: 1, irisHue: 0.60, irisSat: 0.22, irisVal: 0.95, outfitDark: 1.0 },
};

function tuneTwin(twin, neckY) {
  const look = LOOKS[twin.id];
  const debugMask = Q.get('mask') === '1';
  twin.vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m.userData.__tw) continue; m.userData.__tw = true;
      const n = m.name || '';
      if (n.startsWith('Mouth_Teeth')) {
        m.color.multiply(new THREE.Color(0.70, 0.66, 0.62)); m.roughness = 0.7;
        m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed.z -= 0.0040;'); };
        m.customProgramCacheKey = () => 'tw-teeth'; m.needsUpdate = true; continue;
      }
      if (n.startsWith('Mouth_Cavity') || n.startsWith('Mouth_Tongue')) { m.color.multiplyScalar(0.8); continue; }
      const isBody = n.startsWith('Alice_Body'), isFace = n.startsWith('Alice_Face'), isEye = n.startsWith('Alice_Eye');
      if (!isBody && !isFace && !isEye) continue;
      if (isFace) m.roughness = Math.max(m.roughness ?? 0.6, 0.62);
      if (twin.id === 'lisa' && isBody) m.roughness = 0.45;   // a little wet sheen
      m.customProgramCacheKey = () => `tw-${twin.id}-${n}-${debugMask}`;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, {
          uFadeLo: { value: neckY - (isBody ? 0.16 : 0.13) }, uFadeHi: { value: neckY - (isBody ? 0.05 : 0.06) },
          uShoulder: { value: twin.id === 'lisa' ? 0.12 : 0.2 }, uWarm: { value: isBody ? 0.0 : 1.0 }, uSide: { value: isBody ? 0.8 : 0.0 },
          uHX: { value: twin.headX }, uEyeY: { value: neckY + 0.075 }, uNeckY: { value: neckY },
          uHairMode: { value: look.hair }, uHairOn: { value: isEye ? 0.0 : 1.0 },
          uIris: { value: new THREE.Vector3(look.irisHue, look.irisSat, look.irisVal) },
          uOutfitDark: { value: isBody ? look.outfitDark : 0.0 },
          uRim: twin.uRim,
        });
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
varying vec3 vWP;
uniform float uFadeLo, uFadeHi, uShoulder, uWarm, uSide, uHX, uEyeY, uNeckY, uHairMode, uHairOn, uOutfitDark, uRim;
uniform vec3 uIris;
${HSV}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 s = pow(max(diffuseColor.rgb, 0.0), vec3(1.0/2.2));
  vec3 h = tw_rgb2hsv(s);
  float faceOvalEarly = 1.0 - smoothstep(0.05, 0.075, length((vWP.xy - vec2(uHX, uEyeY - 0.045)) * vec2(1.3, 0.72)));
  // red/orange hair: saturated warm hue (skin is much less saturated, lips are redder)
  float hueOK = max(smoothstep(-0.002, 0.012, h.x), smoothstep(0.975, 0.995, h.x)) * (1.0 - smoothstep(0.115, 0.15, h.x) * step(h.x, 0.5));
  float satOK = max(smoothstep(0.36, 0.50, h.y), smoothstep(0.22, 0.32, h.y) * (1.0 - smoothstep(0.45, 0.62, h.z)));
  float hairM = max(hueOK * satOK, (1.0 - smoothstep(0.10, 0.24, h.z)) * (1.0 - faceOvalEarly * (1.0 - smoothstep(uEyeY + 0.01, uEyeY + 0.04, vWP.y))) * smoothstep(uNeckY - 0.01, uNeckY + 0.02, vWP.y)) * uHairOn;
  // hair sits above the eyes or outside the face oval; keeps lips/blush untouched
  float faceOval = 1.0 - smoothstep(0.05, 0.075, length((vWP.xy - vec2(uHX, uEyeY - 0.045)) * vec2(1.3, 0.72)));
  hairM *= 1.0 - faceOval * (1.0 - smoothstep(uEyeY + 0.01, uEyeY + 0.04, vWP.y));
  // neck, choker and chest centre are never hair
  hairM *= 1.0 - (1.0 - smoothstep(0.040, 0.052, abs(vWP.x - uHX))) * (1.0 - smoothstep(uNeckY - 0.02, uNeckY + 0.0, vWP.y));
  vec3 blonde = vec3(0.96, 0.90, 0.78) * (0.40 + 0.70 * pow(h.z, 0.9));
  vec3 black  = vec3(0.040, 0.038, 0.052) * (0.45 + 1.4 * h.z) + vec3(0.004, 0.0, 0.016);
  vec3 hairC = mix(blonde, black, uHairMode);
  // blue iris -> twin colour
  float irisM = smoothstep(0.48, 0.52, h.x) * (1.0 - smoothstep(0.64, 0.68, h.x)) * smoothstep(0.14, 0.26, h.y);
  vec3 irisC = tw_hsv2rgb(vec3(uIris.x, clamp(h.y * uIris.y, 0.0, 1.0), clamp(h.z * uIris.z, 0.0, 1.0)));
  // dark outfit for the dark twin: everything below the neck that is not skin
  float skin = (1.0 - smoothstep(0.10, 0.13, h.x)) * smoothstep(0.10, 0.16, h.y) * (1.0 - smoothstep(0.55, 0.7, h.y));
  float body = (1.0 - smoothstep(uNeckY - 0.07, uNeckY - 0.03, vWP.y)) * (1.0 - hairM);
  vec3 outC = s * vec3(0.10, 0.09, 0.12);
  ${debugMask ? 's = mix(s, vec3(0.0,1.0,0.0), hairM); s = mix(s, vec3(1.0,0.0,1.0), irisM);' : `
  s = mix(s, hairC, hairM);
  s = mix(s, irisC, irisM);
  s = mix(s, outC, uOutfitDark * body * (1.0 - skin));`}
  diffuseColor.rgb = pow(s, vec3(2.2));
}`)
          .replace('#include <dithering_fragment>', `
  gl_FragColor.rgb *= mix(uShoulder, 1.0, smoothstep(uFadeLo, uFadeHi, vWP.y));
  float side = smoothstep(0.075, 0.15, abs(vWP.x - uHX)) * (1.0 - smoothstep(uEyeY - 0.13, uEyeY - 0.03, vWP.y));
  gl_FragColor.rgb *= 1.0 - uSide * side;
  float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(1.06, 0.97, 0.93) + vec3(0.018, 0.006, 0.004) * (1.0 - lum), uWarm * 0.5);
  #include <dithering_fragment>`);
      };
      m.needsUpdate = true;
    }
  });
}

// ---------- props built at runtime (not part of the VRM) ----------
function buildHeadphones(twin) {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0x151019, roughness: 0.35, metalness: 0.6 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x2a1838, roughness: 0.8 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xc27bff, toneMapped: false });
  twin.glowMats.push(glow);
  const { headX: x, headY: y, headZ: z } = twin;
  const cupY = y - 0.035 + (+Q.get('hpy') || 0), cupX = +(Q.get('hpx') || 0.12);
  for (const s of [-1, 1]) {
    const side = new THREE.Group(); side.position.set(x + s * cupX, cupY, z - 0.005); side.rotation.y = s * 0.45; g.add(side);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.032, 40), shell); cup.rotation.z = Math.PI / 2; side.add(cup);
    const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 12, 40), pad); cushion.rotation.y = Math.PI / 2; cushion.position.x = -s * 0.018; side.add(cushion);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 10, 48), glow); ring.rotation.y = Math.PI / 2; ring.position.x = s * 0.0165; side.add(ring);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.016, 24), glow); core.rotation.y = s * Math.PI / 2; core.position.x = s * 0.0168; side.add(core);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(220,160,255,0.9)', 'rgba(150,60,255,0.3)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.scale.set(0.12, 0.12, 1); sp.position.x = s * 0.025; side.add(sp);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(cupX, 0.011, 12, 64, Math.PI), shell);
  band.position.set(x, cupY + 0.012, z - 0.012); band.scale.set(1.0, 1.32, 1); g.add(band);
  return g;
}

function bladeShape(i, r0, r1) {
  const a = (i / 8) * Math.PI * 2, w = (Math.PI * 2) / 8 * 0.86, skew = 0.62;
  const P = (r, t) => new THREE.Vector2(Math.cos(t) * r, Math.sin(t) * r);
  const s = new THREE.Shape();
  const p = [P(r1, a), P(r1, a + w), P(r0, a + w + skew), P(r0, a + skew)];
  s.moveTo(p[0].x, p[0].y); for (let k = 1; k < 4; k++) s.lineTo(p[k].x, p[k].y); s.closePath();
  return s;
}
function buildPortal(twin) {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xb35cff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0x7a2fd6, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.66, 96), ringMat); g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.70, 0.705, 96), ringMat.clone()); ring2.material.opacity = 0.4; g.add(ring2);
  const blades = new THREE.Group();
  for (let i = 0; i < 8; i++) blades.add(new THREE.Mesh(new THREE.ShapeGeometry(bladeShape(i, 0.2, 0.58)), bladeMat));
  g.add(blades);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(200,140,255,0.55)', 'rgba(120,40,220,0.18)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.set(2.6, 2.6, 1); halo.position.z = -0.05; g.add(halo);
  g.position.set(twin.headX + (twin.id === 'alice' ? 0.12 : -0.12), twin.headY - 0.05, twin.headZ - 1.25);
  twin.portal = { g, blades, ringMat, bladeMat, halo };
  return g;
}

function buildBackdrop(scene) {
  const grp = new THREE.Group();
  // particles
  const N = 1400, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), seed = new Float32Array(N);
  const pal = [new THREE.Color(0xb46bff), new THREE.Color(0xe08bff), new THREE.Color(0x7d4dff), new THREE.Color(0xffc977)];
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - 0.5) * 6; pos[i * 3 + 1] = 0.6 + rnd() * 2.0; pos[i * 3 + 2] = -0.5 - rnd() * 4;
    const c = pal[rnd() < 0.12 ? 3 : (rnd() * 3) | 0]; col.set([c.r, c.g, c.b], i * 3); seed[i] = rnd() * 100;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.035, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  grp.add(pts);
  // gold / purple network mesh
  const M = 140, nodes = [];
  for (let i = 0; i < M; i++) nodes.push(new THREE.Vector3((rnd() - 0.5) * 5.5, 0.7 + rnd() * 1.9, -2.6 - rnd() * 1.6));
  const lp = [], lc = []; const gold = new THREE.Color(0xd9a54a), vio = new THREE.Color(0x9b4dff);
  for (let i = 0; i < M; i++) for (let j = i + 1; j < M; j++) {
    if (nodes[i].distanceTo(nodes[j]) < 0.55) { lp.push(...nodes[i].toArray(), ...nodes[j].toArray()); const c = rnd() < 0.35 ? gold : vio; lc.push(c.r, c.g, c.b, c.r, c.g, c.b); }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  const net = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  grp.add(net);
  const ng = new THREE.BufferGeometry().setFromPoints(nodes);
  grp.add(new THREE.Points(ng, new THREE.PointsMaterial({ size: 0.05, map: glowTexture('rgba(255,230,170,1)', 'rgba(220,160,70,0.3)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  // light streaks
  const streaks = [];
  const sm = new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 8; const g = c.getContext('2d'); const l = g.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(0.7, 'rgba(200,120,255,0.8)'); l.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = l; g.fillRect(0, 0, 256, 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.012), sm); s.userData = { sp: 0.5 + rnd() * 0.9, off: rnd() * 10, y: 0.8 + rnd() * 1.7, z: -1.2 - rnd() * 2.5 }; s.rotation.z = 0.35; grp.add(s); streaks.push(s); }
  scene.add(grp);
  return { pts, net, streaks, seed, base: pos.slice() };
}

export class TwinsEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.bg = new THREE.Color(0x07040c);
    this.scene.background = this.bg;
    this.scene.fog = new THREE.FogExp2(0x07040c, 0.16);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.3;
    this.scene.add(new THREE.HemisphereLight(0xf3e8ff, 0x140a22, 0.55));
    const key = new THREE.DirectionalLight(0xfff0e6, 2.2); key.position.set(1.2, 1.9, 2.2);
    const fill = new THREE.DirectionalLight(0xc9b8ff, 0.7); fill.position.set(-1.8, 1.4, 1.6);
    const rimP = new THREE.DirectionalLight(0xa64dff, 3.2); rimP.position.set(-1.2, 2.0, -2.0);
    const rimP2 = new THREE.DirectionalLight(0xd18bff, 2.0); rimP2.position.set(1.4, 1.6, -2.0);
    this.lights = [key, fill, rimP, rimP2];
    for (const L of this.lights) { L.userData.base = L.position.clone(); this.scene.add(L, L.target); }
    this.backdrop = buildBackdrop(this.scene);
    this.twins = [
      { id: 'alice', name: 'Alice', offset: -0.75, glowMats: [], uRim: { value: 0 } },
      { id: 'lisa', name: 'Lisa', offset: 0.75, glowMats: [], uRim: { value: 0 } },
    ];
    for (const t of this.twins) {
      t.cam = new THREE.PerspectiveCamera(24, 1, 0.02, 30);
      t.lip = new LipSync({ attack: 0.055, release: 0.13 });
      t.analyser = null; t.speaking = false; t.vol = 0; t.happy = 0; t.time = rnd() * 10;
      t.nextBlink = 1 + rnd() * 2; t.blinkT = -1; t.bones = {};
      t.forceMouth = null;
    }
    this.layout = 'row';
    this.clock = new THREE.Clock(); this.time = 0;
    this.silent = new Float32Array(512); this.td = new Float32Array(2048);
    this.onProgress = null; this.ready = false; this.arTex = null;
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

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
      vrm.scene.position.x = t.offset;
      vrm.scene.traverse((o) => { o.frustumCulled = false; });
      this.scene.add(vrm.scene);
      const h = vrm.humanoid;
      for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftShoulder', 'rightShoulder'])
        t.bones[n] = h.getNormalizedBoneNode(n);
      this._pose(t, 0, 0); vrm.update(0); vrm.scene.updateMatrixWorld(true);
      const hp = new THREE.Vector3(); h.getRawBoneNode('head').getWorldPosition(hp);
      t.headX = hp.x; t.headY = hp.y + 0.08; t.headZ = hp.z; t.neckY = hp.y;
      tuneTwin(t, hp.y);
      if (t.id === 'alice' && Q.get('hp') !== '0') { const hpG = buildHeadphones(t); this.scene.add(hpG); h.getRawBoneNode('head').attach(hpG); t.headphones = hpG; }
      this.scene.add(buildPortal(t));
    }
    this.ready = true;
  }

  setLayout(l) { this.layout = l; }
  resize(w, h, dpr) {
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.cssW = w; this.cssH = h;
  }
  tiles() {
    const W = this.canvas.width, H = this.canvas.height, gap = Math.round(8 * this.renderer.getPixelRatio());
    if (this.layout === 'row') { const w = (W - gap) / 2; return [{ x: 0, y: 0, w, h: H }, { x: w + gap, y: 0, w, h: H }]; }
    const h = (H - gap) / 2; return [{ x: 0, y: h + gap, w: W, h }, { x: 0, y: 0, w: W, h }];   // GL y=0 is bottom: alice on top
  }
  _frame(t, aspect) {
    const cam = t.cam; cam.aspect = aspect; cam.updateProjectionMatrix();
    const portrait = aspect < 0.8, wide = aspect > 1.4, stacked = this.layout === 'col';
    const vh = stacked ? 0.44 : wide ? 0.36 : 0.40, ty = stacked ? -0.12 : portrait ? -0.10 : -0.07;
    const cx = (t.id === 'alice' ? 0.09 : -0.09);
    const tgt = new THREE.Vector3(t.headX, t.headY + ty, t.headZ);
    const th = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const viewH = Math.max(vh, (vh * 0.75) / Math.min(aspect, 1.6));
    const dist = (viewH / 2) / th;
    cam.position.set(tgt.x + cx, tgt.y + 0.03, tgt.z + dist);
    cam.lookAt(tgt.x, tgt.y + 0.015, tgt.z);
  }
  _pose(t, time, talk) {
    const b = t.bones, ph = t.id === 'lisa' ? 1.7 : 0, sideTilt = t.id === 'alice' ? 0.035 : -0.04;
    if (b.leftUpperArm) b.leftUpperArm.rotation.set(0.05, 0, -1.22);
    if (b.rightUpperArm) b.rightUpperArm.rotation.set(0.05, 0, 1.22);
    if (b.leftLowerArm) b.leftLowerArm.rotation.set(0, -0.25, -0.12);
    if (b.rightLowerArm) b.rightLowerArm.rotation.set(0, 0.25, 0.12);
    if (b.leftShoulder) b.leftShoulder.rotation.z = -0.06;
    if (b.rightShoulder) b.rightShoulder.rotation.z = 0.06;
    const br = Math.sin(time * (t.id === 'lisa' ? 1.15 : 1.35) + ph);
    if (b.chest) b.chest.rotation.x = br * 0.014;
    if (b.spine) b.spine.rotation.x = br * 0.006;
    if (b.leftShoulder) b.leftShoulder.rotation.z += br * 0.01;
    if (b.rightShoulder) b.rightShoulder.rotation.z -= br * 0.01;
    if (b.neck) { b.neck.rotation.y = Math.sin(time * 0.37 + ph) * 0.03 + (t.id === 'alice' ? 0.03 : -0.03); b.neck.rotation.x = t.id === 'lisa' ? 0.06 : 0.03; }
    if (b.head) {
      b.head.rotation.y = Math.sin(time * 0.53 + 1 + ph) * 0.04 + Math.sin(time * 1.7) * 0.006;
      b.head.rotation.x = Math.sin(time * 0.41 + ph) * 0.02 + talk * 0.045 * (0.6 + 0.4 * Math.sin(time * 6.1));
      b.head.rotation.z = Math.sin(time * 0.29 + 2 + ph) * 0.025 + sideTilt;
    }
  }
  setAR(videoEl) {
    if (videoEl) {
      const tex = new THREE.VideoTexture(videoEl); tex.colorSpace = THREE.SRGBColorSpace;
      this.arTex = tex; this.scene.background = tex; this.scene.fog.density = 0.0;
      this.backdrop.net.visible = false;
    } else {
      if (this.arTex) this.arTex.dispose(); this.arTex = null;
      this.scene.background = this.bg; this.scene.fog.density = 0.16; this.backdrop.net.visible = true;
    }
  }
  _loop() {
    this.raf = requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.1); this.time += dt; const T = this.time;
    // backdrop motion
    const bd = this.backdrop, p = bd.pts.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = bd.seed[i]; let y = bd.base[i * 3 + 1] + ((T * 0.05 * (0.4 + (s % 1))) % 2.0);
      if (y > 2.6) y -= 2.0;
      p.array[i * 3 + 1] = y; p.array[i * 3] = bd.base[i * 3] + Math.sin(T * 0.3 + s) * 0.05;
    }
    p.needsUpdate = true;
    bd.net.material.opacity = 0.26 + 0.08 * Math.sin(T * 0.7);
    for (const s of bd.streaks) { const u = s.userData; const k = ((T * u.sp + u.off) % 6) - 3; s.position.set(k, u.y + k * 0.35, u.z); }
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
      const ht = t.speaking ? (t.id === 'lisa' ? 0.06 : 0.16) : (t.id === 'lisa' ? 0.02 : 0.1);
      t.happy += (ht - t.happy) * (1 - Math.exp(-dt * 2)); em.setValue('happy', t.happy);
      if (t.id === 'lisa') em.setValue('relaxed', 0.18);
      let blink = 0;
      if (t.blinkT < 0 && t.time > t.nextBlink) t.blinkT = 0;
      if (t.blinkT >= 0) {
        t.blinkT += dt; const q = t.blinkT / 0.12;
        blink = q < 0.4 ? q / 0.4 : Math.max(0, 1 - (q - 0.4) / 0.6);
        if (q >= 1) { t.blinkT = -1; blink = 0; t.nextBlink = t.time + 2.6 + rnd() * 4.5; if (rnd() < 0.15) t.nextBlink = t.time + 0.25; }
      }
      if (window.__forceBlink != null) blink = window.__forceBlink;
      em.setValue('blink', blink);
      this._pose(t, t.time, t.speaking ? t.vol : 0);
      t.vrm.update(dt);
      if (t.portal) {
        const P = t.portal, talk = t.speaking ? t.vol : 0;
        P.blades.rotation.z = T * (t.id === 'alice' ? 0.12 : -0.09);
        P.ringMat.opacity = 0.55 + 0.3 * Math.sin(T * 1.3) + talk * 0.5;
        P.bladeMat.opacity = 0.22 + talk * 0.35;
        const sc = 1 + talk * 0.08; P.halo.scale.set(2.6 * sc, 2.6 * sc, 1);
      }
      for (const g of t.glowMats) g.color.setHSL(0.76, 1, 0.62 + (t.speaking ? t.vol * 0.25 : 0.05 * Math.sin(T * 2)));
    }
    const r = this.renderer;
    r.setScissorTest(false); r.setClearColor(0x020104, 1); r.clear();
    if (!this.ready) { return; }
    r.setScissorTest(true);
    const tiles = this.tiles(), pr = r.getPixelRatio();
    this.twins.forEach((t, i) => {
      const v = tiles[i];
      r.setViewport(v.x / pr, v.y / pr, v.w / pr, v.h / pr); r.setScissor(v.x / pr, v.y / pr, v.w / pr, v.h / pr);
      this._frame(t, v.w / v.h);
      for (const L of this.lights) { L.target.position.set(t.headX, t.headY, t.headZ); L.position.copy(L.target.position).add(L.userData.base); }
      r.render(this.scene, t.cam);
    });
    r.setScissorTest(false);
    this.frames = (this.frames || 0) + 1;
  }
}
