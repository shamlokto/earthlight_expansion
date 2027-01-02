// Earthlight: Galactic Chronicles — Pure 3-Power ROTK Strategic Campaign Simulation
// Zero DOM/browser globals and zero ROM dependencies: safe for Node ESM & browser.
import {
  ACE_PROFILES,
  CHIMERA_ADMIRALS,
  COLONY_UPGRADES,
  DEDICATED_ACES,
  DEFAULT_EMBARKED_WINGS,
  EARTH_PROJECTS,
  FLAGSHIP_BY_ADMIRAL,
  FLEET_UPGRADES,
  GENERIC_ACE_PROFILE,
  LOCAL_SIM_MODULES,
  RESEARCHERS,
  SECTORS,
  SHIP_TYPES,
  SYNDICATE_ADMIRALS,
  TALENT_POOL,
  TECH_MAP,
  WARP_LANES,
  areSectorsAdjacent,
  getEarthStageInfo,
  getNeighbors,
  getNextRank,
  getRankInfo,
  makeCoreEdenAdmirals,
  resolveAceProfile,
} from './roster.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function createSeededRng(seed = 1337) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function nextStateRng(state) {
  let s = (state.rngState >>> 0) || 1337;
  s = (s * 1664525 + 1013904223) >>> 0;
  state.rngState = s;
  return s / 0x100000000;
}

function makeUid(state, prefix) {
  state.nextUid = (state.nextUid || 100) + 1;
  return `${prefix}_${state.nextUid}`;
}

function pushEvent(state, kind, text, meta = {}) {
  state.eventLog.unshift({
    turn: state.turn,
    kind,
    text,
    ...meta,
  });
  if (state.eventLog.length > 80) state.eventLog.length = 80;
}

function getDefaultEmbarkedWings(typeId) {
  const st = SHIP_TYPES[typeId];
  const slots = st?.hangarSlots || 0;
  if (slots <= 0) return [];
  const defaults = DEFAULT_EMBARKED_WINGS[typeId] || [];
  return defaults.slice(0, slots);
}

function findFlagshipLocation(state, flagshipTypeId) {
  for (const f of (state.fleets || [])) {
    for (const d of (f.divisions || [])) {
      if (d.typeId === flagshipTypeId) return { location: 'fleet', fleetId: f.id, division: d };
    }
  }
  for (const d of (state.reserveDivisions || [])) {
    if (d.typeId === flagshipTypeId) return { location: 'reserve', fleetId: 'reserve', division: d };
  }
  return null;
}

export function createDivisionSpec(state, typeId, options = {}) {
  const st = SHIP_TYPES[typeId];
  if (!st) return null;
  const slots = st.hangarSlots || 0;
  const embarkedWings = slots > 0
    ? (Array.isArray(options.embarkedWings)
      ? options.embarkedWings.filter((w) => SHIP_TYPES[w]?.class === 'fighter').slice(0, slots)
      : getDefaultEmbarkedWings(typeId))
    : [];
  return {
    id: makeUid(state, 'cdiv'),
    typeId,
    hp: st.hp,
    maxHp: st.hp,
    shield: st.shield || 0,
    pilotMode: 'human',
    equippedAceId: null,
    embarkedWings,
  };
}

function makeFleetObj(state, { faction, sectorId, admiralId, callsign, formation = 'spindle', divTypes = [], supply = 100, morale = 100 }) {
  const id = makeUid(state, 'cflt');
  const divisions = divTypes
    .map((t) => (typeof t === 'string' ? createDivisionSpec(state, t) : t))
    .filter(Boolean);
  return {
    id,
    faction,
    sectorId,
    originSectorId: sectorId,
    admiralId,
    callsign: callsign || `${faction.toUpperCase()} Fleet ${id}`,
    formation,
    supply,
    morale,
    movedThisTurn: false,
    divisions,
  };
}

function syncAssignedFleetIds(state) {
  for (const off of Object.values(state.officers || {})) off.assignedFleetIds = [];
  for (const adm of Object.values(state.chimeraAdmirals || {})) adm.assignedFleetIds = [];
  for (const adm of Object.values(state.syndicateAdmirals || {})) adm.assignedFleetIds = [];

  for (const f of (state.fleets || [])) {
    if (!f || !f.admiralId) continue;
    if (f.faction === 'eden' && state.officers?.[f.admiralId]) {
      state.officers[f.admiralId].assignedFleetIds.push(f.id);
    } else if (f.faction === 'chimera' && state.chimeraAdmirals?.[f.admiralId]) {
      state.chimeraAdmirals[f.admiralId].assignedFleetIds.push(f.id);
    } else if (f.faction === 'syndicate' && state.syndicateAdmirals?.[f.admiralId]) {
      state.syndicateAdmirals[f.admiralId].assignedFleetIds.push(f.id);
    }
  }
}

export function createCampaignState({ playerGender = 'male', difficulty = 'normal', seed = 1337 } = {}) {
  const coreEden = makeCoreEdenAdmirals(playerGender);
  const sectors = {};
  for (const s of SECTORS) {
    sectors[s.id] = {
      ...s,
      owner: s.startOwner,
      fortification: s.fortification || 1.0,
      upgrades: { agri: 0, economy: 0, fortress: 0 },
      reconTurns: 0,
      sabotageTurns: 0,
    };
  }

  const officers = {
    player: { ...coreEden.player, stats: { ...coreEden.player.stats }, skill: { ...coreEden.player.skill }, assignedFleetIds: [] },
    sato: { ...coreEden.sato, stats: { ...coreEden.sato.stats }, skill: { ...coreEden.sato.skill }, assignedFleetIds: [] },
    rell: { ...coreEden.rell, stats: { ...coreEden.rell.stats }, skill: { ...coreEden.rell.skill }, assignedFleetIds: [] },
    moth: { ...coreEden.moth, stats: { ...coreEden.moth.stats }, skill: { ...coreEden.moth.skill }, assignedFleetIds: [] },
    tika: { ...RESEARCHERS.tika, stats: { ...RESEARCHERS.tika.stats }, assignedFleetIds: [] },
  };

  const chimeraAdmirals = {};
  for (const [k, a] of Object.entries(CHIMERA_ADMIRALS)) {
    chimeraAdmirals[k] = {
      ...a,
      stats: { ...a.stats },
      skill: { ...a.skill },
      assignedFleetIds: [],
      fiefdomSectorId: k === 'vespera' ? 'vespera_citadel'
        : k === 'kael_mutant' ? 'scarlet_march'
        : k === 'lyra_mutant' ? 'new_arcadia'
        : k === 'seraph_mutant' ? 'ash_veil'
        : k === 'kraven' ? 'titan_gate_fortress'
        : 'arcadia_approach',
      defectedFrom: null,
    };
  }

  const syndicateAdmirals = {};
  for (const [k, a] of Object.entries(SYNDICATE_ADMIRALS)) {
    syndicateAdmirals[k] = { ...a, stats: { ...a.stats }, skill: { ...a.skill }, assignedFleetIds: [] };
  }

  const state = {
    version: 1,
    game: 'earthlight-galactic-chronicles',
    playerGender,
    difficulty,
    seed,
    rngState: seed,
    turn: 1,
    nextUid: 100,

    credits: difficulty === 'hard' ? 700 : 900,
    minerals: difficulty === 'hard' ? 420 : 560,
    food: 620,
    crewPool: 360,
    pilotTraining: 28,
    supplyStock: 100,
    satoLogisticsAssigned: false,

    sectors,
    officers,
    talentPool: TALENT_POOL.map((t) => ({ ...t, stats: { ...t.stats }, skill: { ...t.skill } })),
    chimeraAdmirals,
    syndicateAdmirals,
    prisoners: {},
    capturedOrRecruitedMutants: [],

    fleets: [],
    reserveDivisions: [],
    reserveWings: ['mars_kai', 'lobster_kai', 'titan_kai', 'crane_kai'],
    recruitedAces: [],
    genericPilots: [],

    fleetUpgrades: {
      hull_plating: 0,
      battery_coils: 0,
      shield_caps: 0,
      ion_thrusters: 0,
    },

    research: {
      activeTechId: null,
      progress: 0,
      unlocked: [],
    },

    relations: {
      chimera: -80,
      syndicate: 10,
    },
    treaties: {
      syndicate: 'none',
    },
    espionage: {
      counterIntelTurns: 0,
      persuadeBonus: 0,
    },

    ruessUnlocked: false,
    retiredGeneralUnlocked: false,
    titanGateBattled: false,
    campaignMerit: 0,
    liberatedWorlds: [],
    earthRebuild: {
      progress: 15,
      stage: 0,
      projectsDone: [],
    },
    story: {
      completedChapters: [],
      unlockedChapters: ['ch1_ashes'],
      choices: {},
    },
    bonds: {
      sato: 45,
      rell: 45,
      moth: 40,
      tika: 35,
    },
    exploration: {
      scannedNodes: {},
      farmPlots: { eden_prime: 2, willowfall_orbital: 2, planet_earth: 1 },
      lastHarvestTurn: {},
      localSims: {},
    },
    pendingBattles: [],
    lastBattleResult: null,
    victory: false,
    defeat: false,
    outcomeReason: null,
    eventLog: [],
  };

  // Starting Fleets (Core Admirals command their Unique Flagships!)
  state.fleets.push(
    makeFleetObj(state, {
      faction: 'eden', sectorId: 'lancer_station', admiralId: 'player',
      callsign: 'Eden 1st Flag Fleet', formation: 'crescent',
      divTypes: ['flagship_magician', 'azoras', 'selene_kai', 'regulus_kai', 'hannibal_kai'],
    }),
    makeFleetObj(state, {
      faction: 'eden', sectorId: 'ceres_belt_mine', admiralId: 'rell',
      callsign: 'Rell Vanguard Fleet', formation: 'spindle',
      divTypes: ['flagship_rell', 'asura_kai', 'nodens_kai', 'tiamat_kai', 'fenrir_kai'],
    }),
    makeFleetObj(state, {
      faction: 'eden', sectorId: 'vesper_watch', admiralId: 'moth',
      callsign: 'Moth Flank Wing', formation: 'echelon',
      divTypes: ['flagship_moth', 'siren_kai', 'pallas_kai', 'naga', 'cerberus_kai'],
    }),
    makeFleetObj(state, {
      faction: 'eden', sectorId: 'willowfall_orbital', admiralId: 'sato',
      callsign: 'Sato Logistics Wing', formation: 'ring',
      divTypes: ['flagship_sato', 'hephaestus', 'tiamat_kai', 'regulus_kai'],
    }),

    // Chimera Armada
    makeFleetObj(state, {
      faction: 'chimera', sectorId: 'titan_gate_fortress', admiralId: 'kraven',
      callsign: 'Kraven Fortress Brood', formation: 'spindle',
      divTypes: ['acid_leviathan', 'acid_leviathan', 'hive_carrier', 'dir_medusa', 'spore_destroyer'],
    }),
    makeFleetObj(state, {
      faction: 'chimera', sectorId: 'arcadia_approach', admiralId: 'nyx',
      callsign: 'Nyx Shadow Swarm', formation: 'echelon',
      divTypes: ['hive_carrier', 'dir_talos', 'dir_talos', 'spore_destroyer'],
    }),
    makeFleetObj(state, {
      faction: 'chimera', sectorId: 'new_arcadia', admiralId: 'lyra_mutant',
      callsign: 'Lyra Arcadia Guard', formation: 'crescent',
      divTypes: ['acid_leviathan', 'hive_carrier', 'dir_medusa', 'dir_talos'],
    }),
    makeFleetObj(state, {
      faction: 'chimera', sectorId: 'scarlet_march', admiralId: 'kael_mutant',
      callsign: 'Kael Scarlet Vanguard', formation: 'spindle',
      divTypes: ['acid_leviathan', 'hive_carrier', 'dir_medusa', 'spore_destroyer'],
    }),
    makeFleetObj(state, {
      faction: 'chimera', sectorId: 'ash_veil', admiralId: 'seraph_mutant',
      callsign: 'Seraph Brood Wing', formation: 'echelon',
      divTypes: ['hive_carrier', 'dir_talos', 'dir_medusa', 'spore_destroyer'],
    }),
    makeFleetObj(state, {
      faction: 'chimera', sectorId: 'vespera_citadel', admiralId: 'vespera',
      callsign: 'Queen Vespera Sovereign', formation: 'crescent',
      divTypes: ['vespera_flagship', 'acid_leviathan', 'hive_carrier', 'dir_medusa', 'dir_talos'],
    }),

    // Free Belt Syndicate
    makeFleetObj(state, {
      faction: 'syndicate', sectorId: 'freeport_7', admiralId: 'moraine',
      callsign: 'Moraine Freeport Armada', formation: 'crescent',
      divTypes: ['flagship_moraine', 'syndicate_dreadnought', 'corsair_carrier', 'corsair_cruiser'],
    }),
    makeFleetObj(state, {
      faction: 'syndicate', sectorId: 'red_horizon', admiralId: 'drex',
      callsign: 'Drex Flank Corsairs', formation: 'echelon',
      divTypes: ['corsair_carrier', 'corsair_cruiser', 'corsair_cruiser', 'naga'],
    }),
  );

  syncAssignedFleetIds(state);
  pushEvent(state, 'story', 'Queen Vespera holds New Arcadia and Titan Gate Fortress. Prepare Eden’s counteroffensive!');
  return state;
}

// === QUERY HELPERS ===
export function getAdjacentSectors(sectorId) {
  return getNeighbors(sectorId);
}

export function findNearestOwnedSector(state, fromSectorId, owner = 'eden', excludeSectorId = null) {
  if (fromSectorId !== excludeSectorId && state.sectors[fromSectorId]?.owner === owner) return fromSectorId;
  const visited = new Set([fromSectorId]);
  const queue = [fromSectorId];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const nb of getNeighbors(cur)) {
      if (visited.has(nb)) continue;
      if (nb !== excludeSectorId && state.sectors[nb]?.owner === owner) return nb;
      visited.add(nb);
      queue.push(nb);
    }
  }
  const fallback = Object.values(state.sectors).find((s) => s.id !== excludeSectorId && s.owner === owner);
  if (fallback) return fallback.id;
  const anyOwned = Object.values(state.sectors).find((s) => s.owner === owner);
  return anyOwned ? anyOwned.id : 'eden_prime';
}

