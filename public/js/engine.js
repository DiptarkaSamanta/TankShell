import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  BEDROCK_Y,
  GRAVITY,
  POWER_VELOCITY_SCALE,
  TANK_RADIUS,
  TANK_MOVE_SPEED,
  TANK_MAX_FUEL,
  FUEL_COST_PER_PX,
  PLAYER_COLORS,
  TEAM_COLORS,
  ARMOR_TIERS,
} from './constants.js';
import { Terrain } from './terrain.js';
import { getMapById, buildCustomMap } from './maps.js';
import {
  getWeaponById,
  WEAPONS,
  MAX_EQUIPPED_WEAPONS,
  autoBuildLoadout,
  computeLoadoutCost,
} from './weapons.js';
import { WeaponEngine } from './weaponEngine.js';
import { createProjectile, stepProjectilesSystem } from './projectile.js';
import { resolveExplosion } from './explosion.js';
import {
  STATUS_TYPES,
  applyStatusEffect,
  consumeMarkedStatus,
  getArmorMultiplierFromStatuses,
  getMovementControlSign,
  getMovementSpeedMultiplier,
  getAimDisruptionOffset,
  isMovementDisabled,
  isFiringDisabled,
  processTurnStartStatuses,
} from './statusEffects.js';
import { buildTypedParticles } from './weaponEffects.js';
import { isWeaponUnlocked } from './progression.js';

/**
 * Core deterministic-friendly 2D physics & turn-based game engine for up to 8 players/bots.
 */
export class GameEngine {
  constructor(options = {}) {
    this.sound = options.sound || null;
    this.onEvent = options.onEvent || (() => {});

    this.terrain = new Terrain(WORLD_WIDTH, WORLD_HEIGHT);
    this.mapDef = getMapById(options.mapId || 'throwback');
    this.mode = options.mode || 'ffa'; // 'ffa' | 'teams'
    this.arsenalMode = options.arsenalMode || 'budget'; // 'budget' | 'auto_effective' | 'random' | 'all'
    this.startingMoney = options.startingMoney !== undefined ? Number(options.startingMoney) : 1500;
    this.maxWeapons = Math.max(1, Math.min(MAX_EQUIPPED_WEAPONS, Number(options.maxWeapons) || MAX_EQUIPPED_WEAPONS));
    this.wallMode = options.wallMode || 'open'; // 'open' | 'bounce' | 'wrap'
    this.windEnabled = options.windEnabled !== undefined ? options.windEnabled : true;
    this.cratesEnabled = options.cratesEnabled !== undefined ? options.cratesEnabled : true;
    this.turnDuration = options.turnDuration || 30;
    this.startingHp = options.startingHp || 100;
    this.defaultArmorTier = options.armorTier || 'standard';
    this.enforceProgression = !!options.enforceProgression;
    this.playerProfile = options.playerProfile || null;
    this.weaponEngine = new WeaponEngine(this);

    this.tanks = [];
    this.projectiles = [];
    this.pendingActions = [];
    this.blackHoles = [];
    this.mines = [];
    this.hazards = [];
    this.portals = [];
    this.crates = [];
    this.effects = [];
    this.particles = [];
    this.floatingTexts = [];

    this.wind = 0;
    this.round = 1;
    this.currentTurnIndex = 0;
    this.phase = 'aiming'; // 'aiming' | 'resolving' | 'gameover'
    this.turnTimer = this.turnDuration;
    this.resolveIdleTimer = 0;
    this.screenShake = 0;
    this.winner = null;
  }

