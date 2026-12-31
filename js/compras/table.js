// --- Renderização dinâmica da tabela, drag-and-drop e resize em px ---
import { formatBRL, parseBRL, formatDatePT, extractSafeHref, formatLinkLabel, sanitizeColor } from '../core/utils.js';
import { ICONS } from '../ui/icons.js';
import { CHECK_COL_WIDTH, CHECK_COL_WIDTH_PX, MIN_COL_WIDTH_PX } from './constants.js';
import {
  state,
  getColumnDef,
  getPriorityMeta,
  getHorizonMeta,
  getStatusMeta,
  getCategoryMeta,
  getTabSource,
  toggleSort,
  reorderColumn,
  saveColumnWidthsState,
  resetColumnWidths,
} from './store.js';
import { startTextCellEdit, startDateCellEdit } from './inlineEdit.js';

let draggingColKey = null;
let lastDragEnd = 0;

function getTableEls() {
  const colgroup = document.getElementById('table-colgroup');
  const head = document.getElementById('table-head');
  const body = document.getElementById('table-body');
  const foot = document.getElementById('table-foot');
  return { colgroup, head, body, foot, table: colgroup ? colgroup.parentElement : null };
}

function clearDropIndicators(head) {
  head.querySelectorAll('th').forEach((th) => {
    th.classList.remove('drop-before', 'drop-after', 'col-dragging');
  });
}

function syncTableWidth(table) {
  const allCustom = state.columnOrder.every((k) => Number.isFinite(state.columnWidths[k]));
  if (allCustom) {
    const total =
      CHECK_COL_WIDTH_PX +
      state.columnOrder.reduce((acc, k) => acc + state.columnWidths[k], 0);
    table.style.width = `${total}px`;
    table.style.minWidth = '0px';
  } else {
    table.style.width = '100%';
    table.style.minWidth = `${Math.max(1040, state.columnOrder.length * 125)}px`;
  }
}

function createTagButton(label, color, emptyPlaceholder, readOnly, onClick) {
  if (readOnly) {
    if (!label) return document.createTextNode('—');
    const span = document.createElement('span');
    span.className = 'cell-dot-btn is-readonly';
    const dot = document.createElement('span');
    dot.className = `dot dot-${sanitizeColor(color)}`;
    dot.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'cell-dot-text';
    text.textContent = label;
    span.appendChild(dot);
    span.appendChild(text);
    return span;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  if (label) {
    btn.className = 'cell-dot-btn';
    const dot = document.createElement('span');
    dot.className = `dot dot-${sanitizeColor(color)}`;
    dot.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.className = 'cell-dot-text';
    span.textContent = label;
    btn.title = label;
    btn.appendChild(dot);
    btn.appendChild(span);
  } else {
    btn.className = 'cell-dot-btn is-empty';
    btn.textContent = '—';
    btn.title = emptyPlaceholder;
  }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(btn);
  });
  return btn;
}

