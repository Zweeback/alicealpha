// VR: echtes WebXR (immersive-vr), sonst Cardboard-Modus: Side-by-Side-Stereo plus Gyro-Rundumblick auf dem Handy.
import * as THREE from 'three';
import { StereoEffect } from 'three/addons/effects/StereoEffect.js';

const zee = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const eul = new THREE.Euler(), q0 = new THREE.Quaternion(), qy = new THREE.Quaternion();

export async function detectXR() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch (e) { return false; }
}

/** Steuert beide Modi. api: {stage, onChange(mode|null)} */
export function createXR({ stage, onChange }) {
  const { renderer, camera, world } = stage;
  let mode = null;                 // 'webxr' | 'cardboard' | null
  let session = null, stereo = null, ori = null, a0 = null;
  const state = { supported: false, mode: null };

  const onOri = e => { if (e.alpha == null) return; if (a0 === null) a0 = e.alpha; ori = { a: e.alpha - a0, b: e.beta, g: e.gamma }; };

  async function startWebXR() {
    renderer.xr.enabled = true;
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    await renderer.xr.setSession(session);
    world.position.z = -2.2;       // Bühne vor den Nutzer schieben, Figuren schauen ihn an
    mode = 'webxr'; state.mode = mode; onChange && onChange(mode);
    session.addEventListener('end', () => { renderer.xr.enabled = false; world.position.z = 0; mode = null; state.mode = null; session = null; onChange && onChange(null); });
  }
  async function startCardboard() {
    const ask = window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission;
    if (typeof ask === 'function') { try { await ask.call(DeviceOrientationEvent); } catch (e) { /* ignorieren */ } }
    a0 = null; ori = null; addEventListener('deviceorientation', onOri);
    stereo = new StereoEffect(renderer); stereo.setEyeSeparation && stereo.setEyeSeparation(0.064);
    stereo.setSize(innerWidth, innerHeight);
    try { await document.documentElement.requestFullscreen(); } catch (e) { /* nicht überall erlaubt */ }
    try { await screen.orientation.lock('landscape'); } catch (e) { /* ebenso */ }
    try { navigator.wakeLock && (state.lock = await navigator.wakeLock.request('screen')); } catch (e) { /* egal */ }
    camera.fov = 70; camera.updateProjectionMatrix();
    mode = 'cardboard'; state.mode = mode; onChange && onChange(mode);
  }
  async function enter() {
    if (mode) return exit();
    if (state.supported) { try { await startWebXR(); return; } catch (e) { console.warn('WebXR start failed, using cardboard', e); } }
    await startCardboard();
  }
  async function exit() {
    if (mode === 'webxr' && session) { await session.end(); return; }
    if (mode === 'cardboard') {
      removeEventListener('deviceorientation', onOri); stereo = null; ori = null;
      try { screen.orientation.unlock(); } catch (e) { /* egal */ }
      try { document.fullscreenElement && await document.exitFullscreen(); } catch (e) { /* egal */ }
      try { state.lock && state.lock.release(); } catch (e) { /* egal */ }
      camera.fov = 32; camera.updateProjectionMatrix(); camera.quaternion.identity();
      mode = null; state.mode = null; onChange && onChange(null);
    }
  }
  /** Kamera im Cardboard-Modus per Gyro ausrichten. Position fix auf Augenhöhe vor der Bühne. */
  function updateCardboard() {
    camera.position.set(0, 1.45, 2.4);
    if (ori) {
      const orient = (screen.orientation && screen.orientation.angle || 0) * Math.PI / 180;
      eul.set(THREE.MathUtils.degToRad(ori.b), THREE.MathUtils.degToRad(ori.a), -THREE.MathUtils.degToRad(ori.g), 'YXZ');
      camera.quaternion.setFromEuler(eul); camera.quaternion.multiply(q1); camera.quaternion.multiply(q0.setFromAxisAngle(zee, -orient));
    } else camera.quaternion.identity();
  }
  function render() {
    if (mode === 'cardboard' && stereo) { updateCardboard(); camera.updateMatrixWorld(); stereo.render(stage.scene, camera); return true; }
    if (mode === 'webxr') { renderer.render(stage.scene, camera); return true; }
    return false;
  }
  detectXR().then(v => { state.supported = v; onChange && onChange(mode, v); });
  addEventListener('resize', () => stereo && stereo.setSize(innerWidth, innerHeight));
  return { state, enter, exit, render, get mode() { return mode; } };
}
