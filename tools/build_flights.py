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
.fl-watch{display:inline-flex;align-items:center;min-height:52px;padding:0 22px;border-radius:12px;border:1.5px solid rgba(238,241,245,.55);color:var(--text);font-weight:600;text-decoration:none}.fl-watch:hover{border-color:var(--text)}.fl-watch:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.fl-cd-l{margin-left:.6rem;font-family:var(--font-text);font-size:var(--fs-lg);font-weight:600;color:var(--text);letter-spacing:0}.fl-play{margin:12px 0 0;color:var(--text)}.fl-tally{margin:14px 0 0;font-weight:600}.fl-show{margin:10px 0 0;color:var(--text);font-size:var(--fs-sm)}
.fl-body{width:min(100% - 2rem,72rem);max-width:none;margin:8px auto 40px}
.fl-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);grid-template-areas:"a map" "dep places";gap:28px 40px;align-items:start;margin-top:28px}.fl-a{grid-area:a}.fl-map{grid-area:map;margin:0}.fl-dep{grid-area:dep}.fl-places{grid-area:places}
.fl-grid h2{font-family:var(--font-display);font-size:1.7rem;margin:0 0 10px}.fl-note{color:var(--text-muted);font-size:var(--fs-sm);margin:8px 0}
.fl-pin{border:1px solid var(--line);border-radius:14px;padding:18px 20px;background:var(--surface)}.fl-pin-h{display:flex;align-items:center;gap:4px;font-size:1.5rem!important;margin:0!important}
.fl-pin-cd{font-family:var(--font-display);font-weight:700;font-size:clamp(3rem,2rem + 3vw,4.6rem);line-height:1;color:var(--amber);font-variant-numeric:tabular-nums;margin:10px 0 4px}.fl-pin-when{margin:0 0 10px;font-size:var(--fs-lg)}.fl-pin-q{margin:8px 0}
.fl-pin-change,.fl-pick,.fl-pinbtn,.fl-more{font:inherit;font-weight:600;color:var(--text);background:var(--surface-3);border:1px solid var(--border,var(--line));border-radius:10px;min-height:44px;padding:0 14px;cursor:pointer}.fl-pin-change:hover,.fl-pick:hover,.fl-pinbtn:hover,.fl-more:hover{border-color:var(--accent)}.fl-picks{display:flex;flex-wrap:wrap;gap:8px}
.fl-a .fl-find{margin-top:18px}
.fl-map-in{position:relative;border-radius:14px;overflow:hidden;background:#0a1017;border:1px solid var(--line)}.fl-map-in img,.fl-map-in svg{display:block;width:100%;height:auto}.fl-map-in svg{position:absolute;inset:0;height:100%}
.fl-map figcaption{color:var(--text-muted);font-size:var(--fs-sm);margin-top:8px}
#fl-route line{stroke-linecap:round}#fl-route .m-done{stroke:#9aa6b4;stroke-width:1.6;opacity:.75}#fl-route .m-ahead{stroke:var(--accent);stroke-width:1.6;stroke-dasharray:4 5;opacity:.8}#fl-route .m-next{stroke:var(--amber);stroke-width:4}
#fl-route .d-done{fill:#7d8a99}#fl-route .d-ahead{fill:var(--accent);opacity:.8}#fl-route .d-next{fill:var(--amber);stroke:#1b1400;stroke-width:2}#fl-route .d-pin{fill:none;stroke:var(--green);stroke-width:2.5}#fl-route .m-label{fill:#fff;font:700 22px var(--font-display);paint-order:stroke;stroke:#05080b;stroke-width:5px}
.fl-board{width:100%;border-collapse:separate;border-spacing:0 4px;font-family:var(--font-display);font-size:1.3rem}.fl-board th{text-align:left;font:600 .95rem var(--font-text);color:var(--text-muted);padding:0 10px 2px}
.fl-board td{padding:9px 10px;color:#f4ecd2;background:linear-gradient(180deg,#151d27 0,#151d27 49%,#04070a 49%,#04070a 51%,#111821 51%);font-variant-numeric:tabular-nums;white-space:nowrap}.fl-board td:first-child{border-radius:8px 0 0 8px}.fl-board td:last-child{border-radius:0 8px 8px 0;text-align:right}
.fl-board .b-to{white-space:normal}.fl-board .b-to .fl-flag{width:30px;height:20px}.fl-board .b-f{color:#c9bfa3}.fl-board .b-done td{color:#8a94a1}.fl-board .b-done .fl-flag{opacity:.6}.fl-board .b-next td{color:var(--amber)}.fl-board .b-pin td:first-child{box-shadow:inset 4px 0 0 var(--green)}
.b-chip{display:inline-block;font:700 1rem var(--font-display);padding:3px 9px;border-radius:6px}.c-done{color:var(--green-text)}.c-board{background:var(--amber);color:var(--amber-ink)}.c-next{border:1.5px solid var(--amber);color:var(--amber)}.c-sched{color:#c9bfa3}
.fl-more{margin-top:6px}
.fl-places .fl-list{list-style:none;padding:0;margin:0;max-height:34rem;overflow:auto;border-top:1px solid var(--line)}.fl-place{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"c b" "w b";gap:2px 10px;align-items:center;padding:10px 4px;border-bottom:1px solid var(--line)}.fl-place .fl-city{grid-area:c;font-weight:700}.fl-place .fl-when{grid-area:w;color:var(--text-muted);font-size:var(--fs-sm)}.fl-place .fl-pinbtn{grid-area:b}.fl-place.is-pin .fl-pinbtn{border-color:var(--green);color:var(--green-text)}
@media (max-width:560px){.fl-board .b-cc{display:none}}@media (max-width:900px){.fl-grid{grid-template-columns:1fr;grid-template-areas:"a" "dep" "map" "places";gap:28px}.fl-board{font-size:1.15rem}.fl-board th:nth-child(2),.fl-board td.b-f{display:none}}
@media (min-width:2200px){.fl-body,.fl-hero-in{width:min(100% - 4rem,120rem)}.fl-board{font-size:2rem}.fl-grid h2{font-size:2.4rem}.b-chip{font-size:1.5rem}.fl-body{font-size:1.4rem}}.fl-find{margin-top:28px}.fl-find label{font-family:var(--font-display);font-weight:700;font-size:1.6rem;display:block;margin:0 0 8px}
@media (max-width:560px){.fl-hero{min-height:0;align-items:flex-end}.fl-hero .band-art img{object-position:82% 58%}.fl-hero .band-art::after{background:linear-gradient(0deg,rgba(7,10,14,1) 0%,rgba(7,10,14,.88) 52%,rgba(7,10,14,.2) 100%)}.fl-hero-in{padding:120px 0 24px}.fl-watch{width:100%;justify-content:center}.fl-btn{width:100%;justify-content:center}}</style>"""
head = head.replace("</head>", CSS + "</head>")
body = """<main id="main-content">
<section class="band fl-hero" aria-labelledby="fl-next">
<picture class="band-art"><source type="image/avif" srcset="/flights/art/aurora-800.avif 800w, /flights/art/aurora-1440.avif 1440w" sizes="100vw"><img src="/flights/art/aurora-1440.jpg" srcset="/flights/art/aurora-800.jpg 800w, /flights/art/aurora-1440.jpg 1440w" sizes="100vw" width="1440" height="1080" alt=""></picture>
<div class="fl-hero-in">
<p class="fl-date" id="fl-clock"></p>
<h1 class="fl-h" id="fl-next">Santa's Airmail flight board</h1>
<p class="fl-cd"><span id="fl-cd"></span><span class="fl-cd-l">until take-off</span></p>
<p class="fl-acts"><a class="fl-btn" href="/play/">Help load it</a><a class="fl-watch" href="https://www.youtube.com/@AirTravelDeskLive/live">Watch it live</a></p>
<p class="fl-play">Pack presents for this flight in a 30-second game. Free, no sign-up.</p>
<p class="fl-tally" id="fl-tally" hidden></p>
<p class="fl-show">Santa's Airmail is a Christmas show on our live stream, not a real airline.</p>
</div>
</section>
<article class="fl fl-body">
<noscript><p>This page needs JavaScript to work out times for your time zone. The stream shows the same board on screen.</p></noscript>
<div class="fl-grid">
<div class="fl-a">
<section class="fl-pin" id="fl-pin" aria-label="Your place"></section>
<div class="fl-find"><label for="fl-q">Find your place</label>
<input class="fl-q" id="fl-q" type="search" autocomplete="off" placeholder="Ohio, Tokyo, Brazil&hellip;"></div>
</div>
<figure class="fl-map"><div class="fl-map-in"><img src="/flights/art/world.svg" width="1000" height="367" alt=""><svg id="fl-route" viewBox="0 0 1000 367" role="img" aria-label="Map of today's route"></svg></div><figcaption id="fl-map-cap">Santa's route today, in take-off order.</figcaption></figure>
<section class="fl-dep" aria-labelledby="fl-dep-h">
<h2 id="fl-dep-h">Departures</h2>
<table class="fl-board"><thead><tr><th scope="col">Time</th><th scope="col">Flight</th><th scope="col">To</th><th scope="col">Status</th></tr></thead><tbody id="fl-board"></tbody></table>
<button class="fl-more" id="fl-board-more" type="button">Show all flights today</button>
<p class="fl-note">Times are in your time zone. Delivered means the flight has taken off.</p>
</section>
<section class="fl-places" aria-labelledby="fl-places-h">
<h2 id="fl-places-h">Every place</h2>
<p class="fl-note" id="fl-count"></p>
<ul class="fl-list" id="fl-list"></ul>
</section>
</div>
<section class="fl-trip" id="fl-trip" hidden aria-labelledby="fl-trip-h">
<h2 id="fl-trip-h">Fly where Santa flies</h2>
<p class="fl-disc"><strong>Partner links.</strong> If you book through these links, we may earn a commission at no extra cost to you. Prices, bookings and refunds are the partner's; we never see what you book.</p>
<ul class="fl-trip-links" id="fl-trip-links"></ul>
</section>
<p class="credit">Schedule: the same run times and places as the on-air flight board of our Christmas stream, worked out in your browser. A place gets a flight when its local midnight is near. A run an operator skips on air still shows here as scheduled. No viewer data is collected for this page and it has no ads; the place you pin is saved in your browser only. Partner links, when shown, are marked and load nothing until you click. Picture: our own render of the stream's North Pole scene. Map: Natural Earth (public domain); a US state's dot is its capital. Flags: <a href="/flights/flags/">Wikimedia Commons, with licences</a>.</p>
</article></main>
<script type="module" src="/flights/flights.js"></script>
<script type="module" src="/flights/partners.js"></script>"""
(ROOT / "flights").mkdir(exist_ok=True)
(ROOT / "flights/index.html").write_text(head + body + tail, encoding="utf-8")
print("built flights/index.html")
