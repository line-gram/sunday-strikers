// Sunday Strikers — render: everything the player sees.
// One job: draw the stands, the pitch, the players, the ball, the crowd
// reaction and the scoreboard, from the match state, onto the canvas.

import {
  BALL_R,
  GOAL_DEPTH,
  GOAL_HALF,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  STAMINA_MAX,
  TEAMS,
  VIEW_H,
  VIEW_W,
  clamp,
  clockText,
  mulberry32,
} from './config.js';

// The crowd is a fixed set of dots with a seat, a colour and a phase, so
// it looks the same every frame except for the excitement jump.
const CROWD = buildCrowd();

function buildCrowd() {
  const rng = mulberry32(20261207);
  const dots = [];
  const palette = ['#f2ede4', '#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ff9f1c', '#c77dff'];
  // Two rings of seats around the pitch: one tight, one further out.
  const rings = [
    { x0: PITCH.x - 64, x1: PITCH.x + PITCH.w + 64, y0: PITCH.y - 56, y1: PITCH.y + PITCH.h + 56, step: 26 },
    { x0: PITCH.x - 84, x1: PITCH.x + PITCH.w + 84, y0: PITCH.y - 78, y1: PITCH.y + PITCH.h + 78, step: 34 },
  ];
  for (const ring of rings) {
    for (let x = ring.x0; x <= ring.x1; x += ring.step) {
      for (const y of [ring.y0, ring.y1]) {
        dots.push({ x: x + rng() * 8, y: y + rng() * 6, r: 3.5 + rng() * 2.5, c: palette[Math.floor(rng() * palette.length)], ph: rng() * Math.PI * 2 });
      }
    }
    for (let y = ring.y0; y <= ring.y1; y += ring.step) {
      for (const x of [ring.x0, ring.x1]) {
        dots.push({ x: x + rng() * 6, y: y + rng() * 8, r: 3.5 + rng() * 2.5, c: palette[Math.floor(rng() * palette.length)], ph: rng() * Math.PI * 2 });
      }
    }
  }
  return dots;
}

/** Draw the whole scene for this frame. `time` drives the crowd wave. */
export function render(ctx, match, time) {
  drawStands(ctx, match, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawBall(ctx, match.ball);
  drawPlayers(ctx, match);
  drawScoreboard(ctx, match);
  drawBanner(ctx, match);
  drawHints(ctx, match);
}

/** The dark surround and the crowd dots that jump when the crowd roars. */
function drawStands(ctx, match, time) {
  ctx.fillStyle = '#101c14';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Floodlight glow at the corners.
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 420);
  glow.addColorStop(0, 'rgba(255,244,200,0.10)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 560, 320);
  const glow2 = ctx.createRadialGradient(VIEW_W, VIEW_H, 0, VIEW_W, VIEW_H, 420);
  glow2.addColorStop(0, 'rgba(255,244,200,0.10)');
  glow2.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(VIEW_W - 560, VIEW_H - 320, 560, 320);

  const excitement = match.crowd;
  for (const d of CROWD) {
    const jump = excitement * Math.max(0, Math.sin(time * 9 + d.ph)) * 7;
    const wave = Math.sin(time * 1.6 + d.x * 0.012) * 1.5;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump + wave, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The striped pitch and its white markings. */
function drawPitch(ctx) {
  // Mowing stripes: alternating light and dark green bands.
  const stripes = 12;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH_CY - 130, 150, 260);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH_CY - 76, 62, 152);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs: a quarter circle inside the pitch at each corner.
  const corners = [
    { x: PITCH.x, y: PITCH.y, a0: 0, a1: Math.PI / 2 },
    { x: PITCH.x + PITCH.w, y: PITCH.y, a0: Math.PI / 2, a1: Math.PI },
    { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h, a0: Math.PI, a1: Math.PI * 1.5 },
    { x: PITCH.x, y: PITCH.y + PITCH.h, a0: Math.PI * 1.5, a1: Math.PI * 2 },
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 14, c.a0, c.a1);
    ctx.stroke();
  }
}

