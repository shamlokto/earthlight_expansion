// Version 16 (docs/COLONY-V16.md): peaceful expeditions and distress calls. Mining routes (assign, pay with no trips,
// away machines do not defend, unassign, old saves), dens without plunder, the distress calls' state (rare, never two
// at once, the Settings switch, decline costs a little mood, the result: people, commanders, gifts), the seven
// hand-made maps (legal placement, the people reachable, the exits reachable, 10-30 raiders), the missions the colony
// builds, the engine's new rules (vip, civil, trapped, pinned, the convoy objective, keep) and AI-against-AI games of
// every map that finish, with a sensible squadron winning most of them.   node tests/colony-distress.mjs [games]
import { readFileSync } from 'node:fs';
import { newGame, saveState, loadState } from '../js/colony/state.js';
import * as R from '../js/colony/rules.js';
import { dayTick, stateRng } from '../js/colony/sim.js';
import { distressMission, distressCandidates, distressBest, distressSelection, commandDistress, hexDistance } from '../js/colony/battle.js';
import { buildMap, isFrame, SCREEN_COLS, SCREEN_ROWS } from '../js/expansion/mission.js';
import { ExpansionBattle, colonyResult } from '../js/expansion/battle.js';
import { loadExpansionData } from '../js/expansion/data.js';
import { aiTurn } from '../js/game/ai.js';
import { neighbours } from '../js/game/rules.js';
import { portrait } from '../js/expansion/portraits.js';
import { BUILDING } from '../js/colony/data/buildings.js';

let failed = 0, passed = 0;
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log('FAIL', what); } };
const GAMES = +(process.argv[2] || 3);
const { types, tables } = await loadExpansionData();
const noRom = new Proxy({}, { get(_, k) { return () => { throw new Error(`ROM read: ${String(k)}`); }; } });
const MAPS = Object.fromEntries(Object.values(R.CALLS).map((c) => [c.map, JSON.parse(readFileSync(new URL(`../missions/colony/${c.map}`, import.meta.url), 'utf8'))]));
let seed = 7;
Math.random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
const mul = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const count = (list) => list.reduce((t, u) => t + 1 + (u.cargo || []).length, 0);

// ---------------------------------------------------------------- a colony
function colony(n = 0, opts = {}) {
  const s = newGame({ seed: opts.seed || 3, difficulty: opts.difficulty || 'normal' });
  s.pending.length = 0;
  s.stock.credits = 50000; s.stock.parts = 5000;
  for (let i = 0; i < 4; i++) s.buildings.push({ id: s.nextId++, key: 'barracks', x: 0, y: 0, level: 1, mode: null, build: 0, off: false });
  s.buildings.push({ id: s.nextId++, key: 'quarters', x: 0, y: 0, level: 1, mode: null, build: 0, off: false });   // room for two more commanders
  const kinds = opts.kinds || [2, 4, 39, 16, 12, 42, 8, 15, 10, 3];
  for (let i = 0; i < n; i++) R.addGuardian(s, kinds[i % kinds.length], { level: opts.level ?? 4 });
  if (opts.general && s.guardians[0]) R.assignCommander(s, 'general', s.guardians[0].id);
  return s;
}
const tick = (s, n = 1) => { const rng = stateRng(s); for (let k = 0; k < n; k++) dayTick(s, rng); };
const sectorOfType = (s, site, ring) => s.expeditions.sectors.find((x) => x.site === site && (!ring || x.ring === ring));

