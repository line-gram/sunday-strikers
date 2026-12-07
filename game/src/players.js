// Sunday Strikers — players: movement, team AI, tackling, passing, shooting.
// One job: decide where every player runs and what happens to the ball when
// a player acts on it. The ball's own flight lives in physics.js.

import {
  AI_SPEED,
  BALL_R,
  FORMATION,
  GK_DIVE_RANGE,
  GK_DIVE_SPEED,
  GK_SPEED,
  GOAL_HALF,
  LUNGE_SPEED,
  LUNGE_TIME,
  PASS_SPEED,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  SHOT_LOFT,
  SHOT_SPEED,
  SPRINT_SPEED,
  STAMINA_DRAIN,
  STAMINA_MAX,
  STAMINA_MIN_SPRINT,
  STAMINA_REGEN,
  STEAL_TIME,
  TEAMS,
  WALK_SPEED,
  clamp,
  dist,
  lerp,
} from './config.js';
import { clampToPitch, launchBall } from './physics.js';

/** Build both teams: 5 players each, goalkeeper first, in formation order. */
export function createPlayers() {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    for (const slot of FORMATION) {
      players.push({
        team: teamKey,
        role: slot.role,
        num: slot.num,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        moveX: 0, // current movement direction (for the dribble offset)
        moveY: 0,
        stamina: STAMINA_MAX,
        sprinting: false,
        lungeTimer: 0,
        lungeX: 0,
        lungeY: 0,
        stealTimer: 0, // how long a defender has been glued to the carrier
        shootTimer: 0, // AI carrier's wind-up before it shoots
        homeX: 0, // formation anchor, used when the team is out of possession
        homeY: 0,
      });
    }
  }
  return players;
}

/**
 * Kick-off formation. The team kicking off puts its forward on the centre
 * spot with the ball; everyone else takes their formation place on their
 * own half. Home defends the left goal and attacks right.
 */
export function placeKickoff(players, kickoffTeam, ball) {
  for (const p of players) {
    const dir = TEAMS[p.team].attackDir;
    const back = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
    const sign = p.team === 'home' ? 1 : -1;
    let fx;
    let fy;
    if (p.role === 'GK') {
      fx = back + sign * 26;
      fy = PITCH_CY;
    } else if (p.role === 'DEF') {
      fx = PITCH_CX - dir * 250;
      fy = PITCH_CY + (p.num === 4 ? -110 : 110);
    } else if (p.role === 'MID') {
      fx = PITCH_CX - dir * 130;
      fy = PITCH_CY + 40;
    } else {
      fx = PITCH_CX - dir * 24;
      fy = PITCH_CY - 30;
    }
    // The kick-off forward stands on the spot instead.
    if (p.team === kickoffTeam && p.role === 'FWD') {
      fx = PITCH_CX;
      fy = PITCH_CY;
    }
    const clamped = clampToPitch(fx, fy, PLAYER_R + 4);
    p.x = clamped.x;
    p.y = clamped.y;
    p.vx = 0;
    p.vy = 0;
    p.moveX = dir;
    p.moveY = 0;
    p.homeX = p.x;
    p.homeY = p.y;
    p.stealTimer = 0;
    p.lungeTimer = 0;
    p.shootTimer = 0;
  }
  ball.x = PITCH_CX;
  ball.y = PITCH_CY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = players.find((p) => p.team === kickoffTeam && p.role === 'FWD') || null;
  ball.lastTouch = kickoffTeam;
  ball.pickupCooldown = 0;
  ball.trail.length = 0;
}

/** The nearest player of a team (or either team) to a point. */
export function nearestPlayer(players, x, y, teamKey) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (teamKey && p.team !== teamKey) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Step every player one frame: move the controlled player from input, run
 * the AI for the rest, resolve ball pickups and tackles, and keep players
 * inside the pitch and out of each other.
 * `game` carries players, ball, controlled, phase and a rng.
 */
export function stepPlayers(game, input, dt) {
  const { players, ball } = game;

  for (const p of players) {
    if (p === game.controlled) stepControlled(game, p, input, dt);
    else stepAI(game, p, dt);
  }

  // Integrate movement with smoothing, then clamp to the pitch.
  for (const p of players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const c = clampToPitch(p.x, p.y, PLAYER_R + 2);
    p.x = c.x;
    p.y = c.y;
    const moving = Math.hypot(p.vx, p.vy) > 20;
    if (moving) {
      const m = Math.hypot(p.vx, p.vy);
      p.moveX = p.vx / m;
      p.moveY = p.vy / m;
    }
  }

  // Players push each other apart so they never overlap.
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 1.7;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  resolveBallPickup(game);
  resolveTackles(game, dt);
}

