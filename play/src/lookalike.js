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
  const set = target?.set ?? (state.mode === 'all' ? null : state.mode);
  return state.places
    .filter(p => (set == null || p.set === set) && p.id !== targetId && !looksLike(targetId, p.id))
    .map(p => p.id);
}
