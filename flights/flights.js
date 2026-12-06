// Santa's Airmail flight board: the on-air schedule, computed in the browser. No server, no tracking.
// The files under /flights/src and /flights/data are copies of the airing scene's own modules and configuration
// (see /flights/src/SOURCE.txt for the tree and sha8 values). The page only reads them.
// TREE names the airing tree these copies come from. Change it with every re-copy: it is the cache key for the files
// below, because browsers and the CDN keep a script for hours.
export const TREE = '3a2c';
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

function init(ctx) {
  const places = ctx.state.places;
  let query = '';
  const now0 = Date.now();
  const startDay = new Date(now0); startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(startDay); endDay.setDate(endDay.getDate() + 1);
  const today = runsBetween(ctx, startDay.getTime(), endDay.getTime());
  const ahead = runsBetween(ctx, now0 - 3600e3, now0 + HORIZON_HOURS * 3600e3);
  const placeById = new Map(places.map(p => [p.id, p]));
  const where = placeText;

  function nextFor(id, now) { return ahead.find(r => r.id === id && r.liftoffMs > now); }
  function lastFor(id, now) { return [...ahead].reverse().find(r => r.id === id && r.liftoffMs <= now); }
  function row(p, now) {
    const n = nextFor(p.id, now), l = lastFor(p.id, now);
    const mid = new Date(now + midnightWait(now, p.tz));
    let when;
    if (n) when = `<strong>${dayFmt.format(n.liftoffMs)} ${hm(n.liftoffMs)}</strong> <span class="fl-flight">${n.flight}</span>`;
    else when = '<span class="fl-none">Not on the route yet: no flight in the next ' + HORIZON_HOURS + ' hours</span>';
    const last = l ? `<span class="fl-sub">Last: ${dayFmt.format(l.liftoffMs)} ${hm(l.liftoffMs)}</span>` : '';
    return `<li class="fl-place" data-q="${(where(p) + ' ' + p.id).toLowerCase()}"><div class="fl-city"><img class="fl-flag" src="/flights/flags/${p.id}.png?v=${TREE}" width="36" height="24" alt=""> ${where(p)}</div><div class="fl-when">${when}${last}</div>` +
      `<div class="fl-mid">Local midnight there: ${dayFmt.format(mid)} ${hm(mid)}</div></li>`;
  }
  function render() {
    const now = Date.now();
    const q = query.trim().toLowerCase();
    const shown = places.filter(p => !q || (where(p) + ' ' + p.id).toLowerCase().includes(q));
    const at = p => nextFor(p.id, now)?.liftoffMs ?? Infinity;
    shown.sort((x, y) => at(x) - at(y) || where(x).localeCompare(where(y)));
    $('fl-list').innerHTML = shown.map(p => row(p, now)).join('') || '<li class="fl-place">No place on Santa\'s route matches that.</li>';
    const flying = places.filter(p => nextFor(p.id, now)).length;
    $('fl-count').textContent = (q ? `(${shown.length} found, ` : `(`) + `${flying} of ${places.length} scheduled, next flight first)`;
    const nxt = ahead.find(r => r.liftoffMs > now);
    if (nxt) {
      const s = Math.max(0, Math.round((nxt.liftoffMs - now) / 1000));
      $('fl-next').innerHTML = `<span class="fl-big">${nxt.city}</span> <span class="fl-flight">${nxt.flight}</span> takes off at <strong>${hm(nxt.liftoffMs)}</strong> your time, in <strong>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</strong>.`;
    }
    $('fl-log').innerHTML = today.map(r => {
      const done = r.liftoffMs <= now, isNext = nxt && r.i === nxt.i;
      return `<li class="${done ? 'fl-done' : isNext ? 'fl-nextrow' : ''}"><span class="fl-t">${hm(r.liftoffMs)}</span> <span class="fl-flight">${r.flight}</span> ${r.city} <span class="fl-state">${done ? 'delivered' : isNext ? 'next' : 'scheduled'}</span></li>`;
    }).join('');
    $('fl-clock').textContent = clockFmt.format(now) + ' · ' + zone;
  }
  $('fl-q').addEventListener('input', e => { query = e.target.value; render(); });
  render();
  setInterval(() => { render(); }, 1000);
}

export async function start() {
  try {
    const [dep, dest] = await Promise.all(['data/departures.json', 'data/destinations.json'].map(u => fetch(new URL(u + '?v=' + TREE, import.meta.url)).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
    const ctx = build(dep, dest);
    if (!ctx.state) throw new Error('destinations');
    init(ctx);
  } catch (e) {
    $('fl-next').textContent = 'The flight board could not load its schedule. Please try again in a minute.';
  }
}
if (typeof document !== 'undefined' && document.getElementById('fl-list')) start();
