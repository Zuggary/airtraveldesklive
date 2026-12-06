import {timestamp} from '../../config.js';

export const motifs = ['stripes', 'dots', 'stars', 'zigzag', 'checks', 'waves'];
// 'all' (CoS 251 2:53 am, flight page): world and usa places in one midnight-ordered picker, so all 80 fly daily.
const modes = ['world', 'usa', 'all', 'off'];
const formatters = new Map();

function formatter(tz) {
  if (typeof tz !== 'string' || !tz || /^[+-]/.test(tz)) throw RangeError('Expected IANA zone');
  if (!formatters.has(tz)) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone:tz, year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
    });
    if (formatters.size >= 160) formatters.clear();
    formatters.set(tz, fmt);
  }
  return formatters.get(tz);
}

function luminance(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return NaN;
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i+2), 16)/255)
    .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
  return .2126*channels[0] + .7152*channels[1] + .0722*channels[2];
}
const snow = luminance('#e9f1f7');

export function cleanPlaces(input) {
  if (!Array.isArray(input)) return {places:[], dropped:true};
  const ids = new Set(), duplicates = new Set(), places = [];
  for (const p of input) {
    if (ids.has(p?.id)) duplicates.add(p?.id);
    ids.add(p?.id);
  }
  for (const p of input) {
    if (places.length === 80) break;
    if (typeof p?.id !== 'string' || !/^[a-z0-9-]{1,24}$/.test(p.id) || duplicates.has(p.id)) continue;
    if (typeof p.label !== 'string' || /[\p{Cc}\u2028\u2029]/u.test(p.label)) continue;
    const label = p.label.trim(), length = [...label].length;
    if (!label.startsWith('Next stop: ') || length < 12 || length > 25) continue;
    if (!['world','usa'].includes(p.set) || !motifs.includes(p.motif)) continue;
    if (!Array.isArray(p.wrap) || p.wrap.length !== 2) continue;
    const [a,b] = p.wrap.map(luminance);
    if (!(a >= .03 && a <= .80 && b >= .03 && b <= .80 && (snow+.05)/(Math.min(a,b)+.05) >= 3)) continue;
    try { formatter(p.tz); } catch { continue; }
    // Tree 3a: optional display text 'City, Country' / 'State, USA' for the flight board and next.json.
    const where = typeof p.where === 'string' && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(p.where) && [...p.where.trim()].length <= 25 ? p.where.trim() : null;
    places.push({id:p.id, label, tz:p.tz, set:p.set, wrap:[...p.wrap], motif:p.motif, ...(where ? {where} : {})});
  }
  return {places, dropped:places.length !== input.length};
}

// A null state rejects the entire read. A partially usable list has one diagnostic.
export function readDestinations(data, builtins, live = true) {
  if (live && (!modes.includes(data?.mode) || !timestamp(data?.t_utc)))
    return {state:null, warning:'Invalid destination mode or timestamp'};
  const mode = modes.includes(data?.mode) ? data.mode : 'world';
  if (live && !Object.hasOwn(data, 'places')) return {state:{mode, places:builtins}, warning:null};
  const {places, dropped} = cleanPlaces(data?.places);
  if (!places.length) return {state:null, warning:'No valid destination places'};
  const warnings = [];
  if (dropped) warnings.push('Dropped invalid, duplicate or excess destination places');
  if (data.mode !== undefined && data.mode !== mode) warnings.push('Using default destination mode world');
  return {state:{mode, places}, warning:warnings.join('. ') || null};
}

function localParts(ms, tz) {
  const parts = Object.fromEntries(formatter(tz).formatToParts(ms).map(p => [p.type, p.value]));
  return {day:parts.year+'-'+parts.month+'-'+parts.day, time:parts.hour+':'+parts.minute+':'+parts.second};
}
export function localTime(ms, tz) { return localParts(ms, tz).time; }
function secondsSinceMidnight(time) {
  const [h,m,s] = time.split(':').map(Number);
  return h*3600+m*60+s;
}

export function midnightWait(ms, tz) {
  const {day,time} = localParts(ms, tz);
  if (time === '00:00:00' && ms % 1000 === 0) return 0;
  // Find the actual civil-date boundary. A local day can contain 23 or 25 hours,
  // or can begin at 01:00 where the spring transition skips 00:00.
  let lo = Math.floor(ms / 1000), hi = lo + 48*3600;
  const guess = lo+86400-secondsSinceMidnight(time);
  const localGuess = localParts(guess*1000,tz);
  if (localGuess.day === day) {
    // Some zones turn back from 01:00 to 00:00. The second midnight can
    // still be ahead even though the calendar date has already changed.
    const repeated = guess-secondsSinceMidnight(localGuess.time);
    if (repeated>lo && localParts(repeated*1000,tz).time==='00:00:00') return repeated*1000-ms;
    lo=guess;
  }
  else if (localParts((guess-1)*1000,tz).day === day) return guess*1000-ms;
  else hi=guess;
  while (hi-lo > 1) {
    const mid = Math.floor((lo+hi)/2);
    if (localParts(mid*1000, tz).day === day) lo = mid;
    else hi = mid;
  }
  return hi*1000-ms;
}

