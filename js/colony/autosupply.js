// Earthlight Space Colony Rebuild, version 17 (docs/COLONY-V17.md): auto-supply. The owner (2026-12-11) wants the late
// game to be about designing the city, not chores: "i kept building tonnes of big farms and air and water facilities".
// With Settings › Auto-supply life support on (off by default; each of food, water, air and power can be left out),
// the colony's planners watch the same forecast the advisor gives and act by themselves, at normal cost:
//   * a good is SHORT when its stores run out within AUTO.horizon days at today's rate, or when its stores are thin
//     (under AUTO.thinDays days of use) and the surplus is next to nothing; what is being built or upgraded for it already
//     counts (so the planners never pile up orders for one shortage). Power: demand above AUTO.powerShare of supply.
//   * at most one action per good every AUTO.every days;
//   * an upgrade takes 12–14 days for the big three, so the planners look further ahead for one: a shortage within
//     AUTO.upHorizon days or a surplus under AUTO.upSurplus of the use. A food, water, air or power plant keeps working at
//     its old level meanwhile (rules.keepsWorking); for any other the stores must carry its output for those days;
//   * first an UPGRADE of a standing producer (the cheapest per unit gained that covers at least AUTO.effective of the
//     gap, its tech known, and only if the stores can carry the plant's output while the crews work on it), favouring
//     a plant that is part of a forming megastructure square;
//   * else a NEW producer: the cheapest that covers the gap, else the biggest there is, at the best free spot near
//     homes and roads in an open chamber (rules.findSpot: never on a wrong or reserved tile, never demolishing),
//     beside a same-kind plant where four could make a square, farms on fertile soil, never on an undiscovered site;
//   * a reserve of AUTO.reserve credits and parts is always kept: if no action is affordable the planners skip it and
//     leave a note for the advisor;
//   * every action is logged ("Planners: …") and listed in the Overview, where the player can undo it (a build is
//     demolished under the normal rules; an upgrade is just a building's level, demolished like any other).
// Pure: no DOM, no randomness.
import { BUILDING } from './data/buildings.js';
import { T } from './data/terrain.js';
import {
  spec, active, upgrading, keepsWorking, mapOf, deckOf, decksOf, findSpot, build, upgrade, costOf, powerOf, HOME_KEYS, log, chamberOf,
} from './rules.js';

export const AUTO = {
  horizon: 15, upHorizon: 45, upSurplus: 0.25, thinDays: 8, thinSurplus: 0.02, margin: 0.1, every: 3, effective: 0.25, powerShare: 0.9, oversize: 6,
  reserve: { credits: 1000, parts: 100 }, keep: 20,
};
export const AUTO_GOODS = ['food', 'water', 'air', 'power'];
// What the planners may build for each good, from the data (only producers of plain life support, never homes,
// beauty pieces, wonders or anything that burns a rare input).
export const PRODUCERS = {
  food: ['vertfarm', 'hydro', 'mushroom', 'farm', 'fishery', 'orchard'],
  water: ['waterworks', 'reclaimer', 'riverpump', 'iceharvester'],
  air: ['atmoproc', 'airplant', 'gasscoop', 'grove'],
  power: ['sunmirror', 'geotap', 'induction', 'solar'],
};
const GOOD_NAME = { food: 'food', water: 'water', air: 'air', power: 'power' };

export function ensureAuto(state) {
  state.options ??= {};
  state.autosupply ??= { last: {}, notes: {}, actions: [] };
  const a = state.autosupply;
  a.last ??= {}; a.notes ??= {}; a.actions ??= [];
  return a;
}
export const autoOn = (state) => state.options?.autoSupply === true;
export const autoGood = (state, g) => autoOn(state) && state.options?.autoGoods?.[g] !== false;

