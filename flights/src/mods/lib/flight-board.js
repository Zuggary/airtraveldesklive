// Flight board maths (pure, no DOM). One schedule feeds the board rows, the NEXT PICKUP timer and the plane tag.
// Marks are the plane run's marks in lib/departure.js (baseMarks); keep them equal.
import {selectTheme} from './destinations.js';

export const marks = {touchdown:26, stop:66, roll:130, liftoff:142};
export const tagFadeSeconds = .6, tagHoldSeconds = 6, flipSeconds = 20;
const mod = (n, d) => ((n % d) + d) % d;
const pad2 = n => String(n).padStart(2, '0');

function schedule(config) {
  const d = config?.departures;
  if (!d || config.effects?.departures === false || !(d.everySeconds > 0)) return null;
  return d;
}
export const runIndexAt = (ms, d) => Math.floor((ms / 1000 - d.offsetSeconds) / d.everySeconds);
export const runAt = (i, d) => ({index:i, startMs:(i * d.everySeconds + d.offsetSeconds) * 1000});
export const hhmm = ms => new Date(ms).toISOString().slice(11, 16);
export const flightNo = i => 'SF' + pad2(mod(i, 100));

// The city of a run, from the scene's own picker. A board shows a city even when the feed says mode 'off'.
// Text: place.where if present, else the label without 'Next stop: '. short = uppercase, 15 characters at most.
export function placeText(place) {
  const where = typeof place?.where === 'string' && place.where.trim() ? place.where.trim() : null;
  return where ?? String(place?.label ?? '').replace(/^Next stop:\s*/, '').trim();
}
// Board column = 15 characters. 'City, Country' that does not fit shows the city alone (never 'BUENOS AIRES, A').
export function shortCity(city) {
  const up = String(city).toUpperCase().trim();
  if (up.length <= 15) return up;
  return up.split(',')[0].trim().slice(0, 15).trim();
}
export function runDestination(state, run) {
  let place = null;
  if (state?.places?.length) {
    const mode = state.mode === 'off' ? 'world' : state.mode;
    place = selectTheme({...state, mode}, run.index, run.startMs)
      ?? selectTheme({...state, mode:mode === 'usa' ? 'world' : 'usa'}, run.index, run.startMs);
  }
  const city = place ? placeText(place) : 'North Pole';
  return {id:place?.id ?? 'north-pole', city, short:shortCity(city)};
}

export function statusOf(kind, seconds) {
  if (kind === 'arrivals') return seconds >= marks.touchdown ? 'LANDED' : 'ON TIME';
  if (seconds >= marks.liftoff) return 'DEPARTED';
  return seconds >= marks.stop && seconds < marks.roll ? 'BOARDING' : 'ON TIME';
}

// Rows from the latest started run on. kind: 'departures' | 'arrivals'.
export function boardRows(ms, config, state, kind, count) {
  const d = schedule(config);
  if (!d) return [];
  const first = runIndexAt(ms, d), rows = [];
  for (let n = 0; n < count; n++) {
    const run = runAt(first + n, d), seconds = (ms - run.startMs) / 1000;
    const at = run.startMs + 1000 * (kind === 'arrivals' ? marks.touchdown : marks.liftoff);
    rows.push({index:run.index, time:hhmm(at), flight:flightNo(run.index),
      city:runDestination(state, run).short, status:statusOf(kind, seconds)});
  }
  return rows;
}

// {label:'m:ss'|'NOW', seconds} (the board heading already says NEXT PICKUP; laneXM 3:03 am) or null with no schedule.
export function nextPickup(ms, config) {
  const d = schedule(config);
  if (!d) return null;
  const i = runIndexAt(ms, d), s = (ms - runAt(i, d).startMs) / 1000;
  if (s >= marks.touchdown && s < marks.liftoff) return {label:'NOW', seconds:0};
  const target = runAt(s < marks.touchdown ? i : i + 1, d).startMs + 1000 * marks.touchdown;
  const left = Math.max(0, Math.ceil((target - ms) / 1000));
  return {label:Math.floor(left / 60) + ':' + pad2(left % 60), seconds:left};
}

// Plane tag: shown from BOARDING to 6 s after liftoff, then fades over 0.6 s. alpha 0..1.
export function tagState(ms, config, state) {
  const d = schedule(config);
  if (!d) return null;
  const i = runIndexAt(ms, d), run = runAt(i, d), s = (ms - run.startMs) / 1000;
  const end = marks.liftoff + tagHoldSeconds;
  if (s < marks.stop || s >= end + tagFadeSeconds) return null;
  const alpha = s < end ? 1 : 1 - (s - end) / tagFadeSeconds;
  const dest = runDestination(state, run);
  return {index:i, alpha, flight:flightNo(i), city:dest.city, short:dest.short};
}

// The kind shown now: DEPARTURES, then ARRIVALS, each 20 s.
export const kindAt = ms => Math.floor(ms / 1000 / flipSeconds) % 2 ? 'arrivals' : 'departures';
// Pad or cut text to a fixed number of tiles.
export const fit = (text, n) => String(text).toUpperCase().slice(0, n).padEnd(n, ' ');
