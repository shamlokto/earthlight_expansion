// Sato's Harvest: the interface (plain DOM over the 3D view): HUD, rucksack bar, dialogue with
// portraits, picture and film scenes, shops, the menu and the morning report.
import * as THREE from 'three';
import { portraitUrl, warmPerson, loadPortraits } from './expressions.js';
import * as art from './art.js';
import { ITEMS, CROPS, SEASONS, TOOL_LEVELS, FRUIT_TREES, TREE_DAYS, ROBOT_JOBS, RELICS } from './data.js';
import * as sim from './sim.js';
import { NPCS, HELP, FESTIVALS, RADIO, memoryCatalogue } from './story.js';
import { LOGS as LOG_TEXT } from './story.js';
import { LOWER_LOGS } from './data.js';
import { portrait as svgPortrait } from '../expansion/portraits.js';
import { lookPortrait } from './lookportrait.js';
import { heroText, isRell } from './hero.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const WEATHER_ICON = { sun: '☀', rain: '🌧', storm: '⛈', snow: '❄' };

// ---------------------------------------------------------------- icons
// Drawn icons for things the art pack has no picture of (tools, seed bag, meals, a few finds).
const S = (b) => `<svg viewBox="0 0 64 64" class="fm-ico">${b}</svg>`;
const WOOD = '#b07a45', IRON = '#9fb0bf', INK = '#4a3524';
const DRAWN = {
  hoe: `<path d="M14 54 46 14" stroke="${WOOD}" stroke-width="5" stroke-linecap="round"/><path d="M40 8 56 16 50 26 42 20Z" fill="${IRON}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  axe: `<path d="M16 56 44 14" stroke="${WOOD}" stroke-width="5" stroke-linecap="round"/><path d="M36 8c10-2 18 4 20 14-8 0-14 4-18 10L30 22c4-4 6-8 6-14Z" fill="${IRON}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  hammer: `<path d="M18 56 40 22" stroke="${WOOD}" stroke-width="5" stroke-linecap="round"/><rect x="26" y="8" width="30" height="16" rx="4" transform="rotate(32 41 16)" fill="#8794a3" stroke="${INK}" stroke-width="2"/>`,
  sickle: `<path d="M18 56 28 40" stroke="${WOOD}" stroke-width="6" stroke-linecap="round"/><path d="M28 40C16 22 30 6 52 12 36 14 28 24 34 38Z" fill="${IRON}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  can: `<path d="M14 26h28l-3 28H17Z" fill="#6fb4dc" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M42 32 58 20M55 16l6 8" stroke="#4d93bd" stroke-width="4" stroke-linecap="round"/><path d="M18 26c0-14 20-14 20 0" fill="none" stroke="#4d93bd" stroke-width="4"/>`,
  rod: `<path d="M10 56 52 8" stroke="#c9a05c" stroke-width="3.5" stroke-linecap="round"/><path d="M52 8v30" stroke="#888" stroke-width="1.5"/><circle cx="52" cy="42" r="5" fill="#e2463a" stroke="${INK}" stroke-width="1.5"/><circle cx="20" cy="46" r="5" fill="#777" stroke="${INK}" stroke-width="1.5"/>`,
  milker: `<path d="M18 22h28l-4 32H22Z" fill="#e8eef2" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M18 22c0-10 28-10 28 0" fill="none" stroke="#9aa7b3" stroke-width="3"/><path d="M24 34h16" stroke="#9aa7b3" stroke-width="2"/>`,
  brush: `<rect x="10" y="20" width="44" height="14" rx="6" fill="${WOOD}" stroke="${INK}" stroke-width="2"/><path d="M14 34v14M20 34v15M26 34v14M32 34v15M38 34v14M44 34v15M50 34v14" stroke="#e8d9a8" stroke-width="3.5" stroke-linecap="round"/>`,
  seedbag: `<path d="M18 22c-8 12-8 34 14 34s22-22 14-34Z" fill="#d9bf8a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M20 22 16 10l8 4 8-6 8 6 8-4-4 12Z" fill="#c9aa72" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M20 22h24" stroke="#b0503f" stroke-width="3" stroke-linecap="round"/>`,
  frostcap: `<path d="M10 32c0-22 44-22 44 0Z" fill="#bfe3f5" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M26 32h12l2 20H24Z" fill="#f4f8fb" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="22" r="3" fill="#fff"/><circle cx="38" cy="18" r="2.5" fill="#fff"/><circle cx="44" cy="26" r="2" fill="#fff"/>`,
  egg: `<ellipse cx="32" cy="35" rx="15" ry="20" fill="#fbf1de" stroke="${INK}" stroke-width="2"/><ellipse cx="26" cy="27" rx="4" ry="6" fill="#fff" opacity=".8"/>`,
  bread: `<path d="M10 34c0-22 44-22 44 0v14H10Z" fill="#d99a4e" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M22 22l4 8M32 20l4 8M42 22l4 8" stroke="#f3cf8e" stroke-width="3" stroke-linecap="round"/>`,
  soup: `<path d="M8 30h48c0 16-10 24-24 24S8 46 8 30Z" fill="#f2efe8" stroke="${INK}" stroke-width="2"/><ellipse cx="32" cy="30" rx="24" ry="6" fill="#e58b3a" stroke="${INK}" stroke-width="2"/><path d="M24 18c-3-5 3-6 0-11M36 18c-3-5 3-6 0-11" fill="none" stroke="#bbb" stroke-width="2" stroke-linecap="round"/>`,
  pie: `<path d="M6 40 32 14l26 26Z" fill="#e2a85a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M6 40h52v8H6Z" fill="#c9843c" stroke="${INK}" stroke-width="2"/><path d="M24 32h16M28 26h8" stroke="#a3402e" stroke-width="3" stroke-linecap="round"/>`,
  tea: `<path d="M12 26h32v10c0 12-6 18-16 18S12 48 12 36Z" fill="#f2efe8" stroke="${INK}" stroke-width="2"/><path d="M44 30c12-2 12 14 0 12" fill="none" stroke="${INK}" stroke-width="2.5"/><ellipse cx="28" cy="27" rx="15" ry="4" fill="#9cbf6a"/><path d="M24 16c-3-5 3-6 0-10" fill="none" stroke="#bbb" stroke-width="2" stroke-linecap="round"/>`,
  tonic: `<path d="M26 8h12v10l8 10v26H18V28l8-10Z" fill="#8fd6c9" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><rect x="25" y="5" width="14" height="6" rx="2" fill="${WOOD}" stroke="${INK}" stroke-width="1.5"/><path d="M22 36h20v12H22Z" fill="#fff" opacity=".7"/><path d="M32 38v8M28 42h8" stroke="#d9463a" stroke-width="2.5"/>`,
  seedtin: `<rect x="12" y="20" width="40" height="32" rx="5" fill="#7fa37a" stroke="${INK}" stroke-width="2"/><rect x="10" y="14" width="44" height="10" rx="4" fill="#9bbd92" stroke="${INK}" stroke-width="2"/><path d="M32 46V34m0 4c-8 0-8-8-8-8 6 0 8 4 8 8Zm0-2c6 0 8-6 8-6-6 0-8 2-8 6Z" fill="#e8f2d8" stroke="#e8f2d8" stroke-width="1.5"/>`,
  musicbox: `<rect x="10" y="30" width="44" height="22" rx="4" fill="#a8683f" stroke="${INK}" stroke-width="2"/><path d="M10 30 16 12h38l0 18Z" fill="#c98a55" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="41" r="5" fill="#e8c46a" stroke="${INK}" stroke-width="1.5"/><path d="M40 22v-8l8-2v8" fill="none" stroke="#fff3c9" stroke-width="2"/>`,
  datachip: `<rect x="14" y="14" width="36" height="36" rx="5" fill="#3d5a80" stroke="${INK}" stroke-width="2"/><rect x="24" y="24" width="16" height="16" rx="2" fill="#7dffb0"/><path d="M20 8v6M32 8v6M44 8v6M20 50v6M32 50v6M44 50v6M8 20h6M8 32h6M8 44h6M50 20h6M50 32h6M50 44h6" stroke="#c9d6e2" stroke-width="3" stroke-linecap="round"/>`,
  ring: `<circle cx="32" cy="38" r="15" fill="none" stroke="#e8b830" stroke-width="6"/><path d="M24 18l8-10 8 10-8 8Z" fill="#8fe3f0" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  lumber: `<rect x="8" y="34" width="48" height="12" rx="6" fill="${WOOD}" stroke="${INK}" stroke-width="2"/><rect x="14" y="20" width="40" height="12" rx="6" fill="#c08a52" stroke="${INK}" stroke-width="2"/><circle cx="14" cy="40" r="4" fill="#e8c99a"/><circle cx="20" cy="26" r="4" fill="#e8c99a"/>`,
  feed: `<path d="M16 20h32l4 34H12Z" fill="#e3cf9a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M20 20c0-10 24-10 24 0" fill="#d1b877" stroke="${INK}" stroke-width="2"/><circle cx="26" cy="36" r="2.5" fill="#c9853a"/><circle cx="36" cy="40" r="2.5" fill="#c9853a"/><circle cx="30" cy="46" r="2.5" fill="#c9853a"/>`,
  basket: `<path d="M10 30h44l-6 24H16Z" fill="#c99a5a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M14 38h36M16 46h32M24 30l-2 24M32 30v24M40 30l2 24" stroke="#9a6a35" stroke-width="2"/><path d="M18 30c0-18 28-18 28 0" fill="none" stroke="#9a6a35" stroke-width="4"/>`,
  field_chest: `<rect x="10" y="26" width="44" height="26" rx="4" fill="#5f7f8f" stroke="${INK}" stroke-width="2"/><path d="M10 28c0-10 44-10 44 0Z" fill="#8a6a45" stroke="${INK}" stroke-width="2"/><rect x="28" y="30" width="8" height="8" rx="2" fill="#ffd36a" stroke="${INK}" stroke-width="1.5"/>`,
  solar_panel: `<path d="M8 20h48l-6 22H14Z" fill="#2f4f7f" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M22 20l-3 22M34 20v22M46 20l3 22M11 31h42" stroke="#7fb2e8" stroke-width="1.5"/><path d="M32 42v12M22 56h20" stroke="#9fb0bf" stroke-width="4" stroke-linecap="round"/>`,
  battery: `<rect x="14" y="16" width="36" height="40" rx="5" fill="#d9dee3" stroke="${INK}" stroke-width="2"/><rect x="26" y="10" width="12" height="7" rx="2" fill="#9fb0bf" stroke="${INK}" stroke-width="1.5"/><rect x="19" y="46" width="26" height="6" rx="2" fill="#e2463a"/>`,
  battery_full: `<rect x="14" y="16" width="36" height="40" rx="5" fill="#d9dee3" stroke="${INK}" stroke-width="2"/><rect x="26" y="10" width="12" height="7" rx="2" fill="#9fb0bf" stroke="${INK}" stroke-width="1.5"/><rect x="19" y="21" width="26" height="31" rx="2" fill="#5fd08a"/><path d="M34 24 26 38h7l-3 11 9-15h-7Z" fill="#fff"/>`,
  sapling: `<path d="M14 54h36l-4-10H18Z" fill="#a8783f" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M32 44V20" stroke="#6b4a2a" stroke-width="3"/><path d="M32 30c-12 0-14-12-14-12 10 0 14 6 14 12Zm0-6c10 0 14-10 14-10-10 0-14 4-14 10Z" fill="#6fbf5a" stroke="${INK}" stroke-width="1.5"/>`,
  fodder: `<rect x="10" y="22" width="44" height="30" rx="6" fill="#e0c060" stroke="${INK}" stroke-width="2"/><path d="M10 32h44M10 42h44" stroke="#b08a2e" stroke-width="2"/><path d="M22 22v30M42 22v30" stroke="#a3402e" stroke-width="3"/>`,
};
const KIND_COLOR = { material: '#c9b28a', artisan: '#e0a83a', craft: '#c96a9a', fruit: '#d8564a', sapling: '#5f9a3a', placeable: '#5f7f8f', part: '#8a98a6', keepsake: '#c98ab0', tool: '#6f7f95', seed: '#8a6f3d', crop: '#4f9a3a', animal: '#d9c79a', fish: '#3f7fa8', forage: '#7a9a4a', ore: '#77736d', relic: '#b08d3c', valuable: '#d4a63a', food: '#c9853a', stock: '#a37a4f' };
// Round fruit and forage drawn in their own colour when the art pack has no picture yet.
const ROUND = { coffee_bean: '#6b4226', colony_coffee: '#4a2b18', noble_grape: '#5a2f7a', noble_grape_juice: '#6e2248', noble_wine: '#7a2040', belt_pepper: '#c8372d', ember_tea: '#5a3a2a', star_drops: '#f2b84b', smoked_eel: '#8a6a4a', moon_cheese: '#f0ead2', silk_scarf: '#b48ad8', music_box: '#c9a24a', star_chart: '#3f5f9a', glass_marbles: '#4fc0d8', paper_lantern: '#f08a5a', yard_glow: '#6fe8d8', star_plum: '#9a5ad8', comet_ice: '#cfeefa', star_metal: '#c9d2dc', colony_feast: '#e0782a', founders_cake: '#e8c46a', cherry: '#c8102e', peach: '#ffa48a', apple: '#d8362a', persimmon: '#f07a1a', wild_apple: '#d8a03a', wild_grape: '#5a2f7a', chestnut: '#7a4a2a', pine_nut: '#a07a4a', honeycomb: '#f0b32a', winter_root: '#efe2c8', bamboo_shoot: '#c9d27a', wild_mint: '#58c08a', fiddlehead: '#7a9a3a', matsutake: '#e8d8b8' };
const roundIcon = (c, id) => id === 'honeycomb' ? `<path d="M20 18h12l6 10-6 10H20l-6-10Z M38 28h12l6 10-6 10H38l-6-10Z M20 38h12l6 10-6 10H20l-6-10Z" fill="${c}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`
  : id === 'matsutake' ? `<path d="M12 30c0-16 40-16 40 0Z" fill="#a8743f" stroke="${INK}" stroke-width="2"/><path d="M26 30h12l3 24H23Z" fill="${c}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`
  : ['bamboo_shoot', 'fiddlehead', 'wild_mint', 'winter_root'].includes(id) ? `<path d="M32 56C18 44 22 20 32 8c10 12 14 36 0 48Z" fill="${c}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M32 52V16" stroke="${INK}" stroke-width="1.5" opacity=".5"/>`
  : `<circle cx="32" cy="36" r="18" fill="${c}" stroke="${INK}" stroke-width="2"/><ellipse cx="25" cy="29" rx="5" ry="4" fill="#fff" opacity=".45"/><path d="M32 18c2-6 6-9 10-9-1 5-5 8-10 9Z" fill="#5fae4a" stroke="${INK}" stroke-width="1.5"/>`;
// A fish the art pack has no picture for yet: a fish shape in its own colours (body, fin; a gold ring for a legendary).
const FISH_TINT = { fish_reedling: ['#7d8f4a', '#c9d49a'], fish_dawnscale: ['#e89a7a', '#ffd3a8'], fish_rainbarb: ['#6f8aa3', '#cfe3f2'], fish_lantern_cat: ['#5a4632', '#ffb84a'],
  fish_spokerun: ['#c9ced6', '#ee7d5a'], fish_paneray: ['#bfe6ea', '#86c4cc'], fish_stormgar: ['#3f4a5c', '#c8a8ff'], fish_cloudfin: ['#d9dde3', '#f6f8fb'],
  fish_cistern_sturgeon: ['#7a7466', '#a8925f'], fish_earthlight_trout: ['#2f6fb0', '#5fbf6a'], fish_sailfin: ['#e8b830', '#fff3b0'], fish_halo_eel: ['#1f2a5a', '#e6eeff'],
  fish_deep_angler: ['#2c2f38', '#5fe3d0'], fish_ferryman: ['#1e1e24', '#f0e6d0'], fish_mochi: ['#f4efe2', '#e8c46a'], fish_admiral: ['#b08d3c', '#e8d28a'] };
const fishIcon = (id) => { const [b, f] = FISH_TINT[id] || ['#5f8fb0', '#a9cfe3'], legend = /^Legendary/.test(ITEMS[id].desc || '');
  return `${legend ? '<circle cx="32" cy="32" r="28" fill="none" stroke="#e8b830" stroke-width="3" opacity=".8"/>' : ''}<path d="M44 32 58 20v24Z" fill="${f}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M26 22c4-6 10-6 12 0Z" fill="${f}" stroke="${INK}" stroke-width="1.5"/><ellipse cx="28" cy="32" rx="20" ry="11" fill="${b}" stroke="${INK}" stroke-width="2"/><path d="M14 36c8 4 20 4 30-2" stroke="${f}" stroke-width="2.5" fill="none" opacity=".8"/><circle cx="17" cy="29" r="2.5" fill="#fff"/><circle cx="16.5" cy="29" r="1.2" fill="${INK}"/>`; };
