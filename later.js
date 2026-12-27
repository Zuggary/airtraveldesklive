/* "Later today": what the FAA day plan expects, read from data/plan.json (built by tools/build_plan.py).
   Shows nothing when the file is missing, old, or holds nothing for this page. */
(function () {
  "use strict";
  var MAX_AGE_MS = 3 * 3600 * 1000;

  function localDay(ms, tz) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
  }

  /* One planned event, said for this moment: { lead, rest } or null when it is over or cannot be said truly. */
  function say(line, tz, now) {
    if (!(Date.parse(line.until) > now)) { return null; }
    var start = Date.parse(line.start);
    var today = localDay(now, tz);
    var tomorrow = localDay(now + 24 * 3600 * 1000, tz);
    var head = line.what + " is " + line.odds + " ";
    if (line.kind === "until") {
      var day = localDay(start, tz);
      if (day !== today && day !== tomorrow) { return null; }
      return { lead: "plan", rest: head + "until " + line.at + (day === tomorrow ? " tomorrow" : "") };
    }
    if (now >= start) {
      if (line.kind === "between") { return { lead: "plan", rest: head + "between " + line.at }; }
      if (localDay(start, tz) !== today) { return null; }
      return { lead: "plan", rest: head + "from " + line.at + " on" };
    }
    var startDay = localDay(start, tz);
    var words = (line.kind === "between" ? "between " : "after ") + line.at;
    if (startDay === today) { return { lead: "later", rest: head + words }; }
    if (startDay === tomorrow) { return { lead: "tomorrow", rest: head + words }; }
    return null;
  }

  var LEADS = { later: "Later today: the FAA says ", tomorrow: "Tomorrow: the FAA says ", plan: "The FAA day plan says " };

  function said(entry, now) {
    return ((entry && entry.lines) || []).map(function (l) { return say(l, entry.tz, now); }).filter(Boolean);
  }

  function airportSentences(plan, code, now) {
    return said(plan.airports[code], now).map(function (s) { return LEADS[s.lead] + s.rest + ". It may not happen."; });
  }

  function homeSentences(plan, now) {
    var out = [];
    Object.keys(plan.airports).sort().forEach(function (code) {
      said(plan.airports[code], now).forEach(function (s) {
        var rest = s.lead === "tomorrow" ? s.rest.replace(/ (after|between) /, " tomorrow $1 ") : s.rest;
        out.push(plan.airports[code].name + " (" + code + "): " + rest + ".");
      });
    });
    return out;
  }

  function fresh(plan, now) {
    return !!(plan && plan.airports && now - Date.parse(plan.built_at) < MAX_AGE_MS);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { airportSentences: airportSentences, homeSentences: homeSentences, fresh: fresh };
    return;
  }

  var box = document.getElementById("right-now");
  var note = document.getElementById("board-note");
  var anchor = box || note;
  if (!anchor) { return; }

  function add(tag, cls, text, parent) {
    var el = document.createElement(tag);
    if (cls) { el.className = cls; }
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  fetch("/data/plan.json?ts=" + Date.now(), { cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (plan) {
      var now = Date.now();
      if (!fresh(plan, now)) { return; }
      var lines = box ? airportSentences(plan, box.getAttribute("data-code"), now) : homeSentences(plan, now);
      if (!lines.length) { return; }
      var wrap = document.createElement("div");
      wrap.id = "later-today";
      wrap.className = "later-today";
      if (box) {
        lines.forEach(function (t) { add("p", "", t, wrap); });
      } else {
        add("p", "", "From the FAA day plan. It may not happen.", wrap);
        var list = add("ul", "", "", wrap);
        lines.forEach(function (t) { add("li", "", t, list); });
      }
      anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    })
    .catch(function () {});
})();
