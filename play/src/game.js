import * as T from 'three';
import {GAME} from './game-config.js';
import {scheduleConfig, destinationState, targetFlight, endFlight, localClock} from './schedule.js';
import {rules, createRound, step, finish, act, timeLeft, klaxon, summary, beltSpeed, comboMultiplier} from './logic.js';
import {attachInput} from './input.js';
import {createGovernor, governFrame, setDeviceDpr} from './perf.js';
import {createCounter} from './counter.js';
import {createScene} from './scene3d.js';
import {endLine, shareLine, missedLine, bestLine} from './endtext.js';
import {createSettleGate} from './endpanel.js';
import {decoyIds} from './lookalike.js';
import {makeGetJSON} from './net.js';
import {flagStyle as flagCss} from './flagstyle.js';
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
const atlas = await withTimeout(new T.TextureLoader().loadAsync('./assets/flags/atlas.png'), 15000, 'atlas');

const mobile = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('view');
const dock = createScene(canvas, {atlas, atlasMeta, paint: config.departures.plane?.paint ?? {body: '#efe6d2', accent: '#1f6b4a'}, mobile, reduced});
const gov = createGovernor(devicePixelRatio || 1);
const counter = createCounter(GAME.counter);
let calm = store.get('calm', false), muted = store.get('muted', false), best = store.get('best', 0);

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

let g = null, flight = null, running = false, paused = false, lastKlaxon = -1;
const flagStyle = (el, id) => Object.assign(el.style, flagCss(atlasMeta, id));
function showFlight(f) {
  $('flightNo').textContent = f.flight;
  $('flightCity').textContent = f.city;
  flagStyle($('flightFlag'), f.id);
  flagStyle($('startFlag'), f.id);
  $('startFlight').textContent = `${f.flight} to ${f.city}`;
  $('startDoor').textContent = f.liftoffMs ? `Lifts off ${localClock(f.liftoffMs)} your time` : 'Next flight soon';
}

function fallbackFlight() {
  const p = state.places[0];
  return {index: 0, flight: 'SF--', id: p.id, city: (p.where ?? p.id).split(',')[0], startMs: Date.now(), liftoffMs: 0};
}
function newRound() {
  flight = targetFlight(Date.now(), config, state) ?? fallbackFlight();
  const place = placeById.get(flight.id) ?? state.places[0];
  dock.setPlace(place);
  const decoys = decoyIds(state, place.id);
  g = createRound({target: place.id, decoys, seed: (flight.index * 7919 + (Date.now() & 0xffff)) >>> 0, calm});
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

function onAction(a, ageMs = 0) {
  if (!running || paused) return;
  ac?.resume?.();
  const events = act(g, a, ageMs);
  if (!events.length) { if (a === 'wrap') beep(160, .05, 'sine', .03); return; }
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
    case 'load': float(`+${e.points}${e.combo > 1 ? '  x' + e.combo : ''}`, 'load', .62, .3); beep(990, .06, 'sine'); break;
    case 'wrongload': float(calm ? 'Wrong flag!' : 'Wrong flag! -15', 'bad', .62, .3); beep(140, .25, 'sawtooth', .05); break;
    case 'reject': if (e.right) { float('+5 good catch', 'good', .7, .7); beep(520, .07); } else { float('That one was right!', 'bad', .7, .7); beep(180, .15, 'sawtooth', .04); } break;
    case 'needwrap': float('Tap to wrap first', 'hint', .5, .6); beep(220, .05, 'sine', .03); break;
    case 'fullhold': float('Hold full! +100', 'perfect', .5, .25); beep(1320, .3, 'triangle', .06); break;
    case 'fell': if (!e.wrong && !calm) float('Missed', 'bad', .85, .55); break;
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
  put('time', calm ? 'calm' : fmtLeft(timeLeft(g)), setText);
  put('score', String(g.score), setText);
  const mult = calm ? 1 : comboMultiplier(g.clean);
  put('combo', mult > 1 ? 'x' + mult : '', setText);
  put('holdFill', Math.min(1, g.loaded / rules.holdCap), (el, v) => { el.style.transform = `scaleX(${v})`; });
  put('holdText', `${g.loaded}/${rules.holdCap}`, setText);
  put('hud', klaxon(g), (el, v) => el.classList.toggle('klaxon', v));
}
const fmtLeft = s => { const c = Math.ceil(s); return `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`; };

function start() {
  newRound();
  settle.cancel();
  $('start').hidden = true; $('end').hidden = true; $('hud').hidden = false;
  document.activeElement?.blur?.();
  disarmEnd();
  running = true; paused = false;
  beep(660, .05, 'sine', .02);
}

const settle = createSettleGate({panel: $('end'), button: $('again'), focusEl: $('endScore')});
async function end() {
  running = false;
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
$('again').addEventListener('click', settle.guard(start));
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
attachInput(canvas, onAction, () => running && !paused);
document.addEventListener('visibilitychange', () => { paused = document.hidden; last = performance.now(); });

newRound();
redraw();
let last = performance.now(), lastSec = -1, idleFrames = 0, drawn = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (frozen) { drawFrozen(); return; }
  if (paused) return;
  if (!running && drawn >= 30 && (++idleFrames % 3)) return;
  const ms = now - last, dt = Math.min(.05, ms / 1000);
  last = now;
  if (running && governFrame(gov, ms, now)) { resize(); dock.setSnow(gov.snow); }
  if (running) {
    for (const e of step(g, dt)) handle(e);
    g.speed = beltSpeed(g.t, g.calm);
    if (running) hud();
    if (klaxon(g) && Math.ceil(timeLeft(g)) !== lastKlaxon) {
      lastKlaxon = Math.ceil(timeLeft(g));
      if (lastKlaxon === rules.klaxonSeconds) { beep(520, .25, 'sawtooth', .05); setTimeout(() => beep(390, .3, 'sawtooth', .05), 260); }
      else beep(1200, .03, 'square', .015);
    }
  } else if (!g.over) {
    g.speed = beltSpeed(0, true);
    step(g, dt); if (g.t > 60) newRound();
    for (const p of g.parcels) if (p.state === 'belt' && !p.wrap && Math.abs(p.x) < .1) { p.wrap = 'good'; p.wrappedAt = g.t; }
  }
  dock.update(g, dt, now);
  if (!drawn++) document.body.dataset.ready = '1';
  if (Math.floor(now / 1000) !== lastSec) { lastSec = Math.floor(now / 1000); if (debug) { window.__dock.calls = dock.info().calls; window.__dock.triangles = dock.info().triangles; } }
}
function drawFrozen() {
  dock.update(g, 0, 0);
  document.body.dataset.ready = '1';
}
function startShot({shot: kind, at}) {
  flight = fixedFlight(state.places);
  const place = placeById.get(flight.id) ?? state.places[0];
  dock.setPlace(place);
  const decoys = decoyIds(state, place.id);
  g = playShot({target: place.id, decoys, at});
  showFlight(flight);
  frozen = true; running = false; paused = false;
  $('start').hidden = true;
  if (kind === 'end') end(); else { $('end').hidden = true; $('hud').hidden = false; hud(); }
}
if (shot) startShot(shot);

if (debug) window.__dock = {calls: 0, triangles: 0, get game() { return g; }, get events() { return g?.events ?? []; }, get flight() { return flight; }, dpr: () => gov.dpr};
requestAnimationFrame(frame);
$('loading').remove();
$('play').disabled = false; $('play').textContent = 'Play';