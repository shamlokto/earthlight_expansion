// Earthlight Space Colony Rebuild: fleet expeditions on the sector map (docs/COLONY-V4.md §3 and
// "Stage 3 build contract: expeditions (lean)"). Pure: no DOM. The sectors are deterministic from the
// seed; the rest uses the colony's own dice (rules.js stateRng) or the sim's. rules.js re-exports the
// player's actions and read-outs, so the interface needs only rules.js.
//   makeSectors(seed)                       20 sectors in three rings around Eden (ring 1 known)
//   ensureExpeditions(state)                state.expeditions for a colony without it (old saves)
//   expeditionPreview(state, sectorId, guardianIds, commanderKey?)  { ok, why, days, power, strength, winChance, hazard, loot }
//   launchExpedition(state, sectorId, guardianIds, commanderKey?)   up to 6 crewed, undamaged guardians at home
//   recallExpedition(state, id)              turns a squadron round before it arrives
//   expeditionsDay(state, { rng, say, ask }) the sim's part: arrivals (one event per site) and returns
//   densCleared(state)                      pirate dens cleared (heat and the raid clock read it)
//   assignRoute(state, sectorId, guardianIds) / unassignRoute(state, routeId)   version 16: belts and comets are
//                                           automatic mining routes (ROUTE): no trips, no reports, a yield every N days
//   routeStatus(state)                      the Mining routes panel's read-out
// state.expeditions = { sectors: [{ id, name, ring, angle, site, faction?, parent, known, visited, cleared }],
//   away: [{ id, sector, guardians, commander, leave, arrive, back, report, recalled }], log: [reports], next,
//   routes: [{ id, sector, guardians, since, next, paid: { good: n }, cycles }], nextRoute }   (version 16)
// A guardian away carries `away: expeditionId` (a route's machines: `away: 'r<routeId>'`): raids, the drone fights
// and repairs skip it.
import { MACHINES } from './data/machines.js';
import { TECHS } from './data/tech.js';
import { BASE_PRICE } from './data/buildings.js';
import { COMMANDER, WANDERERS } from './data/commanders.js';
import { hashSeed, mulberry32 } from './mapgen.js';
import {
  log, addPending, stateRng, crewed, guardianPower, maxHp, machineOf, addGuardian, fitCommander, winChance, storageCaps, RAID, V3,
  baseForSector, noticeEden, baseName, BASE_RAIDS,
} from './rules.js';

export const EXP = {
  max: 6, travel: 4,                    // squadron size; days per ring each way
  hazard: { wits: [0, 60, 75], hurt: 0.1 },   // a commander's wits above this (by ring) avoids it; else each machine loses 10% × ring of its HP
  heatCut: 20, denHeat: 5, raidSlow: 0.15,     // a den cleared: heat −20 at once, −5 on the heat target and raids 15% rarer for good
  easy: 0.6,                            // Easy's sites are weaker, as its raiders are
};
// Version 16 (docs/COLONY-V16.md): belts and comets are mining routes. Machines assigned stay out there (away: they
// do not defend Eden) and the route pays every `every[ring - 1]` days by itself: the belt's or comet's old run's
// haul × `share[n]` for n machines (1 to `max`). Assigning the first time surveys the sector (charts the ring beyond).
export const ROUTE = { max: 3, every: [8, 12, 16], share: [0, 0.5, 0.8, 1] };
// Site types: fight strength by ring (0: no fight), hazard, whether the loot comes again on every visit.
export const SITES = {
  belt: { name: 'Asteroid belt', text: 'Ore and ice nobody owns. A mining route: assign a few machines and it pays by itself every few days.', fight: [0, 0, 0], hazard: 'debris', repeat: true, route: true },
  comet: { name: 'Comet', text: 'A comet\'s head of water ice. A mining route: assign a few machines and it pays by itself every few days.', fight: [0, 0, 0], hazard: 'debris', repeat: true, route: true },
  derelict: { name: 'Derelict warship', text: 'A wreck nobody owns: salvage (parts, credits, sometimes a machine), still guarded by its own drones.', fight: [100, 300, 650], hazard: 'debris' },
  babylon: { name: 'The Babylon wreck', text: 'Where Babylon sank: deep salvage, a great machine and her story.', fight: [0, 0, 750], hazard: 'debris' },
  bunker: { name: 'Galt bunker', text: 'Survivors and Galt blueprints behind automated guns.', fight: [120, 250, 550], hazard: 'radiation' },
  den: { name: 'Pirate den', text: 'Where the raiders who hit Eden and its neighbours fly from. Breaking it up is self-defence, not plunder: nothing is taken, but heat falls and raids come less often.', fight: [150, 400, 800], hazard: null },
  outpost: { name: 'Outpost', text: 'Neighbours and traders: a visit brings trade goods, and a wanderer who wants work.', fight: [0, 0, 0], hazard: null, repeat: true },
  listening: { name: 'Directorate listening post', text: 'Its records: a large research haul and the whole chart. Its guard still answers.', fight: [0, 0, 1100], hazard: 'radiation' },
  relief: { name: 'Earth relief station', text: 'Where relief convoys for Earth will dock.', fight: [0, 0, 0], hazard: null },
};
export const HAZARD = { debris: 'debris fields', radiation: 'radiation' };
const RINGS = [
  ['belt', 'comet', 'derelict', 'den', 'outpost', 'relief'],
  ['belt', 'comet', 'derelict', 'den', 'bunker', 'outpost', 'relief'],
  ['babylon', 'listening', 'den', 'derelict', 'bunker', 'belt', 'outpost'],
];
const NAMES = ['Tycho Shoals', 'Harrow Drift', 'Lantern Reach', 'Calder Gap', 'Selene Verge', 'Morrow Fields', 'Quiet Meridian', 'Ashen Narrows',
  'Corvid Wake', 'Halcyon Rise', 'Iron Tithe', 'Weeping Arc', 'Kestrel Run', 'Pale Orchard', 'Saint Brigid\'s Sweep', 'Drowned Choir', 'Cinder Steps',
  'Hollow Crown', 'Long Vigil', 'Thessaly Rim', 'Gannet Deep', 'Oriel Span'];
