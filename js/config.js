/**
 * BROWSER SETTINGS
 * ---------------------------------------------------------------
 * API_URL: paste your Apps Script web app URL (ends in /exec).
 *          Leave it as 'DEMO' to try everything offline in one browser (no Google needed).
 */
window.APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbw6v67ApYAtR9wygDcr2B3mqfZXnwQHWU8BVvD5TqagO6yoDPQ8GzzE1mPBXCmPjIUMxA/exec',

  // Must match SERVER_VERSION in server/Config.js. If Apps Script is running older code, the teacher page says so.
  SERVER_VERSION: 16,

  // ---- Polling (how often screens ask the server "anything new?") ----
  // Each poll is a cache read on the server (no sheet access). Nothing is polled while a game is being played.
  // Student polls also tell the server "I'm still on the class-game screen" — see PRESENCE_TTL_SEC in server/Config.js.
  LOBBY_POLL_MS: 3000,      // students waiting in the lobby. Keep below START_DELAY_MS in server/Config.js
  RESULTS_POLL_MS: 4000,    // students waiting for results / the next round
  NO_ROOM_POLL_MS: 6000,    // students who pressed Multiplayer before the teacher opened a room
  TEACHER_POLL_MS: 2500,    // teacher screen (lobby, and collecting results after the timer ends)
  POLL_JITTER_MS: 1000,     // random extra delay so 25 iPads don't all ask at the same instant

  // ---- Choices shown on screen ----
  PRACTICE_SECONDS: 30,     // practice length if the server doesn't say (it sends 30 or 60 per level: see PRACTICE_SECONDS_* in server/Config.js)
  GAME_SECONDS: [60, 90, 120, 180, 300],
  TEAM_COUNTS: [0, 2, 3, 4, 5, 6, 7, 8],   // number of teams the teacher can pick; 0 = individual play

  // ---- Fluency meter + re-roll power bar ----
  // Shown under the fluency meter (menu, trophy cabinet) and the re-roll power bar (win screen, cabinet) — Haydn's wording requests.
  // NOTE: the re-roll odds do NOT depend on fluency (see REROLL_LADDER in server/Config.js); these lines are motivational only.
  FLUENCY_REROLL_NOTE: 'More fluent levels = more re-roll power! Keep the dust 🧹 off your levels.',
  POWER_NOTE: 'Your re-roll power comes from your fluent levels. The more levels you\'re fluent in, the more likely a re-roll will work. Keep the dust 🧹 off!',

  // ---- Feel ----
  WRONG_PAUSE_MS: 900,      // how long the correct answer shows after a wrong answer
  RIGHT_FLASH_MS: 160,
  MAX_ANSWER_DIGITS: 6,

  // ---- Working-out animations (v16, js/anim.js): + and − Levels 1–10, × and ÷ Levels 1–12 ----
  ANIMATIONS: true,         // false = no animations anywhere
  ANIM_REVEAL_MS: 5000      // the step that shows the answer starts this many ms after the question appears (v18: 5 s, was 4 s)
};
