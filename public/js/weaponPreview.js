import { getWeaponById } from './weapons.js';

/**
 * Renders a live looping 2.8-second animated attack preview on a mini canvas
 * whenever the user hovers over a weapon card in the Weapon Armory.
 */
export class WeaponPreviewAnimator {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = canvas.width;
    this.h = canvas.height;
    this.weapon = null;
    this.rafId = null;
    this.lastTime = 0;
    this.cycleTimer = 0;
    this.cycleDuration = 2.65;

    // Mini world state
    this.ground = new Float32Array(this.w);
    this.projectiles = [];
    this.effects = [];
    this.particles = [];
    this.pending = [];
    this.mounds = [];
    this.craters = [];
  }

  start(weaponId) {
    this.weapon = getWeaponById(weaponId);
    this.resetCycle();
    if (!this.rafId) {
      this.lastTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;
        this.update(dt);
        this.draw();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resetCycle() {
    this.cycleTimer = 0;
    this.projectiles = [];
    this.effects = [];
    this.particles = [];
    this.pending = [];
    this.mounds = [];
    this.craters = [];

    const w = this.w;
    const h = this.h;
    const isDrill = this.weapon && (this.weapon.behavior === 'tunneler' || this.weapon.behavior === 'digger' || this.weapon.behavior === 'railgun');
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const hill = isDrill ? Math.exp(-Math.pow((u - 0.5) * 6, 2)) * 52 : Math.sin(u * Math.PI * 2.2) * 14;
      this.ground[x] = h * 0.74 - hill;
    }

    if (!this.weapon) return;
    this.launchPreviewShot();
  }

  getGroundY(x) {
    const ix = Math.max(0, Math.min(this.w - 1, Math.round(x)));
    let y = this.ground[ix];
    for (const m of this.mounds) {
      const dx = x - m.x;
      if (Math.abs(dx) <= m.r) {
        y = Math.min(y, m.y - Math.sqrt(Math.max(0, m.r * m.r - dx * dx)));
      }
    }
    return y;
  }

  launchPreviewShot() {
    const wp = this.weapon;
    const sx = 52;
    const sy = this.getGroundY(sx) - 10;
    const tx = this.w - 58;
    const ty = this.getGroundY(tx) - 10;

    if (wp.behavior === 'laser' || wp.behavior === 'railgun' || wp.behavior === 'chain-lightning') {
      const ang = Math.atan2(sy - ty, tx - sx);
      const ex = wp.behavior === 'railgun' ? this.w - 20 : tx;
      const ey = wp.behavior === 'railgun' ? sy - Math.tan(ang) * (ex - sx) : ty;
      this.effects.push({ type: 'laser', x1: sx, y1: sy, x2: ex, y2: ey, color: wp.color, life: 0.9, maxLife: 0.9 });
      this.spawnExplosion(tx, ty, 20, wp.color);
      if (wp.behavior === 'chain-lightning') {
        this.effects.push({ type: 'laser', x1: tx, y1: ty, x2: tx - 46, y2: ty - 14, color: '#fde047', life: 0.75, maxLife: 0.75 });
      }
      return;
    }

    const count = wp.behavior === 'burst' ? (wp.count || 5) : (wp.count || 1);
    const delay = wp.behavior === 'burst' ? 0.08 : 0;

    for (let i = 0; i < count; i++) {
      this.pending.push({
        timer: i * delay,
        fn: () => {
          const isFlat = wp.behavior === 'straight' || wp.behavior === 'seagull';
          const isTunneler = wp.behavior === 'tunneler';
          let vx = isFlat ? 220 : isTunneler ? 195 : 148;
          let vy = isFlat ? (wp.behavior === 'seagull' ? -15 : -8) : isTunneler ? -65 : -195;
          if (count > 1 && wp.behavior !== 'burst') {
            const spread = ((i / (count - 1)) - 0.5) * 0.35;
            const spd = Math.hypot(vx, vy);
            const baseA = Math.atan2(vy, vx) + spread;
            vx = Math.cos(baseA) * spd;
            vy = Math.sin(baseA) * spd;
          }
          this.projectiles.push({
            x: sx + 10,
            y: sy - 4,
            vx,
            vy,
            age: 0,
            bounces: wp.bounces || 0,
            splitLeft: wp.splitDepth || 0,
            hasSplit: false,
            rolling: false,
            rollDir: 1,
            rollTimer: 0,
            drilling: false,
            drillLeft: 75,
            twinkleTimer: 0,
            trail: [],
            color: wp.color,
            behavior: wp.behavior,
          });
        },
      });
    }
  }

  spawnExplosion(x, y, r, color) {
    this.effects.push({ type: 'boom', x, y, r, color, life: 0.65, maxLife: 0.65 });
    this.craters.push({ x, y, r: Math.max(4, r * 0.55) });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 110;
      this.particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 20, color, life: 0.55, maxLife: 0.55 });
    }
  }

  update(dt) {
    if (!this.weapon) return;
    this.cycleTimer += dt;
    if (this.cycleTimer >= this.cycleDuration) {
      this.resetCycle();
      return;
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      this.pending[i].timer -= dt;
      if (this.pending[i].timer <= 0) {
        const fn = this.pending[i].fn;
        this.pending.splice(i, 1);
        fn();
      }
    }

    const wp = this.weapon;
    const grav = 220 * (wp.gravityScale !== undefined ? wp.gravityScale : 1);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 18) p.trail.shift();

      if (p.rolling) {
        p.rollTimer -= dt;
        p.x += p.rollDir * 125 * dt;
        p.y = this.getGroundY(p.x) - 3;
        if (p.rollTimer <= 0 || p.x > this.w - 25 || p.x < 25) {
          this.spawnExplosion(p.x, p.y, 18, p.color);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.drilling) {
        const spd = Math.hypot(p.vx, p.vy) || 140;
        p.x += (p.vx / spd) * 115 * dt;
        p.y += (p.vy / spd) * 115 * dt;
        p.drillLeft -= 115 * dt;
        this.craters.push({ x: p.x, y: p.y, r: 6 });
        if (p.drillLeft <= 0 || p.y > this.h - 14) {
          this.spawnExplosion(p.x, p.y, 24, p.color);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      p.vy += grav * dt;
      if (p.behavior === 'boomerang' && p.age > 0.45) p.vx -= 280 * dt;
      if (p.behavior === 'seagull') {
        p.vy = Math.sin(p.age * 11) * 30;
        p.twinkleTimer += dt;
        if (p.twinkleTimer >= 0.25) {
          p.twinkleTimer = 0;
          this.projectiles.push({ x: p.x, y: p.y + 4, vx: 12, vy: 80, age: 0, trail: [], color: '#facc15', behavior: 'standard' });
        }
      }

      if (p.behavior === 'snake') {
        const s = Math.hypot(p.vx, p.vy) || 1;
        const wv = Math.cos(p.age * 13) * 190 * dt;
        p.vx += (-p.vy / s) * wv;
        p.vy += (p.vx / s) * wv;
      }
      if (p.behavior === 'zigzag') {
        p.zig = (p.zig || 0) + dt;
        if (p.zig >= 0.16) { p.zig = 0; p.zd = -(p.zd || 1); p.vy += p.zd * 75; }
      }
      if (p.behavior === 'riser' && !p.riserDone && p.age > 0.25 && p.vy > 8) {
        p.riserDone = true;
        p.vy -= 210;
      }
      if (p.behavior === 'hover-drop' && !p.dropDone && p.age > 0.25 && p.vy > 0) {
        p.hT = (p.hT || 0) + dt;
        p.vx *= 0.9; p.vy *= 0.8;
        if (p.hT > 0.45) { p.dropDone = true; p.vx = 0; p.vy = 240; }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.behavior === 'twinkler') {
        p.twinkleTimer += dt;
        if (p.twinkleTimer >= 0.18 && p.age > 0.15) {
          p.twinkleTimer = 0;
          this.projectiles.push({ x: p.x, y: p.y + 3, vx: 10, vy: 40, age: 0, trail: [], color: '#fde047', behavior: 'standard' });
        }
      }

      // Apex split
      if (!p.hasSplit && p.age > 0.25 && p.vy > 10) {
        if (p.behavior === 'splitter' || p.behavior === 'cluster-nuke') {
          p.hasSplit = true;
          [-0.3, 0, 0.3].forEach((off) => {
            const a = Math.atan2(p.vy, p.vx) + off;
            const s = Math.hypot(p.vx, p.vy);
            this.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, age: 0, trail: [], color: p.color, behavior: p.behavior === 'cluster-nuke' ? 'nuke' : 'standard' });
          });
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'fountain' || p.behavior === 'flower' || p.behavior === 'fireworks' || p.behavior === 'pyrotechnics' || p.behavior === 'orbit') {
          p.hasSplit = true;
          for (let k = 0; k < 7; k++) {
            const a = (p.behavior === 'flower' || p.behavior === 'orbit') ? (k / 7) * Math.PI * 2 : -Math.PI + (k / 6) * Math.PI;
            this.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, age: 0, trail: [], color: p.color, behavior: 'standard' });
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      const gy = this.getGroundY(p.x);
      if (p.y >= gy || p.x >= this.w - 10 || p.x <= 5) {
        const canBounce = p.behavior === 'bouncer' || p.behavior === 'spaz-bounce' || p.behavior === 'shocker' || p.behavior === 'pinger' || p.behavior === 'frog' || p.behavior === 'disco' || p.behavior === 'yin-yang';
        if ((canBounce && p.bounces > 0) || p.behavior === 'grenade') {
          p.bounces--;
          p.vy = -Math.abs(p.vy) * (p.behavior === 'frog' ? 0.85 : 0.72);
          p.y = gy - 3;
          if (wp.explodeOnBounce) this.spawnExplosion(p.x, gy, 15, p.color);
          if (p.behavior === 'grenade' && p.age > 1.2) {
            this.spawnExplosion(p.x, gy, 22, p.color);
            this.projectiles.splice(i, 1);
          }
          continue;
        }
        if (p.behavior === 'shocker') {
          this.effects.push({ type: 'laser', x1: p.x, y1: gy - 4, x2: Math.min(this.w - 25, p.x + 55), y2: gy - 14, color: '#38bdf8', life: 0.45, maxLife: 0.45 });
          this.spawnExplosion(p.x, gy, 22, p.color);
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'roller' || p.behavior === 'ripsaw' || p.behavior === 'dual-roller' || p.behavior === 'train' || p.behavior === 'hover') {
          p.rolling = true;
          p.rollDir = wp.rollDirection === 'backward' ? -1 : 1;
          p.rollTimer = 0.85;
          p.y = gy - 4;
          continue;
        }
        if (p.behavior === 'tunneler' || p.behavior === 'digger' || p.behavior === 'torpedo' || p.behavior === 'mole' || p.behavior === 'penetrator') {
          p.drilling = true;
          if (p.behavior === 'digger') { p.vx = 18; p.vy = 110; }
          continue;
        }
        if (p.behavior === 'builder' || p.behavior === 'portal-gun' || p.behavior === 'displace' || p.behavior === 'magnet') {
          if (p.behavior === 'builder') {
            this.mounds.push({ x: p.x, y: gy, r: 22 });
          } else {
            this.effects.push({ type: 'vortex', x: p.x, y: gy - 10, r: 22, color: p.behavior === 'magnet' ? '#60a5fa' : '#c084fc', life: 0.75, maxLife: 0.75 });
            this.spawnExplosion(p.x, gy, 18, p.color);
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'sprouter') {
          this.mounds.push({ x: p.x, y: gy, r: 14 });
          for (let k = 0; k < 4; k++) {
            const a = -Math.PI * 0.8 + (k / 3) * Math.PI * 0.6;
            this.projectiles.push({ x: p.x, y: gy - 12, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, age: 0, trail: [], color: p.color, behavior: 'standard' });
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'x-attack') {
          [-0.75, -0.25, 0.25, 0.75].forEach((m) => {
            const a = m * Math.PI;
            this.effects.push({ type: 'laser', x1: p.x, y1: gy - 8, x2: p.x + Math.cos(a) * 52, y2: gy - 8 + Math.sin(a) * 52, color: p.color, life: 0.5, maxLife: 0.5 });
          });
          this.spawnExplosion(p.x, gy, 18, p.color);
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'o-attack') {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const bx = p.x + Math.cos(a) * 28;
            const by = Math.min(gy, gy - 18 + Math.sin(a) * 24);
            this.pending.push({ timer: k * 0.04, fn: () => this.spawnExplosion(bx, by, 13, p.color) });
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'breaker' || p.behavior === 'napalm') {
          for (let k = 0; k < 5; k++) {
            const a = -Math.PI * 0.85 + (k / 4) * Math.PI * 0.7;
            this.projectiles.push({ x: p.x, y: gy - 5, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, age: 0, trail: [], color: p.color, behavior: 'standard' });
          }
          this.spawnExplosion(p.x, gy, 14, p.color);
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'flare' || p.behavior === '3d-bomb' || p.behavior === 'orbital-laser' || p.behavior === 'jet-strike') {
          if (p.behavior === 'orbital-laser') {
            this.effects.push({ type: 'laser', x1: p.x, y1: 0, x2: p.x, y2: gy, color: p.color, life: 0.7, maxLife: 0.7 });
            this.spawnExplosion(p.x, gy, 26, p.color);
          } else {
            const sc = wp.strikeCount || 5;
            for (let k = 0; k < Math.min(8, sc); k++) {
              const sx = p.x + ((k / Math.max(1, sc - 1)) - 0.5) * 90;
              this.pending.push({
                timer: 0.08 + k * 0.08,
                fn: () => {
                  const vx = p.behavior === 'jet-strike' ? 110 : wp.isMeteor ? -60 : 0;
                  this.projectiles.push({ x: sx - (p.behavior === 'jet-strike' ? 40 : 0), y: 0, vx, vy: 220, age: 0, trail: [], color: p.color, behavior: 'standard' });
                },
              });
            }
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'summon') {
          for (let k = 0; k < 4; k++) {
            const dir = k % 2 === 0 ? 1 : -1;
            this.projectiles.push({
              x: p.x + dir * 4,
              y: gy - 4,
              vx: dir * 75,
              vy: -55 - k * 14,
              age: 0,
              rolling: wp.summonType === 'minion' || wp.summonType === 'spider',
              rollDir: dir,
              rollTimer: 0.7,
              trail: [],
              color: p.color,
              behavior: 'standard',
            });
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'sinkhole' || p.behavior === 'terrain-shape') {
          this.spawnExplosion(p.x, gy, 32, p.color);
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'horizon') {
          this.spawnExplosion(p.x, gy, 16, p.color);
          for (let s = 1; s <= 3; s++) {
            this.pending.push({ timer: s * 0.1, fn: () => {
              this.spawnExplosion(p.x - s * 24, this.getGroundY(p.x - s * 24), 15, p.color);
              this.spawnExplosion(p.x + s * 24, this.getGroundY(p.x + s * 24), 15, p.color);
            }});
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.behavior === 'blackhole' || p.behavior === 'tornado') {
          this.effects.push({ type: 'vortex', x: p.x, y: gy - 16, r: 34, color: p.color, life: 0.9, maxLife: 0.9 });
          this.projectiles.splice(i, 1);
          continue;
        }

        const blast = wp.behavior === 'nuke' ? 42 : wp.blastRadius ? Math.min(34, wp.blastRadius * 0.45) : 18;
        this.spawnExplosion(p.x, gy, blast, p.color);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.vy += 180 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  draw() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, w, h);

    // Draw ground & craters
    ctx.fillStyle = '#0f2942';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x < w; x += 2) {
      ctx.lineTo(x, this.getGroundY(x));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x < w; x += 2) {
      const y = this.getGroundY(x);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Carve visual craters
    ctx.fillStyle = '#030712';
    for (const c of this.craters) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mini Shooter & Target Tanks
    this.drawMiniTank(52, this.getGroundY(52) - 5, '#22d3ee', 1);
    this.drawMiniTank(w - 58, this.getGroundY(w - 58) - 5, '#fb7185', -1);

    // Projectiles
    for (const p of this.projectiles) {
      if (p.trail.length > 1) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        p.trail.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;

    // Effects
    for (const ef of this.effects) {
      const alpha = Math.max(0, ef.life / ef.maxLife);
      ctx.globalAlpha = alpha;
      if (ef.type === 'boom') {
        ctx.fillStyle = ef.color;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * (1.2 - alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'laser') {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 4 * alpha;
        ctx.beginPath();
        ctx.moveTo(ef.x1, ef.y1);
        ctx.lineTo(ef.x2, ef.y2);
        ctx.stroke();
      } else if (ef.type === 'vortex') {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * (0.4 + (1 - alpha) * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    if (this.weapon) {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
      ctx.font = 'bold 11px "Inter", sans-serif';
      ctx.fillText(`PREVIEW: ${this.weapon.name.toUpperCase()}`, 10, 16);
    }
  }

  drawMiniTank(x, y, color, dir) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.fillRect(-8, -4, 16, 6);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(dir * 11, -10);
    ctx.stroke();
    ctx.restore();
  }
}
