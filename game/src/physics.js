// Sunset Cup Soccer — the ball and the bodies: how a kick travels, how a
// player runs, and what happens when the two meet. No match rules here,
// just movement and contact; world.js decides what a goal or a throw-in is.

import { BALL, PITCH, GOAL, PLAYER, STEP } from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh ball at the centre spot, dead still. */
export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    vx: 0, vy: 0,
    z: 0, vz: 0, // height above the grass, for rising shots
    owner: null, // the player dribbling it, or null when loose
    lastTouch: null, // 'home' | 'away' | null
    kickCooldown: 0,
    spin: 0,
  };
}

/** A fresh player on a team, standing at a formation slot. */
export function createPlayer(team, index, role, x, y, number) {
  return {
    team, index, role, number,
    x, y, vx: 0, vy: 0,
    faceX: team === 'home' ? 1 : -1, faceY: 0,
    stamina: PLAYER.staminaMax,
    kickTimer: 0,
    stealTimer: 0, // how long this player has stayed glued to the carrier
    targetX: x, targetY: y, // where the AI wants to be
    speed: 0,
  };
}

/** Kick the ball from (x, y) towards (tx, ty) at `speed`, rising if asked. */
export function kickBall(ball, x, y, tx, ty, speed, rise = 0) {
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = rise;
  ball.kickCooldown = 0.12;
  ball.spin = (Math.random() - 0.5) * 12;
}

/** One fixed step of the ball: roll, bounce off the stands, land, slow down. */
export function stepBall(ball, dt) {
  if (ball.owner) {
    // The carrier drags the ball a step ahead of their feet.
    const p = ball.owner;
    ball.x = p.x + p.faceX * 16;
    ball.y = p.y + p.faceY * 16;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    return;
  }
  if (ball.kickCooldown > 0) ball.kickCooldown -= dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 900 * dt; // gravity pulls a rising ball back down
  if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  const retain = Math.pow(BALL.friction, dt * 60);
  ball.vx *= retain;
  ball.vy *= retain;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) { ball.vx = 0; ball.vy = 0; }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;
  // The stands behind each goal line and the touchlines: the ball stays in
  // the arena here; world.js reads crossings before this bounce would hide
  // them, and re-places the ball for restarts. Only the outer walls bounce.
  const minX = PITCH.x - GOAL.depth - 4;
  const maxX = PITCH.x + PITCH.w + GOAL.depth + 4;
  const minY = PITCH.y - 4;
  const maxY = PITCH.y + PITCH.h + 4;
  if (ball.x < minX) { ball.x = minX; ball.vx = Math.abs(ball.vx) * 0.55; }
  if (ball.x > maxX) { ball.x = maxX; ball.vx = -Math.abs(ball.vx) * 0.55; }
  if (ball.y < minY) { ball.y = minY; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > maxY) { ball.y = maxY; ball.vy = -Math.abs(ball.vy) * 0.55; }
}

/**
 * Move one player towards (tx, ty) at up to `speed`, with acceleration and
 * stamina. Returns the speed actually reached. Sprinting drains stamina;
 * walking restores it; a tired player cannot sprint.
 */
export function stepPlayer(p, tx, ty, sprint, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let want = 0;
  if (d > 2) {
    want = sprint && p.stamina > PLAYER.tiredBelow ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (p.role === 'GK') want *= 0.92;
  }
  if (sprint && p.stamina > 0 && d > 2) {
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }
  const txv = d > 2 ? (dx / d) * want : 0;
  const tyv = d > 2 ? (dy / d) * want : 0;
  const ax = clamp(txv - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  const ay = clamp(tyv - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.vx += ax;
  p.vy += ay;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.speed = Math.hypot(p.vx, p.vy);
  if (p.speed > 20) {
    p.faceX = p.vx / p.speed;
    p.faceY = p.vy / p.speed;
  }
  // Keep bodies on the pitch (plus a step into the goal mouths).
  p.x = clamp(p.x, PITCH.x - GOAL.depth, PITCH.x + PITCH.w + GOAL.depth);
  p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
  if (p.kickTimer > 0) p.kickTimer -= dt;
  return p.speed;
}

/** Push two overlapping players apart so bodies never stack. */
export function separate(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = PLAYER.radius * 2 - 1;
  if (d >= min || d === 0) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}

/** A loose, slow ball near a player is trapped: it becomes theirs. */
export function tryTrap(ball, p) {
  if (ball.owner || ball.kickCooldown > 0) return false;
  if (ball.z > 26) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.trapSpeed) return false;
  if (dist(ball.x, ball.y, p.x, p.y) > BALL.trapRadius + PLAYER.radius) return false;
  ball.owner = p;
  ball.lastTouch = p.team;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}