export function computeFleetPower(fleet) {
  if (!fleet || !fleet.divisions) return 0;
  let power = 0;
  for (const d of fleet.divisions) {
    const st = SHIP_TYPES[d.typeId];
    if (!st) continue;
    const hpRatio = Math.max(0.15, d.hp / Math.max(1, d.maxHp));
    power += (st.atk * 2.2 + st.hp * 0.14 + (st.shield || 0) * 0.18) * hpRatio;
  }
  return Math.round(power * (0.6 + 0.4 * ((fleet.morale ?? 100) / 100)));
}

// === SHIPBUILDING, INFRASTRUCTURE, DOCTRINE UPGRADES & FLEET CUSTOMIZATION ===
function getBuildDiscountMul(state) {
  return state.research?.unlocked?.includes('orbital_shipyard_prefab') ? 0.85 : 1.0;
}

export function getSectorUpgradeCost(state, sectorId, kind) {
  const sector = state.sectors?.[sectorId];
  const spec = COLONY_UPGRADES[kind];
  if (!sector || !spec) return null;
  const mul = getBuildDiscountMul(state);
  if (kind === 'shipyard') {
    if (sector.shipyardLevel >= spec.maxLevel) return null;
    const c = spec.costs[sector.shipyardLevel];
    if (!c) return null;
    return { credits: Math.round(c.credits * mul), minerals: Math.round(c.minerals * mul), nextLevel: sector.shipyardLevel + 1 };
  }
  const cur = sector.upgrades?.[kind] || 0;
  if (cur >= spec.maxLevel) return null;
  const scale = Math.pow(spec.scale || 1.5, cur);
  return {
    credits: Math.round(spec.baseCredits * scale * mul),
    minerals: Math.round(spec.baseMinerals * scale * mul),
    nextLevel: cur + 1,
  };
}

export function upgradeSector(state, sectorId, kind) {
  const sector = state.sectors?.[sectorId];
  const spec = COLONY_UPGRADES[kind];
  if (!sector || sector.owner !== 'eden') {
    return { ok: false, error: 'Sector is not controlled by Eden Coalition.' };
  }
  if (!spec) return { ok: false, error: 'Invalid infrastructure upgrade.' };
  const cost = getSectorUpgradeCost(state, sectorId, kind);
  if (!cost) return { ok: false, error: `${spec.name} is already at maximum level.` };
  if (state.credits < cost.credits || state.minerals < cost.minerals) {
    return { ok: false, error: `Insufficient resources (needs ${cost.credits} Cr, ${cost.minerals} Min).` };
  }

  state.credits -= cost.credits;
  state.minerals -= cost.minerals;
  if (!sector.upgrades) sector.upgrades = { agri: 0, economy: 0, fortress: 0 };

  let level = cost.nextLevel;
  if (kind === 'shipyard') {
    sector.shipyardLevel = level;
  } else if (kind === 'agri') {
    sector.upgrades.agri = level;
    sector.agriYield += spec.yieldBonus;
  } else if (kind === 'economy') {
    sector.upgrades.economy = level;
    sector.creditsYield += spec.creditsBonus;
    sector.mineralsYield += spec.mineralsBonus;
  } else if (kind === 'fortress') {
    sector.upgrades.fortress = level;
    sector.fortification = +Math.min(spec.maxFort, (sector.fortification || 1.0) + spec.fortBonus).toFixed(2);
  }
  pushEvent(state, 'upgrade', `${sector.name}: upgraded ${spec.name} to Lv.${level}!`);
  return { ok: true, sector, kind, level, cost };
}

export function getFleetUpgradeCost(state, kind) {
  const spec = FLEET_UPGRADES[kind];
  if (!spec) return null;
  const cur = state.fleetUpgrades?.[kind] || 0;
  if (cur >= spec.maxLevel) return null;
  const mul = getBuildDiscountMul(state);
  const c = spec.costs[cur];
  return { credits: Math.round(c.credits * mul), minerals: Math.round(c.minerals * mul), nextLevel: cur + 1 };
}

export function upgradeFleetDoctrine(state, kind) {
  const spec = FLEET_UPGRADES[kind];
  if (!spec) return { ok: false, error: 'Invalid fleet refit upgrade.' };
  if (!state.fleetUpgrades) {
    state.fleetUpgrades = { hull_plating: 0, battery_coils: 0, shield_caps: 0, ion_thrusters: 0 };
  }
  const cost = getFleetUpgradeCost(state, kind);
  if (!cost) return { ok: false, error: `${spec.name} is already at Mk III.` };
  if (state.credits < cost.credits || state.minerals < cost.minerals) {
    return { ok: false, error: `Insufficient resources (needs ${cost.credits} Cr, ${cost.minerals} Min).` };
  }

  state.credits -= cost.credits;
  state.minerals -= cost.minerals;
  const prevLv = state.fleetUpgrades[kind] || 0;
  state.fleetUpgrades[kind] = cost.nextLevel;

  // Immediately scale existing Eden divisions for hull plating & shield caps
  if (kind === 'hull_plating') {
    const prevMul = 1 + prevLv * spec.perLevel;
    const nextMul = 1 + cost.nextLevel * spec.perLevel;
    const ratio = nextMul / prevMul;
    for (const f of state.fleets) {
      if (f.faction !== 'eden') continue;
      for (const d of f.divisions) {
        d.maxHp = Math.round(d.maxHp * ratio);
        d.hp = Math.min(d.maxHp, Math.round(d.hp * ratio));
      }
    }
    for (const d of state.reserveDivisions) {
      d.maxHp = Math.round(d.maxHp * ratio);
      d.hp = Math.min(d.maxHp, Math.round(d.hp * ratio));
    }
  } else if (kind === 'shield_caps') {
    const prevMul = 1 + prevLv * spec.perLevel;
    const nextMul = 1 + cost.nextLevel * spec.perLevel;
    const ratio = nextMul / prevMul;
    for (const f of state.fleets) {
      if (f.faction !== 'eden') continue;
      for (const d of f.divisions) {
        if (d.shield > 0) d.shield = Math.round(d.shield * ratio);
      }
    }
  }

  pushEvent(state, 'upgrade', `Fleet Doctrine Refit: ${spec.name} upgraded to Mk ${cost.nextLevel}!`);
  return { ok: true, kind, level: cost.nextLevel, cost };
}

export function buildShip(state, sectorId, shipTypeId, targetFleetId = null) {
  const sector = state.sectors[sectorId];
  if (!sector || sector.owner !== 'eden') {
    return { ok: false, error: 'Sector is not controlled by Eden Coalition.' };
  }
  const st = SHIP_TYPES[shipTypeId];
  if (st?.unique) {
    return { ok: false, error: `${st.name} is a unique Admiral Flagship (max 1). Use commissionFlagship() instead.` };
  }
  if (!st || !st.cost) {
    return { ok: false, error: 'Invalid or non-buildable ship type.' };
  }
  if (sector.shipyardLevel < (st.reqShipyard || 1)) {
    return { ok: false, error: `Requires Shipyard Level ${st.reqShipyard} (sector has Lv.${sector.shipyardLevel}).` };
  }
  if (st.reqTech && !state.research.unlocked.includes(st.reqTech)) {
    return { ok: false, error: `Requires technology: ${TECH_MAP[st.reqTech]?.name || st.reqTech}.` };
  }
  const disc = getBuildDiscountMul(state);
  const creditsCost = Math.round(st.cost.credits * disc);
  const mineralsCost = Math.round(st.cost.minerals * disc);
  if (state.credits < creditsCost || state.minerals < mineralsCost || state.crewPool < st.cost.crew) {
    return { ok: false, error: 'Insufficient credits, minerals, or crew.' };
  }

  let targetFleet = null;
  if (targetFleetId) {
    targetFleet = state.fleets.find((f) => f.id === targetFleetId && f.faction === 'eden');
    if (!targetFleet) return { ok: false, error: 'Target Eden fleet not found.' };
    if (targetFleet.divisions.length >= 6) return { ok: false, error: 'Target fleet already has 6 divisions.' };
  }

  state.credits -= creditsCost;
  state.minerals -= mineralsCost;
  state.crewPool -= st.cost.crew;

  const div = createDivisionSpec(state, shipTypeId);
  if (targetFleet) {
    targetFleet.divisions.push(div);
  } else {
    state.reserveDivisions.push(div);
  }
  return { ok: true, division: div, placedIn: targetFleet ? targetFleet.id : 'reserve' };
}

export function commissionFlagship(state, admiralId, fleetId = 'reserve') {
  const flagshipId = FLAGSHIP_BY_ADMIRAL[admiralId] || (SHIP_TYPES[admiralId]?.unique ? admiralId : null);
  const st = flagshipId ? SHIP_TYPES[flagshipId] : null;
  if (!st || !st.unique) {
    return { ok: false, error: `No unique flagship mapped to admiral "${admiralId}".` };
  }

  const existing = findFlagshipLocation(state, flagshipId);
  if (existing) {
    return {
      ok: false,
      error: `${st.name} is already commissioned (unique flagship, max 1 in campaign).`,
      existing,
    };
  }

  let targetFleet = null;
  if (fleetId && fleetId !== 'reserve') {
    targetFleet = state.fleets.find((f) => f.id === fleetId);
    if (!targetFleet) return { ok: false, error: 'Target fleet not found.' };
    if (targetFleet.divisions.length >= 6) return { ok: false, error: 'Target fleet already has 6 divisions.' };
  }

  const div = createDivisionSpec(state, flagshipId);
  if (targetFleet) {
    targetFleet.divisions.push(div);
  } else {
    state.reserveDivisions.push(div);
  }
  pushEvent(state, 'story', `Unique Flagship commissioned: ${st.name} (${st.code})!`);
  return { ok: true, flagshipId, division: div, fleetId: targetFleet ? targetFleet.id : 'reserve' };
}

function findEditableDivision(state, fleetId, divIdOrIndex) {
  if (!fleetId || fleetId === 'reserve') {
    const idx = typeof divIdOrIndex === 'number'
      ? divIdOrIndex
      : state.reserveDivisions.findIndex((d) => d.id === divIdOrIndex);
    if (idx < 0 || idx >= state.reserveDivisions.length) return null;
    return { container: 'reserve', division: state.reserveDivisions[idx] };
  }
  const fleet = state.fleets.find((f) => f.id === fleetId && f.faction === 'eden');
  if (!fleet) return null;
  const idx = typeof divIdOrIndex === 'number'
    ? divIdOrIndex
    : fleet.divisions.findIndex((d) => d.id === divIdOrIndex);
  if (idx < 0 || idx >= fleet.divisions.length) return null;
  return { container: 'fleet', fleet, division: fleet.divisions[idx] };
}

export function loadCarrierWing(state, fleetId, divId, wingTypeId) {
  const wingSpec = SHIP_TYPES[wingTypeId];
  if (!wingSpec || wingSpec.class !== 'fighter') {
    return { ok: false, error: `"${wingTypeId}" is not a carrier-embarkable Fighter/HU wing.` };
  }
  const found = findEditableDivision(state, fleetId, divId);
  if (!found) return { ok: false, error: 'Target carrier or flagship division not found.' };
  const div = found.division;
  const hostSpec = SHIP_TYPES[div.typeId];
  const slots = hostSpec?.hangarSlots || 0;
  if (slots <= 0) {
    return { ok: false, error: `${hostSpec?.name || div.typeId} has no hangar bays.` };
  }
  if (!Array.isArray(div.embarkedWings)) div.embarkedWings = [];
  if (div.embarkedWings.length >= slots) {
    return { ok: false, error: `${hostSpec.name} hangar bays are full (${div.embarkedWings.length}/${slots}).` };
  }
  if (!Array.isArray(state.reserveWings)) state.reserveWings = [];

  const reserveIdx = state.reserveWings.indexOf(wingTypeId);
  let source = 'reserve';
  if (reserveIdx >= 0) {
    state.reserveWings.splice(reserveIdx, 1);
  } else {
    if (!wingSpec.cost) {
      return { ok: false, error: `${wingSpec.name} cannot be purchased directly.` };
    }
    const maxEdenSy = Math.max(
      0,
      ...Object.values(state.sectors || {}).filter((s) => s.owner === 'eden').map((s) => s.shipyardLevel || 1),
    );
    if (maxEdenSy < (wingSpec.reqShipyard || 1)) {
      return { ok: false, error: `Requires Shipyard Lv.${wingSpec.reqShipyard} to build ${wingSpec.name}.` };
    }
    if (wingSpec.reqTech && !state.research?.unlocked?.includes(wingSpec.reqTech)) {
      return { ok: false, error: `Requires technology: ${TECH_MAP[wingSpec.reqTech]?.name || wingSpec.reqTech}.` };
    }
    const disc = getBuildDiscountMul(state);
    const cr = Math.round(wingSpec.cost.credits * disc);
    const mn = Math.round(wingSpec.cost.minerals * disc);
    const cw = wingSpec.cost.crew || 0;
    if (state.credits < cr || state.minerals < mn || state.crewPool < cw) {
      return { ok: false, error: `Insufficient resources to requisition ${wingSpec.name} (${cr} Cr, ${mn} Min, ${cw} Crew).` };
    }
    state.credits -= cr;
    state.minerals -= mn;
    state.crewPool -= cw;
    source = 'purchased';
  }

  div.embarkedWings.push(wingTypeId);
  return {
    ok: true,
    source,
    wingTypeId,
    embarkedWings: div.embarkedWings,
    reserveWings: state.reserveWings,
  };
}

export function unloadCarrierWing(state, fleetId, divId, wingIdx) {
  const found = findEditableDivision(state, fleetId, divId);
  if (!found) return { ok: false, error: 'Target carrier or flagship division not found.' };
  const div = found.division;
  if (!Array.isArray(div.embarkedWings) || div.embarkedWings.length === 0) {
    return { ok: false, error: 'No fighter wings embarked in this hangar.' };
  }
  const idx = Number(wingIdx);
  if (!Number.isInteger(idx) || idx < 0 || idx >= div.embarkedWings.length) {
    return { ok: false, error: `Invalid wing bay index: ${wingIdx}.` };
  }
  const [wingTypeId] = div.embarkedWings.splice(idx, 1);
  if (!Array.isArray(state.reserveWings)) state.reserveWings = [];
  state.reserveWings.push(wingTypeId);
  return {
    ok: true,
    wingTypeId,
    embarkedWings: div.embarkedWings,
    reserveWings: state.reserveWings,
  };
}

