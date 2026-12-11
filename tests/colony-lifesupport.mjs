// Version 14 (docs/COLONY-V14.md): life support at scale. Owner (2026-12-11): "the basics is limiting and i kept
// building tonnes of big farms and air and water facilities." The Vertical Farm, Water Works and Atmosphere Processor
// upgrade twice in place (×2, ×3), four at the top in a square merge into a Biosphere Ring, Hydro Spire or Breath of
// Eden (the four ×1.5, a small area perk), three closed-loop techs cut every colonist's needs, Arcologies and the
// Spin-Gravity Ring recycle their residents' water and air, and a full Garden District its homes' air. Last, a coarse
// count: how many life-support plants a 20,000-colonist Eden needs, before and after.
//   node tests/colony-lifesupport.mjs
import { existsSync } from 'node:fs';
import { newGame, saveState, loadState } from '../js/colony/state.js';
import * as R from '../js/colony/rules.js';
import { dayTick, stateRng } from '../js/colony/sim.js';
import { BUILDING, NEEDS, LIFE_MEGA } from '../js/colony/data/buildings.js';
import { TECH, TECHS } from '../js/colony/data/tech.js';
import { kitParts, kitHeight } from '../js/colony/view3d/kits.js';
import { MANIFEST } from '../js/colony/art.js';
import { helpHtml, HELP_SECTIONS } from '../js/colony/ui.js';

let passed = 0, failed = 0;
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log('FAIL', what); } };
const LS = ['vertfarm', 'waterworks', 'atmoproc'];
const GOOD = { vertfarm: 'food', waterworks: 'water', atmoproc: 'air' };
const MEGA_NAME = { vertfarm: 'Biosphere Ring', waterworks: 'Hydro Spire', atmoproc: 'Breath of Eden' };

function colony(seed = 1, difficulty = 'normal') {
  const s = newGame({ seed, difficulty });
  s.stock.credits = 1e6; s.stock.parts = 1e5; s.stock.alloy = 1e5; s.pending.length = 0; s.options.raids = false;
  return s;
}
function learn(s, ...keys) {
  for (const k of keys) {
    if (!s.research.done.includes(k)) s.research.done.push(k);
    for (const u of TECH[k].unlocks) if (!s.unlocked.includes(u)) s.unlocked.push(u);
  }
}
const raw = (s, key, x, y, extra = {}) => { const b = { id: s.nextId++, key, x, y, level: 1, mode: null, build: 0, off: false, ...extra }; s.buildings.push(b); return b; };
const mirrors = (s, n) => { for (let k = 0; k < n; k++) raw(s, 'sunmirror', 2 * k, 0); };
const square = (s, key, x, y, level = 3) => [[0, 0], [3, 0], [0, 3], [3, 3]].map(([dx, dy]) => raw(s, key, x + dx, y + dy, { level }));
const BASE = { vertfarm: 800, waterworks: 1800, atmoproc: 1800 };

