/**
 * Run with:  node tests/run-tests.js
 * 1) Checks every level's questions against the level specification (independently of levels.js logic).
 * 2) Runs the real server code (server/*.js) against the fake Google services and plays a full class game.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const Levels = require(path.join(ROOT, 'js/levels.js'));
let failures = 0;
function test(name, fn) {
  try { fn(); console.log('  ✓ ' + name); }
  catch (e) { failures++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

/* ---------- 1. Question generators ---------- */
const digits = n => String(n).length;
const carryCols = (a, b) => { let c = 0, any = false; while (a || b) { const s = a % 10 + b % 10 + c; c = s >= 10 ? 1 : 0; any = any || !!c; a = Math.floor(a / 10); b = Math.floor(b / 10); } return any; };
const borrowCols = (a, b) => { let br = 0, any = false; while (a || b) { let d = a % 10 - br - b % 10; br = d < 0 ? 1 : 0; any = any || !!br; a = Math.floor(a / 10); b = Math.floor(b / 10); } return any; };
const inR = (x, lo, hi) => x >= lo && x <= hi;

const mulTables = [2, 10, 5, 3, 4, 11, 6, 7, 8, 9, 12];
const big = [[13, 15], [16, 20], [21, 25], [26, 30], [31, 35], [36, 40]];
// Levels 1-10 (v12): a + n with a = 1-10, b = n (no regrouping rule: null). a − n with answer 1-10.
// v13: a = random 1-20; subtraction never below n (no negative answers).
const smallAdd = Array.from({ length: 10 }, (_, i) => [1, 20, i + 1, i + 1, null]);
const smallSub = Array.from({ length: 10 }, (_, i) => [i + 1, 20, i + 1, i + 1, null]);
const addSpec = [...smallAdd, [10,99,10,99,true],[100,999,1,9,true],[100,999,10,99,true],[100,999,100,999,true],
  [1000,9999,10,99,true],[1000,9999,100,999,true],[1000,9999,1000,9999,true],[10000,99999,100,999,true],[10000,99999,1000,9999,true],[10000,99999,10000,99999,true]];
const subSpec = [...smallSub, [10,99,10,99,false],[10,99,10,99,true],[100,999,1,9,false],[100,999,1,9,true],
  [100,999,10,99,false],[100,999,10,99,true],[100,999,100,999,false],[100,999,100,999,true]];

function checkLevel(op, level, q) {
  const m = q.text.match(/^(\d+) ([×÷+−]) (\d+)$/);
  assert(m, 'bad text ' + q.text);
  const a = +m[1], b = +m[3];
  assert(Number.isInteger(q.answer) && q.answer >= 0, 'answer not a whole number: ' + q.text + ' = ' + q.answer);
  if (op === 'mul') {
    assert.strictEqual(q.answer, a * b, q.text);
    if (level <= 11) { const f = mulTables[level - 1]; assert((a === f && inR(b, 1, 12)) || (b === f && inR(a, 1, 12)), q.text); }
    else if (level === 12) assert(inR(a, 1, 12) && inR(b, 1, 12), q.text);
    else { const r = big[level - 13]; assert((inR(a, r[0], r[1]) && inR(b, 1, 12)) || (inR(b, r[0], r[1]) && inR(a, 1, 12)), q.text); }
  } else if (op === 'div') {
    assert.strictEqual(a % b, 0, 'remainder: ' + q.text);
    assert.strictEqual(q.answer, a / b, q.text);
    assert(inR(q.answer, 1, 12), 'quotient range ' + q.text);
    if (level <= 11) assert.strictEqual(b, mulTables[level - 1], q.text);
    else if (level === 12) assert(inR(b, 1, 12), q.text);
    else { const r = big[level - 13]; assert(inR(b, r[0], r[1]), q.text); }
  } else if (op === 'add') {
    const s = addSpec[level - 1];
    assert.strictEqual(q.answer, a + b, q.text);
    assert(inR(a, s[0], s[1]) && inR(b, s[2], s[3]), 'range ' + q.text);
    if (s[4] !== null) assert.strictEqual(carryCols(a, b), s[4], 'regrouping rule ' + q.text);
  } else if (op === 'sub') {
    const s = subSpec[level - 1];
    assert.strictEqual(q.answer, a - b, q.text);
    assert(a >= b, 'negative ' + q.text);
    assert(inR(a, s[0], s[1]) && inR(b, s[2], s[3]), 'range ' + q.text);
    if (s[4] !== null) assert.strictEqual(borrowCols(a, b), s[4], 'regrouping rule ' + q.text);
  }
}

console.log('\nQuestion generators (2,000 questions per level)');
const expectedCounts = { mul: 18, div: 18, add: 20, sub: 18 };
for (const op of Levels.ORDER) {
  test(op + ': has ' + expectedCounts[op] + ' levels', () => assert.strictEqual(Levels.count(op), expectedCounts[op]));
  for (let level = 1; level <= Levels.count(op); level++) {
    test(op + ' level ' + level + ' (' + Levels.name(op, level) + ')', () => {
      const deck = Levels.deck(op, level), seen = new Set();
      let last = null;
      for (let i = 0; i < 2000; i++) {
        const q = deck.next();
        checkLevel(op, level, q);
        assert.notStrictEqual(q.key, last, 'same fact twice in a row: ' + q.text);
        if (Math.random() < 0.2) deck.missed(q); // simulate wrong answers
        last = q.key; seen.add(q.key);
      }
      if (deck.size !== Infinity && deck.size <= 400) assert.strictEqual(seen.size, deck.size, 'not every fact was asked');
      if (deck.size === Infinity) assert.strictEqual(seen.size, 2000, 'a huge level repeated a question');
    });
  }
}
test('times-table deck: first 12 questions are all 12 different facts', () => {
  for (let r = 0; r < 200; r++) {
    const d = Levels.deck('mul', 5), keys = new Set();
    for (let i = 0; i < 12; i++) keys.add(d.next().key);
    assert.strictEqual(keys.size, 12);
  }
});
test('names: ×/÷ show the table, +/− L1-10 show the number, multi-digit +/− show only the name', () => {
  assert.strictEqual(Levels.name('mul', 5), '4× Bumpy Bus');
  assert.strictEqual(Levels.name('div', 1), '÷2 Space Potato');
  assert.strictEqual(Levels.name('add', 7), '+7 Nutty Squirrel');
  assert.strictEqual(Levels.name('sub', 7), '−7 Bouncing Blueberry');
  assert.strictEqual(Levels.name('add', 11), 'Burping Frog');
  assert.strictEqual(Levels.name('sub', 11), 'Hairy Kiwi');
  assert.deepStrictEqual(Levels.ORDER, ['add', 'sub', 'mul', 'div']);
});

/* ---------- 2. Server flow ---------- */
console.log('\nServer logic (real server code + fake Google services)');
const ctx = { console, Date, Math, JSON };
ctx.globalThis = ctx;
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
['js/demo/mock-gas.js', 'server/Config.js', 'server/Store.js', 'server/Fluency.js', 'server/Trophies.js', 'server/Rooms.js', 'server/Code.js'].forEach(load);
ctx.MockGas.reset();
ctx.MockGas.seedDemo();
const call = req => vm.runInContext('handleRequest(' + JSON.stringify(req) + ')', ctx);
const ok = r => { assert(r.ok, r.error); return r; };
/** Pretend a student's class-game screen stopped checking in (app closed, reloaded, iPad asleep, went to Practice). */
const goQuiet = (code, id) => ctx.CacheService.getScriptCache().remove('seen:' + code + ':' + id);
const F = name => vm.runInContext(name, ctx);
/** Standard deviation of team averages, given teams of ids and a {id: time} map. */
const sdOf = (teams, time) => {
  const means = teams.map(t => t.reduce((a, id) => a + time[id], 0) / t.length);
  const avg = means.reduce((a, b) => a + b, 0) / means.length;
  return Math.sqrt(means.reduce((a, m) => a + (m - avg) ** 2, 0) / means.length);
};

let teacher, tokens = {}, ids = [], nameOf = {};
test('teacher login (wrong password rejected)', () => {
  assert(!call({ action: 'teacherLogin', password: 'nope' }).ok);
  teacher = ok(call({ action: 'teacherLogin', password: 'changeme' })).teacherToken;
});
test('class list + student logins', () => {
  const list = ok(call({ action: 'classList' })).students;
  assert.strictEqual(list.length, 12);
  assert(!list[0].password, 'password leaked to class list');
  assert(!call({ action: 'login', studentId: list[0].id, password: 'wrong' }).ok);
  assert(list.every(s => s.isNew), 'new students should be flagged to create a password');
  assert.strictEqual(call({ action: 'login', studentId: list[0].id, password: '' }).error, 'NEEDS_PASSWORD');
  assert(!call({ action: 'setPassword', studentId: list[0].id, password: 'ab' }).ok, 'too-short password accepted');
  list.forEach(s => { const r = ok(call({ action: 'setPassword', studentId: s.id, password: 'Pw-' + s.name + ' ' })); tokens[s.id] = r.token; ids.push(s.id); nameOf[s.id] = s.name; });
  assert(!call({ action: 'setPassword', studentId: list[0].id, password: 'takeover' }).ok, 'password could be changed by someone else');
  assert(!ok(call({ action: 'classList' })).students[0].isNew);
  ok(call({ action: 'login', studentId: list[0].id, password: 'pw-' + list[0].name }));  // case-insensitive, trimmed
  const p = ok(call({ action: 'profile', token: tokens[ids[0]] })).profile;
  assert.strictEqual(p.mul.current, 1);
});
test('multiplayer before room is open -> NO_ROOM', () => {
  assert.strictEqual(call({ action: 'joinRoom', token: tokens[ids[0]] }).error, 'NO_ROOM');
});

