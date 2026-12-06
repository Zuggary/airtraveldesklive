// Place id -> ISO country code, from the game's destinations.json 'where' text. Pure, no I/O.
const NAMES = {
  'New Zealand':'NZ', Fiji:'FJ', Australia:'AU', Japan:'JP', 'South Korea':'KR', China:'CN', Philippines:'PH',
  Singapore:'SG', Indonesia:'ID', Thailand:'TH', Bangladesh:'BD', Nepal:'NP', India:'IN', Pakistan:'PK', UAE:'AE',
  Kenya:'KE', Turkey:'TR', Egypt:'EG', 'South Africa':'ZA', Nigeria:'NG', Italy:'IT', France:'FR', UK:'GB',
  Iceland:'IS', Brazil:'BR', Argentina:'AR', Peru:'PE', Colombia:'CO', Mexico:'MX', Canada:'CA', USA:'US'
};
export function ccOfPlace(place) {
  const where = String(place?.where ?? '').trim();
  const last = where.includes(',') ? where.slice(where.lastIndexOf(',') + 1).trim() : where;
  return NAMES[last] ?? null;
}
export const allCountryCodes = () => [...new Set(Object.values(NAMES))];
