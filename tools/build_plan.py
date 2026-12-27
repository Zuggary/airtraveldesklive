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


def zulu(day: datetime, hhmm: str) -> datetime | None:
    hours, minutes = int(hhmm[:2]), int(hhmm[2:])
    if hours > 23 or minutes > 59:
        return None
    # 00:00 to 07:59 UTC is still the evening of the same day in the United States.
    return day + timedelta(days=1 if hours < 8 else 0, hours=hours, minutes=minutes)


def window(day: datetime, text: str):
    """-> (kind, start, end) for 'AFTER 1600', 'UNTIL 1800' or '1600-1900'; None for any other form."""
    text = (text or "").strip().upper()
    close = day + timedelta(days=1, hours=8)
    found = re.fullmatch(r"(AFTER|UNTIL)\s+(\d{4})", text)
    if found:
        moment = zulu(day, found.group(2))
        if moment is None:
            return None
        return ("after", moment, close) if found.group(1) == "AFTER" else ("until", moment, moment)
    found = re.fullmatch(r"(\d{4})\s*-\s*(\d{4})", text)
    if found:
        start, end = zulu(day, found.group(1)), zulu(day, found.group(2))
        if start is None or end is None or end <= start:
            return None
        return ("between", start, end)
    return None


def clock(moment: datetime, zone: str) -> str:
    local = moment.astimezone(ZoneInfo(zone))
    hour = local.hour % 12 or 12
    minutes = f":{local.minute:02d}" if local.minute else ""
    return f"{hour}{minutes} {'AM' if local.hour < 12 else 'PM'}"


def when_words(kind: str, start: datetime, end: datetime, zone: str) -> str:
    if kind == "between":
        return f"between {clock(start, zone)} and {clock(end, zone)} {ZONE_WORDS[zone]}"
    return f"{kind} {clock(start, zone)} {ZONE_WORDS[zone]}"


def build(plan: dict, now: datetime) -> dict:
    out = {"built_at": now.isoformat(timespec="seconds"), "source": PLAN_URL, "airports": {}}
    day = advisory_day(plan.get("link", ""))
    today = now.astimezone(timezone.utc).date()
    if day is None or day.date() not in (today, today - timedelta(days=1)):
        return out
    out["advisory"] = plan.get("link", "")
    for item in plan.get("terminalPlanned") or []:
        event = EVENT.match(str(item.get("event", "")).strip().upper())
        span = window(day, str(item.get("time", "")))
        if not event or not span or now >= span[2]:
            continue
        kind, start, end = span
        for code in event.group("codes").split("/"):
            known = AIRPORTS.get(code)
            if not known or known[3] not in ZONE_WORDS:
                continue
            words = when_words(kind, start, end, known[3])
            entry = out["airports"].setdefault(code, {"name": known[0], "lines": []})
            entry["lines"].append({
                "what": WHAT[event.group("what")],
                "odds": event.group("odds").lower(),
                "when": words,
                "text": f"Later today: the FAA says {WHAT[event.group('what')]} is {event.group('odds').lower()} "
                        f"{words}. It may not happen.",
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
