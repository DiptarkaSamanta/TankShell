import { MAX_PLAYERS, PLAYER_COLORS, BOT_NAMES, WORLD_WIDTH, WORLD_HEIGHT } from './constants.js';
import { MAPS, MAP_CATEGORIES, buildCustomMap, getMapById } from './maps.js';
import {
  WEAPONS,
  WEAPON_CATEGORIES,
  MAX_EQUIPPED_WEAPONS,
  getWeaponById,
  computeLoadoutCost,
  autoBuildLoadout,
} from './weapons.js';
import { SoundFX } from './audio.js';
import { GameEngine } from './engine.js';
import { computeBotPlan } from './ai.js';
import { GameRenderer } from './renderer.js';
import { WeaponPreviewAnimator } from './weaponPreview.js';
import {
  loadProgression,
  getLevelProgress,
  isWeaponUnlocked,
  awardMatchXp,
  setSavedSelectedWeapon,
} from './progression.js';
import { purchaseGearWeapon, upgradeWeaponTier } from './weaponShop.js';
import { getWeaponImageUrl } from './weaponIcons.js';
import { filterWeaponsList, groupWeaponsByLevelAndFamily, buildWeaponCardMarkup, getWeaponLevelStyle } from './weaponUI.js';

// ================= DOM ELEMENTS =================
const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const rosterListEl = document.getElementById('roster-list');
const rosterCountEl = document.getElementById('roster-count');
const mapCatTabsEl = document.getElementById('map-cat-tabs');
const mapGridEl = document.getElementById('map-grid');
const selectedMapNameEl = document.getElementById('selected-map-name');
const selectedMapCatEl = document.getElementById('selected-map-cat');

const weaponPreviewCanvas = document.getElementById('weapon-preview-canvas');
const previewWeaponName = document.getElementById('preview-weapon-name');
const previewWeaponTier = document.getElementById('preview-weapon-tier');
const previewWeaponStats = document.getElementById('preview-weapon-stats');
const previewWeaponDesc = document.getElementById('preview-weapon-desc');

const customMapModal = document.getElementById('custom-map-modal');
const customMapCanvas = document.getElementById('custom-map-canvas');
const cmName = document.getElementById('cm-name');
const cmStyle = document.getElementById('cm-style');
const cmTheme = document.getElementById('cm-theme');
const cmPattern = document.getElementById('cm-pattern');
const cmRoughness = document.getElementById('cm-roughness');
const cmRoughVal = document.getElementById('cm-rough-val');
const cmBridges = document.getElementById('cm-bridges');
const cmRandomObjects = document.getElementById('cm-random-objects');
const cmObjCount = document.getElementById('cm-obj-count');
const cmObjVal = document.getElementById('cm-obj-val');
const btnBrushAdd = document.getElementById('btn-brush-add');
const btnBrushErase = document.getElementById('btn-brush-erase');
const btnBrushSpawn = document.getElementById('btn-brush-spawn');
const cmSpawnCount = document.getElementById('cm-spawn-count');

const ruleMoney = document.getElementById('rule-money');
const ruleMaxWeapons = document.getElementById('rule-max-weapons');
const btnFreeMode = document.getElementById('btn-free-mode');
const moneyPerPlayerBadge = document.getElementById('money-per-player-badge');
const shopBudgetBar = document.getElementById('shop-budget-bar');
const shopTotalMoney = document.getElementById('shop-total-money');
const shopSpentMoney = document.getElementById('shop-spent-money');
const shopLeftMoney = document.getElementById('shop-left-money');
const shopSlotsUsed = document.getElementById('shop-slots-used');
const weaponModalTitle = document.getElementById('weapon-modal-title');
const weaponModalSub = document.getElementById('weapon-modal-sub');

const ruleMode = document.getElementById('rule-mode');
const ruleArsenal = document.getElementById('rule-arsenal');
const ruleWalls = document.getElementById('rule-walls');
const ruleHp = document.getElementById('rule-hp');
const ruleArmor = document.getElementById('rule-armor');
const ruleTimer = document.getElementById('rule-timer');
const ruleWind = document.getElementById('rule-wind');
const ruleCrates = document.getElementById('rule-crates');

const onlineNameInput = document.getElementById('online-name');
const joinCodeInput = document.getElementById('join-code');
const onlineStatusEl = document.getElementById('online-status');

const gameCanvas = document.getElementById('game-canvas');
const hudRound = document.getElementById('hud-round');
const hudMapName = document.getElementById('hud-map-name');
const turnDot = document.getElementById('turn-dot');
const turnLabel = document.getElementById('turn-label');
const hudWind = document.getElementById('hud-wind');
const hudTimer = document.getElementById('hud-timer');
const btnMute = document.getElementById('btn-mute');
const btnLobbySfx = document.getElementById('btn-lobby-sfx');
const btnMusic = document.getElementById('btn-music');
const btnLobbyBgm = document.getElementById('btn-lobby-bgm');
const lobbyTrackName = document.getElementById('lobby-track-name');
const hudTrackName = document.getElementById('hud-track-name');
const lobbyVolVal = document.getElementById('lobby-vol-val');
const hudVolVal = document.getElementById('hud-vol-val');
const btnLobbyPause = document.getElementById('btn-lobby-pause');
const btnHudPause = document.getElementById('btn-hud-pause');
const btnLobbyLoop = document.getElementById('btn-lobby-loop');
const btnHudLoop = document.getElementById('btn-hud-loop');
const btnToggleLog = document.getElementById('btn-toggle-log');
const battleLogPanel = document.getElementById('battle-log-panel');
const battleLogList = document.getElementById('battle-log-list');
const playerStrip = document.getElementById('player-strip');

const hudFuel = document.getElementById('hud-fuel');
const hudFuelBar = document.getElementById('hud-fuel-bar');
const inputAngle = document.getElementById('input-angle');
const inputPower = document.getElementById('input-power');
const hudAngleVal = document.getElementById('hud-angle-val');
const hudPowerVal = document.getElementById('hud-power-val');
const selectedWeaponDot = document.getElementById('selected-weapon-dot');
const selectedWeaponEmoji = document.getElementById('selected-weapon-emoji');
const selectedWeaponImg = document.getElementById('selected-weapon-img');
const selectedWeaponName = document.getElementById('selected-weapon-name');
const btnFire = document.getElementById('btn-fire');
const btnMoveLeft = document.getElementById('btn-move-left');
const btnMoveRight = document.getElementById('btn-move-right');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnZoomReset = document.getElementById('btn-zoom-reset');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnCamFollow = document.getElementById('btn-cam-follow');

const weaponModal = document.getElementById('weapon-modal');
const weaponSearch = document.getElementById('weapon-search');
const weaponSourceFilter = document.getElementById('weapon-source-filter');
const weaponLevelFilter = document.getElementById('weapon-level-filter');
const armoryGearsBadge = document.getElementById('armory-gears-badge');
const weaponCatTabs = document.getElementById('weapon-cat-tabs');
const weaponGrid = document.getElementById('weapon-grid');

const progLevelLabel = document.getElementById('prog-level-label');
const progXpBar = document.getElementById('prog-xp-bar');
const progXpText = document.getElementById('prog-xp-text');
const progGearsText = document.getElementById('prog-gears-text');

const gameoverModal = document.getElementById('gameover-modal');
const winnerTitle = document.getElementById('winner-title');
const winnerSub = document.getElementById('winner-sub');
const scoreboardEl = document.getElementById('scoreboard');

// ================= STATE =================
const sound = new SoundFX();
const renderer = new GameRenderer(gameCanvas);
const weaponPreview = new WeaponPreviewAnimator(weaponPreviewCanvas);
let playerProfile = loadProgression();
let engine = null;
let selectedMapId = 'throwback';
let activeMapCategory = 'All';
let selectedCustomMap = null;
const CUSTOM_MAPS_STORAGE_KEY = 'tankshell_custom_maps_v1';
let savedCustomMaps = loadSavedCustomMaps();
let customMapDraft = {
  name: 'My Custom Arena',
  style: 'hills',
  themeId: 'cyber',
  pattern: 'auto',
  roughness: 1.0,
  hasBridges: true,
  randomObjects: true,
  randomObjectsCount: 6,
  seed: 2026,
  strokes: [],
  spawnPoints: [],
};
let customBrushMode = 'add';
let isPaintingCustom = false;
let activeWeaponCategory = 'All';
let encyclopediaOnly = false;
let shoppingSlotIndex = null;
let animFrameId = null;
let lastFrameTime = 0;

// Bot execution controller
let botPlan = null;
let botMoveTimer = 0;
let botThinkTimer = 0;

// Input state
const keysHeld = new Set();
let mouseMoveDir = 0;
let isDraggingAim = false;
let isPanning = false;
let lastPanClientX = 0;
let lastPanClientY = 0;

// Optional WebSocket Online Room state
let ws = null;
let myClientId = null;
let roomCode = null;
let isRoomHost = true;
let roomPeers = [];

let roster = [
  { id: 'slot-1', name: 'Player 1', isBot: false, botDifficulty: 'medium', team: 'A', colorIndex: 0, loadout: autoBuildLoadout(1500, 10, 'effective') },
  { id: 'slot-2', name: BOT_NAMES[0], isBot: true, botDifficulty: 'medium', team: 'B', colorIndex: 1 },
];