function renderStructure(els) {
  const { colgroup, head, table } = els;
  const allCustom = state.columnOrder.every((k) => Number.isFinite(state.columnWidths[k]));

  colgroup.innerHTML = '';
  const checkCol = document.createElement('col');
  checkCol.style.width = allCustom ? `${CHECK_COL_WIDTH_PX}px` : CHECK_COL_WIDTH;
  colgroup.appendChild(checkCol);
  state.columnOrder.forEach((key) => {
    const def = getColumnDef(key);
    if (!def) return;
    const col = document.createElement('col');
    col.dataset.col = key;
    col.style.width = allCustom ? `${state.columnWidths[key]}px` : def.width;
    colgroup.appendChild(col);
  });
  syncTableWidth(table);

  head.innerHTML = '';
  const tr = document.createElement('tr');

  const thCheck = document.createElement('th');
  thCheck.className = 'col-check-th';
  thCheck.setAttribute('aria-label', 'Ações');
  thCheck.appendChild(ICONS.check(13));
  tr.appendChild(thCheck);

  state.columnOrder.forEach((key) => {
    const def = getColumnDef(key);
    if (!def) return;

    const th = document.createElement('th');
    th.dataset.col = key;
    th.draggable = true;
    th.className = `col-draggable${def.sortable ? ' sortable' : ''}${def.align === 'right' ? ' num' : ''}`;
    th.title = def.sortable
      ? 'Clique para ordenar · Arraste para mover a coluna'
      : 'Arraste para mover a coluna';

    const inner = document.createElement('span');
    inner.className = 'th-inner';

    const grip = document.createElement('span');
    grip.className = 'th-grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.textContent = '⋮⋮';
    inner.appendChild(grip);

    const label = document.createElement('span');
    label.textContent = def.label;
    inner.appendChild(label);

    if (def.sortable) {
      const ind = document.createElement('span');
      ind.className = 'sort-ind';
      if (state.sortState.key === key) {
        ind.textContent = state.sortState.dir === 'asc' ? '▲' : '▼';
      }
      inner.appendChild(ind);
    }

    th.appendChild(inner);

    if (def.sortable) {
      th.addEventListener('click', () => {
        if (Date.now() - lastDragEnd < 220) return;
        toggleSort(key);
      });
    }

    th.addEventListener('dragstart', (e) => {
      draggingColKey = key;
      th.classList.add('col-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', key);
      }
    });

    th.addEventListener('dragover', (e) => {
      if (!draggingColKey || draggingColKey === key) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const rect = th.getBoundingClientRect();
      const isAfter = e.clientX > rect.left + rect.width / 2;
      th.classList.toggle('drop-before', !isAfter);
      th.classList.toggle('drop-after', isAfter);
    });

    th.addEventListener('dragleave', () => {
      th.classList.remove('drop-before', 'drop-after');
    });

    th.addEventListener('drop', (e) => {
      if (!draggingColKey || draggingColKey === key) return;
      e.preventDefault();
      const rect = th.getBoundingClientRect();
      const isAfter = e.clientX > rect.left + rect.width / 2;
      const fromKey = draggingColKey;
      draggingColKey = null;
      lastDragEnd = Date.now();
      clearDropIndicators(head);
      reorderColumn(fromKey, key, isAfter);
    });

    th.addEventListener('dragend', () => {
      draggingColKey = null;
      lastDragEnd = Date.now();
      clearDropIndicators(head);
    });

    // Resize handle em pixels reais (sem conflito entre % e px)
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'col-resize-handle';
    resizeHandle.title = 'Arraste para redimensionar · Duplo clique para restaurar larguras';
    resizeHandle.draggable = false;
    resizeHandle.addEventListener('click', (e) => e.stopPropagation());
    resizeHandle.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      resetColumnWidths();
    });
    resizeHandle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();

      state.columnOrder.forEach((k) => {
        const headerEl = head.querySelector(`th[data-col="${k}"]`);
        const colElItem = colgroup.querySelector(`col[data-col="${k}"]`);
        if (headerEl) {
          const px = Math.max(MIN_COL_WIDTH_PX, Math.round(headerEl.getBoundingClientRect().width));
          state.columnWidths[k] = px;
          if (colElItem) colElItem.style.width = `${px}px`;
        }
      });
      checkCol.style.width = `${CHECK_COL_WIDTH_PX}px`;
      syncTableWidth(table);

      const startX = e.clientX;
      const startWidth = state.columnWidths[key];
      const colEl = colgroup.querySelector(`col[data-col="${key}"]`);

      th.draggable = false;
      resizeHandle.classList.add('resizing');
      document.body.classList.add('is-resizing-col');

      const onMove = (moveEvt) => {
        const nextWidth = Math.max(
          MIN_COL_WIDTH_PX,
          Math.round(startWidth + (moveEvt.clientX - startX))
        );
        state.columnWidths[key] = nextWidth;
        if (colEl) colEl.style.width = `${nextWidth}px`;
        syncTableWidth(table);
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        resizeHandle.classList.remove('resizing');
        document.body.classList.remove('is-resizing-col');
        th.draggable = true;
        lastDragEnd = Date.now();
        saveColumnWidthsState();
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    th.appendChild(resizeHandle);

    tr.appendChild(th);
  });

  head.appendChild(tr);
}

