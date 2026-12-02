import { WORLD_WIDTH, WORLD_HEIGHT, BEDROCK_Y } from './constants.js';
import { buildOldMaps } from './oldMapsData.js';

function seededRandom(seed) {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const MAP_CATEGORIES = [
  'All',
  'Classic',
  'Old Maps',
  'Cave',
  'Space',
  'Jungle',
  'Obstacles',
  'City',
  'Battlefield',
  'Random',
  'Custom',
];

export const TERRAIN_PATTERNS = [
  { id: 'auto', name: 'Auto (Match Theme)' },
  { id: 'veins', name: 'Glowing Magma Veins' },
  { id: 'circuit', name: 'Cyber Circuit Grid' },
  { id: 'crystals', name: 'Crystal Shards' },
  { id: 'roots', name: 'Jungle Roots & Vines' },
  { id: 'bricks', name: 'City Steel & Bricks' },
  { id: 'strata', name: 'Layered Rock Strata' },
  { id: 'smooth', name: 'Clean Smooth' },
];

export const MAP_THEMES = {
  cyber: {
    name: 'Cyber Cyan',
    topColor: '#22d3ee',
    fillTop: '#164e63',
    fillBottom: '#071420',
    skyTop: '#040814',
    skyBottom: '#0c1c36',
    veinColor: '#22d3ee',
    pattern: 'circuit',
  },
  cave: {
    name: 'Crystal Cave',
    topColor: '#38bdf8',
    fillTop: '#1e1b4b',
    fillBottom: '#09071a',
    skyTop: '#05040f',
    skyBottom: '#171436',
    veinColor: '#60a5fa',
    pattern: 'crystals',
  },
  magma: {
    name: 'Volcanic Magma',
    topColor: '#f97316',
    fillTop: '#450a0a',
    fillBottom: '#180404',
    skyTop: '#0b0303',
    skyBottom: '#2b0907',
    veinColor: '#f97316',
    pattern: 'veins',
  },
  space: {
    name: 'Deep Space',
    topColor: '#c084fc',
    fillTop: '#312e81',
    fillBottom: '#0c0a24',
    skyTop: '#02020a',
    skyBottom: '#110e2e',
    veinColor: '#c084fc',
    pattern: 'crystals',
  },
  jungle: {
    name: 'Jungle Emerald',
    topColor: '#4ade80',
    fillTop: '#14532d',
    fillBottom: '#052010',
    skyTop: '#030d0a',
    skyBottom: '#0b2920',
    veinColor: '#22c55e',
    pattern: 'roots',
  },
  city: {
    name: 'Neon Metro',
    topColor: '#f472b6',
    fillTop: '#334155',
    fillBottom: '#0f172a',
    skyTop: '#050714',
    skyBottom: '#1a1033',
    veinColor: '#f472b6',
    pattern: 'bricks',
  },
  battlefield: {
    name: 'Iron Battlefield',
    topColor: '#eab308',
    fillTop: '#3f3f46',
    fillBottom: '#18181b',
    skyTop: '#09090b',
    skyBottom: '#272017',
    veinColor: '#ca8a04',
    pattern: 'strata',
  },
  desert: {
    name: 'Desert Mesa',
    topColor: '#fb923c',
    fillTop: '#7c2d12',
    fillBottom: '#270e06',
    skyTop: '#100604',
    skyBottom: '#2d1208',
    veinColor: '#fb923c',
    pattern: 'strata',
  },
};

export const MAPS = [
  // ================= CLASSIC =================
  {
    id: 'throwback',
    name: 'Throwback',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Classic rolling hills balanced for every weapon class.',
    theme: MAP_THEMES.cyber,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.64 - Math.sin(u * Math.PI * 2.2) * 85 - Math.cos(u * Math.PI * 4.5) * 35;
      }
      return { heights };
    },
  },
  {
    id: 'lowlands',
    name: 'Lowlands',
    category: 'Classic',
    xpMult: '0.8x',
    description: 'Wide flat valley floor with gentle flank hills. Ideal for Rollers.',
    theme: MAP_THEMES.jungle,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const edgeLift = Math.pow(Math.abs(u - 0.5) * 2, 3) * 140;
        heights[x] = h * 0.78 - edgeLift - Math.sin(u * Math.PI * 6) * 12;
      }
      return { heights };
    },
  },
  {
    id: 'the-divide',
    name: 'The Divide',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Massive central peak splits the arena. Lob high or tunnel through!',
    theme: { ...MAP_THEMES.magma, topColor: '#f43f5e' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const centerDist = Math.abs(u - 0.5) * 2;
        const spire = Math.exp(-centerDist * centerDist * 18) * 390;
        heights[x] = h * 0.72 - spire - Math.sin(u * Math.PI * 5) * 22;
      }
      return { heights };
    },
  },
  {
    id: 'twin-peaks',
    name: 'Twin Peaks',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Two towering ridges flanking a central kill-zone basin.',
    theme: MAP_THEMES.space,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const p1 = Math.exp(-Math.pow((u - 0.3) * 7.5, 2)) * 280;
        const p2 = Math.exp(-Math.pow((u - 0.7) * 7.5, 2)) * 280;
        heights[x] = h * 0.72 - p1 - p2 - Math.cos(u * Math.PI * 8) * 14;
      }
      return { heights };
    },
  },
  {
    id: 'crater-valley',
    name: 'Crater Valley',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Steep cliffs drop into a deep bowl crater in the heart of the map.',
    theme: { ...MAP_THEMES.desert, topColor: '#f59e0b' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const d = (u - 0.5) * 2;
        const bowl = Math.pow(Math.abs(d), 1.8) * 280;
        const craterDip = Math.exp(-d * d * 12) * 70;
        heights[x] = h * 0.75 - bowl + craterDip - Math.sin(u * Math.PI * 10) * 10;
      }
      return { heights };
    },
  },
  {
    id: 'plateau',
    name: 'Plateau',
    category: 'Classic',
    xpMult: '0.9x',
    description: 'High central mesa overlooking sunken outer flanks.',
    theme: MAP_THEMES.desert,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const dist = Math.abs(u - 0.5);
        const mesa = 1 / (1 + Math.exp((dist - 0.27) * 35));
        heights[x] = h * 0.76 - mesa * 230 - Math.sin(u * Math.PI * 6) * 10;
      }
      return { heights };
    },
  },
  {
    id: 'the-uprising',
    name: 'The Uprising',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Dramatic ascending slope from western lowlands to eastern summit.',
    theme: MAP_THEMES.battlefield,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.78 - u * 310 - Math.sin(u * Math.PI * 9) * 24;
      }
      return { heights };
    },
  },
  {
    id: 'lob-land',
    name: 'Lob-land',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Sharp jagged spires force high-arc artillery precision.',
    theme: MAP_THEMES.city,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const spire = Math.abs(Math.sin(u * Math.PI * 5.5)) * 210;
        const micro = Math.sin(u * Math.PI * 17) * 28;
        heights[x] = h * 0.77 - spire - micro;
      }
      return { heights };
    },
  },
  {
    id: 'terrace',
    name: 'Terrace',
    category: 'Classic',
    xpMult: '1.0x',
    description: 'Stepped flat tiers ascending toward the center pyramid.',
    theme: { ...MAP_THEMES.cyber, topColor: '#2dd4bf', fillTop: '#115e59' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const pyramid = 1 - Math.abs(u - 0.5) * 2;
        const steps = Math.floor(pyramid * 5) / 5;
        heights[x] = h * 0.79 - steps * 270;
      }
      return { heights };
    },
  },

  // ================= CAVE MAPS =================
  {
    id: 'crystal-cave',
    name: 'Crystal Cave',
    category: 'Cave',
    xpMult: '1.2x',
    description: 'Enclosed underground cavern with stalactite ceiling! Use Bouncers, Lasers & Tunnelers.',
    theme: MAP_THEMES.cave,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      const ceiling = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.78 - Math.sin(u * Math.PI * 3.5) * 55 - Math.cos(u * Math.PI * 8) * 20;
        const stalactite = Math.abs(Math.sin(u * Math.PI * 11)) * 75;
        ceiling[x] = 105 + Math.sin(u * Math.PI * 2) * 35 + stalactite;
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (y <= ceiling[x]) return true;
        return baseSolid;
      };
      return { heights, extraSolidFn, spawnStartY: 310 };
    },
  },
  {
    id: 'magma-cavern',
    name: 'Magma Cavern',
    category: 'Cave',
    xpMult: '1.2x',
    description: 'Volcanic cave with central rock pillar and glowing cavern sky-openings.',
    theme: MAP_THEMES.magma,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.76 - Math.cos(u * Math.PI * 4) * 50 - Math.sin(u * Math.PI * 9) * 18;
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        const u = x / w;
        // Cave roof with two sky-vent openings
        const vent1 = Math.abs(u - 0.25) < 0.08;
        const vent2 = Math.abs(u - 0.75) < 0.08;
        const roofY = 135 + Math.sin(u * Math.PI * 7) * 38;
        if (!vent1 && !vent2 && y < roofY) return true;
        // Central hanging/ground stalagmite bridge
        if (x > w * 0.45 && x < w * 0.55 && y > 350 && y < 440) return true;
        return false;
      };
      return { heights, extraSolidFn, spawnStartY: 260 };
    },
  },

  // ================= SPACE MAPS =================
  {
    id: 'asteroid-belt',
    name: 'Asteroid Belt',
    category: 'Space',
    xpMult: '1.3x',
    description: 'Floating asteroid platforms suspended in deep space!',
    theme: MAP_THEMES.space,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w).fill(BEDROCK_Y - 10);
      const islands = [
        { cx: 190, cy: 520, rx: 125, ry: 48 },
        { cx: 470, cy: 380, rx: 115, ry: 42 },
        { cx: 800, cy: 490, rx: 150, ry: 54 },
        { cx: 1130, cy: 360, rx: 115, ry: 42 },
        { cx: 1410, cy: 530, rx: 125, ry: 48 },
      ];
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        for (const isl of islands) {
          const dx = (x - isl.cx) / isl.rx;
          const dy = (y - isl.cy) / isl.ry;
          if (dx * dx + dy * dy <= 1.0) return true;
        }
        return false;
      };
      return { heights, extraSolidFn, spawnStartY: 200 };
    },
  },
  {
    id: 'orbital-station',
    name: 'Orbital Station',
    category: 'Space',
    xpMult: '1.1x',
    description: 'Multi-deck starship platforms flanking a central reactor core.',
    theme: { ...MAP_THEMES.space, topColor: '#38bdf8', fillTop: '#1e293b' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w).fill(h * 0.83);
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        // Upper decks
        if (x > 140 && x < 420 && y > 470 && y < 504) return true;
        if (x > 1180 && x < 1460 && y > 470 && y < 504) return true;
        // Center bridge & reactor block
        if (x > 560 && x < 1040 && y > 360 && y < 398) return true;
        if (x > 740 && x < 860 && y > 540 && y < h * 0.83) return true;
        return false;
      };
      return { heights, extraSolidFn, spawnStartY: 260 };
    },
  },

  // ================= JUNGLE MAPS =================
  {
    id: 'jungle-canopy',
    name: 'Jungle Canopy',
    category: 'Jungle',
    xpMult: '1.1x',
    description: 'Lush rainforest floor beneath elevated canopy branch platforms.',
    theme: MAP_THEMES.jungle,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.77 - Math.sin(u * Math.PI * 3) * 58 - Math.cos(u * Math.PI * 7) * 22;
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        if (x > 220 && x < 480 && y > 440 && y < 470) return true;
        if (x > 640 && x < 960 && y > 350 && y < 382) return true;
        if (x > 1120 && x < 1380 && y > 440 && y < 470) return true;
        return false;
      };
      return { heights, extraSolidFn, spawnStartY: 240 };
    },
  },
  {
    id: 'ancient-ruins',
    name: 'Ancient Ruins',
    category: 'Jungle',
    xpMult: '1.0x',
    description: 'Overgrown stepped temple ruins with tall stone pillars.',
    theme: { ...MAP_THEMES.jungle, topColor: '#a3e635', fillTop: '#365314' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const step = Math.floor(Math.abs(u - 0.5) * 8) / 8;
        heights[x] = h * 0.62 + step * 150;
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        // Broken temple columns
        if ((x > 330 && x < 368 && y > 420) || (x > 1232 && x < 1270 && y > 420)) return true;
        if (x > 765 && x < 835 && y > 380) return true;
        return false;
      };
      return { heights, extraSolidFn };
    },
  },

  // ================= OBSTACLES MAPS =================
  {
    id: 'bunker-pillars',
    name: 'Bunker Pillars',
    category: 'Obstacles',
    xpMult: '1.1x',
    description: 'Tall vertical shield walls split the arena into tactical lanes.',
    theme: MAP_THEMES.cyber,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.78 - Math.sin(u * Math.PI * 5) * 28;
      }
      const pillars = [310, 590, 800, 1010, 1290];
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        for (let i = 0; i < pillars.length; i++) {
          const px = pillars[i];
          const top = i % 2 === 0 ? 330 : 410;
          if (Math.abs(x - px) < 20 && y > top) return true;
        }
        return false;
      };
      return { heights, extraSolidFn };
    },
  },
  {
    id: 'maze-barriers',
    name: 'Maze Barriers',
    category: 'Obstacles',
    xpMult: '1.2x',
    description: 'Staggered floating shields and ground walls test bank shots and tunnelers.',
    theme: MAP_THEMES.hazard || { ...MAP_THEMES.jungle, topColor: '#84cc16' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        heights[x] = h * 0.8 - Math.pow(Math.abs(u - 0.5) * 2, 2.2) * 160;
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        if (x > w * 0.34 && x < w * 0.66 && y > 350 && y < 386) return true;
        if (x > w * 0.14 && x < w * 0.27 && y > 430 && y < 462) return true;
        if (x > w * 0.73 && x < w * 0.86 && y > 430 && y < 462) return true;
        if (Math.abs(x - 530) < 16 && y > 480) return true;
        if (Math.abs(x - 1070) < 16 && y > 480) return true;
        return false;
      };
      return { heights, extraSolidFn };
    },
  },

  // ================= CITY MAPS =================
  {
    id: 'cyber-city',
    name: 'Cyber City',
    category: 'City',
    xpMult: '1.1x',
    description: 'Destructible neon skyscrapers of varying heights—blast towers down!',
    theme: MAP_THEMES.city,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      const buildings = [
        { x0: 0, x1: 140, y: 610 },
        { x0: 140, x1: 210, y: 740 },
        { x0: 210, x1: 350, y: 470 },
        { x0: 350, x1: 420, y: 750 },
        { x0: 420, x1: 580, y: 550 },
        { x0: 580, x1: 660, y: 745 },
        { x0: 660, x1: 930, y: 390 },
        { x0: 930, x1: 1010, y: 745 },
        { x0: 1010, x1: 1170, y: 540 },
        { x0: 1170, x1: 1240, y: 750 },
        { x0: 1240, x1: 1390, y: 460 },
        { x0: 1390, x1: 1460, y: 740 },
        { x0: 1460, x1: 1600, y: 600 },
      ];
      for (const b of buildings) {
        for (let x = b.x0; x < b.x1 && x < w; x++) {
          heights[x] = b.y;
        }
      }
      return { heights };
    },
  },
  {
    id: 'metro-skyline',
    name: 'Metro Skyline',
    category: 'City',
    xpMult: '1.2x',
    description: 'High-rise city blocks connected by an elevated skyway overpass.',
    theme: { ...MAP_THEMES.city, topColor: '#38bdf8' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      const blocks = [
        { x0: 0, x1: 180, y: 680 },
        { x0: 180, x1: 310, y: 500 },
        { x0: 310, x1: 430, y: 740 },
        { x0: 430, x1: 590, y: 580 },
        { x0: 590, x1: 720, y: 760 },
        { x0: 720, x1: 880, y: 450 },
        { x0: 880, x1: 1010, y: 760 },
        { x0: 1010, x1: 1170, y: 580 },
        { x0: 1170, x1: 1290, y: 740 },
        { x0: 1290, x1: 1420, y: 500 },
        { x0: 1420, x1: 1600, y: 680 },
      ];
      for (const b of blocks) {
        for (let x = b.x0; x < b.x1 && x < w; x++) heights[x] = b.y;
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        if (x > 340 && x < 1260 && y > 370 && y < 402) return true;
        return false;
      };
      return { heights, extraSolidFn, spawnStartY: 300 };
    },
  },

  // ================= BATTLEFIELD MAPS =================
  {
    id: 'trench-warfare',
    name: 'Trench Warfare',
    category: 'Battlefield',
    xpMult: '1.0x',
    description: 'Deep alternating bunkers and ridges built for close tactical shelling.',
    theme: MAP_THEMES.battlefield,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const wave = Math.sin(u * Math.PI * 10);
        const trench = Math.tanh(wave * 3.2) * 95;
        heights[x] = h * 0.66 - trench;
      }
      return { heights };
    },
  },
  {
    id: 'no-mans-land',
    name: "No Man's Land",
    category: 'Battlefield',
    xpMult: '1.1x',
    description: 'Shell-scarred frontline craters, foxholes, and reinforced earthworks.',
    theme: { ...MAP_THEMES.battlefield, topColor: '#f59e0b' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const scars = Math.abs(Math.sin(u * Math.PI * 12)) * 45;
        const ridge = Math.sin(u * Math.PI * 3) * 55;
        heights[x] = h * 0.72 - ridge - scars;
      }
      return { heights };
    },
  },
  {
    id: 'fortress-siege',
    name: 'Fortress Siege',
    category: 'Battlefield',
    xpMult: '1.1x',
    description: 'Twin fortified castle battlements separated by a central bridge.',
    theme: { ...MAP_THEMES.battlefield, topColor: '#e2e8f0' },
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const heights = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        if (x < 380 || x > 1220) {
          const battlement = Math.floor(x / 38) % 2 === 0 ? 480 : 515;
          heights[x] = battlement;
        } else {
          heights[x] = h * 0.78 - Math.exp(-Math.pow((x - 800) / 140, 2)) * 75;
        }
      }
      const extraSolidFn = (x, y, baseSolid) => {
        if (baseSolid) return true;
        if (x > 520 && x < 1080 && y > 470 && y < 502) return true;
        return false;
      };
      return { heights, extraSolidFn };
    },
  },

  // ================= OLD MAPS (82 MAPS FROM maps/ FOLDER) =================
  ...buildOldMaps(MAP_THEMES),

  // ================= RANDOM / GENERATED =================
  {
    id: 'generated',
    name: 'Generated (Random)',
    category: 'Random',
    xpMult: '1.2x',
    description: 'Randomly selects Hills, Cave, Space Islands, City, or Obstacles each match!',
    theme: MAP_THEMES.cyber,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT, seed = Date.now()) {
      const rand = seededRandom(seed);
      const styles = ['hills', 'cave', 'space', 'city', 'obstacles'];
      const style = styles[Math.floor(rand() * styles.length)];
      return buildCustomMap({
        style,
        themeId: ['cyber', 'cave', 'magma', 'space', 'jungle', 'city', 'battlefield'][Math.floor(rand() * 7)],
        roughness: 0.7 + rand() * 0.7,
        hasBridges: rand() < 0.6,
        seed,
      }).generate(w, h, seed);
    },
  },
];

