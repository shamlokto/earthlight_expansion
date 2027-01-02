// Earthlight: Galactic Chronicles — Headless Black-Box Tactical Combat Acceptance Suite
// Pure Node ESM (zero DOM, zero ROM). Run: node tests/fleet-combat.mjs
import assert from 'node:assert/strict';
import {
  ACE_PROFILES,
  FORMATIONS,
  FORMATION_ORDER,
  SCENARIOS,
  SHIP_TYPES,
  computeCarrierCapability,
  makeAdmirals,
} from '../js/fleet/roster.js';
import { FleetBattleSim, computeDivisionAirWingStrength } from '../js/fleet/battle_sim.js';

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

function withSeededRandom(seed, fn) {
  const orig = Math.random;
  let s = seed >>> 0 || 1;
  Math.random = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
}

function measureDamageDealt(edenFleetSpec, seconds = 10, unlockedTechs = []) {
  return withSeededRandom(4242, () => {
    const sim = new FleetBattleSim({
      arena: { w: 2000, h: 1200 },
      enemyFaction: 'chimera',
      isFortress: true,
      fortification: 1.0,
      fortressOwner: 'chimera',
      unlockedTechs,
      pilotTraining: edenFleetSpec.pilotTraining ?? 42,
      edenFleets: [
        {
          ...edenFleetSpec,
          x: 1380,
          y: 600,
          yaw: 0,
          formation: edenFleetSpec.formation || 'line',
        },
      ],
      enemyFleets: [],
    });

    // Place Eden fleet well inside weapon range of stationary Titan Gate Bastion (at 1570, 600)
    const bastion = sim.fleets.find((f) => f.isFortressGarrison).divisions[0];
    bastion.maxHp = 200000;
    bastion.hp = 200000;
    bastion.maxShield = 0;
    bastion.shield = 0;
    bastion.cd = 9999; // keep Eden alive so we measure pure Eden damage output

    const startHp = bastion.hp;
    const steps = Math.round(seconds * 30);
    for (let i = 0; i < steps; i++) {
      sim.step(1 / 30);
    }
    return startHp - bastion.hp;
  });
}

// 1. All 4 SCENARIOS run headless with zero DOM & produce valid aftermath
test('FleetBattleSim runs headless across all 4 SCENARIOS with zero DOM', () => {
  assert.equal(globalThis.window, undefined);
  assert.equal(globalThis.document, undefined);
  assert.deepEqual(
    SCENARIOS.map((s) => s.id),
    ['corridor', 'wolfpack', 'apex', 'retired_general_test'],
  );

  for (const sc of SCENARIOS) {
    const sim = withSeededRandom(1001, () => {
      const s = new FleetBattleSim(sc, 'female');
      for (let i = 0; i < 1800 && !s.ended; i++) {
        if (i % 150 === 60) {
          for (const ef of s.fleets.filter((f) => f.faction === 'eden' && s.fleetAlive(f))) {
            s.triggerSkill(ef.id);
          }
        }
        s.step(1 / 30);
      }
      return s;
    });

    assert.ok(sim.time > 0);
    for (const f of sim.fleets) {
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y), `${sc.id} finite coords`);
      assert.ok(Number.isFinite(f.morale) && Number.isFinite(f.supply), `${sc.id} finite morale/supply`);
    }
    const summary = sim.getAftermathSummary();
    assert.ok(summary && typeof summary.duration === 'number');
    assert.ok(summary.edenStartShips > 0 && summary.enemyStartShips > 0);
    assert.ok(Array.isArray(summary.fleetResults) && summary.fleetResults.length >= sc.edenFleets.length);
  }
});

