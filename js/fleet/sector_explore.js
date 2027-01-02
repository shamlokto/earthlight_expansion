// Earthlight: Galactic Chronicles — Animated Walkable Colony/Town RPG, Simplified Farm/Colony Sim & Exploration Hub
// 5 Distinct Animated Biomes:
//   - eden_town (familiar O'Neill sky, Willowfall canal, swaying mini-farm plots, Workshop, Hangar)
//   - rebuilding_earth (horizon visibly greens 0%->100%, animated Orbital Elevator pods, restoration cranes)
//   - belt_outpost (neon amber/cyan bazaar, drifting mining drones, salvage yard)
//   - naval_fortress (fleet hangar bay, panoramic starfield & patrolling fighters)
//   - chimera_colony (violet-crimson bioluminescent spires, spore motes, liberated relief camp)
import { EARTH_PROJECTS, LOCAL_SIM_MODULES, SECTOR_BIOMES, getEarthStageInfo } from './roster.js';
import { getBiomeBackdropUrl, getPortraitUrl, getSimArtUrl } from './art_bridge.js';

const EARTH_PROJ_ART = {
  biosphere_seeding: 'proj_biosphere',
  orbital_elevator: 'proj_elevator',
  terran_shipyard: 'proj_shipyard',
  blue_marble_accord: 'proj_accord',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const BIOME_CONFIG = {
  eden_town: {
    title: 'Eden Town Promenade',
    skyTop: '#163f6e', skyBot: '#4d9fd1', ground: '#2a5640', accent: '#64f5a8',
    npcs: [
      { id: 'sato', name: 'Mira Sato', portrait: 'sato', x: 255, y: 318, line: 'Willowfall’s canal water is crystal clear today. Ready to harvest the hydroponic plots for our fleets?' },
      { id: 'vashti', name: 'Nell Vashti', portrait: 'vashti', x: 745, y: 270, line: 'Pallas and Hyperion bays are humming. Bring me the alloys and I’ll keep every wing combat-ready.' },
      { id: 'tika', name: 'Tika Brandt', portrait: 'tika', x: 540, y: 235, line: 'Prof. Ruess left equations all over the workshop wall again… I think we can boost Aegis efficiency!' },
      { id: 'calloway', name: 'Pastor Ines', portrait: 'calloway', x: 400, y: 365, line: 'The town lantern festival reminds crews why they fight. Eden stays gentle even in wartime.' },
    ],
    nodes: [
      { id: 'canal_cache', name: 'Canal Relay', x: 650, y: 232, reward: { food: 45, credits: 35 } },
      { id: 'old_hangar', name: 'Salvage Crate', x: 830, y: 345, reward: { minerals: 50, rp: 22 } },
    ],
  },
  rebuilding_earth: {
    title: 'Planet Earth Reclamation Zone',
    skyTop: '#1a2f4d', skyBot: '#8b6d54', ground: '#4a4035', accent: '#6ef5a4',
    npcs: [
      { id: 'venn', name: 'Tobias Venn', portrait: 'venn', x: 310, y: 300, line: 'The Orbital Elevator lifts tons of alloy every hour. Watch the horizon turn green as our projects finish!' },
      { id: 'marrow', name: 'Ilse Marrow', portrait: 'marrow', x: 640, y: 295, line: 'Old World cities are finally lighting up again. Even the birds came back to the river delta.' },
      { id: 'mori', name: 'Dr. Haruto Mori', portrait: 'mori', x: 560, y: 382, line: 'Soil samples are thriving! Every biosphere seed drop cuts our fleet food burden.' },
    ],
    nodes: [
      { id: 'old_archive', name: 'Old World Vault', x: 170, y: 330, reward: { rp: 35, earthProgress: 5 } },
      { id: 'seed_crater', name: 'Green Basin', x: 785, y: 350, reward: { food: 65, crew: 18 } },
      { id: 'tower_salvage', name: 'Pre-Collapse Tower', x: 525, y: 245, reward: { minerals: 75, credits: 45 } },
    ],
  },
  belt_outpost: {
    title: 'Asteroid Freeport Promenade',
    skyTop: '#0d0c1c', skyBot: '#2d1c16', ground: '#2a262c', accent: '#f5b84c',
    npcs: [
      { id: 'moraine', name: 'Archon Moraine', portrait: 'moraine', x: 480, y: 290, line: 'Gold speaks louder than warp torpedoes out here. Trade smart and the southern corridor stays open.' },
      { id: 'fenn', name: 'Constable Fenn', portrait: 'fenn', x: 280, y: 345, line: 'Half the smugglers here carry Chimera cyphers. Watch your back and keep your loyalty checks tight.' },
      { id: 'vesna', name: 'Vesna Kade', portrait: 'vesna', x: 720, y: 325, line: 'My portable transmitter bounces Eden broadcasts right past Vespera’s jammers!' },
    ],
    nodes: [
      { id: 'hulk_pod', name: 'Drifting Hulk', x: 165, y: 255, reward: { minerals: 65, credits: 40 } },
      { id: 'cipher_node', name: 'Smuggler Relay', x: 830, y: 250, reward: { rp: 30, pilotTraining: 4 } },
    ],
  },
  naval_fortress: {
    title: 'Orbital Fortress Command Deck',
    skyTop: '#071122', skyBot: '#162848', ground: '#202b3d', accent: '#52d6ff',
    npcs: [
      { id: 'rell', name: 'General Rell', portrait: 'rell', x: 350, y: 285, line: 'Hold the center, watch our flanks, and hit hard with Spindle. The fortress guns cover our line!' },
      { id: 'moth', name: 'Cmdr. Moth', portrait: 'moth', x: 645, y: 305, line: 'If you put me on a carrier wing I’m lethal — but let me lead a destroyer pack and watch them scatter!' },
      { id: 'kestrel', name: 'Cmdr. Kestrel', portrait: 'kestrel', x: 495, y: 375, line: 'Pilot simulators are running hot. Trained human wings crush AI drones every single time.' },
    ],
    nodes: [
      { id: 'sim_blackbox', name: 'Combat Telemetry', x: 190, y: 330, reward: { pilotTraining: 5, crew: 15 } },
      { id: 'munitions_bay', name: 'Reserve Ordnance', x: 810, y: 335, reward: { minerals: 55, credits: 50 } },
    ],
  },
  chimera_colony: {
    title: 'Occupied Sister Colony Surface',
    skyTop: '#1d0a28', skyBot: '#4d143c', ground: '#271732', accent: '#ff5ea6',
    npcs: [
      { id: 'oduya', name: 'Tem Oduya', portrait: 'oduya', x: 315, y: 335, line: 'Relief kitchens are up! The freed colonists still remember Eden’s songs.' },
      { id: 'yui', name: 'Yui Hoshino', portrait: 'yui', x: 640, y: 290, line: 'Dr. Vane’s bio-terminal data is eerie… Vespera truly evolved far beyond his control.' },
    ],
    nodes: [
      { id: 'vane_lab', name: 'Vane Bio-Terminal', x: 490, y: 245, reward: { rp: 45, credits: 60 } },
      { id: 'relief_cache', name: 'Colony Vault', x: 785, y: 345, reward: { food: 60, minerals: 60 } },
    ],
  },
};

export class SectorExploreView {
  constructor(modalEl, handlers) {
    this.modal = modalEl;
    this.handlers = handlers; // { onHarvest, onBuildModule, onExploreNode, onTalkOfficer, onRebuildEarth }
    this.isOpen = false;
    this.state = null;
    this.sectorId = null;
    this.biomeKey = 'eden_town';
    this.canvas = null;
    this.ctx = null;
    this.rafId = null;
    this.lastTs = 0;
    this.t = 0;

    // Player Commander avatar state
    this.player = { x: 490, y: 330, tx: 490, ty: 330, facing: 1 };
    this.keys = new Set();
    this.activeNpc = null;
    this.scanAnim = null; // { node, t: 0 }
    this.particles = [];
    this.floaters = [];

    this._onKeyDown = (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') { this.close(); return; }
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  open(state, sectorId) {
    this.state = state;
    this.sectorId = sectorId || 'eden_prime';
    this.biomeKey = SECTOR_BIOMES[this.sectorId] || 'eden_town';
    this.player = { x: 480, y: 340, tx: 480, ty: 340, facing: 1 };
    this.activeNpc = null;
    this.scanAnim = null;
    this.particles = [];
    this.floaters = [];
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.buildDom();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  close() {
    this.isOpen = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.modal.classList.add('hidden');
    this.keys.clear();
  }

  spawnBurst(x, y, color, count = 20, label = '') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      this.particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 35, color, life: 0.9 + Math.random() * 0.4, maxLife: 1.2, r: 2 + Math.random() * 2.8 });
    }
    if (label) this.floaters.push({ x, y: y - 16, text: label, color, life: 1.7, maxLife: 1.7 });
  }

  buildDom() {
    const sec = this.state.sectors[this.sectorId];
    const cfg = BIOME_CONFIG[this.biomeKey];
    const isEden = sec?.owner === 'eden';
    const isEarth = this.sectorId === 'planet_earth';
    const earthPct = this.state.earthRebuild?.progress || 0;
    const earthStage = getEarthStageInfo(earthPct);
    const harvestedToday = this.state.exploration?.lastHarvestTurn?.[this.sectorId] === this.state.turn;
    const builtMods = this.state.exploration?.localSims?.[this.sectorId] || [];

    const earthBarHtml = isEarth
      ? `
        <div class="exp-earth-bar">
          <div>
            <strong>🌍 Earth Rebuilding: ${earthPct}% — ${escapeHtml(earthStage.name)}</strong>
            <div class="exp-progress"><i style="width:${earthPct}%"></i></div>
          </div>
          <div class="exp-earth-btns">
            ${EARTH_PROJECTS.map((p) => {
              const done = (this.state.earthRebuild?.projectsDone || []).includes(p.id);
              const artKey = EARTH_PROJ_ART[p.id];
              const thumb = artKey ? `<img class="btn-mini-thumb" src="${getSimArtUrl(artKey)}" alt="">` : '';
              return `<button class="mini-btn exp-proj-btn" data-exp-earth="${p.id}" ${done ? 'disabled' : ''}>${thumb}${done ? '✓ ' : ''}${escapeHtml(p.name)}</button>`;
            }).join('')}
          </div>
        </div>
      `
      : '';

    this.modal.innerHTML = `
      <div class="exp-shell">
        <header class="exp-header">
          <div>
            <span class="eyebrow">${escapeHtml(cfg.title.toUpperCase())} · SECTOR VISIT &amp; RPG HUB</span>
            <h2>${escapeHtml(sec?.name || this.sectorId)}</h2>
          </div>
          <div class="exp-header-actions">
            <span class="exp-hint">Click floor to walk · Click NPCs to bond · Click glowing anomalies to scan</span>
            <button id="btnCloseExplore" class="secondary-btn compact-btn">✕ Back to Star Map</button>
          </div>
        </header>

        ${earthBarHtml}

        <div class="exp-stage-wrap">
          <canvas id="exploreCanvas" width="960" height="440"></canvas>
          <div id="expNpcCard" class="exp-npc-card hidden"></div>
        </div>

        <footer class="exp-sim-bar">
          ${isEden && (this.biomeKey === 'eden_town' || isEarth) ? `
            <button id="btnExpHarvest" class="primary-btn compact-btn" ${harvestedToday ? 'disabled' : ''}>
              ${harvestedToday ? '✓ Harvested This Turn' : '🌾 Harvest Crops'}
            </button>` : ''}
          <span class="exp-mod-lbl">Local Modules (${builtMods.length}):</span>
          ${isEden ? Object.values(LOCAL_SIM_MODULES).map((m) => `
            <button class="mini-btn exp-proj-btn" data-exp-mod="${m.id}" title="${escapeHtml(m.desc)}">
              <img class="btn-mini-thumb" src="${getSimArtUrl(`mod_${m.id}`)}" alt="">${escapeHtml(m.name)} (${m.cost.credits}/${m.cost.minerals})
            </button>
          `).join('') : '<span class="muted-txt">Liberate this sector to build local modules.</span>'}
        </footer>
      </div>
    `;

    this.canvas = this.modal.querySelector('#exploreCanvas');
    this.ctx = this.canvas.getContext('2d');

    this.modal.querySelector('#btnCloseExplore')?.addEventListener('click', () => this.close());
    this.modal.querySelector('#btnExpHarvest')?.addEventListener('click', () => {
      const res = this.handlers.onHarvest?.(this.sectorId);
      if (res?.ok) {
        this.spawnBurst(300, 315, '#ffe078', 28, `+${res.foodGain} Food · +${res.crGain} Cr!`);
        this.buildDom();
      }
    });
    this.modal.querySelectorAll('[data-exp-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.handlers.onBuildModule?.(this.sectorId, b.dataset.expMod);
        if (res?.ok) {
          this.spawnBurst(480, 290, '#64f5a8', 26, `Built ${LOCAL_SIM_MODULES[b.dataset.expMod].name}!`);
          this.buildDom();
        }
      });
    });
    this.modal.querySelectorAll('[data-exp-earth]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.handlers.onRebuildEarth?.(b.dataset.expEarth);
        if (res?.ok) {
          this.spawnBurst(480, 210, '#6ef5a4', 36, `Earth +${res.project.progress}% (${res.progress}%)!`);
          this.buildDom();
        }
      });
    });

    this.canvas.addEventListener('click', (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = ((ev.clientX - rect.left) / rect.width) * 960;
      const my = ((ev.clientY - rect.top) / rect.height) * 440;
      this.player.tx = Math.max(48, Math.min(912, mx));
      this.player.ty = Math.max(210, Math.min(410, my));

      // Check NPC click
      const hitNpc = cfg.npcs.find((n) => Math.hypot(mx - n.x, my - n.y) < 34);
      if (hitNpc) {
        this.openNpcCard(hitNpc);
        return;
      }
      // Check anomaly node click
      const hitNode = cfg.nodes.find((nd) => Math.hypot(mx - nd.x, my - nd.y) < 36);
      if (hitNode) {
        const key = `${this.sectorId}:${hitNode.id}`;
        if (!this.state.exploration?.scannedNodes?.[key]) {
          this.scanAnim = { node: hitNode, t: 0 };
        } else {
          this.floaters.push({ x: hitNode.x, y: hitNode.y - 20, text: 'Already Scanned', color: '#9cb5d4', life: 1.1, maxLife: 1.1 });
        }
      }
    });
  }

  openNpcCard(npc) {
    this.activeNpc = npc;
    const card = this.modal.querySelector('#expNpcCard');
    if (!card) return;
    const bond = this.state.bonds?.[npc.id] ?? 20;
    const inRoster = !!this.state.officers?.[npc.id];
    card.classList.remove('hidden');
    card.innerHTML = `
      <img src="${getPortraitUrl(npc.portrait)}" alt="${escapeHtml(npc.name)}">
      <div class="exp-npc-body">
        <div class="exp-npc-head">
          <strong>${escapeHtml(npc.name)}</strong>
          <span class="bond-pill">♥ Bond ${bond}/100</span>
        </div>
        <p>“${escapeHtml(npc.line)}”</p>
        <div class="exp-npc-btns">
          <button class="mini-btn" id="btnNpcChat">💬 Chat (+8 Bond)</button>
          <button class="mini-btn" id="btnNpcGift">🎁 Gift Supply (40 Cr, +18 Bond)</button>
          <button class="mini-btn" id="btnNpcClose">Close</button>
        </div>
      </div>
    `;
    card.querySelector('#btnNpcClose').onclick = () => {
      card.classList.add('hidden');
      this.activeNpc = null;
    };
    card.querySelector('#btnNpcChat').onclick = () => {
      const res = this.handlers.onTalkOfficer?.(npc.id, false);
      if (res?.ok) {
        this.spawnBurst(npc.x, npc.y - 16, '#ff8cb8', 14, res.milestone || `+${res.gain} Bond`);
        this.openNpcCard(npc);
      }
    };
    card.querySelector('#btnNpcGift').onclick = () => {
      const res = this.handlers.onTalkOfficer?.(npc.id, true);
      if (res?.ok) {
        this.spawnBurst(npc.x, npc.y - 16, '#ffd97a', 20, res.milestone || `+${res.gain} Bond · +Loy!`);
        this.openNpcCard(npc);
      }
    };
  }

  loop(ts) {
    if (!this.isOpen) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.t += dt;

    // Move player via WASD / Arrows or click-to-walk target
    const spd = 205;
    let kx = 0, ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      this.player.x = Math.max(48, Math.min(912, this.player.x + kx * spd * dt));
      this.player.y = Math.max(210, Math.min(410, this.player.y + ky * spd * dt));
      this.player.tx = this.player.x;
      this.player.ty = this.player.y;
      if (kx !== 0) this.player.facing = kx > 0 ? 1 : -1;
    } else {
      const dx = this.player.tx - this.player.x;
      const dy = this.player.ty - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        const st = Math.min(d, spd * dt);
        this.player.x += (dx / d) * st;
        this.player.y += (dy / d) * st;
        if (Math.abs(dx) > 1) this.player.facing = dx > 0 ? 1 : -1;
      }
    }

    // Active radar scan animation -> grant reward!
    if (this.scanAnim) {
      this.scanAnim.t += dt;
      if (this.scanAnim.t >= 1.15) {
        const nd = this.scanAnim.node;
        this.scanAnim = null;
        const res = this.handlers.onExploreNode?.(this.sectorId, nd.id, nd.reward);
        if (res?.ok) {
          this.spawnBurst(nd.x, nd.y, '#6ef5ff', 30, res.gained.join(' · '));
        }
      }
    }

    this.draw(dt);
    this.rafId = requestAnimationFrame((now) => this.loop(now));
  }

  draw(dt) {
    const g = this.ctx;
    const cfg = BIOME_CONFIG[this.biomeKey];
    const t = this.t;
    const W = 960, H = 440;
    const earthPct = (this.state.earthRebuild?.progress || 0) / 100;

    // 1. Painted RunPod Anime Panorama Backdrop + Atmospheric Plaza Blend
    const earthStage = getEarthStageInfo(this.state.earthRebuild?.progress || 0);
    const bgUrl = getBiomeBackdropUrl(this.biomeKey, earthStage.stage);
    this._imgCache = this._imgCache || new Map();
    let bgImg = this._imgCache.get(bgUrl);
    if (!bgImg) {
      bgImg = new Image();
      bgImg.src = bgUrl;
      this._imgCache.set(bgUrl, bgImg);
    }

    if (bgImg.complete && bgImg.naturalWidth > 0) {
      // Draw crisp cover-fitted panorama across the full canvas
      const ia = bgImg.naturalWidth / bgImg.naturalHeight;
      const ca = W / H;
      let dw = W, dh = H, dx = 0, dy = 0;
      if (ia > ca) { dh = H; dw = H * ia; dx = (W - dw) * 0.5; }
      else { dw = W; dh = W / ia; dy = (H - dh) * 0.35; }
      g.drawImage(bgImg, dx, dy, dw, dh);
      // Soft atmospheric scrim over lower walkable plaza for crisp avatar/node contrast
      const scrim = g.createLinearGradient(0, 185, 0, H);
      scrim.addColorStop(0, 'rgba(6, 14, 26, 0.04)');
      scrim.addColorStop(0.28, 'rgba(6, 14, 26, 0.32)');
      scrim.addColorStop(1, 'rgba(6, 12, 24, 0.56)');
      g.fillStyle = scrim;
      g.fillRect(0, 185, W, H - 185);
    } else {
      const sky = g.createLinearGradient(0, 0, 0, 220);
      if (this.biomeKey === 'rebuilding_earth') {
        sky.addColorStop(0, earthPct > 0.45 ? '#103b73' : '#1a243d');
        sky.addColorStop(1, earthPct > 0.45 ? '#4ca3d8' : '#7d5f49');
      } else {
        sky.addColorStop(0, cfg.skyTop);
        sky.addColorStop(1, cfg.skyBot);
      }
      g.fillStyle = sky;
      g.fillRect(0, 0, W, 220);
      g.fillStyle = this.biomeKey === 'rebuilding_earth'
        ? (earthPct > 0.5 ? '#265c42' : (earthPct > 0.25 ? '#404c38' : '#3d332c'))
        : cfg.ground;
      g.fillRect(0, 208, W, H - 208);
    }

    // Live animated atmosphere overlays on top of the painted panorama
    if (this.biomeKey === 'eden_town') {
      g.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < 4; i++) {
        const cx = ((t * 14 + i * 260) % (W + 160)) - 80;
        g.beginPath(); g.ellipse(cx, 54 + (i % 2) * 28, 52, 13, 0, 0, Math.PI * 2); g.fill();
      }
    } else if (this.biomeKey === 'rebuilding_earth') {
      // Animated glowing cargo pods ascending along the Orbital Elevator!
      g.fillStyle = 'rgba(120, 245, 255, 0.35)';
      g.fillRect(611, 0, 4, 230);
      for (let i = 0; i < 3; i++) {
        const py = 220 - ((t * 38 + i * 76) % 230);
        g.fillStyle = '#ffe28a';
        g.fillRect(608, py, 10, 12);
      }
    } else if (this.biomeKey === 'naval_fortress') {
      for (let i = 0; i < 3; i++) {
        const fx = ((t * (65 + i * 18) + i * 310) % (W + 80)) - 40;
        const fy = 70 + i * 36 + Math.sin(t * 3 + i) * 6;
        g.fillStyle = '#78f5ff';
        g.beginPath(); g.moveTo(fx + 14, fy); g.lineTo(fx - 8, fy - 5); g.lineTo(fx - 8, fy + 5); g.closePath(); g.fill();
      }
    } else if (this.biomeKey === 'belt_outpost') {
      for (let i = 0; i < 3; i++) {
        const dx = 180 + i * 280 + Math.sin(t * 1.1 + i) * 32;
        const dy = 110 + Math.cos(t * 1.6 + i) * 14;
        g.fillStyle = '#f5b84c';
        g.beginPath(); g.arc(dx, dy, 5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(245,184,76,0.45)';
        g.beginPath(); g.moveTo(dx, dy + 5); g.lineTo(dx, dy + 22); g.stroke();
      }
    } else if (this.biomeKey === 'chimera_colony') {
      g.fillStyle = 'rgba(255, 130, 220, 0.5)';
      for (let i = 0; i < 16; i++) {
        const sx = (i * 67 + t * 12) % W;
        const sy = 100 + ((i * 53 - t * 14) % 240 + 240) % 240;
        g.beginPath(); g.arc(sx, sy, 2, 0, Math.PI * 2); g.fill();
      }
    }

    // Eden Willowfall Canal shimmer + Swaying Mini-Farm Crops
    if (this.biomeKey === 'eden_town' || this.biomeKey === 'rebuilding_earth') {
      if (this.biomeKey === 'eden_town') {
        g.strokeStyle = 'rgba(180,235,255,0.48)';
        g.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) {
          const rx = ((t * 28 + i * 130) % W);
          g.beginPath(); g.moveTo(rx, 220); g.lineTo(rx + 28, 220); g.stroke();
        }
      }
      // Swaying crop plots!
      const plots = Math.min(5, this.state.exploration?.farmPlots?.[this.sectorId] || 1);
      for (let p = 0; p < plots; p++) {
        const px = 90 + p * 84, py = 278;
        g.fillStyle = '#4a3525';
        g.fillRect(px, py, 66, 34);
        g.strokeStyle = '#7cd48e';
        g.strokeRect(px, py, 66, 34);
        for (let r = 0; r < 5; r++) {
          const sway = Math.sin(t * 3 + r + p) * 2.5;
          g.fillStyle = '#5ee886';
          g.beginPath();
          g.arc(px + 10 + r * 11 + sway, py + 14, 5, 0, Math.PI * 2);
          g.arc(px + 10 + r * 11 - sway, py + 24, 4.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Built local sim module badges on the promenade (painted art w/ emoji fallback)
    const mods = this.state.exploration?.localSims?.[this.sectorId] || [];
    mods.slice(0, 8).forEach((mk, idx) => {
      const m = LOCAL_SIM_MODULES[mk];
      if (!m) return;
      const mx = 110 + idx * 96, my = 240;
      const mUrl = getSimArtUrl(`mod_${mk}`);
      let mImg = this._imgCache?.get(mUrl);
      if (!mImg) {
        this._imgCache = this._imgCache || new Map();
        mImg = new Image(); mImg.src = mUrl;
        this._imgCache.set(mUrl, mImg);
      }
      g.fillStyle = 'rgba(10, 22, 44, 0.90)';
      g.strokeStyle = cfg.accent;
      g.lineWidth = 1.6;
      g.beginPath(); g.roundRect(mx - 18, my - 18, 36, 36, 7); g.fill(); g.stroke();
      if (mImg.complete && mImg.naturalWidth > 0) {
        g.save();
        g.beginPath(); g.roundRect(mx - 16, my - 16, 32, 32, 5); g.clip();
        g.drawImage(mImg, mx - 16, my - 16, 32, 32);
        g.restore();
      } else {
        g.font = '16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(m.icon, mx, my);
      }
    });

    // 3. Exploration Anomaly Hotspots
    for (const nd of cfg.nodes) {
      const scanned = !!this.state.exploration?.scannedNodes?.[`${this.sectorId}:${nd.id}`];
      const pulse = 1 + 0.16 * Math.sin(t * 4);
      g.save();
      g.translate(nd.x, nd.y);
      if (!scanned) {
        g.strokeStyle = cfg.accent;
        g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, 18 * pulse, 0, Math.PI * 2); g.stroke();
        g.fillStyle = cfg.accent;
        g.globalAlpha = 0.25;
        g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
      }
      g.font = '700 11px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillStyle = scanned ? '#8fa6c9' : '#fff';
      g.fillText(scanned ? `✓ ${nd.name}` : `🔍 ${nd.name}`, 0, 30);
      g.restore();
    }

    // Active Scan Beam
    if (this.scanAnim) {
      const nd = this.scanAnim.node;
      const pct = Math.min(1, this.scanAnim.t / 1.15);
      g.save();
      g.strokeStyle = 'rgba(110, 245, 255, 0.85)';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(this.player.x, this.player.y - 12); g.lineTo(nd.x, nd.y); g.stroke();
      g.beginPath(); g.arc(nd.x, nd.y, 26, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2); g.stroke();
      g.restore();
    }

    // 4. Roaming NPCs with crisp portraits
    for (const npc of cfg.npcs) {
      const bob = Math.sin(t * 2.5 + npc.x * 0.05) * 3;
      const url = getPortraitUrl(npc.portrait);
      let img = this._imgCache?.get(url);
      if (!img) {
        this._imgCache = this._imgCache || new Map();
        img = new Image(); img.src = url;
        this._imgCache.set(url, img);
      }
      g.save();
      g.translate(npc.x, npc.y + bob);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.ellipse(0, 22 - bob, 18, 6, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#f5cc6c';
      g.lineWidth = 2.2;
      g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.stroke();
      if (img.complete && img.naturalWidth > 0) {
        g.save();
        g.beginPath(); g.arc(0, 0, 18.5, 0, Math.PI * 2); g.clip();
        g.drawImage(img, -18.5, -18.5, 37, 37);
        g.restore();
      }
      g.font = '700 10.5px Inter, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#fff5d0';
      g.fillText(npc.name, 0, -26);
      g.restore();
    }

    // 5. Player Commander Avatar (animated bob + destination ring)
    const moving = Math.hypot(this.player.tx - this.player.x, this.player.ty - this.player.y) > 4;
    if (moving) {
      g.strokeStyle = 'rgba(82, 214, 255, 0.72)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(this.player.tx, this.player.ty, 10 + Math.sin(t * 8) * 2, 0, Math.PI * 2); g.stroke();
    }
    const pUrl = getPortraitUrl(this.state.officers.player?.portrait || 'proc_cic_male');
    let pImg = this._imgCache?.get(pUrl);
    if (!pImg) {
      this._imgCache = this._imgCache || new Map();
      pImg = new Image(); pImg.src = pUrl;
      this._imgCache.set(pUrl, pImg);
    }
    const pbob = moving ? Math.abs(Math.sin(t * 14)) * 5 : Math.sin(t * 3) * 1.5;
    g.save();
    g.translate(this.player.x, this.player.y - pbob);
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath(); g.ellipse(0, 22 + pbob, 20, 7, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#52d6ff';
    g.lineWidth = 2.8;
    g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.stroke();
    if (pImg.complete && pImg.naturalWidth > 0) {
      g.save();
      g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.clip();
      g.drawImage(pImg, -20, -20, 40, 40);
      g.restore();
    }
    g.font = '800 10px ui-monospace, monospace'; g.textAlign = 'center'; g.fillStyle = '#78f5ff';
    g.fillText('YOU', 0, -28);
    g.restore();

    // 6. Particles & Floaters
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt;
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    g.font = '700 13px ui-monospace, monospace'; g.textAlign = 'center';
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i];
      fl.life -= dt;
      if (fl.life <= 0) { this.floaters.splice(i, 1); continue; }
      fl.y -= 28 * dt;
      g.globalAlpha = Math.min(1, (fl.life / fl.maxLife) * 1.3);
      g.fillStyle = '#040812'; g.fillText(fl.text, fl.x + 1, fl.y + 1);
      g.fillStyle = fl.color; g.fillText(fl.text, fl.x, fl.y);
    }
    g.globalAlpha = 1;
  }
}
