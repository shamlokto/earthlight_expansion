// Earthlight: Galactic Chronicles — Strategic 18-Sector Star Map & ROTK Command UI
import {
  ACE_PROFILES,
  COLONY_UPGRADES,
  DEDICATED_ACES,
  EARTH_PROJECTS,
  FLEET_UPGRADES,
  FORMATIONS,
  FORMATION_ORDER,
  GENERIC_ACE_PROFILE,
  RANKS,
  ROSTER_CAPS,
  SECTORS,
  SHIP_CLASS_META,
  SHIP_CLASS_ORDER,
  SHIP_TYPES,
  TECH_MAP,
  TECH_TREE,
  WARP_LANES,
  areSectorsAdjacent,
  getEarthStageInfo,
  getNeighbors,
  getNextRank,
  getRankInfo,
} from './roster.js';
import {
  computeFleetPower,
  exportSaveJson,
  getFleetUpgradeCost,
  getSectorUpgradeCost,
  importSaveJson,
} from './campaign_sim.js';
import {
  getBiomeBackdropUrl,
  getPortraitUrl,
  getScenarioArtUrl,
  getShipCardArtUrl,
  getShipPreviewDataUrl,
  getUpgradeArtUrl,
} from './art_bridge.js';
import { mountShipTurntable } from './ship_models3d.js';

export const CAMPAIGN_STORAGE_KEY = 'earthlight_fleet_campaign_v1';
export const ONBOARDING_DISMISS_KEY = 'earthlight_onboarding_dismissed_v1';

const FACTION_COLORS = {
  eden: { stroke: '#52d6ff', fill: 'rgba(24, 72, 118, 0.85)', glow: 'rgba(82, 214, 255, 0.45)', label: 'Eden Coalition' },
  chimera: { stroke: '#ff4f86', fill: 'rgba(78, 16, 48, 0.88)', glow: 'rgba(255, 79, 134, 0.45)', label: 'Chimera Armada' },
  syndicate: { stroke: '#f0a838', fill: 'rgba(68, 42, 14, 0.88)', glow: 'rgba(240, 168, 56, 0.45)', label: 'Free Belt Syndicate' },
  neutral: { stroke: '#8fa6c9', fill: 'rgba(30, 42, 68, 0.85)', glow: 'rgba(143, 166, 201, 0.35)', label: 'Neutral' },
};

const SHIPYARD_FILTER_ORDER = ['all', 'flagship', 'carrier', 'battleship', 'cruiser', 'destroyer', 'fighter'];

const FLAGSHIP_ADMIRAL_LABELS = {
  player: 'Commander-in-Chief',
  rell: 'General Rell',
  moth: 'Cmdr. Moth',
  sato: 'Cmdr. Sato',
  retired_general: 'Retired General',
  vespera: 'Queen Vespera',
  moraine: 'Archon Moraine',
};

function getShipyardShipsForFilter(filter) {
  const all = Object.values(SHIP_TYPES).filter((s) => s && s.id && s.name);
  if (filter === 'flagship') {
    return all.filter((s) => s.class === 'flagship' || s.unique);
  }
  const buildable = all.filter((s) => !s.unique && !s.isFortressEntity && s.cost && s.reqShipyard != null);
  if (filter === 'all') {
    return buildable.sort((a, b) => {
      const ca = SHIP_CLASS_ORDER.indexOf(a.class);
      const cb = SHIP_CLASS_ORDER.indexOf(b.class);
      if (ca !== cb) return ca - cb;
      return (a.reqShipyard || 1) - (b.reqShipyard || 1) || (a.hp || 0) - (b.hp || 0);
    });
  }
  return buildable
    .filter((s) => s.class === filter)
    .sort((a, b) => (a.reqShipyard || 1) - (b.reqShipyard || 1) || (a.hp || 0) - (b.hp || 0));
}

function getFighterWingTypes() {
  return Object.values(SHIP_TYPES)
    .filter((s) => s && s.class === 'fighter' && s.cost && !s.unique)
    .sort((a, b) => (a.wingPower || 1) - (b.wingPower || 1));
}

function countReserveWings(reserveWings = []) {
  const map = {};
  for (const wid of reserveWings) {
    map[wid] = (map[wid] || 0) + 1;
  }
  return map;
}

function isOnboardingDismissed() {
  try { return localStorage.getItem(ONBOARDING_DISMISS_KEY) === '1'; } catch { return false; }
}

function setOnboardingDismissed(val) {
  try {
    if (val) localStorage.setItem(ONBOARDING_DISMISS_KEY, '1');
    else localStorage.removeItem(ONBOARDING_DISMISS_KEY);
  } catch {}
}

const FLANK_CORRIDOR_KEYS = new Set([
  'vesper_watch|dust_nebula',
  'dust_nebula|freeport_7',
  'freeport_7|iron_graveyard',
  'iron_graveyard|shadow_rift',
  'shadow_rift|ash_veil',
  'shadow_rift|red_horizon',
  'red_horizon|freeport_7',
  'red_horizon|arcadia_approach',
]);

const MAIN_CORRIDOR_KEYS = new Set([
  'lancer_station|titan_gate_fortress',
  'titan_gate_fortress|arcadia_approach',
  'arcadia_approach|new_arcadia',
]);

