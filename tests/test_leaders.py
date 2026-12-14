"""The leaders query against a real SQLite table, and the parts of the read service that are text checks."""
import re
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIB = (ROOT / "functions/_lib/leaders.js").read_text(encoding="utf-8")
SQL = dict(re.findall(r"^  (top|last): '(.*)',?$", LIB, re.M))


def table(rows):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE drops(id INTEGER PRIMARY KEY AUTOINCREMENT, t_utc TEXT NOT NULL, name TEXT, packages INTEGER NOT NULL, flight TEXT NOT NULL, place TEXT NOT NULL, seed INTEGER NOT NULL DEFAULT 0)")
    db.executemany("INSERT INTO drops(t_utc, name, packages, flight, place, seed) VALUES (?, ?, ?, 'SF1', 'idaho', ?)", rows)
    return db


class LeadersTest(unittest.TestCase):
    SINCE = "2026-12-14T08:00:00.000Z"
    ROWS = [
        ("2026-12-14T07:59:59.000Z", "Tom", 60, 0),    # yesterday: not counted
        ("2026-12-14T09:00:00.000Z", "Tom", 15, 0),
        ("2026-12-14T09:05:00.000Z", "Sam", 20, 0),
        ("2026-12-14T09:06:00.000Z", None, 60, 0),     # no name
        ("2026-12-14T09:07:00.000Z", "Elf", 60, 1),    # seed row
        ("2026-12-14T09:10:00.000Z", "Tom", 16, 0),
    ]

    def test_totals_by_name_since_the_reset(self):
        got = table(self.ROWS).execute(SQL["top"].replace("?1", ":s"), {"s": self.SINCE}).fetchall()
        self.assertEqual(got, [("Tom", 31, 2, 16), ("Sam", 20, 1, 20)])

    def test_latest_named_play_with_that_names_total(self):
        got = table(self.ROWS).execute(SQL["last"].replace("?1", ":s"), {"s": self.SINCE}).fetchone()
        self.assertEqual(got[1:3] + got[4:], ("Tom", 16, 31))

    def test_read_only_and_off_switch(self):
        api = (ROOT / "functions/api/leaders.js").read_text(encoding="utf-8")
        self.assertNotRegex(LIB + api, r"INSERT|UPDATE|DELETE|DROP |ALTER |CREATE ")
        self.assertIn("env.LEADERS === '0'", api)
        self.assertIn('LEADERS = "', (ROOT / "wrangler.toml").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
