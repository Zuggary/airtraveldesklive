// CoS 419: the D1 counter, on a real D1 (miniflare). Run: MF=<dir with node_modules/miniflare> node tests/node/test_meter.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import * as meter from '../../functions/_lib/meter.js';
import * as drops from '../../functions/api/drops.js';
import * as leaders from '../../functions/api/leaders.js';
import * as tally from '../../functions/api/tally.js';
import * as api from '../../functions/api/meter.js';
const {Miniflare} = createRequire(process.env.MF + '/x.js')('miniflare');

const mf = new Miniflare({modules: true, script: 'export default {}', d1Databases: ['TALLY']});
const db = await mf.getD1Database('TALLY');
for (const q of ['CREATE TABLE seen(k TEXT PRIMARY KEY)', 'CREATE TABLE country(cc TEXT PRIMARY KEY, players INTEGER)',
  'CREATE TABLE flight(day TEXT, flight TEXT, players INTEGER, PRIMARY KEY(day, flight))',
  'CREATE TABLE place(id TEXT PRIMARY KEY, players INTEGER)', 'CREATE TABLE minute(m TEXT PRIMARY KEY, n INTEGER)']) await db.prepare(q).run();
const waits = [];
const env = {TALLY: db, SEED_DROPS: '1', LEADERS: '1'};
const ctx = (url, e = env) => ({env: e, request: new Request(url), waitUntil: p => waits.push(p)});
const settle = async () => { while (waits.length) await waits.shift(); };
const read = async () => (await db.prepare(meter.SQL.since).bind('2000').all()).results;

assert.equal((await api.onRequestGet(ctx('https://x/api/meter'))).status, 200);   // no table yet
assert.equal((await drops.onRequestGet(ctx('https://x/api/drops?after=0'))).status, 200);
await settle();
assert.equal((await leaders.onRequestGet(ctx('https://x/api/leaders'))).status, 200);   // held: inside FLUSH_MS
assert.equal((await tally.onRequestGet(ctx('https://x/api/tally'))).status, 200);
await settle();
let rows = await read();
const q = () => new Set(rows.map(r => r.route + ' ' + r.q));
assert.ok(q().has('drops drops.after') && q().has('drops drops.state'), [...q()].join());
assert.ok(!q().has('leaders leaders.top'));
assert.ok(await meter.flush(db, Date.now() + meter.FLUSH_MS + 1));
rows = await read();
assert.ok(q().has('leaders leaders.top') && q().has('tally tally.countries') && q().has('meter meter.add'), [...q()].join());
assert.ok(!rows.some(r => r.q === 'other'), [...q()].join());
assert.ok(rows.reduce((a, r) => a + r.rows_written, 0) > 0);

// a counted route answers the same as an uncounted one
const a = await (await drops.onRequestGet(ctx('https://x/api/drops?after=0', {...env, METER: '0'}))).json();
const b = await (await drops.onRequestGet(ctx('https://x/api/drops?after=0'))).json();
assert.deepEqual(a, b);
await settle();

// a failed write keeps the totals for the next flush
meter.resetMeter();
await meter.metered(db, 'r').prepare(meter.SQL.since).bind('2000').all();
assert.equal(await meter.flush({prepare: () => ({bind: () => ({})}), batch: async () => { throw new Error('down'); }}, 1e12), false);
assert.equal(await meter.flush(db, 2e12), true);
assert.ok((await read()).some(r => r.route === 'r' && r.q === 'meter.since'));

// a real player post through the counted binding (first, batch, run): same answer, and it is counted
meter.resetMeter();
const flight = [...tally.allowedFlights(Date.now(), await tally.modeState({}, Date.now())).keys()][1];
const request = new Request('https://x/api/tally', {method: 'POST', headers: {origin: tally.ORIGINS[0], 'content-type': 'application/json'},
  body: JSON.stringify({count: 3, flight, name: 'Beth', run_utc: new Date().toISOString(), sid: '0123456789abcdef'})});
const res = await tally.onRequestPost({env, request, waitUntil: p => waits.push(p)});
assert.deepEqual(await res.json(), {flight, total: 3, cap: 60, drop: true, name: 'Beth'});
await settle();
const posted = await read();
for (const k of ['tally.read', 'tally.seen', 'tally.minute', 'drops.insert']) assert.ok(posted.some(r => r.route === 'post' && r.q === k), k);

meter.resetMeter();
await meter.metered(db, 'r').prepare(meter.SQL.since).bind('2000').all();
assert.equal(await meter.flush(db, 3e12), true);
await meter.flush(db, 4e12);
const self = (await read()).filter(r => r.q === 'meter.add' && r.route === 'meter' && r.hour.startsWith('2065'));
console.log('PASS meter; cost of one counter upsert:', self.map(r => r.rows_read / r.calls + ' read ' + r.rows_written / r.calls + ' written').join(', '));
await mf.dispose();
