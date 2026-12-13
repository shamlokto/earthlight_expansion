// Sato's Harvest: the Eden villa from the inside (2026-12-13, owner: "The inner decor should be matching the external. Glass wall
// vs glass wall and so on. The B1, B2, L2, L3 should be high end as a major futuristic villa"). Once the villa stands (flag home_5)
// its five floors drop the farmhouse's planks and rock for what the shell shows outside (futurehome.js villa_shell):
//   level 1 (house)       white alloy walls, the same glass window band as outside, cedar panels, teal light lines, pale stone floor
//   level 2 (house_back)  tall glass from knee to ceiling between alloy mullions, as the outside's upper storey, light oak floor
//   level 3 (villa_deck)  the glass sky room on its alloy frame, cedar deck boards, nothing but sky round it
//   B1 (cellar)           a wine cellar: dark slate, charcoal stone, the cool lit slots of the vents seen outside, amber light
//   B2 (villa_b2)         plant room and spa: pale stone, a living wall under grow light, a lit spa pool, a teal glow band
// and the everyday furniture (cabinets, fridges, kitchen, beds, sofas, tables, lamps...) comes in villa versions built from
// shapes. The pieces Sato chose or was given (aquarium, piano, trophy, telescope, pictures, village decor) stay as they are.
// Rules and maps are untouched: same tiles, same props, same acts; only how they are drawn changes (world.js asks here).
import * as THREE from 'three';
import { has, tex } from './art.js';

const FLOOR_STYLE = { house: 'living', house_back: 'suite', villa_deck: 'sky', cellar: 'cellar', villa_b2: 'spa' };
// The villa style of a map, or null: only the villa's floors, and only once the villa is built.
export const villaStyle = (mapId, flags = {}) => (flags.home_5 && FLOOR_STYLE[mapId]) || null;

const M = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.1, ...o })); return M.get(k); };
const lit = (c, i = 1.3) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
const clear = (op = 0.25, c = 0xd6eef6) => mat(c, { transparent: true, opacity: op, roughness: 0.05, metalness: 0.2, depthWrite: false });
const WHITE = () => mat(0xf2f3f1, { roughness: 0.28, metalness: 0.05 }), ALLOY = () => mat(0xdfe4e8, { roughness: 0.3, metalness: 0.55 });
const DARK = () => mat(0x262c32, { roughness: 0.35, metalness: 0.3 }), STEEL = () => mat(0xc4cacf, { roughness: 0.25, metalness: 0.7 });
const OAK = () => mat(0xc8a27a, { roughness: 0.6 }), STONE = () => mat(0xe8e4dc, { roughness: 0.22, metalness: 0.05 });
const LINEN = () => mat(0xf5f1ea, { roughness: 0.95 }), FABRIC = () => mat(0xd8d4cc, { roughness: 0.95 }), SLATE_FAB = () => mat(0x8e9aa5, { roughness: 0.95 });
const TEAL = () => lit(0x3fd6c6, 1.4), WARM = () => lit(0xffd9a0, 1.2), LEAF = () => mat(0x3f7f45, { roughness: 0.8 }), LEAF2 = () => mat(0x5a9a52, { roughness: 0.8 });
const CEDAR = () => (has('textures/home_cedar_cladding') ? texMat('home_cedar_cladding', 0xffffff, 1.2, { roughness: 0.75 }) : mat(0xa86f42, { roughness: 0.8 }));
const CLAD = () => (has('textures/home_alloy_panel') ? texMat('home_alloy_panel', 0xffffff, 3, { roughness: 0.4, metalness: 0.12 }) : mat(0xeef1f3, { roughness: 0.4 }));
// a painted texture that repeats every `size` world units on a wall built by wallRun (its UVs are in world units)
function texMat(slot, c, size, o = {}) {
  const k = 'tex|' + slot + '|' + size; if (M.has(k)) return M.get(k);
  const t = tex(slot, { repeat: 1 }).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: t, color: c, ...o }); M.set(k, m); return m;
}
function box(w, h, d, m, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = shadow && !m.transparent; o.receiveShadow = true; return o; }
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 18) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = !m.transparent; o.receiveShadow = true; return o; }
function ball(r, m, x, y, z, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
// a box whose UVs run in world units, so a texture keeps its size however long the wall
function wbox(w, h, d, m, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const j = f * 4 + i; uv.setXY(j, uv.getX(j) * dims[f][0], uv.getY(j) * dims[f][1]); }
  const o = new THREE.Mesh(g, m); o.position.set(x, y + h / 2, z); o.receiveShadow = true; return o;
}

