const DB_NAME = 'kilo-db';
const DB_VERSION = 1;
const STORES = ['exercises', 'setups', 'splits', 'sessions', 'activeSession', 'meta'];

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('exercises')) {
        db.createObjectStore('exercises', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('setups')) {
        db.createObjectStore('setups', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('splits')) {
        db.createObjectStore('splits', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('sessions')) {
        db.createObjectStore('sessions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('activeSession')) {
        db.createObjectStore('activeSession', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

export async function getAll(storeName) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const res = await reqToPromise(tx.objectStore(storeName).getAll());
  return res || [];
}

export async function getOne(storeName, key) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  return await reqToPromise(tx.objectStore(storeName).get(key));
}

export async function putOne(storeName, value) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await txDone(tx);
  return value;
}

export async function putMany(storeName, values) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const item of values) {
    store.put(item);
  }
  await txDone(tx);
}

export async function deleteOne(storeName, key) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await txDone(tx);
}

export async function clearAllStores() {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const name of STORES) {
    tx.objectStore(name).clear();
  }
  await txDone(tx);
}

export async function exportAllData() {
  const [exercises, setups, splits, sessions, activeList, metaList] = await Promise.all([
    getAll('exercises'),
    getAll('setups'),
    getAll('splits'),
    getAll('sessions'),
    getAll('activeSession'),
    getAll('meta')
  ]);
  return {
    app: 'Kilo',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: {
      exercises,
      setups,
      splits,
      sessions,
      activeSession: activeList.find((x) => x.id === 'current') || null,
      meta: metaList.find((x) => x.id === 'settings') || null
    }
  };
}

export function validateBackupPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid backup file: expected JSON object.');
  }
  const data = payload.data;
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid backup file: missing "data" section.');
  }
  for (const key of ['exercises', 'setups', 'splits', 'sessions']) {
    if (!Array.isArray(data[key])) {
      throw new Error(`Invalid backup file: "${key}" must be an array.`);
    }
  }
  for (const ex of data.exercises) {
    if (!ex || typeof ex.id !== 'string' || typeof ex.name !== 'string') {
      throw new Error('Invalid backup file: malformed exercise entry.');
    }
  }
  for (const sp of data.splits) {
    if (!sp || typeof sp.id !== 'string' || !Array.isArray(sp.days)) {
      throw new Error('Invalid backup file: malformed split entry.');
    }
  }
  for (const sess of data.sessions) {
    if (!sess || typeof sess.id !== 'string' || !Array.isArray(sess.entries)) {
      throw new Error('Invalid backup file: malformed session entry.');
    }
  }
  return {
    exercisesCount: data.exercises.length,
    setupsCount: data.setups.length,
    splitsCount: data.splits.length,
    sessionsCount: data.sessions.length,
    realSessionsCount: data.sessions.filter((s) => !s.isBaseline).length,
    exportedAt: payload.exportedAt || null
  };
}

export async function importAllData(payload) {
  validateBackupPayload(payload);
  const { exercises, setups, splits, sessions, activeSession, meta } = payload.data;
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const name of STORES) {
    tx.objectStore(name).clear();
  }
  for (const item of exercises) tx.objectStore('exercises').put(item);
  for (const item of setups) tx.objectStore('setups').put(item);
  for (const item of splits) tx.objectStore('splits').put(item);
  for (const item of sessions) tx.objectStore('sessions').put(item);
  if (activeSession && activeSession.id === 'current') {
    tx.objectStore('activeSession').put(activeSession);
  }
  if (meta) {
    tx.objectStore('meta').put({ ...meta, id: 'settings' });
  }
  await txDone(tx);
}

export async function estimateStorageBytes() {
  try {
    const payload = await exportAllData();
    const jsonBytes = new Blob([JSON.stringify(payload)]).size;
    let browserUsage = null;
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      browserUsage = typeof est.usage === 'number' ? est.usage : null;
    }
    return { dataBytes: jsonBytes, browserUsage };
  } catch {
    return { dataBytes: 0, browserUsage: null };
  }
}

export async function requestPersistentStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const persisted = await navigator.storage.persisted();
      if (!persisted) {
        return await navigator.storage.persist();
      }
      return true;
    }
  } catch {
    // Ignore unsupported browsers
  }
  return false;
}
