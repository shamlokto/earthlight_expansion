// Earthlight Space Colony Rebuild, version 15 (docs/COLONY-V15.md): city ranks, growth that feels rewarding.
// The owner (2026-12-11): late game "the incentive to grow is reduced"; their fun is "building new things and the
// beautiful graphics, the SimCity-like feeling". So Eden earns a title as it grows (Settlement, Town, City,
// Metropolis, Jewel of Orbit). Each rank comes with a moment (Ruess, Sato or the General), a small permanent bonus,
// the title in the top bar, and a new set of city-beautification pieces in the build menu (data/buildings.js `rank`).
// Pure: no DOM, no randomness.
//   * The count is Eden's colonists plus the Hope's on Earth (state.hope.pop): the Ark carries Eden's own people
//     down, so sending them must never feel like shrinking.
//   * A rank once reached is kept for good (like a landmark's requirement): losing colonists later takes nothing away.
// state.ranks = { at: index into RANKS, days: { key: day reached } }
import { BUILDINGS } from './data/buildings.js';

export const RANKS = [
  { key: 'settlement', name: 'Settlement', pop: 0 },
  { key: 'town', name: 'Town', pop: 1000, speaker: 'ruess', bonus: 'One more construction crew, for good.',
    line: 'The Council\'s forms still say "Eden, settlement". I have crossed it out on every one of them. We are a town now, Governor, and a town wants proper streets. I have drawn you a boulevard, and a fountain, and the General will hate the statue.' },
  { key: 'city', name: 'City', pop: 5000, speaker: 'sato', bonus: 'Tourism +15%: Eden is on the liners\' maps.',
    line: 'Flew the length of the main deck at dusk, sir. The liner pilots call it a city now, and they ask what there is to see. Give them a plaza worth landing for, and a park under glass.' },
  { key: 'metropolis', name: 'Metropolis', pop: 10000, speaker: 'general', bonus: 'Trade: every sale at the Market fetches 10% more.',
    line: 'Ten thousand. When I sold the fleet there were a few hundred of us and a ruin that leaked. Now the traders queue at our dock. Build it tall, and light it, so they can see it from the coast.' },
  { key: 'jewel', name: 'Jewel of Orbit', pop: 20000, speaker: 'general', bonus: '+4 happiness for the whole colony: pride in the brightest city above Earth.',
    line: 'They call us the Jewel of Orbit down on the coast. I never meant to build a jewel. I meant to keep people alive. It seems that if you do that long enough, and well enough, this is what it looks like.' },
];
export const RANK = Object.fromEntries(RANKS.map((r, i) => [r.key, { ...r, index: i }]));
export const RK = { crews: 1, tourism: 1.15, trade: 1.1, happy: 4 };

export function ensureRanks(state) {
  state.ranks ??= { at: 0, days: {} };
  state.ranks.at ??= 0; state.ranks.days ??= {};
  return state.ranks;
}
// Who counts: Eden's colonists and the Hope's.
export const rankPop = (state) => Math.floor((state.pop || 0) + (state.hope?.pop || 0));
const at = (state) => state?.ranks?.at || 0;
export const rankOf = (state) => RANKS[Math.min(RANKS.length - 1, at(state))];
export const nextRank = (state) => RANKS[at(state) + 1] || null;
export const hasRank = (state, key) => at(state) >= (RANK[key]?.index ?? 99);
// The beautification pieces a rank unlocks (data/buildings.js `rank`).
export const rankPieces = (key) => BUILDINGS.filter((d) => d.rank === key).map((d) => d.key);
export const rankWhy = (d) => { const r = RANK[d.rank]; return r ? `Unlocks when Eden becomes a ${r.name} (${r.pop.toLocaleString('en-US')} colonists).` : null; };

// ---------------------------------------------------------------- the lasting bonuses (rules.js, sim.js, tourism.js read these)
export const rankCrews = (state) => (hasRank(state, 'town') ? RK.crews : 0);
export const rankTourism = (state) => (hasRank(state, 'city') ? RK.tourism : 1);
export const rankTrade = (state) => (state && hasRank(state, 'metropolis') ? RK.trade : 1);
export const rankHappy = (state) => (hasRank(state, 'jewel') ? [{ label: 'Jewel of Orbit', value: RK.happy }] : []);

// The top bar's title and the Growing Eden help: { name, pop, next, need, share, ranks: [...] }.
export function rankStatus(state) {
  const r = rankOf(state), n = nextRank(state), pop = rankPop(state);
  return {
    key: r.key, name: r.name, pop, next: n ? n.name : null, need: n ? n.pop : null,
    share: n ? Math.max(0, Math.min(1, (pop - r.pop) / (n.pop - r.pop))) : 1,
    ranks: RANKS.map((x, i) => ({ key: x.key, name: x.name, pop: x.pop, bonus: x.bonus || '', reached: i <= at(state), day: state.ranks?.days?.[x.key] ?? null, pieces: rankPieces(x.key) })),
  };
}
// The top bar's label: "Eden · Town".
export const rankTitle = (state) => `Eden · ${rankOf(state).name}`;

// Each day (sim.js, after the landmarks): a rank reached unlocks its pieces and plays its moment. An old save that is
// already past several ranks gets one moment (the highest) and a log line for the others. Returns the new rank or null.
export function ranksDay(state, { say, ask }) {
  const rs = ensureRanks(state), pop = rankPop(state);
  let reached = null;
  while (rs.at + 1 < RANKS.length && pop >= RANKS[rs.at + 1].pop) {
    rs.at++;
    const r = RANKS[rs.at];
    rs.days[r.key] = state.day;
    for (const k of rankPieces(r.key)) if (!state.unlocked.includes(k)) state.unlocked.push(k);
    if (reached) say('rank', `Eden became a ${reached.name}. ${reached.bonus}`);
    reached = r;
  }
  if (!reached) return null;
  const names = rankPieces(reached.key).map((k) => BUILDINGS.find((d) => d.key === k).name);
  const p = ask('rank', `Eden is a ${reached.name}`, `${pop.toLocaleString('en-US')} colonists: Eden is now a ${reached.name}. ${reached.bonus} New in the Beautify tab: ${names.join(', ')}.`);
  p.speaker = reached.speaker; p.quote = reached.line; p.rank = reached.key;
  return reached;
}