function loadSavedCustomMaps() {
  try {
    const raw = localStorage.getItem(CUSTOM_MAPS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistCustomMaps() {
  try {
    localStorage.setItem(CUSTOM_MAPS_STORAGE_KEY, JSON.stringify(savedCustomMaps));
  } catch {
    // ignore storage quota errors
  }
}

function getMatchBudget() {
  return Math.max(0, Math.min(10000, Number(ruleMoney.value) || 0));
}

function getMaxWeaponsCap() {
  return WEAPONS.length;
}

function syncMoneyBadge() {
  const isFree = ruleArsenal.value === 'all';
  ruleMoney.disabled = isFree;
  if (ruleMaxWeapons) {
    ruleMaxWeapons.value = isFree ? `All ${WEAPONS.length} (Free)` : 'Unlimited ($)';
    ruleMaxWeapons.disabled = true;
  }
  btnFreeMode.classList.toggle('btn-accent', isFree);
  if (isFree) {
    moneyPerPlayerBadge.textContent = `FREE MODE — All ${WEAPONS.length} (Unlimited)`;
    return;
  }
  const money = getMatchBudget();
  moneyPerPlayerBadge.textContent = `$${money} / Tank (Unlimited Slots)`;
}

// ================= LOBBY INITIALIZATION =================
function renderRoster() {
  rosterCountEl.textContent = String(roster.length);
  rosterListEl.innerHTML = '';
  const arsenalMode = ruleArsenal.value;
  const budget = getMatchBudget();
  const maxW = getMaxWeaponsCap();

  roster.forEach((slot, idx) => {
    if (!Number.isInteger(slot.colorIndex)) slot.colorIndex = idx % PLAYER_COLORS.length;
    const row = document.createElement('div');
    row.className = 'roster-row';

    const colorBtn = document.createElement('button');
    colorBtn.type = 'button';
    colorBtn.className = 'color-picker-btn';
    const pal = PLAYER_COLORS[slot.colorIndex % PLAYER_COLORS.length];
    colorBtn.style.background = pal.primary;
    colorBtn.title = `Tank Color: ${pal.name} (Click to switch among 8 colors)`;
    colorBtn.addEventListener('click', () => {
      slot.colorIndex = (slot.colorIndex + 1) % PLAYER_COLORS.length;
      renderRoster();
    });

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 15;
    nameInput.value = slot.name;
    nameInput.disabled = !!slot.peerId;
    nameInput.addEventListener('input', () => {
      slot.name = nameInput.value;
    });

    const typeSelect = document.createElement('select');
    typeSelect.innerHTML = `
      <option value="human">Human</option>
      <option value="bot-easy">Bot (Easy)</option>
      <option value="bot-medium">Bot (Med)</option>
      <option value="bot-hard">Bot (Hard)</option>
    `;
    typeSelect.value = slot.isBot ? `bot-${slot.botDifficulty}` : 'human';
    typeSelect.disabled = !!slot.peerId;
    typeSelect.addEventListener('change', () => {
      const val = typeSelect.value;
      if (val === 'human') {
        slot.isBot = false;
        if (!Array.isArray(slot.loadout) || slot.loadout.length === 0) {
          slot.loadout = autoBuildLoadout(budget, maxW, 'effective');
        }
        if (BOT_NAMES.includes(slot.name)) {
          slot.name = `Player ${idx + 1}`;
          nameInput.value = slot.name;
        }
      } else {
        slot.isBot = true;
        slot.botDifficulty = val.split('-')[1];
        if (slot.name.startsWith('Player ')) {
          slot.name = BOT_NAMES[idx % BOT_NAMES.length];
          nameInput.value = slot.name;
        }
      }
      renderRoster();
    });

    const teamSelect = document.createElement('select');
    teamSelect.innerHTML = `
      <option value="A">Alpha</option>
      <option value="B">Bravo</option>
    `;
    teamSelect.value = slot.team || (idx % 2 === 0 ? 'A' : 'B');
    teamSelect.addEventListener('change', () => {
      slot.team = teamSelect.value;
    });

    const shopBtn = document.createElement('button');
    shopBtn.className = 'slot-shop-btn';
    if (arsenalMode === 'all') {
      shopBtn.textContent = `All ${WEAPONS.length} (FREE)`;
      shopBtn.disabled = true;
      shopBtn.style.opacity = '0.82';
    } else if (slot.isBot) {
      shopBtn.textContent = `Auto $${budget}`;
      shopBtn.disabled = true;
      shopBtn.style.opacity = '0.55';
    } else if (arsenalMode === 'budget') {
      if (!Array.isArray(slot.loadout) || slot.loadout.length === 0) {
        slot.loadout = ['shot'];
      }
      const spent = computeLoadoutCost(slot.loadout);
      shopBtn.textContent = `🛒 ${slot.loadout.length} Weapons ($${spent})`;
      shopBtn.title = 'Buy as many weapons as fit under your money budget';
      shopBtn.addEventListener('click', () => {
        openPreMatchShop(idx);
      });
    } else {
      shopBtn.textContent = arsenalMode === 'random' ? 'Random $' : 'Auto Best $';
      shopBtn.disabled = true;
    }

    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-slot-btn';
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remove slot';
    removeBtn.disabled = roster.length <= 2 || !!slot.peerId;
    removeBtn.addEventListener('click', () => {
      if (roster.length > 2) {
        roster.splice(idx, 1);
        renderRoster();
      }
    });

    row.append(colorBtn, nameInput, typeSelect, teamSelect, shopBtn, removeBtn);
    rosterListEl.appendChild(row);
  });
}

document.getElementById('btn-roster-up').addEventListener('click', () => {
  rosterListEl.scrollBy({ top: -54, behavior: 'smooth' });
});

document.getElementById('btn-roster-down').addEventListener('click', () => {
  rosterListEl.scrollBy({ top: 54, behavior: 'smooth' });
});

function renderMapCategoryTabs() {
  mapCatTabsEl.innerHTML = '';
  for (const cat of MAP_CATEGORIES) {
    const btn = document.createElement('button');
    const isCustomTab = cat === 'Custom';
    const label = isCustomTab ? `Custom (${savedCustomMaps.length})` : cat;
    btn.className = `cat-tab ${cat === activeMapCategory ? 'active' : ''}`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      activeMapCategory = cat;
      renderMapCategoryTabs();
      renderMapGrid();
    });
    mapCatTabsEl.appendChild(btn);
  }
}

function createSavedCustomCard(cfg) {
  const mapDef = buildCustomMap(cfg);
  const isSel = selectedCustomMap && selectedCustomMap.id === cfg.id;
  const card = document.createElement('div');
  card.className = `map-card ${isSel ? 'selected' : ''}`;

  const thumb = document.createElement('canvas');
  thumb.className = 'map-thumb';
  thumb.width = 240;
  thumb.height = 90;
  drawMapThumbnail(thumb, mapDef);

  const titleRow = document.createElement('div');
  titleRow.className = 'map-card-title';
  const nameSpan = document.createElement('span');
  nameSpan.textContent = cfg.name;

  const delBtn = document.createElement('button');
  delBtn.className = 'delete-map-btn';
  delBtn.textContent = 'Delete';
  delBtn.title = 'Delete this custom map';
  delBtn.addEventListener('click', (evt) => {
    evt.stopPropagation();
    savedCustomMaps = savedCustomMaps.filter((m) => m.id !== cfg.id);
    persistCustomMaps();
    if (selectedCustomMap && selectedCustomMap.id === cfg.id) {
      selectedCustomMap = null;
      selectedMapId = 'throwback';
      selectedMapNameEl.textContent = getMapById('throwback').name;
      selectedMapCatEl.textContent = getMapById('throwback').category;
    }
    renderMapCategoryTabs();
    renderMapGrid();
  });

  titleRow.append(nameSpan, delBtn);

  const desc = document.createElement('div');
  desc.className = 'map-card-desc';
  desc.textContent = mapDef.description;

  card.append(thumb, titleRow, desc);
  card.addEventListener('click', () => {
    selectedCustomMap = cfg;
    selectedMapNameEl.textContent = cfg.name;
    selectedMapCatEl.textContent = 'Custom';
    renderMapGrid();
  });
  return card;
}

function renderMapGrid() {
  mapGridEl.innerHTML = '';

  if (activeMapCategory === 'Custom') {
    // "+ Create New Custom Map" tile right inside the Custom tab
    const newCard = document.createElement('div');
    newCard.className = 'map-card custom-create-card';
    newCard.innerHTML = `
      <strong style="color:#2dd4bf; font-size:14px;">+ Create Custom Map</strong>
      <span class="map-card-desc">Design Hills, Cave, Space, City, Obstacles, Random Objects &amp; Tank Spawns</span>
    `;
    newCard.addEventListener('click', () => {
      document.getElementById('btn-open-custom-map').click();
    });
    mapGridEl.appendChild(newCard);

    for (const cfg of savedCustomMaps) {
      mapGridEl.appendChild(createSavedCustomCard(cfg));
    }
    return;
  }

  if (activeMapCategory === 'All' && savedCustomMaps.length > 0) {
    for (const cfg of savedCustomMaps) {
      mapGridEl.appendChild(createSavedCustomCard(cfg));
    }
  }

  const list = MAPS.filter((m) => activeMapCategory === 'All' || m.category === activeMapCategory);

  for (const mapDef of list) {
    const card = document.createElement('div');
    const isSel = !selectedCustomMap && mapDef.id === selectedMapId;
    card.className = `map-card ${isSel ? 'selected' : ''}`;

    const thumb = document.createElement('canvas');
    thumb.className = 'map-thumb';
    thumb.width = 240;
    thumb.height = 90;
    drawMapThumbnail(thumb, mapDef);

    const titleRow = document.createElement('div');
    titleRow.className = 'map-card-title';
    titleRow.innerHTML = `<span>${mapDef.name}</span><span class="map-card-xp">${mapDef.category}</span>`;

    const desc = document.createElement('div');
    desc.className = 'map-card-desc';
    desc.textContent = mapDef.description;

    card.append(thumb, titleRow, desc);
    card.addEventListener('click', () => {
      selectedCustomMap = null;
      selectedMapId = mapDef.id;
      selectedMapNameEl.textContent = mapDef.name;
      selectedMapCatEl.textContent = mapDef.category;
      renderMapGrid();
    });

    mapGridEl.appendChild(card);
  }
}

function drawMapThumbnail(canvas, mapDef) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, mapDef.theme.skyTop);
  skyGrad.addColorStop(1, mapDef.theme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  const { heights, extraSolidFn } = mapDef.generate(WORLD_WIDTH, WORLD_HEIGHT, 4242);

  if (extraSolidFn) {
    // Sample full 2D solid mask for caves, space asteroids, pillars, and bridges
    ctx.fillStyle = mapDef.theme.fillTop;
    for (let px = 0; px < w; px += 2) {
      const wx = Math.floor((px / w) * WORLD_WIDTH);
      for (let py = 0; py < h; py += 2) {
        const wy = Math.floor((py / h) * WORLD_HEIGHT);
        const base = wy >= heights[wx];
        if (extraSolidFn(wx, wy, base)) {
          const above = wy > 12 && extraSolidFn(wx, wy - 10, wy - 10 >= heights[wx]);
          ctx.fillStyle = !above ? mapDef.theme.topColor : mapDef.theme.fillTop;
          ctx.fillRect(px, py, 2, 2);
        }
      }
    }
    return;
  }

  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let px = 0; px < w; px++) {
    const wx = Math.floor((px / w) * WORLD_WIDTH);
    const py = (heights[wx] / WORLD_HEIGHT) * h;
    ctx.lineTo(px, py);
  }
  ctx.lineTo(w, h);
  ctx.closePath();

  const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
  fillGrad.addColorStop(0, mapDef.theme.fillTop);
  fillGrad.addColorStop(1, mapDef.theme.fillBottom);
  ctx.fillStyle = fillGrad;
  ctx.fill();

  ctx.strokeStyle = mapDef.theme.topColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let px = 0; px < w; px++) {
    const wx = Math.floor((px / w) * WORLD_WIDTH);
    const py = (heights[wx] / WORLD_HEIGHT) * h;
    if (px === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

document.getElementById('btn-add-human').addEventListener('click', () => {
  if (roster.length >= MAX_PLAYERS) return;
  roster.push({
    id: `slot-${Date.now()}-${Math.random()}`,
    name: `Player ${roster.length + 1}`,
    isBot: false,
    botDifficulty: 'medium',
    team: roster.length % 2 === 0 ? 'A' : 'B',
    loadout: autoBuildLoadout(getMatchBudget(), getMaxWeaponsCap(), 'effective'),
  });
  renderRoster();
});

ruleMoney.addEventListener('input', () => {
  syncMoneyBadge();
  renderRoster();
});

ruleMaxWeapons.addEventListener('input', () => {
  syncMoneyBadge();
  renderRoster();
});

ruleArsenal.addEventListener('change', () => {
  syncMoneyBadge();
  renderRoster();
});

btnFreeMode.addEventListener('click', () => {
  ruleArsenal.value = ruleArsenal.value === 'all' ? 'budget' : 'all';
  syncMoneyBadge();
  renderRoster();
});

document.querySelectorAll('.money-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (ruleArsenal.value === 'all') {
      ruleArsenal.value = 'budget';
    }
    ruleMoney.value = btn.dataset.money;
    syncMoneyBadge();
    renderRoster();
  });
});

