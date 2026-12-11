// Version 17 (docs/COLONY-V17.md): auto-supply and the Colony Overview. Owner (2026-12-11): the late game should be about
// designing the city, not chores ("i kept building tonnes of big farms and air and water facilities"). With Settings ›
// Auto-supply life support on, the planners upgrade or build food, water, air and power ahead of a forecast shortage, at
// normal cost, keeping a reserve; off, they never act.
//   node tests/colony-autosupply.mjs
import { newGame, saveState, loadState } from '../js/colony/state.js';
import * as R from '../js/colony/rules.js';
import { dayTick, stateRng } from '../js/colony/sim.js';
import { BUILDING, BUILDINGS } from '../js/colony/data/buildings.js';
import { TECHS } from '../js/colony/data/tech.js';
import { advise } from '../js/colony/goals.js';
import { AUTO, PRODUCERS, setAutoSupply, setAutoGood, forecast, planGood, buildChoices, plannerSpot, autoSupplyDay } from '../js/colony/autosupply.js';
import { overview } from '../js/colony/overview.js';
import { helpHtml, HELP_SECTIONS } from '../js/colony/ui.js';

let passed = 0, failed = 0;
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log('FAIL', what); } };
const LS = new Set(Object.values(PRODUCERS).flat());
const lifeKeys = (s) => s.buildings.filter((b) => LS.has(b.key)).map((b) => `${b.id}:${b.key}:${b.level}`).sort().join(',');

function colony(seed, { open = 3 } = {}) {
  const s = newGame({ seed, difficulty: 'normal' });
  const land = s.chambers.find((c) => c.status === 'open'), links = R.chamberLinks(s);
  for (const id of [...(links.get(land.id) || [])].slice(0, open)) { const c = R.chamberOf(s, id); c.status = 'open'; c.work = 0; c.breaches = []; }
  for (const d of s.secrets?.dangers || []) d.done = true;
  s.research.done = TECHS.map((t) => t.key);
  s.unlocked = BUILDINGS.filter((d) => !d.fixed && !d.rank && !d.gift).map((d) => d.key);
  s.flags.unlock80 = true;
  Object.assign(s.options, { raids: false, incidents: false, petitions: false, neighbours: false });
  s.pending.length = 0;
  return s;
}
const raw = (s, key, x, y, extra = {}) => { const b = { id: s.nextId++, key, x, y, level: 1, mode: null, build: 0, off: false, ...extra }; s.buildings.push(b); return b; };

// A growing colony: the script builds only homes (and keeps the treasury generous); life support is the planners' job.
function grow(seed, on, days = 200) {
  const s = colony(seed), rng = stateRng(s);
  setAutoSupply(s, on);
  const short = { food: 0, water: 0, air: 0, power: 0 }, pop0 = s.pop;
  let manual = 0;
  for (let day = 0; day < days; day++) {
    s.stock.credits = Math.max(s.stock.credits, 30000); s.stock.parts = Math.max(s.stock.parts, 3000); s.stock.alloy = Math.max(s.stock.alloy || 0, 2000);
    s.pending.length = 0;
    const housing = s.buildings.reduce((t, b) => t + (R.spec(b).housing || 0), 0);
    if (housing < s.pop * 1.15 + 150) {
      const key = s.pop > 600 ? 'towerblock' : 'habitat', cc = s.buildings.find((b) => b.key === 'command');
      const p = R.findSpot(s, key, { score: (x, y) => Math.abs(x - cc.x) + Math.abs(y - cc.y), free: true });
      if (p && R.build(s, key, p.x, p.y).ok && LS.has(key)) manual++;
    }
    dayTick(s, rng);
    if (day >= 10) for (const g of Object.keys(short)) if (s.stats.last.met?.[g] === false) short[g]++;
  }
  return { s, short, pop0, manual, life: s.buildings.filter((b) => LS.has(b.key)) };
}