const STORY = {
  babylon: { title: 'Babylon\'s grave', text: 'The remnant\'s salvage crews found Babylon where she sank, her hull broken open in a slow field of her own plating. '
    + 'Her main cannon was whole, the breech still sealed: whatever ended her, she never fired it. '
    + 'On the bridge a Galt flag is still bolted to the bulkhead, scorched at the edges, and none of the crews would take it down.' },
  listening: { title: 'The listening post', text: 'The post\'s tapes run to the last day of the Directorate: every ship that passed Eden, logged and named. '
    + 'The last entries are orders to stop listening.' },
};
const ok = (msg, extra) => ({ ok: true, msg, ...extra });
const no = (msg) => ({ ok: false, msg });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const between = (rng, [lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));
const round1 = (v) => Math.round(v * 10) / 10;
const TAU = Math.PI * 2;
const angDiff = (a, b) => { const d = Math.abs(a - b) % TAU; return Math.min(d, TAU - d); };

// ---------------------------------------------------------------- the sectors

export function makeSectors(seed) {
  const rng = mulberry32(hashSeed(`${seed}:sectors`)), names = [...NAMES], out = [];
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  RINGS.forEach((list, r) => {
    const sites = [...list], n = sites.length, step = TAU / n, base = rng() * TAU;
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [sites[i], sites[j]] = [sites[j], sites[i]]; }
    const angles = sites.map((_, i) => (base + i * step + (rng() - 0.5) * step * 0.5 + TAU) % TAU);
    // the relief station sits on the Earth side of the chart (angle π/2: straight down)
    const ri = sites.indexOf('relief');
    if (ri >= 0) { let best = 0; angles.forEach((a, i) => { if (angDiff(a, Math.PI / 2) < angDiff(angles[best], Math.PI / 2)) best = i; }); [sites[ri], sites[best]] = [sites[best], sites[ri]]; }
    sites.forEach((site, i) => {
      const s = { id: `s${out.length + 1}`, name: site === 'babylon' ? 'Babylon\'s Grave' : site === 'listening' ? 'Station Vigil' : names.pop(), ring: r + 1, angle: Math.round(angles[i] * 1000) / 1000,
        site, parent: null, known: r === 0, visited: false, cleared: false };
      if (site === 'outpost') s.faction = rng() < 0.5 ? 'union' : 'galt';
      out.push(s);
    });
  });
  // each outer sector hangs off the nearest sector of the ring inside it: visiting that one reveals it
  for (const s of out) if (s.ring > 1) s.parent = out.filter((p) => p.ring === s.ring - 1).sort((a, b) => angDiff(a.angle, s.angle) - angDiff(b.angle, s.angle))[0].id;
  return out;
}