function getEffectiveMaxFleets(state, off) {
  const rankInfo = getRankInfo(off?.rankId || off?.rank);
  const staffBonus = (!off?.isGeneric && off?.faction === 'eden' && state.research?.unlocked?.includes('grand_marshal_staff')) ? 1 : 0;
  return rankInfo.maxFleets + staffBonus;
}

export function createFleet(state, sectorId, admiralId, divisionSpecs = [], { callsign = null, formation = 'spindle' } = {}) {
  const sector = state.sectors[sectorId];
  if (!sector || sector.owner !== 'eden') {
    return { ok: false, error: 'Can only commission fleets in an Eden-controlled sector.' };
  }
  if (!Array.isArray(divisionSpecs) || divisionSpecs.length < 1 || divisionSpecs.length > 6) {
    return { ok: false, error: 'A fleet must contain between 1 and 6 divisions.' };
  }

  if (admiralId) {
    const off = state.officers[admiralId];
    if (!off || off.isResearcher) return { ok: false, error: 'Officer cannot command a combat fleet.' };
    syncAssignedFleetIds(state);
    const maxFleets = getEffectiveMaxFleets(state, off);
    if (off.assignedFleetIds.length >= maxFleets) {
      return { ok: false, error: `${off.name} (${getRankInfo(off.rankId || off.rank).name}) is at max command limit (${maxFleets} fleet(s)).` };
    }
  }

  // Pull divisions from reserveDivisions (by division id or matching typeId)
  const chosen = [];
  const tempReserve = [...state.reserveDivisions];
  for (const spec of divisionSpecs) {
    const key = typeof spec === 'object' ? (spec.id || spec.typeId) : spec;
    let idx = tempReserve.findIndex((d) => d.id === key);
    if (idx < 0) idx = tempReserve.findIndex((d) => d.typeId === key);
    if (idx < 0) {
      return { ok: false, error: `Division "${key}" not available in reserve.` };
    }
    chosen.push(tempReserve[idx]);
    tempReserve.splice(idx, 1);
  }
  state.reserveDivisions = tempReserve;

  if (admiralId) clearAceAssignment(state, admiralId);

  const fleet = makeFleetObj(state, {
    faction: 'eden',
    sectorId,
    admiralId: admiralId || null,
    callsign: callsign || `${admiralId ? state.officers[admiralId].name : 'Reserve'} Squadron`,
    formation,
    divTypes: chosen,
  });
  state.fleets.push(fleet);
  syncAssignedFleetIds(state);
  return { ok: true, fleet };
}

export function disbandFleet(state, fleetId) {
  const idx = state.fleets.findIndex((f) => f.id === fleetId && f.faction === 'eden');
  if (idx < 0) return { ok: false, error: 'Eden fleet not found.' };
  const [fleet] = state.fleets.splice(idx, 1);
  for (const d of fleet.divisions) state.reserveDivisions.push(d);
  syncAssignedFleetIds(state);
  reconcilePendingBattles(state);
  return { ok: true, returnedDivisions: fleet.divisions.length };
}

function clearAceAssignment(state, officerId) {
  for (const f of state.fleets) {
    for (const d of f.divisions) {
      if (d.equippedAceId === officerId) d.equippedAceId = null;
    }
  }
  for (const d of state.reserveDivisions) {
    if (d.equippedAceId === officerId) d.equippedAceId = null;
  }
}

export function assignDivisionToFleet(state, fromFleetId, divIndexOrId, toFleetId) {
  let div = null;
  if (!fromFleetId || fromFleetId === 'reserve') {
    const idx = typeof divIndexOrId === 'number'
      ? divIndexOrId
      : state.reserveDivisions.findIndex((d) => d.id === divIndexOrId);
    if (idx < 0 || idx >= state.reserveDivisions.length) return { ok: false, error: 'Reserve division not found.' };
    if (toFleetId === 'reserve' || !toFleetId) return { ok: true };
    const dest = state.fleets.find((f) => f.id === toFleetId && f.faction === 'eden');
    if (!dest) return { ok: false, error: 'Destination fleet not found.' };
    if (dest.divisions.length >= 6) return { ok: false, error: 'Destination fleet already has 6 divisions.' };
    [div] = state.reserveDivisions.splice(idx, 1);
    dest.divisions.push(div);
    return { ok: true, division: div };
  }

  const src = state.fleets.find((f) => f.id === fromFleetId && f.faction === 'eden');
  if (!src) return { ok: false, error: 'Source fleet not found.' };
  const idx = typeof divIndexOrId === 'number'
    ? divIndexOrId
    : src.divisions.findIndex((d) => d.id === divIndexOrId);
  if (idx < 0 || idx >= src.divisions.length) return { ok: false, error: 'Division not found in source fleet.' };
  if (src.divisions.length <= 1) return { ok: false, error: 'Fleet must retain at least 1 division (use disbandFleet to dissolve).' };

  if (!toFleetId || toFleetId === 'reserve') {
    [div] = src.divisions.splice(idx, 1);
    state.reserveDivisions.push(div);
    return { ok: true, division: div };
  }

  const dest = state.fleets.find((f) => f.id === toFleetId && f.faction === 'eden');
  if (!dest) return { ok: false, error: 'Destination fleet not found.' };
  if (dest.divisions.length >= 6) return { ok: false, error: 'Destination fleet already has 6 divisions.' };
  [div] = src.divisions.splice(idx, 1);
  dest.divisions.push(div);
  return { ok: true, division: div };
}

export function setFleetDivisions(state, fleetId, newDivisions) {
  const fleet = state.fleets.find((f) => f.id === fleetId && f.faction === 'eden');
  if (!fleet) return { ok: false, error: 'Eden fleet not found.' };
  if (!Array.isArray(newDivisions) || newDivisions.length < 1 || newDivisions.length > 6) {
    return { ok: false, error: 'Fleets must have 1 to 6 divisions.' };
  }
  const pool = [...fleet.divisions, ...state.reserveDivisions];
  const next = [];
  for (const item of newDivisions) {
    const key = typeof item === 'object' ? item.id : item;
    const idx = pool.findIndex((d) => d.id === key);
    if (idx < 0) return { ok: false, error: `Division ${key} is not owned by this fleet or reserve.` };
    next.push(pool[idx]);
    pool.splice(idx, 1);
  }
  fleet.divisions = next;
  state.reserveDivisions = pool;
  return { ok: true, fleet };
}

export function setDivisionPilotMode(state, fleetId, divIndexOrId, pilotMode) {
  if (pilotMode !== 'human' && pilotMode !== 'ai') {
    return { ok: false, error: 'pilotMode must be "human" or "ai".' };
  }
  const fleet = state.fleets.find((f) => f.id === fleetId && f.faction === 'eden');
  if (!fleet) return { ok: false, error: 'Eden fleet not found.' };
  const div = typeof divIndexOrId === 'number'
    ? fleet.divisions[divIndexOrId]
    : fleet.divisions.find((d) => d.id === divIndexOrId);
  if (!div) return { ok: false, error: 'Division not found.' };
  div.pilotMode = pilotMode;
  return { ok: true, division: div };
}

export function assignAdmiral(state, fleetId, officerId) {
  const fleet = state.fleets.find((f) => f.id === fleetId && f.faction === 'eden');
  if (!fleet) return { ok: false, error: 'Eden fleet not found.' };

  if (!officerId) {
    fleet.admiralId = null;
    syncAssignedFleetIds(state);
    return { ok: true, fleet };
  }

  const off = state.officers[officerId];
  if (!off || off.isResearcher) return { ok: false, error: 'Officer unavailable for fleet command.' };

  syncAssignedFleetIds(state);
  const rankInfo = getRankInfo(off.rankId || off.rank);
  const maxFleets = getEffectiveMaxFleets(state, off);
  const currentCount = off.assignedFleetIds.filter((id) => id !== fleet.id).length;
  if (currentCount >= maxFleets) {
    return { ok: false, error: `${off.name} (${rankInfo.name}) cannot command more than ${maxFleets} fleet(s).` };
  }

  // Mutual exclusivity: assigning as Admiral clears any carrier/wing Ace assignment
  clearAceAssignment(state, officerId);
  fleet.admiralId = officerId;
  syncAssignedFleetIds(state);
  return { ok: true, fleet };
}

export function assignAce(state, fleetId, divIndexOrId, aceOrPilotId) {
  let div = null;
  if (fleetId === 'reserve') {
    div = typeof divIndexOrId === 'number'
      ? state.reserveDivisions[divIndexOrId]
      : state.reserveDivisions.find((d) => d.id === divIndexOrId);
  } else {
    const fleet = state.fleets.find((f) => f.id === fleetId && f.faction === 'eden');
    if (!fleet) return { ok: false, error: 'Eden fleet not found.' };
    div = typeof divIndexOrId === 'number'
      ? fleet.divisions[divIndexOrId]
      : fleet.divisions.find((d) => d.id === divIndexOrId);
  }
  if (!div) return { ok: false, error: 'Division not found.' };

  if (!aceOrPilotId) {
    div.equippedAceId = null;
    return { ok: true, division: div };
  }

  const st = SHIP_TYPES[div.typeId];
  if (!st || (!st.canEquipAce && st.class !== 'carrier' && st.class !== 'flagship')) {
    return { ok: false, error: `${st?.name || div.typeId} cannot equip a Fighter Ace.` };
  }
  if (st.id === 'hephaestus') {
    return { ok: false, error: 'Hephaestus supply carriers have no combat air wing for a Fighter Ace.' };
  }

  // Case 1: Hired Generic Wing Pilot (gen_pilot_<n>)
  if (String(aceOrPilotId).startsWith('gen_pilot_')) {
    if (!Array.isArray(state.genericPilots)) state.genericPilots = [];
    const pilot = state.genericPilots.find((p) => p.id === aceOrPilotId);
    if (!pilot) return { ok: false, error: 'Generic pilot not found in roster.' };
    clearAceAssignment(state, aceOrPilotId);
    div.equippedAceId = pilot.id;
    return { ok: true, division: div, pilot };
  }

  // Case 2: Dedicated Finite Unique Fighter Ace (must be recruited!)
  if (DEDICATED_ACES[aceOrPilotId]) {
    if (!Array.isArray(state.recruitedAces)) state.recruitedAces = [];
    if (!state.recruitedAces.includes(aceOrPilotId)) {
      return { ok: false, error: `${DEDICATED_ACES[aceOrPilotId].name} has not been recruited yet.` };
    }
    clearAceAssignment(state, aceOrPilotId);
    div.equippedAceId = aceOrPilotId;
    return { ok: true, division: div, ace: DEDICATED_ACES[aceOrPilotId] };
  }

  // Case 3: Dual-Use Admiral / Fighter Ace (mutually exclusive with Admiral fleet command)
  const off = state.officers[aceOrPilotId];
  if (!off || off.isResearcher) return { ok: false, error: 'Officer not available.' };
  const aceProfile = ACE_PROFILES[aceOrPilotId] || (off.aceProfileId && ACE_PROFILES[off.aceProfileId]);
  if (!aceProfile) return { ok: false, error: `${off.name} is not a certified Fighter Ace.` };

  for (const f of state.fleets) {
    if (f.faction === 'eden' && f.admiralId === aceOrPilotId) f.admiralId = null;
  }
  clearAceAssignment(state, aceOrPilotId);
  div.equippedAceId = aceProfile.id;
  syncAssignedFleetIds(state);
  return { ok: true, division: div, ace: aceProfile };
}

export function recruitAce(state, aceId) {
  const ace = DEDICATED_ACES[aceId];
  if (!ace) return { ok: false, error: `Unknown unique Fighter Ace: ${aceId}.` };
  if (!Array.isArray(state.recruitedAces)) state.recruitedAces = [];
  if (state.recruitedAces.includes(aceId)) {
    return { ok: false, error: `${ace.name} is already recruited (unique Fighter Ace, max 1).` };
  }
  const cost = ace.recruitCost || 140;
  if (state.credits < cost) {
    return { ok: false, error: `Insufficient credits to recruit ${ace.name} (needs ${cost} Cr).` };
  }
  state.credits -= cost;
  state.recruitedAces.push(aceId);
  pushEvent(state, 'recruit', `Unique Fighter Ace ${ace.name} joined the Eden Coalition air wing!`);
  return { ok: true, ace, cost };
}

export function hireGenericAdmiral(state) {
  const cost = 80;
  if (state.credits < cost) return { ok: false, error: `Insufficient credits to commission generic officer (needs ${cost} Cr).` };
  state.credits -= cost;
  const id = makeUid(state, 'gen_adm');
  const num = id.replace('gen_adm_', '');
  const r = () => nextStateRng(state);
  const officer = {
    id,
    name: `Capt. Reserve-${num}`,
    rankId: 'captain',
    rank: 'Captain',
    maxFleets: 1,
    isGeneric: true,
    coreLoyalist: false,
    loyalty: 75,
    ambition: 35,
    merit: 0,
    title: 'Standard Coalition Line Captain',
    portrait: 'art/fleet/portraits/generic_admiral.webp',
    faction: 'eden',
    signatureCraft: 'tiamat_kai',
    stats: {
      cmd: 54 + Math.floor(r() * 7), // 54..60
      tac: 50 + Math.floor(r() * 9), // 50..58
      log: 52 + Math.floor(r() * 7), // 52..58
      ace: 46 + Math.floor(r() * 9), // 46..54
    },
    specialty: 'Standard academy graduate (noticeably weaker than Unique Admirals).',
    strengths: ['Always Available (80 Cr)', 'Low Ambition (35)'],
    quote: 'Holding formation — fire on my order.',
    bio: 'A freshly commissioned Coalition reserve captain trained on standard academy manuals. Dependable for secondary patrol duties, though far less gifted than Eden’s named Admirals.',
    skill: {
      id: 'standard_volley',
      name: 'Standard Volley',
      cost: 100,
      duration: 6,
      quote: 'Hold steady — fire on my order.',
    },
    assignedFleetIds: [],
  };
  state.officers[id] = officer;
  pushEvent(state, 'recruit', `Commissioned generic officer ${officer.name} (${cost} Cr).`);
  return { ok: true, officer, cost };
}

