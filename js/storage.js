/**
 * JobMail — Storage Layer
 * - IndexedDB: Persists uploaded PDF CV binary data (Blob/ArrayBuffer) locally in the user's browser.
 * - LocalStorage: Persists non-sensitive settings (Google Client ID, max CV size, send activity log).
 * - Never stores OAuth access tokens or client secrets.
 */

import { APP_CONFIG } from './config.js';

/**
 * Open (and upgrade if needed) the JobMail IndexedDB database.
 * @returns {Promise<IDBDatabase>}
 */
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(APP_CONFIG.idbName, APP_CONFIG.idbVersion);

    request.onupgradeneeded = (event) => {
      const db = /** @type {IDBOpenDBRequest} */ (event.target).result;
      if (!db.objectStoreNames.contains(APP_CONFIG.idbCvStore)) {
        db.createObjectStore(APP_CONFIG.idbCvStore, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open IndexedDB for CV storage.'));
  });
}

/**
 * Save a validated PDF File into IndexedDB as an ArrayBuffer with metadata.
 * Storing an ArrayBuffer guarantees reliable persistence across all browsers (including Safari/WebKit).
 * @param {File} file
 * @returns {Promise<{ id: string, filename: string, size: number, type: string, uploadedAt: number, buffer: ArrayBuffer }>}
 */
export async function saveCvToIndexedDb(file) {
  const buffer = await file.arrayBuffer();
  const record = {
    id: APP_CONFIG.idbCvKey,
    filename: file.name,
    size: file.size,
    type: file.type || 'application/pdf',
    uploadedAt: Date.now(),
    buffer,
  };

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_CONFIG.idbCvStore, 'readwrite');
    const store = tx.objectStore(APP_CONFIG.idbCvStore);
    const putRequest = store.put(record);

    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || putRequest.error || new Error('Failed to save CV to IndexedDB.'));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('IndexedDB transaction aborted while saving CV.'));
    };
  });
}

/**
 * Load the stored CV record from IndexedDB.
 * Returns null if no CV has been uploaded yet.
 * @returns {Promise<{ id: string, filename: string, size: number, type: string, uploadedAt: number, buffer: ArrayBuffer } | null>}
 */
export async function loadCvFromIndexedDb() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_CONFIG.idbCvStore, 'readonly');
    const store = tx.objectStore(APP_CONFIG.idbCvStore);
    const getRequest = store.get(APP_CONFIG.idbCvKey);

    getRequest.onsuccess = () => {
      const record = getRequest.result || null;
      db.close();
      if (!record || !(record.buffer instanceof ArrayBuffer) || record.buffer.byteLength === 0) {
        resolve(null);
        return;
      }
      resolve(record);
    };

    getRequest.onerror = () => {
      db.close();
      reject(getRequest.error || new Error('Failed to load CV from IndexedDB.'));
    };
  });
}

/**
 * Remove the stored CV from IndexedDB.
 * @returns {Promise<void>}
 */
export async function deleteCvFromIndexedDb() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_CONFIG.idbCvStore, 'readwrite');
    const store = tx.objectStore(APP_CONFIG.idbCvStore);
    store.delete(APP_CONFIG.idbCvKey);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to remove CV from IndexedDB.'));
    };
  });
}

/**
 * Load the bundled default resume PDF from the local assets/ folder.
 * Validates the %PDF- header so corrupted or missing assets fail cleanly.
 * @returns {Promise<{ id: string, filename: string, size: number, type: string, uploadedAt: number | null, source: 'asset', buffer: ArrayBuffer } | null>}
 */
export async function loadDefaultCvFromAssets() {
  const asset = APP_CONFIG.defaultCvAsset;
  if (!asset || !asset.path) return null;

  try {
    const response = await fetch(asset.path, { cache: 'no-cache' });
    if (!response.ok) return null;

    const buffer = await response.arrayBuffer();
    if (!buffer || buffer.byteLength < 5) return null;

    const header = new Uint8Array(buffer, 0, 5);
    const isPdf =
      header[0] === 0x25 && // %
      header[1] === 0x50 && // P
      header[2] === 0x44 && // D
      header[3] === 0x46 && // F
      header[4] === 0x2d; // -

    if (!isPdf) return null;

    return {
      id: 'bundled_default_cv',
      filename: asset.filename,
      size: buffer.byteLength,
      type: 'application/pdf',
      uploadedAt: null,
      source: 'asset',
      buffer,
    };
  } catch {
    return null;
  }
}

