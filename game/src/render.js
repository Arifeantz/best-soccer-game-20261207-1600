// Everything the eye sees: the harbour stands and their crowd, the marked
// pitch, the goals, the players in readable kits, the ball with its shadow,
// and the scoreboard, clock and banners. Nothing here changes the match;
// it only paints what match.js holds.
import { CROWD_COLOURS, GOAL, PITCH, STAGE, TEAMS } from './config.js';
import { clockText, timeLeftText, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, PHASE_TITLE } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

// The crowd is one fixed scatter of dots per stand, so it never flickers.
function buildCrowd(random) {
  const dots = [];
  const stands = [
    { x: 8, y: 8, w: STAGE.width - 16, h: 84 }, // top stand
    { x: 8, y: STAGE.height - 92, w: STAGE.width - 16, h: 84 }, // bottom stand
    { x: 8, y: 100, w: 70, h: STAGE.height - 200 }, // left stand
    { x: STAGE.width - 78, y: 100, w: 70, h: STAGE.height - 200 }, // right stand
  ];
  for (const s of stands) {
    const count = Math.floor((s.w * s.h) / 260);
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: s.x + random.next() * s.w,
        y: s.y + random.next() * s.h,
        colour: random.pick(CROWD_COLOURS),
        r: 2.2 + random.next() * 2.2,
        phase: random.next() * Math.PI * 2,
      });
    }
  }
  return dots;
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd(random);
  const confetti = [];
  let lastGoalSeen = null;

  function drawPitch() {
    // The grass: mown stripes, light and dark green.
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#3d9e4d' : '#379146';
      const w = PITCH.width / stripes;
      ctx.fillRect(PITCH.x + i * w, PITCH.y, w + 1, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const dir of [1, -1]) {
      const edgeX = dir === 1 ? PITCH.x : PITCH.x + PITCH.width;
      const boxW = 150;
      const boxH = 300;
      const sixW = 62;
      const sixH = 170;
      const bx = dir === 1 ? edgeX : edgeX - boxW;
      ctx.strokeRect(bx, PITCH.y + (PITCH.height - boxH) / 2, boxW, boxH);
      const sx = dir === 1 ? edgeX : edgeX - sixW;
      ctx.strokeRect(sx, PITCH.y + (PITCH.height - sixH) / 2, sixW, sixH);
      // Penalty spot and arc.
      const spotX = edgeX + dir * 104;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(spotX, PITCH.y + PITCH.height / 2, 58, dir === 1 ? -Math.PI / 3 : Math.PI * 2 / 3, dir === 1 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(edgeX, cy, 16, dir === 1 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), dir === 1 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 3 / 2));
        ctx.stroke();
      }
    }
  }

  function drawGoal(x, isLeft) {
    const midY = PITCH.y + PITCH.height / 2;
    const top = midY - GOAL.mouth / 2;
    // Net box behind the line.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    const nx = isLeft ? x - GOAL.depth : x;
    ctx.fillRect(nx, top, GOAL.depth, GOAL.mouth);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(nx + (GOAL.depth / 5) * i, top);
      ctx.lineTo(nx + (GOAL.depth / 5) * i, top + GOAL.mouth);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(nx, top + (GOAL.mouth / 6) * i);
      ctx.lineTo(nx + GOAL.depth, top + (GOAL.mouth / 6) * i);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + GOAL.mouth);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, top, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, top + GOAL.mouth, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(player, isControlled, time) {
    const team = TEAMS[player.team];
    const bob = Math.sin(player.wobble) * (player.sprinting ? 2.2 : 0.9);
    const x = player.x;
    const y = player.y + bob * 0.3;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, player.y + 15, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring under the human's player.
    if (isControlled) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, player.y + 15, 20, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      // A small arrow above, so the eye finds its player at once.
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x - 7, y - 44);
      ctx.lineTo(x + 7, y - 44);
      ctx.closePath();
      ctx.fill();
    }
    // Legs: two little boots that alternate as the player runs.
    const runPhase = player.wobble * (player.sprinting ? 2 : 1);
    const legSwing = Math.abs(player.vx) + Math.abs(player.vy) > 30 ? Math.sin(runPhase) * 5 : 0;
    ctx.strokeStyle = '#1d2733';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 6);
    ctx.lineTo(x - 5 + legSwing, y + 15);
    ctx.moveTo(x + 4, y + 6);
    ctx.lineTo(x + 5 - legSwing, y + 15);
    ctx.stroke();
    // Shirt.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.stroke();
    // Head.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x, y - 13, 8, 0, Math.PI * 2);
    ctx.fill();
    // Hair cap in the team's trim colour.
    ctx.fillStyle = team.trim === '#ffffff' ? '#2b2118' : team.trim;
    ctx.beginPath();
    ctx.arc(x, y - 15, 8, Math.PI, Math.PI * 2);
    ctx.fill();
    // Number on the shirt.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), x, y + 1);
    // The goalkeeper wears a yellow bib over the shirt.
    if (player.role === 'GK') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 13, y - 4, 26, 7);
      ctx.fillStyle = '#123a5c';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.fillText('GK', x, y);
    }
  }

  function drawBall(ball) {
    // Shadow on the grass, shrinking as the ball rises.
    const h = Math.max(0, ball.z);
    const shadowScale = Math.max(0.45, 1 - h / 260);
    ctx.fillStyle = `rgba(0,0,0,${0.3 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, 9 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - h;
    // Motion streak when it flies.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 480) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, y - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x - (ball.vx / speed) * 6, y - (ball.vy / speed) * 6);
      ctx.stroke();
    }
    // The ball: white with black pentagons, spinning as it rolls.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const a = ball.spin;
    ctx.fillStyle = '#222';
    for (let i = 0; i < 3; i += 1) {
      const ang = a + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(ang) * 4.5, y + Math.sin(ang) * 4.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(ball.x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrowd(time, excited) {
    for (const dot of crowd) {
      const jump = excited ? Math.abs(Math.sin(time * 9 + dot.phase)) * 7 : Math.abs(Math.sin(time * 1.4 + dot.phase)) * 1.2;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(dt) {
    if (confetti.length === 0) return;
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.vy += 260 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
      if (c.life <= 0 || c.y > STAGE.height) {
        confetti.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.colour;
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }

  function burstConfetti(x, y) {
    const colours = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff'];
    for (let i = 0; i < 160; i += 1) {
      confetti.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 420,
        vy: -Math.random() * 320 - 40,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        colour: colours[i % colours.length],
        life: 1.6 + Math.random() * 1.2,
      });
    }
  }

  function drawScoreboard(match) {
    const w = 460;
    const h = 66;
    const x = (STAGE.width - w) / 2;
    const y = 14;
    ctx.fillStyle = 'rgba(10,20,32,0.88)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('COR', x + 62, y + 22);
    ctx.fillText('TEA', x + w - 62, y + 22);
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillRect(x + 92, y + 22 - 8, 16, 16);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.fillRect(x + w - 108, y + 22 - 8, 16, 16);
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`${match.score.home} — ${match.score.away}`, x + w / 2, y + 22);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#cfe8ff';
    ctx.fillText(clockText(match), x + w / 2, y + h - 12);
    // Stamina bar for the controlled player, under the scoreboard.
    const me = match.controlled;
    if (me && match.phase === PHASE_PLAY) {
      const bw = 180;
      const bx = (STAGE.width - bw) / 2;
      const by = y + h + 8;
      ctx.fillStyle = 'rgba(10,20,32,0.7)';
      roundRect(bx, by, bw, 10, 5);
      ctx.fill();
      ctx.fillStyle = me.stamina > 30 ? '#06d6a0' : '#ef476f';
      roundRect(bx, by, bw * (me.stamina / 100), 10, 5);
      ctx.fill();
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(`STAMINA  ${me.name} #${me.number}`, bx + bw + 8, by + 5);
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function banner(text, sub, colour) {
    ctx.fillStyle = 'rgba(8,16,28,0.82)';
    const w = 620;
    const h = 110;
    const x = (STAGE.width - w) / 2;
    const y = (STAGE.height - h) / 2 - 40;
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 3;
    roundRect(x, y, w, h, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(text, STAGE.width / 2, y + 42);
    if (sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(sub, STAGE.width / 2, y + 84);
    }
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(8,16,28,0.55)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('HARBOUR CUP', STAGE.width / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Coral Quay  vs  Teal Docks  —  a street cup by the docks', STAGE.width / 2, 296);
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillStyle = '#cfe8ff';
    ctx.fillText('WASD / arrows to move  ·  Shift to sprint (watch stamina)', STAGE.width / 2, 360);
    ctx.fillText('Space to pass  ·  J or click the goal to shoot  ·  Q to switch player', STAGE.width / 2, 388);
    ctx.fillText('Click a teammate to pass to them  ·  click open grass to pass there', STAGE.width / 2, 416);
    ctx.fillText('Hold the mouse to charge a shot  ·  P to pause  ·  M to mute', STAGE.width / 2, 444);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Press Enter or click to kick off — 90 seconds, most goals wins', STAGE.width / 2, 500);
  }

  function drawFullTime(match) {
    const home = match.score.home;
    const away = match.score.away;
    const result = home > away ? 'CORAL QUAY WIN!' : away > home ? 'TEAL DOCKS WIN!' : 'A DRAW AT THE DOCKS';
    const colour = home === away ? '#ffffff' : '#ffd166';
    ctx.fillStyle = 'rgba(8,16,28,0.6)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('FULL TIME', STAGE.width / 2, 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText(`${home} — ${away}`, STAGE.width / 2, 330);
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText(result, STAGE.width / 2, 392);
    ctx.fillStyle = '#cfe8ff';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(`Shots  COR ${match.shotCount.home} — ${match.shotCount.away} TEA    ·    Passes  COR ${match.passCount.home} — ${match.passCount.away} TEA`, STAGE.width / 2, 440);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press R to play again', STAGE.width / 2, 500);
  }

  function drawHint(match) {
    if (match.phase !== PHASE_PLAY || match.time > 14) return;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Chase the ball — run into it to trap it, Space to pass, J to shoot', STAGE.width / 2, PITCH.y + PITCH.height + 16);
  }

  return {
    draw(match, screen, dt, time) {
      // Backdrop: the harbour stands.
      ctx.fillStyle = '#1d2f45';
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      drawCrowd(time, match.goalFlash > 0 || match.phase === PHASE_GOAL);
      drawPitch();
      drawGoal(PITCH.x, true);
      drawGoal(PITCH.x + PITCH.width, false);
      // Centre spot and the kickoff ball sit under the players.
      for (const p of match.players) {
        drawPlayer(p, p === match.controlled && match.phase === PHASE_PLAY, time);
      }
      drawBall(match.ball);
      drawConfetti(dt);
      drawScoreboard(match);
      if (match.phase === PHASE_GOAL && match.lastGoal) {
        if (lastGoalSeen !== match.lastGoal) {
          lastGoalSeen = match.lastGoal;
          burstConfetti(match.ball.x, match.ball.y - 60);
        }
        banner('GOAL!', `${match.lastGoal.scorer} scores for ${TEAMS[match.lastGoal.team].name}`, TEAMS[match.lastGoal.team].shirt);
      } else if (match.phase !== PHASE_GOAL) {
        lastGoalSeen = null;
      }
      if (screen === SCREEN_TITLE || match.phase === PHASE_TITLE) drawTitle(match);
      if (screen === SCREEN_FULLTIME || match.phase === PHASE_FULLTIME) drawFullTime(match);
      drawHint(match);
      // A tiny footer so the screenshots name the game.
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('Harbour Cup — a make.fun soccer game', STAGE.width - 12, STAGE.height - 10);
    },
  };
}
