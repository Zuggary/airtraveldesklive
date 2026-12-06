const pct = v => `${+v.toFixed(4)}%`;
const along = (index, cell, atlas) => atlas > cell ? index * cell / (atlas - cell) * 100 : 0;
export function flagStyle(meta, id) {
  const n = meta.index[id] ?? 0, [cw, ch] = meta.cell, [aw, ah] = meta.size;
  const col = n % meta.cols, row = Math.floor(n / meta.cols);
  return {
    backgroundImage: 'url(./assets/flags/atlas.png)',
    backgroundSize: `${pct(aw / cw * 100)} ${pct(ah / ch * 100)}`,
    backgroundPosition: `${pct(along(col, cw, aw))} ${pct(along(row, ch, ah))}`
  };
}
