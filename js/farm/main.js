import * as THREE from 'three';
// Sato's Harvest: the game itself (docs/FARM.md). Glues the rules (sim.js), the words (story.js),
// the maps, the 3D world and the interface: movement, tools, people, shops, sleep, fishing and
// the trips down to the Old World. Needs no ROM.
import * as sim from './sim.js';
import { WILD_TREES } from './data.js';
import { ITEMS, CROPS, RELICS, FRUIT_TREES, ROBOT_JOBS, TREE_DAYS } from './data.js';
import * as story from './story.js';
import { NPCS } from './story.js';
import * as art from './art.js';
import * as hero from './hero.js';
import { MATCH_LINES, MATCH_FUN_LINES, MATCH_NIGHT } from './rell.js';
import { allMaps, ruinsMap, doorTarget, outsideOf, findSpot, FORAGE_SPOTS, STAR_SPOT_XY, CENTRAL_HOUSES } from './maps.js';
import { lowerState, waterPlace, homeAt, placeBin, propOn, fitHome, MACHINE_ROOMS, machineSpotWhy, villaFloors, villaPlace, liftLanding, VILLA_LIFT, VILLA_GUEST_AT } from './maps.js';
import * as paths from './paths.js';
import { GIFT_FACE, loadPortraits } from './expressions.js';
import { World, ripeFruit, FRUIT_COLOR as FRUIT_TINT } from './world.js';
import { pallasFold } from './cityworld.js';
import { makeSlashRibbonMesh } from './kai_fx.js';
import { initMap, toggleMap, isOpen as mapOpen } from './minimap.js';
import { Actor, DIRV } from './actors.js';
import * as ui from './ui.js';
import { pianoWindow, danceGame, harvestGame } from './villagames.js';
import { playCinematic } from './cinematics.js';
import { sfx, music, musicPlaying, setMood, startMusic, musicVolume, setMusicVolume, musicStyle, cycleMusicStyle, trackLabel, musicNow, onMusicChange } from './sfx.js';

const SAVE_KEY = 'earthlight-farm-save-v1', BETA_KEY = 'earthlight-farm-beta-v1', RELL_KEY = 'earthlight-farm-rell-v1', BETA_RELL_KEY = 'earthlight-farm-beta-rell-v1';   // the beta test game saves apart (2026-11-23)
const saveKey = () => { const rell = S && S.hero === 'rell'; return S && S.flags && S.flags.beta ? (rell ? BETA_RELL_KEY : BETA_KEY) : rell ? RELL_KEY : SAVE_KEY; };   // a Rell game keeps its own slot (2026-12-21)
const $ = (id) => document.getElementById(id);
const MIN_SECONDS = 0.6;                 // one game minute
let S = null, W = null, map = null, me = null, mode = 'title', busy = false;
let npcs = new Map(), beasts = [], bots = [], monsters = [], hydra = null, fishing = null, labels = [];
let clock = 0, lastPlaced = -1, hurtT = 0, doorHold = 0, hoverTrial = null;
const keys = new Set(), stick = { x: 0, y: 0 };
// Small touches to the built figures, on top of the colours in story.js.
const LOOKS = { sato: { top: '#f4eddc', bottom: '#2f4488', eye: '#7a4a22', skin: '#f8dcc4', bib: true, hat: true }, seln: { apron: '#4f8a3a' }, mori: { glasses: true, top: '#f4f6f8' }, yui: { glasses: true }, kestrel: {}, corran: { moustache: '#f2f2f2', age: 'old', bib: true }, marrow: { age: 'old' }, ruess: { age: 'old', glasses: true }, oduya: { bib: true }, vashti: {}, maris: {}, general: {}, moraine: {}, calloway: { collar: true, stole: '#3fa7a3', glasses: true }, venn: { goggles: true, belt: true }, thorne: { age: 'old', glasses: true, apron: '#c9b48a' }, moth: { bib: true, lantern: true, eye: '#5a3a7a' }, wick: { age: 'old', moustache: '#c8ccd0', cap: '#2f4a5a' }, fenn: { cap: '#1a2b4c', badge: true, capBadge: true, belt: true },
  pia: { skirt: '#3b3040', measure: true, ribbon: '#e8c45a', eye: '#4a6a3a' }, lark: { apron: '#d9534f', kerchief: '#d9534f', freckles: true, ribbon: '#d9534f', eye: '#3f7aa8' }, noor: { flowerPin: '#f2a0c0', ribbon: '#9bb07a', eye: '#5a3a2a' },
  tika: { goggles: true, smudge: true, bib: true, eye: '#2f8f5a' }, vesna: { headphones: '#ece6f0', headphonesTrim: '#e05c8a', skirt: '#5b4a7a', ribbon: '#2b2533', eye: '#8a3a6a' },
  hana: { ribbon: '#e0403a', kerchief: '#e0403a', smudge: true, bib: true, freckles: true, eye: '#3f7a8a' } };
const lookOf = (id) => { if (hero.isCaptain(id)) return { ...hero.CAPTAIN.look }; const k = hero.artId(id); return { ...NPCS[k].look, ...(LOOKS[k] || {}) }; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------------------------------------------------------------- save
function save(atCamp = false) { const away = map.id === 'ruins', bt = away && map.belt, cm = away && !bt && S.mine && S.mine.mode === 'city' ? S.mine : null, camp = atCamp && cm && cm.saveCamp != null ? cm.camps[cm.saveCamp] : null; if (cm && !camp) cm.saveCamp = null;   // a trip is kept only in a camp save
  S.player.map = camp ? 'ruins' : away ? (bt ? 'hangar' : 'central') : map.id; S.player.x = camp ? camp.x + 1.5 : away ? (bt ? 8 : 7.5) : me.x; S.player.y = camp ? camp.y + 2.5 : away ? (bt ? 7.6 : 16.5) : me.y; S.player.dir = me.dir; try { localStorage.setItem(saveKey(), sim.saveState(S)); } catch { ui.toast('Could not save in this browser.'); } }
function loadSaved(key = SAVE_KEY) { try { const t = localStorage.getItem(key); return t ? sim.loadState(t) : null; } catch { return null; } }

// ---------------------------------------------------------------- context
const festivalToday = () => story.FESTIVALS.find((f) => f.season === S.cal.season && f.day === S.cal.day && (!f.flag || S.flags[f.flag])) || null;   // the Hub Cup waits for its arena
function ctx(extra = {}) { const f = festivalToday(); return { season: S.cal.season, day: S.cal.day, weekday: sim.weekday(S), minute: S.cal.minute, weather: S.weather, festival: f ? f.id : null, year: S.cal.year, flags: S.flags, partner: S.flags.partner || undefined, sweetheart: S.flags.sweet || undefined, ...extra }; }
const isBirthday = (id) => { const b = NPCS[id].birthday; return !!b && b.season === S.cal.season && b.day === S.cal.day; };

// ---------------------------------------------------------------- maps and movement
function dynSolid(tx, ty) {
  for (const f of map.fields || (map.field ? [map.field] : [])) { const x = tx - f.x, y = ty - f.y, fd = S.fields[f.id]; if (fd && x >= 0 && y >= 0 && x < fd.w && y < fd.h) { const o = fd.tiles[y * fd.w + x].obj; if (o && o !== 'weed' && o !== 'branch') return true; } }
  if (map.indoor || map.hasDecor || map.under) for (const p of map.props) if (p.decorSolid && propOn(p, S.flags) && tx >= Math.floor(p.x) && tx < Math.floor(p.x) + p.w && ty >= Math.floor(p.y) && ty < Math.floor(p.y) + p.d) return true;   // bought furniture & conditional Undercroft props
  if (map.ruins && S.mine) { const x = tx - 1, y = ty - 1; if (x >= 0 && y >= 0 && x < S.mine.w && y < S.mine.h) { const c = S.mine.cells[y * S.mine.w + x]; if (map.belt ? c !== 0 : !map.city && c === 1) return true; } }
  return false;
}
const blocked = (x, y) => map.solid(x, y) || dynSolid(Math.floor(x), Math.floor(y));
function canStand(x, y) {
  if (jet && map && map.city) return x > 1.3 && y > 1.3 && x < map.w - 1.3 && y < map.h - 1.3;   // the jet flies over everything
  const r = 0.26;
  if (blocked(x - r, y - r) || blocked(x + r, y - r) || blocked(x - r, y + r) || blocked(x + r, y + r)) return false;
  for (const n of npcs.values()) { if (n.walking) continue; const d = Math.hypot(n.actor.x - x, n.actor.y - y); if (d < 0.55 && d < Math.hypot(n.actor.x - me.x, n.actor.y - me.y)) return false; }   // walkers pass by; never trapped inside someone
  for (const [px, py, pr, pi] of map.posts || []) if (Math.hypot(px - x, py - y) < pr + 0.22 && !felledAt(pi)) return false;
  for (const o of placedHere()) if (Math.hypot(o.x + 0.5 - x, o.y + 0.5 - y) < 0.62) return false;
  if (map.id === 'farm' && S.flags.feed_mill && map.millAt) { const [mx, my, mw, md] = map.millAt; if (x > mx - 0.2 && x < mx + mw + 0.2 && y > my - 0.2 && y < my + md + 0.1) return false; }
  return true;
}
// Chests, chargers and fruit trees Sato has set down on this map.
const placedHere = () => (S && map && map.indoor && MACHINE_ROOMS.includes(map.id) ? (S.machines || []).filter((o) => o.map === map.id) : S && map && !map.indoor && !map.ruins ? [...(S.chests || []), ...(S.panels || []), ...(S.fruitTrees || []), ...(S.machines || []), ...(S.yard || []).filter((o) => !sim.YARD[o.kind].walk)].filter((o) => o.map === map.id) : []);   // stepping stones are walked over
// Trees on the farm and the hill can be felled (they come back as stumps first); village trees are the village's.
const felledAt = (pi) => { const p = map.props[pi]; return !!p && (p.kind === 'tree' || p.kind === 'pine') && sim.treeFelled(S, map.id + ':' + pi); };
function plantAhead(kinds) {
  const [dx, dy] = DIRV[me.dir], ax = me.x + dx * 0.9, ay = me.y + dy * 0.9; let best = null, bd = 1.0;
  map.props.forEach((p, pi) => { if (!kinds.includes(p.kind)) return; const d = Math.hypot(p.x + p.w / 2 - ax, p.y + p.d / 2 - ay); if (d < bd) { bd = d; best = { p, pi, key: map.id + ':' + pi }; } });
  return best;
}
function target() { const [dx, dy] = DIRV[me.dir]; return [Math.floor(me.x + dx * 0.85), Math.floor(me.y + dy * 0.85)]; }

async function go(to, opts = {}) {
  carry = null; if (to.map === 'farm') { if (S) fitHome(S.flags); placeBin(allMaps().farm, S && S.flags.binAt); }   // the shipping bin stands where it was last moved   // anything being moved goes back where it was (drawPlaced redraws it there)
  try { await goInner(to, opts); }
  catch (e) { recover(e, 'go ' + (to && to.map)); }
}
async function goInner(to, { quick = false } = {}) {
  busy = true; if (!quick) await ui.fade(true, 220);
  fishing = null; hoverTrial = null; hydra = null; monsters = []; for (const b of bolts) W.scene.remove(b.m); bolts = []; beasts = []; npcs = new Map(); lastPlaced = -1;
  if (S) fitHome(S.flags);   // the farmhouse as wide as its stage (2026-12-13)
  map = to.map === 'ruins' ? ruinsMap(S.mine) : allMaps()[to.map];
  if (map.under) lowerState(map, S.flags);           // the Undercroft as far as it is restored
  if (to.wake) to = { ...to, x: (map.wake || [2.6, 2.6])[0], y: (map.wake || [2.6, 2.6])[1] };   // beside the bed, wherever this home's plan puts it
  W.setMap(map, S);
  me = makeMe(to.x ?? map.start[0], to.y ?? map.start[1], to.dir ?? 0);
  if (map.ruins) weapon = sim.activeMech(S) === 'pallas' ? 'blaster' : 'sniper';
  if (riding && sim.boardWhy(S, map)) riding = false; if (riding) me.setBoard(true);   // the board comes along outdoors, and is tucked under an arm at any door
  if (map.layouts && blocked(me.x, me.y)) { const t = map.liftOnly ? liftLanding(map, S.flags).map((v) => v + 0.5) : [map.exitTile[0] + 0.5, map.exitTile[1] - 0.6]; me.x = t[0]; me.y = t[1]; }   // a save made in the old plan of this floor: start her at the way in, never inside furniture
  W.actors.set('sato', me); W.focus.set(me.x, 0.8, me.y);
  W.setTime(S.cal.minute, S.weather, map); setMood({ title: false, season: S.cal.season, weather: S.weather, night: S.cal.minute > 1170, ruins: !!map.ruins && !map.belt, belt: !!map.belt, map: map.belt ? 'belt' : map.id });
  pupils = [];
  if (map.beasts || map.id === 'barn' || map.id === 'coop') spawnBeasts();
  if (map.id === 'farm') spawnPondDucks(); if (map.id === 'duckhouse') drawDuckEggs();
  if (map.id === 'hill') drawForage();
  if (map.belt) drawBelt(); else if (map.ruins) drawRuins();
  const mOpts = mechOpts();
  if (map.id === 'central') { const pal = new Actor(W, 'pallas_parked', lookOf('sato'), mOpts); [pal.x, pal.y] = map.spots['central.pallas']; pal.dir = 0; W.actors.set('pallas_parked', pal); }   // her active mech waits at the dock
  if (map.id === 'pallas_bay') { const pal = new Actor(W, 'pallas_parked', lookOf('sato'), mOpts); [pal.x, pal.y] = map.pallasAt; pal.dir = 0; W.actors.set('pallas_parked', pal); }   // the estate's hangar: she stands on her pad
  if (map.id === 'hangar') { const pal = new Actor(W, 'pallas_parked', lookOf('sato'), mOpts); pal.x = 8; pal.y = 4; pal.dir = 0; W.actors.set('pallas_parked', pal); }
  if (map.id === 'coop') drawEggs();
  if (map.under) drawBeds(); if (map.id === 'school') spawnPupils();
  if (map.id === 'village' || map.id === 'south' || map.id === 'central') spawnAmbientFolk();
  rescuePlaced(); if (map.id === 'farm' && S.flags.estateMoved != null) { ui.toast(S.flags.estateMoved ? `The estate is laid out. Ruess moved ${S.flags.estateMoved} of your things: machines to the machine yard, chargers to the solar yard, fruit trees to the orchard, the rest along the boulevard.` : 'The estate is laid out. Welcome home.', 7000); delete S.flags.estateMoved; save(); }  drawPlaced(); spawnBots(); spawnCat();
  placeNpcs(true); refreshHud();
  if (!quick) await ui.fade(false, 220);
  busy = false;
  if (map.home && !S.flags['seen_' + map.id] && mode === 'play') { const id = residents(map.home)[0], t = id && story.HOME_LINES[id] && story.HOME_LINES[id].in; if (t) { sim.setFlag(S, 'seen_' + map.id); mode = 'talk'; await ui.say([{ who: 'narrator', text: t }]); mode = 'play'; } }   // the first look round someone's home
  await checkEvents();
}
async function saveForOffline() {
  const out = $('loadInfo'), btn = $('bOffline'); if (!('serviceWorker' in navigator) || location.protocol === 'file:') { out.textContent = 'This browser cannot keep the game for offline play.'; return; }
  btn.disabled = true; await navigator.serviceWorker.ready.catch(() => {});
  const urls = new Set([...art.allUrls(), 'farm.html', 'farm.webmanifest', 'css/farm.css', 'css/farm-fonts.css']);
  try { const css = await (await fetch('css/farm-fonts.css')).text(); for (const m of css.matchAll(/url\(\.\.\/(fonts\/farm\/[^)]+)\)/g)) urls.add(m[1]); } catch {}   // every font face, even ones not shown yet
  for (const e of performance.getEntriesByType('resource')) { try { const u = new URL(e.name); if (u.origin === location.origin) urls.add(u.pathname.replace(/^\//, '').replace(location.pathname.replace(/[^/]*$/, '').replace(/^\//, ''), '')); } catch {} }
  try { const idx = await (await fetch('art/farm/people/portraits/index.json')).json(); const walk = (v) => { if (typeof v === 'string' && /\.(webp|png|jpg)$/.test(v)) urls.add('art/farm/people/portraits/' + v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(idx); urls.add('art/farm/people/portraits/index.json'); } catch {}
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}   // ask the browser to keep it, not evict it under pressure
  const extras = art.extraUrls().filter((u) => !urls.has(u)), all = [...urls].filter(Boolean), total = all.length + extras.length; let done = 0, bad = 0, bytes = 0, kept = 0;
  const big = (u) => /\.(glb|mp4|webm|ogg|mp3)$/.test(u), list = [...all.filter(big), ...all.filter((u) => !big(u))];   // popped from the end: small files first, then models and music
  let bar = $('dlBar'); if (!bar) { bar = document.createElement('div'); bar.id = 'dlBar'; bar.innerHTML = '<div><i></i></div><span></span>'; btn.closest('.fm-trow').after(bar); }   // the download's progress bar (2026-11-23)
  bar.hidden = false; const fill = bar.querySelector('i'), lab = bar.querySelector('span');
  const show = () => { const k = total ? done / total : 1; fill.style.width = (k * 100).toFixed(1) + '%'; lab.textContent = `${Math.floor(k * 100)}% · ${done} / ${total} files · ${(bytes / 1048576).toFixed(1)} MB${kept ? ` · ${kept} already saved` : ''}${bad ? ` · ${bad} missing` : ''}`; };
  show(); out.textContent = 'Saving the game to this device…';
  const next = async () => { while (list.length) { const u = list.pop(); try { const abs = new URL(u, location.href); abs.search = ''; if (await caches.match(abs.href)) { kept++; done++; show(); continue; }   // already saved: a stopped download picks up where it left off
    const r = await fetch(u); if (!r.ok) bad++; else { const n = (await r.arrayBuffer()).byteLength; bytes += n; } } catch { bad++; } done++; show(); } };   // n first: a += await would lose the other downloads' sums
  await Promise.all(Array.from({ length: 12 }, next));
  out.textContent = `Ready to play offline. Saving the journal's 3D item models too…`; btn.textContent = 'Saved for offline ✓'; btn.disabled = false;
  list.push(...extras); await Promise.all(Array.from({ length: 8 }, next));   // extras last: the game already plays offline
  out.textContent = `Ready to play offline: ${done - bad} files (${(bytes / 1048576).toFixed(0)} MB) kept on this device.`; fill.style.width = '100%'; fill.classList.add('done'); btn.textContent = 'Saved for offline ✓'; btn.disabled = false;
}
// Something threw mid-transition: never leave the player on a black screen with the controls locked.
let recovering = false;
function recover(e, where) {
  console.error('[recovered]', where || '', e);
  if (recovering) return; recovering = true;
  busy = false; if (mode !== 'title') mode = 'play';
  try { ui.fade(false, 200); } catch {}
  try { const d = document.getElementById('dialog'); if (d && !d.hidden && !ui.talking?.()) d.hidden = true; } catch {}
  if (!map || !W.map) { try { const at = allMaps().farm; map = null; goInner({ map: 'farm', x: at.start ? at.start[0] : 10, y: at.start ? at.start[1] : 9 }, { quick: true }).catch(() => {}); } catch {} }
  try { ui.toast('Something went wrong there; the game recovered. (Details are in the browser console.)', 3500); } catch {}
  setTimeout(() => { recovering = false; }, 1500);
}
window.addEventListener('error', (ev) => recover(ev.error || ev.message, 'error'));
window.addEventListener('unhandledrejection', (ev) => recover(ev.reason, 'promise'));
let homeLaunch = false;   // flown from the villa's garage: the trip ends on the farm, not at the dock (2026-12-11)
const backHome = (dock) => { if (!homeLaunch) return dock; homeLaunch = false; return S.flags.estate ? { map: 'pallas_bay', x: 13.5, y: 8.6, dir: 1 } : { map: 'farm', x: 19.5, y: 6.6, dir: 0 }; };
let mailFlag = false;   // the mailbox's red flag is up while letters wait (2026-11-22)
function mailFlagCheck() { const up = !!(map && map.id === 'farm' && sim.mailWaiting(S)); if (up === mailFlag && (!up || W.tileObjs.get('mailflag'))) return; mailFlag = up; if (up) W.place('mailflag', 'mail_flag', 13.5, 7.5); else W.unplace('mailflag'); }
// refreshHud also refills the beta game's credits (they never run out)
let goalsQueued = false;   // refreshHud pays goals finished anywhere (a shop, a project), a moment later
const CUSTOM_OUTFITS = new Set(['military', 'festival', 'explorer', 'starlight', 'rain', 'smart']);
function mechOpts(m = S ? sim.activeMech(S) : 'pallas') {
  return m === 'hyperion_kai' ? { hyperionKai: true, tall: 2.5 } : m === 'hyperion' ? { hyperion: true, tall: 2.5 } : { pallas: true, tall: 2.5 };
}
function makeMe(x, y, dir) {
  const mOpts = mechOpts();
  const curOutfit = sim.outfitToday(S), prefix = hero.isRell() ? 'rell_' : 'sato_';
  const useGlbOutfit = !map.belt && !map.ruins && CUSTOM_OUTFITS.has(curOutfit) && art.hasModel(prefix + curOutfit);
  const outfitTint = (!useGlbOutfit && sim.OUTFITS[curOutfit] && sim.OUTFITS[curOutfit].tint) || null;
  const baseLook = lookOf('sato');
  const a = map.belt ? new Actor(W, 'sato', { ...baseLook, suit: true }, { suit: true, tall: 1.6 })
    : useGlbOutfit ? new Actor(W, 'sato', baseLook, { modelId: prefix + curOutfit, outfit: hero.isRell() ? 'rell_' + curOutfit : curOutfit })
    : new Actor(W, 'sato', baseLook, map.ruins ? mOpts : { outfitTint });
  if (!map.belt && !map.ruins && !useGlbOutfit && outfitTint) a.setOutfit(outfitTint);
  a.outfitKey = map.belt ? 'suit' : map.ruins ? 'mech' : curOutfit;
  a.x = x; a.y = y; a.dir = dir;
  return a;
}
function syncPlayerOutfit(puff = false) {
  if (!me || !map || map.belt || map.ruins) return;
  const want = sim.outfitToday(S);
  if (me.outfitKey === want) return;
  const { x, y, dir, wantTool } = me;
  me.dispose();
  me = makeMe(x, y, dir);
  if (riding) me.setBoard(true);
  if (wantTool) me.setTool(wantTool);
  W.actors.set('sato', me);
  if (puff) W.puff(x, y, 0x9aa4f0, 14, 1.3);
}
function commonsReminder() {
  if (!S || !S.flags.ld_rehoused) return null;
  const c = sim.commonsOf(S);
  if (!c.asked) return { title: 'Underdeck Commons: Talk to the General', hint: 'Find the General (his office weekdays, Willowfall Sat, your farm Sun) to begin remodeling the Undercroft.' };
  const n = sim.commonsNow(S);
  if (!n) return null;
  const w = n.def;
  if (n.stage === 'give') {
    const needs = [`${w.price.toLocaleString('en-GB')} cr`, `${w.lumber} lumber`, ...w.req.map(([id, k]) => `${k} ${ITEMS[id].name.toLowerCase()}`), ...(w.dishes ? [`${w.dishes} dishes`] : [])].join(', ');
    return { title: `Commons · ${w.name} (Step 1/3: Give share)`, hint: `Visit the Commons board on the landing (31,35). Needs: ${needs}.` };
  }
  if (n.stage === 'errand') return { title: `Commons · ${w.name} (Step 2/3: ${n.got}/${n.need})`, hint: w.task };
  if (n.stage === 'workday') return { title: `Commons · ${w.name} (Step 3/3: Workday)`, hint: 'Meet the General before 14:00 to finish this stage (4 hrs, 30 stamina).' };
  return { title: `Commons · ${w.name}`, hint: 'Work complete! Opens tomorrow morning.' };
}
// refreshHud also shows the Move button only where something has been set down (2026-12-06)
function refreshHud() {
  if (S && mode === 'play' && !busy && !goalsQueued && sim.goalsReady(S)) { goalsQueued = true; setTimeout(goals, 300); }
  if (S && S.flags.beta) S.player.money = sim.BETA_MONEY;
  mailFlagCheck(); syncPlayerOutfit(true);
  const mech = S ? sim.activeMech(S) : 'pallas', hyp = mech === 'hyperion', kai = mech === 'hyperion_kai';
  {
    const on = !!(map && map.city);
    for (const id of ['tWpn', 'tJet', 'tDrg', 'tHam', 'tBolt', 'tBomb']) {
      const b = $(id); if (!b) continue;
      if (id === 'tWpn') b.hidden = !on || kai;
      else if (id === 'tDrg') b.hidden = !on || !sim.pallasLevel(S, 'dragon');
      else if (id === 'tHam') {
        b.hidden = !on || (!hyp && !kai && (jet ? !sim.pallasLevel(S, 'hammer') : !sim.pallasLevel(S, 'mortar')));
        b.textContent = kai ? (jet ? '💥' : '➤') : hyp ? (jet ? '⚡' : '◎') : (jet ? 'B' : '💣');
      } else if (id === 'tBolt') { b.hidden = !(on && kai && jet); }
      else if (id === 'tBomb') { b.hidden = !(on && kai && jet); }
      else b.hidden = !on;
    }
  }
  { const b = $('tBoard'); if (b) b.hidden = !map || !!sim.boardWhy(S, map); }
  { const b = $('tMove'); if (b) b.hidden = !map || map.ruins || !(map.id === 'farm' || placedHere().length); }
  const q = S.flags.quest, bm = map && map.belt && S.mine;
  const cm = map && map.city && S.mine && S.mine.mode === 'city' ? S.mine : null;
  const underRem = map && map.under ? commonsReminder() : null;
  const heldCity = kai
    ? (jet
      ? `Hyperion Kai Plane · Auto-MG ON · Space Overdrive · B/K Cluster${kaiClusterCd > 0 ? ` (${Math.ceil(kaiClusterCd)}s)` : ''} · X ⚡ Bolts${kaiBoltCd > 0 ? ` (${Math.ceil(kaiBoltCd)}s)` : ''} · N ☄ Earthlight${kaiBombCd > 0 ? ` (${Math.ceil(kaiBombCd)}s)` : ''} · T land`
      : `Hyperion Kai · Space/H Sniper (≤2.5m Auto-Sword) · B/K Seekers${kaiSeekerCd > 0 ? ` (${Math.ceil(kaiSeekerCd)}s)` : ''} · F/L Hydra${sim.pallasLevel(S, 'dragon') ? ' · G/; Dragon' : ''} · T plane`)
    : hyp
    ? (jet ? `Hyperion Jet · Space/H MG${sim.pallasLevel(S, 'grav') ? '+Grav' : ''} · B/K ⚡ ${sim.pallasLevel(S, 'ion') ? 'Ion Lance' : 'Homing Bolt'}${elecCd > 0 ? ` (${Math.ceil(elecCd)} s)` : ''} · T land · Shift boost` : `Hyperion · 1–3 / V: ${WEAPON_NAME[weapon] || 'Sniper rifle'} · B/K Ring${ringCd > 0 ? ` (${Math.ceil(ringCd)} s)` : ''} · F/L Hydra${sim.pallasLevel(S, 'dragon') ? ' · G/; Dragon' : ''} · T jet`)
    : (jet ? `Jet · Space/H ${sim.pallasLevel(S, 'bombs') >= 4 ? 'Cluster bombs' : 'Earthlight bombs'} ×${sim.pallasStat(S, 'bombs')}${sim.pallasLevel(S, 'hammer') ? ` · B/K Sky Hammer${hammerCd > 0 ? ` (${Math.ceil(hammerCd)} s)` : ''}` : ''} · T land` : `Pallas · 1–4 / V: ${WEAPON_NAME[weapon] || 'Blaster'}${sim.pallasLevel(S, 'mortar') ? ` · B/K Mortar${hammerCd > 0 ? ` (${Math.ceil(hammerCd)} s)` : ''}` : ''} · F/L Hydra${sim.pallasLevel(S, 'dragon') ? ' · G/; Dragon' : ''} · T jet`);
  const aegisTxt = cm && cm.aegisMax > 0 ? ` · aegis ${Math.ceil(cm.aegis)}/${cm.aegisMax}` : '';
  ui.hud(S, { place: !map ? '' : villaPlace(map.id, S.flags) || (bm ? `${map.name} · air ${Math.ceil(S.mine.air)}/${S.mine.airMax}` : cm ? `${sim.CITY_ZONES[cm.zone]} · hull ${Math.ceil(cm.hull)}/${cm.hullMax}${aegisTxt} · found ${cm.credits} cr` : map.name), ...(cm ? { trip: story.RUINS.goal(cm), held: heldCity } : underRem ? { trip: underRem } : {}), quest: q && NPCS[q.npc] && ITEMS[q.item] ? { who: NPCS[q.npc].short || NPCS[q.npc].name, text: `${q.n} × ${sim.favourName(q.item)}  (you have ${sim.favourCount(S, q.item)}) · ${NPCS[q.npc].short || NPCS[q.npc].name} ${(personWhere(q.npc) || { text: 'is somewhere about' }).text}` } : null });
  hullBar(!!cm); wpnDock(!!cm);
  const s = sim.selected(S); if (me && (!map.ruins || map.belt)) me.setTool(s && ITEMS[s.id].kind === 'tool' ? s.id : null);
}
function refreshChanged(fieldId, changed) { const fd = S.fields[fieldId]; for (const c of changed || []) W.refreshTile(fieldId, c.y * fd.w + c.x); }

// ---------------------------------------------------------------- people
// Everybody's day is planned at once (paths.planDay, docs/FARM.md §15): where each stands and the walks between, through doors,
// exits and the lift, so people walk to their next place and anyone met mid-walk is somewhere sensible along the way.
const PEOPLE = Object.keys(NPCS).filter((k) => k !== 'sato');
let plan = null, planKey = '', lag = {};
function schedAt(id, c) { const w = story.whereIs(id, c); if (w) return { spot: w.spot, vis: true }; const h = story.homeSpot(id, c); return h ? { spot: h, vis: story.presence(id, c) === 'home' } : null; }
function ensurePlan() {
  const c = ctx(), key = [sim.absDay(S), c.weather, c.festival, c.partner, c.sweetheart, c.year, Object.keys(S.flags).filter((k) => /^ld_/.test(k) && S.flags[k]).join(), paths.blockVersion()].join('|');
  if (plan && key === planKey) return;
  planKey = key; lag = {}; lowerState(allMaps().lower, S.flags);
  plan = paths.planDay(PEOPLE, (id, m) => schedAt(id, { ...c, minute: m }));
}
const nowT = () => S.cal.minute + Math.min(clock, MIN_SECONDS) / MIN_SECONDS;
function placeNpcs(force) {
  if (!map || !S) return; ensurePlan(); if (force) lag = {};
  if (map.ruins) { for (const [id, n] of npcs) { n.actor.dispose(); W.actors.delete(id); } npcs.clear(); return; }
  moveNpcs(0);
}
// Sleepover guest movement: strolls around L1 in the evening (19:00–22:00), wanders L2 (22:00–22:30), then sleeps in the L2 guest bed (22:30+).
const GUEST_LOOP_L1 = [[16.5, 5.5], [16.5, 7.2], [14.5, 6.5], [11.8, 6.0], [8.5, 5.5], [11.8, 3.2], [15.8, 3.2]];
const GUEST_LOOP_L2 = [[11.5, 2.5], [14.5, 4.5], [17.5, 7.5], [14.0, 9.2], [11.5, 7.5], [9.5, 4.5]];
function loopWalk(pts, mapId, speed = 1.35, pause = 4.5) {
  const segs = pts.map((p, i) => { const q = pts[(i + 1) % pts.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, q, walk: d / speed, total: pause + d / speed }; });
  const cycle = segs.reduce((s, g) => s + g.total, 0);
  let u = ((W && W.t) || 0) % cycle;
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (u < pause) return { map: mapId, x: g.p[0], y: g.p[1], vis: true, moving: false, spot: 'sleepover_' + mapId + '_' + i };
    u -= pause;
    if (u < g.walk) {
      const f = u / g.walk, dx = g.q[0] - g.p[0], dy = g.q[1] - g.p[1];
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0);
      return { map: mapId, x: g.p[0] + dx * f, y: g.p[1] + dy * f, vis: true, moving: true, dir, spot: 'sleepover_walk' };
    }
    u -= g.walk;
  }
  return { map: mapId, x: pts[0][0], y: pts[0][1], vis: true, moving: false, spot: 'sleepover' };
}
function sleepoverAt(id) {
  if (!S.sleepover || sim.sleepoverHere(S) !== id) return null;
  const m = S.cal.minute, rell = sim.isRell(S);
  if (!rell && m >= 1350) return { map: 'house_back', x: 14.0, y: 11.65, vis: true, moving: false, sleeping: true, spot: 'sleepover_bed' };
  if (!rell && m >= 1320) return loopWalk(GUEST_LOOP_L2, 'house_back');
  return loopWalk(GUEST_LOOP_L1, 'house');
}
// Each frame: where the plan puts everybody now. A walker passing a Sato who stands still stops a moment to let her talk.
function moveNpcs(dt) {
  if (!plan || !map || map.ruins) return;
  const t = nowT();
  for (const id of PEOPLE) {
    let L = paths.locate(plan, id, t - (lag[id] || 0));
    if (lag[id] && !(L && L.moving)) { lag[id] = 0; L = paths.locate(plan, id, t); }
    const party = partyAt(id) || sleepoverAt(id); if (party) L = party;
    let n = npcs.get(id);
    if (!L || L.map !== map.id || !L.vis) { if (n) { n.actor.dispose(); W.actors.delete(id); npcs.delete(id); } continue; }
    if (!n) { const a = new Actor(W, id, lookOf(id), { tall: id === 'corran' || id === 'general' ? 1.62 : id === 'moth' ? 1.12 : 1.5, ...(hero.isCaptain(id) ? { outfit: 'military' } : {}) }); a.x = L.x; a.y = L.y; a.dir = L.moving ? L.dir : 0; W.actors.set(id, a); n = { actor: a, spot: null }; npcs.set(id, n); }
    const a = n.actor;
    a.sleeping = !!L.sleeping;
    if (L.moving && dt > 0 && me && !me.moving && mode === 'play' && Math.hypot(L.x - me.x, L.y - me.y) < 1.25 && (lag[id] || 0) < 5) { lag[id] = (lag[id] || 0) + dt / MIN_SECONDS; a.moving = false; a.face(me.x, me.y); n.spot = null; n.walking = false; continue; }
    if (!L.moving && n.spot !== L.spot) a.dir = 0;            // arrived: turn round to face the room
    a.x = L.x; a.y = L.y; a.moving = L.moving; if (L.moving) a.dir = L.dir;
    n.spot = L.spot; n.walking = L.moving;
  }
}
// Where someone is right now, for a favour (2026-12-06: "I have no idea where he is"): the room or place by name, and a point
// outdoors for the map screen (a shop's or home's door). Walking between places, or at home behind a closed door, says so.
function personWhere(id) {
  if (!S || !NPCS[id]) return null;
  if (npcs.has(id)) { const a = npcs.get(id).actor; return { text: 'is here', map: map.id, x: a.x, y: a.y, here: true }; }
  const L = plan && paths.locate(plan, id, nowT());
  let at = L && L.map ? L : null;
  if (!at) { const w = story.whereIs(id, ctx()), f = w && findSpot(w.spot); if (f && !(plan && plan[id])) at = { map: f.map, x: f.x, y: f.y, vis: true }; }
  if (!at) return { text: 'is on the move between places' };
  const M = allMaps()[at.map]; if (!M) return null;
  const name = (M.name || at.map).split(' · ')[0];
  let o = { map: at.map, x: at.x, y: at.y }; for (let k = 0; k < 3 && allMaps()[o.map] && allMaps()[o.map].indoor; k++) { const q = outsideOf(o.map); o = { map: q.map, x: q.x, y: q.y - 0.6 }; }
  return { text: at.vis === false ? `is at home (${name})` : M.indoor ? `is in ${name}` : `is around ${name}`, ...o };
}
const questPin = () => { const q = S && S.flags.quest; if (!q || !NPCS[q.npc]) return null; const w = personWhere(q.npc); return w && w.map ? { id: q.npc, map: w.map, x: w.x, y: w.y, name: NPCS[q.npc].short || NPCS[q.npc].name } : null; };
const whereNow = () => (plan && S ? PEOPLE.map((id) => ({ id, ...(paths.locate(plan, id, nowT()) || {}) })).filter((p) => p.map && p.vis) : []);
function nearestNpc(maxD) { let best = null, bd = maxD; for (const [id, n] of npcs) { const d = Math.hypot(n.actor.x - me.x, n.actor.y - me.y); if (d < bd) { bd = d; best = id; } } return best; }
// Open only on the hour and only with the keeper standing there (they may arrive a few minutes early to set out the stock).
const onDuty = (id, n) => { const w = story.whereIs(id, ctx()); return !!(w && n && w.spot === n.spot); };
const shopOf = (id) => { const n = npcs.get(id), s = NPCS[id].shop; if (!n || !s || n.walking || !onDuty(id, n)) return null; return n.spot === s + '.counter' || (id === 'moraine' && (n.spot === 'central.dock' || n.spot === 'central.exchange')) ? s : null; };

async function talkTo(id) {
  const n = npcs.get(id);
  if (n.actor.sleeping) { me.face(n.actor.x, n.actor.y); mode = 'talk'; await ui.say([{ who: id, text: '"Mmm… goodnight, Sato. The guest bed is so warm… see you at breakfast…"', ex: 'soft' }]); mode = 'play'; return; }
  n.actor.face(me.x, me.y); me.face(n.actor.x, n.actor.y); mode = 'talk';
  const sh = shopOf(id), desk = id === 'marrow' && n.spot === 'hall.desk' && onDuty(id, n);
  let what = 0;
  const stay = sim.sleepoverCan(S, id), guest = sim.sleepoverHere(S) === id && (map.id === 'house' || map.id === 'house_back'), fun = guest ? sim.sleepoverFunList(S) : [];
  if (sh || desk || stay || fun.length) { const opts = ['Talk']; if (sh) opts.push('Buy'); if (desk) opts.push('Give a find to the Memory Room'); if (stay) opts.push(INVITE()); if (fun.length) opts.push('Do something together'); opts.push('Leave'); const i = await ui.choose(NPCS[id].name, opts); what = opts[i] === 'Talk' ? 0 : opts[i] === 'Buy' ? 1 : opts[i] === 'Leave' ? 3 : opts[i] === INVITE() ? 4 : opts[i] === 'Do something together' ? 5 : 2; }
  if (what === 4) { const r = sim.sleepoverInvite(S, id); if (r.ok) { sfx('good'); await ui.say([{ who: id, text: EVENING()[id].yes, ex: 'joyful' }]); floatText(n.actor.x, n.actor.y, '♥'); } ui.toast(r.msg, 4600); save(); mode = 'play'; return; }
  if (what === 5) {
    const i = await ui.choose(`An evening with ${NPCS[id].short || NPCS[id].name}`, [...fun.map((k) => sim.eveningFun(S)[k].name), 'Just talk']);
    if (i >= 0 && i < fun.length) { await playCinematic('sleepover', { guestId: id, heroIsRell: sim.isRell(S), subtitle: `An evening with ${NPCS[id].short || NPCS[id].name}` }); await ui.fade(true, 250); const r = sim.sleepoverFun(S, fun[i]); refreshHud(); await ui.fade(false, 250); if (r.ok) { sfx('good'); await ui.say([{ who: 'narrator', text: (sim.isRell(S) ? MATCH_FUN_LINES : story.SLEEPOVER_FUN_LINES)[fun[i]] }]); } ui.toast(r.msg, 4600); save(); }
    mode = 'play'; return;
  }
  if (what === 0) {
    const rec = S.npc[id] || {}, met = !!rec.met, home = map.home && story.homeKey(id, S.flags) === map.home && story.HOME_LINES[id];
    let lines = story.talkLines(id, ctx({ hearts: sim.hearts(S, id), met, isBirthday: isBirthday(id) }));
    if (met && rec.mail && story.MAIL_LINES[rec.mail]) { lines = [story.MAIL_LINES[rec.mail], ...lines].slice(0, 3); delete rec.mail; }   // they found what was left in the mailbox
    if (home && met) { const v = home.visit[(sim.absDay(S) + hash(id)) % home.visit.length]; lines = Array.isArray(v) ? v : [v]; if (sim.homeVisit(S, id).first) { floatText(n.actor.x, n.actor.y - 0.4, '♥'); ui.toast(`A visit at home: ${NPCS[id].short || NPCS[id].name} is glad you came.`, 2600); } }   // at home: their own lines, and a little extra once a day
    const r = sim.talk(S, id); if (S.npc[id]) S.npc[id].met = true;
    await ui.say(!met && story.MEETINGS && story.MEETINGS[id] ? story.MEETINGS[id] : lines.map((t) => ({ who: id, text: t, ex: isBirthday(id) ? 'joyful' : S.flags.partner === id ? 'loved' : S.flags.sweet === id ? 'shy' : undefined })));   // the Undercroft folk: a first meeting
    if (id === 'moth') await mothPage();
    await commonsTalk(id);
    if (r.first) floatText(n.actor.x, n.actor.y, '♥');
    await favour(id, r.first);
    await maybeConfess(id);
  } else if (what === 1) { await ui.shop(S, sh, id, refreshHud); }
  else if (what === 2) await donate();
  mode = 'play'; goals(); refreshHud();
}
// Favours: now and then someone asks Sato for something. Bringing it is worth more than a gift.
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
async function favour(id, firstToday) {
  const Q = (story.QUESTS || {})[id] || [], q = S.flags.quest;
  if (q && q.npc === id) {
    const def = Q.find((x) => x.id === q.id) || q;
    if (sim.favourCount(S, q.item) < q.n) { await ui.say([{ who: id, text: `(${NPCS[id].short || NPCS[id].name} is still hoping for ${q.n} × ${sim.favourName(q.item)}.)` }]); return; }
    const i = await ui.choose(`Give ${q.n} × ${sim.favourName(q.item)}?`, ['Hand it over', 'Not yet']); if (i !== 0) return;
    const took = sim.favourTake(S, q.item, q.n) || []; sim.addLove(S, id, 6); const pay = Math.round(took.reduce((t, x) => t + (ITEMS[x.id].sell || { tea: 30, bread: 60, soup: 80, pie: 150 }[x.id] || 40) * x.n, 0) * 1.5); S.player.money += pay;
    sim.setFlag(S, 'quest', null); sim.setFlag(S, 'favours_' + id, (S.flags['favours_' + id] || 0) + 1); sim.setFlag(S, 'favours', (S.flags.favours || 0) + 1); sim.setFlag(S, 'qdone_' + q.id, sim.absDay(S));
    sfx('good'); floatText(me.x, me.y, '♥♥'); await ui.say([{ who: id, text: def.thanks || 'Thank you. Truly.' }]);
    if (id === 'mori' && (S.flags.favours_mori || 0) >= 5) await plumGift('mori'); ui.toast(`Favour done for ${NPCS[id].short || NPCS[id].name}  (+${pay} cr)`, 3600); refreshHud(); return;
  }
  if (q || !firstToday || !Q.length || hash(id + ':' + sim.absDay(S)) % 3 !== 0) return;
  const h = sim.hearts(S, id), open = Q.filter((x) => (x.season == null || x.season === S.cal.season) && (x.minHearts || 0) <= h && ITEMS[x.item] && (S.flags['qdone_' + x.id] == null || sim.absDay(S) - S.flags['qdone_' + x.id] > 20));
  if (!open.length) return;
  const pickQ = open[hash(id + '/' + sim.absDay(S)) % open.length];
  await ui.say([{ who: id, text: pickQ.ask }]);
  const i = await ui.choose(`${NPCS[id].short || NPCS[id].name} would like ${pickQ.n} × ${sim.favourName(pickQ.item)}.`, ['I will bring it', 'Not this time']);
  if (i === 0) { sim.setFlag(S, 'quest', { npc: id, id: pickQ.id, item: pickQ.item, n: pickQ.n, day: sim.absDay(S) }); ui.toast('Favour noted. Bring it when you can.', 3200); refreshHud(); }
}
// Love: at eight hearts a friendship can become more; the Earthlight pendant at ten asks the question.
const INVITE = () => (sim.isRell(S) ? 'Invite over for the match tonight' : 'Invite to sleep over tonight'), EVENING = () => (sim.isRell(S) ? MATCH_LINES : story.SLEEPOVER_LINES);
const LOVE = () => (story.ROMANCE ? { candidates: story.ROMANCE.candidates, people: story.lovePeople() } : { candidates: [], people: {} });
async function maybeConfess(id) {
  const R = LOVE(), who = R.people[id];
  if (!sim.sweetOpen(S, id)) return;                // a Rell game: no buddy stage among the men
  if (!who || !R.candidates.includes(id) || sim.hearts(S, id) < 8) return;
  const marry = sim.canMarry(S, id);
  if (marry && (S.flags.partner || S.flags.sweet === id)) return;
  if (!marry && sim.isBuddy(S, id)) return;
  const declined = S.flags['declined_' + id];
  if (!S.flags['confess_' + id]) {                  // the story: once, after their last heart event and two favours
    if (story.EVENTS.some((e) => e.npc === id && e.hearts < 8 && !S.flags['ev_' + e.id]) || (S.flags['favours_' + id] || 0) < 2) return;
    sim.setFlag(S, 'confess_' + id); await ui.say(story.moodLines(who.confess, 'confess', id)); floatText(me.x, me.y, marry ? '♥♥' : '★');
  } else if (declined == null || sim.absDay(S) - declined < 7) return;   // asked again a week after a 'not yet'
  mode = 'talk'; const nm = NPCS[id].short || NPCS[id].name;
  if (!marry) {                                     // same-sex: "buddy" — can have more than one, alongside BFF and partner
    const pick = await ui.choose(`Will you be ${nm}'s buddy?`, ['Yes, I would like that', 'Not yet']); mode = 'play';
    if (pick !== 0) { sim.setFlag(S, 'declined_' + id, sim.absDay(S)); await ui.say([{ who: 'sato', text: 'Not yet. Ask me again, if you still want to.' }]); return; }
    sim.setFlag(S, 'buddy_' + id, true); sim.setFlag(S, 'declined_' + id, null); sfx('good');
    await playCinematic('bond', { kind: 'buddy', npcId: id, heroIsRell: sim.isRell(S), title: 'Best Buddies', subtitle: `${nm} & ${sim.isRell(S) ? 'Rell' : 'Sato'}` });
    await ui.say([{ who: id, text: `Then it's settled, Sato. Come and have tea with me sometime.` }]);
    ui.toast(`${nm} is your buddy now.`, 4200);
    return;
  }
  // Opposite-sex: become sweethearts now, or not yet.
  const other = S.flags.sweet && S.flags.sweet !== id ? S.flags.sweet : null;
  const opts = other ? [`Yes, and say goodbye to ${NPCS[other].short || NPCS[other].name}`, 'Not yet'] : ['Yes, I would like that', 'Not yet'];
  const pick = await ui.choose(`Will you be ${nm}'s sweetheart?`, opts); mode = 'play';
  if (pick !== 0) { sim.setFlag(S, 'declined_' + id, sim.absDay(S)); await ui.say([{ who: 'sato', text: 'Not yet. Ask me again, if you still want to.' }]); return; }
  sim.setFlag(S, 'sweet', id); sim.setFlag(S, 'declined_' + id, null); sfx('good');
  await playCinematic('bond', { kind: 'sweet', npcId: id, heroIsRell: sim.isRell(S), title: 'Sweethearts', subtitle: `${nm} & ${sim.isRell(S) ? 'Rell' : 'Sato'}` });
  await ui.say([{ who: id, text: other ? `Then it's settled. I hope ${NPCS[other].short || NPCS[other].name} understands.` : `Then it's settled, Sato. Come and have tea with me sometime.` }]);
  ui.toast(`${nm} is your sweetheart now.`, 4200);
}
async function offerPendant(id) {
  const R = LOVE(), who = R.people[id], n = npcs.get(id); n.actor.face(me.x, me.y); mode = 'talk';
  if (!who || !sim.pendantReady(S, id)) { await ui.say([{ who: id, text: (who && who.decline) || 'That is a beautiful thing. Keep it for the right day.', ex: 'worried' }]); mode = 'play'; return; }
  if (!sim.canMarry(S, id)) {                       // one of her own sex: BFF (one only, keeps other buddies & partner)
    if (S.flags.bff) { await ui.say([{ who: id, text: `You already gave a BFF pendant to ${NPCS[S.flags.bff].short || NPCS[S.flags.bff].name}. We are still buddies, Sato.`, ex: 'happy' }]); mode = 'play'; return; }
    sim.removeItem(S, 'pendant', 1); sim.setFlag(S, 'buddy_' + id, true); sim.setFlag(S, 'bff', id); sfx('good'); await ui.say(story.moodLines(who.bff, 'bff', id)); floatText(me.x, me.y, '★');
    ui.toast(`${NPCS[id].short || NPCS[id].name} is your BFF now.`, 5200); mode = 'play'; refreshHud(); save(); return;
  }
  if (S.flags.partner) { await ui.say([{ who: id, text: 'You already share the farm with someone.', ex: 'worried' }]); mode = 'play'; return; }
  sim.removeItem(S, 'pendant', 1); sim.setFlag(S, 'partner', id); sfx('good');
  await ui.say(story.moodLines(who.propose, 'propose', id));
  await playCinematic('wedding', { partnerId: id, heroIsRell: sim.isRell(S), title: 'Share My Table', subtitle: `${NPCS[id].short || NPCS[id].name} & ${sim.isRell(S) ? 'Rell' : 'Sato'}` });
  await ui.fade(true, 300); ui.scene('wedding'); setMood({ festival: 'wedding' }); await ui.fade(false, 400);
  await ui.say(story.moodLines(who.wedding, 'wedding', id)); setMood({ festival: null }); for (const k of Object.keys(NPCS)) if (k !== 'sato') sim.addLove(S, k, 2);
  ui.toast(`${NPCS[id].short || NPCS[id].name} shares the farm with you now.`, 5200);
  mode = 'play'; placeNpcs(true); refreshHud(); save();
}
async function donate() {
  const s = sim.selected(S);
  if (!s || ITEMS[s.id].kind !== 'relic') { await ui.say([{ who: 'marrow', text: story.MUSEUM.intro }]); ui.museum(S, RELICS.map((r) => ({ id: r.id, text: story.RUINS.relic[r.id] }))); return; }
  const id = s.id, r = sim.donate(S, S.player.sel);
  if (!r.ok) return ui.toast(r.msg);
  await ui.say([{ who: 'marrow', text: r.first ? (story.MUSEUM.thanks[id] || story.MUSEUM.repeat) : story.MUSEUM.repeat }]);
  if (r.first) { sim.addLove(S, 'marrow', 3); ui.toast(r.msg); sfx('good'); }
  if (sim.museumCount(S) >= RELICS.length && !S.flags.museumDone) { sim.setFlag(S, 'museumDone'); ui.scene('hall_memory'); await ui.say(story.MUSEUM.complete); for (const k of Object.keys(NPCS)) if (k !== 'sato') sim.addLove(S, k, 3); }
}
async function giveTo(id) {
  if (sim.selected(S).id === 'pendant') return offerPendant(id);
  const s = sim.selected(S), tier = story.giftTier(id, s.id), bd = isBirthday(id), n = npcs.get(id);
  const r = sim.gift(S, id, S.player.sel, tier, bd);
  if (!r.ok) return ui.toast(r.msg);
  n.actor.face(me.x, me.y); mode = 'talk'; if (S.npc[id]) S.npc[id].met = true;
  sfx(tier === 'disliked' ? 'bad' : 'good'); floatText(n.actor.x, n.actor.y, tier === 'disliked' ? '…' : tier === 'loved' ? '♥♥' : '♥');
  if (r.later) ui.toast(`${NPCS[id].short || NPCS[id].name} has already had a gift today: pleased, but less so.`, 3200);   // a quarter of the effect; the birthday words are for the first
  await ui.say([{ who: id, text: story.giftLine(id, tier, bd && !r.later), ex: bd && !r.later && tier !== 'disliked' ? 'joyful' : GIFT_FACE[tier] || 'neutral' }]);   // the face says it too
  mode = 'play'; refreshHud();
}
function reward(r, npc) {
  if (!r) return;
  if (r.love && npc) sim.addLove(S, npc, r.love);
  if (r.loveAll) for (const k of Object.keys(NPCS)) if (k !== 'sato') sim.addLove(S, k, r.loveAll);
  if (r.money) { S.player.money += r.money; ui.toast(`+${r.money} cr`); }
  if (r.item) { const a = sim.addItem(S, r.item[0], r.item[1] || 1); ui.toast(a.ok ? `Received: ${ITEMS[r.item[0]].name}${r.item[1] > 1 ? ' × ' + r.item[1] : ''}` : 'Your rucksack was full.'); }
}
async function checkEvents() {
  if (mode !== 'play' || busy || !map || map.ruins) return;
  const c = ctx();
  if (S.flags.home_5 && !S.flags.cin_villa && map && map.id === 'house') {
    sim.setFlag(S, 'cin_villa', true); mode = 'talk';
    await playCinematic('villa');
    mode = 'play'; save(); return;
  }
  if (!S.flags.day1 && map.id === 'farm') { sim.setFlag(S, 'day1'); mode = 'talk'; if (S.npc.marrow) S.npc.marrow.met = true; await ui.say(story.DAY1); mode = 'play'; return; }
  const f = festivalToday();
  if (f) {
    const at = findSpot(f.spot), key = `fest_${f.id}_${S.cal.year}`;
    if (at && at.map === map.id && c.minute >= f.from && c.minute <= f.to && !S.flags[key]) {
      sim.setFlag(S, key); mode = 'talk'; await playCinematic('festival', { title: f.name, subtitle: 'A celebration under the Eden dome' }); ui.scene('festival_' + ({ yearsend: 'yearend' }[f.id] || f.id)); sfx('good'); setMood({ festival: f.id });
      await ui.say(f.lines); if (f.id === 'hubcup') await hubCup(true);
      { const who = S.flags.partner || S.flags.sweet, fl = story.FESTIVAL_LOVE && story.FESTIVAL_LOVE[f.id]; if (who && NPCS[who] && fl) await ui.say(fl(who === 'general' ? 'The General' : NPCS[who].short || NPCS[who].name, who)); }   /* your sweetheart at the festival */ setMood({ festival: null }); reward(f.reward); if (f.id === 'harvest' || f.id === 'lantern') await plumGift(f.id); sim.tick(S, 120); for (const k of Object.keys(NPCS)) if (k !== 'sato' && S.npc[k]) S.npc[k].met = true;
      mode = 'play'; placeNpcs(true); refreshHud(); return;
    }
  }
  for (const e of [...story.EVENTS, ...(story.LOWER_SCENES || [])]) {
    if (S.flags['ev_' + e.id] || e.map !== map.id || !npcs.has(e.npc) || sim.hearts(S, e.npc) < e.hearts || (e.flag && !S.flags[e.flag]) || (e.sweet && S.flags.sweet !== e.npc && S.flags.partner !== e.npc && !sim.isBuddy(S, e.npc) && S.flags.bff !== e.npc)) continue;   // sweet: a date, sweethearts/buddies/BFF/partner only
    if ((e.from != null && c.minute < e.from) || (e.to != null && c.minute > e.to) || (e.season != null && e.season !== c.season) || (e.weekday != null && e.weekday !== c.weekday)) continue;
    sim.setFlag(S, 'ev_' + e.id); mode = 'talk'; const n = npcs.get(e.npc); n.actor.face(me.x, me.y);
    if (e.id === 'general10') ui.scene('heart10');
    await ui.say(e.lines); reward(e.reward, e.npc); sfx('good'); if (e.id === 'seln7' || e.id === 'marrow7') await plumGift(e.id);
    mode = 'play'; refreshHud(); return;
  }
}

// ---------------------------------------------------------------- animals, forage, eggs
function spawnBeasts() {
  const kinds = map.beasts || [map.id === 'barn' ? 'cow' : 'chicken'], pen = map.pen;
  S.animals.forEach((a, i) => { if (!kinds.includes(a.kind) || (a.kind === 'duck' && duckSwim())) return; const o = W.place('beast' + i, a.kind, pen[0] + 1 + Math.random() * (pen[2] - pen[0] - 1), pen[1] + 1 + Math.random() * (pen[3] - pen[1] - 1), a.kind === 'sheep' ? { wool: sim.woolShown(a) } : {}); beasts.push({ i, o, tx: o.position.x, ty: o.position.z, wait: Math.random() * 3 }); });
}
// Ducks swim on the east pond by day in fair weather once the duck house is mended (sim.swimDay); otherwise they stay in.
const duckSwim = () => !!S.flags.duckhouse && sim.swimDay(S) && S.cal.minute >= 480 && S.cal.minute < 1020;
function spawnPondDucks() {
  const P = map.duckPond; if (!P || !duckSwim()) return;
  S.animals.forEach((a, i) => { if (a.kind !== 'duck') return; const pen = [P[0] + 0.4, P[1] + 0.4, P[2] - 0.4, P[3] - 0.4], o = W.place('beast' + i, 'duck', pen[0] + Math.random() * (pen[2] - pen[0]), pen[1] + Math.random() * (pen[3] - pen[1]), { h0: -0.12 }); beasts.push({ i, o, pen, tx: o.position.x, ty: o.position.z, wait: Math.random() * 3 }); });
}
function drawDuckEggs() { const n = S.duckNest || { eggs: 0, feathers: 0 }; for (let i = 0; i < 6; i++) W.unplace('degg' + i); for (let i = 0; i < Math.min(6, n.eggs + n.feathers); i++) W.place('degg' + i, null, 1.3 + (i % 3) * 0.9, 0.5 + Math.floor(i / 3) * 0.3, { procKind: i < n.eggs ? 'duck_egg' : 'feather', h0: 0.55 }); }
function nearestBeast(maxD) { let best = null, bd = maxD; for (const b of beasts) { const d = Math.hypot(b.o.position.x - me.x, b.o.position.z - me.y); if (d < bd) { bd = d; best = b; } } return best; }
function drawEggs() { for (let i = 0; i < 6; i++) W.unplace('egg' + i); for (let i = 0; i < Math.min(6, S.eggs || 0); i++) W.place('egg' + i, null, 1.3 + (i % 3) * 0.9, 0.5 + Math.floor(i / 3) * 0.3, { procKind: 'egg', h0: 0.55 }); }
const FORAGE_COLOR = { herb: 0x6fbf5a, berry: 0xc23a6a, mushroom: 0xb0825a, frostcap: 0xbfe0f5, bamboo_shoot: 0xc9d27a, wild_mint: 0x58c08a, fiddlehead: 0x7a9a3a, wild_grape: 0x5a2f7a, honeycomb: 0xf0b32a, chestnut: 0x7a4a2a, wild_apple: 0xd8a03a, matsutake: 0xe8d8b8, pine_nut: 0xa07a4a, winter_root: 0xefe2c8, wild_violet: 0x8a5ad0, elderflower: 0xf4eed0, rosehip: 0xd8302a, snowdrop: 0xffffff };

// ---------------------------------------------------------------- chests, chargers, fruit trees, robots (2026-11-18)
// A house upgrade can build over, or wall in, something Sato set down (2026-12-19: a charger behind the villa's
// pillar and bath). On the way into a map, anything standing in a built tile, or that Sato cannot walk up to, moves
// to the nearest free tile he can reach, with all it holds.
function rescuePlaced() {
  if (!map || !me || map.indoor || map.ruins || !placedHere().length) return 0;
  const built = (x, y) => x < 0 || y < 0 || x >= map.w || y >= map.h || map.solid(x, y) || dynSolid(x, y) || !!propAt(x, y) || !!map.postNear(x + 0.5, y + 0.5, 0.45);
  const taken = new Set(placedHere().filter((o) => !(sim.YARD[o.kind] && sim.YARD[o.kind].walk)).map((o) => o.x + ',' + o.y));
  const reach = new Set(), todo = [[Math.floor(me.x), Math.floor(me.y)]];
  while (todo.length) { const [x, y] = todo.pop(), k = x + ',' + y; if (reach.has(k) || built(x, y) || taken.has(k)) continue; reach.add(k); todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  if (!reach.size) return 0;
  const near = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => reach.has((x + i) + ',' + (y + j)));
  let moved = 0;
  for (const o of placedHere()) {
    const walk = sim.YARD[o.kind] && sim.YARD[o.kind].walk;
    if (!built(o.x, o.y) && (walk || near(o.x, o.y))) continue;
    const p = sim.placedAt(S, map.id, o.x, o.y), kinds = p && p.tree ? ['g'] : ['g', 'p', 's', 'd', 'o']; let best = null;
    for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) { const d = Math.hypot(x - o.x, y - o.y); if ((best && d >= best[2]) || !reach.has(x + ',' + y) || !near(x, y) || groundWhy(x, y, kinds, null)) continue; best = [x, y, d]; }
    if (!best) continue;
    reach.delete(best[0] + ',' + best[1]);
    if (sim.movePlaced(S, map.id, o.x, o.y, best[0], best[1]).ok) moved++;
  }
  if (moved) { save(); ui.toast(moved > 1 ? `${moved} things you set down were boxed in by building work. They have been moved to open ground nearby.` : 'Something you set down was boxed in by building work. It has been moved to open ground nearby.', 5200); }
  return moved;
}
function drawPlaced() {
  if (!map || !W) return;
  for (const k of [...W.tileObjs.keys()]) if (/^(chest|charger|ftree|machine|yard)\d/.test(k)) W.unplace(k);
  if (map.indoor && MACHINE_ROOMS.includes(map.id)) { drawMachines(); paths.setBlockers(map.id, placedHere().map((o) => o.x + ',' + o.y)); return; }   // presses and wheels in the barn and the fold (2026-12-13)
  if (map.indoor || map.ruins) return;
  W.unplace('mill'); for (let k = 0; k < 8; k++) W.unplace('hydro' + k);
  if (map.id === 'farm' && S.flags.feed_mill && map.millAt) { const [mx, my, mw, md] = map.millAt; W.place('mill', 'feed_mill', mx + mw / 2, my + md / 2, { rot: 0 }); }
  if (map.id === 'village') for (const h of S.hydro || []) { const t = map.props.find((p) => p.act === 'hydro' && p.tower === h.tower); if (!t) continue; const g = W.place('hydro' + h.tower, null, t.x + 0.5, t.y + 0.5, { h0: 2.15 }); g.add(W.proc('starglow')); g.children[0].scale.setScalar(0.6); g.children[0].children.forEach((q) => { if (q.material) q.material = q.material.clone(), q.material.color && q.material.color.set(0x7dffb0); }); if (h.crop) { const c = W.makeCrop(h.crop, h.tower); c.scale.setScalar(0.7); c.position.y = 0.05; g.add(c); } }
  const standing = []; if (map.hasDecor) for (const p of map.props) if (p.decorSolid && propOn(p, S.flags)) for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) standing.push((Math.floor(p.x) + i) + ',' + (Math.floor(p.y) + j));
  paths.setBlockers(map.id, [...placedHere().map((o) => o.x + ',' + o.y), ...standing]);   // people walk round what Sato sets down, and what Ruess built
  S.chests.forEach((c, i) => { if (c.map === map.id) W.place('chest' + i, 'field_chest', c.x + 0.5, c.y + 0.5); });
  { const ys = (S.yard || []).filter((y) => y.map === map.id), fence = (x, y) => ys.some((q) => q.kind === 'yard_fence' && q.x === x && q.y === y);   // fences join their neighbours
    (S.yard || []).forEach((y, i) => { if (y.map !== map.id) return; W.place('yard' + i, y.kind, y.x + 0.5, y.y + 0.5, y.kind === 'yard_fence' ? { nb: [fence(y.x, y.y - 1), fence(y.x + 1, y.y), fence(y.x, y.y + 1), fence(y.x - 1, y.y)], rot: 0 } : { rot: 0 }); }); }
  drawMachines();
  S.panels.forEach((p, i) => { if (p.map === map.id) W.place('charger' + i, 'charger', p.x + 0.5, p.y + 0.5, { procKind: 'charge_lights', slots: p.slots }); });
  S.fruitTrees.forEach((t, i) => {
    if (t.map !== map.id) return; const st = sim.treeStage(S, t);
    const o = W.place('ftree' + i, st === 0 ? 'sapling' : st === 1 ? 'fruit_tree_young' : 'fruit_tree', t.x + 0.5, t.y + 0.5, { model: st === 0 ? 'sapling' : 'fruit_tree_' + t.kind + (st === 2 && sim.fruitReady(S, t) ? '' : '_bare'), stage: st, tree: t.kind, fruit: sim.fruitReady(S, t), rot: i * 1.3 });
    if (st === 2 && sim.fruitReady(S, t)) o.add(ripeFruit(FRUIT_TINT[t.kind] || 0xd04030, 3.2, 1.2, i));   // ripe: big fruit and a marker over the tree (2026-12-13)
  });
}
function drawMachines() { (S.machines || []).forEach((m, i) => { if (m.map === map.id) W.place('machine' + i, m.kind, m.x + 0.5, m.y + 0.5, { ready: !!(m.out && m.n), busy: !!m.item, rot: 0 }); }); }
const BOT_LOOK = [{ color: 0xf2efe6, trim: 0x5fb3b0 }, { color: 0xfde6c8, trim: 0xe07a5f }, { color: 0xe3ecf7, trim: 0x7a8fd8 }];
// Neat parking bay by the Solar Yard / battery chargers (estate: two 5-bot rows along the south apron of map.solarYard; classic: beside placed chargers or porch)
function botParkSpot(i) {
  if (map && map.solarYard) {
    const [sx, sy, sw, sh] = map.solarYard;
    return [sx + 0.3 + (i % 5) * 1.25, sy + sh + 0.45 + Math.floor(i / 5) * 1.05];
  }
  const panels = (S.panels || []).filter((p) => p.map === 'farm');
  if (panels.length) {
    const p = panels[i % panels.length], off = Math.floor(i / panels.length);
    return [p.x + 0.5 + (off ? (off % 2 ? 0.8 : -0.8) : 0), p.y + 1.25 + Math.floor(off / 2) * 0.95];
  }
  return [10.2 + (i % 5) * 1.15, 7.2 + Math.floor(i / 5) * 1.05];
}
const botIsParked = (r) => r.job === 'rest' || r.charge <= 0 || (S.cal && S.cal.minute >= 1080);
const botHome = (r, i) => (botIsParked(r) ? botParkSpot(i) : r.job === 'animals' ? [map && map.solarYard ? 48 + (i % 5) * 1.4 : 16 + i * 0.9, map && map.solarYard ? 12.2 : 7.6] : [5 + (i % 8) * 4.4 + (i >= 8 ? 2.2 : 0) + Math.random() * 3, 12 + Math.random() * 14]);
function spawnBots() {
  bots = []; if (!map || map.id !== 'farm') return;
  (S.robots || []).forEach((r, i) => {
    const [x, y] = botHome(r, i), o = W.place('bot' + i, 'farm_bot', x, y, BOT_LOOK[i % 3]);
    if (botIsParked(r)) o.rotation.y = 0;
    bots.push({ i, o, tx: x, ty: y, wait: Math.random() * 2, talk: 0, leg: 0 });
  });
}
// The battery keeper's round: to a solar charger (or the house) for a charged battery, then out to whichever unit is
// lowest, carrying it on its head, and back. It goes nowhere when it is flat itself.
function batteryCell(b) {
  if (!b.cell) { const c = new THREE.Group(), m = (w, h, d, col, y, glow) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, emissive: glow ? col : 0, emissiveIntensity: glow ? 0.6 : 0 })); q.position.y = y; c.add(q); return q; }; m(0.34, 0.4, 0.24, 0xe8ecef, 0); m(0.28, 0.3, 0.245, 0x5fd08a, -0.02, true); m(0.12, 0.07, 0.1, 0x9fb0bf, 0.235); c.position.y = 1.05; c.rotation.z = 0.12; b.o.add(c); b.cell = c; }
  return b.cell;
}
function keeperTarget(b) {
  const panels = (S.panels || []).filter((p) => p.map === 'farm'), others = bots.filter((o) => o !== b && S.robots[o.i]);
  b.leg = (b.leg + 1) % 2;
  if (b.leg === 0 || !others.length) { const p = panels[(b.i + Math.floor(W.t / 20)) % Math.max(1, panels.length)]; return p ? [p.x + 0.5, p.y + 1.3] : botParkSpot(b.i); }
  const low = others.slice().sort((x, y) => S.robots[x.i].charge - S.robots[y.i].charge)[Math.floor(Math.random() * Math.min(2, others.length))];
  return [low.o.position.x + 0.7, low.o.position.z + 0.2];
}
function botsTick(dt) {
  for (const b of bots) {
    const r = S.robots[b.i]; if (!r) continue; b.wait -= dt;
    if (b.talk > 0) { b.talk -= dt; continue; }
    const parked = botIsParked(r);
    const keeper = !parked && r.job === 'batteries' && r.charge > 0; if (keeper || b.cell) batteryCell(b).visible = keeper && b.leg === 1;
    if (parked) {
      [b.tx, b.ty] = botParkSpot(b.i);
    } else if (b.wait <= 0) {
      if (keeper) { [b.tx, b.ty] = keeperTarget(b); b.wait = 5 + Math.random() * 3; }
      else { const [x, y] = botHome(r, b.i); b.tx = x + (Math.random() - 0.5) * 3; b.ty = y + (Math.random() - 0.5) * 2; b.wait = 2.5 + Math.random() * 5; }
    }
    const dx = b.tx - b.o.position.x, dy = b.ty - b.o.position.z, d = Math.hypot(dx, dy);
    const sp = r.charge > 0 ? (keeper ? 1.5 : parked ? 1.2 : 0.9) : 0;
    if (d > 0.1 && sp) { b.o.position.x += dx / d * dt * sp; b.o.position.z += dy / d * dt * sp; b.o.rotation.y = Math.atan2(dx, dy); }
    else if (parked && d <= 0.1) { b.o.rotation.y += (0 - b.o.rotation.y) * Math.min(1, dt * 6); }
    b.o.position.y = sp && d > 0.1 ? Math.abs(Math.sin(performance.now() / 120 + b.i)) * 0.04 : 0;
  }
}
// ---------------------------------------------------------------- the farm cat (2026-11-22, sim.petOf)
// Where she is: asleep in her bed by the hearth at night (on Sato's bed late on, once she loves her); on the porch on
// fine days from ten till five; otherwise pottering round the farmhouse. She wanders a little round that spot.
let cat = null, catCheck = 0;
const catAt = () => allMaps().house.catAt || { bed: [3.5, 1.5], onBed: [1.5, 1.2], roam: [5.5, 4.5, 3] };   // the farmhouse's or the villa's (maps.villaRooms)
function catPlan() {
  const p = sim.petOf(S); if (!p) return null; const m = S.cal.minute;
  if (m >= 1260 || m < 390) return p.love >= 60 && (m >= 1320 || m < 390) ? { map: 'house', x: catAt().onBed[0], y: catAt().onBed[1], sleep: true, up: 0.55 } : { map: 'house', x: catAt().bed[0], y: catAt().bed[1], sleep: true, up: 0.08 };
  if (m >= 600 && m < 1020 && S.weather === 'sun' && S.cal.season !== 3) return { map: 'farm', x: 7.5, y: 8.7, r: 2.2 };
  { const [x, y, r] = catAt().roam; return { map: 'house', x, y, r }; }
}
function spawnCat() {
  if (cat) W.unplace('petcat'); cat = null; catCheck = 4; const s = map && catPlan(); if (!s || s.map !== map.id) return;
  cat = { o: W.place('petcat', s.sleep ? 'cat_sleep' : 'cat', s.x, s.y), x: s.x, y: s.y, tx: s.x, ty: s.y, wait: 1 + Math.random() * 3, plan: s, purr: 0 };
  cat.o.position.y = s.up || 0;
}
function catTick(dt) {
  catCheck -= dt; if (catCheck <= 0) { catCheck = 4; const s = map && catPlan(), c = cat && cat.plan, here = s && s.map === map.id; if (!!here !== !!c || (here && (!!s.sleep !== !!c.sleep || s.x !== c.x))) spawnCat(); }
  if (!cat) return; const o = cat.o; cat.purr -= dt;
  if (cat.plan.sleep) { o.rotation.y = 0.7; o.scale.set(1.05, 0.8 * (1 + Math.sin(performance.now() / 700) * 0.025), 1.05); return; }   // hunkered down, breathing slowly
  cat.wait -= dt;
  if (cat.wait <= 0) { const a = Math.random() * Math.PI * 2, d = Math.random() * cat.plan.r, toMe = Math.random() < 0.3 && Math.hypot(me.x - cat.x, me.y - cat.y) < 6, nx = toMe ? me.x + Math.cos(a) * 0.8 : cat.plan.x + Math.cos(a) * d, ny = toMe ? me.y + Math.sin(a) * 0.8 : cat.plan.y + Math.sin(a) * d; if (canStand(nx, ny)) { cat.tx = nx; cat.ty = ny; } cat.wait = 3 + Math.random() * 6; }   // now and then she comes over to Sato
  if (cat.purr > 0) { o.rotation.y = Math.atan2(me.x - cat.x, me.y - cat.y); o.position.y = Math.abs(Math.sin(performance.now() / 160)) * 0.02; return; }
  const dx = cat.tx - cat.x, dy = cat.ty - cat.y, d = Math.hypot(dx, dy);
  if (d > 0.08) { const st = Math.min(d, dt * 1.1), nx = cat.x + dx / d * st, ny = cat.y + dy / d * st; if (canStand(nx, ny)) { cat.x = nx; cat.y = ny; } else { cat.tx = cat.x; cat.ty = cat.y; } o.position.x = cat.x; o.position.z = cat.y; o.rotation.y = Math.atan2(dx, dy); o.position.y = Math.abs(Math.sin(performance.now() / 110)) * 0.03; }
  else o.position.y = 0;
}
function catProbe() {
  if (!cat) return null; const cx = cat.x - me.x, cy = cat.y - me.y, cd = Math.hypot(cx, cy), [fx, fy] = DIRV[me.dir];
  if (cd > 1.3 || (cx * fx + cy * fy) / (cd || 1) < 0.35) return null;
  { const [tx, ty] = target(), tp = propAt(tx, ty); if (tp && tp.act && (tp.act === 'bed' || !(Math.floor(cat.x) === tx && Math.floor(cat.y) === ty))) return null; }   // a bed, the TV, the kitchen win over her   // only when Sato faces her, so she never steals E from the kitchen
  const p = sim.petOf(S), held = sim.selected(S), nm = p.name || 'the kitten';
  if (held && ITEMS[held.id].kind === 'fish' && p.fedDay !== sim.absDay(S)) return { label: `Give ${nm} the ${ITEMS[held.id].name.toLowerCase()}`, run: () => { const r = sim.feedCat(S, held.id); ui.toast(r.msg, 3600); if (r.ok) { sfx('good'); cat.purr = 2.5; floatText(cat.x, cat.y, '♥'); } refreshHud(); } };
  return { label: cat.plan.sleep ? `Stroke ${nm} (asleep)` : `Pet ${nm}`, run: async () => {
    if (!p.name) { mode = 'talk'; const i = await ui.choose('The kitten looks up at you, waiting. What will you call her?', sim.PET_NAMES); mode = 'play'; if (!(i >= 0)) return; ui.toast(sim.nameCat(S, sim.PET_NAMES[i]).msg, 3600); }
    const r = sim.petCat(S); ui.toast(r.msg, 3200); if (cat) cat.purr = 2.5; if (r.ok && !r.again && cat) { sfx('good'); floatText(cat.x, cat.y + 0.2, r.up ? '♥♥' : '♥'); } refreshHud(); } };
}
function nearestBot(maxD) { let best = null, bd = maxD; for (const b of bots) { const d = Math.hypot(b.o.position.x - me.x, b.o.position.z - me.y); if (d < bd) { bd = d; best = b; } } return best; }
async function talkBot(b) {
  const r = S.robots[b.i]; if (!r) return; mode = 'talk'; b.talk = 6;
  b.o.rotation.y = Math.atan2(me.x - b.o.position.x, me.y - b.o.position.z); me.face(b.o.position.x, b.o.position.z);
  const mood = sim.robotMood(S, b.i); bubble(b.o, mood); sfx('pick');
  const jobs = Object.keys(ROBOT_JOBS), opts = jobs.map((j) => `${r.job === j ? '✓ ' : ''}Job: ${ROBOT_JOBS[j]}`);
  if (sim.countItem(S, 'battery_full')) opts.push('Give a charged battery'); opts.push('Rename', 'Leave');
  const i = await ui.choose(`${r.name} · Field-unit, skill ${sim.robotLevel(r)} · battery ${r.charge}% · “${mood}”`, opts);
  if (i < jobs.length) { const q = sim.setRobotJob(S, b.i, jobs[i]); ui.toast(q.msg); bubble(b.o, jobs[i] === 'rest' ? 'Zzz… thank you!' : `${ROBOT_JOBS[jobs[i]]}! Beep beep!`); b.wait = 0; }
  else if (opts[i] === 'Give a charged battery') { const q = sim.chargeRobot(S, b.i); ui.toast(q.msg); if (q.ok) { sfx('good'); bubble(b.o, 'Bzzt! ♥'); } }
  else if (opts[i] === 'Rename') { const n = prompt(`A new name for ${r.name}:`, r.name); if (n != null) { const q = sim.renameRobot(S, b.i, n); ui.toast(q.msg); if (q.ok) bubble(b.o, `I am ${S.robots[b.i].name}!`); } }
  mode = 'play'; refreshHud();
}
// What grows, stands or waits on the tile Sato faces (outdoors): chest, charger, fruit tree.
function placedProbe(tx, ty) {
  if (map.ruins || (map.indoor && !MACHINE_ROOMS.includes(map.id))) return null;
  const mi = sim.machineAt(S, map.id, tx, ty); if (mi >= 0) return { label: sim.machineLabel(S, mi), run: () => { const r = sim.useMachine(S, mi); ui.toast(r.msg); if (r.ok) { sfx(r.gained && r.gained.length ? 'pick' : 'drop'); ui.gainedToast(r.gained); drawPlaced(); } refreshHud(); } };
  if (map.indoor) return null;
  const ci = sim.chestAt(S, map.id, tx, ty); if (ci >= 0) return { label: 'Open the field chest', run: () => ui.boxWindow(S, 'chest:' + ci, refreshHud, 'Field chest') };
  const pi = sim.panelAt(S, map.id, tx, ty);
  if (pi >= 0) { const sl = S.panels[pi].slots, full = sl.filter((x) => x === 'battery_full').length, emp = sl.filter((x) => x === 'battery').length; return { label: full ? 'Take the charged batteries' : sim.countItem(S, 'battery') && emp + full < 2 ? 'Put an empty battery in the charger' : `Solar charger (${emp ? emp + ' charging' : 'empty'})`, run: () => { const r = sim.useCharger(S, pi); ui.toast(r.msg); if (r.ok) sfx('drop'); drawPlaced(); refreshHud(); } }; }
  const fi = sim.fruitTreeAt(S, map.id, tx, ty);
  if (fi >= 0) {
    const t = S.fruitTrees[fi], def = FRUIT_TREES[t.kind], st = sim.treeStage(S, t);
    if (sim.fruitReady(S, t)) return { label: `Pick the ${ITEMS[def.fruit].name.toLowerCase()}`, run: () => { const r = sim.pickFruit(S, fi); if (r.ok) { sfx('pick'); pickedToast(r); drawPlaced(); } else ui.toast(r.msg); refreshHud(); } };
    return { label: `Look at the ${st === 2 ? def.name.toLowerCase() : 'young ' + def.name.toLowerCase()}`, run: () => ui.toast(st < 2 ? `A young ${def.name.toLowerCase()}, ${TREE_DAYS - sim.treeAge(S, t)} days from bearing fruit.` : sim.pickFruit(S, fi).msg || 'A fine tree.') };
  }
  return null;
}
function pickedToast(r) { for (const g of r.gained || []) ui.toast(`+${g.n} ${ITEMS[g.id].name}${r.basket ? `  → basket (${sim.basketTotal(S)}/${sim.BASKET_CAP})` : ''}`); if (r.msg && !r.basket && /basket/.test(r.msg)) ui.toast(r.msg); }
// Free ground to set something down on: outdoors, not the field, not a doorway, nothing there.
function groundWhy(tx, ty, kinds, kind) {
  if (map.indoor && sim.INDOOR_MACHINES.includes(kind)) { const why = machineSpotWhy(map, tx, ty); if (why) return why; if (placedHere().some((o) => Math.hypot(o.x - tx, o.y - ty) < 1) || dynSolid(tx, ty)) return 'Something is in the way.'; if (Math.floor(me.x) === tx && Math.floor(me.y) === ty) return 'Step back a little first.'; return null; }   // the barn and the fold
  if (map.indoor || map.ruins) return sim.INDOOR_MACHINES.includes(kind) ? 'Indoors, it goes in the barn or the fold.' : 'Set it down outdoors.';
  if (fieldAt(tx, ty) || pastureAt(tx, ty)) return 'Not on the field. Find a patch of grass.';
  const inYard = (r) => !!r && tx >= r[0] && tx < r[0] + r[2] && ty >= r[1] && ty < r[1] + r[3];   // the estate's paved machine yard and solar yard take machines and chargers
  if (!kinds.includes(map.at(tx, ty)) && !((inYard(map.machineYard) || inYard(map.solarYard)) && kinds.length > 1)) return kinds.length === 1 ? 'Saplings need open grass.' : 'There is no room there.';
  if (map.props.some((p) => p.when && tx >= Math.floor(p.x) && tx < Math.floor(p.x) + p.w && ty >= Math.floor(p.y) && ty < Math.floor(p.y) + p.d)) return 'That spot is kept for something Ruess may build.';
  if (map.solid(tx, ty) || dynSolid(tx, ty) || propAt(tx, ty) || map.postNear(tx + 0.5, ty + 0.5, 0.45) || placedHere().some((o) => Math.hypot(o.x - tx, o.y - ty) < 1)) return 'Something is in the way.';
  if (map.doors.some((d) => Math.abs(d.x - tx) <= 1 && Math.abs(d.y - ty) <= 1) || map.exits.some((e) => tx >= e.x0 - 1 && tx <= e.x1 + 1 && ty >= e.y0 - 1 && ty <= e.y1 + 1)) return 'Keep the way clear.';
  if (map.id === 'hill' && FORAGE_SPOTS.some(([x, y]) => x === tx && y === ty)) return 'Something wild grows there.';
  if (Math.floor(me.x) === tx && Math.floor(me.y) === ty) return 'Step back a little first.';
  return null;
}
function setDown(it, tx, ty) {
  const sap = it.kind === 'sapling', why = groundWhy(tx, ty, sap ? ['g'] : ['g', 'p', 's', 'd', 'o'], it.id);
  if (why) return ui.toast(why);
  const r = sap ? sim.plantTree(S, map.id, tx, ty) : sim.placeItem(S, map.id, tx, ty);
  ui.toast(r.msg); if (r.ok) { sfx('drop'); W.puff(tx + 0.5, ty + 0.5, sap ? 0x8a6a45 : 0xc9c2b0, 8, 0.2); drawPlaced(); }
  refreshHud();
}
// Moving placed things (2026-12-06): X (or Move) on a chest, charger, machine, yard piece or fruit tree lifts it; it
// floats over the tile Sato faces; X again sets it down there, contents and all (sim.movePlaced). Esc or leaving puts it back.
let carry = null;
// B (touch: Board): step on or off the hover-board (owner 2026-12-21).
let riding = false;
function toggleBoard() {
  if (mode !== 'play' || busy || !me || ui.talking() || ui.windowOpen()) return;
  if (!riding) { const why = sim.boardWhy(S, map); if (why) return sim.hasBoard(S) ? ui.toast(why, 2200) : null; }
  riding = !riding; me.setBoard(riding); sfx(riding ? 'zap' : 'drop'); W.puff(me.x, me.y, 0x5ff0e0, 6, 0.1); refreshHud();
}
function moveKey() {
  if (busy || mode !== 'play' || ui.talking() || ui.windowOpen() || !map || map.ruins || (map.indoor && !MACHINE_ROOMS.includes(map.id))) return;
  const [tx, ty] = target();
  if (!carry) {
    const bp = map.id === 'farm' && map.props.find((q) => q.act === 'bin' && q.x === tx && q.y === ty);
    if (bp) { carry = { x: tx, y: ty, bin: true, name: 'shipping bin' }; sfx('drop'); return ui.toast('You heave the shipping bin up. Face a free spot and press X (Move) to set it down. Maris will find it. Esc puts it back.', 4600); }
    const p = sim.placedAt(S, map.id, tx, ty); if (!p) return ui.toast('Face something you set down (a chest, charger, machine, fence, planter or tree) or the shipping bin, and press X to move it.');
    const mk = /^machine(\d+)$/.exec(p.key); if (map.indoor && !mk) return ui.toast('Only machines are set down indoors.');
    carry = { x: tx, y: ty, key: p.key, name: p.name, tree: p.tree, kind: mk ? S.machines[+mk[1]].kind : null }; sfx('drop');
    return ui.toast(`You lift the ${p.name}. Face a free spot and press X (Move) to set it down. Esc puts it back.`, 4200);
  }
  if (tx === carry.x && ty === carry.y) return dropCarry('You put it back where it was.');
  const why = groundWhy(tx, ty, carry.tree ? ['g'] : ['g', 'p', 's', 'd', 'o'], carry.kind); if (why) return ui.toast(why);
  if (carry.bin) { carry = null; S.flags.binAt = [tx, ty]; placeBin(map, S.flags.binAt); sfx('drop'); save(); ui.toast('The shipping bin has a new spot. Collection at five, as ever.'); return go({ map: 'farm', x: me.x, y: me.y, dir: me.dir }, { quick: true }); }
  const r = sim.movePlaced(S, map.id, carry.x, carry.y, tx, ty); carry = null; ui.toast(r.msg);
  if (r.ok) { sfx('drop'); W.puff(tx + 0.5, ty + 0.5, 0xc9c2b0, 8, 0.2); save(); }
  drawPlaced();
}
function dropCarry(msg) { if (!carry) return false; carry = null; drawPlaced(); if (msg) ui.toast(msg); return true; }
function carryTick() {
  if (!carry || !W || carry.bin) return; const o = W.tileObjs.get(carry.key); if (!o) { carry = null; return; }
  const [tx, ty] = target(); o.position.x += (tx + 0.5 - o.position.x) * 0.3; o.position.z += (ty + 0.5 - o.position.z) * 0.3; o.position.y = 0.3 + Math.sin(performance.now() / 200) * 0.04;
}
async function soakOnsen() {
  if (!sim.onsenOpen(S)) return ui.toast('The onsen takes its last bathers at eleven.');
  const free = sim.satoBirthday(S);
  mode = 'talk'; const i = await ui.choose(`The Terrace Onsen · ${free ? 'free today (happy birthday!)' : sim.ONSEN_PRICE + ' cr'}`, ['Soak for an hour', 'Not now']); mode = 'play';
  if (i !== 0) return;
  const r = sim.soak(S); if (!r.ok) return ui.toast(r.msg);
  busy = true; await ui.fade(true, 600); W.setTime(S.cal.minute, S.weather, map); placeNpcs(true); await new Promise((q) => setTimeout(q, 350)); await ui.fade(false, 600); busy = false;
  sfx('good'); floatText(me.x, me.y, '♨'); ui.toast(r.msg, 4200); refreshHud();
}
const spotXY = (spot) => (spot === sim.STAR_SPOT ? STAR_SPOT_XY : FORAGE_SPOTS[spot] || [0, 0]);
const forageBob = [];   // hill forage that bobs and glows (2026-11-22: easier to spot among the flowers)
function drawForage() { forageBob.length = 0; for (let i = 0; i < FORAGE_SPOTS.length; i++) W.unplace('forage' + i); W.unplace('forage' + sim.STAR_SPOT); for (const f of S.forage || []) { const [x, y] = spotXY(f.spot); if (f.id === 'star_plum') { W.place('forage' + f.spot, 'starglow', x + 0.5, y + 0.5); continue; } const p = art.pic('icons/' + f.id); if (p) { const g = W.place('forage' + f.spot, null, x + 0.5, y + 0.5), rare = ITEMS[f.id].sell >= 300; g.add(W.proc('forage_glow', { gold: rare })); const bb = W.billboard(p, rare ? 0.95 : 0.8, {}); bb.position.y = 0.12; g.add(bb); g.userData.bob = { bb, t: f.spot * 1.7 }; forageBob.push(g); } else W.place('forage' + f.spot, null, x + 0.5, y + 0.5, { procKind: 'forage', color: FORAGE_COLOR[f.id] }); } }


// ---------------------------------------------------------------- star-plums, the lift, the Main deck, the towers (2026-11-18)
async function plumGift(src) {
  const r = sim.grantPlum(S, src, { storage: true }); if (!r.ok) return;
  const lines = story.STAR_PLUM[src]; if (Array.isArray(lines)) { mode = 'talk'; await ui.say(lines); mode = 'play'; }
  sfx('good'); ui.celebrate(`★ A star-plum! ${sim.countItem(S, 'star_plum') ? 'It is in your rucksack.' : 'It went to the storage box at home.'} Eat it to raise your max stamina for good.`); refreshHud();
}
// The spoke lift has three stops: Willowfall (the Lantern Ring), Eden Central (the Main deck) and the Lower deck.
const LIFT_STOPS = { village: { name: 'Willowfall', deck: 'the Lantern Ring', to: { map: 'village', x: 56.5, y: 13.7, dir: 0 }, n: 0 }, central: { name: 'Eden Central', deck: 'the Main deck', to: { map: 'central', x: 34.5, y: 50.5, dir: 1 }, n: 1 }, lower: { name: 'the Lower deck', deck: 'the Undercroft', to: { map: 'lower', x: 27.5, y: 37.6, dir: 1 }, n: 2 } };
async function rideLift(from) {
  const here = LIFT_STOPS[from] || LIFT_STOPS.village, stops = Object.entries(LIFT_STOPS).filter(([k]) => k !== from);
  const opts = stops.map(([, s]) => `${s.n > here.n ? 'Down' : 'Up'} to ${s.name} (${Math.abs(s.n - here.n) * 15 + 5} min)`); opts.push('Not now');
  mode = 'talk'; const i = await ui.choose(`The spoke lift · ${here.name}, ${here.deck}`, opts); mode = 'play';
  if (i >= stops.length) return;
  const [to, s] = stops[i]; sfx('door'); sim.tick(S, Math.abs(s.n - here.n) * 15 + 5);
  const first = to === 'lower' && !S.flags.ld_visited;
  if (first) { sim.setFlag(S, 'ld_visited'); busy = true; await ui.fade(true, 500); busy = false; mode = 'talk'; await ui.say(story.LOWER.arrive.map((t) => ({ who: 'narrator', text: t }))); mode = 'play'; }
  await go(s.to);
  ui.toast(to === 'lower' ? (first ? 'The lift landing. The restoration terminal is the green screen just north-east of the lift, beside a sign: face it and press E to fund projects. Venn stands at his bench further east.' : story.LOWER.down) : from === 'lower' ? story.LOWER.up : to === 'central' ? story.CENTRAL.down : story.CENTRAL.up, 4200);
}
// The villa's lift (2026-12-11, sim HOME_LEVELS stage 5): B2 plant room and spa, B1 cellar, 1 living floor, 2 bedroom suite,
// 3 sky room and deck (maps.villaFloors). A floor not built yet says who builds it. Arrival is just above that floor's lift.
let liftCool = 0;
async function villaLift() {
  if (!S.flags.home_5 || mode !== 'play') return;
  const F = villaFloors(S.flags).reverse(), here = F.findIndex((f) => f.map === map.id), all = allMaps();   // the panel reads top floor first, like the building
  const opts = F.map((f, i) => `${/^B/.test(f.key) ? f.key : 'Level ' + f.key} · ${f.name}${i === here ? '  ● you are here' : f.open ? '' : '  (' + f.bare.split(':')[0] + ')'}`); opts.push('Step out');
  mode = 'talk'; const i = await ui.choose('The villa lift', opts); mode = 'play'; liftCool = performance.now() + 900;
  const out = () => { const [ax, ay] = liftLanding(map, S.flags); me.x = ax + 0.5; me.y = ay + 0.5; me.dir = 0; };
  if (!(i >= 0) || i >= F.length || i === here) return out();
  const f = F[i]; if (!f.open) { out(); return ui.toast(`Level ${f.key} is ${f.bare}.`, 4200); }
  sfx('door'); fitHome(S.flags); const [ax, ay] = liftLanding(all[f.map], S.flags);
  await go({ map: f.map, x: ax + 0.5, y: ay + 0.5, dir: 0 }); liftCool = performance.now() + 900;
  ui.toast(`Eden villa · ${/^B/.test(f.key) ? f.key : 'level ' + f.key} · ${f.name}.`);
}
// ---------------------------------------------------------------- the Undercroft (2026-11-19): projects, pumps, beds, logs, pupils
async function restoreTerminal() {
  mode = 'talk'; await ui.say([{ who: 'narrator', text: story.LOWER.terminal }]); mode = 'play';
  ui.projectWindow(S, (r) => { if (r && r.ok) { sfx('good'); ui.toast(story.LOWER.funded, 3600); } refreshHud(); });
}
async function readLog(p) {
  const r = sim.recoverLog(S, p.log); if (!r.ok) return ui.toast(r.msg);
  const L = story.LOGS[p.log]; mode = 'talk';
  await ui.say([{ who: 'narrator', text: r.again ? `${L.author}: “${L.title}”. ${r.msg}` : `${L.author}: “${L.title}”.` }, ...(r.again ? [] : [{ who: 'narrator', text: L.text }])]); mode = 'play';
  if (r.first) { sfx('good'); ui.toast(`${r.msg} (${sim.logsFound(S).length}/${sim.LOWER_LOG_COUNT || 11} logs)`, 3600); } refreshHud();
}
async function mothPage() {
  const r = sim.diaryPage(S); if (!r.ok || !r.first) return;
  const L = story.LOGS[r.id]; mode = 'talk';
  await ui.say([{ who: 'moth', text: r.id === 'moth_sun' ? 'This one is mine. I did it for you. You can keep it in your book.' : 'I found another page. In the crypt with the broken lid. You can have it. You look at them properly.' }, { who: 'narrator', text: `${L.author}: “${L.title}”.` }, { who: 'narrator', text: L.text }]); mode = 'play';
  sfx('good'); ui.toast('A diary page. Logged in your journal (P).', 3200);
}
// ---- release 2: the Works press, the vent bath, the reactor console and the round door
async function worksPress() {
  if (!S.flags.ld_works) return ui.toast(story.LOWER.worksShut, 3600);
  if (!S.flags.works_seen) { sim.setFlag(S, 'works_seen'); mode = 'talk'; await ui.say([{ who: 'narrator', text: story.LOWER.works }]); mode = 'play'; }
  await ui.shop(S, 'works', 'venn', refreshHud); refreshHud();
}
async function recycleBin() {
  if (!S.flags.ld_works) return ui.toast(story.LOWER.worksShut, 3600);
  const R = sim.recycleList(S); mode = 'talk'; const i = await ui.choose('The Works recycling bin · Venn pays better than the shipping bin', [...R.map((r) => `${r.label}${r.can ? '' : ` (${r.why})`}`), 'Not now']); mode = 'play';
  if (i < 0 || i >= R.length) return;
  const r = sim.recycle(S, R[i].id); ui.toast(r.msg, 3200); if (r.ok) sfx('drop'); refreshHud();
}
async function ventBath() {
  if (!S.flags.ld_vents) return ui.toast(story.LOWER.ventsShut, 3600);
  const free = !!S.flags.ld_reactor || sim.satoBirthday(S);
  mode = 'talk'; const i = await ui.choose(`The Thermal Vents · ${free ? 'free' : sim.VENT_PRICE + ' cr'}`, ['Soak for an hour', 'Not now']); mode = 'play';
  if (i !== 0) return;
  const r = sim.ventSoak(S); if (!r.ok) return ui.toast(r.msg);
  busy = true; await ui.fade(true, 600); W.setTime(S.cal.minute, S.weather, map); placeNpcs(true); await new Promise((q) => setTimeout(q, 350)); await ui.fade(false, 600); busy = false;
  sfx('good'); floatText(me.x, me.y, '♨'); ui.toast(r.msg, 4200); refreshHud();
}
async function reactorConsole() {
  if (!S.flags.ld_vents) return ui.toast(story.LOWER.reactorShut, 3600);
  const k = sim.reactorDone(S), st = sim.REACTOR_STEPS[k];
  if (!st) { mode = 'talk'; await ui.say([{ who: 'narrator', text: story.LOWER.reactorDone }]); mode = 'play'; return; }
  const why = sim.reactorWhy(S), needs = st.req.map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(', ');
  mode = 'talk'; const i = await ui.choose(`Reactor console · job ${k + 1} of ${sim.REACTOR_STEPS.length}: ${st.name}. ${st.desc} Needs ${needs}.${why ? ' (' + why + ')' : ''}`, why ? ['Step back'] : ['Do the job', 'Not now']); mode = 'play';
  if (why || i !== 0) return;
  const r = sim.reactorStep(S); if (!r.ok) return ui.toast(r.msg);
  mode = 'talk'; await ui.say(story.REACTOR[r.step] || []);
  if (r.log) { const L = story.LOGS[r.log]; await ui.say([{ who: 'narrator', text: `${L.author}: “${L.title}”.` }, { who: 'narrator', text: L.text }]); }
  mode = 'play'; sfx('good'); if (r.last) ui.celebrate('The old reactor is safe. The vent bath is free from now on, and the catacomb beds grow twice as fast.'); else ui.toast(r.msg, 3600);
  await refreshLower(); refreshHud();
}
// The Hub Cup: five throws. A ball sweeps the bar; press Space, E or click as it crosses the hoop (sim.hubCupThrow scores it).
function hubCupThrows() {
  return new Promise((res) => {
    const el = document.createElement('div'), out = [], pts = [];
    el.innerHTML = `<div style="background:#1b2430;color:#f2eee4;border:2px solid #d9a520;border-radius:14px;padding:18px 22px;width:min(440px,92vw);font:15px/1.4 system-ui,sans-serif;text-align:center"><b style="font-size:18px">The Hub Cup · Zero-G Arena</b><p style="margin:6px 0 12px">Let go as the ball crosses the hoop. Space, E or a tap. Throw <span data-n>1</span> of ${sim.HUB_CUP.throws}.</p><div style="position:relative;height:34px;border-radius:17px;background:#2b3a4a;overflow:hidden"><i style="position:absolute;left:22%;width:56%;top:0;bottom:0;background:#3a5a4a"></i><i style="position:absolute;left:35%;width:30%;top:0;bottom:0;background:#4f8a5a"></i><i style="position:absolute;left:44%;width:12%;top:0;bottom:0;background:#7dffb0"></i><i data-ball style="position:absolute;top:5px;width:24px;height:24px;margin-left:-12px;border-radius:50%;background:#ffd36a;box-shadow:0 0 10px #ffd36a"></i></div><p data-log style="min-height:22px;margin:12px 0 0">&nbsp;</p></div>`;
    Object.assign(el.style, { position: 'fixed', inset: '0', display: 'grid', placeItems: 'center', background: 'rgba(8,12,20,.55)', zIndex: 80 });
    document.body.appendChild(el);
    const ball = el.querySelector('[data-ball]'), log = el.querySelector('[data-log]'), num = el.querySelector('[data-n]');
    let t0 = performance.now(), wait = 0, raf = 0;
    const phase = (t) => { const x = (Math.max(0, t - t0) / 1000 * sim.hubCupSpeed(out.length)) % 2; return x < 1 ? x : 2 - x; };
    const draw = (t) => { ball.style.left = (wait ? out[out.length - 1] : phase(t)) * 100 + '%'; raf = requestAnimationFrame(draw); };
    const press = (e) => {
      if (e.type === 'keydown' && e.code !== 'Space' && e.key !== 'e' && e.key !== 'E' && e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation(); if (wait) return;
      const p = phase(performance.now()), n = sim.hubCupThrow(p); out.push(p); pts.push(n); sfx(n ? 'good' : 'drop');
      log.textContent = `${['Wide.', 'Off the rim: +1', 'In! +2', 'Clean through the hoop! +3'][n]}   ${pts.join(' · ')}`;
      wait = 1; setTimeout(() => { wait = 0; t0 = performance.now() + 250; num.textContent = Math.min(out.length + 1, sim.HUB_CUP.throws); if (out.length >= sim.HUB_CUP.throws) { cancelAnimationFrame(raf); window.removeEventListener('keydown', press, true); el.remove(); res(out); } }, 900);
    };
    window.addEventListener('keydown', press, true); el.addEventListener('pointerdown', press); raf = requestAnimationFrame(draw);
  });
}
async function hubCup(fromFestival) {
  if (!sim.hubCupDay(S)) return ui.toast(story.HUB_CUP_LINES.arenaShut, 3600);
  if (S.flags['hubcup_y' + S.cal.year]) return ui.toast(story.HUB_CUP_LINES.played, 3200);
  mode = 'talk'; if (!fromFestival) await ui.say([{ who: 'kestrel', text: 'Five throws. Let go as it crosses the hoop. Do not chase the ball.' }]);
  window.__hubcup = true; const phases = await hubCupThrows(); window.__hubcup = false;
  const r = sim.playHubCup(S, phases); if (!r.ok) { mode = 'play'; return ui.toast(r.msg); }
  const H = story.HUB_CUP_LINES, rows = r.rivals.map((x) => `${NPCS[x.id].short || NPCS[x.id].name} ${x.score}`).join(', ');
  await ui.say([{ who: 'narrator', text: `Your throws: ${r.throws.join(', ')}. ${r.score} points. ${rows}.` }, ...(r.place === 1 ? H.win : r.place <= 3 ? H.place : H.try), { who: 'narrator', text: r.msg }]);
  mode = 'play'; sfx('good'); if (r.place === 1) ui.celebrate(`🏆 You won the Hub Cup! ${r.prize} cr, and the cup itself.`); refreshHud();
}
async function vaultDoor() {
  if (S.flags.ld_vault) return ui.say([{ who: 'narrator', text: story.VAULT.after }]);
  const v = sim.vaultReady(S);
  if (!v.ok) {
    mode = 'talk'; await ui.say([{ who: 'narrator', text: story.LOWER.vault }, ...(v.key || v.power || v.drained || S.flags.ld_reactor ? [{ who: 'narrator', text: `${story.LOWER.vaultWait} ${v.key ? '✓' : '✗'} Venn's code · ${v.power ? '✓' : '✗'} a feed from the Works · ${v.drained ? '✓' : '✗'} the sill drained by the gallery pump.` }] : [])]); mode = 'play';
    if (!(S.lower && S.lower.logs && S.lower.logs.ninefold != null)) await readLog({ log: 'ninefold' });
    return;
  }
  busy = true; await ui.fade(true, 700); busy = false;
  const r = sim.openVault(S); if (!r.ok) { ui.fade(false, 300); return ui.toast(r.msg); }
  await refreshLower();
  const guests = [];   // Venn, Agnes and Marrow stand at the door with her for the opening
  [['venn', -1.4, -0.2], ['thorne', 1.4, -0.2], ['marrow', 2.6, 0.4]].forEach(([id, dx, dy]) => { if (W.actors.has(id)) return; const a = new Actor(W, id, lookOf(id), { tall: 1.5 }); a.x = me.x + dx; a.y = me.y + dy; a.dir = 1; W.actors.set(id, a); guests.push(id); });
  ui.fade(false, 700); mode = 'talk'; setMood({ festival: null });
  await ui.say(story.VAULT.open);
  for (const id of ['ninefold_report', 'the_roll', 'agnes_letter']) { const L = story.LOGS[id]; await ui.say([{ who: 'narrator', text: `${L.author}: “${L.title}”.` }, { who: 'narrator', text: L.text }]); }
  for (const id of guests) { const a = W.actors.get(id); if (a && !npcs.has(id)) { a.dispose(); W.actors.delete(id); } }
  mode = 'play'; sfx('good'); ui.celebrate('The vault is open. Every log is in your journal, and a slice of ring three is yours. Max stamina +10.'); refreshHud();
}
async function refreshLower() { if (map && map.under) { const at = { map: 'lower', x: me.x, y: me.y, dir: me.dir }; await go(at, { quick: true }); } }
// A cellar cask (sim.caskInfo): hold a cheese, honey or grape juice to put it in; E on a full one reads its age and draws it out.
function caskProbe(p) {
  const info = sim.caskInfo(S, p.cask); if (!info) return null;
  const held = sim.selected(S);
  if (info.empty) return held && sim.cellarGood(held.id) ? { label: `Put the ${ITEMS[held.id].name.toLowerCase()} in the cask`, run: () => { const r = sim.caskPut(S, p.cask, held.id); ui.toast(r.msg, 3600); if (r.ok) { sfx('drop'); W.puff(p.x + 0.5, p.y + 0.5, 0xc8a070, 6, 0.6); } refreshHud(); } }
    : { label: 'An empty oak cask', run: () => ui.toast('Hold a cheese, a goat cheese, a jar of honey, a grape juice or a noble wine-grape to lay it down in the cask.', 3600) };
  const wait = info.next ? ` · ${info.tier ? 'vintage' : 'aged'} in ${info.next} day${info.next > 1 ? 's' : ''}` : ' · vintage';
  return { label: `${info.name} (${info.days} day${info.days === 1 ? '' : 's'}${wait})`, run: async () => {
    if (info.tier < 2) { mode = 'talk'; const i = await ui.choose(`${info.name}, ${info.days} day${info.days === 1 ? '' : 's'} in the cask`, info.tier ? [`Draw out the ${info.name.toLowerCase()} now`, `Leave it to become vintage (${info.next} more day${info.next > 1 ? 's' : ''})`] : [`Leave it to age (${info.next} more day${info.next > 1 ? 's' : ''})`, 'Take it back out anyway']); mode = 'play'; if (i !== (info.tier ? 0 : 1)) return; }
    const r = sim.caskTake(S, p.cask); ui.toast(r.msg, 3600); if (r.ok) { sfx(r.tier ? 'good' : 'pick'); if (r.tier === 2) floatText(p.x + 0.5, p.y + 0.5, 'vintage!'); } refreshHud(); } };
}
function pumpProbe(p) {
  const id = p.pump, run = sim.lowerDone(S, id), rep = sim.PUMP_REPAIRS.find((q) => q.id === id);
  if (run) return { label: `${p.label}: running`, run: () => ui.toast(story.LOWER.pumpRunning) };
  if (!rep) return { label: `Look at ${p.label.toLowerCase()}`, run: () => ui.toast(story.LOWER.pumpBroken + ' (The Pump Halls project at the terminal restarts it.)', 4200) };
  return { label: `Fit ${rep.parts} pump parts to ${p.label.toLowerCase()} (you have ${sim.countItem(S, 'pump_part')})`, run: async () => { const r = sim.repairPump(S, id); ui.toast(r.msg, 4200); if (r.ok) { sfx('good'); W.shake = 0.15; await refreshLower(); } } };
}
function drawBeds() {
  for (let i = 0; i < sim.MUSHROOM_BEDS; i++) W.unplace('bed' + i);
  for (const b of (S.lower && S.lower.beds) || []) { const p = map.props.find((q) => q.bed === b.bed); if (!p) continue; const c = sim.MUSHROOM_CROPS[b.id]; W.place('bed' + b.bed, null, p.x + 1, p.y + 0.5, { procKind: 'shrooms', id: b.id, stage: Math.min(3, Math.floor(b.age / c.days * 3)) }); }
}
function bedProbe(p) {
  const k = sim.bedAt(S, p.bed), b = k >= 0 ? S.lower.beds[k] : null, s = sim.selected(S);
  if (!S.flags.ld_catacombs) return { label: 'A rotten growing bed', run: () => ui.toast(story.LOWER.bedRotten) };
  if (sim.bedRipe(b)) return { label: `Pick the ${ITEMS[b.id].name.toLowerCase()}${sim.basketHeld(S) ? ' into the basket' : ''}`, run: () => { const r = sim.harvestBed(S, p.bed); if (r.ok) { sfx('pick'); pickedToast(r); drawBeds(); if (r.spent) ui.toast('The bed is spent. Plant a new spore bag.', 2400); } else ui.toast(r.msg); refreshHud(); } };
  if (!b && s && s.id === 'spore_bag') return { label: 'Plant the spore bag in this bed', run: () => { const r = sim.plantBed(S, p.bed); ui.toast(r.msg); if (r.ok) { sfx('drop'); drawBeds(); } refreshHud(); } };
  if (!b) return { label: 'An empty catacomb bed', run: () => ui.toast(story.LOWER.bedEmpty + ' Spore bags: Venn\'s bench, or Seln\'s store.') };
  const c = sim.MUSHROOM_CROPS[b.id]; return { label: `Catacomb bed ${p.bed + 1}`, run: () => ui.toast(`${ITEMS[b.id].name}: ${Math.max(0, c.days - b.age)} more day(s). The dark does the watering.`) };
}
// The school's pupils on a school day, plus lively town kids and South Willowfall visitors.
let pupils = [];
const PUPIL_LOOK = [
  { skin: '#7a4a32', hair: '#1a1410', top: '#e07a5f', bottom: '#3d5a80', style: 'short' },
  { skin: '#f0c8a8', hair: '#c8a050', top: '#7ab8e0', bottom: '#4a4a5a', style: 'long' },
  { skin: '#e8c0a0', hair: '#6a3a20', top: '#9fd08a', bottom: '#5a4a3a', style: 'bob' },
  { skin: '#a06a4a', hair: '#2a1a14', top: '#f2c230', bottom: '#3a4a6a', style: 'bun' },
  { skin: '#d8a888', hair: '#3a2a20', top: '#c89cff', bottom: '#3a3a4a', style: 'short' },
  { skin: '#f2d0b4', hair: '#241c18', top: '#ff8fab', bottom: '#415a77', style: 'bob' },
  { skin: '#c68b59', hair: '#1e1612', top: '#52b788', bottom: '#3d405b', style: 'short' },
  { skin: '#f4d5b8', hair: '#b5651d', top: '#ffb703', bottom: '#2b2d42', style: 'long' },
  { skin: '#8d5524', hair: '#141010', top: '#4cc9f0', bottom: '#3a0ca3', style: 'bun' },
  { skin: '#e0b090', hair: '#4a2c2a', top: '#f77f00', bottom: '#33415c', style: 'short' },
];
const VISITOR_LOOK = [
  { skin: '#e8c2a0', hair: '#1c1816', top: '#2a9d8f', bottom: '#264653', style: 'bun' },
  { skin: '#c89268', hair: '#281e18', top: '#e76f51', bottom: '#3d405b', style: 'short' },
  { skin: '#f0ccb0', hair: '#4a3222', top: '#6d597a', bottom: '#355070', style: 'long' },
  { skin: '#8c5838', hair: '#181414', top: '#457b9d', bottom: '#1d3557', style: 'short' },
  { skin: '#d6a47e', hair: '#241a16', top: '#b56576', bottom: '#355070', style: 'bob' },
  { skin: '#ecc4a4', hair: '#7c5330', top: '#588157', bottom: '#344e41', style: 'short' },
  { skin: '#f2d2b8', hair: '#3a2a20', top: '#4a4e69', bottom: '#22223b', style: 'long' },
];
const TOWN_KIDS = [
  { name: 'Juno', map: 'village', tall: 1.06, look: 0, speed: 1.45, pts: [[45, 42], [50, 46], [43, 46]],
    lines: ['Juno: "Catch me if you can! The fountain mist makes tiny rainbows!"', 'Juno: "Are you taking the robot down to Earth today, Captain Sato?"'] },
  { name: 'Mina', map: 'village', tall: 1.02, look: 5, speed: 1.35, pts: [[49, 45], [44, 46], [47, 42]],
    lines: ['Mina: "Look! I counted seven frogs by the river this morning!"', 'Mina: "When I grow up I want a hover-board as fast as yours!"'] },
  { name: 'Leo', map: 'village', tall: 1.1, look: 6, speed: 1.5, pts: [[28, 17], [35, 19], [31, 15]],
    lines: ['Leo: "We are playing Space Ace! I get to be Rell in the red Lobster Kai!"', 'Leo: "Watch me jump over the chalk rocket!"'] },
  { name: 'Kimi', map: 'village', tall: 1.04, look: 8, speed: 1.4, pts: [[34, 15], [29, 18], [33, 19]],
    lines: ['Kimi: "Did you see the bakery buns? They smell like honey all the way to the square!"', 'Kimi: "Moth taught us how to whistle like a starling!"'] },
  { name: 'Sora', map: 'village', tall: 1.08, look: 7, speed: 1.3, pts: [[46, 24], [53, 24], [49, 25]],
    lines: ['Sora: "I am racing paper boats down the willow stream!"', 'Sora: "The big fish always jump when nobody has a rod!"'] },
  { name: 'Ade', map: 'south', tall: 1.08, look: 1, speed: 1.4, pts: [[26, 28], [36, 28], [31, 30]],
    lines: ['Ade: "Whoa, the Founding Tree is SO tall! You can see its leaves from the glass dome!"', 'Ade: "Every kid in Willowfall comes down to South Willowfall now!"'] },
  { name: 'Bea', map: 'south', tall: 1.03, look: 3, speed: 1.35, pts: [[35, 29], [28, 30], [32, 27]],
    lines: ['Bea: "We found a secret echo right under the Arboretum dome — try clapping!"', 'Bea: "My parents finally discovered South Willowfall today. They love the coffee terrace!"'] },
  { name: 'Rafa', map: 'south', tall: 1.1, look: 2, speed: 1.35, pts: [[13, 35], [18, 35], [15, 37]],
    lines: ['Rafa: "The Seed Vault has seeds from Old Earth! I want to plant a whole forest!"', 'Rafa: "Wait till you see the deer in the south woods — they let us wave at them!"'] },
  { name: 'Theo', map: 'south', tall: 1.05, look: 9, speed: 1.25, pts: [[33, 39], [36, 40], [34, 41]],
    lines: ['Theo: "Shhh! Look at the deer! One of them just twitched its ear at me!"', 'Theo: "South Willowfall is the best playground on the whole colony!"'] },
  { name: 'Tove', map: 'central', tall: 1.08, look: 4, speed: 1.4, pts: [[28.5, 15.5], [31, 18], [29, 18.5]],
    lines: ['Tove: "Our new front-row schoolyard is right on the Main Plaza now! So much brighter!"', 'Tove: "We can see Second Dawn Church across the avenue from the swings!"'] },
  { name: 'Juno', map: 'central', tall: 1.06, look: 0, speed: 1.45, pts: [[29.5, 18.5], [27.5, 17], [30.5, 15.5]],
    lines: ['Juno: "Recess on the Main Plaza is way better than that dark back alley!"', 'Juno: "Hey Captain Sato! Are you going to teach us star navigation next?"'] },
  { name: 'Mina', map: 'central', tall: 1.02, look: 5, speed: 1.35, pts: [[28, 25], [33, 27], [30, 28]],
    lines: ['Mina: "I drew a giant Hyperion Kai with a glowing shield in chalk by the plaza fountain!"', 'Mina: "The bells at Second Dawn Church sound so pretty from the schoolyard!"'] },
  { name: 'Leo', map: 'central', tall: 1.1, look: 6, speed: 1.45, pts: [[37, 25], [41, 27], [39, 28]],
    lines: ['Leo: "Race you from the schoolyard to the church garden!"', 'Leo: "When I finish my math homework I am riding the transit pad to Willowfall!"'] },
];
const SOUTH_VISITORS = [
  { name: 'Mei (Botanist)', tall: 1.56, look: 0, speed: 0.9, pts: [[11, 14], [16, 15], [13, 16]],
    lines: ['Mei: "Nobody told us South Willowfall had shade-grown coffee terraces! Half the hydroponics crew is coming down after shift."', 'Mei: "The humidity under this south dome is perfect for arabica beans."'] },
  { name: 'Kenji (Ring Mechanic)', tall: 1.66, look: 1, speed: 0.95, pts: [[12, 22], [17, 23], [14, 21]],
    lines: ['Kenji: "We used to stop at Fountain Park and turn back. Now that word got out, everyone is strolling down to see the noble grapes!"', 'Kenji: "If Ruess puts a transit pad down here, this promenade will be packed every evening."'] },
  { name: 'Hana (Archivist)', tall: 1.54, look: 2, speed: 0.85, pts: [[12, 34.5], [16, 35], [14, 36]],
    lines: ['Hana: "Folks from Eden Central are finally riding the lift up to visit the Seed Vault."', 'Hana: "Every heirloom variety from the Ring\'s founding is catalogued right inside."'] },
  { name: 'Darius (Off-Duty Pilot)', tall: 1.7, look: 3, speed: 0.95, pts: [[25, 13], [32, 13.5], [29, 14]],
    lines: ['Darius: "Word got out at the Arrivals hall about the Governor\'s Garden — best quiet bench on the whole Ring."', 'Darius: "Heard Rell is flying Lobster Kai escort for you down on Earth. Give those radiation monsters hell."'] },
  { name: 'Priya (Cellist)', tall: 1.58, look: 4, speed: 0.9, pts: [[46, 18.5], [52, 20], [49, 19]],
    lines: ['Priya: "Wait till tonight\'s recital! Townsfolk from Willowfall and the Main Deck are finally discovering the Concert Hall."', 'Priya: "The acoustics in here are better than anything on Eden Central."'] },
  { name: 'Tomas (Stagehand)', tall: 1.64, look: 5, speed: 0.95, pts: [[48, 21], [53, 19.5], [50, 21]],
    lines: ['Tomas: "We had to set out twice as many chairs this week — South Willowfall isn\'t a sleepy secret anymore!"', 'Tomas: "Stick around after sunset when the lanterns along the promenade light up."'] },
  { name: 'Elin (Stargazer)', tall: 1.58, look: 6, speed: 0.85, pts: [[24, 48.5], [38, 48.5], [31, 48.5]],
    lines: ['Elin: "You can see the whole Earth orbital corridor from this south viewport. Best view on the Ring!"', 'Elin: "Half the village has been coming down here after dinner to watch the stars."'] },
];
const KID_MODELS = [
  { modelId: 'moth', tint: '#ffe8d6' },
  { modelId: 'yui', tint: '#e0f4ff' },
  { modelId: 'pia', tint: '#e8ffd8' },
  { modelId: 'noor', tint: '#fff2cc' },
  { modelId: 'tika', tint: '#f0e2ff' },
  { modelId: 'lark', tint: '#ffe0ec' },
];
const VISITOR_MODELS = [
  { modelId: 'hana', tint: '#e2f6f0' },
  { modelId: 'kestrel', tint: '#f6e4d8' },
  { modelId: 'vesna', tint: '#ebe2f8' },
  { modelId: 'wick', tint: '#dceafa' },
  { modelId: 'pia', tint: '#f8e0e8' },
  { modelId: 'mori', tint: '#e2f2e0' },
  { modelId: 'thorne', tint: '#e6e8f6' },
];
function spawnPupils() {
  pupils = []; if (!sim.schoolDay(S) || !map.pupilDesks) return;
  sim.PUPILS.filter((n) => n !== 'moth').forEach((name, i) => { const [x, y] = map.pupilDesks[i], km = KID_MODELS[i % KID_MODELS.length], a = new Actor(W, 'pupil' + i, PUPIL_LOOK[i % PUPIL_LOOK.length], { tall: 1.08, modelId: km.modelId, tint: km.tint }); a.x = x; a.y = y; a.dir = 1; W.actors.set('pupil' + i, a); pupils.push({ a, name }); });
}
function spawnAmbientFolk() {
  const m = S.cal.minute;
  const inSchool = map.id === 'central' && sim.schoolDay(S) && m >= 540 && m <= 870;
  let idx = 0;
  if (m >= 450 && m <= 1230 && !inSchool) {
    for (const k of TOWN_KIDS) {
      if (k.map !== map.id) continue;
      const id = 'kid_' + idx++;
      const km = KID_MODELS[k.look % KID_MODELS.length];
      const a = new Actor(W, id, PUPIL_LOOK[k.look % PUPIL_LOOK.length], { tall: k.tall, modelId: km.modelId, tint: km.tint });
      a.x = k.pts[0][0]; a.y = k.pts[0][1]; a.dir = 0; W.actors.set(id, a);
      pupils.push({ a, name: k.name, lines: k.lines, pts: k.pts, wp: 1 % k.pts.length, speed: k.speed, wait: 1 + (idx % 3) });
    }
  }
  if (map.id === 'south' && m >= 480 && m <= 1320) {
    SOUTH_VISITORS.forEach((v, vi) => {
      const id = 'svis_' + vi;
      const vm = VISITOR_MODELS[v.look % VISITOR_MODELS.length];
      const a = new Actor(W, id, VISITOR_LOOK[v.look % VISITOR_LOOK.length], { tall: v.tall, modelId: vm.modelId, tint: vm.tint });
      a.x = v.pts[0][0]; a.y = v.pts[0][1]; a.dir = 0; W.actors.set(id, a);
      pupils.push({ a, name: v.name, lines: v.lines, pts: v.pts, wp: 1 % v.pts.length, speed: v.speed, wait: 1.5 + (vi % 4) });
    });
  }
}
function ambientTick(dt) {
  if (!pupils.length || mode !== 'play') return;
  for (const p of pupils) {
    if (!p.pts || p.pts.length < 2) continue;
    if (me && Math.hypot(p.a.x - me.x, p.a.y - me.y) < 1.35) { p.a.moving = false; p.a.face(me.x, me.y); continue; }
    if ((p.wait -= dt) > 0) { p.a.moving = false; continue; }
    const [tx, ty] = p.pts[p.wp];
    const dx = tx - p.a.x, dy = ty - p.a.y, d = Math.hypot(dx, dy);
    if (d < 0.18) { p.wp = (p.wp + 1) % p.pts.length; p.wait = 2.2 + Math.random() * 3.5; p.a.moving = false; continue; }
    const step = Math.min(d, (p.speed || 1.1) * dt);
    p.a.x += (dx / d) * step; p.a.y += (dy / d) * step;
    p.a.moving = true;
    p.a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 2) : (dy > 0 ? 0 : 1);
  }
}
async function stargaze() {
  if (S.cal.minute < 19 * 60) {
    ui.observatoryWindow(S, (r) => { if (r && r.ok) { sfx('good'); save(); } refreshHud(); }, () => stargaze());
    return;
  }
  const r = sim.stargaze(S); if (!r.ok) return ui.toast(r.msg);
  const W2 = story.WATCH; busy = true; await ui.fade(true, 500); busy = false; mode = 'talk';
  const lines = [...(r.first ? W2.plaque : []), ...W2.season[S.cal.season].map((t) => ({ who: 'narrator', text: t })), ...(r.general ? W2.general : []), ...(r.again ? [{ who: 'narrator', text: W2.again }] : [])];
  ui.fade(false, 500); await ui.say(lines); mode = 'play';
  if (r.restored) { sfx('good'); ui.toast(`The quiet does you good. +${r.restored} stamina.`); } refreshHud();
}
function hydroProbe(p) {
  const k = sim.hydroAt(S, p.tower), h = k >= 0 ? S.hydro[k] : null, s = sim.selected(S);
  if (!h) return { label: `Hydroponic tower ${p.tower + 1}`, run: () => ui.toast('Rent this tower from Seln\'s store (300 cr for the season).') };
  if (h.crop && sim.cropStage(h.crop) === 3) return { label: `Harvest the ${CROPS[h.crop.id].name.toLowerCase()}`, run: () => { const r = sim.hydroHarvest(S, p.tower); if (r.ok) { sfx('pick'); pickedToast(r); drawPlaced(); } else ui.toast(r.msg); refreshHud(); } };
  if (!h.crop && s && ITEMS[s.id].kind === 'seed' && ITEMS[s.id].crop) return { label: `Plant ${ITEMS[s.id].name.toLowerCase()} in tower ${p.tower + 1}`, run: () => { const r = sim.hydroPlant(S, p.tower); ui.toast(r.msg); if (r.ok) { sfx('drop'); drawPlaced(); } refreshHud(); } };
  return { label: `Your tower ${p.tower + 1}`, run: () => ui.toast(h.crop ? `${CROPS[h.crop.id].name}: ${Math.max(0, CROPS[h.crop.id].days - h.crop.age)} more day(s). The mist does the watering.` : 'Your tower is empty. Hold a seed bag and press E to plant it.') };
}

// ---------------------------------------------------------------- the Old World
// The fight below is pest control, not war: creatures telegraph every attack, the Pallas aims for you,
// and the worst a hit does is cost a little stamina. Space fires, F sets the Hydra, Shift boosts.
let bolts = [], dashT = 0, dashCd = 0, fireCd = 0, hydraCd = 0;
function hpBar(mon) {
  const g = new THREE.Group(), w = 0.7;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.09), new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.7, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.09), new THREE.MeshBasicMaterial({ color: 0x7dffb0, depthTest: false }));
  fg.geometry.translate(w / 2, 0, 0); fg.position.x = -w / 2; fg.position.z = 0.001; bg.renderOrder = fg.renderOrder = 9;
  g.add(bg, fg); g.position.y = mon.kind === 'drone' ? 1.55 : mon.big ? 1.25 : 0.95; g.visible = false; mon.o.add(g); W.facers.push(g); mon.bar = fg; mon.barG = g;
}
function drawRuins() {
  if (map.city) return drawCity();
  const m = S.mine; monsters = []; bolts = []; dashT = 0;
  for (let i = 0; i < m.cells.length; i++) { const c = m.cells[i], x = (i % m.w) + 1.5, y = Math.floor(i / m.w) + 1.5; W.unplace('r' + i); if (c === 1) { const g = W.place('r' + i, m.mode === 'belt' ? 'asteroid' : 'rubble', x, y, { scale: 0.9 + (i % 4) * 0.08, seed: i }); if (i === m.star) g.add(W.proc('starglow')); } else if (c === 2) W.place('r' + i, m.mode === 'belt' ? 'buoy' : 'stairs', x, y); W.unplace('hz' + i); if (m.haz && m.haz[i]) W.place('hz' + i, 'haze', x, y, { hazard: m.haz[i] }); }
  debris = []; if (m.mode === 'belt') for (let k = 0; k < 4; k++) { const o = W.place('debris' + k, 'asteroid', 2 + Math.random() * (m.w - 2), 2 + Math.random() * (m.h - 2), { seed: 50 + k, scale: 0.6 }); debris.push({ o, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8 }); }
  const depth = m.depth || 1;
  m.monsters.forEach((ref, k) => {
    const big = ref.kind === 'crawler' && depth >= 4 && k % 3 === 0;
    const kind = big && art.hasModel('crawler_big') ? 'crawler_big' : ref.kind;
    const o = W.place('mon' + k + '_' + Math.random(), kind, ref.x + 1.5, ref.y + 1.5, { scale: big && kind === 'crawler' ? 1.5 : 1 });
    const mon = { ref, o, kind: ref.kind, big, x: ref.x + 1.5, y: ref.y + 1.5, hp: ref.hp + (big ? 2 : 0), wob: Math.random() * 6, state: 'wander', t: Math.random() * 2, squash: 0, shotT: 1.5 + Math.random() * 2 };
    mon.max = mon.hp; hpBar(mon); monsters.push(mon);
  });
}
function popMonster(mon) {
  const i = S.mine ? S.mine.monsters.indexOf(mon.ref) : -1; const r = i >= 0 ? sim.defeatMonster(S, i) : { gained: [] };
  W.puff(mon.x, mon.y, 0xffb347, 18, 0.5); W.puff(mon.x, mon.y, 0x7dffb0, 8, 0.8); W.shake = Math.max(W.shake || 0, 0.12);
  const k = W.facers.indexOf(mon.barG); if (k >= 0) W.facers.splice(k, 1);
  if (map.city && (mon.big || mon.elite || Math.random() < 0.12)) dropOrb(mon.x, mon.y);
  if (r.nest && !r.pylon) { ui.toast('The nest caves in on itself. This street will be quieter now.', 4200); sfx('good'); }
  if (r.pylon) {
    sfx('zap'); W.puff(mon.x, mon.y, 0xc864ff, 22, 1.2); W.shake = Math.max(W.shake || 0, 0.25);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.8, 32), new THREE.MeshBasicMaterial({ color: 0xc864ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(mon.x, 0.1, mon.y); W.scene.add(ring); shots.push({ kind: 'ring', m: ring, t: 0, life: 0.45, rad: 16 });
    let broken = 0;
    for (const q of monsters) if (q !== mon && q.collared && Math.hypot(q.x - mon.x, q.y - mon.y) <= 18) { q.state = 'stun'; q.t = 3.5; floatText(q.x, q.y, 'COLLAR BROKEN!'); broken++; }
    ui.toast(`Relay Pylon shattered!${broken ? ` ${broken} collared beast${broken > 1 ? 's' : ''} stunned & shields stripped!` : ' Local resonance field collapsed.'}`, 4400);
  }
  if (r.warden) { sfx('good'); if (r.first) ui.celebrate('The siege warden is down! The old defence grid has stood guard over nothing for two hundred years. It can rest now.'); } if (r.elite) floatText(mon.x, mon.y - 0.4, 'ELITE down!');
  if (r.sectorCleared) {
    sfx('good');
    const wingName = sim.isRell(S) ? 'Mira' : 'Rell';
    const nextNote = r.unlockedArea ? ` Earth Area ${r.unlockedArea} (${sim.earthSector(r.unlockedArea).name}) is now unlocked!` : r.sectorCleared === 30 ? ' Project Exodus is down — Dr. Vane has fled to orbit!' : '';
    if (r.firstSectorClear) ui.celebrate(`Area ${r.sectorCleared} Boss Defeated: ${r.bossName}! +${r.credits.toLocaleString()} cr.${nextNote} ${wingName}: "Sector clear!"`);
    else ui.toast(`Area ${r.sectorCleared} Boss ${r.bossName} defeated! (+${r.credits} cr)`, 4800);
    if (r.vaneDossier) setTimeout(() => showVaneDossier(), 900);
    if (r.vaneEscape) setTimeout(() => showVaneEscape(), 900);
  }
  if (map.city) { const now = performance.now(); combo = now - comboAt < 2500 ? combo + 1 : 1; comboAt = now; if (combo >= 3) { floatText(me.x, me.y - 0.6, `${combo}× streak!`); if (combo % 5 === 0) sfx('good'); } }   // a kill streak   // a repair orb now and then (always from a boss)
  dying.push({ o: mon.o, t: 0, s0: mon.o.scale.x, tele: mon.tele }); mon.barG.visible = false; W.tileObjs.delete('mon' + (mon.ref.id ?? '')); monsters.splice(monsters.indexOf(mon), 1);   // it spins, shrinks and is gone (weaponsTick) sfx('pop'); floatText(mon.x, mon.y, pick(mon.kind === 'glow_slime' || mon.kind === 'smog_wraith' ? ['fizzle!', 'pff…', 'blorp'] : mon.kind === 'spore_brute' ? ['it flees!', 'stomp… stomp… gone'] : ['pop!', 'poof', 'shoo!', 'it flees!']));
  ui.gainedToast(r.gained); if (r.credits) floatText(mon.x, mon.y + 0.3, `+${r.credits} cr`); if (Math.random() < 0.35) ui.toast(pick(story.RUINS.monster));
  for (const ref of r.spawned || []) { const q = cityMonsterObj(ref); q.state = 'chase'; floatText(q.x, q.y, 'split!'); }
  refreshHud();
}
function hurtMonster(mon, dmg, fromX, fromY, soft = false, knockMul = 1) {
  if (!monsters.includes(mon)) return;
  if (mon.hidden) return;   // a tunnel maw under the street: nothing reaches it until it surfaces
  const brkLv = sim.pallasLevel(S, 'breaker'), brkMul = sim.pallasStat(S, 'breaker');
  dmg *= (sim.pallasStat(S, 'capacitor') || 1) * (sim.outfitDmgMul(S) || 1);
  if (mon.pylon && brkLv > 0) dmg *= 3;
  if (mon.collared) {
    dmg *= brkMul;
    const shielded = monsters.some((q) => q.pylon && Math.hypot(q.x - mon.x, q.y - mon.y) <= 18);
    if (shielded) { dmg *= brkLv > 0 ? 0.65 : 0.35; if (!soft && Math.random() < 0.45) floatText(mon.x, mon.y - 0.35, 'SHIELDED'); }
  }
  if (mon.armour && dmg < 2) { dmg *= 0.5; if (!soft) floatText(mon.x, mon.y, 'clank'); }   // a rust-crawler's shell: bolts glance off, the sabre bites
  mon.hp -= dmg; mon.squash = soft ? Math.max(mon.squash, 0.35) : 1; mon.hurtT = 0.12;
  if (soft) { mon.dmgAcc = (mon.dmgAcc || 0) + dmg; if (mon.hp > 0 && mon.dmgAcc < 1.5) { mon.barG.visible = true; mon.bar.scale.x = Math.max(0.001, mon.hp / mon.max); return; } }
  dmgNumber(mon, soft ? mon.dmgAcc : dmg); mon.dmgAcc = 0;
  const d = Math.hypot(mon.x - fromX, mon.y - fromY) || 1, push = (soft ? 0.05 : mon.big ? 0.15 : 0.5) * knockMul, kx = (mon.x - fromX) / d * push, ky = (mon.y - fromY) / d * push;
  if (!mon.nest) { if (!blocked(mon.x + kx, mon.y)) mon.x += kx; if (!blocked(mon.x, mon.y + ky)) mon.y += ky; }
  if (!soft && !mon.titan && (mon.state === 'windup' || mon.state === 'lunge')) { mon.state = 'stun'; mon.t = 0.6; }
  mon.barG.visible = true; mon.bar.scale.x = Math.max(0.001, mon.hp / mon.max);
  W.puff(mon.x, mon.y, 0xfff2b8, 6, 0.45); sfx('zap');
  if (mon.hp <= 0) popMonster(mon);
}
function spawnBolt(x, y, dx, dy, from) {
  if (from === 'pallas' || from === 'hydra') W.puff(x + dx / (Math.hypot(dx, dy) || 1) * 0.4, y + dy / (Math.hypot(dx, dy) || 1) * 0.4, 0xfff2b8, 3, from === 'pallas' ? 1.5 : 0.6);   // a muzzle flash
  const l = Math.hypot(dx, dy) || 1, color = from === 'pallas' ? 0x7dffb0 : from === 'hydra' ? 0xffb347 : 0xff6a5a;
  const m = new THREE.Mesh(new THREE.SphereGeometry(from === 'enemy' ? 0.13 : 0.09, 8, 6), new THREE.MeshBasicMaterial({ color }));
  m.add(new THREE.Mesh(new THREE.SphereGeometry(from === 'enemy' ? 0.26 : 0.2, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false })));
  m.position.set(x, from === 'pallas' ? 1.6 : from === 'hydra' ? 0.7 : 0.9, y); W.scene.add(m);
  const speed = from === 'enemy' ? 4.2 : 14;
  bolts.push({ m, x, y, vx: dx / l * speed, vy: dy / l * speed, from, life: from === 'enemy' ? 3 : 1.1 });
}
// The beam sabre: when a creature is close in front, Space swings instead of firing (2 damage, a wide arc).
let slashCd = 0;
function pallasSlash() {
  const [dx, dy] = DIRV[me.dir]; let hit = 0;
  for (const mon of [...monsters]) { const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey); if (d < 1.9 + 0.25 * sim.pallasLevel(S, 'sabre') && (ex * dx + ey * dy) / (d || 1) > -0.1) { hurtMonster(mon, sim.pallasStat(S, 'sabre'), me.x, me.y); hit++; } }
  slashCd = 0.42; fireCd = 0.3; me.swing = 1.4; sfx('chop');
  const arc = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.55, 24, 1, -1.2, 2.4), new THREE.MeshBasicMaterial({ color: 0x8ff4ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  arc.rotation.x = -Math.PI / 2; arc.rotation.z = Math.atan2(-dy, dx); arc.position.set(me.x, 1.1, me.y); W.scene.add(arc); bolts.push({ m: arc, x: me.x, y: me.y, vx: 0, vy: 0, from: 'fx', life: 0.18 });
  if (hit) { hitStop = Math.max(hitStop, 0.06); W.shake = Math.max(W.shake || 0, 0.08); }
  if (hit > 1) me.spin = 0.32;
  if (hit > 1) floatText(me.x, me.y, 'double!');
}
function pallasFire() {
  const mech = sim.activeMech(S), hyp = mech === 'hyperion', kai = mech === 'hyperion_kai';
  if (map.city && jet) return kai ? fireKaiOverdriveMG() : hyp ? fireAutolockMG() : dropBombs();
  if (kai) {
    let near = null, nd = 2.55;
    for (const m2 of monsters) {
      if (m2.hidden) continue;
      const d = Math.hypot(m2.x - me.x, m2.y - me.y);
      if (d <= nd) { nd = d; near = m2; }
    }
    if (near) {
      if (slashCd <= 0) { me.face(near.x, near.y); fireKaiSword(near); }
      return;
    }
    return fireKaiSniper();
  }
  if (hyp) {
    if (weapon === 'ring') return fireBeamRing();
    if (weapon === 'burst' && sim.pallasLevel(S, 'burst')) return fireBurstRail();
    return fireSniper();
  }
  if (map.city && weapon === 'laser' && sim.pallasLevel(S, 'laser')) { laserHold = 0.35; return; }
  if (map.city && weapon === 'missiles' && sim.pallasLevel(S, 'missiles')) return fireMissiles();
  if (map.city && weapon === 'flak' && sim.pallasLevel(S, 'flak')) return fireFlak();
  if (slashCd <= 0) { const [dx, dy] = DIRV[me.dir]; if (monsters.some((m) => { const ex = m.x - me.x, ey = m.y - me.y, d = Math.hypot(ex, ey); return d < 1.7 && (ex * dx + ey * dy) / (d || 1) > 0.2; })) return pallasSlash(); }
  if (fireCd > 0) return; fireCd = 0.26;
  let [dx, dy] = DIRV[me.dir], best = null, bs = 0.5;                       // gentle aim: the nearest creature in a wide cone ahead
  for (const mon of monsters) { const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey); if (d > 9 || !d) continue; const c = (ex * dx + ey * dy) / d, sc = c - d * 0.03; if (c > 0.55 && sc > bs) { bs = sc; best = mon; } }
  if (best) { dx = best.x - me.x; dy = best.y - me.y; me.face(best.x, best.y); }
  spawnBolt(me.x + dx * 0.1, me.y + dy * 0.1, dx, dy, 'pallas'); me.swing = 1; me.kick = 1; sfx('zap');
}
function placeHydra() {
  if (hydraCd > 0) return ui.toast('The Hydra is still unfolding.', 900);
  hydraCd = 2.5; if (hydra) W.unplace('hydra');
  const [dx, dy] = DIRV[me.dir]; let x = me.x + dx * 0.9, y = me.y + dy * 0.9; if (blocked(x, y)) { x = me.x; y = me.y; }
  hydra = { x, y, o: W.place('hydra', 'hydra', x, y), cd: 0.6 }; W.puff(x, y, 0xc9c2b0, 8, 0.2); sfx('drop'); ui.toast('Hydra set.', 900);
}
function triggerAegisHit(fromX, fromY) {
  const inJet = !!(jet && jet.o && jet.o.userData && jet.o.userData.aegis);
  const host = inJet ? jet.o : (me && me.body && me.body.userData && me.body.userData.aegis) ? me.body : null;
  if (!host) return;
  const dx = fromX != null ? fromX - me.x : 0, dz = fromY != null ? fromY - me.y : 1;
  const groundHit = Math.hypot(dx, dz) < 0.05;
  const v = groundHit ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(dx, 0.25, dz);
  if (!groundHit) {
    const yaw = inJet ? jet.o.rotation.y : (me && me.body ? me.body.rotation.y : 0);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
  }
  host.userData.aegis.hit(v);
}
function onAegisDamage(r, fromX, fromY) {
  if (!r || !(r.absorbed > 0)) return false;
  triggerAegisHit(fromX, fromY);
  if (r.shattered) {
    W.puff(me.x, me.y, 0x54f2ff, 18, jet ? jet.h : 1.3);
    W.puff(me.x, me.y, 0xffd66b, 14, jet ? jet.h : 1.3);
    floatText(me.x, me.y, 'AEGIS SHATTER!');
    W.shake = Math.max(W.shake || 0, 0.28);
    sfx('smash');
  } else {
    W.puff(me.x, me.y, 0x54f2ff, 8, jet ? jet.h : 1.2);
    floatText(me.x, me.y, `−${Math.ceil(r.absorbed)} shield`);
    sfx('zap');
  }
  return r.spill <= 0;
}
function satoHit(fromX, fromY, mon, ranged = false) {
  if (hurtT > 0 || dashT > 0 || cityTowing) return false;
  if (jet && !ranged) return false;   // up in the jet, nothing on the ground can reach her
  hurtT = 1.4; const r = mon && mon.ref && map.city ? sim.monsterHit(S, mon.kind, mon.ref.zone, ranged && mon.titan ? 0.35 : mon.lobHit ? 0.6 : 1) : sim.monsterHit(S);
  const fullShield = onAegisDamage(r, fromX, fromY);
  if (!map.city || Math.random() < 0.3 || r.shattered) ui.toast(r.msg); hullBar(map.city); if (r.out) { cityTow(); return true; }
  if (!fullShield) { W.shake = 0.2; sfx('bad'); }
  const d = Math.hypot(me.x - fromX, me.y - fromY) || 1; for (let k = 0; k < 6; k++) { const nx = me.x + (me.x - fromX) / d * 0.12, ny = me.y + (me.y - fromY) / d * 0.12; if (canStand(nx, ny)) { me.x = nx; me.y = ny; } }
  refreshHud(); return true;
}
function pallasDash() { if (dashCd > 0) return; dashCd = sim.pallasStat(S, 'thrusters'); dashT = 0.2; W.puff(me.x, me.y, 0x9fd8ee, 10, 0.3); sfx('zap'); }
// ---------------------------------------------------------------- Old World weapons (2026-11-23, sim.PALLAS_MODS)
// V cycles the arm weapon (blaster, beam laser, seeker missiles); G sets down the Dragon battery (long range, slow,
// heavy shells that cannot land closer than 2 tiles); T folds the Pallas into its jet: twice as fast, over towers,
// gas and pools, out of reach of claws, and Space drops bombs. Explosions, beams and missiles live in `shots`.
let autoFire = false;
let hammerCd = 0, sniperCd = 0, ringCd = 0, mgCd = 0, mgCount = 0, elecCd = 0, kaiSeekerCd = 0, kaiClusterCd = 0, kaiBoltCd = 0, kaiBombCd = 0, kaiAutoMgCd = 0, combo = 0, comboAt = 0, hitStop = 0, weapon = 'blaster', laserHold = 0, laserBeam = null, laserNum = 0, missileCd = 0, bombCd = 0, dragon = null, dragonCd = 0, jet = null, jetCd = 0, wingman = null, packT = 40, shots = [], dying = [];
const WEAPON_NAME = { blaster: 'Blaster', laser: 'Beam laser', missiles: 'Seeker missiles', flak: 'Plasma flak cannon', sniper: 'Sniper rail rifle', burst: 'Twin burst rail', ring: 'Corona beam ring' };
function weaponsOwned() {
  const m = sim.activeMech(S);
  if (m === 'hyperion_kai') return ['sniper'];
  if (m === 'hyperion') return ['sniper', ...(sim.pallasLevel(S, 'burst') ? ['burst'] : []), 'ring'];
  return ['blaster', ...(sim.pallasLevel(S, 'laser') ? ['laser'] : []), ...(sim.pallasLevel(S, 'missiles') ? ['missiles'] : []), ...(sim.pallasLevel(S, 'flak') ? ['flak'] : [])];
}
function selectWeaponIdx(idx) {
  const own = weaponsOwned();
  if (idx < 0 || idx >= own.length) return false;
  weapon = own[idx]; sfx('pick'); ui.toast(`[${idx + 1}] ${WEAPON_NAME[weapon]}`, 1100); refreshHud(); return true;
}
const WEAPON_ICON = { blaster: '●', laser: '━', missiles: '➤', flak: '✸', sniper: '⌖', burst: '⋙', ring: '◎' };
function fireSpecialB() {
  const m = sim.activeMech(S);
  if (m === 'hyperion_kai') return jet ? fireKaiClusterMissiles() : fireKaiSeekers();
  if (m === 'hyperion') return fireHomingBolt();
  return dropHammer();
}
function wpnDock(on) {
  let e = $('wpnDock');
  if (!on) { if (e) e.hidden = true; return; }
  if (!e) {
    e = document.createElement('div'); e.id = 'wpnDock';
    e.style.cssText = 'position:fixed;right:14px;bottom:calc(var(--barH,64px) + 46px);z-index:24;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;pointer-events:auto';
    document.body.appendChild(e);
    e.onclick = (ev) => {
      const b = ev.target.closest('[data-wi]');
      if (b) { selectWeaponIdx(+b.dataset.wi); return; }
      const act = ev.target.closest('[data-wact]');
      if (!act) return;
      const k = act.dataset.wact;
      if (k === 'spec') fireSpecialB();
      else if (k === 'kai_overdrive') { if (jet) fireKaiOverdriveMG(); }
      else if (k === 'kai_bolt') { if (jet) fireKaiTrackingBolts(); }
      else if (k === 'kai_bomb') { if (jet) fireKaiEarthlightBomb(); }
      else if (k === 'hydra') placeHydra();
      else if (k === 'dragon') placeDragon();
      else if (k === 'jet') toggleJet();
      else if (k === 'auto') { autoFire = !autoFire; ui.toast(autoFire ? 'Auto-fire ON (Z to stop)' : 'Auto-fire OFF', 1200); refreshHud(); }
    };
  }
  e.hidden = false;
  const mech = sim.activeMech(S), hyp = mech === 'hyperion', kai = mech === 'hyperion_kai', own = weaponsOwned();
  const pill = (active, html, attr, glow = '#5effa8', extraStyle = '') => `<button ${attr} style="${extraStyle}cursor:${attr.includes('disabled') ? 'default' : 'pointer'};display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;border:1px solid ${active ? glow : 'rgba(255,255,255,.26)'};background:${active ? 'rgba(24,48,40,.92)' : 'rgba(18,22,28,.76)'};color:${active ? '#fff' : '#d6dce2'};font:600 12px/1 system-ui,sans-serif;box-shadow:${active ? `0 0 12px ${glow}66` : 'none'};backdrop-filter:blur(6px)">${html}</button>`;
  const kbd = (t) => `<kbd style="padding:2px 5px;border-radius:4px;background:rgba(255,255,255,.16);font:700 10px/1 monospace;color:#fff">${t}</kbd>`;
  const parts = [];
  if (kai && jet) {
    parts.push(pill(true, `<span>✦ Auto-MG ON</span>`, 'disabled', '#54f2ff'));
    parts.push(pill(mgCd <= 0, `${kbd('Spc')} <span>⚡ MG Overdrive</span>`, 'data-wact="kai_overdrive"', '#ffd66b'));
    parts.push(pill(kaiClusterCd <= 0, `${kbd('B')} <span>💥 Cluster${kaiClusterCd > 0 ? ` ${Math.ceil(kaiClusterCd)}s` : ''}</span>`, 'data-wact="spec"', '#ff9d4a'));
    parts.push(pill(kaiBoltCd <= 0, `${kbd('X')} <span>⚡ Bolts${kaiBoltCd > 0 ? ` ${Math.ceil(kaiBoltCd)}s` : ''}</span>`, 'data-wact="kai_bolt"', '#6ef2ff'));
    parts.push(pill(kaiBombCd <= 0, `${kbd('N')} <span>☄ Earthlight${kaiBombCd > 0 ? ` ${Math.ceil(kaiBombCd)}s` : ''}</span>`, 'data-wact="kai_bomb"', '#ff5a6a'));
  } else if (kai) {
    parts.push(pill(true, `${kbd('Spc')} <span>⌖ Sniper + ⚔ Auto-Sword</span>`, 'data-wi="0"', '#54f2ff'));
    parts.push(pill(kaiSeekerCd <= 0, `${kbd('B')} <span>➤ Seekers${kaiSeekerCd > 0 ? ` ${Math.ceil(kaiSeekerCd)}s` : ''}</span>`, 'data-wact="spec"', '#ffd66b'));
  } else {
    parts.push(...own.map((w, i) => pill(!jet && weapon === w, `${kbd(i + 1)} <span>${WEAPON_ICON[w] || '•'} ${WEAPON_NAME[w]}</span>`, `data-wi="${i}"`, hyp ? '#5effa8' : '#ffb84a')));
    const specCd = hyp ? (jet ? elecCd : ringCd) : hammerCd;
    const specLbl = hyp ? (jet ? (sim.pallasLevel(S, 'ion') ? '⚡ Ion' : '⚡ Bolt') : '◎ Ring') : (jet ? '💥 Hammer' : '💣 Mortar');
    if (hyp || (jet ? sim.pallasLevel(S, 'hammer') : sim.pallasLevel(S, 'mortar'))) parts.push(pill(specCd <= 0, `${kbd('K')} <span>${specLbl}${specCd > 0 ? ` ${Math.ceil(specCd)}s` : ''}</span>`, 'data-wact="spec"', '#6ef2ff'));
  }
  if (!jet) {
    parts.push(pill(false, `${kbd('L')} <span>Hydra</span>`, 'data-wact="hydra"'));
    if (sim.pallasLevel(S, 'dragon')) parts.push(pill(false, `${kbd(';')} <span>Dragon</span>`, 'data-wact="dragon"'));
  }
  parts.push(pill(autoFire, `${kbd('Z')} <span>Auto${autoFire ? ' ON' : ''}</span>`, 'data-wact="auto"', '#ff7b4a'));
  parts.push(pill(!!jet, `${kbd('T')} <span>${jet ? 'Land' : (kai ? 'Plane' : 'Jet')}</span>`, 'data-wact="jet"', '#ffd36a'));
  e.innerHTML = parts.join('');
}
function fireFlak() {
  if (fireCd > 0) return;
  fireCd = 0.42;
  const pellets = sim.pallasStat(S, 'flak'), dmg = 4 + sim.pallasLevel(S, 'flak') * 2.5;
  const [dx0, dy0] = DIRV[me.dir], a0 = Math.atan2(dx0, dy0);
  // Incandescent muzzle flash ring + elongated glowing plasma flak tracers
  const flash = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.85, 14), new THREE.MeshBasicMaterial({ color: 0xffd074, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  flash.rotation.x = -Math.PI / 2; flash.position.set(me.x + dx0 * 0.7, 1.25, me.y + dy0 * 0.7); W.scene.add(flash);
  shots.push({ kind: 'ring', m: flash, t: 0, life: 0.16, rad: 1.4 });
  for (let k = 0; k < pellets; k++) {
    const ang = a0 + ((k / (pellets - 1)) - 0.5) * 0.88, vx = Math.sin(ang), vy = Math.cos(ang);
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 6), new THREE.MeshBasicMaterial({ color: 0xfff6d2 }));
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.86, 6), new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.65, depthWrite: false }));
    core.rotation.x = halo.rotation.x = Math.PI / 2; g.add(core, halo);
    g.rotation.y = ang; g.position.set(me.x + vx * 0.55, 1.35, me.y + vy * 0.55); W.scene.add(g);
    bolts.push({ m: g, x: me.x + vx * 0.55, y: me.y + vy * 0.55, vx: vx * 17, vy: vy * 17, from: 'sato', life: 0.5, dmg, knock: 1.05 });
  }
  W.puff(me.x + dx0 * 0.65, me.y + dy0 * 0.65, 0xffa83a, 14, 1.35); W.shake = Math.max(W.shake || 0, 0.14); me.kick = 1.5; sfx('smash');
}
function fireBurstRail() {
  if (sniperCd > 0) return;
  sniperCd = 0.44;
  const dmg = sim.pallasStat(S, 'burst'), range = 22;
  const one = () => {
    if (!map || !map.city || jet) return;
    let [dx, dy] = DIRV[me.dir], best = null, bs = 0.7;
    for (const mon of monsters) { const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey); if (!d || d > range) continue; const c = (ex * dx + ey * dy) / d; if (c > bs) { bs = c; best = mon; } }
    if (best) { dx = best.x - me.x; dy = best.y - me.y; }
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, range, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, range, 8), new THREE.MeshBasicMaterial({ color: 0x4ef6ff, transparent: true, opacity: 0.62, depthWrite: false }));
    g.add(core, glow); g.position.set(me.x + dx * range / 2, 1.5, me.y + dy * range / 2); g.rotation.order = 'YXZ'; g.rotation.set(Math.PI / 2, Math.atan2(dx, dy), 0); W.scene.add(g);
    shots.push({ kind: 'sniper_beam', m: g, core, glow, t: 0, life: 0.17 });
    const mr = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.42, 16), new THREE.MeshBasicMaterial({ color: 0x8efcff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    mr.position.set(me.x + dx * 0.9, 1.5, me.y + dy * 0.9); mr.lookAt(me.x + dx * 5, 1.5, me.y + dy * 5); W.scene.add(mr);
    shots.push({ kind: 'ring', m: mr, t: 0, life: 0.16, rad: 1.5 });
    for (const mon of [...monsters]) { const ex = mon.x - me.x, ey = mon.y - me.y, pr = ex * dx + ey * dy; if (pr > 0.2 && pr < range && Math.abs(ex * dy - ey * dx) < (mon.big ? 0.95 : 0.65)) { hurtMonster(mon, dmg, me.x, me.y); W.puff(mon.x, mon.y, 0x4ef6ff, 8, 1.1); } }
    sfx('zap');
  };
  one(); setTimeout(one, 85); setTimeout(one, 170);
  me.swing = 0.8; me.kick = 1.0;
}
function cycleWeapon() {
  if (sim.activeMech(S) === 'hyperion_kai') return ui.toast('Hyperion Kai: Sniper Rail Rifle (auto-switches to Super Particle Beam Sword up close) + B Seeker Missiles.', 2600);
  const own = weaponsOwned(); if (own.length < 2) return ui.toast('Only the blaster is fitted. Vashti\'s refit gantry fits a beam laser and seeker missiles.', 3200);
  weapon = own[(own.indexOf(weapon) + 1) % own.length]; sfx('pick'); ui.toast(`Arm weapon: ${WEAPON_NAME[weapon]}`, 1400); refreshHud();
}
// Hyperion (HU-SN7) weapons (2026-12-24): obstacle-piercing Sniper Rail Rifle, 360° Corona Beam Ring, Jet Autolock MG & Homing Electricity Bolts
function fireSniper() {
  if (sniperCd > 0) return;
  const lv = sim.pallasLevel(S, 'sniper'), range = 24 + lv * 6, dmg = sim.pallasStat(S, 'sniper');
  sniperCd = 0.65;
  let [dx, dy] = DIRV[me.dir], best = null, bs = 0.72;
  for (const mon of monsters) {
    const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey);
    if (!d || d > range) continue;
    const c = (ex * dx + ey * dy) / d, sc = c - d * 0.004;
    if (c > 0.78 && sc > bs) { bs = sc; best = mon; }
  }
  if (best) { dx = best.x - me.x; dy = best.y - me.y; me.face(best.x, best.y); }
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  // Pierces straight through ALL walls, buildings, and obstacles!
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, range, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, range, 8), new THREE.MeshBasicMaterial({ color: 0x5effa8, transparent: true, opacity: 0.55, depthWrite: false }));
  g.add(core, glow);
  g.position.set(me.x + dx * range / 2, 1.55, me.y + dy * range / 2);
  g.rotation.order = 'YXZ'; g.rotation.set(Math.PI / 2, Math.atan2(dx, dy), 0);
  W.scene.add(g);
  shots.push({ kind: 'sniper_beam', m: g, core, glow, t: 0, life: 0.24 });
  W.puff(me.x + dx * 0.8, me.y + dy * 0.8, 0x7dffb0, 6, 1.55);
  let hits = 0;
  for (const mon of [...monsters]) {
    const ex = mon.x - me.x, ey = mon.y - me.y, proj = ex * dx + ey * dy;
    if (proj < 0.2 || proj > range) continue;
    const perp = Math.abs(ex * dy - ey * dx);
    if (perp < (mon.big ? 1.0 : 0.7)) {
      hurtMonster(mon, dmg, me.x, me.y);
      W.puff(mon.x, mon.y, 0x6effb0, 10, 1.1);
      hits++;
    }
  }
  if (hits) { hitStop = Math.max(hitStop, 0.06); W.shake = Math.max(W.shake || 0, 0.14); if (hits > 1) floatText(me.x, me.y, `pierce ×${hits}!`); }
  me.swing = 1.1; me.kick = 1.6; sfx('zap');
}
function fireBeamRing() {
  if (ringCd > 0) return ui.toast(`Corona beam ring recharging (${Math.ceil(ringCd)} s).`, 1000);
  const lv = sim.pallasLevel(S, 'corona'), maxR = sim.pallasStat(S, 'corona'), dmg = 6 + lv * 3;
  ringCd = [3.6, 2.8, 2.0, 1.4][lv] || 3.6;
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0x6effb0, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.86, 48), new THREE.MeshBasicMaterial({ color: 0x7df4ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }));
  outer.rotation.x = inner.rotation.x = -Math.PI / 2;
  g.add(outer, inner); g.position.set(me.x, 1.15, me.y); W.scene.add(g);
  shots.push({ kind: 'beam_ring', m: g, outer, inner, x: me.x, y: me.y, maxR, dmg, hitSet: new Set(), t: 0, life: 0.52 });
  W.puff(me.x, me.y, 0x7df4ff, 14, 1.2); W.shake = Math.max(W.shake || 0, 0.2); sfx('zap'); refreshHud();
}
function fireAutolockMG() {
  if (mgCd > 0) return;
  mgCd = 0.16;
  const yaw = jet ? jet.yaw : [0, Math.PI, -Math.PI / 2, Math.PI / 2][me.dir], fdx = Math.sin(yaw), fdy = Math.cos(yaw);
  const targets = monsters.map((m2) => [m2, Math.hypot(m2.x - me.x, m2.y - me.y)]).filter(([, d]) => d < 14).sort((a, b) => a[1] - b[1]).map(([m2]) => m2);
  for (const side of [-0.55, 0.55]) {
    const sx = me.x - fdy * side, sy = me.y + fdx * side, tg = targets[side < 0 ? 0 : (targets.length > 1 ? 1 : 0)] || null;
    let vx = fdx, vy = fdy;
    if (tg) { const ax = tg.x - sx, ay = tg.y - sy, al = Math.hypot(ax, ay) || 1; vx = ax / al; vy = ay / al; }
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), new THREE.MeshBasicMaterial({ color: 0x9effb8 }));
    m.rotation.order = 'YXZ'; m.rotation.set(Math.PI / 2, Math.atan2(vx, vy), 0);
    m.position.set(sx, jet ? jet.h - 0.15 : 1.7, sy); W.scene.add(m);
    shots.push({ kind: 'mg_bolt', m, x: sx, y: sy, h: jet ? jet.h - 0.15 : 1.7, vx: vx * 24, vy: vy * 24, target: tg, dmg: 1.5 + 0.5 * sim.pallasLevel(S, 'sniper'), t: 0, life: 0.75 });
  }
  sfx('zap');
  // Gravity well pulse (Hyperion Jet Mk I-II): every 4th MG burst pulls nearby monsters into a tight cluster
  const gRad = sim.pallasStat(S, 'grav');
  if (gRad && (++mgCount % 4 === 0) && targets.length) {
    const cx = targets[0].x, cy = targets[0].y;
    const rg = new THREE.Mesh(new THREE.RingGeometry(0.4, gRad, 32), new THREE.MeshBasicMaterial({ color: 0xb06eff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    rg.rotation.x = -Math.PI / 2; rg.position.set(cx, 0.12, cy); W.scene.add(rg);
    shots.push({ kind: 'fade', m: rg, t: 0, life: 0.45 });
    for (const m2 of monsters) {
      if (m2.sectorBoss || m2.pylon) continue;
      const dx = cx - m2.x, dy = cy - m2.y, d = Math.hypot(dx, dy);
      if (d > 0.7 && d < gRad) { const nx = m2.x + dx / d * Math.min(2.2, d * 0.55), ny = m2.y + dy / d * Math.min(2.2, d * 0.55); if (!blocked(nx, ny)) { m2.x = nx; m2.y = ny; } }
    }
    W.puff(cx, cy, 0xb06eff, 10, 0.9);
  }
}
function fireHomingBolt() {
  if (!jet) return fireBeamRing();
  if (elecCd > 0) return ui.toast(`Homing electricity bolts recharging (${Math.ceil(elecCd)} s).`, 1000);
  const ionLv = sim.pallasLevel(S, 'ion');
  elecCd = ionLv >= 3 ? 1.3 : 1.8;
  const yaw = jet.yaw, fdx = Math.sin(yaw), fdy = Math.cos(yaw);
  const targets = monsters.map((m2) => [m2, Math.hypot(m2.x - me.x, m2.y - me.y)]).filter(([, d]) => d < 18).sort((a, b) => a[1] - b[1]).map(([m2]) => m2);
  for (let k = 0; k < 3; k++) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x6ef2ff, transparent: true, opacity: 0.55, depthWrite: false }));
    g.add(core, halo);
    const spread = (k - 1) * 0.7, sx = me.x - fdy * spread * 0.6, sy = me.y + fdx * spread * 0.6;
    g.position.set(sx, jet.h - 0.2, sy); W.scene.add(g);
    const tg = targets.length ? targets[k % targets.length] : null;
    if (tg) { const lk = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 6), new THREE.MeshBasicMaterial({ color: 0x6ef2ff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg, t: 0, life: 2.6 }); }
    shots.push({ kind: 'elec_bolt', m: g, x: sx, y: sy, h: jet.h - 0.2, vx: (fdx - fdy * spread * 0.5) * 8, vy: (fdy + fdx * spread * 0.5) * 8, target: tg, dmg: 8 + 2 * sim.pallasLevel(S, 'sniper') + ionLv * 4, jumps: 1 + (ionLv ? 1 + ionLv : 0), t: 0, life: 2.8, trail: 0 });
  }
  // Orbital Ion Lance (Mk II-III): fires a piercing cyan lance straight ahead from the jet!
  if (ionLv >= 2) {
    const range = 24, dmg = 16 + ionLv * 8;
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, range, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, range, 8), new THREE.MeshBasicMaterial({ color: 0x4ef6ff, transparent: true, opacity: 0.62, depthWrite: false }));
    g.add(core, glow); g.position.set(me.x + fdx * range / 2, jet.h - 0.25, me.y + fdy * range / 2); g.rotation.order = 'YXZ'; g.rotation.set(Math.PI / 2, Math.atan2(fdx, fdy), 0); W.scene.add(g);
    shots.push({ kind: 'sniper_beam', m: g, core, glow, t: 0, life: 0.28 });
    for (const mon of [...monsters]) { const ex = mon.x - me.x, ey = mon.y - me.y, pr = ex * fdx + ey * fdy; if (pr > 0.3 && pr < range && Math.abs(ex * fdy - ey * fdx) < (mon.big ? 1.2 : 0.85)) { hurtMonster(mon, dmg, me.x, me.y); W.puff(mon.x, mon.y, 0x4ef6ff, 12, 1.1); } }
    floatText(me.x, me.y, 'ION LANCE!');
  }
  W.puff(me.x, me.y, 0x6ef2ff, 12, jet.h); sfx('zap'); refreshHud();
}
// Hyperion Kai (HU-SN9K) weapons: Superlong Twin-Rail Sniper, Auto Close-Range Super Particle Beam Sword,
// Shoulder Seeker Missiles (Robot B), Auto-On Side MGs + Overdrive (Plane Space), Cluster-Bomb Missiles (Plane B),
// Tracking Bolts + Ion Lance (Plane X), and Earthlight Bomb (Plane N).
function fireKaiSniper() {
  if (sniperCd > 0) return;
  const lv = sim.pallasLevel(S, 'kai_sniper'), range = 30 + lv * 4, dmg = sim.pallasStat(S, 'kai_sniper');
  sniperCd = Math.max(0.42, 0.56 - lv * 0.04);
  let [dx, dy] = DIRV[me.dir], best = null, bs = 0.68;
  for (const mon of monsters) {
    if (mon.hidden) continue;
    const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey);
    if (!d || d > range) continue;
    const c = (ex * dx + ey * dy) / d, sc = c - d * 0.003;
    if (c > 0.72 && sc > bs) { bs = sc; best = mon; }
  }
  if (best) { dx = best.x - me.x; dy = best.y - me.y; me.face(best.x, best.y); }
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, range, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, range, 8), new THREE.MeshBasicMaterial({ color: 0x54f2ff, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, range, 8), new THREE.MeshBasicMaterial({ color: 0xb668ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(core, glow, halo);
  g.position.set(me.x + dx * range / 2, 1.58, me.y + dy * range / 2);
  g.rotation.order = 'YXZ'; g.rotation.set(Math.PI / 2, Math.atan2(dx, dy), 0);
  W.scene.add(g);
  shots.push({ kind: 'sniper_beam', m: g, core, glow, halo, t: 0, life: 0.26 });
  const mring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.52, 18), new THREE.MeshBasicMaterial({ color: 0xffd66b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  mring.position.set(me.x + dx * 1.1, 1.58, me.y + dy * 1.1); mring.lookAt(me.x + dx * 6, 1.58, me.y + dy * 6); W.scene.add(mring);
  shots.push({ kind: 'ring', m: mring, t: 0, life: 0.18, rad: 1.6 });
  W.puff(me.x + dx * 1.0, me.y + dy * 1.0, 0x54f2ff, 8, 1.58);
  let hits = 0;
  for (const mon of [...monsters]) {
    const ex = mon.x - me.x, ey = mon.y - me.y, proj = ex * dx + ey * dy;
    if (proj < 0.2 || proj > range) continue;
    if (Math.abs(ex * dy - ey * dx) < (mon.big ? 1.1 : 0.78)) {
      hurtMonster(mon, dmg, me.x, me.y);
      W.puff(mon.x, mon.y, 0x54f2ff, 10, 1.1);
      W.puff(mon.x, mon.y, 0xb668ff, 6, 1.2);
      hits++;
    }
  }
  if (hits) { hitStop = Math.max(hitStop, 0.06); W.shake = Math.max(W.shake || 0, 0.15); if (hits > 1) floatText(me.x, me.y, `twin-rail ×${hits}!`); }
  me.swing = 1.0; me.kick = 1.5; sfx('zap');
}
function fireKaiSword(target = null) {
  const lv = sim.pallasLevel(S, 'kai_sword'), dmg = sim.pallasStat(S, 'kai_sword');
  const reach = 3.0 + lv * 0.35;
  let [dx, dy] = DIRV[me.dir];
  if (target) { const ax = target.x - me.x, ay = target.y - me.y, al = Math.hypot(ax, ay) || 1; dx = ax / al; dy = ay / al; }
  slashCd = Math.max(0.30, 0.40 - lv * 0.03);
  fireCd = 0.22;
  me.swing = 1.65;
  if (me.body && me.body.userData && me.body.userData.triggerSword) me.body.userData.triggerSword();
  const { mesh, mat } = makeSlashRibbonMesh(reach, 2.75);
  mesh.position.set(me.x, 1.22, me.y);
  mesh.rotation.y = Math.atan2(dx, dy);
  W.scene.add(mesh);
  shots.push({ kind: 'slash_ribbon', m: mesh, mat, t: 0, life: 0.26 });
  W.puff(me.x + dx * 1.4, me.y + dy * 1.4, 0x54f2ff, 14, 1.2);
  W.puff(me.x + dx * 1.4, me.y + dy * 1.4, 0xb668ff, 10, 1.3);
  sfx('chop'); sfx('zap');
  let hits = 0;
  for (const mon of [...monsters]) {
    if (mon.hidden) continue;
    const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey);
    if (d <= reach + (mon.big ? 0.55 : 0.2) && (ex * dx + ey * dy) / (d || 1) > -0.35) {
      hurtMonster(mon, dmg, me.x, me.y, false, 2.6);
      W.puff(mon.x, mon.y, 0x54f2ff, 10, 1.1);
      hits++;
    }
  }
  if (hits) {
    hitStop = Math.max(hitStop, 0.08);
    W.shake = Math.max(W.shake || 0, 0.22);
    if (hits > 1) { me.spin = 0.32; floatText(me.x, me.y, `PARTICLE SLASH ×${hits}!`); }
    else floatText(me.x, me.y, 'PARTICLE SLASH!');
  }
}
function fireKaiSeekers() {
  if (kaiSeekerCd > 0) return ui.toast(`Seeker pods cycling (${Math.ceil(kaiSeekerCd)} s).`, 900);
  const lv = sim.pallasLevel(S, 'kai_seekers'), n = sim.pallasStat(S, 'kai_seekers');
  kaiSeekerCd = Math.max(0.75, 1.35 - lv * 0.15);
  const dmg = 9 + lv * 5;
  const targets = monsters.filter((m2) => !m2.hidden).map((m2) => [m2, Math.hypot(m2.x - me.x, m2.y - me.y)]).filter(([, d]) => d < 18).sort((a, b) => a[1] - b[1]).map(([m2]) => m2);
  const [dx, dy] = DIRV[me.dir];
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 6), new THREE.MeshStandardMaterial({ color: 0xf0f4fa, roughness: 0.3, metalness: 0.35 }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 6), new THREE.MeshStandardMaterial({ color: 0xf0c048, roughness: 0.22, metalness: 0.85 }));
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0x54f2ff }));
    body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.27; fl.position.z = -0.24; g.add(body, nose, fl);
    const side = k % 2 ? 1 : -1, sx = me.x - dy * (0.42 + (k >> 1) * 0.08) * side, sy = me.y + dx * (0.42 + (k >> 1) * 0.08) * side;
    g.position.set(sx, 2.05, sy); W.scene.add(g);
    const tg = targets.length ? targets[k % targets.length] : null;
    if (tg && k < targets.length) { const lk = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.55, 6), new THREE.MeshBasicMaterial({ color: 0xffd66b, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg, t: 0, life: 3 }); }
    shots.push({ kind: 'missile', m: g, x: sx, y: sy, h: 2.05, vx: (dx - dy * side * (0.65 + (k % 3) * 0.2)) * 5, vy: (dy + dx * side * (0.65 + (k % 3) * 0.2)) * 5, target: tg, customDmg: dmg, t: 0, life: 3.4, trail: 0 });
  }
  W.puff(me.x, me.y, 0xffd66b, 10, 2.0); sfx('zap'); refreshHud();
}
function fireKaiSideMG(overdrive = false) {
  const lv = sim.pallasLevel(S, 'kai_bolts');
  const yaw = jet ? jet.yaw : [0, Math.PI, -Math.PI / 2, Math.PI / 2][me.dir], fdx = Math.sin(yaw), fdy = Math.cos(yaw);
  const targets = monsters.filter((m2) => !m2.hidden).map((m2) => [m2, Math.hypot(m2.x - me.x, m2.y - me.y)]).filter(([, d]) => d < 17).sort((a, b) => a[1] - b[1]).map(([m2]) => m2);
  if (!overdrive && !targets.length) return false;
  const offsets = overdrive ? [-0.95, -0.52, 0.52, 0.95] : [-0.62, 0.62];
  const dmg = (overdrive ? 4.5 : 3.2) + lv * (overdrive ? 1.8 : 1.2);
  offsets.forEach((side, idx) => {
    const sx = me.x - fdy * side, sy = me.y + fdx * side, tg = targets.length ? targets[idx % targets.length] : null;
    let vx = fdx, vy = fdy;
    if (tg) { const ax = tg.x - sx, ay = tg.y - sy, al = Math.hypot(ax, ay) || 1; vx = ax / al; vy = ay / al; }
    const m = new THREE.Mesh(new THREE.CylinderGeometry(overdrive ? 0.048 : 0.036, overdrive ? 0.048 : 0.036, overdrive ? 0.72 : 0.56, 6), new THREE.MeshBasicMaterial({ color: overdrive ? 0xffe07a : 0x54f2ff }));
    m.rotation.order = 'YXZ'; m.rotation.set(Math.PI / 2, Math.atan2(vx, vy), 0);
    m.position.set(sx, jet ? jet.h - 0.14 : 1.7, sy); W.scene.add(m);
    shots.push({ kind: 'mg_bolt', m, x: sx, y: sy, h: jet ? jet.h - 0.14 : 1.7, vx: vx * 26, vy: vy * 26, target: tg, dmg, t: 0, life: 0.8 });
  });
  if (overdrive) sfx('zap');
  return true;
}
function fireKaiOverdriveMG() {
  if (mgCd > 0) return;
  mgCd = 0.13;
  fireKaiSideMG(true);
}
function tickKaiAutoMG(dt) {
  kaiAutoMgCd -= dt;
  if (kaiAutoMgCd > 0 || !jet || !jet.kai || cityTowing || mode !== 'play' || ui.talking() || ui.windowOpen()) return;
  const lv = sim.pallasLevel(S, 'kai_bolts');
  if (fireKaiSideMG(false)) kaiAutoMgCd = Math.max(0.14, 0.24 - lv * 0.03);
  else kaiAutoMgCd = 0.12;
}
function fireKaiClusterMissiles() {
  if (!jet) return fireKaiSeekers();
  if (kaiClusterCd > 0) return ui.toast(`Cluster missiles reloading (${Math.ceil(kaiClusterCd)} s).`, 1000);
  const lv = sim.pallasLevel(S, 'kai_cluster'), n = sim.pallasStat(S, 'kai_cluster');
  kaiClusterCd = Math.max(1.3, 2.2 - lv * 0.25);
  const yaw = jet.yaw, dx = Math.sin(yaw), dy = Math.cos(yaw);
  sfx('drop'); sfx('zap');
  const pool = monsters.filter((m2) => !m2.hidden).map((m2) => { const ex = m2.x - me.x, ey = m2.y - me.y, d = Math.hypot(ex, ey); return { m2, d, ahead: d ? (ex * dx + ey * dy) / d : 0 }; }).filter((q) => q.d < 18 && q.ahead > -0.3)
    .sort((a, b) => (b.m2.big ? 100 : 0) + b.m2.hp * 3 - b.d - ((a.m2.big ? 100 : 0) + a.m2.hp * 3 - a.d));
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.92, 10), new THREE.MeshStandardMaterial({ color: 0xf0f4fa, roughness: 0.28, metalness: 0.35 }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0xf0c048, roughness: 0.22, metalness: 0.85 }));
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0x54f2ff }));
    body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.62; fl.position.z = -0.54; fl.visible = false; g.add(body, nose, fl);
    const side = (k - (n - 1) / 2) * 0.52, sx = me.x - dy * side, sy = me.y + dx * side;
    g.position.set(sx, jet.h - 0.2, sy); W.scene.add(g);
    const tg = pool.length ? pool[k % pool.length].m2 : null;
    if (tg) { const lk = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.82, 6), new THREE.MeshBasicMaterial({ color: 0xff9d4a, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg, t: 0, life: 3.2 }); }
    shots.push({ kind: 'missile', heavy: true, cluster: true, clusterDmg: 18 + lv * 8, clusterSubDmg: 14 + lv * 5, m: g, fl, x: sx, y: sy, h: jet.h - 0.2, vx: dx * 2.5, vy: dy * 2.5, target: tg, t: -k * 0.11, life: 3.6, trail: 0, fx: me.x + dx * 10, fy: me.y + dy * 10 });
  }
  refreshHud();
}
function fireKaiTrackingBolts() {
  if (!jet) return;
  if (kaiBoltCd > 0) return ui.toast(`Tracking bolts recharging (${Math.ceil(kaiBoltCd)} s).`, 1000);
  const lv = sim.pallasLevel(S, 'kai_bolts'), n = sim.pallasStat(S, 'kai_bolts');
  kaiBoltCd = Math.max(1.4, 2.4 - lv * 0.25);
  const yaw = jet.yaw, fdx = Math.sin(yaw), fdy = Math.cos(yaw);
  const targets = monsters.filter((m2) => !m2.hidden).map((m2) => [m2, Math.hypot(m2.x - me.x, m2.y - me.y)]).filter(([, d]) => d < 20).sort((a, b) => a[1] - b[1]).map(([m2]) => m2);
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xb668ff : 0x54f2ff, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(core, halo);
    const spread = (k - (n - 1) / 2) * 0.55, sx = me.x - fdy * spread * 0.55, sy = me.y + fdx * spread * 0.55;
    g.position.set(sx, jet.h - 0.18, sy); W.scene.add(g);
    const tg = targets.length ? targets[k % targets.length] : null;
    if (tg && k < targets.length) { const lk = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.66, 6), new THREE.MeshBasicMaterial({ color: 0x54f2ff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg, t: 0, life: 2.8 }); }
    shots.push({ kind: 'elec_bolt', m: g, x: sx, y: sy, h: jet.h - 0.18, vx: (fdx - fdy * spread * 0.45) * 9, vy: (fdy + fdx * spread * 0.45) * 9, target: tg, dmg: 16 + lv * 7, jumps: 2 + lv, t: 0, life: 3.0, trail: 0 });
  }
  if (lv >= 1) {
    const range = 26, dmg = 22 + lv * 10;
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, range, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, range, 8), new THREE.MeshBasicMaterial({ color: 0x54f2ff, transparent: true, opacity: 0.66, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(core, glow); g.position.set(me.x + fdx * range / 2, jet.h - 0.22, me.y + fdy * range / 2); g.rotation.order = 'YXZ'; g.rotation.set(Math.PI / 2, Math.atan2(fdx, fdy), 0); W.scene.add(g);
    shots.push({ kind: 'sniper_beam', m: g, core, glow, t: 0, life: 0.28 });
    for (const mon of [...monsters]) { const ex = mon.x - me.x, ey = mon.y - me.y, pr = ex * fdx + ey * fdy; if (pr > 0.3 && pr < range && Math.abs(ex * fdy - ey * fdx) < (mon.big ? 1.25 : 0.9)) { hurtMonster(mon, dmg, me.x, me.y); W.puff(mon.x, mon.y, 0x54f2ff, 12, 1.1); } }
    floatText(me.x, me.y, 'SOVEREIGN LANCE!');
  }
  W.puff(me.x, me.y, 0x54f2ff, 12, jet.h); sfx('zap'); refreshHud();
}
function fireKaiEarthlightBomb() {
  if (!jet) return;
  if (kaiBombCd > 0) return ui.toast(`Earthlight Bomb arming (${Math.ceil(kaiBombCd)} s).`, 1100);
  const lv = sim.pallasLevel(S, 'kai_cluster');
  kaiBombCd = Math.max(4.5, 8.5 - lv * 1.1);
  const yaw = jet.yaw, dx = Math.sin(yaw), dy = Math.cos(yaw);
  sfx('zap');
  const tg = monsters.filter((m2) => !m2.hidden).map((m2) => { const ex = m2.x - me.x, ey = m2.y - me.y, d = Math.hypot(ex, ey); return { m2, d, ahead: d ? (ex * dx + ey * dy) / d : 0 }; }).filter((q) => q.d < 18 && q.ahead > -0.1)
    .sort((a, b) => (b.m2.big ? 120 : 0) + b.m2.hp * 3 - b.d - ((a.m2.big ? 120 : 0) + a.m2.hp * 3 - a.d))[0];
  const g = new THREE.Group();
  const pearl = new THREE.MeshStandardMaterial({ color: 0xf0f4fa, roughness: 0.25, metalness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf0c048, roughness: 0.2, metalness: 0.88 });
  const crim = new THREE.MeshStandardMaterial({ color: 0xc82a42, roughness: 0.3, metalness: 0.45 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 1.4, 12), crim), nose = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.46, 12), gold), fl = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0x54f2ff }));
  body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.92; fl.position.z = -0.82; fl.visible = false; g.add(body, nose, fl);
  for (const z of [-0.36, 0, 0.36]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.08, 12), z ? gold : pearl); band.rotation.x = Math.PI / 2; band.position.z = z; g.add(band); }
  const h0 = jet.h - 0.3; g.position.set(me.x, h0, me.y); W.scene.add(g);
  if (tg) { const lk = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.28, 6), new THREE.MeshBasicMaterial({ color: 0xffd66b, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg.m2, t: 0, life: 4 }); }
  shots.push({ kind: 'missile', heavy: true, kaiEarthlight: true, m: g, fl, x: me.x, y: me.y, h: h0, vx: dx * 2.2, vy: dy * 2.2, target: tg ? tg.m2 : null, t: 0, life: 4, trail: 0, fx: me.x + dx * 11, fy: me.y + dy * 11 });
  me.kick = 2; ui.toast('Earthlight Bomb away!', 1200); refreshHud();
}
function kaiEarthlightBlast(x, y) {
  const lv = sim.pallasLevel(S, 'kai_cluster'), R = 6.5 + lv * 1.1, baseDmg = 45 + lv * 18;
  hitStop = 0.14; W.shake = 0.95; sfx('smash'); setTimeout(() => sfx('smash'), 90);
  let fl = $('heFlash'); if (!fl) { fl = document.createElement('div'); fl.id = 'heFlash'; document.body.appendChild(fl); } fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
  for (let k = 0; k < 3; k++) setTimeout(() => { W.puff(x, y, 0x54f2ff, 22, 0.6 + k * 0.5); W.puff(x, y, 0xffd66b, 22, 0.4 + k * 0.35); W.puff(x, y, 0xb668ff, 16, 1.3 + k * 0.5); }, k * 90);
  for (let k = 0; k < 3; k++) { const w2 = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.78, 48), new THREE.MeshBasicMaterial({ color: [0x54f2ff, 0xffd66b, 0xb668ff][k], transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); w2.rotation.x = -Math.PI / 2; w2.position.set(x, 0.1 + k * 0.05, y); W.scene.add(w2); shots.push({ kind: 'ring', m: w2, t: -k * 0.1, life: 0.75, rad: R * 0.98 }); }
  const sc = new THREE.Mesh(new THREE.CircleGeometry(R * 0.72, 32), new THREE.MeshBasicMaterial({ color: 0x15110e, transparent: true, opacity: 0.62, depthWrite: false })); sc.rotation.x = -Math.PI / 2; sc.position.set(x, 0.035, y); W.scene.add(sc); shots.push({ kind: 'scorch', m: sc, t: 0, life: 14 });
  for (const mon of [...monsters]) { const d = Math.hypot(mon.x - x, mon.y - y); if (d < R + (mon.big ? 0.6 : 0.2)) { hurtMonster(mon, baseDmg * Math.max(0.45, 1 - d / R), x, y, false, 1.8); if (!mon.pylon) { mon.state = 'stun'; mon.t = Math.max(mon.t || 0, 2.5 + lv * 0.35); } } }
  floatText(x, y, 'EARTHLIGHT!');
}
function combatReset() {
  for (const q of [...lobs, ...puddles]) W.scene.remove(q.m); lobs = []; puddles = [];
  for (const q of shots) {
    W.scene.remove(q.m);
    if (q.ring) W.scene.remove(q.ring);
    if (q.kind === 'slash_ribbon') { q.m.geometry && q.m.geometry.dispose(); q.mat && q.mat.dispose(); }
  }
  shots = [];
  for (const q of dying) W.dyn.remove(q.o); dying = [];
  if (shifting && shifting.fold) { try { shifting.fold.restore(); } catch {} } shifting = null;
  hammerCd = 0; kaiSeekerCd = 0; kaiClusterCd = 0; kaiBoltCd = 0; kaiBombCd = 0; kaiAutoMgCd = 0;
  if (laserBeam) { W.scene.remove(laserBeam); laserBeam = null; } if (jet) { W.unplace('pjet'); jet = null; } if (wingman) { if (wingman.actor) { wingman.actor.dispose(); W.actors.delete('wingman_mira'); } else W.unplace('wingman'); wingman = null; } if (me && me.group) me.group.visible = true;
  dragon = null; laserHold = 0; packT = 35 + Math.random() * 20; if (W) W.wantZoom = 0;
  { const e = $('bossBar'); if (e) e.hidden = true; }
  { const e = $('hAegis'); if (e) e.hidden = true; }
}
// The Dragon battery in the expansion's colours: its model's paint pulled toward white and blue (again when the model loads late)
function tintWhiteBlue(o) { const go = () => o.traverse((q) => { if (q.isMesh && q.material && q.material.color && !q.userData.wb) { q.material = q.material.clone(); q.material.color.lerp(new THREE.Color(0xcfe0ff), 0.55); q.userData.wb = true; } }); go(); setTimeout(go, 700); setTimeout(go, 2000); }
function dropOrb(x, y) {
  const g = new THREE.Group(), core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0x7dffb0 })), halo = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.25, depthWrite: false }));
  g.add(core, halo); g.position.set(x, 0.5, y); W.scene.add(g); shots.push({ kind: 'orb', m: g, x, y, t: 0, life: 20 });
}
// the boss bar: a wide health bar at the top of the screen while a titan or brute is close and angry
function bossBar() {
  let e = $('bossBar');
  const b = monsters.find((m2) => m2.sectorBoss && Math.hypot(m2.x - me.x, m2.y - me.y) < 22)
    || monsters.find((m2) => m2.big && m2.state !== 'wander' && Math.hypot(m2.x - me.x, m2.y - me.y) < 15);
  if (!b) { if (e) e.hidden = true; return; }
  if (!e) { e = document.createElement('div'); e.id = 'bossBar'; e.innerHTML = '<b></b><div><i></i></div>'; document.body.appendChild(e); }
  e.hidden = false;
  const nm = sim.CITY_MONSTERS[b.kind] ? sim.CITY_MONSTERS[b.kind].name.toUpperCase() : 'BOSS';
  e.firstChild.textContent = b.sectorBoss ? `AREA ${b.sectorBoss} BOSS · ${nm} (${Math.max(0, Math.ceil(b.hp))}/${b.max})` : nm;
  e.lastChild.firstChild.style.width = Math.max(0, Math.round(b.hp / b.max * 100)) + '%';
}
// Rell's FS-41K Lobster Kai aerial escort (for Sato) OR Mira Sato's Pallas HU ground support & loot collector (for Rell)
function spawnWingman() {
  if (!map || !map.city || !S.mine || S.mine.rellEscort === false) return;
  if (sim.isRell(S)) {
    const a = new Actor(W, 'wingman_mira', lookOf('kestrel'), { pallas: true, tall: 2.5 });
    a.x = me.x + 1.8; a.y = me.y + 1.2; a.dir = 1; W.actors.set('wingman_mira', a);
    wingman = { actor: a, o: a.group, kind: 'pallas_ground', ground: true, x: a.x, y: a.y, yaw: 0, beamCd: 1.0, misCd: 3.2, lootTarget: null, lootCd: 0, barkedBoss: false };
    return;
  }
  const o = W.place('wingman', 'lobster_kai', me.x + 2.5, me.y + 1.5, { scale: 1.2 });
  wingman = { o, kind: 'lobster_kai', ground: false, x: me.x + 2.5, y: me.y + 1.5, yaw: Math.PI, bank: 0, ang: 0, beamCd: 1.2, misCd: 3.0, barkedBoss: false };
}
function wingmanTick(dt) {
  if (!wingman || !map || !map.city || !S.mine) return;
  const w = wingman, ls = sim.lobsterStats(S);
  w.beamCd -= dt; w.misCd -= dt;
  if (w.ground) {
    // Captain Mira Sato on the ground in her Pallas HU: marches beside Rell, collects ground loot, and fights nearby monsters
    w.lootCd = Math.max(0, (w.lootCd || 0) - dt);
    const m = S.mine;
    // Auto-pick an unsearched spot near Rell if Mira doesn't already have a target
    if (w.lootTarget && w.lootTarget.open) w.lootTarget = null;
    if (!w.lootTarget && w.lootCd <= 0) {
      let bestSpot = null, bestD = 7.5;
      for (const sp of m.spots) {
        if (sp.open) continue;
        const sx = sp.i % m.w + 1.5, sy = Math.floor(sp.i / m.w) + (m.cells[sp.i] === 4 ? 2.5 : 1.5);
        const d = Math.hypot(sx - me.x, sy - me.y);
        if (d < bestD) { bestD = d; bestSpot = sp; }
      }
      if (bestSpot) w.lootTarget = bestSpot;
    }
    const tx = w.lootTarget ? (w.lootTarget.i % m.w + 1.5) : me.x - 1.6;
    const ty = w.lootTarget ? (Math.floor(w.lootTarget.i / m.w) + (m.cells[w.lootTarget.i] === 4 ? 2.5 : 1.5)) : me.y + 1.6;
    const dx = tx - w.x, dy = ty - w.y, dist = Math.hypot(dx, dy);
    if (dist > 22) { w.x = me.x - 1.2; w.y = me.y + 1.2; }
    else if (dist > 0.7) {
      const sp = w.lootTarget ? 6.8 : Math.min(7.5, Math.max(3.5, dist * 1.6));
      const nx = w.x + dx / dist * sp * dt, ny = w.y + dy / dist * sp * dt;
      if (!blocked(nx, w.y)) w.x = nx; if (!blocked(w.x, ny)) w.y = ny;
      if (blocked(nx, ny)) { w.x += dx / dist * sp * dt * 0.45; w.y += dy / dist * sp * dt * 0.45; }   // Pallas leaps low rubble to keep up
      w.actor.moving = true; w.actor.face(tx, ty);
    } else {
      w.actor.moving = false;
    }
    w.actor.x = w.x; w.actor.y = w.y;
    if (w.lootTarget && !w.lootTarget.open && Math.hypot(tx - w.x, ty - w.y) < 1.8) {
      const sx = w.lootTarget.i % m.w, sy = Math.floor(w.lootTarget.i / m.w);
      w.lootTarget = null; w.lootCd = 0.7;
      citySearch(sx, sy, true);
    }
  } else {
    w.ang += dt * 1.15;
    const tx = me.x + Math.cos(w.ang) * 3.4, ty = me.y + Math.sin(w.ang) * 3.4;
    const dx = tx - w.x, dy = ty - w.y, sp = Math.min(14, Math.hypot(dx, dy) * 3.5);
    const dl = Math.hypot(dx, dy) || 1;
    w.x += dx / dl * sp * dt; w.y += dy / dl * sp * dt;
    const wantYaw = Math.atan2(dx, dy);
    const dyaw = ((wantYaw - w.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    w.yaw += dyaw * Math.min(1, dt * 6);
    w.bank += (Math.max(-0.55, Math.min(0.55, -dyaw * 1.6)) - w.bank) * Math.min(1, dt * 5);
    const h = 2.55 + Math.sin(w.ang * 2.1) * 0.18;
    w.o.position.set(w.x, h, w.y);
    w.o.rotation.set(0, w.yaw + (art.hasModel('pallas_jet') ? 0 : Math.PI), w.bank, 'YXZ');   // GLB jet nose is +Z; procedural fallback nose is -Z
    if (Math.random() < 0.45) W.puff(w.x - Math.sin(w.yaw) * 0.85, w.y - Math.cos(w.yaw) * 0.85, 0xff7844, 1, h - 0.15);
  }
  const h = w.ground ? 1.55 : (2.55 + Math.sin((w.ang || 0) * 2.1) * 0.18);

  // Pick priority target within escort range (Sector Boss first, then ranged/elites, then nearest)
  let best = null, bs = -1e9;
  for (const mon of monsters) {
    if (mon.hidden) continue;
    const d = Math.hypot(mon.x - me.x, mon.y - me.y);
    if (d > ls.range) continue;
    const sc = (mon.sectorBoss ? 120 : mon.big ? 60 : mon.ranged ? 25 : 0) + (mon.elite ? 15 : 0) - d * 2;
    if (sc > bs) { bs = sc; best = mon; }
  }
  if (!best) return;
  if (best.sectorBoss && !w.barkedBoss) {
    w.barkedBoss = true;
    const who = sim.isRell(S) ? 'Mira' : 'Rell';
    ui.toast(`${who}: "Boss sighted — ${sim.CITY_MONSTERS[best.kind].name}! Keep moving, I've got your six!"`, 4000);
  }
  if (w.beamCd <= 0) {
    w.beamCd = ls.beamCd;
    const bx = best.x - w.x, by = best.y - w.y, len = Math.hypot(bx, by) || 1;
    const bg = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 6), new THREE.MeshBasicMaterial({ color: 0xfff0d8 }));
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, len, 8), new THREE.MeshBasicMaterial({ color: w.kind === 'lobster_kai' ? 0xff503c : 0x7df4ff, transparent: true, opacity: 0.65, depthWrite: false }));
    bg.add(core, outer);
    bg.position.set(w.x + bx / 2, (h + 0.9) / 2, w.y + by / 2);
    bg.rotation.order = 'YXZ';
    bg.rotation.set(Math.PI / 2, Math.atan2(bx, by), 0);
    W.scene.add(bg);
    shots.push({ kind: 'sniper_beam', m: bg, glow: outer, t: 0, life: 0.2 });
    hurtMonster(best, ls.beamDmg, w.x, w.y);
    W.puff(best.x, best.y, w.kind === 'lobster_kai' ? 0xff503c : 0x7df4ff, 6, 0.9);
  }
  if (w.misCd <= 0) {
    w.misCd = ls.missileCd;
    const bx = best.x - w.x, by = best.y - w.y, len = Math.hypot(bx, by) || 1;
    for (const side of [-0.5, 0.5]) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 6), new THREE.MeshStandardMaterial({ color: 0xf4eee4 }));
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 6), new THREE.MeshStandardMaterial({ color: 0xc8242c }));
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff8a3a }));
      body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.22; fl.position.z = -0.2; g.add(body, nose, fl);
      const sx = w.x - by / len * side, sy = w.y + bx / len * side;
      g.position.set(sx, h - 0.15, sy); W.scene.add(g);
      shots.push({ kind: 'missile', m: g, x: sx, y: sy, h: h - 0.15, vx: (bx / len - by / len * side * 0.4) * 6, vy: (by / len + bx / len * side * 0.4) * 6, target: best, customDmg: ls.missileDmg, t: 0, life: 3.0, trail: 0 });
    }
    sfx('zap');
  }
}
function dmgNumber(mon, dmg) { const v = Math.round(dmg * 10) / 10; if (v > 0) floatText(mon.x + (Math.random() - 0.5) * 0.4, mon.y - 0.2, `-${v}`); }
function boom(x, y, rad, dmg, color = 0xffa040, from = 'pallas') {
  if (dmg >= 4) hitStop = Math.max(hitStop, 0.07);
  W.puff(x, y, color, 16, 0.5); W.puff(x, y, 0x5a5048, 10, 1.1); W.puff(x, y, 0xfff2b8, 6, 0.3); W.shake = Math.max(W.shake || 0, 0.16 + rad * 0.04); sfx('smash');
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.42, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.08, y); W.scene.add(ring); shots.push({ kind: 'ring', m: ring, t: 0, life: 0.35, rad });
  if (rad > 0.5) { const sc = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.55, 18), new THREE.MeshBasicMaterial({ color: 0x1a1612, transparent: true, opacity: 0.5, depthWrite: false })); sc.rotation.x = -Math.PI / 2; sc.position.set(x, 0.03, y); W.scene.add(sc); shots.push({ kind: 'scorch', m: sc, t: 0, life: 9 }); }   // a scorch mark that fades
  for (const mon of [...monsters]) { const d = Math.hypot(mon.x - x, mon.y - y); if (d < rad + (mon.big ? 0.5 : 0.2)) hurtMonster(mon, dmg * (d < rad * 0.5 ? 1 : 0.6), x, y); }
}
// the beam laser: while Space is held, a beam from the arm to the first creature (or wall) along the aim, 8 tiles
function laserTick(dt) {
  if (keys.has('Space')) laserHold = Math.max(laserHold, 0.1);
  laserHold -= dt; const on = laserHold > 0 && weapon === 'laser' && !jet && sim.pallasLevel(S, 'laser');
  if (!on) { if (laserBeam) { W.scene.remove(laserBeam); laserBeam = null; } return; }
  let [dx, dy] = DIRV[me.dir], best = null, bs = 0.5;
  for (const mon of monsters) { const ex = mon.x - me.x, ey = mon.y - me.y, d = Math.hypot(ex, ey); if (d > 8 || !d) continue; const c = (ex * dx + ey * dy) / d; if (c > 0.6 && c - d * 0.03 > bs) { bs = c - d * 0.03; best = mon; } }
  if (best) { dx = best.x - me.x; dy = best.y - me.y; me.face(best.x, best.y); } const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  let len = 8, hit = null;
  for (let k = 0.3; k < 8; k += 0.15) { const x = me.x + dx * k, y = me.y + dy * k; if (map.solid(x, y)) { len = k; break; } const m2 = monsters.find((q) => Math.hypot(q.x - x, q.y - y) < (q.big ? 0.75 : 0.5)); if (m2) { len = k; hit = m2; break; } }
  if (!laserBeam) { laserBeam = new THREE.Group(); const core = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 8), new THREE.MeshBasicMaterial({ color: 0x7df4ff, transparent: true, opacity: 0.45, depthWrite: false })); laserBeam.add(core, glow); W.scene.add(laserBeam); }
  laserBeam.position.set(me.x + dx * len / 2, 1.45, me.y + dy * len / 2); laserBeam.scale.set(1 + Math.random() * 0.4, len, 1 + Math.random() * 0.4); laserBeam.rotation.set(Math.PI / 2, 0, -Math.atan2(dx, dy)); laserBeam.rotation.order = 'YXZ'; laserBeam.rotation.set(Math.PI / 2, Math.atan2(dx, dy), 0);
  me.swing = Math.max(me.swing || 0, 0.4);
  if ((laserNum -= dt) <= 0) { laserNum = 0.07; W.puff(me.x + dx * len, me.y + dy * len, hit ? 0xfff2b8 : 0x9ff4ff, 2, 0.9); }
  if (hit) hurtMonster(hit, sim.pallasStat(S, 'laser') * dt, me.x, me.y, true);
}
// seeker missiles: a volley from the shoulder pods; each picks its own creature and turns after it
function fireMissiles() {
  if (missileCd > 0) return; missileCd = 1.15; const n = sim.pallasStat(S, 'missiles'); sfx('zap');
  const targets = monsters.map((m2) => [m2, Math.hypot(m2.x - me.x, m2.y - me.y)]).filter(([, d]) => d < 13).sort((a, b) => a[1] - b[1]).map(([m2]) => m2);
  const [dx, dy] = DIRV[me.dir];
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 6), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.4 })), nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 6), new THREE.MeshStandardMaterial({ color: 0xc8342c })), fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.24; fl.position.z = -0.22; g.add(body, nose, fl);
    const side = k % 2 ? 1 : -1, sx = me.x - dy * 0.35 * side, sy = me.y + dx * 0.35 * side; g.position.set(sx, 1.7, sy); W.scene.add(g);
    const tg = targets[k % Math.max(1, targets.length)]; if (tg && k < targets.length) { const lk = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 4), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg, t: 0, life: 3 }); }   // a lock-on mark
    shots.push({ kind: 'missile', m: g, x: sx, y: sy, h: 1.7, vx: (dx - dy * side * 0.8) * 4, vy: (dy + dx * side * 0.8) * 4, target: targets[k % Math.max(1, targets.length)] || null, t: 0, life: 3.2, trail: 0 });
  }
  me.swing = 1; me.kick = 1.6;
}
// Earthlight bombs from the jet (owner 2026-11-23: in Earthlight the 'bomb' is a big ship-attack missile): each drops from the
// belly, lights, and streaks for the heaviest creature ahead (a boss first), turning slowly; a big burst where it strikes.
// The Sky Hammer (2026-11-24): one huge high-explosive missile, crimson with yellow hazard bands and a red flame. It leaves
// the jet's belly, lights, and streaks for the biggest creature ahead (a boss first) or straight on 10 tiles;
// then a white flash, two shockwaves and a wide scorch: 30 damage at the heart, about a third at the 5.5-tile edge. From the
// jet only, like the Earthlight bombs (the blast never touches Sato), one every 10 s.
function fireMortar() {
  if (hammerCd > 0) return ui.toast(`Siege mortar reloading (${Math.ceil(hammerCd)} s).`, 1000);
  hammerCd = 4.5;
  const dmg = sim.pallasStat(S, 'mortar'), [dx, dy] = DIRV[me.dir];
  const tg = monsters.map((m2) => ({ m2, d: Math.hypot(m2.x - me.x, m2.y - me.y) })).filter((q) => q.d > 1.5 && q.d < 16)
    .sort((a, b) => (b.m2.big ? 100 : 0) + b.m2.hp * 2 - b.d - ((a.m2.big ? 100 : 0) + a.m2.hp * 2 - a.d))[0];
  const tx = tg ? tg.m2.x : me.x + dx * 9, ty = tg ? tg.m2.y : me.y + dy * 9;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0b8 })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.55, depthWrite: false })));
  g.position.set(me.x, 1.5, me.y); W.scene.add(g);
  // Pulsing ground target reticle ring where the mortar shell will land
  const ret = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 32), new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
  ret.rotation.x = -Math.PI / 2; ret.position.set(tx, 0.08, ty); W.scene.add(ret);
  shots.push({ kind: 'fade', m: ret, t: 0, life: 0.75 });
  shots.push({ kind: 'shell', m: g, x0: me.x, y0: me.y, x: tx, y: ty, t: 0, life: 0.72, customDmg: dmg, customRad: 3.3 });
  W.puff(me.x, me.y, 0xffd36a, 14, 1.9); me.kick = 1.6; sfx('smash'); refreshHud();
}
function dropHammer() {
  if (!jet) {
    if (sim.pallasLevel(S, 'mortar')) return fireMortar();
    return ui.toast('The Sky Hammer fires from the jet: T to fold into it first (or fit a Siege Mortar for mech B).', 2600);
  }
  const hLv = sim.pallasLevel(S, 'hammer');
  if (!hLv) return ui.toast('No Sky Hammer fitted. Vashti\'s refit gantry has one.', 2600);
  if (hammerCd > 0) return ui.toast(`The Sky Hammer is reloading (${Math.ceil(hammerCd)} s).`, 1200);
  hammerCd = [10, 10, 7.5, 5.5][hLv] || 10; const yaw = jet ? jet.yaw : [0, Math.PI, -Math.PI / 2, Math.PI / 2][me.dir], dx = Math.sin(yaw), dy = Math.cos(yaw); sfx('zap');
  const tg = monsters.map((m2) => { const ex = m2.x - me.x, ey = m2.y - me.y, d = Math.hypot(ex, ey); return { m2, d, ahead: d ? (ex * dx + ey * dy) / d : 0 }; }).filter((q) => q.d < 16 && q.ahead > 0)
    .sort((a, b) => (b.m2.big ? 100 : 0) + b.m2.hp * 3 - b.d - ((a.m2.big ? 100 : 0) + a.m2.hp * 3 - a.d))[0];
  const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xb8182a, roughness: 0.35, metalness: 0.3 }), yel = new THREE.MeshStandardMaterial({ color: 0xf2c418 }), blk = new THREE.MeshStandardMaterial({ color: 0x1e1c1a });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.3, 12), red), nose = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 12), blk), fl = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a1a }));
  body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.86; fl.position.z = -0.75; fl.visible = false; g.add(body, nose, fl);
  for (const z of [-0.35, 0, 0.35]) { const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), z ? yel : blk); b2.rotation.x = Math.PI / 2; b2.position.z = z; g.add(b2); }
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.32), yel); fin.position.set(Math.sin(a) * 0.18, Math.cos(a) * 0.18, -0.5); fin.rotation.z = -a; g.add(fin); }
  const h0 = jet ? jet.h - 0.3 : 1.9; g.position.set(me.x, h0, me.y); W.scene.add(g);
  if (tg) { const lk = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.15, 6), new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg.m2, t: 0, life: 4 }); }
  shots.push({ kind: 'missile', heavy: true, hammer: true, m: g, fl, x: me.x, y: me.y, h: h0, vx: dx * 2, vy: dy * 2, target: tg ? tg.m2 : null, t: 0, life: 4, trail: 0, fx: me.x + dx * 10, fy: me.y + dy * 10 });
  me.kick = 2; ui.toast('Sky Hammer away!', 1200); refreshHud();
}
function hammerBlast(x, y) {
  const hLv = sim.pallasLevel(S, 'hammer'), R = [5.5, 5.5, 7.7, 9.8][hLv] || 5.5, baseDmg = [30, 30, 48, 72][hLv] || 30;
  hitStop = 0.12; W.shake = 0.85; sfx('smash'); setTimeout(() => sfx('smash'), 90);
  let fl = $('heFlash'); if (!fl) { fl = document.createElement('div'); fl.id = 'heFlash'; document.body.appendChild(fl); } fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');   // a white flash
  for (let k = 0; k < 3; k++) setTimeout(() => { W.puff(x, y, 0xfff2b8, 24, 0.6 + k * 0.5); W.puff(x, y, 0xff8a3a, 20, 0.4 + k * 0.3); W.puff(x, y, 0x4a4038, 18, 1.4 + k * 0.6); }, k * 90);
  for (let k = 0; k < 2; k++) { const w2 = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.7, 48), new THREE.MeshBasicMaterial({ color: k ? 0xfff2b8 : 0xff8a3a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); w2.rotation.x = -Math.PI / 2; w2.position.set(x, 0.1 + k * 0.05, y); W.scene.add(w2); shots.push({ kind: 'ring', m: w2, t: -k * 0.12, life: 0.7, rad: R * 0.95 }); }
  const sc = new THREE.Mesh(new THREE.CircleGeometry(R * 0.7, 32), new THREE.MeshBasicMaterial({ color: 0x15110e, transparent: true, opacity: 0.6, depthWrite: false })); sc.rotation.x = -Math.PI / 2; sc.position.set(x, 0.035, y); W.scene.add(sc); shots.push({ kind: 'scorch', m: sc, t: 0, life: 14 });
  for (const mon of [...monsters]) { const d = Math.hypot(mon.x - x, mon.y - y); if (d < R + (mon.big ? 0.6 : 0.2)) { hurtMonster(mon, baseDmg * Math.max(0.4, 1 - d / R), x, y); if (hLv >= 2 && !mon.pylon) { mon.state = 'stun'; mon.t = Math.max(mon.t || 0, hLv >= 3 ? 3.0 : 2.0); } } }
  floatText(x, y, hLv >= 3 ? 'APEX BOOM!' : 'BOOM!');
}
function dropBombs() {
  if (bombCd > 0) return; bombCd = 1.3; const n = sim.pallasStat(S, 'bombs'), yaw = jet ? jet.yaw : [0, Math.PI, -Math.PI / 2, Math.PI / 2][me.dir], dx = Math.sin(yaw), dy = Math.cos(yaw); sfx('drop');
  const pool = monsters.map((m2) => { const ex = m2.x - me.x, ey = m2.y - me.y, d = Math.hypot(ex, ey); return { m2, d, ahead: d ? (ex * dx + ey * dy) / d : 0 }; }).filter((q) => q.d < 15 && q.ahead > -0.2)
    .sort((a, b) => (b.m2.big ? 100 : 0) + b.m2.hp * 3 - b.d - ((a.m2.big ? 100 : 0) + a.m2.hp * 3 - a.d));
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xe9eef3, roughness: 0.35, metalness: 0.2 }), body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 10), white), nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0x3a6ab8 })), fl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    body.rotation.x = nose.rotation.x = Math.PI / 2; nose.position.z = 0.6; fl.position.z = -0.52; fl.visible = false; g.add(body, nose, fl);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.2), white); fin.position.set(Math.sin(a) * 0.12, Math.cos(a) * 0.12, -0.36); fin.rotation.z = -a; g.add(fin); }
    const side = (k - (n - 1) / 2) * 0.5, sx = me.x - dy * side, sy = me.y + dx * side; g.position.set(sx, 1.8, sy); W.scene.add(g);
    const tg = pool.length ? pool[k % pool.length].m2 : null;
    if (tg) { const lk = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 4), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); lk.rotation.x = -Math.PI / 2; W.scene.add(lk); shots.push({ kind: 'lock', m: lk, target: tg, t: 0, life: 3 }); }
    shots.push({ kind: 'missile', heavy: true, m: g, fl, x: sx, y: sy, h: 1.8, vx: dx * 2, vy: dy * 2, target: tg, t: -k * 0.15, life: 3.6, trail: 0, fx: me.x + dx * 9, fy: me.y + dy * 9 });
  }
}
// the Dragon battery: G sets it in front; it lobs a heavy shell every 2.2 s at a creature 2-12 tiles off
function placeDragon() {
  if (!sim.pallasLevel(S, 'dragon')) return ui.toast('No Dragon battery yet. Vashti\'s refit gantry can send one up.', 3000);
  if (dragonCd > 0) return ui.toast('The Dragon is still folding up.', 900);
  dragonCd = 4; if (dragon) W.unplace('dragon');
  const [dx, dy] = DIRV[me.dir]; let x = me.x + dx * 1.1, y = me.y + dy * 1.1; if (blocked(x, y)) { x = me.x; y = me.y; }
  dragon = { x, y, o: W.place('dragon', 'dragon_battery', x, y), cd: 1.2 }; tintWhiteBlue(dragon.o);
  for (const [rad, col] of [[2, 0xff6a5a], [12, 0x7df4ff]]) { const rg = new THREE.Mesh(new THREE.RingGeometry(rad - 0.06, rad + 0.06, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })); rg.rotation.x = -Math.PI / 2; rg.position.set(x, 0.06, y); W.scene.add(rg); shots.push({ kind: 'fade', m: rg, t: 0, life: 2.2 }); } W.puff(x, y, 0xc9c2b0, 12, 0.3); W.shake = 0.12; sfx('drop'); ui.toast('Dragon battery set. Stand back.', 1200);   // its reach, for a moment
}
// T: fold into the jet or land again. The shapeshift is animated (2026-11-23): the Pallas crouches and folds (legs up, arms
// back, wings out), flashes, and the jet lifts off its spot; landing, the jet settles, flashes, and the Pallas unfolds.
let shifting = null;
function toggleJet() {
  if (!map.city || !S.mine || cityTowing || shifting) return; if (jetCd > 0) return; jetCd = 1.2;
  if (sim.isRell(S)) return ui.toast('The FS-41K Lobster Kai is an atmospheric fighter — it cannot transform into a walking HU. Mira\'s Pallas handles ground salvage!', 3200);
  if (jet) {
    const sx = me.x, sy = me.y, j0 = jet; jet = null; const ok = canStand(sx, sy); jet = j0; if (!ok) return ui.toast('Find open ground to land on.', 1600);
    shifting = { kind: 'down', t: 0, h0: jet.h }; sfx('zap'); return;
  }
  try { shifting = { kind: 'up', t: 0, fold: pallasFold(me) }; } catch { shifting = null; jet = jetObj(); }
  sfx('zap');
  const mNow = sim.activeMech(S);
  ui.toast(mNow === 'hyperion_kai' ? 'Hyperion Kai Plane: Auto-MG active · Space Overdrive · B Cluster Missiles · X Tracking Bolts · N Earthlight Bomb · T lands.' : mNow === 'hyperion' ? 'Hyperion Jet: Space fires autolock machine guns, B fires homing electricity bolts, T lands.' : 'Jet form: Space fires Earthlight bombs, T lands. Searching needs your feet on the ground.', 3000); refreshHud();
}
function shiftTick(dt) {
  const q = shifting; if (!q) return; q.t += dt;
  if (q.kind === 'up') {
    const k = q.t / 0.6; try { q.fold.pose(Math.min(1, k * 1.15), Math.max(0, (k - 0.55) / 0.45)); } catch {}
    if (k > 0.3 && Math.random() < 0.3) W.puff(me.x + (Math.random() - 0.5) * 0.8, me.y, 0xdfe6ea, 1, 0.3);
    if (k >= 1) { try { q.fold.restore(); } catch {} W.puff(me.x, me.y, 0xffffff, 18, 1.0); W.puff(me.x, me.y, 0x8ff4ff, 10, 1.1); W.shake = 0.12; jet = jetObj(); jet.h = 0.9; jet.rising = true; shifting = null; refreshHud(); }
  } else if (q.kind === 'down') {
    const k = Math.min(1, q.t / 0.35); if (jet) jet.h = q.h0 + (0.7 - q.h0) * k;
    if (k >= 1) { W.unplace('pjet'); jet = null; W.puff(me.x, me.y, 0xffffff, 16, 0.6); W.puff(me.x, me.y, 0x9fd8ee, 10, 0.2); W.shake = 0.1; me.group.visible = true;
      try { const fold = pallasFold(me); fold.pose(1, 1); shifting = { kind: 'unfold', t: 0, fold }; } catch { shifting = null; }
      const mNow = sim.activeMech(S);
      ui.toast(mNow === 'hyperion_kai' ? 'Hyperion Kai unfolds and lands.' : mNow === 'hyperion' ? 'Hyperion unfolds and lands.' : 'The Pallas unfolds and lands.', 1200); refreshHud(); }
  } else if (q.kind === 'unfold') {
    const k = 1 - q.t / 0.5; try { q.fold.pose(Math.max(0, k), Math.max(0, k * 1.4 - 0.4)); } catch {}
    if (k <= 0) { try { q.fold.restore(); } catch {} shifting = null; }
  }
}
function jetObj() {
  const rell = sim.isRell(S), m = !rell ? sim.activeMech(S) : 'pallas', hyp = m === 'hyperion', kai = m === 'hyperion_kai';
  const o = W.place('pjet', rell ? 'lobster_kai' : kai ? 'hyperion_kai_jet' : hyp ? 'hyperion_jet' : 'pallas_jet', me.x, me.y, { scale: 1.4 });
  me.group.visible = false;
  return { o, hyp, kai, rellJet: rell, yaw: [0, Math.PI, -Math.PI / 2, Math.PI / 2][me.dir] ?? 0, bank: 0, t: 0, h: 2.2 };
}
// a red warning on the ground while a creature winds up: where the lunge will go, or the titan's slam ring
// Lobbed shots (a spitter's glob, the warden's mortar): a red ring where each will land, then the blast; a glob leaves a
// pool of bile for a few seconds. Up in the jet none of it reaches her.
let lobs = [], puddles = [];
function lobAt(x, y, rad, t, mon, puddle = false) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.1, 1, 32), new THREE.MeshBasicMaterial({ color: puddle ? 0xb8f04a : 0xff3a2a, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.07, y); m.scale.setScalar(rad * 0.3); W.scene.add(m); lobs.push({ x, y, rad, t, t0: t, mon, puddle, m });
}
function lobsTick(dt) {
  for (let i = lobs.length - 1; i >= 0; i--) {
    const l = lobs[i]; l.t -= dt; const k = 1 - Math.max(0, l.t) / l.t0; l.m.scale.setScalar(l.rad * (0.3 + 0.7 * k)); l.m.material.opacity = 0.25 + 0.4 * k;
    if (l.t > 0) continue;
    W.scene.remove(l.m); lobs.splice(i, 1); W.puff(l.x, l.y, l.puddle ? 0xb8f04a : 0xffa040, 14, 0.6); W.puff(l.x, l.y, 0x5a5048, 8, 0.9); W.shake = Math.max(W.shake || 0, l.puddle ? 0.08 : 0.2); sfx(l.puddle ? 'drop' : 'smash');
    if (!jet && Math.hypot(me.x - l.x, me.y - l.y) < l.rad && l.mon) { l.mon.lobHit = true; satoHit(l.x, l.y, l.mon); l.mon.lobHit = false; }
    if (l.puddle) { const p = new THREE.Mesh(new THREE.CircleGeometry(l.rad * 0.9, 20), new THREE.MeshBasicMaterial({ color: 0x9ae03a, transparent: true, opacity: 0.55, depthWrite: false })); p.rotation.x = -Math.PI / 2; p.position.set(l.x, 0.05, l.y); W.scene.add(p); puddles.push({ x: l.x, y: l.y, rad: l.rad * 0.9, t: 6, m: p }); }
  }
  for (let i = puddles.length - 1; i >= 0; i--) { const p = puddles[i]; p.t -= dt; p.m.material.opacity = Math.min(0.55, p.t * 0.4); if (p.t <= 0) { W.scene.remove(p.m); puddles.splice(i, 1); } }
}
function telegraph(mon) {
  const on = mon.state === 'windup' || mon.state === 'slam';
  if (!on) { if (mon.tele) mon.tele.visible = false; return; }
  if (!mon.tele) { const geo = mon.titan || mon.burrow ? new THREE.RingGeometry(0.1, 1, 40) : new THREE.PlaneGeometry(0.5, 1); geo.rotateX(-Math.PI / 2); if (!mon.titan && !mon.burrow) geo.translate(0, 0, 0.5); mon.tele = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })); W.scene.add(mon.tele); }
  const k = mon.burrow ? 1 - Math.max(0, mon.t) / 0.75 : mon.titan ? 1 - Math.max(0, mon.t) / 1.1 : 1 - Math.max(0, mon.t) / (mon.leaper ? 0.6 : mon.big ? 0.8 : 0.5);
  mon.tele.visible = true; mon.tele.position.set(mon.x, 0.06, mon.y); mon.tele.material.opacity = 0.25 + 0.35 * k;
  if (mon.burrow) mon.tele.scale.setScalar(1.5 * (0.4 + 0.6 * k)); else if (mon.titan) mon.tele.scale.setScalar(2.6 * (0.4 + 0.6 * k)); else { mon.tele.rotation.y = Math.atan2(mon.lx, mon.ly); mon.tele.scale.set(1, 1, mon.leaper ? 4.2 : mon.big ? 2 : 1.6); }
}
// the scrap titan: closes in slowly; up close it raises both fists and slams (a red ring: get out of it); at range it hurls scrap
function titanThink(mon, dt, d, ex, ey) {
  mon.shotT -= dt;
  if (mon.state === 'slam') { if (mon.t <= 0) { mon.state = 'rest'; mon.t = 1.2; boom(mon.x, mon.y, 0.01, 0, 0xc8b090, 'titan'); W.shake = 0.35; if (d < 2.6 && !jet) satoHit(mon.x, mon.y, mon); } return; }
  if (mon.state === 'rest' || mon.state === 'stun') { if (mon.t <= 0) mon.state = 'chase'; return; }
  if (d > (mon.sight || 9) + 4) { mon.state = 'wander'; return; } if (d < (mon.sight || 9)) mon.state = 'chase';
  if (mon.state !== 'chase') return;
  if (d < 3 && !jet) { mon.state = 'slam'; mon.t = 1.1; floatText(mon.x, mon.y, 'SLAM!'); return; }
  if (mon.warden && !mon.called && mon.hp < mon.max / 2) { mon.called = true; floatText(mon.x, mon.y, 'ESCORT!'); sfx('bad'); for (let k = 0; k < 3; k++) { const r = sim.citySpawnFrom(S, mon.ref.id); if (r.ok) cityMonsterObj(r.ref).state = 'chase'; } }   // at half hull it calls three drones
  if (mon.warden && d < 13 && mon.shotT <= 0 && (mon.vol = (mon.vol || 0) + 1) % 2 && !jet) { mon.shotT = 3; floatText(mon.x, mon.y, 'BARRAGE!'); lobAt(me.x, me.y, 1.5, 1.2, mon); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.random(), r2 = 1.8 + Math.random() * 1.6; lobAt(me.x + Math.cos(a) * r2, me.y + Math.sin(a) * r2, 1.3, 1.4 + k * 0.2, mon); } return; }   // every other volley: mortar shells round where she stands
  if (d < 10 && mon.shotT <= 0) { mon.shotT = 3.2; for (const a of [-0.25, 0, 0.25]) { const c = Math.cos(a), s2 = Math.sin(a); spawnBolt(mon.x, mon.y, ex * c - ey * s2, ex * s2 + ey * c, 'enemy'); bolts.at(-1).mon = mon; } }
  const sp = mon.spd || 0.6, nx = mon.x + ex / d * sp * dt, ny = mon.y + ey / d * sp * dt; if (!blocked(nx, mon.y) && !inCamp(nx, mon.y)) mon.x = nx; if (!blocked(mon.x, ny) && !inCamp(mon.x, ny)) mon.y = ny;
  if (mon.o.userData.is3d) mon.o.rotation.y = Math.atan2(ex, ey);
}
function weaponsTick(dt) {
  missileCd -= dt; bombCd -= dt; hammerCd -= dt; sniperCd -= dt; ringCd -= dt; mgCd -= dt; elecCd -= dt; kaiSeekerCd -= dt; kaiClusterCd -= dt; kaiBoltCd -= dt; kaiBombCd -= dt; dragonCd -= dt; jetCd -= dt;
  if (map && map.city) {
    const cdSig = `${Math.max(0, Math.ceil(hammerCd))}|${Math.max(0, Math.ceil(ringCd))}|${Math.max(0, Math.ceil(elecCd))}|${Math.max(0, Math.ceil(kaiSeekerCd))}|${Math.max(0, Math.ceil(kaiClusterCd))}|${Math.max(0, Math.ceil(kaiBoltCd))}|${Math.max(0, Math.ceil(kaiBombCd))}`;
    if (cdSig !== weaponsTick._cdSig) { weaponsTick._cdSig = cdSig; wpnDock(true); }
  }
  const nanLv = sim.pallasStat(S, 'nanite') || 0;
  if (nanLv > 0 && map && map.city && S.mine && S.mine.hull > 0 && S.mine.hull < S.mine.hullMax) {
    weaponsTick._nanT = (weaponsTick._nanT || 0) + dt;
    if (weaponsTick._nanT >= 2) { weaponsTick._nanT = 0; S.mine.hull = Math.min(S.mine.hullMax, S.mine.hull + nanLv); hullBar(true); }
  }
  // Regenerating Aegis Energy Shield tick + live WebGL2 shader sync (both Robot and Plane modes)
  if (map && map.city && S.mine && S.mine.aegisMax > 0) {
    const ar = sim.tickAegis(S, dt);
    if (ar.changed) hullBar(true);
    const ratio = S.mine.aegis / S.mine.aegisMax;
    if (me && me.body && me.body.userData && me.body.userData.aegis) me.body.userData.aegis.setState(ratio, ar.recharging, !jet);
    if (jet && jet.o && jet.o.userData && jet.o.userData.aegis) jet.o.userData.aegis.setState(ratio, ar.recharging, true);
  }
  tickKaiAutoMG(dt);
  laserTick(dt); shiftTick(dt); wingmanTick(dt);
  if (jet && jet.rising) { jet.h = Math.min(2.2, jet.h + dt * 4); if (jet.h >= 2.2) jet.rising = false; }
  W.wantZoom = jet ? 0.45 : 0;
  bossBar();
  if (jet) {                                                               // the jet hangs over Sato's spot, turning and banking as she flies
    jet.t += dt; const moving = me.moving, want = moving ? [0, Math.PI, -Math.PI / 2, Math.PI / 2][me.dir] : jet.yaw;
    let dyaw = ((want - jet.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; jet.yaw += dyaw * Math.min(1, dt * 6); jet.bank += (Math.max(-0.6, Math.min(0.6, -dyaw * 1.5)) - jet.bank) * Math.min(1, dt * 5);
    const o = jet.o; o.position.set(me.x, jet.h + (jet.rising || shifting ? 0 : Math.sin(jet.t * 2.2) * 0.12), me.y); o.rotation.set(0, jet.yaw + (jet.kai || art.hasModel('pallas_jet') ? 0 : Math.PI), jet.bank, 'YXZ');   // Hyperion Kai Plane & GLB jet nose is +Z; legacy procedural fallback nose is -Z
    if (o.userData && o.userData.onUpdate) o.userData.onUpdate(dt, W.t || 0, jet);
    if (moving && Math.random() < 0.5) W.puff(me.x - Math.sin(jet.yaw) * 0.9, me.y - Math.cos(jet.yaw) * 0.9, jet.kai ? 0x54f2ff : jet.hyp ? 0x6effb0 : 0x9fd8ee, 1, jet.h - 0.2);
  }
  if (dragon) {
    dragon.cd -= dt; let best = null, bd = 0;
    for (const mon of monsters) { const d = Math.hypot(mon.x - dragon.x, mon.y - dragon.y); if (d >= 2 && d <= 12) { const score = (mon.big ? 30 : 0) + mon.hp * 2 - d; if (!best || score > bd) { best = mon; bd = score; } } }
    if (best) { dragon.o.rotation.y = Math.atan2(best.x - dragon.x, best.y - dragon.y);
      if (dragon.cd <= 0) { dragon.cd = 2.2; const sh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd36a })); sh.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.4, depthWrite: false })));
        W.scene.add(sh); const tx = best.x + (best.x - (best.px ?? best.x)) * 8, ty = best.y + (best.y - (best.py ?? best.y)) * 8; shots.push({ kind: 'shell', m: sh, x0: dragon.x, y0: dragon.y, x: tx, y: ty, t: 0, life: 0.9 }); W.puff(dragon.x, dragon.y, 0xfff2b8, 8, 1.1); W.shake = Math.max(W.shake || 0, 0.08); sfx('smash'); } }
  }
  for (const mon of monsters) { mon.px = mon.x; mon.py = mon.y; }
  for (let i = shots.length - 1; i >= 0; i--) {
    const q = shots[i]; q.t += dt; let done = q.t >= q.life;
    if (q.kind === 'ring') { const k = q.t / q.life; q.m.scale.setScalar(1 + k * q.rad * 3.2); q.m.material.opacity = 0.9 * (1 - k); }
    else if (q.kind === 'slash_ribbon') {
      const k = Math.min(1, q.t / q.life);
      q.mat.uniforms.uProgress.value = k;
      q.mat.uniforms.uTime.value = W.t || 0;
      if (done) { q.m.geometry && q.m.geometry.dispose(); q.mat && q.mat.dispose(); }
    }
    else if (q.kind === 'sniper_beam') {
      const k = q.t / q.life;
      q.glow.material.opacity = 0.55 * (1 - k);
      if (q.halo) q.halo.material.opacity = 0.35 * (1 - k);
      q.m.scale.set(1 - k * 0.7, 1, 1 - k * 0.7);
    } else if (q.kind === 'beam_ring') {
      const k = Math.min(1, q.t / q.life), rNow = 0.8 + k * (q.maxR - 0.8);
      q.m.scale.setScalar(rNow);
      q.outer.material.opacity = 0.92 * (1 - k * 0.85);
      q.inner.material.opacity = 0.65 * (1 - k);
      for (const mon of [...monsters]) {
        if (q.hitSet.has(mon)) continue;
        const d = Math.hypot(mon.x - q.x, mon.y - q.y);
        if (d <= rNow + (mon.big ? 0.5 : 0.25)) {
          q.hitSet.add(mon);
          hurtMonster(mon, q.dmg, q.x, q.y);
          W.puff(mon.x, mon.y, 0x6effb0, 8, 1.0);
        }
      }
    } else if (q.kind === 'mg_bolt') {
      if (q.target && monsters.includes(q.target)) {
        const ax = q.target.x - q.x, ay = q.target.y - q.y, al = Math.hypot(ax, ay) || 1;
        q.vx = ax / al * 24; q.vy = ay / al * 24;
      }
      q.x += q.vx * dt; q.y += q.vy * dt; q.h = Math.max(0.7, q.h - dt * 2.2);
      q.m.position.set(q.x, q.h, q.y); q.m.rotation.set(Math.PI / 2, Math.atan2(q.vx, q.vy), 0);
      const hm = monsters.find((m2) => Math.hypot(m2.x - q.x, m2.y - q.y) < (m2.big ? 0.85 : 0.55));
      if (hm) { hurtMonster(hm, q.dmg, q.x, q.y); W.puff(q.x, q.y, 0x9effb8, 5, 0.9); done = true; }
    } else if (q.kind === 'elec_bolt') {
      if (q.target && !monsters.includes(q.target)) q.target = monsters.reduce((b, m2) => (Math.hypot(m2.x - q.x, m2.y - q.y) < (b ? Math.hypot(b.x - q.x, b.y - q.y) : 14) ? m2 : b), null);
      const sp = Math.min(18, 9 + q.t * 14);
      if (q.target) { const ax = q.target.x - q.x, ay = q.target.y - q.y, al = Math.hypot(ax, ay) || 1, vl = Math.hypot(q.vx, q.vy) || 1, turn = Math.min(1, dt * 10); q.vx = q.vx / vl * (1 - turn) + ax / al * turn; q.vy = q.vy / vl * (1 - turn) + ay / al * turn; }
      const vl = Math.hypot(q.vx, q.vy) || 1; q.vx = q.vx / vl * sp; q.vy = q.vy / vl * sp; q.x += q.vx * dt; q.y += q.vy * dt; q.h += ((q.target ? 0.9 : 1.3) - q.h) * Math.min(1, dt * 4);
      q.m.position.set(q.x + (Math.random() - 0.5) * 0.14, q.h + (Math.random() - 0.5) * 0.1, q.y + (Math.random() - 0.5) * 0.14);
      q.m.rotation.y += dt * 16;
      if ((q.trail -= dt) <= 0) { q.trail = 0.03; W.puff(q.x, q.y, 0x6ef2ff, 2, q.h); }
      const hm = monsters.find((m2) => Math.hypot(m2.x - q.x, m2.y - q.y) < (m2.big ? 0.9 : 0.6));
      if (hm) {
        hurtMonster(hm, q.dmg, q.x, q.y);
        W.puff(hm.x, hm.y, 0x6ef2ff, 14, 1.0); W.puff(hm.x, hm.y, 0xfff2a8, 6, 1.1); sfx('zap');
        // Chain lightning zap across up to (q.jumps || 1) nearby creatures within 4.5 tiles + visible 3D lightning arcs!
        const hit = new Set([hm]); let prev = hm;
        for (let j = 0; j < (q.jumps || 1); j++) {
          const nxt = monsters.find((m2) => !hit.has(m2) && Math.hypot(m2.x - prev.x, m2.y - prev.y) < 4.5);
          if (!nxt) break;
          hit.add(nxt); hurtMonster(nxt, Math.round(q.dmg * 0.6), prev.x, prev.y);
          // 3D electric arc beam between chain targets
          const adx = nxt.x - prev.x, ady = nxt.y - prev.y, alen = Math.hypot(adx, ady) || 0.1;
          const arc = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, alen, 6), new THREE.MeshBasicMaterial({ color: 0x8cf8ff, transparent: true, opacity: 0.92, depthWrite: false }));
          arc.position.set((prev.x + nxt.x) / 2, 1.15, (prev.y + nxt.y) / 2); arc.rotation.order = 'YXZ'; arc.rotation.set(Math.PI / 2, Math.atan2(adx, ady), 0); W.scene.add(arc);
          shots.push({ kind: 'fade', m: arc, t: 0, life: 0.24 });
          if (nxt.pylon || (q.jumps > 1 && !nxt.sectorBoss)) { nxt.state = 'stun'; nxt.t = Math.max(nxt.t || 0, 2.0); }
          W.puff(nxt.x, nxt.y, 0x6ef2ff, 8, 1.0); floatText(nxt.x, nxt.y, '⚡'); prev = nxt;
        }
        done = true;
      }
    }
    else if (q.kind === 'scorch') q.m.material.opacity = 0.5 * Math.min(1, (q.life - q.t) / 3);
    else if (q.kind === 'fade') q.m.material.opacity = 0.7 * (1 - q.t / q.life);
    else if (q.kind === 'lock') { if (!q.target || !monsters.includes(q.target)) done = true; else { q.m.position.set(q.target.x, 0.07, q.target.y); q.m.rotation.z += dt * 4; q.m.scale.setScalar(q.target.big ? 1.8 : 1); } }
    else if (q.kind === 'orb') { q.m.position.y = 0.5 + Math.sin(q.t * 4) * 0.12; q.m.rotation.y += dt * 2; if (Math.hypot(me.x - q.x, me.y - q.y) < 0.9) { const rr = sim.repairHull(S, 15); if (rr.ok) { floatText(q.x, q.y, `+${rr.mended} hull`); sfx('good'); W.puff(q.x, q.y, 0x7dffb0, 10, 0.6); hullBar(true); } done = true; } else if (q.t > q.life - 3) q.m.visible = Math.floor(q.t * 8) % 2 === 0; }
    else if (q.kind === 'missile') {
      if (q.heavy && q.t < 0.35) { q.h0 ??= q.h; q.h = q.h0 - Math.max(0, q.t) * 2.2; q.m.position.set(q.x, q.h, q.y); q.m.rotation.y = Math.atan2(q.vx, q.vy); if (q.t >= 0.3 && !q.fl.visible) { q.fl.visible = true; W.puff(q.x, q.y, q.hammer ? 0xff6a3a : 0xfff2b8, q.hammer ? 12 : 6, q.h); sfx('zap'); } continue; }   // drop from the belly, then light
      if (q.target && !monsters.includes(q.target)) q.target = monsters.reduce((b, m2) => (Math.hypot(m2.x - q.x, m2.y - q.y) < (b ? Math.hypot(b.x - q.x, b.y - q.y) : 9) ? m2 : b), null);
      const sp = q.heavy ? Math.min(14, 3 + q.t * 14) : Math.min(11, 4 + q.t * 9);
      if (q.target && q.t > 0.12) { const ax = q.target.x - q.x, ay = q.target.y - q.y, al = Math.hypot(ax, ay) || 1, vl = Math.hypot(q.vx, q.vy) || 1, turn = Math.min(1, dt * (q.heavy ? 3 : 6)); q.vx = q.vx / vl * (1 - turn) + ax / al * turn; q.vy = q.vy / vl * (1 - turn) + ay / al * turn; }
      const vl = Math.hypot(q.vx, q.vy) || 1; q.vx = q.vx / vl * sp; q.vy = q.vy / vl * sp; q.x += q.vx * dt; q.y += q.vy * dt; q.h += ((q.target ? 0.8 : 1.2) - q.h) * Math.min(1, dt * 3);
      q.m.position.set(q.x, q.h, q.y); q.m.rotation.y = Math.atan2(q.vx, q.vy); if ((q.trail -= dt) <= 0) { q.trail = q.hammer ? 0.025 : 0.04; W.puff(q.x - q.vx * 0.03, q.y - q.vy * 0.03, q.hammer ? 0xff8a3a : 0xd8d0c4, q.hammer ? 2 : 1, q.h); }
      const hitMon = monsters.find((m2) => Math.hypot(m2.x - q.x, m2.y - q.y) < (m2.big ? 0.8 : 0.5));
      if (q.heavy && !q.target && Math.hypot(q.fx - q.x, q.fy - q.y) < 0.6) done = true;   // no target: it strikes where it was aimed
      if (hitMon || (!q.heavy && map.solid(q.x, q.y))) done = true;
      if (done && q.kaiEarthlight) kaiEarthlightBlast(q.x, q.y);
      else if (done && q.hammer) hammerBlast(q.x, q.y);
      else if (done && q.customDmg) boom(q.x, q.y, 1.5, q.customDmg, 0xff503c);
      else if (done && q.heavy) {
        const bLv = sim.pallasLevel(S, 'bombs');
        const mainDmg = q.clusterDmg != null ? q.clusterDmg : (6 + 3 * bLv);
        const mainRad = q.cluster ? 2.8 : (2.2 + 0.35 * bLv);
        boom(q.x, q.y, mainRad, mainDmg, q.cluster ? 0x54f2ff : 0xffd36a); W.shake = 0.4;
        // Explicit cluster flag (Hyperion Kai Plane B) OR Pallas Mk IV Thermobaric Cluster Bombs: split into 4 secondary sub-explosions!
        if (q.cluster || bLv >= 4) {
          const subDmg = q.clusterSubDmg != null ? q.clusterSubDmg : 12;
          for (let c = 0; c < 4; c++) { const a = c * Math.PI / 2 + 0.4; setTimeout(() => boom(q.x + Math.cos(a) * 1.9, q.y + Math.sin(a) * 1.9, 1.85, subDmg, q.cluster ? 0xffd66b : 0xff6a2a), 110 + c * 45); }
          floatText(q.x, q.y, 'CLUSTER!');
        }
      } else if (done) boom(q.x, q.y, 1.3, 3 + sim.pallasLevel(S, 'missiles'), 0xffa040);
    } else if (q.kind === 'bomb' || q.kind === 'shell') {
      const k = Math.max(0, q.t) / q.life, x = q.x0 + (q.x - q.x0) * k, y = q.y0 + (q.y - q.y0) * k, h = q.kind === 'bomb' ? 2.0 * (1 - k * k) : 0.9 + Math.sin(k * Math.PI) * 3.2 - k * 0.8;
      q.m.position.set(x, Math.max(0.1, h), y); if (q.t < 0) q.m.visible = false; else q.m.visible = true;
      if (done) q.kind === 'bomb' ? boom(q.x, q.y, 1.4 + 0.3 * sim.pallasLevel(S, 'bombs'), 4 + sim.pallasLevel(S, 'bombs'), 0xff8a3a) : boom(q.x, q.y, q.customRad || 1.8, q.customDmg || sim.pallasStat(S, 'dragon'), 0xffd36a);
    }
    if (done) { W.scene.remove(q.m); shots.splice(i, 1); }
  }
  for (let i = dying.length - 1; i >= 0; i--) { const q = dying[i]; q.t += dt; const k = q.t / 0.35; q.o.rotation.y += dt * 14; q.o.scale.setScalar(q.s0 * Math.max(0.01, 1 - k)); q.o.position.y += dt * 1.5; if (q.tele) q.tele.visible = false; if (k >= 1) { W.dyn.remove(q.o); W.unface(q.o); if (q.tele) W.scene.remove(q.tele); dying.splice(i, 1); } }
  for (const mon of monsters) if (mon.hurtT > 0) { mon.hurtT -= dt; mon.o.position.x += (Math.random() - 0.5) * 0.06; }   // a shudder when hit
  // reinforcements out past the suburbs
  if (!jet || true) { packT -= dt; if (packT <= 0) { packT = 35 + Math.random() * 25; if (!inCamp(me.x, me.y)) { const r = sim.cityPack(S, me.x - 1, me.y - 1); if (r.ok) { for (const ref of r.spawned) { const q = cityMonsterObj(ref); q.state = 'chase'; } ui.toast(r.kind === 'ash_stalker' ? 'Ash stalkers, coming low and fast between the cars.' : 'A swarm of scrap drones lifts off a rooftop.', 2600); sfx('bad'); } } } }
}
let debris = [], hazT = 0, hazWarned = false;
function ruinsTick(dt) {
  if (map.belt) return beltTick(dt);
  if (hitStop > 0) { hitStop -= dt; dt *= 0.12; }   // a beat of hit-stop after a heavy blow
  if (map.city) { if (!S.mine || S.mine.mode !== 'city' || cityTowing) return; cityTick(dt); if (autoFire && mode === 'play' && !ui.talking() && !ui.windowOpen() && monsters.length) pallasFire(); }
  hurtT -= dt; fireCd -= dt; slashCd -= dt; hydraCd -= dt; dashCd -= dt; dashT -= dt;
  if (me.group) me.group.visible = !jet && !(hurtT > 0 && Math.floor(hurtT * 12) % 2);
  if (jet && jet.o) jet.o.visible = !(hurtT > 0 && Math.floor(hurtT * 12) % 2);
  for (const mon of [...monsters]) {
    const ex = me.x - mon.x, ey = me.y - mon.y, d = Math.hypot(ex, ey) || 0.01;
    if (map.city && d > 28) { if (mon.o.visible) mon.o.visible = false; continue; }   // cull far off-screen monsters from draw & shadow pass
    if (map.city && !mon.hidden && !mon.o.visible) mon.o.visible = true;
    if (mon.nest && d > 26) continue; if (map.city && d > 26) { mon.wob += dt; const hx = mon.home[0] - mon.x, hy = mon.home[1] - mon.y, far = hx * hx + hy * hy > 9, nx = mon.x + (far ? Math.sign(hx) : Math.cos(mon.wob * 0.4)) * 0.3 * dt, ny = mon.y + (far ? Math.sign(hy) : Math.sin(mon.wob * 0.5)) * 0.3 * dt; if (!blocked(nx, ny) && !inCamp(nx, ny)) { mon.x = nx; mon.y = ny; } mon.state = 'wander'; mon.o.position.set(mon.x, mon.drain ? 0.25 + Math.sin(mon.wob * 2.2) * 0.12 : 0, mon.y); continue; }   // far away: a slow idle amble near home
    mon.wob += dt; mon.t -= dt;
    let sp = 0, tx = 0, ty = 0;
    if (mon.titan) titanThink(mon, dt, d, ex, ey);                         // the scrap titan: slams and thrown scrap
    else if (mon.nest) {                                                   // a spore nest: rooted; hatches a creature every few seconds while she is near
      if (d < 12) { mon.shotT -= dt; if (mon.shotT <= 0) { mon.shotT = 7; const r = sim.citySpawnFrom(S, mon.ref.id); if (r.ok) { const q = cityMonsterObj(r.ref); q.state = 'chase'; W.puff(q.x, q.y, 0xffc0d8, 10, 0.6); floatText(mon.x, mon.y, 'hatch!'); sfx('pop'); } } }
      mon.squash = Math.max(mon.squash, 0.08 + Math.sin(mon.wob * 3) * 0.06);
    } else if (mon.carrier) {                                              // a hive carrier: hangs back and launches small drones
      if (d < (mon.sight || 11)) { const want = d < 5 ? -1 : d > 7.5 ? 1 : 0; tx = ex / d * want + Math.cos(mon.wob * 0.8) * 0.5; ty = ey / d * want + Math.sin(mon.wob) * 0.5; sp = mon.spd || 0.6; mon.shotT -= dt; if (mon.shotT <= 0) { mon.shotT = 6; const r = sim.citySpawnFrom(S, mon.ref.id); if (r.ok) { const q = cityMonsterObj(r.ref); q.x = mon.x; q.y = mon.y; q.state = 'chase'; floatText(mon.x, mon.y, 'launch!'); sfx('zap'); } } }
      else { tx = Math.cos(mon.wob * 0.4); ty = Math.sin(mon.wob * 0.5); sp = 0.3; }
    } else if (mon.lob) {                                                  // a bile spitter: keeps its distance and lobs a glob at where she stands; it leaves a pool
      if (d < (mon.sight || 10)) { const want = d < 4 ? -1 : d > 6.5 ? 1 : 0; tx = ex / d * want; ty = ey / d * want; sp = mon.spd || 0.9; mon.shotT -= dt; if (mon.shotT <= 0 && d < 9) { mon.shotT = 3.4; mon.squash = 1; lobAt(me.x, me.y, 1.25, 1.1, mon, true); floatText(mon.x, mon.y, 'ptoo!'); } if (mon.o.userData.is3d && !sp) mon.o.rotation.y = Math.atan2(ex, ey); }
      else { tx = Math.cos(mon.wob * 0.5); ty = Math.sin(mon.wob * 0.6); sp = 0.4; }
    } else if (mon.burrow) {                                               // a tunnel maw: under the street until it is beneath her, then up with a bite, then exposed a while
      if (mon.state === 'wander') { if (d < (mon.sight || 9)) mon.state = 'chase'; else { tx = Math.cos(mon.wob * 0.5); ty = Math.sin(mon.wob * 0.6); sp = 0.4; } }
      else if (mon.state === 'chase') { tx = ex / d; ty = ey / d; sp = mon.spd || 3; if ((mon.puffT = (mon.puffT || 0) - dt) <= 0) { mon.puffT = 0.12; W.puff(mon.x, mon.y, 0x8a7a68, 3, 0.25); } if (d < 0.9 && !jet) { mon.state = 'slam'; mon.t = 0.75; sfx('geiger'); } if (d > (mon.sight || 9) + 4) mon.state = 'wander'; }
      else if (mon.state === 'slam') { if (mon.t <= 0) { mon.hidden = false; mon.o.visible = true; mon.squash = 1; W.puff(mon.x, mon.y, 0x8a7a68, 16, 0.7); W.shake = Math.max(W.shake || 0, 0.2); sfx('smash'); if (d < 1.5 && !jet) satoHit(mon.x, mon.y, mon); mon.state = 'rest'; mon.t = 2.8; } }
      else if (mon.state === 'rest' || mon.state === 'stun') { if (mon.t <= 0) { mon.hidden = true; mon.o.visible = false; mon.barG.visible = false; W.puff(mon.x, mon.y, 0x8a7a68, 10, 0.5); mon.state = 'chase'; } }
      else mon.state = 'chase';
    }
    else if (mon.kind === 'drone' || mon.ranged) {                         // drones keep their distance and lob slow orbs
      if (d < 7) { const want = d < 3 ? -1 : d > 4.5 ? 1 : 0; tx = ex / d * want + Math.cos(mon.wob) * 0.6; ty = ey / d * want + Math.sin(mon.wob * 1.3) * 0.6; sp = 1.3; mon.shotT -= dt; if (mon.shotT <= 0) { mon.shotT = 2.4 + Math.random(); spawnBolt(mon.x, mon.y, ex, ey, 'enemy'); W.puff(mon.x, mon.y, 0xff6a5a, 4, mon.ranged ? 1.0 : 0.6); floatText(mon.x, mon.y, '!'); } }
      else { tx = Math.cos(mon.wob * 0.5); ty = Math.sin(mon.wob * 0.6); sp = 0.4; }
    } else if (mon.drain) {                                                // smog-wraiths drift up close and drink the Pallas's charge
      if (d < (mon.sight || 7)) { const want = d > 1.1 ? 1 : 0; tx = ex / d * want + Math.cos(mon.wob * 2) * 0.3; ty = ey / d * want + Math.sin(mon.wob * 2.3) * 0.3; sp = mon.spd || 1.1; mon.shotT -= dt; if (d < 1.7 && mon.shotT <= 0) { mon.shotT = 1.3; const r = sim.monsterHit(S, mon.kind, mon.ref.zone); if (!onAegisDamage(r, mon.x, mon.y)) { floatText(me.x, me.y, '−charge'); sfx('geiger'); } hullBar(true); refreshHud(); if (r.out) cityTow(); } }
      else { tx = Math.cos(mon.wob * 0.5); ty = Math.sin(mon.wob * 0.6); sp = 0.4; }
    } else if (mon.state === 'wander') { const hx = mon.home ? mon.home[0] - mon.x : 0, hy = mon.home ? mon.home[1] - mon.y : 0, far = Math.hypot(hx, hy) > 5; tx = far ? hx : Math.cos(mon.wob * 0.7); ty = far ? hy : Math.sin(mon.wob * 0.9); if (far) { const l = Math.hypot(tx, ty); tx /= l; ty /= l; } sp = 0.45; if (d < (mon.sight || 6)) { mon.state = 'chase'; floatText(mon.x, mon.y, '!'); } }
    else if (mon.state === 'chase') { tx = ex / d; ty = ey / d; sp = mon.spd || (mon.big ? 1.0 : 1.45); if (d < (mon.leaper ? 4.2 : mon.big ? 2.0 : 1.7) && !(jet && !mon.ranged)) { mon.state = 'windup'; mon.t = mon.leaper ? 0.6 : mon.big ? 0.8 : 0.5; mon.lx = ex / d; mon.ly = ey / d; } if (d > (mon.sight || 6) + 3) mon.state = 'wander'; }
    else if (mon.state === 'windup') { if (mon.t <= 0) { mon.state = 'lunge'; mon.t = mon.leaper ? 0.45 : 0.28; } }
    else if (mon.state === 'lunge') { tx = mon.lx; ty = mon.ly; sp = mon.leaper ? 9.5 : mon.big ? 5 : 6.5; if (d < (mon.big ? 1.2 : 0.8)) { satoHit(mon.x, mon.y, mon); mon.state = 'rest'; mon.t = 0.9; } else if (mon.t <= 0) { mon.state = 'rest'; mon.t = mon.leaper ? 1.1 : 0.8; } }
    else if (mon.t <= 0) mon.state = 'chase';                              // rest or stun
    if (sp) { const nx = mon.x + tx * sp * dt, ny = mon.y + ty * sp * dt; if (!blocked(nx, mon.y) && !inCamp(nx, mon.y)) mon.x = nx; if (!blocked(mon.x, ny) && !inCamp(mon.x, ny)) mon.y = ny; if (mon.o.userData.is3d && (tx || ty)) mon.o.rotation.y = Math.atan2(tx, ty); }
    mon.squash = Math.max(0, mon.squash - dt * 5); const q = 1 + Math.sin(mon.squash * 9) * mon.squash * 0.25, crouch = mon.state === 'windup' ? 0.88 : mon.state === 'slam' ? 1.12 + Math.sin(performance.now() / 60) * 0.03 : mon.state === 'lunge' ? 1.1 : 1;   // crouch to spring, stretch to bite, rear up to slam
    mon.o.scale.set(q / Math.sqrt(crouch), crouch / q, q * (mon.state === 'lunge' ? 1.25 : 1));
    mon.o.position.set(mon.x, mon.drain ? 0.25 + Math.sin(mon.wob * 2.2) * 0.12 : mon.carrier ? 1.1 + Math.sin(mon.wob * 1.8) * 0.12 : mon.ranged ? 1.0 + Math.sin(mon.wob * 2.6) * 0.15 : mon.leaper && mon.state === 'lunge' ? Math.sin(Math.max(0, 0.45 - mon.t) / 0.45 * Math.PI) * 0.9 : mon.state === 'windup' ? Math.abs(Math.sin(mon.t * 40)) * 0.06 : 0, mon.y);   // smog-wraiths and drones hover; stalkers leap
    telegraph(mon);
  }
  if (map.city) { weaponsTick(dt); lobsTick(dt); }
  if (hydra) {                                                              // the Hydra: a short-range auto-turret
    hydra.cd -= dt;
    let best = null, bd = 6.5 + 1.5 * sim.pallasLevel(S, 'hydra'); for (const mon of monsters) { const d = Math.hypot(hydra.x - mon.x, hydra.y - mon.y); if (d < bd) { bd = d; best = mon; } }
    if (best) { hydra.o.rotation.y = Math.atan2(best.x - hydra.x, best.y - hydra.y); if (hydra.cd <= 0) { hydra.cd = sim.pallasStat(S, 'hydra'); spawnBolt(hydra.x, hydra.y, best.x - hydra.x, best.y - hydra.y, 'hydra'); } }
  }
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; if (b.from === 'fx') { b.life -= dt; b.m.material.opacity = Math.max(0, b.life * 5); if (b.life <= 0) { W.scene.remove(b.m); bolts.splice(i, 1); } continue; }
    b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.m.position.x = b.x; b.m.position.z = b.y;
    let dead = b.life <= 0 || map.solid(b.x, b.y);
    if (!dead && b.from !== 'enemy') for (const mon of monsters) if (Math.hypot(mon.x - b.x, mon.y - b.y) < (mon.big ? 0.65 : 0.5)) { hurtMonster(mon, b.dmg != null ? b.dmg : (b.from === 'pallas' ? sim.pallasStat(S, 'coil') : 1), b.x - b.vx * 0.05, b.y - b.vy * 0.05, false, b.knock || 1); dead = true; break; }
    if (!dead && b.from === 'enemy' && Math.hypot(me.x - b.x, me.y - b.y) < (jet ? 0.8 : 0.55)) { satoHit(b.x - b.vx, b.y - b.vy, b.mon, true); dead = true; }
    if (dead) { W.scene.remove(b.m); if (b.life > 0) W.puff(b.x, b.y, b.from === 'enemy' ? 0xff6a5a : 0xfff2b8, 4, 0.6); bolts.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- the Old World city ruins (one big map a trip, 2026-11-20)
// Sato walks her Pallas round a ruined city from the shuttle's landing pad (sim.cityLayout). The small things in the
// streets (cars, buses, rubble, lockers, safes, counters, billboards, debris, gas, pool bubbles) are placed only near
// her (cityStream) and the creatures only think when she is within reach. The hull bar sits under the place name.
const CITY_PROP = { 3: 'ruin_car', 4: 'ruin_bus', 5: 'ruin_rubble', 8: 'ruin_billboard', 10: 'ruin_locker', 11: 'ruin_vault', 12: 'shop_counter', 13: 'ruin_vault', 14: 'ruin_debris' };
const SPOT_LABEL = { rubble: 'Search the rubble', car: 'Search the car', bus: 'Search the bus', counter: 'Check the shop counter', locker: 'Open the locker', safe: 'Crack the safe', vault: 'Open the sealed vault' };
let cityPlaced = new Set(), cityAt = [1e9, 1e9], cityZoneNow = -1, hazTick = 1, hullWarned = 0, cityTowing = false;
function hullBar(on) {
  let e = $('hHull');
  if (!e && on) { const p = $('hPlace'); if (!p) return; e = document.createElement('div'); e.id = 'hHull'; e.style.cssText = 'height:7px;width:150px;max-width:60vw;margin:3px 0 0;border-radius:4px;background:rgba(20,16,12,.55);overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.35)'; e.innerHTML = '<i style="display:block;height:100%;width:100%;background:#7dffb0;transition:width .3s"></i>'; p.insertAdjacentElement('afterend', e); }
  if (!e) return; e.hidden = !on;
  let ae = $('hAegis');
  const hasAegis = !!(on && S && S.mine && S.mine.aegisMax > 0);
  if (!ae && hasAegis) {
    ae = document.createElement('div'); ae.id = 'hAegis'; ae.title = 'Aegis Energy Shield';
    ae.style.cssText = 'height:6px;width:150px;max-width:60vw;margin:3px 0 0;border-radius:4px;background:rgba(12,24,38,.7);overflow:hidden;box-shadow:0 0 0 1px rgba(84,242,255,.55)';
    ae.innerHTML = '<i style="display:block;height:100%;width:100%;background:linear-gradient(90deg,#54f2ff,#ffd66b);transition:width .18s"></i>';
    e.insertAdjacentElement('afterend', ae);
  }
  if (ae) {
    ae.hidden = !hasAegis;
    if (hasAegis) {
      const ak = Math.max(0, Math.min(1, S.mine.aegis / S.mine.aegisMax));
      ae.firstChild.style.width = Math.round(ak * 100) + '%';
      ae.firstChild.style.background = ak <= 0 ? '#ff6a5a' : ak < 0.3 ? 'linear-gradient(90deg,#ffb84a,#ffd66b)' : 'linear-gradient(90deg,#54f2ff,#ffd66b)';
    }
  }
  if (!on || !S.mine) return;
  const k = Math.max(0, S.mine.hull / S.mine.hullMax), f = e.firstChild; f.style.width = Math.round(k * 100) + '%'; f.style.background = k < 0.25 ? '#ff6a5a' : k < 0.5 ? '#ffd36a' : '#7dffb0';
}
function cityPlace(i) {
  const m = S.mine, c = m.cells[i], x = i % m.w, y = Math.floor(i / m.w), kind = CITY_PROP[c];
  if (x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1) return;   // the edge ring is drawn by the backdrop, not as a row of slabs
  if (c === 4) { if (m.cells[i - m.w] === 4) return; W.place('cy' + i, kind, x + 1.5, y + 2.5, { w: 1, d: 3, seed: i }); }
  else if (kind) { const o = W.place('cy' + i, kind, x + 1.5, y + 1.5, { seed: i, scale: c === 11 ? 0.7 : 1 }); if (c === 5 || c === 14) o.rotation.y = i % 6; }   // billboards, lockers, counters, safes and the vault face +Z, towards the camera
  else if (c === 6) W.place('cy' + i, 'toxic_pool', x + 1.5, y + 1.5, { seed: i, scale: 1.05 + (i % 3) * 0.05 });
  else if (c === 7 && ((i * 2654435761 >>> 28) < 6 || ((x + y) % 2 === 0 && [1, -1, m.w, -m.w].some((d) => m.cells[i + d] !== 7)))) { const o = W.place('cy' + i, 'weed', x + 1.2 + (i % 5) * 0.12, y + 1.2 + (i % 7) * 0.09, { scale: 0.7 + (i % 4) * 0.15 }); o.rotation.y = i; }   // tufts in the overgrowth   // tufts, thicker along the moss's edges to soften them
  else if (m.haz[i] && (x + y) % 2 === 0) W.place('cy' + i, 'haze', x + 1.5, y + 1.5, { hazard: 1 });
  else return;
  cityPlaced.add(i);
  const s = m.spots.find((q) => q.i === i), sy = y + (c === 4 ? 2.5 : 1.5);
  if (s && s.open) { W.place('cs' + i, 'searched_mark', x + 1.5, sy); emptied(W.tileObjs.get('cy' + i)); }
  else if (s) W.place('cg' + i, 'spot_glint', x + 1.5, sy, { gold: s.kind === 'safe' || s.kind === 'vault' });
}
function cityStream(force) {
  const m = S.mine; if (!m || (!force && Math.hypot(me.x - cityAt[0], me.y - cityAt[1]) < 3)) return; cityAt = [me.x, me.y];
  const R = 19, cx = me.x - 1, cy = me.y - 1;
  for (const i of [...cityPlaced]) { const x = i % m.w, y = Math.floor(i / m.w); if (Math.abs(x - cx) > R + 4 || Math.abs(y - cy) > R + 4) { W.unplace('cy' + i); W.unplace('cs' + i); W.unplace('cg' + i); cityPlaced.delete(i); } }
  for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(m.h - 1, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(m.w - 1, cx + R); x++) { const i = y * m.w + x; if (!cityPlaced.has(i)) cityPlace(i); }
}
function cityMonsterObj(ref) {
  const o = W.place('mon' + ref.id, ref.kind, ref.x + 1.5, ref.y + 1.5, { small: !!ref.small, scale: ref.small ? 0.6 : ref.elite ? 1.25 : 1 });
  if (ref.elite) { const a = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.58, 20), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); a.rotation.x = -Math.PI / 2; a.position.y = 0.05; o.add(a); }   // an elite: crisp gold ring without WebGL PointLight shader stalls
  if (ref.collared) { const cr = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 20), new THREE.MeshBasicMaterial({ color: 0xc864ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); cr.rotation.x = -Math.PI / 2; cr.position.y = 0.06; o.add(cr); }   // Dr. Vane's bio-resonance collar indicator
  const mon = { ref, o, kind: ref.kind, big: ref.boss, sectorBoss: ref.sectorBoss || 0, x: ref.x + 1.5, y: ref.y + 1.5, hp: ref.hp, max: ref.hp, wob: Math.random() * 6, state: 'wander', t: Math.random() * 2, squash: 0, shotT: 1, spd: ref.speed * (ref.small ? 1.3 : 1), sight: ref.sight, drain: ref.drain, armour: ref.armour, ranged: ref.ranged, leaper: ref.leaper, titan: ref.titan, elite: ref.elite, burrow: ref.burrow, lob: ref.lob, carrier: ref.carrier, nest: ref.nest, pylon: !!ref.pylon, collared: !!ref.collared, warden: ref.warden, hidden: !!ref.burrow, home: [ref.x + 1.5, ref.y + 1.5] };
  if (mon.hidden) o.visible = false; if (ref.carrier || ref.nest) mon.shotT = 3;
  hpBar(mon); if (ref.sectorBoss) mon.barG.position.y = 3.7; else if (ref.warden) mon.barG.position.y = 3.3; else if (ref.carrier) mon.barG.position.y = 2.3; else if (ref.nest) mon.barG.position.y = 1.7; else if (ref.titan) mon.barG.position.y = 2.9; else if (ref.boss) mon.barG.position.y = 2.0; else if (ref.ranged) mon.barG.position.y = 2.0; else if (ref.float) mon.barG.position.y = 1.55; monsters.push(mon); return mon;
}
function drawCity() {
  for (const k of ['pallas_jet', 'dragon_battery']) if (art.hasModel(k)) art.model(k).catch(() => {});   // warm the jet and the Dragon so the first transform has no gap
  const m = S.mine; combatReset(); monsters = []; bolts = []; dashT = 0; debris = []; cityPlaced = new Set(); cityAt = [1e9, 1e9]; cityZoneNow = -1; hullWarned = 0; cityTowing = false;
  for (const ref of m.monsters) cityMonsterObj(ref);
  if (sim.isRell(S)) jet = jetObj();   // Rell flies his FS-41K Lobster Kai permanently (cannot transform into a walking robot)
  spawnWingman();
  drawCamps(); cityStream(true); hullBar(true);
}
function cityTick(dt) {
  const m = S.mine; if (!m || cityTowing) return;
  cityStream(false);
  const r = sim.cityMove(S, me.x - 1, me.y - 1);
  if (r.ok && (r.changed || cityZoneNow < 0)) { if (cityZoneNow >= 0) { ui.toast(r.first ? story.RUINS.zoneFirst[r.zone] : story.RUINS.zone[r.zone], r.first ? 4600 : 2600); if (r.first) sfx('good'); } cityZoneNow = r.zone; refreshHud(); }
  // Live Sector Boss compass on hPlace so Sato & Rell can track down the area boss
  const sb = monsters.find((q) => q.sectorBoss);
  const hpEl = $('hPlace');
  if (hpEl && m.area) {
    if (sb) {
      const dx = sb.x - me.x, dy = sb.y - me.y, dist = Math.round(Math.hypot(dx, dy));
      const dir = (dy < -3 ? 'N' : dy > 3 ? 'S' : '') + (dx > 3 ? 'E' : dx < -3 ? 'W' : '');
      hpEl.textContent = `Area ${m.area} · ${m.sectorName} · Boss ${dist}m ${dir || 'HERE'}`;
    } else {
      hpEl.textContent = `Area ${m.area} · ${m.sectorName} · ✓ Boss Defeated`;
    }
  }
  hazTick -= dt;
  if (hazTick <= 0) {
    hazTick = 1; if (jet) return;   // above the gas and the pools
    if (puddles.some((q) => Math.hypot(me.x - q.x, me.y - q.y) < q.rad)) { const r = sim.monsterHit(S, 'bile_spitter', sim.cityZone(Math.floor(me.x) - 1, Math.floor(me.y) - 1), 0.5); if (!onAegisDamage(r, me.x, me.y)) { sfx('geiger'); floatText(me.x, me.y, 'sizzle'); } hullBar(true); if (r.out) return cityTow(); }   // standing in a spitter's bile
    const h = sim.cityHazard(S, Math.floor(me.x) - 1, Math.floor(me.y) - 1);
    if (h.drained) { if (!onAegisDamage(h, me.x, me.y)) { sfx('geiger'); floatText(me.x, me.y, h.hazard === 2 ? 'sizzle' : '−hull'); } if (!hazWarned) { hazWarned = true; ui.toast(story.SHUTTLE.haze, 4200); } }
    if (h.drained || h.filtered) hullBar(true);
    if (h.out) return cityTow();
  }
  for (const k of [50, 25]) if (m.hull <= m.hullMax * k / 100 && hullWarned < 100 - k) { hullWarned = 100 - k; ui.toast(story.SHUTTLE.hull[k], 4200); sfx('bad'); }
}
async function cityTow() {
  if (cityTowing) return; cityTowing = true;
  const r = sim.cityHome(S, 'tow'); if (!r.ok) { cityTowing = false; return; }
  hullBar(false); sfx('bad'); busy = true; await ui.fade(true, 500); busy = false; mode = 'talk';
  await ui.say([{ who: 'narrator', text: story.SHUTTLE.tow }, { who: 'narrator', text: r.msg }, { who: 'narrator', text: story.SHUTTLE.tally(r.credits, r.finds) }]); mode = 'play';
  await go(backHome({ map: 'central', x: 7.5, y: 16.5, dir: 0 }));
}
function cityProbe(tx, ty) {
  if (jet && !jet.rellJet) return null;
  const m = S.mine, cx = tx - 1, cy = ty - 1;
  sim.cityMove(S, me.x - 1, me.y - 1); const ck = sim.campNear(S);
  if (ck >= 0) return m.camps[ck].built ? { label: 'Use the camp (sleep, save, fly home)', run: useCamp } : { label: `Build a camp here (${sim.CAMP_COST.scrap} scrap, ${sim.CAMP_COST.credits} cr)`, run: makeCamp };
  let s = sim.citySpotAt(S, cx, cy);
  if (!s) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { s = sim.citySpotAt(S, Math.floor(me.x) - 1 + dx, Math.floor(me.y) - 1 + dy); if (s && !s.open) break; s = null; }
  if (s && !s.open) {
    const x = s.i % m.w, y = Math.floor(s.i / m.w);
    if (jet && jet.rellJet) {
      if (!wingman || !wingman.ground) return { label: `Need Mira's Pallas on ground (${SPOT_LABEL[s.kind]})`, run: () => ui.toast('Lobster Kai cannot land to salvage — deploy with Mira Sato\'s Pallas ground support to collect loot!', 3600) };
      return { label: `Signal Mira to collect (${SPOT_LABEL[s.kind]})`, run: () => { wingman.lootTarget = s; ui.toast('Mira: "On it — moving to salvage!"', 1800); } };
    }
    return { label: SPOT_LABEL[s.kind], run: () => citySearch(x, y) };
  }
  const p = propAt(tx, ty) || propAt(Math.floor(me.x), Math.floor(me.y)) || (Math.hypot(me.x - m.pad[0] - 1.5, me.y - m.pad[1] - 1.5) < 3.2 ? { act: 'liftup' } : null);
  if (p && p.act === 'liftup') return { label: 'Board the shuttle home', run: leaveRuins };
  if (s && s.open) return { label: 'Already searched', run: () => ui.toast('You have been through that already.') };
  return null;
}
// Safe spots: creatures never step inside CAMP_R of one. A camp built there lets Sato sleep, save or fly home.
const inCamp = (x, y) => !!(map && map.city && S.mine && S.mine.camps && S.mine.camps.some((c) => Math.hypot(c.x + 1.5 - x, c.y + 1.5 - y) < sim.CAMP_R));
function drawCamps() { for (const [k, c] of (S.mine.camps || []).entries()) { W.place('campspot' + k, 'camp_spot', c.x + 1.5, c.y + 1.5, { kind: c.kind }); if (c.built) W.place('camp' + k, 'camp', c.x + 1.5, c.y + 1.5); else W.unplace('camp' + k); } }
function makeCamp() { const r = sim.buildCamp(S); ui.toast(r.msg, 4200); if (r.ok) { sfx('good'); W.puff(me.x, me.y, 0xffa040, 14, 0.5); drawCamps(); } refreshHud(); }
async function useCamp() {
  mode = 'talk'; const i = await ui.choose(`Sato's camp (${{ plaza: 'a cleared plaza', rooftop: 'a rooftop', bunker: 'a shielded bunker entrance' }[S.mine.camps[sim.campNear(S)].kind]})`, ['Sleep until morning (mends the hull; the farm runs as usual)', 'Save the game (loading resumes here, at the camp)', 'Fly home: the Pallas transforms (no penalty)', 'Not yet']); mode = 'play';
  if (i === 0) await night(false, true);
  else if (i === 1) { sim.campSave(S); save(true); ui.toast('Saved at the camp. Loading this save resumes here.'); }
  else if (i === 2) await flyHome();
}
// The Pallas folds into its flight form (crouch, a flash, wings out), lifts off, banks and climbs away; the camera follows,
// then the screen fades and she lands at the space dock with everything she found. About 3.5 s; E or Space skips it.
async function flyHome() {
  if (sim.campNear(S) < 0) return;
  mode = 'talk'; busy = true; hullBar(false); cityTowing = true;   // (no hazards or hits while she takes off)
  let skip = false; const onKey = (e) => { if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') skip = true; }; addEventListener('keydown', onKey, true); addEventListener('pointerdown', onKey, true);
  me.dir = 1; me.moving = false;                                                                          // nose to the north
  const g = me.group, x0 = me.x, y0 = me.y, T = 3.9, jet = W.place('pallasJet', 'pallas_jet', x0, y0); jet.visible = false;
  if (art.hasModel('pallas_jet')) jet.rotation.y = Math.PI;                                                      // the model's nose is +Z, the climb goes −Z
  const fold = pallasFold(me), wings = () => jet.children[0] && jet.children[0].userData.wings; let t = 0, last = performance.now(), flashed = false;
  window.__farmFly = 0;
  while (t < T && !skip) {
    await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); if (!window.__farmFlyHold) t += Math.min(0.1, (now - last) / 1000); last = now; window.__farmFly = t;   // (__farmFlyHold: a test hook that pauses it for screenshots)
    if (t < 1.5) { fold.pose(t / 1.35, (t - 0.95) / 0.45); if (t > 0.3 && Math.random() < 0.25) W.puff(x0 + (Math.random() - 0.5) * 0.8, y0, 0xdfe6ea, 1, 0.3); }   // legs fold, arms sweep back, the body levels, wings out
    else if (!flashed) { flashed = true; fold.pose(1, 1); W.puff(x0, y0, 0xffffff, 18, 1.0); W.puff(x0, y0, 0x8ff4ff, 10, 1.1); W.shake = 0.1; sfx('zap'); g.visible = false; jet.visible = true; jet.scale.setScalar(0.9); }   // a brief flash: the jet takes over
    if (t >= 1.5) {
      const k = Math.min(1, (t - 1.5) / 0.25), w = wings(); jet.scale.setScalar(0.9 + 0.1 * k); if (w) w.scale.set(1, 1, 1);
      const f = Math.max(0, t - 1.75); jet.position.set(x0 + Math.sin(f * 1.4) * f * 0.8, 0.9 + f * f * 1.6, y0 - f * f * 3.2);
      jet.rotation.set(-Math.min(0.45, f * 0.35), (art.hasModel('pallas_jet') ? Math.PI : 0) + Math.sin(f * 1.4) * 0.25, Math.sin(f * 1.6) * 0.6);   // climb and bank
      me.y = Math.max(2, y0 - f * f * 2.6);                                                                               // the camera follows a little
      if (f > 0 && Math.random() < 0.7) W.puff(jet.position.x, jet.position.z + 0.6, Math.random() < 0.5 ? 0x8ff4ff : 0xffffff, 2, jet.position.y + 0.1);   // an engine trail
    }
  }
  removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onKey, true);
  await ui.fade(true, 450); W.unplace('pallasJet'); fold.restore(); g.visible = true; me.x = x0; me.y = y0;
  sim.cityMove(S, x0 - 1, y0 - 1); const r = sim.cityHome(S, 'fly'); busy = false;
  if (!r.ok) { cityTowing = false; await ui.fade(false, 300); mode = 'play'; return ui.toast(r.msg); }
  sfx('door'); await ui.say([{ who: 'narrator', text: r.msg }, { who: 'narrator', text: story.SHUTTLE.tally(r.credits, r.finds) }]); mode = 'play';
  await go(backHome({ map: 'central', x: 7.5, y: 16.5, dir: 0 }));
}
// A searched spot looks emptied: its prop goes grey and dim (again a moment later, for a model that loads late).
function emptied(o) { if (!o) return; const go = () => o.traverse((q) => { if (q.isMesh && q.material && !q.userData.emptied) { q.material = q.material.clone(); if (q.material.color) q.material.color.multiplyScalar(0.42); q.userData.emptied = true; } }); go(); setTimeout(go, 700); setTimeout(go, 2000); }
// R on Earth (when not holding food): the Pallas pings the treasure within 16 tiles, a column of light over each for a moment. 8 s cooldown.
let scanCd = 0;
function cityScan() {
  const now = performance.now(); if (now < scanCd) return ui.toast(`The scanner is recharging (${Math.ceil((scanCd - now) / 1000)} s).`, 1200);
  scanCd = now + 8000 - 2000 * sim.pallasLevel(S, 'scanner'); const m = S.mine, range = sim.pallasStat(S, 'scanner'); let n = 0; sfx('zap');
  for (const s of m.spots) { if (s.open) continue; const x = s.i % m.w + 1.5, y = Math.floor(s.i / m.w) + (m.cells[s.i] === 4 ? 2.5 : 1.5); if (Math.hypot(x - me.x, y - me.y) > range) continue; n++; const gold = s.kind === 'safe' || s.kind === 'vault'; for (let k = 0; k < 3; k++) setTimeout(() => W.puff(x, y, gold ? 0xffd36a : 0x8ff4ff, 6, 1.6), k * 380); }
  ui.toast(n ? `Scan: ${n} thing${n > 1 ? 's' : ''} worth searching nearby. Follow the sparkles.` : 'Scan: nothing worth searching within range.', 2600);
}
function citySearch(x, y, byMira = false) {
  const r = sim.searchSpot(S, x, y); if (!r.ok) return byMira ? null : ui.toast(r.msg);
  const m = S.mine, i = y * m.w + x, bus = m.cells[i] === 4; if (!byMira) me.swing = 1; sfx('dig');
  W.puff(x + 1.5, y + (bus ? 2.5 : 1.5), byMira ? 0x6effb0 : 0x9a958c, 10, 0.4); W.place('cs' + i, 'searched_mark', x + 1.5, y + (bus ? 2.5 : 1.5)); W.unplace('cg' + i); emptied(W.tileObjs.get('cy' + i));
  if (byMira) floatText(x + 1.5, y + 1.1, 'Mira collected!');
  if (r.star) { sfx('good'); ui.celebrate(r.msg); }
  if (r.credits) { floatText(x + 1.5, y + 1.5, `+${r.credits} cr`); sfx('pick'); }
  ui.gainedToast(r.gained);
  for (const g of r.gained || []) if (ITEMS[g.id].kind === 'relic' || ITEMS[g.id].kind === 'valuable') { sfx('good'); const t = story.RUINS.relic[g.id] || (story.RUINS.finds && story.RUINS.finds[g.id]); if (t) ui.toast(t, 5200); break; }
  if (r.kind === 'vault') ui.toast(story.RUINS.vault, 5200);
  if (r.msg && !r.star && !(r.gained || []).length && !r.credits) ui.toast(r.msg);
  refreshHud(); hullBar(true); if (r.fainted) night(true);
}

// ---------------------------------------------------------------- the belt (one big open map, in a space suit)
// No creatures out here: Sato flies in a suit, breaks rocks with her hammer (Space or E), and the suit's air runs
// down with distance. Every sector has a lit pickup pod home. F sets down her mining unit (sim.minerDeploy).
let minerT = 0, minerSaid = '', airWarned = 0, lastAt = null;
function drawBelt() {
  const m = S.mine; W.beltField(m); monsters = []; bolts = []; debris = []; minerSaid = ''; airWarned = 0; lastAt = [me.x, me.y];
  for (const p of m.pods) W.place('pod' + p.sector, 'pickup_pod', p.x + 1.5, p.y + 1.5);
  for (let k = 0; k < 5; k++) debris.push({ o: W.place('debris' + k, 'asteroid', me.x, me.y - 40, { seed: 50 + k, scale: 0.55 }), vx: 0, vy: 0, far: true });
  drawMiner();
}
function drawMiner() { W.unplace('miner'); const d = S.mine && S.mine.miner; if (d) { const o = W.place('miner', 'mining_bot', d.x + 1, d.y + 1); o.rotation.y = Math.random() * 6; } }
function beltProbe(tx, ty) {
  if (!S.mine) return null;                                   // between leaving the belt and the next map
  const m = S.mine, cx = tx - 1, cy = ty - 1, i = cy * m.w + cx, c = cx >= 0 && cy >= 0 && cx < m.w && cy < m.h ? m.cells[i] : 0;
  const d = m.miner; if (d && d.hold.length && Math.hypot(d.x + 1 - me.x, d.y + 1 - me.y) < 1.8) return { label: `Empty ${S.miner.name}'s hopper (${d.hold.reduce((a, g) => a + g.n, 0)})`, run: () => { const r = sim.minerCollect(S); ui.gainedToast(r.gained); if (r.msg) ui.toast(r.msg); sfx('pick'); refreshHud(); } };
  if (sim.isRock(c)) {                                       // the rock's size, and what the hammer needs
    const z = sim.ROCK_SIZES[c], lv = S.player.toolLevel.hammer || 1, hits = sim.rockHits(c, lv), left = m.hp[i] ?? hits;
    return { label: hits ? `Break the ${z.name} with the hammer (${left} hit${left > 1 ? 's' : ''})` : `A ${z.name}: needs ${z.tier >= 3 ? 'a Starsteel' : 'an Alloy'} hammer (yours is ${['', 'Field', 'Alloy', 'Starsteel'][lv]})`, run: () => hammerRock(cx, cy) };
  }
  const pod = m.pods.find((p) => Math.hypot(p.x + 1.5 - me.x, p.y + 1.5 - me.y) < 2.4) || (c === 6 ? m.pods.find((p) => p.x === cx && p.y === cy) : null);
  if (pod) return { label: `Board the sector ${pod.sector} pickup pod home (15 min)`, run: () => leaveBelt('pod') };
  const p = propAt(tx, ty) || propAt(Math.floor(me.x), Math.floor(me.y));
  if (p && p.act === 'liftup') return { label: 'Fly back into the hangar', run: () => leaveBelt('pad') };
  if (p && p.act === 'sign') return { label: `Look at ${p.label ? p.label.replace(/^A /, 'the ') : 'it'}`, run: () => ui.say([{ who: 'narrator', text: story.BELT.marks[p.mark] || '…' }]) };
  return null;
}
function hammerRock(cx, cy) {
  const r = sim.hitRock(S, cx, cy); me.swing = 1; if (!r.ok) return ui.toast(r.msg);
  sfx(r.broke ? 'dig' : 'chop'); W.puff(cx + 1.5, cy + 1.5, r.kind === 4 ? 0xdff4ff : r.kind === 5 || r.kind === 8 ? 0xffd36a : 0xb9b0a4, r.broke ? (r.kind === 8 ? 26 : 14) : 5, r.kind === 8 ? 0.9 : 0.5); W.shake = Math.max(W.shake || 0, r.broke ? 0.06 : 0.03);
  if (r.broke) { ui.gainedToast(r.gained); if (r.msg && !(r.gained || []).length) ui.toast(r.msg); else if (Math.random() < 0.08) ui.toast(pick(story.BELT.hammer), 2200); } else floatText(cx + 1.5, cy + 1.5, `crack (${r.left})`);
  refreshHud(); if (r.fainted) night(true);
}
function minerToggle() {
  if (!S.miner) return ui.toast('You have no mining unit yet. Ruess leases them at the Workshop (1,200 cr).');
  if (S.mine.miner) { const r = sim.minerRecall(S); W.unplace('miner'); W.puff(me.x, me.y, 0xe0782a, 6, 0.4); ui.gainedToast(r.gained); ui.toast(r.msg); sfx('drop'); return refreshHud(); }
  const [dx, dy] = DIRV[me.dir];
  for (const [ax, ay] of [[dx, dy], [dy, dx], [-dy, -dx], [-dx, -dy], [0, 0]]) {
    const x = Math.floor(me.x + ax * 1.1) - 1, y = Math.floor(me.y + ay * 1.1) - 1; if (S.mine.cells[y * S.mine.w + x] !== 0) continue;
    const r = sim.minerDeploy(S, x, y); ui.toast(r.msg); if (r.ok) { drawMiner(); sfx('drop'); minerT = 2.5; minerSaid = ''; } return refreshHud();
  }
  ui.toast('There is no room to set it down here.');
}
function beltTick(dt) {
  const m = S.mine; if (!m) return;
  // the suit's air goes with distance; a new sector changes the map name, and the first visit is news
  if (Math.hypot(me.x - lastAt[0], me.y - lastAt[1]) > 0.5) {
    lastAt = [me.x, me.y]; const before = Math.ceil(m.air), r = sim.beltMove(S, me.x - 1, me.y - 1);
    if (r.changed) { map.name = `The belt, sector ${r.sector}`; ui.toast(r.milestone ? story.BELT.milestone(r.sector) : r.first ? story.BELT.first(r.sector) : pick(story.BELT.sector), r.first ? 4200 : 2400); if (r.first) sfx('good'); }
    for (const k of [30, 10]) if (r.air <= k && airWarned < 40 - k) { airWarned = 40 - k; ui.toast(story.BELT.air[k], 4200); sfx('bad'); }
    if (r.out) { leaveBelt('tow'); return; }
    if (r.changed || Math.ceil(r.air) !== before) refreshHud();
  }
  for (const d of debris) {                                  // drifting debris near Sato: it nudges her aside, no harm done
    if (!d.stone) d.stone = W.stoneShade(d.o);              // stone grey like the field (the model may load a moment later)
    const ex = me.x - d.o.position.x, ey = me.y - d.o.position.z, dd = Math.hypot(ex, ey);
    if (d.far || dd > 20) { const a = Math.random() * 6.28, r = 9 + Math.random() * 7; d.o.position.set(Math.max(2, Math.min(map.w - 2, me.x + Math.cos(a) * r)), 0.4, Math.max(2, Math.min(map.h - 3, me.y + Math.sin(a) * r))); d.vx = (Math.random() - 0.5) * 0.9; d.vy = (Math.random() - 0.5) * 0.9; d.far = false; continue; }
    d.o.position.x += d.vx * dt; d.o.position.z += d.vy * dt; d.o.rotation.y += dt * 0.4; d.o.position.y = 0.4 + Math.sin(W.t + d.vx * 9) * 0.12;
    if (dd < 0.75) { for (let k = 0; k < 6; k++) { const nx = me.x + ex / (dd || 1) * 0.12, ny = me.y + ey / (dd || 1) * 0.12; if (canStand(nx, ny)) { me.x = nx; me.y = ny; } } d.vx = -d.vx; d.vy = -d.vy; if (Math.random() < 0.3) ui.toast(story.BELT.debris, 1800); }
  }
  const md = m.miner, mo = W.tileObjs.get('miner');
  if (md && mo) {                                            // the mining unit: one rock every few seconds, then it waits for her
    minerT -= dt; const arm = mo.children[0] && mo.children[0].userData.arm;
    if (arm) arm.rotation.x = minerT > 3.6 ? Math.sin(W.t * 40) * 0.15 : 0;
    if (minerT <= 0) {
      minerT = 4.5; const r = sim.minerWork(S);
      if (r.ok) { mo.rotation.y = Math.atan2(r.x + 1.5 - mo.position.x, r.y + 1.5 - mo.position.z); W.puff(r.x + 1.5, r.y + 1.5, 0xb9b0a4, 10, 0.4); sfx('dig'); floatText(mo.position.x, mo.position.z, r.got.length ? '+' + r.got.map((id) => ITEMS[id].name).join(', ') : 'dust'); if (r.swapped) ui.toast(`${S.miner.name} swapped in a charged battery from your rucksack.`, 2400); minerSaid = ''; }
      else if (r.msg !== minerSaid) { minerSaid = r.msg; bubble(mo, r.full ? 'Hopper full! Beep.' : r.flat ? 'Battery flat…' : 'Nothing left in reach.', 3.6); if (r.flat || r.full) ui.toast(r.msg, 3200); }
    }
    if (md.hold.length && Math.hypot(md.x + 1 - me.x, md.y + 1 - me.y) < 1.4) { const r = sim.minerCollect(S); if (r.gained.length) { ui.gainedToast(r.gained); sfx('pick'); refreshHud(); } }
  }
}
async function leaveBelt(how) {
  const r = sim.beltHome(S, how); if (!r.ok) return ui.toast(r.msg);
  sfx('door'); W.unplace('miner');
  if (how !== 'pad') { busy = true; await ui.fade(true, 500); busy = false; mode = 'talk'; await ui.say([{ who: 'narrator', text: how === 'tow' ? story.BELT.tow : story.BELT.pod }]); mode = 'play'; }
  await go(backHome({ map: 'hangar', x: 8, y: 7.6, dir: 0 }));
}

// ---------------------------------------------------------------- what E and Space would do here
function propAt(tx, ty) { return map.props.find((p) => p.act && !(p.unless && S.flags[p.unless]) && !(p.when && !S.flags[p.when]) && tx >= Math.floor(p.x) && tx < Math.floor(p.x) + p.w && ty >= Math.floor(p.y) && ty < Math.floor(p.y) + p.d); }
function fieldAt(tx, ty) { for (const f of map.fields || []) if (f !== map.field) { const x = tx - f.x, y = ty - f.y, fd = S.fields[f.id]; if (fd && x >= 0 && y >= 0 && x < fd.w && y < fd.h) return { f, x, y, tile: fd.tiles[y * fd.w + x] }; } const f = map.field; if (!f) return null; const x = tx - f.x, y = ty - f.y, fd = S.fields[f.id]; return x >= 0 && y >= 0 && x < fd.w && y < fd.h ? { f, x, y, tile: fd.tiles[y * fd.w + x] } : null; }
function pastureAt(tx, ty) { const P = map.pasture; if (!P) return null; const x = tx - P.x, y = ty - P.y; return x >= 0 && y >= 0 && x < P.w && y < P.h ? { x, y } : null; }
const waterAt = (tx, ty) => map.at(tx, ty) === 'w';

function probe() {                                   // → { label, run } for E
  const [tx, ty] = target();
  if (map.belt) return beltProbe(tx, ty);
  if (map.ruins && !S.mine) return null;
  if (map.ruins) return map.city && S.mine.mode === 'city' ? cityProbe(tx, ty) : null;
  { const tp = propAt(tx, ty); if (tp && tp.act === 'restore') return { label: 'Use the restoration terminal (fund projects)', run: () => act(tp) }; }   // the terminal wins over anyone standing near it
  { const c = catProbe(); if (c) return c; }
  const near = nearestNpc(1.5);
  // 2026-11-21: a passer-by no longer steals E from the thing Sato is facing (the lift, a door, a sign, a mailbox): they win only when
  // they stand in front of her, or there is nothing to use there. Shop counters keep the keeper (talk to buy).
  const facing = propAt(tx, ty), np = near && npcs.get(near), inFront = np && Math.hypot(np.actor.x - (tx + 0.5), np.actor.y - (ty + 0.5)) < 0.95;
  const doorHere = !map.belt && (map.doors || []).some((q) => (q.x === tx && q.y === ty) || (q.x === Math.floor(me.x) && q.y === Math.floor(me.y)));
  if (near && (inFront || ((!facing || !facing.act || facing.act === 'counter') && !doorHere))) return { label: `Talk to ${S.npc[near] && S.npc[near].met ? NPCS[near].short || NPCS[near].name : 'the stranger'}`, run: () => talkTo(near) };
  const pu = pupils.find((q) => Math.hypot(q.a.x - me.x, q.a.y - me.y) < 1.3);
  if (pu) return { label: `Say hello to ${pu.name}`, run: () => { pu.a.face(me.x, me.y); ui.say([{ who: 'narrator', text: pu.lines ? pick(pu.lines) : pick(story.LOWER.pupils) }]); } };
  const nb = nearestBot(1.4);
  if (nb && S.robots[nb.i]) { const r = S.robots[nb.i], held = sim.selected(S); if (held && held.id === 'battery_full') return { label: `Give ${r.name} a charged battery`, run: () => { const q = sim.chargeRobot(S, nb.i); ui.toast(q.msg); if (q.ok) { sfx('good'); bubble(nb.o, 'Bzzt! ♥'); } refreshHud(); } }; return { label: `Talk to ${r.name} (battery ${r.charge}%)`, run: () => talkBot(nb) }; }
  const pl = placedProbe(tx, ty); if (pl) return pl;
  if (map.id === 'farm' && S.flags.feed_mill && map.millAt) { const [mx, my, mw, md] = map.millAt; if (tx >= mx && tx < mx + mw && ty >= my && ty < my + md) return { label: `Put crops in the feed mill (${sim.millCount(S)}/${sim.millCap(S)})`, run: () => ui.siloWindow(S, refreshHud) }; }
  const p = propAt(tx, ty) || (map.id === 'south' ? propAt(Math.floor(me.x), Math.floor(me.y)) : null);
  if (p) {
    if (p.act === 'counter' && p.shop) return { label: 'Use the Grand Market terminal', run: () => ui.marketWindow(S, refreshHud) };
    if (p.act === 'hydro') return hydroProbe(p);
    if (p.act === 'counter') { const k = nearestNpc(3.2); if (k) return { label: `Talk to ${NPCS[k].short || NPCS[k].name}`, run: () => talkTo(k) }; if (map.id === 'hall') return { label: 'Nobody is at the desk', run: () => ui.toast('Nobody is at the desk just now.') }; return { label: 'Nobody is at the counter', run: () => ui.toast('Nobody is here to serve just now.') }; }
    if (p.act === 'home' || (p.act === 'house' && p.home)) return homeProbe(p.home) || { label: 'Knock', run: () => act(p) };
    if (p.act === 'mail') return mailProbe(p.home);
    if (p.act === 'flavour') return { label: p.label, run: () => { sfx('good'); ui.say([{ who: 'narrator', text: p.say }]); } };   // the villa's comforts: a line, no rules
    if (p.act === 'hours') return { label: `Read the opening hours: ${(story.PLACES[p.place] || {}).name || 'sign'}`, run: () => act(p) };
    if (p.act === 'villalift') return { label: 'Call the lift', run: () => act(p) };
    if (VILLA_ACTS.has(p.act)) return { label: p.label, run: () => act(p) };   // the villa's working rooms (villaRoom below)
    if (p.act === 'pump') return pumpProbe(p);
    if (p.act === 'cask') return caskProbe(p);
    if (p.act === 'bed' && p.bed != null) return bedProbe(p);   // a catacomb growing bed (the farmhouse bed has no bed number: it is for sleeping)
    if (p.act === 'terminal') return { label: S.lower && S.lower.logs && S.lower.logs[p.log] != null ? `${p.label} (log recovered)` : p.kind === 'crypt_wall' ? 'Read the scratches on the wall' : `Recover the log from the ${p.label.toLowerCase()}`, run: () => act(p) };
    const L = { autofeed: p.label || 'Run auto-feed dispenser', autobrush: p.label || 'Run auto-brush', automilk: p.label || 'Run milking station', autoshear: p.label || 'Run shearing & goat milking stand', pump_house: (() => { const ps = sim.pumpHouseStatus(S); return ps.active ? `Open Pump House (${ps.days} dawn watering${ps.days === 1 ? '' : 's'} queued)` : 'Open Pump House (pressurize colony irrigation)'; })(), courier_post: 'Open Courier Post (express parcels & villager gift delivery)', bathhouse: 'Enter the Bathhouse cedar steam room', observatory: "Open Sato's Watch Observatory (barometer & Sky Atlas)", guardian_bounty: "Check Guardians' Post Bounty Board", ranger_post: "Check in at the Ranger's Hut Outpost", gov_commission: "Check Governor's Garden Civic Commission", sky_survey: 'Survey the Starlight Lookout', coffee_harvest: 'Pick colony coffee beans', vineyard_harvest: 'Pick noble wine-grapes', seed_vault: 'Open the Seed Vault', founding_tree: 'Stand beneath the Founding Tree', deer_spot: S.flags.south_deer ? 'Watch the deer at the forest edge' : 'Look toward the quiet forest edge', concert_hall: sim.concertCan(S) ? 'Attend the evening concert' : 'Look at the Concert Hall', hall_of_names: 'Read the Hall of Names', hover_trial: hoverTrial ? 'Cancel the hover-board time trial' : S.flags.hoverBest ? `Start the hover-board loop trial (best ${Number(S.flags.hoverBest).toFixed(2)}s)` : 'Start the hover-board loop trial', suitebed: 'Go to bed in the suite', outfit: 'Change clothes', alarm: `Set the alarm clock (${sim.wakeAt(S) / 60}:00)`, letter: 'Write a letter at the desk', rocker: 'Sit in the rocking chair', armchair: 'Nap in the armchair', dresser: 'Dress up at the mirror', vase: 'Take a flower from the vase', porch: 'Sit on the porch bench', telescope: 'Look through the telescope', letters: sim.mailWaiting(S) ? `Check the mailbox (${sim.mailWaiting(S)} letter${sim.mailWaiting(S) > 1 ? 's' : ''})` : 'Look in the mailbox', hottub: S.cal.minute >= sim.TUB_FROM ? 'Soak in the hot tub' : 'Lift the hot tub lid', aquarium: 'Look at the fish tank', piano: 'Play the piano', lift: 'Ride the spoke lift', restore: 'Use the restoration terminal', vault: sim.vaultReady(S).ok ? 'Open the round door' : 'Look at the sealed round door', works: S.flags.ld_works ? 'Use the Works press' : 'Look at the sleeping press', recycle: 'Use the recycling bin', arena: sim.hubCupDay(S) && !S.flags['hubcup_y' + S.cal.year] ? 'Take your five throws in the Hub Cup' : 'Look at the zero-g drum', vents: S.flags.ld_vents ? `Soak in the vent bath (${S.flags.ld_reactor ? 'free' : sim.VENT_PRICE + ' cr'})` : 'Look at the cold bath', reactor: `Work at the reactor console (${sim.reactorDone(S)}/${sim.REACTOR_STEPS.length})`, launch: 'Suit up at the launch cradle: fly out to the belt', batterywall: (() => { const w = sim.wallInfo(S); return w.full ? `Take ${w.full} charged batter${w.full > 1 ? 'ies' : 'y'} off the wall` : `Use the battery wall (${w.empty}/${sim.WALL_SLOTS} charging)`; })(), deck: 'Ride up to the observation deck', transit: 'Use the transit pad', garage: 'Fly the Pallas from your garage', refit: 'Use the Pallas refit gantry', shuttle: `Board Maris's shuttle to the Old World (${sim.shuttleFare(S) ? sim.shuttleFare(S) + ' cr' : 'free'})`, liftdown: 'Ride the spoke lift (Eden Central, the Lower deck)', liftup: 'Ride the spoke lift (Willowfall, the Lower deck)', gallery: 'Sit and look out of the great window', house: 'Try the door', silo: 'Open the silo', solaryard: 'Use the solar yard terminal', stargaze: S.cal.minute >= 19 * 60 ? "Stargaze at Sato's Watch" : "Open Sato's Watch Observatory", onsen: 'Soak in the onsen', bin: sim.basketHeld(S) ? `Tip the basket into the bin (${sim.basketTotal(S)})` : 'Put the held item in the shipping bin', well: 'Fill the watering can', sign: 'Read', bed: 'Go to bed', radio: 'Watch the colony forecast', feedcow: 'Fill the troughs', feedhen: 'Fill the feeder', eggs: 'Collect the eggs', feedfold: 'Fill the fold troughs', feedduck: 'Fill the duck feeder', duckeggs: 'Look in the nest box', candles: 'Light a memorial candle', museum: 'Look at the Memory Room', books: 'Read a book', storage: p.label ? `Open the ${p.label.toLowerCase()}` : 'Open the storage box', fridge: p.label ? `Open the ${p.label.toLowerCase()}` : 'Open the fridge', cellar_cabinet: p.label ? `Open the ${p.label.toLowerCase()}` : 'Open the vintage cellar cabinet', kitchen: 'Cook something', calendar: 'Read the noticeboard' }[p.act];
    return { label: L, run: () => act(p) };
  }
  const fa = fieldAt(tx, ty) || fieldAt(Math.floor(me.x), Math.floor(me.y));
  if (fa && fa.tile.crop && !fa.tile.crop.dead && sim.cropStage(fa.tile.crop) === 3) return { label: `Harvest the ${CROPS[fa.tile.crop.id].name.toLowerCase()}${sim.basketHeld(S) ? ' into the basket' : ''}`, run: () => { const r = sim.harvest(S, fa.f.id, fa.x, fa.y); if (r.ok) { sfx('pick'); pickedToast(r); refreshChanged(fa.f.id, [{ x: fa.x, y: fa.y }]); goals(); } else ui.toast(r.msg); refreshHud(); } };
  if (fa && fa.tile.crop && !fa.tile.crop.dead && sim.selected(S)?.id === 'sickle') {
    const cname = CROPS[fa.tile.crop.id]?.name.toLowerCase() || 'crop';
    return { label: `Cut down the ${cname} with the sickle`, run: () => cutLivingCrop(fa) };
  }
  const wild = !map.indoor && plantAhead(['tree']);
  if (wild && wild.p.fruit && !felledAt(wild.pi) && sim.wildReady(S, wild.key, wild.p.fruit, !!map.wildShared)) return { label: `Pick ${ITEMS[WILD_TREES[wild.p.fruit].fruit].name.toLowerCase()}`, run: () => { const r = sim.pickWild(S, wild.key, wild.p.fruit, !!map.wildShared); if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); const f = wild.p.obj && wild.p.obj.userData.fruits; if (f) f.visible = false; } else ui.toast(r.msg); refreshHud(); } };
  const bush = !map.indoor && plantAhead(['bush']); if (bush && sim.bushReady(S, bush.key)) return { label: 'Pick berries', run: () => { const r = sim.pickBush(S, bush.key); if (r.ok) { sfx('pick'); pickedToast(r); W.swapProp(bush.p, 'bush', { model: 'bush_bare' }); } else ui.toast(r.msg); refreshHud(); } };
  const b = nearestBeast(1.4); if (b) return { label: `Pet ${S.animals[b.i].name}`, run: () => { const r = sim.petAnimal(S, b.i); ui.toast(r.msg || `${S.animals[b.i].name} seems pleased.`); floatText(b.o.position.x, b.o.position.z, '♥'); } };
  if (map.id === 'hill') for (const f of S.forage || []) { const [x, y] = spotXY(f.spot); if (Math.hypot(x + 0.5 - me.x, y + 0.5 - me.y) < 1.2) return { label: `Pick the ${ITEMS[f.id].name.toLowerCase()}`, run: () => { const r = sim.pickForage(S, f.spot); if (r.ok) { sfx('pick'); pickedToast(r); drawForage(); } else ui.toast(r.msg); refreshHud(); } }; }
  const hd = map.doors.find((q) => q.kind === 'home' && q.x === tx && q.y === ty); if (hd) return homeProbe(hd.home);   // facing someone's front door
  const d = map.doors.find((q) => q.x === Math.floor(me.x) && q.y === Math.floor(me.y)); if (d && d.kind === 'home') return homeProbe(d.home); if (d) return { label: d.kind === 'orbital_elevator' ? 'Ride the orbital elevator up to the hangar' : d.kind === 'house_back' ? (S.flags.home_5 ? (S.flags.house_back ? 'Go up to the bedroom suite' : 'Look up the stairs') : S.flags.house_back ? 'Go into the back bedroom' : 'Open the back door') : d.kind === 'cellar' ? (S.flags.cellar ? 'Go down to the cellar' : 'Lift the old trapdoor') : 'Go in', run: () => enterDoor(d) };
  return null;
}
// Homes (§15): a knock opens the door when they are in and awake, it is not late, and Sato is close enough (sim.visitRule).
const WHY_RANK = { shy: 0, late: 1, asleep: 2, out: 3, moved: 4 };
const residents = (key) => PEOPLE.filter((id) => story.homeKey(id, S.flags) === key && S.flags.partner !== id);
function homeAnswer(key) {
  const c = ctx(); let best = null;
  for (const id of residents(key)) { const r = sim.visitRule(S, id, story.presence(id, c)); if (r.ok) return { id, ...r }; if (!best || WHY_RANK[r.why] < WHY_RANK[best.why]) best = { id, ...r }; }
  if (best) return best;
  const moved = S.flags.partner && story.homeKey(S.flags.partner, S.flags) === key;
  return { id: null, ok: false, why: moved ? 'moved' : 'empty' };
}
const nameOf = (id) => NPCS[id].short || NPCS[id].name;
function homeProbe(key) {
  const H = homeAt(key); if (!H) return null; const r = homeAnswer(key);
  return { label: r.ok ? `Visit ${nameOf(r.id)} at home` : r.id ? `Knock at ${H.label.replace(/^The /, 'the ')}` : 'Read the note on the door', run: () => knock(key) };
}
// Mailboxes (2026-11-20): whose home it is, and a gift left for someone you cannot find (80% of handing it over; sim.mailGift).
const fullName = (id) => NPCS[id].name;
const giftable = (s) => s && ITEMS[s.id] && !['tool', 'seed'].includes(ITEMS[s.id].kind) && s.id !== 'pendant';
function mailProbe(key) {
  const who = residents(key), s = sim.selected(S), moved = S.flags.partner && story.homeKey(S.flags.partner, S.flags) === key;
  if (!who.length) return { label: moved ? 'Read the card on the mailbox' : 'An empty mailbox', run: () => ui.toast(moved ? story.HOME_NOTES.moved : 'An empty mailbox. Nobody lives here just now.', 3600) };
  if (!giftable(s)) return { label: `Mailbox: ${who.map(fullName).join(' & ')}`, run: () => ui.toast(`The mailbox of ${who.map(fullName).join(' and ')}. Hold something to give and press E to leave it as a gift (worth a little less than handing it over).`, 4200) };
  return { label: `Leave the ${ITEMS[s.id].name.toLowerCase()} in ${who.length > 1 ? 'the Thornes\'' : nameOf(who[0]) + '\'s'} mailbox`, run: () => postGift(who) };
}
async function postGift(who) {
  let id = who[0];
  if (who.length > 1) { mode = 'talk'; const i = await ui.choose('Who is it for?', [...who.map(nameOf), 'Never mind']); mode = 'play'; if (i >= who.length) return; id = who[i]; }
  const s = sim.selected(S), nm = ITEMS[s.id].name.toLowerCase(), r = sim.mailGift(S, id, S.player.sel, story.giftTier(id, s.id), isBirthday(id));
  if (!r.ok) return ui.toast(r.msg);
  sfx('drop'); ui.toast(`You leave the ${nm} in ${nameOf(id)}'s mailbox.${r.later ? ` ${nameOf(id)} has already had a gift today: pleased, but less so.` : ''}`, 3800); refreshHud();
}
// A guest at bedtime (or late, or when the host has to go out) is wished goodnight and shown to the door, never just left alone.
function homeBedtime() {
  if (!map || !map.home || mode !== 'play' || busy) return false;
  const c = ctx(), who = residents(map.home); if (!who.length) return false;
  const late = c.minute >= sim.VISIT_LATE && !who.includes(S.flags.sweet), pr = who.map((id) => story.presence(id, c));
  if (!late && pr.includes('home')) return false;
  const host = who.find((id, i) => pr[i] !== 'home' && npcs.has(id)) || who.find((id) => npcs.has(id)) || who[0], i = who.indexOf(host), out = !late && pr[i] === 'out';
  const n = npcs.get(host); if (n) n.actor.face(me.x, me.y);
  mode = 'talk';
  (async () => { await ui.say([{ who: host, text: out ? story.HOME_NOTES.byeOut : story.HOME_NOTES.goodnight }]); mode = 'play'; sfx('door'); await go(outsideOf(map.id)); })();
  return true;
}
let knockT = 0;
async function knock(key, walkedIn = false) {
  const r = homeAnswer(key), L = (r.id && story.HOME_LINES[r.id]) || {}, N = story.HOME_NOTES;
  if (r.ok) { sfx('door'); return go(doorTarget('home_' + key)); }
  const line = r.why === 'shy' ? { who: r.id, text: L.shy } : { who: 'narrator', text: r.why === 'out' ? L.note : r.why === 'asleep' ? L.asleep : r.why === 'late' ? N.late : r.why === 'moved' ? N.moved : N[key] || 'Nobody answers.' };
  if (walkedIn) { if (knockT > performance.now()) return; knockT = performance.now() + 3000; return ui.toast(line.who === 'narrator' ? line.text : `${nameOf(line.who)}: “${line.text}”`, 4200); }
  mode = 'talk'; if (r.id && r.why !== 'moved') sfx('door'); await ui.say([line]); mode = 'play';
}
function enterDoor(d) {
  if (d.kind === 'home') return knock(d.home, true);
  if (d.lock && !S.flags[d.lock] && map.estate && d.lock !== 'glasshouse2') return ui.toast(`Ruess built this as a clean, empty shell. He can fit it out at the Workshop.`, 4200);
  if (d.lock && !S.flags[d.lock]) return ui.toast({ fold: 'The old stone fold has no roof, and the gate hangs by one hinge. Prof. Ruess could mend it.', duckhouse: 'The duck house is a tumble of planks by the pond. Prof. Ruess could rebuild it.', house_back: S.flags.home_5 ? 'The stairs climb to a bare second floor: concrete and daylight. Prof. Ruess could fit out a bedroom suite.' : 'The door opens on a cupboard full of old crates. Prof. Ruess could build a bedroom out the back.', cellar: 'The trapdoor lifts on a crawlspace of rubble and cold air. Prof. Ruess could dig it out into a cellar.' }[d.lock] || (d.lock === 'glasshouse2' ? 'Empty ground in the corner of the farm. With the hydro home, Ruess builds a second glasshouse here.' : 'The old greenhouse is a wreck of broken frames. Prof. Ruess could repair it.'));
  sfx('door'); go(doorTarget(d.to.map));
  if (d.kind === 'orbital_elevator') ui.toast(story.ELEVATOR.up, 4200);
}
async function act(p) {
  const s = sim.selected(S);
  switch (p.act) {
    case 'onsen': await soakOnsen(); break;
    case 'liftdown': case 'liftup': case 'lift': await rideLift(map.id); break;
    case 'restore': await restoreTerminal(); break;
    case 'terminal': await readLog(p); break;
    case 'vault': await vaultDoor(); break;
    case 'works': await worksPress(); break;
    case 'recycle': await recycleBin(); break;
    case 'vents': await ventBath(); break;
    case 'reactor': await reactorConsole(); break;
    case 'arena': await hubCup(); break;
    case 'gallery': { const r = sim.gallerySit(S); mode = 'talk'; const G = story.CENTRAL; await ui.say([{ who: 'narrator', text: r.night ? G.gallery[sim.absDay(S) % G.gallery.length] : G.galleryDay }]); mode = 'play'; if (r.restored) { sfx('good'); ui.toast(`You sit a while. +${r.restored} stamina.`); } break; }
    case 'candles': { const c = story.CHURCH.candles; ui.say([{ who: 'narrator', text: c[(sim.absDay(S) + Math.floor(S.cal.minute / 120)) % c.length] }]); break; }
    case 'home': await knock(p.home); break;
    case 'hours': { mode = 'talk'; const c = ctx(); await ui.say([{ who: 'narrator', text: story.hoursSign(p.place, { season: c.season, year: c.year, flags: S.flags, partner: c.partner }) || '…' }]); mode = 'play'; break; }
    case 'house': if (p.home) { await knock(p.home); break; } ui.say([{ who: 'narrator', text: (S.flags.ld_rehoused && story.LOWER.houses[p.house]) || CENTRAL_HOUSES[p.house] || 'The door is locked.' }]); break;
    case 'stargaze': await stargaze(); break;
    case 'silo': ui.siloWindow(S, refreshHud); break;
    case 'solaryard': { const r = sim.yardDeposit(S); ui.toast(r.msg); if (r.ok) sfx('drop'); break; }
    case 'bin': { if (s && s.id === 'basket') { const r = sim.shipBasket(S); ui.toast(r.msg); if (r.ok) sfx('drop'); goals(); break; } if (!s) return ui.toast('Hold something to ship it. Maris collects at five.'); const r = sim.ship(S, S.player.sel); ui.toast(r.msg || (r.ok ? 'In the bin.' : 'That cannot be shipped.')); if (r.ok) sfx('drop'); goals(); break; }
    case 'well': { const r = sim.refillCan(S); ui.toast(r.msg || 'The watering can is full.'); if (r.ok) sfx('water'); break; }
    case 'sign': ui.say([{ who: 'narrator', text: (S.flags.ld_vault && story.SIGNS_VAULT[p.sign]) || story.SIGNS[p.sign] || '…' }]); break;
    case 'storage': ui.boxWindow(S, 'storage', refreshHud, sim.homeLevel(S) > 1 ? 'Storage (every cabinet in the house)' : 'Storage box'); break;
    case 'fridge': if (!S.flags.kitchen) ui.say([{ who: 'narrator', text: 'An old cold-locker from a ship, standing in the corner unplugged. Prof. Ruess could connect it with a kitchen refit.' }]); else ui.boxWindow(S, 'fridge', refreshHud, sim.homeLevel(S) >= 3 ? 'The fridges (they share one store)' : 'The fridge'); break;
    case 'cellar_cabinet': ui.boxWindow(S, 'cellar_cabinet', refreshHud, 'Vintage cellar cabinet'); break;
    case 'kitchen': if (!S.flags.kitchen) ui.say([{ who: 'narrator', text: 'A cold stove and a dry sink. Prof. Ruess at the Workshop can refit the kitchen.' }]); else ui.kitchenWindow(S, (r) => { if (r && r.ok) sfx('good'); refreshHud(); }); break;
    case 'calendar': { const f = story.FESTIVALS.filter((x) => x.season === S.cal.season && x.day >= S.cal.day); const bd = Object.values(NPCS).filter((n) => n.id !== 'sato' && n.birthday && n.birthday.season === S.cal.season && n.birthday.day >= S.cal.day && S.npc[n.id] && S.npc[n.id].met); ui.say([{ who: 'narrator', text: `The noticeboard. ${f.length ? 'Coming up: ' + f.map((x) => `${x.name} on day ${x.day}`).join(', ') + '.' : 'No more festivals this season.'} ${bd.length ? 'Birthdays: ' + bd.map((n) => `${n.short || n.name} on day ${n.birthday.day}`).join(', ') + '.' : ''}` }]); break; }
    case 'refit': { mode = 'talk'; if (!S.flags.sawRefit) { sim.setFlag(S, 'sawRefit'); await ui.say([{ who: 'vashti', text: 'That bench runs the gantry over your Pallas. Bring me belt ore and I will make it tougher, faster, sharper. One line at a time.' }]); } mode = 'play';
      const allModKeys = [...Object.keys(sim.PALLAS_MODS), ...Object.keys(sim.HYPERION_MODS), ...Object.keys(sim.HYPERION_KAI_MODS)];
      const before = allModKeys.reduce((n, k) => n + sim.pallasLevel(S, k), 0), mechBefore = sim.activeMech(S);
      await ui.shop(S, 'pallas', 'vashti', refreshHud);
      const mechNow = sim.activeMech(S);
      if (mechNow !== mechBefore) {
        weapon = mechNow === 'pallas' ? 'blaster' : 'sniper';
        if (map.id === 'hangar') {
          const oldP = W.actors.get('pallas_parked'); if (oldP) { oldP.dispose(); W.actors.delete('pallas_parked'); }
          const pal = new Actor(W, 'pallas_parked', lookOf('sato'), mechOpts(mechNow));
          pal.x = 8; pal.y = 4; pal.dir = 0; W.actors.set('pallas_parked', pal);
        }
      }
      refreshHud();
      if (allModKeys.reduce((n, k) => n + sim.pallasLevel(S, k), 0) > before || mechNow !== mechBefore) {
        sfx('good'); W.shake = 0.15;
        for (let k = 0; k < 5; k++) setTimeout(() => W.puff(8 + (Math.random() - 0.5) * 1.2, 4 + (Math.random() - 0.5) * 0.8, k % 2 ? 0xffd36a : (mechNow === 'hyperion_kai' ? 0x54f2ff : 0x6effb0), 8, 1.2 + Math.random() * 1.4), k * 220);
        floatText(8, 4, mechNow !== mechBefore ? (mechNow === 'hyperion_kai' ? 'Hyperion Kai!' : mechNow === 'hyperion' ? 'Hyperion!' : 'Pallas!') : 'refit!');
      }
      break; }
    case 'letters': {
      if (!sim.mailWaiting(S)) { ui.toast(sim.readMail(S).msg, 3000); break; }
      mode = 'talk';
      while (sim.mailWaiting(S)) {
        const r = sim.readMail(S), m = r.letter, nm = NPCS[m.from] ? NPCS[m.from].name : m.from, text = m.card ? story.CARDS[m.from] : story.LETTERS[m.from][m.n];
        sfx('door'); await ui.say([{ who: 'narrator', text: m.card ? `A birthday card from ${nm}:` : `A letter from ${nm}:` }, { who: m.from, text }]);
        if (r.kept) { ui.toast(r.msg, 3600); break; }
        if (r.gained.length) { ui.gainedToast(r.gained); sfx('pick'); }
      }
      mode = 'play'; refreshHud(); break;
    }
    case 'hottub': { const r = sim.useHotTub(S); ui.toast(r.msg, 4200); if (r.ok) { sfx('good'); W.puff(p.x + 1, p.y + 1, 0xffffff, 10, 1.2); if (r.partner && NPCS[r.partner]) floatText(p.x + 1, p.y + 1, '♥'); } refreshHud(); break; }
    case 'rocker': case 'armchair': case 'dresser': case 'vase': case 'porch': {   // what the furniture does (sim.useDecor, 2026-12-06)
      const r = sim.useDecor(S, p.act); ui.toast(r.msg, 4200); if (r.ok) { sfx('good'); if (r.nap) W.setTime(S.cal.minute, S.weather, map); } refreshHud(); break; }
    case 'telescope': { const r = sim.useTelescope(S); ui.toast(r.msg, 4200); if (r.ok) sfx('good'); refreshHud(); break; }
    case 'aquarium': {
      const cap = sim.tankCap(S), cnt = sim.tankCount(S), nxt = sim.tankNextTier(S);
      const hasFish = S.tank && S.tank.length > 0;
      if (hasFish || nxt) {
        const opts = [];
        if (hasFish) { opts.push('Net them into your rucksack', 'Carry them to the shipping bin'); }
        if (nxt) {
          const reqTxt = [`${nxt.price.toLocaleString('en-GB')} cr`, ...nxt.req.map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`)].join(', ');
          opts.push(`Upgrade to ${nxt.name} (${nxt.max} fish · ${reqTxt})`);
        }
        opts.push('Just look');
        mode = 'talk';
        const title = hasFish
          ? `The fish tank (${cnt}/${cap}) · ${S.tank.map((t) => `${t.n} ${ITEMS[t.id].name.toLowerCase()}`).join(', ')}`
          : `The fish tank (${cnt}/${cap} · ${sim.TANK_TIERS[sim.tankLevel(S)].name})`;
        const k = await ui.choose(title, opts); mode = 'play';
        const pick = opts[k];
        if (pick === 'Net them into your rucksack') { const r = sim.tankTake(S); if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); } else ui.toast(r.msg); break; }
        if (pick === 'Carry them to the shipping bin') { const r = sim.tankShip(S); ui.toast(r.msg); if (r.ok) sfx('drop'); break; }
        if (pick && pick.startsWith('Upgrade to ')) { const r = sim.upgradeTank(S); ui.toast(r.msg, 4200); if (r.ok) { sfx('good'); save(); } break; }
      }
      const caught = Object.entries(S.fishLog || {}).filter(([, n]) => n > 0).sort((a, b) => (ITEMS[b[0]].sell || 0) - (ITEMS[a[0]].sell || 0));
      ui.toast(caught.length ? `The tank (${cnt}/${cap}): ${caught.slice(0, 6).map(([id]) => ITEMS[id].name).join(', ')}${caught.length > 6 ? ` and ${caught.length - 6} more` : ''}. ${caught.length} kinds caught in all.` : `The tank (${cnt}/${cap}) is clean, lit and empty. Catch something worth showing off.`, 4600); break; }
    case 'gym': case 'swim': case 'bar': case 'grill': case 'dance': case 'grandpiano': case 'arcade': await villaRoom(p); break;
    case 'commons': case 'inspect': case 'shelterrest': case 'nightstall': case 'mystall': case 'research': await commonsAct(p); break;
    case 'piano': { sfx('piano'); const pt = S.flags.partner && NPCS[S.flags.partner]; ui.toast(pt ? `You pick out the old colony anthem, slowly. ${pt.short || pt.name} hums along from the kitchen, a little off-key, on purpose.` : 'You pick out the old colony anthem, one finger at a time. By the second verse it almost sounds like music.', 4200); break; }
    case 'radio': { const l = S.flags.ld_vault && sim.absDay(S) % 2 ? story.RADIO_VAULT : story.RADIO[S.weatherTomorrow] || story.RADIO.sun; ui.say([{ who: 'narrator', text: 'The radio crackles. ' + (Array.isArray(l) ? l[(S.cal.day + S.cal.season) % l.length] : l) }]); break; }
    case 'suitebed': { mode = 'talk'; const i = await ui.choose('The suite bed', ['Sleep here until morning', 'Save the game', 'Not yet']); mode = 'play'; if (i === 0) { const r = sim.suiteSleep(S); if (r.ok) { sleepIn = 'house_back'; await night(false); } else ui.toast(r.msg); } else if (i === 1) { save(); ui.toast('Saved.'); } break; }
    case 'outfit': { const ks = sim.ownedOutfits(S), now = sim.outfitToday(S), cur = sim.outfitDef(S, now); mode = 'talk'; const i = await ui.choose(`The wardrobe (wearing: ${cur.name.toLowerCase()}) — Pia tailors more!`, [...ks.map((k) => { const d = sim.outfitDef(S, k); return `${d.name}: ${d.desc}`; }), 'Leave it']); mode = 'play'; if (i >= 0 && i < ks.length) { const r = sim.wearOutfit(S, ks[i]); ui.toast(r.msg); if (r.ok) { syncPlayerOutfit(true); refreshHud(); } } break; }
    case 'alarm': { const T = sim.WAKE_TIMES; mode = 'talk'; const i = await ui.choose(`The alarm clock (set for ${sim.wakeAt(S) / 60}:00)`, ['5:00: more day, 10 less rest', '6:00: as usual', '7:00: a lie-in, 10 more rest', 'Leave it']); mode = 'play'; if (i >= 0 && i < T.length) ui.toast(sim.setAlarm(S, T[i]).msg); break; }
    case 'letter': { const who = sim.pen(S).slice(0, 8); if (!who.length) { ui.toast('You have nobody to write to yet. Go and meet the village.'); break; } mode = 'talk'; const i = await ui.choose('Write a letter to…', [...who.map((id) => (NPCS[id] && NPCS[id].name) || id), 'Not today']); mode = 'play'; if (i >= 0 && i < who.length) { const r = sim.writeLetter(S, who[i]); ui.toast(r.msg); if (r.ok) sfx('pick'); } break; }
    case 'bed': { mode = 'talk'; const i = await ui.choose('The bed', ['Sleep until morning', 'Save the game', 'Look through your memories', 'Not yet']); mode = 'play'; if (i === 0) await night(false); else if (i === 1) { save(); ui.toast('Saved.'); } else if (i === 2) toggleJournal('memories'); break; }
    case 'feedfold': { const a = sim.feedAll(S, 'goat'), b = sim.feedAll(S, 'sheep'), ok = a.ok || b.ok; ui.toast(ok ? 'You filled the troughs.' : (S.animals.some((x) => x.kind === 'goat' || x.kind === 'sheep') ? a.msg || b.msg : 'The fold is empty. Corran sells goats and sheep.')); if (ok) sfx('drop'); break; }
    case 'feedduck': { const r = sim.feedAll(S, 'duck'); ui.toast(r.msg || (r.ok ? 'Fed.' : 'Nothing to feed.')); if (r.ok) sfx('drop'); break; }
    case 'duckeggs': { const r = sim.collectDuckEggs(S); if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); } else ui.toast(r.msg); drawDuckEggs(); break; }
    case 'feedcow': case 'feedhen': { const r = sim.feedAll(S, p.act === 'feedcow' ? 'cow' : 'chicken'); ui.toast(r.msg || (r.ok ? 'Fed.' : 'Nothing to feed.')); if (r.ok) sfx('drop'); break; }
    case 'autofeed': { const r = sim.estateAutoFeed(S, map.beasts || ['cow', 'goat', 'sheep', 'chicken', 'duck']); ui.toast(r.msg); if (r.ok) sfx('drop'); break; }
    case 'autobrush': { const r = sim.estateAutoBrush(S, map.beasts || ['cow', 'goat', 'sheep']); ui.toast(r.msg); if (r.ok && r.brushed) { sfx('good'); for (const b of beasts) floatText(b.o.position.x, b.o.position.z, '♥'); } break; }
    case 'automilk': { const r = sim.estateAutoMilk(S, ['cow']); ui.toast(r.msg); if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); } break; }
    case 'autoshear': { const r = sim.estateAutoShear(S); ui.toast(r.msg); if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); for (const b of beasts) if (S.animals[b.i]?.kind === 'sheep') { const o = W.place('beast' + b.i, 'sheep', b.o.position.x, b.o.position.z, { wool: sim.woolShown(S.animals[b.i]) }); o.rotation.y = b.o.rotation.y; b.o = o; } } break; }
    case 'eggs': { const r = sim.collectEggs(S); if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); } else ui.toast(r.msg || 'No eggs today.'); drawEggs(); break; }
    case 'books': { const h = pick(story.HELP); ui.say([{ who: 'narrator', text: `Sato takes down a book: “${h.title}”.` }, { who: 'narrator', text: h.body.split('\n').slice(0, 3).join(' ') }]); break; }
    case 'museum': ui.museum(S, RELICS.map((r) => ({ id: r.id, text: story.RUINS.relic[r.id] }))); break;
    case 'launch': await launchBelt(); break;
    case 'batterywall': { const r = sim.useWall(S); ui.toast(r.msg); if (r.ok) sfx(r.gained && r.gained.length ? 'pick' : 'drop'); break; }
    case 'transit': await transitPad(); break;
    case 'deck': { const r = sim.useDeck(S); ui.toast(r.msg, 4200); if (r.ok) sfx('good'); break; }
    case 'villalift': await villaLift(); break;
    case 'garage': await garageLaunch(); break;
    case 'shuttle': await boardShuttle(); break;
    case 'coffee_harvest': {
      const r = sim.harvestCoffee(S);
      if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); W.puff(p.x + p.w / 2, p.y + p.d / 2, 0x6b4226, 10, 0.8); }
      ui.toast(r.msg, 3600);
      break;
    }
    case 'vineyard_harvest': {
      const r = sim.harvestVineyard(S);
      if (r.ok) { sfx('pick'); ui.gainedToast(r.gained); W.puff(p.x + p.w / 2, p.y + p.d / 2, 0x6a3a8a, 10, 0.8); }
      ui.toast(r.msg, 3600);
      break;
    }
    case 'seed_vault':
      ui.seedVaultWindow(S, (r) => {
        if (r && r.ok) {
          sfx('good');
          if (r.unlocked) {
            ui.celebrate(`${r.unlocked.name}: ${r.unlocked.desc}`);
            if (r.unlocked.key === 'deer') go({ map: 'south', x: me.x, y: me.y, dir: me.dir }, { quick: true });
          }
          save();
        }
        refreshHud();
      });
      break;
    case 'founding_tree': {
      const sc = story.SOUTH_SCENES && story.SOUTH_SCENES.founding_tree;
      if (sc && sc.lines) { mode = 'talk'; await ui.say(sc.lines); mode = 'play'; }
      break;
    }
    case 'gov_commission': {
      const c = sim.govCommission(S);
      if (c.done) {
        ui.toast('Governor\'s Garden: Civic commission filled for this cycle. Check back in a few days.', 3600);
      } else if (c.have >= c.n) {
        const r = sim.fillGovCommission(S);
        ui.toast(r.msg, 4500);
        if (r.ok) { sfx('good'); save(); refreshHud(); }
      } else {
        ui.toast(`Governor's Garden commission: Bring ${c.n} × ${c.itemName} (${c.label}) for ${c.pay} cr + town friendship. You have ${c.have}.`, 4800);
      }
      break;
    }
    case 'sky_survey': {
      const r = sim.skySurvey(S);
      ui.toast(r.msg, 4400);
      if (r.ok) { sfx('good'); save(); refreshHud(); }
      break;
    }
    case 'guardian_bounty': {
      const b = sim.guardianBounty(S);
      if (b.claimed) {
        ui.toast(`Guardians' Post: Bounty complete (${b.label}). A new Old World contract posts next cycle.`, 3600);
      } else if (b.kills >= b.need) {
        const r = sim.claimGuardianBounty(S);
        ui.toast(r.msg, 4600);
        if (r.ok) { sfx('good'); save(); refreshHud(); }
      } else {
        ui.toast(`Guardians' Post Bounty: ${b.label} (${b.kills}/${b.need}) · Reward: ${b.pay} cr + ${b.n} × ${b.oreName}.`, 4800);
      }
      break;
    }
    case 'ranger_post': {
      const r = sim.rangerCheckIn(S);
      ui.toast(r.msg, 4800);
      if (r.ok) { sfx('good'); save(); refreshHud(); }
      break;
    }
    case 'pump_house':
      ui.pumpHouseWindow(S, (r) => {
        if (r && r.ok) { sfx('good'); save(); }
        refreshHud();
      });
      break;
    case 'courier_post':
      ui.courierPostWindow(S, (r) => {
        if (r && r.ok) { sfx('good'); goals(); save(); }
        refreshHud();
      }, (npcId, itemId) => ({ tier: story.giftTier(npcId, itemId), birthday: isBirthday(npcId) }));
      break;
    case 'bathhouse':
      ui.bathhouseWindow(S, (r) => {
        if (r && r.ok) {
          sfx('good');
          W.setTime(S.cal.minute, S.weather, map);
          placeNpcs(true);
          floatText(me.x, me.y, '♨');
          save();
        }
        refreshHud();
      });
      break;
    case 'observatory':
      ui.observatoryWindow(S, (r) => {
        if (r && r.ok) { sfx('good'); save(); }
        refreshHud();
      }, () => stargaze());
      break;
    case 'deer_spot': {
      const sc = story.SOUTH_SCENES && story.SOUTH_SCENES.deer_spot;
      if (sc) { mode = 'talk'; await ui.say(S.flags.south_deer ? sc.lines : (sc.locked || sc.lines)); mode = 'play'; }
      break;
    }
    case 'hall_of_names': {
      const sc = story.SOUTH_SCENES && story.SOUTH_SCENES.hall_of_names;
      if (sc && sc.lines) { mode = 'talk'; await ui.say(sc.lines); mode = 'play'; }
      break;
    }
    case 'concert_hall': {
      const sc = story.SOUTH_SCENES && story.SOUTH_SCENES.concert_hall;
      if (!sim.concertCan(S)) {
        const why = sim.concertWhy(S);
        mode = 'talk';
        await ui.say([{ who: 'narrator', text: why || 'The Concert Hall is quiet until six in the evening.' }]);
        mode = 'play';
        break;
      }
      mode = 'talk';
      const i = await ui.choose('South Willowfall Concert Hall', ['Attend tonight\'s concert', 'Not tonight']);
      if (i !== 0) { mode = 'play'; break; }
      await ui.fade(true, 350);
      const r = sim.attendConcert(S);
      if (r.ok) { W.setTime(S.cal.minute, S.weather, map); placeNpcs(true); }
      await ui.fade(false, 350);
      if (r.ok) {
        sfx('good');
        if (sc && sc.lines) await ui.say(sc.lines);
        ui.toast(r.msg, 5200);
        floatText(me.x, me.y, '♪ ♥');
        save();
      } else ui.toast(r.msg || 'The hall is closed.', 3600);
      mode = 'play';
      break;
    }
    case 'hover_trial': startHoverTrial(); break;
  }
  refreshHud();
}
function startHoverTrial() {
  if (hoverTrial) { hoverTrial = null; ui.toast('Hover-board time trial cancelled.', 2200); return; }
  if (!sim.hasBoard(S)) return ui.toast('You need a hover-board for the loop trial. Prof. Ruess builds one at the Workshop.', 4200);
  if (!riding && !sim.boardWhy(S, map)) { riding = true; me.setBoard(true); }
  hoverTrial = { t: 0, cp: [false, false, false] };
  sfx('good');
  W.puff(me.x, me.y, 0x5ff0e0, 12, 0.5);
  ui.toast(`Hover-board loop started! Ride the outer stone promenade all the way round and cross back through the gate.${S.flags.hoverBest ? ` Best: ${Number(S.flags.hoverBest).toFixed(2)}s.` : ''}`, 4200);
}
function hoverTrialTick(dt) {
  if (!hoverTrial || !map || map.id !== 'south') { hoverTrial = null; return; }
  hoverTrial.t += dt;
  const x = me.x, y = me.y;
  const hit = (i, cond, name) => {
    if (!hoverTrial.cp[i] && cond) {
      hoverTrial.cp[i] = true;
      const done = hoverTrial.cp.filter(Boolean).length;
      sfx('pick');
      floatText(x, y, `${name} ${done}/3`);
    }
  };
  hit(0, x >= 55 && y >= 16 && y <= 38, 'East');
  hit(1, y >= 42 && x >= 18 && x <= 46, 'South');
  hit(2, x <= 9 && y >= 16 && y <= 38, 'West');
  if (hoverTrial.cp.every(Boolean) && x >= 25.2 && x <= 28.8 && y >= 2.2 && y <= 6.8) {
    const sec = Math.round(hoverTrial.t * 100) / 100, prev = Number(S.flags.hoverBest) || 0;
    hoverTrial = null;
    sfx('good');
    W.puff(x, y, 0x5ff0e0, 18, 0.7);
    if (!prev || sec < prev) {
      sim.setFlag(S, 'hoverBest', sec);
      ui.celebrate(`New South Promenade record: ${sec.toFixed(2)}s!${prev ? ` (beat ${prev.toFixed(2)}s)` : ''}`);
      save();
    } else {
      ui.toast(`Loop complete in ${sec.toFixed(2)}s! (Best: ${prev.toFixed(2)}s)`, 4600);
    }
  }
}
async function leaveRuins() {
  if (map.belt) return leaveBelt('pad');
  sim.cityMove(S, me.x - 1, me.y - 1); const r = sim.cityHome(S, 'pad'); if (!r.ok) return ui.toast(r.msg);
  hullBar(false); sfx('door');
  busy = true; await ui.fade(true, 400); busy = false; mode = 'talk'; await ui.say([{ who: 'narrator', text: story.SHUTTLE.home }, { who: 'narrator', text: story.SHUTTLE.tally(r.credits, r.finds) }]); mode = 'play';
  await go(backHome({ map: 'central', x: 7.5, y: 16.5, dir: 0 }));
}
// Vashti's hangar: Sato suits up at the launch cradle, which flings her out to sector 1, or to a milestone sector
// (5, 10, 15, 20) she has reached before.
async function launchBelt() {
  const starts = sim.beltStarts(S), opts = starts.map((n) => (n === 1 ? 'Sector 1: the launch apron' : `Sector ${n}`)); opts.push('Stay in the hangar');
  mode = 'talk'; const i = await ui.choose(`The launch cradle: Sato suits up. Air ${sim.beltAirMax(S)} · hammer: ${['', 'Field', 'Alloy', 'Starsteel'][S.player.toolLevel.hammer || 1]}${S.miner ? ` · ${S.miner.name} rides on her pack (${S.miner.charge}%)` : ''}`, opts); mode = 'play'; if (i >= starts.length) return;
  if (!sim.countItem(S, 'hammer')) return ui.toast('Vashti holds out a hand. "Hammer?" You do not have it with you.');
  const first = !S.flags.flewBelt; sim.enterBelt(S, starts[i]); sim.setFlag(S, 'flewBelt');
  if (first) { mode = 'talk'; await ui.say(story.BELT.suitUp.map((t) => ({ who: 'narrator', text: t }))); mode = 'play'; }
  const hs = S.player.inv.findIndex((x) => x && x.id === 'hammer'); if (hs >= 0) S.player.sel = hs;      // the hammer in hand
  await go({ map: 'ruins', x: S.mine.pos[0] + 1, y: S.mine.pos[1] + 1, dir: 1 });
  ui.toast(first ? 'Space (or E) with the hammer breaks a rock; the large and huge boulders need a better hammer, and give better ore. Flying uses air: every sector has a lit pickup pod home. F sets down a mining unit, if Ruess has leased you one.' : starts[i] > 1 ? story.BELT.start(starts[i]) : pick(story.BELT.arrive), 5200);
}
// The villa's garage (home level 5): fly the Pallas straight from the farm to the belt or the Old World, free; the trip
// ends back on the farm (backHome).
async function transitPad() {   // multi-destination transit network across Eden
  const unlocked = sim.transitUnlocked(S).filter((p) => p.id !== map.id);
  const more = sim.TRANSIT_PADS.length - sim.transitUnlocked(S).length;
  const title = more > 0 ? `Transit pad · ${unlocked.length + 1}/${sim.TRANSIT_PADS.length} pads linked (more at Ruess's workshop)` : `Transit pad · full Eden grid (${sim.TRANSIT_PADS.length}/${sim.TRANSIT_PADS.length})`;
  const opts = [...unlocked.map((p) => p.name), 'Stay here'];
  mode = 'talk'; const i = await ui.choose(title, opts); mode = 'play';
  if (i < 0 || i >= unlocked.length) return;
  const dest = unlocked[i];
  const all = allMaps();
  const destMap = all[dest.id];
  const pad = destMap.props.find((q) => q.act === 'transit' && (!q.unless || !S.flags[q.unless]));
  sfx('door');
  W.puff(S.player.x, S.player.y, 0x38bdf8, 12);
  const tx = pad ? pad.x + 1 : destMap.start[0];
  const ty = pad ? (dest.id === 'farm' ? (S.flags.estate ? pad.y - 0.5 : pad.y + 1.5) : dest.id === 'lower' ? pad.y - 0.4 : pad.y + 2.3) : destMap.start[1];
  const dir = dest.id === 'farm' || dest.id === 'lower' ? 1 : 0;
  await go({ map: dest.id, x: tx, y: ty, dir });
  W.puff(S.player.x, S.player.y, 0x38bdf8, 14);
}
// Dr. Aris Vane campaign cutscenes (Area 10 Dossier, Act Intros, Area 30 Escape to Space)
async function showVaneDossier() {
  sim.setFlag(S, 'vane_dossier');
  const prev = mode; mode = 'talk';
  await ui.say([
    { who: 'narrator', text: 'Half-buried beside the fallen Apex Radiation Overlord lies a lead-lined field case stamped EDEN BIO-SURVEY — EYES ONLY.' },
    { who: 'sato', text: 'Wait... someone was already down here? The radiation counters are off the scale — no colony team could survive an hour in these deeper zones.' },
    { who: 'narrator', text: 'Inside is a scorched dossier signed DR. ARIS VANE: tissue logs, neural-collar schematics, and coordinates for 20 hidden sectors beyond the perimeter.' },
    { who: 'general', text: '(Over radio) "Vane... I thought he died in the war. He harvested live mutation samples from Ground Zero, built a device to tame the monsters, and vanished to set up his own secret lab."' },
    { who: 'kestrel', text: '"If he\'s collaring those things into an army, we can\'t let him finish. Vashti\'s gantry just got Ruess\'s Resonance Breaker blueprints — gear up, Sato. Areas 11 through 30 are live on the nav computer!"' },
  ]);
  mode = prev === 'talk' ? 'play' : prev; save();
}
async function showVaneActBrief(area) {
  const key = 'vane_brief_' + area;
  if (S.flags[key]) return;
  const scripts = {
    11: [
      { who: 'kestrel', text: '"Welcome to the Quarantine Ring, Sato. Look at those violet rings — Vane\'s Bio-Resonance Collars. Smash the Relay Pylons first or their shields will shrug off half our fire!"' },
      { who: 'narrator', text: '(Static crackles on an open channel) Dr. Vane: "Ah, the little farmer from Eden. Do enjoy my canyon hounds. They have learned to hunt as one."' },
    ],
    16: [
      { who: 'narrator', text: 'Dr. Vane: "You broke through the gorge? Impressive. Step inside The Menagerie — circular pens, pure bio-gel, and my finest spliced chimeras."' },
      { who: 'kestrel', text: '"Stay sharp on the gates — every ring has Relay Pylons backing up the pack."' },
    ],
    21: [
      { who: 'general', text: '"Sato, orbital scans confirm this rail citadel is Vane\'s hidden laboratory. He\'s loading stasis crates onto heavy flatcars — heading north toward an old launch complex."' },
      { who: 'narrator', text: 'Dr. Vane: "Too slow, General! My work on Earth is almost complete. Let the Citadel\'s cryo-beasts keep you warm."' },
    ],
    26: [
      { who: 'kestrel', text: '"Look dead ahead — that\'s a full orbital ark rocket fueling on the central apron! He\'s taking his creations into space!"' },
      { who: 'narrator', text: 'Dr. Vane: "Earth was merely the petri dish! Hold the apron, my beauties — ignition in five sectors!"' },
    ],
    30: [
      { who: 'narrator', text: 'Dr. Vane: "Ignition sequence locked! Meet Project Exodus — my masterpiece. Try not to get scorched when I leave this rock behind!"' },
      { who: 'kestrel', text: '"Everything we\'ve got, Sato! Smash the pylons and bring Exodus down!"' },
    ],
  };
  if (!scripts[area]) return;
  sim.setFlag(S, key);
  const prev = mode; mode = 'talk';
  if (area === 30) await playCinematic('boss_intro', { mech: sim.activeMech(S) });
  await ui.say(scripts[area]);
  mode = prev === 'talk' ? 'play' : prev; save();
}
async function showVaneEscape() {
  const prev = mode; mode = 'talk';
  await playCinematic('boss_outro', { mech: sim.activeMech(S) });
  await ui.say([
    { who: 'narrator', text: 'Project Exodus crashes onto the scorched blast apron in a storm of violet sparks. Behind it, the gantry clamps snap open with a deafening roar!' },
    { who: 'narrator', text: 'Dr. Vane (over screaming boosters): "Magnificent fight, farmer! Pity you were ten seconds late! My finest specimens are already aboard — see you among the stars!"' },
    { who: 'kestrel', text: '"He broke atmosphere! The ark\'s heading out past the belt — into deep space!"' },
    { who: 'general', text: '"All thirty sectors of Earth are ours, Sato. Rest, refit, and hold the line — Eden\'s scanners are already tracking Vane\'s trail into space."' },
  ]);
  mode = prev === 'talk' ? 'play' : prev; save();
}
async function garageLaunch() {
  const starts = sim.beltStarts(S), opts = [...starts.map((n) => (n === 1 ? 'The belt: sector 1' : `The belt: sector ${n}`)), 'The Old World: Earth Operations', 'Stay home'];
  mode = 'talk'; const i = await ui.choose(`Your Pallas garage · hull ${sim.hullMax(S)} · air ${sim.beltAirMax(S)}`, opts); mode = 'play';
  if (i < 0 || i >= opts.length - 1) return;
  if (i < starts.length) {
    if (!sim.countItem(S, 'hammer')) return ui.toast('You will want your hammer in the belt. It is not in your rucksack.');
    homeLaunch = true; sim.enterBelt(S, starts[i]); sim.setFlag(S, 'flewBelt');
    const hs = S.player.inv.findIndex((x) => x && x.id === 'hammer'); if (hs >= 0) S.player.sel = hs;
    await go({ map: 'ruins', x: S.mine.pos[0] + 1, y: S.mine.pos[1] + 1, dir: 1 }); ui.toast(starts[i] > 1 ? story.BELT.start(starts[i]) : 'The garage roof slides open and the Pallas lifts you clear of the dome. The belt, sector 1.', 5200); return;
  }
  if (sim.earthCleared(S)[10] != null && !S.flags.vane_dossier) await showVaneDossier();
  ui.earthDeployWindow(S, {
    garage: true,
    onLaunch: async (area, escort) => {
      homeLaunch = true;
      sim.enterCity(S, area, { escort });
      sim.setFlag(S, 'descended'); sim.setFlag(S, 'shuttled');
      await go({ map: 'ruins' });
      const sec = sim.earthSector(area);
      const wing = escort ? (sim.isRell(S) ? ' Mira\'s Pallas Jet falls in on your wing.' : ' Rell\'s FS-41K Lobster Kai falls in on your wing.') : '';
      ui.toast(`Dropped into Earth Area ${area}: ${sec.name}.${wing}${area < 30 ? ` Defeat the Sector Boss to unlock Area ${area + 1}.` : ' Stop Project Exodus!'}`, 6400);
      await showVaneActBrief(area);
    },
  });
}
// Maris's courier shuttle from the space dock down to Earth (30 Sectors + Dr. Vane campaign).
async function boardShuttle() {
  if (sim.earthCleared(S)[10] != null && !S.flags.vane_dossier) await showVaneDossier();
  ui.earthDeployWindow(S, {
    garage: false,
    onLaunch: async (area, escort) => {
      const r = sim.takeShuttle(S, area, { escort }); if (!r.ok) return ui.toast(r.msg);
      ui.toast(r.msg); mode = 'talk';
      await ui.say([...(S.flags.shuttled ? story.SHUTTLE.boardAlt : story.SHUTTLE.board), { who: 'narrator', text: story.SHUTTLE.descent }]);
      mode = 'play';
      const first = !S.flags.descended; sim.setFlag(S, 'descended'); sim.setFlag(S, 'shuttled');
      if (first) {
        mode = 'talk';
        await ui.say([
          ...story.RUINS.first.map((t) => ({ who: 'narrator', text: t })),
          { who: 'general', text: 'The orbital fleet stays up here — heavy cruisers fight poorly in Earth\'s gravity well and radiation haze. Heavy Units and atmospheric fighters do the real work.' },
          { who: sim.isRell(S) ? 'sato' : 'kestrel', text: sim.isRell(S) ? 'I\'ll fly wingman in the Pallas, Rell. Clear the sector boss and we push deeper into Earth.' : 'Lobster Kai is fuelled and airborne, Mira. I\'ll fly escort overhead — take down each area\'s boss and we reclaim Earth one sector at a time.' },
        ]);
        mode = 'play';
      }
      await go({ map: 'ruins' });
      const sec = sim.earthSector(area);
      const wing = escort ? (sim.isRell(S) ? ' Mira is flying wingman overhead.' : ' Rell\'s Lobster Kai is flying escort overhead.') : '';
      ui.toast(first ? `Earth Area ${area} (${sec.name}).${wing} Space fires, T transforms to Jet, F sets Hydra, G sets Dragon. Follow the Boss compass to reclaim the sector!` : `Earth Area ${area} · ${sec.name}.${wing}`, 6500);
      await showVaneActBrief(area);
    },
  });
}

function use() {                                     // Space: the held tool or item
  if (fishing) return pullLine();
  if (map.belt) { const [tx, ty] = target(), c = S.mine.cells[(ty - 1) * S.mine.w + tx - 1]; if (sim.isRock(c)) return hammerRock(tx - 1, ty - 1); return; }
  if (map.ruins) return pallasFire();
  const s = sim.selected(S); if (!s) return; const it = ITEMS[s.id], [tx, ty] = target();
  const near = nearestNpc(1.5); if (near && it.kind !== 'tool' && it.kind !== 'seed') return giveTo(near);
  if (it.kind === 'placeable' || it.kind === 'sapling') return setDown(it, tx, ty);
  if (s.id === 'axe' && !map.ruins && (!map.indoor || MACHINE_ROOMS.includes(map.id))) {
    if (sim.yardAt(S, map.id, tx, ty) >= 0 || sim.chestAt(S, map.id, tx, ty) >= 0 || sim.panelAt(S, map.id, tx, ty) >= 0 || sim.machineAt(S, map.id, tx, ty) >= 0) { me.swing = 1; const r = sim.pickUpPlaced(S, map.id, tx, ty); ui.toast(r.msg); if (r.ok) { sfx('chop'); drawPlaced(); } return refreshHud(); }
    const fi = sim.fruitTreeAt(S, map.id, tx, ty); if (fi >= 0) { me.swing = 1; const r = sim.removeTree(S, fi); ui.toast(r.msg); if (r.ok) { sfx('chop'); W.puff(tx + 0.5, ty + 0.5, 0x6fbf5a, 10, 0.6); drawPlaced(); } return refreshHud(); }
  }
  if (it.kind === 'food' || it.maxUp || (it.stamina && it.kind !== 'tool')) { if (it.kind === 'food' || it.maxUp) ui.toast(`Press R to eat the ${it.name.toLowerCase()} (or eat it from the rucksack).`); return; }   // no eating by accident on the use key
  if (it.kind !== 'tool' && it.kind !== 'seed') return;
  me.swing = 1;
  if (s.id === 'can' && (waterAt(tx, ty) || (propAt(tx, ty) || {}).act === 'well')) { const r = sim.refillCan(S); ui.toast(r.msg || 'Filled.'); if (r.ok) sfx('water'); return refreshHud(); }
  if (s.id === 'rod') { if (waterAt(tx, ty)) return cast(tx, ty); return ui.toast('Face the water to cast.'); }
  if (s.id === 'milker' || s.id === 'brush' || s.id === 'clippers') { const b = nearestBeast(1.6), k = b && S.animals[b.i].kind, fits = { milker: ['cow', 'goat'], brush: ['cow', 'goat', 'sheep'], clippers: ['sheep'] }[s.id]; if (!b || !fits.includes(k)) return ui.toast({ milker: 'Stand beside a cow or a goat.', brush: 'Stand beside a cow, a goat or a sheep.', clippers: 'Stand beside a sheep.' }[s.id]); const r = s.id === 'milker' ? sim.milk(S, b.i) : s.id === 'clippers' ? sim.shear(S, b.i) : sim.brush(S, b.i); ui.toast(r.msg || (r.ok ? 'Done.' : '')); ui.gainedToast(r.gained); if (r.ok) { sfx('pick'); floatText(b.o.position.x, b.o.position.z, '♥'); if (s.id === 'clippers') { const o = W.place('beast' + b.i, 'sheep', b.o.position.x, b.o.position.z, { wool: sim.woolShown(S.animals[b.i]) }); o.rotation.y = b.o.rotation.y; b.o = o; W.puff(o.position.x, o.position.z, 0xf4efe4, 14, 0.5); } } return refreshHud(); }   // she looks shorn at once: a fleece's worth of fluff
  if (s.id === 'axe' && !map.indoor) { const t = plantAhead(['tree', 'pine']); if (t && !felledAt(t.pi)) {
    if (map.id === 'village' || map.id === 'south') return ui.toast('These trees belong to Willowfall. Try the ones on your farm or the hill.');
    const r = sim.chopTree(S, t.key); if (!r.ok) return ui.toast(r.msg);
    W.puff(t.p.x + 0.5, t.p.y + 0.5, 0xc9a877, 7, 0.8); W.shake = 0.05; sfx('chop'); if (t.p.obj) { t.p.obj.rotation.z = 0.06; setTimeout(() => { if (t.p.obj) t.p.obj.rotation.z = 0; }, 120); }
    if (r.felled) { ui.toast(r.msg, 3200); ui.gainedToast(r.gained); const old = t.p.obj, st = W.makeProp('stump', {}); if (old) { st.position.copy(old.position); W.root.remove(old); const k = W.tallProps.indexOf(old); if (k >= 0) W.tallProps.splice(k, 1); } W.root.add(st); t.p.obj = st; W.puff(t.p.x + 0.5, t.p.y + 0.5, 0x6fbf5a, 16, 1.6); } else if (r.left) floatText(t.p.x + 0.5, t.p.y + 0.5, String(r.left));
    refreshHud(); if (r.fainted) night(true); return; } }
  const fa = fieldAt(tx, ty), pa = !fa && pastureAt(tx, ty);
  if (!fa && !pa) return;
  const r = fa ? sim.useTool(S, fa.f.id, fa.x, fa.y, me.dir) : sim.usePasture(S, pa.x, pa.y, me.dir);
  if (r.ok) {
    if (fa) refreshChanged(fa.f.id, r.changed); else for (const c of r.changed || []) W.refreshPasture(c.y * map.pasture.w + c.x);
    const colr = { till: 0x8a6a45, water: 0x7fc4ff, cut: 0x6fbf5a, smash: 0x9a958c, chop: 0xc9a877, sow: 0xe8dcae }[r.fx] || 0xc9a877;
    for (const c of (r.changed || []).slice(0, 9)) W.puff((fa ? fa.f.x : map.pasture.x) + c.x + 0.5, (fa ? fa.f.y : map.pasture.y) + c.y + 0.5, colr, 5);
    sfx(r.fx || 'till'); ui.gainedToast(r.gained); goals(); me.play(r.fx === 'water' ? 'water' : 'hoe');
  } else if (fa && s.id === 'sickle' && fa.tile.crop && !fa.tile.crop.dead) {
    return cutLivingCrop(fa);
  } else if (r.msg) ui.toast(r.msg);
  refreshHud(); if (r.fainted) night(true);
}
async function cutLivingCrop(fa) {
  if (!fa || !fa.tile || !fa.tile.crop) return;
  const cname = CROPS[fa.tile.crop.id]?.name.toLowerCase() || 'crop';
  mode = 'talk';
  const i = await ui.choose(`Cut down this ${cname}?`, ['Cut it down (keeps tilled soil)', 'Leave it']);
  mode = 'play';
  if (i !== 0) return;
  const r = sim.clearCrop(S, fa.f.id, fa.x, fa.y);
  if (r.ok) {
    refreshChanged(fa.f.id, r.changed);
    W.puff(fa.f.x + fa.x + 0.5, fa.f.y + fa.y + 0.5, 0x6fbf5a, 8);
    sfx('cut'); me.play('hoe');
    ui.toast(`Cut down the ${r.name}. The soil is clear to replant.`);
  } else if (r.msg) ui.toast(r.msg);
  refreshHud(); if (r.fainted) night(true);
}

// ---------------------------------------------------------------- fishing
function cast(tx, ty) { fishing = { place: waterPlace(map, tx, ty), phase: 'wait', t: (1.6 + Math.random() * 4.5) * ([1, 1, 0.85, 0.7][S.player.toolLevel.rod] || 1), x: tx + 0.5, y: ty + 0.5 }; fishing.o = W.place('float', null, fishing.x, fishing.y, { procKind: 'float', h0: -0.08 }); me.play('fish', 30); sfx('water'); ui.toast('Line out. Wait for the float to dip…', 1800); }
function endFishing() { if (fishing) { W.unplace('float'); fishing = null; if (me) me.act = null; } }
function pullLine() {
  if (fishing.phase !== 'bite') { endFishing(); return ui.toast('Too soon. The line comes back empty.'); }
  const place = fishing.place || map.water || 'farm'; endFishing(); const r = sim.fish(S, place);
  if (r.ok && r.gained && r.gained.length) { const id = r.gained[0].id; sfx('good'); ui.toast(`Caught: ${ITEMS[id].name}!`); if (story.FISHING.caught[id]) ui.toast(story.FISHING.caught[id], 4200); goals(); } else ui.toast(r.msg || pick(story.FISHING.miss));
  refreshHud(); if (r.fainted) night(true);
}
function fishTick(dt) {
  fishing.t -= dt;
  if (fishing.phase === 'wait' && fishing.t <= 0) { fishing.phase = 'bite'; fishing.t = 1.0; sfx('bite'); floatText(fishing.x, fishing.y, '!'); ui.toast(pick(story.FISHING.bite), 900); }
  else if (fishing.phase === 'bite') { fishing.o.position.y = -0.2 + Math.sin(performance.now() / 40) * 0.05; if (fishing.t <= 0) { endFishing(); ui.toast(pick(story.FISHING.miss)); } }
  else fishing.o.position.y = -0.08 + Math.sin(performance.now() / 400) * 0.02;
}

// ---------------------------------------------------------------- night
// The Eden villa's working rooms (2026-12-20; sim.js "the villa's rooms do things", villagames.js for the three that are played).
const VILLA_ACTS = new Set(['gym', 'swim', 'bar', 'grill', 'dance', 'grandpiano', 'arcade', 'commons', 'inspect', 'shelterrest', 'nightstall', 'mystall', 'research']);
async function villaRoom(p) {
  const told = (r, ms = 4600) => { ui.toast(r.msg, ms); if (r.ok) sfx('good'); if (r.ok && r.partner && NPCS[r.partner]) floatText(p.x + 0.5, p.y + 0.5, '♥'); refreshHud(); return r; };
  const playing = async (fn) => { mode = 'talk'; keys.clear(); window.__villagame = true; try { return await fn(); } finally { window.__villagame = false; mode = 'play'; } };
  switch (p.act) {
    case 'gym': { const r = told(sim.useGym(S, p.gym)); if (r.levelUp) ui.celebrate(r.msg); break; }
    case 'swim': { const r = told(sim.useSwim(S)); if (r.ok) W.puff(p.x + p.w / 2, p.y + 1, 0xbfefff, 12, 1.2); break; }
    case 'bar': {
      const ds = sim.barDrinks(S); if (!ds.length) { told(sim.useBar(S, null)); break; }
      mode = 'talk'; const i = await ui.choose('The sky bar: pour which?', [...ds.map((id) => `${ITEMS[id].name} (you have ${sim.countItem(S, id)})`), 'Not tonight']); mode = 'play';
      if (i >= 0 && i < ds.length) told(sim.useBar(S, ds[i])); break;
    }
    case 'grill': {
      const wait = sim.cookoutWait(S), on = sim.bbqGuests(S).length;
      mode = 'talk'; const i = await ui.choose('The roof grill', ['Cook on the grill', on ? 'The barbecue is in full swing' : `Host a barbecue (${wait ? `in ${wait} day${wait > 1 ? 's' : ''}` : 'pick up to ten guests'})`, 'Leave it']); mode = 'play';
      if (i === 0) { if (!S.flags.kitchen) ui.toast('The grill shares the kitchen\'s gas line. Ruess can refit the kitchen first.', 4200); else ui.kitchenWindow(S, (r) => { if (r && r.ok) sfx('good'); refreshHud(); }); }
      else if (i === 1 && on) ui.toast('Everyone has a plate. Go and talk to them.', 3200);
      else if (i === 1) await hostBarbecue();
      break;
    }
    case 'dance': { const steps = await playing(() => danceGame(sim.danceTempo(S))); if (steps) told(sim.useDance(S, steps), 6000); break; }
    case 'grandpiano': { const n = await playing(() => pianoWindow()); const r = sim.usePiano(S, n); if (r.ok) told(r); break; }
    case 'arcade': {
      const best = (sim.villaLife(S).arcade[p.game] || 0); let score = null;
      if (p.game === 'hoops') { const ph = await playing(() => hubCupThrows()); score = ph.reduce((a, x) => a + sim.hubCupThrow(x), 0); } else score = await playing(() => harvestGame(best));
      if (score != null) { const r = told(sim.arcadeScore(S, p.game, score), 5200); if (r.star) ui.celebrate(r.msg); }
      break;
    }
  }
  save();
}
// The Underdeck Commons (2026-12-21; sim.js COMMONS, story.COMMONS_LINES): the General's part in a talk, the board on the
// landing, the survey marks, the shelter bunks, the night market's stalls and Sato's own table.
// The roof barbecue (owner 2026-12-21: "an event where everyone gathers at the villa to BBQ ... Sato can pick up to 10 people").
// Pick the guests, then they stand about the roof (partyAt) until she goes to bed.
async function hostBarbecue() {
  const early = sim.cookoutWhy(S); if (early) return ui.toast(early, 4600);
  const can = sim.cookoutCanInvite(S), dishes = sim.cookoutDishes(S).length, picked = []; let page = 0;
  if (!can.length) return ui.toast('You do not know anybody to invite yet.', 3600);
  const short = (id) => NPCS[id].short || NPCS[id].name;
  mode = 'talk';
  for (;;) {
    const rest = can.filter((id) => !picked.includes(id)), full = picked.length >= sim.BBQ.max; if (page * 6 >= rest.length) page = 0;
    const shown = full ? [] : rest.slice(page * 6, page * 6 + 6), need = sim.cookoutNeed(picked.length);
    const opts = [...shown.map((id) => `Invite ${short(id)} (${'♥'.repeat(Math.min(10, sim.hearts(S, id))) || 'no hearts yet'})`), ...(!full && rest.length > 6 ? ['More people…'] : []), ...(!full && !picked.length ? [`Your ${Math.min(sim.BBQ.max, can.length)} closest friends`] : []), ...(picked.length ? ['Light the grill', 'Start the list again'] : []), 'Not tonight'];
    const i = await ui.choose(`Barbecue on the roof: ${picked.length} of ${sim.BBQ.max} guests${picked.length ? ' (' + picked.map(short).join(', ') + ')' : ''}. ${picked.length ? `That takes ${need} cooked dish${need > 1 ? 'es' : ''}; you have ${dishes}.` : `One cooked dish feeds two; you have ${dishes}.`}`, opts), o = opts[i];
    if (o === 'Not tonight' || o === undefined) { mode = 'play'; return; }
    if (o === 'More people…') { page += 1; continue; }
    if (o === 'Start the list again') { picked.length = 0; page = 0; continue; }
    if (o === 'Light the grill') { const why = sim.cookoutWhy(S, picked); if (why) { ui.toast(why, 4600); continue; } break; }
    if (i < shown.length) picked.push(shown[i]); else picked.push(...can.slice(0, sim.BBQ.max));
  }
  await ui.fade(true, 300); const r = sim.useCookout(S, picked, story.giftTier); placeNpcs(true); refreshHud(); await ui.fade(false, 300);
  if (!r.ok) { mode = 'play'; return ui.toast(r.msg, 4600); }
  sfx('good'); const lines = [{ who: 'narrator', text: r.msg }];
  const toast = ['To the cook. And to whoever built this roof.', 'I have not eaten this well since the last time you fed me.', 'Look at that sky. You can see the whole belt from up here.', 'Is there more? Asking for a friend. The friend is me.'];
  picked.slice(0, 3).forEach((id, k) => lines.push({ who: id, text: r.happy.includes(id) ? 'You remembered what I like. I am not sharing this plate with anyone.' : toast[(k + sim.absDay(S)) % toast.length] }));
  await ui.say(lines); mode = 'play'; ui.celebrate(`A barbecue on the roof with ${r.guests} guest${r.guests > 1 ? 's' : ''}.`); save();
}
// Where a barbecue guest stands on the roof tonight, or null.
function partyAt(id) {
  if (!S || !S.villaLife || S.villaLife.cookoutDay !== sim.absDay(S)) return null;
  const k = sim.bbqGuests(S).indexOf(id); if (k < 0) return null;
  const deck = allMaps().villa_deck, spots = (deck.partySpots || []).filter(([x, y]) => !deck.solid(x, y)), at = spots[k % Math.max(1, spots.length)];
  return at ? { map: 'villa_deck', x: at[0] + 0.5, y: at[1] + 0.5, vis: true, moving: false, spot: 'bbq' } : null;
}
async function commonsTalk(id) {
  const c = sim.commonsOf(S), L = story.COMMONS_LINES, sweet = S.flags.partner === 'general' || S.flags.sweet === 'general';
  if (id !== 'general') { const r = sim.commonsSign(S, id); if (r.ok) { sfx('good'); ui.toast(r.msg, 4600); } else if (r.cool) ui.toast(r.msg, 4600); return; }
  if (S.flags.ld_rehoused && !c.asked) { await ui.say(sweet ? [...L.ask, L.askSweet] : L.ask); const r = sim.commonsAsk(S); if (r.ok) { sfx('good'); ui.toast(r.msg, 5200); } save(); return; }
  const n = sim.commonsNow(S); if (!n || n.stage === 'pending') return;
  if (n.stage !== 'workday') { await ui.say([L.notYet]); return; }
  await ui.say([L.ready[n.id]]);
  const i = await ui.choose(`${n.def.name}: start the day's work with the General? (4 hours, ${sim.WORKDAY.stamina} stamina)`, ['Roll up your sleeves', 'Not today']); if (i !== 0) return;
  const why = sim.commonsWorkWhy(S); if (why) { await ui.say([/late/.test(why) ? L.tooLate : L.tired]); return; }
  const r = sim.commonsWork(S); await ui.say(sweet ? [...L.work[n.id], L.workSweet] : L.work[n.id]); sfx('good'); ui.celebrate(r.msg); refreshHud(); save();
}
async function commonsAct(p) {
  const told = (r, ms = 4600) => { ui.toast(r.msg, ms); if (r.ok) sfx('good'); refreshHud(); return r; };
  switch (p.act) {
    case 'commons': {
      const c = sim.commonsOf(S), n = sim.commonsNow(S), done = sim.COMMONS.filter((w) => sim.commonsDone(S, w.id)).map((w) => w.name);
      if (!c.asked) { ui.say([{ who: 'narrator', text: 'A new board, still smelling of paint: THE UNDERDECK COMMONS. Nothing is pinned to it yet. The Governor\'s office stamp is in the corner.' }]); break; }
      if (!n) { ui.say([{ who: 'narrator', text: `THE UNDERDECK COMMONS. Done: ${done.join('; ')}. A note in the General\'s hand: "More to come. Thank you, Sato."` }]); break; }
      const w = n.def, needs = [`${w.price.toLocaleString('en-GB')} cr`, ...w.req.map(([id, k]) => `${k} × ${ITEMS[id].name.toLowerCase()}`), ...(w.dishes ? [`${w.dishes} cooked dishes for the feast`] : []), `${w.lumber} lumber`].join(', ');
      const head = `${w.name} (${w.where}). ${w.desc}`;
      if (n.stage === 'give') { mode = 'talk'; const why = sim.commonsGiveWhy(S), i = await ui.choose(`${head} Your share: ${needs}.${why ? ' ' + why : ''}`, [why ? 'Not yet' : 'Give your share', 'Leave it']); mode = 'play'; if (!why && i === 0) told(sim.commonsGive(S), 7000); break; }
      ui.say([{ who: 'narrator', text: `${head} ${n.stage === 'errand' ? `Your share is given. ${w.task} (${n.got} of ${n.need})` : n.stage === 'workday' ? 'Everything is ready. Find the General before two in the afternoon for the day\'s work: his office on weekdays, Willowfall on Saturday, your farm on Sunday.' : 'The work is done. It opens in the morning.'}` }]);
      break;
    }
    case 'inspect': { const r = told(sim.commonsInspect(S, p.mark), 5200); if (r.ok) { await go({ map: 'lower', x: me.x, y: me.y, dir: me.dir }, { quick: true }); } break; }
    case 'shelterrest': told(sim.shelterRest(S)); break;
    case 'research': {
      mode = 'talk';
      for (;;) {
        const list = sim.researchList(S), lamp = sim.researched(S, 'glowlamp');
        const opts = [...list.map((q) => `${q.name}: ${q.done ? 'done' : q.active ? `${q.left} day${q.left > 1 ? 's' : ''} to go` : `${q.price.toLocaleString('en-GB')} cr, ${q.days} days`}`), ...(lamp ? [`Buy a glowcap lamp (${sim.GLOW_LAMP.price} cr and ${sim.GLOW_LAMP.glowcaps} glowcaps)`] : []), 'Log off'];
        const i = await ui.choose('THE RESEARCH LAB. One project at a time. Bring samples; allow a few days.', opts);
        if (i < 0 || opts[i] === 'Log off') break;
        if (i >= list.length) { told(sim.buyGlowLamp(S)); continue; }
        const q = list[i], samples = q.req.map(([id, k]) => `${k} × ${ITEMS[id].name.toLowerCase()}`).join(', ');
        if (q.done || q.active) { await ui.say([{ who: 'narrator', text: `${q.name}. ${q.gives} ${q.done ? '(Finished.)' : `(${q.left} more day${q.left > 1 ? 's' : ''}.)`}` }]); continue; }
        const j = await ui.choose(`${q.name}. ${q.gives} Cost: ${q.price.toLocaleString('en-GB')} cr and samples (${samples}); ${q.days} days.${q.why ? ' ' + q.why : ''}`, [q.why ? 'Not yet' : 'Start the work', 'Back']);
        if (!q.why && j === 0) { told(sim.researchStart(S, q.id), 6000); break; }
      }
      mode = 'play'; break;
    }
    case 'nightstall': if (!sim.marketOpen(S)) ui.toast('The stall is shuttered. The night market is on Friday and Saturday evenings, from six.', 4200); else { mode = 'talk'; await ui.shop(S, 'nightmarket', null, refreshHud); mode = 'play'; refreshHud(); } break;
    case 'mystall': await myStall(); break;
  }
  save();
}
async function myStall() {
  const why = sim.stallWhy(S); if (why) return ui.toast(why, 4200);
  mode = 'talk'; const size = sim.stallSize(S), laid = []; let page = 0;
  for (;;) {
    const have = {}; for (const x of S.player.inv) if (x && sim.stallCanSell(x.id)) have[x.id] = (have[x.id] || 0) + x.n; for (const id of laid) have[id] -= 1;
    const all = Object.keys(have).filter((id) => have[id] > 0).sort((a, b) => ITEMS[b].sell - ITEMS[a].sell), full = laid.length >= size;
    if (page * 7 >= all.length) page = 0; const ids = all.slice(page * 7, page * 7 + 7);
    const opts = [...(full ? [] : ids.map((id) => `${ITEMS[id].name} (${ITEMS[id].sell} cr, you have ${have[id]})`)), ...(!full && all.length > 7 ? ['More things…'] : []), ...(laid.length ? ['Open the stall'] : []), 'Pack up'];
    const i = await ui.choose(`Your stall: ${laid.length} of ${size} on the table${laid.length ? ' (' + laid.map((id) => ITEMS[id].name).join(', ') + ')' : ''}. Lay out what?`, opts);
    if (opts[i] === 'More things…') { page += 1; continue; }
    if (opts[i] === 'Open the stall') break; if (i < 0 || opts[i] === 'Pack up') { mode = 'play'; return; }
    laid.push(ids[i]);
  }
  const st = sim.stallStart(S, laid); if (!st.ok) { mode = 'play'; return ui.toast(st.msg, 4200); }
  sfx('good'); await ui.say([{ who: 'narrator', text: st.msg }]);
  for (let now = sim.stallNext(S, story.giftTier); now; now = sim.stallNext(S, story.giftTier)) {
    const name = NPCS[now.npc] ? NPCS[now.npc].short || NPCS[now.npc].name : now.npc; let ch = 'no';
    if (now.item) {
      const it = ITEMS[now.item], chance = Math.round(sim.haggleChance(S, now.npc) * 100);
      await ui.say([{ who: now.npc, text: now.tier === 'loved' ? `Oh! Is that ${it.name.toLowerCase()}? I will give you ${now.offer} for it. Please.` : now.tier === 'liked' ? `That ${it.name.toLowerCase()} looks good. ${now.offer} credits?` : `Hm. ${now.offer} for the ${it.name.toLowerCase()}?` }]);
      const i = await ui.choose(`${name} offers ${now.offer} cr for ${it.name} (the bin pays ${it.sell}).`, [`Sell for ${now.offer} cr`, `Haggle for ${Math.round(now.offer * sim.STALL.haggle)} cr (${chance}% chance)`, 'Keep it']); ch = i === 0 ? 'sell' : i === 1 ? 'haggle' : 'no';
    }
    const r = sim.stallAnswer(S, ch, story.giftTier); if (r.sold) sfx('good'); ui.toast(r.msg, 3200); refreshHud(); await new Promise((res) => setTimeout(res, now.item ? 500 : 1400));
  }
  const end = sim.stallClose(S); mode = 'play'; await ui.say([{ who: 'narrator', text: end.msg }]); if (end.sold) ui.celebrate(`Market night: ${end.earned.toLocaleString('en-GB')} cr`); refreshHud();
}
let sleepIn = null;   // 'house_back' after the suite bed
async function night(collapsed, camp = false) {
  const suite = sleepIn === 'house_back' && !collapsed; sleepIn = null;
  if (busy) return; busy = true; mode = 'talk'; endFishing();
  if (collapsed) ui.toast(S.cal.minute >= 1440 ? 'It is midnight. Sato is asleep on her feet.' : 'Sato has worked herself to a standstill.', 3000);
  const over = !collapsed && !camp ? sim.sleepoverHere(S) : null;      // a sleepover guest: a few words before the lights go out
  if (over && sim.isRell(S) && MATCH_LINES[over]) await ui.say([{ who: 'narrator', text: MATCH_NIGHT }, ...MATCH_LINES[over].night.map((t) => ({ who: over, text: t }))]);
  else if (over && story.SLEEPOVER_LINES[over]) await ui.say([{ who: 'narrator', text: sim.SLEEPOVER_GUESTS[over].kid ? 'The guest bed, the quilt up to her chin, and the lamp left on.' : S.flags.sweet === over ? 'She does not go down the hall to the guest room. Two pillows, one lamp.' : 'The guest room door stands open across the hall, so you can talk in the dark.' }, ...story.SLEEPOVER_LINES[over].night.map((t) => ({ who: over, text: t }))]);
  await ui.fade(true, 700);
  const atCamp = camp && map.city && S.mine && sim.campNear(S) >= 0;
  if (S.mine && !atCamp) sim.leaveMine(S);
  const rep = atCamp ? sim.campSleep(S, { collapsed }) : sim.sleep(S, { collapsed });
  if (S.flags.partner && NPCS[S.flags.partner]) {            // a partner waters some of the field before she wakes
    let k = 0; for (const t of S.fields.farm.tiles) { if (k >= 12) break; if (t.till && t.crop && !t.crop.dead && !t.wet) { t.wet = true; k++; } }
    if (k) (rep.notes ||= []).push(`${NPCS[S.flags.partner].short || NPCS[S.flags.partner].name} watered ${k} plants before you woke.`);
  }
  busy = false; if (atCamp) { const c = S.mine.camps[rep.camp]; await go({ map: 'ruins', x: c.x + 1.5, y: c.y + 2.5, dir: 0 }, { quick: true }); } else await go({ map: suite ? 'house_back' : 'house', wake: true, dir: 0 }, { quick: true }); busy = true;   // the suite bed: wake in the bedroom
  if (atCamp) { sim.campSave(S); save(true); } else save(); sfx('morning');
  const f = festivalToday(), SK = ['spring', 'summer', 'autumn', 'winter'];
  const head = rep.newYear ? `A new year on Eden. Year ${S.cal.year} begins.` : rep.seasonChanged ? `${['Spring', 'Summer', 'Autumn', 'Winter'][S.cal.season]} has come to the river chamber.` : collapsed ? 'She wakes in her own bed, with no memory of getting there, and half her strength.' : '';
  if (f) (rep.notes ||= []).push(`${f.name} today. ${f.blurb}`);
  await ui.fade(false, 500);
  await ui.report(S, rep, { head: atCamp && !rep.newYear && !rep.seasonChanged ? 'Sato wakes in her tent at the camp. The Pallas has mended overnight, and the farm carried on without her.' : head, scene: rep.seasonChanged ? 'season_' + SK[S.cal.season] : atCamp ? null : !S.flags.sawMorning ? 'morning' : null });   // no farmhouse bedroom picture when she wakes on Earth
  if (!atCamp) sim.setFlag(S, 'sawMorning');
  { const so = S.sleepover && S.sleepover.last; if (!atCamp && so && so.day === sim.absDay(S) && !so.tired && !so.said && story.SLEEPOVER_LINES[so.guest]) { so.said = true; await ui.say([{ who: so.guest, text: story.SLEEPOVER_LINES[so.guest].morning, ex: 'joyful' }]); save(); } }
  busy = false; mode = 'play'; goals();   // goals done overnight (a shipment, a project) are paid and shown after the report
}
function goals() { goalsQueued = false; if (S.flags.beta) { sim.claimGoals(S); return refreshHud(); } for (const g of sim.claimGoals(S)) { if (g.chapter) { const n = sim.CHAPTERS[g.chapter + 1]; ui.celebrate(`${g.title}! +${g.reward.toLocaleString()} cr.${n ? ` Next, chapter ${g.chapter + 1}: ${n.title}. ${n.blurb}` : ' Every chapter is done.'}`); } else ui.toast(`Done: ${g.title}  (+${g.reward} cr)`, 3600); sfx('good'); } refreshHud(); }

// ---------------------------------------------------------------- floating labels
function floatText(x, y, text) { const e = document.createElement('span'); e.textContent = text; $('labels').appendChild(e); labels.push({ e, x, y, h: 2, life: 1.2 }); }
// A speech bubble that follows a 3D object (a robot) for a few seconds.
function bubble(o, text, life = 3.6) { for (const l of labels) if (l.follow === o) l.life = 0; const e = document.createElement('span'); e.className = 'bubble'; e.textContent = text; $('labels').appendChild(e); labels.push({ e, follow: o, x: o.position.x, y: o.position.z, h: 1.25, life, still: true }); }

// ---------------------------------------------------------------- the frame
let last = 0, promptT = 0, current = null, dustT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (!S || !map || !me) return;
  const playing = mode === 'play' && !busy && !ui.talking() && !ui.windowOpen();
  if (playing) {
    // movement, relative to the camera
    let ix = stick.x, iy = stick.y;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) iy -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) iy += 1;
    const len = Math.hypot(ix, iy); me.moving = len > 0.15; if (!me.moving) me.running = false;
    if (me.moving) {
      if (fishing) endFishing();
      ix /= Math.max(1, len); iy /= Math.max(1, len);
      const c = Math.cos(W.yaw), s = Math.sin(W.yaw), wx = ix * c + iy * s, wy = -ix * s + iy * c;
      const run = !riding && !map.belt && !map.ruins && (keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.y) > 0.93); me.running = run;   // touch: push the stick all the way
      if (run && !map.indoor && (dustT -= dt) <= 0) { dustT = 0.09; W.puff(me.x - wx * 0.3, me.y - wy * 0.3, map.id === 'lower' ? 0x8a8478 : 0xd8c8a0, 3, 0.08); }   // dust kicked up behind her
      const tired = S.player.stamina < 15 ? 0.7 : 1, sp = (map.belt ? (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6.2 : 4.4) : map.ruins ? (jet ? (dashT > 0 ? 16 : 10.5) : dashT > 0 ? 13 : 4.6) : riding ? sim.boardSpeed(S) : run ? 7.4 : 3.9) * (riding ? 1 : tired) * (map.belt || map.ruins ? 1 : sim.paceBonus(S)) * dt;   // a captain's sprint: nearly twice walking pace (owner 2026-11-22)
      if (riding && (dustT -= dt) <= 0) { dustT = 0.12; W.puff(me.x - wx * 0.4, me.y - wy * 0.4, 0x5ff0e0, 2, 0.05); }   // a teal wake behind the board
      me.dir = Math.abs(wx) > Math.abs(wy) ? (wx < 0 ? 2 : 3) : (wy < 0 ? 1 : 0);
      if (canStand(me.x + wx * sp, me.y)) me.x += wx * sp; if (canStand(me.x, me.y + wy * sp)) me.y += wy * sp;
      const tx = Math.floor(me.x), ty = Math.floor(me.y);
      const ex = map.exits.find((e) => tx >= e.x0 && tx <= e.x1 && ty >= e.y0 && ty <= e.y1);
      if (ex) { go(ex.to); return; }
      if (map.indoor && Math.abs(tx - map.exitTile[0]) <= 1 && me.y > map.exitTile[1] + 0.45 && wy > 0.3 && !map.liftOnly) { sfx('door'); if (map.id === 'hangar') ui.toast(story.ELEVATOR.down, 4200); go(outsideOf(map.id)); return; }
      if (map.villa && S.flags.home_5 && ty === VILLA_LIFT[1] && tx >= VILLA_LIFT[0] && tx < VILLA_LIFT[0] + VILLA_LIFT[2] && wy < -0.2 && performance.now() > liftCool) { liftCool = performance.now() + 1200; villaLift(); return; }   // walk into the car: the lift panel
      const d = map.doors.find((q) => q.x === tx && q.y === ty);
      if (d && !d.hatch && wy < -0.5 && me.y < d.y + 0.45) { doorHold += dt; if (doorHold > 0.18) { doorHold = 0; enterDoor(d); return; } } else doorHold = 0;
    }
    // the clock
    clock += dt;
    while (clock >= MIN_SECONDS) { clock -= MIN_SECONDS; const r = sim.tick(S, 1); if (S.cal.minute % 10 === 0) { refreshHud(); if (!homeBedtime()) placeNpcs(); W.setTime(S.cal.minute, S.weather, map); setMood({ night: S.cal.minute > 1170 }); checkEvents(); } if (r.collapsed) { night(true); break; } }
    if (map.ruins) ruinsTick(dt);
    if (fishing) fishTick(dt);
    if (hoverTrial) hoverTrialTick(dt);
    botsTick(dt); catTick(dt); carryTick(); moveNpcs(dt); ambientTick(dt);
    for (const g of forageBob) { const b = g.userData.bob; if (!g.parent) continue; b.t += dt; b.bb.position.y = 0.12 + Math.abs(Math.sin(b.t * 2.2)) * 0.12; const h = g.children[0] && g.children[0].userData.halo; if (h) h.material.opacity = 0.45 + Math.sin(b.t * 3) * 0.25; }
    for (const b of beasts) { b.wait -= dt; if (b.wait <= 0) { const pen = b.pen || map.pen; b.tx = pen[0] + 0.6 + Math.random() * (pen[2] - pen[0]); b.ty = pen[1] + 0.6 + Math.random() * (pen[3] - pen[1]); b.wait = 3 + Math.random() * 6; } const dx = b.tx - b.o.position.x, dy = b.ty - b.o.position.z, d = Math.hypot(dx, dy); if (d > 0.1) { b.o.position.x += dx / d * dt * 0.6; b.o.position.z += dy / d * dt * 0.6; if (!W.facers.includes(b.o.children[0])) b.o.rotation.y = Math.atan2(dx, dy); } }
    // prompt and cursor
    if ((promptT -= dt) <= 0) {
      promptT = 0.12; current = probe();
      const s = sim.selected(S), [tx, ty] = target(), it = s && ITEMS[s.id];
      const onField = !map.ruins && (fieldAt(tx, ty) || pastureAt(tx, ty)) && it && (it.kind === 'tool' || it.kind === 'seed');
      W.setCursor(tx, ty, !!onField || (map.ruins && current && /^(Search|Break|Open|Crack|Check)/.test(current.label)));
      ui.prompt(current && current.label ? `<kbd>E</kbd>${current.label}` : hoverTrial ? `Hover-board loop · ${hoverTrial.t.toFixed(1)}s · checkpoints ${hoverTrial.cp.filter(Boolean).length}/3${S.flags.hoverBest ? ` · best ${Number(S.flags.hoverBest).toFixed(2)}s` : ''}` : '');
    }
  } else { me.moving = false; W.setCursor(0, 0, false); if (mode !== 'play') ui.prompt(''); }
  for (let i = labels.length - 1; i >= 0; i--) { const l = labels[i]; l.life -= dt; if (l.follow) { l.x = l.follow.position.x; l.y = l.follow.position.z; } if (!l.still) l.h += dt * 0.8; const p = W.project(l.x, l.y, l.h); l.e.style.left = p.x + 'px'; l.e.style.top = p.y + 'px'; l.e.style.opacity = Math.min(1, l.life * 2); if (l.life <= 0) { l.e.remove(); labels.splice(i, 1); } }
  W.update(dt, me.x, me.y);
}

// ---------------------------------------------------------------- input
function selectSlot(i) { const n = S.player.slots; S.player.sel = ((i % n) + n) % n; refreshHud(); }
function pressE() { if (ui.advance()) return; if (mode !== 'play' || busy || ui.windowOpen()) return; const p = probe(); if (p) p.run(); }
function pressUse() { if (ui.advance()) return; if (mode !== 'play' || busy || ui.windowOpen()) return; use(); }
// One window for everything (2026-12-06): the journal, with the old menu's rucksack, people, goals and game tabs in it.
// Esc and ☰ open it where it was last left; Tab the rucksack, P today, F1 the game and help.
function refreshMusicPill() {
  const b = $('bMusic'); if (!b) return;
  const now = musicNow(), st = musicStyle();
  const label = now.on ? trackLabel(now.track || now.want) : 'Off';
  b.textContent = now.on ? `♪ ${label}` : '♪ Off';
  b.classList.toggle('muted', !now.on);
  b.title = `BGM: ${label} · Style: ${st} (Click: mute/unmute · Right-click or Shift+click: switch Colony / Acoustic / Auto)`;
}
function openJournal(tab) { if (ui.windowOpen()) return ui.closeWin(); if (mode !== 'play' || busy || ui.talking()) return; sim.syncMemories(S); ui.journal(S, { tab, place: map ? map.name : '', change: refreshHud, replay: replayMemory, save: () => { save(); ui.toast('Saved.'); }, export: exportSave, title: () => { save(); location.reload(); }, music: () => { ui.toast(music(!musicPlaying()) ? 'Music on.' : 'Music off.'); refreshMusicPill(); }, musicStyle: () => ({ colony: 'Colony', acoustic: 'Acoustic', auto: 'Auto' }[musicStyle()] || musicStyle()), mstyle: () => { const s = cycleMusicStyle(); ui.toast(`Season BGM: ${{ colony: 'Colony (futuristic)', acoustic: 'Acoustic (original)', auto: 'Auto (sunny=Colony, rain/snow=Acoustic)' }[s] || s}.`); refreshMusicPill(); }, musicVolume, setMusicVolume }); }
const openMenu = (tab) => openJournal(tab === 'help' || tab === 'sys' ? 'game' : tab);
const toggleJournal = (tab) => openJournal(tab);
// The journal (the clock stops while any window is open).
// Memories: a seen scene, played again exactly as it was (its lines, faces and picture), read-only: only the dialogue runs, so no
// flag, friendship, item or choice changes; then back to the journal.
async function replayMemory(id) {
  const m = story.memoryCatalogue().find((x) => x.id === id); if (!m || !S.memories || !S.memories[id]) return;
  ui.closeWin(); mode = 'talk';
  try { if (m.art) ui.scene(m.art); await ui.say([{ who: 'narrator', text: `A memory: ${m.title}. (${sim.memoryDate(S.memories[id])})` }, ...m.lines()], { keepScene: !!m.art }); }
  finally { ui.scene(null); mode = 'play'; }
  toggleJournal('memories');
}
function exportSave() { save(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([sim.saveState(S)], { type: 'application/json' })); a.download = `satos-harvest-y${S.cal.year}-${['spring', 'summer', 'autumn', 'winter'][S.cal.season]}${S.cal.day}.json`; a.click(); }
function bindInput() {
  addEventListener('keydown', (e) => {
    if (mode === 'title') return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') && e.code !== 'Escape') return;   // typing a number (the kitchen's how-many box)
    if (e.code === 'Escape') { if (ui.windowOpen()) ui.closeWin(); else if (!dropCarry('You put it back where it was.')) openJournal(); return e.preventDefault(); }
    if (e.code === 'KeyX' && !(map && map.city)) { moveKey(); return e.preventDefault(); }
    if (e.code === 'Tab') { e.preventDefault(); if (ui.windowOpen()) ui.closeWin(); else openMenu('bag'); return; }
    if (e.code === 'F1') { e.preventDefault(); return openJournal('game'); }
    if (e.repeat) return;
    if (e.code === 'KeyM') { if (mapOpen()) ui.closeWin(); else toggleMap(); return; }
    if (e.code === 'KeyP') return openJournal('today');   // the journal on today (M: the town map)
    if (e.code === 'KeyJ') { if (ui.windowOpen()) ui.closeWin(); else if (mode === 'play' && !busy && !ui.talking()) ui.milestonesWindow(S); return; }
    if (e.code === 'KeyE' || e.code === 'Enter') return pressE();
    if (e.code === 'Space') { e.preventDefault(); keys.add('Space'); return pressUse(); }   // held Space keeps the beam laser on
    if (ui.windowOpen() || ui.talking()) return;
    keys.add(e.code);
    if (/^Digit\d$/.test(e.code)) {
      const idx = e.code === 'Digit0' ? 9 : +e.code.slice(5) - 1;
      if (map && map.city && S.mine && idx < 7 && selectWeaponIdx(idx)) return;
      selectSlot(idx);
    }
    if (e.code === 'KeyR') { const s = sim.selected(S); if (map && map.city && S.mine && mode === 'play' && !(s && (ITEMS[s.id].stamina || ITEMS[s.id].maxUp))) cityScan(); else if (s && (ITEMS[s.id].stamina || ITEMS[s.id].maxUp)) { const r = sim.eat(S, S.player.sel); if (r.celebrate) { sfx('good'); ui.celebrate(r.msg); floatText(me.x, me.y, '★'); } else ui.toast(r.msg || 'That was good.'); if (r.ok) sfx('pick'); refreshHud(); } }
    if (map && map.belt && e.code === 'KeyF') minerToggle(); else if (map && map.ruins && e.code === 'KeyF') placeHydra();
    if (map && map.city && S.mine && mode === 'play' && !ui.talking() && !ui.windowOpen()) {
      if (e.code === 'KeyV') cycleWeapon();
      else if (e.code === 'KeyG' || e.code === 'Semicolon') placeDragon();
      else if (e.code === 'KeyT') toggleJet();
      else if (e.code === 'KeyB' || e.code === 'KeyK') fireSpecialB();
      else if (e.code === 'KeyX' && sim.activeMech(S) === 'hyperion_kai' && jet) fireKaiTrackingBolts();
      else if (e.code === 'KeyN' && sim.activeMech(S) === 'hyperion_kai' && jet) fireKaiEarthlightBomb();
      else if (e.code === 'KeyH') pressUse();
      else if (e.code === 'KeyL') placeHydra();
      else if (e.code === 'KeyZ') { autoFire = !autoFire; ui.toast(autoFire ? 'Auto-fire ON (Z to stop)' : 'Auto-fire OFF', 1200); refreshHud(); }
    }
    if (map && map.earth && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) pallasDash();
    if (e.code === 'KeyB' && !(map && map.city)) toggleBoard();
    if (e.code === 'KeyQ') W.yaw -= Math.PI / 4; if (e.code === 'KeyC') W.yaw += Math.PI / 4;
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const cv = $('view'); let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true; if (drag.moved) { W.yaw -= dx * 0.006; W.pitch = Math.max(0.1, Math.min(1.25, W.pitch + dy * 0.004)); drag.x = e.clientX; drag.y = e.clientY; } });
  cv.addEventListener('pointerup', (e) => { if (drag && !drag.moved && e.pointerType === 'mouse' && e.button === 0) pressUse(); drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey || e.shiftKey) W.dist = Math.max(6, Math.min(22, W.dist + Math.sign(e.deltaY))); else if (mode === 'play' && S) selectSlot(S.player.sel + Math.sign(e.deltaY)); }, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  $('bar').addEventListener('click', (e) => { const b = e.target.closest('[data-slot]'); if (b) selectSlot(+b.dataset.slot); });
  $('bMenu').onclick = () => openJournal(); $('winX').onclick = ui.closeWin;
  const bm = $('bMusic');
  if (bm) {
    onMusicChange(refreshMusicPill);
    bm.onclick = (e) => {
      if (e.shiftKey) { const s = cycleMusicStyle(); ui.toast(`Season BGM: ${s}.`); }
      else ui.toast(music(!musicPlaying()) ? 'Music on.' : 'Music off.');
      refreshMusicPill();
    };
    bm.oncontextmenu = (e) => { e.preventDefault(); const s = cycleMusicStyle(); ui.toast(`Season BGM: ${s}.`); refreshMusicPill(); };
    refreshMusicPill();
  }
  addEventListener('resize', () => { if (S && mode !== 'title') refreshHud(); });
  $('dialog').addEventListener('click', () => ui.advance()); $('scene').addEventListener('click', () => ui.advance());
  // touch: a stick and two buttons
  if (matchMedia('(pointer: coarse)').matches) {
    $('touch').hidden = false; const st = $('stick'), knob = st.firstElementChild;
    const mv = (e) => { const r = st.getBoundingClientRect(), x = (e.clientX - r.left - 60) / 50, y = (e.clientY - r.top - 60) / 50, l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`; };
    st.addEventListener('pointerdown', (e) => { st.setPointerCapture(e.pointerId); mv(e); }); st.addEventListener('pointermove', (e) => { if (e.buttons || e.pressure) mv(e); });
    const up = () => { stick.x = stick.y = 0; knob.style.transform = ''; }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    for (const [id, fn] of [['tWpn', () => cycleWeapon()], ['tJet', () => toggleJet()], ['tDrg', () => placeDragon()], ['tHam', () => fireSpecialB()], ['tBolt', () => { if (sim.activeMech(S) === 'hyperion_kai' && jet) fireKaiTrackingBolts(); }], ['tBomb', () => { if (sim.activeMech(S) === 'hyperion_kai' && jet) fireKaiEarthlightBomb(); }]]) { const el = $(id); if (el) el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (map && map.city && S.mine && mode === 'play' && !ui.talking() && !ui.windowOpen()) fn(); }); }   // the Old World's extra buttons
    $('tMove').addEventListener('pointerdown', (e) => { e.preventDefault(); moveKey(); });
    $('tBoard').addEventListener('pointerdown', (e) => { e.preventDefault(); toggleBoard(); });
    $('tUse').addEventListener('pointerdown', (e) => { e.preventDefault(); pressUse(); }); $('tAct').addEventListener('pointerdown', (e) => { e.preventDefault(); if (map && map.ruins && mode === 'play' && !ui.talking() && !probe()) { if (map.belt) minerToggle(); else placeHydra(); } else pressE(); });
  }
}

// ---------------------------------------------------------------- start
async function begin(state, fresh) {
  S = state; hero.setHero(S.hero); $('title').hidden = true; startMusic(); $('hud').hidden = false; mode = 'talk';
  if (fresh) { await ui.fade(true, 400); $('hud').hidden = true; ui.fade(false, 600); await ui.say(story.INTRO); $('hud').hidden = false; }
  mode = 'play';
  const p = S.player, m = p.map === 'ruins' && S.mine && S.mine.mode === 'city' ? 'ruins' : allMaps()[p.map] ? p.map : 'farm';   // a camp save resumes in the city
  await go(fresh || p.x == null ? { map: 'farm' } : { map: m, x: p.x, y: p.y, dir: p.dir });
  if (me && map && !map.ruins && !canStand(me.x, me.y)) await go(map.id === 'farm' ? { map: 'farm', x: 7.5, y: 8.4, dir: 1 } : map.indoor && map.exitTile ? doorTarget(map.id) : { map: 'farm' });   // saved where something now stands (the bigger villa, 2026-12-11): step out
  if (S.flags.villaMoved) { ui.toast(`Ruess moved ${S.flags.villaMoved} thing${S.flags.villaMoved > 1 ? 's' : ''} out of the villa's way: beside the coop, or on the grass along the field.`, 5200); delete S.flags.villaMoved; save(); }
  if (fresh) save();
}
async function boot() {
  const info = await art.loadArt(); loadPortraits();   // the expression busts: their list loads in the background, the pictures on demand
  W = new World($('view'));
  { const cv = W.renderer.domElement;   // the GPU dropped the 3D view (memory pressure, a GPU switch, a phone in the background): get it back
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('[webgl] context lost'); try { ui.toast('The 3D view was interrupted. Restoring…', 3000); } catch {} });
    cv.addEventListener('webglcontextrestored', () => { console.warn('[webgl] context restored'); if (S && map) { const at = { map: map.id === 'ruins' ? 'ruins' : map.id, x: me.x, y: me.y, dir: me.dir }; go(at, { quick: true }); } }); }
  W.isFelled = (key) => !!S && sim.treeFelled(S, key); W.wildFruitShown = (m, p) => !!S && sim.wildReady(S, m.id + ':' + p.index, p.fruit, !!m.wildShared); W.bushShown = (m, p) => !!S && sim.bushReady(S, m.id + ':' + p.index); bindInput();
  initMap({ get: () => ({ S, map, me, npcs, W, people: whereNow, quest: questPin }), ctx: () => (S ? ctx() : null), openWin: ui.openWindow, closeWin: ui.closeWin, canOpen: () => mode === 'play' && !busy && !ui.talking() && !ui.windowOpen(), toast: ui.toast });
  const tv = art.url('video/title'), tp = art.url('scenes/title');
  $('titleArt').innerHTML = (tp ? `<img src="${tp}" alt="">` : '') + (tv ? `<video src="${tv}" autoplay loop muted playsinline></video>` : '');
  const old = loadSaved(), oldR = loadSaved(RELL_KEY), slot = (o) => `${sim.dateLabel(o)} · ${o.player.money.toLocaleString()} cr`;
  if (old) $('bContinue').hidden = false;
  if (oldR) { $('bContinueR').hidden = false; $('bContinue').textContent = 'Continue as Sato'; }   // one save slot for each hero (2026-12-21)
  $('contInfo').textContent = old && oldR ? `Sato: ${slot(old)}  ·  Rell: ${slot(oldR)}` : old ? `Saved: ${slot(old)}` : oldR ? `Rell: ${slot(oldR)}` : '';
  $('loadInfo').textContent = info.images || info.models ? '' : 'Running on built-in stand-in graphics (no art pack found).';
  $('bNew').onclick = () => { sfx('good'); $('heroPick').hidden = !$('heroPick').hidden; };   // New farm asks who farms it
  $('bHeroSato').onclick = () => { if (old && !confirm('Start a new farm as Sato? Her saved farm will be replaced.')) return; sfx('good'); begin(sim.newGame(), true); };
  $('bHeroRell').onclick = () => { if (oldR && !confirm('Start a new farm as Rell? His saved farm will be replaced.')) return; sfx('good'); begin(sim.newGame({ hero: 'rell' }), true); };
  $('bContinue').onclick = () => { sfx('good'); begin(old, false); };
  $('bContinueR').onclick = () => { sfx('good'); begin(oldR, false); };
  // Offline play (2026-11-23): the service worker keeps what the game has loaded; this button fetches everything else.
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.FARM_OFFLINE) navigator.serviceWorker.register('farm-sw.js').catch(() => {});   // (the offline copy needs no worker)
  if (window.FARM_OFFLINE) {   // the offline copy (tools/farm-offline): no download button, no links to the site's other games
    $('bOffline').hidden = true; for (const a of document.querySelectorAll('nav.fm-trow a')) a.hidden = true;
    $('loadInfo').textContent = 'Offline copy · saves stay in this browser · export a save to take your farm online.';
  }
  $('bBeta').onclick = () => { const b = loadSaved(BETA_KEY); sfx('good'); begin(b && b.flags.beta ? b : sim.betaGame(), !(b && b.flags.beta)); };
  $('bBetaR').onclick = () => { const b = loadSaved(BETA_RELL_KEY); sfx('good'); begin(b && b.flags.beta ? b : sim.betaGame({ hero: 'rell' }), !(b && b.flags.beta)); };   // the same for a Rell game, saved apart again (2026-12-21)   // the beta test game: everything unlocked, its own save
  $('bHelp').onclick = () => { S = S || sim.newGame(); mode = 'play'; ui.menu(S, { helpOnly: true, close: () => { if ($('title').hidden === false) { mode = 'title'; } } }, 'help'); };
  $('fImport').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const st = sim.loadState(await f.text()); if (!st) return ($('loadInfo').textContent = 'That file is not a Sato’s Harvest save.'); begin(st, false); };
  // The title theme starts with the first click or key press on the title screen (browsers block autoplay).
  setMood({ title: true });
  const firstGesture = () => { removeEventListener('pointerdown', firstGesture, true); removeEventListener('keydown', firstGesture, true); if (mode === 'title') startMusic(); };
  sim.setNpcNames(Object.fromEntries(Object.values(NPCS).map((n) => [n.id, n.short || n.name])));   // for the Sunday visitor's note
  addEventListener('pointerdown', firstGesture, true); addEventListener('keydown', firstGesture, true);
  requestAnimationFrame(frame);
  window.__farm = { replayMemory, get W() { return W; },  get plan() { return plan; }, whereNow, paths, get npcs() { return npcs; }, get S() { return S; }, get W() { return W; }, get me() { return me; }, get map() { return map; }, go, sim, night, get mode() { return mode; }, ui, drawPlaced, get cat() { return cat; }, get combat() { return { weapon, laserBeam: !!laserBeam, laserHold, jet: jet ? { p: jet.o.position.toArray().map((v) => +v.toFixed(2)), vis: jet.o.visible, par: !!jet.o.parent, kids: jet.o.children.length, me: [+me.x.toFixed(2), +me.y.toFixed(2)] } : null, dragon: !!dragon, shots: shots.length }; }, get bots() { return bots; }, probe: () => probe(), use: () => use(), toggleJournal, talkBot };
}
boot();
