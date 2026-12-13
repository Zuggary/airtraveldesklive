import * as T from 'three';
import {GAME} from './game-config.js';
import {scheduleConfig, destinationState, targetFlight, nextFlightAfter, endFlight, localClock} from './schedule.js';
import {
  rules, createRound, createRun, completeRound, pickUpgrade, stepCountdown, startNextRound,
  pauseRun, resumeRun, step, finish, act, skipTutorial, reachParcel, shouldPulseTap, actionHint,
  timeLeft, klaxon, summary, beltSpeed, comboMultiplier
} from './logic.js';
import {attachInput} from './input.js';
import {createGovernor, governFrame, setDeviceDpr} from './perf.js';
import {createCounter} from './counter.js';
import {createScene, layout} from './scene3d.js';
import {SANTA_DELIVERY_LINE, goalLine, runEndLine, runEndReason, runFlightLine, nextRealFlightLine, nextPlaneInfo, bestRunLine, endLine, shareLine, missedLine, dropLine, clockLabel, holdLabel, teachCue, tutorialFloat, showMatchLabel} from './endtext.js';
import {createSettleGate} from './endpanel.js';
import {decoyIds} from './lookalike.js';
import {makeGetJSON} from './net.js';
import {flagStyle as flagCss} from './flagstyle.js';
import {flagIdFor} from './flagid.js';
import {placeShortName} from './tagatlas.js';
import {shotParams, fixedFlight, playShot} from './shot.js';

const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem('dock.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('dock.' + k, JSON.stringify(v)); } catch {} }
};
const getJSON = makeGetJSON((u, o) => fetch(u, o), location.href);
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);

const [destJson, depJson, atlasMeta, modeJson] = await Promise.all([
  getJSON('./config/mods/destinations.json'), getJSON('./config/mods/departures.json'), getJSON('./assets/flags/atlas.json'),
  GAME.modeUrl ? getJSON(GAME.modeUrl) : Promise.resolve(null)
]);
const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const dropsOn = GAME.drops.live || GAME.drops.nameBox || params.get('drops') === '1';
$('dropBox').hidden = !dropsOn;
$('dropName').value = dropsOn ? String(store.get('dropName', '')).slice(0, 16) : '';
$('dropName').addEventListener('change', e => store.set('dropName', e.target.value.trim().slice(0, 16)));
const shot = shotParams(location.search);
let frozen = false;
const config = scheduleConfig(depJson);
const state = destinationState(destJson, modeJson, ['world', 'usa', 'all', 'usa-heavy'].includes(params.get('mode')) ? params.get('mode') : GAME.fallbackMode);
if (!state?.places?.length || !atlasMeta) throw new Error('dock config missing (destinations.json or atlas.json)');
const placeById = new Map(state.places.map(p => [p.id, p]));
const placeName = id => placeShortName(id, placeById);
const atlas = await withTimeout(new T.TextureLoader().loadAsync('./assets/flags/atlas.png'), 15000, 'atlas');

const mobile = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('view');
const dock = createScene(canvas, {atlas, atlasMeta, places: state.places, paint: config.departures.plane?.paint ?? {body: '#efe6d2', accent: '#1f6b4a'}, mobile, reduced});
const gov = createGovernor(devicePixelRatio || 1);
const counter = createCounter({...GAME.counter, everySeconds: config.departures.everySeconds});
const calmParam = params.has('calm');
let calm = calmParam ? true : store.get('calm', false), muted = store.get('muted', false), tutDone = store.get('tutDone', false);
let bestRun = store.get('bestRun', {round: 0, presents: 0});