// 2. Syndicate Enemy/Ally Factions & Fortress Bastion + Resonance Lances
test('FleetBattleSim supports Syndicate enemy/ally factions, isFortress bastion aura & resonance_lances', () => {
  // Syndicate as enemy
  const synSim = withSeededRandom(2001, () => new FleetBattleSim({
    arena: { w: 2000, h: 1200 },
    enemyFaction: 'syndicate',
    edenFleets: [
      { admiral: 'player', x: 700, y: 600, yaw: 0, formation: 'crescent', divs: ['asura_kai', 'azoras_kai', 'hyperion_kai'] },
    ],
    enemyFleets: [
      { admiral: 'drex', faction: 'syndicate', x: 1050, y: 600, yaw: Math.PI, formation: 'echelon', divs: ['corsair_cruiser', 'corsair_carrier'] },
    ],
  }));
  for (let i = 0; i < 2400 && !synSim.ended; i++) synSim.step(1 / 30);
  assert.equal(synSim.ended, true, 'syndicate battle should conclude');
  assert.ok(['eden', 'syndicate'].includes(synSim.winner));
  assert.equal(synSim.getAftermathSummary().enemyFaction, 'syndicate');

  // Syndicate as ally + Chimera Fortress Bastion
  const fortSim = new FleetBattleSim({
    arena: { w: 2200, h: 1360 },
    enemyFaction: 'chimera',
    allyFaction: 'syndicate',
    isFortress: true,
    fortification: 1.45,
    fortressOwner: 'chimera',
    edenFleets: [
      { admiral: 'player', x: 1400, y: 680, yaw: 0, formation: 'line', divs: ['azoras_kai'] },
    ],
    allyFleets: [
      { admiral: 'moraine', x: 1400, y: 800, yaw: 0, formation: 'crescent', divs: ['syndicate_dreadnought'] },
    ],
    enemyFleets: [
      { admiral: 'kraven', x: 1650, y: 680, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] },
    ],
  });

  const edenF = fortSim.fleets.find((f) => f.faction === 'eden');
  const synAllyF = fortSim.fleets.find((f) => f.faction === 'syndicate');
  const chiF = fortSim.fleets.find((f) => f.faction === 'chimera' && !f.isFortressGarrison);
  const bastionF = fortSim.fleets.find((f) => f.isFortressGarrison);

  assert.ok(bastionF, 'fortress_bastion garrison must spawn');
  const bastionDiv = bastionF.divisions[0];
  assert.equal(bastionDiv.spec.isFortressEntity, true);
  assert.equal(bastionDiv.spec.speed, 0);
  assert.equal(fortSim.isHostile(edenF, synAllyF), false, 'allied syndicate is non-hostile');
  assert.equal(fortSim.isHostile(synAllyF, chiF), true, 'allied syndicate is hostile to chimera');
  assert.equal(fortSim.isFortressAuraActive('chimera'), true);

  // Fortress aura reduces damage on Chimera mobile fleet by 1/1.45 while bastion lives
  const dmgWithAura = fortSim.computeDamage(edenF, edenF.divisions[0], chiF, chiF.divisions[0], FORMATIONS.line).amount;
  bastionDiv.alive = false;
  bastionDiv.hp = 0;
  assert.equal(fortSim.isFortressAuraActive('chimera'), false);
  const dmgNoAura = fortSim.computeDamage(edenF, edenF.divisions[0], chiF, chiF.divisions[0], FORMATIONS.line).amount;
  assert.ok(Math.abs((dmgNoAura / dmgWithAura) - 1.45) < 0.02, `expected 1.45x fortress aura ratio, got ${dmgNoAura / dmgWithAura}`);

  // resonance_lances grants +25% damage vs Chimera & fortress_bastion
  const fortSimTech = new FleetBattleSim({
    arena: { w: 2200, h: 1360 },
    enemyFaction: 'chimera',
    isFortress: true,
    fortification: 1.45,
    fortressOwner: 'chimera',
    unlockedTechs: ['resonance_lances'],
    edenFleets: [{ admiral: 'player', x: 1400, y: 680, yaw: 0, formation: 'line', divs: ['azoras_kai'] }],
    enemyFleets: [{ admiral: 'kraven', x: 1650, y: 680, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] }],
  });
  const e2 = fortSimTech.fleets.find((f) => f.faction === 'eden');
  const c2 = fortSimTech.fleets.find((f) => f.faction === 'chimera' && !f.isFortressGarrison);
  const dmgResonance = fortSimTech.computeDamage(e2, e2.divisions[0], c2, c2.divisions[0], FORMATIONS.line).amount;
  assert.ok(Math.abs((dmgResonance / dmgWithAura) - 1.25) < 0.02, `expected 1.25x resonance_lances bonus, got ${dmgResonance / dmgWithAura}`);

  assert.equal(fortSim.getAftermathSummary().fortressDestroyed, true);
});

