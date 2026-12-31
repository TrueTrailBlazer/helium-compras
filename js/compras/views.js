// --- Vistas alternativas Stitch: Quadro, Lista Mobile, Comprados e Excluídos ---
import {
  formatBRL,
  formatDatePT,
  formatDeletedAt,
  extractSafeHref,
  formatLinkLabel,
  sanitizeColor,
} from '../core/utils.js';
import { ICONS } from '../ui/icons.js';
import { showToast } from '../ui/toast.js';
import { HORIZON_OPTIONS } from './constants.js';
import {
  state,
  getHorizonMeta,
  getStatusMeta,
  getCategoryMeta,
  setItemHorizon,
  quickAddItem,
  moveItemToPending,
  restoreFromTrash,
  deletePermanently,
  emptyTrash,
} from './store.js';

let draggedItemId = null;
const mobileCollapsedHorizons = new Set(['soon', 'goal']);

function createDot(color) {
  const dot = document.createElement('span');
  dot.className = `dot dot-${sanitizeColor(color)}`;
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}

function getPriorityAccentClass(priority) {
  if (priority === 'Essencial') return 'is-essential';
  if (priority === 'Importante') return 'is-important';
  return '';
}

function createCheckButton(item, openRowActionPopover, { checked = false } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `row-check-btn${checked ? ' is-checked' : ''}`;
  btn.title = checked
    ? 'Opções (voltar para A Comprar, editar ou excluir)'
    : 'Opções (marcar comprado, editar ou excluir)';
  btn.setAttribute('aria-label', btn.title);
  if (checked) btn.appendChild(ICONS.check(11));
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openRowActionPopover(btn, item);
  });
  return btn;
}

function appendMetadataLine(parent, item, { extraText = '', includeStatus = true } = {}) {
  const parts = [];
  if (item.category) parts.push(item.category);
  if (includeStatus && item.status) parts.push(item.status);
  if (extraText) parts.push(extraText);
  if (item.targetDate && !extraText) parts.push(formatDatePT(item.targetDate, state.dateFormat));

  let linkEl = null;
  if (item.link) {
    const safeHref = extractSafeHref(item.link);
    if (safeHref) {
      linkEl = document.createElement('a');
      linkEl.className = 'inline-meta-link';
      linkEl.href = safeHref;
      linkEl.target = '_blank';
      linkEl.rel = 'noopener noreferrer';
      linkEl.title = safeHref;
      linkEl.textContent = formatLinkLabel(safeHref);
      linkEl.addEventListener('click', (e) => e.stopPropagation());
    } else {
      parts.push(item.link);
    }
  }

  if (item.notes) {
    parts.push(item.notes);
  }

  if (parts.length === 0 && !linkEl) return;

  const meta = document.createElement('div');
  meta.className = 'row-meta-line';

  const catMeta = item.category ? getCategoryMeta(item.category) : null;
  const statusMeta = includeStatus && item.status ? getStatusMeta(item.status) : null;
  const dotColor = catMeta ? catMeta.color : statusMeta ? statusMeta.color : 'gray';
  meta.appendChild(createDot(dotColor));

  const textWrap = document.createElement('span');
  textWrap.className = 'row-meta-text';
  textWrap.textContent = parts.join(' · ');
  if (linkEl) {
    if (parts.length > 0) textWrap.appendChild(document.createTextNode(' · '));
    textWrap.appendChild(linkEl);
  }
  meta.appendChild(textWrap);
  parent.appendChild(meta);
}

