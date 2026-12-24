// Sato's Harvest: South Willowfall · Eden Commons (the South End-Cap Commons) 3D landmarks and props.
// Matches the visual language of estate.js and world.js: white alloy cladding, warm cedar timber,
// translucent sky-tinted glass, teal accent light strips, warm lanterns, and lush botanicals.
// Like estate.js and commons.js, each piece's origin is the middle of its first tile (footprint centre
// is at cx = (w - 1) / 2, cz = (d - 1) / 2) and its front faces +z (south, towards the camera).
import * as THREE from 'three';
import { has, tex } from './art.js';

const M = new Map();
const mat = (c, o = {}) => {
  const k = c + JSON.stringify(o);
  if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.58, metalness: 0.12, ...o }));
  return M.get(k);
};
const lit = (c, i = 1.3) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
const glass = (op = 0.34, c = 0xcfeaf4) => mat(c, { transparent: true, opacity: op, roughness: 0.06, metalness: 0.12, depthWrite: false });
const texOr = (slot, c, rep, o = {}) => {
  if (!has('textures/' + slot)) return mat(c, o);
  const k = slot + rep + JSON.stringify(o);
  if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ map: tex(slot, { repeat: rep }), roughness: 0.6, metalness: 0.1, ...o }));
  return M.get(k);
};

const CLAD = () => texOr('home_alloy_panel', 0xeef1f3, 0.5, { roughness: 0.4 });
const CEDAR = () => texOr('home_cedar_cladding', 0xa86f42, 1, { roughness: 0.78 });
const WOOD_DARK = () => mat(0x6b472b, { roughness: 0.85 });
const ALLOY = () => mat(0xe0e5e9, { roughness: 0.35, metalness: 0.24 });
const SLATE = () => mat(0x363e47, { roughness: 0.6, metalness: 0.25 });
const STONE = () => mat(0xd3cfc6, { roughness: 0.82, metalness: 0.04 });
const STONE_DARK = () => texOr('south_memorial_stone', 0x5b6068, 1, { roughness: 0.72, metalness: 0.1 });
const TERRACE_STONE = () => texOr('south_coffee_terrace', 0xc9beae, 1, { roughness: 0.85, metalness: 0.04 });
const BRASS = () => mat(0xcfa652, { roughness: 0.32, metalness: 0.68 });
const TEAL = () => lit(0x3fd6c6, 1.4);
const WARM = () => lit(0xffd996, 1.3);
const GOLD_LIT = () => lit(0xf6cf74, 1.25);
const SOIL = () => mat(0x4b3828, { roughness: 0.96, metalness: 0 });
const LEAF_DEEP = () => mat(0x2f6b36, { roughness: 0.88, metalness: 0 });
const LEAF_MID = () => mat(0x4c8e44, { roughness: 0.88, metalness: 0 });
const LEAF_BRIGHT = () => mat(0x6faa52, { roughness: 0.88, metalness: 0 });

function box(w, h, d, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y + h / 2, z);
  o.castShadow = shadow && !m.transparent;
  o.receiveShadow = !m.transparent;
  return o;
}
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 16) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m);
  o.position.set(x, y + h / 2, z);
  o.castShadow = !m.transparent;
  o.receiveShadow = !m.transparent;
  return o;
}
function ball(r, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = !m.transparent;
  o.receiveShadow = !m.transparent;
  return o;
}

const SIGNS = new Map();
function plaque(text, w = 2.0, { bg = '#1b2228', fg = '#f2fbff', bar = '#3fd6c6', sub = '' } = {}) {
  if (typeof document === 'undefined') return box(w, w * 0.22, 0.05, SLATE());
  const key = text + '|' + sub + '|' + bg + '|' + bar;
  if (!SIGNS.has(key)) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 112;
    const x = c.getContext('2d');
    x.fillStyle = bg;
    x.fillRect(0, 0, 512, 112);
    x.fillStyle = bar;
    x.fillRect(0, 102, 512, 10);
    x.fillStyle = fg;
    x.font = sub ? '700 44px "Chakra Petch", "Segoe UI", sans-serif' : '700 54px "Chakra Petch", "Segoe UI", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text.toUpperCase(), 256, sub ? 42 : 54, 484);
    if (sub) {
      x.fillStyle = bar;
      x.font = '600 24px "Chakra Petch", "Segoe UI", sans-serif';
      x.fillText(sub.toUpperCase(), 256, 82, 484);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    SIGNS.set(key, new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.45 }));
  }
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.218, 0.05), [SLATE(), SLATE(), SLATE(), SLATE(), SIGNS.get(key), SLATE()]);
  o.castShadow = false;
  return o;
}

