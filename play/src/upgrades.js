
const ICONS = {
  extra_belt: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="30" width="40" height="8" rx="4" fill="#3e4a57" stroke="#ffd27a" stroke-width="2"/><rect x="8" y="16" width="12" height="12" rx="2" fill="#d8473f"/><rect x="24" y="16" width="12" height="12" rx="2" fill="#ffd27a"/><path d="M36 9v8M32 13h8" stroke="#5cd7b7" stroke-width="3" stroke-linecap="round"/></svg>',
  slow_belt: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17" fill="#1b2a42" stroke="#5cd7b7" stroke-width="3"/><path d="M24 24l-8-6" stroke="#ffd27a" stroke-width="3" stroke-linecap="round"/><path d="M18 31h12M21 35h6" stroke="#5cd7b7" stroke-width="3" stroke-linecap="round"/></svg>',
  elf_helper: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 24L24 6l12 18z" fill="#2e8b57"/><circle cx="24" cy="6" r="3" fill="#ffd27a"/><rect x="10" y="24" width="28" height="5" rx="2.5" fill="#d8473f"/><path d="M24 32v10M19 37l5 5 5-5" stroke="#ffd27a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  double_wrap: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="18" width="18" height="18" rx="3" fill="#d8473f" stroke="#ffd27a" stroke-width="2"/><path d="M15 18v18M6 27h18" stroke="#ffd27a" stroke-width="2.5"/><rect x="24" y="12" width="18" height="18" rx="3" fill="#5cd7b7" stroke="#f4efe4" stroke-width="2"/><path d="M33 12v18M24 21h18" stroke="#f4efe4" stroke-width="2.5"/></svg>',
  extra_time: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="15" fill="#1b2a42" stroke="#ffd27a" stroke-width="3"/><path d="M24 18v8l6 4" stroke="#f4efe4" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M19 7h10M24 7v4" stroke="#5cd7b7" stroke-width="3" stroke-linecap="round"/></svg>',
  combo_keeper: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 6l15 6v12c0 9-6 15-15 19-9-4-15-10-15-19V12z" fill="#1b2a42" stroke="#5cd7b7" stroke-width="3"/><path d="M17 24l5 5 10-10" stroke="#ffd27a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  rush_magnet: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 10v14a11 11 0 0 0 22 0V10" fill="none" stroke="#d8473f" stroke-width="6" stroke-linecap="butt"/><rect x="10" y="8" width="6" height="7" fill="#f4efe4"/><rect x="32" y="8" width="6" height="7" fill="#f4efe4"/><path d="M24 11l-3 7h4l-2 7" stroke="#ffd27a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  golden_tag: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 22L24 8h14v14L24 36z" fill="#ffd27a" stroke="#f4efe4" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="14" r="2.5" fill="#101a2c"/><polygon points="22,18 23.5,22 27.5,22 24.3,24.5 25.5,28.5 22,26 18.5,28.5 19.7,24.5 16.5,22 20.5,22" fill="#d8473f"/></svg>'
};

export const EXTRA_TIME_CAP = 40;

export const UPGRADES = Object.freeze([
  Object.freeze({
    id: 'extra_belt',
    name: 'Extra Belt',
    effect: '2 more presents a wave',
    icon: ICONS.extra_belt,
    kind: 'beltWaveExtra',
    delta: 2
  }),
  Object.freeze({
    id: 'slow_belt',
    name: 'Slow Belt',
    effect: 'belt 15% slower',
    icon: ICONS.slow_belt,
    kind: 'speedMult',
    factor: 0.85
  }),
  Object.freeze({
    id: 'elf_helper',
    name: 'Elf Helper',
    effect: 'bins 1 wrong present every 4 s',
    icon: ICONS.elf_helper,
    kind: 'elfCount',
    delta: 1,
    intervalSec: 4
  }),
  Object.freeze({
    id: 'double_wrap',
    name: 'Double Wrap',
    effect: 'every 5th counts twice',
    icon: ICONS.double_wrap,
    kind: 'doubleWrap',
    every: 5,
    delta: 1
  }),
  Object.freeze({
    id: 'extra_time',
    name: 'Extra Time',
    effect: '+5 s a round',
    icon: ICONS.extra_time,
    kind: 'roundSec',
    delta: 5,
    cap: EXTRA_TIME_CAP
  }),
  Object.freeze({
    id: 'combo_keeper',
    name: 'Combo Keeper',
    effect: '1 miss keeps your combo',
    icon: ICONS.combo_keeper,
    kind: 'comboSaves',
    delta: 1
  }),
  Object.freeze({
    id: 'rush_magnet',
    name: 'Rush Magnet',
    effect: 'rush presents twice as often',
    icon: ICONS.rush_magnet,
    kind: 'rushRateMult',
    factor: 2
  }),
  Object.freeze({
    id: 'golden_tag',
    name: 'Golden Tag',
    effect: '1 gold present worth 5',
    icon: ICONS.golden_tag,
    kind: 'goldenPerRound',
    delta: 1,
    value: 5
  })
]);