function resize() { dock.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, gov.dpr); }
let resizeQueued = 0;
const redraw = () => { if (g && !frozen && !running) dock.update(g, 0, performance.now()); };
const queueResize = () => { if (!resizeQueued) resizeQueued = requestAnimationFrame(() => { resizeQueued = 0; resize(); redraw(); }); };
if (typeof ResizeObserver === 'function') new ResizeObserver(queueResize).observe(canvas);
addEventListener('resize', queueResize);
visualViewport?.addEventListener('resize', queueResize);
(function watchDpr() {
  matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`).addEventListener('change', () => {
    setDeviceDpr(gov, devicePixelRatio || 1); queueResize(); watchDpr();
  }, {once: true});
})();
resize();

let ac = null;
function beep(freq, dur = .08, type = 'square', vol = .05) {
  if (muted) return;
  try {
    ac ??= new AudioContext();
    const o = ac.createOscillator(), gNode = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); gNode.gain.setValueAtTime(vol, t); gNode.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(gNode).connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch {}
}

let run = null, g = null, flight = null, nextFlight = null, running = false, tabHidden = false, lastKlaxon = -1, lastCountdownNum = 0;
const RING_CIRC = 2 * Math.PI * 30;
const flagId = id => flagIdFor(placeById.get(id) ?? id);
const flagStyle = (el, id) => Object.assign(el.style, flagCss(atlasMeta, flagId(id)));
function showFlight(f, roundNo = 1) {
  const short = placeName(f.id) || placeShortName(f);
  $('flightNo').textContent = f.flight;
  $('flightCity').textContent = short;
  $('roundBadge').textContent = 'R' + roundNo;
  $('matchLabel').hidden = !showMatchLabel(roundNo);
  hudLast.roundBadge = 'R' + roundNo;
  hudLast.matchLabel = $('matchLabel').hidden;
  flagStyle($('flightFlag'), f.id);
  flagStyle($('startFlag'), f.id);
  $('startFlight').textContent = `${f.flight} to ${short}`;
  $('startDoor').textContent = f.liftoffMs ? `Lifts off ${localClock(f.liftoffMs)} your time` : 'Next flight soon';
  const goal = goalLine({flight: f.flight, id: f.id, city: short}, {quota: rules.quota(roundNo), seconds: g?.roundSec ?? rules.roundSec});
  $('startGoal').textContent = goal;
  $('startSub').textContent = SANTA_DELIVERY_LINE;
  $('pauseGoal').textContent = goal;
}

function fallbackFlight(offset = 0) {
  const p = state.places[offset % state.places.length];
  return {index: offset, flight: offset ? `SF-${offset + 1}` : 'SF--', id: p.id, city: (p.where ?? p.id).split(',')[0], startMs: Date.now(), liftoffMs: 0};
}

function newRound({tutorial = false} = {}) {
  flight = targetFlight(Date.now(), config, state) ?? fallbackFlight(0);
  nextFlight = nextFlightAfter(flight, config, state) ?? fallbackFlight(1);
  const place = placeById.get(flight.id) ?? state.places[0];
  dock.setPlace(place);
  const decoys = decoyIds(state, place.id);
  run = createRun({
    seed: (flight.index * 7919 + (Date.now() & 0xffff)) >>> 0,
    calm, tutorial, flight, target: place.id, targetFlag: flagId(place.id), decoys
  });
  g = run.g;
  showFlight(flight, run.round);
  lastKlaxon = -1;
}

const announce = text => { $('sr').textContent = text; };
function float(text, cls, x = .5, y = .42) {
  announce(text);
  const el = document.createElement('div');
  el.className = 'float ' + (cls ?? '');
  el.textContent = text;
  el.style.left = (x * 100) + '%'; el.style.top = (y * 100) + '%';
  $('floats').appendChild(el);
  setTimeout(() => el.remove(), 900);
}

let bannerTimer = 0;
function clearBanner() { clearTimeout(bannerTimer); bannerTimer = 0; $('eventBanner').hidden = true; $('eventBanner').classList.remove('takeoff'); }
function showBanner(text, {takeoff = false, ms = 2600} = {}) {
  clearTimeout(bannerTimer);
  const el = $('eventBanner');
  $('eventText').textContent = text;
  el.classList.remove('takeoff');
  el.hidden = false;
  if (takeoff) { void el.offsetWidth; el.classList.add('takeoff'); }
  announce(text);
  bannerTimer = setTimeout(clearBanner, ms);
}

let lastTutStep = '', lastReachFlag = '';
function syncBinGlow() {
  const el = $('binGlow');
  const show = running && run?.phase === 'playing' && g?.tutorial?.step === 'reject' && g.tutorial.waiting && !run.paused && !g.over;
  if (!show) { el.hidden = true; return; }
  const [bx, by] = dock.project(layout.bin.x, layout.bin.y + .3, layout.bin.z, innerWidth, innerHeight);
  el.style.left = bx + 'px';
  el.style.top = by + 'px';
  el.hidden = false;
}

function syncTutorial() {
  const wrap = $('tut'), ghost = $('ghostHand');
  const activeTut = running && run?.phase === 'playing' && g?.tutorial && !run.paused;
  if (!activeTut) {
    wrap.hidden = true; ghost.hidden = true; $('binGlow').hidden = true; lastTutStep = ''; return;
  }
  wrap.hidden = false;
  const {step: st, waiting} = g.tutorial;
  const p = g.parcels.find(q => q.tutorial && q.state === 'belt');
  if (!waiting || !p) {
    ghost.hidden = true; $('binGlow').hidden = true; return;
  }
  const cue = teachCue(st);
  if (!cue) { ghost.hidden = true; return; }
  const [px, py] = dock.project(p.x, 1.45, 0, innerWidth, innerHeight);
  ghost.style.left = px + 'px';
  ghost.style.top = py + 'px';
  ghost.className = 'anim-' + cue.anim;
  if (st !== lastTutStep) {
    lastTutStep = st;
    $('ghostWord').textContent = cue.word;
    const subEl = $('ghostSub');
    subEl.textContent = cue.sub ?? '';
    subEl.hidden = !cue.sub;
    $('ghostKey').textContent = cue.key;
    announce(cue.srText);
  }
  ghost.hidden = false;
  syncBinGlow();
}

function syncOverlays() {
  const flagEl = $('reachFlag'), hintEl = $('actionHint'), glowEl = $('presentGlow');
  const activeRun = (running || frozen) && g && !g.paused && !g.over && (!run || run.phase === 'playing');
  const p = activeRun ? reachParcel(g) : null;
  const h = running && g && !g.paused && (!run || run.phase === 'playing') ? actionHint(g) : null;
  if (!p && !h) {
    flagEl.hidden = true; $('reachWrong').hidden = true; flagEl.classList.remove('wrong', 'tap-ready'); lastReachFlag = '';
    glowEl.hidden = true;
    hintEl.hidden = true;
    syncBinGlow();
    return;
  }
  const [wx, wy] = dock.project(0, 3.25, 0, innerWidth, innerHeight);
  const baseTop = Math.max(114, wy);
  if (p) {
    if (p.flag !== lastReachFlag) {
      flagStyle($('reachIcon'), p.flag);
      $('reachName').textContent = placeName(p.flag);
      lastReachFlag = p.flag;
    }
    const showWrong = !!(g.tutorial && g.tutorial.step === 'reject' && p.wrong);
    $('reachWrong').hidden = !showWrong;
    flagEl.classList.toggle('wrong', showWrong);
    flagEl.classList.toggle('tap-ready', shouldPulseTap(g, p));
    flagEl.style.left = wx + 'px';
    flagEl.style.top = baseTop + 'px';
    flagEl.hidden = false;
    if (Math.abs(p.x) <= rules.hoodHalf) {
      const [px, py] = dock.project(p.x, layout.beltY + .5, layout.beltZ, innerWidth, innerHeight);
      glowEl.style.left = px + 'px';
      glowEl.style.top = py + 'px';
      glowEl.hidden = false;
    } else {
      glowEl.hidden = true;
    }
  } else {
    flagEl.hidden = true; $('reachWrong').hidden = true; flagEl.classList.remove('wrong', 'tap-ready'); lastReachFlag = '';
    glowEl.hidden = true;
  }
  if (h) {
    hintEl.textContent = h.label;
    hintEl.style.left = wx + 'px';
    hintEl.style.top = Math.max(74, baseTop - (p ? 44 : 4)) + 'px';
    hintEl.hidden = false;
  } else {
    hintEl.hidden = true;
  }
  syncBinGlow();
}

function onAction(a, ageMs = 0) {
  if (!running || !g || g.paused || (run && run.phase !== 'playing')) return;
  ac?.resume?.();
  const events = act(g, a, ageMs);
  if (!events.length) { if (a === 'wrap' && !g.tutorial) beep(160, .05, 'sine', .03); return; }
  for (const e of events) handle(e);
}

function handle(e) {
  const pos = id => {
    const p = g.parcels.find(q => q.id === id);
    if (!p) return [.5, .42];
    const [x, y] = dock.project(p.x, 2.6, 0, innerWidth, innerHeight);
    return [x / innerWidth, y / innerHeight];
  };
  switch (e.kind) {
    case 'wrap': { const [x, y] = pos(e.id); float(e.quality === 'perfect' ? 'Perfect!' : e.quality === 'good' ? 'Good' : 'Sloppy', e.quality, x, y);
      beep(e.quality === 'perfect' ? 880 : e.quality === 'good' ? 660 : 440, .09, 'triangle'); break; }
    case 'load': {
      const tag = e.golden ? 'GOLDEN +5! ' : e.rush ? 'RUSH +3! ' : e.doubled ? 'DOUBLE! ' : '';
      float(`${tag}+${e.points}${e.combo > 1 ? '  x' + e.combo : ''}`, (e.golden || e.rush || e.doubled) ? 'perfect' : 'load', .62, .3);
      if (e.bonus) float(`+${e.count ?? 1} bonus`, 'bonus', .5, .86);
      beep(e.golden ? 1320 : e.rush ? 1180 : 990, .08, 'sine');
      break;
    }
    case 'wrongload': float(calm ? 'Wrong flag!' : 'Wrong flag! -15', 'bad', .62, .3); beep(140, .25, 'sawtooth', .05); break;
    case 'reject': if (e.right) { float('+5 good catch', 'good', .7, .7); beep(520, .07); } else { float('That one was right!', 'bad', .7, .7); beep(180, .15, 'sawtooth', .04); } break;
    case 'elf_reject': float('Elf +5', 'good', .7, .72); beep(620, .05, 'triangle', .03); break;
    case 'combo_saved': float('Combo saved!', 'good', .5, .36); beep(740, .08, 'triangle'); break;
    case 'needwrap': float('Tap to wrap first', 'hint', .5, .6); beep(220, .05, 'sine', .03); break;
    case 'quota_met': float('Quota met! +100', 'perfect', .5, .25); beep(1320, .25, 'triangle', .06); break;
    case 'fell': if (!e.wrong && !e.rush && !e.golden && !calm) float('Missed', 'bad', .85, .55); break;
    case 'rush_intro': showBanner('RUSH present! Worth 3'); beep(1180, .14, 'triangle', .05); break;
    case 'golden_intro': showBanner('GOLDEN = 5 presents', {ms: 1200}); break;
    case 'golden_spawn': beep(1320, .14, 'triangle', .05); break;
    case 'tut_wrap': float(tutorialFloat('wrap', flight), 'perfect', .5, .42); beep(880, .09, 'triangle'); syncTutorial(); break;
    case 'tut_load': float(tutorialFloat('load', flight), 'load', .62, .3); beep(990, .06, 'sine'); syncTutorial(); break;
    case 'tut_reject': float(tutorialFloat('reject', flight), 'good', .7, .7); beep(520, .07); break;
    case 'tut_done':
    case 'tut_skip':
      tutDone = true; store.set('tutDone', true); syncTutorial(); break;
    case 'door': onRoundFinished(); break;
  }
}

function onRoundFinished() {
  clearBanner();
  $('tut').hidden = true; $('ghostHand').hidden = true; $('actionHint').hidden = true; $('reachFlag').hidden = true; $('binGlow').hidden = true; $('presentGlow').hidden = true;
  const phase = completeRound(run, counter);
  if (phase === 'upgrade') {
    openUpgradeScreen();
  } else {
    end();
  }
}

function openUpgradeScreen() {
  nextFlight = nextFlightAfter(flight, config, state) ?? fallbackFlight(run.round);
  const info = nextPlaneInfo(nextFlight, placeById.get(nextFlight.id), rules.quota(run.round + 1));
  $('upTitle').textContent = `Round ${run.round} cleared! (${g.loaded} / ${g.quota})`;
  flagStyle($('upNextFlag'), nextFlight.id);
  $('upNextFlight').textContent = info.chip;
  $('upNext').textContent = info.needs;
  const box = $('upCards');
  box.textContent = '';
  run.offers.forEach((card, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'up-card';
    btn.dataset.idx = String(idx);
    btn.innerHTML = `<span class="up-key">${idx + 1}</span><span class="up-icon">${card.icon}</span><span class="up-name"></span><span class="up-effect"></span>`;
    btn.querySelector('.up-name').textContent = card.name;
    btn.querySelector('.up-effect').textContent = card.effect;
    btn.addEventListener('click', () => chooseUpgrade(idx));
    box.appendChild(btn);
  });
  $('upgradePanel').hidden = false;
  announce(`Round ${run.round} cleared. Pick one of 3 upgrades.`);
  beep(880, .1, 'triangle');
  setTimeout(() => beep(1180, .15, 'triangle'), 100);
}

function chooseUpgrade(idx) {
  if (!run || run.phase !== 'upgrade' || run.paused) return;
  const card = pickUpgrade(run, idx);
  if (!card) return;
  $('upgradePanel').hidden = true;
  flight = nextFlight ?? nextFlightAfter(flight, config, state) ?? fallbackFlight(run.round);
  const place = placeById.get(flight.id) ?? state.places[0];
  dock.setPlace(place);
  showFlight(flight, run.round + 1);
  lastCountdownNum = 0;
  $('countdownNum').textContent = '3';
  $('countdownOverlay').hidden = false;
  document.activeElement?.blur?.();
  beep(740, .08, 'triangle');
  announce(`${card.name} picked. Starting round ${run.round + 1}.`);
}

function launchNextRound() {
  $('countdownOverlay').hidden = true;
  const place = placeById.get(flight.id) ?? state.places[0];
  const decoys = decoyIds(state, place.id);
  g = startNextRound(run, {flight, target: place.id, targetFlag: flagId(place.id), decoys});
  showFlight(flight, run.round);
  lastKlaxon = -1;
  hud(); syncOverlays();
  beep(1040, .12, 'triangle');
}

const hudEls = {}, hudLast = {};
function put(id, value, write) {
  if (hudLast[id] === value) return;
  hudLast[id] = value;
  write(hudEls[id] ??= $(id), value);
}
const setText = (el, v) => { el.textContent = v; };
function hud() {
  const left = timeLeft(g);
  const totalSec = g.roundSec ?? rules.roundSec;
  put('time', clockLabel(g, left), setText);
  const frac = g.calm || g.tutorial ? 1 : Math.max(0, Math.min(1, left / totalSec));
  const dashOffset = +(RING_CIRC * (1 - frac)).toFixed(2);
  put('timerRing', dashOffset, (el, v) => { el.style.strokeDashoffset = String(v); });
  put('score', String((run ? run.totalScore : 0) + g.score), setText);
  const mult = calm ? 1 : comboMultiplier(g.clean);
  put('combo', mult > 1 ? 'x' + mult : '', setText);
  const q = g.quota ?? rules.quota(g.round ?? 1);
  put('holdFill', g.tutorial ? 0 : Math.min(1, g.loaded / q), (el, v) => { el.style.transform = `scaleX(${v})`; });
  put('holdText', holdLabel(g, q), setText);
  put('hold', !g.tutorial && g.loaded >= q, (el, v) => el.classList.toggle('met', v));
  put('hud', klaxon(g), (el, v) => el.classList.toggle('klaxon', v));
  const roundNo = g.round ?? run?.round ?? 1;
  put('roundBadge', 'R' + roundNo, setText);
  put('matchLabel', !showMatchLabel(roundNo), (el, v) => { el.hidden = v; });
  const isTut = !!g.tutorial;
  if (hudLast.tut !== isTut) { hudLast.tut = isTut; (hudEls.hud ??= $('hud')).classList.toggle('tut', isTut); }
}

function start(opts) {
  const useTut = opts && typeof opts === 'object' && 'tutorial' in opts ? !!opts.tutorial : !tutDone;
  newRound({tutorial: useTut});
  run.dropName = dropsOn ? $('dropName').value.trim().slice(0, 16) : '';
  if (dropsOn) store.set('dropName', run.dropName);
  settle.cancel();
  clearBanner();
  document.body.classList.remove('paused');
  $('floats').textContent = '';
  $('start').hidden = true; $('end').hidden = true; $('pausePanel').hidden = true;
  $('upgradePanel').hidden = true; $('countdownOverlay').hidden = true; $('hud').hidden = false;
  document.activeElement?.blur?.();
  disarmEnd();
  running = true;
  last = performance.now();
  hud(); syncTutorial(); syncOverlays();
  beep(660, .05, 'sine', .02);
}

function pauseGame() {
  if (!running || !run || run.phase === 'over' || run.paused) return;
  pauseRun(run);
  document.body.classList.add('paused');
  const short = placeName(flight.id) || placeShortName(flight);
  $('pauseGoal').textContent = goalLine({flight: flight.flight, id: flight.id, city: short}, {quota: g?.quota, seconds: g?.roundSec});
  $('pausePanel').hidden = false;
  syncTutorial(); syncOverlays();
  $('resumeBtn').focus();
  announce('Paused');
}

function resumeGame() {
  if (!running || !run || !run.paused) return;
  resumeRun(run);
  document.body.classList.remove('paused');
  $('pausePanel').hidden = true;
  document.activeElement?.blur?.();
  last = performance.now();
  syncTutorial(); syncOverlays();
  announce('Resumed');
}

const settle = createSettleGate({panel: $('end'), button: $('again'), focusEl: $('endScore')});
async function end() {
  running = false;
  clearBanner();
  document.body.classList.remove('paused');
  $('pausePanel').hidden = true; $('upgradePanel').hidden = true; $('countdownOverlay').hidden = true;
  $('tut').hidden = true; $('ghostHand').hidden = true; $('actionHint').hidden = true; $('reachFlag').hidden = true; $('binGlow').hidden = true; $('presentGlow').hidden = true;
  const s = summary(g);
  const totalLoaded = run ? run.totalLoaded : s.loaded;
  const totalScore = run ? run.totalScore : s.score;
  const roundReached = run ? run.round : (s.round ?? 1);
  const flightsCount = run ? run.flightsLoaded : (s.loaded > 0 ? 1 : 0);
  const bestCombo = run ? run.bestCombo : s.bestCombo;
  const acc = run && run.totalActions ? Math.round(100 * run.totalGoodActions / run.totalActions) : s.accuracy;

  const eff = endFlight(flight, Date.now(), config, state);
  const f = eff.flight ?? flight;
  const place = placeById.get(eff.flight?.id);
  const isNew = !calm && !frozen && (roundReached > bestRun.round || (roundReached === bestRun.round && totalLoaded > bestRun.presents));
  if (isNew) {
    bestRun = {round: roundReached, presents: totalLoaded};
    store.set('bestRun', bestRun);
  }
  const headline = runEndLine(roundReached, totalLoaded, flightsCount);
  const reason = runEndReason({round: roundReached, quota: g.quota, loaded: g.loaded, manual: !!g.manualEnd, calm});
  const clock = eff.flight?.liftoffMs ? localClock(eff.flight.liftoffMs) : '';
  const line = run
    ? runFlightLine(totalLoaded, flightsCount)
    : endLine({loaded: s.loaded, score: totalScore}, eff.flight, place, clock, eff.moved);
  const nextLine = run ? nextRealFlightLine(eff.flight, place, clock) : '';
  $('runEndLine').textContent = headline;
  const reasonEl = $('runEndReason');
  reasonEl.textContent = reason;
  reasonEl.hidden = !reason;
  $('endLine').textContent = line;
  const nextEl = $('endNextFlight');
  nextEl.textContent = nextLine;
  nextEl.hidden = !nextLine;
  $('endScore').textContent = totalScore;
  $('endBest').textContent = bestRunLine({calm, frozen, bestRun, isNew});
  $('stLoaded').textContent = totalLoaded; $('stCombo').textContent = 'x' + bestCombo; $('stAcc').textContent = acc + '%';
  $('stMissed').textContent = missedLine(s.missedFlight);
  $('watch').href = GAME.streamUrl;
  $('seeFlight').hidden = GAME.flightsLive !== true;
  $('seeFlight').href = GAME.flightsUrl + encodeURIComponent(f.id);
  $('shareOut').hidden = true;
  showDrop(run);
  $('hud').hidden = true; $('end').hidden = false;
  syncToggles();
  settle.begin();
  announce(`${headline}${reason ? '. ' + reason : ''}. ${line}${nextLine ? ' ' + nextLine + '.' : ''}`);
  shareText = shareLine({round: roundReached, loaded: totalLoaded, flightsLoaded: flightsCount, score: totalScore}, eff.flight, GAME.shareUrl);
}
function showDrop(forRun) {
  const el = $('endDrop');
  el.hidden = true; el.textContent = '';
  if (!dropsOn || !forRun?.lastReport) return;
  forRun.lastReport.then(res => {
    if (forRun !== run || run.phase !== 'over') return;
    el.textContent = dropLine(res, forRun.dropName, GAME.drops.live);
    el.hidden = !el.textContent;
    if (el.textContent) announce(el.textContent);
  });
}
let shareText = '';
$('share').addEventListener('click', async () => {
  try {
    if (navigator.share) await navigator.share({text: shareText});
    else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(shareText); $('share').textContent = 'Copied'; setTimeout(() => $('share').textContent = 'Share', 1500); }
    else throw new Error('no share or clipboard');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    $('shareOut').textContent = shareText; $('shareOut').hidden = false;
  }
});

$('play').addEventListener('click', start);
$('howBtn').addEventListener('click', () => start({tutorial: true}));
$('again').addEventListener('click', settle.guard(start));
$('pauseBtn').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.blur(); pauseGame(); });
$('resumeBtn').addEventListener('click', resumeGame);
$('restartBtn').addEventListener('click', () => start({tutorial: false}));
$('pauseHowBtn').addEventListener('click', () => start({tutorial: true}));
$('skipTut').addEventListener('click', e => {
  e.stopPropagation(); e.currentTarget.blur();
  if (!running || !g?.tutorial) return;
  for (const ev of skipTutorial(g)) handle(ev);
  hud(); syncOverlays();
});
window.addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target?.closest?.('input, textarea')) return;
  if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && running && run && run.phase !== 'over') {
    e.preventDefault();
    if (run.paused) resumeGame(); else pauseGame();
    return;
  }
  if (running && run && run.phase === 'upgrade' && !run.paused && (e.key === '1' || e.key === '2' || e.key === '3')) {
    e.preventDefault();
    chooseUpgrade(Number(e.key) - 1);
  }
});
function syncToggles() {
  for (const el of document.querySelectorAll('.calmToggle')) {
    el.setAttribute('aria-label', 'Calm mode'); el.setAttribute('aria-pressed', String(calm));
    el.textContent = calm ? 'Calm mode: on' : 'Calm mode: off';
  }
  $('mute').setAttribute('aria-label', 'Sound'); $('mute').setAttribute('aria-pressed', String(!muted));
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('best').textContent = bestRun.round > 0 ? `Best run: round ${bestRun.round}, ${bestRun.presents} presents` : '';
}
for (const el of document.querySelectorAll('.calmToggle')) el.addEventListener('click', () => { calm = !calm; store.set('calm', calm); syncToggles(); });
$('mute').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.blur(); muted = !muted; store.set('muted', muted); syncToggles(); });
let endArmed = 0;
function disarmEnd() { clearTimeout(endArmed); endArmed = 0; $('done').textContent = 'End'; $('done').classList.remove('armed'); }
$('done').addEventListener('click', e => {
  e.stopPropagation(); e.currentTarget.blur();
  if (!running || !g) return;
  if (!endArmed) { $('done').textContent = 'End?'; $('done').classList.add('armed'); endArmed = setTimeout(disarmEnd, 2000); return; }
  disarmEnd();
  if (run.phase === 'playing') { finish(g, true); onRoundFinished(); }
  else { run.phase = 'over'; end(); }
});
syncToggles();
attachInput(canvas, onAction, () => running && !!g && !g.paused && (!run || run.phase === 'playing'));
document.addEventListener('visibilitychange', () => {
  tabHidden = document.hidden;
  if (document.hidden && running && run && run.phase !== 'over' && !run.paused) pauseGame();
  last = performance.now();
});

newRound();
redraw();
let last = performance.now(), lastSec = -1, idleFrames = 0, drawn = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (frozen) { drawFrozen(); return; }
  if (tabHidden || run?.paused || g?.paused) return;
  if (!running && drawn >= 30 && (++idleFrames % 3)) return;
  const ms = now - last, dt = Math.min(.05, ms / 1000);
  last = now;
  if (running && governFrame(gov, ms, now)) { resize(); dock.setSnow(gov.snow); }
  if (running && run) {
    if (run.phase === 'playing') {
      for (const e of step(g, dt)) handle(e);
      g.speed = g.tutorial?.waiting ? 0 : beltSpeed(g.t, g.calm, g.round, g.eff.speedMult);
      if (running && run.phase === 'playing') { hud(); syncTutorial(); syncOverlays(); }
      if (klaxon(g) && Math.ceil(timeLeft(g)) !== lastKlaxon) {
        lastKlaxon = Math.ceil(timeLeft(g));
        beep(lastKlaxon === rules.klaxonSeconds ? 520 : 1200, lastKlaxon === rules.klaxonSeconds ? .2 : .04, 'square', .03);
      }
    } else if (run.phase === 'countdown') {
      const done = stepCountdown(run, dt);
      const n = Math.max(1, Math.ceil(run.countdown));
      if (n !== lastCountdownNum) {
        lastCountdownNum = n;
        $('countdownNum').textContent = String(n);
        beep(660 + (3 - n) * 140, .06, 'triangle', .03);
      }
      if (done) launchNextRound();
    }
  } else if (!g.over) {
    g.speed = beltSpeed(0, true);
    step(g, dt); if (g.t > 28) newRound();
    for (const p of g.parcels) if (p.state === 'belt' && !p.wrap && Math.abs(p.x) < .1) { p.wrap = 'good'; p.wrappedAt = g.animT; }
  }
  dock.update(g, dt, now);
  if (!drawn++) document.body.dataset.ready = '1';
  if (Math.floor(now / 1000) !== lastSec) { lastSec = Math.floor(now / 1000); if (debug) { window.__dock.calls = dock.info().calls; window.__dock.triangles = dock.info().triangles; } }
}
function drawFrozen() {
  dock.update(g, 0, 0);
  syncOverlays();
  document.body.dataset.ready = '1';
}
function startShot({shot: kind, at}) {
  flight = fixedFlight(state.places);
  const place = placeById.get(flight.id) ?? state.places[0];
  dock.setPlace(place);
  const decoys = decoyIds(state, place.id);
  g = playShot({target: place.id, decoys, at});
  run = null;
  showFlight(flight, 1);
  frozen = true; running = false;
  $('start').hidden = true;
  if (kind === 'end') end(); else { $('end').hidden = true; $('hud').hidden = false; hud(); syncOverlays(); }
}
if (shot) startShot(shot);

if (debug) window.__dock = {calls: 0, triangles: 0, get game() { return g; }, get run() { return run; }, get events() { return g?.events ?? []; }, get flight() { return flight; }, dpr: () => gov.dpr};
requestAnimationFrame(frame);
$('loading').remove();
$('play').disabled = false; $('play').textContent = 'Play';
