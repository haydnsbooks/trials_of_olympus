/**
 * WORKING-OUT ANIMATIONS (v16) — shown above the number sentence on the play screen.
 * ---------------------------------------------------------------
 * Which levels: Addition + Subtraction Levels 1–10, Multiplication + Division Levels 1–12 (LIMITS below).
 * Turn them all off with ANIMATIONS: false in js/config.js. Students can hide them with the 👁 button on the play
 * screen (js/game.js), except on a level they've played but not yet shown fluency at (v18).
 *
 * Representations (one per operation):
 *   +  Ten frames. The first number fills the frames; the added counters (gold) sit underneath and
 *      move one at a time into the next empty cells, so the student sees the frame "make ten".
 *   −  Ten frames. A third "take-away" frame on the right shows the amount subtracted as ghost outlines; the
 *      counters move one at a time (last one filled first) into those ghost cells (v17).
 *   ×  Arrays (grids): one row per group, each row = the table number (e.g. the 4× table builds rows of 4),
 *      rows appear one at a time with a skip-count label (4, 8, 12 ...).
 *      Facts with a 10 or 11 use MAB instead: tens longs (+ a unit cube for 11) appear one group at a time.
 *   ÷  Grouping ("how many groups of 5 are in 40?"). All the dots start in a pool; one group of the
 *      DIVISOR size at a time moves into its own box, and each box gets a number (1, 2, 3 ...).
 *      A group never holds the answer, so counting one group never gives it away. The pool is laid out in rows
 *      that are neither the divisor nor the answer wide, and boxes are placed from the left
 *      (never spaced out to fit), so neither shows how many groups there will be.
 *
 * The 5-second rule (v18, was 4 s): the step that shows the answer (last counter / last row / last group) STARTS
 * APP_CONFIG.ANIM_REVEAL_MS (5000 ms) after the question appears. Earlier steps are spread from 0.3 s up to it.
 * Every layout depends only on the numbers in the question, never on the answer.
 *
 * Drawing: absolutely positioned divs in a 520 × 200 "stage", scaled to fit the box; moves are CSS transitions.
 */