// ---- painted canvases: floors, the view through the glass, a calendar screen ----
const CT = new Map();
function canvasTex(key, size, draw, rx = 1, ry = 1) {
  if (typeof document === 'undefined') return null;
  if (!CT.has(key)) {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; CT.set(key, t);
  }
  const t = CT.get(key).clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t;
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
    for (let x0 = -r() * n; x0 < n; ) { const len = n * (0.45 + r() * 0.5), l = 78 + r() * 10; g.fillStyle = `hsl(32, 38%, ${l}%)`; g.fillRect(x0, i * h, len, h);
      g.strokeStyle = 'rgba(120,80,40,0.10)'; for (let k = 0; k < 6; k++) { g.beginPath(); const y = i * h + r() * h; g.moveTo(x0, y); g.bezierCurveTo(x0 + len * 0.3, y + 3, x0 + len * 0.6, y - 3, x0 + len, y); g.stroke(); }
      g.fillStyle = 'rgba(90,60,30,0.35)'; g.fillRect(x0, i * h, 2, h); x0 += len; }
    g.fillStyle = 'rgba(90,60,30,0.3)'; g.fillRect(0, i * h, n, 2);
  }
}
// what the windows look onto: Eden's sky-line, the far terraces curving up, the farm's green below. `high` is the roof's view.
function viewPaint(g, n, high) {
  const sky = g.createLinearGradient(0, 0, 0, n); sky.addColorStop(0, '#9fd2f2'); sky.addColorStop(high ? 0.75 : 0.55, '#e4f4fb'); sky.addColorStop(1, '#f3f8ef'); g.fillStyle = sky; g.fillRect(0, 0, n, n);
  const r = rnd(high ? 3 : 5); g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) { const x = r() * n, y = n * (0.08 + r() * 0.3); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + k * 14 - 28, y + (k % 2) * 5, 22, 9, 0, 0, Math.PI * 2); g.fill(); } }
  const hz = n * (high ? 0.78 : 0.6);
  for (const [dy, col] of [[0, '#b9cfa8'], [n * 0.06, '#9dbc84'], [n * 0.13, '#7fa866']]) {   // the terraces, palest farthest
    g.fillStyle = col; g.beginPath(); g.moveTo(0, n); g.lineTo(0, hz + dy);
    for (let x = 0; x <= n; x += 16) g.lineTo(x, hz + dy - Math.sin((x / n) * Math.PI * 2 + dy) * n * 0.02 - (1 - Math.cos((x / n) * Math.PI * 2)) * n * 0.03);
    g.lineTo(n, n); g.fill();
  }
}
function calendarPaint(g, n) {
  g.fillStyle = '#0f1c26'; g.fillRect(0, 0, n, n); g.fillStyle = '#3fd6c6'; g.fillRect(n * 0.06, n * 0.07, n * 0.5, n * 0.08);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { g.fillStyle = (r * 7 + c) % 9 === 4 ? '#ffd27a' : 'rgba(170,220,235,0.55)'; g.fillRect(n * (0.06 + c * 0.128), n * (0.25 + r * 0.17), n * 0.1, n * 0.12); }
}
function floorMat(style, W, H) {
  if (style === 'sky') { const t = tex('deck_floor', { repeat: 1 }).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 2, H / 2); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xe6c9a6, roughness: 0.7 }); }
  if (style === 'suite') return new THREE.MeshStandardMaterial({ map: canvasTex('oak', 512, oakPlanks, W / 2, H / 2), roughness: 0.55 });
  const P = { living: { base: '#e2ddd3', vein: '#bfb7a8', grout: '#c6bfb2', seed: 11, gloss: 0.45 }, spa: { base: '#dadedc', vein: '#b1bbba', grout: '#bcc4c3', seed: 23, gloss: 0.4 },
    cellar: { base: '#33373b', vein: '#4a5056', grout: '#202326', seed: 31, gloss: 0.32 } }[style];
  return new THREE.MeshStandardMaterial({ map: canvasTex('stone_' + style, 512, (g, n) => stoneTiles(g, n, P), W / 2, H / 2), roughness: P.gloss, metalness: style === 'cellar' ? 0.15 : 0.05 });
}

