export const isRelativeUrl = u => u == null || u === '' || (typeof u === 'string' && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|\\)/i.test(u.trim()));

export function sameOrigin(url, base) {
  try { return new URL(url, base).origin === new URL(base).origin; } catch { return false; }
}

export function makeGetJSON(fetchImpl, base, timeoutMs = 8000) {
  return url => {
    if (!sameOrigin(url, base)) return Promise.resolve(null);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
    return fetchImpl(url, {cache: 'no-cache', signal: ctl.signal}).then(r => r.ok ? r.json() : null).catch(() => null).finally(() => clearTimeout(timer));
  };
}
