import * as T from 'three';
import {GAME} from './game-config.js';
import {scheduleConfig, destinationState, targetFlight, nextFlightAfter, endFlight, localClock} from './schedule.js';
import {rules, createRound, step, finish, act, pause, resume, skipTutorial, reachParcel, actionHint, timeLeft, klaxon, summary, beltSpeed, comboMultiplier, flightLoaded} from './logic.js';
import {attachInput} from './input.js';
import {createGovernor, governFrame, setDeviceDpr} from './perf.js';
import {createCounter} from './counter.js';
import {createScene, layout} from './scene3d.js';
import {goalLine, endLine, shareLine, missedLine, bestLine, clockLabel, holdLabel, tutorialCue, tutorialFloat, tutorialGoText} from './endtext.js';
import {createSettleGate} from './endpanel.js';
import {decoyIds} from './lookalike.js';
import {makeGetJSON} from './net.js';
import {flagStyle as flagCss} from './flagstyle.js';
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
const shot = shotParams(location.search);
let frozen = false;
const config = scheduleConfig(depJson);
const state = destinationState(destJson, modeJson, ['world', 'usa', 'all'].includes(params.get('mode')) ? params.get('mode') : GAME.fallbackMode);
if (!state?.places?.length || !atlasMeta) throw new Error('dock config missing (destinations.json or atlas.json)');
const placeById = new Map(state.places.map(p => [p.id, p]));
const placeName = id => placeShortName(id, placeById);
const atlas = await withTimeout(new T.TextureLoader().loadAsync('./assets/flags/atlas.png'), 15000, 'atlas');

const mobile = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('view');
const dock = createScene(canvas, {atlas, atlasMeta, places: state.places, paint: config.departures.plane?.paint ?? {body: '#efe6d2', accent: '#1f6b4a'}, mobile, reduced});
const gov = createGovernor(devicePixelRatio || 1);
const counter = createCounter(GAME.counter);
let calm = store.get('calm', false), muted = store.get('muted', false), best = store.get('best', 0), tutDone = store.get('tutDone', false);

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
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch {}
}

let g = null, flight = null, nextFlight = null, running = false, tabHidden = false, lastKlaxon = -1;
const flagStyle = (el, id) => Object.assign(el.style, flagCss(atlasMeta, id));
function showFlight(f) {
  $('flightNo').textContent = f.flight;
  $('flightCity').textContent = f.city;
  flagStyle($('flightFlag'), f.id);
  flagStyle($('startFlag'), f.id);
  $('startFlight').textContent = `${f.flight} to ${f.city}`;
  $('startDoor').textContent = f.liftoffMs ? `Lifts off ${localClock(f.liftoffMs)} your time` : 'Next flight soon';
  const goal = goalLine(f);
  $('startGoal').textContent = goal;
  $('pauseGoal').textContent = goal;
}

