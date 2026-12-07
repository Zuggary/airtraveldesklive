export function flagIdFor(place) {
  if (!place) return '';
  if (typeof place === 'string') return place;
  if (place.set === 'usa' && place.only && typeof place.where === 'string') {
    const comma = place.where.indexOf(',');
    if (comma >= 0) {
      const state = place.where
        .slice(comma + 1)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (state) return state;
    }
  }
  return place.id ?? '';
}
