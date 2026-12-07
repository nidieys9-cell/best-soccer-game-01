// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and full time.
//
// ?shot=start|play|goal|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady, so a
// screenshot tool can capture a real render of the game's own code.

import { BEST_KEY, STEP } from './config.js';
import { createWorld, PHASE_FULLTIME, PHASE_PLAY, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

// A small window onto the match for headless playtests: the test driver
// reads the screen, the score and the clock, and drives keys through CDP.
window.__soccer = {
  get screen() { return screen; },
  get phase() { return world.phase; },
  get score() { return { home: world.score.home, away: world.score.away }; },
  get clock() { return world.clock; },
  get ball() { return { x: world.ball.x, y: world.ball.y, owner: world.ball.owner ? world.ball.owner.team : null }; },
  get controlled() { return world.controlled ? { team: world.controlled.team, index: world.controlled.index } : null; },
};

let screen = SCREEN_TITLE;
let best = readBest();

/** Put a fresh match into the shared world object. */
function resetMatch() {
  const fresh = createWorld();
  world.players = fresh.players;
  world.ball = fresh.ball;
  world.score = fresh.score;
  world.clock = fresh.clock;
  world.phase = fresh.phase;
  world.phaseTimer = fresh.phaseTimer;
  world.controlled = fresh.controlled;
  world.stats = fresh.stats;
  world.lastGoal = null;
  world.crowd = 0;
}

if (shot) {
  const scene = stageShot(shot, world);
  screen = scene.screen;
  best = scene.best;
  let painted = 0;
  function paint() {
    renderer.draw(world, screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  runGame();
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle();
    announce('Playing. Amber Foxes versus Teal Sharks, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.score.home > best) {
      best = world.score.home;
      saveBest(best);
    }
    const s = world.score;
    announce(`Full time. Foxes ${s.home}, Sharks ${s.away}. Best Foxes score ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    stepWorld(world, input, STEP);
    for (const e of world.events.splice(0)) {
      if (e === 'goal') { audio.cheer(); announce(world.message); }
      else if (e === 'whistle') audio.whistle();
      else if (e === 'fulltime') { audio.whistle(true); endGame(); }
      else if (e === 'kick') audio.kick(1);
      else if (e === 'trap') audio.trap();
      else if (e === 'steal') audio.kick(0.5);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen shows the teams in formation, idling: step the
      // kickoff countdown, then loop it, so the clock never runs down
      // behind the title.
      while (accumulator >= STEP) {
        if (world.phase !== 'kickoff') resetMatch();
        stepWorld(world, null, STEP);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
    input.endFrame();
  }

  requestAnimationFrame(frame);
}
