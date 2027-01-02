// Earthlight: Galactic Chronicles — Gate 2 Challenger Adversarial & Regression Suite
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACE_PROFILES,
  CHIMERA_ADMIRALS,
  FORMATIONS,
  OFFICER_TEMPLATES,
  RESEARCHERS,
  SHIP_TYPES,
  SYNDICATE_ADMIRALS,
  TALENT_POOL,
  TECH_TREE,
  computeCarrierCapability,
  getRankInfo,
  makeAdmirals,
} from '../js/fleet/roster.js';
import {
  applyTacticalResult,
  assignAce,
  assignAdmiral,
  buildBattleConfigFromCampaign,
  buildShip,
  createCampaignState,
  createFleet,
  diplomacyAction,
  disbandFleet,
  evaluateDefections,
  exportSaveJson,
  importSaveJson,
  moveFleet,
  promoteOfficer,
  recruitPrisoner,
  recruitTalent,
  startResearch,
  stepTurn,
} from '../js/fleet/campaign_sim.js';
import { FleetBattleSim } from '../js/fleet/battle_sim.js';
import { ownArt } from '../js/art/own.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  -> ${err.stack || err.message}`);
  }
}

// 1. Carrier boundary trainingLevel (-10, 0, 42, 100, 150) & AI aceBonus invariance
check('Carrier boundary trainingLevel clamping & AI pilotMode invariance with aceBonus', () => {
  const cNeg = computeCarrierCapability({ pilotMode: 'human', trainingLevel: -10, aceBonus: 0 });
  const c0 = computeCarrierCapability({ pilotMode: 'human', trainingLevel: 0, aceBonus: 0 });
  const c42 = computeCarrierCapability({ pilotMode: 'human', trainingLevel: 42, aceBonus: 0 });
  const c100 = computeCarrierCapability({ pilotMode: 'human', trainingLevel: 100, aceBonus: 0 });
  const c150 = computeCarrierCapability({ pilotMode: 'human', trainingLevel: 150, aceBonus: 0 });
  assert.equal(cNeg, c0);
  assert.equal(c150, c100);
  assert.equal(c0, 0.3);
  assert(Math.abs(c42 - 1.0) < 0.01, `Expected ~1.00 at trainingLevel=42, got ${c42}`);
  assert(c100 >= 2.0, `Expected >=2.00 at trainingLevel=100, got ${c100}`);

  for (const tl of [-10, 0, 42, 100, 150]) {
    assert.equal(computeCarrierCapability({ pilotMode: 'ai', trainingLevel: tl, aceBonus: 0.25 }), 0.5);
  }
});

// 2. Moth/Rell Admiral vs Fighter Ace on extreme fleet compositions
check('Moth and Rell Admiral strictly outperforms single-carrier Ace across extreme fleet compositions', () => {
  const evalDps = (admiralId, divs, tl) => {
    const sim = new FleetBattleSim({
      arena: { w: 2200, h: 1360 },
      pilotTraining: tl,
      edenFleets: [{ admiral: admiralId, x: 500, y: 500, yaw: 0, formation: 'line', divs }],
      enemyFleets: [{ admiral: 'kraven', x: 650, y: 500, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] }],
    });
    const f = sim.fleets[0];
    const e = sim.fleets[1];
    let dps = 0;
    for (const d of f.divisions) {
      const ace = d.equippedAceId ? ACE_PROFILES[d.equippedAceId] : null;
      const rofMul = ace?.speedBonus ? 1 / (1 + ace.speedBonus * 0.5) : 1.0;
      dps += sim.computeDamage(f, d, e, e.divisions[0], FORMATIONS.line).amount / (d.spec.rof * rofMul);
    }
    return dps;
  };

  for (const officer of ['moth', 'rell']) {
    for (const tl of [0, 50, 100]) {
      for (const comp of [Array(6).fill('selene_kai'), ['selene_kai', 'naga', 'naga', 'naga', 'naga', 'naga']]) {
        const asAdm = evalDps(officer, comp.map((typeId) => ({ typeId })), tl);
        const asAce = evalDps('corran', comp.map((typeId, i) => (i === 0 ? { typeId, equippedAceId: officer } : { typeId })), tl);
        assert(asAdm > asAce, `${officer} Admiral (${asAdm.toFixed(1)}) should beat Ace (${asAce.toFixed(1)}) @ train=${tl}`);
      }
    }
  }
});