export function hireGenericPilot(state) {
  const cost = 50;
  if (state.credits < cost) return { ok: false, error: `Insufficient credits to hire generic wing pilot (needs ${cost} Cr).` };
  state.credits -= cost;
  if (!Array.isArray(state.genericPilots)) state.genericPilots = [];
  const id = makeUid(state, 'gen_pilot');
  const num = id.replace('gen_pilot_', '');
  const pilot = {
    id,
    name: `Flight Lt. Wing-${num}`,
    aceProfileId: 'generic_pilot',
    isGeneric: true,
    aceBonus: GENERIC_ACE_PROFILE.aceBonus,
    portrait: 'art/fleet/portraits/generic_pilot.webp',
  };
  state.genericPilots.push(pilot);
  pushEvent(state, 'recruit', `Assigned generic wing pilot ${pilot.name} (${cost} Cr, +5% wing).`);
  return { ok: true, pilot, cost };
}

export function setSatoLogistics(state, active) {
  state.satoLogisticsAssigned = Boolean(active);
  return { ok: true, satoLogisticsAssigned: state.satoLogisticsAssigned };
}

// === CREW, PILOTS, RANKS, TALENT & PRISONERS ===
export function recruitCrew(state, amount = 40) {
  const amt = Math.max(10, Math.round(amount));
  const creditsCost = Math.round(amt * 1.5);
  const foodCost = Math.round(amt * 0.5);
  if (state.credits < creditsCost || state.food < foodCost) {
    return { ok: false, error: 'Insufficient credits or food to recruit crew.' };
  }
  state.credits -= creditsCost;
  state.food -= foodCost;
  state.crewPool += amt;
  return { ok: true, crewPool: state.crewPool };
}

export function trainPilots(state, intensity = 1) {
  const level = clamp(Math.round(intensity), 1, 3);
  const cost = 45 * level;
  if (state.credits < cost) return { ok: false, error: 'Insufficient credits for pilot training.' };
  state.credits -= cost;
  const baseGain = level === 1 ? 8 : (level === 2 ? 15 : 24);
  const academyMul = state.research.unlocked.includes('pilot_academy_mk1') ? 1.35 : 1.0;
  const mothMul = state.officers.moth ? 1.20 : 1.0;
  const gain = Math.round(baseGain * academyMul * mothMul);
  state.pilotTraining = clamp(state.pilotTraining + gain, 0, 100);
  return { ok: true, pilotTraining: state.pilotTraining, gain };
}

export function grantStipend(state, officerId) {
  const off = state.officers[officerId];
  if (!off) return { ok: false, error: 'Officer not found.' };
  const cost = 75;
  if (state.credits < cost) return { ok: false, error: 'Insufficient credits for stipend.' };
  state.credits -= cost;
  off.loyalty = clamp((off.loyalty ?? 70) + 15, 0, 100);
  return { ok: true, loyalty: off.loyalty };
}

export function promoteOfficer(state, officerId) {
  const off = state.officers[officerId];
  if (!off || off.isResearcher) return { ok: false, error: 'Officer cannot be promoted.' };
  const next = getNextRank(off.rankId || off.rank);
  if (!next) return { ok: false, error: `${off.name} is already at highest rank.` };
  if ((off.merit || 0) < next.meritReq) {
    return { ok: false, error: `Requires ${next.meritReq} merit (currently ${off.merit || 0}).` };
  }
  off.rankId = next.id;
  off.rank = next.name;
  off.maxFleets = next.maxFleets;
  off.loyalty = clamp((off.loyalty ?? 80) + 8, 0, 100);
  pushEvent(state, 'promotion', `${off.name} promoted to ${next.name} (max ${next.maxFleets} fleets).`);
  return { ok: true, rank: next };
}

export function recruitTalent(state, talentId) {
  const idx = state.talentPool.findIndex((t) => t.id === talentId);
  if (idx < 0) return { ok: false, error: 'Talent not available in pool.' };
  const t = state.talentPool[idx];
  const cost = t.recruitCost || 130;
  if (state.credits < cost) return { ok: false, error: 'Insufficient credits to recruit officer.' };

  state.credits -= cost;
  state.talentPool.splice(idx, 1);
  const rankInfo = getRankInfo(t.rankId);
  state.officers[t.id] = {
    ...t,
    stats: { ...t.stats },
    skill: { ...t.skill },
    rankId: rankInfo.id,
    rank: rankInfo.name,
    maxFleets: rankInfo.maxFleets,
    merit: rankInfo.meritReq,
    assignedFleetIds: [],
  };
  pushEvent(state, 'recruit', `${t.name} joined the Eden Coalition officer corps!`);
  return { ok: true, officer: state.officers[t.id] };
}

export function recruitPrisoner(state, admiralId) {
  const prisoner = state.prisoners[admiralId];
  if (!prisoner) return { ok: false, error: 'Prisoner not found in detention.' };
  const baseCost = prisoner.persuadeCost || 160;
  const xenoDiscount = state.research?.unlocked?.includes('xeno_empathy_protocol') ? 0.25 : 0;
  const discount = Math.min(0.65, (state.espionage.persuadeBonus || 0) + xenoDiscount);
  const cost = Math.round(baseCost * (1 - discount));
  if (state.credits < cost) return { ok: false, error: `Requires ${cost} credits to persuade ${prisoner.name}.` };

  state.credits -= cost;
  delete state.prisoners[admiralId];
  if (!state.capturedOrRecruitedMutants.includes(admiralId)) {
    state.capturedOrRecruitedMutants.push(admiralId);
  }
  const rankInfo = getRankInfo(prisoner.rankId || 'rear_admiral');
  const inducted = {
    ...prisoner,
    stats: { ...prisoner.stats },
    skill: { ...prisoner.skill },
    faction: 'eden',
    rankId: rankInfo.id,
    rank: rankInfo.name,
    maxFleets: rankInfo.maxFleets,
    loyalty: 82,
    ambition: 42,
    merit: rankInfo.meritReq,
    assignedFleetIds: [],
  };
  state.officers[admiralId] = inducted;
  pushEvent(state, 'recruit', `${inducted.name} renounced Vespera and swore loyalty to Eden Coalition!`);
  return { ok: true, officer: inducted };
}

// === DIPLOMACY & ESPIONAGE ===
export function diplomacyAction(state, factionId, action) {
  if (factionId !== 'syndicate') {
    return { ok: false, error: 'Queen Vespera refuses diplomatic treaties.' };
  }
  const hasDipCorps = state.research?.unlocked?.includes('diplomatic_corps');
  const costMul = hasDipCorps ? 0.80 : 1.0;
  const relMul = hasDipCorps ? 1.25 : 1.0;

  if (action === 'gift') {
    const cost = Math.round(90 * costMul);
    if (state.credits < cost) return { ok: false, error: `Requires ${cost} credits.` };
    state.credits -= cost;
    state.relations.syndicate = clamp(state.relations.syndicate + Math.round(18 * relMul), -100, 100);
    return { ok: true, relations: state.relations.syndicate };
  }
  if (action === 'trade') {
    const cost = Math.round(100 * costMul);
    if (state.credits < cost) return { ok: false, error: `Requires ${cost} credits.` };
    if (state.relations.syndicate < 0) return { ok: false, error: 'Syndicate relations too hostile for trade.' };
    state.credits -= cost;
    if (state.treaties.syndicate === 'none') state.treaties.syndicate = 'trade';
    state.relations.syndicate = clamp(state.relations.syndicate + Math.round(10 * relMul), -100, 100);
    pushEvent(state, 'diplomacy', 'Trade pact signed with the Free Belt Syndicate (+40 credits/turn).');
    return { ok: true, treaty: state.treaties.syndicate };
  }
  if (action === 'non_aggression') {
    const cost = Math.round(80 * costMul);
    if (state.credits < cost) return { ok: false, error: `Requires ${cost} credits.` };
    if (state.relations.syndicate < 15) return { ok: false, error: 'Requires +15 Syndicate relations.' };
    state.credits -= cost;
    if (state.treaties.syndicate !== 'alliance') state.treaties.syndicate = 'nap';
    state.relations.syndicate = clamp(state.relations.syndicate + Math.round(12 * relMul), -100, 100);
    pushEvent(state, 'diplomacy', 'Non-aggression pact ratified with Archon Moraine.');
    return { ok: true, treaty: state.treaties.syndicate };
  }
  if (action === 'alliance') {
    const cost = Math.round(200 * costMul);
    if (state.credits < cost) return { ok: false, error: `Requires ${cost} credits.` };
    if (state.relations.syndicate < 45) return { ok: false, error: 'Requires +45 Syndicate relations.' };
    state.credits -= cost;
    state.treaties.syndicate = 'alliance';
    state.relations.syndicate = clamp(state.relations.syndicate + Math.round(15 * relMul), -100, 100);
    pushEvent(state, 'diplomacy', 'Full military alliance forged with the Free Belt Syndicate!');
    return { ok: true, treaty: 'alliance' };
  }
  return { ok: false, error: `Unknown diplomacy action: ${action}` };
}

export function espionageAction(state, action, targetId = null) {
  if (action === 'recon') {
    if (state.credits < 50) return { ok: false, error: 'Requires 50 credits.' };
    state.credits -= 50;
    if (!targetId || targetId === 'all') {
      for (const s of Object.values(state.sectors)) {
        if (s.owner !== 'eden') s.reconTurns = 3;
      }
    } else if (state.sectors[targetId]) {
      state.sectors[targetId].reconTurns = 3;
      for (const nb of getNeighbors(targetId)) {
        if (state.sectors[nb]) state.sectors[nb].reconTurns = Math.max(state.sectors[nb].reconTurns, 2);
      }
    }
    return { ok: true };
  }
  if (action === 'counter_intel') {
    if (state.credits < 65) return { ok: false, error: 'Requires 65 credits.' };
    state.credits -= 65;
    state.espionage.counterIntelTurns = 2;
    return { ok: true, counterIntelTurns: 2 };
  }
  if (action === 'sabotage') {
    if (state.credits < 85) return { ok: false, error: 'Requires 85 credits.' };
    const sec = state.sectors[targetId];
    const targetFleet = state.fleets.find((f) => f.id === targetId && f.faction !== 'eden');
    if (!sec && !targetFleet) return { ok: false, error: 'Valid enemy sector or fleet target required.' };
    state.credits -= 85;
    if (sec) {
      sec.sabotageTurns = 2;
      for (const f of state.fleets) {
        if (f.sectorId === sec.id && f.faction !== 'eden') f.supply = Math.round(f.supply * 0.65);
      }
    }
    if (targetFleet) targetFleet.supply = Math.round(targetFleet.supply * 0.65);
    return { ok: true };
  }
  if (action === 'persuade') {
    if (state.credits < 70) return { ok: false, error: 'Requires 70 credits.' };
    state.credits -= 70;
    if (targetId && state.officers[targetId]) {
      state.officers[targetId].loyalty = clamp((state.officers[targetId].loyalty ?? 70) + 12, 0, 100);
      return { ok: true, loyalty: state.officers[targetId].loyalty };
    }
    state.espionage.persuadeBonus = Math.min(0.45, (state.espionage.persuadeBonus || 0) + 0.25);
    return { ok: true, persuadeBonus: state.espionage.persuadeBonus };
  }
  return { ok: false, error: `Unknown espionage action: ${action}` };
}

// === R&D TECH TREE ===
export function startResearch(state, techId) {
  const tech = TECH_MAP[techId];
  if (!tech) return { ok: false, error: 'Unknown technology ID.' };
  if (state.research.unlocked.includes(techId)) {
    return { ok: false, error: `${tech.name} is already researched.` };
  }
  for (const reqId of tech.req) {
    if (!state.research.unlocked.includes(reqId)) {
      return { ok: false, error: `Prerequisite ${TECH_MAP[reqId]?.name || reqId} not yet unlocked.` };
    }
  }
  if (tech.requiresRuess && !state.ruessUnlocked) {
    return { ok: false, error: 'Tier-3 Apex research requires Prof. Hal Ruess to be unlocked.' };
  }
  if (state.research.activeTechId !== techId) {
    state.research.activeTechId = techId;
    state.research.progress = 0;
  }
  return { ok: true, tech };
}

// === FLEET MOVEMENT & COLLISIONS ===
export function moveFleet(state, fleetId, destSectorId) {
  const fleet = state.fleets.find((f) => f.id === fleetId && f.faction === 'eden');
  if (!fleet) return { ok: false, error: 'Eden fleet not found.' };
  if (fleet.movedThisTurn) return { ok: false, error: 'This fleet has already moved this turn.' };
  if (!areSectorsAdjacent(fleet.sectorId, destSectorId)) {
    return { ok: false, error: 'Destination sector is not adjacent via a warp lane.' };
  }

  fleet.originSectorId = fleet.sectorId;
  fleet.sectorId = destSectorId;
  fleet.movedThisTurn = true;
  reconcilePendingBattles(state);

  const dest = state.sectors[destSectorId];
  const isAlliedSyndicate = dest.owner === 'syndicate' && state.treaties.syndicate === 'alliance';
  if (dest.owner === 'syndicate' && !isAlliedSyndicate) {
    state.relations.syndicate = clamp(state.relations.syndicate - 25, -100, 100);
    if (state.treaties.syndicate === 'nap' || state.treaties.syndicate === 'trade') {
      state.treaties.syndicate = 'none';
    }
  }

  const defenders = state.fleets.filter(
    (f) => f.sectorId === destSectorId && f.faction !== 'eden'
      && !(f.faction === 'syndicate' && state.treaties.syndicate === 'alliance'),
  );
  const isHostileOwner = dest.owner !== 'eden' && !isAlliedSyndicate;

  // Empty non-fortress/non-capital hostile sector captures immediately
  if (defenders.length === 0 && isHostileOwner && !dest.isFortress && !dest.isCapital) {
    dest.owner = 'eden';
    state.campaignMerit = (state.campaignMerit || 0) + 60;
    if (state.officers.player) state.officers.player.merit = (state.officers.player.merit || 1300) + 60;
    if (['new_arcadia', 'scarlet_march', 'ash_veil'].includes(dest.id) && !state.liberatedWorlds.includes(dest.id)) {
      state.liberatedWorlds.push(dest.id);
      pushEvent(state, 'liberation', `${dest.name} liberated! Captive human colonists freed from Vespera's rule!`);
    } else {
      pushEvent(state, 'capture', `${fleet.callsign} secured undefended sector ${dest.name}.`);
    }
    evaluateCampaignOutcome(state);
    return { ok: true, captured: true, battleQueued: false };
  }

  // Queue battle if hostile defenders exist OR hostile fortress/enemy capital requires siege
  if (defenders.length > 0 || (isHostileOwner && (dest.isFortress || dest.isCapital))) {
    // If fortress/capital had 0 mobile fleets, spawn a garrison defense fleet
    if (defenders.length === 0) {
      const garrFaction = dest.owner;
      const garrFleet = makeFleetObj(state, {
        faction: garrFaction,
        sectorId: destSectorId,
        admiralId: garrFaction === 'chimera' ? 'kraven' : 'moraine',
        callsign: `${dest.name} Garrison`,
        formation: 'ring',
        divTypes: garrFaction === 'chimera'
          ? ['acid_leviathan', 'hive_carrier', 'dir_medusa']
          : ['syndicate_dreadnought', 'corsair_cruiser', 'corsair_cruiser'],
      });
      state.fleets.push(garrFleet);
      syncAssignedFleetIds(state);
      defenders.push(garrFleet);
    }

    const battle = queueSectorBattle(state, destSectorId);
    return { ok: true, captured: false, battleQueued: true, battle };
  }

  return { ok: true, captured: false, battleQueued: false };
}

