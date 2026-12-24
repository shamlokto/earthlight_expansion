// Sato's Harvest: the town map (M, or the map button) and the small minimap in the corner of the HUD.
// Both are drawn on canvases straight from the map data (js/farm/maps.js): ground colours, buildings
// as labelled blocks, trees, the river and paths, Sato as a pulsing dot and the villagers who are on
// that map now. The map screen has a tab for each outdoor map; indoors it opens on the map whose door
// Sato is behind. Art: scenes/townmap (optional), shown as a header picture.
import { allMaps, outsideOf, findSpot } from './maps.js';
import { heroText } from './hero.js';
import { lowerState } from './maps.js';
import * as story from './story.js';
import * as art from './art.js';
import { fruitReady, treeStage } from './sim.js';
import { ITEMS, FRUIT_TREES } from './data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const OUTDOOR = [['farm', 'The Hollin field'], ['village', 'Willowfall'], ['south', 'South Willowfall'], ['hill', 'Terrace Hill'], ['central', 'Eden Central'], ['lower', 'The Undercroft']];
const GROUND = { g: '#93c870', f: '#a8805a', p: '#e6d3a4', c: '#ddd5c4', s: '#ecdfb2', w: '#72b9de', k: '#bb8c5a', r: '#8c877f', o: '#c4c0b6', h: '#dcc06c', b: '#b48a5c', d: '#c6d0d6', a: '#8c877e', x: '#33302c', m: '#6f6c68', t: '#9cff5a', n: '#6c7a50' };   // m, t: the city ruins' streets and toxic pools
const ROOF = { gov_office: '#8ea3b8', exchange: '#9a5ab0', arrivals: '#a3b0ba', apartment: '#9fb0bf', townhouse: '#d98a6a', observatory: '#eef1f3', onsen_house: '#c9583a', house: '#e0905a', barn: '#c8553e', coop: '#dca85e', silo: '#a3b0ba', greenhouse: '#c3eaee', store: '#ea8762', cafe: '#8299b4', workshop: '#cba36c', hall: '#c45c4a', ranch: '#bc543f', clinic: '#f2efe8', library: '#9378b4', pumphouse: '#93a7b4', post: '#e6c454', guard: '#7393ac', lift: '#8c7c6c', orbital_elevator: '#5fb3b0', school: '#f2c230', church: '#3fa7a3', safety_depot: '#e0782a' };
Object.assign(ROOF, { bakery: '#d9534f', tailor: '#5a8f92', seedhouse: '#cfeee0', garage: '#8a98a2', radio_station: '#5b4a7a', fold: '#9a8a70', duckhouse: '#7ab0d8' });   // Market Lane, the fold, the duck house
const TILE = 12;                                                  // pixels per tile in the cached base picture
let hooks = null, base = new Map(), mini = null, open = null, lastMini = 0;

