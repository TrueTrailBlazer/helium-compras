// --- Store reativo único de Compras & Planejamento ---
import { STORAGE_KEYS, readStorage, writeStorage, readJson, writeJson } from '../core/storage.js';
import { parseBRL, sanitizeColor, makeId, validateColumnOrder } from '../core/utils.js';
import { showToast } from '../ui/toast.js';
import {
  MIN_COL_WIDTH_PX,
  COLUMN_DEFS,
  DEFAULT_COL_ORDER,
  CUSTOM_COL_TYPES,
  DATE_FORMATS,
  HORIZON_OPTIONS,
  VIEW_MODES,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
  DEFAULT_CATEGORIES,
  SEED_ITEMS,
} from './constants.js';

const VALID_HORIZONS = new Set(HORIZON_OPTIONS.map((h) => h.value));

export function sanitizeHorizon(val) {
  return VALID_HORIZONS.has(val) ? val : 'goal';
}

function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const itemText = String(raw.item || '').trim();
  if (!itemText) return null;
  const normalized = {
    id: String(raw.id || makeId()),
    priority: String(raw.priority || '').trim(),
    horizon: sanitizeHorizon(raw.horizon),
    item: itemText,
    value: parseBRL(raw.value),
    category: String(raw.category || '').trim(),
    status: String(raw.status || '').trim(),
    targetDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.targetDate || '')) ? String(raw.targetDate) : '',
    link: String(raw.link || '').trim(),
    notes: String(raw.notes || '').trim(),
  };
  if (typeof raw.prevStatus === 'string') normalized.prevStatus = raw.prevStatus;
  if (typeof raw.deletedAt === 'string') normalized.deletedAt = raw.deletedAt;
  if (raw.custom && typeof raw.custom === 'object' && !Array.isArray(raw.custom)) {
    normalized.custom = { ...raw.custom };
  }
  return normalized;
}

function loadCategories() {
  const parsed = readJson(STORAGE_KEYS.comprasCategories, null);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed
      .filter((c) => c && typeof c.name === 'string' && c.name.trim())
      .map((c) => ({ name: c.name.trim(), color: sanitizeColor(c.color) }));
  }
  return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
}

export function isStandaloneComprasApp() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.location) &&
    /^https?:$/i.test(window.location.protocol)
  );
}

function loadItems() {
  const parsed = readJson(STORAGE_KEYS.comprasItems, null);
  if (Array.isArray(parsed)) {
    return parsed.map(normalizeItem).filter(Boolean);
  }
  if (isStandaloneComprasApp()) {
    return [];
  }
  const seeded = SEED_ITEMS.map((it) => ({ ...it }));
  writeJson(STORAGE_KEYS.comprasItems, seeded);
  return seeded;
}

function loadTrash() {
  const parsed = readJson(STORAGE_KEYS.comprasTrash, null);
  if (Array.isArray(parsed)) {
    return parsed.map(normalizeItem).filter(Boolean);
  }
  return [];
}

function loadCustomCols() {
  const parsed = readJson(STORAGE_KEYS.comprasCustomCols, null);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((c) => c && typeof c.id === 'string' && typeof c.label === 'string' && c.label.trim())
    .map((c) => ({
      id: c.id,
      label: c.label.trim(),
      type: CUSTOM_COL_TYPES[c.type] ? c.type : 'text',
    }));
}

function loadColLabels() {
  const parsed = readJson(STORAGE_KEYS.comprasColLabels, null);
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function loadDateFormat() {
  const raw = readStorage(STORAGE_KEYS.comprasDateFormat, 'long');
  return DATE_FORMATS.some((f) => f.id === raw) ? raw : 'long';
}

function loadViewMode() {
  const raw = readStorage(STORAGE_KEYS.comprasViewMode, '');
  if (VIEW_MODES.includes(raw)) return raw;
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 720) {
    return 'board';
  }
  return 'table';
}

function cleanWidthsObject(raw, validKeys) {
  if (!raw || typeof raw !== 'object') return {};
  const validSet = new Set(validKeys);
  const clean = {};
  Object.keys(raw).forEach((k) => {
    if (!validSet.has(k)) return;
    const w = Number(raw[k]);
    if (Number.isFinite(w) && w >= MIN_COL_WIDTH_PX && w <= 1200) {
      clean[k] = Math.round(w);
    }
  });
  return clean;
}

