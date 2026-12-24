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
const LEAF_DEEP = () => mat(0x255a2e, { roughness: 0.78, metalness: 0.02 });
const LEAF_MID = () => mat(0x3f843c, { roughness: 0.82, metalness: 0 });
const LEAF_BRIGHT = () => mat(0x68a84c, { roughness: 0.84, metalness: 0 });
const BEAN_DARK = () => mat(0x4e2d18, { roughness: 0.36, metalness: 0.06 });
const BEAN_ROAST = () => mat(0x6b3e22, { roughness: 0.4, metalness: 0.05 });
const BEAN_CLEFT = () => mat(0x23130a, { roughness: 0.7, metalness: 0 });
const WICKER = () => mat(0xb8864c, { roughness: 0.9, metalness: 0 });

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

let starfieldMat = null;
function starlightGlassMat() {
  if (typeof document === 'undefined') return glass(0.45, 0x2a4a72);
  if (!starfieldMat) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const x = c.getContext('2d');
    // Deep cosmic backdrop with subtle teal/violet nebula & Earthlight glow
    const bg = x.createLinearGradient(0, 0, 0, 192);
    bg.addColorStop(0, '#071224');
    bg.addColorStop(0.55, '#0e2240');
    bg.addColorStop(1, '#12314e');
    x.fillStyle = bg;
    x.fillRect(0, 0, 512, 192);
    // Soft nebula ribbons
    const neb1 = x.createRadialGradient(145, 78, 8, 145, 78, 130);
    neb1.addColorStop(0, 'rgba(72, 196, 224, 0.42)');
    neb1.addColorStop(0.55, 'rgba(84, 110, 210, 0.18)');
    neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = neb1;
    x.fillRect(0, 0, 512, 192);
    const neb2 = x.createRadialGradient(380, 96, 6, 380, 96, 115);
    neb2.addColorStop(0, 'rgba(168, 120, 232, 0.34)');
    neb2.addColorStop(0.6, 'rgba(64, 178, 212, 0.14)');
    neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = neb2;
    x.fillRect(0, 0, 512, 192);
    // Distant Earthlight blue-white crescent glow near the horizon
    const earth = x.createRadialGradient(256, 140, 2, 256, 140, 54);
    earth.addColorStop(0, 'rgba(220, 246, 255, 0.85)');
    earth.addColorStop(0.24, 'rgba(110, 206, 255, 0.52)');
    earth.addColorStop(1, 'rgba(60, 150, 220, 0)');
    x.fillStyle = earth;
    x.fillRect(190, 80, 132, 112);
    // Crisp deterministic starfield
    let s = 918273;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 160; i++) {
      const sx = r() * 512, sy = r() * 182;
      const rad = r() < 0.12 ? 1.8 : r() < 0.35 ? 1.2 : 0.75;
      const alpha = 0.45 + r() * 0.55;
      x.fillStyle = r() < 0.2 ? `rgba(175, 232, 255, ${alpha})` : r() < 0.15 ? `rgba(255, 228, 175, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      x.beginPath();
      x.arc(sx, sy, rad, 0, Math.PI * 2);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    starfieldMat = new THREE.MeshStandardMaterial({
      map: t,
      emissive: 0xffffff,
      emissiveMap: t,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.82,
      roughness: 0.08,
      metalness: 0.18,
    });
  }
  return starfieldMat;
}

// Sculpted 3D roasted coffee bean (oval domed half with dark centre cleft)
function coffeeBeanMesh(scale = 1, dark = false) {
  const bg = new THREE.Group();
  const bodyM = dark ? BEAN_DARK() : BEAN_ROAST();
  bg.add(
    ball(0.11 * scale, bodyM, 0, 0, 0, 1.38, 0.72, 0.92),
    // Signature centre groove along the roasted bean
    box(0.24 * scale, 0.022 * scale, 0.024 * scale, BEAN_CLEFT(), 0, 0.068 * scale, 0, false)
  );
  return bg;
}

// Woven harvest basket brimming with roasted coffee beans or ruby cherries
function addCoffeeBasket(g, x, y, z, mode = 'beans') {
  g.add(
    cyl(0.26, 0.2, 0.32, WICKER(), x, y, z, 14),
    cyl(0.275, 0.265, 0.045, WOOD_DARK(), x, y + 0.29, z, 14)
  );
  if (mode === 'beans') {
    g.add(ball(0.21, BEAN_DARK(), x, y + 0.31, z, 1.05, 0.48, 1.05));
    const offsets = [
      [0, 0.07, 0, 0.3], [-0.09, 0.05, 0.06, 1.2], [0.09, 0.05, -0.05, -0.8],
      [-0.06, 0.04, -0.09, 2.1], [0.08, 0.04, 0.08, 0.6], [0, 0.06, -0.08, -1.5],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy, oz, rot] = offsets[i];
      const b = coffeeBeanMesh(0.42, i % 2 === 0);
      b.position.set(x + ox, y + 0.32 + oy, z + oz);
      b.rotation.set(0.2 * (i % 3 - 1), rot, 0.15 * ((i + 1) % 3 - 1));
      g.add(b);
    }
  } else {
    g.add(ball(0.2, mat(0xb6232e, { roughness: 0.42 }), x, y + 0.31, z, 1.05, 0.48, 1.05));
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      g.add(ball(0.055, mat(i % 2 ? 0xd22a36 : 0xe06d2e, { roughness: 0.36 }), x + Math.cos(a) * 0.1, y + 0.36, z + Math.sin(a) * 0.1));
    }
  }
}

function addCoffeeBeds(g, cx, cz, w, d, withCanopy) {
  const L = w - 0.35;
  const rows = Math.max(2, Math.floor(d / 1.45));
  const zSpan = d - 0.5;
  const cherryRed = mat(0xd02634, { roughness: 0.34, metalness: 0.04 });
  const cherryGold = mat(0xe47a2e, { roughness: 0.38, metalness: 0.04 });

  for (let r = 0; r < rows; r++) {
    const t = rows === 1 ? 0.5 : r / (rows - 1);
    const z = cz - zSpan / 2 + t * zSpan;
    const h = 0.28 + (rows - 1 - r) * 0.22; // stepped higher toward the north
    g.add(
      box(L, h, 1.08, TERRACE_STONE(), cx, 0, z),
      box(L + 0.04, 0.05, 1.12, STONE(), cx, h - 0.02, z),
      box(L - 0.14, 0.08, 0.92, SOIL(), cx, h + 0.02, z)
    );
    const bushes = Math.max(3, Math.round(L * 1.2));
    for (let i = 0; i < bushes; i++) {
      const bx = cx - L / 2 + 0.45 + (i / Math.max(1, bushes - 1)) * (L - 0.9);
      const by = h + 0.42;
      // Woody coffee shrub stem + lush layered dark-green foliage
      g.add(
        cyl(0.04, 0.06, 0.34, WOOD_DARK(), bx, h + 0.06, z, 7),
        ball(0.38, LEAF_DEEP(), bx, by, z, 1.15, 0.88, 0.98),
        ball(0.28, LEAF_MID(), bx + 0.12, by + 0.22, z + 0.06, 1.05, 0.85, 0.92),
        ball(0.22, LEAF_BRIGHT(), bx - 0.1, by + 0.32, z - 0.04, 1.0, 0.78, 0.9)
      );
      // Bright ruby-red & amber coffee cherry clusters around the canopy
      for (let c = 0; c < 5; c++) {
        const a = i * 2.1 + r * 1.3 + c * 1.26;
        g.add(ball(0.062, c === 3 ? cherryGold : cherryRed, bx + Math.cos(a) * 0.3, by + 0.04 + (c % 3) * 0.12, z + Math.sin(a) * 0.27));
      }
    }
  }

  if (withCanopy) {
    // Slim white-alloy shade frame with cedar slats, teal trim, warm lanterns, drying tray & harvest baskets
    const Hc = 2.6;
    for (const sx of [-1, 1]) {
      g.add(
        cyl(0.055, 0.065, Hc, ALLOY(), cx + sx * (L / 2 - 0.1), 0, cz - d / 2 + 0.25, 10),
        cyl(0.055, 0.065, Hc, ALLOY(), cx + sx * (L / 2 - 0.1), 0, cz + d / 2 - 0.25, 10)
      );
    }
    g.add(
      box(L, 0.08, 0.09, ALLOY(), cx, Hc, cz - d / 2 + 0.25),
      box(L, 0.08, 0.09, ALLOY(), cx, Hc, cz + d / 2 - 0.25),
      box(L - 0.1, 0.035, 0.04, TEAL(), cx, Hc - 0.03, cz + d / 2 - 0.2, false)
    );
    const slats = Math.max(5, Math.round(L * 1.5));
    for (let i = 0; i < slats; i++) {
      const sx = cx - L / 2 + 0.2 + (i / (slats - 1)) * (L - 0.4);
      g.add(box(0.08, 0.05, d - 0.4, CEDAR(), sx, Hc + 0.05, cz));
    }
    // Two warm hanging harvest lanterns under the front eave
    for (const sx of [-1, 1]) {
      const lx = cx + sx * (L * 0.28), lz = cz + d / 2 - 0.22;
      g.add(
        cyl(0.015, 0.015, 0.22, SLATE(), lx, Hc - 0.22, lz, 6),
        ball(0.08, WARM(), lx, Hc - 0.27, lz, 1, 1.2, 1)
      );
    }
    // Woven harvest baskets of roasted coffee beans & ruby coffee cherries at the south-east corner
    addCoffeeBasket(g, cx + L / 2 - 0.42, 0, cz + d / 2 - 0.08, 'beans');
    addCoffeeBasket(g, cx + L / 2 - 0.98, 0, cz + d / 2 - 0.08, 'cherries');
    // Cedar sun-drying tray brimming with roasted 3D coffee beans at the south-west corner
    const tx = cx - L / 2 + 0.72, tz = cz + d / 2 - 0.12;
    g.add(
      box(0.06, 0.46, 0.06, WOOD_DARK(), tx - 0.34, 0, tz - 0.18),
      box(0.06, 0.46, 0.06, WOOD_DARK(), tx + 0.34, 0, tz - 0.18),
      box(0.06, 0.46, 0.06, WOOD_DARK(), tx - 0.34, 0, tz + 0.18),
      box(0.06, 0.46, 0.06, WOOD_DARK(), tx + 0.34, 0, tz + 0.18),
      box(0.84, 0.08, 0.48, CEDAR(), tx, 0.46, tz),
      box(0.74, 0.05, 0.38, BEAN_DARK(), tx, 0.52, tz)
    );
    for (let i = 0; i < 8; i++) {
      const bx = tx - 0.26 + (i % 4) * 0.17;
      const bz = tz + (i < 4 ? -0.08 : 0.08);
      const b = coffeeBeanMesh(0.45, i % 2 === 0);
      b.position.set(bx, 0.59, bz);
      b.rotation.set(0.15, i * 0.9, 0.1);
      g.add(b);
    }
  } else {
    // Even coffee_row gets a woven harvest basket of roasted coffee beans on the front corner
    addCoffeeBasket(g, cx + L / 2 - 0.38, 0, cz + d / 2 - 0.1, 'beans');
  }
}

// Plump hanging conical cluster of noble purple grapes
function addGrapeCluster(g, x, y, z, scale = 1) {
  const g1 = mat(0x4c1f6e, { roughness: 0.3, metalness: 0.08 });
  const g2 = mat(0x6c2f94, { roughness: 0.34, metalness: 0.06 });
  const stem = mat(0x4f6e34, { roughness: 0.85 });
  g.add(cyl(0.012 * scale, 0.014 * scale, 0.09 * scale, stem, x, y + 0.05 * scale, z, 6));
  const berries = [
    [-0.045, 0.03, 0.02], [0.045, 0.03, 0.02], [0, 0.03, -0.03],
    [-0.032, -0.035, 0.025], [0.032, -0.035, 0.015], [0, -0.095, 0.01],
  ];
  for (let i = 0; i < berries.length; i++) {
    const [bx, by, bz] = berries[i];
    g.add(ball(0.048 * scale, i % 2 ? g1 : g2, x + bx * scale, y + by * scale, z + bz * scale));
  }
}

function addVineyard(g, cx, cz, w, d, withPergola) {
  const L = w - 0.35;
  const rows = Math.max(2, Math.floor(d / 1.5));
  const zSpan = d - 0.8;

  for (let r = 0; r < rows; r++) {
    const t = rows === 1 ? 0.5 : r / (rows - 1);
    const z = cz - zSpan / 2 + t * zSpan;
    g.add(box(L, 0.16, 0.58, SOIL(), cx, 0, z));
    const posts = Math.max(3, Math.round(L / 1.6) + 1);
    for (let i = 0; i < posts; i++) {
      const px = cx - L / 2 + 0.15 + (i / (posts - 1)) * (L - 0.3);
      g.add(box(0.09, 1.7, 0.09, WOOD_DARK(), px, 0, z));
    }
    g.add(
      box(L - 0.2, 0.04, 0.04, ALLOY(), cx, 0.9, z),
      box(L - 0.2, 0.04, 0.04, ALLOY(), cx, 1.52, z)
    );
    const vines = Math.max(4, Math.round(L * 1.4));
    for (let i = 0; i < vines; i++) {
      const vx = cx - L / 2 + 0.35 + (i / Math.max(1, vines - 1)) * (L - 0.7);
      g.add(
        cyl(0.035, 0.055, 1.1, WOOD_DARK(), vx, 0.14, z, 7),
        ball(0.34, i % 2 ? LEAF_MID() : LEAF_BRIGHT(), vx, 1.28, z, 1.12, 0.82, 0.68),
        ball(0.26, LEAF_DEEP(), vx + 0.1, 1.58, z + 0.05, 1.05, 0.72, 0.62)
      );
      // Hanging noble grape clusters visible on both front & back of the trellis
      addGrapeCluster(g, vx + (i % 2 ? 0.04 : -0.04), 1.04, z + 0.24, 1.08);
      if (i % 2 === 0) addGrapeCluster(g, vx - 0.08, 1.18, z - 0.22, 0.92);
    }
  }

  if (withPergola) {
    const Hp = 2.7;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * (L / 2), pz = cz + sz * (d / 2 - 0.2);
        g.add(
          box(0.3, 0.34, 0.3, STONE(), px, 0, pz),
          box(0.15, Hp - 0.34, 0.15, CEDAR(), px, 0.34, pz)
        );
      }
    }
    g.add(
      box(L + 0.32, 0.13, 0.15, CEDAR(), cx, Hp, cz - d / 2 + 0.2),
      box(L + 0.32, 0.13, 0.15, CEDAR(), cx, Hp, cz + d / 2 - 0.2)
    );
    const rafters = Math.max(6, Math.round(L * 1.5));
    for (let i = 0; i < rafters; i++) {
      const rx = cx - L / 2 + (i / (rafters - 1)) * L;
      g.add(box(0.085, 0.095, d + 0.1, CEDAR(), rx, Hp + 0.1, cz));
      if (i % 2 === 0) {
        g.add(ball(0.4, LEAF_MID(), rx, Hp + 0.26, cz + ((i % 4) - 1.5) * 0.34, 1.32, 0.46, 1.42));
        // Overhead hanging grape clusters beneath the pergola rafters
        addGrapeCluster(g, rx, Hp - 0.14, cz + d / 2 - 0.38, 1.1);
      }
    }
    // Warm string lights along the front eave + oak tasting cask + grape harvest crate
    for (let i = 0; i < 6; i++) {
      const lx = cx - L / 2 + 0.4 + (i / 5) * (L - 0.8);
      g.add(ball(0.068, WARM(), lx, Hp - 0.07, cz + d / 2 - 0.12));
    }
    // Oak tasting cask
    g.add(
      cyl(0.28, 0.26, 0.64, WOOD_DARK(), cx - L / 2 + 0.45, 0, cz + d / 2 - 0.12, 14),
      cyl(0.295, 0.295, 0.04, SLATE(), cx - L / 2 + 0.45, 0.16, cz + d / 2 - 0.12, 14),
      cyl(0.295, 0.295, 0.04, SLATE(), cx - L / 2 + 0.45, 0.48, cz + d / 2 - 0.12, 14)
    );
    // Wooden harvest crate filled with fresh noble grapes
    const crx = cx + L / 2 - 0.55, crz = cz + d / 2 - 0.12;
    g.add(box(0.56, 0.32, 0.4, CEDAR(), crx, 0, crz));
    addGrapeCluster(g, crx - 0.12, 0.35, crz + 0.02, 0.95);
    addGrapeCluster(g, crx + 0.12, 0.36, crz - 0.02, 0.95);
  }
}

// Standalone 3D item meshes for the rucksack/journal/wiki 3D viewer (and world fallback)
export function southItemModel(id) {
  const g = new THREE.Group();
  switch (id) {
    case 'coffee_bean': {
      // Glossy dark-green coffee leaf cradling three sculpted roasted coffee beans & two ruby cherries
      const leaf = ball(0.42, LEAF_DEEP(), 0, -0.14, 0, 1.35, 0.16, 0.88);
      leaf.rotation.y = 0.25;
      g.add(leaf);
      const b1 = coffeeBeanMesh(2.05, false);
      b1.position.set(-0.18, 0.08, 0.06);
      b1.rotation.set(0.28, 0.45, -0.18);
      const b2 = coffeeBeanMesh(1.95, true);
      b2.position.set(0.2, 0.05, -0.08);
      b2.rotation.set(-0.22, -0.6, 0.24);
      const b3 = coffeeBeanMesh(1.85, false);
      b3.position.set(0.02, 0.22, -0.02);
      b3.rotation.set(0.4, 1.35, 0.12);
      g.add(b1, b2, b3);
      // Pair of bright ruby coffee cherries beside the roasted beans
      const ch = mat(0xd22836, { roughness: 0.32, metalness: 0.05 });
      g.add(ball(0.1, ch, 0.34, -0.02, 0.22), ball(0.09, mat(0xe0682c, { roughness: 0.36 }), 0.22, -0.04, 0.3));
      return g;
    }
    case 'colony_coffee': {
      // Sleek white ceramic espresso cup & saucer with teal accent band, rich crema & steam wisps
      const ceramic = mat(0xf6f4ef, { roughness: 0.22, metalness: 0.05 });
      g.add(
        cyl(0.46, 0.34, 0.06, ceramic, 0, -0.35, 0, 24),
        cyl(0.47, 0.47, 0.015, TEAL(), 0, -0.31, 0, 24),
        cyl(0.29, 0.22, 0.42, ceramic, 0, -0.29, 0, 24),
        cyl(0.295, 0.295, 0.035, TEAL(), 0, 0.04, 0, 24),
        cyl(0.25, 0.25, 0.03, mat(0x3a1e10, { roughness: 0.25 }), 0, 0.09, 0, 20),
        cyl(0.18, 0.18, 0.015, mat(0x9a6234, { roughness: 0.45 }), 0, 0.12, 0, 18)
      );
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 8, 18, Math.PI), ceramic);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(0.27, -0.08, 0);
      g.add(handle);
      // Subtle translucent steam curls
      const steam = mat(0xffffff, { transparent: true, opacity: 0.42, roughness: 1, depthWrite: false });
      g.add(ball(0.06, steam, -0.06, 0.28, 0, 0.7, 1.5, 0.7), ball(0.075, steam, 0.06, 0.42, 0.03, 0.8, 1.6, 0.8));
      return g;
    }
    case 'noble_grape': {
      // Lush conical cluster of plump purple wine-grapes with curled woody stem & vine leaf
      const stem = WOOD_DARK();
      g.add(
        cyl(0.035, 0.045, 0.32, stem, 0, 0.34, 0, 8),
        ball(0.24, LEAF_MID(), -0.22, 0.46, -0.06, 1.2, 0.22, 1.0)
      );
      const g1 = mat(0x4b1d6c, { roughness: 0.26, metalness: 0.1 });
      const g2 = mat(0x6d2e98, { roughness: 0.3, metalness: 0.08 });
      const rows = [
        [0.24, 0.2, 6],
        [0.06, 0.17, 6],
        [-0.12, 0.12, 5],
        [-0.28, 0.06, 3],
        [-0.41, 0, 1],
      ];
      let idx = 0;
      for (const [ry, rad, count] of rows) {
        for (let i = 0; i < count; i++) {
          const a = (i / Math.max(1, count)) * Math.PI * 2 + ry * 3;
          g.add(ball(0.115, idx++ % 2 ? g1 : g2, Math.cos(a) * rad, ry, Math.sin(a) * rad));
        }
      }
      return g;
    }
    case 'noble_wine':
    case 'noble_grape_juice':
    case 'aged_noble_grape_juice':
    case 'vintage_noble_grape_juice':
    case 'aged_noble_grape':
    case 'vintage_noble_grape': {
      // Dark Bordeaux wine bottle with gold-banded label, wax seal & filled crystal wine glass
      const isVintage = id === 'vintage_noble_grape';
      const bottleM = mat(isVintage ? 0x16281c : 0x1e3424, { roughness: 0.18, metalness: 0.22 });
      const wineM = mat(0x6e1028, { roughness: 0.12, metalness: 0.08 });
      const sealM = isVintage ? BRASS() : mat(0x8e1a32, { roughness: 0.35 });
      const labelM = mat(0xf4ecd8, { roughness: 0.65 });
      // Bottle
      g.add(
        cyl(0.2, 0.2, 0.62, bottleM, -0.14, -0.45, 0, 20),
        ball(0.2, bottleM, -0.14, 0.17, 0, 1, 0.85, 1),
        cyl(0.072, 0.082, 0.34, bottleM, -0.14, 0.26, 0, 14),
        cyl(0.078, 0.078, 0.11, sealM, -0.14, 0.52, 0, 14),
        cyl(0.204, 0.204, 0.26, labelM, -0.14, -0.26, 0, 20),
        cyl(0.206, 0.206, 0.025, BRASS(), -0.14, -0.26, 0, 20),
        cyl(0.206, 0.206, 0.025, BRASS(), -0.14, -0.02, 0, 20)
      );
      // Crystal wine glass beside the bottle
      const crystal = glass(0.32, 0xeaf6ff);
      g.add(
        cyl(0.11, 0.12, 0.025, crystal, 0.24, -0.45, 0.08, 16),
        cyl(0.018, 0.022, 0.24, crystal, 0.24, -0.43, 0.08, 10),
        ball(0.13, crystal, 0.24, -0.08, 0.08, 1, 1.25, 1),
        ball(0.105, wineM, 0.24, -0.12, 0.08, 0.96, 0.72, 0.96)
      );
      return g;
    }
    default:
      return null;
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
        (() => {
          const r = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, W + 0.2, 24, 1, false, 0, Math.PI), CLAD());
          r.rotation.z = Math.PI / 2;
          r.scale.set(1, 1, 0.46);
          r.position.set(cx, H + 0.24, cz - 0.1);
          r.castShadow = true;
          return r;
        })(),
        box(W + 0.1, 0.08, 0.12, TEAL(), cx, H + 0.24 + D * 0.23, cz - 0.1, false)
      );
      const fz = cz + D / 2 - 0.05;
      g.add(
        box(W - 0.4, H - 0.3, 0.12, glass(0.38, 0xbfeaf0), cx, 0.35, fz, false),
        box(W - 0.2, 0.1, 0.2, ALLOY(), cx, H + 0.14, fz),
        box(W - 0.2, 0.05, 0.06, TEAL(), cx, H + 0.08, fz + 0.1, false)
      );
      for (const sx of [-1, 1]) {
        g.add(box(0.45, H, 0.45, CEDAR(), cx + sx * (W / 2 - 0.22), 0.24, fz - 0.15));
      }
      const pods = [0x7fe8a8, 0xffd36a, 0x7fe0f0, 0xc8a4f4];
      for (let i = -2; i <= 2; i++) {
        const rx = cx + i * 0.72;
        g.add(box(0.32, 1.75, 0.25, SLATE(), rx, 0.35, fz - 0.45));
        for (let r = 0; r < 3; r++) {
          g.add(cyl(0.08, 0.08, 0.24, lit(pods[(i + r + 4) % 4], 1.25), rx, 0.55 + r * 0.5, fz - 0.32, 8));
        }
      }
      g.add(
        box(1.9, 0.12, 0.65, STONE(), cx, 0, fz + 0.35),
        box(1.15, 2.0, 0.1, SLATE(), cx, 0.24, fz + 0.02),
        (() => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), TEAL());
          ring.position.set(cx, 1.35, fz + 0.09);
          return ring;
        })()
      );
      const pl = new THREE.PointLight(0x7fe8d0, 1.6, 7, 1.6);
      pl.position.set(cx, 1.8, fz - 0.2);
      g.add(pl);
      const s = plaque('Seed Vault', 2.2, { sub: 'Eden Living Archive' });
      s.position.set(cx, H + 0.52, fz + 0.06);
      g.add(s);
      break;
    }

    case 'gov_pavilion': {
      // Open-air Governor's Garden pavilion: stepped stone deck, tapered brass-capped columns, cedar soffit, warm lantern
      const W = w - 0.2, D = d - 0.2, H = 2.95;
      g.add(
        box(W + 0.45, 0.14, D + 0.45, STONE(), cx, 0, cz),
        box(W + 0.18, 0.14, D + 0.18, mat(0xe6e2d8, { roughness: 0.76 }), cx, 0.14, cz),
        // Layered roof with warm cedar soffit underside & crisp white alloy crown
        box(W + 0.36, 0.08, D + 0.36, CEDAR(), cx, H - 0.04, cz),
        box(W + 0.55, 0.14, D + 0.55, CLAD(), cx, H + 0.04, cz),
        box(W + 0.42, 0.045, 0.06, TEAL(), cx, H + 0.02, cz + D / 2 + 0.24, false)
      );
      // Four elegant tapered columns with cedar plinths & brass capitals
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = cx + sx * (W / 2 - 0.28), pz = cz + sz * (D / 2 - 0.28);
          g.add(
            box(0.28, 0.78, 0.28, CEDAR(), px, 0.28, pz),
            box(0.3, 0.05, 0.3, BRASS(), px, 1.06, pz),
            cyl(0.085, 0.11, H - 1.18, ALLOY(), px, 1.1, pz, 14),
            cyl(0.14, 0.1, 0.09, BRASS(), px, H - 0.12, pz, 14)
          );
        }
      }
      // Slatted cedar sun-screen along the north edge
      const slats = Math.max(9, Math.round(W * 2.5));
      for (let i = 0; i < slats; i++) {
        const sx = cx - (W / 2 - 0.55) + (i / (slats - 1)) * (W - 1.1);
        g.add(box(0.06, H - 0.48, 0.06, CEDAR(), sx, 0.34, cz - D / 2 + 0.28));
      }
      // Ornate hanging brass-and-glass lantern with warm glow + two benches inside
      g.add(
        cyl(0.02, 0.02, 0.45, BRASS(), cx, H - 0.48, cz, 6),
        cyl(0.2, 0.14, 0.06, BRASS(), cx, H - 0.52, cz, 12),
        ball(0.19, WARM(), cx, H - 0.64, cz, 1, 1.25, 1),
        cyl(0.12, 0.16, 0.05, BRASS(), cx, H - 0.84, cz, 12),
        box(1.9, 0.1, 0.48, CEDAR(), cx - 1.1, 0.62, cz + 0.15),
        box(1.9, 0.1, 0.48, CEDAR(), cx + 1.1, 0.62, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx - 1.8, 0.28, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx - 0.4, 0.28, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx + 0.4, 0.28, cz + 0.15),
        box(0.12, 0.34, 0.4, SLATE(), cx + 1.8, 0.28, cz + 0.15)
      );
      const pl = new THREE.PointLight(0xffcf88, 2.2, 8, 1.6);
      pl.position.set(cx, H - 0.7, cz);
      g.add(pl);
      break;
    }

    case 'arboretum_dome': {
      // Grand Arboretum: octagonal glass dome with curved ribs, warm interior uplighting, lush multi-tiered Founding Tree & bench
      const R = Math.min(w, d) * 0.48;
      const baseH = 0.38;
      g.add(
        cyl(R + 0.26, R + 0.4, baseH, STONE(), cx, 0, cz, 16),
        cyl(R - 0.08, R - 0.08, 0.1, SOIL(), cx, baseH, cz, 16),
        cyl(R + 0.28, R + 0.28, 0.05, TEAL(), cx, baseH - 0.04, cz, 24)
      );
      // Translucent glass dome hemisphere
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(R, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
        glass(0.24, 0xd4f2f8)
      );
      dome.position.set(cx, baseH, cz);
      dome.scale.set(1, 1.15, 1);
      g.add(dome);
      // Graceful white-alloy meridian ribs and dual concentric latitude rings
      for (let i = 0; i < 8; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.058, 7, 32, Math.PI), ALLOY());
        rib.position.set(cx, baseH, cz);
        rib.rotation.y = (i * Math.PI) / 8;
        rib.scale.set(1, 1.15, 1);
        g.add(rib);
      }
      for (const [rf, yf] of [[0.92, 0.44], [0.7, 0.82]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(R * rf, 0.048, 6, 32), ALLOY());
        ring.rotation.x = Math.PI / 2;
        ring.position.set(cx, baseH + R * yf, cz);
        g.add(ring);
      }
      const oculus = new THREE.Mesh(new THREE.TorusGeometry(R * 0.25, 0.06, 8, 24), TEAL());
      oculus.rotation.x = Math.PI / 2;
      oculus.position.set(cx, baseH + R * 1.13, cz);
      g.add(oculus);

      // The Founding Tree — gnarled ancient trunk with buttress roots, four spreading boughs, lush multi-tiered sunlit canopy
      const bark = mat(0x5b3d24, { roughness: 0.94, metalness: 0 });
      const blossom = mat(0xf8d4e0, { roughness: 0.78 });
      const sunlit = mat(0x88c45e, { roughness: 0.82, metalness: 0 });
      g.add(cyl(0.28, 0.52, 2.15, bark, cx, baseH + 0.05, cz, 12));
      // Flaring ancient buttress roots
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.35;
        const root = cyl(0.11, 0.22, 0.72, bark, cx + Math.cos(a) * 0.4, baseH + 0.02, cz + Math.sin(a) * 0.4, 7);
        root.rotation.z = -Math.cos(a) * 0.55;
        root.rotation.x = Math.sin(a) * 0.55;
        g.add(root);
      }
      // Four spreading boughs
      for (const [dx, dz, rx, rz] of [[-0.52, -0.2, -0.2, 0.65], [0.54, 0.16, 0.18, -0.62], [-0.15, 0.48, -0.58, 0.18], [0.2, -0.46, 0.55, -0.2]]) {
        const b = cyl(0.09, 0.16, 1.35, bark, cx + dx, baseH + 1.48, cz + dz, 7);
        b.rotation.set(rx, 0, rz);
        g.add(b);
      }
      // Lush multi-tiered sunlit crown
      g.add(
        ball(1.3, LEAF_DEEP(), cx, baseH + 2.48, cz, 1.18, 0.78, 1.15),
        ball(0.96, LEAF_MID(), cx - 0.78, baseH + 2.18, cz - 0.32, 1.08, 0.82, 1.02),
        ball(0.98, LEAF_MID(), cx + 0.78, baseH + 2.22, cz + 0.28, 1.08, 0.8, 1.02),
        ball(0.84, LEAF_MID(), cx + 0.05, baseH + 2.28, cz - 0.72, 1.04, 0.78, 1.0),
        ball(0.82, LEAF_BRIGHT(), cx + 0.08, baseH + 3.05, cz - 0.12, 1.12, 0.74, 1.08),
        ball(0.54, sunlit, cx - 0.22, baseH + 3.38, cz + 0.12, 1.15, 0.66, 1.08),
        // Delicate blossoms
        ball(0.3, blossom, cx - 0.84, baseH + 2.58, cz + 0.36, 1.1, 0.72, 1.0),
        ball(0.28, blossom, cx + 0.8, baseH + 2.68, cz - 0.36, 1.1, 0.72, 1.0),
        ball(0.24, blossom, cx + 0.24, baseH + 3.12, cz + 0.56, 1.05, 0.7, 1.0)
      );
      // Warm interior uplighting pods around the root flare + warm interior PointLight
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + 0.25;
        const ux = cx + Math.cos(a) * 1.15, uz = cz + Math.sin(a) * 1.15;
        g.add(
          cyl(0.11, 0.13, 0.08, SLATE(), ux, baseH + 0.08, uz, 8),
          ball(0.085, GOLD_LIT(), ux, baseH + 0.18, uz)
        );
      }
      const pl = new THREE.PointLight(0xffd288, 2.8, 11, 1.5);
      pl.position.set(cx, baseH + 1.8, cz);
      g.add(pl);

      // Southern entrance arch & welcoming stone-and-cedar Founding Bench
      const fz = cz + R + 0.06;
      g.add(
        box(0.24, 2.42, 0.32, ALLOY(), cx - 1.14, baseH, fz - 0.2),
        box(0.24, 2.42, 0.32, ALLOY(), cx + 1.14, baseH, fz - 0.2),
        box(2.58, 0.24, 0.4, CLAD(), cx, baseH + 2.32, fz - 0.2),
        box(2.38, 0.055, 0.06, TEAL(), cx, baseH + 2.28, fz + 0.02, false),
        // Stone-footed cedar bench at the threshold
        box(1.96, 0.1, 0.48, CEDAR(), cx, baseH + 0.44, fz - 0.04),
        box(1.96, 0.38, 0.08, CEDAR(), cx, baseH + 0.54, fz - 0.24),
        box(0.18, 0.44, 0.44, STONE(), cx - 0.78, baseH, fz - 0.04),
        box(0.18, 0.44, 0.44, STONE(), cx + 0.78, baseH, fz - 0.04)
      );
      const s = plaque('Grand Arboretum', 2.3, { sub: 'The Founding Tree' });
      s.position.set(cx, baseH + 2.7, fz - 0.02);
      g.add(s);
      break;
    }

    case 'deer_pair': {
      // Graceful adult deer (with clean slender antler silhouette) & spotted fawn on a mossy wildflower clearing
      const adultCoat = mat(0xa67449, { roughness: 0.84, metalness: 0 });
      const fawnCoat = mat(0xba8658, { roughness: 0.86, metalness: 0 });
      const cream = mat(0xf2e8d5, { roughness: 0.88, metalness: 0 });
      const dark = mat(0x241d17, { roughness: 0.65 });
      const antlerM = mat(0xd8cbb4, { roughness: 0.74, metalness: 0.04 });

      const buildDeer = (sc, coat, { spots = false, antlers = false }, ox, oz, rotY) => {
        const dg = new THREE.Group();
        dg.position.set(ox, 0, oz);
        dg.rotation.y = rotY;
        // Slender tapered legs with dark hooves
        for (const [lx, lz] of [[-0.13, -0.34], [0.13, -0.34], [-0.13, 0.31], [0.13, 0.31]]) {
          dg.add(
            cyl(0.032 * sc, 0.022 * sc, 0.68 * sc, coat, lx * sc, 0.05 * sc, lz * sc, 8),
            cyl(0.024 * sc, 0.028 * sc, 0.055 * sc, dark, lx * sc, 0, lz * sc, 8)
          );
        }
        // Sculpted body, chest, soft cream belly & raised white tail
        dg.add(
          ball(0.27 * sc, coat, 0, 0.76 * sc, 0, 0.84, 0.9, 1.72),
          ball(0.21 * sc, coat, 0, 0.8 * sc, 0.24 * sc, 0.9, 0.92, 0.95),
          ball(0.2 * sc, cream, 0, 0.67 * sc, 0.02 * sc, 0.74, 0.64, 1.44),
          ball(0.075 * sc, cream, 0, 0.86 * sc, -0.47 * sc, 0.76, 1.25, 0.88)
        );
        // Smoothly arched neck & gentle head with muzzle, nose & dark eyes
        const neck = cyl(0.072 * sc, 0.115 * sc, 0.54 * sc, coat, 0, 0.94 * sc, 0.35 * sc, 10);
        neck.rotation.x = 0.26;
        dg.add(neck);
        dg.add(
          ball(0.125 * sc, coat, 0, 1.38 * sc, 0.46 * sc, 0.84, 0.84, 1.24),
          ball(0.068 * sc, coat, 0, 1.35 * sc, 0.59 * sc, 0.78, 0.72, 1.1),
          ball(0.036 * sc, dark, 0, 1.35 * sc, 0.67 * sc, 0.95, 0.78, 0.8)
        );
        for (const sx of [-1, 1]) {
          dg.add(ball(0.02 * sc, dark, sx * 0.088 * sc, 1.41 * sc, 0.52 * sc));
          const ear = ball(0.055 * sc, coat, sx * 0.115 * sc, 1.52 * sc, 0.4 * sc, 0.52, 1.45, 0.42);
          ear.rotation.z = sx * -0.48;
          dg.add(ear);
          if (antlers) {
            // Clean, gentle forked antler silhouette
            const beam = cyl(0.014 * sc, 0.022 * sc, 0.38 * sc, antlerM, sx * 0.08 * sc, 1.5 * sc, 0.43 * sc, 7);
            beam.rotation.set(-0.22, 0, sx * -0.42);
            const tine = cyl(0.01 * sc, 0.015 * sc, 0.2 * sc, antlerM, sx * 0.17 * sc, 1.66 * sc, 0.46 * sc, 6);
            tine.rotation.set(0.35, 0, sx * -0.14);
            dg.add(beam, tine);
          }
        }
        if (spots) {
          for (const [sx, sy, sz] of [[-0.14, 0.92, -0.15], [0.14, 0.94, -0.05], [-0.12, 0.94, 0.1], [0.12, 0.9, -0.24], [0, 0.98, 0.02], [-0.08, 0.88, -0.28]]) {
            dg.add(ball(0.032 * sc, cream, sx * sc, sy * sc, sz * sc));
          }
        }
        g.add(dg);
      };

      // Soft mossy clearing with tiny wildflowers
      g.add(cyl(1.08, 1.18, 0.04, mat(0x528844, { roughness: 0.95 }), cx, 0, cz, 20));
      for (const [fx, fz, fc] of [[-0.75, 0.45, 0xfff3c4], [0.78, -0.35, 0xf6c8da], [-0.55, -0.68, 0xffffff], [0.15, 0.78, 0xfff3c4]]) {
        g.add(ball(0.045, mat(fc, { roughness: 0.75 }), cx + fx, 0.06, cz + fz));
      }
      buildDeer(1.08, adultCoat, { antlers: true }, cx - 0.26, cz - 0.12, 0.52);
      buildDeer(0.68, fawnCoat, { spots: true }, cx + 0.44, cz + 0.28, -0.38);
      break;
    }

    case 'concert_hall': {
      // Sweeping acoustic shell roof, warm cedar ribs, acoustic glass fins, stepped entrance, warm amber marquee
      const W = w - 0.3, D = d - 0.3, H = 3.85;
      // Stepped ceremonial stone entrance
      g.add(
        box(W + 0.58, 0.18, D + 0.78, STONE(), cx, 0, cz + 0.24),
        box(W + 0.34, 0.18, D + 0.48, STONE(), cx, 0.18, cz + 0.12),
        box(W + 0.14, 0.16, D + 0.24, mat(0xe6e2d8, { roughness: 0.76 }), cx, 0.36, cz + 0.04),
        // Main auditorium body
        box(W - 0.3, H, D - 1.1, CLAD(), cx, 0.52, cz - 0.35)
      );
      // Sweeping acoustic shell roof
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry((W + 0.52) / 2, (W + 0.52) / 2, D + 0.32, 32, 1, false, 0, Math.PI),
        CLAD()
      );
      shell.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      shell.scale.set(1, 1, 0.38);
      shell.position.set(cx, H + 0.46, cz - 0.05);
      shell.castShadow = true;
      g.add(shell);
      // Warm cedar acoustic ribs across the vaulted roof
      for (let i = -3; i <= 3; i++) {
        const rx = cx + i * (W / 7.2);
        g.add(box(0.16, 0.14, D + 0.36, CEDAR(), rx, H + 0.54 + (1 - Math.abs(i) / 4) * 1.12, cz - 0.05));
      }
      // Tall glowing warm-amber glass foyer on the south face
      const fz = cz + D / 2 - 0.14;
      g.add(
        box(W - 0.8, H - 0.32, 0.14, glass(0.46, 0xffe4b8), cx, 0.56, fz, false),
        box(W - 1.2, H - 0.56, 0.08, lit(0xffc970, 0.72), cx, 0.66, fz - 0.45, false),
        // Cantilevered warm amber marquee canopy with gold & teal trim
        box(W + 0.18, 0.28, 1.24, CLAD(), cx, 2.86, fz + 0.48),
        box(W + 0.2, 0.065, 0.08, TEAL(), cx, 2.82, fz + 1.08, false),
        box(W + 0.2, 0.06, 0.08, GOLD_LIT(), cx, 3.12, fz + 1.08, false)
      );
      // Vertical acoustic glass fins flanking the facade
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const fx = cx + sx * (W / 2 - 0.32 - k * 0.52);
          const fin = box(0.06, H - 0.2, 0.58, glass(0.42, 0xbfeaf8), fx, 0.54, fz + 0.22, false);
          fin.rotation.y = sx * -0.18;
          g.add(fin, box(0.05, H - 0.2, 0.06, ALLOY(), fx, 0.54, fz - 0.06));
        }
      }
      // Slender brass-capped foyer columns & double entrance doors
      for (let i = -3; i <= 3; i++) {
        const px = cx + i * ((W - 1.4) / 6);
        g.add(
          cyl(0.08, 0.095, 2.34, ALLOY(), px, 0.52, fz + 0.76, 10),
          cyl(0.11, 0.11, 0.06, BRASS(), px, 2.8, fz + 0.76, 10)
        );
      }
      g.add(
        box(2.15, 2.15, 0.12, WOOD_DARK(), cx, 0.52, fz + 0.04),
        box(0.08, 2.15, 0.15, BRASS(), cx, 0.52, fz + 0.06)
      );
      const pl = new THREE.PointLight(0xffcb7a, 2.6, 12, 1.5);
      pl.position.set(cx, 2.5, fz + 0.85);
      g.add(pl);
      const s = plaque('Concert Hall', 3.5, { bg: '#1a202c', fg: '#fff6e0', bar: '#f6cf74', sub: 'Eden Civic Orchestra' });
      s.position.set(cx, 3.52, fz + 1.02);
      g.add(s);
      break;
    }

    case 'hall_of_names': {
      // Memorial Garden & Hall of Names: south_memorial_stone monoliths, glowing gold bands, candle & amber uplighting
      const W = w - 0.2, D = d - 0.2;
      g.add(
        box(W + 0.34, 0.22, D + 0.34, STONE(), cx, 0, cz),
        box(W - 0.28, 0.14, D - 0.28, mat(0xe6e2d8, { roughness: 0.78 }), cx, 0.22, cz)
      );
      const wallH = 2.72;
      // Back sanctuary monolith wall + recessed amber uplight bar at its base
      g.add(
        box(W - 0.6, wallH, 0.5, STONE_DARK(), cx, 0.36, cz - D / 2 + 0.55),
        box(W - 0.5, 0.14, 0.62, CLAD(), cx, 0.36 + wallH, cz - D / 2 + 0.55),
        box(W - 1.2, 0.05, 0.06, GOLD_LIT(), cx, 0.38, cz - D / 2 + 0.84, false)
      );
      // Twin flanking inscription monolith wings with gold etching & amber base uplight bars
      for (const sx of [-1, 1]) {
        const wx = cx + sx * (W / 2 - 0.55);
        g.add(
          box(0.48, wallH - 0.28, D - 1.4, STONE_DARK(), wx, 0.36, cz + 0.1),
          box(0.58, 0.12, D - 1.3, CLAD(), wx, 0.36 + wallH - 0.28, cz + 0.1),
          box(0.05, 0.05, D - 1.8, GOLD_LIT(), wx - sx * 0.28, 0.38, cz + 0.1, false)
        );
        for (let r = 0; r < 4; r++) {
          g.add(box(0.04, 0.055, D - 2.0, GOLD_LIT(), wx - sx * 0.25, 1.02 + r * 0.38, cz + 0.1, false));
        }
      }
      // Open memorial colonnade sky-frame overhead
      for (const sx of [-1, 1]) {
        g.add(cyl(0.14, 0.16, 3.45, CLAD(), cx + sx * (W / 2 - 0.6), 0.36, cz + D / 2 - 0.55, 12));
      }
      g.add(
        box(W - 0.8, 0.16, 0.28, CLAD(), cx, 3.75, cz + D / 2 - 0.55),
        box(W - 1.2, 0.05, 0.06, TEAL(), cx, 3.7, cz + D / 2 - 0.4, false)
      );
      // Central Ninefold Registry monolith stele
      g.add(
        box(2.6, 0.28, 1.35, STONE(), cx, 0.36, cz - 0.25),
        box(1.96, 2.3, 0.36, STONE_DARK(), cx, 0.64, cz - 0.35),
        box(2.04, 0.1, 0.42, CLAD(), cx, 2.94, cz - 0.35),
        box(1.75, 0.06, 0.4, TEAL(), cx, 2.92, cz - 0.35, false)
      );
      const reg = plaque('Hall of Names', 2.4, { bg: '#20262e', fg: '#f8f0dc', bar: '#cfa652', sub: 'Ninefold Registry' });
      reg.position.set(cx, 2.08, cz - 0.14);
      g.add(reg);
      // Twin eternal warm candle braziers + soft candle cluster at stele base
      for (const sx of [-1, 1]) {
        const bx = cx + sx * 1.92, bz = cz + D / 2 - 0.88;
        g.add(
          cyl(0.22, 0.28, 0.66, STONE_DARK(), bx, 0.36, bz, 10),
          cyl(0.25, 0.25, 0.05, BRASS(), bx, 1.02, bz, 10),
          ball(0.12, WARM(), bx, 1.18, bz, 0.85, 1.45, 0.85)
        );
      }
      for (let i = -2; i <= 2; i++) {
        const cx0 = cx + i * 0.32, ch = 0.12 + (Math.abs(i) % 2) * 0.06;
        g.add(
          cyl(0.035, 0.038, ch, mat(0xf4eee0, { roughness: 0.7 }), cx0, 0.64, cz + 0.18, 8),
          ball(0.032, WARM(), cx0, 0.64 + ch + 0.03, cz + 0.18, 0.8, 1.4, 0.8)
        );
      }
      const pl = new THREE.PointLight(0xffb866, 2.4, 11, 1.6);
      pl.position.set(cx, 1.9, cz + 0.6);
      g.add(pl);
      break;
    }

    case 'hover_gate': {
      // Sleek aerodynamic glowing teal hover-board start/finish arch spanning the 3-tile north promenade (open middle!)
      const span = d + 0.28;
      const H = 3.25;
      for (const sz of [-1, 1]) {
        const pz = cz + sz * (span / 2);
        g.add(
          box(0.54, 0.28, 0.5, SLATE(), cx, 0, pz),
          box(0.32, H, 0.3, CLAD(), cx, 0.28, pz),
          // Recessed vertical neon-teal channels on both inner & side faces
          box(0.36, H - 0.55, 0.06, TEAL(), cx, 0.52, pz - sz * 0.15, false),
          box(0.06, H - 0.75, 0.14, TEAL(), cx + 0.16, 0.62, pz, false),
          box(0.06, H - 0.75, 0.14, TEAL(), cx - 0.16, 0.62, pz, false)
        );
      }
      // Chamfered overhead timing gantry & dual glowing light bars
      g.add(
        box(0.46, 0.34, span + 0.56, CLAD(), cx, H + 0.15, cz),
        box(0.5, 0.06, span + 0.3, TEAL(), cx, H + 0.48, cz, false),
        box(0.5, 0.065, span + 0.22, GOLD_LIT(), cx, H + 0.12, cz, false)
      );
      const s = plaque('Hover Trial', 2.3, { bg: '#0e1d26', fg: '#9ff4ff', bar: '#3fd6c6', sub: 'Commons Loop' });
      s.rotation.y = Math.PI / 2;
      s.position.set(cx + 0.26, H + 0.33, cz);
      g.add(s);
      // Glowing teal start/finish line + crisp chevron bars flush on the pavement
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, d - 0.12),
        new THREE.MeshBasicMaterial({ color: 0x3fd6c6, transparent: true, opacity: 0.82, depthWrite: false })
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(cx, 0.03, cz);
      g.add(line);
      for (const dz of [-0.75, 0, 0.75]) {
        const bar = new THREE.Mesh(
          new THREE.PlaneGeometry(0.42, 0.14),
          new THREE.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.7, depthWrite: false })
        );
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(cx + 0.38, 0.035, cz + dz);
        g.add(bar);
      }
      const pl = new THREE.PointLight(0x4ff0e0, 1.8, 7, 1.6);
      pl.position.set(cx, H - 0.2, cz);
      g.add(pl);
      break;
    }

    case 'south_viewport': {
      // Panoramic Southern End-Cap Starlight Viewport: deep starfield glass wall with subtle nebula & Earthlight glow
      const L = w;
      const starM = starlightGlassMat();
      g.add(
        box(L, 0.32, 0.56, SLATE(), cx, 0, cz),
        box(L, 0.055, 0.1, TEAL(), cx, 0.32, cz - 0.25, false),
        box(L - 0.08, 0.96, 0.08, starM, cx, 0.34, cz, false),
        box(L, 0.09, 0.2, ALLOY(), cx, 1.28, cz),
        box(L, 0.03, 0.05, TEAL(), cx, 1.25, cz - 0.1, false)
      );
      const n = Math.max(2, Math.round(L / 2) + 1);
      for (let i = 0; i < n; i++) {
        const px = cx - L / 2 + 0.15 + (i / (n - 1)) * (L - 0.3);
        g.add(
          box(0.14, 1.32, 0.24, ALLOY(), px, 0, cz),
          box(0.16, 0.06, 0.16, TEAL(), px, 1.34, cz, false)
        );
      }
      break;
    }
  }
  return g;
}
