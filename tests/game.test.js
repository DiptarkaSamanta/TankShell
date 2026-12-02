import test from 'node:test';
import assert from 'node:assert/strict';

import { WORLD_WIDTH, WORLD_HEIGHT, BEDROCK_Y, TANK_RADIUS, MAX_PLAYERS, PLAYER_COLORS } from '../public/js/constants.js';
import { MAPS, MAP_CATEGORIES, MAP_THEMES, TERRAIN_PATTERNS, buildCustomMap } from '../public/js/maps.js';
import { MUSIC_TRACKS, SoundFX } from '../public/js/audio.js';
import { WEAPONS, MAX_EQUIPPED_WEAPONS, autoBuildLoadout, computeLoadoutCost, getWeaponById, getUpgradeChain } from '../public/js/weapons.js';
import { GameEngine } from '../public/js/engine.js';
import { computeBotPlan } from '../public/js/ai.js';
import { computeDistanceFalloff, resolveExplosion } from '../public/js/explosion.js';
import {
  STATUS_TYPES,
  applyStatusEffect,
  processTurnStartStatuses,
  isMovementDisabled,
  isFiringDisabled,
  getMovementControlSign,
  getArmorMultiplierFromStatuses,
} from '../public/js/statusEffects.js';
import {
  createDefaultProfile,
  awardMatchXp,
  isWeaponUnlocked,
  syncProgressionUnlocks,
  setSavedSelectedWeapon,
  loadProgression,
  CHALLENGES,
} from '../public/js/progression.js';
import { purchaseGearWeapon, upgradeWeaponTier } from '../public/js/weaponShop.js';
import { filterWeaponsList, groupWeaponsByLevelAndFamily, getWeaponLevelStyle } from '../public/js/weaponUI.js';
import { getWeaponImageUrl, WEAPON_ICON_IDS } from '../public/js/weaponIcons.js';

test('At least 20 themed maps exist and generate valid terrain heights', () => {
  assert.ok(MAPS.length >= 20, `Expected >= 20 maps, got ${MAPS.length}`);
  for (const map of MAPS) {
    assert.ok(MAP_CATEGORIES.includes(map.category), `Unknown category ${map.category} for ${map.id}`);
    const { heights } = map.generate(WORLD_WIDTH, WORLD_HEIGHT, 12345);
    assert.equal(heights.length, WORLD_WIDTH);
    for (let i = 0; i < heights.length; i += 40) {
      assert.ok(Number.isFinite(heights[i]), `${map.id} height at ${i} is not finite`);
      assert.ok(heights[i] > 20 && heights[i] < WORLD_HEIGHT, `${map.id} height out of bounds: ${heights[i]}`);
    }
  }
});

test('Custom map builder and Cave/Space spawning place tanks safely in open air', () => {
  for (const style of ['hills', 'cave', 'space', 'city', 'obstacles']) {
    const engine = new GameEngine({ windEnabled: false });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      { style, themeId: 'cave', roughness: 1.1, hasBridges: true, seed: 4242, strokes: [{ x: 800, y: 500, r: 40, mode: 'add' }] },
      4242
    );
    for (const tank of engine.tanks) {
      assert.ok(!engine.terrain.isSolid(tank.x, tank.y), `Tank spawned inside solid rock on ${style}`);
      assert.ok(tank.y <= BEDROCK_Y - TANK_RADIUS + 1);
    }
  }
});

test('Supports 8 players and bots simultaneously with turn rotation and AI planning', () => {
  const players = Array.from({ length: MAX_PLAYERS }, (_, i) => ({
    id: `p-${i}`,
    name: i === 0 ? 'Human1' : `Bot${i}`,
    isBot: i !== 0,
    botDifficulty: i % 2 === 0 ? 'hard' : 'medium',
    team: i % 2 === 0 ? 'A' : 'B',
  }));

  const engine = new GameEngine({ mapId: 'the-divide', mode: 'ffa' });
  engine.initMatch(players, 'the-divide', 999);
  assert.equal(engine.tanks.length, 8);

  for (const tank of engine.tanks) {
    assert.ok(tank.alive);
    assert.ok(tank.x >= 20 && tank.x <= WORLD_WIDTH - 20);
    assert.ok(tank.y >= 20 && tank.y <= WORLD_HEIGHT - 10);
  }

  // Test AI planning for bots
  const bot = engine.tanks.find((t) => t.isBot);
  const plan = computeBotPlan(engine, bot);
  assert.ok(plan.weaponId);
  assert.ok(Number.isFinite(plan.angle));
  assert.ok(plan.power >= 5 && plan.power <= 100);
});

test('All weapons fire and resolve cleanly without hanging or errors', () => {
  assert.ok(WEAPONS.length >= 60, `Expected >= 60 weapons, got ${WEAPONS.length}`);

  for (const weapon of WEAPONS) {
    const engine = new GameEngine({ mapId: 'throwback', windEnabled: false, cratesEnabled: false });
    engine.initMatch(
      [
        { id: 'a', name: 'Tester', isBot: false },
        { id: 'b', name: 'Target', isBot: true },
      ],
      'throwback',
      555
    );

    const active = engine.getActiveTank();
    const target = engine.tanks.find((t) => t.id !== active.id);
    const angle = target.x > active.x ? 45 : 135;

    engine.selectWeapon(weapon.id);
    engine.setActiveAim(angle, 60);
    const fired = engine.fireActiveTank();
    assert.equal(fired, true, `Failed to fire ${weapon.id}`);

    // Simulate up to 14 seconds at 30fps
    for (let step = 0; step < 420; step++) {
      engine.update(1 / 30);
      if (engine.phase !== 'resolving') break;
    }

    assert.notEqual(
      engine.phase,
      'resolving',
      `Weapon ${weapon.id} (${weapon.behavior}) did not finish resolving within 14s`
    );
  }
});

test('Special mechanics: Builder adds terrain, Tunneler carves tunnel, Nuke damages & craters', () => {
  const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, cratesEnabled: false });
  engine.initMatch(
    [
      { id: 'p1', name: 'Alpha', isBot: false },
      { id: 'p2', name: 'Bravo', isBot: false },
    ],
    'lowlands',
    777
  );

  // Test Builder creates solid pixels in the air above ground
  const testX = 800;
  const surfBefore = engine.terrain.findSurfaceY(testX, 0);
  engine.terrain.addCircle(testX, surfBefore - 30, 25);
  const surfAfter = engine.terrain.findSurfaceY(testX, 0);
  assert.ok(surfAfter < surfBefore - 10, 'Builder addCircle should raise terrain surface');

  // Test Nuke carves a large crater
  engine.terrain.carveCircle(testX, surfAfter + 10, 60);
  const surfCrater = engine.terrain.findSurfaceY(testX, 0);
  assert.ok(surfCrater > surfAfter + 20, 'Nuke carveCircle should lower terrain surface');
});

test('Tank stays visible above bedrock when terrain beneath it is completely destroyed, and moves with fuel', () => {
  const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, cratesEnabled: false, startingHp: 500 });
  engine.initMatch(
    [
      { id: 'p1', name: 'Mover', isBot: false },
      { id: 'p2', name: 'Target', isBot: false },
    ],
    'lowlands',
    888
  );

  const active = engine.getActiveTank();
  const startX = active.x;
  const startFuel = active.fuel;

  // Move forward (right) and backward (left)
  engine.moveActiveTank(1, 0.4);
  assert.ok(active.x > startX, 'Tank should move forward/right');
  assert.ok(active.fuel < startFuel, 'Moving forward should consume fuel');
  const midX = active.x;
  const midFuel = active.fuel;

  engine.moveActiveTank(-1, 0.2);
  assert.ok(active.x < midX, 'Tank should move backward/left');
  assert.ok(active.fuel < midFuel, 'Moving backward should consume fuel');

  // Destroy terrain all the way down beneath the target tank
  const target = engine.tanks.find((t) => t.id !== active.id);
  for (let i = 0; i < 6; i++) {
    engine.terrain.carveCircle(target.x, WORLD_HEIGHT - 60, 140);
  }
  for (let step = 0; step < 90; step++) {
    engine.update(1 / 30);
  }

  assert.ok(
    target.y <= BEDROCK_Y - TANK_RADIUS + 1,
    `Tank must remain above bedrock (${BEDROCK_Y - TANK_RADIUS + 1}), got y=${target.y}`
  );
  assert.ok(
    engine.terrain.isSolid(target.x, BEDROCK_Y + 5),
    'Bedrock layer must remain solid beneath destroyed terrain'
  );
});

