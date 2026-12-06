export const perfRules = {maxDpr: 1.5, lowDpr: 1, slowMs: 18, slowForMs: 2000, slowShare: .5, hitchMs: 100};

export function createGovernor(deviceDpr = 1) {
  return {dpr: Math.min(deviceDpr, perfRules.maxDpr), lowered: false, snow: 1, winStart: null, frames: 0, slow: 0, sum: 0};
}

export function governFrame(gov, frameMs, nowMs) {
  if (gov.lowered) return false;
  if (frameMs > perfRules.hitchMs) return false;
  if (gov.winStart === null) gov.winStart = nowMs;
  gov.frames++; gov.sum += frameMs;
  if (frameMs > perfRules.slowMs) gov.slow++;
  if (nowMs - gov.winStart < perfRules.slowForMs) return false;
  const slow = gov.slow / gov.frames >= perfRules.slowShare || gov.sum / gov.frames > perfRules.slowMs;
  gov.winStart = nowMs; gov.frames = gov.slow = gov.sum = 0;
  if (!slow) return false;
  gov.lowered = true;
  gov.dpr = Math.min(gov.dpr, perfRules.lowDpr);
  gov.snow = .4;
  return true;
}

export function setDeviceDpr(gov, deviceDpr = 1) {
  gov.dpr = Math.min(deviceDpr, gov.lowered ? perfRules.lowDpr : perfRules.maxDpr);
}