/** The controlled player: input movement, sprint stamina, tackle lunge. */
function stepControlled(game, p, input, dt) {
  let mx = input.moveX;
  let my = input.moveY;
  const m = Math.hypot(mx, my);
  if (m > 1) {
    mx /= m;
    my /= m;
  }

  // Sprinting drains stamina; below the floor it is not available.
  const wantsSprint = input.sprint && p.stamina > 0;
  const canSprint = p.stamina > STAMINA_MIN_SPRINT || (p.sprinting && p.stamina > 0);
  p.sprinting = wantsSprint && canSprint && m > 0.1;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
  else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);

  // Lunge: Space while the other team has the ball is a burst toward it
  // that steals faster. It has its own timer and direction.
  if (input.lungePressed && game.ball.owner && game.ball.owner.team !== p.team) {
    p.lungeTimer = LUNGE_TIME;
    const dx = game.ball.x - p.x;
    const dy = game.ball.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.lungeX = dx / d;
    p.lungeY = dy / d;
  }

  let speed = p.sprinting ? SPRINT_SPEED : WALK_SPEED;
  let tx = mx * speed;
  let ty = my * speed;
  if (p === game.ball.owner) {
    speed *= 0.92; // dribbling is a touch slower than running free
    tx = mx * speed;
    ty = my * speed;
  }
  if (p.lungeTimer > 0) {
    p.lungeTimer -= dt;
    tx = p.lungeX * LUNGE_SPEED;
    ty = p.lungeY * LUNGE_SPEED;
  }
  const k = 1 - Math.exp(-12 * dt);
  p.vx = lerp(p.vx, tx, k);
  p.vy = lerp(p.vy, ty, k);
}

/** One AI player: pick a target point from the state of play and run at it. */
function stepAI(game, p, dt) {
  const { ball, players } = game;
  const target = aiTarget(game, p);
  let speed = AI_SPEED;
  if (p.role === 'GK') speed = GK_SPEED;

  // The AI carrier dribbles; everyone else runs free.
  if (ball.owner === p) {
    speed *= 0.92;
    // An AI carrier in shooting range winds up, then shoots.
    const gx = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const dGoal = dist(p.x, p.y, gx, PITCH_CY);
    if (dGoal < 300 && Math.abs(p.y - PITCH_CY) < 190) {
      p.shootTimer += dt;
      if (p.shootTimer > 0.55 + game.rng() * 0.5) {
        p.shootTimer = 0;
        aiShoot(game, p);
        return;
      }
    } else {
      p.shootTimer = 0;
    }
    // An AI carrier under pressure looks for a pass.
    const presser = nearestPlayer(players, p.x, p.y, p.team === 'home' ? 'away' : 'home');
    if (presser && dist(presser.x, presser.y, p.x, p.y) < 42 && game.rng() < dt * 1.4) {
      aiPass(game, p);
      return;
    }
  }

  // Goalkeeper dive: a fast ball heading for his goal makes him burst.
  if (p.role === 'GK' && !ball.owner) {
    const ownGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
    const headingHome = p.team === 'home' ? ball.vx < -160 : ball.vx > 160;
    const dGoal = Math.abs(ball.x - ownGoalX);
    if (headingHome && dGoal < GK_DIVE_RANGE) {
      const dy = ball.y - p.y;
      const d = Math.abs(dy) || 1;
      p.vx = lerp(p.vx, 0, 1 - Math.exp(-10 * dt));
      p.vy = lerp(p.vy, (dy / d) * GK_DIVE_SPEED, 1 - Math.exp(-10 * dt));
      return;
    }
  }

  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  let tx = 0;
  let ty = 0;
  if (d > 6) {
    tx = (dx / d) * speed;
    ty = (dy / d) * speed;
  }
  const k = 1 - Math.exp(-10 * dt);
  p.vx = lerp(p.vx, tx, k);
  p.vy = lerp(p.vy, ty, k);
}

/**
 * Where an AI player runs: it depends on who has the ball. Possession means
 * supporting runs and shape; defending means pressing the carrier and
 * covering the goal; a loose ball means the nearest player chases it.
 */
