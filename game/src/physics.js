// Sunday Strikers — physics: the ball, the walls and the goals.
// One job: move the ball, bounce it off the pitch surround, and say when
// it crosses a goal line inside the mouth. Players are moved by players.js.

import {
  BALL_BOUNCE,
  BALL_FRICTION,
  BALL_GRAVITY,
  BALL_R,
  GOAL_DEPTH,
  GOAL_HALF,
  PITCH,
  PITCH_CY,
  clamp,
} from './config.js';

/** A fresh ball, sitting on the centre spot. */
export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH_CY,
    z: 0, // height above the pitch; shots rise, then gravity brings them down
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the player dribbling it, or null when it is loose
    lastTouch: null, // team key that touched it last, for kick-off credit
    trail: [], // recent positions, drawn as a motion blur when it is fast
    pickupCooldown: 0, // seconds during which nobody may pick it up
  };
}

/**
 * Step the ball one frame. Returns 'home' or 'away' when a goal is scored,
 * 'out' when it hit a wall, or null. The caller owns possession, kick-off
 * resets and the clock; this module only moves the ball and reports events.
 */
export function stepBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its carrier's movement.
    const p = ball.owner;
    const mx = p.moveX || 0;
    const my = p.moveY || 0;
    const m = Math.hypot(mx, my) || 1;
    const ahead = 17;
    ball.x = p.x + (mx / m) * ahead;
    ball.y = p.y + (my / m) * ahead;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    return null;
  }

  if (ball.pickupCooldown > 0) ball.pickupCooldown -= dt;

  // Rolling friction and gravity for the height.
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vz -= BALL_GRAVITY * dt;
  ball.z += ball.vz * dt;
  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 70) ball.vz = -ball.vz * 0.45;
    else ball.vz = 0;
  }
  if (Math.abs(ball.vx) < 4 && Math.abs(ball.vy) < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Motion trail: keep the last few spots while it is moving fast, so a
  // shot reads at speed.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 320) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 7) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  // Walls: the ball bounces off the surround everywhere except the goal
  // mouths, where crossing the line is a goal. This is arcade rules on
  // purpose — no throw-ins, the match keeps flowing.
  const left = PITCH.x + BALL_R;
  const right = PITCH.x + PITCH.w - BALL_R;
  const top = PITCH.y + BALL_R;
  const bottom = PITCH.y + PITCH.h - BALL_R;
  let event = null;

  // The left goal is the one home defends, so a ball in it is away's goal;
  // the right goal is the one away defends, so a ball in it is home's.
  // A goal counts when the whole ball has crossed the line (its centre a
  // ball-radius past it), while it is inside the mouth and moving goalward.
  const inMouth = Math.abs(ball.y - PITCH_CY) < GOAL_HALF;
  if (ball.x < PITCH.x - BALL_R && inMouth && ball.vx < 0) {
    return 'away';
  }
  if (ball.x > PITCH.x + PITCH.w + BALL_R && inMouth && ball.vx > 0) {
    return 'home';
  }

  if (ball.x < left) {
    if (inMouth && ball.x > PITCH.x - GOAL_DEPTH) {
      // Inside the goal mouth: let it travel into the net.
      ball.x = Math.max(ball.x, PITCH.x - GOAL_DEPTH + BALL_R);
    } else {
      ball.x = left;
      ball.vx = Math.abs(ball.vx) * BALL_BOUNCE;
      event = 'out';
    }
  } else if (ball.x > right) {
    if (inMouth && ball.x < PITCH.x + PITCH.w + GOAL_DEPTH) {
      ball.x = Math.min(ball.x, PITCH.x + PITCH.w + GOAL_DEPTH - BALL_R);
    } else {
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * BALL_BOUNCE;
      event = 'out';
    }
  }
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * BALL_BOUNCE;
    event = event || 'out';
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * BALL_BOUNCE;
    event = event || 'out';
  }
  return event;
}

/** Launch the ball loose in a direction, with an optional loft. */
export function launchBall(ball, dirX, dirY, speed, loft) {
  const m = Math.hypot(dirX, dirY) || 1;
  ball.owner = null;
  ball.vx = (dirX / m) * speed;
  ball.vy = (dirY / m) * speed;
  ball.vz = loft || 0;
  ball.pickupCooldown = 0.28;
  ball.trail.length = 0;
}

/**
 * The goal lines, for the renderer and the keeper: the x of each goal line
 * and the y range of its mouth.
 */
export function goalLine(teamKey) {
  // The goal a team defends: home defends the left line, away the right.
  const x = teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  return { x, top: PITCH_CY - GOAL_HALF, bottom: PITCH_CY + GOAL_HALF };
}

/** Keep a point inside the pitch, with a small margin for players. */
export function clampToPitch(x, y, margin) {
  return {
    x: clamp(x, PITCH.x + margin, PITCH.x + PITCH.w - margin),
    y: clamp(y, PITCH.y + margin, PITCH.y + PITCH.h - margin),
  };
}