export function icon(id) {
  const it = ITEMS[id]; if (!it) return '';
  if (it.iconOf && !art.url('icons/' + id)) return `<span class="fm-ico fm-aged t${it.tier || 0}">${icon(it.iconOf)}${it.tier ? `<b>${it.tier > 1 ? '★★' : '★'}</b>` : ''}</span>`;   // a cellar good: the plain good with a star badge
  const u = art.url('icons/' + id) || (it.kind === 'crop' ? art.url(`sprites/crop_${id}_2`) : null);
  if (u) return `<img class="fm-ico" src="${u}" alt="">`;
  if (it.kind === 'seed') { const c = it.crop, cu = c && (art.url('icons/' + c) || art.url(`sprites/crop_${c}_2`)), bag = art.url('icons/seedbag'); return `<span class="fm-ico fm-seed">${bag ? `<img src="${bag}" alt="">` : S(DRAWN.seedbag)}${cu ? `<img class="fm-mini" src="${cu}" alt="">` : ''}</span>`; }
  if (DRAWN[id]) return S(DRAWN[id]);
  if (it.kind === 'sapling') return S(DRAWN.sapling);
  if (ROUND[id]) return S(roundIcon(ROUND[id], id));
  if (it.kind === 'fish') return S(fishIcon(id));
  const ab = it.name.replace(/[^A-Za-z ]/g, '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || it.name.slice(0, 2);
  return `<span class="fm-ico fm-fake" style="background:${KIND_COLOR[it.kind] || '#666'}">${it.kind === 'seed' ? '✿' : esc(ab)}</span>`;
}
export { lookPortrait };
const OUTFIT_PORTRAITS = new Set(['military', 'festival', 'explorer', 'starlight']);
let activeOutfit = null;
function outfitPortrait(who) {
  return who === 'sato' && !isRell() && OUTFIT_PORTRAITS.has(activeOutfit) ? art.url(`people/sato_${activeOutfit}`) : null;
}
export function face(who) {
  const n = NPCS[who]; if (!n) return '';
  const op = outfitPortrait(who); if (op) return `<div class="fm-face"><img src="${op}" alt="" style="object-fit:cover;object-position:50% 8%"></div>`;
  const px = portraitUrl(who); if (px) return `<div class="fm-face"><img src="${px}" alt="" style="object-fit:cover;object-position:50% 8%"></div>`;   // the new neutral bust (expressions.js)
  const own = art.url(`people/${who}_portrait`) || art.url(`people/${who}_front`); if (own) return `<div class="fm-face"><img src="${own}" alt=""></div>`;
  if (n.portrait && n.portrait.startsWith('art/farm/people/') && !art.has(`people/${who}_front`)) return `<div class="fm-face" style="display:grid;place-items:center;background:${n.look.top};color:#fff;font:700 26px var(--f-display)">${esc((n.short || n.name)[0])}</div>`;   // no portrait yet: an initial in their colours
  if (n.portrait && n.portrait.startsWith('svg:')) return `<div class="fm-face">${svgPortrait(n.portrait.slice(4))}</div>`;
  if (n.portrait && n.portrait.startsWith('look:')) return `<div class="fm-face">${lookPortrait(n)}</div>`;
  return `<div class="fm-face"><img src="${n.portrait}" alt=""></div>`;
}

// ---------------------------------------------------------------- HUD
export function hud(state, extra = {}) {
  const p = state.player;
  activeOutfit = sim.outfitToday(state);
  $('hDate').textContent = sim.dateLabel(state); $('hTime').textContent = sim.timeLabel(state);
  $('hWeather').textContent = WEATHER_ICON[state.weather] || ''; $('hMoney').textContent = p.money.toLocaleString() + ' cr';
  const pct = Math.max(0, Math.round(100 * p.stamina / p.maxStamina));
  $('hStam').style.width = pct + '%'; $('hStam').className = pct < 20 ? 'low' : pct < 45 ? 'mid' : '';
  $('hPlace').textContent = extra.place || '';
  const cn = sim.chapterNow(state), nq = cn.goals.find((q) => !q.done), next = nq && { title: (cn.ch ? `Ch. ${cn.ch} · ${cn.title} (${cn.done}/${cn.goals.length}): ` : '') + nq.title, hint: nq.hint };   // the chapter's next goal (2026-12-06)
  if (p.rested > 0) $('hStam').parentElement.title = `Stamina · rested +${p.rested}`; else $('hStam').parentElement.title = 'Stamina';
  $('hStam').parentElement.classList.toggle('rested', p.rested > 0);
  const qh = extra.quest ? `<b>Favour for ${esc(extra.quest.who)}</b><span>${esc(extra.quest.text)}</span>` : '';
  if (extra.trip) { $('hGoal').innerHTML = `<b>${esc(extra.trip.title)}</b><span>${esc(extra.trip.hint)}</span>`; $('hGoal').hidden = false; }   // on Earth: the trip's goal, not the farm's
  else { $('hGoal').innerHTML = (next ? `<b>${esc(next.title)}</b><span>${esc(next.hint)}</span>` : '') + qh; $('hGoal').hidden = !next && !qh; }
  let h = '';
  p.inv.forEach((s, i) => {
    let tag = '';
    if (s) { const it = ITEMS[s.id]; tag = it.kind === 'tool' ? (s.id === 'can' ? `<i>${p.water}</i>` : (p.toolLevel[s.id] > 1 ? `<i>${'★'.repeat(p.toolLevel[s.id] - 1)}</i>` : '')) : (s.n > 1 ? `<i>${s.n}</i>` : ''); }
    const off = extra.trip && s && ITEMS[s.id].kind === 'tool';   // on Earth the farm tools stay in the rucksack, dimmed: the Pallas does the work
    h += `<button class="fm-slot${i === p.sel && !extra.trip ? ' sel' : ''}" data-slot="${i}" title="${s ? esc(ITEMS[s.id].name) + (off ? ' (not used on Earth)' : '') : ''}"${off ? ' style="opacity:.32;filter:grayscale(1)"' : ''}>${s ? icon(s.id) : ''}${tag}<u>${i < 9 ? i + 1 : i === 9 ? 0 : ''}</u></button>`;
  });
  const bar = $('bar'); bar.innerHTML = h;
  // 25–30 slots: two even rows on a wide screen; on a phone rows of ten, the slots shrunk to fit.
  const n = p.inv.length, narrow = innerWidth < 700, cols = narrow ? Math.min(n, 10) : n > 20 ? Math.ceil(n / 2) : n;
  const size = Math.max(26, Math.min(narrow ? 44 : 52, Math.floor((innerWidth * 0.96 - 14 - 5 * (cols - 1)) / cols)));
  bar.style.setProperty('--cols', cols); bar.style.setProperty('--slot', size + 'px'); bar.classList.add('grid');
  $('hud').style.setProperty('--barH', (bar.offsetHeight || 64) + 'px');
  const s = p.inv[p.sel]; $('hHeld').textContent = extra.held != null ? extra.held : s ? ITEMS[s.id].name + (ITEMS[s.id].kind === 'tool' && p.toolLevel[s.id] ? ` · ${TOOL_LEVELS[p.toolLevel[s.id]]}` : '') : 'Empty hands';
}
export function prompt(text) { const e = $('prompt'); e.hidden = !text; if (text) e.innerHTML = text; }
let toastT = 0;
export function toast(msg, ms = 2600) {
  if (!msg) return; const e = document.createElement('div'); e.className = 'fm-toast'; e.textContent = msg; $('toasts').appendChild(e);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => e.classList.add('out'), ms); setTimeout(() => e.remove(), ms + 500); toastT = performance.now();
}
export function gainedToast(gained) { for (const g of gained || []) toast(`+${g.n} ${ITEMS[g.id] ? ITEMS[g.id].name : g.id}`); }
export function fade(on, ms = 350) { const f = $('fade'); f.style.transitionDuration = ms + 'ms'; f.classList.toggle('on', on); return new Promise((r) => setTimeout(r, ms + 30)); }

// ---------------------------------------------------------------- scenes (pictures and films behind dialogue)
export function scene(name) {
  const e = $('scene');
  if (!name) { e.hidden = true; e.innerHTML = ''; e.dataset.name = ''; return; }
  if (e.dataset.name === name) return;
  e.dataset.name = name; e.hidden = false;
  const v = art.url('video/' + name), p = art.url('scenes/' + name);
  e.innerHTML = (p ? `<img src="${p}" alt="">` : '<div class="fm-noscene"></div>') + (v ? `<video src="${v}" ${p ? `poster="${p}"` : ''} autoplay loop muted playsinline></video>` : '');
}

// ---------------------------------------------------------------- dialogue
let dlgResolve = null, dlgLines = [], dlgIndex = 0, typing = null;
export const talking = () => !!dlgResolve || !$('choice').hidden;
function showLine() {
  const l = dlgLines[dlgIndex], n = NPCS[l.who];
  if (l.art) scene(l.art);
  const isVane = !n && typeof l.text === 'string' && /^(?:\([^)]*\)\s*)?Dr\. Vane\b/.test(l.text);
  const vaneUrl = isVane ? art.url('people/dr_vane_portrait') : null;
  // the speaker: an outfit portrait (Sato), Dr. Vane portrait, an expression bust (expressions.js), else the full-body front picture;
  // the small face by the name shows the same expression (2026-11-21), so the two never disagree
  const op = n && outfitPortrait(l.who);
  const bu = op || vaneUrl || (n && portraitUrl(l.who, l.ex));
  $('dFace').innerHTML = !(n || vaneUrl) ? '' : bu ? `<div class="fm-face"><img src="${bu}" alt="" style="object-fit:cover;object-position:50% 8%"></div>` : face(l.who); $('dFace').hidden = !(n || vaneUrl);
  const su = bu || (n && art.url(`people/${l.who}_front`)), sd = $('dStand'); sd.hidden = !su;
  if (su && sd.dataset.src !== su) { if (n && sd.dataset.who !== l.who) warmPerson(l.who); sd.dataset.who = vaneUrl ? 'dr_vane' : l.who; sd.dataset.src = su; sd.innerHTML = `<img src="${su}" alt="">`; sd.className = (l.who === 'sato' ? 'left' : 'right') + (l.who === 'moth' ? ' child' : '') + (bu ? ' bust' : ''); }
  $('dName').textContent = n ? n.name : vaneUrl ? 'Dr. Aris Vane' : ''; $('dName').hidden = !(n || vaneUrl);
  $('dialog').className = 'fm-dialog' + ((n || vaneUrl) ? '' : ' narr');
  const t = $('dText'); t.textContent = ''; const t0 = performance.now(); clearInterval(typing);
  typing = setInterval(() => { const i = Math.floor((performance.now() - t0) / 11); t.textContent = l.text.slice(0, i); if (i >= l.text.length) { clearInterval(typing); typing = null; } }, 16);
}
// Shows lines [{ who, text, art? }] one at a time; resolves when the last one is dismissed.
export function say(lines, { keepScene = false } = {}) {
  lines = (Array.isArray(lines) ? lines : [lines]).map((l) => (typeof l === 'string' ? { who: 'narrator', text: l } : l)).filter((l) => l && l.text).map((l) => (isRell() ? { ...l, text: heroText(l.text) } : l));   // a Rell game: his words (hero.js)
  if (!lines.length) return Promise.resolve();
  return new Promise((res) => { dlgLines = lines; dlgIndex = 0; $('dialog').hidden = false; dlgResolve = () => { $('dialog').hidden = true; $('dStand').hidden = true; $('dStand').dataset.src = ''; if (!keepScene) scene(null); res(); }; showLine(); });
}
export function advance() {
  if (!dlgResolve) return false;
  if (typing) { clearInterval(typing); typing = null; $('dText').textContent = dlgLines[dlgIndex].text; return true; }
  if (++dlgIndex >= dlgLines.length) { const r = dlgResolve; dlgResolve = null; r(); } else showLine();
  return true;
}
export function choose(title, options) {
  return new Promise((res) => {
    const c = $('choice'); c.hidden = false;
    c.innerHTML = `<div class="fm-ctitle">${esc(title)}</div>` + options.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join('');
    c.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; c.hidden = true; c.onclick = null; res(+b.dataset.i); };
    c.querySelector('button').focus();
  });
}

// ---------------------------------------------------------------- windows
let winClose = null;
export const windowOpen = () => !$('win').hidden;
export function closeWin() { if ($('win').hidden) return; $('win').hidden = true; const c = winClose; winClose = null; if (c) c(); }
function openWin(title, html, onClose, cls = '') {
  $('win').hidden = false; $('win').className = 'fm-win ' + cls; winClose = onClose || null;
  $('winTitle').textContent = title; $('winBody').innerHTML = html; $('winBody').scrollTop = 0; return $('winBody');
}
export const openWindow = (...a) => openWin(...a);       // for the map screen (minimap.js)
// Buying in quantity, like the kitchen: − n + (or type it), Buy for that many, and All for the most you can afford.
const buyCtl = (s) => (s.can && s.max > 1
  ? `<span class="fm-cookn"><button data-qstep="${esc(s.key)}:-1" aria-label="One fewer">−</button><input type="number" data-q="${esc(s.key)}" min="1" max="${s.max}" value="1" aria-label="How many"><button data-qstep="${esc(s.key)}:1" aria-label="One more">+</button><button data-buy="${esc(s.key)}">Buy</button><button data-buy="${esc(s.key)}" data-all="${s.max}">All ${s.max}</button></span>`
  : `<button data-buy="${esc(s.key)}" ${s.can ? '' : 'disabled'}>${s.price.toLocaleString()} cr</button>`);
