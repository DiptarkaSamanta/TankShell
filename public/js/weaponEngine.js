/**
 * Weapon Attack Execution & Behavior Dispatcher.
 * Orchestrates firing, beam weapons, splitting, summoning, terrain manipulation,
 * sticky/bouncing/drilling transitions, and per-shot damage cap tracking.
 */
import { WORLD_WIDTH, WORLD_HEIGHT, TANK_RADIUS, POWER_VELOCITY_SCALE } from './constants.js';
import { STATUS_TYPES, applyStatusEffect, teleportTankSafely } from './statusEffects.js';

export class WeaponEngine {
  constructor(gameEngine) {
    this.engine = gameEngine;
  }

  createShotContext(weapon) {
    return {
      weaponId: weapon.id,
      damagePerTarget: new Map(),
    };
  }

  executeWeaponFire(tank, weapon, aimOffset = 0) {
    const engine = this.engine;
    const rad = ((tank.angle + aimOffset) * Math.PI) / 180;
    const muzzleDist = TANK_RADIUS + 12;
    const mx = tank.x + Math.cos(rad) * muzzleDist;
    const my = tank.y - Math.sin(rad) * muzzleDist;
    const baseSpeed = tank.power * POWER_VELOCITY_SCALE * (weapon.speedScale || 1);
    const shotContext = this.createShotContext(weapon);
    const rng = engine.rng || Math.random;

    // Instant beam classes (Laser, Great/Ultra/Master Beam, Railgun, Chain Lightning)
    if (weapon.behavior === 'laser' || weapon.behavior === 'railgun' || weapon.behavior === 'chain-lightning') {
      this.fireBeamWeapon(tank, weapon, mx, my, rad, shotContext);
      if (engine.sound) engine.sound.playAttackSound(weapon);
      return true;
    }

    // Immediate Imploder blasts (gravitational pull vortex ending in strong implosion)
    if (weapon.behavior === 'imploder' || weapon.behavior === 'ultimate-imploder') {
      const isUlt = weapon.behavior === 'ultimate-imploder';
      engine.blackHoles.push({
        x: tank.x,
        y: Math.max(80, tank.y - 24),
        life: isUlt ? 1.1 : 0.85,
        maxLife: isUlt ? 1.1 : 0.85,
        pullRadius: isUlt ? 420 : 300,
        pullStrength: isUlt ? 460 : 320,
        owner: tank,
        weapon,
        shotContext,
      });
      if (engine.sound) engine.sound.playAttackSound(weapon);
      return true;
    }

    // Timed rapid/burst streams (burst + multi-wave needler)
    if (weapon.behavior === 'needler' && (weapon.burstCount || 1) > 1) {
      const perWave = weapon.projectileCount || 2;
      const waves = weapon.burstCount || 6;
      const delay = weapon.fireDelay || 0.07;
      const spreadRadTotal = ((weapon.spreadDeg || 8) * Math.PI) / 180;
      const fireWave = () => {
        if (!tank.alive) return;
        const curRad = ((tank.angle + aimOffset) * Math.PI) / 180;
        const sx = tank.x + Math.cos(curRad) * muzzleDist;
        const sy = tank.y - Math.sin(curRad) * muzzleDist;
        for (let k = 0; k < perWave; k++) {
          const offset = perWave > 1 ? ((k / (perWave - 1)) - 0.5) * spreadRadTotal : 0;
          const a = curRad + offset;
          engine.spawnProjectile(tank, weapon, sx, sy, Math.cos(a) * baseSpeed, -Math.sin(a) * baseSpeed, {
            shotContext,
          });
        }
        if (engine.sound) engine.sound.playAttackSound(weapon);
      };
      fireWave();
      for (let w = 1; w < waves; w++) {
        engine.pendingActions.push({ timer: w * delay, action: fireWave });
      }
      return true;
    }

    if (weapon.behavior === 'burst') {
      const total = weapon.projectileCount || weapon.count || 5;
      const delay = weapon.fireDelay || 0.08;
      for (let i = 0; i < total; i++) {
        engine.pendingActions.push({
          timer: i * delay,
          action: () => {
            if (!tank.alive) return;
            const curRad = (tank.angle * Math.PI) / 180;
            const spreadRad = (((rng() - 0.5) * (weapon.spreadDeg || 6)) * Math.PI) / 180;
            const a = curRad + spreadRad;
            const sx = tank.x + Math.cos(a) * muzzleDist;
            const sy = tank.y - Math.sin(a) * muzzleDist;
            engine.spawnProjectile(tank, weapon, sx, sy, Math.cos(a) * baseSpeed, -Math.sin(a) * baseSpeed, {
              shotContext,
            });
            if (engine.sound) engine.sound.playAttackSound(weapon);
          },
        });
      }
      return true;
    }

    // V-formation spread (Mini-V, Flying-V)
    if (weapon.behavior === 'v-formation') {
      const count = weapon.projectileCount || 5;
      const spreadRadTotal = ((weapon.spreadDeg || 20) * Math.PI) / 180;
      const mid = (count - 1) / 2;
      for (let i = 0; i < count; i++) {
        const distFromCenter = Math.abs(i - mid);
        const offset = count > 1 ? ((i / (count - 1)) - 0.5) * spreadRadTotal : 0;
        const a = rad + offset;
        const spd = baseSpeed * (1 - distFromCenter * 0.055);
        engine.spawnProjectile(tank, weapon, mx, my, Math.cos(a) * spd, -Math.sin(a) * spd, { shotContext });
      }
      if (engine.sound) engine.sound.playAttackSound(weapon);
      return true;
    }

    // Simultaneous single or multi-spread trajectories
    const count = weapon.projectileCount || weapon.count || 1;
    const spreadRadTotal = ((weapon.spreadDeg || 0) * Math.PI) / 180;
    const linkId = weapon.behavior === 'static-link' ? `link-${engine.round}-${Math.floor(rng() * 1e9)}` : null;
    for (let i = 0; i < count; i++) {
      const offset = count > 1 ? ((i / (count - 1)) - 0.5) * spreadRadTotal : 0;
      const a = rad + offset;
      const speedJitter = weapon.id === 'shotgun' ? 0.9 + rng() * 0.2 : 1.0;
      const spd = baseSpeed * speedJitter;
      engine.spawnProjectile(tank, weapon, mx, my, Math.cos(a) * spd, -Math.sin(a) * spd, {
        shotContext,
        phaseOffset: i % 2 === 0 ? 0 : Math.PI,
        zigzagDir: i % 2 === 0 ? 1 : -1,
        polarity: i % 2 === 0 ? 1 : -1,
        linkGroup: linkId,
        color: weapon.behavior === 'yin-yang' ? (i % 2 === 0 ? '#f8fafc' : '#334155') : weapon.color,
      });
    }

    if (engine.sound) engine.sound.playAttackSound(weapon);
    return true;
  }

