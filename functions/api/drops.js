// GET /api/drops?after=<id>: accepted rounds newer than <id> and younger than 15 minutes, oldest first, at most 20.
// Reads no request header. One D1 read per data centre per 5 s for each value of after.
import {readDrops, addSeedIfQuiet} from '../_lib/drops.js';
import {allowedFlights, modeState} from './tally.js';
import {counted} from '../_lib/meter.js';

export const CACHE_BASE = 'https://airtraveldesklive.com/api/drops?v=1&after=';
const json = (body, status, cache) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': cache}});

export function parseAfter(url) {
  const v = new URL(url).searchParams.get('after');
  if (v === null || v === '') return 0;
  return /^\d{1,12}$/.test(v) ? Number(v) : null;
}

export async function handleGet(url, env, nowMs = Date.now()) {
  const after = parseAfter(url);
  if (after === null) return json({error: 'after'}, 400, 'no-store');
  try {
    if (env.SEED_DROPS === '1') {
      // the next few airmail flights, so the states follow the schedule; a failed seed never breaks the feed
      try { await addSeedIfQuiet(env.TALLY, nowMs, [...allowedFlights(nowMs, await modeState(env, nowMs)).values()].slice(0, 4)); } catch { /* no seed */ }
    }
    const events = await readDrops(env.TALLY, nowMs, after);
    return json({events}, 200, 'public, max-age=5');
  } catch {
    return json({events: null}, 503, 'no-store');
  }
}

export async function cachedGet(url, env, waitUntil = p => p, cache = globalThis.caches?.default, nowMs = Date.now()) {
  const after = parseAfter(url);
  const key = after === null ? null : CACHE_BASE + after;
  if (cache && key) {
    const hit = await cache.match(key).catch(() => null);
    if (hit) return hit;
  }
  const res = await handleGet(url, env, nowMs);
  if (cache && key && res.status === 200) waitUntil(cache.put(key, res.clone()).catch(() => {}));
  return res;
}

export const onRequestGet = ctx => counted('drops', ctx, env => cachedGet(ctx.request.url, env, p => ctx.waitUntil(p)));