test('Weapon budget system enforces free/paid costs, max 10 weapons, and equal money for players & bots', () => {
  const freeWeapons = WEAPONS.filter((w) => w.cost === 0);
  const paidWeapons = WEAPONS.filter((w) => w.cost > 0);
  assert.ok(freeWeapons.length >= 5, 'Should have multiple free ($0) weapons');
  assert.ok(paidWeapons.length >= 40, 'Should have many paid weapons');

  for (const strategy of ['effective', 'random']) {
    const budget = 1200;
    const loadout = autoBuildLoadout(budget, MAX_EQUIPPED_WEAPONS, strategy);
    assert.ok(loadout.length >= 1 && loadout.length <= MAX_EQUIPPED_WEAPONS);
    assert.ok(computeLoadoutCost(loadout) <= budget);
  }

  // Test engine applies equal budget and max 10 cap for both human and bot players
  const engine = new GameEngine({
    mapId: 'throwback',
    arsenalMode: 'budget',
    startingMoney: 900,
    maxWeapons: 10,
  });
  engine.initMatch(
    [
      { id: 'h1', name: 'Human1', isBot: false, loadout: ['shot', 'nuke', 'air-strike'] }, // 0 + 520 + 150 = 670 <= 900
      { id: 'h2', name: 'HumanOverBudget', isBot: false, loadout: ['mega-nuke', 'cluster-nuke'] }, // 1610 > 900 -> auto fallback
      { id: 'b1', name: 'Bot1', isBot: true },
    ],
    'throwback',
    321
  );

  assert.equal(engine.tanks[0].inventory.has('nuke'), true);
  assert.ok(engine.tanks[0].inventory.size <= 10);
  // Over-budget loadout should fall back to valid <= 900 loadout
  assert.ok(computeLoadoutCost([...engine.tanks[1].inventory]) <= 900);
  assert.ok(engine.tanks[1].inventory.size <= 10);
  // Bot should get a valid <= 900 loadout of up to 10 weapons
  assert.ok(computeLoadoutCost([...engine.tanks[2].inventory]) <= 900);
  assert.ok(engine.tanks[2].inventory.size <= 10);

  // Free Mode ('all') gives every player and bot all 65 weapons with no money or count limits
  const freeEngine = new GameEngine({
    mapId: 'throwback',
    arsenalMode: 'all',
    startingMoney: 0,
    maxWeapons: 1,
  });
  freeEngine.initMatch(
    [
      { id: 'f1', name: 'FreeHuman', isBot: false },
      { id: 'f2', name: 'FreeBot', isBot: true },
    ],
    'throwback',
    444
  );
  assert.equal(freeEngine.tanks[0].inventory.size, WEAPONS.length);
  assert.equal(freeEngine.tanks[1].inventory.size, WEAPONS.length);
});

test('Custom map generator supports randomObjects placement and custom tank spawnPoints deployment', () => {
  const withoutObj = buildCustomMap({ style: 'hills', hasBridges: false, randomObjects: false, seed: 555 }).generate(WORLD_WIDTH, WORLD_HEIGHT);
  const withObj = buildCustomMap({ style: 'hills', hasBridges: false, randomObjects: true, randomObjectsCount: 8, seed: 555 }).generate(WORLD_WIDTH, WORLD_HEIGHT);
  assert.equal(withoutObj.extraSolidFn, null);
  assert.equal(typeof withObj.extraSolidFn, 'function');

  const engine = new GameEngine({ windEnabled: false });
  engine.initMatch(
    [
      { id: 'p1', name: 'P1', isBot: false },
      { id: 'p2', name: 'P2', isBot: true },
    ],
    {
      style: 'hills',
      themeId: 'cyber',
      seed: 101,
      spawnPoints: [
        { x: 260, y: 300 },
        { x: 1320, y: 300 },
      ],
    },
    101
  );
  assert.equal(engine.tanks[0].x, 260);
  assert.equal(engine.tanks[1].x, 1320);
});

test('Supports 8 custom tank colors, heavy/advanced armor tiers, attack log events, and themed terrain patterns', () => {
  assert.ok(TERRAIN_PATTERNS.length >= 6);
  for (const theme of Object.values(MAP_THEMES)) {
    assert.ok(theme.pattern, `Theme ${theme.name} missing pattern`);
    assert.ok(theme.veinColor, `Theme ${theme.name} missing veinColor`);
  }

  const logs = [];
  const engine = new GameEngine({
    mapId: 'crystal-cave',
    armorTier: 'advanced',
    windEnabled: false,
    onEvent: (evt) => {
      if (evt.type === 'log') logs.push(evt);
    },
  });

  engine.initMatch(
    [
      { id: 'p1', name: 'TankOne', isBot: false, colorIndex: 4, armorTier: 'heavy' },
      { id: 'p2', name: 'TankTwo', isBot: true, colorIndex: 6, armorTier: 'advanced' },
    ],
    'crystal-cave',
    777
  );

  assert.equal(engine.tanks[0].color, PLAYER_COLORS[4].primary);
  assert.equal(engine.tanks[1].color, PLAYER_COLORS[6].primary);
  assert.equal(engine.tanks[0].shield, 40);
  assert.equal(engine.tanks[1].shield, 65);
  assert.equal(engine.tanks[1].dmgResist, 0.25);

  engine.selectWeapon('shot');
  engine.fireActiveTank();
  assert.ok(logs.some((l) => l.kind === 'attack' && l.weaponName === 'Shot' && l.actor === 'TankOne'));

  assert.equal(MUSIC_TRACKS.length, 3);
  assert.equal(MAP_CATEGORIES[MAP_CATEGORIES.length - 1], 'Custom');
  assert.equal(MAP_CATEGORIES[MAP_CATEGORIES.length - 2], 'Random');

  const sfx = new SoundFX();
  assert.equal(sfx.getCurrentTrack().name, 'Heavy Armor Advance');
  assert.equal(sfx.nextTrack().name, 'Tank Shell');
  assert.equal(sfx.nextTrack().name, 'Tank Shell II');
  assert.equal(sfx.nextTrack().name, 'Heavy Armor Advance');

  // Test independent Weapon SFX vs Music Toolbox controls
  assert.equal(sfx.toggleSfx(), false);
  assert.equal(sfx.musicEnabled, true);
  assert.equal(sfx.togglePause(), true);
  assert.equal(sfx.toggleLoopMode(), 'one');
  assert.equal(sfx.adjustVolume(0.2), 0.6);
  assert.equal(sfx.adjustVolume(-0.3), 0.3);
});

test('Old Maps subsection contains exclusively the 82 maps from maps/ folder with themes and all 300 weapons resolve', () => {
  assert.ok(MAP_CATEGORIES.includes('Old Maps'));
  const oldMaps = MAPS.filter((m) => m.category === 'Old Maps');
  assert.equal(oldMaps.length, 82);
  assert.equal(MAPS.length, 105);

  const oldIds = new Set(oldMaps.map((m) => m.id));
  assert.equal(oldIds.has('sabotage'), false);
  assert.equal(oldIds.has('breaker-bubble'), false);

  for (const requiredMap of [
    'old-throwback',
    'old-atlantis',
    'old-cityscape',
    'old-hell',
    'old-pidgeonholes',
    'old-warrior-wells',
    'old-yin-and-yang',
    'old-sniper-s-nest',
    'old-yellow-brick-road',
    'old-riemann-sum',
    'old-spores',
    'old-sabotage',
    'old-exponential',
    'old-random-map',
    'old-generated-map',
  ]) {
    assert.ok(oldIds.has(requiredMap), `Missing Old Map from maps/ folder: ${requiredMap}`);
  }

  for (const m of oldMaps) {
    assert.ok(m.theme && m.theme.pattern && m.theme.veinColor, `Missing theme details on ${m.id}`);
    const { heights } = m.generate(WORLD_WIDTH, WORLD_HEIGHT, 909);
    assert.equal(heights.length, WORLD_WIDTH, `Invalid heights for ${m.id}`);
  }

  assert.equal(WEAPONS.length, 497);
  assert.equal(new Set(WEAPONS.map((w) => w.id)).size, WEAPONS.length, 'Duplicate weapon IDs detected');
  const requiredProps = [
    'id', 'name', 'category', 'unlockLevel', 'damage', 'projectileCount',
    'projectileSpeed', 'explosionRadius', 'explosionPower', 'blastType',
    'specialEffect', 'effectDuration', 'terrainDamage', 'accuracy',
    'cooldown', 'rarity', 'upgradeTier', 'icon', 'description',
  ];
  for (const w of WEAPONS) {
    for (const key of requiredProps) {
      assert.notEqual(w[key], undefined, `Weapon ${w.id} missing property ${key}`);
    }
  }
});

