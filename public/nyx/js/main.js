// Orchestrierung: Bühne, Avatare, Eingaben (Touch/Gyro/Mikro/Text), Dialog, Intro und VR zusammenstecken.
import * as THREE from 'three';
import { createStage } from './stage.js';
import { Avatar, loadAvatar, NAMES, FILES, EXPR } from './avatars.js';
import { playIntro } from './intro.js';
import { createSpeech, createListener } from './speech.js';
import { Brain } from './brain.js';
import { Conversation, moodFor } from './dialog.js';
import { createXR } from './xr.js';
import { PERSONAS } from './personas.js';
import { clamp, damp } from './util.js';

const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const base = q.get('base') || './';

// ---------- Layouts: Hauptpaar ist Nyx-A + Nyx-B, Nyx-C optional
const LAYOUT = {
  pair:  { A: { x: -0.33, ry: 0.14 }, B: { x: 0.33, ry: -0.14 }, fit: 1.25, label: 'Nyx-A + Nyx-B' },
  twins: { C: { x: -0.33, ry: 0.14 }, B: { x: 0.33, ry: -0.14 }, fit: 1.25, label: 'Zwillinge B + C' },
  all:   { A: { x: -0.68, ry: 0.16 }, C: { x: 0, ry: 0 }, B: { x: 0.68, ry: -0.16 }, fit: 1.8, label: 'Alle drei' },
};
let mode = ['pair', 'twins', 'all'].includes(q.get('who')) ? q.get('who') : 'pair';
let near = q.get('near') === '1', started = false;
const wantIntro = q.get('intro') !== '0';

// ---------- Bühne
const stage = createStage($('c'), { pixelRatio: Math.min(devicePixelRatio || 1, 1.75), bloom: q.get('bloom') !== '0' });
const { camera, world, renderer } = stage;
const cam = { d: 5, ty: 0.98, x: 0 }, camGoal = { d: 5, ty: 0.98 };
function frameGoal() {
  const t = Math.tan(THREE.MathUtils.degToRad(32 / 2)), aspect = innerWidth / innerHeight;
  const fit = LAYOUT[mode].fit * (near ? 0.62 : 1);
  camGoal.d = Math.max((fit / 2) / (t * aspect), (near ? 1.1 : 2.05) / (2 * t)); camGoal.ty = near ? 1.22 : 0.98;
}
function resize() { stage.resize(innerWidth, innerHeight); frameGoal(); cam.d = camGoal.d; cam.ty = camGoal.ty; }
addEventListener('resize', resize); resize();

// ---------- UI-Helfer
const setProgress = (txt, f) => { $('lt').textContent = txt; $('bar').firstElementChild.style.width = Math.round(clamp(f, 0, 1) * 100) + '%'; };
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 1800); }
function caption(who, text) {
  const el = $('say'); const col = who === 'user' ? '#ffffff' : PERSONAS[who].color;
  el.innerHTML = ''; const b = document.createElement('b'); b.style.color = col; b.textContent = (who === 'user' ? 'Du' : PERSONAS[who].name) + ': ';
  el.append(b, document.createTextNode(text)); el.classList.add('on'); clearTimeout(caption.h);
  caption.h = setTimeout(() => el.classList.remove('on'), 2500 + text.length * 70);
}
function fail(e) { console.error(e); document.title = 'ERROR'; $('lt').textContent = 'Fehler beim Laden: ' + ((e && e.message) || e); $('bar').style.display = 'none'; $('load').classList.remove('off'); }

