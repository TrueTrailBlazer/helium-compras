// --- Barrinha discreta de captura rápida na Nova Aba ---
import { state, subscribe, quickAddItem } from '../compras/store.js';

export function initFocusWidget({ onOpenCompras }) {
  const openBtn = document.getElementById('home-focus-open');
  const formEl = document.getElementById('home-focus-form');
  const inputEl = document.getElementById('home-focus-input');
  if (!openBtn || !formEl || !inputEl) return;

  function renderCount() {
    const nowCount = state.items.filter(
      (it) => it.status !== 'Comprado' && it.horizon === 'now'
    ).length;

    openBtn.textContent = String(nowCount);
    openBtn.hidden = nowCount === 0;
    openBtn.title = `${nowCount} compra(s) pendente(s) para agora — clique para abrir`;
  }

  openBtn.addEventListener('click', () => {
    onOpenCompras({ filterNow: true });
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    if (quickAddItem(inputEl.value, 'now')) {
      inputEl.value = '';
    }
  });

  subscribe(renderCount);
  renderCount();
}
