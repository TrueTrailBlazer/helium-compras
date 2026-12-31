// --- Chaves centralizadas de armazenamento ---
export const STORAGE_KEYS = {
  theme: 'helium_newtab_theme',
  homeLayout: 'helium_newtab_layout_v1',
  wallpaperUrlLegacy: 'helium_newtab_wallpaper',
  wallpaperName: 'helium_newtab_wallpaper_name',
  letterboxdDirect: 'lb_direct',
  shortcuts: 'helium_newtab_shortcuts',
  weatherCity: 'helium_newtab_weather_city',
  weatherCachePrefix: 'helium_weather_cache_v2_',
  comprasItems: 'helium_compras_items_v1',
  comprasCategories: 'helium_compras_categories_v1',
  comprasTrash: 'helium_compras_trash_v1',
  comprasColOrder: 'helium_compras_col_order_v1',
  comprasColWidths: 'helium_compras_col_widths_v1',
  comprasColLabels: 'helium_compras_col_labels_v1',
  comprasCustomCols: 'helium_compras_custom_cols_v1',
  comprasDateFormat: 'helium_compras_date_format_v1',
  comprasViewMode: 'helium_compras_view_mode_v1',
  comprasSyncKey: 'helium_compras_sync_key_v1',
  comprasUpdatedAt: 'helium_compras_updated_at_v1',
  comprasDeviceId: 'helium_compras_device_id_v1',
  comprasSyncedVaultId: 'helium_compras_synced_vault_v1',
  comprasSafetyBackup: 'helium_compras_safety_backup_v1',
  comprasLocalRecovered: 'helium_compras_local_recovered_v1',
};

export function readStorage(key, fallback = '') {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

export function readJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// --- IndexedDB para papel de parede local em alta resolução ---
const WP_DB_NAME = 'helium_newtab_media';
const WP_STORE_NAME = 'kv';
const WP_BLOB_KEY = 'wallpaper_blob';

function openWallpaperDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(WP_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(WP_STORE_NAME)) {
        req.result.createObjectStore(WP_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWallpaperBlob(blob) {
  const db = await openWallpaperDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WP_STORE_NAME, 'readwrite');
    tx.objectStore(WP_STORE_NAME).put(blob, WP_BLOB_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('Transação abortada'));
    };
  });
}

export async function loadWallpaperBlob() {
  const db = await openWallpaperDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WP_STORE_NAME, 'readonly');
    const req = tx.objectStore(WP_STORE_NAME).get(WP_BLOB_KEY);
    let result = null;
    req.onsuccess = () => {
      result = req.result || null;
    };
    tx.oncomplete = () => {
      db.close();
      resolve(result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || req.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('Transação abortada'));
    };
  });
}

export async function clearWallpaperBlob() {
  const db = await openWallpaperDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WP_STORE_NAME, 'readwrite');
    tx.objectStore(WP_STORE_NAME).delete(WP_BLOB_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('Transação abortada'));
    };
  });
}
