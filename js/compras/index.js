// --- Inicialização e binding de UI de Compras & Planejamento ---
import { isAnyOverlayOpen } from '../core/overlays.js';
import { formatBRL } from '../core/utils.js';
import { closePopover } from '../ui/popover.js';
import {
  state,
  subscribe,
  getFilteredItems,
  getActiveFilterCount,
  getStats,
  setActiveTab,
  setViewMode,
  setFilter,
  quickAddItem,
  exportBackup,
  importBackupFile,
} from './store.js';
import { renderTable } from './table.js';
import { renderBoardView, renderBoughtView, renderTrashView } from './views.js';
import { initComprasModals } from './modals.js';
import { initSyncModal } from './syncModal.js';

export function initCompras() {
  const tabButtons = document.querySelectorAll('#compras-tabs .compras-tab');
  const tabCountPending = document.getElementById('tab-count-pending');
  const tabCountBought = document.getElementById('tab-count-bought');
  const tabCountTrash = document.getElementById('tab-count-trash');

  const viewModeSwitcher = document.getElementById('view-mode-switcher');
  const viewModeButtons = document.querySelectorAll('#view-mode-switcher .view-mode-btn');

  const tableCard = document.getElementById('compras-table-card');
  const altView = document.getElementById('compras-alt-view');
  const tableQuickAddForm = document.getElementById('table-quick-add-form');
  const tableQuickAddInput = document.getElementById('table-quick-add-input');

  const kpiPending = document.getElementById('kpi-pending');
  const kpiBought = document.getElementById('kpi-bought');
  const kpiEssential = document.getElementById('kpi-essential');

  const filterSearch = document.getElementById('filter-search');
  const btnFilters = document.getElementById('btn-filters');
  const filterActiveBadge = document.getElementById('filter-active-badge');

  const btnSync = document.getElementById('btn-sync');
  const btnNewItem = document.getElementById('btn-new-item');
  const btnMoreMenu = document.getElementById('btn-more-menu');
  const importFile = document.getElementById('import-file');

  const modals = initComprasModals();
  const { openSyncModal } = initSyncModal();

  function renderUI() {
    const visible = getFilteredItems();
    const stats = getStats(visible);

    // Abas sublinhadas
    tabCountPending.textContent = String(stats.pendingCount);
    tabCountBought.textContent = String(stats.boughtCount);
    tabCountTrash.textContent = String(stats.trashCount);

    tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === state.activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      btn.setAttribute('tabindex', isActive ? '0' : '-1');
    });

    const isPending = state.activeTab === 'pending';
    const isBought = state.activeTab === 'bought';
    const isTrash = state.activeTab === 'trash';

    if (viewModeSwitcher) viewModeSwitcher.hidden = !isPending;
    viewModeButtons.forEach((btn) => {
      const isActive = btn.dataset.view === state.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
    });

    // Badge de filtros ativos
    const activeFilters = getActiveFilterCount();
    if (filterActiveBadge) {
      filterActiveBadge.textContent = String(activeFilters);
      filterActiveBadge.hidden = activeFilters === 0;
    }
    if (btnFilters) {
      btnFilters.classList.toggle('has-value', activeFilters > 0);
    }

    // Resumo financeiro inline
    if (kpiPending) kpiPending.textContent = formatBRL(stats.pendingSum);
    if (kpiEssential) kpiEssential.textContent = formatBRL(stats.essentialSum);
    if (kpiBought) kpiBought.textContent = formatBRL(stats.boughtSum);

    // Roteamento das 4 telas (Tabela, Quadro, Comprados, Excluídos)
    if (isBought) {
      tableCard.hidden = true;
      altView.hidden = false;
      renderBoughtView(altView, visible, {
        openItemModal: modals.openItemModal,
        openRowActionPopover: modals.openRowActionPopover,
      });
    } else if (isTrash) {
      tableCard.hidden = true;
      altView.hidden = false;
      renderTrashView(altView, visible);
    } else if (isPending && state.viewMode === 'board') {
      tableCard.hidden = true;
      altView.hidden = false;
      renderBoardView(altView, visible, {
        openItemModal: modals.openItemModal,
        openRowActionPopover: modals.openRowActionPopover,
      });
    } else {
      altView.hidden = true;
      tableCard.hidden = false;
      if (tableQuickAddForm) tableQuickAddForm.hidden = false;
      renderTable(visible, {
        openRowActionPopover: modals.openRowActionPopover,
        openTagPopover: modals.openTagPopover,
      });
    }
  }

  // Bindings
  if (tableQuickAddForm && tableQuickAddInput) {
    tableQuickAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (quickAddItem(tableQuickAddInput.value, 'now')) {
        tableQuickAddInput.value = '';
      }
    });
  }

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
  if (btnNewItem) btnNewItem.addEventListener('click', () => modals.openItemModal(null));

  if (btnMoreMenu) {
    btnMoreMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      modals.openOverflowMenuPopover(btnMoreMenu, {
        onImport: () => {
          importFile.value = '';
          importFile.click();
        },
        onExport: exportBackup,
        onCustomize: () => modals.openEditModeModal('columns'),
      });
    });
  }

  if (importFile) {
    importFile.addEventListener('change', () => {
      const file = importFile.files && importFile.files[0];
      if (file) importBackupFile(file);
    });
  }

  if (filterSearch) {
    filterSearch.addEventListener('input', () => setFilter('search', filterSearch.value));
  }

  if (btnFilters) {
    btnFilters.addEventListener('click', (e) => {
      e.stopPropagation();
      modals.openUnifiedFilterPopover(btnFilters);
    });
  }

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
