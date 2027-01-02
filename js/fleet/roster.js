// Earthlight: Galactic Chronicles — De Novo Ship Roster, Admirals, Ranks, Tech Tree, Sectors, Aces & Scenarios
// Zero ROM dependencies and zero DOM/browser globals: safe for Node ESM simulation & browser.

export const RANKS = [
  { id: 'captain',       name: 'Captain',       maxFleets: 1, cmdBonus: 1.00, meritReq: 0 },
  { id: 'commodore',     name: 'Commodore',     maxFleets: 1, cmdBonus: 1.05, meritReq: 100 },
  { id: 'rear_admiral',  name: 'Rear Admiral',  maxFleets: 2, cmdBonus: 1.12, meritReq: 250 },
  { id: 'vice_admiral',  name: 'Vice Admiral',  maxFleets: 3, cmdBonus: 1.18, meritReq: 450 },
  { id: 'admiral',       name: 'Admiral',       maxFleets: 4, cmdBonus: 1.25, meritReq: 700 },
  { id: 'general',       name: 'General',       maxFleets: 4, cmdBonus: 1.28, meritReq: 950 },
  { id: 'grand_marshal', name: 'Grand Marshal', maxFleets: 5, cmdBonus: 1.35, meritReq: 1300 },
];

export const RANK_MAP = Object.fromEntries(RANKS.map((r) => [r.id, r]));

export function getRankInfo(rankOrId) {
  if (!rankOrId) return RANKS[0];
  return RANK_MAP[rankOrId]
    || RANKS.find((r) => r.name.toLowerCase() === String(rankOrId).toLowerCase())
    || RANKS[0];
}

export function getNextRank(rankOrId) {
  const cur = getRankInfo(rankOrId);
  const idx = RANKS.findIndex((r) => r.id === cur.id);
  return idx >= 0 && idx + 1 < RANKS.length ? RANKS[idx + 1] : null;
}

export const FORMATIONS = {
  spindle: {
    id: 'spindle', key: '1', name: 'Spindle', short: 'Spindle',
    desc: 'Spearhead breakthrough: +26% speed, +24% front armor, +15% nose firepower, -20% flank armor.',
    speedMul: 1.26, turnMul: 1.05, fireMul: 1.15, frontArmor: 1.24, flankArmor: 0.80, rearArmor: 0.72,
    // Relative division slots (x = forward, y = right)
    slots: [
      { x:  44, y:   0 },
      { x:  14, y: -26 },
      { x:  14, y:  26 },
      { x: -18, y: -40 },
      { x: -18, y:  40 },
      { x: -38, y:   0 },
    ],
  },
  crescent: {
    id: 'crescent', key: '2', name: 'Crescent', short: 'Crescent',
    desc: 'Crane-wing envelopment: +28% firepower & flanking crossfire, vulnerable to center spearhead.',
    speedMul: 0.94, turnMul: 0.92, fireMul: 1.28, frontArmor: 0.88, flankArmor: 1.15, rearArmor: 0.78,
    slots: [
      { x:  36, y: -56 },
      { x:  36, y:  56 },
      { x:  14, y: -32 },
      { x:  14, y:  32 },
      { x: -10, y:   0 },
      { x: -36, y:   0 },
    ],
  },
  ring: {
    id: 'ring', key: '3', name: 'Ring', short: 'Ring',
    desc: 'Yang-style 360° circular defense: eliminates flank/rear vulnerability, low supply burn, slow.',
    speedMul: 0.64, turnMul: 1.25, fireMul: 0.95, frontArmor: 1.22, flankArmor: 1.22, rearArmor: 1.18,
    slots: [
      { x:  30, y:   0 },
      { x:  15, y: -30 },
      { x:  15, y:  30 },
      { x: -18, y: -28 },
      { x: -18, y:  28 },
      { x: -32, y:   0 },
    ],
  },
  line: {
    id: 'line', key: '4', name: 'Line', short: 'Line',
    desc: 'Broadside wall of beams: +22% forward volley, steady armor, slow turning.',
    speedMul: 0.84, turnMul: 0.76, fireMul: 1.22, frontArmor: 1.12, flankArmor: 0.84, rearArmor: 0.75,
    slots: [
      { x:  16, y: -52 },
      { x:  16, y: -26 },
      { x:  16, y:   0 },
      { x:  16, y:  26 },
      { x:  16, y:  52 },
      { x: -24, y:   0 },
    ],
  },
  echelon: {
    id: 'echelon', key: '5', name: 'Echelon', short: 'Echelon',
    desc: 'High-speed oblique flanking column: +30% speed, +35% turn rate — ideal for Moth & destroyers.',
    speedMul: 1.30, turnMul: 1.35, fireMul: 1.04, frontArmor: 0.98, flankArmor: 1.08, rearArmor: 0.92,
    slots: [
      { x:  38, y: -28 },
      { x:  18, y: -10 },
      { x:   0, y:   8 },
      { x: -18, y:  26 },
      { x: -36, y:  42 },
      { x: -12, y: -32 },
    ],
  },
};

export const FORMATION_ORDER = ['spindle', 'crescent', 'ring', 'line', 'echelon'];

// Carrier Air Wing Pilot Capability Curve
// Applies ONLY to combat carriers (airWingPower > 0) and carrier-launched strike wings.
// Beta Skirmish defaults to trainingLevel = 42 -> ~1.00.
export function computeCarrierCapability({ pilotMode = 'human', trainingLevel = 0, aceBonus = 0 } = {}) {
  if (pilotMode === 'ai') return 0.50; // ~50% capability, zero human pilot attrition
  const t = Math.max(0, Math.min(100, trainingLevel)) / 100;
  const base = 0.30 + 1.90 * Math.pow(t, 1.15); // 0.30 (untrained) -> 2.20 (ace-trained)
  return +(base * (1 + aceBonus)).toFixed(4);
}

// Fighter Ace Equipment Profiles (equip onto carriers/strike wings; mutually exclusive with Admiral command)
export const ACE_PROFILES = {
  moth: {
    id: 'moth',
    name: 'Commander Moth',
    aceBonus: 0.25,
    speedBonus: 0.18,
    critBonus: 0.18,
    armorPen: 0,
    rangeBonus: 0,
    evasionBonus: 0,
    desc: '+25% wing capability, +18% strike speed & crit.',
  },
  rell: {
    id: 'rell',
    name: 'General Rell',
    aceBonus: 0.20,
    speedBonus: 0,
    critBonus: 0,
    armorPen: 0.15,
    rangeBonus: 0,
    evasionBonus: 0,
    desc: '+20% wing capability, +15% armor penetration.',
  },
  maris: {
    id: 'maris',
    name: 'Wing Cmdr. Maris',
    aceBonus: 0.15,
    speedBonus: 0,
    critBonus: 0,
    armorPen: 0,
    rangeBonus: 0.12,
    evasionBonus: 0,
    desc: '+15% wing capability, +12% wing attack range.',
  },
  vashti: {
    id: 'vashti',
    name: 'Lt. Cmdr. Vashti',
    aceBonus: 0.15,
    speedBonus: 0,
    critBonus: 0,
    armorPen: 0,
    rangeBonus: 0,
    evasionBonus: 0.12,
    desc: '+15% wing capability, +12% shield & evasion.',
  },
};

