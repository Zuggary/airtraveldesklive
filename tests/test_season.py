"""AN834: the home page holiday cards before, in and after a holiday week. No network."""
import unittest
from datetime import date, datetime, timedelta, timezone

from desk import holiday, season, tsa
from tools import prerender_home


def counts(last: date) -> dict:
    d, out = date(2024, 11, 1), {}
    while d <= last:
        out[d] = 2_000_000 + (d.toordinal() % 7) * 1000
        d += timedelta(days=1)
    return out


class Season(unittest.TestCase):
    def test_before_the_week(self):
        t = season.tile(counts(date(2026, 11, 12)), date(2026, 11, 14))
        self.assertEqual(t["ahead"]["label"], "Thanksgiving 2026")
        self.assertEqual(t["ahead"]["before_label"], "Thanksgiving 2025")
        self.assertIsNone(t["ahead"]["latest"])
        self.assertEqual(t["result"]["label"], "Christmas and New Year 2025-26")

    def test_in_the_week(self):
        t = season.tile(counts(date(2026, 11, 25)), date(2026, 11, 27))
        self.assertEqual(t["ahead"]["label"], "Thanksgiving 2026")
        self.assertEqual(t["ahead"]["latest"]["date"], "2026-11-25")

    def test_after_the_week_switches_to_christmas_and_shows_the_result(self):
        for today in (date(2026, 12, 1), date(2026, 12, 4)):
            t = season.tile(counts(today - timedelta(days=1)), today)
            self.assertEqual(t["ahead"]["label"], "Christmas and New Year 2026-27")
            self.assertEqual(t["ahead"]["page"], "/help/christmas.html")
            self.assertEqual(t["result"]["label"], "Thanksgiving 2026")
            self.assertEqual(t["result"]["before_label"], "Thanksgiving 2025")
            self.assertEqual(t["result"]["days_counted"], 9)
            self.assertIsNotNone(t["result"]["pct"])

    def test_partly_posted_result_has_no_total(self):
        t = season.tile(counts(date(2026, 11, 27)), date(2026, 12, 2))
        self.assertEqual(t["result"]["days_counted"], 6)
        self.assertIsNone(t["result"]["total"])
        self.assertIsNone(t["result"]["pct"])

    def test_no_holiday_within_60_days_shows_only_the_last_result(self):
        t = season.tile(counts(date(2027, 1, 20)), date(2027, 1, 21))
        self.assertIsNone(t["ahead"])
        self.assertEqual(t["result"]["label"], "Christmas and New Year 2026-27")

    def test_old_fields_never_count_down_to_next_year(self):
        today = date(2026, 12, 4)
        doc = tsa.build_full(counts(date(2026, 12, 3)), today, "2026-12-05T04:00:00Z")
        self.assertNotIn("days_to", doc["thanksgiving"])
        self.assertIsNone(holiday.assemble(doc, today))

    def test_prerendered_cards_after_the_week(self):
        today = date(2026, 12, 4)
        doc = tsa.build_full(counts(date(2026, 12, 3)), today, "2026-12-05T04:00:00Z")
        html = prerender_home.render_season(doc, datetime(2026, 12, 4, 17, tzinfo=timezone.utc))
        self.assertIn("21 days", html)
        self.assertIn("Thanksgiving 2026: how it went", html)
        self.assertNotIn("356", html)
        self.assertNotIn("last year", html.lower())

    def test_stale_data_drops_a_week_that_has_ended(self):
        doc = tsa.build_full(counts(date(2026, 11, 25)), date(2026, 11, 27), "2026-11-27T04:00:00Z")
        html = prerender_home.render_season(doc, datetime(2026, 12, 4, 17, tzinfo=timezone.utc))
        self.assertNotIn("Thanksgiving</h3>", html)


if __name__ == "__main__":
    unittest.main()