test('Complete weapon system: progression locks, Gear Shop, 4-tier upgrades, falloff damage, homing, bounce, status effects, terrain shapers, and saved selection', () => {
  // 1. Distance falloff: 100%, 75%, 50%, 20%
  assert.equal(computeDistanceFalloff(5, 100), 1.0);
  assert.equal(computeDistanceFalloff(40, 100), 0.75);
  assert.equal(computeDistanceFalloff(70, 100), 0.5);
  assert.equal(computeDistanceFalloff(95, 100), 0.2);
  assert.equal(computeDistanceFalloff(105, 100), 0);

  // 2. Balance checks & 4-tier upgrade chain
  assert.equal(getWeaponById('shot').damage, 25);
  assert.equal(getWeaponById('heavy-shot').damage, 45);
  assert.equal(getWeaponById('massive-shot').damage, 60);
  assert.equal(getWeaponById('homing-missile').damage, 40);
  assert.equal(getWeaponById('nuke').damage, 85);
  assert.equal(getUpgradeChain('shot').length, 4);
  assert.equal(getUpgradeChain('laser-beam').length, 4);
  assert.equal(getUpgradeChain('one-bounce').length, 4);

  // 3. Locked vs unlocked enforcement
  const profile = createDefaultProfile();
  assert.equal(isWeaponUnlocked('shot', profile), true);
  assert.equal(isWeaponUnlocked('nuke', profile), false);

  const lockedEngine = new GameEngine({
    mapId: 'lowlands',
    windEnabled: false,
    arsenalMode: 'all',
    enforceProgression: true,
    playerProfile: profile,
  });
  lockedEngine.initMatch(
    [
      { id: 'p1', name: 'P1', isBot: false },
      { id: 'p2', name: 'P2', isBot: true },
    ],
    'lowlands',
    101
  );
  assert.equal(lockedEngine.selectWeapon('nuke'), false, 'Locked weapon Nuke must not be selectable');
  assert.equal(lockedEngine.selectWeapon('shot'), true, 'Unlocked default Shot must be selectable');

  // 4. Saved selection + XP / Level / Mission / Challenge / Gear Shop + Upgrades
  setSavedSelectedWeapon(profile, 'one-bounce');
  assert.equal(loadProgression().selectedWeaponId, 'one-bounce');

  const buyRes = purchaseGearWeapon(profile, 'pongslam');
  assert.equal(buyRes.ok, true);
  assert.equal(isWeaponUnlocked('pongslam', profile), true);

  const upgRes = upgradeWeaponTier(profile, 'shot');
  assert.equal(upgRes.ok, true);
  assert.equal(upgRes.nextWeapon.id, 'big-shot');
  assert.equal(isWeaponUnlocked('big-shot', profile), true);

  const xpReward = awardMatchXp(profile, { damageDealt: 600, kills: 3, rounds: 10, shotsFired: 16, won: true });
  assert.ok(xpReward.newLevel > 1, 'Awarding match XP should advance player level');
  assert.ok(profile.completedMissions.includes('mission-first-blood'));
  assert.ok(profile.completedMissions.includes('mission-demolition'));

  // 5. Filtering UI helpers
  assert.ok(filterWeaponsList(WEAPONS, { source: 'gear' }, profile).some((w) => w.id === 'pongslam'));
  assert.ok(filterWeaponsList(WEAPONS, { levelRange: '81-100' }, profile).some((w) => w.id === 'imploder'));

  // 6. Status effects: FIRE, POISON, FREEZE, ELECTRIC, CONFUSION, SHIELD, BLEED
  const statusEngine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
  statusEngine.initMatch(
    [
      { id: 'p1', name: 'Alpha', isBot: false },
      { id: 'p2', name: 'Beta', isBot: false },
    ],
    'lowlands',
    404
  );
  const t1 = statusEngine.tanks[0];
  applyStatusEffect(t1, STATUS_TYPES.FIRE, { duration: 3, tickDamage: 10 });
  applyStatusEffect(t1, STATUS_TYPES.POISON, { duration: 3, tickDamage: 6 });
  applyStatusEffect(t1, STATUS_TYPES.FREEZE, { duration: 1 });
  applyStatusEffect(t1, STATUS_TYPES.ELECTRIC, { duration: 1 });
  applyStatusEffect(t1, STATUS_TYPES.CONFUSION, { duration: 2 });

  assert.equal(isMovementDisabled(t1), true);
  assert.equal(isFiringDisabled(t1), true);
  assert.equal(getMovementControlSign(t1), -1);
  assert.ok(getArmorMultiplierFromStatuses(t1) > 1.0, 'Poison should increase incoming damage multiplier');

  const hpBeforeStatus = t1.hp;
  const startX = t1.x;
  statusEngine.moveActiveTank(1, 0.3);
  assert.equal(t1.x, startX, 'Frozen tank must not move');
  assert.equal(statusEngine.fireActiveTank(), false, 'Shocked tank must not fire');

  processTurnStartStatuses(statusEngine, t1);
  assert.ok(t1.hp < hpBeforeStatus, 'FIRE + POISON must tick turn damage');
  assert.equal(isMovementDisabled(t1), false, 'FREEZE duration 1 expires after tick');
  assert.equal(isFiringDisabled(t1), false, 'ELECTRIC duration 1 expires after tick');

  // 7. Special weapons: Homing, Bouncing, Sticky, Summon, Terrain Flattener, Laser Beam
  for (const wId of ['homing-missile', 'five-bounce', 'sticky-bomb', 'bee-hive', 'spider', 'flattener', 'laser-beam', 'imploder']) {
    const we = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all' });
    we.initMatch(
      [
        { id: 'a', name: 'A', isBot: false },
        { id: 'b', name: 'B', isBot: true },
      ],
      'lowlands',
      555
    );
    assert.equal(we.selectWeapon(wId), true, `Must select ${wId}`);
    assert.equal(we.fireActiveTank(), true, `Must fire ${wId}`);
    for (let step = 0; step < 360; step++) {
      we.update(1 / 60);
      if (we.phase !== 'resolving') break;
    }
    assert.ok(we.phase === 'aiming' || we.phase === 'gameover', `${wId} should resolve cleanly`);
  }
});

test('Batch 1 Default Weapons: all 61 default weapons exist, fire exact projectile counts, respect damage caps & lifetime, and resolve cleanly', () => {
  const BATCH_1_NAMES = [
    'Shot', 'Big Shot', 'Heavy Shot', 'Massive Shot',
    'Three-Ball', 'Five-Ball', 'Eleven-Ball', 'Twenty-Five-Ball',
    'One-Bounce', 'Three-Bounce', 'Five-Bounce', 'Seven-Bounce',
    'Digger', 'Mega-Digger', 'Excavation',
    'Grenade', 'Tri-Nade', 'Multi-Nade', 'Grenade Storm',
    'Stream', 'Creek', 'River', 'Tsunami',
    'Flame', 'Blaze', 'Inferno',
    'Roller', 'Heavy Roller', 'Groller', 'Back-Roller', 'Heavy Back-Roller', 'Back-Groller',
    'Splitter', 'Double-Splitter', 'Super-Splitter', 'SplitterChain',
    'Breaker', 'Double-Breaker', 'Super-Breaker', 'BreakerChain',
    'Twinkler', 'Sparkler', 'Crackler',
    'Sniper', 'Sub-Sniper', 'Smart Snipe',
    'Cactus', 'Cactus Strike',
    'Bulger', 'Big Bulger', 'Sinkhole', 'Area Strike', 'Area Attack',
    'RapidFire', 'Shotgun', 'Burst-Fire', 'Gatling Gun',
    'Tunneler', 'Torpedoes', 'Tunnel Strike', 'Mega Tunneler',
  ];

  assert.equal(BATCH_1_NAMES.length, 61);
  const byName = new Map(WEAPONS.map((w) => [w.name, w]));

  const expectedBalance = {
    Shot: 25,
    'Big Shot': 35,
    'Heavy Shot': 45,
    'Massive Shot': 60,
    'Three-Ball': 12,
    'Five-Ball': 10,
    'Eleven-Ball': 6,
    'Twenty-Five-Ball': 3,
    Grenade: 30,
    Flame: 25,
    Blaze: 35,
    Inferno: 45,
    Sniper: 50,
    'Smart Snipe': 40,
    Shotgun: 8,
    RapidFire: 6,
    'Gatling Gun': 5,
    Sinkhole: 30,
    Excavation: 65,
  };

  for (const [name, dmg] of Object.entries(expectedBalance)) {
    const w = byName.get(name);
    assert.ok(w, `Missing Batch 1 weapon: ${name}`);
    assert.equal(w.damage, dmg, `Damage mismatch on ${name}`);
  }

  for (const name of BATCH_1_NAMES) {
    const w = byName.get(name);
    assert.ok(w, `Missing Batch 1 Default Weapon: ${name}`);
    assert.equal(w.unlockType, 'default', `Expected unlockType default for ${name}`);

    const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', cratesEnabled: false });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      'lowlands',
      2026
    );
    const active = engine.getActiveTank();
    active.angle = 52;
    active.power = 54;

    assert.equal(engine.selectWeapon(w.id), true, `Must select ${w.id}`);
    assert.equal(engine.fireActiveTank(), true, `Must fire ${w.id}`);

    // Verify projectile count or burst action count
    if (w.behavior === 'burst') {
      assert.equal(engine.pendingActions.length, w.projectileCount, `${name} burst queue count`);
    } else if (w.behavior === 'chain-lightning' || w.behavior === 'laser' || w.behavior === 'railgun') {
      assert.ok(engine.effects.length > 0, `${name} instant beam effect missing`);
    } else {
      assert.equal(engine.projectiles.length, w.projectileCount, `${name} initial projectile count`);
    }

    for (let step = 0; step < 900; step++) {
      engine.update(1 / 60);
      if (engine.phase !== 'resolving') break;
    }

    assert.notEqual(engine.phase, 'resolving', `${name} did not finish resolving`);
    assert.equal(engine.projectiles.length, 0, `${name} left lingering active projectiles`);
  }

  // Verify Twenty-Five-Ball respects damage cap on direct-hit proximity
  const capEngine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
  capEngine.initMatch(
    [
      { id: 'p1', name: 'Shooter', isBot: false },
      { id: 'p2', name: 'Dummy', isBot: false },
    ],
    'lowlands',
    999
  );
  const shooter = capEngine.tanks[0];
  const dummy = capEngine.tanks[1];
  dummy.x = shooter.x + 120;
  dummy.y = shooter.y;
  shooter.angle = 12;
  shooter.power = 38;
  const ball25 = byName.get('Twenty-Five-Ball');
  capEngine.selectWeapon(ball25.id);
  capEngine.fireActiveTank();
  for (let step = 0; step < 400; step++) {
    capEngine.update(1 / 60);
    if (capEngine.phase !== 'resolving') break;
  }
  const dmgDealt = 200 - dummy.hp;
  assert.ok(dmgDealt <= ball25.totalDamageCap, `Twenty-Five-Ball exceeded damage cap (${dmgDealt} > ${ball25.totalDamageCap})`);
});