// 3. Carrier Air Wing Pilot Scaling (Curve + Actual Battle Output + Hephaestus/Destroyer Exemption)
test('Carrier Air Wing scaling: AI ~0.50, untrained 0.30, trained >=2.00, battle damage & non-carrier exemption', () => {
  assert.equal(computeCarrierCapability({ pilotMode: 'ai', trainingLevel: 0 }), 0.50);
  assert.equal(computeCarrierCapability({ pilotMode: 'ai', trainingLevel: 100 }), 0.50);
  assert.equal(computeCarrierCapability({ pilotMode: 'human', trainingLevel: 0 }), 0.30);
  assert.equal(computeCarrierCapability({ pilotMode: 'human', trainingLevel: 100 }), 2.20);
  assert.equal(computeCarrierCapability({ pilotMode: 'human', trainingLevel: 100, aceBonus: 0.25 }), 2.75);
  assert.ok(computeCarrierCapability({ pilotMode: 'human', trainingLevel: 100 }) >= 2.00);

  // Actual FleetBattleSim battle damage output for selene_kai carrier
  const dmgUntrained = measureDamageDealt({
    admiral: 'corran',
    divs: [{ typeId: 'selene_kai', pilotMode: 'human', trainingLevel: 0 }],
  }, 12);
  const dmgAi = measureDamageDealt({
    admiral: 'corran',
    divs: [{ typeId: 'selene_kai', pilotMode: 'ai', trainingLevel: 0 }],
  }, 12);
  const dmgTrained = measureDamageDealt({
    admiral: 'corran',
    divs: [{ typeId: 'selene_kai', pilotMode: 'human', trainingLevel: 100 }],
  }, 12);
  const dmgTrainedMothAce = measureDamageDealt({
    admiral: 'corran',
    divs: [{ typeId: 'selene_kai', pilotMode: 'human', trainingLevel: 100, equippedAceId: 'moth' }],
  }, 12);

  assert.ok(dmgUntrained > 0 && dmgAi > dmgUntrained * 1.4, `AI (${dmgAi}) must outperform untrained (${dmgUntrained})`);
  assert.ok(dmgTrained > dmgAi * 3.5, `Trained (${dmgTrained}) must massively outperform AI (${dmgAi})`);
  assert.ok(dmgTrained / dmgUntrained >= 6.0, `Trained/Untrained ratio expected >=6x, got ${(dmgTrained / dmgUntrained).toFixed(2)}`);
  assert.ok(dmgTrainedMothAce > dmgTrained * 1.2, `Moth Ace (${dmgTrainedMothAce}) boosts trained carrier (${dmgTrained})`);

  // Hephaestus repairRate / supplyRate are NOT penalized by computeCarrierCapability
  const runHephaestus = (pilotMode, trainingLevel) => withSeededRandom(3003, () => {
    const sim = new FleetBattleSim({
      arena: { w: 2000, h: 1200 },
      edenFleets: [
        {
          admiral: 'corran', x: 500, y: 600, yaw: 0, formation: 'ring',
          supply: 40,
          divs: [
            { typeId: 'hephaestus', pilotMode, trainingLevel },
            { typeId: 'azoras', hp: 120, maxHp: 420 },
          ],
        },
      ],
      enemyFleets: [
        { admiral: 'kraven', x: 1850, y: 600, yaw: Math.PI, formation: 'ring', divs: ['acid_leviathan'] },
      ],
    });
    for (let i = 0; i < 150; i++) sim.step(1 / 30);
    const f = sim.fleets.find((fl) => fl.faction === 'eden');
    return { azorasHp: f.divisions[1].hp, supply: f.supply };
  });

  const h0 = runHephaestus('human', 0);
  const h100 = runHephaestus('human', 100);
  const hAi = runHephaestus('ai', 0);
  assert.ok(h0.azorasHp > 120, 'Hephaestus repairs damaged ally');
  assert.ok(Math.abs(h0.azorasHp - h100.azorasHp) < 0.001, 'Hephaestus repair must NOT scale with pilot training');
  assert.ok(Math.abs(h0.supply - hAi.supply) < 0.001, 'Hephaestus supply must NOT be penalized by AI pilot mode');

  // Standalone destroyers & battleships are NOT penalized by computeCarrierCapability
  const makeStandaloneDmg = (typeId, pilotMode, trainingLevel) => {
    const sim = new FleetBattleSim({
      arena: { w: 2000, h: 1200 },
      edenFleets: [{ admiral: 'corran', x: 500, y: 600, yaw: 0, formation: 'line', divs: [{ typeId, pilotMode, trainingLevel }] }],
      enemyFleets: [{ admiral: 'kraven', x: 650, y: 600, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] }],
    });
    const ef = sim.fleets[0], cf = sim.fleets[1];
    return sim.computeDamage(ef, ef.divisions[0], cf, cf.divisions[0], FORMATIONS.line).amount;
  };
  assert.equal(makeStandaloneDmg('naga', 'human', 0), makeStandaloneDmg('naga', 'human', 100));
  assert.equal(makeStandaloneDmg('azoras', 'ai', 0), makeStandaloneDmg('azoras', 'human', 100));
});

