/**
 * 2D Artillery Projectile Physics & Collision Stepper.
 * Supports gravity, wind, air resistance, swept tank/terrain collision,
 * bounces, rolling, hovering, underground drilling, homing, sticky attachment,
 * seagulls, summoned drones/bees/minions, and apex splitting.
 */
import { WORLD_WIDTH, WORLD_HEIGHT, BEDROCK_Y, GRAVITY } from './constants.js';

export function createProjectile(owner, weapon, x, y, vx, vy, overrides = {}) {
  return {
    ownerId: owner.id,
    owner,
    weapon,
    shotContext: overrides.shotContext || null,
    x,
    y,
    vx,
    vy,
    age: 0,
    maxLifetime: overrides.lifetime ?? (weapon.lifetime || 12),
    bouncesLeft: overrides.bouncesLeft ?? (weapon.bounces || 0),
    bounceCooldown: 0,
    splitDepthLeft: overrides.splitDepthLeft ?? (weapon.splitDepth || 0),
    behavior: overrides.behavior || weapon.behavior || 'standard',
    damage: overrides.damage ?? weapon.damage,
    blastRadius: overrides.blastRadius ?? weapon.blastRadius,
    craterRadius: overrides.craterRadius ?? weapon.craterRadius,
    color: overrides.color || weapon.color,
    hasSplit: false,
    phaseOffset: overrides.phaseOffset ?? 0,
    zigzagTimer: 0,
    zigzagDir: overrides.zigzagDir ?? (overrides.phaseOffset && overrides.phaseOffset < 0 ? -1 : 1),
    riserTriggered: false,
    hoverTimer: 0,
    hoverDropped: false,
    orbitCenterX: overrides.orbitCenterX ?? x,
    orbitCenterY: overrides.orbitCenterY ?? y,
    orbitRadius: overrides.orbitRadius ?? 48,
    orbitAngle: overrides.orbitAngle ?? 0,
    orbitDir: overrides.orbitDir ?? 1,
    orbitTimer: overrides.orbitTimer ?? 0.9,
    moleMode: !!overrides.moleMode,
    polarity: overrides.polarity ?? 1,
    shape: overrides.shape || (weapon.blastType === 'pixel' ? 'square' : null),
    discoTimer: 0,
    spazTimer: 0,
    ripCooldown: 0,
    penetrationsLeft: overrides.penetrationsLeft ?? (weapon.penetrations || 0),
    penetratedTankIds: new Set(),
    ghostRemaining: overrides.ghostRemaining ?? (weapon.ghostPassDist || 0),
    portalHopsRemaining: overrides.portalHopsRemaining ?? 1,
    portalCooldown: 0,
    startX: x,
    startY: y,
    homingTargetId: null,
    homingElapsed: 0,
    linkGroup: overrides.linkGroup || null,
    rolling: !!overrides.rolling,
    rollTimer: overrides.rollTimer ?? 0,
    rollDir: overrides.rollDir ?? 1,
    hovering: !!overrides.hovering,
    drilling: !!overrides.drilling,
    drillRemaining: overrides.drillRemaining ?? (weapon.drillDist || 0),
    stuck: false,
    stuckToTank: null,
    stuckOffsetX: 0,
    stuckOffsetY: 0,
    fuseTimer: overrides.fuseTimer ?? (weapon.fuseTime || 0),
    twinkleTimer: 0,
    trail: [],
    isChild: !!overrides.isChild,
    fromSky: !!overrides.fromSky,
    summonKind: overrides.summonKind || null,
  };
}

