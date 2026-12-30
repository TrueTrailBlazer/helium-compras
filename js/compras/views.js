// --- Modo alternativo de visualização: Quadro Kanban ---
import { formatBRL, formatDatePT, extractSafeHref, formatLinkLabel, sanitizeColor } from '../core/utils.js';
import { ICONS } from '../ui/icons.js';
import { showToast } from '../ui/toast.js';
import { HORIZON_OPTIONS } from './constants.js';
import {
  state,
  getPriorityMeta,
  getStatusMeta,
  getCategoryMeta,
  setItemHorizon,
  quickAddItem,
} from './store.js';

let draggedItemId = null;

function createInlineTag(label, color, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = label ? `tag-btn tag-${sanitizeColor(color)}` : 'tag-btn tag-empty';
  const text = document.createElement('span');
  text.className = 'tag-text';
  text.textContent = label;
  btn.appendChild(text);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(btn);
  });
  return btn;
}

function createCheckButton(item, openRowActionPopover) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'row-check-btn';
  btn.appendChild(ICONS.check(12));
  btn.title = 'Opções (marcar comprado, editar ou excluir)';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openRowActionPopover(btn, item);
  });
  return btn;
}

// --- Quadro Kanban (3 colunas com drag-and-drop) ---
export function renderBoardView(
  container,
  visibleItems,
  { openItemModal, openRowActionPopover, openTagPopover }
) {
  container.innerHTML = '';
  const grid = document.createElement('div');
  grid.className = 'board-grid';

  HORIZON_OPTIONS.forEach((h) => {
    const colItems = visibleItems.filter((it) => it.horizon === h.value);
    const colSum = colItems.reduce((acc, it) => acc + it.value, 0);

    const col = document.createElement('div');
    col.className = `board-col board-col-${h.value}`;
    col.dataset.horizon = h.value;

    // Header da coluna
    const header = document.createElement('div');
    header.className = 'board-col-header';

    const headerLeft = document.createElement('div');
    headerLeft.className = 'board-col-title-wrap';
    const badge = document.createElement('span');
    badge.className = `tag-btn tag-${h.color}`;
    badge.textContent = h.label;
    const count = document.createElement('span');
    count.className = 'board-col-count';
    count.textContent = String(colItems.length);
    headerLeft.appendChild(badge);
    headerLeft.appendChild(count);

    const sumEl = document.createElement('span');
    sumEl.className = 'board-col-sum';
    sumEl.textContent = formatBRL(colSum);

    header.appendChild(headerLeft);
    header.appendChild(sumEl);
    col.appendChild(header);

    // Zona de cards (drop target)
    const cardsWrap = document.createElement('div');
    cardsWrap.className = 'board-cards';

    const handleDragOver = (e) => {
      if (!draggedItemId) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      col.classList.add('drag-over');
    };
    const handleDragLeave = (e) => {
      if (!col.contains(e.relatedTarget)) {
        col.classList.remove('drag-over');
      }
    };
    const handleDrop = (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = draggedItemId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      draggedItemId = null;
      if (!id) return;
      const targetItem = state.items.find((it) => it.id === id);
      if (targetItem && setItemHorizon(targetItem, h.value)) {
        showToast(`Movido para ${h.label}`);
      }
    };

    col.addEventListener('dragover', handleDragOver);
    col.addEventListener('dragleave', handleDragLeave);
    col.addEventListener('drop', handleDrop);

    if (colItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'board-empty';
      empty.textContent = 'Arraste um item para cá ou adicione abaixo';
      cardsWrap.appendChild(empty);
    } else {
      colItems.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'board-card';
        card.draggable = true;
        card.dataset.id = item.id;

        card.addEventListener('dragstart', (e) => {
          draggedItemId = item.id;
          card.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', item.id);
          }
        });
        card.addEventListener('dragend', () => {
          draggedItemId = null;
          card.classList.remove('dragging');
          grid.querySelectorAll('.board-col').forEach((c) => c.classList.remove('drag-over'));
        });
        card.addEventListener('click', () => openItemModal(item));

        const top = document.createElement('div');
        top.className = 'board-card-top';
        top.appendChild(createCheckButton(item, openRowActionPopover));

        const title = document.createElement('span');
        title.className = 'board-card-title';
        title.textContent = item.item;
        top.appendChild(title);

        if (item.value > 0) {
          const val = document.createElement('span');
          val.className = 'board-card-val';
          val.textContent = formatBRL(item.value);
          top.appendChild(val);
        }
        card.appendChild(top);

        const tags = document.createElement('div');
        tags.className = 'board-card-tags';
        tags.appendChild(
          createInlineTag(h.label, h.color, (btn) => openTagPopover(btn, item, 'horizon'))
        );
        if (item.priority) {
          const pMeta = getPriorityMeta(item.priority);
          tags.appendChild(
            createInlineTag(item.priority, pMeta ? pMeta.color : 'gray', (btn) =>
              openTagPopover(btn, item, 'priority')
            )
          );
        }
        if (item.category) {
          const cMeta = getCategoryMeta(item.category);
          tags.appendChild(
            createInlineTag(item.category, cMeta ? cMeta.color : 'gray', (btn) =>
              openTagPopover(btn, item, 'category')
            )
          );
        }
        if (item.status) {
          const sMeta = getStatusMeta(item.status);
          tags.appendChild(
            createInlineTag(item.status, sMeta ? sMeta.color : 'gray', (btn) =>
              openTagPopover(btn, item, 'status')
            )
          );
        }
        if (tags.children.length > 0) {
          card.appendChild(tags);
        }

        if (item.link || item.targetDate || item.notes) {
          const foot = document.createElement('div');
          foot.className = 'board-card-foot';

          if (item.link) {
            const safeHref = extractSafeHref(item.link);
            if (safeHref) {
              const a = document.createElement('a');
              a.className = 'cell-link-anchor board-card-link';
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
              foot.appendChild(a);
            } else {
              const loc = document.createElement('span');
              loc.className = 'board-card-meta';
              loc.textContent = item.link;
              foot.appendChild(loc);
            }
          }

          if (item.targetDate) {
            const d = document.createElement('span');
            d.className = 'board-card-meta';
            d.textContent = formatDatePT(item.targetDate, state.dateFormat);
            foot.appendChild(d);
          }

          if (item.notes) {
            const n = document.createElement('span');
            n.className = 'board-card-notes';
            n.textContent = item.notes;
            foot.appendChild(n);
          }

          card.appendChild(foot);
        }

        cardsWrap.appendChild(card);
      });
    }

    col.appendChild(cardsWrap);

    // Captura rápida no rodapé de cada coluna
    const quickForm = document.createElement('form');
    quickForm.className = 'board-quick-form';
    const quickPlus = document.createElement('span');
    quickPlus.className = 'board-quick-plus';
    quickPlus.textContent = '+';
    const quickInput = document.createElement('input');
    quickInput.type = 'text';
    quickInput.placeholder = `Adicionar em ${h.label}...`;
    quickInput.autocomplete = 'off';
    quickForm.appendChild(quickPlus);
    quickForm.appendChild(quickInput);
    quickForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (quickAddItem(quickInput.value, h.value)) {
        quickInput.value = '';
      }
    });
    col.appendChild(quickForm);

    grid.appendChild(col);
  });

  container.appendChild(grid);
}