// De novo ship & strike-wing catalog (zero ROM dependency)
// Every ship specifies class: 'carrier' | 'battleship' | 'cruiser' | 'destroyer' (plus role for v0.1 compatibility).
export const SHIP_TYPES = {
  // === EDEN COALITION: CARRIERS & LOGISTICS ===
  selene_kai: {
    id: 'selene_kai', name: 'Selene Kai Fleet Carrier', class: 'carrier', role: 'carrier', artKey: 'seleneKai',
    hp: 360, shield: 60, atk: 42, range: 270, speed: 56, rof: 1.05, shipsPerDiv: 30,
    weapon: 'beam', color: '#c48bff', size: 25,
    airWingPower: 1.0, canEquipAce: true, wingType: 'pallas',
    reqShipyard: 1, reqTech: 'kai_hull_refit', cost: { credits: 140, minerals: 85, crew: 36 },
  },
  eden_carrier: {
    id: 'eden_carrier', name: 'Ascendant Strike Carrier', class: 'carrier', role: 'carrier', artKey: 'proc_eden_carrier',
    hp: 490, shield: 110, atk: 56, range: 300, speed: 52, rof: 0.95, shipsPerDiv: 22,
    weapon: 'missile', color: '#78f5ff', size: 30,
    airWingPower: 1.35, canEquipAce: true, wingType: 'athena_kai',
    reqShipyard: 2, reqTech: 'dreadnought_keels', cost: { credits: 220, minerals: 135, crew: 46 },
  },
  hephaestus: {
    id: 'hephaestus', name: 'Hephaestus Supply Carrier', class: 'carrier', role: 'support', artKey: 'hephaestus',
    hp: 560, shield: 100, atk: 18, range: 200, speed: 44, rof: 1.5, shipsPerDiv: 10,
    weapon: 'beam', color: '#64f5a8', size: 32, repairRate: 18, supplyRate: 8, airWingPower: 0,
    reqShipyard: 1, reqTech: null, cost: { credits: 130, minerals: 75, crew: 28 },
  },

  // === EDEN COALITION: BATTLESHIPS & CRUISERS ===
  azoras: {
    id: 'azoras', name: 'Azoras Battleship', class: 'battleship', role: 'battleship', artKey: 'azoras',
    hp: 420, shield: 0, atk: 44, range: 265, speed: 46, rof: 1.25, shipsPerDiv: 24,
    weapon: 'beam', color: '#ffd97a', size: 28,
    reqShipyard: 1, reqTech: null, cost: { credits: 120, minerals: 80, crew: 34 },
  },
  azoras_kai: {
    id: 'azoras_kai', name: 'Azoras Kai Dreadnought', class: 'battleship', role: 'battleship', artKey: 'azorasKai',
    hp: 620, shield: 120, atk: 66, range: 300, speed: 44, rof: 1.15, shipsPerDiv: 18,
    weapon: 'beam', color: '#ffe588', size: 32,
    reqShipyard: 2, reqTech: 'kai_hull_refit', cost: { credits: 210, minerals: 140, crew: 42 },
  },
  asura_kai: {
    id: 'asura_kai', name: 'Asura Kai Flagship', class: 'battleship', role: 'battleship', artKey: 'asuraKai',
    hp: 680, shield: 140, atk: 74, range: 315, speed: 48, rof: 1.10, shipsPerDiv: 16,
    weapon: 'heavy_beam', color: '#ff7755', size: 34,
    reqShipyard: 3, reqTech: 'dreadnought_keels', cost: { credits: 270, minerals: 175, crew: 48 },
  },
  nineveh: {
    id: 'nineveh', name: 'Nineveh Siege Ship', class: 'battleship', role: 'siege', artKey: 'nineveh',
    hp: 480, shield: 40, atk: 82, range: 345, speed: 38, rof: 1.85, shipsPerDiv: 14,
    weapon: 'heavy_beam', color: '#7ce8ff', size: 30,
    reqShipyard: 2, reqTech: 'dreadnought_keels', cost: { credits: 215, minerals: 145, crew: 36 },
  },
  fenrir_kai: {
    id: 'fenrir_kai', name: 'Fenrir Kai Assault', class: 'cruiser', role: 'cruiser', artKey: 'fenrirKai',
    hp: 440, shield: 60, atk: 54, range: 235, speed: 58, rof: 0.95, shipsPerDiv: 24,
    weapon: 'missile', color: '#ff944d', size: 26,
    reqShipyard: 1, reqTech: null, cost: { credits: 135, minerals: 85, crew: 32 },
  },

  // === EDEN COALITION: DESTROYERS & STRIKE WINGS (MOTH'S SPECIALTY) ===
  naga: {
    id: 'naga', name: 'Naga Destroyer', class: 'destroyer', role: 'destroyer', artKey: 'naga',
    hp: 250, shield: 0, atk: 34, range: 205, speed: 78, rof: 0.72, shipsPerDiv: 48,
    weapon: 'rail', color: '#55ffd0', size: 21, detachable: true,
    reqShipyard: 1, reqTech: null, cost: { credits: 80, minerals: 48, crew: 24 },
  },
  mars_kai: {
    id: 'mars_kai', name: 'Mars Kai Fast Frigate', class: 'destroyer', role: 'destroyer', artKey: 'marsKai',
    hp: 290, shield: 40, atk: 40, range: 215, speed: 74, rof: 0.78, shipsPerDiv: 42,
    weapon: 'missile', color: '#ffb347', size: 22, detachable: true,
    reqShipyard: 1, reqTech: null, cost: { credits: 95, minerals: 56, crew: 26 },
  },
  pallas: {
    id: 'pallas', name: 'Pallas Variable Wing', class: 'destroyer', role: 'strike', artKey: 'pallasJet',
    hp: 230, shield: 30, atk: 38, range: 195, speed: 88, rof: 0.65, shipsPerDiv: 60,
    weapon: 'missile', color: '#69cfff', size: 20, detachable: true, canEquipAce: true,
    reqShipyard: 1, reqTech: null, cost: { credits: 90, minerals: 50, crew: 22 },
  },
  athena_kai: {
    id: 'athena_kai', name: 'Athena Kai Ace Wing', class: 'destroyer', role: 'strike', artKey: 'athenaKaiJet',
    hp: 270, shield: 60, atk: 48, range: 210, speed: 92, rof: 0.60, shipsPerDiv: 52,
    weapon: 'rail', color: '#ff85d8', size: 21, detachable: true, canEquipAce: true,
    reqShipyard: 2, reqTech: 'kai_hull_refit', cost: { credits: 130, minerals: 75, crew: 26 },
  },
  hyperion: {
    id: 'hyperion', name: 'Hyperion Sniper Wing', class: 'destroyer', role: 'strike', artKey: 'proc_hyperion',
    hp: 300, shield: 70, atk: 58, range: 295, speed: 84, rof: 0.85, shipsPerDiv: 36,
    weapon: 'sniper', color: '#4ef2a4', size: 23, detachable: true, canEquipAce: true,
    reqShipyard: 2, reqTech: 'hyperion_program', cost: { credits: 165, minerals: 95, crew: 28 },
  },
  hyperion_kai: {
    id: 'hyperion_kai', name: 'Hyperion Kai Sovereign', class: 'destroyer', role: 'strike', artKey: 'proc_hyperion_kai',
    hp: 420, shield: 220, atk: 78, range: 305, speed: 94, rof: 0.68, shipsPerDiv: 24,
    weapon: 'kai_omni', color: '#78f5ff', size: 26, detachable: true, aegis: true, canEquipAce: true,
    reqShipyard: 3, reqTech: 'sovereign_celestial_kai', cost: { credits: 290, minerals: 180, crew: 34 },
  },

  // === VESPERA'S CHIMERA ARMADA (BIO-MECHANICAL + CORRUPTED DIRECTORATE) ===
  vespera_flagship: {
    id: 'vespera_flagship', name: 'Sovereign Chrysalis', class: 'battleship', role: 'battleship', artKey: 'proc_vespera_flag',
    hp: 760, shield: 200, atk: 80, range: 315, speed: 50, rof: 1.05, shipsPerDiv: 16,
    weapon: 'bio_lance', color: '#ff4896', size: 36,
  },
  acid_leviathan: {
    id: 'acid_leviathan', name: 'Chimera Leviathan', class: 'battleship', role: 'battleship', artKey: 'leviathan',
    hp: 540, shield: 80, atk: 58, range: 275, speed: 46, rof: 1.20, shipsPerDiv: 20,
    weapon: 'bio_beam', color: '#e655ff', size: 30,
  },
  hive_carrier: {
    id: 'hive_carrier', name: 'Brood Hive Carrier', class: 'carrier', role: 'carrier', artKey: 'proc_hive_carrier',
    hp: 460, shield: 90, atk: 46, range: 255, speed: 50, rof: 0.95, shipsPerDiv: 22,
    weapon: 'bio_missile', color: '#ff63a8', size: 28, airWingPower: 1.15,
  },
  dir_talos: {
    id: 'dir_talos', name: 'Corrupted Talos Wing', class: 'destroyer', role: 'strike', artKey: 'directorateTalos',
    hp: 250, shield: 20, atk: 40, range: 205, speed: 84, rof: 0.72, shipsPerDiv: 52,
    weapon: 'bio_beam', color: '#ff4868', size: 21, detachable: true,
  },
  dir_medusa: {
    id: 'dir_medusa', name: 'Corrupted Medusa', class: 'destroyer', role: 'destroyer', artKey: 'directorateMedusa',
    hp: 280, shield: 30, atk: 42, range: 225, speed: 74, rof: 0.80, shipsPerDiv: 40,
    weapon: 'bio_missile', color: '#ff5c8a', size: 22, detachable: true,
  },
  spore_destroyer: {
    id: 'spore_destroyer', name: 'Spore Stalker Frigate', class: 'destroyer', role: 'destroyer', artKey: 'proc_spore_dd',
    hp: 240, shield: 20, atk: 36, range: 200, speed: 80, rof: 0.75, shipsPerDiv: 46,
    weapon: 'bio_beam', color: '#c45cff', size: 21, detachable: true,
  },

  // === FREE BELT SYNDICATE ===
  syndicate_dreadnought: {
    id: 'syndicate_dreadnought', name: 'Corsair Dreadnought', class: 'battleship', role: 'battleship', artKey: 'proc_syndicate_bb',
    hp: 580, shield: 110, atk: 62, range: 290, speed: 47, rof: 1.15, shipsPerDiv: 18,
    weapon: 'heavy_beam', color: '#f5b84c', size: 32,
  },
  corsair_carrier: {
    id: 'corsair_carrier', name: 'Corsair Pocket Carrier', class: 'carrier', role: 'carrier', artKey: 'proc_corsair_carrier',
    hp: 400, shield: 70, atk: 44, range: 260, speed: 54, rof: 1.00, shipsPerDiv: 24,
    weapon: 'missile', color: '#f7c868', size: 27, airWingPower: 0.95,
  },
  corsair_cruiser: {
    id: 'corsair_cruiser', name: 'Free Belt Cruiser', class: 'cruiser', role: 'cruiser', artKey: 'proc_corsair_ca',
    hp: 410, shield: 60, atk: 50, range: 245, speed: 60, rof: 0.92, shipsPerDiv: 28,
    weapon: 'rail', color: '#ffd078', size: 25,
  },

  // === FORTRESS CHOKEPOINT STRUCTURE ===
  fortress_bastion: {
    id: 'fortress_bastion', name: 'Titan Gate Bastion', class: 'battleship', role: 'fortress', artKey: 'proc_fortress_bastion',
    hp: 2600, shield: 400, atk: 95, range: 380, speed: 0, rof: 1.25, shipsPerDiv: 1,
    weapon: 'heavy_beam', color: '#ff8a4d', size: 46, isFortressEntity: true,
  },
};