// ---------------------------------------------------------------- off: never acts
{
  const off = grow(3, false, 120);
  const startLife = lifeKeys(colony(3));
  check(lifeKeys(off.s) === startLife && !off.s.buildings.some((b) => b.planned != null) && !(off.s.autosupply?.actions?.length),
    `off (the default): the planners never build or upgrade, even while the colony goes short (air short ${off.short.air} days)`);
  check(newGame({ seed: 1 }).options.autoSupply !== true, 'auto-supply is off in a new colony');
}

// ---------------------------------------------------------------- on: a growing colony stays supplied for 200 days
{
  const on = grow(3, true, 200), s = on.s;
  const worst = Math.max(...Object.values(on.short));
  console.log(`  growing colony, 200 days: ${on.pop0} → ${s.pop} colonists; short days ${JSON.stringify(on.short)}; planners' actions ${s.autosupply.actions.length}+ (${on.life.length} producers standing)`);
  check(s.pop >= on.pop0 * 4, `the colony grows (${on.pop0} → ${s.pop})`);
  check(on.short.food === 0 && on.short.water === 0 && on.short.air === 0, `food, water and air never short after day 10 (${JSON.stringify(on.short)})`);
  check(on.short.power <= 5, `power short on at most 5 days of 190 (${on.short.power})`);
  check(on.manual === 0 && s.buildings.filter((b) => b.planned != null).length >= 6, `no life support built by hand; the planners did it (${s.buildings.filter((b) => b.planned != null).length} planned buildings)`);
  check(s.log.some((l) => /^Planners: .+ \((food|water|air|power) /.test(l.text)), 'each action is logged: "Planners: … (food short in … / power short …)"');
  check(s.autosupply.actions.every((a) => a.text.startsWith('Planners: ') && ['food', 'water', 'air', 'power'].includes(a.good)), 'the actions are listed for the Overview');
  // at most one action per good every AUTO.every days
  const byGood = {};
  let spaced = true;
  for (const a of s.autosupply.actions) { if (byGood[a.good] != null && a.day - byGood[a.good] < AUTO.every) spaced = false; byGood[a.good] = a.day; }
  check(spaced, `at most one action per good every ${AUTO.every} days`);
  // never too big: nothing like a Vertical Farm for a few hundred colonists
  check(!on.life.some((b) => b.planned != null && ['vertfarm', 'waterworks', 'atmoproc', 'sunmirror'].includes(b.key) && b.planned < 60), 'no megaproject-sized plant for a small colony');
  // the planned buildings stand on allowed spots and in open chambers
  check(on.life.filter((b) => b.planned != null).every((b) => { const w = R.placeCheck(s, b.key, b.x, b.y, { ignore: b.id, free: true, deck: R.deckOf(b) }); return w == null; }), 'every planned building stands where the rules allow it');
  // undo: a planners' build is demolished under the normal rules
  const a = s.autosupply.actions.slice().reverse().find((x) => x.kind === 'build' && s.buildings.some((b) => b.id === x.id));
  const cr = s.stock.credits, r = R.demolish(s, a.id);
  check(r.ok && !s.buildings.some((b) => b.id === a.id) && s.stock.credits > cr, `Undo: "${a.text}" demolished, half back (${r.msg})`);
  // save and load keep the setting and the log
  const t = loadState(saveState(s));
  check(t.options.autoSupply === true && t.autosupply.actions.length === s.autosupply.actions.length, 'save and load keep auto-supply and its actions');
}

// ---------------------------------------------------------------- upgrades before new buildings
{
  const s = colony(4, { open: 1 });
  setAutoSupply(s, true);
  Object.assign(s.stock, { credits: 50000, parts: 5000, alloy: 2000, food: 2500 });
  const cc = s.buildings.find((b) => b.key === 'command');
  const p = R.findSpot(s, 'vertfarm', { free: true, score: (x, y) => Math.abs(x - cc.x) + Math.abs(y - cc.y) });
  const vf = raw(s, 'vertfarm', p.x, p.y);
  s.pop = 900;
  s.stats.last = { produced: { food: 1300 }, consumed: { food: 900 }, met: {} };   // a surplus of 400 a day
  check(!forecast(s, 'food').short && planGood(s, 'food') === null && vf.level === 1, 'a comfortable surplus: the planners do nothing');
  s.stats.last = { produced: { food: 815 }, consumed: { food: 900 }, met: {} };   // falling by 85 a day
  s.stock.food = 1000;   // 11 days left
  const fc = forecast(s, 'food');
  check(fc.short && /short in 11 days/.test(fc.why), `then food short in 11 days (${fc.why})`);
  // a life-support plant keeps working at its old level while it is upgraded: the upgrade comes first, even short
  const before = s.buildings.length;
  let a = planGood(s, 'food');
  check(a?.kind === 'upgrade' && vf.level === 2 && vf.build > 0 && vf.upFrom === 1 && s.buildings.length === before, `upgrade preferred over a new building, even 11 days from empty: ${a?.text}`);
  check(R.active(vf) && R.spec(vf).makes.food === 800, 'the farm keeps making 800 food a day while it becomes a Deep-Tray Farm');
  check(/^Planners: Vertical Farm upgrading to Deep-Tray Farm \(food short in 11 days\)\.$/.test(a?.text || ''), `the log line names the upgrade and the forecast (${a?.text})`);
  check(planGood(s, 'food') === null, 'and not again the same day (one action per good every few days)');
  s.autosupply.last = {};
  check(Math.abs(forecast(s, 'food').delta - (815 - 900 + 800)) < 1, `the upgrade under way counts for what it adds (${forecast(s, 'food').delta})`);
  // the soon window: no shortage within 15 days, a thin surplus: an upgrade, never a new building
  const w = colony(9, { open: 1 });
  setAutoSupply(w, true);
  Object.assign(w.stock, { credits: 50000, parts: 5000, alloy: 2000, food: 2500 });
  const wp = R.findSpot(w, 'vertfarm', { free: true });
  const wf = raw(w, 'vertfarm', wp.x, wp.y);
  w.stock.food = 14000; w.stats.last = { produced: { food: 1200 }, consumed: { food: 1600 }, met: {} };   // 35 days left
  const n0 = w.buildings.length;
  check(!forecast(w, 'food').short && forecast(w, 'food').soon && planGood(w, 'food')?.kind === 'upgrade' && wf.level === 2 && w.buildings.length === n0, 'within 45 days: the planners upgrade ahead of the need');
  w.stock.food = 30000; w.stats.last = { produced: { food: 1500 }, consumed: { food: 1700 }, met: {} }; w.autosupply.last = {}; wf.build = 0; delete wf.upFrom; wf.level = 3;
  check(planGood(w, 'food') === null && w.buildings.length === n0, 'falling slowly with 150 days in store and no upgrade left: no new building yet');
  // a tech not known: no upgrade to that level; the planners build, beside the farm, toward a Biosphere Ring square
  const u = colony(5, { open: 1 });
  setAutoSupply(u, true);
  u.research.done = u.research.done.filter((k) => k !== 'stackedls');
  Object.assign(u.stock, { credits: 50000, parts: 5000, alloy: 2000, food: 20000 });
  const q = R.findSpot(u, 'vertfarm', { free: true, score: (x, y) => -x - y });
  const v2 = raw(u, 'vertfarm', q.x, q.y);
  u.stats.last = { produced: { food: 815 }, consumed: { food: 2200 }, met: {} };   // short in 14 days
  const b = planGood(u, 'food');
  check(b?.kind === 'build' && v2.level === 1, `without Stacked Life Support the planners build instead (${b?.text})`);
  const built = u.buildings.at(-1);
  check(built.key === 'vertfarm' && [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, 3], [3, -3], [-3, -3]].some(([dx, dy]) => built.x === v2.x + dx && built.y === v2.y + dy),
    `the new farm goes beside the old one, toward a Biosphere Ring square (${v2.x},${v2.y} → ${built.x},${built.y})`);
}

