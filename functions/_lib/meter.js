// D1 read/write counter (CoS 419). D1 bills rows; every result carries meta.rows_read / rows_written.
// Sums them per hour, route and query in memory and adds them to table `meter` at most every FLUSH_MS per worker instance.
// Holds counts only. A worker instance that is dropped loses what it had not yet flushed, so the totals are a floor.
export const FLUSH_MS = 120000;
export const SQL = {
  create: 'CREATE TABLE IF NOT EXISTS meter(hour TEXT NOT NULL, route TEXT NOT NULL, q TEXT NOT NULL, calls INTEGER NOT NULL, rows_read INTEGER NOT NULL, rows_written INTEGER NOT NULL, PRIMARY KEY(hour, route, q)) WITHOUT ROWID',
  add: 'INSERT INTO meter(hour, route, q, calls, rows_read, rows_written) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(hour, route, q) DO UPDATE SET calls = calls + excluded.calls, rows_read = rows_read + excluded.rows_read, rows_written = rows_written + excluded.rows_written',
  since: 'SELECT hour, route, q, calls, rows_read, rows_written FROM meter WHERE hour >= ?1 ORDER BY hour, route, q'
};

const names = new Map();
export const register = (prefix, sql) => { for (const [k, v] of Object.entries(sql)) names.set(v, prefix + '.' + k); };
register('meter', SQL);

let pending = new Map(), lastFlush = -Infinity;
export const resetMeter = () => { pending = new Map(); lastFlush = -Infinity; };   // tests only

function add(key, calls, read, written) {
  const v = pending.get(key) ?? [0, 0, 0];
  pending.set(key, [v[0] + calls, v[1] + read, v[2] + written]);
}
function note(route, sql, res, nowMs) {
  try { add([new Date(nowMs).toISOString().slice(0, 13), route, names.get(sql) ?? 'other'].join('|'), 1, res?.meta?.rows_read ?? 0, res?.meta?.rows_written ?? 0); } catch { /* counting never breaks a request */ }
}

// The D1 binding with the same prepare/bind/first/all/run/batch, noting each result's meta.
export function metered(db, route, now = Date.now) {
  const wrap = (sql, stmt) => ({
    sql, stmt,
    bind: (...a) => wrap(sql, stmt.bind(...a)),
    async all() { const r = await stmt.all(); note(route, sql, r, now()); return r; },
    async run() { const r = await stmt.run(); note(route, sql, r, now()); return r; },
    async first() { const r = await stmt.all(); note(route, sql, r, now()); return r?.results?.[0] ?? null; }
  });
  return {
    prepare: sql => wrap(sql, db.prepare(sql)),
    async batch(list) {
      const r = await db.batch(list.map(s => s.stmt));
      list.forEach((s, i) => note(route, s.sql, r?.[i], now()));
      return r;
    }
  };
}

export async function flush(db, nowMs = Date.now()) {
  if (!pending.size || nowMs - lastFlush < FLUSH_MS) return false;
  lastFlush = nowMs;
  const take = pending;
  pending = new Map();
  const write = () => db.batch([...take].map(([k, v]) => db.prepare(SQL.add).bind(...k.split('|'), ...v)));
  try {
    let res;
    try { res = await write(); } catch (err) {
      if (!/no such table/i.test(String(err?.message ?? err))) throw err;
      await db.prepare(SQL.create).run();
      res = await write();
    }
    // the counter's own cost goes into the next flush
    for (const r of res ?? []) note('meter', SQL.add, r, nowMs);
    return true;
  } catch {
    for (const [k, v] of take) add(k, ...v);
    return false;
  }
}

// Runs a route handler with a counted binding, then flushes in the background. METER = "0" turns it off.
export function counted(route, ctx, run) {
  const {env} = ctx;
  if (env.METER === '0' || !env.TALLY) return run(env);
  return Promise.resolve(run({...env, TALLY: metered(env.TALLY, route)}))
    .finally(() => { try { ctx.waitUntil(flush(env.TALLY).catch(() => {})); } catch { /* no context */ } });
}
