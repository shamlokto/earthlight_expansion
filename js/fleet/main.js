// Earthlight: Galactic Chronicles — Mode Router, Campaign Controller, Tactical Combat HUD & Web Audio
import { FORMATIONS, FORMATION_ORDER, SCENARIOS, SHIP_TYPES } from './roster.js';
import {
  getCutinArtUrl,
  getEventArtUrl,
  getPortraitUrl,
  getScenarioArtUrl,
  getShipCardArtUrl,
  getShipPreviewDataUrl,
  getTechArtUrl,
} from './art_bridge.js';

const SCENARIO_ART_MAP = {
  corridor: 'scen_corridor',
  wolfpack: 'scen_wolfpack',
  apex: 'scen_apex',
  retired_general_test: 'scen_retired_general',
};
import { FleetBattleSim } from './battle_sim.js';
import { FleetBattleRenderer3D } from './battle_render3d.js';
import { TechTreeView } from './tech_tree_view.js';
import { CodexView } from './codex_view.js';
import { StoryModalView } from './story_campaign.js';
import { SectorExploreView } from './sector_explore.js';
import { stopShipTurntable } from './ship_models3d.js';
import {
  applyTacticalResult,
  assignAce,
  assignAdmiral,
  assignDivisionToFleet,
  buildBattleConfigFromCampaign,
  buildLocalSimModule,
  buildShip,
  commissionFlagship,
  completeStoryChapter,
  createCampaignState,
  createFleet,
  diplomacyAction,
  disbandFleet,
  espionageAction,
  exploreSectorNode,
  exportSaveJson,
  grantStipend,
  harvestSectorFarm,
  hireGenericAdmiral,
  hireGenericPilot,
  importSaveJson,
  loadCarrierWing,
  moveFleet,
  promoteOfficer,
  rebuildEarthProject,
  recruitAce,
  recruitCrew,
  recruitPrisoner,
  recruitTalent,
  setDivisionPilotMode,
  setSatoLogistics,
  startResearch,
  stepTurn,
  talkToOfficer,
  trainPilots,
  unloadCarrierWing,
  upgradeFleetDoctrine,
  upgradeSector,
} from './campaign_sim.js';
import {
  CampaignView,
  hasCampaignSave,
  loadCampaignFromStorage,
  saveCampaignToStorage,
} from './campaign_render.js';

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const canvas3d = $('battleCanvas3d');
const canvas = $('battleCanvas');
const minimap = $('minimap');
const renderer = new FleetBattleRenderer3D(canvas3d, canvas, minimap);
const codexView = new CodexView($('codexModal'), {
  onClose() {
    if (appMode === 'campaign' && campaignState) campaignView.render(campaignState);
  },
});

const techTreeView = new TechTreeView($('techTreeModal'), {
  onStartResearch(techId) {
    if (!campaignState) return;
    const res = startResearch(campaignState, techId);
    if (!res.ok) {
      campaignView.setBanner(res.error, 'warn');
      return;
    }
    campaignView.setBanner(`R&D initiated: ${res.tech.name}.`, 'good');
    saveCampaignToStorage(campaignState);
    campaignView.render(campaignState);
    techTreeView.render(campaignState);
  },
  onInspectShip(shipId) {
    codexView.open(campaignState, 'ships', shipId);
  },
  onClose() {
    if (appMode === 'campaign' && campaignState) campaignView.render(campaignState);
  },
});

function updateStoryBadge() {
  const badge = $('storyUnreadBadge');
  if (!badge || !campaignState) return;
  const unlocked = campaignState.story?.unlockedChapters || [];
  const done = new Set(campaignState.story?.completedChapters || []);
  const unread = unlocked.filter((id) => !done.has(id)).length;
  badge.textContent = String(unread);
  badge.classList.toggle('hidden', unread === 0);
}

const storyView = new StoryModalView($('storyModal'), {
  onCompleteChapter(chapterId, choiceId, rewards) {
    if (!campaignState) return;
    const res = completeStoryChapter(campaignState, chapterId, choiceId, rewards);
    if (res.ok) {
      playSfx('skill');
      campaignView.setBanner(`Story Chapter completed! Choice rewards applied.`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
      updateStoryBadge();
    }
  },
});

const exploreView = new SectorExploreView($('exploreModal'), {
  onHarvest(sectorId) {
    if (!campaignState) return null;
    const res = harvestSectorFarm(campaignState, sectorId);
    if (!res.ok) { campaignView.setBanner(res.error, 'warn'); return res; }
    playSfx('skill');
    saveCampaignToStorage(campaignState);
    campaignView.render(campaignState);
    return res;
  },
  onBuildModule(sectorId, moduleKind) {
    if (!campaignState) return null;
    const res = buildLocalSimModule(campaignState, sectorId, moduleKind);
    if (!res.ok) { campaignView.setBanner(res.error, 'warn'); return res; }
    playSfx('skill');
    saveCampaignToStorage(campaignState);
    campaignView.render(campaignState);
    return res;
  },
  onExploreNode(sectorId, nodeId, reward) {
    if (!campaignState) return null;
    const res = exploreSectorNode(campaignState, sectorId, nodeId, reward);
    if (res.ok) {
      playSfx('skill');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    }
    return res;
  },
  onTalkOfficer(officerId, giftMode) {
    if (!campaignState) return null;
    const res = talkToOfficer(campaignState, officerId, giftMode);
    if (!res.ok) { campaignView.setBanner(res.error, 'warn'); return res; }
    saveCampaignToStorage(campaignState);
    campaignView.render(campaignState);
    return res;
  },
  onRebuildEarth(projectId) {
    if (!campaignState) return null;
    const res = rebuildEarthProject(campaignState, projectId);
    if (!res.ok) { campaignView.setBanner(res.error, 'warn'); return res; }
    playSfx('skill');
    saveCampaignToStorage(campaignState);
    campaignView.render(campaignState);
    updateStoryBadge();
    return res;
  },
});

$('btnOpenStory')?.addEventListener('click', () => {
  if (campaignState) storyView.open(campaignState);
});
$('btnLauncherCodex')?.addEventListener('click', () => {
  codexView.open(campaignState, 'quickstart');
});
$('btnCampCodex')?.addEventListener('click', () => {
  codexView.open(campaignState, 'ships');
});
$('btnCampRosterCodex')?.addEventListener('click', () => {
  codexView.open(campaignState, 'officers');
});
$('btnBattleCodex')?.addEventListener('click', () => {
  codexView.open(campaignState, 'combat');
});

let turnBannerTimer = null;
let eventToastTimer = null;

function showTurnBanner(turnNum, subText) {
  const el = $('turnBanner');
  if (!el) return;
  $('turnBannerTitle').textContent = `TURN ${turnNum}`;
  $('turnBannerSub').textContent = subText;
  el.classList.remove('hidden');
  // Restart CSS animation
  const inner = el.querySelector('.turn-banner-inner');
  if (inner) {
    inner.style.animation = 'none';
    void inner.offsetWidth;
    inner.style.animation = '';
  }
  clearTimeout(turnBannerTimer);
  turnBannerTimer = setTimeout(() => el.classList.add('hidden'), 1400);
}

function showResourceDeltas({ netCredits, mineralsGain, netFood, rpGain }) {
  const layer = $('floatDeltaLayer');
  if (!layer) return;
  layer.innerHTML = '';
  const items = [
    { txt: `${netCredits >= 0 ? '+' : ''}${netCredits} Cr`, cls: netCredits >= 0 ? 'pos' : 'neg' },
    { txt: `+${mineralsGain} Min`, cls: 'pos' },
    { txt: `${netFood >= 0 ? '+' : ''}${netFood} Food`, cls: netFood >= 0 ? 'pos' : 'neg' },
    { txt: `+${rpGain} RP`, cls: 'rp' },
  ];
  for (const it of items) {
    const span = document.createElement('span');
    span.className = `delta-chip ${it.cls}`;
    span.textContent = it.txt;
    layer.appendChild(span);
  }
  setTimeout(() => { layer.innerHTML = ''; }, 2000);
}

function showEventToast({ portrait, imgUrl, tag, title, desc }) {
  const el = $('eventModal');
  if (!el) return;
  $('eventImg').src = imgUrl || getPortraitUrl(portrait || 'proc_cic_male');
  $('eventTag').textContent = tag || 'CHRONICLE EVENT';
  $('eventTitle').textContent = title;
  $('eventDesc').textContent = desc;
  el.classList.remove('hidden');
  clearTimeout(eventToastTimer);
  eventToastTimer = setTimeout(() => el.classList.add('hidden'), 6500);
}

$('btnCloseEvent')?.addEventListener('click', () => $('eventModal')?.classList.add('hidden'));
$('btnOpenTechTreeTop')?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  if (campaignState) techTreeView.open(campaignState);
});
$('campResearchPill')?.addEventListener('click', () => {
  if (campaignState) techTreeView.open(campaignState);
});
$('btnRotLeft')?.addEventListener('click', () => renderer.rotateBy?.(-Math.PI / 4));
$('btnRotRight')?.addEventListener('click', () => renderer.rotateBy?.(Math.PI / 4));
$('btnCamView')?.addEventListener('click', () => {
  const name = renderer.cycleCameraPreset();
  $('btnCamView').textContent = `🎥 ${name}`;
});