// ---------------------------------------------------------------- mining routes
{
  const s = colony(6), belt = sectorOfType(s, 'belt', 1), comet = sectorOfType(s, 'comet', 1), ids = s.guardians.map((g) => g.id);
  check(/mining route/i.test(R.launchExpedition(s, belt.id, ids.slice(0, 2)).msg) && /mining route/i.test(R.expeditionPreview(s, comet.id, ids.slice(0, 1)).why), 'routes: no more trips to a belt or a comet');
  check(!R.assignRoute(s, sectorOfType(s, 'derelict', 1).id, ids.slice(0, 1)).ok, 'routes: only belts and comets can be mined');
  check(/at most 3/.test(R.assignRoute(s, belt.id, ids.slice(0, 4)).msg), 'routes: at most three machines a route');
  const before = s.expeditions.sectors.filter((x) => x.known).length, kids = s.expeditions.sectors.filter((x) => x.parent === belt.id).length;
  const a = R.assignRoute(s, belt.id, ids.slice(0, 2));
  check(a.ok && belt.visited && s.expeditions.sectors.filter((x) => x.known).length === before + kids, `routes: the first assignment surveys the belt and charts the ring beyond (${kids})`);
  check(s.guardians.filter((g) => g.away === 'r1').length === 2, 'routes: the machines are away');
  const d = R.defenceOf(s, null);
  check(d.away === 2, `routes: machines on a route do not defend Eden (${d.away} away)`);
  check(/away/.test(R.assignRoute(s, comet.id, ids.slice(1, 2)).msg) && /away/i.test(R.launchExpedition(s, sectorOfType(s, 'outpost', 1).id, ids.slice(0, 1)).msg), 'routes: a machine on a route cannot be sent elsewhere');
  check(!R.sellGuardian(s, ids[0]).ok, 'routes: a machine on a route cannot be sold');
  const y = R.routeYield(s, belt, 2), ore = s.stock.ore, every = R.ROUTE.every[0];
  check(y.ore === Math.round(80 * R.ROUTE.share[2]) && y.water === Math.round(40 * R.ROUTE.share[2]), `routes: two machines bring ${y.ore} ore and ${y.water} water`);
  const pend = s.pending.length;
  tick(s, every - 1);
  check(s.stock.ore - ore < y.ore, 'routes: nothing before the route\'s day');
  tick(s, 1);
  const r = s.expeditions.routes[0];
  check(r.cycles === 1 && r.paid.ore === y.ore && s.pending.length === pend && !s.expeditions.log.length, 'routes: it pays on its day, with no trip and no report');
  tick(s, every);
  check(r.cycles === 2 && r.paid.ore === 2 * y.ore, 'routes: and again every cycle');
  check(R.assignRoute(s, belt.id, ids.slice(2, 3)).ok && r.guardians.length === 3 && R.routeYield(s, belt, 3).ore === 80, 'routes: a third machine joins the route: the full haul');
  check(R.assignRoute(s, comet.id, ids.slice(3, 4)).ok && s.expeditions.routes.length === 2, 'routes: a comet route too');
  const st = R.routeStatus(s);
  check(st.routes.length === 2 && st.machines === 4 && st.routes[0].yield.ore === 80 && st.open.every((x) => ['belt', 'comet'].includes(x.site)), 'routes: the panel\'s read-out');
  check(R.unassignRoute(s, r.id, ids[0]).ok && r.guardians.length === 2 && !s.guardians.find((g) => g.id === ids[0]).away, 'routes: one machine called home');
  check(R.unassignRoute(s, r.id).ok && !s.expeditions.routes.some((x) => x.id === r.id) && s.guardians.filter((g) => g.away).length === 1, 'routes: the route closed, its machines home at once');
  // a machine lost (sold, wrecked) drops off its route; the last one closes it
  const c2 = s.expeditions.routes[0], g2 = s.guardians.find((g) => g.id === c2.guardians[0]);
  s.guardians.splice(s.guardians.indexOf(g2), 1); tick(s);
  check(!s.expeditions.routes.length, 'routes: a route whose machines are gone closes');
  // saves and old saves
  R.assignRoute(s, comet.id, ids.slice(4, 5));
  const back = loadState(saveState(s));
  check(back.expeditions.routes.length === 1 && back.guardians.find((g) => g.id === ids[4]).away === 'r' + s.expeditions.routes[0].id, 'routes: kept in the save');
  const old = colony(2); delete old.expeditions.routes; delete old.expeditions.nextRoute; delete old.distress;
  const up = loadState(saveState(old));
  check(Array.isArray(up.expeditions.routes) && up.expeditions.nextRoute === 1 && up.distress && up.distress.open === null, 'old saves: routes and distress calls added on load');
  // an old save with a squadron already on its way to a belt still comes home with its haul
  const o2 = colony(3), b2 = sectorOfType(o2, 'belt', 1);
  o2.expeditions.away.push({ id: 9, sector: b2.id, guardians: [o2.guardians[0].id], commander: null, leave: o2.day, arrive: o2.day + 4, back: o2.day + 8, report: null, recalled: false });
  o2.guardians[0].away = 9; o2.expeditions.next = 10;
  const ore2 = o2.stock.ore; tick(o2, 8);
  check(!o2.guardians[0].away && o2.stock.ore > ore2 && o2.pending.some((p) => p.kind === 'expedition'), 'old saves: a squadron already bound for a belt still comes home with its haul');
}
// dens: no plunder
{
  const s = colony(6, { kinds: [32] , level: 6 }), den = sectorOfType(s, 'den', 1);
  const L = R.lootPlan(s, den);
  check(!Object.keys(L.goods).length && L.heat > 0 && /nothing is taken/.test(R.lootText(L).join()) && /not plunder/.test(R.SITES.den.text), 'dens: breaking one up takes nothing (heat and raids only)');
  check(/nobody owns/.test(R.SITES.derelict.text) && /nobody owns/.test(R.SITES.belt.text), 'wrecks and belts: nobody owns them');
}