/** Goals: white posts and a net drawn past each goal line. */
function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const netX0 = lineX;
    const netX1 = lineX + dir * GOAL_DEPTH;
    // Net: faint grid.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(netX0, netX1), PITCH_CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= GOAL_DEPTH; gx += 7) {
      ctx.beginPath();
      ctx.moveTo(lineX + dir * gx, PITCH_CY - GOAL_HALF);
      ctx.lineTo(lineX + dir * gx, PITCH_CY + GOAL_HALF);
      ctx.stroke();
    }
    for (let gy = -GOAL_HALF; gy <= GOAL_HALF; gy += 9) {
      ctx.beginPath();
      ctx.moveTo(netX0, PITCH_CY + gy);
      ctx.lineTo(netX1, PITCH_CY + gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(lineX, PITCH_CY - GOAL_HALF);
    ctx.lineTo(netX1, PITCH_CY - GOAL_HALF);
    ctx.lineTo(netX1, PITCH_CY + GOAL_HALF);
    ctx.lineTo(lineX, PITCH_CY + GOAL_HALF);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, PITCH_CY - GOAL_HALF, 5, 0, Math.PI * 2);
    ctx.arc(lineX, PITCH_CY + GOAL_HALF, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The ball: a shadow that shrinks as it rises, a motion trail, a checker. */
function drawBall(ctx, ball) {
  // Trail first, so the ball draws over it.
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    const a = (i / ball.trail.length) * 0.35;
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(t.x, t.y - t.z, BALL_R * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow: smaller and fainter the higher the ball.
  const shrink = clamp(1 - ball.z / 260, 0.35, 1);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.35 * shrink).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_R * shrink, BALL_R * 0.45 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted by its height.
  const bx = ball.x;
  const by = ball.y - ball.z;
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#212529';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagon spots, so it reads as a football even at speed.
  ctx.fillStyle = '#212529';
  ctx.beginPath();
  ctx.arc(bx, by, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - 5.5, by - 3.5, 2, 0, Math.PI * 2);
  ctx.arc(bx + 5.5, by - 3.5, 2, 0, Math.PI * 2);
  ctx.arc(bx, by + 6, 2, 0, Math.PI * 2);
  ctx.fill();
}

/** Players: a shirt-coloured disc, number, facing tick, control ring. */
function drawPlayers(ctx, match) {
  for (const p of match.players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER_R * 0.8, PLAYER_R * 0.9, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring for the player you drive, with a stamina bar under it.
    if (p === match.controlled && match.phase === 'play') {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 6, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar.
      const w = 40;
      const frac = p.stamina / STAMINA_MAX;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, w, 5);
      ctx.fillStyle = frac > 0.3 ? '#69db7c' : '#ffa94d';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, w * frac, 5);
    }
    // Body.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick: the direction the player is running.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.moveX * (PLAYER_R + 5), p.y + p.moveY * (PLAYER_R + 5));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Ball carrier marker.
    if (match.ball.owner === p) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 10, 0, Math.PI * 2);
      ctx.setLineDash([4, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

/** The scoreboard: teams, score and the clock, top centre. */
function drawScoreboard(ctx, match) {
  const w = 430;
  const h = 52;
  const x = (VIEW_W - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(10,16,12,0.82)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Home side.
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillRect(x + 10, y + 10, 16, 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('COMETS', x + 34, y + h / 2 + 1);
  // Score.
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(match.score.home + '  :  ' + match.score.away, VIEW_W / 2, y + h / 2 + 1);
  // Away side.
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillRect(x + w - 26, y + 10, 16, 32);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText('ANCHORS', x + w - 34, y + h / 2 + 1);
  // Clock, under the score.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd43b';
  ctx.textAlign = 'center';
  ctx.fillText(clockText(match.clock), VIEW_W / 2, y + h + 16);
}

/** The big centre banner: kick-off, goal, full time, mute notes. */
function drawBanner(ctx, match) {
  if (!match.banner) return;
  const isGoal = match.banner === 'GOAL!';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Scrim so the words read over the pitch.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, VIEW_H / 2 - 118, VIEW_W, 150);
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillStyle = isGoal ? '#ffd43b' : '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillText(match.banner, VIEW_W / 2, VIEW_H / 2 - 42);
  ctx.shadowBlur = 0;
  if (match.bannerSub) {
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(match.bannerSub, VIEW_W / 2, VIEW_H / 2 + 26);
  }
  if (match.phase === 'title') {
    ctx.font = '500 19px system-ui, sans-serif';
    ctx.fillStyle = '#e9ecef';
    ctx.fillText('WASD / arrows to run  ·  SHIFT to sprint  ·  SPACE to pass  ·  CLICK or K to shoot', VIEW_W / 2, VIEW_H / 2 + 66);
  }
  if (match.phase === 'fulltime') {
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillStyle = '#e9ecef';
    ctx.fillText('Press R to play again', VIEW_W / 2, VIEW_H / 2 + 66);
  }
}

/** The control hints along the bottom, and the pause note. */
function drawHints(ctx, match) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('WASD move · SHIFT sprint · SPACE pass / tackle · CLICK shoot · P pause · M sound', VIEW_W / 2, VIEW_H - 14);
  if (match.paused) {
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED — press P to resume', VIEW_W / 2, VIEW_H / 2 + 96);
  }
}

/** A filled rounded rectangle path, for the scoreboard panel. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
