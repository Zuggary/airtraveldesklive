"""AN12 item 2: the Thanksgiving card, day by day. This year against last year, from tsa.json only.

Last year's days line up by distance from Thanksgiving, so Thursday meets Thursday. A day this year with no
count yet is None (the page draws it as an empty outline, never as zero).
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Optional

from desk import season

DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _d(iso: str) -> date:
    return datetime.strptime(iso, "%Y-%m-%d").date()


def _mark(d: date) -> Optional[str]:
    """The named day inside a holiday window, else None (AN120x)."""
    if d.month == 12 and d.day == 25:
        return "Christmas Day"
    if d.month == 1 and d.day == 1:
        return "New Year's Day"
    if d == season.thanksgiving(d.year):
        return "Thanksgiving"
    return None


def assemble(tsa: Optional[dict[str, Any]], today: date, key: str = "thanksgiving") -> Optional[dict[str, Any]]:
    tg = (tsa or {}).get(key) or {}
    week = tg.get("last_year_week") or []
    if not week or not tg.get("date_this_year") or not tg.get("last_year_date"):
        return None
    tg_now, tg_ly = _d(tg["date_this_year"]), _d(tg["last_year_date"])
    if (tg_now - today).days > 60:
        return None  # the week is over and next year's is far off: see desk/season.py
    if key != "thanksgiving" and today > season._holiday(key, tg_now.year)["end"]:
        return None
    now_counts: dict[str, int] = {}
    for r in (tsa.get("last7") or []):
        if r.get("count") is not None:
            now_counts[r["date"]] = r["count"]
    for r in (tg.get("this_year_week") or []):
        if r.get("count") is not None:
            now_counts[r["date"]] = r["count"]
    if tsa.get("latest_date") and tsa.get("latest_count") is not None:
        now_counts[tsa["latest_date"]] = tsa["latest_count"]
    rec = tsa.get("record") or {}
    busiest = tg.get("busiest_date")
    days = []
    for r in week:
        ly = _d(r["date"])
        d = tg_now + (ly - tg_ly)
        iso = d.isoformat()
        row = {
            "date": iso, "dow": DOW[d.weekday()], "day": d.day,
            "count": now_counts.get(iso), "ly_date": r["date"], "ly_count": r["count"],
            "is_busiest": r["date"] == busiest,
            "is_record": rec.get("date") in (r["date"], iso),
            "mark": _mark(d), "ly_mark": _mark(ly),
        }
        if key == "thanksgiving":
            row["is_thanksgiving"] = d == tg_now
        days.append(row)
    busy = next((x for x in days if x["is_busiest"]), None)
    latest = None
    if tsa.get("latest_date") and tsa.get("latest_count") is not None:
        lc, lyc = tsa["latest_count"], tsa.get("ly_count")
        latest = {"date": tsa["latest_date"], "count": lc, "ly_date": tsa.get("ly_date"), "ly_count": lyc,
                  "pct": round((lc - lyc) / lyc * 100, 1) if lyc else None}
    return {
        "source": "TSA", "fetched_utc": tsa.get("fetched_utc"),
        **({"thanksgiving": tg_now.isoformat()} if key == "thanksgiving" else {}),
        "kind": key, "name": season._holiday(key, tg_now.year)["name"], "anchor": tg_now.isoformat(),
        "days_to": (tg_now - today).days,
        "busiest_date": busiest, "busiest_count": busy["ly_count"] if busy else None,
        "busiest_this_year_date": busy["date"] if busy else None,
        "record": {"date": rec.get("date"), "count": rec.get("count")} if rec else None,
        "latest": latest, "days": days,
        "counted_days": sum(1 for x in days if x["count"] is not None),
    }


def pick(tsa: Optional[dict[str, Any]], today: date) -> Optional[dict[str, Any]]:
    """AN120x: the one holiday card for state.holiday. Thanksgiving while its week is on or ahead, else Christmas."""
    tg = assemble(tsa, today)
    if tg and tg["days_to"] >= -4:
        return tg
    return assemble(tsa, today, "christmas") or tg