export function ensureExpeditions(state) {
  if (!state.expeditions) state.expeditions = { sectors: makeSectors(state.seed ?? 1), away: [], log: [], next: 1 };
  const e = state.expeditions;
  e.sectors ??= makeSectors(state.seed ?? 1); e.away ??= []; e.log ??= []; e.next ??= 1;
  e.routes ??= []; e.nextRoute ??= 1;   // version 16
  return e;
}
const expOf = (state) => ensureExpeditions(state);
export const sectorOf = (state, id) => expOf(state).sectors.find((s) => s.id === id) || null;
export const densCleared = (state) => (state.expeditions?.sectors || []).filter((s) => s.site === 'den' && s.cleared).length;
export const isAway = (g) => !!g?.away;
export const siteName = (s) => (s.site === 'outpost' ? `${s.faction === 'galt' ? 'Galt' : 'Union'} outpost` : SITES[s.site]?.name || s.site);
export const travelDays = (s) => EXP.travel * s.ring;
// A raider base fights with what is home: × (0.4 + 0.6 × fleet / max) (version 5).
export const strengthOf = (state, s) => {
  if (s.cleared && !SITES[s.site].repeat) return 0;
  const b = baseForSector(state, s.id), f = b && !b.destroyed ? BASE_RAIDS.fleetFight + (1 - BASE_RAIDS.fleetFight) * b.fleet / b.max : 1;
  return Math.round((SITES[s.site].fight[s.ring - 1] || 0) * (state.difficulty === 'easy' ? EXP.easy : 1) * f);
};

// What a visit would bring home (before the dice): { goods, research, pop, machine (a chance), blueprint, wanderer, story, reveal }.
export function lootPlan(state, s) {
  const r = s.ring, L = { goods: {}, research: 0, pop: 0, machine: 0, blueprint: false, wanderer: false, story: null, reveal: 0, heat: 0 };
  const once = !SITES[s.site].repeat && s.cleared;
  L.reveal = expOf(state).sectors.filter((x) => !x.known && (s.site === 'listening' ? true : x.parent === s.id)).length;
  if (once) return L;
  const g = L.goods;
  switch (s.site) {
    case 'belt': g.ore = 80 * r; g.water = 40 * r; break;
    case 'comet': g.water = 120 * r; g.air = 30 * r; break;
    case 'derelict': g.parts = 40 * r; g.credits = 250 * r; L.machine = [0.35, 0.5, 0.75][r - 1]; break;
    case 'babylon': g.parts = 250; g.credits = 2500; L.research = 300; L.machine = 1; L.story = 'babylon'; break;
    case 'bunker': L.pop = 8 * r; L.research = 120 * r; L.blueprint = true; break;
    case 'den': L.heat = EXP.heatCut; break;   // version 16: breaking up a den is defence, not plunder: nothing is taken
    case 'outpost': g.food = 60 * r; g.parts = 20 * r; g.credits = 150 * r; L.wanderer = !s.visited; break;
    case 'listening': L.research = 800; L.story = 'listening'; break;
    case 'relief': g.helium = 20 * r; break;
  }
  return L;
}
export function lootText(L) {
  const out = Object.entries(L.goods).map(([k, n]) => `${n} ${k}`);
  if (L.research) out.push(`${L.research} research`);
  if (L.blueprint) out.push('a Galt blueprint');
  if (L.pop) out.push(`${L.pop} survivors`);
  if (L.machine) out.push(L.machine >= 1 ? 'a machine' : `a machine (${Math.round(L.machine * 100)}%)`);
  if (L.wanderer) out.push('a wanderer for the Lodge');
  if (L.heat) out.push(`heat −${L.heat}, fewer raids (nothing is taken)`);
  if (L.story) out.push('a story');
  if (L.reveal) out.push(`${plural(L.reveal, 'sector')} charted`);
  return out;
}

// ---------------------------------------------------------------- squadrons