function addCoffeeBeds(g, cx, cz, w, d, withCanopy) {
  const L = w - 0.35;
  const rows = Math.max(2, Math.floor(d / 1.45));
  const zSpan = d - 0.5;
  for (let r = 0; r < rows; r++) {
    const t = rows === 1 ? 0.5 : r / (rows - 1);
    const z = cz - zSpan / 2 + t * zSpan;
    const h = 0.28 + (rows - 1 - r) * 0.22; // stepped higher toward the north
    g.add(
      box(L, h, 1.05, TERRACE_STONE(), cx, 0, z),
      box(L - 0.14, 0.08, 0.9, SOIL(), cx, h, z)
    );
    const bushes = Math.max(3, Math.round(L * 1.15));
    for (let i = 0; i < bushes; i++) {
      const bx = cx - L / 2 + 0.45 + (i / Math.max(1, bushes - 1)) * (L - 0.9);
      const by = h + 0.36;
      g.add(
        ball(0.36, i % 2 ? LEAF_DEEP() : LEAF_MID(), bx, by, z, 1.15, 0.85, 0.95),
        ball(0.24, LEAF_MID(), bx + 0.12, by + 0.2, z + 0.06, 1.0, 0.85, 0.9)
      );
      // Coffee cherries (deep red and warm gold-red)
      for (let c = 0; c < 3; c++) {
        const a = (i * 2.1 + r * 1.3 + c * 2.1);
        g.add(ball(0.055, mat(c === 2 ? 0xe07b34 : 0xc82a34, { roughness: 0.45 }), bx + Math.cos(a) * 0.26, by + 0.06 + (c % 2) * 0.14, z + Math.sin(a) * 0.24));
      }
    }
  }
  if (withCanopy) {
    // Slim white-alloy shade frame with cedar slats over the back terrace + harvest basket
    const Hc = 2.55;
    for (const sx of [-1, 1]) {
      g.add(
        cyl(0.05, 0.06, Hc, ALLOY(), cx + sx * (L / 2 - 0.1), 0, cz - d / 2 + 0.25, 8),
        cyl(0.05, 0.06, Hc, ALLOY(), cx + sx * (L / 2 - 0.1), 0, cz + d / 2 - 0.25, 8)
      );
    }
    g.add(
      box(L, 0.07, 0.08, ALLOY(), cx, Hc, cz - d / 2 + 0.25),
      box(L, 0.07, 0.08, ALLOY(), cx, Hc, cz + d / 2 - 0.25)
    );
    const slats = Math.max(4, Math.round(L * 1.4));
    for (let i = 0; i < slats; i++) {
      const sx = cx - L / 2 + 0.2 + (i / (slats - 1)) * (L - 0.4);
      g.add(box(0.08, 0.05, d - 0.4, CEDAR(), sx, Hc + 0.04, cz));
    }
    // Harvest basket on the south-east corner
    g.add(
      cyl(0.24, 0.18, 0.3, mat(0xb8864c, { roughness: 0.9 }), cx + L / 2 - 0.45, 0, cz + d / 2 - 0.1, 12),
      ball(0.16, mat(0xb82830, { roughness: 0.5 }), cx + L / 2 - 0.45, 0.3, cz + d / 2 - 0.1, 1.1, 0.5, 1.1)
    );
  }
}