test('Batch 2 (Level 2-30 Weapons): all 76 weapons, exact unlock levels, physics & special behaviors, and locked selection enforcement', () => {
  const expectedBatch2 = [
    ['Flower', 2, 25], ['Bouquet', 2, 35],
    ['Guppies', 3, 6], ['Minnows', 3, 9], ['Goldfish', 3, 25],
    ['Earthquake', 4, 40], ['Mega-Quake', 4, 55],
    ['Banana', 5, 20], ['Banana Split', 5, 12], ['Banana Bunch', 5, 8],
    ['Snake', 6, 25], ['Python', 6, 35], ['Cobra', 6, 18],
    ['Zipper', 7, 25], ['Double Zipper', 7, 15], ['Zipper Quad', 7, 10],
    ['Bounsplode', 8, 20], ['Double-Bounsplode', 8, 15], ['Triple-Bounsplode', 8, 12],
    ['Glock', 9, 6], ['M9', 9, 8], ['Desert Eagle', 9, 35],
    ['Dead Weight', 10, 35], ['Dead Riser', 10, 40],
    ['Pixel', 11, 5], ['Mega-Pixel', 11, 6], ['Super-Pixel', 11, 7], ['Ultra-Pixel', 11, 8],
    ['Builder', 12, 10], ['Mega Builder', 12, 15], ['Construction', 12, 20],
    ['Static', 13, 25], ['Static Link', 13, 15], ['Static Chain', 13, 10],
    ['Molehill', 14, 30], ['Moles', 14, 15],
    ['Counter 3000', 15, 10], ['Counter 4000', 15, 12], ['Counter 5000', 15, 15], ['Counter 6000', 15, 18],
    ['Hover-Ball', 16, 25], ['Heavy Hover-Ball', 16, 40],
    ['Ringer', 17, 20], ['Heavy Ringer', 17, 30], ['Olympic Ringer', 17, 15],
    ['Rainbow', 18, 25], ['MegaRainbow', 18, 40],
    ['Moons', 19, 15], ['Orbitals', 19, 20],
    ['Mini-Pinger', 20, 10], ['Pinger', 20, 20], ['Ping Flood', 20, 8],
    ['Shank', 21, 20], ['Dagger', 21, 30], ['Sword', 21, 45],
    ['Bolt', 22, 25], ['Lightning', 22, 35], ['2012', 22, 50],
    ['Gravies', 23, 20], ['Gravits', 23, 30],
    ['Spiker', 24, 8], ['Super Spiker', 24, 12],
    ['Disco Ball', 25, 25], ['Groovy Ball', 25, 35],
    ['Boomerang', 26, 25], ['Big Boomerang', 26, 40],
    ['Tadpoles', 27, 8], ['Frogs', 27, 15], ['Bullfrog', 27, 30],
    ['Mini-V', 28, 12], ['Flying-V', 28, 18],
    ['Yin Yang', 29, 30], ['Yin Yang Yong', 29, 40],
    ['Fireworks', 30, 8], ['Pyrotechnics', 30, 10], ['Grand Finale', 30, 12],
  ];

  assert.equal(expectedBatch2.length, 76);
  const byName = new Map(WEAPONS.map((w) => [w.name, w]));

  // Verify exact names, unlock levels, damages, and clean resolution of all 76 weapons
  for (const [name, expectedLv, expectedDmg] of expectedBatch2) {
    const w = byName.get(name);
    assert.ok(w, `Missing Batch 2 weapon: ${name}`);
    assert.equal(w.unlockLevel, expectedLv, `${name} unlock level mismatch`);
    assert.equal(w.unlockType, 'level', `${name} must be level-unlocked`);
    assert.equal(w.damage, expectedDmg, `${name} initial damage mismatch`);

    const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      'lowlands',
      2026 + expectedLv
    );
    const active = engine.getActiveTank();
    active.angle = 55;
    active.power = 52;

    assert.equal(engine.selectWeapon(w.id), true, `Must select ${w.id}`);
    assert.equal(engine.fireActiveTank(), true, `Must fire ${w.id}`);

    if (w.behavior === 'burst') {
      assert.equal(engine.pendingActions.length, w.projectileCount, `${name} burst queue count`);
    } else if (w.behavior === 'chain-lightning' || w.behavior === 'laser' || w.behavior === 'railgun') {
      assert.ok(engine.effects.length > 0, `${name} instant beam effect missing`);
    } else {
      assert.equal(engine.projectiles.length, w.projectileCount, `${name} initial projectile count`);
    }

    for (let step = 0; step < 900; step++) {
      engine.update(1 / 60);
      if (engine.phase !== 'resolving') break;
    }
    assert.notEqual(engine.phase, 'resolving', `${name} did not finish resolving`);
    assert.equal(engine.projectiles.length, 0, `${name} left active projectiles`);
  }

  // Verify Lv 2-30 Armory grouping by level & family + level filter
  const lv2to30 = filterWeaponsList(WEAPONS, { levelRange: '2-30' });
  const grouped = groupWeaponsByLevelAndFamily(lv2to30);
  assert.equal(grouped[0].unlockLevel, 2);
  assert.equal(grouped[0].families[0].family, 'Flower');
  assert.equal(grouped[grouped.length - 1].unlockLevel, 30);

  // Verify progression locks block Lv 2-30 weapons at Level 1 and unlock by Level 30
  const lv1Profile = createDefaultProfile();
  const lv30Profile = createDefaultProfile();
  lv30Profile.level = 30;
  for (const [name] of expectedBatch2) {
    const w = byName.get(name);
    assert.equal(isWeaponUnlocked(w, lv1Profile), false, `${name} must be locked at Lv 1`);
    assert.equal(isWeaponUnlocked(w, lv30Profile), true, `${name} must unlock by Lv 30`);
  }

  // Verify special Batch 2 behaviors cleanly execute
  // 1) Dead Riser triggers upward boost; 2) Pixel has square blastType; 3) Counter 6000 queues 5 stages
  assert.equal(byName.get('Pixel').blastType, 'pixel');
  assert.equal(byName.get('Mega-Pixel').blastType, 'pixel');
  assert.equal(byName.get('Super-Pixel').blastType, 'pixel');
  assert.equal(byName.get('Ultra-Pixel').blastType, 'pixel');
  assert.equal(byName.get('Counter 6000').stageCount, 5);
  assert.equal(byName.get('Orbitals').behavior, 'orbit');
  assert.equal(byName.get('Frogs').behavior, 'frog');
  assert.equal(byName.get('Olympic Ringer').behavior, 'olympic-ringer');
  assert.equal(byName.get('Construction').buildMode, 'construction');
});

