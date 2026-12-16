// Stream drops: one row per accepted round, read by the stream's poller. Holds no IP, cookie or user agent.
// A name is kept only when it is a common first name from the allow list; anything else is stored as null.
import {ALLOWED, BLOCKED, BLOCKED_PART} from './dropnames.js';
import {seedDue, seedRow, REAL_WINDOW_MS} from './seed.js';
import {register} from './meter.js';

export const NAME_MAX = 16, FRESH_MS = 15 * 60000, KEEP_MS = 24 * 3600000, PAGE = 20;

// '' or anything refused -> null. The stored spelling is Capitalised, never the visitor's own casing.
// What a player typed -> the one name that may be shown: the first word only ('Rich Wess', 'Rich W.' -> 'Rich'), then screenName.
export function firstName(raw) {
  if (typeof raw !== 'string') return null;
  return screenName(raw.trim().split(/\s+/)[0].replace(/[.,!]+$/, ''));
}

export function screenName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  if (name.length > NAME_MAX || !/^[A-Za-z]+$/.test(name)) return null;
  const low = name.toLowerCase();
  if (!ALLOWED.has(low) || BLOCKED.has(low) || BLOCKED_PART.some(p => low.includes(p))) return null;
  return low[0].toUpperCase() + low.slice(1);
}

export const SQL = {
  create: 'CREATE TABLE IF NOT EXISTS drops(id INTEGER PRIMARY KEY AUTOINCREMENT, t_utc TEXT NOT NULL, name TEXT, packages INTEGER NOT NULL, flight TEXT NOT NULL, place TEXT NOT NULL, seed INTEGER NOT NULL DEFAULT 0)',
  addSeedColumn: 'ALTER TABLE drops ADD COLUMN seed INTEGER NOT NULL DEFAULT 0',
  // D1 bills every row a statement reads. These make each read a short index walk instead of a scan of the whole table.
  indexSeedId: 'CREATE INDEX IF NOT EXISTS drops_seed_id ON drops(seed, id)',
  indexSeedT: 'CREATE INDEX IF NOT EXISTS drops_seed_t ON drops(seed, t_utc, name, packages)',
  indexT: 'CREATE INDEX IF NOT EXISTS drops_t ON drops(t_utc)',
  state: 'SELECT (SELECT id FROM drops ORDER BY id DESC LIMIT 1) AS lastId, (SELECT t_utc FROM drops ORDER BY id DESC LIMIT 1) AS lastT, '
    + '(SELECT t_utc FROM drops WHERE seed = 0 ORDER BY id DESC LIMIT 1) AS realT, (SELECT COUNT(*) FROM (SELECT 1 FROM drops WHERE seed = 0 AND t_utc >= ?1 LIMIT 4)) AS real30',
  // one seed per quiet gap: the row is written only if no newer row appeared since the state was read
  insertSeed: 'INSERT INTO drops(t_utc, name, packages, flight, place, seed) SELECT ?1, ?2, ?3, ?4, ?5, 1 WHERE NOT EXISTS (SELECT 1 FROM drops WHERE id > ?6)',
  insert: 'INSERT INTO drops(t_utc, name, packages, flight, place) VALUES (?1, ?2, ?3, ?4, ?5)',
  after: 'SELECT id, t_utc, name, packages, flight, place, seed FROM (SELECT id, t_utc, name, packages, flight, place, seed FROM drops WHERE t_utc >= ?2 AND id > ?1 ORDER BY t_utc, id LIMIT ' + PAGE + ') ORDER BY id',
  clean: 'DELETE FROM drops WHERE id IN (SELECT id FROM drops WHERE t_utc < ?1 ORDER BY t_utc LIMIT 50)'
};

register('drops', SQL);

const iso = ms => new Date(ms).toISOString();
const noTable = err => /no such table/i.test(String(err?.message ?? err));
// The first release made the table without the seed column.
const noSeed = err => /no such column: seed|no column named seed/i.test(String(err?.message ?? err));

// The table is made on first use, so no one has to run a schema step by hand.
// Once per worker instance; a failure (no table or no seed column yet) is retried on the next call.
let indexed = false;
export const resetIndexes = () => { indexed = false; };      // tests only
async function withIndexes(db) {
  if (indexed) return;
  try { for (const k of ['indexSeedId', 'indexSeedT', 'indexT']) await db.prepare(SQL[k]).run(); indexed = true; } catch { /* retried */ }
}
async function withTable(db, run) {
  await withIndexes(db);
  try { return await run(); } catch (err) {
    if (noTable(err)) await db.prepare(SQL.create).run();
    else if (noSeed(err)) await db.prepare(SQL.addSeedColumn).run();
    else throw err;
    await withIndexes(db);
    return await run();
  }
}

export async function addDrop(db, nowMs, {name, packages, flight, place}) {
  await withTable(db, () => db.prepare(SQL.insert).bind(iso(nowMs), name, packages, flight, place).run());
}

export async function readDrops(db, nowMs, after) {
  const r = await withTable(db, () => db.prepare(SQL.after).bind(after, iso(nowMs - FRESH_MS)).all());
  return (r?.results ?? []).map(({seed, ...row}) => ({...row, seed: seed === 1}));
}

// Writes one elf row when the drop feed has been quiet long enough. Never touches the player tally.
export async function addSeedIfQuiet(db, nowMs, flights, rand = Math.random) {
  const r = await withTable(db, () => db.prepare(SQL.state).bind(iso(nowMs - REAL_WINDOW_MS)).first());
  const ms = t => (t ? Date.parse(t) : null);
  if (!flights.length || !seedDue(nowMs, {lastMs: ms(r?.lastT), lastId: r?.lastId, lastRealMs: ms(r?.realT), real30: r?.real30 ?? 0})) return;
  const s = seedRow(flights, rand);
  const w = await db.prepare(SQL.insertSeed).bind(iso(nowMs), s.name, s.packages, s.flight, s.place, r?.lastId ?? 0).run();
  if (w?.meta?.changes !== 0) await cleanDrops(db, nowMs);      // elf rows are cleaned too, not only after a real play
}

export async function cleanDrops(db, nowMs) {
  try { await db.prepare(SQL.clean).bind(iso(nowMs - KEEP_MS)).run(); } catch { /* best effort */ }
}
