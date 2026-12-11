// Earthlight Space Colony Rebuild, version 14 (docs/COLONY-V14.md): life support at scale.
// Owner (2026-12-11): "the basics is limiting and i kept building tonnes of big farms and air and water facilities."
// Pure: no DOM, no randomness. What a colonist needs a day, after the closed loops:
//   - three late techs cut every colonist's food, water or air (data/tech.js `need` effects, multiplied together);
//   - Arcologies and the Spin-Gravity Ring recycle part of their residents' water and air (LIFE.recycle);
//   - a Garden District at tier 3 (75% built to fit, districts.js) cuts the air its chamber's homes need (LIFE.gardenAir).
// The upgrades and the megastructures themselves are data (data/buildings.js LS_LEVELS) and network.js megaDay.
// Imports from rules.js are used inside functions only (rules.js re-exports this module).
import { BUILDING, NEEDS } from './data/buildings.js';
import { active, spec, techEffect, mapOf, deckOf } from './rules.js';
import { districtsOf } from './districts.js';

export const LIFE = {
  keys: ['vertfarm', 'waterworks', 'atmoproc'],             // they upgrade twice and merge four into one
  recycle: { arcology: { water: 0.2, air: 0.2 }, spinring: { water: 0.25, air: 0.25 } },   // of their residents' need
  gardenAir: 0.2, gardenTier: 3,                            // a full Garden District: its homes breathe a fifth less
};
export const LIFE_GOODS = ['food', 'water', 'air'];

// The closed-loop techs: { food, water, air } multipliers on every colonist's need (1 = none known).
export const needMults = (state) => Object.fromEntries(LIFE_GOODS.map((g) => [g, techEffect(state, 'need', g)]));

// Colonists' needs saved at home: { water, air, by: [{ label, water, air }] }, in colonist-days before the closed-loop
// techs and the difficulty. Residents are the homes' beds times how full the colony's homes are.
export function homeSavings(state) {
  const out = { water: 0, air: 0, by: [] }, pop = state.pop || 0;
  if (!pop) return out;
  let housing = 0;
  const homes = [];
  for (const b of state.buildings) {
    if (!active(b)) continue;
    const h = spec(b).housing || 0;
    if (h <= 0) continue;
    housing += h;
    homes.push([b, h]);
  }
  if (!housing) return out;
  const fill = Math.min(1, pop / housing);
  const add = (label, water, air) => {
    if (!(water > 0) && !(air > 0)) return;
    out.water += water; out.air += air;
    const e = out.by.find((x) => x.label === label);
    if (e) { e.water += water; e.air += air; } else out.by.push({ label, water, air });
  };
  for (const [b, h] of homes) {
    const r = LIFE.recycle[b.key];
    if (r) add(`${BUILDING[b.key].name} recycling`, h * fill * r.water * NEEDS.water, h * fill * r.air * NEEDS.air);
  }
  // a Garden District at its top tier: the air of every home in its chamber (not counted twice with an Arcology's own recycling)
  const gardens = districtsOf(state).filter((c) => c.district.theme === 'garden' && (c.district.tier || 0) >= LIFE.gardenTier);
  if (gardens.length) {
    const ids = new Set(gardens.map((c) => `${deckOf(c)}:${c.id}`));
    for (const [b, h] of homes) {
      const m = mapOf(state, deckOf(b));
      if (!m || !ids.has(`${deckOf(b)}:${m.ch[b.y * m.w + b.x]}`)) continue;
      const left = 1 - (LIFE.recycle[b.key]?.air || 0);
      add('Garden District homes', 0, h * fill * LIFE.gardenAir * left * NEEDS.air);
    }
  }
  return out;
}

// What the colonists need today, before the difficulty, rationing and the chambers' leaks: { food, water, air, mult, saved }.
export function colonistNeed(state, pop = state.pop || 0) {
  const mult = needMults(state), saved = homeSavings(state);
  return {
    food: pop * NEEDS.food * mult.food,
    water: Math.max(0, pop * NEEDS.water - saved.water) * mult.water,
    air: Math.max(0, pop * NEEDS.air - saved.air) * mult.air,
    mult, saved,
  };
}

// The inspector's line for a life-support building: its megastructure, or what it can become.
export function lifeInfo(state, b) {
  if (!LIFE.keys.includes(b.key)) return null;
  const d = BUILDING[b.key], top = d.levels.findIndex((l) => l.mega), mega = d.levels[top];
  if (b.mega) {
    const head = state.buildings.find((m) => m.id === b.mega.lead);
    return { merged: true, name: mega.name, failing: head?.megaFail || 0 };
  }
  return { merged: false, name: mega.name, top, atTop: b.level === top, topName: d.levels[top - 1].name };
}
