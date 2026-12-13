import {applyUpgrades, offerUpgrades} from './upgrades.js';
import {flagIdFor} from './flagid.js';
import {fallbackDecoy} from './lookalike.js';

export const rules = {
  roundSec: 30,
  roundSeconds: 30,
  quota: k => 6 + 3 * (Math.max(1, k) - 1),
  roundSpeeds: [1.6, 1.8, 2.0, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2],
  speeds: [1.6, 1.8, 2.0, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2],
  calmSpeed: 1.1,
  gap: 2.6,
  baseWaveSize: 6,
  spawnX: -7.5, endX: 6.0,
  firstAtHood: 1.5,
  hoodHalf: .95,
  perfect: .22, good: .5,
  wrongEvery: 6,
  wrongEveryForRound: r => (r >= 5 ? 4 : r >= 3 ? 5 : 6),
  load: 10, perfectMult: 2, wrongLoad: -15, reject: 5, fullHold: 100,
  wrapPoints: {perfect: 5, good: 3, sloppy: 1},
  comboStep: 5, comboMax: 5,
  holdCap: 40,
  klaxonSeconds: 5,
  rushStart: 0,
  rushEvery: 8,
  rushValue: 3,
  rushMult: 3,
  goldenValue: 5,
  hintSeconds: 20,
  hintDoneCount: 3,
  tutRejectX: -1.45,
  countdownSec: 3
};

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function wrongEvery(round = 1) {
  return rules.wrongEveryForRound(round);
}

export function beltSpeed(t, calm = false, round = 1, speedMult = 1) {
  if (calm) return rules.calmSpeed * speedMult;
  const idx = Math.min(rules.roundSpeeds.length - 1, Math.max(0, (round | 0) - 1));
  return rules.roundSpeeds[idx] * speedMult;
}

export function effectiveGap(eff) {
  const sm = eff?.speedMult ?? 1;
  const extra = eff?.beltWaveExtra ?? 0;
  return rules.gap * sm * (rules.baseWaveSize / (rules.baseWaveSize + extra));
}

export const comboMultiplier = clean => Math.min(rules.comboMax, 1 + Math.floor(clean / rules.comboStep));
export function wrapQuality(x) {
  const d = Math.abs(x);
  if (d > rules.hoodHalf) return null;
  return d <= rules.perfect ? 'perfect' : d <= rules.good ? 'good' : 'sloppy';
}

export function createRound(opts) {
  const seed = opts.seed >>> 0 || 1;
  const round = Math.max(1, opts.round ?? 1);
  const upgrades = [...(opts.upgrades ?? [])];
  const eff = applyUpgrades(rules, upgrades);
  const quota = opts.quota ?? rules.quota(round);
  const rnd = random(seed), rushRnd = random((seed ^ 0x9e3779b9) >>> 0 || 1);
  const g = {
    t: 0, animT: 0, calm: !!opts.calm, target: opts.target, initialTarget: opts.target,
    targetFlag: opts.targetFlag ?? flagIdFor(opts.target),
    decoys: (opts.decoys ?? []).filter(id => id !== opts.target),
    flight: opts.flight ?? null, flight1: opts.flight ?? null,
    round, quota, roundSec: eff.roundSec, eff, upgrades,
    rnd, rushRnd, parcels: [], nextId: 0, spawnedCount: 0, distance: 0, nextSpawnAt: 0,
    score: 0, clean: 0, bestCombo: 1, loaded: 0, loadCount: 0, loadedWrong: 0, rejected: 0, rejectedRight: 0,
    missed: 0, wraps: 0, perfects: 0, actions: 0, goodActions: 0,
    quotaMetNotified: false, fullHoldPaid: false,
    comboSavesLeft: eff.comboSaves, elfTimer: 0, goldenSpawned: 0, goldenPending: 0,
    rushSeen: false, goldenSeen: !!opts.goldenSeen, hintCounts: {wrap: 0, load: 0, reject: 0},
    paused: false, tutorial: null, over: false, won: false, manualEnd: false, events: []
  };
  if (opts.tutorial) startTutorial(g);
  else spawnInitialQueue(g);
  return g;
}

