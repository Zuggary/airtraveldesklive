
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
  klaxonSeconds: 20,
  rushStart: 30,
  rushEvery: 8,
  rushMult: 3,
  wheelsUpSeconds: 75,
  wheelsUpBonusPerPresent: 2,
  hintSeconds: 20,
  hintDoneCount: 3,
  tutRejectX: -1.45,
  tutGoSeconds: 1.8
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
  const seed = opts.seed >>> 0 || 1;
  const rnd = random(seed), rushRnd = random((seed ^ 0x9e3779b9) >>> 0 || 1);
  const nextTarget = opts.nextTarget ?? opts.nextFlight?.id ?? null;
  const nextDecoys = nextTarget
    ? (opts.nextDecoys ?? opts.decoys ?? []).filter(id => id !== nextTarget)
    : [];
  const g = {
    t: 0, animT: 0, calm: !!opts.calm, target: opts.target, initialTarget: opts.target,
    decoys: (opts.decoys ?? []).filter(id => id !== opts.target),
    flight1: opts.flight ?? null, flight2: opts.nextFlight ?? null,
    nextTarget, nextDecoys, wheelsUpDone: false, flight1Loaded: 0,
    rnd, rushRnd, parcels: [], nextId: 0, distance: 0, nextSpawnAt: 0,
    score: 0, clean: 0, bestCombo: 1, loaded: 0, loadedWrong: 0, rejected: 0, rejectedRight: 0,
    missed: 0, wraps: 0, perfects: 0, actions: 0, goodActions: 0, fullHoldPaid: false,
    rushSeen: false, hintCounts: {wrap: 0, load: 0, reject: 0},
    paused: false, tutorial: null, over: false, events: []
  };
  if (opts.tutorial) startTutorial(g);
  else spawnInitialQueue(g);
  return g;
}

function spawnInitialQueue(g) {
  g.distance = 0;
  let x = -beltSpeed(0, g.calm) * rules.firstAtHood;
  for (; x >= rules.spawnX; x -= rules.gap) spawn(g, x);
  g.nextSpawnAt = rules.spawnX + rules.gap - (x + rules.gap);
}

function startTutorial(g) {
  g.tutorial = {step: 'wrap', waiting: false, goTimer: 0};
  g.parcels.push({id: g.nextId++, x: -2.2, flag: g.target, wrong: false, rush: false, tutorial: true, state: 'belt', wrap: null, since: g.animT, tint: .2});
}

function finishTutorial(g, skipped = false) {
  g.parcels = g.parcels.filter(p => !(p.tutorial && p.state === 'belt'));
  g.tutorial = null;
  spawnInitialQueue(g);
  return emit(g, skipped ? 'tut_skip' : 'tut_done', 0);
}

export function skipTutorial(g) {
  if (!g.tutorial || g.over) return [];
  return [finishTutorial(g, true)];
}

export function pause(g) {
  if (!g.over) g.paused = true;
}

export function resume(g) {
  g.paused = false;
}

function spawn(g, x) {
  const wrong = g.decoys.length > 0 && g.nextId > 0 && g.rnd() < 1 / rules.wrongEvery;
  const flag = wrong ? g.decoys[Math.floor(g.rnd() * g.decoys.length)] : g.target;
  const rush = !wrong && g.t >= rules.rushStart && g.rushRnd() < 1 / rules.rushEvery;
  const p = {id: g.nextId++, x, flag, wrong, rush, state: 'belt', wrap: null, since: g.animT, tint: g.rnd()};
  g.parcels.push(p);
  if (rush && !g.rushSeen) { g.rushSeen = true; emit(g, 'rush_intro', 0, {id: p.id}); }
}

function emit(g, kind, points = 0, extra = {}) {
  g.score = Math.max(0, g.score + points);
  const e = {t: +g.t.toFixed(3), kind, points, score: g.score, ...extra};
  g.events.push(e);
  return e;
}
const onBelt = g => g.parcels.filter(p => p.state === 'belt');
const fallbackDecoy = target => (target === 'paris' ? 'tokyo' : 'paris');
function miss(g, reason) {
  if (!g.calm) g.clean = 0;
  return reason;
}

function stepTutorial(g, dt) {
  const before = g.events.length;
  g.animT += dt;
  const tut = g.tutorial;
  if (tut.step === 'wrap' || tut.step === 'reject') {
    const p = g.parcels.find(q => q.tutorial && q.state === 'belt');
    const stopX = tut.step === 'reject' ? rules.tutRejectX : 0;
    if (p && p.x < stopX) {
      p.x = Math.min(stopX, p.x + beltSpeed(0, g.calm) * dt);
      tut.waiting = p.x >= stopX;
    } else if (p) {
      tut.waiting = true;
    }
  } else if (tut.step === 'load') {
    tut.waiting = true;
  } else if (tut.step === 'go') {
    tut.goTimer -= dt;
    if (tut.goTimer <= 0) finishTutorial(g, false);
  }
  return g.events.slice(before);
}

