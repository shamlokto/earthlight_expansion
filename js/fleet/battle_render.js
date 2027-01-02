// LoGH-style Deep-Space Tactical Fleet Renderer + Minimap
import { FORMATIONS } from './roster.js';
import { getShipSprite } from './art_bridge.js';

function getFactionPalette(sim, faction) {
  if (faction === 'eden') {
    return {
      primary: '#52d6ff',
      primaryRgb: '82, 214, 255',
      wake: 'rgba(92, 224, 255, 0.45)',
      shieldRgb: '100, 220, 255',
      bannerText: '#e8f6ff',
      bannerBg: 'rgba(6, 12, 24, 0.82)',
      bannerBorder: 'rgba(82, 214, 255, 0.42)',
      boom: '#52d6ff',
      isAllied: true,
    };
  }
  if (faction === 'syndicate') {
    const allied = sim?.allyFaction === 'syndicate' || sim?.scenario?.allyFaction === 'syndicate';
    if (allied) {
      return {
        primary: '#45e69e',
        primaryRgb: '69, 230, 158',
        accent: '#f5cc6c',
        wake: 'rgba(75, 235, 160, 0.45)',
        shieldRgb: '90, 235, 165',
        bannerText: '#dcfff0',
        bannerBg: 'rgba(8, 26, 20, 0.84)',
        bannerBorder: 'rgba(245, 204, 108, 0.58)',
        boom: '#45e69e',
        isAllied: true,
      };
    }
    return {
      primary: '#f0a838',
      primaryRgb: '240, 168, 56',
      accent: '#d97a2b',
      wake: 'rgba(245, 175, 60, 0.45)',
      shieldRgb: '245, 180, 75',
      bannerText: '#ffebc2',
      bannerBg: 'rgba(24, 15, 6, 0.84)',
      bannerBorder: 'rgba(240, 168, 56, 0.52)',
      boom: '#f0a838',
      isAllied: false,
    };
  }
  // Default: 'chimera'
  return {
    primary: '#ff4f86',
    primaryRgb: '255, 79, 134',
    wake: 'rgba(255, 72, 160, 0.45)',
    shieldRgb: '255, 100, 190',
    bannerText: '#ffd8e8',
    bannerBg: 'rgba(18, 6, 16, 0.82)',
    bannerBorder: 'rgba(255, 79, 134, 0.48)',
    boom: '#ff4f86',
    isAllied: false,
  };
}

function isFortressDiv(d) {
  return !!(d.spec?.isFortressEntity || d.typeId === 'fortress_bastion');
}

function getCarrierAceLevel(d, f) {
  const isCarrier = d.spec?.class === 'carrier' || (d.spec?.airWingPower > 0);
  if (!isCarrier) return { hasAce: false, highCap: false, pips: 0 };
  const hasAce = !!(d.equippedAceId || d.aceId || d.aceProfile);
  const cap = d.pilotCapability ?? d.wingCap ?? d.capability ?? null;
  const highTraining = d.pilotMode !== 'ai' && typeof d.trainingLevel === 'number' && d.trainingLevel >= 75;
  const admAce = (f.admiral?.stats?.ace || 0) >= 92;
  const highCap = (cap !== null ? cap >= 1.5 : highTraining) || hasAce;
  const pips = hasAce ? 4 : (highCap ? 3 : (admAce && d.pilotMode !== 'ai' ? 2 : 0));
  return { hasAce, highCap, pips };
}