function queueSectorBattle(state, sectorId) {
  const existing = state.pendingBattles.find((b) => b.sectorId === sectorId);
  const edenFleets = state.fleets.filter((f) => f.faction === 'eden' && f.sectorId === sectorId);
  const sector = state.sectors[sectorId];
  const synAllied = state.treaties.syndicate === 'alliance';
  const chiFleets = state.fleets.filter((f) => f.faction === 'chimera' && f.sectorId === sectorId);
  const synFleets = state.fleets.filter((f) => f.faction === 'syndicate' && f.sectorId === sectorId);
  const hostileSynFleets = synAllied ? [] : synFleets;

  let hostileFaction = 'chimera';
  if (chiFleets.length > 0 && hostileSynFleets.length === 0) {
    hostileFaction = 'chimera';
  } else if (hostileSynFleets.length > 0 && chiFleets.length === 0) {
    hostileFaction = 'syndicate';
  } else if (chiFleets.length > 0 && hostileSynFleets.length > 0) {
    hostileFaction = (sector.owner === 'syndicate' && !synAllied) ? 'syndicate' : 'chimera';
  } else {
    hostileFaction = (sector.owner === 'syndicate' && !synAllied) ? 'syndicate' : 'chimera';
  }

  const enemyFleets = hostileFaction === 'chimera' ? chiFleets : hostileSynFleets;
  const allyFleets = synAllied ? synFleets : [];

  if (edenFleets.length === 0 || enemyFleets.length === 0) return null;

  if (existing) {
    existing.edenFleetIds = edenFleets.map((f) => f.id);
    existing.enemyFaction = hostileFaction;
    existing.enemyFleetIds = enemyFleets.map((f) => f.id);
    existing.allyFaction = allyFleets.length > 0 ? 'syndicate' : null;
    existing.allyFleetIds = allyFleets.map((f) => f.id);
    return existing;
  }

  const battle = {
    id: makeUid(state, 'bat'),
    sectorId,
    sectorName: sector.name,
    edenFleetIds: edenFleets.map((f) => f.id),
    enemyFaction: hostileFaction,
    enemyFleetIds: enemyFleets.map((f) => f.id),
    allyFaction: allyFleets.length > 0 ? 'syndicate' : null,
    allyFleetIds: allyFleets.map((f) => f.id),
    isFortress: Boolean(sector.isFortress),
    fortification: sector.fortification || 1.0,
    fortressOwner: sector.isFortress ? sector.owner : null,
  };
  state.pendingBattles.push(battle);
  return battle;
}

function reconcilePendingBattles(state) {
  if (!Array.isArray(state.pendingBattles)) {
    state.pendingBattles = [];
    return;
  }
  const kept = [];
  for (const bat of state.pendingBattles) {
    if (!bat || !bat.sectorId || !state.sectors[bat.sectorId]) continue;

    const edenInSector = state.fleets.filter((f) => f.faction === 'eden' && f.sectorId === bat.sectorId).map((f) => f.id);
    const edenSet = new Set(edenInSector);
    bat.edenFleetIds = (bat.edenFleetIds || []).filter((id) => edenSet.has(id));
    for (const id of edenInSector) {
      if (!bat.edenFleetIds.includes(id)) bat.edenFleetIds.push(id);
    }
    if (bat.edenFleetIds.length === 0) continue;

    const enemyInSector = state.fleets.filter((f) => f.faction === bat.enemyFaction && f.sectorId === bat.sectorId).map((f) => f.id);
    const enemySet = new Set(enemyInSector);
    bat.enemyFleetIds = (bat.enemyFleetIds || []).filter((id) => enemySet.has(id));
    for (const id of enemyInSector) {
      if (!bat.enemyFleetIds.includes(id)) bat.enemyFleetIds.push(id);
    }
    if (bat.enemyFleetIds.length === 0) continue;

    const synAllied = state.treaties?.syndicate === 'alliance';
    const allyInSector = synAllied
      ? state.fleets.filter((f) => f.faction === 'syndicate' && f.sectorId === bat.sectorId).map((f) => f.id)
      : [];
    bat.allyFaction = allyInSector.length > 0 ? 'syndicate' : null;
    bat.allyFleetIds = allyInSector;

    kept.push(bat);
  }
  state.pendingBattles = kept;
}

// === DEFECTIONS, NPC BATTLES & AI MARCHES ===
export function evaluateDefections(state, rng = null) {
  const roll = rng || (() => nextStateRng(state));
  const occupiedHumanCount = Object.values(state.sectors)
    .filter((s) => s.owner === 'chimera' && s.hasCapturedHumans)
    .length;
  const counterIntel = (state.espionage?.counterIntelTurns || 0) > 0;
  const cipherMul = state.research?.unlocked?.includes('counter_espionage_cipher') ? 0.50 : 1.0;
  const defected = [];

  for (const off of Object.values(state.officers)) {
    if (off.coreLoyalist || off.isResearcher) continue;
    const loyalty = off.loyalty ?? 70;
    if (loyalty >= 60) continue;

    const prob = clamp(
      ((60 - loyalty) * 0.008
      + ((off.ambition || 50) / 100) * 0.08
      + occupiedHumanCount * 0.015
      - (counterIntel ? 0.25 : 0)) * cipherMul,
      0,
      0.35,
    );

    if (roll() < prob) {
      // Vacate Eden fleet command cleanly (preserve Eden ships!)
      for (const f of state.fleets) {
        if (f.faction === 'eden' && f.admiralId === off.id) {
          f.admiralId = null;
        }
        for (const d of f.divisions) {
          if (d.equippedAceId === off.id) d.equippedAceId = null;
        }
      }
      for (const d of state.reserveDivisions) {
        if (d.equippedAceId === off.id) d.equippedAceId = null;
      }

      delete state.officers[off.id];

      const fiefdomCandidates = ['scarlet_march', 'ash_veil', 'new_arcadia'];
      const fiefdom = fiefdomCandidates.find((sid) => state.sectors[sid]?.owner === 'chimera')
        || Object.values(state.sectors).find((s) => s.owner === 'chimera')?.id
        || 'vespera_citadel';

      state.chimeraAdmirals[off.id] = {
        ...off,
        stats: { ...off.stats },
        skill: off.skill ? { ...off.skill } : null,
        faction: 'chimera',
        defectedFrom: 'eden',
        fiefdomSectorId: fiefdom,
        capturableMutant: false,
        assignedFleetIds: [],
      };

      const chiFleet = makeFleetObj(state, {
        faction: 'chimera',
        sectorId: fiefdom,
        admiralId: off.id,
        callsign: `${off.name} Defector Armada`,
        formation: 'spindle',
        divTypes: ['acid_leviathan', 'hive_carrier', 'dir_medusa', 'spore_destroyer'],
      });
      state.fleets.push(chiFleet);
      syncAssignedFleetIds(state);

      pushEvent(
        state,
        'defection',
        `BETRAYAL! ${off.name} was seduced by Vespera's promise of a slave-master fiefdom at ${state.sectors[fiefdom]?.name || fiefdom} and defected to the Chimera Armada!`,
        { officerId: off.id, fiefdomSectorId: fiefdom },
      );
      defected.push(off.id);
    }
  }

  return defected;
}

export function resolveNpcBattle(state, sectorId, chimeraFleets, syndicateFleets, rng = null) {
  const roll = rng || (() => nextStateRng(state));
  const sector = state.sectors[sectorId];
  const fort = sector?.isFortress ? (sector.fortification || 1.45) : 1.0;

  let chiPower = chimeraFleets.reduce((s, f) => s + computeFleetPower(f), 0);
  let synPower = syndicateFleets.reduce((s, f) => s + computeFleetPower(f), 0);
  if (sector?.owner === 'chimera') chiPower *= fort;
  if (sector?.owner === 'syndicate') synPower *= fort;

  const chiAdvantage = chiPower / Math.max(1, chiPower + synPower);
  const winner = roll() < chiAdvantage ? 'chimera' : 'syndicate';
  const loserFleets = winner === 'chimera' ? syndicateFleets : chimeraFleets;
  const winnerFleets = winner === 'chimera' ? chimeraFleets : syndicateFleets;

  // Loser fleets destroyed or heavily mauled; winner takes light-to-moderate losses
  for (const lf of loserFleets) {
    state.fleets = state.fleets.filter((f) => f.id !== lf.id);
  }
  for (const wf of winnerFleets) {
    for (const d of wf.divisions) {
      d.hp = Math.max(Math.round(d.maxHp * 0.25), Math.round(d.hp * 0.72));
    }
    if (wf.divisions.length > 2 && roll() < 0.35) {
      wf.divisions.pop();
    }
  }
  if (sector) sector.owner = winner;
  syncAssignedFleetIds(state);
  pushEvent(state, 'npc_battle', `${winner === 'chimera' ? 'Chimera Armada' : 'Free Belt Syndicate'} prevailed in a clash at ${sector?.name || sectorId}.`);
  return { winner, sectorId };
}

function pickAvailableChimeraAdmiral(state) {
  const excluded = new Set([
    ...Object.keys(state.prisoners),
    ...Object.keys(state.officers),
    ...state.capturedOrRecruitedMutants,
  ]);
  const candidates = Object.values(state.chimeraAdmirals).filter(
    (a) => !excluded.has(a.id) && (a.assignedFleetIds || []).length < getRankInfo(a.rankId || a.rank).maxFleets,
  );
  if (candidates.length === 0) return 'kraven';
  return candidates[0].id;
}

