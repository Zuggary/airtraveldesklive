// Stream drops: one row per accepted round, read by the stream's poller. Holds no IP, cookie or user agent.
// A name is kept only when it is a common first name from the allow list; anything else is stored as null.
import {ALLOWED, BLOCKED, BLOCKED_PART} from './dropnames.js';

export const NAME_MAX = 16, FRESH_MS = 15 * 60000, KEEP_MS = 24 * 3600000, PAGE = 20;

// '' or anything refused -> null. The stored spelling is Capitalised, never the visitor's own casing.
export function screenName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  if (name.length > NAME_MAX || !/^[A-Za-z]+$/.test(name)) return null;
  const low = name.toLowerCase();
  if (!ALLOWED.has(low) || BLOCKED.has(low) || BLOCKED_PART.some(p => low.includes(p))) return null;
  return low[0].toUpperCase() + low.slice(1);
}

export const SQL = {
  create: 'CREATE TABLE IF NOT EXISTS drops(id INTEGER PRIMARY KEY AUTOINCREMENT, t_utc TEXT NOT NULL, name TEXT, packages INTEGER NOT NULL, flight TEXT NOT NULL, place TEXT NOT NULL)',
  insert: 'INSERT INTO drops(t_utc, name, packages, flight, place) VALUES (?1, ?2, ?3, ?4, ?5)',
  after: 'SELECT id, t_utc, name, packages, flight, place FROM drops WHERE id > ?1 AND t_utc >= ?2 ORDER BY id LIMIT ' + PAGE,
  clean: 'DELETE FROM drops WHERE id IN (SELECT id FROM drops WHERE t_utc < ?1 ORDER BY id LIMIT 50)'
};

const iso = ms => new Date(ms).toISOString();
const noTable = err => /no such table/i.test(String(err?.message ?? err));

// The table is made on first use, so no one has to run a schema step by hand.
async function withTable(db, run) {
  try { return await run(); } catch (err) {
    if (!noTable(err)) throw err;
    await db.prepare(SQL.create).run();
    return await run();
  }
}

export async function addDrop(db, nowMs, {name, packages, flight, place}) {
  await withTable(db, () => db.prepare(SQL.insert).bind(iso(nowMs), name, packages, flight, place).run());
}

export async function readDrops(db, nowMs, after) {
  const r = await withTable(db, () => db.prepare(SQL.after).bind(after, iso(nowMs - FRESH_MS)).all());
  return r?.results ?? [];
}

export async function cleanDrops(db, nowMs) {
  try { await db.prepare(SQL.clean).bind(iso(nowMs - KEEP_MS)).run(); } catch { /* best effort */ }
}
