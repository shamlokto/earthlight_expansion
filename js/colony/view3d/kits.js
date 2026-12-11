// Building kits for the colony's 3D view (docs/COLONY.md §6): every building is a handful of
// primitive parts, procedural now and textured later through the `slot` names (docs/COLONY.md §7).
// A part is { shape, size: [sx, sy, sz], pos: [x, y, z], rot?: [rx, ry, rz], color, slot?, glow? }:
//   shape  'box' | 'cylinder' | 'dome' | 'cone' | 'torus' (each a unit shape, scaled by size)
//   pos    centre of the part's base, in tiles from the footprint's centre at ground level
//   rot    radians, about the part's own centre (a rotated part keeps its centre, not its base)
//   glow   unlit (windows, beacons, coils), so it reads at night-dark zoom levels
//   shimmer  additive and see-through, gently pulsing (the Shield Pylon's dome); never picked
// Kits are sized to the footprint (buildings.js `size`) and coloured to read from straight above,
// where only the roofs show: a stepped white tower, green rows, blue panels, copper coils.
import { BUILDING } from '../data/buildings.js';

const P = (shape, size, pos, color, more) => ({ shape, size, pos, color, ...more });
const box = (size, pos, color, more) => P('box', size, pos, color, more);
const cyl = (size, pos, color, more) => P('cylinder', size, pos, color, more);
const dome = (size, pos, color, more) => P('dome', size, pos, color, more);
const cone = (size, pos, color, more) => P('cone', size, pos, color, more);
const torus = (size, pos, color, more) => P('torus', size, pos, color, more);
const GLOW = { glow: true };
const HALF_PI = Math.PI / 2;

const WIN = '#7fe0ff', BEACON = '#ff4a3a', STEEL = '#9aa3ad', DARK = '#3d444d', HAZARD = '#e8b52a';
const DEPOT_COLOR = { food: '#7cc04a', water: '#4a9ae0', air: '#e8eef4', parts: '#e08a3a', ore: '#9a7a5a' };

// Roads (buildings.js 'road') are not drawn from kits: view.js lays them as two InstancedMeshes
// that join up by 4-neighbours (slabs and kerbs, lane dashes). These are their measures; the kit
// below is only the placement ghost. Road tops are level (soil noise would make them step) and
// movers.js walks on the same heights.
export const ROAD = {
  top: 0.22, gateTop: 0.34, slab: 0.1,                  // surface height on floor / on a gate tile; slab depth
  asphalt: '#2c3038', junction: '#353a44', kerb: '#9aa2ac', dash: '#d9c06a',
  kerbW: 0.07, kerbH: 0.035, dashW: 0.04, dashL: 0.3,
};

const tree = (x, z, s, round) => [
  cyl([0.06 * s, 0.18 * s, 0.06 * s], [x, 0.04, z], '#6a4a2a'),
  round ? dome([0.36 * s, 0.32 * s, 0.36 * s], [x, 0.14 * s, z], '#4f9a3a')
        : cone([0.3 * s, 0.6 * s, 0.3 * s], [x, 0.12 * s, z], '#2f7a3a'),
];

