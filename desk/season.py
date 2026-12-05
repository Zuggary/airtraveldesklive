"""AN834: which holiday the home page talks about. One rule, from the date and the TSA counts only.

A holiday is shown as coming (or on now) when it is at most 60 days away and its travel week has not ended.
The last holiday whose week has ended is shown as a result, with its own year on every number.
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Optional

AHEAD_DAYS = 60


def thanksgiving(year: int) -> date:
    d = date(year, 11, 1)
    return d + timedelta(days=(3 - d.weekday()) % 7 + 21)


def _holiday(kind: str, year: int) -> dict[str, Any]:
    if kind == "thanksgiving":
        day, before, after = thanksgiving(year), 4, 4  # Sunday before .. Monday after
        return {"kind": kind, "year": year, "name": "Thanksgiving", "label": f"Thanksgiving {year}", "day": day,
                "start": day - timedelta(days=before), "end": day + timedelta(days=after),
                "page": None, "result_page": "/stories/thanksgiving/" if year == 2026 else None}
    day = date(year, 12, 25)  # 19 December .. 4 January
    return {"kind": kind, "year": year, "name": "Christmas and New Year", "label": f"Christmas and New Year {year}-{(year + 1) % 100:02d}",
            "day": day, "start": day - timedelta(days=6), "end": day + timedelta(days=10),
            "page": "/help/christmas.html" if year == 2026 else None, "result_page": None}


def _around(today: date) -> list[dict[str, Any]]:
    out = [_holiday(k, y) for y in range(today.year - 2, today.year + 2) for k in ("thanksgiving", "christmas")]
    return sorted(out, key=lambda h: h["day"])


def _rows(days: dict[date, int], h: dict[str, Any]) -> list[tuple[int, date, int]]:
    span = range((h["start"] - h["day"]).days, (h["end"] - h["day"]).days + 1)
    return [(k, h["day"] + timedelta(days=k), days[h["day"] + timedelta(days=k)]) for k in span if h["day"] + timedelta(days=k) in days]


def _busiest(rows: list[tuple[int, date, int]]) -> Optional[dict[str, Any]]:
    if not rows:
        return None
    _, d, n = max(rows, key=lambda r: (r[2], r[1]))
    return {"date": d.isoformat(), "count": n}


def _base(h: dict[str, Any]) -> dict[str, Any]:
    return {"kind": h["kind"], "name": h["name"], "label": h["label"], "date": h["day"].isoformat(),
            "start": h["start"].isoformat(), "end": h["end"].isoformat()}


def tile(days: dict[date, int], today: date) -> dict[str, Any]:
    holidays = _around(today)
    coming = next((h for h in holidays if h["end"] >= today), None)
    ahead = None
    if coming and (coming["day"] - today).days <= AHEAD_DAYS:
        prev = _holiday(coming["kind"], coming["year"] - 1)
        counted = _rows(days, coming)
        prev_rows = _rows(days, prev)
        full_prev = len(prev_rows) == (prev["end"] - prev["start"]).days + 1
        ahead = _base(coming)
        ahead.update({
            "page": coming["page"],
            "before_label": prev["label"],
            "before_busiest": _busiest(prev_rows) if full_prev else None,
            "latest": {"date": counted[-1][1].isoformat(), "count": counted[-1][2]} if counted else None,
        })
    ended = [h for h in holidays if h["end"] < today]
    result = None
    if ended:
        h = ended[-1]
        prev = _holiday(h["kind"], h["year"] - 1)
        rows, prev_rows = _rows(days, h), _rows(days, prev)
        n = (h["end"] - h["start"]).days + 1
        if rows:
            total = sum(r[2] for r in rows) if len(rows) == n else None
            prev_total = sum(r[2] for r in prev_rows) if len(prev_rows) == n else None
            result = _base(h)
            result.update({
                "page": h["result_page"], "busiest": _busiest(rows), "days_counted": len(rows), "days_total": n,
                "total": total, "before_label": prev["label"],
                "pct": round((total - prev_total) / prev_total * 100, 1) if total and prev_total else None,
            })
    return {"ahead": ahead, "result": result}
