// --- Motor de Sincronização Local-First + Realtime (Supabase REST + Phoenix WS) ---
import { STORAGE_KEYS, readStorage, writeStorage, removeStorage } from './storage.js';
import { makeId } from './utils.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './syncConfig.js';
import {
  state,
  onLocalMutation,
  getLocalUpdatedAt,
  getSyncSnapshot,
  applySyncSnapshot,
  mergeRemoteAndLocalSnapshots,
} from '../compras/store.js';

const KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const DEBOUNCE_MS = 600;
const HEARTBEAT_MS = 25000;
const RECONNECT_DELAYS = [1500, 3000, 6000, 12000];

let ws = null;
let wsHeartbeatTimer = null;
let wsReconnectTimer = null;
let wsReconnectAttempt = 0;
let wsJoined = false;
let wsMsgRef = 1;
let activeCreds = null;
let activeDeviceId = '';

let pushTimer = null;
let inFlight = false;
let pendingRerun = false;
let hasPendingPush = false;
let initialized = false;

let syncStatus = {
  status: 'off', // 'off' | 'syncing' | 'synced' | 'offline' | 'error'
  lastSyncedAt: 0,
  message: '',
};

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveSyncCredentials(rawKey) {
  const clean = String(rawKey || '').trim();
  if (!clean) return null;
  const [vaultId, authHash, chanHash] = await Promise.all([
    sha256Hex(`helium-compras-vault-v1:${clean}`),
    sha256Hex(`helium-compras-auth-v1:${clean}`),
    sha256Hex(`helium-compras-chan-v1:${clean}`),
  ]);
  return {
    vaultId,
    authHash,
    channelTopic: `realtime:compras-${chanHash.slice(0, 28)}`,
  };
}

export function generateSyncKey() {
  const random = new Uint8Array(12);
  globalThis.crypto.getRandomValues(random);
  const chars = Array.from(random, (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]);
  return `compras-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function getSavedSyncKey() {
  return readStorage(STORAGE_KEYS.comprasSyncKey, '').trim();
}

export function getSyncStatus() {
  return { ...syncStatus };
}

function hasSyncedWithVault(vaultId) {
  return Boolean(vaultId) && readStorage(STORAGE_KEYS.comprasSyncedVaultId, '') === vaultId;
}

function markSyncedWithVault(vaultId) {
  if (vaultId) {
    writeStorage(STORAGE_KEYS.comprasSyncedVaultId, vaultId);
  }
}

function setSyncStatus(next) {
  syncStatus = { ...syncStatus, ...next };
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('compras:sync-status', { detail: { ...syncStatus } }));
  }
}

function getDeviceId() {
  if (activeDeviceId) return activeDeviceId;
  let id = readStorage(STORAGE_KEYS.comprasDeviceId, '');
  if (!id) {
    id = makeId('dev');
    writeStorage(STORAGE_KEYS.comprasDeviceId, id);
  }
  activeDeviceId = id;
  return id;
}

function getRestHeaders(creds, extra = {}) {
  return {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    'x-vault-id': creds.vaultId,
    'x-sync-hash': creds.authHash,
    ...extra,
  };
}

async function pullVault(creds) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/compras_vaults?select=payload,updated_at`, {
    method: 'GET',
    headers: getRestHeaders(creds),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Erro ao ler nuvem (${res.status})`);
  }
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

async function pushVault(creds, payload, updatedAtMs) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/compras_vaults?on_conflict=vault_id`, {
    method: 'POST',
    headers: getRestHeaders(creds, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify({
      vault_id: creds.vaultId,
      auth_hash: creds.authHash,
      payload,
      updated_at: new Date(updatedAtMs).toISOString(),
    }),
  });
  if (!res.ok) {
    throw new Error(`Erro ao salvar na nuvem (${res.status})`);
  }
}

// --- WebSocket Realtime (Phoenix v1.0.0) ---
function clearWsTimers() {
  if (wsHeartbeatTimer) {
    clearInterval(wsHeartbeatTimer);
    wsHeartbeatTimer = null;
  }
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer);
    wsReconnectTimer = null;
  }
}

function closeRealtime() {
  clearWsTimers();
  wsJoined = false;
  if (ws) {
    const current = ws;
    ws = null;
    try {
      current.onopen = null;
      current.onmessage = null;
      current.onclose = null;
      current.onerror = null;
      current.close();
    } catch {}
  }
}

function sendBroadcastUpdate(updatedAtMs) {
  if (!ws || !wsJoined || !activeCreds || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(
      JSON.stringify({
        topic: activeCreds.channelTopic,
        event: 'broadcast',
        ref: String(++wsMsgRef),
        join_ref: '1',
        payload: {
          type: 'broadcast',
          event: 'vault_updated',
          payload: {
            updatedAt: updatedAtMs,
            deviceId: getDeviceId(),
          },
        },
      })
    );
  } catch {}
}