// Settings: the switch, and one good at a time.
export function setAutoSupply(state, on) {
  ensureAuto(state);
  state.options.autoSupply = !!on;
  return { ok: true, msg: on ? 'Auto-supply on: the planners will upgrade or build life support when a shortage is forecast, keeping 1,000 credits and 100 parts back.' : 'Auto-supply off: life support is yours to build again.' };
}
export function setAutoGood(state, good, on) {
  ensureAuto(state);
  if (!AUTO_GOODS.includes(good)) return { ok: false, msg: 'There is no such good.' };
  state.options.autoGoods = { ...(state.options.autoGoods || {}), [good]: !!on };
  return { ok: true, msg: `Auto-supply ${on ? 'covers' : 'leaves out'} ${GOOD_NAME[good]}.` };
}

// What a building makes of a good (power: what it supplies), at a level.
const outOf = (key, level, g) => {
  const s = spec({ key, level });
  if (g === 'power') return Math.max(0, s.power || 0);
  return (s.makes?.[g] || 0) - (s.uses?.[g] || 0);
};
const drawOf = (key, level) => { const p = spec({ key, level }).power || 0; return p < 0 ? -p : 0; };

// The forecast for one good: { short, days, delta, have, use, gap, why } (with what is under construction counted).
export function forecast(state, g) {
  if (g === 'power') {
    const p = powerOf(state);
    let supply = p.supply, demand = p.demand;
    for (const b of state.buildings) {
      if (!(b.build > 0)) continue;
      const was = upgrading(b) ? b.upFrom : 0;   // a plant being upgraded already counts at its old level
      supply += outOf(b.key, b.level, 'power') - (was ? outOf(b.key, was, 'power') : 0);
      demand += drawOf(b.key, b.level) - (was ? drawOf(b.key, was) : b.level > 1 ? drawOf(b.key, b.level) : 0);
    }
    const short = demand > supply * AUTO.powerShare;
    return { short, soon: short, supply, demand, gap: Math.max(0, demand * 1.15 - supply), why: short ? `power short: ${Math.round(supply)} made, ${Math.round(demand)} needed` : '' };
  }
  const last = state.stats?.last || {}, made = last.produced?.[g] || 0, use = last.consumed?.[g] || 0, have = (state.stock[g] || 0) + (state.reserve?.[g] || 0);   // the Emergency Stores count
  let delta = made - use;
  for (const b of state.buildings) {   // what is being built, and what upgrades add (an upgrading plant already works at its old level)
    if (!(b.build > 0) || g === 'power') continue;
    const at = (l) => { const x = spec({ key: b.key, level: l }); return Math.max(0, x.makes?.[g] || 0) - (x.uses?.[g] || 0); };
    delta += upgrading(b) ? at(b.level) - at(b.upFrom) : b.level > 1 ? Math.max(0, spec({ key: b.key, level: b.level }).makes?.[g] || 0) : at(b.level);
  }
  const days = delta < 0 ? have / -delta : Infinity;
  const thin = use > 0 && have < use * AUTO.thinDays && delta < use * AUTO.thinSurplus;
  const short = use > 0 && (days < AUTO.horizon || thin);
  // an upgrade stops the plant for its 12–14 days of work, so the planners look further ahead for one: a shortage within
  // AUTO.upHorizon days, or a surplus under AUTO.upSurplus of the use (a growing colony catches up with it soon)
  const soon = use > 0 && (days < AUTO.upHorizon || delta < use * AUTO.upSurplus);
  const gap = Math.max(0, -delta) + use * AUTO.margin;
  const why = !short ? '' : days < AUTO.horizon ? `${g} short in ${Math.max(0, Math.floor(days))} day${Math.floor(days) === 1 ? '' : 's'}` : `${g} stores thin`;
  return { short, soon, days, delta, have, use, made, gap, why: why || (soon ? (days < AUTO.upHorizon ? `${g} short in ${Math.floor(days)} days` : `${g} surplus thin`) : '') };
}