// The squadron's leader: the commander named, or the first fit one already leading a machine of it.
function leaderOf(state, gs, key) {
  if (key) return fitCommander(state, key);
  for (const g of gs) { const c = fitCommander(state, g.commander); if (c) return c; }
  return null;
}
function squadWhy(state, s, ids, key) {
  if (!s) return 'There is no such sector.';
  if (!s.known) return 'That sector is not charted yet: visit the sector next to it, nearer Eden.';
  if (SITES[s.site]?.route) return `${s.name} is a mining route now: assign machines to it in the Star chart's Mining routes, and it pays by itself.`;
  if (expOf(state).away.some((e) => e.sector === s.id)) return 'A squadron is already on its way there.';
  if (!ids?.length) return 'Choose guardians for the squadron.';
  if (ids.length > EXP.max) return `A squadron is at most ${EXP.max} machines.`;
  const crew = crewed(state);
  for (const id of ids) {
    const g = state.guardians.find((x) => x.id === id);
    if (!g) return 'That machine is not in the guard.';
    const n = machineOf(state, g.type).name;
    if (g.away) return `The ${n} is away on another expedition.`;
    if (g.hp < maxHp(state, g)) return `The ${n} is damaged: repair it first (a Scrapyard).`;
    if (!crew.has(g.id)) return `The ${n} has no crew: Guardian Barracks crew more machines.`;
  }
  if (key) {
    const c = state.commanders.find((x) => x.key === key);
    if (!c) return 'That commander is not serving in Eden.';
    if (c.injured > 0) return `${COMMANDER[key]?.name || key} is recovering.`;
    const led = state.guardians.find((g) => g.commander === key);
    if (led?.away) return `${COMMANDER[key]?.name || key} is away with another squadron.`;
  }
  return null;
}
// Power with the commander placed on the squadron (on the strongest machine without one), as launch would.
function squadPower(state, gs, key) {
  let lead = null;
  if (key && !gs.some((g) => g.commander === key)) lead = [...gs].filter((g) => !g.commander).sort((a, b) => guardianPower(state, b) - guardianPower(state, a))[0] || null;
  return gs.reduce((t, g) => t + guardianPower(state, g === lead ? { ...g, commander: key } : g), 0);
}
const hazardOf = (state, s, leader) => {
  const kind = s.ring > 1 && !(s.cleared && !SITES[s.site].repeat) ? SITES[s.site].hazard : null;
  if (!kind) return null;
  const need = EXP.hazard.wits[s.ring - 1], wits = leader ? COMMANDER[leader.key]?.wits || 0 : 0;
  return { kind, name: HAZARD[kind], need, wits, avoided: wits > need, hurt: wits > need ? 0 : EXP.hazard.hurt * s.ring, by: leader?.key || null };
};

export function expeditionPreview(state, sectorId, guardianIds = [], commanderKey = null) {
  const s = sectorOf(state, sectorId), why = squadWhy(state, s, guardianIds, commanderKey);
  if (!s) return { ok: false, why };
  const gs = guardianIds.map((id) => state.guardians.find((g) => g.id === id)).filter(Boolean);
  const leader = leaderOf(state, gs, commanderKey), hz = hazardOf(state, s, leader);
  const power = squadPower(state, gs, commanderKey), fight = power * (1 - (hz?.hurt || 0)), strength = strengthOf(state, s);
  const p = strength ? winChance(fight, strength) : 1;
  return { ok: !why, why, sector: s, days: travelDays(s), roundTrip: 2 * travelDays(s), power: Math.round(power), strength, winChance: p,
    hazard: hz, leader: leader?.key || null, loot: lootPlan(state, s), lootText: lootText(lootPlan(state, s)) };
}

export function launchExpedition(state, sectorId, guardianIds = [], commanderKey = null) {
  const s = sectorOf(state, sectorId), why = squadWhy(state, s, guardianIds, commanderKey);
  if (why) return no(why);
  const gs = guardianIds.map((id) => state.guardians.find((g) => g.id === id));
  if (commanderKey && !gs.some((g) => g.commander === commanderKey)) {
    const lead = [...gs].filter((g) => !g.commander).sort((a, b) => guardianPower(state, b) - guardianPower(state, a))[0];
    if (!lead) return no('Every machine of the squadron already has a commander.');
    for (const g of state.guardians) if (g.commander === commanderKey) g.commander = null;
    lead.commander = commanderKey;
  }
  const ex = expOf(state), d = travelDays(s), leader = leaderOf(state, gs, commanderKey);
  const e = { id: ex.next++, sector: s.id, guardians: [...guardianIds], commander: leader?.key || null, leave: state.day, arrive: state.day + d, back: state.day + 2 * d, report: null, recalled: false };
  for (const g of gs) g.away = e.id;
  ex.away.push(e);
  const msg = `A squadron of ${plural(gs.length, 'machine')}${leader ? ` under ${COMMANDER[leader.key]?.name}` : ''} leaves for ${s.name} (${siteName(s)}): ${plural(d, 'day')} out, back about day ${e.back}.`;
  log(state, msg);
  return ok(msg, { expedition: e });
}

