// The flight page must give the on-air schedule field by field. Usage: node tests/flights_match.mjs REFERENCE.json
// REFERENCE.json = output of `node scripts/an840_flightlog.mjs --scene <airing tree> --from <ISO> --hours 24` (factory repo).
import {readFileSync} from 'node:fs';
import {build, runsBetween} from '../flights/flights.js';

const ref = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const read = f => JSON.parse(readFileSync(new URL('../flights/data/' + f, import.meta.url), 'utf8'));
const ctx = build(read('departures.json'), read('destinations.json'));
const from = Date.parse(ref.runs[0].arrive_utc) - 600e3, to = Date.parse(ref.runs.at(-1).arrive_utc) + 600e3;
const mine = new Map(runsBetween(ctx, from, to).map(r => [r.i, r]));
let bad = 0;
for (const r of ref.runs) {
  const m = mine.get(r.run);
  const ok = m && m.flight === r.flight && m.id === r.place && m.city === r.where &&
    new Date(m.startMs).toISOString().replace('.000Z', 'Z') === r.arrive_utc &&
    new Date(m.liftoffMs).toISOString().replace('.000Z', 'Z') === r.liftoff_utc;
  if (!ok) { bad++; if (bad < 5) console.log('DIFF', JSON.stringify(r), JSON.stringify(m)); }
}
console.log(`${ref.runs.length} runs compared, ${bad} differ`);
process.exit(bad ? 1 : 0);