function stepAiFactions(state, rng) {
  const lockedBattleSectors = new Set((state.pendingBattles || []).map((b) => b.sectorId));

  // 1. Periodic Chimera reinforcement (respecting anti-cloning guard)
  const chiFleets = state.fleets.filter((f) => f.faction === 'chimera');
  const chiShipyards = Object.values(state.sectors).filter((s) => s.owner === 'chimera' && s.shipyardLevel >= 2);
  if (chiFleets.length < 6 && chiShipyards.length > 0 && state.turn % 2 === 0) {
    const yard = chiShipyards[Math.floor(rng() * chiShipyards.length)];
    const admId = pickAvailableChimeraAdmiral(state);
    const adm = state.chimeraAdmirals[admId];
    if (adm && !state.prisoners[admId] && !state.officers[admId] && !state.capturedOrRecruitedMutants.includes(admId)) {
      const f = makeFleetObj(state, {
        faction: 'chimera',
        sectorId: yard.id,
        admiralId: admId,
        callsign: `${adm.name} Strike Brood`,
        formation: 'spindle',
        divTypes: ['acid_leviathan', 'hive_carrier', 'dir_medusa', 'spore_destroyer'],
      });
      state.fleets.push(f);
      syncAssignedFleetIds(state);
    }
  }

  // 2. Chimera AI marches along warp lanes toward Titan Gate Fortress, Lancer Station, or Red Horizon
  const priorityTargets = ['titan_gate_fortress', 'lancer_station', 'red_horizon', 'shadow_rift', 'eden_prime'];
  for (const f of state.fleets.filter((fl) => fl.faction === 'chimera')) {
    if (lockedBattleSectors.has(f.sectorId)) continue;
    if (f.admiralId === 'vespera' && f.sectorId === 'vespera_citadel' && state.turn < 6) continue;
    // Do not abandon fortress if Eden is adjacent unless reinforced
    const sec = state.sectors[f.sectorId];
    const neighbors = getNeighbors(f.sectorId);
    if (sec?.isFortress && neighbors.some((n) => state.sectors[n]?.owner === 'eden')) {
      const alliesHere = state.fleets.filter((af) => af.faction === 'chimera' && af.sectorId === f.sectorId).length;
      if (alliesHere < 2) continue;
    }

    if (rng() < 0.45) continue;
    const hostileNeighbors = neighbors.filter((nid) => {
      const ns = state.sectors[nid];
      return ns && ns.owner !== 'chimera';
    });
    if (hostileNeighbors.length > 0) {
      hostileNeighbors.sort((a, b) => {
        const ia = priorityTargets.indexOf(a);
        const ib = priorityTargets.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      const destId = hostileNeighbors[0];
      f.originSectorId = f.sectorId;
      f.sectorId = destId;

      const dest = state.sectors[destId];
      const hasDef = state.fleets.some((df) => df.sectorId === destId && df.faction !== 'chimera');
      if (!hasDef && !dest.isFortress && !dest.isCapital) {
        dest.owner = 'chimera';
      }
    }
  }

  // 3. Syndicate AI marches
  for (const f of state.fleets.filter((fl) => fl.faction === 'syndicate')) {
    if (lockedBattleSectors.has(f.sectorId)) continue;
    if (rng() < 0.5) continue;
    const neighbors = getNeighbors(f.sectorId);
    if (state.treaties.syndicate === 'alliance') {
      const chiNb = neighbors.find((nid) => state.sectors[nid]?.owner === 'chimera');
      if (chiNb) {
        f.originSectorId = f.sectorId;
        f.sectorId = chiNb;
        if (!state.fleets.some((df) => df.sectorId === chiNb && df.faction !== 'syndicate')
          && !state.sectors[chiNb].isFortress && !state.sectors[chiNb].isCapital) {
          state.sectors[chiNb].owner = 'syndicate';
        }
      }
    } else if (state.relations.syndicate < -20) {
      const edenNb = neighbors.find((nid) => state.sectors[nid]?.owner === 'eden');
      if (edenNb) {
        f.originSectorId = f.sectorId;
        f.sectorId = edenNb;
      }
    }
  }

  // 4. Resolve sector collisions across all 17 sectors
  for (const sec of Object.values(state.sectors)) {
    const chiHere = state.fleets.filter((f) => f.sectorId === sec.id && f.faction === 'chimera');
    const synHere = state.fleets.filter((f) => f.sectorId === sec.id && f.faction === 'syndicate');
    const edenHere = state.fleets.filter((f) => f.sectorId === sec.id && f.faction === 'eden');

    if (chiHere.length > 0 && synHere.length > 0 && edenHere.length === 0) {
      resolveNpcBattle(state, sec.id, chiHere, synHere, rng);
    }
    if (edenHere.length > 0) {
      const hostileExists = chiHere.length > 0 || (synHere.length > 0 && state.treaties.syndicate !== 'alliance');
      if (hostileExists) queueSectorBattle(state, sec.id);
    }
  }
  reconcilePendingBattles(state);
}

export function evaluateCampaignOutcome(state) {
  const sectors = Object.values(state.sectors);
  const chimeraSectors = sectors.filter((s) => s.owner === 'chimera');
  if ((state.sectors.new_arcadia?.owner === 'eden' && state.sectors.vespera_citadel?.owner === 'eden')
    || chimeraSectors.length === 0) {
    state.victory = true;
    state.outcomeReason = 'Vespera’s bio-mechanical empire has fallen and New Arcadia is free!';
    return 'victory';
  }

  const edenFleets = state.fleets.filter((f) => f.faction === 'eden');
  const edenHasShipyard = sectors.some((s) => s.owner === 'eden' && s.shipyardLevel > 0);
  if (state.sectors.eden_prime?.owner !== 'eden' || (edenFleets.length === 0 && !edenHasShipyard)) {
    state.defeat = true;
    state.outcomeReason = 'Eden Prime fell or the Coalition lost all operational fleets and shipyards.';
    return 'defeat';
  }
  return null;
}

export function stepTurn(state, options = {}) {
  const rng = options.rng || (() => nextStateRng(state));
  if (state.victory || state.defeat) {
    return { ok: false, error: 'Campaign already concluded.', state };
  }

  state.turn += 1;

  // 1. Colony Economy, Agriculture & Supply
  const edenSectors = Object.values(state.sectors).filter((s) => s.owner === 'eden');
  const tradeBonus = (state.treaties.syndicate === 'trade' || state.treaties.syndicate === 'alliance') ? 0.12 : 0;
  const tradeFlat = (state.treaties.syndicate === 'trade' || state.treaties.syndicate === 'alliance') ? 40 : 0;
  const techAgriBonus = state.research.unlocked.includes('hydroponic_convoys') ? 0.25 : 0;
  const techMineralBonus = state.research.unlocked.includes('deep_belt_extraction') ? 0.25 : 0;
  const techCreditBonus = state.research.unlocked.includes('galactic_supply_web') ? 0.15 : 0;
  const upkeepMul = state.research.unlocked.includes('galactic_supply_web') ? 0.75 : 1.0;

  const sato = state.officers.sato;
  const satoStationed = state.satoLogisticsAssigned
    || (sato && (sato.assignedFleetIds || []).length === 0)
    || state.fleets.some((f) => f.faction === 'eden' && f.admiralId === 'sato' && f.sectorId === 'willowfall_orbital');
  const satoAgriBonus = sato ? (satoStationed ? 0.50 : 0.35) : 0;

  const baseCredits = edenSectors.reduce((s, sec) => s + sec.creditsYield, 0);
  const baseMinerals = edenSectors.reduce((s, sec) => s + sec.mineralsYield, 0);
  const baseAgri = edenSectors.reduce((s, sec) => s + sec.agriYield, 0);

  const creditsGain = Math.round(baseCredits * (1 + tradeBonus + techCreditBonus)) + tradeFlat;
  const mineralsGain = Math.round(baseMinerals * (1 + techMineralBonus));
  const foodProduced = Math.round(baseAgri * (1 + satoAgriBonus + techAgriBonus));

  const edenFleets = state.fleets.filter((f) => f.faction === 'eden');
  const totalDivs = edenFleets.reduce((s, f) => s + f.divisions.length, 0);
  const foodUpkeep = Math.round((totalDivs * 14 + edenFleets.length * 10) * upkeepMul);
  const creditsUpkeep = Math.round((totalDivs * 10) * upkeepMul);

  state.credits = Math.max(0, state.credits + creditsGain - creditsUpkeep);
  state.minerals += mineralsGain;

  const hasHydroponics = state.research.unlocked.includes('hydroponic_convoys');
  const hydroSupplyBonus = hasHydroponics ? 15 : 0;
  const availableFood = state.food + foodProduced;
  if (availableFood >= foodUpkeep) {
    state.food = availableFood - foodUpkeep;
    state.supplyStock = Math.min(100, state.supplyStock + 12 + (hasHydroponics ? 5 : 0));
    for (const f of edenFleets) {
      f.supply = 100;
      f.morale = clamp(f.morale + 10, 15, 100);
    }
  } else {
    const foodRatio = clamp(availableFood / Math.max(1, foodUpkeep), 0, 1);
    state.food = 0;
    const scaledSupply = Math.round(clamp(45 + foodRatio * 55 + hydroSupplyBonus, 45, 100));
    state.supplyStock = scaledSupply;
    for (const f of edenFleets) {
      f.supply = scaledSupply;
      f.morale = clamp(f.morale - 8, 25, 100);
    }
  }

  // 2. R&D Progress
  const tikaActive = Boolean(state.officers.tika);
  const rpGain = Math.round((28 + edenSectors.length * 4 + (tikaActive ? 10 : 0)) * (state.ruessUnlocked ? 1.65 : 1.0));
  if (state.research.activeTechId) {
    const tech = TECH_MAP[state.research.activeTechId];
    if (tech) {
      state.research.progress += rpGain;
      if (state.research.progress >= tech.cost) {
        state.research.progress = 0;
        state.research.unlocked.push(tech.id);
        state.research.activeTechId = null;
        if (tech.immediatePilotTraining) {
          state.pilotTraining = clamp(state.pilotTraining + tech.immediatePilotTraining, 0, 100);
        }
        if (tech.supplyBonus) {
          state.supplyStock = clamp(state.supplyStock + tech.supplyBonus, 0, 100);
        }
        if (tech.immediateEarthProgress && state.earthRebuild) {
          state.earthRebuild.progress = clamp((state.earthRebuild.progress || 0) + tech.immediateEarthProgress, 0, 100);
          state.earthRebuild.stage = getEarthStageInfo(state.earthRebuild.progress).stage;
        }
        if (tech.uniqueMaxFleetsBonus) {
          for (const off of Object.values(state.officers)) {
            if (!off.isGeneric && !off.isResearcher && off.faction === 'eden') {
              off.maxFleets = getEffectiveMaxFleets(state, off);
            }
          }
        }
        if (tech.moraleBonus) {
          for (const f of edenFleets) f.morale = clamp(f.morale + tech.moraleBonus, 0, 100);
        }
        pushEvent(state, 'research', `R&D Complete: ${tech.name} — ${tech.effectText}`);
      }
    }
  }

  // 3. Story Unlocks: Prof. Hal Ruess & Retired General
  if (!state.ruessUnlocked && state.turn >= 4) {
    const hasMinesAndLancer = state.sectors.ceres_belt_mine?.owner === 'eden' && state.sectors.lancer_station?.owner === 'eden';
    if (hasMinesAndLancer || state.research.unlocked.length >= 2) {
      state.ruessUnlocked = true;
      state.officers.ruess = { ...RESEARCHERS.ruess, stats: { ...RESEARCHERS.ruess.stats }, assignedFleetIds: [] };
      pushEvent(state, 'story', 'Prof. Hal Ruess emerged from Ceres Belt Vault to join Tika Brandt (1.65x R&D speed, Tier-3 Apex projects unlocked)!');
    }
  }

  if (!state.retiredGeneralUnlocked && state.turn >= 5) {
    const playerOff = state.officers.player;
    const earnedMerit = Math.max(
      state.campaignMerit || 0,
      ((playerOff?.merit ?? 1300) - 1300),
      playerOff?.xp || 0,
    );
    if (state.titanGateBattled || state.sectors.titan_gate_fortress?.owner === 'eden' || earnedMerit >= 300) {
      state.retiredGeneralUnlocked = true;
      const gen = makeCoreEdenAdmirals(state.playerGender).retired_general;
      state.officers.retired_general = { ...gen, stats: { ...gen.stats }, skill: { ...gen.skill }, assignedFleetIds: [] };
      if (!findFlagshipLocation(state, 'flagship_general')) {
        state.reserveDivisions.push(createDivisionSpec(state, 'flagship_general'));
      }
      pushEvent(state, 'story', 'The Old Marshal Steps Out of Retirement! Retired General & Imperial Bastion (FLG-00) are ready for command!');
    }
  }

  // 4. Loyalty Drift, Counter-Espionage Cipher Pulse & Defections
  const occupiedHumanCount = Object.values(state.sectors)
    .filter((s) => s.owner === 'chimera' && s.hasCapturedHumans)
    .length;
  const hasCipher = state.research.unlocked.includes('counter_espionage_cipher');
  if (hasCipher) {
    for (const off of Object.values(state.officers)) {
      if (!off.coreLoyalist && !off.isResearcher) {
        off.loyalty = clamp((off.loyalty ?? 70) + 2, 0, 100);
      }
    }
  }
  if (occupiedHumanCount > 0 && state.supplyStock < 85) {
    for (const off of Object.values(state.officers)) {
      if (!off.coreLoyalist && !off.isResearcher) {
        off.loyalty = clamp((off.loyalty ?? 70) - 2, 0, 100);
      }
    }
  }
  const defections = evaluateDefections(state, rng);

  // 5. Reset movement & decay espionage timers
  for (const f of state.fleets) f.movedThisTurn = false;
  if (state.espionage.counterIntelTurns > 0) state.espionage.counterIntelTurns -= 1;
  for (const s of Object.values(state.sectors)) {
    if (s.reconTurns > 0) s.reconTurns -= 1;
    if (s.sabotageTurns > 0) s.sabotageTurns -= 1;
  }

  // 6. AI Turn & Collisions
  stepAiFactions(state, rng);
  evaluateStoryUnlocks(state);
  evaluateCampaignOutcome(state);

  return {
    ok: true,
    turn: state.turn,
    economy: { creditsGain, creditsUpkeep, mineralsGain, foodProduced, foodUpkeep },
    rpGain,
    defections,
    pendingBattles: state.pendingBattles,
    state,
  };
}

// === TACTICAL INTEGRATION ===
export function buildBattleConfigFromCampaign(state, battleId) {
  const battle = state.pendingBattles.find((b) => b.id === battleId);
  if (!battle) return null;

  const extraAdmirals = {
    ...state.officers,
    ...state.chimeraAdmirals,
    ...state.syndicateAdmirals,
  };

  const arena = { w: 2200, h: 1360 };
  const marginY = 160;
  const spanY = arena.h - marginY * 2;
  const computeSpawnY = (idx, count) => (
    count <= 1 ? arena.h * 0.5 : marginY + (idx / (count - 1)) * spanY
  );
  const enemyTraining = state.difficulty === 'hard' ? 50 : 42;

  const toSimFleet = (f, idx, count, isWest) => ({
    campaignFleetId: f.id,
    admiral: f.admiralId || null,
    callsign: f.callsign,
    x: isWest
      ? 440 + (idx % 2) * 140 + Math.floor(idx / 4) * 80
      : 1740 - (idx % 2) * 140 - Math.floor(idx / 4) * 80,
    y: Math.round(computeSpawnY(idx, count)),
    yaw: isWest ? 0 : Math.PI,
    formation: f.formation || 'spindle',
    supply: f.supply ?? state.supplyStock ?? 100,
    morale: f.morale ?? 100,
    divs: f.divisions.map((d) => ({
      id: d.id,
      typeId: d.typeId,
      hp: d.hp,
      maxHp: d.maxHp,
      shield: d.shield,
      pilotMode: d.pilotMode || 'human',
      trainingLevel: f.faction === 'eden' ? state.pilotTraining : enemyTraining,
      equippedAceId: d.equippedAceId || null,
      embarkedWings: Array.isArray(d.embarkedWings)
        ? [...d.embarkedWings]
        : getDefaultEmbarkedWings(d.typeId),
    })),
  });

  const edenRaw = battle.edenFleetIds
    .map((id) => state.fleets.find((f) => f.id === id))
    .filter(Boolean);
  const allyRaw = (battle.allyFleetIds || [])
    .map((id) => state.fleets.find((f) => f.id === id))
    .filter(Boolean);
  const enemyRaw = battle.enemyFleetIds
    .map((id) => state.fleets.find((f) => f.id === id))
    .filter(Boolean);

  const westCount = edenRaw.length + allyRaw.length;
  const edenFleets = edenRaw.map((f, i) => toSimFleet(f, i, westCount, true));
  const allyFleets = allyRaw.map((f, i) => toSimFleet(f, i + edenRaw.length, westCount, true));
  const enemyFleets = enemyRaw.map((f, i) => toSimFleet(f, i, enemyRaw.length, false));

  return {
    id: battle.id,
    sectorId: battle.sectorId,
    name: `Battle of ${battle.sectorName}`,
    arena,
    enemyFaction: battle.enemyFaction,
    allyFaction: battle.allyFaction,
    isFortress: battle.isFortress,
    fortification: battle.fortification,
    fortressOwner: battle.fortressOwner,
    unlockedTechs: [...state.research.unlocked],
    fleetUpgrades: {
      hull_plating: 0,
      battery_coils: 0,
      shield_caps: 0,
      ion_thrusters: 0,
      ...(state.fleetUpgrades || {}),
    },
    pilotTraining: state.pilotTraining,
    extraAdmirals,
    edenFleets,
    allyFleets,
    enemyFleets,
  };
}

export function applyTacticalResult(state, battleId, result = {}) {
  const bIdx = state.pendingBattles.findIndex((b) => b.id === battleId);
  if (bIdx < 0) return { ok: false, error: 'Pending battle not found.' };
  const battle = state.pendingBattles.splice(bIdx, 1)[0];

  if (battle.sectorId === 'titan_gate_fortress') state.titanGateBattled = true;

  const winner = result.winner || 'eden';
  const enemyAdmiralIdsInBattle = [];
  for (const eid of battle.enemyFleetIds) {
    const ef = state.fleets.find((f) => f.id === eid);
    if (ef?.admiralId && !enemyAdmiralIdsInBattle.includes(ef.admiralId)) {
      enemyAdmiralIdsInBattle.push(ef.admiralId);
    }
  }

  // 1. Write back division HP/losses (aggregating parent tactical fleets & any detached wings)
  if (Array.isArray(result.fleetResults)) {
    const bySimFleetId = new Map();
    for (const fr of result.fleetResults) {
      if (fr && fr.id) bySimFleetId.set(fr.id, fr);
    }

    const groupedByCampaignId = new Map();
    for (const fr of result.fleetResults) {
      if (!fr || fr.isFortressGarrison) continue;
      const parentFr = fr.parentId ? bySimFleetId.get(fr.parentId) : null;
      const resolvedCampaignId = fr.campaignFleetId || fr.parentCampaignFleetId || parentFr?.campaignFleetId || null;
      if (!resolvedCampaignId) continue;

      let entry = groupedByCampaignId.get(resolvedCampaignId);
      if (!entry) {
        entry = { anyAlive: false, divById: new Map(), hasDivPayload: false };
        groupedByCampaignId.set(resolvedCampaignId, entry);
      }
      if (fr.alive) entry.anyAlive = true;
      if (Array.isArray(fr.divisions)) {
        for (const d of fr.divisions) {
          if (d && d.campaignDivId) {
            entry.hasDivPayload = true;
            entry.divById.set(d.campaignDivId, d);
          }
        }
      }
    }

    for (const [campaignFleetId, entry] of groupedByCampaignId.entries()) {
      const cf = state.fleets.find((f) => f.id === campaignFleetId);
      if (!cf) continue;

      if (!entry.hasDivPayload) {
        if (!entry.anyAlive) {
          state.fleets = state.fleets.filter((f) => f.id !== cf.id);
        }
        continue;
      }

      const updated = [];
      for (const cd of cf.divisions) {
        const resDiv = entry.divById.get(cd.id);
        if (resDiv) {
          if (resDiv.alive) {
            const st = SHIP_TYPES[cd.typeId];
            cd.hp = Math.max(1, Math.min(cd.maxHp, Math.round((resDiv.hp / Math.max(1, resDiv.maxHp)) * cd.maxHp)));
            cd.shield = st?.shield || 0;
            updated.push(cd);
          }
        } else if (entry.anyAlive) {
          updated.push(cd);
        }
      }

      if (updated.length === 0) {
        state.fleets = state.fleets.filter((f) => f.id !== cf.id);
      } else {
        cf.divisions = updated;
      }
    }
  } else {
    // Simplified synthetic outcome fallback
    if (winner === 'eden') {
      for (const eid of battle.enemyFleetIds) {
        state.fleets = state.fleets.filter((f) => f.id !== eid);
      }
    } else {
      for (const fid of battle.edenFleetIds) {
        const cf = state.fleets.find((f) => f.id === fid);
        if (cf) {
          for (const d of cf.divisions) d.hp = Math.max(1, Math.round(d.hp * 0.55));
        }
      }
    }
  }

  // 2. Apply Victory / Defeat outcomes
  const capturedMutants = [];
  if (winner === 'eden') {
    // Remove wiped enemy fleets in sector if still around
    for (const eid of battle.enemyFleetIds) {
      const ef = state.fleets.find((f) => f.id === eid);
      if (ef && (!Array.isArray(result.fleetResults) || ef.divisions.length === 0)) {
        state.fleets = state.fleets.filter((f) => f.id !== eid);
      }
    }

    const sector = state.sectors[battle.sectorId];
    const remainingHostiles = state.fleets.some(
      (f) => f.sectorId === battle.sectorId && f.faction !== 'eden'
        && !(f.faction === 'syndicate' && state.treaties.syndicate === 'alliance'),
    );
    const isAlliedSyndicateSector = sector?.owner === 'syndicate' && state.treaties.syndicate === 'alliance';
    if (!remainingHostiles && sector && !isAlliedSyndicateSector) {
      sector.owner = 'eden';
      if (['new_arcadia', 'scarlet_march', 'ash_veil'].includes(sector.id)
        && !state.liberatedWorlds.includes(sector.id)) {
        state.liberatedWorlds.push(sector.id);
        pushEvent(state, 'liberation', `${sector.name} LIBERATED! Enslaved human populations reunited with the Eden Coalition!`);
      } else {
        pushEvent(state, 'victory', `Eden forces captured ${sector.name}!`);
      }
    } else if (remainingHostiles && state.fleets.some((f) => f.sectorId === battle.sectorId && f.faction === 'eden')) {
      queueSectorBattle(state, battle.sectorId);
    }

    // Merit & Loyalty boost for participating Eden officers
    state.campaignMerit = (state.campaignMerit || 0) + 90;
    for (const fid of battle.edenFleetIds) {
      const cf = state.fleets.find((f) => f.id === fid);
      if (cf?.admiralId && state.officers[cf.admiralId]) {
        const off = state.officers[cf.admiralId];
        off.merit = (off.merit || 0) + 90;
        off.xp = (off.xp || 0) + 100;
        if (!off.coreLoyalist) off.loyalty = clamp((off.loyalty ?? 75) + 4, 0, 100);
      }
    }

    // Capture-recruitment roll for defeated evolved mutant admirals
    const defeatedIds = Array.isArray(result.defeatedEnemyAdmiralIds)
      ? result.defeatedEnemyAdmiralIds
      : enemyAdmiralIdsInBattle;
    const roll = result.captureRng || (() => nextStateRng(state));
    const flankRatio = result.flankRatio ?? 0.25;

    for (const admId of defeatedIds) {
      const adm = state.chimeraAdmirals[admId];
      if (!adm || !adm.capturableMutant) continue;
      if (state.prisoners[admId] || state.officers[admId] || state.capturedOrRecruitedMutants.includes(admId)) continue;

      const xenoBonus = state.research?.unlocked?.includes('xeno_empathy_protocol') ? 0.20 : 0;
      const captureChance = clamp(0.40 + (state.espionage.persuadeBonus || 0) + xenoBonus + flankRatio * 0.20, 0, 0.90);
      if (result.forceCapture === true || roll() < captureChance) {
        state.prisoners[admId] = { ...adm, capturedTurn: state.turn };
        state.capturedOrRecruitedMutants.push(admId);
        // Ensure no lingering Chimera fleet references this captured admiral
        for (const f of state.fleets) {
          if (f.faction === 'chimera' && f.admiralId === admId) f.admiralId = null;
        }
        capturedMutants.push(admId);
        pushEvent(state, 'capture', `Evolved mutant commander ${adm.name} was captured! Available for persuasion in Prisoners.`);
      }
    }
  } else {
    // Retreat surviving Eden fleets to originSectorId or nearest Eden-owned sector (excluding lost sector)
    for (const fid of battle.edenFleetIds) {
      const cf = state.fleets.find((f) => f.id === fid);
      if (!cf) continue;
      const retreatTo = (cf.originSectorId && cf.originSectorId !== battle.sectorId && state.sectors[cf.originSectorId]?.owner === 'eden')
        ? cf.originSectorId
        : findNearestOwnedSector(state, battle.sectorId, 'eden', battle.sectorId);
      cf.sectorId = retreatTo;
      cf.morale = Math.max(25, cf.morale - 15);
    }
    for (const off of Object.values(state.officers)) {
      if (!off.coreLoyalist && !off.isResearcher) {
        off.loyalty = clamp((off.loyalty ?? 70) - 2, 0, 100);
      }
    }

    const sector = state.sectors[battle.sectorId];
    const edenOrAllyStillDefending = state.fleets.some(
      (f) => f.sectorId === battle.sectorId
        && (f.faction === 'eden' || (f.faction === 'syndicate' && state.treaties.syndicate === 'alliance')),
    );
    const winnerHoldsSector = state.fleets.some(
      (f) => f.sectorId === battle.sectorId && f.faction === winner,
    );
    if (sector && !edenOrAllyStillDefending && winnerHoldsSector) {
      const prevOwner = sector.owner;
      sector.owner = winner;
      if (prevOwner === 'eden') {
        pushEvent(state, 'loss', `${sector.name} fell to ${winner === 'chimera' ? 'Chimera Armada' : 'Free Belt Syndicate'}!`);
      }
    }

    pushEvent(state, 'retreat', `Eden fleets retreated from ${battle.sectorName}.`);
  }

  syncAssignedFleetIds(state);
  state.lastBattleResult = {
    battleId,
    sectorId: battle.sectorId,
    winner,
    capturedMutants,
    turn: state.turn,
  };
  evaluateStoryUnlocks(state);
  evaluateCampaignOutcome(state);

  return {
    ok: true,
    winner,
    sectorId: battle.sectorId,
    capturedMutants,
    victory: state.victory,
    defeat: state.defeat,
  };
}

// === SAVE EXPORT / IMPORT ===
export function exportSaveJson(state) {
  return JSON.stringify({
    version: 1,
    game: 'earthlight-galactic-chronicles',
    savedAt: new Date().toISOString(),
    state,
  }, null, 2);
}

const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function importSaveJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'Empty save payload.' };
  }
  let hasForbiddenKey = false;
  let parsed;
  try {
    parsed = JSON.parse(text, (key, value) => {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        hasForbiddenKey = true;
        return undefined;
      }
      return value;
    });
  } catch (err) {
    return { ok: false, error: 'Invalid JSON syntax in save file.' };
  }

  if (hasForbiddenKey) {
    return { ok: false, error: 'Rejected unsafe prototype key in save file.' };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Save payload is not a JSON object.' };
  }
  // Reject Sato's Harvest farm saves explicitly or via strict schema check
  if (parsed.v === 1 && parsed.cal && parsed.fields) {
    return { ok: false, error: "Rejected Sato's Harvest farm save; please select an Earthlight Galactic Chronicles save." };
  }
  if (parsed.version !== 1 || parsed.game !== 'earthlight-galactic-chronicles') {
    return { ok: false, error: 'Unsupported save format or wrong game identifier.' };
  }
  const s = parsed.state;
  if (
    !isPlainObject(s)
    || typeof s.turn !== 'number'
    || !Number.isFinite(s.turn)
    || s.turn < 1
    || !isPlainObject(s.sectors)
    || !isPlainObject(s.officers)
    || !Array.isArray(s.fleets)
    || !Object.values(s.sectors).every((sec) => isPlainObject(sec))
    || !Object.values(s.officers).every((off) => isPlainObject(off))
    || !s.fleets.every((f) => isPlainObject(f))
  ) {
    return { ok: false, error: 'Corrupted campaign state fields in save file.' };
  }
  if (s.research !== undefined && (!isPlainObject(s.research) || !Array.isArray(s.research.unlocked))) {
    return { ok: false, error: 'Corrupted research state in save file.' };
  }
  if (s.relations !== undefined && !isPlainObject(s.relations)) {
    return { ok: false, error: 'Corrupted relations state in save file.' };
  }
  if (s.treaties !== undefined && !isPlainObject(s.treaties)) {
    return { ok: false, error: 'Corrupted treaties state in save file.' };
  }
  if (s.pendingBattles !== undefined && !Array.isArray(s.pendingBattles)) {
    return { ok: false, error: 'Corrupted pendingBattles state in save file.' };
  }
  if (s.reserveDivisions !== undefined && !Array.isArray(s.reserveDivisions)) {
    return { ok: false, error: 'Corrupted reserveDivisions state in save file.' };
  }
  if (s.reserveWings !== undefined && !Array.isArray(s.reserveWings)) {
    return { ok: false, error: 'Corrupted reserveWings state in save file.' };
  }
  if (!Array.isArray(s.reserveWings)) {
    s.reserveWings = [];
  }
  if (!Array.isArray(s.recruitedAces)) {
    s.recruitedAces = [];
  }
  if (!Array.isArray(s.genericPilots)) {
    s.genericPilots = [];
  }
  // Backfill embarkedWings for older saves on any hangar-capable division
  for (const f of s.fleets) {
    if (!Array.isArray(f.divisions)) continue;
    for (const d of f.divisions) {
      if (!isPlainObject(d)) continue;
      const slots = SHIP_TYPES[d.typeId]?.hangarSlots || 0;
      if (slots > 0 && !Array.isArray(d.embarkedWings)) {
        d.embarkedWings = getDefaultEmbarkedWings(d.typeId);
      } else if (!Array.isArray(d.embarkedWings)) {
        d.embarkedWings = [];
      }
    }
  }
  for (const d of (s.reserveDivisions || [])) {
    if (!isPlainObject(d)) continue;
    const slots = SHIP_TYPES[d.typeId]?.hangarSlots || 0;
    if (slots > 0 && !Array.isArray(d.embarkedWings)) {
      d.embarkedWings = getDefaultEmbarkedWings(d.typeId);
    } else if (!Array.isArray(d.embarkedWings)) {
      d.embarkedWings = [];
    }
  }
  if (s.prisoners !== undefined && !isPlainObject(s.prisoners)) {
    return { ok: false, error: 'Corrupted prisoners state in save file.' };
  }
  if (s.chimeraAdmirals !== undefined && !isPlainObject(s.chimeraAdmirals)) {
    return { ok: false, error: 'Corrupted chimeraAdmirals state in save file.' };
  }
  if (s.syndicateAdmirals !== undefined && !isPlainObject(s.syndicateAdmirals)) {
    return { ok: false, error: 'Corrupted syndicateAdmirals state in save file.' };
  }
  // Safely default newer upgrade fields when loading older v1 saves
  if (!isPlainObject(s.fleetUpgrades)) {
    s.fleetUpgrades = { hull_plating: 0, battery_coils: 0, shield_caps: 0, ion_thrusters: 0 };
  } else {
    s.fleetUpgrades = {
      hull_plating: Number(s.fleetUpgrades.hull_plating) || 0,
      battery_coils: Number(s.fleetUpgrades.battery_coils) || 0,
      shield_caps: Number(s.fleetUpgrades.shield_caps) || 0,
      ion_thrusters: Number(s.fleetUpgrades.ion_thrusters) || 0,
    };
  }
  for (const sec of Object.values(s.sectors)) {
    if (!isPlainObject(sec.upgrades)) sec.upgrades = { agri: 0, economy: 0, fortress: 0 };
  }
  if (!isPlainObject(s.earthRebuild)) {
    s.earthRebuild = { progress: 15, stage: 0, projectsDone: [] };
  } else if (!Array.isArray(s.earthRebuild.projectsDone)) {
    s.earthRebuild.projectsDone = [];
  }
  if (!isPlainObject(s.story)) {
    s.story = { completedChapters: [], unlockedChapters: ['ch1_ashes'], choices: {} };
  }
  if (!isPlainObject(s.bonds)) {
    s.bonds = { sato: 45, rell: 45, moth: 40, tika: 35 };
  }
  if (!isPlainObject(s.exploration)) {
    s.exploration = { scannedNodes: {}, farmPlots: { eden_prime: 2, willowfall_orbital: 2, planet_earth: 1 }, lastHarvestTurn: {}, localSims: {} };
  }
  syncAssignedFleetIds(s);
  return { ok: true, state: s };
}

