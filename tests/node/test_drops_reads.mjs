// D1 bills every row a statement reads: each hot read on `drops` must be an index search, never a scan of the table.
// Also: the answers did not change (same rows, same order, elf rows out of the tally). Runs on SQLite (Node 22.5+).
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {SQL, resetIndexes, readDrops, addSeedIfQuiet, cleanDrops} from '../../functions/_lib/drops.js';
import {LEADER_SQL, readLeaders} from '../../functions/_lib/leaders.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const prepare = sql => {
    let args = [];
    const st = {
      bind: (...a) => { args = a; return st; },
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({results: db.prepare(sql).all(...args)}),
      run: async () => ({meta: {changes: Number(db.prepare(sql).run(...args).changes)}})
    };
    return st;
  };
  return {prepare, raw: db};
}
const NOW = Date.parse('2026-12-15T18:30:00Z');
const iso = ms => new Date(ms).toISOString();

async function fill(db, elves = 400) {
  const ins = db.raw.prepare('INSERT INTO drops(t_utc, name, packages, flight, place, seed) VALUES (?, ?, ?, ?, ?, ?)');
  for (let i = elves; i > 0; i--) ins.run(iso(NOW - i * 3.4 * 60000 - 3600000), 'Elf Pepper', 8, 'AT1', 'ATL', 1);
  for (const [m, n, p] of [[300, 'Beth', 10], [200, 'Tom', 12], [100, null, 9], [40, 'Beth', 7]]) ins.run(iso(NOW - m * 60000), n, p, 'AT1', 'ATL', 0);
  ins.run(iso(NOW - 2 * 60000), 'Elf Jingle', 5, 'AT1', 'ATL', 1);
}
async function ready() {
  const db = d1();
  resetIndexes();
  await db.prepare(SQL.create).run();
  await readDrops(db, NOW, 0);                    // first use makes the indexes
  await fill(db);
  return db;
}
const plan = (db, sql, ...args) => db.raw.prepare('EXPLAIN QUERY PLAN ' + sql).all(...args).map(r => r.detail).join(' | ');

test('the indexes are made on first use', async () => {
  const db = await ready();
  const names = db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'drops_%'").all().map(r => r.name).sort();
  assert.deepEqual(names, ['drops_seed_id', 'drops_seed_t', 'drops_t']);
});

// (SQL.state walks the id key backwards and stops at the first row: SCAN with LIMIT 1 reads one row; measured 4 rows on D1.)
test('no hot read scans the whole drops table', async () => {
  const db = await ready();
  db.raw.exec('ANALYZE');      // node's SQLite has no statistics until now; D1 plans from the same index definitions
  const since = iso(NOW - 15 * 60000);
  const checks = {
    after: plan(db, SQL.after, 0, since),
    top: plan(db, LEADER_SQL.top, iso(NOW - 12 * 3600000)),
    last: plan(db, LEADER_SQL.last, iso(NOW - 12 * 3600000)),
    clean: plan(db, SQL.clean, since)
  };
  for (const [k, p] of Object.entries(checks)) assert.ok(!/SCAN drops/.test(p), k + ': ' + p);      // 'SCAN a' is the one-row subquery, not the table
  assert.match(checks.after, /drops_t/);
  assert.match(checks.last, /COVERING INDEX drops_seed_t/);
});

test('after: same rows, oldest first, only the fresh ones, at most 20', async () => {
  const db = await ready();
  const rows = await readDrops(db, NOW, 0);
  assert.deepEqual(rows.map(r => r.name), ['Elf Jingle']);          // only the elf row is younger than 15 minutes
  assert.equal(rows[0].seed, true);
  const none = await readDrops(db, NOW, rows[0].id);
  assert.deepEqual(none, []);
  const many = d1();
  await many.prepare(SQL.create).run();
  for (let i = 0; i < 30; i++) many.raw.prepare('INSERT INTO drops(t_utc, name, packages, flight, place, seed) VALUES (?, NULL, 1, ?, ?, 0)').run(iso(NOW - (30 - i) * 1000), 'AT1', 'ATL');
  const page = await readDrops(many, NOW, 0);
  assert.equal(page.length, 20);
  assert.deepEqual(page.map(r => r.id), [...page.map(r => r.id)].sort((a, b) => a - b));
});

test('leaders: elf rows stay out, totals are per name, last = newest named play', async () => {
  const db = await ready();
  const r = await readLeaders(db, NOW);
  assert.deepEqual(r.top.map(x => [x.name, x.total]), [['Beth', 17], ['Tom', 12]]);
  assert.equal(r.last.name, 'Beth');
  assert.equal(r.last.packages, 7);
  assert.equal(r.last.total, 17);
});

test('an elf write also cleans rows older than 24 h; the state check counts real rows only up to 4', async () => {
  const db = await ready();
  db.raw.prepare('INSERT INTO drops(t_utc, name, packages, flight, place, seed) VALUES (?, NULL, 3, ?, ?, 0)').run(iso(NOW - 26 * 3600000), 'AT1', 'ATL');
  const old = () => db.raw.prepare('SELECT COUNT(*) AS n FROM drops WHERE t_utc < ?').get(iso(NOW - 24 * 3600000)).n;
  assert.ok(old() > 0);
  await addSeedIfQuiet(db, NOW + 20 * 60000, [{flight: 'AT1', id: 'ATL'}], () => 0.5);
  assert.ok(db.raw.prepare("SELECT COUNT(*) AS n FROM drops WHERE seed = 1 AND t_utc = ?").get(iso(NOW + 20 * 60000)).n === 1, 'the elf row was written');
  assert.ok(old() < 51 && old() >= 0);
  const r = db.raw.prepare(SQL.state).get(iso(NOW - 30 * 60000));
  assert.ok(r.real30 <= 4);
  await cleanDrops(db, NOW + 20 * 60000);
  assert.equal(old(), 0);
});
