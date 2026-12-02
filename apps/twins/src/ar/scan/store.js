// Persist a reconstructed apartment (mesh, nav, reference) in IndexedDB.

const DB_NAME = 'alice-ar-apartment';
const DB_VERSION = 1;
const STORE = 'scans';
export const SCAN_KEY = 'default';

function openDb() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('IndexedDB fehlt in diesem Browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function saveApartment(record, key = SCAN_KEY) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.objectStore(STORE).put(record, key);
  });
}

export async function loadApartment(key = SCAN_KEY) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function hasApartment(key = SCAN_KEY) {
  try { return !!(await loadApartment(key)); } catch (e) { return false; }
}

export function packRecord({ mesh, nav, reference, yaw, meta }) {
  return {
    version: 1,
    savedAt: Date.now(),
    mesh: mesh ? {
      positions: mesh.positions,
      indices: mesh.indices,
      triangles: mesh.triangles,
    } : null,
    nav: nav ? {
      origin: nav.origin,
      cell: nav.cell,
      gx: nav.gx,
      gz: nav.gz,
      walk: nav.walk,
      floorY: nav.floorY,
      seats: nav.seats,
    } : null,
    reference: reference ? { x: reference.x, y: reference.y, z: reference.z } : null,
    yaw: yaw || 0,
    meta: meta || {},
  };
}
