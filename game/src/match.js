// Sunday Strikers — match: the clock, the score and the flow of play.
// One job: own the match state machine (title, play, goal, full time) and
// turn goals into celebrations, kick-offs and a result.

import {
  GOAL_CELEBRATION,
  MATCH_SECONDS,
  PITCH_CX,
  PITCH_CY,
} from './config.js';
import { createBall, stepBall } from './physics.js';
import { createPlayers, doPass, doShoot, placeKickoff } from './players.js';

/**
 * A fresh match. `rng` is the seeded generator the match draws from, so a
 * screenshot seed plays out the same way every time.
 */
export function createMatch(rng) {
  const match = {
    rng,
    players: createPlayers(),
    ball: createBall(),
    // 'title' shows the start screen; 'play' is live; 'goal' is the
    // celebration freeze; 'fulltime' is the result screen.
    phase: 'title',
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    controlled: null,
    // What the big centre banner says, and for how long it stays up.
    banner: '',
    bannerSub: '',
    bannerTimer: 0,
    goalTimer: 0,
    lastScorer: null,
    // 0 is a calm crowd, 1 is a roaring one. Goals spike it; it decays.
    crowd: 0.15,
    paused: false,
    // The team that kicks off after the next reset.
    nextKickoff: 'home',
    time: 0, // total seconds since the match object was created
  };
  placeKickoff(match.players, 'home', match.ball);
  match.controlled = match.players.find((p) => p.team === 'home' && p.role === 'FWD');
  showBanner(match, 'SUNDAY STRIKERS', 'Press SPACE or click to kick off', 999);
  return match;
}

/** Show a centre banner for `seconds` (999 means until replaced). */
export function showBanner(match, text, sub, seconds) {
  match.banner = text;
  match.bannerSub = sub || '';
  match.bannerTimer = seconds;
}

/** Start the match from the title screen. */
export function kickOff(match, audio) {
  match.phase = 'play';
  showBanner(match, 'KICK OFF', '', 1.4);
  if (audio) audio.whistle(1);
}

/** Reset the pitch for a kick-off after a goal or at the start. */
function resetKickoff(match, kickoffTeam) {
  placeKickoff(match.players, kickoffTeam, match.ball);
  // Control stays with the player's team: the home player nearest the ball
  // — the forward with the ball on our kick-off, the nearest man to press
  // with on theirs.
  match.controlled = match.players
    .filter((p) => p.team === 'home')
    .sort((a, b) => Math.hypot(a.x - match.ball.x, a.y - match.ball.y) - Math.hypot(b.x - match.ball.x, b.y - match.ball.y))[0];
  match.phase = 'play';
}

/**
 * Step the match one frame. The players module moves the players; this one
 * runs the clock, reads goal events off the ball and moves the phase along.
 */
export function stepMatch(match, input, audio, dt) {
  match.time += dt;
  if (match.bannerTimer > 0 && match.bannerTimer < 900) {
    match.bannerTimer -= dt;
    if (match.bannerTimer <= 0) {
      match.banner = '';
      match.bannerSub = '';
    }
  }
  // The crowd calms down on its own after a goal.
  match.crowd = Math.max(0.12, match.crowd - dt * 0.25);

  if (match.phase === 'title') {
    if (input.passPressed || input.shootPressed || input.restartPressed) {
      kickOff(match, audio);
    }
    return;
  }

  if (match.phase === 'fulltime') {
    if (input.restartPressed) restartMatch(match, audio);
    return;
  }

  if (match.phase === 'goal') {
    match.goalTimer -= dt;
    if (match.goalTimer <= 0) {
      match.banner = '';
      match.bannerSub = '';
      resetKickoff(match, match.nextKickoff);
      showBanner(match, 'KICK OFF', '', 1.2);
    }
    return;
  }

  // Phase 'play': the clock runs, and the ball may score.
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    fullTime(match, audio);
    return;
  }

  const event = stepBall(match.ball, dt);
  if (event === 'home' || event === 'away') {
    onGoal(match, event, audio);
  }
}

/** A goal: update the score, celebrate, and set up the next kick-off. */
function onGoal(match, teamKey, audio) {
  match.score[teamKey] += 1;
  match.lastScorer = teamKey;
  match.phase = 'goal';
  match.goalTimer = GOAL_CELEBRATION;
  // The team that conceded kicks off again.
  match.nextKickoff = teamKey === 'home' ? 'away' : 'home';
  match.crowd = 1;
  const name = teamKey === 'home' ? 'COMETS' : 'ANCHORS';
  showBanner(match, 'GOAL!', name + ' score — ' + match.score.home + ' : ' + match.score.away, GOAL_CELEBRATION);
  if (audio) {
    audio.cheer();
    audio.whistle(1);
  }
}

/** The clock hit zero: blow the whistle and show the result. */
function fullTime(match, audio) {
  match.phase = 'fulltime';
  match.ball.owner = null;
  const { home, away } = match.score;
  const result = home > away ? 'COMETS WIN!' : away > home ? 'ANCHORS WIN!' : 'IT’S A DRAW!';
  showBanner(match, 'FULL TIME', result + '  ' + home + ' : ' + away, 999);
  if (audio) audio.whistle(3);
}

/** Start a fresh match with the same teams. */
function restartMatch(match, audio) {
  match.score = { home: 0, away: 0 };
  match.clock = MATCH_SECONDS;
  match.crowd = 0.15;
  match.lastScorer = null;
  match.nextKickoff = 'home';
  resetKickoff(match, 'home');
  showBanner(match, 'KICK OFF', '', 1.4);
  if (audio) {
    audio.click();
    audio.whistle(1);
  }
}

/**
 * Handle the controlled player's actions for this frame: pass, shoot and
 * pause. Called from the main loop after the players have moved.
 */
export function handleActions(match, input, audio) {
  if (match.phase !== 'play' || match.paused) return;
  const carrier = match.ball.owner;
  const controlled = match.controlled;

  if (input.passPressed && carrier === controlled) {
    const dx = input.moveX;
    const dy = input.moveY;
    if (doPass(match, dx, dy) && audio) audio.kick(0.6);
  }
  if (input.shootPressed && carrier === controlled) {
    // Shoot toward the mouse when it has been used, else at the goal.
    let tx;
    let ty;
    if (input.mouseActive) {
      tx = input.mouseX;
      ty = input.mouseY;
    } else {
      tx = controlled.team === 'home' ? PITCH_CX + 540 : PITCH_CX - 540;
      ty = PITCH_CY + (match.rng() - 0.5) * 60;
    }
    if (doShoot(match, tx, ty, match.rng) && audio) audio.kick(1);
  }
  if (input.pausePressed) {
    match.paused = !match.paused;
    if (audio) audio.click();
  }
  if (input.mutePressed && audio) {
    const muted = audio.toggleMute();
    showBanner(match, muted ? 'SOUND OFF' : 'SOUND ON', '', 1);
  }
}
