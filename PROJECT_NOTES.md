# Project notes (for Haydn + Claude when editing later)

## ⚠️ How to hand over every update (Haydn's standing instruction, updated 1 Dec 2026)
**Haydn should never have to double-handle files.**
1. **Commit and push every update straight to `main` of this repo (haydnsbooks/trials_of_olympus).** GitHub Pages serves `main`, so the game is live once pushed. No zips, no "upload these files" steps. Run `node tests/run-tests.js` before pushing.
   - Work from a fresh clone of `main` (never an old copy, e.g. the claude.ai project docs, which are out of date).
   - Only if pushing is impossible in that session (no write access): say so plainly, then give one zip of ALL files as the fallback.
2. **Apps Script is the only manual step** (GitHub can't update it). Whenever server code changes: bump `SERVER_VERSION` in both `server/Config.js` and `js/config.js`, rebuild with `node tools/build-apps-script.js`, push, and give Haydn ALL the Apps Script code in ONE file (`apps-script/Code.gs`) so he can select all → delete in Apps Script → paste → Save → Deploy a new version. Never ask him to edit individual server functions.
3. Front-end-only changes: nothing for Haydn to do except refresh (iPads may need a reload to drop the cached old files).
4. Finish with a line or two: what changed, that it's live on GitHub, and whether Code.gs needs pasting.

## Decisions made in v1 (Oct 2026)
- Stack: GitHub Pages (front end) + Google Apps Script web app bound to a Google Sheet (back end). Polling, not websockets.
- One active room at a time (single class). Students press "Class game"; no room code.
- Rooms, sessions and cached sheet data live in CacheService; the sheet is written once per class round / practice game.
- Questions are generated in the browser (`js/levels.js`); fluency/level logic lives only on the server (`server/Fluency.js`), so there is one source of truth.
- Students only ever receive team names (colour + Greek-myth code names), never other students' names. The teacher can reveal members on the results screen.
- Cut-offs are per operation (4 values on the teacher page) rather than one global value, because e.g. 5-digit addition can't reasonably share a cut-off with ×2.
- Multiplication questions randomly show either factor first (`SWAP_FACTORS` in `js/levels.js`).
- After a wrong answer the correct answer shows for 0.9 s, then a new question appears.
- Server code is kept as `.js` in `server/` so the demo and tests can run the exact same code. `node tools/build-apps-script.js` joins them into `apps-script/Code.gs`, the single file Haydn pastes into Apps Script (his project has just Code.gs).

## v2 changes (22 Oct 2026, Haydn's requests)
- ✕ Leave buttons on countdown + play screens (class games ask to confirm; leaving mid-round calls `leaveRoom`).
- Practice is always 1 minute (no time picker).
- Question decks: no fact twice in a row; whole fact set before repeating, in random order; wrong facts re-inserted later.
- Level names themed per operation, getting more epic: Addition = creatures, Subtraction = fruit, Multiplication = vehicles, Division = space. ×/÷ levels also show the table (e.g. "4× Bumpy Bus"); +/− show just the name.
- Operation order: add, sub, mul, div.
- Waiting room: green "You're in the game room" strip + lightning on every class-game waiting screen.
- Mount Olympus design: night sky + mountain, marble panels with gold pediments, fluted columns beside the play area, lightning flash on each correct answer, Cinzel + Nunito fonts. Team names are now Greek-myth creatures.

## v3 changes (22 Oct 2026)
- Game renamed "Trials of Olympus". ÷6 level renamed "Bubblegum Planet Zorp".
- One shared link: student login screen has a "Teacher login" link (and back).
- Students create their own password on first log-in (password column blank in the Students sheet). `setPassword` only works while blank. Teacher can reset from Class levels (`resetPassword`). Passwords stay plain text in the sheet so the teacher can look them up.

## v4 changes (23 Oct 2026, Haydn's requests)
- **Flip button on the number pad** (`js/game.js`, styles in `css/pad.css`, linked from `index.html`). ⇅ Flip sits to the right of the pad and swaps 7-8-9-on-top ↔ 1-2-3-on-top; the bottom row ⌫ 0 ✓ never moves. Whatever has been typed stays. The choice is saved per iPad (localStorage key `fg_pad_flipped`) and used for every later game, practice and class.
- **Level placement:** current level = lowest level whose fluency time is NOT at/under the cut-off, counting never-tried levels as not fluent. Haydn's example: L1 1.2 s, L2 1.1 s, nothing else tried → Level 3. Done by setting `MIN_ATTEMPTS_FOR_FLUENCY` to 1 (was 3), so one fast try now counts. Fluency time is still the average of the last 3 tries (or fewer if fewer played) + dust, and dust still pulls students back.
- Practice results screen no longer says "x of 3 tries done".
- Not yet confirmed with Haydn: a time exactly equal to the cut-off still counts as fluent (`<=`).

## v5 changes (23 Oct 2026, Haydn's requests)
- **Lobby only shows students who are actually on the Class game screen.** Cause found in the code: the room kept every student who had ever pressed Class game until they tapped "Leave the room". Reloading, closing the app, logging out or the iPad sleeping never told the server, so those students stayed listed and were put into the next round's teams (even while they were in Practice).
  - Fix: presence check-ins. Every request from a student's class-game screen (join, lobby/results polls, submit) refreshes a cache key `seen:CODE:id` lasting `PRESENCE_TTL_SEC` (30 s, `server/Config.js`). The teacher's lobby list, the student "x players in the room" count and team forming only include students whose key still exists. `startGame_` and `newRound_` remove anyone who has gone quiet. If they come back to the class-game screen, it re-joins by itself.
  - During a round nobody polls, so presence is not checked while status is `playing`.
  - Student app: a fresh page load (e.g. reload) calls `leaveRoom` straight away, since a loaded page always opens on the menu.
  - Start is refused with "No students are in the room right now." if nobody is on the class-game screen.
- **Teacher picks the number of teams** (Individual, 2–8 teams; `TEAM_COUNTS` in `js/config.js`) instead of players per team. A line under the choice shows e.g. "25 students → 6 teams of 4–5". Sizes still differ by at most 1; asking for more teams than students gives one per team. The server still accepts the old `teamSize` field in case a cached teacher page sends it.
- `game.teamSize` replaced by `game.teamCount` + `game.individual`.

## v6 changes (26 Oct 2026, Haydn's requests)
- **Trophy cabinet** (new file `server/Trophies.js`; screen in `js/student.js` → `showCabinet`; styles at the bottom of `css/style.css`).
  - Every player on the winning (rank 1) team of a class round gets the same trophy, chosen at random from `CONFIG.TROPHIES` (28 Greek-myth `[emoji, name]` pairs), never the same emoji as the previous round in that room (`room.lastTrophy`). Only players who sent in a result get it; a team with 0 correct gets none. Practice gives no trophies.
  - Stored inside each student's profile JSON as `profile.cab = { wk, fav, items[] }`, so a class round still writes the sheet once. Trophy = `{ id, e, n, op, team, t }`.
  - Win screen: the winner panel shows "Prize: <trophy>" on every screen (teacher too); the winning team's iPads also get a big "You won a trophy!" panel (`Celebrate.results`, `o.me.trophy`).
  - Cabinet: menu button **🏆 Trophy cabinet**. Big top shelf = favourite; shelves of 5 below, newest first, at least 2 shelves always drawn. Tap a trophy → `setFavourite` → it moves to the top shelf and the old favourite goes back on the shelves (sorted by date).
  - Weekly clear: trophy week = Sunday 00:00 Perth (`trophyWeek_`, separate from the Monday dust week). Clearing is lazy: whenever the cabinet is read or changed and the week number differs, the shelves are emptied and the favourite kept. No time trigger needed.
  - Shelves capped at `TROPHY_SHELF_MAX` (60) per week, oldest dropped.
  - Gold: any emoji is tinted gold by the `.trophy` CSS filter (sepia + saturate + hue-rotate + glow).
- **Teacher Passwords page** (`🔑 Passwords` in the teacher header, `showPasswords` in `js/teacher.js`): pick a student from a drop-down → Reset password → confirm. New teacher-only action `studentPasswords` (names + hasPassword, never the passwords; reads the sheet fresh so the list is right straight after a reset). Students without a password are marked "(no password yet)" and the button stays disabled for them. The old per-row button on Class levels still works.
- README: rules table updated (fluent = 1 attempt; trophies), demo instructions corrected (config.js holds the real URL; demo students create their own passwords).

## v7 changes (26 Oct 2026, Haydn's requests)
- **Play again from the results screen** (`playAgain_` in `server/Rooms.js`, action `playAgain`, panel in `drawResults` in `js/teacher.js`).
  - Drop-downs: Operation, Time, Teams. Teams = "Same teams (N teams)" / "Same as last round (individual play)", or "New: individual play / 2–8 teams".
  - Starts the next round straight away with everyone still on the class-game screen (presence check, same as Start). Students don't re-enter anything: their results screen keeps polling and goes straight into the countdown (no change needed in `js/student.js`). `PLAY_AGAIN_DELAY_MS` = 10 s (results-screen polls are every 4–5 s, so it's a little longer than the 8 s lobby start).
  - Same teams: same names/colours and members. Anyone who left drops out (an emptied team disappears); anyone new joins one of the smallest teams, whichever keeps team averages most even (individual rounds: newcomers get their own code name). If nobody from last round is left, new teams of the same kind are made. Levels are always worked out fresh for the chosen operation.
  - Pressing Play again twice doesn't start two rounds. From the lobby it is refused (Start is used there). "Back to lobby" keeps the old behaviour.
  - The Teams choice is remembered on the teacher's computer (`againTeams` in localStorage). Operation and time default to last round's.
