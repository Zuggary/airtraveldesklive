// Elf crew count: a pure function of (country, time, target). No I/O, no clock, no Intl, no float sums:
// the ramp is exact BigInt arithmetic, so the total never goes down and every machine gives the same integer.
export const TARGET = 10000;                       // the one place the default target lives
export const START_MS = Date.UTC(2026, 11, 1);     // ramp is 0 here (1 Dec 00:00 UTC)

// 24 Dec 23:59 local, main zone of each country. Fixed December offsets (minutes east of UTC), so the
// result does not depend on the machine's tz database. A test checks these against Intl.
export const COUNTRY_ZONE = {
  NZ:['Pacific/Auckland',780], FJ:['Pacific/Fiji',720], AU:['Australia/Sydney',660], JP:['Asia/Tokyo',540],
  KR:['Asia/Seoul',540], CN:['Asia/Shanghai',480], PH:['Asia/Manila',480], SG:['Asia/Singapore',480],
  ID:['Asia/Jakarta',420], TH:['Asia/Bangkok',420], BD:['Asia/Dhaka',360], NP:['Asia/Kathmandu',345],
  IN:['Asia/Kolkata',330], PK:['Asia/Karachi',300], AE:['Asia/Dubai',240], KE:['Africa/Nairobi',180],
  TR:['Europe/Istanbul',180], EG:['Africa/Cairo',120], ZA:['Africa/Johannesburg',120], NG:['Africa/Lagos',60],
  IT:['Europe/Rome',60], FR:['Europe/Paris',60], GB:['Europe/London',0], IS:['Atlantic/Reykjavik',0],
  BR:['America/Sao_Paulo',-180], AR:['America/Argentina/Buenos_Aires',-180], PE:['America/Lima',-300],
  CO:['America/Bogota',-300], MX:['America/Mexico_City',-360], CA:['America/Toronto',-300], US:['America/New_York',-300],
  FI:['Europe/Helsinki',120]
};

export function deadlineMs(cc) {
  const z = COUNTRY_ZONE[cc];
  return z ? Date.UTC(2026, 11, 24, 23, 59) - z[1] * 60000 : null;
}

const HOUR = 3600000;
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mix(x) { x ^= x >>> 16; x = Math.imul(x, 0x45d9f3b); x ^= x >>> 16; x = Math.imul(x, 0x45d9f3b); x ^= x >>> 16; return x >>> 0; }
// Pace weight for one hour: integer 970..1030 (+-3 %), seeded by country and hour.
export const hourWeight = (cc, h) => 970 + mix((hash(cc) ^ Math.imul(h + 1, 0x9e3779b1)) >>> 0) % 61;

// Smooth step as an exact integer: S(tn) = tn^2 (3D - 2 tn), scaled by D^3.
const S = (tn, D) => tn * tn * (3n * D - 2n * tn);

const cache = new Map();
function table(cc) {
  let t = cache.get(cc);
  if (t) return t;
  const Dn = deadlineMs(cc) - START_MS, D = BigInt(Dn), n = Math.ceil(Dn / HOUR), prefix = [0n];
  for (let h = 0; h < n; h++) {
    const a = BigInt(h * HOUR), b = BigInt(Math.min((h + 1) * HOUR, Dn));
    prefix.push(prefix[h] + BigInt(hourWeight(cc, h)) * (S(b, D) - S(a, D)));
  }
  t = {Dn, D, prefix};
  cache.set(cc, t);
  return t;
}

export function elves(cc, tMs, target = TARGET) {
  const goal = Math.max(0, Math.trunc(target));
  if (deadlineMs(cc) === null) return 0;
  const {Dn, D, prefix} = table(cc);
  const tn = Math.floor(tMs - START_MS);
  if (!(tn > 0)) return 0;
  if (tn >= Dn) return goal;
  const h = Math.floor(tn / HOUR), a = BigInt(h * HOUR);
  const F = prefix[h] + BigInt(hourWeight(cc, h)) * (S(BigInt(tn), D) - S(a, D));
  return Number(BigInt(goal) * F / prefix[prefix.length - 1]);
}
