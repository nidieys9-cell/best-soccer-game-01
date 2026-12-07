// Sunset Cup Soccer — the match: kickoff, the clock, goals, throw-ins,
// goal kicks and corners, full time. Physics moves the bodies; this file
// decides what any of it means. The human plays the Amber Foxes (home,
// attacking right); the Teal Sharks are AI.

import {
  BALL, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS,
} from './config.js';
import {
  createBall, createPlayer, kickBall, separate, stepBall, stepPlayer, tryTrap,
} from './physics.js';
import {
  attackGoalX, decideTargets, goalCenterY, nearestOpponent, ownGoalX,
  pickPassTarget, slotPosition,
} from './ai.js';
import { clamp, dist } from './physics.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_FULLTIME = 'fulltime';

const KICKOFF_WAIT = 1.6; // seconds of "get ready" before the whistle
const GOAL_WAIT = 2.6; // seconds the crowd celebrates a goal
const RESTART_WAIT = 0.9; // seconds a restart is set up before play resumes
const SHOOT_RANGE = 290;
const AI_SHOOT_CHANCE = 0.9; // per second, when in range with a lane
const AI_PASS_CHANCE = 2.2; // per second, when pressed

export function createWorld(seedRandom) {
  const rand = seedRandom;
  const players = [];
  for (const team of ['home', 'away']) {
    FORMATION.forEach((slot, i) => {
      const pos = slotPosition(team, slot);
      players.push(createPlayer(team, i, slot.role, pos.x, pos.y, i + 1));
    });
  }
  const world = {
    players,
    ball: createBall(),
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_WAIT,
    kickoffTeam: 'home',
    controlled: players[4], // the home forward starts with the ball
    events: [],
    crowd: 0, // 0..1 excitement, drives the stands in the renderer
    lastGoal: null, // 'home' | 'away' | null, for the banner
    stats: { passes: 0, shots: 0, steals: 0 },
    best: 0,
    message: '',
    messageTimer: 0,
    gkHold: 0, // seconds the current keeper has held the ball
  };
  resetPositions(world, 'home');
  world.ball.owner = world.controlled;
  return world;
}

/** Put everyone on their formation slots; `kickoffTeam` takes the centre. */
export function resetPositions(world, kickoffTeam) {
  world.kickoffTeam = kickoffTeam;
  for (const p of world.players) {
    const pos = slotPosition(p.team, FORMATION[p.index]);
    p.x = pos.x;
    p.y = pos.y;
    p.vx = 0;
    p.vy = 0;
    p.stamina = PLAYER.staminaMax;
    p.stealTimer = 0;
    p.kickTimer = 0;
    p.faceX = p.team === 'home' ? 1 : -1;
    p.faceY = 0;
  }
  // The kickoff taker stands on the ball at the centre spot.
  const taker = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  taker.x = PITCH.x + PITCH.w / 2 - (kickoffTeam === 'home' ? 18 : -18);
  taker.y = PITCH.y + PITCH.h / 2;
  world.ball.x = PITCH.x + PITCH.w / 2;
  world.ball.y = PITCH.y + PITCH.h / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.owner = taker;
  world.ball.lastTouch = kickoffTeam;
  world.controlled = kickoffTeam === 'home' ? taker : nearestHomeOutfield(world);
}

