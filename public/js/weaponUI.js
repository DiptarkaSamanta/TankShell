/**
 * Weapon Selection & Filtering UI Helpers.
 * Handles filtering by name, category, unlock source, unlock level range,
 * locked/unlocked badges, upgrade tier chain, and Gear Shop actions.
 */
import { WEAPONS, getUpgradeChain } from './weapons.js';
import { getWeaponImageUrl } from './weaponIcons.js';
import { isWeaponUnlocked } from './progression.js';
import { getWeaponUpgradeCost } from './weaponShop.js';

export function getWeaponLevelStyle(w) {
  const ut = w.unlockType || 'default';
  const lv = w.unlockLevel || 1;
  if (ut === 'mission') return { tierClass: 'tier-mission', color: '#14b8a6', label: 'Mission' };
  if (ut === 'challenge') return { tierClass: 'tier-challenge', color: '#3b82f6', label: 'Challenge' };
  if (ut === 'gear') return { tierClass: 'tier-gear', color: '#f97316', label: 'Gear' };
  if (ut === 'special') return { tierClass: 'tier-special', color: '#ec4899', label: w.requiresTwoStar ? `Lv ${lv} 2★` : 'Special' };
  if (lv <= 1) return { tierClass: 'tier-lv1', color: '#94a3b8', label: 'Lv 1' };
  if (lv <= 20) return { tierClass: 'tier-lv20', color: '#22c55e', label: `Lv ${lv}` };
  if (lv <= 40) return { tierClass: 'tier-lv40', color: '#0ea5e9', label: `Lv ${lv}` };
  if (lv <= 60) return { tierClass: 'tier-lv60', color: '#a855f7', label: `Lv ${lv}` };
  if (lv <= 80) return { tierClass: 'tier-lv80', color: '#f59e0b', label: `Lv ${lv}` };
  return { tierClass: 'tier-lv100', color: '#f43f5e', label: `Lv ${lv}` };
}

export function getLevelBucketClass(unlockLevel) {
  const lv = unlockLevel || 1;
  if (lv <= 1) return 'tier-lv1';
  if (lv <= 20) return 'tier-lv20';
  if (lv <= 40) return 'tier-lv40';
  if (lv <= 60) return 'tier-lv60';
  if (lv <= 80) return 'tier-lv80';
  return 'tier-lv100';
}

