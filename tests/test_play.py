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
        self.assertEqual(tree8(PLAY), "2968cf12")

    def test_published_by_the_workflow(self):
        flow = (ROOT / ".github/workflows/status.yml").read_text(encoding="utf-8")
        self.assertIn("cp -R play/. _site/play/", flow)

    def test_no_shared_counter_and_no_ads(self):
        cfg = (PLAY / "src/game-config.js").read_text(encoding="utf-8")
        self.assertIn("flightsLive: false", cfg)
        self.assertIn("counter: {enabled: false", cfg)
        page = (PLAY / "index.html").read_text(encoding="utf-8")
        self.assertNotRegex(page, r"adsbygoogle|googlesyndication|googletagmanager")

    def test_linked_from_flights_and_in_the_sitemap(self):
        # push 5b, after Zach's phone check
        self.assertIn('href="/play/"', (ROOT / "flights/index.html").read_text(encoding="utf-8"))
        self.assertIn("https://www.airtraveldesklive.com/play/</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
