/**
 * Gear Shop & 4-Tier Weapon Upgrade Progression Module.
 */
import { WEAPONS, getWeaponById, getUpgradeChain } from './weapons.js';
import { saveProgression, syncProgressionUnlocks, isWeaponUnlocked } from './progression.js';

export function getWeaponUpgradeCost(targetWeapon) {
  const tier = targetWeapon.upgradeTier || 1;
  return Math.max(80, Math.round((targetWeapon.cost || 150) * 0.65 + tier * 65));
}

export function canPurchaseGearWeapon(profile, weaponId) {
  const w = getWeaponById(weaponId);
  if (!w || w.unlockType !== 'gear') return { ok: false, reason: 'Not a Gear Shop weapon' };
  if (profile.purchasedGear.includes(w.id)) return { ok: false, reason: 'Already owned' };
  if (profile.gears < w.cost) return { ok: false, reason: `Need ${w.cost} Gears` };
  return { ok: true, weapon: w, cost: w.cost };
}

export function purchaseGearWeapon(profile, weaponId) {
  const check = canPurchaseGearWeapon(profile, weaponId);
  if (!check.ok) return check;
  profile.gears -= check.cost;
  profile.purchasedGear.push(check.weapon.id);
  syncProgressionUnlocks(profile);
  saveProgression(profile);
  return { ok: true, weapon: check.weapon, gearsLeft: profile.gears };
}

export function canUpgradeWeapon(profile, weaponId) {
  const w = getWeaponById(weaponId);
  if (!w || !w.upgradesTo) return { ok: false, reason: 'Max upgrade tier reached' };
  if (!isWeaponUnlocked(w, profile)) return { ok: false, reason: 'Unlock current tier first' };
  const next = getWeaponById(w.upgradesTo);
  if (isWeaponUnlocked(next, profile)) return { ok: false, reason: 'Next tier already unlocked' };
  const cost = getWeaponUpgradeCost(next);
  if (profile.gears < cost) return { ok: false, reason: `Need ${cost} Gears` };
  return { ok: true, nextWeapon: next, cost };
}

export function upgradeWeaponTier(profile, weaponId) {
  const check = canUpgradeWeapon(profile, weaponId);
  if (!check.ok) return check;
  profile.gears -= check.cost;
  const baseId = check.nextWeapon.baseId || check.nextWeapon.id;
  profile.weaponUpgrades[baseId] = Math.max(
    profile.weaponUpgrades[baseId] || 1,
    check.nextWeapon.upgradeTier || 2
  );
  if (!profile.unlockedWeapons.includes(check.nextWeapon.id)) {
    profile.unlockedWeapons.push(check.nextWeapon.id);
  }
  syncProgressionUnlocks(profile);
  saveProgression(profile);
  return { ok: true, nextWeapon: check.nextWeapon, gearsLeft: profile.gears };
}

export function getGearShopItems() {
  return WEAPONS.filter((w) => w.unlockType === 'gear');
}

export function formatUpgradeChainText(weaponId) {
  const chain = getUpgradeChain(weaponId);
  if (chain.length <= 1) return '';
  return chain.map((w) => `${w.name} (T${w.upgradeTier})`).join(' → ');
}
