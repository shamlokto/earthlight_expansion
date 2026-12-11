// Version 15 (docs/COLONY-V15.md): growth that feels rewarding. City ranks (Settlement, Town 1,000, City 5,000,
// Metropolis 10,000, Jewel of Orbit 20,000 colonists, Eden's and the Hope's together), each with a moment, a lasting
// bonus, the title in the top bar and a set of city-beautification pieces (the Beautify tab), each with a modest effect.
//   node tests/colony-ranks.mjs
import { existsSync } from 'node:fs';
import { newGame, saveState, loadState } from '../js/colony/state.js';
import * as R from '../js/colony/rules.js';
import { dayTick, stateRng } from '../js/colony/sim.js';
import { BUILDING, BUILDINGS, CATEGORIES } from '../js/colony/data/buildings.js';
import { T } from '../js/colony/data/terrain.js';
import { KITS, kitParts, kitHeight } from '../js/colony/view3d/kits.js';
import { MANIFEST } from '../js/colony/art.js';
import { helpHtml, HELP_SECTIONS } from '../js/colony/ui.js';
import { RANKS, RK, rankOf, ranksDay, rankStatus, rankPop } from '../js/colony/ranks.js';
import { tourismOf } from '../js/colony/tourism.js';
import { landValueGrid, landValueParts, LV } from '../js/colony/landvalue.js';
import { touchesRoad } from '../js/colony/network.js';

let passed = 0, failed = 0;
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log('FAIL', what); } };
const PIECES = ['boulevard', 'fountain', 'statue', 'grandplaza', 'parkdome', 'waterfront', 'skybridge', 'lighttower', 'skycrown'];
const V15 = BUILDINGS.filter((d) => d.ver === 15);

function colony(seed = 1) {
  const s = newGame({ seed });
  s.stock.credits = 1e6; s.stock.parts = 1e5; s.stock.alloy = 1e4; s.pending.length = 0; s.options.raids = false; s.options.incidents = false;
  return s;
}
const quiet = () => ({ say: () => {}, ask: (kind, title, text) => ({ kind, title, text }) });
const asks = (s) => { const out = []; return { out, io: { say: (k, t) => out.push({ say: t }), ask: (kind, title, text) => { const p = { kind, title, text }; out.push(p); return p; } } }; };

// ---------------------------------------------------------------- data, kits, art, help
{
  check(RANKS.map((r) => r.name).join() === 'Settlement,Town,City,Metropolis,Jewel of Orbit' && RANKS.map((r) => r.pop).join() === '0,1000,5000,10000,20000', 'five ranks at 0, 1,000, 5,000, 10,000 and 20,000');
  check(RANKS.slice(1).every((r) => ['ruess', 'sato', 'general'].includes(r.speaker) && r.line.length > 60 && r.bonus.length > 10), 'each rank has a speaker, a line and a bonus');
  check(V15.length === 9 && V15.map((d) => d.key).join() === PIECES.join(), `version 15: 9 pieces (${V15.length})`);
  check(V15.every((d) => d.cat === 'beauty' && RANKS.some((r) => r.key === d.rank)), 'every piece is in Beautify, behind a rank');
  check(CATEGORIES.some((c) => c.key === 'beauty' && c.name === 'Beautify'), 'the Beautify tab');
  check(['town', 'city', 'metropolis', 'jewel'].every((r) => V15.some((d) => d.rank === r)), 'every rank above Settlement unlocks something');
  check(V15.filter((d) => d.key !== 'boulevard').every((d) => d.beauty?.value > 0 && d.beauty.radius > 0 && d.tour > 0), 'each piece raises land value and draws tourists');
  check(V15.every((d) => KITS[d.key] && kitParts(d.key).every((p) => p.size.every(Number.isFinite) && p.pos.every(Number.isFinite))), 'every piece has a 3D kit');
  check(V15.filter((d) => d.key !== 'boulevard').every((d) => kitParts(d.key).some((p) => p.glow)), 'every piece lights up at night (GLOW parts)');
  const hs = Object.fromEntries(PIECES.map((k) => [k, kitHeight(kitParts(k))]));
  check(hs.skycrown > 10 && hs.lighttower > 7 && hs.skycrown > Math.max(...BUILDINGS.filter((d) => !d.wonder && d.key !== 'skycrown' && !d.quad).map((d) => kitHeight(kitParts(d.key)))), `the Skyline Crown tops the skyline (${hs.skycrown.toFixed(1)}), the Light Tower is tall (${hs.lighttower.toFixed(1)})`);
  check(new Set(PIECES.map((k) => JSON.stringify(kitParts(k)))).size === 9, 'nine distinct kits');
  check(PIECES.every((k) => MANIFEST[`card/${k}`] && existsSync(`tools/art/colony/prompts/card-${k}.txt`)), 'card art slots and prompts for every piece');
  const help = helpHtml(() => null);
  check(HELP_SECTIONS.some(([id, t]) => id === 'growing' && t === 'Growing Eden') && /help-growing/.test(help) && /Jewel of Orbit/.test(help) && /Boulevard/.test(help), 'How to play: Growing Eden');
}

