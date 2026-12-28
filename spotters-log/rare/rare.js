(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const {page, base, type: code} = document.body.dataset;
  const query = new URLSearchParams(location.search);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const paths = {
    house: 'M3 10L12 3L21 10V20H15V14H9V20H3Z',
    database: 'M4 6C4 1 20 1 20 6S4 11 4 6ZM4 6V18C4 23 20 23 20 18V6M4 12C4 17 20 17 20 12',
    map: 'M3 5L9 3L15 5L21 3V19L15 21L9 19L3 21ZM9 3V19M15 5V21',
    info: 'M21.5 12A9.5 9.5 0 1 1 2.5 12A9.5 9.5 0 1 1 21.5 12M12 11V16M12 7.5V7.6',
    arrow: 'M3 12H20M14 6L20 12L14 18',
    left: 'M15 6L9 12L15 18',
    right: 'M9 6L15 12L9 18',
    pulse: 'M2 12H7L10 4L14 20L17 12H22',
    bars: 'M5 20V13M12 20V4M19 20V9',
    plane: 'M3 10L5 8L11 9L16.5 3.5Q21 0 21 4Q21 5 20 6L15 11L16 19L14 21L10 14L6 18L6 21L4 21L3 18L1 17L2 15L5 15L8 12Z',
    radar: 'M20.6 8A9.5 9.5 0 1 1 16 3.4M17.5 11A5.5 5.5 0 1 1 13 6.5M12 12L21 3M12 12V12.2',
    layers: 'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
    clock: 'M21.5 12A9.5 9.5 0 1 1 2.5 12A9.5 9.5 0 1 1 21.5 12M12 6V12L16 14',
    calendar: 'M7 2V6M17 2V6M3 10H21M5 4H19Q21 4 21 6V19Q21 21 19 21H5Q3 21 3 19V6Q3 4 5 4Z',
    search: 'M16 16L21 21M18 10.5A7.5 7.5 0 1 1 3 10.5A7.5 7.5 0 1 1 18 10.5',
    reset: 'M3 11A9 9 0 1 1 5.8 18M3 4V11H10',
    plus: 'M5 12H19M12 5V19', minus: 'M5 12H19',
    fit: 'M3 9V3H9M3 15V21H9M15 21H21V15M21 9V3H15',
    lock: 'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',
    sort: 'M8 9L12 5L16 9M8 15L12 19L16 15',
    down: 'M12 4V20M6 14L12 20L18 14', up: 'M12 20V4M6 10L12 4L18 10'
  };

  function icon(key) {
    if (key === 'brand') return `<svg aria-hidden="true" viewBox="0 0 44 40" fill="currentColor">
      <path d="M3 13L8 10L24 12L33 4Q38 0 42 2Q44 5 38 10L29 18L29 33L24 37L20 24L12 30L11 36L8 38L6 30L0 26L3 24L9 25L16 18Z"/>
      <path d="M2 20L10 18L12 19L6 22ZM14 35L18 29L19 32L16 36Z"/></svg>`;
    return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  }

  document.querySelectorAll('[data-icon]').forEach(el => {
    el.outerHTML = icon(el.dataset.icon);
  });

  const number = n => n.toLocaleString('en-US');
  const quantity = (n, noun) => `${number(n)} ${noun}${n === 1 ? '' : 's'}`;
  const typeURL = type => base + 'type/' + encodeURIComponent(type) + '.html';
  const typeLink = type => `<a class="code" href="${typeURL(type)}">${esc(type)}</a>`;
  const mapURL = row => base + 'map.html?sighting=' + row.index;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = text => text.slice(0, 10);

  // Keep the recorded Pacific clock time even when the reader is in another zone.
  function stamp(value, compact = false) {
    if (!value) return '—';
    const [date, time, period, zone] = value.split(' ');
    const [y, m, d] = date.split('-');
    return `<time datetime="${esc(date)}"><span>${months[+m - 1]} ${+d}${compact ? '' : ', ' + esc(y)}</span> <span>${esc(time)} ${esc(period)}${compact ? '' : ' ' + esc(zone)}</span></time>`;
  }

  function firstKey(text) {
    const [date, time, period] = text.split(' ');
    const [h, m] = time.split(':');
    const hour = +h % 12 + (period === 'PM' ? 12 : 0);
    return date + String(hour).padStart(2, '0') + m;
  }

  function lastKey(row) {
    // Complete the fractional seconds and hour-only offset for the ISO parser.
    const iso = row.last_seen_utc.replace(' ', 'T')
      .replace(/\.(\d+)(?=[+-])/, (_, digits) => '.' + digits.padEnd(3, '0'))
      .replace(/([+-]\d\d)$/, '$1:00');
    return Date.parse(iso);
  }

  function bars(list, label, amount) {
    const max = Math.max(...list.map(amount), 1);
    return list.map(item => `<li>${label(item)}<span class="rail" aria-hidden="true"><i style="width:${100 * amount(item) / max}%"></i></span><b>${number(amount(item))}</b></li>`).join('');
  }

  function show(data) {
    const types = new Map(data.types.map(type => [type.type, type]));
    const rows = data.sightings.map((row, index) => ({
      ...row, index, tier: types.get(row.type).tier, first: firstKey(row.first_seen), last: lastKey(row)
    })).sort((a, b) => b.last - a.last);
    const seen = data.types.filter(t => t.planes > 0);
    const newest = rows[0]?.last_seen;
    const tierName = row => data.labels[row.tier];
    const badge = row => `<span class="badge ${esc(row.tier)}"><span aria-hidden="true">${row.tier === 'legendary' ? '★' : '◆'}</span> ${esc(tierName(row))}</span>`;
    const group = type => rows.filter(row => row.type === type);
    const status = type => type.private ? 'Count only' : type.planes ? 'With sightings' : 'Not seen yet';
    const latest = newest ? `Last new sighting ${newest} · refreshed hourly.` : 'No sightings';
    $('refresh').textContent = latest;

    function home() {
      const stats = [
        ['plane', 'Planes counted', number(data.planes_total)],
        ['radar', 'Planes listed', number(rows.length)],
        ['layers', 'Types seen', number(seen.length)],
        ['clock', 'Newest sighting', stamp(newest)],
        ['calendar', 'Data since', stamp(data.data_since)]
      ];
      $('stats').innerHTML = stats.map(([key, label, value]) =>
        `<div><dt>${icon(key)}${label}</dt><dd>${value}</dd></div>`).join('');
      $('stats').removeAttribute('aria-busy');

      const limit = 8;
      $('newest').innerHTML = rows.slice(0, limit).map(row => `<tr>
        <td>${typeLink(row.type)}</td>
        <td class="mono"><span class="sr">${row.tail ? 'Registration' : 'Hex'} </span>${esc(row.tail || row.hex)}</td>
        <td>${esc(row.operator) || '—'}</td>
        <td>${badge(row)}</td>
        <td>${stamp(row.last_seen, true)}</td>
        <td><a class="row-link" href="${mapURL(row)}" aria-label="View ${esc(row.type)} ${esc(row.tail || row.hex)} sighting details and map">${icon('right')}</a></td>
      </tr>`).join('');
      const leaders = seen.sort((a, b) => b.planes - a.planes || a.type.localeCompare(b.type));
      $('ranking').innerHTML = bars(leaders.slice(0, limit), t => typeLink(t.type), t => t.planes);
    }

    function typePage() {
      const type = types.get(code);
      const records = group(code);
      $('type-info').innerHTML = `<div class="type-stats">${badge(type)} <strong>${quantity(type.planes, 'plane')} seen</strong></div>`;
      if (!records.length) {
        $('month-note').textContent = type.private
          ? 'Small private aircraft: we show the type and the count only.'
          : 'Not seen yet';
        $('records').hidden = true;
        return;
      }
      $('month-note').textContent = (records.length < type.planes ? `Only the ${records.length} newest planes, listed below. ` : '')
        + 'By last seen date in Pacific time';
      const byMonth = new Map();
      for (const row of records) {
        const key = row.last_seen.slice(0, 7);
        byMonth.set(key, (byMonth.get(key) || 0) + 1);
      }
      $('months').innerHTML = bars([...byMonth].reverse(), ([ym]) =>
        `<span>${months[+ym.slice(5) - 1]} ${ym.slice(0, 4)}</span>`, pair => pair[1]);
      $('type-info').insertAdjacentHTML('beforeend', `<a class="jump" href="../map.html?type=${encodeURIComponent(code)}">${icon('map')} View on map</a>`);
      recordsTable(records, false);
    }

    function recordsTable(records, typeView) {
      const sightingColumns = [
        ['type', 'Type', row => typeLink(row.type)],
        ['tail', 'Reg.'], ['hex', 'Hex'], ['callsign', 'Call sign'], ['operator', 'Operator'],
        ['place', 'Airport / city', row => [row.airport, row.city].filter(Boolean).map(esc).join('<br>'), row => row.airport || row.city],
        ['first', 'First seen', row => stamp(row.first_seen)],
        ['last', 'Last seen', row => stamp(row.last_seen)],
        ['pings', 'Pings', row => number(row.pings)],
        ['track', 'Track', row => {
          const label = row.track?.length ? quantity(row.track.length, 'point') : 'No track';
          return `<a href="${mapURL(row)}">${icon('map')} ${label}<span class="sr"> on map</span></a>`;
        }, row => row.track?.length || 0]
      ];
      const typeColumns = [
        ['type', 'Type', row => typeLink(row.type)],
        ['tier', 'Rarity', badge, tierName],
        ['planes', 'Planes seen', row => number(row.planes)],
        ['available', 'Sightings listed', row => number(group(row.type).length), row => group(row.type).length],
        ['last_seen', 'Last seen', row => stamp(row.last_seen), row => row.last_seen && firstKey(row.last_seen)],
        ['status', 'Records', status, status]
      ];
      const columns = typeView ? typeColumns : sightingColumns;
      const caption = typeView ? 'Aircraft types in the log' : 'Sightings in Pacific time';
      $('caption').textContent = caption;
      const sort = $('sort');
      let sortBy = typeView ? 'planes' : 'last';
      let ascending = false;
      let current = 0;
      const size = 20;
      let filter = () => true;

      function resetPage() {
        current = 0;
        render();
      }

      if (page === 'database') {
        const select = (id, values) => values.forEach(v => $(id).add(new Option(v, v)));
        const distinct = field => [...new Set(records.map(row => row[field]).filter(Boolean))].sort();
        $(typeView ? 'by-type' : 'by-sighting').setAttribute('aria-current', 'page');
        document.querySelectorAll('.sighting-filter').forEach(el => el.hidden = typeView);
        document.querySelectorAll('.type-filter').forEach(el => el.hidden = !typeView);
        const q = $('query');
        if (typeView) {
          $('scope').textContent = `${quantity(data.types.length, 'type')} in the index · ${number(seen.length)} seen`;
          q.placeholder = 'Type or rarity';
          select('tier', [...new Set(records.map(tierName))]);
          select('availability', [...new Set(records.map(status))]);
        } else {
          $('scope').textContent = 'The newest planes of each type, in Pacific time. See Aircraft types for full plane counts.';
          select('type', distinct('type'));
          select('operator', distinct('operator'));
          select('place', [...new Set([...distinct('airport'), ...distinct('city')])]);
          if (distinct('type').includes(query.get('type'))) $('type').value = query.get('type');
        }

        // a link can open the table with a search, for example database.html?q=B52
        q.value = (query.get('q') || '').trim().slice(0, 60);

        const matches = (id, ...fields) => !$(id).value || fields.includes($(id).value);
        filter = row => {
          const fields = [row.type, tierName(row), row.last_seen];
          if (typeView) {
            if (!matches('tier', tierName(row)) || !matches('availability', status(row))) return false;
            fields.push(status(row));
          } else {
            if (!matches('type', row.type) || !matches('operator', row.operator) ||
                !matches('place', row.airport, row.city) || day(row.last_seen) < $('start').value ||
                ($('end').value && day(row.last_seen) > $('end').value)) return false;
            fields.push(row.tail, row.hex, row.callsign, row.operator, row.airport, row.city, row.first_seen, row.pings);
          }
          const haystack = fields.join(' ').toLowerCase();
          return q.value.trim().toLowerCase().split(/\s+/).every(word => haystack.includes(word));
        };
        const controls = document.querySelectorAll('.filters input, .filters select');
        controls.forEach(control => control.addEventListener(control.tagName === 'SELECT' ? 'change' : 'input', resetPage));
        $('clear').onclick = () => {
          controls.forEach(control => control.value = '');
          resetPage();
          q.focus();
        };
      }

      $('columns').innerHTML = '<tr>' + columns.map(([key, name]) =>
        `<th scope="col"><button type="button" data-key="${key}">${name}${icon('sort')}</button></th>`).join('') + '</tr>';
      const buttons = $('columns').querySelectorAll('button');
      columns.forEach(([key, name]) => sort.add(new Option(name, key)));

      function choose(key) {
        ascending = key === sortBy ? !ascending : !['first','last','last_seen','pings','planes','available','track'].includes(key);
        sortBy = key;
        resetPage();
      }

      buttons.forEach(b => b.onclick = () => choose(b.dataset.key));
      sort.onchange = () => choose(sort.value);
      $('direction').onclick = () => choose(sortBy);
      const changePage = delta => {
        current += delta;
        render();
        $('count').tabIndex = -1;
        $('count').focus({preventScroll: true});
        $('records').scrollIntoView({block: 'start'});
      };
      $('back').onclick = () => changePage(-1);
      $('forward').onclick = () => changePage(1);

      function render() {
        const value = columns.find(col => col[0] === sortBy)[3] || (row => row[sortBy]);
        const sorted = records.filter(filter).sort((a, b) => {
          const l = value(a), r = value(b);
          if (l == null || r == null) return (l == null) - (r == null);
          return (ascending ? 1 : -1) * (typeof l === 'number' ? l - r : l.localeCompare(r));
        });
        sort.value = sortBy;
        const order = ascending ? 'ascending' : 'descending';
        const sign = ascending ? 'up' : 'down';
        $('direction').innerHTML = icon(sign) + `<span class="sr">Sorted ${order}, reverse order</span>`;
        buttons.forEach(b => {
          const active = b.dataset.key === sortBy;
          if (active) b.parentElement.setAttribute('aria-sort', order);
          else b.parentElement.removeAttribute('aria-sort');
          b.querySelector('svg').outerHTML = icon(active ? sign : 'sort');
        });
        const start = current * size;
        const slice = sorted.slice(start, start + size);
        const total = sorted.length;
        const range = total > size ? `${start + 1}–${start + slice.length} of ` : '';
        const all = page === 'type' ? types.get(code).planes : total;
        $('count').textContent = total < all ? `${number(total)} newest of ${quantity(all, 'plane')}` : range + quantity(total, typeView ? 'type' : 'sighting');
        const invalid = $('end')?.value && $('start').value > $('end').value;
        $('empty').textContent = invalid ? 'The end date must be on or after the start date.' : 'No matches. Try a different search or reset the filters.';
        $('empty').hidden = total > 0;
        $('rows').innerHTML = slice.map(row => '<tr>' + columns.map(([key, name, format]) => {
          const text = format ? format(row) : esc(row[key]);
          return `<td data-key="${key}"><span class="cell-label">${name}</span><span>${text || '—'}</span></td>`;
        }).join('') + '</tr>').join('');
        $('paging').hidden = total <= size;
        $('page-number').textContent = `${current + 1} / ${Math.ceil(total / size)}`;
        $('back').disabled = !current;
        $('forward').disabled = start + size >= total;
      }
      render();
    }

    if (page === 'home') home();
    if (page === 'type') typePage();
    if (page === 'database') {
      const typeView = query.get('view') === 'types';
      recordsTable(typeView ? data.types : rows, typeView);
    }
    if (page === 'map') {
      initMap({$, rows, query, esc, typeLink, badge, quantity, number});
    }
    if (page === 'about') {
      $('timing').textContent = `This copy of the log was built ${data.generated}.`;
      $('rarity').innerHTML = [...new Set(data.types.map(t => t.tier))].map(tier => badge({tier})).join(' ');
      $('source').textContent = data.source;
    }
  }

  fetch(base + 'rare-log.json', {credentials: 'omit', cache: 'no-store'})
    .then(response => {
      if (!response.ok) throw new Error('Log unavailable');
      return response.json();
    })
    .then(show)
    .catch(() => {
      $('error').textContent = 'The log could not load. Reload this page to try again.';
      $('error').hidden = false;
    });
})();
