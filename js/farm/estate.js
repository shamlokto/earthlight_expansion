// Sato's Harvest: the Eden estate from outside (2026-12-19, flags.estate; docs/FARM.md §29). Owner: "the farm area can be
// modernized with the professor"; "the shield looks silly and needs a revamp"; exteriors only, except the Pallas hangar.
// Two things live here, both built from shapes in the villa's language (white alloy, glass, cedar, teal light):
//   estateBuilding(b, g)  the farm's buildings on the estate layout (maps.js gives them `estate: true`): the group's origin is
//                         the middle of the footprint, the front faces +z (south, towards the camera)
//   estateProp(kind, o)   the estate's own pieces; the origin is the middle of the prop's first tile, as futurehome.js
import * as THREE from 'three';
import { has, tex } from './art.js';

const M = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.12, ...o })); return M.get(k); };
const lit = (c, i = 1.2) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
const glass = (op = 0.32, c = 0xcfeaf4) => mat(c, { transparent: true, opacity: op, roughness: 0.05, metalness: 0.1, depthWrite: false });
const texOr = (slot, c, rep, o = {}) => { if (!has('textures/' + slot)) return mat(c, o); const k = slot + rep; if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ map: tex(slot, { repeat: rep }), roughness: 0.6, metalness: 0.1, ...o })); return M.get(k); };
const CLAD = () => texOr('home_alloy_panel', 0xeef1f3, 0.5, { roughness: 0.4 }), CEDAR = () => texOr('home_cedar_cladding', 0xa86f42, 1, { roughness: 0.75 });
const ALLOY = () => mat(0xe4e8eb, { roughness: 0.35, metalness: 0.2 }), DARK = () => mat(0x262c32, { roughness: 0.4, metalness: 0.3 }), TEAL = () => lit(0x3fd6c6, 1.4), WARM = () => lit(0xffd9a0, 1.1);
const ROOF = () => mat(0xdfe3e6, { roughness: 0.5 }), PLINTH = () => mat(0x4a5158, { roughness: 0.7 }), PANEL = () => mat(0x1d2f5a, { metalness: 0.6, roughness: 0.25 });
const LEAF = () => texOr('estate_bush_leaf', 0x4c8a45, 1.5, { roughness: 0.9 }), LEAF2 = () => texOr('estate_bush_leaf', 0x67a557, 1.2, { roughness: 0.9 }), HEDGE = () => texOr('estate_hedge', 0x3f7a3c, 1.2, { roughness: 0.92 }), HEDGE2 = () => texOr('estate_hedge', 0x4a8744, 1.5, { roughness: 0.92 });
function box(w, h, d, m, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = shadow && !m.transparent; o.receiveShadow = !m.transparent; return o; }
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 18) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = !m.transparent; o.receiveShadow = true; return o; }
function ball(r, m, x, y, z, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// A lit name over a door: white letters on a dark plate (drawn once per text).
const SIGNS = new Map();
function sign(text, w = 1.6) {
  if (typeof document === 'undefined') return box(w, 0.26, 0.04, DARK());
  if (!SIGNS.has(text)) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#1b2228'; x.fillRect(0, 0, 512, 96); x.fillStyle = '#3fd6c6'; x.fillRect(0, 88, 512, 8);
    x.fillStyle = '#f2fbff'; x.font = '600 52px "Chakra Petch", "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text.toUpperCase(), 256, 46, 490);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; SIGNS.set(text, new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.5 })); }
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.1875, 0.04), [DARK(), DARK(), DARK(), DARK(), SIGNS.get(text), DARK()]); o.castShadow = false; return o;
}
// The body every estate building shares: a dark plinth, white alloy walls, a glass band, cedar piers at the front corners, a flat
// roof with an overhang and a line of teal light under the front eave. Returns the wall height.
function body(g, W, D, H, { band = true, piers = true } = {}) {
  const w = W - 0.3, d = D - 0.3;
  g.add(box(w + 0.1, 0.18, d + 0.1, PLINTH(), 0, 0, 0), box(w, H - 0.18, d, CLAD(), 0, 0.18, 0));
  if (band) g.add(box(w + 0.02, 0.55, d + 0.02, glass(0.55, 0x9fd0e0), 0, H * 0.6, 0, false), box(w + 0.04, 0.04, d + 0.04, ALLOY(), 0, H * 0.6 - 0.04, 0, false), box(w + 0.04, 0.04, d + 0.04, ALLOY(), 0, H * 0.6 + 0.55, 0, false));
  if (piers) for (const sx of [-1, 1]) g.add(box(0.5, H, 0.12, CEDAR(), sx * (w / 2 - 0.25), 0, d / 2 + 0.02));
  g.add(box(W + 0.3, 0.14, D + 0.3, ROOF(), 0, H, 0), box(W + 0.1, 0.04, 0.05, TEAL(), 0, H - 0.05, D / 2 + 0.12, false));
  return H;
}
function door(g, D, w = 1.0, h = 1.9, kind = 'dark') {
  const z = D / 2 - 0.13;
  g.add(box(w, h, 0.06, kind === 'cedar' ? CEDAR() : DARK(), 0, 0.18, z), box(w + 0.12, 0.06, 0.08, TEAL(), 0, 0.18 + h, z, false));
  for (const sx of [-1, 1]) g.add(box(0.06, h, 0.08, ALLOY(), sx * (w / 2 + 0.03), 0.18, z));
  g.add(box(w + 0.6, 0.06, 0.5, mat(0xc9ced2, { roughness: 0.6 }), 0, 0, D / 2 + 0.2));   // a stone step
}
export function estateBuilding(b, g) {
  const W = b.w, D = b.d, H = Math.max(2.2, b.height * 0.78);
  switch (b.kind) {
    case 'barn': {                                         // a long white barn with a glass monitor roof and wide cedar sliding doors
      body(g, W, D, H);
      g.add(box(W * 0.55, 0.7, D * 0.5, glass(0.5, 0xa8d8e6), 0, H + 0.14, 0, false), box(W * 0.6, 0.1, D * 0.56, ROOF(), 0, H + 0.84, 0));
      for (const sx of [-1, 1]) g.add(box(0.06, 0.7, D * 0.5, ALLOY(), sx * W * 0.275, H + 0.14, 0));
      door(g, D, 2.2, 2.3, 'cedar'); g.add(box(0.04, 2.3, 0.07, DARK(), 0, 0.18, D / 2 - 0.1));
      const s = sign('Barn', 1.5); s.position.set(0, H - 0.45, D / 2 - 0.1); g.add(s);
      for (const sx of [-1, 1]) g.add(cyl(0.3, 0.3, 0.5, mat(0xd9c27a, { roughness: 0.95 }), sx * (W / 2 - 0.9), 0, D / 2 + 0.45, 14));   // a pair of round bales
      break;
    }
    case 'coop': {                                         // a low white coop: a cedar slatted run along the front, a round window, a little ramp
      body(g, W, D, H, { band: false });
      for (let i = 0; i < 9; i++) g.add(box(0.06, 0.9, 0.06, CEDAR(), -W / 2 + 0.4 + i * (W * 0.35 / 8), 0.18, D / 2 - 0.05));
      g.add(box(W * 0.4, 0.05, 0.1, CEDAR(), -W / 2 + 0.4 + W * 0.175, 1.08, D / 2 - 0.05));
      door(g, D, 0.8, 1.5); const win = cyl(0.26, 0.26, 0.05, glass(0.7, 0x9fd0e0), W * 0.3, 0, 0, 20); win.rotation.x = Math.PI / 2; win.position.set(W * 0.3, 1.4, D / 2 - 0.13); g.add(win);
      const s = sign('Coop', 1.0); s.position.set(0, H - 0.3, D / 2 - 0.1); g.add(s);
      break;
    }
    case 'silo': {                                         // a white feed silo: teal bands, a domed cap, a ladder, a lit gauge
      const R = Math.min(W, D) * 0.44, SH = b.height * 0.85;
      g.add(cyl(R + 0.08, R + 0.12, 0.2, PLINTH(), 0, 0, 0, 28), cyl(R, R, SH, CLAD(), 0, 0.2, 0, 28), ball(R, ROOF(), 0, SH + 0.2, 0, 1, 0.45, 1));
      for (const y of [0.8, SH * 0.55, SH]) g.add(cyl(R + 0.02, R + 0.02, 0.06, y === SH ? TEAL() : ALLOY(), 0, y, 0, 28));
      g.add(box(0.3, SH - 0.2, 0.04, ALLOY(), R * 0.5, 0.3, R * 0.9), box(0.1, SH * 0.5, 0.02, lit(0x7ff0a0, 1.2), -R * 0.35, 0.9, R * 0.97, false));
      break;
    }
    case 'greenhouse': {                                   // a glass house in a white frame under a barrel roof
      const Hg = 2.3, P = glass(0.42), F = ALLOY();
      g.add(box(W - 0.2, 0.3, D - 0.2, PLINTH(), 0, 0, 0), box(W - 0.3, Hg, D - 0.3, P, 0, 0.3, 0, false));
      for (let i = 0; i <= W - 1; i++) for (const sz of [-1, 1]) g.add(box(0.07, Hg, 0.07, F, -W / 2 + 0.2 + i * ((W - 0.4) / (W - 1)), 0.3, sz * (D / 2 - 0.15)));
      for (let j = 1; j < D - 1; j++) for (const sx of [-1, 1]) g.add(box(0.07, Hg, 0.07, F, sx * (W / 2 - 0.15), 0.3, -D / 2 + 0.2 + j * ((D - 0.4) / (D - 1))));
      const roof = new THREE.Mesh(new THREE.CylinderGeometry((D - 0.3) / 2, (D - 0.3) / 2, W - 0.3, 18, 1, true, 0, Math.PI), P); roof.rotation.z = Math.PI / 2; roof.position.set(0, Hg + 0.3, 0); g.add(roof);
      g.add(box(W - 0.2, 0.07, 0.07, F, 0, Hg + 0.3, D / 2 - 0.15), box(W - 0.2, 0.07, 0.07, F, 0, Hg + 0.3, -D / 2 + 0.15));
      for (let i = 0; i < 4; i++) g.add(box((W - 1.4) / 4 - 0.1, 0.5, 0.5, mat(0x5a9a52, { roughness: 0.9 }), -W / 2 + 0.9 + i * ((W - 1.4) / 4) + (W - 1.4) / 8 - 0.2, 0.3, -D / 4), box((W - 1.4) / 4 - 0.1, 0.25, 0.5, mat(0x7a5a3a, { roughness: 0.9 }), -W / 2 + 0.9 + i * ((W - 1.4) / 4) + (W - 1.4) / 8 - 0.2, 0.3, D / 5 - 0.4));
      door(g, D, 0.9, 1.9); const s = sign('Greenhouse', 1.6); s.position.set(0, Hg + 0.05, D / 2 - 0.08); g.add(s);
      break;
    }
    case 'fold': {                                         // the fold: stone to the sill, cedar slats over it, a planted roof
      body(g, W, D, H, { band: false, piers: false });
      g.add(box(W - 0.26, 0.9, D - 0.26, mat(0xb9b4a8, { roughness: 0.9 }), 0, 0.18, 0), box(W - 0.1, 0.12, D - 0.1, mat(0x4f8a3a, { roughness: 0.95 }), 0, H + 0.14, 0));
      for (let i = 0; i < Math.round((W - 0.6) / 0.25); i++) { const x = -W / 2 + 0.4 + i * 0.25; if (Math.abs(x) > 0.7) g.add(box(0.1, H - 1.2, 0.05, CEDAR(), x, 1.1, D / 2 - 0.12)); }
      door(g, D, 1.2, 1.8, 'cedar'); const s = sign('Fold', 1.0); s.position.set(0, H - 0.28, D / 2 - 0.08); g.add(s);
      break;
    }
    case 'duckhouse': {                                    // a little white duck house on a deck, a ramp down to the water side
      body(g, W, D, H, { band: false });
      door(g, D, 0.7, 1.2, 'cedar'); const ramp = box(0.6, 0.04, 1.1, CEDAR(), 0, 0, 0); ramp.rotation.x = 0.2; ramp.position.set(W / 2 - 0.5, 0.14, D / 2 + 0.4); g.add(ramp);
      const s = sign('Ducks', 0.9); s.position.set(0, H - 0.26, D / 2 - 0.08); g.add(s);
      break;
    }
    default: {                                             // the Pallas hangar: an arched alloy roof over white walls, a wide launch door, a glass side office
      const Hw = 2.6;
      g.add(box(W - 0.2, 0.18, D - 0.2, PLINTH(), 0, 0, 0), box(W - 0.3, Hw, D - 0.3, CLAD(), 0, 0.18, 0));
      const arch = new THREE.Mesh(new THREE.CylinderGeometry((W - 0.1) / 2, (W - 0.1) / 2, D + 0.1, 28, 1, false, 0, Math.PI), texOr('home_alloy_panel', 0xeef1f3, 2, { roughness: 0.35, metalness: 0.25 }));
      arch.rotation.set(Math.PI / 2, 0, Math.PI / 2); arch.scale.set(1, 1, 0.42); arch.position.set(0, Hw + 0.18, 0); arch.castShadow = true; g.add(arch);
      const z = D / 2 - 0.12, dw = W * 0.5, dh = 2.4, dx = -W * 0.14;
      g.add(box(dw, dh, 0.08, DARK(), dx, 0.18, z)); for (let i = 1; i < 8; i++) g.add(box(dw, 0.02, 0.02, mat(0x12161a), dx, 0.18 + i * 0.3, z + 0.05, false));
      g.add(box(dw + 0.16, 0.08, 0.1, TEAL(), dx, 0.18 + dh, z, false), box(0.08, dh, 0.1, TEAL(), dx - dw / 2 - 0.04, 0.18, z, false), box(0.08, dh, 0.1, TEAL(), dx + dw / 2 + 0.04, 0.18, z, false));
      for (let i = 0; i < Math.round(dw / 0.4); i++) g.add(box(0.2, 0.012, 0.5, lit(i % 2 ? 0x22262a : 0xffc23a, i % 2 ? 0 : 0.4), dx - dw / 2 + 0.2 + i * 0.4, 0.005, D / 2 + 0.15, false));
      g.add(box(W * 0.24, 1.1, 0.06, glass(0.6, 0x9fd0e0), W * 0.3, 1.1, z, false), box(0.9, 1.9, 0.06, mat(0x2f3a44, { roughness: 0.3 }), W / 2 - 3.0 + 2.5, 0.18, z + 0.01));
      const s = sign('Pallas', 1.5); s.position.set(W * 0.3, 2.45, z + 0.03); g.add(s);
      g.add(cyl(0.05, 0.05, 1.6, ALLOY(), W / 2 - 0.5, Hw + 0.9, -D / 4, 8), ball(0.09, lit(0xff5a3a, 1.6), W / 2 - 0.5, Hw + 2.55, -D / 4));   // a beacon mast
    }
  }
}