function scheduleReconnect() {
  if (!activeCreds || !getSavedSyncKey()) return;
  if (wsReconnectTimer) return;
  const delay = RECONNECT_DELAYS[Math.min(wsReconnectAttempt, RECONNECT_DELAYS.length - 1)];
  wsReconnectAttempt += 1;
  wsReconnectTimer = setTimeout(() => {
    wsReconnectTimer = null;
    if (activeCreds && getSavedSyncKey()) {
      connectRealtime(activeCreds);
    }
  }, delay);
}

function connectRealtime(creds) {
  closeRealtime();
  if (!creds || typeof WebSocket === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const wsHost = SUPABASE_URL.replace(/^https?:\/\//i, '');
  const wsUrl = `wss://${wsHost}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_PUBLISHABLE_KEY)}&vsn=1.0.0`;

  let socket;
  try {
    socket = new WebSocket(wsUrl);
  } catch {
    scheduleReconnect();
    return;
  }
  ws = socket;

  socket.onopen = () => {
    if (ws !== socket) return;
    wsReconnectAttempt = 0;
    socket.send(
      JSON.stringify({
        topic: creds.channelTopic,
        event: 'phx_join',
        ref: String(++wsMsgRef),
        join_ref: '1',
        payload: {
          config: {
            broadcast: { ack: false, self: false },
            presence: { enabled: false },
            private: false,
          },
        },
      })
    );
    wsHeartbeatTimer = setInterval(() => {
      if (ws === socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            topic: 'phoenix',
            event: 'heartbeat',
            ref: String(++wsMsgRef),
            payload: {},
          })
        );
      }
    }, HEARTBEAT_MS);
  };

  socket.onmessage = (event) => {
    if (ws !== socket) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.event === 'phx_reply' && msg.topic === creds.channelTopic && msg.payload?.status === 'ok') {
      wsJoined = true;
      return;
    }
    if (
      msg.event === 'broadcast' &&
      msg.topic === creds.channelTopic &&
      msg.payload?.event === 'vault_updated' &&
      msg.payload?.payload?.deviceId !== getDeviceId()
    ) {
      reconcileSync();
    }
  };

  socket.onclose = () => {
    if (ws !== socket) return;
    wsJoined = false;
    clearWsTimers();
    ws = null;
    scheduleReconnect();
  };

  socket.onerror = () => {
    // onclose cuidará da reconexão com backoff
  };
}