// 4. Moth & Rell Dual-Use: Fighter Ace vs Admiral (Admiral strictly outperforms at trainingLevel = 0, 50, 100)
test('Moth and Rell dual-use: Admiral assignment strictly outperforms single-carrier Fighter Ace across training 0/50/100', () => {
  assert.ok(ACE_PROFILES.moth && ACE_PROFILES.rell);
  const admirals = makeAdmirals('male');
  assert.ok(admirals.moth && admirals.rell);

  const fleetsToTest = [
    { label: 'all-carrier', divs: ['selene_kai', 'selene_kai', 'selene_kai', 'eden_carrier'] },
    { label: 'mixed', divs: ['selene_kai', 'eden_carrier', 'azoras_kai', 'naga', 'mars_kai'] },
  ];

  for (const officerId of ['moth', 'rell']) {
    for (const fleetProfile of fleetsToTest) {
      for (const trainingLevel of [0, 50, 100]) {
        // Configuration A: Officer as Admiral of the fleet
        const asAdmiralSpec = {
          admiral: officerId,
          formation: 'line',
          divs: fleetProfile.divs.map((typeId) => ({ typeId, pilotMode: 'human', trainingLevel })),
        };
        // Configuration B: Captain Corran as Admiral, Officer equipped as Fighter Ace on 1st carrier
        const asAceSpec = {
          admiral: 'corran',
          formation: 'line',
          divs: fleetProfile.divs.map((typeId, idx) => ({
            typeId,
            pilotMode: 'human',
            trainingLevel,
            equippedAceId: idx === 0 ? officerId : null,
          })),
        };

        const dmgAsAdmiral = measureDamageDealt(asAdmiralSpec, 10);
        const dmgAsAce = measureDamageDealt(asAceSpec, 10);

        assert.ok(
          dmgAsAdmiral > dmgAsAce * 1.12,
          `${officerId} on ${fleetProfile.label} (training=${trainingLevel}): Admiral (${dmgAsAdmiral.toFixed(1)}) must outperform Ace (${dmgAsAce.toFixed(1)})`,
        );
      }
    }
  }
});

