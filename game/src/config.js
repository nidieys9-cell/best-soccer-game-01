// Sunset Cup Soccer — every tuning number and colour in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

// The pitch rectangle, in logical pixels. The stands sit outside it.
export const PITCH = { x: 96, y: 96, w: 1088, h: 528 };
export const GOAL = { halfWidth: 62, depth: 30 };

/** Fixed simulation step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A full match lasts this many seconds of play. */
export const MATCH_SECONDS = 120;

export const BALL = {
  radius: 8,
  friction: 0.985, // per-step velocity retention while rolling (a pass at 520 travels ~580 px)
  stopSpeed: 6,
  trapRadius: 20, // a teammate this close to a slow ball traps it
  trapSpeed: 400,
  passSpeed: 520,
  shootSpeed: 780,
  maxSpeed: 950,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 285,
  accel: 1500,
  staminaMax: 100,
  sprintDrain: 26, // per second while sprinting
  staminaRegen: 15, // per second while not sprinting
  tiredBelow: 25, // under this, sprint does nothing
  kickCooldown: 0.45,
  stealTime: 0.9, // seconds a defender must stay glued to steal
};

export const TEAMS = {
  home: {
    name: 'Amber Foxes',
    short: 'FOX',
    shirt: '#f59e0b',
    shirtDark: '#b45309',
    shorts: '#7c2d12',
    socks: '#fbbf24',
    skin: ['#f1c27d', '#c68642', '#8d5524', '#ffdbac'],
  },
  away: {
    name: 'Teal Sharks',
    short: 'SHK',
    shirt: '#14b8a6',
    shirtDark: '#0f766e',
    shorts: '#134e4a',
    socks: '#5eead4',
    skin: ['#f1c27d', '#c68642', '#8d5524', '#ffdbac'],
  },
};

// Formation slots as fractions of the pitch (x: 0 = own goal, 1 = enemy goal).
// The home team attacks to the right; the away team is mirrored.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.24 },
  { role: 'DF', x: 0.24, y: 0.76 },
  { role: 'MF', x: 0.5, y: 0.38 },
  { role: 'FW', x: 0.68, y: 0.58 },
];

export const PALETTE = {
  grassA: '#3d9b4f',
  grassB: '#358a45',
  line: 'rgba(255,255,255,0.92)',
  stand: '#1f2937',
  standRoof: '#111827',
  crowdA: '#f8fafc',
  crowdB: '#fbbf24',
  crowdC: '#38bdf8',
  crowdD: '#f472b6',
  hud: '#101828',
  hudText: '#f8fafc',
  muted: '#94a3b8',
  ball: '#f8fafc',
  ballPatch: '#111827',
  banner: '#f59e0b',
  shadow: 'rgba(0,0,0,0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Best result kept between visits (this browser only). */
export const BEST_KEY = 'sunset-cup-soccer.best';