document.getElementById('btn-auto-all-loadouts').addEventListener('click', () => {
  const budget = getMatchBudget();
  const cap = getMaxWeaponsCap();
  for (const slot of roster) {
    if (!slot.isBot) {
      slot.loadout = autoBuildLoadout(budget, cap, 'effective');
    }
  }
  renderRoster();
});

document.getElementById('btn-add-bot').addEventListener('click', () => {
  if (roster.length >= MAX_PLAYERS) return;
  roster.push({
    id: `slot-${Date.now()}-${Math.random()}`,
    name: BOT_NAMES[roster.length % BOT_NAMES.length],
    isBot: true,
    botDifficulty: 'medium',
    team: roster.length % 2 === 0 ? 'A' : 'B',
  });
  renderRoster();
});

document.getElementById('btn-fill-8').addEventListener('click', () => {
  while (roster.length < MAX_PLAYERS) {
    roster.push({
      id: `slot-${Date.now()}-${roster.length}`,
      name: BOT_NAMES[roster.length % BOT_NAMES.length],
      isBot: true,
      botDifficulty: roster.length % 3 === 0 ? 'hard' : 'medium',
      team: roster.length % 2 === 0 ? 'A' : 'B',
    });
  }
  renderRoster();
});

document.getElementById('btn-weapon-encyclopedia').addEventListener('click', () => {
  encyclopediaOnly = true;
  openWeaponModal();
});

// ================= ONLINE WEBSOCKET ROOMS =================
const isStaticHost =
  typeof location !== 'undefined' &&
  (location.hostname.endsWith('github.io') || location.protocol === 'file:');

if (isStaticHost && onlineStatusEl) {
  onlineStatusEl.textContent =
    'Static Play Ready: Solo vs Bots & Local Pass-and-Play work offline! (Deploy server.js on Render/Railway for Online Rooms)';
}

function ensureWebSocket() {
  if (isStaticHost) {
    return Promise.reject(new Error('Online rooms require Node server (npm start)'));
  }
  if (ws && ws.readyState === WebSocket.OPEN) return Promise.resolve(ws);
  return new Promise((resolve, reject) => {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${proto}//${location.host}/ws`);
    socket.onopen = () => {
      ws = socket;
      resolve(ws);
    };
    socket.onerror = (err) => reject(err);
    socket.onmessage = (evt) => handleWsPacket(JSON.parse(evt.data));
    socket.onclose = () => {
      onlineStatusEl.textContent = 'Disconnected from room server (Local & Bots ready)';
      roomCode = null;
    };
  });
}

function handleWsPacket(msg) {
  if (msg.type === 'welcome') {
    myClientId = msg.clientId;
  } else if (msg.type === 'room_created') {
    roomCode = msg.code;
    isRoomHost = true;
    roomPeers = msg.peers;
    onlineStatusEl.textContent = `Room ${roomCode} created! Share code "${roomCode}" (${roomPeers.length}/8 joined)`;
    syncPeersIntoRoster();
  } else if (msg.type === 'room_peers') {
    roomCode = msg.code;
    isRoomHost = msg.hostId === myClientId;
    roomPeers = msg.peers;
    onlineStatusEl.textContent = `Connected to Room ${roomCode} (${roomPeers.length}/8 players) — ${isRoomHost ? 'You are Host' : 'Waiting for Host'}`;
    syncPeersIntoRoster();
  } else if (msg.type === 'room_error') {
    onlineStatusEl.textContent = `Room Error: ${msg.message}`;
  } else if (msg.type === 'relay') {
    handleRelayPayload(msg.from, msg.payload);
  }
}

function syncPeersIntoRoster() {
  if (!roomPeers.length) return;
  const bots = roster.filter((s) => s.isBot);
  const newRoster = roomPeers.map((p, idx) => ({
    id: `peer-${p.id}`,
    peerId: p.id,
    name: p.name,
    isBot: false,
    botDifficulty: 'medium',
    team: idx % 2 === 0 ? 'A' : 'B',
    unlockedWeapons: Array.isArray(p.unlockedWeapons) ? p.unlockedWeapons : null,
  }));
  for (const b of bots) {
    if (newRoster.length < MAX_PLAYERS) newRoster.push(b);
  }
  if (newRoster.length < 2) {
    newRoster.push({ id: 'bot-fill', name: BOT_NAMES[0], isBot: true, botDifficulty: 'medium', team: 'B' });
  }
  roster = newRoster;
  renderRoster();
}

function relay(payload, includeSelf = false) {
  if (ws && ws.readyState === WebSocket.OPEN && roomCode) {
    ws.send(JSON.stringify({ type: 'relay', payload, includeSelf }));
  }
}

