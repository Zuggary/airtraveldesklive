"use strict";
const test = require("node:test");
const assert = require("node:assert");
const A = require("../../lib.js");

const NOW = Date.parse("2026-12-26T21:30:00-08:00");
function sighting(o) {
  return Object.assign({ type: "MD11", tail: "N1", hex: "abc", last_seen_utc: "2026-12-26 20:30:00.5-08",
    track: [[34, -118, null, 0], [35, -118, null, 5]] }, o);
}
function log(sightings, types) {
  return { sightings, types: types || [{ type: "MD11", tier: "epic", private: false }] };
}

test("shows the last track point, the heading and the age", () => {
  const [g] = A.goldPlanes(log([sighting()]), NOW);
  assert.deepStrictEqual([g.lat, g.lon, g.heading, g.age, g.id], [35, -118, 0, 59, "N1"]);
  assert.match(g.label, /^N1 \(MD11\), last seen /);
});

test("leaves out old, outside-the-map, private, unknown and broken rows", () => {
  const bad = [
    sighting({ last_seen_utc: "2026-12-26 17:00:00-08" }),
    sighting({ last_seen_utc: "" }),
    sighting({ track: [[51.5, -0.1]] }),
    sighting({ track: [] }),
    sighting({ type: "ZZZZ" }),
    sighting({ tail: null, callsign: null, hex: "" })
  ];
  assert.deepStrictEqual(A.goldPlanes(log(bad), NOW), []);
  assert.deepStrictEqual(A.goldPlanes(log([sighting()], [{ type: "MD11", tier: "epic", private: true }]), NOW), []);
  assert.deepStrictEqual(A.goldPlanes(null, NOW), []);
});

test("legendary first, then newest, at most 12", () => {
  const many = [];
  for (let i = 0; i < 20; i++) { many.push(sighting({ tail: "N" + i, last_seen_utc: "2026-12-26 21:" + String(i).padStart(2, "0") + ":00-08" })); }
  many.push(sighting({ type: "AN12", tail: "OLD", last_seen_utc: "2026-12-26 19:00:00-08" }));
  const got = A.goldPlanes(log(many, [{ type: "MD11", tier: "epic", private: false }, { type: "AN12", tier: "legendary", private: false }]), NOW);
  assert.strictEqual(got.length, 12);
  assert.deepStrictEqual([got[0].id, got[1].id], ["OLD", "N19"]);
});
