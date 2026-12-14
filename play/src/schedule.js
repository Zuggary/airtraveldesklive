import {departureDefaults, departureAt, nextDeparture} from './mods/lib/departure.js';
import {runAt, runIndexAt, flightNo, runDestination} from './mods/lib/flight-board.js';
import {readDestinations} from './mods/lib/destinations.js';

export const doorLeadSeconds = 20;

export function scheduleConfig(departuresJson) {
  return {departures: {...departureDefaults, ...(departuresJson ?? {})}};
}

export function destinationState(destinationsJson, modeJson, fallbackMode = 'world') {
  const builtin = readDestinations(destinationsJson, [], false).state;
  if (!builtin) return null;
  if (modeJson) {
    const live = readDestinations(modeJson, builtin.places).state;
    if (live) return live;
  }
  return {mode: fallbackMode, places: builtin.places};
}

export function flightOf(run, config, state) {
  const r = runAt(run.index, config.departures);
  const dest = runDestination(state, r);
  const m = run.marks;
  return {
    index: run.index, flight: flightNo(run.index), id: dest.id, city: dest.city, short: dest.short,
    startMs: r.startMs, doorMs: r.startMs + m.door * 1000, liftoffMs: r.startMs + m.liftoff * 1000,
    touchdownMs: r.startMs + m.touchdown * 1000
  };
}

export function targetFlight(ms, config, state) {
  const cur = departureAt(ms, config);
  if (cur && cur.startMs + cur.marks.door * 1000 - ms >= doorLeadSeconds * 1000) return flightOf(cur, config, state);
  let next = nextDeparture(ms, config);
  while (next && next.startMs + next.marks.door * 1000 - ms < doorLeadSeconds * 1000) next = nextDeparture(next.startMs + 1, config);
  return next ? flightOf(next, config, state) : null;
}

export function nextFlightAfter(f, config, state) {
  if (!f?.startMs) return null;
  let next = nextDeparture(f.startMs + 1, config);
  if (!next) return null;
  const firstNext = flightOf(next, config, state);
  let nf = firstNext;
  for (let tries = 0; tries < 24 && nf.id === f.id && state?.places?.length > 1; tries++) {
    next = nextDeparture(next.startMs + 1, config);
    if (!next) return firstNext;
    nf = flightOf(next, config, state);
  }
  return nf;
}

export function roundFlight(baseFlight, round, config, state) {
  let f = baseFlight;
  for (let k = 1; k < round && f; k++) f = nextFlightAfter(f, config, state);
  return f ?? null;
}

export function endFlight(f, nowMs, config, state) {
  if (!f?.doorMs || nowMs <= f.doorMs) return {flight: f, moved: false};
  return {flight: targetFlight(nowMs, config, state), moved: true};
}

export function flightsBetween(fromMs, toMs, config, state) {
  const out = [];
  let run = nextDeparture(runAt(runIndexAt(fromMs, config.departures), config.departures).startMs - 1, config);
  while (run && run.startMs < toMs) {
    out.push(flightOf(run, config, state));
    run = nextDeparture(run.startMs + 1, config);
  }
  return out;
}

export function localClock(ms, timeZone) {
  const s = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit', hour12: true, ...(timeZone ? {timeZone} : {})}).format(ms);
  return s.replace(/\s?AM$/i, ' am').replace(/\s?PM$/i, ' pm');
}