function handleRelayPayload(fromId, payload) {
  if (!payload) return;
  if (payload.kind === 'match_start') {
    startMatchLocal(payload.players, payload.mapId, payload.seed, payload.rules);
  } else if (payload.kind === 'turn_action' && engine) {
    const active = engine.getActiveTank();
    if (!active) return;
    if (active.peerId && fromId && fromId !== active.peerId) return;
    if (payload.action === 'aim') {
      engine.setActiveAim(payload.angle, payload.power);
    } else if (payload.action === 'move') {
      engine.moveActiveTank(payload.dir, payload.dt);
    } else if (payload.action === 'weapon') {
      engine.selectWeapon(payload.weaponId);
    } else if (payload.action === 'fire') {
      engine.setActiveAim(payload.angle, payload.power);
      engine.selectWeapon(payload.weaponId);
      engine.fireActiveTank();
    }
    syncHudControls();
  }
}

document.getElementById('btn-create-room').addEventListener('click', async () => {
  try {
    await ensureWebSocket();
    ws.send(JSON.stringify({
      type: 'create_room',
      name: onlineNameInput.value || 'Host',
      unlockedWeapons: [...playerProfile.unlockedWeapons],
    }));
  } catch {
    onlineStatusEl.textContent = 'Could not connect to server WebSocket.';
  }
});

document.getElementById('btn-join-room').addEventListener('click', async () => {
  const code = joinCodeInput.value.trim().toUpperCase();
  if (code.length < 4) {
    onlineStatusEl.textContent = 'Enter a 4-character room code.';
    return;
  }
  try {
    await ensureWebSocket();
    ws.send(JSON.stringify({
      type: 'join_room',
      code,
      name: onlineNameInput.value || 'Player',
      unlockedWeapons: [...playerProfile.unlockedWeapons],
    }));
  } catch {
    onlineStatusEl.textContent = 'Could not connect to server WebSocket.';
  }
});

// ================= MATCH LIFECYCLE =================
function gatherRules() {
  return {
    mode: ruleMode.value,
    arsenalMode: ruleArsenal.value,
    startingMoney: getMatchBudget(),
    maxWeapons: getMaxWeaponsCap(),
    wallMode: ruleWalls.value,
    startingHp: Number(ruleHp.value),
    armorTier: ruleArmor.value,
    turnDuration: Number(ruleTimer.value),
    windEnabled: ruleWind.checked,
    cratesEnabled: ruleCrates.checked,
  };
}

function buildMatchRoster() {
  return roster.map((r) => ({
    ...r,
    unlockedWeapons: !r.isBot
      ? (Array.isArray(r.unlockedWeapons) ? [...r.unlockedWeapons] : [...playerProfile.unlockedWeapons])
      : undefined,
  }));
}

async function requestLandscapeFullscreen() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // Browser / desktop fallback when orientation lock requires gesture or mobile hardware
  }
}

const rotateOverlay = document.getElementById('rotate-overlay');
const btnGoLandscape = document.getElementById('btn-go-landscape');
const btnDismissRotate = document.getElementById('btn-dismiss-rotate');
if (btnGoLandscape) {
  btnGoLandscape.addEventListener('click', () => {
    requestLandscapeFullscreen();
  });
}
if (btnDismissRotate && rotateOverlay) {
  btnDismissRotate.addEventListener('click', () => {
    rotateOverlay.classList.add('dismissed');
  });
}

document.getElementById('btn-start-match').addEventListener('click', () => {
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    requestLandscapeFullscreen();
  }
  const rules = gatherRules();
  const seed = Date.now();
  const mapChoice = selectedCustomMap ? { ...selectedCustomMap } : selectedMapId;
  const enrichedRoster = buildMatchRoster();
  if (roomCode && isRoomHost) {
    relay({ kind: 'match_start', players: enrichedRoster, mapId: mapChoice, seed, rules }, false);
  }
  startMatchLocal(enrichedRoster, mapChoice, seed, rules);
});

function appendBattleLog(evt) {
  const row = document.createElement('div');
  row.className = 'log-entry';
  if (evt.kind === 'attack') {
    row.innerHTML = `
      <span class="log-round">[R${evt.round}]</span>
      <strong style="color:${evt.actorColor}">${evt.actor}</strong>
      <span>used</span>
      <span class="log-weapon-badge" style="color:${evt.weaponColor}">${evt.weaponName}</span>
    `;
  } else if (evt.kind === 'ko') {
    row.innerHTML = `
      <span class="log-round">[R${evt.round}]</span>
      <strong style="color:${evt.actorColor}">${evt.actor}</strong>
      <span>destroyed</span>
      <strong style="color:${evt.targetColor}">${evt.target}</strong>
    `;
  }
  battleLogList.appendChild(row);
  battleLogList.scrollTop = battleLogList.scrollHeight;
}

function startMatchLocal(players, mapIdOrCustom, seed, rules) {
  lobbyScreen.classList.add('hidden');
  gameoverModal.classList.add('hidden');
  gameScreen.classList.remove('hidden');
  battleLogList.innerHTML = '';
  sound.startMusic();

  engine = new GameEngine({
    sound,
    mapId: typeof mapIdOrCustom === 'string' ? mapIdOrCustom : 'throwback',
    mode: rules.mode,
    arsenalMode: rules.arsenalMode,
    startingMoney: rules.startingMoney,
    maxWeapons: rules.maxWeapons,
    wallMode: rules.wallMode,
    startingHp: rules.startingHp,
    armorTier: rules.armorTier,
    turnDuration: rules.turnDuration,
    windEnabled: rules.windEnabled,
    cratesEnabled: rules.cratesEnabled,
    playerProfile,
    onEvent: handleEngineEvent,
  });

  engine.initMatch(players, mapIdOrCustom, seed);
  if (playerProfile.selectedWeaponId) {
    engine.selectWeapon(playerProfile.selectedWeaponId);
  }
  renderer.resetCamera();
  renderer.camera.autoFollow = true;
  updateZoomBadge();
  hudMapName.textContent = typeof mapIdOrCustom === 'object' ? (mapIdOrCustom.name || 'Custom Map') : getMapById(mapIdOrCustom).name;
  if (battleLogPanel) {
    battleLogPanel.classList.toggle('hidden', isMobileViewport());
    syncLogToggleBtn();
  }
  requestAnimationFrame(fitArenaStage);
  syncHudControls();
  renderPlayerStrip();

  if (animFrameId) cancelAnimationFrame(animFrameId);
  lastFrameTime = performance.now();
  animFrameId = requestAnimationFrame(gameLoop);
}

function handleEngineEvent(evt) {
  if (evt.type === 'turnStart') {
    botPlan = null;
    botThinkTimer = 0.55;
    botMoveTimer = 0;
    syncHudControls();
    renderPlayerStrip();
    const t = evt.tank;
    if (t && t.isBot) {
      // In online rooms, only the room host runs bots and broadcasts their fire action
      if (!roomCode || isRoomHost) {
        botPlan = computeBotPlan(engine, t);
        botMoveTimer = botPlan.moveDuration || 0;
      }
    }
  } else if (evt.type === 'log') {
    appendBattleLog(evt);
  } else if (evt.type === 'gameOver') {
    showGameOver(evt.winner);
    if (roomCode && isRoomHost) relay({ kind: 'match_end' });
  }
}

function isLocalControlAllowed() {
  if (!engine || engine.phase !== 'aiming') return false;
  const active = engine.getActiveTank();
  if (!active || !active.alive || active.isBot) return false;
  if (roomCode && active.peerId && active.peerId !== myClientId) return false;
  return true;
}

function gameLoop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (engine) {
    // Handle human movement
    if (isLocalControlAllowed()) {
      let dir = mouseMoveDir;
      if (keysHeld.has('KeyA') || keysHeld.has('ArrowLeft')) dir -= 1;
      if (keysHeld.has('KeyD') || keysHeld.has('ArrowRight')) dir += 1;
      dir = Math.max(-1, Math.min(1, dir));
      if (dir !== 0) {
        engine.moveActiveTank(dir, dt);
        if (roomCode) relay({ kind: 'turn_action', action: 'move', dir, dt });
        syncFuelAndReadouts();
      }

      // Keyboard fine aim
      let dAng = 0;
      let dPow = 0;
      if (keysHeld.has('KeyW') || keysHeld.has('ArrowUp')) dAng += 42 * dt;
      if (keysHeld.has('KeyS') || keysHeld.has('ArrowDown')) dAng -= 42 * dt;
      if (keysHeld.has('BracketRight') || keysHeld.has('Equal')) dPow += 35 * dt;
      if (keysHeld.has('BracketLeft') || keysHeld.has('Minus')) dPow -= 35 * dt;
      if (dAng !== 0 || dPow !== 0) {
        const active = engine.getActiveTank();
        engine.setActiveAim(active.angle + dAng, active.power + dPow);
        if (roomCode) relay({ kind: 'turn_action', action: 'aim', angle: active.angle, power: active.power });
        syncFuelAndReadouts();
      }
    }

    // Handle Bot turn
    const active = engine.getActiveTank();
    if (engine.phase === 'aiming' && active && active.isBot && botPlan) {
      if (botThinkTimer > 0) {
        botThinkTimer -= dt;
      } else if (botMoveTimer > 0 && botPlan.moveDir !== 0) {
        botMoveTimer -= dt;
        engine.moveActiveTank(botPlan.moveDir, dt);
      } else {
        engine.selectWeapon(botPlan.weaponId);
        engine.setActiveAim(botPlan.angle, botPlan.power);
        if (roomCode && isRoomHost) {
          relay({
            kind: 'turn_action',
            action: 'fire',
            angle: active.angle,
            power: active.power,
            weaponId: active.weaponId,
          });
        }
        engine.fireActiveTank();
        botPlan = null;
        syncHudControls();
      }
    }

    engine.update(dt);
    updateTopHud();
    renderer.render(engine, now / 1000, dt);
    updateZoomBadge();
  }

  animFrameId = requestAnimationFrame(gameLoop);
}