export const COLONY_UPGRADES = {
  shipyard: {
    id: 'shipyard', name: 'Orbital Shipyard', maxLevel: 3, icon: '🏗',
    costs: [null, { credits: 180, minerals: 120 }, { credits: 320, minerals: 220 }],
    desc: 'Expands drydock bays (Lv.2 unlocks Dreadnoughts/Carriers, Lv.3 unlocks Apex Flagships).',
  },
  agri: {
    id: 'agri', name: 'Agri-Domes', maxLevel: 3, icon: '🌾',
    baseCredits: 110, baseMinerals: 65, scale: 1.5, yieldBonus: 30,
    desc: '+30 Food Yield/turn per level to sustain larger armadas.',
  },
  economy: {
    id: 'economy', name: 'Trade & Refinery Hub', maxLevel: 3, icon: '⬡',
    baseCredits: 130, baseMinerals: 80, scale: 1.5, creditsBonus: 35, mineralsBonus: 20,
    desc: '+35 Credits & +20 Minerals/turn per level.',
  },
  fortress: {
    id: 'fortress', name: 'Bastion Defenses', maxLevel: 3, icon: '🛡',
    baseCredits: 160, baseMinerals: 110, scale: 1.5, fortBonus: 0.15, maxFort: 1.45,
    desc: '+0.15× defensive fortification aura (up to 1.45×).',
  },
};

export const FLEET_UPGRADES = {
  hull_plating: {
    id: 'hull_plating', name: 'Hull Plating', maxLevel: 3, icon: '⛨',
    costs: [{ credits: 160, minerals: 100 }, { credits: 260, minerals: 170 }, { credits: 400, minerals: 260 }],
    perLevel: 0.12,
    desc: '+12% Max HP per Mk across all Eden Coalition divisions.',
  },
  battery_coils: {
    id: 'battery_coils', name: 'Main Battery Coils', maxLevel: 3, icon: '⚡',
    costs: [{ credits: 180, minerals: 110 }, { credits: 290, minerals: 180 }, { credits: 440, minerals: 280 }],
    perLevel: 0.10,
    desc: '+10% Weapon Firepower per Mk across all Eden divisions.',
  },
  shield_caps: {
    id: 'shield_caps', name: 'Aegis Capacitors', maxLevel: 3, icon: '◈',
    costs: [{ credits: 170, minerals: 105 }, { credits: 270, minerals: 175 }, { credits: 410, minerals: 265 }],
    perLevel: 0.18,
    desc: '+18% Shield Capacity per Mk on all shielded Eden hulls.',
  },
  ion_thrusters: {
    id: 'ion_thrusters', name: 'Ion Thrusters', maxLevel: 3, icon: '➤',
    costs: [{ credits: 150, minerals: 95 }, { credits: 240, minerals: 155 }, { credits: 370, minerals: 240 }],
    perLevel: 0.10,
    desc: '+10% Fleet Speed & Turn Rate per Mk across all formations.',
  },
};

export const TECH_TREE = [
  {
    id: 'kai_hull_refit', tier: 1, branch: 'capital', col: 0, row: 0, icon: '⚓',
    name: 'Kai Hull Refits', cost: 100, req: [], requiresRuess: false,
    effectText: 'Unlocks Azoras Kai Dreadnought & Selene Kai Fleet Carrier.',
    unlocksShips: ['azoras_kai', 'selene_kai', 'athena_kai'],
  },
  {
    id: 'particle_capacitors', tier: 1, branch: 'capital', col: 0, row: 1, icon: '⚡',
    name: 'Particle Capacitors', cost: 95, req: [], requiresRuess: false,
    effectText: '+12% Eden beam & rail attack firepower.',
    attackBonus: 0.12,
  },
  {
    id: 'pilot_academy_mk1', tier: 1, branch: 'carrier', col: 0, row: 2, icon: '✈',
    name: 'Carrier Flight School', cost: 90, req: [], requiresRuess: false,
    effectText: '+12 immediate pilot training & +35% training speed.',
    immediatePilotTraining: 12,
    trainingSpeedBonus: 0.35,
  },
  {
    id: 'hydroponic_convoys', tier: 1, branch: 'logistics', col: 0, row: 3, icon: '🌾',
    name: 'Orbital Hydroponics', cost: 80, req: [], requiresRuess: false,
    effectText: '+25% colony food yield & +15 starting fleet supply.',
    agriBonus: 0.25,
    supplyBonus: 15,
  },
  {
    id: 'dreadnought_keels', tier: 2, branch: 'capital', col: 1, row: 0, icon: '♛',
    name: 'Heavy Dreadnought Keels', cost: 170, req: ['kai_hull_refit'], requiresRuess: false,
    effectText: 'Unlocks Asura Kai Flagship, Nineveh Siege Ship & Ascendant Strike Carrier.',
    unlocksShips: ['asura_kai', 'nineveh', 'eden_carrier'],
  },
  {
    id: 'aegis_grid_array', tier: 2, branch: 'capital', col: 1, row: 1, icon: '◈',
    name: 'Aegis Grid Array', cost: 155, req: ['particle_capacitors'], requiresRuess: false,
    effectText: '+25% shield capacity & faster recharge on all shielded hulls.',
    shieldBonus: 0.25,
  },
  {
    id: 'hyperion_program', tier: 2, branch: 'carrier', col: 1, row: 2, icon: '⌖',
    name: 'Project Hyperion', cost: 160, req: ['pilot_academy_mk1'], requiresRuess: false,
    effectText: 'Unlocks Hyperion Sniper Wings & Carrier Fighter Ace slots.',
    unlocksShips: ['hyperion'],
    unlocksAceSlots: true,
  },
  {
    id: 'flank_thrusters', tier: 2, branch: 'carrier', col: 2, row: 2, icon: '➤',
    name: 'Vector Flank Thrusters', cost: 145, req: ['pilot_academy_mk1'], requiresRuess: false,
    effectText: '+14% fleet speed & turn rate across all formations.',
    speedBonus: 0.14,
  },
  {
    id: 'hephaestus_automation', tier: 2, branch: 'logistics', col: 1, row: 3, icon: '🔧',
    name: 'Hephaestus Field Yards', cost: 150, req: ['hydroponic_convoys'], requiresRuess: false,
    effectText: '+30% Hephaestus repair/resupply & -20% crew casualties.',
    hephaestusBonus: 0.30,
    casualtyReduction: 0.20,
  },
  {
    id: 'orbital_shipyard_prefab', tier: 2, branch: 'logistics', col: 2, row: 3, icon: '🏗',
    name: 'Prefabricated Drydocks', cost: 140, req: ['hydroponic_convoys'], requiresRuess: false,
    effectText: '-15% credit & mineral cost for all shipbuilding & colony upgrades.',
    buildDiscount: 0.15,
  },
  {
    id: 'resonance_lances', tier: 3, branch: 'apex', col: 3, row: 0, icon: '☄',
    name: 'Vane Resonance Breakers', cost: 240, req: ['dreadnought_keels', 'particle_capacitors'], requiresRuess: true,
    effectText: '+25% damage vs Chimera bio-hulls & fortresses.',
    antiChimeraBonus: 0.25,
  },
  {
    id: 'sovereign_celestial_kai', tier: 3, branch: 'apex', col: 3, row: 2, icon: '✦',
    name: 'Sovereign Celestial Kai', cost: 260, req: ['hyperion_program'], requiresRuess: true,
    effectText: 'Unlocks Hyperion Kai Sovereign (Hex Aegis + Particle Sword).',
    unlocksShips: ['hyperion_kai'],
  },
];

