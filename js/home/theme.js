// --- Tema e Papel de Parede local (IndexedDB) ---
import {
  STORAGE_KEYS,
  readStorage,
  writeStorage,
  removeStorage,
  saveWallpaperBlob,
  loadWallpaperBlob,
  clearWallpaperBlob,
} from '../core/storage.js';
import { registerOverlay } from '../core/overlays.js';

const VALID_LAYOUTS = new Set(['centered', 'asymmetric', 'top-dock', 'bottom-grid']);

export function initTheme() {
  const themeToggle = document.getElementById('theme-toggle');
  const themePopover = document.getElementById('theme-popover');
  const themeChips = document.querySelectorAll('.theme-chip');
  const layoutChips = document.querySelectorAll('.layout-chip');
  const wallpaperPick = document.getElementById('wallpaper-pick');
  const wallpaperRemove = document.getElementById('wallpaper-remove');
  const wallpaperFile = document.getElementById('wallpaper-file');
  const wallpaperName = document.getElementById('wallpaper-name');
  let activeWallpaperObjectUrl = null;

  function applyLayout(layout) {
    const safe = VALID_LAYOUTS.has(layout) ? layout : 'centered';
    document.body.dataset.homeLayout = safe;
    layoutChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.layout === safe);
    });
  }

  function applyTheme(theme) {
    if (theme && theme !== 'default') {
      document.body.dataset.theme = theme;
    } else {
      delete document.body.dataset.theme;
    }
    layoutChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const nextLayout = chip.dataset.layout;
      if (!VALID_LAYOUTS.has(nextLayout)) return;
      writeStorage(STORAGE_KEYS.homeLayout, nextLayout);
      applyLayout(nextLayout);
    });
  });

  themeChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.theme === (theme || 'default'));
    });
  }

  function applyWallpaperUrl(url, label = '') {
    const clean = (url || '').trim();
    if (clean) {
      document.body.style.backgroundImage = `url("${clean}")`;
      document.body.classList.add('has-wallpaper');
      wallpaperRemove.hidden = false;
      if (label) {
        wallpaperName.textContent = label;
        wallpaperName.hidden = false;
      } else {
        wallpaperName.textContent = '';
        wallpaperName.hidden = true;
      }
    } else {
      document.body.style.backgroundImage = '';
      document.body.classList.remove('has-wallpaper');
      wallpaperRemove.hidden = true;
      wallpaperName.textContent = '';
      wallpaperName.hidden = true;
    }
  }

  async function initWallpaper() {
    try {
      const blob = await loadWallpaperBlob();
      if (blob) {
        if (activeWallpaperObjectUrl) URL.revokeObjectURL(activeWallpaperObjectUrl);
        activeWallpaperObjectUrl = URL.createObjectURL(blob);
        const savedName = readStorage(STORAGE_KEYS.wallpaperName, 'Imagem salva');
        applyWallpaperUrl(activeWallpaperObjectUrl, savedName);
        return;
      }
    } catch {}
    const legacyUrl = readStorage(STORAGE_KEYS.wallpaperUrlLegacy, '');
    applyWallpaperUrl(legacyUrl, legacyUrl ? 'Imagem externa' : '');
  }

  applyLayout(readStorage(STORAGE_KEYS.homeLayout, 'centered'));
  applyTheme(readStorage(STORAGE_KEYS.theme, 'default'));
  initWallpaper();

  window.addEventListener('helium:theme-external', (e) => {
    applyTheme(e.detail?.theme || 'default');
  });

  themeToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    themePopover.classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    if (!themePopover.contains(e.target) && !themeToggle.contains(e.target)) {
      themePopover.classList.remove('open');
    }
  });

  layoutChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const nextLayout = chip.dataset.layout;
      if (!VALID_LAYOUTS.has(nextLayout)) return;
      writeStorage(STORAGE_KEYS.homeLayout, nextLayout);
      applyLayout(nextLayout);
    });
  });

  themeChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const t = chip.dataset.theme;
      writeStorage(STORAGE_KEYS.theme, t);
      applyTheme(t);
    });
  });

  wallpaperPick.addEventListener('click', () => {
    wallpaperFile.value = '';
    wallpaperFile.click();
  });

  wallpaperFile.addEventListener('change', async () => {
    const file = wallpaperFile.files && wallpaperFile.files[0];
    if (!file) return;
    try {
      await saveWallpaperBlob(file);
      removeStorage(STORAGE_KEYS.wallpaperUrlLegacy);
      writeStorage(STORAGE_KEYS.wallpaperName, file.name);
      if (activeWallpaperObjectUrl) URL.revokeObjectURL(activeWallpaperObjectUrl);
      activeWallpaperObjectUrl = URL.createObjectURL(file);
      applyWallpaperUrl(activeWallpaperObjectUrl, file.name);
    } catch {}
  });

  wallpaperRemove.addEventListener('click', async () => {
    try {
      await clearWallpaperBlob();
    } catch {}
    removeStorage(STORAGE_KEYS.wallpaperUrlLegacy);
    removeStorage(STORAGE_KEYS.wallpaperName);
    if (activeWallpaperObjectUrl) {
      URL.revokeObjectURL(activeWallpaperObjectUrl);
      activeWallpaperObjectUrl = null;
    }
    applyWallpaperUrl('');
  });

  registerOverlay(
    () => themePopover.classList.contains('open'),
    () => themePopover.classList.remove('open')
  );

  return {
    closeThemePopover: () => themePopover.classList.remove('open'),
  };
}