// Give students different histories so balancing has something to do
test('practice attempts update profile; short games are not saved', () => {
  const r0 = ok(call({ action: 'practiceSubmit', token: tokens[ids[0]], op: 'mul', level: 1, correct: 30, wrong: 1, seconds: 10 }));
  assert.strictEqual(r0.saved, false);
  for (let k = 0; k < 3; k++) ok(call({ action: 'practiceSubmit', token: tokens[ids[0]], op: 'mul', level: 1, correct: 30, wrong: 1, seconds: 60 }));
  const r = ok(call({ action: 'practiceSubmit', token: tokens[ids[1]], op: 'mul', level: 1, correct: 10, wrong: 4, seconds: 60 }));
  assert.strictEqual(r.profile.mul.levels[0].avg, 6.8, '(60 s + 4 wrong × 2 s) / 10 correct');
  const p0 = ok(call({ action: 'profile', token: tokens[ids[0]] })).profile;
  assert.strictEqual(p0.mul.levels[0].fluent, true, 'three 2s attempts at cut-off 3s should be fluent');
  assert.strictEqual(p0.mul.current, 2);
  const rows = ctx.SpreadsheetApp.getActive().getSheetByName('Attempts').getLastRow() - 1;
  assert.strictEqual(rows, 4);
});
test('practice never gives trophies; empty cabinet to start', () => {
  const c = ok(call({ action: 'cabinet', token: tokens[ids[0]] })).cabinet;
  assert.strictEqual(c.week.items.length, 0);
  assert.strictEqual(c.locked.length, 0);
  assert.strictEqual(c.showcase.id, null);
});
test('teacher can change cut-offs', () => {
  const c = ok(call({ action: 'saveSettings', teacherToken: teacher, cutoffs: { mul: 4, div: 4, add: 5, sub: 5 } })).cutoffs;
  assert.strictEqual(c.add, 5);
});

