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
  return state.places
    .filter(p => (state.mode === 'all' || p.set === state.mode) && p.id !== targetId && !looksLike(targetId, p.id))
    .map(p => p.id);
}
