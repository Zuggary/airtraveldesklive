import {todayPresents, tallyLine} from './play-card.js';
// Santa's Airmail flight board: the on-air schedule, computed in the browser. No server, no tracking.
// The files under /flights/src and /flights/data are copies of the airing scene's own modules and configuration
// (see /flights/src/SOURCE.txt for the tree and sha8 values). The page only reads them.
// TREE names the airing tree these copies come from. Change it with every re-copy: it is the cache key for the files
// below, because browsers and the CDN keep a script for hours.
export const TREE = 'b9t17';
const [{departureDefaults}, {readDestinations, midnightWait}, {runIndexAt, runAt, runDestination, flightNo, marks, placeText}] = await Promise.all([
  import('./src/mods/lib/departure.js?v=' + TREE),
  import('./src/mods/lib/destinations.js?v=' + TREE),
  import('./src/mods/lib/flight-board.js?v=' + TREE),
]);

const HORIZON_HOURS = 48;
const $ = id => document.getElementById(id);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'your time zone';
const clockFmt = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit', second: '2-digit'});
const hmFmt = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});
const dayFmt = new Intl.DateTimeFormat('en-US', {weekday: 'short', month: 'short', day: 'numeric'});

export function build(departures, destinations) {
  const d = {...departureDefaults, ...departures};
  const state = readDestinations(destinations, [], false).state;
  return {d, state};
}
export function runInfo(ctx, i) {
  const run = runAt(i, ctx.d), dest = runDestination(ctx.state, run);
  return {i, id: dest.id, city: dest.city, flight: flightNo(i), startMs: run.startMs, liftoffMs: run.startMs + marks.liftoff * 1000};
}
// Every run whose take-off lies in [fromMs, toMs).
export function runsBetween(ctx, fromMs, toMs) {
  const out = [];
  for (let i = runIndexAt(fromMs - marks.liftoff * 1000, ctx.d); ; i++) {
    const r = runInfo(ctx, i);
    if (r.startMs >= toMs) break;
    if (r.liftoffMs >= fromMs && r.liftoffMs < toMs) out.push(r);
  }
  return out;
}
const hm = ms => hmFmt.format(ms);
const PIN_KEY = 'atd-flights-pin';

