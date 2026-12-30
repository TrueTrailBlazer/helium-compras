// --- Gerenciador único de overlays (fecha o topo na tecla Escape) ---
const registry = [];

/**
 * Registra um overlay na pilha de Escape.
 * Registros adicionados depois têm prioridade maior (ex.: popover acima de modal).
 */
export function registerOverlay(isOpen, close) {
  registry.push({ isOpen, close });
}

export function closeTopOverlay() {
  for (let i = registry.length - 1; i >= 0; i--) {
    const entry = registry[i];
    if (entry.isOpen()) {
      entry.close();
      return true;
    }
  }
  return false;
}

export function isAnyOverlayOpen() {
  return registry.some((entry) => entry.isOpen());
}

let initialized = false;
export function initOverlayEscape() {
  if (initialized) return;
  initialized = true;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeTopOverlay();
    }
  });
}
