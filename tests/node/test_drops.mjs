// Stream drops: POST /api/tally with a name, the drop row, and GET /api/drops. Runs the real SQL on SQLite (Node 22.5+).
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handlePost, allowedFlights, resetModeCache, ORIGINS} from '../../functions/api/tally.js';
import {cachedGet, parseAfter} from '../../functions/api/drops.js';
import {screenName, addDrop, readDrops, cleanDrops, addSeedIfQuiet} from '../../functions/_lib/drops.js';
import {ELVES, MAX_GAP_MS} from '../../functions/_lib/seed.js';
import {ALLOWED} from '../../functions/_lib/dropnames.js';
import {createCounter} from '../../play/src/counter.js';
import {dropLine} from '../../play/src/endtext.js';

// The part of the D1 API the Worker uses.
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE country(cc TEXT PRIMARY KEY, players INTEGER); CREATE TABLE flight(day TEXT, flight TEXT, players INTEGER, PRIMARY KEY(day, flight));' +
    'CREATE TABLE place(id TEXT PRIMARY KEY, players INTEGER); CREATE TABLE minute(m TEXT PRIMARY KEY, n INTEGER); CREATE TABLE seen(k TEXT PRIMARY KEY)');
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
  return {prepare, batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; }, raw: db};
}

const NOW = Date.parse('2026-12-13T09:00:00Z');
const flight = () => [...allowedFlights(NOW).keys()][1];
const post = (body, env, now = NOW) => handlePost(new Request('https://airtraveldesklive.com/api/tally', {
  method: 'POST', headers: {origin: ORIGINS[0], 'content-type': 'application/json'}, body: JSON.stringify(body)
}), env, now);
let sidNo = 0;
const body = extra => ({flight: flight(), run_utc: new Date(NOW).toISOString(), count: 12, sid: (++sidNo).toString(16).padStart(16, '0'), ...extra});
const rows = env => env.TALLY.raw.prepare('SELECT name, packages, t_utc, flight, place FROM drops ORDER BY id').all();

test('a name is kept only when it is a common first name', () => {
  assert.equal(screenName('  zachary '), 'Zachary');
  assert.equal(screenName('MARIA'), 'Maria');
  for (const short of ['zach', 'mike', 'chris', 'matt', 'katie', 'jen'])
    assert.ok(screenName(short), short);
  for (const refused of ['bob', 'dan', 'dick'])
    assert.equal(screenName(refused), null, refused);
  for (const bad of ['', ' ', 'Xq9z', 'two words', 'a'.repeat(17), 'admin', 'santa', 'biden', 'trump', '<b>', null, 7])
    assert.equal(screenName(bad), null, String(bad));
  assert.ok(ALLOWED.size > 2000);
});

test('an accepted round writes one drop row; a repeat of the same round writes none', async () => {
  resetModeCache();
  const env = {TALLY: d1()};
  const b = body({name: 'Maria'});
  const first = await (await post(b, env)).json();
  assert.equal(first.drop, true);
  assert.equal(first.name, 'Maria');
  assert.equal(first.total, 12);
  const again = await (await post(b, env)).json();
  assert.equal(again.drop, undefined);
  assert.equal(rows(env).length, 1);
  assert.deepEqual({...rows(env)[0], place: undefined}, {name: 'Maria', packages: 12, t_utc: '2026-12-13T09:00:00.000Z', flight: b.flight, place: undefined});
  assert.ok(rows(env)[0].place);
});

test('no name and a refused name both drop as nameless; the refused text is never stored', async () => {
  const env = {TALLY: d1()};
  assert.equal((await (await post(body({}), env)).json()).name, null);
  assert.equal((await (await post(body({name: 'Zzxqy'}), env)).json()).name, null);
  assert.deepEqual(rows(env).map(r => r.name), [null, null]);
  assert.ok(!JSON.stringify(rows(env)).includes('Zzxqy'));
});

test('a name that is too long or not text is refused, and extra keys still are', async () => {
  const env = {TALLY: d1()};
  for (const b of [body({name: 'x'.repeat(17)}), body({name: 5}), body({name: 'Maria', extra: 1}), body({Name: 'Maria'})])
    assert.equal((await post(b, env)).status, 400);
});

test('a broken drop table never loses the count', async () => {
  const env = {TALLY: d1()};
  env.TALLY.raw.exec('CREATE TABLE drops(wrong INTEGER)');
  const r = await (await post(body({name: 'Maria'}), env)).json();
  assert.equal(r.total, 12);
  assert.equal(r.drop, undefined);
});

