/*
 * The background: a cherry tree and a pagoda by a lake, drawn as SVG.
 * Runs on Safari 12, so ES2017 at most (see README). No personal data in here.
 *
 * window.Scene.draw({ time, weather, season, cold }) returns SVG strings:
 *   back   sky, sun or moon, hills, lake, shore
 *   mid    pagoda and cherry tree (the train passes between back and mid)
 *   twigs  small pieces that hang in front of the cards: [{ x, y, w, h, svg }]
 *   train  the train on its own
 *   fall   one seamless 512x512 tile of rain, snow or petals ('' for none)
 * time: dawn | day | dusk | night
 * weather: clear | partly | cloudy | fog | rain | snow | storm
 * season: spring | summer | autumn | winter;  cold: snow on the ground
 */
window.Scene = (function () {
  'use strict';

  var W = 1024, H = 768, SHORE = 332; // y of the waterline, in the gap between the card rows
  var OPEN = '<svg xmlns="http://www.w3.org/2000/svg" ';

  var TIMES = {
    dawn: { sky: ['#263a6b', '#7d6a99', '#f3a98a', '#ffd9a8'], far: '#a98aa6', range: '#5d5f96', hill: '#46507f', near: '#27335c',
      water: ['#e3a693', '#6a6494', '#1f2c55'], cloud: '#ffd3bd', grey: '#69758a', shade: 0.18, disc: ['#f2644b', 74, 206] },
    day: { sky: ['#1c5c94', '#4a95c0', '#a5d3da', '#e3efdf'], far: '#8dbccb', range: '#3c78a3', hill: '#33788a', near: '#1f5562',
      water: ['#9accd2', '#3d86a4', '#164a6b'], cloud: '#f4faf6', grey: '#66788a', shade: 0, disc: ['#fff3d2', 46, 104] },
    dusk: { sky: ['#251f4e', '#7c3a6c', '#e2705a', '#ffc073'], far: '#a5587a', range: '#512f63', hill: '#40264f', near: '#25183a',
      water: ['#ea8a62', '#7b3a66', '#1f1739'], cloud: '#ffb78a', grey: '#4f526a', shade: 0.3, disc: ['#e8402f', 78, 200] },
    night: { sky: ['#050b24', '#0e1d4d', '#27417c', '#4a6a9c'], far: '#2f4a80', range: '#1d2f63', hill: '#152350', near: '#0a1232',
      water: ['#3d5b90', '#15265a', '#060c26'], cloud: '#5470a6', grey: '#1c263c', shade: 0.62, disc: ['#fff3d2', 50, 108] }
  };
  // How grey the weather makes everything.
  var DULL = { clear: 0, partly: 0.2, cloudy: 0.55, fog: 0.5, rain: 0.68, snow: 0.5, storm: 0.85 };
  // Trees on the shore. The big cherry tree is in blossom all year.
  var LEAVES = {
    spring: ['#f6bccb', '#e994ae', '#fbd7de'], summer: ['#3f8f6b', '#2b7159', '#62a877'],
    autumn: ['#d9512f', '#b5342b', '#eb8a3c'], winter: ['#8d8390', '#756b7c', '#a89fa8'], snow: ['#dce7f3', '#b4c8df', '#f8fbff']
  };
  var BLOSSOM = ['#f7b9ca', '#ee93b0', '#fde0e6', '#db7398'];

  function rgb(c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
  function mix(a, b, t) {
    var x = rgb(a), y = rgb(b);
    return '#' + x.map(function (v, i) { return ('0' + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2); }).join('');
  }
  // Same "random" numbers every time, so the picture doesn't jump when it is redrawn.
  function random(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  function n1(v) { return Math.round(v * 10) / 10; }
  function circle(x, y, r) { return '<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + n1(r) + '"/>'; }
  function ellipse(x, y, rx, ry, fill) { return '<ellipse cx="' + n1(x) + '" cy="' + n1(y) + '" rx="' + n1(rx) + '" ry="' + n1(ry) + '" fill="' + fill + '"/>'; }
  function rect(x, y, w, h, fill) { return '<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(w) + '" height="' + n1(h) + '" fill="' + fill + '"/>'; }
  function path(d, fill) { return '<path d="' + d + '" fill="' + fill + '"/>'; }
  function gradient(id, cols) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + cols.map(function (x, i) {
      return '<stop offset="' + n1(i / (cols.length - 1) * 100) + '%" stop-color="' + x + '"/>';
    }).join('') + '</linearGradient>';
  }

  // Everything that depends on the conditions: colours and a few flags.
  function mood(o) {
    var T = TIMES[o.time], dull = DULL[o.weather], shade = T.shade;
    var grey = o.weather === 'storm' ? mix(T.grey, '#10162a', 0.45) : T.grey;
    function c(col, k) { return mix(col, grey, dull * (k === undefined ? 1 : k)); }
    var near = c(T.near, 0.6), snowy = o.weather === 'snow' || !!o.cold;
    return {
      T: T, dull: dull, c: c, near: near, snowy: snowy,
      dark: mix(near, '#000000', 0.25), snow: mix('#f4f8fc', T.near, shade * 0.75),
      lit: o.time === 'night' || o.time === 'dusk' || dull > 0.6, // lights on
      leaves: LEAVES[snowy ? 'snow' : o.season].map(function (f) { return mix(c(f, 0.5), T.near, shade); }),
      blossom: BLOSSOM.map(function (f) { return mix(c(f, 0.42), T.near, shade * 0.72); }),
      bark: mix(c('#4a2f38', 0.4), T.near, 0.25 + shade * 0.6),
      shade: function (col, k) { return mix(c(col, 0.45), T.near, shade * k); }
    };
  }

  // Long flat clouds, as in woodblock prints.
  function cloud(x, y, k, opacity, col) {
    function bar(a, b, w) { return '<rect x="' + n1(x + a * k) + '" y="' + n1(y + b * k) + '" width="' + n1(w * k) + '" height="' + n1(15 * k) + '" rx="' + n1(7.5 * k) + '"/>'; }
    return '<g fill="' + col + '" opacity="' + opacity + '">' + bar(40, 0, 96) + bar(0, 14, 190) + bar(62, 28, 170) + '</g>';
  }

  function shoreTree(m, x, y, r) {
    var t = path('M' + (x - 2) + ' ' + (SHORE + 2) + 'L' + x + ' ' + y + 'L' + (x + 3) + ' ' + (SHORE + 2) + 'Z', m.near);
    [[0, 0, 1, 1], [-0.75, 0.3, 0.72, 0], [0.78, 0.28, 0.74, 0], [0.25, -0.5, 0.65, 2], [-0.4, -0.38, 0.6, 2]].forEach(function (b) {
      t += ellipse(x + b[0] * r, y + b[1] * r, r * b[2], r * b[2] * 0.78, m.leaves[b[3]]);
    });
    return t;
  }

  function back(o, m) {
    var T = m.T, c = m.c, rnd = random(7), s = [], i;
    s.push('<defs>', gradient('sky', T.sky.map(function (x) { return c(x); })), gradient('lake', T.water.map(function (x) { return c(x); })),
      gradient('range', [c(T.range, 0.7), mix(c(T.range, 0.7), c(T.sky[2]), 0.72)]),
      '<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c(T.sky[3], 0.8) + '" stop-opacity="0"/><stop offset="1" stop-color="' + c(T.sky[3], 0.8) + '" stop-opacity=".75"/></linearGradient>',
      '<radialGradient id="glow"><stop offset="0" stop-color="#ffe7b8" stop-opacity=".6"/><stop offset="1" stop-color="#ffe7b8" stop-opacity="0"/></radialGradient></defs>',
      rect(0, 0, W, H, 'url(#sky)'));

    if (o.time === 'night' && m.dull < 0.4) {
      s.push('<g fill="#fff">');
      for (i = 0; i < 110; i++) s.push('<circle cx="' + Math.round(rnd() * W) + '" cy="' + Math.round(rnd() * 230) + '" r="' + n1(0.6 + rnd()) + '" opacity="' + n1(0.3 + rnd() * 0.6) + '"/>');
      s.push('</g>');
    }
    if (m.dull < 0.6) {
      var d = T.disc;
      s.push('<g opacity="' + n1(1 - m.dull * 0.9) + '"><circle cx="458" cy="' + d[2] + '" r="' + n1(d[1] * 2.3) + '" fill="url(#glow)" opacity="' + (o.time === 'night' ? 0.55 : 1) + '"/>',
        '<circle cx="458" cy="' + d[2] + '" r="' + d[1] + '" fill="' + d[0] + '"/>',
        o.time === 'night' ? '<g fill="#eadcb4">' + circle(436, 92, 8) + circle(480, 132, 6) + '</g>' : '', '</g>');
    }
    var cc = c(T.cloud, 0.75);
    s.push(cloud(-40, 150, 1, 0.5, cc), cloud(690, 128, 0.9, 0.42, cc));
    if (m.dull) s.push(cloud(140, 14, 1.35, 0.45, cc), cloud(560, 20, 1.5, 0.5, cc));
    if (m.dull > 0.4) s.push(cloud(360, 40, 0.62, 0.7, cc), cloud(840, 74, 1.3, 0.5, cc), cloud(-60, 60, 1.2, 0.4, cc));

    // hills
    var hill = c(T.hill, 0.8);
    if (m.snowy) hill = mix(hill, '#dfe8f2', o.time === 'night' ? 0.25 : 0.5);
    s.push(path('M0 300L70 262 130 286 220 236 300 284 372 262 430 296H600L690 252 760 282 850 232 930 276 1024 240V340H0Z', mix(c(T.far), c(T.sky[2]), 0.35)),
      path('M0 334L60 246 118 214 176 252 250 200 318 254 388 226 470 286 560 238 650 206 730 250 820 196 900 240 1024 190V334Z', 'url(#range)'),
      rect(0, 240, W, 94, 'url(#haze)'),
      path('M0 286Q90 240 190 282T360 314L430 334H0ZM640 334Q720 292 800 286T960 262L1024 252V334Z', hill));

    // lake with light on the water
    s.push(rect(0, SHORE, W, H - SHORE, 'url(#lake)'), '<g stroke="' + c(T.cloud, 0.6) + '" stroke-width="1.6" stroke-linecap="round">');
    for (i = 0; i < 60; i++) {
      var y = SHORE + 6 + Math.pow(rnd(), 1.5) * 420, w = 20 + rnd() * 110 * (0.5 + (y - SHORE) / 400);
      s.push('<path d="M' + Math.round(rnd() * 1060 - 40) + ' ' + Math.round(y) + 'h' + Math.round(w) + '" opacity="' + (0.1 + rnd() * 0.2).toFixed(2) + '"/>');
    }
    s.push('</g>');

    // shore: pines, a tea house, trees in the colour of the season
    var pineCol = m.snowy ? mix(m.near, '#dfe8f2', 0.28) : m.near;
    [30, 62, 96, 150, 212, 246, 330, 650, 700, 742, 800, 850, 968, 1002].forEach(function (x, k) {
      var h = 38 + (k * 13) % 28, d = '';
      for (var j = 0; j < 4; j++) { var pw = 6 + j * 4, py = SHORE - h + j * h * 0.22; d += 'M' + x + ' ' + n1(py - 7) + 'L' + (x + pw) + ' ' + n1(py + h * 0.26) + 'H' + (x - pw) + 'Z'; }
      s.push(path(d, pineCol));
    });
    [[122, 306, 21], [180, 303, 24], [282, 308, 20], [622, 313, 16], [672, 307, 21], [770, 304, 24], [824, 308, 20], [886, 306, 22], [944, 304, 25]].forEach(function (t) { s.push(shoreTree(m, t[0], t[1], t[2])); });
    s.push(path('M0 326Q200 320 420 330L436 336H0ZM520 336L560 330Q800 320 1024 325V336Z', m.snowy ? m.snow : m.near),
      path('M222 326v-13h34v13z', m.near), path('M214 314q14-3 17-10h18q3 7 17 10z', m.snowy ? m.snow : m.dark),
      path('M228 317h9v7h-9zM241 317h9v7h-9z', m.lit ? '#ffcf73' : mix(m.near, '#ffffff', 0.25)),
      rect(0, 331, W, 3, m.dark)); // the rails
    return OPEN + 'viewBox="0 0 1024 768">' + s.join('') + '</svg>';
  }

  function pagoda(m) {
    var X = 458, red = m.shade('#d8402c', 0.7), wall = m.shade('#f6e7cf', 0.7), s = '';
    s += path('M' + (X - 1.5) + ' 72h3v44h-3zM' + (X - 6) + ' 84h12v3h-12zM' + (X - 7) + ' 92h14v3h-14zM' + (X - 8) + ' 100h16v3h-16z', m.dark);
    for (var k = 0; k < 5; k++) {
      var r = 40 + k * 5, y = 108 + k * 41, b = 21 + k * 3.4;
      s += rect(X - b, y + 17, b * 2, 25, red) + rect(X - b + 5, y + 21, b * 2 - 10, 14, m.lit ? '#ffcf73' : wall);
      s += '<path d="M' + n1(X - b / 3) + ' ' + (y + 19) + 'v18M' + n1(X + b / 3) + ' ' + (y + 19) + 'v18M' + n1(X - b - 4) + ' ' + (y + 38) + 'h' + n1(b * 2 + 8) + '" stroke="' + red + '" stroke-width="3"/>';
      s += path('M' + (X - r) + ' ' + (y + 19) + 'Q' + n1(X - r * 0.55) + ' ' + (y + 13) + ' ' + n1(X - r * 0.36) + ' ' + y + 'H' + n1(X + r * 0.36) +
        'Q' + n1(X + r * 0.55) + ' ' + (y + 13) + ' ' + (X + r) + ' ' + (y + 19) + 'Q' + X + ' ' + (y + 13) + ' ' + (X - r) + ' ' + (y + 19) + 'Z', m.dark);
      if (m.snowy) s += path('M' + n1(X - r * 0.8) + ' ' + (y + 14) + 'Q' + n1(X - r * 0.5) + ' ' + (y + 9) + ' ' + n1(X - r * 0.36) + ' ' + (y - 2) + 'H' + n1(X + r * 0.36) +
        'Q' + n1(X + r * 0.5) + ' ' + (y + 9) + ' ' + n1(X + r * 0.8) + ' ' + (y + 14) + 'Q' + X + ' ' + (y + 7) + ' ' + n1(X - r * 0.8) + ' ' + (y + 14) + 'Z', m.snow);
    }
    return s;
  }

  // ---- cherry blossom
  function flower(m, x, y, r, col) {
    var f = '';
    for (var a = 0; a < 5; a++) f += circle(x + Math.cos(a * 1.257 + x) * r * 0.62, y + Math.sin(a * 1.257 + x) * r * 0.62, r * 0.5);
    return '<g fill="' + col + '">' + f + '</g><g fill="' + m.blossom[3] + '">' + circle(x, y, r * 0.22) + '</g>';
  }
  function puff(m, rnd, x, y, r, tone) {
    var z = '';
    for (var i = 0; i < 9; i++) { var a = i * 0.698, q = r * (0.62 + rnd() * 0.16); z += circle(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72, r * (0.36 + rnd() * 0.12)); }
    return '<g fill="' + m.blossom[tone] + '">' + z + '<ellipse cx="' + x + '" cy="' + y + '" rx="' + n1(r * 0.8) + '" ry="' + n1(r * 0.6) + '"/></g>';
  }
  function flowers(m, rnd, x, y, r, count) {
    var z = '';
    for (var i = 0; i < count; i++) { var a = rnd() * 6.283, q = Math.sqrt(rnd()) * r; z += flower(m, x + Math.cos(a) * q, y + Math.sin(a) * q * 0.75, 4.5 + rnd() * 4, m.blossom[rnd() < 0.55 ? 2 : 0]); }
    return z;
  }

  function mid(o, m) {
    var s = [], rnd = random(11), pg = pagoda(m), light = mix(m.bark, m.blossom[0], 0.22);
    s.push('<g opacity=".34" transform="translate(0 668) scale(1 -1)">' + pg + '</g>', pg,
      path('M372 340Q392 318 424 316H496Q526 318 546 340Q458 348 372 340Z', m.snowy ? m.snow : m.near),
      shoreTree(m, 388, 324, 12), shoreTree(m, 532, 325, 13),
      path('M640 768Q800 716 890 676T1024 640V768Z', m.snowy ? mix(m.snow, m.near, 0.3) : mix(m.near, m.blossom[0], 0.1))); // behind text, so not too bright
    [[1000, 60, 90], [880, 60, 92], [760, 70, 84], [985, 210, 80], [660, 74, 60]].forEach(function (f) { s.push(puff(m, rnd, f[0], f[1], f[2], 3)); });
    s.push(path('M906 768C944 740 950 690 946 620C942 540 928 480 938 410C944 360 930 318 892 274C850 226 790 190 700 150L704 142C800 172 868 200 916 248C940 270 954 286 962 304C968 262 978 200 1016 150L1024 156V210C1000 244 992 300 994 352C996 420 984 470 992 540C998 610 1004 690 1024 740V768Z', m.bark),
      '<path d="M962 330C952 400 962 470 968 540S962 690 940 752M978 360C972 420 976 480 982 560" fill="none" stroke="' + light + '" stroke-width="4" stroke-linecap="round"/>',
      '<g fill="none" stroke="' + m.bark + '" stroke-linecap="round"><path d="M800 184C740 150 680 96 596 84S520 60 498 62" stroke-width="8"/><path d="M900 240C880 180 870 120 850 60M1000 180C980 120 990 70 960 20" stroke-width="10"/></g>');
    [[1008, 40, 74, 1], [930, 34, 72, 0], [846, 40, 70, 1], [768, 34, 66, 0], [694, 44, 56, 1], [628, 50, 46, 0], [572, 58, 34, 1], [524, 62, 22, 0],
      [1012, 140, 62, 0], [930, 128, 60, 1], [840, 124, 56, 0], [752, 118, 50, 1], [680, 108, 36, 0], [1010, 236, 48, 1], [964, 200, 40, 0], [880, 196, 44, 1], [800, 176, 36, 0]
    ].forEach(function (f) {
      s.push(puff(m, rnd, f[0], f[1], f[2], f[3]), puff(m, rnd, n1(f[0] - f[2] * 0.2), n1(f[1] - f[2] * 0.26), f[2] * 0.56, f[3] ? 0 : 2), flowers(m, rnd, f[0], f[1], f[2], Math.round(f[2] / 5)));
    });
    if (m.snowy) [[1000, 0, 60], [900, -2, 66], [800, 0, 58], [705, 4, 44], [632, 20, 32], [574, 36, 22]].forEach(function (f) { s.push(ellipse(f[0], f[1], f[2], f[2] * 0.2, m.snow)); });
    if (o.weather === 'storm') s.push('<path class="bolt" d="M340 20L316 92 332 90 302 170 358 76 340 78 366 20Z" fill="#fff3c4"/>');
    if (o.weather === 'fog') s.push('<g class="fog">' + [[-60, 236, 2.6, 0.12], [420, 262, 2.9, 0.32], [700, 200, 2.2, 0.32], [120, 300, 2.8, 0.14], [600, 320, 2.4, 0.32]].map(function (f) { return cloud(f[0], f[1], f[2], f[3], '#e6ebee'); }).join('') + '</g>');
    return OPEN + 'viewBox="0 0 1024 768">' + s.join('') + '</svg>';
  }

  function twig(m, seed, box, branch, puffs) {
    var rnd = random(seed), s = '<path d="' + branch + '" fill="none" stroke="' + m.bark + '" stroke-width="5" stroke-linecap="round"/>';
    puffs.forEach(function (f, i) { s += puff(m, rnd, f[0], f[1], f[2], i % 2) + flowers(m, rnd, f[0], f[1], f[2], 9 - i); });
    return { x: box[0], y: box[1], w: box[2], h: box[3], svg: OPEN + 'viewBox="' + box.join(' ') + '">' + s + '</svg>' };
  }

  function train(m) {
    var s = '';
    for (var i = 0; i < 3; i++) {
      var x = 1 + i * 64;
      s += path('M' + x + ' 24V5q0-4 4-4h54q4 0 4 4v19z', m.shade('#f4ead2', 0.35)) + rect(x, 17, 62, 4, m.shade('#c8372d', 0.35));
      for (var k = 0; k < 4; k++) s += rect(x + 6 + k * 14, 5, 9, 8, m.lit ? '#ffc55c' : '#2f4b66');
    }
    return OPEN + 'viewBox="0 0 192 25">' + s + '</svg>';
  }

  // One tile that repeats without a seam: whatever crosses an edge is drawn again on the other side.
  function fall(o, m) {
    var S = 512, rnd = random(23), s = '', i, x, y, z;
    function wrapped(draw, x, y, reach) {
      [0, x < reach ? S : x > S - reach ? -S : 0].forEach(function (dx, a) {
        [0, y < reach ? S : y > S - reach ? -S : 0].forEach(function (dy, b) { if ((!a || dx) && (!b || dy)) s += draw(x + dx, y + dy); });
      });
    }
    if (o.weather === 'fog') return '';
    if (o.weather === 'rain' || o.weather === 'storm') {
      for (i = 0; i < (o.weather === 'storm' ? 95 : 60); i++) {
        x = rnd() * S; y = rnd() * S; z = rnd();
        wrapped(function (a, b) { return '<path d="M' + n1(a) + ' ' + n1(b) + 'v' + n1(26 + z * 26) + '" opacity="' + n1(0.2 + z * 0.3) + '"/>'; }, x, y, 54);
      }
      s = '<g stroke="#e6f0fa" stroke-width="1.5" stroke-linecap="round">' + s + '</g>';
    } else if (o.weather === 'snow') {
      for (i = 0; i < 64; i++) {
        x = rnd() * S; y = rnd() * S; z = rnd();
        wrapped(function (a, b) { return '<circle cx="' + n1(a) + '" cy="' + n1(b) + '" r="' + n1(1 + z * 2.8) + '" opacity="' + n1(0.4 + z * 0.5) + '"/>'; }, x, y, 5);
      }
      s = '<g fill="#fff">' + s + '</g>';
    } else {
      for (i = 0; i < 13; i++) {
        x = rnd() * S; y = rnd() * S; z = rnd();
        wrapped(function (a, b) { return '<ellipse cx="' + n1(a) + '" cy="' + n1(b) + '" rx="5" ry="2.7" transform="rotate(' + Math.round(z * 180) + ' ' + n1(a) + ' ' + n1(b) + ')" fill="' + m.blossom[Math.floor(z * 3)] + '"/>'; }, x, y, 6);
      }
    }
    return OPEN + 'width="512" height="512" viewBox="0 0 512 512">' + s + '</svg>';
  }

  function draw(o) {
    var m = mood(o);
    return {
      back: back(o, m), mid: mid(o, m), train: train(m), fall: fall(o, m),
      twigs: [
        twig(m, 31, [470, -10, 190, 70], 'M640 6C590 20 550 14 506 38', [[616, 10, 22], [576, 15, 19], [540, 24, 16], [510, 36, 10]]),
        twig(m, 37, [870, 290, 166, 80], 'M1024 318C990 326 960 322 930 338S900 352 884 350', [[1020, 316, 24], [994, 322, 25], [958, 330, 24], [922, 340, 18], [893, 350, 11]])
      ]
    };
  }

  // Open-Meteo weather code -> weather of the scene
  function weather(code) {
    return code >= 95 ? 'storm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : code >= 51 ? 'rain'
      : code >= 45 ? 'fog' : code === 3 ? 'cloudy' : code === 2 ? 'partly' : 'clear';
  }
  function season(month) { return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][month]; }

  return { draw: draw, weather: weather, season: season };
})();
