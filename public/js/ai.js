import { WORLD_WIDTH, WORLD_HEIGHT, GRAVITY, POWER_VELOCITY_SCALE, TANK_RADIUS } from './constants.js';
import { getWeaponById } from './weapons.js';

/**
 * Computes smart AI bot decisions (movement, weapon choice, angle & power)
 * using forward ballistic simulation against the live Terrain bitmap and wind.
 */
export function computeBotPlan(engine, botTank) {
  const enemies = engine.tanks.filter(
    (t) => t.alive && t.id !== botTank.id && (engine.mode !== 'teams' || t.team !== botTank.team)
  );
  if (enemies.length === 0) {
    return { moveDir: 0, moveDuration: 0, weaponId: 'shot', angle: 45, power: 55 };
  }

  // Pick nearest or lowest-HP enemy
  enemies.sort((a, b) => {
    const scoreA = Math.hypot(a.x - botTank.x, a.y - botTank.y) + a.hp * 3;
    const scoreB = Math.hypot(b.x - botTank.x, b.y - botTank.y) + b.hp * 3;
    return scoreA - scoreB;
  });
  const target = enemies[0];

  const dx = target.x - botTank.x;
  const dist = Math.hypot(dx, target.y - botTank.y);
  const facingRight = dx >= 0;

  // Check if a steep wall blocks direct trajectory
  const midX = (botTank.x + target.x) * 0.5;
  const midTopY = engine.terrain.getTopY(midX);
  const blockedByPeak = midTopY < Math.min(botTank.y, target.y) - 95;

  // Choose an intelligent weapon from bot's inventory
  const weaponId = pickBotWeapon(botTank, dist, blockedByPeak);
  const weapon = getWeaponById(weaponId);

  // Laser / Railgun / Chain Lightning / Straight weapons aim straight at target if clear
  if (
    weapon.behavior === 'laser' ||
    weapon.behavior === 'railgun' ||
    weapon.behavior === 'chain-lightning' ||
    weapon.behavior === 'straight'
  ) {
    const rawAngle = (Math.atan2(botTank.y - target.y, target.x - botTank.x) * 180) / Math.PI;
    const jitter = difficultyJitter(botTank.botDifficulty);
    return {
      moveDir: Math.random() < 0.35 ? (facingRight ? 1 : -1) : 0,
      moveDuration: 0.35,
      weaponId,
      angle: rawAngle + jitter.angle * 0.5,
      power: 85,
    };
  }

  // Simulate candidate shots to find the closest hit to target
  let best = { angle: facingRight ? 45 : 135, power: 68, error: Infinity };
  const angleCandidates = facingRight
    ? [18, 25, 32, 40, 48, 56, 65, 74, 81]
    : [162, 155, 148, 140, 132, 124, 115, 106, 99];
  const powerCandidates = [25, 35, 45, 55, 65, 75, 85, 95];

  for (const ang of angleCandidates) {
    for (const pwr of powerCandidates) {
      const err = simulateBallisticError(engine, botTank, target, weapon, ang, pwr);
      if (err < best.error) {
        best = { angle: ang, power: pwr, error: err };
      }
    }
  }

  // Local refinement around best candidate
  for (let dA = -5; dA <= 5; dA += 2.5) {
    for (let dP = -6; dP <= 6; dP += 2) {
      const ang = best.angle + dA;
      const pwr = Math.max(12, Math.min(100, best.power + dP));
      const err = simulateBallisticError(engine, botTank, target, weapon, ang, pwr);
      if (err < best.error) {
        best = { angle: ang, power: pwr, error: err };
      }
    }
  }

  const jitter = difficultyJitter(botTank.botDifficulty);
  const moveDir = Math.random() < 0.45 ? (Math.random() < 0.5 ? 1 : -1) : 0;

  return {
    moveDir,
    moveDuration: 0.25 + Math.random() * 0.45,
    weaponId,
    angle: best.angle + jitter.angle,
    power: Math.max(12, Math.min(100, best.power + jitter.power)),
  };
}