function addVineyard(g, cx, cz, w, d, withPergola) {
  const L = w - 0.35;
  const rows = Math.max(2, Math.floor(d / 1.5));
  const zSpan = d - 0.8;
  const grapeM = mat(0x52266e, { roughness: 0.38, metalness: 0.08 });
  const grapeM2 = mat(0x6b328c, { roughness: 0.42 });

  for (let r = 0; r < rows; r++) {
    const t = rows === 1 ? 0.5 : r / (rows - 1);
    const z = cz - zSpan / 2 + t * zSpan;
    g.add(box(L, 0.16, 0.58, SOIL(), cx, 0, z));
    const posts = Math.max(3, Math.round(L / 1.6) + 1);
    for (let i = 0; i < posts; i++) {
      const px = cx - L / 2 + 0.15 + (i / (posts - 1)) * (L - 0.3);
      g.add(box(0.09, 1.65, 0.09, WOOD_DARK(), px, 0, z));
    }
    g.add(
      box(L - 0.2, 0.04, 0.04, ALLOY(), cx, 0.9, z),
      box(L - 0.2, 0.04, 0.04, ALLOY(), cx, 1.5, z)
    );
    const vines = Math.max(4, Math.round(L * 1.4));
    for (let i = 0; i < vines; i++) {
      const vx = cx - L / 2 + 0.35 + (i / Math.max(1, vines - 1)) * (L - 0.7);
      g.add(
        ball(0.32, i % 2 ? LEAF_MID() : LEAF_BRIGHT(), vx, 1.25, z, 1.1, 0.8, 0.65),
        ball(0.24, LEAF_DEEP(), vx + 0.1, 1.55, z + 0.05, 1.0, 0.7, 0.6)
      );
      // Hanging noble grape clusters
      for (const dy of [0, -0.09]) {
        g.add(ball(0.085, i % 2 ? grapeM : grapeM2, vx + (dy ? 0.03 : -0.04), 1.02 + dy, z + 0.22, 0.8, 1.25, 0.8));
      }
    }
  }

  if (withPergola) {
    const Hp = 2.65;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * (L / 2), pz = cz + sz * (d / 2 - 0.2);
        g.add(
          box(0.28, 0.32, 0.28, STONE(), px, 0, pz),
          box(0.14, Hp - 0.32, 0.14, CEDAR(), px, 0.32, pz)
        );
      }
    }
    g.add(
      box(L + 0.3, 0.12, 0.14, CEDAR(), cx, Hp, cz - d / 2 + 0.2),
      box(L + 0.3, 0.12, 0.14, CEDAR(), cx, Hp, cz + d / 2 - 0.2)
    );
    const rafters = Math.max(5, Math.round(L * 1.4));
    for (let i = 0; i < rafters; i++) {
      const rx = cx - L / 2 + (i / (rafters - 1)) * L;
      g.add(box(0.08, 0.09, d, CEDAR(), rx, Hp + 0.1, cz));
      if (i % 2 === 0) {
        g.add(ball(0.38, LEAF_MID(), rx, Hp + 0.24, cz + ((i % 4) - 1.5) * 0.35, 1.3, 0.45, 1.4));
      }
    }
    // Warm string lights along the front eave + oak tasting cask
    for (let i = 0; i < 6; i++) {
      const lx = cx - L / 2 + 0.4 + (i / 5) * (L - 0.8);
      g.add(ball(0.065, WARM(), lx, Hp - 0.06, cz + d / 2 - 0.14));
    }
    g.add(
      cyl(0.28, 0.26, 0.62, WOOD_DARK(), cx - L / 2 + 0.45, 0, cz + d / 2 - 0.15, 14),
      cyl(0.29, 0.29, 0.04, SLATE(), cx - L / 2 + 0.45, 0.16, cz + d / 2 - 0.15, 14),
      cyl(0.29, 0.29, 0.04, SLATE(), cx - L / 2 + 0.45, 0.46, cz + d / 2 - 0.15, 14)
    );
  }
}

export const SOUTH_KINDS = new Set([
  'coffee_terrace',
  'coffee_row',
  'vineyard_pergola',
  'vineyard_row',
  'seed_vault',
  'gov_pavilion',
  'arboretum_dome',
  'deer_pair',
  'concert_hall',
  'hall_of_names',
  'hover_gate',
  'south_viewport',
]);

