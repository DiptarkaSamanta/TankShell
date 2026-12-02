/**
 * Visual Effects Renderer for TankShell Weapons.
 * Differentiates explosions, trails, and particles by blastType:
 * standard, heavy, precision, fire, poison, ice, electric, laser,
 * gravity, shockwave, confetti, water, heal, nuke.
 */

export function buildTypedParticles(x, y, color, count, blastType = 'standard') {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = blastType === 'poison' ? 20 + Math.random() * 90 : 40 + Math.random() * 260;
    let pColor = color;
    let size = 2 + Math.random() * 4;
    let life = 0.4 + Math.random() * 0.5;

    if (blastType === 'fire') {
      pColor = i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#f97316' : '#64748b';
      size = 2.5 + Math.random() * 5;
    } else if (blastType === 'poison') {
      pColor = i % 2 === 0 ? '#a3e635' : '#4d7c0f';
      size = 4 + Math.random() * 6;
      life = 0.7 + Math.random() * 0.6;
    } else if (blastType === 'ice') {
      pColor = i % 2 === 0 ? '#e0f2fe' : '#38bdf8';
      size = 2 + Math.random() * 3.5;
    } else if (blastType === 'electric') {
      pColor = i % 2 === 0 ? '#fef08a' : '#38bdf8';
      size = 1.8 + Math.random() * 2.8;
    } else if (blastType === 'confetti') {
      const conf = ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#4ade80'];
      pColor = conf[i % conf.length];
    } else if (blastType === 'gravity') {
      pColor = i % 2 === 0 ? '#c084fc' : '#6b21a8';
    } else if (blastType === 'water') {
      pColor = i % 2 === 0 ? '#bae6fd' : '#0ea5e9';
    } else if (blastType === 'heal') {
      pColor = i % 2 === 0 ? '#86efac' : '#22c55e';
    } else if (blastType === 'spike') {
      pColor = i % 2 === 0 ? '#4ade80' : '#ef4444';
    } else if (blastType === 'sinkhole' || blastType === 'underground') {
      pColor = i % 2 === 0 ? '#d97706' : '#78350f';
    } else if (blastType === 'shadow') {
      pColor = i % 2 === 0 ? '#475569' : '#0f172a';
    } else if (blastType === 'ghost') {
      pColor = i % 2 === 0 ? '#f8fafc' : '#94a3b8';
      size = 3 + Math.random() * 4;
      life = 0.65 + Math.random() * 0.45;
    } else if (blastType === 'blade') {
      pColor = i % 2 === 0 ? '#f8fafc' : '#67e8f9';
    } else if (blastType === 'bfg') {
      pColor = i % 2 === 0 ? '#4ade80' : '#bbf7d0';
    } else if (blastType === '3d') {
      pColor = i % 2 === 0 ? '#e879f9' : '#38bdf8';
    } else if (blastType === 'grenade') {
      pColor = i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#84cc16' : '#64748b';
    } else if (blastType === 'frag' || blastType === 'split') {
      pColor = i % 2 === 0 ? '#fb923c' : '#fde047';
    } else if (blastType === 'rapid') {
      pColor = i % 2 === 0 ? '#fef08a' : '#ef4444';
      size = 1.6 + Math.random() * 2.2;
    }

    out.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - (blastType === 'poison' ? 25 : 40),
      size,
      color: pColor,
      blastType,
      life,
      maxLife: life,
    });
  }
  return out;
}