export function candidates(state, ms) {
  if (state.mode === 'off') return [];
  const ranked = state.places.filter(p => state.mode === 'all' || p.set === state.mode)
    .map(place => ({place, wait:midnightWait(ms, place.tz)}))
    .sort((a,b) => a.wait-b.wait || (a.place.id < b.place.id ? -1 : Number(a.place.id > b.place.id)));
  return ranked.filter(p => p.wait <= ranked[0].wait+3600000);
}
// Mode 'all' (CoS 251 2:53 am): a daily ROUTE so every place flies at least once a day, near its own local midnight.
// A route day starts at 10:30 UTC (just before the first midnights, New Zealand in summer). Each place, in order of its
// midnight in that day, takes the free run slot nearest its midnight; slots left over go to the place whose midnight is
// nearest. Pure and deterministic, so the board, next.json, the site page and chat answers agree.
export const routeStartMs = 10.5 * 3600000;
const DAY = 86400000, routes = new WeakMap();
export function routeDay(state, ms, everySeconds = 600) {
  const E = everySeconds * 1000, w0 = Math.floor((ms - routeStartMs) / DAY) * DAY + routeStartMs;
  const first = ms - Math.floor((ms - w0) / E) * E, key = w0 + ':' + E + ':' + first % E;
  let byKey = routes.get(state.places);
  if (!byKey) routes.set(state.places, byKey = new Map());
  if (byKey.has(key)) return byKey.get(key);
  const slots = [];
  for (let t = first; t < w0 + DAY; t += E) slots.push(t);
  const places = state.places.filter(p => state.mode === 'all' || p.set === state.mode)
    .map(place => ({place, at:w0 + midnightWait(w0, place.tz)}))
    .sort((a,b) => a.at-b.at || (a.place.id < b.place.id ? -1 : Number(a.place.id > b.place.id)));
  const taken = slots.map(() => null), primary = new Map();
  // Order-kept matching with the smallest worst distance D (binary search to the minute): place j (by midnight)
  // takes the earliest free slot at or after its midnight - D, which must be no later than its midnight + D.
  const fit = D => {
    const out = [];
    for (let j = 0, k = 0; j < places.length; j++, k++) {
      while (k < slots.length && slots[k] < places[j].at - D) k++;
      if (k >= slots.length || slots[k] > places[j].at + D) return null;
      out.push(k);
    }
    return out;
  };
  let lo = 0, hi = DAY, best = fit(hi);
  while (best && hi - lo > 60000) { const mid = Math.floor((lo + hi) / 2), f = fit(mid); if (f) { hi = mid; best = f; } else lo = mid; }
  if (best) {
    // best is the EARLIEST feasible slot per place; right is the LATEST. Any order-kept choice between them keeps D,
    // so each place takes the slot nearest its own midnight inside [best, right] (most land within minutes).
    const right = [];
    for (let j = places.length - 1, k = slots.length - 1; j >= 0; j--, k--) {
      while (k >= 0 && slots[k] > places[j].at + hi) k--;
      right[j] = k;
    }
    let prev = -1;
    places.forEach((p, j) => {
      const near = Math.round((p.at - first) / E), k = Math.max(prev + 1, Math.min(right[j], Math.max(best[j], near)));
      taken[k] = p; primary.set(p.place.id, slots[k]); prev = k;
    });
  }
  for (let k = 0; k < slots.length; k++) if (!taken[k] && places.length)
    taken[k] = places.reduce((a,b) => Math.abs(b.at-slots[k]) < Math.abs(a.at-slots[k]) ? b : a);
  // primary: each place's own slot (nearest its midnight); the other slots repeat the nearest-midnight place.
  const route = {w0, slots, places:taken.map(p => p?.place ?? null), first, primary};
  if (byKey.size > 4) byKey.delete(byKey.keys().next().value);
  byKey.set(key, route);
  return route;
}
export function selectTheme(state, index, ms, everySeconds = 600) {
  if (state.mode === 'all') {
    if (!state.places?.length) return null;
    const route = routeDay(state, ms, everySeconds);
    return route.places[Math.round((ms - route.first) / (everySeconds * 1000))] ?? null;
  }
  const choices = candidates(state, ms), n = choices.length;
  return n ? choices[((index%n)+n)%n].place : null;
}
