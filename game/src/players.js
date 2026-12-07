// The ten players: their spots on the pitch, their stamina, and how they
// move. A player is a circle with a role, a home spot to drift back to, and a
// sprint meter that makes pace a resource instead of a free gift.
import { FORMATION, PITCH, PLAYER, PLAYER_NAMES, STAGE, TEAMS } from './config.js';

export function createPlayers(random) {
  const players = [];
  for (const team of [TEAMS.home, TEAMS.away]) {
    FORMATION.forEach((slot, i) => {
      const fx = team.attackDir === 1 ? slot.x : 1 - slot.x;
      players.push({
        id: `${team.id}-${i}`,
        team: team.id,
        name: PLAYER_NAMES[team.id][i],
        number: i + 1,
        role: slot.role,
        x: PITCH.x + PITCH.width * fx,
        y: PITCH.y + PITCH.height * slot.y,
        homeX: PITCH.x + PITCH.width * fx,
        homeY: PITCH.y + PITCH.height * slot.y,
        vx: 0,
        vy: 0,
        face: team.attackDir, // -1 facing left, 1 facing right
        stamina: PLAYER.staminaMax,
        tackleAt: -10,
        sprinting: false,
        speedBurst: 0, // goalkeeper dive burst, seconds left
        burstX: 0,
        burstY: 0,
        wobble: random.range(0, Math.PI * 2), // idle sway phase, so nobody stands frozen
      });
    });
  }
  return players;
}

/** Put everyone back on their kickoff spots (after a goal, or at full time). */
export function resetPositions(players, teamWithKickoff) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = PLAYER.staminaMax;
    p.speedBurst = 0;
  }
  // The kickoff taker stands over the ball at the centre spot.
  const taker = players.find((p) => p.team === teamWithKickoff && p.role === 'FW');
  if (taker) {
    taker.x = PITCH.x + PITCH.width / 2 - (TEAMS[teamWithKickoff].attackDir * 24);
    taker.y = PITCH.y + PITCH.height / 2;
  }
}

/**
 * Steer one player toward a target at up to `speed`. Sprinting costs stamina
 * and is slower once the tank is empty; standing still refills it.
 */
export function movePlayer(player, tx, ty, dt, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  let wantSprint = sprint && player.stamina > 1 && dist > 12;
  if (wantSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    if (player.stamina <= 0) wantSprint = false;
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }
  player.sprinting = wantSprint;
  const tired = player.stamina <= 0;
  const top = (wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (tired ? PLAYER.tiredSpeed : 1);
  if (dist > 2) {
    const ax = (dx / dist) * PLAYER.accel;
    const ay = (dy / dist) * PLAYER.accel;
    player.vx += ax * dt;
    player.vy += ay * dt;
  }
  // A goalkeeper mid-dive ignores steering and flies on the burst vector.
  if (player.speedBurst > 0) {
    player.speedBurst -= dt;
    player.vx = player.burstX;
    player.vy = player.burstY;
  } else {
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > top) {
      player.vx = (player.vx / speed) * top;
      player.vy = (player.vy / speed) * top;
    }
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  // Nobody leaves the pitch (goalkeepers may step a little into their box mouth).
  player.x = Math.max(PITCH.x - 8, Math.min(PITCH.x + PITCH.width + 8, player.x));
  player.y = Math.max(PITCH.y - 6, Math.min(PITCH.y + PITCH.height + 6, player.y));
  if (Math.abs(player.vx) > 12) player.face = player.vx > 0 ? 1 : -1;
  // Idle sway so a waiting player still breathes.
  player.wobble += dt * (player.sprinting ? 9 : 2.2);
}

/** Keep two players from standing inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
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
}

export function teamOf(players, teamId) {
  return players.filter((p) => p.team === teamId);
}

export function nearestTo(players, x, y, teamId) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (teamId && p.team !== teamId) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function stageSize() {
  return STAGE;
}
