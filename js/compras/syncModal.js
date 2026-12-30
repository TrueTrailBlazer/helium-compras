// --- Modal de configuração da sincronização PC ↔ Celular ---
import { registerOverlay } from '../core/overlays.js';
import { showToast } from '../ui/toast.js';
import {
  generateSyncKey,
  getSavedSyncKey,
  getSyncStatus,
  setSyncKeyAndConnect,
  disconnectSync,
  syncNow,
} from '../core/sync.js';

function formatSyncTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function initSyncModal() {
  const backdrop = document.getElementById('sync-backdrop');
  const form = document.getElementById('sync-form');
  const closeBtn = document.getElementById('sync-modal-close');
  const triggerDot = document.getElementById('sync-status-dot');
  const triggerBtn = document.getElementById('btn-sync');

  const modalDot = document.getElementById('sync-modal-dot');
  const statusLabel = document.getElementById('sync-status-label');
  const statusSub = document.getElementById('sync-status-sub');

  const keyInput = document.getElementById('sync-key-input');
  const toggleVisBtn = document.getElementById('btn-sync-toggle-vis');
  const generateBtn = document.getElementById('btn-sync-generate');
  const copyBtn = document.getElementById('btn-sync-copy');

  const disconnectBtn = document.getElementById('btn-sync-disconnect');
  const syncNowBtn = document.getElementById('btn-sync-now');
  const saveBtn = document.getElementById('btn-sync-save');

  if (!backdrop || !form || !keyInput) {
    return { openSyncModal: () => {} };
  }

  function applyStatusUI(detail) {
    const info = detail || getSyncStatus();
    const hasKey = Boolean(getSavedSyncKey());
    const stateClass = info.status !== 'off' ? `is-${info.status}` : '';

    if (triggerDot) {
      triggerDot.className = `sync-status-dot${stateClass ? ` ${stateClass}` : ''}`;
    }
    if (modalDot) {
      modalDot.className = `sync-status-indicator${stateClass ? ` ${stateClass}` : ''}`;
    }

    if (triggerBtn) {
      if (info.status === 'synced') triggerBtn.title = 'Sincronizado em tempo real';
      else if (info.status === 'syncing') triggerBtn.title = 'Sincronizando...';
      else if (info.status === 'offline') triggerBtn.title = 'Offline — salvo localmente';
      else if (info.status === 'error') triggerBtn.title = `Erro de sync: ${info.message || ''}`;
      else triggerBtn.title = 'Sincronização PC e Celular (desconectado)';
    }

    if (statusLabel && statusSub) {
      if (info.status === 'synced') {
        statusLabel.textContent = 'Sincronizado em tempo real';
        const time = formatSyncTime(info.lastSyncedAt);
        statusSub.textContent = time
          ? `Última sincronização às ${time}.`
          : 'Conectado à nuvem.';
      } else if (info.status === 'syncing') {
        statusLabel.textContent = 'Sincronizando...';
        statusSub.textContent = 'Verificando alterações na nuvem.';
      } else if (info.status === 'offline') {
        statusLabel.textContent = 'Sem conexão (modo offline)';
        statusSub.textContent = info.message || 'Suas alterações serão enviadas quando voltar.';
      } else if (info.status === 'error') {
        statusLabel.textContent = 'Erro ao sincronizar';
        statusSub.textContent = info.message || 'Verifique sua conexão e tente novamente.';
      } else {
        statusLabel.textContent = 'Desconectado (apenas local)';
        statusSub.textContent = 'Configure uma chave secreta para sincronizar em tempo real.';
      }
    }

    if (disconnectBtn) disconnectBtn.hidden = !hasKey;
    if (syncNowBtn) syncNowBtn.hidden = !hasKey;
    if (saveBtn) saveBtn.textContent = hasKey ? 'Atualizar chave' : 'Conectar';
  }

  function openSyncModal() {
    keyInput.value = getSavedSyncKey();
    keyInput.type = 'password';
    if (toggleVisBtn) toggleVisBtn.textContent = 'Mostrar';
    applyStatusUI(getSyncStatus());
    backdrop.classList.add('open');
    setTimeout(() => keyInput.focus(), 20);
  }

  function closeSyncModal() {
    backdrop.classList.remove('open');
  }

  window.addEventListener('compras:sync-status', (e) => applyStatusUI(e.detail));

  if (closeBtn) closeBtn.addEventListener('click', closeSyncModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSyncModal();
  });

  if (toggleVisBtn) {
    toggleVisBtn.addEventListener('click', () => {
      const showing = keyInput.type === 'text';
      keyInput.type = showing ? 'password' : 'text';
      toggleVisBtn.textContent = showing ? 'Mostrar' : 'Ocultar';
    });
  }

  if (generateBtn) {
    generateBtn.addEventListener('click', () => {
      keyInput.value = generateSyncKey();
      keyInput.type = 'text';
      if (toggleVisBtn) toggleVisBtn.textContent = 'Ocultar';
      showToast('Nova chave gerada — clique em Conectar e copie para o outro aparelho');
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const val = keyInput.value.trim();
      if (!val) {
        showToast('Nenhuma chave para copiar');
        return;
      }
      try {
        await navigator.clipboard.writeText(val);
        showToast('Chave copiada');
      } catch {
        keyInput.type = 'text';
        keyInput.select();
        showToast('Selecione e copie a chave manualmente');
      }
    });
  }

  if (syncNowBtn) {
    syncNowBtn.addEventListener('click', async () => {
      await syncNow();
      const st = getSyncStatus();
      if (st.status === 'synced') showToast('Tudo sincronizado');
    });
  }

  if (disconnectBtn) {
    disconnectBtn.addEventListener('click', () => {
      if (!window.confirm('Desconectar a sincronização neste aparelho? Seus itens locais continuam salvos.')) {
        return;
      }
      disconnectSync();
      keyInput.value = '';
      showToast('Sincronização desconectada');
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawKey = keyInput.value.trim();
    if (!rawKey) return;
    if (saveBtn) saveBtn.disabled = true;
    try {
      await setSyncKeyAndConnect(rawKey);
      const st = getSyncStatus();
      if (st.status === 'synced') {
        showToast('Sincronização conectada');
        closeSyncModal();
      } else if (st.status === 'error') {
        showToast(st.message || 'Erro ao conectar');
      }
    } catch (err) {
      showToast((err && err.message) || 'Chave inválida');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });

  registerOverlay(() => backdrop.classList.contains('open'), closeSyncModal);
  applyStatusUI(getSyncStatus());

  return { openSyncModal };
}