let appMode = 'launcher'; // 'launcher' | 'campaign' | 'battle'
let launcherTab = 'campaign'; // 'campaign' | 'skirmish'
let playerGender = 'male';
let selectedScenarioId = SCENARIOS[0].id;

let campaignState = null;
let battleSource = 'skirmish'; // 'skirmish' | 'campaign'
let activeCampaignBattleId = null;
let pendingAftermath = null;

let sim = null;
let soundOn = true;
let audioCtx = null;
let cutinTimeout = null;
let commsTimeout = null;

const ui = {
  selectedIds: [],
  boxSelect: null,
  panDrag: null,
  faceDrag: null,
  keys: new Set(),
};

// === Procedural Web Audio SFX ===
function playSfx(kind) {
  if (!soundOn) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);

    if (kind === 'beam') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620 + Math.random() * 240, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.08);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.09);
    } else if (kind === 'missile') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.12);
    } else if (kind === 'slash') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1240, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.18);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now); osc.stop(now + 0.19);
    } else if (kind === 'boom') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.start(now); osc.stop(now + 0.30);
    } else if (kind === 'skill') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.09);
      osc.frequency.setValueAtTime(659.25, now + 0.18);
      osc.frequency.setValueAtTime(880, now + 0.27);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now); osc.stop(now + 0.56);
    }
  } catch (_) {}
}

// === Cut-in & Radio Comms ===
function showCutin(admiral, skill, isEnemy) {
  const el = $('cutin');
  el.classList.toggle('enemy', isEnemy);
  $('cutinImg').src = getCutinArtUrl(admiral.id, playerGender);
  $('cutinRank').textContent = `${admiral.rank.toUpperCase()} · ${admiral.name.toUpperCase()}`;
  $('cutinSkill').textContent = `✦ ${skill.name.toUpperCase()} ✦`;
  $('cutinQuote').textContent = `“${skill.quote}”`;
  el.classList.remove('hidden');
  clearTimeout(cutinTimeout);
  cutinTimeout = setTimeout(() => el.classList.add('hidden'), 2600);
}

function showComms(admiral, line) {
  const el = $('commsBox');
  if (!admiral) return;
  $('commsImg').src = getPortraitUrl(admiral.portrait);
  $('commsSpeaker').textContent = `${admiral.rank} ${admiral.name}`;
  $('commsLine').textContent = line;
  el.classList.remove('hidden');
  clearTimeout(commsTimeout);
  commsTimeout = setTimeout(() => el.classList.add('hidden'), 4200);
}

