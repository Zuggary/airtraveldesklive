/* "Later today": what the FAA day plan expects, read from data/plan.json (built by tools/build_plan.py).
   Shows nothing when the file is missing, old, or holds nothing for this page. */
(function () {
  "use strict";
  var MAX_AGE_MS = 3 * 3600 * 1000;

  function live(entry, now) {
    return ((entry && entry.lines) || []).filter(function (l) { return Date.parse(l.until) > now; });
  }

  function airportSentences(plan, code, now) {
    return live(plan.airports[code], now).map(function (l) { return l.text; });
  }

  function homeSentences(plan, now) {
    var out = [];
    Object.keys(plan.airports).sort().forEach(function (code) {
      live(plan.airports[code], now).forEach(function (l) {
        out.push(plan.airports[code].name + " (" + code + "): " + l.what + " is " + l.odds + " " + l.when + ".");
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
        add("p", "", "Later today, from the FAA day plan. It may not happen.", wrap);
        var list = add("ul", "", "", wrap);
        lines.forEach(function (t) { add("li", "", t, list); });
      }
      anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    })
    .catch(function () {});
})();
