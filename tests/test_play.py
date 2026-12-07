import hashlib
import os
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLAY = ROOT / "play"


def tree8(root):
    # same walk as scripts/farm/mapquirk-tree.py: sorted os.walk, relpath + NUL + sha256(file)
    h = hashlib.sha256()
    for dp, dn, fn in os.walk(root):
        dn.sort()
        for f in sorted(fn):
            p = os.path.join(dp, f)
            rel = os.path.relpath(p, root).replace(os.sep, "/")
            h.update(rel.encode() + bytes(1) + hashlib.sha256(open(p, "rb").read()).digest())
    return h.hexdigest()[:8]


class PlayPageTest(unittest.TestCase):
    def test_game_files_are_the_reviewed_copy(self):
        # AN850 game-v2c-uh/play (usa-heavy cut), laneR R-AN850PLAY-6 (lanePLAY hash ec22e937); change the game = new block + new pin
        self.assertEqual(tree8(PLAY), "2d4c436d")  # game-v2h e3fdea3c (PLAY-11 modeUrl) + play/mode.json (laneSITE MODE-1); was 68adc652

    def test_published_by_the_workflow(self):
        flow = (ROOT / ".github/workflows/status.yml").read_text(encoding="utf-8")
        self.assertIn("cp -R play/. _site/play/", flow)

    def test_privacy_page_describes_the_game_counter(self):
        page = (ROOT / "privacy.html").read_text(encoding="utf-8")
        self.assertIn("<h2>Game counter</h2>", page)
        self.assertIn("/api/tally", page)

    def test_shared_counter_on_same_origin_and_no_ads(self):
        # counter on: Zach 'approved' 11:02 pm Sun 6 Dec (R-AN850PLAY-9); posts only to the same-origin Worker
        cfg = (PLAY / "src/game-config.js").read_text(encoding="utf-8")
        self.assertIn("flightsLive: false", cfg)
        self.assertIn("counter: {enabled: true, url: '/api/tally'}", cfg)
        page = (PLAY / "index.html").read_text(encoding="utf-8")
        self.assertNotRegex(page, r"adsbygoogle|googlesyndication|googletagmanager")

    def test_linked_from_flights_and_in_the_sitemap(self):
        # push 5b, after Zach's phone check
        self.assertIn('href="/play/"', (ROOT / "flights/index.html").read_text(encoding="utf-8"))
        self.assertIn("https://www.airtraveldesklive.com/play/</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))

    def test_mode_file_is_the_airing_mode_shape(self):
        # laneSITE MODE-1: one site copy of the stream's live/destinations.json; game + Worker read it; changed only in the push paired with a flip
        import json, re
        d = json.loads((PLAY / "mode.json").read_text(encoding="utf-8"))
        self.assertEqual(sorted(d), ["mode", "t_utc"])
        modes = re.search(r"modes\s*=\s*\[([^\]]*)\]", (ROOT / "functions/_lib/mods/lib/destinations.js").read_text(encoding="utf-8"))
        self.assertIn("'" + d["mode"] + "'", modes.group(1))
        self.assertRegex(d["t_utc"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
        tally = (ROOT / "functions/api/tally.js").read_text(encoding="utf-8")
        self.assertIn("MODE_PATH = '/play/mode.json'", tally)
        self.assertEqual(tally.count("destinationState(destinationsJson, null,"), 1)  # only the DEFAULT_MODE fallback


if __name__ == "__main__":
    unittest.main()