function nearestHomeOutfield(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function setMessage(world, text, seconds = 2) {
  world.message = text;
  world.messageTimer = seconds;
}

/** The controlled player follows the ball: nearest home outfielder. */
function updateControlled(world) {
  if (world.phase !== PHASE_PLAY) return;
  const homeBall = world.ball.owner ? world.ball.owner.team === 'home' : false;
  const nearest = nearestHomeOutfield(world);
  if (!nearest) return;
  // Switch when the ball changes hands, or when another player is much closer.
  if (homeBall && world.ball.owner !== world.controlled) {
    world.controlled = world.ball.owner.role === 'GK' ? nearest : world.ball.owner;
  } else if (!world.ball.owner || world.ball.owner.team !== 'home') {
    const dNow = dist(world.controlled.x, world.controlled.y, world.ball.x, world.ball.y);
    const dNew = dist(nearest.x, nearest.y, world.ball.x, world.ball.y);
    if (dNew < dNow - 60) world.controlled = nearest;
  }
}

/** A pass from the carrier towards a point, leading the receiver. */
function doPass(world, from, tx, ty) {
  const ball = world.ball;
  if (ball.owner !== from || from.kickTimer > 0) return false;
  // Lead a moving receiver a little.
  const lead = 0.25;
  kickBall(ball, from.x, from.y, tx, ty, BALL.passSpeed, 0);
  ball.lastTouch = from.team;
  from.kickTimer = PLAYER.kickCooldown;
  world.stats.passes += 1;
  world.events.push('kick');
  return true;
}

/** A shot at the enemy goal: pick the far post from the ball's height. */
function doShoot(world, from) {
  const ball = world.ball;
  if (ball.owner !== from || from.kickTimer > 0) return false;
  const gx = attackGoalX(from.team);
  const cy = goalCenterY();
  let farPost = ball.y < cy ? cy + GOAL.halfWidth - 10 : cy - GOAL.halfWidth + 10;
  if (from.team === 'away') {
    // The AI is good, not perfect: its aim wanders, so some shots miss.
    farPost += (Math.random() - 0.5) * 56;
  }
  const d = dist(ball.x, ball.y, gx, farPost);
  const rise = d > 260 ? 260 : 120;
  kickBall(ball, from.x, from.y, gx, farPost, BALL.shootSpeed, rise);
  ball.lastTouch = from.team;
  from.kickTimer = PLAYER.kickCooldown;
  world.stats.shots += 1;
  world.events.push('kick');
  return true;
}

/** The AI with the ball decides: shoot, pass, or keep dribbling. */
function aiWithBall(world, p, dt) {
  const ball = world.ball;
  const gx = attackGoalX(p.team);
  const dGoal = dist(p.x, p.y, gx, goalCenterY());
  const presser = nearestOpponent(p, world.players);
  const pressed = presser && dist(p.x, p.y, presser.x, presser.y) < 55;
  if (dGoal < SHOOT_RANGE && Math.random() < AI_SHOOT_CHANCE * dt) {
    // Only shoot with a lane: no defender standing between ball and goal.
    let blocked = false;
    for (const o of world.players) {
      if (o.team === p.team) continue;
      const laneD = Math.abs(o.y - goalCenterY());
      if (Math.abs(o.x - p.x) < dGoal && laneD < 40 && Math.abs(o.x - gx) < dGoal) { blocked = true; break; }
    }
    if (!blocked || Math.random() < 0.3) doShoot(world, p);
    return;
  }
  if (pressed && Math.random() < AI_PASS_CHANCE * dt) {
    const target = pickPassTarget(p, world.players);
    if (target) doPass(world, p, target.x, target.y);
  }
}

/** A goalkeeper's save: a fast ball within reach is parried away from goal. */
function keeperSave(world) {
  const ball = world.ball;
  if (ball.owner || ball.kickCooldown > 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed <= BALL.trapSpeed) return;
  for (const gk of world.players) {
    if (gk.role !== 'GK') continue;
    if (dist(ball.x, ball.y, gk.x, gk.y) > PLAYER.radius + 14) continue;
    // Only a ball travelling towards this keeper's goal can be saved.
    const gx = ownGoalX(gk.team);
    const towards = (gx - ball.x) * ball.vx;
    if (towards <= 0) continue;
    // Parry it back out: reflect the shot, bleed its speed, add spread.
    ball.vx = -ball.vx * 0.45 + (Math.random() - 0.5) * 220;
    ball.vy = ball.vy * 0.45 + (Math.random() - 0.5) * 260;
    ball.vz = 120;
    ball.lastTouch = gk.team;
    ball.kickCooldown = 0.1;
    world.events.push('kick');
    return;
  }
}

/** A defender glued to the carrier for a while wins the ball loose. */
function stealCheck(world, dt) {
  const ball = world.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  for (const o of world.players) {
    if (o.team === carrier.team) continue;
    const d = dist(o.x, o.y, carrier.x, carrier.y);
    if (d < PLAYER.radius * 2 + 4) {
      o.stealTimer += dt;
      if (o.stealTimer >= PLAYER.stealTime) {
        o.stealTimer = 0;
        // The ball pops loose towards the stealer's own half, relieving
        // the pressure — never towards the goal they are attacking.
        const fwd = o.team === 'home' ? -1 : 1;
        kickBall(ball, carrier.x, carrier.y, carrier.x + fwd * 120, carrier.y + (Math.random() - 0.5) * 160, 240, 0);
        ball.lastTouch = o.team;
        world.stats.steals += 1;
        world.events.push('steal');
      }
    } else {
      o.stealTimer = Math.max(0, o.stealTimer - dt * 2);
    }
  }
}

function goalScored(world, team) {
  world.score[team] += 1;
  world.lastGoal = team;
  world.phase = PHASE_GOAL;
  world.phaseTimer = GOAL_WAIT;
  world.crowd = 1;
  world.events.push('goal');
  setMessage(world, team === 'home' ? 'GOAL! Amber Foxes score!' : 'Goal for the Teal Sharks.', GOAL_WAIT);
}

function restart(world, kind, team, x, y) {
  // kind: 'throw' | 'goalkick' | 'corner'. The taker owns the ball at the spot.
  const taker = kind === 'goalkick'
    ? world.players.find((p) => p.team === team && p.role === 'GK')
    : nearestTo(world, team, x, y);
  taker.x = x;
  taker.y = y;
  taker.vx = 0;
  taker.vy = 0;
  const ball = world.ball;
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.owner = taker;
  ball.lastTouch = team;
  world.phase = PHASE_RESTART;
  world.phaseTimer = RESTART_WAIT;
  setMessage(world, kind === 'throw' ? 'Throw-in' : kind === 'goalkick' ? 'Goal kick' : 'Corner', RESTART_WAIT);
}

function nearestTo(world, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best || world.players.find((p) => p.team === team);
}

/** What happens when a loose ball leaves the pitch. */
function outOfBounds(world) {
  const ball = world.ball;
  const cy = goalCenterY();
  // Across a goal line?
  if (ball.x <= PITCH.x || ball.x >= PITCH.x + PITCH.w) {
    const inMouth = Math.abs(ball.y - cy) < GOAL.halfWidth;
    if (inMouth) {
      goalScored(world, ball.x <= PITCH.x ? 'away' : 'home');
      return;
    }
    // Past the line outside the posts: goal kick or corner.
    const defending = ball.x <= PITCH.x ? 'home' : 'away';
    const attacking = defending === 'home' ? 'away' : 'home';
    if (ball.lastTouch === attacking) {
      const gx = ball.x <= PITCH.x ? PITCH.x + 40 : PITCH.x + PITCH.w - 40;
      restart(world, 'goalkick', defending, gx, cy);
    } else {
      const cx = ball.x <= PITCH.x ? PITCH.x + 24 : PITCH.x + PITCH.w - 24;
      const cornerY = ball.y < cy ? PITCH.y + 24 : PITCH.y + PITCH.h - 24;
      restart(world, 'corner', attacking, cx, cornerY);
    }
    return;
  }
  // Across a touchline: a throw-in for the other team.
  const other = ball.lastTouch === 'home' ? 'away' : 'home';
  const tx = clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
  const ty = ball.y <= PITCH.y ? PITCH.y + 18 : PITCH.y + PITCH.h - 18;
  restart(world, 'throw', other, tx, ty);
}

/** One fixed step. `input` is the human's controls (ignored when not playing). */
export function stepWorld(world, input, dt) {
  if (world.messageTimer > 0) world.messageTimer -= dt;
  world.crowd = Math.max(0, world.crowd - dt * 0.25);

  if (world.phase === PHASE_FULLTIME) {
    for (const p of world.players) stepPlayer(p, p.x, p.y, false, dt);
    return;
  }

  if (world.phase === PHASE_KICKOFF) {
    world.phaseTimer -= dt;
    for (const p of world.players) {
      // The kickoff taker stays on the centre spot; everyone else walks
      // to their formation slot. (The taker would otherwise drift to
      // their slot and drag the ball with them.)
      if (p === world.ball.owner) {
        stepPlayer(p, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, false, dt);
      } else {
        const pos = slotPosition(p.team, FORMATION[p.index]);
        stepPlayer(p, pos.x, pos.y, false, dt);
      }
    }
    stepBall(world.ball, dt);
    if (world.phaseTimer <= 0) {
      world.phase = PHASE_PLAY;
      world.events.push('whistle');
    }
    return;
  }

  if (world.phase === PHASE_GOAL) {
    world.phaseTimer -= dt;
    // Everyone jogs back towards their half while the crowd celebrates.
    for (const p of world.players) {
      const pos = slotPosition(p.team, FORMATION[p.index]);
      stepPlayer(p, pos.x, pos.y, false, dt);
    }
    stepBall(world.ball, dt);
    if (world.phaseTimer <= 0) {
      resetPositions(world, world.lastGoal === 'home' ? 'away' : 'home');
      world.phase = PHASE_KICKOFF;
      world.phaseTimer = KICKOFF_WAIT;
    }
    return;
  }

  if (world.phase === PHASE_RESTART) {
    world.phaseTimer -= dt;
    for (const p of world.players) {
      if (p === world.ball.owner) continue;
      stepPlayer(p, p.targetX || p.x, p.targetY || p.y, false, dt);
    }
    stepBall(world.ball, dt);
    if (world.phaseTimer <= 0) {
      world.phase = PHASE_PLAY;
      world.events.push('whistle');
    }
    return;
  }

  // PHASE_PLAY
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = PHASE_FULLTIME;
    world.events.push('fulltime');
    if (world.score.home > world.best) world.best = world.score.home;
    return;
  }

  updateControlled(world);
  decideTargets(world.players, world.controlled, world.ball);

  // A goalkeeper who ends up with the ball (goal kick, or a trap) must
  // distribute it: nobody can take the ball off a keeper, and the human
  // never controls one, so without this the match would stall here.
  const keeper = world.ball.owner;
  if (keeper && keeper.role === 'GK') {
    world.gkHold += dt;
    if (world.gkHold > 0.9) {
      world.gkHold = 0;
      const target = pickPassTarget(keeper, world.players);
      if (target) doPass(world, keeper, target.x, target.y);
      else {
        const fwd = keeper.team === 'home' ? 1 : -1;
        doPass(world, keeper, keeper.x + fwd * 200, keeper.y);
      }
    }
  } else {
    world.gkHold = 0;
  }

  const ctrl = world.controlled;
  const move = input ? input.move() : { x: 0, y: 0 };
  const sprint = input ? input.isSprinting() : false;
  const hasBall = world.ball.owner === ctrl;

  // Human actions, only when the controlled player has the ball.
  if (input && hasBall) {
    if (input.passEdge()) {
      const target = pickPassTarget(ctrl, world.players);
      if (target) doPass(world, ctrl, target.x + target.vx * 0.2, target.y + target.vy * 0.2);
      else doPass(world, ctrl, ctrl.x + ctrl.faceX * 120, ctrl.y + ctrl.faceY * 120);
    }
    if (input.shootEdge()) doShoot(world, ctrl);
    const click = input.takeClick();
    if (click) {
      // Click a spot to pass towards it; click inside the enemy box to shoot.
      const gx = attackGoalX('home');
      const inBox = Math.abs(click.x - gx) < 190 && Math.abs(click.y - goalCenterY()) < 150;
      if (inBox) doShoot(world, ctrl);
      else doPass(world, ctrl, click.x, click.y);
    }
  } else if (input) {
    input.takeClick(); // a click without the ball does nothing
  }

  // Move everybody.
  for (const p of world.players) {
    if (p === ctrl) {
      const tx = p.x + move.x * 60;
      const ty = p.y + move.y * 60;
      stepPlayer(p, tx, ty, sprint, dt);
    } else {
      const chasing = !world.ball.owner || world.ball.owner.team !== p.team;
      const sprintAi = chasing && dist(p.x, p.y, world.ball.x, world.ball.y) > 180 && p.stamina > 30;
      stepPlayer(p, p.targetX, p.targetY, sprintAi, dt);
      if (world.ball.owner === p && p.team === 'away') aiWithBall(world, p, dt);
    }
  }

  // Bodies never stack.
  for (let i = 0; i < world.players.length; i++) {
    for (let j = i + 1; j < world.players.length; j++) {
      separate(world.players[i], world.players[j]);
    }
  }

  stepBall(world.ball, dt);
  stealCheck(world, dt);
  keeperSave(world);

  // Trapping: anyone near a slow loose ball takes it.
  if (!world.ball.owner) {
    for (const p of world.players) {
      if (tryTrap(world.ball, p)) {
        world.events.push('trap');
        break;
      }
    }
  }

  // Did the ball leave the pitch (or cross a goal line)?
  const b = world.ball;
  if (!b.owner && (b.x <= PITCH.x || b.x >= PITCH.x + PITCH.w || b.y <= PITCH.y || b.y >= PITCH.y + PITCH.h)) {
    outOfBounds(world);
  }
}

export { TEAMS };
