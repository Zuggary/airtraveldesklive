import {rules, createRound, step, active, tap, load, reject} from './logic.js';

export const SHOT_SEED = 849;
export const SHOT_DT = 1 / 30;
export const SHOT_DEFAULT_AT = 15;

export function shotParams(search) {
  const q = new URLSearchParams(search);
  if (!q.has('debug')) return null;
  const shot = q.get('shot');
  if (shot !== 'round' && shot !== 'end') return null;
  const raw = q.get('at'), at = raw ? Number(raw) : NaN;
  if (shot === 'end') return {shot, at: rules.roundSeconds};
  return {shot, at: Number.isFinite(at) && at > 0 ? Math.min(at, rules.roundSeconds - 1) : SHOT_DEFAULT_AT};
}

export function fixedFlight(places) {
  const p = places.find(x => x.id === 'paris') ?? places[0];
  return {index: 0, flight: 'SF01', id: p.id, city: (p.where ?? p.id).split(',')[0], startMs: Date.UTC(2026, 11, 25, 12, 0, 0), liftoffMs: 0};
}

export function scriptStep(g) {
  const wrong = active(g, 'reject');
  if (wrong && wrong.wrong && wrong.x >= -.3) return reject(g);
  const raw = g.parcels.find(p => p.state === 'belt' && !p.wrap && !p.wrong && Math.abs(p.x) <= .1);
  if (raw) return tap(g);
  const ready = active(g, 'load');
  if (ready && ready.wrap && !ready.wrong && ready.x >= .4) return load(g);
  return null;
}

export function playShot({target, decoys, at, seed = SHOT_SEED}) {
  const g = createRound({target, decoys, seed, calm: false});
  for (let i = 0; !g.over && g.t < at - 1e-9 && i < 100000; i++) {
    step(g, Math.min(SHOT_DT, at - g.t));
    if (!g.over) scriptStep(g);
  }
  return g;
}