export const TECH_MAP = Object.fromEntries(TECH_TREE.map((t) => [t.id, t]));

export const EARTH_STAGES = [
  { stage: 0, minPct: 0, name: 'Ashfall Recovery', desc: 'Old World reclamation teams clear ash domes and salvage orbital relays.' },
  { stage: 1, minPct: 25, name: 'Green Shoots', desc: '+25 Food/t & +25 Crew/t as revitalized basins bloom.' },
  { stage: 2, minPct: 50, name: 'Orbital Elevators Online', desc: '+40 Credits/t, +35 Minerals/t & Earth Shipyard Lv.2 unlocked.' },
  { stage: 3, minPct: 75, name: 'Blue Marble Reborn', desc: '+60 Credits/t, +50 Food/t, Shipyard Lv.3 & +10 Coalition Loyalty aura.' },
];

export const EARTH_PROJECTS = [
  { id: 'biosphere_seeding', name: 'Biosphere Seeding', progress: 22, cost: { credits: 140, minerals: 75, food: 90 }, rewardText: '+22% Earth Rebuild · +25 Food/t on Earth' },
  { id: 'orbital_elevator', name: 'Orbital Elevator Repair', progress: 25, cost: { credits: 190, minerals: 140, food: 0 }, rewardText: '+25% Earth Rebuild · +40 Cr/t, +35 Min/t & Shipyard Lv.2' },
  { id: 'terran_shipyard', name: 'Terran Orbital Yards', progress: 23, cost: { credits: 240, minerals: 185, food: 0 }, rewardText: '+23% Earth Rebuild · Earth Shipyard Lv.3 & +45 Crew' },
  { id: 'blue_marble_accord', name: 'Blue Marble Accord', progress: 30, cost: { credits: 210, minerals: 110, food: 120 }, rewardText: '+30% Earth Rebuild · +10 Loyalty All & +60 Cr/t' },
];

export function getEarthStageInfo(progress = 0) {
  let info = EARTH_STAGES[0];
  for (const s of EARTH_STAGES) {
    if (progress >= s.minPct) info = s;
  }
  return info;
}

export const SECTOR_BIOMES = {
  eden_prime: 'eden_town',
  willowfall_orbital: 'eden_town',
  planet_earth: 'rebuilding_earth',
  ceres_belt_mine: 'belt_outpost',
  freeport_7: 'belt_outpost',
  dust_nebula: 'belt_outpost',
  iron_graveyard: 'belt_outpost',
  shadow_rift: 'belt_outpost',
  red_horizon: 'belt_outpost',
  lancer_station: 'naval_fortress',
  titan_gate_fortress: 'naval_fortress',
  vesper_watch: 'naval_fortress',
  new_arcadia: 'chimera_colony',
  scarlet_march: 'chimera_colony',
  ash_veil: 'chimera_colony',
  arcadia_approach: 'chimera_colony',
  brood_nursery: 'chimera_colony',
  vespera_citadel: 'chimera_colony',
};

export const LOCAL_SIM_MODULES = {
  hydro_plot: { id: 'hydro_plot', name: 'Hydro Plot', icon: '🌱', cost: { credits: 75, minerals: 40 }, desc: '+18 Food/t & stronger mini-farm harvests.' },
  solar_array: { id: 'solar_array', name: 'Solar Array', icon: '☀', cost: { credits: 85, minerals: 55 }, desc: '+22 Credits/t & +12 Minerals/t.' },
  flight_sim: { id: 'flight_sim', name: 'Flight Sim Pod', icon: '✈', cost: { credits: 100, minerals: 60 }, desc: '+4% instant Pilot Training & +15 Crew.' },
  terra_spire: { id: 'terra_spire', name: 'Terra Spire', icon: '🌳', cost: { credits: 120, minerals: 75 }, desc: '+10% Earth Rebuild (on Earth) or +15 Agri & +10% Loyalty pulse.' },
};

// 18-Sector Star Graph (coordinates on 1000 x 620 strategic canvas; includes Rebuilding Planet Earth)
export const SECTORS = [
  // Eden Coalition (6 sectors, West — including Rebuilding Planet Earth)
  {
    id: 'planet_earth', name: 'Planet Earth', x: 92, y: 455, startOwner: 'eden', isEarth: true,
    shipyardLevel: 1, agriYield: 55, creditsYield: 80, mineralsYield: 95,
    desc: 'Rebuilding Planet Earth — Old World biosphere recovery, orbital elevator & salvaged shipyards.',
  },
  {
    id: 'eden_prime', name: 'Eden Prime', x: 100, y: 310, startOwner: 'eden', isCapital: 'eden',
    shipyardLevel: 3, agriYield: 80, creditsYield: 140, mineralsYield: 60,
    desc: 'Eden Coalition Capital & Fleet Headquarters.',
  },
  {
    id: 'willowfall_orbital', name: 'Willowfall Orbital', x: 160, y: 170, startOwner: 'eden',
    shipyardLevel: 1, agriYield: 110, creditsYield: 85, mineralsYield: 40,
    desc: 'Orbital agri-domes and Sato’s primary supply granaries.',
  },
  {
    id: 'vesper_watch', name: 'Vesper Watch', x: 220, y: 440, startOwner: 'eden',
    shipyardLevel: 1, agriYield: 55, creditsYield: 75, mineralsYield: 70,
    desc: 'Southern border bastion overlooking the Dust Nebula flank.',
  },
  {
    id: 'ceres_belt_mine', name: 'Ceres Belt Mine', x: 290, y: 290, startOwner: 'eden',
    shipyardLevel: 2, agriYield: 35, creditsYield: 95, mineralsYield: 130,
    desc: 'Asteroid refinery rich in hull alloys and Ruess’s hidden vault.',
  },
  {
    id: 'lancer_station', name: 'Lancer Station', x: 390, y: 240, startOwner: 'eden',
    shipyardLevel: 2, agriYield: 40, creditsYield: 90, mineralsYield: 80,
    desc: 'Forward naval staging platform facing the Titan Gate Corridor.',
  },

  // Main Corridor Chokepoint (1 sector, Center)
  {
    id: 'titan_gate_fortress', name: 'Titan Gate Fortress', x: 520, y: 220, startOwner: 'chimera',
    isFortress: true, fortification: 1.45,
    shipyardLevel: 1, agriYield: 20, creditsYield: 110, mineralsYield: 95,
    desc: 'Iserlohn-class fortress guarding the only direct corridor between Eden and Arcadia.',
  },

  // Flank Corridor & Free Belt Syndicate (5 sectors, South Arc)
  {
    id: 'dust_nebula', name: 'Dust Nebula', x: 360, y: 470, startOwner: 'syndicate',
    shipyardLevel: 1, agriYield: 30, creditsYield: 80, mineralsYield: 90,
    desc: 'Sensor-scrambling smuggler relay on the southern flank corridor.',
  },
  {
    id: 'freeport_7', name: 'Freeport-7', x: 500, y: 520, startOwner: 'syndicate', isCapital: 'syndicate',
    shipyardLevel: 2, agriYield: 50, creditsYield: 150, mineralsYield: 100,
    desc: 'Free Belt Syndicate capital governed by Archon Moraine.',
  },
  {
    id: 'iron_graveyard', name: 'Iron Graveyard', x: 630, y: 500, startOwner: 'syndicate',
    shipyardLevel: 2, agriYield: 25, creditsYield: 90, mineralsYield: 140,
    desc: 'Ancient hulk salvage yard supplying Syndicate drydocks.',
  },
  {
    id: 'shadow_rift', name: 'Shadow Rift', x: 740, y: 430, startOwner: 'syndicate',
    shipyardLevel: 1, agriYield: 20, creditsYield: 75, mineralsYield: 85,
    desc: 'Eastern exit of the flank corridor bypassing Titan Gate Fortress.',
  },
  {
    id: 'red_horizon', name: 'Red Horizon', x: 640, y: 340, startOwner: 'syndicate',
    shipyardLevel: 1, agriYield: 45, creditsYield: 85, mineralsYield: 85,
    desc: 'Contested crossroads linking Freeport-7 to Chimera’s Arcadia Approach.',
  },

  // Chimera Armada (6 sectors, East)
  {
    id: 'arcadia_approach', name: 'Arcadia Approach', x: 660, y: 200, startOwner: 'chimera',
    shipyardLevel: 2, agriYield: 50, creditsYield: 110, mineralsYield: 95,
    desc: 'Eastern corridor staging nexus behind Titan Gate.',
  },
  {
    id: 'scarlet_march', name: 'Scarlet March', x: 780, y: 120, startOwner: 'chimera',
    hasCapturedHumans: true,
    shipyardLevel: 1, agriYield: 75, creditsYield: 120, mineralsYield: 80,
    desc: 'Occupied human colony ruled as a Chimera fiefdom.',
  },
  {
    id: 'new_arcadia', name: 'New Arcadia', x: 810, y: 250, startOwner: 'chimera',
    hasCapturedHumans: true,
    shipyardLevel: 3, agriYield: 95, creditsYield: 165, mineralsYield: 115,
    desc: 'Fallen sister colony of Eden where Queen Vespera slew Dr. Vane.',
  },
  {
    id: 'ash_veil', name: 'Ash Veil', x: 860, y: 380, startOwner: 'chimera',
    hasCapturedHumans: true,
    shipyardLevel: 1, agriYield: 65, creditsYield: 105, mineralsYield: 95,
    desc: 'Subjugated human mining world exploited by Chimera overlords.',
  },
  {
    id: 'brood_nursery', name: 'Brood Nursery', x: 910, y: 160, startOwner: 'chimera',
    shipyardLevel: 3, agriYield: 30, creditsYield: 95, mineralsYield: 135,
    desc: 'Bio-mechanical shipyard birthing Chimera Leviathans and Hive Carriers.',
  },
  {
    id: 'vespera_citadel', name: 'Vespera Citadel', x: 930, y: 290, startOwner: 'chimera', isCapital: 'chimera',
    shipyardLevel: 3, agriYield: 60, creditsYield: 170, mineralsYield: 140,
    desc: 'Queen Vespera’s fortified throne world in deep space.',
  },
];