export function southProp(kind, o = {}) {
  if (!SOUTH_KINDS.has(kind)) return null;
  const g = new THREE.Group();
  const w = o.w || 1, d = o.d || 1;
  const cx = (w - 1) / 2, cz = (d - 1) / 2;

  switch (kind) {
    case 'coffee_terrace':
      addCoffeeBeds(g, cx, cz, w, d, true);
      break;

    case 'coffee_row':
      addCoffeeBeds(g, cx, cz, w, d, false);
      break;

    case 'vineyard_pergola':
      addVineyard(g, cx, cz, w, d, true);
      break;

    case 'vineyard_row':
      addVineyard(g, cx, cz, w, d, false);
      break;

    case 'seed_vault': {
      // White-alloy & glass living botanical archive with glowing specimen racks inside
      const W = w - 0.3, D = d - 0.3, H = 2.9;
      g.add(
        box(W + 0.3, 0.24, D + 0.3, SLATE(), cx, 0, cz),
        box(W, H, D - 0.5, CLAD(), cx, 0.24, cz - 0.22),
        // Curved alloy barrel roof
        (() => {
          const r = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, W + 0.2, 24, 1, false, 0, Math.PI), CLAD());
          r.rotation.z = Math.PI / 2;
          r.scale.set(1, 1, 0.46);
          r.position.set(cx, H + 0.24, cz - 0.1);
          r.castShadow = true;
          return r;
        })(),
        // Teal glowing ridge bar
        box(W + 0.1, 0.08, 0.12, TEAL(), cx, H + 0.24 + D * 0.23, cz - 0.1, false)
      );
      // Conservatory glass bay on the south face
      const fz = cz + D / 2 - 0.05;
      g.add(
        box(W - 0.4, H - 0.3, 0.12, glass(0.38, 0xbfeaf0), cx, 0.35, fz, false),
        box(W - 0.2, 0.1, 0.2, ALLOY(), cx, H + 0.14, fz),
        box(W - 0.2, 0.05, 0.06, TEAL(), cx, H + 0.08, fz + 0.1, false)
      );
      // Vertical mullions & cedar side piers
      for (const sx of [-1, 1]) {
        g.add(box(0.45, H, 0.45, CEDAR(), cx + sx * (W / 2 - 0.22), 0.24, fz - 0.15));
      }
      // Illuminated seed racks visible through the front glass
      const pods = [0x7fe8a8, 0xffd36a, 0x7fe0f0, 0xc8a4f4];
      for (let i = -2; i <= 2; i++) {
        const rx = cx + i * 0.72;
        g.add(box(0.32, 1.75, 0.25, SLATE(), rx, 0.35, fz - 0.45));
        for (let r = 0; r < 3; r++) {
          g.add(cyl(0.08, 0.08, 0.24, lit(pods[(i + r + 4) % 4], 1.15), rx, 0.55 + r * 0.5, fz - 0.32, 8));
        }
      }
      // Entrance step & circular vault emblem
      g.add(
        box(1.9, 0.12, 0.65, STONE(), cx, 0, fz + 0.35),
        box(1.15, 2.0, 0.1, SLATE(), cx, 0.24, fz + 0.02),
        (() => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), TEAL());
          ring.position.set(cx, 1.35, fz + 0.09);
          return ring;
        })()
      );
      const s = plaque('Seed Vault', 2.2, { sub: 'Eden Living Archive' });
      s.position.set(cx, H + 0.52, fz + 0.06);
      g.add(s);
      break;
    }

    case 'gov_pavilion': {
      // Open-air Governor's Garden pavilion: white stone deck, four slender columns, cedar screen, warm lantern
      const W = w - 0.2, D = d - 0.2, H = 2.85;
      g.add(
        box(W + 0.25, 0.22, D + 0.25, STONE(), cx, 0, cz),
        box(W + 0.45, 0.14, D + 0.45, CLAD(), cx, H, cz),
        box(W + 0.35, 0.05, 0.06, TEAL(), cx, H - 0.04, cz + D / 2 + 0.2, false)
      );
      // Four corner columns (white alloy wrapped with cedar base)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = cx + sx * (W / 2 - 0.28), pz = cz + sz * (D / 2 - 0.28);
          g.add(
            box(0.24, 0.8, 0.24, CEDAR(), px, 0.22, pz),
            cyl(0.09, 0.1, H - 1.0, ALLOY(), px, 1.02, pz, 12)
          );
        }
      }
      // Slatted cedar sun-screen along the north edge
      const slats = Math.max(8, Math.round(W * 2.4));
      for (let i = 0; i < slats; i++) {
        const sx = cx - (W / 2 - 0.55) + (i / (slats - 1)) * (W - 1.1);
        g.add(box(0.06, H - 0.45, 0.06, CEDAR(), sx, 0.3, cz - D / 2 + 0.28));
      }
      // Centre hanging warm lantern and two low benches inside
      g.add(
        cyl(0.02, 0.02, 0.45, SLATE(), cx, H - 0.45, cz, 6),
        ball(0.18, WARM(), cx, H - 0.56, cz, 1, 1.2, 1),
        box(1.9, 0.1, 0.48, CEDAR(), cx - 1.1, 0.56, cz + 0.15),
        box(1.9, 0.1, 0.48, CEDAR(), cx + 1.1, 0.56, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx - 1.8, 0.22, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx - 0.4, 0.22, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx + 0.4, 0.22, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx + 1.8, 0.22, cz + 0.15)
      );
      break;
    }

    case 'arboretum_dome': {
      // Grand Arboretum: octagonal glass dome housing the ancient Founding Tree & southern threshold bench
      const R = Math.min(w, d) * 0.48;
      const baseH = 0.35;
      // Octagonal stone plinth & low planter ring
      g.add(
        cyl(R + 0.25, R + 0.38, baseH, STONE(), cx, 0, cz, 16),
        cyl(R - 0.1, R - 0.1, 0.1, SOIL(), cx, baseH, cz, 16),
        cyl(R + 0.26, R + 0.26, 0.05, TEAL(), cx, baseH - 0.04, cz, 24)
      );
      // Translucent glass dome hemisphere
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(R, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
        glass(0.24, 0xd4f2f8)
      );
      dome.position.set(cx, baseH, cz);
      dome.scale.set(1, 1.12, 1);
      g.add(dome);
      // Graceful white-alloy meridian ribs and equatorial ring
      for (let i = 0; i < 8; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 6, 28, Math.PI), ALLOY());
        rib.position.set(cx, baseH, cz);
        rib.rotation.y = (i * Math.PI) / 8;
        rib.scale.set(1, 1.12, 1);
        g.add(rib);
      }
      const eq = new THREE.Mesh(new THREE.TorusGeometry(R * 0.72, 0.05, 6, 32), ALLOY());
      eq.rotation.x = Math.PI / 2;
      eq.position.set(cx, baseH + R * 0.78, cz);
      g.add(eq);
      const oculus = new THREE.Mesh(new THREE.TorusGeometry(R * 0.24, 0.055, 8, 24), TEAL());
      oculus.rotation.x = Math.PI / 2;
      oculus.position.set(cx, baseH + R * 1.1, cz);
      g.add(oculus);

      // The Founding Tree inside the dome — gnarled ancient trunk, spreading boughs, lush multi-tiered canopy
      const bark = mat(0x5e4028, { roughness: 0.94, metalness: 0 });
      const blossom = mat(0xf6d4df, { roughness: 0.8 });
      g.add(
        cyl(0.28, 0.48, 2.0, bark, cx, baseH + 0.05, cz, 10),
        // Spreading main branches
        (() => { const b = cyl(0.1, 0.16, 1.3, bark, cx - 0.5, baseH + 1.4, cz - 0.2, 7); b.rotation.z = 0.65; return b; })(),
        (() => { const b = cyl(0.1, 0.16, 1.3, bark, cx + 0.5, baseH + 1.4, cz + 0.15, 7); b.rotation.z = -0.62; return b; })(),
        // Lush multi-tiered crown
        ball(1.25, LEAF_DEEP(), cx, baseH + 2.45, cz, 1.15, 0.78, 1.12),
        ball(0.92, LEAF_MID(), cx - 0.72, baseH + 2.15, cz - 0.3, 1.05, 0.82, 1.0),
        ball(0.95, LEAF_MID(), cx + 0.74, baseH + 2.2, cz + 0.25, 1.05, 0.8, 1.0),
        ball(0.76, LEAF_BRIGHT(), cx + 0.1, baseH + 2.95, cz - 0.15, 1.1, 0.72, 1.05),
        // Subtle blossoms & warm uplights around the roots
        ball(0.28, blossom, cx - 0.8, baseH + 2.55, cz + 0.35, 1.1, 0.7, 1.0),
        ball(0.26, blossom, cx + 0.75, baseH + 2.65, cz - 0.35, 1.1, 0.7, 1.0)
      );
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        g.add(ball(0.08, WARM(), cx + Math.cos(a) * 0.9, baseH + 0.15, cz + Math.sin(a) * 0.9));
      }

      // Southern entrance arch & welcoming Founding Bench
      const fz = cz + R + 0.05;
      g.add(
        box(0.22, 2.35, 0.3, ALLOY(), cx - 1.1, baseH, fz - 0.2),
        box(0.22, 2.35, 0.3, ALLOY(), cx + 1.1, baseH, fz - 0.2),
        box(2.5, 0.22, 0.38, CLAD(), cx, baseH + 2.25, fz - 0.2),
        box(2.3, 0.05, 0.06, TEAL(), cx, baseH + 2.22, fz + 0.02, false),
        // Bench at the threshold
        box(1.9, 0.09, 0.46, CEDAR(), cx, baseH + 0.44, fz - 0.05),
        box(1.9, 0.38, 0.07, CEDAR(), cx, baseH + 0.52, fz - 0.25),
        box(0.09, 0.44, 0.4, SLATE(), cx - 0.8, baseH, fz - 0.05),
        box(0.09, 0.44, 0.4, SLATE(), cx + 0.8, baseH, fz - 0.05)
      );
      const s = plaque('Grand Arboretum', 2.2, { sub: 'The Founding Tree' });
      s.position.set(cx, baseH + 2.62, fz - 0.04);
      g.add(s);
      break;
    }

    case 'deer_pair': {
      // Stylized graceful doe & spotted fawn standing quietly at the forest edge
      const doeCoat = mat(0xa8764c, { roughness: 0.86, metalness: 0 });
      const fawnCoat = mat(0xb88456, { roughness: 0.86, metalness: 0 });
      const cream = mat(0xefe5d2, { roughness: 0.9, metalness: 0 });
      const dark = mat(0x28211b, { roughness: 0.7 });

      const buildDeer = (sc, coat, spots, ox, oz, rotY) => {
        const dg = new THREE.Group();
        dg.position.set(ox, 0, oz);
        dg.rotation.y = rotY;
        // Slender legs
        for (const [lx, lz] of [[-0.14, -0.34], [0.14, -0.34], [-0.14, 0.32], [0.14, 0.32]]) {
          dg.add(
            cyl(0.032 * sc, 0.024 * sc, 0.68 * sc, coat, lx * sc, 0.04 * sc, lz * sc, 7),
            cyl(0.026 * sc, 0.028 * sc, 0.05 * sc, dark, lx * sc, 0, lz * sc, 7)
          );
        }
        // Body, pale belly, white tail
        dg.add(
          ball(0.28 * sc, coat, 0, 0.76 * sc, 0, 0.85, 0.92, 1.75),
          ball(0.2 * sc, cream, 0, 0.66 * sc, 0.02 * sc, 0.75, 0.65, 1.45),
          ball(0.075 * sc, cream, 0, 0.84 * sc, -0.48 * sc, 0.8, 1.2, 0.9)
        );
        // Arched neck & gentle head
        const neck = cyl(0.075 * sc, 0.11 * sc, 0.52 * sc, coat, 0, 0.95 * sc, 0.36 * sc, 9);
        neck.rotation.x = 0.28;
        dg.add(neck);
        dg.add(
          ball(0.13 * sc, coat, 0, 1.38 * sc, 0.48 * sc, 0.85, 0.85, 1.25),
          ball(0.055 * sc, dark, 0, 1.34 * sc, 0.65 * sc, 0.9, 0.75, 0.8)
        );
        // Alert ears
        for (const sx of [-1, 1]) {
          const ear = ball(0.055 * sc, coat, sx * 0.11 * sc, 1.52 * sc, 0.42 * sc, 0.55, 1.45, 0.45);
          ear.rotation.z = sx * -0.45;
          dg.add(ear);
        }
        if (spots) {
          for (const [sx, sy, sz] of [[-0.14, 0.92, -0.15], [0.14, 0.94, -0.05], [-0.12, 0.94, 0.1], [0.12, 0.9, -0.24], [0, 0.98, 0.02]]) {
            dg.add(ball(0.032 * sc, cream, sx * sc, sy * sc, sz * sc));
          }
        }
        g.add(dg);
      };

      // Soft mossy clearing beneath them
      g.add(cyl(1.05, 1.15, 0.04, mat(0x568a46, { roughness: 0.95 }), cx, 0, cz, 18));
      buildDeer(1.05, doeCoat, false, cx - 0.25, cz - 0.1, 0.55);
      buildDeer(0.68, fawnCoat, true, cx + 0.42, cz + 0.28, -0.35);
      break;
    }

    case 'concert_hall': {
      // Sweeping acoustic shell roof in white alloy, warm cedar ribs, tall glowing glass foyer, marquee
      const W = w - 0.3, D = d - 0.3, H = 3.8;
      // Stepped stone ceremonial base
      g.add(
        box(W + 0.5, 0.22, D + 0.6, STONE(), cx, 0, cz + 0.15),
        box(W + 0.2, 0.18, D + 0.3, STONE(), cx, 0.22, cz + 0.05),
        // Main auditorium body
        box(W - 0.3, H, D - 1.1, CLAD(), cx, 0.4, cz - 0.35)
      );
      // Sweeping acoustic shell roof
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry((W + 0.5) / 2, (W + 0.5) / 2, D + 0.3, 32, 1, false, 0, Math.PI),
        CLAD()
      );
      shell.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      shell.scale.set(1, 1, 0.38);
      shell.position.set(cx, H + 0.35, cz - 0.05);
      shell.castShadow = true;
      g.add(shell);
      // Warm cedar acoustic ribs across the vaulted roof
      for (let i = -3; i <= 3; i++) {
        const rx = cx + i * (W / 7.2);
        g.add(box(0.16, 0.14, D + 0.35, CEDAR(), rx, H + 0.42 + (1 - Math.abs(i) / 4) * 1.1, cz - 0.05));
      }
      // Tall glowing glass foyer on the south face
      const fz = cz + D / 2 - 0.15;
      g.add(
        box(W - 0.8, H - 0.35, 0.14, glass(0.45, 0xffe4b8), cx, 0.45, fz, false),
        box(W - 1.2, H - 0.6, 0.08, lit(0xffcf82, 0.65), cx, 0.55, fz - 0.45, false),
        // Cantilevered marquee canopy with teal & gold trim
        box(W + 0.1, 0.24, 1.15, CLAD(), cx, 2.75, fz + 0.45),
        box(W + 0.12, 0.06, 0.08, TEAL(), cx, 2.7, fz + 1.0, false),
        box(W + 0.12, 0.05, 0.08, GOLD_LIT(), cx, 2.96, fz + 1.0, false)
      );
      // Slender golden foyer columns & double entrance doors
      for (let i = -3; i <= 3; i++) {
        g.add(cyl(0.08, 0.09, 2.35, ALLOY(), cx + i * ((W - 1.2) / 6), 0.4, fz + 0.72, 10));
      }
      g.add(
        box(2.1, 2.1, 0.12, WOOD_DARK(), cx, 0.4, fz + 0.04),
        box(0.08, 2.1, 0.15, BRASS(), cx, 0.4, fz + 0.06)
      );
      const s = plaque('Concert Hall', 3.4, { bg: '#1a202c', fg: '#fff6e0', bar: '#f6cf74', sub: 'Eden Civic Orchestra' });
      s.position.set(cx, 3.35, fz + 0.95);
      g.add(s);
      break;
    }

    case 'hall_of_names': {
      // Memorial Garden & Hall of Names: twin dark-slate inscription walls, central Ninefold Registry stele, warm candles
      const W = w - 0.2, D = d - 0.2;
      // Quiet stone terrace plinth
      g.add(
        box(W + 0.3, 0.22, D + 0.3, STONE(), cx, 0, cz),
        box(W - 0.3, 0.14, D - 0.3, mat(0xe6e2d8, { roughness: 0.78 }), cx, 0.22, cz)
      );
      // Back sanctuary wall & twin flanking wings (both sides' names — theirs and ours)
      const wallH = 2.65;
      g.add(
        box(W - 0.6, wallH, 0.48, STONE_DARK(), cx, 0.36, cz - D / 2 + 0.55),
        box(W - 0.5, 0.14, 0.6, CLAD(), cx, 0.36 + wallH, cz - D / 2 + 0.55)
      );
      for (const sx of [-1, 1]) {
        const wx = cx + sx * (W / 2 - 0.55);
        g.add(
          box(0.45, wallH - 0.3, D - 1.4, STONE_DARK(), wx, 0.36, cz + 0.1),
          box(0.55, 0.12, D - 1.3, CLAD(), wx, 0.36 + wallH - 0.3, cz + 0.1)
        );
        // Glowing gold inscription bands along each wing
        for (let r = 0; r < 4; r++) {
          g.add(box(0.04, 0.06, D - 2.0, GOLD_LIT(), wx - sx * 0.24, 1.0 + r * 0.38, cz + 0.1, false));
        }
      }
      // Open memorial colonnade sky-frame overhead
      for (const sx of [-1, 1]) {
        g.add(cyl(0.14, 0.16, 3.4, CLAD(), cx + sx * (W / 2 - 0.6), 0.36, cz + D / 2 - 0.55, 12));
      }
      g.add(
        box(W - 0.8, 0.16, 0.28, CLAD(), cx, 3.7, cz + D / 2 - 0.55),
        box(W - 1.2, 0.05, 0.06, TEAL(), cx, 3.66, cz + D / 2 - 0.4, false)
      );
      // Central Ninefold Registry stele & eternal warm candle braziers
      g.add(
        box(2.5, 0.26, 1.3, STONE(), cx, 0.36, cz - 0.25),
        box(1.9, 2.25, 0.34, CLAD(), cx, 0.62, cz - 0.35),
        box(1.7, 0.06, 0.38, TEAL(), cx, 2.86, cz - 0.35, false)
      );
      const reg = plaque('Hall of Names', 2.4, { bg: '#20262e', fg: '#f8f0dc', bar: '#cfa652', sub: 'Ninefold Registry' });
      reg.position.set(cx, 2.05, cz - 0.14);
      g.add(reg);
      for (const sx of [-1, 1]) {
        const bx = cx + sx * 1.9, bz = cz + D / 2 - 0.9;
        g.add(
          cyl(0.22, 0.28, 0.65, STONE_DARK(), bx, 0.36, bz, 10),
          cyl(0.24, 0.24, 0.05, BRASS(), bx, 1.0, bz, 10),
          ball(0.11, WARM(), bx, 1.15, bz, 0.85, 1.4, 0.85)
        );
      }
      break;
    }

    case 'hover_gate': {
      // Sleek hover-board time-trial arch spanning the 3-tile north promenade (d = 3, open middle!)
      const span = d + 0.25;
      const H = 3.2;
      for (const sz of [-1, 1]) {
        const pz = cz + sz * (span / 2);
        g.add(
          box(0.45, 0.28, 0.45, SLATE(), cx, 0, pz),
          box(0.28, H, 0.28, CLAD(), cx, 0.28, pz),
          box(0.32, H - 0.6, 0.06, TEAL(), cx, 0.5, pz - sz * 0.14, false)
        );
      }
      // Overhead beam & illuminated timing sign
      g.add(
        box(0.42, 0.32, span + 0.5, CLAD(), cx, H + 0.15, cz),
        box(0.46, 0.06, span + 0.2, GOLD_LIT(), cx, H + 0.12, cz, false)
      );
      const s = plaque('Hover Trial', 2.2, { bg: '#0e1d26', fg: '#9ff4ff', bar: '#3fd6c6', sub: 'Commons Loop' });
      s.rotation.y = Math.PI / 2;
      s.position.set(cx + 0.24, H + 0.32, cz);
      g.add(s);
      // Glowing start/finish chevron line flush on the pavement
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(0.26, d - 0.15),
        new THREE.MeshBasicMaterial({ color: 0x3fd6c6, transparent: true, opacity: 0.78, depthWrite: false })
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(cx, 0.03, cz);
      g.add(line);
      break;
    }

    case 'south_viewport': {
      // Low panoramic Southern End-Cap Starlight Viewport balustrade (height ~1.3m so it never occludes the camera)
      const L = w;
      // Dark hull kerb + brushed alloy stanchions + translucent starlight glass panels
      g.add(
        box(L, 0.32, 0.55, SLATE(), cx, 0, cz),
        box(L, 0.06, 0.1, TEAL(), cx, 0.32, cz - 0.24, false),
        box(L - 0.08, 0.92, 0.08, glass(0.34, 0x9fd8ff), cx, 0.34, cz, false),
        box(L, 0.09, 0.18, ALLOY(), cx, 1.24, cz)
      );
      // Stanchions every 2 tiles with subtle warm beacon caps
      const n = Math.max(2, Math.round(L / 2) + 1);
      for (let i = 0; i < n; i++) {
        const px = cx - L / 2 + 0.15 + (i / (n - 1)) * (L - 0.3);
        g.add(
          box(0.14, 1.28, 0.22, ALLOY(), px, 0, cz),
          box(0.16, 0.06, 0.16, TEAL(), px, 1.3, cz, false)
        );
      }
      break;
    }
  }
  return g;
}