export class FleetBattleRenderer {
  constructor(canvas, minimap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimap;
    this.mctx = minimap.getContext('2d');

    this.cam = { x: 1100, y: 680, zoom: 0.78 };
    this.stars = [];
    for (let i = 0; i < 320; i++) {
      this.stars.push({
        x: Math.random() * 2600 - 200,
        y: Math.random() * 1760 - 200,
        r: Math.random() < 0.14 ? 1.8 : (Math.random() < 0.45 ? 1.1 : 0.7),
        a: 0.35 + Math.random() * 0.65,
        hue: Math.random() < 0.25 ? '#9bd8ff' : (Math.random() < 0.2 ? '#ffd9a8' : '#ffffff'),
        tw: Math.random() * Math.PI * 2,
      });
    }
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.w / 2) / this.cam.zoom + this.cam.x,
      y: (sy - this.h / 2) / this.cam.zoom + this.cam.y,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.cam.x) * this.cam.zoom + this.w / 2,
      y: (wy - this.cam.y) * this.cam.zoom + this.h / 2,
    };
  }

  centerOn(sim) {
    this.cam.x = sim.arena.w * 0.5;
    this.cam.y = sim.arena.h * 0.5;
    const fitX = (this.w - 280) / sim.arena.w;
    const fitY = (this.h - 240) / sim.arena.h;
    this.cam.zoom = Math.max(0.52, Math.min(0.95, Math.min(fitX, fitY) * 1.08));
  }

  render(sim, uiState) {
    const g = this.ctx;
    const t = sim.time;

    // 1. Deep space backdrop + subtle nebula gradients
    g.fillStyle = '#040711';
    g.fillRect(0, 0, this.w, this.h);

    const n1 = g.createRadialGradient(this.w * 0.24, this.h * 0.35, 30, this.w * 0.24, this.h * 0.35, this.w * 0.55);
    n1.addColorStop(0, 'rgba(24, 72, 138, 0.24)');
    n1.addColorStop(1, 'rgba(4, 7, 17, 0)');
    g.fillStyle = n1;
    g.fillRect(0, 0, this.w, this.h);

    const enemyFaction = sim.enemyFaction || sim.scenario?.enemyFaction || 'chimera';
    const n2 = g.createRadialGradient(this.w * 0.78, this.h * 0.58, 30, this.w * 0.78, this.h * 0.58, this.w * 0.5);
    n2.addColorStop(0, enemyFaction === 'syndicate' ? 'rgba(156, 92, 22, 0.22)' : 'rgba(132, 22, 82, 0.22)');
    n2.addColorStop(1, 'rgba(4, 7, 17, 0)');
    g.fillStyle = n2;
    g.fillRect(0, 0, this.w, this.h);

    g.save();
    g.translate(this.w / 2, this.h / 2);
    g.scale(this.cam.zoom, this.cam.zoom);
    g.translate(-this.cam.x, -this.cam.y);

    // 2. Parallax starfield
    for (const s of this.stars) {
      const tw = 0.65 + 0.35 * Math.sin(t * 2.1 + s.tw);
      g.globalAlpha = s.a * tw;
      g.fillStyle = s.hue;
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    // 3. LoGH Tactical Sector Grid & Corridor Boundary
    this.drawGrid(g, sim);

    // 4. Hephaestus / Sato Supply Tethers
    this.drawSupplyLines(g, sim, t);

    // 5. Move / Attack Order Vectors for selected Eden fleets (and allied Syndicate)
    this.drawOrders(g, sim, uiState, t);

    // 6. Fleets & Divisions (de novo ship sprites, formation outlines, Aegis hex shields, Fortress rings, Ace wings)
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      this.drawFleet(g, sim, f, uiState.selectedIds.includes(f.id), t);
    }

    // 7. Combat VFX: Massed Beams, Missiles, Particle Sword Slashes, Explosions
    this.drawCombatVfx(g, sim);

    // 8. Floating Fleet Banners (Callsign, Admiral, Ship Count, Hull/Morale)
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      this.drawFleetBanner(g, sim, f, uiState.selectedIds.includes(f.id));
    }

    // 9. Floating Tactical Callouts (FLANK!, REAR CRIT!, PARTICLE SLASH!)
    g.textAlign = 'center';
    g.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (const fl of sim.floaters) {
      g.globalAlpha = Math.min(1, fl.life / fl.maxLife * 1.4);
      g.fillStyle = '#040812';
      g.fillText(fl.text, fl.x + 1, fl.y + 1);
      g.fillStyle = fl.color;
      g.fillText(fl.text, fl.x, fl.y);
    }
    g.globalAlpha = 1;

    g.restore();

    // 10. Screen-space drag-select box & right-drag facing arrow
    if (uiState.boxSelect) {
      const b = uiState.boxSelect;
      const x = Math.min(b.x1, b.x2), y = Math.min(b.y1, b.y2);
      const w = Math.abs(b.x2 - b.x1), h = Math.abs(b.y2 - b.y1);
      g.fillStyle = 'rgba(82, 214, 255, 0.14)';
      g.strokeStyle = 'rgba(82, 214, 255, 0.85)';
      g.lineWidth = 1.5;
      g.fillRect(x, y, w, h);
      g.strokeRect(x, y, w, h);
    }
    if (uiState.faceDrag) {
      const d = uiState.faceDrag;
      g.strokeStyle = '#f5cc6c';
      g.lineWidth = 2;
      g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(d.sx, d.sy); g.lineTo(d.ex, d.ey); g.stroke();
      g.setLineDash([]);
    }

    // 11. Tactical Minimap
    this.drawMinimap(sim, uiState);
  }

  drawGrid(g, sim) {
    const { w, h } = sim.arena;
    const step = 200;
    g.strokeStyle = 'rgba(82, 160, 240, 0.08)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= w; x += step) { g.moveTo(x, 0); g.lineTo(x, h); }
    for (let y = 0; y <= h; y += step) { g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();

    // Arena corridor border
    g.strokeStyle = 'rgba(82, 214, 255, 0.25)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, w, h);

    // Subtle sector coordinate labels
    g.fillStyle = 'rgba(130, 175, 225, 0.22)';
    g.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.textAlign = 'left';
    for (let x = 0; x < w; x += 400) {
      g.fillText(`SEC-${String(x / 400 + 1).padStart(2, '0')}`, x + 8, 18);
    }
  }

  drawSupplyLines(g, sim, t) {
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      const hasHephaestus = f.divisions.some((d) => d.alive && d.spec.repairRate);
      if (!hasHephaestus) continue;
      const pal = getFactionPalette(sim, f.faction);
      for (const ally of sim.fleets) {
        if (ally.id === f.id || !sim.fleetAlive(ally)) continue;
        const allyPal = getFactionPalette(sim, ally.faction);
        const sameSide = ally.faction === f.faction || (pal.isAllied && allyPal.isAllied);
        if (!sameSide) continue;
        if (Math.hypot(ally.x - f.x, ally.y - f.y) < 420) {
          g.save();
          g.strokeStyle = 'rgba(100, 245, 168, 0.28)';
          g.lineWidth = 2;
          g.setLineDash([8, 8]);
          g.lineDashOffset = -t * 36;
          g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(ally.x, ally.y); g.stroke();
          g.restore();
        }
      }
    }
  }

  drawOrders(g, sim, uiState, t) {
    for (const f of sim.fleets) {
      const pal = getFactionPalette(sim, f.faction);
      if (!pal.isAllied || !sim.fleetAlive(f)) continue;
      const sel = uiState.selectedIds.includes(f.id);
      if (f.moveTarget) {
        g.save();
        g.strokeStyle = sel ? `rgba(${pal.primaryRgb}, 0.75)` : `rgba(${pal.primaryRgb}, 0.26)`;
        g.lineWidth = sel ? 2 : 1.2;
        g.setLineDash([8, 6]);
        g.lineDashOffset = -t * 42;
        g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.moveTarget.x, f.moveTarget.y); g.stroke();
        g.setLineDash([]);
        g.beginPath(); g.arc(f.moveTarget.x, f.moveTarget.y, 7, 0, Math.PI * 2); g.stroke();
        g.restore();
      } else if (f.attackTargetId) {
        const tgt = sim.fleets.find((fl) => fl.id === f.attackTargetId && sim.fleetAlive(fl));
        if (tgt) {
          g.save();
          g.strokeStyle = sel ? 'rgba(255, 92, 134, 0.72)' : 'rgba(255, 92, 134, 0.26)';
          g.lineWidth = sel ? 2 : 1.2;
          g.setLineDash([6, 6]);
          g.lineDashOffset = -t * 48;
          g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(tgt.x, tgt.y); g.stroke();
          g.restore();
        }
      }
    }
  }

  drawFortressOverlay(g, d, pal, t) {
    const sz = d.spec.size || 48;
    const outerR = sz * 1.38;
    const innerR = sz * 1.06;

    // Wide defensive fortification aura dome
    const dome = g.createRadialGradient(0, 0, innerR * 0.4, 0, 0, sz * 3.1);
    dome.addColorStop(0, `rgba(${pal.primaryRgb}, 0.14)`);
    dome.addColorStop(0.6, `rgba(${pal.shieldRgb}, 0.06)`);
    dome.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = dome;
    g.beginPath(); g.arc(0, 0, sz * 3.1, 0, Math.PI * 2); g.fill();

    // Rotating outer Iserlohn armored ring segments
    g.save();
    g.rotate(t * 0.28);
    g.strokeStyle = `rgba(${pal.primaryRgb}, 0.65)`;
    g.lineWidth = 3.2;
    for (let i = 0; i < 6; i++) {
      const a0 = (Math.PI / 3) * i + 0.1;
      g.beginPath();
      g.arc(0, 0, outerR, a0, a0 + Math.PI / 3 - 0.2);
      g.stroke();
    }
    g.restore();

    // Counter-rotating inner turret ring + directional fortress batteries
    g.save();
    g.rotate(-t * 0.42);
    g.strokeStyle = pal.accent || '#f5cc6c';
    g.globalAlpha = 0.72;
    g.lineWidth = 1.6;
    g.setLineDash([7, 5]);
    g.beginPath(); g.arc(0, 0, innerR, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      const tx = Math.cos(a) * outerR, ty = Math.sin(a) * outerR;
      g.fillStyle = '#e8f6ff';
      g.beginPath(); g.arc(tx, ty, 3, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    g.globalAlpha = 1;

    // Directional main fortress lance turret barrel aligned with d.yaw (local +X)
    g.save();
    g.strokeStyle = '#7bf5ff';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(sz * 0.42, -3); g.lineTo(sz * 0.92, -2);
    g.moveTo(sz * 0.42, 3); g.lineTo(sz * 0.92, 2);
    g.stroke();
    g.restore();
  }

  drawCarrierAceAura(g, d, pal, aceInfo, t) {
    const sz = d.spec.size || 28;
    const trailCol = aceInfo.hasAce ? 'rgba(245, 204, 108, 0.55)' : `rgba(${pal.primaryRgb}, 0.42)`;

    // Luminous wing-trail launch arc behind/flanking the carrier
    g.save();
    g.strokeStyle = trailCol;
    g.lineWidth = aceInfo.hasAce ? 2.0 : 1.4;
    g.beginPath();
    g.arc(-sz * 0.12, 0, sz * 1.05, Math.PI * 0.65, Math.PI * 1.35);
    g.stroke();

    // Orbiting / trailing ace wingman chevron pips
    const count = aceInfo.pips;
    for (let i = 0; i < count; i++) {
      const ang = t * (aceInfo.hasAce ? 2.6 : 1.9) + (i * Math.PI * 2) / count;
      const orbitR = sz * (0.95 + (i % 2) * 0.22);
      const px = Math.cos(ang) * orbitR;
      const py = Math.sin(ang) * orbitR;
      g.save();
      g.translate(px, py);
      g.rotate(ang + Math.PI / 2);
      g.fillStyle = aceInfo.hasAce ? '#ffe07a' : pal.primary;
      g.beginPath();
      g.moveTo(4.5, 0);
      g.lineTo(-3.2, -2.6);
      g.lineTo(-1.6, 0);
      g.lineTo(-3.2, 2.6);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  }

  drawFleet(g, sim, f, selected, t) {
    const pal = getFactionPalette(sim, f.faction);
    const col = pal.primary;

    // Formation aura & facing chevron
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.yaw);

    // Selection or active skill halo
    if (selected || f.skillTimer > 0) {
      g.strokeStyle = f.skillTimer > 0 ? '#f5cc6c' : `rgba(${pal.primaryRgb}, 0.78)`;
      g.lineWidth = f.skillTimer > 0 ? 2.6 : 1.8;
      g.beginPath();
      g.arc(0, 0, 68 + Math.sin(t * 5) * 2.5, 0, Math.PI * 2);
      g.stroke();
    }

    // Subtle LoGH facing wedge indicator
    g.strokeStyle = `rgba(${pal.primaryRgb}, 0.34)`;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(74, 0); g.lineTo(58, -10);
    g.moveTo(74, 0); g.lineTo(58, 10);
    g.stroke();

    // Subtle firing-range ring when selected
    if (selected) {
      g.strokeStyle = `rgba(${pal.primaryRgb}, 0.14)`;
      g.lineWidth = 1;
      g.setLineDash([5, 7]);
      g.beginPath(); g.arc(0, 0, 265, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }
    g.restore();

    // Draw each alive division with its real de novo ship sprite!
    for (const d of f.divisions) {
      if (!d.alive) continue;
      const spr = getShipSprite(d.spec.artKey);
      const sz = d.spec.size;
      const fortress = isFortressDiv(d);
      const aceInfo = !fortress ? getCarrierAceLevel(d, f) : { hasAce: false, highCap: false, pips: 0 };

      g.save();
      g.translate(d.x, d.y);
      g.rotate(d.yaw);

      // Fortress ring aura or mobile ship thruster wake
      if (fortress) {
        this.drawFortressOverlay(g, d, pal, t);
      } else {
        g.fillStyle = pal.wake;
        g.beginPath();
        g.ellipse(-sz * 0.62, 0, sz * 0.36 + Math.sin(t * 14 + d.slotIdx) * 2, sz * 0.16, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Carrier ace wingman pips & trail glow
      if (aceInfo.pips > 0) {
        this.drawCarrierAceAura(g, d, pal, aceInfo, t);
      }

      // Draw crisp de novo ship hull sprite
      g.imageSmoothingEnabled = false;
      g.drawImage(spr, -sz * 0.72, -sz * 0.72, sz * 1.44, sz * 1.44);

      // Hexagonal Aegis Shield dome for Hyperion Kai (and subtle bubble for shielded flagships / fortresses)
      if (d.shield > 0) {
        const ratio = d.shield / d.maxShield;
        const r = sz * (d.spec.aegis ? 0.92 : (fortress ? 1.18 : 0.78));
        g.strokeStyle = d.spec.aegis
          ? `rgba(${d.aegisHit > 0.1 ? '255,235,140' : '115,245,255'}, ${0.42 + d.aegisHit * 0.55})`
          : `rgba(${pal.shieldRgb}, ${0.26 + d.aegisHit * 0.45})`;
        g.lineWidth = d.spec.aegis || fortress ? 2.1 : 1.3;
        g.beginPath();
        if (d.spec.aegis) {
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i + t * 0.4;
            const px = Math.cos(a) * r, py = Math.sin(a) * r;
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.closePath();
        } else {
          g.arc(0, 0, r, 0, Math.PI * 2);
        }
        g.stroke();
        if (d.aegisHit > 0.05) {
          g.fillStyle = d.spec.aegis
            ? `rgba(120,245,255,${d.aegisHit * 0.25 * ratio})`
            : `rgba(${pal.shieldRgb},${d.aegisHit * 0.22})`;
          g.fill();
        }
      }

      g.restore();

      // Tiny division HP bar below sprite (with Ace star pip if equipped)
      const bw = fortress ? 38 : 24, bh = 3;
      g.fillStyle = 'rgba(0,0,0,0.65)';
      g.fillRect(d.x - bw / 2, d.y + sz * 0.62, bw, bh);
      g.fillStyle = col;
      g.fillRect(d.x - bw / 2, d.y + sz * 0.62, bw * (d.hp / d.maxHp), bh);
      if (aceInfo.hasAce) {
        g.fillStyle = '#f5cc6c';
        g.beginPath();
        g.arc(d.x + bw / 2 + 4, d.y + sz * 0.62 + 1.5, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  drawCombatVfx(g, sim) {
    g.save();
    g.globalCompositeOperation = 'lighter';

    // Massed LoGH laser beams
    for (const b of sim.beams) {
      const a = Math.max(0, b.life / b.maxLife);
      g.globalAlpha = a * 0.85;
      g.strokeStyle = b.color;
      g.lineWidth = b.width * 2.2;
      g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke();

      g.globalAlpha = a;
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(1, b.width * 0.55);
      g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke();
    }

    // Seeker missiles & curved trails
    for (const m of sim.missiles) {
      if (m.trail.length > 1) {
        g.globalAlpha = 0.7;
        g.strokeStyle = m.color;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(m.trail[0].x, m.trail[0].y);
        for (let i = 1; i < m.trail.length; i++) g.lineTo(m.trail[i].x, m.trail[i].y);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(m.x, m.y, 2.6, 0, Math.PI * 2); g.fill();
    }

    // Hyperion Kai Super Particle Beam Sword crescent slashes
    for (const s of sim.slashes) {
      const a = Math.max(0, s.life / s.maxLife);
      g.save();
      g.translate(s.x, s.y);
      g.rotate(s.ang);
      g.globalAlpha = a;
      g.strokeStyle = '#78f5ff';
      g.lineWidth = 10 * a;
      g.beginPath(); g.arc(0, 0, s.r, -0.95, 0.95); g.stroke();
      g.strokeStyle = '#e6c8ff';
      g.lineWidth = 4 * a;
      g.beginPath(); g.arc(0, 0, s.r + 3, -0.85, 0.85); g.stroke();
      g.restore();
    }

    // Explosions & Shockwave rings
    for (const e of sim.explosions) {
      const a = Math.max(0, e.life / e.maxLife);
      const grad = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, Math.max(2, e.r));
      grad.addColorStop(0, `rgba(255,255,255,${a * 0.9})`);
      grad.addColorStop(0.45, e.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = a * 0.85;
      g.fillStyle = grad;
      g.beginPath(); g.arc(e.x, e.y, e.r, 0, Math.PI * 2); g.fill();

      g.strokeStyle = e.color;
      g.lineWidth = 2;
      g.beginPath(); g.arc(e.x, e.y, e.r * 1.15, 0, Math.PI * 2); g.stroke();
    }

    g.restore();
  }

  drawFleetBanner(g, sim, f, selected) {
    const pal = getFactionPalette(sim, f.faction);
    const ships = sim.fleetShips(f);
    const formName = FORMATIONS[f.formation].short;
    const bx = f.x, by = f.y - 74;
    const hasFortress = f.divisions.some((d) => d.alive && isFortressDiv(d));

    g.save();
    g.font = '700 11px Inter, system-ui, sans-serif';
    const prefix = hasFortress ? '⬡ ' : '';
    const allyTag = (f.faction === 'syndicate' && pal.isAllied) ? ' [ALLY]' : '';
    const label = `${prefix}${f.admiral.name}${allyTag} · ${ships} ships [${formName}]`;
    const tw = Math.max(132, g.measureText(label).width + 18);

    g.fillStyle = selected ? 'rgba(14, 34, 66, 0.92)' : pal.bannerBg;
    g.strokeStyle = f.skillTimer > 0 ? '#f5cc6c' : (selected ? pal.primary : pal.bannerBorder);
    g.lineWidth = selected || f.skillTimer > 0 ? 1.6 : 1;
    g.beginPath();
    g.roundRect(bx - tw / 2, by - 16, tw, 28, 6);
    g.fill();
    g.stroke();

    g.fillStyle = pal.bannerText;
    g.textAlign = 'center';
    g.fillText(label, bx, by - 3);

    // Hull & Morale micro-bars
    const bw = tw - 16;
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(bx - bw / 2, by + 3, bw, 3);
    g.fillStyle = pal.primary;
    g.fillRect(bx - bw / 2, by + 3, bw * sim.fleetHpRatio(f), 3);

    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(bx - bw / 2, by + 7, bw, 2.5);
    g.fillStyle = '#f5cc6c';
    g.fillRect(bx - bw / 2, by + 7, bw * (f.morale / 100), 2.5);

    g.restore();
  }

  drawMinimap(sim, uiState) {
    const g = this.mctx;
    const mw = this.minimap.width, mh = this.minimap.height;
    const sx = mw / sim.arena.w, sy = mh / sim.arena.h;

    g.fillStyle = '#040915';
    g.fillRect(0, 0, mw, mh);

    // Subtle radar grid
    g.strokeStyle = 'rgba(82, 160, 240, 0.14)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(mw / 2, 0); g.lineTo(mw / 2, mh);
    g.moveTo(0, mh / 2); g.lineTo(mw, mh / 2);
    g.stroke();

    // Fleets
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      const pal = getFactionPalette(sim, f.faction);
      const x = f.x * sx, y = f.y * sy;
      const hasFortress = f.divisions.some((d) => d.alive && isFortressDiv(d));
      g.fillStyle = pal.primary;

      if (hasFortress) {
        // Diamond + ring marker for Titan Gate Fortress Bastion
        g.save();
        g.translate(x, y);
        g.rotate(Math.PI / 4);
        g.fillRect(-4, -4, 8, 8);
        g.restore();
        g.strokeStyle = pal.accent || '#f5cc6c';
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.stroke();
      } else {
        // Directional heading triangle matching 3D radar
        g.save();
        g.translate(x, y);
        g.rotate(f.yaw);
        const sz = uiState.selectedIds.includes(f.id) ? 5.6 : 4.2;
        g.beginPath();
        g.moveTo(sz, 0);
        g.lineTo(-sz * 0.72, -sz * 0.6);
        g.lineTo(-sz * 0.35, 0);
        g.lineTo(-sz * 0.72, sz * 0.6);
        g.closePath();
        g.fill();
        if (uiState.selectedIds.includes(f.id)) {
          g.strokeStyle = '#f5cc6c';
          g.lineWidth = 1.2;
          g.stroke();
        } else if (f.faction === 'syndicate' && pal.isAllied) {
          g.strokeStyle = '#f5cc6c';
          g.lineWidth = 1;
          g.stroke();
        }
        g.restore();
      }
    }

    // Camera viewport box
    const tl = this.screenToWorld(0, 0);
    const br = this.screenToWorld(this.w, this.h);
    g.strokeStyle = 'rgba(245, 204, 108, 0.72)';
    g.lineWidth = 1.2;
    g.strokeRect(tl.x * sx, tl.y * sy, (br.x - tl.x) * sx, (br.y - tl.y) * sy);
  }
}
