// --- Funções puras utilitárias (testáveis via Node) ---
const VALID_COLORS = new Set(['red', 'amber', 'gray', 'blue', 'purple', 'orange', 'green', 'pink']);

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(value) {
  return brlFormatter.format(Number.isFinite(value) ? value : 0);
}

export function parseBRL(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  const cleaned = String(raw || '')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return 0;

  let normalized = cleaned;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function formatDatePT(isoDate, format = 'long') {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  if (format === 'iso') return isoDate;

  const date = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';

  if (format === 'short') {
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  if (format === 'medium') {
    return date
      .toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
      .replace(/ de /g, ' ')
      .replace('.', '');
  }
  if (format === 'shortNoYear') {
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
  }
  return date.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDeletedAt(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function extractSafeHref(raw) {
  const text = String(raw || '').trim();
  if (!text || text.includes('...') || text.includes('…') || /\s/.test(text)) {
    return null;
  }
  const hasScheme = /^https?:\/\//i.test(text);
  const looksLikeDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(text);
  if (!hasScheme && !looksLikeDomain) return null;

  try {
    const parsed = new URL(hasScheme ? text : `https://${text}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

const STORE_LABELS = [
  ['aliexpress.com', 'AliExpress'],
  ['mercadolivre.com.br', 'Mercado Livre'],
  ['mercadolivre.com', 'Mercado Livre'],
  ['shopee.com.br', 'Shopee'],
  ['shp.ee', 'Shopee'],
  ['amazon.com.br', 'Amazon'],
  ['amazon.com', 'Amazon'],
  ['amzn.to', 'Amazon'],
  ['a.co', 'Amazon'],
  ['olx.com.br', 'OLX'],
  ['kabum.com.br', 'KaBuM!'],
  ['pichau.com.br', 'Pichau'],
  ['terabyteshop.com.br', 'Terabyte'],
  ['magazineluiza.com.br', 'Magalu'],
  ['magalu.com', 'Magalu'],
  ['casasbahia.com.br', 'Casas Bahia'],
  ['dell.com', 'Dell'],
];

export function formatLinkLabel(href) {
  try {
    const parsed = new URL(href);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let cleanPath = '';
    try {
      cleanPath = decodeURIComponent(parsed.pathname || '').replace(/\/+$/, '');
    } catch {
      cleanPath = (parsed.pathname || '').replace(/\/+$/, '');
    }

    for (const [domain, label] of STORE_LABELS) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        return cleanPath ? `${label} · ${cleanPath}` : `${label} (${host})`;
      }
    }
    return `${host}${cleanPath}` || 'Abrir link';
  } catch {
    return 'Abrir link';
  }
}

export function sanitizeColor(color) {
  return VALID_COLORS.has(color) ? color : 'gray';
}

export function normalizeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function getDomain(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function makeId(prefix = 'item') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function validateColumnOrder(order, validKeys) {
  const validSet = new Set(validKeys);
  if (!Array.isArray(order)) return [...validKeys];
  const kept = [];
  const seen = new Set();
  order.forEach((k) => {
    if (validSet.has(k) && !seen.has(k)) {
      kept.push(k);
      seen.add(k);
    }
  });
  validKeys.forEach((k) => {
    if (!seen.has(k)) kept.push(k);
  });
  return kept;
}