// --- 1. Quadro Kanban Minimalista (desktop 3 colunas / mobile acordeões) ---
export function renderBoardView(
  container,
  visibleItems,
  { openItemModal, openRowActionPopover, isMobile = false }
) {
  container.innerHTML = '';
  const grid = document.createElement('div');
  grid.className = 'board-grid';

  HORIZON_OPTIONS.forEach((h) => {
    const colItems = visibleItems.filter((it) => it.horizon === h.value);
    const colSum = colItems.reduce((acc, it) => acc + it.value, 0);
    const isCollapsed = isMobile && mobileCollapsedHorizons.has(h.value);

    const col = document.createElement('section');
    col.className = `board-col board-col-${h.value}${isCollapsed ? ' is-collapsed' : ''}`;
    col.dataset.horizon = h.value;

    // Header da coluna (vira toggle de acordeão no mobile)
    const header = document.createElement('div');
    header.className = 'board-col-header';
    if (isMobile) {
      header.setAttribute('role', 'button');
      header.setAttribute('tabindex', '0');
      header.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    }

    const headerLeft = document.createElement('div');
    headerLeft.className = 'board-col-title-wrap';
    headerLeft.appendChild(createDot(h.color));

    const titleEl = document.createElement('h2');
    titleEl.className = 'board-col-title';
    titleEl.textContent = h.label;

    const countEl = document.createElement('span');
    countEl.className = 'board-col-count';
    countEl.textContent = String(colItems.length);

    headerLeft.appendChild(titleEl);
    headerLeft.appendChild(countEl);

    const headerRight = document.createElement('div');
    headerRight.className = 'board-col-header-right';
    const sumEl = document.createElement('span');
    sumEl.className = 'board-col-sum';
    sumEl.textContent = formatBRL(colSum);
    headerRight.appendChild(sumEl);

    const chevron = document.createElement('span');
    chevron.className = 'board-col-chevron';
    chevron.appendChild(ICONS.chevronDown(15));
    headerRight.appendChild(chevron);

    header.appendChild(headerLeft);
    header.appendChild(headerRight);

    if (isMobile) {
      const toggleCollapse = () => {
        if (mobileCollapsedHorizons.has(h.value)) {
          mobileCollapsedHorizons.delete(h.value);
          col.classList.remove('is-collapsed');
          header.setAttribute('aria-expanded', 'true');
        } else {
          mobileCollapsedHorizons.add(h.value);
          col.classList.add('is-collapsed');
          header.setAttribute('aria-expanded', 'false');
        }
      };
      header.addEventListener('click', toggleCollapse);
      header.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCollapse();
        }
      });
    }

    col.appendChild(header);

    const body = document.createElement('div');
    body.className = 'board-col-body';

    // Zona de linhas (drop target)
    const list = document.createElement('ul');
    list.className = 'board-list';

    col.addEventListener('dragover', (e) => {
      if (!draggedItemId) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', (e) => {
      if (!col.contains(e.relatedTarget)) col.classList.remove('drag-over');
    });
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = draggedItemId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      draggedItemId = null;
      if (!id) return;
      const targetItem = state.items.find((it) => it.id === id);
      if (targetItem && setItemHorizon(targetItem, h.value)) {
        showToast(`Movido para ${h.label}`);
      }
    });

    if (colItems.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'board-empty';
      empty.textContent = 'Nenhum item corresponde aos filtros ativos.';
      list.appendChild(empty);
    } else {
      colItems.forEach((item) => {
        const li = document.createElement('li');
        li.className = 'board-row';
        li.draggable = !isMobile;
        li.dataset.id = item.id;

        const accentClass = getPriorityAccentClass(item.priority);
        if (accentClass) {
          const bar = document.createElement('span');
          bar.className = `priority-bar ${accentClass}`;
          bar.setAttribute('aria-hidden', 'true');
          li.appendChild(bar);
        }

        if (!isMobile) {
          li.addEventListener('dragstart', (e) => {
            draggedItemId = item.id;
            li.classList.add('dragging');
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', item.id);
            }
          });
          li.addEventListener('dragend', () => {
            draggedItemId = null;
            li.classList.remove('dragging');
            grid.querySelectorAll('.board-col').forEach((c) => c.classList.remove('drag-over'));
          });
        }

        li.addEventListener('click', () => openItemModal(item));

        const top = document.createElement('div');
        top.className = 'row-top-line';

        const left = document.createElement('div');
        left.className = 'row-title-wrap';
        left.appendChild(createCheckButton(item, openRowActionPopover));

        const title = document.createElement('span');
        title.className = 'row-title';
        title.textContent = item.item;
        left.appendChild(title);

        top.appendChild(left);

        if (item.value > 0) {
          const val = document.createElement('span');
          val.className = 'row-price';
          val.textContent = formatBRL(item.value);
          top.appendChild(val);
        }

        li.appendChild(top);
        appendMetadataLine(li, item);
        list.appendChild(li);
      });
    }

    body.appendChild(list);

    // Captura rápida no rodapé da coluna
    const quickForm = document.createElement('form');
    quickForm.className = 'inline-quick-add';
    const plus = document.createElement('span');
    plus.className = 'inline-quick-plus';
    plus.setAttribute('aria-hidden', 'true');
    plus.textContent = '+';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = `Adicionar em ${h.label}...`;
    input.setAttribute('aria-label', `Adicionar item em ${h.label}`);
    input.autocomplete = 'off';
    quickForm.appendChild(plus);
    quickForm.appendChild(input);
    quickForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (quickAddItem(input.value, h.value)) {
        input.value = '';
      }
    });
    body.appendChild(quickForm);

    col.appendChild(body);
    grid.appendChild(col);
  });

  container.appendChild(grid);
}

