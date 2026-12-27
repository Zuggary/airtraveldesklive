"use strict";
const test = require("node:test");
const assert = require("node:assert");
const L = require("../../later.js");

const NOW = Date.parse("2026-12-27T14:00:00Z"); // 6 AM in San Francisco
const line = (kind, at, start, until) => ({ what: "a delay program", odds: "probable", kind, at, start, until });
const plan = {
  built_at: "2026-12-27T13:58:00+00:00",
  airports: {
    SFO: { name: "San Francisco International", tz: "America/Los_Angeles", lines: [
      line("after", "8 AM Pacific", "2026-12-27T16:00:00+00:00", "2026-12-28T08:00:00+00:00"),
      line("until", "5 AM Pacific", "2026-12-27T13:00:00+00:00", "2026-12-27T13:00:00+00:00"),
    ] },
  },
};
const one = (l, now) => L.airportSentences({ airports: { SFO: { tz: "America/Los_Angeles", lines: [l] } } }, "SFO", Date.parse(now));

test("before the start it says later today; a finished line is gone", () => {
  assert.deepStrictEqual(L.airportSentences(plan, "SFO", NOW), ["Later today: the FAA says a delay program is probable after 8 AM Pacific. It may not happen."]);
  assert.deepStrictEqual(L.airportSentences(plan, "ATL", NOW), []);
});

test("after the start it no longer says later", () => {
  assert.deepStrictEqual(one(plan.airports.SFO.lines[0], "2026-12-27T17:00:00Z"), ["The FAA day plan says a delay program is probable from 8 AM Pacific on. It may not happen."]);
});

test("a start on the next local day says tomorrow", () => {
  const l = line("after", "8 AM Pacific", "2026-12-28T16:00:00+00:00", "2026-12-29T08:00:00+00:00");
  assert.deepStrictEqual(one(l, "2026-12-28T00:30:00Z"), ["Tomorrow: the FAA says a delay program is probable after 8 AM Pacific. It may not happen."]);
  assert.deepStrictEqual(L.homeSentences({ airports: { SFO: { name: "SF", tz: "America/Los_Angeles", lines: [l] } } }, Date.parse("2026-12-28T00:30:00Z")), ["SF (SFO): a delay program is probable tomorrow after 8 AM Pacific."]);
});

test("home page names the airport", () => {
  assert.deepStrictEqual(L.homeSentences(plan, NOW), ["San Francisco International (SFO): a delay program is probable after 8 AM Pacific."]);
});

test("an old or missing file shows nothing", () => {
  assert.strictEqual(L.fresh(plan, NOW), true);
  assert.strictEqual(L.fresh(plan, NOW + 4 * 3600 * 1000), false);
  assert.strictEqual(L.fresh(null, NOW), false);
});