// ---------------------------------------------------------------- working while upgrading (rules.js, sim.js)
{
  const day = (s) => { s.pending.length = 0; dayTick(s, stateRng(s)); return s.stats.last.produced.food || 0; };
  const base = () => {
    const s = colony(10, { open: 1 });
    Object.assign(s.stock, { credits: 50000, parts: 5000, alloy: 2000, food: 3000, water: 3000, air: 3000 });
    s.pop = 300; s.housing = 400;
    for (let k = 0; k < 2; k++) { const m = R.findSpot(s, 'sunmirror', { free: true }); raw(s, 'sunmirror', m.x, m.y); }
    const p = R.findSpot(s, 'vertfarm', { free: true });
    return { s, vf: raw(s, 'vertfarm', p.x, p.y) };
  };
  const A = base(), none = base();
  none.s.buildings.splice(none.s.buildings.indexOf(none.vf), 1);
  const r = R.upgrade(A.s, A.vf.id);
  check(r.ok && /keeps working at level 1/.test(r.msg), `a manual upgrade says so (${r.msg})`);
  const fNone = day(none.s), fUp = day(A.s);
  check(fUp - fNone > 400 && A.vf.level === 2 && A.vf.build > 0, `a Vertical Farm mid-upgrade still makes food at level 1 (${Math.round(fUp - fNone)} a day more than without it)`);
  A.vf.build = 1;
  day(A.s);
  check(A.vf.build === 0 && A.vf.upFrom === undefined && R.spec(A.vf).makes.food === 1600, 'when the work is done the new level takes over (1,600)');
  // an old save with a plant mid-upgrade (no upFrom): it works at the level below until done
  const B = base();
  B.vf.level = 2; B.vf.build = 6;
  const t = loadState(saveState(B.s));
  const fOld = day(t), tv = t.buildings.find((x) => x.id === B.vf.id);
  check(tv.upFrom === 1 && fOld - day(none.s) > 400, 'an old save\'s plant mid-upgrade keeps working at the level below');
  // other buildings stop while they are upgraded, as before
  const ry = R.findSpot(A.s, 'repairyard', { free: true }), y = raw(A.s, 'repairyard', ry.x, ry.y);
  R.upgrade(A.s, y.id);
  check(y.build > 0 && y.upFrom === undefined && !R.active(y), 'a Repair Yard still stops while it is upgraded');
  check(R.keepsWorking('vertfarm') && R.keepsWorking('waterworks') && R.keepsWorking('atmoproc') && R.keepsWorking('solar') && !R.keepsWorking('habitat') && !R.keepsWorking('repairyard') && !R.keepsWorking('ark'), 'which plants keep working: food, water, air and power producers only');
  // a plant upgrading to level 3 does not join a square before it is finished
  const M = colony(11, { open: 1 });
  M.stock.alloy = 5000;
  const sq = R.findSpot(M, 'vertfarm', { free: true, score: (x, y) => x + y });
  const four = [[0, 0], [3, 0], [0, 3], [3, 3]].map(([dx, dy]) => raw(M, 'vertfarm', sq.x + dx, sq.y + dy, { level: 3 }));
  four[3].build = 5; four[3].upFrom = 2;
  if (four.every((b) => !R.placeCheck(M, 'vertfarm', b.x, b.y, { ignore: b.id, free: true }))) {
    for (let k = 0; k < 3; k++) { M.pending.length = 0; dayTick(M, stateRng(M)); }
    check(!four.some((b) => b.mega), 'a square with one plant still upgrading does not merge yet');
  } else check(true, 'square spot unavailable on this map (skipped)');
}

