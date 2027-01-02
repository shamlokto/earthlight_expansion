// Earthlight: Galactic Chronicles — Headless Black-Box Campaign & Strategic Acceptance Suite
// Pure Node ESM (zero DOM, zero ROM). Run: node tests/fleet-campaign.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACE_PROFILES,
  CHIMERA_ADMIRALS,
  DEDICATED_ACES,
  DEDICATED_ACE_LIST,
  FLAGSHIP_BY_ADMIRAL,
  GENERIC_ACE_PROFILE,
  RANKS,
  ROSTER_CAPS,
  SECTORS,
  SECTOR_MAP,
  SHIP_CLASS_META,
  SHIP_CLASS_ORDER,
  SHIP_TYPES,
  SYNDICATE_ADMIRALS,
  TALENT_POOL,
  TECH_BRANCH_META,
  TECH_TREE,
  UNIQUE_ACE_IDS,
  UNIQUE_ADMIRAL_IDS,
  WARP_LANES,
  areSectorsAdjacent,
  getAllUniquePersonnel,
  getNeighbors,
  getRankInfo,
} from '../js/fleet/roster.js';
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
  evaluateDefections,
  exploreSectorNode,
  exportSaveJson,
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
} from '../js/fleet/campaign_sim.js';
import { FleetBattleSim } from '../js/fleet/battle_sim.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.stack || err.message}`);
  }
}

function bfsReachable(startId, blocked = new Set(), allowedOwners = null) {
  if (blocked.has(startId)) return new Set();
  const seen = new Set([startId]);
  const q = [startId];
  while (q.length > 0) {
    const cur = q.shift();
    for (const nb of getNeighbors(cur)) {
      if (seen.has(nb) || blocked.has(nb)) continue;
      if (allowedOwners && !allowedOwners.has(SECTOR_MAP[nb].startOwner)) continue;
      seen.add(nb);
      q.push(nb);
    }
  }
  return seen;
}

