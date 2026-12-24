// Sato's Harvest: the Eden villa from the inside (2026-12-13, owner: "The inner decor should be matching the external. Glass wall
// vs glass wall and so on. The B1, B2, L2, L3 should be high end as a major futuristic villa"). Once the villa stands (flag home_5)
// its five floors drop the farmhouse's planks and rock for what the shell shows outside (futurehome.js villa_shell):
//   level 1 (house)       white alloy walls, the same glass band as outside (same height, same 2.4 m pane grid), full-height cedar
//                         piers as either side of the front door, a cedar feature wall behind the lounge, teal light lines, pale stone
//   level 2 (house_back)  the upper storey's tall glass from knee to ceiling, a glass balcony rail on an alloy lip, light oak
//   level 3 (villa_deck)  the glass sky room on its alloy frame at the back, the open roof deck in front behind a low glass rail
//   B1 (cellar)           a wine cellar: fluted charcoal stone, the vents seen outside as a cool louvre, an amber cove, dark slate
//   B2 (villa_b2)         plant room and spa: stone, alloy panel, a living wall under grow light, a rain wall by the spa pool
// The windows look out on Eden by day and on its night (stars, the colony's lit windows) after dark (world.setTime swaps them).
// The everyday furniture comes in villa versions built from shapes; pieces Sato chose or was given (aquarium, piano, trophy,
// telescope, pictures, village decor) stay as they are. Rules are untouched: same tiles and acts; only the drawing changes.
import * as THREE from 'three';
import { has, tex } from './art.js';

const FLOOR_STYLE = { house: 'living', house_back: 'suite', villa_deck: 'sky', cellar: 'cellar', villa_b2: 'spa', pallas_bay: 'bay' };
// The villa style of a map, or null: only the villa's floors, and only once the villa is built.
const STABLES = new Set(['barn', 'coop', 'fold', 'duckhouse']);   // rebuilt with the Eden estate (maps.js estateStables)
export const villaStyle = (mapId, flags = {}) => (flags.home_5 && FLOOR_STYLE[mapId]) || (flags.home_5 && flags.estate && STABLES.has(mapId) ? 'stable' : null);

const M = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.1, ...o })); return M.get(k); };
const lit = (c, i = 1.3) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
const clear = (op = 0.25, c = 0xd6eef6) => mat(c, { transparent: true, opacity: op, roughness: 0.05, metalness: 0.2, depthWrite: false });
// no environment map in this game, so metals stay low-metalness to read as bright alloy rather than dark pewter
const WHITE = () => mat(0xf2f3f1, { roughness: 0.28, metalness: 0.05 }), ALLOY = () => mat(0xe4e8eb, { roughness: 0.35, metalness: 0.15 });
const DARK = () => mat(0x262c32, { roughness: 0.35, metalness: 0.3 });
const OAK = () => mat(0xc8a27a, { roughness: 0.6 }), STONE = () => mat(0xe8e4dc, { roughness: 0.3, metalness: 0.05 });
const LINEN = () => mat(0xf5f1ea, { roughness: 0.95 }), FABRIC = () => mat(0xd8d4cc, { roughness: 0.95 }), SLATE_FAB = () => mat(0x4a5560, { roughness: 0.95 });
const TEAL = () => lit(0x3fd6c6, 1.4), WARM = () => lit(0xffd9a0, 1.2), LEAF = () => mat(0x3f7f45, { roughness: 0.8 }), LEAF2 = () => mat(0x5a9a52, { roughness: 0.8 });
const VENT = () => mat(0x152430, { metalness: 0.4, roughness: 0.15, emissive: 0x2a6a80, emissiveIntensity: 0.6 });   // the vent glass of the outside's B1/B2 slots
// a painted texture that repeats every `size` world units on a wbox (whose UVs are in world units)
function texMat(slot, c, size, o = {}) {
  const k = 'tex|' + slot + '|' + size + '|' + c + JSON.stringify(o); if (M.has(k)) return M.get(k);
  const t = tex(slot, { repeat: 1 }).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: t, color: c, ...o }); M.set(k, m); return m;
}
const texOr = (slot, c, size = 1, o = { roughness: 0.85 }) => (has('textures/' + slot) ? texMat(slot, 0xffffff, size, o) : mat(c, o));
const CEDAR = () => texOr('home_cedar_cladding', 0xa86f42, 1.2, { roughness: 0.75 });
const CLAD = () => texOr('home_alloy_panel', 0xeef1f3, 3, { roughness: 0.4, metalness: 0.12 });
function box(w, h, d, m, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = shadow && !m.transparent; o.receiveShadow = true; return o; }
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 18) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = !m.transparent; o.receiveShadow = true; return o; }
function ball(r, m, x, y, z, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
// a box whose UVs run in world units, so a texture keeps its size however long the wall
function wbox(w, h, d, m, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const j = f * 4 + i; uv.setXY(j, uv.getX(j) * dims[f][0], uv.getY(j) * dims[f][1]); }
  const o = new THREE.Mesh(g, m); o.position.set(x, y + h / 2, z); o.receiveShadow = true; return o;
}

// ---- painted canvases: floors, the view through the glass by day and by night, the pane grid, a calendar screen ----
const CT = new Map();
function canvasTex(key, size, draw, rx = 1, ry = 1) {
  if (typeof document === 'undefined') return null;
  const k = key + '|' + rx + '|' + ry; if (CT.has(k)) return CT.get(k);
  let base = CT.get(key);
  if (!base) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); base = new THREE.CanvasTexture(c); base.colorSpace = THREE.SRGBColorSpace; base.wrapS = base.wrapT = THREE.RepeatWrapping; base.anisotropy = 8; CT.set(key, base); }
  const t = base.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; CT.set(k, t); return t;
}
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
// big stone tiles (one tile a texture), with faint veins and a grout line
function stoneTiles(g, n, { base, vein, grout, seed }) {
  const r = rnd(seed); g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.025 * r()})`; g.fillRect(r() * n, r() * n, 2 + r() * 6, 2 + r() * 6); }
  g.strokeStyle = vein; g.lineWidth = 1.2; for (let v = 0; v < 5; v++) { g.globalAlpha = 0.25 + 0.3 * r(); g.beginPath(); let x = r() * n, y = r() * n; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.3) * n * 0.18; y += (r() - 0.5) * n * 0.12; g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1; g.strokeStyle = grout; g.lineWidth = 3; g.strokeRect(1.5, 1.5, n - 3, n - 3);
}
function oakPlanks(g, n) {
  const r = rnd(7), rows = 6, h = n / rows;
  for (let i = 0; i < rows; i++) {
    for (let x0 = -r() * n; x0 < n; ) { const len = n * (0.45 + r() * 0.5), l = 74 + r() * 10; g.fillStyle = `hsl(32, 40%, ${l}%)`; g.fillRect(x0, i * h, len, h);
      g.strokeStyle = 'rgba(120,80,40,0.12)'; for (let k = 0; k < 6; k++) { g.beginPath(); const y = i * h + r() * h; g.moveTo(x0, y); g.bezierCurveTo(x0 + len * 0.3, y + 3, x0 + len * 0.6, y - 3, x0 + len, y); g.stroke(); }
      g.fillStyle = 'rgba(90,60,30,0.4)'; g.fillRect(x0, i * h, 2, h); x0 += len; }
    g.fillStyle = 'rgba(90,60,30,0.35)'; g.fillRect(0, i * h, n, 2);
  }
}
// what the windows look onto: Eden's sky-line, the far terraces curving up, the farm's green below (`high`: the roof's view)
function viewPaint(g, n, high, night) {
  const sky = g.createLinearGradient(0, 0, 0, n);
  if (night) { sky.addColorStop(0, '#081226'); sky.addColorStop(high ? 0.75 : 0.55, '#1a2a48'); sky.addColorStop(1, '#141e2c'); }
  else { sky.addColorStop(0, '#9fd2f2'); sky.addColorStop(high ? 0.75 : 0.55, '#e4f4fb'); sky.addColorStop(1, '#f3f8ef'); }
  g.fillStyle = sky; g.fillRect(0, 0, n, n);
  const r = rnd(high ? 3 : 5), hz = n * (high ? 0.78 : 0.6);
  if (night) { for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.6})`; const s = r() < 0.15 ? 2 : 1; g.fillRect(r() * n, r() * hz * 0.9, s, s); }
    if (high) { g.strokeStyle = 'rgba(63,214,198,0.35)'; g.lineWidth = 3; g.beginPath(); g.ellipse(n / 2, hz + n * 0.9, n * 0.9, n * 0.95, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } }   // Eden's spine light, far overhead
  else { g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 6; i++) { const x = r() * n, y = n * (0.08 + r() * 0.3); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + k * 14 - 28, y + (k % 2) * 5, 22, 9, 0, 0, Math.PI * 2); g.fill(); } } }
  const ridge = (x, dy) => hz + dy - Math.sin((x / n) * Math.PI * 2 + dy) * n * 0.02 - (1 - Math.cos((x / n) * Math.PI * 2)) * n * 0.03;
  const cols = night ? ['#16241e', '#132019', '#0f1a14'] : ['#b9cfa8', '#9dbc84', '#7fa866'];
  [0, n * 0.06, n * 0.13].forEach((dy, i) => {   // the terraces, palest farthest; at night the colony's windows along them
    g.fillStyle = cols[i]; g.beginPath(); g.moveTo(0, n); g.lineTo(0, hz + dy); for (let x = 0; x <= n; x += 16) g.lineTo(x, ridge(x, dy)); g.lineTo(n, n); g.fill();
    if (night) for (let k = 0; k < 16; k++) { const x = r() * n; g.fillStyle = r() < 0.7 ? '#ffd27a' : '#bfe8ff'; g.fillRect(x, ridge(x, dy) + 4 + r() * 10, 2, 2); }
  });
}
// the outside's glass: a fine grid of panes (6 a side per 2.4 m tile), as thin white lines over the view
function paneGrid(g, n) { g.clearRect(0, 0, n, n); g.strokeStyle = 'rgba(238,242,244,0.9)'; g.lineWidth = 3; for (let i = 0; i <= 6; i++) { const p = Math.round(i * n / 6); g.beginPath(); g.moveTo(p, 0); g.lineTo(p, n); g.moveTo(0, p); g.lineTo(n, p); g.stroke(); } }
function calendarPaint(g, n) {
  g.fillStyle = '#0f1c26'; g.fillRect(0, 0, n, n); g.fillStyle = '#3fd6c6'; g.fillRect(n * 0.06, n * 0.07, n * 0.5, n * 0.08);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { g.fillStyle = (r * 7 + c) % 9 === 4 ? '#ffd27a' : 'rgba(170,220,235,0.55)'; g.fillRect(n * (0.06 + c * 0.128), n * (0.25 + r * 0.17), n * 0.1, n * 0.12); }
}
const STONES = { living: { base: '#e2ddd3', vein: '#bfb7a8', grout: '#c6bfb2', seed: 11, gloss: 0.45 }, spa: { base: '#dadedc', vein: '#b1bbba', grout: '#bcc4c3', seed: 23, gloss: 0.4 },
  stable: { base: '#cfd3d0', vein: '#bcc2bf', grout: '#a9b0ad', seed: 67, gloss: 0.6 },
  bay: { base: '#aab2b8', vein: '#98a1a8', grout: '#7d868d', seed: 53, gloss: 0.5 },
  cellar: { base: '#33373b', vein: '#4a5056', grout: '#202326', seed: 31, gloss: 0.32 }, sky: { base: '#dfe3e6', vein: '#c9d0d5', grout: '#aeb7be', seed: 41, gloss: 0.4 } };
function floorMat(kind, W, H) {
  const k = 'floor|' + kind + '|' + W + '|' + H; if (M.has(k)) return M.get(k);
  let m;
  if (kind === 'oak') m = new THREE.MeshStandardMaterial({ map: canvasTex('oak', 512, oakPlanks, W / 2, H / 2), roughness: 0.55 });
  else { const P = STONES[kind]; m = new THREE.MeshStandardMaterial({ map: canvasTex('stone_' + kind, 512, (g, n) => stoneTiles(g, n, P), W / 2, H / 2), roughness: P.gloss, metalness: kind === 'cellar' ? 0.15 : 0.05 }); }
  M.set(k, m); return m;
}
function floorPlane(R, kind, x0, z0, w, d, y = 0.004) { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat(kind, w, d)); f.rotation.x = -Math.PI / 2; f.position.set(x0 + w / 2, y, z0 + d / 2); f.receiveShadow = true; R.add(f); }

// ---- the room's shell: floor, back and side walls in bands, light lines, lamps ----
// One window's view: its own material (a painting every ~4 m, never stretched), with the night painting kept beside it.
function viewFor(o, len) {
  const rx = Math.max(1, Math.round(len / 4)), day = canvasTex(o.high ? 'view_high' : 'view', 512, (g, n) => viewPaint(g, n, o.high, false), rx, 1);
  const night = canvasTex(o.high ? 'view_high_n' : 'view_n', 512, (g, n) => viewPaint(g, n, o.high, true), rx, 1);
  const k = 'view|' + o.high + '|' + rx; let m = M.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: day, emissiveIntensity: 1, roughness: 0.15 }); M.set(k, m); }   // lit by nothing but itself
  if (!o.views.some((v) => v.m === m)) o.views.push({ m, day, night });
  return m;
}
// A wall run `len` long along x from 0, its bands [y0, y1, kind] from the floor up, room side towards +z. kind: a material, 'glass'
// (the view behind the outside's pane grid, alloy mullions every 2.4 m), or 'flutes' (ribbed charcoal stone).
function wallRun(len, bands, o) {
  const g = new THREE.Group();
  for (const [y0, y1, kind] of bands) {
    const h = y1 - y0;
    if (kind === 'glass') {
      const n = Math.max(1, Math.round(len / 2.4)), seg = len / n;
      g.add(box(len, h, 0.06, viewFor(o, len), len / 2, y0, -0.02, false));
      const grid = canvasTex('panegrid', 256, paneGrid, len / 2.4, h / 2.4);
      if (grid) { const gk = 'grid|' + len + '|' + h; if (!M.has(gk)) M.set(gk, new THREE.MeshStandardMaterial({ map: grid, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.1 })); g.add(box(len, h, 0.02, M.get(gk), len / 2, y0, 0.03, false)); }
      for (let i = 0; i <= n; i++) g.add(box(0.07, h, 0.12, ALLOY(), i * seg, y0, 0.02));
      g.add(box(len, 0.06, 0.16, ALLOY(), len / 2, y0 - 0.03, 0.03), box(len, 0.05, 0.14, ALLOY(), len / 2, y1 - 0.02, 0.02));
    } else if (kind === 'flutes') {
      g.add(wbox(len, h, 0.2, o.stone, len / 2, y0, -0.1));
      for (let x = 0.12; x < len - 0.06; x += 0.24) g.add(box(0.12, h, 0.06, o.stone2, x, y0, 0.03, false));
    } else g.add(wbox(len, h, 0.2, kind, len / 2, y0, -0.1));
  }
  return g;
}
// lay one run along the back wall and one down each side, decorated faces into the room; posts close the back corners
function threeWalls(R, W, bands, o, sideLen) {
  R.add(wallRun(W, bands, o));
  const west = wallRun(sideLen, bands, o); west.rotation.y = Math.PI / 2; west.position.set(0, 0, sideLen); R.add(west);
  const east = wallRun(sideLen, bands, o); east.rotation.y = -Math.PI / 2; east.position.set(W, 0, 0); R.add(east);
  const top = bands[bands.length - 1][1]; R.add(box(0.2, top, 0.2, ALLOY(), -0.1, 0, -0.1), box(0.2, top, 0.2, ALLOY(), W + 0.1, 0, -0.1));
}
// a lit line round the three walls at height y (sides `sideLen` long)
function lightLine(R, W, sideLen, y, m, t = 0.05) { R.add(box(W, t, 0.05, m, W / 2, y, 0.04, false), box(0.05, t, sideLen, m, 0.04, y, sideLen / 2, false), box(0.05, t, sideLen, m, W - 0.04, y, sideLen / 2, false)); }
// the outside's low glass rail: clear panes, an alloy handrail and slim posts, a faint teal line at its foot
function rail(R, len, h, x, z, along = 'x') {
  const g = new THREE.Group();
  g.add(box(len, h, 0.04, clear(0.3), 0, 0, 0, false), box(len, 0.035, 0.06, ALLOY(), 0, h, 0), box(len, 0.012, 0.02, lit(0x3fd6c6, 0.5), 0, 0.02, 0.03, false));
  const n = Math.max(1, Math.round(len / 3)); for (let i = 0; i <= n; i++) g.add(box(0.03, h, 0.04, ALLOY(), -len / 2 + i * len / n, 0, 0));
  g.position.set(x, 0, z); if (along !== 'x') g.rotation.y = Math.PI / 2; R.add(g);
}
// a big painted backdrop beyond an open side (the deck), so the sky shows over the rail
function backdrop(R, o, w, x, z, rotY) { const g = new THREE.Group(); g.add(box(w, 7, 0.05, viewFor(o, w), 0, -1, 0, false)); g.position.set(x, 0, z); g.rotation.y = rotY; R.add(g); }