// ================= HUD SYNC =================
function syncHudControls() {
  if (!engine) return;
  const active = engine.getActiveTank();
  const canAct = isLocalControlAllowed();

  inputAngle.disabled = !canAct;
  inputPower.disabled = !canAct;
  btnFire.disabled = !canAct;
  btnMoveLeft.disabled = !canAct || (active && active.fuel <= 0);
  btnMoveRight.disabled = !canAct || (active && active.fuel <= 0);
  document.getElementById('btn-open-weapons').disabled = !canAct;

  if (active) {
    turnDot.style.background = active.color;
    turnLabel.textContent = active.isBot
      ? `${active.name} (BOT) Thinking...`
      : `${active.name}'s Turn`;
    const weapon = getWeaponById(active.weaponId);
    selectedWeaponDot.style.background = weapon.color;
    selectedWeaponName.textContent = weapon.name;
    if (selectedWeaponEmoji) {
      selectedWeaponEmoji.textContent = weapon.icon || '💥';
    }
    if (selectedWeaponImg) {
      const url = getWeaponImageUrl(weapon.id);
      if (url) {
        selectedWeaponImg.src = url;
        selectedWeaponImg.classList.remove('hidden');
      } else {
        selectedWeaponImg.classList.add('hidden');
      }
    }
  }
  syncFuelAndReadouts();
}

function syncFuelAndReadouts() {
  if (!engine) return;
  const active = engine.getActiveTank();
  if (!active) return;
  const canMove = isLocalControlAllowed() && active.fuel > 0;
  btnMoveLeft.disabled = !canMove;
  btnMoveRight.disabled = !canMove;
  hudFuel.textContent = String(Math.round(active.fuel));
  hudFuelBar.style.width = `${Math.max(0, Math.min(100, active.fuel))}%`;
  inputAngle.value = String(Math.round(active.angle));
  inputPower.value = String(Math.round(active.power));
  hudAngleVal.textContent = `${Math.round(active.angle)}°`;
  hudPowerVal.textContent = `${Math.round(active.power)}%`;
}

function updateTopHud() {
  if (!engine) return;
  hudRound.textContent = String(engine.round);
  if (engine.phase === 'aiming') {
    const secs = Math.max(0, Math.ceil(engine.turnTimer));
    hudTimer.textContent = `00:${String(secs).padStart(2, '0')}`;
  } else {
    hudTimer.textContent = '--:--';
  }
  if (!engine.windEnabled || engine.wind === 0) {
    hudWind.textContent = 'WIND: 0.0';
  } else if (engine.wind > 0) {
    hudWind.textContent = `WIND +${(engine.wind / 10).toFixed(1)} ▶`;
  } else {
    hudWind.textContent = `◀ WIND ${(engine.wind / 10).toFixed(1)}`;
  }

  // Update chip HP values cleanly
  const chips = playerStrip.children;
  for (let i = 0; i < engine.tanks.length && i < chips.length; i++) {
    const t = engine.tanks[i];
    const chip = chips[i];
    chip.classList.toggle('dead', !t.alive);
    chip.classList.toggle('active', engine.currentTurnIndex === i && engine.phase === 'aiming');
    chip.querySelector('.p-chip-hp').textContent = t.alive ? `${t.hp}${t.shield > 0 ? `+${t.shield}` : ''}` : 'DEAD';
  }
}

function renderPlayerStrip() {
  if (!engine) return;
  playerStrip.innerHTML = '';
  engine.tanks.forEach((t, idx) => {
    const chip = document.createElement('div');
    chip.className = `p-chip ${!t.alive ? 'dead' : ''} ${idx === engine.currentTurnIndex ? 'active' : ''}`;
    chip.innerHTML = `
      <span class="p-chip-dot" style="background:${t.color}"></span>
      <span>${t.name}${t.team ? ` [${t.team}]` : ''}</span>
      <span class="p-chip-hp">${t.hp}</span>
    `;
    playerStrip.appendChild(chip);
  });
}

// ================= CONTROLS & AIMING =================
inputAngle.addEventListener('input', () => {
  if (!isLocalControlAllowed()) return;
  const val = Number(inputAngle.value);
  engine.setActiveAim(val, undefined);
  syncFuelAndReadouts();
  if (roomCode) relay({ kind: 'turn_action', action: 'aim', angle: val, power: engine.getActiveTank().power });
});

inputPower.addEventListener('input', () => {
  if (!isLocalControlAllowed()) return;
  const val = Number(inputPower.value);
  engine.setActiveAim(undefined, val);
  syncFuelAndReadouts();
  if (roomCode) relay({ kind: 'turn_action', action: 'aim', angle: engine.getActiveTank().angle, power: val });
});

function triggerFire() {
  if (!isLocalControlAllowed()) return;
  const active = engine.getActiveTank();
  if (roomCode) {
    relay({
      kind: 'turn_action',
      action: 'fire',
      angle: active.angle,
      power: active.power,
      weaponId: active.weaponId,
    });
  }
  engine.fireActiveTank();
  syncHudControls();
}

btnFire.addEventListener('click', triggerFire);

btnMoveLeft.addEventListener('pointerdown', () => { mouseMoveDir = -1; });
btnMoveRight.addEventListener('pointerdown', () => { mouseMoveDir = 1; });
window.addEventListener('pointerup', () => {
  mouseMoveDir = 0;
  isDraggingAim = false;
  isPanning = false;
});

function updateZoomBadge() {
  btnZoomReset.textContent = `${Math.round(renderer.camera.targetZoom * 100)}%`;
  btnCamFollow.textContent = renderer.camera.autoFollow ? 'Follow: ON' : 'Follow: OFF';
  btnCamFollow.classList.toggle('btn-accent', renderer.camera.autoFollow);
}

btnZoomIn.addEventListener('click', () => {
  const active = engine && engine.getActiveTank();
  renderer.setZoom(renderer.camera.targetZoom + 0.3, active ? active.x : null, active ? active.y : null);
  updateZoomBadge();
});

btnZoomOut.addEventListener('click', () => {
  renderer.setZoom(renderer.camera.targetZoom - 0.3);
  updateZoomBadge();
});

btnZoomReset.addEventListener('click', () => {
  renderer.resetCamera();
  renderer.camera.autoFollow = true;
  updateZoomBadge();
});

btnCamFollow.addEventListener('click', () => {
  renderer.camera.autoFollow = !renderer.camera.autoFollow;
  updateZoomBadge();
});

gameCanvas.addEventListener('contextmenu', (evt) => evt.preventDefault());

gameCanvas.addEventListener(
  'wheel',
  (evt) => {
    evt.preventDefault();
    const factor = evt.deltaY < 0 ? 1.18 : 1 / 1.18;
    renderer.zoomAtCursor(evt.clientX, evt.clientY, renderer.camera.targetZoom * factor);
    updateZoomBadge();
  },
  { passive: false }
);

function updateAimFromPointer(evt) {
  if (!isLocalControlAllowed()) return;
  const active = engine.getActiveTank();
  const { x: wx, y: wy } = renderer.screenToWorld(evt.clientX, evt.clientY);

  const dx = wx - active.x;
  const dy = active.y - wy;
  const dist = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const power = Math.max(5, Math.min(100, ((dist - 30) / 140) * 100));

  engine.setActiveAim(angle, power);
  syncFuelAndReadouts();
  if (roomCode) relay({ kind: 'turn_action', action: 'aim', angle: active.angle, power: active.power });
}

gameCanvas.addEventListener('pointerdown', (evt) => {
  // Right-click or Middle-click pans when zoomed in
  if (evt.button === 1 || evt.button === 2) {
    isPanning = true;
    lastPanClientX = evt.clientX;
    lastPanClientY = evt.clientY;
    return;
  }
  if (!isLocalControlAllowed()) return;
  isDraggingAim = true;
  updateAimFromPointer(evt);
});

gameCanvas.addEventListener('pointermove', (evt) => {
  if (isPanning) {
    const rect = gameCanvas.getBoundingClientRect();
    const scaleX = (WORLD_WIDTH / rect.width) / renderer.camera.zoom;
    const scaleY = (WORLD_HEIGHT / rect.height) / renderer.camera.zoom;
    renderer.panCamera((lastPanClientX - evt.clientX) * scaleX, (lastPanClientY - evt.clientY) * scaleY);
    lastPanClientX = evt.clientX;
    lastPanClientY = evt.clientY;
    updateZoomBadge();
    return;
  }
  if (!isDraggingAim) return;
  updateAimFromPointer(evt);
});