// 3. Rank boundary enforcement, promotion, disband, defection vacating command & Ace
check('Rank boundary enforcement (maxFleets, maxFleets+1, promotion, disband, defection vacancy)', () => {
  const st = createCampaignState({ seed: 42 });
  st.credits = 50000;
  st.minerals = 50000;
  st.crewPool = 5000;

  assert(recruitTalent(st, 'corran').ok);
  for (let i = 0; i < 4; i++) assert(buildShip(st, 'eden_prime', 'naga').ok);
  assert(createFleet(st, 'eden_prime', 'corran', ['naga']).ok);
  assert(!createFleet(st, 'eden_prime', 'corran', ['naga']).ok, 'Captain maxFleets+1 must fail');

  const spare = createFleet(st, 'eden_prime', null, ['naga']);
  assert(spare.ok);
  assert(!assignAdmiral(st, spare.fleet.id, 'corran').ok, 'assignAdmiral at maxFleets must fail');

  st.officers.corran.merit = 99;
  assert(!promoteOfficer(st, 'corran').ok);
  st.officers.corran.merit = 100;
  assert(promoteOfficer(st, 'corran').ok);
  st.officers.corran.merit = 249;
  assert(!promoteOfficer(st, 'corran').ok);
  st.officers.corran.merit = 250;
  assert(promoteOfficer(st, 'corran').ok);
  assert(assignAdmiral(st, spare.fleet.id, 'corran').ok);
  assert(disbandFleet(st, spare.fleet.id).ok);
  assert.equal(st.officers.corran.assignedFleetIds.length, 1);

  // Defection clears fleet command & Ace assignment cleanly (using dual-use kestrel)
  assert(recruitTalent(st, 'kestrel').ok);
  const b = buildShip(st, 'eden_prime', 'pallas');
  assert(b.ok);
  assert(assignAce(st, 'reserve', b.division.id, 'kestrel').ok);
  const fm = createFleet(st, 'eden_prime', 'kestrel', ['naga']);
  assert(fm.ok);
  assert.equal(b.division.equippedAceId, null);

  st.officers.kestrel.loyalty = 10;
  const defs = evaluateDefections(st, () => 0.001);
  assert(defs.includes('kestrel'));
  assert.equal(fm.fleet.admiralId, null);
  assert(!st.officers.kestrel);
  assert.equal(st.chimeraAdmirals.kestrel?.defectedFrom, 'eden');
});

