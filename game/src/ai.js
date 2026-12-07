// Sunset Cup Soccer — the brains: where each player wants to be.
// The human's teammates hold a shape and offer for a pass; the away team
// presses, covers and shoots; both goalkeepers guard their line and rush
// out when a loose ball rolls close. Nothing here touches the score.

import { PITCH, GOAL, PLAYER } from './config.js';
import { clamp, dist } from './physics.js';

/** Goal the given team defends: home defends the left, away the right. */
export function ownGoalX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

/** Goal the given team attacks. */
export function attackGoalX(team) {
  return team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

export function goalCenterY() {
  return PITCH.y + PITCH.h / 2;
}

/** Formation slot in absolute pitch coordinates for a team. */
export function slotPosition(team, slot) {
  const fx = team === 'home' ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.y * PITCH.h,
  };
}

/**
 * Decide every AI player's target for this step.
 * `controlled` is the human's player (never steered here). `ball` is the
 * ball. Outfield AI: the closest to the ball on its team chases or presses;
 * the rest hold a shifted shape. Goalkeepers track the ball along their line.
 */
export function decideTargets(players, controlled, ball) {
  const ballX = ball.x;
  const ballY = ball.y;
  const ballLoose = !ball.owner;
  const carrierTeam = ball.owner ? ball.owner.team : null;

  for (const p of players) {
    if (p === controlled) continue;
    const slot = slotPosition(p.team, formationSlot(p));
    // Shift the whole shape a little towards the ball: a team leans into play.
    const lean = 0.14;
    const shiftX = (ballX - (PITCH.x + PITCH.w / 2)) * lean * (p.team === 'home' ? 1 : -1) * 0.4;
    const shiftY = (ballY - (PITCH.y + PITCH.h / 2)) * lean * 0.4;
    let tx = slot.x + shiftX;
    let ty = slot.y + shiftY;

    if (p.role === 'GK') {
      const gx = ownGoalX(p.team) + (p.team === 'home' ? 16 : -16);
      // The keeper stands on the line, sliding with the ball's height —
      // but only part of the way, so a shot to the far post beats them.
      const gy = goalCenterY() + clamp((ballY - goalCenterY()) * 0.35, -GOAL.halfWidth + 8, GOAL.halfWidth - 8);
      tx = gx;
      ty = gy;
      // A slow loose ball near the box: rush out and clear it.
      if (ballLoose && Math.hypot(ball.vx, ball.vy) < 300) {
        const dGoal = Math.abs(ballX - ownGoalX(p.team));
        if (dGoal < 150 && Math.abs(ballY - goalCenterY()) < 130) {
          tx = ballX;
          ty = ballY;
        }
      }
      p.targetX = tx;
      p.targetY = ty;
      continue;
    }

    const teamMates = players.filter((q) => q.team === p.team && q.role !== 'GK');
    const closest = teamMates.reduce((best, q) =>
      dist(q.x, q.y, ballX, ballY) < dist(best.x, best.y, ballX, ballY) ? q : best, teamMates[0]);

    if (p === closest) {
      if (ball.owner === p) {
        // I have it: dribble upfield, away from the nearest opponent.
        const opp = nearestOpponent(p, players);
        let ax = attackGoalX(p.team);
        let ay = goalCenterY() + (p.y < goalCenterY() ? -40 : 40);
        if (opp && dist(p.x, p.y, opp.x, opp.y) < 90) {
          // Sidestep the presser instead of running straight into them.
          const away = Math.atan2(p.y - opp.y, p.x - opp.x);
          ax = p.x + Math.cos(away) * 60 + (attackGoalX(p.team) - p.x) * 0.3;
          ay = p.y + Math.sin(away) * 60;
        }
        tx = ax;
        ty = ay;
      } else if (ballLoose || carrierTeam !== p.team) {
        // Chase a loose ball, or press the carrier: run at the carrier
        // themself, not at the ball a step ahead of their feet, or the
        // presser stops short and can never win it back.
        if (ball.owner) {
          tx = ball.owner.x;
          ty = ball.owner.y;
        } else {
          tx = ballX;
          ty = ballY;
        }
        if (ball.owner && ball.owner.team !== p.team) {
          // Press from the goal side so the carrier cannot cut inside —
          // but only a step to that side, or the presser stops short
          // and can never get close enough to win the ball.
          const gx = ownGoalX(p.team);
          tx = ball.owner.x + clamp((gx - ball.owner.x) * 0.08, -12, 12);
          ty = ball.owner.y;
        }
      } else {
        // A teammate has it: offer a lane, spread wide.
        tx = slot.x + (p.role === 'FW' ? 70 : 0);
        ty = slot.y + (p.index % 2 === 0 ? -46 : 46);
      }
    } else if (ball.owner && ball.owner.team === p.team) {
      // Off the ball, my team has it: make a run into space.
      const fwd = p.team === 'home' ? 1 : -1;
      tx = clamp(slot.x + fwd * 90, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      ty = slot.y + (p.role === 'DF' ? 0 : (p.index % 2 === 0 ? -70 : 70));
    }
    p.targetX = clamp(tx, PITCH.x - 10, PITCH.x + PITCH.w + 10);
    p.targetY = clamp(ty, PITCH.y - 4, PITCH.y + PITCH.h + 4);
  }
}

/** The nearest opponent to a player. */
export function nearestOpponent(p, players) {
  let best = null;
  let bestD = Infinity;
  for (const q of players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

/** The nearest teammate to a player, excluding the player. */
export function nearestTeammate(p, players) {
  let best = null;
  let bestD = Infinity;
  for (const q of players) {
    if (q.team !== p.team || q === p) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

/**
 * Pick a pass target for the carrier: the teammate furthest upfield whose
 * lane is clearest, with a small preference for forwards. Returns null when
 * nobody is a sensible pass.
 */
export function pickPassTarget(carrier, players) {
  let best = null;
  let bestScore = -Infinity;
  const fwd = carrier.team === 'home' ? 1 : -1;
  for (const q of players) {
    if (q.team !== carrier.team || q === carrier || q.role === 'GK') continue;
    const progress = (q.x - carrier.x) * fwd;
    if (progress < -30) continue; // no backwards hospital balls
    let score = progress * 1.2 + (q.role === 'FW' ? 60 : q.role === 'MF' ? 25 : 0);
    // Penalise a pass lane an opponent stands in.
    for (const o of players) {
      if (o.team === carrier.team) continue;
      const lane = distanceToSegment(o.x, o.y, carrier.x, carrier.y, q.x, q.y);
      if (lane < 34) score -= 90;
    }
    // Prefer a receiver with space around them.
    const opp = nearestOpponent(q, players);
    if (opp) score += Math.min(80, dist(q.x, q.y, opp.x, opp.y) - 40);
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return bestScore > 0 ? best : null;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// The formation slot each player was created from, kept on the player so
// the AI can find it without a second table.
import { FORMATION } from './config.js';
export function formationSlot(p) {
  return FORMATION[p.index];
}