export function drawWeaponEffect(ctx, ef) {
  const t = 1 - ef.life / ef.maxLife;
  const alpha = Math.max(0, ef.life / ef.maxLife);

  if (ef.type === 'muzzle') {
    ctx.save();
    ctx.translate(ef.x, ef.y);
    ctx.rotate(-ef.angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = ef.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(22 * alpha, -8 * alpha);
    ctx.lineTo(14 * alpha, 0);
    ctx.lineTo(22 * alpha, 8 * alpha);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return true;
  }

  if (ef.type === 'nuke') {
    const r = ef.radius * (0.4 + t * 0.9);
    ctx.globalAlpha = alpha * 0.9;
    const grad = ctx.createRadialGradient(ef.x, ef.y, 4, ef.x, ef.y, r);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.35, '#a3e635');
    grad.addColorStop(0.7, '#ea580c');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(251, 146, 60, ${alpha * 0.72})`;
    ctx.fillRect(ef.x - r * 0.16, ef.y - r * 1.15, r * 0.32, r * 1.15);
    ctx.beginPath();
    ctx.ellipse(ef.x, ef.y - r * 1.15, r * 0.65, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }

  if (ef.type === 'explosion') {
    const bt = ef.blastType || 'standard';
    const r = ef.radius * (0.45 + t * 0.85);

    if (bt === 'ice') {
      ctx.globalAlpha = alpha * 0.85;
      const grad = ctx.createRadialGradient(ef.x, ef.y, 2, ef.x, ef.y, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#7dd3fc');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Crystal spikes
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(ef.x + Math.cos(a) * r * 1.1, ef.y + Math.sin(a) * r * 1.1);
        ctx.stroke();
      }
      return true;
    }

    if (bt === 'poison') {
      ctx.globalAlpha = alpha * 0.75;
      for (let k = 0; k < 5; k++) {
        const ox = Math.cos(k * 1.25) * r * 0.35;
        const oy = Math.sin(k * 1.25) * r * 0.25 - t * 14;
        const grad = ctx.createRadialGradient(ef.x + ox, ef.y + oy, 4, ef.x + ox, ef.y + oy, r * 0.72);
        grad.addColorStop(0, 'rgba(190, 242, 100, 0.85)');
        grad.addColorStop(0.6, 'rgba(101, 163, 13, 0.45)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ef.x + ox, ef.y + oy, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }

    if (bt === 'electric') {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fef08a';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.6;
      for (let b = 0; b < 6; b++) {
        const a = b * 1.04 + t * 5;
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        const mx = ef.x + Math.cos(a + 0.25) * r * 0.55;
        const my = ef.y + Math.sin(a - 0.25) * r * 0.55;
        ctx.lineTo(mx, my);
        ctx.lineTo(ef.x + Math.cos(a) * r * 1.05, ef.y + Math.sin(a) * r * 1.05);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      return true;
    }

    if (bt === 'spike') {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.6;
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(ef.x + Math.cos(a) * r * 1.15, ef.y + Math.sin(a) * r * 1.15);
        ctx.stroke();
      }
      return true;
    }

    if (bt === 'sinkhole') {
      ctx.globalAlpha = alpha * 0.85;
      const grad = ctx.createRadialGradient(ef.x, ef.y, 4, ef.x, ef.y, r);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.55, 'rgba(180, 83, 9, 0.75)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * (1.15 - t * 0.55), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    }

    if (bt === 'frag' || bt === 'split') {
      ctx.globalAlpha = alpha * 0.9;
      const grad = ctx.createRadialGradient(ef.x, ef.y, 2, ef.x, ef.y, r * 0.85);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, ef.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + t * 2;
        ctx.beginPath();
        ctx.moveTo(ef.x + Math.cos(a) * r * 0.3, ef.y + Math.sin(a) * r * 0.3);
        ctx.lineTo(ef.x + Math.cos(a) * r * 1.1, ef.y + Math.sin(a) * r * 1.1);
        ctx.stroke();
      }
      return true;
    }

    if (bt === 'pixel') {
      ctx.globalAlpha = alpha * 0.92;
      const palette = ['#4ade80', '#22c55e', '#facc15', '#38bdf8', '#f43f5e'];
      const cell = Math.max(5, Math.round(r * 0.24));
      for (let gx = -2; gx <= 2; gx++) {
        for (let gy = -2; gy <= 2; gy++) {
          if (Math.abs(gx) + Math.abs(gy) > 3) continue;
          const ox = ef.x + gx * cell * (1 + t * 0.65) - cell * 0.5;
          const oy = ef.y + gy * cell * (1 + t * 0.65) - cell * 0.5;
          ctx.fillStyle = palette[Math.abs(gx * 3 + gy) % palette.length];
          ctx.fillRect(ox, oy, cell * 0.85, cell * 0.85);
        }
      }
      return true;
    }

    if (bt === 'shadow') {
      ctx.globalAlpha = alpha * 0.92;
      const grad = ctx.createRadialGradient(ef.x, ef.y, 4, ef.x, ef.y, r);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.55, 'rgba(71, 85, 105, 0.72)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * (0.4 + t * 0.75), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    }

    if (bt === 'bfg') {
      ctx.globalAlpha = alpha * 0.92;
      const grad = ctx.createRadialGradient(ef.x, ef.y, 4, ef.x, ef.y, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#4ade80');
      grad.addColorStop(0.75, 'rgba(22, 163, 74, 0.5)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * (0.4 + t * 0.8), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    }

    if (bt === '3d') {
      ctx.globalAlpha = alpha * 0.9;
      for (let layer = 0; layer < 3; layer++) {
        ctx.strokeStyle = layer === 0 ? '#f472b6' : layer === 1 ? '#38bdf8' : '#fef08a';
        ctx.lineWidth = 3 - layer * 0.6;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y - layer * 6 * t, r * (1 - layer * 0.2), r * 0.55 * (1 - layer * 0.15), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      return true;
    }

    if (bt === 'blade') {
      ctx.globalAlpha = alpha * 0.95;
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(t * 10);
      ctx.strokeStyle = ef.color || '#e2e8f0';
      ctx.lineWidth = 2.6;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * -0.95, Math.sin(a) * r * -0.95);
        ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
        ctx.stroke();
      }
      ctx.restore();
      return true;
    }

    if (bt === 'precision') {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ef.x - r, ef.y);
      ctx.lineTo(ef.x, ef.y - r);
      ctx.lineTo(ef.x + r, ef.y);
      ctx.lineTo(ef.x, ef.y + r);
      ctx.closePath();
      ctx.stroke();
      return true;
    }

    if (bt === 'shockwave' || bt === 'water' || bt === 'heal') {
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = bt === 'heal' ? '#4ade80' : bt === 'water' ? '#38bdf8' : ef.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.radius * (0.3 + t * 1.05), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.radius * (0.15 + t * 0.8), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    }

    // Standard / Fire / Heavy / Confetti fireball + dual shockwaves
    ctx.globalAlpha = alpha * 0.92;
    const grad = ctx.createRadialGradient(ef.x, ef.y, 2, ef.x, ef.y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, bt === 'fire' ? '#fb923c' : '#fef08a');
    grad.addColorStop(0.58, ef.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = bt === 'fire' ? '#f97316' : '#fde68a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(ef.x, ef.y, ef.radius * (0.52 + t * 0.92), 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.5;
    ctx.strokeStyle = ef.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ef.x, ef.y, ef.radius * (0.35 + t * 1.15), 0, Math.PI * 2);
    ctx.stroke();
    return true;
  }

  return false;
}