let code;
test('open room, students join, names hidden from students', () => {
  code = ok(call({ action: 'openRoom', teacherToken: teacher })).room.code;
  ids.forEach(id => ok(call({ action: 'joinRoom', token: tokens[id] })));
  ok(call({ action: 'joinRoom', token: tokens[ids[0]] })); // double join is harmless
  const tv = ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
  assert.strictEqual(tv.players.length, 12);
  const sv = ok(call({ action: 'roomState', token: tokens[ids[3]] })).room;
  assert.strictEqual(sv.playerCount, 12);
  assert(!JSON.stringify(sv).includes('Ava'), 'student view leaked a name');
});
test('start game: 12 players, 3 teams -> 3 teams of 4, levels assigned', () => {
  const room = ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'mul', teams: 3, seconds: 60 })).room;
  assert.strictEqual(room.game.teams.length, 3);
  assert.strictEqual(room.game.individual, false);
  room.game.teams.forEach(t => assert.strictEqual(t.members.length, 4));
  const sv = ok(call({ action: 'roomState', token: tokens[ids[0]] })).room;
  assert.strictEqual(sv.game.level, 2, 'fluent-at-level-1 student should get level 2');
  assert.strictEqual(sv.game.individual, false);
  assert(sv.game.team.name && !sv.game.team.members, 'student should see team name only');
  assert(!JSON.stringify(sv).includes('Ben'), 'student view leaked a name');
});
test('expected time = average at the student\'s OWN current level (estimate if never played); team average shown to teacher', () => {
  const room = ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
  const members = [].concat(...room.game.teams.map(t => t.members));
  const ava = members.find(m => m.name === nameOf[ids[0]]), ben = members.find(m => m.name === nameOf[ids[1]]);
  assert.strictEqual(ava.level, 2);
  assert.strictEqual(ava.exp, 5.5, 'never played level 2: cut-off 4 + 1.5');
  assert.strictEqual(ava.est, true);
  assert.strictEqual(ben.level, 1);
  assert.strictEqual(ben.exp, 6.8, 'Ben averages 6.8 s at his level 1 (with the wrong-answer penalty)');
  assert.strictEqual(ben.est, false);
  room.game.teams.forEach(t => {
    const avg = t.members.reduce((a, m) => a + m.exp, 0) / t.members.length;
    assert.strictEqual(t.exp, Math.round(avg * 100) / 100, 'team average shown to teacher is wrong');
  });
  assert(typeof room.game.balanceSd === 'number');
});
test('number of teams: exactly the number asked for, sizes within 1', () => {
  [[25, 6], [27, 7], [10, 3], [7, 2], [5, 2], [9, 4], [26, 5]].forEach(([n, count]) => {
    const entries = Array.from({ length: n }, (_, i) => ({ id: 'x' + i, time: 2 + Math.random() * 7 }));
    const teams = F('formTeams_')(entries, count);
    const sizes = teams.map(t => t.length);
    assert.strictEqual(teams.length, count, n + ' students / ' + count + ' teams gave ' + teams.length);
    assert.strictEqual(sizes.reduce((a, b) => a + b, 0), n);
    assert.strictEqual(new Set([].concat(...teams)).size, n, 'a student was lost or doubled');
    assert(Math.max(...sizes) - Math.min(...sizes) <= 1, n + '/' + count + ' sizes ' + sizes);
  });
});
test('more teams asked for than students -> one student per team', () => {
  const entries = Array.from({ length: 3 }, (_, i) => ({ id: 'x' + i, time: 3 }));
  assert.strictEqual(F('formTeams_')(entries, 6).length, 3);
});
test('Haydn\'s example: A 4.5 s, B 7.2 s, C 3.7 s -> team average 5.13 s', () => {
  const avg = F('teamMean_')([{ t: 4.5 }, { t: 7.2 }, { t: 3.7 }]);
  assert.strictEqual(Math.round(avg * 100) / 100, 5.13);
});
// Some classes can't be split perfectly evenly (e.g. teams of 2, or a few very fast and very slow students).
// In the rare uneven cases found (about 1 class in 10,000 above 0.1 s; worst seen 0.19 s), an independent search
// (simulated annealing) found exactly the same spread as formTeams_, so those are limits of the numbers, not misses.
test('balancing: standard deviation of team average times is tiny (200 random classes, teams of 3+)', () => {
  let worst = 0, total = 0;
  for (let r = 0; r < 200; r++) {
    const n = 20 + Math.floor(Math.random() * 9), k = 2 + Math.floor(Math.random() * 5);
    const time = {}, entries = [];
    for (let i = 0; i < n; i++) { time['x' + i] = Math.round((2 + Math.random() * 8) * 100) / 100; entries.push({ id: 'x' + i, time: time['x' + i] }); }
    const sd = sdOf(F('formTeams_')(entries, k), time);
    worst = Math.max(worst, sd); total += sd;
  }
  assert(total / 200 < 0.02, 'average standard deviation ' + (total / 200).toFixed(3) + ' s');
  assert(worst < 0.3, 'worst standard deviation ' + worst.toFixed(3) + ' s');
});
test('balancing beats the old snake-draft-only method', () => {
  let better = 0, worse = 0;
  for (let r = 0; r < 100; r++) {
    const time = {}, entries = [];
    for (let i = 0; i < 25; i++) { time['x' + i] = 2 + Math.random() * 8; entries.push({ id: 'x' + i, t: time['x' + i] }); }
    const snake = F('snakeDraft_')(entries, 6).map(t => t.map(e => e.id));
    const now = F('formTeams_')(entries.map(e => ({ id: e.id, time: e.t })), 6);
    const a = sdOf(now, time), b = sdOf(snake, time);
    if (a < b - 1e-9) better++; else if (a > b + 1e-9) worse++;
  }
  assert.strictEqual(worse, 0, 'new method was less even ' + worse + ' times');
  assert(better > 90, 'only better ' + better + '/100 times');
});
test('individual play: one team per student', () => {
  const entries = Array.from({ length: 28 }, (_, i) => ({ id: 'x' + i, time: 3 }));
  assert.strictEqual(F('formTeams_')(entries, 28).length, 28);
  const labels = F('teamLabels_')(40);
  assert.strictEqual(new Set(labels.map(l => l.name)).size, 40, 'duplicate code names');
});
test('submit results, finish, ranking by avg time, one sheet write', () => {
  const room = ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
  ids.forEach((id, i) => {
    if (i === 11) return; // one student never submits (iPad went flat)
    const r = ok(call({ action: 'submitResult', token: tokens[id], round: room.round, correct: 10 + i, wrong: i % 3, seconds: 60 }));
    assert(r.accepted);
  });
  const before = ctx.SpreadsheetApp.getActive().getSheetByName('Attempts').getLastRow();
  const fin = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room;
  assert.strictEqual(fin.status, 'results');
  const t = fin.results.teams;
  for (let i = 1; i < t.length; i++) assert(t[i - 1].avgRaw <= t[i].avgRaw, 'not sorted by avg time');
  assert.strictEqual(t[0].rank, 1);
  const after = ctx.SpreadsheetApp.getActive().getSheetByName('Attempts').getLastRow();
  assert.strictEqual(after - before, 11);
  ok(call({ action: 'finishGame', teacherToken: teacher, code })); // second finish must not double-save
  assert.strictEqual(ctx.SpreadsheetApp.getActive().getSheetByName('Attempts').getLastRow(), after);
  const sv = ok(call({ action: 'roomState', token: tokens[ids[2]] })).room;
  assert(sv.results.me && sv.results.me.correct === 12);
  assert(!JSON.stringify(sv.results).includes('Chloe'));
  const late = call({ action: 'submitResult', token: tokens[ids[11]], round: room.round, correct: 5, wrong: 0, seconds: 60 });
  assert.strictEqual(late.accepted, false);
  ok(call({ action: 'joinRoom', token: tokens[ids[11]] })); // their iPad is charged again and back on the class-game screen
});
test('a student who leaves mid-round drops out so the teacher is not kept waiting', () => {
  ok(call({ action: 'newRound', teacherToken: teacher, code }));
  const room = ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'add', teams: 4, seconds: 60 })).room;
  assert.strictEqual(room.game.expected, 12);
  assert.strictEqual(room.game.teams.length, 4);
  ok(call({ action: 'leaveRoom', token: tokens[ids[5]] }));
  const tv = ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
  assert.strictEqual(tv.game.expected, 11);
  assert.strictEqual(tv.players.length, 11);
  ids.forEach((id, i) => { if (i !== 5) ok(call({ action: 'submitResult', token: tokens[id], round: tv.round, correct: 20, wrong: 1, seconds: 60 })); });
  const fin = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room;
  assert.strictEqual(fin.status, 'results');
  ok(call({ action: 'joinRoom', token: tokens[ids[5]] })); // comes back for the next round
});
test('new round goes back to lobby with players kept', () => {
  const r = ok(call({ action: 'newRound', teacherToken: teacher, code })).room;
  assert.strictEqual(r.status, 'lobby');
  assert.strictEqual(r.players.length, 12);
});
test('students whose class-game screen is closed are not listed or put in teams', () => {
  goQuiet(code, ids[7]); goQuiet(code, ids[8]); // e.g. reloaded the page, then went to Practice
  const tv = ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
  assert.strictEqual(tv.players.length, 10, 'teacher lobby should only list students on the class-game screen');
  assert(!tv.players.some(p => p.id === ids[7] || p.id === ids[8]));
  const sv = ok(call({ action: 'roomState', token: tokens[ids[0]] })).room;
  assert.strictEqual(sv.playerCount, 10);
  const room = ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'sub', teams: 0, seconds: 60 })).room;
  assert.strictEqual(room.game.expected, 10, 'absent students were put into the round');
  assert.strictEqual(room.game.individual, true);
  assert.strictEqual(room.game.teams.length, 10);
  // Ids 7 and 8 come back to the class-game screen mid-round: told they're not in the room, so their screen re-joins
  const back = ok(call({ action: 'roomState', token: tokens[ids[7]] })).room;
  assert.strictEqual(back.joined, false);
  const rejoined = ok(call({ action: 'joinRoom', token: tokens[ids[7]] })).room;
  assert.strictEqual(rejoined.joined, true);
  assert.strictEqual(rejoined.game.inGame, false, 'should wait for the next round');
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
  const lobby = ok(call({ action: 'newRound', teacherToken: teacher, code })).room;
  assert(lobby.players.some(p => p.id === ids[7]), 'student who came back should be in the next lobby');
  assert(!lobby.players.some(p => p.id === ids[8]));
});
test('nobody on the class-game screen -> start is refused with a clear message', () => {
  ids.forEach(id => goQuiet(code, id));
  const r = call({ action: 'startGame', teacherToken: teacher, code, op: 'mul', teams: 2, seconds: 60 });
  assert(!r.ok && /No students/.test(r.error), r.error);
  ids.forEach(id => ok(call({ action: 'joinRoom', token: tokens[id] })));
});
test('an old cached teacher page that still sends "per team" keeps working', () => {
  const room = ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'mul', teamSize: 4, seconds: 60 })).room;
  assert.strictEqual(room.game.teams.length, 3);
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
  ok(call({ action: 'newRound', teacherToken: teacher, code }));
});
test('teacher resets a forgotten password; student makes a new one', () => {
  ok(call({ action: 'resetPassword', teacherToken: teacher, id: ids[2] }));
  assert.strictEqual(call({ action: 'login', studentId: ids[2], password: 'Pw-Chloe' }).error, 'NEEDS_PASSWORD');
  ok(call({ action: 'setPassword', studentId: ids[2], password: 'newpass' }));
  ok(call({ action: 'login', studentId: ids[2], password: 'newpass' }));
});
test('teacher Passwords page: list shows who has a password, reset by picking a name', () => {
  assert(!call({ action: 'studentPasswords' }).ok, 'list available without teacher login');
  let list = ok(call({ action: 'studentPasswords', teacherToken: teacher })).students;
  assert.strictEqual(list.length, 12);
  assert(list.every(s => s.hasPassword));
  assert(!JSON.stringify(list).includes('newpass'), 'passwords sent to the page');
  const isla = list.find(s => s.name === 'Isla');
  ok(call({ action: 'resetPassword', teacherToken: teacher, id: isla.id }));
  list = ok(call({ action: 'studentPasswords', teacherToken: teacher })).students;
  assert.strictEqual(list.find(s => s.name === 'Isla').hasPassword, false, 'list not updated straight after reset');
  assert(ok(call({ action: 'classList' })).students.find(s => s.name === 'Isla').isNew, 'student login screen should ask Isla to create a password');
  assert(!call({ action: 'resetPassword', teacherToken: teacher, id: 'nobody' }).ok, 'unknown student accepted');
  ok(call({ action: 'setPassword', studentId: isla.id, password: 'isla2' }));
});
test('class overview', () => {
  const rows = ok(call({ action: 'classOverview', teacherToken: teacher })).rows;
  assert.strictEqual(rows.length, 12);
  assert(rows[0].mul.level >= 1);
  // v15 graphs: every level's time per operation (null = never tried), plus dust flags
  const counts = { add: 20, sub: 18, mul: 18, div: 18 };
  rows.forEach(row => Object.keys(counts).forEach(op => {
    assert.strictEqual(row[op].t.length, counts[op], op + ' times length');
    assert.strictEqual(row[op].d.length, counts[op], op + ' dust length');
    row[op].t.forEach(t => assert(t === null || typeof t === 'number'));
    const cur = row[op].t[row[op].level - 1];
    assert.strictEqual(cur, row[op].time, 'current level time matches its column');
  }));
  assert(rows.some(row => ['add', 'sub', 'mul', 'div'].some(op => row[op].t.some(t => t !== null))), 'no played levels in overview');
});

