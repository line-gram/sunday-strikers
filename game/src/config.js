// Sunday Strikers — shared constants, pitch geometry and small helpers.
// One job: every number and pure helper the rest of the game agrees on.

// Canvas backing size. The page scales the canvas to fit the window, but the
// game always simulates and draws in these coordinates, so screenshots are
// pixel-identical no matter the window.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch rectangle inside the canvas. The ring between the pitch edge and
// the canvas edge is the stands, where the crowd sits.
export const PITCH = { x: 100, y: 112, w: 1080, h: 496 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

// Goals sit on the left and right edges, centred vertically.
export const GOAL_HALF = 56; // half the goal mouth height
export const GOAL_DEPTH = 30; // how far the net sticks out past the line
export const BALL_R = 9;
export const PLAYER_R = 15;

// A match lasts three minutes of playing time. The clock only runs while the
// ball is in play, so a match always ends and a result screen can follow.
export const MATCH_SECONDS = 180;

// Teams. Crimson Comets (the player's team) attack the right-hand goal;
// Azure Anchors attack the left-hand goal.
export const TEAMS = {
  home: {
    key: 'home',
    name: 'Crimson Comets',
    short: 'COMETS',
    shirt: '#e5484d',
    trim: '#ffffff',
    shorts: '#7d1f24',
    attackDir: 1, // attacks +x (right goal)
  },
  away: {
    key: 'away',
    name: 'Azure Anchors',
    short: 'ANCHORS',
    shirt: '#2f6fed',
    trim: '#cfe3ff',
    shorts: '#173a75',
    attackDir: -1, // attacks -x (left goal)
  },
};

// Roles, in formation order: goalkeeper, two defenders, one midfielder,
// one forward. Numbers are shirt numbers.
export const FORMATION = [
  { role: 'GK', num: 1 },
  { role: 'DEF', num: 4 },
  { role: 'DEF', num: 3 },
  { role: 'MID', num: 8 },
  { role: 'FWD', num: 9 },
];

// Movement and stamina. Sprinting is fast but drains stamina; walking
// restores it, so a sprint has to be spent, not held.
export const WALK_SPEED = 235;
export const SPRINT_SPEED = 330;
export const AI_SPEED = 225;
export const GK_SPEED = 265;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 32; // per second of sprinting
export const STAMINA_REGEN = 15; // per second while not sprinting
export const STAMINA_MIN_SPRINT = 12; // need this much to start a sprint

// Ball physics.
export const BALL_FRICTION = 1.55; // exponential damping per second
export const BALL_GRAVITY = 950; // px/s^2, pulls the ball's height back down
export const BALL_BOUNCE = 0.55; // wall bounce keeps this much speed
export const PASS_SPEED = 540;
export const SHOT_SPEED = 760;
export const SHOT_LOFT = 165; // upward speed of a shot, so a shot rises

// Tackling: a defender glued to the carrier wins the ball after this long.
export const STEAL_TIME = 0.38;
export const LUNGE_TIME = 0.28; // Space while defending: a short burst
export const LUNGE_SPEED = 430;

// Goalkeeper dive reach and the distance at which a shot makes him dive.
export const GK_DIVE_RANGE = 270;
export const GK_DIVE_SPEED = 520;

// How long the goal celebration lasts before the next kick-off.
export const GOAL_CELEBRATION = 2.8;

// --- small pure helpers -------------------------------------------------

/** Clamp a number into [lo, hi]. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Length of a 2D vector. */
export function len(x, y) {
  return Math.hypot(x, y);
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Deterministic random generator (mulberry32). Screenshot scenes and the
 * crowd use it so a given seed always renders the same frame.
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Format seconds as M:SS for the scoreboard clock. */
export function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}