window.addEventListener('keydown', (evt) => {
  if (gameScreen.classList.contains('hidden')) return;
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  keysHeld.add(evt.code);

  if (evt.code === 'Space' || evt.code === 'Enter') {
    if (weaponModal.classList.contains('hidden')) {
      evt.preventDefault();
      triggerFire();
    }
  } else if (evt.code === 'KeyQ') {
    if (weaponModal.classList.contains('hidden')) {
      encyclopediaOnly = false;
      openWeaponModal();
    } else {
      weaponModal.classList.add('hidden');
      weaponPreview.stop();
    }
  } else if (evt.code === 'KeyL') {
    battleLogPanel.classList.toggle('hidden');
    syncLogToggleBtn();
    requestAnimationFrame(fitArenaStage);
  } else if (evt.code === 'Escape') {
    weaponModal.classList.add('hidden');
    weaponPreview.stop();
  }
});

window.addEventListener('keyup', (evt) => {
  keysHeld.delete(evt.code);
});

const arenaViewportEl = document.getElementById('arena-viewport');
const arenaStageEl = document.getElementById('arena-stage');

function isMobileViewport() {
  return typeof window !== 'undefined' && (window.innerWidth <= 960 || window.innerHeight <= 580);
}

function syncLogToggleBtn() {
  if (!btnToggleLog || !battleLogPanel) return;
  const isOpen = !battleLogPanel.classList.contains('hidden');
  btnToggleLog.classList.toggle('btn-accent', isOpen);
}

function fitArenaStage() {
  if (!arenaViewportEl || !arenaStageEl) return;
  const cw = Math.max(160, arenaViewportEl.clientWidth - 4);
  const ch = Math.max(90, arenaViewportEl.clientHeight - 4);
  let w = cw;
  let h = w * (9 / 16);
  if (h > ch) {
    h = ch;
    w = h * (16 / 9);
  }
  arenaStageEl.style.width = `${Math.floor(w)}px`;
  arenaStageEl.style.height = `${Math.floor(h)}px`;
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', fitArenaStage);
  window.addEventListener('orientationchange', () => setTimeout(fitArenaStage, 120));
}

btnToggleLog.addEventListener('click', () => {
  battleLogPanel.classList.toggle('hidden');
  syncLogToggleBtn();
  requestAnimationFrame(fitArenaStage);
});

const btnCloseLog = document.getElementById('btn-close-log');
if (btnCloseLog) {
  btnCloseLog.addEventListener('click', () => {
    battleLogPanel.classList.add('hidden');
    syncLogToggleBtn();
    requestAnimationFrame(fitArenaStage);
  });
}

document.getElementById('btn-clear-log').addEventListener('click', () => {
  battleLogList.innerHTML = '';
});

function syncMusicUI() {
  const track = sound.getCurrentTrack();
  lobbyTrackName.textContent = track.name;
  hudTrackName.textContent = track.name;

  const bgmLabel = sound.musicEnabled ? 'BGM: ON' : 'BGM: OFF';
  btnMusic.textContent = bgmLabel;
  btnLobbyBgm.textContent = bgmLabel;
  btnMusic.classList.toggle('btn-accent', sound.musicEnabled);
  btnLobbyBgm.classList.toggle('btn-accent', sound.musicEnabled);

  const pauseIcon = sound.musicPaused || !sound.musicEnabled ? '▶' : '⏸';
  btnLobbyPause.textContent = pauseIcon;
  btnHudPause.textContent = pauseIcon;

  const loopText = sound.loopMode === 'one' ? '🔂 1' : '🔁 ALL';
  btnLobbyLoop.textContent = loopText;
  btnHudLoop.textContent = loopText;
  btnLobbyLoop.classList.toggle('btn-accent', sound.loopMode === 'one');
  btnHudLoop.classList.toggle('btn-accent', sound.loopMode === 'one');

  const volStr = `${Math.round(sound.musicVolume * 100)}%`;
  lobbyVolVal.textContent = volStr;
  hudVolVal.textContent = volStr;

  const sfxLabel = sound.sfxEnabled ? '🔊 Weapon SFX: ON' : '🔇 Weapon SFX: OFF';
  btnMute.textContent = sfxLabel;
  btnLobbySfx.textContent = sfxLabel;
  btnMute.classList.toggle('btn-accent', sound.sfxEnabled);
  btnLobbySfx.classList.toggle('btn-accent', sound.sfxEnabled);
}

sound.onTrackChange = () => syncMusicUI();

// Start continuous music on first user gesture anywhere in Lobby or Match
const unlockAndStartMusic = () => {
  sound.startMusic();
  syncMusicUI();
  window.removeEventListener('pointerdown', unlockAndStartMusic);
  window.removeEventListener('keydown', unlockAndStartMusic);
};
window.addEventListener('pointerdown', unlockAndStartMusic);
window.addEventListener('keydown', unlockAndStartMusic);

[btnLobbyBgm, btnMusic].forEach((b) =>
  b.addEventListener('click', () => {
    sound.toggleMusic();
    syncMusicUI();
  })
);

[btnLobbyPause, btnHudPause].forEach((b) =>
  b.addEventListener('click', () => {
    sound.togglePause();
    syncMusicUI();
  })
);

[document.getElementById('btn-lobby-next'), document.getElementById('btn-hud-next')].forEach((b) =>
  b.addEventListener('click', () => {
    sound.nextTrack();
    syncMusicUI();
  })
);

[btnLobbyLoop, btnHudLoop].forEach((b) =>
  b.addEventListener('click', () => {
    sound.toggleLoopMode();
    syncMusicUI();
  })
);

[document.getElementById('btn-lobby-voldown'), document.getElementById('btn-hud-voldown')].forEach((b) =>
  b.addEventListener('click', () => {
    sound.adjustVolume(-0.1);
    syncMusicUI();
  })
);

[document.getElementById('btn-lobby-volup'), document.getElementById('btn-hud-volup')].forEach((b) =>
  b.addEventListener('click', () => {
    sound.adjustVolume(0.1);
    syncMusicUI();
  })
);

[btnLobbySfx, btnMute].forEach((b) =>
  b.addEventListener('click', () => {
    sound.toggleSfx();
    syncMusicUI();
  })
);

document.getElementById('btn-back-lobby').addEventListener('click', () => {
  if (animFrameId) cancelAnimationFrame(animFrameId);
  gameScreen.classList.add('hidden');
  lobbyScreen.classList.remove('hidden');
  if (roomCode && isRoomHost) relay({ kind: 'match_end' });
});

function syncProgressionUI() {
  playerProfile = loadProgression();
  const prog = getLevelProgress(playerProfile.xp);
  if (progLevelLabel) progLevelLabel.textContent = `Lv ${prog.level}`;
  if (progXpBar) progXpBar.style.width = `${prog.pct}%`;
  if (progXpText) progXpText.textContent = prog.level >= 100 ? `${playerProfile.xp} XP (MAX)` : `${playerProfile.xp} XP`;
  if (progGearsText) progGearsText.textContent = `⚙ ${playerProfile.gears}`;
  if (armoryGearsBadge) armoryGearsBadge.textContent = `⚙ ${playerProfile.gears} Gears`;
}

function previewWeapon(w) {
  if (!w) return;
  const totalHits = w.strikeCount || w.childCount || w.summonCount || w.projectileCount || w.count || 1;
  previewWeaponName.textContent = `${w.icon || '💥'} ${w.name}`;
  previewWeaponName.style.color = w.color;
  previewWeaponTier.textContent = `T${w.upgradeTier} • ${w.rarity} • ${w.unlockLabel}`;
  const effTxt = w.specialEffect && w.specialEffect !== 'NONE' ? `  |  FX: ${w.specialEffect}` : '';
  previewWeaponStats.textContent = `DMG: ${w.damage}${totalHits > 1 ? ` ×${totalHits}` : ''}  |  RAD: ${w.explosionRadius}  |  CRATER: ${w.terrainDamage || 0}${effTxt}`;
  previewWeaponDesc.textContent = w.description;
  weaponPreview.start(w.id);
}

// ================= WEAPON ARMORY & PRE-MATCH SHOP MODAL =================
function updateShopBudgetBar() {
  if (shoppingSlotIndex === null) {
    shopBudgetBar.classList.add('hidden');
    return;
  }
  shopBudgetBar.classList.remove('hidden');
  const slot = roster[shoppingSlotIndex];
  const budget = getMatchBudget();
  const loadout = slot.loadout || ['shot'];
  const spent = computeLoadoutCost(loadout);
  const left = Math.max(0, budget - spent);
  shopTotalMoney.textContent = `$${budget}`;
  shopSpentMoney.textContent = `$${spent}`;
  shopLeftMoney.textContent = `$${left}`;
  shopSlotsUsed.textContent = `${loadout.length} (Unlimited)`;
}

function openPreMatchShop(slotIdx) {
  shoppingSlotIndex = slotIdx;
  encyclopediaOnly = false;
  const slot = roster[slotIdx];
  if (!Array.isArray(slot.loadout) || slot.loadout.length === 0) {
    slot.loadout = ['shot'];
  }
  weaponModalTitle.textContent = `Armory Shop — ${slot.name}`;
  weaponModalSub.textContent = `Buy as many weapons as fit within $${getMatchBudget()}! Free ($0) weapons cost nothing.`;
  updateShopBudgetBar();
  renderWeaponCategoryTabs();
  renderWeaponGrid();
  previewWeapon(WEAPONS[0]);
  weaponModal.classList.remove('hidden');
}