// The shop and the Grand Market share this click handler: returns true when it handled the click.
function buyClick(body, e, state, shopId, after) {
  const st = e.target.closest('[data-qstep]');
  if (st) { const [k, d] = st.dataset.qstep.split(':'), inp = body.querySelector(`input[data-q="${k}"]`); if (inp) inp.value = Math.max(1, Math.min(+inp.max, (+inp.value || 1) + +d)); return true; }
  const b = e.target.closest('button[data-buy]'); if (!b) return false;
  const k = b.dataset.buy, inp = body.querySelector(`input[data-q="${k}"]`), n = b.hasAttribute('data-all') ? +b.dataset.all : Math.max(1, Math.floor(+(inp && inp.value) || 1));
  const r = sim.buy(state, shopId, k, n); after(r); return true;
}
export function shop(state, shopId, keeper, onChange) {
  return new Promise((res) => {
    const draw = () => {
      const stock = sim.shopStock(state, shopId), bg = art.url('scenes/shop_' + shopId);
      const body = openWin(sim.SHOPS[shopId].name, `<div class="fm-shop"${bg ? ` style="--bg:url(${new URL(bg, document.baseURI).href})"` : ''}><div class="fm-shophead">${keeper ? face(keeper) : `<div class="fm-face fm-terminal">${sim.SHOPS[shopId].host ? '☾' : '◈'}</div>`}<div><b>${keeper ? esc(NPCS[keeper].name) : esc(sim.SHOPS[shopId].host || 'Vending terminal')}</b><span>${state.player.money.toLocaleString()} cr</span></div></div>` +
        (stock.length ? stock.map((s) => `<div class="fm-row${s.can ? '' : ' no'}"><div><b>${esc(s.label)}</b><span>${esc(s.desc || '')}${s.needs ? ' · needs ' + esc(s.needs) : ''}${!s.can && s.why ? ` · <em>${esc(s.why)}</em>` : ''}</span></div>${buyCtl(s)}</div>`).join('') : '<p class="fm-dim">Nothing for sale today.</p>') + '</div>', () => res());
      body.onclick = (e) => buyClick(body, e, state, shopId, (r) => { toast(r.msg || (r.ok ? 'Bought.' : 'You cannot buy that.')); onChange && onChange(); draw(); });
    };
    draw();
  });
}
export function report(state, rep, extra = {}) {
  return new Promise((res) => {
    const rows = (rep.shipped || []).map((s) => `<div class="fm-row"><div><b>${icon(s.id)} ${esc(ITEMS[s.id] ? ITEMS[s.id].name : s.id)} × ${s.n}</b></div><span>${s.value.toLocaleString()} cr</span></div>`).join('');
    const sc = extra.scene ? art.url('scenes/' + extra.scene) : null;
    openWin(sim.dateLabel(state), `${sc ? `<img class="fm-card" src="${sc}" alt="">` : ''}${extra.head ? `<p class="fm-lead">${esc(extra.head)}</p>` : ''}
      ${rows ? `<h3>Shipped yesterday</h3>${rows}<div class="fm-row tot"><div><b>Paid</b></div><span>${(rep.earned || 0).toLocaleString()} cr</span></div>` : ''}
      ${(rep.notes || []).map((n) => `<p>${esc(n)}</p>`).join('')}
      <p class="fm-dim">${WEATHER_ICON[state.weather]} Today: ${state.weather}. Tomorrow's forecast is on the radio.</p>
      <div class="fm-end"><button id="repOk">Start the day</button></div>`, () => res(), 'report');
    $('repOk').onclick = closeWin; $('repOk').focus();
  });
}
// The menu: rucksack, people, records, help.
// ---------------------------------------------------------------- the journal's own tabs from the old menu
// (2026-12-06: "consolidate the menu items ... some of them look redundant"): the menu and the farm journal were two
// windows with nine tabs between them and the same lists twice; they are one window now (journal), and menu() opens it.
// A row of sort buttons for one grid (2026-12-13): `where` is 'inv' or a box key.
const sortBar = (where, label) => `<div class="fm-sortbar"><span>${label ? esc(label) + ' · ' : ''}Sort:</span>${Object.entries(sim.SORT_MODES).map(([k, n]) => `<button data-sort="${where}:${k}">${n}</button>`).join('')}</div>`;
function bagTab(state, pick) {
  const p = state.player; let h = sortBar('inv');
      h += '<div class="fm-grid">' + p.inv.map((s, i) => `<button class="fm-slot big${i === pick ? ' sel' : ''}" data-slot="${i}">${s ? icon(s.id) + (s.n > 1 ? `<i>${s.n}</i>` : '') : ''}</button>`).join('') + '</div>';
      const s = pick >= 0 ? p.inv[pick] : null, it = s && ITEMS[s.id];
      h += `<div class="fm-info">${it ? `<b>${esc(it.name)}${it.kind === 'tool' && p.toolLevel[s.id] ? ' · ' + TOOL_LEVELS[p.toolLevel[s.id]] : ''}</b><span>${esc(it.desc || '')}${it.sell ? ` · sells for ${it.sell} cr` : ''}${it.stamina ? ` · restores ${it.stamina} stamina` : ''}</span>${it.stamina ? '<button data-act="eat">Eat</button>' : ''}` : '<span>Click a slot, then another to swap them.</span>'}</div>`;
      if (sim.countItem(state, 'basket')) { const b = state.player.basket || []; h += `<h3>Basket (${sim.basketTotal(state)}/${sim.BASKET_CAP})</h3>${b.length ? `<div class="fm-grid">${b.map((x, i) => `<button class="fm-slot big" data-bk="${i}" title="Take ${esc(ITEMS[x.id].name)} out">${icon(x.id)}${x.n > 1 ? `<i>${x.n}</i>` : ''}</button>`).join('')}</div><p class="fm-dim">Click a stack to take it out of the basket. Hold the basket and press E at the bin to ship the lot.</p>` : '<p class="fm-dim">Empty. Hold the basket while you harvest or forage and the pickings go in here.</p>'}`; }
      h += `<p class="fm-dim">In store: ${state.stock.lumber} lumber · ${state.stock.fodder} fodder · ${state.stock.feed} hen feed · Watering can ${p.water}/${sim.CAN_CAPACITY[p.toolLevel.can || 1]}</p>`;
  return h;
}
function peopleTab(state) {
  let h = '';
      h += Object.values(NPCS).filter((n) => n.id !== 'sato').map((n) => { const hv = sim.hearts(state, n.id), met = state.npc[n.id] && state.npc[n.id].met; return `<div class="fm-row person">${face(n.id)}<div><b>${met ? esc(n.name) : '???'}</b><span>${met ? esc(n.title) : 'Not met yet'}${state.flags.partner === n.id ? ' · <em style="color:#b9402e">your partner</em>' : state.flags.bff === n.id ? ' · <em style="color:#b9402e">BFF</em>' : sim.isBuddy(state, n.id) ? ' · <em style="color:#2b6f9e">buddy</em>' : state.flags.sweet === n.id ? ' · <em style="color:#b9402e">sweetheart</em>' : ''}${met && n.birthday ? ` · birthday ${SEASONS[n.birthday.season]} ${n.birthday.day}` : ''}</span></div><span class="fm-hearts">${'♥'.repeat(hv)}<s>${'♥'.repeat(10 - hv)}</s></span></div>`; }).join('');
  return h;
}
function goalsTab(state) {
  let h = '';
      const g = sim.goalState(state), L = state.ledger, st = state.stats || {};
      { const cn = sim.chapterNow(state);   // the chapters (2026-12-06): done ones folded to a line, the current one in full
        h += `<h3>Chapters</h3>` + sim.CHAPTERS.map((c, ci) => { const gs = sim.GOALS.map((q, i) => ({ q, d: g[i].done })).filter((x) => (x.q.ch || 0) === ci), n = gs.filter((x) => x.d).length;
          if (ci < cn.ch) return `<div class="fm-row"><div><b>✔ ${ci ? `Chapter ${ci}: ` : ''}${esc(c.title)}</b><span>All ${gs.length} done.</span></div></div>`;
          if (ci > cn.ch) return `<div class="fm-row" style="opacity:.55"><div><b>○ Chapter ${ci}: ${esc(c.title)}</b><span>${esc(c.blurb || '')} (${n}/${gs.length} already done)</span></div></div>`;
          return `<div class="fm-row"><div><b>▶ ${ci ? `Chapter ${ci}: ` : ''}${esc(c.title)} (${n}/${gs.length})</b><span>${esc(c.blurb || 'Learn the farm.')}${c.bonus ? ` Bonus when all are done: ${c.bonus.toLocaleString()} cr.` : ''}</span></div></div>` + gs.map((x) => `<div class="fm-row" style="padding-left:18px"><div><b>${x.d ? '✔' : '○'} ${esc(x.q.title)}</b><span>${esc(x.q.hint)} (+${x.q.reward} cr)</span></div></div>`).join(''); }).join(''); }
      { const ci = sim.comfortInfo(state), own = sim.HOME_DECOR.filter(([f]) => state.flags[f]);   // home comfort and what each piece does
        h += `<h3>Home comfort: ${esc(ci.name)} (${ci.points})</h3><p>You wake ${ci.rested ? `+${ci.rested} rested (spent before stamina)` : 'with no rest to spare'}.${ci.tier >= 2 ? ' Friends drop by on Sundays.' : ' From Homely on, friends drop by on Sundays.'}${ci.next ? ` ${ci.next.need} more for ${esc(ci.next.name)}: furniture from the village makers, the kitchen, the hot tub, a pet.` : ''}</p>`;
        if (own.length) h += own.map(([f, , label]) => `<div class="fm-row"><div><b>${esc(label)}</b><span>${esc(sim.DECOR_USE[f] || '')}</span></div></div>`).join(''); }
      h += milestonesSectionHtml(state);
      h += `<h3>The farm so far</h3><p>Earned from shipping: ${(L.earned || 0).toLocaleString()} cr · Animals: ${state.animals.length} · Old World trips: ${(state.city && state.city.trips) || 0}${state.city && state.city.trips ? ` (farthest: ${['the suburbs', 'downtown', 'the core'][state.city.best || 0]})` : ''}</p>`;
  return h;
}
function gameTab(state, hooks) {
  let h = '';
      if (hooks.save) h += `<div class="fm-sys"><button data-act="save">Save the game</button><button data-act="export">Export save to a file</button><button data-act="music">Music on / off</button>${hooks.musicStyle ? `<button data-act="mstyle">Season BGM: ${esc(hooks.musicStyle())}</button>` : ''}${hooks.musicVolume ? `<label class="fm-vol">Music volume <input type="range" id="fmVol" min="0" max="100" step="5" value="${Math.round(hooks.musicVolume() * 100)}"></label>` : ''}<button data-act="title">Back to the title</button></div><p class="fm-dim">The game also saves by itself every morning.</p>`;
  h += '<h2 class="fm-helphead">How to play</h2>' + HELP.map((x) => `<h3>${esc(x.title)}</h3><p>${esc(x.body).replace(/\n/g, '<br>')}</p>`).join('');
  return h;
}
const MENU_TAB = { bag: 'bag', people: 'people', records: 'goals', help: 'game', sys: 'game' };
export function menu(state, hooks, tab = 'bag') { return journal(state, { ...hooks, tab: MENU_TAB[tab] || tab }); }
export function museum(state, relics) {
  openWin('The Memory Room', `<p class="fm-lead">Things from the Old World, kept so that Eden's children know what was lost, and what was good.</p><div class="fm-grid wide">` +
    relics.map((r) => { const have = state.museum && state.museum[r.id]; return `<div class="fm-relic${have ? '' : ' no'}">${have ? icon(r.id) : '<span class="fm-ico fm-fake" style="background:#333">?</span>'}<b>${have ? esc(ITEMS[r.id].name) : '— empty case —'}</b>${have && r.text ? `<span>${esc(r.text)}</span>` : ''}</div>`; }).join('') + '</div>', null, 'menu');
}