function renderFoot(foot, visibleItems) {
  const visibleSum = visibleItems.reduce((acc, it) => acc + it.value, 0);
  const countText =
    visibleItems.length === 1 ? '1 item exibido' : `${visibleItems.length} itens exibidos`;

  foot.innerHTML = '';
  const tr = document.createElement('tr');
  const allCols = ['check', ...state.columnOrder];
  const valueIdx = allCols.indexOf('value');

  const createSumCell = () => {
    const tdSum = document.createElement('td');
    tdSum.className = 'sum-cell';
    const lbl = document.createElement('span');
    lbl.className = 'sum-label';
    lbl.textContent = 'Soma';
    const val = document.createElement('span');
    val.className = 'sum-value';
    val.textContent = formatBRL(visibleSum);
    tdSum.appendChild(lbl);
    tdSum.appendChild(val);
    return tdSum;
  };

  if (valueIdx > 1) {
    const tdMeta = document.createElement('td');
    tdMeta.colSpan = valueIdx;
    tdMeta.className = 'sum-meta';
    tdMeta.textContent = countText;
    tr.appendChild(tdMeta);
    tr.appendChild(createSumCell());

    const remaining = allCols.length - valueIdx - 1;
    if (remaining > 0) {
      const tdRest = document.createElement('td');
      tdRest.colSpan = remaining;
      tr.appendChild(tdRest);
    }
  } else if (valueIdx === 1) {
    tr.appendChild(document.createElement('td'));
    tr.appendChild(createSumCell());
    const tdMeta = document.createElement('td');
    tdMeta.colSpan = allCols.length - 2;
    tdMeta.className = 'sum-meta';
    tdMeta.textContent = countText;
    tr.appendChild(tdMeta);
  } else {
    const tdMeta = document.createElement('td');
    tdMeta.colSpan = allCols.length;
    tdMeta.className = 'sum-meta';
    tdMeta.textContent = countText;
    tr.appendChild(tdMeta);
  }

  foot.appendChild(tr);
}

function createLinkAnchor(safeHref) {
  const a = document.createElement('a');
  a.className = 'cell-link-anchor';
  a.href = safeHref;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = safeHref;
  a.appendChild(ICONS.link(13));
  const lbl = document.createElement('span');
  lbl.className = 'cell-link-label';
  lbl.textContent = formatLinkLabel(safeHref);
  a.appendChild(lbl);
  a.appendChild(ICONS.externalLink(11));
  a.addEventListener('click', (e) => e.stopPropagation());
  return a;
}