  initMatch(playerConfigs, mapIdOrCustom, seed = Date.now()) {
    let s = (seed >>> 0) || 1337;
    this.rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    if (mapIdOrCustom && typeof mapIdOrCustom === 'object') {
      this.mapDef = buildCustomMap(mapIdOrCustom);
    } else {
      this.mapDef = getMapById(mapIdOrCustom || this.mapDef.id);
    }
    const { heights, extraSolidFn, spawnStartY } = this.mapDef.generate(WORLD_WIDTH, WORLD_HEIGHT, seed);
    this.terrain.setTheme(this.mapDef.theme);
    this.terrain.buildFromHeights(heights, extraSolidFn);

    const count = Math.max(2, Math.min(8, playerConfigs.length));
    const margin = 90;
    const span = WORLD_WIDTH - margin * 2;
    const slots = [];
    for (let i = 0; i < count; i++) {
      const jitter = (this.rng() - 0.5) * Math.min(55, span / (count * 2.5));
      slots.push(Math.round(margin + ((i + 0.5) / count) * span + jitter));
    }
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }

    const startSearchY = spawnStartY || 40;
    const customSpawns = Array.isArray(this.mapDef.spawnPoints) ? this.mapDef.spawnPoints : [];

    this.tanks = playerConfigs.slice(0, 8).map((cfg, idx) => {
      const sp = customSpawns[idx];
      const x = sp
        ? Math.max(TANK_RADIUS + 10, Math.min(WORLD_WIDTH - TANK_RADIUS - 10, Math.round(sp.x)))
        : slots[idx];
      let airY = sp ? Math.max(20, Math.round(sp.y) - 24) : startSearchY;
      while (airY < BEDROCK_Y - 40 && this.terrain.isSolid(x, airY)) {
        airY += 8;
      }
      const floorY = this.terrain.findSurfaceY(x, airY);
      const y = Math.min(BEDROCK_Y - TANK_RADIUS + 1, floorY - TANK_RADIUS + 2);
      const team = this.mode === 'teams' ? (cfg.team || (idx % 2 === 0 ? 'A' : 'B')) : null;
      const chosenIdx = Number.isInteger(cfg.colorIndex) ? cfg.colorIndex : idx;
      const palette =
        this.mode === 'teams' && !Number.isInteger(cfg.colorIndex)
          ? TEAM_COLORS[team]
          : PLAYER_COLORS[((chosenIdx % PLAYER_COLORS.length) + PLAYER_COLORS.length) % PLAYER_COLORS.length];
      const armor = ARMOR_TIERS[cfg.armorTier || this.defaultArmorTier] || ARMOR_TIERS.standard;
      const maxHp = this.startingHp + armor.hpBonus;
      const maxFuel = Math.max(40, TANK_MAX_FUEL + armor.fuelBonus);

      let loadout;
      if (this.arsenalMode === 'all') {
        loadout =
          this.enforceProgression && !cfg.isBot && this.playerProfile
            ? WEAPONS.filter((w) => isWeaponUnlocked(w, this.playerProfile)).map((w) => w.id)
            : WEAPONS.map((w) => w.id);
      } else if (
        this.arsenalMode === 'budget' &&
        !cfg.isBot &&
        Array.isArray(cfg.loadout) &&
        cfg.loadout.length > 0 &&
        cfg.loadout.length <= this.maxWeapons &&
        computeLoadoutCost(cfg.loadout) <= this.startingMoney
      ) {
        loadout = [...cfg.loadout];
      } else if (this.arsenalMode === 'random') {
        loadout = autoBuildLoadout(this.startingMoney, this.maxWeapons, 'random', this.rng);
      } else {
        loadout = autoBuildLoadout(this.startingMoney, this.maxWeapons, 'effective', this.rng);
      }
      if (loadout.length === 0) loadout = ['shot'];

      return {
        id: cfg.id || `p-${idx}`,
        index: idx,
        name: cfg.name || `Player ${idx + 1}`,
        isBot: !!cfg.isBot,
        botDifficulty: cfg.botDifficulty || 'medium',
        peerId: cfg.peerId || null,
        team,
        color: palette.primary,
        darkColor: palette.dark,
        glowColor: palette.glow,
        x,
        y,
        vx: 0,
        vy: 0,
        slopeAngle: 0,
        recoil: 0,
        armorTier: armor.id,
        dmgResist: armor.dmgResist,
        maxFuel,
        hp: maxHp,
        maxHp,
        shield: armor.shieldBonus,
        fuel: maxFuel,
        angle: x > WORLD_WIDTH / 2 ? 135 : 45,
        power: 65,
        weaponId: loadout[0] || 'shot',
        inventory: new Set(loadout),
        statusEffects: [],
        weaponCooldowns: new Map(),
        alive: true,
        damageDealt: 0,
        kills: 0,
        shotsFired: 0,
        shotsHit: 0,
      };
    });