// ---------------------------------------------------------------- data
{
  for (const k of LS) {
    const L = BUILDING[k].levels, g = GOOD[k];
    check(L.length === 4 && L[3].mega === 4 && !L[0].cost && L[1].upTech === 'stackedls' && L[2].upTech === 'edenls', `${k}: three levels and a merged one, gated by Stacked and Eden-scale Life Support`);
    check(R.spec({ key: k, level: 2 }).makes[g] === BASE[k] * 2 && R.spec({ key: k, level: 3 }).makes[g] === BASE[k] * 3 && R.spec({ key: k, level: 4 }).makes[g] === BASE[k] * 3 * LIFE_MEGA,
      `${k}: ×2, ×3, and merged ×${3 * LIFE_MEGA} (${[1, 2, 3, 4].map((l) => R.spec({ key: k, level: l }).makes[g]).join(' / ')} ${g})`);
    check([L[1], L[2]].every((l) => l.cost.credits > 0 && l.cost.parts > 0 && l.cost.alloy > 0), `${k}: upgrades cost credits, parts and alloy`);
    check(BUILDING[k].size === 3 && R.topLevelOf(k) === 3 && R.megaLevelOf(k, 4) === 4, `${k}: same 3×3 footprint, top level 3, merged level 4`);
    check(R.spec({ key: k, level: 4 }).levelName === MEGA_NAME[k] && R.spec({ key: k, level: 4 }).service > 0, `${k}: merges into the ${MEGA_NAME[k]}, which gives homes in range happiness`);
  }
  const v14 = TECHS.filter((t) => t.ver === 14);
  check(v14.length === 5 && v14.every((t) => t.needs.every((n) => TECH[n])), `version 14: five techs (${v14.map((t) => t.name).join(', ')})`);
  check(['food', 'water', 'air'].every((g) => v14.some((t) => t.effects?.some((e) => e.kind === 'need' && e.key === g && e.mult >= 0.85 && e.mult <= 0.9))), 'a closed-loop tech each for food, water and air, cutting 10–15%');
  const slots = ['deep-tray-farm', 'agri-spire', 'biosphere-ring', 'reclamation-plant', 'aquifer-tower', 'hydro-spire', 'electrolysis-hall', 'sky-lung', 'breath-of-eden'];
  check(slots.every((n) => MANIFEST[`card/lvl-${n}`] && existsSync(new URL(`../tools/art/colony/prompts/card-lvl-${n}.txt`, import.meta.url))), 'card slots and prompts for the new levels and the megastructures');
  check(HELP_SECTIONS.some(([id]) => id === 'lifesupport') && /Life support at scale/.test(helpHtml(() => null, null)) && /Biosphere Ring/.test(helpHtml(() => null, null)), 'How to play: Life support at scale');
  // 3D: taller per level; the merged kit is drawn by the lead only, over the 6×6 block, taller still
  for (const k of LS) {
    const h = [1, 2, 3].map((l) => kitHeight(kitParts(k, l)));
    const m = kitParts(k, 4, null, { id: 1, mega: { lead: 1, n: 4, x: 0, y: 0, w: 6, h: 6 } });
    check(h[0] < h[1] && h[1] < h[2] && kitHeight(m) > h[2] && kitParts(k, 4, null, { id: 2, mega: { lead: 1, n: 4 } }).length === 0, `${k}: kits rise with the level (${h.map((v) => v.toFixed(1)).join(' → ')}), the ${MEGA_NAME[k]} ${kitHeight(m).toFixed(1)}, drawn by the lead only`);
  }
}

// ---------------------------------------------------------------- upgrades: gated, paid, and they multiply output
{
  const s = colony(1);
  learn(s, 'vertfarm', 'waterworks', 'atmoproc');
  const b = raw(s, 'vertfarm', 20, 20);
  let r = R.upgrade(s, b.id);
  check(!r.ok && /Stacked Life Support/.test(r.msg), `level 2 waits on the tech ("${r.msg}")`);
  learn(s, 'stackedls');
  const c0 = s.stock.credits, a0 = s.stock.alloy;
  r = R.upgrade(s, b.id);
  check(r.ok && b.level === 2 && b.build > 0 && s.stock.credits < c0 && s.stock.alloy < a0, `with it: an upgrade to a Deep-Tray Farm, paid in credits and alloy, a crew's work (${r.msg})`);
  b.build = 0;
  r = R.upgrade(s, b.id);
  check(!r.ok && /Eden-scale Life Support/.test(r.msg), 'level 3 waits on Eden-scale Life Support');
  learn(s, 'arcology', 'edenls');
  r = R.upgrade(s, b.id); b.build = 0;
  check(r.ok && b.level === 3 && R.spec(b).levelName === 'Agri-Spire', 'then an Agri-Spire');
  r = R.upgrade(s, b.id);
  check(!r.ok && /four .* square .* Biosphere Ring/.test(r.msg) && b.level === 3, `no upgrade past the top: it merges instead ("${r.msg}")`);
  check(R.lifeInfo(s, b).atTop && !R.lifeInfo(s, b).merged, 'the inspector reads it as at the top level');
  // output in the real sim: the farm's food at levels 1 and 3 (all else equal)
  const food = (level) => {
    const u = colony(2);
    learn(u, 'vertfarm');
    u.pop = 3000; mirrors(u, 6);
    if (level) raw(u, 'vertfarm', 20, 20, { level });
    u.stock.water = 5000;
    dayTick(u, stateRng(u));
    return u.stats.last.produced.food || 0;
  };
  const f0 = food(0), f1 = food(1) - f0, f2 = food(2) - f0, f3 = food(3) - f0;
  check(Math.abs(f2 / f1 - 2) < 0.02 && Math.abs(f3 / f1 - 3) < 0.02, `in a day of the sim, food ×2 and ×3 on the same footprint (${f1.toFixed(0)} → ${f2.toFixed(0)} → ${f3.toFixed(0)})`);
}