(function () {
  var C = window.APP_CONFIG || {};
  var LIMITS = { add: 10, sub: 10, mul: 12, div: 12 };   // animations on Levels 1..LIMIT of each operation
  var VW = 520, VH = 200;                                 // stage size (virtual px)
  var FIRST_MS = 300;                                     // first step
  var MOVE_MS = 350;                                      // matches the .an transition in css/anim.css

  function revealMs() { return C.ANIM_REVEAL_MS > 0 ? C.ANIM_REVEAL_MS : 5000; }
  function applies(op, level) { return C.ANIMATIONS !== false && level >= 1 && level <= (LIMITS[op] || 0); }

  function Anim(box) {
    this.box = box;
    this.timers = [];
    this.stage = null;
    var self = this;
    this._fit = function () { self.fit(); };
    if (window.ResizeObserver) { this.ro = new ResizeObserver(this._fit); this.ro.observe(box); }
    else window.addEventListener('resize', this._fit);
  }

  /** Stop the timers (whatever is drawn stays). */
  Anim.prototype.halt = function () { this.timers.forEach(clearTimeout); this.timers = []; };
  /** Stop and clear. */
  Anim.prototype.clear = function () { this.halt(); this.box.innerHTML = ''; this.stage = null; };
  /** Unhook resize listeners (when the play screen is finished). */
  Anim.prototype.destroy = function () {
    this.halt();
    if (this.ro) this.ro.disconnect(); else window.removeEventListener('resize', this._fit);
  };
  Anim.prototype.fit = function () {
    if (!this.stage) return;
    var w = this.box.clientWidth, h = this.box.clientHeight;
    if (!w || !h) return;
    var k = Math.min(w / VW, h / VH);
    this.stage.style.transform = 'translate(' + ((w - VW * k) / 2) + 'px,' + ((h - VH * k) / 2) + 'px) scale(' + k + ')';
  };
  Anim.prototype.at = function (ms, fn) { this.timers.push(setTimeout(fn, ms)); };
  /** Run fn(k) for k = 0..count-1, spread so the LAST call starts at the reveal time (a single step waits for it). */
  Anim.prototype.steps = function (count, fn) {
    var last = revealMs();
    for (var k = 0; k < count; k++) {
      var t = count === 1 ? last : FIRST_MS + k * (last - FIRST_MS) / (count - 1);
      this.at(t, fn.bind(null, k));
    }
  };

  /**
   * Draw the working out for question q (from Levels.deck: q.text, q.pair, q.answer is NOT used for layout).
   * Returns true if this level has an animation.
   */
  Anim.prototype.play = function (op, level, q) {
    this.clear();
    if (!applies(op, level) || !q || !q.pair) return false;
    var stage = document.createElement('div');
    stage.className = 'anim-stage';
    this.box.appendChild(stage);
    this.stage = stage;
    this.fit();
    var p = q.pair;
    if (op === 'add') tenAdd(this, p[0], p[1]);
    else if (op === 'sub') tenSub(this, p[0], p[1]);
    else if (op === 'mul') {
      // Shown "a × b" (factors may be swapped on screen); build groups of the table number p[0].
      var g = p[0], n = p[1];
      if (g !== 10 && g !== 11 && (n === 10 || n === 11)) { g = p[1]; n = p[0]; }   // mixed level: a 10/11 fact uses MAB
      if (g === 10 || g === 11) mab(this, g, n); else array(this, g, n);
    }
    else if (op === 'div') grouping(this, p[0], p[1]);
    return true;
  };

  /* ---------- Drawing helpers ---------- */
  function place(d, x, y, s) { d.style.transform = 'translate(' + x + 'px,' + y + 'px)' + (s === undefined || s === 1 ? '' : ' scale(' + s + ')'); d._x = x; d._y = y; }
  function mk(a, cls, x, y, w, h, hidden) {
    var d = document.createElement('div');
    d.className = 'an ' + cls + (hidden ? ' an-hid' : '');
    d.style.width = w + 'px'; d.style.height = h + 'px';
    place(d, x, y, hidden ? 0.2 : 1);
    a.stage.appendChild(d);
    return d;
  }
  function show(d) { d.classList.remove('an-hid'); place(d, d._x, d._y, 1); }
  function label(a, text, x, y, size, hidden, align) {
    var d = mk(a, 'an-lbl', x, y, 0, 0, hidden);
    d.style.width = 'auto'; d.style.height = 'auto';
    d.style.fontSize = size + 'px';
    if (align === 'center') d.style.marginLeft = '-' + (String(text).length * size * 0.33) + 'px';
    d.textContent = text;
    return d;
  }

  /* ---------- + and − : ten frames ---------- */
  /** Draw `count` ten frames in a row. Returns pos(i) = top-left of counter i (frame by frame, top row then bottom row). */
  function frames(a, count, cell, dot, gap, y0) {
    var fw = 5 * cell, total = count * fw + (count - 1) * gap, x0 = Math.round((VW - total) / 2), off = (cell - dot) / 2;
    for (var f = 0; f < count; f++) {
      var fx = x0 + f * (fw + gap);
      for (var c = 0; c < 10; c++) mk(a, 'an-cell', fx + (c % 5) * cell, y0 + Math.floor(c / 5) * cell, cell, cell);
      mk(a, 'an-frame', fx - 2, y0 - 2, fw + 4, 2 * cell + 4);
    }
    return function (i) {
      var f = Math.floor(i / 10), j = i % 10;
      return { x: x0 + f * (fw + gap) + (j % 5) * cell + off, y: y0 + Math.floor(j / 5) * cell + off };
    };
  }
  /** Tray under the frames: 2 rows of 5. */
  function trayPos(cell, dot, y0) {
    var x0 = (VW - 5 * cell) / 2, off = (cell - dot) / 2;
    return function (k) { return { x: x0 + (k % 5) * cell + off, y: y0 + Math.floor(k / 5) * cell + off }; };
  }
  /* + : the added counters (gold) move one at a time into the next empty cells */
  function tenAdd(a, first, add) {
    var pos = frames(a, 3, 32, 26, 12, 20);   // always 3 frames (sums up to 30), so the frame count gives nothing away
    var tray = trayPos(32, 26, 104);
    for (var i = 0; i < first; i++) { var p = pos(i); mk(a, 'an-dot an-c1', p.x, p.y, 26, 26); }
    var moving = [];
    for (var k = 0; k < add; k++) { var t = tray(k); moving.push(mk(a, 'an-dot an-c2', t.x, t.y, 26, 26)); }
    a.steps(add, function (k) { var p = pos(first + k); place(moving[k], p.x, p.y); });
  }
  /* − : 2 ten frames hold the first number; a third "take-away" frame on the right already shows the amount
     subtracted as ghost outlines. Counters move one at a time (last one filled first) into those ghost cells,
     so e.g. taking 5 visibly fills 5 cells of the take-away frame. */
  function tenSub(a, first, take) {
    var cell = 31, dot = 25, fw = 5 * cell, gap = 12, sign = 38;
    var total = 3 * fw + gap + sign, x0 = Math.round((VW - total) / 2), y0 = Math.round((VH - 2 * cell) / 2), off = (cell - dot) / 2;
    var fx = [x0, x0 + fw + gap, x0 + 2 * fw + gap + sign];
    fx.forEach(function (x, f) {
      for (var c = 0; c < 10; c++) mk(a, 'an-cell' + (f === 2 ? ' an-cell-take' : ''), x + (c % 5) * cell, y0 + Math.floor(c / 5) * cell, cell, cell);
      mk(a, 'an-frame' + (f === 2 ? ' an-frame-take' : ''), x - 2, y0 - 2, fw + 4, 2 * cell + 4);
    });
    label(a, '−', fx[1] + fw + sign / 2, y0 + cell - 24, 48, false, 'center');
    function pos(f, j) { return { x: fx[f] + (j % 5) * cell + off, y: y0 + Math.floor(j / 5) * cell + off }; }
    for (var k = 0; k < take; k++) { var g = pos(2, k); mk(a, 'an-dot an-ghost', g.x, g.y, dot, dot); }
    var dots = [];
    for (var i = 0; i < first; i++) { var p = pos(Math.floor(i / 10), i % 10); dots.push(mk(a, 'an-dot an-c1', p.x, p.y, dot, dot)); }
    a.steps(take, function (k) {
      var d = dots[first - 1 - k], t = pos(2, k);
      d.classList.add('an-taken');
      place(d, t.x, t.y);
    });
  }

  /* ---------- × : array, one row (group) at a time, skip-count labels ---------- */
  function array(a, g, n) {
    var labelW = 58;
    var cell = Math.min(Math.floor((VW - labelW - 24) / g), Math.floor((VH - 12) / n), 34);
    var gw = g * cell, gh = n * cell, x0 = Math.round((VW - gw - labelW) / 2), y0 = Math.round((VH - gh) / 2);
    var sq = cell - Math.max(2, Math.round(cell * 0.12)), fs = Math.max(10, Math.min(20, Math.round(cell * 0.78)));
    var rows = [], labels = [];
    for (var r = 0; r < n; r++) {
      var row = [];
      for (var c = 0; c < g; c++) row.push(mk(a, 'an-sq' + (r % 2 ? ' alt' : ''), x0 + c * cell, y0 + r * cell, sq, sq, true));
      rows.push(row);
      labels.push(label(a, g * (r + 1), x0 + gw + 8, y0 + r * cell + (sq - fs) / 2, fs, true));
    }
    if (n === 1) {   // a single row: build it square by square so it isn't all there at once
      a.steps(g, function (c) { show(rows[0][c]); if (c === g - 1) show(labels[0]); });
      return;
    }
    a.steps(n, function (r) {
      rows[r].forEach(function (d, c) { a.at(c * 12, function () { show(d); }); });
      a.at(g * 12, function () { show(labels[r]); });
    });
  }

  /* ---------- × with 10 or 11: MAB tens longs (+ a unit cube for 11), one group at a time ---------- */
  function mab(a, g, n) {
    var cube = 12, longH = cube * 10, gw = g === 10 ? cube : cube * 2 + 3, gap = g === 10 ? 24 : 14;
    var total = n * gw + (n - 1) * gap, x0 = Math.round((VW - total) / 2), y0 = 14;
    var groups = [];
    for (var k = 0; k < n; k++) {
      var gx = x0 + k * (gw + gap), parts = [mk(a, 'an-long', gx, y0, cube, longH, true)];
      if (g === 11) parts.push(mk(a, 'an-unit', gx + cube + 3, y0 + longH - cube, cube, cube, true));
      parts.push(label(a, g * (k + 1), gx + gw / 2, y0 + longH + 12, 14, true, 'center'));
      groups.push(parts);
    }
    a.steps(n, function (k) { groups[k].forEach(show); });
  }

  /* ---------- ÷ : grouping. Take out groups of the divisor one at a time; number the groups. ---------- */
  var MINI = { 1: [1, 1], 2: [2, 1], 3: [3, 1], 4: [2, 2], 5: [3, 2], 6: [3, 2], 7: [4, 2], 8: [4, 2], 9: [3, 3], 10: [5, 2], 11: [4, 3], 12: [4, 3] };
  function poolWidth(total, d, q) {
    var opts = total <= 40 ? [10, 8, 9, 12, 7] : total <= 80 ? [16, 15, 14, 18, 20] : [24, 22, 20, 18, 16];
    for (var i = 0; i < opts.length; i++) if (opts[i] !== d && opts[i] !== q) return opts[i];
    return 13;
  }
  function grouping(a, d, q) {
    var total = d * q;
    // Pool: rows of W dots; W is never the divisor or the answer, so a row is never one group or one share.
    var W = poolWidth(total, d, q), perRow = Math.min(W, total), R = Math.ceil(total / W);
    var m = MINI[d] || [4, Math.ceil(d / 4)];
    // Dot spacing: as big as fits the pool + room for 2 rows of boxes (always 2, whatever the answer).
    var pitch = Math.floor(Math.min(20, (VH - 44) / (R + 2 * m[1]), (VW / 6 - 10) / m[0], (VW - 20) / perRow));
    var dot = Math.round(pitch * 0.76), off = (pitch - dot) / 2;
    var px0 = Math.round((VW - perRow * pitch) / 2), py0 = 4;
    var dots = [];
    for (var i = 0; i < total; i++) dots.push(mk(a, 'an-dot an-c1 an-sm', px0 + (i % W) * pitch + off, py0 + Math.floor(i / W) * pitch + off, dot, dot));
    // Boxes: 6 per row, always placed from the left in the same slots (their spacing never depends on the answer).
    var bw = m[0] * pitch + 10, bh = m[1] * pitch + 10, slot = VW / 6;
    var gy0 = py0 + R * pitch + 14;
    function boxXY(k) { return { x: Math.round((k % 6) * slot + (slot - bw) / 2), y: gy0 + Math.floor(k / 6) * (bh + 10) }; }
    a.steps(q, function (k) {
      var b = boxXY(k);
      var box = mk(a, 'an-box', b.x, b.y, bw, bh, true);
      a.at(10, function () { show(box); });
      for (var j = 0; j < d; j++) {
        var dd = dots[total - 1 - (k * d + j)];
        dd.classList.add('an-in');
        place(dd, b.x + 5 + (j % m[0]) * pitch + off, b.y + 5 + Math.floor(j / m[0]) * pitch + off);
      }
      a.at(MOVE_MS, function () {
        var badge = mk(a, 'an-badge', b.x - 8, b.y - 8, 20, 20, true);
        badge.textContent = k + 1;
        a.at(10, function () { show(badge); });
      });
    });
  }

  window.Anim = { create: function (box) { return new Anim(box); }, applies: applies, LIMITS: LIMITS };
})();