/* ---------- 3. Dust ---------- */
console.log('\nDust and fluency rules');
const perth = (y, m, d, h) => Date.UTC(y, m - 1, d, h - 8); // Perth local -> ms
test('weeks start Monday 00:00 Perth time', () => {
  const wk = F('weekIndex_');
  assert.strictEqual(wk(perth(2026, 10, 25, 23)), wk(perth(2026, 10, 19, 0)), 'Sun 25 Oct and Mon 19 Oct same week');
  assert.strictEqual(wk(perth(2026, 10, 26, 0)), wk(perth(2026, 10, 25, 23)) + 1, 'Mon 26 Oct is a new week');
});
test('dust: 0.2 s per new week since last played (exact, no rounding errors)', () => {
  const dust = F('dustFor_');
  assert.strictEqual(F('CONFIG').DUST_PER_WEEK, 0.2);
  assert.strictEqual(dust(perth(2026, 10, 22, 10), perth(2026, 10, 25, 10)), 0);
  assert.strictEqual(dust(perth(2026, 10, 22, 10), perth(2026, 10, 26, 8)), 0.2);
  assert.strictEqual(dust(perth(2026, 10, 1, 10), perth(2026, 10, 22, 10)), 0.6);
  assert.strictEqual(dust(perth(2026, 8, 6, 10), perth(2026, 10, 22, 10)), 2.2, '11 weeks');
});
test('3 weeks of dust: last two 3.2 + 3.3 = 3.25 avg + 0.6 = 3.85 s: fluent at 4 s, not at 3.8 s', () => {
  const entry = { r: [3.1, 3.2, 3.3], n: 5, t: perth(2026, 10, 1, 10) }, now = perth(2026, 10, 22, 10);
  const a = F('levelStats_')(entry, 4, now), b = F('levelStats_')(entry, 3.8, now);
  assert.strictEqual(a.avg, 3.25, 'old 3-attempt profiles: only the 2 most recent count');
  assert.strictEqual(a.time, 3.85); assert.strictEqual(a.fluent, true);
  assert.strictEqual(b.fluent, false);
});
test('fluency time: played once = that attempt; played twice or more = average of the 2 most recent', () => {
  const now = Date.now(), rec = F('recordAttempt_'), st = p => F('levelStats_')(p.add[3], 3, now);
  const p = {};
  rec(p, 'add', 3, 2.4, now); assert.strictEqual(st(p).time, 2.4);
  rec(p, 'add', 3, 3.0, now); assert.strictEqual(st(p).time, 2.7);
  rec(p, 'add', 3, 5.0, now); assert.strictEqual(st(p).time, 4);
  assert.strictEqual(p.add[3].n, 3);
});
test('playing a dusty level once removes all its dust', () => {
  const now = perth(2026, 10, 22, 10), p = { add: { 1: { r: [2, 2], n: 2, t: perth(2026, 9, 1, 10) } } };
  assert(F('levelStats_')(p.add[1], 3, now).dust > 0);
  F('recordAttempt_')(p, 'add', 1, 2, now);
  assert.strictEqual(F('levelStats_')(p.add[1], 3, now).dust, 0);
});
test('dusty lower level becomes the current level again', () => {
  const now = perth(2026, 10, 22, 10);
  const prof = { mul: { 1: { r: [2.9, 2.9, 2.9], n: 3, t: perth(2026, 9, 1, 10) }, 2: { r: [2, 2, 2], n: 3, t: now } } }; // 7 weeks = +1.4 s
  const sum = F('opSummary_')(prof, 'mul', 3, now);
  assert.strictEqual(sum.current, 1);
});
test('team balancing uses the real average at the class level (dust not added unless BALANCE_ADD_DUST)', () => {
  const now = perth(2026, 10, 22, 10);
  const prof = { mul: { 1: { r: [4.5, 4.5, 4.5], n: 3, t: perth(2026, 10, 1, 10) } } }; // 3 weeks of dust = 0.6 s
  const sum = F('opSummary_')(prof, 'mul', 4, now);
  assert.strictEqual(sum.classLevel, 1);
  assert.strictEqual(F('expectedTime_')(sum), 4.5);
  F('CONFIG').BALANCE_ADD_DUST = true;
  assert.strictEqual(F('expectedTime_')(sum), 5.1);
  F('CONFIG').BALANCE_ADD_DUST = false;
});
test('class level INCLUDES dust (v12): a level dust pushes over the cut-off is played in class; teams use the undusted time', () => {
  const now = perth(2026, 10, 22, 10), old = perth(2026, 10, 1, 10); // 3 weeks of dust = +0.6 s
  const prof = { mul: { 1: { r: [3.5, 3.5], n: 2, t: old }, 2: { r: [3, 3], n: 2, t: old }, 3: { r: [5, 5], n: 2, t: now } } };
  const sum = F('opSummary_')(prof, 'mul', 4, now);
  assert.strictEqual(sum.current, 1, '3.5 + 0.6 = 4.1 s is over the 4 s cut-off');
  assert.strictEqual(sum.classLevel, 1, 'class rounds use the same level');
  assert.strictEqual(F('expectedTime_')(sum), 3.5, 'balancing uses the time without dust');
  const all = {}; for (let L = 1; L <= 18; L++) all[L] = { r: [2], n: 1, t: old };
  const top = F('opSummary_')({ mul: all }, 'mul', 2.5, now);
  assert.strictEqual(top.classLevel, 1); assert.strictEqual(top.classMastered, false);
  assert.strictEqual(F('opSummary_')({ mul: all }, 'mul', 3, now).classMastered, true, '2 + 0.6 = 2.6 s is fluent at 3 s');
});
test('fluency uses only the 2 most recent attempts', () => {
  const p = {}; const rec = F('recordAttempt_');
  [9, 9, 2, 2, 2].forEach(t => rec(p, 'add', 1, t, Date.now()));
  assert.strictEqual(JSON.stringify(p.add[1].r), '[2,2]');
  assert.strictEqual(p.add[1].n, 5);
});

