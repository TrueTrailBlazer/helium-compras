// --- Popover genérico compartilhado (#inline-popover) ---
import { sanitizeColor } from '../core/utils.js';
import { ICONS } from './icons.js';

let activeTarget = null;
let listenersBound = false;

export function getPopoverEl() {
  return document.getElementById('inline-popover');
}

export function isPopoverOpen() {
  const el = getPopoverEl();
  return Boolean(el && el.classList.contains('open'));
}

export function closePopover() {
  const el = getPopoverEl();
  if (!el) return;
  el.classList.remove('open', 'is-filter-popover', 'is-overflow-menu');
  el.innerHTML = '';
  if (activeTarget) {
    activeTarget.classList.remove('open');
    if (activeTarget.hasAttribute('aria-expanded')) {
      activeTarget.setAttribute('aria-expanded', 'false');
    }
  }
  activeTarget = null;
}

function positionPopover(anchorEl) {
  const el = getPopoverEl();
  if (!el) return;
  const rect = anchorEl.getBoundingClientRect();
  el.classList.add('open');
  const popRect = el.getBoundingClientRect();

  let top = rect.bottom + 6;
  let left = rect.left;

  if (top + popRect.height > window.innerHeight - 12) {
    top = Math.max(12, rect.top - popRect.height - 6);
  }
  if (left + popRect.width > window.innerWidth - 12) {
    left = Math.max(12, window.innerWidth - popRect.width - 12);
  }

  el.style.top = `${top}px`;
  el.style.left = `${left}px`;
}

function bindGlobalListeners() {
  if (listenersBound) return;
  listenersBound = true;
  document.addEventListener('click', (e) => {
    const el = getPopoverEl();
    if (
      el &&
      el.classList.contains('open') &&
      !el.contains(e.target) &&
      e.target !== activeTarget &&
      !(activeTarget && activeTarget.contains(e.target))
    ) {
      closePopover();
    }
  });
  window.addEventListener('resize', () => {
    if (isPopoverOpen()) closePopover();
  });
  document.addEventListener(
    'scroll',
    (e) => {
      const el = getPopoverEl();
      if (isPopoverOpen() && el && !el.contains(e.target)) {
        closePopover();
      }
    },
    true
  );
}

export function openPopover(anchorEl, buildFn, { markExpanded = false } = {}) {
  bindGlobalListeners();
  if (activeTarget === anchorEl && isPopoverOpen()) {
    closePopover();
    return false;
  }
  closePopover();
  activeTarget = anchorEl;
  if (markExpanded) {
    anchorEl.classList.add('open');
    anchorEl.setAttribute('aria-expanded', 'true');
  }
  buildFn();
  positionPopover(anchorEl);
  return true;
}

export function addPopoverOption({ label, icon, color, selected, muted, variant, onClick }) {
  const el = getPopoverEl();
  if (!el) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  let cls = 'popover-item';
  if (selected) cls += ' selected';
  if (muted) cls += ' popover-muted';
  if (variant === 'success') cls += ' popover-success';
  if (variant === 'danger') cls += ' popover-danger';
  btn.className = cls;

  if (color) {
    const content = document.createElement('span');
    content.className = 'popover-item-content';
    const dot = document.createElement('span');
    dot.className = `dot dot-${sanitizeColor(color)}`;
    dot.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = label;
    content.appendChild(dot);
    content.appendChild(span);
    btn.appendChild(content);
  } else if (icon) {
    const content = document.createElement('span');
    content.className = 'popover-item-content';
    const iconWrap = document.createElement('span');
    iconWrap.className = 'popover-item-icon';
    iconWrap.appendChild(icon);
    const span = document.createElement('span');
    span.textContent = label;
    content.appendChild(iconWrap);
    content.appendChild(span);
    btn.appendChild(content);
  } else {
    const span = document.createElement('span');
    span.textContent = label;
    btn.appendChild(span);
  }

  if (selected) {
    const check = document.createElement('span');
    check.className = 'popover-check';
    check.appendChild(ICONS.check(13));
    btn.appendChild(check);
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  el.appendChild(btn);
}

export function addPopoverDivider() {
  const el = getPopoverEl();
  if (!el) return;
  const divider = document.createElement('div');
  divider.className = 'popover-divider';
  el.appendChild(divider);
}

export function addPopoverMeta(text) {
  const el = getPopoverEl();
  if (!el) return;
  const meta = document.createElement('div');
  meta.className = 'popover-trash-meta';
  meta.textContent = text;
  el.appendChild(meta);
}
