// --- Catálogo centralizado de ícones SVG (estilo Lucide) ---
export function createSvgIcon(paths, size = 14, className = '') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);

  paths.forEach(([tag, attrs]) => {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.appendChild(el);
  });
  return svg;
}

export const ICONS = {
  check: (size = 14) => createSvgIcon([['polyline', { points: '20 6 9 17 4 12' }]], size),
  pencil: (size = 14) =>
    createSvgIcon(
      [
        ['path', { d: 'M12 20h9' }],
        ['path', { d: 'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z' }],
      ],
      size
    ),
  trash: (size = 14) =>
    createSvgIcon(
      [
        ['path', { d: 'M3 6h18' }],
        ['path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6' }],
        ['path', { d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }],
      ],
      size
    ),
  restore: (size = 14) =>
    createSvgIcon(
      [
        ['path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }],
        ['path', { d: 'M3 3v5h5' }],
      ],
      size
    ),
  xCircle: (size = 14) =>
    createSvgIcon(
      [
        ['circle', { cx: '12', cy: '12', r: '10' }],
        ['path', { d: 'm15 9-6 6' }],
        ['path', { d: 'm9 9 6 6' }],
      ],
      size
    ),
  sliders: (size = 13) =>
    createSvgIcon(
      [
        ['line', { x1: '21', x2: '14', y1: '4', y2: '4' }],
        ['line', { x1: '10', x2: '3', y1: '4', y2: '4' }],
        ['line', { x1: '21', x2: '12', y1: '12', y2: '12' }],
        ['line', { x1: '8', x2: '3', y1: '12', y2: '12' }],
        ['line', { x1: '21', x2: '16', y1: '20', y2: '20' }],
        ['line', { x1: '12', x2: '3', y1: '20', y2: '20' }],
      ],
      size
    ),
  cart: (size = 14, className = 'item-cart') =>
    createSvgIcon(
      [
        ['circle', { cx: '9', cy: '21', r: '1' }],
        ['circle', { cx: '20', cy: '21', r: '1' }],
        ['path', { d: 'M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6' }],
      ],
      size,
      className
    ),
  externalLink: (size = 12, className = 'cell-link-icon') =>
    createSvgIcon(
      [
        ['path', { d: 'M7 17 17 7' }],
        ['path', { d: 'M8 7h9v9' }],
      ],
      size,
      className
    ),
  link: (size = 13, className = 'cell-link-lead-icon') =>
    createSvgIcon(
      [
        ['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }],
        ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }],
      ],
      size,
      className
    ),
  upload: (size = 14) =>
    createSvgIcon(
      [
        ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
        ['polyline', { points: '17 8 12 3 7 8' }],
        ['line', { x1: '12', x2: '12', y1: '3', y2: '15' }],
      ],
      size
    ),
  download: (size = 14) =>
    createSvgIcon(
      [
        ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
        ['polyline', { points: '7 10 12 15 17 10' }],
        ['line', { x1: '12', x2: '12', y1: '15', y2: '3' }],
      ],
      size
    ),
  chevronDown: (size = 16, className = '') =>
    createSvgIcon([['polyline', { points: '6 9 12 15 18 9' }]], size, className),
};