// 4. Multi-turn stress (26 turns) + mutant anti-cloning + Ruess/Retired General unlocks + victory/defeat
check('26-turn campaign stress, mutant anti-cloning, Ruess & Retired General unlocks, victory/defeat', () => {
  const st = createCampaignState({ seed: 999 });
  assert(recruitTalent(st, 'thorne').ok);
  assert(startResearch(st, 'kai_hull_refit').ok);

  st.pendingBattles.push({
    id: 'bat_nyx_probe',
    sectorId: 'arcadia_approach',
    sectorName: 'Arcadia Approach',
    edenFleetIds: [st.fleets[0].id],
    enemyFaction: 'chimera',
    enemyFleetIds: [st.fleets.find((f) => f.admiralId === 'nyx').id],
    allyFleetIds: [],
    isFortress: false,
    fortification: 1,
    fortressOwner: null,
  });
  applyTacticalResult(st, 'bat_nyx_probe', { winner: 'eden', defeatedEnemyAdmiralIds: ['nyx'], forceCapture: true });
  assert(recruitPrisoner(st, 'nyx').ok);

  st.pendingBattles.push({
    id: 'bat_lyra_probe',
    sectorId: 'new_arcadia',
    sectorName: 'New Arcadia',
    edenFleetIds: [st.fleets[0].id],
    enemyFaction: 'chimera',
    enemyFleetIds: [st.fleets.find((f) => f.admiralId === 'lyra_mutant').id],
    allyFleetIds: [],
    isFortress: false,
    fortification: 1,
    fortressOwner: null,
  });
  applyTacticalResult(st, 'bat_lyra_probe', { winner: 'eden', defeatedEnemyAdmiralIds: ['lyra_mutant'], forceCapture: true });

  const pf = st.fleets.find((f) => f.admiralId === 'player');
  assert(moveFleet(st, pf.id, 'titan_gate_fortress').battleQueued);

  for (let t = 0; t < 26; t++) {
    if (st.victory || st.defeat) break;
    while (st.pendingBattles.length > 0) {
      applyTacticalResult(st, st.pendingBattles[0].id, { winner: 'eden' });
    }
    if (!st.research.activeTechId) {
      const nextTech = TECH_TREE.find((tc) =>
        !st.research.unlocked.includes(tc.id)
        && tc.req.every((r) => st.research.unlocked.includes(r))
        && (!tc.requiresRuess || st.ruessUnlocked));
      if (nextTech) startResearch(st, nextTech.id);
    }
    stepTurn(st);

    assert.equal(st.fleets.filter((f) => f.faction === 'chimera' && f.admiralId === 'nyx').length, 0);
    assert.equal(st.fleets.filter((f) => f.faction === 'chimera' && f.admiralId === 'lyra_mutant').length, 0);
    for (const off of Object.values(st.officers)) {
      if (off.isResearcher) continue;
      assert((off.assignedFleetIds || []).length <= getRankInfo(off.rankId || off.rank).maxFleets);
    }
  }
  assert(st.ruessUnlocked);
  assert(st.retiredGeneralUnlocked);

  const stWin = createCampaignState({ seed: 106 });
  stWin.sectors.new_arcadia.owner = 'eden';
  stWin.sectors.vespera_citadel.owner = 'eden';
  stepTurn(stWin);
  assert(stWin.victory);
  assert(!stepTurn(stWin).ok);

  const stLoss = createCampaignState({ seed: 107 });
  stLoss.sectors.eden_prime.owner = 'chimera';
  stepTurn(stLoss);
  assert(stLoss.defeat);
});

