export const swipeMin = 40;

export function classify(dx, dy, ms = 0) {
  if (Math.abs(dy) >= swipeMin && Math.abs(dy) >= Math.abs(dx) * .8) return dy < 0 ? 'load' : 'reject';
  if (Math.hypot(dx, dy) < swipeMin && ms < 600) return 'wrap';
  return null;
}

export const edgePx = 24;
export function nearEdge(x, y, w, h, m = edgePx) { return !!w && !!h && (x < m || y < m || x > w - m || y > h - m); }

export function keyAction(key) {
  return key === ' ' || key === 'Spacebar' ? 'wrap' : key === 'ArrowUp' ? 'load' : key === 'ArrowDown' ? 'reject' : null;
}

export function attachInput(el, onAction, active = () => true, now = () => performance.now()) {
  const downs = new Map();
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    if (e.pointerType === 'touch' && nearEdge(e.clientX, e.clientY, globalThis.innerWidth, globalThis.innerHeight)) return;
    downs.set(e.pointerId, {x: e.clientX, y: e.clientY, t: now(), fired: false});
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    const s = downs.get(e.pointerId);
    if (!s || s.fired) return;
    const a = classify(e.clientX - s.x, e.clientY - s.y, 0);
    if (a === 'load' || a === 'reject') { s.fired = true; onAction(a); }
  });
  el.addEventListener('pointerup', e => {
    const s = downs.get(e.pointerId);
    if (!s) return;
    downs.delete(e.pointerId);
    if (!s.fired) {
      const held = now() - s.t, a = classify(e.clientX - s.x, e.clientY - s.y, held);
      if (a) onAction(a, a === 'wrap' ? held : 0);
    }
  });
  el.addEventListener('pointercancel', e => { downs.delete(e.pointerId); });
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.target?.closest?.('button, a, input')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const a = keyAction(e.key);
    if (a && active()) { e.preventDefault(); onAction(a); }
  });
}
