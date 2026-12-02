/**
 * Player XP, Leveling (1-100), Unlocks, Missions, Challenges, and Persistence Module.
 */
import { WEAPONS, getWeaponById } from './weapons.js';

const STORAGE_KEY = 'tankshell_player_progression_v2';

export const MISSIONS = [
  { id: 'mission-first-blood', name: 'First Blood', description: 'Win 1 match in any mode.', rewardLabel: 'Unlock Guided Rockets', check: (p) => p.stats.wins >= 1 },
  { id: 'mission-demolition', name: 'Demolition Expert', description: 'Deal 500 total damage.', rewardLabel: 'Unlock Demolition Weapons', check: (p) => p.stats.totalDamage >= 500 },
  { id: 'mission-wormhole', name: 'Wormhole Engineer', description: 'Fire 15 special or terrain shots.', rewardLabel: 'Unlock Portal Gun', check: (p) => p.stats.shotsFired >= 15 },
  { id: 'mission-sky-swarm', name: 'Sky Swarm', description: 'Destroy 3 enemy tanks.', rewardLabel: 'Unlock Drones & Tornado', check: (p) => p.stats.kills >= 3 },
];

export const CHALLENGES = [
  { id: 'challenge-committed', name: 'Committed', description: 'Play 20 rounds (or 3 matches).', rewardLabel: 'Unlock Palm', check: (p) => p.stats.roundsPlayed >= 20 || p.stats.matchesPlayed >= 3 },
  { id: 'challenge-xp-accum', name: 'XP Accumulator', description: 'Accumulate 1,000 total XP.', rewardLabel: 'Unlock Needler', check: (p) => p.xp >= 1000 },
  { id: 'challenge-medic', name: 'Medic', description: 'Play 2 matches or deal 300 damage.', rewardLabel: 'Unlock Potion Set', check: (p) => p.stats.matchesPlayed >= 2 || p.stats.totalDamage >= 300 },
  { id: 'challenge-dominator', name: 'Daily Dominator', description: 'Win 2 matches.', rewardLabel: 'Unlock Wanderer Set', check: (p) => p.stats.wins >= 2 },
  { id: 'challenge-victor', name: 'Victor', description: 'Win 5 matches.', rewardLabel: 'Unlock ShockShell', check: (p) => p.stats.wins >= 5 },
  { id: 'challenge-xp-collector', name: 'XP Collector', description: 'Accumulate 5,000 total XP.', rewardLabel: 'Unlock Kernels', check: (p) => p.xp >= 5000 },
  { id: 'challenge-triumph', name: 'Triumph', description: 'Earn 10 total kills.', rewardLabel: 'Unlock Flintlock', check: (p) => p.stats.kills >= 10 },
  { id: 'challenge-devoted', name: 'Devoted', description: 'Play 10 matches.', rewardLabel: 'Unlock Flattener', check: (p) => p.stats.matchesPlayed >= 10 },
  { id: 'challenge-xp-hoarder', name: 'XP Hoarder', description: 'Accumulate 15,000 total XP.', rewardLabel: 'Unlock Chopper', check: (p) => p.xp >= 15000 },
  { id: 'challenge-rich', name: 'Rich', description: 'Accumulate 1,500 Gears.', rewardLabel: 'Unlock Money Weapons', check: (p) => (p.gears || 0) >= 1500 },
];

export function xpRequiredForLevel(level) {
  if (level <= 1) return 0;
  // Smooth Level 1 -> Level 100 curve (Lv2 = 100 XP, Lv10 = ~1300 XP, Lv50 = ~25k, Lv100 = ~100k)
  const lv = Math.max(1, Math.min(100, level));
  return Math.round(10 * Math.pow(lv - 1, 2) + 90 * (lv - 1));
}

export function getLevelFromXp(xp) {
  let lv = 1;
  while (lv < 100 && xp >= xpRequiredForLevel(lv + 1)) {
    lv++;
  }
  return lv;
}

export function getLevelProgress(xp) {
  const level = getLevelFromXp(xp);
  if (level >= 100) {
    return { level: 100, currentLevelXp: xpRequiredForLevel(100), nextLevelXp: xpRequiredForLevel(100), pct: 100, remaining: 0 };
  }
  const curBase = xpRequiredForLevel(level);
  const nextReq = xpRequiredForLevel(level + 1);
  const span = Math.max(1, nextReq - curBase);
  const pct = Math.max(0, Math.min(100, Math.round(((xp - curBase) / span) * 100)));
  return { level, currentLevelXp: curBase, nextLevelXp: nextReq, pct, remaining: Math.max(0, nextReq - xp) };
}

export function createDefaultProfile() {
  return {
    xp: 0,
    level: 1,
    stars: 0,
    gears: 500, // Starting Gear Shop currency
    selectedWeaponId: 'shot',
    unlockedWeapons: WEAPONS.filter(
      (w) => w.unlockLevel <= 1 && (!w.unlockType || w.unlockType === 'default') && (w.upgradeTier || 1) <= 1
    ).map((w) => w.id),
    purchasedGear: [],
    completedMissions: [],
    completedChallenges: [],
    weaponUpgrades: {}, // { baseId: tierLevel (1..4) }
    stats: {
      matchesPlayed: 0,
      roundsPlayed: 0,
      wins: 0,
      kills: 0,
      totalDamage: 0,
      shotsFired: 0,
    },
  };
}

let memoryProfile = createDefaultProfile();