/**
 * Procedural Custom Map Builder supporting 7 styles, custom themes, bridges, and brush strokes!
 */
export function buildCustomMap(config = {}) {
  const style = config.style || 'hills';
  const baseTheme = MAP_THEMES[config.themeId] || MAP_THEMES.cyber;
  const theme =
    config.pattern && config.pattern !== 'auto'
      ? { ...baseTheme, pattern: config.pattern }
      : baseTheme;
  const roughness = Number(config.roughness) || 1.0;
  const hasBridges = config.hasBridges !== undefined ? !!config.hasBridges : true;
  const randomObjects = !!config.randomObjects;
  const randomObjectsCount = Math.max(1, Math.min(12, Number(config.randomObjectsCount) || 6));
  const seed = Number(config.seed) || 2026;
  const strokes = Array.isArray(config.strokes) ? config.strokes : [];
  const spawnPoints = Array.isArray(config.spawnPoints) ? config.spawnPoints : [];

  return {
    id: config.id || 'custom',
    name: config.name || 'Custom Battlefield',
    category: 'Custom',
    xpMult: '1.2x',
    isCustom: true,
    spawnPoints,
    description: `Custom ${style} map${randomObjects ? ' + Random Objects' : ''}`,
    theme,
    generate(w = WORLD_WIDTH, h = WORLD_HEIGHT) {
      const rand = seededRandom(seed);
      const heights = new Float32Array(w);
      let extraSolidFn = null;
      let spawnStartY = 40;

      if (style === 'city') {
        let curX = 0;
        while (curX < w) {
          const bw = 70 + Math.floor(rand() * 110);
          const bh = 380 + Math.floor(rand() * 340);
          for (let x = curX; x < curX + bw && x < w; x++) heights[x] = bh;
          curX += bw;
        }
      } else if (style === 'space') {
        heights.fill(BEDROCK_Y - 8);
        const islands = [];
        const num = 5 + Math.floor(rand() * 3);
        for (let i = 0; i < num; i++) {
          islands.push({
            cx: 150 + ((i + 0.5) / num) * (w - 300) + (rand() - 0.5) * 60,
            cy: 300 + rand() * 300,
            rx: 85 + rand() * 65,
            ry: 32 + rand() * 25,
          });
        }
        spawnStartY = 180;
        extraSolidFn = (x, y, baseSolid) => {
          if (baseSolid) return true;
          for (const isl of islands) {
            const dx = (x - isl.cx) / isl.rx;
            const dy = (y - isl.cy) / isl.ry;
            if (dx * dx + dy * dy <= 1) return true;
          }
          return false;
        };
      } else {
        const f1 = 1.5 + rand() * 2.5;
        const f2 = 4 + rand() * 5;
        const p1 = rand() * Math.PI * 2;
        const p2 = rand() * Math.PI * 2;
        const a1 = (75 + rand() * 90) * roughness;
        const a2 = (28 + rand() * 45) * roughness;
        const base = style === 'cave' ? h * 0.77 : h * 0.66;

        for (let x = 0; x < w; x++) {
          const u = x / w;
          heights[x] = base - Math.sin(u * Math.PI * f1 + p1) * a1 - Math.sin(u * Math.PI * f2 + p2) * a2;
        }

        if (style === 'cave') {
          spawnStartY = 270;
          const cp = rand() * Math.PI * 2;
          extraSolidFn = (x, y, baseSolid) => {
            if (y < 120 + Math.sin((x / w) * Math.PI * 6 + cp) * 45) return true;
            return baseSolid;
          };
        } else if (style === 'obstacles') {
          const pillars = [280, 560, 800, 1040, 1320].map((px) => px + (rand() - 0.5) * 40);
          extraSolidFn = (x, y, baseSolid) => {
            if (baseSolid) return true;
            for (const px of pillars) {
              if (Math.abs(x - px) < 18 && y > 350) return true;
            }
            return false;
          };
        }
      }

      if (hasBridges && style !== 'space') {
        const prevFn = extraSolidFn;
        extraSolidFn = (x, y, baseSolid) => {
          const s = prevFn ? prevFn(x, y, baseSolid) : baseSolid;
          if (s) return true;
          if (x > w * 0.36 && x < w * 0.64 && y > 380 && y < 410) return true;
          return false;
        };
      }

      if (randomObjects) {
        const objRand = seededRandom(seed + 777);
        const objects = [];
        for (let i = 0; i < randomObjectsCount; i++) {
          const kind = ['block', 'orb', 'pillar'][Math.floor(objRand() * 3)];
          const cx = 130 + objRand() * (w - 260);
          const cy = kind === 'pillar' ? 420 + objRand() * 140 : 230 + objRand() * 270;
          const rx = kind === 'pillar' ? 14 + objRand() * 12 : 45 + objRand() * 65;
          const ry = kind === 'pillar' ? 180 : 16 + objRand() * 26;
          objects.push({ kind, cx, cy, rx, ry });
        }
        const prevFn = extraSolidFn;
        extraSolidFn = (x, y, baseSolid) => {
          const s = prevFn ? prevFn(x, y, baseSolid) : baseSolid;
          if (s) return true;
          for (const o of objects) {
            if (o.kind === 'orb') {
              const dx = (x - o.cx) / o.rx;
              const dy = (y - o.cy) / o.ry;
              if (dx * dx + dy * dy <= 1) return true;
            } else if (o.kind === 'pillar') {
              if (Math.abs(x - o.cx) <= o.rx && y >= o.cy) return true;
            } else {
              if (Math.abs(x - o.cx) <= o.rx && Math.abs(y - o.cy) <= o.ry) return true;
            }
          }
          return false;
        };
      }

      if (strokes.length > 0) {
        const prevFn = extraSolidFn;
        extraSolidFn = (x, y, baseSolid) => {
          let s = prevFn ? prevFn(x, y, baseSolid) : baseSolid;
          for (const st of strokes) {
            const dx = x - st.x;
            const dy = y - st.y;
            if (dx * dx + dy * dy <= st.r * st.r) {
              s = st.mode === 'add';
            }
          }
          return s;
        };
      }

      return { heights, extraSolidFn, spawnStartY };
    },
  };
}

export function getMapById(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}
