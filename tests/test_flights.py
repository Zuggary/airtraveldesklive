import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "flights/index.html").read_text(encoding="utf-8")


class FlightBoardTest(unittest.TestCase):
    def test_eighty_places_with_city_text(self):
        places = json.loads((ROOT / "flights/data/destinations.json").read_text(encoding="utf-8"))["places"]
        self.assertEqual(len(places), 96)
        self.assertTrue(all(p.get("where") for p in places))

    def test_every_place_has_a_flag_and_a_credit(self):
        places = json.loads((ROOT / "flights/data/destinations.json").read_text(encoding="utf-8"))["places"]
        credits = (ROOT / "flights/flags/index.html").read_text(encoding="utf-8")
        for p in places:
            self.assertTrue((ROOT / "flights/flags" / (p["id"] + ".png")).is_file(), p["id"])
            self.assertIn("/flights/flags/" + p["id"] + ".png", credits)

    def test_flag_credits_page_has_no_folder_clash(self):
        # A page flights/flags.html beside the folder flights/flags/ makes /flights/flags ambiguous on Pages (6 Dec).
        self.assertFalse((ROOT / "flights/flags.html").exists())
        flow = (ROOT / ".github/workflows/status.yml").read_text(encoding="utf-8")
        self.assertIn("cp flights/flags/index.html _site/flights/flags/", flow)
        for src in (PAGE, (ROOT / "tools/build_flights.py").read_text(encoding="utf-8")):
            self.assertIn('href="/flights/flags/"', src)
            self.assertNotIn('href="/flights/flags"', src)
        self.assertIn("/flights/flags/</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))

    def test_page_has_search_log_stream_link_and_no_ads(self):
        for needle in ('id="fl-q"', 'id="fl-list"', 'id="fl-board"', "youtube.com/@AirTravelDeskLive/live", "/flights/flights.js"):
            self.assertIn(needle, PAGE)
        self.assertNotRegex(PAGE, r"adsbygoogle|googlesyndication")

    def test_published_and_in_the_sitemap(self):
        flow = (ROOT / ".github/workflows/status.yml").read_text(encoding="utf-8")
        for f in ("flights/index.html flights/flights.js", "flights/src/mods/lib/*.js", "flights/data/destinations.json"):
            self.assertIn(f, flow)
        self.assertIn("/flights</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))

    def test_copied_modules_are_the_airing_files(self):
        note = (ROOT / "flights/src/SOURCE.txt").read_text(encoding="utf-8")
        import hashlib
        for rel, short in re.findall(r"(?:src|data)/[\w/.]+? ([0-9a-f]{8})", "") or []:
            pass
        for rel in ("src/config.js", "src/fx/options.js", "src/mods/lib/departure.js", "src/mods/lib/destinations.js", "src/mods/lib/flight-board.js", "src/mods/lib/field-layout.js", "data/departures.json", "data/destinations.json"):
            m = re.search(re.escape(rel) + r" ([0-9a-f]{8})", note)
            self.assertIsNotNone(m, rel)
            self.assertEqual(hashlib.sha256((ROOT / "flights" / rel).read_bytes()).hexdigest()[:8], m[1], rel)

    @unittest.skipUnless(shutil.which("node"), "node missing")
    def test_page_logic_equals_the_on_air_schedule(self):
        run = subprocess.run(["node", str(ROOT / "tests/flights_match.mjs"), str(ROOT / "tests/fixtures/flights-ref.json")],
                             capture_output=True, text=True, timeout=120)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("0 differ", run.stdout)


if __name__ == "__main__":
    unittest.main()