export const ESTATE_KINDS = new Set(['transit_pad', 'yard_canopy', 'solar_array', 'weather_masts', 'flower_border', 'orchard_tree', 'estate_hedge', 'estate_rail']);
const BLOOM = [0xf2a7c3, 0xffffff, 0xf6d55c, 0xc9a7f2, 0xff8a70];
export function estateProp(kind, o = {}) {
  if (!ESTATE_KINDS.has(kind)) return null;
  const g = new THREE.Group(), w = o.w || 1, d = o.d || 1, cx = (w - 1) / 2, cz = (d - 1) / 2;
  switch (kind) {
    case 'transit_pad': {                                  // a dark disc in a ring of light, four low pylons, chevrons pointing in
      g.add(cyl(0.95, 0.95, 0.05, mat(0x2b3238, { roughness: 0.4, metalness: 0.3 }), cx, 0, cz, 40));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.9, 48), TEAL()); ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.056, cz); g.add(ring);
      const core = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), lit(0x9ff4ea, 0.9)); core.rotation.x = -Math.PI / 2; core.position.set(cx, 0.057, cz); g.add(core);
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = cx + Math.cos(a) * 1.05, z = cz + Math.sin(a) * 1.05; g.add(cyl(0.07, 0.09, 0.7, ALLOY(), x, 0, z, 10), cyl(0.075, 0.075, 0.12, TEAL(), x, 0.7, z, 10)); }
      const pl = new THREE.PointLight(0x6ff0e0, 1.2, 4, 1.6); pl.position.set(cx, 0.8, cz); g.add(pl);
      break;
    }
    case 'yard_canopy': {                                  // the machine yard: a glass roof on slim alloy posts, a cedar screen behind, strip lights
      const Hc = 3.0;
      for (const x of [-0.4, cx, w - 0.6]) for (const z of [-0.35, d - 0.6]) g.add(box(0.12, Hc, 0.12, ALLOY(), x, 0, z));
      g.add(box(w + 0.3, 0.06, d + 0.2, glass(0.22), cx, Hc, cz, false), box(w + 0.3, 0.1, 0.12, ALLOY(), cx, Hc - 0.05, -0.4), box(w + 0.3, 0.1, 0.12, ALLOY(), cx, Hc - 0.05, d - 0.55));
      for (let i = 0; i <= w; i += 2) g.add(box(0.06, 0.08, d + 0.1, ALLOY(), -0.5 + i, Hc - 0.04, cz, false));
      for (let i = 0; i < Math.round(w / 0.3); i++) g.add(box(0.08, 1.5, 0.05, CEDAR(), -0.45 + i * 0.3, 0.05, -0.44));
      g.add(box(w, 0.05, 0.08, ALLOY(), cx, 1.55, -0.44), box(w - 0.6, 0.03, 0.05, WARM(), cx, Hc - 0.12, cz, false), box(w + 0.1, 0.03, 0.05, TEAL(), cx, Hc - 0.02, d - 0.5, false));
      const s = sign('Machine yard', 2.2); s.position.set(cx, Hc - 0.35, d - 0.5); g.add(s);
      break;
    }
    case 'solar_array': {                                  // a row of tilted panels on a frame at the back of the solar yard, an inverter cabinet
      for (let i = 0; i < w - 1; i++) { const p = box(0.92, 0.05, 1.3, PANEL(), i, 0, 0); p.rotation.x = -0.6; p.position.set(i, 1.05, -0.05); g.add(p); g.add(box(0.05, 1.3, 0.05, ALLOY(), i, 0, -0.3), box(0.05, 0.55, 0.05, ALLOY(), i, 0, 0.3)); }
      g.add(box(0.7, 1.4, 0.5, mat(0xf2f3f1, { roughness: 0.3 }), w - 1, 0, 0), box(0.3, 0.2, 0.02, lit(0x7ff0a0, 1.5), w - 1, 0.95, 0.26, false), box(w - 0.4, 0.03, 0.04, TEAL(), cx, 0.03, 0.42, false));
      break;
    }
    case 'weather_masts': {                                // in place of the domes: a slim mast at each corner of the field, a lit head, a ring of teal at the foot
      const Hm = 3.3, x0 = -1.1, x1 = w - 1 + 1.1, z0 = -1.1, z1 = d - 1 + 1.1;
      for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) g.add(cyl(0.04, 0.07, Hm, ALLOY(), x, 0, z, 10), cyl(0.15, 0.19, 0.1, PLINTH(), x, 0, z, 12), cyl(0.2, 0.2, 0.02, TEAL(), x, 0.1, z, 16), cyl(0.07, 0.07, 0.16, TEAL(), x, Hm - 0.45, z, 10), ball(0.09, lit(0xf2fbff, 1.6), x, Hm + 0.07, z), box(0.5, 0.02, 0.02, ALLOY(), x, Hm - 0.2, z), box(0.02, 0.02, 0.5, ALLOY(), x, Hm - 0.2, z));
      break;
    }
    case 'flower_border': {                                // a low stone kerb with a planted strip: textured foliage and rows of small blossoms
      const L = w - 0.1; g.add(box(L, 0.12, 0.7, mat(0xcfd3d6, { roughness: 0.7 }), cx, 0, 0), box(L - 0.1, 0.12, 0.56, LEAF(), cx, 0.1, 0));
      const r = rnd(w * 131 + Math.round((o.x || 0) * 17 + (o.y || 0) * 29)), n = Math.round(w * 14), geo = new THREE.SphereGeometry(0.05, 7, 5), m4 = new THREE.Matrix4();
      for (let i = 0; i < Math.max(2, Math.round(w * 1.4)); i++) {
        const bx = -0.35 + ((i + 0.5) / Math.max(2, Math.round(w * 1.4))) * (L - 0.2);
        g.add(ball(0.18 + r() * 0.06, i % 2 ? LEAF() : LEAF2(), bx, 0.22, (r() - 0.5) * 0.18, 1.3, 0.65, 1.1));
      }
      for (let c = 0; c < BLOOM.length; c++) { const im = new THREE.InstancedMesh(geo, mat(BLOOM[c], { roughness: 0.7 }), Math.ceil(n / BLOOM.length)); for (let i = 0; i < im.count; i++) { const s = 0.7 + r() * 0.6; m4.makeScale(s, s, s); m4.setPosition(-0.45 + r() * L, 0.25 + r() * 0.06, -0.22 + r() * 0.44); im.setMatrixAt(i, m4); } g.add(im); }
      break;
    }
    case 'orchard_tree': {                                 // a young blossom tree: a slim trunk, a round crown, blossom at its edge, a mulch ring
      const s = o.scale || 1, r = rnd(Math.round((o.x || 0) * 31 + (o.y || 0) * 57));
      g.add(cyl(0.34, 0.34, 0.03, mat(0x6b4a36, { roughness: 1 }), 0, 0, 0, 16), cyl(0.07 * s, 0.1 * s, 1.3 * s, mat(0x7a5a40, { roughness: 0.9 }), 0, 0, 0, 8));
      g.add(ball(0.5 * s, LEAF2(), 0, 1.6 * s, 0, 1, 0.9, 1), ball(0.34 * s, LEAF(), 0.22 * s, 1.42 * s, 0.14 * s), ball(0.33 * s, LEAF(), -0.22 * s, 1.46 * s, -0.1 * s));
      for (let i = 0; i < 12; i++) { const a = r() * 6.28, e = r() * 1.2 - 0.2; g.add(ball(0.05 * s, mat(i % 3 ? 0xf7c9d8 : 0xffffff, { roughness: 0.7 }), Math.cos(a) * Math.cos(e) * 0.5 * s, 1.6 * s + Math.sin(e) * 0.44 * s, Math.sin(a) * Math.cos(e) * 0.5 * s)); }
      break;
    }
    case 'estate_rail': {                                  // the pasture's fence: two alloy rails on white posts, one tile of it
      g.add(box(1.0, 0.05, 0.05, ALLOY(), 0, 0.5, 0), box(1.0, 0.05, 0.05, ALLOY(), 0, 0.9, 0), box(0.09, 1.05, 0.09, mat(0xf2f3f1, { roughness: 0.3 }), -0.5, 0, 0), box(0.11, 0.04, 0.11, TEAL(), -0.5, 1.05, 0, false));
      break;
    }
    case 'estate_hedge': {                                 // a lush sculpted garden hedge with textured foliage clusters over a rounded mulch mound
      const r = rnd(Math.round((o.x || 0) * 13 + (o.y || 0) * 71)), h = 0.72 + r() * 0.14, m1 = r() < 0.5 ? HEDGE() : HEDGE2(), m2 = r() < 0.5 ? LEAF() : LEAF2();
      g.add(cyl(0.46, 0.52, 0.09, mat(0x5b4a3c, { roughness: 0.96 }), 0, 0, 0, 10));
      g.add(box(0.88, h * 0.72, 0.74, m1, 0, 0.07, 0));
      // Organic overlapping bush crowns so adjacent tiles blend into a natural hedge instead of flat green bricks
      g.add(
        ball(0.46, m1, -0.22 + (r() - 0.5) * 0.1, h * 0.78, (r() - 0.5) * 0.12, 1.05, 0.82, 0.95),
        ball(0.48, m2, 0.2 + (r() - 0.5) * 0.1, h * 0.84, (r() - 0.5) * 0.12, 1.08, 0.88, 0.96),
        ball(0.36, m2, (r() - 0.5) * 0.18, h * 0.96, (r() - 0.5) * 0.14, 1.15, 0.72, 0.92),
        ball(0.32, m1, (r() - 0.5) * 0.3, h * 0.52, 0.26, 1.0, 0.8, 0.75),
        ball(0.32, m1, (r() - 0.5) * 0.3, h * 0.52, -0.26, 1.0, 0.8, 0.75)
      );
      if (r() < 0.4) {
        for (let i = 0; i < 3; i++) g.add(ball(0.045, mat(i % 2 ? 0xffffff : 0xf7c9d8, { roughness: 0.7 }), (r() - 0.5) * 0.7, h * 0.85 + r() * 0.2, (r() - 0.5) * 0.55));
      }
      break;
    }
  }
  return g;
}