/**
 * Check whether the user explicitly removed the bundled default asset CV.
 * @returns {boolean}
 */
export function isDefaultCvDismissed() {
  try {
    return localStorage.getItem(APP_CONFIG.storageKeys.defaultCvDismissed) === 'true';
  } catch {
    return false;
  }
}

/**
 * Persist whether the bundled default asset CV is dismissed.
 * @param {boolean} dismissed
 */
export function setDefaultCvDismissed(dismissed) {
  try {
    if (dismissed) {
      localStorage.setItem(APP_CONFIG.storageKeys.defaultCvDismissed, 'true');
    } else {
      localStorage.removeItem(APP_CONFIG.storageKeys.defaultCvDismissed);
    }
  } catch {
    // Ignore storage errors
  }
}

/* ==========================================================================
   LocalStorage — Non-Sensitive Settings & Activity History
   ========================================================================== */

/**
 * Read saved Google OAuth Client ID from LocalStorage.
 * @returns {string}
 */
export function getSavedClientId() {
  try {
    return (localStorage.getItem(APP_CONFIG.storageKeys.clientId) || '').trim();
  } catch {
    return '';
  }
}

/**
 * Save or clear the Google OAuth Client ID in LocalStorage.
 * @param {string} clientId
 */
export function setSavedClientId(clientId) {
  try {
    const clean = String(clientId || '').trim();
    if (clean) {
      localStorage.setItem(APP_CONFIG.storageKeys.clientId, clean);
    } else {
      localStorage.removeItem(APP_CONFIG.storageKeys.clientId);
    }
  } catch {
    // Storage quota or restricted browsing context
  }
}

/**
 * Read configured max CV file size in MB.
 * @returns {number}
 */
export function getMaxCvSizeMb() {
  try {
    const raw = Number(localStorage.getItem(APP_CONFIG.storageKeys.maxCvSizeMb));
    if (APP_CONFIG.allowedMaxCvSizeOptionsMb.includes(raw)) {
      return raw;
    }
  } catch {
    // Fallback to default
  }
  return APP_CONFIG.defaultMaxCvSizeMb;
}

/**
 * Persist configured max CV file size in MB.
 * @param {number} sizeMb
 */
export function setMaxCvSizeMb(sizeMb) {
  const parsed = Number(sizeMb);
  if (!APP_CONFIG.allowedMaxCvSizeOptionsMb.includes(parsed)) return;
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.maxCvSizeMb, String(parsed));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Load recent send activity history from LocalStorage.
 * @returns {Array<{ id: string, recipient: string, timestamp: number, status: 'success' | 'failed', attachmentFilename: string, gmailMessageId?: string, errorMessage?: string }>}
 */
export function loadActivityHistory() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.activityHistory);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.recipient === 'string' &&
          typeof item.timestamp === 'number' &&
          (item.status === 'success' || item.status === 'failed')
      )
      .slice(0, APP_CONFIG.maxHistoryItems);
  } catch {
    return [];
  }
}

/**
 * Append a new send attempt record to LocalStorage history (newest first, capped).
 * @param {{ recipient: string, status: 'success' | 'failed', attachmentFilename: string, gmailMessageId?: string, errorMessage?: string }} entry
 */
export function appendActivityEntry(entry) {
  const history = loadActivityHistory();
  const nextEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    recipient: String(entry.recipient || ''),
    timestamp: Date.now(),
    status: entry.status === 'success' ? 'success' : 'failed',
    attachmentFilename: String(entry.attachmentFilename || ''),
    gmailMessageId: entry.gmailMessageId ? String(entry.gmailMessageId) : undefined,
    errorMessage: entry.errorMessage ? String(entry.errorMessage) : undefined,
  };

  const updated = [nextEntry, ...history].slice(0, APP_CONFIG.maxHistoryItems);
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.activityHistory, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

/**
 * Clear all send activity history from LocalStorage.
 */
export function clearActivityHistory() {
  try {
    localStorage.removeItem(APP_CONFIG.storageKeys.activityHistory);
  } catch {
    // Ignore storage errors
  }
}
