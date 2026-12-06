export const MSG_GENERIC = 'Dock closed. Try again in a moment.';
export const MSG_OLD_BROWSER = 'This game needs a newer browser (Safari 16.4 or later, or a current Chrome, Firefox or Edge).';

export function browserCanRun(win = globalThis) {
  const sup = win.HTMLScriptElement?.supports;
  const importMaps = typeof sup === 'function' ? sup.call(win.HTMLScriptElement, 'importmap') : true;
  return importMaps && typeof [].at === 'function';
}

export function showBootError(doc, err, win = globalThis) {
  const el = doc.getElementById('loading');
  if (!el) return false;
  for (const id of ['start', 'end', 'hud']) { const p = doc.getElementById(id); if (p) p.hidden = true; }
  el.className = 'err';
  el.textContent = '';
  const box = doc.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;padding:24px';
  box.setAttribute('role', 'alert');
  const old = !browserCanRun(win);
  const msg = doc.createElement('div');
  msg.textContent = old ? MSG_OLD_BROWSER : MSG_GENERIC;
  box.append(msg);
  if (!old) {
    const btn = doc.createElement('button');
    btn.textContent = 'Reload';
    btn.addEventListener('click', () => win.location.reload());
    box.append(btn);
  }
  el.append(box);
  return true;
}