// ---------------------------------------------------------------- the base picture of a map (cached)
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function baseOf(m, season) {
  if (m.under && hooks && hooks.get().S) lowerState(m, hooks.get().S.flags);   // the Undercroft as restored so far
  const villa = m.id === 'farm' && !!(hooks && hooks.get().S && hooks.get().S.flags.home_5), V = villa && m.props.find((p) => p.kind === 'villa_shell');   // the Eden villa over the farmhouse (2026-12-11)
  const key = m.id + ':' + season + ':' + (m.ver || '') + (V ? ':villa' : ''); if (base.has(key)) return base.get(key);
  const c = document.createElement('canvas'); c.width = m.w * TILE; c.height = m.h * TILE; const g = c.getContext('2d'), T = TILE;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const k = m.at(x, y); g.fillStyle = k === 'g' && season === 3 ? '#e9eff3' : m.under && k === 'r' ? '#1d2126' : GROUND[k] || '#999'; g.fillRect(x * T, y * T, T + 0.5, T + 0.5); }
  // soft edges: water gets a lighter rim and ripples, deck plating a seam grid
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const k = m.at(x, y);
    if (k === 'w') { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x * T + 2, y * T + T * 0.5); g.quadraticCurveTo(x * T + T * 0.5, y * T + T * 0.3, x * T + T - 2, y * T + T * 0.5); g.stroke(); }
    if (k === 'd') { g.strokeStyle = 'rgba(60,80,95,.25)'; g.strokeRect(x * T + 0.5, y * T + 0.5, T - 1, T - 1); }
  }
  for (const f of m.fields || (m.field ? [m.field] : [])) { g.fillStyle = 'rgba(80,50,25,.25)'; for (let y = 0; y < f.h; y++) g.fillRect(f.x * T, (f.y + y) * T + T * 0.45, f.w * T, 2); }   // furrows on every field
  if (m.pasture) { const P = m.pasture; g.fillStyle = season === 3 ? 'rgba(170,200,150,.45)' : 'rgba(190,225,120,.55)'; g.fillRect(P.x * T, P.y * T, P.w * T, P.h * T); g.strokeStyle = '#8a6a45'; g.lineWidth = 2; g.setLineDash([6, 3]); g.strokeRect(P.x * T + 1, P.y * T + 1, P.w * T - 2, P.h * T - 2); g.setLineDash([]); }   // the pasture: paler grass inside a rail
  if (m.id === 'south') {
    // subtle teal-gold dashed promenade loop centerline so the hover-board track reads at a glance
    g.strokeStyle = 'rgba(63, 185, 178, .55)'; g.lineWidth = 2.5; g.setLineDash([7, 5]);
    rr(g, 4.5 * T, 4.5 * T, 55 * T, 42 * T, 14); g.stroke(); g.setLineDash([]);
  }
  for (const p of m.props) {
    const x = (p.x + p.w / 2) * T, y = (p.y + p.d / 2) * T, k = p.kind;
    if (k === 'tree' || k === 'pine' || k === 'bush' || k === 'orchard_tree') { const r = (k === 'bush' ? 0.32 : 0.5) * T * (p.scale || 1); g.fillStyle = k === 'pine' ? '#3f7a4a' : k === 'orchard_tree' ? '#6aa84a' : season === 3 ? '#b9c9c2' : season === 2 ? '#c9853a' : '#5a9a48'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, 7); g.fill(); }
    else if (k === 'estate_hedge') { g.fillStyle = '#3b6e3a'; g.fillRect(p.x * T + 1, p.y * T + 1, p.w * T - 2, p.d * T - 2); g.fillStyle = 'rgba(180,225,140,.22)'; g.fillRect(p.x * T + 2, p.y * T + 2, p.w * T - 4, Math.max(2, p.d * T * 0.35)); }
    else if (k === 'flower_border') { g.fillStyle = '#5a9a48'; rr(g, p.x * T + 1, p.y * T + 2, p.w * T - 2, p.d * T - 4, 3); g.fill(); g.fillStyle = '#f2a6c4'; for (let i = 0; i < Math.max(2, Math.round(p.w)); i++) { g.beginPath(); g.arc((p.x + 0.5 + i) * T, y, 2, 0, 7); g.fill(); } }
    else if (k === 'telescope_stand') { g.fillStyle = '#8fd3e8'; g.strokeStyle = '#1f3a4a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, T * 0.34, 0, 7); g.fill(); g.stroke(); }
    else if (k === 'fence') { g.strokeStyle = '#8a6a45'; g.lineWidth = 2; g.beginPath(); if (p.rot) { g.moveTo(x, y - T / 2); g.lineTo(x, y + T / 2); } else { g.moveTo(x - T / 2, y); g.lineTo(x + T / 2, y); } g.stroke(); }
    else if (k === 'solar_panel') { g.fillStyle = '#2c4f8c'; rr(g, p.x * T + 1, p.y * T + 2, p.w * T - 2, p.d * T - 4, 2); g.fill(); }
    else if (k === 'hydro_tower') { g.fillStyle = '#5fae4a'; g.strokeStyle = '#5fb3b0'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, T * 0.32, 0, 7); g.fill(); g.stroke(); }
    else if (k === 'water_tank' || k === 'fan_tower') { g.fillStyle = '#f3ecdc'; g.strokeStyle = '#5fb3b0'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, Math.min(p.w, p.d) * T * 0.4, 0, 7); g.fill(); g.stroke(); }
    else if (k === 'fountain') { g.fillStyle = '#d7d2c6'; g.beginPath(); g.arc(x, y, T * 0.95, 0, 7); g.fill(); g.fillStyle = '#8fd3e8'; g.beginPath(); g.arc(x, y, T * 0.7, 0, 7); g.fill(); }
    else if (k === 'lift_kiosk' || k === 'liftpad') { g.fillStyle = '#5fb3b0'; g.beginPath(); g.arc(x, y, T * (k === 'liftpad' ? 0.8 : 0.9), 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y - T * 0.5); g.lineTo(x + T * 0.4, y + T * 0.2); g.lineTo(x - T * 0.4, y + T * 0.2); g.fill(); }
    else if (k === 'barge') { g.fillStyle = '#8a5a3a'; rr(g, p.x * T + 2, p.y * T + 3, p.w * T - 4, p.d * T - 6, 6); g.fill(); }
    else if (k === 'pipe_run') { g.strokeStyle = '#8fb1b8'; g.lineWidth = 3; g.beginPath(); if (p.d > p.w) { g.moveTo(x, p.y * T); g.lineTo(x, (p.y + p.d) * T); } else { g.moveTo(p.x * T, y); g.lineTo((p.x + p.w) * T, y); } g.stroke(); }
    else if (k === 'lantern' || k === 'colony_lamp') { g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
    else if (k === 'arboretum_dome') { const r = Math.min(p.w, p.d) * T * 0.48; g.fillStyle = 'rgba(170,232,226,.76)'; g.strokeStyle = '#3fa7a3'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke(); g.fillStyle = '#4c8e42'; g.beginPath(); g.arc(x, y, r * 0.52, 0, 7); g.fill(); }
    else if (['concert_hall', 'hall_of_names', 'gov_pavilion', 'seed_vault'].includes(k)) { const col = { concert_hall: '#c98a5a', hall_of_names: '#8f9aa6', gov_pavilion: '#d8c9a8', seed_vault: '#5fa87a' }[k]; g.fillStyle = 'rgba(0,0,0,.18)'; rr(g, p.x * T + 3, p.y * T + 4, p.w * T, p.d * T, 5); g.fill(); g.fillStyle = col; rr(g, p.x * T, p.y * T, p.w * T, p.d * T, 5); g.fill(); g.strokeStyle = 'rgba(60,40,25,.55)'; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.32)'; g.beginPath(); g.moveTo(p.x * T + 4, y); g.lineTo((p.x + p.w) * T - 4, y); g.stroke(); }
    else if (k === 'coffee_terrace' || k === 'coffee_row') { g.fillStyle = '#5b7a3a'; rr(g, p.x * T + 1, p.y * T + 1, p.w * T - 2, p.d * T - 2, 3); g.fill(); g.strokeStyle = '#7a4a2a'; g.lineWidth = 1.5; g.stroke(); }
    else if (k === 'vineyard_pergola' || k === 'vineyard_row') { g.fillStyle = '#6a4a8a'; rr(g, p.x * T + 1, p.y * T + 1, p.w * T - 2, p.d * T - 2, 3); g.fill(); g.strokeStyle = '#5a8a4a'; g.lineWidth = 1.5; g.stroke(); }
    else if (k === 'hover_gate') { g.fillStyle = '#3fd6c6'; rr(g, p.x * T + 1, p.y * T + 1, p.w * T - 2, p.d * T - 2, 3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.stroke(); }
    else if (k === 'south_viewport') { g.fillStyle = '#1f2e4a'; rr(g, p.x * T, p.y * T, p.w * T, p.d * T, 3); g.fill(); g.strokeStyle = '#8fd3e8'; g.lineWidth = 1.5; g.stroke(); }
    else if (k === 'deer_pair') { g.fillStyle = '#c89a64'; g.strokeStyle = '#5a3a1a'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, T * 0.42, 0, 7); g.fill(); g.stroke(); }
    else if (['market_stall', 'cargo_crate', 'noticeboard', 'memorial', 'airlock_door', 'well', 'bin', 'wind_turbine_small', 'bench'].includes(k)) { g.fillStyle = { market_stall: '#f08a6c', cargo_crate: '#d9a35a', noticeboard: '#c9a26e', memorial: '#a9a69d', airlock_door: '#8a98a6', well: '#9a9790', bin: '#a07a4a', wind_turbine_small: '#f3ecdc', bench: '#a07a4a' }[k]; rr(g, p.x * T + 2, p.y * T + 2, p.w * T - 4, p.d * T - 4, 2); g.fill(); }
  }
  for (const b of m.buildings) {
    const x = b.x * T, y = b.y * T, w = b.w * T, h = b.d * T;
    g.fillStyle = 'rgba(0,0,0,.18)'; rr(g, x + 3, y + 4, w, h, 6); g.fill();
    g.fillStyle = ROOF[b.kind] || (b.kind.startsWith('cottage') ? ['#e6a070', '#7fa3c4', '#d98a6a', '#8fb38a'][b.kind.charCodeAt(8) % 4] : '#c9a06a');
    rr(g, x, y, w, h, 6); g.fill(); g.strokeStyle = 'rgba(60,40,25,.55)'; g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x + 4, y + h / 2); g.lineTo(x + w - 4, y + h / 2); g.stroke();
  }
  if (V) { g.fillStyle = 'rgba(0,0,0,.18)'; rr(g, V.x * T + 3, V.y * T + 4, V.w * T, V.d * T, 6); g.fill(); g.fillStyle = '#eef1f3'; rr(g, V.x * T, V.y * T, V.w * T, V.d * T, 6); g.fill(); g.strokeStyle = '#3fd6c6'; g.lineWidth = 2; g.stroke(); }
  for (const d of m.doors) { g.fillStyle = '#5a3a24'; g.fillRect(d.x * T + 2, d.y * T - 2, T - 4, 4); }
  for (const e of m.exits || []) { g.fillStyle = '#d4941a'; g.fillRect(e.x0 * T, e.y0 * T, (e.x1 - e.x0 + 1) * T, (e.y1 - e.y0 + 1) * T); }
  base.set(key, c); return c;
}