function spawnInitialQueue(g) {
  g.distance = 0;
  const gap = effectiveGap(g.eff);
  let x = -beltSpeed(0, g.calm, g.round, g.eff.speedMult) * rules.firstAtHood;
  for (; x >= rules.spawnX; x -= gap) spawn(g, x);
  g.nextSpawnAt = rules.spawnX + gap - (x + gap);
}

function startTutorial(g) {
  g.tutorial = {step: 'wrap', waiting: false};
  g.parcels.push({id: g.nextId++, x: -2.2, flag: g.target, wrong: false, rush: false, golden: false, tutorial: true, state: 'belt', wrap: null, since: g.animT, tint: .2});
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
  const n = ++g.spawnedCount;
  const introAllowed = !g.tutorial && (g.round > 1 || n >= 3);
  if (g.goldenPending > 0 && introAllowed) {
    g.goldenPending--;
    const p = {id: g.nextId++, x, flag: g.target, wrong: false, rush: false, golden: true, state: 'belt', wrap: null, since: g.animT, tint: g.rnd()};
    g.parcels.push(p);
    emit(g, 'golden_spawn', 0, {id: p.id});
    if (!g.goldenSeen) { g.goldenSeen = true; emit(g, 'golden_intro', 0, {id: p.id}); }
    return;
  }
  const wrong = g.decoys.length > 0 && n > 1 && g.rnd() < 1 / wrongEvery(g.round);
  const flag = wrong ? g.decoys[Math.floor(g.rnd() * g.decoys.length)] : g.target;
  const rushEvery = g.eff?.rushEvery ?? rules.rushEvery;
  const rush = !wrong && introAllowed && g.t >= rules.rushStart && g.rushRnd() < 1 / rushEvery;
  const p = {id: g.nextId++, x, flag, wrong, rush, golden: false, state: 'belt', wrap: null, since: g.animT, tint: g.rnd()};
  g.parcels.push(p);
  if (rush && !g.rushSeen && introAllowed) { g.rushSeen = true; emit(g, 'rush_intro', 0, {id: p.id}); }
}

function emit(g, kind, points = 0, extra = {}) {
  g.score = Math.max(0, g.score + points);
  const e = {t: +g.t.toFixed(3), kind, points, score: g.score, ...extra};
  g.events.push(e);
  return e;
}
const onBelt = g => g.parcels.filter(p => p.state === 'belt');
function miss(g) {
  if (g.calm) return;
  if (g.comboSavesLeft > 0) {
    g.comboSavesLeft--;
    emit(g, 'combo_saved', 0, {savesLeft: g.comboSavesLeft});
    return;
  }
  g.clean = 0;
}

function stepTutorial(g, dt) {
  const before = g.events.length;
  g.animT += dt;
  const tut = g.tutorial;
  if (tut.step === 'wrap' || tut.step === 'reject') {
    const p = g.parcels.find(q => q.tutorial && q.state === 'belt');
    const stopX = tut.step === 'reject' ? rules.tutRejectX : 0;
    if (p && p.x < stopX) {
      p.x = Math.min(stopX, p.x + beltSpeed(0, g.calm, g.round, g.eff.speedMult) * dt);
      tut.waiting = p.x >= stopX;
    } else if (p) {
      tut.waiting = true;
    }
  } else if (tut.step === 'load') {
    tut.waiting = true;
  }
  return g.events.slice(before);
}