    for (const tank of this.tanks) {
      this.settleTankToGround(tank, 0);
    }

    this.projectiles = [];
    this.pendingActions = [];
    this.blackHoles = [];
    this.mines = [];
    this.hazards = [];
    this.portals = [];
    this.crates = [];
    this.effects = [];
    this.particles = [];
    this.floatingTexts = [];
    this.round = 1;
    this.currentTurnIndex = 0;
    this.phase = 'aiming';
    this.turnTimer = this.turnDuration;
    this.winner = null;
    this.rollWind();
    this.onEvent({ type: 'turnStart', tank: this.getActiveTank() });
  }

  getActiveTank() {
    return this.tanks[this.currentTurnIndex] || null;
  }

  rollWind() {
    if (!this.windEnabled) {
      this.wind = 0;
      return;
    }
    const r = this.rng || Math.random;
    this.wind = Math.round((r() * 2 - 1) * 85);
  }

  settleTankToGround(tank, dt = 0) {
    if (!tank.alive) return;
    const footX = Math.max(TANK_RADIUS, Math.min(WORLD_WIDTH - TANK_RADIUS, tank.x));
    const maxTankY = BEDROCK_Y - TANK_RADIUS + 1;
    tank.x = footX;
    if (tank.y > maxTankY) {
      tank.y = maxTankY;
      tank.vy = 0;
    }

    const bottomY = tank.y + TANK_RADIUS;
    const onGround =
      bottomY >= BEDROCK_Y ||
      this.terrain.isSolid(tank.x, bottomY + 1) ||
      this.terrain.isSolid(tank.x - 6, bottomY + 1) ||
      this.terrain.isSolid(tank.x + 6, bottomY + 1);

    if (!onGround && dt > 0) {
      tank.vy += GRAVITY * 1.15 * dt;
      tank.y += tank.vy * dt;
      const newBottom = tank.y + TANK_RADIUS;
      if (this.terrain.isSolid(tank.x, newBottom) || newBottom >= BEDROCK_Y) {
        if (tank.vy > 380) {
          const fallDmg = Math.round((tank.vy - 380) * 0.03);
          if (fallDmg > 0) this.applyDamageToTank(tank, fallDmg, null, 'FALL');
        }
        tank.vy = 0;
        if (tank.y > maxTankY) tank.y = maxTankY;
        let guard = 0;
        while (this.terrain.isSolid(tank.x, tank.y + TANK_RADIUS - 1) && guard < 60 && tank.y > 25) {
          tank.y -= 1;
          guard++;
        }
      }
    } else {
      let guard = 0;
      while (this.terrain.isSolid(tank.x, tank.y + TANK_RADIUS - 1) && guard < 60 && tank.y > 25) {
        tank.y -= 1;
        guard++;
      }
      if (dt === 0) {
        const surf = this.terrain.findSurfaceY(tank.x, Math.max(0, tank.y - 10));
        tank.y = Math.min(maxTankY, surf - TANK_RADIUS + 1);
      }
    }

    tank.y = Math.max(25, Math.min(maxTankY, tank.y));

    const leftY = this.terrain.findSurfaceY(tank.x - 10, Math.max(0, tank.y - 14));
    const rightY = this.terrain.findSurfaceY(tank.x + 10, Math.max(0, tank.y - 14));
    const rawSlope = Math.atan2(rightY - leftY, 20);
    tank.slopeAngle = Math.max(-0.55, Math.min(0.55, rawSlope));
  }

  moveActiveTank(dir, dt) {
    if (this.phase !== 'aiming') return;
    const tank = this.getActiveTank();
    if (!tank || !tank.alive || tank.fuel <= 0 || dir === 0) return;
    if (isMovementDisabled(tank)) return;

    const effectiveDir = dir * getMovementControlSign(tank);
    const speedMult = getMovementSpeedMultiplier(tank);
    const step = effectiveDir * TANK_MOVE_SPEED * speedMult * dt;
    const nextX = Math.max(TANK_RADIUS + 4, Math.min(WORLD_WIDTH - TANK_RADIUS - 4, tank.x + step));
    const dist = Math.abs(nextX - tank.x);
    if (dist < 0.01) return;

    const currSurf = this.terrain.findSurfaceY(tank.x, Math.max(0, tank.y - 12));
    const nextSurf = this.terrain.findSurfaceY(nextX, Math.max(0, tank.y - 26));
    const climb = currSurf - nextSurf;
    if (climb > Math.max(16, dist * 3.4)) {
      return;
    }

    const maxTankY = BEDROCK_Y - TANK_RADIUS + 1;
    tank.x = nextX;
    tank.y = Math.min(maxTankY, nextSurf - TANK_RADIUS + 1);
    tank.fuel = Math.max(0, tank.fuel - dist * FUEL_COST_PER_PX);
    if ((this.rng ? this.rng() : Math.random()) < 0.35) {
      this.particles.push({
        x: tank.x - effectiveDir * 12,
        y: tank.y + TANK_RADIUS - 2,
        vx: -effectiveDir * (18 + Math.random() * 25),
        vy: -15 - Math.random() * 25,
        size: 2.2,
        color: '#94a3b8',
        life: 0.28,
        maxLife: 0.28,
      });
    }
    this.settleTankToGround(tank, 0);
    this.checkCratePickups(tank);
    this.checkMineTriggers(tank);
  }

  setActiveAim(angleDeg, power) {
    if (this.phase !== 'aiming') return;
    const tank = this.getActiveTank();
    if (!tank || !tank.alive) return;
    if (typeof angleDeg === 'number' && !Number.isNaN(angleDeg)) {
      tank.angle = ((angleDeg % 360) + 360) % 360;
    }
    if (typeof power === 'number' && !Number.isNaN(power)) {
      tank.power = Math.max(5, Math.min(100, power));
    }
  }

  selectWeapon(weaponId) {
    if (this.phase !== 'aiming') return false;
    const tank = this.getActiveTank();
    if (!tank || !tank.alive) return false;
    const weapon = getWeaponById(weaponId);
    if (!weapon) return false;
    if (!tank.inventory.has(weapon.id)) return false;
    if (this.enforceProgression && !tank.isBot && this.playerProfile && !isWeaponUnlocked(weapon, this.playerProfile)) {
      return false;
    }
    if (tank.weaponCooldowns && (tank.weaponCooldowns.get(weapon.id) || 0) > 0) {
      return false;
    }
    tank.weaponId = weapon.id;
    return true;
  }

  fireActiveTank() {
    if (this.phase !== 'aiming') return false;
    const tank = this.getActiveTank();
    if (!tank || !tank.alive) return false;

    if (isFiringDisabled(tank)) {
      this.floatingTexts.push({ x: tank.x, y: tank.y - 44, text: 'STUNNED — SKIPPING TURN', color: '#fde047', life: 1.5, maxLife: 1.5 });
      this.advanceTurn();
      return false;
    }

    const weapon = getWeaponById(tank.weaponId);
    if (!tank.inventory.has(weapon.id)) return false;
    if (this.enforceProgression && !tank.isBot && this.playerProfile && !isWeaponUnlocked(weapon, this.playerProfile)) {
      return false;
    }
    if (weapon.cooldown > 0 && tank.weaponCooldowns) {
      tank.weaponCooldowns.set(weapon.id, weapon.cooldown);
    }

    tank.shotsFired += 1;
    this.phase = 'resolving';
    this.resolveIdleTimer = 0;

    const rad = (tank.angle * Math.PI) / 180;
    const muzzleDist = TANK_RADIUS + 12;
    const mx = tank.x + Math.cos(rad) * muzzleDist;
    const my = tank.y - Math.sin(rad) * muzzleDist;

    tank.recoil = 1.0;
    this.effects.push({
      type: 'muzzle',
      x: mx,
      y: my,
      angle: rad,
      color: weapon.color,
      life: 0.22,
      maxLife: 0.22,
    });
    this.spawnBurstParticles(mx, my, '#fde047', 10, weapon.blastType);
    this.onEvent({
      type: 'log',
      round: this.round,
      kind: 'attack',
      actor: tank.name,
      actorColor: tank.color,
      weaponId: weapon.id,
      weaponName: weapon.name,
      weaponColor: weapon.color,
    });

    const aimOffset = getAimDisruptionOffset(tank, this.rng || Math.random);
    if (aimOffset !== 0) {
      this.floatingTexts.push({ x: tank.x, y: tank.y - 46, text: 'AIM JAMMED!', color: '#818cf8', life: 1.3, maxLife: 1.3 });
    }
    return this.weaponEngine.executeWeaponFire(tank, weapon, aimOffset);
  }

  spawnProjectile(owner, weapon, x, y, vx, vy, overrides = {}) {
    this.projectiles.push(createProjectile(owner, weapon, x, y, vx, vy, overrides));
  }

  update(dt) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clampedDt * 24);
    for (const tank of this.tanks) {
      if (tank.recoil > 0) tank.recoil = Math.max(0, tank.recoil - clampedDt * 4.5);
    }

    this.updateEffects(clampedDt);

    if (this.phase === 'gameover') return;

    for (const tank of this.tanks) {
      if (tank.alive) {
        this.settleTankToGround(tank, clampedDt);
      }
    }

    this.updateCrates(clampedDt);

    if (this.phase === 'aiming') {
      this.turnTimer -= clampedDt;
      if (this.turnTimer <= 0) {
        this.turnTimer = 0;
        this.advanceTurn();
      }
      return;
    }

    for (let i = this.pendingActions.length - 1; i >= 0; i--) {
      const pa = this.pendingActions[i];
      pa.timer -= clampedDt;
      if (pa.timer <= 0) {
        this.pendingActions.splice(i, 1);
        pa.action();
      }
    }

    this.updateBlackHoles(clampedDt);
    this.updateMines(clampedDt);

    const subSteps = 3;
    const subDt = clampedDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.stepProjectiles(subDt);
    }

    if (
      this.projectiles.length === 0 &&
      this.pendingActions.length === 0 &&
      this.blackHoles.length === 0
    ) {
      this.resolveIdleTimer += clampedDt;
      if (this.resolveIdleTimer >= 0.65) {
        this.checkWinOrAdvance();
      }
    } else {
      this.resolveIdleTimer = 0;
    }
  }

  stepProjectiles(dt) {
    stepProjectilesSystem(this, this.weaponEngine, dt);
  }

  updateBlackHoles(dt) {
    for (let i = this.blackHoles.length - 1; i >= 0; i--) {
      const bh = this.blackHoles[i];
      bh.life -= dt;

      for (const tank of this.tanks) {
        if (!tank.alive) continue;
        const dx = bh.x - tank.x;
        const dy = bh.y - tank.y;
        const dist = Math.hypot(dx, dy);
        const radius = bh.pullRadius || 260;
        const strength = bh.pullStrength || 280;
        if (dist < radius && dist > 8) {
          const pull = (1 - dist / radius) * strength * dt;
          tank.x = Math.max(TANK_RADIUS, Math.min(WORLD_WIDTH - TANK_RADIUS, tank.x + (dx / dist) * pull));
          tank.y = Math.max(30, Math.min(BEDROCK_Y - TANK_RADIUS + 1, tank.y + (dy / dist) * pull * 0.5));
        }
      }

      if (bh.life <= 0) {
        this.detonate(bh.x, bh.y, bh.weapon.damage, bh.weapon.blastRadius, bh.weapon.craterRadius, bh.owner, bh.weapon, bh.shotContext);
        this.blackHoles.splice(i, 1);
      }
    }
  }

  detonate(x, y, damage, blastRadius, craterRadius, owner, weapon, shotContext = null, tag = null) {
    resolveExplosion(this, { x, y, damage, blastRadius, craterRadius, owner, weapon, shotContext, tag });
  }

  applyDamageToTank(tank, dmg, attacker, tag = null, weapon = null) {
    if (!tank.alive || dmg <= 0) return;

    const statusArmorMult = getArmorMultiplierFromStatuses(tank);
    const scaled = Math.round(dmg * statusArmorMult);
    const effectiveDmg = tank.dmgResist ? Math.max(1, Math.round(scaled * (1 - tank.dmgResist))) : scaled;
    if (!(weapon && weapon.specialEffect === 'MARKED')) {
      consumeMarkedStatus(tank);
    }
    let remaining = effectiveDmg;
    if (tank.shield > 0 && !(weapon && weapon.bypassShield)) {
      const absorbed = Math.min(tank.shield, remaining);
      tank.shield -= absorbed;
      remaining -= absorbed;
    }

    tank.hp = Math.max(0, tank.hp - remaining);

    if (attacker && attacker.id !== tank.id) {
      attacker.damageDealt += effectiveDmg;
      attacker.shotsHit += 1;
    }

    this.floatingTexts.push({
      x: tank.x + ((this.rng ? this.rng() : Math.random()) - 0.5) * 14,
      y: tank.y - 26,
      text: tag ? `${tag} -${effectiveDmg}` : `-${effectiveDmg}`,
      color: tank.id === (attacker && attacker.id) ? '#fbbf24' : '#f43f5e',
      life: 1.25,
      maxLife: 1.25,
    });

    if (tank.hp <= 0) {
      tank.alive = false;
      if (attacker && attacker.id !== tank.id) {
        attacker.kills += 1;
      }
      this.onEvent({
        type: 'log',
        round: this.round,
        kind: 'ko',
        actor: attacker ? attacker.name : 'Terrain',
        actorColor: attacker ? attacker.color : '#94a3b8',
        target: tank.name,
        targetColor: tank.color,
      });
      this.spawnBurstParticles(tank.x, tank.y, tank.color, 44, 'fire');
      this.effects.push({
        type: 'explosion',
        blastType: 'fire',
        x: tank.x,
        y: tank.y,
        radius: 62,
        color: tank.color,
        life: 0.7,
        maxLife: 0.7,
      });
      this.floatingTexts.push({
        x: tank.x,
        y: tank.y - 46,
        text: `${tank.name} DESTROYED!`,
        color: '#ffffff',
        life: 1.9,
        maxLife: 1.9,
      });
    }
  }

  findTankCollision(x, y, ownerId, age) {
    for (const tank of this.tanks) {
      if (!tank.alive) continue;
      if (tank.id === ownerId && age < 0.16) continue;
      if (Math.hypot(tank.x - x, tank.y - y) <= TANK_RADIUS + 3) {
        return tank;
      }
    }
    return null;
  }

  spawnBurstParticles(x, y, color, count, blastType = 'standard') {
    this.particles.push(...buildTypedParticles(x, y, color, count, blastType));
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.vy += GRAVITY * 0.55 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 32 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  maybeSpawnCrate() {
    if (!this.cratesEnabled || this.crates.length >= 2) return;
    const r = this.rng || Math.random;
    if (r() > 0.42) return;
    const x = 140 + r() * (WORLD_WIDTH - 280);
    const kinds = ['heal', 'shield', 'weapon', 'fuel'];
    const kind = kinds[Math.floor(r() * kinds.length)];
    this.crates.push({ x, y: -20, vy: 68, kind, landed: false });
  }

  updateCrates(dt) {
    for (const c of this.crates) {
      if (!c.landed) {
        c.y += c.vy * dt;
        const surf = Math.min(BEDROCK_Y, this.terrain.findSurfaceY(c.x, Math.max(0, c.y)));
        if (c.y + 12 >= surf) {
          c.y = surf - 12;
          c.landed = true;
        }
      } else {
        const surf = Math.min(BEDROCK_Y, this.terrain.findSurfaceY(c.x, Math.max(0, c.y - 10)));
        c.y = surf - 12;
      }
    }
    for (const tank of this.tanks) {
      if (tank.alive) this.checkCratePickups(tank);
    }
  }

  checkCratePickups(tank) {
    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      if (Math.hypot(tank.x - c.x, tank.y - c.y) <= TANK_RADIUS + 18) {
        if (c.kind === 'heal') {
          tank.hp = Math.min(tank.maxHp, tank.hp + 35);
          this.floatingTexts.push({ x: tank.x, y: tank.y - 34, text: '+35 HP', color: '#4ade80', life: 1.5, maxLife: 1.5 });
        } else if (c.kind === 'shield') {
          tank.shield = Math.min(80, tank.shield + 30);
          this.floatingTexts.push({ x: tank.x, y: tank.y - 34, text: '+30 SHIELD', color: '#38bdf8', life: 1.5, maxLife: 1.5 });
        } else if (c.kind === 'fuel') {
          tank.fuel = Math.min(TANK_MAX_FUEL, tank.fuel + 60);
          this.floatingTexts.push({ x: tank.x, y: tank.y - 34, text: '+60 FUEL', color: '#fb923c', life: 1.5, maxLife: 1.5 });
        } else {
          const r = this.rng || Math.random;
          const rare = WEAPONS.filter((w) => w.tier === 'Legendary' || w.tier === 'High');
          const pick = rare[Math.floor(r() * rare.length)] || WEAPONS[0];
          tank.inventory.add(pick.id);
          tank.weaponId = pick.id;
          this.floatingTexts.push({ x: tank.x, y: tank.y - 34, text: `+${pick.name.toUpperCase()}`, color: '#facc15', life: 1.8, maxLife: 1.8 });
        }
        if (this.sound) this.sound.playPickup();
        this.crates.splice(i, 1);
      }
    }
  }

  checkWinOrAdvance() {
    const aliveTanks = this.tanks.filter((t) => t.alive);

    if (aliveTanks.length === 0) {
      this.phase = 'gameover';
      this.winner = { type: 'draw', label: 'DRAW — MUTUAL DESTRUCTION', color: '#cbd5e1' };
      this.onEvent({ type: 'gameOver', winner: this.winner });
      return;
    }

    if (this.mode === 'teams') {
      const aliveTeams = new Set(aliveTanks.map((t) => t.team));
      if (aliveTeams.size === 1) {
        const team = [...aliveTeams][0];
        const tc = TEAM_COLORS[team];
        this.phase = 'gameover';
        this.winner = { type: 'team', label: `${tc.name.toUpperCase()} VICTORY!`, color: tc.primary };
        this.onEvent({ type: 'gameOver', winner: this.winner });
        return;
      }
    } else if (aliveTanks.length === 1) {
      const w = aliveTanks[0];
      this.phase = 'gameover';
      this.winner = { type: 'player', label: `${w.name.toUpperCase()} WINS!`, color: w.color };
      this.onEvent({ type: 'gameOver', winner: this.winner });
      return;
    }

    this.advanceTurn();
  }

  addHazardZone(zone) {
    if (!zone) return;
    if (this.hazards.length >= 12) this.hazards.shift();
    this.hazards.push(zone);
  }

  addPortalPair(pair) {
    if (!pair) return;
    if (this.portals.length >= 2) this.portals.shift();
    this.portals.push(pair);
  }

  addMine(mine) {
    if (!mine) return;
    if (this.mines.length >= 16) this.mines.shift();
    this.mines.push(mine);
  }

  updateMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (m.armTimer > 0) m.armTimer = Math.max(0, m.armTimer - dt);
      const surf = Math.min(BEDROCK_Y - 4, this.terrain.findSurfaceY(m.x, Math.max(0, m.y - 16)));
      m.y = surf - 4;
      if (m.armTimer <= 0) {
        const triggered = this.tanks.find(
          (t) => t.alive && (t.id !== m.ownerId || m.ageTurns > 0) && Math.hypot(t.x - m.x, t.y - m.y) <= (m.triggerRadius || 28) + TANK_RADIUS
        );
        if (triggered) {
          this.mines.splice(i, 1);
          this.detonate(m.x, m.y, m.damage, m.blastRadius, m.craterRadius, m.owner, m.weapon, m.shotContext, 'MINE');
        }
      }
    }
  }

  checkMineTriggers(tank) {
    if (!tank || !tank.alive || this.mines.length === 0) return;
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (m.armTimer > 0) continue;
      if (m.ownerId === tank.id && (m.ageTurns || 0) <= 0) continue;
      if (Math.hypot(tank.x - m.x, tank.y - m.y) <= (m.triggerRadius || 28) + TANK_RADIUS) {
        this.mines.splice(i, 1);
        this.detonate(m.x, m.y, m.damage, m.blastRadius, m.craterRadius, m.owner, m.weapon, m.shotContext, 'MINE');
      }
    }
  }

  advanceTurn() {
    const n = this.tanks.length;
    let next = (this.currentTurnIndex + 1) % n;
    let looped = next <= this.currentTurnIndex;
    for (let tries = 0; tries < n; tries++) {
      if (this.tanks[next].alive) break;
      next = (next + 1) % n;
      if (next === 0) looped = true;
    }

    if (looped) {
      this.round += 1;
      this.rollWind();
      this.maybeSpawnCrate();
    }

    this.currentTurnIndex = next;
    const active = this.getActiveTank();
    if (active) {
      active.fuel = active.maxFuel || TANK_MAX_FUEL;
      if (active.weaponCooldowns) {
        for (const [wid, cd] of active.weaponCooldowns.entries()) {
          if (cd <= 1) active.weaponCooldowns.delete(wid);
          else active.weaponCooldowns.set(wid, cd - 1);
        }
      }
      processTurnStartStatuses(this, active);
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        if (active.alive && Math.hypot(active.x - h.x, active.y - h.y) <= h.radius + TANK_RADIUS) {
          if (h.kind === 'fire') {
            applyStatusEffect(active, STATUS_TYPES.FIRE, { duration: 2, tickDamage: h.damage || 7, attacker: h.owner });
          } else if (h.kind === 'sand') {
            applyStatusEffect(active, STATUS_TYPES.SLOW, { duration: 1 });
            if (h.damage > 0) this.applyDamageToTank(active, h.damage, h.owner, 'SAND', h.weapon);
          } else if (h.kind === 'aura') {
            const healAmt = Math.max(1, h.healPerTurn || 5);
            const actual = Math.min(healAmt, Math.max(0, active.maxHp - active.hp));
            active.hp = Math.min(active.maxHp, active.hp + healAmt);
            if (actual > 0) {
              this.floatingTexts.push({ x: active.x, y: active.y - 34, text: `+${actual} HP`, color: '#4ade80', life: 1.4, maxLife: 1.4 });
            }
          } else if (h.kind === 'beacon' && active.id !== h.ownerId) {
            applyStatusEffect(active, STATUS_TYPES.MARKED, { duration: 2, attacker: h.owner });
            this.floatingTexts.push({ x: active.x, y: active.y - 38, text: 'BEACON MARKED!', color: '#fbbf24', life: 1.4, maxLife: 1.4 });
          }
        }
        h.turnsLeft -= 1;
        if (h.turnsLeft <= 0) this.hazards.splice(i, 1);
      }
      for (let i = this.portals.length - 1; i >= 0; i--) {
        this.portals[i].turnsLeft -= 1;
        if (this.portals[i].turnsLeft <= 0) this.portals.splice(i, 1);
      }
      for (let i = this.mines.length - 1; i >= 0; i--) {
        const m = this.mines[i];
        m.ageTurns = (m.ageTurns || 0) + 1;
        if (m.ageTurns > 6) this.mines.splice(i, 1);
      }
    }
    this.phase = 'aiming';
    this.turnTimer = this.turnDuration;
    this.onEvent({ type: 'turnStart', tank: active });
  }
}
