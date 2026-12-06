"""AN120x: Christmas and New Year day-by-day tracker. No network."""
import unittest
from datetime import date, timedelta

from desk import holiday, season, tsa


def days(a: date, b: date) -> dict:
    out, d = {}, a
    while d <= b:
        out[d] = 2_000_000 + d.toordinal() % 97 * 7000
        d += timedelta(days=1)
    return out


def doc(counts: dict, today: date) -> dict:
    return tsa.build_full(counts, today, "2026-12-06T04:00:00Z")


class Christmas(unittest.TestCase):
    def test_a_before_the_window(self):
        today = date(2026, 12, 6)
        counts = {**days(date(2025, 12, 1), date(2026, 1, 10)), **days(date(2026, 11, 1), date(2026, 12, 5))}
        h = holiday.assemble(doc(counts, today), today, "christmas")
        self.assertEqual((h["kind"], h["name"], h["anchor"]), ("christmas", "Christmas and New Year", "2026-12-25"))
        self.assertEqual(len(h["days"]), 17)
        self.assertEqual(sum(1 for x in h["days"] if x["count"] is not None), 0)
        self.assertEqual(sum(1 for x in h["days"] if x["ly_count"] is not None), 17)
        self.assertEqual(h["counted_days"], 0)
        self.assertEqual((h["days"][0]["date"], h["days"][-1]["date"]), ("2026-12-19", "2027-01-04"))
        self.assertIs(holiday.pick(doc(counts, today), today)["kind"], "christmas")

    def test_b_in_the_window(self):
        today = date(2026, 12, 28)
        counts = {**days(date(2025, 12, 1), date(2026, 1, 10)), **days(date(2026, 11, 1), date(2026, 12, 26))}
        h = holiday.assemble(doc(counts, today), today, "christmas")
        got = [x["date"] for x in h["days"] if x["count"] is not None]
        self.assertEqual(got, [f"2026-12-{n}" for n in range(19, 27)])
        self.assertEqual(sum(1 for x in h["days"] if x["count"] is None), 9)

    def test_c_last_year_is_364_days_back(self):
        today = date(2026, 12, 28)
        counts = {**days(date(2025, 12, 1), date(2026, 1, 10)), **days(date(2026, 11, 1), date(2026, 12, 26))}
        h = holiday.assemble(doc(counts, today), today, "christmas")
        for x in h["days"]:
            d = date.fromisoformat(x["date"])
            self.assertEqual(x["ly_date"], (d - timedelta(days=364)).isoformat())
            self.assertEqual(x["ly_count"], counts[d - timedelta(days=364)])

    def test_d_marks(self):
        today = date(2026, 12, 6)
        counts = {**days(date(2025, 12, 1), date(2026, 1, 10)), **days(date(2026, 11, 1), date(2026, 12, 5))}
        h = holiday.assemble(doc(counts, today), today, "christmas")
        by = {x["date"]: x for x in h["days"]}
        self.assertEqual(by["2026-12-25"]["mark"], "Christmas Day")
        self.assertEqual(by["2027-01-01"]["mark"], "New Year's Day")
        self.assertIsNone(by["2026-12-20"]["mark"])
        ly = next(x for x in h["days"] if x["ly_date"] == "2025-12-25")
        self.assertEqual(ly["ly_mark"], "Christmas Day")
        self.assertEqual(ly["date"], "2026-12-24")

    def test_jan_uses_last_years_window(self):
        today = date(2027, 1, 2)
        counts = days(date(2025, 12, 1), date(2027, 1, 1))
        self.assertEqual(doc(counts, today)["christmas"]["date_this_year"], "2026-12-25")

    def test_e_thanksgiving_unchanged(self):
        today = date(2026, 11, 20)
        counts = {**days(date(2025, 11, 1), date(2026, 1, 10)), **days(date(2026, 11, 1), date(2026, 11, 18))}
        d = doc(counts, today)
        h = holiday.pick(d, today)
        self.assertEqual(h["kind"], "thanksgiving")
        self.assertEqual(h["thanksgiving"], "2026-11-26")
        self.assertEqual(h["name"], "Thanksgiving")
        self.assertEqual({k: v for k, v in h.items() if k not in ("kind", "name", "anchor")}, {
            k: v for k, v in holiday.assemble(d, today).items() if k not in ("kind", "name", "anchor")})
        self.assertTrue(any(x["is_thanksgiving"] and x["mark"] == "Thanksgiving" for x in h["days"]))
        self.assertEqual(h["days_to"], 6)
        self.assertEqual(len(h["days"]), 9)
        self.assertNotIn("is_thanksgiving", holiday.assemble(d, today, "christmas")["days"][0])


if __name__ == "__main__":
    unittest.main()
