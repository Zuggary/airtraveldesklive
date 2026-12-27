"""The "later today" line: parser and sentences (no network)."""
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import build_plan  # noqa: E402

LINK = "https://www.fly.faa.gov/adv/adv_otherdis.jsp?advn=91&adv_date=12272026&facId=ATCSCC"
NOW = datetime(2026, 12, 27, 14, 0, tzinfo=timezone.utc)


def plan(*items, link=LINK):
    return {"link": link, "terminalPlanned": [{"time": t, "event": e} for t, e in items]}


class PlanTests(unittest.TestCase):
    def test_times_in_the_airport_time_zone(self):
        out = build_plan.build(plan(("AFTER 1600", "-SFO GROUND STOP/DELAY PROGRAM PROBABLE")), NOW)
        line = out["airports"]["SFO"]["lines"][0]
        self.assertEqual((line["kind"], line["at"], out["airports"]["SFO"]["tz"]), ("after", "8 AM Pacific", "America/Los_Angeles"))
        self.assertEqual((line["start"][:16], line["until"][:16]), ("2026-12-27T16:00", "2026-12-28T08:00"))

    def test_several_codes_and_unknown_codes(self):
        out = build_plan.build(plan(("AFTER 1600", "-ATL/QQQ GROUND STOP POSSIBLE")), NOW)
        self.assertEqual(sorted(out["airports"]), ["ATL"])
        self.assertEqual(out["airports"]["ATL"]["lines"][0]["at"], "11 AM Eastern")

    def test_evening_hours_in_utc_are_the_same_us_day(self):
        out = build_plan.build(plan(("0100-0300", "-ORD GROUND DELAY PROGRAM POSSIBLE")), NOW)
        line = out["airports"]["ORD"]["lines"][0]
        self.assertEqual(line["at"], "7 PM and 9 PM Central")
        self.assertEqual((line["start"][:16], line["until"][:16]), ("2026-12-28T01:00", "2026-12-28T03:00"))

    def test_plan_issued_at_0030z_means_tomorrow_and_tonight(self):
        late = datetime(2026, 12, 28, 0, 30, tzinfo=timezone.utc)
        link = LINK.replace("12272026", "12282026")
        out = build_plan.build(plan(("AFTER 1600", "-SFO GROUND STOP POSSIBLE"), ("AFTER 0200", "-ORD GROUND STOP POSSIBLE"), link=link), late)
        self.assertEqual(out["airports"]["SFO"]["lines"][0]["start"][:16], "2026-12-28T16:00")
        self.assertEqual(out["airports"]["ORD"]["lines"][0]["start"][:16], "2026-12-28T02:00")

    def test_plan_issued_at_0300z(self):
        late = datetime(2026, 12, 28, 3, 0, tzinfo=timezone.utc)
        link = LINK.replace("12272026", "12282026")
        out = build_plan.build(plan(("AFTER 0200", "-SFO GROUND STOP POSSIBLE"), ("AFTER 1100", "-ORD GROUND STOP POSSIBLE"), link=link), late)
        self.assertEqual(out["airports"]["SFO"]["lines"][0]["start"][:16], "2026-12-28T02:00")
        self.assertEqual(out["airports"]["ORD"]["lines"][0]["start"][:16], "2026-12-28T11:00")

    def test_todays_plan_read_in_the_evening_does_not_become_tomorrow(self):
        evening = datetime(2026, 12, 28, 2, 30, tzinfo=timezone.utc)
        out = build_plan.build(plan(("AFTER 1600", "-SFO GROUND STOP POSSIBLE")), evening)
        self.assertEqual(out["airports"], {})

    def test_unknown_forms_are_left_out(self):
        out = build_plan.build(plan(
            ("AFTER 1600", "-GULF ROUTE CLOSURES POSSIBLE"),
            ("AFTER 1600", "-SFO CDRS/SWAP POSSIBLE"),
            ("THIS EVENING", "-SFO GROUND STOP POSSIBLE"),
            ("AFTER 2560", "-SFO GROUND STOP POSSIBLE"),
        ), NOW)
        self.assertEqual(out["airports"], {})

    def test_past_windows_and_old_plans_show_nothing(self):
        self.assertEqual(build_plan.build(plan(("UNTIL 1300", "-SFO GROUND STOP POSSIBLE")), NOW)["airports"], {})
        old = LINK.replace("12272026", "12242026")
        self.assertEqual(build_plan.build(plan(("AFTER 1600", "-SFO GROUND STOP POSSIBLE"), link=old), NOW)["airports"], {})


if __name__ == "__main__":
    unittest.main()