// ---------------------------------------------------------------- the calls
{
  const s = colony(8);
  tick(s, 200);
  check(!s.distress.open && s.distress.since === null, 'calls: none before the Star chart is used');
  const belt = sectorOfType(s, 'belt', 1);
  R.assignRoute(s, belt.id, [s.guardians[7].id]);
  const days = [];
  for (let d = 0; d < 700; d++) {
    tick(s);
    const p = s.pending.find((x) => x.kind === 'distress');
    check(s.pending.filter((x) => x.kind === 'distress').length <= 1, `calls: never two at once (day ${s.day})`);
    if (p) { days.push(s.day); R.answer(s, p.id, 'decline'); }
    s.pending = s.pending.filter((x) => x.kind !== 'neighbour' && x.kind !== 'incident' && x.kind !== 'incidentwarn' && x.kind !== 'petition');
  }
  const gaps = days.slice(1).map((d, i) => d - days[i]);
  console.log(`  calls in 700 days: ${days.length}`);
  check(days.length >= 6 && days.length <= 12 && days[0] - s.distress.since >= 60 && days[0] - s.distress.since <= 91 && gaps.every((g) => g >= 60 && g <= 91), `calls: rare: ${days.length} in 700 days, first ${days[0] - s.distress.since} days after the chart, then every ${Math.min(...gaps)}-${Math.max(...gaps)}`);
  const kinds = s.distress.log.map((e) => e.kind);
  check(kinds.every((k, i) => i === 0 || k !== kinds[i - 1]) && new Set(kinds).size === 3, `calls: all three kinds, never the same twice running (${kinds.join(' ')})`);
  check(s.distress.log.every((e) => e.declined) && s.neighbours.log.some((e) => /did not answer/.test(e.text) && e.delta === R.DISTRESS.decline), 'calls: declining costs a little mood with the caller');
}
{
  // every scenario can be made, on a fitting charted sector
  const s = colony(4), seen = new Set();
  for (const x of s.expeditions.sectors) x.known = true;
  for (let i = 0; i < 80; i++) { s.distress.count = i; const c = R.makeCall(s, mul(i + 1)); seen.add(c.scenario); check(R.CALLS[c.scenario].kind === c.kind && c.people.length === MAPS[c.map].people && c.text && c.title && R.NEIGHBOURS[c.who], `call ${c.scenario}: well formed`); }
  check(seen.size === Object.keys(R.CALLS).length, `calls: every scenario turns up (${[...seen].join(', ')})`);
  check(Object.values(R.CALLS).filter((c) => c.kind === 'defend').length === 2 && Object.values(R.CALLS).filter((c) => c.kind === 'rescue').length === 3 && Object.values(R.CALLS).filter((c) => c.kind === 'escort').length === 2, 'calls: 2 defend, 3 rescue and 2 escort maps');
}
{
  // the Settings switch
  const s = colony(4); R.assignRoute(s, sectorOfType(s, 'belt', 1).id, [s.guardians[0].id]);
  tick(s, 1);
  s.distress.next = s.day + 1; tick(s, 1);
  const p = s.pending.find((x) => x.kind === 'distress');
  check(p && s.distress.open && p.choices.map((c) => c.key).join() === 'decline' && p.call === s.distress.open.id, 'switch: a call arrives (Decline in the event; answering is the picker)');
  check(R.setDistress(s, false).ok && !s.distress.open && !s.pending.some((x) => x.kind === 'distress'), 'switch: off withdraws the open call');
  s.distress.next = s.day + 1; tick(s, 3);
  check(!s.distress.open, 'switch: off, no calls');
  R.setDistress(s, true); s.distress.next = s.day + 1; tick(s, 2);
  check(!!s.distress.open, 'switch: on again, calls come');
}

