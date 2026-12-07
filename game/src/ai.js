// The brains: how the Teal Docks play without a human, and how the Coral
// teammates support the player. Three jobs — press the ball, hold a shape,
// and, with the ball, carry it toward goal and shoot when it is on.
import { BALL, GOAL, PITCH, PLAYER, TEAMS } from './config.js';
import { movePlayer, nearestTo, teamOf } from './players.js';
import { ballSpeed, kickBall } from './ball.js';

function goalCentre(team) {
  const x = team.attackDir === 1 ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

function ownGoalCentre(team) {
  const x = team.attackDir === 1 ? PITCH.x : PITCH.x + PITCH.width;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

/** Where a player should stand when their team does not have the ball. */
function defensiveSpot(player, ball) {
  const team = TEAMS[player.team];
  const own = ownGoalCentre(team);
  // Between their home spot and the ball, biased toward their own goal.
  const t = 0.45;
  return {
    x: player.homeX + (ball.x - player.homeX) * t * 0.55 + (own.x - player.homeX) * 0.12,
    y: player.homeY + (ball.y - player.homeY) * t * 0.55 + (own.y - player.homeY) * 0.12,
  };
}

/** Where a player should stand when their team has the ball. */
function attackingSpot(player, ball, owner) {
  const team = TEAMS[player.team];
  const dir = team.attackDir;
  // Push up the pitch, spread wide, and stay ahead of the ball carrier.
  const ahead = ball.x + dir * 130;
  return {
    x: Math.max(PITCH.x + 40, Math.min(PITCH.x + PITCH.width - 40, player.homeX * 0.45 + ahead * 0.55)),
    y: player.homeY + (ball.y - player.homeY) * 0.3,
  };
}

/**
 * Goalkeeper brain: shuffle along the line between the ball and the centre of
 * the goal, and dive — a short burst of speed — at a fast ball heading for
 * the net. Returns true when the keeper dove this step.
 */
export function stepGoalkeeper(keeper, ball, dt) {
  const team = TEAMS[keeper.team];
  const goal = ownGoalCentre(team);
  const lineX = goal.x + team.attackDir * -18; // just off the line, inside the pitch
  // Stay on the ball-to-goal line, clamped to the mouth.
  const t = 0.22;
  const wantX = lineX;
  const wantY = goal.y + (ball.y - goal.y) * t;
  const clampedY = Math.max(goal.y - GOAL.mouth / 2 + 10, Math.min(goal.y + GOAL.mouth / 2 - 10, wantY));
  movePlayer(keeper, wantX, clampedY, dt, false);

  const incoming = ballSpeed(ball) > 420 && ball.z < 60;
  const distToGoal = Math.hypot(ball.x - goal.x, ball.y - goal.y);
  const headingHere = team.attackDir === 1 ? ball.vx < -60 : ball.vx > 60;
  if (incoming && headingHere && distToGoal < 340 && keeper.speedBurst <= 0) {
    // Dive at where the ball will be, not where it is.
    const travel = Math.max(0.05, distToGoal / Math.max(1, ballSpeed(ball)));
    const px = ball.x + ball.vx * travel;
    const py = ball.y + ball.vy * travel;
    const dx = px - keeper.x;
    const dy = py - keeper.y;
    const d = Math.hypot(dx, dy) || 1;
    keeper.burstX = (dx / d) * 520;
    keeper.burstY = (dy / d) * 520;
    keeper.speedBurst = 0.38;
    return true;
  }
  return false;
}

/**
 * One AI-controlled outfield player for a step. `owner` is the ball's owner
 * (or null). `controlled` is the human's player, who never gets AI orders.
 */
export function stepAiPlayer(player, match, dt) {
  const { ball, players } = match;
  const team = TEAMS[player.team];
  const hasBall = ball.owner === player;
  const teamHasBall = ball.owner && ball.owner.team === player.team;
  const foeHasBall = ball.owner && ball.owner.team !== player.team;

  if (hasBall) {
    // Carry it upfield, veer away from the nearest presser, shoot in range.
    const goal = goalCentre(team);
    const distGoal = Math.hypot(goal.x - player.x, goal.y - player.y);
    const presser = nearestTo(players, player.x, player.y, player.team === 'home' ? 'away' : 'home');
    let tx = goal.x;
    let ty = goal.y + Math.sin(match.time * 1.7 + player.wobble) * 60;
    if (presser && Math.hypot(presser.x - player.x, presser.y - player.y) < 70) {
      // Sidestep the presser: run past their shoulder.
      const away = Math.atan2(player.y - presser.y, player.x - presser.x);
      tx = player.x + Math.cos(away) * 120 + team.attackDir * 90;
      ty = player.y + Math.sin(away) * 120;
    }
    movePlayer(player, tx, ty, dt, distGoal > 320);
    if (distGoal < 300 && match.random.next() < dt * 1.4) {
      const aim = goal.y + (match.random.next() - 0.5) * GOAL.mouth * 0.7;
      const angle = Math.atan2(aim - ball.y, goal.x - ball.x);
      kickBall(ball, angle, PLAYER.shootSpeed * (0.75 + match.random.next() * 0.25), 0.35, player.team);
      match.onKick('shoot');
    } else if (presser && Math.hypot(presser.x - player.x, presser.y - player.y) < 46 && match.random.next() < dt * 2.2) {
      // Pressured: slip a pass to the most open outfield teammate — never
      // back to the goalkeeper, whose box is where own goals are born.
      const mates = teamOf(players, player.team).filter((m) => m !== player && m.role !== 'GK');
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of mates) {
        const foeNear = nearestTo(players, mate.x, mate.y, player.team === 'home' ? 'away' : 'home');
        const openness = foeNear ? Math.hypot(foeNear.x - mate.x, foeNear.y - mate.y) : 999;
        const forward = (mate.x - player.x) * team.attackDir;
        const score = openness + forward * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate) {
        const angle = Math.atan2(bestMate.y - ball.y, bestMate.x - ball.x);
        kickBall(ball, angle, PLAYER.passSpeed, 0.08, player.team);
        match.onKick('pass');
        match.passTarget = bestMate;
      }
    }
    return;
  }

  if (foeHasBall) {
    // The two closest outfielders press; everyone else falls back to shape.
    const carrier = ball.owner;
    const mates = teamOf(players, player.team).filter((m) => m.role !== 'GK');
    const sorted = [...mates].sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y));
    const pressers = sorted.slice(0, 2);
    if (pressers.includes(player)) {
      // Chase the carrier, aiming a step ahead of them.
      const lead = 0.18;
      movePlayer(player, carrier.x + carrier.vx * lead, carrier.y + carrier.vy * lead, dt, true);
    } else {
      const spot = defensiveSpot(player, ball);
      movePlayer(player, spot.x, spot.y, dt, false);
    }
    return;
  }

  if (teamHasBall) {
    // Make a run: spread out and offer a lane.
    const spot = attackingSpot(player, ball, ball.owner);
    movePlayer(player, spot.x, spot.y, dt, false);
    return;
  }

  // Loose ball: the nearest two chase it, the rest hold shape.
  const mates = teamOf(players, player.team).filter((m) => m.role !== 'GK');
  const sorted = [...mates].sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  if (sorted.slice(0, 2).includes(player)) {
    const lead = 0.12;
    movePlayer(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, true);
  } else {
    const spot = defensiveSpot(player, ball);
    movePlayer(player, spot.x, spot.y, dt, false);
  }
}

/** A defender's tackle: close to the carrier, with a cooldown, win the ball. */
export function tryTackle(player, ball, now, random) {
  if (!ball.owner || ball.owner.team === player.team) return false;
  if (now < ball.protectUntil) return false; // the carrier just won it: give them a beat
  if (now - player.tackleAt < PLAYER.tackleCooldown) return false;
  const carrier = ball.owner;
  const d = Math.hypot(player.x - carrier.x, player.y - carrier.y);
  if (d > PLAYER.tackleRange + 8) return false;
  player.tackleAt = now;
  // A tackle from the front or side usually wins it; from behind, usually not.
  const carrierDir = Math.atan2(carrier.vy, carrier.vx);
  const tackleDir = Math.atan2(player.y - carrier.y, player.x - carrier.x);
  let diff = Math.abs(carrierDir - tackleDir);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  const winChance = diff > Math.PI * 0.6 ? 0.72 : 0.3;
  if (random.next() > winChance) return false;
  ball.owner = player;
  ball.lastTouch = player.team;
  ball.protectUntil = now + 0.7; // a won ball cannot be won straight back
  ball.vx = player.vx * 0.4;
  ball.vy = player.vy * 0.4;
  ball.vz = 0;
  return true;
}
