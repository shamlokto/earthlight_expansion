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

const FLOOR_STYLE = { house: 'living', house_back: 'suite', villa_deck: 'sky', cellar: 'cellar', villa_b2: 'spa' };
// The villa style of a map, or null: only the villa's floors, and only once the villa is built.
export const villaStyle = (mapId, flags = {}) => (flags.home_5 && FLOOR_STYLE[mapId]) || null;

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
    const feat = W >= 21 ? [20.9, 25.1] : null;            // the lounge's cedar feature wall (stage 5: 21 wide or more)
    for (let i = 2; i < n; i += 3) { const x = i * seg; if (feat && x > feat[0] - 1) break; R.add(wbox(1.1, HH, 0.08, cedar, x, 0, 0.13)); }   // full-height cedar piers on mullion lines, as by the front door
    if (feat) { const fw = Math.min(W, feat[1]) - feat[0], fx = feat[0] + fw / 2; R.add(wbox(fw, HH, 0.08, cedar, fx, 0, 0.13), box(fw, 0.03, 0.04, TEAL(), fx, HH - 0.08, 0.19, false), box(fw, 0.02, 0.06, WARM(), fx, 0.02, 0.2, false)); }
    lightLine(R, W, H, HH - 0.06, TEAL()); lightLine(R, W, H, 0.02, lit(0xfff1d6, 0.9), 0.03);
    if (W >= 18) for (const dx of [-0.45, 0, 0.45]) R.add(box(0.01, 1.0, 0.01, DARK(), 16 + dx, 1.9, 3.5, false), cyl(0.12, 0.1, 0.25, WHITE(), 16 + dx, 1.65, 3.5), cyl(0.09, 0.09, 0.01, lit(0xffd9a0, 1.6), 16 + dx, 1.64, 3.5));   // pendants over the island
    for (let x = 3; x < W; x += 6) lamps.push([x, 2.7, H * 0.45, 0xffffff, 3]);
  } else if (style === 'suite') {                          // the upper storey's tall windows, knee to ceiling, between alloy mullions
    floorPlane(R, 'oak', 0, 0, W, H);
    threeWalls(R, W, [[0, 0.5, CLAD()], [0.5, 2.35, 'glass'], [2.35, HH, CLAD()]], o, H);
    const sheer = mat(0xfbf8f2, { roughness: 1, transparent: true, opacity: 0.85 });
    for (const z of [0.4, H - 0.4]) for (const x of [0.14, W - 0.14]) R.add(box(0.06, 2.3, 0.5, sheer, x, 0.5, z));   // sheer curtains gathered at the corners
    R.add(box(0.5, 2.3, 0.06, sheer, W - 0.6, 0.5, 0.14), box(0.5, 2.3, 0.06, sheer, 0.6, 0.5, 0.14));
    lightLine(R, W, H, HH - 0.06, TEAL());
    rail(R, W + 0.3, 0.7, W / 2, H + 0.25); R.add(box(W + 0.5, 0.22, 0.6, ALLOY(), W / 2, -0.22, H + 0.25));   // the balcony: glass rail on the alloy lip seen outside
    lamps.push([W * 0.3, 2.6, H * 0.4, 0xfff0dc, 3], [W * 0.75, 2.6, H * 0.4, 0xfff0dc, 3]);
  } else if (style === 'sky') {                            // the sky room (glass box at the back, as on the roof) and the open deck before it
    const RZ = Math.min(4.5, H - 2); o.high = true;
    floorPlane(R, 'sky', 0, 0, W, H); floorPlane(R, 'oak', 0, 0, W, RZ, 0.007);
    threeWalls(R, W, [[0, 0.12, ALLOY()], [0.12, 2.3, 'glass'], [2.3, 2.48, ALLOY()]], o, RZ);
    R.add(box(W + 0.24, 0.05, 0.05, TEAL(), W / 2, 2.48, 0.02, false), box(0.05, 0.05, RZ, TEAL(), 0.02, 2.48, RZ / 2, false), box(0.05, 0.05, RZ, TEAL(), W - 0.02, 2.48, RZ / 2, false));
    for (const x of [0, W]) R.add(box(0.14, 2.48, 0.14, ALLOY(), x, 0, RZ));   // the frame's front posts, at the sides only
    R.add(box(W + 0.2, 0.12, 0.2, ALLOY(), W / 2, 2.36, RZ), box(W, 0.02, 0.05, TEAL(), W / 2, 2.34, RZ, false));   // the fascia over the room's open front
    for (const x of [0, W]) rail(R, H - RZ, 0.8, x, (RZ + H) / 2, 'z');   // the deck's glass rail down both sides
    rail(R, W + 0.3, 0.8, W / 2, H + 0.25);
    backdrop(R, o, H + 8, -3.5, H / 2 + 2, Math.PI / 2); backdrop(R, o, H + 8, W + 3.5, H / 2 + 2, -Math.PI / 2);   // sky beyond the open sides
    lamps.push([W / 2, 2.3, RZ / 2, 0xffffff, 2.5], [W / 2, 2.0, (RZ + H) / 2, 0xfff0dc, 1.5]);
  } else if (style === 'cellar') {                         // the wine cellar: fluted charcoal stone, the vents as a cool louvre, an amber cove
    floorPlane(R, 'cellar', 0, 0, W, H);
    threeWalls(R, W, [[0, 0.25, DARK()], [0.25, 2.3, 'flutes'], [2.3, HH, texOr('home_alloy_panel', 0x5c6369, 3, { color: 0x6a7076, roughness: 0.45, metalness: 0.2 })]], { ...o, stone: mat(0x30353a, { roughness: 0.55, metalness: 0.1 }), stone2: mat(0x3a4045, { roughness: 0.5 }) }, H);
    R.add(box(W, 0.04, 0.12, lit(0xffb35c, 0.8), W / 2, 2.28, 0.08, false));   // the amber cove under the top band
    const louvre = (x0, x1) => { const len = x1 - x0, cx = (x0 + x1) / 2; R.add(box(len, 0.26, 0.01, VENT(), cx, 2.0, 0.07, false)); for (let i = 0; i < 4; i++) R.add(box(len, 0.015, 0.05, DARK(), cx, 2.02 + i * 0.07, 0.1)); };
    louvre(0.3, 3.9); louvre(6.1, W - 0.3);                // the vents seen outside, as a lit louvre high on the back wall, clear of the wine wall
    if (flags.cellar_racks) for (const x of [0.25, W - 0.25]) R.add(box(0.04, 0.02, 3.2, lit(0xffb35c, 1.2), x, 0.02, 3.5, false));   // a grazing light under each side row of casks
    lamps.push([W * 0.25, 2.7, 1.0, 0xffb060, 3], [W * 0.75, 2.7, 1.0, 0xffb060, 3]);
  } else if (style === 'spa') {                            // plant room and spa: stone, alloy panel, a living wall, a rain wall by the pool
    floorPlane(R, 'spa', 0, 0, W, H);
    threeWalls(R, W, [[0, 0.9, STONE()], [0.9, 0.98, lit(0x3fd6c6, 0.8)], [0.98, 2.25, CLAD()], [2.25, HH, mat(0xe4e7e5, { roughness: 0.85 })]], o, H);
    R.add(box(W * 0.55, 0.18, 0.25, VENT(), W * 0.3, 2.6, 0.13, false), box(W * 0.55 + 0.1, 0.06, 0.3, ALLOY(), W * 0.3, 2.78, 0.15));   // the vent duct rising to the slots outside
    const lw = H - 1.2;                                     // the living wall (west) in a dark frame, with its grow light and downlights
    R.add(box(0.06, 2.3, lw + 0.12, DARK(), 0.03, 0.45, H / 2), wbox(0.1, 2.2, lw, texOr('home_roof_planter', 0x4f8a3a, 1.2), 0.08, 0.5, H / 2));
    R.add(box(0.12, 0.05, lw, lit(0xff8ad8, 0.8), 0.1, 2.8, H / 2, false)); for (const z of [H / 2 - lw / 3, H / 2, H / 2 + lw / 3]) R.add(cyl(0.07, 0.07, 0.01, lit(0xfff1d6, 1.0), 0.3, 2.85, z));
    const rz = Math.min(4.0, H - 2);                        // the rain wall on the east wall beside the pool, a stone ledge before it
    R.add(box(0.05, 1.7, 2.2, lit(0x7fe7f0, 0.55), W - 0.03, 1.0, rz, false), box(0.3, 0.08, 2.4, STONE(), W - 0.15, 0.55, rz), box(0.02, 0.02, 2.4, lit(0x3fd6c6, 1.2), W - 0.31, 0.6, rz, false));
    for (let i = 0; i < 9; i++) R.add(box(0.02, 1.65, 0.025, mat(0xffffff, { transparent: true, opacity: 0.35 }), W - 0.07, 1.02, rz - 0.88 + i * 0.22, false));
    lightLine(R, W, H, HH - 0.06, lit(0xe8fbff, 1.1), 0.04);
    lamps.push([W * 0.3, 2.5, H * 0.4, 0xffffff, 3], [W - 1.2, 2.4, rz, 0x8ff0e8, 2], [1.0, 2.2, H / 2, 0xff9ade, 0.8]);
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
export const VILLA_KINDS = new Set(['storage_box', 'fridge', 'kitchen', 'counter', 'oven', 'shelf', 'table', 'chair', 'sofa', 'armchair', 'armchair_big', 'tv', 'lamp', 'rug',
  'bed', 'double_bed', 'quilt_bed', 'wardrobe', 'desk', 'side_table', 'tea_table', 'calendar_board', 'home_door', 'cellar_hatch', 'fireplace', 'dresser', 'big_plant', 'plantpot',
  'crate', 'lantern', 'wine_rack', 'cheese_shelf', 'water_tank', 'fan_tower', 'hydro_tower', 'hot_tub', 'coat_rack', 'hanging_plant', 'battery_wall', 'villa_lift',
  'sky_lounge', 'deck_planter', 'fire_bowl', 'spa_lounger']);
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
      const L = w * 0.96, B = d * 0.96, lounge = style === 'living' && (o.x || 0) >= 21;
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
      g.add(box(L, 0.03, 0.5, OAK(), 0, 0, B / 2 + 0.25)); for (let i = 1; i < 6; i++) g.add(box(L, 0.032, 0.01, DARK(), 0, 0, B / 2 + i * 0.083, false));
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
    case 'villa_lift': {                                   // the glass lift shaft seen outside, standing on this floor: alloy posts, a teal ring, the lit car floor
      g.add(cyl(0.45, 0.45, 2.85, clear(0.3), 0, 0, 0, 22), cyl(0.5, 0.5, 0.1, ALLOY(), 0, 2.8, 0, 22), cyl(0.51, 0.51, 0.04, TEAL(), 0, 2.9, 0, 22), cyl(0.42, 0.42, 0.04, lit(0xfff2c0, 0.6), 0, 0.01, 0, 22));
      for (const a of [Math.PI / 4, Math.PI * 3 / 4, Math.PI * 5 / 4, Math.PI * 7 / 4]) g.add(box(0.05, 2.85, 0.05, ALLOY(), Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46));
      g.add(box(0.04, 1.2, 0.04, ALLOY(), 0.58, 0, 0.3), box(0.1, 0.2, 0.04, lit(0x7ff0e0, 1.6), 0.58, 1.0, 0.33, false));
      break;
    }
    default: return null;
  }
  if (o.eastWall && !o.rot) g.rotation.y = -Math.PI / 2;   // a piece moved out to the east wall faces into the room
  return g;
}
// The cellar's casks keep their model (and their act) but get a darker stain and a black steel cradle in the villa.
export function caskLuxe(model) {
  model.traverse((m) => { if (!m.isMesh || !m.material) return; const c = (q) => { const n = q.clone(); if (n.color) n.color.multiplyScalar(0.62); n.roughness = 0.55; return n; }; m.material = Array.isArray(m.material) ? m.material.map(c) : c(m.material); });
}
export function caskCradle() { const g = new THREE.Group(); for (const x of [-0.28, 0.28]) g.add(box(0.05, 0.12, 0.7, DARK(), x, 0, 0)); g.add(box(0.62, 0.02, 0.05, lit(0xffb35c, 0.8), 0, 0.01, 0.36, false)); return g; }
