import {placeShortName} from './tagatlas.js';
import {rules} from './logic.js';
const plural = n => `${n} present${n === 1 ? '' : 's'}`;
const packagesPlural = n => `${n} Christmas Eve package${n === 1 ? '' : 's'}`;
const flightsPlural = n => `${n} flight${n === 1 ? '' : 's'}`;
const where = (f, place) => place ? (place.where ?? f.city) : f.city;

export const SANTA_DELIVERY_LINE = 'Santa makes the real delivery on Christmas Eve.';

function flightDestName(f, place = null) {
  if (place) return placeShortName(place);
  if (!f) return '';
  const src = typeof f === 'object' && 'short' in f ? {...f, short: undefined} : f;
  const name = placeShortName(src);
  return name ? name.split(',')[0].trim() : '';
}

export function goalLine(f, {quota = rules.quota(1), seconds = rules.roundSec} = {}) {
  const q = Math.max(1, quota | 0);
  const sec = Math.max(1, Math.round(seconds));
  if (!f?.flight) return `Load ${packagesPlural(q)} onto each flight in ${sec} s.`;
  const dest = flightDestName(f) || f.city;
  return `Load ${packagesPlural(q)} for ${dest} onto ${f.flight} in ${sec} s.`;
}

export function runEndLine(round, totalPresents, flightsCount = round) {
  const r = Math.max(1, round | 0);
  const p = Math.max(0, totalPresents | 0);
  const fl = Math.max(0, flightsCount | 0);
  return `Run over at round ${r}: ${plural(p)} loaded onto ${flightsPlural(fl)}`;
}

export function runEndReason({round = 1, quota = rules.quota(round), loaded = 0, manual = false, calm = false} = {}) {
  if (calm) return '';
  const r = Math.max(1, round | 0);
  const q = Math.max(1, quota | 0);
  const n = Math.max(0, loaded | 0);
  if (n >= q) return manual ? 'Run ended early.' : '';
  return `Round ${r} needed ${q}: you loaded ${n}.`;
}

export function runFlightLine(totalPresents, flightsCount) {
  const p = Math.max(0, totalPresents | 0);
  const fl = Math.max(0, flightsCount | 0);
  const verb = p === 1 ? 'flies' : 'fly';
  return `Your ${packagesPlural(p)} ${verb} on ${flightsPlural(fl)} to Santa's depots; ${SANTA_DELIVERY_LINE}`;
}

export function nextRealFlightLine(f, place, clock) {
  if (!f?.flight) return '';
  const dest = flightDestName(f, place) || where(f, place);
  const at = f.liftoffMs && clock ? ` at ${clock} your time` : '';
  return `Next: ${f.flight} to ${dest}${at}`;
}

export function nextPlaneInfo(f, place, quota) {
  const short = flightDestName(f, place) || (f?.city ?? '');
  const chip = f?.flight ? `${f.flight} ${short}`.trim() : short;
  const q = Math.max(1, quota | 0);
  return {chip, needs: `needs ${packagesPlural(q)}`};
}

export function bestRunLine({calm, frozen, bestRun, isNew}) {
  if (calm) return 'calm mode: no score kept';
  if (frozen) return '';
  if (isNew) return `new best run! round ${bestRun.round}, ${plural(bestRun.presents)}`;
  return bestRun?.round > 0 ? `best run: round ${bestRun.round}, ${plural(bestRun.presents)}` : '';
}

export function endLine(s, f, place, clock, moved = false) {
  if (moved) {
    const to = f ? `, ${f.flight} to ${where(f, place)}` : '';
    return `Your ${plural(s.loaded)} ${s.loaded === 1 ? 'is' : 'are'} booked on the next flight${to}.`;
  }
  const at = f.liftoffMs && clock ? ` at ${clock} your time` : '';
  return `Your ${plural(s.loaded)} ${s.loaded === 1 ? 'flies' : 'fly'} on ${f.flight} to ${where(f, place)}${at}.`;
}

export function shareLine(s, f, shareUrl) {
  const on = f ? ` onto ${f.flight} to ${f.city}` : '';
  if (s.round && s.flightsLoaded != null) {
    return `${runEndLine(s.round, s.loaded, s.flightsLoaded)} at the North Pole Loading Dock. ${shareUrl}`;
  }
  return `I loaded ${plural(s.loaded)}${on} at the North Pole Loading Dock (score ${s.score}). ${shareUrl}`;
}

export function dropLine(res, typed, live) {
  if (!res?.drop) return '';
  const who = res.name ?? 'An elf friend';
  const why = typed && !res.name ? ' Only common first names show.' : '';
  return (live ? `Your drop is headed to the stream as ${who}.` : `Drop saved as ${who}. Stream drops start soon.`) + why;
}

export const missedLine = n => n > 0 ? `${plural(n)} ${n === 1 ? 'was' : 'were'} still on the belt when the door closed.` : '';

export function bestLine({calm, frozen, best, isNew}) {
  if (calm) return 'calm mode: no score kept';
  if (frozen) return '';
  if (isNew) return 'new best!';
  return best > 0 ? `best ${best}` : '';
}

export const fmtLeft = s => {
  const c = Math.max(0, Math.ceil(s));
  return `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`;
};
export function clockLabel(g, leftSeconds) {
  if (g?.tutorial) return '';
  if (g?.calm) return 'calm';
  return String(Math.max(0, Math.ceil(leftSeconds)));
}
export function holdLabel(g, quota) {
  const q = quota ?? g?.quota ?? 6;
  const count = Math.max(0, g?.loaded ?? 0);
  if (!g?.tutorial && count >= q) return `\u2713 Quota met: ${count}`;
  return `${count} / ${q}`;
}

export function teachCue(step) {
  if (step === 'wrap') return {word: 'TAP', key: 'Space', anim: 'tap', srText: 'Tap or press Space to wrap'};
  if (step === 'load') return {word: 'UP', key: 'Up', anim: 'up', srText: 'Swipe up or press Up to load'};
  if (step === 'reject') return {word: 'DOWN', sub: 'no wrap', key: 'Down', anim: 'down', srText: 'Swipe down or press Down to bin'};
  return null;
}

export function tutorialFloat(action, f) {
  if (action === 'wrap') return 'Wrapped!';
  if (action === 'load') return `Loaded on ${f?.flight ?? 'flight'}!`;
  if (action === 'reject') return 'Binned!';
  return '';
}

export const showMatchLabel = round => (round ?? 1) <= 1;
