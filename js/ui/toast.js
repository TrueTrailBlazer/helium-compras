// --- Toast global com suporte opcional a botão "Desfazer" ---
let toastTimer = null;

function getToastEl() {
  return document.getElementById('toast');
}

export function hideToast() {
  const el = getToastEl();
  if (!el) return;
  el.classList.remove('visible');
  clearTimeout(toastTimer);
}

export function showToast(message, options = {}) {
  const el = getToastEl();
  if (!el) return;

  const { actionLabel = '', onAction = null, duration = actionLabel ? 4200 : 2400 } = options;

  el.innerHTML = '';
  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;
  el.appendChild(msgSpan);

  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      hideToast();
      onAction();
    });
    el.appendChild(btn);
  }

  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('visible');
  }, duration);
}