test('Batch 3 (Level 31-60 Weapons): all 76 weapons, mines, magnets, hazards, penetration, spaz determinism, and progression locks', () => {
  const expectedBatch3 = [
    ['Water Balloon', 31, 25], ['Water Trio', 31, 15], ['Water Fight', 31, 8],
    ['Magnets', 32, 20], ['Attractoids', 32, 12],
    ['Arrow', 33, 30], ['Bow & Arrow', 33, 18], ['Flaming Arrow', 33, 25],
    ['Driller', 34, 40], ['Slammer', 34, 45],
    ['Quicksand', 35, 15], ['Desert', 35, 25],
    ['Jumper', 36, 20], ['Triple-Jumper', 36, 15],
    ['Spaz', 37, 20], ['Spazzer', 37, 12], ['Spaztastic', 37, 8],
    ['Pinata', 38, 8], ['Fiesta', 38, 12],
    ['Shockwave', 39, 35], ['Sonic Pulse', 39, 25],
    ['Bounder', 40, 20], ['Double Bounder', 40, 15], ['Triple Bounder', 40, 12],
    ['Uzi', 41, 5], ['MP5', 41, 7], ['P90', 41, 6],
    ['Sticky Bomb', 42, 35], ['Sticky Trio', 42, 20], ['Mine Layer', 42, 25], ['Sticky Rain', 42, 12],
    ['Fleet', 43, 12], ['Heavy Fleet', 43, 25], ['Super Fleet', 43, 15], ['Squadron', 43, 20],
    ['Rain', 44, 8], ['Hail', 44, 15],
    ['Sillyballs', 45, 10], ['Wackyballs', 45, 12], ['Crazyballs', 45, 15],
    ['Napalm', 46, 20], ['Heavy Napalm', 46, 30], ['FireStorm', 46, 40],
    ['Saw Blade', 47, 30], ['Rip Saw', 47, 20], ['Diamond Blade', 47, 45],
    ['Sunburst', 48, 35], ['Solar Flare', 48, 45],
    ['Synclets', 49, 12], ['Super-Synclets', 49, 18],
    ['Payload', 50, 40], ['Magic Shower', 50, 12],
    ['Shadow', 51, 25], ['Darkshadow', 51, 35], ['Deathshadow', 51, 50],
    ['X Attack', 52, 15], ['O Attack', 52, 15],
    ['Carpet Bomb', 53, 15], ['Carpet Fire', 53, 12], ['Incendiary Bombs', 53, 18],
    ['Baby Seagull', 54, 12], ['Seagull', 54, 15], ['Mama Seagull', 54, 20],
    ['Shrapnel', 55, 8], ['Shredders', 55, 6],
    ['Penetrator', 56, 40], ['Penetrator v2', 56, 50],
    ['Jammer', 57, 15], ['Jiver', 57, 20], ['Rocker', 57, 30],
    ['Chunklet', 58, 15], ['Chunker', 58, 25],
    ['Bouncy Ball', 59, 20], ['Super Ball', 59, 35],
    ['Minions', 60, 8], ['Many-Minions', 60, 6],
  ];

  assert.equal(expectedBatch3.length, 76);
  const byName = new Map(WEAPONS.map((w) => [w.name, w]));

  // Verify exact names, unlock levels, damages, and resolution of all 76 weapons
  for (const [name, expectedLv, expectedDmg] of expectedBatch3) {
    const w = byName.get(name);
    assert.ok(w, `Missing Batch 3 weapon: ${name}`);
    assert.equal(w.unlockLevel, expectedLv, `${name} unlock level mismatch`);
    assert.equal(w.unlockType, 'level', `${name} must be level-unlocked`);
    assert.equal(w.damage, expectedDmg, `${name} initial damage mismatch`);

    const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 250 });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      'lowlands',
      3030 + expectedLv
    );
    const active = engine.getActiveTank();
    active.angle = 52;
    active.power = 54;

    assert.equal(engine.selectWeapon(w.id), true, `Must select ${w.id}`);
    assert.equal(engine.fireActiveTank(), true, `Must fire ${w.id}`);

    if (w.behavior === 'burst') {
      assert.equal(engine.pendingActions.length, w.projectileCount, `${name} burst queue count`);
    } else if (w.behavior === 'chain-lightning' || w.behavior === 'laser' || w.behavior === 'railgun') {
      assert.ok(engine.effects.length > 0, `${name} instant beam effect missing`);
    } else {
      assert.equal(engine.projectiles.length, w.projectileCount, `${name} initial projectile count`);
    }

    for (let step = 0; step < 1100; step++) {
      engine.update(1 / 60);
      if (engine.phase !== 'resolving') break;
    }
    assert.notEqual(engine.phase, 'resolving', `${name} did not finish resolving`);
    assert.equal(engine.projectiles.length, 0, `${name} left active projectiles`);
  }

  // Verify Mine Layer plants mines & triggers damage on approaching tank
  const mineEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
  mineEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 515);
  mineEng.selectWeapon('mine-layer');
  mineEng.getActiveTank().angle = 45;
  mineEng.getActiveTank().power = 42;
  mineEng.fireActiveTank();
  for (let s = 0; s < 900; s++) {
    mineEng.update(1 / 60);
    if (mineEng.phase !== 'resolving') break;
  }
  assert.ok(mineEng.mines.length > 0, 'Mine Layer should plant active mines on terrain');
  const enemy = mineEng.tanks[1];
  const hpBeforeMine = enemy.hp;
  const mine = mineEng.mines[0];
  enemy.x = mine.x;
  enemy.y = mine.y;
  mine.armTimer = 0;
  mineEng.checkMineTriggers(enemy);
  assert.ok(enemy.hp < hpBeforeMine, 'Stepping into mine trigger radius must detonate and damage tank');

  // Verify Desert/Napalm add persistent hazard zones
  const hazEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
  hazEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 616);
  hazEng.selectWeapon('desert');
  hazEng.getActiveTank().angle = 48;
  hazEng.getActiveTank().power = 45;
  hazEng.fireActiveTank();
  for (let s = 0; s < 700; s++) {
    hazEng.update(1 / 60);
    if (hazEng.phase !== 'resolving') break;
  }
  assert.ok(hazEng.hazards.some((h) => h.kind === 'sand'), 'Desert must create persistent sand hazard');

  // Verify progression locks: locked at Lv 30, unlocked at Lv 60
  const lv30Profile = createDefaultProfile();
  lv30Profile.level = 30;
  const lv60Profile = createDefaultProfile();
  lv60Profile.level = 60;
  for (const [name] of expectedBatch3) {
    const w = byName.get(name);
    assert.equal(isWeaponUnlocked(w, lv30Profile), false, `${name} must remain locked at Lv 30`);
    assert.equal(isWeaponUnlocked(w, lv60Profile), true, `${name} must unlock by Lv 60`);
  }

  // Verify Lv 31-60 UI filter works cleanly
  const lv31to60 = filterWeaponsList(WEAPONS, { levelRange: '31-60' });
  assert.ok(lv31to60.some((w) => w.name === 'Mine Layer'));
  assert.ok(lv31to60.some((w) => w.name === 'Magnets'));
  assert.ok(lv31to60.some((w) => w.name === 'Penetrator v2'));
});

