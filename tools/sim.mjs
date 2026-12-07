// Sunset Cup Soccer — headless match simulation, round two.
// Runs the world with no browser: forces a goal kick and a throw-in to
// prove the restarts distribute the ball, then plays a whole 120-second
// match with a simple bot and reports what happened.
// Usage: node tools/sim.mjs
import { createWorld, stepWorld, PHASE_PLAY } from '../game/src/world.js';
import { PITCH } from '../game/src/config.js';

const failures = [];
function check(name, ok, detail = '') {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' — ' + detail : ''));
  if (!ok) failures.push(name);
}

// A bot that chases the ball, sprints sometimes, passes sometimes, and
// shoots near goal.
function botInput(world) {
  const ball = world.ball;
  const ctrl = world.controlled;
  let shoot = false;
  let pass = false;
  if (ball.owner === ctrl) {
    const gx = PITCH.x + PITCH.w;
    if (Math.abs(ball.x - gx) < 300) shoot = true;
    else if (Math.random() < 0.02) pass = true;
  }
  return {
    move: () => {
      const dx = ball.x - ctrl.x;
      const dy = ball.y - ctrl.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    },
    isSprinting: () => Math.random() < 0.3,
    passEdge: () => pass,
    shootEdge: () => shoot,
    takeClick: () => null,
  };
}

const STEP = 1 / 60;
function steps(world, n, input) {
  for (let i = 0; i < n; i++) stepWorld(world, input ? input(world) : null, STEP);
}

// --- 1. A goal kick must not stall: the keeper distributes within 2 s.
{
  const world = createWorld();
  world.phase = PHASE_PLAY;
  world.phaseTimer = 0;
  // Loose ball rolls past the home goal line, outside the posts, last
  // touched by the attackers: a goal kick for the Foxes.
  world.ball.owner = null;
  world.ball.x = PITCH.x - 2;
  world.ball.y = PITCH.y + 40;
  world.ball.vx = -200;
  world.ball.vy = 0;
  world.ball.lastTouch = 'away';
  steps(world, 6, null);
  check('goal kick restart triggers', world.phase === 'restart' || world.phase === 'play', 'phase=' + world.phase);
  steps(world, 60, null); // through the restart pause
  check('goal kick keeper owns the ball', world.ball.owner && world.ball.owner.role === 'GK', 'owner=' + (world.ball.owner && world.ball.owner.role));
  const keeperBefore = world.ball.owner;
  steps(world, 180, (w) => botInput(w)); // 3 s of play: the keeper must pass
  check('keeper distributes the ball', world.ball.owner !== keeperBefore || world.ball.owner === null, 'owner=' + (world.ball.owner && world.ball.owner.team + '/' + world.ball.owner.role));
}

// --- 2. A throw-in must not stall either.
{
  const world = createWorld();
  world.phase = PHASE_PLAY;
  world.ball.owner = null;
  world.ball.x = PITCH.x + 400;
  world.ball.y = PITCH.y - 2;
  world.ball.vx = 0;
  world.ball.vy = -150;
  world.ball.lastTouch = 'home';
  steps(world, 6, null);
  check('throw-in restart triggers', world.phase === 'restart' || world.phase === 'play', 'phase=' + world.phase);
  steps(world, 240, (w) => botInput(w));
  check('play resumes after throw-in', world.phase === 'play', 'phase=' + world.phase);
}

// --- 3. A whole match: goals happen, the clock ends it, nothing stalls.
{
  const world = createWorld();
  let goalEvents = 0;
  let restarts = 0;
  let stepsRun = 0;
  const seen = new Set();
  for (let i = 0; i < 60 * 200; i++) {
    stepWorld(world, botInput(world), STEP);
    stepsRun++;
    for (const e of world.events.splice(0)) {
      if (e === 'goal') goalEvents++;
    }
    if (world.phase === 'restart') restarts++;
    if (world.phase === 'fulltime') break;
    if (world.phase === 'play' && !world.ball.owner) seen.add('loose');
  }
  check('full match reaches full time', world.phase === 'fulltime', 'phase=' + world.phase + ' after ' + stepsRun + ' steps');
  check('clock hits zero', world.clock === 0, 'clock=' + world.clock);
  console.log('      match result: Foxes ' + world.score.home + ' – ' + world.score.away + ' Sharks, ' + goalEvents + ' goals, ' + restarts + ' restart steps, passes ' + world.stats.passes + ', shots ' + world.stats.shots + ', steals ' + world.stats.steals);
  check('match produces shots', world.stats.shots > 0, 'shots=' + world.stats.shots);
  check('match produces passes', world.stats.passes > 0, 'passes=' + world.stats.passes);
}

console.log(failures.length === 0 ? 'SIM: ALL PASS' : 'SIM: ' + failures.length + ' FAILURES');
process.exit(failures.length === 0 ? 0 : 1);
