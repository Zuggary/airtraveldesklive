const plural = n => `${n} present${n === 1 ? '' : 's'}`;
const where = (f, place) => place ? (place.where ?? f.city) : f.city;

export function endLine(s, f, place, clock, moved = false) {
  if (moved) {
    const to = f ? `, ${f.flight} to ${where(f, place)}` : '';
    return `Your ${plural(s.loaded)} ${s.loaded === 1 ? 'is' : 'are'} booked on the next flight${to}.`;
  }
  const at = f.liftoffMs && clock ? ` at ${clock} your time` : '';
  return `Your ${plural(s.loaded)} ${s.loaded === 1 ? 'flies' : 'fly'} on ${f.flight} to ${where(f, place)}${at}.`;
}
export function shareLine(s, f, shareUrl) {
  const on = f ? ` onto ${f.flight} to ${f.city}` : '';
  return `I loaded ${plural(s.loaded)}${on} at the North Pole Loading Dock (score ${s.score}). ${shareUrl}`;
}
export const missedLine = n => n > 0 ? `${plural(n)} ${n === 1 ? 'was' : 'were'} still on the belt when the door closed.` : '';
export function bestLine({calm, frozen, best, isNew}) {
  if (calm) return 'calm mode: no score kept';
  if (frozen) return '';
  if (isNew) return 'new best!';
  return best > 0 ? `best ${best}` : '';
}
