import {placeShortName} from './tagatlas.js';
const plural = n => `${n} present${n === 1 ? '' : 's'}`;
const where = (f, place) => place ? (place.where ?? f.city) : f.city;

export function goalLine(f) {
  if (!f?.flight) return 'Wrap presents and load them onto the next flight before wheels-up.';
  return `Wrap presents and load them onto ${f.flight} to ${f.city} before wheels-up.`;
}

export function endLine(s, f, place, clock, moved = false) {
  if (s.flights?.length === 2) {
    const [f1, f2] = s.flights;
    const n1 = `${f1.flight} to ${f1.city}`, n2 = `${f2.flight} to ${f2.city}`;
    return `You loaded ${plural(f1.loaded)} onto ${n1} and ${plural(f2.loaded)} onto ${n2}.`;
  }
  if (moved) {
    const to = f ? `, ${f.flight} to ${where(f, place)}` : '';
    return `Your ${plural(s.loaded)} ${s.loaded === 1 ? 'is' : 'are'} booked on the next flight${to}.`;
  }
  const at = f.liftoffMs && clock ? ` at ${clock} your time` : '';
  return `Your ${plural(s.loaded)} ${s.loaded === 1 ? 'flies' : 'fly'} on ${f.flight} to ${where(f, place)}${at}.`;
}
export function shareLine(s, f, shareUrl) {
  if (s.flights?.length === 2) {
    const [f1, f2] = s.flights;
    return `I loaded ${plural(f1.loaded)} onto ${f1.flight} to ${f1.city} and ${plural(f2.loaded)} onto ${f2.flight} to ${f2.city} at the North Pole Loading Dock (score ${s.score}). ${shareUrl}`;
  }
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

export const fmtLeft = s => {
  const c = Math.ceil(s);
  return `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`;
};
export function clockLabel(g, leftSeconds) {
  if (g?.tutorial) return 'Practice';
  if (g?.calm) return 'calm';
  return fmtLeft(leftSeconds);
}
export function holdLabel(g, holdCap) {
  if (g?.tutorial) return 'Practice: no points yet';
  const count = Math.max(0, (g?.loaded ?? 0) - (g?.wheelsUpDone ? (g.flight1Loaded ?? 0) : 0));
  if (count >= holdCap) return `Plane hold full! ${holdCap}/${holdCap}`;
  return `Plane hold ${count}/${holdCap}`;
}

export function tutorialCue(step, f, wrongFlag = null, wrongName = null) {
  const flightNo = f?.flight ?? 'SF--';
  const city = f?.city ?? 'next stop';
  const rightFlag = f?.id ?? null;
  if (step === 'wrap') {
    const text = `Presents for ${city} go on ${flightNo}. TAP to wrap.`;
    return {
      icon: 'cue-wrap',
      parts: [{flag: rightFlag, name: city}, {text}],
      sub: '',
      srText: text,
      key: 'Key: Space',
      highlightBin: false
    };
  }
  if (step === 'load') {
    const text = `SWIPE UP to load it on ${flightNo}`;
    const sub = "Fill the plane's hold: 40 presents.";
    return {
      icon: 'cue-load',
      parts: [{flag: rightFlag, name: city}, {text}],
      sub,
      srText: `${text}. ${sub}`,
      key: 'Key: Up arrow',
      highlightBin: false
    };
  }
  if (step === 'reject') {
    const wName = wrongName ?? placeShortName(wrongFlag);
    const srLead = wName ? `${wName} is not ${city}` : 'Wrong flag';
    return {
      icon: 'cue-reject',
      parts: [{flag: wrongFlag, name: wName}, {text: 'is not'}, {flag: rightFlag, name: city}, {text: '. No need to wrap: SWIPE DOWN to the bin.'}],
      sub: '',
      srText: `${srLead}. No need to wrap: SWIPE DOWN to the bin.`,
      key: 'Key: Down arrow',
      highlightBin: true
    };
  }
  return null;
}

export function tutorialFloat(action, f) {
  if (action === 'wrap') return 'Wrapped!';
  if (action === 'load') return `Loaded on ${f?.flight ?? 'flight'}!`;
  if (action === 'reject') return 'Good catch!';
  return '';
}

export function tutorialGoText(g) {
  return g?.calm ? 'Practice done!\nGo!' : 'Practice done!\nGo! 2:30 on the clock';
}