// --- 2. Tabela Mobile (lista plana de 2 linhas com horizonte colorido) ---
export function renderMobileTableView(container, visibleItems, { openItemModal, openRowActionPopover }) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'mobile-list-view';

  const list = document.createElement('ul');
  list.className = 'flat-list';

  if (visibleItems.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'board-empty';
    empty.textContent = 'Nenhum item corresponde aos filtros atuais.';
    list.appendChild(empty);
  } else {
    visibleItems.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'flat-row mobile-item-row';
      li.addEventListener('click', () => openItemModal(item));

      const accentClass = getPriorityAccentClass(item.priority);
      if (accentClass) {
        const bar = document.createElement('span');
        bar.className = `priority-bar ${accentClass}`;
        bar.setAttribute('aria-hidden', 'true');
        li.appendChild(bar);
      }

      const top = document.createElement('div');
      top.className = 'row-top-line';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'row-title-wrap';
      titleWrap.appendChild(createCheckButton(item, openRowActionPopover));

      const name = document.createElement('span');
      name.className = 'row-title';
      name.textContent = item.item;
      titleWrap.appendChild(name);

      top.appendChild(titleWrap);

      if (item.value > 0) {
        const price = document.createElement('span');
        price.className = 'row-price';
        price.textContent = formatBRL(item.value);
        top.appendChild(price);
      }

      li.appendChild(top);

      // Linha 2: Horizonte colorido · Categoria / Link / Nota
      const hMeta = getHorizonMeta(item.horizon);
      const metaLine = document.createElement('p');
      metaLine.className = 'mobile-item-meta';

      const hSpan = document.createElement('span');
      hSpan.className = `h-text h-${sanitizeColor(hMeta.color)}`;
      hSpan.textContent = hMeta.label;
      metaLine.appendChild(hSpan);

      const extras = [];
      if (item.category) extras.push(item.category);
      if (item.link) {
        const safeHref = extractSafeHref(item.link);
        if (safeHref) extras.push(formatLinkLabel(safeHref));
        else extras.push(item.link);
      } else if (item.notes) {
        extras.push(item.notes);
      } else if (item.status) {
        extras.push(item.status);
      }

      if (extras.length > 0) {
        metaLine.appendChild(document.createTextNode(` · ${extras.join(' · ')}`));
      }
      li.appendChild(metaLine);
      list.appendChild(li);
    });
  }

  wrap.appendChild(list);

  const quickForm = document.createElement('form');
  quickForm.className = 'inline-quick-add';
  const plus = document.createElement('span');
  plus.className = 'inline-quick-plus';
  plus.setAttribute('aria-hidden', 'true');
  plus.textContent = '+';
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Adicionar item...';
  input.setAttribute('aria-label', 'Adicionar item');
  input.autocomplete = 'off';
  quickForm.appendChild(plus);
  quickForm.appendChild(input);
  quickForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (quickAddItem(input.value, 'now')) {
      input.value = '';
    }
  });
  wrap.appendChild(quickForm);

  container.appendChild(wrap);
}

