// Earthlight: Galactic Chronicles — Gate 2 Cold-Start Extra Regression & Adversarial Probes
import assert from 'node:assert/strict';
import {
  applyTacticalResult,
  buildBattleConfigFromCampaign,
  buildShip,
  commissionFlagship,
  createCampaignState,
  createFleet,
  disbandFleet,
  exportSaveJson,
  importSaveJson,
  moveFleet,
  stepTurn,
} from '../js/fleet/campaign_sim.js';
import { FleetBattleSim } from '../js/fleet/battle_sim.js';
import { FORMATIONS } from '../js/fleet/roster.js';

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

// BUG-5: Enemy (Chimera/Syndicate) carriers must NOT inherit Eden's state.pilotTraining
check('REGRESSION BUG-5: Chimera hive_carrier damage does not scale with Eden pilotTraining (0 vs 100)', () => {
  const evalChimeraCarrier = (edenTraining) => {
    const st = createCampaignState({ seed: 1 });
    st.pilotTraining = edenTraining;
    const pf = st.fleets.find((f) => f.admiralId === 'player');
    const mv = moveFleet(st, pf.id, 'titan_gate_fortress');
    const cfg = buildBattleConfigFromCampaign(st, mv.battle.id);
    const sim = new FleetBattleSim(cfg);
    const chiFleet = sim.fleets.find((f) => f.faction === 'chimera');
    const chiCarrier = chiFleet.divisions.find((d) => d.typeId === 'hive_carrier');
    const edenDiv = sim.fleets.find((f) => f.faction === 'eden').divisions[0];
    return sim.computeDamage(chiFleet, chiCarrier, sim.fleets[0], edenDiv, FORMATIONS.spindle).amount;
  };

  const dmgWhenEden0 = evalChimeraCarrier(0);
  const dmgWhenEden100 = evalChimeraCarrier(100);
  assert.equal(
    dmgWhenEden0,
    dmgWhenEden100,
    `Chimera hive_carrier damage changed from ${dmgWhenEden0.toFixed(2)} (Eden training=0) to ${dmgWhenEden100.toFixed(2)} (Eden training=100)`,
  );
});

// BUG-6: Losing a tactical defense of an Eden sector must transfer ownership to the winning faction
check('REGRESSION BUG-6: Chimera victory in Eden-owned sector transfers sector ownership and triggers Eden Prime defeat', () => {
  const st = createCampaignState({ seed: 2 });
  const chiFleet = st.fleets.find((f) => f.faction === 'chimera' && f.admiralId === 'nyx');
  const playerFleet = st.fleets.find((f) => f.admiralId === 'player');
  chiFleet.sectorId = 'lancer_station';

  st.pendingBattles.push({
    id: 'bat_defend_lancer',
    sectorId: 'lancer_station',
    sectorName: 'Lancer Station',
    edenFleetIds: [playerFleet.id],
    enemyFaction: 'chimera',
    enemyFleetIds: [chiFleet.id],
    allyFaction: null,
    allyFleetIds: [],
    isFortress: false,
    fortification: 1.0,
    fortressOwner: null,
  });

  const sim = new FleetBattleSim(buildBattleConfigFromCampaign(st, 'bat_defend_lancer'));
  for (const ef of sim.fleets.filter((f) => f.faction === 'eden')) {
    for (const d of ef.divisions) { d.hp = 0; d.alive = false; }
  }
  sim.step(0.016);
  const res = applyTacticalResult(st, 'bat_defend_lancer', sim.getAftermathSummary());
  assert.equal(res.winner, 'chimera');
  assert.equal(
    st.sectors.lancer_station.owner,
    'chimera',
    `Expected lancer_station owner to become 'chimera' after Eden defeat, got '${st.sectors.lancer_station.owner}'`,
  );
});