export function stepProjectilesSystem(engine, weaponEngine, dt) {
  const rng = engine.rng || Math.random;
  for (let i = engine.projectiles.length - 1; i >= 0; i--) {
    const p = engine.projectiles[i];
    p.age += dt;
    if (p.bounceCooldown > 0) p.bounceCooldown = Math.max(0, p.bounceCooldown - dt);
    if (p.portalCooldown > 0) p.portalCooldown = Math.max(0, p.portalCooldown - dt);

    // Safety cap: guarantee no projectile stays active forever
    if (p.age >= (p.maxLifetime || 12)) {
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(i, 1);
      continue;
    }

    if (
      p.trail.length === 0 ||
      Math.hypot(p.x - p.trail[p.trail.length - 1].x, p.y - p.trail[p.trail.length - 1].y) > 5
    ) {
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 26) p.trail.shift();
    }

    // 0. Sticky Bomb attached to terrain or tank hull waiting on fuse
    if (p.stuck) {
      if (p.stuckToTank && p.stuckToTank.alive) {
        p.x = p.stuckToTank.x + p.stuckOffsetX;
        p.y = p.stuckToTank.y + p.stuckOffsetY;
      }
      p.fuseTimer -= dt;
      if (p.fuseTimer <= 0) {
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        engine.projectiles.splice(i, 1);
      }
      continue;
    }

    // 1. Roller, Minion, Spider, Saw Blade, Rip Saw & Train ground-hugging mode
    if (p.rolling) {
      p.rollTimer -= dt;
      if (p.ripCooldown > 0) p.ripCooldown = Math.max(0, p.ripCooldown - dt);
      const speed =
        p.behavior === 'train'
          ? p.weapon.id === 'express' ? 355 : 290
          : p.weapon.carveRoll || p.weapon.id === 'heavy-roller'
          ? 245
          : 205;
      p.x += p.rollDir * speed * dt;
      if (p.x < 4 || p.x >= WORLD_WIDTH - 4) {
        if (engine.wallMode === 'bounce') {
          p.rollDir *= -1;
          p.x = Math.max(5, Math.min(WORLD_WIDTH - 5, p.x));
        } else {
          engine.projectiles.splice(i, 1);
          continue;
        }
      }
      const surfY = engine.terrain.findSurfaceY(p.x, Math.max(0, p.y - 26));
      p.y = Math.min(BEDROCK_Y - 4, surfY - 4);
      if (p.weapon.carveRoll) {
        engine.terrain.carveCircle(p.x, p.y + 4, p.behavior === 'train' ? 14 : 11);
      }
      if (p.behavior === 'train' && rng() < 0.4) {
        engine.particles.push({ x: p.x - p.rollDir * 10, y: p.y - 12, vx: -p.rollDir * 45, vy: -55, size: 3.5, color: '#cbd5e1', life: 0.4, maxLife: 0.4 });
      }
      const hitTank = engine.findTankCollision(p.x, p.y, p.ownerId, p.age);
      if ((p.behavior === 'ripsaw' || p.weapon.id === 'express') && hitTank && p.rollTimer > 0.25) {
        if (p.ripCooldown <= 0) {
          p.ripCooldown = 0.28;
          engine.detonate(p.x, p.y, p.damage, p.blastRadius, 12, p.owner, p.weapon, p.shotContext);
        }
        continue;
      }
      if (hitTank || p.rollTimer <= 0) {
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        engine.projectiles.splice(i, 1);
      }
      continue;
    }

    // 2. Hover-ball & Tsunami wave terrain-skimming mode
    if (p.hovering) {
      p.rollTimer -= dt;
      p.x += p.rollDir * (p.weapon.id === 'tsunami' ? 275 : 225) * dt;
      if (p.x < 4 || p.x >= WORLD_WIDTH - 4) {
        p.rollDir *= -1;
      }
      const surfY = engine.terrain.findSurfaceY(p.x, Math.max(0, p.y - 45));
      p.y = Math.min(BEDROCK_Y - 10, surfY - 12);
      if (p.weapon.blastType === 'water' && rng() < 0.5) {
        engine.particles.push({
          x: p.x,
          y: p.y + 4,
          vx: -p.rollDir * (35 + rng() * 55),
          vy: -45 - rng() * 65,
          size: 3.5,
          color: '#38bdf8',
          life: 0.35,
          maxLife: 0.35,
        });
      }
      const hitTank = engine.findTankCollision(p.x, p.y, p.ownerId, p.age);
      if (hitTank || p.rollTimer <= 0) {
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        engine.projectiles.splice(i, 1);
      }
      continue;
    }

    // 2b. Moons / Orbitals circling phase around apex before diving onto enemies
    if (p.behavior === 'orbit' && p.isChild) {
      p.orbitTimer -= dt;
      p.orbitAngle += p.orbitDir * 6.5 * dt;
      p.orbitRadius = Math.max(12, p.orbitRadius - 22 * dt);
      p.x = p.orbitCenterX + Math.cos(p.orbitAngle) * p.orbitRadius;
      p.y = p.orbitCenterY + Math.sin(p.orbitAngle) * p.orbitRadius;
      const hitTank = engine.findTankCollision(p.x, p.y, p.ownerId, p.age);
      if (hitTank || p.orbitTimer <= 0) {
        const target = engine.tanks
          .filter((t) => t.alive && t.id !== p.ownerId)
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        if (target && !hitTank) {
          const dx = target.x - p.x;
          const dy = target.y - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          p.vx = (dx / dist) * 460;
          p.vy = (dy / dist) * 460;
        } else {
          p.vx = Math.cos(p.orbitAngle) * 240;
          p.vy = 380;
        }
        p.behavior = 'standard';
      }
      continue;
    }

    // 3. Tunneler / Digger / Torpedo / Mole underground boring mode
    if (p.drilling) {
      const spd = Math.hypot(p.vx, p.vy) || 140;
      const stepDist = 185 * dt;
      if (p.moleMode) {
        const ratio = Math.max(0, p.drillRemaining / Math.max(1, p.weapon.drillDist || 90));
        p.vy = ratio > 0.45 ? Math.max(90, Math.abs(p.vy) * 0.55) : -140;
      }
      p.x += (p.vx / spd) * stepDist;
      p.y += (p.vy / spd) * stepDist;
      p.drillRemaining -= stepDist;
      engine.terrain.carveCircle(p.x, p.y, p.weapon.drillRadius || 13);

      if (rng() < 0.45) {
        engine.particles.push({
          x: p.x,
          y: p.y,
          vx: (rng() - 0.5) * 90,
          vy: -30 - rng() * 60,
          size: 2.4,
          color: p.weapon.blastType === 'water' ? '#38bdf8' : '#d97706',
          life: 0.28,
          maxLife: 0.28,
        });
      }

      const hitTank = engine.findTankCollision(p.x, p.y, p.ownerId, p.age);
      if (hitTank || p.drillRemaining <= 0 || p.y >= BEDROCK_Y - 2 || p.x < 0 || p.x >= WORLD_WIDTH) {
        if (p.moleMode && p.weapon.buildRadius) {
          engine.terrain.addCircle(p.x, p.y, p.weapon.buildRadius);
          for (const t of engine.tanks) {
            if (t.alive) engine.settleTankToGround(t, 0);
          }
        }
        engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        engine.projectiles.splice(i, 1);
      }
      continue;
    }

    // 4. Bee Swarm terrain-ignoring homing flight
    if (p.summonKind === 'bee') {
      const target = engine.tanks
        .filter((t) => t.alive && t.id !== p.ownerId)
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        p.vx += (dx / d) * 420 * dt + Math.sin(p.age * 16) * 55 * dt;
        p.vy += (dy / d) * 420 * dt + Math.cos(p.age * 14) * 55 * dt;
      }
      const mag = Math.hypot(p.vx, p.vy);
      if (mag > 310) {
        p.vx = (p.vx / mag) * 310;
        p.vy = (p.vy / mag) * 310;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const hitTank = engine.findTankCollision(p.x, p.y, p.ownerId, p.age);
      if (hitTank || p.age >= 2.2 || p.x < -30 || p.x > WORLD_WIDTH + 30 || p.y > WORLD_HEIGHT + 20) {
        if (hitTank || p.age >= 2.2) {
          engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
        }
        engine.projectiles.splice(i, 1);
      }
      continue;
    }

    // Normal ballistic forces: wind, gravity, and air resistance
    const gScale = p.weapon.gravityScale !== undefined ? p.weapon.gravityScale : 1;
    const wScale = p.weapon.windScale !== undefined ? p.weapon.windScale : 1;
    const drag = p.weapon.airDrag || 0;
    p.vx += engine.wind * wScale * dt;
    if (p.behavior === 'hover-drop' && p.age > 0.25 && !p.hoverDropped && p.hoverTimer < (p.weapon.rollTime || 0.85)) {
      if (p.vy > -25 || p.hoverTimer > 0) {
        p.hoverTimer += dt;
        p.vx *= Math.max(0.75, 1 - 3.2 * dt);
        p.vy *= Math.max(0.6, 1 - 6.0 * dt);
        if (p.hoverTimer >= (p.weapon.rollTime || 0.85)) {
          p.hoverDropped = true;
          p.vx = 0;
          p.vy = 560;
        }
      } else {
        p.vy += GRAVITY * gScale * dt;
      }
    } else {
      p.vy += GRAVITY * gScale * dt;
    }
    if (drag > 0) {
      const damp = Math.max(0.5, 1 - drag * dt);
      p.vx *= damp;
      p.vy *= damp;
    }

    if (p.behavior === 'snake') {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const amp = p.weapon.id === 'python' ? 520 : 380;
      const wave = Math.cos(p.age * 14 + p.phaseOffset) * amp * dt;
      p.vx += (-p.vy / speed) * wave;
      p.vy += (p.vx / speed) * wave;
    }

    if (p.behavior === 'zigzag') {
      p.zigzagTimer += dt;
      if (p.zigzagTimer >= 0.2) {
        p.zigzagTimer = 0;
        p.zigzagDir *= -1;
        const speed = Math.hypot(p.vx, p.vy) || 1;
        p.vx += (-p.vy / speed) * p.zigzagDir * 145;
        p.vy += (p.vx / speed) * p.zigzagDir * 145;
      }
    }

    if (p.behavior === 'spaz' || p.behavior === 'spaz-bounce') {
      p.spazTimer += dt;
      if (p.spazTimer >= 0.16 && p.age > 0.1) {
        p.spazTimer = 0;
        const r = engine.rng || Math.random;
        p.vx += (r() - 0.5) * 185;
        p.vy += (r() - 0.5) * 170;
      }
    }

    // Active Magnetic Fields pull flying projectiles toward center
    if (engine.blackHoles && engine.blackHoles.length > 0 && p.age > 0.08) {
      for (const bh of engine.blackHoles) {
        if (!bh.isMagnet) continue;
        const dx = bh.x - p.x;
        const dy = bh.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 260 && dist > 12) {
          const force = (1 - dist / 260) * 620 * dt;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }
    }

    if (p.behavior === 'riser' && !p.riserTriggered && p.age > 0.28 && p.vy > 10) {
      p.riserTriggered = true;
      p.vy -= 420;
      p.vx *= 1.08;
      engine.spawnBurstParticles(p.x, p.y, '#38bdf8', 12);
    }

    if (p.behavior === 'disco') {
      p.discoTimer += dt;
      if (p.discoTimer >= 0.14) {
        p.discoTimer = 0;
        const colors = ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#e879f9'];
        engine.spawnBurstParticles(p.x, p.y, colors[Math.floor(p.age * 10) % colors.length], 5);
      }
    }

    if (p.behavior === 'boomerang' && p.age > 0.35) {
      const returnDir = p.owner.x > p.x ? 1 : -1;
      const curvePull = p.weapon.id === 'big-boomerang' ? 540 : 460;
      p.vx += returnDir * curvePull * dt;
    }

    if ((p.behavior === 'homing' || p.behavior === 'pinger' || p.behavior === 'torpedo' || p.behavior === 'seeker') && p.age > 0.18) {
      const maxDur = p.weapon.homingDuration || 3.5;
      p.homingElapsed += dt;
      if (p.homingElapsed <= maxDur) {
        let target = p.homingTargetId ? engine.tanks.find((t) => t.id === p.homingTargetId && t.alive) : null;
        if (!target && !p.homingTargetId) {
          target = engine.tanks
            .filter((t) => t.alive && t.id !== p.ownerId)
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
          if (target) p.homingTargetId = target.id;
        }
        if (target) {
          if (p.behavior === 'homing' && p.weapon.homingTurnRate) {
            // Bounded-turn steering: turn heading angle smoothly within maxTurnRate
            const curSpeed = Math.hypot(p.vx, p.vy) || 260;
            const curAng = Math.atan2(p.vy, p.vx);
            const desiredAng = Math.atan2(target.y - p.y, target.x - p.x);
            let diff = desiredAng - curAng;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxStep = p.weapon.homingTurnRate * dt;
            const newAng = curAng + Math.max(-maxStep, Math.min(maxStep, diff));
            p.vx = Math.cos(newAng) * curSpeed;
            p.vy = Math.sin(newAng) * curSpeed;
          } else {
            const dx = target.x - p.x;
            const dy = target.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            const pull = p.behavior === 'pinger' ? 375 : p.behavior === 'seeker' ? Math.round((p.weapon.homingStrength || 0.28) * 900) : 195;
            p.vx += (dx / d) * pull * dt;
            p.vy += (dy / d) * pull * dt;
          }
        }
      }
    }

    if (p.behavior === 'seagull') {
      p.vy = Math.sin(p.age * 10) * 65;
      p.twinkleTimer += dt;
      if (p.twinkleTimer >= 0.24 && p.age > 0.14) {
        p.twinkleTimer = 0;
        engine.spawnProjectile(p.owner, p.weapon, p.x, p.y + 8, p.vx * 0.1, 140, {
          behavior: 'standard',
          damage: p.damage,
          blastRadius: p.blastRadius,
          craterRadius: p.craterRadius,
          color: '#facc15',
          isChild: true,
          shotContext: p.shotContext,
        });
      }
    }

    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Warp projectiles through active linked portals (with hop + cooldown preventing loops)
    if (p.portalHopsRemaining > 0 && p.portalCooldown <= 0 && engine.portals && engine.portals.length > 0 && p.age > 0.08) {
      for (const portal of engine.portals) {
        const rad = portal.radius || 30;
        if (Math.hypot(p.x - portal.ax, p.y - portal.ay) <= rad) {
          p.x = portal.bx;
          p.y = portal.by;
          p.portalHopsRemaining -= 1;
          p.portalCooldown = 0.25;
          engine.spawnBurstParticles(portal.ax, portal.ay, portal.colorA || '#38bdf8', 10, 'gravity');
          engine.spawnBurstParticles(portal.bx, portal.by, portal.colorB || '#f97316', 12, 'gravity');
          break;
        }
        if (Math.hypot(p.x - portal.bx, p.y - portal.by) <= rad) {
          p.x = portal.ax;
          p.y = portal.ay;
          p.portalHopsRemaining -= 1;
          p.portalCooldown = 0.25;
          engine.spawnBurstParticles(portal.bx, portal.by, portal.colorB || '#f97316', 10, 'gravity');
          engine.spawnBurstParticles(portal.ax, portal.ay, portal.colorA || '#38bdf8', 12, 'gravity');
          break;
        }
      }
    }

    if (p.behavior === 'twinkler') {
      p.twinkleTimer += dt;
      if (p.twinkleTimer >= 0.17 && p.age > 0.12) {
        p.twinkleTimer = 0;
        engine.spawnProjectile(p.owner, p.weapon, p.x, p.y + 4, p.vx * 0.15, 45, {
          behavior: 'standard',
          damage: 9,
          blastRadius: 20,
          craterRadius: 15,
          isChild: true,
          shotContext: p.shotContext,
        });
      }
    }

    // Mid-air apex splitters
    if (!p.hasSplit && p.age > 0.18 && p.vy > 15) {
      if ((p.behavior === 'splitter' || p.behavior === 'cluster-nuke' || p.behavior === 'snake') && p.splitDepthLeft > 0) {
        p.hasSplit = true;
        weaponEngine.triggerSplitter(p, p.behavior === 'cluster-nuke');
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'orbit' && !p.isChild) {
        p.hasSplit = true;
        weaponEngine.triggerOrbitals(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'fountain') {
        p.hasSplit = true;
        weaponEngine.triggerFountain(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'flower') {
        p.hasSplit = true;
        weaponEngine.triggerFlower(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'fireworks' || p.behavior === 'pyrotechnics') {
        p.hasSplit = true;
        weaponEngine.triggerFireworks(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'geometry') {
        p.hasSplit = true;
        weaponEngine.triggerGeometry(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'wacky-cluster' && !p.isChild && (p.weapon.childCount || 0) > 1) {
        p.hasSplit = true;
        weaponEngine.triggerWackyCluster(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'ghost-split' && !p.isChild) {
        p.hasSplit = true;
        weaponEngine.triggerGhostSplit(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'waterworks') {
        p.hasSplit = true;
        weaponEngine.triggerWaterworks(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'tangent' && !p.isChild) {
        p.hasSplit = true;
        weaponEngine.triggerTangent(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
      if (p.behavior === 'skeet' && !p.isChild) {
        p.hasSplit = true;
        weaponEngine.triggerSkeet(p);
        engine.projectiles.splice(i, 1);
        continue;
      }
    }

    // Grenade timed fuse
    if (p.behavior === 'grenade' && p.age >= (p.weapon.fuseTime || 2.3)) {
      engine.detonate(p.x, p.y, p.damage, p.blastRadius, p.craterRadius, p.owner, p.weapon, p.shotContext);
      engine.projectiles.splice(i, 1);
      continue;
    }

    // Wall boundaries
    if (p.x < 0 || p.x >= WORLD_WIDTH) {
      if (engine.wallMode === 'bounce') {
        p.vx = -p.vx * 0.85;
        p.x = Math.max(2, Math.min(WORLD_WIDTH - 2, p.x));
        if (engine.sound) engine.sound.playBounce();
      } else if (engine.wallMode === 'wrap') {
        p.x = p.x < 0 ? WORLD_WIDTH - 2 : 2;
      } else {
        engine.projectiles.splice(i, 1);
        continue;
      }
    }

    if (p.y > WORLD_HEIGHT + 40) {
      engine.projectiles.splice(i, 1);
      continue;
    }

    // Swept collision stepping so high-velocity rounds don't tunnel through thin spires
    const moveDist = Math.hypot(p.x - prevX, p.y - prevY);
    const checks = Math.max(1, Math.ceil(moveDist / 4));
    let collidedTank = null;
    let collidedTerrain = false;

    for (let c = 1; c <= checks; c++) {
      const cx = prevX + ((p.x - prevX) * c) / checks;
      const cy = prevY + ((p.y - prevY) * c) / checks;
      const hitT = engine.findTankCollision(cx, cy, p.ownerId, p.age);
      if (hitT) {
        p.x = cx;
        p.y = cy;
        collidedTank = hitT;
        break;
      }
      if (cy >= 0 && p.bounceCooldown <= 0 && engine.terrain.isSolid(cx, cy)) {
        if (p.ghostRemaining > 0) {
          p.ghostRemaining -= 4;
          continue;
        }
        p.x = cx;
        p.y = cy;
        collidedTerrain = true;
        break;
      }
    }

    if (collidedTank) {
      if (p.behavior === 'penetrator' && p.penetrationsLeft > 0 && !p.penetratedTankIds.has(collidedTank.id)) {
        p.penetratedTankIds.add(collidedTank.id);
        p.penetrationsLeft -= 1;
        engine.detonate(p.x, p.y, Math.round(p.damage * 0.75), p.blastRadius, 12, p.owner, p.weapon, p.shotContext);
        p.bounceCooldown = 0.05;
        continue;
      }
      weaponEngine.handleProjectileImpact(p, i, true, collidedTank);
      continue;
    }
    if (collidedTerrain) {
      if (p.behavior === 'penetrator' && p.penetrationsLeft > 0) {
        p.penetrationsLeft -= 1;
        engine.terrain.carveCircle(p.x, p.y, 16);
        p.bounceCooldown = 0.04;
        continue;
      }
      weaponEngine.handleProjectileImpact(p, i, false, null);
      continue;
    }
  }
}