// The storage box or the fridge: the rucksack on top, the box below; click a stack to move it across.
// `where` is 'storage', 'fridge' or 'chest:<i>' (a field chest); the box itself comes from sim.boxOf().
export function boxWindow(state, where, onChange, title) {
  title = title || (where === 'fridge' ? 'The fridge' : where === 'storage' ? 'Storage box' : where === 'cellar_cabinet' ? 'Vintage cellar cabinet' : 'Field chest');
  const draw = (msg = '') => {
    const box = sim.boxOf(state, where) || [], inv = state.player.inv;
    const cell = (s, i, side) => `<button class="fm-slot big" data-side="${side}" data-i="${i}" title="${s ? esc(ITEMS[s.id].name) : ''}">${s ? icon(s.id) + (s.n > 1 ? `<i>${s.n}</i>` : '') : ''}</button>`;
    const old = document.querySelector('#winBody .fm-boxgrid'), keep = old ? old.scrollTop : 0;   // a redraw keeps the big box grid where it was scrolled
    const hint = where === 'fridge' ? 'in the fridge (food only)' : where === 'cellar_cabinet' ? 'in the vintage cabinet (vintage wine and cheese only)' : 'away';
    const storeAllLabel = where === 'fridge' ? 'Store all food' : where === 'cellar_cabinet' ? 'Store all vintage' : 'Store all';
    const used = box.filter(Boolean).length, full = used >= box.length;
    const up = sim.nextVillaBoxUpgrade(state, where);
    const upBtn = up ? `<button class="fm-actbtn upgrade" data-upgrade="1">Upgrade +${up.add} · ${up.price.toLocaleString()} cr</button>` : '';
    const body = openWin(title, `<p class="fm-dim">Click something in your rucksack to put it ${hint}; click something below to take it out. Single items move immediately.</p>
      ${msg ? `<p class="fm-kready">${esc(msg)}</p>` : ''}
      <div class="fm-boxhead"><h3>Rucksack</h3><div class="fm-boxacts"><button class="fm-actbtn" data-storeall="1">${storeAllLabel}</button></div></div>${sortBar('inv')}<div class="fm-grid">${inv.map((s, i) => cell(s, i, 'inv')).join('')}</div>
      <div class="fm-boxhead"><h3>${esc(title)} <span class="fm-count${full ? ' full' : ''}">${used}/${box.length}</span></h3><div class="fm-boxacts">${upBtn}</div></div>${sortBar(where)}<div class="fm-grid fm-boxgrid">${box.map((s, i) => cell(s, i, 'box')).join('')}</div>`, null, 'menu');
    { const g = body.querySelector('.fm-boxgrid'); if (g && keep) g.scrollTop = keep; }
    body.onclick = (e) => {
      if (e.target.closest('[data-storeall]')) {
        const r = sim.storeAll(state, where); onChange && onChange(); draw(r.msg || ''); return;
      }
      if (e.target.closest('[data-upgrade]')) {
        const r = sim.upgradeVillaBox(state, where); onChange && onChange(); draw(r.msg || ''); return;
      }
      const so = e.target.closest('[data-sort]');
      if (so) { const i = so.dataset.sort.lastIndexOf(':'), r = sim.sortBox(state, so.dataset.sort.slice(0, i), so.dataset.sort.slice(i + 1)); onChange && onChange(); draw(r.msg || ''); return; }
      const b = e.target.closest('[data-side]'); if (!b) return;
      // Single items move immediately without prompting; stacks > 1 ask how many.
      const inv = b.dataset.side === 'inv', stack = inv ? (state.player.inv[+b.dataset.i] || {}).n : ((sim.boxOf(state, where) || [])[+b.dataset.i] || {}).n;   // sim.boxOf: field chests too (the old state[where] missed them)
      if (!stack) { draw('That space is empty.'); return; }
      let n = 1;
      if (stack > 1) {
        const ans = window.prompt(`How many to ${inv ? 'put away' : 'take out'}? (1–${stack})`, String(stack));
        if (ans === null) return;
        n = Math.floor(Number(ans));
        if (!(n >= 1)) { draw('Please enter a number of at least 1.'); return; }
      }
      const r = inv ? sim.storeItem(state, where, +b.dataset.i, n) : sim.takeItem(state, where, +b.dataset.i, n);
      onChange && onChange(); draw(r.msg || '');
    };
  };
  draw();
}
// The kitchen: recipes that can be made from the rucksack and the fridge.
export function kitchenWindow(state, onChange) {
  const draw = (msg = '') => {
    const book = sim.recipeBook(state), ready = book.filter((r) => r.can).length;
    const groups = [...new Set(book.map((r) => r.group))];
    const row = (r) => `<div class="fm-row${r.can ? ' can' : ' no'}"><div><b>${icon(r.id)} ${esc(r.name)}${r.can ? ' <span class="fm-ok">can make now</span>' : ''}${r.cooked ? ` <small class="fm-dim">cooked ${r.cooked}×</small>` : ''}</b><span>${r.uses ? 'Uses ' + esc(r.uses.join(', ')) : 'Needs ' + esc(r.needs.join(' + '))} · +${ITEMS[r.id].stamina} stamina · sells ${ITEMS[r.id].sell} cr${r.can ? ` · enough for <b>${max[r.id]}</b>` : ''}</span></div>${r.can ? cookCtl(r.id, max[r.id]) : `<button data-r="${r.id}" disabled>Cook</button>`}</div>`;
    const max = {}; for (const r of book) if (r.can) max[r.id] = sim.cookMax(state, r.id);
    const body = openWin('Kitchen', `<p class="fm-lead">The stove is a salvaged ship's galley ring. It still smells faintly of coolant and toast.</p>
      <p class="fm-kready">${msg ? `<b>${esc(msg)}</b> ` : ''}${ready ? `<b>${ready}</b> dish${ready > 1 ? 'es' : ''} you can make right now.` : 'Nothing you can make right now: the recipes below say what each needs.'}</p>` +
      botPanel(state, book) +
      groups.map((g) => { const rs = book.filter((r) => r.group === g).sort((a, b) => b.can - a.can); return `<h3>${esc(g)} <small class="fm-dim">${rs.filter((r) => r.can).length}/${rs.length} ready</small></h3>${rs.map(row).join('')}`; }).join('') +
      `<p class="fm-dim">Ingredients come from your rucksack first, then the fridge. Set how many with − and + (or type it), or cook All the pantry makes.</p>`, null, 'menu kitchen');
    const nOf = (id) => body.querySelector(`input[data-n="${id}"]`);
    body.onclick = (e) => {
      const bot = e.target.closest('[data-bot]');   // the kitchen robot's orders (2026-12-11); one handler, as body is reused on every redraw
      if (bot) {
        const [i, what] = bot.dataset.bot.split(':'), sel = body.querySelector(`select[data-botr="${i}"]`), num = body.querySelector(`input[data-botn="${i}"]`);
        const n = Math.floor(Number(num.value)), r = what === 'clear' ? sim.setBotOrder(state, +i, null, 0) : String(num.value).trim() === '' || !(n >= 1) ? { ok: false, msg: 'Type how many to make first (1 or more); Clear stops the order.' } : sim.setBotOrder(state, +i, sel.value, n);
        const y = body.scrollTop; onChange && onChange(r); draw(r.msg || ''); $('winBody').scrollTop = y; return;
      }
      const st = e.target.closest('[data-step]');
      if (st) { const [id, d] = st.dataset.step.split(':'), inp = nOf(id); if (inp) inp.value = Math.max(1, Math.min(+inp.max, (+inp.value || 1) + +d)); return; }
      const all = e.target.closest('[data-all]'), b = all || e.target.closest('[data-r]'); if (!b) return;
      const id = all ? all.dataset.all : b.dataset.r, inp = nOf(id), n = all ? max[id] : Math.max(1, Math.min(inp ? +inp.max : 1, Math.floor(+(inp && inp.value) || 1)));
      const r = sim.cook(state, id, n), y = body.scrollTop; onChange && onChange(r); draw(r.msg || ''); $('winBody').scrollTop = y;
    };
    body.onkeydown = (e) => { if (e.key === 'Enter' && e.target.dataset.n) { e.preventDefault(); body.querySelector(`[data-r="${e.target.dataset.n}"]`).click(); } };
  };
  draw();
}
// The smart house's kitchen robot: three standing orders, cooked every night from the fridge into the fridge.
function botPanel(state, book) {
  if (sim.homeLevel(state) < 3) return '';
  const orders = sim.botOrders(state), opts = (cur) => book.map((r) => `<option value="${r.id}"${r.id === cur ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
  return `<h3>Kitchen robot <small class="fm-dim">cooks these every night from the fridge, into the fridge</small></h3>` + [0, 1, 2].map((i) => { const o = orders[i];
    return `<div class="fm-row fm-botrow"><div><b>Order ${i + 1}:</b> ${o ? `${icon(o.id)} up to ${o.n} × ${esc(book.find((r) => r.id === o.id)?.name || o.id)} a night` : '<span class="fm-dim">none</span>'}</div>`
      + `<span class="fm-cookn"><select data-botr="${i}" aria-label="Dish">${opts(o && o.id)}</select><input type="number" data-botn="${i}" min="1" max="${sim.COOK_MAX}" value="${o ? o.n : 5}" aria-label="How many a night"><button data-bot="${i}:set">Set</button>${o ? `<button data-bot="${i}:clear">Clear</button>` : ''}</span></div>`; }).join('');
}
// How many to cook: − [n] + Cook, and All (everything the pantry makes).
const cookCtl = (id, max) => `<span class="fm-cookn"><button data-step="${id}:-1" aria-label="One fewer">−</button><input type="number" data-n="${id}" min="1" max="${max}" value="1" aria-label="How many"><button data-step="${id}:1" aria-label="One more">+</button><button data-r="${id}">Cook</button>${max > 1 ? `<button data-all="${id}">All ${max}</button>` : ''}</span>`;

// ---------------------------------------------------------------- the Farm journal (P): a pause screen
// Tabs: Today (a farm status report), Items (everything Sato owns, with a turning 3D examine view),
// Collections. The game clock is stopped while any window is open.
let journalIsOpen = false;
export const journalOpen = () => journalIsOpen && windowOpen();
const hearts = (love) => { const h = Math.floor((love || 0) / 20); return `<span class="fm-hearts">${'♥'.repeat(h)}<s>${'♥'.repeat(5 - h)}</s></span>`; };
const yes = (b) => (b ? '<span class="fm-ok">✓</span>' : '<span class="fm-no">✗</span>');
function fieldSummary(state, id) {
  const f = state.fields[id], by = {}; let till = 0, planted = 0, wet = 0, ripe = 0, dead = 0, debris = 0;
  for (const t of f.tiles) {
    if (t.till) till++; if (t.wet) wet++; if (t.obj) debris++;
    if (!t.crop) continue; if (t.crop.dead) { dead++; continue; }
    planted++; const st = sim.cropStage(t.crop), e = by[t.crop.id] ||= { n: 0, ripe: 0 }; e.n++; if (st === 3) { e.ripe++; ripe++; }
  }
  const crops = Object.entries(by).map(([c, e]) => `${icon(c)} ${esc(CROPS[c].name)} × ${e.n}${e.ripe ? ` <span class="fm-ok">(${e.ripe} ripe)</span>` : ''}`).join(' &nbsp; ');
  return `<div class="fm-stats"><span><b>${till}</b> tilled</span><span><b>${planted}</b> planted</span><span><b>${wet}</b> watered</span><span><b>${ripe}</b> ripe</span><span><b>${dead}</b> dead</span>${id === 'farm' ? `<span><b>${debris}</b> debris</span>` : ''}</div>${crops ? `<p>${crops}</p>` : '<p class="fm-dim">Nothing growing.</p>'}`;
}
function todayTab(state, extra) {
  const p = state.player, c = state.cal, buff = sim.onsenBuff(state);
  const radio = RADIO[state.weatherTomorrow]; const fc = Array.isArray(radio) ? radio[0] : radio;
  let h = `<div class="fm-jtop"><div><b class="fm-big">${esc(sim.dateLabel(state))}</b><span>${esc(sim.timeLabel(state))} · ${esc(extra.place || '')}</span></div>
    <div><span>${WEATHER_ICON[state.weather]} Today: ${state.weather}</span><span>${WEATHER_ICON[state.weatherTomorrow]} Tomorrow: ${state.weatherTomorrow}</span></div>
    <div><b class="fm-big">${p.money.toLocaleString()} cr</b><span>Stamina ${p.stamina}/${p.maxStamina}${buff ? ' · <span class="fm-ok">♨ onsen glow: tools cost 1 less today</span>' : ''}</span></div></div>`;
  if (fc) h += `<p class="fm-dim">Forecast: ${esc(fc)}</p>`;
  h += `<div class="fm-stats fm-strength"><span>Max stamina <b>${p.maxStamina}</b>/${sim.MAX_STAMINA_CAP}</span><span>★ Star-plums found <b>${sim.starPlumsFound(state)}</b>/10</span><span>Star-plums eaten <b>${(state.stats && state.stats.starPlums) || 0}</b></span>${['colony_feast', 'founders_cake'].map((id) => `<span>${state.flags['ate_' + id] ? '✓' : '○'} ${esc(ITEMS[id].name)}</span>`).join('')}</div>`;
  h += `<h3>The Hollin field</h3>${fieldSummary(state, 'farm')}`;
  h += `<h3>Greenhouse</h3>${state.flags.greenhouse ? fieldSummary(state, 'greenhouse') : '<p class="fm-dim">Still a wreck. Ruess can repair it (4,000 cr and 120 lumber).</p>'}`;
  const g = state.pasture.grass, sown = g.filter(Boolean).length, rg = g.filter((x) => x === 3).length;
  h += `<h3>Pasture</h3><p>${sown ? `${sown} patches of grass, <b>${rg}</b> ripe to cut for fodder.` : 'No grass sown yet.'} Stores: ${state.stock.fodder} fodder · ${state.stock.feed} hen feed · ${state.stock.lumber} lumber.</p>`;
  h += `<h3>Animals</h3>` + (state.animals.length ? state.animals.map((a) => `<div class="fm-row"><div><b>${{ cow: '🐄', goat: '🐐', sheep: '🐑', duck: '🦆' }[a.kind] || '🐔'} ${esc(a.name)}</b><span>fed ${yes(a.fed)} · ${a.kind === 'cow' || a.kind === 'goat' ? `milked ${yes(a.milked)} · brushed ${yes(a.brushed)}` : a.kind === 'sheep' ? `fleece ${a.fleece >= 3 ? 'ready to shear' : `${a.fleece || 0}/3`} · brushed ${yes(a.brushed)}` : a.kind === 'duck' ? 'lays a duck egg tomorrow if fed' : 'lays an egg tomorrow if fed'} · said hello ${yes(a.talked)}</span></div>${hearts(a.love)}</div>`).join('') + (state.eggs ? `<p>${state.eggs} egg${state.eggs > 1 ? 's' : ''} waiting in the coop.</p>` : '') : '<p class="fm-dim">No animals yet. Corran sells chickens and cows.</p>');
  const R = state.robots || [];
  h += `<h3>Field-units</h3>` + (R.length ? R.map((r, i) => `<div class="fm-row"><div><b>🤖 ${esc(r.name)} · ${esc(ROBOT_JOBS[r.job] || r.job)}</b><span>skill ${sim.robotLevel(r)} (${r.job === 'animals' ? 'tends every animal' : r.job === 'rest' ? 'resting' : 'reaches ' + sim.robotReach(r) + ' tiles'}) · “${esc(sim.robotMood(state, i))}”${r.done ? ` · did ${r.done} this morning` : ''}</span></div><span class="fm-batt"><i style="width:${r.charge}%" class="${r.charge < 30 ? 'low' : ''}"></i><u>${r.charge}%</u></span></div>`).join('') : '<p class="fm-dim">None yet. Ruess leases them at the Workshop (1,000 cr each).</p>');
  if (R.length) h += `<p>${crewLine(state)} <a class="fm-link" data-tab="robots">Robots tab ›</a></p>`;
  const P = state.panels || [];
  if (P.length) h += `<p>Solar chargers: ${P.map((x) => `[${x.slots.map((b) => (b === 'battery_full' ? '🔋' : b ? '▫ charging' : '·')).join(' ')}]`).join(' ')} · batteries in your rucksack: ${sim.countItem(state, 'battery_full')} charged, ${sim.countItem(state, 'battery')} empty.</p>`;
  const T = state.fruitTrees || [];
  h += `<h3>Fruit trees</h3>` + (T.length ? T.map((t) => { const d = FRUIT_TREES[t.kind], st = sim.treeStage(state, t), left = TREE_DAYS - sim.treeAge(state, t); return `<div class="fm-row"><div><b>${icon(d.fruit)} ${esc(d.name)}</b><span>${st < 2 ? `${st ? 'young tree' : 'sapling'}, ${left} day${left > 1 ? 's' : ''} to go` : sim.fruitReady(state, t) ? '<span class="fm-ok">a fruit is ready to pick</span>' : state.cal.season === d.season ? 'picked today' : `fruits in ${SEASONS[d.season].toLowerCase()}`}</span></div></div>`; }).join('') : '<p class="fm-dim">None yet. Seln sells saplings (2,500 cr), any season but winter.</p>');
  const hy = state.hydro || [], yard = (state.solarYard && state.solarYard.slots) || [];
  h += `<h3>Silo, mill and the village</h3><p>Silo: ${state.stock.fodder} fodder · ${state.stock.feed} hen feed.${state.flags.feed_mill ? ` Feed mill hopper: ${sim.millCount(state)}/${sim.millCap(state)}.` : ' No feed mill yet (Ruess builds one).'}</p>`;
  h += `<p>Solar yard: ${yard.length ? `${yard.filter((b) => b === 'battery_full').length} charged, ${yard.filter((b) => b === 'battery').length} charging` : 'none of your batteries'}. Hydroponic towers: ${hy.length ? hy.map((t) => `#${t.tower + 1} ${t.crop ? `${esc(CROPS[t.crop.id].name)}${sim.cropStage(t.crop) === 3 ? ' <span class="fm-ok">ripe</span>' : ` (${CROPS[t.crop.id].days - t.crop.age} days)`}` : 'empty'}`).join(' · ') : 'none rented (Seln, 300 cr a season)'}.</p>`;
  const up = state.pending.upgrade, q = state.flags.quest;
  h += `<h3>Errands</h3><p>${up ? `Ruess is working on your ${esc(TOOL_LEVELS[up.level])} ${esc(ITEMS[up.tool].name.toLowerCase())}; ready tomorrow.` : 'No tool at the Workshop.'}</p>`;
  h += `<p>${q && NPCS[q.npc] && ITEMS[q.item] ? `Favour for ${esc(NPCS[q.npc].short || NPCS[q.npc].name)}: ${q.n} × ${esc(sim.favourName(q.item))} (you have ${sim.favourCount(state, q.item)}).` : 'No favour asked of you just now.'}</p>`;
  const fest = FESTIVALS.filter((f) => f.season === c.season && f.day >= c.day), bd = Object.values(NPCS).filter((n) => n.id !== 'sato' && n.birthday && n.birthday.season === c.season && n.birthday.day >= c.day).sort((a, b) => a.birthday.day - b.birthday.day);
  h += `<h3>This season</h3><p>${fest.length ? fest.map((f) => `🏮 <b>${esc(f.name)}</b>, ${SEASONS[c.season]} ${f.day}${f.day === c.day ? ' (today!)' : ''}`).join('; ') : 'No more festivals this season.'}</p>`;
  h += `<p>${bd.length ? 'Birthdays: ' + bd.map((n) => `🎂 ${state.npc[n.id] && state.npc[n.id].met ? esc(n.short || n.name) : '???'} on day ${n.birthday.day}${n.birthday.day === c.day ? ' (today!)' : ''}`).join(', ') : 'No more birthdays this season.'}${sim.satoBirthday(state) ? ' And it is your own birthday: the onsen is free.' : ''}</p>`;
  return h;
}
// Everything Sato owns, wherever it is.
function holdings(state) {
  const m = new Map(), add = (s, where) => { if (!s || !ITEMS[s.id]) return; const e = m.get(s.id) || { id: s.id, n: 0, where: new Set() }; e.n += s.n; e.where.add(where); m.set(s.id, e); };
  state.player.inv.forEach((s) => add(s, 'rucksack')); (state.player.basket || []).forEach((s) => add(s, 'basket'));
  (state.storage || []).forEach((s) => add(s, 'storage box')); (state.fridge || []).forEach((s) => add(s, 'fridge'));
  (state.cellarCabinet || []).forEach((s) => add(s, 'vintage cabinet'));
  (state.chests || []).forEach((c) => c.items.forEach((s) => add(s, `field chest (${c.map === 'farm' ? 'farm' : 'hill'})`)));
  (state.panels || []).forEach((p) => p.slots.forEach((b) => b && add({ id: b, n: 1 }, 'solar charger')));
  for (const k of ['lumber', 'fodder', 'feed']) if (state.stock[k]) add({ id: k, n: state.stock[k] }, 'stores');
  return [...m.values()];
}
const KIND_NAME = { tool: 'Tool', seed: 'Seeds', crop: 'Crop', animal: 'From the animals', fish: 'Fish', forage: 'Forage', fruit: 'Fruit', sapling: 'Sapling', placeable: 'Farm gear', part: 'Robot part', ore: 'Salvage', relic: 'Old-world find', valuable: 'Old-world valuable', food: 'Food', keepsake: 'Keepsake', stock: 'Stores', material: 'Wool and yarn', artisan: 'Artisan goods', craft: 'Handmade goods' };
function examineText(state, id) {
  const it = ITEMS[id], facts = [];
  if (it.kind === 'tool' && state.player.toolLevel[id]) facts.push(`Your level: ${TOOL_LEVELS[state.player.toolLevel[id]]}.`);
  if (it.sell) facts.push(`Sells for ${it.sell} cr.`); if (it.stamina) facts.push(`Restores ${it.stamina} stamina.`);
  if (it.speedBuff) facts.push(`Grants +${sim.COFFEE_PACE || 15}% walk/run pace until you sleep.`);
  if (sim.CELLAR_CABINET_ITEMS && sim.CELLAR_CABINET_ITEMS.has(id)) facts.push('Stores in the vintage cellar cabinet.');
  if (CROPS[id]) facts.push(`${CROPS[id].days} days to grow${CROPS[id].regrow ? `, regrows every ${CROPS[id].regrow}` : ''}.`);
  const fs = sim.FORAGE.map((list, si) => (list.some(([x]) => x === id) ? SEASONS[si] : null)).filter(Boolean); if (fs.length) facts.push(`Found on Terrace Hill in ${fs.join(' and ').toLowerCase()}.`);
  const allRecs = [...sim.RECIPES, ...(sim.OVEN_RECIPES || [])];
  const uses = allRecs.filter((r) => r.needs.some((slot) => slot.includes(id))).map((r) => r.name); if (uses.length) facts.push(`Cooks into: ${uses.join(', ')}.`);
  const rec = sim.RECIPES.find((r) => r.id === id);
  if (rec) { const bk = sim.recipeBook(state).find((r) => r.id === id); if (bk) facts.push(`Recipe: ${bk.needs.join(' + ')}.`); }
  const who = (k) => Object.values(NPCS).filter((n) => n.id !== 'sato' && n[k] && n[k].includes(id)).map((n) => n.short || n.name);
  const lv = who('loves'), lk = who('likes'), dl = who('dislikes');
  if (lv.length) facts.push(`Loved by ${lv.join(', ')}.`); if (lk.length) facts.push(`Liked by ${lk.join(', ')}.`); if (dl.length) facts.push(`${dl.join(', ')} would rather not.`);
  return { detail: it.detail || it.desc, facts };
}
function itemsTab(state, sel) {
  const list = holdings(state);
  const order = Object.keys(KIND_NAME); list.sort((a, b) => order.indexOf(ITEMS[a.id].kind) - order.indexOf(ITEMS[b.id].kind) || ITEMS[a.id].name.localeCompare(ITEMS[b.id].name));
  let h = `<div class="fm-items"><div class="fm-igrid">${list.map((e) => `<button class="fm-slot big${e.id === sel ? ' sel' : ''}" data-ex="${e.id}" title="${esc(ITEMS[e.id].name)}">${icon(e.id)}${e.n > 1 ? `<i>${e.n}</i>` : ''}</button>`).join('')}</div>`;
  const e = list.find((x) => x.id === sel) || null;
  if (e) {
    const it = ITEMS[e.id], t = examineText(state, e.id);
    h += `<div class="fm-exam"><div id="exView" class="fm-exview" title="Drag to turn it"></div><div class="fm-extext"><div class="fm-exkind">${esc(KIND_NAME[it.kind] || it.kind)}</div><h3>${esc(it.name)} <small>× ${e.n}</small></h3><p class="fm-exdetail">${esc(t.detail)}</p><p>${t.facts.map(esc).join(' ')}</p><p class="fm-dim">Where: ${[...e.where].map(esc).join(', ')}.</p></div></div>`;
  } else h += `<div class="fm-exam empty"><p class="fm-dim">${list.length} kinds of things. Click one to examine it: it turns in the viewer (drag to spin it) with a longer description.</p></div>`;
  return h + '</div>';
}
// The crew's batteries in one line, and the Robots tab: every unit, its battery and its job, changed on the spot.
function crewLine(state) {
  const c = sim.crewBatteries(state);
  return `Crew batteries: average <b>${c.average}%</b>${c.low ? ` · <span class="fm-no">${c.low} low</span>` : ''}${c.flat ? ` · <span class="fm-no">${c.flat} flat</span>` : ''} · ${c.charged} charged batter${c.charged === 1 ? 'y' : 'ies'} (${c.reachable} where a keeper can reach them), ${c.empty} flat, ${c.charging} charging · ${c.keepers ? `${c.keepers} battery keeper${c.keepers > 1 ? 's' : ''} looking after up to ${c.cover} a morning` : 'no battery keeper'}.`;
}
const JOB_NOTE = { water: 'waters dry plants', harvest: 'puts ripe crops in the bin', animals: 'feeds the animals, eggs to the bin', batteries: 'swaps charged batteries into the crew', fish: 'fishes with a rod as good as yours', rest: 'rests' };
// Where a fishing robot goes: every water Sato can reach (sim.robotFishSpots); the catch goes to the fish tank, else the bin.
function fishSpots(state, r, i) {
  const ok = sim.robotFishSpots(state), at = ok.includes(r.spot) ? r.spot : 'farm';
  return `<span class="fm-jobs fm-spots">Fishing at: ${ok.map((p) => `<button data-spot="${i}:${p}" class="${at === p ? 'on' : ''}">${esc(sim.FISH_SPOT_NAMES[p])}</button>`).join('')}</span>`;
}
// The mining crew (2026-12-13): up to three units; the first goes out with Sato, and any of them takes a standing order for the night.
function minersPanel(state, full) {
  const M = sim.allMiners(state); if (!M.length) return '';
  const top = sim.beltReached(state), oreName = (id) => (id === 'any' ? 'anything' : ITEMS[id] ? ITEMS[id].name.toLowerCase() : id);
  let h = `<h3>Mining units (${M.length}/${sim.MAX_MINERS})</h3><p class="fm-dim">Give a unit a standing order and it flies to that sector every night, drills ${sim.MINE_ROCKS} or more rocks (more further out) and puts the ore in the storage box. A trip costs ${sim.MINE_COST}% + the sector's number in charge; under ${sim.MINE_LOW}% it comes home early with half a load. Orders reach as far as you have been (sector ${top}). ${M[0].name} also goes out with you: F in the belt sets it down.</p>`;
  h += M.map((u, i) => { const o = u.order, sec = o ? o.sector : Math.min(top, 1);
    return `<div class="fm-row fm-bot"><div><b>⛏ ${esc(u.name)}${i === 0 ? ' <small>goes out with you</small>' : ''}</b><span>${o ? `Tonight: sector ${o.sector}, looking for ${esc(oreName(o.ore))} (${sim.mineTripCost(o.sector)}% a trip).` : 'No order: it stays home.'}</span>
      <span class="fm-jobs">Sector <select id="msec${i}" data-msec="${i}">${Array.from({ length: top }, (_, k) => k + 1).map((k) => `<option value="${k}"${k === sec ? ' selected' : ''}>${k}</option>`).join('')}</select>
      Look for <select id="more${i}">${sim.minerOres(sec).map((id) => `<option value="${id}"${o && o.ore === id ? ' selected' : ''}>${esc(oreName(id))}</option>`).join('')}</select>
      <button data-morder="${i}">Send out nightly</button><button data-mhome="${i}" ${o ? '' : 'disabled'}>Keep home</button></span></div>
      <div class="fm-botside"><span class="fm-batt"><i style="width:${u.charge}%" class="${u.charge < 30 ? 'low' : ''}"></i><u>${u.charge}%</u></span><span><button data-givem="${i}" ${full && u.charge < 100 ? '' : 'disabled'}>Give battery</button></span></div></div>`; }).join('');
  return h;
}
function robotsTab(state, msg) {
  const R = state.robots || [], full = sim.countItem(state, 'battery_full');
  let h = `<h3>Field-units (${R.length}/${sim.MAX_ROBOTS})</h3>`;
  if (!R.length && !state.miner) return h + '<p class="fm-dim">None yet. Ruess leases them at the Workshop (1,000 cr each).</p>';
  if (!R.length) h += '<p class="fm-dim">None yet. Ruess leases them at the Workshop (1,000 cr each).</p>';
  else h += `<p>${crewLine(state)}</p>`;
  if (!R.some((r) => r.job === 'batteries')) h += `<p class="fm-dim">Tip: give one unit the <b>Batteries</b> job. Each morning it swaps charged batteries from your farm's solar chargers (and the storage box) into any unit at or under ${sim.KEEP_BELOW}%, up to 2 + its skill level of them, puts the flat ones on the chargers to fill again, and looks after its own battery too.</p>`;
  if (msg) h += `<p class="fm-kready">${esc(msg)}</p>`;
  h += R.map((r, i) => `<div class="fm-row fm-bot"><div><b>🤖 ${esc(r.name)} <small>skill ${sim.robotLevel(r)}</small></b><span>${esc(JOB_NOTE[r.job] || '')}${r.job === 'batteries' ? ` · up to ${sim.robotReach(r)} a morning` : r.job === 'water' || r.job === 'harvest' ? ` · ${sim.robotReach(r)} tiles` : r.job === 'fish' ? ` · up to ${sim.robotReach(r)} fish a morning` : ''} · “${esc(sim.robotMood(state, i))}”</span>
    <span class="fm-jobs">${Object.entries(ROBOT_JOBS).map(([j, n]) => `<button data-job="${i}:${j}" class="${r.job === j ? 'on' : ''}">${n}</button>`).join('')}</span>${r.job === 'fish' ? fishSpots(state, r, i) : ''}</div>
    <div class="fm-botside"><span class="fm-batt"><i style="width:${Math.max(0, r.charge)}%" class="${r.charge < 30 ? 'low' : ''}"></i><u>${r.charge}%</u></span><span><button data-give="${i}" ${full && r.charge < 100 ? '' : 'disabled'}>Give battery</button><button data-rename="${i}">Rename</button></span></div></div>`).join('');
  h += minersPanel(state, full);
  if (R.some((r) => r.job === 'fish') && !sim.satoHasRod(state)) h += `<p class="fm-no">Fishing robots use a rod as good as yours, and you have none yet: Seln sells one.</p>`;
  if (R.some((r) => r.job === 'fish')) h += `<p class="fm-dim">${state.flags.decor_aquarium ? `Fishing robots put their catch in the fish tank in the farmhouse (${sim.tankCount(state)}/${sim.TANK_MAX}; E on the tank to take them out or ship them); when it is full, the rest go in the shipping bin.` : 'Fishing robots put their catch in the shipping bin. With a fish tank in the farmhouse (Seln\'s shop) they keep it there for you instead.'} Only waters you can reach yourself are on the list.</p>`;
  h += `<p class="fm-dim">Charged batteries in your rucksack: ${full}. Job changes start tomorrow morning; you can still walk up to a unit on the farm and talk to it.</p>`;
  return h;
}
function collectionsTab(state) {
  const L = state.ledger, chip = (id, n, have = true) => `<span class="fm-chip${have ? '' : ' no'}">${have ? icon(id) : '<span class="fm-ico fm-fake" style="background:#bbb">?</span>'} ${have ? esc(ITEMS[id].name) : '???'}${n ? ` × ${n}` : ''}</span>`;
  const sh = Object.entries(L.shipped || {}).filter(([id]) => ITEMS[id]);
  let h = `<h3>Shipped (${sh.length} kinds · ${(L.earned || 0).toLocaleString()} cr earned)</h3><div class="fm-chips">${sh.length ? sh.map(([id, n]) => chip(id, n)).join('') : '<p class="fm-dim">Nothing yet.</p>'}</div>`;
  const FISH = Object.keys(ITEMS).filter((id) => ITEMS[id].kind === 'fish'), fl = state.fishLog || {};   // every fish, the new ones too
  h += `<h3>Fish log (${FISH.filter((f) => fl[f]).length}/${FISH.length})</h3><div class="fm-chips">${FISH.map((f) => chip(f, fl[f], !!fl[f])).join('')}</div>`;
  h += `<h3>Memory Room (${sim.museumCount(state)}/${RELICS.length})</h3><div class="fm-chips">${RELICS.map((r) => chip(r.id, 0, !!(state.museum || {})[r.id])).join('')}</div>`;
  const ck = state.cooked || {};
  h += `<h3>Recipes cooked (${sim.RECIPES.filter((r) => ck[r.id]).length}/${sim.RECIPES.length})</h3><div class="fm-chips">${sim.RECIPES.map((r) => chip(r.id, ck[r.id], !!ck[r.id])).join('')}</div>`;
  const fg = state.foraged || {}, all = [...new Set(sim.FORAGE.flat().map(([id]) => id))];
  h += `<h3>Forage found (${all.filter((x) => fg[x]).length}/${all.length})</h3><div class="fm-chips">${all.map((x) => chip(x, fg[x], !!fg[x])).join('')}</div>`;
  return h;
}
// The Logs tab: what the Undercroft's terminals, walls and Moth's pages have told Sato, in story order; and the restoration.
// Memories (2026-11-21): every scene, by person, with the story and the festivals; seen ones replay, the rest are locked with a hint.
function memoriesTab(state) {
  const cat = memoryCatalogue(), M = state.memories || {}, seen = cat.filter((m) => M[m.id]).length;
  const groups = [...new Set(cat.map((m) => m.group))];   // the love stories first, then the story, the festivals and everybody else
  const pic = (m) => { const u = portraitUrl(m.who, m.ex); return u ? `<img src="${u}" alt="">` : face(m.who).replace(/^<div class="fm-face"[^>]*>/, '').replace(/<\/div>$/, ''); };
  let h = `<p class="fm-lead">Scenes you have seen, to see again. Nothing changes when you replay one. <b>${seen}</b> of ${cat.length}.</p>`;
  for (const g of groups) {
    const list = cat.filter((m) => m.group === g); if (!list.length) continue;
    const title = g === 'story' ? 'The story' : g === 'festivals' ? 'Festivals' : NPCS[g].name + (cat.some((m) => m.group === g && m.love) ? ' ♥' : '');
    h += `<h3 class="fm-memh">${esc(title)} <small>${list.filter((m) => M[m.id]).length}/${list.length}</small></h3><div class="fm-mems">`;
    for (const m of list) { const r = M[m.id];
      h += r ? `<button class="fm-mem" data-mem="${m.id}"><span class="fm-memp">${pic(m)}</span><span><b>${esc(m.title)}</b><i>${esc(sim.memoryDate(r))}</i></span></button>`
        : `<div class="fm-mem locked"><span class="fm-memp">${pic(m)}</span><span><b>???</b><i>${esc(m.hint)}</i></span></div>`; }
    h += '</div>';
  }
  return h;
}
function logsTab(state) {
  const got = (state.lower && state.lower.logs) || {}, n = LOWER_LOGS.filter((l) => got[l.id] != null).length;
  let h = `<h3>Recovered logs (${n}/${LOWER_LOGS.length})</h3><p class="fm-dim">From the terminals and walls of the Lower deck, and the diary pages Moth brings you. More are still down there, and something behind the round door.</p>`;
  h += LOWER_LOGS.map((l) => { const t = LOG_TEXT[l.id] || {}; return got[l.id] != null ? `<div class="fm-log"><b>${l.src === 'page' ? '📄' : l.src === 'terminal' ? '📼' : '✎'} ${esc(t.title)}</b><span class="fm-dim">${esc(t.author)} · found ${esc(sim.dateLabel({ cal: { ...dayToCal(got[l.id]) } }).replace(/ \(.*\)/, ''))}</span><p>${esc(t.text)}</p></div>` : `<div class="fm-log no"><b>${l.src === 'page' ? '📄' : '📼'} ???</b><span class="fm-dim">${l.src === 'page' ? 'A diary page Moth has not found yet.' : 'Not recovered yet.'}</span></div>`; }).join('');
  const P = sim.projectList(state);
  h += `<h3>The Undercroft</h3>` + P.map((p) => `<p>${p.done ? '<span class="fm-ok">✓</span>' : p.pending ? '⏳' : '○'} <b>${esc(p.name)}</b> <span class="fm-dim">${p.done ? 'done' : p.pending ? 'tonight' : esc(p.why || 'ready to fund at the terminal')}</span></p>`).join('');
  return h;
}
const dayToCal = (d) => ({ year: Math.floor(d / 120) + 1, season: Math.floor(d / 30) % 4, day: (d % 30) + 1, minute: 360 });
// Venn's restoration terminal on the Lower deck: every project, what it needs, and Fund.
export function projectWindow(state, onChange) {
  const draw = (msg = '') => {
    const P = sim.projectList(state), t = sim.enclaveTrust(state);
    let h = `<div class="fm-shop"><div class="fm-shophead"><div class="fm-face fm-terminal">◈</div><div><b>Restoration terminal · Lower deck</b><span>${state.player.money.toLocaleString()} cr · ${state.stock.lumber} lumber in the wood store</span></div></div>`;
    if (msg) h += `<p class="fm-kready">${esc(msg)}</p>`;
    h += P.map((p) => `<div class="fm-row${p.can ? '' : ' no'}"><div><b>${p.done ? '✓ ' : p.pending ? '⏳ ' : ''}${esc(p.name)}</b><span>${esc(p.desc)} · needs ${esc(p.needs)}${!p.can && p.why && !p.done ? ` · <em>${esc(p.why)}</em>` : ''}</span></div><button data-proj="${p.id}" ${p.can ? '' : 'disabled'}>${p.done ? 'Done' : p.price.toLocaleString() + ' cr'}</button></div>`).join('');
    h += `<p class="fm-dim">Pumps: ${sim.PUMP_REPAIRS.map((r) => `${esc(r.name)} ${sim.lowerDone(state, r.id) ? '<span class="fm-ok">running</span>' : `(fit ${r.parts} pump parts at the pump)`}`).join(' · ')}. The enclave's trust: ${t.favours}/${t.needFavours} favours, ${t.hearts}/${t.needHearts} hearts with Agnes. Lamp kits and pump parts: Venn's bench (talk to him).</p></div>`;
    const body = openWin('Restoration terminal', h, null, 'shopwin');
    body.onclick = (e) => { const b = e.target.closest('button[data-proj]'); if (!b) return; const r = sim.fundProject(state, b.dataset.proj); onChange && onChange(r); draw(r.msg); };
  };
  draw();
}
let lastTab = 'today';   // Esc and ☰ open the journal where it was left
export function journal(state, opts = {}) {
  let tab = opts.helpOnly ? 'game' : opts.tab || lastTab, sel = null, pick = -1; if (!opts.helpOnly) lastTab = tab;
  if (tab === 'logs') tab = 'collections';   // the Lower deck's logs are a section of Collections now
  const allTabs = [['today', 'Today'], ['goals', 'Goals & Milestones'], ['bag', 'Rucksack'], ['people', 'People'], ['collections', 'Collections'], ['items', 'Items'], ['memories', 'Memories'], ['robots', 'Robots'], ['game', 'Game & help']];
  let msg = '';
  journalIsOpen = true;
  const draw = () => {
    stopViewer();
    const tabs = opts.helpOnly ? allTabs.filter(([k]) => k === 'game') : allTabs.filter(([k]) => k !== 'robots' || (state.robots || []).length || state.miner || tab === 'robots');   // the title screen's How to play: just that   // Robots once there are any
    const h = `<nav class="fm-tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}<span class="fm-paused">⏸ Paused · Esc to go back</span></nav>` +
      (tab === 'today' ? todayTab(state, opts) : tab === 'goals' ? goalsTab(state) : tab === 'bag' ? bagTab(state, pick) : tab === 'people' ? peopleTab(state) : tab === 'game' ? gameTab(state, opts) : tab === 'robots' ? robotsTab(state, msg) : tab === 'items' ? itemsTab(state, sel) : tab === 'memories' ? memoriesTab(state) : collectionsTab(state) + (state.flags.ld_visited || Object.keys((state.lower || {}).logs || {}).length ? logsTab(state) : ''));
    msg = '';
    const body = openWin('Journal', h, () => { journalIsOpen = false; stopViewer(); opts.close && opts.close(); }, 'journal');
    const vol = body.querySelector('#fmVol'); if (vol && opts.setMusicVolume) vol.oninput = () => opts.setMusicVolume(vol.value / 100);
    body.onchange = (e) => {   // a miner's sector picks which ores it can look for there
      const ms = e.target.closest('[data-msec]'), ore = ms && body.querySelector('#more' + ms.dataset.msec); if (!ore) return;
      const was = ore.value, ids = sim.minerOres(+ms.value), name = (id) => (id === 'any' ? 'anything' : ITEMS[id] ? ITEMS[id].name.toLowerCase() : id);
      ore.innerHTML = ids.map((id) => `<option value="${id}"${id === was ? ' selected' : ''}>${esc(name(id))}</option>`).join('');
    };
    body.onclick = (e) => {
      const t = e.target.closest('[data-tab]'); if (t) { tab = lastTab = t.dataset.tab; pick = -1; return draw(); }
      if (tab === 'bag') {   // the rucksack: swap slots, eat, take from the basket
        const so = e.target.closest('[data-sort]'); if (so) { const r = sim.sortBox(state, 'inv', so.dataset.sort.split(':')[1]); toast(r.msg); pick = -1; opts.change && opts.change(); return draw(); }
        const bk = e.target.closest('[data-bk]'); if (bk) { const r = sim.basketTake(state, +bk.dataset.bk); toast(r.msg); opts.change && opts.change(); return draw(); }
        const sl = e.target.closest('[data-slot]'); if (sl) { const i = +sl.dataset.slot; if (pick >= 0 && pick !== i) { const inv = state.player.inv; [inv[pick], inv[i]] = [inv[i], inv[pick]]; pick = -1; opts.change && opts.change(); } else pick = pick === i ? -1 : i; return draw(); }
        const ea = e.target.closest('[data-act="eat"]'); if (ea) { const r = sim.eat(state, pick); if (r.celebrate) celebrate(r.msg); else toast(r.msg || (r.ok ? 'That was good.' : '')); opts.change && opts.change(); if (!state.player.inv[pick]) pick = -1; return draw(); }
      }
      if (tab === 'game') { const a = e.target.closest('[data-act]'); if (a && opts[a.dataset.act]) { const r = opts[a.dataset.act](); if (a.dataset.act === 'mstyle') draw(); return r; } }
      const x = e.target.closest('[data-ex]'); if (x) { sel = x.dataset.ex; return draw(); }
      const mm = e.target.closest('[data-mem]'); if (mm && opts.replay) return opts.replay(mm.dataset.mem);
      const after = (r) => { msg = r.msg || ''; opts.change && opts.change(); draw(); };
      const j = e.target.closest('[data-job]'); if (j) { const [i, job] = j.dataset.job.split(':'); return after(sim.setRobotJob(state, +i, job)); }
      const sp = e.target.closest('[data-spot]'); if (sp) { const [i, at] = sp.dataset.spot.split(':'); return after(sim.setRobotSpot(state, +i, at)); }
      const g = e.target.closest('[data-give]'); if (g) return after(sim.chargeRobot(state, +g.dataset.give));
      const gm = e.target.closest('[data-givem]'); if (gm) return after(sim.chargeMiner(state, +gm.dataset.givem));
      const mo = e.target.closest('[data-morder]'); if (mo) { const i = +mo.dataset.morder, sec = +(body.querySelector('#msec' + i) || {}).value, ore = (body.querySelector('#more' + i) || {}).value || 'any'; return after(sim.setMinerOrder(state, i, sec, ore)); }
      const mh = e.target.closest('[data-mhome]'); if (mh) return after(sim.setMinerOrder(state, +mh.dataset.mhome, 0));
      const rn = e.target.closest('[data-rename]'); if (rn) { const r = state.robots[+rn.dataset.rename], n = r && prompt(`A new name for ${r.name}:`, r.name); if (n != null && r) return after(sim.renameRobot(state, +rn.dataset.rename, n)); }
    };
    if (tab === 'items' && sel) startViewer($('exView'), sel);
  };
  draw();
  return { select: (id) => { tab = 'items'; sel = id; draw(); } };
}

// ---------------------------------------------------------------- the examine viewer (its own small renderer)
let VIEW = null;
function stopViewer() { if (VIEW) { VIEW.on = false; if (VIEW.obj) VIEW.scene.remove(VIEW.obj); VIEW.obj = null; } }
// A simple 3D tool for the viewer (tools have no models).
function toolShape(id) {
  const g = new THREE.Group(), mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o }), wood = mat(0xa9774a), iron = mat(0xb4c0cc, { metalness: 0.5, roughness: 0.35 });
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const handle = (l = 1.2) => add(new THREE.CylinderGeometry(0.04, 0.045, l, 10), wood, 0, 0, 0);
  switch (id) {
    case 'hoe': handle(1.4); add(new THREE.BoxGeometry(0.34, 0.06, 0.2), iron, 0, 0.7, 0.1, 0.5); break;
    case 'axe': handle(); add(new THREE.BoxGeometry(0.06, 0.3, 0.36), iron, 0, 0.5, 0.14); break;
    case 'hammer': handle(); add(new THREE.BoxGeometry(0.2, 0.2, 0.42), mat(0x6f7a86, { metalness: 0.5 }), 0, 0.6, 0); break;
    case 'sickle': handle(0.5); add(new THREE.TorusGeometry(0.3, 0.03, 6, 20, Math.PI * 1.2), iron, 0, 0.4, 0, 0, Math.PI / 2, 0); break;
    case 'can': add(new THREE.CylinderGeometry(0.3, 0.33, 0.5, 18), mat(0x5fa8d3), 0, 0, 0); add(new THREE.CylinderGeometry(0.04, 0.06, 0.6, 8), mat(0x5fa8d3), 0, 0.1, 0.4, 1.0); add(new THREE.TorusGeometry(0.22, 0.03, 6, 14, Math.PI), mat(0x4a8fb8), 0, 0.25, 0, 0, Math.PI / 2, 0); break;
    case 'rod': add(new THREE.CylinderGeometry(0.015, 0.04, 2, 8), mat(0xc8a05a), 0, 0, 0, 0, 0, 0.5); add(new THREE.SphereGeometry(0.07, 10, 8), mat(0xe2463a), 0.6, -0.5, 0); break;
    case 'milker': add(new THREE.CylinderGeometry(0.22, 0.28, 0.45, 16), mat(0xdfe6ea, { metalness: 0.4 }), 0, 0, 0); add(new THREE.TorusGeometry(0.2, 0.03, 6, 14, Math.PI), mat(0x9aa7b3), 0, 0.22, 0); break;
    case 'brush': add(new THREE.BoxGeometry(0.6, 0.12, 0.25), wood, 0, 0.06, 0); for (let i = 0; i < 12; i++) add(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 4), mat(0xe8d9a8), -0.25 + (i % 6) * 0.1, -0.08, (i < 6 ? -0.06 : 0.06)); break;
    case 'basket': { const b = mat(0xc99a5a); add(new THREE.CylinderGeometry(0.45, 0.35, 0.4, 18, 1, true), b, 0, 0, 0); add(new THREE.CircleGeometry(0.35, 18), b, 0, -0.2, 0, Math.PI / 2); add(new THREE.TorusGeometry(0.4, 0.03, 6, 18, Math.PI), mat(0x9a6a35), 0, 0.2, 0); break; }
    case 'battery': case 'battery_full': add(new THREE.BoxGeometry(0.5, 0.7, 0.3), mat(0xd9dee3, { metalness: 0.3 }), 0, 0, 0); add(new THREE.BoxGeometry(0.2, 0.1, 0.15), mat(0x9fb0bf), 0, 0.4, 0); add(new THREE.BoxGeometry(0.4, id === 'battery_full' ? 0.5 : 0.1, 0.02), new THREE.MeshBasicMaterial({ color: id === 'battery_full' ? 0x5fd08a : 0xe2463a }), 0, id === 'battery_full' ? 0 : -0.22, 0.16); break;
    case 'coffee_bean': {
      // Cluster of glossy roasted highland coffee beans with central clefts
      const roast = mat(0x522e18, { roughness: 0.35 }), seam = mat(0x241208, { roughness: 0.8 });
      const bean = (x, y, z, rx, ry, rz, sc = 1) => {
        const bg = new THREE.Group(); bg.position.set(x, y, z); bg.rotation.set(rx, ry, rz); bg.scale.setScalar(sc);
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), roast); body.scale.set(0.78, 1.15, 0.62); bg.add(body);
        const cleft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.48, 0.04), seam); cleft.position.z = 0.15; bg.add(cleft);
        g.add(bg);
      };
      bean(-0.22, 0.08, 0.08, 0.25, 0.4, -0.3, 1.05);
      bean(0.24, 0.02, -0.05, -0.2, -0.5, 0.35, 0.96);
      bean(0.02, -0.18, 0.18, 0.85, 0.15, 0.2, 0.92);
      bean(-0.04, 0.28, -0.14, -0.55, 0.25, -0.15, 0.86);
      break;
    }
    case 'colony_coffee': {
      // Porcelain espresso cup & saucer with dark crema
      const cup = mat(0xf6efe0, { roughness: 0.28 }), trim = mat(0xc8891a, { metalness: 0.45, roughness: 0.35 });
      add(new THREE.CylinderGeometry(0.54, 0.38, 0.06, 24), cup, 0, -0.26, 0);
      add(new THREE.TorusGeometry(0.52, 0.015, 6, 24), trim, 0, -0.23, 0, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.32, 0.23, 0.42, 22), cup, 0, -0.02, 0);
      add(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 20), mat(0x3a1e10, { roughness: 0.22 }), 0, 0.16, 0);
      add(new THREE.TorusGeometry(0.14, 0.032, 8, 16, Math.PI * 1.15), cup, 0.33, 0.0, 0, 0, 0, -Math.PI * 0.55);
      break;
    }
    case 'noble_wine': case 'noble_grape_juice': case 'aged_noble_grape_juice': case 'vintage_noble_grape_juice': case 'aged_noble_grape': case 'vintage_noble_grape': {
      // Estate reserve wine / juice bottle with gold wax neck & vintage medallion
      const vintage = id === 'vintage_noble_grape_juice' || id === 'vintage_noble_grape', aged = id === 'aged_noble_grape_juice' || id === 'aged_noble_grape';
      const glass = mat(vintage ? 0x261228 : 0x1e3824, { roughness: 0.22, metalness: 0.15 });
      const foil = mat(vintage ? 0xe8b830 : 0x9c283a, { metalness: 0.45, roughness: 0.35 });
      add(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 20), glass, 0, -0.18, 0);
      add(new THREE.SphereGeometry(0.24, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0.18, 0);
      add(new THREE.CylinderGeometry(0.085, 0.11, 0.36, 16), glass, 0, 0.48, 0);
      add(new THREE.CylinderGeometry(0.092, 0.095, 0.15, 16), foil, 0, 0.62, 0);
      add(new THREE.CylinderGeometry(0.246, 0.246, 0.32, 20, 1, true, -0.9, 1.8), mat(0xf6ecd2, { roughness: 0.75 }), 0, -0.14, 0);
      if (aged || vintage) add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 12), mat(0xffd36a, { metalness: 0.6, roughness: 0.25 }), 0, -0.02, 0.245, Math.PI / 2, 0, 0);
      break;
    }
    default: return null;
  }
  return g;
}
// For things without a 3D model yet: the item's picture as a chunky cut-out with real thickness
// (stacked slices of its silhouette, darker inside), not a card. Real models replace it as they arrive.
function iconCard(id) {
  const g = new THREE.Group(), it = ITEMS[id], html = icon(id), c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const drawFallback = () => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.beginPath(); ctx.arc(128, 128, 100, 0, 7); ctx.fillStyle = '#c9a877'; ctx.fill();
    ctx.font = 'bold 90px sans-serif'; ctx.fillStyle = '#5a3c10'; ctx.textAlign = 'center'; ctx.fillText((it ? it.name : id).slice(0, 2), 128, 160);
    tex.needsUpdate = true;
  };
  const paint = (img) => {
    ctx.clearRect(0, 0, 256, 256);
    if (img) ctx.drawImage(img, 8, 8, 240, 240);
    if (it && it.tier) {
      ctx.font = 'bold 46px sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 6; ctx.strokeStyle = '#3a2410'; ctx.fillStyle = '#ffd36a';
      const stars = it.tier > 1 ? '★★' : '★'; ctx.strokeText(stars, 242, 238); ctx.fillText(stars, 242, 238);
    }
    tex.needsUpdate = true;
  };
  const m = /src="([^"]+)"/.exec(html), svg = /<svg[\s\S]*?<\/svg>/.exec(html), img = new Image();
  img.onload = () => paint(img);
  img.onerror = drawFallback;
  if (m) img.src = m[1]; else if (svg) img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg[0].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" '));
  else drawFallback();
  const geo = new THREE.PlaneGeometry(1.5, 1.5), N = 9, depth = 0.16;
  for (let i = 0; i < N; i++) {
    const edge = i > 0 && i < N - 1, t = i / (N - 1);
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, color: edge ? 0x9a8a78 : 0xffffff });
    const sl = new THREE.Mesh(geo, mat); sl.position.z = (t - 0.5) * depth; const k = edge ? 0.985 : 1; sl.scale.set(k, k, 1); g.add(sl);
  }
  return g;
}
// Which model shows an item: its own id, crops as crop_<id>, saplings, and a few by sense.
const MODEL_FOR = {
  solar_panel: ['solar_charger', 'solar_panel'],
  sapling_apple: ['sapling', 'fruit_tree_apple'],
  sapling_peach: ['sapling', 'fruit_tree_peach'],
  sapling_cherry: ['sapling', 'fruit_tree_cherry'],
  sapling_persimmon: ['sapling', 'fruit_tree_persimmon'],
  field_chest: ['field_chest', 'storage_box'],
  toy: ['toy', 'maint_bot'],
  lumber: ['lumber', 'crate'],
  fodder: ['fodder', 'haybale'],
  noble_grape: ['noble_grape', 'wild_grape'],
  aged_cheese: ['aged_cheese', 'cheese'],
  vintage_cheese: ['vintage_cheese', 'cheese'],
  aged_goat_cheese: ['aged_goat_cheese', 'goat_cheese'],
  vintage_goat_cheese: ['vintage_goat_cheese', 'goat_cheese'],
  aged_honey: ['aged_honey', 'honey'],
  vintage_honey: ['vintage_honey', 'honey'],
  aged_grape_juice: ['aged_grape_juice', 'grape_juice'],
  vintage_grape_juice: ['vintage_grape_juice', 'grape_juice'],
};
export function modelNameFor(id) {
  const it = ITEMS[id]; if (!it) return null;
  const c = [...(MODEL_FOR[id] || []), id, it.kind === 'crop' ? 'crop_' + id : null, it.kind === 'seed' && it.crop ? 'crop_' + it.crop : null].filter(Boolean);
  return c.find((n) => art.hasModel(n)) || null;
}
function startViewer(el, id) {
  if (!el) return;
  if (!VIEW) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50); camera.position.set(0, 0.7, 4.2); camera.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xfff6e4, 0x8a7a55, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 3, 4); scene.add(d);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.2, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 })); disc.rotation.x = -Math.PI / 2; disc.position.y = -0.85; scene.add(disc);
    VIEW = { renderer, scene, camera, obj: null, on: false, rx: 0.15, ry: 0, drag: null };
    const cv = renderer.domElement; cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', (e) => { VIEW.drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!VIEW.drag) return; VIEW.ry += (e.clientX - VIEW.drag.x) * 0.012; VIEW.rx = Math.max(-1.2, Math.min(1.2, VIEW.rx + (e.clientY - VIEW.drag.y) * 0.01)); VIEW.drag = { x: e.clientX, y: e.clientY }; VIEW.idle = 2; });
    cv.addEventListener('pointerup', () => { VIEW.drag = null; });
  }
  const V = VIEW, size = Math.max(160, Math.min(el.clientWidth || 280, 360)); V.renderer.setSize(size, size); el.appendChild(V.renderer.domElement);
  const holder = new THREE.Group(); V.obj = holder; V.scene.add(holder); V.ry = 0; V.rx = 0.15; V.idle = 0;
  const fit = (o) => { const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = 1.7 / Math.max(s.x, s.y, s.z, 0.01); o.scale.multiplyScalar(k); o.position.sub(c.multiplyScalar(k)); holder.add(o); };
  const name = modelNameFor(id), shape = !name && toolShape(id);
  if (name) art.model(name).then((m) => { if (V.obj !== holder) return; fit(m || iconCard(id)); }).catch(() => { if (V.obj === holder) fit(iconCard(id)); });
  else fit(shape || iconCard(id));
  V.on = true; let last = performance.now();
  const loop = (now) => {
    if (!V.on || V.obj !== holder || !document.body.contains(V.renderer.domElement)) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!V.drag) { if (V.idle > 0) V.idle -= dt; else V.ry += dt * 0.6; }
    holder.rotation.set(V.rx, V.ry, 0); V.renderer.render(V.scene, V.camera); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- a celebration toast (star-plums, first feasts)
