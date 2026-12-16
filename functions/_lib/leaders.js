// Today's named loaders, summed from the drop rows the site already keeps for 24 hours. Read only.
// A row has a name only when it passed screenName (a common first name); seed (elf) rows are left out.
import {screenName} from './drops.js';
import {register} from './meter.js';

export const ZONE = 'America/Los_Angeles';
export const LEADER_SQL = {
  top: 'SELECT name, SUM(packages) AS total, COUNT(*) AS plays, MAX(packages) AS best FROM drops WHERE seed = 0 AND name IS NOT NULL AND t_utc >= ?1 GROUP BY name ORDER BY total DESC, name LIMIT 5',
  last: 'SELECT a.id AS id, a.name AS name, a.packages AS packages, a.t_utc AS t_utc, (SELECT SUM(b.packages) FROM drops b WHERE b.seed = 0 AND b.name = a.name AND b.t_utc >= ?1) AS total FROM (SELECT id, name, packages, t_utc FROM drops WHERE seed = 0 AND name IS NOT NULL AND t_utc >= ?1 ORDER BY id DESC LIMIT 1) a'
};

register('leaders', LEADER_SQL);

// Midnight Pacific at the start of the Pacific day that holds nowMs: the daily reset.
export function dayStartMs(nowMs) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'}).formatToParts(nowMs).map(x => [x.type, x.value]));
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(nowMs / 1000) * 1000;
  return Date.UTC(p.year, p.month - 1, p.day) - offset;
}

export async function readLeaders(db, nowMs) {
  const since = new Date(dayStartMs(nowMs)).toISOString();
  try {
    const top = await db.prepare(LEADER_SQL.top).bind(since).all();
    const last = await db.prepare(LEADER_SQL.last).bind(since).first();
    const clean = r => r && screenName(r.name) === r.name;
    return {since, top: (top?.results ?? []).filter(clean), last: clean(last) ? last : null};
  } catch (err) {
    // no drop table (or no seed column) yet: nobody has played
    if (/no such table|no such column/i.test(String(err?.message ?? err))) return {since, top: [], last: null};
    throw err;
  }
}