- **Team balancing rewritten** (`formTeams_`, `improveTeams_`, `placeNewcomers_` in `server/Rooms.js`; `expectedTime_` in `server/Fluency.js`).
  - Each player's expected time = their average seconds-per-correct at THEIR OWN current level for the chosen operation (students on different levels mix freely). Team value = average of its players. Goal = lowest standard deviation of the team values.
  - Was: balanced on 1/time ("rate"), one snake draft + swaps. Now: balances the times themselves (Haydn's definition), tries `BALANCE_RESTARTS` (40) starting line-ups, and allows moving a player from a bigger to a smaller team as well as swaps. Sizes still differ by at most 1.
  - Dust is NOT included in the balancing time by default (`BALANCE_ADD_DUST: false`), because it isn't how fast they actually are. Never played their level → cut-off + 1.5 s (unchanged rule; flagged as an estimate).
  - Checked: never less even than the old method (100/100 random classes); in the rare uneven cases (worst seen 0.19 s, about 1 class in 10,000 over 0.1 s; also 0.17 s for 20 students in 8 teams of 2–3) an independent search (simulated annealing) found exactly the same spread, so these are limits of the numbers.
  - Teacher's playing screen shows each team's expected average and the spread (standard deviation), plus how many players' times are estimates. Room stores `assign[id].exp/est`, `team.exp`, `game.balanceSd`.
- **No result → no trophy, no places.** A team with no correct answers gets `rank: null`, is listed last as "No result" with "–" instead of a medal. If no team has a result: "No results this round", no trophy, no confetti. Personal `avgTime` is null when 0 correct (was seconds ÷ 1).
- **Near-ties.** Ranking now compares the unrounded time (`team.avgRaw`). Before, two teams that both rounded to e.g. 4.61 s were split on points even if one was really faster. Screens show a 3rd/4th… decimal place for any teams whose times would otherwise look the same (up to 6; `Celebrate.decimals`). Exactly equal time AND points → shared place; if that's 1st, every tied team gets the trophy ("A tie on Olympus!"). Exactly equal time but different points → placed on points, with a "same time · placed on points" note.
- Tests: 110 checks (`node tests/run-tests.js`), including Play again (same/new/individual), no-result rounds, 2-decimal ties, exact ties and balancing quality. Also run end to end in a browser (demo mode, 12 simulated students, 3 rounds).

## v8 changes (28 Oct 2026)
- Haydn got "playAgain_ is not defined" when pressing Play again (live, Apps Script). The Code.gs delivered on 26 Oct does contain `playAgain_` and works when that exact file is run (checked). So Google was running a copy that didn't match the delivered file; the cause wasn't visible from here.
- **Server version check:** `CONFIG.SERVER_VERSION` (server) and `SERVER_VERSION` (js/config.js) must match. The teacher page shows a red warning with the paste/deploy steps when they don't. Opening the `/exec` URL in a browser shows `serverVersion` and `playAgainInstalled`. **Bump both numbers whenever server code changes.**
- New tests load `apps-script/Code.gs` on its own (the exact file Haydn pastes) and play rounds including Play again, and check Code.gs was rebuilt from the current server files.

## v9 changes (29 Oct 2026, Haydn's requests) — SERVER_VERSION 9
- **No points.** Removed from the play screen, results, practice results and the server (`POINTS_*`, `RANK_BY` gone). The Attempts sheet keeps its `points` column so old rows line up; new rows leave it blank. New sheets made by `setup()` call that column `unused`.
- **Wrong answer = +1 s.** Time per correct answer = (seconds played + `WRONG_PENALTY_SEC` × wrong) / correct, everywhere: class ranking, each player's result, fluency levels (practice too) and so team balancing. Play screen: the Points box is now **Penalty +N s**, and the correct-answer reveal says "(+1 s)". Ranking: exact same time → shared place (points used to break ties).
  - Haydn's words were "+1 sec to the timer for the next correct answer". Because time per correct is a total ÷ correct, adding 1 s to the next correct answer = adding 1 s to the total. Built so wrong answers *after* the last correct answer also count (otherwise last-second guesses would be free) — to confirm.
- **Keep or re-roll** (`decideTrophy_` in `server/Trophies.js`, action `trophyDecision`). A won trophy starts "open" (undecided). On the win screen (or later in the cabinet) the student picks **Put it in my cabinet** or **🎲 Re-roll** (confirm box shows the odds). Re-roll: `REROLL_PLATINUM_CHANCE` 5% → platinum, `REROLL_LOSE_CHANCE` 95% → lost; any leftover chance → stays gold and undecided (only if the two are changed to add up to less than 100%). Platinum can't be re-rolled. Random number is drawn on the server. Undecided trophies count as gold when the week locks.
- **One trophy kept per week** (`setKeeper_`, action `setKeeper`; old `setFavourite` still works). Cabinet = this week's trophies (tap → ⭐ Keep this one this week) + "Locked in for good" shelves (one per week, labelled "Week of <Sunday>"). At Sunday 00:00 Perth the chosen trophy is locked in permanently and the week is cleared, done lazily the next time the cabinet is read or changed (the `cabinet` action now saves the profile when that happens). No choice → best one: platinum first, then newest.
  - `profile.cab` is now `{ wk, items, keep, locked }`. Old cabinets: a favourite from an earlier week is locked in; a favourite won this week becomes this week's chosen one.
- Platinum look: `.trophy.plat` CSS filter (silver-white + cool glow). Confetti when a re-roll comes up platinum.
- Tests: 121 (penalty maths, ranking with penalty, re-roll outcomes with set dice, about 5% platinum over 20,000 real rolls, weekly locking, auto-keep, migration, server actions). Checked in a browser with two student tabs: penalty display, win-screen choice, platinum re-roll, cabinet at desktop and phone width.

## v10 changes (3 Nov 2026, Haydn's requests) — SERVER_VERSION 10
- **Class level ignores dust.** Before, class rounds and team balancing used `current`, which counts dust, so a dusty fluent level pulled a student back to it. Now `opSummary_` also returns `classLevel` / `classMastered`: lowest level not fluent on its average alone (`cleanFluent`). Used by `playerStats_`, `expectedTime_` and the level-up check in `finishGame_`. Teams are still balanced on the lowest standard deviation of team averages, from each player's average at their class level (no dust).
- My levels, Practice's "Your level" and the teacher's Class levels page still use `current` (with dust), so a student can see a lower level there than they play in class. To confirm with Haydn.
- **Leave pop-ups.** After a round has been played, ← Leave the room (results, lobby, "round already running") asks "You're about to leave the lobby. Are all the rounds finished?" (`askLeave` in `js/student.js`). ✕ Leave on countdown and play screens uses the same wording plus "Your score for this round won't count" (every round). Leaving the lobby before any round has been played has no pop-up. Uses `window.confirm`, like the re-roll box.
- **Platinum message not added.** Haydn asked to tell students that more fluent levels raise the chance of platinum, while the odds stay fixed. That would be a false statement to students, so it wasn't built. Instead the cabinet shows the true count ("You're fluent in N of 60 levels across all four operations...", `fluentCount` in `js/student.js`; it counts the same ✅ levels as My levels, and the cabinet now also fetches the profile). If the odds ever really depend on fluent levels, the message becomes true and can be added.
- Tests: new checks for class level vs dust, including a full class round. Checked in Chromium in demo mode (all pop-ups, Cancel and OK, cabinet at tablet and phone width). Not checked on a real iPad.

## v11 changes (4 Nov 2026, Haydn's request) — SERVER_VERSION 11
- **Teams re-balance when the operation changes.** Cause: Play again's "Same teams" kept last round's members whatever operation came next (and that choice is the default and remembered), but teams are only balanced for the operation they were made for. Now in `playAgain_`, `teams: 'same'` with a different operation makes new balanced teams with the same number of teams and new names (`newTeams_` skips last round's names, so the change is visible). Same operation → same teams, as before. Individual play is unchanged.
- Teacher page: when a different operation is picked, the first Teams option changes to "Re-balanced (N teams)" and the hint says so. The rule is on the server, so a cached teacher page gets it too.
- Tests: new checks for re-balancing on a new operation. Not checked on a real iPad.

## v12 changes (18 Nov 2026, Haydn's requests) — SERVER_VERSION 12
- **Dust = +0.3 s per week** (`DUST_PER_WEEK`, was 0.5). Playing a level once (practice or class) clears all its dust (dust counts from the last attempt; unchanged).
- **Class rounds include dusty levels.** Class level = current level (lowest not fluent, dust included); `classLevel` in `opSummary_` is now just a copy of `current`. Undoes v10. Team balancing still uses the time **without** dust at that level (`expectedTime_`, `BALANCE_ADD_DUST: false`).
- **Every game counts** for fluency: practice and class rounds both `recordAttempt_` (already the case; checked) and both clear dust. Games under `MIN_ATTEMPT_SECONDS` (20 s) still aren't saved (e.g. joining a class round very late).
- **Penalty in single player:** already applied (`practiceSubmit` uses `attemptTime_` with wrong answers); now covered by tests.
- **Fluency time:** played once → that attempt; twice or more → average of the 2 most recent (`RECENT_ATTEMPTS: 2`, was 3). Older 3-attempt profiles just use their last 2.
- **Practice = 30 s** (`PRACTICE_SECONDS` in `js/config.js`).
- **New + and − Levels 1–10:** Addition L n = a + n, a = 1–10. Subtraction L n = a − n, answers 1–10 (a = n+1 to n+10). Tags "+7" / "−7" shown before the name. Then the multi-digit progression from Level 11 (Addition: old L4 2D+2D regrouping → L11 … 5D+5D L20; Subtraction: old L4 2D−2D no regrouping → L11 … 3D−3D L18). Old Addition L1–3 (1D+1D, 2D+1D) and Subtraction L1–3 (1D−1D, 2D−1D) removed. `LEVEL_COUNTS` add 20, sub 18.
  - **Profiles migrated** on read by `migrateProfile_` (`server/Fluency.js`, called in `getProfiles_`): old + / − L4+ move up 7; old L1–3 data dropped (still in the Attempts sheet). Profiles get `lv: 2` so it only happens once; saved with the student's next game. Attempts sheet rows from before 18 Nov use the OLD level numbers.
  - Every student starts + and − at the new Level 1 (never-tried levels count as not fluent).
- **Teacher 📋 Levels page** (`showLevels` in `js/teacher.js`): every level of every operation with name, what it asks, a random example and how many different facts (or "Random"). Built from `js/levels.js`, so it stays up to date. `Levels.factCount` added.
- Text updated: cut-offs page, Class levels page, My levels (dust 0.3 s), Practice level list.
- Tests: 144 checks. Teacher Levels page checked in Chrome (demo mode). Not checked on a real iPad.
- To confirm with Haydn: the new level names, and dropping the old L1–3 data. (a ranges replaced in v13.)

## v13 changes (18 Nov 2026, Haydn's requests) — SERVER_VERSION 13
- **+ and − Levels 1–10: first number is random 1–20** (was 1–10 / answers 1–10). Subtraction: a = n to 20, so never negative (n − n = 0 can come up). 20 facts per + level, 21 − n per − level.
- **Practice length per level:** 30 s on the first try; 30 s for good once fluency has been shown at that level; 60 s while played but not yet fluent. Server works it out (`practiceSecs` in `levelStats_`, `PRACTICE_SECONDS_SHORT/LONG` in `server/Config.js`). "Shown fluency" is saved as `f: true` on the level in the profile by `recordAttempt_` (fluency time without dust ≤ cut-off right after a practice OR class game). Profiles from before v13: counts as shown if their current average is at/under the cut-off. Dust doesn't bring back 60 s. Countdown shows "⏱ 30/60 seconds".
- To confirm with Haydn: 0 answers allowed in − L1–10; a class game can also unlock 30 s; once 30 s, always 30 s (even if dust or slower games make them not fluent, or the cut-off is raised later).

## v14 changes (25 Nov 2026, Haydn's requests) — SERVER_VERSION 14
(Built first against an old v10 copy in the claude.ai project, then merged onto v13 from GitHub; the v11–v13 work is kept.)
- **Dust = 0.2 s per week** (`DUST_PER_WEEK`, was 0.3). `dustFor_` rounds to 3 decimals (3 weeks = 0.6 exactly). Applies to everyone at once (dust is worked out from when each level was last played). My levels reads it from `rules.dustPerWeek`.
- **Fluency meter** (`fluencyMeter` in `js/student.js`): "⚡ Fluent levels N / 74 · P%" + bar on the student menu and the trophy cabinet. Counts `st.fluent` (dust included) across all four operations; the total comes from the profile, so it follows `LEVEL_COUNTS`. Note under it (`FLUENCY_REROLL_NOTE`): "More fluent levels = more re-roll power!"
- **Re-roll ladder** (`REROLL_LADDER` in `server/Config.js`, `decideTrophy_` / `nextStep_` in `server/Trophies.js`): a won trophy is basic (gold). Re-roll one step at a time: basic → platinum 20%, platinum → pearl 10%, pearl → ebony 5%. Miss at any step = trophy lost. Hit = same trophy changes colour and stays undecided, so the student keeps it or risks it for the next tier. Ebony is the top (decided automatically). Keeping ends the ladder. Stored as `trophy.tier` (`plat`/`pearl`/`ebony`, absent = basic); old `plat: true` trophies are converted. Outcomes: `kept` / `plat` / `pearl` / `ebony` / `lost`. Weekly auto-keep and default showcase prefer the highest tier, then newest. Looks: CSS filters `.trophy.plat` (silver), `.pearl` (white with pink/cyan glow), `.ebony` (black with gold rim).
- **No percentages shown; re-roll power bar.** The app never receives the chances (`rules.reroll` = `{steps: [{from, to, name}]}`; tested). Buttons: "🏆 Put it in my cabinet" / "🎲 Re-roll for <next tier>", with "If the re-roll works, it turns <tier>. If it doesn't, the trophy is gone!". Above them (win screen and cabinet) a **🎲 Re-roll power** bar = % of levels fluent now, dust included, "MAX" + pulse at 100%, and `POWER_NOTE` saying more fluent levels make a re-roll more likely to work. **Haydn's design (25 Nov): deliberately an illusion — the real odds are fixed and the same for every student.** (In v10 a similar message was left out; Haydn asked for it explicitly.)
- **Showcase trophy** (`setShowcase_`, action `setShowcase`, `profile.cab.show`): in the cabinet, locked-in trophies are tappable → "🏛️ Make this my showcase trophy". Not chosen → best locked-in one.
- **Trophy room** (`trophyRoom_`, action `trophyRoom`; `showTrophyRoom` / `mountHall` in `js/student.js`): menu button next to Trophy cabinet. Dark temple hall of marble plinths, one per student with a locked-in trophy: spotlight, floating showcase trophy, its name and tier, gold name plate with the student's **real name**. Sorted by name; own plinth says "(you)", is brighter and starts centred. Endless loop (`plinths[v mod N]` at `v × 210 px − offset`, only on-screen plinths in the page). Tap-and-drag anywhere (pointer events), glides when let go; arrow keys and sideways trackpad scroll also move it; `touch-action: pan-y` keeps vertical page scrolling. Read-only (works on profile copies, never writes the sheet). Sends only names + showcase trophies.
- Tests: 149 (all v13 tests plus dust 0.2, ladder with set dice incl. misses at each step, ~20/10/5% per step over 40,000 rolls each, no chances sent, highest-tier auto-keep, old-platinum migration, showcase rules, trophy room content/sort/privacy/no sheet write). Checked in Chrome demo mode (on the pre-merge copy): menu meter, win-screen power bar, platinum → pearl → ebony with recolouring, confirm box text, showcase, trophy room drag both ways and touch drag, phone width. Not checked on a real iPad.
- To confirm with Haydn: the Trophy room shows real names; students with no locked-in trophy get no plinth; re-rolls can also be done later from the cabinet until the week locks.

## v15 changes (26 Nov 2026, Haydn's request) — SERVER_VERSION 15
- **Class levels page = little column graphs** (`showOverview`, `graphSvg`, `graphColumns`, `timeColour` in `js/teacher.js`; `.sg-*` styles at the bottom of `css/style.css`). One row per student, one graph per operation, one column per level (20 for +, 18 for −, ×, ÷). Height = fluency time (dust included, the same time as everywhere else). Colour: 3 s or faster green → yellow/orange → 10 s or slower red (`GRAPH.FAST` / `GRAPH.SLOW`). Never-tried levels: dark red (`GRAPH.UNTRIED`), height = 10 s or the student's slowest time for that operation, whichever is greater.
- Each operation uses one y scale for the whole class (at least 10 s, rounded up to fit the tallest column), so heights compare down the page; a column above the top would get a ▲ (can't happen with the shared scale). Also shown: dashed gold cut-off line, ▲ under the current level, "Now L n" / "🏆 All fluent", hover/tap tooltip with level name and time (🧹 if dust). Reset password buttons kept.
- Server: `classOverview` now also sends `t` (every level's time, null = never tried) and `d` (dust flags) per operation. With an old server the page says to update Code.gs.
- Tests: 150 (class overview arrays). Checked in Chrome demo mode with seeded profiles. Not checked on a real iPad.
- Not specified by Haydn, chosen here: shared scale per operation; the cut-off line and current-level marker.

- **Update (26 Nov, Haydn):** every y axis is capped at 10 s (`GRAPH.SLOW`); slower times are drawn at 10 s and the tooltip shows the true time. Replaces the shared per-operation scale. Front end only (no Code.gs change). Never-tried columns are therefore always drawn at 10 s.

## v19 changes (8 Dec 2026, Haydn's request) — SERVER_VERSION 16 (new Code.gs)
- **Wrong answer = +2 s** (was +1 s), "so students must be accurate to achieve fluency". `WRONG_PENALTY_SEC: 2` in `server/Config.js`; the one setting is used by every mode: practice, class rounds (personal and team times), fluency levels/current level, and so team balancing. Play screen shows "(+2 s)" and the Penalty box counts up in 2s (it reads the server's value).
- Front-end fallbacks (used only if the server value is missing) changed 1 -> 2 in `js/game.js`, `js/celebrate.js`, `js/teacher.js`.
- Attempts saved before this change keep the time they were saved with (1 s per wrong); stored times are not recalculated. Fluency time uses the 2 most recent attempts, so each level moves to the 2 s rule as it is played.
- Tests updated (6.4 -> 6.8 s etc.); all pass.

## v18 changes (1 Dec 2026, Haydn's requests) — front end only, SERVER_VERSION stays 15
- **Answer step at 5 s** (`ANIM_REVEAL_MS: 5000` in `js/config.js`, was 4000). The step that shows the answer starts at 5.0 s; earlier steps are spread from 0.3 s. Checked on 660 questions across every animated level: last step starts at exactly 5000 ms.
- **Show/hide pictures button** (`[data-anim-toggle]` in `js/game.js`, styles at the bottom of `css/anim.css`): small pill at the top right of the animation box, "👁 Hide pictures" / "👁 Show pictures". Hidden = the animation box collapses to the short strip. Showing again restarts the current question's animation. Only on levels that have an animation. Choice remembered on that iPad **per student** (localStorage `fg_anim_hidden_<studentId>`), for practice and class games.
- **Locked on until fluent:** if the student has played the level before but has never shown fluency there (`attempts > 0 && !shown`, the same rule as 60 s practice), the pictures are always on and the button reads "🔒 Pictures on"; tapping it says "The pictures stay on until you're fluent at this level." Once fluency is shown at that level (`f` flag), the button unlocks for good. Never-tried levels are not locked. Worked out in `animOpts` in `js/student.js` from the profile; no server change.
- Class games: the student's profile is refreshed quietly on entering the lobby and on every results screen, so a round just played counts for the next round's lock.
- Phone width: with pictures hidden, the wrong-answer pill moves left so it doesn't sit under the button.
- Checked in Chrome demo mode (untried = unlocked, hide remembered across levels, played-not-fluent = locked + message, iPad landscape and phone). Not checked on a real iPad.
- To confirm with Haydn: "5th second" built as 5.0 s; unlock uses "has ever shown fluency" (dust or later slower games don't re-lock), matching the practice-length rule.

## v17 changes (1 Dec 2026, Haydn's requests) — front end only, SERVER_VERSION stays 15
- **Subtraction take-away frame** (`tenSub` in `js/anim.js`, `.an-frame-take` / `.an-cell-take` / `.an-ghost` / `.an-taken` in `css/anim.css`): third ten frame to the right of a "−", ghost outlines for the amount subtracted, counters move into them one at a time. 4-second rule unchanged (last move starts at 4.0 s). Checked in Chrome (14 − 5, 20 − 10, 7 − 7; bounds + timing on all facts).
- Hand-over rule confirmed by Haydn: push straight to `main`, no zips (see top of this file).

## v16 changes (1 Dec 2026, Haydn's requests) — front end only, SERVER_VERSION stays 15 (no Code.gs change)
- **Working-out animations** (new `js/anim.js` + `css/anim.css`, linked from `index.html`; hooked into `next()` in `js/game.js`). Shown under the timer bar, above the number sentence, on Addition + Subtraction Levels 1–10 and Multiplication + Division Levels 1–12 (`LIMITS` in `js/anim.js`), in practice and class games. Off switch: `ANIMATIONS: false` in `js/config.js`.
  - **+** ten frames: first number fills (always 3 frames, so the frame count gives nothing away); the added counters (gold) sit in a tray and move into the next empty cells one at a time.
  - **−** ten frames: 2 frames hold the first number, then a red-edged "take-away" frame on the right with the amount subtracted already marked as dashed ghost outlines; counters move one at a time (last-filled first) into those ghost cells (v17, Haydn's request; replaced the v16 tray).
  - **×** arrays: rows of the table number (`pair[0]`, whichever order the factors are shown), one row at a time, skip-count label per row; a single row builds square by square. Facts with a 10 or 11 use **MAB** instead (tens longs, + a unit cube for 11), one group at a time with skip-count labels.
  - **÷** grouping (quotition): all dots in a pool, groups of the DIVISOR size move into numbered boxes one at a time, so a group never holds the answer (Haydn's 40 ÷ 5 point). The pool's row width is never the divisor or the answer; boxes sit in fixed slots from the left (6 per row, always room for 2 rows), so neither shows the number of groups early.
  - **4-second rule:** the step that shows the answer (last counter / last row or group / last box) never starts before `ANIM_REVEAL_MS` (4000 ms) after the question appears; earlier steps are spread from 0.3 s. A one-step fact (e.g. 13 + 1) waits the full 4 s. Checked in Chrome on 2,640 random questions (last step never before 4000 ms) and every fact for bounds.
  - "The answer" here = the finished picture/last label. Counting the counters already shown (e.g. counting on) is the working out, not the answer.
- **Play screen layout:** Leave | Time · Correct · Penalty | level name on one row (HUD boxes shorter: smaller label and number); the wrong-answer "7 × 8 = 56 (+1 s)" note is now a pill over the bottom of the animation box, so the answer box sits right above the keypad. Levels with no animation keep a short strip there for the note.
- Checked in Chrome at iPad landscape (1024×768), portrait (768×1024) and phone (390×844): no scrolling, wrong-answer pill, 25 fast answers in a row. Not checked on a real iPad.
- Not specified by Haydn, chosen here: which picture per operation (above); the numbers shown on rows/groups/boxes; that the answer is never printed as a number by the animation itself (only by skip-count labels / box numbers after 4 s).

## Assumptions to confirm with Haydn
- Winner = lowest team time per correct answer (as specified), including 1 s per wrong answer (v9).
- v9: wrong answers after the last correct answer still add 1 s; the penalty also applies to practice and fluency levels; no weekly choice → best trophy (highest tier, then newest) is kept; undecided trophies can still be decided in the cabinet until the week locks.
- Current level = lowest non-fluent level, so dust on an earlier level pulls the student back to it (in class rounds too since v12).
- Practice results count towards the profile.
- Default cut-off 3 s for every operation until changed.
- v12: + and − Levels 1–10 use a = 1–10 (addition) and answers 1–10 (subtraction); 0 is never used.
- Team-count choices go up to 8 (`TEAM_COUNTS`); presence timeout 30 s.
- Trophies (v6): a winning-team member whose result never arrived (e.g. flat iPad) gets no trophy; the week locks at the very start of Sunday (00:00), so trophies won on a Sunday belong to the week ending the following Sunday.
- v7: balancing ignores dust (`BALANCE_ADD_DUST`); "Same teams" keeps sizes as they are after people leave (e.g. 4, 4, 2), only newcomers are evened out; a full tie (same time and points) shares 1st place and every tied team gets the trophy.

## Ideas not built yet
- Trophy room on the teacher page (to put up on the board).
- Placement test for new students (otherwise everyone starts at Level 1 and must play each level once to move up).
- Per-level cut-offs (e.g. 5D+5D addition needs more time than 2D+2D).
- Teacher "student detail" view with per-level history from the Attempts sheet.
- Multiple simultaneous classes (would need room codes).
- If live in-game leaderboards are ever wanted, Firebase Realtime Database would suit better than Apps Script polling.
- Better estimate for a level a student has never played (currently cut-off + 1.5 s), e.g. a short placement round.