// key → (level, mode) → parts
export const KITS = {
  // 3×3: a stepped white tower with glowing window bands, a tilted dish and a red beacon.
  command: () => [
    box([2.9, 0.25, 2.9], [0, 0, 0], '#59616b', { slot: 'mat/hull-plate' }),
    box([2.3, 0.9, 2.3], [0, 0.25, 0], '#c9ced6', { slot: 'mat/hull-plate' }),
    box([2.34, 0.12, 2.34], [0, 0.78, 0], WIN, GLOW),
    box([1.6, 0.8, 1.6], [0, 1.15, 0], '#dfe3ea'),
    box([1.64, 0.1, 1.64], [0, 1.6, 0], WIN, GLOW),
    box([0.9, 0.7, 0.9], [0, 1.95, 0], '#f2f4f7'),
    torus([1.15, 0.08, 1.15], [0, 2.55, 0], '#d9b23a'),
    cyl([0.07, 0.9, 0.07], [0, 2.65, 0], STEEL),
    dome([0.2, 0.14, 0.2], [0, 3.55, 0], BEACON, GLOW),
    cyl([0.08, 0.35, 0.08], [0.78, 1.15, 0.78], STEEL),
    dome([1.0, 0.3, 1.0], [0.78, 1.25, 0.78], '#e8ecf0', { rot: [Math.PI - 0.6, 0, 0.5] }),
    box([0.5, 0.35, 0.5], [-1.0, 0.25, 1.0], '#8a929c'),
  ],
  // 2×2 on the hull: a landing ring with lights under a yellow gantry and crane arm.
  dock: () => [
    box([2, 0.15, 2], [0, 0, 0], '#4a525c', { slot: 'mat/hull-plate' }),
    cyl([1.35, 0.05, 1.35], [0.1, 0.15, 0.15], '#2b3138'),
    torus([1.4, 0.05, 1.4], [0.1, 0.17, 0.15], '#ffd23a', GLOW),
    box([0.15, 1.4, 0.15], [-0.85, 0.15, -0.8], HAZARD),
    box([0.15, 1.4, 0.15], [0.85, 0.15, -0.8], HAZARD),
    box([1.9, 0.18, 0.22], [0, 1.55, -0.8], HAZARD),
    box([0.18, 0.14, 1.7], [0.25, 1.4, 0.0], '#d08a1a'),
    cyl([0.04, 0.6, 0.04], [0.25, 0.8, 0.6], STEEL),
    box([0.45, 0.4, 0.45], [-0.72, 0.15, 0.72], '#c9ced6'),
    box([0.47, 0.1, 0.47], [-0.72, 0.4, 0.72], WIN, GLOW),
  ],
  // 2×2: an orange hangar with a barrel roof and one crane per crew.
  repairyard: (level) => [
    box([1.96, 0.08, 1.96], [0, 0, 0], '#6a6e74'),
    box([1.1, 0.45, 1.4], [-0.35, 0.08, 0], '#c4773a'),
    cyl([1.1, 1.4, 0.7], [-0.35, -0.17, 0], '#d98a44', { rot: [HALF_PI, 0, 0] }),
    ...[0, 1, 2].slice(0, level || 1).flatMap((k) => [
      box([0.12, 1.2, 0.12], [0.65, 0.08, -0.65 + k * 0.6], HAZARD),
      box([0.7, 0.1, 0.1], [0.4, 1.28, -0.65 + k * 0.6], HAZARD),
    ]),
  ],
  // 1×1: stacked containers in the colour of what it holds.
  depot: (level, mode) => {
    const c = DEPOT_COLOR[mode || 'food'];
    return [
      box([0.9, 0.06, 0.9], [0, 0, 0], '#5a5e64'),
      box([0.8, 0.28, 0.36], [0, 0.06, -0.2], c),
      box([0.8, 0.28, 0.36], [0, 0.06, 0.2], c),
      box([0.8, 0.28, 0.36], [0, 0.34, 0], c),
      box([0.82, 0.03, 0.03], [0, 0.62, 0], '#ffffff'),
    ];
  },
  // 1×1: rows of tilted blue panels on posts; more rows with each level.
  solar: (level) => {
    const rows = (level || 1) + 1, step = 0.9 / rows, parts = [box([0.94, 0.04, 0.94], [0, 0, 0], '#4a525c')];
    for (let k = 0; k < rows; k++) {
      const z = -0.45 + step * (k + 0.5);
      parts.push(cyl([0.05, 0.2, 0.05], [0, 0.04, z], STEEL));
      parts.push(box([0.86, 0.035, step * 0.92], [0, 0.22, z], '#2647a8', { rot: [-0.45, 0, 0], slot: 'mat/solar-cell' }));
    }
    return parts;
  },
  // 2×2 on a magnetic belt: two copper coil towers with glowing caps and an arc between them.
  induction: () => {
    const parts = [box([1.9, 0.1, 1.9], [0, 0, 0], '#2a2f4a')];
    for (const [x, z] of [[-0.48, -0.48], [0.48, 0.48]]) {
      parts.push(cyl([0.24, 1.5, 0.24], [x, 0.1, z], STEEL));
      for (let k = 0; k < 4; k++) parts.push(torus([0.78, 0.13, 0.78], [x, 0.25 + k * 0.3, z], '#d07a3a'));
      parts.push(dome([0.34, 0.2, 0.34], [x, 1.6, z], '#9fb4ff', GLOW));
    }
    parts.push(box([0.06, 0.06, 1.36], [0, 1.7, 0], '#bfe0ff', { rot: [0, Math.PI / 4, 0], ...GLOW }));
    parts.push(box([0.5, 0.3, 0.5], [0.5, 0.1, -0.5], DARK));
    return parts;
  },
  // 1×1: a dark cabinet with three green-capped cells.
  battery: () => [
    box([0.82, 0.42, 0.62], [0, 0, 0], '#3b4550'),
    ...[-0.25, 0, 0.25].flatMap((x) => [
      cyl([0.18, 0.2, 0.18], [x, 0.42, 0], '#c9ced6'),
      cyl([0.19, 0.05, 0.19], [x, 0.62, 0], '#5fff8a', GLOW),
    ]),
  ],
  // 1×1 by the river: a pump house, a blue water wheel and a tank.
  riverpump: () => [
    box([0.9, 0.06, 0.9], [0, 0, 0], '#6a6e74'),
    box([0.5, 0.42, 0.5], [-0.15, 0.06, -0.15], '#8a9aa8'),
    torus([0.55, 0.1, 0.55], [0.22, 0.2, 0.15], '#4aa8e8', { rot: [HALF_PI, 0, 0] }),
    cyl([0.32, 0.3, 0.32], [-0.2, 0.06, 0.25], '#d9e2ea'),
    dome([0.32, 0.12, 0.32], [-0.2, 0.36, 0.25], '#4aa8e8'),
  ],
  // 2×2: three white tanks, a pipe rack and a tall striped stack.
  airplant: () => [
    box([1.96, 0.08, 1.96], [0, 0, 0], '#6a6e74'),
    ...[[-0.5, -0.5], [0.2, -0.5], [-0.5, 0.2]].flatMap(([x, z]) => [
      cyl([0.6, 0.8, 0.6], [x, 0.08, z], '#e8eef4', { slot: 'mat/tank' }),
      dome([0.6, 0.28, 0.6], [x, 0.88, z], '#f4f7fa'),
    ]),
    box([1.3, 0.12, 0.12], [-0.15, 0.6, -0.15], STEEL),
    box([0.55, 0.45, 0.55], [0.4, 0.08, 0.35], '#8a929c'),
    box([0.57, 0.08, 0.57], [0.4, 0.4, 0.35], '#9fe8ff', GLOW),
    cyl([0.24, 2.3, 0.24], [0.62, 0.08, -0.6], '#c9ced6'),
    cyl([0.26, 0.16, 0.26], [0.62, 2.0, -0.6], BEACON),
  ],
  // 1×1: a few young conifers.
  grove: () => [
    box([0.94, 0.04, 0.94], [0, 0, 0], '#4a7a34'),
    ...tree(-0.22, -0.2, 1.1), ...tree(0.24, -0.12, 0.9), ...tree(-0.05, 0.25, 1.2), ...tree(0.3, 0.3, 0.7),
  ],
  // 1×1 on a breach: a hazard-striped plug with a green "sealed" light.
  seal: () => [
    box([0.96, 1.7, 0.96], [0, 0, 0], '#c99a2a', { slot: 'mat/hull-plate' }),
    box([0.98, 0.14, 0.98], [0, 0.4, 0], '#2a2a2a'),
    box([0.98, 0.14, 0.98], [0, 1.0, 0], '#2a2a2a'),
    box([0.4, 0.06, 0.4], [0, 1.7, 0], '#7dff9a', GLOW),
  ],
  // 2×2: flat crop rows on tilled soil; gold for cash crops, bare furrows when fallow.
  farm: (level, mode) => {
    const crop = mode === 'cash' ? '#d9c24a' : mode === 'fallow' ? '#6a4a2c' : '#6fbf3a';
    const h = mode === 'fallow' ? 0.04 : 0.14, parts = [box([1.94, 0.05, 1.94], [0, 0, 0], '#5a4128', { slot: 'mat/soil' })];
    for (let k = 0; k < 5; k++) parts.push(box([1.8, h, 0.22], [0, 0.05, -0.72 + k * 0.36], crop));
    return parts;
  },
  // 1×1: a glass barrel-roofed greenhouse glowing green inside.
  hydro: () => [
    box([0.9, 0.18, 0.9], [0, 0, 0], '#7c848c'),
    box([0.7, 0.05, 0.7], [0, 0.18, 0], '#b8ff9a', GLOW),
    cyl([0.62, 0.86, 0.62], [0, -0.13, 0], '#a6e3d0', { rot: [0, 0, HALF_PI], slot: 'mat/greenhouse-glass' }),
  ],
  // 2×2 on an asteroid: a raised platform, a drill derrick, a conveyor and a glinting ore heap.
  oremine: () => [
    box([1.9, 0.4, 1.9], [0, 0, 0], '#5c6066'),
    box([0.8, 0.12, 0.8], [-0.4, 0.4, -0.4], HAZARD),
    cone([0.75, 1.9, 0.75], [-0.4, 0.52, -0.4], '#c8a040'),
    box([0.25, 0.25, 0.25], [-0.4, 2.3, -0.4], BEACON, GLOW),
    box([0.22, 0.08, 1.2], [0.35, 0.6, -0.15], DARK, { rot: [0.3, 0, 0] }),
    cone([0.8, 0.5, 0.8], [0.45, 0.4, 0.5], '#7a5a3a'),
    dome([0.3, 0.12, 0.3], [0.5, 0.75, 0.5], '#ffb84a', GLOW),
  ],
  // 2×2: scrap heaps, a crusher and a yellow crane with a claw.
  salvage: (level, mode) => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#5a5650'),
    cone([0.7, 0.45, 0.7], [-0.5, 0.06, 0.45], '#8a5a3a'),
    cone([0.55, 0.35, 0.55], [0.05, 0.06, 0.6], '#6a6a70'),
    cone([0.5, 0.3, 0.5], [-0.6, 0.06, -0.1], '#9a6a40'),
    box([0.6, 0.5, 0.6], [0.5, 0.06, 0.45], mode === 'careful' ? '#4a7a58' : '#4a5058'),
    box([0.18, 1.6, 0.18], [0.55, 0.06, -0.55], HAZARD),
    box([1.4, 0.12, 0.14], [0.0, 1.6, -0.55], HAZARD),
    cyl([0.03, 0.5, 0.03], [-0.6, 1.1, -0.55], STEEL),
    cone([0.22, 0.2, 0.22], [-0.6, 0.9, -0.55], DARK, { rot: [Math.PI, 0, 0] }),
  ],
  // 1×1: a home that grows with its level: a domed shelter, quarters, then an apartment tower.
  habitat: (level) => {
    const lv = Math.max(1, Math.min(3, level || 1)), h = [0.5, 1.1, 1.9][lv - 1], w = lv === 3 ? 0.74 : 0.8;
    const parts = [box([0.94, 0.05, 0.94], [0, 0, 0], '#6a6e74'), box([w, h, w], [0, 0.05, 0], '#e8dcc4', { slot: 'mat/hab-facade' })];
    for (let y = 0.25; y < h - 0.05; y += 0.4) parts.push(box([w + 0.03, 0.08, w + 0.03], [0, 0.05 + y, 0], '#ffd98a', GLOW));
    if (lv === 1) parts.push(dome([0.6, 0.25, 0.6], [0, 0.05 + h, 0], '#d8cbb0'));
    if (lv === 2) parts.push(box([0.6, 0.06, 0.6], [0, 0.05 + h, 0], '#5fae4a'));
    if (lv === 3) parts.push(box([0.5, 0.15, 0.5], [0, 0.05 + h, 0], '#c4b8a0'), cyl([0.04, 0.4, 0.04], [0.2, 0.2 + h, 0.2], STEEL), dome([0.08, 0.06, 0.08], [0.2, 0.6 + h, 0.2], BEACON, GLOW));
    return parts;
  },
  // 1×1: a strip of road (the ghost only; view.js draws placed roads itself).
  road: () => [
    box([1, 0.07, 1], [0, 0, 0], ROAD.asphalt),
    box([ROAD.dashW, 0.01, 0.8], [0, 0.07, 0], ROAD.dash, GLOW),
  ],
  // 1×1: lawn, a pond and round trees.
  park: () => [
    box([0.96, 0.05, 0.96], [0, 0, 0], '#6fbf4a'),
    cyl([0.36, 0.03, 0.3], [0.18, 0.05, 0.2], '#4aa0e0'),
    ...tree(-0.25, -0.22, 1.1, true), ...tree(0.22, -0.25, 0.9, true), ...tree(-0.25, 0.25, 0.8, true),
  ],

  // ---------------------------------------------------------------- version 2 (docs/COLONY-V2.md)
  // Services read violet / teal, industry orange and hot, life blue and white, food green.

  // 2×2: a white block with a violet window band, a big observatory dome, an antenna with a red
  // beacon and a dish; a second dome at level 2, a taller antenna with a glowing ring at level 3.
  lab: (level) => {
    const lv = Math.max(1, Math.min(3, level || 1)), mast = lv === 3 ? 1.9 : 1.3;
    const parts = [
      box([1.94, 0.08, 1.94], [0, 0, 0], '#555c66'),
      box([1.5, 0.5, 1.25], [-0.12, 0.08, 0.18], '#d8dde4'),
      box([1.53, 0.08, 1.28], [-0.12, 0.38, 0.18], '#b89cff', GLOW),
      dome([1.0, 0.62, 1.0], [-0.38, 0.58, 0.2], '#eef4fb'),
      torus([1.05, 0.05, 1.05], [-0.38, 0.56, 0.2], '#8a7ad8'),
      box([0.16, 0.05, 0.9], [-0.38, 1.08, 0.2], '#3a3f6a', { rot: [0, 0.6, 0] }),   // the dome's shutter
      cyl([0.06, mast, 0.06], [0.62, 0.08, -0.62], STEEL),
      dome([0.14, 0.12, 0.14], [0.62, 0.08 + mast, -0.62], BEACON, GLOW),
      cyl([0.06, 0.32, 0.06], [0.62, 0.08, 0.7], STEEL),
      dome([0.46, 0.14, 0.46], [0.62, 0.4, 0.7], '#f2f4f7', { rot: [Math.PI - 0.7, 0, 0] }),
    ];
    if (lv >= 2) parts.push(box([0.6, 0.36, 0.6], [0.55, 0.08, -0.05], '#c9ced6'), dome([0.5, 0.32, 0.5], [0.55, 0.44, -0.05], '#d9ccff'));
    if (lv >= 3) parts.push(torus([0.4, 0.05, 0.4], [0.62, 0.08 + mast * 0.7, -0.62], '#c3a6ff', GLOW), box([1.53, 0.06, 1.28], [-0.12, 0.2, 0.18], '#b89cff', GLOW));
    return parts;
  },
  // 1×1: a white tank with a glowing blue ring and one filter column more per level.
  reclaimer: (level) => {
    const lv = Math.max(1, Math.min(3, level || 1)), parts = [
      box([0.92, 0.05, 0.92], [0, 0, 0], '#5a6470'),
      cyl([0.5, 0.55, 0.5], [-0.17, 0.05, -0.12], '#dbe8f2', { slot: 'mat/tank' }),
      dome([0.5, 0.18, 0.5], [-0.17, 0.6, -0.12], '#5aa8ff'),
      torus([0.56, 0.06, 0.56], [-0.17, 0.32, -0.12], '#5fd0ff', GLOW),
      box([0.5, 0.06, 0.06], [0.05, 0.25, 0.22], STEEL),
    ];
    for (let k = 0; k <= lv; k++) {
      const h = 0.34 + 0.08 * k, x = -0.3 + k * 0.21;
      parts.push(cyl([0.15, h, 0.15], [x, 0.05, 0.27], '#8ab4d8'), cyl([0.16, 0.04, 0.16], [x, 0.05 + h, 0.27], '#7fe0ff', GLOW));
    }
    return parts;
  },
  // 2×2 on the comet's tail: frosted tanks with ice rings, a melter with a cyan vent, ice blocks.
  iceharvester: () => [
    box([1.9, 0.14, 1.9], [0, 0, 0], '#4a5868'),
    ...[[-0.5, -0.45], [0.18, -0.52], [-0.52, 0.22]].flatMap(([x, z], k) => [
      cyl([0.6, 0.85 - k * 0.12, 0.6], [x, 0.14, z], '#e3f4fc', { slot: 'mat/tank' }),
      dome([0.6, 0.26, 0.6], [x, 0.99 - k * 0.12, z], '#ffffff'),
      torus([0.66, 0.05, 0.66], [x, 0.36, z], '#a8e4f8'),
      torus([0.66, 0.05, 0.66], [x, 0.7 - k * 0.12, z], '#a8e4f8'),
    ]),
    box([0.62, 0.42, 0.62], [0.45, 0.14, 0.42], '#7a8a9a'),
    box([0.64, 0.08, 0.64], [0.45, 0.42, 0.42], '#9ff0ff', GLOW),
    cyl([0.16, 0.5, 0.16], [0.6, 0.56, 0.6], '#c9d6e0'),
    box([0.08, 0.08, 0.9], [-0.15, 0.62, -0.1], STEEL, { rot: [0, Math.PI / 4, 0] }),
    box([0.22, 0.16, 0.2], [0.05, 0.14, 0.62], '#cdeefa', { rot: [0, 0.5, 0] }),
    box([0.18, 0.14, 0.16], [-0.12, 0.14, 0.78], '#bfe8f8', { rot: [0, 1.1, 0] }),
  ],
  // 2×2 over the atmosphere: a hovering platform with two gas spheres, a hazard hose dangling
  // down to a copper funnel whose mouth glows in the air below.
  gasscoop: () => [
    box([1.6, 0.16, 1.6], [0, 1.25, 0], '#c9ced6'),
    torus([1.5, 0.05, 1.5], [0, 1.2, 0], '#7fd0ff', GLOW),
    ...[[-0.45, -0.35], [0.42, 0.38]].flatMap(([x, z]) => [
      dome([0.7, 0.36, 0.7], [x, 1.76, z], '#eef4fb'),
      dome([0.7, 0.3, 0.7], [x, 1.46, z], '#d6e4f0', { rot: [Math.PI, 0, 0] }),
    ]),
    box([0.4, 0.3, 0.4], [0.45, 1.41, -0.45], '#8a929c'),
    dome([0.12, 0.1, 0.12], [0.45, 1.71, -0.45], BEACON, GLOW),
    cyl([0.09, 1.3, 0.09], [0, -0.05, 0], HAZARD),
    cone([0.95, 0.55, 0.95], [0, -0.45, 0], '#d07a3a'),
    torus([0.95, 0.05, 0.95], [0, -0.47, 0], '#9fe8ff', GLOW),
    ...[-1, 1].map((s) => box([0.06, 0.06, 0.9], [s * 0.4, 0.75, 0], STEEL, { rot: [s * 0.6, 0, 0] })),
  ],
  // 2×2 on the hills: three stepped terraces of round fruit trees, orange fruit on top.
  orchard: () => {
    const parts = [];
    for (let r = 0; r < 3; r++) {
      const z = -0.62 + r * 0.62, y = r * 0.12;
      parts.push(box([1.92, 0.1 + y, 0.62], [0, 0, z], '#7a6a3a'), box([1.92, 0.04, 0.6], [0, 0.1 + y, z], '#6aa83a'));
      for (let c = 0; c < 4; c++) {
        const x = -0.7 + c * 0.47 + (r % 2) * 0.12, s = 0.85 + 0.15 * ((r + c) % 2);
        parts.push(cyl([0.05, 0.1, 0.05], [x, 0.14 + y, z], '#6a4a2a'),
          dome([0.34 * s, 0.3 * s, 0.34 * s], [x, 0.2 + y, z], '#3f8a34'),
          dome([0.1, 0.07, 0.1], [x + 0.04, 0.2 + y + 0.28 * s, z - 0.03], c % 2 ? '#ff8a3a' : '#ffcf3a'));
      }
    }
    return parts;
  },
  // 1×1 by the river: a blue-roofed shed, a wooden jetty, a net drum and a glowing fish tank.
  fishery: () => [
    box([0.92, 0.05, 0.92], [0, 0, 0], '#6a6e74'),
    box([0.5, 0.32, 0.46], [-0.18, 0.05, -0.16], '#e4e8ee'),
    box([0.56, 0.08, 0.52], [-0.18, 0.37, -0.16], '#3a7ae8'),
    box([0.22, 0.05, 0.9], [0.3, 0.06, 0.02], '#9a7450'),
    cyl([0.22, 0.24, 0.22], [0.3, 0.11, -0.26], '#e8b52a', { rot: [0, 0, HALF_PI] }),
    cyl([0.36, 0.14, 0.36], [-0.18, 0.05, 0.26], '#2a4a58'),
    cyl([0.32, 0.03, 0.32], [-0.18, 0.19, 0.26], '#4ad8c8', GLOW),
  ],
  // 1×1: a warm diner with orange windows, a red roof, a round sign (amber: hot meals, red:
  // rationing) and a chimney with a white puff.
  canteen: (level, mode) => [
    box([0.92, 0.05, 0.92], [0, 0, 0], '#6a6e74'),
    box([0.78, 0.36, 0.66], [0, 0.05, 0.06], '#ead9b8'),
    box([0.8, 0.1, 0.68], [0, 0.18, 0.06], '#ffb84a', GLOW),
    box([0.84, 0.07, 0.72], [0, 0.41, 0.06], '#c4502a'),
    cyl([0.04, 0.3, 0.04], [-0.28, 0.48, -0.2], STEEL),
    cyl([0.34, 0.05, 0.34], [-0.28, 0.6, -0.27], mode === 'ration' ? '#ff5a3a' : '#ffd23a', { rot: [0.9, 0, 0], ...GLOW }),
    cyl([0.1, 0.3, 0.1], [0.26, 0.48, 0.2], '#9aa3ad'),
    dome([0.18, 0.14, 0.18], [0.26, 0.8, 0.2], '#f4f7fa'),
  ],
  // 1×1: a squat bunker under a green glass dome, sprouts at the corners.
  seedvault: () => [
    box([0.94, 0.05, 0.94], [0, 0, 0], '#5a4a30', { slot: 'mat/soil' }),
    box([0.76, 0.26, 0.76], [0, 0.05, 0], '#a4a494'),
    box([0.78, 0.04, 0.78], [0, 0.31, 0], '#7a7a6c'),
    dome([0.56, 0.36, 0.56], [0, 0.33, 0], '#8fe38a'),
    torus([0.6, 0.05, 0.6], [0, 0.33, 0], '#b8ff9a', GLOW),
    box([0.22, 0.18, 0.04], [0, 0.05, 0.39], '#3d444d'),
    ...[[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]].map(([x, z]) => cone([0.1, 0.16, 0.1], [x, 0.05, z], '#5fbf3a')),
  ],
  // 2×2: a dark furnace hall with a glowing mouth and a molten channel, a converter with a hot
  // top, an ore hopper and a tall banded stack with a red light.
  smelter: () => [
    box([1.94, 0.06, 1.94], [0, 0, 0], '#4a4440'),
    box([1.1, 0.72, 1.2], [-0.38, 0.06, -0.12], '#6a5a50'),
    box([1.14, 0.08, 1.24], [-0.38, 0.78, -0.12], '#3d3632'),
    box([0.5, 0.32, 0.06], [-0.38, 0.06, 0.5], '#ff7a1a', GLOW),
    box([0.2, 0.03, 0.42], [-0.38, 0.06, 0.74], '#ffa030', GLOW),
    cyl([0.62, 0.55, 0.62], [0.5, 0.06, 0.48], '#5a5a60'),
    dome([0.5, 0.18, 0.5], [0.5, 0.61, 0.48], '#ff8a2a', GLOW),
    cone([0.5, 0.42, 0.5], [-0.38, 0.86, -0.3], '#9a7a5a', { rot: [Math.PI, 0, 0] }),
    cyl([0.3, 2.4, 0.3], [0.58, 0.06, -0.58], '#8a7a70'),
    cyl([0.32, 0.12, 0.32], [0.58, 1.6, -0.58], HAZARD),
    cyl([0.32, 0.12, 0.32], [0.58, 2.1, -0.58], HAZARD),
    dome([0.12, 0.1, 0.12], [0.58, 2.46, -0.58], BEACON, GLOW),
  ],
  // 2×2: a white sawtooth-roofed hall with skylights, a yellow crane arm and orange parts crates.
  fabricator: () => [
    box([1.94, 0.06, 1.94], [0, 0, 0], '#5a5e64'),
    box([1.2, 0.55, 1.3], [-0.32, 0.06, -0.2], '#c9ced6'),
    ...[-0.62, -0.32, -0.02].flatMap((x) => [
      box([0.28, 0.06, 1.3], [x, 0.66, -0.2], '#e6eaef', { rot: [0, 0, 0.5] }),
      box([0.05, 0.16, 1.28], [x + 0.13, 0.61, -0.2], '#7fe0ff', GLOW),
    ]),
    box([0.14, 1.55, 0.14], [0.66, 0.06, 0.62], HAZARD),
    box([1.25, 0.1, 0.12], [0.2, 1.55, 0.62], HAZARD, { rot: [0, 0.35, 0] }),
    box([0.24, 0.16, 0.2], [0.72, 1.48, 0.62], DARK),
    cyl([0.025, 0.55, 0.025], [-0.28, 0.98, 0.42], STEEL),
    box([0.26, 0.18, 0.26], [-0.28, 0.8, 0.42], '#e08a3a'),
    ...[[0.48, -0.5], [0.72, -0.5], [0.6, -0.2], [0.6, -0.5]].map(([x, z], k) => box([0.22, 0.2, 0.22], [x, 0.06 + (k === 3 ? 0.2 : 0), z], k % 2 ? '#f0a050' : '#e08a3a')),
  ],
  // 1×1 on a meteoroid drift: a white pod on a pad inside a tilted yellow sweep ring, with a
  // glowing magnet and a beacon.
  sweeper: () => [
    box([0.86, 0.08, 0.86], [0, 0, 0], '#3d444d'),
    cyl([0.36, 0.34, 0.36], [0, 0.08, 0], '#e8eef4'),
    dome([0.36, 0.14, 0.36], [0, 0.42, 0], '#c9ced6'),
    torus([0.98, 0.08, 0.98], [0, 0.36, 0], HAZARD, { rot: [0.28, 0, 0.12] }),
    ...[0, 1, 2, 3].map((k) => box([0.42, 0.04, 0.05], [0.24 * Math.cos(k * HALF_PI), 0.36, 0.24 * Math.sin(k * HALF_PI)], STEEL, { rot: [0, -k * HALF_PI, 0] })),
    cyl([0.2, 0.05, 0.2], [0, 0.56, 0], '#9fe8ff', GLOW),
    dome([0.08, 0.07, 0.08], [0.18, 0.5, -0.18], BEACON, GLOW),
  ],
  // 2×2: a walled basin whose spoil heap grows with b.fill (0..100); the lamp turns red near full.
  tailings: (level, mode, b) => {
    const f = Math.max(0, Math.min(1, (b?.fill || 0) / 100)), s = 0.45 + 0.55 * f;
    const parts = [
      box([1.94, 0.05, 1.94], [0, 0, 0], '#3e3a36'),
      box([1.94, 0.3, 0.1], [0, 0.05, -0.92], '#7a7066'), box([1.94, 0.3, 0.1], [0, 0.05, 0.92], '#7a7066'),
      box([0.1, 0.3, 1.74], [-0.92, 0.05, 0], '#7a7066'), box([0.1, 0.3, 1.74], [0.92, 0.05, 0], '#7a7066'),
      cone([1.6 * s, 0.08 + 1.05 * f, 1.6 * s], [-0.08, 0.05, 0.05], '#8a6a4a'),
      box([0.16, 0.06, 1.1], [0.62, 0.42, -0.25], DARK, { rot: [0.5, 0, 0] }),
      cyl([0.05, 0.8, 0.05], [0.8, 0.05, -0.8], STEEL),
      dome([0.14, 0.12, 0.14], [0.8, 0.85, -0.8], f >= 0.9 ? '#ff3a2a' : f >= 0.6 ? '#ffb02a' : '#5fff8a', GLOW),
    ];
    if (f > 0.25) parts.push(cone([0.9 * s, 0.05 + 0.6 * f, 0.9 * s], [0.42, 0.05, 0.5], '#6e5640'));
    if (f > 0.55) parts.push(cone([0.7 * s, 0.05 + 0.45 * f, 0.7 * s], [-0.5, 0.05, -0.5], '#9a7a5a'));
    return parts;
  },
  // 2×2 on a plasma lake: three coil towers ringed in glowing magenta, a containment tank and arcs.
  plasmaskimmer: () => {
    const parts = [box([1.9, 0.1, 1.9], [0, 0, 0], '#2a2238')];
    const towers = [[-0.5, -0.5], [0.5, -0.45], [-0.45, 0.5]];
    for (const [x, z] of towers) {
      parts.push(cyl([0.18, 1.25, 0.18], [x, 0.1, z], STEEL));
      for (let k = 0; k < 3; k++) parts.push(torus([0.6 - k * 0.08, 0.12, 0.6 - k * 0.08], [x, 0.3 + k * 0.32, z], '#ff4ad8', GLOW));
      parts.push(dome([0.3, 0.2, 0.3], [x, 1.35, z], '#ffb8f0', GLOW));
    }
    parts.push(box([0.05, 0.05, 1.0], [0, 1.44, -0.48], '#ff9af0', { rot: [0, HALF_PI, 0], ...GLOW }));
    parts.push(box([0.05, 0.05, 1.0], [-0.48, 1.44, 0], '#ff9af0', GLOW));
    parts.push(cyl([0.62, 0.5, 0.62], [0.48, 0.1, 0.48], '#c9ced6', { slot: 'mat/tank' }), torus([0.68, 0.06, 0.68], [0.48, 0.42, 0.48], '#ff6ae8', GLOW),
      dome([0.62, 0.2, 0.62], [0.48, 0.6, 0.48], '#e8eef4'));
    return parts;
  },
  // 1×1: a tall thin mast with guy rings, a cyan emitter ring and a gold beacon on top.
  tether: () => [
    box([0.6, 0.12, 0.6], [0, 0, 0], '#4a525c'),
    ...[[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].map(([x, z]) => box([0.06, 0.6, 0.06], [x * 0.6, 0.12, z * 0.6], STEEL, { rot: [z * 0.5, 0, -x * 0.5] })),
    cyl([0.09, 4.1, 0.09], [0, 0.12, 0], '#dfe3ea'),
    ...[1.2, 2.3, 3.3].map((y) => torus([0.32, 0.04, 0.32], [0, y, 0], HAZARD)),
    torus([0.6, 0.06, 0.6], [0, 4.0, 0], '#6fd3ff', GLOW),
    dome([0.24, 0.22, 0.24], [0, 4.22, 0], '#ffd23a', GLOW),
  ],
  // 1×1: a grey hangar with a lit door, a landing pad on its roof (gold ring) and two parked drones.
  dronebay: () => [
    box([0.92, 0.05, 0.92], [0, 0, 0], '#5a6068'),
    box([0.82, 0.36, 0.82], [0, 0.05, 0], '#8a929c'),
    box([0.4, 0.24, 0.04], [0, 0.05, 0.42], '#7fe0ff', GLOW),
    cyl([0.66, 0.03, 0.66], [0, 0.41, 0], '#2b3138'),
    torus([0.62, 0.04, 0.62], [0, 0.43, 0], '#ffd23a', GLOW),
    ...[[-0.12, -0.08], [0.15, 0.12]].flatMap(([x, z]) => [
      cyl([0.16, 0.05, 0.16], [x, 0.45, z], '#e8eef4'),
      torus([0.26, 0.03, 0.26], [x, 0.46, z], '#d07a3a'),
    ]),
    cyl([0.03, 0.4, 0.03], [0.34, 0.41, -0.34], STEEL),
    dome([0.07, 0.06, 0.07], [0.34, 0.81, -0.34], BEACON, GLOW),
  ],
  // 1×1: white health care with a teal plus inside a ring on the roof; it grows with its level
  // (Clinic, Medical Centre with a wing, Hospital tower with a roof pad).
  clinic: (level) => {
    const lv = Math.max(1, Math.min(3, level || 1)), h = [0.42, 0.72, 1.15][lv - 1], w = [0.72, 0.8, 0.84][lv - 1];
    const parts = [
      box([0.94, 0.05, 0.94], [0, 0, 0], '#6a6e74'),
      box([w, h, w], [0, 0.05, 0], '#f4f7fa'),
    ];
    for (let y = 0.18; y < h - 0.08; y += 0.3) parts.push(box([w + 0.03, 0.07, w + 0.03], [0, 0.05 + y, 0], '#3ad8c8', GLOW));
    if (lv >= 2) parts.push(box([0.3, h * 0.55, 0.86], [w / 2 - 0.05, 0.05, 0], '#e6ecf0'));
    const top = 0.05 + h;
    parts.push(
      box([w * 0.9, 0.04, w * 0.9], [0, top, 0], '#dfe6ea'),
      torus([w * 0.85, 0.05, w * 0.85], [0, top + 0.02, 0], '#2ac8b8', GLOW),
      box([w * 0.52, 0.05, 0.13], [0, top + 0.03, 0], '#2ac8b8', GLOW),
      box([0.13, 0.05, w * 0.52], [0, top + 0.03, 0], '#2ac8b8', GLOW),
    );
    if (lv === 3) parts.push(cyl([0.04, 0.3, 0.04], [w / 2 - 0.08, top, -w / 2 + 0.08], STEEL), dome([0.08, 0.06, 0.08], [w / 2 - 0.08, top + 0.3, -w / 2 + 0.08], BEACON, GLOW));
    return parts;
  },
  // 1×1: a hazard-yellow warden's hut with a dark roof and orange beacon, and a tall street lamp.
  safetypost: () => [
    box([0.92, 0.05, 0.92], [0, 0, 0], '#5a5e64'),
    box([0.58, 0.42, 0.58], [-0.1, 0.05, 0.08], HAZARD),
    box([0.6, 0.08, 0.6], [-0.1, 0.18, 0.08], '#2a2a2a'),
    box([0.64, 0.06, 0.64], [-0.1, 0.47, 0.08], '#3d444d'),
    dome([0.14, 0.12, 0.14], [-0.1, 0.53, 0.08], '#ff8a2a', GLOW),
    cyl([0.05, 1.05, 0.05], [0.32, 0.05, -0.3], STEEL),
    box([0.22, 0.04, 0.06], [0.24, 1.06, -0.3], STEEL),
    dome([0.26, 0.16, 0.26], [0.16, 0.96, -0.3], '#fff2b8', { rot: [Math.PI, 0, 0], ...GLOW }),
    torus([0.36, 0.04, 0.36], [0.16, 0.95, -0.3], '#ffd23a', GLOW),
  ],
  // 2×2 on the Earth-facing hull: a glass bay (a lit half barrel with steel ribs) bulging toward
  // Earth, an entry block behind it and a small telescope.
  obsdeck: () => [
    box([1.94, 0.08, 1.94], [0, 0, 0], '#4a525c', { slot: 'mat/hull-plate' }),
    cyl([1.15, 1.8, 1.15], [0, 0.08 - 0.9, 0.3], '#a6e3f0', { rot: [0, 0, HALF_PI], slot: 'mat/greenhouse-glass', ...GLOW }),
    ...[-0.85, -0.3, 0.3, 0.85].map((x) => torus([1.26, 0.07, 1.26], [x, 0.08 - 0.035, 0.3], STEEL, { rot: [0, 0, HALF_PI] })),
    box([1.8, 0.05, 0.1], [0, 0.66, 0.3], '#dfe3ea'),
    box([1.0, 0.4, 0.5], [-0.3, 0.08, -0.65], '#c9ced6'),
    box([1.02, 0.06, 0.52], [-0.3, 0.3, -0.65], WIN, GLOW),
    cyl([0.12, 0.4, 0.12], [0.62, 0.08, -0.6], '#3d444d', { rot: [0.6, 0, 0] }),
  ],

  // ---------------------------------------------------------------- version 3 (docs/COLONY-V3.md)
  // Defence reads gunmetal with Earth Light's blue-and-hazard trim and red warning lights; the
  // homes and services of version 3 keep the warm white-and-amber of the habitats.

  // 3×3: a big barrel-roofed hangar facing +z (towards the default camera), its tall door half open
  // on a lit bay, hazard stripes round the door, a striped apron, a roof crane and a red beacon.
  arsenal: () => [
    box([2.94, 0.08, 2.94], [0, 0, 0], '#4e555e', { slot: 'mat/hull-plate' }),
    box([2.5, 0.85, 2.0], [0, 0.08, -0.4], '#6e7884'),
    cyl([2.5, 2.0, 1.1], [0, 0.38, -0.4], '#7c8794', { rot: [HALF_PI, 0, 0], slot: 'mat/hull-plate' }),
    ...[-0.95, -0.4, 0.15].map((z) => torus([2.55, 0.06, 1.14], [0, 0.36, z], '#59616b', { rot: [HALF_PI, 0, 0] })),
    box([2.56, 0.1, 0.06], [0, 0.08, 0.6], '#2a2f36'),
    box([1.7, 1.02, 0.05], [0, 0.08, 0.62], '#ffd27a', GLOW),                 // the lit bay through the door
    box([0.62, 1.02, 0.07], [-0.55, 0.08, 0.64], '#9aa6b4'),                  // door leaves, half open
    box([0.62, 1.02, 0.07], [0.55, 0.08, 0.64], '#9aa6b4'),
    box([1.82, 0.1, 0.08], [0, 1.1, 0.64], HAZARD),
    ...[-0.95, 0.95].map((x) => box([0.12, 1.12, 0.08], [x, 0.08, 0.64], HAZARD)),
    box([2.2, 0.02, 0.6], [0, 0.08, 1.05], '#3a4048'),                        // apron with landing marks
    ...[-0.7, 0, 0.7].map((x) => box([0.36, 0.025, 0.08], [x, 0.08, 1.05], '#ffe08a', GLOW)),
    box([0.08, 0.6, 0.08], [1.1, 1.23, -1.1], STEEL),
    box([1.2, 0.08, 0.08], [0.55, 1.8, -1.1], HAZARD),
    dome([0.14, 0.12, 0.14], [1.1, 1.85, -1.1], BEACON, GLOW),
    box([0.36, 0.06, 1.6], [0, 1.47, -0.4], '#5f8fd8'),                       // the blue roof stripe
  ],
  // 2×2 on the hull: a sunken slipway with a half-built hull on its cradle under two gantry cranes,
  // a glowing launch rail down the slip, lights along its rim and a control cabin in the corner.
  shipyard: () => {
    const parts = [
      box([1.96, 0.12, 1.96], [0, 0, 0], '#454c55', { slot: 'mat/hull-plate' }),
      box([1.94, 0.04, 0.86], [0, 0.12, 0.12], '#1e2329'),                      // the slip
      box([1.94, 0.025, 0.06], [0, 0.16, 0.12], '#6fd3ff', GLOW),               // launch rail
      box([1.3, 0.3, 0.46], [-0.12, 0.2, 0.12], '#dfe4ea'),                      // the hull on its cradle
      cone([0.23, 0.42, 0.28], [0.74, 0.14, 0.12], '#dfe4ea', { rot: [0, 0, -HALF_PI] }),
      box([1.32, 0.07, 0.48], [-0.12, 0.38, 0.12], '#3a6ad8'),
      box([0.36, 0.22, 0.3], [-0.45, 0.5, 0.12], '#c9ced6'),
      ...[-0.6, -0.25, 0.1, 0.45].map((x) => box([0.05, 0.08, 0.7], [x, 0.12, 0.12], '#d08a1a')),   // cradle ribs
    ];
    for (const x of [-0.55, 0.38]) {                                            // two gantries over the slip
      parts.push(box([0.1, 1.25, 0.1], [x, 0.12, -0.45], HAZARD), box([0.1, 1.25, 0.1], [x, 0.12, 0.8], HAZARD),
        box([0.13, 0.12, 1.4], [x, 1.37, 0.17], HAZARD), box([0.2, 0.13, 0.2], [x, 1.25, 0.3], DARK),
        cyl([0.02, 0.5, 0.02], [x, 0.75, 0.3], STEEL));
    }
    for (let k = 0; k < 5; k++) parts.push(box([0.07, 0.05, 0.07], [-0.84 + k * 0.42, 0.12, 0.62], k % 2 ? '#ffd23a' : '#7fe0ff', GLOW), box([0.07, 0.05, 0.07], [-0.84 + k * 0.42, 0.12, -0.36], k % 2 ? '#ffd23a' : '#7fe0ff', GLOW));
    parts.push(box([0.5, 0.36, 0.34], [0.66, 0.12, -0.72], '#8a929c'), box([0.52, 0.07, 0.36], [0.66, 0.4, -0.72], WIN, GLOW), dome([0.1, 0.08, 0.1], [0.8, 0.48, -0.78], BEACON, GLOW),
      box([0.9, 0.05, 0.3], [-0.4, 0.12, -0.72], '#3a4048'), ...[-0.7, -0.4, -0.1].map((x) => box([0.18, 0.14, 0.2], [x, 0.17, -0.72], '#e08a3a')));
    return parts;
  },
  // 2×2: two long olive-grey barrack blocks with lit window bands, a drill yard, a flag mast
  // with a blue pennant and a red light.
  barracks: () => [
    box([1.94, 0.06, 1.94], [0, 0, 0], '#555c58'),
    ...[-0.5, 0.15].flatMap((z) => [
      box([1.6, 0.42, 0.5], [-0.1, 0.06, z], '#7a8470'),
      box([1.62, 0.06, 0.52], [-0.1, 0.27, z], '#ffe3a0', GLOW),
      box([1.66, 0.07, 0.56], [-0.1, 0.48, z], '#4a5248'),
    ]),
    box([1.5, 0.02, 0.4], [-0.1, 0.06, 0.7], '#8a8f86'),                       // the drill yard
    cyl([0.03, 1.2, 0.03], [0.8, 0.06, 0.75], STEEL),
    box([0.32, 0.18, 0.02], [0.64, 1.02, 0.75], '#3a7ae8'),
    dome([0.06, 0.06, 0.06], [0.8, 1.26, 0.75], BEACON, GLOW),
  ],
  // 2×2: rusty heaps of machine scrap, a wrecked mecha arm, a crusher and a yellow crane with a magnet.
  scrapyard: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#4e4a46'),
    cone([0.8, 0.5, 0.8], [-0.5, 0.06, 0.45], '#8a5a3a'),
    cone([0.6, 0.38, 0.6], [0.1, 0.06, 0.62], '#6a6e78'),
    cone([0.55, 0.32, 0.55], [-0.62, 0.06, -0.2], '#9a6a40'),
    box([0.5, 0.12, 0.16], [-0.1, 0.12, 0.2], '#5f8fd8', { rot: [0, 0.7, 0.3] }),   // a mecha forearm
    box([0.16, 0.16, 0.16], [0.1, 0.1, 0.05], '#4a5058', { rot: [0.4, 0.3, 0] }),
    box([0.55, 0.45, 0.55], [0.55, 0.06, 0.5], '#4a5058'),
    box([0.57, 0.05, 0.57], [0.55, 0.36, 0.5], '#ff7a1a', GLOW),
    box([0.18, 1.7, 0.18], [0.6, 0.06, -0.6], HAZARD),
    box([1.5, 0.12, 0.14], [0.0, 1.7, -0.6], HAZARD, { rot: [0, 0.25, 0] }),
    cyl([0.03, 0.55, 0.03], [-0.62, 1.15, -0.42], STEEL),
    cyl([0.3, 0.08, 0.3], [-0.62, 1.07, -0.42], '#c9302a'),
  ],
  // 1×1 on the hull: a battery turret, as in Earth Light. Dragon: a long twin-rail railgun with a
  // glowing breech; Hydra: a boxy missile rack with lit tube mouths.
  emplacement: (level, mode) => {
    const parts = [
      box([0.94, 0.08, 0.94], [0, 0, 0], '#454c55', { slot: 'mat/hull-plate' }),
      cyl([0.72, 0.18, 0.72], [0, 0.08, 0], '#5a626c'),
      torus([0.76, 0.06, 0.76], [0, 0.2, 0], HAZARD),
      cyl([0.5, 0.18, 0.5], [0, 0.26, 0], '#7c8794'),
    ];
    if (mode === 'hydra') {
      parts.push(box([0.5, 0.34, 0.5], [0, 0.44, 0.02], '#6a7480', { rot: [-0.35, 0, 0] }),
        box([0.52, 0.06, 0.52], [0, 0.6, 0.02], '#c9302a', { rot: [-0.35, 0, 0] }));
      // tube mouths on the rack's tilted front face
      for (let i = 0; i < 3; i++) for (const j of [-0.075, 0.075]) parts.push(cyl([0.1, 0.05, 0.1], [-0.15 + i * 0.15, 0.703 + 0.94 * j - 0.025, 0.274 - 0.343 * j], '#ff9a52', { rot: [HALF_PI - 0.35, 0, 0], ...GLOW }));
    } else {
      parts.push(box([0.34, 0.24, 0.42], [0, 0.44, -0.08], '#6a7480'),
        box([0.36, 0.06, 0.44], [0, 0.58, -0.08], '#3a6ad8'),
        ...[-0.07, 0.07].map((x) => box([0.06, 0.07, 1.25], [x, 0.53, 0.55], '#c9ced6', { rot: [-0.18, 0, 0] })),
        box([0.2, 0.1, 0.1], [0, 0.5, 0.08], '#7fe0ff', GLOW),
        box([0.2, 0.05, 0.06], [0, 0.66, 1.1], '#7fe0ff', GLOW));
    }
    return parts;
  },
  // 1×1: a lattice mast with a big tilted dish, a feed horn and a red beacon.
  sensormast: () => [
    box([0.7, 0.08, 0.7], [0, 0, 0], '#4a525c'),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => box([0.05, 1.5, 0.05], [x * 0.12, 0.08, z * 0.12], STEEL, { rot: [z * 0.06, 0, -x * 0.06] })),
    ...[0.45, 0.95].map((y) => torus([0.38, 0.03, 0.38], [0, y, 0], HAZARD)),
    dome([0.95, 0.3, 0.95], [0, 1.45, 0.05], '#eef1f5', { rot: [Math.PI - 0.6, 0, 0] }),
    cyl([0.03, 0.42, 0.03], [0, 1.6, 0.22], STEEL, { rot: [0.6, 0, 0] }),
    dome([0.08, 0.06, 0.08], [0, 1.78, 0.36], '#7fe0ff', GLOW),
    dome([0.1, 0.08, 0.1], [0.3, 1.0, -0.3], BEACON, GLOW),
  ],
  // 1×1: a tapering pylon ringed in glowing blue coils, a crystal emitter on top and a faint
  // shimmering dome of shield around it (the `shimmer` parts: additive and see-through).
  shieldpylon: () => [
    box([0.8, 0.1, 0.8], [0, 0, 0], '#3e4652'),
    cone([0.5, 1.5, 0.5], [0, 0.1, 0], '#9aa6b4'),
    ...[0.35, 0.65, 0.95].map((y, k) => torus([0.46 - k * 0.1, 0.07, 0.46 - k * 0.1], [0, y, 0], '#5fc8ff', GLOW)),
    P('dome', [0.28, 0.32, 0.28], [0, 1.45, 0], '#bff0ff', GLOW),
    dome([2.8, 1.5, 2.8], [0, 0.1, 0], '#0f3158', { shimmer: true }),
  ],
  // 1×1 in space: an array of thin antennae with violet tips and crossbars on a dark pad.
  jammer: () => [
    box([0.86, 0.08, 0.86], [0, 0, 0], '#2c2f3e'),
    box([0.4, 0.22, 0.4], [0, 0.08, 0], '#5a5e70'),
    ...[[-0.3, -0.3, 1.3], [0.3, -0.28, 1.0], [-0.28, 0.3, 0.9], [0.3, 0.3, 1.45], [0, 0, 1.7]].flatMap(([x, z, h]) => [
      cyl([0.035, h, 0.035], [x, 0.08, z], '#c9ced6'),
      box([0.3, 0.025, 0.025], [x, 0.08 + h * 0.6, z], STEEL, { rot: [0, (x + z) * 2, 0] }),
      box([0.22, 0.025, 0.025], [x, 0.08 + h * 0.8, z], STEEL, { rot: [0, (x - z) * 2, 0] }),
      dome([0.08, 0.07, 0.08], [x, 0.08 + h, z], '#c86aff', GLOW),
    ]),
  ],
  // 3×3: a fusion torus on a containment ring, a central column, coolant tanks and four stacks.
  // The torus glows cyan (normal), hot orange (overdrive), and goes dark with no helium-3.
  fusion: (level, mode, b, ctx) => {
    const cold = !!ctx?.noHelium, hot = mode === 'overdrive';
    const core = cold ? '#3a4250' : hot ? '#ffa64a' : '#7fe8ff', ring = cold ? '#2a3038' : hot ? '#ff6a2a' : '#4ac0ff';
    const parts = [
      box([2.94, 0.12, 2.94], [0, 0, 0], '#4a5058', { slot: 'mat/hull-plate' }),
      cyl([2.3, 0.3, 2.3], [0, 0.12, 0], '#6a7480'),
      torus([2.2, 0.3, 2.2], [0, 0.48, 0], '#c9ced6'),
      torus([1.95, 0.22, 1.95], [0, 0.55, 0], core, cold ? {} : GLOW),
      cyl([0.5, 1.2, 0.5], [0, 0.42, 0], '#dfe4ea'),
      cyl([0.54, 0.08, 0.54], [0, 0.95, 0], ring, cold ? {} : GLOW),
      dome([0.5, 0.25, 0.5], [0, 1.62, 0], '#eef1f5'),
      ...[0, 1, 2, 3].map((k) => box([0.9, 0.06, 0.12], [0.55 * Math.cos(k * HALF_PI + 0.785), 0.85, 0.55 * Math.sin(k * HALF_PI + 0.785)], STEEL, { rot: [0, -(k * HALF_PI + 0.785), 0] })),
    ];
    for (const [x, z] of [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]]) {
      parts.push(cyl([0.32, 1.1, 0.32], [x, 0.12, z], '#8a929c'), cyl([0.34, 0.08, 0.34], [x, 1.0, z], HAZARD));
    }
    parts.push(cyl([0.46, 0.5, 0.46], [1.15, 0.12, 0], '#e8eef4', { slot: 'mat/tank' }), dome([0.46, 0.16, 0.46], [1.15, 0.62, 0], '#ff6ae8'),
      cyl([0.46, 0.5, 0.46], [-1.15, 0.12, 0], '#e8eef4', { slot: 'mat/tank' }), dome([0.46, 0.16, 0.46], [-1.15, 0.62, 0], '#ff6ae8'));
    return parts;
  },
  // 1×1: a steel frame of four stacked shelves of pale and violet mushroom caps under a soft glow.
  mushroom: () => {
    const parts = [box([0.9, 0.05, 0.9], [0, 0, 0], '#4a4440'), box([0.06, 1.05, 0.7], [-0.4, 0.05, 0], DARK), box([0.06, 1.05, 0.7], [0.4, 0.05, 0], DARK)];
    for (let k = 0; k < 4; k++) {
      const y = 0.08 + k * 0.26;
      parts.push(box([0.8, 0.035, 0.72], [0, y, 0], '#6a5a4a'), box([0.78, 0.012, 0.03], [0, y + 0.035, 0.34], '#e0b8ff', GLOW));
      for (let j = 0; j < 6; j++) {
        const x = -0.26 + (j % 3) * 0.26, z = j < 3 ? -0.17 : 0.17, s = 0.22 + 0.05 * ((k + j) % 2);
        parts.push(cyl([0.05, 0.07, 0.05], [x, y + 0.035, z], '#efe6d2'), dome([s, 0.11, s], [x, y + 0.1, z], (k + j) % 3 ? '#efdcb8' : '#c49aec'));
      }
    }
    parts.push(dome([0.2, 0.1, 0.2], [0, 1.15, 0], '#d8a8ff', GLOW));
    return parts;
  },
  // 2×2 on the hills: three stepped tiers of white homes with green roofs and lit windows.
  terrace: () => {
    const parts = [];
    for (let r = 0; r < 3; r++) {
      const z = 0.62 - r * 0.62, y = r * 0.22;
      parts.push(box([1.94, 0.1 + y, 0.62], [0, 0, z], '#8a7a5a'));
      for (let c = 0; c < 3 - (r === 2 ? 1 : 0); c++) {
        const x = -0.6 + c * 0.6 + (r === 2 ? 0.3 : 0), h = 0.3 + 0.06 * ((r + c) % 2);
        parts.push(box([0.48, h, 0.42], [x, 0.1 + y, z - 0.05], '#efe8da', { slot: 'mat/hab-facade' }),
          box([0.5, 0.07, 0.44], [x, 0.1 + y + h * 0.45, z - 0.05], '#ffd98a', GLOW),
          box([0.54, 0.06, 0.48], [x, 0.1 + y + h, z - 0.05], '#5fae4a'),
          box([0.4, 0.03, 0.1], [x, 0.1 + y, z + 0.22], '#7cc04a'));
      }
    }
    return parts;
  },
  // 2×2: a warm timber hall with a pitched red roof, lanterns, a hanging sign and a chimney. An Inn
  // gains an upper storey, a Grand Lodge a lit tower.
  lodge: (level) => {
    const lv = Math.max(1, Math.min(3, level || 1)), h = lv >= 2 ? 0.85 : 0.5;
    const parts = [
      box([1.94, 0.05, 1.94], [0, 0, 0], '#6a6e74'),
      box([1.5, h, 1.0], [-0.1, 0.05, -0.2], '#b88a5a'),
      box([1.52, 0.1, 1.02], [-0.1, 0.24, -0.2], '#ffc56a', GLOW),
      ...[-0.55, -0.1, 0.35].map((x) => box([0.08, h, 0.05], [x, 0.05, 0.31], '#6a4a2a')),
      box([1.6, 0.06, 0.62], [-0.1, 0.05 + h + 0.1, -0.45], '#b03a2a', { rot: [0.55, 0, 0] }),
      box([1.6, 0.06, 0.62], [-0.1, 0.05 + h + 0.1, 0.05], '#b03a2a', { rot: [-0.55, 0, 0] }),
      cyl([0.12, 0.5, 0.12], [0.4, 0.05 + h, -0.5], '#7a7066'),
      box([0.5, 0.03, 0.4], [-0.1, 0.05, 0.6], '#9a7450'),                        // the porch
      ...[-0.45, 0.25].flatMap((x) => [cyl([0.025, 0.4, 0.025], [x, 0.05, 0.75], '#3d3632'), dome([0.09, 0.09, 0.09], [x, 0.45, 0.75], '#ffb84a', GLOW)]),
      box([0.3, 0.16, 0.03], [0.68, 0.32, 0.36], '#ffd23a', GLOW),               // the sign
    ];
    if (lv >= 2) parts.push(box([1.53, 0.08, 1.03], [-0.1, 0.05 + h - 0.22, -0.2], '#ffc56a', GLOW));
    if (lv >= 3) parts.push(box([0.42, 1.0, 0.42], [0.7, 0.05, -0.6], '#c9a070'), box([0.44, 0.1, 0.44], [0.7, 0.8, -0.6], '#ffc56a', GLOW),
      cone([0.5, 0.4, 0.5], [0.7, 1.05, -0.6], '#b03a2a'), dome([0.08, 0.08, 0.08], [0.7, 1.45, -0.6], '#ffd23a', GLOW));
    return parts;
  },
  // 1×1: a neat officers' block, navy roof with a gold trim band, lit windows and a flag mast.
  quarters: () => [
    box([0.92, 0.05, 0.92], [0, 0, 0], '#5a6068'),
    box([0.74, 0.62, 0.62], [-0.04, 0.05, 0.04], '#e6e8ec'),
    box([0.76, 0.07, 0.64], [-0.04, 0.22, 0.04], '#ffe3a0', GLOW),
    box([0.76, 0.07, 0.64], [-0.04, 0.46, 0.04], '#ffe3a0', GLOW),
    box([0.8, 0.08, 0.68], [-0.04, 0.67, 0.04], '#24346a'),
    box([0.81, 0.03, 0.69], [-0.04, 0.64, 0.04], '#d9b23a'),
    cyl([0.025, 0.7, 0.025], [0.36, 0.05, -0.36], STEEL),
    box([0.2, 0.12, 0.02], [0.26, 0.6, -0.36], '#3a7ae8'),
  ],

  // ---- version 4 (docs/COLONY-V4.md): the deck buildings
  // 2×2 on a lift shaft (any deck): a steel frame tower over a plate that covers the pit, a lit cage
  // with a yellow gate at its foot, cables up to the winding house, a sheave wheel and a beacon.
  lift: () => {
    const parts = [
      box([2.04, 0.26, 2.04], [0, 0, 0], '#4a5058', { slot: 'mat/hull-plate' }),   // covers the pit and its gold rim
      box([1.6, 0.025, 1.6], [0, 0.26, 0], HAZARD),
      box([1.36, 0.03, 1.36], [0, 0.265, 0], '#2b3138'),
    ];
    const P = 0.8, top = 3.3;
    for (const [x, z] of [[-P, -P], [P, -P], [-P, P], [P, P]]) parts.push(box([0.13, top, 0.13], [x, 0.26, z], STEEL));
    for (const y of [1.3, 2.3, 3.4]) parts.push(
      box([1.73, 0.08, 0.08], [0, y, -P], STEEL), box([1.73, 0.08, 0.08], [0, y, P], STEEL),
      box([0.08, 0.08, 1.73], [-P, y, 0], STEEL), box([0.08, 0.08, 1.73], [P, y, 0], STEEL));
    // cross braces on the two side faces between the ring beams
    for (const [y0, s] of [[1.38, 1], [2.38, -1]]) for (const x of [-P, P]) parts.push(box([0.04, 0.04, 1.86], [x, y0 + 0.43, 0], '#7a838d', { rot: [s * 0.5, 0, 0] }));
    parts.push(
      box([1.05, 0.85, 1.05], [0, 0.29, 0], '#c9ced6'),                    // the cage
      box([1.08, 0.16, 1.08], [0, 0.62, 0], WIN, GLOW),
      box([1.1, 0.07, 1.1], [0, 1.14, 0], HAZARD),
      box([0.56, 0.62, 0.04], [0, 0.3, 0.54], '#e8b52a'),                  // its gate
      box([0.04, 0.6, 0.045], [-0.12, 0.31, 0.545], DARK), box([0.04, 0.6, 0.045], [0.12, 0.31, 0.545], DARK),
      cyl([0.035, 2.2, 0.035], [-0.22, 1.21, 0], '#2b3138'), cyl([0.035, 2.2, 0.035], [0.22, 1.21, 0], '#2b3138'),
      box([1.86, 0.22, 1.86], [0, 3.48, 0], '#6a7480'),                    // the winding house on top
      box([1.0, 0.36, 0.8], [0, 3.7, 0], '#8a929c'),
      box([1.02, 0.08, 0.82], [0, 3.86, 0], WIN, GLOW),
      torus([0.75, 0.16, 0.75], [0, 3.72, 0], HAZARD, { rot: [HALF_PI, 0, 0] }),
      dome([0.2, 0.16, 0.2], [0.6, 3.7, 0.6], BEACON, GLOW),
    );
    return parts;
  },
  // 2×2 on the upper deck: a timber terrace with a planted bed of round trees, a pond, flowers and a
  // small glass greenhouse dome, lamps lit for the night side.
  skygarden: () => [
    box([1.96, 0.08, 1.96], [0, 0, 0], '#9a8460'),
    box([1.84, 0.14, 0.74], [0, 0.08, -0.56], '#5a4a3a'),
    box([1.8, 0.04, 0.7], [0, 0.22, -0.56], '#5fae4a'),
    ...tree(-0.62, -0.58, 1.35, true), ...tree(-0.05, -0.62, 1.1, true), ...tree(0.58, -0.52, 1.5, true),
    ...[-0.8, -0.4, 0.2, 0.75].map((x, k) => box([0.12, 0.05, 0.08], [x, 0.26, -0.22], k % 2 ? '#ff8fd8' : '#ffd23a')),
    cyl([0.82, 0.05, 0.82], [-0.48, 0.08, 0.46], '#3a7ab8'),
    torus([0.88, 0.05, 0.88], [-0.48, 0.08, 0.46], '#bfb3a0'),
    cyl([0.64, 0.06, 0.64], [0.5, 0.08, 0.48], '#dfe6ee'),
    dome([0.6, 0.5, 0.6], [0.5, 0.14, 0.48], '#bfe8ff'),
    cone([0.22, 0.34, 0.22], [0.5, 0.14, 0.48], '#3f8a3a'),
    ...[[-0.9, 0.0], [0.05, 0.88]].flatMap(([x, z]) => [cyl([0.03, 0.42, 0.03], [x, 0.08, z], DARK), dome([0.1, 0.08, 0.1], [x, 0.5, z], '#fff2b0', GLOW)]),
  ],
  // 2×2 on the upper deck: a marble hall with a colonnade and a barrel roof of sky glass, lit art
  // panels between the columns and a gilded statue on the plaza.
  gallery: () => [
    box([1.96, 0.08, 1.96], [0, 0, 0], '#c9c2b4'),
    box([1.72, 0.55, 1.12], [0, 0.08, -0.3], '#ece6da', { slot: 'mat/hab-facade' }),
    cyl([0.62, 1.74, 1.14], [0, -0.24, -0.3], '#9fd6f0', { rot: [0, 0, HALF_PI] }),
    box([1.76, 0.07, 0.22], [0, 0.63, 0.34], '#f4f0e8'),
    ...[-0.78, -0.46, -0.15, 0.15, 0.46, 0.78].map((x) => cyl([0.08, 0.55, 0.08], [x, 0.08, 0.36], '#f4f0e8')),
    ...[[-0.6, '#ff6a8a'], [0, '#ffd23a'], [0.6, '#6ad0ff']].map(([x, c]) => box([0.22, 0.26, 0.03], [x, 0.2, 0.27], c, GLOW)),
    box([0.24, 0.16, 0.24], [-0.62, 0.08, 0.72], '#dcd4c4'),
    cyl([0.1, 0.22, 0.1], [-0.62, 0.24, 0.72], '#d9b23a'),
    dome([0.12, 0.1, 0.12], [-0.62, 0.46, 0.72], '#d9b23a'),
    box([0.7, 0.02, 0.5], [0.4, 0.08, 0.72], '#b03a3a'),
  ],
  // 2×2 on the lower deck: a big round water tank with steel hoops, a glowing level band, a domed
  // lid with a hatch, and its pipe run to a pump block.
  cistern: () => [
    box([1.96, 0.08, 1.96], [0, 0, 0], '#4a5058'),
    cyl([1.62, 1.0, 1.62], [0, 0.08, 0], '#5a7a9a', { slot: 'mat/tank' }),
    torus([1.7, 0.07, 1.7], [0, 0.3, 0], STEEL), torus([1.7, 0.07, 1.7], [0, 0.82, 0], STEEL),
    cyl([1.64, 0.07, 1.64], [0, 0.56, 0], '#4ac0ff', GLOW),
    dome([1.62, 0.36, 1.62], [0, 1.08, 0], '#6a8aa8'),
    cyl([0.32, 0.1, 0.32], [0, 1.4, 0], STEEL),
    box([0.06, 1.2, 0.08], [0.82, 0.08, 0.1], HAZARD),
    cyl([0.14, 0.7, 0.14], [0.62, 0.2, -0.62], '#8a929c', { rot: [0, 0, HALF_PI] }),
    box([0.4, 0.36, 0.4], [-0.72, 0.08, 0.72], DARK),
    box([0.42, 0.06, 0.42], [-0.72, 0.3, 0.72], '#4aa8e8', GLOW),
  ],
  // 2×2 on the lower deck: a derrick over a bore glowing from the old core, two copper heat
  // exchangers with lit vents and a hazard-striped wellhead.
  geotap: () => {
    const parts = [
      box([1.96, 0.1, 1.96], [0, 0, 0], '#3a3430'),
      torus([1.1, 0.14, 1.1], [0, 0.1, 0], '#6a6460'),
      cyl([0.86, 0.06, 0.86], [0, 0.1, 0], '#ff6a1a', GLOW),
      cyl([0.12, 2.0, 0.12], [0, 0.1, 0], STEEL),
      box([0.34, 0.24, 0.34], [0, 2.05, 0], HAZARD),
      torus([0.7, 0.1, 0.7], [0, 0.9, 0], '#ff9a3a', GLOW),
      dome([0.16, 0.12, 0.16], [0, 2.29, 0], BEACON, GLOW),
    ];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(box([0.08, 2.1, 0.08], [x * 0.38, 0.05, z * 0.38], '#8a929c', { rot: [-z * 0.17, 0, x * 0.17] }));
    for (const [x, z] of [[-0.68, 0.68], [0.68, 0.68]]) parts.push(
      cyl([0.44, 0.75, 0.44], [x, 0.1, z], '#c4773a'), torus([0.5, 0.06, 0.5], [x, 0.4, z], '#7a4a2a'),
      cyl([0.3, 0.06, 0.3], [x, 0.85, z], '#ffb46a', GLOW));
    parts.push(box([0.5, 0.3, 0.36], [0.62, 0.1, -0.66], DARK), box([0.52, 0.06, 0.38], [0.62, 0.28, -0.66], '#ffb46a', GLOW));
    return parts;
  },
  // 1×1 (main and lower deck): a squat pump house with a motor stack, a blue impeller wheel, the
  // outflow pipe and a green running light.
  pumpstation: () => [
    box([0.92, 0.06, 0.92], [0, 0, 0], '#5a6068'),
    box([0.5, 0.38, 0.46], [-0.12, 0.06, -0.1], '#5a7a8a'),
    box([0.53, 0.05, 0.49], [-0.12, 0.44, -0.1], DARK),
    cyl([0.18, 0.46, 0.18], [0.27, 0.06, -0.24], '#8a929c'),
    dome([0.2, 0.1, 0.2], [0.27, 0.52, -0.24], STEEL),
    torus([0.36, 0.08, 0.36], [0.24, 0.2, 0.22], '#4aa8e8', { rot: [0, 0, HALF_PI] }),
    cyl([0.12, 0.4, 0.12], [-0.12, -0.02, 0.25], '#4a9ae0', { rot: [HALF_PI, 0, 0] }),
    box([0.08, 0.06, 0.03], [-0.12, 0.3, 0.14], '#5fff8a', GLOW),
  ],

  // ---- version 6 (docs/COLONY-V6.md): the big city
  // 1×1: an armoured supply bunker with hazard trim, ration crates, a water drum and air canisters.
  reserve: () => [
    box([0.92, 0.05, 0.92], [0, 0, 0], '#5a6068'),
    box([0.62, 0.42, 0.56], [-0.08, 0.05, -0.1], '#6f7a5a'),
    cyl([0.62, 0.56, 0.3], [-0.08, 0.36, -0.1], '#7a8664', { rot: [0, 0, HALF_PI] }),
    box([0.64, 0.05, 0.58], [-0.08, 0.05, -0.1], HAZARD),
    box([0.22, 0.28, 0.03], [-0.08, 0.05, 0.19], '#3a3f34'),
    box([0.08, 0.08, 0.02], [-0.08, 0.26, 0.205], '#e84a3a', GLOW),
    box([0.2, 0.14, 0.18], [0.3, 0.05, 0.28], '#b8945a'), box([0.18, 0.12, 0.16], [0.3, 0.19, 0.28], '#c8a46a'),
    cyl([0.16, 0.26, 0.16], [0.32, 0.05, -0.02], '#3a7ae0'),
    ...[-0.36, -0.22].map((x) => cyl([0.08, 0.3, 0.08], [x, 0.05, 0.32], '#e8eef4')),
    dome([0.08, 0.06, 0.08], [-0.08, 0.66, -0.1], '#5fff8a', GLOW),
  ],
  // 2×2: a long ribbed shed with a curved roof, loading bays and crates stacked outside.
  warehouse: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#5a5e64'),
    box([1.7, 0.7, 1.3], [0, 0.06, -0.2], '#8a929c'),
    dome([1.7, 0.36, 1.3], [0, 0.76, -0.2], '#a8b0b8'),
    ...[-0.5, 0, 0.5].map((x) => box([0.34, 0.42, 0.04], [x, 0.06, 0.46], '#3c4048')),
    ...[[-0.6, 0.75], [-0.25, 0.8], [0.55, 0.78]].map(([x, z]) => box([0.26, 0.22, 0.26], [x, 0.06, z], '#c9954a')),
    box([0.26, 0.22, 0.26], [-0.42, 0.28, 0.77], '#5f9fd0'),
    box([1.72, 0.04, 0.04], [0, 0.78, 0.46], '#f5c542', GLOW),
  ],
  // 2×2: two cream silos with green domed tops, a conveyor bridge and a loading house.
  granary: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#7a7466'),
    ...[[-0.45, -0.4], [0.45, -0.4]].flatMap(([x, z]) => [
      cyl([0.78, 1.6, 0.78], [x, 0.06, z], '#e8dfc8', { slot: 'mat/tank' }),
      torus([0.82, 0.05, 0.82], [x, 0.6, z], '#b8a888'), torus([0.82, 0.05, 0.82], [x, 1.2, z], '#b8a888'),
      dome([0.78, 0.36, 0.78], [x, 1.66, z], '#5a9a7a'),
    ]),
    box([0.9, 0.16, 0.2], [0, 1.45, -0.4], '#9a9488'),
    box([1.3, 0.5, 0.6], [0, 0.06, 0.55], '#c9b890'),
    box([1.34, 0.06, 0.64], [0, 0.56, 0.55], '#8a5a3a'),
    box([0.4, 0.32, 0.03], [0, 0.06, 0.86], '#5a4a3a'),
    box([0.5, 0.06, 0.04], [0, 0.42, 0.87], '#ffd98a', GLOW),
    box([0.3, 0.04, 0.2], [0.55, 0.06, 0.9], '#e8c040'),
  ],
  // 3×3: a glass tower of lit green floors under magenta grow light, a louvred roof and a water tank.
  // Version 14: a Deep-Tray Farm is taller with side greenhouses, an Agri-Spire taller still under a glass crown;
  // four Agri-Spires in a square are drawn by the lead as one Biosphere Ring (lifeMegaKit).
  vertfarm: (level, mode, b) => {
    const lv = Math.max(1, Math.min(4, level || 1));
    if (lv === 4) return b?.mega && b.mega.lead !== b.id ? [] : lifeMegaKit('vertfarm', b?.mega);
    const parts = [box([2.94, 0.1, 2.94], [0, 0, 0], '#4a5058', { slot: 'mat/hull-plate' })];
    const W = lv === 3 ? 1.9 : 2.1, H = [3.0, 4.6, 6.4][lv - 1], F = [6, 9, 12][lv - 1];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(box([0.12, H, 0.12], [x * W / 2, 0.1, z * W / 2], '#e8eef4'));
    for (let k = 0; k < F; k++) {
      const y = 0.1 + k * (H / F);
      parts.push(box([W, 0.06, W], [0, y, 0], '#dfe6ee'),
        box([W - 0.2, 0.16, W - 0.2], [0, y + 0.06, 0], '#4fb84a'),
        box([W - 0.1, 0.05, W - 0.1], [0, y + H / F - 0.08, 0], '#ff5ad8', GLOW));
    }
    parts.push(box([W + 0.04, 0.1, W + 0.04], [0, 0.1 + H, 0], '#c9ced6'),
      cyl([0.5, 0.45, 0.5], [0.55, 0.2 + H, 0.55], '#8ab4d8', { slot: 'mat/tank' }),
      ...[-0.6, -0.2, 0.2].map((x) => box([0.3, 0.04, 0.9], [x, 0.3 + H, -0.4], '#2a3a5a', { rot: [0.4, 0, 0] })),
      box([0.8, 0.4, 0.3], [0, 0.1, 1.3], '#6a7480'), box([0.3, 0.2, 0.2], [0.7, 0.1, 1.3], '#7cc04a'));
    if (lv >= 2) for (const sx of [-1, 1]) parts.push(box([0.36, 1.4, 1.6], [sx * 1.25, 0.1, -0.2], '#bfe8d0', { slot: 'mat/glass' }), box([0.38, 0.06, 1.62], [sx * 1.25, 0.8, -0.2], '#ff5ad8', GLOW));
    if (lv === 3) parts.push(dome([1.5, 0.9, 1.5], [0, 0.4 + H, 0], '#9ad8a0', { shimmer: true }), cyl([0.05, 1.0, 0.05], [0, 0.4 + H, 0], STEEL), dome([0.12, 0.12, 0.12], [0, 1.4 + H, 0], BEACON, GLOW),
      torus([2.3, 0.07, 2.3], [0, H * 0.5, 0], '#7cff9a', GLOW));
    return parts;
  },
  // 3×3: condenser towers, a sawtooth pump hall and two round settling pools of blue water.
  waterworks: (level, mode, b) => {
    const lv = Math.max(1, Math.min(4, level || 1));
    if (lv === 4) return b?.mega && b.mega.lead !== b.id ? [] : lifeMegaKit('waterworks', b?.mega);
    const parts = waterworksBase();
    if (lv >= 2) parts.push(...[-0.95, -0.35, 0.25].flatMap((x) => [cyl([0.44, 1.2, 0.44], [x, 1.88, -0.95], '#e2e8ee', { slot: 'mat/tank' }), torus([0.48, 0.06, 0.48], [x, 2.7, -0.95], '#3a7ae0', GLOW)]),
      box([0.9, 1.1, 0.8], [0.85, 0.68, -0.7], '#b8c0c8'));
    if (lv === 3) parts.push(cyl([0.7, 4.6, 0.7], [0.85, 0.08, 0.8], '#eef2f6', { slot: 'mat/tank' }), ...[1.2, 2.2, 3.2, 4.2].map((y) => torus([0.74, 0.07, 0.74], [0.85, y, 0.8], '#4aa8e8', GLOW)),
      dome([0.7, 0.5, 0.7], [0.85, 4.68, 0.8], '#bfe0ff'), box([0.06, 4.0, 0.3], [0.45, 0.4, 0.8], '#4aa8e8', { shimmer: true }));
    return parts;
  },
  // 3×3: a tall stepped air plant with intake fans, glowing cyan stacks and vapour chimneys.
  atmoproc: (level, mode, b) => {
    const lv = Math.max(1, Math.min(4, level || 1));
    if (lv === 4) return b?.mega && b.mega.lead !== b.id ? [] : lifeMegaKit('atmoproc', b?.mega);
    const parts = atmoprocBase();
    if (lv >= 2) parts.push(box([0.8, 1.2, 0.8], [0, 2.68, 0.1], '#f4f6f8'), box([0.84, 0.1, 0.84], [0, 3.3, 0.1], WIN, GLOW),
      ...[-1, 1].map((sx) => cyl([0.3, 2.6, 0.3], [sx * 0.95, 1.08, 1.0], '#c9ced6')), ...[-1, 1].map((sx) => dome([0.4, 0.4, 0.4], [sx * 0.95, 3.7, 1.0], '#ffffff', { shimmer: true })));
    if (lv === 3) parts.push(cyl([0.5, 2.8, 0.5], [0, 3.88, 0.1], '#e8ecf0'), ...[4.6, 5.6, 6.4].map((y) => torus([0.62, 0.07, 0.62], [0, y, 0.1], '#7fe0ff', GLOW)),
      dome([1.4, 0.9, 1.4], [0, 6.7, 0.1], '#dff6ff', { shimmer: true }), dome([0.14, 0.14, 0.14], [0, 6.68, 0.1], BEACON, GLOW));
    return parts;
  },
  // 2×2 in space: a silver faceted dish on a gold truss focusing on a boiler pod, a radiator module below.
  sunmirror: () => [
    box([1.9, 0.08, 1.9], [0, 0, 0], '#3a4048', { slot: 'mat/hull-plate' }),
    box([0.7, 0.35, 0.5], [0, 0.08, 0.55], '#8a929c'),
    ...[-0.5, -0.3, 0.3, 0.5].map((x) => box([0.12, 0.3, 0.5], [x, 0.12, 0.55], '#c9ced6')),
    box([0.1, 1.1, 0.1], [0, 0.08, -0.1], '#d9b23a'),
    dome([1.8, 0.45, 1.8], [0, 0.9, -0.2], '#dfe8f2', { rot: [-1.0, 0, 0] }),
    torus([1.84, 0.05, 1.84], [0, 0.9, -0.2], '#d9b23a', { rot: [-1.0 + HALF_PI, 0, 0] }),
    box([0.05, 0.05, 1.0], [0, 1.3, 0.3], '#d9b23a', { rot: [0.5, 0, 0] }),
    dome([0.26, 0.26, 0.26], [0, 1.42, 0.62], '#ffd23a', GLOW),
  ],
  // 2×2: a slim white high-rise of lit floors and balconies; a Tower is taller, a Spire taller still with a mast.
  towerblock: (level) => {
    const lv = Math.max(1, Math.min(4, level || 1)), h = [1.6, 2.6, 3.6, 4.8][lv - 1], w = lv >= 3 ? (lv === 4 ? 1.1 : 1.2) : 1.36;   // version 9: a Skyscraper
    const parts = [box([1.96, 0.06, 1.96], [0, 0, 0], '#6a6e74'), box([1.9, 0.03, 0.5], [0, 0.06, 0.72], '#6fbf4a'),
      box([w, h, w], [0, 0.06, -0.1], '#ece6da', { slot: 'mat/hab-facade' })];
    for (let y = 0.3; y < h - 0.1; y += 0.32) parts.push(box([w + 0.03, 0.08, w + 0.03], [0, 0.06 + y, -0.1], '#ffd98a', GLOW), box([w + 0.14, 0.03, 0.12], [0, 0.04 + y, -0.1 + w / 2 + 0.05], '#d8d0c0'));
    parts.push(box([w - 0.1, 0.08, w - 0.1], [0, 0.06 + h, -0.1], '#5fae4a'), ...tree(0.3, -0.3, 0.5, true).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + h + 0.1, p.pos[2]] })),
      box([0.6, 0.3, 0.2], [0, 0.06, 0.6], '#bfe8ff'));
    if (lv >= 3) parts.push(cyl([0.05, 0.7, 0.05], [-0.3, 0.14 + h, -0.4], STEEL), dome([0.1, 0.08, 0.1], [-0.3, 0.84 + h, -0.4], BEACON, GLOW));
    if (lv === 4) parts.push(torus([1.2, 0.06, 1.2], [0, 0.1 + h, -0.1], '#ffd23a', GLOW));
    return parts;
  },
  // 3×3: a stepped white and gold pyramid-tower of garden terraces round a glowing atrium, rising to a spire.
  arcology: () => {
    const parts = [box([2.96, 0.08, 2.96], [0, 0, 0], '#b8b2a4')];
    const steps = [[2.6, 0.9], [2.1, 0.9], [1.6, 0.9], [1.1, 0.8], [0.6, 0.7]];
    let y = 0.08;
    for (const [w, h] of steps) {
      parts.push(box([w, h, w], [0, y, 0], '#f2ede2', { slot: 'mat/hab-facade' }),
        box([w + 0.02, 0.07, w + 0.02], [0, y + h * 0.5, 0], '#ffd98a', GLOW),
        box([w + 0.04, 0.06, w + 0.04], [0, y + h, 0], '#5fae4a'));
      y += h + 0.06;
    }
    parts.push(cyl([0.08, 1.0, 0.08], [0, y, 0], '#d9b23a'), dome([0.14, 0.12, 0.14], [0, y + 1.0, 0], '#fff2b0', GLOW),
      torus([2.9, 0.06, 2.9], [0, 1.6, 0], '#c9ced6'),
      box([0.7, 1.4, 0.04], [0, 0.08, 1.31], '#ffd98a', GLOW),
      ...[[-1.15, 1.15], [1.15, 1.15], [-1.15, -1.15], [1.15, -1.15]].flatMap(([x, z]) => tree(x * 0.85, z * 0.85, 0.5, true).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + 0.98, p.pos[2]] }))));
    return parts;
  },
  // 2×2: a terminal with a sweeping white roof, a glass front, a lit sign arch, banners and a boarding tube.
  arrivals: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#6a7078'),
    box([1.7, 0.55, 1.0], [0, 0.06, -0.25], '#bfe8ff'),
    cyl([1.1, 1.76, 1.2], [0, 0.35, -0.25], '#f4f6f8', { rot: [0, 0, HALF_PI] }),
    box([1.72, 0.12, 1.02], [0, 0.3, -0.25], '#ffd98a', GLOW),
    torus([0.7, 0.08, 0.7], [0, 0.06, 0.45], '#ffd23a', { rot: [HALF_PI, 0, 0], glow: true }),
    ...[-0.8, -0.55, 0.55, 0.8].flatMap((x, k) => [cyl([0.03, 0.7, 0.03], [x, 0.06, 0.75], DARK), box([0.12, 0.25, 0.02], [x + 0.07, 0.45, 0.75], ['#ff6a8a', '#6ad0ff', '#ffd23a', '#7cc04a'][k])]),
    cyl([0.3, 0.8, 0.3], [1.0, 0.4, -0.5], '#dfe3ea', { rot: [0, 0, HALF_PI] }),
  ],
  // 3×3: a round square with a fountain, a columned town hall with a clock tower, a schoolhouse and market stalls.
  plaza: () => [
    box([2.96, 0.06, 2.96], [0, 0, 0], '#d8d0c0'),
    cyl([0.9, 0.12, 0.9], [0, 0.06, 0.2], '#bfb3a0'), cyl([0.76, 0.04, 0.76], [0, 0.17, 0.2], '#4ac0ff', GLOW),
    cyl([0.12, 0.4, 0.12], [0, 0.17, 0.2], '#e8e0d0'), dome([0.3, 0.2, 0.3], [0, 0.55, 0.2], '#bfe8ff', { shimmer: true }),
    box([1.4, 0.7, 0.7], [-0.3, 0.06, -1.0], '#f4f0e8', { slot: 'mat/hab-facade' }),
    ...[-0.9, -0.6, -0.3, 0, 0.3].map((x) => cyl([0.08, 0.6, 0.08], [x, 0.06, -0.6], '#ffffff')),
    box([1.44, 0.1, 0.74], [-0.3, 0.76, -1.0], '#c9b890'),
    box([0.34, 1.6, 0.34], [0.75, 0.06, -1.05], '#ece6da'), cyl([0.26, 0.04, 0.26], [0.75, 1.3, -0.87], '#ffe3a0', { rot: [HALF_PI, 0, 0], glow: true }),
    cone([0.44, 0.4, 0.44], [0.75, 1.66, -1.05], '#24346a'),
    box([0.8, 0.5, 0.6], [-1.0, 0.06, 0.9], '#e8dcc4'), box([0.84, 0.06, 0.64], [-1.0, 0.56, 0.9], '#b03a2a', { rot: [0.3, 0, 0] }),
    ...[0.4, 0.8, 1.2].map((x, k) => box([0.34, 0.06, 0.34], [x, 0.45, 1.0], ['#ff6a6a', '#ffd23a', '#6ad0ff'][k])),
    ...[0.4, 0.8, 1.2].map((x) => box([0.3, 0.3, 0.3], [x, 0.06, 1.0], '#9a7450')),
    ...tree(1.1, 0.0, 0.8, true), ...tree(-1.15, -0.05, 0.8, true),
  ],
  // 2×2 on the hull: a sloped rail of glowing blue rings, a cargo pod at its foot, a capacitor bank and a beacon.
  massdriver: () => [
    box([1.96, 0.12, 1.96], [0, 0, 0], '#4a525c', { slot: 'mat/hull-plate' }),
    box([0.5, 0.12, 2.3], [0.2, 0.7, -0.1], '#8a929c', { rot: [0.5, 0, 0] }),
    ...[-0.8, -0.35, 0.1, 0.55].map((z, k) => torus([0.6, 0.08, 0.6], [0.2, 0.25 + (0.55 - z) * 0.55, z], '#4ac0ff', { rot: [HALF_PI - 0.5, 0, 0], glow: true })),
    cyl([0.32, 0.6, 0.32], [0.2, 0.25, 0.75], '#f4f6f8', { rot: [HALF_PI - 0.5, 0, 0] }),
    box([0.34, 0.06, 0.1], [0.2, 0.42, 0.8], '#ff8a2a'),
    box([0.6, 0.45, 0.6], [-0.6, 0.12, 0.55], '#9aa3ad'), box([0.62, 0.08, 0.62], [-0.6, 0.4, 0.55], WIN, GLOW),
    ...[-0.8, -0.5].map((x) => cyl([0.22, 0.5, 0.22], [x, 0.12, -0.5], '#c4773a')),
    cyl([0.04, 0.6, 0.04], [-0.6, 0.57, 0.55], STEEL), dome([0.12, 0.1, 0.12], [-0.6, 1.17, 0.55], BEACON, GLOW),
  ],

  // ---------------------------------------------------------------- version 7 (docs/COLONY-V7.md): zoning and growth
  // The three quads are 2×2 lots that grow by level (1 = the empty lot, 6 = the top): each level is bigger and taller.
  // Residential reads cream and green, commercial blue and gold with striped awnings, industrial grey and orange.
  livingquad: (level, mode, b) => quadKit('R', level, b),
  marketquad: (level, mode, b) => quadKit('C', level, b),
  workshopquad: (level, mode, b) => quadKit('I', level, b),
  // 2×2: a cream schoolhouse with a red roof and a bell cupola, a green playing field with goal posts and a flag.
  school: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#8a8e94'),
    box([1.9, 0.03, 0.8], [0, 0.06, 0.52], '#5fae4a'), box([1.5, 0.01, 0.04], [0, 0.09, 0.52], '#f4f6f8'),
    ...[-0.7, 0.7].flatMap((x) => [box([0.03, 0.22, 0.3], [x, 0.09, 0.52], '#f4f6f8')]),
    box([1.6, 0.6, 0.8], [-0.1, 0.06, -0.5], '#efe4c8', { slot: 'mat/hab-facade' }),
    box([1.64, 0.08, 0.84], [-0.1, 0.3, -0.5], '#ffd98a', GLOW),
    box([1.7, 0.14, 0.9], [-0.1, 0.66, -0.5], '#b03a2a'), box([1.2, 0.12, 0.5], [-0.1, 0.8, -0.5], '#b03a2a'),
    box([0.26, 0.3, 0.26], [-0.1, 0.92, -0.5], '#f4f0e8'), cone([0.3, 0.26, 0.3], [-0.1, 1.22, -0.5], '#24346a'),
    cyl([0.12, 0.02, 0.12], [-0.1, 1.06, -0.36], '#ffe3a0', { rot: [HALF_PI, 0, 0], glow: true }),
    cyl([0.02, 0.7, 0.02], [0.8, 0.06, -0.85], STEEL), box([0.22, 0.14, 0.01], [0.92, 0.6, -0.85], '#4ac0ff'),
    ...tree(0.85, 0.05, 0.6, true),
  ],
  // 2×2: a tram stop: a long platform under a curved glass canopy, a glowing rail and a white tram, a round sign.
  transit: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#6a7078'),
    box([1.96, 0.04, 0.5], [0, 0.06, 0.55], '#3d444d'),
    ...[0.42, 0.68].map((z) => box([1.96, 0.03, 0.04], [0, 0.1, z], '#7fe0ff', GLOW)),
    box([1.3, 0.3, 0.36], [0.15, 0.13, 0.55], '#f4f6f8'), box([1.32, 0.08, 0.38], [0.15, 0.28, 0.55], WIN, GLOW),
    box([0.04, 0.24, 0.38], [0.82, 0.13, 0.55], '#ff8a2a'),
    box([1.8, 0.16, 0.8], [0, 0.06, -0.25], '#c9ced6'),
    ...[-0.8, -0.27, 0.27, 0.8].map((x) => cyl([0.05, 0.6, 0.05], [x, 0.22, -0.25], '#f4f6f8')),
    cyl([0.9, 1.86, 0.9], [0, 0.6, -0.25], '#bfe8ff', { rot: [0, 0, HALF_PI] }),
    box([1.88, 0.05, 0.92], [0, 0.82, -0.25], '#ffd98a', GLOW),
    cyl([0.03, 0.9, 0.03], [-0.9, 0.06, 0.15], DARK), cyl([0.26, 0.04, 0.26], [-0.9, 0.96, 0.15], '#4ac0ff', { rot: [HALF_PI, 0, 0], glow: true }),
  ],
  // 1×1: a tall white pylon carrying a slim beam of the high line, a glass station pod on top with a glowing ring.
  monorail: () => [
    box([0.94, 0.05, 0.94], [0, 0, 0], '#6a7078'),
    cyl([0.22, 1.5, 0.22], [0, 0.05, 0], '#f4f6f8'),
    box([0.12, 0.6, 0.6], [0, 0.05, 0.1], '#9aa3ad'),
    box([0.96, 0.14, 0.22], [0, 1.55, 0], '#d9dde3'), box([0.98, 0.03, 0.06], [0, 1.69, 0], '#7fe0ff', GLOW),
    cyl([0.7, 0.36, 0.5], [0, 1.72, 0], '#bfe8ff'), dome([0.7, 0.2, 0.5], [0, 2.08, 0], '#f4f6f8'),
    torus([0.78, 0.05, 0.58], [0, 1.9, 0], '#ffd23a', GLOW),
  ],
  // 2×2: stacks of coloured shipping containers, a yellow gantry crane over a rail siding and a little office.
  freightyard: () => {
    const parts = [box([1.96, 0.06, 1.96], [0, 0, 0], '#5a5e64'),
      ...[-0.35, -0.15].map((z) => box([1.96, 0.02, 0.04], [0, 0.06, z], '#9aa3ad'))];
    const C = ['#c4473a', '#3a7ac4', '#e8b52a', '#3aa06a', '#d8d0c0', '#c46a3a'];
    let k = 0;
    for (const [x, z, n] of [[-0.6, -0.75, 3], [0.1, -0.75, 2], [0.7, -0.75, 1], [-0.6, 0.45, 2], [0.1, 0.45, 3], [0.1, 0.8, 1]]) {
      for (let h = 0; h < n; h++) parts.push(box([0.6, 0.22, 0.3], [x, 0.06 + h * 0.23, z], C[k++ % C.length]));
    }
    parts.push(...[-0.95, 0.95].flatMap((x) => [box([0.08, 1.2, 0.08], [x, 0.06, -0.55], HAZARD), box([0.08, 1.2, 0.08], [x, 0.06, 0.05], HAZARD)]),
      box([2.0, 0.12, 0.16], [0, 1.26, -0.55], HAZARD), box([2.0, 0.12, 0.16], [0, 1.26, 0.05], HAZARD),
      box([0.3, 0.2, 0.7], [0.3, 1.1, -0.25], '#d9a02a'), cyl([0.02, 0.5, 0.02], [0.3, 0.6, -0.25], DARK),
      box([0.4, 0.4, 0.3], [0.75, 0.06, 0.6], '#e8eef4'), box([0.42, 0.06, 0.32], [0.75, 0.3, 0.6], WIN, GLOW),
      dome([0.08, 0.06, 0.08], [0.95, 1.38, 0.05], BEACON, GLOW));
    return parts;
  },

  // ---------------------------------------------------------------- version 8 (docs/COLONY-V8.md): landmarks
  // One of a kind each, so each is a skyline of its own: taller and busier than anything around it, with a gold
  // trim band (the landmarks' colour in the build menu) somewhere on every one.
  // 3×3: a long hall under a sawtooth glass roof, a yellow gantry over a yard with a half-built machine, a drafting
  // tower with a round clock, and a chimney.
  workshop: () => [
    box([2.96, 0.08, 2.96], [0, 0, 0], '#5a6068', { slot: 'mat/hull-plate' }),
    box([2.7, 0.95, 1.2], [-0.05, 0.08, -0.75], '#9a5a44'), box([2.72, 0.1, 1.22], [-0.05, 0.5, -0.75], '#ffd98a', GLOW),
    ...[-1.0, -0.33, 0.34, 1.01].map((x) => box([0.62, 0.36, 0.06], [x - 0.05, 1.08, -0.75], '#bfe8ff', { rot: [0, 0, 0], glow: false })),
    ...[-1.0, -0.33, 0.34, 1.01].map((x) => box([0.66, 0.08, 1.26], [x - 0.05, 1.03, -0.75], '#c9ced6', { rot: [0, 0, 0.5] })),
    box([0.7, 2.3, 0.7], [1.05, 0.08, 0.95], '#e8e0d0', { slot: 'mat/hab-facade' }), box([0.72, 0.08, 0.72], [1.05, 1.5, 0.95], '#ffd98a', GLOW),
    cyl([0.4, 0.04, 0.4], [1.05, 1.85, 1.31], '#fff2c0', { rot: [HALF_PI, 0, 0], glow: true }), cone([0.8, 0.45, 0.8], [1.05, 2.38, 0.95], '#24346a'),
    ...[-1.3, 0.5].flatMap((x) => [box([0.1, 1.9, 0.1], [x, 0.08, 0.1], HAZARD), box([0.1, 1.9, 0.1], [x, 0.08, 1.3], HAZARD)]),
    box([1.95, 0.14, 0.14], [-0.4, 1.98, 0.1], HAZARD), box([1.95, 0.14, 0.14], [-0.4, 1.98, 1.3], HAZARD),
    box([0.3, 0.24, 1.3], [-0.5, 1.8, 0.7], '#d9a02a'), cyl([0.02, 0.8, 0.02], [-0.5, 1.0, 0.7], DARK),
    cyl([0.36, 0.5, 0.36], [-0.5, 0.25, 0.7], '#7a8a9a'), box([0.7, 0.25, 0.4], [-0.5, 0.08, 0.7], '#4a525c'), box([0.12, 0.6, 0.12], [-0.2, 0.33, 0.7], '#ff8a2a'),
    cyl([0.22, 2.2, 0.22], [-1.25, 0.08, -1.25], '#7a5a4a'), torus([0.26, 0.05, 0.26], [-1.25, 2.1, -1.25], BEACON, GLOW),
    dome([0.12, 0.1, 0.12], [1.05, 2.83, 0.95], BEACON, GLOW),
  ],
  // 3×3: terraced lawns rising to a domed white pavilion with columns, a round lake with a fountain, a curved
  // glasshouse, gravel paths and flowering trees.
  govgarden: () => [
    box([2.96, 0.06, 2.96], [0, 0, 0], '#4f9a3a'),
    box([2.4, 0.22, 1.5], [0, 0.06, -0.6], '#5fae4a'), box([1.7, 0.22, 1.0], [0, 0.28, -0.8], '#6abf52'), box([2.42, 0.05, 1.52], [0, 0.26, -0.6], '#ffd98a'),
    ...[-0.6, -0.3, 0, 0.3, 0.6].map((a) => cyl([0.07, 0.8, 0.07], [Math.sin(a * 2.6) * 0.5, 0.5, -0.8 + Math.cos(a * 2.6) * 0.32], '#f4f0e8')),
    cyl([1.15, 0.1, 0.8], [0, 1.3, -0.8], '#f4f0e8'), dome([1.0, 0.75, 0.7], [0, 1.4, -0.8], '#f8f6f0', { slot: 'mat/hab-facade' }),
    cyl([0.06, 0.4, 0.06], [0, 2.1, -0.8], '#d9b23a'), dome([0.12, 0.1, 0.12], [0, 2.5, -0.8], '#fff2b0', GLOW),
    cyl([1.2, 0.05, 1.0], [-0.55, 0.06, 0.85], '#3a8ae0', GLOW), cyl([0.1, 0.35, 0.1], [-0.55, 0.06, 0.85], '#e8e0d0'), dome([0.24, 0.2, 0.24], [-0.55, 0.4, 0.85], '#bfe8ff', { shimmer: true }),
    box([0.5, 0.06, 0.16], [-0.55, 0.12, 1.38], '#c9b890'),
    cyl([0.7, 1.0, 0.7], [0.95, 0.06, 0.85], '#cfefff', { rot: [HALF_PI, 0, 0] }), box([0.72, 0.08, 1.02], [0.95, 0.06, 0.85], '#e8eef4'),
    box([0.16, 0.02, 1.4], [0, 0.07, 0.8], '#d8ccb0'),
    ...[[-1.25, -1.25], [1.25, -1.25], [-1.25, 0.1], [1.25, 0.1], [0.3, 1.25], [-1.25, 1.3]].flatMap(([x, z], k) => tree(x, z, 0.9, k % 2 === 0)),
    ...[[-0.3, 0.3], [0.35, 0.3]].map(([x, z]) => dome([0.22, 0.24, 0.22], [x, 0.06, z], '#ff9ad0')),
  ],
  // 3×3: a great white dome split open with a long telescope, Sato's watch tower with a lit band and a radar dish,
  // a smaller antenna dome and a beacon.
  observatory: () => [
    box([2.96, 0.08, 2.96], [0, 0, 0], '#59616b', { slot: 'mat/hull-plate' }),
    ...[-1.4, 1.4].map((x) => box([0.04, 0.02, 2.8], [x, 0.08, 0], '#4ac0ff', GLOW)),
    cyl([2.0, 0.7, 2.0], [-0.35, 0.08, -0.3], '#dfe3ea'), dome([2.0, 1.4, 2.0], [-0.35, 0.78, -0.3], '#f4f6f8'),
    box([0.34, 1.0, 1.5], [-0.35, 1.2, -0.3], '#2a3038', { rot: [0.5, 0, 0] }),
    cyl([0.24, 1.9, 0.24], [-0.35, 1.5, -0.1], '#c9ced6', { rot: [-0.7, 0, 0] }), cyl([0.26, 0.06, 0.26], [-0.35, 2.25, -0.8], '#7fe0ff', { rot: [-0.7, 0, 0], glow: true }),
    box([0.7, 3.0, 0.7], [1.0, 0.08, 1.0], '#e8eef4'), box([0.72, 0.16, 0.72], [1.0, 2.5, 1.0], WIN, GLOW), box([0.72, 0.08, 0.72], [1.0, 1.4, 1.0], '#ffd98a', GLOW),
    box([0.9, 0.1, 0.9], [1.0, 3.08, 1.0], DARK), cyl([0.04, 0.5, 0.04], [1.0, 3.18, 1.0], STEEL),
    cyl([0.6, 0.06, 0.6], [1.0, 3.6, 1.0], '#c9ced6', { rot: [0.7, 0, 0] }), dome([0.12, 0.1, 0.12], [1.0, 3.68, 1.0], BEACON, GLOW),
    cyl([0.8, 0.3, 0.8], [-0.9, 0.08, 1.0], '#c9ced6'), dome([0.8, 0.5, 0.8], [-0.9, 0.38, 1.0], '#f4f6f8'),
    ...[-0.15, 0.15].map((dx) => cyl([0.02, 0.8, 0.02], [-0.9 + dx, 0.8, 1.0], STEEL)),
  ],
  // 3×3: a stepped white plinth with a gold band, a tall tapering tower with lit bands, a faceted glass lantern
  // blazing gold at the top, a beam of light up into the dark (see-through), and four lamp posts.
  lantern: () => [
    box([2.96, 0.12, 2.96], [0, 0, 0], '#d8d0c0'), box([2.3, 0.3, 2.3], [0, 0.12, 0], '#efe8da'), box([2.32, 0.06, 2.32], [0, 0.36, 0], '#ffd98a', GLOW),
    box([1.5, 0.4, 1.5], [0, 0.42, 0], '#f4f0e8'),
    cyl([0.95, 1.6, 0.95], [0, 0.82, 0], '#f8f6f0', { slot: 'mat/hab-facade' }), cyl([0.97, 0.08, 0.97], [0, 1.5, 0], '#ffd98a', GLOW),
    cyl([0.75, 1.6, 0.75], [0, 2.42, 0], '#f8f6f0'), cyl([0.77, 0.08, 0.77], [0, 3.2, 0], '#ffd98a', GLOW),
    cyl([1.0, 0.12, 1.0], [0, 4.02, 0], '#d9b23a'),
    cyl([0.8, 0.9, 0.8], [0, 4.14, 0], '#ffe9a0', GLOW), cone([0.95, 0.6, 0.95], [0, 5.04, 0], '#d9b23a'),
    dome([0.18, 0.16, 0.18], [0, 5.64, 0], '#fff6c2', GLOW),
    cyl([0.5, 7.0, 0.5], [0, 5.6, 0], '#fff2b0', { shimmer: true }),
    ...[[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]].flatMap(([x, z]) => [cyl([0.05, 0.8, 0.05], [x, 0.12, z], DARK), dome([0.14, 0.12, 0.14], [x, 0.92, z], '#ffe3a0', GLOW)]),
  ],
  // 3×3: a long low hall of pale stone behind a colonnade, amber windows, a reflecting pool with floating candles,
  // a tall obelisk of names and two dark cypresses.
  hallofnames: () => [
    box([2.96, 0.06, 2.96], [0, 0, 0], '#cfc8b8'),
    box([2.5, 0.9, 1.1], [0, 0.06, -0.8], '#e8e2d4', { slot: 'mat/hab-facade' }), box([2.6, 0.12, 1.3], [0, 0.96, -0.75], '#bfb3a0'),
    box([2.0, 0.2, 0.9], [0, 1.08, -0.8], '#d8d0c0'), box([2.52, 0.05, 1.12], [0, 0.6, -0.8], '#ffd98a', GLOW),
    ...[-1.0, -0.6, -0.2, 0.2, 0.6, 1.0].flatMap((x) => [cyl([0.09, 0.9, 0.09], [x, 0.06, -0.15], '#f4f0e8'), box([0.14, 0.5, 0.02], [x + 0.2, 0.2, -0.24], '#ffb75a', GLOW)]),
    box([1.8, 0.04, 0.9], [-0.2, 0.06, 0.75], '#2a4a6a'), box([1.84, 0.02, 0.94], [-0.2, 0.05, 0.75], '#bfb3a0'),
    ...[[-0.8, 0.6], [-0.4, 0.9], [0, 0.55], [0.3, 0.95], [-0.6, 1.05]].map(([x, z]) => cyl([0.04, 0.05, 0.04], [x, 0.1, z], '#ffd98a', GLOW)),
    box([0.4, 0.3, 0.4], [1.15, 0.06, 0.8], '#bfb3a0'), box([0.26, 2.6, 0.26], [1.15, 0.36, 0.8], '#ece6da'), cone([0.3, 0.35, 0.3], [1.15, 2.96, 0.8], '#ffd98a', GLOW),
    ...[[-1.3, 1.25], [1.3, -0.1]].flatMap(([x, z]) => [cyl([0.05, 0.2, 0.05], [x, 0.06, z], '#4a3a2a'), cone([0.3, 1.5, 0.3], [x, 0.2, z], '#1f4a2f')]),
  ],
  // 2×2 on the hull: a round anchor station with glowing blue rings, four stay struts, and the cable rising far up
  // out of sight with a lit climber on it.
  elevator: () => [
    box([1.96, 0.12, 1.96], [0, 0, 0], '#4a525c', { slot: 'mat/hull-plate' }),
    cyl([1.6, 0.6, 1.6], [0, 0.12, 0], '#dfe3ea'), torus([1.62, 0.1, 1.62], [0, 0.5, 0], '#4ac0ff', GLOW),
    cyl([1.0, 0.7, 1.0], [0, 0.72, 0], '#f4f6f8'), torus([1.02, 0.08, 1.02], [0, 1.3, 0], '#4ac0ff', GLOW), box([1.1, 0.06, 1.1], [0, 1.0, 0], '#ffd98a', GLOW),
    ...[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].flatMap(([x, z]) => [box([0.12, 1.6, 0.12], [x * 0.55, 0.3, z * 0.55], HAZARD, { rot: [z * 0.25, 0, -x * 0.25] }), dome([0.1, 0.08, 0.1], [x, 0.12, z], BEACON, GLOW)]),
    cyl([0.1, 9.0, 0.1], [0, 1.42, 0], '#c9ced6'),
    ...[3.0, 5.5, 8.0].map((y) => torus([0.3, 0.04, 0.3], [0, y, 0], '#4ac0ff', GLOW)),
    box([0.36, 0.5, 0.36], [0, 4.0, 0], '#f4f6f8'), box([0.38, 0.08, 0.38], [0, 4.25, 0], WIN, GLOW),
  ],
  // 2×2: a squat half-buried bunker of dark shielding, a round striped blast door, an orange warning light and a
  // shielded switchyard of transformers.
  flareshelter: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#5a5e64'),
    box([1.5, 0.45, 1.1], [-0.15, 0.06, -0.35], '#3d444d'), box([1.2, 0.2, 0.8], [-0.15, 0.51, -0.35], '#4a525c'),
    box([1.6, 0.06, 0.4], [-0.15, 0.06, 0.28], '#3d444d', { rot: [-0.6, 0, 0] }),
    cyl([0.4, 0.05, 0.4], [-0.15, 0.3, 0.22], HAZARD, { rot: [HALF_PI, 0, 0] }), cyl([0.3, 0.06, 0.3], [-0.15, 0.3, 0.24], DARK, { rot: [HALF_PI, 0, 0] }),
    dome([0.1, 0.08, 0.1], [-0.15, 0.71, -0.35], '#ff8a2a', GLOW),
    ...[0.65, 0.65].map((x, k) => box([0.3, 0.35, 0.3], [x, 0.06, 0.15 + k * 0.5], '#7a8a9a')),
    ...[0.55, 0.75].map((x) => cyl([0.04, 0.3, 0.04], [x, 0.41, 0.4], '#c4773a')),
    box([0.08, 0.06, 1.2], [0.4, 0.06, 0.1], '#2a2e34'),
  ],
  // ---------------------------------------------------------------- version 9 (docs/COLONY-V9.md): wonders and tourism
  // A wonder grows in stages (wonderKit): below its last stage only the lower part of the finished kit stands, in
  // bare concrete and steel, inside scaffolding with tower cranes; the last stage is the whole thing, with a teal and
  // gold trim (the Wonders tab's colour). Each is a skyline of its own and the biggest thing on its deck.
  // 6×6 on the upper deck: a great glass dome over a tree older than Eden, stepped garden terraces, canals, two
  // smaller glasshouses and an avenue of flowering trees.
  arboretum: (level) => wonderKit('arboretum', level, () => [
    box([5.96, 0.06, 5.96], [0, 0, 0], '#4f9a3a'),
    box([5.2, 0.24, 5.2], [0, 0.06, 0], '#5fae4a'), box([4.2, 0.24, 4.2], [0, 0.3, 0], '#6abf52'), box([5.22, 0.05, 5.22], [0, 0.28, 0], '#ffd98a'),
    ...[[-2.7, 0], [2.7, 0], [0, -2.7], [0, 2.7]].map(([x, z]) => box(x ? [0.3, 0.05, 5.4] : [5.4, 0.05, 0.3], [x, 0.07, z], '#3a8ae0', GLOW)),
    cyl([3.3, 0.35, 3.3], [0, 0.54, 0], '#f4f0e8'), torus([3.34, 0.1, 3.34], [0, 0.86, 0], TEAL, GLOW),
    dome([3.2, 2.6, 3.2], [0, 0.89, 0], '#bfe8ff', { shimmer: true }),
    ...[0, 1, 2, 3, 4, 5].map((k) => box([0.05, 2.5, 0.05], [Math.cos(k * 1.047) * 1.55, 0.89, Math.sin(k * 1.047) * 1.55], '#e8eef4', { rot: [Math.sin(k * 1.047) * 0.55, 0, -Math.cos(k * 1.047) * 0.55] })),
    cyl([0.32, 1.6, 0.32], [0, 0.89, 0], '#6a4a2a'), dome([2.0, 1.5, 2.0], [0, 2.1, 0], '#3f8a32'), dome([1.3, 1.0, 1.3], [0.2, 2.9, -0.1], '#4f9a3a'),
    ...[[-0.5, 0.4], [0.5, -0.3], [0.1, 0.6]].map(([x, z]) => dome([0.3, 0.26, 0.3], [x, 2.5, z], '#ff9ad0')),
    cyl([0.07, 0.6, 0.07], [0, 3.48, 0], '#d9b23a'), dome([0.16, 0.14, 0.16], [0, 4.0, 0], '#fff2b0', GLOW),
    ...[[-2.2, -2.2], [2.2, 2.2]].flatMap(([x, z]) => [cyl([0.9, 0.2, 0.9], [x, 0.3, z], '#f4f0e8'), dome([0.85, 0.75, 0.85], [x, 0.5, z], '#cfefff'), dome([0.5, 0.4, 0.5], [x, 0.52, z], '#5fae4a')]),
    ...[[-2.4, 1.2], [-2.4, 2.2], [-1.3, 2.4], [2.4, -1.2], [2.4, -2.2], [1.3, -2.4], [-2.4, -0.6], [2.4, 0.6]].flatMap(([x, z], k) => tree(x, z, 1.0, k % 2 === 0)),
    ...[[-2.0, 0.9], [2.0, -0.9]].map(([x, z]) => dome([0.3, 0.28, 0.3], [x, 0.3, z], '#ff9ad0')),
  ]),
  // 5×5: the Archive of Earth: a stepped white plinth, a colonnade round a great reading dome with a gold lantern,
  // two long wings of lit stacks, broad steps and two obelisks.
  library: (level) => wonderKit('library', level, () => [
    box([4.96, 0.1, 4.96], [0, 0, 0], '#cfc8b8'), box([4.4, 0.3, 4.4], [0, 0.1, 0], '#e8e2d4'), box([4.42, 0.06, 4.42], [0, 0.28, 0], TEAL, GLOW),
    ...[-1.6, 1.6].flatMap((x) => [box([1.0, 1.4, 3.6], [x, 0.4, 0], '#efe8da', { slot: 'mat/hab-facade' }), box([1.02, 0.1, 3.62], [x, 0.8, 0], '#ffd98a', GLOW), box([1.02, 0.1, 3.62], [x, 1.2, 0], '#ffd98a', GLOW), box([1.1, 0.12, 3.7], [x, 1.8, 0], '#bfb3a0')]),
    cyl([2.4, 1.3, 2.4], [0, 0.4, 0], '#f4f0e8'),
    ...Array.from({ length: 12 }, (_, k) => cyl([0.12, 1.3, 0.12], [Math.cos(k * 0.5236) * 1.3, 0.4, Math.sin(k * 0.5236) * 1.3], '#fbf8f0')),
    cyl([2.7, 0.14, 2.7], [0, 1.7, 0], '#d8d0c0'), cyl([2.0, 0.5, 2.0], [0, 1.84, 0], '#efe8da'),
    dome([2.0, 1.4, 2.0], [0, 2.34, 0], '#e8eef4', { slot: 'mat/glass' }), torus([2.04, 0.08, 2.04], [0, 2.34, 0], '#d9b23a', GLOW),
    cyl([0.4, 0.5, 0.4], [0, 3.7, 0], '#ffe9a0', GLOW), cone([0.5, 0.4, 0.5], [0, 4.2, 0], '#d9b23a'),
    ...[0.15, 0.3, 0.45].map((y, k) => box([1.6 - k * 0.3, 0.1, 0.4], [0, 0.1 + y * 0.6, 2.25 - k * 0.2], '#f4f0e8')),
    ...[-0.9, 0.9].flatMap((x) => [box([0.22, 2.2, 0.22], [x, 0.4, 2.1], '#ece6da'), cone([0.26, 0.3, 0.26], [x, 2.6, 2.1], '#ffd98a', GLOW)]),
  ]),
  // 4×4: white sail-shells of a roof over two auditoriums, a glowing glass foyer, a podium of steps.
  concerthall: (level) => wonderKit('concerthall', level, () => [
    box([3.96, 0.1, 3.96], [0, 0, 0], '#d8d0c0'), box([3.6, 0.35, 3.0], [0, 0.1, -0.2], '#e8e2d4'), box([3.62, 0.06, 3.02], [0, 0.3, -0.2], TEAL, GLOW),
    box([3.0, 0.6, 1.0], [0, 0.45, 1.0], '#bfe8ff', GLOW),
    ...[[-0.9, -0.6, 2.4], [0.9, -0.6, 2.4], [-0.9, 0.3, 1.8], [0.9, 0.3, 1.8], [0, -1.2, 1.6]].map(([x, z, h]) => cone([1.3, h, 1.5], [x, 0.45, z], '#fbfbf6', { rot: [-0.35, 0, x * 0.12] })),
    ...[[-0.9, -0.6], [0.9, -0.6]].map(([x, z]) => box([1.1, 0.06, 0.06], [x, 0.5, z + 0.55], '#ffd98a', GLOW)),
    ...[0, 1, 2].map((k) => box([3.0 - k * 0.3, 0.08, 0.3], [0, 0.1 + k * 0.08, 1.75 + k * 0.0], '#f4f0e8')),
    ...[[-1.7, 1.7], [1.7, 1.7]].flatMap(([x, z]) => [cyl([0.05, 0.9, 0.05], [x, 0.1, z], DARK), dome([0.16, 0.14, 0.16], [x, 1.0, z], '#ffe3a0', GLOW)]),
  ]),
  // 5×5 on the main deck: lawns, two long reflecting pools, a ring of dark walls of names, cypresses, a white spire
  // and the eternal flame on a plinth at the centre.
  memorial: (level) => wonderKit('memorial', level, () => [
    box([4.96, 0.06, 4.96], [0, 0, 0], '#5fae4a'), box([4.4, 0.04, 0.5], [0, 0.06, 0], '#d8ccb0'), box([0.5, 0.04, 4.4], [0, 0.06, 0], '#d8ccb0'),
    ...[[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]].map(([x, z]) => box([1.5, 0.05, 1.5], [x, 0.06, z], '#2a4a6a', GLOW)),
    ...Array.from({ length: 16 }, (_, k) => k).filter((k) => k % 4 !== 0).map((k) => { const a = k * 0.3927; return box([0.7, 0.9, 0.14], [Math.cos(a) * 2.2, 0.06, Math.sin(a) * 2.2], '#3a3f46', { rot: [0, -a + HALF_PI, 0] }); }),
    cyl([0.9, 0.35, 0.9], [0, 0.06, 0], '#e8e2d4'), cyl([0.92, 0.05, 0.92], [0, 0.3, 0], TEAL, GLOW),
    cyl([0.5, 0.25, 0.5], [0, 0.41, 0], '#3a3f46'), cone([0.32, 0.6, 0.32], [0, 0.66, 0], '#ff8a2a', GLOW), cone([0.18, 0.4, 0.18], [0, 0.9, 0], '#ffe36a', GLOW),
    box([0.3, 3.6, 0.3], [1.3, 0.06, -0.5], '#f4f0e8'), cone([0.34, 0.5, 0.34], [1.3, 3.66, -0.5], '#ffd98a', GLOW),
    ...[[-2.2, -0.6], [-2.2, 0.6], [2.2, -0.6], [2.2, 0.6], [-0.6, 2.2], [0.6, 2.2], [-0.6, -2.2], [0.6, -2.2]].flatMap(([x, z]) => [cyl([0.05, 0.2, 0.05], [x, 0.06, z], '#4a3a2a'), cone([0.32, 1.6, 0.32], [x, 0.2, z], '#1f4a2f')]),
  ]),
  // 6×6 on the lower deck: a great bowl of stands round a lit field, four floodlight masts and the weightless
  // sphere where the teams fly, glowing above the field.
  arena: (level) => wonderKit('arena', level, () => [
    box([5.96, 0.08, 5.96], [0, 0, 0], '#5a6068', { slot: 'mat/hull-plate' }),
    cyl([5.6, 0.5, 5.6], [0, 0.08, 0], '#7a828c'), cyl([5.0, 0.5, 5.0], [0, 0.58, 0], '#9aa3ad'), cyl([4.4, 0.5, 4.4], [0, 1.08, 0], '#c9ced6'),
    torus([5.64, 0.12, 5.64], [0, 0.56, 0], TEAL, GLOW), torus([4.44, 0.1, 4.44], [0, 1.56, 0], '#ffd98a', GLOW),
    ...Array.from({ length: 8 }, (_, k) => k).map((k) => { const a = k * 0.785; return box([1.0, 0.05, 0.3], [Math.cos(a) * 2.3, 1.6, Math.sin(a) * 2.3], AWN[k % AWN.length], { rot: [0, -a, 0] }); }),
    cyl([3.2, 0.06, 3.2], [0, 1.6, 0], '#3fae5a', GLOW),
    dome([2.4, 2.4, 2.4], [0, 2.0, 0], '#7fe0ff', { shimmer: true }), torus([2.5, 0.08, 2.5], [0, 3.2, 0], '#7fe0ff', GLOW),
    ...[[-0.5, 2.8, 0.3], [0.6, 3.4, -0.2], [0.1, 2.5, -0.6]].map(([x, y, z]) => dome([0.14, 0.14, 0.14], [x, y, z], '#ffd23a', GLOW)),
    ...[[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]].flatMap(([x, z]) => [box([0.16, 3.8, 0.16], [x, 0.08, z], STEEL), box([0.6, 0.3, 0.2], [x * 0.92, 3.9, z * 0.92], '#fff6c2', GLOW)]),
  ]),
  // 5×5 in space by the hull: four lit piers round a concourse tower, a liner berthed at one, a gold-and-teal ring.
  starport: (level) => wonderKit('starport', level, () => [
    box([4.96, 0.12, 4.96], [0, 0, 0], '#4a525c', { slot: 'mat/hull-plate' }), torus([4.6, 0.1, 4.6], [0, 0.12, 0], TEAL, GLOW),
    ...[[2.0, 0], [-2.0, 0], [0, 2.0], [0, -2.0]].flatMap(([x, z]) => [box(x ? [1.6, 0.2, 0.5] : [0.5, 0.2, 1.6], [x * 0.75, 0.12, z * 0.75], '#c9ced6'), box(x ? [1.62, 0.04, 0.06] : [0.06, 0.04, 1.62], [x * 0.75, 0.33, z * 0.75], '#ffd23a', GLOW)]),
    cyl([1.6, 0.8, 1.6], [0, 0.12, 0], '#dfe3ea'), cyl([1.62, 0.1, 1.62], [0, 0.6, 0], WIN, GLOW),
    cyl([0.9, 2.2, 0.9], [0, 0.92, 0], '#f4f6f8', { slot: 'mat/glass' }), ...[1.4, 2.0, 2.6].map((y) => cyl([0.92, 0.08, 0.92], [0, y, 0], WIN, GLOW)),
    cyl([1.4, 0.2, 1.4], [0, 3.12, 0], '#d9b23a'), cyl([0.06, 0.9, 0.06], [0, 3.32, 0], STEEL), dome([0.14, 0.12, 0.14], [0, 4.22, 0], BEACON, GLOW),
    box([2.0, 0.5, 0.6], [1.6, 0.6, 1.2], '#e8eef4'), cone([0.6, 0.6, 0.5], [2.9, 0.6, 1.2], '#e8eef4', { rot: [0, 0, -HALF_PI] }), box([2.02, 0.08, 0.62], [1.6, 0.85, 1.2], WIN, GLOW),
    ...[[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2]].map(([x, z]) => dome([0.14, 0.12, 0.14], [x, 0.12, z], BEACON, GLOW)),
  ]),
  // 6×6 in space: a great spinning wheel of lit windows on four spokes round a hub, with solar wings.
  spinring: (level) => wonderKit('spinring', level, () => [
    box([5.96, 0.08, 5.96], [0, 0, 0], '#3a4048', { slot: 'mat/hull-plate' }),
    cyl([1.4, 2.4, 1.4], [0, 0.08, 0], '#dfe3ea'), cyl([1.42, 0.1, 1.42], [0, 1.2, 0], TEAL, GLOW), dome([1.4, 0.6, 1.4], [0, 2.48, 0], '#f4f6f8'),
    torus([5.4, 0.9, 5.4], [0, 1.0, 0], '#e8eef4'), torus([5.42, 0.18, 5.42], [0, 1.5, 0], WIN, GLOW), torus([5.42, 0.08, 5.42], [0, 1.05, 0], '#ffd98a', GLOW),
    box([4.8, 0.18, 0.24], [0, 1.4, 0], '#c9ced6'), box([0.24, 0.18, 4.8], [0, 1.4, 0], '#c9ced6'),
    box([1.6, 0.04, 0.8], [0, 2.9, -1.4], '#2a4a8a', { rot: [0.3, 0, 0] }), box([1.6, 0.04, 0.8], [0, 2.9, 1.4], '#2a4a8a', { rot: [-0.3, 0, 0] }),
    cyl([0.06, 0.9, 0.06], [0, 3.08, 0], STEEL), dome([0.14, 0.12, 0.14], [0, 3.98, 0], BEACON, GLOW),
  ]),
  // 7×7 in space beside the hull: the Ark in her dock: gantries and cradles round a long white ship with a ring of
  // habitat decks, a drive of three engine bells, lit windows. Once she has flown (b.launched), the empty dock.
  ark: (level, mode, b) => {
    const dock = [
      box([6.96, 0.1, 6.96], [0, 0, 0], '#3a4048', { slot: 'mat/hull-plate' }), torus([6.6, 0.1, 6.6], [0, 0.1, 0], TEAL, GLOW),
      ...[-2.6, -0.9, 0.9, 2.6].flatMap((x) => [box([0.2, 2.6, 0.2], [x, 0.1, -2.6], HAZARD), box([0.2, 2.6, 0.2], [x, 0.1, 2.6], HAZARD), box([0.24, 0.24, 5.4], [x, 2.7, 0], HAZARD)]),
      ...[-2.0, 0, 2.0].map((x) => box([0.5, 0.6, 2.2], [x, 0.1, 0], '#5a6068')),
      ...[[-3.2, -3.2], [3.2, -3.2], [-3.2, 3.2], [3.2, 3.2]].map(([x, z]) => dome([0.16, 0.14, 0.16], [x, 0.1, z], BEACON, GLOW)),
    ];
    if (b?.launched && !b.ship) return [...dock, box([5.6, 0.04, 1.8], [0, 0.72, 0], '#7fe0ff', GLOW), cyl([0.08, 1.2, 0.08], [0, 2.94, 0], STEEL), dome([0.2, 0.16, 0.2], [0, 4.1, 0], '#7ff0d0', GLOW)];
    if (b?.launched && b.ship) return [...dock, ...arkShip()];   // version 13: home from a trip to the Hope
    return wonderKit('ark', level, () => [
      ...dock,
      // (a rotated part turns about its own centre, pos[1] + size[1] / 2: the ship's axis lies 1.9 above the dock)
      cyl([1.9, 5.4, 1.9], [0, 1.9 - 2.7, 0], '#f4f6f8', { rot: [0, 0, HALF_PI], slot: 'mat/hull-plate' }),
      ...[-2.0, -1.0, 0, 1.0, 2.0].map((x) => cyl([1.94, 0.08, 1.94], [x, 1.86, 0], WIN, { rot: [0, 0, HALF_PI], glow: true })),
      cone([1.9, 1.3, 1.9], [-3.35, 1.9 - 0.65, 0], '#e8eef4', { rot: [0, 0, HALF_PI] }),
      torus([3.4, 0.5, 3.4], [0.6, 1.65, 0], '#dfe3ea', { rot: [0, 0, HALF_PI] }), torus([3.42, 0.12, 3.42], [0.6, 1.84, 0], '#ffd98a', { rot: [0, 0, HALF_PI], glow: true }),
      ...[[-0.45, 0], [0.4, 0.45], [0.4, -0.45]].map(([y, z]) => cone([0.7, 0.8, 0.7], [3.1, 1.5 + y, z], '#7a828c', { rot: [0, 0, -HALF_PI] })),
      ...[[-0.45, 0], [0.4, 0.45], [0.4, -0.45]].map(([y, z]) => cyl([0.5, 0.06, 0.5], [3.5, 1.87 + y, z], '#7fe0ff', { rot: [0, 0, HALF_PI], glow: true })),
    ]);
  },
  // 2×2: a Guest House (two storeys, an awning, a lit sign), a Hotel (six lit storeys with balconies and a roof
  // garden), a Grand Hotel (a tall stepped tower with a pool deck, a gold crown and a teal sign).
  hotel: (level) => {
    const lv = Math.max(1, Math.min(3, level || 1)), parts = [box([1.96, 0.06, 1.96], [0, 0, 0], '#8a8e96'), box([1.9, 0.03, 0.4], [0, 0.06, 0.75], '#6fbf4a')];
    const h = [0.7, 1.8, 3.4][lv - 1], w = [1.5, 1.4, 1.2][lv - 1];
    parts.push(box([w, h, w], [0, 0.06, -0.15], '#f2e6d8', { slot: 'mat/hab-facade' }));
    for (let y = 0.25; y < h - 0.1; y += 0.3) parts.push(box([w + 0.03, 0.08, w + 0.03], [0, 0.06 + y, -0.15], '#ffd98a', GLOW), box([w + 0.12, 0.03, 0.1], [0, 0.04 + y, -0.15 + w / 2 + 0.04], '#d8d0c0'));
    parts.push(box([0.9, 0.06, 0.36], [0, 0.42, 0.62], '#c03a4a', { rot: [0.3, 0, 0] }), box([0.6, 0.14, 0.04], [0, 0.06 + h - 0.22, -0.15 + w / 2 + 0.03], '#7ff0d0', GLOW));
    if (lv >= 2) parts.push(box([w - 0.1, 0.06, w - 0.1], [0, 0.06 + h, -0.15], '#5fae4a'), box([0.5, 0.03, 0.3], [0.3, 0.12 + h, -0.3], '#4ac0ff', GLOW));
    if (lv === 3) parts.push(box([0.8, 0.4, 0.8], [0, 0.12 + h, -0.15], '#d9b23a'), cyl([0.05, 0.7, 0.05], [0, 0.52 + h, -0.15], STEEL), dome([0.1, 0.08, 0.1], [0, 1.22 + h, -0.15], BEACON, GLOW));
    return parts;
  },
  // 2×2: a paved walk with lamp posts, two striped kiosks, café tables, a round fountain and trees.
  promenade: () => [
    box([1.96, 0.05, 1.96], [0, 0, 0], '#d8ccb0'), box([1.9, 0.02, 0.5], [0, 0.05, 0], '#c9b890'),
    cyl([0.6, 0.12, 0.6], [0, 0.05, 0], '#e8e2d4'), cyl([0.5, 0.05, 0.5], [0, 0.15, 0], '#4ac0ff', GLOW), cyl([0.06, 0.3, 0.06], [0, 0.15, 0], '#e8e2d4'),
    ...[[-0.6, -0.6, 0], [0.6, -0.6, 1]].flatMap(([x, z, k]) => [box([0.4, 0.3, 0.3], [x, 0.05, z], '#f4f0e8'), box([0.46, 0.06, 0.36], [x, 0.38, z], AWN[k], { rot: [0.2, 0, 0] })]),
    ...[[-0.8, 0.7], [0.8, 0.7], [-0.8, -0.1], [0.8, -0.1]].flatMap(([x, z]) => [cyl([0.03, 0.6, 0.03], [x, 0.05, z], DARK), dome([0.1, 0.08, 0.1], [x, 0.65, z], '#ffe3a0', GLOW)]),
    ...tree(-0.4, 0.75, 0.45, true), ...tree(0.4, 0.75, 0.45, true),
  ],
  // 2×2: a classical façade with columns under a red pediment, a glowing marquee, a fly tower behind.
  theatre: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#8a8e96'),
    box([1.6, 1.0, 1.2], [0, 0.06, -0.3], '#e8dcc8', { slot: 'mat/hab-facade' }), box([1.0, 0.6, 0.8], [0, 1.06, -0.45], '#d0c4b0'),
    box([1.7, 0.14, 0.5], [0, 1.0, 0.45], '#b03a3a'), ...[-0.6, -0.2, 0.2, 0.6].map((x) => cyl([0.08, 0.94, 0.08], [x, 0.06, 0.55], '#fbf8f0')),
    box([1.2, 0.18, 0.06], [0, 0.6, 0.31], '#ffd23a', GLOW), box([0.8, 0.12, 0.04], [0, 0.82, 0.31], '#ff5ad8', GLOW),
  ],
  // 3×3: a glitzy tower in neon bands under a gold dome, a lit podium and a great sign.
  casino: () => [
    box([2.96, 0.08, 2.96], [0, 0, 0], '#4a4e58'), box([2.6, 0.6, 2.6], [0, 0.08, 0], '#2a2e3a'), box([2.62, 0.12, 2.62], [0, 0.4, 0], '#ff5ad8', GLOW),
    cyl([1.5, 2.2, 1.5], [0, 0.68, -0.2], '#3a3050'), ...[1.0, 1.5, 2.0, 2.5].map((y, k) => cyl([1.52, 0.07, 1.52], [0, y, -0.2], ['#ffd23a', '#ff5ad8', '#4ac0ff', '#ffd23a'][k], GLOW)),
    dome([1.5, 0.9, 1.5], [0, 2.88, -0.2], '#d9b23a'), cyl([0.05, 0.6, 0.05], [0, 3.7, -0.2], STEEL), dome([0.14, 0.12, 0.14], [0, 4.3, -0.2], '#ff5ad8', GLOW),
    box([1.6, 0.5, 0.06], [0, 0.9, 1.25], '#ffd23a', GLOW), box([0.06, 0.9, 0.06], [-0.7, 0.08, 1.25], STEEL), box([0.06, 0.9, 0.06], [0.7, 0.08, 1.25], STEEL),
  ],
  // ---- version 10 (docs/COLONY-V10.md): the luxuries
  // 2×2 on the hills: three stepped green terraces of coffee bushes (red berries), a little roastery with a smoking
  // chimney and a striped café awning with tables at the front.
  coffee: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#8a7a4a'),
    ...[[0.55, 0.06, 0.8], [0, 0.22, 0.75], [-0.55, 0.38, 0.7]].flatMap(([z, y, d], k) => [
      box([1.86, 0.16, d], [0, y, z - 0.2], '#a08860'), box([1.8, 0.04, d - 0.08], [0, y + 0.16, z - 0.2], '#4f8a32'),
      ...[-0.6, -0.2, 0.2, 0.6].flatMap((x) => [dome([0.22, 0.2, 0.22], [x, y + 0.18, z - 0.2], k % 2 ? '#3f7a2a' : '#4a8a30'), dome([0.05, 0.04, 0.05], [x + 0.06, y + 0.33, z - 0.16], '#c0303a')]),
    ]),
    box([0.5, 0.42, 0.42], [-0.62, 0.54, -0.62], '#d8c4a0', { slot: 'mat/hab-facade' }), box([0.56, 0.08, 0.48], [-0.62, 0.96, -0.62], '#7a3a2a'),
    cyl([0.08, 0.45, 0.08], [-0.48, 1.0, -0.72], '#5a4a40'), dome([0.14, 0.12, 0.14], [-0.48, 1.45, -0.72], '#e8e8e8', { shimmer: true }),
    box([0.7, 0.05, 0.32], [0.45, 0.42, 0.78], '#e8b52a', { rot: [0.25, 0, 0] }), box([0.7, 0.03, 0.06], [0.45, 0.34, 0.92], '#c03a2a'),
    ...[0.2, 0.7].map((x) => cyl([0.12, 0.2, 0.12], [x, 0.06, 0.72], '#f4f0e8')),
    box([0.34, 0.08, 0.04], [-0.62, 0.78, -0.4], '#ffd98a', GLOW),
  ],
  // 2×2 on the upper deck: a ribbed glass dome over rows of vines, a stone wine cellar door and a lit sign.
  vineyard: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#9a8a6a'),
    cyl([1.84, 0.08, 1.84], [0, 0.06, 0], '#c8b890'),
    ...[-0.55, -0.18, 0.18, 0.55].flatMap((z) => [box([1.3, 0.22, 0.12], [0, 0.14, z], '#5a8a2a'), box([1.3, 0.04, 0.04], [0, 0.36, z], '#6a4a2a'),
      ...[-0.45, 0, 0.45].map((x) => dome([0.08, 0.07, 0.08], [x, 0.3, z + 0.06], '#6a2a6a'))]),
    dome([1.8, 1.05, 1.8], [0, 0.14, 0], '#bfe8f4', { shimmer: true }),
    ...[0, 1, 2, 3].map((k) => torus([1.8, 0.03, 1.8], [0, 0.14, 0], '#e8eef4', { rot: [HALF_PI, k * Math.PI / 4, 0] })),
    torus([1.84, 0.06, 1.84], [0, 0.14, 0], '#d9b23a'),
    box([0.5, 0.36, 0.3], [0, 0.06, 0.95], '#a8987a'), box([0.26, 0.26, 0.04], [0, 0.06, 1.1], '#5a2a3a'),
    box([0.4, 0.08, 0.03], [0, 0.48, 1.1], '#ffd98a', GLOW), cyl([0.05, 0.4, 0.05], [0, 1.14, 0], STEEL), dome([0.08, 0.06, 0.08], [0, 1.54, 0], '#ff7ad8', GLOW),
  ],
  // 2×2: a brick workshop with a sawtooth north-light roof, a glass kiln glowing orange, a sculpture yard with a
  // statue and a big colourful mural on the front wall.
  artisan: () => [
    box([1.96, 0.06, 1.96], [0, 0, 0], '#8a8e96'),
    box([1.5, 0.7, 1.1], [-0.15, 0.06, -0.35], '#b8664a', { slot: 'mat/hab-facade' }),
    ...[-0.6, -0.15, 0.3].map((x) => box([0.45, 0.28, 1.1], [x, 0.66, -0.35], '#8a929c', { rot: [0, 0, 0.45] })),
    ...[-0.6, -0.15, 0.3].map((x) => box([0.04, 0.24, 1.08], [x + 0.18, 0.72, -0.35], WIN, GLOW)),
    box([1.3, 0.4, 0.03], [-0.15, 0.16, 0.21], '#e8b52a'), box([0.4, 0.3, 0.035], [-0.5, 0.2, 0.215], '#4ac0ff'), box([0.35, 0.25, 0.035], [0.15, 0.24, 0.215], '#ff5ad8'), box([0.25, 0.32, 0.035], [-0.12, 0.2, 0.22], '#6fd36a'),
    cyl([0.4, 0.5, 0.4], [0.68, 0.06, -0.55], '#7a5a4a'), cyl([0.18, 0.08, 0.18], [0.68, 0.56, -0.55], '#ff8a2a', GLOW), cyl([0.08, 0.5, 0.08], [0.68, 0.6, -0.55], '#5a4a40'),
    box([0.3, 0.12, 0.3], [0.5, 0.06, 0.6], '#d8d0c0'), cyl([0.08, 0.36, 0.08], [0.5, 0.18, 0.6], '#e8e2d4'), dome([0.14, 0.14, 0.14], [0.5, 0.52, 0.6], '#e8e2d4'),
    box([0.3, 0.2, 0.3], [-0.55, 0.06, 0.65], '#c9b890'), dome([0.18, 0.16, 0.18], [-0.55, 0.26, 0.65], '#4a9ae0'),
  ],
};