function fallbackFlight(offset = 0) {
  const p = state.places[offset % state.places.length];
  return {index: offset, flight: offset ? 'SF-2' : 'SF--', id: p.id, city: (p.where ?? p.id).split(',')[0], startMs: Date.now(), liftoffMs: 0};
}
function newRound({tutorial = false} = {}) {
  flight = targetFlight(Date.now(), config, state) ?? fallbackFlight(0);
  nextFlight = nextFlightAfter(flight, config, state) ?? fallbackFlight(1);
  const place = placeById.get(flight.id) ?? state.places[0];
  const nextPlace = placeById.get(nextFlight.id) ?? state.places[1 % state.places.length];
  dock.setPlace(place);
  const decoys = decoyIds(state, place.id);
  const nextDecoys = decoyIds(state, nextPlace.id);
  g = createRound({
    target: place.id, decoys, flight, nextFlight, nextTarget: nextPlace.id, nextDecoys,
    seed: (flight.index * 7919 + (Date.now() & 0xffff)) >>> 0, calm, tutorial
  });
  showFlight(flight);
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
function showBanner(text, {takeoff = false, ms = 3200} = {}) {
  clearTimeout(bannerTimer);
  const el = $('eventBanner');
  $('eventText').textContent = text;
  el.classList.remove('takeoff');
  el.hidden = false;
  if (takeoff) { void el.offsetWidth; el.classList.add('takeoff'); }
  announce(text);
  bannerTimer = setTimeout(clearBanner, ms);
}

let lastTutKey = '', lastReachFlag = '', tutRejectAt = 0;
function renderCueParts(el, parts) {
  el.textContent = '';
  for (const part of parts) {
    if (part.flag) {
      if (el.childNodes.length) el.appendChild(document.createTextNode(' '));
      const chip = document.createElement('span');
      chip.className = 'tut-chip';
      const sw = document.createElement('span');
      sw.className = 'tut-flag';
      sw.setAttribute('aria-hidden', 'true');
      flagStyle(sw, part.flag);
      chip.appendChild(sw);
      if (part.name) {
        const nm = document.createElement('span');
        nm.className = 'tut-name';
        nm.textContent = part.name;
        chip.appendChild(nm);
      }
      el.appendChild(chip);
    } else if (part.text) {
      const lead = el.childNodes.length && !/^[.,!?]/.test(part.text) ? ' ' : '';
      el.appendChild(document.createTextNode(lead + part.text));
    }
  }
}

function syncBinGlow() {
  const el = $('binGlow');
  const show = running && g?.tutorial?.step === 'reject' && g.animT >= tutRejectAt && !g.paused && !g.over;
  if (!show) { el.hidden = true; return; }
  const [bx, by] = dock.project(layout.bin.x, layout.bin.y + .3, layout.bin.z, innerWidth, innerHeight);
  el.style.left = bx + 'px';
  el.style.top = by + 'px';
  el.hidden = false;
}

const TUT_GO_DELAY = .9, TUT_REJECT_DELAY = .9;
function syncTutorial() {
  const wrap = $('tut'), goEl = $('tutGo');
  if (!running || !g?.tutorial || g.paused) {
    wrap.hidden = true; wrap.classList.remove('reject'); goEl.hidden = true; $('binGlow').hidden = true; lastTutKey = ''; return;
  }
  const {step: st, waiting, goTimer} = g.tutorial;
  const wrongParcel = st === 'reject' ? g.parcels.find(q => q.tutorial && q.wrong && q.state === 'belt') : null;
  const showCue = st === 'reject' ? (!!wrongParcel && g.animT >= tutRejectAt) : waiting;
  const goReady = st === 'go' && goTimer <= rules.tutGoSeconds - TUT_GO_DELAY;
  const key = [st, showCue ? '1' : '0', goReady ? '1' : '0', flight?.flight ?? '', flight?.city ?? '', wrongParcel?.flag ?? ''].join(':');
  if (key === lastTutKey) { syncBinGlow(); return; }
  lastTutKey = key;
  const cue = $('tutCue'), icon = $('tutIcon'), txt = $('tutText'), subEl = $('tutSub'), kEl = $('tutKey');
  if (st === 'go') {
    wrap.hidden = true; wrap.classList.remove('reject'); $('binGlow').hidden = true;
    if (!goReady) { goEl.hidden = true; return; }
    const goText = tutorialGoText(g);
    goEl.textContent = goText;
    goEl.hidden = false;
    goEl.style.animation = 'none'; void goEl.offsetWidth; goEl.style.animation = '';
    beep(1040, .12, 'triangle');
    announce(goText);
    return;
  }
  goEl.hidden = true;
  wrap.hidden = false;
  wrap.classList.toggle('reject', st === 'reject');
  if (!showCue) { cue.hidden = true; $('binGlow').hidden = true; return; }
  const c = tutorialCue(st, flight, wrongParcel?.flag, wrongParcel ? placeName(wrongParcel.flag) : null);
  if (!c) { cue.hidden = true; $('binGlow').hidden = true; return; }
  cue.hidden = false;
  icon.className = c.icon;
  renderCueParts(txt, c.parts);
  subEl.textContent = c.sub ?? '';
  subEl.hidden = !c.sub;
  kEl.textContent = c.key;
  syncBinGlow();
  announce(c.srText);
}

function syncOverlays() {
  const flagEl = $('reachFlag'), hintEl = $('actionHint');
  const activeRun = (running || frozen) && g && !g.paused && !g.over;
  const p = activeRun ? reachParcel(g) : null;
  const h = running && g && !g.paused ? actionHint(g) : null;
  if (!p && !h) {
    flagEl.hidden = true; lastReachFlag = '';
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
    flagEl.style.left = wx + 'px';
    flagEl.style.top = baseTop + 'px';
    flagEl.hidden = false;
  } else {
    flagEl.hidden = true; lastReachFlag = '';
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
  if (!running || !g || g.paused) return;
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
    case 'load': float(`${e.rush ? 'RUSH ' : ''}+${e.points}${e.combo > 1 ? '  x' + e.combo : ''}`, e.rush ? 'perfect' : 'load', .62, .3); beep(e.rush ? 1180 : 990, .08, 'sine'); break;
    case 'wrongload': float(calm ? 'Wrong flag!' : 'Wrong flag! -15', 'bad', .62, .3); beep(140, .25, 'sawtooth', .05); break;
    case 'reject': if (e.right) { float('+5 good catch', 'good', .7, .7); beep(520, .07); } else { float('That one was right!', 'bad', .7, .7); beep(180, .15, 'sawtooth', .04); } break;
    case 'needwrap': float('Tap to wrap first', 'hint', .5, .6); beep(220, .05, 'sine', .03); break;
    case 'fullhold': float('Hold full! +100', 'perfect', .5, .25); beep(1320, .3, 'triangle', .06); break;
    case 'fell': if (!e.wrong && !e.rush && !calm) float('Missed', 'bad', .85, .55); break;
    case 'rush_intro': showBanner('RUSH present! 3x points'); beep(1180, .14, 'triangle', .05); break;
    case 'wheelsup': {
      const dep = e.fromFlight ?? flight;
      showBanner(`${dep.flight} wheels up! +${e.bonus} bonus`, {takeoff: true, ms: 3500});
      if (e.toFlight) {
        flight = e.toFlight;
        showFlight(flight);
        const np = placeById.get(flight.id);
        if (np) dock.setPlace(np);
      }
      beep(520, .1, 'triangle', .05);
      setTimeout(() => beep(780, .18, 'triangle', .05), 110);
      break;
    }
    case 'tut_wrap': float(tutorialFloat('wrap', flight), 'perfect', .5, .42); beep(880, .09, 'triangle'); syncTutorial(); break;
    case 'tut_load': tutRejectAt = g.animT + TUT_REJECT_DELAY; float(tutorialFloat('load', flight), 'load', .62, .3); beep(990, .06, 'sine'); syncTutorial(); break;
    case 'tut_reject': float(tutorialFloat('reject', flight), 'good', .7, .7); beep(520, .07); syncTutorial(); break;
    case 'tut_go': syncTutorial(); break;
    case 'tut_done':
    case 'tut_skip':
      tutDone = true; store.set('tutDone', true); syncTutorial(); break;
    case 'door': end(); break;
  }
}

const hudEls = {}, hudLast = {};
function put(id, value, write) {
  if (hudLast[id] === value) return;
  hudLast[id] = value;
  write(hudEls[id] ??= $(id), value);
}
const setText = (el, v) => { el.textContent = v; };
function hud() {
  put('time', clockLabel(g, timeLeft(g)), setText);
  put('score', String(g.score), setText);
  const mult = calm ? 1 : comboMultiplier(g.clean);
  put('combo', mult > 1 ? 'x' + mult : '', setText);
  put('holdFill', g.tutorial ? 0 : Math.min(1, flightLoaded(g) / rules.holdCap), (el, v) => { el.style.transform = `scaleX(${v})`; });
  put('holdText', holdLabel(g, rules.holdCap), setText);
  put('hud', klaxon(g), (el, v) => el.classList.toggle('klaxon', v));
  const isTut = !!g.tutorial;
  if (hudLast.tut !== isTut) { hudLast.tut = isTut; (hudEls.hud ??= $('hud')).classList.toggle('tut', isTut); }
}

function start(opts) {
  const useTut = opts && typeof opts === 'object' && 'tutorial' in opts ? !!opts.tutorial : !tutDone;
  newRound({tutorial: useTut});
  tutRejectAt = 0;
  settle.cancel();
  clearBanner();
  document.body.classList.remove('paused');
  $('floats').textContent = '';
  $('start').hidden = true; $('end').hidden = true; $('pausePanel').hidden = true; $('hud').hidden = false;
  document.activeElement?.blur?.();
  disarmEnd();
  running = true;
  last = performance.now();
  hud(); syncTutorial(); syncOverlays();
  beep(660, .05, 'sine', .02);
}

function pauseGame() {
  if (!running || !g || g.over || g.paused) return;
  pause(g);
  document.body.classList.add('paused');
  $('pauseGoal').textContent = goalLine(flight);
  $('pausePanel').hidden = false;
  syncTutorial(); syncOverlays();
  $('resumeBtn').focus();
  announce('Paused');
}

function resumeGame() {
  if (!running || !g || !g.paused) return;
  resume(g);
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
  $('pausePanel').hidden = true; $('tut').hidden = true; $('tutGo').hidden = true; $('actionHint').hidden = true; $('reachFlag').hidden = true; $('binGlow').hidden = true;
  const s = summary(g);
  const eff = endFlight(flight, Date.now(), config, state);
  const f = eff.flight ?? flight;
  const place = placeById.get(eff.flight?.id);
  const isNew = !calm && !frozen && s.score > best;
  if (isNew) { best = s.score; store.set('best', best); }
  const line = endLine(s, eff.flight, place, eff.flight?.liftoffMs ? localClock(eff.flight.liftoffMs) : '', eff.moved);
  $('endLine').textContent = line;
  $('endScore').textContent = s.score;
  $('endBest').textContent = bestLine({calm, frozen, best, isNew});
  $('stLoaded').textContent = s.loaded; $('stCombo').textContent = 'x' + s.bestCombo; $('stAcc').textContent = s.accuracy + '%';
  $('stMissed').textContent = missedLine(s.missedFlight);
  $('watch').href = GAME.streamUrl;
  $('seeFlight').hidden = GAME.flightsLive !== true;
  $('seeFlight').href = GAME.flightsUrl + encodeURIComponent(f.id);
  $('shareOut').hidden = true;
  $('hud').hidden = true; $('end').hidden = false;
  settle.begin();
  announce(`Round over. Score ${s.score}. ${line}`);
  shareText = shareLine(s, eff.flight, GAME.shareUrl);
  counter.report({flight: f.flight, runUtc: new Date(f.startMs).toISOString(), count: s.loaded});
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
  if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && running && g && !g.over) {
    e.preventDefault();
    if (g.paused) resumeGame(); else pauseGame();
  }
});
function syncToggles() {
  for (const el of document.querySelectorAll('.calmToggle')) {
    el.setAttribute('aria-label', 'Calm mode'); el.setAttribute('aria-pressed', String(calm));
    el.textContent = calm ? 'Calm mode: on' : 'Calm mode: off';
  }
  $('mute').setAttribute('aria-label', 'Sound'); $('mute').setAttribute('aria-pressed', String(!muted));
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('best').textContent = best ? `Best ${best}` : '';
}
for (const el of document.querySelectorAll('.calmToggle')) el.addEventListener('click', () => { calm = !calm; store.set('calm', calm); syncToggles(); });
$('mute').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.blur(); muted = !muted; store.set('muted', muted); syncToggles(); });
let endArmed = 0;
function disarmEnd() { clearTimeout(endArmed); endArmed = 0; $('done').textContent = 'End'; $('done').classList.remove('armed'); }
$('done').addEventListener('click', e => {
  e.stopPropagation(); e.currentTarget.blur();
  if (!running) return;
  if (!endArmed) { $('done').textContent = 'End?'; $('done').classList.add('armed'); endArmed = setTimeout(disarmEnd, 2000); return; }
  disarmEnd(); finish(g); handle(g.events[g.events.length - 1]);
});
syncToggles();
attachInput(canvas, onAction, () => running && !!g && !g.paused);
document.addEventListener('visibilitychange', () => {
  tabHidden = document.hidden;
  if (document.hidden && running && g && !g.paused) pauseGame();
  last = performance.now();
});