export function celebrate(msg) {
  if (!msg) return; const e = document.createElement('div'); e.className = 'fm-toast fm-star'; e.textContent = '★ ' + msg; $('toasts').appendChild(e);
  setTimeout(() => e.classList.add('out'), 5200); setTimeout(() => e.remove(), 5800);
}
// The Grand Market terminal: buy imports, sell fine food for a fifth more than the bin.
export function marketWindow(state, onChange) {
  let tab = 'buy';
  const draw = (msg = '') => {
    let h = `<div class="fm-shophead"><div class="fm-face fm-terminal">◈</div><div><b>Grand Market · vending terminal</b><span>${state.player.money.toLocaleString()} cr</span></div></div>
      <nav class="fm-tabs"><button data-tab="buy" class="${tab === 'buy' ? 'on' : ''}">Buy imports</button><button data-tab="sell" class="${tab === 'sell' ? 'on' : ''}">Sell fine food (+20%)</button></nav>`;
    if (tab === 'buy') h += sim.shopStock(state, 'grandmarket').map((s) => `<div class="fm-row${s.can ? '' : ' no'}"><div><b>${esc(s.label)}</b><span>${esc(s.desc || '')}${!s.can && s.why ? ` · <em>${esc(s.why)}</em>` : ''}</span></div>${buyCtl(s)}</div>`).join('');
    else {
      const rows = state.player.inv.map((s, i) => (s && sim.marketPrice(s.id) ? `<div class="fm-row"><div><b>${icon(s.id)} ${esc(ITEMS[s.id].name)} × ${s.n}</b><span>${sim.marketPrice(s.id)} cr each (the bin pays ${ITEMS[s.id].sell})</span></div><button data-sell="${i}" data-n="1">Sell 1</button>${s.n > 1 ? `<button data-sell="${i}">Sell all</button>` : ''}</div>` : '')).join('');
      h += rows || '<p class="fm-dim">The terminals buy cooked dishes, and produce worth 300 cr or more. Nothing like that in your rucksack.</p>';
    }
    const body = openWin('Grand Market', h + `<p class="fm-dim">${esc(msg)}</p>`, null, 'menu');
    body.onclick = (e) => {
      const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; return draw(); }
      if (buyClick(body, e, state, 'grandmarket', (r) => { onChange && onChange(); draw(r.msg); })) return;
      const sl = e.target.closest('[data-sell]'); if (sl) { const r = sim.sellToMarket(state, +sl.dataset.sell, sl.dataset.n ? +sl.dataset.n : undefined); onChange && onChange(); return draw(r.msg); }
    };
  };
  draw();
}
// The silo (vegetables → fodder) and, once built, the feed mill (crops → hen feed overnight).
export function siloWindow(state, onChange) {
  const draw = (msg = '') => {
    const inv = state.player.inv, mill = !!state.flags.feed_mill;
    const row = (s, i) => { const veg = sim.isVeg(s.id), millable = veg || s.id === 'chestnut' || s.id === 'pine_nut'; if (!millable) return ''; return `<div class="fm-row"><div><b>${icon(s.id)} ${esc(ITEMS[s.id].name)} × ${s.n}</b><span>${veg ? '1 → 2 fodder' : ''}${mill ? `${veg ? ' · ' : ''}mill: ${s.id === 'corn' ? '1 → 5 feed' : '2 → 3 feed'}` : ''}</span></div>${veg ? `<button data-silo="${i}">Silo: all</button>` : ''}${mill ? `<button data-mill="${i}">Mill</button>` : ''}</div>`; };
    const rows = inv.map((s, i) => (s ? row(s, i) : '')).join('');
    const body = openWin('The silo', `<div class="fm-stats"><span>Fodder <b>${state.stock.fodder}</b></span><span>Hen feed <b>${state.stock.feed}</b></span>${mill ? `<span>Mill hopper <b>${sim.millCount(state)}</b>/${sim.millCap(state)}</span>` : ''}</div>
      <p class="fm-dim">Spare vegetables go into the silo as fodder for the cows (1 crop = 2 fodder).${mill ? ' The feed mill grinds up to 20 crops a night into hen feed: corn 1 → 5, any other vegetable, chestnut or pine nut 2 → 3.' : ' Ruess can build a feed mill beside it that turns crops into hen feed.'} Cut pasture grass goes straight into the silo as fodder.</p>
      ${rows || '<p class="fm-dim">Nothing in your rucksack the silo or the mill can use.</p>'}<p class="fm-dim">${esc(msg)}</p>`, null, 'menu');
    body.onclick = (e) => { const a = e.target.closest('[data-silo]'), m = e.target.closest('[data-mill]'); if (!a && !m) return; const r = a ? sim.siloAdd(state, +a.dataset.silo) : sim.millAdd(state, +m.dataset.mill); onChange && onChange(); draw(r.msg); };
  };
  draw();
}

