#!/usr/bin/env python3
"""Build data/plan.json: what the FAA day plan expects later today, one sentence per airport.

Source: https://nasstatus.faa.gov/api/operations-plan (free, no key). Only planned ground stops and delay
programs at named airports are used. A line the parser does not fully understand is left out, never guessed.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_status import AIRPORTS, USER_AGENT  # noqa: E402

PLAN_URL = "https://nasstatus.faa.gov/api/operations-plan"
DEFAULT_OUTPUT = Path(__file__).resolve().parent.parent / "data" / "plan.json"

EVENT = re.compile(
    r"^-?\s*(?P<codes>[A-Z]{3}(?:/[A-Z]{3})*)\s+"
    r"(?P<what>GROUND STOP/DELAY PROGRAM|GROUND DELAY PROGRAM|GROUND STOP|DELAY PROGRAM)\s+"
    r"(?P<odds>POSSIBLE|PROBABLE|EXPECTED)\s*$"
)
WHAT = {
    "GROUND STOP/DELAY PROGRAM": "a ground stop or a delay program",
    "GROUND DELAY PROGRAM": "a ground delay program",
    "GROUND STOP": "a ground stop",
    "DELAY PROGRAM": "a delay program",
}
ZONE_WORDS = {
    "America/New_York": "Eastern",
    "America/Chicago": "Central",
    "America/Denver": "Mountain",
    "America/Phoenix": "Arizona time",
    "America/Los_Angeles": "Pacific",
    "America/Anchorage": "Alaska time",
    "Pacific/Honolulu": "Hawaii time",
}


def advisory_day(link: str) -> datetime | None:
    found = re.search(r"adv_date=(\d{2})(\d{2})(\d{4})", link or "")
    if not found:
        return None
    month, day, year = (int(x) for x in found.groups())
    try:
        return datetime(year, month, day, tzinfo=timezone.utc)
    except ValueError:
        return None


def first_from(anchor: datetime, hhmm: str) -> datetime | None:
    """The first time at or after `anchor` whose UTC clock reads hhmm."""
    hours, minutes = int(hhmm[:2]), int(hhmm[2:])
    if hours > 23 or minutes > 59:
        return None
    moment = anchor.replace(hour=hours, minute=minutes, second=0, microsecond=0)
    return moment if moment >= anchor else moment + timedelta(days=1)


def window(day: datetime, now: datetime, text: str):
    """-> (kind, start, end) for 'AFTER 1600', 'UNTIL 1800' or '1600-1900'; None for any other form.

    The feed gives no issue time, only the UTC date of the advisory. A plan looks forward, so a clock time is
    the first one on or after that date, but not more than 10 hours in the past.
    """
    text = (text or "").strip().upper()
    anchor = max(day, now.astimezone(timezone.utc) - timedelta(hours=10))
    found = re.fullmatch(r"(AFTER|UNTIL)\s+(\d{4})", text)
    if found:
        moment = first_from(anchor, found.group(2))
        if moment is None:
            return None
        if found.group(1) == "UNTIL":
            return ("until", moment, moment)
        # "after" has no end: keep it to the close of that US day, the next 08:00 UTC.
        return ("after", moment, first_from(moment + timedelta(minutes=1), "0800"))
    found = re.fullmatch(r"(\d{4})\s*-\s*(\d{4})", text)
    if found:
        start = first_from(anchor, found.group(1))
        end = first_from(start + timedelta(minutes=1), found.group(2)) if start else None
        if start is None or end is None:
            return None
        return ("between", start, end)
    return None


def clock(moment: datetime, zone: str) -> str:
    local = moment.astimezone(ZoneInfo(zone))
    hour = local.hour % 12 or 12
    minutes = f":{local.minute:02d}" if local.minute else ""
    return f"{hour}{minutes} {'AM' if local.hour < 12 else 'PM'}"


def when_words(kind: str, start: datetime, end: datetime, zone: str) -> str:
    """The clock part only; later.js puts 'after', 'from', 'until' or 'between' in front, by the reader's time."""
    if kind == "between":
        return f"{clock(start, zone)} and {clock(end, zone)} {ZONE_WORDS[zone]}"
    return f"{clock(start, zone)} {ZONE_WORDS[zone]}"


def build(plan: dict, now: datetime) -> dict:
    out = {"built_at": now.isoformat(timespec="seconds"), "source": PLAN_URL, "airports": {}}
    day = advisory_day(plan.get("link", ""))
    today = now.astimezone(timezone.utc).date()
    if day is None or day.date() not in (today, today - timedelta(days=1)):
        return out
    out["advisory"] = plan.get("link", "")
    for item in plan.get("terminalPlanned") or []:
        event = EVENT.match(str(item.get("event", "")).strip().upper())
        span = window(day, now, str(item.get("time", "")))
        # A plan covers its own US day. A clock time that lands beyond it was an old line read late: leave it out.
        if not event or not span or now >= span[2] or span[1] > day + timedelta(hours=32):
            continue
        kind, start, end = span
        for code in event.group("codes").split("/"):
            known = AIRPORTS.get(code)
            if not known or known[3] not in ZONE_WORDS:
                continue
            words = when_words(kind, start, end, known[3])
            entry = out["airports"].setdefault(code, {"name": known[0], "tz": known[3], "lines": []})
            entry["lines"].append({
                "what": WHAT[event.group("what")],
                "odds": event.group("odds").lower(),
                "kind": kind,
                "at": words,
                "start": start.isoformat(timespec="seconds"),
                "until": end.isoformat(timespec="seconds"),
            })
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUTPUT)
    args = ap.parse_args(argv)
    request = urllib.request.Request(PLAN_URL, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        plan = json.load(response)
    result = build(plan, datetime.now(timezone.utc))
    args.out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"plan.json: {len(result['airports'])} airports with a planned event")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