// ---- the room's shell: floor, back and side walls in bands, light lines, lamps ----
// A wall run `len` long along x from 0, its bands [y0, y1, kind] from the floor up. kind: a material, 'glass' (the view between
// mullions every `step`), or 'slots' (dark stone with lit vertical slots).
function wallRun(len, bands, o) {
  const g = new THREE.Group();
  for (const [y0, y1, kind] of bands) {
    const h = y1 - y0;
    if (kind === 'glass') {
      const n = Math.max(1, Math.round(len / o.step)), seg = len / n;
      g.add(box(len, h, 0.06, o.view, len / 2, y0, -0.02, false));
      g.add(box(len, h, 0.04, clear(0.12, 0xffffff), len / 2, y0, 0.04, false));   // a sheen over the view: it reads as glass
      for (let i = 0; i <= n; i++) g.add(box(0.07, h, 0.12, ALLOY(), i * seg, y0, 0.02));
      g.add(box(len, 0.06, 0.16, ALLOY(), len / 2, y0 - 0.03, 0.03), box(len, 0.05, 0.14, ALLOY(), len / 2, y1 - 0.02, 0.02));
    } else if (kind === 'slots') {
      g.add(wbox(len, h, 0.2, o.stone, len / 2, y0, -0.1));
      const n = Math.max(1, Math.round(len / 1.6));
      for (let i = 0; i < n; i++) g.add(box(0.07, h * 0.7, 0.04, lit(0x58b8d8, 1.6), (i + 0.5) * len / n, y0 + h * 0.15, 0.01, false));
    } else if (kind === 'cedar') {
      const n = Math.max(1, Math.round(len / 4.5));
      g.add(wbox(len, h, 0.2, CLAD(), len / 2, y0, -0.1));
      for (let i = 0; i < n; i++) g.add(wbox(1.1, h, 0.06, CEDAR(), (i + 0.5) * len / n, y0, 0.03));
    } else g.add(wbox(len, h, 0.2, kind, len / 2, y0, -0.1));
  }
  return g;
}
// lay one run along the back wall and one down each side (inner faces towards the room)
function threeWalls(R, W, H, bands, o) {
  const back = wallRun(W, bands, o); back.position.set(0, 0, 0); R.add(back);
  const west = wallRun(H, bands, o); west.rotation.y = -Math.PI / 2; west.position.set(0, 0, 0); R.add(west);
  const east = wallRun(H, bands, o); east.rotation.y = Math.PI / 2; east.position.set(W, 0, H); R.add(east);
}
// a lit line round the three walls at height y
function lightLine(R, W, H, y, m, t = 0.05) { R.add(box(W, t, 0.05, m, W / 2, y, 0.04, false), box(0.05, t, H, m, 0.04, y, H / 2, false), box(0.05, t, H, m, W - 0.04, y, H / 2, false)); }