export function recallExpedition(state, id) {
  const ex = expOf(state), e = ex.away.find((x) => x.id === id);
  if (!e) return no('No such squadron is away.');
  if (e.report || e.recalled) return no('That squadron is already on its way home.');
  e.peak = round1((state.day - e.leave) / Math.max(1, e.arrive - e.leave) * 100) / 100;   // how far out it got (for the chart)
  e.recalled = true; e.arrive = null; e.turned = state.day;
  e.back = state.day + (state.day - e.leave);
  const s = sectorOf(state, e.sector);
  if (e.back <= state.day) { comeHome(state, e, null); return ok(`The squadron for ${s.name} stands down before it left.`); }
  const msg = `The squadron bound for ${s.name} turns for home: back on day ${e.back}.`;
  log(state, msg);
  return ok(msg);
}

// ---------------------------------------------------------------- arrival and return

const hurtOne = (state, g, frac, rng, lost, canKill = true) => {
  const max = maxHp(state, g), bulwark = COMMANDER[fitCommander(state, g.commander)?.key]?.perk === 'bulwark' ? V3.bulwark : 1;
  g.hp = round1(g.hp - max * frac * bulwark);
  if (!canKill) g.hp = Math.max(round1(max * 0.1), g.hp);
  if (g.hp > 0.05) return;
  lost.push(g.type);
  if (g.commander) {
    const c = state.commanders.find((x) => x.key === g.commander);
    if (c) { c.injured = between(rng, V3.injury); log(state, `${COMMANDER[c.key]?.name} was pulled from the wreck of the ${machineOf(state, g.type).name}: injured for ${c.injured} days.`); }
  }
  state.guardians.splice(state.guardians.indexOf(g), 1);
};

// On arrival: the hazard on the way in, then the fight (if the site has one); the loot is decided here
// and comes home with the squadron.
function arrive(state, e, rng) {
  const s = sectorOf(state, e.sector), gs = state.guardians.filter((g) => g.away === e.id), lost = [];
  const leader = e.commander ? fitCommander(state, e.commander) : null, hz = hazardOf(state, s, leader);
  if (hz?.hurt) for (const g of [...gs]) hurtOne(state, g, hz.hurt * (0.75 + rng() * 0.5), rng, lost, false);
  const strength = strengthOf(state, s), power = gs.reduce((t, g) => t + guardianPower(state, g), 0);
  const p = strength ? winChance(power, strength) : 1, won = !strength || rng() < p;
  if (strength) {
    const share = strength / (strength + power || 1);
    for (const g of state.guardians.filter((x) => x.away === e.id)) {
      hurtOne(state, g, RAID.hurt * share * (won ? 1 : RAID.hurtLost) * (0.5 + rng()), rng, lost);
      if (g.hp > 0.05 && state.guardians.includes(g)) g.level = Math.min(V3.maxLevel, (g.level || 0) + (fitCommander(state, g.commander) ? 2 : 1));
    }
  }
  const plan = lootPlan(state, s), loot = { goods: {}, research: 0, pop: 0, machines: [], blueprint: null, wanderer: null, story: null, reveal: [], heat: 0 };
  if (won) {
    Object.assign(loot.goods, plan.goods);
    loot.research = plan.research; loot.pop = plan.pop; loot.heat = plan.heat; loot.story = plan.story;
    if (plan.machine && rng() < plan.machine) {
      const pool = s.site === 'babylon' ? MACHINES.filter((m) => m.cls === 'ships' && m.hp >= 18 && m.attack > 0 && !m.unique && m.tier <= 3)
        : MACHINES.filter((m) => m.attack > 0 && !m.unique && m.tier <= Math.min(3, s.ring + 1) && m.type !== 79);
      loot.machines.push(pool[Math.floor(rng() * pool.length)].type);
    }
    if (plan.blueprint) loot.blueprint = TECHS.filter((t) => !state.research.done.includes(t.key) && t.needs.every((n) => state.research.done.includes(n))).sort((a, b) => a.cost - b.cost)[0]?.key || null;
    if (plan.wanderer) {
      const pool = WANDERERS.map((w) => w.key).filter((k) => !state.commanders.some((c) => c.key === k) && !state.wanderers.some((w) => w.key === k));
      loot.wanderer = pool.length ? pool[Math.floor(rng() * pool.length)] : null;
    }
  }
  loot.reveal = expOf(state).sectors.filter((x) => !x.known && (won && s.site === 'listening' ? true : x.parent === s.id)).map((x) => x.id);
  e.report = { day: state.day, sector: s.id, name: s.name, site: s.site, ring: s.ring, won, winChance: p, power: Math.round(power), strength, hazard: hz, lost, loot, commander: e.commander };
}

