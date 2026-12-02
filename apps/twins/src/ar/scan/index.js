// Room scan controller: TSDF fusion, marching cubes, navmesh, IndexedDB, relocalize.
import * as THREE from 'three';
import { TsdfVolume, intrinsicsFromProjection } from './tsdf.js';
import { marchingCubes } from './marchingCubes.js';
import { buildNav, findPath, snap, randomWalkable, pointAtDistance, pathClearsBox, isWalkable } from './navmesh.js';
import { saveApartment, loadApartment, hasApartment, packRecord } from './store.js';
import { fuseSyntheticApartment, TABLE_BOX, makeApartmentScene } from './replay.js';
import { makeMeshOccluder, makeWireRoom, LiveDepthOccluder } from './occlusion.js';

export { TABLE_BOX, findPath, snap, isWalkable, pointAtDistance, pathClearsBox, hasApartment, makeApartmentScene };

export class RoomScan {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'apartment-scan';
    scene.add(this.group);
    this.volume = new TsdfVolume();
    this.mesh = null;
    this.nav = null;
    this.reference = null;
    this.yaw = 0;
    this.mode = 'idle'; // idle | capturing | building | ready | relocalize
    this.progress = 0;
    this.message = '';
    this.saved = false;
    this.hasStored = false;
    this.live = new LiveDepthOccluder();
    this.group.add(this.live.group);
    this.onChange = null;
    this._visuals = null;
    this._occluder = null;
    this._lastIntegrate = 0;
    this.meta = { source: null, frames: 0, triangles: 0 };
    hasApartment().then((v) => { this.hasStored = v; this.notify(); }).catch(() => {});
  }

  notify() { if (this.onChange) this.onChange(this.status()); }

  status() {
    return {
      mode: this.mode,
      progress: this.progress,
      message: this.message,
      frames: this.volume.frames,
      filled: this.volume.filled,
      coverage: this.volume.coverage(),
      triangles: this.mesh ? this.mesh.triangles : 0,
      seats: this.nav && this.nav.seats ? this.nav.seats.length : 0,
      walkable: this.nav ? this.nav.walkable : 0,
      blockers: this.nav ? this.nav.blockers : 0,
      saved: this.saved,
      hasStored: this.hasStored,
      ready: this.mode === 'ready' && !!this.nav,
      reference: this.reference,
    };
  }

  startCapture(center) {
    this.volume.reset();
    if (center) this.volume.recenter(center.x, center.y, center.z);
    this.mode = 'capturing';
    this.progress = 0;
    this.message = 'Scanne den Raum … geh langsam umher.';
    this.mesh = null;
    this.nav = null;
    this._clearVisuals();
    this.notify();
  }

  stopCapture() { if (this.mode === 'capturing') this.buildMesh(); }

  integrateXr(frame, view) {
    if (this.mode !== 'capturing' || !frame || !view) return;
    const now = performance.now();
    if (now - this._lastIntegrate < 80) return; // ~12 Hz
    this._lastIntegrate = now;
    try {
      if (!frame.getDepthInformation) return;
      const info = frame.getDepthInformation(view);
      if (!info || !info.getDepthInMeters) return;
      const W = 64, H = 48;
      const depth = new Float32Array(W * H);
      for (let v = 0; v < H; v++) {
        for (let u = 0; u < W; u++) {
          const d = info.getDepthInMeters((u + 0.5) / W, (v + 0.5) / H);
          depth[v * W + u] = d || 0;
        }
      }
      if (this.volume.frames === 0 && view.matrixWorld) {
        const e = view.matrixWorld.elements;
        this.volume.recenter(e[12], 0, e[14]);
      }
      const proj = view.projectionMatrix && view.projectionMatrix.elements;
      const K = proj ? intrinsicsFromProjection(proj, W, H) : { fx: W, fy: H, cx: W / 2, cy: H / 2 };
      this.volume.integrate(depth, W, H, view.matrixWorld.elements, { ...K, stride: 1 });
      this.live.update(info, view);
      const cov = this.volume.coverage();
      this.progress = Math.max(0, Math.min(0.95, this.volume.frames / 24 * 0.5 + Math.min(cov * 8, 0.5)));
      this.message = `Scan ${Math.round(this.progress * 100)} % · ${this.volume.frames} Tiefenbilder`;
      this.meta.frames = this.volume.frames;
      this.notify();
    } catch (e) { /* depth is optional; keep scanning */ }
  }

  updateLiveDepth(frame, view) {
    if (!frame || !view || !frame.getDepthInformation) return;
    try {
      const info = frame.getDepthInformation(view);
      if (info) this.live.update(info, view);
    } catch (e) { /* optional */ }
  }

  buildMesh() {
    this.mode = 'building';
    this.message = 'Baue Raum-Mesh …';
    this.notify();
    const mesh = marchingCubes(this.volume);
    this.mesh = mesh;
    this.nav = buildNav(mesh);
    if (!this.reference) {
      this.reference = { x: 0, y: this.nav.floorY, z: 0 };
    }
    this._showMesh(mesh);
    this.mode = 'ready';
    this.progress = 1;
    this.meta.triangles = mesh.triangles;
    this.message = `Wohnung bereit · ${mesh.triangles} Dreiecke · ${this.nav.seats.length} Sitzflächen`;
    this.notify();
    return this.status();
  }

  _clearVisuals() {
    if (this._visuals) { this.group.remove(this._visuals); this._visuals = null; }
    if (this._occluder) { this.group.remove(this._occluder); this._occluder = null; }
  }

  _showMesh(mesh) {
    this._clearVisuals();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geo.computeVertexNormals();
    this._visuals = makeWireRoom(geo);
    this._occluder = makeMeshOccluder(geo);
    this.group.add(this._visuals, this._occluder);
  }

  async runSynthetic(onTick) {
    this.mode = 'building';
    this.message = 'Synthetischer Raumscan (Replay) …';
    this.notify();
    const { volume, frames } = fuseSyntheticApartment();
    this.volume = volume;
    this.meta = { source: 'synthetic', frames };
    if (onTick) onTick(this.status());
    const st = this.buildMesh();
    this.reference = { x: 0, y: this.nav.floorY, z: 0 };
    return st;
  }

  async save() {
    if (!this.mesh || !this.nav) throw new Error('Kein Scan zum Speichern.');
    const rec = packRecord({
      mesh: this.mesh,
      nav: this.nav,
      reference: this.reference,
      yaw: this.yaw,
      meta: this.meta,
    });
    await saveApartment(rec);
    this.saved = true;
    this.hasStored = true;
    this.message = 'Wohnung in diesem Gerät gespeichert.';
    this.notify();
    return true;
  }

  async load() {
    const rec = await loadApartment();
    if (!rec || !rec.mesh) throw new Error('Kein gespeicherter Scan auf diesem Gerät.');
    this.mesh = rec.mesh;
    this.nav = rec.nav;
    this.reference = rec.reference;
    this.yaw = rec.yaw || 0;
    this.meta = rec.meta || { source: 'stored' };
    this._showMesh(this.mesh);
    this.mode = 'ready';
    this.progress = 1;
    this.saved = true;
    this.hasStored = true;
    this.message = 'Gespeicherte Wohnung geladen. Tippe den Referenzpunkt an, um neu auszurichten.';
    this.notify();
    return this.status();
  }

  beginRelocalize() {
    if (!this.mesh) throw new Error('Erst einen Scan laden oder bauen.');
    this.mode = 'relocalize';
    this.message = 'Tippe im echten Raum den Referenzpunkt an (derselbe Punkt wie beim Speichern).';
    this.notify();
  }

  applyRelocalize(point, yaw) {
    if (!this.reference) this.reference = { x: 0, y: point.y, z: 0 };
    const dx = point.x - this.reference.x;
    const dy = point.y - this.reference.y;
    const dz = point.z - this.reference.z;
    const dYaw = (yaw || 0) - (this.yaw || 0);
    this.group.position.set(dx, dy, dz);
    this.group.rotation.y = dYaw;
    this.yaw = yaw || this.yaw;
    this.mode = 'ready';
    this.message = 'Wohnung am Referenzpunkt ausgerichtet.';
    this.notify();
  }

  floorHit(ray) {
    if (this._visuals) {
      const hits = ray.intersectObject(this._visuals, true);
      if (hits.length) return hits[0].point.clone();
    }
    return null;
  }

  path(ax, az, bx, bz) { return this.nav ? findPath(this.nav, ax, az, bx, bz) : null; }
  snapToNav(x, z) { return this.nav ? snap(this.nav, x, z) : { x, z, y: 0, ok: false }; }
  wander(rnd) { return this.nav ? randomWalkable(this.nav, rnd) : null; }
  sitNear(x, z) {
    if (!this.nav || !this.nav.seats.length) return null;
    let best = null, bestD = Infinity;
    for (const s of this.nav.seats) {
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }
  proximityGoal(userX, userZ, fromX, fromZ, dist) {
    return this.nav ? pointAtDistance(this.nav, fromX, fromZ, userX, userZ, dist) : null;
  }
}