// "43:12" under an hour, "2:03:12" over.
export function countdown(ms) {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
// "in 7 h 53 min" / "in 12 min" / "now"
export function inWords(ms) {
  const m = Math.round(ms / 60000);
  if (m <= 0) return 'now';
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `in ${h} h ${r} min` : `in ${h} h`;
}
const wdFmt = new Intl.DateTimeFormat('en-US', {weekday: 'long'});
const zFmt = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
// "Monday afternoon, 1:02 PM PST" in the visitor's zone (DESIGN.md dateline).
export function dateline(ms) {
  const d = new Date(ms), hr = d.getHours();
  const part = hr < 5 ? 'night' : hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : hr < 21 ? 'evening' : 'night';
  return `${wdFmt.format(d)} ${part}, ${zFmt.format(d)}`;
}
// Places in the visitor's own time zone (the pin guess). One match pins itself; several are offered as picks.
export function zoneMatches(places, tz) { return places.filter(p => p.tz === tz); }
const isToday = (ms, now) => new Date(ms).toDateString() === new Date(now).toDateString();
const whenText = (ms, now) => (isToday(ms, now) ? 'Today' : dayFmt.format(ms)) + ' ' + hm(ms);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function flag(id) { const i = el('img', 'fl-flag'); i.src = `/flights/flags/${id}.png?v=${TREE}`; i.width = 36; i.height = 24; i.alt = ''; return i; }

async function readTally() {
  const t = $('fl-tally');
  try {
    const r = await fetch('/api/tally', {credentials: 'omit'});
    if (!r.ok) throw new Error('tally');
    const text = tallyLine(todayPresents(await r.json()));
    t.textContent = text; t.hidden = !text;
  } catch { t.hidden = true; }
}

function init(ctx, coords) {
  const places = ctx.state.places;
  const placeById = new Map(places.map(p => [p.id, p]));
  const where = placeText;
  let query = '', shownRun = null, showAll = false, mapKey = '';
  const now0 = Date.now();
  const startDay = new Date(now0); startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(startDay); endDay.setDate(endDay.getDate() + 1);
  const today = runsBetween(ctx, startDay.getTime(), endDay.getTime());
  const ahead = runsBetween(ctx, now0 - 3600e3, now0 + HORIZON_HOURS * 3600e3);
  let pin = null;
  try { const s = localStorage.getItem(PIN_KEY); if (s && placeById.has(s)) pin = s; } catch {}
  const zone1 = zoneMatches(places, zone);
  let pinGuessed = false;
  if (!pin && zone1.length === 1) { pin = zone1[0].id; pinGuessed = true; }

  function nextFor(id, now) { return ahead.find(r => r.id === id && r.liftoffMs > now); }
  function setPin(id) {
    pin = id; pinGuessed = false;
    try { localStorage.setItem(PIN_KEY, id); } catch {}
    renderPin(Date.now()); renderList(Date.now()); mapKey = '';
    $('fl-pin').scrollIntoView({block: 'nearest'});
  }

  function renderPin(now) {
    const box = $('fl-pin');
    box.replaceChildren();
    if (!pin) {
      box.append(el('h2', 'fl-pin-h', 'Your place'));
      // At most 6 picks (a whole US zone can hold 20 places); the search button covers the rest.
      const picks = zone1.length > 1 ? zone1.slice(0, 6) : [];
      box.append(el('p', 'fl-pin-q', picks.length ? 'Pick your place to pin its flight here:' : 'Search for your place below and pin it here.'));
      const row = el('div', 'fl-picks');
      for (const p of picks) { const b = el('button', 'fl-pick', where(p).replace(', USA', '')); b.type = 'button'; b.addEventListener('click', () => setPin(p.id)); row.append(b); }
      const s = el('button', 'fl-pick fl-pick-search', `Search all ${places.length} places`); s.type = 'button';
      s.addEventListener('click', () => { $('fl-q').scrollIntoView({block: 'center'}); $('fl-q').focus(); });
      row.append(s); box.append(row);
      return;
    }
    const p = placeById.get(pin), n = nextFor(pin, now);
    const h = el('h2', 'fl-pin-h'); h.append(flag(p.id), 'Your place: ' + where(p)); box.append(h);
    if (n) {
      box.append(el('p', 'fl-pin-cd', countdown(n.liftoffMs - now)));
      box.append(el('p', 'fl-pin-when', `Flight ${n.flight} takes off ${whenText(n.liftoffMs, now)} your time.`));
    } else box.append(el('p', 'fl-pin-when', `Not on the route in the next ${HORIZON_HOURS} hours.`));
    const b = el('button', 'fl-pin-change', pinGuessed ? 'Guessed from your time zone. Change' : 'Change'); b.type = 'button';
    b.addEventListener('click', () => { $('fl-q').focus(); $('fl-q').scrollIntoView({block: 'center'}); });
    box.append(b);
  }
  function updatePinClock(now) {
    const cd = document.querySelector('#fl-pin .fl-pin-cd'); if (!cd || !pin) return;
    const n = nextFor(pin, now); if (n) cd.textContent = countdown(n.liftoffMs - now); else renderPin(now);
  }

  function renderBoard(now) {
    const nxt = ahead.find(r => r.liftoffMs > now);
    const done = today.filter(r => r.liftoffMs <= now), rest = today.filter(r => r.liftoffMs > now);
    const rows = showAll ? today : [...done.slice(-2), ...rest.slice(0, 10)];
    const body = $('fl-board');
    body.replaceChildren(...rows.map(r => {
      const tr = el('tr'), soon = r.liftoffMs > now && r.liftoffMs - now < 10 * 60e3;
      const isNext = nxt && r.i === nxt.i, gone = r.liftoffMs <= now;
      tr.className = gone ? 'b-done' : isNext ? 'b-next' : '';
      if (r.id === pin) tr.classList.add('b-pin');
      const to = el('td', 'b-to'), [c1, ...cr] = r.city.split(', ');
      to.append(flag(r.id), el('span', null, c1));
      if (cr.length) to.append(el('span', 'b-cc', ', ' + cr.join(', ')));
      const st = el('td', 'b-st'); st.append(el('span', 'b-chip ' + (gone ? 'c-done' : soon ? 'c-board' : isNext ? 'c-next' : 'c-sched'), gone ? 'Delivered' : soon ? 'Boarding' : isNext ? 'Next' : 'On time'));
      tr.append(el('td', 'b-t', hm(r.liftoffMs)), el('td', 'b-f', r.flight), to, st);
      return tr;
    }));
    $('fl-board-more').textContent = showAll ? 'Show the next flights only' : `Show all ${today.length} flights today`;
  }

  function renderMap(now) {
    const nxt = ahead.find(r => r.liftoffMs > now);
    const key = (nxt ? nxt.i : '-') + '|' + pin;
    if (key === mapKey) return; mapKey = key;
    const ns = 'http://www.w3.org/2000/svg', W = 1000, H = 367, LAT0 = 76, LAT1 = -56;
    const pt = id => { const c = coords[id]; return c ? [(c[1] + 180) / 360 * W, (LAT0 - c[0]) / (LAT0 - LAT1) * H] : null; };
    const svg = $('fl-route'); svg.replaceChildren();
    const mk = (tag, a) => { const e = document.createElementNS(ns, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
    svg.append(mk('image', {href: '/flights/art/world.svg', x: 0, y: 0, width: W, height: H}));
    // A window round now (the last 5 legs flown, the next 10), so the route reads as a path, not a web of repeats.
    const cut = nxt ? today.findIndex(r => r.i === nxt.i) : today.length;
    const win = today.slice(Math.max(0, (cut < 0 ? today.length : cut) - 5), (cut < 0 ? today.length : cut) + 10);
    const seq = win.map(r => ({r, p: pt(r.id)})).filter(x => x.p);
    const ni = nxt ? seq.findIndex(x => x.r.i === nxt.i) : -1;
    for (let k = 1; k < seq.length; k++) {
      const a = seq[k - 1].p, b = seq[k].p;
      const cls = ni >= 0 && k === ni ? 'm-next' : (ni < 0 || k < ni) ? 'm-done' : 'm-ahead';
      svg.append(mk('line', {x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls, 'vector-effect': 'non-scaling-stroke'}));
    }
    seq.forEach((x, k) => {
      const cls = k === ni ? 'd-next' : (ni < 0 || k < ni) ? 'd-done' : 'd-ahead';
      svg.append(mk('circle', {cx: x.p[0], cy: x.p[1], r: k === ni ? 7 : 3.2, class: cls}));
    });
    // Zoom to the window (keeps the 1000:367 shape, never narrower than 320 units).
    const pts = seq.map(x => x.p).concat(pin && pt(pin) ? [pt(pin)] : []);
    let vb = [0, 0, W, H];
    if (pts.length) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      let w = Math.max(320, Math.max(...xs) - Math.min(...xs) + 120), h = Math.max(Math.max(...ys) - Math.min(...ys) + 90, w * H / W);
      w = Math.min(W, Math.max(w, h * W / H)); h = w * H / W;
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      vb = [Math.min(Math.max(0, cx - w / 2), W - w), Math.min(Math.max(0, cy - h / 2), H - h), w, h];
    }
    svg.setAttribute('viewBox', vb.join(' '));
    const k = vb[2] / W;
    svg.style.setProperty('--k', k);
    for (const c of svg.querySelectorAll('circle')) c.setAttribute('r', +c.getAttribute('r') * Math.max(k, .45));
    if (pin && pt(pin)) { const q = pt(pin); svg.append(mk('circle', {cx: q[0], cy: q[1], r: 10 * Math.max(k, .45), class: 'd-pin'})); }
    if (ni >= 0) {
      const q = seq[ni].p, right = q[0] > vb[0] + vb[2] * .7, t = mk('text', {x: q[0] + (right ? -12 : 12) * k, y: q[1] - 10 * k, class: 'm-label', 'text-anchor': right ? 'end' : 'start', 'font-size': 22 * k * Math.max(1, 640 / (svg.clientWidth || 1000)), 'stroke-width': 5 * k * Math.max(1, 640 / (svg.clientWidth || 1000))});
      t.textContent = 'Next: ' + seq[ni].r.city; svg.append(t);
    }
    $('fl-map-cap').textContent = nxt ? `Santa's route around now: the last 5 legs, the next 10. Lit: the leg to ${nxt.city}.` : "Santa's route today, in take-off order.";
  }

  function renderList(now) {
    const q = query.trim().toLowerCase();
    const shown = places.filter(p => !q || (where(p) + ' ' + p.id).toLowerCase().includes(q));
    const at = p => nextFor(p.id, now)?.liftoffMs ?? Infinity;
    shown.sort((x, y) => at(x) - at(y) || where(x).localeCompare(where(y)));
    const list = $('fl-list');
    list.replaceChildren(...shown.map(p => {
      const n = nextFor(p.id, now), li = el('li', 'fl-place' + (p.id === pin ? ' is-pin' : ''));
      const name = el('span', 'fl-city'); name.append(flag(p.id), where(p));
      const when = el('span', 'fl-when', n ? `${whenText(n.liftoffMs, now)}, ${inWords(n.liftoffMs - now)}` : 'Not on the route yet');
      const b = el('button', 'fl-pinbtn', p.id === pin ? 'Pinned' : 'Pin'); b.type = 'button';
      b.setAttribute('aria-label', (p.id === pin ? 'Pinned: ' : 'Pin ') + where(p));
      b.addEventListener('click', () => setPin(p.id));
      li.append(name, when, b);
      return li;
    }));
    if (!shown.length) list.append(el('li', 'fl-place', "No place on Santa's route matches that."));
    const flying = places.filter(p => nextFor(p.id, now)).length;
    $('fl-count').textContent = q ? `${shown.length} found` : `${flying} of ${places.length} have a flight in the next ${HORIZON_HOURS} hours`;
  }

  function tick() {
    const now = Date.now();
    const nxt = ahead.find(r => r.liftoffMs > now);
    if (nxt) {
      if (nxt.i !== shownRun) {
        const first = shownRun === null;
        shownRun = nxt.i;
        const h = $('fl-next'); h.textContent = '';
        h.append(`Santa's next stop: ${nxt.city}. Takes off at `);
        const t = el('span', 'nw', hm(nxt.liftoffMs)); h.append(t, ' your time.');
        document.title = `Santa's next stop: ${nxt.city} | Santa's Airmail flight board`;
        if (!first) { renderBoard(now); renderList(now); renderPin(now); }
      }
      $('fl-cd').textContent = countdown(nxt.liftoffMs - now);
    }
    $('fl-clock').textContent = dateline(now);
    updatePinClock(now);
    renderMap(now);
  }
  $('fl-q').addEventListener('input', e => { query = e.target.value; renderList(Date.now()); });
  $('fl-board-more').addEventListener('click', () => { showAll = !showAll; renderBoard(Date.now()); });
  const now = Date.now();
  renderPin(now); renderBoard(now); renderList(now); tick();
  setInterval(tick, 1000);
  setInterval(() => { const t = Date.now(); renderBoard(t); renderList(t); }, 60000);
  readTally();
  setInterval(() => { if (!document.hidden) readTally(); }, 30000);
}

export async function start() {
  try {
    const [dep, dest, co] = await Promise.all(['data/departures.json', 'data/destinations.json', 'data/coords.json'].map(u => fetch(new URL(u + '?v=' + TREE, import.meta.url)).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
    const ctx = build(dep, dest);
    if (!ctx.state) throw new Error('destinations');
    init(ctx, co.places || {});
  } catch (e) {
    $('fl-next').textContent = 'The flight board could not load its schedule. Please try again in a minute.';
  }
}
if (typeof document !== 'undefined' && document.getElementById('fl-list')) start();