function laneKey(a, b) {
  return `${a}|${b}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function saveCampaignToStorage(state) {
  try {
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, exportSaveJson(state));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

export function loadCampaignFromStorage() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return { ok: false, error: 'No browser campaign save found.' };
    return importSaveJson(raw);
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

export function hasCampaignSave() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return false;
    return importSaveJson(raw).ok;
  } catch {
    return false;
  }
}

export class CampaignView {
  constructor(canvas, uiRefs, handlers) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = uiRefs;
    this.handlers = handlers;

    this.selectedSectorId = 'lancer_station';
    this.selectedFleetId = null;
    this.activeTab = 'ops';
    this.selectedReserveIds = new Set();
    this.buildTargetFleetId = '';
    this.newFleetAdmiralId = '';
    this.newFleetFormation = 'spindle';
    this.espioTargetSectorId = 'titan_gate_fortress';
    this.espioOfficerId = '';
    this.previewShipId = 'azoras_kai';
    this.shipyardClassFilter = 'all';
    this.wingSelectionByDiv = new Map();
    this.bannerMsg = null;
    this.mapCam = { x: 500, y: 310, zoom: 1.0 };
    this.mapDrag = null;
    this.suppressMapClick = false;
    this.progressFlags = {
      upgradedSector: false,
      loadedOrDrilled: false,
      movedFleet: false,
      battled: false,
    };
    this.onboardingDismissed = isOnboardingDismissed();

    this.portraitImgCache = new Map();
    this.stars = Array.from({ length: 140 }, (_, i) => ({
      x: ((i * 197 + 43) % 1000),
      y: ((i * 313 + 71) % 620),
      r: (i % 7 === 0) ? 1.5 : 0.85,
      a: 0.25 + ((i * 29) % 60) / 100,
    }));

    this.bindMapEvents();
  }

  getPortraitImg(key) {
    const url = getPortraitUrl(key);
    if (this.portraitImgCache.has(url)) return this.portraitImgCache.get(url);
    const img = new Image();
    img.src = url;
    this.portraitImgCache.set(url, img);
    return img;
  }

  setBanner(text, tone = 'info') {
    this.bannerMsg = text ? { text, tone } : null;
    const el = this.ui.campBanner;
    if (!el) return;
    if (!text) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.className = `camp-banner tone-${tone}`;
    el.textContent = text;
    el.classList.remove('hidden');
  }

  bindMapEvents() {
    this.canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      if (!this.lastState) return;
      const before = this.clientToMap(ev.clientX, ev.clientY);
      const factor = ev.deltaY < 0 ? 1.14 : 0.88;
      this.mapCam.zoom = Math.max(0.85, Math.min(2.6, this.mapCam.zoom * factor));
      const after = this.clientToMap(ev.clientX, ev.clientY);
      this.mapCam.x += before.x - after.x;
      this.mapCam.y += before.y - after.y;
      this.clampMapCam();
      this.updateMapZoomLabel();
      this.renderStarMap(this.lastState);
    }, { passive: false });

    this.canvas.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      this.mapDrag = {
        sx: ev.clientX,
        sy: ev.clientY,
        lastX: ev.clientX,
        lastY: ev.clientY,
        moved: false,
      };
      this.suppressMapClick = false;
    });

    window.addEventListener('mousemove', (ev) => {
      if (!this.mapDrag) return;
      const dx = ev.clientX - this.mapDrag.lastX;
      const dy = ev.clientY - this.mapDrag.lastY;
      if (Math.hypot(ev.clientX - this.mapDrag.sx, ev.clientY - this.mapDrag.sy) > 6) {
        this.mapDrag.moved = true;
        this.suppressMapClick = true;
        this.canvas.style.cursor = 'grabbing';
      }
      if (this.mapDrag.moved) {
        const rect = this.canvas.getBoundingClientRect();
        const scale = Math.min(Math.max(1, rect.width) / 1000, Math.max(1, rect.height) / 620);
        this.mapCam.x -= dx / (scale * this.mapCam.zoom);
        this.mapCam.y -= dy / (scale * this.mapCam.zoom);
        this.clampMapCam();
        if (this.lastState) this.renderStarMap(this.lastState);
      }
      this.mapDrag.lastX = ev.clientX;
      this.mapDrag.lastY = ev.clientY;
    });

    window.addEventListener('mouseup', () => {
      if (!this.mapDrag) return;
      this.mapDrag = null;
      this.canvas.style.cursor = 'pointer';
      if (this.suppressMapClick) {
        setTimeout(() => { this.suppressMapClick = false; }, 60);
      }
    });

    this.canvas.addEventListener('click', (ev) => {
      if (!this.lastState || this.suppressMapClick) return;
      const pt = this.clientToMap(ev.clientX, ev.clientY);
      const state = this.lastState;

      // 1. Check fleet token click first
      const fleetPositions = this.computeFleetTokenPositions(state);
      for (const fp of fleetPositions) {
        if (Math.hypot(pt.x - fp.x, pt.y - fp.y) <= 16) {
          this.selectedSectorId = fp.fleet.sectorId;
          if (fp.fleet.faction === 'eden') {
            this.selectedFleetId = fp.fleet.id;
            this.setBanner(`Selected ${fp.fleet.callsign} at ${state.sectors[fp.fleet.sectorId]?.name}. Click an adjacent highlighted sector to march.`, 'info');
          } else {
            this.selectedFleetId = null;
          }
          this.render(state);
          return;
        }
      }

      // 2. Check sector node click
      let clickedSector = null;
      let bestDist = Infinity;
      for (const sec of Object.values(state.sectors)) {
        const d = Math.hypot(pt.x - sec.x, pt.y - sec.y);
        if (d <= 28 && d < bestDist) {
          bestDist = d;
          clickedSector = sec;
        }
      }
      if (!clickedSector) return;

      // If an Eden fleet is currently selected & clicked sector is adjacent, march!
      const selFleet = state.fleets.find((f) => f.id === this.selectedFleetId && f.faction === 'eden');
      if (selFleet && !selFleet.movedThisTurn && areSectorsAdjacent(selFleet.sectorId, clickedSector.id)) {
        this.handlers.onMoveFleet(selFleet.id, clickedSector.id);
        this.selectedSectorId = clickedSector.id;
        return;
      }

      this.selectedSectorId = clickedSector.id;
      const edenHere = state.fleets.find((f) => f.faction === 'eden' && f.sectorId === clickedSector.id);
      if (edenHere) this.selectedFleetId = edenHere.id;
      this.render(state);
    });

    // Double-click any sector to launch the animated Walkable Colony/Town RPG & Exploration Hub!
    this.canvas.addEventListener('dblclick', (ev) => {
      if (!this.lastState) return;
      const pt = this.clientToMap(ev.clientX, ev.clientY);
      const sec = Object.values(this.lastState.sectors).find((s) => Math.hypot(pt.x - s.x, pt.y - s.y) <= 28);
      if (sec) this.handlers.onExploreSector?.(sec.id);
    });
  }

  resetSelections() {
    this.selectedSectorId = 'lancer_station';
    this.selectedFleetId = null;
    this.selectedReserveIds.clear();
    this.buildTargetFleetId = '';
    this.newFleetAdmiralId = '';
    this.newFleetFormation = 'spindle';
    this.espioTargetSectorId = 'titan_gate_fortress';
    this.espioOfficerId = '';
    this.shipyardClassFilter = 'all';
    this.wingSelectionByDiv.clear();
    this.mapCam = { x: 500, y: 310, zoom: 1.0 };
    this.updateMapZoomLabel();
    this.progressFlags = {
      upgradedSector: false,
      loadedOrDrilled: false,
      movedFleet: false,
      battled: false,
    };
  }

  markProgress(flag) {
    if (flag && flag in this.progressFlags) {
      this.progressFlags[flag] = true;
    }
  }

  clampMapCam() {
    const z = this.mapCam.zoom;
    const minX = 120;
    const maxX = 880;
    const minY = 90;
    const maxY = 530;
    if (z <= 1.01) {
      this.mapCam.x = Math.max(380, Math.min(620, this.mapCam.x));
      this.mapCam.y = Math.max(240, Math.min(380, this.mapCam.y));
    } else {
      this.mapCam.x = Math.max(minX, Math.min(maxX, this.mapCam.x));
      this.mapCam.y = Math.max(minY, Math.min(maxY, this.mapCam.y));
    }
  }

  updateMapZoomLabel() {
    const lbl = this.ui.mapZoomLabel;
    if (lbl) lbl.textContent = `${this.mapCam.zoom.toFixed(1)}×`;
  }

  zoomMapBy(factor) {
    this.mapCam.zoom = Math.max(0.85, Math.min(2.6, this.mapCam.zoom * factor));
    this.clampMapCam();
    this.updateMapZoomLabel();
    if (this.lastState) this.renderStarMap(this.lastState);
  }

  fitMap() {
    this.mapCam = { x: 500, y: 310, zoom: 1.0 };
    this.updateMapZoomLabel();
    if (this.lastState) this.renderStarMap(this.lastState);
  }

  focusMapSelection() {
    if (!this.lastState) return;
    const fleet = this.lastState.fleets.find((f) => f.id === this.selectedFleetId);
    const sec = this.lastState.sectors[fleet?.sectorId || this.selectedSectorId];
    if (!sec) return;
    this.mapCam.x = sec.x;
    this.mapCam.y = sec.y;
    this.mapCam.zoom = Math.max(1.65, this.mapCam.zoom);
    this.clampMapCam();
    this.updateMapZoomLabel();
    this.renderStarMap(this.lastState);
  }

  clientToMap(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const cw = 1000;
    const ch = 620;
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const scale = Math.min(w / cw, h / ch);
    const offsetX = (w - cw * scale) / 2;
    const offsetY = (h - ch * scale) / 2;
    const lx = (clientX - rect.left - offsetX) / scale;
    const ly = (clientY - rect.top - offsetY) / scale;
    const z = this.mapCam.zoom || 1;
    return {
      x: (lx - cw / 2) / z + this.mapCam.x,
      y: (ly - ch / 2) / z + this.mapCam.y,
    };
  }

  computeFleetTokenPositions(state) {
    const bySector = new Map();
    for (const f of state.fleets) {
      if (!bySector.has(f.sectorId)) bySector.set(f.sectorId, []);
      bySector.get(f.sectorId).push(f);
    }
    const out = [];
    for (const [sectorId, list] of bySector.entries()) {
      const sec = state.sectors[sectorId];
      if (!sec) continue;
      list.forEach((fleet, idx) => {
        const angle = -Math.PI * 0.78 + (idx * 0.56);
        const radius = 31 + Math.floor(idx / 5) * 18;
        out.push({
          fleet,
          x: Math.max(22, Math.min(978, sec.x + Math.cos(angle) * radius)),
          y: Math.max(22, Math.min(598, sec.y + Math.sin(angle) * radius)),
        });
      });
    }
    return out;
  }

  render(state, pulseTime = performance.now() / 1000) {
    this.lastState = state;

    if (!state.sectors[this.selectedSectorId]) {
      this.selectedSectorId = 'eden_prime';
    }
    if (this.selectedFleetId && !state.fleets.some((f) => f.id === this.selectedFleetId && f.faction === 'eden')) {
      this.selectedFleetId = null;
    }

    this.renderTopBar(state);
    this.renderOnboardingGuide(state);
    this.renderStarMap(state, pulseTime);
    this.renderFooterSummary(state);
    this.renderActiveTab(state);
  }

  renderOnboardingGuide(state) {
    const el = this.ui.onboardingGuide;
    if (!el || !state) return;

    const anyUpgraded = this.progressFlags.upgradedSector || Object.values(state.sectors).some(
      (s) => s.owner === 'eden' && Object.values(s.upgrades || {}).some((lv) => lv > 0),
    );
    const anyDrilledOrWing = this.progressFlags.loadedOrDrilled || state.pilotTraining > 30;
    const anyMoved = this.progressFlags.movedFleet || state.fleets.some((f) => f.faction === 'eden' && f.movedThisTurn);
    const anyTurnOrBattle = this.progressFlags.battled || state.turn >= 2 || (state.pendingBattles?.length || 0) > 0;

    const steps = [
      { id: 'upgrade', done: anyUpgraded, num: 1, label: 'Inspect a sector & upgrade infrastructure' },
      { id: 'hangar', done: anyDrilledOrWing, num: 2, label: 'Equip Carrier Hangar wing & drill pilots' },
      { id: 'march', done: anyMoved, num: 3, label: 'Select a fleet & march to adjacent sector' },
      { id: 'turn', done: anyTurnOrBattle, num: 4, label: 'Advance Turn or Engage Tactical Battle' },
    ];
    const doneCount = steps.filter((s) => s.done).length;

    if (this.onboardingDismissed) {
      el.classList.add('is-collapsed');
      el.classList.remove('hidden');
      el.innerHTML = `
        <div class="ob-collapsed-row">
          <span>Commander Checklist (${doneCount}/4 complete)</span>
          <div class="ob-actions">
            <button id="btnGuideFromChecklist" class="mini-btn codex-top-btn">📘 Open Field Guide</button>
            <button id="btnShowOnboarding" class="mini-btn">Show Checklist</button>
          </div>
        </div>
      `;
      el.querySelector('#btnGuideFromChecklist')?.addEventListener('click', () => this.handlers.onOpenCodex?.('quickstart'));
      el.querySelector('#btnShowOnboarding')?.addEventListener('click', () => {
        this.onboardingDismissed = false;
        setOnboardingDismissed(false);
        this.renderOnboardingGuide(state);
      });
      return;
    }

    el.classList.remove('hidden', 'is-collapsed');
    el.innerHTML = `
      <div class="ob-header">
        <span class="ob-title">✦ First-Turn Commander Checklist <strong>(${doneCount}/4)</strong></span>
        <div class="ob-actions">
          <button id="btnGuideFromChecklist" class="mini-btn codex-top-btn">📘 Open Field Guide</button>
          <button id="btnDismissOnboarding" class="mini-btn">Hide</button>
        </div>
      </div>
      <div class="ob-steps">
        ${steps.map((s) => `
          <button class="ob-step ${s.done ? 'done' : ''}" data-ob-step="${s.id}">
            <span class="ob-chk">${s.done ? '✓' : s.num}</span>
            <span>${escapeHtml(s.label)}</span>
          </button>
        `).join('')}
      </div>
    `;

    el.querySelector('#btnGuideFromChecklist')?.addEventListener('click', () => this.handlers.onOpenCodex?.('quickstart'));
    el.querySelector('#btnDismissOnboarding')?.addEventListener('click', () => {
      this.onboardingDismissed = true;
      setOnboardingDismissed(true);
      this.renderOnboardingGuide(state);
    });
    el.querySelectorAll('[data-ob-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.obStep;
        if (this.activeTab !== 'ops') {
          this.activeTab = 'ops';
          this.renderActiveTab(state);
        }
        const targetSel = id === 'upgrade' ? '#sectorUpgradesGrid'
          : (id === 'hangar' ? '#campTrainingCard'
            : (id === 'march' ? '#campFleetList' : '#campTopBar'));
        document.querySelector(targetSel)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  renderTopBar(state) {
    const ui = this.ui;
    ui.campTurn.textContent = String(state.turn);
    ui.campCredits.textContent = String(Math.round(state.credits));
    ui.campMinerals.textContent = String(Math.round(state.minerals));
    ui.campFood.textContent = String(Math.round(state.food));
    ui.campSupply.textContent = `${Math.round(state.supplyStock)}%`;
    ui.campCrew.textContent = String(Math.round(state.crewPool));
    ui.campPilotTraining.textContent = `${Math.round(state.pilotTraining)}%`;

    // Net agriculture preview
    const edenSectors = Object.values(state.sectors).filter((s) => s.owner === 'eden');
    const techAgriBonus = state.research.unlocked.includes('hydroponic_convoys') ? 0.25 : 0;
    const sato = state.officers.sato;
    const satoStationed = state.satoLogisticsAssigned
      || (sato && (sato.assignedFleetIds || []).length === 0)
      || state.fleets.some((f) => f.faction === 'eden' && f.admiralId === 'sato' && f.sectorId === 'willowfall_orbital');
    const satoAgriBonus = sato ? (satoStationed ? 0.50 : 0.35) : 0;
    const foodProd = Math.round(edenSectors.reduce((s, x) => s + x.agriYield, 0) * (1 + satoAgriBonus + techAgriBonus));
    const edenFleets = state.fleets.filter((f) => f.faction === 'eden');
    const totalDivs = edenFleets.reduce((s, f) => s + f.divisions.length, 0);
    const foodUpkeep = Math.round(totalDivs * 14 + edenFleets.length * 10);
    const netFood = foodProd - foodUpkeep;
    ui.campFoodBalance.textContent = `(${netFood >= 0 ? '+' : ''}${netFood}/t)`;
    ui.campFoodBalance.style.color = netFood >= 0 ? '#4ce69e' : '#ff6b8b';

    if (state.research.activeTechId) {
      const tech = TECH_MAP[state.research.activeTechId];
      ui.campResearchStatus.textContent = tech
        ? `${tech.name} (${state.research.progress}/${tech.cost})`
        : 'Researching';
    } else {
      ui.campResearchStatus.textContent = `${state.research.unlocked.length}/${TECH_TREE.length} Done`;
    }

    const pendingCount = state.pendingBattles.length;
    ui.pendingBattleCount.textContent = String(pendingCount);
    ui.btnEngageBattle.classList.toggle('hidden', pendingCount === 0);

    if (state.victory) {
      this.setBanner(`VICTORY! ${state.outcomeReason || 'Queen Vespera has fallen and New Arcadia is liberated!'}`, 'victory');
    } else if (state.defeat) {
      this.setBanner(`DEFEAT: ${state.outcomeReason || 'Eden Coalition collapsed.'}`, 'danger');
    }
  }

  renderStarMap(state, pulseTime = performance.now() / 1000) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = 1000;
    const H = 620;
    if (this.canvas.width !== W * dpr || this.canvas.height !== H * dpr) {
      this.canvas.width = W * dpr;
      this.canvas.height = H * dpr;
    }
    const g = this.ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    g.clearRect(0, 0, W, H);

    // Space background (screen-space fill before camera transform)
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#040814');
    bg.addColorStop(0.5, '#070d1f');
    bg.addColorStop(1, '#120718');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Apply Star Map camera pan/zoom transform
    const mapZ = this.mapCam.zoom || 1;
    g.save();
    g.translate(W / 2, H / 2);
    g.scale(mapZ, mapZ);
    g.translate(-this.mapCam.x, -this.mapCam.y);

    const westGlow = g.createRadialGradient(180, 290, 20, 180, 290, 270);
    westGlow.addColorStop(0, 'rgba(42, 130, 215, 0.20)');
    westGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = westGlow;
    g.fillRect(0, 0, W, H);

    const southGlow = g.createRadialGradient(540, 470, 20, 540, 470, 240);
    southGlow.addColorStop(0, 'rgba(215, 145, 38, 0.16)');
    southGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = southGlow;
    g.fillRect(0, 0, W, H);

    const eastGlow = g.createRadialGradient(840, 230, 20, 840, 230, 270);
    eastGlow.addColorStop(0, 'rgba(205, 38, 108, 0.22)');
    eastGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = eastGlow;
    g.fillRect(0, 0, W, H);

    // Soft faction territorial influence halos behind sectors
    for (const sec of Object.values(state.sectors)) {
      const pal = FACTION_COLORS[sec.owner] || FACTION_COLORS.neutral;
      const rad = sec.isCapital ? 96 : (sec.isFortress ? 82 : 68);
      const tg = g.createRadialGradient(sec.x, sec.y, 10, sec.x, sec.y, rad);
      tg.addColorStop(0, pal.glow.replace('0.45', '0.18').replace('0.35', '0.12'));
      tg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = tg;
      g.beginPath();
      g.arc(sec.x, sec.y, rad, 0, Math.PI * 2);
      g.fill();
    }

    for (const st of this.stars) {
      g.globalAlpha = st.a * (0.65 + 0.35 * Math.sin(pulseTime * 2.2 + st.x * 0.05));
      g.fillStyle = st.r > 1.2 ? '#fff0c8' : '#d7ecff';
      g.beginPath();
      g.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    // Region headers
    g.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillStyle = 'rgba(82, 214, 255, 0.45)';
    g.textAlign = 'left';
    g.fillText('EDEN COALITION CORE', 26, 26);
    g.fillStyle = 'rgba(245, 204, 108, 0.50)';
    g.textAlign = 'center';
    g.fillText('MAIN CORRIDOR (TITAN GATE)', 520, 26);
    g.fillText('SOUTHERN FLANK CORRIDOR (FREE BELT SYNDICATE)', 530, 602);
    g.fillStyle = 'rgba(255, 79, 134, 0.48)';
    g.textAlign = 'right';
    g.fillText('CHIMERA ARMADA EMPIRE', 974, 26);

    const selFleet = state.fleets.find((f) => f.id === this.selectedFleetId && f.faction === 'eden');
    const reachableNeighbors = selFleet && !selFleet.movedThisTurn
      ? new Set(getNeighbors(selFleet.sectorId))
      : new Set();

    // Draw Warp Lanes with animated flowing light-packets!
    for (const [aId, bId] of WARP_LANES) {
      const a = state.sectors[aId];
      const b = state.sectors[bId];
      if (!a || !b) continue;

      const isMain = MAIN_CORRIDOR_KEYS.has(laneKey(aId, bId)) || MAIN_CORRIDOR_KEYS.has(laneKey(bId, aId));
      const isFlank = FLANK_CORRIDOR_KEYS.has(laneKey(aId, bId)) || FLANK_CORRIDOR_KEYS.has(laneKey(bId, aId));
      const isReachable = selFleet && ((aId === selFleet.sectorId && reachableNeighbors.has(bId)) || (bId === selFleet.sectorId && reachableNeighbors.has(aId)));

      g.save();
      if (isReachable) {
        g.strokeStyle = 'rgba(104, 245, 190, 0.88)';
        g.lineWidth = 3.2;
        g.setLineDash([8, 5]);
        g.lineDashOffset = -pulseTime * 36;
      } else if (isMain) {
        g.strokeStyle = 'rgba(245, 204, 108, 0.56)';
        g.lineWidth = 2.8;
      } else if (isFlank) {
        g.strokeStyle = 'rgba(240, 168, 56, 0.44)';
        g.lineWidth = 2.0;
        g.setLineDash([6, 4]);
      } else {
        g.strokeStyle = 'rgba(120, 170, 230, 0.30)';
        g.lineWidth = 1.6;
      }
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.setLineDash([]);

      // Flowing supply/invasion pulse dot traveling along corridor
      const speed = isMain ? 0.34 : 0.22;
      const u = (pulseTime * speed + ((aId.length * 13 + bId.length * 7) % 100) / 100) % 1;
      const px = a.x + (b.x - a.x) * u;
      const py = a.y + (b.y - a.y) * u;
      g.fillStyle = isMain ? 'rgba(255, 232, 160, 0.85)' : (isFlank ? 'rgba(240, 168, 56, 0.72)' : 'rgba(82, 214, 255, 0.55)');
      g.beginPath();
      g.arc(px, py, isMain ? 2.4 : 1.7, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    const pendingSectorIds = new Set(state.pendingBattles.map((b) => b.sectorId));

    // Draw Sectors
    for (const sec of Object.values(state.sectors)) {
      const pal = FACTION_COLORS[sec.owner] || FACTION_COLORS.neutral;
      const isSel = sec.id === this.selectedSectorId;
      const isReach = reachableNeighbors.has(sec.id);
      const isPending = pendingSectorIds.has(sec.id);
      const r = sec.isCapital || sec.isFortress ? 20 : 15;

      g.save();
      // Pending battle pulse
      if (isPending) {
        const pr = r + 10 + Math.sin(pulseTime * 5) * 4;
        g.strokeStyle = 'rgba(255, 108, 72, 0.92)';
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(sec.x, sec.y, pr, 0, Math.PI * 2);
        g.stroke();
      }

      // Reachable march ring
      if (isReach) {
        g.strokeStyle = 'rgba(76, 230, 158, 0.90)';
        g.lineWidth = 2.4;
        g.setLineDash([4, 3]);
        g.beginPath();
        g.arc(sec.x, sec.y, r + 9, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }

      // Recon halo
      if (sec.reconTurns > 0) {
        g.strokeStyle = 'rgba(120, 245, 255, 0.6)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(sec.x, sec.y, r + 6, 0, Math.PI * 2);
        g.stroke();
      }

      // Selection ring
      if (isSel) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(sec.x, sec.y, r + 5, 0, Math.PI * 2);
        g.stroke();
      }

      // Rotating orbital ring around capitals & high-level shipyards
      if (sec.isCapital || sec.shipyardLevel >= 2) {
        g.save();
        g.translate(sec.x, sec.y);
        g.rotate(pulseTime * (sec.isCapital ? 0.45 : -0.35));
        g.strokeStyle = pal.stroke;
        g.globalAlpha = 0.35;
        g.lineWidth = 1.4;
        g.setLineDash([6, 6]);
        g.beginPath();
        g.arc(0, 0, r + 6.5, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      // Fortress Iserlohn outer counter-rotating golden ring
      if (sec.isFortress) {
        g.save();
        g.translate(sec.x, sec.y);
        g.rotate(-pulseTime * 0.6);
        g.strokeStyle = '#f5cc6c';
        g.lineWidth = 2.6;
        g.setLineDash([12, 5]);
        g.beginPath();
        g.arc(0, 0, r + 5.5, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      // Core node — special animated greening Blue Marble globe for Rebuilding Planet Earth!
      if (sec.isEarth) {
        const ep = (state.earthRebuild?.progress || 0) / 100;
        const eg = g.createRadialGradient(sec.x - 5, sec.y - 5, 2, sec.x, sec.y, r + 2);
        eg.addColorStop(0, '#4bbcff');
        eg.addColorStop(0.65, '#1b6aa8');
        eg.addColorStop(1, '#092447');
        g.fillStyle = eg;
        g.strokeStyle = ep >= 0.5 ? '#6ef5a4' : '#78d8ff';
        g.lineWidth = 2.6;
        g.beginPath(); g.arc(sec.x, sec.y, r + 2, 0, Math.PI * 2); g.fill(); g.stroke();
        // Expanding rotating green landmass patches proportional to rebuild progress
        g.save();
        g.beginPath(); g.arc(sec.x, sec.y, r + 1, 0, Math.PI * 2); g.clip();
        g.fillStyle = ep >= 0.25 ? '#4ce68a' : '#857852';
        const shift = ((pulseTime * 8) % 36) - 18;
        g.beginPath(); g.ellipse(sec.x + shift * 0.5, sec.y - 4, 4 + ep * 9, 3 + ep * 5, 0.3, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(sec.x - shift * 0.4 + 6, sec.y + 6, 3 + ep * 7, 2.5 + ep * 4, -0.4, 0, Math.PI * 2); g.fill();
        g.restore();
      } else {
        g.fillStyle = pal.fill;
        g.strokeStyle = pal.stroke;
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(sec.x, sec.y, r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }

      // Capital crown or Fortress star inside node
      g.fillStyle = '#fff5d0';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (sec.isEarth) {
        // Already rendered as animated Earth globe
      } else if (sec.isCapital) {
        g.font = '700 13px sans-serif';
        g.fillText('♛', sec.x, sec.y + 0.5);
      } else if (sec.isFortress) {
        g.font = '700 12px sans-serif';
        g.fillText('⬡', sec.x, sec.y + 0.5);
      } else if (sec.shipyardLevel >= 2) {
        g.font = '700 9px ui-monospace, monospace';
        g.fillText(`S${sec.shipyardLevel}`, sec.x, sec.y + 0.5);
      }

      // Occupied Human World badge
      if (sec.hasCapturedHumans && sec.owner === 'chimera') {
        g.fillStyle = '#ff72a6';
        g.strokeStyle = '#2b091a';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(sec.x + r - 1, sec.y - r + 1, 6.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff';
        g.font = '700 8px sans-serif';
        g.fillText('!', sec.x + r - 1, sec.y - r + 1.5);
      }

      // Sector name label
      g.textBaseline = 'alphabetic';
      g.font = isSel ? '700 11.5px Inter, sans-serif' : '600 10.5px Inter, sans-serif';
      const labelY = sec.y + r + 15;
      g.fillStyle = 'rgba(4, 8, 18, 0.85)';
      const w = g.measureText(sec.name).width + 8;
      g.fillRect(sec.x - w / 2, labelY - 10, w, 13);
      g.fillStyle = isSel ? '#ffffff' : '#d8e8ff';
      g.fillText(sec.name, sec.x, labelY);

      // Detailed Strategic Sector Intel Pill when zoomed in (>= 1.4×)
      if (mapZ >= 1.4) {
        const divCount = state.fleets
          .filter((fl) => fl.sectorId === sec.id)
          .reduce((sum, fl) => sum + (fl.divisions?.length || 0), 0);
        const intelParts = [`SY${sec.shipyardLevel}`, `+${sec.creditsYield}Cr`, `+${sec.mineralsYield}M`, `+${sec.agriYield}F`];
        if (divCount > 0) intelParts.push(`⚔${divCount}`);
        if (sec.isEarth) intelParts.push(`🌍${state.earthRebuild?.progress || 0}%`);
        const intelText = intelParts.join(' · ');
        g.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        const iw = g.measureText(intelText).width + 8;
        const iy = labelY + 11;
        g.fillStyle = 'rgba(7, 15, 32, 0.92)';
        g.strokeStyle = pal.stroke;
        g.lineWidth = 0.8;
        g.fillRect(sec.x - iw / 2, iy - 7.5, iw, 10.5);
        g.strokeRect(sec.x - iw / 2, iy - 7.5, iw, 10.5);
        g.fillStyle = '#e5f2ff';
        g.fillText(intelText, sec.x, iy + 0.5);
      }
      g.restore();
    }

    // Draw Fleet Tokens with Admiral Portraits & Ship Counts
    const fleetPositions = this.computeFleetTokenPositions(state);
    for (const { fleet, x, y } of fleetPositions) {
      const pal = FACTION_COLORS[fleet.faction] || FACTION_COLORS.neutral;
      const isSelectedFleet = fleet.id === this.selectedFleetId;
      const adm = fleet.faction === 'eden'
        ? state.officers[fleet.admiralId]
        : (fleet.faction === 'chimera' ? state.chimeraAdmirals[fleet.admiralId] : state.syndicateAdmirals[fleet.admiralId]);

      const sec = state.sectors[fleet.sectorId];
      const showDetail = fleet.faction === 'eden' || (sec && sec.reconTurns > 0) || fleet.faction === 'syndicate' || fleet.faction === 'chimera';
      const portraitKey = adm?.portrait || (fleet.faction === 'eden' ? 'proc_cic_male' : (fleet.faction === 'syndicate' ? 'moraine' : 'proc_kraven'));
      const img = this.getPortraitImg(portraitKey);

      g.save();
      if (isSelectedFleet) {
        g.strokeStyle = '#f5cc6c';
        g.lineWidth = 2.6;
        g.beginPath();
        g.arc(x, y, 16, 0, Math.PI * 2);
        g.stroke();
      }

      g.fillStyle = '#091224';
      g.strokeStyle = pal.stroke;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 13, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      if (showDetail && img && img.complete && img.naturalWidth > 0) {
        g.save();
        g.beginPath();
        g.arc(x, y, 11.5, 0, Math.PI * 2);
        g.clip();
        g.drawImage(img, x - 11.5, y - 11.5, 23, 23);
        g.restore();
      }

      // Division / Ship count pill
      const countText = String(fleet.divisions.length);
      g.fillStyle = fleet.movedThisTurn && fleet.faction === 'eden' ? '#586e8a' : pal.stroke;
      g.beginPath();
      g.arc(x + 10, y + 9, 6.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#040814';
      g.font = '800 8.5px ui-monospace, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(countText, x + 10, y + 9.5);
      g.restore();
    }

    // Pop Star Map camera transform
    g.restore();
  }

  renderFooterSummary(state) {
    const el = this.ui.campMapFooter;
    if (!el) return;
    const sec = state.sectors[this.selectedSectorId];
    const selFleet = state.fleets.find((f) => f.id === this.selectedFleetId && f.faction === 'eden');
    const secFleets = state.fleets.filter((f) => f.sectorId === sec?.id);
    const edenCount = Object.values(state.sectors).filter((s) => s.owner === 'eden').length;
    const chiCount = Object.values(state.sectors).filter((s) => s.owner === 'chimera').length;
    const synCount = Object.values(state.sectors).filter((s) => s.owner === 'syndicate').length;

    el.innerHTML = `
      <span>Sector: <strong>${escapeHtml(sec?.name || '')}</strong> (${escapeHtml((FACTION_COLORS[sec?.owner]?.label) || sec?.owner)}) · Fleets here: <strong>${secFleets.length}</strong></span>
      <span>Control — Eden: <strong class="eden-text">${edenCount}</strong> · Chimera: <strong class="chimera-text">${chiCount}</strong> · Syndicate: <strong class="syn-text">${synCount}</strong></span>
      <span>${selFleet ? `Selected: <strong>${escapeHtml(selFleet.callsign)}</strong> (${selFleet.movedThisTurn ? 'Moved' : 'Ready to March'})` : 'No Eden fleet selected'}</span>
    `;
  }

  renderActiveTab(state) {
    const tabs = this.ui.campDeckTabs.querySelectorAll('.camp-tab');
    tabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === this.activeTab));

    const container = this.ui.campTabContent;
    if (this.activeTab === 'ops') this.renderOpsTab(state, container);
    else if (this.activeTab === 'officers') this.renderOfficersTab(state, container);
    else if (this.activeTab === 'tech') this.renderTechTab(state, container);
    else if (this.activeTab === 'diplo') this.renderDiploTab(state, container);
    else this.renderLogTab(state, container);
  }

  renderOpsTab(state, container) {
    const sec = state.sectors[this.selectedSectorId];
    const edenFleets = state.fleets.filter((f) => f.faction === 'eden');
    const secEdenFleets = edenFleets.filter((f) => f.sectorId === sec.id);
    const secHostiles = state.fleets.filter((f) => f.sectorId === sec.id && f.faction !== 'eden');
    const isEdenOwned = sec.owner === 'eden';
    const neighbors = getNeighbors(sec.id);

    // Prune stale UI selection state against current campaign state
    const reserveIdSet = new Set((state.reserveDivisions || []).map((d) => d.id));
    for (const id of Array.from(this.selectedReserveIds)) {
      if (!reserveIdSet.has(id)) this.selectedReserveIds.delete(id);
    }
    const eligibleBuildFleets = edenFleets.filter((f) => f.divisions.length < 6);
    if (this.buildTargetFleetId && !eligibleBuildFleets.some((f) => f.id === this.buildTargetFleetId)) {
      this.buildTargetFleetId = '';
    }
    const availableAdmirals = Object.values(state.officers).filter((o) => !o.isResearcher);
    const eligibleNewFleetAdmirals = availableAdmirals.filter((o) => {
      const rInfo = getRankInfo(o.rankId || o.rank);
      return (o.assignedFleetIds || []).length < rInfo.maxFleets;
    });
    if (this.newFleetAdmiralId && !eligibleNewFleetAdmirals.some((o) => o.id === this.newFleetAdmiralId)) {
      this.newFleetAdmiralId = '';
    }

    const pendingHere = state.pendingBattles.find((b) => b.sectorId === sec.id) || state.pendingBattles[0] || null;

    // Pending Battle Banner inside Ops tab
    let pendingHtml = '';
    if (state.pendingBattles.length > 0) {
      pendingHtml = `
        <div class="camp-card alert-card">
          <div class="card-title">⚔ Pending Tactical Battles (${state.pendingBattles.length})</div>
          ${state.pendingBattles.map((b) => `
            <div class="pending-row">
              <div>
                <strong>${escapeHtml(b.sectorName)}</strong>
                <small>vs ${b.enemyFaction === 'syndicate' ? 'Free Belt Syndicate' : 'Chimera Armada'}${b.isFortress ? ' · FORTRESS' : ''}</small>
              </div>
              <button class="primary-btn compact-btn" data-engage-battle="${escapeHtml(b.id)}">Engage</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    // Selected Sector Info + Colony Infrastructure Upgrades
    const renderPips = (lv, max) => `<span class="upg-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span>`;
    const infraHtml = isEdenOwned
      ? `
        <div class="upgrade-grid" id="sectorUpgradesGrid">
          ${Object.values(COLONY_UPGRADES).map((spec) => {
            const cur = spec.id === 'shipyard' ? sec.shipyardLevel : (sec.upgrades?.[spec.id] || 0);
            const cost = getSectorUpgradeCost(state, sec.id, spec.id);
            const can = cost && state.credits >= cost.credits && state.minerals >= cost.minerals;
            return `
              <div class="upg-tile">
                <div class="upg-tile-head">
                  <img class="upg-thumb" src="${getUpgradeArtUrl(`col_${spec.id}`)}" alt="">
                  <div class="upg-tile-top"><span>${escapeHtml(spec.name)}</span>${renderPips(cur, spec.maxLevel)}</div>
                </div>
                <div class="upg-desc">${escapeHtml(spec.desc)}</div>
                <button class="mini-btn" data-upgrade-sector="${escapeHtml(spec.id)}" ${can ? '' : 'disabled'}>
                  ${cost ? `Lv.${cost.nextLevel} (${cost.credits} Cr, ${cost.minerals} Min)` : 'MAX LEVEL'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `
      : '';

    const earthCardHtml = sec.isEarth
      ? (() => {
        const pct = state.earthRebuild?.progress || 0;
        const st = getEarthStageInfo(pct);
        return `
          <div class="camp-card earth-card">
            <img class="earth-card-banner" src="${getBiomeBackdropUrl('rebuilding_earth', st.stage)}" alt="Planet Earth — ${escapeHtml(st.name)}">
            <div class="card-head">
              <div class="card-title">🌍 Planet Earth Reclamation (${pct}%)</div>
              <span class="rank-pill">${escapeHtml(st.name)}</span>
            </div>
            <div class="exp-progress"><i style="width:${pct}%"></i></div>
            <div class="card-sub">${escapeHtml(st.desc)}</div>
            <div class="btn-wrap-row" style="margin-top:6px;">
              ${EARTH_PROJECTS.map((p) => {
                const done = (state.earthRebuild?.projectsDone || []).includes(p.id);
                return `<button class="mini-btn" data-rebuild-earth="${escapeHtml(p.id)}" ${done ? 'disabled' : ''}>${done ? '✓ ' : ''}${escapeHtml(p.name)}</button>`;
              }).join('')}
            </div>
          </div>
        `;
      })()
      : '';

    const sectorHtml = `
      <div class="camp-card">
        <div class="card-head">
          <div>
            <div class="card-title">${escapeHtml(sec.name)}</div>
            <div class="card-sub">${escapeHtml(sec.desc)}</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="mini-btn active-pill" id="btnVisitSector" title="Enter Animated Walkable RPG / Farm / Exploration Hub">✦ Visit / Explore</button>
            <span class="owner-pill owner-${escapeHtml(sec.owner)}">${escapeHtml(sec.owner.toUpperCase())}</span>
          </div>
        </div>
        <div class="sector-stats-row">
          <span>Shipyard Lv.<strong>${sec.shipyardLevel}</strong></span>
          <span>Credits <strong>+${sec.creditsYield}</strong></span>
          <span>Minerals <strong>+${sec.mineralsYield}</strong></span>
          <span>Agri <strong>+${sec.agriYield}</strong></span>
          <span>Fort <strong>${(sec.fortification || 1).toFixed(2)}×</strong></span>
        </div>
        ${sec.isFortress ? '<div class="tag-warn">⬡ Iserlohn Chokepoint Fortress (1.45× Defender Armor Aura)</div>' : ''}
        ${sec.hasCapturedHumans && sec.owner === 'chimera' ? '<div class="tag-danger">! Occupied Human World — Fuels Chimera Defection Temptations</div>' : ''}
        ${infraHtml}
        ${secHostiles.length > 0 ? `
          <div class="hostile-list">
            <small>Detected Hostile Fleets (${sec.reconTurns > 0 ? 'RECON ACTIVE' : 'SENSOR ESTIMATE'}):</small>
            ${secHostiles.map((hf) => {
              const adm = hf.faction === 'chimera' ? state.chimeraAdmirals[hf.admiralId] : state.syndicateAdmirals[hf.admiralId];
              return `<div class="mini-row">${escapeHtml(hf.callsign)} · ${escapeHtml(adm?.name || 'Unknown')} · ${sec.reconTurns > 0 ? `${hf.divisions.length} divs (Pwr ${computeFleetPower(hf)})` : `${hf.divisions.length} divs`}</div>`;
            }).join('')}
          </div>` : ''}
      </div>
    `;

    // Fleet Doctrine Refits (Mk 0 -> Mk III permanent upgrades)
    const fleetRefitsHtml = `
      <div class="camp-card" id="fleetRefitsCard">
        <div class="card-head">
          <div class="card-title">Fleet Doctrine Refits (Mk I–III)</div>
          <span class="rank-pill">GLOBAL</span>
        </div>
        <div class="upgrade-grid">
          ${Object.values(FLEET_UPGRADES).map((spec) => {
            const cur = state.fleetUpgrades?.[spec.id] || 0;
            const cost = getFleetUpgradeCost(state, spec.id);
            const can = cost && state.credits >= cost.credits && state.minerals >= cost.minerals;
            return `
              <div class="upg-tile">
                <div class="upg-tile-head">
                  <img class="upg-thumb" src="${getUpgradeArtUrl(`upg_${spec.id}`)}" alt="">
                  <div class="upg-tile-top"><span>${escapeHtml(spec.name)}</span>${renderPips(cur, spec.maxLevel)}</div>
                </div>
                <div class="upg-desc">${escapeHtml(spec.desc)}</div>
                <button class="mini-btn" data-upgrade-doctrine="${escapeHtml(spec.id)}" ${can ? '' : 'disabled'}>
                  ${cost ? `Mk ${cost.nextLevel} (${cost.credits} Cr, ${cost.minerals} Min)` : 'MAX MK III'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    // Fleet List & Management
    const fleetCardsHtml = edenFleets.map((f) => {
      const adm = state.officers[f.admiralId];
      const fNeighbors = getNeighbors(f.sectorId);
      const isSelected = f.id === this.selectedFleetId;
      return `
        <div class="camp-card fleet-card ${isSelected ? 'selected' : ''}" data-fleet-card="${escapeHtml(f.id)}">
          <div class="card-head">
            <div>
              <div class="card-title">${escapeHtml(f.callsign)}</div>
              <div class="card-sub">At <strong>${escapeHtml(state.sectors[f.sectorId]?.name)}</strong> · ${f.divisions.length}/6 Divs · Morale ${Math.round(f.morale)}% · Supply ${Math.round(f.supply)}%</div>
            </div>
            <div class="fleet-card-btns">
              <button class="mini-btn" data-select-fleet="${escapeHtml(f.id)}">${isSelected ? 'Selected' : 'Select'}</button>
              <button class="mini-btn danger-btn" data-disband-fleet="${escapeHtml(f.id)}" title="Return divisions to Reserve">Disband</button>
            </div>
          </div>

          <div class="inline-form-row">
            <label>Admiral:
              <select data-assign-admiral="${escapeHtml(f.id)}">
                <option value="">— Unassigned —</option>
                ${availableAdmirals.map((o) => {
                  const rInfo = getRankInfo(o.rankId || o.rank);
                  const assignedCount = (o.assignedFleetIds || []).length;
                  const atCap = assignedCount >= rInfo.maxFleets && f.admiralId !== o.id;
                  return `<option value="${escapeHtml(o.id)}" ${f.admiralId === o.id ? 'selected' : ''} ${atCap ? 'disabled' : ''}>${escapeHtml(o.name)} (${rInfo.name} ${assignedCount}/${rInfo.maxFleets})</option>`;
                }).join('')}
              </select>
            </label>
          </div>

          <div class="march-row">
            <span>March:</span>
            ${f.movedThisTurn
              ? '<small class="muted-txt">Moved this turn</small>'
              : fNeighbors.map((nid) => `<button class="mini-btn march-btn" data-move-fleet="${escapeHtml(f.id)}" data-dest-sector="${escapeHtml(nid)}">→ ${escapeHtml(state.sectors[nid]?.name)}</button>`).join('')}
          </div>

          <div class="fleet-divs-list">
            ${f.divisions.map((d) => {
              const st = SHIP_TYPES[d.typeId];
              const isCombatCarrier = (st?.class === 'carrier' || st?.class === 'flagship' || (st?.hangarSlots || 0) > 0) && (st?.airWingPower || 0) > 0;
              const canAce = st && (st.canEquipAce || st.class === 'carrier') && st.id !== 'hephaestus';
              const recruitedAcesSet = new Set(state.recruitedAces || []);
              const aceOpts = Object.values(ACE_PROFILES).filter(
                (ap) => !ap.isGeneric && (state.officers[ap.id] || recruitedAcesSet.has(ap.id)),
              );
              const genericPilots = Array.isArray(state.genericPilots) ? state.genericPilots : [];
              const hangarSlots = st?.hangarSlots || 0;
              const embarked = Array.isArray(d.embarkedWings) ? d.embarkedWings : [];
              const reserveWingCounts = countReserveWings(state.reserveWings || []);
              const wingTypes = getFighterWingTypes();
              const defaultWing = this.wingSelectionByDiv.get(d.id)
                || wingTypes.find((wt) => (reserveWingCounts[wt.id] || 0) > 0)?.id
                || wingTypes[0]?.id
                || 'mars_kai';
              const hangarHtml = hangarSlots > 0
                ? `
                  <div class="hangar-bay-box" data-hangar-div="${escapeHtml(d.id)}">
                    <div class="hangar-bay-head">
                      <span>✈ Hangar Bays <strong>${embarked.length}/${hangarSlots}</strong></span>
                      <span class="hangar-res-count">Reserve Wings: <strong>${(state.reserveWings || []).length}</strong></span>
                    </div>
                    <div class="hangar-slots-row">
                      ${Array.from({ length: hangarSlots }, (_, slotIdx) => {
                        const wid = embarked[slotIdx];
                        if (!wid) {
                          return '<span class="hangar-slot empty">+ Empty Bay</span>';
                        }
                        const wst = SHIP_TYPES[wid];
                        return `
                          <button class="hangar-slot filled" data-unload-wing="${escapeHtml(f.id)}" data-div-id="${escapeHtml(d.id)}" data-wing-idx="${slotIdx}" title="Unload ${escapeHtml(wst?.name || wid)} to Reserve Wings">
                            <img src="${getShipCardArtUrl(wid)}" alt="" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(wst?.artKey)}'">
                            <span>${escapeHtml(wst?.name || wid)}</span>
                            <b>×</b>
                          </button>
                        `;
                      }).join('')}
                    </div>
                    ${embarked.length < hangarSlots ? `
                      <div class="hangar-load-row">
                        <select data-load-wing-select="${escapeHtml(d.id)}">
                          ${wingTypes.map((wt) => {
                            const inRes = reserveWingCounts[wt.id] || 0;
                            const techOk = !wt.reqTech || state.research.unlocked.includes(wt.reqTech);
                            const maxEdenSy = Math.max(0, ...Object.values(state.sectors).filter((s) => s.owner === 'eden').map((s) => s.shipyardLevel || 1));
                            const yardOk = maxEdenSy >= (wt.reqShipyard || 1);
                            const tag = inRes > 0
                              ? `IN RESERVE (${inRes}) · FREE`
                              : (!techOk ? `Locked: ${TECH_MAP[wt.reqTech]?.name || wt.reqTech}` : (!yardOk ? `SY Lv.${wt.reqShipyard}` : `${wt.cost.credits}Cr/${wt.cost.minerals}Min`));
                            const canPick = inRes > 0 || (techOk && yardOk);
                            return `<option value="${escapeHtml(wt.id)}" ${wt.id === defaultWing ? 'selected' : ''} ${canPick ? '' : 'disabled'}>${escapeHtml(wt.name)} — ${escapeHtml(tag)}</option>`;
                          }).join('')}
                        </select>
                        <button class="mini-btn hangar-load-btn" data-load-wing-btn="${escapeHtml(f.id)}" data-div-id="${escapeHtml(d.id)}">+ Load Wing</button>
                      </div>
                    ` : ''}
                  </div>
                `
                : '';

              return `
                <div class="div-row-wrap">
                  <div class="div-row">
                    <div class="div-row-info">
                      <strong>
                        <img class="div-row-art" src="${getShipCardArtUrl(d.typeId)}" alt="" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(st?.artKey)}'">
                        ${escapeHtml(st?.name || d.typeId)}
                        ${st?.unique ? '<span class="unique-mini-star" title="Unique Flagship">★</span>' : ''}
                      </strong>
                      <small>HP ${Math.round(d.hp)}/${Math.round(d.maxHp)}${hangarSlots > 0 ? ` · ${embarked.length}/${hangarSlots} Wings` : ''}</small>
                    </div>
                    <div class="div-row-controls">
                      <button class="mini-btn dossier-mini-btn" data-inspect-dossier="${escapeHtml(d.typeId)}" title="Open Full Dossier">📖</button>
                      ${isCombatCarrier ? `
                        <button class="mini-btn" data-toggle-pilot="${escapeHtml(f.id)}" data-div-id="${escapeHtml(d.id)}" title="Toggle Human vs AI Carrier Air Wing">
                          ${d.pilotMode === 'ai' ? 'AI Wing (50%)' : 'Human Pilots'}
                        </button>` : ''}
                      ${canAce ? `
                        <select data-assign-ace="${escapeHtml(f.id)}" data-div-id="${escapeHtml(d.id)}" title="Assign Unique Fighter Ace or Generic Pilot">
                          <option value="">No Ace / Pilot</option>
                          ${aceOpts.map((ap) => `<option value="${escapeHtml(ap.id)}" ${d.equippedAceId === ap.id ? 'selected' : ''}>★ Ace: ${escapeHtml(ap.name)} (+${Math.round((ap.aceBonus || 0.16) * 100)}%)</option>`).join('')}
                          ${genericPilots.map((gp) => `<option value="${escapeHtml(gp.id)}" ${d.equippedAceId === gp.id ? 'selected' : ''}>Gen: ${escapeHtml(gp.name)} (+${Math.round((GENERIC_ACE_PROFILE?.aceBonus || 0.05) * 100)}%)</option>`).join('')}
                        </select>` : ''}
                      ${f.divisions.length > 1 ? `<button class="mini-btn" data-to-reserve="${escapeHtml(f.id)}" data-div-id="${escapeHtml(d.id)}" title="Move division to Reserve">→ Res</button>` : ''}
                    </div>
                  </div>
                  ${hangarHtml}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    // Reserve Divisions, Reserve Wings & Commission New Fleet
    const reserveWingCounts = countReserveWings(state.reserveWings || []);
    const reserveWingEntries = Object.entries(reserveWingCounts);
    const reserveWingsHtml = reserveWingEntries.length > 0
      ? `
        <div class="reserve-wings-strip" id="reserveWingsPool">
          <span class="rw-label">Reserve Air-Wings (${(state.reserveWings || []).length}):</span>
          ${reserveWingEntries.map(([wid, cnt]) => `
            <span class="rw-chip" data-inspect-dossier="${escapeHtml(wid)}" title="Load free into any Carrier Hangar Bay">
              ✈ ${escapeHtml(SHIP_TYPES[wid]?.name || wid)} ×${cnt}
            </span>
          `).join('')}
        </div>
      `
      : `<div class="reserve-wings-strip muted-txt" id="reserveWingsPool">Reserve Air-Wings: 0 (Unload from any Carrier Hangar Bay or build Fighters/HUs)</div>`;

    const reserveHtml = `
      <div class="camp-card" id="campReserveCard">
        <div class="card-title">Reserve Divisions (${state.reserveDivisions.length}) &amp; Commission Fleet</div>
        ${reserveWingsHtml}
        ${state.reserveDivisions.length === 0
          ? '<div class="muted-txt">No divisions in reserve. Build ships below or disband/detach from a fleet.</div>'
          : `
            <div id="campReserveList" class="reserve-list">
              ${state.reserveDivisions.map((d) => {
                const st = SHIP_TYPES[d.typeId];
                const checked = this.selectedReserveIds.has(d.id);
                return `
                  <div class="reserve-row">
                    <label class="chk-lbl">
                      <input type="checkbox" data-res-chk="${escapeHtml(d.id)}" ${checked ? 'checked' : ''}>
                      <span>${escapeHtml(st?.name || d.typeId)}</span>
                    </label>
                    <div class="res-assign-wrap">
                      ${edenFleets.filter((f) => f.divisions.length < 6).slice(0, 3).map((f) => `
                        <button class="mini-btn" data-assign-res-to="${escapeHtml(f.id)}" data-div-id="${escapeHtml(d.id)}">+ ${escapeHtml(f.callsign.split(' ')[0])}</button>
                      `).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="commission-box">
              <select id="newFleetAdmiralSelect">
                <option value="">Admiral (Optional)</option>
                ${availableAdmirals.map((o) => {
                  const rInfo = getRankInfo(o.rankId || o.rank);
                  const assignedCount = (o.assignedFleetIds || []).length;
                  const atCap = assignedCount >= rInfo.maxFleets;
                  return `<option value="${escapeHtml(o.id)}" ${this.newFleetAdmiralId === o.id ? 'selected' : ''} ${atCap ? 'disabled' : ''}>${escapeHtml(o.name)} (${assignedCount}/${rInfo.maxFleets})</option>`;
                }).join('')}
              </select>
              <select id="newFleetFormationSelect">
                ${FORMATION_ORDER.map((fid) => `<option value="${fid}" ${this.newFleetFormation === fid ? 'selected' : ''}>${FORMATIONS[fid].name}</option>`).join('')}
              </select>
              <button id="btnCreateFleet" class="primary-btn compact-btn">Commission Fleet (${this.selectedReserveIds.size}/6)</button>
            </div>
          `}
      </div>
    `;

    // Crew Recruitment & Pilot Training
    const trainingHtml = `
      <div class="camp-card" id="campTrainingCard">
        <div class="card-title">Crew Recruitment &amp; Carrier Pilot Training</div>
        <div class="card-sub">Crew Pool: <strong>${state.crewPool}</strong> · Carrier Pilot Training: <strong>${state.pilotTraining}%</strong></div>
        <div class="btn-wrap-row">
          <button id="btnRecruitCrew40" class="mini-btn">Recruit +40 Crew (60 Cr, 20 Food)</button>
          <button id="btnTrainPilots1" class="mini-btn">Drill Pilots (45 Cr)</button>
          <button id="btnTrainPilots2" class="mini-btn">Intensive Flight Sim (90 Cr)</button>
        </div>
      </div>
    `;

    // Shipbuilding in Selected Sector (with Class Filter Tabs, Big Drydock Inspector & Unique Flagships tab)
    const shipyardList = getShipyardShipsForFilter(this.shipyardClassFilter);
    if (shipyardList.length > 0 && !shipyardList.some((s) => s.id === this.previewShipId)) {
      this.previewShipId = shipyardList[0].id;
    }

    const filterTabsHtml = SHIPYARD_FILTER_ORDER.map((fid) => {
      const lbl = fid === 'all' ? 'All Buildable'
        : (fid === 'flagship' ? 'Flagships'
          : (SHIP_CLASS_META[fid]?.label || fid));
      const cnt = getShipyardShipsForFilter(fid).length;
      return `<button class="sy-filter-tab ${this.shipyardClassFilter === fid ? 'active' : ''}" data-sy-filter="${fid}">${escapeHtml(lbl)} <small>${cnt}</small></button>`;
    }).join('');

    const isFlagshipActive = (sid) => state.fleets.some((fl) => fl.divisions.some((d) => d.typeId === sid))
      || (state.reserveDivisions || []).some((d) => d.typeId === sid);

    const shipCardsHtml = shipyardList.map((st) => {
      const sid = st.id;
      const thumb = getShipCardArtUrl(sid);
      const fallbackThumb = getShipPreviewDataUrl(st.artKey);

      if (st.unique || st.class === 'flagship') {
        const admId = st.uniqueAdmiralId;
        const admLabel = state.officers?.[admId]?.name || FLAGSHIP_ADMIRAL_LABELS[admId] || admId || 'Unique Admiral';
        const isEdenAdm = admId === 'player' || Boolean(state.officers?.[admId]);
        const isEnemyAdm = admId === 'vespera' || admId === 'moraine';
        const activeInCampaign = isFlagshipActive(sid);
        const canCommission = isEdenAdm && !activeInCampaign;
        const eligibleFleet = edenFleets.find((fl) => fl.id === this.buildTargetFleetId && fl.divisions.length < 6)
          || edenFleets.find((fl) => fl.id === this.selectedFleetId && fl.divisions.length < 6)
          || edenFleets.find((fl) => fl.divisions.length < 6);
        const targetFleetId = eligibleFleet?.id || 'reserve';
        const statusText = activeInCampaign
          ? (isEnemyAdm ? 'HOSTILE FLAGSHIP' : 'COMMISSIONED (MAX 1)')
          : (isEdenAdm ? `READY · ${admLabel}` : (isEnemyAdm ? `ENEMY · ${admLabel}` : `UNLOCK ${admLabel}`));

        return `
          <div class="ship-build-row flagship-row ${canCommission ? '' : 'locked'}" data-ship-row="${escapeHtml(sid)}">
            <img class="ship-thumb ship-thumb-art" src="${thumb}" alt="${escapeHtml(st.name)}" onerror="this.onerror=null;this.src='${fallbackThumb}'">
            <div class="ship-build-info">
              <div class="sb-top">
                <strong>${escapeHtml(st.name)}</strong>
                <span class="unique-gold-pill">★ UNIQUE</span>
                ${(st.hangarSlots || 0) > 0 ? `<span class="class-tag">${st.hangarSlots}✈</span>` : ''}
              </div>
              <div class="sb-cost">${escapeHtml(admLabel)} · HP ${st.hp} · SHD ${st.shield || 0} · ATK ${st.atk}</div>
              <div class="${canCommission ? 'sb-ready' : 'sb-lock'}">${escapeHtml(statusText)}</div>
            </div>
            <div class="sb-actions">
              <button class="mini-btn dossier-mini-btn" data-inspect-dossier="${escapeHtml(sid)}" title="Open Full Dossier">📖</button>
              <button class="mini-btn commission-btn" data-commission-flagship="${escapeHtml(admId || '')}" data-target-fleet="${escapeHtml(targetFleetId)}" ${canCommission ? '' : 'disabled'}>
                ${activeInCampaign ? 'Fielded' : 'Commission'}
              </button>
            </div>
          </div>
        `;
      }

      const techOk = !st.reqTech || state.research.unlocked.includes(st.reqTech);
      const yardOk = isEdenOwned && sec.shipyardLevel >= (st.reqShipyard || 1);
      const resOk = state.credits >= st.cost.credits && state.minerals >= st.cost.minerals && state.crewPool >= st.cost.crew;
      const canBuild = techOk && yardOk && resOk;
      let lockReason = '';
      if (!isEdenOwned) lockReason = 'Select Eden sector';
      else if (!yardOk) lockReason = `Needs Shipyard Lv.${st.reqShipyard}`;
      else if (!techOk) lockReason = `Needs ${TECH_MAP[st.reqTech]?.name || st.reqTech}`;
      else if (!resOk) lockReason = 'Low Cr/Min/Crew';

      return `
        <div class="ship-build-row ${canBuild ? '' : 'locked'}" data-ship-row="${escapeHtml(sid)}">
          <img class="ship-thumb ship-thumb-art" src="${thumb}" alt="${escapeHtml(st.name)}" onerror="this.onerror=null;this.src='${fallbackThumb}'">
          <div class="ship-build-info">
            <div class="sb-top">
              <strong>${escapeHtml(st.name)}</strong>
              <span class="class-tag">${escapeHtml(st.class.toUpperCase())}</span>
              ${(st.hangarSlots || 0) > 0 ? `<span class="class-tag hangar-tag">${st.hangarSlots}✈</span>` : ''}
            </div>
            <div class="sb-cost">${st.cost.credits} Cr · ${st.cost.minerals} Min · ${st.cost.crew} Crew</div>
            ${lockReason ? `<div class="sb-lock">${escapeHtml(lockReason)}</div>` : ''}
          </div>
          <div class="sb-actions">
            <button class="mini-btn dossier-mini-btn" data-inspect-dossier="${escapeHtml(sid)}" title="Open Full Dossier">📖</button>
            <button class="mini-btn" data-build-ship="${escapeHtml(sid)}" ${canBuild ? '' : 'disabled'}>Build</button>
          </div>
        </div>
      `;
    }).join('');

    const previewShip = SHIP_TYPES[this.previewShipId] || shipyardList[0] || SHIP_TYPES.azoras;
    const previewArmament = Array.isArray(previewShip.armament) && previewShip.armament.length > 0
      ? previewShip.armament.slice(0, 3).map((w) => `${w.name} (${w.mode})`).join(' · ')
      : `${(previewShip.weapon || 'beam').toUpperCase()} · ATK ${previewShip.atk}`;

    const shipyardHtml = `
      <div class="camp-card" id="shipBuildList">
        <div class="card-head">
          <div class="card-title">Orbital Shipyard — ${escapeHtml(sec.name)} (Lv.${sec.shipyardLevel})</div>
          <select id="buildTargetFleetSelect">
            <option value="">Place in Reserve</option>
            ${edenFleets.filter((f) => f.divisions.length < 6).map((f) => `<option value="${escapeHtml(f.id)}" ${this.buildTargetFleetId === f.id ? 'selected' : ''}>Add to ${escapeHtml(f.callsign)}</option>`).join('')}
          </select>
        </div>

        <div class="sy-filter-tabs" id="shipyardClassTabs">${filterTabsHtml}</div>

        <div class="drydock-inspector" id="shipyardInspector">
          <div class="drydock-visuals">
            <div class="drydock-art-box ${previewShip.unique ? 'is-unique' : ''}">
              <img id="shipyardHeroArt" src="${getShipCardArtUrl(previewShip.id)}" alt="${escapeHtml(previewShip.name)}" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(previewShip.artKey)}'">
            </div>
            <div id="shipyardTurntable" class="tt-turntable-mount drydock-3d-box"></div>
          </div>
          <div class="drydock-meta">
            <div class="drydock-title-row">
              <div>
                <strong id="shipyardPreviewName">${escapeHtml(previewShip.name)}</strong>
                <div class="drydock-badges" id="shipyardPreviewBadges">
                  <span class="class-tag">${escapeHtml((previewShip.class || '').toUpperCase())}</span>
                  ${previewShip.unique ? '<span class="unique-gold-pill">★ UNIQUE FLAGSHIP</span>' : ''}
                  ${(previewShip.hangarSlots || 0) > 0 ? `<span class="class-tag hangar-tag">✈ ${previewShip.hangarSlots} Bays</span>` : ''}
                </div>
              </div>
              <button class="mini-btn dossier-open-btn" id="btnShipyardFullDossier" data-inspect-dossier="${escapeHtml(previewShip.id)}">📖 Full Dossier</button>
            </div>
            <p class="drydock-summary" id="shipyardPreviewSummary">${escapeHtml(previewShip.summary || previewShip.role || '')}</p>
            <div class="drydock-stats" id="shipyardPreviewStats">HP ${previewShip.hp} · SHD ${previewShip.shield || 0} · ATK ${previewShip.atk} · RNG ${previewShip.range} · SPD ${previewShip.speed}</div>
            <div class="drydock-arms" id="shipyardPreviewArms">Armament: ${escapeHtml(previewArmament)}</div>
          </div>
        </div>

        <div class="ship-build-grid">${shipCardsHtml}</div>
      </div>
    `;

    container.innerHTML = pendingHtml + earthCardHtml + sectorHtml + trainingHtml + fleetRefitsHtml + `<div id="campFleetList">${fleetCardsHtml}</div>` + reserveHtml + shipyardHtml;
    this.wireOpsHandlers(state, sec);
    const ttMount = container.querySelector('#shipyardTurntable');
    if (ttMount) mountShipTurntable(ttMount, previewShip.id, previewShip.artKey, { interactive: true, zoom: true });
  }

  updateDrydockPreview(root, sid) {
    const st = SHIP_TYPES[sid];
    if (!st) return;
    this.previewShipId = sid;
    const heroArt = root.querySelector('#shipyardHeroArt');
    if (heroArt) {
      heroArt.onerror = () => { heroArt.onerror = null; heroArt.src = getShipPreviewDataUrl(st.artKey); };
      heroArt.src = getShipCardArtUrl(st.id);
      heroArt.alt = st.name;
      heroArt.parentElement?.classList.toggle('is-unique', Boolean(st.unique));
    }
    const nm = root.querySelector('#shipyardPreviewName');
    if (nm) nm.textContent = st.name;
    const badges = root.querySelector('#shipyardPreviewBadges');
    if (badges) {
      badges.innerHTML = `
        <span class="class-tag">${escapeHtml((st.class || '').toUpperCase())}</span>
        ${st.unique ? '<span class="unique-gold-pill">★ UNIQUE FLAGSHIP</span>' : ''}
        ${(st.hangarSlots || 0) > 0 ? `<span class="class-tag hangar-tag">✈ ${st.hangarSlots} Bays</span>` : ''}
      `;
    }
    const sum = root.querySelector('#shipyardPreviewSummary');
    if (sum) sum.textContent = st.summary || st.role || '';
    const stats = root.querySelector('#shipyardPreviewStats');
    if (stats) stats.textContent = `HP ${st.hp} · SHD ${st.shield || 0} · ATK ${st.atk} · RNG ${st.range} · SPD ${st.speed}`;
    const arms = root.querySelector('#shipyardPreviewArms');
    if (arms) {
      const armTxt = Array.isArray(st.armament) && st.armament.length > 0
        ? st.armament.slice(0, 3).map((w) => `${w.name} (${w.mode})`).join(' · ')
        : `${(st.weapon || 'beam').toUpperCase()} · ATK ${st.atk}`;
      arms.textContent = `Armament: ${armTxt}`;
    }
    const btn = root.querySelector('#btnShipyardFullDossier');
    if (btn) btn.dataset.inspectDossier = st.id;
    const mount = root.querySelector('#shipyardTurntable');
    if (mount) mountShipTurntable(mount, st.id, st.artKey, { interactive: true, zoom: true });
  }

  wireOpsHandlers(state, sec) {
    const root = this.ui.campTabContent;

    root.querySelectorAll('[data-engage-battle]').forEach((btn) => {
      btn.onclick = () => this.handlers.onEngageBattle(btn.dataset.engageBattle);
    });
    root.querySelectorAll('[data-select-fleet]').forEach((btn) => {
      btn.onclick = () => {
        this.selectedFleetId = btn.dataset.selectFleet;
        const fl = state.fleets.find((f) => f.id === this.selectedFleetId);
        if (fl) this.selectedSectorId = fl.sectorId;
        this.render(state);
      };
    });
    root.querySelectorAll('[data-disband-fleet]').forEach((btn) => {
      btn.onclick = () => this.handlers.onDisbandFleet(btn.dataset.disbandFleet);
    });
    root.querySelectorAll('[data-assign-admiral]').forEach((sel) => {
      sel.onchange = () => this.handlers.onAssignAdmiral(sel.dataset.assignAdmiral, sel.value || null);
    });
    root.querySelectorAll('[data-move-fleet]').forEach((btn) => {
      btn.onclick = () => this.handlers.onMoveFleet(btn.dataset.moveFleet, btn.dataset.destSector);
    });
    root.querySelectorAll('[data-toggle-pilot]').forEach((btn) => {
      btn.onclick = () => {
        const fl = state.fleets.find((f) => f.id === btn.dataset.togglePilot);
        const div = fl?.divisions.find((d) => d.id === btn.dataset.divId);
        if (div) {
          this.handlers.onSetDivisionPilotMode(fl.id, div.id, div.pilotMode === 'ai' ? 'human' : 'ai');
        }
      };
    });
    root.querySelectorAll('[data-assign-ace]').forEach((sel) => {
      sel.onchange = () => this.handlers.onAssignAce(sel.dataset.assignAce, sel.dataset.divId, sel.value || null);
    });
    root.querySelectorAll('[data-to-reserve]').forEach((btn) => {
      btn.onclick = () => this.handlers.onAssignDivision(btn.dataset.toReserve, btn.dataset.divId, 'reserve');
    });
    root.querySelectorAll('[data-res-chk]').forEach((chk) => {
      chk.onchange = () => {
        const id = chk.dataset.resChk;
        if (chk.checked) this.selectedReserveIds.add(id);
        else this.selectedReserveIds.delete(id);
        const btn = root.querySelector('#btnCreateFleet');
        if (btn) btn.textContent = `Commission Fleet (${this.selectedReserveIds.size}/6)`;
      };
    });
    root.querySelectorAll('[data-assign-res-to]').forEach((btn) => {
      btn.onclick = () => this.handlers.onAssignDivision('reserve', btn.dataset.divId, btn.dataset.assignResTo);
    });

    const reserveIdSet = new Set((state.reserveDivisions || []).map((d) => d.id));
    for (const id of Array.from(this.selectedReserveIds)) {
      if (!reserveIdSet.has(id)) this.selectedReserveIds.delete(id);
    }

    const admSel = root.querySelector('#newFleetAdmiralSelect');
    if (admSel) {
      this.newFleetAdmiralId = admSel.value || '';
      admSel.onchange = () => { this.newFleetAdmiralId = admSel.value || ''; };
    } else {
      this.newFleetAdmiralId = '';
    }
    const formSel = root.querySelector('#newFleetFormationSelect');
    if (formSel) {
      this.newFleetFormation = formSel.value || 'spindle';
      formSel.onchange = () => { this.newFleetFormation = formSel.value; };
    }
    const btnCreate = root.querySelector('#btnCreateFleet');
    if (btnCreate) {
      btnCreate.textContent = `Commission Fleet (${this.selectedReserveIds.size}/6)`;
      btnCreate.onclick = () => {
        const currentReserveSet = new Set((state.reserveDivisions || []).map((d) => d.id));
        for (const id of Array.from(this.selectedReserveIds)) {
          if (!currentReserveSet.has(id)) this.selectedReserveIds.delete(id);
        }
        const ids = Array.from(this.selectedReserveIds);
        const admiralId = admSel?.value || null;
        this.newFleetAdmiralId = admiralId || '';
        this.handlers.onCreateFleet(sec.id, admiralId, ids, null, formSel?.value || this.newFleetFormation);
      };
    }

    const b1 = root.querySelector('#btnRecruitCrew40');
    if (b1) b1.onclick = () => this.handlers.onRecruitCrew(40);
    const b2 = root.querySelector('#btnTrainPilots1');
    if (b2) b2.onclick = () => this.handlers.onTrainPilots(1);
    const b3 = root.querySelector('#btnTrainPilots2');
    if (b3) b3.onclick = () => this.handlers.onTrainPilots(2);

    const tgtSel = root.querySelector('#buildTargetFleetSelect');
    if (tgtSel) {
      this.buildTargetFleetId = tgtSel.value || '';
      tgtSel.onchange = () => { this.buildTargetFleetId = tgtSel.value || ''; };
    } else {
      this.buildTargetFleetId = '';
    }
    root.querySelector('#btnVisitSector')?.addEventListener('click', () => {
      this.handlers.onExploreSector?.(sec.id);
    });
    root.querySelectorAll('[data-rebuild-earth]').forEach((btn) => {
      btn.onclick = () => this.handlers.onRebuildEarth?.(btn.dataset.rebuildEarth);
    });
    root.querySelectorAll('[data-upgrade-sector]').forEach((btn) => {
      btn.onclick = () => this.handlers.onUpgradeSector?.(sec.id, btn.dataset.upgradeSector);
    });
    root.querySelectorAll('[data-upgrade-doctrine]').forEach((btn) => {
      btn.onclick = () => this.handlers.onUpgradeDoctrine?.(btn.dataset.upgradeDoctrine);
    });
    root.querySelectorAll('[data-sy-filter]').forEach((btn) => {
      btn.onclick = () => {
        this.shipyardClassFilter = btn.dataset.syFilter;
        this.render(state);
      };
    });
    root.querySelectorAll('[data-inspect-dossier]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        this.handlers.onOpenCodex?.('ships', el.dataset.inspectDossier);
      };
    });
    root.querySelectorAll('[data-unload-wing]').forEach((btn) => {
      btn.onclick = () => this.handlers.onUnloadWing?.(btn.dataset.unloadWing, btn.dataset.divId, Number(btn.dataset.wingIdx));
    });
    root.querySelectorAll('[data-load-wing-select]').forEach((sel) => {
      sel.onchange = () => this.wingSelectionByDiv.set(sel.dataset.loadWingSelect, sel.value);
    });
    root.querySelectorAll('[data-load-wing-btn]').forEach((btn) => {
      btn.onclick = () => {
        const divId = btn.dataset.divId;
        const sel = root.querySelector(`[data-load-wing-select="${divId}"]`);
        const wingId = sel?.value || this.wingSelectionByDiv.get(divId);
        if (wingId) this.handlers.onLoadWing?.(btn.dataset.loadWingBtn, divId, wingId);
      };
    });
    root.querySelectorAll('[data-commission-flagship]').forEach((btn) => {
      btn.onclick = () => {
        const admId = btn.dataset.commissionFlagship;
        const tgt = tgtSel?.value || btn.dataset.targetFleet || 'reserve';
        if (admId) this.handlers.onCommissionFlagship?.(admId, tgt);
      };
    });
    root.querySelectorAll('[data-ship-row]').forEach((row) => {
      const sid = row.dataset.shipRow;
      row.onmouseenter = () => {
        if (this.previewShipId !== sid) this.updateDrydockPreview(root, sid);
      };
    });
    root.querySelectorAll('[data-build-ship]').forEach((btn) => {
      const sid = btn.dataset.buildShip;
      btn.onclick = () => {
        const targetFleetId = tgtSel?.value || null;
        this.buildTargetFleetId = targetFleetId || '';
        this.handlers.onBuildShip(sec.id, sid, targetFleetId);
      };
    });
  }

  renderOfficersTab(state, container) {
    const officers = Object.values(state.officers);
    const combatOfficers = officers.filter((o) => !o.isResearcher && !o.isAceOnly);
    const researchers = officers.filter((o) => o.isResearcher);
    const prisoners = Object.values(state.prisoners);
    const genericPilots = Array.isArray(state.genericPilots) ? state.genericPilots : [];
    const genericAdmiralsCount = combatOfficers.filter((o) => o.isGeneric).length;
    const uniqueAdmiralsRemaining = (state.talentPool || []).length;

    const dedicatedAcesList = Object.values(DEDICATED_ACES || {});
    const recruitedAceIds = new Set(state.recruitedAces || []);
    const remainingAces = dedicatedAcesList.filter((a) => !recruitedAceIds.has(a.id));

    const summaryStripHtml = `
      <div class="camp-card finite-roster-strip" id="finiteRosterSummary">
        <div class="fr-stats">
          <span>★ Unique Admirals Left: <strong>${uniqueAdmiralsRemaining}/${ROSTER_CAPS?.recruitableAdmirals || 14}</strong></span>
          <span>✈ Unique Aces Left: <strong>${remainingAces.length}/${dedicatedAcesList.length || 8}</strong></span>
          <span>Generic Hired: <strong>${genericAdmiralsCount}</strong> Adm · <strong>${genericPilots.length}</strong> Pilots</span>
        </div>
        <button id="btnOpenRosterCodexInline" class="mini-btn codex-top-btn">🎖 Full Profiles</button>
      </div>
    `;

    const officerHtml = combatOfficers.map((o) => {
      const rInfo = getRankInfo(o.rankId || o.rank);
      const nextR = getNextRank(o.rankId || o.rank);
      const canPromo = !o.isGeneric && nextR && (o.merit || 0) >= nextR.meritReq;
      const loyalty = o.loyalty ?? 100;
      const lowLoyalty = !o.coreLoyalist && loyalty < 60;
      const assignedCount = (o.assignedFleetIds || []).length;
      const isGen = Boolean(o.isGeneric);
      return `
        <div class="camp-card officer-card ${lowLoyalty ? 'warn-border' : ''} ${isGen ? 'is-generic-card' : ''}" data-officer-id="${escapeHtml(o.id)}">
          <div class="off-row">
            <img class="off-portrait ${isGen ? '' : 'is-clickable'}" src="${getPortraitUrl(o.portrait)}" alt="${escapeHtml(o.name)}" ${isGen ? '' : `data-inspect-officer="${escapeHtml(o.id)}" title="Open Full-Page Profile"`} onerror="this.onerror=null;this.src='${getPortraitUrl('generic_admiral')}'">
            <div class="off-info">
              <div class="off-top">
                <strong>${escapeHtml(o.name)}</strong>
                <span class="${isGen ? 'generic-pill' : 'unique-gold-pill'}">${isGen ? 'GENERIC' : '★ UNIQUE'}</span>
                <span class="rank-pill">${escapeHtml(rInfo.name)} · Fleets ${assignedCount}/${rInfo.maxFleets}</span>
              </div>
              <div class="card-sub">${escapeHtml(o.title || (isGen ? 'Standard Commissioned Officer' : ''))}</div>
              <div class="off-stat-grid">
                <div class="off-stat-bar"><span>CMD</span><div><i style="width:${o.stats.cmd}%;background:#52d6ff"></i></div><b>${o.stats.cmd}</b></div>
                <div class="off-stat-bar"><span>TAC</span><div><i style="width:${o.stats.tac}%;background:#f5cc6c"></i></div><b>${o.stats.tac}</b></div>
                <div class="off-stat-bar"><span>LOG</span><div><i style="width:${o.stats.log}%;background:#4ce69e"></i></div><b>${o.stats.log}</b></div>
                <div class="off-stat-bar"><span>ACE</span><div><i style="width:${o.stats.ace}%;background:#c48bff"></i></div><b>${o.stats.ace}</b></div>
              </div>
              <div class="off-merit-line">Merit ${o.merit || 0}${nextR && !isGen ? ` / ${nextR.meritReq}` : ''} · <span class="bond-pill">♥ Bond ${state.bonds?.[o.id] ?? 20}</span></div>
              ${!o.coreLoyalist ? `
                <div class="loyalty-line ${lowLoyalty ? 'danger-txt' : ''}">
                  Loyalty: <strong>${loyalty}</strong> · Ambition: ${o.ambition || 50}
                  ${lowLoyalty ? ' ⚠ DEFECTION RISK' : ''}
                </div>` : '<div class="loyalty-line core-txt">Core Coalition Loyalist</div>'}
            </div>
          </div>
          <div class="btn-wrap-row">
            ${!isGen ? `<button class="mini-btn dossier-open-btn" data-inspect-officer="${escapeHtml(o.id)}">📖 Profile</button>` : ''}
            ${nextR && !isGen ? `<button class="mini-btn" data-promote-officer="${escapeHtml(o.id)}" ${canPromo ? '' : 'disabled'}>Promote → ${escapeHtml(nextR.name)}</button>` : (isGen ? '<span class="muted-txt">Max Rank (Generic)</span>' : '<span class="muted-txt">Max Rank</span>')}
            ${!o.coreLoyalist ? `<button class="mini-btn" data-stipend-officer="${escapeHtml(o.id)}">Grant Stipend (75 Cr, +15 Loy)</button>` : ''}
            ${o.id === 'sato' ? `
              <button class="mini-btn ${state.satoLogisticsAssigned ? 'active-pill' : ''}" id="btnToggleSatoLogistics">
                ${state.satoLogisticsAssigned ? '✓ Global Logistics (+50% Agri)' : 'Assign Global Logistics (+50%)'}
              </button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    const acesRecruitHtml = `
      <div class="camp-card" id="campAceRecruitList">
        <div class="card-title">Unique Fighter Jet Aces (Finite: ${remainingAces.length} Left)</div>
        <div class="card-sub">Each named Ace gives <strong>+16% to +25%</strong> Carrier Wing power (max 1 ship each). Strictly superior to +5% Generic Pilots.</div>
        ${dedicatedAcesList.map((a) => {
          const recruited = recruitedAceIds.has(a.id);
          const cost = a.recruitCost || 120;
          const pct = Math.round((a.aceBonus || 0.16) * 100);
          return `
            <div class="talent-row" data-ace-id="${escapeHtml(a.id)}">
              <img class="off-portrait-sm is-clickable" src="${getPortraitUrl(a.portrait || a.id)}" alt="${escapeHtml(a.name)}" data-inspect-officer="${escapeHtml(a.id)}" onerror="this.onerror=null;this.src='${getPortraitUrl('generic_pilot')}'">
              <div class="t-info">
                <strong>${escapeHtml(a.name)} <span class="unique-gold-pill">+${pct}% WING</span></strong>
                <small>${escapeHtml(a.specialty || a.role || 'Unique Strike Ace')}</small>
              </div>
              <button class="mini-btn dossier-mini-btn" data-inspect-officer="${escapeHtml(a.id)}" title="Open Full-Page Profile">📖</button>
              ${recruited
                ? '<span class="done-pill">✓ Active</span>'
                : `<button class="mini-btn" data-recruit-ace="${escapeHtml(a.id)}" ${state.credits >= cost ? '' : 'disabled'}>Recruit (${cost} Cr)</button>`}
            </div>
          `;
        }).join('')}
      </div>
    `;

    const genericHireHtml = `
      <div class="camp-card generic-hire-card" id="campGenericHireCard">
        <div class="card-title">Commission Generic Personnel (Unlimited · Weaker)</div>
        <div class="card-sub">Standard-issue replacements when finite Unique heroes are busy or lost. Low stats (<strong>~50–60</strong>), 1-fleet cap, basic skill, and Generic Pilots give only <strong>+${Math.round((GENERIC_ACE_PROFILE?.aceBonus || 0.05) * 100)}%</strong> air-wing bonus.</div>
        <div class="btn-wrap-row">
          <button id="btnHireGenericAdmiral" class="mini-btn" ${state.credits >= 80 ? '' : 'disabled'}>Hire Generic Admiral (80 Cr)</button>
          <button id="btnHireGenericPilot" class="mini-btn" ${state.credits >= 50 ? '' : 'disabled'}>Hire Generic Wing Pilot (50 Cr)</button>
        </div>
        ${genericPilots.length > 0 ? `<div class="muted-txt" style="margin-top:6px;">Active Generic Pilots (${genericPilots.length}): ${genericPilots.slice(-5).map((p) => escapeHtml(p.name)).join(', ')}</div>` : ''}
      </div>
    `;

    const specialHtml = `
      <div class="camp-card" id="campSpecialChars">
        <div class="card-title">Researchers &amp; Hidden Legend Status</div>
        <div class="special-grid">
          ${researchers.map((r) => `
            <div class="special-row">
              <img class="off-portrait-sm is-clickable" src="${getPortraitUrl(r.portrait)}" alt="${escapeHtml(r.name)}" data-inspect-officer="${escapeHtml(r.id)}">
              <div style="flex:1;"><strong>${escapeHtml(r.name)}</strong><small>${escapeHtml(r.specialty)}</small></div>
              <button class="mini-btn dossier-mini-btn" data-inspect-officer="${escapeHtml(r.id)}" title="Open Profile">📖</button>
            </div>
          `).join('')}
          ${!state.ruessUnlocked ? '<div class="muted-txt">Hidden Researcher (Prof. Hal Ruess): Hold Ceres Belt Mine &amp; Lancer Station (or unlock 2 techs) by Turn 4+.</div>' : ''}
          <div class="muted-txt">Retired General: ${state.retiredGeneralUnlocked ? '✓ Unlocked &amp; Active in Roster!' : 'Hidden Unlock (Turn 5+, battle at Titan Gate or reach 300 Merit).'}</div>
        </div>
      </div>
    `;

    const prisonerHtml = `
      <div class="camp-card" id="campPrisonerList">
        <div class="card-title">Captured Evolved Mutant Admirals (${prisoners.length})</div>
        ${prisoners.length === 0
          ? '<div class="muted-txt">Defeat evolved Chimera mutant admirals (Nyx, Lyra, Kael, Seraph) in battle to capture and persuade them.</div>'
          : prisoners.map((p) => {
            const discount = Math.min(0.45, state.espionage.persuadeBonus || 0);
            const cost = Math.round((p.persuadeCost || 160) * (1 - discount));
            return `
              <div class="talent-row" data-prisoner-id="${escapeHtml(p.id)}">
                <img class="off-portrait-sm is-clickable" src="${getPortraitUrl(p.portrait)}" alt="${escapeHtml(p.name)}" data-inspect-officer="${escapeHtml(p.id)}">
                <div class="t-info">
                  <strong>${escapeHtml(p.name)}</strong>
                  <small>${escapeHtml(p.specialty)}</small>
                </div>
                <button class="mini-btn dossier-mini-btn" data-inspect-officer="${escapeHtml(p.id)}" title="Open Profile">📖</button>
                <button class="mini-btn" data-recruit-prisoner="${escapeHtml(p.id)}" ${state.credits >= cost ? '' : 'disabled'}>Persuade (${cost} Cr)</button>
              </div>
            `;
          }).join('')}
      </div>
    `;

    const talentHtml = `
      <div class="camp-card" id="campTalentList">
        <div class="card-title">Finite Coalition Admirals Pool (${state.talentPool.length} Remaining)</div>
        ${state.talentPool.length === 0
          ? '<div class="muted-txt">All unique Coalition admirals have been recruited!</div>'
          : state.talentPool.map((t) => {
            const cost = t.recruitCost || 130;
            return `
              <div class="talent-row" data-talent-id="${escapeHtml(t.id)}">
                <img class="off-portrait-sm is-clickable" src="${getPortraitUrl(t.portrait)}" alt="${escapeHtml(t.name)}" data-inspect-officer="${escapeHtml(t.id)}">
                <div class="t-info">
                  <strong>${escapeHtml(t.name)} (${escapeHtml(t.rank)})</strong>
                  <small>CMD ${t.stats.cmd} · TAC ${t.stats.tac} · ACE ${t.stats.ace} · Loy ${t.loyalty} · ${escapeHtml(t.specialty)}</small>
                </div>
                <button class="mini-btn dossier-mini-btn" data-inspect-officer="${escapeHtml(t.id)}" title="Open Profile">📖</button>
                <button class="mini-btn" data-recruit-talent="${escapeHtml(t.id)}" ${state.credits >= cost ? '' : 'disabled'}>Recruit (${cost} Cr)</button>
              </div>
            `;
          }).join('')}
      </div>
    `;

    container.innerHTML = summaryStripHtml + `<div id="campOfficerList">${officerHtml}</div>` + acesRecruitHtml + genericHireHtml + specialHtml + prisonerHtml + talentHtml;

    container.querySelector('#btnOpenRosterCodexInline')?.addEventListener('click', () => {
      this.handlers.onOpenCodex?.('officers');
    });
    container.querySelectorAll('[data-inspect-officer]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        this.handlers.onOpenCodex?.('officers', el.dataset.inspectOfficer);
      };
    });
    container.querySelectorAll('[data-recruit-ace]').forEach((b) => {
      b.onclick = () => this.handlers.onRecruitAce?.(b.dataset.recruitAce);
    });
    container.querySelector('#btnHireGenericAdmiral')?.addEventListener('click', () => {
      this.handlers.onHireGenericAdmiral?.();
    });
    container.querySelector('#btnHireGenericPilot')?.addEventListener('click', () => {
      this.handlers.onHireGenericPilot?.();
    });
    container.querySelectorAll('[data-promote-officer]').forEach((b) => {
      b.onclick = () => this.handlers.onPromoteOfficer(b.dataset.promoteOfficer);
    });
    container.querySelectorAll('[data-stipend-officer]').forEach((b) => {
      b.onclick = () => this.handlers.onGrantStipend(b.dataset.stipendOfficer);
    });
    const satoBtn = container.querySelector('#btnToggleSatoLogistics');
    if (satoBtn) satoBtn.onclick = () => this.handlers.onSetSatoLogistics(!state.satoLogisticsAssigned);
    container.querySelectorAll('[data-recruit-prisoner]').forEach((b) => {
      b.onclick = () => this.handlers.onRecruitPrisoner(b.dataset.recruitPrisoner);
    });
    container.querySelectorAll('[data-recruit-talent]').forEach((b) => {
      b.onclick = () => this.handlers.onRecruitTalent(b.dataset.recruitTalent);
    });
  }

  renderTechTab(state, container) {
    const edenCount = Object.values(state.sectors).filter((s) => s.owner === 'eden').length;
    const rpPerTurn = Math.round((28 + edenCount * 4 + (state.officers.tika ? 10 : 0)) * (state.ruessUnlocked ? 1.65 : 1.0));

    const headerHtml = `
      <div class="camp-card">
        <div class="off-row">
          <img class="off-portrait" src="${getPortraitUrl('tika')}" alt="Tika Brandt">
          ${state.ruessUnlocked ? `<img class="off-portrait" src="${getPortraitUrl('ruess')}" alt="Prof. Hal Ruess">` : ''}
          <div class="off-info">
            <div class="card-title">Fleet R&amp;D Directorate · +${rpPerTurn} RP / Turn</div>
            <div class="card-sub">
              Led by <strong>Tika Brandt</strong>${state.ruessUnlocked ? ' &amp; <strong>Prof. Hal Ruess (1.65× Speed · Tier 3 Active)</strong>' : ' (Prof. Hal Ruess locked — Tier 3 locked)'}
            </div>
            <button id="btnOpenVisualTechTree" class="primary-btn compact-btn" style="margin-top:7px;">✦ Open Visual Branching Tech Tree (T)</button>
          </div>
        </div>
      </div>
    `;

    const techHtml = TECH_TREE.map((t) => {
      const unlocked = state.research.unlocked.includes(t.id);
      const active = state.research.activeTechId === t.id;
      const reqsMet = t.req.every((r) => state.research.unlocked.includes(r));
      const ruessOk = !t.requiresRuess || state.ruessUnlocked;
      const canStart = !unlocked && !active && reqsMet && ruessOk;
      const pct = active ? Math.min(100, Math.round((state.research.progress / t.cost) * 100)) : (unlocked ? 100 : 0);

      return `
        <div class="camp-card tech-card ${unlocked ? 'unlocked' : (active ? 'active-tech' : '')}" data-tech-id="${escapeHtml(t.id)}">
          <div class="card-head">
            <div>
              <div class="card-title">Tier ${t.tier} · ${escapeHtml(t.name)}</div>
              <div class="card-sub">${escapeHtml(t.effectText)}</div>
              <div class="tech-reqs">
                Cost: ${t.cost} RP
                ${t.req.length ? ` · Req: ${t.req.map((r) => TECH_MAP[r]?.name || r).join(', ')}` : ''}
                ${t.requiresRuess ? ' · Requires Prof. Hal Ruess' : ''}
              </div>
            </div>
            <div>
              ${unlocked
                ? '<span class="done-pill">✓ UNLOCKED</span>'
                : active
                  ? `<span class="active-pill">${state.research.progress}/${t.cost} RP</span>`
                  : `<button class="mini-btn" data-start-tech="${escapeHtml(t.id)}" ${canStart ? '' : 'disabled'}>Research</button>`}
            </div>
          </div>
          ${(active || unlocked) ? `<div class="tech-bar"><i style="width:${pct}%"></i></div>` : ''}
        </div>
      `;
    }).join('');

    container.innerHTML = headerHtml + `<div id="campTechList">${techHtml}</div>`;
    container.querySelector('#btnOpenVisualTechTree')?.addEventListener('click', () => {
      this.handlers.onOpenTechTree?.();
    });
    container.querySelectorAll('[data-start-tech]').forEach((b) => {
      b.onclick = () => this.handlers.onStartResearch(b.dataset.startTech);
    });
  }

  renderDiploTab(state, container) {
    const enemySectors = Object.values(state.sectors).filter((s) => s.owner !== 'eden');
    const nonCoreOfficers = Object.values(state.officers).filter((o) => !o.coreLoyalist && !o.isResearcher);

    container.innerHTML = `
      <div id="campDiploPanel">
        <div class="camp-card">
          <div class="off-row">
            <img class="off-portrait" src="${getPortraitUrl('moraine')}" alt="Archon Moraine">
            <div class="off-info">
              <div class="card-title">Free Belt Syndicate · Archon Moraine</div>
              <div class="card-sub">Relations: <strong>${state.relations.syndicate}</strong> · Treaty: <strong>${escapeHtml(state.treaties.syndicate.toUpperCase())}</strong></div>
            </div>
            <img class="faction-crest-badge" src="${getScenarioArtUrl('crest_syndicate')}" alt="Syndicate Crest">
          </div>
          <div class="btn-wrap-row">
            <button class="mini-btn" data-diplo="gift">Send Gift (90 Cr, +18 Rel)</button>
            <button class="mini-btn" data-diplo="trade">Trade Pact (100 Cr, +40 Cr/t)</button>
            <button class="mini-btn" data-diplo="non_aggression">Non-Aggression (80 Cr, Rel≥15)</button>
            <button class="mini-btn" data-diplo="alliance">Military Alliance (200 Cr, Rel≥45)</button>
          </div>
        </div>

        <div class="camp-card">
          <div class="off-row">
            <img class="off-portrait" src="${getPortraitUrl('proc_vespera')}" alt="Queen Vespera">
            <div class="off-info">
              <div class="card-title">Chimera Armada · Queen Vespera</div>
              <div class="card-sub">Relations: <strong>${state.relations.chimera}</strong> · Occupied Human Worlds: <strong>${Object.values(state.sectors).filter((s) => s.owner === 'chimera' && s.hasCapturedHumans).length}</strong></div>
              <div class="muted-txt">Vespera refuses all treaties. Liberate New Arcadia and capture Vespera Citadel.</div>
            </div>
            <img class="faction-crest-badge" src="${getScenarioArtUrl('crest_chimera')}" alt="Chimera Crest">
          </div>
        </div>

        <div class="camp-card">
          <div class="card-title">Coalition Intelligence &amp; Counter-Espionage</div>
          <div class="card-sub">Counter-Intel: <strong>${state.espionage.counterIntelTurns} turns</strong> · Persuade Bonus: <strong>+${Math.round((state.espionage.persuadeBonus || 0) * 100)}%</strong></div>
          <div class="inline-form-row">
            <label>Target Sector:
              <select id="espioSectorSelect">
                ${enemySectors.map((s) => `<option value="${escapeHtml(s.id)}" ${this.espioTargetSectorId === s.id ? 'selected' : ''}>${escapeHtml(s.name)} (${s.owner})</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="btn-wrap-row">
            <button class="mini-btn" data-espio="recon">Recon Sector (50 Cr)</button>
            <button class="mini-btn" data-espio="sabotage">Sabotage Supply -35% (85 Cr)</button>
            <button class="mini-btn" data-espio="counter_intel">Counter-Intel Shield (65 Cr)</button>
          </div>
          <div class="inline-form-row" style="margin-top:8px;">
            <label>Persuade Target:
              <select id="espioOfficerSelect">
                <option value="">Prisoner Interrogation (+25% Capture/Discount)</option>
                ${nonCoreOfficers.map((o) => `<option value="${escapeHtml(o.id)}" ${this.espioOfficerId === o.id ? 'selected' : ''}>Bolster ${escapeHtml(o.name)} (Loy ${o.loyalty})</option>`).join('')}
              </select>
            </label>
            <button class="mini-btn" data-espio="persuade">Persuade (70 Cr)</button>
          </div>
        </div>
      </div>
    `;

    const secSel = container.querySelector('#espioSectorSelect');
    if (secSel) secSel.onchange = () => { this.espioTargetSectorId = secSel.value; };
    const offSel = container.querySelector('#espioOfficerSelect');
    if (offSel) offSel.onchange = () => { this.espioOfficerId = offSel.value; };

    container.querySelectorAll('[data-diplo]').forEach((b) => {
      b.onclick = () => this.handlers.onDiplomacy('syndicate', b.dataset.diplo);
    });
    container.querySelectorAll('[data-espio]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.espio;
        const tgt = (act === 'recon' || act === 'sabotage')
          ? (secSel?.value || this.espioTargetSectorId)
          : (act === 'persuade' ? (offSel?.value || null) : null);
        this.handlers.onEspionage(act, tgt);
      };
    });
  }

  renderLogTab(state, container) {
    container.innerHTML = `
      <div class="camp-card" id="campEventLog">
        <div class="card-title">Galactic Chronicle (Turn ${state.turn})</div>
        <div class="log-list">
          ${state.eventLog.map((ev) => `
            <div class="log-entry log-${escapeHtml(ev.kind)}">
              <span class="log-turn">T${ev.turn}</span>
              <span class="log-text">${escapeHtml(ev.text)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }
}
