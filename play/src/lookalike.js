import {flagIdFor} from './flagid.js';

export const NAMED_PAIRS = [['rome', 'mexico-city']];
export const LOOKALIKE_PAIRS = [
  ...NAMED_PAIRS,
  ['idaho', 'north-dakota'], ['idaho', 'maine'], ['maine', 'north-dakota'], ['kansas', 'vermont'], ['auckland', 'sydney']
];
export const LOOKALIKE_MAX_RMS = 24;

const alike = new Map();
for (const [a, b] of LOOKALIKE_PAIRS) {
  if (!alike.has(a)) alike.set(a, new Set());
  if (!alike.has(b)) alike.set(b, new Set());
  alike.get(a).add(b); alike.get(b).add(a);
}
export const looksLike = (a, b) => alike.get(a)?.has(b) === true;

export function decoyIds(state, targetId) {
  const target = state.places.find(p => p.id === targetId);
  const set = target?.set ?? (state.mode === 'all' || state.mode === 'usa-heavy' ? null : state.mode);
  const targetIsUsa = target?.set === 'usa';
  const targetIsCity = Boolean(target?.only);
  const targetFlag = flagIdFor(target ?? targetId);
  return state.places
    .filter(p => {
      if (set != null && p.set !== set) return false;
      if (targetIsUsa && Boolean(p.only) !== targetIsCity) return false;
      if (p.id === targetId) return false;
      const pFlag = flagIdFor(p);
      if (pFlag === targetFlag) return false;
      if (looksLike(targetFlag, pFlag)) return false;
      return true;
    })
    .map(p => p.id);
}

export function fallbackDecoy(target, targetFlag = null) {
  const id = typeof target === 'object' ? (target?.id ?? '') : String(target ?? '');
  const fid = targetFlag || flagIdFor(target);
  return (id === 'paris' || fid === 'paris') ? 'tokyo' : 'paris';
}
