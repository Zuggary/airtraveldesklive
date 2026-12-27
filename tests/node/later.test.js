"use strict";
const test = require("node:test");
const assert = require("node:assert");
const L = require("../../later.js");

const NOW = Date.parse("2026-12-27T14:00:00Z");
const plan = {
  built_at: "2026-12-27T13:58:00+00:00",
  airports: {
    SFO: { name: "San Francisco International", lines: [
      { what: "a delay program", odds: "probable", when: "after 8 AM Pacific", text: "T1", until: "2026-12-28T08:00:00+00:00" },
      { what: "a ground stop", odds: "possible", when: "until 5 AM Pacific", text: "PAST", until: "2026-12-27T13:00:00+00:00" },
    ] },
  },
};

test("airport page shows only the lines still ahead", () => {
  assert.deepStrictEqual(L.airportSentences(plan, "SFO", NOW), ["T1"]);
  assert.deepStrictEqual(L.airportSentences(plan, "ATL", NOW), []);
});

test("home page names the airport", () => {
  assert.deepStrictEqual(L.homeSentences(plan, NOW), ["San Francisco International (SFO): a delay program is probable after 8 AM Pacific."]);
});

test("an old or missing file shows nothing", () => {
  assert.strictEqual(L.fresh(plan, NOW), true);
  assert.strictEqual(L.fresh(plan, NOW + 4 * 3600 * 1000), false);
  assert.strictEqual(L.fresh(null, NOW), false);
});