// ---------------------------------------------------------------- a big colony over 1,000 days: up to level 3, then a megastructure
// (generous treasury, all techs, homes built by the script; the planners do all the life support from one plant of each)
{
  const s = newGame({ seed: 5, difficulty: 'normal' });
  for (const c of s.chambers) if (R.deckOf(c) === 'main') { c.status = 'open'; c.work = 0; }
  for (const d of s.secrets?.dangers || []) d.done = true;
  s.research.done = TECHS.map((t) => t.key);
  s.unlocked = BUILDINGS.filter((d) => !d.fixed && !d.rank && !d.gift).map((d) => d.key);
  s.flags.unlock80 = true; s.options.raids = false; s.pending.length = 0; s.tax = 0.1;
  Object.assign(s.stock, { food: 3000, water: 3000, air: 3000, credits: 1e6, parts: 1e5, alloy: 1e5 });
  const place = (key, lv = 1) => { const p = R.findSpot(s, key, { free: true }); if (!p) return null; R.build(s, key, p.x, p.y); const b = s.buildings.at(-1); b.build = 0; b.level = lv; return b; };
  for (let k = 0; k < 8; k++) place('repairyard', 3);
  for (let k = 0; k < 6; k++) place('arcology');
  for (const k of ['vertfarm', 'waterworks', 'atmoproc']) place(k, 3);
  for (let k = 0; k < 8; k++) place('sunmirror');
  for (let k = 0; k < 4; k++) { place('granary'); place('warehouse'); }
  s.pop = 6000;
  setAutoSupply(s, true);
  const rng = stateRng(s), short = { food: 0, water: 0, air: 0, power: 0 };
  let megaAt = null, manual = 0;
  for (let day = 0; day < 1000; day++) {
    s.stock.credits = Math.max(s.stock.credits, 2e5); s.stock.parts = Math.max(s.stock.parts, 2e4); s.stock.alloy = Math.max(s.stock.alloy || 0, 1e4);
    s.pending.length = 0;
    const housing = s.buildings.reduce((t, b) => t + (R.spec(b).housing || 0), 0);
    if (housing < s.pop * 1.1 + 1500 && s.buildings.filter((b) => b.build > 0 && b.key === 'arcology').length < 3) { const p = R.findSpot(s, 'arcology', { free: true }); if (p) { R.build(s, 'arcology', p.x, p.y); manual++; } }
    dayTick(s, rng);
    if (day >= 60) for (const g of Object.keys(short)) if (s.stats.last.met?.[g] === false) short[g]++;
    if (megaAt == null && s.buildings.some((b) => b.mega && ['vertfarm', 'waterworks', 'atmoproc'].includes(b.key))) megaAt = s.day;
  }
  const ls = s.buildings.filter((b) => ['vertfarm', 'waterworks', 'atmoproc'].includes(b.key));
  const ups = s.autosupply.actions.filter((a) => a.kind === 'upgrade').length;
  console.log(`  big colony, 1,000 days: 6,000 → ${s.pop} colonists; short days after day 60 ${JSON.stringify(short)}; big plants ${ls.map((b) => `${b.key} L${b.level}${b.mega ? '*' : ''}`).join(', ')}; megastructure on day ${megaAt}`);
  check(s.pop >= 12000, `the colony more than doubles (${s.pop})`);
  check(ls.filter((b) => b.level >= 3).length >= 6, `the planners raise plants to level 3 (${ls.filter((b) => b.level >= 3).length} at level 3 or merged)`);
  check(megaAt != null, `four planned farms in a square merge into a megastructure (day ${megaAt})`);
  check(short.food + short.water + short.air <= 15 && short.power <= 10, `supplied after day 60: ${JSON.stringify(short)}`);
  check(s.autosupply.actions.length >= 10, `the planners did it (${s.autosupply.actions.length} kept in the list, ${ups} of them upgrades)`);
}