function aiTarget(game, p) {
  const { ball, players } = game;
  const ownGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const attackGoalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const dir = TEAMS[p.team].attackDir;

  if (p.role === 'GK') {
    // Shuffle along the line, tracking the ball, deeper when it is close.
    const t = clamp((ball.y - PITCH_CY) / (PITCH.h / 2), -1, 1);
    const depth = clamp(1 - Math.abs(ball.x - ownGoalX) / 500, 0, 1) * 34;
    return {
      x: ownGoalX + (p.team === 'home' ? 22 + depth : -22 - depth),
      y: PITCH_CY + t * (GOAL_HALF + 26),
    };
  }

  if (!ball.owner) {
    // Loose ball: the nearest outfield player of each team chases it.
    const chaser = nearestPlayer(
      players.filter((q) => q.team === p.team && q.role !== 'GK'),
      ball.x,
      ball.y,
    );
    if (chaser === p) {
      const lead = 0.22;
      return { x: ball.x + ball.vx * lead, y: ball.y + ball.vy * lead };
    }
    return goalSideSpot(game, p);
  }

  if (ball.owner.team === p.team) {
    // Our ball: the carrier dribbles at the goal; the rest spread out and
    // offer passing lanes, staying goal-side of their marker.
    if (ball.owner === p) {
      return dribbleTarget(game, p);
    }
    return supportSpot(game, p);
  }

  // Their ball: the two nearest press the carrier, the rest drop goal-side.
  const foes = players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (foes[0] === p || foes[1] === p) {
    const lead = 0.3;
    return { x: ball.x + ball.vx * lead, y: ball.y + ball.vy * lead };
  }
  return goalSideSpot(game, p);
}

/** The carrier's dribble target: the goal, steering around a close defender. */
function dribbleTarget(game, p) {
  const { ball, players } = game;
  const attackGoalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  let tx = attackGoalX;
  let ty = PITCH_CY;
  // Steer away from the nearest opponent if he is right on top of us.
  const foeKey = p.team === 'home' ? 'away' : 'home';
  const foe = nearestPlayer(players, p.x, p.y, foeKey);
  if (foe && dist(foe.x, foe.y, p.x, p.y) < 70) {
    const away = p.y < PITCH_CY ? 1 : -1;
    ty = PITCH_CY + away * 130;
    tx = p.x + (attackGoalX - p.x) * 0.5;
  }
  return { x: tx, y: ty };
}

/** A supporting run: push up the pitch, spread wide, stay onside of the ball. */
function supportSpot(game, p) {
  const { ball } = game;
  const dir = TEAMS[p.team].attackDir;
  const lane = p.role === 'DEF' ? -0.55 : p.role === 'MID' ? 0.05 : 0.55;
  const spread = p.num === 4 || p.num === 8 ? -150 : 150;
  const x = clamp(ball.x + dir * (140 + lane * 260), PITCH.x + 40, PITCH.x + PITCH.w - 40);
  const y = clamp(PITCH_CY + spread * (0.6 + 0.4 * Math.sin(p.num * 1.7)), PITCH.y + 40, PITCH.y + PITCH.h - 40);
  return { x, y };
}

