// Sato's Harvest: the future home's pieces, built from shapes (2026-12-11, sim.HOME_LEVELS; docs/FARM.md §22). Each kind stands
// on the farm map once its stage is built (maps.js props with `when: 'home_<n>'`). The big surfaces wear painted textures
// (art/farm/textures/home_*.webp, 2026-12-11) and fall back to plain colours without them. world.js asks here after homeworld.
// Coordinates: the group's origin is the centre of the prop's first tile.
import * as THREE from 'three';
import { has, tex, url } from './art.js';

const M = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2, ...o })); return M.get(k); };
const lit = (c, i = 1.2) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
const glass = (o = 0.28) => mat(0xcfeaf4, { transparent: true, opacity: o, roughness: 0.05, metalness: 0.1, depthWrite: false });
// A painted surface: the texture home_<name> when the art has it, else the plain colour. On a box one picture covers `size`
// world units (box() scales each face's UVs); on a curved shape it repeats `rep` times ([u, v] for different counts).
const T = new Map(), loader = new THREE.TextureLoader();
function skin(name, c, o = {}, { size = 1, rep = 1, glow = 0 } = {}) {
  const slot = 'home_' + name; if (!has('textures/' + slot)) return mat(c, o);
  const k = [slot, size, rep, glow, JSON.stringify(o)].join('|');
  if (!T.has(k)) {
    let map;
    if (Array.isArray(rep)) { map = loader.load(url('textures/' + slot)); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(rep[0], rep[1]); map.anisotropy = 8; }
    else map = tex(slot, { repeat: rep });
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2, ...o, color: 0xffffff, map });
    if (glow) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = map; m.emissiveIntensity = glow; }
    m.userData.size = size; T.set(k, m);
  }
  return T.get(k);
}
function worldUV(geo, w, h, d, size) {                     // BoxGeometry faces in order +x -x +y -y +z -z, four corners each
  const uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const j = f * 4 + i; uv.setXY(j, uv.getX(j) * dims[f][0] / size, uv.getY(j) * dims[f][1] / size); }
}
function box(w, h, d, m, x = 0, y = 0, z = 0) { const geo = new THREE.BoxGeometry(w, h, d); if (m.map && m.userData.size) worldUV(geo, w, h, d, m.userData.size); const o = new THREE.Mesh(geo, m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = m.transparent ? false : true; return o; }
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 16) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = !m.transparent; return o; }
const ALLOY = () => mat(0xeef1f3, { metalness: 0.35, roughness: 0.35 }), TEAL = () => lit(0x3fd6c6, 1.4);
const PANEL = () => skin('solar_slate', 0x1d2f5a, { metalness: 0.6, roughness: 0.25 }, { size: 1.1 });
const CLAD = () => skin('alloy_panel', 0xeef1f3, { metalness: 0.15, roughness: 0.4 }, { size: 3 });                       // the big white walls
const GREEN = () => skin('roof_planter', 0x4f8a3a, { roughness: 0.9 }, { size: 1.2 });
const DOOR = () => skin('smart_trim', 0x203040, { metalness: 0.5 }, { size: 2, glow: 0.35 });          // dark doors with lit teal bands
const ROOF_Y = 3.2;                                        // the farmhouse's eaves (maps.js: height 3.2)

