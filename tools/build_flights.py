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
.fl-flag{vertical-align:middle;border-radius:2px;margin-right:6px}.fl-live{display:inline-block;margin:6px 0 0;font-weight:700}.fl-trip{margin:22px 0}.fl-disc{color:var(--text-muted);font-size:.95rem}.fl .fl-trip-links{list-style:none;padding:0;margin:10px 0;display:grid;gap:8px}.fl-trip-a{font-weight:700}@media (max-width:560px){.fl-place{grid-template-columns:1fr}}@media (min-width:1800px){.fl{max-width:84rem;font-size:1.35rem}}
html{overflow-x:clip}.fl-hero{width:100vw;margin-left:calc(50% - 50vw);min-height:min(560px,62vh);display:flex;align-items:center}.fl-hero .band-art img{object-position:50% 42%;transform:scaleX(-1)}.fl-hero .band-art::after{background:linear-gradient(90deg,rgba(7,10,14,.9) 0%,rgba(7,10,14,.7) 34%,rgba(7,10,14,.08) 62%,rgba(7,10,14,0) 100%),linear-gradient(0deg,rgba(7,10,14,1) 0%,rgba(7,10,14,0) 18%)}
.fl-hero-in{width:min(100% - 2rem,72rem);margin:0 auto;padding:40px 0 44px}.fl-date{margin:0 0 10px;color:var(--text-muted);font-size:var(--fs-sm)}
.fl-h{font-family:var(--font-display);font-weight:700;font-size:clamp(2.3rem,1.4rem + 3.6vw,4.4rem);line-height:1.02;margin:0;max-width:21ch;text-wrap:balance}.fl-h .nw{white-space:nowrap}
.fl-hero .fl-cd{font-family:var(--font-display);font-weight:700;font-size:clamp(4.2rem,2.6rem + 7vw,9rem);line-height:.95;color:var(--amber);font-variant-numeric:tabular-nums;margin:6px 0 18px}
.fl-acts{display:flex;flex-wrap:wrap;gap:12px 22px;align-items:center;margin:0}.fl-btn{display:inline-flex;align-items:center;min-height:52px;padding:0 28px;border-radius:12px;background:var(--amber);color:var(--amber-ink);font-family:var(--font-display);font-weight:700;font-size:1.45rem;text-decoration:none;box-shadow:0 1px 2px rgba(0,0,0,.3),0 8px 24px rgba(0,0,0,.25)}.fl-btn:hover{background:var(--amber-text)}.fl-btn:active{transform:scale(.96)}.fl-btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.fl-watch{display:inline-flex;align-items:center;min-height:52px;padding:0 22px;border-radius:12px;border:1.5px solid rgba(238,241,245,.55);color:var(--text);font-weight:600;text-decoration:none}.fl-watch:hover{border-color:var(--text)}.fl-watch:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.fl-cd-l{font-family:var(--font-text);font-size:var(--fs-lg);font-weight:600;color:var(--text);letter-spacing:0}.fl-play{margin:12px 0 0;color:var(--text)}.fl-tally{margin:14px 0 0;font-weight:600}.fl-show{margin:10px 0 0;color:rgba(238,241,245,.82);font-size:var(--fs-sm)}
.fl-body{width:min(100% - 2rem,72rem);max-width:none;margin:8px auto 40px}.fl-cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:40px;align-items:start}@media (max-width:900px){.fl-cols{grid-template-columns:1fr;gap:8px}}.fl-find{margin-top:28px}.fl-find label{font-family:var(--font-display);font-weight:700;font-size:1.6rem;display:block;margin:0 0 8px}
@media (max-width:560px){.fl-hero{min-height:0;align-items:flex-end}.fl-hero .band-art img{object-position:82% 58%}.fl-hero .band-art::after{background:linear-gradient(0deg,rgba(7,10,14,1) 0%,rgba(7,10,14,.88) 52%,rgba(7,10,14,.2) 100%)}.fl-hero-in{padding:120px 0 24px}.fl-watch{width:100%;justify-content:center}.fl-btn{width:100%;justify-content:center}}</style>"""
head = head.replace("</head>", CSS + "</head>")
body = """<main id="main-content">
<section class="band fl-hero" aria-labelledby="fl-next">
<picture class="band-art"><source type="image/avif" srcset="/flights/art/aurora-800.avif 800w, /flights/art/aurora-1440.avif 1440w" sizes="100vw"><img src="/flights/art/aurora-1440.jpg" srcset="/flights/art/aurora-800.jpg 800w, /flights/art/aurora-1440.jpg 1440w" sizes="100vw" width="1440" height="1080" alt=""></picture>
<div class="fl-hero-in">
<p class="fl-date" id="fl-clock"></p>
<h1 class="fl-h" id="fl-next">Santa's Airmail flight board</h1>
<p class="fl-cd"><span id="fl-cd"></span> <span class="fl-cd-l">until take-off</span></p>
<p class="fl-acts"><a class="fl-btn" href="/play/">Help load it</a><a class="fl-watch" href="https://www.youtube.com/@AirTravelDeskLive/live">Watch it live</a></p>
<p class="fl-play">Pack presents for this flight in a 30-second game. Free, no sign-up.</p>
<p class="fl-tally" id="fl-tally" hidden></p>
<p class="fl-show">Santa's Airmail is a Christmas show on our live stream, not a real airline.</p>
</div>
</section>
<article class="fl fl-body">
<noscript><p>This page needs JavaScript to work out times for your time zone. The stream shows the same board on screen.</p></noscript>
<div class="fl-cols"><div class="fl-col"><div class="fl-find"><label for="fl-q">Find your place</label>
<input class="fl-q" id="fl-q" type="search" autocomplete="off" placeholder="Ohio, Tokyo, Brazil&hellip;"></div>
<h2>Places <span id="fl-count"></span></h2>
<ul class="fl-list" id="fl-list"></ul>
</div><div class="fl-col">
<section class="fl-trip" id="fl-trip" hidden aria-labelledby="fl-trip-h">
<h2 id="fl-trip-h">Fly where Santa flies</h2>
<p class="fl-disc"><strong>Partner links.</strong> If you book through these links, we may earn a commission at no extra cost to you. Prices, bookings and refunds are the partner's; we never see what you book.</p>
<ul class="fl-trip-links" id="fl-trip-links"></ul>
</section>
<h2>Today's flights</h2>
<p>Every take-off from midnight to midnight in your time. Flights already gone say delivered.</p>
<ul class="fl-log" id="fl-log"></ul>
</div></div>
<p class="credit">Schedule: the same run times and places as the on-air flight board of our Christmas stream, worked out in your browser. A city is chosen for a run when its local midnight is near. A run an operator skips on air still shows here as scheduled. No viewer data is collected for this page and it has no ads. Partner links, when shown, are marked and load nothing until you click. Picture: our own render of the stream's North Pole scene. Flags: <a href="/flights/flags/">Wikimedia Commons, with licences</a>.</p>
</article></main>
<script type="module" src="/flights/flights.js"></script>
<script type="module" src="/flights/partners.js"></script>"""
(ROOT / "flights").mkdir(exist_ok=True)
(ROOT / "flights/index.html").write_text(head + body + tail, encoding="utf-8")
print("built flights/index.html")
