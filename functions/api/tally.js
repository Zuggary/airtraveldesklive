// POST /api/tally and GET /api/tally. Reads only the Origin and content-type headers. Stores no IP, cookie or user agent.
// An accepted round also writes one stream-drop row (../_lib/drops.js). The only free text is an optional screened first name.
import {scheduleConfig, destinationState, flightOf} from '../_lib/schedule.js';
import {departureAt, nextDeparture} from '../_lib/mods/lib/departure.js';
import {timestamp} from '../_lib/config.js';
import {departuresJson, destinationsJson} from '../_lib/data.js';
import {firstName, addDrop, cleanDrops, NAME_MAX} from '../_lib/drops.js';
import {counted, register} from '../_lib/meter.js';
import {elves, deadlineMs, TARGET} from '../../shared/elves.js';
import {ccOfPlace, allCountryCodes} from '../../shared/countries.js';

export const ORIGINS = ['https://airtraveldesklive.com', 'https://www.airtraveldesklive.com'];
export const MAX_BODY = 512, WINDOW_FLIGHTS = 16, MAX_AGE_MS = 15 * 60000, SKEW_MS = 60000;
export const DEFAULT_FLIGHT_DAY_CAP = 3000, DEFAULT_MINUTE_CAP = 600, CLEAN_LIMIT = 50;

const config = scheduleConfig(departuresJson);
// The airing mode comes from the site file /play/mode.json (= the stream's live/destinations.json {mode, t_utc}), the same file the game reads,
// so game, Worker and stream follow one value. It changes only in the push paired with a stream flip. Missing or invalid: DEFAULT_MODE.
export const DEFAULT_MODE = 'usa-heavy', MODE_PATH = '/play/mode.json', MODE_TTL_MS = 60000;
const builtinState = destinationState(destinationsJson, null, DEFAULT_MODE);
const ccById = new Map(builtinState.places.map(p => [p.id, ccOfPlace(p)])); // places do not depend on the mode
let modeCache = {at: -Infinity, state: builtinState};
export const resetModeCache = () => { modeCache = {at: -Infinity, state: builtinState}; };

// Only the exact {mode, t_utc} shape is read (no places list): anything else keeps DEFAULT_MODE. One asset read per isolate per minute at most.
export async function modeState(env, nowMs = Date.now()) {
  if (nowMs - modeCache.at < MODE_TTL_MS) return modeCache.state;
  let state = builtinState;
  try {
    const r = await env?.ASSETS?.fetch(new Request('https://airtraveldesklive.com' + MODE_PATH));
    if (r?.ok) {
      const d = await r.json();
      if (d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).sort().join() === 'mode,t_utc')
        state = destinationState(destinationsJson, d, DEFAULT_MODE) ?? builtinState;
    }
  } catch { /* keep DEFAULT_MODE */ }
  modeCache = {at: nowMs, state};
  return state;
}

export const SQL = {
  read: 'SELECT (SELECT 1 FROM seen WHERE k = ?1) AS dup, (SELECT players FROM flight WHERE day = ?2 AND flight = ?3) AS fp, (SELECT n FROM minute WHERE m = ?4) AS mn',
  seen: 'INSERT INTO seen(k) VALUES (?1) ON CONFLICT(k) DO NOTHING',
  country: 'INSERT INTO country(cc, players) SELECT ?1, ?2 WHERE changes() > 0 ON CONFLICT(cc) DO UPDATE SET players = players + excluded.players',
  flight: 'INSERT INTO flight(day, flight, players) SELECT ?1, ?2, ?3 WHERE changes() > 0 ON CONFLICT(day, flight) DO UPDATE SET players = players + excluded.players',
  place: 'INSERT INTO place(id, players) SELECT ?1, ?2 WHERE changes() > 0 ON CONFLICT(id) DO UPDATE SET players = players + excluded.players',
  minute: 'INSERT INTO minute(m, n) SELECT ?1, ?2 WHERE changes() > 0 ON CONFLICT(m) DO UPDATE SET n = n + excluded.n',
  // seen.k = run day + ':' + sid, so old rows are a primary-key range: the cleanup reads at most CLEAN_LIMIT rows (laneR2 TALLY-2: no full scan).
  cleanSeen: 'DELETE FROM seen WHERE k IN (SELECT k FROM seen WHERE k < ?1 LIMIT ' + CLEAN_LIMIT + ')',
  cleanMinute: 'DELETE FROM minute WHERE m IN (SELECT m FROM minute WHERE m < ?1 LIMIT ' + CLEAN_LIMIT + ')',
  countries: 'SELECT cc, players FROM country',
  places: 'SELECT id, players FROM place',
  flights: 'SELECT flight, players FROM flight WHERE day = ?1'
};

