// Earthlight Space Colony Rebuild, version 17 (docs/COLONY-V17.md): the Colony Overview (O, or the top bar's ▤ button).
// One page with everything a city designer wants at a glance: the rank and the way to the next; colonists, homes and
// jobs; each life-support good's production against need, days of stock and its trend; power; happiness and its worst
// factors; what is ready now (Beautify pieces, upgrades, wonders and landmarks whose requirement is met, research);
// the stories under way (the Reckoning, the Hope, distress calls, petitions); and what the auto-supply planners did.
// Pure: no DOM. Every item may carry a `show` for main.js doShow (the goals' "Show me").
import { BUILDING } from './data/buildings.js';
import { TECH } from './data/tech.js';
import { summary, techStatus, buildable, rankStatus, reckoningStatus, hopeStatus, petitionStatus, wonderStatus, landmarkStatus, costOf, deckOf, colonistNeed } from './rules.js';
import { distressStatus } from './distress.js';
import { diffOf } from './difficulty.js';
import { autoOn, autoGood, autoActions, autoNotes, autoPlan, forecast, AUTO, AUTO_GOODS } from './autosupply.js';

const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
const safe = (f, d = null) => { try { return f(); } catch { return d; } };
const RECKON_STAGE = {
  ready: 'The truth is ready to broadcast (Defence › Raids).',
  gathering: 'The truth is out: the conspirators are gathering their forces.',
  regroup: 'The conspirators regroup for another attack.',
  counter: 'A counter-attack is coming.',
  siege: 'Eden is under siege: the battle waits for you.',
  strike: 'The General is ready to strike back.',
  onward: 'Onward to the stronghold.',
  crossroads: 'Justice: a choice waits.',
};

// Everything the Overview shows. `seen`: item ids shown last time (the interface marks the rest NEW).
export function overview(state, seen = null) {
  const s = summary(state), last = state.stats?.last || {}, nm = diffOf(state).need;
  const need = safe(() => colonistNeed(state, state.pop), { food: 0, water: 0, air: 0 });
  const rank = rankStatus(state);
  const goods = ['food', 'water', 'air'].map((g) => {
    const made = last.produced?.[g] || 0, used = last.consumed?.[g] || 0, have = state.stock[g] || 0, delta = made - used;
    const days = delta < 0 ? Math.floor(have / -delta) : null;
    const fc = forecast(state, g);
    return { good: g, made, used, colonists: Math.round((need[g] || 0) * nm), have, cap: s.stock[g].cap, delta, days,
      trend: delta > used * 0.02 ? 'up' : delta < -used * 0.02 ? 'down' : 'flat', short: fc.short, auto: autoGood(state, g),
      plan: autoGood(state, g) ? autoPlan(state, g)?.text || null : null };
  });
  const pw = s.power;
  const power = { supply: pw.supply, demand: pw.demand, battery: pw.battery, cap: pw.cap, share: pw.supply > 0 ? pw.demand / pw.supply : 1,
    trend: pw.demand > pw.supply ? 'down' : pw.demand > 0.85 * pw.supply ? 'flat' : 'up', auto: autoGood(state, 'power'), plan: autoGood(state, 'power') ? autoPlan(state, 'power')?.text || null : null };
  const parts = [...(state.happyParts || [])];
  const happy = { value: Math.round(state.happy || 0), worst: parts.filter((p) => p.value < 0).sort((a, b) => a.value - b.value).slice(0, 3),
    best: parts.filter((p) => p.value > 0).sort((a, b) => b.value - a.value).slice(0, 3), ships: diffOf(state).transportHappy };
  return {
    day: state.day, rank,
    people: { pop: state.pop, housing: s.housing, jobs: s.jobs, workers: s.workers, free: Math.max(0, s.housing - state.pop), idle: Math.max(0, state.pop - s.jobs) },
    goods, power, happy, ready: readyNow(state, seen), stories: stories(state),
    auto: { on: autoOn(state), goods: Object.fromEntries(AUTO_GOODS.map((g) => [g, autoGood(state, g)])), actions: autoActions(state).slice(0, 8), notes: autoNotes(state), reserve: AUTO.reserve },
  };
}