// Version 9: a wonder at its stage (1 .. its last). The last stage is the finished kit. Before it: the kit cut off at
// stage / stages of its height, greyed toward bare concrete (the first stage) or steel (later stages), with no glow,
// inside scaffolding of corner towers, and two tower cranes reaching over it. So it visibly grows, stage by stage.
const TEAL = '#7ff0d0';
const mix = (a, b, t) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const [x, y] = [p(a), p(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
// Version 11 (docs/COLONY-V11.md): the wonders grew two tiles; their kits, drawn for `kitSize`, scale up evenly (taller too).
// Version 14: the version 6 Water Works and Atmosphere Processor, the base of their upgraded levels.
const waterworksBase = () => [
    box([2.94, 0.08, 2.94], [0, 0, 0], '#4a5058'),
    ...[-0.95, -0.35, 0.25].map((x) => cyl([0.5, 1.8, 0.5], [x, 0.08, -0.95], '#eef2f6', { slot: 'mat/tank' })),
    ...[-0.95, -0.35, 0.25].map((x) => torus([0.54, 0.06, 0.54], [x, 1.2, -0.95], '#3a7ae0', GLOW)),
    box([1.1, 0.6, 1.0], [0.85, 0.08, -0.7], '#9aa3ad'),
    ...[0.55, 0.85, 1.15].map((x) => box([0.3, 0.06, 1.0], [x, 0.7, -0.7], '#c9ced6', { rot: [0, 0, 0.5] })),
    ...[[-0.65, 0.65], [0.7, 0.75]].flatMap(([x, z]) => [
      cyl([1.1, 0.2, 1.1], [x, 0.08, z], '#bfc6ce'), cyl([0.98, 0.04, 0.98], [x, 0.26, z], '#4aa8e8', GLOW),
      box([1.0, 0.05, 0.06], [x, 0.3, z], STEEL, { rot: [0, 0.6, 0] })]),
    cyl([0.14, 1.4, 0.14], [0, 0.4, 0.05], '#4a9ae0', { rot: [0, 0, HALF_PI] }),
  ];
const atmoprocBase = () => [
    box([2.94, 0.08, 2.94], [0, 0, 0], '#4a5058', { slot: 'mat/hull-plate' }),
    box([2.5, 1.0, 2.2], [0, 0.08, 0.1], '#d8dde3'),
    box([1.8, 0.9, 1.6], [0, 1.08, 0.1], '#e8ecf0'),
    box([1.0, 0.7, 1.0], [0, 1.98, 0.1], '#f2f4f7'),
    box([2.54, 0.12, 2.24], [0, 0.6, 0.1], WIN, GLOW), box([1.84, 0.1, 1.64], [0, 1.6, 0.1], WIN, GLOW),
    ...[-1, 1].map((sx) => cyl([0.8, 0.12, 0.8], [sx * 1.26, 0.55, 0.1], '#5a6470', { rot: [0, 0, HALF_PI] })),
    ...[-1, 1].map((sx) => torus([0.8, 0.06, 0.8], [sx * 1.3, 0.55, 0.1], '#7fe0ff', { rot: [0, 0, HALF_PI], glow: true })),
    ...[-0.6, 0, 0.6].map((x) => cyl([0.22, 0.9, 0.22], [x, 2.6, -0.2], '#c9ced6')),
    ...[-0.6, 0, 0.6].map((x) => dome([0.3, 0.3, 0.3], [x, 3.5, -0.2], '#ffffff', { shimmer: true })),
    ...[-1.2, -0.9].map((x) => cyl([0.22, 0.7, 0.22], [x, 0.08, 1.25], '#e8eef4')),
  ];
// Version 14 (docs/COLONY-V14.md): the life-support megastructures, drawn on the lead over the whole 6×6 block.
// Biosphere Ring: a great green-glass ring of farm terraces on pylons round a domed forest, four farm towers at the corners.
// Hydro Spire: a tapering white spire wrapped in glowing blue rings and a falling curtain of water into four round pools.
// Breath of Eden: a white tree of a tower, a trunk of scrubber stacks under a canopy of shimmering vapour domes.
function lifeMegaKit(key, mega) {
  const w = mega?.w || 6, h = mega?.h || 6, parts = [box([w - 0.06, 0.1, h - 0.06], [0, 0, 0], '#4a5058', { slot: 'mat/hull-plate' })];
  const corners = [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]];
  if (key === 'vertfarm') {
    for (const [x, z] of corners) {
      parts.push(box([1.4, 7.6, 1.4], [x, 0.1, z], '#dfe6ee'));
      for (let y = 0.5; y < 7.5; y += 0.42) parts.push(box([1.3, 0.14, 1.3], [x, y, z], '#4fb84a'), box([1.44, 0.04, 1.44], [x, y + 0.3, z], '#ff5ad8', GLOW));
      parts.push(dome([0.9, 0.6, 0.9], [x, 7.7, z], '#9ad8a0', { shimmer: true }), cyl([0.04, 1.0, 0.04], [x, 7.7, z], STEEL), dome([0.1, 0.1, 0.1], [x, 8.7, z], BEACON, GLOW));
    }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; parts.push(cyl([0.14, 4.6, 0.14], [Math.cos(a) * 2.2, 0.1, Math.sin(a) * 2.2], '#e8eef4')); }
    parts.push(torus([4.8, 0.7, 4.8], [0, 4.7, 0], '#7cc04a', { slot: 'mat/glass' }), torus([4.9, 0.1, 4.9], [0, 5.15, 0], '#ff5ad8', GLOW), torus([4.4, 0.1, 4.4], [0, 4.4, 0], '#7cff9a', GLOW),
      cyl([2.6, 0.4, 2.6], [0, 0.1, 0], '#bfc6ce'), dome([2.5, 2.4, 2.5], [0, 0.5, 0], '#bfe8c0', { shimmer: true }));
    for (const [x, z] of [[-0.6, -0.4], [0.5, -0.6], [0, 0.6], [-0.7, 0.5], [0.7, 0.4]]) parts.push(...lift(tree(x, z, 1.4, (x + z) > 0), 0.5));
    parts.push(cyl([0.06, 6.8, 0.06], [0, 2.9, 0], STEEL), dome([0.2, 0.2, 0.2], [0, 9.7, 0], BEACON, GLOW));
  } else if (key === 'waterworks') {
    for (const [x, z] of corners) parts.push(cyl([1.6, 0.3, 1.6], [x, 0.1, z], '#bfc6ce'), cyl([1.46, 0.05, 1.46], [x, 0.4, z], '#4aa8e8', GLOW), torus([1.5, 0.05, 1.5], [x, 0.42, z], '#e8eef4'));
    let y = 0.1;
    for (const [r, th] of [[2.0, 2.2], [1.6, 2.4], [1.2, 2.6], [0.8, 2.4], [0.45, 1.8]]) {
      parts.push(cyl([r, th, r], [0, y, 0], '#eef2f6', { slot: 'mat/tank' }), torus([r + 0.1, 0.1, r + 0.1], [0, y + th - 0.1, 0], '#3a7ae0', GLOW));
      y += th;
    }
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) parts.push(box([0.06, 5.5, 0.9], [x * 1.05, 0.4, z * 1.05], '#4aa8e8', { shimmer: true, rot: [0, z ? HALF_PI : 0, 0] }));
    parts.push(cone([0.5, 1.4, 0.5], [0, y, 0], '#bfe0ff'), dome([0.2, 0.2, 0.2], [0, y + 1.4, 0], BEACON, GLOW));
    for (const [x, z] of corners) parts.push(cyl([0.1, 0.1, 2.2], [x / 2, 0.45, z / 2], '#4a9ae0', { rot: [HALF_PI, 0, Math.atan2(x, z)] }));
  } else {
    for (const [x, z] of corners) parts.push(cyl([0.9, 2.2, 0.9], [x, 0.1, z], '#d8dde3'), torus([0.95, 0.08, 0.95], [x, 1.4, z], '#7fe0ff', GLOW), dome([1.0, 0.6, 1.0], [x, 2.3, z], '#ffffff', { shimmer: true }));
    parts.push(box([3.4, 1.6, 3.4], [0, 0.1, 0], '#e8ecf0'), box([3.44, 0.12, 3.44], [0, 1.0, 0], WIN, GLOW));
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6], [0, 0]]) parts.push(cyl([0.5, 6.2, 0.5], [x, 1.7, z], '#f2f4f7'), torus([0.56, 0.06, 0.56], [x, 4.0 + (x + z), z], '#7fe0ff', GLOW));
    for (const [x, z, r] of [[0, 0, 2.8], [-1.3, -0.8, 1.8], [1.3, -0.8, 1.8], [0, 1.4, 1.8], [-1.1, 1.0, 1.4], [1.1, 1.0, 1.4]]) parts.push(dome([r, r * 0.55, r], [x, 7.6 - r * 0.2, z], '#e6fbff', { shimmer: true }));
    parts.push(torus([3.6, 0.12, 3.6], [0, 7.4, 0], '#7fe0ff', GLOW), cyl([0.05, 1.6, 0.05], [0, 8.6, 0], STEEL), dome([0.2, 0.2, 0.2], [0, 10.2, 0], BEACON, GLOW));
  }
  const ox = w / 2 - 1.5, oz = h / 2 - 1.5;
  return parts.map((p) => ({ ...p, pos: [p.pos[0] + ox, p.pos[1], p.pos[2] + oz] }));
}
const scaleKit = (parts, f) => f === 1 ? parts : parts.map((p) => ({ ...p, size: p.size.map((v) => v * f), pos: p.pos.map((v) => v * f) }));
function wonderKit(key, level, full) {
  const n = BUILDING[key]?.levels?.length || 1, lv = Math.max(1, Math.min(n, level || 1)), parts = scaleKit(full(), (BUILDING[key]?.size || 1) / (BUILDING[key]?.kitSize || BUILDING[key]?.size || 1));
  if (lv >= n) return parts;
  const size = BUILDING[key]?.size || 4, half = size / 2, H = kitHeight(parts), cut = Math.max(0.3, (H * lv) / n);
  const bare = lv === 1 ? '#9a968c' : '#a3aab4', t = lv === 1 ? 0.75 : 0.5;
  const out = [box([size - 0.04, 0.05, size - 0.04], [0, 0, 0], lv === 1 ? '#6e6a62' : '#5e646c')];
  for (const p of parts) {
    if (p.shimmer || p.pos[1] >= cut) continue;
    const top = p.pos[1] + p.size[1];
    const q = { ...p, color: /^#[0-9a-f]{6}$/i.test(p.color) ? mix(p.color, bare, t) : bare, glow: false, slot: undefined };
    if (top > cut) q.size = [p.size[0], cut - p.pos[1], p.size[2]];   // (a tilted part is shortened along its own axis: half-built)
    out.push(q);
  }
  // scaffolding: corner towers and rails to just above the cut, then two tower cranes
  const sh = cut + 0.35;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(box([0.08, sh, 0.08], [x * (half - 0.15), 0.05, z * (half - 0.15)], HAZARD));
  for (let y = 0.6; y < sh; y += 0.6) for (const z of [-1, 1]) out.push(box([size - 0.3, 0.04, 0.04], [0, 0.05 + y, z * (half - 0.15)], '#c9a23a'), box([0.04, 0.04, size - 0.3], [z * (half - 0.15), 0.05 + y, 0], '#c9a23a'));
  for (const [x, z, a] of [[-1, -1, 0], [1, 1, Math.PI]]) {
    const cx = x * (half - 0.55), cz = z * (half - 0.55), mast = cut + 1.6, jib = size * 0.55;
    out.push(box([0.16, mast, 0.16], [cx, 0.05, cz], HAZARD), box([jib, 0.12, 0.12], [cx + Math.cos(a) * (jib / 2 - 0.3), 0.05 + mast, cz], HAZARD),
      box([0.4, 0.22, 0.22], [cx - Math.cos(a) * 0.5, 0.0 + mast, cz], '#5a5e64'), cyl([0.02, 1.0, 0.02], [cx + Math.cos(a) * (jib - 0.6), mast - 0.95, cz], DARK),
      dome([0.08, 0.07, 0.08], [cx, 0.17 + mast, cz], BEACON, GLOW));
  }
  return out;
}

// A quad at its level (version 7): 1 the empty lot, 2..6 ever bigger and taller. zone: 'R' | 'C' | 'I'.
const LOT = { R: ['#7a8a5a', '#5fae4a'], C: ['#8a8e96', '#4ac0ff'], I: ['#7a6a5a', '#ff8a2a'] };
const AWN = ['#ff6a6a', '#ffd23a', '#6ad0ff', '#7cc04a', '#ff8fd8', '#ffffff'];
// Version 11 (docs/COLONY-V11.md): eight built levels and two merged ones. The version 7 kits keep their meaning
// (LEGACY: new level → the old kit's level); the new levels and the megastructures have kits of their own below.
const LEGACY = { R: { 2: 2, 3: 3, 4: 4, 6: 5, 7: 6 }, C: { 2: 2, 3: 3, 4: 4, 5: 5, 7: 6 }, I: { 2: 2, 3: 3, 4: 4, 6: 5, 7: 6 } };
function quadKit(zone, level, b) {
  const lv = Math.max(1, Math.min(11, level || 1));
  if (lv >= 10) return b?.mega && b.mega.lead !== b.id ? [] : megaKit(zone, lv === 11 ? 4 : 2, b?.mega);   // the lead draws it all
  if (lv === 1 || LEGACY[zone][lv]) return legacyQuadKit(zone, lv === 1 ? 1 : LEGACY[zone][lv]);
  return newQuadKit(zone, lv);
}
const lift = (parts, dy) => parts.map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + dy, p.pos[2]] }));
const litOf = (zone) => (w, d, x, y, z) => box([w + 0.02, 0.06, d + 0.02], [x, y, z], zone === 'I' ? '#ffb070' : zone === 'C' ? '#bfe8ff' : '#ffd98a', GLOW);
const floors = (lit, w, d, x, z, y0, h, step = 0.28) => { const out = []; for (let k = 0.2; k < h - 0.05; k += step) out.push(lit(w, d, x, y0 + k, z)); return out; };
function newQuadKit(zone, lv) {
  const lit = litOf(zone);
  const parts = [box([1.96, 0.05, 1.96], [0, 0, 0], zone === 'R' ? '#6a6e74' : zone === 'C' ? '#9a9ea6' : '#5a5e64')];
  if (zone === 'R') {
    if (lv === 5) {   // Garden Terraces: three stepped terraces of homes, each roof a garden, a pergola on top
      let y = 0.05;
      for (const [w, d, h, z] of [[1.9, 1.8, 0.55, 0], [1.6, 1.3, 0.5, -0.2], [1.2, 0.8, 0.45, -0.4]]) {
        parts.push(box([w, h, d], [0, y, z], '#efe6d0', { slot: 'mat/hab-facade' }), ...floors(lit, w, d, 0, z, y, h, 0.22), box([w + 0.04, 0.06, d + 0.04], [0, y + h, z], '#5fae4a'));
        y += h + 0.06;
      }
      parts.push(...lift(tree(-0.6, 0.7, 0.4, true), 0.62), ...lift(tree(0.6, 0.7, 0.4, true), 0.62), ...lift(tree(0.5, 0.25, 0.35, true), 1.18),
        box([0.8, 0.04, 0.5], [0, y + 0.3, -0.4], '#c9a26a'), cyl([0.03, 0.3, 0.03], [-0.35, y, -0.4], '#c9a26a'), cyl([0.03, 0.3, 0.03], [0.35, y, -0.4], '#c9a26a'));
    } else if (lv === 8) {   // Sky Tower: a slender glass tower with sky gardens every third of its height and a beacon
      parts.push(box([1.9, 0.4, 1.9], [0, 0.05, 0], '#d8d0c0'), box([1.94, 0.05, 1.94], [0, 0.45, 0], '#5fae4a'));
      const h = 5.6;
      parts.push(box([1.1, h, 1.1], [0, 0.5, 0], '#e8eef4', { slot: 'mat/glass' }), ...floors(lit, 1.1, 1.1, 0, 0, 0.5, h, 0.3));
      for (const y of [1.9, 3.8]) parts.push(box([1.3, 0.12, 1.3], [0, 0.5 + y, 0], '#5fae4a'), ...lift(tree(0.45, 0.45, 0.35, true), 0.62 + y), ...lift(tree(-0.45, -0.45, 0.35, true), 0.62 + y));
      parts.push(box([0.8, 0.3, 0.8], [0, 0.5 + h, 0], '#c9d4de'), cyl([0.04, 1.0, 0.04], [0, 0.8 + h, 0], STEEL), dome([0.12, 0.1, 0.12], [0, 1.8 + h, 0], BEACON, GLOW));
    } else {   // Crown Spire: a tall tapering spire of lit floors, a glowing gold crown ring and a needle
      parts.push(box([1.9, 0.5, 1.9], [0, 0.05, 0], '#d8d0c0'), box([1.94, 0.05, 1.94], [0, 0.55, 0], '#5fae4a'), ...lift(tree(-0.75, 0.75, 0.5, true), 0.57), ...lift(tree(0.75, -0.75, 0.5, true), 0.57));
      let y = 0.6;
      for (const [w, h] of [[1.4, 2.2], [1.15, 2.0], [0.9, 1.8], [0.6, 1.2]]) {
        parts.push(box([w, h, w], [0, y, 0], '#f4efe4', { slot: 'mat/hab-facade' }), ...floors(lit, w, w, 0, 0, y, h, 0.28), box([w + 0.08, 0.06, w + 0.08], [0, y + h, 0], '#d9b23a'));
        y += h + 0.06;
      }
      parts.push(torus([0.9, 0.08, 0.9], [0, y - 0.6, 0], '#ffd23a', GLOW), cyl([0.03, 1.4, 0.03], [0, y, 0], '#f4f6f8'), dome([0.1, 0.1, 0.1], [0, y + 1.4, 0], BEACON, GLOW));
    }
    return parts;
  }
  if (zone === 'C') {
    if (lv === 6) {   // Galleria: a glass-roofed shopping street between two arcaded blocks, a dome over the crossing
      for (const x of [-0.62, 0.62]) parts.push(box([0.66, 1.9, 1.86], [x, 0.05, 0], '#efe6dc', { slot: 'mat/hab-facade' }), ...floors(lit, 0.66, 1.86, x, 0, 0.05, 1.9, 0.32));
      parts.push(box([0.6, 0.05, 1.86], [0, 0.05, 0], '#d8c070'), cyl([0.6, 1.86, 0.6], [0, 1.6, 0], '#bfe8ff', { rot: [HALF_PI, 0, 0], glow: true }),
        cyl([0.5, 0.4, 0.5], [0, 1.95, 0], '#e8e0d0'), dome([0.7, 0.55, 0.7], [0, 2.35, 0], '#9ad8f0'), cyl([0.03, 0.4, 0.03], [0, 2.9, 0], '#d9b23a'), dome([0.08, 0.08, 0.08], [0, 3.3, 0], '#ffd23a', GLOW));
    } else if (lv === 8) {   // Exchange: twin glass towers over a trading floor, a lit ticker band, a sky bridge
      parts.push(box([1.92, 0.7, 1.92], [0, 0.05, 0], '#d8dce4'), box([1.94, 0.12, 1.94], [0, 0.35, 0], '#ffd23a', GLOW));
      for (const [x, h] of [[-0.48, 5.4], [0.48, 6.0]]) {
        parts.push(box([0.8, h, 0.9], [x, 0.75, 0], '#3a7ab4', { slot: 'mat/glass' }));
        for (let y = 0.3; y < h - 0.1; y += 0.3) parts.push(box([0.82, 0.04, 0.92], [x, 0.75 + y, 0], '#bfe8ff', GLOW));
        parts.push(box([0.6, 0.3, 0.7], [x, 0.75 + h, 0], '#2a5a8a'), cyl([0.03, 0.6, 0.03], [x, 1.05 + h, 0], STEEL));
      }
      parts.push(box([0.3, 0.25, 0.4], [0, 4.2, 0], '#bfe8ff', GLOW), dome([0.08, 0.08, 0.08], [0.48, 7.35, 0], BEACON, GLOW));
    } else {   // Grand Bazaar: a great glowing dome on a ring of arcades, four slim towers with lanterns
      parts.push(box([1.94, 0.9, 1.94], [0, 0.05, 0], '#efe0c8', { slot: 'mat/hab-facade' }), box([1.96, 0.25, 1.96], [0, 0.2, 0], '#ffd98a', GLOW));
      for (let k = 0; k < 6; k++) parts.push(box([0.3, 0.05, 0.3], [-0.75 + k * 0.3, 0.6, 1.0], AWN[k], { rot: [0.35, 0, 0] }));
      parts.push(cyl([1.5, 0.9, 1.5], [0, 0.95, 0], '#e8d8b8'), dome([1.5, 1.4, 1.5], [0, 1.85, 0], '#ffcf6a', GLOW), cyl([0.2, 0.6, 0.2], [0, 3.25, 0], '#d9b23a'), dome([0.25, 0.25, 0.25], [0, 3.85, 0], '#ffd23a', GLOW));
      for (const [x, z] of [[-0.82, -0.82], [0.82, -0.82], [-0.82, 0.82], [0.82, 0.82]]) parts.push(cyl([0.22, 7.0, 0.22], [x, 0.05, z], '#f0e6d4'), box([0.26, 0.06, 0.26], [x, 4.6, z], '#d9b23a'), cyl([0.26, 0.3, 0.26], [x, 7.05, z], '#ffd98a', GLOW), cone([0.26, 0.6, 0.26], [x, 7.35, z], '#d9b23a'));
    }
    return parts;
  }
  const saw = (x, z, w, d, y, n) => { const out = []; for (let k = 0; k < n; k++) out.push(box([w / n, 0.06, d], [x - w / 2 + (k + 0.5) * (w / n), y + 0.06, z], '#9aa3ad', { rot: [0, 0, 0.5] }), box([0.02, 0.1, d], [x - w / 2 + (k + 0.9) * (w / n), y + 0.02, z], '#7fe0ff', GLOW)); return out; };
  const stack = (x, z, h, r = 0.12) => [cyl([r, h, r], [x, 0.05, z], '#8a7a6a'), box([r + 0.02, 0.06, r + 0.02], [x, 0.05 + h * 0.8, z], HAZARD), cyl([r * 0.8, 0.06, r * 0.8], [x, 0.05 + h, z], '#ff8a2a', GLOW)];
  if (lv === 5) {   // Foundry: a dark casting hall, a glowing crucible and pouring ladle, two hot stacks
    parts.push(box([1.5, 0.95, 1.12], [-0.2, 0.05, -0.3], '#7a726a'), ...saw(-0.2, -0.3, 1.5, 1.12, 1.0, 4), lit(1.5, 1.12, -0.2, 0.45, -0.3),
      ...stack(0.72, -0.7, 1.75, 0.13), ...stack(0.72, -0.25, 1.6, 0.13), cyl([0.34, 0.4, 0.34], [0.45, 0.05, 0.6], '#5a5048'), cyl([0.28, 0.06, 0.28], [0.45, 0.45, 0.6], '#ff6a1a', GLOW),
      box([0.6, 0.05, 0.1], [-0.2, 0.06, 0.6], '#ff8a2a', GLOW));
  } else if (lv === 8) {   // Robotic Works: a clean white hall with a blue-lit roof, robot arms in the yard, a drone mast
    parts.push(box([1.9, 1.6, 1.3], [0, 0.05, -0.3], '#e8eef4'), box([1.92, 0.1, 1.32], [0, 1.65, -0.3], '#4ac0ff', GLOW), lit(1.9, 1.3, 0, 0.5, -0.3), lit(1.9, 1.3, 0, 1.05, -0.3),
      ...stack(-0.75, 0.65, 3.3, 0.12), ...stack(-0.4, 0.68, 3.0, 0.12));
    for (const x of [0.1, 0.6]) parts.push(cyl([0.12, 0.3, 0.12], [x, 0.05, 0.6], '#ff8a2a'), box([0.08, 0.5, 0.08], [x, 0.35, 0.6], '#ffd23a', { rot: [0, 0, 0.5] }), box([0.3, 0.06, 0.06], [x + 0.2, 0.75, 0.6], '#ffd23a'));
    parts.push(cyl([0.04, 1.6, 0.04], [0.8, 1.7, -0.8], STEEL), dome([0.08, 0.08, 0.08], [0.8, 3.3, -0.8], '#4ac0ff', GLOW));
  } else {   // Megafactory: a vast stepped plant with a glowing roof band, a cooling tower, a row of tall stacks
    parts.push(box([1.94, 1.8, 1.4], [0, 0.05, -0.25], '#7e7870'), ...saw(0, -0.25, 1.94, 1.4, 1.85, 7), lit(1.94, 1.4, 0, 0.5, -0.25), lit(1.94, 1.4, 0, 1.0, -0.25), lit(1.94, 1.4, 0, 1.5, -0.25),
      box([1.0, 0.6, 0.6], [-0.4, 2.0, -0.25], '#8a847c'), box([1.02, 0.06, 0.62], [-0.4, 2.35, -0.25], '#ff8a2a', GLOW));
    for (let k = 0; k < 5; k++) parts.push(...stack(-0.8 + k * 0.4, 0.72, 3.3 + 0.18 * k, 0.12));
    parts.push(cyl([0.55, 1.6, 0.55], [0.6, 2.0, -0.4], '#c9ced6'), cyl([0.45, 0.1, 0.45], [0.6, 3.6, -0.4], '#e8eef4'));
  }
  return parts;
}
// The megastructures (version 11): drawn on the lead quad over the whole block, `w`×`h` tiles (4×2, 2×4 or 4×4).
// Parts are laid out for a block 4 wide (x) and `h` deep, then turned for a 2×4 block, then moved to the block's centre.
function megaKit(zone, n, mega) {
  const w = mega?.w || 4, h = mega?.h || (n === 4 ? 4 : 2), turn = h > w, W = turn ? h : w, D = turn ? w : h;
  const lit = litOf(zone), parts = [box([W - 0.04, 0.08, D - 0.04], [0, 0, 0], zone === 'R' ? '#6a6e74' : zone === 'C' ? '#9a9ea6' : '#5a5e64')];
  const saw = (x, z, sw, sd, y, k) => { const out = []; for (let i = 0; i < k; i++) out.push(box([sw / k, 0.08, sd], [x - sw / 2 + (i + 0.5) * (sw / k), y + 0.08, z], '#9aa3ad', { rot: [0, 0, 0.5] })); return out; };
  const stack = (x, z, sh, r = 0.15) => [cyl([r, sh, r], [x, 0.08, z], '#8a7a6a'), box([r + 0.03, 0.08, r + 0.03], [x, 0.08 + sh * 0.8, z], HAZARD), cyl([r * 0.8, 0.08, r * 0.8], [x, 0.08 + sh, z], '#ff8a2a', GLOW)];
  if (zone === 'R' && n === 2) {   // Twin Spires: two tapering towers on a green podium, joined by glowing sky bridges
    parts.push(box([3.9, 0.6, 1.9], [0, 0.08, 0], '#d8d0c0'), box([3.94, 0.06, 1.94], [0, 0.68, 0], '#5fae4a'));
    for (const x of [-1, 1]) {
      let y = 0.74;
      for (const [s, th] of [[1.5, 3.2], [1.2, 3.0], [0.9, 2.4], [0.55, 1.2]]) { parts.push(box([s, th, s], [x, y, 0], '#f4efe4', { slot: 'mat/hab-facade' }), ...floors(lit, s, s, x, 0, y, th, 0.3), box([s + 0.08, 0.06, s + 0.08], [x, y + th, 0], '#d9b23a')); y += th + 0.06; }
      parts.push(cyl([0.04, 1.6, 0.04], [x, y, 0], '#f4f6f8'), dome([0.12, 0.12, 0.12], [x, y + 1.6, 0], BEACON, GLOW));
    }
    for (const y of [2.6, 5.4, 7.6]) parts.push(box([0.8, 0.3, 0.5], [0, y, 0], '#bfe8ff', GLOW));
    parts.push(torus([3.0, 0.08, 1.4], [0, 8.2, 0], '#ffd23a', GLOW));
  } else if (zone === 'R') {   // Arcology Crown: a great stepped pyramid city with hanging gardens and a crown of light
    let y = 0.08;
    for (const [s, th] of [[3.9, 1.4], [3.3, 1.6], [2.7, 1.8], [2.1, 1.8], [1.5, 1.6], [0.9, 1.4]]) {
      parts.push(box([s, th, s], [0, y, 0], '#f2ede2', { slot: 'mat/hab-facade' }), ...floors(lit, s, s, 0, 0, y, th, 0.32), box([s + 0.06, 0.08, s + 0.06], [0, y + th, 0], '#5fae4a'));
      if (s > 1) for (const [x, z] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) parts.push(...lift(tree(x * (s / 2 - 0.15), z * (s / 2 - 0.15), 0.45, true), y + th + 0.08));
      y += th + 0.08;
    }
    parts.push(torus([1.6, 0.1, 1.6], [0, y + 0.3, 0], '#ffd23a', GLOW), torus([1.1, 0.08, 1.1], [0, y + 0.9, 0], '#ffd23a', GLOW), cyl([0.05, 2.4, 0.05], [0, y, 0], '#f4f6f8'), dome([0.16, 0.16, 0.16], [0, y + 2.4, 0], BEACON, GLOW));
  } else if (zone === 'C' && n === 2) {   // Grand Concourse: a long glass vault of shops between two glass towers
    parts.push(box([3.9, 0.9, 1.9], [0, 0.08, 0], '#e8e0d0', { slot: 'mat/hab-facade' }), box([3.92, 0.3, 1.92], [0, 0.2, 0], '#bfe8ff', GLOW),
      cyl([1.7, 2.6, 1.6], [0, 0.6, 0], '#9ad8f0', { rot: [0, 0, HALF_PI] }), box([2.64, 0.08, 0.08], [0, 1.45, 0], '#d9b23a'));
    for (const x of [-1.55, 1.55]) {
      parts.push(box([0.8, 6.6, 1.2], [x, 0.98, 0], '#3a7ab4', { slot: 'mat/glass' }));
      for (let y = 0.3; y < 6.5; y += 0.34) parts.push(box([0.82, 0.04, 1.22], [x, 0.98 + y, 0], '#bfe8ff', GLOW));
      parts.push(torus([0.7, 0.06, 0.9], [x, 7.6, 0], '#ffd23a', GLOW), cyl([0.03, 0.8, 0.03], [x, 7.58, 0], STEEL));
    }
  } else if (zone === 'C') {   // Megamall: a vast glowing glass dome on a ring of terraces, four glass towers at the corners
    parts.push(box([3.9, 1.0, 3.9], [0, 0.08, 0], '#e8e0d0', { slot: 'mat/hab-facade' }), box([3.92, 0.3, 3.92], [0, 0.25, 0], '#bfe8ff', GLOW));
    for (let k = 0; k < 10; k++) parts.push(box([0.34, 0.06, 0.34], [-1.55 + k * 0.34, 0.8, 1.98], AWN[k % AWN.length], { rot: [0.35, 0, 0] }));
    parts.push(cyl([2.8, 0.8, 2.8], [0, 1.08, 0], '#e4e8f0'), dome([2.8, 2.4, 2.8], [0, 1.88, 0], '#9ad8f0', GLOW), cyl([0.3, 0.6, 0.3], [0, 4.25, 0], '#d9b23a'), dome([0.3, 0.3, 0.3], [0, 4.85, 0], '#ffd23a', GLOW));
    for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
      parts.push(box([0.7, 7.4, 0.7], [x, 1.08, z], '#3a7ab4', { slot: 'mat/glass' }));
      for (let y = 0.3; y < 7.3; y += 0.36) parts.push(box([0.72, 0.04, 0.72], [x, 1.08 + y, z], '#bfe8ff', GLOW));
      parts.push(cone([0.5, 0.8, 0.5], [x, 8.48, z], '#d9b23a'), dome([0.08, 0.08, 0.08], [x, 9.28, z], BEACON, GLOW));
    }
  } else if (n === 2) {   // Industrial Complex: two long sawtooth halls, a conveyor bridge and a row of tall stacks
    for (const z of [-0.45, 0.45]) parts.push(box([3.8, 1.6, 0.8], [0, 0.08, z], '#8a847c'), ...saw(0, z, 3.8, 0.8, 1.7, 10), lit(3.8, 0.8, 0, 0.5, z), lit(3.8, 0.8, 0, 1.1, z));
    parts.push(box([3.6, 0.14, 0.2], [0, 1.95, 0], HAZARD));
    for (let k = 0; k < 6; k++) parts.push(...stack(-1.6 + k * 0.64, 0, 3.6 + 0.2 * (k % 3), 0.16));
    parts.push(cyl([0.6, 1.8, 0.6], [1.5, 1.8, 0], '#c9ced6'));
  } else {   // Gigafactory: one enormous plant with a glowing roof, two cooling towers and a forest of stacks
    parts.push(box([3.9, 2.4, 3.0], [0, 0.08, -0.4], '#7e7870'), ...saw(0, -0.4, 3.9, 3.0, 2.48, 14), lit(3.9, 3.0, 0, 0.6, -0.4), lit(3.9, 3.0, 0, 1.2, -0.4), lit(3.9, 3.0, 0, 1.8, -0.4),
      box([2.2, 0.08, 1.6], [-0.6, 2.7, -0.6], '#2a4a8a', GLOW));
    for (let k = 0; k < 8; k++) parts.push(...stack(-1.75 + k * 0.5, 1.55, 4.0 + 0.25 * (k % 4), 0.15));
    for (const x of [0.9, 1.5]) parts.push(cyl([0.75, 2.6, 0.75], [x, 2.5, -1.2], '#c9ced6'), cyl([0.6, 0.12, 0.6], [x, 5.1, -1.2], '#e8eef4'));
  }
  const ox = w / 2 - 1, oz = h / 2 - 1;
  return parts.map((p) => {
    const q = turn ? { ...p, size: [p.size[2], p.size[1], p.size[0]], pos: [p.pos[2], p.pos[1], p.pos[0]], ...(p.rot ? { rot: [p.rot[2], p.rot[1], p.rot[0]] } : {}) } : p;
    return { ...q, pos: [q.pos[0] + ox, q.pos[1], q.pos[2] + oz] };
  });
}
function legacyQuadKit(zone, level) {
  const lv = Math.max(1, Math.min(6, level || 1)), [ground, flag] = LOT[zone];
  const parts = [box([1.96, 0.05, 1.96], [0, 0, 0], lv === 1 ? ground : zone === 'R' ? '#6a6e74' : zone === 'C' ? '#9a9ea6' : '#5a5e64')];
  // the empty lot: survey stakes with coloured flags at the corners, a dashed outline and a zoning sign
  if (lv === 1) {
    for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) parts.push(cyl([0.03, 0.34, 0.03], [x, 0.05, z], '#d8d0c0'), box([0.12, 0.07, 0.01], [x + 0.06, 0.32, z], flag, GLOW));
    for (let k = -3; k <= 3; k += 2) parts.push(box([0.16, 0.01, 0.03], [k * 0.24, 0.05, -0.85], flag), box([0.16, 0.01, 0.03], [k * 0.24, 0.05, 0.85], flag),
      box([0.03, 0.01, 0.16], [-0.85, 0.05, k * 0.24], flag), box([0.03, 0.01, 0.16], [0.85, 0.05, k * 0.24], flag));
    parts.push(cyl([0.03, 0.22, 0.03], [0, 0.05, 0.3], DARK), box([0.42, 0.2, 0.03], [0, 0.22, 0.3], '#f4f0e8'), box([0.32, 0.05, 0.035], [0, 0.3, 0.3], flag));
    return parts;
  }
  const lit = (w, d, x, y, z) => box([w + 0.02, 0.06, d + 0.02], [x, y, z], zone === 'I' ? '#ffb070' : zone === 'C' ? '#bfe8ff' : '#ffd98a', GLOW);
  if (zone === 'R') {
    if (lv === 2) {   // Cottages: four little houses with red and slate roofs, gardens and a tree
      for (const [x, z, k] of [[-0.5, -0.5, 0], [0.5, -0.5, 1], [-0.5, 0.5, 2], [0.5, 0.5, 3]]) {
        parts.push(box([0.6, 0.03, 0.6], [x, 0.05, z], '#6fbf4a'), box([0.42, 0.36, 0.36], [x, 0.08, z - 0.04], '#efe4c8', { slot: 'mat/hab-facade' }),
          lit(0.42, 0.36, x, 0.22, z - 0.04), box([0.48, 0.12, 0.42], [x, 0.44, z - 0.04], k % 2 ? '#5a6478' : '#b03a2a'), box([0.3, 0.1, 0.3], [x, 0.56, z - 0.04], k % 2 ? '#5a6478' : '#b03a2a'));
      }
      parts.push(...tree(0, 0, 0.5, true));
    } else if (lv === 3) {   // Row Houses: two terraced rows of two storeys, coloured doors, a green strip between
      parts.push(box([1.8, 0.03, 0.4], [0, 0.05, 0], '#6fbf4a'));
      for (const z of [-0.6, 0.6]) {
        parts.push(box([1.8, 0.6, 0.5], [0, 0.05, z], '#efe4c8', { slot: 'mat/hab-facade' }), lit(1.8, 0.5, 0, 0.22, z), lit(1.8, 0.5, 0, 0.45, z));
        for (let k = 0; k < 4; k++) parts.push(box([0.44, 0.1, 0.54], [-0.675 + k * 0.45, 0.65, z], k % 2 ? '#8a3a2a' : '#b03a2a'), box([0.1, 0.16, 0.02], [-0.675 + k * 0.45, 0.05, z + (z < 0 ? 0.26 : -0.26)], AWN[k]));
      }
      parts.push(...tree(-0.6, 0, 0.45, true), ...tree(0.6, 0, 0.45, true));
    } else if (lv === 4) {   // Courtyard Flats: three-storey blocks round a green courtyard with a fountain
      const h = 1.0;
      for (const [w, d, x, z] of [[1.9, 0.5, 0, -0.7], [1.9, 0.5, 0, 0.7], [0.5, 0.9, -0.7, 0], [0.5, 0.9, 0.7, 0]]) {
        parts.push(box([w, h, d], [x, 0.05, z], '#ece2cc', { slot: 'mat/hab-facade' }), lit(w, d, x, 0.3, z), lit(w, d, x, 0.62, z), box([w + 0.04, 0.06, d + 0.04], [x, 0.05 + h, z], '#5fae4a'));
      }
      parts.push(box([0.86, 0.04, 0.86], [0, 0.05, 0], '#6fbf4a'), cyl([0.3, 0.06, 0.3], [0, 0.08, 0], '#4ac0ff', GLOW), ...tree(0.3, 0.3, 0.4, true));
    } else if (lv === 5) {   // Mid-rise: two six-storey slabs with balconies on a podium, roof gardens
      parts.push(box([1.9, 0.3, 1.9], [0, 0.05, 0], '#d8d0c0'), lit(1.9, 1.9, 0, 0.18, 0));
      for (const [x, z, h] of [[-0.45, -0.3, 1.9], [0.5, 0.35, 1.5]]) {
        parts.push(box([0.85, h, 0.85], [x, 0.35, z], '#f0e8d8', { slot: 'mat/hab-facade' }));
        for (let y = 0.25; y < h - 0.1; y += 0.3) parts.push(lit(0.85, 0.85, x, 0.35 + y, z), box([0.95, 0.03, 0.12], [x, 0.33 + y, z + 0.47], '#d8d0c0'));
        parts.push(box([0.8, 0.06, 0.8], [x, 0.35 + h, z], '#5fae4a'), ...tree(x + 0.2, z - 0.2, 0.4, true).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + 0.41 + h, p.pos[2]] })));
      }
    } else {   // Residential Tower: a tall stepped tower of lit floors on a green podium, a crown and a beacon
      parts.push(box([1.9, 0.35, 1.9], [0, 0.05, 0], '#d8d0c0'), box([1.94, 0.05, 1.94], [0, 0.4, 0], '#5fae4a'),
        ...tree(-0.75, 0.75, 0.5, true).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + 0.42, p.pos[2]] })), ...tree(0.75, 0.75, 0.5, true).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + 0.42, p.pos[2]] })));
      let y = 0.45;
      for (const [w, h] of [[1.3, 1.5], [1.05, 1.2], [0.8, 0.9]]) {
        parts.push(box([w, h, w], [0, y, -0.1], '#f2ede2', { slot: 'mat/hab-facade' }));
        for (let k = 0.2; k < h - 0.05; k += 0.28) parts.push(lit(w, w, 0, y + k, -0.1));
        parts.push(box([w + 0.06, 0.05, w + 0.06], [0, y + h, -0.1], '#5fae4a'));
        y += h + 0.05;
      }
      parts.push(cyl([0.05, 0.8, 0.05], [0, y, -0.1], STEEL), dome([0.12, 0.1, 0.12], [0, y + 0.8, -0.1], BEACON, GLOW));
    }
    return parts;
  }
  if (zone === 'C') {
    const awning = (x, z, w, k, y = 0.38) => box([w, 0.05, 0.3], [x, y, z], AWN[k % AWN.length], { rot: [0.35, 0, 0] });
    if (lv === 2) {   // Stalls: six market stalls with striped awnings, crates of goods
      for (let k = 0; k < 6; k++) {
        const x = -0.6 + (k % 3) * 0.6, z = k < 3 ? -0.45 : 0.45;
        parts.push(box([0.44, 0.24, 0.3], [x, 0.05, z], '#9a7450'), awning(x, z + 0.05, 0.5, k), box([0.14, 0.08, 0.14], [x - 0.1, 0.29, z], AWN[(k + 2) % 6]));
        parts.push(cyl([0.02, 0.42, 0.02], [x - 0.22, 0.05, z + 0.16], DARK), cyl([0.02, 0.42, 0.02], [x + 0.22, 0.05, z + 0.16], DARK));
      }
    } else if (lv === 3) {   // Shops: a row of two-storey shopfronts with awnings and lit signs
      for (let k = 0; k < 4; k++) {
        const x = -0.72 + k * 0.48, h = 0.8 + 0.14 * (k % 2);
        parts.push(box([0.44, h, 0.9], [x, 0.05, -0.3], ['#e8dcc4', '#d8e4f0', '#f0d8d8', '#e4f0d8'][k], { slot: 'mat/hab-facade' }),
          box([0.46, 0.2, 0.92], [x, 0.08, -0.3], '#bfe8ff', GLOW), awning(x, 0.22, 0.44, k, 0.3), box([0.3, 0.1, 0.02], [x, 0.05 + h - 0.18, 0.16], AWN[(k + 3) % 6], GLOW));
      }
      parts.push(box([1.9, 0.02, 0.5], [0, 0.05, 0.65], '#c9b890'), ...tree(-0.6, 0.7, 0.4, true), ...tree(0.6, 0.7, 0.4, true));
    } else if (lv === 4) {   // Market Hall: a long hall under a barrel roof of glass, gold trim, a clock
      parts.push(box([1.8, 0.6, 1.3], [0, 0.05, -0.1], '#e8e0d0', { slot: 'mat/hab-facade' }), box([1.82, 0.22, 1.32], [0, 0.1, -0.1], '#bfe8ff', GLOW),
        cyl([1.3, 1.8, 0.9], [0, 0.5, -0.1], '#9ad8f0', { rot: [0, 0, HALF_PI] }), box([1.84, 0.06, 0.06], [0, 1.08, -0.1], '#d9b23a'),
        cyl([0.24, 0.03, 0.24], [0, 0.8, 0.57], '#ffe3a0', { rot: [HALF_PI, 0, 0], glow: true }),
        awning(-0.6, 0.72, 0.5, 0), awning(0, 0.72, 0.5, 1), awning(0.6, 0.72, 0.5, 2));
    } else if (lv === 5) {   // Arcade: two four-storey blocks joined by a glowing glass roof, a sign mast
      for (const x of [-0.6, 0.6]) {
        parts.push(box([0.7, 1.4, 1.8], [x, 0.05, 0], '#e4e8f0', { slot: 'mat/hab-facade' }));
        for (let y = 0.2; y < 1.35; y += 0.3) parts.push(lit(0.7, 1.8, x, 0.05 + y, 0));
      }
      parts.push(box([0.5, 0.05, 1.8], [0, 0.05, 0], '#d8c070'), cyl([0.5, 1.8, 0.5], [0, 1.2, 0], '#bfe8ff', { rot: [HALF_PI, 0, 0], glow: true }),
        cyl([0.03, 0.8, 0.03], [0.6, 1.45, 0.6], STEEL), box([0.5, 0.24, 0.04], [0.6, 2.0, 0.6], '#ff5ad8', GLOW));
    } else {   // Trade Tower: a tall blue glass tower on a shopping podium with awnings, a lit gold crown
      parts.push(box([1.9, 0.5, 1.9], [0, 0.05, 0], '#d8dce4'), box([1.92, 0.16, 1.92], [0, 0.12, 0], '#bfe8ff', GLOW),
        ...[-0.6, 0, 0.6].map((x, k) => awning(x, 0.98, 0.5, k + 3, 0.4)));
      const h = 3.6;
      parts.push(box([1.1, h, 1.1], [0, 0.55, -0.15], '#4a8ac4', { slot: 'mat/glass' }));
      for (let y = 0.3; y < h - 0.1; y += 0.3) parts.push(box([1.12, 0.04, 1.12], [0, 0.55 + y, -0.15], '#bfe8ff', GLOW));
      parts.push(box([0.8, 0.5, 0.8], [0, 0.55 + h, -0.15], '#3a6a9a'), torus([1.0, 0.07, 1.0], [0, 0.65 + h, -0.15], '#ffd23a', GLOW),
        cyl([0.04, 0.9, 0.04], [0, 1.05 + h, -0.15], STEEL), dome([0.1, 0.08, 0.1], [0, 1.95 + h, -0.15], BEACON, GLOW));
    }
    return parts;
  }
  // industrial
  const saw = (x, z, w, d, y, n) => { const out = []; for (let k = 0; k < n; k++) out.push(box([w / n, 0.06, d], [x - w / 2 + (k + 0.5) * (w / n), y + 0.06, z], '#9aa3ad', { rot: [0, 0, 0.5] }), box([0.02, 0.1, d], [x - w / 2 + (k + 0.9) * (w / n), y + 0.02, z], '#7fe0ff', GLOW)); return out; };
  const stack = (x, z, h, r = 0.12) => [cyl([r, h, r], [x, 0.05, z], '#8a7a6a'), box([r + 0.02, 0.06, r + 0.02], [x, 0.05 + h * 0.8, z], HAZARD), cyl([r * 0.8, 0.06, r * 0.8], [x, 0.05 + h, z], '#ff8a2a', GLOW)];
  if (lv === 2) {   // Workshops: two sheds with sawtooth roofs and a yard of crates
    for (const x of [-0.5, 0.5]) parts.push(box([0.8, 0.35, 0.9], [x, 0.05, -0.4], '#a8a29a'), ...saw(x, -0.4, 0.8, 0.9, 0.4, 3), lit(0.8, 0.9, x, 0.15, -0.4));
    parts.push(box([0.3, 0.2, 0.3], [-0.5, 0.05, 0.55], '#9a7450'), box([0.3, 0.2, 0.3], [-0.15, 0.05, 0.6], '#9a7450'), box([0.5, 0.2, 0.3], [0.5, 0.05, 0.6], '#c4773a'));
  } else if (lv === 3) {   // Machine Shops: a bigger hall, a chimney and a little crane
    parts.push(box([1.7, 0.55, 1.0], [0, 0.05, -0.35], '#a8a29a'), ...saw(0, -0.35, 1.7, 1.0, 0.6, 4), lit(1.7, 1.0, 0, 0.25, -0.35), ...stack(0.75, 0.6, 1.0),
      box([0.06, 0.8, 0.06], [-0.6, 0.05, 0.6], HAZARD), box([0.7, 0.06, 0.06], [-0.35, 0.82, 0.6], HAZARD), box([0.3, 0.2, 0.3], [-0.2, 0.05, 0.6], '#c4773a'));
  } else if (lv === 4) {   // Works: a tall hall, two hot stacks and round tanks
    parts.push(box([1.4, 0.85, 1.2], [-0.25, 0.05, -0.3], '#9a948c'), ...saw(-0.25, -0.3, 1.4, 1.2, 0.9, 4), lit(1.4, 1.2, -0.25, 0.4, -0.3),
      ...stack(0.7, -0.6, 1.5), ...stack(0.7, -0.2, 1.3), cyl([0.36, 0.5, 0.36], [0.6, 0.05, 0.55], '#c9ced6'), cyl([0.36, 0.5, 0.36], [0.1, 0.05, 0.65], '#c9ced6'));
  } else if (lv === 5) {   // Assembly Plant: a long plant, a conveyor bridge, tanks and three stacks
    parts.push(box([1.9, 1.0, 1.1], [0, 0.05, -0.4], '#9a948c'), ...saw(0, -0.4, 1.9, 1.1, 1.05, 5), lit(1.9, 1.1, 0, 0.35, -0.4), lit(1.9, 1.1, 0, 0.7, -0.4),
      ...stack(-0.7, 0.55, 1.9), ...stack(-0.35, 0.6, 1.7), ...stack(0, 0.55, 1.5),
      box([0.16, 0.12, 0.8], [0.6, 0.6, 0.45], HAZARD), cyl([0.4, 0.7, 0.4], [0.6, 0.05, 0.6], '#c9ced6'));
  } else {   // Factory: a huge block with a sawtooth roof, a cooling tower and four tall hot stacks
    parts.push(box([1.9, 1.4, 1.2], [0, 0.05, -0.35], '#8a847c'), ...saw(0, -0.35, 1.9, 1.2, 1.45, 6), lit(1.9, 1.2, 0, 0.4, -0.35), lit(1.9, 1.2, 0, 0.8, -0.35), lit(1.9, 1.2, 0, 1.15, -0.35),
      ...stack(-0.75, 0.6, 2.8, 0.14), ...stack(-0.4, 0.62, 2.5, 0.14), ...stack(-0.05, 0.6, 2.2, 0.14), ...stack(0.75, -0.75, 3.0, 0.12),
      cyl([0.6, 1.2, 0.6], [0.55, 0.05, 0.55], '#c9ced6'), cyl([0.5, 0.1, 0.5], [0.55, 1.25, 0.55], '#e8eef4'));
  }
  return parts;
}