/** Drop between the ball and our own goal, ready to intercept. */
function goalSideSpot(game, p) {
  const { ball } = game;
  const ownGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const x = lerp(ball.x, ownGoalX, 0.45);
  const y = lerp(ball.y, PITCH_CY, 0.35) + (p.num % 2 === 0 ? -60 : 60);
  return {
    x: clamp(x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
    y: clamp(y, PITCH.y + 30, PITCH.y + PITCH.h - 30),
  };
}

/** A loose ball within reach becomes that player's ball. */
function resolveBallPickup(game) {
  const { ball, players } = game;
  if (ball.owner || ball.pickupCooldown > 0 || ball.z > 26) return;
  for (const p of players) {
    if (dist(p.x, p.y, ball.x, ball.y) < PLAYER_R + BALL_R + 3) {
      ball.owner = p;
      ball.lastTouch = p.team;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.trail.length = 0;
      // Control follows the ball when our team wins it; when they win it,
      // control goes to our nearest player so we can defend at once.
      if (p.team === 'home') game.controlled = p;
      else game.controlled = nearestPlayer(players, ball.x, ball.y, 'home');
      return;
    }
  }
}

/**
 * A defender stuck to the carrier wins the ball. A lunging defender wins
 * it faster. The ball pops loose toward the tackler.
 */
function resolveTackles(game, dt) {
  const { ball } = game;
  const carrier = ball.owner;
  if (!carrier) return;
  const foeKey = carrier.team === 'home' ? 'away' : 'home';
  let pressed = false;
  for (const p of game.players) {
    if (p.team !== foeKey) continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    const reach = p.lungeTimer > 0 ? 34 : 24;
    if (d < reach) {
      pressed = true;
      const rate = p.lungeTimer > 0 ? 2.6 : 1;
      carrier.stealTimer += dt * rate;
      if (carrier.stealTimer >= STEAL_TIME) {
        const dx = p.x - carrier.x;
        const dy = p.y - carrier.y;
        const m = Math.hypot(dx, dy) || 1;
        carrier.stealTimer = 0;
        launchBall(ball, dx / m, dy / m, 190, 30);
        return;
      }
    }
  }
  if (!pressed) carrier.stealTimer = Math.max(0, carrier.stealTimer - dt * 2);
}

/**
 * Pass: pick the teammate best placed in the given direction — aligned
 * with it, open, and pushing forward — and roll the ball to meet his run.
 * Returns true when a pass was made.
 */
export function doPass(game, dirX, dirY) {
  const { ball, players } = game;
  const carrier = ball.owner;
  if (!carrier) return false;
  let dx = dirX;
  let dy = dirY;
  if (Math.hypot(dx, dy) < 0.1) {
    dx = TEAMS[carrier.team].attackDir;
    dy = 0;
  }
  const dm = Math.hypot(dx, dy);
  dx /= dm;
  dy /= dm;

  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const mx = mate.x - carrier.x;
    const my = mate.y - carrier.y;
    const md = Math.hypot(mx, my);
    if (md < 1) continue;
    const align = (mx / md) * dx + (my / md) * dy;
    const foeKey = carrier.team === 'home' ? 'away' : 'home';
    const nearestFoe = nearestPlayer(players, mate.x, mate.y, foeKey);
    const openness = nearestFoe ? dist(nearestFoe.x, nearestFoe.y, mate.x, mate.y) : 200;
    const forward = (mate.x - carrier.x) * TEAMS[carrier.team].attackDir;
    const gkPenalty = mate.role === 'GK' ? 1.6 : 0;
    const score = align * 2 + openness * 0.012 + forward * 0.0012 - md * 0.0006 - gkPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  const flight = dist(carrier.x, carrier.y, best.x, best.y) / PASS_SPEED;
  const tx = best.x + best.vx * flight * 0.8;
  const ty = best.y + best.vy * flight * 0.8;
  launchBall(ball, tx - ball.x, ty - ball.y, PASS_SPEED, 55);
  ball.lastTouch = carrier.team;
  carrier.stealTimer = 0;
  return true;
}

/**
 * Shoot: drive the ball at a target point with power and loft, so it rises
 * off the pitch. The target is the mouse when it is fresh, else the goal.
 */
export function doShoot(game, targetX, targetY, rng) {
  const { ball } = game;
  const carrier = ball.owner;
  if (!carrier) return false;
  const d = dist(carrier.x, carrier.y, targetX, targetY);
  const power = 0.85 + Math.min(0.15, d / 4000);
  const wobble = (rng() - 0.5) * 46;
  const gx = targetX;
  const gy = targetY + wobble;
  launchBall(ball, gx - ball.x, gy - ball.y, SHOT_SPEED * power, SHOT_LOFT + rng() * 70);
  ball.lastTouch = carrier.team;
  carrier.stealTimer = 0;
  carrier.shootTimer = 0;
  return true;
}

/** AI pass: to the most open teammate up the pitch. */
function aiPass(game, carrier) {
  const dirX = TEAMS[carrier.team].attackDir;
  doPass(game, dirX, (game.rng() - 0.5) * 1.2);
}

/** AI shot: at a corner of the goal it attacks, with a miss built in. */
function aiShoot(game, carrier) {
  const attackGoalX = carrier.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const corner = game.rng() < 0.5 ? -1 : 1;
  const ty = PITCH_CY + corner * (GOAL_HALF - 14) + (game.rng() - 0.5) * 30;
  doShoot(game, attackGoalX, ty, game.rng);
}
