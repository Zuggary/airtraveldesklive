// Place id -> ISO country code, from the game's destinations.json 'where' text. Pure, no I/O.
const NAMES = {
  'New Zealand':'NZ', Fiji:'FJ', Australia:'AU', Japan:'JP', 'South Korea':'KR', China:'CN', Philippines:'PH',
  Singapore:'SG', Indonesia:'ID', Thailand:'TH', Bangladesh:'BD', Nepal:'NP', India:'IN', Pakistan:'PK', UAE:'AE',
  Kenya:'KE', Turkey:'TR', Egypt:'EG', 'South Africa':'ZA', Nigeria:'NG', Italy:'IT', France:'FR', UK:'GB',
  Iceland:'IS', Brazil:'BR', Argentina:'AR', Peru:'PE', Colombia:'CO', Mexico:'MX', Canada:'CA', USA:'US',
  Finland:'FI'   // Rovaniemi (usa-heavy, AN850 v1.2)
};
// usa-heavy city places read 'City, State' (e.g. 'Atlanta, Georgia'), not 'State, USA': a US state name means US.
const US_STATES = new Set(['Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut','Delaware','Florida',
  'Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts',
  'Michigan','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Jersey','New Mexico',
  'New York','North Carolina','North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina',
  'South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia','Wisconsin','Wyoming']);
export function ccOfPlace(place) {
  const where = String(place?.where ?? '').trim();
  const last = where.includes(',') ? where.slice(where.lastIndexOf(',') + 1).trim() : where;
  return NAMES[last] ?? (US_STATES.has(last) ? 'US' : null);
}
export const allCountryCodes = () => [...new Set(Object.values(NAMES))];