// ---------------------------------------------------------------- megastructures: four in a square merge, and split
{
  const s = colony(3), said = [];
  learn(s, 'vertfarm', 'waterworks', 'atmoproc', 'stackedls', 'arcology', 'edenls');
  const ring = square(s, 'vertfarm', 20, 20), lone = raw(s, 'vertfarm', 26, 20, { level: 3 });
  const pair = [raw(s, 'waterworks', 40, 20, { level: 3 }), raw(s, 'waterworks', 43, 20, { level: 3 })];
  const low = square(s, 'atmoproc', 20, 40); low[3].level = 2;
  R.megaDay(s, (k, t) => said.push(t));
  check(ring.every((b) => b.level === 4 && b.mega?.n === 4 && b.mega.lead === ring[0].id && b.mega.w === 6 && b.mega.h === 6), `four Agri-Spires in a square merge into a Biosphere Ring (levels ${ring.map((b) => b.level)})`);
  check(lone.level === 3 && !lone.mega, 'a fifth beside them does not');
  check(pair.every((b) => b.level === 3 && !b.mega), 'two side by side do not: life support merges only four at a time');
  check(low.every((b) => !b.mega), 'a square with one Electrolysis Hall in it does not');
  check(said.some((t) => /Four Agri-Spires have joined into a Biosphere Ring: 14,400 food a day/.test(t)), `the moment is announced (${said[0]})`);
  const total = ring.reduce((t, b) => t + R.spec(b).makes.food, 0);
  check(total === 4 * 2400 * 1.5, `its food is the four ×1.5: ${total}`);
  check(R.lifeInfo(s, ring[2]).merged && R.lifeInfo(s, ring[2]).name === 'Biosphere Ring', 'the inspector reads the megastructure');
  // the area perk: homes in range are happier and worth more
  const home = raw(s, 'habitat', 27, 30);
  check(R.serviceAt(s, home, 'vertfarm') === 4, 'a home within reach gets +4 happiness from it');
  check(R.SERVICE_KINDS.some((k) => k.key === 'vertfarm' && k.life), 'it counts among the services (so land value too)');
  // the other two merge the same way
  const hs = square(s, 'waterworks', 40, 30), be = square(s, 'atmoproc', 50, 40);
  said.length = 0;
  R.megaDay(s, (k, t) => said.push(t));
  check(hs.every((b) => b.level === 4 && R.spec(b).levelName === 'Hydro Spire') && be.every((b) => b.level === 4 && R.spec(b).levelName === 'Breath of Eden'), 'Aquifer Towers into a Hydro Spire, Sky Lungs into the Breath of Eden');
  check(said.some((t) => /into a Hydro Spire: 32,400 water/.test(t)) && said.some((t) => /into the Breath of Eden: 32,400 air/.test(t)), `both announced (${said.join(' | ')})`);
  // save and load keep it; a day of the sim keeps it and counts its food
  const back = loadState(saveState(s));
  check(back.buildings.filter((b) => b.key === 'vertfarm' && b.mega).length === 4, 'save and load keep the megastructure');
  s.pop = 6000; mirrors(s, 10); s.stock.water = 20000;
  dayTick(s, stateRng(s));
  check(ring.every((b) => b.level === 4) && s.stats.last.produced.food > 2400 * 4 * 1.4, `it stands through a day of the sim and feeds (${Math.round(s.stats.last.produced.food)} food)`);
  // a member demolished: the rest split back at once; a member moved: the same
  said.length = 0;
  const r = R.demolish(s, ring[3].id);
  check(r.ok && ring.slice(0, 3).every((b) => b.level === 3 && !b.mega), 'one demolished: the others are Agri-Spires again');
  const m = R.move(s, hs[1].id, hs[1].x, hs[1].y + 12);
  if (m.ok) check(hs.every((b) => b.level === 3 && !b.mega), 'one moved: the Hydro Spire splits back');
  else { hs[1].x += 12; R.megaDay(s, (k, t) => said.push(t)); check(hs.every((b) => b.level === 3 && !b.mega) && said.some((t) => /split back into Aquifer Towers/.test(t)), `one out of place: the Hydro Spire splits back (${said.at(-1)})`); }
  // out of action for 30 days: it splits back too
  be[0].off = true;
  for (let k = 0; k < R.MEGA.splitDays - 1; k++) R.megaDay(s, () => {});
  check(be.every((b) => b.level === 4), `a tower switched off: it holds for ${R.MEGA.splitDays - 1} days`);
  said.length = 0;
  R.megaDay(s, (k, t) => said.push(t));
  check(be.every((b) => b.level === 3 && !b.mega) && said.some((t) => /Breath of Eden split back into Sky Lungs/.test(t)), `after ${R.MEGA.splitDays}, it splits back (${said[0]})`);
}

