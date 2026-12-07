// Harbour Cup — pitch, teams and tuning constants. One place for every number
// the rest of the game reads, so a balance tweak never means hunting through files.
export const STEP = 1 / 60;

// Logical world: a 1280x720 stage. The pitch sits inside the stands.
export const STAGE = { width: 1280, height: 720 };
export const PITCH = { x: 96, y: 118, width: 1088, height: 484 };
export const GOAL = { mouth: 132, depth: 30 };

// A full match lasts this long in real seconds; the clock shows it as 90 minutes.
export const MATCH_SECONDS = 90;
export const MATCH_MINUTES = 90;

// Ball tuning.
export const BALL = {
  radius: 8,
  groundFriction: 0.4, // per-second damping while rolling on the grass
  airDrag: 0.12,
  gravity: 1500, // units / s^2 pulling a risen ball back down
  maxSpeed: 980,
  dribbleGap: 16, // how far ahead of its owner the ball sits while dribbling
  trapRadius: 22, // a slow ball this close to a player is trapped
};

// Player tuning.
export const PLAYER = {
  radius: 14,
  walkSpeed: 235,
  sprintSpeed: 315,
  accel: 1900,
  staminaMax: 100,
  sprintDrain: 26, // per second while sprinting
  staminaRegen: 13, // per second while not sprinting
  tiredSpeed: 0.78, // multiplier once stamina is spent
  tackleCooldown: 0.9, // seconds between steal attempts
  tackleRange: 30,
  passSpeed: 560,
  shootSpeed: 880,
  maxCharge: 0.6, // seconds of hold for a full-power shot
};

// The two sides. Coral (home, attacks right) against Teal (away, attacks left).
export const TEAMS = {
  home: {
    id: 'home',
    name: 'Coral Quay',
    short: 'COR',
    shirt: '#ff5a3c',
    trim: '#ffffff',
    shorts: '#123a5c',
    skin: ['#f2c89b', '#c98d5f', '#8a5a34', '#f7d7b0'],
    attackDir: 1,
  },
  away: {
    id: 'away',
    name: 'Teal Docks',
    short: 'TEA',
    shirt: '#0fb5a6',
    trim: '#123a5c',
    shorts: '#ffffff',
    skin: ['#f2c89b', '#c98d5f', '#8a5a34', '#f7d7b0'],
    attackDir: -1,
  },
};

// Kickoff formation, in fractions of the pitch (x from each team's own goal).
// Roles: GK, DF, DF, FW, FW.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.26 },
  { role: 'DF', x: 0.28, y: 0.74 },
  { role: 'FW', x: 0.48, y: 0.34 },
  { role: 'FW', x: 0.48, y: 0.66 },
];

export const PLAYER_NAMES = {
  home: ['Mara', 'Juno', 'Kip', 'Sana', 'Rafi'],
  away: ['Dara', 'Ivo', 'Nils', 'Pia', 'Omar'],
};

// Crowd colours for the stands around the pitch.
export const CROWD_COLOURS = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#c77dff', '#ffffff', '#8ac926'];