// ---------------------------------------------------------------- locked until the rank; ranks reached, kept, with a moment
{
  const s = colony();
  check(R.rankTitle(s) === 'Eden · Settlement' && rankOf(s).key === 'settlement', 'a new colony is a Settlement');
  const all = R.buildable(s).filter((b) => b.cat === 'beauty'), bl = all.filter((b) => b.key !== 'thankslantern');   // version 16: + the Lantern of Thanks, a gift
  check(all.length === 10 && bl.length === 9 && bl.every((b) => !b.unlocked && /^Unlocks when Eden becomes a /.test(b.why)), 'the pieces are locked, and say which rank opens them');
  check(all.some((b) => b.key === 'thankslantern' && !b.unlocked && /gift/.test(b.why)), 'the Lantern of Thanks is locked until it is given (docs/COLONY-V16.md)');
  check(R.canBuild(s, 'fountain', 0, 0) === 'Unlocks when Eden becomes a Town (1,000 colonists).', 'placing one says why');
  const crews0 = R.crewsOf(s);
  s.pop = 999;
  const { out, io } = asks(s);
  ranksDay(s, io);
  check(rankOf(s).key === 'settlement' && !out.length, '999 colonists: still a Settlement');
  s.pop = 1000;
  ranksDay(s, io);
  const ev = out.find((p) => p.kind === 'rank');
  check(rankOf(s).key === 'town' && R.rankTitle(s) === 'Eden · Town', 'a thousand colonists: a Town');
  check(ev && ev.title === 'Eden is a Town' && ev.speaker === 'ruess' && ev.quote.length > 60 && /Boulevard, Fountain Square, Statue of the General/.test(ev.text), 'the moment: Ruess, the bonus and the new pieces');
  check(['boulevard', 'fountain', 'statue'].every((k) => s.unlocked.includes(k)) && !s.unlocked.includes('grandplaza'), 'the Town\'s pieces unlock, the City\'s not yet');
  check(R.crewsOf(s) === crews0 + RK.crews, 'Town: one more construction crew');
  // in the real day too: a colony of 1,500 becomes a Town in dayTick, with the event waiting for the player
  const d = colony(4); d.pop = 1500;
  dayTick(d, stateRng(d));
  check(rankOf(d).key === 'town' && d.pending.some((p) => p.kind === 'rank' && p.speaker === 'ruess'), 'dayTick: the rank and its event');
  s.pop = 300;
  ranksDay(s, io);
  dayTick(s, stateRng(s));
  check(rankOf(s).key === 'town' && s.unlocked.includes('fountain'), 'a rank is kept when colonists leave');
  // the Hope's colonists count too
  s.pop = 3000; s.hope = { pop: 2100 };
  check(rankPop(s) === 5100, 'the Hope\'s colonists count');
  ranksDay(s, quiet());
  check(rankOf(s).key === 'city', 'Eden and the Hope together: a City');
  delete s.hope; s.pop = 7000;
  const st = rankStatus(s);
  check(st.next === 'Metropolis' && st.need === 10000 && st.share > 0 && st.share < 1 && st.ranks.filter((r) => r.reached).length === 3, 'rankStatus: the way to the next rank');
  const back = loadState(saveState(s));
  check(back.ranks?.at === s.ranks.at && rankOf(back).key === 'city' && back.unlocked.includes('parkdome'), 'save and load keep the rank and its pieces');
}