// ---------------------------------------------------------------- closed loops: techs, recycling homes, Garden Districts
{
  const s = colony(4);
  s.pop = 10000;
  const n0 = R.colonistNeed(s);
  check(n0.food === 10000 && n0.water === 10000 && n0.air === 10000, 'no loops closed: one of each per colonist');
  learn(s, 'vertfarm', 'waterworks', 'atmoproc', 'stackedls', 'closedfood');
  check(Math.abs(R.colonistNeed(s).food - 8500) < 1e-6 && R.colonistNeed(s).water === 10000, 'Closed-loop Kitchens: food −15%, nothing else');
  learn(s, 'closedwater', 'closedair');
  const n1 = R.colonistNeed(s);
  check(Math.abs(n1.water - 8800) < 1e-6 && Math.abs(n1.air - 8800) < 1e-6, 'Total Water Recovery and Bioregenerative Air: −12% each');
  // a stacked effect multiplies (the rules' techEffect): a hypothetical second food loop
  TECH.closedfood.effects.push({ kind: 'need', key: 'food', mult: 0.9 });
  check(Math.abs(R.colonistNeed(s).food - 10000 * 0.85 * 0.9) < 1e-6, 'cuts multiply together');
  TECH.closedfood.effects.pop();
  // in the sim's needs step: the colonists eat 15% less
  const eat = (techs) => {
    const u = colony(5);
    u.pop = 200; learn(u, ...techs);
    const cap = R.storageCaps(u);
    for (const g of ['food', 'water', 'air']) u.stock[g] = cap[g];
    u.buildings = u.buildings.filter((b) => !BUILDING[b.key].makes?.food && b.key !== 'canteen');
    dayTick(u, stateRng(u));
    return u.stats.last.consumed.food;
  };
  const e0 = eat([]), e1 = eat(['vertfarm', 'waterworks', 'atmoproc', 'stackedls', 'closedfood']);
  check(Math.abs(e1 / e0 - 0.85) < 0.02, `a day of the sim: 200 colonists eat ${e0.toFixed(0)}, then ${e1.toFixed(0)} with Closed-loop Kitchens`);
  // Arcologies and the Spin-Gravity Ring recycle part of their residents' water and air
  const a = colony(6);
  a.buildings = a.buildings.filter((b) => !(R.spec(b).housing > 0));
  raw(a, 'arcology', 20, 20); a.pop = 1500;
  const na = R.colonistNeed(a);
  check(Math.abs(na.water - 1500 * 0.8) < 1e-6 && Math.abs(na.air - 1500 * 0.8) < 1e-6 && na.food === 1500, `an Arcology's 1,500 residents need a fifth less water and air (${na.water}, ${na.air}), the same food`);
  learn(a, 'vertfarm', 'waterworks', 'atmoproc', 'stackedls', 'closedwater');
  check(Math.abs(R.colonistNeed(a).water - 1500 * 0.8 * 0.88) < 1e-6, 'and the closed loop on top: ×0.88 again');
  const sr = colony(7);
  sr.buildings = sr.buildings.filter((b) => !(R.spec(b).housing > 0));
  raw(sr, 'spinring', 60, 2, { level: 4 }); sr.pop = 8000;
  check(Math.abs(R.colonistNeed(sr).air - 8000 * 0.75) < 1e-6, `the Spin-Gravity Ring: a quarter less (${R.colonistNeed(sr).air})`);
  sr.pop = 4000;   // half full: half its beds, half the saving
  check(Math.abs(R.colonistNeed(sr).water - (4000 - 4000 * 0.25)) < 1e-6, 'counted by the residents actually living there');
  // a Garden District at tier 3 cuts its homes' air
  const g = colony(8);
  const c = g.chambers.find((k) => k.status === 'open' && !k.deck);
  const homes = g.buildings.filter((b) => R.spec(b).housing > 0);
  g.pop = homes.reduce((t, b) => t + R.spec(b).housing, 0);
  const air0 = R.colonistNeed(g).air, m = R.mapOf(g, 'main');
  const inC = homes.filter((b) => (b.deck || 'main') === 'main' && m.ch[b.y * m.w + b.x] === c.id).reduce((t, b) => t + R.spec(b).housing, 0);
  c.district = { theme: 'garden', since: 0, fill: 0.6, tier: 2 };
  check(R.colonistNeed(g).air === air0, 'a Garden District below its top tier: no air saved');
  c.district.tier = 3;
  check(inC > 0 && Math.abs(R.colonistNeed(g).air - (air0 - inC * 0.2)) < 1e-6 && R.homeSavings(g).by.some((x) => /Garden District/.test(x.label)), `at tier 3 (75% built to fit) its homes (${inC} of ${air0} beds) breathe a fifth less (${air0} → ${R.colonistNeed(g).air})`);
}

