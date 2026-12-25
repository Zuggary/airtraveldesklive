"""25 Dec 2026: a closure to named aircraft types is not an airport closure (HNL)."""
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))
from desk import feeds  # noqa: E402
import prerender_home  # noqa: E402

OPEN = [
    ("HNL", "!HNL 11/427 HNL AD AP CLSD TO V-22 VTOL 2611261248-2712291800"),
    ("HNL", "!HNL 11/428 HNL AD AP CLSD TO F-35 VTOL 2611261248-2712291800"),
    ("VLD", "!VLD 12/013 VLD AD AP CLSD TO TGL 2612171400-2612171800"),
    ("SAN", "!SAN 10/004 SAN AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC PPR 619-298-7704 2610011633-2701010800"),
    ("LAS", "!LAS 10/160 LAS AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC 24HR PPR 702-261-7775 2610281926-2701272300"),
    ("XXX", "AD AP CLSD TO ACFT WINGSPAN MORE THAN 214FT"),
]
CLOSED = [
    ("ORD", "AD AP CLSD TO ALL ACFT"), ("DEN", "AD AP CLSD EXC EMERGENCY ACFT"), ("AAA", "AD AP CLSD TO AIR CARRIER"),
    ("BOS", "!BOS 11/200 BOS AD AP CLSD"), ("SNA", "!SNA 11/101 SNA AD AP CLSD DLY 0730-1415"),
    ("MSP", "AD AP CLSD TO ALL ACFT EXC TRANSIENT GA PPR"),
]


def xml(cases):
    items = "".join("<Airport><ARPT>%s</ARPT><Reason>%s</Reason><Start>Nov 26 at 12:48 UTC.</Start>"
                    "<Reopen>Dec 29 at 18:00 UTC.</Reopen></Airport>" % c for c in cases)
    return ("<AIRPORT_STATUS_INFORMATION><Airport_Closure_List>%s</Airport_Closure_List>"
            "</AIRPORT_STATUS_INFORMATION>" % items)


class PartialClosure(unittest.TestCase):
    def test_named_types_are_not_a_closure_and_real_closures_stay(self):
        kept = [e["airport"] for e in feeds.parse_faa(xml(OPEN + CLOSED)) if e["kind"] == "closure"]
        self.assertEqual(kept, [code for code, _ in CLOSED])

    def test_year_shows_only_when_the_end_is_in_another_year(self):
        now = datetime(2026, 12, 25, 19, 0, tzinfo=timezone.utc)
        ev = feeds.parse_faa(xml([("BOS", "BOS AD AP CLSD 2611261248-2712291800")]))[0]
        self.assertEqual(ev["fields"]["reopen_year"], "2027")
        self.assertIn("Dec 29, 2027", prerender_home.closure_listing(ev, now))
        this_year = feeds.parse_faa(xml([("BOS", "BOS AD AP CLSD 2611261248-2612291800")]))[0]
        self.assertNotIn("2026", prerender_home.closure_listing(this_year, now))


if __name__ == "__main__":
    unittest.main()
