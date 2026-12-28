// The map uses a local equirectangular projection. Its boundary is a concave
// hull: roll an empty circle around the outside, pivoting on recorded points.
function coverageOutline(points, radius) {
  if (points.length < 3) return [];
  const start = points.reduce((a, b) => a.x < b.x ? a : b);
  const turn = Math.PI * 2;
  const hull = [];
  let pivot = start;
  let angle = Math.PI;
  do {
    hull.push(pivot);
    let next, step = turn, arrival;
    for (const point of points) {
      const x = point.x - pivot.x, y = point.y - pivot.y;
      const distance = Math.hypot(x, y);
      if (!distance || distance > radius * 2) continue;
      const offset = Math.acos(distance / (2 * radius));
      const direction = Math.atan2(y, x);
      const rotation = (direction - offset - angle + turn * 2) % turn;
      if (rotation < step) {
        next = point;
        step = rotation;
        arrival = Math.atan2(-y, -x) + offset;
      }
    }
    if (!next) return [];
    pivot = next;
    angle = arrival;
  } while ((pivot.x !== start.x || pivot.y !== start.y) && hull.length < points.length);
  return hull;
}

function initMap({$, rows, query, esc, typeLink, badge, quantity, number}) {
  const type = $('map-type'), sighting = $('sighting'), canvas = $('map');
  const ctx = canvas.getContext('2d');
  const tracks = rows.filter(row => row.track?.length > 1);
  const lone = rows.filter(row => row.track?.length === 1);
  const missing = rows.filter(row => !row.track?.length);
  const positions = rows.flatMap(row => row.track || []);
  const lat = positions.map(p => p[0]);
  const factor = positions.length ? Math.cos((Math.max(...lat) + Math.min(...lat)) * Math.PI / 360) : 1;
  const project = ([latitude, longitude]) => ({x: longitude * factor, y: -latitude});
  const paths = new Map(rows.map(row => [row, (row.track || []).map(project)]));
  const all = [...paths.values()].flat();

  function bounds(points) {
    const x = points.map(p => p.x), y = points.map(p => p.y);
    const left = Math.min(...x), top = Math.min(...y);
    const width = Math.max(...x) - left, height = Math.max(...y) - top;
    return {x: left + width / 2, y: top + height / 2, width, height};
  }

  const area = all.length && bounds(all);
  const outline = all.length ? coverageOutline(all, area.width / 14) : [];
  let active = [], highlight = false, width, height, scale, zoom, center;
  const screen = point => [width / 2 + (point.x - center.x) * scale, height / 2 + (point.y - center.y) * scale];

  function line(points, stroke, weight, fill) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(...screen(points[0]));
    for (let i = 1; i < points.length; i++) ctx.lineTo(...screen(points[i]));
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.lineWidth = weight;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  function dot(point, size, color, ring) {
    ctx.beginPath();
    ctx.arc(...screen(point), size, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const fitScale = box => Math.min((width - 52) / box.width, (height - 60) / box.height);
  function draw() {
    ctx.clearRect(0, 0, width, height);
    if (!all.length) return;
    scale = fitScale(area) * zoom;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    line(outline, '#5d809c', 1.4, '#1c3549');
    ctx.beginPath();
    const gap = 5 / Math.pow(2, Math.floor(Math.log2(zoom)));
    const xGap = gap * factor * scale, yGap = gap * scale;
    const [x0, y0] = screen({x: 0, y: 0});
    for (let x = x0 % xGap; x < width; x += xGap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = y0 % yGap; y < height; y += yGap) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#6b8ca329';
    ctx.stroke();

    for (const row of tracks) {
      line(paths.get(row), highlight ? '#79acca45' : '#82cdf5b3', width < 500 ? 1 : 1.4);
    }
    for (const row of lone) dot(paths.get(row)[0], 4.5, '#0b1826', '#e6c2ff');
    if (highlight) {
      for (const row of active) {
        const points = paths.get(row);
        if (!points.length) continue;
        line(points, '#142131', 5);
        line(points, '#ffca53', 2.8);
        if (active.length === 1) {
          for (const point of points) dot(point, 2.6, '#ffca53', '#432e0c');
        }
        dot(points[points.length - 1], 5.5, '#ffc84b', '#101823');
      }
    }
    $('plus').disabled = zoom >= 64;
    $('minus').disabled = zoom <= 1;
  }

  function fit() {
    if (!area) return;
    const points = active.flatMap(row => paths.get(row));
    const box = points.length ? bounds(points) : area;
    center = {x: box.x, y: box.y};
    zoom = Math.min(16, Math.max(1, fitScale(box) / fitScale(area)));
    draw();
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    fit();
  }

  function changeZoom(delta) {
    zoom = Math.min(64, Math.max(1, zoom * delta));
    draw();
  }

  function pan(dx, dy) {
    center.x = Math.min(area.x + area.width / 2, Math.max(area.x - area.width / 2, center.x + dx / scale));
    center.y = Math.min(area.y + area.height / 2, Math.max(area.y - area.height / 2, center.y + dy / scale));
    draw();
  }

  // Each hit target is a polyline (or a single position) in screen pixels.
  // A type filter limits which sightings can be picked directly on the canvas.
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    let nearest, limit = event.pointerType === 'touch' ? 12 : 7;
    for (const row of rows) {
      if (type.value && type.value !== row.type) continue;
      const points = paths.get(row);
      if (!points.length) continue;
      let [ax, ay] = screen(points[0]);
      for (const point of points) {
        const [bx, by] = screen(point);
        const dx = bx - ax, dy = by - ay;
        const length2 = dx * dx + dy * dy;
        const t = length2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length2)) : 0;
        const distance = Math.hypot(x - ax - t * dx, y - ay - t * dy);
        if (distance < limit) {
          nearest = row;
          limit = distance;
        }
        ax = bx;
        ay = by;
      }
    }
    if (nearest) {
      sighting.value = String(nearest.index);
      select();
    }
  }

  if (area) {
    $('fit').onclick = fit;
    $('plus').onclick = () => changeZoom(2);
    $('minus').onclick = () => changeZoom(.5);
    let drag = null, moved;
    canvas.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      moved = false;
      drag = event;
    };
    canvas.onpointermove = event => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      if (!moved && Math.hypot(drag.clientX - event.clientX, drag.clientY - event.clientY) < 5) return;
      moved = true;
      pan(drag.clientX - event.clientX, drag.clientY - event.clientY);
      drag = event;
    };
    canvas.onpointerup = event => {
      if (drag?.pointerId === event.pointerId && !moved) pick(event);
    };
    canvas.onlostpointercapture = () => { drag = null; };
    canvas.onkeydown = event => {
      const move = {ArrowLeft: [-42, 0], ArrowRight: [42, 0], ArrowUp: [0, -42], ArrowDown: [0, 42]};
      if (!Object.hasOwn(move, event.key)) return;
      event.preventDefault();
      pan(...move[event.key]);
    };
  } else {
    canvas.hidden = true;
    document.querySelector('.tools').hidden = true;
  }

  function details(entries) {
    return '<dl>' + entries.filter(([, value]) => value != null && value !== '').map(([name, value]) =>
      `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('') + '</dl>';
  }

  const messages = [];
  if (lone.length) messages.push(`${quantity(lone.length, 'sighting')} with just one recorded position. No track line is available for these sightings.`);
  if (missing.length) messages.push(`${quantity(missing.length, 'sighting')} with no track data.`);
  $('missing').textContent = messages.join(' ');
  $('missing').hidden = !messages.length;

  function select() {
    const record = rows.find(row => String(row.index) === sighting.value);
    highlight = !!(record || type.value);
    active = record ? [record] : rows.filter(row => !type.value || row.type === type.value);
    let html;
    if (record) {
      const n = record.track?.length || 0;
      html = `<h2>${typeLink(record.type)} ${badge(record)}</h2>` + details([
        ['Registration', record.tail], ['Hex', record.hex], ['Call sign', record.callsign],
        ['Operator', record.operator], ['Airport', record.airport], ['City', record.city],
        ['First seen', record.first_seen], ['Last seen', record.last_seen],
        ['Pings', number(record.pings)], ['Track points', number(n)]
      ]);
      if (n < 2) html += `<p class="hint">${n ? 'Only one position recorded. No track line is available.' : 'No track data for this sighting.'}</p>`;
    } else {
      html = `<h2>${type.value ? typeLink(type.value) : 'Map overview'}</h2>` + details([
        ['Sightings', number(active.length)],
        ['Tracks', number(active.filter(row => row.track?.length > 1).length)],
        ['Single positions', number(active.filter(row => row.track?.length === 1).length)],
        ['No track data', number(active.filter(row => !row.track?.length).length)]
      ]) + '<p class="hint">Pick a track on the map or select a sighting above to see the record. Drag the map or use the arrow keys to pan.</p>';
    }
    $('detail').innerHTML = html;
    resize();
  }

  function options() {
    sighting.replaceChildren(new Option('All sightings', ''));
    for (const row of rows) {
      if (type.value && type.value !== row.type) continue;
      const note = row.track?.length > 1 ? '' : row.track?.length ? ' · Single position' : ' · No track';
      sighting.add(new Option(`${row.type} · ${row.tail || row.hex} · ${row.last_seen}${note}`, String(row.index)));
    }
  }

  const types = [...new Set(rows.map(row => row.type))].sort();
  types.forEach(code => type.add(new Option(code, code)));
  if (types.includes(query.get('type'))) type.value = query.get('type');
  options();
  if (query.has('sighting')) sighting.value = query.get('sighting');
  if (!sighting.value) sighting.selectedIndex = 0;
  type.onchange = () => { options(); select(); };
  sighting.onchange = select;
  $('reset').onclick = () => { type.value = ''; options(); select(); };
  select();
  new ResizeObserver(resize).observe(canvas);
}
