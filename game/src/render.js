// Sunset Cup Soccer — everything you see: the sunset stands and crowd, the
// striped pitch and its markings, the two goals, the players and the ball,
// the scoreboard, the clock, and the title / pause / full-time screens.
// It only paints; it never changes the match.

import { GOAL, PITCH, TEAMS, VIEW, PALETTE, FONT, MATCH_SECONDS } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY, PHASE_RESTART } from './world.js';
import { goalCenterY } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_ROWS = 5;

// A deterministic crowd: each seat has a fixed colour and a phase, so the
// stands look the same every frame and only bounce when the crowd is up.
function crowdSeats() {
  const seats = [];
  let n = 0;
  const colours = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
  for (const side of [-1, 1]) {
    for (let row = 0; row < CROWD_ROWS; row++) {
      const y = side < 0
        ? PITCH.y - 74 + row * 13
        : PITCH.y + PITCH.h + 22 + row * 13;
      for (let x = PITCH.x - 40; x < PITCH.x + PITCH.w + 40; x += 15) {
        const h = Math.sin(n * 12.9898) * 43758.5453;
        const frac = h - Math.floor(h);
        seats.push({ x: x + frac * 6, y, c: colours[n % 4], ph: frac * Math.PI * 2 });
        n++;
      }
    }
  }
  return seats;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const seats = crowdSeats();
  let time = 0;

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  }

  function drawPitch() {
    // Grass stripes.
    const stripes = 11;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    // Touchlines and halfway line.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    // Centre circle and spot.
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    dot(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4);
    // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH.y + 84, 150, PITCH.h - 168);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), PITCH.y + 164, 62, PITCH.h - 328);
      dot(gx + dir * 108, PITCH.y + PITCH.h / 2, 4);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, PITCH.y + PITCH.h / 2, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 16, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 3 / 2));
        ctx.stroke();
      }
    }
  }

  function dot(x, y, r) {
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoals() {
    const cy = goalCenterY();
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? -1 : 1;
      // Net: faint cross-hatch behind the line.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * (i * GOAL.depth) / 6, cy - GOAL.halfWidth);
        ctx.lineTo(gx + dir * (i * GOAL.depth) / 6, cy + GOAL.halfWidth);
        ctx.stroke();
      }
      for (let i = 0; i <= 4; i++) {
        const y = cy - GOAL.halfWidth + (i * GOAL.halfWidth * 2) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + dir * GOAL.depth, y);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.halfWidth);
      ctx.lineTo(gx + dir * GOAL.depth, cy - GOAL.halfWidth);
      ctx.lineTo(gx + dir * GOAL.depth, cy + GOAL.halfWidth);
      ctx.lineTo(gx, cy + GOAL.halfWidth);
      ctx.stroke();
    }
  }

  function drawStands(world) {
    // Stand base behind the crowd, top and bottom.
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(PITCH.x - 56, PITCH.y - 88, PITCH.w + 112, 78);
    ctx.fillRect(PITCH.x - 56, PITCH.y + PITCH.h + 10, PITCH.w + 112, 78);
    ctx.fillStyle = PALETTE.standRoof;
    ctx.fillRect(PITCH.x - 56, PITCH.y - 88, PITCH.w + 112, 8);
    ctx.fillRect(PITCH.x - 56, PITCH.y + PITCH.h + 80, PITCH.w + 112, 8);
    const excitement = world ? world.crowd : 0;
    for (const s of seats) {
      const bounce = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + s.ph)) * 7 * excitement : 0;
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(s.x, s.y - bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: shirt circle with a darker ring, shorts hint below.
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 5, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Face direction tick.
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 11, p.y + p.faceY * 11);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // The human's player wears a white ring and a small arrow.
    if (controlled === p) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.stroke();
      const bob = Math.sin(time * 5) * 3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30 + bob);
      ctx.lineTo(p.x - 7, p.y - 40 + bob);
      ctx.lineTo(p.x + 7, p.y - 40 + bob);
      ctx.closePath();
      ctx.fill();
    }
    // Tired players sag: a grey ring shows low stamina.
    if (p.stamina < PLAYER_LOW) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBall(ball) {
    const lift = ball.z * 0.55;
    // Shadow shrinks as the ball rises.
    const shR = Math.max(3, 8 - ball.z * 0.05);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 6, shR + 2, shR * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - lift;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Spinning patches so the ball reads at speed.
    ctx.fillStyle = PALETTE.ballPatch;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(ball.spin) * 4, by + Math.sin(ball.spin * 1.3) * 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - Math.cos(ball.spin * 0.7) * 4, by - Math.sin(ball.spin) * 3, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function clockText(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function drawScoreboard(world) {
    const w = 460;
    const x = (VIEW.width - w) / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.hud;
    roundRect(x, y, w, 52, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TEAMS.home.short + '  ' + world.score.home, x + 108, y + 27);
    ctx.fillText(world.score.away + '  ' + TEAMS.away.short, x + w - 108, y + 27);
    ctx.fillStyle = PALETTE.banner;
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText(clockText(world.clock), x + w / 2, y + 27);
    // The controlled player's stamina bar, under the clock.
    const ctrl = world.controlled;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + w / 2 - 52, y + 44, 104, 5);
    ctx.fillStyle = ctrl.stamina > 25 ? '#4ade80' : '#f87171';
    ctx.fillRect(x + w / 2 - 52, y + 44, 104 * (ctrl.stamina / 100), 5);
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

  function banner(text, sub) {
    const w = 560;
    const x = (VIEW.width - w) / 2;
    const y = 210;
    ctx.fillStyle = 'rgba(16,24,40,0.88)';
    roundRect(x, y, w, 96, 14);
    ctx.fill();
    ctx.fillStyle = PALETTE.banner;
    ctx.font = 'bold 44px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW.width / 2, y + 38);
    if (sub) {
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = '20px ' + FONT;
      ctx.fillText(sub, VIEW.width / 2, y + 74);
    }
  }

  function drawMessage(world) {
    if (world.messageTimer <= 0 || !world.message) return;
    ctx.fillStyle = 'rgba(16,24,40,0.75)';
    const w = 340;
    roundRect((VIEW.width - w) / 2, 76, w, 34, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 17px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(world.message, VIEW.width / 2, 94);
  }

  function drawControlsHint() {
    ctx.fillStyle = 'rgba(16,24,40,0.72)';
    roundRect(12, VIEW.height - 34, 560, 24, 8);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '14px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Move: WASD / Arrows   Sprint: Shift   Pass: Z or click   Shoot: X   Pause: P   Mute: M', 22, VIEW.height - 22);
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10,14,24,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('SUNSET CUP', VIEW.width / 2, 190);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText('SOCCER', VIEW.width / 2, 232);
    ctx.fillStyle = '#fde68a';
    ctx.font = '20px ' + FONT;
    ctx.fillText('Amber Foxes vs Teal Sharks — a two-minute match under the lights', VIEW.width / 2, 282);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '18px ' + FONT;
    ctx.fillText('WASD / Arrows to move · Shift to sprint · Z to pass · X to shoot', VIEW.width / 2, 330);
    ctx.fillText('Click the pitch to pass there — click inside the box to shoot', VIEW.width / 2, 358);
    ctx.fillText('First whistle in a moment — score more than the Sharks before the clock runs out.', VIEW.width / 2, 386);
    if (best > 0) {
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 19px ' + FONT;
      ctx.fillText('Best Foxes score: ' + best + ' goal' + (best === 1 ? '' : 's'), VIEW.width / 2, 424);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText('Press Enter or Space to kick off', VIEW.width / 2, 470);
    const pulse = 0.55 + 0.45 * Math.sin(time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, 520, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,14,24,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    banner('PAUSED', 'P to resume · R to restart the match');
  }

  function drawFullTime(world) {
    ctx.fillStyle = 'rgba(10,14,24,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const home = world.score.home;
    const away = world.score.away;
    const result = home > away ? 'FOXES WIN!' : home < away ? 'SHARKS WIN' : 'A DRAW';
    banner('FULL TIME', TEAMS.home.name + ' ' + home + ' – ' + away + ' ' + TEAMS.away.name + '   ·   ' + result);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '18px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Passes ' + world.stats.passes + ' · Shots ' + world.stats.shots + ' · Tackles ' + world.stats.steals, VIEW.width / 2, 340);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText('Press Enter for a rematch', VIEW.width / 2, 386);
  }

  function drawKickoffCountdown(world) {
    const n = Math.ceil(world.phaseTimer);
    banner('KICK OFF', 'Whistle in ' + n + '…');
  }

  return {
    fit,
    draw(world, screen, best) {
      time += 1 / 60;
      fit();
      // Sunset sky behind everything.
      const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
      sky.addColorStop(0, '#7c2d12');
      sky.addColorStop(0.45, '#b45309');
      sky.addColorStop(1, '#1f2937');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawStands(world);
      drawPitch();
      drawGoals();
      // Sort players by y so nearer feet draw over further ones.
      const ordered = [...world.players].sort((a, b) => a.y - b.y);
      for (const p of ordered) drawPlayer(p, world.controlled);
      drawBall(world.ball);
      drawScoreboard(world);
      drawMessage(world);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
        if (world.phase === PHASE_GOAL) {
          banner('GOAL!', world.lastGoal === 'home' ? 'The Foxes find the net — the crowd is on its feet!' : 'The Sharks strike. The Foxes kick off again.');
        } else if (world.phase === PHASE_KICKOFF) {
          drawKickoffCountdown(world);
        }
      }
      if (screen === SCREEN_TITLE) drawTitle(world, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawFullTime(world);
      if (screen === SCREEN_PLAY) drawControlsHint();
    },
  };
}

const PLAYER_LOW = 25;