// 5. 5 Formations, Directional Multipliers (front/flank/rear), Detach/Recall Wings, Q Skills & Aftermath
test('5 formations, directional damage multipliers, detachWing/recallWing, Q skills & aftermath summary', () => {
  assert.equal(FORMATION_ORDER.length, 5);
  for (const fid of FORMATION_ORDER) assert.ok(FORMATIONS[fid]);

  const sim = new FleetBattleSim({
    arena: { w: 2200, h: 1360 },
    edenFleets: [
      { admiral: 'player', x: 500, y: 600, yaw: 0, formation: 'spindle', divs: ['asura_kai', 'selene_kai', 'naga', 'mars_kai'] },
      { admiral: 'sato', x: 350, y: 600, yaw: 0, formation: 'ring', divs: ['hephaestus', { typeId: 'azoras', hp: 180, maxHp: 420 }] },
    ],
    enemyFleets: [
      { admiral: 'kraven', x: 1000, y: 600, yaw: 0, formation: 'line', divs: ['acid_leviathan'] },
    ],
  });

  const pf = sim.fleets[0];
  const sf = sim.fleets[1];
  const ef = sim.fleets[2];

  // Formation transitions
  for (const fid of FORMATION_ORDER) {
    sim.setFormation([pf.id], fid);
    assert.equal(pf.formation, fid);
  }

  // Directional damage multipliers against Line (ef.yaw = 0, facing +X):
  // Attacker at (+200, 0) from defDiv => Front; (0, +200) => Flank; (-200, 0) => Rear
  const defDiv = ef.divisions[0];
  const attDiv = pf.divisions[0];
  defDiv.x = 1000; defDiv.y = 600;
  ef.yaw = 0;

  attDiv.x = 1200; attDiv.y = 600;
  const frontRes = sim.computeDamage(pf, attDiv, ef, defDiv, FORMATIONS[pf.formation]);
  attDiv.x = 1000; attDiv.y = 800;
  const flankRes = sim.computeDamage(pf, attDiv, ef, defDiv, FORMATIONS[pf.formation]);
  attDiv.x = 800; attDiv.y = 600;
  const rearRes = sim.computeDamage(pf, attDiv, ef, defDiv, FORMATIONS[pf.formation]);

  assert.equal(frontRes.arc, 'front');
  assert.equal(flankRes.arc, 'flank');
  assert.equal(rearRes.arc, 'rear');
  assert.ok(rearRes.amount > flankRes.amount && flankRes.amount > frontRes.amount,
    `expected rear (${rearRes.amount}) > flank (${flankRes.amount}) > front (${frontRes.amount})`);

  // Ring formation reduces rear vulnerability vs Line
  ef.formation = 'ring';
  const ringRear = sim.computeDamage(pf, attDiv, ef, defDiv, FORMATIONS[pf.formation]).amount;
  assert.ok(ringRear < rearRes.amount, 'ring formation must mitigate rear damage vs line');

  // Detach & Recall wings
  const origDivCount = pf.divisions.length;
  const wing = sim.detachWing(pf.id);
  assert.ok(wing && wing.isDetached);
  assert.equal(wing.divisions.length, 2, 'naga + mars_kai detached');
  assert.equal(pf.divisions.length, origDivCount - 2);

  const rejoined = sim.recallWing(wing.id);
  assert.equal(rejoined.id, pf.id);
  assert.equal(pf.divisions.length, origDivCount);
  assert.equal(sim.fleets.some((f) => f.id === wing.id), false);

  // Q Skills: Magician's Feint (instant formation shift) & Sato's Harvest Supply Line
  let cutinCount = 0;
  sim.cb.onCutin = () => { cutinCount++; };
  pf.cp = 100;
  assert.equal(sim.triggerSkill(pf.id), true);
  assert.equal(pf.skillId, 'magicians_feint');
  sim.setFormation([pf.id], 'crescent');
  assert.equal(pf.formShiftTimer, 0, "Magician's Feint enables instant formation shift");

  sf.cp = 100;
  sf.supply = 30;
  const damagedAzoras = sf.divisions[1];
  const hpBeforeSkill = damagedAzoras.hp;
  assert.equal(sim.triggerSkill(sf.id), true);
  assert.ok(damagedAzoras.hp > hpBeforeSkill, 'Harvest Supply Line heals allied divisions');
  assert.ok(sf.supply > 30, 'Harvest Supply Line restores supply');
  assert.equal(cutinCount, 2);
  assert.equal(sim.stats.skillsUsed, 2);

  // Retired General's Iron Sovereign's Decree
  const rgSim = new FleetBattleSim(SCENARIOS.find((s) => s.id === 'retired_general_test'));
  const rgFleet = rgSim.fleets.find((f) => f.admiral.id === 'retired_general');
  rgFleet.morale = 40;
  rgFleet.divisions[0].shield = 0;
  rgFleet.cp = 100;
  assert.equal(rgSim.triggerSkill(rgFleet.id), true);
  assert.equal(rgFleet.morale, 100);
  assert.equal(rgFleet.divisions[0].shield, rgFleet.divisions[0].maxShield);

  const summary = sim.getAftermathSummary();
  assert.equal(summary.skillsUsed, 2);
  assert.ok(Array.isArray(summary.fleetResults));
});