document.getElementById('btn-shop-auto-effective').addEventListener('click', () => {
  if (shoppingSlotIndex === null) return;
  roster[shoppingSlotIndex].loadout = autoBuildLoadout(getMatchBudget(), getMaxWeaponsCap(), 'effective');
  updateShopBudgetBar();
  renderWeaponGrid();
  renderRoster();
});

document.getElementById('btn-shop-auto-random').addEventListener('click', () => {
  if (shoppingSlotIndex === null) return;
  roster[shoppingSlotIndex].loadout = autoBuildLoadout(getMatchBudget(), getMaxWeaponsCap(), 'random');
  updateShopBudgetBar();
  renderWeaponGrid();
  renderRoster();
});

document.getElementById('btn-shop-clear').addEventListener('click', () => {
  if (shoppingSlotIndex === null) return;
  roster[shoppingSlotIndex].loadout = ['shot'];
  updateShopBudgetBar();
  renderWeaponGrid();
  renderRoster();
});

document.getElementById('btn-shop-done').addEventListener('click', () => {
  shoppingSlotIndex = null;
  weaponModal.classList.add('hidden');
  weaponPreview.stop();
  renderRoster();
});

document.getElementById('btn-open-weapons').addEventListener('click', () => {
  shoppingSlotIndex = null;
  encyclopediaOnly = false;
  openWeaponModal();
});
document.getElementById('btn-close-weapons').addEventListener('click', () => {
  shoppingSlotIndex = null;
  weaponModal.classList.add('hidden');
  weaponPreview.stop();
  renderRoster();
});
weaponSearch.addEventListener('input', renderWeaponGrid);
if (weaponSourceFilter) weaponSourceFilter.addEventListener('change', renderWeaponGrid);
if (weaponLevelFilter) weaponLevelFilter.addEventListener('change', renderWeaponGrid);

function openWeaponModal() {
  shoppingSlotIndex = null;
  weaponModalTitle.textContent = encyclopediaOnly ? `Weapon Armory (${WEAPONS.length})` : 'Select Weapon';
  weaponModalSub.textContent = 'Filter by category, unlock source or level — hover to preview & buy Gear/Upgrades!';
  syncProgressionUI();
  updateShopBudgetBar();
  renderWeaponCategoryTabs();
  renderWeaponGrid();
  const active = engine && engine.getActiveTank();
  const initial = active ? getWeaponById(active.weaponId) : getWeaponById(playerProfile.selectedWeaponId);
  previewWeapon(initial);
  weaponModal.classList.remove('hidden');
}

function renderWeaponCategoryTabs() {
  const cats = ['All', ...WEAPON_CATEGORIES];
  weaponCatTabs.innerHTML = '';
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.className = `cat-tab ${cat === activeWeaponCategory ? 'active' : ''}`;
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      activeWeaponCategory = cat;
      renderWeaponCategoryTabs();
      renderWeaponGrid();
    });
    weaponCatTabs.appendChild(btn);
  }
}

function renderWeaponGrid() {
  const active = engine && engine.getActiveTank();
  weaponGrid.innerHTML = '';
  syncProgressionUI();

  const isShop = shoppingSlotIndex !== null;
  const isBattlePicker = !isShop && !encyclopediaOnly && !!engine;
  const freeModeActive =
    (isBattlePicker && engine.arsenalMode === 'all') ||
    ruleArsenal.value === 'all';

  const effectiveProfile = freeModeActive ? null : playerProfile;
  const filtered = filterWeaponsList(
    WEAPONS,
    {
      search: weaponSearch.value,
      category: activeWeaponCategory,
      source: weaponSourceFilter ? weaponSourceFilter.value : 'all',
      levelRange: weaponLevelFilter ? weaponLevelFilter.value : 'all',
    },
    effectiveProfile
  );

  const shopSlot = isShop ? roster[shoppingSlotIndex] : null;
  const budget = getMatchBudget();
  const shopSpent = isShop ? computeLoadoutCost(shopSlot.loadout) : 0;
  const shopLeft = Math.max(0, budget - shopSpent);

  const appendCard = (w, opts) => {
    const { unlocked, owned, isSelected, canAfford } = opts;
    const style = getWeaponLevelStyle(w);
    const card = document.createElement('div');
    card.className = `weapon-card ${style.tierClass} ${!owned ? 'locked' : ''} ${isSelected ? 'selected' : ''}`;
    if (!unlocked && !freeModeActive) {
      card.title = `Locked: requires ${w.unlockLabel}`;
    } else if (isBattlePicker && !owned) {
      card.title = 'Not in this match loadout';
    }

    const costLabel = w.cost === 0 ? 'FREE' : `$${w.cost}`;
    const nextUpgrade = w.upgradesTo ? getWeaponById(w.upgradesTo) : null;
    const showUpgradeBtn = !freeModeActive && unlocked && nextUpgrade && !isWeaponUnlocked(nextUpgrade, playerProfile);
    const showBuyGearBtn = !freeModeActive && !unlocked && w.unlockType === 'gear';

    card.innerHTML = buildWeaponCardMarkup(w, {
      unlocked: freeModeActive ? true : isShop ? unlocked && owned : unlocked && owned,
      owned,
      isSelected,
      costLabel,
      showUpgradeBtn,
      upgradeWeapon: nextUpgrade,
      showBuyGearBtn,
      freeMode: freeModeActive,
    });

    card.addEventListener('mouseenter', () => {
      previewWeapon(w);
    });

    card.addEventListener('click', (evt) => {
      const actionBtn = evt.target.closest('.weapon-action-btn');
      if (actionBtn) {
        evt.stopPropagation();
        const act = actionBtn.dataset.action;
        const wId = actionBtn.dataset.weaponId;
        if (act === 'buy-gear') {
          const res = purchaseGearWeapon(playerProfile, wId);
          if (!res.ok) alert(res.reason);
        } else if (act === 'upgrade-weapon') {
          const res = upgradeWeaponTier(playerProfile, wId);
          if (!res.ok) alert(res.reason);
        }
        syncProgressionUI();
        renderWeaponGrid();
        return;
      }

      if (isShop) {
        if (isSelected) {
          if (shopSlot.loadout.length > 1) {
            shopSlot.loadout = shopSlot.loadout.filter((id) => id !== w.id);
          }
        } else if (canAfford) {
          shopSlot.loadout.push(w.id);
        }
        updateShopBudgetBar();
        renderWeaponGrid();
        renderRoster();
        return;
      }

      if (encyclopediaOnly) {
        if (!unlocked && !freeModeActive) return;
        setSavedSelectedWeapon(playerProfile, w.id);
        renderWeaponGrid();
        return;
      }

      if (!owned || !isLocalControlAllowed()) return;
      if (engine.selectWeapon(w.id)) {
        setSavedSelectedWeapon(playerProfile, w.id);
        if (roomCode) relay({ kind: 'turn_action', action: 'weapon', weaponId: w.id });
        syncHudControls();
        weaponModal.classList.add('hidden');
        weaponPreview.stop();
      }
    });

    weaponGrid.appendChild(card);
  };

  const renderLevelGroups = (items, resolveCardOpts) => {
    const grouped = groupWeaponsByLevelAndFamily(items);
    for (const levelGroup of grouped) {
      const levelHeader = document.createElement('div');
      levelHeader.className = `weapon-level-header ${levelGroup.tierClass || 'tier-lv1'}`;
      const famNames = levelGroup.families.map((f) => f.family).join(', ');
      levelHeader.innerHTML = `
        <span>${levelGroup.levelLabel}</span>
        <span class="weapon-family-tag">${famNames}</span>
      `;
      weaponGrid.appendChild(levelHeader);

      for (const famGroup of levelGroup.families) {
        for (const w of famGroup.items) {
          appendCard(w, resolveCardOpts(w));
        }
      }
    }
  };

  const evaluateState = (w) => {
    const unlocked = freeModeActive || isWeaponUnlocked(w, playerProfile);
    if (isShop) {
      const isSelected = shopSlot.loadout.includes(w.id);
      const canAfford = isSelected || freeModeActive || (unlocked && w.cost <= shopLeft);
      return { unlocked, owned: isSelected || canAfford, isSelected, canAfford };
    }
    if (encyclopediaOnly) {
      return { unlocked, owned: unlocked, isSelected: playerProfile.selectedWeaponId === w.id, canAfford: true };
    }
    const owned = freeModeActive || ((!active || active.inventory.has(w.id)) && unlocked);
    return { unlocked, owned, isSelected: active && active.weaponId === w.id, canAfford: true };
  };

  if (isBattlePicker) {
    const available = [];
    const unavailable = [];
    for (const w of filtered) {
      if (evaluateState(w).owned) available.push(w);
      else unavailable.push(w);
    }

    if (available.length > 0) {
      const availBanner = document.createElement('div');
      availBanner.className = 'weapon-section-banner available';
      availBanner.textContent = freeModeActive
        ? `✅ Free Mode — All Available Weapons (${available.length})`
        : `✅ Available for Battle (${available.length})`;
      weaponGrid.appendChild(availBanner);
      renderLevelGroups(available, evaluateState);
    }

    if (unavailable.length > 0) {
      const unavailBanner = document.createElement('div');
      unavailBanner.className = 'weapon-section-banner unavailable';
      unavailBanner.textContent = `🔒 Other Arsenal Weapons — Locked / Not Purchased (${unavailable.length})`;
      weaponGrid.appendChild(unavailBanner);
      renderLevelGroups(unavailable, evaluateState);
    }
    return;
  }

  renderLevelGroups(filtered, evaluateState);
}

