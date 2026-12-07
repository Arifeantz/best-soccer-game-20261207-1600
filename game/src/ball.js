// The ball: position, height above the grass (z), velocity, and the goal-line
// logic. A shot rises (z > 0) and falls back under gravity; its shadow stays
// on the grass so the eye can read how high it is.
import { BALL, GOAL, PITCH } from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH.y + PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    lastTouch: null, // team id that last touched it
    owner: null, // player currently dribbling it, or null when loose
    dead: false, // true while a goal celebration / kickoff reset holds play
    protectUntil: 0, // match time before which the carrier cannot be tackled
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Kick the ball in a direction. `lift` (0..1) turns some speed into height. */
export function kickBall(ball, angle, speed, lift, teamId) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift * 420;
  ball.spin = (Math.random() - 0.5) * 6;
  ball.lastTouch = teamId;
}

/**
 * Advance the ball one step. Returns 'goal-home' | 'goal-away' when it fully
 * crosses a goal line inside the mouth, 'post' on a woodwork bounce, or null.
 */
export function stepBall(ball, dt, onBounce) {
  if (ball.dead) return null;
  const prevX = ball.x;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= BALL.gravity * dt;
    ball.vx *= 1 - BALL.airDrag * dt;
    ball.vy *= 1 - BALL.airDrag * dt;
  } else {
    ball.z = 0;
    if (ball.vz < -120 && onBounce) onBounce();
    ball.vz = 0;
    const damp = Math.max(0, 1 - BALL.groundFriction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
  }
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;

  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const midY = PITCH.y + PITCH.height / 2;
  const halfMouth = GOAL.mouth / 2;

  // Goal mouths: the ball may cross the line only between the posts.
  const inMouth = Math.abs(ball.y - midY) < halfMouth - BALL.radius;
  if (ball.x - BALL.radius < left - GOAL.depth) {
    if (inMouth && ball.z < 46) return 'goal-away';
    ball.x = left - GOAL.depth + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x + BALL.radius > right + GOAL.depth) {
    if (inMouth && ball.z < 46) return 'goal-home';
    ball.x = right + GOAL.depth - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }

  // Posts: a small bounce off the uprights.
  for (const postY of [midY - halfMouth, midY + halfMouth]) {
    for (const postX of [left, right]) {
      const dx = ball.x - postX;
      const dy = ball.y - postY;
      const d = Math.hypot(dx, dy);
      if (d < BALL.radius + 5 && d > 0.01) {
        ball.x = postX + (dx / d) * (BALL.radius + 5);
        ball.y = postY + (dy / d) * (BALL.radius + 5);
        const dot = ball.vx * (dx / d) + ball.vy * (dy / d);
        if (dot < 0) {
          ball.vx -= 1.7 * dot * (dx / d);
          ball.vy -= 1.7 * dot * (dy / d);
        }
        return 'post';
      }
    }
  }

  // Touchlines and goal lines outside the mouth: the ball stays in play off
  // the boards of this street pitch (no throw-ins — the game never stalls).
  if (ball.y - BALL.radius < top) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.6;
  }
  if (ball.y + BALL.radius > bottom) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }
  if (ball.x - BALL.radius < left && !inMouth) {
    ball.x = left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.6;
  }
  if (ball.x + BALL.radius > right && !inMouth) {
    ball.x = right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.6;
  }
  // Inside the goal net, keep the ball from sliding through the back.
  if (prevX < left && ball.x < left) {
    // already handled by the depth clamp above
  }
  return null;
}