// 6. Fleet Doctrine Refits & New Tech Tree Bonuses (battery_coils, shield_caps, hull_plating, aegis_grid_array, flank_thrusters)
test('FleetDoctrineRefits & new Tech Tree nodes scale stats in FleetBattleSim', () => {
  const baseSim = new FleetBattleSim({
    arena: { w: 2000, h: 1200 },
    edenFleets: [{ admiral: 'player', x: 500, y: 600, yaw: 0, formation: 'line', divs: ['azoras_kai'] }],
    enemyFleets: [{ admiral: 'kraven', x: 1400, y: 600, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] }],
  });
  const upgSim = new FleetBattleSim({
    arena: { w: 2000, h: 1200 },
    unlockedTechs: ['aegis_grid_array', 'flank_thrusters'],
    fleetUpgrades: { hull_plating: 2, battery_coils: 3, shield_caps: 2, ion_thrusters: 2 },
    edenFleets: [{ admiral: 'player', x: 500, y: 600, yaw: 0, formation: 'line', divs: ['azoras_kai'] }],
    enemyFleets: [{ admiral: 'kraven', x: 1400, y: 600, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] }],
  });

  const baseE = baseSim.fleets.find((f) => f.faction === 'eden');
  const upgE = upgSim.fleets.find((f) => f.faction === 'eden');
  const baseC = baseSim.fleets.find((f) => f.faction === 'chimera');
  const upgC = upgSim.fleets.find((f) => f.faction === 'chimera');

  assert.ok(upgE.divisions[0].maxHp > baseE.divisions[0].maxHp * 1.22, 'hull_plating Mk2 increases maxHp by ~24%');
  assert.ok(upgE.divisions[0].maxShield > baseE.divisions[0].maxShield * 1.65, 'shield_caps Mk2 + aegis_grid_array boosts shields');

  const baseDmg = baseSim.computeDamage(baseE, baseE.divisions[0], baseC, baseC.divisions[0], FORMATIONS.line).amount;
  const upgDmg = upgSim.computeDamage(upgE, upgE.divisions[0], upgC, upgC.divisions[0], FORMATIONS.line).amount;
  assert.ok(Math.abs(upgDmg / baseDmg - 1.30) < 0.03, `expected 1.30x battery_coils Mk3 dmg, got ${upgDmg / baseDmg}`);

  // Verify flank_thrusters + ion_thrusters Mk2 increases fleet speed
  baseE.moveTarget = { x: 1000, y: 600 };
  upgE.moveTarget = { x: 1000, y: 600 };
  for (let i = 0; i < 60; i++) {
    baseSim.step(1 / 30);
    upgSim.step(1 / 30);
  }
  assert.ok(upgE.x > baseE.x + 12, `expected upgraded fleet faster (${upgE.x.toFixed(1)} vs ${baseE.x.toFixed(1)})`);
});