const HH = 2.9;   // a room's walls, as world.js builds them
export function villaShell(style, W, H, world) {
  const R = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), floorMat(style, W, H)); floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0.004, H / 2); floor.receiveShadow = true; R.add(floor);
  const viewTex = (high) => canvasTex(high ? 'view_high' : 'view', 512, (g, n) => viewPaint(g, n, high), 1, 1);
  const viewMat = (high) => { const t = viewTex(high); const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0x9fd4ff, emissiveIntensity: 0.7, roughness: 0.15 }); if (world) world.windowGlass = m; return m; };
  const lamps = [];
  if (style === 'living') {                                // as the outside: white alloy, the glass band at the same height, cedar either side
    threeWalls(R, W, H, [[0, 1.15, 'cedar'], [1.15, 2.25, 'glass'], [2.25, HH, CLAD()]], { view: viewMat(false), step: 1.6 });
    lightLine(R, W, H, HH - 0.06, TEAL()); lightLine(R, W, H, 0.02, lit(0xfff1d6, 0.9), 0.03);
    for (let x = 3; x < W; x += 6) lamps.push([x, 2.7, H * 0.45, 0xfff2e0, 5]);
  } else if (style === 'suite') {                          // the upper storey's tall windows, knee to ceiling, between alloy mullions
    threeWalls(R, W, H, [[0, 0.5, CLAD()], [0.5, 2.35, 'glass'], [2.35, HH, CLAD()]], { view: viewMat(false), step: 1.5 });
    const sheer = mat(0xfbf8f2, { roughness: 1, transparent: true, opacity: 0.85 });
    for (const z of [0.35, H - 0.35]) for (const x of [0.12, W - 0.12]) R.add(box(0.06, 2.3, 0.5, sheer, x, 0.5, z));   // sheer curtains gathered at the corners
    R.add(box(0.5, 2.3, 0.06, sheer, W - 0.6, 0.5, 0.14), box(0.5, 2.3, 0.06, sheer, 0.6, 0.5, 0.14));
    lightLine(R, W, H, HH - 0.06, TEAL());
    R.add(box(W + 0.3, 0.7, 0.04, clear(0.3), W / 2, 0, H + 0.25, false), box(W + 0.3, 0.05, 0.07, TEAL(), W / 2, 0.7, H + 0.25, false));   // the balcony's glass rail along the open front
    lamps.push([W * 0.3, 2.6, H * 0.4, 0xfff0dc, 5], [W * 0.75, 2.6, H * 0.4, 0xfff0dc, 5]);
  } else if (style === 'sky') {                            // the sky room: all glass on an alloy frame, a teal band along the top, the deck boards
    const view = viewMat(true);
    threeWalls(R, W, H, [[0, 0.12, ALLOY()], [0.12, 2.3, 'glass'], [2.3, 2.6, ALLOY()]], { view, step: 3 });
    lightLine(R, W, H, 2.62, TEAL(), 0.06);
    for (const [x, z] of [[0, 0], [W, 0]]) R.add(box(0.14, 2.6, 0.14, ALLOY(), x, 0, z));   // the frame's back posts (the front ones would stand in the camera's way)
    R.add(box(W + 0.3, 0.8, 0.04, clear(0.35), W / 2, 0, H + 0.25, false), box(W + 0.35, 0.05, 0.07, TEAL(), W / 2, 0.8, H + 0.25, false));   // the deck's glass rail
    for (const x of [1.2, W - 2.2]) R.add(box(1.6, 0.42, 0.55, mat(0x7a5a3a, { roughness: 0.9 }), x, 0, 0.45), box(1.5, 0.28, 0.48, texOr('home_roof_planter', 0x4f9a4a), x, 0.42, 0.45));   // the roof garden's planters
    lamps.push([W / 2, 2.4, H / 2, 0xffffff, 3]);
  } else if (style === 'cellar') {                         // the wine cellar: charcoal stone, the vents' cool lit slots, amber cove light
    const stone = mat(0x3a3836, { roughness: 0.55, metalness: 0.1 });
    threeWalls(R, W, H, [[0, 0.25, mat(0x22262a, { roughness: 0.4 })], [0.25, 2.55, 'slots'], [2.55, HH, mat(0x2c2a28, { roughness: 0.6 })]], { stone, step: 1.6 });
    lightLine(R, W, H, 2.52, lit(0xffb35c, 1.6), 0.04); lightLine(R, W, H, 0.25, lit(0x58b8d8, 1.2), 0.03);
    lamps.push([W * 0.25, 2.3, H * 0.4, 0xffb060, 9], [W * 0.75, 2.3, H * 0.4, 0xffb060, 9], [W / 2, 2.4, H * 0.7, 0xbfe6ff, 5]);
  } else if (style === 'spa') {                            // plant room and spa: pale polished walls, a living wall under grow light, a teal glow band
    const wall = mat(0xd9dcda, { roughness: 0.3 });
    threeWalls(R, W, H, [[0, 0.9, wall], [0.9, 0.98, TEAL()], [0.98, HH, wall]], {});
    R.add(box(0.08, 1.9, H - 1.6, texOr('home_roof_planter', 0x4f8a3a, 1.2), 0.06, 0.95, H / 2), box(0.12, 0.05, H - 1.4, lit(0xff8ad8, 1.6), 0.08, 2.9, H / 2, false));   // the living wall and its grow light
    R.add(box(W * 0.35, 1.7, 0.05, lit(0x7fe7f0, 0.55), W * 0.78, 1.0, 0.03, false));   // a lit rain wall behind the spa
    for (let i = 0; i < 9; i++) R.add(box(0.025, 1.65, 0.02, mat(0xffffff, { transparent: true, opacity: 0.35 }), W * 0.78 - W * 0.16 + i * W * 0.04, 1.02, 0.07, false));
    lightLine(R, W, H, HH - 0.06, lit(0xe8fbff, 1.1), 0.04);
    lamps.push([W * 0.3, 2.5, H * 0.4, 0xffffff, 4], [W * 0.75, 2.4, H * 0.45, 0x8ff0e8, 4], [1.0, 2.2, H / 2, 0xff9ade, 1.2]);
  }
  for (const [x, y, z, c, i] of lamps) { const L = new THREE.PointLight(c, i, 9, 1.6); L.position.set(x, y, z); R.add(L); }
  if (style !== 'sky') { const mat2 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6), mat(style === 'cellar' ? 0x15181b : 0x3a434b, { roughness: 0.9 })); mat2.rotation.x = -Math.PI / 2; mat2.userData.exitMat = true; R.add(mat2); }
  return R;
}
const texOr = (slot, c, size = 1) => (has('textures/' + slot) ? texMat(slot, 0xffffff, size, { roughness: 0.85 }) : mat(c, { roughness: 0.85 }));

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
const BOOKS = [0x3d5a73, 0xb5543c, 0xd9c7a3, 0x6b8f71, 0x2b2f36, 0xc9a24a, 0x8a6f9e];
export const VILLA_KINDS = new Set(['storage_box', 'fridge', 'kitchen', 'counter', 'oven', 'shelf', 'table', 'chair', 'sofa', 'armchair', 'armchair_big', 'tv', 'lamp', 'rug',
  'bed', 'double_bed', 'quilt_bed', 'wardrobe', 'desk', 'side_table', 'tea_table', 'calendar_board', 'home_door', 'cellar_hatch', 'fireplace', 'dresser', 'big_plant', 'plantpot',
  'crate', 'lantern', 'wine_rack', 'cheese_shelf', 'water_tank', 'fan_tower', 'hydro_tower', 'hot_tub']);