// ---------------------------------------------------------------- the belt chart (one long map, from the sim's grid)
const SECT = (n) => `hsl(${Math.round((0.58 - Math.min(1, (n - 1) / 19) * 0.5) * 360)},55%,55%)`;
let beltBase = null;
function beltOf(m, mine) {
  if (beltBase && beltBase.mine === mine && beltBase.ver === mine.ver) return beltBase.c;
  const T = 6, c = beltBase && beltBase.mine === mine ? beltBase.c : document.createElement('canvas'); c.width = m.w * T; c.height = m.h * T; const g = c.getContext('2d');
  g.fillStyle = '#0b0e18'; g.fillRect(0, 0, c.width, c.height);
  const sh = m.sectorH, top = (k) => (m.sectors - k) * sh + 1;
  for (let k = 1; k <= m.sectors; k++) { g.globalAlpha = 0.16 + (k % 2) * 0.06; g.fillStyle = SECT(k); g.fillRect(T, top(k) * T, (m.w - 2) * T, sh * T); }
  g.globalAlpha = 1; g.fillStyle = '#262a36'; g.fillRect(T, top(1) * T + sh * T, (m.w - 2) * T, (m.h - 2 - m.sectors * sh) * T);
  const COL = { 1: '#8f857a', 2: '#b0a596', 3: '#4a4440', 4: '#cfeefa', 5: '#ffd36a', 8: '#ff9f5a' }, RAD = { 1: 0.3, 2: 0.4, 4: 0.36, 5: 0.48, 8: 0.62 };
  for (let y = 0; y < mine.h; y++) for (let x = 0; x < mine.w; x++) { const k = mine.cells[y * mine.w + x], col = COL[k]; if (!col) continue; g.fillStyle = col; if (k === 3) g.fillRect((x + 1) * T, (y + 1) * T, T, T); else { g.beginPath(); g.arc((x + 1.5) * T, (y + 1.5) * T, T * RAD[k], 0, 7); g.fill(); } }
  for (let k = 2; k <= m.sectors; k++) { const y = (top(k) + sh) * T; g.strokeStyle = SECT(k); g.lineWidth = 2; g.beginPath(); g.moveTo(T, y); g.lineTo((m.w - 1) * T, y); g.stroke(); }
  beltBase = { mine, ver: mine.ver, c }; return c;
}
// Pods, the pad, landmarks and sector numbers drawn over a belt picture at scale s (pixels a tile), offset ox, oy.
function beltMarks(g, m, mine, s, ox, oy, t, big) {
  const P = (x, y) => [ox + x * s, oy + y * s], pulse = 0.5 + 0.5 * Math.sin(t / 260);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 1; k <= m.sectors; k++) { const [x, y] = P(big ? 2.2 : 1.6, (m.sectors - k) * m.sectorH + 1 + m.sectorH / 2); g.font = `700 ${big ? 12 : 10}px "Chakra Petch", sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(String(k), x, y); g.fillStyle = SECT(k); g.fillText(String(k), x, y); }
  for (const p of mine.pods) { const [x, y] = P(p.x + 1.5, p.y + 1.5); g.fillStyle = `rgba(95,255,210,${0.25 + 0.35 * pulse})`; g.beginPath(); g.arc(x, y, Math.max(5, s * 1.4), 0, 7); g.fill(); g.fillStyle = '#5fffd2'; g.strokeStyle = '#0b2a22'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, Math.max(3, s * 0.7), 0, 7); g.fill(); g.stroke(); }
  for (const k of mine.marks || []) { const [x, y] = P(k.x + 1.5, k.y + 1.5); g.font = `${big ? 15 : 12}px sans-serif`; g.fillStyle = '#ffd36a'; g.fillText('✦', x, y); }
  const [px, py] = P(m.start[0], m.start[1]); g.strokeStyle = '#7dffe0'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, Math.max(4, s), 0, 7); g.stroke();
  if (mine.miner) { const [x, y] = P(mine.miner.x + 1, mine.miner.y + 1); g.fillStyle = '#e0782a'; g.fillRect(x - 3, y - 3, 6, 6); }
}
function openBeltChart() {
  const { map: m, S } = hooks.get(), mine = S.mine; if (!mine) return;
  const html = `<canvas class="fm-mapcv" id="mapCv"></canvas><p class="fm-dim fm-maplegend"><i style="background:#e8483a"></i>Sato <i style="background:#5fffd2"></i>Pickup pods (home in 15 min) <i style="background:#ffd36a"></i>Large boulders and landmarks <i style="background:#ff9f5a"></i>Huge boulders <i style="background:#cfeefa"></i>Comet ice · sector numbers down the side; the launch cradle can start you at ${S.belt.reached >= 5 ? [1, 5, 10, 15, 20].filter((k) => k <= S.belt.reached).join(', ') : 'sector 1 (reach 5 for more)'} · M or Esc to close</p>`;
  hooks.openWin(`The belt chart · farthest: sector ${S.belt.reached}`, html, () => { if (open) cancelAnimationFrame(open.raf); open = null; }, 'map');
  const cv = $('mapCv'); open = { tab: 'belt', cv, dots: [], hover: null, raf: 0 };
  const draw = (t) => {
    if (!open || !cv.isConnected) { open = null; return; }
    const st = hooks.get(), me = st.me, ch = Math.round(Math.max(300, window.innerHeight * 0.92 - 170)), s = ch / m.h, cw = Math.round(m.w * s), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.height = ch + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(beltOf(m, mine), 0, 0, cw, ch); beltMarks(g, m, mine, s, 0, 0, t, true);
    if (me && st.map === m) { const p = (t / 900) % 1; g.fillStyle = `rgba(232,72,58,${0.5 * (1 - p)})`; g.beginPath(); g.arc(me.x * s, me.y * s, 5 + p * 10, 0, 7); g.fill(); g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(me.x * s, me.y * s, 5, 0, 7); g.fill(); g.stroke(); }
    open.raf = requestAnimationFrame(draw);
  };
  open.raf = requestAnimationFrame(draw);
}

// ---------------------------------------------------------------- who is where
function villagers(mapId) {
  const st = hooks.get(), out = [];
  if (!st.S) return out;
  if (st.map && st.map.id === mapId) { for (const [id, n] of st.npcs || []) out.push({ id, x: n.actor.x, y: n.actor.y }); return out; }
  if (st.people) return st.people().filter((p) => p.map === mapId);   // where each is now, walks included (paths.js)
  const c = hooks.ctx ? hooks.ctx() : null; if (!c) return out;
  for (const id of story.VILLAGERS || Object.keys(story.NPCS).filter((k) => k !== 'sato')) {
    const w = story.whereIs(id, c), at = w && findSpot(w.spot);
    if (at && at.map === mapId) out.push({ id, x: at.x, y: at.y });
  }
  return out;
}
function whereAmI() {                                             // { map, x, y } on an outdoor map, or null (the Old World)
  const { map, me } = hooks.get(); if (!map || !me || map.ruins) return null;
  if (!map.indoor) return { map: map.id, x: me.x, y: me.y };
  let o = outsideOf(map.id); for (let k = 0; k < 3 && allMaps()[o.map] && allMaps()[o.map].indoor; k++) o = outsideOf(o.map);   // rooms behind a shop: the shop's door
  return { map: o.map, x: o.x, y: o.y - 0.6 };
}
const nameOf = (id) => { const st = hooks.get(), n = story.NPCS[id]; return st.S && st.S.npc[id] && st.S.npc[id].met ? n.short || n.name : '???'; };
const colourOf = (id) => (story.NPCS[id].look && story.NPCS[id].look.top) || '#fff';

// ---------------------------------------------------------------- the map screen
function drawScreen(t) {
  if (!open) return;
  if (!open.cv.isConnected) { open = null; return; }                 // another window took its place
  const cv = open.cv, m = allMaps()[open.tab], season = hooks.get().S ? hooks.get().S.cal.season : 0;
  const dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(Math.min(cv.parentElement.clientWidth || 640, Math.max(260, window.innerHeight * 0.9 - (art.url('scenes/townmap') ? 250 : 170)) * m.w / m.h)), s = cw / m.w, ch = Math.round(m.h * s);
  if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.height = ch + 'px'; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
  g.imageSmoothingEnabled = true; g.drawImage(baseOf(m, season), 0, 0, cw, ch);
  const label = (txt, x, y, font, fill = '#2b2118', halo = 'rgba(255,250,235,.9)') => { txt = heroText(txt); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.5; g.strokeStyle = halo; g.strokeText(txt, x, y); g.fillStyle = fill; g.fillText(txt, x, y); };
  for (const [txt, x, y] of m.areas || []) label(txt, x * s, y * s, `italic 600 ${Math.max(10, s * 0.95)}px "Spectral", Georgia, serif`, '#4a5a3a');
  if (m.pasture) label('Pasture', (m.pasture.x + m.pasture.w / 2) * s, (m.pasture.y + m.pasture.h / 2) * s, `italic 600 ${Math.max(10, s * 0.95)}px "Spectral", Georgia, serif`, '#4a5a3a');
  if (m.eastField && !(m.areas || []).some((q) => /east/i.test(q[0]))) label('East field', (m.eastField.x + m.eastField.w / 2) * s, (m.eastField.y + m.eastField.h / 2) * s, `italic 600 ${Math.max(10, s * 0.95)}px "Spectral", Georgia, serif`, '#5a4326');
  const vl = m.id === 'farm' && hooks.get().S && hooks.get().S.flags.home_5 && m.props.find((p) => p.kind === 'villa_shell');
  if (vl) label('Eden villa', (vl.x + vl.w / 2) * s, (vl.y + vl.d / 2) * s, `600 ${Math.max(9, Math.min(13, s * 0.9))}px "IBM Plex Sans", sans-serif`);
  for (const b of m.buildings) if (b.label && !(vl && b.kind === 'house') && !(b.city && /^(Flats|Townhouse|Empty house)$/.test(b.label))) {   // the housing rows get one name, not twenty
    const lines = b.label.length > 14 && b.w * s < 110 ? (/^\S+\s\S+\s/.test(b.label) && b.label.length > 18 ? b.label.replace(/^(\S+\s\S+)\s/, '$1\n') : b.label.replace(/\s(\S+)$/, '\n$1')).split('\n') : [b.label]; lines.forEach((l, i) => label(l, (b.x + b.w / 2) * s, (b.y + b.d / 2) * s + (i - (lines.length - 1) / 2) * s * 1.05, `600 ${Math.max(9, Math.min(13, s * 0.92))}px "IBM Plex Sans", sans-serif`)); }
  const fl = (hooks.get().S && hooks.get().S.flags) || {};
  for (const b of m.buildings) if (b.homeLabel && (!b.homeFlag || fl[b.homeFlag])) label('⌂ ' + b.homeLabel, (b.x + b.w / 2) * s, (b.y + b.d) * s + s * 0.15, `italic 600 ${Math.max(8, Math.min(12, s * 0.8))}px "IBM Plex Sans", sans-serif`, '#7a3a5a');   // whose home is upstairs or behind (§15)
  const areaNames = new Set((m.areas || []).map(([t]) => t.toLowerCase()));
  const seenProps = new Set();
  for (const p of m.props) {
    if (!p.label || p.kind === 'memorial' || p.kind === 'south_viewport' || p.kind === 'telescope_stand') continue;
    const low = p.label.toLowerCase();
    if (seenProps.has(low) || areaNames.has(low)) continue;
    if (m.id === 'south' && (p.kind === 'coffee_terrace' || p.kind === 'vineyard_pergola')) continue;
    seenProps.add(low);
    const lx = Math.min(cw - 44, Math.max(44, (p.x + p.w / 2) * s));
    const ly = Math.min(ch - 10, Math.max(10, (p.y + p.d + 0.7) * s));
    label(p.label, lx, ly, `600 ${Math.max(9, s * 0.8)}px "IBM Plex Sans", sans-serif`, '#24565a');
  }
  for (const e of m.exits) { const to = allMaps()[e.to.map], x = ((e.x0 + e.x1) / 2 + 0.5) * s, y = ((e.y0 + e.y1) / 2 + 0.5) * s; const nm = '➜ ' + (to ? to.name.split(' · ')[0] : e.to.map); label(nm, Math.min(cw - 50, Math.max(50, x)), Math.min(ch - 10, Math.max(10, y + (e.y0 === 0 ? s * 0.9 : e.y0 >= m.h - 1 ? -s * 0.9 : 0))), `700 ${Math.max(10, s * 0.85)}px "Chakra Petch", sans-serif`, '#7a5410'); }
  open.dots = [];
  for (const v of villagers(open.tab)) { const x = v.x * s, y = v.y * s; g.fillStyle = colourOf(v.id); g.strokeStyle = '#2b2118'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, Math.max(4, s * 0.38), 0, 7); g.fill(); g.stroke(); open.dots.push({ x, y, text: nameOf(v.id) }); }
  { const S = hooks.get().S;   // ripe fruit trees, so you can see where to pick (2026-12-13)
    if (S) for (const tr of S.fruitTrees || []) if (tr.map === open.tab && treeStage(S, tr) === 2 && fruitReady(S, tr)) { const x = (tr.x + 0.5) * s, y = (tr.y + 0.5) * s, d = FRUIT_TREES[tr.kind]; g.fillStyle = '#e0503a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, Math.max(4, s * 0.36), 0, 7); g.fill(); g.stroke(); open.dots.push({ x, y, text: `Ripe ${d ? ITEMS[d.fruit].name.toLowerCase() : 'fruit'}: ready to pick` }); } }
  { const q = hooks.get().quest && hooks.get().quest();   // the favour's asker, pinned in gold (a shop or home: its door)
    if (q && q.map === open.tab) { const x = q.x * s, y = q.y * s, p = (t / 1100) % 1; g.fillStyle = `rgba(242,201,76,${0.5 * (1 - p)})`; g.beginPath(); g.arc(x, y, s * (0.6 + p * 1.8), 0, 7); g.fill(); g.fillStyle = '#f2c94c'; g.strokeStyle = '#2b2118'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, Math.max(5, s * 0.5), 0, 7); g.fill(); g.stroke(); label(`★ ${q.name} (favour)`, x, y - s * 1.3, `700 ${Math.max(10, s * 0.85)}px "Chakra Petch", sans-serif`, '#8a6210'); } }
  const me = whereAmI();
  if (me && me.map === open.tab) {
    const x = me.x * s, y = me.y * s, p = (t / 900) % 1;
    g.fillStyle = `rgba(232,72,58,${0.45 * (1 - p)})`; g.beginPath(); g.arc(x, y, s * (0.5 + p * 1.6), 0, 7); g.fill();
    g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, Math.max(5, s * 0.48), 0, 7); g.fill(); g.stroke();
    label('Sato', x, y - s * 1.3, `700 ${Math.max(10, s * 0.85)}px "Chakra Petch", sans-serif`, '#b9402e');
    open.dots.push({ x, y, text: 'Sato (you)' });
  }
  if (open.hover) { const h = { ...open.hover, text: heroText(open.hover.text) }; g.font = '600 12px "IBM Plex Sans", sans-serif'; const w = g.measureText(h.text).width + 14; g.fillStyle = 'rgba(30,22,14,.9)'; rr(g, Math.min(cw - w - 4, h.x + 10), h.y - 26, w, 20, 8); g.fill(); g.fillStyle = '#fff6dd'; g.textAlign = 'left'; g.fillText(h.text, Math.min(cw - w - 4, h.x + 10) + 7, h.y - 16); }
  open.raf = requestAnimationFrame(drawScreen);
}
export function isOpen() { return !!open; }
export function openMap(tab) {
  if (!hooks) return;
  const me = whereAmI(); tab = tab || (me ? me.map : 'village');
  const qp = hooks.get().quest && hooks.get().quest();
  const head = art.url('scenes/townmap');
  const html = `${head ? `<img class="fm-maphead" src="${head}" alt="">` : ''}<nav class="fm-tabs fm-maptabs">${OUTDOOR.map(([id, n]) => `<button data-map="${id}" class="${id === tab ? 'on' : ''}">${esc(id === 'farm' && allMaps().farm.estate ? 'The Hollin estate' : n)}${me && me.map === id ? ' <em>You are here</em>' : ''}${qp && qp.map === id ? ` <em style="background:#f2c94c;color:#2b2118">★ ${esc(qp.name)}</em>` : ''}</button>`).join('')}</nav>
    <canvas class="fm-mapcv" id="mapCv"></canvas><p class="fm-dim fm-maplegend"><i style="background:#e8483a"></i>Sato ${qp ? `<i style="background:#f2c94c"></i>${esc(qp.name)}, who asked a favour ` : ''}<i style="background:#c9a06a;border-radius:3px"></i>Buildings <i style="background:#5fa87a;border-radius:3px"></i>South Commons <i style="background:#ffd36a"></i>Lamps · hover a dot to see who it is · M or Esc to close</p>`;
  const body = hooks.openWin('Map of the Lantern Ring', html, () => { if (open) cancelAnimationFrame(open.raf); open = null; }, 'map');
  open = { tab, cv: $('mapCv'), dots: [], hover: null, raf: 0 };
  body.onclick = (e) => { const b = e.target.closest('[data-map]'); if (!b || !open) return; open.tab = b.dataset.map; for (const x of body.querySelectorAll('[data-map]')) x.classList.toggle('on', x === b); open.cv.width = 0; };
  open.cv.onmousemove = (e) => { if (!open) return; const r = open.cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; open.hover = open.dots.find((d) => Math.hypot(d.x - x, d.y - y) < 9) || null; };
  open.cv.onmouseleave = () => { if (open) open.hover = null; };   // the map may already be closed (a touch on the close button)
  open.raf = requestAnimationFrame(drawScreen);
}
export function toggleMap() { if (open) hooks.closeWin(); else if (!hooks.canOpen || hooks.canOpen()) { if (hooks.get().map && hooks.get().map.belt) return openBeltChart(); if (hooks.get().map && hooks.get().map.ruins) return hooks.toast && hooks.toast('No chart of the old city: it shifts every trip. The minimap shows what is near; the shuttle is south.'); openMap(); } }

// ---------------------------------------------------------------- the minimap in the corner
function drawMini(t) {
  requestAnimationFrame(drawMini);
  if (!mini || !hooks) return;
  const st = hooks.get(), m = st.map, hud = $('hud');
  const show = !!(m && st.me && !m.indoor && (!m.ruins || (m.belt && st.S.mine) || (m.city && st.S.mine)) && hud && !hud.hidden);
  mini.wrap.hidden = !show; if (!show || t - lastMini < 66) return; lastMini = t;
  const cv = mini.cv, dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth || 160;
  if (cv.width !== Math.round(W * dpr)) { cv.width = cv.height = Math.round(W * dpr); }
  const bt = m.belt, g = cv.getContext('2d'), s = bt ? 2.4 : 4.2, cx = st.me.x, cy = st.me.y; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = bt ? '#05070d' : m.under ? '#1d2126' : '#5f7f55'; g.fillRect(0, 0, W, W);
  const TL = bt ? 6 : TILE, b = bt ? beltOf(m, st.S.mine) : baseOf(m, st.S ? st.S.cal.season : 0), sx = (cx - W / 2 / s) * TL, sy = (cy - W / 2 / s) * TL, sw = (W / s) * TL;
  g.drawImage(b, sx, sy, sw, sw, 0, 0, W, W);
  if (bt) beltMarks(g, m, st.S.mine, s, W / 2 - cx * s, W / 2 - cy * s, t, false);
  const P = (x, y) => [W / 2 + (x - cx) * s, W / 2 + (y - cy) * s];
  // the camera's view, as a soft cone
  const yaw = st.W ? st.W.yaw : 0, a = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
  const gr = g.createRadialGradient(W / 2, W / 2, 2, W / 2, W / 2, W * 0.42); gr.addColorStop(0, 'rgba(255,250,220,.55)'); gr.addColorStop(1, 'rgba(255,250,220,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(W / 2, W / 2); g.arc(W / 2, W / 2, W * 0.42, a - 0.55, a + 0.55); g.closePath(); g.fill();
  if (m.city && st.S.mine && st.S.mine.spots) for (const sp of st.S.mine.spots) { if (sp.open) continue; const M = st.S.mine, sx = sp.i % M.w + 1.5, sy = Math.floor(sp.i / M.w) + 1.5; if (Math.abs(sx - cx) > 20 || Math.abs(sy - cy) > 20) continue; const [x, y] = P(sx, sy), gold = sp.kind === 'safe' || sp.kind === 'vault'; g.fillStyle = gold ? '#ffd36a' : '#bff8ff'; g.strokeStyle = 'rgba(30,22,14,.7)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, gold ? 3 : 2.2, 0, 7); g.fill(); g.stroke(); }   // treasure not yet searched, within 20 tiles
  for (const [id, n] of st.npcs || []) { const [x, y] = P(n.actor.x, n.actor.y); if (x < -4 || y < -4 || x > W + 4 || y > W + 4) continue; g.fillStyle = colourOf(id); g.strokeStyle = '#2b2118'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); g.stroke(); }
  const p = (t / 900) % 1; g.fillStyle = `rgba(232,72,58,${0.5 * (1 - p)})`; g.beginPath(); g.arc(W / 2, W / 2, 4 + p * 9, 0, 7); g.fill();
  g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, W / 2, 4.5, 0, 7); g.fill(); g.stroke();
  g.font = '700 10px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(30,22,14,.8)'; g.lineWidth = 3; g.strokeText('N', W / 2, 9); g.fillText('N', W / 2, 9);
  mini.name.textContent = m.name.split(' · ')[0];
}

// main.js calls this once: get() → { S, map, me, npcs, W }, ctx() → the story context, openWin/closeWin
// from ui.js, canOpen() → whether the game may open a window now, toast(text).
export function initMap(h) {
  hooks = h;
  mini = { wrap: $('minimap'), cv: $('miniCv'), name: $('miniName') };
  if (mini.wrap) mini.wrap.addEventListener('click', () => toggleMap());
  const btn = $('bMap'); if (btn) btn.addEventListener('click', () => toggleMap());
  requestAnimationFrame(drawMini);
}