function pickBotWeapon(botTank, dist, blockedByPeak) {
  const excluded = new Set([
    'jumper',
    'triple-jumper',
    'portal-gun',
    'relocator',
    'builder',
    'construction',
    'wall',
    'fortress',
    'bulger',
    'heal-bomb',
    'small-potion',
    'medium-potion',
    'large-potion',
    'huge-potion',
    'imploder',
    'ultimate-imploder',
    'kamikaze',
    'sacrifice-blast',
  ]);
  const owned = [...botTank.inventory].filter((id) => !excluded.has(id));
  if (owned.length === 0) return 'shot';

  const preferred = [];
  if (blockedByPeak) {
    preferred.push(
      'laser-beam',
      'master-beam',
      'air-strike',
      'carpet-bomb',
      'orbital-laser',
      'meteor-shower',
      'fighter-jet',
      'heavy-jet',
      'payload',
      'lightning',
      'acid-rain',
      'acid-hail',
      '2012',
      'bolt',
      'tunneler',
      'mega-tunneler',
      'torpedoes',
      'creek',
      'bunker-buster',
      'digger',
      'railgun',
      'rain',
      '2x3d',
      '3x3d',
      'bee-hive',
      'killer-bees',
      'drones'
    );
  } else if (dist < 230) {
    preferred.push('shotgun', 'gatling-gun', 'flame', 'inferno', 'three-ball', 'heavy-shot', 'massive-shot', 'needles', 'grenade', 'sticky-bomb', 'roller', 'saw-blade', 'emp-blast', 'x-attack', 'o-attack');
  } else {
    preferred.push(
      'nuke',
      'meganuke',
      'cluster-nuke',
      '3d-bomb',
      'black-hole',
      'cosmic-hole',
      'homing-missile',
      'homing-rockets',
      'ping-flood',
      'grand-finale',
      'counter-3000',
      'x-attack',
      'o-attack',
      'shocker',
      'mini-pinger',
      'area-strike',
      'horizon',
      'double-splitter',
      'splitterchain',
      'breakermadness',
      'swarmer',
      'bounsplode',
      'seagull',
      'chain-lightning',
      'tornado',
      'five-ball',
      'twenty-five-ball',
      'sniper',
      'marksman',
      'spider',
      'turrets',
      'fireworks',
      'three-bounce'
    );
  }

  const availablePref = preferred.filter((id) => botTank.inventory.has(id));
  if (availablePref.length > 0 && Math.random() < 0.78) {
    return availablePref[Math.floor(Math.random() * Math.min(5, availablePref.length))];
  }
  return owned[Math.floor(Math.random() * owned.length)];
}

function simulateBallisticError(engine, shooter, target, weapon, angleDeg, power) {
  const rad = (angleDeg * Math.PI) / 180;
  const muzzle = TANK_RADIUS + 8;
  let x = shooter.x + Math.cos(rad) * muzzle;
  let y = shooter.y - Math.sin(rad) * muzzle;
  const speed = power * POWER_VELOCITY_SCALE * (weapon.speedScale || 1);
  let vx = Math.cos(rad) * speed;
  let vy = -Math.sin(rad) * speed;

  const gScale = weapon.gravityScale !== undefined ? weapon.gravityScale : 1;
  const wScale = weapon.windScale !== undefined ? weapon.windScale : 1;
  const drag = weapon.airDrag || 0;
  const dt = 0.04;
  let minDist = Infinity;

  for (let step = 0; step < 140; step++) {
    vx += engine.wind * wScale * dt;
    vy += GRAVITY * gScale * dt;
    if (drag > 0) {
      const damp = Math.max(0.5, 1 - drag * dt);
      vx *= damp;
      vy *= damp;
    }
    x += vx * dt;
    y += vy * dt;

    if (x < 0 || x >= WORLD_WIDTH || y > WORLD_HEIGHT) break;

    const d = Math.hypot(x - target.x, y - target.y);
    if (d < minDist) minDist = d;
    if (d <= TANK_RADIUS + 4) return 0;

    if (y >= 0 && engine.terrain.isSolid(x, y)) {
      // If flare/airstrike, horizontal closeness matters most
      if (weapon.behavior === 'flare') {
        return Math.abs(x - target.x) * 0.6;
      }
      if (weapon.behavior === 'tunneler') {
        return Math.max(0, d - 120);
      }
      return d;
    }
  }
  return minDist + 120;
}

function difficultyJitter(difficulty) {
  if (difficulty === 'hard') {
    return { angle: (Math.random() - 0.5) * 2.2, power: (Math.random() - 0.5) * 3.5 };
  }
  if (difficulty === 'easy') {
    return { angle: (Math.random() - 0.5) * 15, power: (Math.random() - 0.5) * 20 };
  }
  // medium
  return { angle: (Math.random() - 0.5) * 6.5, power: (Math.random() - 0.5) * 9 };
}