export function step(g, dt) {
  if (g.over || g.paused) return [];
  if (g.tutorial) return stepTutorial(g, dt);
  const before = g.events.length;
  const limit = g.calm ? Infinity : g.roundSec;
  dt = Math.min(dt, limit - g.t);
  const v = beltSpeed(g.t, g.calm, g.round, g.eff.speedMult);
  g.t += dt;
  g.animT += dt;
  g.distance += v * dt;
  for (const p of onBelt(g)) p.x += v * dt;

  const totalGolden = g.eff?.goldenPerRound ?? 0;
  while (g.goldenSpawned < totalGolden) {
    const triggerT = g.roundSec * (g.goldenSpawned + 1) / (totalGolden + 1) * 0.68;
    if (g.t >= triggerT) { g.goldenSpawned++; g.goldenPending++; }
    else break;
  }

  const gap = effectiveGap(g.eff);
  while (g.distance >= g.nextSpawnAt) {
    spawn(g, rules.spawnX + (g.distance - g.nextSpawnAt));
    g.nextSpawnAt += gap;
  }

  if (g.eff.elfCount > 0) {
    const interval = g.eff.elfInterval / g.eff.elfCount;
    g.elfTimer += dt;
    while (g.elfTimer >= interval) {
      const wrongs = onBelt(g).filter(p => p.wrong && p.x >= rules.spawnX + 1.0);
      if (!wrongs.length) { g.elfTimer = interval; break; }
      const target = wrongs.reduce((a, b) => b.x > a.x ? b : a);
      target.state = 'rejected'; target.since = g.animT;
      g.actions++; g.rejected++; g.rejectedRight++; g.goodActions++;
      emit(g, 'elf_reject', rules.reject, {id: target.id, right: true});
      g.elfTimer -= interval;
    }
  }

  for (const p of onBelt(g)) {
    if (p.x <= rules.endX) continue;
    p.state = 'fell'; p.since = g.animT;
    if (p.wrong) emit(g, 'fell', 0, {id: p.id, wrong: true});
    else if (p.rush || p.golden) { g.missed++; emit(g, 'fell', 0, {id: p.id, wrong: false, rush: !!p.rush, golden: !!p.golden}); }
    else { g.missed++; miss(g); emit(g, 'fell', 0, {id: p.id, wrong: false}); }
  }
  if (!g.calm && g.t >= g.roundSec - 1e-9) finish(g);
  if (g.parcels.length > 60) g.parcels = g.parcels.filter(p => p.state === 'belt' || g.animT - p.since < 2);
  const out = g.events.slice(before);
  if (g.calm && g.events.length > 400) g.events = g.events.slice(-200);
  return out;
}

