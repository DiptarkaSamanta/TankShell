/**
 * Status Effects System for TankShell.
 * Implements:
 * - FIRE: damage over 3 turns
 * - POISON: damage over 3 turns + reduces armor (increases incoming damage)
 * - FREEZE: prevents movement for 1 turn
 * - ELECTRIC: disables firing for 1 turn
 * - GRAVITY: pulls target toward a gravity anchor point
 * - CONFUSION: reverses / scrambles movement controls
 * - SHIELD: reduces incoming damage
 * - TELEPORT: relocates tank safely
 * - HOMING: projectile tracking flag
 * - STICKY: attached explosive waiting on fuse
 * - BLEED: small damage over multiple turns
 */

export const STATUS_TYPES = {
  FIRE: 'FIRE',
  POISON: 'POISON',
  FREEZE: 'FREEZE',
  ELECTRIC: 'ELECTRIC',
  GRAVITY: 'GRAVITY',
  CONFUSION: 'CONFUSION',
  SHIELD: 'SHIELD',
  TELEPORT: 'TELEPORT',
  HOMING: 'HOMING',
  STICKY: 'STICKY',
  BLEED: 'BLEED',
  MAGNET: 'MAGNET',
  SLOW: 'SLOW',
  JAM: 'JAM',
  MARKED: 'MARKED',
};

export const STATUS_DEFAULTS = {
  FIRE: { duration: 3, tickDamage: 8, color: '#f97316', label: 'BURN' },
  POISON: { duration: 3, tickDamage: 6, armorPenalty: 0.2, color: '#a3e635', label: 'POISON' },
  FREEZE: { duration: 1, tickDamage: 0, color: '#38bdf8', label: 'FROZEN' },
  ELECTRIC: { duration: 1, tickDamage: 4, color: '#fde047', label: 'STUNNED' },
  GRAVITY: { duration: 2, tickDamage: 4, color: '#c084fc', label: 'GRAV-PULL' },
  MAGNET: { duration: 2, tickDamage: 0, color: '#60a5fa', label: 'MAG-PULL' },
  SLOW: { duration: 2, tickDamage: 0, color: '#eab308', label: 'SLOWED' },
  JAM: { duration: 2, tickDamage: 0, color: '#818cf8', label: 'JAMMED' },
  MARKED: { duration: 2, tickDamage: 0, color: '#4ade80', label: 'MARKED' },
  CONFUSION: { duration: 2, tickDamage: 0, color: '#f472b6', label: 'CONFUSED' },
  SHIELD: { duration: 3, shieldAmount: 30, damageReduction: 0.25, color: '#22d3ee', label: 'SHIELDED' },
  BLEED: { duration: 3, tickDamage: 4, color: '#ef4444', label: 'BLEED' },
};

export function ensureTankStatusList(tank) {
  if (!Array.isArray(tank.statusEffects)) {
    tank.statusEffects = [];
  }
  return tank.statusEffects;
}

export function applyStatusEffect(tank, effectType, options = {}) {
  if (!tank || !tank.alive || !effectType) return null;
  const type = String(effectType).toUpperCase();
  if (type === STATUS_TYPES.TELEPORT || type === STATUS_TYPES.HOMING || type === STATUS_TYPES.STICKY) {
    return null;
  }

  const def = STATUS_DEFAULTS[type];
  if (!def) return null;

  if (type === STATUS_TYPES.CONFUSION && (tank.confusionImmuneTurns || 0) > 0 && !options.ignoreImmunity) {
    return null;
  }

  const list = ensureTankStatusList(tank);
  const duration = Math.max(1, Math.min(2, Number(options.duration ?? def.duration) || 1));
  const finalDuration = type === STATUS_TYPES.CONFUSION ? duration : Math.max(1, Number(options.duration ?? def.duration) || 1);
  const tickDamage = options.tickDamage ?? def.tickDamage ?? 0;

  if (type === STATUS_TYPES.SHIELD) {
    tank.shield = Math.min(80, (tank.shield || 0) + (options.shieldAmount ?? def.shieldAmount ?? 25));
  }

  const existing = list.find((s) => s.type === type);
  if (existing) {
    existing.turnsLeft = Math.max(existing.turnsLeft, finalDuration);
    existing.tickDamage = Math.max(existing.tickDamage || 0, tickDamage);
    if (options.pullX !== undefined) existing.pullX = options.pullX;
    if (options.pullY !== undefined) existing.pullY = options.pullY;
    return existing;
  }

  const entry = {
    type,
    turnsLeft: finalDuration,
    tickDamage,
    armorPenalty: options.armorPenalty ?? def.armorPenalty ?? 0,
    damageReduction: options.damageReduction ?? def.damageReduction ?? 0,
    pullX: options.pullX ?? null,
    pullY: options.pullY ?? null,
    attacker: options.attacker || null,
    color: def.color,
    label: def.label,
  };
  list.push(entry);
  return entry;
}

export function hasStatusEffect(tank, effectType) {
  if (!tank || !Array.isArray(tank.statusEffects)) return false;
  const type = String(effectType).toUpperCase();
  return tank.statusEffects.some((s) => s.type === type && s.turnsLeft > 0);
}

