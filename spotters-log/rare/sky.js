// Decorative masthead illustration. All geometry is local to the artwork.
(() => {
  const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join('');
  const ticks = repeat(120, i => {
    const major = i % 5 === 0;
    return `<path transform="rotate(${i * 3})" d="M0 -226v${major ? 13 : 6}" stroke="${major ? '#446684' : '#2b4863'}"/>`;
  });
  const windows = [[84, 10], [158, 8], [223, 12], [317, 12], [415, 6]].map(([x, n]) =>
    repeat(n, i => `<rect x="${x + i * 6.45}" y="-14" width="3.55" height="5.4" rx="1.5"/>`)).join('');
  const doors = [69, 147, 211, 305, 403, 461].map(x =>
    `<g transform="translate(${x} -18)"><rect width="7.6" height="16" rx="2" fill="none" stroke="#778fa4" stroke-width=".85"/><rect x="2" y="4" width="3.5" height="3.6" rx="1" fill="#23394f"/><path d="M4 11h2" stroke="#6e8598"/></g>`
  ).join('');
  const turbine = repeat(22, i =>
    `<path d="M2 -3Q9 -10 4 -21L0 -21Q7 -9 0 -3Z" transform="rotate(${i * 360 / 22})"/>`);
  document.getElementById('sky').innerHTML = `
  <svg viewBox="0 0 760 330" fill="none" focusable="false">
    <defs>
      <pattern id="mesh" width="46" height="46" patternUnits="userSpaceOnUse">
        <path d="M0 46V0H46" stroke="#253c51" stroke-width="1.1"/>
        <path d="M0 4V0H4M42 0H46V4M0 42V46H4M42 46H46V42" stroke="#39536a"/>
      </pattern>
      <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#f7fafc"/><stop offset=".29" stop-color="#e2ecf5"/>
        <stop offset=".48" stop-color="#c4d4e5"/><stop offset=".68" stop-color="#93acc4"/>
        <stop offset=".9" stop-color="#516e8b"/><stop offset="1" stop-color="#364d66"/>
      </linearGradient>
      <linearGradient id="wing" x1="0" y1="0" x2=".28" y2=".9">
        <stop stop-color="#344d69"/><stop offset=".5" stop-color="#7c99b3"/>
        <stop offset="1" stop-color="#c0d2e2"/>
      </linearGradient>
      <g id="engine">
        <path d="M-73 -12L-47 -14V16L-69 9Q-74 6 -73 -12" fill="#263d56" stroke="#7590a6"/>
        <path d="M-88 -5H-64V4H-77Z" fill="#8aa2b8"/>
        <path d="M-68 -14L-13 -24L0 -24V24L-48 19L-64 11Q-69 6 -68 -14" fill="url(#hull)"/>
        <path d="M-62 -14L-22 -20Q-30 -2 -22 21L-46 18L-62 11Q-69 3 -62 -14" fill="#375576" opacity=".58"/>
        <path d="M-63 -14L-48 -17Q-52 0 -46 18L-59 12Q-67 2 -63 -14" fill="#213c58"/>
        <path d="M-66 -9L-59 -12Q-62 -2 -57 12L-63 11Z" fill="#f8b933"/>
        <path d="M-39 -16L-11 -21L-14 -16L-44 -12Z" fill="#dae6f0"/>
        <ellipse rx="15.5" ry="24.3" fill="url(#hull)" stroke="#e5eef6" stroke-width="1.2"/>
        <ellipse rx="12.3" ry="21" fill="#061324"/>
        <g transform="scale(.56 .96)" fill="#30455c">${turbine}</g>
        <ellipse cx="-2" rx="3" ry="5" fill="#91a5b7"/>
        <ellipse cx="-3" rx="1.3" ry="2.6" fill="#ebf3fa"/>
      </g>
    </defs>

    <path d="M-64 0H890V350H-64Z" fill="url(#mesh)"/>
    <g transform="translate(414 168)" stroke="#355471">
      <circle r="305" stroke-dasharray="3 7"/><circle r="227"/>
      <circle r="198" stroke-dasharray="4 8"/><circle r="136"/>
      <circle r="82" stroke-dasharray="2 5"/>
      <path d="M-339 0H334M0 -280V250M-244 244L244 -244M-244 -244L244 244" opacity=".58"/>
      ${ticks}
      <path d="M-246 0h37M209 0h37" stroke="#99b8ce" stroke-width="1.5"/>
    </g>
    <g stroke="#80a2bc" stroke-width="1.6">
      <path d="M95 92h14m-7 -7v14M680 230h14m-7 -7v14M277 45h12m-6 -6v12M537 267h12m-6 -6v12"/>
    </g>
    <path d="M-43 289C127 315 131 224 275 179S586 219 826 23" stroke="#f7bd4a" stroke-width="1.8" stroke-dasharray="6 7"/>
    <g fill="#ffca56">
      <circle cx="105" cy="272.44" r="4"/><circle cx="105" cy="272.44" r="10" fill="none" stroke="#fec154"/>
      <circle cx="698" cy="106.48" r="4"/><circle cx="698" cy="106.48" r="10" fill="none" stroke="#fec154"/>
    </g>
    <g transform="translate(130 207) rotate(-13)" stroke-linejoin="round">
      <!-- Far wing and stabilizer -->
      <path fill="#7996b2" d="M212 -20L129 -71L103 -89L112 -91L148 -75L310 -20Z"/>
      <path fill="#b2c8dc" d="M126 -78L146 -78L315 -20H296Z"/>
      <path fill="#f5b93d" d="M126 -78L101 -93H110L146 -78Z"/>
      <path fill="#7690ab" d="M43 -11L13 -45H26L101 -11Z"/>
      <path fill="#44607c" d="M332 12L400 13L390 35L362 34Z"/>
      <use href="#engine" transform="translate(393 32) scale(.69)"/>

      <!-- Fin -->
      <path d="M6 -7L-29 -94Q-30 -98 -23 -98H-6Q0 -98 6 -91L74 -32L114 -21L71 1Z" fill="#fabc33"/>
      <path d="M-25 -90L-2 -25L17 -20L-17 -92Z" fill="#ffcf5c"/>
      <path d="M-1 -16L38 -56L49 -46L25 -22L56 -40L65 -31L49 -12Z" fill="#192f49"/>
      <path d="M-2 -96L71 -33L101 -23L64 -24L16 -73Z" fill="#ffe094"/>
      <path d="M5 -8L-25 -87" stroke="#ae7d30" stroke-width=".9"/>

      <!-- Fuselage and cockpit -->
      <path d="M-16 -8Q-10 -15 13 -16L87 -26Q101 -28 130 -28H447Q483 -28 502 -10L524 -1Q540 7 522 15Q500 27 454 28H165Q121 28 94 21L22 4Q-14 -1 -16 -8Z" fill="url(#hull)" stroke="#cae0f2" stroke-width=".75"/>
      <path d="M51 -16Q93 -27 138 -27H448Q476 -27 490 -18Q467 -23 439 -23H103Z" fill="#fff"/>
      <path d="M33 0L436 10Q502 11 532 6Q523 24 460 25L158 26L102 20Z" fill="#6887a4" opacity=".5"/>
      <path d="M26 -3L444 0Q496 1 528 3Q480 5 445 5L70 3Z" fill="#f9b832"/>
      <path d="M58 3L438 6L505 5L438 9L81 6Z" fill="#2b465f"/>
      <path d="M-10 -6L23 -10L79 1L35 -1Z" fill="#405c74"/>
      <g fill="#142c43">${windows}</g>${doors}
      <path d="M477 -16H483L486 -10H478ZM485 -16H490L497 -10H488ZM493 -15L500 -10L508 -7H500Z" fill="#0a2035"/>
      <path d="M476 -17H492L503 -9" stroke="#fff" stroke-width="1.2"/>
      <path d="M439 18H464V24H439ZM344 17H365V24H344ZM120 11H143V21H120Z" stroke="#364c67" opacity=".65"/>
      <path d="M160 -28L157 -34H162L166 -28M383 -28L381 -32H385L388 -28" fill="#bdcedd"/>

      <!-- Near stabilizer, wing, flap fairings and nacelles -->
      <path d="M59 -6L22 -6L-55 13L-41 15L66 -1Z" fill="#b2c9dc"/>
      <path d="M-41 15L66 -1L29 7Z" fill="#38546c"/>
      <path d="M137 19L227 42L328 32L345 10Z" fill="#324e69" opacity=".8"/>
      <path d="M327 9L270 11L158 22L48 69L3 75L19 83L100 79L286 35Z" fill="url(#wing)"/>
      <path d="M158 22L271 13L70 73L21 79L48 69Z" fill="#5a7998"/>
      <path d="M327 9L299 24L100 79L17 83L103 74Z" fill="#d2e0eb"/>
      <path d="M299 24L102 80L18 84L100 81L293 32Z" fill="#55738e"/>
      <path d="M137 33L203 27L88 65L51 69M121 41L164 36M90 54L127 52M176 33L152 41L180 53M100 54L124 69" stroke="#304c67"/>
      <path d="M72 61L112 51L80 67L53 68ZM119 41L150 36L131 46L92 51Z" fill="#29455d"/>
      <path d="M25 83L-6 74L-22 58L-17 57L8 68L52 69L24 76Z" fill="#ffc03c"/>
      <path d="M23 81L-14 64L-6 74L20 84Z" fill="#ca862a"/>
      <path d="M126 66L182 53L190 77L152 73ZM217 44L275 30L307 58L253 64Z" fill="#365472"/>
      <use href="#engine" transform="translate(185 78) scale(.9)"/>
      <use href="#engine" transform="translate(299 59)"/>
    </g>
  </svg>`;
})();
