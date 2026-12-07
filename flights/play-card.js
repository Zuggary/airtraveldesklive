// "Help load it" card for the /flights page: a link into the North Pole Loading Dock game (/play/) with a live line from the
// shared tally (GET /api/tally, same origin). No dependencies, no third-party loads, no cookies. The card always shows its
// link; the tally line only appears once a read succeeds and the day has at least one present packed.
// Usage: import {mountPlayCard} from './play-card.js'; mountPlayCard(document.querySelector('#play-card'));

export const defaults = Object.freeze({tallyUrl: '/api/tally', playUrl: '/play/', refreshMs: 30000});

// Presents packed today = the sum of today's flights (the Worker keeps flights for the current UTC day).
export function todayPresents(tally) {
  const flights = tally && typeof tally === 'object' ? tally.flights : null;
  if (!flights || typeof flights !== 'object') return null;
  let n = 0;
  for (const f of Object.values(flights)) if (Number.isFinite(f?.players) && f.players > 0) n += f.players;
  return n;
}

// Places with presents, most first (the Worker lists only places that have some).
export function topPlaces(tally, k = 3) {
  const places = tally?.places;
  if (!places || typeof places !== 'object') return [];
  return Object.entries(places)
    .map(([id, p]) => ({id, name: typeof p?.name === 'string' ? p.name : id, n: Number.isFinite(p?.players) ? p.players : 0}))
    .filter(p => p.n > 0).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, k);
}

export function tallyLine(n) {
  if (!Number.isFinite(n) || n < 1) return '';
  return n === 1 ? '1 present packed by viewers today' : n.toLocaleString('en-US') + ' presents packed by viewers today';
}

export function cardHtml(playUrl) {
  const href = isRelative(playUrl) ? playUrl : defaults.playUrl;
  return `<a class="pc-link" href="${href}">
  <span class="pc-art" aria-hidden="true"><span class="pc-box"></span><span class="pc-box"></span><span class="pc-box"></span></span>
  <span class="pc-text">
    <span class="pc-kicker">North Pole Loading Dock</span>
    <span class="pc-title">Help load it</span>
    <span class="pc-sub">Pack Christmas Eve presents for Santa's next flight. 30-second rounds, free, no sign-up. Santa does the real delivery.</span>
    <span class="pc-tally" hidden></span>
  </span>
  <span class="pc-go" aria-hidden="true">Play</span>
</a>`;
}

export function isRelative(u) {
  return typeof u === 'string' && u.startsWith('/') && !u.startsWith('//');
}

export function mountPlayCard(el, opts = {}) {
  if (!el) return null;
  const o = {...defaults, ...opts};
  el.classList.add('play-card');
  el.innerHTML = cardHtml(o.playUrl);
  const line = el.querySelector('.pc-tally');
  let timer = null, stopped = false;
  async function read() {
    if (!isRelative(o.tallyUrl)) return;
    try {
      const r = await (o.fetchImpl ?? fetch)(o.tallyUrl, {credentials: 'omit'});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = tallyLine(todayPresents(await r.json()));
      line.textContent = text; line.hidden = !text;
    } catch { line.hidden = true; }
  }
  const tick = () => { if (!stopped && !document.hidden) read(); };
  read();
  if (o.refreshMs > 0) timer = setInterval(tick, o.refreshMs);
  return {refresh: read, stop() { stopped = true; if (timer) clearInterval(timer); }};
}