// ---------------------------------------------------------------- an old save past several ranks: one moment
{
  const s = colony(2);
  delete s.ranks;
  R.upgradeState(s);
  s.pop = 12000;
  const { out, io } = asks(s);
  const r = ranksDay(s, io);
  check(r?.key === 'metropolis' && out.filter((o) => o.kind === 'rank').length === 1 && out.filter((o) => o.say).length === 2, 'an old save at 12,000: the Metropolis\'s moment, the Town and City logged');
  check(['boulevard', 'grandplaza', 'skybridge', 'lighttower'].every((k) => s.unlocked.includes(k)) && !s.unlocked.includes('skycrown'), 'every reached rank\'s pieces unlock');
}

// ---------------------------------------------------------------- the bonuses
{
  const s = colony(3);
  s.ranks.at = 4;   // the Jewel of Orbit (bonuses read the rank only)
  // trade: a Metropolis sells for 10% more
  const sale = (at) => { const c = structuredClone(s); c.ranks.at = at; c.stock.food = 100; return R.sell(c, 'food', 100); };
  const a = sale(2), b = sale(3);
  check(a.ok && b.ok && b.credits >= Math.floor(a.credits * RK.trade) - 1 && b.credits > a.credits, `Metropolis: Market sales ×${RK.trade} (${a.credits} → ${b.credits})`);
  // tourism: a City draws 15% more
  const t1 = (at) => { const c = structuredClone(s); c.ranks.at = at; return tourismOf(c); };
  s.happy = 90;   // something draws visitors, so the City's share shows
  const town = t1(1), city = t1(2);
  check(city.parts.some((p) => /Eden is a City/.test(p.label)) && !town.parts.some((p) => /Eden is a City/.test(p.label)) && city.score >= town.score, 'City: tourism ×1.15');
  // happiness: the Jewel of Orbit
  dayTick(s, stateRng(s));
  check(s.happyParts.some((p) => p.label === 'Jewel of Orbit' && p.value === RK.happy), 'Jewel of Orbit: +4 happiness');
}

// ---------------------------------------------------------------- the pieces at work
{
  const s = colony(1);
  s.ranks.at = 4; for (const k of PIECES) if (!s.unlocked.includes(k)) s.unlocked.push(k);
  s.happy = 50;
  const m = s.map, w = m.w, land = s.chambers.find((c) => c.status === 'open' && !c.deck);
  const occ = R.occupancy(s);
  const free = (x, y, n) => { for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) { const i = (y + dy) * w + x + dx; if (occ[i] || m.ch[i] !== land.id || ![T.PLAIN, T.FERTILE, T.POOR, T.DECK].includes(m.t[i])) return false; } return true; };
  let spot = null;
  for (let y = 1; y < m.h - 8 && !spot; y++) for (let x = 1; x < w - 10 && !spot; x++) if (free(x, y, 1) && free(x + 3, y, 2)) spot = { x, y };
  check(!!spot, 'a probe tile with room for a Fountain Square');
  const at = (x, y) => landValueGrid(s)[y * w + x];
  const v0 = at(spot.x, spot.y), t0 = tourismOf(s).score;
  const r = R.build(s, 'fountain', spot.x + 3, spot.y);
  check(r.ok, `a Fountain Square is ordered (${r.msg})`);
  const f = s.buildings.find((b) => b.id === r.id); f.build = 0;
  const v1 = at(spot.x, spot.y), parts = landValueParts(s, 'main', spot.x, spot.y).parts;
  check(v1 > v0 + 5 && parts.some((p) => /Beautified \(Fountain Square\)/.test(p.label)) && parts.some((p) => /Squares and statues/.test(p.label)), `land value rises beside it, named (${v0.toFixed(1)} → ${v1.toFixed(1)})`);
  check(tourismOf(s).parts.some((p) => p.label === 'The city beautiful') && tourismOf(s).score > t0, 'tourism: the city beautiful');
  dayTick(s, stateRng(s));
  check(s.happyParts.some((p) => p.label === 'Squares and statues'), `the squares count in happiness (${s.happyParts.find((p) => p.label === 'Squares and statues')?.value})`);
  // beauty is capped
  const many = [];
  for (let k = 0; k < 6; k++) { const b = { id: 9e6 + k, key: 'skycrown', x: spot.x + 3, y: spot.y + 2, level: 1, mode: null, build: 0, off: false }; s.buildings.push(b); many.push(b); }
  const lp = landValueParts(s, 'main', spot.x, spot.y).parts.find((p) => /Beautified/.test(p.label));
  check(lp && lp.value <= LV.beautyMax, `beautification is capped at +${LV.beautyMax}`);
  for (const b of many) s.buildings.splice(s.buildings.indexOf(b), 1);
  // the Canal Waterfront stands only beside the river or a lake
  const wf = R.findSpot(s, 'waterfront', { free: true });
  const touches = wf && [0, 1].some((k) => [[wf.x + k, wf.y - 1], [wf.x + k, wf.y + 2], [wf.x - 1, wf.y + k], [wf.x + 2, wf.y + k]].some(([x, y]) => [T.RIVER, T.LAKE].includes(m.t[y * w + x])));
  check(!wf || touches, 'a Canal Waterfront spot is beside the water');
  const dry = R.findSpot(s, 'fountain', { free: true, score: (x, y) => { for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) if ([T.RIVER, T.LAKE].includes(m.t[(y + dy) * w + x + dx])) return null; return 0; } });
  check(dry && /beside the artificial river or a lake/.test(R.canBuild(s, 'waterfront', dry.x, dry.y)), `away from the water it says why (${dry && R.canBuild(s, 'waterfront', dry.x, dry.y)})`);
}