// --- Reconciliação Local ↔ Nuvem ---
async function reconcileSync({ forcePush = false } = {}) {
  const key = getSavedSyncKey();
  if (!key) {
    activeCreds = null;
    closeRealtime();
    setSyncStatus({ status: 'off', message: '' });
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSyncStatus({ status: 'offline', message: 'Sem conexão — alterações ficam salvas neste aparelho.' });
    return;
  }

  if (inFlight) {
    pendingRerun = true;
    return;
  }

  inFlight = true;
  setSyncStatus({ status: 'syncing', message: 'Sincronizando...' });

  try {
    if (!activeCreds) {
      activeCreds = await deriveSyncCredentials(key);
    }
    const creds = activeCreds;
    const rows = await pullVault(creds);
    const localHasItems = state.items.length > 0 || state.trash.length > 0;
    const alreadyLinked = hasSyncedWithVault(creds.vaultId);

    if (rows.length === 0) {
      if (localHasItems) {
        const pushAt = Math.max(getLocalUpdatedAt(), Date.now());
        writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(pushAt));
        await pushVault(creds, getSyncSnapshot(), pushAt);
        sendBroadcastUpdate(pushAt);
        markSyncedWithVault(creds.vaultId);
      }
      hasPendingPush = false;
      setSyncStatus({ status: 'synced', lastSyncedAt: Date.now(), message: '' });
    } else {
      const row = rows[0];
      const remoteMs = Date.parse(row.updated_at) || 0;
      const localMs = getLocalUpdatedAt();
      const remoteItemsLen = Array.isArray(row.payload?.items) ? row.payload.items.length : 0;
      const remoteTrashLen = Array.isArray(row.payload?.trash) ? row.payload.trash.length : 0;
      const remoteHasItems = remoteItemsLen > 0 || remoteTrashLen > 0;

      if (!alreadyLinked) {
        if (remoteHasItems && !localHasItems) {
          applySyncSnapshot(row.payload, remoteMs);
          markSyncedWithVault(creds.vaultId);
        } else if (!remoteHasItems && localHasItems) {
          const pushAt = Math.max(localMs, remoteMs + 1, Date.now());
          writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(pushAt));
          await pushVault(creds, getSyncSnapshot(), pushAt);
          sendBroadcastUpdate(pushAt);
          markSyncedWithVault(creds.vaultId);
        } else if (remoteHasItems && localHasItems) {
          const needsPush = mergeRemoteAndLocalSnapshots(row.payload, remoteMs);
          if (needsPush) {
            const pushAt = Math.max(getLocalUpdatedAt(), remoteMs + 1, Date.now());
            writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(pushAt));
            await pushVault(creds, getSyncSnapshot(), pushAt);
            sendBroadcastUpdate(pushAt);
          }
          markSyncedWithVault(creds.vaultId);
        }
      } else if (!forcePush && !hasPendingPush && remoteHasItems && !localHasItems) {
        applySyncSnapshot(row.payload, remoteMs);
      } else if (forcePush || (hasPendingPush && localMs > remoteMs)) {
        const pushAt = Math.max(localMs, remoteMs + 1, Date.now());
        writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(pushAt));
        await pushVault(creds, getSyncSnapshot(), pushAt);
        sendBroadcastUpdate(pushAt);
      } else if (remoteMs > localMs) {
        applySyncSnapshot(row.payload, remoteMs);
      } else if (localMs > remoteMs && localHasItems) {
        await pushVault(creds, getSyncSnapshot(), localMs);
        sendBroadcastUpdate(localMs);
      }
      hasPendingPush = false;
      setSyncStatus({ status: 'synced', lastSyncedAt: Date.now(), message: '' });
    }
  } catch (err) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    setSyncStatus({
      status: offline ? 'offline' : 'error',
      message: offline
        ? 'Sem conexão — alterações ficam salvas neste aparelho.'
        : (err && err.message) || 'Falha ao sincronizar.',
    });
  } finally {
    inFlight = false;
    if (pendingRerun) {
      pendingRerun = false;
      reconcileSync();
    }
  }
}

function schedulePush() {
  if (!getSavedSyncKey()) return;
  hasPendingPush = true;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    reconcileSync();
  }, DEBOUNCE_MS);
}

export async function setSyncKeyAndConnect(rawKey) {
  const clean = String(rawKey || '').trim();
  if (clean.length < 6) {
    throw new Error('Use uma chave com pelo menos 6 caracteres.');
  }
  writeStorage(STORAGE_KEYS.comprasSyncKey, clean);
  activeCreds = await deriveSyncCredentials(clean);
  wsReconnectAttempt = 0;
  connectRealtime(activeCreds);
  await reconcileSync();
}

export function disconnectSync() {
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  hasPendingPush = false;
  removeStorage(STORAGE_KEYS.comprasSyncKey);
  removeStorage(STORAGE_KEYS.comprasSyncedVaultId);
  activeCreds = null;
  closeRealtime();
  setSyncStatus({ status: 'off', lastSyncedAt: 0, message: '' });
}

export async function syncNow() {
  if (!getSavedSyncKey()) return;
  if (activeCreds && (!ws || ws.readyState === WebSocket.CLOSED)) {
    wsReconnectAttempt = 0;
    connectRealtime(activeCreds);
  }
  await reconcileSync();
}

export function initSync() {
  if (initialized) return;
  initialized = true;

  onLocalMutation(() => schedulePush());

  window.addEventListener('online', () => {
    if (getSavedSyncKey()) {
      if (activeCreds && (!ws || ws.readyState === WebSocket.CLOSED)) {
        wsReconnectAttempt = 0;
        connectRealtime(activeCreds);
      }
      reconcileSync();
    }
  });

  window.addEventListener('offline', () => {
    if (getSavedSyncKey()) {
      setSyncStatus({
        status: 'offline',
        message: 'Sem conexão — alterações ficam salvas neste aparelho.',
      });
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getSavedSyncKey()) {
      if (activeCreds && (!ws || ws.readyState === WebSocket.CLOSED)) {
        wsReconnectAttempt = 0;
        connectRealtime(activeCreds);
      }
      reconcileSync();
    }
  });

  const savedKey = getSavedSyncKey();
  if (savedKey) {
    deriveSyncCredentials(savedKey)
      .then((creds) => {
        if (!creds || getSavedSyncKey() !== savedKey) return;
        activeCreds = creds;
        connectRealtime(creds);
        reconcileSync();
      })
      .catch(() => {
        setSyncStatus({ status: 'error', message: 'Falha ao iniciar criptografia da chave.' });
      });
  } else {
    setSyncStatus({ status: 'off', message: '' });
  }
}
