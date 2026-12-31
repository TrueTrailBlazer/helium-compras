// --- Modais e popovers de Compras & Planejamento ---
import { parseBRL, formatDeletedAt, sanitizeColor } from '../core/utils.js';
import { registerOverlay } from '../core/overlays.js';
import { ICONS } from '../ui/icons.js';
import {
  getPopoverEl,
  openPopover,
  closePopover,
  isPopoverOpen,
  addPopoverOption,
  addPopoverDivider,
  addPopoverMeta,
} from '../ui/popover.js';
import {
  CUSTOM_COL_TYPES,
  DATE_FORMATS,
  ALL_COLORS,
  HORIZON_OPTIONS,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
} from './constants.js';
import {
  state,
  getColumnDef,
  setFilter,
  toggleFilterValue,
  clearFilters,
  isFilterValueSelected,
  setItemHorizon,
  moveItemToBought,
  moveItemToPending,
  moveItemToTrash,
  restoreFromTrash,
  deletePermanently,
  saveItem,
  updateItemField,
  renameColumn,
  addCustomColumn,
  removeCustomColumn,
  addCategory,
  renameCategory,
  recolorCategory,
  removeCategory,
  setDateFormat,
  resetLayout,
} from './store.js';

export function initComprasModals() {
  const itemBackdrop = document.getElementById('item-backdrop');
  const itemForm = document.getElementById('item-form');
  const itemModalTitle = document.getElementById('item-modal-title');
  const itemModalClose = document.getElementById('item-modal-close');
  const btnCancelItem = document.getElementById('btn-cancel-item');
  const btnDeleteItem = document.getElementById('btn-delete-item');
  const btnSaveItem = document.getElementById('btn-save-item');

  const fItem = document.getElementById('f-item');
  const fPriorityPills = document.getElementById('f-priority-pills');
  const fHorizonPills = document.getElementById('f-horizon-pills');
  const fStatusPills = document.getElementById('f-status-pills');
  const fCategoryPills = document.getElementById('f-category-pills');
  const fValue = document.getElementById('f-value');
  const fDate = document.getElementById('f-date');
  const fLink = document.getElementById('f-link');
  const fNotes = document.getElementById('f-notes');
  const btnOpenCatModal = document.getElementById('btn-open-cat-modal');

  const editModeBackdrop = document.getElementById('edit-mode-backdrop');
  const editModeClose = document.getElementById('edit-mode-close');
  const editModeDone = document.getElementById('edit-mode-done');
  const editModeTabs = document.querySelectorAll('#edit-mode-tabs .edit-mode-tab');
  const editPanels = {
    columns: document.getElementById('edit-panel-columns'),
    categories: document.getElementById('edit-panel-categories'),
    prefs: document.getElementById('edit-panel-prefs'),
  };
  const editColsList = document.getElementById('edit-cols-list');
  const newColNameInput = document.getElementById('new-col-name');
  const btnAddCol = document.getElementById('btn-add-col');
  const newColTypePills = document.querySelectorAll('#new-col-type-pills .pill-option');
  const editCatsList = document.getElementById('edit-cats-list');
  const emNewCatName = document.getElementById('em-new-cat-name');
  const btnEmAddCat = document.getElementById('btn-em-add-cat');
  const emNewCatColors = document.getElementById('em-new-cat-colors');
  const dateFormatGrid = document.getElementById('date-format-grid');
  const btnResetLayout = document.getElementById('btn-reset-layout');

  let editingItemId = null;
  let modalDraft = { priority: '', horizon: 'goal', category: '', status: '' };
  let newColType = 'text';
  let emNewCatColor = 'blue';

  // --- Popovers ---
  function openRowActionPopover(anchorEl, item) {
    openPopover(anchorEl, () => {
      if (state.activeTab === 'pending') {
        addPopoverOption({
          label: 'Marcar como comprado',
          icon: ICONS.check(14),
          variant: 'success',
          onClick: () => {
            closePopover();
            moveItemToBought(item);
          },
        });
        addPopoverOption({
          label: 'Editar detalhes',
          icon: ICONS.pencil(13),
          onClick: () => {
            closePopover();
            openItemModal(item);
          },
        });
        addPopoverDivider();
        addPopoverOption({
          label: 'Excluir (salvar backup)',
          icon: ICONS.trash(13),
          variant: 'danger',
          onClick: () => {
            closePopover();
            moveItemToTrash(item);
          },
        });
      } else if (state.activeTab === 'bought') {
        addPopoverOption({
          label: 'Voltar para A Comprar',
          icon: ICONS.restore(13),
          onClick: () => {
            closePopover();
            moveItemToPending(item);
          },
        });
        addPopoverOption({
          label: 'Editar detalhes',
          icon: ICONS.pencil(13),
          onClick: () => {
            closePopover();
            openItemModal(item);
          },
        });
        addPopoverDivider();
        addPopoverOption({
          label: 'Excluir (salvar backup)',
          icon: ICONS.trash(13),
          variant: 'danger',
          onClick: () => {
            closePopover();
            moveItemToTrash(item);
          },
        });
      } else {
        if (item.deletedAt) {
          addPopoverMeta(`Excluído em ${formatDeletedAt(item.deletedAt)}`);
          addPopoverDivider();
        }
        addPopoverOption({
          label: 'Restaurar item',
          icon: ICONS.restore(13),
          variant: 'success',
          onClick: () => {
            closePopover();
            restoreFromTrash(item);
          },
        });
        addPopoverDivider();
        addPopoverOption({
          label: 'Excluir permanentemente',
          icon: ICONS.xCircle(13),
          variant: 'danger',
          onClick: () => {
            closePopover();
            deletePermanently(item);
          },
        });
      }
    });
  }

  function openUnifiedFilterPopover(anchorEl) {
    openPopover(
      anchorEl,
      () => {
        const pop = getPopoverEl();
        if (!pop) return;
        pop.classList.add('is-filter-popover');

        const buildContents = () => {
          pop.innerHTML = '';

          const header = document.createElement('div');
          header.className = 'fp-header';
          const title = document.createElement('span');
          title.className = 'fp-title';
          title.textContent =
            state.activeTab === 'pending' && state.viewMode === 'board'
              ? 'Filtrar quadro'
              : 'Filtrar lista';
          const clearBtn = document.createElement('button');
          clearBtn.type = 'button';
          clearBtn.className = 'fp-clear';
          clearBtn.textContent = 'Limpar';
          clearBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const searchEl = document.getElementById('filter-search');
            if (searchEl) searchEl.value = '';
            clearFilters();
            buildContents();
          });
          header.appendChild(title);
          header.appendChild(clearBtn);
          pop.appendChild(header);

          const renderSection = (sectionTitle, field, options) => {
            if (!options.length) return;
            const sec = document.createElement('div');
            sec.className = 'fp-section';
            const lbl = document.createElement('div');
            lbl.className = 'fp-section-title';
            lbl.textContent = sectionTitle;
            sec.appendChild(lbl);

            options.forEach((opt) => {
              const checked = isFilterValueSelected(field, opt.value);
              const row = document.createElement('button');
              row.type = 'button';
              row.className = `fp-option${checked ? ' is-checked' : ''}`;
              row.setAttribute('role', 'menuitemcheckbox');
              row.setAttribute('aria-checked', checked ? 'true' : 'false');

              const left = document.createElement('span');
              left.className = 'fp-option-left';
              if (opt.color) {
                const dot = document.createElement('span');
                dot.className = `dot dot-${sanitizeColor(opt.color)}`;
                dot.setAttribute('aria-hidden', 'true');
                left.appendChild(dot);
              }
              const text = document.createElement('span');
              text.className = 'fp-option-label';
              text.textContent = opt.label;
              left.appendChild(text);

              const box = document.createElement('span');
              box.className = `fp-checkbox${checked ? ' is-checked' : ''}`;
              box.setAttribute('aria-hidden', 'true');
              if (checked) box.appendChild(ICONS.check(11));

              row.appendChild(left);
              row.appendChild(box);
              row.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleFilterValue(field, opt.value);
                buildContents();
              });
              sec.appendChild(row);
            });
            pop.appendChild(sec);
          };

          renderSection(
            'Prioridade',
            'priority',
            PRIORITY_OPTIONS.map((p) => ({ value: p.value, label: p.value, color: p.color }))
          );
          renderSection(
            'Horizonte',
            'horizon',
            HORIZON_OPTIONS.map((h) => ({ value: h.value, label: h.label, color: h.color }))
          );
          renderSection(
            'Categoria',
            'category',
            state.categories.map((c) => ({ value: c.name, label: c.name, color: c.color }))
          );
          if (state.activeTab !== 'bought') {
            const statusOpts =
              state.activeTab === 'pending'
                ? STATUS_OPTIONS.filter((s) => s.value !== 'Comprado')
                : STATUS_OPTIONS;
            renderSection(
              'Status',
              'status',
              statusOpts.map((s) => ({ value: s.value, label: s.value, color: s.color }))
            );
          }
        };

        buildContents();
      },
      { markExpanded: true }
    );
  }

  function openOverflowMenuPopover(anchorEl, { onImport, onExport, onCustomize }) {
    openPopover(
      anchorEl,
      () => {
        const pop = getPopoverEl();
        if (pop) pop.classList.add('is-overflow-menu');
        addPopoverOption({
          label: 'Importar',
          icon: ICONS.upload(14),
          onClick: () => {
            closePopover();
            onImport();
          },
        });
        addPopoverOption({
          label: 'Exportar',
          icon: ICONS.download(14),
          onClick: () => {
            closePopover();
            onExport();
          },
        });
        addPopoverDivider();
        addPopoverOption({
          label: 'Personalizar',
          icon: ICONS.sliders(14),
          onClick: () => {
            closePopover();
            onCustomize();
          },
        });
      },
      { markExpanded: true }
    );
  }

  function openFilterPopover(anchorEl, field) {
    openPopover(
      anchorEl,
      () => {
        const apply = (val) => {
          closePopover();
          setFilter(field, val);
        };

        if (field === 'priority') {
          addPopoverOption({ label: 'Todas', selected: state.filterState.priority === '', onClick: () => apply('') });
          addPopoverDivider();
          PRIORITY_OPTIONS.forEach((p) => {
            addPopoverOption({
              label: p.value,
              color: p.color,
              selected: state.filterState.priority === p.value,
              onClick: () => apply(p.value),
            });
          });
          addPopoverDivider();
          addPopoverOption({
            label: 'Sem prioridade',
            muted: true,
            selected: state.filterState.priority === '__none__',
            onClick: () => apply('__none__'),
          });
        } else if (field === 'horizon') {
          addPopoverOption({ label: 'Todos', selected: state.filterState.horizon === '', onClick: () => apply('') });
          addPopoverDivider();
          HORIZON_OPTIONS.forEach((h) => {
            addPopoverOption({
              label: h.label,
              color: h.color,
              selected: state.filterState.horizon === h.value,
              onClick: () => apply(h.value),
            });
          });
        } else if (field === 'category') {
          addPopoverOption({ label: 'Todas', selected: state.filterState.category === '', onClick: () => apply('') });
          addPopoverDivider();
          state.categories.forEach((c) => {
            addPopoverOption({
              label: c.name,
              color: c.color,
              selected: state.filterState.category === c.name,
              onClick: () => apply(c.name),
            });
          });
          addPopoverDivider();
          addPopoverOption({
            label: 'Sem categoria',
            muted: true,
            selected: state.filterState.category === '__none__',
            onClick: () => apply('__none__'),
          });
          addPopoverDivider();
          addPopoverOption({
            label: 'Gerenciar categorias',
            icon: ICONS.sliders(13),
            muted: true,
            onClick: () => {
              closePopover();
              openEditModeModal('categories');
            },
          });
        } else if (field === 'status') {
          addPopoverOption({ label: 'Todos', selected: state.filterState.status === '', onClick: () => apply('') });
          addPopoverDivider();
          const choices =
            state.activeTab === 'pending'
              ? STATUS_OPTIONS.filter((s) => s.value !== 'Comprado')
              : STATUS_OPTIONS;
          choices.forEach((s) => {
            addPopoverOption({
              label: s.value,
              color: s.color,
              selected: state.filterState.status === s.value,
              onClick: () => apply(s.value),
            });
          });
          addPopoverDivider();
          addPopoverOption({
            label: 'Sem status',
            muted: true,
            selected: state.filterState.status === '__none__',
            onClick: () => apply('__none__'),
          });
        }
      },
      { markExpanded: true }
    );
  }

  function openTagPopover(anchorEl, item, field) {
    if (state.activeTab === 'trash') return;
    openPopover(anchorEl, () => {
      let options = [];
      let currentVal = '';
      let emptyLabel = 'Limpar';

      if (field === 'priority') {
        options = PRIORITY_OPTIONS.map((p) => ({ value: p.value, label: p.value, color: p.color }));
        currentVal = item.priority;
        emptyLabel = 'Sem prioridade';
      } else if (field === 'horizon') {
        options = HORIZON_OPTIONS.map((h) => ({ value: h.value, label: h.label, color: h.color }));
        currentVal = item.horizon;
        emptyLabel = '';
      } else if (field === 'status') {
        options = STATUS_OPTIONS.map((s) => ({ value: s.value, label: s.value, color: s.color }));
        currentVal = item.status;
        emptyLabel = 'Sem status';
      } else if (field === 'category') {
        options = state.categories.map((c) => ({ value: c.name, label: c.name, color: c.color }));
        currentVal = item.category;
        emptyLabel = 'Sem categoria';
      }

      options.forEach((opt) => {
        addPopoverOption({
          label: opt.label,
          color: opt.color,
          selected: opt.value === currentVal,
          onClick: () => {
            closePopover();
            if (field === 'horizon') {
              setItemHorizon(item, opt.value);
              return;
            }
            if (field === 'status') {
              if (opt.value === 'Comprado' && item.status !== 'Comprado') {
                moveItemToBought(item);
                return;
              }
              if (opt.value !== 'Comprado' && item.status === 'Comprado') {
                moveItemToPending(item, opt.value);
                return;
              }
            }
            updateItemField(item, field, opt.value, false);
          },
        });
      });

      if (field === 'category') {
        addPopoverDivider();
        addPopoverOption({
          label: 'Gerenciar categorias',
          icon: ICONS.sliders(13),
          muted: true,
          onClick: () => {
            closePopover();
            openEditModeModal('categories');
          },
        });
      }

      if (currentVal && emptyLabel) {
        addPopoverDivider();
        addPopoverOption({
          label: emptyLabel,
          muted: true,
          onClick: () => {
            closePopover();
            if (field === 'status' && item.status === 'Comprado') {
              moveItemToPending(item, '');
              return;
            }
            updateItemField(item, field, '', false);
          },
        });
      }
    });
  }

  // --- Modal Criar / Editar Item ---
  function renderPillGroup(container, options, activeVal, onSelect, { allowEmpty = true } = {}) {
    container.innerHTML = '';
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = opt.value === activeVal;
      btn.className = `option-chip${isActive ? ' active' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
      if (opt.color && opt.color !== 'gray') {
        const dot = document.createElement('span');
        dot.className = `dot dot-${sanitizeColor(opt.color)}`;
        dot.setAttribute('aria-hidden', 'true');
        btn.appendChild(dot);
      }
      const lbl = document.createElement('span');
      lbl.textContent = opt.label || opt.value;
      btn.appendChild(lbl);
      btn.addEventListener('click', () => {
        if (isActive && !allowEmpty) return;
        onSelect(isActive ? '' : opt.value);
      });
      container.appendChild(btn);
    });
  }

  function renderModalPickers() {
    renderPillGroup(fPriorityPills, PRIORITY_OPTIONS, modalDraft.priority, (val) => {
      modalDraft.priority = val;
      renderModalPickers();
    });
    renderPillGroup(
      fHorizonPills,
      HORIZON_OPTIONS,
      modalDraft.horizon,
      (val) => {
        modalDraft.horizon = val;
        renderModalPickers();
      },
      { allowEmpty: false }
    );
    renderPillGroup(fStatusPills, STATUS_OPTIONS, modalDraft.status, (val) => {
      modalDraft.status = val;
      renderModalPickers();
    });
    renderPillGroup(
      fCategoryPills,
      state.categories.map((c) => ({ value: c.name, color: c.color })),
      modalDraft.category,
      (val) => {
        modalDraft.category = val;
        renderModalPickers();
      }
    );
  }

  function openItemModal(item = null) {
    closePopover();
    if (item) {
      editingItemId = item.id;
      itemModalTitle.textContent = 'Editar item';
      fItem.value = item.item;
      modalDraft = {
        priority: item.priority || '',
        horizon: item.horizon || 'goal',
        category: item.category || '',
        status: item.status || '',
      };
      fValue.value = item.value > 0 ? item.value.toFixed(2).replace('.', ',') : '';
      fDate.value = item.targetDate;
      fLink.value = item.link;
      fNotes.value = item.notes;
      btnDeleteItem.hidden = false;
      if (btnSaveItem) btnSaveItem.textContent = 'Salvar';
    } else {
      editingItemId = null;
      itemModalTitle.textContent = 'Novo item';
      itemForm.reset();
      const defaultHorizon =
        typeof state.filterState.horizon === 'string' && state.filterState.horizon
          ? state.filterState.horizon
          : Array.isArray(state.filterState.horizon) && state.filterState.horizon.length === 1
            ? state.filterState.horizon[0]
            : 'now';
      modalDraft = {
        priority: 'Importante',
        horizon: defaultHorizon,
        category: '',
        status: state.activeTab === 'bought' ? 'Comprado' : 'Pesquisando / Cotando',
      };
      btnDeleteItem.hidden = true;
      if (btnSaveItem) btnSaveItem.textContent = 'Adicionar item';
    }

    renderModalPickers();
    itemBackdrop.classList.add('open');
    setTimeout(() => fItem.focus(), 20);
  }

  function closeItemModal() {
    itemBackdrop.classList.remove('open');
    editingItemId = null;
  }

  itemForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = fItem.value.trim();
    if (!name) return;

    saveItem(
      {
        priority: modalDraft.priority,
        horizon: modalDraft.horizon,
        item: name,
        value: parseBRL(fValue.value),
        category: modalDraft.category,
        status: modalDraft.status,
        targetDate: fDate.value,
        link: fLink.value.trim(),
        notes: fNotes.value.trim(),
      },
      editingItemId
    );
    closeItemModal();
  });

  btnDeleteItem.addEventListener('click', () => {
    if (!editingItemId) return;
    const target = state.items.find((it) => it.id === editingItemId);
    if (!target) return;
    closeItemModal();
    moveItemToTrash(target);
  });

  itemModalClose.addEventListener('click', closeItemModal);
  btnCancelItem.addEventListener('click', closeItemModal);
  itemBackdrop.addEventListener('click', (e) => {
    if (e.target === itemBackdrop) closeItemModal();
  });
  btnOpenCatModal.addEventListener('click', () => openEditModeModal('categories'));

  // --- Modal Editar Tabela ---
  function setEditModePanel(panelKey) {
    editModeTabs.forEach((t) => t.classList.toggle('active', t.dataset.panel === panelKey));
    Object.entries(editPanels).forEach(([k, el]) => {
      el.hidden = k !== panelKey;
    });
  }

  function renderEditColsList() {
    editColsList.innerHTML = '';
    state.columnOrder.forEach((key) => {
      const def = getColumnDef(key);
      if (!def) return;

      const row = document.createElement('div');
      row.className = 'edit-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'edit-row-input';
      input.value = def.label;
      input.title = 'Editar título da coluna';
      const commitRename = () => {
        const currentDef = getColumnDef(key);
        if (!input.value.trim()) {
          if (currentDef) input.value = currentDef.label;
          return;
        }
        renameColumn(key, input.value);
      };
      input.addEventListener('blur', commitRename);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          input.blur();
        }
      });
      row.appendChild(input);

      const badge = document.createElement('span');
      badge.className = 'edit-row-badge';
      badge.textContent = def.isCustom ? CUSTOM_COL_TYPES[def.type].label : 'Padrão';
      row.appendChild(badge);

      if (def.isCustom) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'edit-row-del';
        delBtn.title = 'Remover coluna';
        delBtn.appendChild(ICONS.trash(13));
        delBtn.addEventListener('click', () => {
          if (removeCustomColumn(key)) renderEditColsList();
        });
        row.appendChild(delBtn);
      }

      editColsList.appendChild(row);
    });
  }

  function renderEditCatsList() {
    editCatsList.innerHTML = '';
    state.categories.forEach((cat, idx) => {
      const row = document.createElement('div');
      row.className = 'edit-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'edit-row-input';
      input.value = cat.name;
      input.title = 'Editar nome da categoria';
      const commitRename = () => {
        const result = renameCategory(idx, input.value);
        if (result) {
          if (modalDraft.category === result.oldName) modalDraft.category = result.newName;
        } else {
          input.value = cat.name;
        }
      };
      input.addEventListener('blur', commitRename);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          input.blur();
        }
      });
      row.appendChild(input);

      const dotsWrap = document.createElement('div');
      dotsWrap.className = 'color-dots';
      ALL_COLORS.forEach((color) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `color-dot dot-${color}${cat.color === color ? ' active' : ''}`;
        dot.title = color;
        dot.addEventListener('click', () => {
          recolorCategory(idx, color);
          renderEditCatsList();
        });
        dotsWrap.appendChild(dot);
      });
      row.appendChild(dotsWrap);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'edit-row-del';
      delBtn.title = 'Excluir categoria';
      delBtn.appendChild(ICONS.trash(13));
      delBtn.addEventListener('click', () => {
        const removed = removeCategory(idx);
        if (removed) {
          if (modalDraft.category === removed) modalDraft.category = '';
          renderEditCatsList();
        }
      });
      row.appendChild(delBtn);

      editCatsList.appendChild(row);
    });
  }

  function renderEmNewCatColors() {
    emNewCatColors.innerHTML = '';
    ALL_COLORS.forEach((color) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `color-dot dot-${color}${emNewCatColor === color ? ' active' : ''}`;
      dot.title = color;
      dot.addEventListener('click', () => {
        emNewCatColor = color;
        renderEmNewCatColors();
      });
      emNewCatColors.appendChild(dot);
    });
  }

  function renderDateFormatGrid() {
    dateFormatGrid.innerHTML = '';
    DATE_FORMATS.forEach((fmt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `format-option${state.dateFormat === fmt.id ? ' active' : ''}`;
      const ex = document.createElement('span');
      ex.className = 'format-option-example';
      ex.textContent = fmt.example;
      const lbl = document.createElement('span');
      lbl.className = 'format-option-label';
      lbl.textContent = fmt.label;
      btn.appendChild(ex);
      btn.appendChild(lbl);
      btn.addEventListener('click', () => {
        setDateFormat(fmt.id);
        renderDateFormatGrid();
      });
      dateFormatGrid.appendChild(btn);
    });
  }

  function openEditModeModal(initialPanel = 'columns') {
    closePopover();
    setEditModePanel(initialPanel);
    renderEditColsList();
    renderEditCatsList();
    renderEmNewCatColors();
    renderDateFormatGrid();
    editModeBackdrop.classList.add('open');
  }

  function closeEditModeModal() {
    editModeBackdrop.classList.remove('open');
    if (itemBackdrop.classList.contains('open')) {
      renderModalPickers();
    }
  }

  editModeClose.addEventListener('click', closeEditModeModal);
  editModeDone.addEventListener('click', closeEditModeModal);
  editModeBackdrop.addEventListener('click', (e) => {
    if (e.target === editModeBackdrop) closeEditModeModal();
  });

  editModeTabs.forEach((tab) => {
    tab.addEventListener('click', () => setEditModePanel(tab.dataset.panel));
  });

  newColTypePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      newColType = pill.dataset.type || 'text';
      newColTypePills.forEach((p) => p.classList.toggle('active', p === pill));
    });
  });

  btnAddCol.addEventListener('click', () => {
    if (addCustomColumn(newColNameInput.value, newColType)) {
      newColNameInput.value = '';
      renderEditColsList();
    }
  });

  newColNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      btnAddCol.click();
    }
  });

  btnEmAddCat.addEventListener('click', () => {
    if (addCategory(emNewCatName.value, emNewCatColor).ok) {
      emNewCatName.value = '';
      renderEditCatsList();
    }
  });

  emNewCatName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      btnEmAddCat.click();
    }
  });

  btnResetLayout.addEventListener('click', () => {
    resetLayout();
    renderEditColsList();
  });

  // Ordem na pilha Escape: itemBackdrop -> editModeBackdrop -> popover (topo)
  registerOverlay(() => itemBackdrop.classList.contains('open'), closeItemModal);
  registerOverlay(() => editModeBackdrop.classList.contains('open'), closeEditModeModal);
  registerOverlay(isPopoverOpen, closePopover);

  return {
    openItemModal,
    openEditModeModal,
    openRowActionPopover,
    openUnifiedFilterPopover,
    openOverflowMenuPopover,
    openFilterPopover,
    openTagPopover,
  };
}
