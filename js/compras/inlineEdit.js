// --- Edição inline transparente nas células da tabela ---
import { parseBRL } from '../core/utils.js';
import { closePopover } from '../ui/popover.js';
import { state, updateItemField, notify } from './store.js';

export function startTextCellEdit(td, item, field, options = {}) {
  if (state.activeTab === 'trash' || td.dataset.editing === '1') return;
  closePopover();
  td.dataset.editing = '1';

  const {
    multiline = false,
    numeric = false,
    currency = false,
    required = false,
    placeholder = '',
    isCustom = false,
    isItem = false,
  } = options;

  const currentRaw = isCustom
    ? (item.custom && item.custom[field] !== undefined ? item.custom[field] : '')
    : item[field];

  const prevValue = currency
    ? currentRaw !== '' && Number(currentRaw) > 0
      ? parseBRL(currentRaw).toFixed(2).replace('.', ',')
      : ''
    : numeric
      ? currentRaw === ''
        ? ''
        : String(currentRaw)
      : String(currentRaw || '');

  const input = document.createElement(multiline ? 'textarea' : 'input');
  if (!multiline) input.type = 'text';
  input.className = multiline
    ? 'inline-cell-textarea'
    : `inline-cell-input${numeric ? ' num' : ''}${isItem ? ' is-item' : ''}`;
  input.value = prevValue;
  input.placeholder = placeholder;
  input.autocomplete = 'off';

  td.innerHTML = '';
  td.appendChild(input);

  if (multiline) {
    const autoResize = () => {
      input.style.height = 'auto';
      input.style.height = `${Math.max(22, input.scrollHeight)}px`;
    };
    autoResize();
    input.addEventListener('input', autoResize);
  }

  input.focus();
  const len = input.value.length;
  if (!multiline && typeof input.setSelectionRange === 'function') {
    input.setSelectionRange(len, len);
  }

  let finished = false;
  const finish = (cancelled) => {
    if (finished) return;
    finished = true;
    delete td.dataset.editing;

    if (!cancelled) {
      const raw = input.value.trim();
      if (isCustom) {
        const nextVal = numeric ? (raw === '' ? '' : parseBRL(raw)) : raw;
        if (updateItemField(item, field, nextVal, true)) return;
      } else if (numeric) {
        if (updateItemField(item, field, parseBRL(raw), false)) return;
      } else if (!required || raw) {
        if (updateItemField(item, field, raw, false)) return;
      }
    }
    notify();
  };

  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('blur', () => finish(false));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish(true);
    } else if (e.key === 'Enter' && (!multiline || !e.shiftKey)) {
      e.preventDefault();
      finish(false);
    }
  });
}

export function startDateCellEdit(td, item, field, isCustom = false) {
  if (state.activeTab === 'trash' || td.dataset.editing === '1') return;
  closePopover();
  td.dataset.editing = '1';

  const currentVal = isCustom
    ? (item.custom && item.custom[field] ? String(item.custom[field]) : '')
    : item.targetDate || '';

  const wrap = document.createElement('div');
  wrap.className = 'inline-date-wrap';

  const input = document.createElement('input');
  input.type = 'date';
  input.className = 'inline-cell-input';
  input.value = currentVal;

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'inline-date-clear';
  clearBtn.title = 'Limpar data';
  clearBtn.textContent = '×';

  wrap.appendChild(input);
  wrap.appendChild(clearBtn);
  td.innerHTML = '';
  td.appendChild(wrap);
  input.focus();

  let finished = false;
  const finish = (cancelled, explicitValue = undefined) => {
    if (finished) return;
    finished = true;
    delete td.dataset.editing;

    if (!cancelled) {
      const nextVal = explicitValue !== undefined ? explicitValue : input.value;
      if (updateItemField(item, field, nextVal, isCustom)) return;
    }
    notify();
  };

  wrap.addEventListener('click', (e) => e.stopPropagation());
  clearBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    finish(false, '');
  });
  input.addEventListener('change', () => finish(false));
  input.addEventListener('blur', () => finish(false));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish(true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      finish(false);
    }
  });
}