export const SECTOR_MAP = Object.fromEntries(SECTORS.map((s) => [s.id, s]));

export const WARP_LANES = [
  // Eden Core & Rebuilding Planet Earth
  ['eden_prime', 'willowfall_orbital'],
  ['eden_prime', 'vesper_watch'],
  ['eden_prime', 'ceres_belt_mine'],
  ['eden_prime', 'planet_earth'],
  ['vesper_watch', 'planet_earth'],
  ['willowfall_orbital', 'lancer_station'],
  ['ceres_belt_mine', 'lancer_station'],
  ['ceres_belt_mine', 'vesper_watch'],

  // Main Corridor (strictly through Titan Gate Fortress)
  ['lancer_station', 'titan_gate_fortress'],
  ['titan_gate_fortress', 'arcadia_approach'],
  ['arcadia_approach', 'new_arcadia'],

  // Flank Corridor (bypasses Fortress via South)
  ['vesper_watch', 'dust_nebula'],
  ['dust_nebula', 'freeport_7'],
  ['freeport_7', 'iron_graveyard'],
  ['iron_graveyard', 'shadow_rift'],
  ['shadow_rift', 'ash_veil'],
  ['shadow_rift', 'red_horizon'],
  ['red_horizon', 'freeport_7'],
  ['red_horizon', 'arcadia_approach'],

  // Chimera Core
  ['arcadia_approach', 'scarlet_march'],
  ['scarlet_march', 'brood_nursery'],
  ['scarlet_march', 'new_arcadia'],
  ['new_arcadia', 'brood_nursery'],
  ['new_arcadia', 'vespera_citadel'],
  ['new_arcadia', 'ash_veil'],
  ['ash_veil', 'vespera_citadel'],
  ['brood_nursery', 'vespera_citadel'],
];

export function getNeighbors(sectorId) {
  const out = [];
  for (const [a, b] of WARP_LANES) {
    if (a === sectorId) out.push(b);
    else if (b === sectorId) out.push(a);
  }
  return out;
}