function buildCell(key, item, isTrash, openTagPopover) {
  const def = getColumnDef(key);

  // Coluna customizada
  if (def && def.isCustom) {
    const td = document.createElement('td');
    const rawVal = item.custom && item.custom[key] !== undefined ? item.custom[key] : '';
    const isNum = def.type === 'number' || def.type === 'currency';
    if (isNum) td.className = 'cell-val';
    if (def.type === 'date') td.className = 'cell-date';
    if (!isTrash) td.classList.add('editable-cell');

    if (def.type === 'date') {
      if (rawVal) {
        td.textContent = formatDatePT(String(rawVal), state.dateFormat);
      } else if (!isTrash) {
        const hint = document.createElement('span');
        hint.className = 'cell-empty-hint';
        hint.textContent = '+ Data';
        td.appendChild(hint);
      }
      if (!isTrash) td.addEventListener('click', () => startDateCellEdit(td, item, key, true));
      return td;
    }

    if (def.type === 'link') {
      if (rawVal) {
        const safeHref = extractSafeHref(rawVal);
        if (safeHref) {
          const wrap = document.createElement('div');
          wrap.className = 'link-cell-wrap';
          wrap.appendChild(createLinkAnchor(safeHref));
          if (!isTrash) {
            const miniEdit = document.createElement('button');
            miniEdit.type = 'button';
            miniEdit.className = 'cell-mini-edit';
            miniEdit.title = 'Editar link';
            miniEdit.appendChild(ICONS.pencil(12));
            miniEdit.addEventListener('click', (e) => {
              e.stopPropagation();
              startTextCellEdit(td, item, key, { isCustom: true });
            });
            wrap.appendChild(miniEdit);
          }
          td.appendChild(wrap);
        } else {
          td.textContent = String(rawVal);
        }
      } else if (!isTrash) {
        const hint = document.createElement('span');
        hint.className = 'cell-empty-hint';
        hint.textContent = '+';
        td.appendChild(hint);
      }
      if (!isTrash) td.addEventListener('click', () => startTextCellEdit(td, item, key, { isCustom: true }));
      return td;
    }

    if (def.type === 'currency') {
      td.textContent = rawVal === '' ? '' : formatBRL(parseBRL(rawVal));
    } else if (def.type === 'number') {
      td.textContent = rawVal === '' ? '' : String(rawVal);
    } else if (rawVal) {
      td.textContent = String(rawVal);
    } else if (!isTrash) {
      const hint = document.createElement('span');
      hint.className = 'cell-empty-hint';
      hint.textContent = '+';
      td.appendChild(hint);
    }

    if (!isTrash) {
      td.addEventListener('click', () =>
        startTextCellEdit(td, item, key, {
          isCustom: true,
          numeric: isNum,
          currency: def.type === 'currency',
        })
      );
    }
    return td;
  }

  if (key === 'priority') {
    const td = document.createElement('td');
    const prioMeta = getPriorityMeta(item.priority);
    td.appendChild(
      createTagButton(
        item.priority,
        prioMeta ? prioMeta.color : 'gray',
        '+ Prioridade',
        isTrash,
        (btn) => openTagPopover(btn, item, 'priority')
      )
    );
    return td;
  }

  if (key === 'horizon') {
    const td = document.createElement('td');
    const hMeta = getHorizonMeta(item.horizon);
    td.appendChild(
      createTagButton(
        hMeta.label,
        hMeta.color,
        '+ Horizonte',
        isTrash,
        (btn) => openTagPopover(btn, item, 'horizon')
      )
    );
    return td;
  }

  if (key === 'item') {
    const td = document.createElement('td');
    if (!isTrash) {
      td.className = 'editable-cell';
      td.title = 'Clique para editar o nome';
    }
    const nameSpan = document.createElement('span');
    nameSpan.className = 'item-name-text';
    nameSpan.textContent = item.item;
    td.appendChild(nameSpan);
    if (!isTrash) {
      td.addEventListener('click', () =>
        startTextCellEdit(td, item, 'item', { required: true, isItem: true })
      );
    }
    return td;
  }

  if (key === 'value') {
    const td = document.createElement('td');
    td.className = `cell-val${isTrash ? '' : ' editable-cell'}`;
    if (!isTrash) td.title = 'Clique para editar o valor';
    td.textContent = formatBRL(item.value);
    if (!isTrash) {
      td.addEventListener('click', () =>
        startTextCellEdit(td, item, 'value', {
          numeric: true,
          currency: true,
          placeholder: '0,00',
        })
      );
    }
    return td;
  }

  if (key === 'category') {
    const td = document.createElement('td');
    const catMeta = getCategoryMeta(item.category);
    td.appendChild(
      createTagButton(
        item.category,
        catMeta ? catMeta.color : 'gray',
        '+ Categoria',
        isTrash,
        (btn) => openTagPopover(btn, item, 'category')
      )
    );
    return td;
  }

  if (key === 'status') {
    const td = document.createElement('td');
    const statusMeta = getStatusMeta(item.status);
    td.appendChild(
      createTagButton(
        item.status,
        statusMeta ? statusMeta.color : 'gray',
        '+ Status',
        isTrash,
        (btn) => openTagPopover(btn, item, 'status')
      )
    );
    return td;
  }

  if (key === 'targetDate') {
    const td = document.createElement('td');
    td.className = `cell-date${isTrash ? '' : ' editable-cell'}`;
    if (!isTrash) td.title = 'Clique para definir ou alterar a data';
    if (item.targetDate) {
      td.textContent = formatDatePT(item.targetDate, state.dateFormat);
    } else if (!isTrash) {
      const hint = document.createElement('span');
      hint.className = 'cell-empty-hint';
      hint.textContent = '+ Data';
      td.appendChild(hint);
    }
    if (!isTrash) {
      td.addEventListener('click', () => startDateCellEdit(td, item, 'targetDate', false));
    }
    return td;
  }

  if (key === 'link') {
    const td = document.createElement('td');
    if (!isTrash) {
      td.className = 'editable-cell';
      td.title = 'Clique para editar o link ou local';
    }
    if (item.link) {
      const safeHref = extractSafeHref(item.link);
      if (safeHref) {
        const wrap = document.createElement('div');
        wrap.className = 'link-cell-wrap';
        wrap.appendChild(createLinkAnchor(safeHref));

        if (!isTrash) {
          const miniEdit = document.createElement('button');
          miniEdit.type = 'button';
          miniEdit.className = 'cell-mini-edit';
          miniEdit.title = 'Editar link';
          miniEdit.appendChild(ICONS.pencil(12));
          miniEdit.addEventListener('click', (e) => {
            e.stopPropagation();
            startTextCellEdit(td, item, 'link', { placeholder: 'URL ou onde comprar...' });
          });
          wrap.appendChild(miniEdit);
        }

        td.appendChild(wrap);
      } else {
        const span = document.createElement('span');
        span.className = 'cell-link-text';
        span.textContent = item.link;
        td.appendChild(span);
      }
    } else if (!isTrash) {
      const hint = document.createElement('span');
      hint.className = 'cell-empty-hint';
      hint.textContent = '+ Link / local';
      td.appendChild(hint);
    }
    if (!isTrash) {
      td.addEventListener('click', () =>
        startTextCellEdit(td, item, 'link', { placeholder: 'URL ou onde comprar...' })
      );
    }
    return td;
  }

  const td = document.createElement('td');
  td.className = `cell-notes${isTrash ? '' : ' editable-cell'}`;
  if (!isTrash) td.title = 'Clique para editar as notas';
  if (item.notes) {
    td.textContent = item.notes;
  } else if (!isTrash) {
    const hint = document.createElement('span');
    hint.className = 'cell-empty-hint';
    hint.textContent = '+ Nota';
    td.appendChild(hint);
  }
  if (!isTrash) {
    td.addEventListener('click', () =>
      startTextCellEdit(td, item, 'notes', { multiline: true, placeholder: 'Observações...' })
    );
  }
  return td;
}