// 7. Live Carrier Air-Wing Sorties (launch, strike, AA scaling via antiAirBonus, wingPower strength)
test('sim.sorties launch from carriers/flagships, strike targets, scale with wingPower, and take antiAirBonus flak', () => {
  // Wing strength scales monotonically with embarked wing quality & pilot training
  const baseDiv = (wings, trainingLevel = 50, pilotMode = 'human') => ({
    spec: SHIP_TYPES.artemis_kai,
    embarkedWings: wings,
    trainingLevel,
    pilotMode,
  });
  const sLow = computeDivisionAirWingStrength(baseDiv(['mars_kai', 'mars_kai'], 50));
  const sMid = computeDivisionAirWingStrength(baseDiv(['pallas_kai', 'athena_kai'], 50));
  const sHigh = computeDivisionAirWingStrength(baseDiv(['hyperion_kai', 'hyperion_kai'], 50));
  assert.ok(sHigh > sMid && sMid > sLow && sLow > 0, `expected ${sHigh} > ${sMid} > ${sLow}`);
  assert.ok(
    computeDivisionAirWingStrength(baseDiv(['pallas_kai'], 100, 'human'))
    > computeDivisionAirWingStrength(baseDiv(['pallas_kai'], 100, 'ai')) * 3.5,
    'trained human sorties must outclass AI drones',
  );

  // Live sortie launch & strike
  const sortieSim = withSeededRandom(777, () => new FleetBattleSim({
    arena: { w: 2000, h: 1200 },
    edenFleets: [
      {
        admiral: 'moth', x: 600, y: 600, yaw: 0, formation: 'echelon',
        divs: [{ typeId: 'flagship_moth', embarkedWings: ['pallas_kai', 'athena_kai', 'hyperion'] }],
      },
    ],
    enemyFleets: [
      { admiral: 'kraven', x: 1100, y: 600, yaw: Math.PI, formation: 'line', divs: ['acid_leviathan'] },
    ],
  }));
  const targetDiv = sortieSim.fleets[1].divisions[0];
  targetDiv.hp = 50000; targetDiv.maxHp = 50000; targetDiv.cd = 9999; // keep alive to measure sorties
  sortieSim.fleets[0].divisions[0].cd = 9999; // silence flagship main gun; only sorties deal damage

  let maxActive = 0;
  for (let i = 0; i < 300; i++) {
    sortieSim.step(1 / 30);
    if (sortieSim.sorties.length > maxActive) maxActive = sortieSim.sorties.length;
  }
  assert.ok(maxActive >= 2, `expected >=2 active sorties launched, saw max ${maxActive}`);
  assert.ok(targetDiv.hp < 50000, `expected sorties to deal damage to enemy hull, hp=${targetDiv.hp}`);

  // AA fire comparison: Regulus Kai (antiAirBonus: 1.65) kills enemy sorties faster than Hannibal Kai (1.0)
  const testAa = (defenderType) => withSeededRandom(888, () => {
    const sim = new FleetBattleSim({
      arena: { w: 2000, h: 1200 },
      edenFleets: [
        { admiral: 'player', x: 700, y: 600, yaw: 0, formation: 'ring', divs: [defenderType] },
      ],
      enemyFleets: [
        {
          admiral: 'nyx', x: 960, y: 600, yaw: Math.PI, formation: 'ring',
          divs: [{ typeId: 'hive_carrier', embarkedWings: ['dir_talos', 'dir_medusa'] }],
        },
      ],
    });
    sim.fleets[0].divisions[0].cd = 9999; // disable main battery so only AA fires on sorties
    sim.fleets[1].divisions[0].cd = 9999;
    sim.sorties.push({
      id: 'probe_s', faction: 'chimera', ownerFleetId: sim.fleets[1].id, ownerDivId: sim.fleets[1].divisions[0].id,
      wingTypeId: 'dir_talos', x: 820, y: 600, vx: 0, vy: 0, yaw: Math.PI,
      targetFleetId: sim.fleets[0].id, targetId: sim.fleets[0].divisions[0].id,
      hp: 400, maxHp: 400, color: '#ff4868', life: 10, maxLife: 10, phase: 'outbound',
      fireCd: 99, strikesLeft: 2, dmg: 1, weapon: 'bio_beam', range: 150, speed: 0, aaBonus: 1.0,
    });
    sim.fleets[0].divisions[0].aaCd = 0;
    sim.step(1 / 30);
    const probe = sim.sorties.find((s) => s.id === 'probe_s');
    return 400 - (probe ? probe.hp : 0);
  });

  const aaRegulus = testAa('regulus_kai');
  const aaHannibal = testAa('hannibal_kai');
  assert.ok(aaRegulus > aaHannibal * 1.8, `Regulus Kai AA (${aaRegulus.toFixed(1)}) must massively beat Hannibal Kai (${aaHannibal.toFixed(1)})`);
});

