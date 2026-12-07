// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, goal celebration, and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createMatch, startMatch, stepMatch, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, PHASE_TITLE } from './match.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const match = createMatch(createRandom(seed), audio);
// A read-only handle for play-testing and debugging (no secrets, just the match).
window.__harbour = { match, version: 1 };
const renderer = createRenderer(canvas, createRandom(seed + 7));

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, 0, match.time);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function beginMatch() {
    startMatch(match);
    screen = SCREEN_PLAY;
    announce(`Kick off. Coral Quay against Teal Docks. ${match.score.home} all.`);
  }

  function endMatch() {
    screen = SCREEN_FULLTIME;
    const s = match.score;
    announce(`Full time. Coral Quay ${s.home}, Teal Docks ${s.away}. Press R to play again.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Read this frame's actions once: screen changes here, play actions go
    // into the match step below.
    const actions = input.takeActions();
    if (actions & 64) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      audio.unlock();
      if (match.time === 0) beginMatch();
      else {
        screen = SCREEN_PLAY;
        match.phase = PHASE_PLAY;
        announce('Playing.');
      }
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_FULLTIME) {
      beginMatch();
    } else if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_FULLTIME)) {
      beginMatch();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_TITLE;
      match.phase = PHASE_TITLE;
      announce('Paused. Press Enter to resume the match.');
    }

    if (screen === SCREEN_PLAY) {
      const move = input.moveVector();
      const clicks = input.takeClicks();
      const playActions = {
        pass: Boolean(actions & ACTION_PASS),
        shoot: Boolean(actions & ACTION_SHOOT),
        switch: Boolean(actions & ACTION_SWITCH),
      };
      let firstStep = true;
      while (accumulator >= STEP) {
        const human = {
          move,
          sprint: input.sprinting(),
          actions: firstStep ? playActions : { pass: false, shoot: false, switch: false },
          clicks: firstStep ? clicks : [],
          charge: input.chargeTime(),
        };
        firstStep = false;
        stepMatch(match, human, STEP);
        accumulator -= STEP;
        if (match.phase === PHASE_FULLTIME && screen !== SCREEN_FULLTIME) endMatch();
      }
    } else {
      accumulator = 0;
      input.takeClicks();
    }
    const screenForDraw = match.phase === PHASE_GOAL ? SCREEN_GOAL : screen;
    renderer.draw(match, screenForDraw, Math.min(accumulator, STEP), now / 1000);
  }

  // A click on the title screen kicks off, and any first gesture unlocks sound.
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE && match.time === 0) beginMatch();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_TITLE;
      match.phase = PHASE_TITLE;
      announce('Paused.');
    }
  });

  announce('Harbour Cup. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
