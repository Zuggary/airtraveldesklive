import {flagIdFor} from './flagid.js';

export function placeShortName(placeOrId, placeById = null) {
  if (placeOrId == null || placeOrId === '') return '';
  if (typeof placeOrId === 'string') {
    const found = placeById?.get?.(placeOrId);
    if (found) return placeShortName(found);
    return placeOrId
      .split('-')
      .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }
  if (typeof placeOrId === 'object') {
    if (typeof placeOrId.short === 'string' && placeOrId.short.trim()) return placeOrId.short.trim();
    if (typeof placeOrId.where === 'string' && placeOrId.where.trim()) return placeOrId.where.split(',')[0].trim();
    if (typeof placeOrId.label === 'string' && placeOrId.label.startsWith('Next stop: ')) return placeOrId.label.slice(11).trim();
    if (typeof placeOrId.city === 'string' && placeOrId.city.trim()) return placeOrId.city.trim();
    if (typeof placeOrId.id === 'string') return placeShortName(placeOrId.id);
  }
  return '';
}

function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

export function tagAtlasLayout(atlasMeta, {cols = 8, cell = [128, 84], places = null} = {}) {
  const index = places && places.length
    ? Object.fromEntries(places.map((p, i) => [p.id, i]))
    : (atlasMeta?.index ?? {});
  const count = Math.max(1, Object.keys(index).length);
  const rows = Math.ceil(count / cols);
  const width = nextPow2(cols * cell[0]);
  const height = nextPow2(rows * cell[1]);
  return {cols, rows, cell: [cell[0], cell[1]], size: [width, height], index};
}

export function fitFontSize(text, measureWidth, maxWidth, sizes = [24, 21, 19, 17, 15]) {
  for (const px of sizes) {
    if (measureWidth(text, px) <= maxWidth) return px;
  }
  return sizes[sizes.length - 1];
}

export function layoutTagText(text, measureWidth, maxWidth, {singleSizes = [24, 21, 19, 17], wrapSizes = [19, 17, 15], minSize = 15} = {}) {
  const name = String(text ?? '').trim();
  for (const px of singleSizes) {
    if (measureWidth(name, px) <= maxWidth) return {lines: [name], size: px};
  }
  if (name.includes(' ')) {
    let best = null, bestW = Infinity;
    for (let i = 0; i < name.length; i++) {
      if (name[i] !== ' ') continue;
      const a = name.slice(0, i).trim(), b = name.slice(i + 1).trim();
      if (!a || !b) continue;
      const w = Math.max(measureWidth(a, 17), measureWidth(b, 17));
      if (w < bestW) { bestW = w; best = [a, b]; }
    }
    if (best) {
      for (const px of wrapSizes) {
        if (Math.max(measureWidth(best[0], px), measureWidth(best[1], px)) <= maxWidth) {
          return {lines: best, size: Math.max(minSize, px)};
        }
      }
      return {lines: best, size: minSize};
    }
  }
  return {lines: [name], size: minSize};
}

export function buildTagAtlasCanvas(atlasImage, atlasMeta, places = [], makeCanvas = () => document.createElement('canvas')) {
  const meta = tagAtlasLayout(atlasMeta, {places});
  const [cw, ch] = meta.cell;
  const [aw, ah] = meta.size;
  const [scw, sch] = atlasMeta?.cell ?? [48, 32];
  const scols = atlasMeta?.cols ?? 10;
  const srcIndex = atlasMeta?.index ?? {};
  const placeById = new Map((places ?? []).map(p => [p.id, p]));

  const canvas = makeCanvas();
  canvas.width = aw;
  canvas.height = ah;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6f2e8';
  ctx.fillRect(0, 0, aw, ah);

  const fontStack = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const flagW = 48, flagH = 32, flagY = 6;
  const maxTextW = cw - 14;

  for (const [id, n] of Object.entries(meta.index)) {
    const dx = (n % meta.cols) * cw;
    const dy = Math.floor(n / meta.cols) * ch;

    ctx.fillStyle = '#f6f2e8';
    ctx.fillRect(dx, dy, cw, ch);

    ctx.strokeStyle = '#1b273b';
    ctx.lineWidth = 3;
    ctx.strokeRect(dx + 2.5, dy + 2.5, cw - 5, ch - 5);

    const place = placeById.get(id);
    const srcN = srcIndex[flagIdFor(place ?? id)] ?? 0;
    const fx = dx + Math.round((cw - flagW) / 2);
    const fy = dy + flagY;
    if (atlasImage) {
      const sx = (srcN % scols) * scw;
      const sy = Math.floor(srcN / scols) * sch;
      ctx.drawImage(atlasImage, sx, sy, scw, sch, fx, fy, flagW, flagH);
    }
    ctx.strokeStyle = '#c9c1b0';
    ctx.lineWidth = 1;
    ctx.strokeRect(fx - .5, fy - .5, flagW + 1, flagH + 1);

    const name = placeShortName(place ?? id, placeById);
    const lay = layoutTagText(name, (t, size) => {
      ctx.font = `800 ${size}px ${fontStack}`;
      return ctx.measureText(t).width;
    }, maxTextW);
    ctx.font = `800 ${lay.size}px ${fontStack}`;
    ctx.fillStyle = '#101a2c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (lay.lines.length === 1) {
      ctx.fillText(lay.lines[0], dx + cw / 2, dy + 60, maxTextW);
    } else {
      const lineGap = Math.round(lay.size * 1.06);
      const midY = dy + 59;
      ctx.fillText(lay.lines[0], dx + cw / 2, midY - lineGap / 2, maxTextW);
      ctx.fillText(lay.lines[1], dx + cw / 2, midY + lineGap / 2, maxTextW);
    }
  }

  return {canvas, meta};
}