// Can the colony pay this and keep the reserve?
function withReserve(state, cost, key) {
  const c = costOf(state, cost, key);
  if (state.stock.credits - c.credits < AUTO.reserve.credits) return `needs ${Math.ceil(c.credits + AUTO.reserve.credits - state.stock.credits).toLocaleString('en-US')} more credits (a reserve of ${AUTO.reserve.credits.toLocaleString('en-US')} is kept)`;
  if (state.stock.parts - (c.parts || 0) < AUTO.reserve.parts) return `needs ${Math.ceil((c.parts || 0) + AUTO.reserve.parts - state.stock.parts)} more parts (a reserve of ${AUTO.reserve.parts} is kept)`;
  for (const k of ['alloy', 'helium', 'food', 'water', 'air']) if (c[k] && (state.stock[k] || 0) < c[k]) return `needs ${Math.ceil(c[k] - (state.stock[k] || 0))} more ${k}`;
  return null;
}

// Another plant of the same kind lined up three tiles away: four of them could make a square (docs/COLONY-V14.md).
const SQUARE = [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, 3], [3, -3], [-3, -3]];
const mates = (state, key, x, y, deck, self = -1) => state.buildings.filter((o) => o.key === key && o.id !== self && deckOf(o) === deck && !o.mega
  && SQUARE.some(([dx, dy]) => o.x === x + dx && o.y === y + dy));

// The upgrade to order for a good, or null: { b, gain, cost, next, why } (why: a reason it was refused, for the note).
export function bestUpgrade(state, g, fc) {
  let best = null, refused = null;
  for (const b of state.buildings) {
    if (b.build > 0 || b.off || b.mega || deckOf(b) === 'earth') continue;
    const d = BUILDING[b.key];
    if (!d?.levels || d.wonder || d.landmark || d.quad || HOME_KEYS.has(b.key) || d.fixed) continue;
    const next = d.levels[b.level];
    if (!next || next.mega || !next.cost) continue;
    if (next.upTech && !state.research.done.includes(next.upTech)) continue;
    const cur = outOf(b.key, b.level, g), gain = outOf(b.key, b.level + 1, g) - cur;
    if (!(gain > 0) || cur <= 0) continue;
    if (gain < fc.gap * AUTO.effective && gain < fc.gap) continue;   // too small to matter: build instead
    // the plant stops while the crews work: the stores must carry it (power is not stored: a short job, and only while the rest still covers the demand)
    // a food, water, air or power plant keeps working at its old level while it is upgraded (rules.keepsWorking); any
    // other plant would stop, and then the stores must carry its output meanwhile
    const days = Math.max(1, next.days ?? Math.ceil(d.days / 2));
    if (!keepsWorking(b.key) && (g === 'power' ? days > 2 || fc.supply - (active(b) ? cur : 0) < fc.demand : fc.have + Math.min(0, fc.delta - (active(b) ? cur : 0)) * (days + 2) < 0)) continue;
    const poor = withReserve(state, next.cost, b.key);
    const c = costOf(state, next.cost, b.key);
    const score = (c.credits + 10 * (c.parts || 0) + 12 * (c.alloy || 0)) / gain * (mates(state, b.key, b.x, b.y, deckOf(b), b.id).length ? 0.6 : 1);
    if (poor) { if (!refused || score < refused.score) refused = { b, next, score, why: poor }; continue; }
    if (!best || score < best.score) best = { b, gain, next, score };
  }
  return best || (refused ? { refused } : null);
}

