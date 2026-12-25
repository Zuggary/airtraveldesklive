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
    ("OOO", "AD AP CLSD TO ALL ACFT INCL DIVERSIONS 2612142300-2612150500"),
    ("PPP", "AD AP CLSD TO ALL ACFT AND DIVERSIONS 2612142300-2612150500"),
    ("QQQ", "AD AP CLSD TO AIR CARRIER ACFT AND DIVERSIONS 2612142300-2612150500"),
]

# The 18 cases the stream's reader is tested with (True = the airport is closed), so both readers answer the same.
BOX2 = [
    ("FLL", "!FLL 12/143 FLL AD AP CLSD TO DIVERSION AIR CARRIER ACFT 2612142300-2612150500", False),
    ("DDD", "!DDD 1/1 DDD AD AP CLSD TO INTL DIVERSIONS 2612142300-2612150500", False),
    ("CCC", "!CCC 1/1 CCC AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC PPR 2612142300-2612150500", False),
    ("HNL", "!HNL 11/428 HNL AD AP CLSD TO F-35 VTOL 2612142300-2612150500", False),
    ("HNM", "!HNM 11/427 HNM AD AP CLSD TO V-22 VTOL 2612142300-2612150500", False),
    ("VLD", "!VLD 1/1 VLD AD AP CLSD TO TGL 2612142300-2612150500", False),
    ("WSP", "!WSP 1/1 WSP AD AP CLSD TO ACFT WINGSPAN MORE THAN 118FT 2612142300-2612150500", False),
    ("AAA", "!AAA 1/1 AAA AD AP CLSD TO ALL ACFT 2612142300-2612150500", True),
    ("BBB", "!BBB 1/1 BBB AD AP CLSD 2612142300-2612150500", True),
    ("EEE", "!EEE 1/1 EEE AD AP CLSD TO ALL ACFT EXC DIVERSION 2612142300-2612150500", True),
    ("GGG", "!GGG 1/1 GGG AD AP CLSD TO ALL ACFT EXC EMERG 2612142300-2612150500", True),
    ("III", "!III 1/1 III AD AP CLSD TO AIR CARRIER ACFT 2612142300-2612150500", True),
    ("SNA", "!SNA 1/1 SNA AD AP CLSD DLY 0730-1415 2612142300-2612150500", True),
    ("JJJ", "!JJJ 1/1 JJJ AD AP CLSD EXC PPR 2612142300-2612150500", True),
    ("KKK", "!KKK 1/1 KKK AD AP CLSD TO FIXED WING 2612142300-2612150500", True),
    ("LLL", "!LLL 1/1 LLL AD AP CLSD TO CIV ACFT 2612142300-2612150500", True),
    ("MMM", "!MMM 1/1 MMM AD AP CLSD TO PUBLIC 2612142300-2612150500", True),
    ("NNN", "!NNN 1/1 NNN AD AP CLSD TO NON EMERG ACFT 2612142300-2612150500", True),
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

    def test_the_stream_readers_cases(self):
        kept = [e["airport"] for e in feeds.parse_faa(xml([(a, r) for a, r, _ in BOX2])) if e["kind"] == "closure"]
        self.assertEqual(kept, [a for a, _, closed in BOX2 if closed])

    def test_year_shows_only_when_the_end_is_in_another_year(self):
        now = datetime(2026, 12, 25, 19, 0, tzinfo=timezone.utc)
        ev = feeds.parse_faa(xml([("BOS", "BOS AD AP CLSD 2611261248-2712291800")]))[0]
        self.assertEqual(ev["fields"]["reopen_year"], "2027")
        self.assertIn("Dec 29, 2027", prerender_home.closure_listing(ev, now))
        this_year = feeds.parse_faa(xml([("BOS", "BOS AD AP CLSD 2611261248-2612291800")]))[0]
        self.assertNotIn("2026", prerender_home.closure_listing(this_year, now))


if __name__ == "__main__":
    unittest.main()