// 1. Zero DOM/Browser Globals & Zero ROM Reads
test('pure simulation modules have zero DOM globals and zero ROM dependencies', () => {
  assert.equal(globalThis.window, undefined, 'window must be undefined in Node');
  assert.equal(globalThis.document, undefined, 'document must be undefined in Node');
  assert.equal(globalThis.localStorage, undefined, 'localStorage must be undefined in Node');
  assert.equal(globalThis.ImageData, undefined, 'ImageData must be undefined in Node');

  const files = ['roster.js', 'campaign_sim.js', 'battle_sim.js'];
  const forbiddenRom = /(?:rom\.js|js\/game\/rom|js\/expansion\/rom|romBytes)/i;
  const forbiddenDom = /\b(?:window|document|localStorage|sessionStorage|ImageData|HTMLElement|navigator|requestAnimationFrame)\b/;

  for (const f of files) {
    const src = readFileSync(new URL(`../js/fleet/${f}`, import.meta.url), 'utf8');
    // Strip single-line comments and string literals before checking DOM globals
    const stripped = src
      .replace(/\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(forbiddenRom.test(src), false, `${f} must not reference ROM files`);
    assert.equal(forbiddenDom.test(stripped), false, `${f} must not reference DOM/browser globals`);
  }
});

// 2. 18-Sector 3-Power Map (incl. Rebuilding Planet Earth), Connectivity, Fortress Chokepoint & Southern Flank Bypass
test('18-sector 3-power star graph connectivity, main corridor chokepoint & syndicate flank', () => {
  assert.equal(SECTORS.length, 18, 'must have exactly 18 sectors');
  const owners = new Set(SECTORS.map((s) => s.startOwner));
  assert.deepEqual([...owners].sort(), ['chimera', 'eden', 'syndicate']);

  const byOwner = { eden: 0, chimera: 0, syndicate: 0 };
  for (const s of SECTORS) byOwner[s.startOwner]++;
  assert.equal(byOwner.eden, 6);
  assert.equal(byOwner.syndicate, 5);
  assert.equal(byOwner.chimera, 7);

  for (const [a, b] of WARP_LANES) {
    assert.ok(SECTOR_MAP[a], `warp lane endpoint ${a} exists`);
    assert.ok(SECTOR_MAP[b], `warp lane endpoint ${b} exists`);
    assert.ok(areSectorsAdjacent(a, b));
  }

  // Full undirected connectivity across all 18 sectors
  const allReachable = bfsReachable('eden_prime');
  assert.equal(allReachable.size, 18, 'all 18 sectors must be connected');

  // Titan Gate Fortress is the sole main-corridor chokepoint between Eden and Arcadia Approach
  const fortNeighbors = getNeighbors('titan_gate_fortress').sort();
  assert.deepEqual(fortNeighbors, ['arcadia_approach', 'lancer_station']);
  assert.equal(SECTOR_MAP.titan_gate_fortress.isFortress, true);
  assert.ok(SECTOR_MAP.titan_gate_fortress.fortification > 1.2);

  // Without Titan Gate Fortress, Eden cannot reach Chimera using only Eden+Chimera sectors
  const directWithoutFort = bfsReachable('eden_prime', new Set(['titan_gate_fortress']), new Set(['eden', 'chimera']));
  assert.equal(directWithoutFort.has('arcadia_approach'), false);
  assert.equal(directWithoutFort.has('new_arcadia'), false);

  // Southern flank corridor bypasses Titan Gate Fortress via Syndicate sectors
  const flankReachable = bfsReachable('eden_prime', new Set(['titan_gate_fortress']));
  assert.equal(flankReachable.has('freeport_7'), true);
  assert.equal(flankReachable.has('red_horizon'), true);
  assert.equal(flankReachable.has('shadow_rift'), true);
  assert.equal(flankReachable.has('new_arcadia'), true);
  assert.equal(flankReachable.has('vespera_citadel'), true);
});

// 3. Turn Progression: Economy, Sato Agriculture/Supply Bonus, Shipbuilding, Crew & Pilots
test('turn progression updates economy, Sato +35%/+50% agri bonus, and supply resilience', () => {
  // Compare foodProduced with Sato stationed (50%), Sato commanding fleet (35%), and without Sato (0%)
  const sStationed = createCampaignState({ seed: 101 });
  setSatoLogistics(sStationed, true);
  const res50 = stepTurn(sStationed, { rng: () => 0.99 });

  const sCommanding = createCampaignState({ seed: 101 });
  // Ensure Sato is commanding a fleet away from willowfall_orbital and satoLogisticsAssigned=false
  setSatoLogistics(sCommanding, false);
  const satoFleet = sCommanding.fleets.find((f) => f.admiralId === 'sato');
  satoFleet.sectorId = 'eden_prime';
  const res35 = stepTurn(sCommanding, { rng: () => 0.99 });

  const sNoSato = createCampaignState({ seed: 101 });
  setSatoLogistics(sNoSato, false);
  const fSato = sNoSato.fleets.find((f) => f.admiralId === 'sato');
  fSato.admiralId = null;
  delete sNoSato.officers.sato;
  const res0 = stepTurn(sNoSato, { rng: () => 0.99 });

  assert.ok(res50.ok && res35.ok && res0.ok);
  assert.equal(sStationed.turn, 2);
  // Base Eden agri = 80+110+55+35+40+55(Earth) = 375
  assert.equal(res0.economy.foodProduced, 375);
  assert.equal(res35.economy.foodProduced, Math.round(375 * 1.35));
  assert.equal(res50.economy.foodProduced, Math.round(375 * 1.50));
  assert.ok(sStationed.credits > 900);
  assert.ok(sStationed.minerals > 560);

  // Food shortage scales down fleet supply and harms morale
  const sStarve = createCampaignState({ seed: 102 });
  sStarve.food = 0;
  delete sStarve.officers.sato;
  for (const sid of ['willowfall_orbital', 'vesper_watch', 'ceres_belt_mine', 'lancer_station', 'planet_earth']) {
    sStarve.sectors[sid].owner = 'syndicate';
  }
  // Remaining eden_prime agriYield=80; lots of divisions -> foodUpkeep > 80
  const starveRes = stepTurn(sStarve, { rng: () => 0.99 });
  assert.ok(starveRes.ok);
  assert.ok(sStarve.supplyStock < 100, `expected supplyStock < 100 on shortage, got ${sStarve.supplyStock}`);
  const starvedFleet = sStarve.fleets.find((f) => f.faction === 'eden');
  assert.ok(starvedFleet.supply < 100);
  assert.ok(starvedFleet.morale < 100);
});

test('shipbuilding (Carrier, Battleship, Cruiser, Destroyer), crew recruitment, pilot training & customization', () => {
  const state = createCampaignState({ seed: 202 });
  state.credits = 5000;
  state.minerals = 5000;
  state.crewPool = 500;

  // Reject building on enemy sector or before tech unlocked
  assert.equal(buildShip(state, 'freeport_7', 'naga').ok, false);
  assert.equal(buildShip(state, 'eden_prime', 'selene_kai').ok, false, 'selene_kai requires kai_hull_refit');

  // Unlock kai_hull_refit & dreadnought_keels
  state.research.unlocked.push('kai_hull_refit', 'dreadnought_keels');

  // Build Carrier (selene_kai + hephaestus), Battleship (azoras + azoras_kai), Cruiser (hannibal_kai), Destroyer (fenrir_kai)
  const bCarrier = buildShip(state, 'eden_prime', 'selene_kai');
  const bSupport = buildShip(state, 'eden_prime', 'hephaestus');
  const bBB = buildShip(state, 'eden_prime', 'azoras');
  const bBBKai = buildShip(state, 'eden_prime', 'azoras_kai');
  const bCA = buildShip(state, 'eden_prime', 'hannibal_kai');
  const bDD = buildShip(state, 'eden_prime', 'fenrir_kai');

  assert.ok(bCarrier.ok && bSupport.ok && bBB.ok && bBBKai.ok && bCA.ok && bDD.ok);
  assert.equal(SHIP_TYPES[bCarrier.division.typeId].class, 'carrier');
  assert.equal(SHIP_TYPES[bBB.division.typeId].class, 'battleship');
  assert.equal(SHIP_TYPES[bBBKai.division.typeId].class, 'battleship');
  assert.equal(SHIP_TYPES[bCA.division.typeId].class, 'cruiser');
  assert.equal(SHIP_TYPES[bDD.division.typeId].class, 'destroyer');
  assert.equal(state.reserveDivisions.length, 6);

  // Mass-producible azoras_kai (can build a second one!)
  assert.equal(buildShip(state, 'eden_prime', 'azoras_kai').ok, true, 'azoras_kai must be mass-producible');

  // Check crew recruitment and pilot training
  const prevCrew = state.crewPool;
  const rc = recruitCrew(state, 80);
  assert.equal(rc.ok, true);
  assert.equal(state.crewPool, prevCrew + 80);

  const prevTrain = state.pilotTraining;
  const tp = trainPilots(state, 2);
  assert.equal(tp.ok, true);
  assert.ok(state.pilotTraining > prevTrain);

  // Fleet customization: create fleet, move division, toggle pilotMode, disband
  const playerFleet = state.fleets.find((f) => f.admiralId === 'player');
  const rAssign = assignDivisionToFleet(state, 'reserve', bCarrier.division.id, playerFleet.id);
  assert.equal(rAssign.ok, true);
  assert.equal(playerFleet.divisions.length, 6);
  // 7th division should be rejected
  assert.equal(assignDivisionToFleet(state, 'reserve', bBB.division.id, playerFleet.id).ok, false);

  const rPilot = setDivisionPilotMode(state, playerFleet.id, bCarrier.division.id, 'ai');
  assert.equal(rPilot.ok, true);
  assert.equal(bCarrier.division.pilotMode, 'ai');

  const cf = createFleet(state, 'eden_prime', 'sato', [bBB.division.id, bCA.division.id, bDD.division.id]);
  assert.equal(cf.ok, true);
  assert.equal(cf.fleet.divisions.length, 3);
  const disb = disbandFleet(state, cf.fleet.id);
  assert.equal(disb.ok, true);
  assert.equal(disb.returnedDivisions, 3);
});

// 3b. Canonical 6-Class Taxonomy, 7 Unique Flagships, Carrier Hangar Wing API & Save Backfill
test('6-class taxonomy, canon battleship order, 7 unique flagships max-1 & load/unloadCarrierWing API', () => {
  assert.deepEqual(SHIP_CLASS_ORDER, ['flagship', 'carrier', 'battleship', 'cruiser', 'destroyer', 'fighter']);
  for (const cls of SHIP_CLASS_ORDER) assert.ok(SHIP_CLASS_META[cls]?.label);

  // Every unit must carry canonical lore & encyclopedia fields
  for (const [id, st] of Object.entries(SHIP_TYPES)) {
    assert.equal(st.id, id);
    assert.ok(SHIP_CLASS_ORDER.includes(st.class), `invalid class ${st.class} on ${id}`);
    assert.ok(st.code && st.cardArt && st.summary && st.lore && st.tactics, `missing codex metadata on ${id}`);
    assert.ok(Array.isArray(st.armament) && st.armament.length >= 1, `missing armament on ${id}`);
    assert.equal(typeof st.hangarSlots, 'number', `missing hangarSlots on ${id}`);
    assert.equal(typeof st.unique, 'boolean', `missing unique boolean on ${id}`);
  }

  // Strictly fighters (never destroyers)
  for (const fid of ['mars_kai', 'titan_kai', 'lobster_kai', 'crane_kai', 'athena_kai', 'pallas', 'pallas_kai', 'hyperion', 'hyperion_kai', 'dir_talos', 'dir_medusa']) {
    assert.equal(SHIP_TYPES[fid].class, 'fighter', `${fid} must be class fighter`);
    assert.equal(SHIP_TYPES[fid].isFighterWing, true, `${fid} must set isFighterWing=true`);
  }
  for (const did of ['fenrir_kai', 'naga', 'cerberus_kai', 'gulon_kai', 'cyclops_kai', 'spore_destroyer']) {
    assert.equal(SHIP_TYPES[did].class, 'destroyer', `${did} must be class destroyer`);
  }

  // Strict battleship power ordering: tiamat_kai < nodens_kai ~ asura_kai < azoras < azoras_kai < nineveh
  const bbPower = (id) => {
    const s = SHIP_TYPES[id];
    return s.atk * 2.0 + s.hp * 0.14 + s.shield * 0.22 + (s.hangarSlots || 0) * 18;
  };
  assert.ok(bbPower('tiamat_kai') < bbPower('nodens_kai'), 'tiamat_kai < nodens_kai');
  assert.ok(bbPower('tiamat_kai') < bbPower('asura_kai'), 'tiamat_kai < asura_kai');
  assert.ok(bbPower('asura_kai') < bbPower('azoras'), 'asura_kai < azoras');
  assert.ok(bbPower('azoras') < bbPower('azoras_kai'), 'azoras < azoras_kai');
  assert.ok(bbPower('azoras_kai') < bbPower('nineveh'), 'azoras_kai < nineveh');
  assert.equal(SHIP_TYPES.azoras.unique, false);
  assert.equal(SHIP_TYPES.azoras_kai.unique, false);
  assert.equal(SHIP_TYPES.regulus_kai.antiAirBonus, 1.65);
  assert.equal(SHIP_TYPES.lobster_kai.antiAirBonus, 1.45);
  assert.equal(SHIP_TYPES.vespera_flagship.cardArt, 'art/fleet/ships/flagship_vespera.webp');

  // Exactly 7 unique flagships
  const uniqueFlagships = Object.values(SHIP_TYPES).filter((s) => s.unique);
  assert.equal(uniqueFlagships.length, 7, 'must have exactly 7 unique flagships');
  for (const flg of uniqueFlagships) {
    assert.equal(flg.class, 'flagship');
    assert.ok(flg.uniqueAdmiralId);
  }
  assert.equal(Object.keys(FLAGSHIP_BY_ADMIRAL).length, 7);

  // Campaign max-1 flagship enforcement & buildShip guard
  const st = createCampaignState({ seed: 222 });
  st.credits = 5000; st.minerals = 5000; st.crewPool = 500;
  for (const flg of uniqueFlagships) {
    assert.equal(buildShip(st, 'eden_prime', flg.id).ok, false, `buildShip must reject unique flagship ${flg.id}`);
  }
  // Core 4 + Vespera + Moraine are already commissioned at campaign start
  assert.equal(commissionFlagship(st, 'player', 'reserve').ok, false, 'player flagship max-1');
  assert.equal(commissionFlagship(st, 'vespera', 'reserve').ok, false, 'vespera flagship max-1');
  assert.equal(commissionFlagship(st, 'moraine', 'reserve').ok, false, 'moraine flagship max-1');
  // Retired General's flagship is NOT yet present -> commission succeeds once, fails twice
  assert.equal(commissionFlagship(st, 'retired_general', 'reserve').ok, true, 'first commission of flagship_general succeeds');
  assert.equal(commissionFlagship(st, 'retired_general', 'reserve').ok, false, 'second commission of flagship_general must fail');

  // Carrier hangar load/unload API
  const pf = st.fleets.find((f) => f.admiralId === 'player');
  const selene = pf.divisions.find((d) => d.typeId === 'selene_kai');
  assert.ok(selene && selene.embarkedWings.length === 2, 'selene_kai starts with 2 embarked wings');
  // Reject loading a destroyer into a fighter bay
  assert.equal(loadCarrierWing(st, pf.id, selene.id, 'naga').ok, false, 'cannot embark destroyer in hangar');
  // Pull free wing from reserveWings into 3rd bay of selene_kai
  const reserveBefore = st.reserveWings.length;
  const loadRes = loadCarrierWing(st, pf.id, selene.id, 'titan_kai');
  assert.equal(loadRes.ok, true);
  assert.equal(loadRes.source, 'reserve');
  assert.equal(selene.embarkedWings.length, 3);
  assert.equal(st.reserveWings.length, reserveBefore - 1);
  // 4th bay exceeds hangarSlots (3)
  assert.equal(loadCarrierWing(st, pf.id, selene.id, 'mars_kai').ok, false, 'cannot exceed hangarSlots');
  // Unload back into reserveWings
  const unloadRes = unloadCarrierWing(st, pf.id, selene.id, 0);
  assert.equal(unloadRes.ok, true);
  assert.equal(selene.embarkedWings.length, 2);
  assert.equal(st.reserveWings.length, reserveBefore);

  // Older save lacking reserveWings & embarkedWings backfills cleanly on importSaveJson
  const legacyRaw = JSON.parse(exportSaveJson(st));
  delete legacyRaw.state.reserveWings;
  for (const f of legacyRaw.state.fleets) {
    for (const d of f.divisions) delete d.embarkedWings;
  }
  const migrated = importSaveJson(JSON.stringify(legacyRaw));
  assert.equal(migrated.ok, true);
  assert.ok(Array.isArray(migrated.state.reserveWings));
  const mSelene = migrated.state.fleets.find((f) => f.admiralId === 'player').divisions.find((d) => d.typeId === 'selene_kai');
  assert.ok(Array.isArray(mSelene.embarkedWings) && mSelene.embarkedWings.length > 0);
});

// 4. R&D Tech Tree (Tika Brandt -> Hidden Prof. Hal Ruess -> Tier-3 Apex)
test('R&D tech tree led by Tika, hidden Ruess unlock at turn>=4 & Tier-3 Apex sovereign_celestial_kai / resonance_lances', () => {
  const state = createCampaignState({ seed: 303 });
  assert.ok(state.officers.tika && state.officers.tika.isResearcher, 'Tika Brandt leads R&D from Turn 1');
  assert.equal(state.officers.ruess, undefined);
  assert.equal(state.ruessUnlocked, false);

  // Tier-3 blocked before Ruess even if prereqs manually met
  state.research.unlocked.push('pilot_academy_mk1', 'hyperion_program', 'kai_hull_refit', 'dreadnought_keels', 'particle_capacitors');
  assert.equal(startResearch(state, 'sovereign_celestial_kai').ok, false, 'Tier-3 requires Ruess');
  assert.equal(startResearch(state, 'resonance_lances').ok, false, 'Tier-3 requires Ruess');

  // Reset and run real R&D from Turn 1
  const s2 = createCampaignState({ seed: 304 });
  assert.equal(startResearch(s2, 'pilot_academy_mk1').ok, true);
  const trainBefore = s2.pilotTraining;

  // Turn 1 -> 2 -> 3: RP gain per turn = (28 + 6*4 + 10) * 1.0 = 62 -> finishes 90 RP in 2 turns
  const t2 = stepTurn(s2, { rng: () => 0.99 });
  assert.equal(t2.rpGain, 62);
  assert.equal(s2.research.unlocked.includes('pilot_academy_mk1'), false);
  stepTurn(s2, { rng: () => 0.99 });
  assert.equal(s2.research.unlocked.includes('pilot_academy_mk1'), true);
  assert.ok(s2.pilotTraining >= trainBefore + 12, 'pilot_academy_mk1 grants +12 immediate pilotTraining');

  // Turn 3 -> 4 unlocks Prof. Hal Ruess (turn >= 4 and ceres_belt_mine + lancer_station held)
  assert.equal(startResearch(s2, 'hyperion_program').ok, true);
  const t4 = stepTurn(s2, { rng: () => 0.99 });
  assert.equal(s2.turn, 4);
  assert.equal(s2.ruessUnlocked, true, 'Prof. Hal Ruess unlocks at Turn 4');
  assert.ok(s2.officers.ruess && s2.officers.ruess.isResearcher);

  // Next turn RP gain boosted by 1.65x
  const t5 = stepTurn(s2, { rng: () => 0.99 });
  assert.ok(t5.rpGain >= Math.round(58 * 1.65) - 5, `expected ~1.65x RP gain, got ${t5.rpGain}`);

  // Complete hyperion_program -> sovereign_celestial_kai (Tier 3) becomes researchable and unlocks hyperion_kai
  while (!s2.research.unlocked.includes('hyperion_program')) stepTurn(s2, { rng: () => 0.99 });
  const rApex = startResearch(s2, 'sovereign_celestial_kai');
  assert.equal(rApex.ok, true, 'sovereign_celestial_kai unlocks once hyperion_program & Ruess ready');
  while (!s2.research.unlocked.includes('sovereign_celestial_kai')) stepTurn(s2, { rng: () => 0.99 });

  // Verify hyperion_kai can now be built at Lv.3 shipyard (eden_prime)
  s2.credits = 2000; s2.minerals = 2000; s2.crewPool = 500;
  const bKai = buildShip(s2, 'eden_prime', 'hyperion_kai');
  assert.equal(bKai.ok, true, 'hyperion_kai buildable after Sovereign Celestial Kai research');

  // Also verify resonance_lances unlock path (Tier-5 Apex in Phase 2 28-node tree)
  assert.ok(TECH_TREE.some((t) => t.id === 'resonance_lances' && t.tier === 5 && t.requiresRuess));
  s2.research.unlocked.push('kai_hull_refit', 'dreadnought_keels', 'particle_capacitors');
  assert.equal(startResearch(s2, 'resonance_lances').ok, true);
});

// 5. RANKS Command-Limit Enforcement & Admiral vs Fighter Ace Mutual Exclusivity
test('RANKS command limits enforce maxFleets and promotion unlocks 2nd fleet; Admiral vs Ace mutual exclusivity', () => {
  const state = createCampaignState({ seed: 404 });
  state.credits = 5000;
  state.minerals = 5000;
  state.crewPool = 500;
  state.research.unlocked.push('kai_hull_refit');

  // Recruit a Captain (maxFleets = 1)
  assert.equal(TALENT_POOL.find((t) => t.id === 'corran').rankId, 'captain');
  const rec = recruitTalent(state, 'corran');
  assert.equal(rec.ok, true);
  assert.equal(getRankInfo(state.officers.corran.rankId).maxFleets, 1);

  // Build 3 ships in reserve so we can form fleets
  const s1 = buildShip(state, 'eden_prime', 'naga').division;
  const s2 = buildShip(state, 'eden_prime', 'naga').division;
  const s3 = buildShip(state, 'eden_prime', 'naga').division;
  const c1 = buildShip(state, 'eden_prime', 'selene_kai').division;

  // 1st fleet as Captain succeeds
  const f1 = createFleet(state, 'eden_prime', 'corran', [s1.id]);
  assert.equal(f1.ok, true);

  // 2nd fleet as Captain is rejected
  const f2Fail = createFleet(state, 'eden_prime', 'corran', [s2.id]);
  assert.equal(f2Fail.ok, false, 'Captain must be rejected on 2nd fleet');

  // Promotion fails without sufficient merit
  assert.equal(promoteOfficer(state, 'corran').ok, false);

  // Grant merit for Rear Admiral (>= 250) and promote twice: captain -> commodore -> rear_admiral
  state.officers.corran.merit = RANKS.find((r) => r.id === 'rear_admiral').meritReq;
  assert.equal(promoteOfficer(state, 'corran').ok, true); // commodore (maxFleets 1)
  assert.equal(state.officers.corran.rankId, 'commodore');
  assert.equal(createFleet(state, 'eden_prime', 'corran', [s2.id]).ok, false, 'Commodore still max 1 fleet');

  assert.equal(promoteOfficer(state, 'corran').ok, true); // rear_admiral (maxFleets 2)
  assert.equal(state.officers.corran.rankId, 'rear_admiral');
  assert.equal(state.officers.corran.maxFleets, 2);

  // Now 2nd fleet succeeds, 3rd fleet rejected
  const f2Ok = createFleet(state, 'eden_prime', 'corran', [s2.id]);
  assert.equal(f2Ok.ok, true, 'Rear Admiral must be allowed 2 fleets');
  assert.equal(createFleet(state, 'eden_prime', 'corran', [s3.id]).ok, false, 'Rear Admiral rejected on 3rd fleet');

  // Admiral vs Fighter Ace mutual exclusivity for Moth & Rell
  const mothFleet = state.fleets.find((f) => f.admiralId === 'moth');
  assert.ok(mothFleet);
  const carrierFleet = createFleet(state, 'eden_prime', 'player', [c1.id]).fleet;

  // Equipping Moth as Ace clears Moth's Admiral command
  const eqMoth = assignAce(state, carrierFleet.id, c1.id, 'moth');
  assert.equal(eqMoth.ok, true);
  assert.equal(c1.equippedAceId, 'moth');
  assert.equal(mothFleet.admiralId, null, 'Moth must vacate Admiral seat when equipped as Ace');
  assert.equal(state.officers.moth.assignedFleetIds.length, 0);

  // Re-assigning Moth as Admiral clears Moth's Ace equipment
  const admMoth = assignAdmiral(state, mothFleet.id, 'moth');
  assert.equal(admMoth.ok, true);
  assert.equal(mothFleet.admiralId, 'moth');
  assert.equal(c1.equippedAceId, null, 'Moth Ace slot must clear when assigned as Admiral');
});

// 6. Balanced Officer Defection (vacates Eden ships safely & spawns Chimera enemy admiral/fleet)
test('balanced officer defection preserves Eden ships and turns defector into active Chimera admiral', () => {
  const state = createCampaignState({ seed: 505 });
  state.credits = 2000;
  assert.equal(recruitTalent(state, 'thorne').ok, true);

  // Build and assign Thorne to a fleet so we verify Eden ships are NOT deleted on defection
  const s1 = buildShip(state, 'eden_prime', 'tiamat_kai').division;
  const s2 = buildShip(state, 'eden_prime', 'naga').division;
  const thorneFleet = createFleet(state, 'eden_prime', 'thorne', [s1.id, s2.id]).fleet;
  const fleetCountBefore = state.fleets.filter((f) => f.faction === 'eden').length;

  // Core loyalists never defect even with deterministic 0 roll
  state.officers.thorne.loyalty = 35; // < 60 threshold
  const defected = evaluateDefections(state, () => 0.001);

  assert.deepEqual(defected, ['thorne']);
  assert.equal(state.officers.thorne, undefined, 'defector removed from Eden officers');
  assert.ok(state.officers.player && state.officers.sato && state.officers.rell && state.officers.moth, 'core loyalists never defect');

  // Eden fleet still exists with all ships intact, admiralId vacated to null
  assert.equal(state.fleets.filter((f) => f.faction === 'eden').length, fleetCountBefore);
  assert.equal(thorneFleet.admiralId, null, 'Eden fleet admiralId must be vacated cleanly');
  assert.equal(thorneFleet.divisions.length, 2, 'Eden ships must NOT be deleted on defection');

  // Defector becomes active Chimera admiral commanding a Chimera fleet on an occupied human world
  const chiAdm = state.chimeraAdmirals.thorne;
  assert.ok(chiAdm && chiAdm.defectedFrom === 'eden');
  assert.equal(chiAdm.faction, 'chimera');
  const chiFleet = state.fleets.find((f) => f.faction === 'chimera' && f.admiralId === 'thorne');
  assert.ok(chiFleet && chiFleet.divisions.length >= 3, 'defector commands an active Chimera fleet');
});

// 7. Capture & Recruitment of Evolved Mutant Admirals + Anti-Cloning Guard
test('capture & recruitment of evolved mutant admirals and anti-cloning guard across turns', () => {
  const state = createCampaignState({ seed: 606 });
  state.credits = 2000;

  // Move player fleet into titan_gate_fortress? Let's test direct Nyx encounter at arcadia_approach
  const playerFleet = state.fleets.find((f) => f.admiralId === 'player');
  state.sectors.titan_gate_fortress.owner = 'eden';
  state.fleets = state.fleets.filter((f) => f.sectorId !== 'titan_gate_fortress');
  playerFleet.sectorId = 'titan_gate_fortress';

  const mv = moveFleet(state, playerFleet.id, 'arcadia_approach');
  assert.equal(mv.ok, true);
  assert.equal(mv.battleQueued, true);

  const bat = state.pendingBattles[0];
  assert.ok(bat && bat.enemyFaction === 'chimera');

  // Persuade espionage action boosts capture chance
  assert.equal(espionageAction(state, 'persuade').ok, true);

  // Victory with deterministic capture
  const res = applyTacticalResult(state, bat.id, {
    winner: 'eden',
    defeatedEnemyAdmiralIds: ['nyx'],
    flankRatio: 0.5,
    captureRng: () => 0.05,
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.capturedMutants, ['nyx']);
  assert.ok(state.prisoners.nyx, 'Nyx must be in prisoners');
  assert.ok(state.capturedOrRecruitedMutants.includes('nyx'));
  assert.equal(state.fleets.some((f) => f.faction === 'chimera' && f.admiralId === 'nyx'), false);

  // Step multiple even turns to trigger Chimera reinforcements: Nyx must NEVER respawn
  for (let i = 0; i < 6; i++) {
    stepTurn(state, { rng: () => 0.99 });
    assert.equal(
      state.fleets.some((f) => f.faction === 'chimera' && f.admiralId === 'nyx'),
      false,
      'anti-cloning guard must prevent captured mutant from respawning for Chimera',
    );
  }

  // Recruit prisoner into Eden active roster
  const rec = recruitPrisoner(state, 'nyx');
  assert.equal(rec.ok, true);
  assert.equal(state.prisoners.nyx, undefined);
  assert.ok(state.officers.nyx);
  assert.equal(state.officers.nyx.faction, 'eden');
  assert.equal(state.officers.nyx.loyalty, 82);

  // Assign Nyx to an Eden fleet and verify even more turns never clone Nyx for Chimera
  const fNyx = state.fleets.find((f) => f.faction === 'eden' && !f.admiralId) || state.fleets.find((f) => f.admiralId === 'sato');
  assert.equal(assignAdmiral(state, fNyx.id, 'nyx').ok, true);
  for (let i = 0; i < 4; i++) {
    stepTurn(state, { rng: () => 0.99 });
    assert.equal(state.fleets.some((f) => f.faction === 'chimera' && f.admiralId === 'nyx'), false);
  }
});

// 8. Retired General Hidden Campaign Unlock
test('Retired General hidden campaign unlock requires turn>=5 and fortress/merit condition', () => {
  const state = createCampaignState({ seed: 707 });
  assert.equal(state.retiredGeneralUnlocked, false);
  assert.equal(state.officers.retired_general, undefined);

  // Step to turn 5 WITHOUT fortress battled or merit >= 300 -> stays locked
  while (state.turn < 5) stepTurn(state, { rng: () => 0.99 });
  assert.equal(state.turn, 5);
  assert.equal(state.retiredGeneralUnlocked, false, 'must stay locked without fortress battle or merit >= 300');

  // Trigger fortress battle/merit condition and step turn -> unlocks
  state.titanGateBattled = true;
  stepTurn(state, { rng: () => 0.99 });
  assert.equal(state.retiredGeneralUnlocked, true);
  assert.ok(state.officers.retired_general);
  assert.equal(state.officers.retired_general.rankId, 'grand_marshal');
  assert.equal(state.officers.retired_general.maxFleets, 5);
  assert.equal(state.officers.retired_general.stats.cmd, 99);
});

// 9. Battle Queue, Real FleetBattleSim Execution, Retreat, Liberation & Campaign Victory/Defeat
test('battle queue -> FleetBattleSim -> applyTacticalResult write-back, defeat retreat, New Arcadia liberation & victory', () => {
  const state = createCampaignState({ seed: 808 });

  // March Player fleet into Titan Gate Fortress
  const playerFleet = state.fleets.find((f) => f.admiralId === 'player');
  const mv1 = moveFleet(state, playerFleet.id, 'titan_gate_fortress');
  assert.equal(mv1.ok, true);
  assert.equal(mv1.battleQueued, true);

  const bat1 = state.pendingBattles[0];
  const simCfg = buildBattleConfigFromCampaign(state, bat1.id);
  assert.equal(simCfg.isFortress, true);
  assert.equal(simCfg.enemyFaction, 'chimera');

  // Run headless FleetBattleSim briefly and test defeat retreat first
  const sim = new FleetBattleSim(simCfg, state.playerGender);
  for (let i = 0; i < 60; i++) sim.step(1 / 30);
  const aftermath = sim.getAftermathSummary();
  aftermath.winner = 'chimera'; // simulate tactical defeat
  const resDefeat = applyTacticalResult(state, bat1.id, aftermath);
  assert.equal(resDefeat.ok, true);
  assert.equal(resDefeat.winner, 'chimera');
  assert.equal(state.titanGateBattled, true);
  assert.equal(playerFleet.sectorId, 'lancer_station', 'defeated Eden fleet must retreat to originSectorId');
  assert.equal(state.sectors.titan_gate_fortress.owner, 'chimera');

  // Now simulate New Arcadia liberation + Vespera Citadel capture -> Victory
  playerFleet.movedThisTurn = false;
  state.sectors.titan_gate_fortress.owner = 'eden';
  state.sectors.arcadia_approach.owner = 'eden';
  state.fleets = state.fleets.filter((f) => f.faction !== 'chimera' || f.sectorId === 'new_arcadia' || f.sectorId === 'vespera_citadel');
  playerFleet.sectorId = 'arcadia_approach';

  const mvArc = moveFleet(state, playerFleet.id, 'new_arcadia');
  assert.equal(mvArc.battleQueued, true);
  applyTacticalResult(state, mvArc.battle.id, { winner: 'eden', forceCapture: false, captureRng: () => 0.99 });
  assert.equal(state.sectors.new_arcadia.owner, 'eden');
  assert.ok(state.liberatedWorlds.includes('new_arcadia'), 'new_arcadia liberation recorded');
  assert.equal(state.victory, false, 'victory requires both new_arcadia and vespera_citadel');

  playerFleet.movedThisTurn = false;
  const mvCit = moveFleet(state, playerFleet.id, 'vespera_citadel');
  assert.equal(mvCit.battleQueued, true);
  const winRes = applyTacticalResult(state, mvCit.battle.id, { winner: 'eden' });
  assert.equal(winRes.victory, true);
  assert.equal(state.victory, true);

  // Also check defeat condition when eden_prime is lost
  const loseState = createCampaignState({ seed: 809 });
  loseState.sectors.eden_prime.owner = 'chimera';
  const pf = loseState.fleets.find((f) => f.admiralId === 'player');
  pf.sectorId = 'lancer_station';
  // Trigger evaluateCampaignOutcome via stepTurn
  stepTurn(loseState, { rng: () => 0.99 });
  assert.equal(loseState.defeat, true);
});

// 10. Diplomacy + Save Export/Import Roundtrip & Sato's Harvest Rejection
test('diplomacy treaties, exportSaveJson / importSaveJson roundtrip & rejection of invalid / farm saves', () => {
  const state = createCampaignState({ playerGender: 'female', seed: 909 });
  state.credits = 2000;

  assert.equal(diplomacyAction(state, 'chimera', 'trade').ok, false);
  assert.equal(diplomacyAction(state, 'syndicate', 'trade').ok, true);
  assert.equal(diplomacyAction(state, 'syndicate', 'gift').ok, true);
  assert.equal(diplomacyAction(state, 'syndicate', 'gift').ok, true);
  assert.equal(diplomacyAction(state, 'syndicate', 'alliance').ok, true);
  assert.equal(state.treaties.syndicate, 'alliance');

  stepTurn(state, { rng: () => 0.99 });
  const json = exportSaveJson(state);
  const loaded = importSaveJson(json);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.turn, state.turn);
  assert.equal(loaded.state.playerGender, 'female');
  assert.equal(loaded.state.treaties.syndicate, 'alliance');
  assert.equal(Object.keys(loaded.state.sectors).length, 18);
  assert.equal(loaded.state.fleets.length, state.fleets.length);

  // Reject invalid JSON, wrong schema, and Sato's Harvest farm saves
  assert.equal(importSaveJson('').ok, false);
  assert.equal(importSaveJson('{bad json').ok, false);
  assert.equal(importSaveJson(JSON.stringify({ version: 1, game: 'other-game', state: {} })).ok, false);

  const farmSave = JSON.stringify({
    v: 1,
    cal: { year: 1, season: 'spring', day: 5 },
    fields: [{ crop: 'turnip', stage: 2 }],
    gold: 500,
  });
  const farmReject = importSaveJson(farmSave);
  assert.equal(farmReject.ok, false);
  assert.match(farmReject.error, /Sato's Harvest/i);
});

// 12. Colony Infrastructure Upgrades, Fleet Doctrine Refits Mk I-III & Expanded Tech Tree
test('upgradeSector, upgradeFleetDoctrine, orbital_shipyard_prefab discount & save persistence', () => {
  const state = createCampaignState({ playerGender: 'male', seed: 99 });
  state.credits = 5000;
  state.minerals = 5000;

  // Verify expanded 28-node 5-branch Tech Tree metadata & non-overlapping grid
  assert.equal(TECH_TREE.length, 28);
  assert.deepEqual(Object.keys(TECH_BRANCH_META).sort(), ['capital', 'carrier', 'command', 'energy', 'logistics']);
  const seenCoords = new Set();
  for (const t of TECH_TREE) {
    assert.ok(TECH_BRANCH_META[t.branch], `branch missing on ${t.id}`);
    assert.ok(typeof t.col === 'number' && typeof t.row === 'number', `coords missing on ${t.id}`);
    const key = `${t.col},${t.row}`;
    assert.equal(seenCoords.has(key), false, `overlapping tech grid coord ${key} on ${t.id}`);
    seenCoords.add(key);
  }
  assert.ok(TECH_TREE.some((t) => t.id === 'flank_thrusters'));
  assert.ok(TECH_TREE.some((t) => t.id === 'aegis_grid_array'));
  assert.ok(TECH_TREE.some((t) => t.id === 'orbital_shipyard_prefab'));
  assert.ok(TECH_TREE.some((t) => t.id === 'earthlight_resonance_core'));
  assert.ok(TECH_TREE.some((t) => t.id === 'grand_marshal_staff'));

  // Colony Infrastructure Upgrades on Lancer Station (starts Shipyard Lv.2)
  const lancer = state.sectors.lancer_station;
  assert.equal(lancer.shipyardLevel, 2);
  assert.equal(upgradeSector(state, 'lancer_station', 'shipyard').level, 3);
  assert.equal(lancer.shipyardLevel, 3);
  assert.equal(upgradeSector(state, 'lancer_station', 'shipyard').ok, false, 'capped at Lv.3');

  const prevAgri = lancer.agriYield;
  assert.equal(upgradeSector(state, 'lancer_station', 'agri').ok, true);
  assert.equal(lancer.agriYield, prevAgri + 30);

  const prevCr = lancer.creditsYield;
  const prevMin = lancer.mineralsYield;
  assert.equal(upgradeSector(state, 'lancer_station', 'economy').ok, true);
  assert.equal(lancer.creditsYield, prevCr + 35);
  assert.equal(lancer.mineralsYield, prevMin + 20);

  assert.equal(upgradeSector(state, 'lancer_station', 'fortress').ok, true);
  assert.ok(lancer.fortification > 1.1);
  assert.equal(upgradeSector(state, 'new_arcadia', 'agri').ok, false, 'cannot upgrade enemy sector');

  // Fleet Doctrine Refits Mk I -> Mk III & HP immediate scaling
  const sampleDiv = state.fleets[0].divisions[0];
  const baseMaxHp = sampleDiv.maxHp;
  assert.equal(upgradeFleetDoctrine(state, 'hull_plating').level, 1);
  assert.ok(sampleDiv.maxHp > baseMaxHp, 'hull_plating immediately increases maxHp');
  assert.equal(upgradeFleetDoctrine(state, 'battery_coils').level, 1);
  assert.equal(upgradeFleetDoctrine(state, 'shield_caps').level, 1);
  assert.equal(upgradeFleetDoctrine(state, 'ion_thrusters').level, 1);

  // Save/Load roundtrip preserves upgrades
  const saved = exportSaveJson(state);
  const loaded = importSaveJson(saved);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.sectors.lancer_station.shipyardLevel, 3);
  assert.equal(loaded.state.fleetUpgrades.hull_plating, 1);
  assert.equal(loaded.state.fleetUpgrades.battery_coils, 1);

  // Prefab discount (orbital_shipyard_prefab) lowers build cost by 15%
  state.research.unlocked.push('orbital_shipyard_prefab', 'dreadnought_keels');
  const crBefore = state.credits;
  assert.equal(buildShip(state, 'eden_prime', 'azoras').ok, true);
  assert.equal(crBefore - state.credits, Math.round(SHIP_TYPES.azoras.cost.credits * 0.85));
});

// 13. Rebuilding Planet Earth, Storyline Chapters, Mini-Farm Sim, Exploration, Bonds & Expanded Cast
test('planet_earth rebuild, storyline choices, mini-farm harvest, exploration idempotency & bonds', () => {
  const state = createCampaignState({ playerGender: 'female', seed: 303 });
  state.credits = 4000;
  state.minerals = 4000;
  state.food = 1000;

  assert.ok(state.sectors.planet_earth && state.sectors.planet_earth.isEarth);
  assert.equal(state.earthRebuild.stage, 0);

  assert.equal(rebuildEarthProject(state, 'biosphere_seeding').ok, true);
  assert.equal(rebuildEarthProject(state, 'orbital_elevator').ok, true);
  assert.equal(rebuildEarthProject(state, 'terran_shipyard').ok, true);
  assert.equal(rebuildEarthProject(state, 'blue_marble_accord').ok, true);
  assert.equal(state.earthRebuild.progress, 100);
  assert.equal(state.earthRebuild.stage, 3);
  assert.equal(state.sectors.planet_earth.shipyardLevel, 3);
  assert.equal(rebuildEarthProject(state, 'biosphere_seeding').ok, false, 'no double-build');

  const foodPre = state.food;
  assert.equal(harvestSectorFarm(state, 'eden_prime').ok, true);
  assert.ok(state.food > foodPre);
  assert.equal(harvestSectorFarm(state, 'eden_prime').ok, false, 'once per turn');

  assert.equal(buildLocalSimModule(state, 'eden_prime', 'hydro_plot').ok, true);
  assert.equal(buildLocalSimModule(state, 'planet_earth', 'flight_sim').ok, true);

  const minPre = state.minerals;
  assert.equal(exploreSectorNode(state, 'planet_earth', 'tower_salvage', { minerals: 75, credits: 45 }).ok, true);
  assert.equal(state.minerals, minPre + 75);
  assert.equal(exploreSectorNode(state, 'planet_earth', 'tower_salvage', { minerals: 75 }).ok, false);

  const b0 = state.bonds.sato;
  assert.equal(talkToOfficer(state, 'sato', true).bond, b0 + 18);
  assert.equal(completeStoryChapter(state, 'ch1_ashes', 'granaries', { food: 150, satoBond: 10 }).ok, true);
  assert.equal(completeStoryChapter(state, 'ch1_ashes', 'granaries', {}).ok, false);

  for (const id of ['marrow', 'kestrel', 'corran', 'oduya', 'mori', 'yui', 'calloway', 'fenn', 'venn']) {
    assert.ok(state.talentPool.some((t) => t.id === id), `expected returning character ${id} in TALENT_POOL`);
  }
  assert.ok(DEDICATED_ACES.vesna, 'vesna must be in DEDICATED_ACES');

  const loaded = importSaveJson(exportSaveJson(state));
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.earthRebuild.progress, 100);
  assert.ok(loaded.state.story.completedChapters.includes('ch1_ashes'));
  assert.equal(loaded.state.exploration.scannedNodes['planet_earth:tower_salvage'], 1);
});