newRound();
redraw();
let last = performance.now(), lastSec = -1, idleFrames = 0, drawn = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (frozen) { drawFrozen(); return; }
  if (tabHidden || g?.paused) return;
  if (!running && drawn >= 30 && (++idleFrames % 3)) return;
  const ms = now - last, dt = Math.min(.05, ms / 1000);
  last = now;
  if (running && governFrame(gov, ms, now)) { resize(); dock.setSnow(gov.snow); }
  if (running) {
    for (const e of step(g, dt)) handle(e);
    g.speed = g.tutorial?.waiting ? 0 : beltSpeed(g.t, g.calm);
    if (running) { hud(); syncTutorial(); syncOverlays(); }
    if (klaxon(g) && Math.ceil(timeLeft(g)) !== lastKlaxon) {
      lastKlaxon = Math.ceil(timeLeft(g));
      if (lastKlaxon === rules.klaxonSeconds) { beep(520, .25, 'sawtooth', .05); setTimeout(() => beep(390, .3, 'sawtooth', .05), 260); }
      else beep(1200, .03, 'square', .015);
    }
  } else if (!g.over) {
    g.speed = beltSpeed(0, true);
    step(g, dt); if (g.t > 60) newRound();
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
  showFlight(flight);
  frozen = true; running = false;
  $('start').hidden = true;
  if (kind === 'end') end(); else { $('end').hidden = true; $('hud').hidden = false; hud(); syncOverlays(); }
}
if (shot) startShot(shot);

if (debug) window.__dock = {calls: 0, triangles: 0, get game() { return g; }, get events() { return g?.events ?? []; }, get flight() { return flight; }, dpr: () => gov.dpr};
requestAnimationFrame(frame);
$('loading').remove();
$('play').disabled = false; $('play').textContent = 'Play';