// The best spot for `key` on its decks, scored: near homes, on a road, beside a same-kind plant, farms on good soil,
// other buildings off fertile soil, never over an undiscovered site. Returns { x, y, deck, s } or null.
export function plannerSpot(state, key) {
  const d = BUILDING[key];
  let best = null;
  for (const deck of decksOf(d)) {
    const m = mapOf(state, deck);
    if (!m) continue;
    const { w, t } = m, onDeck = (b) => deckOf(b) === deck;
    const homes = state.buildings.filter((b) => onDeck(b) && HOME_KEYS.has(b.key)).map((b) => { const z = BUILDING[b.key].size; return [b.x + z / 2, b.y + z / 2]; });
    const hubs = state.buildings.filter((b) => onDeck(b) && (b.key === 'command' || b.key === 'dock' || b.key === 'lift')).map((b) => [b.x + 1, b.y + 1]);
    const near = homes.length ? homes : hubs;
    const roads = new Set(state.buildings.filter((b) => onDeck(b) && b.key === 'road').map((b) => b.y * w + b.x));
    const sites = new Set((state.secrets?.sites || []).filter((x) => !x.done && (x.deck || 'main') === deck && x.x != null).map((x) => x.y * w + x.x));
    const z = d.size, farmish = key === 'farm' || key === 'orchard';
    const score = (x, y) => {
      let s = 0, fert = 0;
      for (let dy = 0; dy < z; dy++) for (let dx = 0; dx < z; dx++) {
        const i = (y + dy) * w + x + dx;
        if (sites.has(i)) return null;
        if (t[i] === T.FERTILE) fert++;
      }
      s += farmish ? -6 * fert : 4 * fert;
      let dist = near.length ? Infinity : 0;
      for (const [hx, hy] of near) { const v = Math.abs(hx - x - z / 2) + Math.abs(hy - y - z / 2); if (v < dist) dist = v; }
      s += Math.min(dist, 200);
      let road = false;
      for (let k = -1; k <= z && !road; k++) for (const [ax, ay] of [[x + k, y - 1], [x + k, y + z], [x - 1, y + k], [x + z, y + k]]) if (roads.has(ay * w + ax)) { road = true; break; }
      if (road) s -= 4;
      // toward a megastructure: beside a same-kind plant, three tiles over, the more advanced the better
      const ms = mates(state, key, x, y, deck);
      if (ms.length) s -= 60 + 15 * Math.max(...ms.map((o) => o.level)) + 10 * ms.length;
      return s;
    };
    const boxes = d.zone === 'interior' ? state.chambers.filter((c) => deckOf(c) === deck && c.status === 'open').map((c) => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 })) : [undefined];
    for (const box of boxes) {
      const p = findSpot(state, key, { box, score, free: true, deck });
      if (!p) continue;
      const s = score(p.x, p.y);
      if (s != null && (!best || s < best.s)) best = { x: p.x, y: p.y, deck, s };
    }
  }
  return best;
}

// The producers the planners could build for a good now, best first: never one far too big (more than AUTO.oversize
// times the gap and more than the colony's whole daily use: a Vertical Farm for a dozen colonists only takes their jobs
// and power); among the rest, the
// cheapest that covers the gap, else the biggest; when all are too big, the smallest.
export function buildChoices(state, g, gap, use = 0) {
  const list = PRODUCERS[g].filter((k) => BUILDING[k] && state.unlocked.includes(k) && !BUILDING[k].retired)
    .map((k) => ({ key: k, out: outOf(k, 1, g), cost: costOf(state, BUILDING[k].cost, k) }))
    .filter((c) => c.out > 0);
  const fit = list.filter((c) => c.out <= Math.max(Math.max(gap, 1) * AUTO.oversize, use));
  const covers = fit.filter((c) => c.out >= gap).sort((a, b) => a.cost.credits - b.cost.credits);
  const rest = fit.filter((c) => c.out < gap).sort((a, b) => b.out - a.out);
  const big = list.filter((c) => !fit.includes(c)).sort((a, b) => a.out - b.out);
  return [...covers, ...rest, ...big];
}

const an = (name) => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
const levelName = (key, level) => BUILDING[key].levels?.[level - 1]?.name || (level > 1 ? `${BUILDING[key].name} level ${level}` : BUILDING[key].name);
function record(state, a, entry, say) {
  a.actions.push(entry);
  if (a.actions.length > AUTO.keep) a.actions.splice(0, a.actions.length - AUTO.keep);
  if (say) say('planners', entry.text); else log(state, entry.text);
}