// South Willowfall living outdoor Seed Vault: donate unique crops, fruits, forage, fish, coffee and noble grapes
// to restore the South Commons ecosystem (5 -> Bees, 10 -> Swifts "Kevin", 15 -> Deer).
export function seedVaultWindow(state, onChange) {
  const draw = (msg = '') => {
    const st = sim.seedVaultStatus(state), vault = sim.seedVaultOf(state), inv = state.player.inv;
    const isSpecies = (s) => !!(s && ITEMS[s.id] && (sim.SEED_VAULT_KINDS.has(ITEMS[s.id].kind) || sim.SEED_VAULT_EXTRA.has(s.id)));
    const canDonate = (s) => isSpecies(s) && !vault[s.id];
    const maxAt = Math.max(15, ...st.milestones.map((m) => m.at));
    const pct = Math.min(100, Math.round((st.count / maxAt) * 100));
    const icons = { bees: '🐝', swifts: '🐦', deer: '🦌' };
    const msHtml = `<div class="fm-sv-miles">${st.milestones.map((m) => `<div class="fm-sv-card${m.unlocked ? ' on' : ''}">
      <div class="fm-sv-top"><span class="fm-sv-ico">${icons[m.key] || '🌱'}</span><b>${esc(m.name)}</b><span class="fm-sv-pill${m.unlocked ? ' on' : ''}">${m.unlocked ? 'Active' : `${Math.min(st.count, m.at)}/${m.at}`}</span></div>
      <p>${esc(m.desc)}</p>
    </div>`).join('')}</div>`;
    const readyCount = inv.filter((s) => canDonate(s)).length;
    const bagHtml = inv.map((s, i) => {
      if (!s) return '<button class="fm-slot big sv-empty" disabled></button>';
      const ok = canDonate(s), have = !!vault[s.id];
      const cls = ok ? 'sv-ready' : have ? 'sv-done' : 'sv-na';
      const tip = ok ? `Donate 1 × ${ITEMS[s.id].name}` : have ? `${ITEMS[s.id].name} (already banked)` : `${ITEMS[s.id].name} (not a living species sample)`;
      const badge = ok ? '<em class="sv-badge add">+</em>' : have ? '<em class="sv-badge ok">✓</em>' : '';
      return `<button class="fm-slot big ${cls}" data-donate="${i}" ${ok ? '' : 'disabled'} title="${esc(tip)}">${icon(s.id)}${s.n > 1 ? `<i>${s.n}</i>` : ''}${badge}</button>`;
    }).join('');
    const chipsHtml = st.items.length
      ? st.items.map((id) => `<span class="fm-chip">${icon(id)} ${esc(ITEMS[id] ? ITEMS[id].name : id)}</span>`).join('')
      : '<p class="fm-dim">No species banked yet. Click any highlighted item from your rucksack above to donate one.</p>';
    const body = openWin('South Willowfall · Seed Vault', `<p class="fm-lead">A living bank of Eden's flora and waters. Donate one of each unique crop, fruit, forage, fish, coffee bean or noble grape to bring the South Commons to full life.</p>
      <div class="fm-sv-prog">
        <div class="fm-sv-phead"><span><b>${st.count}</b> unique species banked</span><span class="fm-dim">${st.count >= maxAt ? 'All ecosystem milestones restored!' : `${maxAt - st.count} more to restore the full Commons`}</span></div>
        <div class="fm-sv-track"><i style="width:${pct}%"></i>${st.milestones.map((m) => `<span class="fm-sv-tick${m.unlocked ? ' on' : ''}" style="left:${Math.round((m.at / maxAt) * 100)}%" title="${esc(m.name)} (${m.at})">${m.at}</span>`).join('')}</div>
      </div>
      <div class="fm-boxacts" style="margin-bottom:8px"><button class="fm-actbtn" data-allmiles="1">★ View All Colony Milestones</button></div>
      ${msg ? `<p class="fm-kready"><b>${esc(msg)}</b></p>` : ''}
      <h3>Ecosystem milestones</h3>${msHtml}
      <div class="fm-boxhead"><h3>Donate from your rucksack <span class="fm-count">${readyCount} ready</span></h3><div class="fm-sv-leg"><span class="sv-leg-add">+ ready</span><span class="sv-leg-ok">✓ banked</span></div></div>
      <div class="fm-grid">${bagHtml}</div>
      <h3>Banked species (${st.count})</h3><div class="fm-chips">${chipsHtml}</div>`, null, 'menu');
    body.onclick = (e) => {
      if (e.target.closest('[data-allmiles]')) { milestonesWindow(state); return; }
      const b = e.target.closest('[data-donate]'); if (!b || b.disabled) return;
      const r = sim.seedVaultDonate(state, +b.dataset.donate);
      onChange && onChange(r);
      draw(r.msg || '');
    };
  };
  draw();
}

