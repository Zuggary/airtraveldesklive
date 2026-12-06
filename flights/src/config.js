import {defaultEffects,validEffects} from './fx/options.js';
export const looks = ['cinematic', 'miniature', 'painted', 'poster'];
export const qualities = ['low', 'mid', 'high'];
export const treePalettes = {
  festival: ['#ffb555', '#ee493b', '#5cd7b7', '#f9d668'],
  candle: ['#ffe3a1', '#ff9653', '#ffd098', '#fff0ba'],
  glacier: ['#91e6ed', '#9baff7', '#e0ffff', '#7fc2ff']
};
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const vector = x => Array.isArray(x) && x.length === 3 && [x[0],x[1],x[2]].every(Number.isFinite);
export function dateKey(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === s;
}
export function timestamp(s) {
  return typeof s === 'string' && dateKey(s.slice(0,10)) &&
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s) &&
    Number.isFinite(Date.parse(s));
}
export function validChange(entry) {
  if (!object(entry)) return false;
  const v = entry.value;
  switch (entry.type) {
    case 'parcels': return Number.isInteger(v) && range(v,0,40);
    case 'treeLights': return typeof v === 'string' && Object.hasOwn(treePalettes,v);
    case 'snow': return range(v,0.2,2);
    case 'banner': return typeof v === 'string' && [...v].length <= 40 && !/[\r\n]/.test(v);
    case 'aurora': return object(v) && range(v.strength,0,2) && Array.isArray(v.colors) &&
      v.colors.length === 2 && v.colors.every(c => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c));
    default: return false;
  }
}
export function validateDaily(data) {
  const entries = {}, warnings = [];
  if (!object(data)) return {ok:false, entries, warnings:['Expected a date map']};
  for (const [key, change] of Object.entries(data)) {
    if (dateKey(key) && validChange(change)) entries[key] = change;
    else warnings.push('Ignored invalid daily change for ' + key);
  }
  return {ok:!warnings.length, entries, warnings};
}
const line = value => typeof value === 'string' && !!value.trim() && !/[\r\n]/.test(value);
function localPath(value) {
  if (!line(value) || value !== value.trim() || /[\\:\x00-\x1f]/.test(value) || value.startsWith('//')) return false;
  return !value.split(/[?#]/)[0].split('/').includes('..') && !/^[?#]/.test(value);
}
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const positive = value => Number.isFinite(value) && value > 0;
function assetPath(value) {
  if (!localPath(value) || /[%?#]/.test(value)) return false;
  const [root,...parts] = value.replace(/^\.\//,'').split('/');
  return root === 'assets' && parts.length > 0 && parts.every(part => part && !part.startsWith('.'));
}
export function validModel(entry) {
  return object(entry) && assetPath(entry.file) && vector(entry.position) &&
    Number.isFinite(entry.rotationY) && positive(entry.fitHeight) &&
    typeof entry.vertexColors === 'boolean' && (entry.tint === null || hex(entry.tint));
}
export function validAircraft(entry) {
  return object(entry) && line(entry.id) && assetPath(entry.file) && line(entry.credit) &&
    Number.isSafeInteger(entry.passes) && entry.passes > 0 && positive(entry.scale) &&
    object(entry.paint) && hex(entry.paint.body) && hex(entry.paint.accent);
}
// Build 2 path-only slots retain their original authored scale and origin.
function legacySlot(slots,entry) {
  return slots.placed === undefined && assetPath(entry);
}
export function sceneAssets(s) {
  const warnings = [], models = {hangar:null,sleigh:null,placed:[]};
  const ignore = key => warnings.push('Ignored invalid ' + key);
  function list(value,key,valid) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) { ignore(key); return []; }
    return value.filter((entry,i) => {
      if (valid(entry)) return true;
      ignore(key + '[' + i + ']');
      return false;
    });
  }
  if (object(s.models)) {
    for (const key of ['hangar','sleigh']) {
      const entry = s.models[key];
      if (entry == null) continue;
      if (validModel(entry) || legacySlot(s.models,entry)) models[key] = entry;
      else ignore('models.' + key);
    }
    models.placed = list(s.models.placed,'models.placed',validModel);
  } else if (s.models !== undefined) ignore('models');
  return {models,aircraft:list(s.aircraft,'aircraft',validAircraft),warnings};
}
export function sceneDefaults(s,assets=sceneAssets(s)) {
  return {...s, effects:{...defaultEffects,...s.effects}, hangarSign:s.hangarSign ?? 'NORTH POLE AIR MAIL',
    sky:{file:null,pollSeconds:60,northYawDeg:0,...s.sky},
    models:assets.models, aircraft:assets.aircraft, panel:{src:'/globe/index.html',...s.panel}};
}
function validSkyConfig(sky) {
  return sky === undefined || (object(sky) &&
    (sky.file == null || (localPath(sky.file) && !/[%?#]/.test(sky.file))) &&
    (sky.pollSeconds === undefined || (positive(sky.pollSeconds) && sky.pollSeconds * 1000 <= 2147483647)) &&
    (sky.northYawDeg === undefined || Number.isFinite(sky.northYawDeg)));
}
function validSettings(s) {
  return object(s) && validSkyConfig(s.sky) && (s.effects === undefined || validEffects(s.effects)) && range(s.loopSeconds,0.001,86400) && timestamp(s.targetTime) &&
    looks.includes(s.look) && qualities.includes(s.quality) && object(s.camera) &&
    [s.camera.position,s.camera.target,s.camera.drift].every(vector) && range(s.camera.fov,15,100) &&
    (s.brand === undefined || (object(s.brand) && line(s.brand.title) && line(s.brand.subtitle))) &&
    (s.hangarSign === undefined || line(s.hangarSign)) &&
    (s.fictionLabels === undefined || (Array.isArray(s.fictionLabels) && s.fictionLabels.every(line))) &&
    object(s.panel) && (s.panel.src === undefined || localPath(s.panel.src)) && typeof s.panel.visible === 'boolean' && range(s.panel.height,0.05,0.95);
}
export function validateScene(s) {
  return validSettings(s) && sceneAssets(s).warnings.length === 0;
}
export function localDate(d) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
export async function readJSON(path) {
  const response = await fetch(path,{cache:'no-store'});
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  return response.json();
}
export async function loadScene() {
  const scene = await readJSON('./config/scene.json');
  if (!validSettings(scene)) throw new Error('Invalid scene.json');
  const assets = sceneAssets(scene);
  assets.warnings.forEach(message => console.warn(message));
  return sceneDefaults(scene,assets);
}
export async function loadDaily() {
  return validateDaily(await readJSON('./config/daily.json'));
}
