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
import { StarMap3D } from './starmap_render3d.js';

export const CAMPAIGN_STORAGE_KEY = 'earthlight_fleet_campaign_v1';
export const ONBOARDING_OPEN_KEY = 'earthlight_onboarding_open_v2';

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
  try { return localStorage.getItem(ONBOARDING_OPEN_KEY) !== '1'; } catch { return true; }
}

function setOnboardingDismissed(val) {
  try {
    if (val) localStorage.removeItem(ONBOARDING_OPEN_KEY);
    else localStorage.setItem(ONBOARDING_OPEN_KEY, '1');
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
    this.canvas3d = uiRefs.canvas3d || null;
    this.ui = uiRefs;
    this.handlers = handlers;

    this.selectedSectorId = 'lancer_station';
    this.selectedFleetId = null;
    this.activeTab = 'ops';
    this.drawerOpen = false;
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
    this.progressFlags = {
      upgradedSector: false,
      loadedOrDrilled: false,
      movedFleet: false,
      battled: false,
    };
    this.onboardingDismissed = isOnboardingDismissed();

    this.starMap3D = new StarMap3D(this.canvas3d, this.canvas, {
      onSelectSector: (sectorId) => {
        if (!this.lastState || !this.lastState.sectors[sectorId]) return;
        const selFleet = this.lastState.fleets.find((f) => f.id === this.selectedFleetId && f.faction === 'eden');
        if (selFleet && !selFleet.movedThisTurn && selFleet.sectorId !== sectorId && areSectorsAdjacent(selFleet.sectorId, sectorId) && this.drawerOpen && this.starMap3D.getMode() === 'overview') {
          this.selectedSectorId = sectorId;
          this.handlers.onMoveFleet(selFleet.id, sectorId);
          return;
        }
        this.selectedSectorId = sectorId;
        const edenHere = this.lastState.fleets.find((f) => f.faction === 'eden' && f.sectorId === sectorId);
        if (edenHere) this.selectedFleetId = edenHere.id;
        this.openDrawer('ops', sectorId, { focusOrbit: true });
      },
      onSelectFleet: (fleetId) => {
        if (!this.lastState) return;
        const fl = this.lastState.fleets.find((f) => f.id === fleetId);
        if (!fl) return;
        this.selectedSectorId = fl.sectorId;
        if (fl.faction === 'eden') {
          this.selectedFleetId = fl.id;
          this.setBanner(`Selected ${fl.callsign} orbiting ${this.lastState.sectors[fl.sectorId]?.name}.`, 'info');
        }
        this.openDrawer('ops', fl.sectorId, { focusOrbit: true });
      },
      onMarchFleet: (fleetId, destSectorId) => {
        if (!this.lastState) return;
        this.selectedSectorId = destSectorId;
        this.handlers.onMoveFleet(fleetId, destSectorId);
      },
      onExploreSector: (sectorId) => {
        if (!this.lastState) return;
        this.handlers.onExploreSector?.(sectorId);
      },
      onBackgroundClick: () => {
        if (this.drawerOpen || this.starMap3D?.getMode?.() === 'orbit') {
          this.closeDrawer({ returnGalaxy: true });
        }
      },
    });
  }

  startStarMap() {
    this.starMap3D?.start?.();
    this.starMap3D?.resize?.();
    if (this.lastState) this.syncStarMap(this.lastState);
    this.updateMapZoomLabel();
  }

  stopStarMap() {
    this.starMap3D?.stop?.();
  }

  syncStarMap(state) {
    if (!this.starMap3D || !state) return;
    this.starMap3D.setState(state, {
      selectedSectorId: this.drawerOpen ? this.selectedSectorId : null,
      selectedFleetId: this.selectedFleetId,
      drawerOpen: this.drawerOpen,
    });
    this.updateMapZoomLabel();
  }

  openDrawer(tab = null, sectorId = null, { focusOrbit = false } = {}) {
    if (tab) this.activeTab = tab;
    if (sectorId && this.lastState?.sectors?.[sectorId]) this.selectedSectorId = sectorId;
    this.drawerOpen = true;
    this.ui.campDeck?.classList.add('is-open');
    this.ui.campaignScreen?.classList.add('drawer-open');
    this.updateDrawerTitle();
    if (this.lastState) {
      this.syncStarMap(this.lastState);
      if (focusOrbit && this.selectedSectorId) {
        this.starMap3D?.focusSector?.(this.selectedSectorId, { orbit: true });
      }
      this.render(this.lastState);
    }
  }

  closeDrawer({ returnGalaxy = true, instant = false } = {}) {
    this.drawerOpen = false;
    this.ui.campDeck?.classList.remove('is-open');
    this.ui.campaignScreen?.classList.remove('drawer-open');
    if (returnGalaxy) {
      this.starMap3D?.returnToGalaxy?.({ instant });
    }
    if (this.lastState) {
      this.syncStarMap(this.lastState);
      this.renderFooterSummary(this.lastState);
    }
  }

  updateDrawerTitle() {
    const el = this.ui.campDeckTitle;
    if (!el) return;
    const sec = this.lastState?.sectors?.[this.selectedSectorId];
    if (this.activeTab === 'ops') el.textContent = sec ? sec.name.toUpperCase() : 'PLANETARY ORBIT';
    else if (this.activeTab === 'officers') el.textContent = 'OFFICERS & ACES';
    else if (this.activeTab === 'tech') el.textContent = 'R&D TECHNOLOGY';
    else if (this.activeTab === 'diplo') el.textContent = 'DIPLOMACY & INTEL';
    else el.textContent = 'GALACTIC CHRONICLE';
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
    // All pointer/wheel/raycast events are owned by StarMap3D on overlayCanvas2d.
  }

  resetSelections() {
    this.selectedSectorId = 'lancer_station';
    this.selectedFleetId = null;
    this.drawerOpen = false;
    this.ui.campDeck?.classList.remove('is-open');
    this.ui.campaignScreen?.classList.remove('drawer-open');
    this.selectedReserveIds.clear();
    this.buildTargetFleetId = '';
    this.newFleetAdmiralId = '';
    this.newFleetFormation = 'spindle';
    this.espioTargetSectorId = 'titan_gate_fortress';
    this.espioOfficerId = '';
    this.shipyardClassFilter = 'all';
    this.wingSelectionByDiv.clear();
    this.starMap3D?.returnToGalaxy?.({ instant: true });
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

  updateMapZoomLabel() {
    const lbl = this.ui.mapZoomLabel;
    if (!lbl) return;
    const z = this.starMap3D?.getZoom?.() ?? 1.0;
    lbl.textContent = `${z.toFixed(1)}×`;
  }

  zoomMapBy(factor) {
    this.starMap3D?.zoomBy?.(factor);
    this.updateMapZoomLabel();
  }

  rotateMapBy(deltaYaw) {
    this.starMap3D?.rotateBy?.(deltaYaw);
  }

  fitMap() {
    this.closeDrawer({ returnGalaxy: true });
    this.starMap3D?.returnToGalaxy?.();
    this.updateMapZoomLabel();
  }

  focusMapSelection() {
    if (!this.lastState) return;
    const fleet = this.lastState.fleets.find((f) => f.id === this.selectedFleetId);
    const secId = fleet?.sectorId || this.selectedSectorId;
    if (!secId || !this.lastState.sectors[secId]) return;
    this.openDrawer('ops', secId, { focusOrbit: true });
    this.updateMapZoomLabel();
  }

  render(state, _pulseTime = performance.now() / 1000) {
    this.lastState = state;

    if (!state.sectors[this.selectedSectorId]) {
      this.selectedSectorId = 'eden_prime';
    }
    if (this.selectedFleetId && !state.fleets.some((f) => f.id === this.selectedFleetId && f.faction === 'eden')) {
      this.selectedFleetId = null;
    }

    this.renderTopBar(state);
    this.renderOnboardingGuide(state);
    this.syncStarMap(state);
    this.updateDrawerTitle();
    this.renderFooterSummary(state);
    this.renderActiveTab(state);
  }

  renderStarMap(state) {
    this.syncStarMap(state);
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
          <span>✦ Checklist ${doneCount}/4</span>
          <button id="btnShowOnboarding" class="mini-btn">Show</button>
        </div>
      `;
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
        this.openDrawer('ops');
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

  renderFooterSummary(state) {
    const el = this.ui.campMapFooter;
    if (!el) return;
    const edenCount = Object.values(state.sectors).filter((s) => s.owner === 'eden').length;
    const chiCount = Object.values(state.sectors).filter((s) => s.owner === 'chimera').length;
    const synCount = Object.values(state.sectors).filter((s) => s.owner === 'syndicate').length;
    if (!this.drawerOpen) {
      el.innerHTML = `
        <span>Click planet to orbit · Drag pan · Scroll zoom</span>
        <span><strong class="eden-text">${edenCount}</strong>E · <strong class="chimera-text">${chiCount}</strong>C · <strong class="syn-text">${synCount}</strong>S</span>
      `;
      return;
    }
    const sec = state.sectors[this.selectedSectorId];
    const secFleets = state.fleets.filter((f) => f.sectorId === sec?.id);
    el.innerHTML = `
      <span>Orbiting: <strong>${escapeHtml(sec?.name || '')}</strong> · ${secFleets.length} fleet${secFleets.length === 1 ? '' : 's'}</span>
      <span><strong class="eden-text">${edenCount}</strong> Eden · <strong class="chimera-text">${chiCount}</strong> Chimera · <strong class="syn-text">${synCount}</strong> Syndicate</span>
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

    const orbitingHere = state.fleets.filter((f) => f.sectorId === sec.id);
    const orbitHtml = `
      <div class="camp-card orbit-hero-card" id="currentlyOrbitingCard">
        <div class="orbit-hero-title">
          <strong>🛰 Currently Orbiting ${escapeHtml(sec.name)}</strong>
          <span class="owner-pill owner-${escapeHtml(sec.owner)}">${orbitingHere.length} FLEET${orbitingHere.length === 1 ? '' : 'S'}</span>
        </div>
        ${orbitingHere.length === 0 ? `
          <div class="orbit-clear-box">
            <span>Orbit Clear — No Active Fleets</span>
            <button class="mini-btn active-pill" id="btnOrbitJumpShipyard">＋ Build / Commission Ships</button>
          </div>
        ` : `
          <div class="orbit-fleet-list">
            ${orbitingHere.map((fl) => {
              const isEden = fl.faction === 'eden';
              const isSyn = fl.faction === 'syndicate';
              const adm = isEden
                ? state.officers[fl.admiralId]
                : (fl.faction === 'chimera' ? state.chimeraAdmirals[fl.admiralId] : state.syndicateAdmirals[fl.admiralId]);
              const pwr = computeFleetPower(fl);
              const totalHangar = fl.divisions.some((d) => (SHIP_TYPES[d.typeId]?.hangarSlots || 0) > 0);
              const portraitSrc = getPortraitUrl(adm?.portrait || (isEden ? 'generic_admiral' : (isSyn ? 'moraine' : 'proc_kraven')));
              const pendingB = !isEden ? state.pendingBattles.find((b) => b.sectorId === sec.id) : null;
              return `
                <div class="orbit-fleet-item ${isEden ? '' : (isSyn ? 'is-syndicate' : 'is-hostile')}" data-orbit-fleet="${escapeHtml(fl.id)}">
                  <div class="orbit-fleet-top">
                    <img class="off-portrait-sm ${adm && !adm.isGeneric ? 'is-clickable' : ''}" src="${portraitSrc}" alt="${escapeHtml(adm?.name || 'Admiral')}" ${adm && !adm.isGeneric ? `data-inspect-officer="${escapeHtml(adm.id)}"` : ''} onerror="this.onerror=null;this.src='${getPortraitUrl('generic_admiral')}'">
                    <div class="orbit-fleet-meta">
                      <strong>${escapeHtml(fl.callsign)}</strong>
                      <small>${escapeHtml(adm?.name || 'Unassigned')} · ${fl.divisions.length} Divs · Pwr ${pwr}${isEden ? (fl.movedThisTurn ? ' · Moved' : ' · Ready') : ''}</small>
                    </div>
                    <span class="owner-pill owner-${escapeHtml(fl.faction)}">${escapeHtml(fl.faction.toUpperCase())}</span>
                  </div>
                  <div class="orbit-ship-chips">
                    ${fl.divisions.map((d) => {
                      const st = SHIP_TYPES[d.typeId];
                      return `<button class="orbit-ship-chip" data-inspect-dossier="${escapeHtml(d.typeId)}" title="Open ${escapeHtml(st?.name || d.typeId)} Ship Page">
                        <img src="${getShipCardArtUrl(d.typeId)}" alt="" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(st?.artKey)}'">
                        <span>${escapeHtml(st?.name || d.typeId)}</span>
                      </button>`;
                    }).join('')}
                  </div>
                  <div class="orbit-fleet-actions">
                    <button class="mini-btn" data-orbit-inspect3d="${escapeHtml(sec.id)}">🔭 Inspect 3D</button>
                    ${isEden && totalHangar ? `<button class="mini-btn" data-orbit-hangar="${escapeHtml(fl.id)}">✈ Hangar</button>` : ''}
                    ${isEden && !fl.movedThisTurn ? neighbors.map((nid) => {
                      const nSec = state.sectors[nid];
                      const isHostileDest = nSec && nSec.owner !== 'eden';
                      return `<button class="mini-btn ${isHostileDest ? 'danger-btn' : 'march-btn'}" data-move-fleet="${escapeHtml(fl.id)}" data-dest-sector="${escapeHtml(nid)}">${isHostileDest ? '⚔' : '→'} ${escapeHtml(nSec?.name || nid)}</button>`;
                    }).join('') : ''}
                    ${pendingB ? `<button class="primary-btn compact-btn" data-engage-battle="${escapeHtml(pendingB.id)}">⚔ Engage</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    container.innerHTML = pendingHtml + orbitHtml + earthCardHtml + sectorHtml + trainingHtml + fleetRefitsHtml + `<div id="campFleetList">${fleetCardsHtml}</div>` + reserveHtml + shipyardHtml;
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
    root.querySelector('#btnOrbitJumpShipyard')?.addEventListener('click', () => {
      root.querySelector('#shipBuildList')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    root.querySelectorAll('[data-orbit-inspect3d]').forEach((btn) => {
      btn.onclick = () => {
        this.starMap3D?.focusSector?.(btn.dataset.orbitInspect3d, { orbit: true });
        this.starMap3D?.zoomBy?.(1.3);
        this.updateMapZoomLabel();
      };
    });
    root.querySelectorAll('[data-orbit-hangar]').forEach((btn) => {
      btn.onclick = () => {
        const card = root.querySelector(`[data-fleet-card="${btn.dataset.orbitHangar}"]`);
        card?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
    root.querySelectorAll('[data-inspect-officer]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        this.handlers.onOpenCodex?.('officers', el.dataset.inspectOfficer);
      };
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