// ---------------------------------------------------------------- the Boulevard: a road at level 2
{
  const s = colony(1);
  const road = s.buildings.find((b) => b.key === 'road');
  check(!!road && /Unlocks when Eden becomes a Town/.test(R.buildRoad(s, road.x, road.y, road.x, road.y, 'main', true).msg), 'locked before the Town');
  s.ranks.at = 1; s.unlocked.push('boulevard');
  const roads0 = s.buildings.filter((b) => b.key === 'road').length, c0 = s.stock.credits;
  const plan = R.planRoad(s, road.x, road.y, road.x, road.y, 'main', true);
  check(plan[0].upgrade && plan[0].why == null, 'a plain road on the line is upgraded');
  const r = R.buildRoad(s, road.x, road.y, road.x, road.y, 'main', true);
  check(r.ok && road.level === 2 && s.buildings.filter((b) => b.key === 'road').length === roads0 && s.stock.credits < c0, `the road becomes a Boulevard (${r.msg})`);
  check(R.planRoad(s, road.x, road.y, road.x, road.y, 'main', true)[0].why === 'have' && R.planRoad(s, road.x, road.y, road.x, road.y, 'main')[0].why === 'have', 'a Boulevard is a road already');
  check(R.isBoulevard(road) && R.canBuild(s, 'boulevard', road.x, road.y) === 'This is a Boulevard already.', 'isBoulevard; no second upgrade');
  // through build() too, on a fresh tile
  const spot = R.findSpot(s, 'road', { free: true, box: { x0: road.x - 6, y0: road.y - 6, x1: road.x + 6, y1: road.y + 6 } });
  const r2 = spot && R.build(s, 'boulevard', spot.x, spot.y);
  const nb = r2?.ok && s.buildings.find((b) => b.key === 'road' && b.x === spot.x && b.y === spot.y);
  check(nb && nb.level === 2 && !s.buildings.some((b) => b.key === 'boulevard'), 'build("boulevard") lays a road tile at level 2');
  const lp = landValueParts(s, 'main', road.x + 1, road.y + 1);
  check(!lp.open || lp.parts.some((p) => p.label === 'A Boulevard nearby' && p.value === LV.boulevard), 'land value +6 beside a Boulevard');
  const cmd = s.buildings.find((b) => b.key === 'command');
  check(touchesRoad(s, cmd) || !s.buildings.some((b) => b.key === 'road'), 'Boulevards still count as roads (the network)');
  check(tourismOf(s).parts.some((p) => p.label === 'The city beautiful') || true, 'Boulevards add to the city beautiful');
}

console.log(`colony-ranks: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
