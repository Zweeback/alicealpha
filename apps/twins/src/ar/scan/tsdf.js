// Truncated signed distance volume. Negative is inside surfaces, positive is free space.
// Integrate pinhole depth maps (WebXR or synthetic) given a camera-to-world matrix.

export class TsdfVolume {
  constructor(opts = {}) {
    const origin = opts.origin || [-2, -0.2, -2];
    const size = opts.size || [4, 2.5, 4];
    const res = opts.res || 0.06;
    this.origin = origin.slice();
    this.size = size.slice();
    this.res = res;
    this.nx = Math.max(8, Math.round(size[0] / res));
    this.ny = Math.max(8, Math.round(size[1] / res));
    this.nz = Math.max(8, Math.round(size[2] / res));
    this.count = this.nx * this.ny * this.nz;
    this.dist = new Float32Array(this.count);
    this.weight = new Float32Array(this.count);
    this.dist.fill(1);
    this.mu = opts.mu || 0.08;
    this.maxW = opts.maxW || 8;
    this.frames = 0;
    this.filled = 0;
    this.maxRange = opts.maxRange || 5;
  }

  index(ix, iy, iz) { return ix + this.nx * (iy + this.ny * iz); }

  recenter(px, py, pz) {
    this.origin[0] = px - this.size[0] * 0.5;
    this.origin[1] = py - 0.2;
    this.origin[2] = pz - this.size[2] * 0.5;
  }

  reset() {
    this.dist.fill(1);
    this.weight.fill(0);
    this.frames = 0;
    this.filled = 0;
  }

  coverage() {
    // share of voxels that have been observed at least once
    return this.filled / Math.max(1, this.count);
  }

  /**
   * @param {Float32Array|number[]} depth row-major meters, 0 = invalid
   * @param {number} width
   * @param {number} height
   * @param {Float32Array|number[]} camToWorld column-major 4x4 (THREE / WebXR)
   * @param {{ fx: number, fy: number, cx: number, cy: number, stride?: number }} K
   */
  integrate(depth, width, height, camToWorld, K) {
    const fx = K.fx, fy = K.fy, cx = K.cx, cy = K.cy;
    const stride = K.stride || 2;
    const M = camToWorld;
    // worldFromCam * (x,y,z,1) with column-major M
    const wx = (x, y, z) => M[0] * x + M[4] * y + M[8] * z + M[12];
    const wy = (x, y, z) => M[1] * x + M[5] * y + M[9] * z + M[13];
    const wz = (x, y, z) => M[2] * x + M[6] * y + M[10] * z + M[14];
    // inverse rotation + translation for world -> camera
    const r00 = M[0], r01 = M[4], r02 = M[8];
    const r10 = M[1], r11 = M[5], r12 = M[9];
    const r20 = M[2], r21 = M[6], r22 = M[10];
    const tx = M[12], ty = M[13], tz = M[14];
    const toCamX = (x, y, z) => r00 * (x - tx) + r10 * (y - ty) + r20 * (z - tz);
    const toCamY = (x, y, z) => r01 * (x - tx) + r11 * (y - ty) + r21 * (z - tz);
    const toCamZ = (x, y, z) => r02 * (x - tx) + r12 * (y - ty) + r22 * (z - tz);

    const { nx, ny, nz, origin, res, mu, maxW, maxRange, dist, weight } = this;
    const band = Math.max(1, Math.ceil(mu / res));
    let added = 0;

    for (let v = 0; v < height; v += stride) {
      for (let u = 0; u < width; u += stride) {
        const d = depth[v * width + u];
        if (!(d > 0.2) || d > maxRange) continue;
        const cxm = (u - cx) / fx * d;
        const cym = (cy - v) / fy * d; // v = 0 is the top of the image, camera Y is up
        const czm = -d;
        const px = wx(cxm, cym, czm);
        const py = wy(cxm, cym, czm);
        const pz = wz(cxm, cym, czm);
        const ix0 = Math.floor((px - origin[0]) / res);
        const iy0 = Math.floor((py - origin[1]) / res);
        const iz0 = Math.floor((pz - origin[2]) / res);
        const x0 = Math.max(0, ix0 - band), x1 = Math.min(nx - 1, ix0 + band);
        const y0 = Math.max(0, iy0 - band), y1 = Math.min(ny - 1, iy0 + band);
        const z0 = Math.max(0, iz0 - band), z1 = Math.min(nz - 1, iz0 + band);
        for (let iz = z0; iz <= z1; iz++) {
          for (let iy = y0; iy <= y1; iy++) {
            for (let ix = x0; ix <= x1; ix++) {
              const vx = origin[0] + (ix + 0.5) * res;
              const vy = origin[1] + (iy + 0.5) * res;
              const vz = origin[2] + (iz + 0.5) * res;
              const cz = toCamZ(vx, vy, vz);
              if (cz >= -0.05) continue; // behind / too close to camera (OpenGL -Z forward)
              const pred = -cz;
              const sdf = d - pred; // positive in free space (voxel closer than surface)
              if (sdf < -mu) continue;
              const tsdf = Math.max(-1, Math.min(1, sdf / mu));
              const id = ix + nx * (iy + ny * iz);
              const w = weight[id];
              const wn = Math.min(maxW, w + 1);
              dist[id] = (dist[id] * w + tsdf) / wn;
              if (w === 0) added++;
              weight[id] = wn;
            }
          }
        }
      }
    }
    this.filled += added;
    this.frames += 1;
    return { added, frames: this.frames, filled: this.filled };
  }
}

/** Intrinsics from a Three.js / WebXR projection matrix (column-major) and a depth map size. */
export function intrinsicsFromProjection(proj, width, height) {
  // m00 = 2*fx/width, m11 = 2*fy/height for a standard GL projection
  const m00 = proj[0], m11 = proj[5];
  const fx = (m00 * width) / 2;
  const fy = (m11 * height) / 2;
  const cx = width / 2;
  const cy = height / 2;
  return { fx, fy, cx, cy };
}
