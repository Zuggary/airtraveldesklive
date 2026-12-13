// Elf drops for quiet hours. These are NOT players: every one is named "Elf ..." and marked seed=true, and none is ever
// added to the player tally. Off unless the project variable SEED_DROPS is "1".
export const ELVES = ['Elf Pepper', 'Elf Jingle', 'Elf Tinsel', 'Elf Cocoa', 'Elf Mittens', 'Elf Juniper', 'Elf Sprout',
  'Elf Biscuit', 'Elf Sparkle', 'Elf Clover', 'Elf Nutmeg', 'Elf Pudding'];
export const MIN_GAP_MS = 4 * 60000, MAX_GAP_MS = 9 * 60000, REAL_HOLD_MS = 5 * 60000, REAL_WINDOW_MS = 30 * 60000, REAL_STOP = 4;
export const MIN_PACKAGES = 4, MAX_PACKAGES = 18;

// rand() in [0, 1). last = newest row of any kind, lastReal = newest player row (both ms or null), real30 = player rows in 30 min.
// The gap after a row is drawn from that row's id, so every poller agrees and the gaps are uneven.
export function seedDue(nowMs, {lastMs, lastId, lastRealMs, real30}) {
  if (real30 >= REAL_STOP) return false;
  if (lastRealMs != null && nowMs - lastRealMs < REAL_HOLD_MS) return false;
  if (lastMs == null) return true;
  const frac = ((Math.imul((lastId ?? 0) + 1, 0x9e3779b1) >>> 0) % 1000) / 1000;
  return nowMs - lastMs >= MIN_GAP_MS + frac * (MAX_GAP_MS - MIN_GAP_MS);
}

export function seedRow(flights, rand = Math.random) {
  const pick = list => list[Math.floor(rand() * list.length)];
  const f = pick(flights);
  return {name: pick(ELVES), packages: MIN_PACKAGES + Math.floor(rand() * (MAX_PACKAGES - MIN_PACKAGES + 1)), flight: f.flight, place: f.id};
}
