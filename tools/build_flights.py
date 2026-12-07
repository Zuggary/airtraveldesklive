#!/usr/bin/env python3
"""Build flights/index.html (Santa's Airmail flight board) from the shell of help/christmas.html. Run from the repo root."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
shell = (ROOT / "help/christmas.html").read_text(encoding="utf-8")
head, rest = shell.split('<main id="main-content">', 1)
tail = rest.split("</main>", 1)[1]
URL = "https://www.airtraveldesklive.com/flights"
TITLE = "Santa's Airmail flight board: when does your city's flight leave?"
DESC = "Search the places on Santa's Airmail route and see when each one's next flight takes off, in your own time zone, matching our live Christmas stream."
head = re.sub(r"<title>.*?</title>", f"<title>{TITLE}</title>", head)
for pat in (r'(<meta name="description" content=")[^"]*', r'(<meta property="og:description" content=")[^"]*', r'(<meta name="twitter:description" content=")[^"]*'):
    head = re.sub(pat, lambda m: m[1] + DESC, head)
for pat in (r'(<meta property="og:title" content=")[^"]*', r'(<meta name="twitter:title" content=")[^"]*'):
    head = re.sub(pat, lambda m: m[1] + TITLE, head)
head = head.replace("https://www.airtraveldesklive.com/help/christmas.html", URL)
head = head.replace(' aria-current="page"', "")
CSS = """<style>.fl{max-width:62rem}.fl h1{font-size:clamp(2rem,5vw,3rem)}.fl-now{border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:18px 0;background:var(--surface);font-size:clamp(1.1rem,2.4vw,1.5rem)}
.fl-big{font-weight:700;font-size:1.3em}.fl-flight{font-family:var(--font-mono,monospace);font-size:.85em;color:var(--text-muted)}
.fl-clock{color:var(--text-muted);font-size:.95rem;margin:6px 0 0}.fl-q{width:100%;font-size:1.2rem;padding:12px 14px;border:2px solid var(--line);border-radius:10px;background:var(--surface);color:inherit;box-sizing:border-box}
.fl .fl-list,.fl .fl-log{list-style:none;padding:0;margin:14px 0}.fl-place{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:0 0 10px;display:grid;gap:4px;grid-template-columns:1fr 1.4fr;font-size:1.05rem}
.fl-city{font-weight:700;font-size:1.15rem}.fl-sub,.fl-mid,.fl-none{color:var(--text-muted);font-size:.9rem}.fl-sub{display:block}.fl-mid{grid-column:1/-1}
.fl-log li{padding:8px 4px;border-bottom:1px solid var(--line);font-size:1.05rem}.fl-t{font-weight:700}.fl-state{float:right;color:var(--text-muted)}
.fl-done{color:var(--text-muted)}.fl-nextrow{background:var(--surface);border-left:6px solid var(--accent);padding-left:10px;font-weight:700}.fl-nextrow .fl-state{color:var(--accent)}
.fl-flag{vertical-align:middle;border-radius:2px;margin-right:6px}.fl-live{display:inline-block;margin:6px 0 0;font-weight:700}.fl-trip{margin:22px 0}.fl-disc{color:var(--text-muted);font-size:.95rem}.fl .fl-trip-links{list-style:none;padding:0;margin:10px 0;display:grid;gap:8px}.fl-trip-a{font-weight:700}@media (max-width:560px){.fl-place{grid-template-columns:1fr}}@media (min-width:1800px){.fl{max-width:84rem;font-size:1.35rem}}</style>"""
head = head.replace("</head>", CSS + "</head>")
body = """<main id="main-content"><article class="prose-card prose-card--wide fl">
<nav class="crumb"><a href="/">Air Travel Desk</a> / Santa's Airmail flight board</nav>
<h1>Santa's Airmail flight board</h1>
<p class="lede">Find your city, state or country and see when its flight takes off from the North Pole, in your own time. A place that says it is not on the route yet has no flight scheduled. Santa's Airmail is a Christmas show on our live stream, not a real airline.</p>
<p><a class="fl-live" href="https://www.youtube.com/@AirTravelDeskLive/live">Watch the live stream</a></p>
<p><a class="fl-live" href="/play/">Play North Pole Loading Dock: wrap presents for the next flight</a></p>
<div class="fl-now" role="status" aria-live="off"><div id="fl-next">Loading the schedule&hellip;</div><p class="fl-clock" id="fl-clock"></p></div>
<noscript><p>This page needs JavaScript to work out times for your time zone. The stream shows the same board on screen.</p></noscript>
<label for="fl-q"><strong>Search</strong> a city, state or country</label>
<input class="fl-q" id="fl-q" type="search" autocomplete="off" placeholder="Ohio, Tokyo, Brazil&hellip;">
<h2>Places <span id="fl-count"></span></h2>
<ul class="fl-list" id="fl-list"></ul>
<section class="fl-trip" id="fl-trip" hidden aria-labelledby="fl-trip-h">
<h2 id="fl-trip-h">Fly where Santa flies</h2>
<p class="fl-disc"><strong>Partner links.</strong> If you book through these links, we may earn a commission at no extra cost to you. Prices, bookings and refunds are the partner's; we never see what you book.</p>
<ul class="fl-trip-links" id="fl-trip-links"></ul>
</section>
<h2>Today's flights</h2>
<p>Every take-off from midnight to midnight in your time. Flights already gone say delivered.</p>
<ul class="fl-log" id="fl-log"></ul>
<p class="credit">Schedule: the same run times and places as the on-air flight board of our Christmas stream, worked out in your browser. A city is chosen for a run when its local midnight is near. A run an operator skips on air still shows here as scheduled. No viewer data is collected for this page and it has no ads. Partner links, when shown, are marked and load nothing until you click. Flags: <a href="/flights/flags/">Wikimedia Commons, with licences</a>.</p>
</article></main>
<script type="module" src="/flights/flights.js"></script>
<script type="module" src="/flights/partners.js"></script>"""
(ROOT / "flights").mkdir(exist_ok=True)
(ROOT / "flights/index.html").write_text(head + body + tail, encoding="utf-8")
print("built flights/index.html")