register('tally', SQL);

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', ...extra}});
const refuse = (status, error) => json({error}, status);

// The flights a player may report: the departure in progress (the game can target it) and the next WINDOW_FLIGHTS.
export function allowedFlights(nowMs, state = builtinState) {
  const out = new Map(), add = run => { if (run) { const f = flightOf(run, config, state); out.set(f.flight, f); } };
  add(departureAt(nowMs, config));
  let t = nowMs;
  for (let i = 0; i < WINDOW_FLIGHTS; i++) { const run = nextDeparture(t, config); if (!run) break; add(run); t = run.startMs; }
  return out;
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}

const cap = (v, d) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d;
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const minuteOf = ms => new Date(ms).toISOString().slice(0, 16);

export async function handlePost(request, env, nowMs = Date.now()) {
  if (!ORIGINS.includes(request.headers.get('origin'))) return refuse(403, 'origin');
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return refuse(415, 'content-type');
  const text = await readBody(request);
  if (text === null) return refuse(413, 'body');
  let b;
  try { b = JSON.parse(text); } catch { return refuse(400, 'json'); }
  if (b === null || typeof b !== 'object' || Array.isArray(b) || !['count,flight,run_utc,sid', 'count,flight,name,run_utc,sid'].includes(Object.keys(b).sort().join())) return refuse(400, 'keys');
  if ('name' in b && (typeof b.name !== 'string' || b.name.length > NAME_MAX)) return refuse(400, 'name');
  if (!Number.isInteger(b.count) || b.count < 1 || b.count > 60) return refuse(400, 'count');
  if (typeof b.sid !== 'string' || !/^[0-9a-f]{16}$/.test(b.sid)) return refuse(400, 'sid');
  if (typeof b.run_utc !== 'string' || !timestamp(b.run_utc)) return refuse(400, 'run_utc');
  const runMs = Date.parse(b.run_utc);
  if (runMs > nowMs + SKEW_MS || runMs < nowMs - MAX_AGE_MS) return refuse(400, 'run_utc window');
  if (typeof b.flight !== 'string') return refuse(400, 'flight');
  const f = allowedFlights(nowMs, await modeState(env, nowMs)).get(b.flight);
  const cc = f && ccById.get(f.id);
  if (!f || !cc) return refuse(400, 'flight');

  const day = dayOf(nowMs), m = minuteOf(nowMs), db = env.TALLY, key = dayOf(runMs) + ':' + b.sid;
  try {
    const r = await db.prepare(SQL.read).bind(key, day, b.flight, m).first();
    const fp = r?.fp ?? 0;
    // clean at most once a minute: only the first post of a minute (no minute row yet) cleans
    const firstOfMinute = r?.mn == null;
    if (r?.dup) { if (firstOfMinute) await cleanup(db, nowMs); return json({flight: b.flight, total: fp, cap: 60}); }
    if (fp + b.count > cap(env.FLIGHT_DAY_CAP, DEFAULT_FLIGHT_DAY_CAP) || (r?.mn ?? 0) + b.count > cap(env.MINUTE_CAP, DEFAULT_MINUTE_CAP))
      return refuse(429, 'cap');
    // Each write after the seen insert only runs if the one before changed a row (a duplicate sid stops the chain).
    const res = await db.batch([
      db.prepare(SQL.seen).bind(key),
      db.prepare(SQL.country).bind(cc, b.count),
      db.prepare(SQL.flight).bind(day, b.flight, b.count),
      db.prepare(SQL.place).bind(f.id, b.count),
      db.prepare(SQL.minute).bind(m, b.count)
    ]);
    const fresh = (res?.[0]?.meta?.changes ?? 1) > 0;
    if (firstOfMinute) await cleanup(db, nowMs);
    const reply = {flight: b.flight, total: fp + (fresh ? b.count : 0), cap: 60};
    if (fresh) {
      // Outside the batch on purpose: a failed drop row never loses the count.
      const name = firstName(b.name);
      try {
        await addDrop(db, nowMs, {name, packages: b.count, flight: b.flight, place: f.id});
        Object.assign(reply, {drop: true, name});
      } catch { /* the round is counted; it just does not drop */ }
      if (firstOfMinute) await cleanDrops(db, nowMs);
    }
    return json(reply);
  } catch {
    return json({total: null}, 503);
  }
}