// === REBUILDING PLANET EARTH, STORYLINE, BONDS, MINI-FARM SIM & EXPLORATION ===
export function evaluateStoryUnlocks(state) {
  if (!state.story) state.story = { completedChapters: [], unlockedChapters: ['ch1_ashes'], choices: {} };
  const unlock = (id) => {
    if (!state.story.unlockedChapters.includes(id)) {
      state.story.unlockedChapters.push(id);
      pushEvent(state, 'story', `New Story Chapter unlocked: ${id.toUpperCase()} — open Story (📖) to play!`);
    }
  };
  unlock('ch1_ashes');
  if (state.turn >= 2 || (state.earthRebuild?.progress || 0) >= 25) unlock('ch2_earth');
  if (state.turn >= 3) unlock('ch3_belt');
  if (state.ruessUnlocked || state.turn >= 4) unlock('ch4_ruess');
  if (state.turn >= 5 || Object.values(state.officers).some((o) => !o.coreLoyalist && (o.loyalty ?? 100) < 65)) {
    unlock('ch5_temptation');
  }
  if ((state.liberatedWorlds || []).length > 0) unlock('ch6_arcadia');
  if (state.victory || state.sectors.vespera_citadel?.owner === 'eden') unlock('ch7_chrysalis');
}

export function rebuildEarthProject(state, projectId) {
  const proj = EARTH_PROJECTS.find((p) => p.id === projectId);
  if (!proj) return { ok: false, error: 'Unknown Earth reclamation project.' };
  if (!state.earthRebuild) state.earthRebuild = { progress: 15, stage: 0, projectsDone: [] };
  if (state.earthRebuild.projectsDone.includes(projectId)) {
    return { ok: false, error: `${proj.name} is already completed.` };
  }
  if (state.sectors.planet_earth?.owner !== 'eden') {
    return { ok: false, error: 'Planet Earth must be held by Eden Coalition to rebuild.' };
  }
  const disc = getBuildDiscountMul(state) * (state.research?.unlocked?.includes('terraforming_biospheres') ? 0.80 : 1.0);
  const cr = Math.round(proj.cost.credits * disc);
  const mn = Math.round(proj.cost.minerals * disc);
  const fd = proj.cost.food || 0;
  if (state.credits < cr || state.minerals < mn || state.food < fd) {
    return { ok: false, error: `Insufficient resources (needs ${cr} Cr, ${mn} Min${fd ? `, ${fd} Food` : ''}).` };
  }

  state.credits -= cr;
  state.minerals -= mn;
  state.food -= fd;
  state.earthRebuild.projectsDone.push(projectId);
  state.earthRebuild.progress = clamp((state.earthRebuild.progress || 0) + proj.progress, 0, 100);
  const stageInfo = getEarthStageInfo(state.earthRebuild.progress);
  state.earthRebuild.stage = stageInfo.stage;

  const earth = state.sectors.planet_earth;
  if (earth) {
    if (projectId === 'biosphere_seeding') earth.agriYield += 25;
    if (projectId === 'orbital_elevator') {
      earth.creditsYield += 40;
      earth.mineralsYield += 35;
      earth.shipyardLevel = Math.max(earth.shipyardLevel, 2);
    }
    if (projectId === 'terran_shipyard') {
      earth.shipyardLevel = 3;
      state.crewPool += 45;
    }
    if (projectId === 'blue_marble_accord') {
      earth.creditsYield += 60;
      earth.agriYield += 50;
      for (const o of Object.values(state.officers)) {
        if (!o.coreLoyalist && !o.isResearcher) o.loyalty = clamp((o.loyalty ?? 70) + 10, 0, 100);
      }
    }
  }
  pushEvent(state, 'story', `Earth Reclamation: ${proj.name} complete! (${state.earthRebuild.progress}% — ${stageInfo.name})`);
  evaluateStoryUnlocks(state);
  return { ok: true, project: proj, progress: state.earthRebuild.progress, stage: stageInfo };
}

