// GET /api/meter: rows read and written per hour, route and query for the last 26 hours. Counts only. Reads no request header.
import {SQL, counted} from '../_lib/meter.js';

export const CACHE_KEY = 'https://airtraveldesklive.com/api/meter?v=1';
export const HOURS = 26;
const json = (body, status, cache) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': cache}});

export async function handleGet(env, nowMs = Date.now()) {
  try {
    const since = new Date(nowMs - HOURS * 3600000).toISOString().slice(0, 13);
    const r = await env.TALLY.prepare(SQL.since).bind(since).all();
    return json({since, rows: r?.results ?? []}, 200, 'public, max-age=300');
  } catch (err) {
    if (/no such table/i.test(String(err?.message ?? err))) return json({rows: []}, 200, 'no-store');
    return json({rows: null}, 503, 'no-store');
  }
}

export async function cachedGet(env, waitUntil = p => p, cache = globalThis.caches?.default, nowMs = Date.now()) {
  if (cache) {
    const hit = await cache.match(CACHE_KEY).catch(() => null);
    if (hit) return hit;
  }
  const res = await handleGet(env, nowMs);
  if (cache && res.status === 200) waitUntil(cache.put(CACHE_KEY, res.clone()).catch(() => {}));
  return res;
}

export const onRequestGet = ctx => counted('meter', ctx, env => cachedGet(env, p => ctx.waitUntil(p)));