// --- Estado único ---
export const state = {
  categories: loadCategories(),
  items: loadItems(),
  trash: loadTrash(),
  colLabels: loadColLabels(),
  customCols: loadCustomCols(),
  dateFormat: loadDateFormat(),
  viewMode: loadViewMode(),
  columnOrder: [],
  columnWidths: {},
  activeTab: 'pending', // 'pending' | 'bought' | 'trash'
  filterState: { search: '', priority: '', horizon: '', category: '', status: '' },
  sortState: { key: null, dir: 'asc' },
};

function getValidColKeys() {
  return [...DEFAULT_COL_ORDER, ...state.customCols.map((c) => c.id)];
}

state.columnOrder = validateColumnOrder(
  readJson(STORAGE_KEYS.comprasColOrder, null),
  getValidColKeys()
);
state.columnWidths = cleanWidthsObject(
  readJson(STORAGE_KEYS.comprasColWidths, null),
  getValidColKeys()
);

// --- Pub/Sub ---
const subscribers = new Set();

export function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function notify() {
  const stats = getStats();
  window.dispatchEvent(
    new CustomEvent('compras:updated', {
      detail: {
        nowCount: stats.nowCount,
        pendingCount: stats.pendingCount,
        pendingSum: stats.pendingSum,
        totalCount: state.items.length,
      },
    })
  );
  subscribers.forEach((fn) => fn());
}

// --- Controle de versão local e hook de sincronização ---
let suppressMutationHook = false;
const mutationListeners = new Set();

export function onLocalMutation(fn) {
  mutationListeners.add(fn);
  return () => mutationListeners.delete(fn);
}

export function getLocalUpdatedAt() {
  const val = Number(readStorage(STORAGE_KEYS.comprasUpdatedAt, '0'));
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function markLocalMutation() {
  if (suppressMutationHook) return;
  const prev = getLocalUpdatedAt();
  const now = Math.max(Date.now(), prev + 1);
  writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(now));
  mutationListeners.forEach((fn) => fn(now));
}

const hasDataOrLinked = () =>
  state.items.length > 0 ||
  state.trash.length > 0 ||
  Boolean(readStorage(STORAGE_KEYS.comprasSyncedVaultId, ''));

// --- Persistência interna ---
const persistItems = () => {
  writeJson(STORAGE_KEYS.comprasItems, state.items);
  markLocalMutation();
};
const persistTrash = () => {
  writeJson(STORAGE_KEYS.comprasTrash, state.trash);
  markLocalMutation();
};
const persistCategories = () => {
  writeJson(STORAGE_KEYS.comprasCategories, state.categories);
  markLocalMutation();
};
const persistColOrder = () => {
  writeJson(STORAGE_KEYS.comprasColOrder, state.columnOrder);
  markLocalMutation();
};
const persistColWidths = () => {
  writeJson(STORAGE_KEYS.comprasColWidths, state.columnWidths);
  if (hasDataOrLinked()) markLocalMutation();
};
const persistColLabels = () => {
  writeJson(STORAGE_KEYS.comprasColLabels, state.colLabels);
  markLocalMutation();
};
const persistCustomCols = () => {
  writeJson(STORAGE_KEYS.comprasCustomCols, state.customCols);
  markLocalMutation();
};
const persistDateFormat = () => {
  writeStorage(STORAGE_KEYS.comprasDateFormat, state.dateFormat);
  markLocalMutation();
};
const persistViewMode = () => {
  writeStorage(STORAGE_KEYS.comprasViewMode, state.viewMode);
  if (hasDataOrLinked()) markLocalMutation();
};

// --- Seletores / Helpers de leitura ---
export function getPriorityMeta(value) {
  return PRIORITY_OPTIONS.find((p) => p.value === value) || null;
}

export function getHorizonMeta(value) {
  return HORIZON_OPTIONS.find((h) => h.value === value) || HORIZON_OPTIONS[HORIZON_OPTIONS.length - 1];
}

export function getStatusMeta(value) {
  return STATUS_OPTIONS.find((s) => s.value === value) || null;
}

export function getCategoryMeta(name) {
  return state.categories.find((c) => c.name === name) || null;
}

export function getColumnDef(key) {
  if (COLUMN_DEFS[key]) {
    return {
      ...COLUMN_DEFS[key],
      label: state.colLabels[key] || COLUMN_DEFS[key].label,
      isCustom: false,
    };
  }
  const custom = state.customCols.find((c) => c.id === key);
  if (custom) {
    return {
      key: custom.id,
      label: custom.label,
      type: custom.type,
      width: '12%',
      sortable: true,
      align: custom.type === 'number' || custom.type === 'currency' ? 'right' : 'left',
      isCustom: true,
    };
  }
  return null;
}

export function getTabSource() {
  if (state.activeTab === 'bought') return state.items.filter((it) => it.status === 'Comprado');
  if (state.activeTab === 'trash') return state.trash;
  return state.items.filter((it) => it.status !== 'Comprado');
}

