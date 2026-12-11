// Earthlight Space Colony Rebuild, version 16 (docs/COLONY-V16.md): distress calls. Pure: no DOM.
// Now and then (rarely: about every DISTRESS.every days once Eden's squadrons have been out on the Star chart, never
// two at once) someone in a charted sector calls for help. Three kinds, each a hand-made hex battle (CALLS, the maps
// in missions/colony/distress-*.json, written by tools/colony-distress-maps.mjs):
//   defend   an outpost or relief station under raider attack: hold until the civilians' transports launch
//   rescue   people trapped (a downed pilot, survivors in a dead freighter, a scientist held at a raider den):
//            reach them and bring them out
//   escort   a convoy crossing raider space: see it off the far edge
// The player answers (the squadron picker, js/colony/ui.js; the battle, js/colony/battle.js commandDistress) or
// declines (a little mood lost with the caller). There is no auto-resolve. Gratitude, not loot: the people saved join
// Eden as colonists (sometimes a named commander, RESCUED_COMMANDERS), the caller's mood rises (neighbours.js), and
// now and then a gift (the Lantern of Thanks' blueprint, a rare machine given freely, research).
// Settings › Distress calls (state.options.distress): off withdraws an open call and schedules none.
// Their own dice (like incidents.js and neighbours.js): the colony's main generator is never touched.
// state.distress = { since, next, count, open: call | null, fighting: callId | null, seq, log: [{ day, id, kind, won, ... }],
//                    met: { commanderKey: day }, gifts: n }
//   call = { id, kind, scenario, map, sector, ring, who, day, people: [{ name, role, key? }], title, text }
import { RESCUED_COMMANDERS } from './data/commanders.js';
import { MACHINE } from './data/machines.js';
import { log, addGuardian, machineOf, fitCommander, maxHp, V3, commanderCap } from './rules.js';   // used inside functions only
import { shiftMood, NEIGHBOURS, NEIGHBOUR_KEYS } from './neighbours.js';

export const DISTRESS = {
  first: [60, 90],          // days after the first squadron or route went out
  every: [60, 90],          // between calls
  decline: -3,              // the caller's mood, declined
  won: { caller: 12, others: 3 }, lost: { caller: 0 },
  gift: { normal: 0.4, easy: 0.5 }, research: 150,   // a gift's chance on a win; research gift × ring
  machines: [67, 71, 73, 66, 58],   // a rare machine, given freely (tier 4, the Kai series), with 30 free days
  free: 30,
};
export { RESCUED_COMMANDERS };
export const RESCUED = Object.fromEntries(RESCUED_COMMANDERS.map((c) => [c.key, c]));

