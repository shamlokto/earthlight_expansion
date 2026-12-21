// Sato's Harvest: the Underdeck Commons from outside (2026-12-21; docs/FARM.md §31). The pieces the General and Sato build on
// the Lower deck: the storm shelter's fittings in the old enclave, the night market's stalls and lantern strings in the
// gallery, and the duckboards that tidy the catacombs and the Sump. Like estate.js, the origin of each piece is the middle of
// its first tile and the front faces +z (south, towards the camera). Lanterns are lit shapes, not real lights (world.js
// lightUnder owns the few real ones).
import * as THREE from 'three';

const M = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o })); return M.get(k); };
const lit = (c, i = 1.3) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.5 });
const WOOD = () => mat(0x9a6b3f, { roughness: 0.8 }), WOOD2 = () => mat(0x7a5230, { roughness: 0.85 }), STEEL = () => mat(0x8f989f, { roughness: 0.4, metalness: 0.5 }), DARK = () => mat(0x2a3038, { roughness: 0.5 });
function box(w, h, d, m, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = shadow; o.receiveShadow = true; return o; }
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 12) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = true; return o; }
function ball(r, m, x, y, z, sy = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), m); o.position.set(x, y, z); o.scale.y = sy; return o; }
const GLOW = [0xffc46a, 0xff8a70, 0x7fe0d0, 0xf6e27a, 0xc9a7f2];