export function villaProp(kind, o = {}, style = 'living') {
  if (!VILLA_KINDS.has(kind)) return null;
  const g = new THREE.Group(), w = o.w || 1, d = o.d || 1, W = w * 0.94, D = d * 0.9, bz = -d / 2 + 0.05;   // bz: against the back of the footprint
  switch (kind) {
    case 'storage_box': {                                  // a tall white gloss cabinet, two doors, a teal pull and a status light
      g.add(box(W, 1.75, 0.55, WHITE(), 0, 0.05, bz + 0.28), box(W, 0.05, 0.5, DARK(), 0, 0, bz + 0.28));
      g.add(box(0.012, 1.6, 0.01, DARK(), 0, 0.12, bz + 0.56), box(0.025, 0.7, 0.02, TEAL(), -0.06, 0.6, bz + 0.57), box(0.025, 0.7, 0.02, TEAL(), 0.06, 0.6, bz + 0.57));
      g.add(box(0.06, 0.06, 0.02, lit(0x7ff0a0, 2), W / 2 - 0.1, 1.62, bz + 0.57));
      break;
    }
    case 'fridge': {                                       // brushed steel, a dark glass panel with a lit screen, a long bar handle
      g.add(box(W * 0.95, 1.95, 0.62, STEEL(), 0, 0, bz + 0.31), box(W * 0.95 - 0.06, 0.6, 0.02, DARK(), 0, 1.15, bz + 0.63));
      g.add(box(0.22, 0.12, 0.01, lit(0x7fe9ff, 1.8), -0.12, 1.5, bz + 0.645), box(0.03, 1.1, 0.04, ALLOY(), W * 0.36, 0.55, bz + 0.66), box(W * 0.95, 0.01, 0.02, DARK(), 0, 0.85, bz + 0.63));
      break;
    }
    case 'kitchen': {                                      // handleless white units, a stone top, induction, a sink, wall units lit from below, dark glass splashback
      g.add(box(W, 0.86, 0.6, WHITE(), 0, 0.06, bz + 0.3), box(W, 0.06, 0.5, TEAL(), 0, 0, bz + 0.3), box(W + 0.02, 0.05, 0.64, STONE(), 0, 0.92, bz + 0.32));
      for (let i = 1; i < w * 2; i++) g.add(box(0.01, 0.8, 0.01, mat(0xd8dad8), -W / 2 + i * W / (w * 2), 0.08, bz + 0.605));
      g.add(box(0.55, 0.012, 0.42, DARK(), -W * 0.22, 0.97, bz + 0.32)); for (const [dx, dz] of [[-0.12, -0.08], [0.12, 0.08]]) g.add(cyl(0.08, 0.08, 0.005, lit(0xff5a3a, 0.4), -W * 0.22 + dx, 0.982, bz + 0.32 + dz, 20));
      g.add(box(0.42, 0.01, 0.32, DARK(), W * 0.25, 0.975, bz + 0.3), cyl(0.012, 0.012, 0.3, ALLOY(), W * 0.25, 0.97, bz + 0.1, 8));
      g.add(box(W, 0.6, 0.02, mat(0x1d2730, { roughness: 0.1, metalness: 0.4 }), 0, 0.97, bz + 0.01), box(W, 0.62, 0.36, WHITE(), 0, 1.6, bz + 0.18), box(W - 0.05, 0.02, 0.3, WARM(), 0, 1.59, bz + 0.2, false));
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
    case 'armchair': case 'armchair_big': {               // a lounge chair: a deep seat, a reclined back, alloy legs
      const legs = ALLOY(); for (const [dx, dz] of [[-0.3, -0.28], [0.3, -0.28], [-0.3, 0.28], [0.3, 0.28]]) g.add(box(0.035, 0.18, 0.035, legs, dx, 0, dz));
      g.add(box(0.74, 0.22, 0.7, FABRIC(), 0, 0.18, 0), box(0.62, 0.1, 0.56, LINEN(), 0, 0.4, 0.05));
      const back = box(0.74, 0.62, 0.14, FABRIC(), 0, 0.3, -0.32); back.rotation.x = -0.22; g.add(back);
      for (const s of [-1, 1]) g.add(box(0.1, 0.3, 0.64, FABRIC(), s * 0.36, 0.3, 0));
      break;
    }
    case 'tv': {                                           // a media wall: a big dark screen on alloy, a floating white console, a light bar
      const L = Math.max(1.4, W);
      g.add(box(L * 0.95, 0.3, 0.38, WHITE(), 0, 0.25, bz + 0.2), box(L * 0.9, 0.03, 0.03, TEAL(), 0, 0.22, bz + 0.38, false));
      g.add(box(L * 0.8, L * 0.45, 0.05, DARK(), 0, 0.85, bz + 0.03), box(L * 0.77, L * 0.42, 0.01, lit(0x1e4d6a, 0.6), 0, 0.865, bz + 0.06, false));
      g.add(box(L * 0.3, 0.06, 0.01, lit(0x7fe9ff, 1.2), -L * 0.18, 0.95 + L * 0.2, bz + 0.07, false));
      break;
    }
    case 'lamp': {                                         // an arc floor lamp: a marble foot, an alloy arc, a warm globe (lit at night)
      g.add(cyl(0.2, 0.22, 0.06, mat(0xefece6, { roughness: 0.2 }), -0.2, 0, -0.1, 24));
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(-0.2 + Math.sin(t * 1.6) * 0.55, 0.06 + Math.sin(t * 1.9) * 1.95, -0.1)); }
      const arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 6), ALLOY()); arc.castShadow = true; g.add(arc);
      const end = pts[pts.length - 1]; g.add(ball(0.17, mat(0xfff3dc, { emissive: 0xffd9a0, emissiveIntensity: 1.1 }), end.x, end.y - 0.12, end.z));
      const pl = new THREE.PointLight(0xffd9a0, 0, 7, 1.6); pl.position.set(end.x, end.y - 0.3, end.z); g.add(pl); g.userData.lamp = pl;
      break;
    }
    case 'rug': {                                          // a pale wool rug with a charcoal and teal inlay
      const L = w * 0.96, B = d * 0.96;
      const wool = mat(style === 'sky' ? 0xe9e4da : 0x8d959c, { roughness: 1 }), edge = mat(style === 'sky' ? 0x3a434b : 0xe9e4da, { roughness: 1 });
      g.add(box(L, 0.018, B, wool, 0, 0.005, 0, false), box(L - 0.16, 0.02, 0.03, edge, 0, 0.006, -B / 2 + 0.12, false), box(L - 0.16, 0.02, 0.03, edge, 0, 0.006, B / 2 - 0.12, false));
      g.add(box(L * 0.5, 0.021, 0.025, mat(0x3fbfb2, { roughness: 1 }), 0, 0.007, 0, false), box(0.025, 0.021, B * 0.5, mat(0x3fbfb2, { roughness: 1 }), 0, 0.007, 0, false));
      break;
    }
    case 'bed': case 'double_bed': case 'quilt_bed': {    // a low platform bed: oak base, white linen, a slate throw, a tall padded headboard lit from behind
      const L = Math.max(D, 1.8), B = W, z0 = -L / 2;
      g.add(box(B, 0.25, L, OAK(), 0, 0, 0), box(B - 0.06, 0.2, L - 0.1, LINEN(), 0, 0.25, 0.03), box(B - 0.02, 0.06, L * 0.32, kind === 'quilt_bed' ? mat(0xb98a96, { roughness: 0.95 }) : SLATE_FAB(), 0, 0.43, L * 0.28));
      for (const s of (B > 0.8 ? [-1, 1] : [0])) g.add(box(B > 0.8 ? B * 0.4 : B * 0.7, 0.12, 0.28, LINEN(), s * B * 0.22, 0.45, z0 + 0.3));
      g.add(box(B + 0.1, 1.15, 0.12, mat(0xcfc9be, { roughness: 0.95 }), 0, 0.12, z0 + 0.02), box(B + 0.14, 0.03, 0.03, TEAL(), 0, 1.25, z0 - 0.02, false));
      break;
    }
    case 'wardrobe': {                                     // floor to ceiling white, a mirror door, a teal pull
      g.add(box(W, 2.35, 0.6, WHITE(), 0, 0, bz + 0.3), box(W * 0.45, 2.1, 0.01, mat(0xcfe0ea, { roughness: 0.08, metalness: 0.25, emissive: 0x9fc4d4, emissiveIntensity: 0.25 }), -W * 0.24, 0.12, bz + 0.605));
      g.add(box(0.025, 0.9, 0.02, TEAL(), 0.03, 0.8, bz + 0.62), box(0.012, 2.2, 0.01, DARK(), 0, 0.08, bz + 0.605));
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
      const t = canvasTex('calendar', 256, calendarPaint), screen = t ? new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.8 }) : lit(0x1e4d6a, 0.6);
      g.add(box(0.86, 0.6, 0.04, ALLOY(), 0, 1.15, bz + 0.02), box(0.8, 0.54, 0.01, screen, 0, 1.18, bz + 0.045, false));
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
    case 'fireplace': {                                    // a long low bio-fire: a white slab, a dark glass box, a ribbon of flame
      g.add(box(1.3, 0.5, 0.5, WHITE(), 0, 0, bz + 0.25), box(1.0, 0.24, 0.02, mat(0x101418, { roughness: 0.05, metalness: 0.5 }), 0, 0.14, bz + 0.51));
      g.add(box(0.8, 0.12, 0.05, lit(0xff8a3a, 2.2), 0, 0.16, bz + 0.45, false), box(0.6, 0.08, 0.04, lit(0xffd36a, 2.5), 0, 0.2, bz + 0.47, false));
      const pl = new THREE.PointLight(0xffa050, 4, 5, 1.6); pl.position.set(0, 0.5, bz + 0.8); g.add(pl);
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
    case 'crate': {                                        // an alloy storage case: ribbed, a teal latch
      const s = o.scale || 1; g.add(box(0.7 * s, 0.5 * s, 0.5 * s, ALLOY(), 0, 0, 0)); for (const x of [-0.25, 0.25]) g.add(box(0.03 * s, 0.52 * s, 0.52 * s, DARK(), x * s, 0, 0));
      g.add(box(0.12 * s, 0.05 * s, 0.02 * s, TEAL(), 0, 0.35 * s, 0.26 * s));
      break;
    }
    case 'lantern': {                                      // a light column: frosted glass on an alloy foot
      g.add(cyl(0.16, 0.18, 0.08, ALLOY(), 0, 0, 0, 20), cyl(0.09, 0.09, 1.3, mat(0xfff3e0, { emissive: style === 'spa' ? 0xbff6ff : 0xffc878, emissiveIntensity: 1.2, transparent: true, opacity: 0.92 }), 0, 0.08, 0, 20), cyl(0.11, 0.11, 0.04, ALLOY(), 0, 1.38, 0, 20));
      const pl = new THREE.PointLight(style === 'spa' ? 0xcff8ff : 0xffc878, 3, 4, 1.6); pl.position.y = 0.9; g.add(pl);
      break;
    }
    case 'wine_rack': {                                    // a backlit wine wall: a dark frame, amber glow, rows of bottles behind glass
      const L = W, H = 2.2;
      const fr = mat(0x1a1d20, { roughness: 0.4 }); g.add(box(L, H, 0.03, fr, 0, 0, bz + 0.015), box(0.06, H, 0.38, fr, -L / 2 + 0.03, 0, bz + 0.19), box(0.06, H, 0.38, fr, L / 2 - 0.03, 0, bz + 0.19), box(L, 0.08, 0.38, fr, 0, 0, bz + 0.19), box(L, 0.08, 0.38, fr, 0, H - 0.08, bz + 0.19));
      g.add(box(L - 0.12, H - 0.15, 0.01, lit(0xffb35c, 0.9), 0, 0.08, bz + 0.035, false));
      const bottle = new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), bm = mat(0x1f3a2a, { roughness: 0.15, metalness: 0.3 });
      const cols = Math.floor((L - 0.2) / 0.11), rows = 9, im = new THREE.InstancedMesh(bottle, bm, cols * rows), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
      let k = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) im.setMatrixAt(k++, m4.compose(new THREE.Vector3(-L / 2 + 0.15 + c * 0.11, 0.18 + r * 0.22, bz + 0.2), q, one));
      g.add(im, box(L - 0.06, H - 0.1, 0.02, clear(0.15, 0xffffff), 0, 0.05, bz + 0.35, false));
      break;
    }
    case 'cheese_shelf': {                                 // a glass-fronted climate cabinet, cheeses on lit shelves
      const A = ALLOY(), cw = W * 0.9; g.add(box(cw, 2.0, 0.03, A, 0, 0, bz + 0.015), box(0.05, 2.0, 0.5, A, -cw / 2 + 0.025, 0, bz + 0.25), box(0.05, 2.0, 0.5, A, cw / 2 - 0.025, 0, bz + 0.25), box(cw, 0.1, 0.5, A, 0, 0, bz + 0.25), box(cw, 0.1, 0.5, A, 0, 1.9, bz + 0.25));
      g.add(box(W * 0.8, 1.8, 0.01, lit(0xe8f6ff, 0.5), 0, 0.1, bz + 0.035, false));
      for (const y of [0.35, 0.85, 1.35]) { g.add(box(W * 0.8, 0.02, 0.42, clear(0.6, 0xffffff), 0, y, bz + 0.25, false)); for (const x of [-0.22, 0, 0.22]) g.add(cyl(0.09, 0.09, 0.08, mat(0xe8c25a, { roughness: 0.7 }), x * W, y + 0.02, bz + 0.25, 16)); }
      g.add(box(W * 0.84, 1.86, 0.02, clear(0.2, 0xffffff), 0, 0.07, bz + 0.51, false), box(0.03, 0.6, 0.03, ALLOY(), W * 0.36, 0.8, bz + 0.53), box(0.18, 0.06, 0.01, lit(0x7fe9ff, 1.6), 0, 1.92, bz + 0.52, false));
      break;
    }
    case 'water_tank': {                                   // a brushed steel tank, alloy bands, a lit level gauge
      const r = Math.min(W, D) * 0.4; g.add(cyl(r, r, 1.9, STEEL(), 0, 0, 0, 28), new THREE.Mesh(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), STEEL()).translateY(1.9));
      for (const y of [0.3, 1.0, 1.7]) g.add(cyl(r + 0.02, r + 0.02, 0.05, ALLOY(), 0, y, 0, 28));
      g.add(box(0.06, 1.2, 0.03, DARK(), 0, 0.4, r), box(0.04, 0.8, 0.03, TEAL(), 0, 0.42, r + 0.01, false));
      break;
    }
    case 'fan_tower': {                                    // an air unit: a white column, a dark grille, a lit ring
      g.add(box(0.6, 1.6, 0.45, WHITE(), 0, 0, 0)); const gr = cyl(0.22, 0.22, 0.02, DARK(), 0, 0, 0, 24); gr.rotation.x = Math.PI / 2; gr.position.set(0, 1.0, 0.23); g.add(gr);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 6, 32), TEAL()); ring.position.set(0, 1.0, 0.235); g.add(ring);
      break;
    }
    case 'hydro_tower': {                                  // a grow column: rings of greens under pink-white grow light
      g.add(cyl(0.12, 0.12, 2.0, WHITE(), 0, 0, 0, 16), cyl(0.3, 0.3, 0.06, ALLOY(), 0, 0, 0, 20));
      for (let i = 0; i < 5; i++) { const y = 0.3 + i * 0.35; g.add(cyl(0.22, 0.2, 0.1, WHITE(), 0, y, 0, 16)); for (let k = 0; k < 6; k++) { const a = k * 1.05 + i; g.add(ball(0.07, i % 2 ? LEAF() : LEAF2(), Math.cos(a) * 0.2, y + 0.14, Math.sin(a) * 0.2, 1, 0.7, 1)); } }
      g.add(box(0.03, 1.8, 0.03, lit(0xff8ad8, 1.8), 0.32, 0.15, 0.1, false));
      const pl = new THREE.PointLight(0xff9ade, 2, 3, 1.6); pl.position.set(0.3, 1.2, 0.3); g.add(pl);
      break;
    }
    case 'hot_tub': {                                      // a spa pool: a pale stone rim, glowing aqua water, a step, its own light
      const L = w * 0.96, B = d * 0.96;
      g.add(box(L, 0.42, 0.18, STONE(), 0, 0, -B / 2 + 0.09), box(L, 0.42, 0.18, STONE(), 0, 0, B / 2 - 0.09), box(0.18, 0.42, B, STONE(), -L / 2 + 0.09, 0, 0), box(0.18, 0.42, B, STONE(), L / 2 - 0.09, 0, 0));
      g.add(box(L - 0.36, 0.3, B - 0.36, mat(0x2a8a9a, { roughness: 0.2 }), 0, 0, 0), box(L - 0.36, 0.02, B - 0.36, mat(0x7fe7f0, { emissive: 0x3fd6d6, emissiveIntensity: 0.9, transparent: true, opacity: 0.85, roughness: 0.05 }), 0, 0.33, 0, false));
      g.add(box(0.5, 0.2, 0.22, STONE(), 0, 0, B / 2 + 0.1), box(L + 0.02, 0.03, 0.03, TEAL(), 0, 0.42, B / 2 - 0.01, false));
      const pl = new THREE.PointLight(0x6ff0f0, 5, 4, 1.6); pl.position.set(0, 0.8, 0); g.add(pl);
      break;
    }
    default: return null;
  }
  return g;
}