// The scenarios: one per map. sites: the sector types it fits (any charted sector if none fits); who: the callers
// it may come from (an outpost's own faction first); people(rng): the names on the map's vip slots, in order
// (key: a named commander who joins if saved); pop: colonists who join Eden per person saved; commander: who may come.
const FIRST = ['Ada', 'Bram', 'Cela', 'Dov', 'Esme', 'Farid', 'Greta', 'Hollis', 'Ivo', 'Juno', 'Kasia', 'Leif', 'Mara', 'Niko', 'Odile', 'Pell', 'Quin', 'Rhea', 'Sol', 'Tamsin', 'Uri', 'Vada', 'Wim', 'Yara'];
const LAST = ['Okonkwo', 'Haldane', 'Moreau', 'Szabo', 'Ferreira', 'Lindqvist', 'Tanaka', 'Mbeki', 'Novak', 'Quell', 'Rasku', 'Delacroix', 'Ibsen', 'Varga', 'Castell', 'Nakai'];
const person = (rng) => `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]}`;
const fam = (rng, role) => ({ name: `the ${LAST[Math.floor(rng() * LAST.length)]} family`, role, lead: person(rng) });
export const CALLS = {
  haven: { kind: 'defend', map: 'distress-haven.json', sites: ['outpost', 'belt', 'comet'], who: ['union', 'galt'], pop: 5,
    title: (s) => `Haven is under attack at ${s.name}`,
    text: (s, w) => `A call from Haven, a little outpost at ${s.name} with ${NEIGHBOURS[w].name}: raiders are closing on it, and three transports full of its people need time to launch. They ask Eden to hold the deck until they are away.`,
    people: (rng) => [fam(rng, 'transport'), fam(rng, 'transport'), fam(rng, 'transport')] },
  relief: { kind: 'defend', map: 'distress-relief.json', sites: ['relief'], who: ['union', 'galt'], pop: 3, commander: { key: 'r_vel', chance: 0.5 },
    title: (s) => `The relief station at ${s.name} calls for help`,
    text: (s, w) => `The Earth relief station at ${s.name} is calling: raiders are coming for its transports, full of food and volunteers bound for the ground. ${cap(NEIGHBOURS[w].name)} ask Eden to hold the station until the transports can drop.`,
    people: (rng) => [{ name: 'Sister Amaru Vel', role: 'convoy master', key: 'r_vel' }, { name: person(rng), role: 'relief pilot' }, { name: person(rng), role: 'relief pilot' }] },
  pilot: { kind: 'rescue', map: 'distress-pilot.json', sites: ['derelict', 'belt', 'comet', 'den'], who: ['union'], pop: 0, commander: { key: 'r_farrow', chance: 1 },
    title: (s) => `A pilot down at ${s.name}`,
    text: (s) => `A distress beacon at ${s.name}: a Union fighter, down in the debris, the pilot alive inside. Scavengers are picking through the field. The Union remnant asks Eden to bring the pilot home before they find the wreck.`,
    people: () => [{ name: 'Lt. Ines Farrow', role: 'Union pilot', key: 'r_farrow' }] },
  hulk: { kind: 'rescue', map: 'distress-hulk.json', sites: ['derelict', 'bunker', 'belt'], who: ['galt', 'union', 'cartel'], pop: 6, commander: { key: 'r_achter', chance: 0.6 },
    title: (s) => `Survivors in a dead freighter at ${s.name}`,
    text: (s, w) => `A faint call from a dead freighter at ${s.name}: survivors, sealed in its lifeboats since the war. Salvage crews have found the hulk and do not care who is aboard. ${cap(NEIGHBOURS[w].name)} relay the call; their own ships cannot get there in time.`,
    people: (rng) => [{ name: 'Bo Achterberg', role: 'bosun, and fourteen others', key: 'r_achter' }, fam(rng, 'lifeboat'), fam(rng, 'lifeboat')] },
  den: { kind: 'rescue', map: 'distress-den.json', sites: ['den'], who: ['galt'], pop: 0, research: 250, commander: { key: 'r_lund', chance: 1 },
    title: (s) => `A scientist held at ${s.name}`,
    text: (s) => `The Galt remnant are desperate: a raider den at ${s.name} has taken one of their scientists, Dr. Keziah Lund, and her shuttle, and wants a ransom. Eden does not pay ransoms. Eden can go and bring her out.`,
    people: () => [{ name: 'Dr. Keziah Lund', role: 'Galt botanist', key: 'r_lund' }] },
  ark: { kind: 'escort', map: 'distress-ark.json', sites: ['outpost', 'relief', 'belt', 'comet'], who: ['union', 'galt'], pop: 4, gift: 'blueprint',
    title: (s) => `A convoy needs an escort past ${s.name}`,
    text: (s, w) => `Four ships of families bound for a new start, the "Ark run", must cross raider space by ${s.name}. ${cap(NEIGHBOURS[w].name)} ask Eden for an escort: the ships are slow and carry no guns.`,
    people: (rng) => [fam(rng, 'convoy ship'), fam(rng, 'convoy ship'), fam(rng, 'convoy ship'), { name: person(rng), role: 'convoy leader' }] },
  narrows: { kind: 'escort', map: 'distress-narrows.json', sites: ['outpost', 'relief', 'derelict', 'den'], who: ['galt', 'union'], pop: 2, commander: { key: 'r_vel', chance: 0.5 }, gift: 'machine',
    title: (s) => `A relief convoy blocked at ${s.name}`,
    text: (s, w) => `A relief convoy of food, medicine and seed for ${NEIGHBOURS[w].name} is stuck at ${s.name}: raiders have set up a "toll" in the Narrows. They ask Eden to see it through.`,
    people: (rng) => [{ name: 'Sister Amaru Vel', role: 'convoy master', key: 'r_vel' }, fam(rng, 'relief ship'), { name: person(rng), role: 'relief pilot' }] },
};
export const DISTRESS_KINDS = { defend: 'Defend', rescue: 'Rescue', escort: 'Escort' };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const andList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const dk = (state) => (state.difficulty === 'easy' ? 'easy' : 'normal');
const between = (rng, [lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));