// ---------- Avatare laden und anordnen
const avatars = {}, loading = {};
function ensure(id) {
  if (avatars[id]) return Promise.resolve(avatars[id]);
  return loading[id] || (loading[id] = (async () => {
    const a = await loadAvatar(id, base + FILES[id], e => setProgress(e.total ? `Lade ${NAMES[id]} …` : `Lade ${NAMES[id]} … ${(e.loaded / 1e6).toFixed(1)} MB`, e.total ? e.loaded / e.total : 0.5));
    world.add(a.scene, a.lookObj); avatars[id] = a; return a;
  })());
}
const visibleIds = () => Object.keys(LAYOUT[mode]).filter(k => FILES[k] && avatars[k] && avatars[k].scene.visible);
async function setMode(m) {
  mode = m;
  document.querySelectorAll('[data-who]').forEach(b => b.classList.toggle('on', b.dataset.who === m));
  $('subLabel').textContent = LAYOUT[m].label; frameGoal();
  const ids = Object.keys(LAYOUT[m]).filter(k => FILES[k]);
  const missing = ids.filter(k => !avatars[k]);
  if (missing.length) { $('load').classList.remove('off'); setProgress(`Lade ${missing.map(k => NAMES[k]).join(' + ')} …`, 0.02); }
  try { await Promise.all(ids.map(ensure)); } catch (e) { fail(e); return; }
  $('load').classList.add('off');
  const fresh = [];
  for (const a of Object.values(avatars)) {
    const L = LAYOUT[m][a.id];
    if (!L) { a.scene.visible = false; a.setSpeaking(false); continue; }
    a.goalX = L.x; a.goalRy = L.ry; if (!a.placed) { a.x = L.x; a.ry = L.ry; a.placed = true; }
    if (!started) continue;                         // vor dem Start bleibt die Bühne leer
    if (!a.introduced) { a.introduced = true; fresh.push(a); } else a.scene.visible = true;
  }
  if (fresh.length) runIntro(fresh);
}
async function runIntro(list) {
  if (!wantIntro) { list.forEach(a => { a.scene.visible = true; }); window.__app.introDone = true; return; }
  window.__app.introDone = false; $('hint').classList.remove('on');
  await playIntro(stage, list, { duration: 4.6 });
  window.__app.introDone = true; stage.pulse(0.8);
}

// ---------- Eingaben: Touch / Maus / Gyro
const ptr = { x: 0, y: 0, last: -99 }, gyro = { on: false, g: 0, b: 0, g0: null, b0: null };
const ray = new THREE.Raycaster(), v3 = new THREE.Vector3(), vTmp = new THREE.Vector3();
const ndc = e => [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1];
function worldAt(nx, ny, z) { ray.setFromCamera({ x: nx, y: ny }, camera); const o = ray.ray.origin, d = ray.ray.direction; const t = (z - o.z) / d.z; return world.worldToLocal(v3.copy(d).multiplyScalar(t).add(o)); }
const canvas = $('c'); let down = null;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); const [x, y] = ndc(e); ptr.x = x; ptr.y = y; ptr.last = performance.now() / 1000; down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; });
canvas.addEventListener('pointermove', e => { const [x, y] = ndc(e); ptr.x = x; ptr.y = y; ptr.last = performance.now() / 1000; if (down) down.moved = Math.max(down.moved, Math.hypot(e.clientX - down.x, e.clientY - down.y)); });
const up = e => { ptr.last = performance.now() / 1000; if (down && e.type === 'pointerup' && down.moved < 14 && performance.now() - down.t < 450) tap(e); down = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => e.preventDefault());

