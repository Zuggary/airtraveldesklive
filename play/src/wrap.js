export function drawPaper(ctx, size, [a, b], motif) {
  ctx.fillStyle = a; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = b; ctx.strokeStyle = b;
  const n = 4, s = size / n;
  switch (motif) {
    case 'stripes':
      ctx.lineWidth = s * .32;
      for (let i = -n; i <= n * 2; i++) { ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s + size, size); ctx.stroke(); }
      break;
    case 'dots':
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        ctx.beginPath(); ctx.arc((x + .5 + (y % 2) * .5) * s % size, (y + .5) * s, s * .2, 0, 7); ctx.fill();
      }
      break;
    case 'stars':
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) star(ctx, (x + .5 + (y % 2) * .5) * s % size, (y + .5) * s, s * .3);
      break;
    case 'zigzag':
      ctx.lineWidth = s * .16;
      for (let y = 0; y < n; y++) {
        ctx.beginPath();
        for (let x = 0; x <= n * 2; x++) ctx.lineTo(x * s / 2, (y + .5) * s + (x % 2 ? -1 : 1) * s * .2);
        ctx.stroke();
      }
      break;
    case 'checks':
      for (let y = 0; y < n * 2; y++) for (let x = 0; x < n * 2; x++) if ((x + y) % 2) ctx.fillRect(x * s / 2, y * s / 2, s / 2, s / 2);
      break;
    default:
      ctx.lineWidth = s * .14;
      for (let y = 0; y < n; y++) {
        ctx.beginPath();
        for (let x = 0; x <= size; x += 4) ctx.lineTo(x, (y + .5) * s + Math.sin(x / size * Math.PI * 2 * 2) * s * .18);
        ctx.stroke();
      }
  }
  ctx.fillStyle = 'rgba(255,240,200,.92)';
  ctx.fillRect(size * .44, 0, size * .12, size);
  ctx.fillRect(0, size * .44, size, size * .12);
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}