// A plain block for any key without a kit (later buildings), so the view never fails on new data.
const fallback = (n) => [box([n * 0.9, 0.6, n * 0.9], [0, 0, 0], '#b0b4ba'), box([n * 0.92, 0.08, n * 0.92], [0, 0.45, 0], WIN, GLOW)];

// `b` (optional) is the building itself, for kits that show more than level and mode: the
// Tailings Dump's heap follows b.fill. `ctx` (optional) is what the view knows of the colony:
// { noHelium } darkens the Fusion Reactor's torus. view.js puts the same fields in its refresh
// signature.
// ---- version 15 (docs/COLONY-V15.md): the city-beautification pieces, unlocked by Eden's rank (js/colony/ranks.js).
// Pale stone, bronze and gold, white glass; warm lamps and lit water that come into their own at night (GLOW parts).
const STONE = '#ddd5c6', STONE2 = '#c8bea9', BRONZE = '#a8743a', GOLD = '#e0b54a', LAMP = '#ffe0a0', WATERLIT = '#6fd6ff', GLASS = '#bfe6ff';
const lampPost = (x, z, h = 0.5) => [cyl([0.04, h, 0.04], [x, 0.04, z], DARK), dome([0.11, 0.1, 0.11], [x, 0.04 + h, z], LAMP, GLOW)];
const bench = (x, z, rotY = 0) => box([0.26, 0.06, 0.08], [x, 0.08, z], '#8a5a34', { rot: [0, rotY, 0] });
const fountainAt = (x, z, k = 1) => [
  cyl([1.0 * k, 0.14, 1.0 * k], [x, 0.05, z], '#efe9dc'), cyl([0.88 * k, 0.03, 0.88 * k], [x, 0.17, z], WATERLIT, GLOW),
  cyl([0.14 * k, 0.4 * k, 0.14 * k], [x, 0.19, z], '#efe9dc'), cyl([0.5 * k, 0.06, 0.5 * k], [x, 0.19 + 0.4 * k, z], '#efe9dc'),
  cyl([0.42 * k, 0.02, 0.42 * k], [x, 0.25 + 0.4 * k, z], WATERLIT, GLOW), cyl([0.07 * k, 0.24 * k, 0.07 * k], [x, 0.27 + 0.4 * k, z], '#efe9dc'),
  dome([0.26 * k, 0.32 * k, 0.26 * k], [x, 0.5 + 0.55 * k, z], '#d8f4ff', { shimmer: true }),
];
Object.assign(KITS, {
  // 1×1, the placement ghost only (view.js draws Boulevards with the roads): pale paving, a tree and a lamp.
  boulevard: () => [box([1, 0.1, 1], [0, 0, 0], '#4a4f58'), box([1, 0.03, 0.2], [0, 0.1, 0], '#4f9a3a'), ...tree(0.3, 0, 0.9, true), ...lampPost(-0.42, -0.42)],
  // 2×2: a paved square round a tiered fountain lit from below, benches, four trees and lamps.
  fountain: () => [
    box([1.96, 0.05, 1.96], [0, 0, 0], STONE), cyl([1.6, 0.012, 1.6], [0, 0.05, 0], STONE2), cyl([1.3, 0.014, 1.3], [0, 0.05, 0], STONE),
    ...fountainAt(0, 0, 0.95),
    ...[[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]].flatMap(([x, z]) => tree(x, z, 1.0, true)),
    ...[[0, -0.78], [0, 0.78]].map(([x, z]) => bench(x, z)), ...[[-0.78, 0], [0.78, 0]].map(([x, z]) => bench(x, z, HALF_PI)),
    ...[[-0.9, 0], [0.9, 0], [0, -0.9], [0, 0.9]].flatMap(([x, z]) => lampPost(x * 0.98, z * 0.98, 0.45)),
  ],
  // version 16 (docs/COLONY-V16.md), 2×2: the Lantern of Thanks: an open lantern hall, white columns under a bronze roof,
  // warm lanterns hanging inside at different heights, benches and two trees.
  thankslantern: () => [
    box([1.96, 0.05, 1.96], [0, 0, 0], STONE), box([1.3, 0.06, 1.3], [0, 0.05, 0], STONE2),
    ...[[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55], [0, -0.58], [0, 0.58], [-0.58, 0], [0.58, 0]].map(([x, z]) => cyl([0.07, 0.9, 0.07], [x, 0.11, z], '#f4f1ea')),
    box([1.4, 0.08, 1.4], [0, 1.0, 0], '#efe9dc'), cone([1.0, 0.36, 1.0], [0, 1.08, 0], BRONZE), dome([0.12, 0.12, 0.12], [0, 1.42, 0], '#ffd98a', GLOW),
    ...[[-0.3, -0.25, 0.62], [0.25, -0.3, 0.72], [-0.2, 0.3, 0.55], [0.3, 0.22, 0.66], [0, 0, 0.5], [-0.38, 0.05, 0.78], [0.4, -0.02, 0.58]].flatMap(([x, z, y]) => [
      box([0.012, 1.0 - y - 0.12, 0.012], [x, y + 0.12, z], DARK), dome([0.075, 0.11, 0.075], [x, y, z], '#ffcf7a', GLOW)]),
    ...[[0, -0.86], [0, 0.86]].map(([x, z]) => bench(x, z)),
    ...[[-0.8, 0.8], [0.8, -0.8]].flatMap(([x, z]) => tree(x, z, 0.9, true)),
  ],
  // 2×2: the General in bronze on a stepped plinth, greatcoat and raised hand, floodlit from four corners.
  statue: () => [
    box([1.96, 0.05, 1.96], [0, 0, 0], STONE2), box([1.5, 0.04, 1.5], [0, 0.05, 0], '#4f9a3a'),
    box([0.9, 0.2, 0.9], [0, 0.09, 0], STONE), box([0.7, 0.2, 0.7], [0, 0.29, 0], '#e6dfd0'), box([0.52, 0.5, 0.52], [0, 0.49, 0], '#efe9dc'),
    box([0.3, 0.12, 0.02], [0, 0.66, 0.27], GOLD, GLOW),
    box([0.12, 0.34, 0.1], [-0.07, 0.99, 0], BRONZE), box([0.12, 0.34, 0.1], [0.07, 0.99, 0], BRONZE),
    cone([0.42, 0.62, 0.32], [0, 1.05, 0], '#8a5e2e'), box([0.32, 0.36, 0.2], [0, 1.4, 0], BRONZE),
    box([0.08, 0.36, 0.08], [0.2, 1.62, 0.02], BRONZE, { rot: [0, 0, -0.5] }), box([0.08, 0.3, 0.08], [-0.17, 1.42, 0.03], BRONZE, { rot: [0, 0, 0.25] }),
    dome([0.17, 0.2, 0.17], [0, 1.76, 0], BRONZE), box([0.2, 0.05, 0.2], [0, 1.9, 0], '#6a4824'),
    ...[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].flatMap(([x, z]) => [box([0.12, 0.08, 0.12], [x, 0.05, z], DARK), dome([0.1, 0.07, 0.1], [x, 0.13, z], '#fff4d0', GLOW)]),
    ...[[-0.75, 0], [0.75, 0]].flatMap(([x, z]) => [cyl([0.05, 0.12, 0.05], [x, 0.05, z], '#4a3a2a'), cone([0.24, 0.9, 0.24], [x, 0.15, z], '#1f4a2f')]),
    cyl([0.3, 2.4, 0.3], [0, 0.1, 0], '#fff2c0', { shimmer: true }),
  ],
  // 4×4: a city's heart: patterned paving, a colonnade and clock tower, a long reflecting pool, two fountains,
  // café terraces with striped awnings, rows of trees and lamps.
  grandplaza: () => [
    box([3.96, 0.05, 3.96], [0, 0, 0], STONE),
    ...[-1.2, -0.4, 0.4, 1.2].map((x) => box([0.06, 0.012, 3.6], [x, 0.05, 0.1], STONE2)), ...[-1.2, 0, 1.2].map((z) => box([3.6, 0.012, 0.06], [0, 0.05, z], STONE2)),
    box([3.2, 0.12, 0.7], [0, 0.05, -1.55], '#e6dfd0'),
    ...[-1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5].map((x) => cyl([0.12, 0.8, 0.12], [x, 0.17, -1.4], '#f4f0e8')),
    box([3.4, 0.16, 0.5], [0, 0.97, -1.5], '#e6dfd0'), box([3.42, 0.04, 0.52], [0, 1.13, -1.5], GOLD, GLOW),
    box([2.9, 0.55, 0.3], [0, 0.17, -1.72], '#efe9dc'), box([2.9, 0.06, 0.02], [0, 0.55, -1.56], '#ffc070', GLOW),
    box([0.55, 2.4, 0.55], [1.55, 0.05, -1.55], '#efe9dc'), box([0.57, 0.08, 0.57], [1.55, 1.2, -1.55], GOLD),
    cyl([0.36, 0.36, 0.04], [1.55, 1.95, -1.27], '#fff2c8', { rot: [HALF_PI, 0, 0], glow: true }), box([0.04, 0.14, 0.02], [1.55, 2.06, -1.25], DARK),
    cone([0.5, 0.7, 0.5], [1.55, 2.45, -1.55], '#7a8a9a'), dome([0.1, 0.12, 0.1], [1.55, 3.15, -1.55], GOLD, GLOW),
    box([2.2, 0.06, 0.8], [0, 0.05, 0.1], '#bfb3a0'), box([2.1, 0.02, 0.7], [0, 0.1, 0.1], WATERLIT, GLOW),
    ...fountainAt(-1.45, 0.1, 0.7), ...fountainAt(1.45, 0.1, 0.7),
    ...[[-1.1, 1.45, '#e85a4a'], [0, 1.5, '#3a9ad8'], [1.1, 1.45, '#f2c14a']].flatMap(([x, z, c]) => [
      box([0.7, 0.32, 0.5], [x, 0.05, z + 0.15], '#efe9dc'), box([0.72, 0.1, 0.02], [x, 0.18, z - 0.1], '#ffc070', GLOW),
      box([0.8, 0.04, 0.42], [x, 0.4, z - 0.25], c, { rot: [0.35, 0, 0] }),
      cyl([0.12, 0.04, 0.12], [x - 0.2, 0.18, z - 0.55], '#f4f0e8'), cyl([0.12, 0.04, 0.12], [x + 0.2, 0.18, z - 0.55], '#f4f0e8')]),
    ...[-1.75, 1.75].flatMap((x) => [-0.8, 0.1, 1.0].flatMap((z) => tree(x, z, 1.1, true))),
    ...[[-0.8, -0.65], [0.8, -0.65], [-0.8, 0.85], [0.8, 0.85]].flatMap(([x, z]) => lampPost(x, z, 0.55)),
  ],
  // 3×3: a meadow and a stand of trees under a ribbed glass dome that glows at night.
  parkdome: () => [
    cyl([2.95, 0.12, 2.95], [0, 0, 0], '#d8d0c0'), cyl([2.97, 0.05, 2.97], [0, 0.12, 0], '#9fe8ff', GLOW),
    cyl([2.7, 0.06, 2.7], [0, 0.12, 0], '#5aa83a'), cyl([0.9, 0.03, 0.5], [0.4, 0.18, 0.5], WATERLIT, GLOW),
    ...[[-0.6, -0.5, 1.4, 0], [0.5, -0.7, 1.2, 1], [-0.2, 0.6, 1.3, 0], [-0.9, 0.3, 1.0, 1], [0.8, 0.2, 1.0, 0], [0.1, -0.1, 1.6, 0]].flatMap(([x, z, k, r]) => tree(x, z, k, !!r)),
    dome([2.8, 2.0, 2.8], [0, 0.17, 0], '#bfeaff', { shimmer: true }),
    // eight white ribs, each two straight segments following the dome (radius 1.4, height 2), leaning in to the top
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => { const a = k * Math.PI / 4, c = Math.cos(a), sn = Math.sin(a); return [
      box([0.05, 1.23, 0.05], [1.26 * c, 0.155, 1.26 * sn], '#eef6ff', { rot: [0, -a, 0.23] }),
      box([0.05, 0.98, 0.05], [0.78 * c, 1.23, 0.78 * sn], '#eef6ff', { rot: [0, -a, 0.77] })]; }),
    torus([2.5, 0.03, 2.5], [0, 0.95, 0], '#9fe8ff', GLOW),
    dome([0.4, 0.18, 0.4], [0, 2.12, 0], '#fff4d0', GLOW),
    ...[[-1.25, 1.25], [1.25, 1.25], [1.25, -1.25], [-1.25, -1.25]].flatMap(([x, z]) => lampPost(x, z, 0.4)),
  ],
  // 2×2: steps down to the water, a boardwalk, café awnings and a string of lanterns, a little boat at the pier.
  waterfront: () => [
    box([1.96, 0.08, 1.96], [0, 0, 0], STONE), ...[0, 1, 2].map((k) => box([1.96, 0.06, 0.18], [0, 0.08 - k * 0.025, 0.55 + k * 0.17], STONE2)),
    box([1.96, 0.05, 0.6], [0, 0.08, -0.25], '#9a6a3c'), ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) => box([0.02, 0.052, 0.6], [x, 0.08, -0.25], '#6a4824')),
    ...[[-0.55, '#3a9ad8'], [0.5, '#e85a4a']].flatMap(([x, c]) => [box([0.6, 0.34, 0.4], [x, 0.08, -0.75], '#efe9dc'), box([0.62, 0.08, 0.02], [x, 0.24, -0.54], '#ffc070', GLOW), box([0.7, 0.04, 0.4], [x, 0.46, -0.45], c, { rot: [0.3, 0, 0] })]),
    ...[-0.85, 0.85].map((x) => cyl([0.03, 0.62, 0.03], [x, 0.08, 0.15], DARK)),
    ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => dome([0.08, 0.08, 0.08], [x, 0.58 + 0.05 * Math.cos(x * 2.6), 0.15], ['#ffb050', '#ffe080', '#ff8a6a'][Math.round((x + 0.6) / 0.3) % 3], GLOW)),
    box([1.7, 0.012, 0.012], [0, 0.66, 0.15], DARK),
    box([0.2, 0.06, 0.7], [0.75, 0.02, 0.75], '#9a6a3c'), box([0.5, 0.1, 0.2], [0.35, -0.02, 0.95], '#f4f6f8'), box([0.2, 0.08, 0.12], [0.35, 0.08, 0.95], '#3a9ad8'),
    ...lampPost(-0.85, 0.45, 0.42),
  ],
  // 1×1: a glass lift tower with lit bands; view3d/citylife.js throws glass bridges from it to tall neighbours.
  skybridge: () => [
    box([0.9, 0.08, 0.9], [0, 0, 0], STONE), box([0.5, 3.2, 0.5], [0, 0.08, 0], GLASS),
    ...[0.6, 1.3, 2.0, 2.7].map((y) => box([0.52, 0.05, 0.52], [0, 0.08 + y, 0], WIN, GLOW)),
    box([0.16, 3.1, 0.16], [0, 0.12, 0], '#f4f6f8'), box([0.1, 0.3, 0.1], [0, 1.1, 0.22], '#fff4d0', GLOW),
    box([0.6, 0.1, 0.6], [0, 3.28, 0], '#f4f6f8'), dome([0.12, 0.1, 0.12], [0, 3.38, 0], BEACON, GLOW),
  ],
  // 2×2: a slender white tower ringed with light bands, a glass lantern on top and a soft beam into the dark.
  lighttower: () => [
    box([1.96, 0.08, 1.96], [0, 0, 0], STONE2), box([1.3, 0.3, 1.3], [0, 0.08, 0], '#efe9dc'), box([1.32, 0.05, 1.32], [0, 0.38, 0], GOLD, GLOW),
    cyl([0.7, 2.6, 0.7], [0, 0.38, 0], '#f8f6f0'), cyl([0.55, 2.6, 0.55], [0, 2.98, 0], '#f8f6f0'),
    ...[1.0, 1.8, 2.6, 3.4, 4.2, 5.0].map((y, k) => torus([k < 3 ? 0.76 : 0.62, 0.06, k < 3 ? 0.76 : 0.62], [0, y, 0], k % 2 ? '#9fe0ff' : '#ffe0a0', GLOW)),
    cyl([0.85, 0.1, 0.85], [0, 5.58, 0], GOLD), cyl([0.62, 0.7, 0.62], [0, 5.68, 0], '#fff2c0', GLOW),
    ...[0, 1, 2, 3].map((k) => box([0.04, 0.7, 0.04], [Math.cos(k * HALF_PI + 0.78) * 0.3, 5.68, Math.sin(k * HALF_PI + 0.78) * 0.3], GOLD)),
    cone([0.75, 0.6, 0.75], [0, 6.38, 0], GOLD), cyl([0.03, 0.5, 0.03], [0, 6.9, 0], STEEL), dome([0.12, 0.1, 0.12], [0, 7.38, 0], BEACON, GLOW),
    cyl([0.4, 6.0, 0.4], [0, 6.0, 0], '#fff2b0', { shimmer: true }),
    ...[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].flatMap(([x, z]) => lampPost(x, z, 0.4)),
  ],
  // 3×3: the Jewel of Orbit's crown: a podium, a soaring tower of white glass and gold fins under a ring of light,
  // a crown of golden spikes and a beacon: the tallest thing in Eden.
  skycrown: () => [
    box([2.96, 0.1, 2.96], [0, 0, 0], STONE), box([2.4, 0.5, 2.4], [0, 0.1, 0], '#efe9dc'), box([2.42, 0.06, 2.42], [0, 0.6, 0], GOLD, GLOW),
    ...fountainAt(-1.1, 1.1, 0.4), ...fountainAt(1.1, 1.1, 0.4),
    box([1.4, 3.4, 1.4], [0, 0.66, 0], GLASS), ...[1.2, 1.9, 2.6, 3.3].map((y) => box([1.42, 0.06, 1.42], [0, y, 0], WIN, GLOW)),
    box([1.0, 3.0, 1.0], [0, 4.06, 0], '#e8f4ff'), ...[4.6, 5.3, 6.0, 6.7].map((y) => box([1.02, 0.05, 1.02], [0, y, 0], '#fff2c0', GLOW)),
    ...[0, 1, 2, 3].map((k) => box([0.08, 6.8, 0.3], [Math.cos(k * HALF_PI) * 0.74, 0.66, Math.sin(k * HALF_PI) * 0.74], GOLD, { rot: [0, k * HALF_PI, 0] })),
    cyl([0.7, 1.6, 0.7], [0, 7.06, 0], '#f8f6f0'),
    torus([2.0, 0.12, 2.0], [0, 8.0, 0], '#ffe0a0', GLOW), torus([1.6, 0.06, 1.6], [0, 8.35, 0], '#9fe0ff', GLOW),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => cone([0.14, 1.0, 0.14], [Math.cos(k * Math.PI / 4) * 0.55, 8.66, Math.sin(k * Math.PI / 4) * 0.55], GOLD)),
    cone([0.36, 2.0, 0.36], [0, 8.66, 0], GOLD), dome([0.16, 0.14, 0.16], [0, 10.66, 0], '#fff6c2', GLOW),
    dome([2.4, 1.4, 2.4], [0, 7.6, 0], '#ffe9a0', { shimmer: true }),
    ...[[-1.3, -1.3], [1.3, -1.3]].flatMap(([x, z]) => lampPost(x, z, 0.5)),
  ],
});