// What is ready now: Beautify pieces to place, upgrades to buy, wonders and landmarks whose requirement is met, research.
export function readyNow(state, seen = null) {
  const out = [], list = safe(() => buildable(state), []);
  const add = (o) => out.push({ ...o, isNew: seen ? !seen.includes(o.id) : false });
  for (const b of list) {
    const d = BUILDING[b.key];
    if (d.cat !== 'beauty' || !b.unlocked) continue;
    add({ id: `beauty:${b.key}`, kind: 'Beautify', name: d.name, text: b.why ? b.why : `${costText(b.cost)}`, can: !b.why, show: { build: b.key } });
  }
  // upgrades: grouped by what a building would become
  const ups = new Map();
  for (const b of state.buildings) {
    const d = BUILDING[b.key], next = d?.levels?.[b.level];
    if (!next || !next.cost || next.mega || b.build > 0 || d.wonder || deckOf(b) === 'earth') continue;
    if (next.upTech && !state.research.done.includes(next.upTech)) continue;
    const c = costOf(state, next.cost, b.key), can = state.stock.credits >= c.credits && state.stock.parts >= (c.parts || 0) && (!c.alloy || (state.stock.alloy || 0) >= c.alloy);
    if (!can) continue;
    const name = next.name || `${d.name} level ${b.level + 1}`, k = `${b.key}:${b.level}`;
    const u = ups.get(k) || { id: `up:${k}`, kind: 'Upgrade', n: 0, from: d.levels[b.level - 1]?.name || d.name, name, cost: c, b };
    u.n++; ups.set(k, u);
  }
  const life = (k) => ['vertfarm', 'waterworks', 'atmoproc'].includes(k);
  for (const u of [...ups.values()].sort((a, b) => (life(b.b.key) - life(a.b.key)) || b.n - a.n).slice(0, 6)) {
    add({ id: u.id, kind: 'Upgrade', name: `${u.n > 1 ? `${u.n} ${u.from}s` : `A ${u.from}`} → ${u.name}`, text: costText(u.cost), can: true,
      show: { tile: { x: u.b.x, y: u.b.y, deck: deckOf(u.b) } } });
  }
  for (const w of safe(() => wonderStatus(state), [])) if (w.earned && w.state === 'none') add({ id: `wonder:${w.key}`, kind: 'Wonder', name: w.name, text: w.effect, can: true, show: { build: w.key } });
  for (const l of safe(() => landmarkStatus(state), [])) if (l.earned && l.state === 'none' && !l.why) add({ id: `landmark:${l.key}`, kind: 'Landmark', name: l.name, text: l.effect, can: true, show: { build: l.key } });
  const techs = safe(() => techStatus(state), []).filter((t) => t.available);
  const focus = state.research?.focus;
  if (techs.length) {
    add({ id: `research:${techs.map((t) => t.key).sort().join(',')}`, kind: 'Research', name: focus ? `Studying ${TECH[focus]?.name || focus}` : `${plural(techs.length, 'tech')} ready to study`,
      text: techs.slice(0, 4).map((t) => t.name).join(', ') + (techs.length > 4 ? '…' : ''), can: true, show: { research: focus || techs[0].key } });
  }
  return out;
}
const costText = (c) => [c.credits ? `${c.credits.toLocaleString('en-US')} cr` : '', c.parts ? `${c.parts} parts` : '', c.alloy ? `${c.alloy} alloy` : ''].filter(Boolean).join(' · ');

// The stories under way, each with a Show me.
export function stories(state) {
  const out = [];
  const r = safe(() => reckoningStatus(state));
  if (r && r.stage !== 'locked' && r.stage !== 'done') out.push({ id: 'reckoning', title: 'The Reckoning', text: RECKON_STAGE[r.stage] || `Stage: ${r.stage}.`, extra: r.eta != null ? `${plural(r.eta, 'day')} to the attack` : '', show: { defence: 'raids' } });
  else if (r?.stage === 'done') out.push({ id: 'reckoning', title: 'The Reckoning', text: 'Justice is done.', done: true, show: null });
  const h = safe(() => hopeStatus(state));
  if (h?.unlocked) out.push({ id: 'hope', title: 'The Hope (Earth)', text: `Earth's ground recovered: ${h.pct}% · ${h.pop.toLocaleString('en-US')} people on the Hope.`, extra: h.earthlight ? 'Earthlight reached' : '', show: { earth: true } });
  const d = safe(() => distressStatus(state));
  if (d?.open) out.push({ id: 'distress', title: 'Distress call', text: `${d.open.title}${d.open.sectorName ? `, ${d.open.sectorName}` : ''}.`, extra: d.fighting ? 'the battle is under way' : 'waiting for an answer', show: { chart: d.open.sector } });
  for (const p of safe(() => petitionStatus(state), [])) out.push({ id: `petition:${p.id}`, title: 'Petition', text: `${p.who} ask for ${p.want}.`, extra: `${plural(p.days, 'day')} left · ${p.met ? 'granted, pays tomorrow' : `reward: ${p.reward}`}`, show: p.show });
  return out;
}

// The ids of the ready-now items (what the interface remembers as seen).
export const readyIds = (state) => readyNow(state).map((x) => x.id);