test('GET returns newer and fresh events, oldest first, 20 at most', async () => {
  const db = d1();
  await addDrop(db, NOW - 16 * 60000, {name: null, packages: 1, flight: 'SF1', place: 'a'});
  for (let i = 0; i < 25; i++) await addDrop(db, NOW - 1000, {name: 'Maria', packages: i + 1, flight: 'SF1', place: 'a'});
  const get = async q => (await cachedGet('https://airtraveldesklive.com/api/drops' + q, {TALLY: db}, p => p, null, NOW));
  const events = (await (await get('')).json()).events;
  assert.equal(events.length, 20);
  assert.equal(events[0].id, 2);
  assert.deepEqual(Object.keys(events[0]).sort(), ['flight', 'id', 'name', 'packages', 'place', 'seed', 't_utc']);
  assert.equal((await (await get('?after=' + events[19].id)).json()).events.length, 5);
  assert.equal((await get('?after=-1')).status, 400);
  assert.equal((await get('?after=1;DROP')).status, 400);
  assert.equal(parseAfter('https://x/api/drops?after=7'), 7);
});

test('GET works before any round was ever posted, and old rows are removed', async () => {
  const db = d1();
  assert.deepEqual(await readDrops(db, NOW, 0), []);
  await addDrop(db, NOW - 25 * 3600000, {name: null, packages: 1, flight: 'SF1', place: 'a'});
  await addDrop(db, NOW, {name: null, packages: 2, flight: 'SF1', place: 'a'});
  await cleanDrops(db, NOW);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM drops').get().n, 1);
});

test('the game sends a name only when one was typed, and words the end line', async () => {
  const sent = [];
  const counter = createCounter({enabled: true, url: '/api/tally', now: () => NOW,
    fetchImpl: async (u, o) => { sent.push(JSON.parse(o.body)); return {ok: true, json: async () => ({flight: 'SF1', total: 3, cap: 60, drop: true, name: null})}; }});
  await counter.report({flight: 'SF1', count: 3});
  const res = await counter.report({flight: 'SF1', count: 3, name: ' Bo '});
  assert.equal('name' in sent[0], false);
  assert.equal(sent[1].name, 'Bo');
  assert.equal(res.drop, true);
  assert.equal(dropLine(null, 'Bo', true), '');
  assert.equal(dropLine({drop: true, name: 'Maria'}, 'maria', true), 'Your drop is headed to the stream as Maria.');
  assert.equal(dropLine({drop: true, name: null}, '', true), 'Your drop is headed to the stream as A helper.');
  assert.match(dropLine({drop: true, name: null}, 'Zzxqy', false), /Stream drops start soon\. Only common first names show\./);
});

const FLIGHTS = [{flight: 'SF1', id: 'ohio'}, {flight: 'SF2', id: 'texas'}];

test('seeds are off unless SEED_DROPS is 1', async () => {
  const db = d1();
  const get = env => cachedGet('https://airtraveldesklive.com/api/drops', env, p => p, null, NOW).then(r => r.json());
  assert.deepEqual((await get({TALLY: db})).events, []);
  assert.deepEqual((await get({TALLY: db, SEED_DROPS: '0'})).events, []);
  const events = (await get({TALLY: db, SEED_DROPS: '1'})).events;
  assert.equal(events.length, 1);
  assert.equal(events[0].seed, true);
  assert.ok(ELVES.includes(events[0].name) && events[0].name.startsWith('Elf '));
  assert.ok(events[0].packages >= 4 && events[0].packages <= 18);
});

test('a seed waits for quiet, a real drop holds it back, and players switch it off', async () => {
  const db = d1();
  const count = () => db.raw.prepare('SELECT COUNT(*) AS n FROM drops WHERE seed = 1').get().n;
  await addSeedIfQuiet(db, NOW, FLIGHTS);
  await addSeedIfQuiet(db, NOW + 60000, FLIGHTS);
  assert.equal(count(), 1, 'not every minute');
  await addSeedIfQuiet(db, NOW + MAX_GAP_MS, FLIGHTS);
  assert.equal(count(), 2);
  await addDrop(db, NOW + 2 * MAX_GAP_MS, {name: 'Maria', packages: 3, flight: 'SF1', place: 'ohio'});
  await addSeedIfQuiet(db, NOW + 2 * MAX_GAP_MS + 4 * 60000, FLIGHTS);
  assert.equal(count(), 2, 'held after a real drop');
  for (let i = 0; i < 3; i++) await addDrop(db, NOW + 2 * MAX_GAP_MS + i * 1000, {name: null, packages: 1, flight: 'SF1', place: 'ohio'});
  await addSeedIfQuiet(db, NOW + 2 * MAX_GAP_MS + 20 * 60000, FLIGHTS);
  assert.equal(count(), 2, 'four players in 30 minutes: no seeds');
});

test('a table from the first release gets the seed column', async () => {
  const db = d1();
  db.raw.exec('CREATE TABLE drops(id INTEGER PRIMARY KEY AUTOINCREMENT, t_utc TEXT NOT NULL, name TEXT, packages INTEGER NOT NULL, flight TEXT NOT NULL, place TEXT NOT NULL)');
  await addDrop(db, NOW, {name: 'Maria', packages: 3, flight: 'SF1', place: 'ohio'});
  assert.equal((await readDrops(db, NOW, 0))[0].seed, false);
  await addSeedIfQuiet(db, NOW + 30 * 60000, FLIGHTS);
  assert.equal((await readDrops(db, NOW + 30 * 60000, 1))[0].seed, true);
});
