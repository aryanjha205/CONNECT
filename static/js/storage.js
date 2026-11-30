/**
 * CONNECT OS — IndexedDB Offline Storage & Sync Queue
 */
const DB_NAME = "connect_os_idb";
const DB_VERSION = 1;
const STORES = ["meta", "preferences", "files", "notes", "events", "syncQueue"];

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      STORES.forEach((name) => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "key" });
        }
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function idbSet(storeName, key, value) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put({ key, value, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function idbGet(storeName, key) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbGetAll(storeName) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result || []).map((r) => r.value));
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function idbDelete(storeName, key) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function idbClearAll() {
  try {
    const db = await openDB();
    await Promise.all(
      STORES.map(
        (s) =>
          new Promise((resolve) => {
            const tx = db.transaction(s, "readwrite");
            tx.objectStore(s).clear();
            tx.oncomplete = resolve;
            tx.onerror = resolve;
          })
      )
    );
    return true;
  } catch {
    return false;
  }
}

export async function enqueueOfflineOp(op) {
  const key = `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await idbSet("syncQueue", key, { key, ...op });
}

export async function getOfflineQueue() {
  return idbGetAll("syncQueue");
}

export async function removeOfflineOp(key) {
  return idbDelete("syncQueue", key);
}