// ---------------------------------------------------------------- the maps
function terrain(mission) {
  const { header, grid } = buildMap(mission), cols = mission.screensW * SCREEN_COLS, rows = mission.screensH * SCREEN_ROWS;
  const cls = (x, y) => tables.terrain(header[80 + grid[y * 62 + x]]).cls;
  const inb = (x, y) => x >= 1 && y >= 1 && x < cols && y <= rows;
  const can = (type, x, y) => inb(x, y) && !isFrame(x, y, cols, rows) && tables.moveCost(types[type].category, cls(x, y)) !== 0;
  const reach = (cat, from) => {
    const seen = new Set([from.join()]), q = [from];
    for (let i = 0; i < q.length; i++) for (const [a, b] of neighbours(...q[i])) {
      if (!inb(a, b) || seen.has(`${a},${b}`) || tables.moveCost(cat, cls(a, b)) === 0) continue;
      seen.add(`${a},${b}`); q.push([a, b]);
    }
    return seen;
  };
  return { cls, can, reach, cols, rows };
}
for (const [file, m] of Object.entries(MAPS)) {
  const T = terrain(m), seen = new Set(), all = [...m.units, ...m.arrivals.flatMap((a) => a.units.map((u) => ({ ...u, army: a.army })))];
  check(m.screensW === 3 && m.screensH === 2 && m.grid.length === 22 && m.grid.every((r) => r.length === 47) && m.pairs.length <= 80 && m.grid.flat().every((v) => v >= 0 && v < m.pairs.length), `${file}: a 3 x 2 screen map`);
  check(m.units.every((u) => { const k = `${u.x},${u.y}`, ok = !seen.has(k) && T.can(u.type, u.x, u.y); seen.add(k); return ok; }), `${file}: every unit on its own legal hex`);
  check(m.arrivals.every((a) => { const s2 = new Set(); return a.units.every((u) => { const k = `${u.x},${u.y}`, ok = !s2.has(k) && T.can(u.type, u.x, u.y); s2.add(k); return ok; }); }), `${file}: every arrival on its own legal hex`);
  const foes = count(m.units.filter((u) => u.army === 1)) + m.arrivals.reduce((t, a) => t + count(a.units), 0);
  check(foes >= 10 && foes <= 30, `${file}: ${foes} raiders (10-30)`);
  const vips = m.units.filter((u) => u.vip);
  check(vips.length === m.people && vips.length >= 1 && vips.every((u) => u.army === 0 && u.civil && !u.rosterId) && m.objective.keep <= vips.length, `${file}: ${vips.length} people to save, keep ${m.objective.keep}`);
  check(m.home.length >= 24 && m.home.every(([x, y, ships]) => T.can(ships ? 39 : 0, x, y) && !seen.has(`${x},${y}`)) && T.can(0, ...m.generalAt), `${file}: ${m.home.length} start hexes for Eden, ships only where ships stand`);
  check(m.flee && m.noFlee && m.awaitArrivals && (m.objective.kind === 'hold' ? m.objective.turns >= 8 && !m.turnLimit : m.turnLimit >= 14 && m.turnLimit <= 20), `${file}: ${m.objective.kind}, ${m.objective.turns || m.turnLimit} turns, no breaking off`);
  const start = m.home[0].slice(0, 2), craft = T.reach(types[4].category, start), ship = T.reach(types[39].category, start);
  check(all.filter((u) => u.army === 1).every((u) => [[u.x, u.y], ...neighbours(u.x, u.y)].some(([a, b]) => craft.has(`${a},${b}`))), `${file}: every raider's hex can be reached by Eden's craft`);
  check(vips.every((u) => neighbours(u.x, u.y).some(([a, b]) => ship.has(`${a},${b}`) || craft.has(`${a},${b}`))), `${file}: Eden can come alongside every person`);
  if (m.objective.kind === 'convoy') {
    const edge = m.objective.edge, x0 = edge === 'west' ? 1 : T.cols - 1;
    check(vips.every((u) => { const r = T.reach(types[u.type].category, [u.x, u.y]); for (let y = 1; y <= T.rows; y++) if (r.has(`${x0},${y}`)) return true; return false; }), `${file}: every person can reach the ${edge} edge`);
    check(vips.every((u) => !!u.trapped) === (m.kind === 'rescue') && (m.kind === 'escort') === vips.every((u) => !u.trapped && !u.pinned), `${file}: rescue: the people trapped; escort: the convoy free`);
  } else check(vips.every((u) => u.pinned) && m.units.some((u) => u.army === 0 && u.type === 56 && !u.vip), `${file}: defend: transports pinned, the station's control on the map`);
}