const HH = 2.9;   // a room's walls, as world.js builds them
export function villaShell(style, W, H, world) {
  const R = new THREE.Group(), o = { views: [], high: false }, lamps = [], flags = (world && world.flags) || {};
  if (style === 'living') {                                // as the outside: white alloy, the glass band at the same height, cedar piers
    floorPlane(R, 'living', 0, 0, W, H);
    threeWalls(R, W, [[0, 1.15, CLAD()], [1.15, 2.25, 'glass'], [2.25, HH, CLAD()]], o, H);
    const n = Math.max(1, Math.round(W / 2.4)), seg = W / n, cedar = CEDAR();
    const feat = [16, 22.05];                              // the lounge's cedar wall behind the screen and the fire
    for (let i = 1; i < n; i += 2) { const x = i * seg; if (x > 9.3) break; R.add(wbox(0.9, HH, 0.08, cedar, x, 0, 0.13)); }   // cedar piers on mullion lines along the kitchen wall, as by the front door
    { const fw = feat[1] - feat[0], fx = feat[0] + fw / 2; R.add(wbox(fw, HH, 0.08, cedar, fx, 0, 0.13), box(fw, 0.03, 0.04, TEAL(), fx, HH - 0.08, 0.19, false), box(fw, 0.02, 0.06, WARM(), fx, 0.02, 0.2, false)); }
    floorPlane(R, 'oak', 15.5, 0.2, W - 15.7, 6.3, 0.007); floorPlane(R, 'oak', 0.2, 7.5, 5.3, H - 7.7, 0.007);   // oak underfoot in the lounge and the garden bedroom
    for (const x of [10.6, 13.4]) R.add(box(0.03, 0.012, H - 1.4, TEAL(), x, 0.01, H / 2 + 0.5, false));   // two lines of light lead from the front door to the lift
    R.add(box(3.4, 0.02, 0.5, DARK(), 12, 0.004, H - 0.3, false), box(3.0, 0.022, 0.03, WARM(), 12, 0.006, H - 0.56, false));   // the threshold at the front door
    lightLine(R, W, H, HH - 0.06, TEAL()); lightLine(R, W, H, 0.02, lit(0xfff1d6, 0.9), 0.03);
    for (let x = 3; x < W; x += 6) lamps.push([x, 2.7, H * 0.4, 0xffffff, 3]);
  } else if (style === 'suite') {                          // the upper storey's tall windows, knee to ceiling, between alloy mullions
    floorPlane(R, 'oak', 0, 0, W, H); floorPlane(R, 'spa', 0.15, 0.15, 8.85, 3.0, 0.007);   // pale stone under the bathroom
    R.add(box(8.85, 0.012, 0.03, WARM(), 4.6, 0.01, 3.17, false));
    threeWalls(R, W, [[0, 0.5, CLAD()], [0.5, 2.35, 'glass'], [2.35, HH, CLAD()]], o, H);
    const sheer = mat(0xfbf8f2, { roughness: 1, transparent: true, opacity: 0.85 });
    for (const z of [0.4, H - 0.4]) for (const x of [0.14, W - 0.14]) R.add(box(0.06, 2.3, 0.5, sheer, x, 0.5, z));   // sheer curtains gathered at the corners
    R.add(box(0.5, 2.3, 0.06, sheer, W - 0.6, 0.5, 0.14), box(0.5, 2.3, 0.06, sheer, 0.6, 0.5, 0.14));
    lightLine(R, W, H, HH - 0.06, TEAL());
    rail(R, W + 0.3, 0.7, W / 2, H + 0.25); R.add(box(W + 0.5, 0.22, 0.6, ALLOY(), W / 2, -0.22, H + 0.25));   // the balcony: glass rail on the alloy lip seen outside
    lamps.push([W * 0.2, 2.6, H * 0.35, 0xfff0dc, 3], [W * 0.5, 2.6, H * 0.5, 0xfff0dc, 2.5], [W * 0.8, 2.6, H * 0.35, 0xfff0dc, 3]);
  } else if (style === 'sky') {                            // the sky room (glass box at the back, as on the roof) and the open deck before it
    const RZ = Math.min(5, H - 2); o.high = true;
    floorPlane(R, 'sky', 0, 0, W, H); floorPlane(R, 'oak', 0, 0, W, RZ, 0.007); floorPlane(R, 'oak', 0.3, RZ + 0.6, 6.6, H - RZ - 0.9, 0.006);   // teak round the plunge pool
    threeWalls(R, W, [[0, 0.12, ALLOY()], [0.12, 2.3, 'glass'], [2.3, 2.48, ALLOY()]], o, RZ);
    R.add(box(W + 0.24, 0.05, 0.05, TEAL(), W / 2, 2.48, 0.02, false), box(0.05, 0.05, RZ, TEAL(), 0.02, 2.48, RZ / 2, false), box(0.05, 0.05, RZ, TEAL(), W - 0.02, 2.48, RZ / 2, false));
    for (const x of [0, W]) R.add(box(0.14, 2.48, 0.14, ALLOY(), x, 0, RZ));   // the frame's front posts, at the sides only
    R.add(box(W + 0.2, 0.12, 0.2, ALLOY(), W / 2, 2.36, RZ), box(W, 0.02, 0.05, TEAL(), W / 2, 2.34, RZ, false));   // the fascia over the room's open front
    for (const x of [0, W]) rail(R, H - RZ, 0.8, x, (RZ + H) / 2, 'z');   // the deck's glass rail down both sides
    rail(R, W + 0.3, 0.8, W / 2, H + 0.25);
    backdrop(R, o, H + 8, -3.5, H / 2 + 2, Math.PI / 2); backdrop(R, o, H + 8, W + 3.5, H / 2 + 2, -Math.PI / 2);   // sky beyond the open sides
    lamps.push([W * 0.25, 2.3, RZ / 2, 0xffffff, 2.2], [W * 0.75, 2.3, RZ / 2, 0xffffff, 2.2], [W / 2, 2.0, (RZ + H) / 2, 0xfff0dc, 1.5]);
  } else if (style === 'cellar') {                         // the wine cellar: fluted charcoal stone, the vents as a cool louvre, an amber cove
    floorPlane(R, 'cellar', 0, 0, W, H);
    threeWalls(R, W, [[0, 0.25, DARK()], [0.25, 2.3, 'flutes'], [2.3, HH, texOr('home_alloy_panel', 0x5c6369, 3, { color: 0x6a7076, roughness: 0.45, metalness: 0.2 })]], { ...o, stone: mat(0x30353a, { roughness: 0.55, metalness: 0.1 }), stone2: mat(0x3a4045, { roughness: 0.5 }) }, H);
    R.add(box(W, 0.04, 0.12, lit(0xffb35c, 0.8), W / 2, 2.28, 0.08, false));   // the amber cove under the top band
    const louvre = (x0, x1) => { const len = x1 - x0, cx = (x0 + x1) / 2; R.add(box(len, 0.26, 0.01, VENT(), cx, 2.0, 0.07, false)); for (let i = 0; i < 4; i++) R.add(box(len, 0.015, 0.05, DARK(), cx, 2.02 + i * 0.07, 0.1)); };
    louvre(0.3, 9.6);                                      // the vents seen outside, as a lit louvre high on the back wall over the casks
    for (const x of [5.5, 15.4]) for (const z of [0.12]) R.add(box(0.5, HH, 0.24, mat(0x3a4045, { roughness: 0.5 }), x, 0, z));   // stone piers
    for (const [x0, x1, z] of [[15.6, 23.6, 4.9], [3.6, 7.4, 4.5]]) R.add(box(x1 - x0, 0.012, 0.03, lit(0xffb35c, 1.0), (x0 + x1) / 2, 0.01, z + 1.6, false));
    if (flags.cellar_racks) R.add(box(0.04, 0.02, 7.2, lit(0xffb35c, 1.2), 1.05, 0.02, 5.5, false));   // a grazing light under each side row of casks
    lamps.push([W * 0.2, 2.7, 1.5, 0xffb060, 3], [W * 0.5, 2.7, 4, 0xffb060, 2.5], [W * 0.8, 2.7, 1.5, 0xffb060, 3], [W * 0.75, 2.5, 7.5, 0xffb060, 2]);
  } else if (style === 'stable') {                         // the estate's animal houses: sealed pale floor, deep straw in the pen, white walls with a glass band, cedar above
    floorPlane(R, 'stable', 0, 0, W, H);
    const pen = world && world.map && world.map.pen;
    if (pen) { const pw = pen[2] - pen[0] + 1, ph = pen[3] - pen[1] + 1, st = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.1, ph - 0.1), mat(0xd9bf73, { roughness: 1 })); st.rotation.x = -Math.PI / 2; st.position.set(pen[0] + pw / 2, 0.012, pen[1] + ph / 2); st.receiveShadow = true; R.add(st);
      const r = rnd(pw * 97 + ph), wisp = mat(0xc4a653, { roughness: 1 }); for (let i = 0; i < pw * ph * 2; i++) { const b = box(0.34, 0.012, 0.03, wisp, pen[0] + 0.2 + r() * (pw - 0.4), 0.016, pen[1] + 0.2 + r() * (ph - 0.4), false); b.rotation.y = r() * 3.14; R.add(b); } }
    threeWalls(R, W, [[0, 1.2, CLAD()], [1.2, 2.0, 'glass'], [2.0, HH, CEDAR()]], o, H);
    lightLine(R, W, H, 1.16, WARM(), 0.03); lightLine(R, W, H, 0.02, TEAL(), 0.03);
    lamps.push([W * 0.3, 2.7, H * 0.4, 0xfff0dc, 3], [W * 0.75, 2.7, H * 0.4, 0xfff0dc, 3], [W / 2, 2.5, H * 0.8, 0xffffff, 1.8]);
  } else if (style === 'bay') {                            // the Pallas hangar on the estate: sealed grey floor, white alloy walls, hazard and teal light
    floorPlane(R, 'bay', 0, 0, W, H);
    threeWalls(R, W, [[0, 0.5, mat(0x3a424a, { roughness: 0.5, metalness: 0.3 })], [0.5, 0.58, lit(0xffc23a, 0.9)], [0.58, HH, CLAD()]], o, H);
    for (let x = 1.5; x < W; x += 3) R.add(box(0.16, HH, 0.16, ALLOY(), x, 0, 0.2));   // ribs up the back wall
    R.add(box(W - 2, 0.04, 0.08, lit(0xf2fbff, 1.3), W / 2, HH - 0.12, 0.3, false));   // a strip light along the head of the back wall
    lightLine(R, W, H, 0.02, TEAL(), 0.03);
    lamps.push([W * 0.25, 2.8, H * 0.4, 0xffffff, 3.2], [W * 0.75, 2.8, H * 0.4, 0xffffff, 3.2], [W / 2, 2.6, H * 0.75, 0xfff0dc, 2.2]);
  } else if (style === 'spa') {                            // plant room and spa: stone, alloy panel, a living wall, a rain wall by the pool
    floorPlane(R, 'spa', 0, 0, W, H);
    threeWalls(R, W, [[0, 0.9, STONE()], [0.9, 0.98, lit(0x3fd6c6, 0.8)], [0.98, 2.25, CLAD()], [2.25, HH, mat(0xe4e7e5, { roughness: 0.85 })]], o, H);
    R.add(box(8.6, 0.18, 0.25, VENT(), 4.7, 2.6, 0.13, false), box(8.7, 0.06, 0.3, ALLOY(), 4.7, 2.78, 0.15));   // the vent duct rising to the slots outside
    const lw = H - 1.2;                                     // the living wall (west) in a dark frame, with its grow light and downlights
    R.add(box(0.06, 2.3, lw + 0.12, DARK(), 0.03, 0.45, H / 2), wbox(0.1, 2.2, lw, texOr('home_roof_planter', 0x4f8a3a, 1.2), 0.08, 0.5, H / 2));
    R.add(box(0.12, 0.05, lw, lit(0xff8ad8, 0.8), 0.1, 2.8, H / 2, false)); for (const z of [H / 2 - lw / 3, H / 2, H / 2 + lw / 3]) R.add(cyl(0.07, 0.07, 0.01, lit(0xfff1d6, 1.0), 0.3, 2.85, z));
    const rz = Math.min(4.0, H - 2);                        // the rain wall on the east wall beside the pool, a stone ledge before it
    R.add(box(0.05, 1.7, 2.2, lit(0x7fe7f0, 0.55), W - 0.03, 1.0, rz, false), box(0.3, 0.08, 2.4, STONE(), W - 0.15, 0.55, rz), box(0.02, 0.02, 2.4, lit(0x3fd6c6, 1.2), W - 0.31, 0.6, rz, false));
    for (let i = 0; i < 9; i++) R.add(box(0.02, 1.65, 0.025, mat(0xffffff, { transparent: true, opacity: 0.35 }), W - 0.07, 1.02, rz - 0.88 + i * 0.22, false));
    lightLine(R, W, H, HH - 0.06, lit(0xe8fbff, 1.1), 0.04);
    floorPlane(R, 'oak', 13.4, 2.6, 8.4, 3.0, 0.006);   // a teak surround to the lap pool
    lamps.push([W * 0.2, 2.5, H * 0.4, 0xffffff, 3], [W * 0.55, 2.5, H * 0.45, 0xffffff, 2.5], [W - 1.2, 2.4, rz, 0x8ff0e8, 2], [1.0, 2.2, H / 2, 0xff9ade, 0.8]);
  }
  for (const [x, y, z, c, i] of lamps) { const L = new THREE.PointLight(c, i, 9, 1.6); L.position.set(x, y, z); R.add(L); }
  if (style !== 'sky') { const m2 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6), mat(style === 'cellar' ? 0x15181b : 0x3a434b, { roughness: 0.9 })); m2.rotation.x = -Math.PI / 2; m2.userData.exitMat = true; R.add(m2); }
  R.userData.views = o.views;
  return R;
}

