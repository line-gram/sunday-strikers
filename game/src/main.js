// Sunday Strikers — main: the game loop and the start-up wiring.
// One job: build the match, run it at 60 fps, and render it. It also
// understands ?shot=<scene>&seed=<n>, which stages one fixed frame of a
// scene so the maker can screenshot the game exactly as it plays.

import { VIEW_H, VIEW_W, mulberry32 } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createMatch, handleActions, showBanner, stepMatch } from './match.js';
import { stepPlayers } from './players.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7');

const audio = createAudio();
const input = createInput(canvas);
const rng = mulberry32(shot ? seed : (Date.now() % 2147483647));
const match = createMatch(rng);

// Debug handle: lets a play-test drive the match and read its state.
window.__sundayStrikers = { match, input };

// First gesture unlocks audio (the browser's autoplay rule).
window.addEventListener('keydown', () => audio.unlock(), { once: true });
window.addEventListener('mousedown', () => audio.unlock(), { once: true });

/** One fixed simulation step: players, actions, then the match. */
function step(dt) {
  input.update();
  if (match.paused) return;
  if (match.phase === 'play') {
    stepPlayers(match, input, dt);
    handleActions(match, input, audio);
  }
  stepMatch(match, input, audio, dt);
}

if (shot) {
  // Screenshot mode: stage one scene, simulate a few frames so the ball,
  // the trail and the crowd settle, render once, and stop. Deterministic
  // for a given seed, so the same URL always renders the same frame.
  stageShot(match, shot, seed);
  const settle = shot === 'play' ? 40 : 25;
  for (let i = 0; i < settle; i++) step(1 / 60);
  render(ctx, match, 3.25);
  document.title = 'Sunday Strikers — ' + shot;
} else {
  // Live play: requestAnimationFrame with a clamped delta.
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    render(ctx, match, match.time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/**
 * Arrange one scene for a screenshot. Each scene is a real moment of the
 * game, set up from the same state the live game uses — kick-off, open
 * play, a goal celebration and the full-time result.
 */
function stageShot(m, scene, seedValue) {
  const players = m.players;
  const byRole = (team, role) => players.find((p) => p.team === team && p.role === role);
  const byNum = (team, num) => players.find((p) => p.team === team && p.num === num);

  if (scene === 'start') {
    // Kick-off: both teams in formation, 0–0, the clock at 3:00.
    m.phase = 'title';
    m.clock = 180;
    m.score = { home: 0, away: 0 };
    showBanner(m, 'SUNDAY STRIKERS', 'Press SPACE or click to kick off', 999);
    return;
  }

  if (scene === 'play') {
    // Open play, 1–0 to the Comets, 1:47 left: the ball is loose and
    // rolling up the right wing with both teams chasing it.
    m.phase = 'play';
    m.clock = 107;
    m.score = { home: 1, away: 0 };
    m.banner = '';
    m.bannerSub = '';
    m.crowd = 0.4;
    byRole('home', 'FWD').x = 830;
    byRole('home', 'FWD').y = 300;
    byRole('home', 'MID').x = 700;
    byRole('home', 'MID').y = 430;
    byRole('home', 'GK').x = 128;
    byRole('home', 'GK').y = 380;
    byNum('home', 4).x = 480;
    byNum('home', 4).y = 250;
    byNum('home', 3).x = 430;
    byNum('home', 3).y = 480;
    byRole('away', 'FWD').x = 880;
    byRole('away', 'FWD').y = 350;
    byRole('away', 'MID').x = 760;
    byRole('away', 'MID').y = 470;
    byRole('away', 'GK').x = 1152;
    byRole('away', 'GK').y = 350;
    byNum('away', 4).x = 950;
    byNum('away', 4).y = 260;
    byNum('away', 3).x = 1010;
    byNum('away', 3).y = 460;
    m.ball.owner = null;
    m.ball.x = 820;
    m.ball.y = 340;
    m.ball.z = 0;
    m.ball.vx = 320;
    m.ball.vy = 60;
    m.ball.vz = 0;
    m.ball.pickupCooldown = 0.5;
    m.ball.trail = [
      { x: 780, y: 330, z: 0 },
      { x: 795, y: 334, z: 0 },
      { x: 808, y: 337, z: 0 },
    ];
    m.controlled = byRole('home', 'FWD');
    return;
  }

  if (scene === 'goal') {
    // The moment after the Comets' second: 2–1, 0:58 left, the crowd on
    // its feet and the GOAL banner up, the scorer wheeling away.
    m.phase = 'goal';
    m.goalTimer = 2.2;
    m.clock = 58;
    m.score = { home: 2, away: 1 };
    m.crowd = 1;
    showBanner(m, 'GOAL!', 'COMETS score — 2 : 1', 2.2);
    byRole('home', 'FWD').x = 1090;
    byRole('home', 'FWD').y = 300;
    byRole('home', 'MID').x = 980;
    byRole('home', 'MID').y = 420;
    byRole('home', 'GK').x = 128;
    byRole('home', 'GK').y = 360;
    byNum('home', 4).x = 700;
    byNum('home', 4).y = 260;
    byNum('home', 3).x = 640;
    byNum('home', 3).y = 480;
    byRole('away', 'GK').x = 1140;
    byRole('away', 'GK').y = 300;
    byRole('away', 'FWD').x = 760;
    byRole('away', 'FWD').y = 330;
    byRole('away', 'MID').x = 820;
    byRole('away', 'MID').y = 470;
    byNum('away', 4).x = 990;
    byNum('away', 4).y = 250;
    byNum('away', 3).x = 900;
    byNum('away', 3).y = 520;
    m.ball.owner = null;
    m.ball.x = 1170;
    m.ball.y = 330;
    m.ball.z = 0;
    m.ball.vx = 30;
    m.ball.vy = 10;
    m.ball.vz = 0;
    m.ball.pickupCooldown = 2;
    m.controlled = byRole('home', 'FWD');
    return;
  }

  if (scene === 'end') {
    // Full time: 3–2 to the Comets, the result banner up.
    m.phase = 'fulltime';
    m.clock = 0;
    m.score = { home: 3, away: 2 };
    m.crowd = 0.7;
    showBanner(m, 'FULL TIME', 'COMETS WIN!  3 : 2', 999);
    byRole('home', 'FWD').x = 830;
    byRole('home', 'FWD').y = 330;
    byRole('home', 'MID').x = 700;
    byRole('home', 'MID').y = 430;
    byRole('home', 'GK').x = 128;
    byRole('home', 'GK').y = 360;
    byNum('home', 4).x = 480;
    byNum('home', 4).y = 250;
    byNum('home', 3).x = 430;
    byNum('home', 3).y = 480;
    byRole('away', 'FWD').x = 880;
    byRole('away', 'FWD').y = 350;
    byRole('away', 'MID').x = 760;
    byRole('away', 'MID').y = 470;
    byRole('away', 'GK').x = 1152;
    byRole('away', 'GK').y = 350;
    byNum('away', 4).x = 950;
    byNum('away', 4).y = 260;
    byNum('away', 3).x = 1010;
    byNum('away', 3).y = 460;
    m.ball.owner = null;
    m.ball.x = 640;
    m.ball.y = 360;
    m.ball.z = 0;
    m.ball.vx = 0;
    m.ball.vy = 0;
    m.ball.vz = 0;
    m.ball.pickupCooldown = 2;
    m.controlled = byRole('home', 'FWD');
    return;
  }

  // Unknown scene: fall back to the title screen.
  m.phase = 'title';
}