/* ---------- 4. Trophy cabinet ---------- */
console.log('\nTrophy cabinet: keep / re-roll ladder / one kept per week / showcase / trophy room');
const cab = id => ok(call({ action: 'cabinet', token: tokens[id] })).cabinet;
const TIERS = ['plat', 'pearl', 'ebony'];
let winners = [], losers = [], trophy;
test('winning team: every player who played gets the same basic trophy, undecided; nobody else does', () => {
  const before = Object.fromEntries(ids.map(id => [id, cab(id).week.items.length]));
  ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'mul', teams: 3, seconds: 60 }));
  const st = ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
  const teamOf = Object.fromEntries(ids.map(id => [id, ok(call({ action: 'roomState', token: tokens[id] })).room.game.team.name]));
  const fastTeam = teamOf[ids[0]];
  const skip = ids.find(id => teamOf[id] === fastTeam && id !== ids[0]); // on the winning team but never sends a result
  ids.forEach(id => {
    if (id === skip) return;
    ok(call({ action: 'submitResult', token: tokens[id], round: st.round, correct: teamOf[id] === fastTeam ? 40 : 10, wrong: 0, seconds: 60 }));
  });
  const fin = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room;
  const w = fin.results.teams[0];
  assert.strictEqual(w.name, fastTeam);
  assert(w.trophy && w.trophy.e && w.trophy.n, 'winning team has no trophy in the results');
  assert(!fin.results.teams.slice(1).some(t => t.trophy), 'a losing team got a trophy');
  trophy = w.trophy;
  ids.forEach(id => {
    const after = cab(id);
    const me = ok(call({ action: 'roomState', token: tokens[id] })).room.results.me;
    if (teamOf[id] === fastTeam && id !== skip) {
      winners.push(id);
      assert.strictEqual(after.week.items.length, before[id] + 1, 'winner did not get a trophy');
      const mine = after.week.items[0];
      assert.strictEqual(mine.e, trophy.e); assert.strictEqual(mine.team, fastTeam);
      assert.strictEqual(mine.open, true, 'new trophy should be undecided');
      assert(!mine.tier, 'new trophy should be basic');
      assert.strictEqual(me.trophy.id, mine.id, 'win screen does not know which trophy to keep / re-roll');
      assert.strictEqual(me.trophy.e, trophy.e);
    } else {
      if (id !== skip) losers.push(id);
      assert.strictEqual(after.week.items.length, before[id], 'non-winner got a trophy');
      if (me) assert(!me.trophy);
    }
  });
  assert.strictEqual(winners.length, 3);
  ok(call({ action: 'finishGame', teacherToken: teacher, code })); // finishing twice must not give a second trophy
  winners.forEach(id => assert.strictEqual(cab(id).week.items.length, before[id] + 1));
  ok(call({ action: 'newRound', teacherToken: teacher, code }));
});
test('cabinet is saved to the sheet (survives a cache clear)', () => {
  vm.runInContext('clearCache()', ctx);
  assert.strictEqual(cab(winners[0]).week.items[0].e, trophy.e);
});
test('keep it: trophy becomes decided; deciding twice is refused', () => {
  const id = winners[0], t = cab(id).week.items[0];
  const r = ok(call({ action: 'trophyDecision', token: tokens[id], id: t.id, choice: 'keep' }));
  assert.strictEqual(r.outcome, 'kept');
  assert(!r.cabinet.week.items[0].open);
  assert(!call({ action: 'trophyDecision', token: tokens[id], id: t.id, choice: 'reroll' }).ok, 'could re-roll a decided trophy');
  assert(!call({ action: 'trophyDecision', token: tokens[losers[0]], id: t.id, choice: 'keep' }).ok, 'could decide someone else\'s trophy');
});
test('re-roll (real random): a basic trophy becomes platinum (still undecided) or is lost', () => {
  [winners[1], winners[2]].forEach(id => {
    const t = cab(id).week.items[0];
    const r = ok(call({ action: 'trophyDecision', token: tokens[id], id: t.id, choice: 'reroll' }));
    assert(r.outcome === 'plat' || r.outcome === 'lost', r.outcome);
    const after = cab(id).week.items.find(x => x.id === t.id);
    if (r.outcome === 'plat') assert(after.tier === 'plat' && after.open, 'platinum should stay undecided (can keep or risk for pearl)');
    else assert(!after, 'lost trophy is still there');
  });
});
test('re-roll ladder with set dice: basic->platinum <20%, platinum->pearl <10%, pearl->ebony <5%, else lost', () => {
  const now = perth(2026, 10, 27, 10), give = F('awardTrophy_'), decide = F('decideTrophy_');
  const fresh = () => { const p = {}, t = give(p, { e: '🦉', n: 'Owl of Athena' }, 'mul', 'X', now); return { p, t }; };
  // one step at a time, each with its own chance
  let { p, t } = fresh();
  assert.strictEqual(decide(p, t.id, 'reroll', now, 0.199).outcome, 'plat');
  assert(p.cab.items[0].open, 'platinum should still be undecided');
  assert.strictEqual(decide(p, t.id, 'reroll', now, 0.099).outcome, 'pearl');
  assert(p.cab.items[0].open, 'pearl should still be undecided');
  assert.strictEqual(decide(p, t.id, 'reroll', now, 0.049).outcome, 'ebony');
  assert.strictEqual(p.cab.items[0].tier, 'ebony'); assert(!p.cab.items[0].open, 'ebony is the top: decided automatically');
  assert.throws(() => decide(p, t.id, 'reroll', now, 0), /already decided/, 'an ebony trophy could be re-rolled');
  // misses at each step lose the trophy
  ({ p, t } = fresh()); assert.strictEqual(decide(p, t.id, 'reroll', now, 0.2).outcome, 'lost'); assert.strictEqual(p.cab.items.length, 0);
  ({ p, t } = fresh()); decide(p, t.id, 'reroll', now, 0); assert.strictEqual(decide(p, t.id, 'reroll', now, 0.1).outcome, 'lost'); assert.strictEqual(p.cab.items.length, 0);
  ({ p, t } = fresh()); decide(p, t.id, 'reroll', now, 0); decide(p, t.id, 'reroll', now, 0);
  assert.strictEqual(decide(p, t.id, 'reroll', now, 0.05).outcome, 'lost'); assert.strictEqual(p.cab.items.length, 0);
  // keeping a platinum stops the ladder
  ({ p, t } = fresh()); decide(p, t.id, 'reroll', now, 0);
  assert.strictEqual(decide(p, t.id, 'keep', now).outcome, 'kept');
  assert.throws(() => decide(p, t.id, 'reroll', now, 0), /already decided/);
  assert.strictEqual(p.cab.items[0].tier, 'plat');
});
test('re-roll odds over 40,000 real rolls per step: about 20%, 10%, 5%', () => {
  const now = perth(2026, 10, 27, 10), give = F('awardTrophy_'), decide = F('decideTrophy_');
  [['basic', 0, 0.20], ['plat', 1, 0.10], ['pearl', 2, 0.05]].forEach(([from, climbs, want]) => {
    let hit = 0; const n = 40000;
    for (let i = 0; i < n; i++) {
      const p = {}, t = give(p, { e: '🦉', n: 'Owl' }, 'mul', 'X', now);
      for (let k = 0; k < climbs; k++) decide(p, t.id, 'reroll', now, 0);
      if (decide(p, t.id, 'reroll', now).outcome !== 'lost') hit++;
    }
    assert(Math.abs(hit / n - want) < 0.008, from + ': ' + (hit / n * 100).toFixed(2) + '% (want ' + want * 100 + '%)');
  });
});
test('the app gets the ladder (next tier names) but no chances; same for everyone', () => {
  const a = ok(call({ action: 'profile', token: tokens[ids[0]] })).rules.reroll;
  const b = ok(call({ action: 'profile', token: tokens[ids[9]] })).rules.reroll;
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
  assert.strictEqual(JSON.stringify(a.steps.map(s => [s.from, s.to, s.name])),
    JSON.stringify([['basic', 'plat', 'Platinum'], ['plat', 'pearl', 'Pearl'], ['pearl', 'ebony', 'Ebony']]));
  assert(!/chance|0\.2|0\.1|0\.05|lose/.test(JSON.stringify(a)), 'chances sent to the app: ' + JSON.stringify(a));
  assert(!/chance/.test(JSON.stringify(ok(call({ action: 'cabinet', token: tokens[ids[0]] })).cabinet.odds)));
  assert.strictEqual(ok(call({ action: 'profile', token: tokens[ids[0]] })).rules.dustPerWeek, 0.2);
});
test('trophy week starts Sunday 00:00 Perth time', () => {
  const wk = F('trophyWeek_');
  assert.strictEqual(wk(perth(2026, 10, 24, 23)), wk(perth(2026, 10, 18, 0)), 'Sat 24 Oct and Sun 18 Oct same trophy week');
  assert.strictEqual(wk(perth(2026, 10, 25, 0)), wk(perth(2026, 10, 24, 23)) + 1, 'Sun 25 Oct starts a new trophy week');
  assert.strictEqual(F('trophyWeekEnds_')(wk(perth(2026, 10, 27, 9))), perth(2026, 11, 1, 0), 'locks at Sun 1 Nov 00:00');
});
test('one trophy kept per week: the chosen one is locked in on Sunday, the rest are cleared', () => {
  const give = F('awardTrophy_'), keep = F('setKeeper_'), view = F('cabinetView_'), p = {};
  const a = give(p, { e: '🦉', n: 'Owl of Athena' }, 'mul', 'Azure Krakens', perth(2026, 10, 27, 10));
  give(p, { e: '🔱', n: 'Trident of Poseidon' }, 'add', 'Teal Titans', perth(2026, 10, 28, 10));
  keep(p, a.id, perth(2026, 10, 28, 11));
  let v = view(p, perth(2026, 10, 31, 23));
  assert.strictEqual(v.week.items.length, 2, 'cleared before Sunday');
  assert.strictEqual(v.week.keeper, a.id); assert.strictEqual(v.week.chosen, true);
  assert.strictEqual(v.locked.length, 0);
  v = view(p, perth(2026, 11, 1, 0));
  assert.strictEqual(v.week.items.length, 0, 'week not cleared on Sunday');
  assert.strictEqual(v.locked.length, 1); assert.strictEqual(v.locked[0].e, '🦉', 'wrong trophy locked in');
  assert(!v.locked[0].open);
  assert.strictEqual(v.locked[0].from, perth(2026, 10, 25, 0), 'week label should be Sun 25 Oct');
  // next week: earn more, lock again; earlier locked trophies stay forever
  give(p, { e: '👑', n: 'Crown of Olympus' }, 'div', 'Coral Sirens', perth(2026, 11, 2, 9));
  v = view(p, perth(2026, 11, 9, 9));
  assert.strictEqual(JSON.stringify(v.locked.map(t => t.e)), JSON.stringify(['👑', '🦉']));
  assert.throws(() => keep(p, v.locked[1].id, perth(2026, 11, 9, 10)), /isn't in your cabinet/, 'a locked trophy could be changed');
  v = view(p, perth(2026, 12, 25, 9)); // weeks with no trophies lock nothing
  assert.strictEqual(v.locked.length, 2);
});
test('no choice made: highest tier is kept (ebony > pearl > platinum > basic), then newest', () => {
  const give = F('awardTrophy_'), decide = F('decideTrophy_'), view = F('cabinetView_');
  const climb = (p, t, n, now) => { for (let k = 0; k < n; k++) decide(p, t.id, 'reroll', now, 0); };
  let p = {};
  climb(p, give(p, { e: '🦉', n: 'Owl' }, 'mul', 'X', perth(2026, 10, 26, 10)), 1, perth(2026, 10, 26, 11));     // platinum
  climb(p, give(p, { e: '🔱', n: 'Trident' }, 'mul', 'X', perth(2026, 10, 27, 10)), 3, perth(2026, 10, 27, 11)); // ebony (older than the next two)
  climb(p, give(p, { e: '👑', n: 'Crown' }, 'mul', 'X', perth(2026, 10, 28, 10)), 2, perth(2026, 10, 28, 11));   // pearl
  give(p, { e: '🏆', n: 'Cup' }, 'mul', 'X', perth(2026, 10, 30, 10)); // newest, basic, undecided
  assert.strictEqual(view(p, perth(2026, 10, 30, 11)).week.chosen, false);
  let v = view(p, perth(2026, 11, 1, 1));
  assert.strictEqual(v.locked[0].e, '🔱'); assert.strictEqual(v.locked[0].tier, 'ebony', 'ebony not preferred');
  assert(!v.locked[0].open);
  p = {};
  give(p, { e: '🦉', n: 'Owl' }, 'mul', 'X', perth(2026, 10, 26, 10));
  give(p, { e: '🔱', n: 'Trident' }, 'mul', 'X', perth(2026, 10, 30, 10));
  v = view(p, perth(2026, 11, 1, 1));
  assert.strictEqual(v.locked[0].e, '🔱', 'newest not kept'); assert(!v.locked[0].open);
});
test('old platinum trophies (plat: true) are read as tier platinum and converted', () => {
  const view = F('cabinetView_'), wk = F('trophyWeek_'), now = perth(2026, 10, 27, 10);
  const p = { cab: { wk: wk(now), keep: null, items: [{ id: 'a', e: '🦉', n: 'Owl', t: now - 1000, plat: true }],
                     locked: [{ id: 'b', e: '🔱', n: 'Trident', t: now - 9e8, plat: true, wk: wk(now) - 2 }] } };
  const v = view(p, now);
  assert.strictEqual(v.week.items[0].tier, 'plat'); assert(!('plat' in v.week.items[0]));
  assert.strictEqual(v.locked[0].tier, 'plat');
  assert.strictEqual(F('tierOf_')({ plat: true }), 'plat');
  const q = { cab: { wk: wk(now), items: [{ id: 'z', e: '🦉', n: 'Owl', t: now, plat: true, open: true }], locked: [] } };
  assert.strictEqual(F('decideTrophy_')(q, 'z', 'reroll', now, 0.01).outcome, 'pearl', 'an undecided old platinum trophy should re-roll for pearl');
});
test('losing the chosen trophy in a re-roll clears the choice', () => {
  const give = F('awardTrophy_'), decide = F('decideTrophy_'), keep = F('setKeeper_'), view = F('cabinetView_'), p = {};
  const now = perth(2026, 10, 27, 10);
  give(p, { e: '🦉', n: 'Owl' }, 'mul', 'X', now);
  const b = give(p, { e: '🔱', n: 'Trident' }, 'mul', 'X', now + 1);
  keep(p, b.id, now + 2);
  decide(p, b.id, 'reroll', now + 3, 0.5); // lost
  const v = view(p, now + 4);
  assert.strictEqual(v.week.chosen, false); assert.strictEqual(v.week.items.length, 1);
});
test('server actions: setKeeper (and old setFavourite) pick the week\'s trophy', () => {
  const id = winners[0], t = cab(id).week.items[0];
  let c = ok(call({ action: 'setKeeper', token: tokens[id], id: t.id })).cabinet;
  assert.strictEqual(c.week.keeper, t.id); assert(c.week.chosen);
  c = ok(call({ action: 'setFavourite', token: tokens[id], id: t.id })).cabinet;
  assert.strictEqual(c.week.keeper, t.id);
  assert(!call({ action: 'setKeeper', token: tokens[id], id: 'not-a-trophy' }).ok);
  assert(!call({ action: 'setKeeper', token: tokens[losers[0]], id: t.id }).ok, 'could pick someone else\'s trophy');
});
test('older cabinets: last week\'s favourite is locked in; this week\'s favourite becomes the chosen one', () => {
  const view = F('cabinetView_');
  const fav = { id: 'f1', e: '🦉', n: 'Owl', op: 'mul', team: 'X', t: perth(2026, 10, 20, 10) };
  let p = { cab: { wk: F('trophyWeek_')(perth(2026, 10, 27, 10)), fav: fav, items: [{ id: 'i1', e: '🔱', n: 'Trident', op: 'mul', team: 'X', t: perth(2026, 10, 27, 9) }] } };
  let v = view(p, perth(2026, 10, 27, 10));
  assert.strictEqual(v.locked.length, 1); assert.strictEqual(v.locked[0].id, 'f1');
  assert.strictEqual(v.week.items.length, 1); assert(!p.cab.fav);
  const fav2 = Object.assign({}, fav, { id: 'f2', t: perth(2026, 10, 26, 10) });
  p = { cab: { wk: F('trophyWeek_')(perth(2026, 10, 27, 10)), fav: fav2, items: [] } };
  v = view(p, perth(2026, 10, 27, 10));
  assert.strictEqual(v.locked.length, 0); assert.strictEqual(v.week.keeper, 'f2'); assert(v.week.chosen);
});
test('at most TROPHY_SHELF_MAX trophies in a week; every trophy has a name; never the previous round\'s', () => {
  const p = {}, give = F('awardTrophy_'), now = perth(2026, 10, 27, 10);
  for (let i = 0; i < 70; i++) give(p, { e: '🏆', n: 'Golden Cup' }, 'mul', 'x', now + i);
  assert.strictEqual(p.cab.items.length, F('CONFIG').TROPHY_SHELF_MAX);
  assert(F('CONFIG').TROPHIES.every(t => t[0] && t[1]));
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(F('pickTrophy_')('🏆').e);
  assert(!seen.has('🏆'), 'pickTrophy_ repeated the previous round\'s trophy');
});
test('showcase: defaults to the best locked-in trophy; the student can pick any locked-in one (not this week\'s)', () => {
  const give = F('awardTrophy_'), decide = F('decideTrophy_'), show = F('setShowcase_'), view = F('cabinetView_'), p = {};
  const a = give(p, { e: '🦉', n: 'Owl' }, 'mul', 'X', perth(2026, 10, 27, 10));
  decide(p, a.id, 'reroll', perth(2026, 10, 27, 11), 0); decide(p, a.id, 'reroll', perth(2026, 10, 27, 11), 0); // pearl -> locked on Sun 1 Nov
  give(p, { e: '🔱', n: 'Trident' }, 'mul', 'X', perth(2026, 11, 3, 10));   // basic -> locked on Sun 8 Nov
  const now = perth(2026, 11, 10, 10);
  const c = give(p, { e: '👑', n: 'Crown' }, 'mul', 'X', now);              // this week's, not locked yet
  let v = view(p, now);
  assert.strictEqual(v.locked.length, 2);
  assert.strictEqual(v.showcase.id, a.id, 'best locked-in (pearl) should be shown by default');
  assert.strictEqual(v.showcase.chosen, false);
  const trident = v.locked.find(t => t.e === '🔱');
  show(p, trident.id, now);
  v = view(p, now);
  assert.strictEqual(v.showcase.id, trident.id); assert.strictEqual(v.showcase.chosen, true);
  assert.throws(() => show(p, c.id, now), /Only trophies locked/, 'this week\'s trophy could be showcased');
  v = view(p, perth(2026, 11, 20, 10)); // more weeks lock: the chosen showcase stays
  assert.strictEqual(v.showcase.id, trident.id);
});
test('server actions: setShowcase saves; trophyRoom lists names + showcase trophies only, sorted, read-only', () => {
  // Give two students a locked-in trophy by backdating their cabinets a week.
  const back = id => { const p = F('getProfile_')(id); p.cab.wk -= 1; F('saveProfiles_')({ [id]: p }); };
  const wid = winners[0];
  back(wid);
  const c = cab(wid);
  assert(c.locked.length >= 1, 'backdated week was not locked in');
  const pick = c.locked[0];
  assert(!call({ action: 'setShowcase', token: tokens[wid], id: 'nope' }).ok);
  assert(!call({ action: 'setShowcase', token: tokens[losers[0]], id: pick.id }).ok, 'could showcase someone else\'s trophy');
  const r = ok(call({ action: 'setShowcase', token: tokens[wid], id: pick.id })).cabinet;
  assert.strictEqual(r.showcase.id, pick.id); assert(r.showcase.chosen);
  vm.runInContext('clearCache()', ctx);
  assert.strictEqual(cab(wid).showcase.id, pick.id, 'showcase not saved to the sheet');

  // A second student whose finished week has NOT been opened yet still appears (worked out on a copy).
  const other = winners.find(id => id !== wid && cab(id).week.items.length) || winners[1];
  const op = F('getProfile_')(other);
  if (!op.cab || !op.cab.items.length) { F('awardTrophy_')(op, { e: '🐬', n: 'Dolphin of Apollo' }, 'mul', 'X', Date.now()); }
  op.cab.wk -= 1; F('saveProfiles_')({ [other]: op });
  const sheetBefore = JSON.stringify(ctx.SpreadsheetApp.getActive().getSheetByName('Profiles').getDataRange().getValues());

  const room = ok(call({ action: 'trophyRoom', token: tokens[losers[0]] })).room;
  assert.strictEqual(room.students, 12);
  const names = room.plinths.map(p => p.name);
  assert(names.includes(nameOf[wid]) && names.includes(nameOf[other]), 'missing plinth: ' + names);
  assert.deepStrictEqual(names, names.slice().sort((a, b) => a.localeCompare(b)), 'not sorted by name');
  const mine = room.plinths.find(p => p.name === nameOf[wid]);
  assert.strictEqual(mine.e, pick.e); assert.strictEqual(mine.me, false);
  assert(room.plinths.every(p => !p.me), 'a student who has no plinth was marked as "me"');
  const raw = JSON.stringify(room);
  assert(!/"id"|"level|"avg|"r":|password|token/i.test(raw), 'trophy room sent more than names + trophies: ' + raw.slice(0, 200));
  assert.strictEqual(ok(call({ action: 'trophyRoom', token: tokens[wid] })).room.plinths.find(p => p.name === nameOf[wid]).me, true);
  assert.strictEqual(JSON.stringify(ctx.SpreadsheetApp.getActive().getSheetByName('Profiles').getDataRange().getValues()), sheetBefore,
    'opening the trophy room wrote to the sheet');
  assert(!call({ action: 'trophyRoom' }).ok, 'trophy room open without logging in');
});

/* ---------- 5. Play again, no-result rounds, placings ---------- */
console.log('\nPlay again, no-result rounds and placings');
const tview = () => ok(call({ action: 'roomState', teacherToken: teacher, code })).room;
/** Every player in the round sends a result: fn(id) -> {correct, wrong, seconds} (or null to skip). */
const submitAll = fn => {
  const room = tview();
  ids.forEach(id => {
    const sv = ok(call({ action: 'roomState', token: tokens[id] })).room;
    if (!sv.game || !sv.game.inGame) return;
    const r = fn(id); if (!r) return;
    ok(call({ action: 'submitResult', token: tokens[id], round: room.round, correct: r.correct, wrong: r.wrong || 0, seconds: r.seconds || 60 }));
  });
};
const teamsByName = room => Object.fromEntries(room.game.teams.map(t => [t.name, t.members.map(m => m.name).sort()]));

test('Play again is refused from the lobby (use Start there)', () => {
  const r = call({ action: 'playAgain', teacherToken: teacher, code, op: 'add', seconds: 60, teams: 'same' });
  assert(!r.ok && /results screen/.test(r.error), r.error);
});
test('Play again, SAME teams, same operation, new time: everyone still here plays, nobody re-joins', () => {
  goQuiet(code, ids[9]); // not on the class-game screen when the round starts
  ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'mul', teams: 3, seconds: 60 }));
  ok(call({ action: 'joinRoom', token: tokens[ids[9]] })); // arrives mid-round, waits for the next one
  submitAll(() => ({ correct: 15 }));
  const fin = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room;
  assert.strictEqual(fin.status, 'results');
  const before = teamsByName(fin), lastRound = fin.round;
  ok(call({ action: 'leaveRoom', token: tokens[ids[4]] })); // leaves on the results screen
  const room = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 90, teams: 'same' })).room;
  assert.strictEqual(room.status, 'playing');
  assert.strictEqual(room.round, lastRound + 1);
  assert.strictEqual(room.game.op, 'mul');
  assert.strictEqual(room.game.seconds, 90);
  assert.strictEqual(room.game.expected, 11, '12 in the room, minus the one who left');
  const after = teamsByName(room);
  assert.deepStrictEqual(Object.keys(after).sort(), Object.keys(before).sort(), 'team names changed');
  Object.keys(before).forEach(name => before[name].forEach(n => {
    if (n === nameOf[ids[4]]) return assert(!after[name].includes(n), 'student who left is still in a team');
    assert(after[name].includes(n), n + ' moved to a different team');
  }));
  assert(Object.values(after).some(m => m.includes(nameOf[ids[9]])), 'newcomer not put in a team');
  const sizes = Object.values(after).map(m => m.length);
  assert(Math.max(...sizes) - Math.min(...sizes) <= 1, 'newcomer not put in the smallest team: ' + sizes);
  const sv = ok(call({ action: 'roomState', token: tokens[ids[0]] })).room; // the student's normal results-screen poll
  assert.strictEqual(sv.status, 'playing');
  assert.strictEqual(sv.game.inGame, true);
  assert.strictEqual(sv.game.op, 'mul');
  assert(sv.game.startAt - Date.now() > 8000, 'countdown too short for students on the results screen');
  const again = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 90, teams: 'same' })).room;
  assert.strictEqual(again.round, room.round, 'pressing Play again twice started two rounds');
  ok(call({ action: 'joinRoom', token: tokens[ids[4]] })); // back for later rounds
  submitAll(() => ({ correct: 15 }));
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
});
test('Play again, SAME teams, new operation: teams are re-balanced, same number of teams, new names', () => {
  ok(call({ action: 'startGame', teacherToken: teacher, code, op: 'mul', teams: 3, seconds: 60 }));
  submitAll(() => ({ correct: 15 }));
  const fin = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room;
  const before = teamsByName(fin);
  ok(call({ action: 'leaveRoom', token: tokens[ids[4]] }));
  const room = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'add', seconds: 60, teams: 'same' })).room;
  assert.strictEqual(room.game.op, 'add');
  assert.strictEqual(room.game.teams.length, 3, 'number of teams changed');
  assert.strictEqual(room.game.individual, false);
  assert.strictEqual(room.game.expected, 11, 'student who left was put in a team');
  assert(typeof room.game.balanceSd === 'number', 'teams were not balanced');
  const after = teamsByName(room);
  Object.keys(after).forEach(name => assert(!before[name], 'team name reused: ' + name));
  const sizes = Object.values(after).map(m => m.length);
  assert(Math.max(...sizes) - Math.min(...sizes) <= 1, 'sizes differ by more than 1: ' + sizes);
  assert(!Object.values(after).flat().includes(nameOf[ids[4]]), 'student who left is still in a team');
  room.game.teams.forEach(t => t.members.forEach(m => assert(m.level >= 1)));
  ok(call({ action: 'joinRoom', token: tokens[ids[4]] }));
  submitAll(() => ({ correct: 15 }));
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
});
test('teams are built from each student\'s expected time for the NEW operation', () => {
  const stats = { a: { exp: 2 }, b: { exp: 2 }, c: { exp: 8 }, d: { exp: 8 } };
  const t = F('newTeams_')(['a', 'b', 'c', 'd'], stats, 2, {});
  t.groups.forEach(g => assert.strictEqual(g.reduce((s, id) => s + stats[id].exp, 0), 10, 'teams not even: ' + JSON.stringify(t.groups)));
});
test('Play again, NEW teams: chosen number of balanced teams, or individual', () => {
  let room = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'div', seconds: 60, teams: 4 })).room;
  assert.strictEqual(room.game.teams.length, 4);
  assert.strictEqual(room.game.expected, 12);
  assert.strictEqual(room.game.individual, false);
  submitAll(() => ({ correct: 12 }));
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
  room = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'sub', seconds: 60, teams: '0' })).room;
  assert.strictEqual(room.game.individual, true);
  assert.strictEqual(room.game.teams.length, 12);
  assert.strictEqual(room.game.balanceSd, null);
  submitAll(() => ({ correct: 12 }));
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
});
test('Play again, SAME after individual play: still individual, same code names, newcomer plays solo', () => {
  const before = Object.keys(teamsByName(tview()));
  ok(call({ action: 'leaveRoom', token: tokens[ids[6]] }));
  goQuiet(code, ids[6]);
  const room = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 60, teams: 'same' })).room;
  assert.strictEqual(room.game.individual, true);
  assert.strictEqual(room.game.teams.length, 11);
  room.game.teams.forEach(t => assert(before.includes(t.name), 'code name changed: ' + t.name));
  ok(call({ action: 'joinRoom', token: tokens[ids[6]] }));
  submitAll(() => ({ correct: 12 }));
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
  const r2 = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 60, teams: 'same' })).room;
  assert.strictEqual(r2.game.teams.length, 12, 'returning student not given a solo spot');
  assert.strictEqual(new Set(r2.game.teams.map(t => t.name)).size, 12, 'duplicate code name');
  submitAll(() => ({ correct: 12 }));
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
});
test('no result (nobody answers correctly): no trophy and no places', () => {
  const before = Object.fromEntries(ids.map(id => [id, cab(id).week.items.length]));
  ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'add', seconds: 60, teams: 3 }));
  submitAll(() => ({ correct: 0, wrong: 3 }));
  const fin = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room;
  assert.strictEqual(fin.status, 'results');
  fin.results.teams.forEach(t => {
    assert.strictEqual(t.rank, null, 'a team with no result got a place');
    assert(!t.trophy, 'a team with no result got a trophy');
    assert.strictEqual(t.avgTime, null);
  });
  ids.forEach(id => assert.strictEqual(cab(id).week.items.length, before[id], 'trophy given for a round with no result'));
  const me = ok(call({ action: 'roomState', token: tokens[ids[0]] })).room.results.me;
  assert(!me.trophy);
  assert.strictEqual(me.avgTime, null);
});
test('a team with no result gets no place; the others are still placed', () => {
  ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'add', seconds: 60, teams: 3 }));
  const room = tview(), zeroTeam = room.game.teams[0].name;
  const teamOf = Object.fromEntries(ids.map(id => [id, ok(call({ action: 'roomState', token: tokens[id] })).room.game.team.name]));
  const fast = room.game.teams[1].name; // the other two teams get clearly different results
  submitAll(id => ({ correct: teamOf[id] === zeroTeam ? 0 : teamOf[id] === fast ? 20 : 10 }));
  const t = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room.results.teams;
  assert.deepStrictEqual(t.map(x => x.rank), [1, 2, null]);
  assert.strictEqual(t[2].name, zeroTeam);
  assert(t[0].trophy && !t[2].trophy);
});
test('tie at 2 decimal places: the unrounded time decides the place', () => {
  ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 60, teams: 0 }));
  const a = ids[0], b = ids[1];
  submitAll(id => id === a ? { correct: 13, wrong: 0, seconds: 59.99 }   // 4.6146 s -> shows 4.61
                : id === b ? { correct: 13, wrong: 0, seconds: 59.95 }   // 4.6115 s -> shows 4.61, but faster
                : { correct: 5 });
  const t = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room.results.teams;
  assert.strictEqual(t[0].avgTime, t[1].avgTime, 'test set-up: both should show the same 2-decimal time');
  assert.strictEqual(t[0].rank, 1); assert.strictEqual(t[1].rank, 2);
  assert(t[0].avgRaw < t[1].avgRaw);
  assert(ok(call({ action: 'roomState', token: tokens[b] })).room.results.me.trophy, 'faster player did not get the trophy');
});
test('exact tie (same time): both share 1st and both get the trophy', () => {
  ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 60, teams: 0 }));
  const a = ids[2], b = ids[3];
  submitAll(id => id === a || id === b ? { correct: 20, wrong: 1 } : { correct: 6 });
  const t = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room.results.teams;
  assert.deepStrictEqual(t.slice(0, 3).map(x => x.rank), [1, 1, 3]);
  assert(t[0].trophy && t[1].trophy && t[0].trophy.e === t[1].trophy.e);
  [a, b].forEach(id => assert(ok(call({ action: 'roomState', token: tokens[id] })).room.results.me.trophy));
});
test('wrong answers add 2 s each: more correct but more wrong can lose', () => {
  assert.strictEqual(F('attemptTime_')(60, 10, 4), 6.8);
  assert.strictEqual(F('attemptTime_')(60, 20, 0), 3);
  ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'mul', seconds: 60, teams: 0 }));
  const a = ids[4], b = ids[5];
  submitAll(id => id === a ? { correct: 20, wrong: 0 }      // 60 / 20 = 3.000 s
                : id === b ? { correct: 21, wrong: 5 }      // (60 + 5 × 2) / 21 = 3.333 s (would be 2.857 s without the penalty)
                : { correct: 5 });
  const res = ok(call({ action: 'finishGame', teacherToken: teacher, code })).room.results;
  assert.strictEqual(res.teams[0].avgTime, 3); assert.strictEqual(res.teams[1].avgTime, 3.33);
  assert.strictEqual(res.teams[1].wrong, 5);
  const me = ok(call({ action: 'roomState', token: tokens[b] })).room.results.me;
  assert.strictEqual(me.avgTime, 3.33); assert.strictEqual(me.penalty, 10);
  assert(!JSON.stringify(res).includes('points'), 'points still in the results');
});
test('no points anywhere in what the server sends', () => {
  const r = ok(call({ action: 'teacherInfo', teacherToken: teacher }));
  assert(!JSON.stringify(r).match(/point|rankBy/i), JSON.stringify(r.rules));
  assert.strictEqual(r.rules.wrongPenaltySec, 2);
});