// 14. Phase 2: Finite Unique Admirals & 12 Aces vs Weaker Generic Hiring + New Tech Tree Effects
test('Phase 2: deduplicated unique roster, 12 aces, weaker generic hires, recruitAce & new campaign tech bonuses', () => {
  // No duplicate IDs in TALENT_POOL
  const tpIds = TALENT_POOL.map((t) => t.id);
  assert.equal(new Set(tpIds).size, tpIds.length, 'TALENT_POOL must have zero duplicate IDs');
  assert.equal(ROSTER_CAPS.recruitableAdmirals, TALENT_POOL.length);
  assert.equal(ROSTER_CAPS.uniqueAcesTotal, 12);
  assert.equal(UNIQUE_ACE_IDS.length, 12);
  assert.equal(DEDICATED_ACE_LIST.length, 8);
  assert.equal(UNIQUE_ADMIRAL_IDS.length, new Set(UNIQUE_ADMIRAL_IDS).size);

  // Every unique personnel dossier has bio, quote, strengths, valid signatureCraft
  const allUnique = getAllUniquePersonnel('male');
  assert.ok(allUnique.length >= 35);
  for (const p of allUnique) {
    assert.equal(p.isGeneric, false, `${p.id} must have isGeneric: false`);
    assert.ok(p.bio && p.quote && Array.isArray(p.strengths) && p.strengths.length >= 2, `incomplete dossier on ${p.id}`);
    assert.ok(SHIP_TYPES[p.signatureCraft], `invalid signatureCraft ${p.signatureCraft} on ${p.id}`);
    assert.ok(p.portrait && p.faction, `missing portrait/faction on ${p.id}`);
  }

  // Unique Aces strictly stronger (+16..25%) than Generic Pilot (+5%)
  assert.equal(GENERIC_ACE_PROFILE.aceBonus, 0.05);
  for (const aid of UNIQUE_ACE_IDS) {
    assert.ok(ACE_PROFILES[aid].aceBonus >= 0.16, `${aid} aceBonus must be >= 0.16`);
  }

  // Recruitment & Generic Hiring
  const st = createCampaignState({ seed: 555 });
  st.credits = 5000; st.minerals = 5000; st.food = 1000;
  // Cannot assign unrecruited dedicated ace
  const pf = st.fleets.find((f) => f.admiralId === 'player');
  const selene = pf.divisions.find((d) => d.typeId === 'selene_kai');
  assert.equal(assignAce(st, pf.id, selene.id, 'sora').ok, false);
  // Recruit Sora once, second fails
  assert.equal(recruitAce(st, 'sora').ok, true);
  assert.equal(recruitAce(st, 'sora').ok, false, 'unique ace max 1');
  assert.equal(assignAce(st, pf.id, selene.id, 'sora').ok, true);
  assert.equal(selene.equippedAceId, 'sora');

  // Hire Generic Admiral (weaker than Unique Admirals!)
  const ga = hireGenericAdmiral(st);
  assert.equal(ga.ok, true);
  assert.equal(ga.officer.isGeneric, true);
  assert.ok(ga.officer.stats.cmd <= 60 && ga.officer.stats.tac <= 58 && ga.officer.stats.ace <= 54);
  const minUniqueCmd = Math.min(...TALENT_POOL.map((t) => t.stats.cmd));
  assert.ok(ga.officer.stats.cmd < minUniqueCmd, 'Generic Admiral CMD must be strictly below all Unique Admirals');

  // Hire Generic Pilot & equip onto carrier
  const gp = hireGenericPilot(st);
  assert.equal(gp.ok, true);
  assert.equal(gp.pilot.aceBonus, 0.05);
  assert.equal(assignAce(st, pf.id, selene.id, gp.pilot.id).ok, true);
  assert.equal(selene.equippedAceId, gp.pilot.id);

  // Legacy save backfill for recruitedAces & genericPilots
  const raw = JSON.parse(exportSaveJson(st));
  delete raw.state.recruitedAces;
  delete raw.state.genericPilots;
  const loaded = importSaveJson(JSON.stringify(raw));
  assert.equal(loaded.ok, true);
  assert.ok(Array.isArray(loaded.state.recruitedAces));
  assert.ok(Array.isArray(loaded.state.genericPilots));

  // Campaign Tech Effects: deep_belt_extraction, galactic_supply_web, diplomatic_corps, grand_marshal_staff
  const baseSt = createCampaignState({ seed: 77 });
  const techSt = createCampaignState({ seed: 77 });
  techSt.research.unlocked.push('deep_belt_extraction', 'galactic_supply_web', 'diplomatic_corps', 'grand_marshal_staff', 'counter_espionage_cipher', 'xeno_empathy_protocol', 'terraforming_biospheres');
  const bEco = stepTurn(baseSt, { rng: () => 0.99 }).economy;
  const tEco = stepTurn(techSt, { rng: () => 0.99 }).economy;
  assert.ok(tEco.mineralsGain > bEco.mineralsGain * 1.2, 'deep_belt_extraction +25% minerals');
  assert.ok(tEco.foodUpkeep < bEco.foodUpkeep * 0.8, 'galactic_supply_web -25% food upkeep');
  assert.ok(tEco.creditsGain > bEco.creditsGain * 1.1, 'galactic_supply_web +15% credits');

  // Diplomatic corps discounts & boosts relations
  baseSt.credits = 500; techSt.credits = 500;
  const relB0 = baseSt.relations.syndicate;
  const relT0 = techSt.relations.syndicate;
  assert.equal(diplomacyAction(baseSt, 'syndicate', 'gift').ok, true);
  assert.equal(diplomacyAction(techSt, 'syndicate', 'gift').ok, true);
  assert.ok((techSt.relations.syndicate - relT0) > (baseSt.relations.syndicate - relB0), 'diplomatic_corps boosts relation gain');
  assert.ok(techSt.credits > baseSt.credits, 'diplomatic_corps discounts gift cost');

  // grand_marshal_staff gives +1 maxFleets to Unique Eden Admirals (NOT Generic!)
  const ga2 = hireGenericAdmiral(techSt).officer;
  techSt.credits = 5000; techSt.minerals = 5000; techSt.crewPool = 500;
  assert.equal(recruitTalent(techSt, 'corran').ok, true);
  buildShip(techSt, 'eden_prime', 'naga');
  buildShip(techSt, 'eden_prime', 'naga');
  buildShip(techSt, 'eden_prime', 'naga');
  assert.equal(createFleet(techSt, 'eden_prime', 'corran', ['naga']).ok, true);
  assert.equal(createFleet(techSt, 'eden_prime', 'corran', ['naga']).ok, true, 'Unique Captain gets maxFleets=2 with grand_marshal_staff');
  assert.equal(createFleet(techSt, 'eden_prime', ga2.id, ['naga']).ok, true);
  assert.equal(createFleet(techSt, 'eden_prime', ga2.id, ['naga']).ok, false, 'Generic Captain stays capped at 1');
});

console.log(`\nfleet-campaign: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