export function harvestSectorFarm(state, sectorId) {
  const sec = state.sectors?.[sectorId];
  if (!sec || sec.owner !== 'eden') return { ok: false, error: 'Only Eden-controlled sectors can be harvested.' };
  if (!state.exploration) state.exploration = { scannedNodes: {}, farmPlots: {}, lastHarvestTurn: {}, localSims: {} };
  if (state.exploration.lastHarvestTurn[sectorId] === state.turn) {
    return { ok: false, error: 'Already harvested this turn! Advance turn for fresh crops.' };
  }
  const plots = Math.max(1, state.exploration.farmPlots?.[sectorId] || 1);
  const satoBonus = state.officers.sato ? 1.35 : 1.0;
  const foodGain = Math.round((32 + plots * 18) * satoBonus);
  const crGain = Math.round((18 + plots * 10) * satoBonus);
  state.food += foodGain;
  state.credits += crGain;
  state.exploration.lastHarvestTurn[sectorId] = state.turn;
  for (const f of state.fleets) {
    if (f.faction === 'eden' && f.sectorId === sectorId) f.morale = clamp(f.morale + 5, 0, 100);
  }
  pushEvent(state, 'harvest', `${sec.name} mini-harvest: +${foodGain} Food, +${crGain} Cr!`);
  return { ok: true, foodGain, crGain, plots };
}

export function buildLocalSimModule(state, sectorId, moduleKind) {
  const sec = state.sectors?.[sectorId];
  const mod = LOCAL_SIM_MODULES[moduleKind];
  if (!sec || sec.owner !== 'eden') return { ok: false, error: 'Sector not controlled by Eden Coalition.' };
  if (!mod) return { ok: false, error: 'Unknown colony module.' };
  if (!state.exploration) state.exploration = { scannedNodes: {}, farmPlots: {}, lastHarvestTurn: {}, localSims: {} };
  const disc = getBuildDiscountMul(state);
  const cr = Math.round(mod.cost.credits * disc);
  const mn = Math.round(mod.cost.minerals * disc);
  if (state.credits < cr || state.minerals < mn) {
    return { ok: false, error: `Insufficient resources (needs ${cr} Cr, ${mn} Min).` };
  }
  state.credits -= cr;
  state.minerals -= mn;
  if (!state.exploration.localSims[sectorId]) state.exploration.localSims[sectorId] = [];
  state.exploration.localSims[sectorId].push(moduleKind);

  if (moduleKind === 'hydro_plot') {
    state.exploration.farmPlots[sectorId] = (state.exploration.farmPlots[sectorId] || 1) + 1;
    sec.agriYield += 18;
  } else if (moduleKind === 'solar_array') {
    sec.creditsYield += 22;
    sec.mineralsYield += 12;
  } else if (moduleKind === 'flight_sim') {
    state.pilotTraining = clamp(state.pilotTraining + 4, 0, 100);
    state.crewPool += 15;
  } else if (moduleKind === 'terra_spire') {
    if (sectorId === 'planet_earth') {
      if (!state.earthRebuild) state.earthRebuild = { progress: 15, stage: 0, projectsDone: [] };
      state.earthRebuild.progress = clamp(state.earthRebuild.progress + 10, 0, 100);
      state.earthRebuild.stage = getEarthStageInfo(state.earthRebuild.progress).stage;
    } else {
      sec.agriYield += 15;
      for (const o of Object.values(state.officers)) {
        if (!o.coreLoyalist && !o.isResearcher) o.loyalty = clamp((o.loyalty ?? 70) + 4, 0, 100);
      }
    }
  }
  pushEvent(state, 'upgrade', `${sec.name}: constructed ${mod.name}.`);
  return { ok: true, moduleKind, count: state.exploration.localSims[sectorId].length };
}

export function exploreSectorNode(state, sectorId, nodeId, reward = {}) {
  if (!state.exploration) state.exploration = { scannedNodes: {}, farmPlots: {}, lastHarvestTurn: {}, localSims: {} };
  const key = `${sectorId}:${nodeId}`;
  if (state.exploration.scannedNodes[key]) {
    return { ok: false, error: 'Already scanned this site.', alreadyScanned: true };
  }
  state.exploration.scannedNodes[key] = state.turn;
  const gained = [];
  if (reward.credits) { state.credits += reward.credits; gained.push(`+${reward.credits} Cr`); }
  if (reward.minerals) { state.minerals += reward.minerals; gained.push(`+${reward.minerals} Min`); }
  if (reward.food) { state.food += reward.food; gained.push(`+${reward.food} Food`); }
  if (reward.crew) { state.crewPool += reward.crew; gained.push(`+${reward.crew} Crew`); }
  if (reward.pilotTraining) {
    state.pilotTraining = clamp(state.pilotTraining + reward.pilotTraining, 0, 100);
    gained.push(`+${reward.pilotTraining}% Pilots`);
  }
  if (reward.rp && state.research?.activeTechId) {
    state.research.progress += reward.rp;
    gained.push(`+${reward.rp} RP`);
  } else if (reward.rp) {
    state.credits += reward.rp;
    gained.push(`+${reward.rp} Cr (Research Grant)`);
  }
  if (reward.earthProgress && state.earthRebuild) {
    state.earthRebuild.progress = clamp(state.earthRebuild.progress + reward.earthProgress, 0, 100);
    state.earthRebuild.stage = getEarthStageInfo(state.earthRebuild.progress).stage;
    gained.push(`+${reward.earthProgress}% Earth Rebuild`);
  }
  pushEvent(state, 'explore', `Explored ${state.sectors[sectorId]?.name || sectorId} anomaly: ${gained.join(', ')}.`);
  return { ok: true, key, gained };
}

export function talkToOfficer(state, officerId, giftMode = false) {
  if (!state.bonds) state.bonds = {};
  if (giftMode) {
    if (state.credits < 40) return { ok: false, error: 'Need 40 Cr to send a gift.' };
    state.credits -= 40;
  }
  const prev = state.bonds[officerId] || 20;
  const gain = giftMode ? 18 : 8;
  const next = clamp(prev + gain, 0, 100);
  state.bonds[officerId] = next;

  const off = state.officers[officerId];
  if (off && !off.coreLoyalist && !off.isResearcher) {
    off.loyalty = clamp((off.loyalty ?? 70) + (giftMode ? 10 : 4), 0, 100);
  }
  let milestone = null;
  if (prev < 50 && next >= 50) {
    milestone = 'Trusted Ally! (+50 Bond — Morale & Loyalty boosted)';
    if (off && !off.coreLoyalist) off.loyalty = clamp((off.loyalty ?? 70) + 6, 0, 100);
  } else if (prev < 80 && next >= 80) {
    milestone = 'Sworn Bond! (+80 Bond — +20 Merit)';
    if (off) off.merit = (off.merit || 0) + 20;
  }
  return { ok: true, bond: next, gain, milestone };
}

export function completeStoryChapter(state, chapterId, choiceId = 'a', rewards = {}) {
  if (!state.story) state.story = { completedChapters: [], unlockedChapters: ['ch1_ashes'], choices: {} };
  if (state.story.completedChapters.includes(chapterId)) {
    return { ok: false, error: 'Chapter already completed.' };
  }
  state.story.completedChapters.push(chapterId);
  state.story.choices[chapterId] = choiceId;

  const r = rewards || {};
  if (r.credits) state.credits += r.credits;
  if (r.minerals) state.minerals += r.minerals;
  if (r.food) state.food += r.food;
  if (r.crew) state.crewPool += r.crew;
  if (r.rp && state.research?.activeTechId) state.research.progress += r.rp;
  if (r.satoBond) state.bonds.sato = clamp((state.bonds.sato || 40) + r.satoBond, 0, 100);
  if (r.earthProgress && state.earthRebuild) {
    state.earthRebuild.progress = clamp(state.earthRebuild.progress + r.earthProgress, 0, 100);
    state.earthRebuild.stage = getEarthStageInfo(state.earthRebuild.progress).stage;
  }
  if (r.syndicateRel) state.relations.syndicate = clamp(state.relations.syndicate + r.syndicateRel, -100, 100);
  if (r.counterIntel) state.espionage.counterIntelTurns = (state.espionage.counterIntelTurns || 0) + r.counterIntel;
  if (r.persuadeBonus) state.espionage.persuadeBonus = Math.min(0.45, (state.espionage.persuadeBonus || 0) + r.persuadeBonus);
  if (r.loyaltyAll) {
    for (const o of Object.values(state.officers)) {
      if (!o.coreLoyalist && !o.isResearcher) o.loyalty = clamp((o.loyalty ?? 70) + r.loyaltyAll, 0, 100);
    }
  }
  if (r.moraleAll) {
    for (const f of state.fleets) if (f.faction === 'eden') f.morale = clamp(f.morale + r.moraleAll, 0, 100);
  }
  pushEvent(state, 'story', `Completed Story Chapter: ${chapterId.toUpperCase()}!`);
  evaluateStoryUnlocks(state);
  return { ok: true, chapterId, choiceId };
}
