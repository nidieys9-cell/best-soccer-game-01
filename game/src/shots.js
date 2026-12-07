// Sunset Cup Soccer — staged scenes for screenshots. Each scene puts the
// match in a real state (players, ball and clock placed by hand, then the
// world stepped a few frames so the ball and bodies settle), and the
// renderer paints it twice so the frame is complete before the capture.
// Nothing here edits the game; it only poses it.

import { PITCH, MATCH_SECONDS } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY, stepWorld } from './world.js';
import { goalCenterY } from './ai.js';

function place(world, team, index, x, y) {
  const p = world.players.find((q) => q.team === team && q.index === index);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.faceX = team === 'home' ? 1 : -1;
  p.faceY = 0;
  return p;
}

function settle(world, steps = 30) {
  const idle = { move: () => ({ x: 0, y: 0 }), isSprinting: () => false, passEdge: () => false, shootEdge: () => false, takeClick: () => null };
  for (let i = 0; i < steps; i++) stepWorld(world, idle, 1 / 60);
}

export function stageShot(name, world) {
  const cy = goalCenterY();
  const cx = PITCH.x + PITCH.w / 2;
  if (name === 'start') {
    // Title screen: teams in formation, ball on the centre spot.
    world.phase = PHASE_KICKOFF;
    world.phaseTimer = 1.6;
    world.clock = MATCH_SECONDS;
    return { screen: 'title', best: 3 };
  }
  if (name === 'play') {
    // Mid-match: the Foxes forward dribbles into the Sharks' half, the
    // Sharks press, the keeper edges off his line. 01:24 on the clock.
    world.phase = PHASE_PLAY;
    world.clock = 84;
    world.score.home = 1;
    world.score.away = 0;
    const fw = place(world, 'home', 4, cx + 180, cy - 60);
    place(world, 'home', 3, cx + 40, cy + 90);
    place(world, 'home', 2, cx - 120, cy - 110);
    place(world, 'home', 1, cx - 260, cy + 120);
    place(world, 'home', 0, PITCH.x + 24, cy);
    const df = place(world, 'away', 1, cx + 230, cy - 30);
    place(world, 'away', 2, cx + 320, cy + 70);
    place(world, 'away', 3, cx + 60, cy - 140);
    place(world, 'away', 4, cx + 420, cy + 40);
    place(world, 'away', 0, PITCH.x + PITCH.w - 22, cy + 24);
    world.ball.owner = fw;
    world.ball.x = fw.x + 16;
    world.ball.y = fw.y;
    world.ball.lastTouch = 'home';
    world.controlled = fw;
    world.crowd = 0.35;
    df.stealTimer = 0.2;
    settle(world, 12);
    return { screen: 'play', best: 3 };
  }
  if (name === 'goal') {
    // The ball has just crossed the line: Foxes 2–0, crowd on its feet.
    world.phase = PHASE_GOAL;
    world.phaseTimer = 2.0;
    world.clock = 41;
    world.score.home = 2;
    world.score.away = 0;
    world.lastGoal = 'home';
    world.crowd = 1;
    world.message = 'GOAL! Amber Foxes score!';
    world.messageTimer = 2;
    place(world, 'home', 4, PITCH.x + PITCH.w - 130, cy - 40);
    place(world, 'home', 3, PITCH.x + PITCH.w - 260, cy + 80);
    place(world, 'home', 2, cx + 100, cy - 90);
    place(world, 'home', 1, cx - 100, cy + 110);
    place(world, 'home', 0, PITCH.x + 24, cy);
    place(world, 'away', 0, PITCH.x + PITCH.w - 30, cy + 60);
    place(world, 'away', 1, PITCH.x + PITCH.w - 160, cy - 90);
    place(world, 'away', 2, PITCH.x + PITCH.w - 200, cy + 100);
    place(world, 'away', 3, cx + 200, cy - 60);
    place(world, 'away', 4, cx + 320, cy + 30);
    world.ball.owner = null;
    world.ball.x = PITCH.x + PITCH.w - 8;
    world.ball.y = cy + 6;
    world.ball.vx = 120;
    world.ball.vy = 30;
    world.ball.z = 0;
    world.ball.lastTouch = 'home';
    world.controlled = world.players.find((q) => q.team === 'home' && q.index === 4);
    return { screen: 'play', best: 3 };
  }
  // 'end': full time, Foxes win 2–1, the final whistle blown.
  world.phase = PHASE_FULLTIME;
  world.clock = 0;
  world.score.home = 2;
  world.score.away = 1;
  world.lastGoal = 'home';
  world.stats.passes = 23;
  world.stats.shots = 9;
  world.stats.steals = 11;
  place(world, 'home', 4, cx + 60, cy - 40);
  place(world, 'home', 3, cx - 40, cy + 70);
  place(world, 'home', 2, cx - 160, cy - 80);
  place(world, 'home', 1, cx - 240, cy + 90);
  place(world, 'home', 0, PITCH.x + 24, cy);
  place(world, 'away', 0, PITCH.x + PITCH.w - 24, cy);
  place(world, 'away', 1, cx + 260, cy - 70);
  place(world, 'away', 2, cx + 300, cy + 90);
  place(world, 'away', 3, cx + 120, cy - 110);
  place(world, 'away', 4, cx + 380, cy + 20);
  world.ball.owner = null;
  world.ball.x = cx;
  world.ball.y = cy;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.controlled = world.players.find((q) => q.team === 'home' && q.index === 4);
  return { screen: 'over', best: 3 };
}