// --- 3. Tela Comprados (lista plana minimalista) ---
export function renderBoughtView(container, visibleItems, { openItemModal, openRowActionPopover }) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'flat-list-view';

  const totalSum = visibleItems.reduce((acc, it) => acc + it.value, 0);

  const header = document.createElement('div');
  header.className = 'board-col-header';
  const left = document.createElement('div');
  left.className = 'board-col-title-wrap';
  left.appendChild(createDot('green'));
  const title = document.createElement('h2');
  title.className = 'board-col-title';
  title.textContent = 'Itens concluídos';
  const count = document.createElement('span');
  count.className = 'board-col-count';
  count.textContent = String(visibleItems.length);
  left.appendChild(title);
  left.appendChild(count);

  const sum = document.createElement('span');
  sum.className = 'board-col-sum is-bright';
  sum.textContent = formatBRL(totalSum);
  header.appendChild(left);
  header.appendChild(sum);
  wrap.appendChild(header);

  const list = document.createElement('ul');
  list.className = 'flat-list';

  if (visibleItems.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'board-empty';
    empty.textContent = 'Nenhum item comprado por aqui ainda.';
    list.appendChild(empty);
  } else {
    visibleItems.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'flat-row bought-row';
      li.addEventListener('click', () => openItemModal(item));

      const top = document.createElement('div');
      top.className = 'row-top-line';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'row-title-wrap';
      titleWrap.appendChild(createCheckButton(item, openRowActionPopover, { checked: true }));
      const itemName = document.createElement('span');
      itemName.className = 'row-title is-done';
      itemName.textContent = item.item;
      titleWrap.appendChild(itemName);

      const right = document.createElement('div');
      right.className = 'row-right-actions';

      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'row-inline-action row-hover-action bought-undo-btn';
      undoBtn.textContent = 'Desfazer';
      undoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveItemToPending(item);
      });

      const price = document.createElement('span');
      price.className = 'row-price';
      price.textContent = formatBRL(item.value);

      right.appendChild(undoBtn);
      right.appendChild(price);

      top.appendChild(titleWrap);
      top.appendChild(right);
      li.appendChild(top);

      const dateLabel = item.targetDate
        ? `Comprado em ${formatDatePT(item.targetDate, state.dateFormat)}`
        : 'Comprado';
      appendMetadataLine(li, item, { extraText: dateLabel, includeStatus: false });
      list.appendChild(li);
    });
  }

  wrap.appendChild(list);
  container.appendChild(wrap);
}

// --- 4. Tela Excluídos (lista plana com restaurar / excluir) ---
export function renderTrashView(container, visibleItems) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'flat-list-view';

  const header = document.createElement('div');
  header.className = 'board-col-header';
  const left = document.createElement('div');
  left.className = 'board-col-title-wrap';
  left.appendChild(createDot('red'));
  const title = document.createElement('h2');
  title.className = 'board-col-title';
  title.textContent = 'Itens descartados';
  const count = document.createElement('span');
  count.className = 'board-col-count';
  count.textContent = String(visibleItems.length);
  left.appendChild(title);
  left.appendChild(count);
  header.appendChild(left);

  if (state.trash.length > 0) {
    const emptyBtn = document.createElement('button');
    emptyBtn.type = 'button';
    emptyBtn.className = 'row-inline-action is-danger-hover';
    emptyBtn.textContent = 'Esvaziar lixeira';
    emptyBtn.addEventListener('click', emptyTrash);
    header.appendChild(emptyBtn);
  }
  wrap.appendChild(header);

  const list = document.createElement('ul');
  list.className = 'flat-list';

  if (visibleItems.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'board-empty';
    empty.textContent =
      state.trash.length === 0
        ? 'Nenhum item excluído. Itens excluídos ficam salvos aqui por precaução.'
        : 'Nenhum item excluído corresponde aos filtros atuais.';
    list.appendChild(empty);
  } else {
    visibleItems.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'flat-row is-trash';

      const top = document.createElement('div');
      top.className = 'row-top-line';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'row-title-wrap';
      const trashIcon = document.createElement('span');
      trashIcon.className = 'trash-row-icon';
      trashIcon.appendChild(ICONS.trash(14));
      titleWrap.appendChild(trashIcon);

      const itemName = document.createElement('span');
      itemName.className = 'row-title is-muted';
      itemName.textContent = item.item;
      titleWrap.appendChild(itemName);

      const right = document.createElement('div');
      right.className = 'row-right-actions';

      const price = document.createElement('span');
      price.className = 'row-price is-muted';
      price.textContent = formatBRL(item.value);

      right.appendChild(price);
      top.appendChild(titleWrap);
      top.appendChild(right);
      li.appendChild(top);

      const delText = item.deletedAt ? `Excluído em ${formatDeletedAt(item.deletedAt)}` : 'Excluído';
      appendMetadataLine(li, item, { extraText: delText, includeStatus: false });

      const actions = document.createElement('div');
      actions.className = 'trash-row-actions';

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'row-inline-action trash-restore-btn is-success-hover';
      restoreBtn.textContent = 'Restaurar';
      restoreBtn.addEventListener('click', () => restoreFromTrash(item));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'row-inline-action trash-delete-btn is-danger-hover';
      deleteBtn.textContent = 'Excluir';
      deleteBtn.addEventListener('click', () => deletePermanently(item));

      actions.appendChild(restoreBtn);
      actions.appendChild(deleteBtn);
      li.appendChild(actions);

      list.appendChild(li);
    });
  }

  wrap.appendChild(list);
  container.appendChild(wrap);
}