export function finish(g, manual = false) {
  if (g.over) return;
  g.over = true;
  g.paused = false;
  g.manualEnd = !!manual;
  g.won = manual ? false : (g.calm ? true : g.loaded >= g.quota);
  const left = onBelt(g).filter(p => !p.wrong).length;
  g.missedFlight = left;
  emit(g, 'door', 0, {missedFlight: left, won: g.won, loaded: g.loaded, quota: g.quota, round: g.round});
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
  const back = (g.speed ?? beltSpeed(g.t, g.calm, g.round, g.eff.speedMult)) * Math.min(600, Math.max(0, ageMs || 0)) / 1000;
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
    const wrongFlag = g.decoys[0] ?? fallbackDecoy(g.target, g.targetFlag);
    g.parcels.push({id: g.nextId++, x: -2.2, flag: wrongFlag, wrong: true, rush: false, golden: false, tutorial: true, state: 'belt', wrap: null, since: g.animT, tint: .7});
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
  g.loadCount++;
  const baseCount = p.golden ? rules.goldenValue : p.rush ? rules.rushValue : 1;
  const doubled = g.eff.doubleWrapStacks > 0 && g.loadCount % g.eff.doubleWrapEvery === 0;
  const count = baseCount + (doubled ? g.eff.doubleWrapStacks : 0);
  const wasMet = g.quotaMetNotified;
  g.loaded += count;
  g.hintCounts.load++;
  const mult = g.calm ? 1 : comboMultiplier(g.clean);
  const valMult = p.golden ? rules.goldenValue : p.rush ? rules.rushMult : 1;
  const pts = rules.load * (p.wrap === 'perfect' ? rules.perfectMult : 1) * valMult * mult;
  g.clean++;
  g.bestCombo = Math.max(g.bestCombo, comboMultiplier(g.clean));
  const e = emit(g, 'load', pts, {id: p.id, combo: mult, quality: p.wrap, rush: !!p.rush, golden: !!p.golden, count, doubled, bonus: wasMet});
  if (g.loaded >= g.quota && !g.quotaMetNotified) {
    g.quotaMetNotified = true;
    emit(g, 'quota_met', rules.fullHold, {quota: g.quota});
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
    const e = emit(g, 'tut_reject', 0, {id: p.id});
    finishTutorial(g, false);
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

export function shouldPulseTap(g, p = reachParcel(g)) {
  if (!g || !p || g.over || g.paused || p.state !== 'belt' || p.wrap || p.wrong) return false;
  if (g.tutorial) return g.tutorial.step === 'wrap' && !!g.tutorial.waiting;
  return Math.abs(p.x) <= rules.hoodHalf;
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
  return g ? (g.loaded ?? 0) : 0;
}

export function timeLeft(g) {
  return g.calm ? Infinity : Math.max(0, (g.roundSec ?? rules.roundSec) - g.t);
}
export const klaxon = g => !g.calm && !g.over && !g.paused && !g.tutorial && timeLeft(g) <= rules.klaxonSeconds;

export function summary(g) {
  const flights = g.flight ? [{...g.flight, loaded: g.loaded}] : [];
  return {
    round: g.round, quota: g.quota, won: g.won,
    score: g.score, loaded: g.loaded, bestCombo: g.bestCombo,
    accuracy: g.actions ? Math.round(100 * g.goodActions / g.actions) : 0,
    missedFlight: g.missedFlight ?? 0, missed: g.missed, rejectedRight: g.rejectedRight,
    loadedWrong: g.loadedWrong, perfects: g.perfects, seconds: Math.round(g.t),
    flights
  };
}

export function createRun({seed = 1, calm = false, tutorial = false, flight = null, target, targetFlag = null, decoys = []}) {
  const runSeed = seed >>> 0 || 1;
  return {
    seed: runSeed,
    round: 1,
    totalLoaded: 0,
    totalScore: 0,
    bestCombo: 1,
    totalActions: 0,
    totalGoodActions: 0,
    flightsLoaded: 0,
    reportedRounds: new Set(),
    upgrades: [],
    offers: [],
    phase: 'playing',
    countdown: 0,
    paused: false,
    calm: !!calm,
    goldenSeen: false,
    g: createRound({round: 1, target, targetFlag, decoys, flight, seed: runSeed, calm, tutorial, upgrades: [], goldenSeen: false})
  };
}

export function completeRound(run, counter = null) {
  const g = run.g;
  if (!g || !g.over || run.reportedRounds.has(run.round)) return run.phase;
  run.reportedRounds.add(run.round);
  run.totalLoaded += g.loaded;
  run.totalScore += g.score;
  run.bestCombo = Math.max(run.bestCombo, g.bestCombo);
  run.totalActions += g.actions;
  run.totalGoodActions += g.goodActions;
  if (g.loaded > 0) run.flightsLoaded += 1;
  if (g.goldenSeen) run.goldenSeen = true;
  const f = g.flight;
  if (counter && f) {
    run.lastReport = counter.report({
      flight: f.flight,
      count: g.loaded,
      startMs: f.startMs ?? null,
      ...(run.dropName ? {name: run.dropName} : {})
    });
  }
  if (g.won) {
    run.phase = 'upgrade';
    run.offers = offerUpgrades(run.seed, run.round, 3);
  } else {
    run.phase = 'over';
    run.offers = [];
  }
  return run.phase;
}

export function pickUpgrade(run, index) {
  if (run.phase !== 'upgrade' || run.paused) return null;
  const card = run.offers[index];
  if (!card) return null;
  run.upgrades.push(card.id);
  run.offers = [];
  run.phase = 'countdown';
  run.countdown = rules.countdownSec;
  return card;
}

export function stepCountdown(run, dt) {
  if (run.phase !== 'countdown' || run.paused) return false;
  run.countdown = Math.max(0, run.countdown - dt);
  return run.countdown <= 0;
}

export function startNextRound(run, {flight = null, target, targetFlag = null, decoys = []}) {
  run.round += 1;
  run.g = createRound({
    round: run.round,
    target,
    targetFlag,
    decoys,
    flight,
    seed: (run.seed + run.round * 7919) >>> 0,
    calm: run.calm,
    tutorial: false,
    upgrades: run.upgrades,
    goldenSeen: run.goldenSeen
  });
  run.phase = 'playing';
  run.offers = [];
  run.countdown = 0;
  return run.g;
}

export function pauseRun(run) {
  if (!run || run.phase === 'over') return;
  run.paused = true;
  if (run.g) pause(run.g);
}

export function resumeRun(run) {
  if (!run) return;
  run.paused = false;
  if (run.g) resume(run.g);
}
