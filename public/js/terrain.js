import { WORLD_WIDTH, WORLD_HEIGHT, BEDROCK_Y } from './constants.js';

/**
 * 2D destructible bitmap terrain engine.
 * Supports true craters, tunneling, terrain building, and smooth canvas rendering.
 */
export class Terrain {
  constructor(width = WORLD_WIDTH, height = WORLD_HEIGHT) {
    this.width = width;
    this.height = height;
    this.mask = new Uint8Array(width * height);
    this.theme = {
      topColor: '#22d3ee',
      fillTop: '#134e4a',
      fillBottom: '#071923',
      skyTop: '#050816',
      skyBottom: '#0f172a',
    };
    this.canvas = null;
    this.ctx = null;
    this.dirty = true;

    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = width;
      this.canvas.height = height;
      this.ctx = this.canvas.getContext('2d');
    }
  }

  setTheme(theme) {
    this.theme = { ...this.theme, ...theme };
  }

  /**
   * Populate the terrain bitmap from a column height array (top Y coordinate per X).
   * Optionally accepts a ceiling/void callback for floating platforms or bridges.
   */
  buildFromHeights(heights, extraSolidFn = null) {
    this.mask.fill(0);
    const w = this.width;
    const h = this.height;

    for (let x = 0; x < w; x++) {
      const topY = Math.max(40, Math.min(BEDROCK_Y - 12, Math.round(heights[x])));
      for (let y = topY; y < h; y++) {
        this.mask[rowOffset(y, w) + x] = 1;
      }
    }

    if (extraSolidFn) {
      for (let y = 0; y < BEDROCK_Y; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const v = extraSolidFn(x, y, this.mask[row + x] === 1);
          this.mask[row + x] = v ? 1 : 0;
        }
      }
    }

    this.renderFullCanvas();
  }

  isSolid(x, y) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width) return false;
    if (iy < 0) return false;
    if (iy >= this.height) return true; // Solid floor boundary
    return this.mask[iy * this.width + ix] === 1;
  }

  isInBoundsSolid(x, y) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return this.mask[iy * this.width + ix] === 1;
  }

  /**
   * Find the Y coordinate of the ground surface at column x, searching downward from startY.
   * Returns null if there is no solid pixel below startY inside map bounds.
   */
  findSurfaceY(x, startY = 0) {
    const ix = Math.max(0, Math.min(this.width - 1, Math.round(x)));
    const y0 = Math.max(0, Math.round(startY));
    for (let y = y0; y < this.height; y++) {
      if (this.mask[y * this.width + ix] === 1) {
        return y;
      }
    }
    return this.height - 1;
  }

  /**
   * Find the highest solid pixel at column x (useful for AI sky clearance checks).
   */
  getTopY(x) {
    const ix = Math.max(0, Math.min(this.width - 1, Math.round(x)));
    for (let y = 0; y < this.height; y++) {
      if (this.mask[y * this.width + ix] === 1) {
        return y;
      }
    }
    return this.height;
  }

  /**
   * Carve a circular crater out of terrain.
   */
  carveCircle(cx, cy, radius) {
    if (radius <= 0) return;
    const r = Math.round(radius);
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(BEDROCK_Y - 1, Math.ceil(cy + r)); // indestructible bedrock floor

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          this.mask[row + x] = 0;
        }
      }
    }

    if (this.ctx) {
      const ctx = this.ctx;
      ctx.save();
      // Clip strictly above the bedrock floor so visual terrain matches physics mask
      ctx.beginPath();
      ctx.rect(0, 0, this.width, BEDROCK_Y);
      ctx.clip();

      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Theme-matched scorch/glow rim around carved crater
      ctx.globalCompositeOperation = 'source-atop';
      ctx.strokeStyle = this.theme.pattern === 'veins' ? 'rgba(249, 115, 22, 0.78)' : 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = this.theme.veinColor || this.theme.topColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Add a circular mound of terrain (for Builder, Molehill).
   */
  addCircle(cx, cy, radius) {
    if (radius <= 0) return;
    const r = Math.round(radius);
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(30, Math.floor(cy - r));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + r));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          this.mask[row + x] = 1;
        }
      }
    }

    if (this.ctx) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const grad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
      grad.addColorStop(0, this.theme.fillTop);
      grad.addColorStop(1, this.theme.fillBottom);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = this.theme.topColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Build a rectangular defensive wall or fortress pillar.
   */
  addWallRect(cx, bottomY, halfWidth, height) {
    const x0 = Math.max(0, Math.round(cx - halfWidth));
    const x1 = Math.min(this.width - 1, Math.round(cx + halfWidth));
    const y1 = Math.min(BEDROCK_Y - 1, Math.round(bottomY + 12));
    const y0 = Math.max(40, Math.round(bottomY - height));

    for (let y = y0; y <= y1; y++) {
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        this.mask[row + x] = 1;
      }
    }
    this.renderFullCanvas();
  }

  /**
   * Carve a deep V-shaped funnel crater trap around (cx, cy).
   */
  carveFunnelTrap(cx, cy, halfWidth = 72, depth = 95) {
    const x0 = Math.max(0, Math.round(cx - halfWidth));
    const x1 = Math.min(this.width - 1, Math.round(cx + halfWidth));
    for (let x = x0; x <= x1; x++) {
      const ratio = 1 - Math.abs(x - cx) / Math.max(1, halfWidth);
      const carveToY = Math.min(BEDROCK_Y - 1, Math.round(cy + depth * ratio));
      for (let y = Math.max(0, Math.round(cy - 60)); y <= carveToY; y++) {
        this.mask[y * this.width + x] = 0;
      }
    }
    this.renderFullCanvas();
  }

  /**
   * Flatten terrain columns within [cx - halfWidth, cx + halfWidth] to target surface Y.
   */
  flattenTerrainBand(cx, targetY, halfWidth = 130) {
    const ty = Math.max(80, Math.min(BEDROCK_Y - 14, Math.round(targetY)));
    const x0 = Math.max(0, Math.round(cx - halfWidth));
    const x1 = Math.min(this.width - 1, Math.round(cx + halfWidth));
    for (let x = x0; x <= x1; x++) {
      for (let y = 0; y < BEDROCK_Y; y++) {
        this.mask[y * this.width + x] = y >= ty ? 1 : 0;
      }
    }
    this.renderFullCanvas();
  }

  /**
   * Render the entire terrain bitmap to the offscreen canvas with gradient fill & neon surface rim.
   */
  renderFullCanvas() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.clearRect(0, 0, w, h);

    const img = ctx.createImageData(w, h);
    const data = img.data;

    const topRgb = hexToRgb(this.theme.fillTop);
    const botRgb = hexToRgb(this.theme.fillBottom);
    const rimRgb = hexToRgb(this.theme.topColor);
    const veinRgb = hexToRgb(this.theme.veinColor || this.theme.topColor);
    const pattern = this.theme.pattern || 'strata';

    for (let x = 0; x < w; x++) {
      let depthFromAir = 0;
      for (let y = 0; y < h; y++) {
        const idx = y * w + x;
        if (this.mask[idx] === 1) {
          const aboveAir = y === 0 || this.mask[(y - 1) * w + x] === 0;
          if (aboveAir) {
            depthFromAir = 0;
          } else {
            depthFromAir++;
          }

          const p = idx * 4;
          if (depthFromAir <= 3) {
            // Bright neon surface edge
            const blend = depthFromAir / 4;
            data[p] = Math.round(rimRgb.r * (1 - blend) + topRgb.r * blend);
            data[p + 1] = Math.round(rimRgb.g * (1 - blend) + topRgb.g * blend);
            data[p + 2] = Math.round(rimRgb.b * (1 - blend) + topRgb.b * blend);
            data[p + 3] = 255;
          } else {
            const t = Math.min(1, y / h);
            let br = topRgb.r * (1 - t) + botRgb.r * t;
            let bg = topRgb.g * (1 - t) + botRgb.g * t;
            let bb = topRgb.b * (1 - t) + botRgb.b * t;

            let accent = 0;
            if (pattern === 'veins' && depthFromAir > 18) {
              const wv = Math.abs(Math.sin(x * 0.022 + Math.sin(y * 0.035) * 2.1) + Math.cos(y * 0.028 - x * 0.01));
              if (wv < 0.045) accent = 0.72;
            } else if (pattern === 'circuit' && depthFromAir > 14) {
              const gx = x % 64;
              const gy = y % 48;
              if ((gx === 0 && (Math.floor(y / 48) + Math.floor(x / 64)) % 2 === 0) || (gy === 0 && x % 128 < 64)) {
                accent = 0.34;
              }
            } else if (pattern === 'crystals' && depthFromAir > 12) {
              const facet = ((Math.sin((x + y) * 0.045) * Math.cos((x - y) * 0.04)) + 1) * 0.5;
              if (facet > 0.88) accent = 0.28;
              else {
                const stepShade = Math.floor(facet * 4) * 5 - 8;
                br += stepShade; bg += stepShade; bb += stepShade;
              }
            } else if (pattern === 'roots' && depthFromAir > 10) {
              const vine = Math.abs(Math.sin(x * 0.035 + Math.cos(y * 0.025) * 1.8));
              if (vine < 0.05) accent = 0.32;
            } else if (pattern === 'bricks' && depthFromAir > 10) {
              const rowIdx = Math.floor(y / 28);
              const bx = (x + (rowIdx % 2) * 32) % 64;
              const by = y % 28;
              if (by === 0 || bx === 0) accent = 0.22;
              else if (bx > 18 && bx < 26 && by > 8 && by < 18 && (Math.floor(x / 64) + rowIdx) % 3 === 0) {
                accent = 0.35; // faint lit building windows
              }
            } else if (pattern === 'strata') {
              const strata = ((Math.sin(x * 0.02 + y * 0.09) + 1) * 0.5) * 16 - 8;
              br += strata; bg += strata; bb += strata;
            }

            if (accent > 0) {
              br = br * (1 - accent) + veinRgb.r * accent;
              bg = bg * (1 - accent) + veinRgb.g * accent;
              bb = bb * (1 - accent) + veinRgb.b * accent;
            }

            data[p] = clampByte(br);
            data[p + 1] = clampByte(bg);
            data[p + 2] = clampByte(bb);
            data[p + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Draw subtle indestructible bedrock floor strip so players always see the bottom boundary
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(0, BEDROCK_Y, w, h - BEDROCK_Y);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, BEDROCK_Y);
    ctx.lineTo(w, BEDROCK_Y);
    ctx.stroke();
    ctx.restore();

    this.dirty = false;
  }
}

function rowOffset(y, w) {
  return y * w;
}

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}
