/**
 * Explosion Calculation & Terrain Crater Resolution Module.
 * Applies distance-based falloff tiers:
 * - Direct hit (<= 22% of effectiveRadius): 100% damage
 * - Near explosion (<= 50% of effectiveRadius): 75% damage
 * - Medium distance (<= 78% of effectiveRadius): 50% damage
 * - Explosion edge (<= 100% of effectiveRadius): 20% damage
 * Also supports configurable per-shot damage caps and status effect application.
 */
import { WORLD_WIDTH, TANK_RADIUS } from './constants.js';
import { applyStatusEffect } from './statusEffects.js';

export const EXPLOSION_FALLOFF_TIERS = [
  { maxRatio: 0.24, multiplier: 1.0, label: 'DIRECT' },
  { maxRatio: 0.52, multiplier: 0.75, label: 'NEAR' },
  { maxRatio: 0.78, multiplier: 0.5, label: 'MID' },
  { maxRatio: 1.0, multiplier: 0.2, label: 'EDGE' },
];

export function computeDistanceFalloff(dist, effectiveRadius) {
  if (effectiveRadius <= 0) return dist <= TANK_RADIUS ? 1.0 : 0;
  const ratio = dist / effectiveRadius;
  if (ratio > 1.0) return 0;
  for (const tier of EXPLOSION_FALLOFF_TIERS) {
    if (ratio <= tier.maxRatio) return tier.multiplier;
  }
  return 0.2;
}

export function resolveExplosion(engine, params) {
  const {
    x,
    y,
    damage = 25,
    blastRadius = 35,
    craterRadius = 28,
    owner = null,
    weapon = null,
    shotContext = null,
    tag = null,
  } = params;

  const tDamage = weapon && weapon.terrainDamage !== undefined ? weapon.terrainDamage : craterRadius;
  if (tDamage > 0 && !weapon?.noTerrainDamage) {
    engine.terrain.carveCircle(x, y, tDamage);
  }

  const blastType = (weapon && weapon.blastType) || (weapon && weapon.behavior === 'nuke' ? 'nuke' : 'standard');
  engine.screenShake = Math.max(engine.screenShake || 0, Math.min(36, blastRadius * 0.26));
  if (engine.sound) engine.sound.playExplosion(blastRadius);

  if (weapon && weapon.hazardType && typeof engine.addHazardZone === 'function') {
    engine.addHazardZone({
      kind: weapon.hazardType,
      x,
      y,
      radius: Math.max(36, Math.round(blastRadius * 1.1)),
      damage: weapon.id === 'desert' ? 8 : weapon.hazardType === 'fire' ? 7 : 0,
      turnsLeft: Math.max(2, weapon.effectDuration || 2),
      owner,
      weapon,
    });
  }

  engine.effects.push({
    type: blastType === 'nuke' ? 'nuke' : 'explosion',
    blastType,
    x,
    y,
    radius: blastRadius,
    color: (weapon && weapon.color) || '#fb923c',
    life: blastType === 'nuke' ? 1.15 : 0.52,
    maxLife: blastType === 'nuke' ? 1.15 : 0.52,
  });

  const particleCount = blastType === 'nuke' ? 54 : Math.min(34, Math.max(10, Math.round(blastRadius * 0.58)));
  engine.spawnBurstParticles(x, y, (weapon && weapon.color) || '#fb923c', particleCount, blastType);

  const effectiveRadius = blastRadius + TANK_RADIUS * 0.75;
  const totalCap = weapon && weapon.totalDamageCap ? weapon.totalDamageCap : Infinity;

  for (const tank of engine.tanks) {
    if (!tank.alive) continue;
    if (weapon && weapon.noFriendlyFire && owner && tank.id !== owner.id && tank.team && tank.team === owner.team) {
      continue;
    }

    const dist = Math.hypot(tank.x - x, tank.y - y);
    if (dist > effectiveRadius) continue;

    const falloff = computeDistanceFalloff(dist, effectiveRadius);
    if (falloff <= 0) continue;

    let rawDmg = damage > 0 ? Math.max(1, Math.round(damage * falloff)) : 0;

    // Self-damage safety for Imploder-style attacks (cannot kill user above 1 HP)
    if (weapon && weapon.selfNonLethal && owner && tank.id === owner.id) {
      rawDmg = Math.min(Math.max(0, tank.hp - 1), Math.max(1, Math.round(tank.hp * 0.5)));
    }

    // Enforce configurable per-shot total damage cap per target
    if (shotContext && Number.isFinite(totalCap)) {
      const used = shotContext.damagePerTarget.get(tank.id) || 0;
      const allowance = Math.max(0, totalCap - used);
      rawDmg = Math.min(rawDmg, allowance);
      shotContext.damagePerTarget.set(tank.id, used + rawDmg);
    }

    if (rawDmg > 0) {
      engine.applyDamageToTank(tank, rawDmg, owner, tag, weapon);
    }

    // Apply special status effect if configured
    if (weapon && weapon.specialEffect && weapon.specialEffect !== 'NONE') {
      applyStatusEffect(tank, weapon.specialEffect, {
        duration: weapon.effectDuration,
        attacker: owner,
        pullX: x,
        pullY: y,
      });
    }

    // Distance-scaled knockback
    const kb = (weapon && (weapon.knockback || weapon.explosionPower)) || 0;
    if (kb > 0 && dist > 0.5 && !(weapon && weapon.noKnockback)) {
      const pushScale = weapon && weapon.knockback ? 0.14 : 0.04;
      const push = kb * falloff * pushScale;
      tank.x = Math.max(TANK_RADIUS, Math.min(WORLD_WIDTH - TANK_RADIUS, tank.x + ((tank.x - x) / dist) * push));
      tank.vy = Math.min(tank.vy, -Math.min(240, (kb * falloff) * 0.25));
    }
  }
}