export function step(g, dt) {
  if (g.over || g.paused) return [];
  if (g.tutorial) return stepTutorial(g, dt);
  const before = g.events.length;
  const limit = g.calm ? Infinity : rules.roundSeconds;
  dt = Math.min(dt, limit - g.t);
  const v = beltSpeed(g.t, g.calm);
  g.t += dt;
  g.animT += dt;
  g.distance += v * dt;
  for (const p of onBelt(g)) p.x += v * dt;
  if (!g.wheelsUpDone && g.nextTarget && g.t >= rules.wheelsUpSeconds - 1e-9) {
    g.wheelsUpDone = true;
    g.flight1Loaded = g.loaded;
    g.fullHoldPaid = false;
    const bonus = g.loaded * rules.wheelsUpBonusPerPresent;
    g.target = g.nextTarget;
    g.decoys = g.nextDecoys;
    for (const p of onBelt(g)) {
      if (!p.wrong) p.flag = g.target;
      else if (p.flag === g.target) p.flag = g.decoys[0] ?? fallbackDecoy(g.target);
    }
    emit(g, 'wheelsup', bonus, {loaded: g.flight1Loaded, bonus, fromFlight: g.flight1, toFlight: g.flight2});
  }
  while (g.distance >= g.nextSpawnAt) {
    spawn(g, rules.spawnX + (g.distance - g.nextSpawnAt));
    g.nextSpawnAt += rules.gap;
  }
  for (const p of onBelt(g)) {
    if (p.x <= rules.endX) continue;
    p.state = 'fell'; p.since = g.animT;
    if (p.wrong) emit(g, 'fell', 0, {id: p.id, wrong: true});
    else if (p.rush) { g.missed++; emit(g, 'fell', 0, {id: p.id, wrong: false, rush: true}); }
    else { g.missed++; miss(g); emit(g, 'fell', 0, {id: p.id, wrong: false}); }
  }
  if (!g.calm && g.t >= rules.roundSeconds - 1e-9) finish(g);
  if (g.parcels.length > 60) g.parcels = g.parcels.filter(p => p.state === 'belt' || g.animT - p.since < 2);
  const out = g.events.slice(before);
  if (g.calm && g.events.length > 400) g.events = g.events.slice(-200);
  return out;
}

export function finish(g) {
  if (g.over) return;
  g.over = true;
  g.paused = false;
  const left = onBelt(g).filter(p => !p.wrong).length;
  g.missedFlight = left;
  emit(g, 'door', 0, {missedFlight: left});
}

export function tap(g, ageMs = 0) {
  if (g.over || g.paused) return null;
  if (g.tutorial) {
    if (g.tutorial.step !== 'wrap' || !g.tutorial.waiting) return null;
    const p = g.parcels.find(q => q.tutorial && q.state === 'belt');
    if (!p) return null;
    p.wrap = 'perfect'; p.wrappedAt = g.animT;
    g.tutorial.step = 'load'; g.tutorial.waiting = true;
    return emit(g, 'tut_wrap', 0, {id: p.id});
  }
  const back = (g.speed ?? beltSpeed(g.t, g.calm)) * Math.min(600, Math.max(0, ageMs || 0)) / 1000;
  const raw = onBelt(g).filter(p => !p.wrap && wrapQuality(p.x - back));
  if (!raw.length) return null;
  const p = raw.reduce((a, b) => Math.abs(b.x - back) < Math.abs(a.x - back) ? b : a);
  p.wrap = wrapQuality(p.x - back); p.wrappedAt = g.animT;
  g.wraps++;
  g.hintCounts.wrap++;
  if (p.wrap === 'perfect') g.perfects++;
  return emit(g, 'wrap', rules.wrapPoints[p.wrap], {id: p.id, quality: p.wrap});
}

export function active(g, action = 'load') {
  const rawReach = rules.hoodHalf + (action === 'reject' ? rules.gap / 2 : 0);
  const ready = onBelt(g).filter(p => p.x >= -rules.hoodHalf && (p.wrap || p.x <= rawReach));
  return ready.length ? ready.reduce((a, b) => Math.abs(b.x) < Math.abs(a.x) ? b : a) : null;
}

