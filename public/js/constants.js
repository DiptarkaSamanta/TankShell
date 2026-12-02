export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 900;
export const BEDROCK_HEIGHT = 34;
export const BEDROCK_Y = WORLD_HEIGHT - BEDROCK_HEIGHT;
export const MAX_PLAYERS = 8;

export const GRAVITY = 420; // px / s^2
export const POWER_VELOCITY_SCALE = 9.4; // launch speed at 100 power = 940 px/s
export const TANK_RADIUS = 17;
export const TANK_MOVE_SPEED = 130;
export const TANK_MAX_FUEL = 100;
export const FUEL_COST_PER_PX = 0.32;

export const PLAYER_COLORS = [
  { name: 'Cyan', primary: '#22d3ee', dark: '#0891b2', glow: 'rgba(34, 211, 238, 0.5)' },
  { name: 'Crimson', primary: '#fb7185', dark: '#e11d48', glow: 'rgba(251, 113, 133, 0.5)' },
  { name: 'Lime', primary: '#a3e635', dark: '#65a30d', glow: 'rgba(163, 230, 53, 0.5)' },
  { name: 'Amber', primary: '#fbbf24', dark: '#d97706', glow: 'rgba(251, 191, 36, 0.5)' },
  { name: 'Violet', primary: '#c084fc', dark: '#9333ea', glow: 'rgba(192, 132, 252, 0.5)' },
  { name: 'Magenta', primary: '#f472b6', dark: '#db2777', glow: 'rgba(244, 114, 182, 0.5)' },
  { name: 'Azure', primary: '#60a5fa', dark: '#2563eb', glow: 'rgba(96, 165, 250, 0.5)' },
  { name: 'Silver', primary: '#e2e8f0', dark: '#64748b', glow: 'rgba(226, 232, 240, 0.5)' },
];

export const TEAM_COLORS = {
  A: { name: 'Team Alpha', primary: '#38bdf8', dark: '#0284c7', glow: 'rgba(56, 189, 248, 0.5)' },
  B: { name: 'Team Bravo', primary: '#fb7185', dark: '#e11d48', glow: 'rgba(251, 113, 133, 0.5)' },
};

export const BOT_NAMES = [
  'Volt-AI',
  'ApexBot',
  'ShellCore',
  'MortarX',
  'NovaUnit',
  'IronSight',
  'PyroBot',
  'OmegaTank',
];

export const ARMOR_TIERS = {
  standard: { id: 'standard', name: 'Standard Hull', hpBonus: 0, shieldBonus: 0, dmgResist: 0, fuelBonus: 0 },
  heavy: { id: 'heavy', name: 'Heavy Armor', hpBonus: 25, shieldBonus: 40, dmgResist: 0.15, fuelBonus: -10 },
  advanced: { id: 'advanced', name: 'Advanced Titan', hpBonus: 50, shieldBonus: 65, dmgResist: 0.25, fuelBonus: 0 },
  recon: { id: 'recon', name: 'Agile Recon', hpBonus: 0, shieldBonus: 15, dmgResist: 0, fuelBonus: 35 },
};