// 8. Phase 2: 16 New Combat Tech Bonuses & Generic Pilot (+5%) vs Unique Ace (+22%)
test('Phase 2 combat techs & generic pilot vs unique ace capability gap', () => {
  const mkSim = (unlockedTechs = [], equippedAceId = null) => new FleetBattleSim({
    arena: { w: 2000, h: 1200 },
    unlockedTechs,
    pilotTraining: 60,
    edenFleets: [
      {
        admiral: 'player', x: 700, y: 600, yaw: 0, formation: 'line',
        divs: [{ typeId: 'selene_kai', equippedAceId, embarkedWings: ['pallas_kai', 'athena_kai'] }, 'azoras_kai', 'regulus_kai'],
      },
    ],
    enemyFleets: [
      {
        admiral: 'kraven', x: 960, y: 600, yaw: Math.PI, formation: 'line',
        divs: ['acid_leviathan'],
      },
    ],
  });

  const sBase = mkSim([]);
  const sTech = mkSim([
    'armor_metallurgy', 'broadside_fire_control', 'super_dreadnought_doctrine',
    'point_defense_matrix', 'phase_barrier_harmonics', 'earthlight_resonance_core',
    'catapult_launch_decks', 'ace_combat_telemetry', 'tactical_holo_network',
  ]);
  const eB = sBase.fleets[0], cB = sBase.fleets[1];
  const eT = sTech.fleets[0], cT = sTech.fleets[1];

  assert.ok(eT.divisions[1].maxHp > eB.divisions[1].maxHp * 1.13, 'armor_metallurgy +14% HP');
  assert.ok(eT.divisions[1].maxShield > eB.divisions[1].maxShield * 1.25, 'super_dreadnought + earthlight shields');

  const dBase = sBase.computeDamage(eB, eB.divisions[1], cB, cB.divisions[0], FORMATIONS.line).amount;
  const dTech = sTech.computeDamage(eT, eT.divisions[1], cT, cT.divisions[0], FORMATIONS.line).amount;
  assert.ok(dTech > dBase * 1.32, `expected super_dreadnought + earthlight boost (${dTech.toFixed(1)} vs ${dBase.toFixed(1)})`);

  // Phase barrier reduces incoming beam damage
  const inBase = sBase.computeDamage(cB, cB.divisions[0], eB, eB.divisions[1], FORMATIONS.line).amount;
  const inTech = sTech.computeDamage(cT, cT.divisions[0], eT, eT.divisions[1], FORMATIONS.line).amount;
  assert.ok(inTech < inBase * 0.9, 'phase_barrier_harmonics cuts incoming beam damage');

  // CP gain rate boosted by tactical_holo_network + earthlight_resonance_core
  const cp0B = eB.cp, cp0T = eT.cp;
  sBase.step(0.05); sTech.step(0.05);
  assert.ok((eT.cp - cp0T) > (eB.cp - cp0B) * 1.35, 'CP rate boosted');

  // Generic pilot (+5%) strictly weaker than Unique Ace Sora (+22%)
  const sGen = mkSim([], 'gen_pilot_999');
  const sSora = mkSim([], 'sora');
  assert.ok(
    sSora.fleets[0].divisions[0].airWingStrikePower > sGen.fleets[0].divisions[0].airWingStrikePower * 1.14,
    'Unique Ace Sora must significantly outperform Generic Pilot',
  );
});

console.log(`\nfleet-combat: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