// ---------------------------------------------------------------- 20,000 colonists: how many life-support plants?
// The plan: for each good, the fewest plants of the best kind on hand that make the need, with the plants' own water.
// Before version 14: level-1 plants, no loops closed. After: every version 14 tech, Agri-Spires / Aquifer Towers /
// Sky Lungs and their megastructures (as many squares of four as fit the need, the rest single towers), homes that do
// not recycle (the conservative case: no Arcologies, no Ring, no Garden District). Both are then run in the real sim
// for a day, from empty stores, to show the plants really keep 20,000 alive on Normal.
function plan(s, after) {
  const pop = 20000, nm = R.diffOf ? R.diffOf(s).need : 1;
  let chamberAir = 0;
  for (const c of s.chambers) if (c.status === 'open') chamberAir += c.tiles / 100;
  const cn = R.colonistNeed(s, pop);
  const need = { food: cn.food * nm, water: cn.water * nm, air: (cn.air + chamberAir) * nm };
  const lv = after ? 3 : 1, out = {};
  const count = (key, g, want) => {
    const one = R.spec({ key, level: lv }).makes[g], four = after ? R.spec({ key, level: 4 }).makes[g] * 4 : Infinity;
    let rings = after ? Math.floor(want / four) : 0, rest = Math.max(0, want - (rings ? rings * four : 0)), singles = Math.ceil(rest / one);
    if (after && singles >= 4) { rings++; singles = 0; }   // a full square beats four single towers
    return { rings, singles, n: rings * 4 + singles };
  };
  out.vertfarm = count('vertfarm', 'food', need.food);
  out.atmoproc = count('atmoproc', 'air', need.air);
  const usesOf = (key, c) => c.rings * 4 * (R.spec({ key, level: after ? 4 : 1 }).uses?.water || 0) + c.singles * (R.spec({ key, level: lv }).uses?.water || 0);
  out.waterworks = count('waterworks', 'water', need.water + usesOf('vertfarm', out.vertfarm) + usesOf('atmoproc', out.atmoproc));
  out.total = out.vertfarm.n + out.atmoproc.n + out.waterworks.n;
  out.need = need;
  return out;
}
function runPlan(after) {
  const s = colony(9, 'normal');
  learn(s, 'vertfarm', 'waterworks', 'atmoproc');
  if (after) learn(s, ...TECHS.filter((t) => t.ver === 14).map((t) => t.key), 'arcology');
  const p = plan(s, after);
  s.buildings = s.buildings.filter((b) => !BUILDING[b.key].makes || !['food', 'water', 'air'].some((g) => BUILDING[b.key].makes[g]));
  let y = 4;
  for (const key of LS) {   // a row of squares, then a row of single towers, per kind (raw: the sim does not mind where)
    for (let k = 0; k < p[key].rings; k++) square(s, key, 2 + 7 * k, y, 3);
    y += 7;
    for (let k = 0; k < p[key].singles; k++) raw(s, key, 2 + 4 * (k % 30), y + 4 * Math.floor(k / 30), { level: after ? 3 : 1 });
    y += 4 * Math.ceil(p[key].singles / 30) + 1;
  }
  R.megaDay(s, () => {});
  s.pop = 20000; mirrors(s, 20);
  for (const g of ['food', 'water', 'air']) s.stock[g] = 0;
  s.flags.short = { food: 0, water: 0, air: 0, power: 0 };
  dayTick(s, stateRng(s));
  const merged = s.buildings.filter((b) => b.mega).length;
  return { p, met: s.stats.last.met, merged };
}
{
  const before = runPlan(false), after = runPlan(true), b = before.p, a = after.p;
  const line = (p) => `${p.vertfarm.n} farms, ${p.waterworks.n} water, ${p.atmoproc.n} air = ${p.total}`;
  console.log(`  20,000 colonists on Normal: before ${line(b)} (needs ${Math.round(b.need.food)} food, ${Math.round(b.need.water)} water, ${Math.round(b.need.air)} air)`);
  console.log(`                              after  ${line(a)} (needs ${Math.round(a.need.food)} food, ${Math.round(a.need.water)} water, ${Math.round(a.need.air)} air); megastructures: ${a.vertfarm.rings} Biosphere Ring, ${a.waterworks.rings} Hydro Spire, ${a.atmoproc.rings} Breath of Eden`);
  check(before.met.food && before.met.water && before.met.air, 'before: the plan keeps 20,000 fed, watered and breathing in the sim');
  check(after.met.food && after.met.water && after.met.air, 'after: so does the far smaller plan');
  check(after.merged === 4 * (a.vertfarm.rings + a.waterworks.rings + a.atmoproc.rings) && after.merged >= 8, `after: its squares really merged (${after.merged} towers in megastructures)`);
  check(b.total >= 45 && a.total <= 16 && a.total * 3 <= b.total, `a 20,000 Eden needs far fewer life-support plants: ${b.total} → ${a.total}`);
}

console.log(`colony-lifesupport: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