export function futureProp(kind, o = {}) {
  const g = new THREE.Group(), w = o.w || 1, d = o.d || 1, cx = (w - 1) / 2, cz = (d - 1) / 2;
  switch (kind) {
    case 'solar_roof': {                                    // solar slates in rows on both slopes of the roof
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const p = box(w * 0.92 / 4 - 0.06, 0.05, d * 0.4, PANEL(), cx - w * 0.46 + (i + 0.5) * (w * 0.92 / 4), ROOF_Y + 0.55, cz + side * d * 0.22);
        p.rotation.x = side * 0.42; g.add(p);
      }
      break;
    }
    case 'battery_wall': {                                  // a white cabinet of twelve cells facing the yard, each with a green light
      g.add(box(w - 0.15, 1.7, 0.6, CLAD(), cx, 0, cz - 0.15));
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        const x = cx - (w - 0.5) / 2 + (c + 0.5) * (w - 0.5) / 4, y = 0.2 + r * 0.45;
        g.add(box((w - 0.7) / 4, 0.36, 0.05, mat(0x2b3440), x, y, cz + 0.16), box(0.08, 0.05, 0.03, lit(0x5cf07a), x, y + 0.26, cz + 0.2));
      }
      g.add(box(w - 0.05, 0.08, 0.7, TEAL(), cx, 1.7, cz - 0.15));
      break;
    }
    case 'sensor_mast': {                                   // a slim mast on the roof, a dish and a blinking tip
      g.add(cyl(0.05, 0.07, 2.6, ALLOY(), 0, ROOF_Y + 0.6, 0, 8), cyl(0.12, 0.12, 0.12, lit(0xff5a4a, 2), 0, ROOF_Y + 3.2, 0, 10));
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI / 3), ALLOY()); dish.position.set(0, ROOF_Y + 2.2, 0.12); dish.rotation.x = -1.1; g.add(dish);
      break;
    }
    case 'smart_trim': {                                    // glowing teal strips round the eaves and the door
      const t = TEAL(), y = ROOF_Y - 0.06;
      const zf = d - 0.95, x0 = -0.05, x1 = w - 0.95;      // the house model sits about half a tile inside its footprint
      g.add(box(x1 - x0, 0.06, 0.06, t, cx, y, zf), box(0.06, y, 0.06, t, x0, 0, zf), box(0.06, y, 0.06, t, x1, 0, zf));   // the front eave and the two front corners
      break;
    }
    case 'roof_tanks': {                                    // water reclaimers: two squat tanks and a run of green planters on the ridge
      for (const x of [cx - w * 0.3, cx + w * 0.3]) g.add(cyl(0.38, 0.42, 0.7, ALLOY(), x, ROOF_Y + 0.85, cz, 14), cyl(0.4, 0.4, 0.06, TEAL(), x, ROOF_Y + 1.55, cz, 14));
      g.add(box(w * 0.3, 0.25, 0.4, GREEN(), cx, ROOF_Y + 0.95, cz));
      break;
    }
    case 'villa_shell': {                                   // the Eden villa: two storeys of white alloy and glass, a sky room on the roof, a glass lift
      const A = CLAD(), F = ALLOY(), H1 = 3.3, H2 = 3.0, top = H1 + H2, zf = d - 0.5;   // the front face is the old farmhouse's (its door at cx)
      const pane = has('textures/home_villa_glass') ? skin('villa_glass', 0, { metalness: 0.2, roughness: 0.1 }, { size: 2.4, glow: 0.25 }) : mat(0x1e3a52, { metalness: 0.3, roughness: 0.1, emissive: 0x5fa8c8, emissiveIntensity: 0.35 });
      const cedar = skin('cedar_cladding', 0xa86f42, { roughness: 0.8 }, { size: 2 });
      g.add(box(w + 0.3, 0.25, d + 0.3, mat(0x9aa3ab), cx, 0, cz));                                   // the plinth
      g.add(box(w, H1, d, A, cx, 0.2, cz));                                                          // level 1
      g.add(box(w + 0.05, 1.0, d + 0.05, pane, cx, 1.2, cz));                                        // its window band
      for (const x of [cx - w * 0.33, cx + w * 0.33]) g.add(box(w * 0.22, H1 - 0.3, 0.1, cedar, x, 0.35, zf + 0.04));   // cedar either side of the door
      g.add(box(1.5, 2.3, 0.1, DOOR(), cx, 0.2, zf + 0.06), box(2.4, 0.12, 0.9, F, cx, 2.6, zf + 0.4), box(2.4, 0.05, 0.05, TEAL(), cx, 2.58, zf + 0.85));   // the front door and its canopy
      g.add(box(w + 0.5, 0.22, d + 0.5, F, cx, H1 + 0.2, cz));                                       // the floor of level 2, a balcony lip all round
      g.add(box(w - 0.4, H2, d - 0.3, A, cx, H1 + 0.42, cz - 0.1));                                  // level 2
      g.add(box(w - 0.3, 1.7, d - 0.2, pane, cx, H1 + 0.9, cz - 0.1));                               // its tall windows
      g.add(box(w + 0.4, 0.7, 0.05, glass(0.35), cx, H1 + 0.42, zf + 0.24), box(w + 0.45, 0.05, 0.07, TEAL(), cx, H1 + 1.12, zf + 0.24));   // the balcony rail
      g.add(box(w, 0.2, d, F, cx, top + 0.42, cz));                                                  // the roof: the deck floor
      const R = top + 0.62, sw = w * 0.42, sd = d * 0.6, sx = cx - w * 0.18, sz = cz - 0.5;          // level 3: the sky room, glass on an alloy frame
      g.add(box(sw, 2.3, sd, glass(0.3), sx, R, sz), box(sw + 0.2, 0.18, sd + 0.2, F, sx, R + 2.3, sz), box(sw + 0.24, 0.05, sd + 0.24, TEAL(), sx, R + 2.48, sz));
      for (const [px, pz] of [[sx - sw / 2, sz - sd / 2], [sx + sw / 2, sz - sd / 2], [sx - sw / 2, sz + sd / 2], [sx + sw / 2, sz + sd / 2]]) g.add(box(0.1, 2.3, 0.1, F, px, R, pz));
      g.add(box(1.4, 0.15, 0.7, mat(0x3d5a73), sx + 0.6, R, sz + 0.2), box(0.7, 0.4, 0.5, mat(0xd8cbb0, { roughness: 0.9 }), sx - 0.8, R, sz));   // a sofa and a table inside
      const PL = mat(0x7a5a3a, { roughness: 0.9 }), LEAF = skin('roof_planter', 0x4f9a4a, { roughness: 0.8 }, { size: 1.2 });
      g.add(box(2.2, 0.45, 1.2, PL, cx + w * 0.3, R, cz - d * 0.2), box(2.1, 0.3, 1.1, LEAF, cx + w * 0.3, R + 0.45, cz - d * 0.2));   // the roof garden
      for (const [x0, z0, x1, z1] of [[-0.5, -0.5, w - 0.5, -0.5], [-0.5, d - 0.5, w - 0.5, d - 0.5], [-0.5, -0.5, -0.5, d - 0.5], [w - 0.5, -0.5, w - 0.5, d - 0.5]]) {   // the deck's glass rail
        const len = Math.hypot(x1 - x0, z1 - z0), along = x0 === x1;
        g.add(box(along ? 0.05 : len, 0.8, along ? len : 0.05, glass(0.4), (x0 + x1) / 2, R, (z0 + z1) / 2), box(along ? 0.07 : len, 0.05, along ? len : 0.07, TEAL(), (x0 + x1) / 2, R + 0.8, (z0 + z1) / 2));
      }
      const lx = w - 1.6, lz = zf + 0.55, LH = R + 2.6;                                              // the lift: a glass shaft up the front, B2 to the sky room
      g.add(cyl(0.5, 0.5, LH, glass(0.32), lx, 0.25, lz, 18), cyl(0.56, 0.56, 0.12, F, lx, LH + 0.25, lz, 18), cyl(0.57, 0.57, 0.05, TEAL(), lx, LH + 0.37, lz, 18));
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) g.add(box(0.06, LH, 0.06, F, lx + Math.cos(a) * 0.5, 0.25, lz + Math.sin(a) * 0.5));
      g.add(box(0.7, 0.08, 0.7, lit(0xfff2c0, 0.8), lx, H1 + 0.8, lz), box(0.6, 1.9, 0.6, mat(0xdfe6ea, { metalness: 0.3, transparent: true, opacity: 0.5 }), lx, H1 + 0.88, lz));   // the car, stopped at level 2
      g.add(box(1.8, 0.05, 0.7, mat(0x152430, { metalness: 0.4, roughness: 0.15, emissive: 0x2a6a80, emissiveIntensity: 0.5 }), cx - w * 0.33, 0.25, zf + 0.5), box(1.9, 0.04, 0.8, F, cx - w * 0.33, 0.24, zf + 0.5));   // a light well down to B1 and B2
      break;
    }
    case 'villa_lift': {                                    // the lift doors on each floor: an alloy frame, glass doors, a lit call panel
      const F = ALLOY(), sw = Math.max(w, 1) * 0.86;
      g.add(box(sw, 2.3, 0.2, F, cx, 0, cz - 0.35), box(sw * 0.8, 2.0, 0.05, glass(0.5), cx, 0.05, cz - 0.22), box(0.03, 2.0, 0.06, F, cx, 0.05, cz - 0.2));
      g.add(box(sw + 0.08, 0.08, 0.24, TEAL(), cx, 2.3, cz - 0.35), box(0.12, 0.22, 0.05, lit(0x7ff0e0, 1.6), cx + sw / 2 + 0.12, 1.1, cz - 0.3));
      break;
    }
    case 'deck_lift': {                                     // a glass lift tube up to the deck
      g.add(cyl(0.38, 0.38, ROOF_Y + 0.5, glass(0.35), 0, 0, 0, 16), cyl(0.42, 0.42, 0.1, ALLOY(), 0, 0, 0, 16), cyl(0.42, 0.42, 0.1, TEAL(), 0, ROOF_Y + 0.5, 0, 16));
      g.add(box(0.5, 0.06, 0.5, lit(0xfff2c0, 0.8), 0, 1.2, 0));
      break;
    }
    case 'garage_pod': {                                    // an arched alloy hangar for the Pallas, lit doors facing the yard
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 20, 1, false, 0, Math.PI), skin('alloy_panel', 0xeef1f3, { metalness: 0.35, roughness: 0.35 }, { rep: [3, 2] }));
      arch.rotation.set(Math.PI / 2, 0, Math.PI / 2); arch.position.set(cx, 0.2, cz); arch.castShadow = true; g.add(arch);
      g.add(box(w, 0.2, d, mat(0x9aa3ab), cx, 0, cz), box(w * 0.7, w * 0.36, 0.06, DOOR(), cx, 0.2, d - 0.48));
      g.add(box(w * 0.74, 0.06, 0.08, TEAL(), cx, 0.2 + w * 0.37, d - 0.45), box(0.08, w * 0.36, 0.08, TEAL(), cx - w * 0.37, 0.2, d - 0.45), box(0.08, w * 0.36, 0.08, TEAL(), cx + w * 0.37, 0.2, d - 0.45));
      break;
    }
    case 'weather_dome': {                                  // a faint glass dome over a field, ribs of alloy, a lit ring at its foot
      const R = Math.max(w, d) / 2 + 0.6, sy = 0.45;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), has('textures/home_dome_glass') ? skin('dome_glass', 0, { transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false }, { rep: [16, 2] }) : glass(0.1)); dome.scale.set(w / (2 * R) + 0.06, sy, d / (2 * R) + 0.06); dome.position.set(cx, 0, cz); dome.renderOrder = 2; g.add(dome);
      const rib = mat(0xdfe6ea, { metalness: 0.4, transparent: true, opacity: 0.55 });
      for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 4, 40, Math.PI), rib); t.rotation.y = (i / 6) * Math.PI; t.scale.set(w / (2 * R) + 0.06, sy, d / (2 * R) + 0.06); t.position.set(cx, 0, cz); g.add(t); }
      const foot = new THREE.Mesh(new THREE.TorusGeometry(R, 0.08, 4, 48), TEAL()); foot.rotation.x = Math.PI / 2; foot.scale.set(w / (2 * R) + 0.06, d / (2 * R) + 0.06, 1); foot.position.set(cx, 0.05, cz); g.add(foot);
      break;
    }
    case 'glasshouse2': {                                   // the hydro home's glasshouse: white frame, clear panes, a lit sign
      const F = ALLOY(), H = 2.6, P = skin('glasshouse_pane', 0xcfeaf4, { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.1, depthWrite: false }, { size: 1.3 });
      const P2 = skin('glasshouse_pane', 0xcfeaf4, { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.1, depthWrite: false }, { rep: [3, 3] });
      g.add(box(w, H, d, has('textures/home_glasshouse_pane') ? P : glass(0.3), cx, 0, cz));
      for (let i = 0; i <= w; i++) g.add(box(0.07, H, 0.07, F, -0.5 + i, 0, -0.5), box(0.07, H, 0.07, F, -0.5 + i, 0, d - 0.5));
      for (let j = 0; j <= d; j++) g.add(box(0.07, H, 0.07, F, -0.5, 0, -0.5 + j), box(0.07, H, 0.07, F, w - 0.5, 0, -0.5 + j));
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, w, 16, 1, true, 0, Math.PI), has('textures/home_glasshouse_pane') ? P2 : glass(0.3)); roof.rotation.z = Math.PI / 2; roof.position.set(cx, H, cz); g.add(roof);   // a half-barrel along the length
      g.add(box(w, 0.06, 0.06, F, cx, H, -0.5), box(w, 0.06, 0.06, F, cx, H, d - 0.5), box(1.4, 0.18, 0.05, TEAL(), cx, H - 0.35, d - 0.46));
      for (let i = 0; i < w; i++) g.add(box(0.7, 0.25, d - 0.6, GREEN(), i, 0, cz));
      break;
    }
    default: return null;
  }
  return g;
}