// Goods into the stores; what will not fit is traded at the base price.
function addGoods(state, goods) {
  const cap = storageCaps(state);
  for (const [g, n] of Object.entries(goods)) {
    if (g === 'credits') { state.stock.credits += n; continue; }
    const put = Math.min(n, Math.max(0, Math.floor((cap[g] ?? Infinity) - (state.stock[g] || 0))));
    state.stock[g] = (state.stock[g] || 0) + put;
    state.stock.credits += Math.floor((n - put) * (BASE_PRICE[g] || 1));
  }
}

function comeHome(state, e, ask) {
  const ex = expOf(state), s = sectorOf(state, e.sector), r = e.report;
  ex.away.splice(ex.away.indexOf(e), 1);
  for (const g of state.guardians) if (g.away === e.id) delete g.away;
  if (!r) {   // recalled before it arrived
    const rep = { day: state.day, sector: s.id, name: s.name, site: s.site, ring: s.ring, recalled: true, lost: [], loot: null };
    ex.log.push(rep);
    if (ask) { const p = ask('expedition', `Squadron home from ${s.name}`, `The squadron turned back before it reached ${s.name}. Nothing lost, nothing found.`); p.report = rep; p.speaker = 'sato'; }
    return;
  }
  const L = r.loot, got = [];
  s.visited = true;
  // version 5: a squadron at a raider base's door gets Eden noticed (if the base still stands)
  const base = baseForSector(state, s.id);
  if (base && !r.won) noticeEden(state, base, stateRng(state), `: our squadron came calling at ${s.name}`);
  if (base && r.won) { base.destroyed = true; base.fleet = 0; got.push(`${baseName(base)} is destroyed: no more raids from there`); }
  if (r.won) {
    if (!SITES[s.site].repeat) s.cleared = true;
    addGoods(state, L.goods);
    got.push(...Object.entries(L.goods).map(([k, n]) => `${n} ${k}`));
    if (L.research) { state.research.points += L.research; got.push(`${L.research} research points`); }
    if (L.pop) { state.pop += L.pop; got.push(`${L.pop} survivors who join the colony`); }
    for (const t of L.machines) { addGuardian(state, t, { hp: Math.max(1, Math.round(machineOf(state, t).hp / 2)) }); got.push(`a ${machineOf(state, t).name} (damaged, towed home)`); }
    if (L.blueprint) {
      const t = TECHS.find((x) => x.key === L.blueprint), rs = state.research;
      if (t && !rs.done.includes(t.key)) {
        rs.done.push(t.key); rs.progress[t.key] = t.cost; if (rs.focus === t.key) rs.focus = null;
        for (const k of t.unlocks) if (!state.unlocked.includes(k)) state.unlocked.push(k);
        got.push(`Galt blueprints: ${t.name}`);
      }
    }
    if (L.wanderer) { state.wanderers.push({ key: L.wanderer, until: state.day + V3.stay, asked: 0, loyalty: COMMANDER[L.wanderer]?.loyalty ?? 60 }); got.push(`${COMMANDER[L.wanderer]?.name} comes back with them and takes a room at the Lodge`); }
    if (L.heat) {
      state.raid.heat = Math.max(0, (state.raid.heat || 0) - L.heat);
      if (state.raid.next != null) state.raid.next += Math.round(EXP.raidSlow * 30);
      got.push(`the den is broken: heat −${L.heat}, raids come less often`);
    }
    if (L.story && STORY[L.story]) {
      const st = STORY[L.story];
      r.story = st;
      state.secrets?.journal?.push({ day: state.day, kind: 'expedition', ref: L.story, title: st.title, text: st.text });
    }
  }
  for (const id of L.reveal) { const x = sectorOf(state, id); if (x) x.known = true; }
  if (L.reveal.length) got.push(`${plural(L.reveal.length, 'new sector')} charted`);
  r.back = state.day; r.got = got;
  ex.log.push(r);
  if (ex.log.length > 30) ex.log.splice(0, ex.log.length - 30);
  const hz = r.hazard ? (r.hazard.avoided ? ` ${COMMANDER[r.hazard.by]?.name} took them through the ${r.hazard.name} untouched.` : ` The ${r.hazard.name} on the way in cost hull.`) : '';
  const fight = r.strength ? (r.won ? ` They won the fight (strength ${r.power} against ${r.strength}).` : ` They were beaten off (strength ${r.power} against ${r.strength}) and came home empty-handed.`) : '';
  const lost = r.lost.length ? ` Lost: ${r.lost.map((t) => machineOf(state, t).name).join(', ')}.` : '';
  const text = `The squadron is home from ${s.name} (${siteName(s)}).${hz}${fight}${lost}${got.length ? ` Brought home: ${got.join('; ')}.` : ''}${r.story ? ` ${r.story.text}` : ''}`;
  if (!ask) log(state, text);
  else { const p = ask('expedition', `Squadron home from ${s.name}`, text); p.report = r; p.speaker = 'sato'; }
}