export function load(g) {
  if (g.over || g.paused) return null;
  if (g.tutorial) {
    if (g.tutorial.step !== 'load' || !g.tutorial.waiting) return null;
    const p = g.parcels.find(q => q.tutorial && q.state === 'belt');
    if (!p) return null;
    p.state = 'loaded'; p.since = g.animT;
    const wrongFlag = g.decoys[0] ?? fallbackDecoy(g.target);
    g.parcels.push({id: g.nextId++, x: -2.2, flag: wrongFlag, wrong: true, rush: false, tutorial: true, state: 'belt', wrap: null, since: g.animT, tint: .7});
    g.tutorial.step = 'reject'; g.tutorial.waiting = false;
    return emit(g, 'tut_load', 0, {id: p.id});
  }
  const p = active(g);
  if (!p) return null;
  if (!p.wrap) return emit(g, 'needwrap', 0, {id: p.id});
  p.state = 'loaded'; p.since = g.animT;
  g.actions++;
  if (p.wrong) {
    g.loadedWrong++;
    if (g.calm) return emit(g, 'wrongload', 0, {id: p.id});
    miss(g);
    return emit(g, 'wrongload', rules.wrongLoad, {id: p.id});
  }
  g.goodActions++;
  g.loaded++;
  g.hintCounts.load++;
  const mult = g.calm ? 1 : comboMultiplier(g.clean);
  const pts = rules.load * (p.wrap === 'perfect' ? rules.perfectMult : 1) * (p.rush ? rules.rushMult : 1) * mult;
  g.clean++;
  g.bestCombo = Math.max(g.bestCombo, comboMultiplier(g.clean));
  const e = emit(g, 'load', pts, {id: p.id, combo: mult, quality: p.wrap, rush: !!p.rush});
  if (flightLoaded(g) >= rules.holdCap && !g.fullHoldPaid) {
    g.fullHoldPaid = true;
    emit(g, 'fullhold', rules.fullHold);
  }
  return e;
}

export function reject(g) {
  if (g.over || g.paused) return null;
  if (g.tutorial) {
    if (g.tutorial.step !== 'reject' || !g.tutorial.waiting) return null;
    const p = g.parcels.find(q => q.tutorial && q.state === 'belt');
    if (!p) return null;
    p.state = 'rejected'; p.since = g.animT;
    g.tutorial.step = 'go'; g.tutorial.waiting = false; g.tutorial.goTimer = rules.tutGoSeconds;
    const e = emit(g, 'tut_reject', 0, {id: p.id});
    emit(g, 'tut_go', 0);
    return e;
  }
  const p = active(g, 'reject');
  if (!p) return null;
  p.state = 'rejected'; p.since = g.animT;
  g.actions++;
  g.rejected++;
  if (p.wrong) {
    g.rejectedRight++; g.goodActions++;
    g.hintCounts.reject++;
    return emit(g, 'reject', rules.reject, {id: p.id, right: true});
  }
  miss(g);
  return emit(g, 'reject', 0, {id: p.id, right: false});
}

export function reachParcel(g) {
  if (!g || g.over || g.paused) return null;
  if (g.tutorial) return g.parcels.find(q => q.tutorial && q.state === 'belt') ?? null;
  return active(g, 'reject');
}

export function actionHint(g) {
  if (g.over || g.paused || g.tutorial || g.t > rules.hintSeconds) return null;
  const p = active(g, 'reject');
  if (!p) return null;
  const action = p.wrong ? 'reject' : p.wrap ? 'load' : 'wrap';
  if (action === 'wrap' && Math.abs(p.x) > rules.hoodHalf) return null;
  if (g.hintCounts[action] >= rules.hintDoneCount) return null;
  const label = action === 'wrap' ? 'TAP' : action === 'load' ? 'UP' : 'DOWN';
  return {action, label, id: p.id, x: p.x};
}

export function act(g, action, ageMs = 0) {
  const before = g.events.length;
  if (action === 'wrap') tap(g, ageMs); else if (action === 'load') load(g); else reject(g);
  return g.events.slice(before);
}

export function flightLoaded(g) {
  if (!g) return 0;
  return Math.max(0, (g.loaded ?? 0) - (g.wheelsUpDone ? (g.flight1Loaded ?? 0) : 0));
}

export function timeLeft(g) {
  return g.calm ? Infinity : Math.max(0, rules.roundSeconds - g.t);
}
export const klaxon = g => !g.calm && !g.over && !g.paused && !g.tutorial && timeLeft(g) <= rules.klaxonSeconds;

export function summary(g) {
  const flights = g.wheelsUpDone
    ? [
        {...(g.flight1 ?? {id: g.initialTarget}), loaded: g.flight1Loaded},
        {...(g.flight2 ?? {id: g.target}), loaded: g.loaded - g.flight1Loaded}
      ]
    : g.flight1 ? [{...g.flight1, loaded: g.loaded}] : [];
  return {
    score: g.score, loaded: g.loaded, bestCombo: g.bestCombo,
    accuracy: g.actions ? Math.round(100 * g.goodActions / g.actions) : 0,
    missedFlight: g.missedFlight ?? 0, missed: g.missed, rejectedRight: g.rejectedRight,
    loadedWrong: g.loadedWrong, perfects: g.perfects, seconds: Math.round(g.t),
    flights
  };
}
