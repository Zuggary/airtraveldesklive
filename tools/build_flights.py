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
.fl-acts{display:flex;flex-wrap:wrap;gap:12px 22px;align-items:center;margin:0}.fl-btn{display:inline-flex;align-items:center;min-height:3.25rem;padding:0 1.75rem;border-radius:12px;background:var(--amber);color:var(--amber-ink);font-family:var(--font-display);font-weight:700;font-size:1.45rem;text-decoration:none;box-shadow:0 1px 2px rgba(0,0,0,.3),0 8px 24px rgba(0,0,0,.25)}.fl-btn:hover{background:var(--amber-text)}.fl-btn:active{transform:scale(.96)}.fl-btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.fl-watch{display:inline-flex;align-items:center;min-height:3.25rem;padding:0 1.4rem;font-size:1.05rem;border-radius:12px;border:1.5px solid rgba(238,241,245,.55);color:var(--text);font-weight:600;text-decoration:none}.fl-watch:hover{border-color:var(--text)}.fl-watch:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.fl-cd-l{margin-left:.6rem;font-family:var(--font-text);font-size:var(--fs-lg);font-weight:600;color:var(--text);letter-spacing:0}.fl-play{margin:.75rem 0 0;color:var(--text);font-size:var(--fs-md)}.fl-tally{margin:14px 0 0;font-weight:600}.fl-show{margin:10px 0 0;color:var(--text);font-size:var(--fs-sm)}
.fl-body{width:min(100% - 2rem,72rem);max-width:none;margin:8px auto 40px}
.fl-grid{display:grid;grid-template-columns:1fr;gap:44px;margin-top:28px}.fl-grid h2{font-family:var(--font-display);font-size:2rem;margin:0 0 12px}.fl-note{color:var(--text-muted);font-size:var(--fs-md);margin:10px 0}
.fl-pin{display:grid;grid-template-columns:auto 1fr auto;grid-template-areas:"h h h" "cd w b";gap:4px 22px;align-items:end;padding:18px 0 22px;border-bottom:1px solid var(--line)}.fl-pin-h{grid-area:h;display:flex;align-items:center;gap:4px;font-size:1.6rem!important;margin:0!important}
.fl-pin-cd{grid-area:cd;font-family:var(--font-display);font-weight:700;font-size:clamp(3.2rem,2rem + 3.4vw,5.2rem);line-height:.95;color:var(--amber);font-variant-numeric:tabular-nums;margin:0}.fl-pin-when{grid-area:w;margin:0 0 8px;font-size:var(--fs-xl)}.fl-pin-change{grid-area:b;margin-bottom:6px}.fl-pin-q{grid-column:1/-1;margin:6px 0;font-size:var(--fs-lg)}.fl-picks{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px}
.fl-pin-change,.fl-pick,.fl-pinbtn,.fl-more{font:inherit;font-weight:600;color:var(--text);background:var(--surface-3);border:1px solid var(--border,var(--line));border-radius:10px;min-height:44px;padding:0 16px;cursor:pointer}.fl-pin-change:hover,.fl-pick:hover,.fl-pinbtn:hover,.fl-more:hover{border-color:var(--accent)}.fl-more{margin-top:6px}.fl-pick-search{border-color:var(--accent);color:var(--accent)}
.fl-board{width:100%;border-collapse:separate;border-spacing:0 5px;font-family:var(--font-display);font-size:clamp(1.35rem,1rem + 1vw,2rem)}.fl-board th{text-align:left;font:600 1rem var(--font-text);color:var(--text-muted);padding:0 14px 2px}.fl-board th:last-child{text-align:right}
.fl-board td{padding:10px 14px;color:#f4ecd2;background:linear-gradient(180deg,#18212c 0,#18212c 49%,#04070a 49%,#04070a 51%,#121a24 51%);font-variant-numeric:tabular-nums;white-space:nowrap}.fl-board td:first-child{border-radius:8px 0 0 8px;width:7.5ch}.fl-board td:last-child{border-radius:0 8px 8px 0;text-align:right}.fl-board .b-f{width:5ch;color:#c9bfa3}
.fl-board .b-to .fl-flag{width:36px;height:24px;margin-right:10px}.fl-board .b-cc{color:#b9b09a}.fl-board .b-done td{color:#7f8995;font-size:.8em;padding-top:6px;padding-bottom:6px}.fl-board .b-done .fl-flag{opacity:.55}.fl-board .b-done .b-cc{color:#6f7884}.fl-board .b-next td{color:var(--amber)}.fl-board .b-pin td:first-child{box-shadow:inset 5px 0 0 var(--green)}
.b-chip{display:inline-block;font:700 .85em var(--font-display);padding:4px 12px;border-radius:6px}.c-done{color:var(--green-text)}.c-board{background:var(--amber);color:var(--amber-ink)}.c-next{border:2px solid var(--amber);color:var(--amber)}.c-sched{color:#d9d0b4}
.fl-map{margin:0}.fl-map-in{position:relative;width:100vw;margin-left:calc(50% - 50vw);overflow:hidden;background:#0b121a;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.fl-map-in svg{max-height:70vh;margin:0 auto}.fl-map-in svg{display:block;width:100%;height:auto;aspect-ratio:1000/367}.fl-map figcaption{color:var(--text-muted);font-size:var(--fs-md);margin-top:8px}
#fl-route line{stroke-linecap:round}#fl-route .m-done{stroke:#b3bdc9;stroke-width:2;opacity:.7}#fl-route .m-ahead{stroke:var(--accent);stroke-width:2;stroke-dasharray:5 6}#fl-route .m-next{stroke:var(--amber);stroke-width:5}#fl-route .d-done{fill:#b3bdc9}#fl-route .d-ahead{fill:var(--accent)}#fl-route .d-next{fill:var(--amber);stroke:#1b1400;stroke-width:2}#fl-route .d-pin{fill:none;stroke:var(--green);stroke-width:3}#fl-route .m-label{fill:#fff;font-family:var(--font-display);font-weight:700;paint-order:stroke;stroke:#05080b}
.fl-places .fl-find{margin:0 0 6px;max-width:34rem}.fl-places .fl-find label{font:600 var(--fs-lg) var(--font-text)}.fl-places .fl-list{list-style:none;padding:0;margin:0;columns:3 18rem;column-gap:32px}
.fl-place{break-inside:avoid;display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"c b" "w b";gap:0 10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}.fl-place .fl-city{grid-area:c;font-weight:700}.fl-place .fl-when{grid-area:w;color:var(--text-muted);font-size:var(--fs-sm)}.fl-place .fl-pinbtn{grid-area:b;min-height:2.75rem;padding:0 .8rem;background:transparent}.fl-place.is-pin .fl-pinbtn{border-color:var(--green);color:var(--green-text)}
@media (max-width:560px){.fl-board .b-cc{display:none}.fl-board .b-to{white-space:normal;line-height:1.1}.fl-board .b-chip{font-size:.75em;padding:3px 7px}.fl-board td:first-child{width:auto}.fl-board th:nth-child(2),.fl-board td.b-f{display:none}.fl-board td{padding:9px 10px}.fl-board .b-to .fl-flag{width:27px;height:18px;margin-right:6px}.fl-pin{grid-template-columns:1fr;grid-template-areas:"h" "cd" "w" "b"}.fl-pin-change{justify-self:start}.fl-map h2{font-size:1.6rem}#fl-route .m-next{stroke-width:6}}
@media (min-width:2200px){html{font-size:200%}.container{max-width:none}.fl-hero-in,.fl-body{width:min(100% - 4rem,74rem)}}.fl-find{margin-top:28px}.fl-find label{font-family:var(--font-display);font-weight:700;font-size:1.6rem;display:block;margin:0 0 8px}
@media (max-width:560px){.fl-hero{min-height:0;display:block}.fl-hero .band-art{position:relative;inset:auto;height:220px;z-index:0}.fl-hero .band-art img{object-position:72% 62%}.fl-hero .band-art::after{background:linear-gradient(0deg,rgba(7,10,14,1) 0%,rgba(7,10,14,0) 45%)}.fl-hero-in{padding:4px 0 24px}.fl-watch{width:100%;justify-content:center}.fl-btn{width:100%;justify-content:center}}</style>"""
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
<section class="fl-pin" id="fl-pin" aria-label="Your place"></section>
<section class="fl-dep" aria-labelledby="fl-dep-h">
<h2 id="fl-dep-h">Departures</h2>
<table class="fl-board"><thead><tr><th scope="col">Time</th><th scope="col">Flight</th><th scope="col">To</th><th scope="col">Status</th></tr></thead><tbody id="fl-board"></tbody></table>
<button class="fl-more" id="fl-board-more" type="button">Show all flights today</button>
<p class="fl-note">Times are in your time zone. Delivered means the flight has taken off.</p>
</section>
<figure class="fl-map"><h2>The route</h2><div class="fl-map-in"><svg id="fl-route" viewBox="0 0 1000 367" role="img" aria-label="Map of Santa's route around now"><image href="/flights/art/world.svg" x="0" y="0" width="1000" height="367"/></svg></div><figcaption id="fl-map-cap">Santa's route today, in take-off order.</figcaption></figure>
<section class="fl-places" aria-labelledby="fl-places-h">
<h2 id="fl-places-h">Every place</h2>
<div class="fl-find"><label for="fl-q">Find your place and pin it</label>
<input class="fl-q" id="fl-q" type="search" autocomplete="off" placeholder="Ohio, Tokyo, Brazil&hellip;"></div>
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