// ---------------------------------------------------------------- the missions the colony builds
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const loader = async (f) => MAPS[f.split('/').pop()];
function callState(scenario, n = 10, opts = {}) {
  const s = colony(n, opts);
  for (const x of s.expeditions.sectors) x.known = true;
  const C = R.CALLS[scenario], sec = s.expeditions.sectors.find((x) => C.sites.includes(x.site) && x.ring === (opts.ring || 1)) || s.expeditions.sectors.find((x) => C.sites.includes(x.site));
  let call = null;
  for (let i = 1; !call || call.scenario !== scenario; i++) { s.distress.count = i; call = R.makeCall(s, mul(i), C.kind); if (i > 400) throw new Error(`no ${scenario}`); }
  s.distress.open = call;
  const p = R.addPending(s, 'distress', call.title, call.text, [{ key: 'decline', label: 'Decline' }]); p.call = call.id;
  return { s, call };
}
{
  const { s, call } = callState('pilot', 14, { general: true });
  const cands = distressCandidates(s);
  check(cands.length === 14 && cands.some((c) => c.general) && !distressBest(s).includes(s.guardians[0].id) && distressBest(s).length === 12, 'picker: every crewed machine at home; the General\'s left out of the opening choice');
  check(!distressSelection(s, []).ok && distressSelection(s, [s.guardians[3].id]).ok, 'picker: at least one machine');
  const m = distressMission(s, MAPS[call.map], call, s.guardians.map((g) => g.id));
  const mine = m.units.filter((u) => u.rosterId !== undefined), T = terrain(m), used = new Set();
  check(mine.length === 14 && m.general && m.units.every((u) => { const k = `${u.x},${u.y}`, ok = !used.has(k) && T.can(u.type, u.x, u.y); used.add(k); return ok; }), 'mission: the squadron placed legally, the General flying');
  check(m.units.filter((u) => u.vip).map((u) => u.name).join() === call.people.map((p) => p.name).join() && /Farrow/.test(m.units.find((u) => u.vip).name), 'mission: the people named');
  check(m.colony.battle === 'distress' && m.colony.call === call.id && m.colony.people.length === 1 && !('home' in m) && !('people' in m), 'mission: tagged for the colony');
  const far = callState('pilot', 4, { ring: 3 }), easy = callState('pilot', 4, { difficulty: 'easy' });
  const lv = (mm) => mm.units.filter((u) => u.army === 1).map((u) => u.level);
  const base = lv(distressMission(callState('pilot', 4).s, MAPS[call.map], call, null)), f = lv(distressMission(far.s, MAPS[far.call.map], far.call, null)), e = lv(distressMission(easy.s, MAPS[easy.call.map], easy.call, null));
  check(f.every((v, i) => v === Math.min(9, base[i] + far.call.ring - 1)) && e.every((v, i) => v === Math.max(0, base[i] - 2)), `mission: raiders +1 level a ring out (ring ${far.call.ring}), Easy two lower`);
  const r = await commandDistress(s, () => {}, loader, s.guardians.slice(1, 5).map((g) => g.id));
  check(r.ok && s.distress.fighting === call.id && !s.pending.some((x) => x.kind === 'distress') && JSON.parse(store.get('el-colony-raid')).colony.battle === 'distress', 'command: the mission stored, the call being fought, the event closed');
  check((await commandDistress(s, () => {}, loader, [s.guardians[6].id])).ok === false, 'command: not twice');
}

// ---------------------------------------------------------------- the engine's new rules
{
  const { s, call } = callState('hulk', 3);
  const m = distressMission(s, MAPS[call.map], call, null);
  const b = new ExpansionBattle(noRom, m, types, { tables });
  const boat = b.units.find((u) => u.vip), raider = b.units.find((u) => u.army === 1);
  check(boat.trapped && boat.civil && b.movePoints(boat) === 0 && !b.weaponsAgainst(boat, raider).length, 'engine: a trapped boat neither moves nor fires');
  raider.x = boat.x + 1; raider.y = boat.y;
  check(!b.weaponsAgainst(raider, boat).length, 'engine: nobody fires on a prisoner');
  const g = b.units.find((u) => u.rosterId !== undefined), spot = neighbours(boat.x, boat.y).find(([x, y]) => !b.unitAt(x, y) && b.tables.moveCost(b.type(g).category, b.cls(x, y)) !== 0);
  g.x = spot[0]; g.y = spot[1]; b.move(g, ...spot);
  check(!boat.trapped && b.movePoints(boat) > 0 && b.log.some((e) => e.kind === 'freed' && e.u === boat), 'engine: a machine alongside frees it');
  check(b.counterWeapon(raider, boat, types[raider.type].weapons.find((w) => w && w.power)) === null, 'engine: a civilian never fires back');
  // off the west edge: it leaves the map; all the living people off: won
  for (const v of b.vips()) { v.trapped = false; v.x = 2; v.y = 2 + 2 * b.vips().indexOf(v); }
  for (const v of b.vips()) b.move(v, 1, v.y);
  check(b.vips().every((v) => v.escaped) && b.winner() === 0 && b.result.reason === 'rescued', 'engine: the people off the edge: won');
  const res = colonyResult(b, true);
  check(res.battle === 'distress' && res.vips === 3 && res.rescued.length === 3 && res.rescued.join() === call.people.map((p) => p.name).join(), 'engine: the result names the people saved');
  // too few left: lost
  const b2 = new ExpansionBattle(noRom, m, types, { tables });
  b2.vips()[0].hp = 0; b2.vips()[1].hp = 0; b2.result = null;
  check(b2.winner() === 1 && b2.result.reason === 'vips', 'engine: fewer than `keep` people alive: lost');
  // defend: pinned transports are targets, the hold wins
  const dc = callState('haven', 4), dm = distressMission(dc.s, MAPS[dc.call.map], dc.call, null), b3 = new ExpansionBattle(noRom, dm, types, { tables });
  const tr = b3.vips()[0], r3 = b3.units.find((u) => u.army === 1);
  check(tr.pinned && b3.movePoints(tr) === 0, 'engine: a loading transport cannot move');
  r3.x = tr.x + 1; r3.y = tr.y;
  check(!tr.trapped && tr.civil && b3.damage(r3, tr, types[r3.type].weapons.find((w) => w && w.power)) <= Math.floor(new ExpansionBattle(noRom, { ...dm, units: dm.units.map((u) => ({ ...u, civil: false })) }, types, { tables }).damage(r3, { ...tr, civil: false }, types[r3.type].weapons.find((w) => w && w.power)) / 2) + 1, 'engine: raiders may fire on the transports; the people take half damage');
  b3.turn = 11; b3.result = null;
  check(b3.winner() === 0 && b3.result.reason === 'held', 'engine: holding to the end wins');
}

