/*
 * Door dashboard - runs on Safari 12 (iOS 12.5).
 * Language level: ES2017 max. No ?. ?? class fields, object spread,
 * optional catch binding, Promise.allSettled, Array.flat.
 */
(function () {
  'use strict';

  // All personal settings (location, station, timetable) arrive encrypted in
  // data/config.enc.json and are only readable with the key from the URL.
  var C = null, TT = null;
  var DEFAULTS = {
    night: { start: '22:30', end: '05:30' },
    nightlyReload: '03:30',
    refresh: { weather: 15, transit: 2, holidays: 720, privateData: 10, version: 5 }
  };

  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DAYS_S = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var MIN = 60000;

  // ------------------------------------------------------------ helpers
  function $(id) { return document.getElementById(id); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); return x; }
  function toMin(s) { var p = s.split(':'); return parseInt(p[0], 10) * 60 + parseInt(p[1], 10); }
  function nowMin(d) { return d.getHours() * 60 + d.getMinutes(); }
  function keyToDate(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  // Returns true when the element changed.
  function setHTML(el, html) {
    if (!el || el.__h === html) return false;
    el.innerHTML = icons(html); el.__h = html;
    return true;
  }
  function daysBetween(aKey, bKey) { return Math.round((keyToDate(bKey) - keyToDate(aKey)) / 86400000); }
  function fmtDur(min) {
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }

  var store = {
    get: function (k) {
      try { var v = localStorage.getItem('dd_' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; }
    },
    set: function (k, v) {
      try { localStorage.setItem('dd_' + k, JSON.stringify(v)); } catch (e) { /* storage full / blocked */ }
    }
  };

  function fetchJSON(url, timeoutMs) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = null;
    var timeout = new Promise(function (resolve, reject) {
      timer = setTimeout(function () {
        if (ctrl) { try { ctrl.abort(); } catch (e) { /* ignore */ } }
        reject(new Error('timeout'));
      }, timeoutMs || 15000);
    });
    var opts = { cache: 'no-store', credentials: 'omit' };
    if (ctrl) opts.signal = ctrl.signal;
    var req = fetch(url, opts).then(function (r) {
      if (!r.ok) { var err = new Error('HTTP ' + r.status); err.status = r.status; throw err; }
      return r.json();
    });
    return Promise.race([req, timeout]).then(function (v) {
      clearTimeout(timer); return v;
    }, function (e) {
      clearTimeout(timer); throw e;
    });
  }

  // ------------------------------------------------------------ icons
  // The data and texts use emoji; the page draws them as one-colour shapes in the text colour.
  // Emoji without a shape here (for example in calendar titles) stay as they are.
  var CLOUD = '<path d="M13 32a9 9 0 0 1 0-18 12 12 0 0 1 22-1 9.5 9.5 0 0 1 1 19z"/>';
  var SUN = '<circle cx="24" cy="24" r="9"/><path class="l" d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/>';
  var SMALL_SUN = '<circle cx="34" cy="14" r="7"/><path class="l" d="M34 1v3M47 14h-3M43 5l-2 2M25 5l2 2"/>' +
    '<path d="M12 42a8 8 0 0 1 0-16 11 11 0 0 1 20-1 8.5 8.5 0 0 1 1 17z"/>';
  var UMBRELLA = '<path d="M4 26a20 20 0 0 1 40 0z"/><path class="l" d="M24 25v13a4 4 0 0 0 8 0M24 6V3"/>';
  var FLAKE = '<path class="l" d="M24 4v40M7 14l34 20M41 14L7 34M18 7l6 5 6-5M18 41l6-5 6 5"/>';
  var SHAPES = {
    '☀': SUN, '🌤': SMALL_SUN, '⛅': SMALL_SUN, '☁': CLOUD,
    '🌙': '<path d="M31 6a19 19 0 1 0 11 27A17 17 0 0 1 31 6z"/>',
    '🌫': '<path class="l" d="M6 14h30M12 22h30M6 30h32M14 38h26"/>',
    '🌦': CLOUD + '<path class="l" d="M19 37l-3 7M32 37l-3 7"/>',
    '🌧': CLOUD + '<path class="l" d="M14 37l-3 7M24 37l-3 7M34 37l-3 7"/>',
    '🌨': CLOUD + '<circle cx="13" cy="40" r="2.5"/><circle cx="24" cy="43" r="2.5"/><circle cx="35" cy="40" r="2.5"/>',
    '❄': FLAKE,
    '⛈': CLOUD + '<path d="M26 29l-10 10h7l-3 8 11-11h-7l5-7z" class="k"/>',
    '🌡': '<path d="M19 28V9a5 5 0 0 1 10 0v19a10 10 0 1 1-10 0z"/>',
    '☂': UMBRELLA, '🌂': UMBRELLA,
    '⚠': '<path fill-rule="evenodd" d="M24 5l21 37H3zM22 18v12h4V18zM22 33v4h4v-4z"/>',
    '🧤': '<path d="M14 33V16a9 9 0 0 1 18 0v7l3-4a4 4 0 0 1 7 4l-8 10z"/><path d="M14 36h20v8H14z"/>',
    '🧥': '<path fill-rule="evenodd" d="M17 5h14l12 7 2 27h-8l-1-17v22H12V22l-1 17H3l2-27zM23 14v30h2V14z"/>',
    '💧': '<path d="M24 4c7 11 13 17 13 25a13 13 0 0 1-26 0C11 21 17 15 24 4z"/>',
    '💨': '<path class="l" d="M4 18h24a6 6 0 1 0-6-6M4 26h34a5 5 0 1 1-5 6M4 34h18a5 5 0 1 1-5 5"/>',
    '👍': '<path class="l" d="M8 26l11 11 21-25"/>',
    '🧴': SUN,
    '👟': '<path d="M5 14c4 4 9 4 13 0l12 11c4 3 13 2 13 9H5z"/><path d="M5 37h38v4H5z"/>',
    '⏱': '<path fill-rule="evenodd" d="M19 2h10v5h-3v3a17 17 0 1 1-4 0V7h-3zM22 17v12h10v-4h-6v-8z"/>',
    '📄': '<path fill-rule="evenodd" d="M9 4h20l10 10v30H9zM15 20v3h18v-3zM15 27v3h18v-3zM15 34v3h11v-3z"/>',
    '📝': '<path d="M7 41l3-11L32 8l8 8-22 22zM34 6l3-3 8 8-3 3z"/>',
    '🎂': '<path d="M22 4h4v11h-4zM9 17h30v10H9zM5 30h38v13H5z"/>',
    '🌴': '<path d="M23 17c-4-7-12-7-17-1 6-1 10 0 14 4-6 0-10 4-10 11 4-5 8-7 12-8l-3 21h7l1-21c4 1 7 3 10 8 1-7-3-11-8-12 4-3 8-4 13-2-4-7-12-7-15-1 0-4 2-7 6-9-6-1-10 3-10 10z"/>',
    '🌿': '<path d="M42 5C20 5 8 14 8 28c0 3 1 6 2 8C15 25 22 19 32 15 22 22 14 30 9 43h5c1-2 2-4 3-6 16 2 25-10 25-32z"/>',
    '⏳': '<path d="M10 4h28v5h-3c0 8-4 12-8 15 4 3 8 7 8 15h3v5H10v-5h3c0-8 4-12 8-15-4-3-8-7-8-15h-3z"/>',
    '🚌': '<path fill-rule="evenodd" d="M8 7h32a3 3 0 0 1 3 3v27H5V10a3 3 0 0 1 3-3zM10 13v11h28V13zM10 29v4h5v-4zM33 29v4h5v-4z"/><path d="M9 38h7v5H9zM32 38h7v5h-7z"/>',
    '🔒': '<path fill-rule="evenodd" d="M13 21v-6a11 11 0 0 1 22 0v6h4v23H9V21zM18 21h12v-6a6 6 0 0 0-12 0z"/>',
    '🎉': '<path d="M24 3l6 14 15 1-11 10 3 15-13-8-13 8 3-15L3 18l15-1z"/>'
  };
  var SHAPE_RE = new RegExp('(' + Object.keys(SHAPES).join('|') + ')\\uFE0F?', 'g');
  function icons(html) {
    return html.replace(SHAPE_RE, function (all, e) {
      return '<svg class="ic" viewBox="0 0 48 48">' + SHAPES[e] + '</svg>';
    });
  }

  // Busy days: drop rows from the end until the card's content ends above its bottom edge.
  function fitCard(el, rowSelector, reserve) {
    var limit = el.getBoundingClientRect().bottom - reserve;
    for (var guard = 0; guard < 30; guard++) {
      var last = el.lastElementChild;
      while (last && /(^| )(dots|stamp)( |$)/.test(last.className)) last = last.previousElementSibling;
      if (!last || last.getBoundingClientRect().bottom <= limit) return;
      var rows = el.querySelectorAll(rowSelector);
      if (!rows.length) return;
      var row = rows[rows.length - 1], head = row.previousElementSibling, box = row.parentNode;
      var alone = head && /(^| )(evDay|dueH)( |$)/.test(head.className); // a heading without rows goes too
      box.removeChild(row);
      if (alone) box.removeChild(head);
      if (box !== el && !box.children.length) box.parentNode.removeChild(box);
    }
  }

  // ------------------------------------------------------------ state
  // Each source: { data, ts (ms of last success), err }
  var S = {};
  ['weather', 'transit', 'route', 'holidays', 'untis', 'calendar', 'wuwa'].forEach(function (k) {
    var cached = store.get(k);
    S[k] = { data: cached ? cached.data : null, ts: cached ? cached.ts : 0, err: null };
  });

  function ok(name, data, ts) {
    S[name].data = data; S[name].ts = ts || Date.now(); S[name].err = null;
    store.set(name, { data: data, ts: S[name].ts });
    renderAll(true);
  }
  function fail(name, e) {
    S[name].err = (e && e.message) || 'error';
    renderAll(true);
  }

  // "Updated 07:41" / stale warning
  function stamp(name, staleAfterMin) {
    var s = S[name];
    if (!s.ts) return '';
    var age = (Date.now() - s.ts) / MIN;
    var t = hm(new Date(s.ts));
    if (age > staleAfterMin) return '<div class="stamp stale">⚠ stale · last update ' + t + '</div>';
    return '<div class="stamp">updated ' + t + '</div>';
  }

  // ------------------------------------------------------------ weather
  var WMO = {
    0: ['☀️', 'Clear'], 1: ['🌤', 'Mostly clear'], 2: ['⛅️', 'Partly cloudy'], 3: ['☁️', 'Overcast'],
    45: ['🌫', 'Fog'], 48: ['🌫', 'Icy fog'],
    51: ['🌦', 'Light drizzle'], 53: ['🌦', 'Drizzle'], 55: ['🌧', 'Heavy drizzle'],
    56: ['🌧', 'Freezing drizzle'], 57: ['🌧', 'Freezing drizzle'],
    61: ['🌦', 'Light rain'], 63: ['🌧', 'Rain'], 65: ['🌧', 'Heavy rain'],
    66: ['🌧', 'Freezing rain'], 67: ['🌧', 'Freezing rain'],
    71: ['🌨', 'Light snow'], 73: ['🌨', 'Snow'], 75: ['❄️', 'Heavy snow'], 77: ['🌨', 'Snow grains'],
    80: ['🌦', 'Showers'], 81: ['🌧', 'Showers'], 82: ['⛈', 'Heavy showers'],
    85: ['🌨', 'Snow showers'], 86: ['❄️', 'Snow showers'],
    95: ['⛈', 'Thunderstorm'], 96: ['⛈', 'Thunderstorm, hail'], 99: ['⛈', 'Thunderstorm, hail']
  };
  function wmo(code, isDay) {
    var w = WMO[code] || ['🌡', 'Weather'];
    if (!isDay && (code === 0 || code === 1)) return ['🌙', w[1]];
    return w;
  }

  function loadWeather() {
    var w = C.weather;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + w.lat + '&longitude=' + w.lon +
      '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,precipitation' +
      '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,is_day,wind_gusts_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset' +
      '&timezone=Europe%2FBerlin&timeformat=unixtime&forecast_days=2';
    return fetchJSON(url).then(function (j) {
      if (!j || !j.current || !j.hourly) throw new Error('bad weather data');
      ok('weather', j);
    }, function (e) { fail('weather', e); });
  }

  function weatherHints(j, now) {
    var h = j.hourly, hints = [];
    var t0 = now.getTime() / 1000;
    var maxP = 0, sumR = 0, minFeel = 99, maxT = -99, snow = false, gust = 0, freezing = false, storm = false;
    var rainFrom = null;
    for (var i = 0; i < h.time.length; i++) {
      if (h.time[i] < t0 - 3600 || h.time[i] > t0 + 10 * 3600) continue;
      var p = h.precipitation_probability[i] || 0;
      if (p > maxP) maxP = p;
      if (rainFrom === null && (p >= 55 || (h.precipitation[i] || 0) >= 0.3)) rainFrom = h.time[i];
      sumR += h.precipitation[i] || 0;
      if (h.apparent_temperature[i] < minFeel) minFeel = h.apparent_temperature[i];
      if (h.temperature_2m[i] > maxT) maxT = h.temperature_2m[i];
      var c = h.weather_code[i];
      if ((c >= 71 && c <= 77) || c === 85 || c === 86) snow = true;
      if (c === 56 || c === 57 || c === 66 || c === 67) freezing = true;
      if (c >= 95) storm = true;
      if ((h.wind_gusts_10m[i] || 0) > gust) gust = h.wind_gusts_10m[i];
    }
    if (storm) hints.push('⛈ Thunderstorms expected – be careful');
    if (snow) hints.push('❄️ Snow – wear boots');
    else if (maxP >= 55 || sumR >= 1) {
      hints.push('☂️ Take an umbrella' + (rainFrom && rainFrom > t0 + 3600 ? ' (rain from ' + hm(new Date(rainFrom * 1000)) + ')' : ''));
    }
    else if (maxP >= 30 || sumR >= 0.3) hints.push('🌂 Maybe pack an umbrella');
    if (freezing || (j.current.temperature_2m <= 1 && sumR > 0)) hints.push('⚠️ Slippery – watch for ice');
    if (minFeel < 0) hints.push('🧤 Freezing – coat, hat & gloves');
    else if (minFeel < 8) hints.push('🧥 Wear a warm jacket');
    else if (minFeel < 15) hints.push('🧥 Take a jacket');
    else if (maxT >= 27) hints.push('💧 Hot – take water');
    if (gust >= 55) hints.push('💨 Strong wind (' + Math.round(gust) + ' km/h gusts)');
    if (!hints.length) hints.push('👍 No jacket or umbrella needed');
    if (j.daily && j.daily.uv_index_max && j.daily.uv_index_max[0] >= 6 && now.getHours() < 16) {
      hints.push('🧴 High UV – sunscreen');
    }
    return hints.slice(0, 2);
  }

  function renderWeather(now) {
    var el = $('weather'), j = S.weather.data;
    if (!j) {
      setHTML(el, '<div class="loading">' + (S.weather.err ? 'Weather unavailable – retrying…' : 'Loading weather…') + '</div>');
      return;
    }
    var c = j.current, w = wmo(c.weather_code, c.is_day);
    var d = j.daily;
    var hi = d ? Math.round(d.temperature_2m_max[0]) : null, lo = d ? Math.round(d.temperature_2m_min[0]) : null;
    var html = '<div class="wNow"><div class="wIcon">' + w[0] + '</div>' +
      '<div class="wTemp">' + Math.round(c.temperature_2m) + '°</div>' +
      '<div class="wMeta"><b>' + esc(w[1]) + '</b><br>Feels like ' + Math.round(c.apparent_temperature) + '°' +
      (hi !== null ? '<br>Today ' + lo + '° / ' + hi + '°' : '') +
      '<br>Wind ' + Math.round(c.wind_speed_10m) + ' km/h</div></div>';
    html += '<div class="wHint"><div>' + weatherHints(j, now).map(esc).join('</div><div>') + '</div></div>';

    // next hours
    var h = j.hourly, t0 = now.getTime() / 1000, cells = [];
    for (var i = 0; i < h.time.length && cells.length < 7; i++) {
      if (h.time[i] <= t0 - 1800) continue;
      var hw = wmo(h.weather_code[i], h.is_day[i]);
      var p = h.precipitation_probability[i];
      cells.push('<div class="wHour">' + pad(new Date(h.time[i] * 1000).getHours()) + ':00' +
        '<span class="i">' + hw[0] + '</span><span class="t">' + Math.round(h.temperature_2m[i]) + '°</span>' +
        '<span class="p">' + (p >= 10 ? p + '%' : '') + '</span></div>');
    }
    html += '<div class="wHours">' + cells.join('') + '</div>';
    if ((Date.now() - S.weather.ts) / MIN > C.refresh.weather * 3) html += stamp('weather', C.refresh.weather * 3); // no room for the normal "updated" note
    setHTML(el, html);
  }

  // ------------------------------------------------------------ transit
  function matchesDirection(texts, dirs) {
    var m = dirs || C.transit.directionMatch || [];
    if (!m.length) return true;
    for (var i = 0; i < texts.length; i++) {
      var t = String(texts[i] || '').toLowerCase();
      for (var k = 0; k < m.length; k++) if (t.indexOf(m[k].toLowerCase()) >= 0) return true;
    }
    return false;
  }

  function fromTransitous(j, dirs) {
    var out = [];
    (j.stopTimes || []).forEach(function (st) {
      var p = st.place || {};
      if (p.pickupType === 'NOT_ALLOWED') return;
      if (!matchesDirection([st.headsign, st.tripTo && st.tripTo.name], dirs)) return;
      var plan = Date.parse(p.scheduledDeparture), when = Date.parse(p.departure || p.scheduledDeparture);
      if (isNaN(plan)) return;
      var line = st.routeShortName || st.displayName || '';
      var railLine = /^(RB|RE|S|IC|ICE|EC|RS)\s?\d/i.test(line);
      out.push({
        plan: plan, when: isNaN(when) ? plan : when,
        delay: st.realTime ? Math.round(((isNaN(when) ? plan : when) - plan) / MIN) : null,
        line: line,
        dest: (st.headsign || (st.tripTo && st.tripTo.name) || '').replace(', Hauptbahnhof', ' Hbf'),
        platform: p.track || p.scheduledTrack || '',
        cancelled: !!(st.cancelled || st.tripCancelled || p.cancelled),
        bus: st.mode === 'BUS',
        replacement: st.mode === 'BUS' && railLine,
        mode: st.mode || ''
      });
    });
    return out;
  }

  function fromDBF(j, now) {
    var out = [];
    (j.departures || []).forEach(function (d) {
      var routeNames = (d.route || []).map(function (r) { return r.name; });
      if (!matchesDirection([d.destination].concat(routeNames))) return;
      if (!d.scheduledDeparture) return;
      var t = toMin(d.scheduledDeparture);
      var day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(t / 60), t % 60);
      if (day.getTime() < now.getTime() - 6 * 60 * MIN) day = new Date(day.getTime() + 86400000);
      var plan = day.getTime();
      var delay = (typeof d.delayDeparture === 'number') ? d.delayDeparture : null;
      out.push({
        plan: plan, when: plan + (delay || 0) * MIN, delay: delay,
        line: (d.train || '').replace(/^[A-Z]+\s+(?=(RB|RE|S|IC|ICE|EC|RS)\s?\d)/, ''), dest: d.destination || '', platform: d.platform || '',
        cancelled: !!d.isCancelled, bus: false, replacement: false
      });
    });
    return out;
  }

  function loadTransit() {
    var T = C.transit, now = new Date();
    var u1 = 'https://api.transitous.org/api/v5/stoptimes?stopId=' + encodeURIComponent(T.transitousStopId) + '&n=40';
    return fetchJSON(u1).then(function (j) {
      return { src: 'Transitous', deps: fromTransitous(j) };
    }).catch(function () {
      var u2 = 'https://dbf.finalrewind.org/' + encodeURIComponent(T.dbfStation) + '.json';
      return fetchJSON(u2).then(function (j) { return { src: 'DBF', deps: fromDBF(j, now) }; });
    }).then(function (r) {
      r.deps.sort(function (a, b) { return a.when - b.when; });
      ok('transit', r);
    }, function (e) { fail('transit', e); });
  }

  // ------------------------------------------------------------ school route ("To school" box)
  // config.schoolRoutes: [{ name, stopId, stop, lines:['S30'], mode:'bus'|'rail'|'',
  //   directionMatch:[...], walkMinutes, to, window:['05:30','07:45'] }]
  function routes() { return (C && C.schoolRoutes) || []; }

  function routeActive(now) {
    // Only on school days, from the window start until the first lesson.
    if (!routes().length) return false;
    var sd = schoolDay(now), start = dayStart(sd);
    if (sd.kind !== 'school' || !start) return false;
    var m = nowMin(now), from = 24 * 60;
    routes().forEach(function (r) { if (r.window) from = Math.min(from, toMin(r.window[0]) - 60); });
    return m >= from && m < toMin(start);
  }

  function loadRoutes() {
    if (!routeActive(new Date())) return Promise.resolve();
    var list = routes();
    return Promise.all(list.map(function (r, idx) {
      var u = 'https://api.transitous.org/api/v5/stoptimes?stopId=' + encodeURIComponent(r.stopId) + '&n=30' +
        '&time=' + encodeURIComponent(new Date(Date.now() - 5 * MIN).toISOString());
      return fetchJSON(u).then(function (j) {
        return fromTransitous(j, r.directionMatch).filter(function (d) {
          if (r.lines && r.lines.length) {
            var okLine = false;
            for (var k = 0; k < r.lines.length; k++) if (d.line.indexOf(r.lines[k]) === 0) okLine = true;
            if (!okLine) return false;
          }
          if (r.mode === 'bus' && !d.bus) return false;
          if (r.mode === 'rail' && d.bus) return false;
          if (r.window) {
            var dm = nowMin(new Date(d.plan));
            if (dm < toMin(r.window[0]) || dm > toMin(r.window[1])) return false;
          }
          d.route = idx;
          return true;
        });
      });
    })).then(function (lists) {
      var all = [];
      lists.forEach(function (l) { all = all.concat(l); });
      all.sort(function (a, b) { return a.when - b.when; });
      ok('route', all);
    }, function (e) { fail('route', e); });
  }

  function routeFresh() { return Date.now() - S.route.ts < 30 * MIN; }

  // Next connection you can still catch (walking time included).
  function nextRoute(now) {
    var deps = S.route.data || [], t = now.getTime();
    if (!routeFresh()) return null;
    for (var i = 0; i < deps.length; i++) {
      var d = deps[i], r = routes()[d.route];
      if (!r || d.cancelled) continue;
      if (d.when - (r.walkMinutes || 0) * MIN >= t - 30000) return { d: d, r: r };
    }
    return null;
  }

  function routeBanners(now) {
    var out = [];
    if (!routeActive(now)) return out;
    var deps = S.route.data || [], t = now.getTime();
    for (var i = 0; i < deps.length; i++) {
      var d = deps[i], r = routes()[d.route];
      if (!r || d.when < t || d.when - t > 90 * MIN) continue;
      if (d.cancelled) out.push({ cls: 'bad', text: '✕ ' + d.line + ' ' + hm(new Date(d.plan)) + ' from ' + r.stop + ' is cancelled' });
      else if (d.delay !== null && d.delay >= 5) {
        out.push({ cls: 'bad', text: '⏱ ' + d.line + ' ' + hm(new Date(d.plan)) + ' is ' + d.delay + ' min late – leave at ' +
          hm(new Date(d.when - (r.walkMinutes || 0) * MIN)) });
      }
    }
    return out.slice(0, 2);
  }

  function routeBox(now) {
    if (!routeActive(now)) return '';
    var n = nextRoute(now);
    if (!n) {
      var why = routeFresh() ? 'No usual connection left' : 'No live data';
      return S.route.ts ? '<div class="route late"><div class="rLbl">To school</div><div class="rMain">' + why + '</div>' +
        '<div class="rSub">Check the DB Navigator app</div></div>' : '';
    }
    var d = n.d, r = n.r, leaveAt = d.when - (r.walkMinutes || 0) * MIN;
    var leaveIn = Math.round((leaveAt - now.getTime()) / MIN);
    var delay = d.delay === null ? '' : d.delay > 0 ? ' <span class="late-red">+' + d.delay + '</span>' : ' <span class="ontime">on time</span>';
    var leave = leaveIn <= 0 ? '<b class="ontime">Leave now</b>' : leaveIn <= 20 ? 'Leave in <b>' + leaveIn + ' min</b>' : 'Leave at <b>' + hm(new Date(leaveAt)) + '</b>';
    return '<div class="route' + (leaveIn <= 5 ? ' soon' : '') + '"><div class="rLbl">To school</div>' +
      '<div class="rMain"><span class="dLine">' + esc(d.line) + '</span>' + hm(new Date(d.plan)) + ' ' + esc(r.stop) + delay + '</div>' +
      '<div class="rSub">' + leave + (r.to ? ' · → ' + esc(r.to) : '') + '</div></div>';
  }

  function renderTransit(now) {
    var el = $('transit'), T = C.transit, r = S.transit.data;
    var box = routeBox(now);
    var title = '<h2>Departures → ' + esc((T.directionMatch && T.directionMatch[0]) || T.stationName) + '</h2>' + box;
    if (!r) {
      setHTML(el, title + '<div class="loading">' + (S.transit.err ? 'Departures unavailable – retrying…' : 'Loading departures…') + '</div>');
      return;
    }
    var t = now.getTime(), rows = [], maxRows = box ? Math.max(3, T.maxRows - 2) : T.maxRows;
    for (var i = 0; i < r.deps.length && rows.length < maxRows; i++) {
      var d = r.deps[i];
      var mins = Math.round((d.when - t) / MIN);
      if (mins < 0) continue;
      var leave = mins - T.walkMinutes;
      var cls = 'dep' + (d.cancelled ? ' cancel' : '');
      var timeSub = '';
      if (d.cancelled) timeSub = '<small class="late-red">cancelled</small>';
      else if (d.delay !== null && d.delay > 0) timeSub = '<small class="late-red">+' + d.delay + '</small>';
      else if (d.delay === 0) timeSub = '<small class="ontime">on time</small>';
      var sub = [];
      if (d.replacement) sub.push('<span class="busTxt">🚌 Bus</span>');
      else if (d.platform) sub.push((d.bus ? 'Stop ' : 'Pl. ') + esc(d.platform));
      var inCls = 'dIn';
      if (!d.cancelled) {
        if (leave < 0) { sub.push('too late to walk'); inCls += ' late'; }
        else if (leave === 0) { sub.push('<b class="ontime">Leave now</b>'); inCls += ' go'; }
        else if (leave <= 15) { sub.push('leave in ' + leave + ' min'); if (leave <= 5) inCls += ' go'; }
        else sub.push('leave at ' + hm(new Date(d.when - T.walkMinutes * MIN)));
      }
      rows.push('<div class="' + cls + '">' +
        '<div class="dTime">' + hm(new Date(d.plan)) + timeSub + '</div>' +
        '<div class="dMain"><div class="dDest"><span class="dLine">' + esc(d.line) + '</span>' + esc(d.dest) + '</div>' +
        '<div class="dSub">' + sub.join(' · ') + '</div></div>' +
        '<div class="' + inCls + '">' + (d.cancelled ? '–' : mins === 0 ? 'now' : mins < 60 ? mins + '′' : '') + '</div>' +
        '</div>');
    }
    if (!rows.length) rows.push('<div class="empty">No departures towards ' +
      esc((T.directionMatch && T.directionMatch[0]) || '') + ' in the next hours.</div>');
    setHTML(el, title + rows.join('') + stamp('transit', 10));
  }

  // ------------------------------------------------------------ holidays
  function loadHolidays() {
    var H = C.holidays, from = dayKey(new Date()), to = dayKey(addDays(new Date(), 200));
    var q = '?countryIsoCode=' + H.country + '&subdivisionCode=' + H.subdivision +
      '&languageIsoCode=EN&validFrom=' + from + '&validTo=' + to;
    function map(type) {
      return function (arr) {
        return (arr || []).map(function (h) {
          var name = (h.name && h.name[0] && h.name[0].text) || 'Holiday';
          return { start: h.startDate, end: h.endDate, name: name, type: type };
        });
      };
    }
    // School holidays may include today, so start a few weeks back.
    var qSchool = q.replace('validFrom=' + from, 'validFrom=' + dayKey(addDays(new Date(), -30)));
    return Promise.all([
      fetchJSON('https://openholidaysapi.org/SchoolHolidays' + qSchool).then(map('school')),
      fetchJSON('https://openholidaysapi.org/PublicHolidays' + q).then(map('public'))
    ]).then(function (r) {
      ok('holidays', r[0].concat(r[1]).sort(function (a, b) { return a.start < b.start ? -1 : 1; }));
    }, function (e) { fail('holidays', e); });
  }

  function holidayOn(key) {
    var list = S.holidays.data || [];
    for (var i = 0; i < list.length; i++) if (list[i].start <= key && list[i].end >= key) return list[i];
    return null;
  }

  // ------------------------------------------------------------ private data (WebUntis / calendar)
  function b64(s) {
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function dataKey() {
    var m = /[#&]k=([^&]+)/.exec(location.hash);
    if (m) { store.set('key', decodeURIComponent(m[1])); return decodeURIComponent(m[1]); }
    return store.get('key');
  }
  var subtle = window.crypto && window.crypto.subtle;
  var privateMissing = {};

  function decrypt(obj, pass) {
    var enc = new TextEncoder();
    return subtle.digest('SHA-256', enc.encode(pass)).then(function (hash) {
      return subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['decrypt']);
    }).then(function (k) {
      return subtle.decrypt({ name: 'AES-GCM', iv: b64(obj.iv) }, k, b64(obj.ct));
    }).then(function (buf) {
      return JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    });
  }

  function loadPrivate() {
    var key = dataKey();
    if (!key || !subtle) return Promise.resolve();
    function one(name, onData) {
      return fetchJSON('data/' + name + '.enc.json?t=' + Date.now()).then(function (obj) {
        privateMissing[name] = false;
        return decrypt(obj, key);
      }).then(function (data) {
        // d.updated: when the Action fetched it, so an old file doesn't look fresh
        if (data) (onData || function (d) { ok(name, d, d.updated); })(data);
      }, function (e) {
        if (e && e.status === 404) privateMissing[name] = true;
        else if (S[name]) fail(name, e);
        else lockMsg = (e && e.name === 'OperationError') ? 'Wrong key' : lockMsg;
      });
    }
    return Promise.all([one('config', gotConfig), one('untis'), one('calendar')]);
  }

  function gotConfig(data) {
    if (!data || !data.config) return;
    var old = store.get('cfg');
    store.set('cfg', { data: data, ts: Date.now() });
    if (!C) { applyConfig(data); renderAll(true); }
    else if (old && JSON.stringify(old.data) !== JSON.stringify(data)) reloadTo(version || Date.now());
  }

  function applyConfig(data) {
    var c = data.config || {};
    C = {};
    for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) C[k] = c[k];
    if (!C.night) C.night = DEFAULTS.night;
    if (!C.nightlyReload) C.nightlyReload = DEFAULTS.nightlyReload;
    C.refresh = Object.assign({}, DEFAULTS.refresh, c.refresh || {});
    TT = data.timetable || { blocks: {}, week: {}, reminders: [] };
    setupTasks();
  }

  // ------------------------------------------------------------ school
  function staticLessons(date) {
    var day = (TT.week[date.getDay()] || []);
    return day.map(function (l) {
      var b = TT.blocks[l.block];
      return { start: b[0], end: b[1], subject: l.subject, teacher: l.teacher || '',
        room: l.room || TT.defaultRoom || '', status: 'normal', note: '' };
    });
  }

  // Returns { kind: 'school'|'weekend'|'holiday'|'free', lessons, name, src }
  function schoolDay(date) {
    var key = dayKey(date), dow = date.getDay();
    if (dow === 0 || dow === 6) return { kind: 'weekend', lessons: [] };
    var hol = holidayOn(key);
    if (hol) return { kind: 'holiday', name: hol.name, lessons: [] };
    var u = S.untis.data;
    var uFresh = u && (Date.now() - S.untis.ts) < 36 * 60 * MIN;
    if (uFresh && u.from <= key && u.to >= key) {
      var ls = (u.lessons || []).filter(function (l) { return l.date === key; });
      ls.sort(function (a, b) { return a.start < b.start ? -1 : 1; });
      if (!ls.length) return { kind: 'free', lessons: [], src: 'WebUntis' };
      return { kind: 'school', lessons: ls, src: 'WebUntis' };
    }
    var st = staticLessons(date);
    return st.length ? { kind: 'school', lessons: st, src: 'timetable' } : { kind: 'free', lessons: [] };
  }

  function activeLessons(sd) {
    return sd.lessons.filter(function (l) { return l.status !== 'cancelled'; });
  }
  function dayEnd(sd) {
    var a = activeLessons(sd);
    return a.length ? a[a.length - 1].end : null;
  }
  function dayStart(sd) {
    var a = activeLessons(sd);
    return a.length ? a[0].start : null;
  }

  function nextSchoolDay(from, maxDays) {
    for (var i = 1; i <= (maxDays || 14); i++) {
      var d = addDays(from, i), sd = schoolDay(d);
      if (sd.kind === 'school' && activeLessons(sd).length) return { date: d, sd: sd, offset: i };
    }
    return null;
  }

  function reminderFor(sd) {
    var list = TT.reminders || [];
    for (var i = 0; i < list.length; i++) {
      for (var k = 0; k < sd.lessons.length; k++) {
        if (sd.lessons[k].subject === list[i].subject && sd.lessons[k].status !== 'cancelled') return list[i];
      }
    }
    return null;
  }

  function lessonRows(sd, now, isToday) {
    var nm = nowMin(now);
    return sd.lessons.map(function (l) {
      var cls = 'les';
      if (l.status === 'cancelled') cls += ' cancelled';
      else if (l.status === 'changed') cls += ' changed';
      if (isToday && l.status !== 'cancelled') {
        if (toMin(l.end) <= nm) cls += ' done';
        else if (toMin(l.start) <= nm) cls += ' now';
      }
      var meta = [];
      if (l.status === 'cancelled') meta.push('Cancelled');
      if (l.note) meta.push(esc(l.note));
      if (l.status !== 'cancelled') {
        if (l.room) meta.push(esc(l.room));
        if (l.teacher) meta.push(esc(l.teacher));
      }
      return '<div class="' + cls + '"><div class="lTime">' + l.start + '–' + l.end + '</div>' +
        '<div class="lSub">' + esc(l.subject) + '</div><div class="lMeta">' + meta.join(' · ') + '</div></div>';
    }).join('');
  }

  function calm(icon, title, sub) {
    return '<div class="calm"><div class="big">' + icon + '</div><div class="t">' + esc(title) + '</div>' +
      '<div class="s">' + sub + '</div></div>';
  }

  // ------------------------------------------------------------ homework, exams, birthdays, countdowns
  function homeworkList() {
    var a = (S.untis.data && S.untis.data.homework) || [], b = (S.calendar.data && S.calendar.data.homework) || [];
    return a.concat(b).sort(function (x, y) { return x.due < y.due ? -1 : 1; });
  }
  function examList() {
    var a = (S.untis.data && S.untis.data.exams) || [], b = (S.calendar.data && S.calendar.data.exams) || [];
    return a.concat(b).sort(function (x, y) { return x.date < y.date ? -1 : 1; });
  }
  function hwText(h) { return (h.subject ? h.subject + ' – ' : '') + h.text; }
  function exText(x) { return (x.subject ? x.subject + ' ' : '') + x.name; }
  function shortDay(key, todayKey) {
    var off = daysBetween(todayKey, key), d = keyToDate(key);
    return off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : off < 7 ? DAYS_S[d.getDay()] : DAYS_S[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3);
  }

  // Birthdays from config ("MM-DD") and from calendar events named "...birthday" / "Geburtstag".
  function birthdayList(now) {
    var out = [], todayKey = dayKey(now), y = now.getFullYear();
    ((C && C.birthdays) || []).forEach(function (b) {
      var key = y + '-' + b.date;
      if (key < todayKey) key = (y + 1) + '-' + b.date;
      var age = b.year ? (+key.slice(0, 4) - b.year) : null;
      out.push({ name: b.name, day: key, age: age });
    });
    var ev = (S.calendar.data && S.calendar.data.events) || [];
    ev.forEach(function (e) {
      if (/birthday|geburtstag/i.test(e.title) && e.startDay >= todayKey) {
        out.push({ name: e.title.replace(/'s birthday|birthday|geburtstag( von)?/ig, '').replace(/[:\-–]+$/, '').trim() || e.title, day: e.startDay, age: null });
      }
    });
    return out.filter(function (b) { return daysBetween(todayKey, b.day) <= 30; })
      .sort(function (a, b) { return a.day < b.day ? -1 : 1; });
  }

  function countdownList(now) {
    var todayKey = dayKey(now);
    var a = ((S.calendar.data && S.calendar.data.countdowns) || []).concat((C && C.countdowns) || []);
    return a.filter(function (c) { return c.day >= todayKey; }).sort(function (x, y) { return x.day < y.day ? -1 : 1; });
  }

  function hiddenEvent(title) {
    var h = (C && C.calendarHide) || [];
    for (var i = 0; i < h.length; i++) if (title.toLowerCase().indexOf(h[i].toLowerCase()) >= 0) return true;
    return /birthday|geburtstag/i.test(title);
  }

  // Decides which day the school panel shows + banners (most urgent first). Shared with night mode.
  function schoolView(now) {
    var today = schoolDay(now), end = dayEnd(today), nm = nowMin(now), todayKey = dayKey(now);
    var view = { banners: routeBanners(now) };
    if (today.kind === 'school' && end && nm < toMin(end)) {
      view.date = now; view.sd = today; view.isToday = true;
    } else {
      var next = nextSchoolDay(now, 14);
      if (next && next.offset === 1) {
        view.date = next.date; view.sd = next.sd; view.isToday = false;
      } else {
        view.calm = true; view.today = today; view.next = next;
      }
    }
    var when = view.isToday ? 'today' : 'tomorrow';
    if (view.sd) {
      view.sd.lessons.forEach(function (l) {
        if (l.status === 'cancelled') {
          view.banners.push({ cls: 'bad', text: '✕ ' + (view.isToday ? '' : 'Tomorrow: ') + l.subject + ' ' + l.start + ' cancelled' });
        }
      });
      var key = dayKey(view.date);
      examList().forEach(function (x) { if (x.date === key) view.banners.push({ cls: 'bad', text: '📄 Exam ' + when + ': ' + exText(x) }); });
      homeworkList().forEach(function (h) { if (h.due === key) view.banners.push({ cls: 'warn', text: '📝 Due ' + when + ': ' + hwText(h) }); });
    }
    birthdayList(now).forEach(function (b) {
      if (b.day === todayKey) view.banners.push({ cls: 'info', text: '🎂 ' + b.name + (b.age ? ' turns ' + b.age : '') + ' today' });
    });
    if (view.sd) {
      var rem = reminderFor(view.sd);
      if (rem) view.banners.push({ cls: '', text: view.isToday ? rem.today : rem.tomorrow });
    }
    return view;
  }

  // "Due" + "Exams" block under the lessons: at most 3 lines.
  function dueBlock(fromKey, todayKey) {
    var lines = [], until = dayKey(addDays(keyToDate(fromKey), 7));
    homeworkList().forEach(function (h) {
      if (h.due >= fromKey && h.due <= until && lines.length < 2) {
        lines.push('<div class="dueL"><span class="dueD">' + shortDay(h.due, todayKey) + '</span>' + esc(hwText(h)) + '</div>');
      }
    });
    var ex = [];
    examList().forEach(function (x) {
      if (x.date >= todayKey && x.date <= dayKey(addDays(keyToDate(todayKey), 14)) && lines.length + ex.length < 3) {
        ex.push('<div class="dueL"><span class="dueD">' + shortDay(x.date, todayKey) + '</span>' + esc(exText(x)) + '</div>');
      }
    });
    if (!lines.length && !ex.length) return '';
    return '<div class="due">' + (lines.length ? '<div class="dueH">Due</div>' + lines.join('') : '') +
      (ex.length ? '<div class="dueH ex">Exams</div>' + ex.join('') : '') + '</div>';
  }

  function weekendExtras(now, next) {
    var out = [], todayKey = dayKey(now);
    if (next) {
      var nk = dayKey(next.date);
      homeworkList().forEach(function (h) {
        if (h.due === nk && out.length < 2) out.push('📝 Due ' + DAYS[next.date.getDay()] + ': ' + esc(hwText(h)));
      });
    }
    var j = S.weather.data;
    if (j && j.hourly && j.daily) {
      var h = j.hourly, t0 = now.getTime() / 1000, endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 22).getTime() / 1000;
      var rainAt = null;
      for (var i = 0; i < h.time.length; i++) {
        if (h.time[i] < t0 - 1800 || h.time[i] > endOfDay) continue;
        if ((h.precipitation_probability[i] || 0) >= 50) { rainAt = h.time[i]; break; }
      }
      var wx = rainAt === null ? 'Dry all day' : rainAt <= t0 ? 'Rain now' : 'Dry until ' + hm(new Date(rainAt * 1000));
      wx += ' · max ' + Math.round(j.daily.temperature_2m_max[0]) + '°';
      if (j.daily.sunset) wx += ' · sunset ' + hm(new Date(j.daily.sunset[0] * 1000));
      out.push(wx);
    }
    return out.length ? '<div class="wkx">' + out.join('<br>') + '</div>' : '';
  }

  function renderSchool(now, view) {
    var el = $('school');
    var html = '<h2>School</h2>', todayKey = dayKey(now);
    if (view.sd) {
      var sd = view.sd, start = dayStart(sd), end = dayEnd(sd);
      var head;
      if (view.isToday) {
        var left = toMin(end) - nowMin(now);
        head = nowMin(now) < toMin(start)
          ? 'Today · <b>' + start + '–' + end + '</b>'
          : 'Today · ends <b>' + end + '</b> (' + fmtDur(left) + ')';
      } else {
        head = 'Tomorrow · <b>' + start + '–' + end + '</b>';
      }
      html += '<div class="sHead">' + head + '</div>' + lessonRows(sd, now, view.isToday);
      if (!activeLessons(sd).length) html += '<div class="empty">All lessons cancelled 🎉</div>';
      html += dueBlock(dayKey(view.date), todayKey);
      html += sd.src === 'WebUntis' ? stamp('untis', 120) : '';
    } else {
      var t = view.today, next = view.next;
      var nextTxt = next
        ? 'Next school day: ' + DAYS[next.date.getDay()] + (next.offset > 6 ? ' ' + next.date.getDate() + ' ' + MONTHS[next.date.getMonth()] : '') +
          '<br>starts ' + dayStart(next.sd) + ' (' + esc(activeLessons(next.sd)[0].subject) + ')'
        : '';
      var extras = weekendExtras(now, next);
      var dow = now.getDay();
      if (t.kind === 'holiday') html += calm('🌴', t.name, nextTxt) + extras;
      else if (dow === 0 || dow === 6 || (dow === 5 && t.kind === 'school')) html += calm('🌿', dow === 5 ? 'Weekend is here' : 'Weekend – no school', nextTxt) + extras;
      else if (holidayOn(dayKey(addDays(now, 1)))) html += calm('🌴', 'Tomorrow: ' + holidayOn(dayKey(addDays(now, 1))).name, nextTxt) + extras;
      else html += calm('🌙', 'School is over', nextTxt) + extras;
    }
    if (setHTML(el, html)) fitCard(el, '.dueL', 26);
  }

  // ------------------------------------------------------------ upcoming (calendar | countdowns + birthdays + holidays)
  var upPage = 0, upPageAt = 0;

  function pageEvents(now) {
    var html = '', rows = 0, maxRows = 7;
    var cal = S.calendar.data, todayKey = dayKey(now), t = now.getTime(), lastDay = '';
    for (var i = 0; i < cal.events.length && rows < maxRows; i++) {
      var e = cal.events[i];
      if (hiddenEvent(e.title)) continue;
      var endMs = Date.parse(e.end), startMs = Date.parse(e.start);
      if (e.allDay) { if (e.endDay <= todayKey) continue; } else if (endMs < t) continue;
      var dk = e.allDay ? (e.startDay < todayKey ? todayKey : e.startDay) : dayKey(new Date(startMs));
      if (dk !== lastDay) { html += '<div class="evDay">' + shortDay(dk, todayKey) + '</div>'; lastDay = dk; }
      var when = e.allDay ? 'all day' : hm(new Date(startMs)) + (startMs <= t ? ' (now)' : '');
      html += '<div class="ev"><div class="evT">' + esc(e.title) + '</div><div class="evW">' + when +
        (e.location ? ' · ' + esc(e.location) : '') + '</div></div>';
      rows++;
    }
    return rows ? html : '<div class="empty">Nothing planned for the next days.</div>';
  }

  function inDays(todayKey, key) {
    var n = daysBetween(todayKey, key), d = keyToDate(key);
    var date = DAYS_S[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3);
    return n <= 0 ? 'today' : n === 1 ? 'tomorrow · ' + date : 'in ' + n + ' days · ' + date;
  }

  // Returns '' when there is nothing to show.
  function pageExtras(now, maxRows) {
    var todayKey = dayKey(now), html = '', rows = 0;
    var cds = countdownList(now), bds = birthdayList(now);
    var hols = (S.holidays.data || []).filter(function (h) { return h.end >= todayKey && h.type === 'school'; });
    if (cds.length) {
      html += '<div class="evDay">Countdowns</div>';
      cds.slice(0, 3).forEach(function (c) { html += '<div class="ev"><div class="evT">⏳ ' + esc(c.title) + '</div><div class="evW">' + inDays(todayKey, c.day) + '</div></div>'; rows++; });
    }
    if (bds.length) {
      html += '<div class="evDay">Birthdays</div>';
      bds.slice(0, 3).forEach(function (b) {
        html += '<div class="ev"><div class="evT">🎂 ' + esc(b.name) + (b.age ? ' (' + b.age + ')' : '') + '</div><div class="evW">' + inDays(todayKey, b.day) + '</div></div>'; rows++;
      });
    }
    if (hols.length && rows < maxRows) {
      html += '<div class="evDay">Holidays</div>';
      hols.slice(0, Math.min(2, maxRows - rows)).forEach(function (h) {
        html += '<div class="ev"><div class="evT">🌴 ' + esc(h.name) + '</div><div class="evW">' + (h.start <= todayKey ? 'now' : inDays(todayKey, h.start)) + '</div></div>';
      });
    }
    return html;
  }

  // Exams + homework due + school dates. Returns { html, soon } or null when there is nothing.
  function pageSchool(now) {
    var todayKey = dayKey(now), html = '', budget = 10;
    var exams = examList().filter(function (x) { var n = daysBetween(todayKey, x.date); return n >= 0 && n <= 42; }).slice(0, 4);
    var hw = homeworkList().filter(function (h) { var n = daysBetween(todayKey, h.due); return n >= 0 && n <= 7; }).slice(0, 2);
    var dates = ((S.calendar.data && S.calendar.data.school) || []).filter(function (d) {
      return (d.time ? d.day >= todayKey : d.endDay > todayKey) && daysBetween(todayKey, d.day) <= 28;
    });
    if (!exams.length && !hw.length && !dates.length) return null;
    if (exams.length) {
      html += '<div class="evDay ex">Exams</div>';
      exams.forEach(function (x) {
        var n = daysBetween(todayKey, x.date), d = keyToDate(x.date);
        var cls = n <= 2 ? ' bad' : n <= 7 ? ' warn' : '';
        var badge = n === 0 ? '<b class="now">Today</b>' : '<b>' + n + '</b><i>' + (n === 1 ? 'day' : 'days') + '</i>';
        html += '<div class="exR"><div class="exB' + cls + '">' + badge + '</div><div class="exI"><div class="evT">' + esc(exText(x)) +
          '</div><div class="evW">' + DAYS_S[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) +
          (x.start ? ' · ' + x.start : '') + '</div></div></div>';
        budget -= 1.5;
      });
    }
    if (hw.length && budget >= 2) {
      html += '<div class="evDay hw">Due</div>';
      hw.forEach(function (h) { html += '<div class="dueL"><span class="dueD">' + shortDay(h.due, todayKey) + '</span>' + esc(hwText(h)) + '</div>'; budget--; });
    }
    if (dates.length && budget >= 2) {
      html += '<div class="evDay">School dates</div>';
      dates.slice(0, Math.min(3, Math.floor(budget - 1))).forEach(function (d) {
        var dk = d.day < todayKey ? todayKey : d.day;
        html += '<div class="dueL"><span class="dueD">' + shortDay(dk, todayKey) + '</span>' + esc(d.title) + (d.time ? ' · ' + d.time : '') + '</div>';
      });
    }
    return { html: html, soon: exams.length > 0 && daysBetween(todayKey, exams[0].date) <= 7 };
  }

  // ------------------------------------------------------------ Wuthering Waves banners
  // Schedule lives in schedule/wuwa-banners.json (public, edit it when new phases are announced).
  function loadWuwa() {
    return fetchJSON('schedule/wuwa-banners.json?t=' + Date.now()).then(function (j) {
      if (!j || !j.phases) throw new Error('no phases');
      ok('wuwa', j);
    }, function (e) { fail('wuwa', e); });
  }

  // "2026-12-03T10:00" is server time, "2026-11-12T11:00+08:00" is a global moment.
  function wwTime(s, off) {
    var iso = /([zZ]|[+-]\d\d:?\d\d)$/.test(s) ? s : s + off;
    iso = iso.replace(/T(\d\d:\d\d)([zZ+-])/, 'T$1:00$2'); // Safari 12 wants seconds
    return Date.parse(iso);
  }

  // { cur, next: [...] } or null. Guesses the next phase when the file has run out.
  function wwPhases(now) {
    var j = S.wuwa.data;
    if (!j || !j.phases || !j.phases.length) return null;
    var off = (C && C.wuwaServer) || j.serverOffset || '+08:00', t = now.getTime();
    var list = j.phases.map(function (p) {
      return { version: p.version, phase: p.phase, featured: p.featured || [], tentative: !!p.tentative, t: wwTime(p.start, off) };
    }).filter(function (p) { return !isNaN(p.t); }).sort(function (a, b) { return a.t - b.t; });
    if (!list.length) return null;
    var cur = null, next = [];
    list.forEach(function (p) { if (p.t <= t) cur = p; else next.push(p); });
    if (!next.length) {
      var step = (j.phaseDays || 21) * 86400000, g = list[list.length - 1].t;
      while (g <= t) g += step;
      next.push({ version: '', phase: 0, featured: [], tentative: true, guess: true, t: g });
    }
    return { cur: cur, next: next };
  }

  function wwLeft(ms) {
    var m = Math.max(1, Math.ceil(ms / MIN)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + (m % 60) + 'm' : m + 'm';
  }
  function wwWhen(t) {
    var d = new Date(t);
    return DAYS_S[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + hm(d);
  }
  function wwNames(p) {
    if (p.guess) return 'Next banners (estimated)';
    return p.featured.length ? esc(p.featured.join(', ')) + (p.tentative ? '?' : '') : 'New banners';
  }
  function wwLabel(p) { return p.version ? 'v' + esc(p.version) + (p.phase ? ' Phase ' + p.phase : '') : ''; }

  // Returns { html, soon } or null.
  function pageWuwa(now) {
    var w = wwPhases(now);
    if (!w) return null;
    var n = w.next[0], ms = n.t - now.getTime(), days = Math.floor(ms / 86400000);
    var badge = days >= 2 ? '<b>' + days + '</b><i>days</i>'
      : ms >= 3600000 ? '<b>' + Math.floor(ms / 3600000) + '</b><i>hours</i>'
      : '<b>' + Math.max(1, Math.ceil(ms / MIN)) + '</b><i>min</i>';
    var lbl = wwLabel(n);
    var html = '<div class="evDay ww">Wuthering Waves</div>' +
      '<div class="exR"><div class="exB ww' + (ms < 86400000 ? ' warn' : '') + '">' + badge + '</div><div class="exI">' +
      '<div class="evT">' + wwNames(n) + '</div><div class="evW">' + (lbl ? lbl + ' · ' : '') + wwWhen(n.t) +
      '</div><div class="wwIn">starts in ' + wwLeft(ms) + '</div></div></div>';
    if (w.next[1]) {
      var n2 = w.next[1];
      html += '<div class="ev"><div class="evT">Then: ' + wwNames(n2) + '</div><div class="evW">' +
        (wwLabel(n2) ? wwLabel(n2) + ' · ' : '') + wwWhen(n2.t) + '</div></div>';
    }
    if (w.cur) {
      html += '<div class="ev"><div class="evT">Now: ' + wwNames(w.cur) + '</div><div class="evW">' +
        (wwLabel(w.cur) ? wwLabel(w.cur) + ' · ' : '') + 'until ' + wwWhen(n.t) + '</div></div>';
    }
    return { html: html, soon: ms < 86400000 };
  }

  function renderUpcoming(now) {
    var el = $('upcoming'), html = '<h2>Coming up</h2>';
    var cal = S.calendar.data;
    var extras = pageExtras(now, 6), school = pageSchool(now), wuwa = pageWuwa(now);
    var pages = [];
    if (cal && cal.events) pages.push(pageEvents(now));
    if (extras) pages.push(extras);
    if (wuwa) { if (wuwa.soon) pages.unshift(wuwa.html); else pages.push(wuwa.html); } // banners within a day: show first
    if (school) { if (school.soon) pages.unshift(school.html); else pages.push(school.html); } // exam within a week: show it first
    if (!pages.length) pages.push('<div class="empty">Nothing coming up.</div>');
    if (upPage >= pages.length) upPage = 0;
    html += pages[upPage];
    if (pages.length > 1) {
      html += '<div class="dots">' + pages.map(function (p, i) { return '<i' + (i === upPage ? ' class="on"' : '') + '></i>'; }).join('') + '</div>';
    } else {
      html += cal ? stamp('calendar', 120) : stamp('holidays', 60 * 48);
    }
    el.__pages = pages.length;
    if (setHTML(el, html)) fitCard(el, '.ev, .exR, .dueL', 26);
  }

  // Switch "Coming up" pages every 15 s.
  function rotatePages(now) {
    var el = $('upcoming');
    if (!el || !el.__pages || el.__pages < 2 || document.body.className === 'night') return;
    if (now.getTime() - upPageAt < 15000) return;
    upPageAt = now.getTime();
    upPage = (upPage + 1) % el.__pages;
    try { renderUpcoming(now); } catch (e) { showErr(e); }
  }

  // ------------------------------------------------------------ clock, banners, night
  function isNight(now) {
    if (/[#&]night=1/.test(location.hash)) return true; // preview: add #night=1 to the URL
    var nt = C ? C.night : DEFAULTS.night;
    var a = toMin(nt.start), b = toMin(nt.end), m = nowMin(now);
    return a > b ? (m >= a || m < b) : (m >= a && m < b);
  }
  var wakeUntil = 0, wokenAt = 0;

  // Short quotes from philosophy, science and psychology, one per day (mixed so neighbours differ).
  var QUOTES = [
    ['The unexamined life is not worth living.', 'Socrates'],
    ['Nothing in life is to be feared, it is only to be understood.', 'Marie Curie'],
    ['When we are no longer able to change a situation, we are challenged to change ourselves.', 'Viktor Frankl'],
    ['Life can only be understood backwards; but it must be lived forwards.', 'Søren Kierkegaard'],
    ['We are a way for the cosmos to know itself.', 'Carl Sagan'],
    ['Everything that lives is designed to end.', '2B, NieR:Automata'],
    ['The curious paradox is that when I accept myself just as I am, then I can change.', 'Carl Rogers'],
    ['We suffer more often in imagination than in reality.', 'Seneca'],
    ['The first principle is that you must not fool yourself – and you are the easiest person to fool.', 'Richard Feynman'],
    ['Who looks outside, dreams; who looks inside, awakes.', 'C. G. Jung'],
    ['One must imagine Sisyphus happy.', 'Albert Camus'],
    ['Because that’s what Himmel the Hero would have done.', 'Frieren, Frieren: Beyond Journey’s End'],
    ['If I have seen further, it is by standing on the shoulders of giants.', 'Isaac Newton'],
    ['Nothing in life is as important as you think it is, while you are thinking about it.', 'Daniel Kahneman'],
    ['The limits of my language mean the limits of my world.', 'Ludwig Wittgenstein'],
    ['The important thing is not to stop questioning.', 'Albert Einstein'],
    ['What a man can be, he must be.', 'Abraham Maslow'],
    ['This is somewhere to be. This is all you have, but it’s still something.', 'Volition, Disco Elysium'],
    ['It is not that we have a short time to live, but that we waste a lot of it.', 'Seneca'],
    ['Science is a way of thinking much more than it is a body of knowledge.', 'Carl Sagan'],
    ['The art of being wise is the art of knowing what to overlook.', 'William James'],
    ['Men are disturbed not by things, but by the opinions about things.', 'Epictetus'],
    ['Chance favours only the prepared mind.', 'Louis Pasteur'],
    ['The Fool that doesn’t belong to this era; the mysterious ruler above the gray fog.', 'Lord of the Mysteries'],
    ['We cannot change anything until we accept it.', 'C. G. Jung'],
    ['He who has a why to live can bear almost any how.', 'Friedrich Nietzsche'],
    ['What I cannot create, I do not understand.', 'Richard Feynman'],
    ['If the only tool you have is a hammer, it is tempting to treat everything as if it were a nail.', 'Abraham Maslow'],
    ['In the midst of winter, I found there was, within me, an invincible summer.', 'Albert Camus'],
    ['The most beautiful thing we can experience is the mysterious.', 'Albert Einstein'],
    ['Knowing your own darkness is the best method for dealing with the darknesses of other people.', 'C. G. Jung'],
    ['Waste no more time arguing what a good man should be. Be one.', 'Marcus Aurelius'],
    ['A future is not given to you. It is something you must take for yourself.', 'Pod 042, NieR:Automata'],
    ['Extraordinary claims require extraordinary evidence.', 'Carl Sagan'],
    ['All of humanity’s problems stem from man’s inability to sit quietly in a room alone.', 'Blaise Pascal'],
    ['Nature uses only the longest threads to weave her patterns.', 'Richard Feynman'],
    ['Becoming is better than being.', 'Carol Dweck'],
    ['Man is condemned to be free.', 'Jean-Paul Sartre'],
    ['I knew human lives were short. So why didn’t I try to get to know him better?', 'Frieren, Frieren: Beyond Journey’s End'],
    ['The universe is under no obligation to make sense to you.', 'Neil deGrasse Tyson'],
    ['The mind is not a vessel to be filled, but a fire to be kindled.', 'Plutarch'],
    ['The happiness of your life depends upon the quality of your thoughts.', 'Marcus Aurelius'],
    ['Look up at the stars and not down at your feet.', 'Stephen Hawking'],
    ['Freedom is what you do with what’s been done to you.', 'Jean-Paul Sartre'],
    ['Doubt is not a pleasant condition, but certainty is absurd.', 'Voltaire'],
    ['There is nothing. Only warm, primordial blackness.', 'Ancient Reptilian Brain, Disco Elysium'],
    ['Equipped with his five senses, man explores the universe around him and calls the adventure Science.', 'Edwin Hubble'],
    ['Whereof one cannot speak, thereof one must be silent.', 'Ludwig Wittgenstein'],
    ['No man ever steps in the same river twice.', 'Heraclitus'],
    ['Imagination is more important than knowledge.', 'Albert Einstein'],
    ['Dwell on the beauty of life. Watch the stars, and see yourself running with them.', 'Marcus Aurelius'],
    ['The starry heavens above me and the moral law within me.', 'Immanuel Kant'],
    ['There is grandeur in this view of life.', 'Charles Darwin'],
    ['Praise the Sun!', 'Derrick Berg, Lord of the Mysteries'],
    ['The only thing I know is that I know nothing.', 'Socrates']
  ];

  function renderClock(now, view) {
    setHTML($('clock'), hm(now));
    setHTML($('date'), DAYS[now.getDay()] + ', ' + now.getDate() + ' ' + MONTHS[now.getMonth()]);
    var b = view.banners.slice(0, 3).map(function (x) {
      return '<div class="banner ' + x.cls + '">' + esc(x.text) + '</div>';
    });
    // The quote always shows; the more banners above it, the smaller the clock and the quote.
    $('clockBox').className = 'card with' + b.length;
    var day = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(now.getFullYear(), 0, 1)) / 86400000);
    var q = QUOTES[day % QUOTES.length];
    b.push('<div class="quote' + (b.length ? ' small' : '') + '">“' + esc(q[0]) + '”<span>– ' + esc(q[1]) + '</span></div>');
    setHTML($('banners'), b.join(''));
  }

  // Small dot bottom right: green = all fresh, orange = one source stale, red = several.
  function renderHealth(now) {
    var night = document.body.className === 'night', stale = [];
    function chk(name, maxMin, need) {
      if (!need) return;
      if (!S[name].ts || (Date.now() - S[name].ts) / MIN > maxMin) stale.push(name);
    }
    chk('weather', 60, true);
    chk('transit', 15, !night && !!(C && C.transit));
    chk('holidays', 60 * 48, true);
    chk('untis', 120, !!S.untis.ts);
    chk('calendar', 120, !!S.calendar.ts);
    var el = $('health');
    if (!el) return;
    el.className = stale.length === 0 ? 'ok' : stale.length === 1 ? 'warn' : 'bad';
    el.title = stale.length ? 'stale: ' + stale.join(', ') : 'all data fresh';
  }

  function renderNight(now) {
    setHTML($('nClock'), hm(now));
    setHTML($('nDate'), DAYS[now.getDay()] + ', ' + now.getDate() + ' ' + MONTHS[now.getMonth()]);
    var info = [];
    var w = S.weather.data;
    if (w && w.current) info.push(wmo(w.current.weather_code, 0)[0] + ' ' + Math.round(w.current.temperature_2m) + '°');
    // After midnight "today" is the relevant school day, before midnight "tomorrow".
    var base = now.getHours() < 12 ? addDays(now, -1) : now;
    var next = nextSchoolDay(base, 7);
    if (next) {
      var lbl = next.offset === 1 ? (now.getHours() < 12 ? 'Today' : 'Tomorrow') : DAYS[next.date.getDay()];
      info.push(lbl + ': school ' + dayStart(next.sd) + '–' + dayEnd(next.sd));
      var rem = reminderFor(next.sd);
      if (rem && next.offset === 1) info.push(lbl === 'Today' ? rem.today : rem.tomorrow);
    }
    setHTML($('nInfo'), info.map(esc).join('<br>'));
  }

  // ------------------------------------------------------------ main loop
  var lastMinute = -1;
  function renderAll(force) {
    var now = new Date();
    var m = now.getHours() * 60 + now.getMinutes();
    if (!force && m === lastMinute) return;
    lastMinute = m;
    if (!C) { renderLocked(now); return; }
    var night = isNight(now) && Date.now() > wakeUntil;
    document.body.className = night ? 'night' : '';
    try {
      if (night) { renderNight(now); return; }
      var view = schoolView(now);
      renderClock(now, view);
      renderWeather(now);
      renderTransit(now);
      renderSchool(now, view);
      renderUpcoming(now);
      renderHealth(now);
      renderScene(now);
    } catch (e) { showErr(e); }
  }

  // ------------------------------------------------------------ background scene (drawn by js/scene.js)
  // Preview any mix with #scene=dusk,snow,winter,train in the URL (any order).
  function sceneState(now) {
    var j = S.weather.data, t = now.getTime() / 1000;
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000;
    var rise = j && j.daily ? j.daily.sunrise[0] : today + 7 * 3600;
    var set = j && j.daily ? j.daily.sunset[0] : today + 17 * 3600;
    var st = {
      time: t < rise - 1800 || t > set + 1800 ? 'night' : t < rise + 3600 ? 'dawn' : t > set - 3600 ? 'dusk' : 'day',
      weather: j && j.current ? Scene.weather(j.current.weather_code) : 'clear',
      season: Scene.season(now.getMonth()),
      train: trainDue(now)
    };
    st.cold = st.season === 'winter' && !!(j && j.current) && j.current.temperature_2m <= 0;
    var m = /[#&]scene=([^&]+)/.exec(location.hash);
    if (m) {
      st.train = st.cold = false;
      m[1].split(',').forEach(function (w) {
        if (/^(dawn|day|dusk|night)$/.test(w)) st.time = w;
        else if (/^(clear|partly|cloudy|fog|rain|snow|storm)$/.test(w)) st.weather = w;
        else if (/^(spring|summer|autumn|winter)$/.test(w)) st.season = w;
        else if (w === 'train' || w === 'cold') st[w] = true;
      });
    }
    return st;
  }

  // The train runs along the lake while it is 0 to 5 minutes until you have to leave.
  function trainDue(now) {
    var t = now.getTime(), leaveAt = null;
    if (routeActive(now)) {
      var n = nextRoute(now);
      if (n) leaveAt = n.d.when - (n.r.walkMinutes || 0) * MIN;
    } else if (S.transit.data && t - S.transit.ts < 10 * MIN) {
      S.transit.data.deps.some(function (d) {
        var at = d.when - C.transit.walkMinutes * MIN;
        if (d.cancelled || at < t - 30000) return false;
        leaveAt = at;
        return true;
      });
    }
    return leaveAt !== null && leaveAt - t <= 5 * MIN + 30000;
  }

  var sceneKey = '';
  function renderScene(now) {
    var st = sceneState(now), key = [st.time, st.weather, st.season, st.cold].join();
    if (key !== sceneKey) { // redrawn only when the conditions change, a few times a day
      sceneKey = key;
      var d = Scene.draw(st);
      $('sBack').innerHTML = d.back;
      $('sMid').innerHTML = d.mid;
      $('sTrain').innerHTML = d.train;
      $('sFall').style.backgroundImage = d.fall ? 'url("data:image/svg+xml,' + encodeURIComponent(d.fall) + '")' : 'none';
      $('sTwigs').innerHTML = d.twigs.map(function (w) {
        return '<div style="left:' + w.x + 'px;top:' + w.y + 'px;width:' + w.w + 'px;height:' + w.h + 'px">' + w.svg + '</div>';
      }).join('');
    }
    $('day').className = 't-' + st.time + ' w-' + st.weather + (st.train ? ' train' : '') + (store.get('still') ? ' still' : '');
  }

  // Tapping the clock stops or starts all movement in the scene. Remembered on this device.
  function toggleMotion() {
    if (!C || Date.now() - wokenAt < 1500) return; // this tap only woke the screen
    var still = !store.get('still');
    store.set('still', still);
    renderScene(new Date());
    $('date').textContent = still ? 'Movement off' : 'Movement on';
    setTimeout(function () { $('date').__h = null; renderAll(true); }, 2000);
  }

  // Night screen stars: one dot whose box-shadow list draws a few hundred, brighter near the top.
  function makeStars() {
    var el = $('stars');
    if (!el) return;
    var s = [];
    for (var i = 0; i < 420; i++) {
      var y = Math.pow(Math.random(), 1.4) * 768;
      var a = (0.15 + Math.random() * 0.5) * (1 - y / 1100);
      var big = Math.random() < 0.1;
      s.push(Math.round(Math.random() * 1024) + 'px ' + Math.round(y) + 'px ' + (big ? '2px 1px' : '0 0') +
        ' rgba(200,210,255,' + (big ? a + 0.15 : a).toFixed(2) + ')');
    }
    el.style.boxShadow = s.join(',');
  }

  // Without a valid key: only a clock and a lock symbol. Nothing personal.
  var lockMsg = '';
  function renderLocked(now) {
    document.body.className = 'night';
    setHTML($('nClock'), hm(now));
    setHTML($('nDate'), DAYS[now.getDay()] + ', ' + now.getDate() + ' ' + MONTHS[now.getMonth()]);
    setHTML($('nInfo'), dataKey() ? (lockMsg ? '🔒 ' + esc(lockMsg) : 'Loading…') : '🔒');
  }

  // Tasks: run every N minutes (slower at night). "running" prevents overlaps.
  // Before the config is decrypted only the config + version checks run.
  var tasks = [
    { fn: loadPrivate, every: 1, night: 1 },
    { fn: checkVersion, every: 5, night: 5 }
  ];
  function setupTasks() {
    tasks = [
      { fn: loadWeather, every: C.refresh.weather, night: 60 },
      { fn: loadTransit, every: C.refresh.transit, night: 0 },
      { fn: loadRoutes, every: C.refresh.transit, night: C.refresh.transit },
      { fn: loadHolidays, every: C.refresh.holidays, night: C.refresh.holidays },
      { fn: loadWuwa, every: 180, night: 180 },
      { fn: loadPrivate, every: C.refresh.privateData, night: 60 },
      { fn: checkVersion, every: C.refresh.version, night: C.refresh.version }
    ];
    tasks.forEach(function (t) { t.last = 0; t.running = false; });
    nightlyAt = nextNightly();
  }
  tasks.forEach(function (t) { t.last = 0; t.running = false; });

  function runTasks(now) {
    var night = isNight(now) && Date.now() > wakeUntil;
    tasks.forEach(function (t) {
      var every = night ? t.night : t.every;
      if (!every || t.running) return;
      if (Date.now() - t.last < every * MIN) return;
      t.running = true; t.last = Date.now();
      var p;
      try { p = t.fn(); } catch (e) { p = null; showErr(e); }
      Promise.resolve(p).then(function () { t.running = false; }, function () { t.running = false; });
    });
  }

  // ------------------------------------------------------------ updates + reloads
  var version = window.BOOT_VERSION;
  function reloadTo(v) {
    // &t= makes the address new every time: if only the #... part matches, the browser doesn't reload.
    var url = location.pathname + '?v=' + encodeURIComponent(v) + '&t=' + Date.now() + location.hash;
    location.replace(url);
  }
  function checkVersion() {
    return fetchJSON('version.json?t=' + Date.now(), 10000).then(function (j) {
      if (!j || !j.version) return;
      if (!version) { version = j.version; return; }
      if (j.version !== version) reloadTo(j.version);
    }, function () { /* offline: keep running */ });
  }
  var bootTime = Date.now();
  function nextNightly() {
    var t = toMin((C && C.nightlyReload) || DEFAULTS.nightlyReload), d = new Date();
    var at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(t / 60), t % 60).getTime();
    return at <= bootTime + 30 * MIN ? at + 86400000 : at;
  }
  var nightlyAt = nextNightly();
  var nightlyBusy = false;
  function nightly() {
    if (Date.now() < nightlyAt || nightlyBusy) return;
    nightlyBusy = true;
    // Only reload when the server is reachable, otherwise Safari shows an error page forever.
    fetchJSON('version.json?t=' + Date.now(), 10000).then(function (j) {
      reloadTo((j && j.version) || version || Date.now());
    }, function () {
      nightlyAt = Date.now() + 10 * MIN; nightlyBusy = false;
    });
  }

  // ------------------------------------------------------------ errors, burn-in, touch
  var errCount = 0;
  function showErr(e) {
    errCount++;
    var el = $('err');
    if (el) el.textContent = '⚠ ' + errCount + ' ' + String((e && e.message) || e).slice(0, 80);
  }
  window.onerror = function (msg) { showErr(msg); };

  var shiftAt = 0;
  function pixelShift(now) {
    if (now.getTime() - shiftAt < 3 * MIN) return;
    shiftAt = now.getTime();
    var r = document.body.className === 'night' ? 24 : 5;
    var x = Math.round((Math.random() * 2 - 1) * r), y = Math.round((Math.random() * 2 - 1) * r);
    var tr = 'translate(' + x + 'px,' + y + 'px)';
    var s = $('shift').style;
    s.webkitTransform = tr; s.transform = tr;
  }

  function onTouch() {
    if (C && document.body.className === 'night') {
      wokenAt = Date.now();
      wakeUntil = wokenAt + 2 * MIN;
      tasks.forEach(function (t) { if (t.fn === loadTransit || t.fn === loadWeather) t.last = 0; });
      renderAll(true);
    }
  }
  document.addEventListener('touchstart', onTouch, false);
  document.addEventListener('click', onTouch, false);

  // Keep the screen on. iOS 12 has no Wake Lock API, but a playing (muted,
  // inline, looping) video stops the auto-lock. Newer browsers get the real API.
  var keepVid = null, wakeLock = null;
  function keepAwake() {
    try {
      if (navigator.wakeLock && !wakeLock) {
        navigator.wakeLock.request('screen').then(function (l) {
          wakeLock = l;
          l.addEventListener('release', function () { wakeLock = null; });
        }).catch(function () {});
      }
      if (!keepVid) {
        keepVid = document.createElement('video');
        keepVid.setAttribute('muted', '');
        keepVid.setAttribute('playsinline', '');
        keepVid.setAttribute('webkit-playsinline', '');
        keepVid.setAttribute('loop', '');
        keepVid.muted = true;
        keepVid.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
        keepVid.src = 'media/keepawake.mp4' + (window.BOOT_VERSION ? '?v=' + window.BOOT_VERSION : '');
        document.body.appendChild(keepVid);
      }
      if (keepVid.paused) {
        var p = keepVid.play();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) { /* not critical */ }
  }
  document.addEventListener('touchend', keepAwake, false);
  document.addEventListener('click', keepAwake, false);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) keepAwake();
  }, false);

  // Single self-rescheduling timer: no stacking intervals.
  function tick() {
    try {
      var now = new Date();
      renderAll(false);
      runTasks(now);
      pixelShift(now);
      if (C) rotatePages(now);
      nightly();
      if (now.getSeconds() % 30 === 0 && keepVid && keepVid.paused) keepAwake();
      if (errCount > 50) { errCount = 0; nightlyAt = 0; }
    } catch (e) { showErr(e); }
    setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
  }

  // Scripts are loaded in <head>, so wait for the body.
  function start() {
    // Last decrypted config (kept on this device only) lets the screen work offline after a reload.
    var cached = dataKey() ? store.get('cfg') : null;
    if (cached && cached.data) applyConfig(cached.data);
    makeStars();
    $('clock').addEventListener('click', toggleMotion, false);
    renderAll(true);
    keepAwake();
    // Row heights change when the web font arrives, so fit the cards again.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        $('school').__h = $('upcoming').__h = null;
        renderAll(true);
      });
    }
    tick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, false);
  else start();
})();