export const UPGRADE_BY_ID = new Map(UPGRADES.map(u => [u.id, u]));

export function baseRuleMods(base = {}) {
  const sec = base.roundSec ?? base.roundSeconds ?? 30;
  return {
    roundSec: sec,
    roundSeconds: sec,
    speedMult: base.speedMult ?? 1,
    beltWaveExtra: base.beltWaveExtra ?? 0,
    elfCount: base.elfCount ?? 0,
    elfInterval: base.elfInterval ?? 4,
    doubleWrapStacks: base.doubleWrapStacks ?? 0,
    doubleWrapEvery: base.doubleWrapEvery ?? 5,
    comboSaves: base.comboSaves ?? 0,
    rushRateMult: base.rushRateMult ?? 1,
    rushEvery: base.rushEvery ?? 8,
    goldenPerRound: base.goldenPerRound ?? 0
  };
}

export function applyUpgrade(r, upgradeOrId) {
  const u = typeof upgradeOrId === 'string' ? UPGRADE_BY_ID.get(upgradeOrId) : upgradeOrId;
  const out = {...baseRuleMods(r), ...r};
  if (!u) return out;
  switch (u.id) {
    case 'extra_belt':
      out.beltWaveExtra = (out.beltWaveExtra ?? 0) + (u.delta ?? 2);
      break;
    case 'slow_belt':
      out.speedMult = +((out.speedMult ?? 1) * (u.factor ?? 0.85)).toFixed(6);
      break;
    case 'elf_helper':
      out.elfCount = (out.elfCount ?? 0) + (u.delta ?? 1);
      out.elfInterval = u.intervalSec ?? 4;
      break;
    case 'double_wrap':
      out.doubleWrapStacks = (out.doubleWrapStacks ?? 0) + (u.delta ?? 1);
      out.doubleWrapEvery = u.every ?? 5;
      break;
    case 'extra_time': {
      const cap = u.cap ?? EXTRA_TIME_CAP;
      const next = Math.min(cap, (out.roundSec ?? out.roundSeconds ?? 30) + (u.delta ?? 5));
      out.roundSec = next;
      out.roundSeconds = next;
      break;
    }
    case 'combo_keeper':
      out.comboSaves = (out.comboSaves ?? 0) + (u.delta ?? 1);
      break;
    case 'rush_magnet':
      out.rushRateMult = (out.rushRateMult ?? 1) * (u.factor ?? 2);
      out.rushEvery = Math.max(1, (out.rushEvery ?? 8) / (u.factor ?? 2));
      break;
    case 'golden_tag':
      out.goldenPerRound = (out.goldenPerRound ?? 0) + (u.delta ?? 1);
      break;
  }
  return out;
}

export function applyUpgrades(baseRules, picked = []) {
  let out = {...baseRuleMods(baseRules), ...baseRules};
  for (const item of picked) out = applyUpgrade(out, item);
  return out;
}

export const apply = applyUpgrades;

function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function offerUpgrades(seed, round = 1, count = 3) {
  const mix = (Math.imul(seed >>> 0 || 1, 2654435761) ^ Math.imul(round >>> 0 || 1, 2246822519)) >>> 0 || 1;
  const rnd = seededRandom(mix);
  const pool = UPGRADES.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
  }
  return pool.slice(0, Math.min(count, pool.length));
}