// ---------------------------------------------------------------- the results back in the colony
{
  const { s, call } = callState('pilot', 6);
  s.distress.fighting = call.id; s.pending.length = 0;
  const union = s.neighbours.moods.union, pop = s.pop, ids = s.guardians.map((g) => g.id);
  check(R.resolveDistressBattle(s, { battle: 'siege', won: true }).ok === false, 'result: the wrong battle is refused');
  const r = R.resolveDistressBattle(s, { battle: 'distress', call: call.id, won: true, reason: 'rescued', vips: 1, rescued: ['Lt. Ines Farrow'], enemiesDestroyed: 12, guardians: [{ id: ids[0], hp: 0.5, lost: false }, { id: ids[1], hp: 0, lost: true }] });
  const ev = s.pending.find((p) => p.kind === 'distressresult');
  check(r.ok && !s.distress.open && !s.distress.fighting && s.guardians.length === 5, 'result: applied, the lost machine gone');
  check(s.commanders.some((c) => c.key === 'r_farrow') && s.distress.met.r_farrow === s.day && /Farrow joins/.test(ev.text), 'result: the pilot joins Eden\'s commanders');
  check(s.neighbours.moods.union === union + R.DISTRESS.won.caller && s.pop === pop, `result: the Union is grateful (+${R.DISTRESS.won.caller})`);
  check(ev && ev.result.people[0].saved && ev.speaker === 'sato' && ev.tone === 'good', 'result: the window names the people saved');
  // a pilot met is not offered again: another call names someone else
  s.distress.count = 9; const again = R.makeCall(s, () => 0.1, 'rescue');
  check(!again.people.some((p) => p.key === 'r_farrow'), 'result: a commander who joined is not rescued twice');
  // survivors: colonists
  const h = callState('hulk', 6); h.s.distress.fighting = h.call.id;
  const pop2 = h.s.pop, names = h.call.people.map((p) => p.name);
  R.resolveDistressBattle(h.s, { battle: 'distress', call: h.call.id, won: true, rescued: names.slice(0, 2), guardians: [] });
  check(h.s.pop === pop2 + 2 * R.CALLS.hulk.pop, `result: the survivors saved join Eden (${h.s.pop - pop2} colonists)`);
  // a gift: the escort's first win always brings the Lantern of Thanks' blueprint
  const a = callState('ark', 6); a.s.distress.fighting = a.call.id;
  check(!a.s.unlocked.includes('thankslantern') && /gift/.test(R.placeCheck(a.s, 'thankslantern', 0, 0) || ''), 'gift: the Lantern of Thanks is locked at first');
  R.resolveDistressBattle(a.s, { battle: 'distress', call: a.call.id, won: true, rescued: a.call.people.map((p) => p.name), guardians: [] });
  check(a.s.unlocked.includes('thankslantern') && a.s.distress.gifts === 1 && BUILDING.thankslantern.one, 'gift: the blueprint given in thanks (one Lantern only)');
  const n2 = callState('narrows', 6); n2.s.distress.fighting = n2.call.id; const g0 = n2.s.guardians.length;
  R.resolveDistressBattle(n2.s, { battle: 'distress', call: n2.call.id, won: true, rescued: n2.call.people.map((p) => p.name), guardians: [] });
  const gift = n2.s.guardians.at(-1);
  check(n2.s.guardians.length === g0 + 1 && R.DISTRESS.machines.includes(gift.type) && gift.free > 0, `gift: a rare machine given freely (${R.machineOf(n2.s, gift.type).name})`);
  // lost: nobody joins, nothing else lost
  const l = callState('den', 6); l.s.distress.fighting = l.call.id; const galt = l.s.neighbours.moods.galt;
  R.resolveDistressBattle(l.s, { battle: 'distress', call: l.call.id, won: false, reason: 'vips', guardians: [] });
  check(!l.s.commanders.some((c) => c.key === 'r_lund') && l.s.neighbours.moods.galt === galt && l.s.pending.some((p) => p.kind === 'distressresult' && p.tone === 'bad'), 'result: lost: the scientist does not come, the event says so');
  // a full officers' mess: the rescued commander waits at the Lodge
  const f = callState('den', 6); f.s.distress.fighting = f.call.id;
  while (f.s.commanders.length < R.commanderCap(f.s)) f.s.commanders.push({ key: `w_x${f.s.commanders.length}`, loyalty: 50, injured: 0 });
  R.resolveDistressBattle(f.s, { battle: 'distress', call: f.call.id, won: true, rescued: ['Dr. Keziah Lund'], guardians: [] });
  check(f.s.wanderers.some((w) => w.key === 'r_lund'), 'result: no room among the commanders: she waits at the Lodge');
  // the faces: every rescued commander has an SVG bust
  check(R.RESCUED_COMMANDERS.length === 4 && R.RESCUED_COMMANDERS.every((c) => /<svg/.test(portrait(c.svg))), 'faces: four rescued commanders, each with an SVG portrait');
}

