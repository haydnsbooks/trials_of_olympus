/**
 * GAME ENGINE — the timed question screen with number pad. Used by practice AND class games.
 *
 * Game.play(containerEl, {op, level, endAt, clock, rules, label, quitConfirm})
 *   -> Promise<{correct, wrong, seconds, quit}>
 *   Every wrong answer adds rules.wrongPenaltySec (2 s) to the student's time per correct answer (worked out on the server).
 *   endAt       : time the game stops (in the same clock as `clock()`)
 *   clock       : function returning "now" in ms (API.now for class games so every iPad stops together)
 *   quitConfirm : if set, this question is asked before quitting (class games)
 *
 * v16: Levels with a working-out animation (js/anim.js) show it above the number sentence, under the timer bar.
 * v18: a 👁 button hides/shows the animation. opts.animLocked = true → it can't be hidden (level played but fluency
 *      not shown yet). opts.animKey = localStorage key that remembers the student's choice (per student).
 *
 * Game.countdown(el, at, clock, aboveHtml, quitConfirm) -> Promise<true (started) | false (quit)>
 *
 * Number pad: a ⇅ Flip button beside the pad swaps between calculator order (7 8 9 on top)
 * and phone order (1 2 3 on top). The bottom row (⌫ 0 ✓) never moves. The choice is
 * remembered on that iPad (localStorage) for every later game.
 */