function setExpr(a, idx, why) {
  a.setExpression(idx);
  const msg = `${NAMES[a.id]} · ${EXPR[a.expr].name}`; toast(msg); console.log('[expr]', why, msg);
  (window.__log = window.__log || []).push({ avatar: a.id, expression: EXPR[a.expr].name, why });
}
function tap(e) {
  if (!started) return;
  const [nx, ny] = ndc(e); ray.setFromCamera({ x: nx, y: ny }, camera);
  const o = ray.ray.origin, d = ray.ray.direction, t = -o.z / d.z, px = o.x + d.x * t, py = o.y + d.y * t;
  let best = null, bd = 9;
  for (const a of Object.values(avatars)) { if (!a.scene.visible) continue; const dx = Math.abs(px - a.x); if (dx < 0.36 && py > -0.05 && py < 1.95 && dx < bd) { bd = dx; best = a; } }
  if (best) setExpr(best, best.expr + 1, 'tap'); else toast('Tippe auf eine Figur');
}
const onOri = e => { if (e.gamma == null) return; if (gyro.g0 === null) { gyro.g0 = e.gamma; gyro.b0 = e.beta; } gyro.g = clamp((e.gamma - gyro.g0) / 25, -1, 1); gyro.b = clamp((e.beta - gyro.b0) / 25, -1, 1); };
$('bGyro').addEventListener('click', async () => {
  if (gyro.on) { gyro.on = false; removeEventListener('deviceorientation', onOri); $('bGyro').classList.remove('on'); toast('Gyro aus'); return; }
  try {
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') { toast('Gyro nicht erlaubt'); return; } }
    gyro.g0 = null; addEventListener('deviceorientation', onOri); gyro.on = true; $('bGyro').classList.add('on'); toast('Gyro an: Handy neigen');
  } catch (err) { toast('Gyro nicht verfügbar'); }
});
$('bZoom').addEventListener('click', () => { near = !near; $('bZoom').textContent = near ? 'Ganz' : 'Nah'; $('bZoom').classList.toggle('on', near); frameGoal(); });
$('hide').addEventListener('click', () => document.body.classList.toggle('clean'));
document.querySelectorAll('[data-who]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.who)));

// ---------- Sprache, Gehirn, Dialog
const brain = new Brain({ onStatus: s => { toast(s); $('bstat').textContent = s; } });
const speech = createSpeech({ onBoundary: id => { const a = avatars[id]; if (a) a.wordPulse(); stage.pulse(0.15); } });
const listener = createListener();
let speakerId = null, awaitingReply = false;
const conv = new Conversation({
  brain, speech,
  hooks: {
    active: () => ['A', 'B'].filter(k => avatars[k] && avatars[k].scene.visible && started),
    onLine: e => { window.__app.lines.push(e); },
    onStart: (id, text) => { awaitingReply = false; speakerId = id; caption(id, text); const a = avatars[id]; if (a) setExpr(a, moodFor(text, id), 'speech'); stage.setSpeaker(id); },
    onSpeaking: (id, text, m) => { const a = avatars[id]; if (a) a.setSpeaking(true); console.log('[speak]', id, m); window.__app.speakModes.push(m); },
    onEnd: id => { const a = avatars[id]; if (a) a.setSpeaking(false); if (speakerId === id) { speakerId = null; stage.setSpeaker(awaitingReply ? 'user' : null); } },
    onUser: text => { awaitingReply = true; speakerId = null; caption('user', text); stage.setSpeaker('user'); stage.pulse(0.6); },
  },
});

// Brain-Konfiguration (URL-Parameter und Einstellungen)
const bp = q.get('brain');
if (bp && bp !== 'rules' && bp !== 'webllm') { brain.configureHttp(bp, q.get('model')); brain.use('http'); $('inUrl').value = bp; }
if (q.get('model')) $('inModel').value = q.get('model');
function refreshBrainUI() { document.querySelectorAll('[data-brain]').forEach(b => b.classList.toggle('on', b.dataset.brain === brain.kind)); }
document.querySelectorAll('[data-brain]').forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.brain;
  if (k === 'http') { const url = $('inUrl').value.trim(); if (!url) { toast('Bitte zuerst eine URL eintragen'); return; } brain.configureHttp(url, $('inModel').value.trim() || 'local'); brain.use('http'); }
  else if (k === 'webllm') { if (!brain.webllm.ready) { toast('WebLLM zuerst laden'); return; } brain.use('webllm'); }
  else brain.use('rules');
  refreshBrainUI();
}));
$('bLoadLLM').addEventListener('click', async () => {
  const btn = $('bLoadLLM'); if (btn.disabled) return; btn.disabled = true; $('wprog').style.display = 'block';
  try {
    await brain.webllm.load((f, t) => { $('wprog').firstElementChild.style.width = Math.round(f * 100) + '%'; $('bstat').textContent = `WebLLM ${Math.round(f * 100)}% ${t}`.slice(0, 90); });
    brain.use('webllm'); refreshBrainUI(); $('bstat').textContent = 'WebLLM bereit'; btn.textContent = 'WebLLM geladen';
  } catch (e) { $('bstat').textContent = 'WebLLM: ' + (e.message || e); btn.disabled = false; toast('WebLLM nicht möglich: ' + (e.message || e)); }
});
$('bMute').addEventListener('click', () => { speech.muted = !speech.muted; $('bMute').classList.toggle('on', speech.muted); $('bMute').textContent = speech.muted ? 'Stimme aus' : 'Stimme an'; });
$('bSet').addEventListener('click', () => $('panel').classList.toggle('open'));
$('bPanelX').addEventListener('click', () => $('panel').classList.remove('open'));

// Mikro und Text
const send = text => { if (!started) return; conv.say(text); };
$('bText').addEventListener('click', () => { $('textrow').classList.toggle('open'); document.body.classList.toggle('textopen', $('textrow').classList.contains('open')); if ($('textrow').classList.contains('open')) $('inText').focus(); });
$('textrow').addEventListener('submit', e => { e.preventDefault(); const t = $('inText').value; $('inText').value = ''; send(t); });
$('bMic').addEventListener('click', () => {
  if (listener.active) { listener.stop(); return; }
  if (!listener.supported) { toast('Kein Mikro-Support hier, tippe stattdessen'); $('textrow').classList.add('open'); document.body.classList.add('textopen'); return; }
  speech.cancel();
  listener.start(r => {
    if (r.state === 'listening') { $('bMic').classList.add('on'); conv.paused = true; toast('Ich höre zu …'); }
    else if (r.state === 'idle') { $('bMic').classList.remove('on'); conv.paused = false; }
    else if (r.error) { $('bMic').classList.remove('on'); conv.paused = false; toast('Mikro: ' + r.error + ', tippe stattdessen'); $('textrow').classList.add('open'); document.body.classList.add('textopen'); }
    else if (r.text) { if (r.final) send(r.text); else caption('user', r.text + ' …'); }
  });
});
if (!listener.supported) { $('textrow').classList.add('open'); document.body.classList.add('textopen'); $('bMic').classList.add('dim'); }

