// Live depth occlusion + reconstructed-mesh occluder.
// Avatars (and everything else with default renderOrder) fail the depth test when
// a closer surface — live depth grid or room mesh — wrote depth first.

import * as THREE from 'three';

const OCCL = {
  colorWrite: false,
  depthWrite: true,
  depthTest: true,
  side: THREE.FrontSide,
  toneMapped: false,
};

export function makeMeshOccluder(geometry) {
  const mat = new THREE.MeshBasicMaterial({ ...OCCL });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.renderOrder = -2;
  mesh.frustumCulled = false;
  mesh.name = 'room-occluder';
  return mesh;
}

export function makeWireRoom(geometry) {
  const solid = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: "#2a1540",
      transparent: true,
      opacity: 0.22,
      roughness: 0.9,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
  solid.renderOrder = -1;
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry, 25),
    new THREE.LineBasicMaterial({ color: "#b35cff", transparent: true, opacity: 0.45, depthWrite: false }),
  );
  const g = new THREE.Group();
  g.name = 'room-mesh';
  g.add(solid, edges);
  return g;
}

/** A low-resolution depth mesh updated from WebXR getDepthInMeters, for live occlusion. */
export class LiveDepthOccluder {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'live-depth-occluder';
    this.mesh = null;
    this.cols = 24;
    this.rows = 18;
  }

  update(info, view) {
    if (!info || !info.getDepthInMeters || !view) return;
    const C = this.cols, R = this.rows;
    const positions = new Float32Array(C * R * 3);
    const proj = view.projectionMatrix && view.projectionMatrix.elements;
    const fx = proj ? (proj[0] * C) / 2 : C;
    const fy = proj ? (proj[5] * R) / 2 : R;
    const cx = C / 2, cy = R / 2;
    let i = 0;
    for (let v = 0; v < R; v++) {
      for (let u = 0; u < C; u++) {
        const nu = (u + 0.5) / C, nv = (v + 0.5) / R;
        let d = 0;
        try { d = info.getDepthInMeters(nu, nv); } catch (e) { d = 0; }
        if (!(d > 0.2) || d > 6) d = 0;
        const x = d ? ((u + 0.5 - cx) / fx) * d : 0;
        const y = d ? ((cy - (v + 0.5)) / fy) * d : 0;
        const z = d ? -d : 0;
        positions[i++] = x; positions[i++] = y; positions[i++] = z;
      }
    }
    const idx = [];
    for (let v = 0; v < R - 1; v++) {
      for (let u = 0; u < C - 1; u++) {
        const a = v * C + u, b = a + 1, c = a + C, d = c + 1;
        const za = positions[a * 3 + 2], zb = positions[b * 3 + 2];
        const zc = positions[c * 3 + 2], zd = positions[d * 3 + 2];
        if (za && zb && zc) idx.push(a, c, b);
        if (zb && zc && zd) idx.push(b, c, d);
      }
    }
    if (!this.mesh) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setIndex(idx);
      this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...OCCL }));
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = -3;
      this.group.add(this.mesh);
    } else {
      this.mesh.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.mesh.geometry.setIndex(idx);
      this.mesh.geometry.computeBoundingSphere();
    }
    if (view.matrixWorld) {
      this.group.matrix.copy(view.matrixWorld);
      this.group.matrixAutoUpdate = false;
    }
  }

  clear() {
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
  }
}