async function cleanup(db, nowMs) {
  try {
    await db.batch([
      db.prepare(SQL.cleanSeen).bind(dayOf(nowMs - 86400000)), // keys of runs before yesterday sort below 'YYYY-MM-DD'
      db.prepare(SQL.cleanMinute).bind(minuteOf(nowMs - 10 * 60000))
    ]);
  } catch { /* cleanup is best effort */ }
}

export async function handleGet(env, nowMs = Date.now()) {
  try {
    const day = dayOf(nowMs);
    const [c, f, p] = await Promise.all([env.TALLY.prepare(SQL.countries).all(), env.TALLY.prepare(SQL.flights).bind(day).all(), env.TALLY.prepare(SQL.places).all()]);
    const players = Object.fromEntries((c?.results ?? []).map(r => [r.cc, r.players]));
    const countries = {};
    for (const cc of allCountryCodes())
      countries[cc] = {players: players[cc] ?? 0, elves: elves(cc, nowMs, TARGET), target: TARGET, deadline: new Date(deadlineMs(cc)).toISOString()};
    const flights = Object.fromEntries((f?.results ?? []).map(r => [r.flight, {players: r.players}]));
    // places: every place that has viewer presents, with its country (country totals are kept as the rollup)
    const places = Object.fromEntries((p?.results ?? []).map(r => [r.id, {players: r.players, cc: ccById.get(r.id) ?? null}]));
    return json({at: new Date(nowMs).toISOString(), countries, flights, places}, 200, {'cache-control': 'public, max-age=15'});
  } catch {
    return json({total: null}, 503);
  }
}

export const onRequestPost = ctx => counted('post', ctx, env => handlePost(ctx.request, env));
// GET goes through the Cache API: Pages Functions responses are not edge-cached by max-age alone (laneR2, TALLY-4).
// One D1 read per data centre per 15 s at most, however many pages or polls ask.
export const CACHE_KEY = 'https://airtraveldesklive.com/api/tally?v=1';
export async function cachedGet(env, waitUntil = p => p, cache = globalThis.caches?.default, nowMs = Date.now()) {
  if (cache) {
    const hit = await cache.match(CACHE_KEY).catch(() => null);
    if (hit) return hit;
  }
  const res = await handleGet(env, nowMs);
  if (cache && res.status === 200) waitUntil(cache.put(CACHE_KEY, res.clone()).catch(() => {}));
  return res;
}
export const onRequestGet = ctx => counted('tally', ctx, env => cachedGet(env, p => ctx.waitUntil(p))); // keep waitUntil bound to its context (laneR2 TALLY-5)