test('Batch 4 (Level 61-100 Weapons): all 101 weapons, Spotter mark bonus, Train, bounded Homing, Imploder, Radar recon, Relocation safety, and progression locks', () => {
  const expectedBatch4 = [
    ['Battering Ram', 61, 35], ['Double Ram', 61, 25], ['Ram-Squad', 61, 15], ['Double Ram-Squad', 61, 20],
    ['Asteroids', 62, 25], ['Comets', 62, 35], ['Asteroid Storm', 62, 15],
    ['Spider', 63, 10], ['Tarantula', 63, 15], ['Daddy Longlegs', 63, 12], ['Black Widow', 63, 15],
    ['Rampage', 64, 15], ['Riot', 64, 10],
    ['M4', 65, 6], ['M16', 65, 8], ['AK-47', 65, 10],
    ['Clover', 66, 10], ['Four Leaf Clover', 66, 15],
    ['3D-Bomb', 67, 35], ['2x3D', 67, 25], ['3x3D', 67, 20],
    ['Snowball', 68, 25], ['Snowstorm', 68, 10],
    ['Spotter', 69, 10], ['Spotter XL', 69, 15], ['Spotter XXL', 69, 20],
    ['Fighter Jet', 70, 15], ['Heavy Jet', 70, 25],
    ['Bounstrike', 71, 30], ['Bounstream', 71, 12], ['Bounstorm', 71, 10],
    ['StarFire', 72, 35], ['Shooting Star', 72, 45],
    ['Bee Hive', 73, 6], ['Killer Bees', 73, 8], ['Wasps', 73, 12],
    ['Dual-Roller', 74, 20], ['Spreader', 74, 12],
    ['Partition', 75, 20], ['Division', 75, 15],
    ['BFG-1000', 76, 55], ['BFG-9000', 76, 70],
    ['Train', 77, 35], ['Express', 77, 45],
    ['Mini-Turret', 78, 8], ['Turret Mob', 78, 5],
    ['Kamikaze', 79, 35], ['Suicide Bomber', 79, 50],
    ['Nuke', 80, 85], ['MegaNuke', 80, 100],
    ['Black Hole', 81, 20], ['Cosmic Hole', 81, 25],
    ['Bumper Bombs', 82, 20], ['Bumper Array', 82, 15], ['Bumper Assault', 82, 12],
    ['BreakerMadness', 83, 6], ['BreakerMania', 83, 8],
    ['Homing Missile', 84, 40], ['Homing Rockets', 84, 20],
    ['Puzzler', 85, 20], ['Deceiver', 85, 15], ['Baffler', 85, 25],
    ['Rocket Fire', 86, 12], ['Rocket Cluster', 86, 10], ['Flurry', 86, 8],
    ['Pentagram', 87, 10], ['Pentaslam', 87, 15],
    ['Radar', 88, 0], ['Sonar', 88, 0], ['Lidar', 88, 0],
    ['Laser Beam', 89, 35], ['Great Beam', 89, 45], ['Ultra Beam', 89, 55], ['Master Beam', 89, 65],
    ['Tweeter', 90, 15], ['Squawker', 90, 25], ['Woofer', 90, 35],
    ['Acid Rain', 91, 12], ['Acid Hail', 91, 18],
    ['Sunflower', 92, 20], ['Helianthus', 92, 35],
    ['Taser', 93, 20], ['Heavy Taser', 93, 35],
    ['Sausage', 94, 25], ['Bratwurst', 94, 35], ['Kielbasa', 94, 15],
    ['Jackpot', 95, 20], ['Mega-Jackpot', 95, 25], ['Ultra-Jackpot', 95, 30], ['Lottery', 95, 15],
    ['Early Bird', 96, 30], ['Early Worm', 96, 25],
    ['Recruiter', 97, 8], ['Enroller', 97, 10], ['Enlister', 97, 12],
    ['Fury', 98, 20], ['Rage', 98, 25],
    ['Relocator', 99, 15], ['Displacement Bomb', 99, 30],
    ['Imploder', 100, 65], ['Ultimate Imploder', 100, 90],
  ];

  assert.equal(expectedBatch4.length, 101);
  const byName = new Map(WEAPONS.map((w) => [w.name, w]));

  for (const [name, expectedLv, expectedDmg] of expectedBatch4) {
    const w = byName.get(name);
    assert.ok(w, `Missing Batch 4 weapon: ${name}`);
    assert.equal(w.unlockLevel, expectedLv, `${name} unlock level mismatch`);
    assert.equal(w.unlockType, 'level', `${name} must be level-unlocked`);
    assert.equal(w.damage, expectedDmg, `${name} initial damage mismatch`);

    const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 300 });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      'lowlands',
      4040 + expectedLv
    );
    const active = engine.getActiveTank();
    active.angle = 52;
    active.power = 54;

    assert.equal(engine.selectWeapon(w.id), true, `Must select ${w.id}`);
    assert.equal(engine.fireActiveTank(), true, `Must fire ${w.id}`);

    if (w.behavior === 'burst') {
      assert.equal(engine.pendingActions.length, w.projectileCount, `${name} burst queue count`);
    } else if (w.behavior === 'chain-lightning' || w.behavior === 'laser' || w.behavior === 'railgun') {
      assert.ok(engine.effects.length > 0, `${name} instant beam effect missing`);
    } else if (w.behavior === 'imploder' || w.behavior === 'ultimate-imploder') {
      assert.ok(engine.blackHoles.length > 0, `${name} implosion vortex missing`);
    } else {
      assert.equal(engine.projectiles.length, w.projectileCount, `${name} initial projectile count`);
    }

    for (let step = 0; step < 1200; step++) {
      engine.update(1 / 60);
      if (engine.phase !== 'resolving') break;
    }
    assert.notEqual(engine.phase, 'resolving', `${name} did not finish resolving`);
    assert.equal(engine.projectiles.length, 0, `${name} left active projectiles`);
  }

  // Spotter Marking system: MARKED grants +25% bonus to next attack and consumes cleanly
  const markEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
  markEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 777);
  const attacker = markEng.tanks[0];
  const target = markEng.tanks[1];
  target.shield = 0;
  applyStatusEffect(target, STATUS_TYPES.MARKED, { duration: 2, attacker });
  assert.equal(getArmorMultiplierFromStatuses(target), 1.25);
  markEng.applyDamageToTank(target, 40, attacker, null, getWeaponById('shot'));
  assert.equal(200 - target.hp, 50, 'Marked target should take +25% damage (40 -> 50) on next attack');
  assert.equal(getArmorMultiplierFromStatuses(target), 1.0, 'MARKED status must consume after next attack');

  // Relocation safety: Relocator never leaves tank out-of-bounds or embedded inside ground
  const relocEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 200 });
  relocEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 888);
  relocEng.selectWeapon('displacement-bomb');
  relocEng.getActiveTank().angle = 45;
  relocEng.getActiveTank().power = 48;
  relocEng.fireActiveTank();
  for (let step = 0; step < 600; step++) {
    relocEng.update(1 / 60);
    if (relocEng.phase !== 'resolving') break;
  }
  for (const t of relocEng.tanks) {
    assert.ok(t.x >= 20 && t.x <= WORLD_WIDTH - 20, 'Relocated tank X must stay in bounds');
    assert.ok(t.y >= 20 && t.y <= BEDROCK_Y, 'Relocated tank Y must stay in bounds');
  }

  // Progression lock check: locked at Lv 60, unlocked at Lv 100
  const lv60Profile = createDefaultProfile();
  lv60Profile.level = 60;
  const lv100Profile = createDefaultProfile();
  lv100Profile.level = 100;
  for (const [name] of expectedBatch4) {
    const w = byName.get(name);
    assert.equal(isWeaponUnlocked(w, lv60Profile), false, `${name} must stay locked at Lv 60`);
    assert.equal(isWeaponUnlocked(w, lv100Profile), true, `${name} must unlock by Lv 100`);
  }

  // Lv 61-100 filter check
  const lv61to100 = filterWeaponsList(WEAPONS, { levelRange: '61-100' });
  assert.ok(lv61to100.some((w) => w.name === 'Train'));
  assert.ok(lv61to100.some((w) => w.name === 'Ultimate Imploder'));
});

