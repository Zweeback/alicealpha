// Build a 2D walk grid, furniture blockers, and seat-height patches from a room mesh.

const SEAT_LO = 0.38;
const SEAT_HI = 0.52;
const FURN_LO = 0.18;
const FURN_HI = 1.15;
const WALK_NY = 0.65;

function addToMap(map, key, val) {
  let a = map.get(key);
  if (!a) { a = []; map.set(key, a); }
  a.push(val);
}

/**
 * @param {{ positions: ArrayLike<number>, indices: ArrayLike<number> }} mesh
 * @param {{ cell?: number }} opts
 */
export function buildNav(mesh, opts = {}) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const cell = opts.cell || 0.1;
  const ntri = (idx.length / 3) | 0;
  if (!ntri) {
    return { origin: [0, 0], cell, gx: 1, gz: 1, walk: new Uint8Array([0]), floorY: 0, seats: [], blockers: 0, walkable: 0 };
  }

  // floor height: median Y of nearly-horizontal triangles near the lowest cluster
  const flats = [];
  for (let t = 0; t < ntri; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
    const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
    const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const nyn = ny / len;
    const ymin = Math.min(ay, by, cy);
    const ymax = Math.max(ay, by, cy);
    const ymid = (ay + by + cy) / 3;
    flats.push({ a, b, c, ax, ay, az, bx, by, bz, cx, cy, cz, nyn, ymin, ymax, ymid, area: len * 0.5 });
  }

  const lowHoriz = flats.filter((f) => f.nyn > WALK_NY);
  let floorY = 0;
  if (lowHoriz.length) {
    // pick the 2 cm height band with the most horizontal area (the actual floor,
    // not a stray lower shell from the TSDF).
    const bins = new Map();
    for (const f of lowHoriz) {
      const b = Math.round(f.ymid / 0.02);
      const rec = bins.get(b) || { area: 0, ys: [] };
      rec.area += f.area;
      rec.ys.push(f.ymid);
      bins.set(b, rec);
    }
    let bestArea = 0;
    for (const rec of bins.values()) if (rec.area > bestArea) bestArea = rec.area;
    let best = null, bestMid = Infinity;
    for (const rec of bins.values()) {
      if (rec.area < bestArea * 0.5) continue;
      const mid = rec.ys.reduce((s, y) => s + y, 0) / rec.ys.length;
      if (mid < bestMid) { best = rec; bestMid = mid; }
    }
    const ys = best.ys.sort((a, b) => a - b);
    floorY = ys[ys.length >> 1];
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], z = pos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) minX = maxX = minZ = maxZ = 0;
  // pad one cell
  minX -= cell; minZ -= cell; maxX += cell; maxZ += cell;
  const gx = Math.max(2, Math.ceil((maxX - minX) / cell));
  const gz = Math.max(2, Math.ceil((maxZ - minZ) / cell));
  const walk = new Uint8Array(gx * gz); // 0 blocked, 1 walkable
  const occ = new Uint8Array(gx * gz);  // furniture occupancy
  const seatW = new Float32Array(gx * gz);

  const put = (x, z, fn) => {
    const ix = Math.floor((x - minX) / cell);
    const iz = Math.floor((z - minZ) / cell);
    if (ix < 0 || iz < 0 || ix >= gx || iz >= gz) return;
    fn(ix + iz * gx, ix, iz);
  };

  // rasterize triangles into the grid (coarse sampling of barycentric points)
  for (const f of flats) {
    const samples = 4;
    for (let i = 0; i <= samples; i++) {
      for (let j = 0; i + j <= samples; j++) {
        const s = i / samples, t = j / samples, u = 1 - s - t;
        const x = f.ax * u + f.bx * s + f.cx * t;
        const y = f.ay * u + f.by * s + f.cy * t;
        const z = f.az * u + f.bz * s + f.cz * t;
        if (f.nyn > WALK_NY && Math.abs(y - floorY) < 0.14) {
          put(x, z, (id) => { walk[id] = 1; });
        }
        if (y > floorY + FURN_LO && y < floorY + FURN_HI && f.nyn < 0.55) {
          put(x, z, (id) => { occ[id] = 1; });
        }
        if (f.nyn > WALK_NY && y >= floorY + SEAT_LO && y <= floorY + SEAT_HI) {
          put(x, z, (id) => { seatW[id] += f.area; });
        }
      }
    }
  }

  // shrink fat TSDF furniture by one cell so corridors stay open, then block walking
  const occ2 = new Uint8Array(occ);
  for (let iz = 1; iz < gz - 1; iz++) {
    for (let ix = 1; ix < gx - 1; ix++) {
      const id = ix + iz * gx;
      if (!occ[id]) continue;
      let n = 0;
      if (!occ[id - 1]) n++;
      if (!occ[id + 1]) n++;
      if (!occ[id - gx]) n++;
      if (!occ[id + gx]) n++;
      if (n >= 2) occ2[id] = 0;
    }
  }
  let blockers = 0, walkable = 0;
  for (let i = 0; i < walk.length; i++) {
    if (occ2[i]) { walk[i] = 0; blockers++; }
    else if (walk[i]) walkable++;
  }

  // cluster seat cells into patches
  const seen = new Uint8Array(gx * gz);
  const seats = [];
  const neigh = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let iz = 0; iz < gz; iz++) {
    for (let ix = 0; ix < gx; ix++) {
      const start = ix + iz * gx;
      if (seen[start] || seatW[start] <= 0) continue;
      const stack = [start];
      seen[start] = 1;
      let sx = 0, sz = 0, n = 0;
      while (stack.length) {
        const id = stack.pop();
        const cx = id % gx, cz = (id / gx) | 0;
        sx += cx; sz += cz; n++;
        for (const [dx, dz] of neigh) {
          const nx = cx + dx, nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= gx || nz >= gz) continue;
          const nid = nx + nz * gx;
          if (seen[nid] || seatW[nid] <= 0) continue;
          seen[nid] = 1;
          stack.push(nid);
        }
      }
      if (n < 12) continue; // ignore tiny blobs (TSDF wall-top noise), < ~0.12 m2
      const mx = minX + ((sx / n) + 0.5) * cell;
      const mz = minZ + ((sz / n) + 0.5) * cell;
      seats.push({ x: mx, y: floorY + 0.44, z: mz, cells: n });
    }
  }

  return {
    origin: [minX, minZ],
    cell,
    gx,
    gz,
    walk,
    floorY,
    seats,
    blockers,
    walkable,
  };
}

