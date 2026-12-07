// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real match forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (the nearest home player chases the ball, passes
// when crowded, shoots in range), so every frame is what a real game looks
// like — and the same seed always gives the same frame.
import { STEP } from './config.js';
import { startMatch, stepMatch, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, PHASE_TITLE } from './match.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The autopilot's orders for the human's side, one step at a time. */
function autopilot(match) {
  const me = match.controlled;
  const ball = match.ball;
  if (!me) return { move: { x: 0, y: 0 }, sprint: false, actions: {}, clicks: [], charge: 0 };
  const actions = {};
  let tx = ball.x;
  let ty = ball.y;
  let sprint = false;
  if (ball.owner === me) {
    // With the ball: run at the far goal, shoot when close, pass when crowded.
    const goalX = 1184;
    const goalY = 360;
    const distGoal = Math.hypot(goalX - me.x, goalY - me.y);
    tx = goalX;
    ty = goalY + Math.sin(match.time * 2) * 40;
    sprint = distGoal > 200;
    const presser = match.players.find((p) => p.team === 'away' && p.role !== 'GK' && Math.hypot(p.x - me.x, p.y - me.y) < 48);
    if (distGoal < 260) actions.shoot = true;
    else if (presser) actions.pass = true;
  } else if (ball.owner && ball.owner.team === 'home') {
    // A teammate has it: offer a run ahead of the ball.
    tx = ball.x + 150;
    ty = me.homeY;
  } else {
    // Chase the ball.
    tx = ball.x + ball.vx * 0.15;
    ty = ball.y + ball.vy * 0.15;
    sprint = Math.hypot(ball.x - me.x, ball.y - me.y) > 160;
  }
  // One-shot actions, throttled like a human pressing keys: at most one
  // pass or shot every second, or the pass count explodes.
  if ((actions.shoot || actions.pass) && match.time - (match._pilotLastAction || 0) < 1.0) {
    delete actions.shoot;
    delete actions.pass;
  } else if (actions.shoot || actions.pass) {
    match._pilotLastAction = match.time;
  }
  const dx = tx - me.x;
  const dy = ty - me.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    move: len > 6 ? { x: dx / len, y: dy / len } : { x: 0, y: 0 },
    sprint,
    actions,
    clicks: [],
    charge: 0.6,
  };
}

function runSteps(match, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (match.phase === PHASE_FULLTIME) break;
    stepMatch(match, pilot ? autopilot(match) : { move: { x: 0, y: 0 }, sprint: false, actions: {}, clicks: [], charge: 0 }, STEP);
  }
}

/**
 * Set `match` to the named scene and return the screen to draw over it.
 * start: the title screen over a posed kickoff. play: mid-match, the
 * autopilot driving both sides. goal: a goal just scored, crowd mid-roar.
 * end: the full-time screen after a played-out match.
 */
export function stageShot(name, match) {
  if (name === 'start') {
    match.phase = PHASE_TITLE;
    return { screen: SCREEN_TITLE };
  }
  startMatch(match);
  if (name === 'end') {
    // Play it out to the whistle with the autopilot on both sides. Goal
    // celebrations pause the clock, so run longer than the match itself.
    runSteps(match, 120, true);
    return { screen: match.phase === PHASE_FULLTIME ? SCREEN_FULLTIME : SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Drive the ball toward the far goal until one goes in, then freeze the
    // celebration at its loudest.
    runSteps(match, 60, true);
    if (match.phase !== PHASE_GOAL) {
      // The autopilot did not score in a minute: put a shot already inside
      // the net and let the real goal-line check register it, so the scene
      // still shows a genuine goal and celebration.
      const ball = match.ball;
      ball.owner = null;
      ball.x = 1206;
      ball.y = 352;
      ball.z = 0;
      ball.vx = 320;
      ball.vy = 10;
      ball.vz = 0;
      ball.lastTouch = 'home';
      runSteps(match, 0.2, false);
    }
    return { screen: match.phase === PHASE_GOAL ? SCREEN_GOAL : SCREEN_PLAY };
  }
  // play: twenty seconds of open play.
  runSteps(match, 20, true);
  return { screen: SCREEN_PLAY };
}