// 5. Sprite & Portrait Integrity
check('All SHIP_TYPES artKeys and all officer/researcher/admiral portraits resolve cleanly', () => {
  const procShips = new Set([
    'proc_hyperion', 'proc_hyperion_kai', 'proc_eden_carrier',
    'proc_corsair_carrier', 'proc_syndicate_bb', 'proc_corsair_ca',
    'proc_fortress_bastion', 'proc_vespera_flag', 'proc_hive_carrier', 'proc_spore_dd',
    'proc_flagship_magician', 'proc_flagship_rell', 'proc_flagship_moth',
    'proc_flagship_sato', 'proc_flagship_general', 'proc_flagship_moraine',
    'proc_iris_kai', 'proc_hastur_kai', 'proc_siren_kai', 'proc_artemis_kai',
    'proc_tiamat_kai', 'proc_nodens_kai',
    'proc_hannibal_kai', 'proc_regulus_kai', 'proc_corvus_kai', 'proc_palmyra_kai',
    'proc_cerberus_kai', 'proc_gulon_kai', 'proc_cyclops_kai', 'proc_pallas_kai',
  ]);
  for (const [id, st] of Object.entries(SHIP_TYPES)) {
    assert(st.artKey, `Missing artKey for ${id}`);
    if (procShips.has(st.artKey)) continue;
    const set = ownArt({ u: { ownArt: st.artKey } }, 'u');
    assert(set, `ownArt missing ${st.artKey}`);
    const pic = set.tokenArt || set.hullArt || set.iconArt || (set.posesArt ? Object.values(set.posesArt)[0] : null);
    assert(pic && pic.palette, `No palette sprite picture for ${id}`);
  }

  const procPortraits = new Set([
    'proc_cic_male', 'proc_cic_female', 'proc_vespera', 'proc_kraven', 'proc_nyx',
    'proc_drex', 'proc_lyra', 'proc_kael', 'proc_seraph',
  ]);
  const allTemplates = { ...OFFICER_TEMPLATES, ...RESEARCHERS, ...CHIMERA_ADMIRALS, ...SYNDICATE_ADMIRALS };
  for (const t of TALENT_POOL) allTemplates[t.id] = t;
  for (const [id, adm] of Object.entries(makeAdmirals('female'))) allTemplates[`female_${id}`] = adm;

  for (const [id, off] of Object.entries(allTemplates)) {
    const p = off.portrait;
    assert(p, `Missing portrait for ${id}`);
    if (procPortraits.has(p) || p.startsWith('data:image/svg+xml')) continue;
    assert(p.includes('/'), `Unexpected portrait format ${p} for ${id}`);
    assert(fs.existsSync(path.join(ROOT, p)), `Missing portrait file ${p} for ${id}`);
  }
});

// === REGRESSION TESTS FOR REAL DISCOVERED BUGS ===

// Bug 1: Detached wing divisions lost/revived in applyTacticalResult
check('REGRESSION BUG-1: applyTacticalResult syncs detached wing losses and survival back to parent campaign fleet', () => {
  // Case A: Disbanding/destroying detached wing while parent survives -> destroyed wing divisions must NOT revive
  const stA = createCampaignState({ seed: 7 });
  const pfA = stA.fleets.find((f) => f.admiralId === 'moth');
  pfA.sectorId = 'lancer_station';
  const origCount = pfA.divisions.length;
  const moveA = moveFleet(stA, pfA.id, 'titan_gate_fortress');
  const simA = new FleetBattleSim(buildBattleConfigFromCampaign(stA, moveA.battle.id));
  const simParentA = simA.fleets.find((f) => f.campaignFleetId === pfA.id);
  const wingA = simA.detachWing(simParentA.id);
  assert(wingA && wingA.divisions.length > 0);
  const destroyedCount = wingA.divisions.length;
  for (const d of wingA.divisions) { d.hp = 0; d.alive = false; }
  for (const ef of simA.fleets.filter((f) => f.faction === 'chimera')) {
    for (const d of ef.divisions) { d.hp = 0; d.alive = false; }
  }
  simA.step(0.016);
  assert(simA.ended && simA.winner === 'eden');
  applyTacticalResult(stA, moveA.battle.id, simA.getAftermathSummary());
  const afterA = stA.fleets.find((f) => f.id === pfA.id);
  assert.equal(
    afterA?.divisions.length,
    origCount - destroyedCount,
    `Destroyed detached wing (${destroyedCount} divs) revived in campaign fleet!`,
  );

  // Case B: Parent destroyed while detached wing survives and wins -> surviving wing divisions must remain in campaign fleet
  const stB = createCampaignState({ seed: 8 });
  const pfB = stB.fleets.find((f) => f.admiralId === 'moth');
  pfB.sectorId = 'lancer_station';
  const moveB = moveFleet(stB, pfB.id, 'titan_gate_fortress');
  const simB = new FleetBattleSim(buildBattleConfigFromCampaign(stB, moveB.battle.id));
  const simParentB = simB.fleets.find((f) => f.campaignFleetId === pfB.id);
  const wingB = simB.detachWing(simParentB.id);
  const wingCount = wingB.divisions.length;
  for (const d of simParentB.divisions) { d.hp = 0; d.alive = false; }
  for (const ef of simB.fleets.filter((f) => f.faction === 'chimera')) {
    for (const d of ef.divisions) { d.hp = 0; d.alive = false; }
  }
  simB.step(0.016);
  assert(simB.ended && simB.winner === 'eden');
  applyTacticalResult(stB, moveB.battle.id, simB.getAftermathSummary());
  const afterB = stB.fleets.find((f) => f.id === pfB.id);
  assert(afterB, 'Campaign fleet was deleted even though its detached wing survived and won!');
  assert.equal(afterB.divisions.length, wingCount);
});