export function filterWeaponsList(weapons = WEAPONS, filters = {}, profile = null) {
  const {
    search = '',
    category = 'All',
    source = 'all',
    levelRange = 'all',
  } = filters;

  const q = search.trim().toLowerCase();

  return weapons.filter((w) => {
    if (category !== 'All' && w.category !== category) return false;
    if (source !== 'all' && w.unlockType !== source) return false;

    if (levelRange === 'unlocked' && profile && !isWeaponUnlocked(w, profile)) return false;
    if (levelRange === '1' && w.unlockLevel !== 1) return false;
    if (levelRange === '2-20' && (w.unlockLevel < 2 || w.unlockLevel > 20)) return false;
    if (levelRange === '21-40' && (w.unlockLevel < 21 || w.unlockLevel > 40)) return false;
    if (levelRange === '41-60' && (w.unlockLevel < 41 || w.unlockLevel > 60)) return false;
    if (levelRange === '61-80' && (w.unlockLevel < 61 || w.unlockLevel > 80)) return false;
    if (levelRange === '2-30' && (w.unlockLevel < 2 || w.unlockLevel > 30)) return false;
    if (levelRange === '31-60' && (w.unlockLevel < 31 || w.unlockLevel > 60)) return false;
    if (levelRange === '61-100' && (w.unlockLevel < 61 || w.unlockLevel > 100)) return false;
    if (levelRange === '1-20' && (w.unlockLevel < 1 || w.unlockLevel > 20)) return false;
    if (levelRange === '21-50' && (w.unlockLevel < 21 || w.unlockLevel > 50)) return false;
    if (levelRange === '51-80' && (w.unlockLevel < 51 || w.unlockLevel > 80)) return false;
    if (levelRange === '81-100' && (w.unlockLevel < 81 || w.unlockLevel > 100)) return false;

    if (q) {
      const hay = `${w.name} ${w.description} ${w.category} ${w.specialEffect} ${w.attackClass} ${w.family || ''} ${w.unlockLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function groupWeaponsByLevelAndFamily(weapons = WEAPONS) {
  const byLevel = new Map();
  const sorted = [...weapons].sort((a, b) => {
    const la = a.unlockLevel || 1;
    const lb = b.unlockLevel || 1;
    if (la !== lb) return la - lb;
    const fa = (a.family || a.baseId || a.name).toLowerCase();
    const fb = (b.family || b.baseId || b.name).toLowerCase();
    if (fa !== fb) return fa.localeCompare(fb);
    return (a.upgradeTier || 1) - (b.upgradeTier || 1);
  });

  for (const w of sorted) {
    const lv = w.unlockLevel || 1;
    if (!byLevel.has(lv)) {
      byLevel.set(lv, new Map());
    }
    const famMap = byLevel.get(lv);
    const fam = w.family || w.baseId || w.name;
    if (!famMap.has(fam)) famMap.set(fam, []);
    famMap.get(fam).push(w);
  }

  return Array.from(byLevel.entries()).map(([unlockLevel, famMap]) => ({
    unlockLevel,
    tierClass: getLevelBucketClass(unlockLevel),
    levelLabel: unlockLevel === 1 ? 'Level 1 — Starter, Mission, Challenge & Gear' : `Level ${unlockLevel}`,
    families: Array.from(famMap.entries()).map(([family, items]) => ({ family, items })),
  }));
}

export function buildWeaponCardMarkup(w, opts = {}) {
  const {
    unlocked = true,
    owned = true,
    isSelected = false,
    costLabel = 'FREE',
    showUpgradeBtn = false,
    upgradeWeapon = null,
    showBuyGearBtn = false,
    freeMode = false,
  } = opts;

  const style = getWeaponLevelStyle(w);
  const totalHits = w.strikeCount || w.childCount || w.summonCount || w.projectileCount || w.count || 1;
  const chain = getUpgradeChain(w.id);
  const tierText = chain.length > 1 ? `T${w.upgradeTier}/${chain.length}` : `T${w.upgradeTier}`;
  const specialLabel =
    w.specialEffect && w.specialEffect !== 'NONE'
      ? w.specialEffect
      : w.behavior && w.behavior !== 'standard'
      ? w.behavior.toUpperCase()
      : null;
  const effectBadge = specialLabel ? `<span class="effect-pill">${specialLabel}</span>` : '';
  const attackBadge = `<span class="attack-type-pill">${w.attackClass || 'Single'}</span>`;
  const levelPill = `<span class="level-tier-pill ${style.tierClass}">${style.label}</span>`;
  const imgUrl = getWeaponImageUrl(w.id);
  const iconHtml = `
    <div class="weapon-icon-tray">
      <span class="weapon-icon-glyph">${w.icon || '💥'}</span>
      ${imgUrl ? `<img class="weapon-icon-img" src="${imgUrl}" alt="" loading="lazy" />` : ''}
    </div>
  `;

  const lockBadge = !unlocked && !freeMode
    ? `<span class="lock-pill" title="Locked: ${w.unlockLabel}">🔒 ${w.unlockLabel}</span>`
    : `<span class="cost-tag ${w.cost === 0 || freeMode ? 'free' : 'paid'}">${freeMode ? 'FREE' : costLabel}</span>`;

  let actionBtn = '';
  if (showBuyGearBtn && !unlocked && !freeMode) {
    actionBtn = `<button type="button" class="btn btn-xs btn-accent weapon-action-btn" data-action="buy-gear" data-weapon-id="${w.id}">Buy (${w.cost}⚙)</button>`;
  } else if (showUpgradeBtn && upgradeWeapon && !freeMode) {
    const upCost = getWeaponUpgradeCost(upgradeWeapon);
    actionBtn = `<button type="button" class="btn btn-xs btn-secondary weapon-action-btn" data-action="upgrade-weapon" data-weapon-id="${w.id}">⬆ ${upgradeWeapon.name} (${upCost}⚙)</button>`;
  }

  return `
    <div class="weapon-card-top">
      <div class="weapon-card-name">
        ${iconHtml}
        <span class="weapon-name-text">${w.name}</span>
      </div>
      ${lockBadge}
    </div>
    <div class="weapon-stats">
      <span class="stat-chip">DMG ${w.damage}</span>
      <span class="stat-chip">CNT ${totalHits}</span>
      <span class="stat-chip">RAD ${w.explosionRadius}</span>
      <span class="stat-chip">${tierText}</span>
      ${levelPill}
      ${attackBadge}
      ${effectBadge}
    </div>
    <div class="weapon-desc">${w.description}</div>
    ${actionBtn ? `<div class="weapon-card-actions">${actionBtn}</div>` : ''}
  `;
}
