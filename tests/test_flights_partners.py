import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "flights/index.html").read_text(encoding="utf-8")


class FlightPartnersTest(unittest.TestCase):
    def test_section_hidden_with_disclosure_before_links(self):
        m = re.search(r'<section class="fl-trip" id="fl-trip" hidden[^>]*>(.*?)</section>', PAGE, re.S)
        self.assertIsNotNone(m)
        sec = m[1]
        self.assertIn("we may earn a commission", sec)
        self.assertLess(sec.index("fl-disc"), sec.index('id="fl-trip-links"'))

    def test_no_partner_url_in_the_html(self):
        self.assertNotRegex(PAGE, r"marker=|tp\.media|aviasales")

    def test_deployed_and_disclosed(self):
        flow = (ROOT / ".github/workflows/status.yml").read_text(encoding="utf-8")
        self.assertIn("flights/partners.js flights/partners.json _site/flights/", flow)
        self.assertIn('src="/flights/partners.js"', PAGE)
        self.assertIn("Partner links:", (ROOT / "privacy.html").read_text(encoding="utf-8"))

    def test_generator_matches_page(self):
        gen = (ROOT / "tools/build_flights.py").read_text(encoding="utf-8")
        for needle in ('id="fl-trip"', "/flights/partners.js", 'href="/play/"'):
            self.assertIn(needle, gen)


if __name__ == "__main__":
    unittest.main()
