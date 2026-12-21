// Sato's Harvest: which hero this game is played as (owner 2026-12-21: "the option to play as Rell as well, and Sato becomes
// another character"). The ids never change: the player is always id 'sato' and the Guardians' commander is always id 'kestrel'.
// In a Rell game their pictures and models trade places (artId, artSlot) and every shown line goes through heroText: an
// override from rell.js when the line needs rewriting, otherwise the two names and ranks swapped. No DOM here (node tests use it).
import { RELL_LINES, RELL_RULES } from './rell.js';

let hero = 'sato';
export const getHero = () => hero;
export const isRell = () => hero === 'rell';
export const setHero = (h) => { hero = h === 'rell' ? 'rell' : 'sato'; return hero; };
const OTHER = { sato: 'kestrel', kestrel: 'sato' };
// Captain Sato in a Rell game is an officer, not a farmer (owner 2026-12-21: "Sato's look should be different. It seems like
// she is also a farmer"). Until she has her own pictures and model: a built figure in Guardians' navy, and the uniformed
// portrait from the colony game by her name, with no farm-clothes bust beside the dialogue.
export const CAPTAIN = { look: { skin: '#f8dcc4', hair: '#1d2440', eye: '#7a4a22', top: '#1f2a4a', bottom: '#1b2238', style: 'bob' }, face: 'art/colony/portrait/sato.webp' };
export const isCaptain = (id) => hero === 'rell' && id === 'kestrel';
export const artId = (id) => (hero === 'rell' && OTHER[id]) || id;
export const artSlot = (slot) => (hero === 'rell' && typeof slot === 'string' ? slot.replace(/^people\/(sato|kestrel)(?=_|$)/, (m, a) => 'people/' + OTHER[a]) : slot);

const PAIRS = [['Mira Sato', 'Rell Kestrel'], ['M. Sato', 'R. Kestrel'], ['Sato', 'Kestrel'], ['Mira', 'Rell'], ['Captain', 'Commander'], ['SATO', 'KESTREL']];
const SWAP = {}; for (const [a, b] of PAIRS) { SWAP[a] = b; SWAP[b] = a; }
// The game keeps its name whoever farms the field.
const WORDS = /Sato['’]s Harvest|\b(?:Mira Sato|Rell Kestrel|M\. Sato|R\. Kestrel|Sato|Kestrel|Mira|Rell|Captain|Commander|SATO|KESTREL)\b/g;
export const swapNames = (text) => text.replace(WORDS, (m) => SWAP[m] || m);
const KEYS = Object.keys(RELL_LINES).filter((k) => k.length >= 16).sort((a, b) => b.length - a.length), MAYBE = /Sato|Kestrel|Mira|Rell|Captain|Commander|SATO|KESTREL|\b[Ss]he\b|\b[Hh]er/;
// A line as a Rell game shows it. Whole-line overrides first, then overrides found inside a longer text, then the swap.
export function rellText(text) {
  if (typeof text !== 'string' || !text) return text;
  if (Object.prototype.hasOwnProperty.call(RELL_LINES, text)) return RELL_LINES[text];
  const t = text.trim(); if (t !== text && Object.prototype.hasOwnProperty.call(RELL_LINES, t)) return text.replace(t, () => RELL_LINES[t]);
  if (!MAYBE.test(text)) return text;
  const kept = []; let out = text;
  for (const k of KEYS) if (out.includes(k)) out = out.split(k).join(`\u0001${kept.push(RELL_LINES[k]) - 1}\u0002`);
  for (const [rx, to] of RELL_RULES) out = out.replace(rx, (...a) => `\u0001${kept.push(typeof to === 'function' ? to(...a) : a[0].replace(rx, to)) - 1}\u0002`);
  return swapNames(out).replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]);
}
export const heroText = (text) => (hero === 'rell' ? rellText(text) : text);