// ---------------------------------------------------------------- the reserve
{
  const s = colony(6, { open: 1 });
  setAutoSupply(s, true);
  s.stats.last = { produced: { air: 30 }, consumed: { air: 80 }, met: {} };
  s.stock.air = 200;
  Object.assign(s.stock, { credits: AUTO.reserve.credits + 100, parts: 500 });
  const before = s.buildings.length, cr = s.stock.credits;
  const a = planGood(s, 'air');
  console.log('  reserve:', a?.text); check(a?.kind === 'build' && s.stock.credits >= AUTO.reserve.credits, `a cheap plant that keeps the reserve is built (${a?.text}; ${s.stock.credits} credits left)`);
  s.buildings.splice(before);
  s.stock.credits = AUTO.reserve.credits + 20; s.autosupply.last = {};
  const n = planGood(s, 'air');
  console.log('  note:', n?.note); check(n?.note && s.buildings.length === before && s.stock.credits === AUTO.reserve.credits + 20, `below the reserve nothing is bought (${n?.note})`);
  check(advise(s).some((x) => /planners cannot cover the air shortage/.test(x.text)), 'and the advisor says so');
  s.stock.credits = cr; s.stock.parts = AUTO.reserve.parts + 2; s.autosupply.last = {};
  const pr = planGood(s, 'air');
  check(s.stock.parts >= AUTO.reserve.parts && (pr?.note || (BUILDING[pr.key].cost.parts || 0) === 0), `the parts reserve is kept too (${pr?.note || pr?.text})`);
  s.buildings.splice(before);
  // per-good toggles
  s.stock.parts = 500; s.autosupply.last = {};
  setAutoGood(s, 'air', false);
  const n1 = s.autosupply.actions.length;
  check(!autoSupplyDay(s).some((x) => x.good === 'air') && !s.autosupply.actions.slice(n1).some((x) => x.good === 'air'), 'a good left out in Settings is left alone');
}

