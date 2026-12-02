import { WORLD_WIDTH, WORLD_HEIGHT, GRAVITY, POWER_VELOCITY_SCALE, TANK_RADIUS } from './constants.js';
import { getWeaponById } from './weapons.js';
import { getWeaponImageUrl } from './weaponIcons.js';
import { drawWeaponEffect } from './weaponEffects.js';

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.weaponImageCache = new Map();
    this.camera = {
      zoom: 1.0,
      targetZoom: 1.0,
      x: WORLD_WIDTH / 2,
      y: WORLD_HEIGHT / 2,
      targetX: WORLD_WIDTH / 2,
      targetY: WORLD_HEIGHT / 2,
      autoFollow: true,
    };
    this.stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * (WORLD_HEIGHT * 0.72),
      r: 0.7 + Math.random() * 1.6,
      twinkle: Math.random() * Math.PI * 2,
    }));
  }

  getLoadedWeaponImage(weaponId) {
    if (typeof Image === 'undefined' || !weaponId) return null;
    if (!this.weaponImageCache.has(weaponId)) {
      const url = getWeaponImageUrl(weaponId);
      if (!url) {
        this.weaponImageCache.set(weaponId, null);
        return null;
      }
      const img = new Image();
      img.src = url;
      this.weaponImageCache.set(weaponId, img);
    }
    const cached = this.weaponImageCache.get(weaponId);
    return cached && cached.complete && cached.naturalWidth > 0 ? cached : null;
  }

  setZoom(nextZoom, focusWorldX = null, focusWorldY = null) {
    const clamped = Math.max(1.0, Math.min(3.0, nextZoom));
    this.camera.targetZoom = clamped;
    if (clamped <= 1.01) {
      this.camera.targetZoom = 1.0;
      this.camera.targetX = WORLD_WIDTH / 2;
      this.camera.targetY = WORLD_HEIGHT / 2;
    } else if (focusWorldX !== null && focusWorldY !== null) {
      this.camera.targetX = focusWorldX;
      this.camera.targetY = focusWorldY;
    }
    this.clampCameraTargets();
  }

  /**
   * True zoom-to-cursor: keeps the world point under the mouse pointer stationary on screen.
   */
  zoomAtCursor(clientX, clientY, nextZoom) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * WORLD_HEIGHT;
    const cam = this.camera;

    const wx = (sx - WORLD_WIDTH / 2) / cam.zoom + cam.x;
    const wy = (sy - WORLD_HEIGHT / 2) / cam.zoom + cam.y;

    const clamped = Math.max(1.0, Math.min(3.0, nextZoom));
    cam.autoFollow = false;

    if (clamped <= 1.01) {
      cam.targetZoom = 1.0;
      cam.targetX = WORLD_WIDTH / 2;
      cam.targetY = WORLD_HEIGHT / 2;
    } else {
      cam.targetZoom = clamped;
      cam.targetX = wx - (sx - WORLD_WIDTH / 2) / clamped;
      cam.targetY = wy - (sy - WORLD_HEIGHT / 2) / clamped;
      this.clampCameraTargets();
      // Snap camera smoothly toward cursor anchor so cursor stays locked on point
      cam.zoom = cam.zoom + (cam.targetZoom - cam.zoom) * 0.65;
      cam.x = cam.x + (cam.targetX - cam.x) * 0.65;
      cam.y = cam.y + (cam.targetY - cam.y) * 0.65;
    }
  }

  panCamera(dxWorld, dyWorld) {
    if (this.camera.zoom <= 1.01) return;
    this.camera.autoFollow = false;
    this.camera.targetX += dxWorld;
    this.camera.targetY += dyWorld;
    this.clampCameraTargets();
  }

  resetCamera() {
    this.camera.targetZoom = 1.0;
    this.camera.targetX = WORLD_WIDTH / 2;
    this.camera.targetY = WORLD_HEIGHT / 2;
  }

  clampCameraTargets() {
    const z = Math.max(1.0, this.camera.targetZoom);
    const halfW = WORLD_WIDTH / (2 * z);
    const halfH = WORLD_HEIGHT / (2 * z);
    this.camera.targetX = Math.max(halfW, Math.min(WORLD_WIDTH - halfW, this.camera.targetX));
    this.camera.targetY = Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, this.camera.targetY));
  }

  updateCamera(engine, dt = 0.016) {
    const cam = this.camera;
    const lerp = Math.min(1, dt * 8);
    cam.zoom += (cam.targetZoom - cam.zoom) * lerp;

    if (cam.zoom > 1.01 && cam.autoFollow && engine) {
      if (engine.phase === 'resolving' && engine.projectiles.length > 0) {
        const p = engine.projectiles[0];
        cam.targetX = p.x;
        cam.targetY = Math.max(120, Math.min(WORLD_HEIGHT - 120, p.y));
      } else {
        const active = engine.getActiveTank();
        if (active && active.alive) {
          cam.targetX = active.x;
          cam.targetY = active.y;
        }
      }
      this.clampCameraTargets();
    }

    cam.x += (cam.targetX - cam.x) * lerp;
    cam.y += (cam.targetY - cam.y) * lerp;

    const halfW = WORLD_WIDTH / (2 * cam.zoom);
    const halfH = WORLD_HEIGHT / (2 * cam.zoom);
    cam.x = Math.max(halfW, Math.min(WORLD_WIDTH - halfW, cam.x));
    cam.y = Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, cam.y));
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * WORLD_HEIGHT;
    const cam = this.camera;
    return {
      x: (sx - WORLD_WIDTH / 2) / cam.zoom + cam.x,
      y: (sy - WORLD_HEIGHT / 2) / cam.zoom + cam.y,
    };
  }

  render(engine, timeSec, dt = 0.016) {
    const ctx = this.ctx;
    const w = WORLD_WIDTH;
    const h = WORLD_HEIGHT;

    this.updateCamera(engine, dt);

    ctx.save();
    // Apply camera zoom & pan transform
    ctx.translate(w / 2, h / 2);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    // Apply screen shake
    if (engine.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * engine.screenShake;
      const sy = (Math.random() - 0.5) * engine.screenShake;
      ctx.translate(sx, sy);
    }

    // 1. Sky gradient
    const theme = engine.terrain.theme;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Twinkling stars & faint tactical grid
    for (const st of this.stars) {
      const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 1.6 + st.twinkle));
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
    ctx.lineWidth = 1;
    for (let gx = 100; gx < w; gx += 100) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 100; gy < h; gy += 100) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // 3. Destructible terrain canvas
    if (engine.terrain.canvas) {
      ctx.drawImage(engine.terrain.canvas, 0, 0);
    }

    // 4. Supply crates
    for (const c of engine.crates) {
      this.drawCrate(ctx, c, timeSec);
    }

    // 4b. Persistent hazards (burning napalm, quicksand, health aura, beacon, censor) & mines & portals
    if (engine.hazards && engine.hazards.length > 0) {
      this.drawHazards(ctx, engine.hazards, timeSec, engine.tanks);
    }
    if (engine.portals && engine.portals.length > 0) {
      this.drawPortals(ctx, engine.portals, timeSec);
    }
    if (engine.mines && engine.mines.length > 0) {
      this.drawMines(ctx, engine.mines, timeSec);
    }

    // 5. Black holes & Magnetic fields
    for (const bh of engine.blackHoles) {
      this.drawBlackHole(ctx, bh, timeSec);
    }

    // 6. Active tank aim ring & dotted preview
    const activeTank = engine.getActiveTank();
    if (engine.phase === 'aiming' && activeTank && activeTank.alive && !activeTank.isBot) {
      this.drawAimReticle(ctx, engine, activeTank, timeSec);
    }

    // 7. Tanks
    for (const tank of engine.tanks) {
      if (tank.alive) {
        this.drawTank(ctx, tank, activeTank && activeTank.id === tank.id, timeSec);
      }
    }

    // 8. Projectiles & trails
    for (const p of engine.projectiles) {
      this.drawProjectile(ctx, p);
    }

    // 9. Particles & explosions
    this.drawParticles(ctx, engine.particles);
    this.drawEffects(ctx, engine.effects);
    this.drawFloatingTexts(ctx, engine.floatingTexts);

    ctx.restore();
  }

  drawTank(ctx, tank, isActive, timeSec) {
    ctx.save();
    ctx.translate(tank.x, tank.y);

    // Active spotlight ring
    if (isActive) {
      const pulse = 1 + Math.sin(timeSec * 5) * 0.06;
      ctx.strokeStyle = tank.color;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.48;
      ctx.beginPath();
      ctx.arc(0, 0, 31 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Shield bubble
    if (tank.shield > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, TANK_RADIUS + 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const facingRight = tank.angle <= 90 || tank.angle >= 270;
    const dirSign = facingRight ? 1 : -1;
    const recoilShift = (tank.recoil || 0) * 5;

    // Realistic cannon barrel with recoil & muzzle brake (independent of terrain slope)
    const aimRad = (tank.angle * Math.PI) / 180;
    ctx.save();
    ctx.rotate(-aimRad);
    ctx.shadowColor = tank.color;
    ctx.shadowBlur = 8;

    // Barrel base sleeve
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1.3;
    ctx.fillRect(5 - recoilShift * 0.5, -3.5, 9, 7);
    ctx.strokeRect(5 - recoilShift * 0.5, -3.5, 9, 7);

    // Main gun tube
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(12 - recoilShift, -2.2, 16, 4.4);
    ctx.strokeRect(12 - recoilShift, -2.2, 16, 4.4);

    // Muzzle brake
    ctx.fillStyle = tank.color;
    ctx.fillRect(26 - recoilShift, -3.4, 5, 6.8);
    ctx.restore();

    // Tilted realistic armored tank chassis
    ctx.save();
    ctx.rotate(tank.slopeAngle);
    ctx.shadowColor = tank.color;
    ctx.shadowBlur = isActive ? 14 : 7;

    // Caterpillar track assembly
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-19, 6);
    ctx.lineTo(-15, 14);
    ctx.lineTo(15, 14);
    ctx.lineTo(19, 6);
    ctx.lineTo(16, 2);
    ctx.lineTo(-16, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Road wheels + drive sprockets
    ctx.shadowBlur = 0;
    ctx.strokeStyle = tank.color;
    ctx.fillStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    [-13, -6.5, 0, 6.5, 13].forEach((wx, idx) => {
      const r = idx === 0 || idx === 4 ? 2.6 : 3.0;
      ctx.beginPath();
      ctx.arc(wx, 8.2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Sloped armored hull (glacis + engine deck)
    ctx.shadowColor = tank.color;
    ctx.shadowBlur = 6;
    ctx.fillStyle = tank.darkColor;
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-17, 3);
    ctx.lineTo(-13, -4);
    ctx.lineTo(11, -4);
    ctx.lineTo(18, 2);
    ctx.lineTo(16, 4);
    ctx.lineTo(-16, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Side armor skirt accent line
    ctx.strokeStyle = '#f8fafc';
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-12, -1);
    ctx.lineTo(12, -1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Heavy & Advanced Reactive Armor Plating
    if (tank.armorTier === 'heavy' || tank.armorTier === 'advanced') {
      ctx.fillStyle = tank.armorTier === 'advanced' ? '#fbbf24' : '#94a3b8';
      ctx.fillRect(-15, -3, 6, 6);
      ctx.fillRect(10, -2, 6, 5);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(-15, -3, 6, 6);
      ctx.strokeRect(10, -2, 6, 5);
    }

    // Sculpted turret + commander cupola
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.lineTo(-7, -11);
    ctx.lineTo(6, -11);
    ctx.lineTo(10, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cupola hatch & radio whip antenna
    ctx.fillStyle = tank.color;
    ctx.fillRect(-3 * dirSign - 2, -13.5, 5, 2.5);
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6 * dirSign, -11);
    ctx.lineTo(-9 * dirSign, -19);
    ctx.stroke();

    ctx.restore();

    // Nameplate & HP Bar (matching mid-fight.jpg style)
    const barW = 54;
    const barH = 6.5;
    const hpRatio = Math.max(0, Math.min(1, tank.hp / tank.maxHp));

    ctx.font = 'bold 10px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('HP', -barW / 2 - 4, -27.5);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    roundRect(ctx, -barW / 2 - 1, -34, barW + 2, barH + 2, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#facc15' : '#ef4444';
    if (hpRatio > 0) {
      roundRect(ctx, -barW / 2, -33, barW * hpRatio, barH, 2);
      ctx.fill();
    }

    if (tank.shield > 0) {
      const shRatio = Math.min(1, tank.shield / 60);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-barW / 2, -36.5, barW * shRatio, 2.5);
    }

    ctx.font = 'bold 13px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#020617';
    ctx.fillText(tank.name, 1, -41);
    ctx.fillStyle = tank.color;
    ctx.fillText(tank.name, 0, -42);

    ctx.restore();
  }

  drawAimReticle(ctx, engine, tank, timeSec) {
    const weapon = getWeaponById(tank.weaponId);
    const rad = (tank.angle * Math.PI) / 180;
    const ringR = 54 + (tank.power / 100) * 66;

    ctx.save();
    // Outer double-ring glowing aim reticle (mid-fight.jpg style)
    ctx.fillStyle = 'rgba(34, 211, 238, 0.05)';
    ctx.beginPath();
    ctx.arc(tank.x, tank.y, ringR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(tank.x, tank.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(tank.x, tank.y, ringR - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Aim vector line & handle dot
    const hx = tank.x + Math.cos(rad) * ringR;
    const hy = tank.y - Math.sin(rad) * ringR;
    ctx.strokeStyle = tank.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tank.x + Math.cos(rad) * 24, tank.y - Math.sin(rad) * 24);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    ctx.fillStyle = tank.color;
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Short initial trajectory preview dots
    const speed = tank.power * POWER_VELOCITY_SCALE * (weapon.speedScale || 1);
    const muzzle = TANK_RADIUS + 8;
    let px = tank.x + Math.cos(rad) * muzzle;
    let py = tank.y - Math.sin(rad) * muzzle;
    let vx = Math.cos(rad) * speed;
    let vy = -Math.sin(rad) * speed;
    const gScale = weapon.behavior === 'laser' ? 0 : (weapon.gravityScale !== undefined ? weapon.gravityScale : 1);
    const wScale = weapon.behavior === 'laser' ? 0 : (weapon.windScale !== undefined ? weapon.windScale : 1);
    const dt = 0.045;

    for (let step = 0; step < 12; step++) {
      vx += engine.wind * wScale * dt;
      vy += GRAVITY * gScale * dt;
      px += vx * dt;
      py += vy * dt;
      const alpha = (1 - step / 12) * 0.78;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 2.5 - step * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Angle/Power readout tag near handle
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    const label = `${Math.round(tank.angle)}° | ${Math.round(tank.power)}%`;
    const tw = ctx.measureText(label).width + 10;
    roundRect(ctx, hx + 10, hy - 12, tw, 20, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(label, hx + 15, hy + 2);

    ctx.restore();
  }

  drawProjectile(ctx, p) {
    const tStyle = (p.weapon && (p.weapon.trailStyle || p.weapon.blastType)) || 'standard';
    if (p.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      if (tStyle === 'bounce') ctx.setLineDash([4, 5]);
      for (let i = 1; i < p.trail.length; i++) {
        const frac = i / p.trail.length;
        ctx.strokeStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = tStyle === 'sniper' ? 14 : 10 * frac;
        ctx.globalAlpha = tStyle === 'sniper' ? frac * 0.95 : frac * 0.85;
        ctx.lineWidth = tStyle === 'sniper' ? 1.8 : tStyle === 'rapid' ? 1.2 + frac * 2.5 : 1.5 + frac * 5.2;
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    if (p.weapon && p.weapon.stealthFlight && p.age > 0.14 && p.age < 1.15) {
      ctx.globalAlpha = 0.24;
    } else if (p.behavior === 'ghost' || p.behavior === 'ghost-split' || p.summonKind === 'ghoul') {
      ctx.globalAlpha = 0.6;
    }
    ctx.fillStyle = p.drilling ? '#f59e0b' : p.color;
    ctx.shadowColor = p.drilling ? '#fde047' : p.color;
    ctx.shadowBlur = p.drilling ? 22 : 18;
    const r = p.weapon.behavior === 'nuke' || p.weapon.behavior === 'cluster-nuke' ? 7.5 : p.isChild ? 4.2 : 5.5;
    const spriteImg = p.weapon ? this.getLoadedWeaponImage(p.weapon.id) : null;
    if (spriteImg && p.behavior !== 'train') {
      const sz = p.isChild ? 16 : 20;
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fill();
      ctx.strokeStyle = p.color || '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.drawImage(spriteImg, -sz / 2, -sz / 2, sz, sz);
    } else if (p.behavior === 'train') {
      ctx.translate(p.x, p.y);
      const dir = p.rollDir || (p.vx >= 0 ? 1 : -1);
      ctx.scale(dir, 1);
      ctx.fillStyle = p.color || '#ef4444';
      ctx.fillRect(-14, -10, 28, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, -16, 5, 7);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-8, 3, 4, 0, Math.PI * 2);
      ctx.arc(8, 3, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.weapon && p.weapon.trailStyle === 'star') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 10);
      ctx.fillStyle = p.color || '#fef08a';
      for (let s = 0; s < 4; s++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-2, -r * 1.5, 4, r * 3.0);
      }
    } else if (p.shape === 'square' || (p.weapon && p.weapon.blastType === 'pixel')) {
      const sz = r * 1.9;
      ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x - sz * 0.25, p.y - sz * 0.25, sz * 0.5, sz * 0.5);
    } else if (p.weapon && p.weapon.blastType === 'blade') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 20);
      ctx.fillStyle = p.color || '#e2e8f0';
      for (let t = 0; t < 6; t++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillRect(-1.5, -r * 1.4, 3, r * 2.8);
      }
    } else if (p.weapon && p.weapon.trailStyle === 'arrow') {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.strokeStyle = p.color || '#eab308';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(9, 0);
      ctx.lineTo(4, -3);
      ctx.moveTo(9, 0);
      ctx.lineTo(4, 3);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = p.stuck ? '#ef4444' : p.polarity && p.polarity < 0 ? '#0f172a' : '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawCrate(ctx, c, timeSec) {
    ctx.save();
    ctx.translate(c.x, c.y);

    if (!c.landed) {
      const sway = Math.sin(timeSec * 4) * 0.14;
      ctx.rotate(sway);
      // Parachute
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-14, -24);
      ctx.lineTo(-4, -10);
      ctx.moveTo(14, -24);
      ctx.lineTo(4, -10);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -24, 15, Math.PI, 0);
      ctx.fill();
    }

    const color =
      c.kind === 'heal'
        ? '#4ade80'
        : c.kind === 'shield'
        ? '#38bdf8'
        : c.kind === 'fuel'
        ? '#fb923c'
        : '#facc15';
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    roundRect(ctx, -12, -12, 24, 24, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 12px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.kind === 'heal' ? '+' : c.kind === 'shield' ? 'S' : c.kind === 'fuel' ? 'F' : '★', 0, 1);

    ctx.restore();
  }

  drawHazards(ctx, hazards, timeSec, tanks = []) {
    ctx.save();
    for (const h of hazards) {
      const pulse = 0.72 + Math.sin(timeSec * 8 + h.x) * 0.22;
      if (h.kind === 'aura') {
        ctx.globalAlpha = 0.22 * pulse;
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius || 84, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.72 * pulse;
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius || 84, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (h.kind === 'beacon') {
        ctx.globalAlpha = 0.16 * pulse;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius || 110, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, (h.radius || 110) * 0.45 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else if (h.kind === 'censor') {
        const target = h.targetTankId ? tanks.find((t) => t.alive && t.id === h.targetTankId) : null;
        const cx = target ? target.x : h.x;
        const cy = target ? target.y - 6 : h.y;
        ctx.globalAlpha = 0.94;
        ctx.fillStyle = '#020617';
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.fillRect(cx - 46, cy - 13, 92, 26);
        ctx.strokeRect(cx - 46, cy - 13, 92, 26);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.text || 'CENSORED', cx, cy + 1);
      } else {
        ctx.globalAlpha = 0.45 * pulse;
        ctx.fillStyle = h.kind === 'fire' ? '#f97316' : '#eab308';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 4, h.radius * 0.85, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawPortals(ctx, portals, timeSec) {
    ctx.save();
    for (const pt of portals) {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(pt.ax, pt.ay);
      ctx.lineTo(pt.bx, pt.by);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [px, py, col] of [
        [pt.ax, pt.ay, pt.colorA || '#38bdf8'],
        [pt.bx, pt.by, pt.colorB || '#f97316'],
      ]) {
        const r = pt.radius || 30;
        const pulse = 1 + Math.sin(timeSec * 8 + px) * 0.08;
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, r * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 0.58 * pulse, r * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawMines(ctx, mines, timeSec) {
    ctx.save();
    for (const m of mines) {
      ctx.translate(m.x, m.y);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(0, 0, 7, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = Math.sin(timeSec * 10 + m.x) > 0 ? '#ef4444' : '#fca5a5';
      ctx.beginPath();
      ctx.arc(0, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.restore();
  }

  drawBlackHole(ctx, bh, timeSec) {
    ctx.save();
    ctx.translate(bh.x, bh.y);
    const pulse = 1 + Math.sin(timeSec * 14) * 0.1;

    const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, 95 * pulse);
    if (bh.isMagnet) {
      grad.addColorStop(0, 'rgba(14, 165, 233, 0.92)');
      grad.addColorStop(0.32, 'rgba(59, 130, 246, 0.58)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.28, 'rgba(147, 51, 234, 0.85)');
      grad.addColorStop(0.6, 'rgba(192, 132, 252, 0.25)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 95 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(timeSec * 6);
    ctx.strokeStyle = bh.isMagnet ? '#7dd3fc' : '#e9d5ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    ctx.save();
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawEffects(ctx, effects) {
    ctx.save();
    for (const ef of effects) {
      const t = 1 - ef.life / ef.maxLife;
      const alpha = Math.max(0, ef.life / ef.maxLife);

      if (drawWeaponEffect(ctx, ef)) {
        continue;
      } else if (ef.type === 'laser') {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = (ef.width || 8) * alpha;
        ctx.shadowColor = ef.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(ef.x1, ef.y1);
        ctx.lineTo(ef.x2, ef.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, (ef.width || 8) * 0.32) * alpha;
        ctx.beginPath();
        ctx.moveTo(ef.x1, ef.y1);
        ctx.lineTo(ef.x2, ef.y2);
        ctx.stroke();
      } else if (ef.type === 'flare') {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(ef.x, 0);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawFloatingTexts(ctx, texts) {
    ctx.save();
    ctx.font = '900 17px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of texts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.5));
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#020617';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
