// Today's loaders on the game page. Reads /api/leaders and this device's own count; sends nothing.
const $ = id => document.getElementById(id);
const dock = $('dock'), sheet = $('sheet');
const KEY = 'dock.v3.today', BEST = 'dock.v3.bestDay';
const day = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles'}).format(Date.now());
const num = n => Number(n).toLocaleString('en-US');

function mine() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v?.day === day()) return v;
  } catch {}
  return {day: day(), total: 0, best: 0};
}

function bestDay() {
  try { return Number(localStorage.getItem(BEST)) || 0; } catch { return 0; }
}

let data = {top: [], last: null}, off = false;

function render() {
  const me = mine(), top = Array.isArray(data.top) ? data.top.slice(0, 3) : [], lead = top[0];
  const name = String($('name').value || '').trim().split(/\s+/)[0].replace(/[.,!]+$/, '').toLowerCase();
  const you = 'You today: ' + num(me.total);
  $('todayPill').textContent = lead ? 'Today’s leader: ' + lead.name + ' ' + num(lead.total) + ' · ' + you : you;
  $('todayPill').hidden = off || (!lead && !me.total) || !['', 'ready', undefined].includes(dock.dataset.phase);
  $('leaders').hidden = off;
  $('leaderList').replaceChildren(...top.map(row => {
    const li = document.createElement('li'), who = document.createElement('span'), total = document.createElement('b');
    who.textContent = row.name;
    total.textContent = num(row.total);
    li.classList.toggle('me', row.name.toLowerCase() === name);
    li.append(who, total);
    return li;
  }));
  let hook = 'Add your name to get on the board.';
  if (name) hook = !lead ? 'Be the first on today’s board.'
    : lead.name.toLowerCase() === name ? 'You lead today. Keep loading to stay there.'
    : me.total < lead.total ? 'Load ' + num(lead.total - me.total + 1) + ' more to pass ' + lead.name + '.'
    : 'Beat your best round: ' + num(me.best) + '.';
  $('leaderHook').textContent = hook;
  const last = data.last;
  $('justNow').hidden = !last;
  if (last) $('justNow').textContent = 'Just now: ' + last.name + ' +' + num(last.packages) + ' (' + num(last.total) + ' today)';
  const record = Math.max(bestDay(), me.total);
  $('youToday').textContent = record ? you + ' · Your best day: ' + num(record) : you;
  place();
}

// The flight chip sits at a different height on each screen, so the leader line is put just above wherever it is.
function place() {
  const pill = $('todayPill'), route = $('route');
  if (pill.hidden || !route.offsetTop) return;
  pill.style.top = Math.max(0, route.offsetTop - pill.offsetHeight - 6) + 'px';
}
new ResizeObserver(() => requestAnimationFrame(place)).observe(dock);
new ResizeObserver(() => requestAnimationFrame(place)).observe($('route'));
addEventListener('resize', () => setTimeout(place, 100));

let busy = false;
async function refresh() {
  if (busy || off) return;
  busy = true;
  try {
    const r = await fetch('/api/leaders', {credentials: 'omit', mode: 'same-origin', redirect: 'error'});
    const d = r.ok ? await r.json() : null;
    if (d?.off) off = true;
    else if (Array.isArray(d?.top)) data = d;
  } catch {}
  busy = false;
  render();
}

let was = dock.dataset.phase;
new MutationObserver(() => {
  const phase = dock.dataset.phase;
  if (phase === was) return;
  was = phase;
  if (phase === 'ended') {
    const n = Number($('loaded').textContent) || 0, me = mine();
    if (n) {
      me.total += n;
      me.best = Math.max(me.best, n);
      try {
        localStorage.setItem(KEY, JSON.stringify(me));
        localStorage.setItem(BEST, String(Math.max(bestDay(), me.total)));
      } catch {}
    }
    // the count reaches the site a moment later, and the reply is held for 10 s
    setTimeout(refresh, 1500);
    setTimeout(refresh, 12500);
  }
  render();
}).observe(dock, {attributes: true, attributeFilter: ['data-phase']});
$('name').addEventListener('input', render);
sheet.addEventListener('close', render);
setInterval(() => { if (!document.hidden && dock.dataset.phase !== 'active') refresh(); }, 30000);
refresh();