function matchesFilter(filterVal, itemVal) {
  if (!filterVal || (Array.isArray(filterVal) && filterVal.length === 0)) return true;
  if (Array.isArray(filterVal)) {
    return filterVal.some((v) => (v === '__none__' ? !itemVal : itemVal === v));
  }
  return filterVal === '__none__' ? !itemVal : itemVal === filterVal;
}

export function isFilterValueSelected(field, value) {
  const cur = state.filterState[field];
  if (Array.isArray(cur)) return cur.includes(value);
  return cur === value;
}

export function getActiveFilterCount() {
  const fields = ['priority', 'horizon', 'category'];
  if (state.activeTab !== 'bought') fields.push('status');
  return fields.reduce((acc, field) => {
    const val = state.filterState[field];
    if (Array.isArray(val)) return acc + val.length;
    return acc + (val ? 1 : 0);
  }, 0);
}

export function getFilteredItems() {
  const source = getTabSource();
  const query = state.filterState.search.trim().toLowerCase();
  const { priority: prio, horizon, category: cat, status } = state.filterState;

  const filtered = source.filter((it) => {
    if (query) {
      const customVals = it.custom ? Object.values(it.custom).join(' ') : '';
      const hLabel = getHorizonMeta(it.horizon).label;
      const hay = `${it.item} ${it.notes} ${it.link} ${it.category} ${it.priority} ${hLabel} ${it.status} ${customVals}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    if (!matchesFilter(prio, it.priority)) return false;
    if (!matchesFilter(horizon, it.horizon)) return false;
    if (!matchesFilter(cat, it.category)) return false;
    if (state.activeTab !== 'bought' && !matchesFilter(status, it.status)) return false;
    return true;
  });

  if (!state.sortState.key) return filtered;

  const dir = state.sortState.dir === 'asc' ? 1 : -1;
  const colDef = getColumnDef(state.sortState.key);
  return [...filtered].sort((a, b) => {
    if (colDef && colDef.isCustom) {
      const av = a.custom && a.custom[state.sortState.key] !== undefined ? a.custom[state.sortState.key] : '';
      const bv = b.custom && b.custom[state.sortState.key] !== undefined ? b.custom[state.sortState.key] : '';
      if (colDef.type === 'number' || colDef.type === 'currency') {
        return (parseBRL(av) - parseBRL(bv)) * dir;
      }
      return String(av).localeCompare(String(bv), 'pt-BR') * dir;
    }
    switch (state.sortState.key) {
      case 'priority': {
        const ra = getPriorityMeta(a.priority)?.rank ?? 99;
        const rb = getPriorityMeta(b.priority)?.rank ?? 99;
        return (ra - rb) * dir;
      }
      case 'horizon': {
        const ra = getHorizonMeta(a.horizon).rank;
        const rb = getHorizonMeta(b.horizon).rank;
        return (ra - rb) * dir;
      }
      case 'status': {
        const ra = getStatusMeta(a.status)?.rank ?? 99;
        const rb = getStatusMeta(b.status)?.rank ?? 99;
        return (ra - rb) * dir;
      }
      case 'value':
        return (a.value - b.value) * dir;
      case 'targetDate': {
        const da = a.targetDate || '9999-99-99';
        const db = b.targetDate || '9999-99-99';
        return da.localeCompare(db) * dir;
      }
      case 'item':
        return a.item.localeCompare(b.item, 'pt-BR') * dir;
      case 'category':
        return (a.category || '\uffff').localeCompare(b.category || '\uffff', 'pt-BR') * dir;
      default:
        return 0;
    }
  });
}

export function getStats(visibleItems = getFilteredItems()) {
  const pendingItems = state.items.filter((it) => it.status !== 'Comprado');
  const nowItems = pendingItems.filter((it) => it.horizon === 'now');
  const boughtItems = state.items.filter((it) => it.status === 'Comprado');
  const essentialPending = pendingItems.filter((it) => it.priority === 'Essencial');

  return {
    visibleCount: visibleItems.length,
    visibleSum: visibleItems.reduce((acc, it) => acc + it.value, 0),
    nowCount: nowItems.length,
    nowSum: nowItems.reduce((acc, it) => acc + it.value, 0),
    pendingCount: pendingItems.length,
    pendingSum: pendingItems.reduce((acc, it) => acc + it.value, 0),
    boughtCount: boughtItems.length,
    boughtSum: boughtItems.reduce((acc, it) => acc + it.value, 0),
    essentialCount: essentialPending.length,
    essentialSum: essentialPending.reduce((acc, it) => acc + it.value, 0),
    trashCount: state.trash.length,
  };
}

// --- Ações de Navegação / Filtros / Ordenação ---
export function setActiveTab(nextTab) {
  if (nextTab === state.activeTab) return;
  state.activeTab = nextTab;
  if (state.activeTab === 'bought') {
    if (Array.isArray(state.filterState.status)) {
      const next = state.filterState.status.filter((s) => s !== 'Comprado');
      state.filterState.status = next.length === 0 ? '' : next;
    } else if (state.filterState.status === 'Comprado') {
      state.filterState.status = '';
    }
  }
  notify();
}

export function setViewMode(mode) {
  if (!VIEW_MODES.includes(mode) || state.viewMode === mode) return;
  state.viewMode = mode;
  persistViewMode();
  notify();
}

export function setFilter(field, value) {
  state.filterState[field] = value;
  notify();
}

export function toggleFilterValue(field, value) {
  const cur = state.filterState[field];
  const list = Array.isArray(cur) ? [...cur] : cur ? [cur] : [];
  const idx = list.indexOf(value);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(value);
  }
  state.filterState[field] = list.length === 0 ? '' : list;
  notify();
}

export function clearFilters() {
  state.filterState = { search: '', priority: '', horizon: '', category: '', status: '' };
  notify();
}

export function toggleSort(key) {
  if (state.sortState.key === key) {
    if (state.sortState.dir === 'asc') {
      state.sortState.dir = 'desc';
    } else {
      state.sortState = { key: null, dir: 'asc' };
    }
  } else {
    state.sortState = { key, dir: 'asc' };
  }
  notify();
}

// --- Ações de Itens (com Desfazer no Toast) ---
export function updateItemField(item, field, value, isCustom = false) {
  if (isCustom) {
    if (!item.custom) item.custom = {};
    if (value !== (item.custom[field] ?? '')) {
      item.custom[field] = value;
      persistItems();
      notify();
      return true;
    }
    return false;
  }
  if (value !== item[field]) {
    item[field] = value;
    persistItems();
    notify();
    return true;
  }
  return false;
}

export function moveItemToBought(item) {
  if (item.status === 'Comprado') return;
  const previousStatus = item.status;
  item.prevStatus = previousStatus || 'Pesquisando / Cotando';
  item.status = 'Comprado';
  persistItems();
  notify();
  showToast('Movido para Comprados', {
    actionLabel: 'Desfazer',
    onAction: () => {
      item.status = previousStatus;
      delete item.prevStatus;
      persistItems();
      notify();
    },
  });
}

export function moveItemToPending(item, explicitStatus = undefined) {
  const wasStatus = item.status;
  const prevBackup = item.prevStatus;
  const nextStatus =
    explicitStatus !== undefined
      ? explicitStatus
      : item.prevStatus && item.prevStatus !== 'Comprado'
        ? item.prevStatus
        : 'Pesquisando / Cotando';
  item.status = nextStatus;
  delete item.prevStatus;
  persistItems();
  notify();
  showToast('Movido para A Comprar', {
    actionLabel: 'Desfazer',
    onAction: () => {
      item.status = wasStatus;
      if (prevBackup !== undefined) item.prevStatus = prevBackup;
      persistItems();
      notify();
    },
  });
}

export function moveItemToTrash(item) {
  const originalIdx = state.items.findIndex((it) => it.id === item.id);
  if (originalIdx === -1) return;
  const snapshot = { ...item };
  state.items.splice(originalIdx, 1);
  const trashed = { ...snapshot, deletedAt: new Date().toISOString() };
  state.trash.unshift(trashed);
  persistItems();
  persistTrash();
  notify();
  showToast('Movido para Excluídos', {
    actionLabel: 'Desfazer',
    onAction: () => {
      if (
        !state.trash.some((it) => it.id === trashed.id) ||
        state.items.some((it) => it.id === snapshot.id)
      ) {
        return;
      }
      state.trash = state.trash.filter((it) => it.id !== trashed.id);
      const insertAt = Math.min(originalIdx, state.items.length);
      state.items.splice(insertAt, 0, snapshot);
      persistTrash();
      persistItems();
      notify();
    },
  });
}

export function restoreFromTrash(item) {
  state.trash = state.trash.filter((it) => it.id !== item.id);
  const restored = { ...item };
  delete restored.deletedAt;
  state.items.push(restored);
  persistTrash();
  persistItems();
  notify();
  showToast('Item restaurado');
}

export function deletePermanently(item) {
  if (!window.confirm(`Excluir "${item.item}" permanentemente? Isso não pode ser desfeito.`)) {
    return;
  }
  state.trash = state.trash.filter((it) => it.id !== item.id);
  persistTrash();
  notify();
  showToast('Item excluído permanentemente');
}

export function emptyTrash() {
  if (state.trash.length === 0) return;
  if (!window.confirm(`Esvaziar permanentemente os ${state.trash.length} item(ns) excluído(s)?`)) {
    return;
  }
  state.trash = [];
  persistTrash();
  notify();
  showToast('Excluídos esvaziados');
}

export function setItemHorizon(item, nextHorizon) {
  const safe = sanitizeHorizon(nextHorizon);
  if (item.horizon === safe) return false;
  item.horizon = safe;
  persistItems();
  notify();
  return true;
}

export function quickAddItem(rawName, horizon = 'now') {
  const cleanName = String(rawName || '').trim();
  if (!cleanName) return null;
  const safeHorizon = sanitizeHorizon(horizon);
  const created = {
    id: makeId(),
    priority: 'Importante',
    horizon: safeHorizon,
    item: cleanName,
    value: 0,
    category: '',
    status: 'Pesquisando / Cotando',
    targetDate: '',
    link: '',
    notes: '',
  };
  state.items.unshift(created);
  persistItems();
  notify();
  showToast(`Adicionado em ${getHorizonMeta(safeHorizon).label}`, {
    actionLabel: 'Desfazer',
    onAction: () => {
      if (!state.items.some((it) => it.id === created.id)) return;
      state.items = state.items.filter((it) => it.id !== created.id);
      persistItems();
      notify();
    },
  });
  return created;
}

export function saveItem(payload, editingItemId = null) {
  if (editingItemId) {
    const idx = state.items.findIndex((it) => it.id === editingItemId);
    if (idx === -1) return;
    const existing = state.items[idx];
    const previousStatus = existing.status;
    const wasBought = previousStatus === 'Comprado';
    const willBeBought = payload.status === 'Comprado';
    const nextItem = {
      ...existing,
      ...payload,
      horizon: sanitizeHorizon(payload.horizon ?? existing.horizon),
    };
    if (!wasBought && willBeBought) {
      nextItem.prevStatus = previousStatus || 'Pesquisando / Cotando';
    } else if (wasBought && !willBeBought) {
      delete nextItem.prevStatus;
    }
    state.items[idx] = nextItem;
    persistItems();
    notify();
    if (!wasBought && willBeBought) {
      showToast('Movido para Comprados');
    } else if (wasBought && !willBeBought) {
      showToast('Movido para A Comprar');
    } else {
      showToast('Item atualizado');
    }
    return;
  }
  state.items.push({
    id: makeId(),
    ...payload,
    horizon: sanitizeHorizon(payload.horizon),
  });
  persistItems();
  notify();
  showToast(payload.status === 'Comprado' ? 'Adicionado em Comprados' : 'Item adicionado');
}

// --- Ações de Colunas ---
export function reorderColumn(fromKey, toKey, insertAfter) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const fromIdx = state.columnOrder.indexOf(fromKey);
  if (fromIdx === -1) return;

  const next = [...state.columnOrder];
  const [moved] = next.splice(fromIdx, 1);
  let toIdx = next.indexOf(toKey);
  if (toIdx === -1) return;
  if (insertAfter) toIdx += 1;
  next.splice(toIdx, 0, moved);

  state.columnOrder = next;
  persistColOrder();
  notify();
}

export function saveColumnWidthsState() {
  persistColWidths();
}

export function resetColumnWidths() {
  state.columnWidths = {};
  persistColWidths();
  notify();
  showToast('Larguras das colunas restauradas');
}

export function resetLayout() {
  state.columnOrder = getValidColKeys();
  state.columnWidths = {};
  persistColOrder();
  persistColWidths();
  notify();
  showToast('Ordem e larguras restauradas');
}

export function renameColumn(key, nextLabel) {
  const def = getColumnDef(key);
  if (!def) return false;
  const clean = nextLabel.trim();
  if (!clean || clean === def.label) return false;

  if (def.isCustom) {
    const custom = state.customCols.find((c) => c.id === key);
    if (custom) {
      custom.label = clean;
      persistCustomCols();
    }
  } else {
    state.colLabels[key] = clean;
    persistColLabels();
  }
  notify();
  showToast('Título atualizado');
  return true;
}

export function addCustomColumn(label, type) {
  const clean = label.trim();
  if (!clean) return false;
  const id = makeId('col');
  const safeType = CUSTOM_COL_TYPES[type] ? type : 'text';
  state.customCols.push({ id, label: clean, type: safeType });
  state.columnOrder.push(id);
  state.columnWidths = {};
  persistCustomCols();
  persistColOrder();
  persistColWidths();
  notify();
  showToast(`Coluna "${clean}" criada`);
  return true;
}

export function removeCustomColumn(key) {
  const def = getColumnDef(key);
  if (!def || !def.isCustom) return false;
  if (!window.confirm(`Remover a coluna "${def.label}"?`)) return false;
  state.customCols = state.customCols.filter((c) => c.id !== key);
  state.columnOrder = state.columnOrder.filter((k) => k !== key);
  delete state.columnWidths[key];
  if (state.sortState.key === key) state.sortState = { key: null, dir: 'asc' };
  persistCustomCols();
  persistColOrder();
  persistColWidths();
  notify();
  showToast('Coluna removida');
  return true;
}

// --- Ações de Categorias ---
function ensureCategoryExists(name, preferredColor = 'gray') {
  const clean = (name || '').trim();
  if (!clean) return;
  if (!state.categories.some((c) => c.name === clean)) {
    state.categories.push({ name: clean, color: sanitizeColor(preferredColor) });
    persistCategories();
  }
}

export function addCategory(name, color) {
  const clean = name.trim();
  if (!clean) return { ok: false };
  if (state.categories.some((c) => c.name === clean)) {
    showToast('Já existe uma categoria com esse nome');
    return { ok: false };
  }
  state.categories.push({ name: clean, color: sanitizeColor(color) });
  persistCategories();
  notify();
  showToast(`Categoria "${clean}" criada`);
  return { ok: true };
}

export function renameCategory(index, nextNameRaw) {
  const cat = state.categories[index];
  if (!cat) return false;
  const nextName = nextNameRaw.trim();
  if (!nextName || nextName === cat.name) return false;
  if (state.categories.some((c, i) => i !== index && c.name === nextName)) {
    showToast('Já existe uma categoria com esse nome');
    return false;
  }
  const oldName = cat.name;
  cat.name = nextName;
  state.items.forEach((it) => {
    if (it.category === oldName) it.category = nextName;
  });
  state.trash.forEach((it) => {
    if (it.category === oldName) it.category = nextName;
  });
  if (Array.isArray(state.filterState.category)) {
    state.filterState.category = state.filterState.category.map((c) =>
      c === oldName ? nextName : c
    );
  } else if (state.filterState.category === oldName) {
    state.filterState.category = nextName;
  }
  persistCategories();
  persistItems();
  persistTrash();
  notify();
  showToast('Categoria renomeada');
  return { oldName, newName: nextName };
}

export function recolorCategory(index, color) {
  const cat = state.categories[index];
  if (!cat) return;
  cat.color = sanitizeColor(color);
  persistCategories();
  notify();
}

export function removeCategory(index) {
  const cat = state.categories[index];
  if (!cat) return false;
  if (!window.confirm(`Excluir a categoria "${cat.name}"?`)) return false;
  const removed = cat.name;
  state.categories.splice(index, 1);
  state.items.forEach((it) => {
    if (it.category === removed) it.category = '';
  });
  state.trash.forEach((it) => {
    if (it.category === removed) it.category = '';
  });
  if (Array.isArray(state.filterState.category)) {
    const next = state.filterState.category.filter((c) => c !== removed);
    state.filterState.category = next.length === 0 ? '' : next;
  } else if (state.filterState.category === removed) {
    state.filterState.category = '';
  }
  persistCategories();
  persistItems();
  persistTrash();
  notify();
  showToast('Categoria removida');
  return removed;
}

export function setDateFormat(formatId) {
  if (!DATE_FORMATS.some((f) => f.id === formatId)) return;
  state.dateFormat = formatId;
  persistDateFormat();
  notify();
  showToast('Formato de data atualizado');
}

// --- Snapshot para Backup JSON v4 e Sincronização ---
const VALID_THEMES = new Set(['default', 'oled', 'midnight', 'cinema']);

export function getSyncSnapshot() {
  const snapshot = {
    version: 4,
    viewMode: state.viewMode,
    categories: state.categories,
    colLabels: state.colLabels,
    customCols: state.customCols,
    dateFormat: state.dateFormat,
    columnOrder: state.columnOrder,
    columnWidths: state.columnWidths,
    items: state.items,
    trash: state.trash,
  };
  const storedTheme = readStorage(STORAGE_KEYS.theme, '');
  if (!isStandaloneComprasApp()) {
    snapshot.theme = storedTheme || 'default';
  } else if (storedTheme) {
    snapshot.theme = storedTheme;
  }
  return snapshot;
}

function applyParsedData(parsed, nextItems, nextTrash) {
  if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
    state.categories = parsed.categories
      .filter((c) => c && typeof c.name === 'string' && c.name.trim())
      .map((c) => ({ name: c.name.trim(), color: sanitizeColor(c.color) }));
    persistCategories();
  }

  if (parsed.colLabels && typeof parsed.colLabels === 'object' && !Array.isArray(parsed.colLabels)) {
    const cleanLabels = {};
    Object.entries(parsed.colLabels).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) cleanLabels[k] = v.trim();
    });
    state.colLabels = cleanLabels;
  } else {
    state.colLabels = {};
  }
  persistColLabels();

  if (Array.isArray(parsed.customCols)) {
    state.customCols = parsed.customCols
      .filter((c) => c && typeof c.id === 'string' && typeof c.label === 'string' && c.label.trim())
      .map((c) => ({
        id: c.id,
        label: c.label.trim(),
        type: CUSTOM_COL_TYPES[c.type] ? c.type : 'text',
      }));
  } else {
    state.customCols = [];
  }
  persistCustomCols();

  if (DATE_FORMATS.some((f) => f.id === parsed.dateFormat)) {
    state.dateFormat = parsed.dateFormat;
    persistDateFormat();
  }

  if (VIEW_MODES.includes(parsed.viewMode)) {
    state.viewMode = parsed.viewMode;
    persistViewMode();
  }

  state.columnOrder = validateColumnOrder(
    Array.isArray(parsed.columnOrder) ? parsed.columnOrder : state.columnOrder,
    getValidColKeys()
  );
  persistColOrder();

  if (state.sortState.key && !getColumnDef(state.sortState.key)) {
    state.sortState = { key: null, dir: 'asc' };
  }

  state.columnWidths = cleanWidthsObject(parsed.columnWidths, getValidColKeys());
  persistColWidths();

  state.items = nextItems;
  state.trash = nextTrash;
  [...state.items, ...state.trash].forEach((it) => {
    if (it.category) ensureCategoryExists(it.category, 'gray');
  });
  if (state.filterState.category) {
    if (Array.isArray(state.filterState.category)) {
      const next = state.filterState.category.filter(
        (c) => c === '__none__' || state.categories.some((cat) => cat.name === c)
      );
      state.filterState.category = next.length === 0 ? '' : next;
    } else if (
      state.filterState.category !== '__none__' &&
      !state.categories.some((c) => c.name === state.filterState.category)
    ) {
      state.filterState.category = '';
    }
  }
  persistItems();
  persistTrash();
}

export function applySyncSnapshot(parsed, remoteUpdatedAtMs) {
  if (!parsed || typeof parsed !== 'object') return false;
  const rawItems = Array.isArray(parsed.items) ? parsed.items : null;
  if (!rawItems) return false;
  const nextItems = rawItems.map(normalizeItem).filter(Boolean);
  const nextTrash = Array.isArray(parsed.trash)
    ? parsed.trash.map(normalizeItem).filter(Boolean)
    : [];

  if (
    (state.items.length > 0 || state.trash.length > 0) &&
    nextItems.length === 0 &&
    nextTrash.length === 0
  ) {
    writeJson(STORAGE_KEYS.comprasSafetyBackup, {
      savedAt: Date.now(),
      snapshot: getSyncSnapshot(),
    });
  }

  suppressMutationHook = true;
  try {
    applyParsedData(parsed, nextItems, nextTrash);
    if (Number.isFinite(remoteUpdatedAtMs) && remoteUpdatedAtMs > 0) {
      writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(Math.round(remoteUpdatedAtMs)));
    }
    const shouldApplyTheme =
      !isStandaloneComprasApp() || Boolean(readStorage(STORAGE_KEYS.theme, ''));
    if (shouldApplyTheme && typeof parsed.theme === 'string' && VALID_THEMES.has(parsed.theme)) {
      writeStorage(STORAGE_KEYS.theme, parsed.theme);
      window.dispatchEvent(
        new CustomEvent('helium:theme-external', { detail: { theme: parsed.theme } })
      );
    }
  } finally {
    suppressMutationHook = false;
  }
  notify();
  return true;
}

export function mergeRemoteAndLocalSnapshots(remotePayload, remoteUpdatedAtMs) {
  const safeRemote = remotePayload && typeof remotePayload === 'object' ? remotePayload : {};
  const remoteItems = Array.isArray(safeRemote.items)
    ? safeRemote.items.map(normalizeItem).filter(Boolean)
    : [];
  const remoteTrash = Array.isArray(safeRemote.trash)
    ? safeRemote.trash.map(normalizeItem).filter(Boolean)
    : [];

  const remoteItemIds = new Set(remoteItems.map((it) => it.id));
  const remoteTrashIds = new Set(remoteTrash.map((it) => it.id));

  const mergedItems = [...remoteItems];
  state.items.forEach((it) => {
    if (!remoteItemIds.has(it.id) && !remoteTrashIds.has(it.id)) {
      mergedItems.push(it);
    }
  });

  const mergedItemIds = new Set(mergedItems.map((it) => it.id));
  const mergedTrash = [...remoteTrash];
  state.trash.forEach((it) => {
    if (!mergedItemIds.has(it.id) && !remoteTrashIds.has(it.id)) {
      mergedTrash.push(it);
    }
  });

  const remoteCats = Array.isArray(safeRemote.categories)
    ? safeRemote.categories
        .filter((c) => c && typeof c.name === 'string' && c.name.trim())
        .map((c) => ({ name: c.name.trim(), color: sanitizeColor(c.color) }))
    : [];
  const catNames = new Set(remoteCats.map((c) => c.name));
  const mergedCats = [...remoteCats];
  state.categories.forEach((c) => {
    if (!catNames.has(c.name)) {
      mergedCats.push({ name: c.name, color: sanitizeColor(c.color) });
      catNames.add(c.name);
    }
  });

  const mergedPayload = {
    ...safeRemote,
    categories: mergedCats.length > 0 ? mergedCats : state.categories,
  };

  suppressMutationHook = true;
  try {
    applyParsedData(mergedPayload, mergedItems, mergedTrash);
    const nextTs = Math.max(getLocalUpdatedAt(), Number(remoteUpdatedAtMs) || 0);
    if (nextTs > 0) {
      writeStorage(STORAGE_KEYS.comprasUpdatedAt, String(Math.round(nextTs)));
    }
    const shouldApplyTheme =
      !isStandaloneComprasApp() || Boolean(readStorage(STORAGE_KEYS.theme, ''));
    if (
      shouldApplyTheme &&
      typeof safeRemote.theme === 'string' &&
      VALID_THEMES.has(safeRemote.theme)
    ) {
      writeStorage(STORAGE_KEYS.theme, safeRemote.theme);
      window.dispatchEvent(
        new CustomEvent('helium:theme-external', { detail: { theme: safeRemote.theme } })
      );
    }
  } finally {
    suppressMutationHook = false;
  }
  notify();

  return mergedItems.length !== remoteItems.length || mergedTrash.length !== remoteTrash.length;
}

export async function tryLocalRecovery() {
  if (typeof window === 'undefined' || window.location?.protocol !== 'chrome-extension:') {
    return false;
  }
  if (state.items.length > 0 || state.trash.length > 0) {
    return false;
  }
  if (readStorage(STORAGE_KEYS.comprasLocalRecovered, '')) {
    return false;
  }
  try {
    const res = await fetch('./local-recovery.json', { cache: 'no-store' });
    if (!res || !res.ok) return false;
    const data = await res.json();
    if (!data || typeof data !== 'object' || !Array.isArray(data.items) || data.items.length === 0) {
      return false;
    }
    const ok = applySyncSnapshot(data, Date.now());
    if (ok) {
      writeStorage(STORAGE_KEYS.comprasLocalRecovered, '1');
      showToast('Lista recuperada com sucesso');
    }
    return ok;
  } catch {
    return false;
  }
}

export function exportBackup() {
  const payload = {
    ...getSyncSnapshot(),
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `compras-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Backup exportado');
}

export async function importBackupFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rawItems = Array.isArray(parsed) ? parsed : parsed.items;
    if (!Array.isArray(rawItems)) throw new Error('Formato inválido');

    const nextItems = rawItems.map(normalizeItem).filter(Boolean);
    const nextTrash = Array.isArray(parsed.trash)
      ? parsed.trash.map(normalizeItem).filter(Boolean)
      : [];
    const confirmMsg = nextTrash.length
      ? `Importar ${nextItems.length} item(ns) e ${nextTrash.length} excluído(s) substituindo a lista atual?`
      : `Importar ${nextItems.length} item(ns) e substituir a lista atual?`;

    if (!window.confirm(confirmMsg)) return;

    suppressMutationHook = true;
    try {
      applyParsedData(parsed, nextItems, nextTrash);
    } finally {
      suppressMutationHook = false;
    }
    markLocalMutation();
    notify();
    showToast(`${nextItems.length} item(ns) importado(s)`);
  } catch {
    showToast('Arquivo JSON inválido');
  }
}
