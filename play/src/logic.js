
export const rules = {
  roundSeconds: 150,
  stepSeconds: 30,
  speeds: [1.6, 2.0, 2.4, 2.8, 3.2],
  calmSpeed: 1.1,
  gap: 2.6,
  spawnX: -7.5, endX: 6.0,
  firstAtHood: 1.5,
  hoodHalf: .95,
  perfect: .22, good: .5,
  wrongEvery: 6,
  load: 10, perfectMult: 2, wrongLoad: -15, reject: 5, fullHold: 100,
  wrapPoints: {perfect: 5, good: 3, sloppy: 1},
  comboStep: 5, comboMax: 5,
  holdCap: 40,
  klaxonSeconds: 20
};

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function beltSpeed(t, calm = false) {
  if (calm) return rules.calmSpeed;
  const step = Math.min(rules.speeds.length - 1, Math.max(0, Math.floor(t / rules.stepSeconds)));
  return rules.speeds[step];
}
export const comboMultiplier = clean => Math.min(rules.comboMax, 1 + Math.floor(clean / rules.comboStep));
export function wrapQuality(x) {
  const d = Math.abs(x);
  if (d > rules.hoodHalf) return null;
  return d <= rules.perfect ? 'perfect' : d <= rules.good ? 'good' : 'sloppy';
}

export function createRound(opts) {
  const rnd = random(opts.seed >>> 0 || 1);
  const g = {
    t: 0, calm: !!opts.calm, target: opts.target, decoys: (opts.decoys ?? []).filter(id => id !== opts.target),
    rnd, parcels: [], nextId: 0, distance: 0, nextSpawnAt: 0,
    score: 0, clean: 0, bestCombo: 1, loaded: 0, loadedWrong: 0, rejected: 0, rejectedRight: 0,
    missed: 0, wraps: 0, perfects: 0, actions: 0, goodActions: 0, fullHoldPaid: false,
    over: false, events: []
  };
  let x = -beltSpeed(0, g.calm) * rules.firstAtHood;
  for (; x >= rules.spawnX; x -= rules.gap) spawn(g, x);
  g.nextSpawnAt = rules.spawnX + rules.gap - (x + rules.gap);
  return g;
}

function spawn(g, x) {
  const wrong = g.decoys.length > 0 && g.nextId > 0 && g.rnd() < 1 / rules.wrongEvery;
  const flag = wrong ? g.decoys[Math.floor(g.rnd() * g.decoys.length)] : g.target;
  g.parcels.push({id: g.nextId++, x, flag, wrong, state: 'belt', wrap: null, since: g.t, tint: g.rnd()});
}

function emit(g, kind, points = 0, extra = {}) {
  g.score = Math.max(0, g.score + points);
  const e = {t: +g.t.toFixed(3), kind, points, score: g.score, ...extra};
  g.events.push(e);
  return e;
}
const onBelt = g => g.parcels.filter(p => p.state === 'belt');
function miss(g, reason) {
  if (!g.calm) g.clean = 0;
  return reason;
}

export function step(g, dt) {
  if (g.over) return [];
  const before = g.events.length;
  const limit = g.calm ? Infinity : rules.roundSeconds;
  dt = Math.min(dt, limit - g.t);
  const v = beltSpeed(g.t, g.calm);
  g.t += dt;
  g.distance += v * dt;
  for (const p of onBelt(g)) p.x += v * dt;
  while (g.distance >= g.nextSpawnAt) {
    spawn(g, rules.spawnX + (g.distance - g.nextSpawnAt));
    g.nextSpawnAt += rules.gap;
  }
  for (const p of onBelt(g)) {
    if (p.x <= rules.endX) continue;
    p.state = 'fell'; p.since = g.t;
    if (p.wrong) emit(g, 'fell', 0, {id: p.id, wrong: true});
    else { g.missed++; miss(g); emit(g, 'fell', 0, {id: p.id, wrong: false}); }
  }
  if (!g.calm && g.t >= rules.roundSeconds - 1e-9) finish(g);
  if (g.parcels.length > 60) g.parcels = g.parcels.filter(p => p.state === 'belt' || g.t - p.since < 2);
  const out = g.events.slice(before);
  if (g.calm && g.events.length > 400) g.events = g.events.slice(-200);
  return out;
}