// === Campaign View & Strategic Operations ===
const campaignView = new CampaignView(
  $('campaignCanvas'),
  {
    canvas3d: $('campaignCanvas3d'),
    campaignScreen: $('campaignScreen'),
    campDeck: $('campDeck'),
    campDeckTitle: $('campDeckTitle'),
    campTurn: $('campTurn'),
    campCredits: $('campCredits'),
    campMinerals: $('campMinerals'),
    campFood: $('campFood'),
    campFoodBalance: $('campFoodBalance'),
    campSupply: $('campSupply'),
    campCrew: $('campCrew'),
    campPilotTraining: $('campPilotTraining'),
    campResearchStatus: $('campResearchStatus'),
    pendingBattleCount: $('pendingBattleCount'),
    btnEngageBattle: $('btnEngageBattle'),
    campBanner: $('campBanner'),
    onboardingGuide: $('onboardingGuide'),
    mapZoomLabel: $('mapZoomLabel'),
    campMapFooter: $('campMapFooter'),
    campDeckTabs: $('campDeckTabs'),
    campTabContent: $('campTabContent'),
  },
  {
    onOpenCodex(tab = 'ships', focusShipId = null) {
      codexView.open(campaignState, tab, focusShipId);
    },
    onRecruitAce(aceId) {
      if (!campaignState) return;
      const res = recruitAce(campaignState, aceId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      const nm = res.ace?.name || res.officer?.name || aceId;
      campaignView.setBanner(`✈ Unique Fighter Ace ${nm} joined your Carrier Air-Wing Corps!`, 'good');
      playSfx('skill');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onHireGenericAdmiral() {
      if (!campaignState) return;
      const res = hireGenericAdmiral(campaignState);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Commissioned generic officer ${res.officer?.name || 'Captain'} (1-fleet cap, standard stats).`, 'info');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onHireGenericPilot() {
      if (!campaignState) return;
      const res = hireGenericPilot(campaignState);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Hired generic wing pilot ${res.pilot?.name || 'Pilot'} (+5% air-wing bonus).`, 'info');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onMoveFleet(fleetId, destSectorId) {
      if (!campaignState) return;
      const res = moveFleet(campaignState, fleetId, destSectorId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.markProgress('movedFleet');
      if (res.battleQueued && res.battle) {
        campaignView.setBanner(`⚔ Contact at ${res.battle.sectorName}! Click "Engage Battle" to command the fleet action.`, 'warn');
      } else if (res.captured) {
        campaignView.setBanner(`Sector ${campaignState.sectors[destSectorId]?.name} secured by Eden Coalition!`, 'good');
      } else {
        campaignView.setBanner(`Fleet moved to ${campaignState.sectors[destSectorId]?.name}.`, 'info');
      }
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onLoadWing(fleetId, divId, wingTypeId) {
      if (!campaignState) return;
      const res = loadCarrierWing(campaignState, fleetId, divId, wingTypeId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.markProgress('loadedOrDrilled');
      const wst = SHIP_TYPES[wingTypeId];
      campaignView.setBanner(`Loaded ${wst?.name || wingTypeId} wing into Hangar Bay${res.source === 'reserve' ? ' (from Reserve Wings)' : ''}!`, 'good');
      playSfx('skill');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onUnloadWing(fleetId, divId, wingIdx) {
      if (!campaignState) return;
      const res = unloadCarrierWing(campaignState, fleetId, divId, wingIdx);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      const wst = SHIP_TYPES[res.wingTypeId];
      campaignView.setBanner(`Unloaded ${wst?.name || res.wingTypeId || 'wing'} to Reserve Wings.`, 'info');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onCommissionFlagship(admiralId, fleetId) {
      if (!campaignState) return;
      const res = commissionFlagship(campaignState, admiralId, fleetId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.markProgress('loadedOrDrilled');
      const fsName = SHIP_TYPES[res.flagshipId]?.name || res.flagshipId || 'Flagship';
      campaignView.setBanner(`★ Commissioned Unique Flagship ${fsName} into ${res.fleetId === 'reserve' ? 'Reserve' : 'fleet'}!`, 'good');
      playSfx('skill');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onBuildShip(sectorId, shipTypeId, targetFleetId) {
      if (!campaignState) return;
      const res = buildShip(campaignState, sectorId, shipTypeId, targetFleetId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      const st = SHIP_TYPES[shipTypeId];
      campaignView.setBanner(`Commissioned ${st?.name || shipTypeId} (${res.placedIn === 'reserve' ? 'placed in Reserve' : 'added to fleet'}).`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onUpgradeSector(sectorId, kind) {
      if (!campaignState) return;
      const res = upgradeSector(campaignState, sectorId, kind);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.markProgress('upgradedSector');
      campaignView.setBanner(`${res.sector.name}: upgraded ${kind} to Lv.${res.level}!`, 'good');
      playSfx('skill');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onUpgradeDoctrine(kind) {
      if (!campaignState) return;
      const res = upgradeFleetDoctrine(campaignState, kind);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Fleet Doctrine Refit: ${kind.replace('_', ' ')} upgraded to Mk ${res.level}!`, 'good');
      playSfx('skill');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onOpenTechTree() {
      if (campaignState) techTreeView.open(campaignState);
    },
    onExploreSector(sectorId) {
      if (campaignState) exploreView.open(campaignState, sectorId);
    },
    onRebuildEarth(projectId) {
      if (!campaignState) return;
      const res = rebuildEarthProject(campaignState, projectId);
      if (!res.ok) { campaignView.setBanner(res.error, 'warn'); return; }
      playSfx('skill');
      campaignView.setBanner(`Planet Earth Rebuilding: ${res.project.name} done (${res.progress}% — ${res.stage.name})!`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
      updateStoryBadge();
    },
    onCreateFleet(sectorId, admiralId, divIds, callsign, formation) {
      if (!campaignState) return;
      const res = createFleet(campaignState, sectorId, admiralId, divIds, { callsign, formation });
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.selectedReserveIds.clear();
      campaignView.selectedFleetId = res.fleet.id;
      campaignView.setBanner(`Commissioned ${res.fleet.callsign} at ${campaignState.sectors[sectorId]?.name}.`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onDisbandFleet(fleetId) {
      if (!campaignState) return;
      const res = disbandFleet(campaignState, fleetId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Disbanded fleet (${res.returnedDivisions} divisions moved to Reserve).`, 'info');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onAssignDivision(fromFleetId, divId, toFleetId) {
      if (!campaignState) return;
      const res = assignDivisionToFleet(campaignState, fromFleetId, divId, toFleetId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onSetDivisionPilotMode(fleetId, divId, mode) {
      if (!campaignState) return;
      const res = setDivisionPilotMode(campaignState, fleetId, divId, mode);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Carrier wing switched to ${mode === 'ai' ? 'AI Substitute (50%)' : 'Human Pilots'}.`, 'info');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onAssignAdmiral(fleetId, officerId) {
      if (!campaignState) return;
      const res = assignAdmiral(campaignState, fleetId, officerId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        campaignView.render(campaignState);
        return;
      }
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onAssignAce(fleetId, divId, officerId) {
      if (!campaignState) return;
      const res = assignAce(campaignState, fleetId, divId, officerId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        campaignView.render(campaignState);
        return;
      }
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onRecruitCrew(amount) {
      if (!campaignState) return;
      const res = recruitCrew(campaignState, amount);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Recruited +${amount} crew (Pool: ${res.crewPool}).`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onTrainPilots(intensity) {
      if (!campaignState) return;
      const res = trainPilots(campaignState, intensity);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.markProgress('loadedOrDrilled');
      campaignView.setBanner(`Carrier pilot drills complete (+${res.gain}%, now ${res.pilotTraining}%).`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onPromoteOfficer(officerId) {
      if (!campaignState) return;
      const res = promoteOfficer(campaignState, officerId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Promoted ${campaignState.officers[officerId]?.name} to ${res.rank.name}!`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onGrantStipend(officerId) {
      if (!campaignState) return;
      const res = grantStipend(campaignState, officerId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Stipend granted to ${campaignState.officers[officerId]?.name} (Loyalty: ${res.loyalty}).`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onSetSatoLogistics(active) {
      if (!campaignState) return;
      setSatoLogistics(campaignState, active);
      campaignView.setBanner(`Sato global logistics ${active ? 'enabled (+50% agriculture)' : 'standby'}.`, 'info');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onRecruitTalent(talentId) {
      if (!campaignState) return;
      const res = recruitTalent(campaignState, talentId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`${res.officer.name} joined the Eden Coalition!`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onRecruitPrisoner(admiralId) {
      if (!campaignState) return;
      const res = recruitPrisoner(campaignState, admiralId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`${res.officer.name} joined Eden Coalition as an Admiral!`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onStartResearch(techId) {
      if (!campaignState) return;
      const res = startResearch(campaignState, techId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`R&D initiated: ${res.tech.name}.`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onDiplomacy(factionId, action) {
      if (!campaignState) return;
      const res = diplomacyAction(campaignState, factionId, action);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Syndicate diplomacy updated (Relations: ${campaignState.relations.syndicate}, Treaty: ${campaignState.treaties.syndicate.toUpperCase()}).`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onEspionage(action, targetId) {
      if (!campaignState) return;
      const res = espionageAction(campaignState, action, targetId);
      if (!res.ok) {
        campaignView.setBanner(res.error, 'warn');
        return;
      }
      campaignView.setBanner(`Intelligence operation (${action}) executed successfully.`, 'good');
      saveCampaignToStorage(campaignState);
      campaignView.render(campaignState);
    },
    onEngageBattle(battleId) {
      engageCampaignBattle(battleId);
    },
  },
);

$('campDeckTabs').querySelectorAll('.camp-tab').forEach((btn) => {
  btn.onclick = () => {
    campaignView.activeTab = btn.dataset.tab;
    campaignView.updateDrawerTitle();
    if (campaignState) campaignView.render(campaignState);
  };
});

$('btnGalaxyView')?.addEventListener('click', () => campaignView.closeDrawer({ returnGalaxy: true }));
$('btnCloseDrawer')?.addEventListener('click', () => campaignView.closeDrawer({ returnGalaxy: true }));
$('btnQuickOfficers')?.addEventListener('click', () => campaignView.openDrawer('officers'));
$('btnQuickDiplo')?.addEventListener('click', () => campaignView.openDrawer('diplo'));
$('btnQuickLog')?.addEventListener('click', () => campaignView.openDrawer('log'));

$('btnMapZoomOut')?.addEventListener('click', () => campaignView.zoomMapBy(0.8));
$('btnMapZoomIn')?.addEventListener('click', () => campaignView.zoomMapBy(1.25));
$('btnMapRotLeft')?.addEventListener('click', () => campaignView.rotateMapBy(-0.35));
$('btnMapRotRight')?.addEventListener('click', () => campaignView.rotateMapBy(0.35));
$('btnMapFit')?.addEventListener('click', () => campaignView.fitMap());
$('btnMapFocus')?.addEventListener('click', () => campaignView.focusMapSelection());

window.__fleetApp = { campaignView, starMap3D: campaignView.starMap3D };

// === Mode Switching ===
function showLauncher() {
  appMode = 'launcher';
  sim = null;
  techTreeView.close();
  codexView.close();
  storyView.close();
  exploreView.close();
  stopShipTurntable();
  campaignView.stopStarMap();
  $('launcher').classList.remove('hidden');
  $('campaignScreen').classList.add('hidden');
  $('resultModal').classList.add('hidden');
  $('topBar').classList.add('hidden');
  $('fleetRoster').classList.add('hidden');
  $('cmdDeck').classList.add('hidden');
  $('cutin').classList.add('hidden');
  $('commsBox').classList.add('hidden');
  refreshContinueBanner();
}

function enterCampaignScreen(state) {
  campaignState = state;
  playerGender = state.playerGender || playerGender;
  syncGenderButtons();
  appMode = 'campaign';
  sim = null;

  $('launcher').classList.add('hidden');
  $('resultModal').classList.add('hidden');
  $('topBar').classList.add('hidden');
  $('fleetRoster').classList.add('hidden');
  $('cmdDeck').classList.add('hidden');
  $('cutin').classList.add('hidden');
  $('commsBox').classList.add('hidden');
  $('campaignScreen').classList.remove('hidden');

  if (!campaignView.selectedFleetId) {
    const firstEden = campaignState.fleets.find((f) => f.faction === 'eden');
    if (firstEden) {
      campaignView.selectedFleetId = firstEden.id;
      campaignView.selectedSectorId = firstEden.sectorId;
    }
  }
  saveCampaignToStorage(campaignState);
  campaignView.closeDrawer({ returnGalaxy: true, instant: true });
  campaignView.render(campaignState);
  campaignView.startStarMap();
  window.__fleetApp = { campaignView, starMap3D: campaignView.starMap3D };
  updateStoryBadge();
}

function syncGenderButtons() {
  $('genderRow').querySelectorAll('.choice-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.gender === playerGender);
  });
}

function setLauncherTab(tab) {
  launcherTab = tab;
  $('tabCampaign').classList.toggle('active', tab === 'campaign');
  $('tabCampaign').setAttribute('aria-selected', String(tab === 'campaign'));
  $('tabSkirmish').classList.toggle('active', tab === 'skirmish');
  $('tabSkirmish').setAttribute('aria-selected', String(tab === 'skirmish'));

  $('panelCampaign').classList.toggle('hidden', tab !== 'campaign');
  $('panelSkirmish').classList.toggle('hidden', tab !== 'skirmish');
  $('skirmishLaunchActions').classList.toggle('hidden', tab !== 'skirmish');
}

function refreshContinueBanner() {
  const has = hasCampaignSave();
  $('btnContinueCampaign').classList.toggle('hidden', !has);
  const meta = $('continueSaveMeta');
  if (has) {
    const loaded = loadCampaignFromStorage();
    if (loaded.ok) {
      const s = loaded.state;
      const edenSectors = Object.values(s.sectors).filter((x) => x.owner === 'eden').length;
      meta.textContent = `Saved Campaign: Turn ${s.turn} · ${edenSectors}/18 Sectors · ${Math.round(s.credits)} Credits`;
      meta.classList.remove('hidden');
      return;
    }
  }
  meta.classList.add('hidden');
}

// === Launcher Event Wiring ===
$('tabCampaign').onclick = () => setLauncherTab('campaign');
$('tabSkirmish').onclick = () => setLauncherTab('skirmish');

$('genderRow').querySelectorAll('.choice-btn').forEach((btn) => {
  btn.onclick = () => {
    playerGender = btn.dataset.gender;
    syncGenderButtons();
  };
});

$('btnNewCampaign').onclick = () => {
  const fresh = createCampaignState({ playerGender });
  campaignView.resetSelections();
  campaignView.setBanner('Galactic Campaign started! Command Eden Coalition across 18 star sectors (incl. Rebuilding Planet Earth).', 'info');
  enterCampaignScreen(fresh);
};

$('btnContinueCampaign').onclick = () => {
  const loaded = loadCampaignFromStorage();
  if (!loaded.ok) {
    $('launcherSaveStatus').textContent = loaded.error;
    $('launcherSaveStatus').className = 'save-status err';
    return;
  }
  campaignView.resetSelections();
  campaignView.setBanner(`Resumed campaign at Turn ${loaded.state.turn}.`, 'info');
  enterCampaignScreen(loaded.state);
};

function handleImportJsonText(text, targetStatusEl = null) {
  const res = importSaveJson(text);
  if (!res.ok) {
    if (targetStatusEl) {
      targetStatusEl.textContent = res.error;
      targetStatusEl.className = 'save-status err';
    } else {
      campaignView.setBanner(res.error, 'danger');
    }
    return false;
  }
  if (targetStatusEl) {
    targetStatusEl.textContent = `Loaded Turn ${res.state.turn}!`;
    targetStatusEl.className = 'save-status ok';
  }
  campaignView.resetSelections();
  campaignView.setBanner(`Imported campaign save (Turn ${res.state.turn}).`, 'good');
  enterCampaignScreen(res.state);
  return true;
}

$('btnLoadJsonPaste').onclick = () => {
  handleImportJsonText($('jsonPasteInput').value, $('launcherSaveStatus'));
};

$('saveFileInput').onchange = async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  handleImportJsonText(text, $('launcherSaveStatus'));
  ev.target.value = '';
};

$('campImportFile').onchange = async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  handleImportJsonText(text, null);
  ev.target.value = '';
};

$('btnCampMenu').onclick = () => {
  if (campaignState) saveCampaignToStorage(campaignState);
  showLauncher();
};

$('btnSaveBrowser').onclick = () => {
  if (!campaignState) return;
  const res = saveCampaignToStorage(campaignState);
  campaignView.setBanner(res.ok ? `Saved Turn ${campaignState.turn} to browser storage.` : res.error, res.ok ? 'good' : 'danger');
};

$('btnExportJson').onclick = () => {
  if (!campaignState) return;
  const json = exportSaveJson(campaignState);
  $('jsonPasteInput').value = json;
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlight-campaign-turn-${campaignState.turn}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (_) {}
  campaignView.setBanner(`Exported Turn ${campaignState.turn} JSON save.`, 'good');
};

$('btnNextTurn').onclick = () => {
  if (!campaignState) return;
  const prevRuess = campaignState.ruessUnlocked;
  const prevGen = campaignState.retiredGeneralUnlocked;
  const prevUnlocked = new Set(campaignState.research.unlocked);
  const res = stepTurn(campaignState);
  if (!res.ok) {
    campaignView.setBanner(res.error, 'warn');
    return;
  }
  saveCampaignToStorage(campaignState);
  const netCredits = res.economy.creditsGain - res.economy.creditsUpkeep;
  const netFood = res.economy.foodProduced - res.economy.foodUpkeep;
  showTurnBanner(res.turn, `${netCredits >= 0 ? '+' : ''}${netCredits} Cr · +${res.economy.mineralsGain} Min · +${res.rpGain} RP`);
  showResourceDeltas({ netCredits, mineralsGain: res.economy.mineralsGain, netFood, rpGain: res.rpGain });

  const newTechId = campaignState.research.unlocked.find((id) => !prevUnlocked.has(id));
  if (res.defections && res.defections.length > 0) {
    campaignView.setBanner(`⚠ BETRAYAL! ${res.defections.join(', ')} defected to Queen Vespera!`, 'danger');
    showEventToast({
      imgUrl: getEventArtUrl('defection_temptation'),
      tag: 'BETRAYAL & DEFECTION',
      title: `${res.defections.join(', ')} Defected!`,
      desc: 'Lured by Queen Vespera’s wealth and occupied-world fiefdoms, they now command Chimera fleets.',
    });
  } else if (!prevRuess && campaignState.ruessUnlocked) {
    showEventToast({
      imgUrl: getEventArtUrl('ruess_returns'),
      tag: 'HIDDEN RESEARCHER UNLOCKED',
      title: 'Prof. Hal Ruess Returns!',
      desc: 'R&D speed boosted to 1.65×! Tier 3 Apex techs (Hyperion Kai & Resonance Breakers) are now open!',
    });
  } else if (!prevGen && campaignState.retiredGeneralUnlocked) {
    showEventToast({
      imgUrl: getEventArtUrl('retired_general_awakens'),
      tag: 'HIDDEN LEGEND UNLOCKED',
      title: 'The Retired General Takes Command!',
      desc: 'The supreme Commander-in-Chief Emeritus has emerged from retirement to join Eden’s active roster.',
    });
  } else if (newTechId) {
    showEventToast({
      imgUrl: getTechArtUrl(newTechId),
      tag: 'TECHNOLOGY BREAKTHROUGH',
      title: `${newTechId.replace(/_/g, ' ').toUpperCase()} Unlocked!`,
      desc: 'Open the Visual Tech Tree (T) to inspect newly unlocked hulls and doctrines.',
    });
  }

  if (res.defections && res.defections.length > 0) {
    // Banner already set above
  } else if (campaignState.pendingBattles.length > 0) {
    const first = campaignState.pendingBattles[0];
    campaignView.setBanner(`⚔ Battle pending at ${first.sectorName}! Click "Engage Battle" to command.`, 'warn');
  } else {
    campaignView.setBanner(
      `Turn ${res.turn}: +${netCredits} Cr, +${res.economy.mineralsGain} Min, Food ${res.economy.foodProduced}/${res.economy.foodUpkeep} upkeep, +${res.rpGain} RP.`,
      'info',
    );
  }
  campaignView.render(campaignState);
  updateStoryBadge();
  if (techTreeView.isOpen) techTreeView.render(campaignState);
};

$('btnEngageBattle').onclick = () => {
  if (!campaignState || campaignState.pendingBattles.length === 0) return;
  engageCampaignBattle(campaignState.pendingBattles[0].id);
};

// === Beta Skirmish Setup ===
function renderScenarioCards() {
  const list = $('scenarioList');
  list.innerHTML = '';
  for (const sc of SCENARIOS) {
    const btn = document.createElement('button');
    btn.className = 'scenario-card' + (sc.id === selectedScenarioId ? ' active' : '');
    btn.dataset.scenarioId = sc.id;
    const artKey = SCENARIO_ART_MAP[sc.id] || 'scen_corridor';
    btn.innerHTML = `
      <div class="sc-flex">
        <img class="sc-thumb" src="${getScenarioArtUrl(artKey)}" alt="${sc.name}">
        <div class="sc-body">
          <div class="sc-top">
            <strong>${sc.name}</strong>
            <span class="sc-tag">${sc.tag}</span>
          </div>
          <p>${sc.desc}</p>
        </div>
      </div>`;
    btn.onclick = () => {
      selectedScenarioId = sc.id;
      renderScenarioCards();
    };
    list.appendChild(btn);
  }
}

function buildFormationButtons() {
  const grid = $('formationGrid');
  grid.innerHTML = '';
  for (const fid of FORMATION_ORDER) {
    const f = FORMATIONS[fid];
    const btn = document.createElement('button');
    btn.className = 'form-btn';
    btn.dataset.form = fid;
    btn.title = f.desc;
    btn.innerHTML = `${f.key} ${f.short}`;
    btn.onclick = () => {
      if (!sim || ui.selectedIds.length === 0) return;
      sim.setFormation(ui.selectedIds, fid);
      refreshCommandDeck();
    };
    grid.appendChild(btn);
  }
}

// === Start Tactical Battle (Skirmish or Campaign) ===
function launchBattleSim(scenarioConfig, source = 'skirmish') {
  battleSource = source;
  pendingAftermath = null;
  appMode = 'battle';

  sim = new FleetBattleSim(scenarioConfig, playerGender, {
    onCutin: showCutin,
    onComms: showComms,
    onSfx: playSfx,
    onEnd: showResult,
  });

  // Preload widescreen anime cut-in banners for every admiral in this battle so Q triggers instantaneously
  const cutinPreload = (window._cutinPreload = window._cutinPreload || new Map());
  for (const fl of sim.fleets) {
    const cu = getCutinArtUrl(fl.admiral?.id, playerGender);
    if (cu && !cutinPreload.has(cu)) {
      const pi = new Image();
      pi.src = cu;
      cutinPreload.set(cu, pi);
    }
  }

  const firstEden = sim.fleets.find((f) => f.faction === 'eden');
  ui.selectedIds = firstEden ? [firstEden.id] : [];
  renderer.centerOn(sim);

  $('launcher').classList.add('hidden');
  $('campaignScreen').classList.add('hidden');
  techTreeView.close();
  codexView.close();
  storyView.close();
  exploreView.close();
  stopShipTurntable();
  campaignView.stopStarMap();
  $('resultModal').classList.add('hidden');
  $('topBar').classList.remove('hidden');
  $('fleetRoster').classList.remove('hidden');
  $('cmdDeck').classList.remove('hidden');
  $('hudScenarioName').textContent = (scenarioConfig.name || 'TACTICAL ENGAGEMENT').toUpperCase();
  $('hudEnemyFactionLabel').textContent = sim.enemyFaction === 'syndicate' ? 'FREE BELT SYNDICATE' : 'VESPERA ARMADA';

  setSpeed(1);
  setPaused(false);
  refreshRoster();
  refreshCommandDeck();

  const leadAdm = firstEden?.admiral || sim.admirals.player;
  showComms(
    leadAdm,
    sim.enemyFaction === 'syndicate'
      ? 'Free Belt Syndicate corsairs spotted! Watch our flanks and break their line!'
      : 'All Eden fleets, battle stations! Break Vespera’s formation and hold the corridor!',
  );
}

function startBattle(scenarioId) {
  activeCampaignBattleId = null;
  const sc = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  launchBattleSim(sc, 'skirmish');
}

function engageCampaignBattle(battleId) {
  if (!campaignState) return;
  const cfg = buildBattleConfigFromCampaign(campaignState, battleId);
  if (!cfg) {
    campaignView.setBanner('Could not build tactical battle configuration.', 'warn');
    return;
  }
  activeCampaignBattleId = battleId;
  launchBattleSim(cfg, 'campaign');
}

function showResult(winner, aftermath) {
  pendingAftermath = aftermath || sim?.getAftermathSummary() || { winner };
  const isWin = winner === 'eden';
  const enemyLabel = sim?.enemyFaction === 'syndicate' ? 'FREE BELT SYNDICATE' : 'CHIMERA';
  const resBanner = $('resBannerImg');
  if (resBanner) resBanner.src = getEventArtUrl(isWin ? 'victory_eden' : 'defeat_retreat');
  $('resTag').textContent = isWin ? 'SECTOR SECURED' : 'FLEET RETREAT';
  $('resTitle').textContent = isWin ? 'VICTORY FOR EDEN' : `${enemyLabel} ADVANCES`;
  $('resDesc').textContent = isWin
    ? `Enemy forces were shattered. Eden holds the field!`
    : 'Our line broke under hostile assault. Regroup, adjust formations, and counterattack!';
  const edenLeft = sim ? sim.totalShips('eden') : 0;
  const enemyLeft = sim ? sim.totalShips('enemy') : 0;
  const enemyLost = sim ? Math.max(0, sim.stats.enemyStartShips - enemyLeft) : 0;
  $('resStats').innerHTML = `
    <div class="res-stat"><span>BATTLE DURATION</span><strong>${formatTime(sim ? sim.time : 0)}</strong></div>
    <div class="res-stat"><span>EDEN SHIPS REMAINING</span><strong>${edenLeft} / ${sim ? sim.stats.edenStartShips : 0}</strong></div>
    <div class="res-stat"><span>${enemyLabel} SHIPS DESTROYED</span><strong>${enemyLost}</strong></div>
    <div class="res-stat"><span>FLANK &amp; REAR STRIKES</span><strong>${sim ? sim.stats.flankHits : 0}</strong></div>`;

  const isCamp = battleSource === 'campaign';
  $('btnReturnCampaign').classList.toggle('hidden', !isCamp);
  $('btnReplay').classList.toggle('hidden', isCamp);
  $('btnBackScenarios').classList.toggle('hidden', isCamp);
  $('resultModal').classList.remove('hidden');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// === HUD Sync ===
let rosterCompactOverride = null; // null = auto (>=6 fleets), true/false = user toggle

function refreshRoster() {
  if (!sim) return;
  const el = $('fleetRoster');
  const prevScroll = el.scrollTop;
  el.innerHTML = '';

  const edens = sim.fleets.filter((f) => f.faction === 'eden');
  const allAliveIds = edens.filter((f) => sim.fleetAlive(f)).map((f) => f.id);
  const compact = rosterCompactOverride !== null ? rosterCompactOverride : edens.length >= 6;
  el.classList.toggle('roster-compact', compact);

  const head = document.createElement('div');
  head.className = 'roster-head';
  const allBtn = document.createElement('button');
  allBtn.className = 'mini-btn roster-all-btn';
  allBtn.textContent = ui.selectedIds.length === allAliveIds.length && allAliveIds.length > 1
    ? `✓ All ${allAliveIds.length} Fleets (F)`
    : `All ${allAliveIds.length} Fleets (F)`;
  allBtn.onclick = () => {
    ui.selectedIds = allAliveIds;
    refreshRoster();
    refreshCommandDeck();
  };
  const togBtn = document.createElement('button');
  togBtn.className = 'mini-btn roster-toggle-btn';
  togBtn.title = compact ? 'Switch to Full Roster Cards' : 'Switch to Compact Roster';
  togBtn.textContent = compact ? '▤' : '≡';
  togBtn.onclick = () => {
    rosterCompactOverride = !compact;
    refreshRoster();
  };
  head.append(allBtn, togBtn);
  el.appendChild(head);

  for (const f of edens) {
    const alive = sim.fleetAlive(f);
    const card = document.createElement('div');
    card.className = 'roster-card'
      + (ui.selectedIds.includes(f.id) ? ' selected' : '')
      + (!alive ? ' dead' : '');
    const hpPct = Math.round(sim.fleetHpRatio(f) * 100);
    const morPct = Math.round(f.morale);
    const admName = escapeHtml(f.admiral.name);
    const admRank = escapeHtml(f.admiral.rank);
    card.innerHTML = `
      <img src="${getPortraitUrl(f.admiral.portrait)}" alt="${admName}">
      <div class="roster-meta">
        <div class="r-top"><span>${admName}</span><span>${sim.fleetShips(f)}</span></div>
        <div class="r-sub">${admRank} · ${FORMATIONS[f.formation].short}${f.isDetached ? ' · WING' : ''}</div>
        <div class="roster-bars">
          <span><i style="width:${hpPct}%;background:#52d6ff"></i></span>
          <span><i style="width:${morPct}%;background:#f5cc6c"></i></span>
          <span><i style="width:${Math.round(f.cp)}%;background:#c48bff"></i></span>
        </div>
      </div>`;
    card.onclick = (ev) => {
      if (ev.shiftKey) {
        if (ui.selectedIds.includes(f.id)) ui.selectedIds = ui.selectedIds.filter((i) => i !== f.id);
        else ui.selectedIds.push(f.id);
      } else {
        ui.selectedIds = [f.id];
        renderer.cam.x = f.x;
        renderer.cam.y = f.y;
      }
      refreshRoster();
      refreshCommandDeck();
    };
    el.appendChild(card);
  }
  el.scrollTop = prevScroll;
}

function refreshCommandDeck() {
  if (!sim) return;
  const primary = sim.fleets.find((f) => ui.selectedIds.includes(f.id) && sim.fleetAlive(f))
    || sim.fleets.find((f) => f.faction === 'eden' && sim.fleetAlive(f));
  if (!primary) return;

  $('selPortrait').src = getPortraitUrl(primary.admiral.portrait);
  $('selName').textContent = primary.admiral.name;
  $('selRank').textContent = `${primary.admiral.rank} (${primary.admiral.maxFleets} Flt)`;
  $('selTitle').textContent = `${primary.callsign} · ${primary.admiral.title || primary.admiral.specialty || ''}`;

  const hpPct = Math.round(sim.fleetHpRatio(primary) * 100);
  $('barHull').style.width = hpPct + '%';
  $('valHull').textContent = hpPct + '%';
  $('barMorale').style.width = Math.round(primary.morale) + '%';
  $('valMorale').textContent = Math.round(primary.morale);
  $('barSupply').style.width = Math.round(primary.supply) + '%';
  $('valSupply').textContent = Math.round(primary.supply);

  const divs = $('cmdDivisions');
  divs.innerHTML = '';
  for (const d of primary.divisions) {
    const ships = d.alive ? Math.max(1, Math.ceil((d.hp / d.maxHp) * d.spec.shipsPerDiv)) : 0;
    const chip = document.createElement('div');
    chip.className = 'div-chip' + (!d.alive ? ' destroyed' : '');
    chip.innerHTML = `
      <div class="d-top-flex">
        <img class="d-ship-art" src="${getShipCardArtUrl(d.typeId)}" alt="" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(d.spec?.artKey)}'">
        <div class="d-top-meta">
          <div class="d-role">${d.spec.role}${d.spec.aegis ? ' · AEGIS' : ''}${d.equippedAceId ? ' · ACE' : ''}</div>
          <div class="d-name">${d.spec.name}</div>
          <div class="d-cnt">${ships} units${d.maxShield ? ` · SHD ${Math.round(d.shield)}` : ''}</div>
        </div>
      </div>
      <div class="d-bar"><i style="width:${Math.round((d.hp / d.maxHp) * 100)}%"></i></div>`;
    divs.appendChild(chip);
  }

  $('formationGrid').querySelectorAll('.form-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.form === primary.formation);
  });

  const sk = primary.admiral.skill;
  const ready = sk && primary.cp >= sk.cost;
  const skBtn = $('btnSkill');
  skBtn.disabled = !ready;
  skBtn.classList.toggle('ready', Boolean(ready));
  $('btnSkillLabel').textContent = sk ? sk.name : 'Command Skill';
  $('btnSkillCp').textContent = sk ? `${Math.floor(primary.cp)}/${sk.cost} CP` : '—';

  const canDetach = !primary.isDetached
    && primary.divisions.some((d) => d.alive && d.spec.detachable)
    && primary.divisions.some((d) => d.alive && !d.spec.detachable);
  $('btnDetach').classList.toggle('hidden', primary.isDetached);
  $('btnDetach').disabled = !canDetach;
  $('btnRecall').classList.toggle('hidden', !primary.isDetached);
}

function setPaused(p) {
  if (!sim) return;
  sim.paused = p;
  $('btnPause').classList.toggle('paused', p);
  $('btnPause').textContent = p ? '▶' : '⏸';
}

function setSpeed(s) {
  if (!sim) return;
  sim.speed = s;
  document.querySelectorAll('.spd-btn[data-spd]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.spd) === s);
  });
}

// === Tactical Button Wiring ===
$('btnLaunch').onclick = () => startBattle(selectedScenarioId);
$('btnReplay').onclick = () => startBattle(selectedScenarioId);
$('btnBackScenarios').onclick = () => {
  showLauncher();
  setLauncherTab('skirmish');
};
$('btnReturnCampaign').onclick = () => {
  if (!campaignState || !activeCampaignBattleId) {
    showLauncher();
    return;
  }
  const outcome = applyTacticalResult(campaignState, activeCampaignBattleId, pendingAftermath || { winner: sim?.winner || 'eden' });
  campaignView.markProgress('battled');
  activeCampaignBattleId = null;
  pendingAftermath = null;
  saveCampaignToStorage(campaignState);
  enterCampaignScreen(campaignState);
  if (outcome.victory) {
    campaignView.setBanner(`VICTORY! ${campaignState.outcomeReason}`, 'victory');
  } else if (outcome.defeat) {
    campaignView.setBanner(`DEFEAT: ${campaignState.outcomeReason}`, 'danger');
  } else if (outcome.capturedMutants && outcome.capturedMutants.length > 0) {
    campaignView.setBanner(`Victory! Captured evolved mutant admiral(s): ${outcome.capturedMutants.join(', ')}. Check Officers & Ranks -> Prisoners!`, 'good');
  } else {
    campaignView.setBanner(
      outcome.winner === 'eden'
        ? `Battle won at ${campaignState.sectors[outcome.sectorId]?.name}!`
        : `Fleets retreated from ${campaignState.sectors[outcome.sectorId]?.name}.`,
      outcome.winner === 'eden' ? 'good' : 'warn',
    );
  }
};
$('btnMenu').onclick = () => {
  if (sim) setPaused(true);
  if (battleSource === 'campaign' && campaignState) {
    enterCampaignScreen(campaignState);
  } else {
    showLauncher();
  }
};
$('btnZoomIn').onclick = () => { renderer.cam.zoom = Math.min(1.65, renderer.cam.zoom * 1.18); };
$('btnZoomOut').onclick = () => { renderer.cam.zoom = Math.max(0.42, renderer.cam.zoom / 1.18); };
$('btnZoomFit').onclick = () => { if (sim) renderer.centerOn(sim); };
$('btnPause').onclick = () => { if (sim) setPaused(!sim.paused); };
document.querySelectorAll('.spd-btn[data-spd]').forEach((b) => {
  b.onclick = () => { setSpeed(Number(b.dataset.spd)); setPaused(false); };
});
$('btnSound').onclick = () => {
  soundOn = !soundOn;
  $('btnSound').textContent = soundOn ? '🔊' : '🔇';
};
$('btnSkill').onclick = () => {
  if (!sim || ui.selectedIds.length === 0) return;
  sim.triggerSkill(ui.selectedIds[0]);
  refreshCommandDeck();
};
$('btnDetach').onclick = () => {
  if (!sim || ui.selectedIds.length === 0) return;
  const wing = sim.detachWing(ui.selectedIds[0]);
  if (wing) {
    ui.selectedIds = [wing.id];
    refreshRoster();
    refreshCommandDeck();
  }
};
$('btnRecall').onclick = () => {
  if (!sim || ui.selectedIds.length === 0) return;
  const parent = sim.recallWing(ui.selectedIds[0]);
  if (parent) {
    ui.selectedIds = [parent.id];
    refreshRoster();
    refreshCommandDeck();
  }
};

// === Mouse & Keyboard Controls (Tactical Battle) ===
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  if (appMode !== 'battle' || !sim) return;
  if (e.button === 0) {
    if (e.shiftKey) {
      ui.boxSelect = { x1: e.clientX, y1: e.clientY, x2: e.clientX, y2: e.clientY };
    } else {
      ui.panDrag = {
        sx: e.clientX, sy: e.clientY,
        lastX: e.clientX, lastY: e.clientY,
        moved: false,
      };
    }
  } else if (e.button === 2) {
    const w = renderer.screenToWorld(e.clientX, e.clientY);
    ui.faceDrag = { sx: e.clientX, sy: e.clientY, ex: e.clientX, ey: e.clientY, wx: w.x, wy: w.y };
  }
});

window.addEventListener('mousemove', (e) => {
  if (appMode !== 'battle') return;
  if (ui.boxSelect) {
    ui.boxSelect.x2 = e.clientX;
    ui.boxSelect.y2 = e.clientY;
  }
  if (ui.panDrag) {
    const dx = e.clientX - ui.panDrag.lastX;
    const dy = e.clientY - ui.panDrag.lastY;
    if (Math.hypot(e.clientX - ui.panDrag.sx, e.clientY - ui.panDrag.sy) > 7) {
      ui.panDrag.moved = true;
    }
    if (ui.panDrag.moved) {
      // Sato's Harvest-style smooth 360° spherical orbit on left-drag!
      if (renderer.orbitDrag) renderer.orbitDrag(dx, dy);
      else {
        renderer.cam.x -= dx / renderer.cam.zoom;
        renderer.cam.y -= dy / renderer.cam.zoom;
      }
    }
    ui.panDrag.lastX = e.clientX;
    ui.panDrag.lastY = e.clientY;
  }
  if (ui.faceDrag) {
    ui.faceDrag.ex = e.clientX;
    ui.faceDrag.ey = e.clientY;
  }
});

window.addEventListener('mouseup', (e) => {
  if (appMode !== 'battle' || !sim) return;
  if (e.button === 0 && ui.boxSelect) {
    const b = ui.boxSelect;
    ui.boxSelect = null;
    const p1 = renderer.screenToWorld(Math.min(b.x1, b.x2), Math.min(b.y1, b.y2));
    const p2 = renderer.screenToWorld(Math.max(b.x1, b.x2), Math.max(b.y1, b.y2));
    const hits = sim.fleets
      .filter((f) => f.faction === 'eden' && sim.fleetAlive(f) && f.x >= p1.x && f.x <= p2.x && f.y >= p1.y && f.y <= p2.y)
      .map((f) => f.id);
    if (hits.length > 0) ui.selectedIds = hits;
    refreshRoster();
    refreshCommandDeck();
  } else if (e.button === 0 && ui.panDrag) {
    const pd = ui.panDrag;
    ui.panDrag = null;
    if (!pd.moved) {
      const w = renderer.screenToWorld(e.clientX, e.clientY);
      const edenHit = sim.fleets.find((f) => f.faction === 'eden' && sim.fleetAlive(f) && Math.hypot(f.x - w.x, f.y - w.y) < 76);
      if (edenHit) {
        if (e.shiftKey) {
          if (ui.selectedIds.includes(edenHit.id)) ui.selectedIds = ui.selectedIds.filter((i) => i !== edenHit.id);
          else ui.selectedIds.push(edenHit.id);
        } else {
          ui.selectedIds = [edenHit.id];
        }
        refreshRoster();
        refreshCommandDeck();
      } else if (ui.selectedIds.length > 0) {
        const enemyHit = sim.fleets.find((f) => sim.isHostile({ faction: 'eden' }, f) && sim.fleetAlive(f) && Math.hypot(f.x - w.x, f.y - w.y) < 88);
        if (enemyHit) sim.orderAttack(ui.selectedIds, enemyHit.id);
        else sim.orderMove(ui.selectedIds, w.x, w.y, null);
      }
    }
  } else if (e.button === 2 && ui.faceDrag) {
    const d = ui.faceDrag;
    ui.faceDrag = null;
    if (ui.selectedIds.length === 0) return;

    const enemyHit = sim.fleets.find((f) => sim.isHostile({ faction: 'eden' }, f) && sim.fleetAlive(f) && Math.hypot(f.x - d.wx, f.y - d.wy) < 88);
    if (enemyHit && Math.hypot(d.ex - d.sx, d.ey - d.sy) < 18) {
      sim.orderAttack(ui.selectedIds, enemyHit.id);
    } else {
      const dragLen = Math.hypot(d.ex - d.sx, d.ey - d.sy);
      const faceYaw = dragLen > 18 ? Math.atan2(d.ey - d.sy, d.ex - d.sx) : null;
      sim.orderMove(ui.selectedIds, d.wx, d.wy, faceYaw);
    }
  }
});

canvas.addEventListener('wheel', (e) => {
  if (appMode !== 'battle' || !sim) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    renderer.cam.zoom = Math.max(0.42, Math.min(1.65, renderer.cam.zoom * factor));
  } else {
    const px = (e.deltaX * 1.15) / renderer.cam.zoom;
    const py = (e.deltaY * 1.15) / renderer.cam.zoom;
    if (renderer.panByScreen) renderer.panByScreen(px, py);
    else {
      renderer.cam.x += px;
      renderer.cam.y += py;
    }
  }
}, { passive: false });

let minimapDragging = false;
function minimapWorldPoint(e) {
  const r = minimap.getBoundingClientRect();
  const wx = Math.max(0, Math.min(sim.arena.w, ((e.clientX - r.left) / r.width) * sim.arena.w));
  const wy = Math.max(0, Math.min(sim.arena.h, ((e.clientY - r.top) / r.height) * sim.arena.h));
  return { x: wx, y: wy };
}
minimap.addEventListener('contextmenu', (e) => e.preventDefault());
minimap.addEventListener('mousedown', (e) => {
  if (appMode !== 'battle' || !sim) return;
  const pt = minimapWorldPoint(e);
  if (e.button === 2) {
    if (ui.selectedIds.length > 0) sim.orderMove(ui.selectedIds, pt.x, pt.y, null);
  } else {
    minimapDragging = true;
    renderer.cam.x = pt.x;
    renderer.cam.y = pt.y;
  }
});
window.addEventListener('mousemove', (e) => {
  if (!minimapDragging || appMode !== 'battle' || !sim) return;
  const pt = minimapWorldPoint(e);
  renderer.cam.x = pt.x;
  renderer.cam.y = pt.y;
});
window.addEventListener('mouseup', () => { minimapDragging = false; });

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

window.addEventListener('keydown', (e) => {
  if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
  if (e.code === 'KeyH') {
    if (codexView.isOpen) codexView.close();
    else codexView.open(campaignState, appMode === 'battle' ? 'combat' : (appMode === 'launcher' ? 'quickstart' : 'ships'));
    return;
  }
  if (e.code === 'Escape' && codexView.isOpen) {
    codexView.close();
    return;
  }
  if (codexView.isOpen) return;
  if (appMode === 'campaign' && campaignState) {
    if (e.code === 'KeyT') {
      if (techTreeView.isOpen) techTreeView.close();
      else techTreeView.open(campaignState);
    } else if (e.code === 'Escape') {
      if (techTreeView.isOpen) techTreeView.close();
      else if (campaignView.drawerOpen) campaignView.closeDrawer({ returnGalaxy: true });
    }
    return;
  }
  if (appMode !== 'battle' || !sim) return;
  if (!$('launcher').classList.contains('hidden')) return;
  if (!$('campaignScreen').classList.contains('hidden')) return;
  if (!$('resultModal').classList.contains('hidden')) return;

  ui.keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); setPaused(!sim.paused); }
  else if (e.code === 'KeyC') {
    const name = renderer.cycleCameraPreset();
    if ($('btnCamView')) $('btnCamView').textContent = `🎥 ${name}`;
  } else if (e.code === 'KeyZ' || e.code === 'BracketLeft') {
    renderer.rotateBy?.(-Math.PI / 4);
  } else if (e.code === 'KeyX' || e.code === 'BracketRight') {
    renderer.rotateBy?.(Math.PI / 4);
  }
  else if (e.code >= 'Digit1' && e.code <= 'Digit5') {
    const idx = Number(e.code.slice(5)) - 1;
    sim.setFormation(ui.selectedIds, FORMATION_ORDER[idx]);
    refreshCommandDeck();
  } else if (e.code === 'KeyQ' && ui.selectedIds.length > 0) {
    sim.triggerSkill(ui.selectedIds[0]);
    refreshCommandDeck();
  } else if (e.code === 'KeyE' && ui.selectedIds.length > 0) {
    $('btnDetach').click();
  } else if (e.code === 'KeyR' && ui.selectedIds.length > 0) {
    $('btnRecall').click();
  } else if (e.code === 'KeyF') {
    ui.selectedIds = sim.fleets.filter((f) => f.faction === 'eden' && sim.fleetAlive(f)).map((f) => f.id);
    refreshRoster();
    refreshCommandDeck();
  } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
    renderer.cam.zoom = Math.min(1.65, renderer.cam.zoom * 1.15);
  } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
    renderer.cam.zoom = Math.max(0.42, renderer.cam.zoom / 1.15);
  } else if (e.code === 'Digit0') {
    renderer.centerOn(sim);
  } else if (e.code === 'Tab') {
    e.preventDefault();
    const edens = sim.fleets.filter((f) => f.faction === 'eden' && sim.fleetAlive(f));
    if (edens.length > 0) {
      const cur = edens.findIndex((f) => f.id === ui.selectedIds[0]);
      const next = edens[(cur + 1) % edens.length];
      ui.selectedIds = [next.id];
      renderer.cam.x = next.x;
      renderer.cam.y = next.y;
      refreshRoster();
      refreshCommandDeck();
    }
  }
});
window.addEventListener('keyup', (e) => ui.keys.delete(e.code));
window.addEventListener('resize', () => {
  renderer.resize();
  campaignView.starMap3D?.resize?.();
});

// === Main Loop ===
let lastTs = performance.now();
let hudTick = 0;

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (appMode === 'battle' && sim) {
    const pan = (560 / renderer.cam.zoom) * dt;
    let sx = 0, sy = 0;
    if (ui.keys.has('KeyW') || ui.keys.has('ArrowUp')) sy -= pan;
    if (ui.keys.has('KeyS') || ui.keys.has('ArrowDown')) sy += pan;
    if (ui.keys.has('KeyA') || ui.keys.has('ArrowLeft')) sx -= pan;
    if (ui.keys.has('KeyD') || ui.keys.has('ArrowRight')) sx += pan;
    if (sx !== 0 || sy !== 0) {
      if (renderer.panByScreen) renderer.panByScreen(sx, sy);
      else { renderer.cam.x += sx; renderer.cam.y += sy; }
    }

    sim.step(dt);
    renderer.render(sim, ui);

    hudTick += dt;
    if (hudTick >= 0.16) {
      hudTick = 0;
      const edenS = sim.totalShips('eden');
      const enemyS = sim.totalShips('enemy');
      const tot = Math.max(1, edenS + enemyS);
      $('hudClock').textContent = formatTime(sim.time);
      $('hudEdenShips').textContent = edenS;
      $('hudEnemyShips').textContent = enemyS;
      $('hudEdenBar').style.width = `${(edenS / tot) * 100}%`;
      $('hudEnemyBar').style.width = `${(enemyS / tot) * 100}%`;
      const mc = $('minimapCaption');
      if (mc) {
        const deg = Math.round(((((renderer.cam.yaw || 0) * 180) / Math.PI) % 360 + 360) % 360);
        const totalAlive = sim.fleets.filter((fl) => sim.fleetAlive(fl)).length;
        mc.textContent = `RADAR · ${totalAlive} FLTS · ${deg}°`;
      }
      refreshRoster();
      refreshCommandDeck();
    }
  } else if (appMode === 'campaign' && campaignState) {
    campaignView.updateMapZoomLabel();
  } else if (appMode === 'launcher') {
    renderer.renderShowcase?.(ts / 1000);
  }
  requestAnimationFrame(frame);
}

renderScenarioCards();
buildFormationButtons();
setLauncherTab('campaign');
refreshContinueBanner();
requestAnimationFrame(frame);