export function areSectorsAdjacent(a, b) {
  return WARP_LANES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

// === OFFICER TEMPLATES, TALENT POOL, RESEARCHERS & FACTION ADMIRALS ===

export const RESEARCHERS = {
  tika: {
    id: 'tika',
    name: 'Tika Brandt',
    rank: 'Chief R&D Engineer',
    rankId: 'commodore',
    maxFleets: 0,
    isResearcher: true,
    coreLoyalist: true,
    title: 'Chief Fleet R&D · Ruess’s Apprentice',
    portrait: 'art/farm/people/tika_front.webp',
    faction: 'eden',
    stats: { cmd: 65, tac: 78, log: 92, ace: 60 },
    specialty: 'Leads Eden R&D (+10 RP/turn). Student of Prof. Hal Ruess.',
    skill: null,
  },
  ruess: {
    id: 'ruess',
    name: 'Prof. Hal Ruess',
    rank: 'Director of Apex R&D',
    rankId: 'admiral',
    maxFleets: 0,
    isResearcher: true,
    coreLoyalist: true,
    hidden: true,
    title: 'Retired Master Architect · Trump-Card Researcher',
    portrait: 'art/farm/people/ruess_front.webp',
    faction: 'eden',
    stats: { cmd: 70, tac: 88, log: 96, ace: 62 },
    specialty: 'Boosts R&D speed to 1.65x and unlocks Tier-3 Apex projects.',
    skill: null,
  },
};

export const TALENT_POOL = [
  {
    id: 'kestrel', name: 'Capt. Kestrel', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Reconnaissance & Escort Tactician', portrait: 'art/farm/people/kestrel_front.webp',
    faction: 'eden', stats: { cmd: 81, tac: 86, log: 79, ace: 76 },
    loyalty: 76, ambition: 62, recruitCost: 140,
    specialty: '+12% sensor recon & rapid skirmish maneuvers.',
    skill: { id: 'hawk_screen', name: 'Hawk Screen', cost: 85, duration: 8, quote: 'Sweep their perimeter and pinch every flank.' },
  },
  {
    id: 'corran', name: 'Capt. Corran', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Line-of-Battle Gunner', portrait: 'art/farm/people/corran_front.webp',
    faction: 'eden', stats: { cmd: 83, tac: 78, log: 75, ace: 68 },
    loyalty: 70, ambition: 74, recruitCost: 120,
    specialty: 'Disciplined broadside Line formation gunnery.',
    skill: { id: 'broadside_volley', name: 'Broadside Volley', cost: 90, duration: 8, quote: 'Hold the line — fire full broadsides on my count!' },
  },
  {
    id: 'maris', name: 'Wing Cmdr. Maris', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Long-Range Interceptor Ace', portrait: 'art/farm/people/maris_front.webp',
    faction: 'eden', stats: { cmd: 78, tac: 84, log: 72, ace: 89 },
    loyalty: 78, ambition: 55, recruitCost: 150, aceProfileId: 'maris',
    specialty: 'Dual-use Fighter Ace (+15% wing capability, +12% range) or Carrier Commander.',
    skill: { id: 'sky_lance', name: 'Sky Lance Sortie', cost: 85, duration: 8, quote: 'Strike wings, launch at maximum standoff!' },
  },
  {
    id: 'vashti', name: 'Lt. Cmdr. Vashti', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Aegis Wing Specialist', portrait: 'art/farm/people/vashti_front.webp',
    faction: 'eden', stats: { cmd: 76, tac: 82, log: 74, ace: 87 },
    loyalty: 82, ambition: 46, recruitCost: 135, aceProfileId: 'vashti',
    specialty: 'Dual-use Fighter Ace (+15% wing capability, +12% shield/evasion).',
    skill: { id: 'aegis_screen', name: 'Aegis Screen', cost: 85, duration: 8, quote: 'Form defensive canopy — keep our hulls intact!' },
  },
  {
    id: 'hana', name: 'Capt. Hana', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Logistics & Convoy Escort', portrait: 'art/farm/people/hana_front.webp',
    faction: 'eden', stats: { cmd: 80, tac: 79, log: 88, ace: 70 },
    loyalty: 85, ambition: 35, recruitCost: 130,
    specialty: 'Steady supply conservation & Ring defense.',
    skill: { id: 'iron_convoy', name: 'Iron Convoy', cost: 80, duration: 9, quote: 'Preserve supply, hold the ring, outlast them!' },
  },
  {
    id: 'thorne', name: 'Capt. Thorne', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Ambitious Shock Commander', portrait: 'art/farm/people/thorne_front.webp',
    faction: 'eden', stats: { cmd: 86, tac: 85, log: 68, ace: 74 },
    loyalty: 66, ambition: 80, recruitCost: 155,
    specialty: 'High-aggression Spindle charges; requires steady stipends or promotion.',
    skill: { id: 'iron_ram', name: 'Iron Ram', cost: 90, duration: 8, quote: 'Punch straight through — victory belongs to the bold!' },
  },
  {
    id: 'lark', name: 'Capt. Lark', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Deep-Space Flanker', portrait: 'art/farm/people/lark_front.webp',
    faction: 'eden', stats: { cmd: 77, tac: 87, log: 73, ace: 81 },
    loyalty: 74, ambition: 58, recruitCost: 125,
    specialty: 'Echelon flanking speed & ambush strikes.',
    skill: { id: 'ghost_echelon', name: 'Ghost Echelon', cost: 85, duration: 8, quote: 'Slip past their sensors and rake their stern!' },
  },
  {
    id: 'noor', name: 'Capt. Noor', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Carrier Operations Officer', portrait: 'art/farm/people/noor_front.webp',
    faction: 'eden', stats: { cmd: 82, tac: 83, log: 84, ace: 85 },
    loyalty: 84, ambition: 42, recruitCost: 145,
    specialty: 'Balanced carrier coordination & pilot discipline.',
    skill: { id: 'flight_deck_surge', name: 'Deck Surge', cost: 85, duration: 8, quote: 'Rapid turnarounds on all flight decks — keep wings airborne!' },
  },
  {
    id: 'wick', name: 'Capt. Wick', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Siege Artillery Specialist', portrait: 'art/farm/people/wick_front.webp',
    faction: 'eden', stats: { cmd: 80, tac: 76, log: 77, ace: 64 },
    loyalty: 68, ambition: 72, recruitCost: 130,
    specialty: 'Long-range Nineveh bombardment & fortress siege.',
    skill: { id: 'siege_barrage', name: 'Siege Barrage', cost: 95, duration: 8, quote: 'Zero all siege lances on the bastion core!' },
  },
  // Expanded Sato's Harvest & Space Colony Veterans
  {
    id: 'marrow', name: 'Warden Ilse Marrow', rankId: 'rear_admiral', rank: 'Rear Admiral', maxFleets: 2,
    title: 'Warden of Willowfall · Fortress Defender', portrait: 'art/farm/people/marrow_front.webp',
    faction: 'eden', stats: { cmd: 86, tac: 88, log: 84, ace: 74 },
    loyalty: 92, ambition: 35, recruitCost: 165,
    specialty: 'Ring-formation defense & colony shield coordination.',
    skill: { id: 'ring_wall', name: 'Willowfall Bastion', cost: 90, duration: 9, quote: 'Lock shields around the ring — nothing breaks our harbor!' },
  },
  {
    id: 'kestrel', name: 'Cmdr. Rell Kestrel', rankId: 'rear_admiral', rank: 'Rear Admiral', maxFleets: 2,
    title: 'Guardian Wing Veteran · Upper Deck Ace', portrait: 'art/farm/people/kestrel_front.webp',
    faction: 'eden', stats: { cmd: 87, tac: 85, log: 78, ace: 93 },
    loyalty: 90, ambition: 40, recruitCost: 175,
    specialty: 'Carrier interceptor doctrine & rapid flank counters.',
    skill: { id: 'valkyrie_wolfpack', name: 'Guardian Wing Intercept', cost: 90, duration: 8, quote: 'Upper deck wings, scramble and clear our flanks!' },
  },
  {
    id: 'corran', name: 'Abel Corran', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Retired Gunnery Chief · Heavy Batteries', portrait: 'art/farm/people/corran_front.webp',
    faction: 'eden', stats: { cmd: 89, tac: 84, log: 76, ace: 78 },
    loyalty: 88, ambition: 32, recruitCost: 155,
    specialty: 'Long-range battleship salvo timing & broadside discipline.',
    skill: { id: 'gale_spearhead', name: 'Broadside Volley', cost: 95, duration: 8, quote: 'Steady those barrels! Fire when the horizon lines up!' },
  },
  {
    id: 'oduya', name: 'Tem Oduya', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Dockyard Engineer · Hangar Canteen Chief', portrait: 'art/farm/people/oduya_front.webp',
    faction: 'eden', stats: { cmd: 80, tac: 82, log: 92, ace: 70 },
    loyalty: 94, ambition: 24, recruitCost: 140,
    specialty: 'Hot meal morale recovery & Hephaestus damage control.',
    skill: { id: 'harvest_supply', name: 'Hangar Resupply', cost: 85, duration: 9, quote: 'Patch the hulls and pass out hot rations — keep fighting!' },
  },
  {
    id: 'mori', name: 'Dr. Haruto Mori', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Fleet Medical Director · Willowfall Clinic', portrait: 'art/farm/people/mori_front.webp',
    faction: 'eden', stats: { cmd: 76, tac: 82, log: 94, ace: 68 },
    loyalty: 95, ambition: 20, recruitCost: 145,
    specialty: 'Reduces crew casualties & maintains fleet morale.',
    skill: { id: 'harvest_supply', name: 'Field Triage Aura', cost: 85, duration: 9, quote: 'Medical corvettes inbound — stabilize every bridge crew!' },
  },
  {
    id: 'yui', name: 'Yui Hoshino', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Lantern Ring Archivist · Tactical Analyst', portrait: 'art/farm/people/yui_front.webp',
    faction: 'eden', stats: { cmd: 75, tac: 93, log: 88, ace: 72 },
    loyalty: 91, ambition: 30, recruitCost: 155,
    specialty: 'Decodes Vane archives & predicts enemy flank vectors.',
    skill: { id: 'magicians_feint', name: 'Archival Counter-Read', cost: 90, duration: 8, quote: 'I read their playbook before they launched — shift wings now!' },
  },
  {
    id: 'calloway', name: 'Pastor Ines Calloway', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Coalition Chaplain · Second Dawn Church', portrait: 'art/farm/people/calloway_front.webp',
    faction: 'eden', stats: { cmd: 78, tac: 80, log: 90, ace: 65 },
    loyalty: 96, ambition: 15, recruitCost: 130,
    specialty: 'Inspires wavering crews & shields Coalition morale.',
    skill: { id: 'harvest_supply', name: 'Second Dawn Rally', cost: 85, duration: 9, quote: 'Hold the lantern high — Eden does not kneel in the dark!' },
  },
  {
    id: 'fenn', name: 'Constable Aldo Fenn', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Counter-Espionage Chief · Safety Depot', portrait: 'art/farm/people/fenn_front.webp',
    faction: 'eden', stats: { cmd: 83, tac: 89, log: 82, ace: 76 },
    loyalty: 94, ambition: 28, recruitCost: 150,
    specialty: 'Exposes Chimera honey-trap agents & stabilizes loyalty.',
    skill: { id: 'ghost_echelon', name: 'Counter-Intel Sweep', cost: 85, duration: 8, quote: 'Every signal traced, every traitor boxed in.' },
  },
  {
    id: 'vesna', name: 'Vesna Kade', rankId: 'captain', rank: 'Captain', maxFleets: 1,
    title: 'Radio Willowfall Envoy · Signal Warfare', portrait: 'art/farm/people/vesna_front.webp',
    faction: 'eden', stats: { cmd: 80, tac: 90, log: 85, ace: 75 },
    loyalty: 89, ambition: 38, recruitCost: 135,
    specialty: 'Jamming enemy carrier links & broadcasting hope to Arcadia.',
    skill: { id: 'flight_deck_surge', name: 'Signal Overdrive', cost: 85, duration: 8, quote: 'Switching all wings to encrypted broadcast — fly loud!' },
  },
  {
    id: 'venn', name: 'Tobias Venn', rankId: 'commodore', rank: 'Commodore', maxFleets: 1,
    title: 'Earth Restoration Engineer · Lower Deck', portrait: 'art/farm/people/venn_front.webp',
    faction: 'eden', stats: { cmd: 79, tac: 84, log: 95, ace: 72 },
    loyalty: 93, ambition: 22, recruitCost: 150,
    specialty: 'Speeds up Planet Earth rebuilding & orbital elevator repair.',
    skill: { id: 'harvest_supply', name: 'Restoration Grid', cost: 85, duration: 9, quote: 'Old World relays online — diverting power to fleet shields!' },
  },
];

export const CHIMERA_ADMIRALS = {
  vespera: {
    id: 'vespera',
    name: 'Queen Vespera',
    rank: 'Sovereign',
    rankId: 'grand_marshal',
    maxFleets: 5,
    title: 'Vane’s Progeny · Ruler of New Arcadia',
    portrait: 'proc_vespera',
    faction: 'chimera',
    capturableMutant: false,
    stats: { cmd: 99, tac: 96, log: 92, ace: 95 },
    specialty: 'Supreme bio-mechanical coordination & devastating Bio-Nova Convergence salvos.',
    skill: {
      id: 'bionova_convergence',
      name: 'Bio-Nova Convergence',
      cost: 100,
      duration: 9,
      quote: 'Vane built me in the dark. Now Eden will witness what perfection looks like.',
    },
  },
  kraven: {
    id: 'kraven',
    name: 'General Kraven',
    rank: 'Bio-General',
    rankId: 'vice_admiral',
    maxFleets: 3,
    title: 'Chimera Vanguard · Siege Brood',
    portrait: 'proc_kraven',
    faction: 'chimera',
    capturableMutant: false,
    stats: { cmd: 90, tac: 82, log: 80, ace: 88 },
    specialty: 'Relentless Spindle charges with Acid Leviathans.',
    skill: {
      id: 'brood_surge',
      name: 'Chitin Overdrive',
      cost: 100,
      duration: 8,
      quote: 'Crush their line! Leave nothing but slag!',
    },
  },
  nyx: {
    id: 'nyx',
    name: 'Admiral Nyx',
    rank: 'Bio-Admiral',
    rankId: 'rear_admiral',
    maxFleets: 2,
    title: 'Evolved Mutant · Shadow Flank',
    portrait: 'proc_nyx',
    faction: 'chimera',
    capturableMutant: true,
    persuadeCost: 160,
    stats: { cmd: 85, tac: 91, log: 82, ace: 90 },
    specialty: 'Rapid Crescent encirclement with Corrupted Talos & Medusa squadrons.',
    skill: {
      id: 'spore_ambush',
      name: 'Spore Veil Flank',
      cost: 95,
      duration: 8,
      quote: 'They are looking forward. Take their flanks.',
    },
  },
  lyra_mutant: {
    id: 'lyra_mutant',
    name: 'Admiral Lyra',
    rank: 'Evolved Tactician',
    rankId: 'rear_admiral',
    maxFleets: 2,
    title: 'Evolved Mutant · Arcadia Guard',
    portrait: 'proc_lyra',
    faction: 'chimera',
    capturableMutant: true,
    persuadeCost: 180,
    stats: { cmd: 87, tac: 92, log: 84, ace: 88 },
    specialty: 'Human-empathic evolved mutant who questions Vespera’s cruelty.',
    skill: {
      id: 'spore_ambush',
      name: 'Psionic Arc',
      cost: 90,
      duration: 8,
      quote: 'Break cleanly — spare the transport hulls if we can.',
    },
  },
  kael_mutant: {
    id: 'kael_mutant',
    name: 'Commander Kael',
    rank: 'Evolved Vanguard',
    rankId: 'rear_admiral',
    maxFleets: 2,
    title: 'Evolved Mutant · Scarlet March Warden',
    portrait: 'proc_kael',
    faction: 'chimera',
    capturableMutant: true,
    persuadeCost: 170,
    stats: { cmd: 89, tac: 84, log: 79, ace: 86 },
    specialty: 'Honorable bio-duelist defending Scarlet March.',
    skill: {
      id: 'brood_surge',
      name: 'Crimson Carapace',
      cost: 95,
      duration: 8,
      quote: 'Meet my vanguard blade-to-blade, Coalition.',
    },
  },
  seraph_mutant: {
    id: 'seraph_mutant',
    name: 'Admiral Seraph',
    rank: 'Evolved Wing Ace',
    rankId: 'rear_admiral',
    maxFleets: 2,
    title: 'Evolved Mutant · Brood Carrier Ace',
    portrait: 'proc_seraph',
    faction: 'chimera',
    capturableMutant: true,
    persuadeCost: 190,
    stats: { cmd: 84, tac: 88, log: 81, ace: 94 },
    specialty: 'Evolved strike-wing prodigy capable of leading Eden carriers if redeemed.',
    skill: {
      id: 'valkyrie_wolfpack',
      name: 'Seraphic Swarm',
      cost: 90,
      duration: 8,
      quote: 'All wings, spiral inward — dance through their flak!',
    },
  },
};

export const SYNDICATE_ADMIRALS = {
  moraine: {
    id: 'moraine',
    name: 'Archon Moraine',
    rank: 'Syndicate Archon',
    rankId: 'admiral',
    maxFleets: 4,
    title: 'Free Belt Syndicate · Freeport-7 Sovereign',
    portrait: 'art/farm/people/moraine_front.webp',
    faction: 'syndicate',
    stats: { cmd: 91, tac: 93, log: 95, ace: 84 },
    specialty: 'Master of Freeport trade routes, Corsair Carriers & asymmetric flank raids.',
    skill: {
      id: 'syndicate_crossfire',
      name: 'Corsair Crossfire',
      cost: 95,
      duration: 9,
      quote: 'Every warp lane has a toll — pay it in hulls or gold!',
    },
  },
  drex: {
    id: 'drex',
    name: 'Corsair Drex',
    rank: 'Syndicate Commodore',
    rankId: 'rear_admiral',
    maxFleets: 2,
    title: 'Free Belt Syndicate · Iron Graveyard Raider',
    portrait: 'proc_drex',
    faction: 'syndicate',
    stats: { cmd: 85, tac: 84, log: 80, ace: 87 },
    specialty: 'Fast Echelon flank raids along the Dust Nebula corridor.',
    skill: {
      id: 'syndicate_raid',
      name: 'Nebula Ambush',
      cost: 90,
      duration: 8,
      quote: 'Hit their supply hulls and vanish back into the belt!',
    },
  },
};

export function makeCoreEdenAdmirals(playerGender = 'male') {
  const isF = playerGender === 'female';
  return {
    player: {
      id: 'player',
      name: isF ? 'Commander Lin' : 'Commander Ren',
      rank: 'Grand Marshal',
      rankId: 'grand_marshal',
      maxFleets: 5,
      coreLoyalist: true,
      loyalty: 100,
      ambition: 20,
      merit: 1300,
      title: 'Commander-in-Chief · "The Magician"',
      portrait: isF ? 'proc_cic_female' : 'proc_cic_male',
      faction: 'eden',
      stats: { cmd: 96, tac: 99, log: 88, ace: 82 },
      specialty: 'Instant formation shifts & devastating flank/rear encirclement tactics.',
      skill: {
        id: 'magicians_feint',
        name: "Magician's Feint",
        cost: 100,
        duration: 10,
        quote: 'War is not brute force — watch their flank collapse before they realize they turned.',
      },
    },
    rell: {
      id: 'rell',
      name: 'General Rell',
      rank: 'General',
      rankId: 'general',
      maxFleets: 4,
      coreLoyalist: true,
      loyalty: 100,
      ambition: 30,
      merit: 950,
      aceProfileId: 'rell',
      title: 'First Fleet Commander · Iron Vanguard',
      portrait: 'art/farm/people/farmer_rell_front.webp',
      faction: 'eden',
      stats: { cmd: 96, tac: 90, log: 84, ace: 92 },
      specialty: 'Heavy battleship line-of-battle firepower & unstoppable Spindle breakthroughs.',
      skill: {
        id: 'gale_spearhead',
        name: 'Gale Spearhead',
        cost: 100,
        duration: 9,
        quote: 'All battleships, full forward! Break Vespera’s center in one salvo!',
      },
    },
    moth: {
      id: 'moth',
      name: 'Commander Moth',
      rank: 'Rear Admiral',
      rankId: 'rear_admiral',
      maxFleets: 2,
      coreLoyalist: true,
      loyalty: 100,
      ambition: 35,
      merit: 260,
      aceProfileId: 'moth',
      title: 'Ace Fighter Pilot · Destroyer & Strike Wing',
      portrait: 'art/farm/people/moth_front.webp',
      faction: 'eden',
      stats: { cmd: 86, tac: 92, log: 78, ace: 99 },
      specialty: '+35% Destroyer & Strike Wing firepower/speed; deadly detached flanking raids.',
      skill: {
        id: 'valkyrie_wolfpack',
        name: 'Valkyrie Wolfpack',
        cost: 90,
        duration: 9,
        quote: 'Destroyers and Kai wings, on my mark — slice straight through their engines!',
      },
    },
    sato: {
      id: 'sato',
      name: 'Commander Sato',
      rank: 'Rear Admiral',
      rankId: 'rear_admiral',
      maxFleets: 2,
      coreLoyalist: true,
      loyalty: 100,
      ambition: 25,
      merit: 260,
      title: 'Logistics & Supply · "Eden’s Harvest"',
      portrait: 'art/farm/people/sato_military.webp',
      faction: 'eden',
      stats: { cmd: 84, tac: 82, log: 99, ace: 88 },
      specialty: '+35% global colony food yield (+50% on logistics) & Hephaestus field repair/morale restoration.',
      skill: {
        id: 'harvest_supply',
        name: 'Harvest Supply Line',
        cost: 85,
        duration: 10,
        quote: 'No fleet starves under my watch. Hephaestus carriers, patch hulls and top off power cells!',
      },
    },
    retired_general: {
      id: 'retired_general',
      name: 'Retired General',
      rank: 'Grand Marshal',
      rankId: 'grand_marshal',
      maxFleets: 5,
      coreLoyalist: true,
      hidden: true,
      loyalty: 100,
      ambition: 10,
      merit: 1500,
      title: 'Old Marshal of the Corridor · Living Legend',
      portrait: 'art/farm/people/general_front.webp',
      faction: 'eden',
      stats: { cmd: 99, tac: 99, log: 95, ace: 96 },
      specialty: 'Passive +25% all-fleet damage & -20% incoming damage; supreme command aura.',
      skill: {
        id: 'iron_sovereigns_decree',
        name: "Iron Sovereign's Decree",
        cost: 95,
        duration: 10,
        quote: 'Hold every gun steady. Today the old guard reminds the void how battles are won.',
      },
    },
  };
}

export const OFFICER_TEMPLATES = {
  ...makeCoreEdenAdmirals('male'),
  ...Object.fromEntries(TALENT_POOL.map((t) => [t.id, t])),
  ...RESEARCHERS,
  ...CHIMERA_ADMIRALS,
  ...SYNDICATE_ADMIRALS,
};

// Admirals (Player selectable Male/Female, General Rell, Commander Moth, Commander Sato, Retired General, Talent Pool, Researchers, Chimera & Syndicate)
export function makeAdmirals(playerGender = 'male') {
  const core = makeCoreEdenAdmirals(playerGender);
  const talents = {};
  for (const t of TALENT_POOL) talents[t.id] = { ...t, stats: { ...t.stats }, skill: { ...t.skill } };
  const researchers = {};
  for (const [k, r] of Object.entries(RESEARCHERS)) researchers[k] = { ...r, stats: { ...r.stats } };
  const chimera = {};
  for (const [k, c] of Object.entries(CHIMERA_ADMIRALS)) chimera[k] = { ...c, stats: { ...c.stats }, skill: { ...c.skill } };
  const syndicate = {};
  for (const [k, s] of Object.entries(SYNDICATE_ADMIRALS)) syndicate[k] = { ...s, stats: { ...s.stats }, skill: { ...s.skill } };

  return {
    ...core,
    ...talents,
    ...researchers,
    ...chimera,
    ...syndicate,
  };
}

export const SCENARIOS = [
  {
    id: 'corridor',
    name: 'Battle of the Corridor Chokepoint',
    tag: 'CLASSIC LoGH 4v3',
    desc: 'Queen Vespera pushes down the Main Corridor toward Eden. Command your Flagship, General Rell’s heavy line, Moth’s fast destroyers, and Sato’s Hephaestus supply fleet.',
    arena: { w: 2200, h: 1360 },
    edenFleets: [
      { admiral: 'player', callsign: 'Eden Flag Fleet', x: 500, y: 660, yaw: 0, formation: 'crescent',
        divs: ['azoras_kai', 'selene_kai', 'selene_kai', 'naga', 'hyperion'] },
      { admiral: 'rell', callsign: 'Rell 1st Heavy Fleet', x: 640, y: 420, yaw: 0.08, formation: 'spindle',
        divs: ['asura_kai', 'azoras', 'azoras', 'fenrir_kai', 'mars_kai'] },
      { admiral: 'moth', callsign: 'Moth Wolfpack', x: 560, y: 940, yaw: -0.15, formation: 'echelon',
        divs: ['hyperion_kai', 'athena_kai', 'naga', 'naga', 'mars_kai'] },
      { admiral: 'sato', callsign: 'Sato Logistics Wing', x: 320, y: 680, yaw: 0, formation: 'ring',
        divs: ['hephaestus', 'hephaestus', 'nineveh', 'pallas'] },
    ],
    enemyFleets: [
      { admiral: 'vespera', callsign: 'Vespera Sovereign Armada', x: 1680, y: 680, yaw: Math.PI, formation: 'crescent',
        divs: ['vespera_flagship', 'acid_leviathan', 'hive_carrier', 'dir_medusa', 'dir_talos'] },
      { admiral: 'kraven', callsign: 'Kraven Siege Brood', x: 1540, y: 420, yaw: Math.PI - 0.1, formation: 'spindle',
        divs: ['acid_leviathan', 'acid_leviathan', 'hive_carrier', 'spore_destroyer', 'dir_medusa'] },
      { admiral: 'nyx', callsign: 'Nyx Flank Swarm', x: 1600, y: 950, yaw: Math.PI + 0.14, formation: 'echelon',
        divs: ['hive_carrier', 'dir_talos', 'dir_talos', 'dir_medusa', 'spore_destroyer'] },
    ],
  },
  {
    id: 'wolfpack',
    name: "Moth's Destroyer Flanking Raid",
    tag: 'HIGH-SPEED FLANK',
    desc: 'Vespera’s heavy Siege Brood advances in tight Line formation. Use Rell to pin their front while Moth detaches Hyperion Kai & Naga wings to shred their exposed rear.',
    arena: { w: 2000, h: 1260 },
    edenFleets: [
      { admiral: 'moth', callsign: 'Moth Strike Wing', x: 540, y: 920, yaw: -0.35, formation: 'echelon',
        divs: ['hyperion_kai', 'hyperion_kai', 'athena_kai', 'naga', 'mars_kai'] },
      { admiral: 'rell', callsign: 'Rell Anvil Fleet', x: 480, y: 540, yaw: 0, formation: 'ring',
        divs: ['azoras_kai', 'azoras', 'nineveh', 'hephaestus'] },
    ],
    enemyFleets: [
      { admiral: 'kraven', callsign: 'Kraven Heavy Wall', x: 1420, y: 560, yaw: Math.PI, formation: 'line',
        divs: ['acid_leviathan', 'acid_leviathan', 'acid_leviathan', 'hive_carrier', 'dir_medusa'] },
      { admiral: 'nyx', callsign: 'Nyx Escort Screen', x: 1520, y: 840, yaw: Math.PI + 0.2, formation: 'spindle',
        divs: ['dir_talos', 'dir_medusa', 'spore_destroyer', 'spore_destroyer'] },
    ],
  },
  {
    id: 'apex',
    name: 'Apex Showcase: Sovereign Celestial',
    tag: 'ENDGAME TECH',
    desc: 'Full late-game clash featuring Azoras Kai, Asura Kai, Nineveh, Hephaestus, and Hyperion Kai with hexagonal Aegis shields & particle sword slashes against Vespera’s elite armada.',
    arena: { w: 2200, h: 1360 },
    edenFleets: [
      { admiral: 'player', callsign: 'Grand Marshal Armada', x: 520, y: 660, yaw: 0, formation: 'crescent',
        divs: ['asura_kai', 'azoras_kai', 'nineveh', 'hyperion_kai', 'hephaestus'] },
      { admiral: 'rell', callsign: 'Rell Dreadnoughts', x: 640, y: 400, yaw: 0.08, formation: 'spindle',
        divs: ['azoras_kai', 'asura_kai', 'selene_kai', 'fenrir_kai', 'hyperion'] },
      { admiral: 'moth', callsign: 'Sovereign Ace Wing', x: 600, y: 940, yaw: -0.15, formation: 'echelon',
        divs: ['hyperion_kai', 'hyperion_kai', 'athena_kai', 'naga', 'mars_kai'] },
    ],
    enemyFleets: [
      { admiral: 'vespera', callsign: 'Queen Vespera Prime', x: 1660, y: 650, yaw: Math.PI, formation: 'crescent',
        divs: ['vespera_flagship', 'vespera_flagship', 'acid_leviathan', 'hive_carrier', 'dir_talos'] },
      { admiral: 'kraven', callsign: 'Kraven Apex Brood', x: 1560, y: 390, yaw: Math.PI - 0.1, formation: 'spindle',
        divs: ['vespera_flagship', 'acid_leviathan', 'acid_leviathan', 'dir_medusa', 'spore_destroyer'] },
      { admiral: 'nyx', callsign: 'Nyx Phantom Swarm', x: 1580, y: 950, yaw: Math.PI + 0.15, formation: 'echelon',
        divs: ['hive_carrier', 'hive_carrier', 'dir_talos', 'dir_talos', 'dir_medusa'] },
    ],
  },
  {
    id: 'retired_general_test',
    name: "Retired General's Vanguard",
    tag: 'BETA GENERAL TEST',
    desc: 'Field-test the legendary Retired General commanding an Apex Eden flagship line alongside Sato’s Hephaestus wing against Queen Vespera’s heavy Chimera line.',
    arena: { w: 2200, h: 1360 },
    edenFleets: [
      { admiral: 'retired_general', callsign: 'Old Marshal Vanguard', x: 540, y: 660, yaw: 0, formation: 'spindle',
        divs: ['asura_kai', 'azoras_kai', 'eden_carrier', 'nineveh', 'hyperion_kai'] },
      { admiral: 'sato', callsign: 'Sato Field Support', x: 340, y: 680, yaw: 0, formation: 'ring',
        divs: ['hephaestus', 'selene_kai', 'fenrir_kai', 'naga'] },
    ],
    enemyFleets: [
      { admiral: 'vespera', callsign: 'Vespera Sovereign Guard', x: 1660, y: 560, yaw: Math.PI, formation: 'crescent',
        divs: ['vespera_flagship', 'acid_leviathan', 'hive_carrier', 'dir_medusa', 'dir_talos'] },
      { admiral: 'kraven', callsign: 'Kraven Iron Brood', x: 1560, y: 860, yaw: Math.PI - 0.08, formation: 'spindle',
        divs: ['acid_leviathan', 'acid_leviathan', 'hive_carrier', 'spore_destroyer', 'dir_talos'] },
    ],
  },
];