// Bug 2: Chimera fleet inside undefended Syndicate sector causes queueSectorBattle -> null while battleQueued=true
check('REGRESSION BUG-2: Moving Eden fleet into Syndicate-owned sector occupied by Chimera queues Chimera battle', () => {
  const st = createCampaignState({ seed: 102 });
  const chiFleet = st.fleets.find((f) => f.faction === 'chimera');
  chiFleet.sectorId = 'dust_nebula'; // owned by syndicate, 0 syndicate fleets
  const mothFleet = st.fleets.find((f) => f.admiralId === 'moth');
  const res = moveFleet(st, mothFleet.id, 'dust_nebula');
  assert(res.battleQueued, 'Battle should be queued against Chimera fleet in dust_nebula');
  assert(res.battle && res.battle.enemyFaction === 'chimera' && res.battle.enemyFleetIds.includes(chiFleet.id),
    `Expected non-null Chimera battle object, got battle=${JSON.stringify(res.battle)}`);
});

// Bug 3: Moving Eden fleet into allied Syndicate sector annexes ally's territory
check('REGRESSION BUG-3: Moving into allied Free Belt Syndicate sector does not annex ally territory', () => {
  const st = createCampaignState({ seed: 103 });
  st.relations.syndicate = 60;
  st.credits = 2000;
  assert(diplomacyAction(st, 'syndicate', 'alliance').ok);
  const mothFleet = st.fleets.find((f) => f.admiralId === 'moth');
  const res = moveFleet(st, mothFleet.id, 'dust_nebula');
  assert.equal(res.captured, false, 'Allied Syndicate sector must not be captured by Eden');
  assert.equal(st.sectors.dust_nebula.owner, 'syndicate');
});

// Bug 4: importSaveJson accepts tampered/malformed saves (array sectors/officers, negative turn, own __proto__)
check('REGRESSION BUG-4: importSaveJson rejects prototype-polluting __proto__ keys and malformed state shapes', () => {
  assert(!importSaveJson(JSON.stringify({ v: 1, cal: {}, fields: [] })).ok);
  const protoPayload = '{"version":1,"game":"earthlight-galactic-chronicles","state":{"turn":5,"sectors":{"eden_prime":{"id":"eden_prime","owner":"eden"}},"officers":{},"fleets":[],"__proto__":{"pollutedProp":123}}}';
  const rProto = importSaveJson(protoPayload);
  assert(!rProto.ok || !Object.prototype.hasOwnProperty.call(rProto.state, '__proto__'),
    'importSaveJson must reject or strip own __proto__ keys');
  assert(!importSaveJson(JSON.stringify({
    version: 1, game: 'earthlight-galactic-chronicles',
    state: { turn: 1, sectors: [], officers: {}, fleets: [] },
  })).ok, 'importSaveJson must reject array sectors');
  assert(!importSaveJson(JSON.stringify({
    version: 1, game: 'earthlight-galactic-chronicles',
    state: { turn: 1, sectors: {}, officers: [], fleets: [] },
  })).ok, 'importSaveJson must reject array officers');
  assert(!importSaveJson(JSON.stringify({
    version: 1, game: 'earthlight-galactic-chronicles',
    state: { turn: -5, sectors: {}, officers: {}, fleets: [] },
  })).ok, 'importSaveJson must reject negative turn');
});

console.log(`\nfleet-challenger: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
