export function createCounter({enabled = false, url = '', fetchImpl = globalThis.fetch} = {}) {
  const on = enabled === true && typeof url === 'string' && url.length > 0;
  return {
    enabled: on,
    async report({flight, runUtc, count}) {
      if (!on) return null;
      const body = {flight: String(flight).slice(0, 8), run_utc: String(runUtc), count: Math.max(0, Math.min(60, count | 0)), sid: roundId()};
      try {
        const res = await fetchImpl(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body),
          credentials: 'omit', cache: 'no-store'});
        if (!res.ok) return null;
        const data = await res.json();
        return Number.isFinite(data?.total) ? {flight: data.flight, total: data.total, cap: data.cap} : null;
      } catch { return null; }
    }
  };
}
function roundId() {
  const a = new Uint8Array(8);
  globalThis.crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}
