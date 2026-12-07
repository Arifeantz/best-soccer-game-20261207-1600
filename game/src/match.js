// The match itself: the clock, the score, kickoffs, goals, and the human's
// passes and shots. It owns the ball, the players and the phases — title,
// playing, goal celebration, and full time — and the renderer only paints
// what it holds.
import { BALL, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { createBall, kickBall, stepBall } from './ball.js';
import { createPlayers, movePlayer, nearestTo, resetPositions, separatePlayers, teamOf } from './players.js';
import { stepAiPlayer, stepGoalkeeper, tryTackle } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export function createMatch(random, audio) {
  const match = {
    random,
    audio,
    players: createPlayers(random),
    ball: createBall(),
    phase: PHASE_TITLE,
    time: 0, // seconds of play elapsed
    score: { home: 0, away: 0 },
    controlled: null, // the human's player (home team)
    lastGoal: null, // { team, scorer } for the celebration banner
    goalTimer: 0,
    kickoffTeam: 'home',
    passTarget: null,
    events: [], // one-frame event flags for the renderer: 'goal', 'post', 'save'
    goalFlash: 0, // seconds of crowd excitement left
    shotCount: { home: 0, away: 0 },
    passCount: { home: 0, away: 0 },
    gkHold: 0, // seconds the goalkeeper has held the ball
    onKick(kind) {
      if (kind === 'shoot') match.shotCount[match.ball.lastTouch] += 1;
      if (kind === 'pass') match.passCount[match.ball.lastTouch] += 1;
    },
  };
  match.controlled = match.players.find((p) => p.team === 'home' && p.role === 'FW');
  return match;
}

/** Start a fresh match from the title screen. */
export function startMatch(match) {
  match.score = { home: 0, away: 0 };
  match.time = 0;
  match.kickoffTeam = 'home';
  match.lastGoal = null;
  match.goalFlash = 0;
  match.shotCount = { home: 0, away: 0 };
  match.passCount = { home: 0, away: 0 };
  resetPositions(match.players, 'home');
  placeBallAtCentre(match);
  match.controlled = match.players.find((p) => p.team === 'home' && p.role === 'FW');
  match.phase = PHASE_PLAY;
  match.audio.whistle([0.5]);
}

function placeBallAtCentre(match) {
  const ball = match.ball;
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = match.players.find((p) => p.team === match.kickoffTeam && p.role === 'FW') || null;
  ball.dead = false;
  ball.lastTouch = match.kickoffTeam;
  ball.protectUntil = match.time + 1.0; // the kickoff taker gets a clean first touch
}

function registerGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  const scorer = match.ball.lastTouch === scoringTeam
    ? nearestTo(match.players, match.ball.x, match.ball.y, scoringTeam)
    : null;
  match.lastGoal = { team: scoringTeam, scorer: scorer ? scorer.name : TEAMS[scoringTeam].name };
  match.phase = PHASE_GOAL;
  match.goalTimer = 2.2;
  match.goalFlash = 3.5;
  match.ball.dead = true;
  match.audio.cheer();
  match.events.push('goal');
  // The crowd's excitement peaks, then the match restarts from the centre.
  match.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
}

function endMatch(match) {
  match.phase = PHASE_FULLTIME;
  match.ball.dead = true;
  match.audio.whistle([0.5, 0.5, 1.1]);
}

