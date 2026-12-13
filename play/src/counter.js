export const POST_WINDOW_FLIGHTS = 16;
export function createCounter({enabled = false, url = '', fetchImpl = globalThis.fetch, everySeconds = 600, now = () => Date.now()} = {}) {
  const on = enabled === true && typeof url === 'string' && url.length > 0;
  const every = Number.isFinite(everySeconds) && everySeconds > 0 ? everySeconds : 600;
  return {
    enabled: on,
    async report({flight, count, startMs = null, name = ''}) {
      if (!on) return null;
      const n = Math.max(0, Math.min(60, count | 0));
      if (n < 1) return null;
      const t = now();
      if (Number.isFinite(startMs) && startMs - t > POST_WINDOW_FLIGHTS * every * 1000) return null;
      const body = {flight: String(flight).slice(0, 8), run_utc: new Date(t).toISOString(), count: n, sid: roundId()};
      const typed = typeof name === 'string' ? name.trim().slice(0, 16) : '';
      if (typed) body.name = typed;
      try {
        const res = await fetchImpl(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body),
          credentials: 'omit', cache: 'no-store'});
        if (!res.ok) return null;
        const data = await res.json();
        if (!Number.isFinite(data?.total)) return null;
        const out = {flight: data.flight, total: data.total, cap: data.cap};
        return data.drop === true ? {...out, drop: true, name: typeof data.name === 'string' ? data.name : null} : out;
      } catch { return null; }
    }
  };
}
function roundId() {
  const a = new Uint8Array(8);
  globalThis.crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}
