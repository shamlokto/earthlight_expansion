// Real-time pausable Legend of the Galactic Heroes (LoGH) Multi-Squadron Tactical Fleet Simulation
// Pure simulation module: zero DOM/browser globals and zero ROM dependencies.
import {
  ACE_PROFILES,
  DEFAULT_EMBARKED_WINGS,
  FORMATIONS,
  SHIP_TYPES,
  computeCarrierCapability,
  getRankInfo,
  makeAdmirals,
  resolveAceProfile,
} from './roster.js';

export function computeDivisionAirWingStrength(div, admiral = null, aceMul = 1.0) {
  const st = div?.spec || SHIP_TYPES[div?.typeId];
  if (!st || (st.hangarSlots || 0) <= 0) return 0;
  const wings = Array.isArray(div.embarkedWings) ? div.embarkedWings : [];
  if (wings.length === 0) return 0;
  const ace = resolveAceProfile(div.equippedAceId);
  const cap = computeCarrierCapability({
    pilotMode: div.pilotMode || 'human',
    trainingLevel: div.trainingLevel ?? 42,
    aceBonus: ace ? ace.aceBonus * aceMul : 0,
  });
  const admAce = admiral?.stats?.ace || 80;
  const wingLeadership = 1 + Math.max(0, admAce - 80) * 0.0125;
  const hullPower = st.airWingPower || 1.0;
  let totalWing = 0;
  for (const wid of wings) {
    totalWing += SHIP_TYPES[wid]?.wingPower || 1.0;
  }
  return +(totalWing * hullPower * cap * wingLeadership).toFixed(3);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TACTICAL_HP_SCALE = 2.65;
const TACTICAL_DAMAGE_SCALE = 0.24;
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

let nextId = 1;

export class FleetBattleSim {
  constructor(scenario, playerGender = 'male', callbacks = {}) {
    this.scenario = scenario;
    this.arena = { ...(scenario.arena || { w: 2200, h: 1360 }) };
    this.admirals = {
      ...makeAdmirals(playerGender),
      ...(scenario.extraAdmirals || {}),
    };
    this.cb = callbacks; // { onCutin, onComms, onSfx, onEnd }

    this.enemyFaction = scenario.enemyFaction || 'chimera';
    this.allyFaction = scenario.allyFaction || null;
    this.isFortress = Boolean(scenario.isFortress);
    this.fortification = scenario.fortification || (this.isFortress ? 1.45 : 1.0);
    this.fortressOwner = scenario.fortressOwner || (this.isFortress ? this.enemyFaction : null);
    this.unlockedTechs = new Set(scenario.unlockedTechs || scenario.techs || []);
    this.fleetUpgrades = {
      hull_plating: 0,
      battery_coils: 0,
      shield_caps: 0,
      ion_thrusters: 0,
      ...(scenario.fleetUpgrades || {}),
    };
    this.defaultPilotTraining = scenario.pilotTraining !== undefined ? scenario.pilotTraining : 42;

    this.time = 0;
    this.paused = false;
    this.speed = 1;
    this.ended = false;
    this.winner = null;
    this.aftermath = null;

    this.fleets = [];
    this.sorties = [];
    this.beams = [];
    this.missiles = [];
    this.slashes = [];
    this.explosions = [];
    this.floaters = [];

    this.stats = {
      edenStartShips: 0,
      enemyStartShips: 0,
      flankHits: 0,
      totalPlayerHits: 0,
      skillsUsed: 0,
    };

    for (const f of (scenario.edenFleets || [])) this.spawnFleet(f, 'eden');
    for (const f of (scenario.allyFleets || [])) this.spawnFleet(f, this.allyFaction || 'syndicate');
    for (const f of (scenario.enemyFleets || [])) this.spawnFleet(f, f.faction || this.enemyFaction);

    if (this.isFortress && this.fortressOwner) {
      this.spawnFortressGarrison(this.fortressOwner);
    }

    this.stats.edenStartShips = this.totalShips('eden');
    this.stats.enemyStartShips = this.totalShips(this.enemyFaction);
  }

  spawnFortressGarrison(ownerFaction) {
    const alreadyHasBastion = this.fleets.some(
      (f) => f.faction === ownerFaction && f.divisions.some((d) => d.spec.isFortressEntity),
    );
    if (alreadyHasBastion) return;

    const isWest = ownerFaction === 'eden';
    const fx = isWest ? 430 : this.arena.w - 430;
    const fy = this.arena.h * 0.5;
    const fyaw = isWest ? 0 : Math.PI;
    const admId = ownerFaction === 'eden'
      ? 'player'
      : (ownerFaction === 'syndicate' ? 'moraine' : 'kraven');

    this.spawnFleet({
      admiral: admId,
      callsign: 'Titan Gate Bastion',
      x: fx,
      y: fy,
      yaw: fyaw,
      formation: 'ring',
      isFortressGarrison: true,
      divs: ['fortress_bastion'],
    }, ownerFaction);
  }

  isFriendlyToEden(faction) {
    return faction === 'eden' || (this.allyFaction && faction === this.allyFaction);
  }

  isHostile(f1, f2) {
    if (!f1 || !f2 || f1.faction === f2.faction) return false;
    if (this.isFriendlyToEden(f1.faction) && this.isFriendlyToEden(f2.faction)) return false;
    return true;
  }

  resolveAdmiral(admRef, faction) {
    if (admRef && typeof admRef === 'object' && admRef.stats) return admRef;
    if (admRef && this.admirals[admRef]) return this.admirals[admRef];
    // Fallback generic commander if fleet has vacated admiralId (e.g. after defection)
    return {
      id: 'acting_captain',
      name: faction === 'eden' ? 'Acting Flag Captain' : 'Task Force Commander',
      rank: 'Captain',
      rankId: 'captain',
      maxFleets: 1,
      portrait: faction === 'eden' ? 'proc_cic_male' : 'proc_kraven',
      faction,
      stats: { cmd: 78, tac: 76, log: 75, ace: 72 },
      skill: {
        id: 'tactical_focus',
        name: 'Steady Salvo',
        cost: 95,
        duration: 7,
        quote: 'Hold formation and concentrate fire!',
      },
    };
  }

  spawnFleet(spec, faction) {
    const adm = this.resolveAdmiral(spec.admiral, faction);
    const form = FORMATIONS[spec.formation] || FORMATIONS.spindle;
    const fleet = {
      id: 'fl_' + (nextId++),
      campaignFleetId: spec.campaignFleetId || null,
      parentCampaignFleetId: spec.parentCampaignFleetId || null,
      faction,
      callsign: spec.callsign || `${adm.name} Fleet`,
      admiral: adm,
      x: spec.x,
      y: spec.y,
      yaw: spec.yaw ?? (faction === 'eden' ? 0 : Math.PI),
      targetYaw: spec.yaw ?? (faction === 'eden' ? 0 : Math.PI),
      moveTarget: null,
      attackTargetId: null,
      formation: form.id,
      formShiftTimer: 0,
      morale: spec.morale !== undefined ? clamp(spec.morale, 15, 100) : 100,
      supply: spec.supply !== undefined ? clamp(spec.supply, 10, 100) : 100,
      cp: faction === 'eden' ? 55 : 40,
      skillTimer: 0,
      skillId: null,
      parentId: null,
      isDetached: false,
      isFortressGarrison: Boolean(spec.isFortressGarrison),
      aiTimer: 1.5 + Math.random() * 1.5,
      divisions: [],
    };

    const divList = spec.divs || [];
    divList.forEach((divSpec, idx) => {
      const isObj = divSpec && typeof divSpec === 'object';
      const typeId = isObj ? divSpec.typeId : divSpec;
      const st = SHIP_TYPES[typeId];
      if (!st) return;

      const slot = form.slots[idx % form.slots.length];
      const cos = Math.cos(fleet.yaw), sin = Math.sin(fleet.yaw);
      const wx = fleet.x + slot.x * cos - slot.y * sin;
      const wy = fleet.y + slot.x * sin + slot.y * cos;
      const cmdScale = (adm.stats?.cmd || 85) / 85;
      const isEden = faction === 'eden';
      const hullUpMul = isEden
        ? (1 + 0.12 * (this.fleetUpgrades.hull_plating || 0)) * (this.unlockedTechs.has('armor_metallurgy') ? 1.14 : 1.0)
        : 1.0;
      const shieldUpMul = isEden
        ? (1 + 0.18 * (this.fleetUpgrades.shield_caps || 0))
          * (this.unlockedTechs.has('aegis_grid_array') ? 1.25 : 1.0)
          * (this.unlockedTechs.has('super_dreadnought_doctrine') && (st.class === 'battleship' || st.class === 'flagship') ? 1.10 : 1.0)
          * (this.unlockedTechs.has('earthlight_resonance_core') ? 1.15 : 1.0)
        : 1.0;
      const hasCampaignHp = isObj && typeof divSpec.maxHp === 'number' && divSpec.maxHp > 0;
      const maxHp = hasCampaignHp
        ? Math.round(divSpec.maxHp * TACTICAL_HP_SCALE * (isEden && this.unlockedTechs.has('armor_metallurgy') ? 1.14 : 1.0))
        : Math.round(st.hp * cmdScale * TACTICAL_HP_SCALE * hullUpMul);
      const hp = isObj && divSpec.hp !== undefined
        ? clamp(Math.round(divSpec.hp * (hasCampaignHp ? TACTICAL_HP_SCALE : 1)), 1, maxHp)
        : maxHp;
      const equippedAceId = (isObj && divSpec.equippedAceId) || null;
      const aceProfile = resolveAceProfile(equippedAceId);
      const baseShield = Math.round((st.shield || 0) * TACTICAL_HP_SCALE * shieldUpMul);
      const maxShield = aceProfile && aceProfile.evasionBonus
        ? Math.round(baseShield * (1 + aceProfile.evasionBonus))
        : baseShield;

      const slots = st.hangarSlots || 0;
      const embarkedWings = slots > 0
        ? (isObj && Array.isArray(divSpec.embarkedWings)
          ? divSpec.embarkedWings.filter((w) => SHIP_TYPES[w]?.class === 'fighter').slice(0, slots)
          : (DEFAULT_EMBARKED_WINGS[typeId] || []).slice(0, slots))
        : [];
      const divObj = {
        id: 'dv_' + (nextId++),
        campaignDivId: isObj ? (divSpec.id || null) : null,
        typeId,
        spec: st,
        slotIdx: idx,
        x: wx, y: wy,
        yaw: fleet.yaw,
        hp, maxHp,
        shield: maxShield, maxShield,
        shieldDelay: 0,
        aegisHit: 0,
        cd: Math.random() * st.rof,
        slashCd: 0,
        aaCd: Math.random() * 0.9,
        sortieCd: 0.35 + Math.random() * 1.1,
        alive: true,
        pilotMode: (isObj && divSpec.pilotMode) || 'human',
        trainingLevel: (isObj && divSpec.trainingLevel !== undefined)
          ? divSpec.trainingLevel
          : this.defaultPilotTraining,
        equippedAceId,
        embarkedWings,
        airWingStrikePower: 0,
      };
      divObj.airWingStrikePower = computeDivisionAirWingStrength(divObj, adm, isEden && this.unlockedTechs.has('ace_combat_telemetry') ? 1.30 : 1.0);
      fleet.divisions.push(divObj);
    });

    this.fleets.push(fleet);
    return fleet;
  }

  fleetAlive(f) {
    return f.divisions.some((d) => d.alive);
  }

  fleetShips(f) {
    let n = 0;
    for (const d of f.divisions) {
      if (!d.alive) continue;
      n += Math.max(1, Math.ceil((d.hp / d.maxHp) * d.spec.shipsPerDiv));
    }
    return n;
  }

  fleetHpRatio(f) {
    let hp = 0, max = 0;
    for (const d of f.divisions) { hp += Math.max(0, d.hp); max += d.maxHp; }
    return max > 0 ? hp / max : 0;
  }

  totalShips(faction) {
    const targetFaction = faction === 'enemy' ? this.enemyFaction : faction;
    let n = 0;
    for (const f of this.fleets) if (f.faction === targetFaction) n += this.fleetShips(f);
    return n;
  }

  isFortressAuraActive(faction) {
    if (!this.isFortress || faction !== this.fortressOwner) return false;
    return this.fleets.some(
      (f) => f.faction === this.fortressOwner && f.divisions.some((d) => d.alive && d.spec.isFortressEntity),
    );
  }

  // Player orders
  orderMove(fleetIds, x, y, faceYaw = null) {
    const list = fleetIds
      .map((id) => this.fleets.find((f) => f.id === id))
      .filter((f) => f && f.faction === 'eden' && this.fleetAlive(f) && !f.isFortressGarrison);
    const n = list.length;
    list.forEach((f, i) => {
      const offY = n > 1 ? (i - (n - 1) / 2) * 115 : 0;
      f.moveTarget = {
        x: clamp(x, 80, this.arena.w - 80),
        y: clamp(y + offY, 80, this.arena.h - 80),
      };
      f.attackTargetId = null;
      if (faceYaw !== null) f.targetYaw = faceYaw;
    });
  }

  orderAttack(fleetIds, targetFleetId) {
    const target = this.fleets.find((f) => f.id === targetFleetId);
    if (!target || !this.fleetAlive(target)) return;
    for (const id of fleetIds) {
      const f = this.fleets.find((fl) => fl.id === id);
      if (f && f.faction === 'eden' && this.fleetAlive(f) && this.isHostile(f, target)) {
        f.attackTargetId = targetFleetId;
        f.moveTarget = null;
      }
    }
  }

  setFormation(fleetIds, formId) {
    if (!FORMATIONS[formId]) return;
    for (const id of fleetIds) {
      const f = this.fleets.find((fl) => fl.id === id);
      if (!f || f.faction !== 'eden' || !this.fleetAlive(f) || f.formation === formId) continue;
      f.formation = formId;
      // Player ("Magician's Feint") shifts instantaneously when skill is active, else brief transition
      f.formShiftTimer = (f.skillTimer > 0 && f.skillId === 'magicians_feint') ? 0 : 1.8;
    }
  }

  detachWing(fleetId) {
    const parent = this.fleets.find((f) => f.id === fleetId);
    if (!parent || parent.faction !== 'eden' || parent.isDetached || !this.fleetAlive(parent)) return null;
    const det = parent.divisions.filter((d) => d.alive && d.spec.detachable);
    const keep = parent.divisions.filter((d) => !d.alive || !d.spec.detachable);
    if (det.length === 0 || keep.filter((d) => d.alive).length === 0) return null;

    parent.divisions = keep;
    parent.divisions.forEach((d, i) => { d.slotIdx = i; });

    const cx = det.reduce((s, d) => s + d.x, 0) / det.length;
    const cy = det.reduce((s, d) => s + d.y, 0) / det.length;

    const wing = {
      id: 'fl_' + (nextId++),
      campaignFleetId: null,
      parentCampaignFleetId: parent.campaignFleetId || null,
      faction: 'eden',
      callsign: `${parent.admiral.name.split(' ').pop()} Strike Wing`,
      admiral: parent.admiral,
      x: cx, y: cy,
      yaw: parent.yaw,
      targetYaw: parent.yaw,
      moveTarget: {
        x: clamp(cx + Math.cos(parent.yaw) * 140, 80, this.arena.w - 80),
        y: clamp(cy + Math.sin(parent.yaw) * 140, 80, this.arena.h - 80),
      },
      attackTargetId: null,
      formation: 'echelon',
      formShiftTimer: 0.4,
      morale: parent.morale,
      supply: parent.supply,
      cp: Math.min(parent.cp, 50),
      skillTimer: 0,
      skillId: null,
      parentId: parent.id,
      isDetached: true,
      isFortressGarrison: false,
      aiTimer: 2,
      divisions: det.map((d, i) => ({ ...d, slotIdx: i })),
    };
    this.fleets.push(wing);
    this.cb.onComms?.(parent.admiral, 'Strike & Destroyer wing detached! Flank their formation!');
    return wing;
  }

  recallWing(wingId) {
    const wing = this.fleets.find((f) => f.id === wingId);
    if (!wing || !wing.isDetached) return null;
    const parent = this.fleets.find((f) => f.id === wing.parentId && this.fleetAlive(f));
    if (!parent) return null;
    for (const d of wing.divisions) {
      if (d.alive) {
        d.slotIdx = parent.divisions.length;
        parent.divisions.push(d);
      }
    }
    this.fleets = this.fleets.filter((f) => f.id !== wing.id);
    this.cb.onComms?.(parent.admiral, 'Strike wing docked back into main formation.');
    return parent;
  }

  triggerSkill(fleetId) {
    const f = this.fleets.find((fl) => fl.id === fleetId);
    if (!f || !this.fleetAlive(f)) return false;
    const sk = f.admiral.skill;
    if (!sk || f.cp < sk.cost) return false;

    f.cp -= sk.cost;
    f.skillTimer = sk.duration;
    f.skillId = sk.id;
    f.morale = Math.min(100, f.morale + 18);
    if (f.faction === 'eden') this.stats.skillsUsed++;

    // Immediate effects
    if (sk.id === 'harvest_supply') {
      for (const ally of this.fleets) {
        if (ally.faction !== f.faction || !this.fleetAlive(ally)) continue;
        if (dist(f.x, f.y, ally.x, ally.y) < 620) {
          ally.supply = Math.min(100, ally.supply + 45);
          ally.morale = Math.min(100, ally.morale + 22);
          for (const d of ally.divisions) {
            if (!d.alive) continue;
            d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.25);
            d.shield = d.maxShield;
          }
          this.addFloater(ally.x, ally.y - 36, '+RESUPPLY & REPAIR', '#64f5a8');
        }
      }
    } else if (sk.id === 'magicians_feint') {
      f.formShiftTimer = 0;
      this.addFloater(f.x, f.y - 36, "MAGICIAN'S FEINT!", '#f5cc6c');
    } else if (sk.id === 'iron_sovereigns_decree') {
      f.morale = 100;
      for (const ally of this.fleets) {
        if (ally.faction !== f.faction || !this.fleetAlive(ally)) continue;
        ally.morale = 100;
        for (const d of ally.divisions) {
          if (d.alive) d.shield = d.maxShield;
        }
      }
      this.addFloater(f.x, f.y - 36, "IRON SOVEREIGN'S DECREE!", '#f5cc6c');
    } else if (sk.id === 'bionova_convergence') {
      const target = this.closestEnemy(f);
      if (target) {
        this.beams.push({
          x1: f.x, y1: f.y, x2: target.x, y2: target.y,
          color: '#ff4896', width: 9, life: 0.55, maxLife: 0.55, heavy: true,
        });
        this.explosions.push({ x: target.x, y: target.y, r: 10, maxR: 95, color: '#ff4896', life: 0.65, maxLife: 0.65 });
      }
    }

    this.cb.onCutin?.(f.admiral, sk, this.isHostile(f, { faction: 'eden' }));
    this.cb.onSfx?.('skill');
    return true;
  }

  addFloater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, life: 1.35, maxLife: 1.35 });
  }

  closestEnemy(fleet) {
    let best = null, bestD = Infinity;
    for (const other of this.fleets) {
      if (!this.isHostile(fleet, other) || !this.fleetAlive(other)) continue;
      const d = dist(fleet.x, fleet.y, other.x, other.y);
      if (d < bestD) { bestD = d; best = other; }
    }
    return best;
  }

  step(rawDt) {
    if (this.paused || this.ended) return;
    const dt = Math.min(rawDt, 0.05) * this.speed;
    this.time += dt;

    // 1. Update fleets (AI, movement, formation slots, supply/repair, CP)
    for (const f of this.fleets) {
      if (!this.fleetAlive(f)) continue;
      if (f.formShiftTimer > 0) f.formShiftTimer = Math.max(0, f.formShiftTimer - dt);
      if (f.skillTimer > 0) {
        f.skillTimer = Math.max(0, f.skillTimer - dt);
        if (f.skillId === 'iron_sovereigns_decree') f.morale = 100;
        if (f.skillTimer === 0) f.skillId = null;
      }

      // Passive CP gain scaled by Admiral Tactics/Command & Holo Network / Earthlight Core
      const cpTechMul = f.faction === 'eden'
        ? (1 + (this.unlockedTechs.has('tactical_holo_network') ? 0.20 : 0) + (this.unlockedTechs.has('earthlight_resonance_core') ? 0.20 : 0))
        : 1.0;
      f.cp = Math.min(100, f.cp + dt * (1.25 + ((f.admiral.stats?.tac || 75) - 75) * 0.04) * cpTechMul);

      // Supply burn & Sato/Hephaestus field logistics
      const form = FORMATIONS[f.formation];
      const burn = f.formation === 'ring' ? 0.09 : 0.20;
      if (!f.isFortressGarrison) {
        f.supply = Math.max(0, f.supply - dt * burn);
      }
      if (f.supply < 20 && f.skillId !== 'iron_sovereigns_decree') {
        f.morale = Math.max(15, f.morale - dt * 0.8);
      }

      // Hephaestus aura repairs & resupplies nearby friendly fleets (NEVER scaled by computeCarrierCapability)
      const hephTechMul = (f.faction === 'eden' && this.unlockedTechs.has('hephaestus_automation')) ? 1.30 : 1.0;
      let repairPower = 0, supplyPower = 0;
      for (const d of f.divisions) {
        if (d.alive && d.spec.repairRate) {
          repairPower += d.spec.repairRate * (f.admiral.id === 'sato' ? 1.65 : 1.0) * hephTechMul;
          supplyPower += d.spec.supplyRate * (f.admiral.id === 'sato' ? 1.80 : 1.0) * hephTechMul;
        }
      }
      if (repairPower > 0) {
        for (const ally of this.fleets) {
          if (ally.faction !== f.faction || !this.fleetAlive(ally)) continue;
          if (dist(f.x, f.y, ally.x, ally.y) < 420) {
            ally.supply = Math.min(100, ally.supply + supplyPower * dt * 0.18);
            for (const d of ally.divisions) {
              if (d.alive && d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + repairPower * dt * 0.055);
            }
          }
        }
      }

      // Non-player AI (enemies + optional allied NPCs)
      if (f.faction !== 'eden' && !f.isFortressGarrison) this.updateEnemyAI(f, dt);

      // Stationary fortress garrison does not translate
      if (!f.isFortressGarrison) {
        const aliveDivs = f.divisions.filter((d) => d.alive);
        const avgSpeed = aliveDivs.reduce((s, d) => {
          const ace = d.equippedAceId ? ACE_PROFILES[d.equippedAceId] : null;
          return s + d.spec.speed * (1 + (ace?.speedBonus || 0));
        }, 0) / Math.max(1, aliveDivs.length);

        let spdMul = form.speedMul;
        if (f.admiral.id === 'moth') spdMul *= 1.15;
        if (f.skillTimer > 0 && (f.skillId === 'gale_spearhead' || f.skillId === 'valkyrie_wolfpack' || f.skillId === 'brood_surge')) {
          spdMul *= 1.38;
        }
        const moraleMul = 0.6 + 0.4 * (f.morale / 100);
        const thrusterMul = f.faction === 'eden'
          ? (1 + 0.10 * (this.fleetUpgrades.ion_thrusters || 0)) * (this.unlockedTechs.has('flank_thrusters') ? 1.14 : 1.0)
          : 1.0;
        const turnTechMul = f.faction === 'eden' && this.unlockedTechs.has('tactical_holo_network') ? 1.12 : 1.0;
        const speed = avgSpeed * spdMul * moraleMul * thrusterMul;
        const turnRate = 1.15 * form.turnMul * ((f.admiral.stats?.tac || 80) / 85) * thrusterMul * turnTechMul;

        let goal = f.moveTarget;
        if (f.attackTargetId) {
          const tgt = this.fleets.find((fl) => fl.id === f.attackTargetId && this.fleetAlive(fl));
          if (!tgt) f.attackTargetId = null;
          else {
            const d = dist(f.x, f.y, tgt.x, tgt.y);
            const ang = Math.atan2(tgt.y - f.y, tgt.x - f.x);
            f.targetYaw = ang;
            if (d > 215) goal = { x: tgt.x - Math.cos(ang) * 195, y: tgt.y - Math.sin(ang) * 195 };
            else goal = null;
          }
        }

        if (goal) {
          const dx = goal.x - f.x, dy = goal.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d < 14) {
            if (f.moveTarget) f.moveTarget = null;
          } else {
            const desired = Math.atan2(dy, dx);
            const diff = wrapAngle(desired - f.yaw);
            f.yaw = wrapAngle(f.yaw + clamp(diff, -turnRate * dt, turnRate * dt));
            const stepDist = Math.min(d, speed * dt);
            f.x = clamp(f.x + Math.cos(f.yaw) * stepDist, 70, this.arena.w - 70);
            f.y = clamp(f.y + Math.sin(f.yaw) * stepDist, 70, this.arena.h - 70);
          }
        } else {
          let wantYaw = f.targetYaw;
          const near = this.closestEnemy(f);
          if (near && dist(f.x, f.y, near.x, near.y) < 380 && !f.moveTarget) {
            wantYaw = Math.atan2(near.y - f.y, near.x - f.x);
          }
          const diff = wrapAngle(wantYaw - f.yaw);
          f.yaw = wrapAngle(f.yaw + clamp(diff, -turnRate * dt, turnRate * dt));
        }

        // Soft separation between fleets
        for (const other of this.fleets) {
          if (other.id === f.id || !this.fleetAlive(other) || other.isFortressGarrison) continue;
          const d = dist(f.x, f.y, other.x, other.y);
          if (d > 1 && d < 110) {
            const push = (110 - d) * 0.45 * dt;
            f.x = clamp(f.x + ((f.x - other.x) / d) * push, 70, this.arena.w - 70);
            f.y = clamp(f.y + ((f.y - other.y) / d) * push, 70, this.arena.h - 70);
          }
        }
      }

      // Interpolate division positions into formation slots + Aegis shield regen
      const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw);
      const slotLerp = clamp(dt * (f.formShiftTimer > 0 ? 4.2 : 6.0), 0, 1);
      for (const d of f.divisions) {
        if (!d.alive) continue;
        if (!d.spec.isFortressEntity) {
          const slot = form.slots[d.slotIdx % form.slots.length];
          const tx = f.x + slot.x * cos - slot.y * sin;
          const ty = f.y + slot.x * sin + slot.y * cos;
          d.x += (tx - d.x) * slotLerp;
          d.y += (ty - d.y) * slotLerp;
          d.yaw = wrapAngle(d.yaw + clamp(wrapAngle(f.yaw - d.yaw), -3.5 * dt, 3.5 * dt));
        }

        if (d.aegisHit > 0) d.aegisHit = Math.max(0, d.aegisHit - dt * 2.8);
        if (d.shieldDelay > 0) d.shieldDelay = Math.max(0, d.shieldDelay - dt);
        else if (d.maxShield > 0 && d.shield < d.maxShield) {
          const regenMul = f.faction === 'eden'
            ? (this.unlockedTechs.has('aegis_grid_array') ? 1.25 : 1.0) * (this.unlockedTechs.has('phase_barrier_harmonics') ? 1.30 : 1.0)
            : 1.0;
          d.shield = Math.min(d.maxShield, d.shield + (d.spec.aegis ? 12 : 4.5) * regenMul * dt);
        }
      }
    }

    // 2. Combat firing & live carrier air-wing sorties
    this.updateCombat(dt);
    this.updateSorties(dt);

    // 3. Update projectiles & VFX
    this.updateEffects(dt);

    // 4. Victory / Defeat check
    const edenAlive = this.fleets.some((f) => f.faction === 'eden' && this.fleetAlive(f));
    const enemyAlive = this.fleets.some((f) => f.faction === this.enemyFaction && this.fleetAlive(f));
    if (!edenAlive || !enemyAlive) {
      this.ended = true;
      this.winner = edenAlive ? 'eden' : this.enemyFaction;
      this.aftermath = this.getAftermathSummary();
      this.cb.onEnd?.(this.winner, this.aftermath);
    }
  }

  updateEnemyAI(f, dt) {
    f.aiTimer -= dt;
    if (f.aiTimer > 0) return;
    f.aiTimer = 1.6 + Math.random() * 1.2;

    const target = this.closestEnemy(f);
    if (!target) return;
    const d = dist(f.x, f.y, target.x, target.y);

    if (f.admiral.skill && f.cp >= f.admiral.skill.cost && d < 360) {
      this.triggerSkill(f.id);
    }

    if (this.fleetHpRatio(f) < 0.38) {
      f.formation = 'ring';
    } else if ((f.admiral.id === 'nyx' || f.admiral.id === 'drex') && d > 220) {
      f.formation = 'echelon';
      const flankAng = target.yaw + Math.PI * 0.55;
      f.attackTargetId = null;
      f.moveTarget = {
        x: clamp(target.x + Math.cos(flankAng) * 200, 100, this.arena.w - 100),
        y: clamp(target.y + Math.sin(flankAng) * 200, 100, this.arena.h - 100),
      };
      return;
    } else if (f.admiral.id === 'vespera' || f.admiral.id === 'moraine') {
      f.formation = d > 280 ? 'spindle' : 'crescent';
    } else {
      f.formation = d > 260 ? 'spindle' : 'line';
    }
    f.attackTargetId = target.id;
    f.moveTarget = null;
  }

  updateCombat(dt) {
    for (const f of this.fleets) {
      if (!this.fleetAlive(f)) continue;
      const form = FORMATIONS[f.formation];

      let targetFleet = f.attackTargetId
        ? this.fleets.find((fl) => fl.id === f.attackTargetId && this.fleetAlive(fl) && this.isHostile(f, fl))
        : null;
      if (!targetFleet || dist(f.x, f.y, targetFleet.x, targetFleet.y) > 440) {
        targetFleet = this.closestEnemy(f);
      }
      if (!targetFleet) continue;

      const enemyDivs = targetFleet.divisions.filter((d) => d.alive);
      if (enemyDivs.length === 0) continue;

      for (const div of f.divisions) {
        if (!div.alive) continue;
        div.cd -= dt;
        if (div.slashCd > 0) div.slashCd -= dt;
        if (div.cd > 0) continue;

        const ace = resolveAceProfile(div.equippedAceId);
        const capRangeMul = (f.faction === 'eden' && this.unlockedTechs.has('broadside_fire_control') && (div.spec.class === 'battleship' || div.spec.class === 'cruiser')) ? 1.10 : 1.0;
        const effectiveRange = div.spec.range * capRangeMul * (1 + (ace?.rangeBonus || 0));

        let bestDiv = null, bestD = Infinity;
        for (const ed of enemyDivs) {
          const d = dist(div.x, div.y, ed.x, ed.y);
          if (d < bestD) { bestD = d; bestDiv = ed; }
        }
        if (!bestDiv || bestD > effectiveRange) continue;

        const capRofMul = (f.faction === 'eden' && this.unlockedTechs.has('broadside_fire_control') && (div.spec.class === 'battleship' || div.spec.class === 'cruiser')) ? (1 / 1.12) : 1.0;
        const rofMul = (ace?.speedBonus ? 1 / (1 + ace.speedBonus * 0.5) : 1.0) * capRofMul;
        div.cd = div.spec.rof * rofMul * (0.85 + Math.random() * 0.3);
        const dmg = this.computeDamage(f, div, targetFleet, bestDiv, form);

        if (div.typeId === 'hyperion_kai' && bestD < 115 && div.slashCd <= 0) {
          div.slashCd = 1.1;
          const ang = Math.atan2(bestDiv.y - div.y, bestDiv.x - div.x);
          this.slashes.push({ x: div.x, y: div.y, ang, r: 58, life: 0.34, maxLife: 0.34 });
          this.applyHit(targetFleet, bestDiv, dmg.amount * 1.65, dmg.arc, f.faction);
          this.addFloater(bestDiv.x, bestDiv.y - 18, 'PARTICLE SLASH!', '#78f5ff');
          this.cb.onSfx?.('slash');
          continue;
        }

        const w = div.spec.weapon;
        if (w === 'missile' || w === 'bio_missile' || (w === 'kai_omni' && Math.random() < 0.45)) {
          const count = w === 'kai_omni' ? 3 : 2;
          for (let k = 0; k < count; k++) {
            this.missiles.push({
              x: div.x, y: div.y,
              vx: Math.cos(div.yaw + (k - 0.5) * 0.8) * 140,
              vy: Math.sin(div.yaw + (k - 0.5) * 0.8) * 140,
              targetFleetId: targetFleet.id,
              targetDivId: bestDiv.id,
              dmg: dmg.amount / count,
              arc: dmg.arc,
              faction: f.faction,
              color: div.spec.color,
              cluster: w === 'kai_omni',
              life: 2.6,
              trail: [],
            });
          }
          this.cb.onSfx?.('missile');
        } else {
          const rays = (w === 'heavy_beam' || w === 'bio_lance' || w === 'sniper' || w === 'kai_omni') ? 2 : 4;
          for (let r = 0; r < rays; r++) {
            const sp = rays > 2 ? 18 : 6;
            this.beams.push({
              x1: div.x + (Math.random() - 0.5) * sp,
              y1: div.y + (Math.random() - 0.5) * sp,
              x2: bestDiv.x + (Math.random() - 0.5) * sp,
              y2: bestDiv.y + (Math.random() - 0.5) * sp,
              color: div.spec.color,
              width: (w === 'heavy_beam' || w === 'bio_lance' || w === 'kai_omni') ? 3.8 : 1.7,
              life: 0.24, maxLife: 0.24,
              heavy: w === 'heavy_beam' || w === 'bio_lance' || w === 'kai_omni',
            });
          }
          this.applyHit(targetFleet, bestDiv, dmg.amount, dmg.arc, f.faction);
          if (Math.random() < 0.22) this.cb.onSfx?.('beam');
        }
      }
    }
  }

  computeDamage(attFleet, attDiv, defFleet, defDiv, attForm) {
    const defForm = FORMATIONS[defFleet.formation];
    const angToAtt = Math.atan2(attDiv.y - defDiv.y, attDiv.x - defDiv.x);
    const rel = Math.abs(wrapAngle(angToAtt - defFleet.yaw));

    let arc = 'front';
    let arcMul = 1.0 / defForm.frontArmor;
    if (rel > Math.PI * 0.72) {
      arc = 'rear';
      arcMul = 1.85 / defForm.rearArmor;
    } else if (rel > Math.PI * 0.36) {
      arc = 'flank';
      arcMul = 1.42 / defForm.flankArmor;
    }

    // Rell's Spindle defensive armor mastery
    if (defFleet.admiral.id === 'rell' && defFleet.formation === 'spindle' && arc !== 'rear') {
      arcMul *= 0.85;
    }

    const rankInfo = getRankInfo(attFleet.admiral.rankId || attFleet.admiral.rank);
    let dmg = attDiv.spec.atk * attForm.fireMul * rankInfo.cmdBonus * ((attFleet.admiral.stats?.cmd || 85) / 85);

    const ace = resolveAceProfile(attDiv.equippedAceId);
    const aceMul = (attFleet.faction === 'eden' && this.unlockedTechs.has('ace_combat_telemetry')) ? 1.30 : 1.0;

    // Carrier Air Wing Scaling (strictly ONLY combat carriers with airWingPower > 0)
    // Battleships with auxiliary hangars (azoras, azoras_kai, nineveh) & flagships fire their main batteries
    // independently of pilotMode; their launched sim.sorties scale with embarked wingPower * computeCarrierCapability.
    if (attDiv.spec.class === 'carrier' && (attDiv.spec.airWingPower || 0) > 0) {
      const cap = computeCarrierCapability({
        pilotMode: attDiv.pilotMode || 'human',
        trainingLevel: attDiv.trainingLevel ?? this.defaultPilotTraining,
        aceBonus: ace ? ace.aceBonus * aceMul : 0,
      });
      // Admiral Carrier Wing Leadership Bonus (+1.25% per Ace stat above 80 across ALL carriers in fleet)
      const admAce = attFleet.admiral.stats?.ace || 80;
      const wingLeadership = 1 + Math.max(0, admAce - 80) * 0.0125;
      dmg *= cap * wingLeadership * attDiv.spec.airWingPower;
    } else if (ace) {
      // Ace equipped directly on a flagship or detachable strike wing
      dmg *= (1 + ace.aceBonus * aceMul);
    }

    // Ace secondary perks (armor penetration, crit)
    if (ace) {
      if (ace.armorPen) dmg *= (1 + ace.armorPen * aceMul);
      if (ace.critBonus) dmg *= (1 + ace.critBonus * 0.5 * aceMul);
    }

    // Admiral Specialties
    if (attFleet.admiral.id === 'moth' && (attDiv.spec.class === 'destroyer' || attDiv.spec.class === 'fighter' || attDiv.spec.role === 'destroyer' || attDiv.spec.role === 'strike')) {
      dmg *= 1.35;
    }
    if (attFleet.admiral.id === 'rell' && (attDiv.spec.class === 'battleship' || attDiv.spec.class === 'flagship')) {
      dmg *= 1.25;
    }
    if (attFleet.admiral.id === 'player' && arc !== 'front') {
      dmg *= 1.30; // Yang the Magician flanking mastery
    }
    if (attFleet.admiral.id === 'retired_general') {
      dmg *= 1.25; // Retired General passive mastery
    }

    // Tech & Fleet Doctrine Refit Bonuses
    if (attFleet.faction === 'eden') {
      if (this.fleetUpgrades.battery_coils) {
        dmg *= (1 + 0.10 * this.fleetUpgrades.battery_coils);
      }
      if (this.unlockedTechs.has('particle_capacitors') && (attDiv.spec.weapon === 'beam' || attDiv.spec.weapon === 'heavy_beam' || attDiv.spec.weapon === 'rail' || attDiv.spec.weapon === 'sniper' || attDiv.spec.weapon === 'kai_omni')) {
        dmg *= 1.12;
      }
      if (this.unlockedTechs.has('resonance_lances') && (defFleet.faction === 'chimera' || defDiv.spec.isFortressEntity)) {
        dmg *= 1.25;
      }
      if (this.unlockedTechs.has('super_dreadnought_doctrine') && (attDiv.spec.class === 'battleship' || attDiv.spec.class === 'flagship')) {
        dmg *= 1.18;
      }
      if (this.unlockedTechs.has('earthlight_resonance_core')) {
        dmg *= 1.15;
      }
    }

    // Active Command Skills
    if (attFleet.skillTimer > 0) {
      if (attFleet.skillId === 'magicians_feint') dmg *= (arc !== 'front' ? 1.55 : 1.20);
      else if (attFleet.skillId === 'gale_spearhead') dmg *= 1.48;
      else if (attFleet.skillId === 'valkyrie_wolfpack') dmg *= 1.50;
      else if (attFleet.skillId === 'bionova_convergence') dmg *= 1.45;
      else if (attFleet.skillId === 'iron_sovereigns_decree') dmg *= 1.55;
      else dmg *= 1.32;
    }

    // Defender Defensive Modifiers: Retired General passive (-20% incoming) & Fortress Aura
    // Defender Defensive Modifiers: Retired General passive (-20% incoming), Armor Metallurgy flank reduction, Phase Barrier beam resist & Fortress Aura
    if (defFleet.faction === 'eden') {
      if (arc !== 'front' && this.unlockedTechs.has('armor_metallurgy')) {
        arcMul = 1.0 + (arcMul - 1.0) * 0.85;
      }
      if (this.unlockedTechs.has('phase_barrier_harmonics') && ['beam', 'heavy_beam', 'bio_beam', 'bio_lance'].includes(attDiv.spec.weapon)) {
        dmg *= 0.88;
      }
    }
    if (defFleet.admiral.id === 'retired_general') dmg *= 0.80;
    const defAce = resolveAceProfile(defDiv.equippedAceId);
    if (defAce?.evasionBonus) dmg *= (1 - defAce.evasionBonus * 0.5);
    if (this.isFortressAuraActive(defFleet.faction) && !defDiv.spec.isFortressEntity) {
      dmg /= this.fortification;
    }

    const moraleScale = 0.55 + 0.45 * (attFleet.morale / 100);
    const supplyScale = attFleet.supply > 10 ? 1.0 : 0.65;
    const shipRatio = 0.35 + 0.65 * (attDiv.hp / attDiv.maxHp);

    return { amount: dmg * TACTICAL_DAMAGE_SCALE * arcMul * moraleScale * supplyScale * shipRatio, arc };
  }

  applyHit(defFleet, defDiv, amount, arc, attFaction) {
    if (!defDiv.alive) return;
    if (defFleet.formShiftTimer > 0) amount *= 1.25;

    let rem = amount;
    if (defDiv.shield > 0) {
      const abs = Math.min(defDiv.shield, rem);
      defDiv.shield -= abs;
      rem -= abs;
      defDiv.shieldDelay = defDiv.spec.aegis ? 3.2 : 5.0;
      defDiv.aegisHit = 1.0;
    }
    defDiv.hp -= rem;

    if (attFaction === 'eden') this.stats.totalPlayerHits++;

    if (defFleet.skillId !== 'iron_sovereigns_decree') {
      if (arc === 'rear') {
        defFleet.morale = Math.max(10, defFleet.morale - 0.24);
        if (attFaction === 'eden') this.stats.flankHits++;
        if (Math.random() < 0.14) this.addFloater(defDiv.x, defDiv.y - 16, 'REAR CRIT!', '#f5cc6c');
      } else if (arc === 'flank') {
        defFleet.morale = Math.max(10, defFleet.morale - 0.12);
        if (attFaction === 'eden') this.stats.flankHits++;
        if (Math.random() < 0.08) this.addFloater(defDiv.x, defDiv.y - 16, 'FLANK!', '#78f5ff');
      }
    }

    if (defDiv.hp <= 0) {
      defDiv.hp = 0;
      defDiv.alive = false;
      if (defFleet.skillId !== 'iron_sovereigns_decree') {
        defFleet.morale = Math.max(10, defFleet.morale - 7);
      }
      this.explosions.push({
        x: defDiv.x, y: defDiv.y, r: 6, maxR: defDiv.spec.isFortressEntity ? 85 : 48,
        color: defFleet.faction === 'eden' ? '#52d6ff' : '#ff4f86',
        life: 0.65, maxLife: 0.65,
      });
      this.cb.onSfx?.('boom');
      if (!this.fleetAlive(defFleet)) {
        this.explosions.push({
          x: defFleet.x, y: defFleet.y, r: 12, maxR: 110,
          color: '#ffd97a', life: 0.9, maxLife: 0.9,
        });
        this.cb.onComms?.(
          defFleet.faction !== 'eden' ? this.admirals.rell : this.admirals.sato,
          defFleet.faction !== 'eden'
            ? `${defFleet.callsign} shattered! Press the advantage!`
            : `${defFleet.callsign} has fallen! Regroup the remaining divisions!`,
        );
      }
    }
  }

  updateSorties(dt) {
    // 1. Launch sorties from alive hangar-capable carriers, flagships, and hybrid battleships
    for (const f of this.fleets) {
      if (!this.fleetAlive(f)) continue;
      const hostile = this.closestEnemy(f);
      if (!hostile) continue;
      const distToEnemy = dist(f.x, f.y, hostile.x, hostile.y);

      for (const div of f.divisions) {
        if (!div.alive) continue;
        const wings = div.embarkedWings || [];
        if ((div.spec.hangarSlots || 0) <= 0 || wings.length === 0) continue;

        div.airWingStrikePower = computeDivisionAirWingStrength(div, f.admiral);
        div.sortieCd = Math.max(0, (div.sortieCd || 0) - dt);
        if (div.sortieCd > 0 || distToEnemy > 900) continue;

        const maxActive = Math.min(wings.length, 5);
        let activeCount = 0;
        for (const s of this.sorties) {
          if (s.ownerDivId === div.id) activeCount++;
        }
        if (activeCount >= maxActive) continue;

        // Cycle through embarked wings
        const wingTypeId = wings[(Math.floor(this.time * 2) + activeCount) % wings.length];
        const wSpec = SHIP_TYPES[wingTypeId];
        if (!wSpec) continue;

        const isEden = f.faction === 'eden';
        const aceMul = isEden && this.unlockedTechs.has('ace_combat_telemetry') ? 1.30 : 1.0;
        const ace = resolveAceProfile(div.equippedAceId);
        const cap = computeCarrierCapability({
          pilotMode: div.pilotMode || 'human',
          trainingLevel: div.trainingLevel ?? this.defaultPilotTraining,
          aceBonus: ace ? ace.aceBonus * aceMul : 0,
        });
        const admAce = f.admiral.stats?.ace || 80;
        const wingLeadership = 1 + Math.max(0, admAce - 80) * 0.0125;
        const wingPower = wSpec.wingPower || 1.0;
        const targetDiv = hostile.divisions.find((d) => d.alive);
        if (!targetDiv) continue;

        const launchYaw = div.yaw + (Math.random() - 0.5) * 0.9;
        const spdTechMul = isEden && this.unlockedTechs.has('catapult_launch_decks') ? 1.18 : 1.0;
        const dmgTechMul = isEden && this.unlockedTechs.has('ace_combat_telemetry') ? 1.10 : 1.0;
        const speed = (155 + (wSpec.speed || 90) * 0.95) * spdTechMul;
        const maxHp = Math.round(wSpec.hp * 0.42 * TACTICAL_HP_SCALE);
        const dmg = wSpec.atk * 0.55 * wingPower * cap * wingLeadership * (div.spec.airWingPower || 1.0) * dmgTechMul * TACTICAL_DAMAGE_SCALE;

        this.sorties.push({
          id: 'st_' + (nextId++),
          faction: f.faction,
          ownerFleetId: f.id,
          ownerDivId: div.id,
          wingTypeId,
          x: div.x + Math.cos(div.yaw) * (div.spec.size * 0.55),
          y: div.y + Math.sin(div.yaw) * (div.spec.size * 0.55),
          vx: Math.cos(launchYaw) * speed,
          vy: Math.sin(launchYaw) * speed,
          yaw: launchYaw,
          targetFleetId: hostile.id,
          targetId: targetDiv.id,
          hp: maxHp,
          maxHp,
          color: wSpec.color || '#78f5ff',
          life: 11.5,
          maxLife: 11.5,
          phase: 'outbound',
          fireCd: 0.35 + Math.random() * 0.3,
          strikesLeft: 4,
          dmg,
          weapon: wSpec.weapon || 'rail',
          range: Math.min(220, Math.max(95, (wSpec.range || 190) * 0.72)),
          speed,
          aaBonus: wSpec.antiAirBonus || 1.0,
        });
        const launchCdMul = isEden && this.unlockedTechs.has('catapult_launch_decks') ? 0.75 : 1.0;
        div.sortieCd = 1.65 * launchCdMul;
      }
    }

    // 2. AA flak defense from ships against hostile sorties (scaled by target antiAirBonus & point_defense_matrix!)
    for (const f of this.fleets) {
      if (!this.fleetAlive(f)) continue;
      const hasPdMatrix = f.faction === 'eden' && this.unlockedTechs.has('point_defense_matrix');
      for (const div of f.divisions) {
        if (!div.alive) continue;
        div.aaCd = Math.max(0, (div.aaCd || 0) - dt);
        if (div.aaCd > 0) continue;

        const aaBonus = (div.spec.antiAirBonus || 1.0) * (hasPdMatrix ? 1.35 : 1.0);
        const aaRange = (aaBonus > 1.2 ? 300 : 210) * (hasPdMatrix ? 1.25 : 1.0);
        let tgtSortie = null;
        let bestD = aaRange;
        for (const s of this.sorties) {
          if (s.hp <= 0 || !this.isHostile(f, { faction: s.faction })) continue;
          const d = dist(div.x, div.y, s.x, s.y);
          if (d < bestD) { bestD = d; tgtSortie = s; }
        }
        if (!tgtSortie) continue;

        const flakDmg = Math.max(12, div.spec.atk * 0.38) * aaBonus * (aaBonus > 1.2 ? 1.2 : 0.85);
        tgtSortie.hp -= flakDmg;
        div.aaCd = aaBonus > 1.2 ? 0.55 : 0.95;

        this.beams.push({
          x1: div.x, y1: div.y, x2: tgtSortie.x, y2: tgtSortie.y,
          color: aaBonus > 1.2 ? '#78f5d8' : '#ffd988',
          width: aaBonus > 1.2 ? 1.8 : 1.1,
          life: 0.14, maxLife: 0.14,
          heavy: false,
        });
      }
    }

    // 3. Advance sorties: outbound -> attack -> return (and interceptor dogfights!)
    const nextSorties = [];
    for (const s of this.sorties) {
      if (s.hp <= 0) {
        this.explosions.push({
          x: s.x, y: s.y, r: 3, maxR: 18,
          color: s.color, life: 0.28, maxLife: 0.28,
        });
        continue;
      }

      s.life -= dt;
      if (s.fireCd > 0) s.fireCd -= dt;
      if (s.life <= 0 || s.strikesLeft <= 0) s.phase = 'return';

      const ownerFleet = this.fleets.find((f) => f.id === s.ownerFleetId);
      const ownerDiv = ownerFleet?.divisions.find((d) => d.id === s.ownerDivId && d.alive);

      if (s.phase === 'return') {
        if (!ownerDiv) continue;
        const dx = ownerDiv.x - s.x;
        const dy = ownerDiv.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d < 28) continue; // docked & rearmed!
        const ang = Math.atan2(dy, dx);
        s.yaw = wrapAngle(s.yaw + clamp(wrapAngle(ang - s.yaw), -5.0 * dt, 5.0 * dt));
        s.vx = Math.cos(s.yaw) * s.speed * 1.1;
        s.vy = Math.sin(s.yaw) * s.speed * 1.1;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        nextSorties.push(s);
        continue;
      }

      // Interceptor sorties prioritize enemy sorties if nearby
      if (s.aaBonus > 1.2 && s.fireCd <= 0) {
        const enemySortie = this.sorties.find(
          (o) => o.hp > 0 && o.faction !== s.faction
            && this.isHostile({ faction: s.faction }, { faction: o.faction })
            && dist(s.x, s.y, o.x, o.y) < 165,
        );
        if (enemySortie) {
          enemySortie.hp -= Math.max(20, s.dmg * 2.2) * s.aaBonus;
          s.fireCd = 0.65;
          this.beams.push({
            x1: s.x, y1: s.y, x2: enemySortie.x, y2: enemySortie.y,
            color: s.color, width: 1.5, life: 0.16, maxLife: 0.16, heavy: false,
          });
        }
      }

      // Find hostile ship target
      let tf = this.fleets.find((f) => f.id === s.targetFleetId && this.fleetAlive(f));
      let td = tf?.divisions.find((d) => d.id === s.targetId && d.alive) || tf?.divisions.find((d) => d.alive);
      if (!tf || !td) {
        tf = ownerFleet ? this.closestEnemy(ownerFleet) : this.fleets.find((f) => this.fleetAlive(f) && this.isHostile({ faction: s.faction }, f));
        td = tf?.divisions.find((d) => d.alive);
        if (!tf || !td) {
          s.phase = 'return';
          nextSorties.push(s);
          continue;
        }
        s.targetFleetId = tf.id;
        s.targetId = td.id;
      }

      const d = dist(s.x, s.y, td.x, td.y);
      const desiredAng = Math.atan2(td.y - s.y, td.x - s.x);
      if (d <= s.range) {
        s.phase = 'attack';
        // Orbit slightly around target during strafing run
        const orbitAng = desiredAng + Math.PI * 0.36;
        s.yaw = wrapAngle(s.yaw + clamp(wrapAngle(orbitAng - s.yaw), -4.5 * dt, 4.5 * dt));
        if (s.fireCd <= 0) {
          s.fireCd = 0.85;
          s.strikesLeft -= 1;
          if (s.weapon === 'kai_omni' && d < 115) {
            this.slashes.push({ x: s.x, y: s.y, ang: desiredAng, r: 34, life: 0.24, maxLife: 0.24 });
            this.applyHit(tf, td, s.dmg * 1.4, 'flank', s.faction);
          } else if (s.weapon === 'missile' || s.weapon === 'bio_missile') {
            this.missiles.push({
              x: s.x, y: s.y,
              vx: Math.cos(desiredAng) * 190,
              vy: Math.sin(desiredAng) * 190,
              targetFleetId: tf.id,
              targetDivId: td.id,
              dmg: s.dmg,
              arc: 'flank',
              faction: s.faction,
              color: s.color,
              cluster: false,
              life: 1.8,
              trail: [],
            });
          } else {
            this.beams.push({
              x1: s.x, y1: s.y, x2: td.x, y2: td.y,
              color: s.color,
              width: s.weapon === 'sniper' ? 2.4 : 1.4,
              life: 0.18, maxLife: 0.18,
              heavy: s.weapon === 'sniper',
            });
            this.applyHit(tf, td, s.dmg, 'flank', s.faction);
          }
        }
      } else {
        s.phase = 'outbound';
        s.yaw = wrapAngle(s.yaw + clamp(wrapAngle(desiredAng - s.yaw), -4.8 * dt, 4.8 * dt));
      }

      s.vx = Math.cos(s.yaw) * s.speed;
      s.vy = Math.sin(s.yaw) * s.speed;
      s.x = clamp(s.x + s.vx * dt, 40, this.arena.w - 40);
      s.y = clamp(s.y + s.vy * dt, 40, this.arena.h - 40);
      nextSorties.push(s);
    }
    this.sorties = nextSorties;
  }

  updateEffects(dt) {
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);

    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);

    for (const e of this.explosions) {
      e.life -= dt;
      e.r = e.maxR * (1 - e.life / e.maxLife);
    }
    this.explosions = this.explosions.filter((e) => e.life > 0);

    for (const fl of this.floaters) {
      fl.life -= dt;
      fl.y -= 24 * dt;
    }
    this.floaters = this.floaters.filter((fl) => fl.life > 0);

    const nextMissiles = [];
    for (const m of this.missiles) {
      m.life -= dt;
      if (m.life <= 0) continue;
      const tf = this.fleets.find((f) => f.id === m.targetFleetId);
      const td = tf?.divisions.find((d) => d.id === m.targetDivId && d.alive) || tf?.divisions.find((d) => d.alive);
      if (td) {
        const ang = Math.atan2(td.y - m.y, td.x - m.x);
        m.vx += (Math.cos(ang) * 280 - m.vx) * Math.min(1, dt * 6);
        m.vy += (Math.sin(ang) * 280 - m.vy) * Math.min(1, dt * 6);
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.trail.push({ x: m.x, y: m.y });
      if (m.trail.length > 9) m.trail.shift();

      if (td && dist(m.x, m.y, td.x, td.y) < 18) {
        this.applyHit(tf, td, m.dmg, m.arc, m.faction);
        this.explosions.push({
          x: m.x, y: m.y, r: 4, maxR: m.cluster ? 34 : 18,
          color: m.color, life: 0.35, maxLife: 0.35,
        });
        continue;
      }
      nextMissiles.push(m);
    }
    this.missiles = nextMissiles;
  }

  getAftermathSummary() {
    const edenLeft = this.totalShips('eden');
    const enemyLeft = this.totalShips(this.enemyFaction);
    const defeatedEnemyAdmiralIds = [];
    let fortressDestroyed = false;

    const fleetResults = this.fleets.map((f) => {
      const alive = this.fleetAlive(f);
      if (f.faction === this.enemyFaction && !alive && f.admiral?.id && !defeatedEnemyAdmiralIds.includes(f.admiral.id)) {
        defeatedEnemyAdmiralIds.push(f.admiral.id);
      }
      for (const d of f.divisions) {
        if (d.spec.isFortressEntity && !d.alive) fortressDestroyed = true;
      }
      return {
        id: f.id,
        campaignFleetId: f.campaignFleetId,
        parentCampaignFleetId: f.parentCampaignFleetId || null,
        faction: f.faction,
        admiralId: f.admiral?.id || null,
        alive,
        isDetached: f.isDetached,
        parentId: f.parentId,
        isFortressGarrison: f.isFortressGarrison,
        hpRatio: +this.fleetHpRatio(f).toFixed(4),
        remainingShips: this.fleetShips(f),
        divisions: f.divisions.map((d) => ({
          id: d.id,
          campaignDivId: d.campaignDivId,
          typeId: d.typeId,
          alive: d.alive,
          hp: Math.round(d.hp),
          maxHp: Math.round(d.maxHp),
          shield: Math.round(d.shield),
          pilotMode: d.pilotMode,
          equippedAceId: d.equippedAceId,
          remainingShips: d.alive ? Math.max(1, Math.ceil((d.hp / d.maxHp) * d.spec.shipsPerDiv)) : 0,
          shipsPerDiv: d.spec.shipsPerDiv,
        })),
      };
    });

    // If Eden won, any enemy admirals present in enemy fleets (even if some divisions escaped) count as defeated
    if (this.winner === 'eden') {
      for (const f of this.fleets) {
        if (f.faction === this.enemyFaction && f.admiral?.id && !defeatedEnemyAdmiralIds.includes(f.admiral.id)) {
          defeatedEnemyAdmiralIds.push(f.admiral.id);
        }
      }
    }

    const flankRatio = clamp(this.stats.flankHits / Math.max(1, this.stats.totalPlayerHits), 0, 1);

    return {
      winner: this.winner,
      enemyFaction: this.enemyFaction,
      duration: +this.time.toFixed(2),
      edenStartShips: this.stats.edenStartShips,
      edenRemainingShips: edenLeft,
      enemyStartShips: this.stats.enemyStartShips,
      enemyRemainingShips: enemyLeft,
      flankHits: this.stats.flankHits,
      flankRatio: +flankRatio.toFixed(3),
      skillsUsed: this.stats.skillsUsed,
      fortressDestroyed,
      defeatedEnemyAdmiralIds,
      fleetResults,
    };
  }
}