export function getArmorMultiplierFromStatuses(tank) {
  if (!tank || !Array.isArray(tank.statusEffects)) return 1.0;
  let mult = 1.0;
  for (const s of tank.statusEffects) {
    if (s.turnsLeft <= 0) continue;
    if (s.type === STATUS_TYPES.POISON) mult += s.armorPenalty || 0.2;
    if (s.type === STATUS_TYPES.SHIELD) mult -= s.damageReduction || 0.25;
    if (s.type === STATUS_TYPES.MARKED) mult += 0.25;
  }
  return Math.max(0.45, Math.min(1.6, mult));
}

export function consumeMarkedStatus(tank) {
  if (!tank || !Array.isArray(tank.statusEffects)) return false;
  const idx = tank.statusEffects.findIndex((s) => s.type === STATUS_TYPES.MARKED && s.turnsLeft > 0);
  if (idx !== -1) {
    tank.statusEffects.splice(idx, 1);
    return true;
  }
  return false;
}

export function getMovementControlSign(tank) {
  return hasStatusEffect(tank, STATUS_TYPES.CONFUSION) ? -1 : 1;
}

export function isMovementDisabled(tank) {
  return hasStatusEffect(tank, STATUS_TYPES.FREEZE);
}

export function isFiringDisabled(tank) {
  return hasStatusEffect(tank, STATUS_TYPES.ELECTRIC);
}

export function getMovementSpeedMultiplier(tank) {
  return hasStatusEffect(tank, STATUS_TYPES.SLOW) ? 0.45 : 1.0;
}

export function getAimDisruptionOffset(tank, rng = Math.random) {
  if (!hasStatusEffect(tank, STATUS_TYPES.JAM)) return 0;
  return (rng() - 0.5) * 14;
}

/**
 * Processes active status effects at the start of a tank's turn.
 */
export function processTurnStartStatuses(engine, tank) {
  if (!tank || !tank.alive || !Array.isArray(tank.statusEffects)) return;
  if ((tank.confusionImmuneTurns || 0) > 0 && !hasStatusEffect(tank, STATUS_TYPES.CONFUSION)) {
    tank.confusionImmuneTurns = Math.max(0, tank.confusionImmuneTurns - 1);
  }
  for (let i = tank.statusEffects.length - 1; i >= 0; i--) {
    const s = tank.statusEffects[i];
    if (s.turnsLeft <= 0) {
      tank.statusEffects.splice(i, 1);
      continue;
    }

    if (s.tickDamage > 0 && tank.alive) {
      engine.applyDamageToTank(tank, s.tickDamage, s.attacker, s.label);
    }

    if (s.type === STATUS_TYPES.FREEZE && engine.floatingTexts) {
      engine.floatingTexts.push({
        x: tank.x,
        y: tank.y - 40,
        text: 'FROZEN! NO MOVE',
        color: '#38bdf8',
        life: 1.5,
        maxLife: 1.5,
      });
    } else if (s.type === STATUS_TYPES.ELECTRIC && engine.floatingTexts) {
      engine.floatingTexts.push({
        x: tank.x,
        y: tank.y - 40,
        text: 'SHOCKED! NO FIRE',
        color: '#fde047',
        life: 1.5,
        maxLife: 1.5,
      });
    } else if (s.type === STATUS_TYPES.CONFUSION && engine.floatingTexts) {
      engine.floatingTexts.push({
        x: tank.x,
        y: tank.y - 40,
        text: 'CONFUSED!',
        color: '#f472b6',
        life: 1.3,
        maxLife: 1.3,
      });
    }

    if ((s.type === STATUS_TYPES.GRAVITY || s.type === STATUS_TYPES.MAGNET) && s.pullX !== null && tank.alive) {
      const dx = s.pullX - tank.x;
      tank.x = Math.max(24, Math.min(1576, tank.x + Math.sign(dx) * Math.min(55, Math.abs(dx) * 0.45)));
      if (engine.settleTankToGround) engine.settleTankToGround(tank, 0);
    }

    s.turnsLeft -= 1;
    if (s.turnsLeft <= 0) {
      if (s.type === STATUS_TYPES.CONFUSION) {
        tank.confusionImmuneTurns = 2; // Immunity period prevents indefinite confusion loops
      }
      tank.statusEffects.splice(i, 1);
    }
  }
}

/**
 * Safely relocates a tank across the map (Teleport / Relocator mechanics).
 */
export function teleportTankSafely(engine, tank, targetX, targetY) {
  if (!engine || !tank || !tank.alive) return;
  const x = Math.max(24, Math.min(1576, Math.round(targetX)));
  let airY = Math.max(30, Math.round(targetY) - 22);
  while (airY < 820 && engine.terrain && engine.terrain.isSolid(x, airY)) {
    airY -= 10;
    if (airY <= 30) break;
  }
  tank.x = x;
  tank.y = airY;
  tank.vy = 0;
  if (engine.settleTankToGround) engine.settleTankToGround(tank, 0);
}
