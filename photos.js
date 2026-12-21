// Lists the Planespotters.net photos the stream card showed. Text only: names go in as text.
(async () => {
  const list = document.getElementById("ps-list");
  const note = document.getElementById("ps-note");
  try {
    const response = await fetch("data/stream-photos.json", { cache: "no-store" });
    const data = response.ok ? await response.json() : null;
    const photos = Array.isArray(data?.photos) ? data.photos : [];
    for (const item of photos) {
      if (!/^https:\/\/www\.planespotters\.net\/photo\/\d+\/[\w.-]+(\?[\w=&.%-]*)?$/.test(item?.link ?? "")) continue;
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = item.link;
      link.rel = "noopener nofollow";
      link.textContent = "Photo: " + String(item.photographer).slice(0, 60) + " / Planespotters.net";
      const when = new Date(item.seen_utc);
      row.append(link, " \u00b7 on the stream " + (isNaN(when) ? "" : when.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })));
      list.append(row);
    }
    note.hidden = list.children.length > 0;
  } catch {
    note.hidden = false;
  }
})();