// ---------------------------------------------------------------- AI against AI
// Both sides the Union AI. Eden plays as a careful player would: the people move themselves (towards the exit edge,
// away from danger, by the harness; the AI never moves them), the nearest machine goes alongside each trapped one,
// and the rest fight (escorts and defenders on a leash: they fight what comes within 7 hexes of the people, and
// close up on them otherwise).
function edgeDist(b, u, edge) {
  const t = b.type(u), cat = t.moveCat ?? t.category, d = new Map(), q = [];
  for (let y = 1; y <= b.info.rows; y++) { const x = edge === 'west' ? 1 : b.info.cols - 1; if (b.tables.moveCost(cat, b.cls(x, y)) !== 0) { d.set(`${x},${y}`, 0); q.push([x, y]); } }
  for (let i = 0; i < q.length; i++) { const [x, y] = q[i], n = d.get(`${x},${y}`) + 1; for (const [a, c] of neighbours(x, y)) { if (!b.inBounds(a, c) || d.has(`${a},${c}`) || b.tables.moveCost(cat, b.cls(a, c)) === 0) continue; d.set(`${a},${c}`, n); q.push([a, c]); } }
  return (x, y) => d.get(`${x},${y}`) ?? 999;
}
// steps from each hex to a hex beside `v`, over the terrain u crosses
function pathDist(b, u, v) {
  const t = b.type(u), cat = t.moveCat ?? t.category, d = new Map(), q = [];
  for (const [x, y] of neighbours(v.x, v.y)) if (b.inBounds(x, y) && b.tables.moveCost(cat, b.cls(x, y)) !== 0) { d.set(`${x},${y}`, 0); q.push([x, y]); }
  for (let i = 0; i < q.length; i++) { const [x, y] = q[i], n = d.get(`${x},${y}`) + 1; for (const [a, c] of neighbours(x, y)) { if (!b.inBounds(a, c) || d.has(`${a},${c}`) || b.tables.moveCost(cat, b.cls(a, c)) === 0) continue; d.set(`${a},${c}`, n); q.push([a, c]); } }
  return (x, y) => d.get(`${x},${y}`) ?? 999;
}
// the people head for the exit, carefully: away from raiders, sheltering by friends (also right after the AI's
// machines have freed someone, as a player would)
function vipsMove(b, o) {
  const foes = b.alive(1).filter((e) => e.x > 0), guards = b.units.filter((u) => u.army === 0 && !u.vip && u.hp > 0 && u.x > 0 && !u.carrier);
  for (const v of b.vips().filter((x) => x.hp > 0 && !x.escaped && !x.trapped && !x.pinned)) {
    if (v.moved) continue;
    const dist = edgeDist(b, v, o.edge), danger = (x, y) => foes.filter((e) => hexDistance(e, { x, y }) <= 5).length, friends = (x, y) => guards.filter((g) => hexDistance(g, { x, y }) <= 2).length;
    const val = (x, y) => dist(x, y) * 10 + danger(x, y) * 40 - friends(x, y) * 3;
    let best = null, bv = val(v.x, v.y);
    for (const k of b.reachable(v).keys()) { const [x, y] = k.split(',').map(Number), vv = val(x, y); if (vv < bv) { bv = vv; best = [x, y]; } }
    if (best) b.move(v, ...best);
    if (b.winner() !== null) return;
  }
}
function edenPlays(b, m) {
  const o = m.objective, vips = b.vips().filter((v) => v.hp > 0 && !v.escaped);
  const guards = () => b.units.filter((u) => u.army === 0 && !u.vip && u.hp > 0 && u.x > 0 && !u.carrier && b.type(u).move > 0);
  const foes = b.alive(1).filter((e) => e.x > 0);
  for (const v of vips) v.hold = 99;
  // every machine: the AI fights with it only when a raider is close (6 hexes); otherwise it moves with the group
  for (const u of guards()) { u.hold = 99; u.wakes = true; u.engaged = foes.some((e) => hexDistance(e, u) <= 6); }
  const trapped = vips.filter((x) => x.trapped);
  // rescue: the group closes on the first trapped person, the nearest machine goes alongside
  if (trapped.length) {
    const v = trapped[0], gs = guards().filter((u) => !u.moved);
    const lead = gs.sort((p, q) => pathDist(b, p, v)(p.x, p.y) - pathDist(b, q, v)(q.x, q.y))[0];
    const step = (u, floor) => {
      const pd = pathDist(b, u, v);
      let best = null, bd = pd(u.x, u.y);
      for (const k of b.reachable(u).keys()) { const [x, y] = k.split(',').map(Number), dd = pd(x, y); if (dd < bd && dd >= floor && !(x === v.x && y === v.y)) { bd = dd; best = [x, y]; } }
      if (best) b.move(u, ...best);
    };
    // the rear's progress this turn sets how far ahead the others may go (a player keeps the group together)
    const rear = Math.max(...gs.filter((u) => !u.engaged).map((u) => pathDist(b, u, v)(u.x, u.y) - b.type(u).move), 0);
    for (const u of gs) if (!u.engaged || u === lead) step(u, u === lead && rear <= 4 ? 0 : Math.max(0, rear - 3));
  }
  if (o.kind === 'convoy') vipsMove(b, o);
  if (b.winner() !== null) return;
  // no one trapped: the guard keeps a leash round the people (defend, escort, and a rescue on the way home)
  if (trapped.length) return;
  const anchors = b.vips().filter((v) => v.hp > 0 && !v.escaped && v.x > 0);
  if (!anchors.length) return;
  const near = (u) => Math.min(...anchors.map((a) => hexDistance(a, u)));
  const threat = foes.some((e) => near(e) <= 7);
  for (const u of guards()) {
    u.engaged = threat && near(u) <= 9;
    if (u.moved || near(u) <= 3 || foes.some((e) => hexDistance(e, u) <= 2)) continue;
    let to = null, d = near(u);
    for (const k of b.reachable(u).keys()) { const [x, y] = k.split(',').map(Number), dk = near({ x, y }); if (dk < d && dk >= 1) { d = dk; to = [x, y]; } }
    if (to) b.move(u, ...to);
  }
}
function play(m) {
  const b = new ExpansionBattle(noRom, m, types, { tables });
  let guard = 0;
  while (b.winner() === null && guard++ < 60) {
    if (b.army === 0) edenPlays(b, m);
    if (b.winner() !== null) break;
    for (const _ of aiTurn(b)) if (b.winner() !== null) break;
    if (b.army === 0 && m.objective.kind === 'convoy' && b.winner() === null) vipsMove(b, m.objective);
    if (b.winner() !== null) break;
    b.endTurn();
  }
  return b;
}
const SQUADS = {
  sensible: { n: 12, level: 6, kinds: [2, 73, 39, 16, 12, 42, 9, 15, 4, 3, 31, 70] },   // twelve machines, level 6, a mix
  small: { n: 4, level: 2, kinds: [0, 1, 8, 9] },                               // four light machines, level 2
};
const tally = {}, turns = {};
for (const [scenario, C] of Object.entries(R.CALLS)) {
  for (const [label, sq] of Object.entries(SQUADS)) {
    seed = 7;
    for (let i = 0; i < GAMES; i++) {
      const { s, call } = callState(scenario, sq.n, { level: sq.level, kinds: sq.kinds, seed: 20 + i });
      const m = distressMission(s, MAPS[C.map], call, null), b = play(m), w = b.winner(), res = colonyResult(b, w === 0);
      const k = `${scenario} ${label}`; (tally[k] ??= []).push(w === 0 ? 'W' : `L:${b.result?.reason}`); (turns[k] ??= []).push(b.turn);
      check(w === 0 || w === 1, `${k} #${i}: the game ends (${b.result?.reason}, turn ${b.turn})`);
      check(res.battle === 'distress' && res.vips === call.people.length && res.guardians.length === m.units.filter((u) => u.rosterId !== undefined).length && res.guardians.every((g) => g.hp >= 0 && g.hp <= 1) && (w !== 0 || res.rescued.length >= m.objective.keep), `${k} #${i}: a well-formed result`);
      if (w === 0) { const t = structuredClone(s); t.distress.fighting = call.id; check(R.resolveDistressBattle(t, res).ok, `${k} #${i}: the colony takes the result`); }
    }
  }
}
console.log('  AI against AI (W won, L lost: why):'); for (const k of Object.keys(tally)) console.log(`    ${k.padEnd(18)} ${tally[k].join(' ')}   turns ${turns[k].join(',')}`);
for (const scenario of Object.keys(R.CALLS)) {
  const w = tally[`${scenario} sensible`].filter((x) => x === 'W').length;
  check(w >= Math.ceil(GAMES * 2 / 3), `AI: a sensible squadron (12, level 6) wins ${scenario} most of the time (${w}/${GAMES})`);
  check(turns[`${scenario} sensible`].every((t) => t <= 20), `AI: ${scenario} is a short battle (${turns[`${scenario} sensible`].join(', ')} turns)`);
}
check(Object.keys(tally).some((k) => / small$/.test(k) && tally[k].some((x) => x !== 'W')), 'AI: a weak squadron can lose');

console.log(`colony-distress: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