(function () {
  var C = window.APP_CONFIG;
  var FLIP_KEY = 'fg_pad_flipped';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function quitButton() { return '<button class="quit" data-quit aria-label="Leave">✕ Leave</button>'; }
  function askQuit(msg) { return !msg || window.confirm(msg); }

  /* ---------- Number pad order (remembered per device) ---------- */
  function padFlipped() { try { return window.localStorage.getItem(FLIP_KEY) === '1'; } catch (e) { return false; } }
  function savePadFlipped(v) { try { window.localStorage.setItem(FLIP_KEY, v ? '1' : '0'); } catch (e) { /* storage blocked: still flips for this game */ } }
  function padKeys(flipped) {
    var digits = flipped ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [7, 8, 9, 4, 5, 6, 1, 2, 3];
    return digits.map(function (n) { return '<button class="key" data-k="' + n + '">' + n + '</button>'; }).join('') +
      '<button class="key key-del" data-k="del" aria-label="Delete">⌫</button>' +
      '<button class="key" data-k="0">0</button>' +
      '<button class="key key-go" data-k="go" aria-label="Enter">✓</button>';
  }

  /** A short lightning flash over the sky (respects reduced motion via CSS). */
  function zap() {
    document.body.classList.remove('zap'); void document.body.offsetWidth; document.body.classList.add('zap');
    clearTimeout(zap.t); zap.t = setTimeout(function () { document.body.classList.remove('zap'); }, 450);
  }

  /* ---------- Show/hide the working-out animation (v18), remembered per student ---------- */
  function animHidden(key) { try { return !!key && window.localStorage.getItem(key) === '1'; } catch (e) { return false; } }
  function saveAnimHidden(key, v) { try { if (key) window.localStorage.setItem(key, v ? '1' : '0'); } catch (e) { /* storage blocked */ } }
  function animBtnHtml(locked, hidden) {
    if (locked) return '<span class="anim-lock-icon" aria-hidden="true">🔒</span><span>Pictures on</span>';
    return '<span aria-hidden="true">👁</span><span>' + (hidden ? 'Show pictures' : 'Hide pictures') + '</span>';
  }

  function play(el, opts) {
    return new Promise(function (resolve) {
      var rules = opts.rules || {};
      var pen = rules.wrongPenaltySec !== undefined ? rules.wrongPenaltySec : 2;
      var clock = opts.clock || Date.now;
      var startedAt = clock();
      var total = Math.max(1, opts.endAt - startedAt);
      var deck = Levels.deck(opts.op, opts.level);
      var st = { correct: 0, wrong: 0, input: '', q: null, locked: false, done: false };
      var flipped = padFlipped();

      el.innerHTML =
        '<div class="arena">' +
          '<div class="column" aria-hidden="true"></div>' +
          '<div class="play">' +
            // v16: Leave | Time · Correct · Penalty | level name, all on one row
            '<div class="play-top play-head">' + quitButton() +
              '<div class="hud">' +
                '<div class="hud-item"><span class="hud-label">Time</span><span class="hud-val" data-timer>–</span></div>' +
                '<div class="hud-item"><span class="hud-label">Correct</span><span class="hud-val" data-correct>0</span></div>' +
                '<div class="hud-item"><span class="hud-label">Penalty</span><span class="hud-val" data-penalty>0 s</span></div>' +
              '</div>' +
              '<span class="play-label">' + esc(opts.label || '') + '</span>' +
            '</div>' +
            '<div class="timebar"><div data-bar></div></div>' +
            // v16: working-out animation (js/anim.js) above the number sentence; the wrong-answer note sits over it
            '<div class="anim-wrap"><div class="anim" data-anim aria-hidden="true"></div><div class="reveal" data-reveal></div>' +
              '<button class="anim-toggle" data-anim-toggle hidden></button></div>' +
            '<div class="question" data-q></div>' +
            '<div class="answer" data-ans><span data-ans-text></span><span class="caret"></span></div>' +
            '<div class="pad-wrap">' +
              '<div class="pad">' + padKeys(flipped) + '</div>' +
              '<button class="pad-flip" data-flip aria-label="Flip the number pad" aria-pressed="' + flipped + '">' +
                '<span class="pad-flip-icon" aria-hidden="true">⇅</span><span>Flip</span></button>' +
            '</div>' +
          '</div>' +
          '<div class="column" aria-hidden="true"></div>' +
        '</div>';

      var $ = function (sel) { return el.querySelector(sel); };
      var qEl = $('[data-q]'), ansBox = $('[data-ans]'), ansText = $('[data-ans-text]'), reveal = $('[data-reveal]');
      var timerEl = $('[data-timer]'), barEl = $('[data-bar]'), penEl = $('[data-penalty]'), corEl = $('[data-correct]');
      var padEl = $('.pad'), flipBtn = $('[data-flip]');
      var playEl = $('.play');
      var anim = window.Anim ? Anim.create($('[data-anim]')) : null;
      var hasAnim = !!(anim && Anim.applies(opts.op, opts.level));
      var animLocked = !!opts.animLocked;
      var animOff = hasAnim && !animLocked && animHidden(opts.animKey);
      var animBtn = $('[data-anim-toggle]');
      function drawAnimBtn() {
        animBtn.hidden = !hasAnim;
        animBtn.innerHTML = animBtnHtml(animLocked, animOff);
        animBtn.classList.toggle('locked', animLocked);
        animBtn.setAttribute('aria-pressed', String(!animOff));
        animBtn.title = animLocked ? 'The pictures stay on until you are fluent at this level.' : '';
      }
      function lockNote() {
        var n = el.querySelector('.anim-lock-note');
        if (n) n.remove();
        n = document.createElement('div');
        n.className = 'anim-lock-note';
        n.textContent = '🔒 The pictures stay on until you\'re fluent at this level.';
        $('.anim-wrap').appendChild(n);
        clearTimeout(lockNote.t); lockNote.t = setTimeout(function () { n.remove(); }, 2600);
      }
      playEl.classList.toggle('no-anim', !hasAnim || animOff);
      drawAnimBtn();

      function next() {
        st.q = deck.next();
        st.input = '';
        qEl.textContent = st.q.text + ' =';
        ansText.textContent = '';
        ansBox.className = 'answer';
        reveal.textContent = '';
        if (anim && hasAnim && !animOff) anim.play(opts.op, opts.level, st.q);
      }
      function press(k) {
        if (st.done || st.locked) return;
        if (k === 'del') st.input = st.input.slice(0, -1);
        else if (k === 'go') return submit();
        else if (st.input.length < C.MAX_ANSWER_DIGITS) st.input = (st.input === '0' ? '' : st.input) + k;
        ansText.textContent = st.input;
      }
      function submit() {
        if (!st.input) return;
        if (Number(st.input) === st.q.answer) {
          st.correct++;
          ansBox.className = 'answer right';
          zap();
          st.locked = true;
          setTimeout(function () { st.locked = false; if (!st.done) next(); }, C.RIGHT_FLASH_MS);
        } else {
          st.wrong++;
          deck.missed(st.q);
          ansBox.className = 'answer wrong';
          reveal.textContent = st.q.text + ' = ' + st.q.answer + (pen ? '   (+' + pen + ' s)' : '');
          st.locked = true;
          setTimeout(function () { st.locked = false; if (!st.done) next(); }, C.WRONG_PAUSE_MS);
        }
        penEl.textContent = (st.wrong * pen ? '+' : '') + (Math.round(st.wrong * pen * 10) / 10) + ' s';
        penEl.parentNode.classList.toggle('penalised', st.wrong > 0);
        corEl.textContent = st.correct;
      }

      // Touch: respond on pointerdown for speed.
      padEl.addEventListener('pointerdown', function (e) {
        var b = e.target.closest('[data-k]');
        if (!b) return;
        e.preventDefault();
        b.classList.add('pressed'); setTimeout(function () { b.classList.remove('pressed'); }, 90);
        press(b.getAttribute('data-k'));
      });
      // Stop iPad double-tap zoom (e.g. typing 33 quickly). Safari ignores user-scalable=no, so cancel the
      // touch's default action anywhere on the play screen except the Leave button (which needs its normal tap).
      // Keys and Flip respond on pointerdown, so they don't rely on the tap's click.
      el.querySelector('.play').addEventListener('touchend', function (e) {
        if (!e.target.closest('[data-quit]')) e.preventDefault();
      }, { passive: false });
      // Flip only swaps the keys; whatever the student has typed so far stays.
      flipBtn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (st.done) return;
        flipped = !flipped;
        savePadFlipped(flipped);
        padEl.innerHTML = padKeys(flipped);
        flipBtn.setAttribute('aria-pressed', String(flipped));
      });
      // v18: hide/show the pictures. Showing again restarts this question's animation from the beginning.
      animBtn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (st.done || !hasAnim) return;
        if (animLocked) return lockNote();
        animOff = !animOff;
        saveAnimHidden(opts.animKey, animOff);
        playEl.classList.toggle('no-anim', animOff);
        drawAnimBtn();
        if (animOff) anim.clear(); else if (st.q) anim.play(opts.op, opts.level, st.q);
      });
      el.querySelector('[data-quit]').addEventListener('click', function () {
        if (st.done || !askQuit(opts.quitConfirm)) return;
        finish(true);
      });
      function onKey(e) {
        if (/^[0-9]$/.test(e.key)) press(e.key);
        else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
        else if (e.key === 'Enter') { e.preventDefault(); press('go'); }
      }
      document.addEventListener('keydown', onKey);

      function tick() {
        var now = clock(), left = opts.endAt - now;
        timerEl.textContent = Math.max(0, Math.ceil(left / 1000));
        barEl.style.width = Math.max(0, Math.min(100, left / total * 100)) + '%';
        timerEl.parentNode.classList.toggle('hurry', left < 10000);
        if (left <= 0) finish(false);
      }
      function finish(quit) {
        if (st.done) return;
        st.done = true;
        clearInterval(iv);
        if (anim) anim.destroy();
        document.removeEventListener('keydown', onKey);
        el.querySelector('.play').classList.add('finished');
        var seconds = Math.round((Math.min(clock(), opts.endAt) - startedAt) / 10) / 100;
        resolve({ correct: st.correct, wrong: st.wrong, penalty: st.wrong * pen, seconds: Math.max(0, seconds), quit: !!quit });
      }
      var iv = setInterval(tick, 100);
      next();
      tick();
    });
  }

  /** Big 3-2-1 countdown until `at` (in clock time). Resolves true when it reaches 0, false if the student leaves. */
  function countdown(el, at, clock, aboveHtml, quitConfirm) {
    clock = clock || Date.now;
    return new Promise(function (resolve) {
      var gone = false;
      el.innerHTML = '<div class="countdown"><div class="play-top">' + quitButton() + '</div>' + (aboveHtml || '') + '<div class="count-num" data-n></div></div>';
      var n = el.querySelector('[data-n]');
      el.querySelector('[data-quit]').addEventListener('click', function () {
        if (!askQuit(quitConfirm)) return;
        gone = true; resolve(false);
      });
      (function loop() {
        if (gone) return;
        var left = at - clock();
        if (left <= 0) return resolve(true);
        var s = Math.ceil(left / 1000);
        if (n.textContent !== String(s)) { n.textContent = s; n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); }
        setTimeout(loop, 50);
      })();
    });
  }

  window.Game = { play: play, countdown: countdown, esc: esc, zap: zap };
})();