// BUG-7: Pending battles must not hold stale/empty fleet references after disbandFleet or stepTurn
check('REGRESSION BUG-7: pendingBattles stays valid across disbandFleet and stepTurn', () => {
  // Case A: Disbanding the sole Eden fleet in a pending battle should clear/invalidate the pending battle (not yield 0 Eden fleets)
  const stA = createCampaignState({ seed: 3 });
  const pfA = stA.fleets.find((f) => f.admiralId === 'player');
  const mvA = moveFleet(stA, pfA.id, 'titan_gate_fortress');
  assert(mvA.battleQueued);
  disbandFleet(stA, pfA.id);
  const stillPendingA = stA.pendingBattles.find((b) => b.id === mvA.battle.id);
  if (stillPendingA) {
    const cfgA = buildBattleConfigFromCampaign(stA, stillPendingA.id);
    assert(cfgA && cfgA.edenFleets.length > 0, 'Pending battle has 0 Eden fleets after disbandFleet');
  }

  // Case B: Stepping turns with an unresolved pending battle must not leave enemyFleetIds pointing to fleets in another sector
  const stB = createCampaignState({ seed: 1 });
  const pfB = stB.fleets.find((f) => f.admiralId === 'player');
  pfB.sectorId = 'titan_gate_fortress';
  stB.sectors.titan_gate_fortress.owner = 'eden';
  const mvB = moveFleet(stB, pfB.id, 'arcadia_approach');
  assert(mvB.battleQueued);
  for (let t = 0; t < 4; t++) {
    stepTurn(stB);
    for (const bat of stB.pendingBattles) {
      for (const eid of bat.enemyFleetIds) {
        const ef = stB.fleets.find((f) => f.id === eid);
        assert(ef && ef.sectorId === bat.sectorId, `Pending battle ${bat.id} at ${bat.sectorId} references enemy fleet ${eid} in ${ef?.sectorId || 'deleted'}`);
      }
    }
  }
});

// BUG-9: 5+ friendly fleets in buildBattleConfigFromCampaign must spawn within arena bounds [70, arena.h - 70]
check('REGRESSION BUG-9: buildBattleConfigFromCampaign spawns 5+ fleets within arena bounds', () => {
  const st = createCampaignState({ seed: 5 });
  st.credits = 50000;
  st.minerals = 50000;
  st.crewPool = 5000;
  assert(buildShip(st, 'eden_prime', 'naga').ok);
  const extra = createFleet(st, 'eden_prime', null, ['naga']).fleet;
  for (const f of st.fleets.filter((fl) => fl.faction === 'eden')) {
    f.sectorId = 'titan_gate_fortress';
  }
  st.pendingBattles.push({
    id: 'bat_5fleets',
    sectorId: 'titan_gate_fortress',
    sectorName: 'Titan Gate Fortress',
    edenFleetIds: st.fleets.filter((fl) => fl.faction === 'eden').map((fl) => fl.id),
    enemyFaction: 'chimera',
    enemyFleetIds: [st.fleets.find((fl) => fl.admiralId === 'kraven').id],
    allyFaction: null,
    allyFleetIds: [],
    isFortress: true,
    fortification: 1.45,
    fortressOwner: 'chimera',
  });
  const cfg = buildBattleConfigFromCampaign(st, 'bat_5fleets');
  for (const ef of cfg.edenFleets) {
    assert(
      ef.y >= 70 && ef.y <= cfg.arena.h - 70,
      `Fleet ${ef.callsign} spawned out of arena bounds at y=${ef.y} (arena.h=${cfg.arena.h})`,
    );
  }
});

// BUG-10: hydroponic_convoys +15 supplyBonus should apply when food is short
check('REGRESSION BUG-10: hydroponic_convoys grants +15 supply resilience during food shortage', () => {
  const mkShortage = (unlocked) => {
    const st = createCampaignState({ seed: 20 });
    st.food = 0;
    for (const s of Object.values(st.sectors)) if (s.owner === 'eden') s.agriYield = 1;
    if (unlocked) st.research.unlocked.push('hydroponic_convoys');
    stepTurn(st);
    return st.supplyStock;
  };
  const baseSupply = mkShortage(false);
  const techSupply = mkShortage(true);
  assert(
    techSupply >= baseSupply + 15,
    `Expected hydroponic_convoys (+15 supplyBonus) to raise shortage supplyStock (${techSupply}) by >=15 over baseline (${baseSupply})`,
  );
});

// BUG-11: Unique flagship max-1 enforcement survives save/load roundtrip
check('REGRESSION BUG-11: unique flagship max-1 invariant holds across save/load', () => {
  const st = createCampaignState({ seed: 33 });
  assert.equal(commissionFlagship(st, 'retired_general', 'reserve').ok, true);
  const loaded = importSaveJson(exportSaveJson(st));
  assert.equal(loaded.ok, true);
  assert.equal(commissionFlagship(loaded.state, 'retired_general', 'reserve').ok, false);
  assert.equal(commissionFlagship(loaded.state, 'player', 'reserve').ok, false);
});

console.log(`\nfleet-challenger-extra: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