test('class round: dusty level is played, its undusted time balances the teams, the round clears the dust and counts', () => {
  const now = Date.now(), old = now - 21 * 86400000, id = ids[10]; // 3 weeks ago: 0.6 s of dust
  const p = F('getProfile_')(id);
  p.div = { 1: { r: [3.5, 3.5], n: 2, t: old }, 2: { r: [5, 5], n: 2, t: old } };
  F('saveProfiles_')({ [id]: p });
  assert.strictEqual(F('opSummary_')(p, 'div', 4, now).current, 1, 'test set-up: dust makes level 1 not fluent');
  const room = ok(call({ action: 'playAgain', teacherToken: teacher, code, op: 'div', seconds: 60, teams: 3 })).room;
  const m = [].concat(...room.game.teams.map(t => t.members)).find(x => x.name === nameOf[id]);
  assert.strictEqual(m.level, 1, 'should play level 1: 3.5 s + 0.6 s dust is over the 4 s cut-off');
  assert.strictEqual(m.exp, 3.5, 'expected time should be the level 1 time with no dust');
  assert.strictEqual(m.est, false);
  assert.strictEqual(ok(call({ action: 'roomState', token: tokens[id] })).room.game.level, 1);
  submitAll(() => ({ correct: 30 })); // 2 s each
  ok(call({ action: 'finishGame', teacherToken: teacher, code }));
  const me = ok(call({ action: 'roomState', token: tokens[id] })).room.results.me;
  assert.strictEqual(me.level, 1); assert.strictEqual(me.levelUp, true); assert.strictEqual(me.newLevel, 2);
  const st = ok(call({ action: 'profile', token: tokens[id] })).profile.div.levels[0];
  assert.strictEqual(st.dust, 0, 'class round cleared the dust');
  assert.strictEqual(st.avg, 2.75, 'class round counts: average of 3.5 and 2');
});