// One good: act if short and due. Returns the action taken, a note, or null.
export function planGood(state, g, { say } = {}) {
  const a = ensureAuto(state), fc = forecast(state, g);
  if (!fc.short && !fc.soon) { delete a.notes[g]; return null; }
  if (state.day - (a.last[g] ?? -1e9) < AUTO.every) return null;
  // 1 an upgrade
  const up = bestUpgrade(state, g, fc);
  if (up && !up.refused) {
    const { b, next } = up, from = levelName(b.key, b.level);
    const r = upgrade(state, b.id);
    if (r.ok) {
      a.last[g] = state.day; delete a.notes[g];
      b.planned = state.day;
      const entry = { day: state.day, good: g, kind: 'upgrade', id: b.id, key: b.key, x: b.x, y: b.y, deck: deckOf(b), level: b.level,
        text: `Planners: ${from} upgrading to ${levelName(b.key, b.level)} (${fc.why}).` };
      record(state, a, entry, say);
      return entry;
    }
  }
  if (!fc.short) return null;   // only an upgrade looks that far ahead
  // 2 a new producer
  let poorWhy = up?.refused ? `upgrading ${an(levelName(up.refused.b.key, up.refused.b.level))} ${up.refused.why}` : null, placed = false;
  for (const c of buildChoices(state, g, fc.gap, g === 'power' ? fc.demand : fc.use)) {
    const poor = withReserve(state, BUILDING[c.key].cost, c.key);
    if (poor) { poorWhy ??= `${an(BUILDING[c.key].name)} ${poor}`; continue; }
    const p = plannerSpot(state, c.key);
    if (!p) continue;
    placed = true;
    const r = build(state, c.key, p.x, p.y, p.deck);
    if (!r.ok) continue;
    const b = state.buildings.find((x) => x.id === r.id);
    if (b) b.planned = state.day;
    a.last[g] = state.day; delete a.notes[g];
    const ch = chamberOf(state, mapOf(state, p.deck).ch[p.y * state.map.w + p.x]);
    const entry = { day: state.day, good: g, kind: 'build', id: r.id, key: c.key, x: p.x, y: p.y, deck: p.deck,
      text: `Planners: ${BUILDING[c.key].name} ordered${ch ? ` in ${ch.name}` : ''}${p.deck !== 'main' ? ` (${p.deck} deck)` : ''} (${fc.why}).` };
    record(state, a, entry, say);
    return entry;
  }
  // 3 nothing it could do: a note for the advisor (once a day at most)
  const text = poorWhy ? `The planners cannot cover the ${GOOD_NAME[g]} shortage: ${poorWhy}.`
    : placed ? `The planners found no way to add ${GOOD_NAME[g]}.` : `The planners found no free spot for more ${GOOD_NAME[g]}: open another chamber or research a better producer.`;
  a.notes[g] = { day: state.day, text, poor: !!poorWhy };
  return { note: text };
}

// Each day (sim.js, after the day's stats): every good the player left on.
export function autoSupplyDay(state, { say } = {}) {
  if (!autoOn(state) || state.flags?.lost) return [];
  const out = [];
  for (const g of AUTO_GOODS) if (autoGood(state, g)) { const r = planGood(state, g, { say }); if (r && !r.note) out.push(r); }
  return out;
}

// The advisor's notes (goals.js advise): what the planners could not do.
export function autoNotes(state) {
  if (!autoOn(state)) return [];
  const a = state.autosupply;
  return a ? Object.entries(a.notes || {}).filter(([g, n]) => autoGood(state, g) && state.day - n.day <= AUTO.every + 1).map(([g, n]) => ({ good: g, text: n.text, poor: n.poor })) : [];
}

// Undo a planners' action: a build is demolished under the normal rules (half back), as the player would.
export function autoActions(state) {
  const a = state.autosupply;
  return (a?.actions || []).slice().reverse().map((e) => ({ ...e, standing: state.buildings.some((b) => b.id === e.id) }));
}

// For the Overview's life support line: what the planners would do next, if anything ({ text } or null).
export function autoPlan(state, g) {
  const fc = forecast(state, g);
  if (!fc.short && !fc.soon) return null;
  const up = bestUpgrade(state, g, fc);
  if (up && !up.refused) return { text: `upgrade ${an(levelName(up.b.key, up.b.level))} to ${levelName(up.b.key, up.b.level + 1)}` };
  if (!fc.short) return null;
  const c = buildChoices(state, g, fc.gap, g === 'power' ? fc.demand : fc.use)[0];
  return c ? { text: `build ${an(BUILDING[c.key].name)}` } : null;
}