/** The match clock as a football clock: 90 real seconds shown as 90 minutes. */
export function clockText(match) {
  const minutes = Math.min(90, Math.floor((match.time / MATCH_SECONDS) * 90));
  const seconds = Math.floor(((match.time / MATCH_SECONDS) * 90 * 60) % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function timeLeftText(match) {
  const left = Math.max(0, MATCH_SECONDS - match.time);
  return `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
}

// ---- the human's moves -------------------------------------------------

/** Pass to the best teammate in the direction the player is moving/facing. */
export function humanPass(match) {
  const ball = match.ball;
  const me = match.controlled;
  if (!me || ball.owner !== me) return false;
  const mates = teamOf(match.players, 'home').filter((m) => m !== me && m.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  const dirX = me.face;
  for (const mate of mates) {
    const dx = mate.x - me.x;
    const dy = mate.y - me.y;
    const dist = Math.hypot(dx, dy) || 1;
    const forward = (dx * dirX) / dist; // 1 = straight ahead
    const foe = nearestTo(match.players, mate.x, mate.y, 'away');
    const openness = foe ? Math.hypot(foe.x - mate.x, foe.y - mate.y) : 200;
    const score = forward * 2 + openness / 120 - dist / 500;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  // Lead the receiver so the ball meets their run.
  const lead = 0.25;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  const angle = Math.atan2(ty - ball.y, tx - ball.x);
  const dist = Math.hypot(tx - ball.x, ty - ball.y);
  kickBall(ball, angle, Math.min(PLAYER.passSpeed, 320 + dist * 0.9), 0.06, 'home');
  match.passTarget = best;
  match.controlled = best;
  match.onKick('pass');
  match.audio.pass();
  return true;
}

/** Pass straight to one named teammate (clicked on the pitch). */
export function humanPassTo(match, mate) {
  const ball = match.ball;
  const me = match.controlled;
  if (!me || ball.owner !== me || !mate || mate.team !== 'home') return false;
  const angle = Math.atan2(mate.y - ball.y, mate.x - ball.x);
  const dist = Math.hypot(mate.x - ball.x, mate.y - ball.y);
  kickBall(ball, angle, Math.min(PLAYER.passSpeed, 320 + dist * 0.9), 0.06, 'home');
  match.passTarget = mate;
  match.controlled = mate;
  match.onKick('pass');
  match.audio.pass();
  return true;
}

/** A ground pass to a spot on the grass (clicked empty pitch). */
export function humanPassToSpot(match, x, y) {
  const ball = match.ball;
  const me = match.controlled;
  if (!me || ball.owner !== me) return false;
  const angle = Math.atan2(y - ball.y, x - ball.x);
  const dist = Math.hypot(x - ball.x, y - ball.y);
  kickBall(ball, angle, Math.min(PLAYER.passSpeed, 300 + dist * 0.85), 0.05, 'home');
  match.passTarget = null;
  match.onKick('pass');
  match.audio.pass();
  return true;
}

/** Shoot at the goal, or at a clicked point. `charge` 0..1 scales the power. */
export function humanShoot(match, charge, target) {
  const ball = match.ball;
  const me = match.controlled;
  if (!me || ball.owner !== me) return false;
  const goal = target || {
    x: PITCH.x + PITCH.width,
    y: PITCH.y + PITCH.height / 2 + (match.random.next() - 0.5) * GOAL.mouth * 0.6,
  };
  const angle = Math.atan2(goal.y - ball.y, goal.x - ball.x);
  const power = 0.55 + 0.45 * Math.min(1, charge / PLAYER.maxCharge);
  kickBall(ball, angle, PLAYER.shootSpeed * power, 0.28 + 0.3 * power, 'home');
  match.onKick('shoot');
  match.audio.kick(power);
  return true;
}

/** Hand control to the home outfielder nearest the ball. */
export function switchPlayer(match) {
  const ball = match.ball;
  const candidates = teamOf(match.players, 'home').filter((p) => p.role !== 'GK');
  const best = nearestTo(candidates, ball.x, ball.y, null);
  if (best && best !== match.controlled) {
    match.controlled = best;
    match.audio.ui();
  }
}

// ---- the step ----------------------------------------------------------

/**
 * Advance the match one fixed step. `human` carries the frame's input:
 * { move: {x,y}, sprint, actions, clicks, charge }.
 */
export function stepMatch(match, human, dt) {
  match.events.length = 0;
  if (match.phase === PHASE_GOAL) {
    match.goalTimer -= dt;
    match.goalFlash = Math.max(0, match.goalFlash - dt);
    // Players drift back toward shape while the crowd celebrates.
    for (const p of match.players) movePlayer(p, p.homeX, p.homeY, dt, false);
    if (match.goalTimer <= 0) {
      resetPositions(match.players, match.kickoffTeam);
      placeBallAtCentre(match);
      match.phase = PHASE_PLAY;
      match.controlled = match.players.find((p) => p.team === 'home' && p.role === 'FW');
      match.audio.whistle([0.35]);
    }
    return;
  }
  if (match.phase !== PHASE_PLAY) return;

  match.time += dt;
  const ball = match.ball;

  // --- the human's player ---
  const me = match.controlled;
  if (me) {
    const speed = human.move.x !== 0 || human.move.y !== 0 ? 1 : 0;
    const tx = me.x + human.move.x * 120;
    const ty = me.y + human.move.y * 120;
    movePlayer(me, tx, ty, dt, human.sprint && speed > 0);
    if (human.actions) {
      if (human.actions.pass) humanPass(match);
      if (human.actions.shoot) humanShoot(match, human.charge ?? 0.6, human.shootTarget);
      if (human.actions.switch) switchPlayer(match);
    }
    for (const click of human.clicks) {
      handleClick(match, click);
    }
  }

  // --- everyone else ---
  for (const p of match.players) {
    if (p === me) continue;
    if (p.role === 'GK') stepGoalkeeper(p, ball, dt);
    else stepAiPlayer(p, match, dt);
  }

  // --- tackles: anyone close to the carrier can win it ---
  const now = match.time;
  for (const p of match.players) {
    if (p === me) continue;
    if (tryTackle(p, ball, now, match.random)) {
      if (p.team === 'home') match.controlled = p;
      match.audio.kick(0.3);
    }
  }
  // The human's own tackles happen by running into the carrier.
  if (me && ball.owner && ball.owner.team !== 'home') {
    if (tryTackle(me, ball, now, match.random)) match.audio.kick(0.3);
  }

  // --- the ball: dribbling, trapping, rolling ---
  if (ball.owner) {
    const owner = ball.owner;
    const dirX = Math.abs(owner.vx) > 12 ? owner.vx / Math.hypot(owner.vx, owner.vy) : owner.face;
    const dirY = Math.abs(owner.vx) > 12 || Math.abs(owner.vy) > 12 ? owner.vy / Math.hypot(owner.vx, owner.vy) : 0;
    ball.x = owner.x + dirX * BALL.dribbleGap;
    ball.y = owner.y + dirY * BALL.dribbleGap;
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.lastTouch = owner.team;
  } else {
    const result = stepBall(ball, dt, () => match.audio.bounce());
    if (result === 'goal-home') registerGoal(match, 'home');
    else if (result === 'goal-away') registerGoal(match, 'away');
    else if (result === 'post') match.events.push('post');
    // A slow loose ball near a player is trapped — and control follows it.
    // The pass's intended receiver takes a driven ball cleanly at speed;
    // anyone else must wait until it has slowed right down.
    const trapSpeed = match.passTarget ? 640 : 300;
    if (!ball.dead && ball.z < 14 && Math.hypot(ball.vx, ball.vy) < trapSpeed) {
      const near = nearestTo(match.players, ball.x, ball.y, null);
      if (near && Math.hypot(near.x - ball.x, near.y - ball.y) < BALL.trapRadius
        && (near === match.passTarget || Math.hypot(ball.vx, ball.vy) < 300)) {
        ball.owner = near;
        ball.vx = 0;
        ball.vy = 0;
        if (near.team === 'home') match.controlled = near;
        // A pass that arrives switches control to its receiver.
        match.passTarget = null;
      }
    }
    // A pass that has died out no longer belongs to anyone.
    if (match.passTarget && Math.hypot(ball.vx, ball.vy) < 120) match.passTarget = null;
  }

  // A goalkeeper smothering a loose ball in the box claims it — but only a
  // catchable one: a driven pass flying past at speed is not smothered, or
  // A goalkeeper meeting the ball in the box: a slow ball is smothered and
  // held; a driven shot is parried back out into play, killed of pace.
  // This is what makes a dive matter — the keeper has to get a glove to it.
  if (!ball.owner && !ball.dead && ball.z < 55) {
    for (const p of match.players) {
      if (p.role !== 'GK') continue;
      if (Math.hypot(p.x - ball.x, p.y - ball.y) < 34) {
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed < 380) {
          ball.owner = p;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          match.events.push('save');
        } else {
          const team = TEAMS[p.team];
          const outX = team.attackDir; // back up the pitch, away from this goal
          ball.vx = outX * (220 + match.random.next() * 160) + (match.random.next() - 0.5) * 120;
          ball.vy = (match.random.next() - 0.5) * 420;
          ball.vz = 180 + match.random.next() * 120;
          ball.lastTouch = p.team;
          match.events.push('save');
          match.audio.kick(0.5);
        }
        break;
      }
    }
  }

  // A goalkeeper who smothers the ball holds it a beat, then plays it out.
  if (ball.owner && ball.owner.role === 'GK') {
    match.gkHold += dt;
    if (match.gkHold > 0.9) {
      match.gkHold = 0;
      const keeper = ball.owner;
      const team = TEAMS[keeper.team];
      const mates = teamOf(match.players, keeper.team).filter((m) => m.role !== 'GK');
      const target = mates[Math.floor(match.random.next() * mates.length)];
      const angle = Math.atan2(target.y - ball.y, target.x - ball.x);
      kickBall(ball, angle, PLAYER.passSpeed * 0.9, 0.3, keeper.team);
      match.passTarget = target;
      match.onKick('pass');
    }
  } else {
    match.gkHold = 0;
  }

  separatePlayers(match.players);

  if (match.time >= MATCH_SECONDS) endMatch(match);
}

/** A mouse click while playing: teammate = pass, goal = shoot, grass = pass there. */
function handleClick(match, click) {
  const ball = match.ball;
  const me = match.controlled;
  if (!me || ball.owner !== me) return;
  if (click.held >= 0.18) {
    // A held click is a charged shot at the cursor.
    humanShoot(match, Math.min(1, click.held), { x: click.x, y: click.y });
    return;
  }
  // A teammate under the cursor gets the pass.
  const mate = teamOf(match.players, 'home').find(
    (p) => p !== me && Math.hypot(p.x - click.x, p.y - click.y) < 34,
  );
  if (mate) {
    humanPassTo(match, mate);
    return;
  }
  // A click inside the far goal mouth is a shot at that spot.
  const goalX = PITCH.x + PITCH.width;
  const midY = PITCH.y + PITCH.height / 2;
  if (click.x > goalX - 60 && Math.abs(click.y - midY) < GOAL.mouth / 2 + 30) {
    humanShoot(match, 0.6, { x: click.x, y: click.y });
    return;
  }
  // Otherwise it is a ground pass to that patch of grass.
  humanPassToSpot(match, click.x, click.y);
}

export { STEP };