test('old profiles move to the new + and − level numbers (once only)', () => {
  const p = { add: { 1: { r: [2], n: 1, t: 1 }, 3: { r: [3], n: 1, t: 1 }, 4: { r: [4], n: 1, t: 1 }, 13: { r: [9], n: 1, t: 1 } },
              sub: { 2: { r: [2], n: 1, t: 1 }, 4: { r: [5], n: 1, t: 1 }, 11: { r: [6], n: 1, t: 1 } },
              mul: { 1: { r: [1], n: 1, t: 1 } }, cab: { wk: 1, items: [] } };
  F('migrateProfile_')(p);
  assert.deepStrictEqual(Object.keys(p.add), ['11', '20']); assert.strictEqual(p.add[11].r[0], 4); assert.strictEqual(p.add[20].r[0], 9);
  assert.deepStrictEqual(Object.keys(p.sub), ['11', '18']); assert.strictEqual(p.sub[11].r[0], 5);
  assert.strictEqual(p.mul[1].r[0], 1); assert(p.cab); assert.strictEqual(p.lv, 2);
  F('migrateProfile_')(p);
  assert.deepStrictEqual(Object.keys(p.add), ['11', '20'], 'running it again changes nothing');
});
test('migration happens when a saved profile is read', () => {
  const id = ids[11];
  F('saveProfiles_')({ [id]: { add: { 4: { r: [2], n: 1, t: Date.now() } } } });
  F('clearCache')();
  const v = ok(call({ action: 'profile', token: tokens[id] })).profile;
  assert.strictEqual(v.add.levels[10].avg, 2, 'old Addition L4 is now L11');
  assert.strictEqual(v.add.levels[3].avg, null);
});