export function renderTable(visibleItems, { openRowActionPopover, openTagPopover }) {
  const els = getTableEls();
  if (!els.body || !els.head || !els.colgroup || !els.foot) return;

  renderStructure(els);
  renderFoot(els.foot, visibleItems);

  els.body.innerHTML = '';

  if (visibleItems.length === 0) {
    const tr = document.createElement('tr');
    tr.className = 'empty-row';
    const td = document.createElement('td');
    td.colSpan = state.columnOrder.length + 1;
    if (state.activeTab === 'trash') {
      td.textContent =
        state.trash.length === 0
          ? 'Nenhum item excluído. Itens excluídos ficam salvos aqui por precaução.'
          : 'Nenhum item excluído corresponde aos filtros atuais.';
    } else if (state.activeTab === 'bought') {
      td.textContent = 'Nenhum item comprado por aqui ainda.';
    } else {
      td.textContent =
        getTabSource().length === 0
          ? 'Tudo comprado! Clique em "+ Novo item" para adicionar mais.'
          : 'Nenhum item corresponde aos filtros atuais.';
    }
    tr.appendChild(td);
    els.body.appendChild(tr);
    return;
  }

  const isTrash = state.activeTab === 'trash';

  visibleItems.forEach((item) => {
    const tr = document.createElement('tr');
    if (state.activeTab === 'bought') tr.classList.add('is-bought');
    if (isTrash) tr.classList.add('is-trash-row');

    const tdCheck = document.createElement('td');
    tdCheck.className = 'check-cell';
    if (item.priority === 'Essencial') {
      const bar = document.createElement('span');
      bar.className = 'priority-bar is-essential';
      bar.setAttribute('aria-hidden', 'true');
      tdCheck.appendChild(bar);
    } else if (item.priority === 'Importante') {
      const bar = document.createElement('span');
      bar.className = 'priority-bar is-important';
      bar.setAttribute('aria-hidden', 'true');
      tdCheck.appendChild(bar);
    }
    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    if (state.activeTab === 'bought') {
      checkBtn.className = 'row-check-btn is-checked';
      checkBtn.appendChild(ICONS.check(11));
      checkBtn.title = 'Opções (voltar para A Comprar, editar ou excluir)';
    } else if (isTrash) {
      checkBtn.className = 'row-check-btn is-trash';
      checkBtn.appendChild(ICONS.restore(11));
      checkBtn.title = 'Opções (restaurar ou excluir permanentemente)';
    } else {
      checkBtn.className = 'row-check-btn';
      checkBtn.title = 'Opções (marcar comprado, editar ou excluir)';
    }
    checkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRowActionPopover(checkBtn, item);
    });
    tdCheck.appendChild(checkBtn);
    tr.appendChild(tdCheck);

    state.columnOrder.forEach((key) => {
      tr.appendChild(buildCell(key, item, isTrash, openTagPopover));
    });

    els.body.appendChild(tr);
  });
}
