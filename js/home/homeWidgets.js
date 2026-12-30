// --- Relógio, Busca Letterboxd e Grade de Atalhos ---
import { STORAGE_KEYS, readStorage, writeStorage, readJson, writeJson } from '../core/storage.js';
import { normalizeUrl, getDomain } from '../core/utils.js';
import { registerOverlay } from '../core/overlays.js';

const DEFAULT_SHORTCUTS = [
  { name: 'Letterboxd', url: 'https://letterboxd.com' },
  { name: 'YouTube', url: 'https://www.youtube.com' },
  { name: 'Gmail', url: 'https://mail.google.com' },
  { name: 'GitHub', url: 'https://github.com' },
];

export function initHomeWidgets() {
  // Relógio e Data
  const clockEl = document.getElementById('clock');
  const dateEl = document.getElementById('date');

  function updateTime() {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const formattedDate = now.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    dateEl.textContent = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
  }
  updateTime();
  setInterval(updateTime, 10000);

  // Busca Letterboxd
  const lbForm = document.getElementById('lb-form');
  const lbInput = document.getElementById('lb-input');
  const lbDirect = document.getElementById('lb-direct');

  let isDirect = readStorage(STORAGE_KEYS.letterboxdDirect) === '1';
  const syncDirectUI = () => lbDirect.classList.toggle('active', isDirect);
  syncDirectUI();

  lbDirect.addEventListener('click', () => {
    isDirect = !isDirect;
    writeStorage(STORAGE_KEYS.letterboxdDirect, isDirect ? '1' : '0');
    syncDirectUI();
    lbInput.focus();
  });

  lbForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = lbInput.value.trim();
    if (!query) return;

    if (isDirect) {
      window.location.href =
        `https://duckduckgo.com/?q=${encodeURIComponent(`!ducky site:letterboxd.com/film ${query}`)}`;
    } else {
      window.location.href =
        `https://letterboxd.com/search/films/${encodeURIComponent(query)}/?adult`;
    }
  });

  // Atalhos
  const grid = document.getElementById('shortcuts-grid');
  const backdrop = document.getElementById('modal-backdrop');
  const scForm = document.getElementById('shortcut-form');
  const scName = document.getElementById('sc-name');
  const scUrl = document.getElementById('sc-url');
  const cancelBtn = document.getElementById('modal-cancel');

  const stored = readJson(STORAGE_KEYS.shortcuts, null);
  const shortcuts = Array.isArray(stored) ? stored : DEFAULT_SHORTCUTS.map((s) => ({ ...s }));

  const saveShortcuts = () => writeJson(STORAGE_KEYS.shortcuts, shortcuts);

  function openModal() {
    scForm.reset();
    backdrop.classList.add('open');
    setTimeout(() => scName.focus(), 20);
  }

  function closeModal() {
    backdrop.classList.remove('open');
  }

  function renderShortcuts() {
    grid.innerHTML = '';

    shortcuts.forEach((sc, index) => {
      const card = document.createElement('a');
      card.className = 'shortcut-card';
      card.href = sc.url;
      card.title = sc.url;

      const iconWrap = document.createElement('div');
      iconWrap.className = 'shortcut-icon';

      const domain = getDomain(sc.url);
      if (domain) {
        const img = document.createElement('img');
        img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
        img.alt = '';
        img.onerror = () => {
          iconWrap.textContent = sc.name.charAt(0).toUpperCase();
        };
        iconWrap.appendChild(img);
      } else {
        iconWrap.textContent = sc.name.charAt(0).toUpperCase();
      }

      const label = document.createElement('span');
      label.className = 'shortcut-label';
      label.textContent = sc.name;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'shortcut-remove';
      removeBtn.title = 'Remover atalho';
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        shortcuts.splice(index, 1);
        saveShortcuts();
        renderShortcuts();
      });

      card.appendChild(iconWrap);
      card.appendChild(label);
      card.appendChild(removeBtn);
      grid.appendChild(card);
    });

    const addCard = document.createElement('button');
    addCard.type = 'button';
    addCard.className = 'shortcut-card shortcut-add';

    const addIcon = document.createElement('div');
    addIcon.className = 'shortcut-icon';
    addIcon.textContent = '+';
    const addLabel = document.createElement('span');
    addLabel.className = 'shortcut-label';
    addLabel.textContent = 'Adicionar';

    addCard.appendChild(addIcon);
    addCard.appendChild(addLabel);
    addCard.addEventListener('click', openModal);
    grid.appendChild(addCard);
  }

  cancelBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  scForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = scName.value.trim();
    const url = normalizeUrl(scUrl.value);
    if (!name || !url) return;

    shortcuts.push({ name, url });
    saveShortcuts();
    renderShortcuts();
    closeModal();
  });

  registerOverlay(
    () => backdrop.classList.contains('open'),
    closeModal
  );

  renderShortcuts();
}