export function milestonesSectionHtml(state) {
  const m = sim.milestonesSummary(state);
  const svPct = Math.min(100, Math.round((m.seedVault.count / m.seedVault.target) * 100));
  const beltPct = Math.min(100, Math.round((m.belt.reached / m.belt.total) * 100));
  const skyPct = Math.min(100, Math.round((m.civic.skyCharts / m.civic.skyTotal) * 100));
  return `<h3>Colony & Frontier Milestones</h3>
    <div class="fm-ms-grid">
      <div class="fm-sv-card${m.chapters.goalsDone >= m.chapters.goalsTotal ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">📜</span><b>Chapters & Farm Goals</b><span class="fm-sv-pill${m.chapters.goalsDone >= m.chapters.goalsTotal ? ' on' : ''}">${m.chapters.goalsDone}/${m.chapters.goalsTotal}</span></div>
        <p>${m.chapters.done}/${m.chapters.total} chapters complete · Current: ${esc(m.chapters.current.title || 'All complete')}</p>
      </div>
      <div class="fm-sv-card${m.seedVault.count >= m.seedVault.target ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">🌱</span><b>Living Seed Vault</b><span class="fm-sv-pill${m.seedVault.count >= m.seedVault.target ? ' on' : ''}">${m.seedVault.count}/${m.seedVault.target}</span></div>
        <div class="fm-ms-bar"><i style="width:${svPct}%"></i></div>
        <p>${m.seedVault.milestones.map((x) => `${x.unlocked ? '✓' : '○'} ${esc(x.name)} (${x.at})`).join(' · ')}</p>
      </div>
      <div class="fm-sv-card${m.belt.reached >= m.belt.total ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">☄️</span><b>Asteroid Belt Sectors</b><span class="fm-sv-pill${m.belt.reached >= m.belt.total ? ' on' : ''}">Sec ${m.belt.reached}/${m.belt.total}</span></div>
        <div class="fm-ms-bar"><i style="width:${beltPct}%"></i></div>
        <p>Launch pods: ${m.belt.milestones.map((x) => `${x.unlocked ? '✓' : '○'} S${x.sector}`).join(' · ')}</p>
      </div>
      <div class="fm-sv-card${m.oldWorld.earthCleared >= m.oldWorld.earthTotal ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">🤖</span><b>Earth Reclamation & Mech</b><span class="fm-sv-pill${m.oldWorld.earthCleared >= m.oldWorld.earthTotal ? ' on' : ''}">Area ${m.oldWorld.earthCleared}/${m.oldWorld.earthTotal}</span></div>
        <p>HU: <b>${m.oldWorld.hyperionKai ? 'Hyperion Kai' : m.oldWorld.hyperion ? 'Hyperion' : 'Pallas'}</b> · Escort: Lobster Kai Mk ${m.oldWorld.lobsterLevel} · Bounties: ${m.oldWorld.bounties}</p>
      </div>
      <div class="fm-sv-card${m.undercroft.vaultOpen ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">⚙️</span><b>Undercroft & Reactor</b><span class="fm-sv-pill${m.undercroft.vaultOpen ? ' on' : ''}">${m.undercroft.projectsDone}/${m.undercroft.projectsTotal}</span></div>
        <p>Reactor: ${m.undercroft.reactorDone}/${m.undercroft.reactorTotal} · Vault: ${m.undercroft.vaultOpen ? '✓ Open' : 'Sealed'}</p>
      </div>
      <div class="fm-sv-card${m.civic.skyCharts >= m.civic.skyTotal ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">🔭</span><b>Civic & Sky Atlas</b><span class="fm-sv-pill${m.civic.skyCharts >= m.civic.skyTotal ? ' on' : ''}">${m.civic.skyCharts}/${m.civic.skyTotal} stars</span></div>
        <div class="fm-ms-bar"><i style="width:${skyPct}%"></i></div>
        <p>Commissions: ${m.civic.govCommissions} · Parcels: ${m.civic.courierParcels} · ★ Plums: ${m.civic.starPlums}/10</p>
      </div>
    </div>`;
}

export function milestonesWindow(state) {
  const m = sim.milestonesSummary(state);
  const g = sim.goalState(state), cn = m.chapters.current;
  const chHtml = sim.CHAPTERS.map((c, ci) => {
    const gs = sim.GOALS.map((q, i) => ({ q, d: g[i].done })).filter((x) => (x.q.ch || 0) === ci), n = gs.filter((x) => x.d).length;
    const cls = n === gs.length ? ' on' : ci === cn.ch ? ' cur' : '';
    return `<div class="fm-row${cls}"><div><b>${n === gs.length ? '✓' : ci === cn.ch ? '▶' : '○'} ${ci ? `Chapter ${ci}: ` : ''}${esc(c.title)} (${n}/${gs.length})</b><span>${esc(c.blurb || 'Learn the farm.')}</span></div></div>`;
  }).join('');
  openWin('Eden Milestones · Colony, Belt & Commons', `<p class="fm-lead">Every milestone across your farm chapters, the South Willowfall Living Seed Vault, the Asteroid Belt launch pods, the Old World, and Sato's Watch.</p>
    ${milestonesSectionHtml(state)}
    <h3>Chapter Progression</h3>${chHtml}`, null, 'menu');
}

export function pumpHouseWindow(state, onChange) {
  const draw = (msg = '') => {
    const st = sim.pumpHouseStatus(state);
    const pct = Math.min(100, Math.round((st.days / st.maxDays) * 100));
    const body = openWin('Willowfall Pump House · Irrigation Main', `<p class="fm-lead">Pressurizes the terrace water main from the Lantern River tanks. Each cycle automatically waters up to <b>${st.cap}</b> outdoor crops at dawn for <b>${st.addDays} mornings</b> (pausing fuel burn on rainy mornings).</p>
      <div class="fm-sv-prog">
        <div class="fm-sv-phead"><span><b>${st.days}</b> / ${st.maxDays} pressurized mornings queued</span><span class="fm-dim">Cycles run: ${st.runs}</span></div>
        <div class="fm-sv-track"><i style="width:${pct}%"></i></div>
      </div>
      ${msg ? `<p class="fm-kready"><b>${esc(msg)}</b></p>` : ''}
      <div class="fm-boxacts" style="margin-top:10px">
        <button class="fm-actbtn upgrade" data-pump="credits" ${st.canCredits ? '' : 'disabled'}>Pressurize +${st.addDays} mornings (${st.cost} cr)</button>
        <button class="fm-actbtn" data-pump="battery" ${st.canBattery ? '' : 'disabled'}>Cycle with 1 Charged Battery (${st.haveBattery} in bag)</button>
      </div>`, null, 'menu');
    body.onclick = (e) => {
      const b = e.target.closest('[data-pump]'); if (!b || b.disabled) return;
      const r = sim.activatePumpHouse(state, b.dataset.pump);
      onChange && onChange(r);
      draw(r.msg || '');
    };
  };
  draw();
}

