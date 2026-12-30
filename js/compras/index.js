// --- Inicialização e binding de UI de Compras & Planejamento ---
import { isAnyOverlayOpen } from '../core/overlays.js';
import { formatBRL } from '../core/utils.js';
import { openPopover, closePopover, addPopoverOption } from '../ui/popover.js';
import { HORIZON_OPTIONS } from './constants.js';
import {
  state,
  subscribe,
  getHorizonMeta,
  getFilteredItems,
  getStats,
  setActiveTab,
  setViewMode,
  setFilter,
  clearFilters,
  quickAddItem,
  emptyTrash,
  exportBackup,
  importBackupFile,
} from './store.js';
import { renderTable } from './table.js';
import { renderBoardView } from './views.js';
import { initComprasModals } from './modals.js';
import { initSyncModal } from './syncModal.js';

function formatCountLabel(n) {
  return n === 1 ? '1 item' : `${n} itens`;
}

export function initCompras() {
  const tabButtons = document.querySelectorAll('#compras-tabs .compras-tab');
  const tabCountPending = document.getElementById('tab-count-pending');
  const tabCountBought = document.getElementById('tab-count-bought');
  const tabCountTrash = document.getElementById('tab-count-trash');
  const btnEmptyTrash = document.getElementById('btn-empty-trash');

  const quickAddForm = document.getElementById('quick-add-form');
  const quickAddInput = document.getElementById('quick-add-input');
  const quickAddHorizonBtn = document.getElementById('quick-add-horizon-btn');
  const viewModeSwitcher = document.getElementById('view-mode-switcher');
  const viewModeButtons = document.querySelectorAll('#view-mode-switcher .view-mode-btn');

  const tableCard = document.getElementById('compras-table-card');
  const altView = document.getElementById('compras-alt-view');

  const kpiTotal = document.getElementById('kpi-total');
  const kpiTotalCount = document.getElementById('kpi-total-count');
  const kpiPending = document.getElementById('kpi-pending');
  const kpiPendingCount = document.getElementById('kpi-pending-count');
  const kpiBought = document.getElementById('kpi-bought');
  const kpiBoughtCount = document.getElementById('kpi-bought-count');
  const kpiEssential = document.getElementById('kpi-essential');
  const kpiEssentialCount = document.getElementById('kpi-essential-count');

  const filterSearch = document.getElementById('filter-search');
  const filterPriorityBtn = document.getElementById('filter-priority-btn');
  const filterPriorityVal = document.getElementById('filter-priority-val');
  const filterHorizonBtn = document.getElementById('filter-horizon-btn');
  const filterHorizonVal = document.getElementById('filter-horizon-val');
  const filterCategoryBtn = document.getElementById('filter-category-btn');
  const filterCategoryVal = document.getElementById('filter-category-val');
  const filterStatusBtn = document.getElementById('filter-status-btn');
  const filterStatusVal = document.getElementById('filter-status-val');
  const btnClearFilters = document.getElementById('btn-clear-filters');

  const btnSync = document.getElementById('btn-sync');
  const btnEditMode = document.getElementById('btn-edit-mode');
  const btnNewItem = document.getElementById('btn-new-item');
  const btnAddRow = document.getElementById('btn-add-row');
  const btnExport = document.getElementById('btn-export');
  const btnImport = document.getElementById('btn-import');
  const importFile = document.getElementById('import-file');

  const modals = initComprasModals();
  const { openSyncModal } = initSyncModal();
  let quickAddHorizon = 'now';

  function syncQuickAddHorizonUI() {
    const meta = getHorizonMeta(quickAddHorizon);
    quickAddHorizonBtn.className = `tag-btn tag-${meta.color} quick-horizon-btn`;
    quickAddHorizonBtn.textContent = `${meta.label} ▾`;
  }

  function renderUI() {
    const visible = getFilteredItems();
    const stats = getStats(visible);

    // Abas
    tabCountPending.textContent = String(stats.pendingCount);
    tabCountBought.textContent = String(stats.boughtCount);
    tabCountTrash.textContent = String(stats.trashCount);

    tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === state.activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    const isTrash = state.activeTab === 'trash';
    const isPending = state.activeTab === 'pending';

    btnEmptyTrash.hidden = !(isTrash && stats.trashCount > 0);
    btnAddRow.hidden = isTrash;
    filterStatusBtn.hidden = state.activeTab === 'bought';
    filterHorizonBtn.hidden = false;

    quickAddForm.hidden = isTrash;
    quickAddHorizonBtn.hidden = false;
    viewModeSwitcher.hidden = !isPending;

    viewModeButtons.forEach((btn) => {
      const isActive = btn.dataset.view === state.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
    });

    // Filtros
    filterPriorityVal.textContent =
      state.filterState.priority === ''
        ? 'Todas'
        : state.filterState.priority === '__none__'
          ? 'Sem prioridade'
          : state.filterState.priority;
    filterPriorityBtn.classList.toggle('has-value', Boolean(state.filterState.priority));

    filterHorizonVal.textContent =
      state.filterState.horizon === ''
        ? 'Todos'
        : getHorizonMeta(state.filterState.horizon).label;
    filterHorizonBtn.classList.toggle('has-value', Boolean(state.filterState.horizon));

    filterCategoryVal.textContent =
      state.filterState.category === ''
        ? 'Todas'
        : state.filterState.category === '__none__'
          ? 'Sem categoria'
          : state.filterState.category;
    filterCategoryBtn.classList.toggle('has-value', Boolean(state.filterState.category));

    filterStatusVal.textContent =
      state.filterState.status === ''
        ? 'Todos'
        : state.filterState.status === '__none__'
          ? 'Sem status'
          : state.filterState.status;
    filterStatusBtn.classList.toggle('has-value', Boolean(state.filterState.status));

    const hasAnyFilter =
      Boolean(state.filterState.search.trim()) ||
      Boolean(state.filterState.priority) ||
      Boolean(state.filterState.horizon) ||
      Boolean(state.filterState.category) ||
      Boolean(state.activeTab !== 'bought' && state.filterState.status);
    btnClearFilters.classList.toggle('visible', hasAnyFilter);

    // KPIs
    kpiTotal.textContent = formatBRL(stats.visibleSum);
    kpiTotalCount.textContent = formatCountLabel(stats.visibleCount);
    kpiPending.textContent = formatBRL(stats.pendingSum);
    kpiPendingCount.textContent = formatCountLabel(stats.pendingCount);
    kpiBought.textContent = formatBRL(stats.boughtSum);
    kpiBoughtCount.textContent = formatCountLabel(stats.boughtCount);
    kpiEssential.textContent = formatBRL(stats.essentialSum);
    kpiEssentialCount.textContent = formatCountLabel(stats.essentialCount);

    // Alterna entre Tabela e Quadro Kanban em "A Comprar"
    if (isPending && state.viewMode === 'board') {
      tableCard.hidden = true;
      altView.hidden = false;
      renderBoardView(altView, visible, {
        openItemModal: modals.openItemModal,
        openRowActionPopover: modals.openRowActionPopover,
        openTagPopover: modals.openTagPopover,
      });
    } else {
      altView.hidden = true;
      tableCard.hidden = false;
      renderTable(visible, {
        openRowActionPopover: modals.openRowActionPopover,
        openTagPopover: modals.openTagPopover,
      });
    }
  }

  // Listeners
  syncQuickAddHorizonUI();

  quickAddHorizonBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPopover(quickAddHorizonBtn, () => {
      HORIZON_OPTIONS.forEach((h) => {
        addPopoverOption({
          label: h.label,
          color: h.color,
          selected: quickAddHorizon === h.value,
          onClick: () => {
            closePopover();
            quickAddHorizon = h.value;
            syncQuickAddHorizonUI();
            quickAddInput.focus();
          },
        });
      });
    });
  });

  quickAddForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (quickAddItem(quickAddInput.value, quickAddHorizon)) {
      quickAddInput.value = '';
    }
  });

  viewModeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      closePopover();
      setViewMode(btn.dataset.view);
    });
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      closePopover();
      setActiveTab(btn.dataset.tab);
    });
  });

  if (btnSync) btnSync.addEventListener('click', openSyncModal);
  btnEmptyTrash.addEventListener('click', emptyTrash);
  btnEditMode.addEventListener('click', () => modals.openEditModeModal('columns'));
  btnNewItem.addEventListener('click', () => modals.openItemModal(null));
  btnAddRow.addEventListener('click', () => modals.openItemModal(null));
  btnExport.addEventListener('click', exportBackup);
  btnImport.addEventListener('click', () => {
    importFile.value = '';
    importFile.click();
  });
  importFile.addEventListener('change', () => {
    const file = importFile.files && importFile.files[0];
    if (file) importBackupFile(file);
  });

  filterSearch.addEventListener('input', () => setFilter('search', filterSearch.value));
  filterPriorityBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    modals.openFilterPopover(filterPriorityBtn, 'priority');
  });
  filterHorizonBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    modals.openFilterPopover(filterHorizonBtn, 'horizon');
  });
  filterCategoryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    modals.openFilterPopover(filterCategoryBtn, 'category');
  });
  filterStatusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    modals.openFilterPopover(filterStatusBtn, 'status');
  });
  btnClearFilters.addEventListener('click', () => {
    filterSearch.value = '';
    clearFilters();
  });

  document.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (
      e.key.toLowerCase() === 'n' &&
      document.body.classList.contains('view-compras') &&
      !isTyping &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !isAnyOverlayOpen()
    ) {
      e.preventDefault();
      modals.openItemModal(null);
    }
  });

  subscribe(renderUI);
  renderUI();
}