test('practice length: 30 s first try, 60 s while not fluent, 30 s for good once fluency is shown', () => {
  const id = ids[9], tok = tokens[id];
  const secs = () => ok(call({ action: 'profile', token: tok })).profile.add.levels[14].practiceSecs; // add L15, cut-off 5 s
  assert.strictEqual(secs(), 30, 'never played');
  ok(call({ action: 'practiceSubmit', token: tok, op: 'add', level: 15, correct: 5, wrong: 0, seconds: 30 })); // 6 s
  assert.strictEqual(secs(), 60, 'played, not fluent');
  ok(call({ action: 'practiceSubmit', token: tok, op: 'add', level: 15, correct: 15, wrong: 0, seconds: 60 })); // 4 s -> avg 5 s
  assert.strictEqual(secs(), 30, 'fluent');
  ok(call({ action: 'practiceSubmit', token: tok, op: 'add', level: 15, correct: 3, wrong: 0, seconds: 30 })); // 10 s -> avg 7 s
  assert.strictEqual(secs(), 30, 'stays 30 s after fluency has been shown');
  const p = F('getProfile_')(id); p.add[15].t -= 60 * 86400000; // lots of dust
  assert.strictEqual(F('levelStats_')(p.add[15], 5, Date.now()).practiceSecs, 30);
});
test('subtraction L1-10: whole range 1-20 is used, never negative', () => {
  const seen = new Set(); const d = Levels.deck('sub', 7);
  for (let i = 0; i < 200; i++) { const q = d.next(); assert(q.answer >= 0); seen.add(q.pair[0]); }
  assert.strictEqual(seen.size, 14, '7 to 20');
  assert.strictEqual(Levels.factCount('add', 3), 20);
});

/* ---------- 6. The single file Haydn pastes into Apps Script ---------- */
console.log('\napps-script/Code.gs (the exact file pasted into Apps Script)');
test('Code.gs is up to date with server/*.js (run node tools/build-apps-script.js)', () => {
  const order = ['Config.js', 'Store.js', 'Fluency.js', 'Trophies.js', 'Rooms.js', 'Code.js'];
  const gs = fs.readFileSync(path.join(ROOT, 'apps-script/Code.gs'), 'utf8');
  order.forEach(f => assert(gs.includes(fs.readFileSync(path.join(ROOT, 'server', f), 'utf8')), 'Code.gs is missing the current ' + f));
});
test('Code.gs on its own: start a game, finish, Play again (same, new, individual), cabinet + trophy room', () => {
  const g = { console, Date, Math, JSON }; g.globalThis = g; vm.createContext(g);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/demo/mock-gas.js'), 'utf8'), g);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script/Code.gs'), 'utf8'), g, { filename: 'Code.gs' });
  g.MockGas.reset(); g.MockGas.seedDemo();
  const c = r => { const x = vm.runInContext('handleRequest(' + JSON.stringify(r) + ')', g); assert(x.ok, r.action + ': ' + x.error); return x; };
  const tt = c({ action: 'teacherLogin', password: 'changeme' }).teacherToken;
  const toks = c({ action: 'classList' }).students.map(s => c({ action: 'setPassword', studentId: s.id, password: 'pass1' }).token);
  const rc = c({ action: 'openRoom', teacherToken: tt }).room.code;
  toks.forEach(k => c({ action: 'joinRoom', token: k }));
  let r = c({ action: 'startGame', teacherToken: tt, code: rc, op: 'mul', teams: 3, seconds: 60 }).room;
  const play = () => { toks.forEach(k => c({ action: 'submitResult', token: k, round: r.round, correct: 10, wrong: 0, seconds: 60 })); c({ action: 'finishGame', teacherToken: tt, code: rc }); };
  play();
  [['same', 3], ['4', 4], ['0', 12]].forEach(([teams, n]) => {
    r = c({ action: 'playAgain', teacherToken: tt, code: rc, op: 'add', seconds: 60, teams }).room;
    assert.strictEqual(r.status, 'playing'); assert.strictEqual(r.game.teams.length, n);
    play();
  });
  assert(c({ action: 'cabinet', token: toks[0] }).cabinet.showcase);
  assert(Array.isArray(c({ action: 'trophyRoom', token: toks[0] }).room.plinths));
});
test('server version in Code.gs matches js/config.js (otherwise the teacher page shows a warning)', () => {
  const page = fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8').match(/SERVER_VERSION:\s*(\d+)/);
  assert(page, 'SERVER_VERSION missing from js/config.js');
  assert.strictEqual(ok(call({ action: 'teacherInfo', teacherToken: teacher })).rules.serverVersion, Number(page[1]));
  assert.strictEqual(Number(page[1]), 16);
});

console.log(failures ? '\n' + failures + ' FAILED\n' : '\nAll tests passed\n');
process.exit(failures ? 1 : 0);
