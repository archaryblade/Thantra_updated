const DOOM_SEEN_LS_KEY = 'thantra_easter_egg_seen_v1';
const DOOM_IDB_NAME = 'thantra_doom_lock_db';
const DOOM_IDB_STORE = 'flags';
const DOOM_IDB_KEY = 'easter_egg_seen';

function readCookieLock(): boolean {
  try {
    if (typeof document === 'undefined' || !document.cookie) return false;
    return document.cookie.split(';').some((part) => part.trim() === `${DOOM_SEEN_LS_KEY}=1`);
  } catch {
    return false;
  }
}

function writeCookieLock(): void {
  try {
    if (typeof document === 'undefined') return;
    document.cookie = `${DOOM_SEEN_LS_KEY}=1; max-age=315360000; path=/; SameSite=Lax`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

export function isDoomEasterEggDisabledClient(): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(DOOM_SEEN_LS_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore storage read errors
  }
  return readCookieLock();
}

export function markDoomEasterEggSeenClient(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DOOM_SEEN_LS_KEY, '1');
    }
  } catch {
    // Ignore storage write errors
  }
  writeCookieLock();

  try {
    if (typeof indexedDB === 'undefined') return;
    const req = indexedDB.open(DOOM_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DOOM_IDB_STORE)) {
        db.createObjectStore(DOOM_IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(DOOM_IDB_STORE, 'readwrite');
        tx.objectStore(DOOM_IDB_STORE).put(true, DOOM_IDB_KEY);
        tx.oncomplete = () => db.close();
      } catch {
        // Ignore IDB tx errors
      }
    };
  } catch {
    // Ignore IDB availability errors
  }
}

export function hydrateDoomEasterEggIdbLock(onLocked: () => void): void {
  if (isDoomEasterEggDisabledClient()) {
    onLocked();
    return;
  }
  try {
    if (typeof indexedDB === 'undefined') return;
    const req = indexedDB.open(DOOM_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DOOM_IDB_STORE)) {
        db.createObjectStore(DOOM_IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(DOOM_IDB_STORE, 'readonly');
        const getReq = tx.objectStore(DOOM_IDB_STORE).get(DOOM_IDB_KEY);
        getReq.onsuccess = () => {
          if (getReq.result === true) {
            markDoomEasterEggSeenClient();
            onLocked();
          }
          db.close();
        };
        getReq.onerror = () => db.close();
      } catch {
        // Ignore IDB read errors
      }
    };
  } catch {
    // Ignore IDB errors
  }
}