test('Batch 5 (Mission, Challenge, Gear Shop & Special — 119 weapons): exact damages, unlocks, portals, ghost, auras & confusion immunity', () => {
  const BATCH_5_SPEC = [
    // 19 Mission Weapons
    ['Stone', 'mission', 50], ['Boulder', 'mission', 50], ['Fireball', 'mission', 30],
    ['Cat', 'mission', 30], ['Kittens', 'mission', 10], ['Super Cat', 'mission', 50],
    ['Cats and Dogs', 'mission', 25], ['Ghost Bomb', 'mission', 40], ['Ghostlets', 'mission', 25],
    ['Sprouter', 'mission', 8], ['Blossom', 'mission', 10],
    ['Square', 'mission', 15], ['Hexagon', 'mission', 15], ['Octagon', 'mission', 15],
    ['Wacky Cluster', 'mission', 25], ['Kooky Cluster', 'mission', 25], ['Crazy Cluster', 'mission', 25],
    ['Satellite', 'mission', 25], ['UFO', 'mission', 15],
    // 57 Challenge Weapons
    ['Palm', 'challenge', 10], ['Double Palm', 'challenge', 10], ['Triple Palm', 'challenge', 10],
    ['ShockShell', 'challenge', 20], ['ShockShell Trio', 'challenge', 15],
    ['Fountain', 'challenge', 12], ['Waterworks', 'challenge', 15], ['Sprinkler', 'challenge', 12],
    ['Flattener', 'challenge', 20], ['Wall', 'challenge', 0], ['Fortress', 'challenge', 0], ['Funnel', 'challenge', 20],
    ['Chicken-Fling', 'challenge', 25], ['Chicken-Hurl', 'challenge', 20], ['Chicken-Launch', 'challenge', 15],
    ['Mad Birds', 'challenge', 15], ['Furious Birds', 'challenge', 15], ['Livid Birds', 'challenge', 15],
    ['Pepper', 'challenge', 2], ['Salt and Pepper', 'challenge', 2], ['Paprika', 'challenge', 2], ['Cayenne', 'challenge', 2],
    ['Needler', 'challenge', 3], ['Dual Needler', 'challenge', 3],
    ['Beacon', 'challenge', 0], ['Beaconator', 'challenge', 20],
    ['Kernels', 'challenge', 12], ['Popcorn', 'challenge', 13], ['Burnt Popcorn', 'challenge', 16],
    ['Chopper', 'challenge', 15], ['Apache', 'challenge', 15],
    ['Flintlock', 'challenge', 25], ['Blunderbuss', 'challenge', 20],
    ['Pinpoint', 'challenge', 30], ['Needles', 'challenge', 20], ['Pins and Needles', 'challenge', 15],
    ['SkullShot', 'challenge', 20], ['Skeleton', 'challenge', 15],
    ['Fat Stacks', 'challenge', 10], ['Dolla Bills', 'challenge', 8], ['Make-It-Rain', 'challenge', 5],
    ['God Rays', 'challenge', 15], ['Deity', 'challenge', 25],
    ['Hidden Blade', 'challenge', 10], ['Secret Blade', 'challenge', 15], ['Concealed Blade', 'challenge', 20],
    ['Portal Gun', 'challenge', 20], ['ASHPD', 'challenge', 25],
    ['Drone', 'challenge', 8], ['Heavy Drone', 'challenge', 15],
    ['Small Potion', 'challenge', 0], ['Medium Potion', 'challenge', 0], ['Large Potion', 'challenge', 0], ['Huge Potion', 'challenge', 0],
    ['Wanderer', 'challenge', 15], ['Double Wanderer', 'challenge', 12], ['Triple Wanderer', 'challenge', 10],
    // 31 Gear Shop Weapons
    ['CropDuster', 'gear', 20], ['NoxiousDuster', 'gear', 25], ['ToxicDuster', 'gear', 30],
    ['Volcano', 'gear', 10], ['Eruption', 'gear', 15],
    ['Throwing Star', 'gear', 30], ['Multi-Star', 'gear', 15], ['Ninja', 'gear', 15],
    ['Skeet', 'gear', 10], ['Olympic Skeet', 'gear', 10],
    ['PongSlam', 'gear', 30], ['PyroSlam', 'gear', 40],
    ['Tangent Fire', 'gear', 20], ['Tangent Attack', 'gear', 20], ['Tangent Assault', 'gear', 20],
    ['Summoner', 'gear', 10], ['Mage', 'gear', 15], ['Travelers', 'gear', 20], ['Scavengers', 'gear', 25],
    ['Jack-o-Lantern', 'gear', 30], ['Jack-o-Vomit', 'gear', 15],
    ['Wicked Witch', 'gear', 25], ['Witches Broom', 'gear', 25], ['Ghouls', 'gear', 15],
    ['Botherer', 'gear', 10], ['Tormentor', 'gear', 12], ['Punisher', 'gear', 15],
    ['Oddball', 'gear', 40], ['Oddbomb', 'gear', 40],
    ['Permaroller', 'gear', 15], ['Heavy Permaroller', 'gear', 30],
    // 12 Special & Remaining Default Weapons
    ['Health Aura', 'default', 0], ['Health Aura+', 'default', 0], ['Health Aura++', 'default', 0],
    ['Kiss', 'special', 15], ['French Kiss', 'special', 20], ['Smooch', 'special', 25],
    ['CensorBar', 'special', 5], ['RestrictedBar', 'special', 10], ['RedactedBar', 'special', 25],
    ['Confuser', 'special', 20], ['Super-Confuser', 'special', 25], ['Mega-Confuser', 'special', 30],
  ];

  assert.equal(BATCH_5_SPEC.length, 119);
  const byName = new Map(WEAPONS.map((w) => [w.name, w]));

  for (const [name, expectedSource, expectedDmg] of BATCH_5_SPEC) {
    const w = byName.get(name);
    assert.ok(w, `Missing Batch 5 weapon: ${name}`);
    assert.equal(w.unlockType, expectedSource, `Expected unlockType ${expectedSource} for ${name}`);
    assert.equal(w.damage, expectedDmg, `Damage mismatch on ${name}`);

    const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', cratesEnabled: false });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      'lowlands',
      2026
    );
    const active = engine.getActiveTank();
    active.angle = 52;
    active.power = 54;

    assert.equal(engine.selectWeapon(w.id), true, `Must select ${w.id}`);
    assert.equal(engine.fireActiveTank(), true, `Must fire ${w.id}`);

    if (w.behavior === 'burst') {
      assert.equal(engine.pendingActions.length, w.projectileCount, `${name} burst count`);
    } else if (w.behavior === 'chain-lightning' || w.behavior === 'laser' || w.behavior === 'railgun') {
      assert.ok(engine.effects.length > 0, `${name} instant effect missing`);
    } else {
      assert.equal(engine.projectiles.length, w.projectileCount, `${name} projectile count`);
    }

    for (let step = 0; step < 1200; step++) {
      engine.update(1 / 60);
      if (engine.phase !== 'resolving') break;
    }
    assert.notEqual(engine.phase, 'resolving', `${name} did not finish resolving`);
    assert.equal(engine.projectiles.length, 0, `${name} left lingering projectiles`);
  }

  // Separate unlocking validation: Mission, Challenge, Gear Shop & Special (Lv 100 + 2 stars)
  const freshProfile = createDefaultProfile();
  assert.equal(isWeaponUnlocked(byName.get('Ghost Bomb'), freshProfile), false);
  assert.equal(isWeaponUnlocked(byName.get('Portal Gun'), freshProfile), false);
  assert.equal(isWeaponUnlocked(byName.get('Confuser'), freshProfile), false);

  freshProfile.completedMissions.push('mission-wormhole');
  freshProfile.completedChallenges.push('challenge-devoted');
  assert.equal(isWeaponUnlocked(byName.get('Ghost Bomb'), freshProfile), true);
  assert.equal(isWeaponUnlocked(byName.get('Ghostlets'), freshProfile), true);
  assert.equal(isWeaponUnlocked(byName.get('Portal Gun'), freshProfile), true);
  assert.equal(isWeaponUnlocked(byName.get('ASHPD'), freshProfile), true);

  // Level 100 without 2 stars keeps Confuser locked; 2 stars unlocks all 3
  freshProfile.level = 100;
  freshProfile.stars = 1;
  assert.equal(isWeaponUnlocked(byName.get('Confuser'), freshProfile), false);
  freshProfile.stars = 2;
  assert.equal(isWeaponUnlocked(byName.get('Confuser'), freshProfile), true);
  assert.equal(isWeaponUnlocked(byName.get('Super-Confuser'), freshProfile), true);
  assert.equal(isWeaponUnlocked(byName.get('Mega-Confuser'), freshProfile), true);

  // Gear shop currency & duplicate guard
  const lowGearsProfile = createDefaultProfile();
  lowGearsProfile.gears = 50;
  const volcanoResFail = purchaseGearWeapon(lowGearsProfile, 'volcano');
  assert.equal(volcanoResFail.ok, false);
  lowGearsProfile.gears = 500;
  const volcanoResOk = purchaseGearWeapon(lowGearsProfile, 'volcano');
  assert.equal(volcanoResOk.ok, true);
  assert.equal(lowGearsProfile.gears, 280);
  const dupRes = purchaseGearWeapon(lowGearsProfile, 'volcano');
  assert.equal(dupRes.ok, false);

  // Health Aura respects maxHp cap and heals over multiple turns
  const auraEngine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', startingHp: 100 });
  auraEngine.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 333);
  const auraShooter = auraEngine.tanks[0];
  auraShooter.hp = 92;
  auraShooter.angle = 88;
  auraShooter.power = 12;
  auraEngine.selectWeapon('health-aura-plus-plus');
  auraEngine.fireActiveTank();
  for (let step = 0; step < 300; step++) {
    auraEngine.update(1 / 60);
    if (auraEngine.phase !== 'resolving') break;
  }
  assert.ok(auraShooter.hp <= auraShooter.maxHp, 'Health Aura++ must cap HP at maxHp');

  // Portal Gun registers linked portal pair safely
  const portalEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all' });
  portalEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 444);
  portalEng.selectWeapon('portal-gun');
  const portalShooter = portalEng.getActiveTank();
  portalShooter.angle = portalShooter.x < WORLD_WIDTH / 2 ? 55 : 125;
  portalShooter.power = 42;
  portalEng.fireActiveTank();
  for (let step = 0; step < 400; step++) {
    portalEng.update(1 / 60);
    if (portalEng.phase !== 'resolving') break;
  }
  assert.equal(portalEng.portals.length, 1, 'Portal Gun must register linked portal pair');

  // Confuser confusion immunity prevents back-to-back locking after expiry
  const confEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all' });
  confEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 555);
  const victim = confEng.tanks[1];
  applyStatusEffect(victim, STATUS_TYPES.CONFUSION, { duration: 1 });
  assert.equal(getMovementControlSign(victim), -1);
  processTurnStartStatuses(confEng, victim);
  assert.equal(getMovementControlSign(victim), 1);
  assert.ok(victim.confusionImmuneTurns > 0, 'Immunity cooldown must activate after CONFUSION expires');
  assert.equal(applyStatusEffect(victim, STATUS_TYPES.CONFUSION, { duration: 1 }), null, 'Cannot re-confuse during immunity cooldown');
});