export function isWalkable(nav, x, z) {
  const ix = Math.floor((x - nav.origin[0]) / nav.cell);
  const iz = Math.floor((z - nav.origin[1]) / nav.cell);
  if (ix < 0 || iz < 0 || ix >= nav.gx || iz >= nav.gz) return false;
  return nav.walk[ix + iz * nav.gx] === 1;
}

export function snap(nav, x, z) {
  if (isWalkable(nav, x, z)) return { x, z, y: nav.floorY, ok: true };
  let best = null, bestD = Infinity;
  for (let iz = 0; iz < nav.gz; iz++) {
    for (let ix = 0; ix < nav.gx; ix++) {
      if (!nav.walk[ix + iz * nav.gx]) continue;
      const px = nav.origin[0] + (ix + 0.5) * nav.cell;
      const pz = nav.origin[1] + (iz + 0.5) * nav.cell;
      const d = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d < bestD) { bestD = d; best = { x: px, z: pz, y: nav.floorY, ok: true }; }
    }
  }
  return best || { x, z, y: nav.floorY, ok: false };
}

function cellOf(nav, x, z) {
  return [
    Math.floor((x - nav.origin[0]) / nav.cell),
    Math.floor((z - nav.origin[1]) / nav.cell),
  ];
}

/** A* on the walk grid. Returns world-space waypoints (including start/goal) or null. */
export function findPath(nav, ax, az, bx, bz) {
  const a = snap(nav, ax, az);
  const b = snap(nav, bx, bz);
  if (!a.ok || !b.ok) return null;
  const [sx, sz] = cellOf(nav, a.x, a.z);
  const [gx, gz] = cellOf(nav, b.x, b.z);
  const key = (x, z) => x + z * nav.gx;
  const open = [[0, sx, sz]];
  const came = new Map();
  const gScore = new Map([[key(sx, sz), 0]]);
  const neigh = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let found = false;
  let guard = 0;
  const cap = nav.gx * nav.gz * 4;
  while (open.length && guard++ < cap) {
    open.sort((p, q) => p[0] - q[0]);
    const [, x, z] = open.shift();
    if (x === gx && z === gz) { found = true; break; }
    const g0 = gScore.get(key(x, z));
    for (const [dx, dz] of neigh) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= nav.gx || nz >= nav.gz) continue;
      if (!nav.walk[nx + nz * nav.gx]) continue;
      if (dx && dz) {
        if (!nav.walk[x + dx + z * nav.gx] || !nav.walk[x + (z + dz) * nav.gx]) continue;
      }
      const step = dx && dz ? 1.414 : 1;
      const g = g0 + step;
      const k = key(nx, nz);
      if (gScore.has(k) && g >= gScore.get(k)) continue;
      gScore.set(k, g);
      came.set(k, key(x, z));
      const h = Math.hypot(gx - nx, gz - nz);
      open.push([g + h, nx, nz]);
    }
  }
  if (!found) return null;
  const cells = [];
  let k = key(gx, gz);
  while (k !== undefined) {
    const cx = k % nav.gx, cz = (k / nav.gx) | 0;
    cells.push([cx, cz]);
    if (k === key(sx, sz)) break;
    k = came.get(k);
  }
  cells.reverse();
  const pts = cells.map(([cx, cz]) => ({
    x: nav.origin[0] + (cx + 0.5) * nav.cell,
    y: nav.floorY,
    z: nav.origin[1] + (cz + 0.5) * nav.cell,
  }));
  pts[0] = { x: a.x, y: nav.floorY, z: a.z };
  pts[pts.length - 1] = { x: b.x, y: nav.floorY, z: b.z };
  return pts;
}

export function randomWalkable(nav, rnd) {
  if (typeof rnd !== 'function') throw new Error('randomWalkable needs a rng');
  const candidates = [];
  for (let i = 0; i < nav.walk.length; i++) if (nav.walk[i]) candidates.push(i);
  if (!candidates.length) return null;
  const id = candidates[Math.floor(rnd() * candidates.length)];
  const ix = id % nav.gx, iz = (id / nav.gx) | 0;
  return {
    x: nav.origin[0] + (ix + 0.5) * nav.cell,
    y: nav.floorY,
    z: nav.origin[1] + (iz + 0.5) * nav.cell,
  };
}

export function pointAtDistance(nav, fromX, fromZ, towardX, towardZ, dist) {
  const dx = fromX - towardX, dz = fromZ - towardZ;
  const d = Math.hypot(dx, dz) || 1;
  const gx = towardX + dx / d * dist;
  const gz = towardZ + dz / d * dist;
  return snap(nav, gx, gz);
}

export function pathClearsBox(path, box) {
  if (!path || path.length < 2) return true;
  const { minx, maxx, minz, maxz } = box;
  for (const p of path) {
    if (p.x >= minx && p.x <= maxx && p.z >= minz && p.z <= maxz) return false;
  }
  return true;
}
