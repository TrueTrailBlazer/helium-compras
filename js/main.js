// --- Bootstrap principal da extensão Helium New Tab e do PWA Compras ---
import { initOverlayEscape } from './core/overlays.js';
import { formatBRL } from './core/utils.js';
import { initSync } from './core/sync.js';
import { closePopover } from './ui/popover.js';
import { initTheme } from './home/theme.js';
import { initHomeWidgets } from './home/homeWidgets.js';
import { initWeather } from './home/weather.js';
import { initFocusWidget } from './home/focusWidget.js';
import { initCompras } from './compras/index.js';
import {
  state,
  getStats,
  setActiveTab,
  setFilter,
  isStandaloneComprasApp,
  tryLocalRecovery,
} from './compras/store.js';

initOverlayEscape();

const { closeThemePopover } = initTheme();

const comprasOnly =
  isStandaloneComprasApp() ||
  new URLSearchParams(window.location.search).get('mode') === 'compras';

if (comprasOnly) {
  document.body.classList.add('compras-only', 'view-compras');
  document.title = 'Compras & Planejamento';

  initCompras();
  tryLocalRecovery().finally(() => initSync());

  if (window.location.protocol === 'https:' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
} else {
  initHomeWidgets();
  initWeather();

  // --- Navegação deslizante entre Nova Aba e Compras ---
  const comprasRail = document.getElementById('compras-rail');
  const homeRail = document.getElementById('home-rail');
  const comprasRailBadge = document.getElementById('compras-rail-badge');
  const comprasDockBtn = document.getElementById('compras-dock-btn');
  const comprasDockBadge = document.getElementById('compras-dock-badge');

  function setActiveView(viewName, updateHash = true) {
    const isCompras = viewName === 'compras';
    document.body.classList.toggle('view-compras', isCompras);
    closeThemePopover();
    closePopover();

    if (updateHash) {
      const targetHash = isCompras ? '#compras' : '';
      if (window.location.hash !== targetHash) {
        const nextUrl = window.location.pathname + window.location.search + targetHash;
        history.replaceState(null, '', nextUrl);
      }
    }
  }

  function updateRailBadge(count, pendingSum, nowCount = 0) {
    const badgeText = count > 0 ? String(count) : '';
    const tooltip =
      typeof pendingSum === 'number'
        ? `Compras & Planejamento · ${count} pendente(s)${nowCount > 0 ? ` · ${nowCount} em Agora` : ''} (${formatBRL(pendingSum)})`
        : 'Abrir Compras & Planejamento';

    if (comprasRailBadge) comprasRailBadge.textContent = badgeText;
    if (comprasRail) comprasRail.title = tooltip;
    if (comprasDockBadge) comprasDockBadge.textContent = badgeText;
    if (comprasDockBtn) comprasDockBtn.title = tooltip;
  }

  window.addEventListener('compras:updated', (e) => {
    const detail = e.detail || {};
    updateRailBadge(detail.pendingCount ?? 0, detail.pendingSum, detail.nowCount ?? 0);
  });

  if (comprasRail) comprasRail.addEventListener('click', () => setActiveView('compras'));
  if (comprasDockBtn) comprasDockBtn.addEventListener('click', () => setActiveView('compras'));
  if (homeRail) homeRail.addEventListener('click', () => setActiveView('home'));

  window.addEventListener('hashchange', () => {
    setActiveView(window.location.hash === '#compras' ? 'compras' : 'home', false);
  });

  // Inicializa Compras, barrinha rápida da Nova Aba, sync e badge
  initCompras();
  initFocusWidget({
    onOpenCompras: ({ filterNow = false } = {}) => {
      setActiveTab('pending');
      if (filterNow && state.viewMode === 'table') {
        setFilter('horizon', 'now');
      }
      setActiveView('compras');
    },
  });
  tryLocalRecovery().finally(() => initSync());

  const initialStats = getStats();
  updateRailBadge(initialStats.pendingCount, initialStats.pendingSum, initialStats.nowCount);

  if (window.location.hash === '#compras') {
    setActiveView('compras', false);
  }
}