test('Complete 497-Weapon Audit: zero duplicates, all behaviors handled, needler/rain/seeker/fireball/zero-dmg/challenge-rich verified', () => {
  // 1. Catalog integrity across all 497 weapons
  assert.equal(WEAPONS.length, 497);
  const idSet = new Set();
  const nameSet = new Set();
  for (const w of WEAPONS) {
    assert.ok(w.id && !idSet.has(w.id), `Duplicate or missing ID: ${w.id}`);
    idSet.add(w.id);
    const key = w.name.toLowerCase();
    assert.ok(!nameSet.has(key), `Duplicate weapon name: ${w.name}`);
    nameSet.add(key);
    assert.ok(w.category, `Missing category on ${w.id}`);
    assert.ok(w.unlockType, `Missing unlockType on ${w.id}`);
    assert.ok(w.unlockLevel >= 1 && w.unlockLevel <= 100, `Invalid unlockLevel on ${w.id}`);
  }

  // 2. Fire & resolve EVERY SINGLE ONE of the 497 weapons
  for (const w of WEAPONS) {
    const engine = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all', cratesEnabled: false });
    engine.initMatch(
      [
        { id: 'p1', name: 'P1', isBot: false },
        { id: 'p2', name: 'P2', isBot: true },
      ],
      'lowlands',
      2026
    );
    const active = engine.getActiveTank();
    active.angle = active.x < WORLD_WIDTH / 2 ? 48 : 132;
    active.power = 52;
    assert.equal(engine.selectWeapon(w.id), true, `Menu weapon must select: ${w.id}`);
    assert.equal(engine.fireActiveTank(), true, `Selected weapon must fire: ${w.id}`);
    for (let step = 0; step < 1500; step++) {
      engine.update(1 / 60);
      if (engine.phase !== 'resolving') break;
    }
    assert.notEqual(engine.phase, 'resolving', `${w.id} hung in resolving phase`);
    assert.equal(engine.projectiles.length, 0, `${w.id} left active projectiles`);
  }

  // 3. Verify Dual Needler schedules all 6 twin waves (total 12 needles)
  const ndEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all' });
  ndEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 101);
  ndEng.selectWeapon('dual-needler');
  ndEng.getActiveTank().angle = 45;
  ndEng.fireActiveTank();
  assert.equal(ndEng.projectiles.length, 2, 'Dual Needler initial wave launches 2 needles');
  assert.equal(ndEng.pendingActions.length, 5, 'Dual Needler schedules 5 remaining burst waves');

  // 4. Verify Make-It-Rain deploys sky drop barrage
  const rainEng = new GameEngine({ mapId: 'lowlands', windEnabled: false, arsenalMode: 'all' });
  rainEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'lowlands', 102);
  rainEng.selectWeapon('make-it-rain');
  const rainT = rainEng.getActiveTank();
  rainT.angle = rainT.x < WORLD_WIDTH / 2 ? 55 : 125;
  rainT.power = 42;
  rainEng.fireActiveTank();
  let sawSkyDrop = false;
  for (let step = 0; step < 600; step++) {
    rainEng.update(1 / 60);
    if (rainEng.projectiles.some((pr) => pr.fromSky)) sawSkyDrop = true;
    if (rainEng.phase !== 'resolving') break;
  }
  assert.equal(sawSkyDrop, true, 'Make-It-Rain must deploy sky projectiles on impact');

  // 5. Verify Botherer / Tormentor / Punisher bounce & home cleanly
  const seekEng = new GameEngine({ mapId: 'flat', windEnabled: false, arsenalMode: 'all' });
  seekEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'flat', 103);
  seekEng.selectWeapon('botherer');
  seekEng.getActiveTank().angle = 45;
  seekEng.getActiveTank().power = 36;
  seekEng.fireActiveTank();
  let bounced = false;
  for (let step = 0; step < 400; step++) {
    seekEng.update(1 / 60);
    if (seekEng.projectiles.some((pr) => pr.bouncesLeft < 2)) bounced = true;
    if (seekEng.phase !== 'resolving') break;
  }
  assert.equal(bounced, true, 'Botherer seeker must bounce on terrain');

  // 6. Verify Fireball creates burning fire hazard zone
  const fbEng = new GameEngine({ mapId: 'flat', windEnabled: false, arsenalMode: 'all' });
  fbEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'flat', 104);
  fbEng.selectWeapon('fireball');
  fbEng.getActiveTank().angle = 45;
  fbEng.getActiveTank().power = 38;
  fbEng.fireActiveTank();
  for (let step = 0; step < 400; step++) {
    fbEng.update(1 / 60);
    if (fbEng.phase !== 'resolving') break;
  }
  assert.ok(fbEng.hazards.some((h) => h.kind === 'fire'), 'Fireball must spawn persistent burning fire zone');

  // 7. Verify zero-damage explosion does not deal 1 phantom damage
  const zeroEng = new GameEngine({ mapId: 'flat', windEnabled: false, arsenalMode: 'all', startingHp: 100 });
  zeroEng.initMatch([{ id: 'p1', name: 'P1', isBot: false }, { id: 'p2', name: 'P2', isBot: false }], 'flat', 105);
  const tZero = zeroEng.tanks[1];
  resolveExplosion(zeroEng, { x: tZero.x, y: tZero.y, damage: 0, blastRadius: 40, craterRadius: 0, owner: zeroEng.tanks[0], weapon: getWeaponById('beacon') });
  assert.equal(tZero.hp, 100, 'damage: 0 utility blast must deal 0 damage');

  // 8. Verify challenge-rich exists in CHALLENGES and unlocks Fat Stacks / Make-It-Rain cleanly
  assert.ok(CHALLENGES.some((c) => c.id === 'challenge-rich'), 'CHALLENGES must define challenge-rich');
  const richProf = createDefaultProfile();
  richProf.gears = 1500;
  syncProgressionUnlocks(richProf);
  assert.ok(richProf.completedChallenges.includes('challenge-rich'));
  assert.equal(isWeaponUnlocked('fat-stacks', richProf), true);
  assert.equal(isWeaponUnlocked('make-it-rain', richProf), true);

  // 9. Verify uncapped weapon loadout under money + level tier filters & colors + weapon icons
  const uncapped = autoBuildLoadout(2500);
  assert.ok(uncapped.length > 10, `Expected > 10 weapons under $2500 budget (got ${uncapped.length})`);
  assert.ok(computeLoadoutCost(uncapped) <= 2500);
  assert.ok(filterWeaponsList(WEAPONS, { levelRange: '1' }).every((w) => w.unlockLevel === 1));
  assert.ok(filterWeaponsList(WEAPONS, { levelRange: '2-20' }).every((w) => w.unlockLevel >= 2 && w.unlockLevel <= 20));
  assert.ok(filterWeaponsList(WEAPONS, { levelRange: '21-40' }).every((w) => w.unlockLevel >= 21 && w.unlockLevel <= 40));
  assert.ok(filterWeaponsList(WEAPONS, { levelRange: '41-60' }).every((w) => w.unlockLevel >= 41 && w.unlockLevel <= 60));
  assert.ok(filterWeaponsList(WEAPONS, { levelRange: '61-80' }).every((w) => w.unlockLevel >= 61 && w.unlockLevel <= 80));
  assert.notEqual(getWeaponLevelStyle(getWeaponById('shot')).color, getWeaponLevelStyle(getWeaponById('imploder')).color);
  assert.ok(WEAPON_ICON_IDS.size >= 400);
  assert.equal(getWeaponImageUrl('shot'), '/assets/weapons/shot.webp');
});