export function courierPostWindow(state, onChange, giftInfoFn) {
  const draw = (msg = '') => {
    const c = sim.courierParcel(state), inv = state.player.inv;
    const met = Object.keys(NPCS).filter((id) => id !== 'sato' && state.npc[id] && state.npc[id].met && !(state.npc[id].gifted));
    const giftSlots = inv.map((s, i) => ({ s, i })).filter(({ s }) => s && ITEMS[s.id] && !['tool', 'seed'].includes(ITEMS[s.id].kind) && s.id !== 'pendant');
    const body = openWin('Willowfall Courier Post · Express & Parcels', `<p class="fm-lead">Inter-deck cargo pneumatic & shuttle dispatch. Fill 3-day express parcel manifests at <b>1.65×</b> market value, or send a direct hand-delivered gift anywhere on Eden.</p>
      ${msg ? `<p class="fm-kready"><b>${esc(msg)}</b></p>` : ''}
      <h3>Active 3-Day Parcel Manifest <span class="fm-count">${c.completedTotal} shipped</span></h3>
      <div class="fm-sv-card${c.done ? ' on' : ''}" style="margin-bottom:12px">
        <div class="fm-sv-top"><span class="fm-sv-ico">📦</span><b>${esc(c.label)}</b><span class="fm-sv-pill${c.done ? ' on' : ''}">${c.done ? 'Dispatched' : `${c.pay} cr`}</span></div>
        <p>Manifest: ${icon(c.item)} <b>${c.n} × ${esc(c.itemName)}</b> (you have <b>${c.have}</b> in rucksack)</p>
        ${c.done ? '' : `<div class="fm-boxacts" style="margin-top:8px"><button class="fm-actbtn upgrade" data-parcel="1" ${c.have >= c.n ? '' : 'disabled'}>Dispatch Parcel (+${c.pay} cr)</button></div>`}
      </div>
      <h3>Express Villager Gift Runner <span class="fm-count">${c.giftSentToday ? 'Used today' : `${c.postage} cr postage`}</span></h3>
      <p class="fm-dim">Delivers one rucksack item straight to any met villager for full 100% hand-delivery friendship (even on birthdays).</p>
      ${c.giftSentToday ? '<p class="fm-dim">Today\'s personal runner has already departed. Available again tomorrow morning.</p>' : !met.length ? '<p class="fm-dim">Meet villagers around Willowfall first (or everyone you know has already received a gift today).</p>' : !giftSlots.length ? '<p class="fm-dim">Carry a crop, flower, meal, or craft in your rucksack to dispatch a gift.</p>' : `<div class="fm-row" style="gap:8px;flex-wrap:wrap">
        <select id="cpNpc" style="padding:5px 8px;border-radius:7px;border:1px solid #cbb990;background:#fff8e4">${met.map((id) => `<option value="${id}">${esc(NPCS[id].name)}</option>`).join('')}</select>
        <select id="cpSlot" style="padding:5px 8px;border-radius:7px;border:1px solid #cbb990;background:#fff8e4">${giftSlots.map(({ s, i }) => `<option value="${i}">${esc(ITEMS[s.id].name)} (×${s.n})</option>`).join('')}</select>
        <button class="fm-actbtn" data-sendgift="1" ${state.player.money >= c.postage ? '' : 'disabled'}>Send Express Gift (${c.postage} cr)</button>
      </div>`}`, null, 'menu');
    body.onclick = (e) => {
      if (e.target.closest('[data-parcel]')) {
        const r = sim.shipCourierParcel(state);
        onChange && onChange(r);
        draw(r.msg || '');
        return;
      }
      if (e.target.closest('[data-sendgift]')) {
        const npcId = (body.querySelector('#cpNpc') || {}).value;
        const slot = +((body.querySelector('#cpSlot') || {}).value);
        const it = state.player.inv[slot];
        const info = giftInfoFn && it ? giftInfoFn(npcId, it.id) : { tier: 'neutral', birthday: false };
        const r = sim.sendCourierGift(state, npcId, slot, info.tier, info.birthday);
        onChange && onChange(r);
        draw(r.msg || '');
      }
    };
  };
  draw();
}

export function bathhouseWindow(state, onChange) {
  const draw = (msg = '') => {
    const st = sim.bathhouseStatus(state);
    const body = openWin('Terrace Bathhouse · Cedar Steam Room', `<p class="fm-lead">A quiet cedar-lined steam house beside the outdoor hot spring. A quick <b>${st.minutes}-minute</b> steam restores <b>full stamina</b>, lightens every tool for the rest of the day, and adds an immediate <b>+${st.restedGain} rested</b> buffer.</p>
      ${msg ? `<p class="fm-kready"><b>${esc(msg)}</b></p>` : ''}
      <div class="fm-sv-card${st.usedToday ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">♨️</span><b>${st.usedToday ? 'Cedar Steam Complete Today' : st.birthday ? 'Birthday Steam (Free Today!)' : `Cedar Steam Bath (${st.price} cr)`}</b><span class="fm-sv-pill${st.usedToday ? ' on' : ''}">Visits: ${st.visits}</span></div>
        <p>${!st.open ? 'Closed for the night (open 6:00 AM – 11:00 PM).' : st.usedToday ? 'Your tools feel light and your shoulders are warm.' : 'Restores 100% stamina + lighter tools + rested stamina shield.'}</p>
        <div class="fm-boxacts" style="margin-top:8px">
          <button class="fm-actbtn upgrade" data-steam="std" ${st.canStandard ? '' : 'disabled'}>${st.birthday ? 'Take Birthday Steam (Free)' : `Cedar Steam (${st.price} cr · ${st.minutes}m)`}</button>
          <button class="fm-actbtn" data-steam="herb" ${st.canHerb ? '' : 'disabled'}>${st.herbName ? `Steep 1 × ${esc(st.herbName)} (Free · +${st.herbRestedGain} rested)` : 'Botanical Steam (bring hill herb / mint / yuzu)'}</button>
        </div>
      </div>`, null, 'menu');
    body.onclick = (e) => {
      const b = e.target.closest('[data-steam]'); if (!b || b.disabled) return;
      const r = sim.useBathhouse(state, b.dataset.steam === 'herb');
      onChange && onChange(r);
      draw(r.msg || '');
    };
  };
  draw();
}

export function observatoryWindow(state, onChange, onStargaze) {
  const draw = (msg = '') => {
    const st = sim.observatoryStatus(state);
    const pct = Math.min(100, Math.round((st.chartedCount / st.total) * 100));
    const wName = (w) => ({ sun: 'Clear Sun-Line', rain: 'Terrace Rain', storm: 'Orbital Storm', snow: 'Winter Snow' }[w] || w);
    const body = openWin("Sato's Watch · Observatory & Sky Atlas", `<p class="fm-lead">Eden Central's high dome above the avenue, named in Captain Mira Sato's honour. Check the 3-day orbital barometer by day, and chart all 12 constellations after 6:00 PM (+${sim.CHART_REWARD} cr each).</p>
      ${msg ? `<p class="fm-kready"><b>${esc(msg)}</b></p>` : ''}
      <h3>3-Day Colony Barometer</h3>
      <div class="fm-ms-grid" style="margin-bottom:8px">
        <div class="fm-sv-card"><div class="fm-sv-top"><span class="fm-sv-ico">${WEATHER_ICON[st.today] || '☀'}</span><b>Today</b></div><p>${esc(wName(st.today))}</p></div>
        <div class="fm-sv-card"><div class="fm-sv-top"><span class="fm-sv-ico">${WEATHER_ICON[st.tomorrow] || '☀'}</span><b>Tomorrow (Locked)</b></div><p>${esc(wName(st.tomorrow))}</p></div>
        <div class="fm-sv-card"><div class="fm-sv-top"><span class="fm-sv-ico">${WEATHER_ICON[st.day3] || '☀'}</span><b>Day +2 Outlook</b></div><p>${esc(wName(st.day3))}</p></div>
      </div>
      <p class="fm-dim">${esc(st.advisory)}</p>
      <div class="fm-sv-prog">
        <div class="fm-sv-phead"><span><b>${st.chartedCount}</b> / ${st.total} Eden constellations charted</span><span class="fm-dim">${st.nextTarget ? `Next target: ${esc(st.nextTarget.name)}` : 'Sky Atlas 100% complete!'}</span></div>
        <div class="fm-sv-track"><i style="width:${pct}%"></i></div>
      </div>
      <div class="fm-boxacts" style="margin-bottom:10px">
        <button class="fm-actbtn upgrade" data-chart="1" ${st.canChart ? '' : 'disabled'}>${!st.nextTarget ? 'All 12 Charted' : st.chartedToday ? 'Charted Tonight' : !st.evening ? 'Chart Sky (opens 6:00 PM)' : !st.clearSky ? 'Storm Static Tonight' : `Chart ${esc(st.nextTarget.name)} (+${sim.CHART_REWARD} cr)`}</button>
        <button class="fm-actbtn" data-gaze="1" ${st.canStargaze ? '' : 'disabled'}>${st.canStargaze ? `Stargaze in Dome${st.stargazedToday ? '' : ' (+20 stamina)'}` : 'Dome Stargaze (7:00 PM)'}</button>
        <button class="fm-actbtn" data-allmiles="1">★ Milestones</button>
      </div>
      <h3>Eden Sky Atlas</h3>
      <div class="fm-ms-grid">${st.constellations.map((c) => `<div class="fm-sv-card${c.charted ? ' on' : ''}">
        <div class="fm-sv-top"><span class="fm-sv-ico">${c.charted ? '✦' : '☆'}</span><b>${esc(c.name)}</b><span class="fm-sv-pill${c.charted ? ' on' : ''}">${esc(c.seasonName)}</span></div>
        <p>${esc(c.desc)}</p>
      </div>`).join('')}</div>`, null, 'menu');
    body.onclick = (e) => {
      if (e.target.closest('[data-allmiles]')) { milestonesWindow(state); return; }
      if (e.target.closest('[data-chart]')) {
        const r = sim.chartConstellation(state);
        onChange && onChange(r);
        draw(r.msg || '');
        return;
      }
      if (e.target.closest('[data-gaze]')) {
        closeWin();
        onStargaze && onStargaze();
      }
    };
  };
  draw();
}

export function earthDeployWindow(state, opts = {}) {
  const fromGarage = !!opts.garage;
  const fare = fromGarage ? 0 : sim.shuttleFare(state);
  const unlocked = sim.earthUnlocked(state);
  const cleared = sim.earthCleared(state);
  const clearedN = sim.earthClearedCount(state);
  const ls = sim.lobsterStats(state);
  const mech = sim.isRell(state) ? 'FS-41K Lobster Kai (Fighter · no robot mode)' : (sim.activeMech(state) === 'hyperion_kai' ? 'Hyperion Kai (HU-SN9K)' : sim.activeMech(state) === 'hyperion' ? 'Hyperion (HU-SN7)' : 'Pallas HU');
  const pilotLine = sim.isRell(state)
    ? `Captain Mira Sato's Pallas HU Ground Support (collects Earth loot & fights below — ${ls.label})`
    : `Rell Kestrel's FS-41K Lobster Kai Escort (${ls.label}: ${ls.beamDmg} beam / ${ls.missileDmg} missile)`;
  let escortOn = true;
  const draw = () => {
    const ACT_HEADS = [
      [0, 'Earth Reclamation · Areas 1–10 (Ruined City)'],
      [1, 'Act I · The Quarantine Ring · Areas 11–15 (Canyon Rivers & Bridges — Dr. Vane\'s Collared Packs)'],
      [2, 'Act II · The Menagerie · Areas 16–20 (Circular Containment Pens & Relay Pylons)'],
      [3, 'Act III · The Research Citadel · Areas 21–25 (Fortified Rail Bunkers & Bio-Labs)'],
      [4, 'Act IV · The Launch Corridor · Areas 26–30 (Orbital Ark Launchpad — Stop Dr. Vane!)'],
    ];
    const sections = ACT_HEADS.map(([actId, title]) => {
      const list = sim.EARTH_SECTORS.filter((s) => (s.act || 0) === actId);
      if (actId > 0 && unlocked < list[0].area && !state.flags.vane_dossier) return '';
      const cards = list.map((sec) => {
        const isCleared = !!cleared[sec.area];
        const isOpen = sec.area <= unlocked;
        const bossName = (sim.CITY_MONSTERS[sec.boss] && sim.CITY_MONSTERS[sec.boss].name) || sec.boss;
        return `<div class="fm-sv-card${isCleared ? ' on' : ''}" style="${isOpen ? '' : 'opacity:.52'}">
          <div class="fm-sv-top">
            <span class="fm-sv-ico">${isCleared ? '✅' : isOpen ? (actId ? '🧬' : '☢️') : '🔒'}</span>
            <b>Area ${sec.area} · ${esc(sec.name)}</b>
            <span class="fm-sv-pill${isCleared ? ' on' : ''}">${esc(sec.rad)}</span>
          </div>
          <p>${esc(sec.desc)}</p>
          <p style="margin-top:4px !important"><b>Boss:</b> ${esc(bossName)} · <b>Rec:</b> ${esc(sec.rec)}</p>
          <div class="fm-boxacts" style="margin-top:6px">
            ${isOpen
              ? `<button class="fm-actbtn${isCleared ? '' : ' upgrade'}" data-area="${sec.area}">${isCleared ? `Re-deploy Area ${sec.area}` : `▶ Deploy Area ${sec.area}`}${fare ? ` (${fare} cr)` : ' (Free)'}</button>`
              : `<button class="fm-actbtn" disabled>Defeat Area ${sec.area - 1} Boss first</button>`}
          </div>
        </div>`;
      }).join('');
      return `<h4 style="margin:12px 0 6px;font-size:13px;letter-spacing:.03em;opacity:.88">${esc(title)}</h4><div class="fm-earth-grid">${cards}</div>`;
    }).join('');
    const totalN = unlocked > 10 || state.flags.vane_dossier ? sim.EARTH_SECTORS.length : 10;
    const body = openWin(
      fromGarage ? 'Earth Operations · Launch from Garage' : "Earth Operations · Maris's Shuttle",
      `<p class="fm-lead">${state.flags.vane_dossier ? '<b>CLASSIFIED:</b> Dr. Aris Vane harvested radiation samples from Ground Zero and built a hidden bio-weapon complex across 20 lethal new sectors. Break his Relay Pylons, defeat his collared chimeras, and hunt him to his launchpad!' : 'Eden\'s space fleet stays in orbit — heavy cruisers handle poorly in Earth\'s gravity and radiation haze. Heavy Units and atmospheric fighters like Rell\'s <b>FS-41K Lobster Kai</b> lead the reclamation.'} (<b>${clearedN}/${totalN}</b> cleared)</p>
      <div class="fm-sv-prog" style="padding:9px 12px">
        <div class="fm-sv-phead" style="margin-bottom:4px">
          <span>Active HU: <b>${esc(mech)}</b> (Hull ${sim.hullMax(state)}${state.flags.filters ? ', Filters ON' : ''}${sim.pallasLevel(state, 'breaker') ? `, Breaker Mk ${['I', 'II', 'III'][sim.pallasLevel(state, 'breaker') - 1]}` : ''})</span>
          <span class="fm-dim">${fromGarage ? 'Direct garage drop (free)' : fare ? `Shuttle fare: ${fare} cr` : 'Shuttle fare: Free'}</span>
        </div>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer">
          <input type="checkbox" id="earthEscortChk" ${escortOn ? 'checked' : ''} />
          <span>✈️ <b>${esc(pilotLine)}</b> (upgrade at Vashti's gantry)</span>
        </label>
      </div>
      ${sections}`,
      null,
      'menu',
    );
    body.onchange = (e) => {
      if (e.target && e.target.id === 'earthEscortChk') escortOn = !!e.target.checked;
    };
    body.onclick = (e) => {
      const b = e.target.closest('[data-area]'); if (!b || b.disabled) return;
      const area = +b.dataset.area;
      closeWin();
      opts.onLaunch && opts.onLaunch(area, escortOn);
    };
  };
  draw();
}

// ---------------------------------------------------------------- a Rell game: every shown text in his words (hero.js)
// One watcher instead of a call at every place text is written: toasts, the HUD, windows, choices and prompts all pass
// through it. The dialogue's typed text is left alone (say() has changed those lines already).
if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
  const done = new WeakMap(), SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1 };
  const fix = (t) => {
    if (done.get(t) === t.data) return; const p = t.parentElement; if (!p || SKIP[p.tagName] || p.id === 'dText' || p.closest('#title')) return;
    const out = heroText(t.data); done.set(t, out); if (out !== t.data) t.data = out;
  };
  const sweep = (n) => { if (n.nodeType === 3) fix(n); else if (n.nodeType === 1) { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) fix(t); } };
  new MutationObserver((list) => { if (!isRell()) return; for (const m of list) { if (m.type === 'characterData') fix(m.target); else for (const n of m.addedNodes) sweep(n); } })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
}
