// GET /api/leaders: today's top named loaders and the latest named play. Reads no request header, writes nothing.
// One D1 read per data centre per 10 s. Off switch: LEADERS = "0".
import {readLeaders} from '../_lib/leaders.js';
import {counted} from '../_lib/meter.js';

export const CACHE_KEY = 'https://airtraveldesklive.com/api/leaders?v=1';
const json = (body, status, cache) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': cache}});

export async function handleGet(env, nowMs = Date.now()) {
  if (env.LEADERS === '0') return json({off: true, top: [], last: null}, 200, 'public, max-age=60');
  try {
    return json(await readLeaders(env.TALLY, nowMs), 200, 'public, max-age=10');
  } catch {
    return json({top: null, last: null}, 503, 'no-store');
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

export const onRequestGet = ctx => counted('leaders', ctx, env => cachedGet(env, p => ctx.waitUntil(p)));
