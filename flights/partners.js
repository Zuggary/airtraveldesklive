// MC1 step 3: "Fly where Santa flies" partner links on /flights (Travelpayouts).
// Plain outbound links only: nothing loads from a partner until the visitor clicks.
// The section stays hidden unless /flights/partners.json has enabled:true, a numeric marker and at least one valid link.
// A link is valid only if it is https, carries marker=<our marker>, and has a short plain label.
export function validLinks(cfg) {
  if (!cfg || cfg.enabled !== true) return [];
  const marker = String(cfg.marker || '');
  if (!/^\d{3,12}$/.test(marker)) return [];
  const out = [];
  for (const l of Array.isArray(cfg.links) ? cfg.links : []) {
    let u;
    try { u = new URL(l.href); } catch { continue; }
    if (u.protocol !== 'https:') continue;
    if (!new RegExp('[?&]marker=' + marker + '(&|$)').test(u.search)) continue;
    const label = String(l.label || '').trim();
    if (!label || label.length > 60) continue;
    out.push({label, href: u.href, note: String(l.note || '').trim().slice(0, 120)});
  }
  return out;
}

export function render(doc, links) {
  const sec = doc.getElementById('fl-trip'), ul = doc.getElementById('fl-trip-links');
  if (!sec || !ul || !links.length) return false;
  ul.replaceChildren(...links.map(l => {
    const li = doc.createElement('li'), a = doc.createElement('a');
    a.href = l.href; a.rel = 'sponsored noopener'; a.className = 'fl-trip-a'; a.textContent = l.label;
    li.append(a);
    if (l.note) { const s = doc.createElement('span'); s.className = 'fl-sub'; s.textContent = l.note; li.append(s); }
    return li;
  }));
  sec.hidden = false;
  return true;
}

export async function start(doc = document) {
  try {
    const r = await fetch(new URL('partners.json', import.meta.url), {cache: 'no-cache'});
    if (!r.ok) return false;
    return render(doc, validLinks(await r.json()));
  } catch { return false; }
}
if (typeof document !== 'undefined' && document.getElementById('fl-trip')) start();