export function loadProgression() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = createDefaultProfile();
        const merged = {
          ...def,
          ...parsed,
          stats: { ...def.stats, ...(parsed.stats || {}) },
          unlockedWeapons: Array.from(new Set([...def.unlockedWeapons, ...(parsed.unlockedWeapons || [])])),
          purchasedGear: Array.isArray(parsed.purchasedGear) ? parsed.purchasedGear : [],
          completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
          completedChallenges: Array.isArray(parsed.completedChallenges) ? parsed.completedChallenges : [],
          weaponUpgrades: parsed.weaponUpgrades && typeof parsed.weaponUpgrades === 'object' ? parsed.weaponUpgrades : {},
        };
        merged.level = getLevelFromXp(merged.xp);
        syncProgressionUnlocks(merged);
        memoryProfile = merged;
        return merged;
      }
    }
  } catch {
    // Fallback cleanly in headless/private environments
  }
  return memoryProfile;
}

export function saveProgression(profile) {
  memoryProfile = profile;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage quota errors
  }
  return profile;
}

export function syncProgressionUnlocks(profile) {
  profile.level = getLevelFromXp(profile.xp);

  for (const m of MISSIONS) {
    if (!profile.completedMissions.includes(m.id) && m.check(profile)) {
      profile.completedMissions.push(m.id);
    }
  }
  for (const c of CHALLENGES) {
    if (!profile.completedChallenges.includes(c.id) && c.check(profile)) {
      profile.completedChallenges.push(c.id);
    }
  }

  const unlockedSet = new Set(profile.unlockedWeapons);
  for (const w of WEAPONS) {
    const ut = w.unlockType || 'default';
    if (ut === 'default' && (w.upgradeTier || 1) <= 1) {
      unlockedSet.add(w.id);
    } else if (ut === 'level' && profile.level >= (w.unlockLevel || 1) && ((w.upgradeTier || 1) <= 1 || !w.upgradesFrom || (w.unlockLevel || 1) <= 100)) {
      unlockedSet.add(w.id);
    } else if (ut === 'mission' && profile.completedMissions.includes(w.unlockReqId)) {
      unlockedSet.add(w.id);
    } else if (ut === 'challenge' && profile.completedChallenges.includes(w.unlockReqId)) {
      unlockedSet.add(w.id);
    } else if (ut === 'gear' && profile.purchasedGear.includes(w.id)) {
      unlockedSet.add(w.id);
    } else if (
      ut === 'special' &&
      profile.level >= (w.unlockLevel || 1) &&
      (!w.requiresTwoStar || (profile.stars || 0) >= 2) &&
      (w.requiresTwoStar || (w.upgradeTier || 1) <= 1)
    ) {
      unlockedSet.add(w.id);
    }
    // Check explicit upgraded weapon ownership
    if (w.upgradeTier > 1 && profile.weaponUpgrades[w.baseId || w.id] >= w.upgradeTier) {
      unlockedSet.add(w.id);
    }
  }

  profile.unlockedWeapons = [...unlockedSet];
  return profile;
}

export function isWeaponUnlocked(weaponOrId, profile = loadProgression()) {
  const w = typeof weaponOrId === 'string' ? getWeaponById(weaponOrId) : weaponOrId;
  if (!w) return false;
  if ((w.unlockType || 'default') === 'default' && (w.unlockLevel || 1) <= 1 && (w.upgradeTier || 1) <= 1) {
    return true;
  }
  if (w.unlockType === 'level' && (profile.level || 1) >= (w.unlockLevel || 1) && ((w.upgradeTier || 1) <= 1 || !w.upgradesFrom || (w.unlockLevel || 1) <= 100)) {
    return true;
  }
  if (w.unlockType === 'mission' && Array.isArray(profile.completedMissions) && profile.completedMissions.includes(w.unlockReqId)) {
    return true;
  }
  if (w.unlockType === 'challenge' && Array.isArray(profile.completedChallenges) && profile.completedChallenges.includes(w.unlockReqId)) {
    return true;
  }
  if (
    w.unlockType === 'special' &&
    (profile.level || 1) >= (w.unlockLevel || 1) &&
    (!w.requiresTwoStar || (profile.stars || 0) >= 2) &&
    (w.requiresTwoStar || (w.upgradeTier || 1) <= 1)
  ) {
    return true;
  }
  return profile.unlockedWeapons.includes(w.id);
}

export function awardMatchXp(profile, matchStats = {}) {
  const dmg = Math.max(0, Number(matchStats.damageDealt) || 0);
  const kills = Math.max(0, Number(matchStats.kills) || 0);
  const won = !!matchStats.won;
  const rounds = Math.max(1, Number(matchStats.rounds) || 1);
  const shots = Math.max(0, Number(matchStats.shotsFired) || 0);

  const earnedXp = Math.round(60 + dmg * 1.1 + kills * 95 + rounds * 12 + (won ? 180 : 0));
  const earnedGears = Math.round(35 + dmg * 0.25 + kills * 45 + (won ? 90 : 0));

  const prevLevel = profile.level;
  const prevUnlocked = new Set(profile.unlockedWeapons);

  profile.xp += earnedXp;
  profile.gears += earnedGears;
  if (won && kills >= 2) {
    profile.stars = (profile.stars || 0) + 1;
  }
  profile.stats.matchesPlayed += 1;
  profile.stats.roundsPlayed += rounds;
  if (won) profile.stats.wins += 1;
  profile.stats.kills += kills;
  profile.stats.totalDamage += dmg;
  profile.stats.shotsFired += shots;

  syncProgressionUnlocks(profile);
  saveProgression(profile);

  const newlyUnlocked = profile.unlockedWeapons.filter((id) => !prevUnlocked.has(id));
  return {
    earnedXp,
    earnedGears,
    leveledUp: profile.level > prevLevel,
    newLevel: profile.level,
    newlyUnlocked,
  };
}

export function setSavedSelectedWeapon(profile, weaponId) {
  profile.selectedWeaponId = weaponId;
  saveProgression(profile);
}