// ================= GAME OVER MODAL =================
function showGameOver(winner) {
  winnerTitle.textContent = winner.label;
  winnerTitle.style.color = winner.color;
  winnerSub.textContent = `${engine.mapDef.name} • Completed in ${engine.round} Rounds`;

  const primaryHuman = engine.tanks.find((t) => !t.isBot && (!roomCode || t.peerId === myClientId)) || engine.tanks[0];
  const wonMatch =
    winner.type === 'player'
      ? primaryHuman && primaryHuman.alive
      : winner.type === 'team'
      ? primaryHuman && engine.tanks.some((t) => t.alive && t.team === primaryHuman.team)
      : false;
  const reward = awardMatchXp(playerProfile, {
    damageDealt: primaryHuman ? primaryHuman.damageDealt : 0,
    kills: primaryHuman ? primaryHuman.kills : 0,
    rounds: engine.round,
    shotsFired: primaryHuman ? primaryHuman.shotsFired : 0,
    won: wonMatch,
  });
  syncProgressionUI();

  const sorted = [...engine.tanks].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return b.damageDealt - a.damageDealt;
  });

  scoreboardEl.innerHTML = '';
  for (const t of sorted) {
    const row = document.createElement('div');
    row.className = 'score-row';
    row.innerHTML = `
      <span class="roster-color" style="background:${t.color}; height:18px;"></span>
      <strong>${t.name}${t.isBot ? ' (BOT)' : ''}</strong>
      <span>${t.kills} Kills</span>
      <span>${t.damageDealt} DMG</span>
      <span>${t.alive ? 'ALIVE' : 'KO'}</span>
    `;
    scoreboardEl.appendChild(row);
  }

  const rewardDiv = document.createElement('div');
  rewardDiv.className = 'reward-banner';
  const unlockNote =
    reward.newlyUnlocked.length > 0
      ? ` • Unlocked: ${reward.newlyUnlocked.slice(0, 3).map((id) => getWeaponById(id).name).join(', ')}${reward.newlyUnlocked.length > 3 ? ` +${reward.newlyUnlocked.length - 3} more` : ''}`
      : '';
  rewardDiv.textContent = `+${reward.earnedXp} XP  |  +${reward.earnedGears} Gears${reward.leveledUp ? `  •  LEVEL UP -> Lv ${reward.newLevel}!` : ''}${unlockNote}`;
  scoreboardEl.appendChild(rewardDiv);

  gameoverModal.classList.remove('hidden');
}

document.getElementById('btn-rematch').addEventListener('click', () => {
  const rules = gatherRules();
  const seed = Date.now();
  const mapChoice = selectedCustomMap ? { ...selectedCustomMap } : selectedMapId;
  const enrichedRoster = buildMatchRoster();
  if (roomCode && isRoomHost) {
    relay({ kind: 'match_start', players: enrichedRoster, mapId: mapChoice, seed, rules }, false);
  }
  startMatchLocal(enrichedRoster, mapChoice, seed, rules);
});

document.getElementById('btn-gameover-lobby').addEventListener('click', () => {
  gameoverModal.classList.add('hidden');
  gameScreen.classList.add('hidden');
  lobbyScreen.classList.remove('hidden');
});

// ================= CUSTOM MAP DESIGNER =================
function renderCustomMapPreview() {
  const mapDef = buildCustomMap(customMapDraft);
  drawMapThumbnail(customMapCanvas, mapDef);
  const pts = customMapDraft.spawnPoints || [];
  cmSpawnCount.textContent = String(pts.length);

  // Draw numbered Tank Spawn Deployment markers on custom map canvas
  const ctx = customMapCanvas.getContext('2d');
  const cw = customMapCanvas.width;
  const ch = customMapCanvas.height;
  pts.forEach((sp, idx) => {
    const px = (sp.x / WORLD_WIDTH) * cw;
    const py = (sp.y / WORLD_HEIGHT) * ch;
    const col = PLAYER_COLORS[idx % PLAYER_COLORS.length].primary;
    ctx.save();
    ctx.fillStyle = col;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#020617';
    ctx.font = 'bold 10px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), px, py + 0.5);
    ctx.restore();
  });
}

document.getElementById('btn-open-custom-map').addEventListener('click', () => {
  cmName.value = customMapDraft.name || 'My Custom Arena';
  cmPattern.value = customMapDraft.pattern || 'auto';
  cmRandomObjects.checked = !!customMapDraft.randomObjects;
  cmObjCount.value = String(customMapDraft.randomObjectsCount || 6);
  cmObjVal.textContent = cmObjCount.value;
  renderCustomMapPreview();
  customMapModal.classList.remove('hidden');
});

document.getElementById('btn-close-custom-map').addEventListener('click', () => {
  customMapModal.classList.add('hidden');
});

cmName.addEventListener('input', () => {
  customMapDraft.name = cmName.value.trim() || 'Custom Arena';
});

cmStyle.addEventListener('change', () => {
  customMapDraft.style = cmStyle.value;
  renderCustomMapPreview();
});

cmTheme.addEventListener('change', () => {
  customMapDraft.themeId = cmTheme.value;
  renderCustomMapPreview();
});

cmPattern.addEventListener('change', () => {
  customMapDraft.pattern = cmPattern.value;
  renderCustomMapPreview();
});

cmRoughness.addEventListener('input', () => {
  customMapDraft.roughness = Number(cmRoughness.value);
  cmRoughVal.textContent = cmRoughness.value;
  renderCustomMapPreview();
});

cmBridges.addEventListener('change', () => {
  customMapDraft.hasBridges = cmBridges.checked;
  renderCustomMapPreview();
});

cmRandomObjects.addEventListener('change', () => {
  customMapDraft.randomObjects = cmRandomObjects.checked;
  renderCustomMapPreview();
});

cmObjCount.addEventListener('input', () => {
  customMapDraft.randomObjectsCount = Number(cmObjCount.value);
  cmObjVal.textContent = cmObjCount.value;
  renderCustomMapPreview();
});

document.getElementById('btn-cm-random').addEventListener('click', () => {
  customMapDraft.seed = Math.floor(Math.random() * 999999) + 1;
  renderCustomMapPreview();
});

document.getElementById('btn-cm-clear-strokes').addEventListener('click', () => {
  customMapDraft.strokes = [];
  renderCustomMapPreview();
});

function setBrushActive(mode) {
  customBrushMode = mode;
  btnBrushAdd.classList.toggle('btn-accent', mode === 'add');
  btnBrushErase.classList.toggle('btn-accent', mode === 'erase');
  btnBrushSpawn.classList.toggle('btn-accent', mode === 'spawn');
}

btnBrushAdd.addEventListener('click', () => setBrushActive('add'));
btnBrushErase.addEventListener('click', () => setBrushActive('erase'));
btnBrushSpawn.addEventListener('click', () => setBrushActive('spawn'));

document.getElementById('btn-cm-clear-spawns').addEventListener('click', () => {
  customMapDraft.spawnPoints = [];
  renderCustomMapPreview();
});

function paintCustomStroke(evt, isInitialClick = false) {
  const rect = customMapCanvas.getBoundingClientRect();
  const wx = ((evt.clientX - rect.left) / rect.width) * WORLD_WIDTH;
  const wy = ((evt.clientY - rect.top) / rect.height) * WORLD_HEIGHT;
  if (customBrushMode === 'spawn') {
    if (!isInitialClick) return;
    if (customMapDraft.spawnPoints.length >= MAX_PLAYERS) {
      customMapDraft.spawnPoints.shift();
    }
    customMapDraft.spawnPoints.push({ x: Math.round(wx), y: Math.round(wy) });
    renderCustomMapPreview();
    return;
  }
  customMapDraft.strokes.push({ x: wx, y: wy, r: 42, mode: customBrushMode });
  renderCustomMapPreview();
}

customMapCanvas.addEventListener('pointerdown', (evt) => {
  isPaintingCustom = true;
  paintCustomStroke(evt, true);
});
customMapCanvas.addEventListener('pointermove', (evt) => {
  if (isPaintingCustom) paintCustomStroke(evt, false);
});
window.addEventListener('pointerup', () => {
  isPaintingCustom = false;
});

document.getElementById('btn-cm-apply').addEventListener('click', () => {
  const cleanName = (cmName.value || '').trim() || `Custom ${customMapDraft.style}`;
  const savedEntry = {
    ...customMapDraft,
    id: `custom-${Date.now()}`,
    name: cleanName,
    strokes: [...customMapDraft.strokes],
    spawnPoints: [...customMapDraft.spawnPoints],
  };
  savedCustomMaps.unshift(savedEntry);
  persistCustomMaps();
  selectedCustomMap = savedEntry;
  activeMapCategory = 'Custom';
  selectedMapNameEl.textContent = savedEntry.name;
  selectedMapCatEl.textContent = 'Custom';
  renderMapCategoryTabs();
  renderMapGrid();
  customMapModal.classList.add('hidden');
});

// Init lobby
syncMusicUI();
syncProgressionUI();
syncMoneyBadge();
renderRoster();
renderMapCategoryTabs();
renderMapGrid();