export function kitParts(key, level = 1, mode = null, b = null, ctx = null) {
  const def = BUILDING[key], kit = KITS[key];
  return kit ? kit(level, mode ?? def?.modes?.[0]?.key ?? null, b, ctx) : fallback(def?.size || 1);
}

// Height of a kit's top above its base (picking and the ghost use it).
export const kitHeight = (parts) => parts.reduce((m, p) => (p.shimmer ? m : Math.max(m, p.pos[1] + (p.rot ? Math.max(...p.size) : p.size[1]))), 0);

// ---- version 13 (docs/COLONY-V13.md): the Ark's hull (in her dock at Eden, or on the Hope's landing field) and the
// Hope's buildings on Earth: heavy, sealed, industrial; amber hazard lights and teal clean-air glows over grey ground.
const arkShip = (k = 1, y0 = 0) => [
  cyl([1.9 * k, 5.4 * k, 1.9 * k], [0, y0 + 1.9 * k - 2.7 * k, 0], '#f4f6f8', { rot: [0, 0, HALF_PI], slot: 'mat/hull-plate' }),
  ...[-2.0, -1.0, 0, 1.0, 2.0].map((x) => cyl([1.94 * k, 0.08 * k, 1.94 * k], [x * k, y0 + 1.86 * k, 0], WIN, { rot: [0, 0, HALF_PI], glow: true })),
  cone([1.9 * k, 1.3 * k, 1.9 * k], [-3.35 * k, y0 + (1.9 - 0.65) * k, 0], '#e8eef4', { rot: [0, 0, HALF_PI] }),
  torus([3.4 * k, 0.5 * k, 3.4 * k], [0.6 * k, y0 + 1.65 * k, 0], '#dfe3ea', { rot: [0, 0, HALF_PI] }),
  torus([3.42 * k, 0.12 * k, 3.42 * k], [0.6 * k, y0 + 1.84 * k, 0], '#ffd98a', { rot: [0, 0, HALF_PI], glow: true }),
  ...[[-0.45, 0], [0.4, 0.45], [0.4, -0.45]].map(([y, z]) => cone([0.7 * k, 0.8 * k, 0.7 * k], [3.1 * k, y0 + (1.5 + y) * k, z * k], '#7a828c', { rot: [0, 0, -HALF_PI] })),
];
const HOPE_GREY = '#5e5a56', SEAL = '#d8dcd6', AMBER = '#ffb23a', CLEAN = '#7ff0d0';
const pad = (n, c = HOPE_GREY) => box([n * 0.98, 0.08, n * 0.98], [0, 0, 0], c);
Object.assign(KITS, {
  // 4×4: a sealed pad with landing lights, pressure tents and a stores block; the Ark stands on it while she is down.
  landingfield: (level, mode, b) => [
    pad(4, '#6e7276'), torus([3.2, 0.05, 3.2], [0, 0.08, 0], AMBER, GLOW),
    ...[[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]].map(([x, z]) => dome([0.14, 0.12, 0.14], [x, 0.08, z], BEACON, GLOW)),
    ...(b?.ship ? arkShip(0.55, 0.08) : [
      ...[-1.1, 0, 1.1].map((x) => dome([0.7, 0.45, 0.7], [x, 0.08, 1.45], '#e8e2d4')),
      box([1.2, 0.5, 0.7], [1.2, 0.08, -1.4], '#8a7a5a'), box([1.22, 0.06, 0.72], [1.2, 0.58, -1.4], AMBER, GLOW),
      cyl([0.06, 1.3, 0.06], [-1.6, 0.08, -1.5], STEEL), box([0.36, 0.22, 0.04], [-1.42, 1.2, -1.5], '#ff8a3a'),
    ]),
  ],
  // 3×3: a big pale pressure dome on a ring footing, lit from inside, with an airlock and a recycler stack.
  sealeddome: () => [
    pad(3), cyl([2.8, 0.25, 2.8], [0, 0.08, 0], '#8a8e92'),
    dome([2.6, 1.6, 2.6], [0, 0.33, 0], SEAL, { slot: 'mat/hull-plate' }), torus([2.62, 0.06, 2.62], [0, 0.45, 0], WIN, GLOW),
    dome([1.0, 0.6, 1.0], [0, 1.25, 0], '#bfe8f0'), box([0.6, 0.5, 0.5], [0, 0.08, 1.3], '#9aa3ad'), box([0.3, 0.3, 0.05], [0, 0.18, 1.56], AMBER, GLOW),
    cyl([0.18, 0.9, 0.18], [1.1, 0.08, -1.1], '#7a828c'), cyl([0.2, 0.06, 0.2], [1.1, 0.98, -1.1], CLEAN, GLOW),
  ],
  // 2×2: a tall ribbed tower with intake fans and a glowing clean-air crown.
  airscrubber: () => [
    pad(2), cyl([1.3, 0.4, 1.3], [0, 0.08, 0], '#7a7e84'), cyl([0.9, 2.6, 0.9], [0, 0.48, 0], '#c9ced6'),
    ...[0.9, 1.6, 2.3].map((y) => torus([1.0, 0.08, 1.0], [0, y, 0], '#6a7078')),
    ...[[-0.7, 0], [0.7, 0], [0, -0.7], [0, 0.7]].map(([x, z]) => cyl([0.42, 0.12, 0.42], [x, 0.5, z], '#3d444d', { rot: [HALF_PI, 0, 0] })),
    torus([1.05, 0.12, 1.05], [0, 3.0, 0], CLEAN, GLOW), dome([0.5, 0.3, 0.5], [0, 3.08, 0], '#e8eef4'),
  ],
  // 3×3: wash bays and lead-lined tanks under a yellow gantry, the radiation trefoil lit amber.
  deconplant: () => [
    pad(3), box([2.6, 0.7, 1.2], [0, 0.08, -0.7], '#8a8e92'), box([2.62, 0.08, 1.22], [0, 0.78, -0.7], AMBER, GLOW),
    ...[-0.9, 0, 0.9].map((x) => cyl([0.7, 1.1, 0.7], [x, 0.08, 0.7], '#6a7a6a')),
    box([0.15, 1.6, 0.15], [-1.3, 0.08, 1.3], HAZARD), box([0.15, 1.6, 0.15], [1.3, 0.08, 1.3], HAZARD), box([2.75, 0.15, 0.2], [0, 1.68, 1.3], HAZARD),
    cyl([0.5, 0.05, 0.5], [0, 0.86, -0.7], '#ffd23a', GLOW),
  ],
  // 3×3: a squat reactor hall and a rotating soil drum, the conveyor feeding dark living earth onto a heap.
  soilreactor: () => [
    pad(3), box([1.6, 1.0, 1.6], [-0.55, 0.08, -0.55], '#9a8a6a'), box([1.62, 0.1, 1.62], [-0.55, 1.08, -0.55], '#ff9a52', GLOW),
    cyl([0.9, 1.6, 0.9], [0.7, 0.2, 0.6], '#7a6a5a', { rot: [0, 0, HALF_PI] }),
    box([1.4, 0.08, 0.3], [0.4, 0.7, -0.9], '#4d4844', { rot: [0, 0, -0.3] }),
    dome([1.1, 0.5, 1.1], [-0.8, 0.08, 0.9], '#5a4a32'), cyl([0.16, 1.2, 0.16], [-1.2, 1.08, -1.2], '#6a6460'),
  ],
  // 3×3: a shoreline plant: intake pipes, filter beds glowing blue and a white desalination block.
  seapurifier: () => [
    pad(3), box([1.4, 0.9, 1.4], [-0.6, 0.08, -0.6], '#e8ecf0', { slot: 'mat/hull-plate' }), box([1.42, 0.08, 1.42], [-0.6, 0.98, -0.6], WIN, GLOW),
    ...[[0.8, -0.8], [0.8, 0.2], [-0.2, 0.9], [0.8, 1.0]].map(([x, z]) => box([0.8, 0.12, 0.7], [x, 0.08, z], '#3a8ad0', GLOW)),
    cyl([0.2, 2.6, 0.2], [0, 0.4, 1.4], '#9aa3ad', { rot: [0, HALF_PI, HALF_PI] }), cyl([0.2, 2.6, 0.2], [1.4, 0.4, 0], '#9aa3ad', { rot: [HALF_PI, 0, 0] }),
  ],
  // 1×1: a heavy concrete wall block with a pump head.
  tidewall: () => [
    box([0.98, 0.7, 0.98], [0, 0, 0], '#8a8680'), box([1.0, 0.08, 1.0], [0, 0.7, 0], '#6a6660'),
    cyl([0.3, 0.3, 0.3], [0, 0.78, 0], '#5a6a7a'), dome([0.1, 0.08, 0.1], [0.3, 0.78, 0.3], AMBER, GLOW),
  ],
  // 2×2: a sealed vault with a glass seed hall, green-lit racks inside.
  seedbank: () => [
    pad(2), box([1.7, 0.6, 1.0], [0, 0.08, -0.4], '#c9c2b0'), box([1.72, 0.06, 1.02], [0, 0.68, -0.4], '#8fe38a', GLOW),
    box([1.6, 0.5, 0.7], [0, 0.08, 0.55], '#bfe8f0'), ...[-0.5, 0, 0.5].map((x) => box([0.18, 0.4, 0.5], [x, 0.08, 0.55], '#4f9a3a')),
  ],
  // 3×3: furrowed rows of young green crops on dark soil, an irrigation boom and a little shed.
  firstfields: () => [
    box([2.96, 0.06, 2.96], [0, 0, 0], '#4a3a26'),
    ...[-1.1, -0.55, 0, 0.55, 1.1].map((z) => box([2.6, 0.12, 0.26], [0, 0.06, z], '#6fbf4a')),
    box([2.8, 0.06, 0.08], [0, 0.6, 0.2], '#9aa3ad'), cyl([0.06, 0.55, 0.06], [-1.3, 0.06, 0.2], STEEL), cyl([0.06, 0.55, 0.06], [1.3, 0.06, 0.2], STEEL),
    box([0.5, 0.4, 0.4], [1.15, 0.06, -1.25], '#a07a4a'),
  ],
  // 2×2: nursery greenhouses and rows of saplings, a drone mast.
  reforest: () => [
    pad(2, '#4a3a26'), box([0.9, 0.45, 0.8], [-0.45, 0.08, -0.5], '#bfe8f0'), box([0.92, 0.04, 0.82], [-0.45, 0.53, -0.5], '#8fe38a', GLOW),
    ...[[0.4, -0.5], [0.7, 0.1], [0.2, 0.5], [-0.4, 0.5], [-0.7, 0.2]].flatMap(([x, z]) => tree(x, z, 0.8, (x + z) > 0)),
    cyl([0.05, 1.2, 0.05], [0.8, 0.08, -0.8], STEEL), dome([0.12, 0.1, 0.12], [0.8, 1.28, -0.8], CLEAN, GLOW),
  ],
});

// owner, 2026-11-18: the Hope's Ocean Platform and Ruin Breaker reuse the Sea Purifier's and Soil Reactor's shapes
KITS.seaplatform = KITS.seaplatform || ((...a) => KITS.seapurifier(...a));
KITS.ruinbreaker = KITS.ruinbreaker || ((...a) => KITS.soilreactor(...a));