export function expeditionsDay(state, { rng = stateRng(state), ask = null } = {}) {
  const ex = expOf(state);
  routesDay(state);   // version 16
  for (const e of [...ex.away]) {
    if (!e.report && !e.recalled && e.arrive != null && state.day >= e.arrive) arrive(state, e, rng);
    if (state.day >= e.back) comeHome(state, e, ask);
  }
}

// ---------------------------------------------------------------- version 16: mining routes (belts and comets)
// A route: machines assigned to a charted belt or comet stay out there (`away: 'r<id>'`: they do not defend Eden, are
// not repaired, sold or sent anywhere else) and the route pays by itself every ROUTE.every[ring - 1] days: the old
// run's haul × ROUTE.share[n]. No trips, no reports. Unassigning brings them home at once.
const routeOf = (state, id) => expOf(state).routes.find((r) => r.id === id) || null;
export const routeKey = (id) => `r${id}`;
export function routeYield(state, s, n) {
  const g = lootPlan(state, { ...s, cleared: false }).goods, f = ROUTE.share[Math.max(0, Math.min(ROUTE.max, n))] || 0;
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, Math.round(v * f)]).filter(([, v]) => v > 0));
}
function routeWhy(state, s, ids) {
  if (!s) return 'There is no such sector.';
  if (!s.known) return 'That sector is not charted yet: visit the sector next to it, nearer Eden.';
  if (!SITES[s.site]?.route) return 'Only asteroid belts and comets can be mined.';
  if (!ids?.length) return 'Choose machines for the route.';
  const r = expOf(state).routes.find((x) => x.sector === s.id);
  if ((r ? r.guardians.length : 0) + ids.length > ROUTE.max) return `A route takes at most ${ROUTE.max} machines.`;
  const crew = crewed(state);
  for (const id of ids) {
    const g = state.guardians.find((x) => x.id === id);
    if (!g) return 'That machine is not in the guard.';
    const n = machineOf(state, g.type).name;
    if (g.away) return `The ${n} is away already.`;
    if (!crew.has(g.id)) return `The ${n} has no crew: Guardian Barracks crew more machines.`;
    if (g.commander === 'general') return 'The General stays with Eden: choose other machines.';
  }
  return null;
}
// Assign machines to a belt's or comet's route (a new route, or more machines for one already running).
export function assignRoute(state, sectorId, guardianIds = []) {
  const s = sectorOf(state, sectorId), why = routeWhy(state, s, guardianIds);
  if (why) return no(why);
  const ex = expOf(state);
  let r = ex.routes.find((x) => x.sector === s.id), fresh = false;
  if (!r) { r = { id: ex.nextRoute++, sector: s.id, guardians: [], since: state.day, next: state.day + ROUTE.every[s.ring - 1], paid: {}, cycles: 0 }; ex.routes.push(r); fresh = true; }
  for (const id of guardianIds) { const g = state.guardians.find((x) => x.id === id); g.away = routeKey(r.id); r.guardians.push(id); }
  let charted = 0;
  if (!s.visited) {   // the first survey charts the ring beyond, as a visit did
    s.visited = true;
    for (const x of ex.sectors) if (!x.known && x.parent === s.id) { x.known = true; charted++; }
  }
  const y = routeYield(state, s, r.guardians.length);
  const msg = `${fresh ? 'A mining route opens at' : 'More machines join the route at'} ${s.name} (${siteName(s)}): ${plural(r.guardians.length, 'machine')}, ${Object.entries(y).map(([k, v]) => `${v} ${k}`).join(' and ')} every ${ROUTE.every[s.ring - 1]} days.${charted ? ` The survey charts ${plural(charted, 'new sector')}.` : ''}`;
  log(state, msg);
  return ok(msg, { route: r, charted });
}
// Bring a route's machines home (all of them, or one by guardianId); the route closes with its last machine.
export function unassignRoute(state, routeId, guardianId = null) {
  const ex = expOf(state), r = routeOf(state, routeId);
  if (!r) return no('No such route.');
  const going = guardianId == null ? [...r.guardians] : r.guardians.filter((id) => id === guardianId);
  if (!going.length) return no('That machine is not on this route.');
  for (const id of going) { const g = state.guardians.find((x) => x.id === id); if (g && g.away === routeKey(r.id)) delete g.away; }
  r.guardians = r.guardians.filter((id) => !going.includes(id));
  const s = sectorOf(state, r.sector);
  if (!r.guardians.length) ex.routes.splice(ex.routes.indexOf(r), 1);
  const msg = `${plural(going.length, 'machine')} back from the ${s?.name || 'mining'} route${r.guardians.length ? '' : ': the route closes'}.`;
  log(state, msg);
  return ok(msg);
}
// The sim's part: each route pays on its day (machines lost or sold meanwhile are dropped first).
function routesDay(state) {
  const ex = expOf(state);
  for (const r of [...ex.routes]) {
    r.guardians = r.guardians.filter((id) => state.guardians.some((g) => g.id === id && g.away === routeKey(r.id)));
    const s = sectorOf(state, r.sector);
    if (!r.guardians.length || !s) { ex.routes.splice(ex.routes.indexOf(r), 1); continue; }
    if (state.day < r.next) continue;
    const y = routeYield(state, s, r.guardians.length);
    addGoods(state, y);
    for (const [k, v] of Object.entries(y)) r.paid[k] = (r.paid[k] || 0) + v;
    r.cycles++; r.next = state.day + ROUTE.every[s.ring - 1];
  }
}
// The Mining routes panel: the routes running, and the belts and comets charted with none.
export function routeStatus(state) {
  const ex = expOf(state);
  return {
    routes: ex.routes.map((r) => { const s = sectorOf(state, r.sector); return { ...r, name: s.name, site: s.site, ring: s.ring, every: ROUTE.every[s.ring - 1], days: Math.max(0, r.next - state.day), yield: routeYield(state, s, r.guardians.length), full: routeYield(state, s, ROUTE.max) }; }),
    open: ex.sectors.filter((s) => s.known && SITES[s.site]?.route && !ex.routes.some((r) => r.sector === s.id)).map((s) => ({ id: s.id, name: s.name, site: s.site, ring: s.ring, every: ROUTE.every[s.ring - 1], full: routeYield(state, s, ROUTE.max) })),
    machines: state.guardians.filter((g) => typeof g.away === 'string' && g.away.startsWith('r')).length,
  };
}

// The chart's read-out: the sectors with what is known, the squadrons away (with days left and where they are).
export function expeditionStatus(state) {
  const ex = expOf(state);
  return {
    sectors: ex.sectors.map((s) => ({ ...s, siteName: s.known ? siteName(s) : null, strength: s.known ? strengthOf(state, s) : null, days: travelDays(s) })),
    away: ex.away.map((e) => {
      const s = sectorOf(state, e.sector), out = e.arrive != null && state.day < e.arrive;
      const pos = out ? (state.day - e.leave) / (e.arrive - e.leave) : e.recalled && !e.report ? (e.peak || 0) * (e.back - state.day) / Math.max(1, e.back - e.turned)
        : (e.back - state.day) / Math.max(1, e.back - (e.arrive ?? e.leave));
      return { ...e, name: s.name, ring: s.ring, angle: s.angle, outbound: out, left: Math.max(0, e.back - state.day), pos: Math.max(0, Math.min(1, pos)) };
    }),
    log: ex.log.slice(), dens: densCleared(state), routes: routeStatus(state),
  };
}