// ---------- VR
const xr = createXR({ stage, onChange: (m, supported) => {
  const b = $('bVR'); b.classList.toggle('on', !!m); document.body.classList.toggle('vr', m === 'cardboard');
  b.textContent = m ? 'VR beenden' : (xr_state().supported ? 'VR' : 'Cardboard');
  if (m === 'cardboard') toast('Cardboard: Handy quer in die Brille');
} });
const xr_state = () => xr.state;
$('bVR').addEventListener('click', () => xr.enter());
$('vrExit').addEventListener('click', () => xr.exit());

// ---------- Start (Nutzergeste: schaltet Sprache frei, startet Intro und Dialog)
async function begin() {
  if (started) return; started = true; $('start').classList.add('off');
  speech.unlock(); if (q.get('gyro') === '1') $('bGyro').click();
  await setMode(mode);
  conv.start();
}
$('start').addEventListener('click', begin);
if (q.get('auto') === '1') setTimeout(begin, 300);

// ---------- Hauptschleife
const clock = new THREE.Clock(); let T = 0;
function lookGoalFor(a, now) {
  const touching = now - ptr.last < 2.5;
  if (touching) return worldAt(ptr.x, ptr.y, 0.9);
  const camW = camera.getWorldPosition(vTmp); const camL = world.worldToLocal(camW.clone());
  const sp = speakerId && avatars[speakerId];
  if (sp && sp !== a) { return world.worldToLocal(sp.head(new THREE.Vector3())); }       // Zuhörerin schaut auf die Sprecherin
  if (sp === a) {                                                                        // Sprecherin: meist zum Menschen, ab und zu zur Schwester
    const partner = Object.values(avatars).find(o => o !== a && o.scene.visible && PERSONAS[o.id]);
    if (partner && ((T * 0.22 + a.t0) % 1) < 0.22) return world.worldToLocal(partner.head(new THREE.Vector3()));
    return camL;
  }
  if (awaitingReply) return camL;
  if (gyro.on) return v3.set(gyro.g * 1.4, 1.35 - gyro.b * 0.7, 1.2);
  return camL.add(new THREE.Vector3(Math.sin(T * 0.5 + a.t0) * 0.35, Math.sin(T * 0.37 + a.t0) * 0.12 - 0.05, 0));
}
function frame() {
  const realDt = clock.getDelta(), dt = Math.min(realDt, 0.05); T += dt; const now = performance.now() / 1000;
  const inVR = xr.mode !== null;
  if (!inVR) {
    cam.d = damp(cam.d, camGoal.d, 4, dt); cam.ty = damp(cam.ty, camGoal.ty, 4, dt); cam.x = damp(cam.x, gyro.on ? gyro.g * 0.15 : 0, 3, dt);
    camera.position.set(cam.x, cam.ty + 0.18, cam.d); camera.lookAt(cam.x * 0.5, cam.ty, 0);
  }
  camera.updateMatrixWorld(); world.updateMatrixWorld();
  let level = 0;
  for (const a of Object.values(avatars)) {
    if (!a.scene.visible) continue;
    a.update(dt, T, lookGoalFor(a, now).clone());
    level = Math.max(level, a.energy * (0.4 + a.mouth.aa + a.mouth.oh * 0.5));
  }
  if (stage.__introHook) stage.__introHook(dt, Math.min(realDt, 0.3));   // Intro läuft in echter Zeit, auch bei niedriger Framerate
  stage.update(dt, T, level);
  if (!xr.render()) stage.render();
}
renderer.setAnimationLoop(frame);

window.__app = { stage, avatars, conv, brain, speech, listener, xr, lines: [], speakModes: [], introDone: false, get mode() { return mode; }, get started() { return started; }, setMode, say: t => send(t), begin };

// ---------- Boot
try {
  setProgress('Lade …', 0.02);
  await setMode(mode);
  refreshBrainUI();
  if (document.title !== 'ERROR') $('start').classList.remove('off'), setTimeout(() => { if (document.title !== 'ERROR') document.title = 'READY'; }, 1200);
} catch (e) { fail(e); }
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(err => console.warn('sw', err));