// ---- the villa's furniture: front to +z, centred on the footprint (world.js places the holder at its middle) ----
function plant(g, x, z, s = 1, tall = 1.3) {                 // a white planter with a sheaf of long leaves
  g.add(cyl(0.2 * s, 0.17 * s, 0.42 * s, WHITE(), x, 0, z));
  const r = rnd(Math.round(x * 97 + z * 13 + s * 7));
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), lean = 0.2 + r() * 0.35, h = tall * s * (0.6 + r() * 0.4); const l = ball(0.5, i % 2 ? LEAF() : LEAF2(), x + Math.cos(a) * 0.08 * s, 0.42 * s + h * 0.5, z + Math.sin(a) * 0.08 * s, 0.09 * s, h, 0.22 * s); l.rotation.set(Math.sin(a) * lean, a, Math.cos(a) * lean); g.add(l); }
}
function shellChair(g, x, z, face = 1) {                     // a white shell chair on thin alloy legs; face 1 = towards +z
  const legs = ALLOY(); for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) g.add(box(0.03, 0.42, 0.03, legs, x + dx, 0, z + dz));
  g.add(box(0.46, 0.06, 0.44, WHITE(), x, 0.42, z), box(0.46, 0.42, 0.05, WHITE(), x, 0.47, z - face * 0.21), box(0.38, 0.04, 0.34, SLATE_FAB(), x, 0.48, z + face * 0.02));
}
function pendant(g, x, y, z) { g.add(box(0.01, 2.9 - y, 0.01, DARK(), x, y, z, false), cyl(0.06, 0.06, 0.18, lit(0xffd9a0, 1.4), x, y - 0.18, z)); }
const BOOKS = [0x3d5a73, 0xb5543c, 0xd9c7a3, 0x6b8f71, 0x2b2f36, 0xc9a24a, 0x8a6f9e];
// ---- the villa's own pieces (2026-12-19): the lift car, the stair, screens, and what each floor is for. Built in map axes
// (x east, z south) on a footprint of w by d tiles, centred; a piece against a wall says which way it faces.
const FLOOR_KEY = { living: '1', suite: '2', sky: '3', cellar: 'B1', spa: 'B2' };
function liftSign(g, n, here) {                               // the indicator over the lift door: every floor, this one lit
  g.fillStyle = '#10161b'; g.fillRect(0, 0, n, n); const keys = ['B2', 'B1', '1', '2', '3']; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${n * 0.42}px sans-serif`;
  keys.forEach((k, i) => { const x = (i + 0.5) * n / 5, on = k === here; if (on) { g.fillStyle = '#3fd6c6'; g.fillRect(x - n * 0.09, n * 0.2, n * 0.18, n * 0.6); } g.save(); g.translate(x, n / 2); g.scale(0.36, 1); g.fillStyle = on ? '#06201d' : '#6f8088'; g.fillText(k, 0, 2); g.restore(); });
}
const WATER = () => mat(0x7fe7f0, { emissive: 0x3fd6d6, emissiveIntensity: 0.85, transparent: true, opacity: 0.86, roughness: 0.05 });
const POOLBED = () => mat(0x2a8a9a, { roughness: 0.2 });
const AMBER = () => lit(0xffb35c, 1.1);
function stool(g, x, z, seat = 0x3a434b) { g.add(cyl(0.025, 0.13, 0.64, ALLOY(), x, 0, z, 10), cyl(0.17, 0.15, 0.06, mat(seat, { roughness: 0.8 }), x, 0.64, z, 16)); }
function bottle(g, x, y, z, c = 0x2f4a3a, lying = false) { const b = cyl(0.035, 0.035, 0.2, mat(c, { roughness: 0.15, metalness: 0.2 }), 0, 0, 0, 8), n = cyl(0.014, 0.02, 0.09, mat(c, { roughness: 0.15 }), 0, 0.2, 0, 6); const q = new THREE.Group(); q.add(b, n); if (lying) q.rotation.x = Math.PI / 2; q.position.set(x, y, z); g.add(q); }
function olive(g, x, z, h = 2.2) {                            // a small olive tree: a leaning trunk and a soft grey-green crown
  const t = cyl(0.045, 0.08, h * 0.55, mat(0x7a6a55, { roughness: 0.9 }), x, 0, z, 8); t.rotation.z = 0.08; g.add(t);
  const G1 = mat(0x7f9a6a, { roughness: 0.9 }), G2 = mat(0x93ab7b, { roughness: 0.9 });
  for (const [dx, dy, dz, r] of [[0, 0.72, 0, 0.42], [0.3, 0.62, 0.1, 0.3], [-0.28, 0.66, -0.08, 0.32], [0.05, 0.9, -0.12, 0.3], [-0.05, 0.6, 0.26, 0.28]]) g.add(ball(r, (dx > 0 ? G1 : G2), x + dx, h * dy + 0.2, z + dz, 1.1, 0.8, 1.05));
}
const EXTRA = {
  // ---- the villa's working rooms (2026-12-20): music corner, closet, dance studio, gym, arcade ----
  grand_piano(g, o, style, w, d) {                           // a black grand, lid up, keys to the west so the player faces the room; a stool
    const K = mat(0x0d0e10, { roughness: 0.12, metalness: 0.3 }), G = mat(0xc9a24a, { roughness: 0.3, metalness: 0.7 });
    const body = new THREE.Shape(); body.moveTo(-1.1, -0.72); body.lineTo(-1.1, 0.72); body.lineTo(0.2, 0.72); body.bezierCurveTo(0.9, 0.72, 0.8, 0.1, 1.25, 0.0); body.lineTo(1.25, -0.72); body.closePath();
    const ex = (h, y, m, sc = 1) => { const q = new THREE.Mesh(new THREE.ExtrudeGeometry(body, { depth: h, bevelEnabled: false }), m); q.rotation.x = -Math.PI / 2; q.scale.set(sc, sc, 1); q.position.y = y; q.castShadow = true; return q; };
    g.add(ex(0.3, 0.62, K), ex(0.02, 0.9, mat(0x8a6a2a, { roughness: 0.4, metalness: 0.6 }), 0.94));
    const lid = ex(0.03, 0, K); lid.position.set(0, 0.94, 0.72); lid.rotation.x = -Math.PI / 2 - 0.62; const lg = new THREE.Group(); lg.add(lid); g.add(lg);
    g.add(box(0.03, 0.62, 0.03, G, 0.5, 0.92, -0.2));
    for (const [x, z] of [[-0.95, -0.6], [-0.95, 0.6], [1.05, -0.3]]) g.add(cyl(0.05, 0.035, 0.62, K, x, 0, z, 10), cyl(0.045, 0.045, 0.04, G, x, 0, z, 10));
    g.add(box(0.3, 0.06, 1.34, K, -1.22, 0.6, 0), box(0.2, 0.02, 1.26, mat(0xf4f1ea, { roughness: 0.3 }), -1.24, 0.66, 0, false));
    for (let i = 0; i < 17; i++) if (![2, 6, 9, 13, 16].includes(i)) g.add(box(0.11, 0.025, 0.04, K, -1.19, 0.675, -0.6 + i * 0.075, false));
    g.add(box(0.03, 0.26, 0.6, K, -1.02, 0.94, 0), box(0.5, 0.05, 0.32, mat(0x3a2a22, { roughness: 0.5 }), -1.75, 0.44, 0), box(0.42, 0.44, 0.26, K, -1.75, 0, 0));
    g.add(cyl(0.02, 0.02, 0.2, G, -0.9, 0.1, 0.1, 6), cyl(0.02, 0.02, 0.2, G, -0.9, 0.1, -0.1, 6));
  },
  closet_island(g, o, style, w) {                            // the dressing room's island: drawers under a glass top, a tray of small things
    const L = w * 0.9; g.add(box(L, 0.84, 0.7, WHITE(), 0, 0.06, 0), box(L - 0.06, 0.06, 0.64, DARK(), 0, 0, 0), box(L + 0.04, 0.03, 0.74, clear(0.35), 0, 0.9, 0, false), box(L - 0.2, 0.012, 0.03, WARM(), 0, 0.89, 0.34, false));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) g.add(box(L / 3 - 0.06, 0.22, 0.02, OAK(), -L / 3 + i * L / 3, 0.12 + r * 0.26, 0.35), box(0.14, 0.015, 0.02, ALLOY(), -L / 3 + i * L / 3, 0.3 + r * 0.26, 0.37));
    g.add(box(0.3, 0.02, 0.2, mat(0x2a2f36, { roughness: 0.8 }), -0.4, 0.93, 0), ball(0.04, mat(0xc9a24a, { metalness: 0.8, roughness: 0.3 }), -0.45, 0.95, 0), ball(0.035, mat(0xd04858, { roughness: 0.4 }), -0.33, 0.95, 0.04), box(0.22, 0.05, 0.16, mat(0x8fb4d8, { roughness: 0.9 }), 0.4, 0.93, 0));
  },
  shoe_rack(g, o, style, w, d) {                             // open shelves of boots and shoes along the west wall
    const L = d * 0.92; for (let r = 0; r < 4; r++) { g.add(box(0.36, 0.03, L, OAK(), -0.28, 0.1 + r * 0.34, 0)); for (let i = 0; i < Math.round(L / 0.3); i++) { const c = [0x7a4a2a, 0x2a2f36, 0xd04858, 0xe8e2d6, 0x3f6fa8, 0x8a6a3a][(i * 3 + r * 5) % 6]; g.add(box(0.26, r === 0 ? 0.24 : 0.1, 0.1, mat(c, { roughness: 0.7 }), -0.28, 0.13 + r * 0.34, -L / 2 + 0.16 + i * 0.3)); } }
    for (const sz of [-1, 1]) g.add(box(0.36, 1.2, 0.03, WHITE(), -0.28, 0, sz * L / 2));
  },
  mirror_wall(g, o, style, w) {                              // the studio's wall of mirrors with a light bar over it
    const L = w * 0.98, M = mat(0xcfe3ee, { roughness: 0.08, metalness: 0.25, emissive: 0x6f8fa3, emissiveIntensity: 0.35 }); g.add(box(L, 2.1, 0.05, DARK(), 0, 0.05, -0.44), box(L - 0.08, 2.0, 0.02, M, 0, 0.1, -0.41, false), box(L, 0.04, 0.06, lit(0xfff4e0, 1.5), 0, 2.2, -0.4, false));
    for (let i = 1; i < w; i++) g.add(box(0.02, 2.0, 0.025, DARK(), -L / 2 + i * L / w, 0.1, -0.405, false));
  },
  dance_deck(g) {                                            // the music: a slim speaker tower with a lit ring and a small deck on top
    g.add(box(0.44, 1.2, 0.36, DARK(), 0, 0, -0.2)); for (const y of [0.3, 0.75]) { const r = cyl(0.14, 0.14, 0.02, lit(0xff7ab8, 1.3), 0, 0, 0, 20); r.rotation.x = Math.PI / 2; r.position.set(0, y, -0.01); g.add(r); const c = cyl(0.11, 0.11, 0.03, mat(0x15181b, { roughness: 0.6 }), 0, 0, 0, 20); c.rotation.x = Math.PI / 2; c.position.set(0, y, 0); g.add(c); }
    g.add(box(0.4, 0.04, 0.3, ALLOY(), 0, 1.2, -0.2), box(0.2, 0.01, 0.12, lit(0x7fe9ff, 1.2), 0, 1.245, -0.2, false));
  },
  dance_floor(g, o, style, w, d) {                           // a sprung maple floor: pale boards with a dark border, flush with the deck
    const B = mat(0xe2c28e, { roughness: 0.35 }); g.add(box(w - 0.1, 0.03, d - 0.1, mat(0x4a3526, { roughness: 0.5 }), 0, 0, 0, false), box(w - 0.3, 0.035, d - 0.3, B, 0, 0, 0, false));
    for (let i = 1; i < w * 2; i++) g.add(box(0.012, 0.038, d - 0.3, mat(0xc9a870, { roughness: 0.5 }), -w / 2 + 0.15 + i * (w - 0.3) / (w * 2), 0, 0, false));
  },
  ballet_barre(g, o, style, w, d) {                          // a double barre down the west wall
    const L = d * 0.94; for (const y of [0.85, 1.1]) { const r = cyl(0.03, 0.03, L, OAK(), 0, 0, 0, 10); r.rotation.x = Math.PI / 2; r.position.set(-0.2, y, 0); g.add(r); }
    for (let i = 0; i <= 3; i++) g.add(box(0.04, 1.14, 0.04, ALLOY(), -0.2, 0, -L / 2 + 0.1 + i * (L - 0.2) / 3), box(0.26, 0.03, 0.03, ALLOY(), -0.33, 0.97, -L / 2 + 0.1 + i * (L - 0.2) / 3));
  },
  gym_floor(g, o, style, w, d) {                             // black rubber tiles with a teal edge line
    g.add(box(w - 0.1, 0.02, d - 0.1, mat(0x23272c, { roughness: 0.95 }), 0, 0, 0, false)); for (const sz of [-1, 1]) g.add(box(w - 0.2, 0.026, 0.04, TEAL(), 0, 0, sz * (d / 2 - 0.12), false));
    for (let i = 1; i < w; i++) g.add(box(0.012, 0.026, d - 0.2, mat(0x30353b, { roughness: 0.9 }), -w / 2 + i, 0, 0, false));
  },
  gym_board(g, o, style, w, d) {                             // the training board on the west wall: a dark panel with lit bars
    const L = d * 0.9; g.add(box(0.05, 1.1, L, DARK(), -0.42, 0.7, 0)); for (let i = 0; i < 5; i++) g.add(box(0.02, 0.1 + ((i * 7) % 5) * 0.15, 0.14, lit(i % 2 ? 0x7ff0a0 : 0x7fe9ff, 1.2), -0.39, 0.85, -L / 2 + 0.25 + i * (L - 0.5) / 4, false));
    g.add(box(0.02, 0.06, L - 0.3, lit(0xffffff, 0.9), -0.39, 1.62, 0, false));
  },
  punch_bag(g) {                                             // a heavy bag on a floor stand
    g.add(cyl(0.34, 0.4, 0.08, DARK(), 0, 0, 0, 18), box(0.06, 2.0, 0.06, ALLOY(), 0, 0, -0.3), box(0.06, 0.06, 0.36, ALLOY(), 0, 1.98, -0.14), box(0.012, 0.3, 0.012, DARK(), 0, 1.68, 0, false), cyl(0.2, 0.18, 0.95, mat(0xb8402e, { roughness: 0.6 }), 0, 0.72, 0, 16), cyl(0.205, 0.205, 0.06, DARK(), 0, 1.3, 0, 16));
  },
  arcade_floor(g, o, style, w, d) {                          // a dark carpet with scattered bright shapes
    g.add(box(w - 0.1, 0.02, d - 0.1, mat(0x1d1a33, { roughness: 1 }), 0, 0, 0, false)); const r = rnd(w * 31 + d);
    for (let i = 0; i < w * d * 1.5; i++) { const q = box(0.16, 0.026, 0.05, mat([0xff7ab8, 0x38d6c6, 0xf2b84b, 0x8a7bff][i % 4], { roughness: 0.9 }), -w / 2 + 0.3 + r() * (w - 0.6), 0, -d / 2 + 0.3 + r() * (d - 0.6), false); q.rotation.y = r() * 3.14; g.add(q); }
  },
  neon_sign(g) {                                             // ARCADE, in light, on the back wall
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#14121f'; x.fillRect(0, 0, 256, 96); x.font = 'bold 54px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#ff7ab8'; x.shadowBlur = 18; x.fillStyle = '#ffd0e6'; x.fillText('ARCADE', 128, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.36), new THREE.MeshBasicMaterial({ map: t })); m.position.set(0, 1.9, -0.42); g.add(m, box(1.0, 0.4, 0.03, DARK(), 0, 1.7, -0.46));
  },
  arcade_cabinet(g, o) {                                     // an upright cabinet: lit marquee, a glowing screen, a stick and two buttons
    const C = o.tint || 0x38d6c6, K = mat(0x1a1d24, { roughness: 0.5 });
    g.add(box(0.7, 1.0, 0.6, K, 0, 0, -0.15), box(0.7, 0.7, 0.4, K, 0, 1.0, -0.25), box(0.72, 0.2, 0.44, lit(C, 1.3), 0, 1.7, -0.25), box(0.06, 1.9, 0.62, mat(C, { roughness: 0.4 }), -0.38, 0, -0.15), box(0.06, 1.9, 0.62, mat(C, { roughness: 0.4 }), 0.38, 0, -0.15));
    const scr = box(0.56, 0.46, 0.02, lit(0x16324a, 1.0), 0, 1.12, -0.04, false); scr.rotation.x = -0.18; g.add(scr);
    for (let i = 0; i < 5; i++) { const px = box(0.07, 0.07, 0.01, lit([0xffe066, 0xff7ab8, 0x7ff0a0, 0xffffff, 0x7fe9ff][i], 1.6), -0.2 + i * 0.1, 1.2 + ((i * 3) % 4) * 0.08, -0.02 - ((i * 3) % 4) * 0.014, false); g.add(px); }
    const deck = box(0.68, 0.06, 0.3, mat(0x2a2f38, { roughness: 0.4 }), 0, 0.96, 0.18); deck.rotation.x = 0.2; g.add(deck, cyl(0.015, 0.015, 0.14, ALLOY(), -0.16, 1.0, 0.18, 6), ball(0.04, mat(0xd04858, { roughness: 0.3 }), -0.16, 1.16, 0.18), cyl(0.035, 0.035, 0.03, lit(0xffe066, 1.2), 0.08, 1.0, 0.2, 10), cyl(0.035, 0.035, 0.03, lit(0x7fe9ff, 1.2), 0.2, 1.0, 0.16, 10));
    const pl = new THREE.PointLight(C, 0.9, 3.5, 1.8); pl.position.set(0, 1.3, 0.5); g.add(pl);
  },
  prize_shelf(g, o, style, w) {                              // lit shelves of small prizes
    const L = w * 0.94; g.add(box(L, 1.8, 0.05, DARK(), 0, 0, -0.45)); for (let r = 0; r < 3; r++) { g.add(box(L - 0.08, 0.03, 0.3, WHITE(), 0, 0.4 + r * 0.5, -0.28), box(L - 0.1, 0.012, 0.02, lit(0xfff0c0, 1.3), 0, 0.84 + r * 0.5 - 0.44, -0.14, false));
      for (let i = 0; i < 5; i++) { const c = [0xf2b84b, 0xd04858, 0x6aa8ff, 0x7ff0a0, 0xff7ab8, 0xffffff][(i + r * 2) % 6], x = -L / 2 + 0.2 + i * (L - 0.4) / 4; g.add((i + r) % 2 ? ball(0.09, mat(c, { roughness: 0.6 }), x, 0.52 + r * 0.5, -0.26) : box(0.14, 0.18, 0.12, mat(c, { roughness: 0.6 }), x, 0.43 + r * 0.5, -0.26)); } }
  },
  bean_bag(g, o) {                                           // a big soft bean bag
    g.add(ball(0.42, mat(o.tint || 0xf2b84b, { roughness: 0.95 }), 0, 0.22, 0, 1, 0.55, 1), ball(0.3, mat(o.tint || 0xf2b84b, { roughness: 0.95 }), 0, 0.42, -0.14, 1, 0.7, 0.8));
  },
  // ---- the estate's animal houses (style 'stable') ----
  pen_edge(g, o, style, w, d) {                              // the pen: a low alloy kerb with a line of light, open at the front corners
    const K = ALLOY(), y = 0.1; for (const sz of [-1, 1]) g.add(box(w - (sz > 0 ? 2.4 : 0), y, 0.08, K, sz > 0 ? 0 : 0, 0, sz * d / 2), box(w - (sz > 0 ? 2.4 : 0) - 0.1, 0.015, 0.03, WARM(), 0, y, sz * d / 2 + sz * -0.06, false));
    for (const sx of [-1, 1]) g.add(box(0.08, y, d, K, sx * w / 2, 0, 0));
  },
  trough(g, o, style, w) {                                   // a steel feed rail: a long trough on legs, hay in it, a head rail over
    const L = w * 0.96, S = mat(0xbfc6cb, { roughness: 0.3, metalness: 0.5 });
    g.add(box(L, 0.3, 0.5, S, 0, 0.3, -0.1), box(L - 0.08, 0.1, 0.4, mat(0xd9bf73, { roughness: 1 }), 0, 0.55, -0.1), box(L, 0.05, 0.05, S, 0, 1.0, 0.18));
    for (let i = 0; i <= Math.round(L / 0.8); i++) { const x = -L / 2 + i * L / Math.round(L / 0.8); g.add(box(0.05, 1.0, 0.05, S, x, 0, 0.18), box(0.05, 0.3, 0.05, S, x, 0, -0.3)); }
    g.add(box(L - 0.2, 0.02, 0.03, TEAL(), 0, 0.28, 0.16, false));
  },
  nestbox(g, o, style, w) {                                  // nest boxes: a white cabinet of cedar-fronted cubbies with straw, a slim light over
    const L = w * 0.96; g.add(box(L, 1.0, 0.6, WHITE(), 0, 0.3, -0.15), box(L + 0.04, 0.04, 0.64, OAK(), 0, 1.3, -0.15), box(L - 0.2, 0.02, 0.04, WARM(), 0, 1.26, 0.16, false));
    const n = Math.round(w * 2); for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; g.add(box(L / n - 0.08, 0.5, 0.05, DARK(), x, 0.55, 0.14), box(L / n - 0.12, 0.14, 0.3, mat(0xd9bf73, { roughness: 1 }), x, 0.56, 0.02), box(L / n - 0.06, 0.12, 0.06, CEDAR(), x, 0.45, 0.17)); }
    for (const sx of [-1, 1]) g.add(box(0.06, 0.3, 0.5, ALLOY(), sx * (L / 2 - 0.1), 0, -0.15));
  },
  water_bowl(g) {                                            // a self-filling drinker: a steel bowl on a post, a blue level light
    g.add(cyl(0.05, 0.07, 0.5, ALLOY(), 0, 0, -0.2, 10), cyl(0.26, 0.18, 0.16, mat(0xbfc6cb, { roughness: 0.3, metalness: 0.5 }), 0, 0.45, -0.05, 18), cyl(0.22, 0.22, 0.02, mat(0x6fc6e8, { roughness: 0.1, emissive: 0x2a7fa8, emissiveIntensity: 0.5 }), 0, 0.59, -0.05, 18), box(0.05, 0.05, 0.02, lit(0x7fe9ff, 1.6), 0, 0.75, -0.3, false));
  },
  feed_dispenser(g) {                                        // a white hopper on legs with a glass sight strip and a lit display
    g.add(box(0.7, 1.1, 0.6, WHITE(), 0, 0.6, -0.1), box(0.5, 0.3, 0.4, ALLOY(), 0, 0.3, -0.1), box(0.08, 0.8, 0.02, clear(0.5, 0xe8d27a), -0.2, 0.75, 0.21, false), box(0.26, 0.16, 0.02, lit(0x7fe9ff, 1.4), 0.12, 1.3, 0.21, false));
    for (const [x, z] of [[-0.3, -0.35], [0.3, -0.35], [-0.3, 0.15], [0.3, 0.15]]) g.add(box(0.05, 0.6, 0.05, ALLOY(), x, 0, z));
  },
  climate_panel(g) {                                         // a wall panel on a slim post: temperature and air, a small fan grille
    g.add(box(0.08, 1.2, 0.08, ALLOY(), 0, 0, -0.35), box(0.6, 0.45, 0.06, DARK(), 0, 1.1, -0.32), box(0.52, 0.2, 0.01, lit(0x7ff0a0, 1.2), 0, 1.32, -0.285, false), box(0.52, 0.12, 0.01, lit(0x7fe9ff, 1.0), 0, 1.14, -0.285, false));
  },
  milking_station(g, o, style, w) {                          // a steel milking bay: a wash wall, a folded arm, a tank with a sight glass
    const L = w * 0.96, S = mat(0xbfc6cb, { roughness: 0.3, metalness: 0.5 });
    g.add(box(L, 1.6, 0.12, WHITE(), 0, 0, -0.4), box(L, 0.04, 0.5, S, 0, 0.9, -0.15), cyl(0.3, 0.3, 0.9, S, L / 2 - 0.4, 0, -0.1, 20), cyl(0.31, 0.31, 0.04, TEAL(), L / 2 - 0.4, 0.9, -0.1, 20), box(0.04, 0.5, 0.02, clear(0.6, 0xffffff), L / 2 - 0.4, 0.2, 0.21, false));
    g.add(box(0.06, 0.7, 0.06, S, -L / 2 + 0.5, 0.94, -0.2), box(0.6, 0.05, 0.05, S, -L / 2 + 0.78, 1.6, -0.2)); for (let i = 0; i < 4; i++) g.add(cyl(0.025, 0.025, 0.2, DARK(), -L / 2 + 0.9 + (i % 2) * 0.1, 1.4, -0.24 + Math.floor(i / 2) * 0.1, 8));
    g.add(box(L - 0.2, 0.02, 0.04, lit(0xe8fbff, 1.2), 0, 1.56, -0.32, false));
  },
  cow_brush(g) {                                             // a spinning cow brush on a wall arm
    g.add(box(0.1, 1.7, 0.1, ALLOY(), 0.3, 0, 0), box(0.5, 0.08, 0.08, ALLOY(), 0.05, 1.5, 0)); const b = cyl(0.26, 0.26, 0.6, mat(0xe0b23a, { roughness: 1 }), -0.2, 0, 0, 14); b.rotation.z = 0.25; b.position.set(-0.2, 1.1, 0); g.add(b);
  },
  shearing_stand(g, o, style, w) {                           // a low shearing platform, a sprung clipper arm, a basket of fleece
    const L = w * 0.9; g.add(box(L, 0.22, 0.8, OAK(), 0, 0, -0.05), box(L - 0.1, 0.03, 0.7, mat(0x4a5560, { roughness: 0.95 }), 0, 0.22, -0.05), box(0.07, 1.5, 0.07, ALLOY(), -L / 2 + 0.1, 0.22, -0.38), box(0.7, 0.05, 0.05, ALLOY(), -L / 2 + 0.42, 1.7, -0.38), box(0.08, 0.2, 0.05, DARK(), -L / 2 + 0.76, 1.5, -0.38));
    g.add(cyl(0.26, 0.2, 0.3, mat(0xb98a5a, { roughness: 0.9 }), L / 2 - 0.3, 0.25, 0.1, 14), ball(0.24, LINEN(), L / 2 - 0.3, 0.6, 0.1, 1, 0.7, 1));
  },
  climbing_rock(g) {                                         // the goats' rock: stacked slabs with a plank ramp
    const R = mat(0x9aa0a0, { roughness: 0.95 }); g.add(box(0.9, 0.35, 0.8, R, 0, 0, 0), box(0.6, 0.3, 0.55, mat(0xaab0ae, { roughness: 0.95 }), 0.08, 0.35, -0.05), box(0.34, 0.25, 0.32, R, 0.1, 0.65, -0.08));
    const p = box(0.3, 0.04, 0.9, OAK(), 0, 0, 0); p.rotation.x = -0.4; p.position.set(-0.25, 0.2, 0.55); g.add(p);
  },
  perch(g, o, style, w) {                                    // three perch rails at three heights on a white frame
    const L = w * 0.92; for (const sx of [-1, 1]) g.add(box(0.06, 1.5, 0.06, WHITE(), sx * L / 2, 0, -0.3), box(0.06, 0.06, 0.7, WHITE(), sx * L / 2, 0, 0));
    for (const [y, z] of [[0.5, 0.25], [0.95, 0], [1.4, -0.25]]) { const r = cyl(0.035, 0.035, L, OAK(), 0, 0, 0, 8); r.rotation.z = Math.PI / 2; r.position.set(0, y, z); g.add(r); }
    g.add(box(L, 0.03, 0.8, mat(0xe8e4dc, { roughness: 0.5 }), 0, 0, 0));
  },
  heat_lamp(g) {                                             // a warm lamp on a cable from the roof
    g.add(box(0.012, 1.1, 0.012, DARK(), 0, 1.9, 0, false), cyl(0.08, 0.22, 0.2, mat(0xd0483a, { roughness: 0.4 }), 0, 1.72, 0, 16), ball(0.09, lit(0xffb060, 2.2), 0, 1.72, 0));
    const pl = new THREE.PointLight(0xffa860, 1.6, 4.5, 1.6); pl.position.y = 1.6; g.add(pl);
  },
  dust_bath(g) {                                             // a cedar tray of fine sand
    g.add(box(0.9, 0.14, 0.8, CEDAR(), 0, 0, 0), box(0.78, 0.04, 0.68, mat(0xe2cfa0, { roughness: 1 }), 0, 0.12, 0));
  },
  duck_pool(g, o, style, w, d) {                             // a shallow indoor pool flush with the floor, a pebble edge, a lit water line
    const L = w * 0.92, B = d * 0.88; g.add(box(L + 0.14, 0.03, B + 0.14, mat(0xcfd3d6, { roughness: 0.6 }), 0, 0, 0), box(L, 0.035, B, WATER(), 0, 0, 0, false), box(L, 0.012, 0.03, lit(0x7fe7f0, 1.0), 0, 0.036, B / 2 + 0.05, false));
    for (let i = 0; i < 7; i++) g.add(ball(0.07, mat(i % 2 ? 0xb8bcc0 : 0x9aa0a4, { roughness: 0.9 }), -L / 2 + 0.1 + i * (L - 0.2) / 6, 0.05, -B / 2 - 0.02, 1, 0.6, 1));
  },
  bay_door(g, o, style, w) {                                 // the launch door: a wide segmented shutter with a hazard sill and a lit header
    const L = w * 0.98, dk = mat(0x2a3138, { roughness: 0.4, metalness: 0.4 });
    g.add(box(L, 2.7, 0.1, dk, 0, 0.05, -0.36)); for (let i = 1; i < 9; i++) g.add(box(L, 0.02, 0.02, mat(0x12161a), 0, 0.05 + i * 0.3, -0.3, false));
    g.add(box(L + 0.3, 0.16, 0.2, ALLOY(), 0, 2.75, -0.32), box(L, 0.05, 0.06, TEAL(), 0, 2.68, -0.28, false), box(0.18, 2.75, 0.2, ALLOY(), -L / 2 - 0.09, 0, -0.32), box(0.18, 2.75, 0.2, ALLOY(), L / 2 + 0.09, 0, -0.32));
    for (let i = 0; i < Math.round(L / 0.5); i++) g.add(box(0.25, 0.012, 0.3, lit(i % 2 ? 0x22262a : 0xffc23a, i % 2 ? 0 : 0.5), -L / 2 + 0.25 + i * 0.5, 0.004, 0.2, false));
    for (const sx of [-1, 1]) g.add(box(1.2, 0.5, 0.02, lit(0x9fe9ff, 0.5), sx * L * 0.25, 1.7, -0.3, false));
  },
  pallas_pad(g, o, style, w, d) {                            // her service pad: a dark plate, a lit ring, clamp blocks, a painted centre line
    const R = Math.min(w, d) * 0.48, ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.08, R, 48), TEAL()); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.022; g.add(ring);
    g.add(cyl(R - 0.1, R - 0.1, 0.02, mat(0x30373e, { roughness: 0.45, metalness: 0.3 }), 0, 0, 0, 48), box(0.08, 0.012, d * 0.96, lit(0xffc23a, 0.6), 0, 0.02, 0, false));
    for (const a of [0.8, 2.35, 3.95, 5.5]) g.add(box(0.3, 0.16, 0.3, ALLOY(), Math.cos(a) * (R - 0.35), 0.02, Math.sin(a) * (R - 0.35)), box(0.1, 0.03, 0.1, lit(0x7ff0a0, 1.6), Math.cos(a) * (R - 0.35), 0.18, Math.sin(a) * (R - 0.35), false));
    for (const sx of [-1, 1]) { g.add(box(0.1, 2.6, 0.1, ALLOY(), sx * (w / 2 - 0.1), 0, -d / 2 + 0.3), box(0.9, 0.08, 0.1, ALLOY(), sx * (w / 2 - 0.5), 2.5, -d / 2 + 0.3), cyl(0.12, 0.18, 0.2, lit(0xf2fbff, 1.2), sx * (w / 2 - 0.9), 2.3, -d / 2 + 0.3, 12)); }   // two service arms with work lights
  },
  bay_console(g) {                                           // the launch console: a slanted screen on a pedestal, a red key, a lit pad to stand on
    g.add(box(0.5, 0.95, 0.4, WHITE(), 0, 0, 0), box(0.52, 0.03, 0.42, DARK(), 0, 0.95, 0));
    const scr = box(0.62, 0.42, 0.03, DARK(), 0, 0, 0); scr.rotation.x = -0.5; scr.position.set(0, 1.2, 0.02); g.add(scr);
    const face = box(0.56, 0.36, 0.005, lit(0x7fe9ff, 1.0), 0, 0, 0, false); face.rotation.x = -0.5; face.position.set(0, 1.21, 0.04); g.add(face);
    g.add(cyl(0.04, 0.04, 0.03, lit(0xff5a3a, 1.2), 0.17, 0.98, 0.1, 10), box(0.7, 0.01, 0.5, TEAL(), 0, 0.005, 0.55, false));
  },
  tool_wall(g, o, style, w, d) {                             // a shadow board: a dark panel, tools in rows, a light over it, a drawer unit below
    const L = Math.max(w, d) * 0.96, bz = -0.5;
    g.add(box(L, 1.3, 0.05, DARK(), 0, 0.95, bz + 0.03), box(L, 0.85, 0.5, WHITE(), 0, 0, bz + 0.26), box(L + 0.02, 0.04, 0.54, mat(0x8a939b, { metalness: 0.4 }), 0, 0.85, bz + 0.27), box(L, 0.03, 0.08, WARM(), 0, 2.28, bz + 0.1, false));
    for (let i = 0; i < Math.round(L / 0.3); i++) { const x = -L / 2 + 0.2 + i * 0.3, hh = 0.25 + (i % 4) * 0.12; g.add(box(0.05, hh, 0.03, ALLOY(), x, 1.3, bz + 0.07), box(0.11, 0.08, 0.04, i % 3 ? mat(0xd0483a) : mat(0x3d5a73), x, 1.3 + hh, bz + 0.07)); }
    for (let i = 1; i < Math.round(L); i++) g.add(box(0.01, 0.8, 0.01, mat(0xc8ccd0), -L / 2 + i * L / Math.round(L), 0.02, bz + 0.515));
  },
  parts_rack(g, o, style, w, d) {                            // alloy racking: three shelves of boxed spares, a wrapped joint
    const L = Math.max(w, d) * 0.96, bz = -0.5;
    for (const sx of [-1, 1]) g.add(box(0.06, 2.2, 0.06, ALLOY(), sx * (L / 2 - 0.03), 0, bz + 0.05), box(0.06, 2.2, 0.06, ALLOY(), sx * (L / 2 - 0.03), 0, bz + 0.5));
    for (const y of [0.15, 0.85, 1.55]) { g.add(box(L, 0.04, 0.5, ALLOY(), 0, y, bz + 0.27)); for (let i = 0; i < Math.round(L / 0.6); i++) { const x = -L / 2 + 0.35 + i * 0.6, hh = 0.28 + ((i + y * 10) % 3) * 0.1; g.add(box(0.44, hh, 0.36, i % 2 ? mat(0x5a6570, { roughness: 0.8 }) : mat(0xd9c9a3, { roughness: 0.9 }), x, y + 0.04, bz + 0.27), box(0.16, 0.06, 0.01, TEAL(), x, y + 0.14, bz + 0.455, false)); } }
  },
  charge_post(g) {                                           // a charge post: a white column, a coiled cable, a lit gauge
    g.add(cyl(0.14, 0.16, 1.5, WHITE(), 0, 0, 0, 18), cyl(0.17, 0.17, 0.05, ALLOY(), 0, 0, 0, 18), box(0.16, 0.5, 0.02, lit(0x7ff0a0, 1.4), 0, 0.8, 0.15, false));
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 20), DARK()); coil.position.set(0.2, 0.6, 0); coil.rotation.y = Math.PI / 2; g.add(coil);
  },
  villa_lift(g, o, style, w) {                               // a glass car in a cedar core: walk in to call it
    const L = w * 0.96, key = FLOOR_KEY[style] || '1', dark = style === 'cellar';
    g.add(wbox(L + 0.9, HH, 0.1, CEDAR(), 0, 0, -0.44));                                                       // the core wall behind and round the car
    g.add(box(0.14, 2.55, 0.9, ALLOY(), -L / 2 - 0.02, 0, 0), box(0.14, 2.55, 0.9, ALLOY(), L / 2 + 0.02, 0, 0), box(L + 0.3, 0.22, 0.94, ALLOY(), 0, 2.45, 0));   // the portal
    g.add(box(L - 0.1, 2.4, 0.03, mat(0x16222b, { roughness: 0.1, metalness: 0.4, emissive: 0x16323d, emissiveIntensity: 0.6 }), 0, 0.02, -0.36, false));   // the car's back: dark glass
    for (const sx of [-1, 1]) g.add(box(0.03, 2.4, 0.74, clear(0.22), sx * (L / 2 - 0.12), 0.02, 0, false), box(0.03, 2.3, 0.03, TEAL(), sx * (L / 2 - 0.16), 0.06, -0.33, false));
    g.add(box(L - 0.2, 0.03, 0.8, mat(0xfff2c0, { emissive: 0xfff2c0, emissiveIntensity: 0.55 }), 0, 0.004, 0, false), box(L - 0.5, 0.032, 0.5, mat(dark ? 0x3a3f44 : 0xe8e4dc, { roughness: 0.5 }), 0, 0.006, 0, false));   // the lit car floor
    g.add(box(L - 0.24, 0.03, 0.03, ALLOY(), 0, 0.95, -0.3), box(L - 0.2, 0.04, 0.7, lit(0xfff6e0, 1.3), 0, 2.4, 0, false));                                    // a handrail, the ceiling light
    for (const sx of [-1, 1]) g.add(box(0.3, 2.4, 0.02, clear(0.28), sx * (L / 2 - 0.28), 0.02, 0.42, false));   // the doors, slid open
    const sign = canvasTex('lift_' + key, 256, (c, n) => liftSign(c, n, key));
    if (sign) g.add(box(0.9, 0.16, 0.02, new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.9 }), 0, 2.48, 0.48, false));
    g.add(box(0.1, 0.22, 0.03, DARK(), L / 2 + 0.02, 1.0, 0.46), box(0.05, 0.05, 0.01, lit(0x7ff0e0, 2), L / 2 + 0.02, 1.13, 0.48, false), box(0.05, 0.05, 0.01, lit(0xffd9a0, 1.6), L / 2 + 0.02, 1.04, 0.48, false));   // the call panel
    g.add(box(L + 0.3, 0.03, 0.05, TEAL(), 0, 2.67, 0.47, false));
    const pl = new THREE.PointLight(0xfff0d0, 1.6, 4, 1.6); pl.position.set(0, 2.0, 0.3); g.add(pl);
  },
  villa_stair(g, o, style, w) {                              // a floating stair beside the lift: oak treads off a cedar wall, a glass balustrade
    const L = w * 0.98, n = 9, tread = style === 'cellar' ? mat(0x4a4038, { roughness: 0.6 }) : OAK();
    g.add(wbox(L + 0.04, HH, 0.1, CEDAR(), 0, 0, -0.44));
    if (o.up) {
      for (let i = 0; i < n; i++) g.add(box(L / n + 0.02, 0.05, 0.72, tread, -L / 2 + (i + 0.5) * L / n, 0.28 + i * 0.29, -0.02), box(L / n, 0.012, 0.02, WARM(), -L / 2 + (i + 0.5) * L / n, 0.27 + i * 0.29, 0.33, false));
      const gl = box(L * 1.02, 0.9, 0.02, clear(0.2), 0, 0, 0, false), ang = Math.atan2(n * 0.29, L); gl.rotation.z = ang; gl.position.set(0, 0.28 + n * 0.145 + 0.55, 0.36); g.add(gl);
      const hr = box(L * 1.3, 0.03, 0.04, ALLOY(), 0, 0, 0); hr.rotation.z = ang; hr.position.set(0, 0.28 + n * 0.145 + 1.0, 0.36); g.add(hr);
      g.add(box(L * 0.42, 0.26, 0.6, style === 'cellar' ? DARK() : WHITE(), -L * 0.26, 0, -0.05)); plant(g, -L * 0.3, 0.0, 0.7, 0.8);   // a plinth and a plant under the first flight
    } else {                                                  // the top floor: the stairwell, railed in glass
      g.add(box(L - 0.1, 0.02, 0.8, mat(0x1c2226, { roughness: 0.9 }), 0, 0.004, 0, false));
      for (let i = 0; i < 4; i++) g.add(box(L / n, 0.03, 0.7, tread, L / 2 - (i + 0.5) * L / n, 0.008, -0.02));
      g.add(box(L, 0.95, 0.02, clear(0.22), 0, 0, 0.42, false), box(L, 0.03, 0.05, ALLOY(), 0, 0.95, 0.42), box(0.02, 0.95, 0.84, clear(0.22), -L / 2, 0, 0, false), box(0.03, 0.03, 0.84, ALLOY(), -L / 2, 0.95, 0));
    }
  },
  screen_fins(g, o, style, w, d) {                           // a slatted cedar screen, floor to ceiling beside the hall; one that runs east to west stands waist high, so it never hides the room behind it
    const along = w >= d, len = (along ? w : d) * 0.98, n = Math.round(len / 0.2), ced = CEDAR(), hh = along ? 1.15 : 2.6;
    for (let i = 0; i <= n; i++) { const t = -len / 2 + i * len / n; g.add(along ? box(0.05, hh, 0.16, ced, t, 0.04, 0) : box(0.16, hh, 0.05, ced, 0, 0.04, t)); }
    g.add(along ? box(len + 0.06, 0.05, 0.2, DARK(), 0, 0, 0) : box(0.2, 0.05, len + 0.06, DARK(), 0, 0, 0), along ? box(len + 0.06, 0.06, 0.2, ALLOY(), 0, hh + 0.02, 0) : box(0.2, 0.06, len + 0.06, ALLOY(), 0, hh + 0.02, 0));
    g.add(along ? box(len, 0.015, 0.03, WARM(), 0, 0.05, 0.1, false) : box(0.03, 0.015, len, WARM(), 0.1, 0.05, 0, false));
  },
  glass_wall(g, o, style, w, d) {                            // a glass partition in a slim alloy frame (frosted round the bathroom)
    const along = w >= d, len = (along ? w : d), n = Math.max(1, Math.round(len / 1.2)), pane = o.frost ? mat(0xf4fbfd, { transparent: true, opacity: 0.62, roughness: 0.6, depthWrite: false }) : clear(0.2);
    g.add(along ? box(len, 2.5, 0.03, pane, 0, 0.05, 0, false) : box(0.03, 2.5, len, pane, 0, 0.05, 0, false));
    for (let i = 0; i <= n; i++) { const t = -len / 2 + i * len / n; g.add(along ? box(0.05, 2.6, 0.07, ALLOY(), t, 0, 0) : box(0.07, 2.6, 0.05, ALLOY(), 0, 0, t)); }
    g.add(along ? box(len, 0.05, 0.08, ALLOY(), 0, 0, 0) : box(0.08, 0.05, len, ALLOY(), 0, 0, 0), along ? box(len, 0.05, 0.08, ALLOY(), 0, 2.58, 0) : box(0.08, 0.05, len, ALLOY(), 0, 2.58, 0));
    g.add(along ? box(len, 0.012, 0.02, TEAL(), 0, 0.06, 0.05, false) : box(0.02, 0.012, len, TEAL(), 0.05, 0.06, 0, false));
  },
  island(g, o, style, w) {                                   // the kitchen island: a waterfall stone block, a prep sink, three stools, three pendants
    const L = w * 0.94;
    g.add(box(L, 0.88, 0.62, WHITE(), 0, 0, -0.06), box(L + 0.06, 0.06, 0.74, STONE(), 0, 0.88, -0.02)); for (const sx of [-1, 1]) g.add(box(0.06, 0.94, 0.74, STONE(), sx * (L / 2 + 0.02), 0, -0.02));
    g.add(box(L - 0.2, 0.04, 0.03, TEAL(), 0, 0.05, 0.26, false), box(0.5, 0.012, 0.36, DARK(), -L * 0.28, 0.945, -0.05), cyl(0.012, 0.012, 0.28, ALLOY(), -L * 0.28, 0.94, -0.26, 8));
    g.add(cyl(0.16, 0.12, 0.07, OAK(), L * 0.2, 0.94, -0.05, 18)); for (const [dx, c] of [[-0.05, 0xd0452f], [0.05, 0xe2a23a], [0, 0x8fae3a]]) g.add(ball(0.05, mat(c, { roughness: 0.6 }), L * 0.2 + dx, 1.03, -0.05 + dx * 0.6));
    for (const k of [-1, 0, 1]) { stool(g, k * L * 0.3, 0.38); pendant(g, k * L * 0.3, 1.75, -0.02); }
  },
  dining_set(g, o, style, w, d) {                            // a long oak table for six under a bar of light
    const L = w * 0.8, B = 0.95, top = OAK();
    g.add(box(L, 0.06, B, top, 0, 0.72, 0)); for (const sx of [-1, 1]) g.add(box(0.08, 0.72, B * 0.7, DARK(), sx * (L / 2 - 0.35), 0, 0)); g.add(box(L - 0.7, 0.05, 0.08, DARK(), 0, 0.3, 0));
    for (const k of [-1, 0, 1]) { shellChair(g, k * L * 0.3, -0.72, 1); shellChair(g, k * L * 0.3, 0.72, -1); }
    g.add(cyl(0.2, 0.12, 0.08, mat(0xe9e4da, { roughness: 0.3 }), 0, 0.78, 0, 20)); for (const [dx, dz, c] of [[-0.06, 0, 0xd0452f], [0.06, 0.03, 0xe2a23a], [0, -0.06, 0x8fae3a]]) g.add(ball(0.055, mat(c, { roughness: 0.6 }), dx, 0.89, dz));
    for (const sx of [-1, 1]) g.add(cyl(0.03, 0.04, 0.2, ALLOY(), sx * L * 0.3, 0.78, 0, 10), cyl(0.012, 0.012, 0.16, LINEN(), sx * L * 0.3, 0.98, 0, 6), ball(0.025, lit(0xffd9a0, 2), sx * L * 0.3, 1.16, 0));   // candles
    g.add(box(L * 0.8, 0.04, 0.06, DARK(), 0, 1.85, 0), box(L * 0.78, 0.015, 0.05, lit(0xffd9a0, 1.6), 0, 1.835, 0, false)); for (const sx of [-1, 1]) g.add(box(0.01, HH - 1.89, 0.01, DARK(), sx * L * 0.3, 1.89, 0, false));
  },
  sectional(g, o, style, w) {                                // a long low sofa with its back to the room, facing the wall it watches
    const L = w * 0.96, F = o.deck || style === 'sky' ? mat(0x3d5a73, { roughness: 0.9 }) : FABRIC(), q = new THREE.Group();
    q.add(box(L, 0.08, 0.92, DARK(), 0, 0, 0), box(L, 0.3, 0.9, F, 0, 0.08, 0), box(L, 0.4, 0.2, F, 0, 0.38, 0.35));
    const n = Math.round(L / 0.75); for (let i = 0; i < n; i++) q.add(box(L / n - 0.03, 0.12, 0.66, LINEN(), -L / 2 + (i + 0.5) * L / n, 0.38, -0.08));
    for (const sx of [-1, 1]) q.add(box(0.16, 0.48, 0.9, F, sx * (L / 2 - 0.08), 0.08, 0));
    q.add(box(0.36, 0.3, 0.1, lit(0x3fbfb2, 0.15), -L / 2 + 0.42, 0.5, 0.2), box(0.34, 0.28, 0.1, mat(0xd59a3a, { roughness: 0.9 }), L / 2 - 0.42, 0.5, 0.2), box(0.5, 0.03, 0.6, mat(0xc7b49a, { roughness: 1 }), L * 0.12, 0.51, -0.06));
    g.add(q);
  },
  chandelier(g, o) {                                         // the hall's light: a slow spiral of slim pendants (high, so the hall stays clear)
    for (let i = 0; i < 11; i++) { const a = i * 0.9, r = 0.25 + i * 0.045, y = 2.5 - i * 0.045; g.add(box(0.008, HH - y, 0.008, DARK(), Math.cos(a) * r, y, Math.sin(a) * r, false), cyl(0.028, 0.028, 0.2, lit(0xffe2b0, 1.8), Math.cos(a) * r, y - 0.2, Math.sin(a) * r, 8)); }
    const pl = new THREE.PointLight(0xffe2b0, 2.2, 7, 1.6); pl.position.set(0, 2.0, 0); g.add(pl);
  },
  indoor_tree(g, o, style, w) {                              // an olive tree in a round stone planter with a seat for a rim
    const r = w * 0.42;
    g.add(cyl(r, r * 0.92, 0.42, STONE(), 0, 0, 0, 28), cyl(r + 0.04, r + 0.04, 0.05, OAK(), 0, 0.42, 0, 28), cyl(r - 0.2, r - 0.2, 0.03, mat(0x4a3a2a, { roughness: 1 }), 0, 0.46, 0, 24));
    olive(g, 0, 0, 2.3); for (let i = 0; i < 7; i++) { const a = i * 0.9; g.add(ball(0.13, i % 2 ? LEAF() : LEAF2(), Math.cos(a) * (r - 0.38), 0.52, Math.sin(a) * (r - 0.38), 1.2, 0.7, 1.2)); }
    g.add(cyl(r + 0.02, r + 0.02, 0.015, WARM(), 0, 0.02, 0, 28)); for (const a of [0.8, 2.9, 5.0]) g.add(cyl(0.04, 0.04, 0.02, lit(0xfff1d6, 1.6), Math.cos(a) * (r - 0.3), 0.49, Math.sin(a) * (r - 0.3), 10));
  },
  bathtub(g, o, style, w) {                                  // a freestanding stone tub by the glass, a floor tap, a little oak stool
    const L = w * 0.8;
    g.add(ball(0.5, WHITE(), 0, 0.33, 0, L, 0.66, 0.74), ball(0.5, WHITE(), 0, 0.56, 0, L * 0.97, 0.16, 0.71), ball(0.5, WATER(), 0, 0.585, 0, L * 0.86, 0.06, 0.6));
    g.add(cyl(0.018, 0.018, 0.95, ALLOY(), L / 2 + 0.05, 0, -0.22, 8), box(0.2, 0.025, 0.025, ALLOY(), L / 2 - 0.04, 0.93, -0.22));
    g.add(cyl(0.16, 0.14, 0.4, OAK(), -L / 2 - 0.1, 0, 0.3, 14), box(0.2, 0.06, 0.14, LINEN(), -L / 2 - 0.1, 0.4, 0.3), cyl(0.03, 0.03, 0.1, lit(0xffd9a0, 1.6), -L / 2 - 0.1, 0.46, 0.2, 8));
  },
  vanity(g, o, style, w) {                                   // a floating oak vanity: a stone top, two basins, two round backlit mirrors
    const L = w * 0.94, bz = -0.45;
    g.add(box(L, 0.36, 0.5, OAK(), 0, 0.5, bz + 0.27), box(L + 0.02, 0.05, 0.54, STONE(), 0, 0.86, bz + 0.28), box(L - 0.1, 0.02, 0.4, WARM(), 0, 0.47, bz + 0.27, false));
    for (const sx of [-1, 1]) { const x = sx * L * 0.25; g.add(cyl(0.17, 0.12, 0.1, WHITE(), x, 0.91, bz + 0.28, 20), cyl(0.012, 0.012, 0.22, ALLOY(), x, 0.91, bz + 0.07, 8));
      const mr = cyl(0.3, 0.3, 0.02, mat(0xd8e8f0, { roughness: 0.05, metalness: 0.4, emissive: 0xa8c8d8, emissiveIntensity: 0.35 }), 0, 0, 0, 28), halo = cyl(0.33, 0.33, 0.012, lit(0xfff1d6, 1.3), 0, 0, 0, 28);
      for (const q of [mr, halo]) { q.rotation.x = Math.PI / 2; q.position.set(x, 1.55, bz + (q === mr ? 0.06 : 0.045)); g.add(q); } }
    g.add(box(0.26, 0.16, 0.16, LINEN(), 0, 0.91, bz + 0.3), box(L, 0.9, 0.03, mat(0xe9e5dd), 0, 1.1, bz + 0.015));
  },
  rain_shower(g, o, style, w, d) {                           // a walk-in rain shower: a stone tray, clear glass, a wide head, the rain itself
    const L = w * 0.94, B = d * 0.92;
    g.add(box(L, 0.05, B, mat(0xb9c1c0, { roughness: 0.35 }), 0, 0, 0), wbox(L, 2.5, 0.06, mat(0xcfd6d4, { roughness: 0.3 }), 0, 0.05, -B / 2 + 0.03));
    g.add(box(L, 2.3, 0.025, clear(0.18), 0, 0.05, B / 2 - 0.02, false), box(0.025, 2.3, B, clear(0.18), L / 2 - 0.02, 0.05, 0, false), box(L, 0.03, 0.04, ALLOY(), 0, 2.35, B / 2 - 0.02), box(0.04, 0.03, B, ALLOY(), L / 2 - 0.02, 2.35, 0));
    g.add(box(0.7, 0.03, 0.45, ALLOY(), -L * 0.1, 2.3, -B * 0.1), box(0.68, 0.012, 0.43, lit(0xbff6ff, 0.9), -L * 0.1, 2.29, -B * 0.1, false), box(0.03, 0.16, 0.03, ALLOY(), -L * 0.1, 0.95, -B / 2 + 0.08), box(0.3, 0.04, 0.12, OAK(), L * 0.2, 1.1, -B / 2 + 0.1));
    const rain = mat(0xffffff, { transparent: true, opacity: 0.3, depthWrite: false }); for (let i = 0; i < 12; i++) g.add(box(0.012, 2.2, 0.012, rain, -L * 0.1 - 0.3 + (i % 4) * 0.2, 0.08, -B * 0.1 - 0.16 + Math.floor(i / 4) * 0.16, false));
  },
  towel_rail(g) { for (const sx of [-1, 1]) g.add(box(0.03, 1.5, 0.03, ALLOY(), sx * 0.3, 0.2, -0.4)); for (let i = 0; i < 4; i++) g.add(box(0.62, 0.025, 0.025, lit(0xffd9a0, 0.25), 0, 0.5 + i * 0.36, -0.4)); for (const [y, c] of [[0.86, 0xf5f1ea], [1.22, 0x9cc4c0]]) g.add(box(0.5, 0.34, 0.06, mat(c, { roughness: 1 }), 0, y - 0.3, -0.37)); },
  closet(g, o, style, w, d) {                                // an open dressing wall down the west side: rails of clothes, shelves, shoes, a light over each bay
    const B = d * 0.98, n = Math.max(2, Math.round(B)), cols = [0xf5f1ea, 0x4a5560, 0x9cc4c0, 0xd59a3a, 0x2b2f36, 0xb5543c, 0xdfe7ea, 0x6b8f71];
    g.add(box(0.04, 2.35, B, OAK(), -0.45, 0, 0), box(0.55, 0.04, B, OAK(), -0.2, 2.31, 0), box(0.55, 0.06, B, OAK(), -0.2, 0, 0));
    for (let i = 0; i <= n; i++) g.add(box(0.55, 2.3, 0.035, OAK(), -0.2, 0.03, -B / 2 + i * B / n));
    for (let i = 0; i < n; i++) { const z0 = -B / 2 + (i + 0.5) * B / n, bw = B / n - 0.1;
      g.add(box(0.02, 0.02, bw, ALLOY(), -0.18, 1.78, z0), box(0.5, 0.03, bw, OAK(), -0.2, 0.42, z0), box(0.4, 0.012, bw - 0.1, WARM(), -0.2, 2.29, z0, false));
      for (let k = 0; k < 6; k++) g.add(box(0.36, (i + k) % 3 ? 0.62 : 0.95, 0.05, mat(cols[(i * 3 + k) % cols.length], { roughness: 1 }), -0.2, 1.75 - ((i + k) % 3 ? 0.62 : 0.95), z0 - bw / 2 + 0.1 + k * (bw - 0.2) / 5));
      for (const k of [-1, 1]) g.add(box(0.24, 0.09, 0.1, mat(cols[(i + k + 5) % cols.length], { roughness: 0.6 }), -0.14, 0.06, z0 + k * 0.16), box(0.3, 0.14, 0.24, LINEN(), -0.2, 0.45, z0 + k * 0.2)); }
  },
  floor_mirror(g) { const m = box(0.03, 1.8, 0.62, mat(0xd8e8f0, { roughness: 0.04, metalness: 0.5, emissive: 0xa8c8d8, emissiveIntensity: 0.3 }), 0, 0, 0, false), f = box(0.05, 1.9, 0.72, OAK(), 0, 0, 0); for (const q of [f, m]) { q.rotation.z = 0.13; q.position.x = q === m ? -0.24 : -0.27; } g.add(f, m, box(0.3, 0.02, 0.6, mat(0xe9e4da, { roughness: 1 }), 0.05, 0.004, 0, false)); },
  bench(g, o, style, w) { const L = w * 0.9; g.add(box(L, 0.14, 0.46, style === 'spa' ? WHITE() : FABRIC(), 0, 0.3, 0), box(L, 0.04, 0.48, OAK(), 0, 0.27, 0)); for (const sx of [-1, 1]) g.add(box(0.05, 0.27, 0.4, OAK(), sx * (L / 2 - 0.12), 0, 0)); if (style === 'spa') for (const k of [-1, 0, 1]) { const t = cyl(0.08, 0.08, 0.36, mat(k ? 0xf5f1ea : 0x9cc4c0, { roughness: 1 }), 0, 0, 0, 12); t.rotation.x = Math.PI / 2; t.position.set(k * 0.2, 0.52, 0); g.add(t); } else g.add(box(0.34, 0.05, 0.3, mat(0x9cc4c0, { roughness: 1 }), -L * 0.2, 0.44, 0)); },
  zen_garden(g, o, style, w, d) {                            // a square of raked gravel on the landing: three stones, moss, a small pine
    const L = w * 0.92, B = d * 0.92;
    g.add(box(L, 0.14, B, DARK(), 0, 0, 0), box(L - 0.1, 0.02, B - 0.1, mat(0xe6e0d2, { roughness: 1 }), 0, 0.14, 0));
    for (let i = 1; i < 9; i++) g.add(box(L - 0.3, 0.004, 0.012, mat(0xcfc7b6, { roughness: 1 }), 0, 0.161, -B / 2 + i * B / 9, false));
    for (const [x, z, r, sy] of [[-0.45, 0.2, 0.2, 0.7], [-0.2, 0.42, 0.11, 0.6], [0.5, -0.4, 0.15, 0.9]]) g.add(ball(r, mat(0x6f7478, { roughness: 0.9 }), x, 0.16 + r * sy * 0.5, z, 1.2, sy, 1));
    g.add(ball(0.28, mat(0x5f8a48, { roughness: 1 }), 0.4, 0.17, 0.35, 1.3, 0.3, 1)); const t = cyl(0.03, 0.05, 0.5, mat(0x5a4636, { roughness: 0.9 }), 0.4, 0.2, 0.35, 8); t.rotation.z = -0.35; g.add(t);
    for (const [dx, dy, r] of [[0.12, 0.72, 0.2], [0.3, 0.6, 0.15], [-0.02, 0.6, 0.14]]) g.add(ball(r, LEAF(), 0.4 + dx, dy, 0.35, 1.3, 0.5, 1.1));
    g.add(box(L, 0.012, 0.02, WARM(), 0, 0.02, B / 2 + 0.01, false));
  },
  bar(g, o, style, w) {                                      // the sky room's bar: a stone counter, lit shelves of bottles, three stools
    const L = w * 0.94;
    g.add(box(L, 0.95, 0.4, DARK(), 0, 0, 0.05), box(L + 0.06, 0.05, 0.52, STONE(), 0, 0.95, 0.05), box(L - 0.1, 0.02, 0.03, TEAL(), 0, 0.08, 0.26, false));
    g.add(box(L, 1.5, 0.22, DARK(), 0, 0, -0.36)); for (const y of [0.55, 0.95, 1.35]) { g.add(box(L - 0.06, 0.02, 0.2, lit(0xffd9a0, 0.9), 0, y, -0.34, false)); for (let i = 0; i < 9; i++) bottle(g, -L / 2 + 0.2 + i * (L - 0.4) / 8, y + 0.02, -0.34, [0x2f4a3a, 0x7a3b2a, 0xd8c070, 0x3d5a73][(i + Math.round(y * 10)) % 4]); }
    for (const k of [-1, 0, 1]) stool(g, k * L * 0.3, 0.42, 0x3d5a73);
    g.add(cyl(0.05, 0.03, 0.14, clear(0.4), -L * 0.2, 1.0, 0.05, 10), cyl(0.07, 0.05, 0.2, ALLOY(), L * 0.15, 1.0, 0.02, 12));
  },
  star_table(g) {                                            // a round table that draws tonight's sky over itself
    g.add(cyl(0.12, 0.3, 0.7, DARK(), 0, 0, 0, 20), cyl(0.46, 0.46, 0.05, DARK(), 0, 0.7, 0, 30), cyl(0.42, 0.42, 0.012, lit(0x16324a, 1.2), 0, 0.752, 0, 30));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7fe9ff, { transparent: true, opacity: 0.13, depthWrite: false, emissive: 0x3fd6c6, emissiveIntensity: 0.4 })); dome.position.y = 0.76; g.add(dome);
    const r = rnd(77); for (let i = 0; i < 26; i++) { const a = r() * 6.28, e = r() * 1.4, R = 0.4; g.add(ball(0.012 + r() * 0.012, lit(i % 7 ? 0xffffff : 0xffd36a, 2.5), Math.cos(a) * Math.cos(e) * R, 0.76 + Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R)); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.006, 6, 40), lit(0x3fd6c6, 1.6)); ring.rotation.x = 1.2; ring.position.y = 0.95; g.add(ring);
  },
  plunge_pool(g, o, style, w, d) {                           // the roof's plunge pool: water to the very rim on the open side, steps, lights under
    const L = w * 0.97, B = d * 0.95, rim = STONE();
    g.add(box(L, 0.5, 0.12, rim, 0, 0, -B / 2 + 0.06), box(0.12, 0.5, B, rim, L / 2 - 0.06, 0, 0), box(L, 0.5, 0.12, rim, 0, 0, B / 2 - 0.06), box(0.06, 0.46, B, clear(0.35), -L / 2 + 0.03, 0, 0, false));
    g.add(box(L - 0.12, 0.36, B - 0.2, POOLBED(), 0, 0, 0), box(L - 0.1, 0.02, B - 0.2, WATER(), 0, 0.455, 0, false));
    for (let i = 0; i < 4; i++) g.add(cyl(0.05, 0.05, 0.01, lit(0xbff6ff, 2), -L / 2 + 0.6 + i * (L - 1.2) / 3, 0.2, -B / 2 + 0.14, 12));
    g.add(box(0.9, 0.25, 0.4, rim, L / 2 - 0.55, 0, B / 2 + 0.2), box(0.9, 0.03, 0.42, OAK(), L / 2 - 0.55, 0.25, B / 2 + 0.2));   // a step up, in teak
    for (const sx of [-1, 1]) g.add(cyl(0.015, 0.015, 0.8, ALLOY(), L / 2 - 0.55 + sx * 0.4, 0.25, B / 2 + 0.02, 8));
    const pl = new THREE.PointLight(0x6ff0f0, 2.4, 5, 1.6); pl.position.set(0, 0.9, 0); g.add(pl);
  },
  pergola_dining(g, o, style, w, d) {                        // a cedar pergola over an outdoor table, a line of small lights along its beams
    const L = w * 0.94, B = d * 0.9, ced = CEDAR(), Hh = 2.35;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.1, Hh, 0.1, ced, sx * (L / 2 - 0.05), 0, sz * (B / 2 - 0.05)));
    for (const sz of [-1, 1]) g.add(box(L + 0.3, 0.12, 0.08, ced, 0, Hh, sz * (B / 2 - 0.05)));
    for (let i = 0; i < 7; i++) g.add(box(0.05, 0.08, B + 0.3, ced, -L / 2 + 0.1 + i * (L - 0.2) / 6, Hh + 0.12, 0));
    for (let i = 0; i < 8; i++) g.add(ball(0.035, lit(0xffe2b0, 2.4), -L / 2 + 0.2 + i * (L - 0.4) / 7, Hh - 0.08 - Math.sin(i / 7 * Math.PI) * 0.14, B / 2 - 0.05));
    g.add(box(L * 0.62, 0.05, 0.85, OAK(), 0, 0.72, 0)); for (const sx of [-1, 1]) g.add(box(0.07, 0.72, 0.7, DARK(), sx * L * 0.24, 0, 0));
    for (const sz of [-1, 1]) g.add(box(L * 0.58, 0.05, 0.3, OAK(), 0, 0.42, sz * 0.72), box(0.05, 0.42, 0.26, DARK(), -L * 0.22, 0, sz * 0.72), box(0.05, 0.42, 0.26, DARK(), L * 0.22, 0, sz * 0.72));
    g.add(cyl(0.14, 0.1, 0.16, mat(0xe9e4da, { roughness: 0.4 }), 0, 0.77, 0, 16), ball(0.16, LEAF2(), 0, 1.02, 0, 1, 0.8, 1));
  },
  outdoor_kitchen(g, o, style, w) {                          // a stone counter with a grill, a small sink and a pot of herbs
    const L = w * 0.94;
    g.add(box(L, 0.86, 0.6, DARK(), 0, 0, 0), box(L + 0.04, 0.05, 0.64, STONE(), 0, 0.86, 0), box(0.7, 0.05, 0.46, mat(0x15181b, { roughness: 0.4, metalness: 0.5 }), -L * 0.2, 0.9, 0));
    for (let i = 0; i < 6; i++) g.add(box(0.66, 0.012, 0.015, ALLOY(), -L * 0.2, 0.952, -0.18 + i * 0.072, false)); g.add(box(0.6, 0.01, 0.4, lit(0xff6a2a, 0.5), -L * 0.2, 0.93, 0, false));
    g.add(box(0.34, 0.01, 0.3, mat(0x9aa4aa, { metalness: 0.5, roughness: 0.3 }), L * 0.28, 0.915, 0), cyl(0.012, 0.012, 0.24, ALLOY(), L * 0.28, 0.91, -0.2, 8), cyl(0.1, 0.08, 0.14, WHITE(), L * 0.42, 0.91, 0.18, 12), ball(0.12, LEAF2(), L * 0.42, 1.12, 0.18, 1, 0.8, 1));
  },
  bottle_island(g, o, style, w) {                            // a lit glass island of vintages in the middle of the cellar
    const L = w * 0.94;
    g.add(box(L, 0.3, 0.7, DARK(), 0, 0, 0), box(L - 0.08, 0.02, 0.62, AMBER(), 0, 0.3, 0, false), box(L, 0.7, 0.7, clear(0.14, 0xffe0b0), 0, 0.32, 0, false), box(L + 0.04, 0.04, 0.74, mat(0x4a4038, { roughness: 0.5 }), 0, 1.02, 0));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) bottle(g, -L / 2 + 0.22 + i * (L - 0.44) / 8, 0.4 + r * 0.28, -0.1, [0x2f4a3a, 0x5a2a2a, 0x3a2f1f][(i + r) % 3], true);
    g.add(box(L - 0.1, 0.012, 0.6, mat(0x1c1f22, { roughness: 0.4 }), 0, 0.64, 0, false));
  },
  tasting_table(g, o, style, w, d) {                         // a long dark oak table, six stools, an open bottle and glasses, three amber pendants
    const L = w * 0.86, top = mat(0x5a4636, { roughness: 0.55 });
    g.add(box(L, 0.08, 0.9, top, 0, 0.86, 0)); for (const sx of [-1, 1]) g.add(box(0.1, 0.86, 0.7, DARK(), sx * (L / 2 - 0.3), 0, 0));
    for (const k of [-1, 0, 1]) { stool(g, k * L * 0.3, -0.72, 0x5a4636); stool(g, k * L * 0.3, 0.72, 0x5a4636); g.add(box(0.01, HH - 1.95, 0.01, DARK(), k * L * 0.3, 1.95, 0, false), cyl(0.1, 0.16, 0.16, DARK(), k * L * 0.3, 1.8, 0, 14), cyl(0.09, 0.09, 0.01, lit(0xffb35c, 2), k * L * 0.3, 1.795, 0, 14)); }
    bottle(g, -0.15, 0.94, 0.05, 0x2f4a3a); for (const [x, z] of [[0.1, 0.12], [0.26, -0.08], [-0.4, -0.1]]) g.add(cyl(0.04, 0.012, 0.13, clear(0.45), x, 0.94, z, 10));
    g.add(box(0.5, 0.02, 0.3, OAK(), L * 0.3, 0.94, 0)); for (const [dx, c] of [[-0.12, 0xe8c860], [0.02, 0xf0e2b0], [0.14, 0xd9a03a]]) g.add(box(0.1, 0.06, 0.1, mat(c, { roughness: 0.7 }), L * 0.3 + dx, 0.96, 0));
  },
  barrel_stack(g, o, style, w) { const wood = mat(0x6a4a32, { roughness: 0.7 }), hoop = DARK(); for (const [x, y] of [[-0.36, 0.32], [0.36, 0.32], [0, 0.86]]) { const b = cyl(0.3, 0.3, 0.8, wood, 0, 0, 0, 16); b.rotation.x = Math.PI / 2; b.position.set(x * w * 0.9, y, 0); g.add(b); for (const dz of [-0.26, 0.26]) { const h = cyl(0.31, 0.31, 0.04, hoop, 0, 0, 0, 16); h.rotation.x = Math.PI / 2; h.position.set(x * w * 0.9, y, dz); g.add(h); } } g.add(box(w * 0.9 + 0.5, 0.05, 0.7, DARK(), 0, 0, 0)); },
  preserves(g, o, style, w, d) {                             // the east wall's larder: dark shelves of jars, each shelf lit
    const B = d * 0.96, cols = [0xd0452f, 0xe2a23a, 0x8fae3a, 0x7a3b6a, 0xe8d8a0, 0xc96a2a];
    g.add(box(0.36, 2.1, B, DARK(), 0.3, 0, 0)); const r = rnd(5 + Math.round(B * 10));
    for (let i = 0; i < 4; i++) { const y = 0.25 + i * 0.47; g.add(box(0.34, 0.03, B - 0.06, mat(0x4a4038, { roughness: 0.5 }), 0.26, y, 0), box(0.02, 0.012, B - 0.1, AMBER(), 0.11, y + 0.42, 0, false));
      for (let z = -B / 2 + 0.12; z < B / 2 - 0.08; z += 0.17) g.add(cyl(0.06, 0.06, 0.16 + r() * 0.08, mat(cols[Math.floor(r() * cols.length)], { roughness: 0.2, transparent: true, opacity: 0.9 }), 0.24, y + 0.03, z, 10)); }
  },
  control_desk(g, o, style, w) {                             // the house's control desk: three screens, all green, and a chair
    const L = w * 0.92;
    g.add(box(L, 0.05, 0.6, WHITE(), 0, 0.74, -0.05), box(0.05, 0.74, 0.55, ALLOY(), -L / 2 + 0.06, 0, -0.05), box(0.05, 0.74, 0.55, ALLOY(), L / 2 - 0.06, 0, -0.05));
    for (const k of [-1, 0, 1]) { const sc = box(0.5, 0.32, 0.02, DARK(), 0, 0, 0), gl = box(0.46, 0.28, 0.005, lit(k ? 0x3fd6c6 : 0x7ff0a0, 0.9), 0, 0, 0.013, false), q = new THREE.Group(); q.add(sc, gl); q.position.set(k * 0.52, 0.82, -0.26 + Math.abs(k) * 0.07); q.rotation.y = -k * 0.3; g.add(q); }
    g.add(box(0.5, 0.012, 0.16, DARK(), 0, 0.79, 0.05)); shellChair(g, 0, 0.42, -1);
  },
  treadmill(g, o, style, w, d) { const B = d * 0.86; g.add(box(0.62, 0.14, B, DARK(), 0, 0, 0), box(0.5, 0.02, B - 0.3, mat(0x15181b, { roughness: 0.9 }), 0, 0.14, 0.05, false)); for (const sx of [-1, 1]) { const a = box(0.04, 1.15, 0.04, ALLOY(), 0, 0, 0); a.rotation.x = 0.25; a.position.set(sx * 0.27, 0.6, -B / 2 + 0.25); g.add(a); g.add(box(0.03, 0.03, 0.5, ALLOY(), sx * 0.27, 1.0, -B / 2 + 0.35)); } g.add(box(0.5, 0.3, 0.04, DARK(), 0, 1.05, -B / 2 + 0.12), box(0.4, 0.2, 0.01, lit(0x3fd6c6, 1.2), 0, 1.1, -B / 2 + 0.145, false)); },
  weights(g, o, style, w) { const L = w * 0.9; g.add(box(L, 0.04, 0.4, DARK(), 0, 0.32, -0.15), box(L, 0.04, 0.4, DARK(), 0, 0.72, -0.2)); for (const sx of [-1, 1]) g.add(box(0.04, 0.9, 0.04, ALLOY(), sx * (L / 2 - 0.04), 0, -0.3), box(0.04, 0.5, 0.04, ALLOY(), sx * (L / 2 - 0.04), 0, 0));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) { const x = -L / 2 + 0.22 + i * (L - 0.44) / 4, y = r ? 0.84 : 0.44, s = 0.07 + (4 - i) * 0.012; const bar = cyl(0.02, 0.02, 0.22, ALLOY(), 0, 0, 0, 8); bar.rotation.x = Math.PI / 2; bar.position.set(x, y, -0.17); g.add(bar); for (const dz of [-0.1, 0.1]) g.add(ball(s, mat(r ? 0x262c32 : 0x3fbfb2, { roughness: 0.6 }), x, y, -0.17 + dz)); }
    g.add(ball(0.28, mat(0x8a6fae, { roughness: 0.7 }), L / 2 - 0.3, 0.28, 0.25)); },
  sauna(g, o, style, w, d) {                                 // a cedar sauna cabin with a glass front: a bench, hot stones, a warm light
    const L = w * 0.96, B = d * 0.94, ced = CEDAR();
    g.add(wbox(L, 2.4, 0.08, ced, 0, 0, -B / 2 + 0.04), wbox(0.08, 2.4, B, ced, -L / 2 + 0.04, 0, 0), wbox(0.08, 2.4, B, ced, L / 2 - 0.04, 0, 0), box(L + 0.1, 0.08, B + 0.1, ced, 0, 2.4, 0), box(L, 0.05, B, ced, 0, 0, 0));
    g.add(box(L - 0.16, 2.3, 0.03, clear(0.2, 0xffe6c8), 0, 0.05, B / 2 - 0.02, false), box(0.04, 2.3, 0.05, ALLOY(), -L * 0.18, 0.05, B / 2 - 0.02), box(0.03, 0.4, 0.04, OAK(), -L * 0.12, 0.95, B / 2 + 0.02));
    g.add(box(L - 0.3, 0.06, 0.5, OAK(), 0, 0.45, -B / 2 + 0.36), box(L - 0.3, 0.06, 0.4, OAK(), 0, 0.9, -B / 2 + 0.28), box(0.4, 0.5, 0.36, DARK(), L / 2 - 0.4, 0.05, B / 2 - 0.4));
    for (let i = 0; i < 5; i++) g.add(ball(0.07, mat(0x5a5f63, { roughness: 1 }), L / 2 - 0.5 + (i % 3) * 0.1, 0.6, B / 2 - 0.46 + Math.floor(i / 3) * 0.12));
    g.add(box(L - 0.3, 0.02, 0.04, lit(0xffb35c, 1.6), 0, 0.42, -B / 2 + 0.6, false)); const pl = new THREE.PointLight(0xffb060, 1.8, 4, 1.6); pl.position.set(0, 1.6, 0); g.add(pl);
  },
  lap_pool(g, o, style, w, d) {                              // the spa's lap pool: a low stone rim, lit water, a lane line, a rail at the steps
    const L = w * 0.98, B = d * 0.94, rim = STONE();
    g.add(box(L, 0.16, B, rim, 0, 0, 0), box(L - 0.24, 0.02, B - 0.24, POOLBED(), 0, 0.15, 0, false), box(L - 0.24, 0.02, B - 0.24, WATER(), 0, 0.165, 0, false));
    g.add(box(L - 0.6, 0.006, 0.05, mat(0x1c6a78, { roughness: 0.3 }), 0, 0.178, 0, false)); for (let i = 0; i < 6; i++) g.add(cyl(0.05, 0.05, 0.008, lit(0xdffcff, 2.2), -L / 2 + 0.7 + i * (L - 1.4) / 5, 0.176, -B / 2 + 0.3, 12));
    for (const sz of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 6, 16, Math.PI), ALLOY()); h.position.set(-L / 2 + 0.2, 0.16, sz * 0.25); h.rotation.y = Math.PI / 2; g.add(h); }
    g.add(box(L, 0.012, 0.02, TEAL(), 0, 0.02, B / 2 + 0.01, false)); const pl = new THREE.PointLight(0x6ff0f0, 2.6, 6, 1.6); pl.position.set(0, 0.9, 0); g.add(pl);
  },
};
export const VILLA_KINDS = new Set(['storage_box', 'fridge', 'kitchen', 'counter', 'oven', 'shelf', 'table', 'chair', 'sofa', 'armchair', 'armchair_big', 'tv', 'lamp', 'rug',
  'bed', 'double_bed', 'quilt_bed', 'wardrobe', 'desk', 'side_table', 'tea_table', 'calendar_board', 'home_door', 'cellar_hatch', 'fireplace', 'dresser', 'big_plant', 'plantpot',
  'crate', 'lantern', 'wine_rack', 'cheese_shelf', 'water_tank', 'fan_tower', 'hydro_tower', 'hot_tub', 'coat_rack', 'hanging_plant', 'battery_wall', 'villa_lift',
  'sky_lounge', 'deck_planter', 'fire_bowl', 'spa_lounger', ...Object.keys(EXTRA)]);
export function villaProp(kind, o = {}, style = 'living') {
  if (!VILLA_KINDS.has(kind)) return null;
  const g = new THREE.Group(), w = o.w || 1, d = o.d || 1, W = w * 0.94, D = d * 0.9, bz = -d / 2 + 0.05;   // bz: against the back of the footprint
  switch (kind) {
    case 'storage_box': {
      if (style === 'living') {                            // on the living floor a low floating credenza, so the glass band shows over it
        const hh = o.y > 0 ? 0.85 : 0.55, y0 = o.y > 0 ? 0 : 0.22;
        g.add(box(W, hh, 0.48, WHITE(), 0, y0, bz + 0.24), box(W + 0.02, 0.03, 0.5, OAK(), 0, y0 + hh, bz + 0.25), box(0.012, hh - 0.08, 0.01, DARK(), 0, y0 + 0.04, bz + 0.485));
        if (y0) g.add(box(W - 0.1, 0.02, 0.4, WARM(), 0, y0 - 0.03, bz + 0.24, false), box(0.05, y0, 0.05, ALLOY(), -W * 0.4, 0, bz + 0.24), box(0.05, y0, 0.05, ALLOY(), W * 0.4, 0, bz + 0.24));
        g.add(box(0.2, 0.02, 0.02, TEAL(), 0, y0 + hh - 0.12, bz + 0.49), box(0.05, 0.05, 0.02, lit(0x7ff0a0, 2), W / 2 - 0.08, y0 + hh - 0.12, bz + 0.49));
        break;
      }
      g.add(box(W, 1.75, 0.55, WHITE(), 0, 0.05, bz + 0.28), box(W, 0.05, 0.5, DARK(), 0, 0, bz + 0.28));   // elsewhere a tall white gloss cabinet
      g.add(box(0.012, 1.6, 0.01, DARK(), 0, 0.12, bz + 0.56), box(0.025, 0.7, 0.02, TEAL(), -0.06, 0.6, bz + 0.57), box(0.025, 0.7, 0.02, TEAL(), 0.06, 0.6, bz + 0.57));
      g.add(box(0.06, 0.06, 0.02, lit(0x7ff0a0, 2), W / 2 - 0.1, 1.62, bz + 0.57));
      break;
    }
    case 'fridge': {                                       // integrated: a white panel to the top of the glass band, a shadow gap, a teal pull, a lit screen
      g.add(box(W * 0.95, 2.25, 0.62, WHITE(), 0, 0, bz + 0.31), box(0.02, 2.2, 0.01, DARK(), 0, 0.02, bz + 0.625), box(W * 0.95, 0.01, 0.01, DARK(), 0, 0.9, bz + 0.625));
      g.add(box(0.025, 0.9, 0.02, TEAL(), -0.05, 0.95, bz + 0.635), box(0.2, 0.11, 0.01, lit(0x7fe9ff, 1.8), W * 0.22, 1.5, bz + 0.632));
      break;
    }
    case 'kitchen': {                                      // handleless white units, a stone top, induction, a sink, a clear splashback; a floating oak shelf
      g.add(box(W, 0.86, 0.6, WHITE(), 0, 0.06, bz + 0.3), box(W, 0.06, 0.5, TEAL(), 0, 0, bz + 0.3), box(W + 0.02, 0.05, 0.64, STONE(), 0, 0.92, bz + 0.32));
      for (let i = 1; i < w * 2; i++) g.add(box(0.01, 0.8, 0.01, mat(0xd8dad8), -W / 2 + i * W / (w * 2), 0.08, bz + 0.605));
      g.add(box(0.55, 0.012, 0.42, DARK(), -W * 0.22, 0.97, bz + 0.32)); for (const [dx, dz] of [[-0.12, -0.08], [0.12, 0.08]]) g.add(cyl(0.08, 0.08, 0.005, lit(0xff5a3a, 0.4), -W * 0.22 + dx, 0.982, bz + 0.32 + dz, 20));
      g.add(box(0.42, 0.01, 0.32, DARK(), W * 0.25, 0.975, bz + 0.3), cyl(0.012, 0.012, 0.3, ALLOY(), W * 0.25, 0.97, bz + 0.1, 8));
      g.add(box(W, 0.2, 0.02, clear(0.15, 0xffffff), 0, 0.97, bz + 0.01, false));
      if (o.x !== 8) g.add(box(W * 0.8, 0.04, 0.26, OAK(), 0, 1.75, bz + 0.14), box(W * 0.75, 0.012, 0.2, WARM(), 0, 1.735, bz + 0.14, false), ball(0.06, mat(0xe9e4da, { roughness: 0.3 }), W * 0.2, 1.85, bz + 0.14, 1, 1.4, 1));   // not over Sato's pictures (8,0)
      break;
    }
    case 'counter': {                                      // a waterfall stone island with two stools in front
      g.add(box(W, 0.88, D * 0.62, WHITE(), 0, 0, 0), box(W + 0.04, 0.06, D * 0.66, STONE(), 0, 0.88, 0));
      for (const s of [-1, 1]) g.add(box(0.06, 0.94, D * 0.66, STONE(), s * (W / 2 + 0.01), 0, 0));
      g.add(box(W - 0.2, 0.04, 0.04, TEAL(), 0, 0.05, D * 0.31));
      for (const x of [-W * 0.25, W * 0.25]) g.add(cyl(0.025, 0.12, 0.66, ALLOY(), x, 0, D * 0.48, 10), cyl(0.17, 0.15, 0.06, mat(0x3a434b, { roughness: 0.8 }), x, 0.66, D * 0.48, 16));
      break;
    }
    case 'oven': {                                         // an oven tower: two black glass ovens, a lit display
      g.add(box(W * 0.9, 2.0, 0.6, WHITE(), 0, 0, bz + 0.3));
      for (const y of [0.55, 1.15]) g.add(box(W * 0.75, 0.48, 0.02, mat(0x101418, { roughness: 0.08, metalness: 0.5 }), 0, y, bz + 0.61), box(W * 0.6, 0.02, 0.03, ALLOY(), 0, y + 0.44, bz + 0.63));
      g.add(box(0.2, 0.06, 0.01, lit(0xffb35c, 1.8), 0, 1.72, bz + 0.61));
      break;
    }
    case 'shelf': {                                        // white open shelving, books and a vase, a light under each shelf
      const H = 2.0, dd = Math.min(0.36, D);
      g.add(box(0.04, H, dd, WHITE(), -W / 2 + 0.02, 0, bz + dd / 2), box(0.04, H, dd, WHITE(), W / 2 - 0.02, 0, bz + dd / 2), box(W, H, 0.02, mat(0xe9e5dd), 0, 0, bz + 0.01));
      const r = rnd(w * 31 + d * 7 + Math.round((o.x || 0) * 13 + (o.y || 0) * 5));
      for (let i = 0; i < 5; i++) {
        const y = i * 0.45; g.add(box(W, 0.035, dd, WHITE(), 0, y, bz + dd / 2)); if (i === 4) break;
        g.add(box(W - 0.1, 0.012, 0.02, WARM(), 0, y + 0.41, bz + dd - 0.03, false));
        let x = -W / 2 + 0.07; while (x < W / 2 - 0.12) { const bw = 0.04 + r() * 0.04, bh = 0.22 + r() * 0.12; if (r() < 0.18) { g.add(ball(0.07, mat(r() < 0.5 ? 0xe9e4da : 0x5f7f8f, { roughness: 0.3 }), x + 0.08, y + 0.11, bz + dd / 2, 1, 1.4, 1)); x += 0.2; continue; } g.add(box(bw, bh, dd * 0.75, mat(BOOKS[Math.floor(r() * BOOKS.length)], { roughness: 0.8 }), x + bw / 2, y + 0.035, bz + dd / 2)); x += bw + 0.008; }
      }
      break;
    }
    case 'table': {                                        // a glass top on an alloy frame
      const L = W * 0.95, B = Math.min(0.9, D);
      g.add(box(L, 0.03, B, clear(0.45, 0xcfe7ee), 0, 0.74, 0, false), box(L, 0.02, B, ALLOY(), 0, 0.72, 0));
      for (const s of [-1, 1]) g.add(box(0.05, 0.72, B * 0.8, ALLOY(), s * (L / 2 - 0.12), 0, 0));
      g.add(cyl(0.12, 0.12, 0.22, WHITE(), -L * 0.15, 0.77, 0, 16), ball(0.09, mat(0xffd27a, { roughness: 0.5 }), -L * 0.15, 1.02, 0), ball(0.06, LEAF2(), L * 0.2, 0.8, 0.05));
      break;
    }
    case 'chair': shellChair(g, 0, 0, -1); break;          // dining chairs stand south of their table, facing it
    case 'sofa': {                                         // a low modular sofa, pale fabric, a teal and an ochre cushion
      const L = W, B = Math.min(0.9, D + 0.05);
      g.add(box(L, 0.08, B, DARK(), 0, 0, 0), box(L, 0.3, B, FABRIC(), 0, 0.08, 0), box(L, 0.42, 0.2, FABRIC(), 0, 0.38, -B / 2 + 0.1));
      const n = Math.max(2, Math.round(L / 0.6)); for (let i = 0; i < n; i++) g.add(box(L / n - 0.03, 0.12, B - 0.24, LINEN(), -L / 2 + (i + 0.5) * L / n, 0.38, 0.06));
      for (const s of [-1, 1]) g.add(box(0.16, 0.5, B, FABRIC(), s * (L / 2 - 0.08), 0.08, 0));
      g.add(box(0.36, 0.3, 0.1, lit(0x3fbfb2, 0.15), -L / 2 + 0.4, 0.5, -B / 2 + 0.25), box(0.34, 0.28, 0.1, mat(0xd59a3a, { roughness: 0.9 }), L / 2 - 0.4, 0.5, -B / 2 + 0.25));
      break;
    }
    case 'armchair': case 'armchair_big': {               // a lounge chair: a deep seat, a reclined back, alloy legs (slate on the roof, as seen through the glass outside)
      const F = style === 'sky' ? mat(0x3d5a73, { roughness: 0.9 }) : FABRIC();
      const legs = ALLOY(); for (const [dx, dz] of [[-0.3, -0.28], [0.3, -0.28], [-0.3, 0.28], [0.3, 0.28]]) g.add(box(0.035, 0.18, 0.035, legs, dx, 0, dz));
      g.add(box(0.74, 0.22, 0.7, F, 0, 0.18, 0), box(0.62, 0.1, 0.56, LINEN(), 0, 0.4, 0.05));
      const back = box(0.74, 0.62, 0.14, F, 0, 0.3, -0.32); back.rotation.x = -0.22; g.add(back);
      for (const s of [-1, 1]) g.add(box(0.1, 0.3, 0.64, F, s * 0.36, 0.3, 0));
      break;
    }
    case 'tv': {                                           // a media wall: a big dark screen on alloy, a floating white console, a light bar
      const L = w > 1 ? W : 0.9;
      g.add(box(L * 0.95, 0.3, 0.38, WHITE(), 0, 0.25, bz + 0.2), box(L * 0.9, 0.03, 0.03, TEAL(), 0, 0.22, bz + 0.38, false));
      g.add(box(L * 0.85, L * 0.48, 0.05, DARK(), 0, 0.8, bz + 0.03), box(L * 0.82, L * 0.45, 0.01, lit(0x1e4d6a, 0.6), 0, 0.815, bz + 0.06, false));
      g.add(box(L * 0.3, 0.05, 0.01, lit(0x7fe9ff, 1.2), -L * 0.18, 0.9 + L * 0.22, bz + 0.07, false));
      break;
    }
    case 'lamp': {                                         // an arc floor lamp: a marble foot, an alloy arc, a warm globe (lit at night, gently)
      g.add(cyl(0.2, 0.22, 0.06, mat(0xefece6, { roughness: 0.2 }), -0.2, 0, -0.1, 24));
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(-0.2 + Math.sin(t * 1.6) * 0.55, 0.06 + Math.sin(t * 1.9) * 1.95, -0.1)); }
      const arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 6), ALLOY()); arc.castShadow = true; g.add(arc);
      const end = pts[pts.length - 1]; g.add(ball(0.17, mat(0xfff3dc, { emissive: 0xffd9a0, emissiveIntensity: 1.1 }), end.x, end.y - 0.12, end.z));
      const pl = new THREE.PointLight(0xffd9a0, 0, 5, 1.6); pl.position.set(end.x, end.y - 0.3, end.z); pl.userData.peak = 3; g.add(pl); g.userData.lamp = pl;
      break;
    }
    case 'rug': {                                          // a wool rug: mid grey on pale floors (charcoal in the lounge), pale on the roof, with an inlay
      const L = w * 0.96, B = d * 0.96, lounge = style === 'living' && (o.x || 0) >= 15;
      if (o.mat) { g.add(box(L * 0.9, 0.02, B * 0.62, mat(0x2f8f86, { roughness: 1 }), 0, 0.005, 0, false), box(L * 0.9, 0.021, 0.02, mat(0xbfeee6, { roughness: 1 }), 0, 0.006, 0, false)); const roll = cyl(0.07, 0.07, B * 0.6, mat(0x8a6fae, { roughness: 1 }), 0, 0, 0, 12); roll.rotation.x = Math.PI / 2; roll.position.set(L / 2 + 0.05, 0.07, 0); g.add(roll); break; }   // an exercise mat, a second one rolled beside it
      if (o.runner) { g.add(box(L * 0.8, 0.018, B, mat(0x3a3f44, { roughness: 1 }), 0, 0.005, 0, false)); for (const sx of [-1, 1]) g.add(box(0.03, 0.02, B - 0.3, mat(0x3fbfb2, { roughness: 1 }), sx * (L * 0.4 - 0.14), 0.006, 0, false)); break; }   // the hall runner: charcoal, a teal line down each edge
      const wool = mat(style === 'sky' ? 0xe9e4da : lounge ? 0x3a3f44 : 0x8d959c, { roughness: 1 }), edge = mat(style === 'sky' ? 0x3a434b : 0xe9e4da, { roughness: 1 });
      g.add(box(L, 0.018, B, wool, 0, 0.005, 0, false), box(L - 0.16, 0.02, 0.03, edge, 0, 0.006, -B / 2 + 0.12, false), box(L - 0.16, 0.02, 0.03, edge, 0, 0.006, B / 2 - 0.12, false));
      g.add(box(L * 0.5, 0.021, 0.025, mat(0x3fbfb2, { roughness: 1 }), 0, 0.007, 0, false), box(0.025, 0.021, B * 0.5, mat(0x3fbfb2, { roughness: 1 }), 0, 0.007, 0, false));
      break;
    }
    case 'bed': case 'double_bed': case 'quilt_bed': {
      const L = Math.max(D, 1.8), z0 = -L / 2;
      if (style === 'living') {                            // downstairs the cot is a daybed (the villa's bedroom is upstairs)
        const B = kind === 'double_bed' ? 1.3 : W;
        g.add(box(B, 0.12, L, DARK(), 0, 0, 0), box(B, 0.22, L, FABRIC(), 0, 0.12, 0), box(B, 0.04, L * 0.33, SLATE_FAB(), 0, 0.34, L * 0.3));
        const bol = cyl(0.1, 0.1, B - 0.1, LINEN(), 0, 0, 0, 14); bol.rotation.z = Math.PI / 2; bol.position.set(0, 0.44, z0 + 0.18); g.add(bol);
        break;
      }
      const B = kind === 'quilt_bed' ? Math.max(W, 1.2) : W;   // a platform bed: oak base, white linen, a slate throw; the suite bed gets a cedar headboard wall
      g.add(box(B, 0.25, L, OAK(), 0, 0, 0), box(B - 0.06, 0.2, L - 0.1, LINEN(), 0, 0.25, 0.03), box(B - 0.02, 0.06, L * 0.32, SLATE_FAB(), 0, 0.43, L * 0.28));
      for (const s of (B > 0.8 ? [-1, 1] : [0])) g.add(box(B > 0.8 ? B * 0.4 : B * 0.7, 0.12, 0.28, LINEN(), s * B * 0.22, 0.45, z0 + 0.3));
      if (kind === 'quilt_bed' && style === 'suite') {
        const hw = Math.min(2.4, B + 0.5);
        g.add(wbox(hw, 2.35, 0.08, CEDAR(), 0, 0, z0 - 0.04), box(B + 0.1, 0.9, 0.1, FABRIC(), 0, 0.45, z0 + 0.03), box(hw, 0.02, 0.04, WARM(), 0, 2.35, z0, false));
        for (const s of [-1, 1]) pendant(g, s * (B / 2 + 0.25), 1.45, z0 + 0.35);
      } else g.add(box(B + 0.1, 1.15, 0.12, mat(0xcfc9be, { roughness: 0.95 }), 0, 0.12, z0 + 0.02), box(B + 0.14, 0.03, 0.03, TEAL(), 0, 1.25, z0 - 0.02, false));
      break;
    }
    case 'wardrobe': {                                     // floor to ceiling white, a teal pull; upstairs a mirror door
      g.add(box(W, 2.35, 0.6, WHITE(), 0, 0, bz + 0.3), box(0.025, 0.9, 0.02, TEAL(), 0.03, 0.8, bz + 0.62), box(0.012, 2.2, 0.01, DARK(), 0, 0.08, bz + 0.605));
      if (style !== 'living') g.add(box(W * 0.45, 2.1, 0.01, mat(0xcfe0ea, { roughness: 0.08, metalness: 0.25, emissive: 0x9fc4d4, emissiveIntensity: 0.25 }), -W * 0.24, 0.12, bz + 0.605));
      break;
    }
    case 'desk': {                                         // a floating white desk, a slim screen, a shell chair
      g.add(box(W * 0.95, 0.05, 0.55, WHITE(), 0, 0.72, bz + 0.3), box(0.04, 0.72, 0.5, ALLOY(), -W * 0.44, 0, bz + 0.3), box(0.04, 0.72, 0.5, ALLOY(), W * 0.44, 0, bz + 0.3));
      g.add(box(0.5, 0.32, 0.02, DARK(), 0, 0.85, bz + 0.12), box(0.47, 0.29, 0.005, lit(0x9fd4ff, 0.7), 0, 0.865, bz + 0.135, false), box(0.12, 0.08, 0.06, ALLOY(), 0, 0.77, bz + 0.1));
      g.add(box(0.24, 0.01, 0.17, mat(0xfaf6ee), W * 0.22, 0.77, bz + 0.38), cyl(0.015, 0.015, 0.14, mat(0x3d5a73), W * 0.3, 0.775, bz + 0.38, 6));
      shellChair(g, 0, bz + 0.75, -1);
      break;
    }
    case 'side_table': {                                   // a nightstand: white, an oak top, the alarm clock's glowing face
      g.add(box(0.48, 0.48, 0.42, WHITE(), 0, 0, 0), box(0.5, 0.03, 0.44, OAK(), 0, 0.48, 0), box(0.4, 0.008, 0.01, DARK(), 0, 0.26, 0.211));
      g.add(box(0.16, 0.09, 0.07, DARK(), 0.06, 0.51, 0), box(0.13, 0.06, 0.005, lit(0x7fe9ff, 1.8), 0.06, 0.525, 0.036, false));
      break;
    }
    case 'tea_table': {                                    // a round glass coffee table on an alloy ring
      g.add(cyl(0.42, 0.42, 0.025, clear(0.5, 0xcfe7ee), 0, 0.42, 0, 32), cyl(0.3, 0.3, 0.04, ALLOY(), 0, 0, 0, 24), cyl(0.03, 0.03, 0.4, ALLOY(), 0, 0.02, 0, 8));
      g.add(cyl(0.05, 0.04, 0.08, WHITE(), 0.1, 0.445, 0.05, 12), cyl(0.05, 0.04, 0.08, WHITE(), -0.08, 0.445, -0.06, 12));
      break;
    }
    case 'calendar_board': {                               // a wall screen showing the month
      const t = canvasTex('calendar', 256, calendarPaint);
      if (t && !M.has('calscreen')) M.set('calscreen', new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.8 }));
      g.add(box(0.86, 0.6, 0.04, ALLOY(), 0, 1.15, bz + 0.02), box(0.8, 0.54, 0.01, t ? M.get('calscreen') : lit(0x1e4d6a, 0.6), 0, 1.18, bz + 0.045, false));
      break;
    }
    case 'home_door': {                                    // a sliding glass door in an alloy frame, a teal band over it
      g.add(box(0.1, 2.3, 0.18, ALLOY(), -0.42, 0, bz + 0.05), box(0.1, 2.3, 0.18, ALLOY(), 0.42, 0, bz + 0.05), box(0.94, 0.1, 0.18, ALLOY(), 0, 2.3, bz + 0.05));
      g.add(box(0.74, 2.25, 0.04, clear(0.45, 0xbfe0ea), 0, 0.03, bz + 0.07), box(0.02, 0.6, 0.05, ALLOY(), 0.3, 0.9, bz + 0.1), box(0.96, 0.05, 0.2, TEAL(), 0, 2.4, bz + 0.05, false));
      break;
    }
    case 'cellar_hatch': {                                 // a glass floor panel in an alloy frame, the cellar's amber light below
      g.add(box(0.9, 0.02, 0.9, lit(0xffb35c, 0.45), 0, 0, 0, false), box(0.92, 0.03, 0.92, clear(0.5, 0xe8f2f4), 0, 0.012, 0, false));
      for (const [x, z, a, b] of [[0, -0.46, 0.96, 0.05], [0, 0.46, 0.96, 0.05], [-0.46, 0, 0.05, 0.96], [0.46, 0, 0.05, 0.96]]) g.add(box(a, 0.04, b, ALLOY(), x, 0, z, false));
      break;
    }
    case 'fireplace': {                                    // a low bio-fire: a white slab, a dark glass box, a ribbon of flame (kept clear of the TV beside it)
      const fx = -0.2;
      g.add(box(0.85, 0.5, 0.5, WHITE(), fx, 0, bz + 0.25), box(0.7, 0.24, 0.02, mat(0x101418, { roughness: 0.05, metalness: 0.5 }), fx, 0.14, bz + 0.51));
      g.add(box(0.55, 0.12, 0.05, lit(0xff8a3a, 2.2), fx, 0.16, bz + 0.45, false), box(0.4, 0.08, 0.04, lit(0xffd36a, 2.5), fx, 0.2, bz + 0.47, false));
      const pl = new THREE.PointLight(0xffa050, 3, 5, 1.6); pl.position.set(fx, 0.5, bz + 0.8); g.add(pl);
      break;
    }
    case 'dresser': {                                      // a low white chest of drawers, an oak top
      g.add(box(W * 0.95, 0.8, 0.48, WHITE(), 0, 0, bz + 0.24), box(W * 0.97, 0.03, 0.5, OAK(), 0, 0.8, bz + 0.25));
      for (const y of [0.27, 0.53]) g.add(box(W * 0.9, 0.008, 0.01, DARK(), 0, y, bz + 0.485));
      g.add(box(0.2, 0.02, 0.02, TEAL(), 0, 0.68, bz + 0.49));
      break;
    }
    case 'big_plant': plant(g, 0, 0, 1.25, 1.35); break;
    case 'plantpot': plant(g, 0, 0, 0.85, 0.9); break;
    case 'hanging_plant': {                                // a white globe pot on three fine cables, trailing leaves
      g.add(ball(0.18, WHITE(), 0, 1.9, 0, 1, 0.8, 1)); for (const a of [0, 2.1, 4.2]) g.add(box(0.006, 0.9, 0.006, ALLOY(), Math.cos(a) * 0.12, 1.95, Math.sin(a) * 0.12, false));
      for (let i = 0; i < 7; i++) { const a = i * 0.9, l = ball(0.5, i % 2 ? LEAF() : LEAF2(), Math.cos(a) * 0.15, 1.65, Math.sin(a) * 0.15, 0.06, 0.45, 0.12); l.rotation.set(Math.sin(a) * 0.3, a, Math.cos(a) * 0.3); g.add(l); }
      break;
    }
    case 'coat_rack': {                                    // an alloy valet stand with a linen coat and a slate jacket
      g.add(cyl(0.15, 0.17, 0.04, ALLOY(), 0, 0, 0, 20), cyl(0.015, 0.015, 1.7, ALLOY(), 0, 0.04, 0, 8), box(0.5, 0.02, 0.02, ALLOY(), 0, 1.55, 0));
      g.add(box(0.36, 0.8, 0.06, LINEN(), -0.12, 0.75, 0.02), box(0.34, 0.7, 0.06, SLATE_FAB(), 0.13, 0.85, -0.02));
      break;
    }
    case 'crate': {                                        // an alloy storage case: ribbed, a teal latch
      const s = o.scale || 1; g.add(box(0.7 * s, 0.5 * s, 0.5 * s, ALLOY(), 0, 0, 0)); for (const x of [-0.25, 0.25]) g.add(box(0.03 * s, 0.52 * s, 0.52 * s, DARK(), x * s, 0, 0));
      g.add(box(0.12 * s, 0.05 * s, 0.02 * s, TEAL(), 0, 0.35 * s, 0.26 * s));
      break;
    }
    case 'lantern': {                                      // a light column: frosted glass on an alloy foot
      g.add(cyl(0.16, 0.18, 0.08, ALLOY(), 0, 0, 0, 20), cyl(0.09, 0.09, 1.3, mat(0xfff3e0, { emissive: style === 'spa' ? 0xbff6ff : 0xffc878, emissiveIntensity: 1.2, transparent: true, opacity: 0.92 }), 0, 0.08, 0, 20), cyl(0.11, 0.11, 0.04, ALLOY(), 0, 1.38, 0, 20));
      const pl = new THREE.PointLight(style === 'spa' ? 0xcff8ff : 0xffc878, 1.0, 4, 1.6); pl.position.y = 0.9; g.add(pl);
      break;
    }
    case 'wine_rack': {                                    // a backlit wine wall: a dark frame, amber glow, rows of bottles behind glass
      const L = W, H = 2.2, fr = mat(0x1a1d20, { roughness: 0.4 });
      g.add(box(L, H, 0.03, fr, 0, 0, bz + 0.015), box(0.06, H, 0.38, fr, -L / 2 + 0.03, 0, bz + 0.19), box(0.06, H, 0.38, fr, L / 2 - 0.03, 0, bz + 0.19), box(L, 0.08, 0.38, fr, 0, 0, bz + 0.19), box(L, 0.08, 0.38, fr, 0, H - 0.08, bz + 0.19));
      g.add(box(L - 0.12, H - 0.15, 0.01, lit(0xffb35c, 0.9), 0, 0.08, bz + 0.035, false));
      const bottle = new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), bm = mat(0x1f3a2a, { roughness: 0.15, metalness: 0.3 });
      const cols = Math.floor((L - 0.2) / 0.11), rows = 9, im = new THREE.InstancedMesh(bottle, bm, cols * rows), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
      let k = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) im.setMatrixAt(k++, m4.compose(new THREE.Vector3(-L / 2 + 0.15 + c * 0.11, 0.18 + r * 0.22, bz + 0.2), q, one));
      g.add(im, box(L - 0.06, H - 0.1, 0.02, clear(0.15, 0xffffff), 0, 0.05, bz + 0.35, false));
      break;
    }
    case 'cheese_shelf': {                                 // a glass-fronted climate cabinet, cheeses on lit shelves
      const A = ALLOY(), cw = W * 0.9;
      g.add(box(cw, 2.0, 0.03, A, 0, 0, bz + 0.015), box(0.05, 2.0, 0.5, A, -cw / 2 + 0.025, 0, bz + 0.25), box(0.05, 2.0, 0.5, A, cw / 2 - 0.025, 0, bz + 0.25), box(cw, 0.1, 0.5, A, 0, 0, bz + 0.25), box(cw, 0.1, 0.5, A, 0, 1.9, bz + 0.25));
      g.add(box(W * 0.8, 1.8, 0.01, lit(0xe8f6ff, 0.5), 0, 0.1, bz + 0.035, false));
      for (const y of [0.35, 0.85, 1.35]) { g.add(box(W * 0.8, 0.02, 0.42, clear(0.6, 0xffffff), 0, y, bz + 0.25, false)); for (const x of [-0.22, 0, 0.22]) g.add(cyl(0.09, 0.09, 0.08, mat(0xe8c25a, { roughness: 0.7 }), x * W, y + 0.02, bz + 0.25, 16)); }
      g.add(box(W * 0.84, 1.86, 0.02, clear(0.2, 0xffffff), 0, 0.07, bz + 0.51, false), box(0.03, 0.6, 0.03, ALLOY(), W * 0.36, 0.8, bz + 0.53), box(0.18, 0.06, 0.01, lit(0x7fe9ff, 1.6), 0, 1.92, bz + 0.52, false));
      break;
    }
    case 'water_tank': {                                   // a sleek filtration column: white, alloy bands, a glass sight tube with a lit water line
      const r = Math.min(W, D) * 0.3; g.add(cyl(r, r, 1.6, WHITE(), 0, 0, 0, 28), cyl(r + 0.01, r + 0.01, 0.03, TEAL(), 0, 1.6, 0, 28));
      for (const y of [0.25, 1.35]) g.add(cyl(r + 0.02, r + 0.02, 0.05, ALLOY(), 0, y, 0, 28));
      g.add(cyl(0.03, 0.03, 1.2, clear(0.4), 0, 0.2, r + 0.04, 8), cyl(0.022, 0.022, 0.72, lit(0x3fd6c6, 1.2), 0, 0.2, r + 0.04, 8));
      break;
    }
    case 'battery_wall': {                                 // dark glass cells showing their charge, on an alloy plinth
      g.add(box(W, 0.12, 0.4, ALLOY(), 0, 0, bz + 0.2), box(W, 1.9, 0.12, mat(0x151a1f, { roughness: 0.1, metalness: 0.3 }), 0, 0.12, bz + 0.08));
      for (let i = 0; i < 8; i++) { const hh = 1.5 * (0.4 + ((i * 37) % 7) / 10); g.add(box(0.06, hh, 0.01, lit(0x3fd6c6, 1.4), -W / 2 + 0.15 + i * (W - 0.3) / 7, 0.3, bz + 0.145, false)); }
      break;
    }
    case 'fan_tower': {                                    // an air unit: a white column, a dark grille, a lit ring
      const u = new THREE.Group(); u.add(box(0.6, 1.6, 0.45, WHITE(), 0, 0, 0)); const gr = cyl(0.22, 0.22, 0.02, DARK(), 0, 0, 0, 24); gr.rotation.x = Math.PI / 2; gr.position.set(0, 1.0, 0.23); u.add(gr);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 6, 32), TEAL()); ring.position.set(0, 1.0, 0.235); u.add(ring); u.scale.setScalar(o.scale || 1); g.add(u);
      break;
    }
    case 'hydro_tower': {                                  // a grow column: rings of greens under pink-white grow light
      g.add(cyl(0.12, 0.12, 2.0, WHITE(), 0, 0, 0, 16), cyl(0.3, 0.3, 0.06, ALLOY(), 0, 0, 0, 20));
      for (let i = 0; i < 5; i++) { const y = 0.3 + i * 0.35; g.add(cyl(0.22, 0.2, 0.1, WHITE(), 0, y, 0, 16)); for (let k = 0; k < 6; k++) { const a = k * 1.05 + i; g.add(ball(0.07, i % 2 ? LEAF() : LEAF2(), Math.cos(a) * 0.2, y + 0.14, Math.sin(a) * 0.2, 1, 0.7, 1)); } }
      g.add(box(0.03, 1.8, 0.03, lit(0xff8ad8, 0.8), 0.32, 0.15, 0.1, false));
      const pl = new THREE.PointLight(0xff9ade, 1, 3, 1.6); pl.position.set(0.3, 1.2, 0.3); g.add(pl);
      break;
    }
    case 'hot_tub': {                                      // a spa pool: a thin stone rim with white coping, glowing aqua water, lights below, a teak duckboard
      const L = w * 0.96, B = d * 0.96;
      g.add(box(L, 0.42, 0.1, STONE(), 0, 0, -B / 2 + 0.05), box(L, 0.42, 0.1, STONE(), 0, 0, B / 2 - 0.05), box(0.1, 0.42, B, STONE(), -L / 2 + 0.05, 0, 0), box(0.1, 0.42, B, STONE(), L / 2 - 0.05, 0, 0));
      for (const [x, z, a, b] of [[0, -B / 2 + 0.05, L + 0.04, 0.14], [0, B / 2 - 0.05, L + 0.04, 0.14], [-L / 2 + 0.05, 0, 0.14, B], [L / 2 - 0.05, 0, 0.14, B]]) g.add(box(a, 0.03, b, WHITE(), x, 0.42, z));
      g.add(box(L - 0.2, 0.3, B - 0.2, mat(0x2a8a9a, { roughness: 0.2 }), 0, 0, 0), box(L - 0.2, 0.02, B - 0.2, mat(0x7fe7f0, { emissive: 0x3fd6d6, emissiveIntensity: 0.9, transparent: true, opacity: 0.85, roughness: 0.05 }), 0, 0.33, 0, false));
      for (const [x, z] of [[-L / 4, -B / 2 + 0.11], [L / 4, -B / 2 + 0.11], [-L / 4, B / 2 - 0.11], [L / 4, B / 2 - 0.11]]) g.add(cyl(0.04, 0.04, 0.01, lit(0xbff6ff, 2), x, 0.15, z, 12));
      g.add(box(L, 0.03, 0.5, OAK(), 0, 0, B / 2 + 0.25)); for (let i = 1; i < 6; i++) g.add(box(L, 0.036, 0.01, DARK(), 0, 0, B / 2 + i * 0.083, false));
      const pl = new THREE.PointLight(0x6ff0f0, 2.2, 3, 1.6); pl.position.set(0, 0.8, 0); g.add(pl);
      break;
    }
    case 'spa_lounger': {                                  // a white lounger by the spa, a rolled towel
      g.add(box(W * 0.95, 0.3, 0.6, WHITE(), 0, 0, 0), box(W * 0.6, 0.06, 0.52, FABRIC(), W * 0.15, 0.3, 0));
      const bk = box(W * 0.32, 0.06, 0.52, FABRIC(), 0, 0, 0); bk.rotation.z = -0.5; bk.position.set(-W * 0.3, 0.42, 0); g.add(bk);
      const tw = cyl(0.07, 0.07, 0.45, LINEN(), 0, 0, 0, 12); tw.rotation.x = Math.PI / 2; tw.position.set(W * 0.38, 0.42, 0); g.add(tw);
      break;
    }
    case 'sky_lounge': {                                   // a long low sofa against the sky room's back glass, slate as seen from outside
      const F = mat(0x3d5a73, { roughness: 0.9 });
      g.add(box(W, 0.1, 0.9, DARK(), 0, 0, 0), box(W, 0.3, 0.86, F, 0, 0.1, 0), box(W, 0.45, 0.22, F, 0, 0.4, -0.33));
      const n = Math.max(2, Math.round(W / 0.8)); for (let i = 0; i < n; i++) g.add(box(W / n - 0.04, 0.1, 0.6, LINEN(), -W / 2 + (i + 0.5) * W / n, 0.4, 0.08));
      g.add(box(0.36, 0.3, 0.1, mat(0xd59a3a, { roughness: 0.9 }), -W / 2 + 0.4, 0.5, -0.18), box(0.36, 0.3, 0.1, LINEN(), W / 2 - 0.4, 0.5, -0.18));
      break;
    }
    case 'deck_planter': {                                 // the roof garden's cedar planter: grasses and a small olive tree
      g.add(wbox(W, 0.5, 0.7, CEDAR(), 0, 0, 0), box(W - 0.08, 0.04, 0.62, mat(0x4a3a2a, { roughness: 1 }), 0, 0.48, 0));
      for (let i = 0; i < 7; i++) { const l = ball(0.5, LEAF2(), -W / 2 + 0.25 + i * (W - 0.5) / 6, 0.75, (i % 2 ? 0.12 : -0.12), 0.05, 0.5, 0.12); l.rotation.z = (i % 3 - 1) * 0.3; g.add(l); }
      g.add(cyl(0.04, 0.06, 0.9, OAK(), W * 0.28, 0.5, 0, 8), ball(0.35, LEAF(), W * 0.28, 1.55, 0, 1.2, 0.8, 1.1), ball(0.25, LEAF2(), W * 0.28 + 0.2, 1.45, 0.1));
      break;
    }
    case 'fire_bowl': {                                    // a round fire bowl on the deck, lit warm
      g.add(cyl(0.45, 0.35, 0.35, DARK(), 0, 0, 0, 24), cyl(0.38, 0.38, 0.02, lit(0xff8a3a, 2.2), 0, 0.33, 0, 24), cyl(0.2, 0.2, 0.05, lit(0xffd36a, 2.5), 0, 0.34, 0, 16));
      const pl = new THREE.PointLight(0xffa050, 2, 5, 1.6); pl.position.y = 0.8; g.add(pl);
      break;
    }
    default: if (!EXTRA[kind]) return null; EXTRA[kind](g, o, style, w, d);
  }
  if (o.eastWall && !o.rot) g.rotation.y = -Math.PI / 2;   // a piece moved out to the east wall faces into the room
  return g;
}
// The cellar's casks keep their model (and their act) but get a darker stain and a black steel cradle in the villa.
export function caskLuxe(model) {
  model.traverse((m) => { if (!m.isMesh || !m.material) return; const c = (q) => { const n = q.clone(); if (n.color) n.color.multiplyScalar(0.62); n.roughness = 0.55; return n; }; m.material = Array.isArray(m.material) ? m.material.map(c) : c(m.material); });
}
export function caskCradle() { const g = new THREE.Group(); for (const x of [-0.28, 0.28]) g.add(box(0.05, 0.12, 0.7, DARK(), x, 0, 0)); g.add(box(0.62, 0.02, 0.05, lit(0xffb35c, 0.8), 0, 0.01, 0.36, false)); return g; }