// ---------------------------------------------------------------- choices and spots
{
  const s = colony(7);
  const small = buildChoices(s, 'food', 12, 40).map((c) => c.key), big = buildChoices(s, 'food', 600, 3000).map((c) => c.key);
  check(small[0] !== 'vertfarm' && !small.slice(0, 3).includes('vertfarm'), `a small gap: a small producer first (${small.slice(0, 3).join(', ')})`);
  check(big[0] === 'vertfarm', `a big gap: the Vertical Farm (${big.slice(0, 2).join(', ')})`);
  const sp = plannerSpot(s, 'airplant');
  check(sp && R.placeCheck(s, 'airplant', sp.x, sp.y, { free: true, deck: sp.deck }) == null && R.chamberOf(s, R.mapOf(s, sp.deck).ch[sp.y * s.map.w + sp.x])?.status === 'open', 'a planned spot is free and in an open chamber');
  const n0 = s.buildings.length;
  plannerSpot(s, 'vertfarm');
  check(s.buildings.length === n0, 'finding a spot changes nothing (never demolishes)');
}

// ---------------------------------------------------------------- the Overview
{
  const s = colony(8);
  setAutoSupply(s, true);
  s.stock.credits = 50000; s.stock.parts = 5000; s.stock.alloy = 1000;
  s.research.done = s.research.done.filter((k) => k !== 'edenls');
  const q = R.findSpot(s, 'vertfarm', { free: true });
  raw(s, 'vertfarm', q.x, q.y);
  dayTick(s, stateRng(s));
  const o = overview(s);
  check(o.rank.name === 'Settlement' && o.rank.next === 'Town' && o.rank.share > 0, `rank and progress (${o.rank.name} → ${o.rank.next}, ${Math.round(o.rank.share * 100)}%)`);
  check(o.people.pop === s.pop && o.people.housing > 0 && o.people.jobs > 0, 'colonists, homes, jobs');
  check(o.goods.length === 3 && o.goods.every((g) => ['up', 'down', 'flat'].includes(g.trend) && g.made >= 0 && g.used >= 0 && 'days' in g && g.auto), 'food, water, air: made, used, days, trend, auto');
  check(o.power.supply > 0 && o.happy.value >= 0 && Array.isArray(o.happy.worst), 'power and happiness');
  check(o.ready.some((x) => x.kind === 'Research' || x.kind === 'Upgrade') && o.ready.every((x) => x.show), `ready now, each with a Show me (${o.ready.map((x) => x.kind).join(', ')})`);
  s.ranks.at = 1; s.unlocked.push('fountain', 'statue', 'boulevard');
  const seen = overview(s).ready.map((x) => x.id).filter((id) => !id.startsWith('beauty:'));
  const o2 = overview(s, seen);
  check(o2.ready.some((x) => x.kind === 'Beautify' && x.isNew) && o2.ready.filter((x) => !x.id.startsWith('beauty:')).every((x) => !x.isNew), 'new Beautify pieces are marked NEW, the rest not');
  s.petitions = s.petitions || {};
  check(Array.isArray(o2.stories) && o2.auto.on && Array.isArray(o2.auto.actions), 'stories and the planners');
  check(HELP_SECTIONS.some(([id]) => id === 'auto') && /Auto-supply and the Overview/.test(helpHtml(() => null, null)), 'How to play: Auto-supply and the Overview');
}

console.log(`colony-autosupply: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
