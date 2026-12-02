// Synthetic apartment + depth-map replay. Used for headless proof and desktop demo
// when the device has no WebXR depth-sensing. Geometry is a known living room:
// floor, four walls, a sofa (seat height), a table, a cabinet.

import * as THREE from 'three';
import { TsdfVolume, intrinsicsFromProjection } from './tsdf.js';

export const APARTMENT = {
  floor: { w: 4, d: 4, y: 0 },
  walls: [
    { x: 0, y: 1.25, z: -2, w: 4, h: 2.5, d: 0.08 },
    { x: 0, y: 1.25, z: 2, w: 4, h: 2.5, d: 0.08 },
    { x: -2, y: 1.25, z: 0, w: 0.08, h: 2.5, d: 4 },
    { x: 2, y: 1.25, z: 0, w: 0.08, h: 2.5, d: 4 },
  ],
  // sofa seat around y=0.44
  sofa: { x: -1.0, y: 0.22, z: -1.2, w: 1.8, h: 0.44, d: 0.75 },
  sofaBack: { x: -1.0, y: 0.55, z: -1.48, w: 1.8, h: 0.66, d: 0.16 },
  table: { x: 0.65, y: 0.37, z: 0.15, w: 0.8, h: 0.74, d: 0.8 },
  cabinet: { x: 1.45, y: 0.6, z: -1.35, w: 0.5, h: 1.2, d: 0.4 },
};

export const TABLE_BOX = {
  minx: 0.65 - 0.45, maxx: 0.65 + 0.45,
  minz: 0.15 - 0.45, maxz: 0.15 + 0.45,
};

function boxMesh({ x, y, z, w, h, d }, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.updateMatrixWorld(true);
  return m;
}

export function makeApartmentScene() {
  const group = new THREE.Group();
  group.name = 'synthetic-apartment';
  const mat = new THREE.MeshBasicMaterial({ color: '#8866aa', side: THREE.DoubleSide });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(APARTMENT.floor.w, APARTMENT.floor.d, 1, 1), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  floor.updateMatrixWorld(true);
  group.add(floor);
  for (const w of APARTMENT.walls) group.add(boxMesh(w, mat));
  group.add(boxMesh(APARTMENT.sofa, mat));
  group.add(boxMesh(APARTMENT.sofaBack, mat));
  group.add(boxMesh(APARTMENT.table, mat));
  group.add(boxMesh(APARTMENT.cabinet, mat));
  group.updateMatrixWorld(true);
  return group;
}

function cameraPoses() {
  // walk around the room at head height, looking slightly down toward the center
  const poses = [];
  const rings = [1.15, 1.55];
  const n = 8;
  for (const r of rings) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      poses.push({
        x: Math.cos(a) * r,
        y: 1.48,
        z: Math.sin(a) * r,
        lookX: Math.cos(a + Math.PI) * 0.15,
        lookY: 0.35,
        lookZ: Math.sin(a + Math.PI) * 0.15,
      });
    }
  }
  // two closer looks at the sofa and table
  poses.push({ x: 0.1, y: 1.4, z: 0.9, lookX: -1.0, lookY: 0.3, lookZ: -1.1 });
  poses.push({ x: 0.2, y: 1.4, z: 1.1, lookX: 0.65, lookY: 0.4, lookZ: 0.15 });
  return poses;
}

/**
 * Render one metric depth map by raycasting the apartment (no WebGL depth buffer needed).
 * OpenGL camera convention: -Z forward. Y in the depth image grows downward.
 */
export function renderDepth(group, pose, width, height) {
  const cam = new THREE.PerspectiveCamera(60, width / height, 0.1, 8);
  cam.position.set(pose.x, pose.y, pose.z);
  cam.lookAt(pose.lookX, pose.lookY, pose.lookZ);
  cam.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.far = 8;
  const depth = new Float32Array(width * height);
  const ndc = new THREE.Vector2();
  const fwd = new THREE.Vector3();
  cam.getWorldDirection(fwd);
  const targets = [];
  group.traverse((o) => { if (o.isMesh) targets.push(o); });
  for (let v = 0; v < height; v++) {
    for (let u = 0; u < width; u++) {
      ndc.set(((u + 0.5) / width) * 2 - 1, -(((v + 0.5) / height) * 2 - 1));
      ray.setFromCamera(ndc, cam);
      const hits = ray.intersectObjects(targets, false);
      // WebXR depth (and TsdfVolume.integrate) expects planar Z depth, not ray length
      if (hits.length) depth[v * width + u] = hits[0].distance * ray.ray.direction.dot(fwd);
    }
  }
  return { depth, cam };
}

/**
 * Fuse synthetic depth frames into a TSDF and return the volume (caller runs marching cubes).
 */
export function fuseSyntheticApartment(opts = {}) {
  const width = opts.width || 80;
  const height = opts.height || 60;
  const volume = new TsdfVolume({
    origin: [-2.1, -0.2, -2.1],
    size: [4.2, 2.5, 4.2],
    res: opts.res || 0.06,
    mu: 0.06,
  });
  const group = makeApartmentScene();
  const poses = cameraPoses();
  const frames = [];
  for (const pose of poses) {
    const { depth, cam } = renderDepth(group, pose, width, height);
    const K = intrinsicsFromProjection(cam.projectionMatrix.elements, width, height);
    volume.integrate(depth, width, height, cam.matrixWorld.elements, { ...K, stride: 1 });
    frames.push({ pose });
  }
  return { volume, frames: frames.length, group, width, height };
}