export const COMMONS_KINDS = new Set(['survey_mark', 'market_stall', 'lantern_string', 'locker_row', 'supply_shelf', 'shelter_table', 'market_banner', 'duckboard', 'yard_glow', 'glowcap_post', 'lab_bench', 'growth_rack', 'feast_table', 'fair_arch']);
export function commonsProp(kind, o = {}) {
  if (!COMMONS_KINDS.has(kind)) return null;
  const g = new THREE.Group(), w = o.w || 1, d = o.d || 1, cx = (w - 1) / 2, cz = (d - 1) / 2;
  switch (kind) {
    case 'survey_mark': {                                  // a chalk cross on the deck and a striped ranging pole
      for (const r of [0.78, -0.78]) { const b = box(0.7, 0.012, 0.07, mat(0xf4f1e6, { roughness: 1 }), 0, 0.01, 0, false); b.rotation.y = r; g.add(b); }
      g.add(cyl(0.025, 0.025, 1.3, mat(0xf4f1e6), 0.3, 0, -0.3, 8)); for (let i = 0; i < 3; i++) g.add(cyl(0.028, 0.028, 0.2, mat(0xd04838), 0.3, 0.15 + i * 0.42, -0.3, 8));
      g.add(box(0.2, 0.14, 0.01, lit(0xffd76a, 0.8), 0.3, 1.3, -0.3, false));
      break;
    }
    case 'market_stall': {                                 // a timber stall: a counter of goods, a striped awning on four posts, lanterns under it
      const C = o.tint || 0xc8372d, A = mat(C, { roughness: 0.85 }), B = mat(0xf2ead8, { roughness: 0.85 }), L = w - 0.2;
      g.add(box(L, 0.86, 0.7, WOOD(), cx, 0, cz + 0.1), box(L + 0.1, 0.05, 0.8, WOOD2(), cx, 0.86, cz + 0.1), box(L, 1.0, 0.06, WOOD2(), cx, 0, cz - 0.55));
      for (const sx of [-1, 1]) for (const sz of [-0.55, 0.5]) g.add(box(0.07, 2.2, 0.07, WOOD2(), cx + sx * (L / 2 - 0.04), 0, cz + sz));
      for (let i = 0; i < w * 2; i++) { const s = box(L / (w * 2), 0.05, 1.5, i % 2 ? A : B, cx - L / 2 + (i + 0.5) * L / (w * 2), 0, 0); s.rotation.x = 0.22; s.position.set(cx - L / 2 + (i + 0.5) * L / (w * 2), 2.22, cz); g.add(s); }
      for (let i = 0; i < w * 2; i++) g.add(box(L / (w * 2), 0.16, 0.03, i % 2 ? A : B, cx - L / 2 + (i + 0.5) * L / (w * 2), 1.92, cz + 0.76, false));
      const r = (i) => ((Math.sin((C % 97) * 12.9 + i * 78.2) * 43758.5) % 1 + 1) % 1;
      for (let i = 0; i < w * 3; i++) { const x = cx - L / 2 + 0.25 + i * (L - 0.5) / (w * 3 - 1), c = [0xe0483a, 0xf2b84b, 0x7fc66a, 0x8fb4d8, 0xc9a7f2, 0xf4f1e6][Math.floor(r(i) * 6)]; g.add(r(i + 9) > 0.5 ? box(0.2, 0.14 + r(i + 3) * 0.14, 0.2, mat(c, { roughness: 0.7 }), x, 0.91, cz + 0.1 + (r(i + 5) - 0.5) * 0.3) : ball(0.11, mat(c, { roughness: 0.6 }), x, 1.0, cz + 0.1 + (r(i + 5) - 0.5) * 0.3)); }
      for (const sx of [-0.6, 0, 0.6]) { const x = cx + sx * (L / 2 - 0.2); g.add(box(0.012, 0.3, 0.012, DARK(), x, 1.75, cz + 0.45, false), ball(0.11, lit(o.own ? 0xffe08a : 0xffc46a, 1.6), x, 1.68, cz + 0.45, 1.2)); }
      if (o.own) g.add(box(0.7, 0.24, 0.03, mat(0x2a3038), cx, 1.1, cz - 0.5), box(0.6, 0.14, 0.01, lit(0xffe08a, 1.2), cx, 1.15, cz - 0.48, false));
      break;
    }
    case 'lantern_string': {                               // a sagging line of coloured lanterns across the hall, well above head height
      const n = w * 2, y0 = 2.9; let px = -0.4, py = y0;
      for (let i = 0; i <= n; i++) { const x = -0.4 + i * (w - 0.2) / n, y = y0 - Math.sin(((i % 6) / 6) * Math.PI) * 0.3; const seg = box(Math.hypot(x - px, y - py) + 0.01, 0.012, 0.012, DARK(), (x + px) / 2, (y + py) / 2, 0, false); seg.rotation.z = Math.atan2(y - py, x - px); if (i) g.add(seg); px = x; py = y;
        if (i % 6 === 0) g.add(cyl(0.035, 0.045, 3.0, STEEL(), x, 0, 0, 8)); else g.add(ball(0.1, lit(GLOW[i % GLOW.length], 1.5), x, y - 0.14, 0, 1.25), box(0.05, 0.03, 0.05, DARK(), x, y - 0.04, 0, false)); }
      break;
    }
    case 'locker_row': {                                   // steel lockers down a wall (runs north to south, doors to the west)
      for (let i = 0; i < d; i++) { g.add(box(0.5, 1.8, 0.92, mat(i % 2 ? 0x5f7f96 : 0x6f8fa6, { roughness: 0.5, metalness: 0.3 }), 0.2, 0, i), box(0.02, 0.5, 0.04, STEEL(), -0.06, 0.9, i + 0.3), box(0.02, 0.12, 0.3, DARK(), -0.06, 1.5, i, false)); }
      break;
    }
    case 'supply_shelf': {                                 // open shelving of blankets, tins and lamps (north to south, facing east)
      const L = d - 0.1; for (const sz of [-1, 1]) g.add(box(0.5, 1.7, 0.05, STEEL(), -0.2, 0, cz + sz * L / 2));
      for (let r = 0; r < 4; r++) { g.add(box(0.5, 0.04, L, WOOD(), -0.2, 0.1 + r * 0.45, cz)); for (let i = 0; i < d * 2; i++) { const z = cz - L / 2 + 0.25 + i * (L - 0.5) / Math.max(1, d * 2 - 1), c = [0xc8372d, 0xf2ead8, 0x6f8fa6, 0xf2b84b, 0x7fa56a][(i + r * 2) % 5]; g.add(r % 2 ? box(0.36, 0.2, 0.3, mat(c, { roughness: 0.95 }), -0.2, 0.14 + r * 0.45, z) : cyl(0.1, 0.1, 0.22, mat(c, { roughness: 0.5, metalness: 0.3 }), -0.2, 0.14 + r * 0.45, z, 10)); } }
      break;
    }
    case 'shelter_table': {                                // a long plank table with benches, a kettle and mugs
      const L = w - 0.3; g.add(box(L, 0.07, 0.8, WOOD(), cx, 0.72, 0)); for (const sx of [-1, 1]) g.add(box(0.08, 0.72, 0.7, WOOD2(), cx + sx * (L / 2 - 0.2), 0, 0));
      for (const sz of [-0.75, 0.75]) g.add(box(L, 0.06, 0.28, WOOD(), cx, 0.42, sz), box(0.06, 0.42, 0.24, WOOD2(), cx - L / 2 + 0.2, 0, sz), box(0.06, 0.42, 0.24, WOOD2(), cx + L / 2 - 0.2, 0, sz));
      g.add(cyl(0.13, 0.15, 0.2, mat(0x3f6fa8, { roughness: 0.4, metalness: 0.4 }), cx, 0.79, 0, 12), ball(0.1, lit(0xffc46a, 1.4), cx + 0.9, 0.95, 0, 1.3), box(0.14, 0.05, 0.14, DARK(), cx + 0.9, 0.79, 0));
      for (let i = 0; i < 4; i++) g.add(cyl(0.05, 0.045, 0.1, mat(0xf2ead8), cx - 0.8 + i * 0.35 + (i > 1 ? 0.5 : 0), 0.79, i % 2 ? 0.2 : -0.2, 8));
      break;
    }
    case 'market_banner': {                                // a painted board on two posts: NIGHT MARKET
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#2a2233'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#ffc46a'; x.lineWidth = 6; x.strokeRect(8, 8, 496, 112);
      x.font = 'bold 56px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffe2a8'; x.fillText('NIGHT MARKET', 256, 54); x.font = '24px Georgia, serif'; x.fillStyle = '#ffc46a'; x.fillText('Friday · Saturday · from six', 256, 100);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, w * 0.95 / 4), new THREE.MeshBasicMaterial({ map: t })); p.position.set(cx, 1.75, 0.04); g.add(p, box(w * 0.98, w * 0.25, 0.06, WOOD2(), cx, 1.75 - w * 0.125, 0));
      for (const sx of [-1, 1]) g.add(box(0.08, 2.1, 0.08, WOOD2(), cx + sx * (w / 2 - 0.1), 0, 0), ball(0.1, lit(0xffc46a, 1.6), cx + sx * (w / 2 - 0.1), 2.2, 0, 1.2));
      break;
    }
    case 'yard_glow': case 'glowcap_post': {                // a glowcap lamp: a glass bell of living mushrooms on a short post; needs no wire
      const TEAL = lit(0x6fe8d8, 1.8), GLASS = mat(0xcfeee8, { transparent: true, opacity: 0.28, roughness: 0.1 });
      g.add(cyl(0.16, 0.2, 0.1, DARK(), 0, 0, 0, 10), cyl(0.045, 0.055, 0.9, STEEL(), 0, 0.1, 0, 8), cyl(0.2, 0.16, 0.08, WOOD2(), 0, 1.0, 0, 10));
      for (const [x, z, h, r] of [[0, 0, 0.26, 0.09], [0.09, 0.04, 0.17, 0.065], [-0.08, 0.06, 0.2, 0.07], [0.02, -0.09, 0.14, 0.055]]) g.add(cyl(0.018, 0.022, h, mat(0xe8f6f0), x, 1.08, z, 6), ball(r, TEAL, x, 1.08 + h, z, 0.6));
      const bell = ball(0.24, GLASS, 0, 1.24, 0, 1.25); bell.castShadow = false; g.add(bell);
      if (kind === 'yard_glow') { const pl = new THREE.PointLight(0x7fe8d8, 0, 8, 1.6); pl.position.y = 1.3; g.add(pl); g.userData.lamp = pl; }
      break;
    }
    case 'lab_bench': {                                    // the lab's bench: sample trays, a microscope, flasks
      const L = w - 0.15; g.add(box(L, 0.06, 0.7, mat(0xe8ecee, { roughness: 0.3 }), cx, 0.84, 0)); for (const sx of [-1, 1]) g.add(box(0.06, 0.84, 0.62, STEEL(), cx + sx * (L / 2 - 0.05), 0, 0));
      g.add(box(L - 0.2, 0.04, 0.5, STEEL(), cx, 0.3, 0), box(0.22, 0.05, 0.2, DARK(), cx - L / 2 + 0.3, 0.9, 0), cyl(0.03, 0.03, 0.3, DARK(), cx - L / 2 + 0.3, 0.95, -0.06, 6), cyl(0.05, 0.035, 0.1, STEEL(), cx - L / 2 + 0.3, 1.2, 0, 8));
      for (let i = 0; i < 3; i++) g.add(cyl(0.05, 0.07, 0.16, mat([0x7fe0d0, 0xf2b84b, 0xc9a7f2][i], { transparent: true, opacity: 0.75, roughness: 0.15 }), cx + 0.05 + i * 0.2, 0.9, -0.15, 8));
      g.add(box(0.5, 0.05, 0.34, WOOD(), cx + L / 2 - 0.4, 0.9, 0.08)); for (let i = 0; i < 6; i++) g.add(ball(0.045, mat([0xd04838, 0xe8e0c8, 0xf2b84b][i % 3]), cx + L / 2 - 0.58 + (i % 3) * 0.17, 0.99, i < 3 ? 0 : 0.16));
      break;
    }
    case 'growth_rack': {                                  // three lit shelves of seedlings
      for (const sx of [-0.4, 0.4]) for (const sz of [-0.3, 0.3]) g.add(box(0.04, 1.9, 0.04, STEEL(), sx, 0, sz));
      for (let r = 0; r < 3; r++) { const y = 0.35 + r * 0.55; g.add(box(0.86, 0.04, 0.66, DARK(), 0, y, 0), box(0.8, 0.02, 0.05, lit(0xd8a8f8, 1.6), 0, y + 0.47, 0, false)); for (let i = 0; i < 6; i++) g.add(cyl(0.03, 0.02, 0.1 + ((i * 7 + r) % 3) * 0.05, mat(0x6fbf58), -0.3 + (i % 3) * 0.3, y + 0.04, i < 3 ? -0.15 : 0.15, 5)); }
      break;
    }
    case 'feast_table': {                                  // the fair's long table: a cloth, pots, loaves and candles
      const L = w - 0.2; g.add(box(L, 0.06, 0.9, WOOD(), cx, 0.74, 0), box(L + 0.1, 0.02, 0.6, mat(0xb83a34, { roughness: 0.9 }), cx, 0.8, 0, false)); for (const sx of [-1, 1]) g.add(box(0.08, 0.74, 0.8, WOOD2(), cx + sx * (L / 2 - 0.2), 0, 0));
      const n = Math.max(3, Math.round(L * 1.6)); for (let i = 0; i < n; i++) { const x = cx - L / 2 + 0.3 + i * (L - 0.6) / (n - 1), k = i % 4;
        if (k === 0) g.add(cyl(0.16, 0.13, 0.16, mat(0x4a4f58, { metalness: 0.5, roughness: 0.4 }), x, 0.82, 0, 10), cyl(0.14, 0.14, 0.02, mat(0xd98a3a), x, 0.96, 0, 10));
        else if (k === 1) g.add(ball(0.13, mat(0xc98a4a, { roughness: 0.9 }), x, 0.9, 0.05, 0.6), ball(0.1, mat(0xd89a58, { roughness: 0.9 }), x + 0.12, 0.88, -0.12, 0.6));
        else if (k === 2) g.add(cyl(0.2, 0.2, 0.025, mat(0xf2ead8), x, 0.82, 0, 12), ball(0.07, mat(0xd04838), x - 0.05, 0.9, 0), ball(0.07, mat(0x7fc66a), x + 0.07, 0.9, 0.03), ball(0.06, mat(0xf2b84b), x, 0.9, -0.08));
        else g.add(cyl(0.025, 0.025, 0.22, mat(0xf4f1e6), x, 0.82, 0, 6), ball(0.04, lit(0xffd98a, 2), x, 1.08, 0, 1.4)); }
      break;
    }
    case 'fair_arch': {                                    // a lantern arch across the gallery
      const span = w - 0.3; for (const sx of [-1, 1]) g.add(cyl(0.07, 0.09, 3.2, WOOD2(), cx + sx * span / 2, 0, 0, 8));
      g.add(box(span + 0.3, 0.12, 0.12, WOOD2(), cx, 3.1, 0), box(span * 0.6, 0.5, 0.05, mat(0x2f3a5c, { roughness: 0.8 }), cx, 3.25, 0.06, false), box(span * 0.5, 0.08, 0.02, lit(0xffe08a, 1.2), cx, 3.46, 0.1, false));
      const n = Math.round(span * 1.5); for (let i = 0; i <= n; i++) { const x = cx - span / 2 + i * span / n; g.add(box(0.012, 0.25, 0.012, DARK(), x, 2.85, 0, false), ball(0.13, lit(GLOW[i % GLOW.length], 1.6), x, 2.76, 0, 1.3)); }
      break;
    }
    case 'duckboard': {                                    // a slatted timber walkway laid over the damp floor
      const along = d >= w, n = Math.round((along ? d : w) / 0.34), L = (along ? d : w) - 0.1;
      for (const s of [-0.3, 0.3]) g.add(along ? box(0.08, 0.05, L, WOOD2(), cx + s, 0, cz, false) : box(L, 0.05, 0.08, WOOD2(), cx, 0, cz + s, false));
      for (let i = 0; i < n; i++) { const t = -L / 2 + 0.15 + i * (L - 0.3) / Math.max(1, n - 1); g.add(along ? box(0.8, 0.035, 0.26, WOOD(), cx, 0.05, cz + t, false) : box(0.26, 0.035, 0.8, WOOD(), cx + t, 0.05, cz, false)); }
      break;
    }
  }
  return g;
}