export function finish(g) {
  if (g.over) return;
  g.over = true;
  const left = onBelt(g).filter(p => !p.wrong).length;
  g.missedFlight = left;
  emit(g, 'door', 0, {missedFlight: left});
}

export function tap(g, ageMs = 0) {
  if (g.over) return null;
  const back = (g.speed ?? beltSpeed(g.t, g.calm)) * Math.min(600, Math.max(0, ageMs || 0)) / 1000;
  const raw = onBelt(g).filter(p => !p.wrap && wrapQuality(p.x - back));
  if (!raw.length) return null;
  const p = raw.reduce((a, b) => Math.abs(b.x - back) < Math.abs(a.x - back) ? b : a);
  p.wrap = wrapQuality(p.x - back); p.wrappedAt = g.t;
  g.wraps++;
  if (p.wrap === 'perfect') g.perfects++;
  return emit(g, 'wrap', rules.wrapPoints[p.wrap], {id: p.id, quality: p.wrap});
}

export function active(g, action = 'load') {
  const rawReach = rules.hoodHalf + (action === 'reject' ? rules.gap / 2 : 0);
  const ready = onBelt(g).filter(p => p.x >= -rules.hoodHalf && (p.wrap || p.x <= rawReach));
  return ready.length ? ready.reduce((a, b) => Math.abs(b.x) < Math.abs(a.x) ? b : a) : null;
}

export function load(g) {
  if (g.over) return null;
  const p = active(g);
  if (!p) return null;
  if (!p.wrap) return emit(g, 'needwrap', 0, {id: p.id});
  p.state = 'loaded'; p.since = g.t;
  g.actions++;
  if (p.wrong) {
    g.loadedWrong++;
    if (g.calm) return emit(g, 'wrongload', 0, {id: p.id});
    miss(g);
    return emit(g, 'wrongload', rules.wrongLoad, {id: p.id});
  }
  g.goodActions++;
  g.loaded++;
  const mult = g.calm ? 1 : comboMultiplier(g.clean);
  const pts = rules.load * (p.wrap === 'perfect' ? rules.perfectMult : 1) * mult;
  g.clean++;
  g.bestCombo = Math.max(g.bestCombo, comboMultiplier(g.clean));
  const e = emit(g, 'load', pts, {id: p.id, combo: mult, quality: p.wrap});
  if (g.loaded >= rules.holdCap && !g.fullHoldPaid) {
    g.fullHoldPaid = true;
    emit(g, 'fullhold', rules.fullHold);
  }
  return e;
}

export function reject(g) {
  if (g.over) return null;
  const p = active(g, 'reject');
  if (!p) return null;
  p.state = 'rejected'; p.since = g.t;
  g.actions++;
  g.rejected++;
  if (p.wrong) {
    g.rejectedRight++; g.goodActions++;
    return emit(g, 'reject', rules.reject, {id: p.id, right: true});
  }
  miss(g);
  return emit(g, 'reject', 0, {id: p.id, right: false});
}

export function act(g, action, ageMs = 0) {
  const before = g.events.length;
  if (action === 'wrap') tap(g, ageMs); else if (action === 'load') load(g); else reject(g);
  return g.events.slice(before);
}

export function timeLeft(g) {
  return g.calm ? Infinity : Math.max(0, rules.roundSeconds - g.t);
}
export const klaxon = g => !g.calm && !g.over && timeLeft(g) <= rules.klaxonSeconds;

export function summary(g) {
  return {
    score: g.score, loaded: g.loaded, bestCombo: g.bestCombo,
    accuracy: g.actions ? Math.round(100 * g.goodActions / g.actions) : 0,
    missedFlight: g.missedFlight ?? 0, missed: g.missed, rejectedRight: g.rejectedRight,
    loadedWrong: g.loadedWrong, perfects: g.perfects, seconds: Math.round(g.t)
  };
}