  fireBeamWeapon(owner, weapon, startX, startY, rad, shotContext) {
    const engine = this.engine;
    const dx = Math.cos(rad);
    const dy = -Math.sin(rad);
    let x = startX;
    let y = startY;
    let hit = false;
    const passThroughAll = weapon.behavior === 'laser' || weapon.noTerrainDamage;
    let terrainHitsLeft = weapon.behavior === 'railgun' ? 32 : 1;
    const struckTankIds = new Set();

    for (let step = 0; step < 2200; step += 4) {
      x += dx * 4;
      y += dy * 4;
      if (x < 0 || x >= WORLD_WIDTH || y < -200 || y >= WORLD_HEIGHT) break;

      const hitTank = engine.findTankCollision(x, y, owner.id, 0.2);
      if (hitTank && !struckTankIds.has(hitTank.id)) {
        struckTankIds.add(hitTank.id);
        hit = true;
        if (passThroughAll) {
          engine.detonate(x, y, weapon.damage, weapon.blastRadius, 0, owner, weapon, shotContext);
          continue;
        }
        break;
      }

      if (engine.terrain.isInBoundsSolid(x, y)) {
        if (passThroughAll) {
          continue; // Laser Beam family ignores terrain completely
        }
        if (weapon.behavior === 'railgun' && terrainHitsLeft > 0) {
          engine.terrain.carveCircle(x, y, 7);
          terrainHitsLeft--;
          continue;
        }
        hit = true;
        break;
      }
    }

    engine.effects.push({
      type: 'laser',
      x1: startX,
      y1: startY,
      x2: x,
      y2: y,
      width: 3 + (weapon.upgradeTier || 1) * 2.2,
      color: weapon.color,
      life: 0.52,
      maxLife: 0.52,
    });

    if (hit && !passThroughAll) {
      engine.detonate(x, y, weapon.damage, weapon.blastRadius, weapon.craterRadius, owner, weapon, shotContext);

      if (weapon.behavior === 'chain-lightning') {
        const hitSet = new Set();
        let prevX = x;
        let prevY = y;
        for (let jump = 0; jump < 3; jump++) {
          const nextTank = engine.tanks
            .filter((t) => t.alive && t.id !== owner.id && !hitSet.has(t.id))
            .sort((a, b) => Math.hypot(a.x - prevX, a.y - prevY) - Math.hypot(b.x - prevX, b.y - prevY))[0];
          if (!nextTank || Math.hypot(nextTank.x - prevX, nextTank.y - prevY) > 360) break;
          hitSet.add(nextTank.id);
          engine.effects.push({
            type: 'laser',
            x1: prevX,
            y1: prevY,
            x2: nextTank.x,
            y2: nextTank.y,
            width: 3.5,
            color: '#fde047',
            life: 0.44,
            maxLife: 0.44,
          });
          engine.applyDamageToTank(nextTank, Math.round(weapon.damage * (0.72 - jump * 0.14)), owner, 'ARC', weapon);
          prevX = nextTank.x;
          prevY = nextTank.y;
        }
      }
    }
  }

  handleProjectileImpact(p, index, hitTankDirectly, hitTank = null) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;

    // 1. Sticky Bomb sticks to tank or terrain before delayed detonation
    if (p.behavior === 'sticky' && !p.stuck) {
      p.stuck = true;
      p.fuseTimer = p.weapon.fuseTime || 1.4;
      if (hitTank) {
        p.stuckToTank = hitTank;
        p.stuckOffsetX = p.x - hitTank.x;
        p.stuckOffsetY = p.y - hitTank.y;
      }
      if (engine.sound) engine.sound.playBounce();
      return;
    }

    // 2. Bouncer, Shocker, Pinger, Teleporter, Disco & Leaping Frog bounces off terrain
    const canBounceBehavior =
      p.behavior === 'bouncer' ||
      p.behavior === 'spaz-bounce' ||
      p.behavior === 'shocker' ||
      p.behavior === 'pinger' ||
      p.behavior === 'teleporter' ||
      p.behavior === 'disco' ||
      p.behavior === 'yin-yang' ||
      p.behavior === 'wacky-cluster' ||
      p.behavior === 'seeker' ||
      p.behavior === 'frog';
    if (!hitTankDirectly && ((canBounceBehavior && p.bouncesLeft > 0) || p.behavior === 'grenade')) {
      if (canBounceBehavior) {
        p.bouncesLeft -= 1;
        if (p.weapon.explodeOnBounce || p.behavior === 'disco') {
          engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        }
      }
      if (p.behavior === 'frog') {
        const forward = p.vx >= 0 ? 1 : -1;
        p.vx = forward * Math.max(155, Math.abs(p.vx) * 0.9);
        p.vy = -Math.max(295, Math.abs(p.vy) * 0.78);
        p.y -= 6;
        p.bounceCooldown = 0.05;
        if (engine.sound) engine.sound.playBounce();
        return;
      }
      const rest = p.weapon.restitution || 0.74;
      const nx = (engine.terrain.isSolid(p.x - 3, p.y) ? 1 : 0) - (engine.terrain.isSolid(p.x + 3, p.y) ? 1 : 0);
      const ny = (engine.terrain.isSolid(p.x, p.y - 3) ? 1 : 0) - (engine.terrain.isSolid(p.x, p.y + 3) ? 1 : 0);
      const len = Math.hypot(nx, ny);
      if (len > 0) {
        const ux = nx / len;
        const uy = ny / len;
        const dot = p.vx * ux + p.vy * uy;
        p.vx = (p.vx - 2 * dot * ux) * rest;
        p.vy = (p.vy - 2 * dot * uy) * rest;
        p.x += ux * 4;
        p.y += uy * 4;
      } else {
        p.vy = -Math.abs(p.vy) * rest;
        p.vx *= 0.85;
        p.y -= 4;
      }
      p.bounceCooldown = 0.045;
      if (engine.sound) engine.sound.playBounce();
      return;
    }

    // 3. Rollers, Rip Saws, Train & Hoverers transition along surface
    if (!hitTankDirectly && (p.behavior === 'roller' || p.behavior === 'ripsaw' || p.behavior === 'dual-roller' || p.behavior === 'train')) {
      p.rolling = true;
      p.rollTimer = p.weapon.rollTime || 2.5;
      const forwardDir = p.vx >= 0 ? 1 : -1;
      p.rollDir = p.weapon.rollDirection === 'backward' ? -forwardDir : forwardDir;
      p.y -= 4;
      return;
    }
    if (!hitTankDirectly && p.behavior === 'hover') {
      p.hovering = true;
      p.rollTimer = p.weapon.rollTime || 2.4;
      p.rollDir = p.vx >= 0 ? 1 : -1;
      p.y -= 10;
      return;
    }