function rngFor(state, salt = 0) {
  let h = 2166136261;
  for (const c of `${state.seed}:${state.day}:${salt}:distress`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (v) => { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export const distressOn = (state) => state.options?.distress !== false;
export function ensureDistress(state) {
  state.distress ??= { since: null, next: null, count: 0, open: null, fighting: null, seq: 1, log: [], met: {}, gifts: 0 };
  const d = state.distress;
  d.since ??= null; d.next ??= null; d.count ??= 0; d.open ??= null; d.fighting ??= null; d.seq ??= 1; d.log ??= []; d.met ??= {}; d.gifts ??= 0;
  return d;
}
// The Star chart has been used: a sector visited or a mining route running.
const chartUsed = (state) => (state.expeditions?.sectors || []).some((s) => s.visited) || !!state.expeditions?.routes?.length;

// A new call: the kind (not the last one's), the sector (charted, fitting), the caller, the scenario's map by
// sector and seed, the people's names.
export function makeCall(state, rng = rngFor(state, 5), kindWanted = null) {
  const d = ensureDistress(state), known = (state.expeditions?.sectors || []).filter((s) => s.known);
  if (!known.length) return null;
  const last = d.log.at(-1)?.kind;
  const kinds = kindWanted ? [kindWanted] : Object.keys(DISTRESS_KINDS).filter((k) => k !== last);
  const kind = kinds[Math.floor(rng() * kinds.length)];
  const keys = Object.keys(CALLS).filter((k) => CALLS[k].kind === kind);
  // the sector first (fitting any of the kind's scenarios), then the scenario by sector and seed
  const fits = known.filter((s) => keys.some((k) => CALLS[k].sites.includes(s.site)));
  const pool = fits.length ? fits : known, sec = pool[Math.floor(rng() * pool.length)];
  const fitting = keys.filter((k) => CALLS[k].sites.includes(sec.site)), list = fitting.length ? fitting : keys;
  const key = list[hash(`${state.seed}:${sec.id}:${d.count}`) % list.length], C = CALLS[key];
  const own = sec.site === 'outpost' && C.who.includes(sec.faction) ? sec.faction : null;
  const who = own || C.who[Math.floor(rng() * C.who.length)];
  const met = (k) => d.met[k] != null || (state.commanders || []).some((c) => c.key === k) || (state.wanderers || []).some((w) => w.key === k);
  const used = new Set(), people = C.people(rng).map((p) => (p.key && met(p.key) ? { name: person(rng), role: p.role } : p)).map((p) => {
    for (let k = 0; !p.key && used.has(p.name) && k < 20; k++) p = /family/.test(p.name) ? fam(rng, p.role) : { ...p, name: person(rng) };   // nobody twice
    used.add(p.name); return p;
  });
  return { id: d.seq++, kind, scenario: key, map: C.map, sector: sec.id, sectorName: sec.name, ring: sec.ring, who, day: state.day, people, title: C.title(sec), text: C.text(sec, who) };
}

// Each day (sim.js, after the expeditions): a call arriving. Never two at once, never while a battle is fought.
export function distressDay(state, { ask }) {
  const d = ensureDistress(state);
  if (d.since == null && chartUsed(state)) d.since = state.day;
  if (!distressOn(state) || d.since == null || d.open || d.fighting || state.flags?.lost) return;
  if (state.raid?.coming?.battle || state.reckoning?.fighting) return;
  if (d.next == null) d.next = d.since + between(rngFor(state, 1), DISTRESS.first);
  if (state.day < d.next) return;
  const rng = rngFor(state, 2), call = makeCall(state, rng);
  d.next = state.day + between(rng, DISTRESS.every);
  if (!call) return;
  d.open = call; d.count++;
  const p = ask('distress', call.title, call.text);
  p.choices = [{ key: 'decline', label: 'Decline' }];   // answering is the squadron picker (ui.js), then the battle
  p.call = call.id; p.speaker = NEIGHBOURS[call.who]?.speaker || 'sato'; p.tone = 'warn'; p.kindName = DISTRESS_KINDS[call.kind];
  log(state, `Distress call: ${call.title}.`);
}

// Decline (rules.answer for a 'distress' pending): a little mood lost with the caller; the call closes.
export function answerDistress(state, p, choice) {
  const d = ensureDistress(state), call = d.open;
  if (choice === 'accept') return { ok: false, msg: 'Choose the squadron first: Answer the call.' };
  state.pending = state.pending.filter((x) => x.id !== p.id);
  if (!call || call.id !== p.call) return { ok: true, msg: 'That call has gone quiet.' };
  d.open = null;
  shiftMood(state, call.who, DISTRESS.decline, 'Eden did not answer a distress call');
  d.log.push({ day: state.day, id: call.id, kind: call.kind, scenario: call.scenario, who: call.who, declined: true });
  if (d.log.length > 20) d.log.splice(0, d.log.length - 20);
  return { ok: true, msg: `${call.title}: declined. ${cap(NEIGHBOURS[call.who].short)} will remember.` };
}
// The call is answered (js/colony/battle.js commandDistress, once the mission is stored): the event closes, the
// battle is being fought.
export function startDistress(state, callId) {
  const d = ensureDistress(state);
  if (!d.open || d.open.id !== callId) return { ok: false, msg: 'That call has gone quiet.' };
  d.fighting = callId;
  state.pending = (state.pending || []).filter((p) => !(p.kind === 'distress' && p.call === callId));
  return { ok: true, msg: 'To the battle.' };
}
export const distressOpen = (state) => ensureDistress(state).open;

// ---------------------------------------------------------------- the result
// res: js/expansion/battle.js colonyResult for battle 'distress': { battle, call, won, reason, turns, vips,
//   rescued: [names alive at a win], enemies, enemiesDestroyed, guardians: [{ id, hp, lost }] }
export function resolveDistressBattle(state, res, rng = rngFor(state, 9)) {
  const d = ensureDistress(state), call = d.open;
  if (!res || res.battle !== 'distress') return { ok: false, msg: 'That is not a distress battle.' };
  if (!call || d.fighting !== call.id || (res.call != null && res.call !== call.id)) return { ok: false, msg: 'No distress battle is being fought.' };
  d.fighting = null; d.open = null;
  const lost = [];
  for (const x of res.guardians || []) {
    const g = state.guardians.find((v) => v.id === x.id);
    if (!g) continue;
    if (x.lost || !(x.hp > 0)) {
      lost.push(g.type);
      const c = g.commander && (state.commanders || []).find((v) => v.key === g.commander);
      if (c) c.injured = between(rng, V3?.injury || [20, 40]);
      state.guardians.splice(state.guardians.indexOf(g), 1);
    } else {
      const max = maxHp(state, g);
      g.hp = Math.round(Math.min(max, Math.max(0.1, x.hp * max)) * 10) / 10;
      g.level = Math.min(V3?.maxLevel ?? 9, (g.level || 0) + (fitCommander(state, g.commander) ? 2 : 1));
    }
  }
  const C = CALLS[call.scenario], won = !!res.won;
  const saved = won ? call.people.filter((p, i) => (res.rescued ? res.rescued.includes(p.name) || res.rescued[i] === p.name : true)) : [];
  const out = { day: state.day, id: call.id, kind: call.kind, scenario: call.scenario, who: call.who, sector: call.sector, won, reason: res.reason || null,
    people: call.people.map((p) => ({ ...p, saved: saved.includes(p) })), pop: 0, commander: null, gift: null, lost: lost.length, killed: res.enemiesDestroyed || 0 };
  const got = [];
  if (won) {
    // the people join Eden
    out.pop = saved.length * (C.pop || 0);
    if (out.pop) { state.pop += out.pop; got.push(`${out.pop} people come to live in Eden`); }
    if (C.research) { state.research.points += C.research; got.push(`${C.research} research points from what she knows`); }
    // a named commander among them
    const named = saved.find((p) => p.key && RESCUED[p.key] && d.met[p.key] == null);
    if (named && (C.commander?.key !== named.key || rng() < (C.commander?.chance ?? 1))) {
      d.met[named.key] = state.day;
      if ((state.commanders || []).length < commanderCap(state)) {
        state.commanders.push({ key: named.key, loyalty: RESCUED[named.key].loyalty, injured: 0, dept: null });
        out.commander = { key: named.key, joined: true };
        got.push(`${named.name} joins Eden's commanders`);
      } else {
        state.wanderers.push({ key: named.key, until: state.day + 120, asked: 0, loyalty: RESCUED[named.key].loyalty });
        out.commander = { key: named.key, joined: false };
        got.push(`${named.name} takes a room at the Lodge until there is a post for ${RESCUED[named.key].obj || 'them'} (Officers' Quarters make room)`);
      }
    }
    // the caller's gratitude
    shiftMood(state, call.who, DISTRESS.won.caller, `Eden answered their distress call (${call.sectorName})`);
    for (const w of NEIGHBOUR_KEYS) if (w !== call.who && w !== 'cartel') shiftMood(state, w, DISTRESS.won.others, 'Word of Eden\'s rescue');
    got.push(`${NEIGHBOURS[call.who].name} will not forget it`);
    // a gift, now and then (the scenario's own kind first)
    const g = giftFor(state, C, rng, call);
    if (g) { out.gift = g; got.push(g.text); d.gifts++; }
  } else if (DISTRESS.lost.caller) shiftMood(state, call.who, DISTRESS.lost.caller, 'Eden tried');
  out.got = got;
  d.log.push(out);
  if (d.log.length > 20) d.log.splice(0, d.log.length - 20);
  const names = out.people.filter((p) => p.saved).map((p) => p.name);
  const text = won
    ? `${names.length ? `${cap(andList(names))} ${names.length === 1 ? 'is' : 'are'} safe.` : 'It is over.'} ${cap(got.join('; '))}.${lost.length ? ` It cost ${plural(lost.length, 'machine')}.` : ''}`
    : `${res.reason === 'vips' ? 'The people we came for are lost.' : res.reason === 'tower' ? 'The station fell.' : res.reason === 'retreat' ? 'You pulled the squadron out.' : 'The squadron could not get through.'}${lost.length ? ` ${plural(lost.length, 'machine')} lost.` : ''} ${cap(NEIGHBOURS[call.who].name)} know Eden tried.`;
  const p = state.pending ? { id: state.nextId++, kind: 'distressresult', title: won ? 'They are safe' : 'The call ends in grief', text, choices: [{ key: 'ok', label: 'Continue' }] } : null;
  if (p) { p.result = out; p.speaker = NEIGHBOURS[call.who]?.speaker || 'sato'; p.tone = won ? 'good' : 'bad'; state.pending.push(p); }
  log(state, text);
  return { ok: true, msg: won ? `${call.title}: they are safe.` : `${call.title}: lost.`, result: out };
}

// A gift on a win: DISTRESS.gift chance (always for a scenario that names one, the first time it is won): the Lantern
// of Thanks' blueprint (once), a rare machine given freely, or research.
function giftFor(state, C, rng, call) {
  const d = ensureDistress(state), sure = C.gift && !d.log.some((e) => e.won && e.scenario === call.scenario);
  if (!sure && rng() >= DISTRESS.gift[dk(state)]) return null;
  const opts = [];
  if (!state.unlocked.includes('thankslantern')) opts.push('blueprint');
  opts.push('machine', 'research');
  const kind = C.gift && opts.includes(C.gift) ? C.gift : opts[Math.floor(rng() * opts.length)];
  if (kind === 'blueprint') {
    state.unlocked.push('thankslantern');
    return { kind, text: 'a blueprint, given in thanks: the Lantern of Thanks (Build › Beautify)' };
  }
  if (kind === 'machine') {
    const pool = DISTRESS.machines.filter((t) => MACHINE[t]), type = pool[Math.floor(rng() * pool.length)];
    addGuardian(state, type, { free: DISTRESS.free, level: 3 });
    return { kind, type, text: `a ${machineOf(state, type).name}, given freely, with ${DISTRESS.free} days of free upkeep` };
  }
  const n = DISTRESS.research * (call.ring || 1);
  state.research.points += n;
  return { kind: 'research', n, text: `their survey records: ${n} research points` };
}

// Settings › Distress calls. Off: an open call is withdrawn (not one being fought) and none comes.
export function setDistress(state, on) {
  state.options ??= {};
  state.options.distress = !!on;
  const d = ensureDistress(state);
  if (!on && d.open && !d.fighting) { state.pending = state.pending.filter((p) => !(p.kind === 'distress' && p.call === d.open.id)); d.open = null; }
  if (on && d.next != null && d.next < state.day) d.next = null;
  return { ok: true, msg: on ? 'Distress calls on: now and then someone out on the chart will ask for help.' : 'Distress calls off: nobody will call for help until you turn them on again.' };
}

// What the interface shows: the open call, when the next might come (roughly), the log.
export function distressStatus(state) {
  const d = ensureDistress(state);
  return { on: distressOn(state), open: d.open, fighting: d.fighting, count: d.count, since: d.since, log: d.log.slice().reverse(), gifts: d.gifts, met: { ...d.met } };
}