    // 4. Tunneler / Digger / Torpedo / Mole enters subterranean bore mode
    if (!hitTankDirectly && (p.behavior === 'tunneler' || p.behavior === 'digger' || p.behavior === 'torpedo' || p.behavior === 'mole')) {
      p.drilling = true;
      if (p.behavior === 'mole') {
        p.moleMode = true;
      } else if (p.behavior === 'digger') {
        p.vx *= 0.25;
        p.vy = Math.max(180, Math.abs(p.vy));
      }
      return;
    }

    // 5. Terrain Builders (Builder, Mega Builder, Construction, Wall, Fortress, Bulger)
    if (p.behavior === 'builder') {
      const r = p.weapon.buildRadius || 42;
      if (p.weapon.buildMode === 'wall') {
        engine.terrain.addWallRect(p.x, p.y, 18, 95);
      } else if (p.weapon.buildMode === 'mega-mound') {
        engine.terrain.addCircle(p.x - 22, p.y, Math.round(r * 0.78));
        engine.terrain.addCircle(p.x + 22, p.y, Math.round(r * 0.78));
        engine.terrain.addCircle(p.x, p.y - 12, Math.round(r * 0.72));
      } else if (p.weapon.buildMode === 'construction') {
        engine.terrain.addWallRect(p.x - 26, p.y, 16, 62);
        engine.terrain.addWallRect(p.x + 26, p.y, 16, 62);
        engine.terrain.addWallRect(p.x, p.y - 6, 48, 34);
      } else if (p.weapon.buildMode === 'fortress') {
        engine.terrain.addWallRect(p.x - 42, p.y, 16, 85);
        engine.terrain.addWallRect(p.x + 42, p.y, 16, 85);
        engine.terrain.addCircle(p.x, p.y + 8, 42);
      } else {
        engine.terrain.addCircle(p.x, p.y, r);
      }
      for (const tank of engine.tanks) {
        if (tank.alive) engine.settleTankToGround(tank, 0);
      }
      if (p.damage > 0) {
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, 0, p.owner, p.weapon, p.shotContext);
      }
      engine.spawnBurstParticles(p.x, p.y, p.color, 18);
      if (engine.sound) engine.sound.playBounce();
      engine.projectiles.splice(index, 1);
      return;
    }

    // 6. Terrain Shapers (Funnel, Flattener, Sinkhole)
    if (p.behavior === 'terrain-shape' || p.behavior === 'sinkhole') {
      if (p.weapon.buildMode === 'flatten') {
        engine.terrain.flattenTerrainBand(p.x, p.y, p.weapon.buildRadius || 130);
      } else if (p.weapon.buildMode === 'funnel') {
        engine.terrain.carveFunnelTrap(p.x, p.y, p.weapon.buildRadius || 72, 95);
      } else if (p.behavior === 'sinkhole') {
        engine.terrain.carveFunnelTrap(p.x, p.y, 44, p.craterRadius || 78);
      }
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      for (const tank of engine.tanks) {
        if (tank.alive) engine.settleTankToGround(tank, 0);
      }
      engine.projectiles.splice(index, 1);
      return;
    }

    // 7. Teleporters (Jumper, Triple-Jumper, Portal Gun, Relocator)
    if (p.behavior === 'teleporter' || p.behavior === 'portal-gun') {
      if (p.behavior === 'portal-gun') {
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      }
      if (p.owner.alive) {
        engine.spawnBurstParticles(p.owner.x, p.owner.y, p.color, 22);
        teleportTankSafely(engine, p.owner, p.x, p.y);
        engine.spawnBurstParticles(p.owner.x, p.owner.y, p.color, 28);
        if (engine.sound) engine.sound.playPickup();
      }
      engine.projectiles.splice(index, 1);
      return;
    }

    // 8. Summoners (Minions, Bees, Spiders, Drones, Turrets)
    if (p.behavior === 'summon') {
      this.triggerSummon(p);
      engine.projectiles.splice(index, 1);
      return;
    }

    // 9. Breaker & Napalm upward bursts
    if ((p.behavior === 'breaker' && p.splitDepthLeft > 0) || p.behavior === 'napalm') {
      this.triggerBreaker(p);
      engine.detonate(p.x, p.y, Math.round(p.damage * 0.6), p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }

    // 10. Sky Flares, Rain, 3D-Bombs, Fighter Jets & Orbital Lasers
    if (p.behavior === 'flare' || p.behavior === 'rain' || p.behavior === '3d-bomb') {
      this.triggerFlareStrike(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'jet-strike') {
      this.triggerJetStrike(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'orbital-laser') {
      engine.effects.push({
        type: 'laser',
        x1: p.x,
        y1: 0,
        x2: p.x,
        y2: p.y,
        width: 8,
        color: '#38bdf8',
        life: 0.65,
        maxLife: 0.65,
      });
      if (engine.sound) engine.sound.playLaser();
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }

    // 11. Geometric X / O & Horizon / Quake / Vortex / Tornado / EMP / Shocker / Heal / Sprouter
    if (p.behavior === 'x-attack') {
      this.triggerXAttack(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'o-attack') {
      this.triggerOAttack(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'olympic-ringer') {
      this.triggerOlympicRinger(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'counter') {
      this.triggerCounter(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'disco') {
      this.triggerDisco(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'static-link') {
      const peer = engine.projectiles.find((other) => other !== p && other.linkGroup && other.linkGroup === p.linkGroup);
      if (peer) {
        engine.effects.push({
          type: 'laser',
          x1: p.x,
          y1: p.y,
          x2: peer.x,
          y2: peer.y,
          width: 4,
          color: '#22d3ee',
          life: 0.45,
          maxLife: 0.45,
        });
      }
      if (engine.sound) engine.sound.playElectric();
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'yin-yang') {
      if (p.polarity < 0) {
        for (const t of engine.tanks) {
          if (!t.alive) continue;
          const dx = p.x - t.x;
          const d = Math.hypot(dx, p.y - t.y);
          if (d > 10 && d < p.blastRadius * 2.2) {
            t.x = Math.max(TANK_RADIUS, Math.min(WORLD_WIDTH - TANK_RADIUS, t.x + (dx / d) * 34));
          }
        }
      }
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'sword') {
      engine.effects.push({
        type: 'laser',
        x1: p.x - 42,
        y1: p.y - 34,
        x2: p.x + 42,
        y2: p.y + 34,
        width: 6,
        color: '#f8fafc',
        life: 0.38,
        maxLife: 0.38,
      });
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'horizon') {
      this.triggerHorizon(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'earthquake') {
      this.triggerEarthquake(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'sprouter') {
      const r = p.weapon.buildRadius || 26;
      engine.terrain.addCircle(p.x, p.y - 10, r);
      engine.terrain.addCircle(p.x, p.y - 34, Math.round(r * 0.72));
      for (const tank of engine.tanks) {
        if (tank.alive) engine.settleTankToGround(tank, 0);
      }
      if (engine.sound) engine.sound.playSplit();
      const spores = p.weapon.childCount || (p.weapon.id === 'palm' ? 6 : 4);
      for (let k = 0; k < spores; k++) {
        const a = -Math.PI * 0.85 + (k / Math.max(1, spores - 1)) * Math.PI * 0.7;
        const spd = 210 + (k % 2) * 55;
        engine.spawnProjectile(p.owner, p.weapon, p.x, p.y - 36, Math.cos(a) * spd, Math.sin(a) * spd, {
          behavior: 'standard',
          isChild: true,
          color: p.color,
          shotContext: p.shotContext,
        });
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'volcano') {
      this.triggerVolcano(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'satellite') {
      this.triggerSatellite(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'ufo') {
      this.triggerUfo(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'god-rays') {
      this.triggerGodRays(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'portal-pair') {
      this.triggerPortalPair(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'beacon') {
      if (p.damage > 0) {
        engine.detonate(p.x, p.y, p.damage, Math.round(p.blastRadius * 0.55), p.craterRadius, p.owner, p.weapon, p.shotContext);
      } else {
        engine.spawnBurstParticles(p.x, p.y, '#fbbf24', 18, 'electric');
      }
      if (typeof engine.addHazardZone === 'function') {
        engine.addHazardZone({
          kind: 'beacon',
          x: p.x,
          y: p.y,
          radius: p.blastRadius || 110,
          turnsLeft: 4,
          ownerId: p.ownerId,
          owner: p.owner,
          weapon: p.weapon,
        });
      }
      for (const tank of engine.tanks) {
        if (!tank.alive || tank.id === p.ownerId) continue;
        if (Math.hypot(tank.x - p.x, tank.y - p.y) <= (p.blastRadius || 110) + TANK_RADIUS) {
          applyStatusEffect(tank, STATUS_TYPES.MARKED, { duration: 2, attacker: p.owner });
          engine.floatingTexts.push({ x: tank.x, y: tank.y - 38, text: 'BEACON MARKED!', color: '#fbbf24', life: 1.5, maxLife: 1.5 });
        }
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'aura') {
      const auraTurns = p.weapon.auraTurns || 3;
      const totalHeal = p.weapon.auraHealTotal || 15;
      const healPerTurn = Math.max(4, Math.round(totalHeal / auraTurns));
      engine.effects.push({ type: 'explosion', blastType: 'heal', x: p.x, y: p.y, radius: p.blastRadius, color: '#4ade80', life: 0.7, maxLife: 0.7 });
      if (engine.sound) engine.sound.playPickup();
      if (typeof engine.addHazardZone === 'function') {
        engine.addHazardZone({
          kind: 'aura',
          x: p.x,
          y: p.y,
          radius: p.blastRadius || 84,
          turnsLeft: auraTurns,
          healPerTurn,
          ownerId: p.ownerId,
          owner: p.owner,
          weapon: p.weapon,
        });
      }
      for (const tank of engine.tanks) {
        if (!tank.alive) continue;
        if (Math.hypot(tank.x - p.x, tank.y - p.y) <= (p.blastRadius || 84) + TANK_RADIUS) {
          const actual = Math.min(healPerTurn, Math.max(0, tank.maxHp - tank.hp));
          tank.hp = Math.min(tank.maxHp, tank.hp + healPerTurn);
          if (actual > 0) {
            engine.floatingTexts.push({ x: tank.x, y: tank.y - 34, text: `+${actual} HP AURA`, color: '#4ade80', life: 1.4, maxLife: 1.4 });
          }
        }
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'censor') {
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      if (typeof engine.addHazardZone === 'function') {
        engine.addHazardZone({
          kind: 'censor',
          x: hitTank ? hitTank.x : p.x,
          y: hitTank ? hitTank.y - 6 : p.y - 16,
          radius: 46,
          text: p.weapon.censorText || 'CENSORED',
          targetTankId: hitTank ? hitTank.id : null,
          turnsLeft: p.weapon.effectDuration || 2,
          ownerId: p.ownerId,
          owner: p.owner,
          weapon: p.weapon,
        });
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'confuser') {
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'shocker') {
      if (engine.sound) engine.sound.playElectric();
      const targets = engine.tanks
        .filter((t) => t.alive && t.id !== p.ownerId && Math.hypot(t.x - p.x, t.y - p.y) <= 260)
        .slice(0, 2);
      for (const t of targets) {
        engine.effects.push({
          type: 'laser',
          x1: p.x,
          y1: p.y,
          x2: t.x,
          y2: t.y,
          width: 4,
          color: '#38bdf8',
          life: 0.42,
          maxLife: 0.42,
        });
        engine.applyDamageToTank(t, 12, p.owner, 'SHOCK', p.weapon);
      }
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'emp') {
      for (const tank of engine.tanks) {
        if (!tank.alive) continue;
        if (Math.hypot(tank.x - p.x, tank.y - p.y) <= p.blastRadius + TANK_RADIUS) {
          tank.shield = 0;
          tank.fuel = Math.max(0, Math.round(tank.fuel * 0.4));
          engine.floatingTexts.push({ x: tank.x, y: tank.y - 38, text: 'EMP DRAIN!', color: '#818cf8', life: 1.5, maxLife: 1.5 });
        }
      }
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'tornado') {
      for (const tank of engine.tanks) {
        if (!tank.alive) continue;
        const d = Math.hypot(tank.x - p.x, tank.y - p.y);
        if (d <= p.blastRadius + TANK_RADIUS) {
          tank.vy = -340;
          tank.y -= 10;
          tank.x = Math.max(TANK_RADIUS, Math.min(WORLD_WIDTH - TANK_RADIUS, tank.x + (tank.x >= p.x ? 55 : -55)));
        }
      }
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'heal') {
      const healAmt = p.weapon.healAmount || 32;
      const shdAmt = p.weapon.shieldAmount || 0;
      engine.effects.push({ type: 'explosion', blastType: 'heal', x: p.x, y: p.y, radius: p.blastRadius, color: '#4ade80', life: 0.55, maxLife: 0.55 });
      if (engine.sound) engine.sound.playPickup();
      for (const tank of engine.tanks) {
        if (!tank.alive) continue;
        if (Math.hypot(tank.x - p.x, tank.y - p.y) <= p.blastRadius + TANK_RADIUS) {
          tank.hp = Math.min(tank.maxHp, tank.hp + healAmt);
          if (shdAmt > 0) tank.shield = Math.min(80, tank.shield + shdAmt);
          engine.floatingTexts.push({ x: tank.x, y: tank.y - 34, text: `+${healAmt} HP`, color: '#4ade80', life: 1.5, maxLife: 1.5 });
        }
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'mine') {
      if (hitTankDirectly) {
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext, 'MINE');
      } else if (typeof engine.addMine === 'function') {
        engine.addMine({
          x: p.x,
          y: p.y - 4,
          ownerId: p.ownerId,
          owner: p.owner,
          weapon: p.weapon,
          shotContext: p.shotContext,
          damage: p.damage,
          blastRadius: p.blastRadius,
          craterRadius: p.craterRadius,
          triggerRadius: 28,
          armTimer: 0.45,
          ageTurns: 0,
        });
        if (engine.sound) engine.sound.playBounce();
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'magnet') {
      engine.blackHoles.push({
        x: p.x,
        y: Math.max(90, p.y - 26),
        life: 1.65,
        maxLife: 1.65,
        isMagnet: true,
        owner: p.owner,
        weapon: p.weapon,
        shotContext: p.shotContext,
      });
      if (engine.sound) engine.sound.playElectric();
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'radar') {
      this.triggerRadarRecon(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'displace') {
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      const r = engine.rng || Math.random;
      for (const t of engine.tanks) {
        if (!t.alive) continue;
        if (Math.hypot(t.x - p.x, t.y - p.y) <= p.blastRadius + TANK_RADIUS) {
          const newX = Math.max(40, Math.min(WORLD_WIDTH - 40, t.x + (r() < 0.5 ? -1 : 1) * (110 + r() * 110)));
          teleportTankSafely(engine, t, newX, p.y - 30);
        }
      }
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'jackpot') {
      this.triggerJackpot(p);
      engine.projectiles.splice(index, 1);
      return;
    }
    if (p.behavior === 'cosmic-hole' || p.behavior === 'blackhole') {
      const isCosmic = p.behavior === 'cosmic-hole';
      engine.blackHoles.push({
        x: p.x,
        y: Math.max(90, p.y - 24),
        life: isCosmic ? 1.85 : 1.5,
        maxLife: isCosmic ? 1.85 : 1.5,
        pullRadius: isCosmic ? 380 : 260,
        pullStrength: isCosmic ? 380 : 280,
        owner: p.owner,
        weapon: p.weapon,
        shotContext: p.shotContext,
      });
      engine.projectiles.splice(index, 1);
      return;
    }

    // Default impact detonation (applying optional distance-scaled Sniper bonus)
    let dmg = p.damage;
    if (p.weapon.distanceDamageScale && hitTank) {
      const dist = Math.hypot(hitTank.x - p.owner.x, hitTank.y - p.owner.y);
      dmg = Math.round(dmg * Math.min(1.55, 0.85 + dist / 1400));
    }
    engine.detonate(p.x, p.y, dmg, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
    engine.projectiles.splice(index, 1);
  }

  triggerSummon(p) {
    const engine = this.engine;
    const kind = p.weapon.summonType || 'minion';
    const count = p.weapon.summonCount || 3;
    if (engine.sound) engine.sound.playSplit();

    if (
      kind === 'minion' ||
      kind === 'spider' ||
      kind === 'kitten' ||
      kind === 'cat' ||
      kind === 'super-cat' ||
      kind === 'cats-and-dogs' ||
      kind === 'chicken' ||
      kind === 'traveler' ||
      kind === 'scavenger' ||
      kind === 'ghoul'
    ) {
      const nearestEnemy = engine.tanks
        .filter((t) => t.alive && t.id !== p.ownerId)
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      const baseDir = nearestEnemy ? (nearestEnemy.x >= p.x ? 1 : -1) : 1;
      for (let i = 0; i < count; i++) {
        const isDogLeg = kind === 'cats-and-dogs' && i % 2 === 1;
        const dir = count === 1 ? baseDir : i % 2 === 0 ? baseDir : -baseDir;
        const beh = kind === 'cat' || kind === 'super-cat' || (kind === 'cats-and-dogs' && !isDogLeg) || kind === 'chicken'
          ? 'frog'
          : kind === 'ghoul'
          ? 'ghost'
          : 'roller';
        const spdX = kind === 'super-cat' ? 230 : isDogLeg ? 245 : 190;
        const spdY = beh === 'frog' ? -260 - i * 25 : -45;
        engine.spawnProjectile(p.owner, p.weapon, p.x + dir * (6 + i * 3), p.y - 8, dir * spdX, spdY, {
          behavior: beh,
          rolling: beh === 'roller',
          rollDir: dir,
          rollTimer: 2.0 + i * 0.25,
          bouncesLeft: beh === 'frog' ? 2 : 0,
          ghostRemaining: kind === 'ghoul' ? 110 : 0,
          summonKind: kind,
          isChild: true,
          shotContext: p.shotContext,
        });
      }
      return;
    }

    if (kind === 'bee') {
      for (let i = 0; i < count; i++) {
        const a = -Math.PI + (i / Math.max(1, count - 1)) * Math.PI;
        engine.spawnProjectile(p.owner, p.weapon, p.x, p.y - 10, Math.cos(a) * 180, Math.sin(a) * 180, {
          behavior: 'homing',
          summonKind: 'bee',
          isChild: true,
          shotContext: p.shotContext,
        });
      }
      return;
    }

    if (kind === 'drone' || kind === 'heavy-drone' || kind === 'mage' || kind === 'turret') {
      const isSkyDrone = kind === 'drone' || kind === 'heavy-drone';
      for (let i = 0; i < count; i++) {
        engine.pendingActions.push({
          timer: 0.14 + i * 0.16,
          action: () => {
            const target = engine.tanks
              .filter((t) => t.alive && t.id !== p.ownerId)
              .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
            const tx = target ? target.x : p.x + (i % 2 === 0 ? 140 : -140);
            const sx = isSkyDrone ? Math.max(20, Math.min(WORLD_WIDTH - 20, tx + (i - count / 2) * 35)) : p.x;
            const sy = isSkyDrone ? 30 : Math.max(40, p.y - 14);
            const vx = isSkyDrone ? 0 : (tx - sx) * 1.1;
            const vy = isSkyDrone ? 420 : -360;
            engine.spawnProjectile(p.owner, p.weapon, sx, sy, vx, vy, {
              behavior: 'standard',
              summonKind: kind,
              isChild: true,
              shotContext: p.shotContext,
            });
          },
        });
      }
    }
  }

  triggerSplitter(p, isClusterNuke = false) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    engine.spawnBurstParticles(p.x, p.y, p.color, 10);
    const nextDepth = p.splitDepthLeft - 1;
    const count = p.weapon.childCount || 3;
    const baseAngle = Math.atan2(p.vy, p.vx);
    const speed = Math.hypot(p.vx, p.vy);
    for (let i = 0; i < count; i++) {
      const offset = count > 1 ? ((i / (count - 1)) - 0.5) * 0.56 : 0;
      const a = baseAngle + offset;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, Math.cos(a) * speed, Math.sin(a) * speed, {
        splitDepthLeft: nextDepth,
        behavior: nextDepth > 0 ? 'splitter' : isClusterNuke ? 'nuke' : 'standard',
        isChild: true,
        shotContext: p.shotContext,
      });
    }
  }

  triggerFountain(p) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 8;
    for (let i = 0; i < count; i++) {
      const vx = ((i / Math.max(1, count - 1)) - 0.5) * 320;
      const vy = -260 - rng() * 140;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, vx, vy, {
        behavior: 'standard',
        isChild: true,
        shotContext: p.shotContext,
      });
    }
  }

  triggerFlower(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 8;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, Math.cos(a) * 250, Math.sin(a) * 250, {
        behavior: 'standard',
        isChild: true,
        shotContext: p.shotContext,
      });
    }
  }

  triggerFireworks(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const palette = ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#4ade80'];
    const count = p.weapon.childCount || 9;
    const isPyro = p.behavior === 'pyrotechnics';
    engine.spawnBurstParticles(p.x, p.y, '#f472b6', 32);
    for (let i = 0; i < count; i++) {
      const a = -Math.PI + (i / Math.max(1, count - 1)) * Math.PI;
      const spd = 210 + (i % 2) * 85;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, Math.cos(a) * spd, Math.sin(a) * spd, {
        behavior: isPyro && !p.isChild ? 'breaker' : 'standard',
        splitDepthLeft: isPyro && !p.isChild ? 1 : 0,
        color: palette[i % palette.length],
        isChild: true,
        shotContext: p.shotContext,
      });
    }
  }

  triggerOrbitals(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 2;
    engine.spawnBurstParticles(p.x, p.y, p.color, 18);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = count >= 4 ? 54 : 42;
      engine.spawnProjectile(
        p.owner,
        p.weapon,
        p.x + Math.cos(angle) * radius,
        p.y + Math.sin(angle) * radius,
        p.vx,
        p.vy,
        {
          behavior: 'orbit',
          isChild: true,
          orbitCenterX: p.x,
          orbitCenterY: p.y,
          orbitRadius: radius,
          orbitAngle: angle,
          orbitDir: i % 2 === 0 ? 1 : -1,
          orbitTimer: 0.72 + (i % 2) * 0.16,
          color: i % 2 === 0 ? '#f8fafc' : '#94a3b8',
          shotContext: p.shotContext,
        }
      );
    }
  }

  triggerCounter(p) {
    const engine = this.engine;
    const stages = p.weapon.stageCount || 2;
    const stepDelay = p.weapon.stageDelay || 0.4;
    for (let s = 0; s < stages; s++) {
      engine.pendingActions.push({
        timer: s * stepDelay,
        action: () => {
          const r = Math.round(p.blastRadius * (0.78 + s * 0.14));
          engine.detonate(p.x, p.y, p.damage, r, Math.round(p.craterRadius * 0.8), p.owner, p.weapon, p.shotContext);
        },
      });
    }
  }

  triggerDisco(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const palette = ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#4ade80'];
    const rays = p.weapon.childCount || 8;
    engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2;
      engine.effects.push({
        type: 'laser',
        x1: p.x,
        y1: p.y,
        x2: p.x + Math.cos(a) * 110,
        y2: p.y + Math.sin(a) * 110,
        width: 3,
        color: palette[i % palette.length],
        life: 0.36,
        maxLife: 0.36,
      });
    }
  }

  triggerJackpot(p) {
    const engine = this.engine;
    const r = engine.rng || Math.random;
    const stages = p.weapon.stageCount || 3;
    const delay = p.weapon.stageDelay || 0.34;
    const palette = ['#facc15', '#f43f5e', '#38bdf8', '#4ade80'];
    for (let s = 0; s < stages; s++) {
      const rx = Math.max(24, Math.min(WORLD_WIDTH - 24, p.x + (r() - 0.5) * 160));
      const ry = Math.max(24, engine.terrain.findSurfaceY(rx, Math.max(0, p.y - 90)));
      engine.pendingActions.push({
        timer: s * delay,
        action: () => {
          engine.detonate(rx, ry, p.damage, p.blastRadius, p.craterRadius, p.owner, { ...p.weapon, color: palette[s % palette.length] }, p.shotContext, 'JACKPOT');
        },
      });
    }
  }

  triggerRadarRecon(p) {
    const engine = this.engine;
    const mode = p.weapon.reconMode || 'radar';
    engine.effects.push({
      type: 'explosion',
      blastType: 'shockwave',
      x: p.x,
      y: p.y,
      radius: p.blastRadius,
      color: '#22c55e',
      life: 0.75,
      maxLife: 0.75,
    });
    if (engine.sound) engine.sound.playPickup();
    for (const t of engine.tanks) {
      if (!t.alive || t.id === p.ownerId) continue;
      const dist = Math.round(Math.hypot(t.x - p.owner.x, t.y - p.owner.y));
      const tag =
        mode === 'sonar'
          ? `SONAR ${dist}m`
          : mode === 'lidar'
          ? `ELEV ${Math.round(WORLD_HEIGHT - t.y)}m`
          : `DETECTED ${dist}m`;
      engine.floatingTexts.push({ x: t.x, y: t.y - 42, text: tag, color: '#4ade80', life: 2.0, maxLife: 2.0 });
    }
    if (mode === 'sonar' && engine.mines && engine.mines.length > 0) {
      for (const m of engine.mines) {
        engine.floatingTexts.push({ x: m.x, y: m.y - 26, text: 'MINE!', color: '#ef4444', life: 2.0, maxLife: 2.0 });
      }
    }
  }

  triggerOlympicRinger(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const ringOffsets = [-56, 0, 56];
    const palette = ['#38bdf8', '#eab308', '#ef4444'];
    ringOffsets.forEach((ox, rIdx) => {
      const cx = Math.max(24, Math.min(WORLD_WIDTH - 24, p.x + ox));
      const cy = Math.max(24, p.y - (rIdx === 1 ? 18 : 0));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const bx = Math.max(12, Math.min(WORLD_WIDTH - 12, cx + Math.cos(a) * 38));
        const by = Math.max(12, Math.min(WORLD_HEIGHT - 12, cy + Math.sin(a) * 38));
        engine.pendingActions.push({
          timer: rIdx * 0.14 + i * 0.03,
          action: () => {
            engine.detonate(bx, by, p.damage, p.blastRadius, p.craterRadius, p.owner, { ...p.weapon, color: palette[rIdx] }, p.shotContext);
          },
        });
      }
    });
  }

  triggerBreaker(p) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 5;
    const nextDepth = p.splitDepthLeft - 1;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.85 + (i / Math.max(1, count - 1)) * Math.PI * 0.7;
      const spd = 240 + rng() * 90;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y - 6, Math.cos(a) * spd, Math.sin(a) * spd, {
        splitDepthLeft: nextDepth,
        behavior: nextDepth > 0 ? 'breaker' : 'standard',
        isChild: true,
        shotContext: p.shotContext,
      });
    }
  }

  triggerFlareStrike(p) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;
    const count = p.weapon.strikeCount || 5;
    const spread = p.weapon.strikeSpread || 120;
    engine.effects.push({ type: 'flare', x: p.x, y: p.y, color: p.color, life: 1.4, maxLife: 1.4 });
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? (i / (count - 1)) - 0.5 : 0;
      const sx = Math.max(20, Math.min(WORLD_WIDTH - 20, p.x + frac * spread + (rng() - 0.5) * 18));
      engine.pendingActions.push({
        timer: 0.25 + i * 0.11,
        action: () => {
          const vx = p.weapon.isMeteor ? -190 : p.weapon.isApocalypse ? (rng() - 0.5) * 140 : 0;
          const vy = p.weapon.isLightning ? 950 : p.weapon.isMeteor ? 520 : 420;
          const startX = p.weapon.isMeteor ? Math.min(WORLD_WIDTH - 10, sx + 140) : sx;
          engine.spawnProjectile(p.owner, p.weapon, startX, -15, vx, vy, {
            behavior: p.weapon.dropBehavior || 'standard',
            fromSky: true,
            isChild: true,
            color: p.weapon.isAcid ? '#a3e635' : p.weapon.isLightning ? '#fef08a' : p.color,
            shotContext: p.shotContext,
          });
        },
      });
    }
  }

  triggerHorizon(p) {
    const engine = this.engine;
    engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
    for (let step = 1; step <= 5; step++) {
      engine.pendingActions.push({
        timer: step * 0.08,
        action: () => {
          const lx = p.x - step * 48;
          const rx = p.x + step * 48;
          if (lx > 10) {
            const ly = engine.terrain.findSurfaceY(lx, Math.max(0, p.y - 120));
            engine.detonate(lx, ly, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
          }
          if (rx < WORLD_WIDTH - 10) {
            const ry = engine.terrain.findSurfaceY(rx, Math.max(0, p.y - 120));
            engine.detonate(rx, ry, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
          }
        },
      });
    }
  }

  triggerEarthquake(p) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;
    engine.screenShake = 26;
    if (engine.sound) engine.sound.playExplosion(110);
    engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
    for (let k = 0; k < 6; k++) {
      engine.pendingActions.push({
        timer: 0.08 * (k + 1),
        action: () => {
          const rx = 80 + rng() * (WORLD_WIDTH - 160);
          const ry = engine.terrain.findSurfaceY(rx, 40);
          engine.terrain.carveCircle(rx, ry, 24);
          engine.spawnBurstParticles(rx, ry, '#d97706', 14);
          engine.screenShake = Math.max(engine.screenShake, 12);
        },
      });
    }
    for (const t of engine.tanks) {
      if (!t.alive) continue;
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d > p.blastRadius) {
        const quakeDmg = Math.max(6, Math.round(18 - d * 0.008));
        engine.applyDamageToTank(t, quakeDmg, p.owner, 'QUAKE', p.weapon);
      }
    }
  }

  triggerJetStrike(p) {
    const engine = this.engine;
    const count = p.weapon.strikeCount || 6;
    const spread = p.weapon.strikeSpread || 260;
    const dir = p.vx >= 0 ? 1 : -1;
    engine.effects.push({ type: 'flare', x: p.x, y: p.y, color: p.color, life: 1.2, maxLife: 1.2 });
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1) - 0.5;
      const targetX = Math.max(30, Math.min(WORLD_WIDTH - 30, p.x + frac * dir * spread));
      engine.pendingActions.push({
        timer: 0.16 + i * 0.09,
        action: () => {
          engine.spawnProjectile(p.owner, p.weapon, targetX - dir * 130, -15, dir * 240, 560, {
            behavior: 'standard',
            fromSky: true,
            isChild: true,
            color: p.color,
            shotContext: p.shotContext,
          });
        },
      });
    }
  }

  triggerXAttack(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const angles = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
    engine.detonate(p.x, p.y, Math.round(p.damage * 0.5), p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
    for (const a of angles) {
      engine.effects.push({
        type: 'laser',
        x1: p.x,
        y1: p.y,
        x2: p.x + Math.cos(a) * 145,
        y2: p.y + Math.sin(a) * 145,
        width: 4,
        color: p.color,
        life: 0.45,
        maxLife: 0.45,
      });
      engine.spawnProjectile(p.owner, p.weapon, p.x + Math.cos(a) * 12, p.y + Math.sin(a) * 12, Math.cos(a) * 260, Math.sin(a) * 260, {
        behavior: 'standard',
        isChild: true,
        color: p.color,
        shotContext: p.shotContext,
      });
    }
  }

  triggerOAttack(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 10;
    const radius = 58;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const bx = Math.max(12, Math.min(WORLD_WIDTH - 12, p.x + Math.cos(a) * radius));
      const by = Math.max(12, Math.min(WORLD_HEIGHT - 12, p.y + Math.sin(a) * radius));
      engine.pendingActions.push({
        timer: i * 0.035,
        action: () => {
          engine.detonate(bx, by, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        },
      });
    }
  }

  triggerGeometry(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const vertices = p.weapon.childCount || 4;
    const speed = Math.max(210, Math.hypot(p.vx, p.vy) * 0.65);
    engine.spawnBurstParticles(p.x, p.y, p.color, 14, 'electric');
    for (let i = 0; i < vertices; i++) {
      const a = (i / vertices) * Math.PI * 2 + Math.PI / vertices;
      engine.spawnProjectile(p.owner, p.weapon, p.x + Math.cos(a) * 10, p.y + Math.sin(a) * 10, Math.cos(a) * speed + p.vx * 0.2, Math.sin(a) * speed, {
        behavior: 'standard',
        shape: 'square',
        isChild: true,
        color: p.color,
        shotContext: p.shotContext,
      });
    }
  }

  triggerWackyCluster(p) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 5;
    for (let i = 0; i < count; i++) {
      const jitterX = (rng() - 0.5) * 320;
      const jitterY = -120 - rng() * 210;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, p.vx * 0.55 + jitterX, jitterY, {
        behavior: 'bouncer',
        bouncesLeft: 1,
        isChild: true,
        color: p.color,
        shotContext: p.shotContext,
      });
    }
  }

  triggerGhostSplit(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 4;
    const baseAngle = Math.atan2(p.vy, p.vx);
    const speed = Math.hypot(p.vx, p.vy);
    for (let i = 0; i < count; i++) {
      const off = ((i / Math.max(1, count - 1)) - 0.5) * 0.7;
      const a = baseAngle + off;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, Math.cos(a) * speed, Math.sin(a) * speed, {
        behavior: 'ghost',
        ghostRemaining: p.weapon.ghostPassDist || 110,
        isChild: true,
        color: p.color,
        shotContext: p.shotContext,
      });
    }
  }

  triggerWaterworks(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 7;
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1) - 0.5;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, p.vx * 0.35 + frac * 340, -170 - Math.abs(frac) * 160, {
        behavior: 'standard',
        isChild: true,
        color: p.color,
        shotContext: p.shotContext,
      });
    }
  }

  triggerSkeet(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 5;
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1) - 0.5;
      const tx = p.x + frac * 220;
      const ty = Math.max(60, p.y - 45);
      engine.pendingActions.push({
        timer: 0.08 + i * 0.07,
        action: () => {
          engine.spawnBurstParticles(tx, ty, '#fb923c', 8, 'precision');
          engine.spawnProjectile(p.owner, p.weapon, tx, ty, frac * 140, 290, {
            behavior: 'standard',
            isChild: true,
            color: p.color,
            shotContext: p.shotContext,
          });
        },
      });
    }
  }

  triggerTangent(p) {
    const engine = this.engine;
    if (engine.sound) engine.sound.playSplit();
    const count = p.weapon.childCount || 3;
    const speed = Math.max(240, Math.hypot(p.vx, p.vy));
    const heading = Math.atan2(p.vy, p.vx);
    for (let i = 0; i < count; i++) {
      const off = ((i / Math.max(1, count - 1)) - 0.5) * 0.95;
      const a = heading + off;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y, Math.cos(a) * speed * 0.9, Math.sin(a) * speed * 0.9, {
        behavior: 'standard',
        isChild: true,
        color: p.color,
        shotContext: p.shotContext,
      });
    }
  }

  triggerVolcano(p) {
    const engine = this.engine;
    const rng = engine.rng || Math.random;
    const r = p.weapon.buildRadius || 42;
    engine.terrain.addCircle(p.x, p.y - 6, r);
    for (const tank of engine.tanks) {
      if (tank.alive) engine.settleTankToGround(tank, 0);
    }
    engine.spawnBurstParticles(p.x, p.y - 24, '#f97316', 20, 'fire');
    if (engine.sound) engine.sound.playExplosion(75);
    const count = p.weapon.childCount || 6;
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1) - 0.5;
      engine.spawnProjectile(p.owner, p.weapon, p.x, p.y - r * 0.7, frac * 310 + (rng() - 0.5) * 50, -340 - rng() * 140, {
        behavior: 'standard',
        isChild: true,
        color: '#f97316',
        shotContext: p.shotContext,
      });
    }
  }

  triggerSatellite(p) {
    const engine = this.engine;
    const count = p.weapon.strikeCount || 3;
    const spread = p.weapon.strikeSpread || 160;
    const satY = 62;
    engine.effects.push({ type: 'flare', x: p.x, y: satY, color: '#38bdf8', life: 1.1, maxLife: 1.1 });
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const tx = Math.max(24, Math.min(WORLD_WIDTH - 24, p.x + frac * spread));
      engine.pendingActions.push({
        timer: 0.16 + i * 0.14,
        action: () => {
          const groundY = engine.terrain.findSurfaceY(tx, 60);
          engine.effects.push({ type: 'laser', x1: tx, y1: satY, x2: tx, y2: groundY, width: 6, color: '#38bdf8', life: 0.35, maxLife: 0.35 });
          if (engine.sound) engine.sound.playElectric();
          engine.detonate(tx, groundY, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        },
      });
    }
  }

  triggerUfo(p) {
    const engine = this.engine;
    const count = p.weapon.strikeCount || 6;
    const spread = p.weapon.strikeSpread || 260;
    const ufoY = 58;
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const tx = Math.max(24, Math.min(WORLD_WIDTH - 24, p.x + frac * spread));
      engine.pendingActions.push({
        timer: 0.12 + i * 0.1,
        action: () => {
          engine.effects.push({ type: 'explosion', blastType: 'electric', x: tx, y: ufoY, radius: 18, color: p.color, life: 0.25, maxLife: 0.25 });
          engine.spawnProjectile(p.owner, p.weapon, tx, ufoY + 12, 0, 520, {
            behavior: 'standard',
            fromSky: true,
            isChild: true,
            color: p.color,
            shotContext: p.shotContext,
          });
        },
      });
    }
  }

  triggerGodRays(p) {
    const engine = this.engine;
    const count = p.weapon.strikeCount || 3;
    const spread = p.weapon.strikeSpread || 130;
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const tx = Math.max(24, Math.min(WORLD_WIDTH - 24, p.x + frac * spread));
      engine.pendingActions.push({
        timer: 0.12 + i * 0.12,
        action: () => {
          const groundY = engine.terrain.findSurfaceY(tx, 20);
          engine.effects.push({ type: 'laser', x1: tx, y1: 0, x2: tx, y2: groundY, width: 10, color: '#fef08a', life: 0.45, maxLife: 0.45 });
          if (engine.sound) engine.sound.playExplosion(70);
          engine.detonate(tx, groundY, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        },
      });
    }
  }

  triggerPortalPair(p) {
    const engine = this.engine;
    const midX = Math.max(50, Math.min(WORLD_WIDTH - 50, Math.round((p.startX + p.x) * 0.5)));
    const midY = Math.max(70, Math.min(WORLD_HEIGHT - 120, Math.min(p.startY, p.y) - 90));
    const exitX = Math.max(50, Math.min(WORLD_WIDTH - 50, Math.round(p.x)));
    const exitY = Math.max(60, Math.min(WORLD_HEIGHT - 80, Math.round(p.y - 24)));
    if (typeof engine.addPortalPair === 'function') {
      const r = engine.rng || Math.random;
      engine.addPortalPair({
        id: `${p.weapon.id}-${engine.round}-${Math.floor(r() * 1e9)}`,
        ax: midX,
        ay: midY,
        bx: exitX,
        by: exitY,
        radius: 30,
        turnsLeft: 4,
        colorA: '#38bdf8',
        colorB: '#f97316',
        ownerId: p.ownerId,
      });
    }
    engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
  }
}
