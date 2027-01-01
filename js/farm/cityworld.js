// Sato's Harvest: the Old World city ruins (2026-11-20). Art slots for the city's props and its creatures, and the
// procedural stand-ins drawn when the art pack has no model for a slot yet (world.js merges CITY_PROPS into its prop
// table and asks cityProp for anything it has no case for). Soft, toy-like shapes: the ruins are sad, not grim, and
// the creatures are pests with glowing eyes, not horrors. No readable text anywhere.
import * as THREE from 'three';
import { buildHyperionKaiJet } from './kai_fx.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
const glow = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; return o; }
function cyl(r0, r1, h, m, x = 0, y = 0, z = 0, seg = 12) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; return o; }
function ball(r, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
const hashOf = (o) => (((o.seed || 0) * 2654435761) >>> 0) / 4294967296;

// kind → { model, h, fit, face, hover, turn } as in world.js PROPS. The towers stretch to their footprint (o.w × o.d,
// height o.hgt); the bus is a 1 × 3 footprint.
export const CITY_PROPS = {
  ruin_tower: { model: 'ruin_tower', h: 3.2, fit: 'box' },
  ruin_car: { model: 'ruin_car', h: 0.75, fit: 'foot' },
  ruin_bus: { model: 'ruin_bus', h: 1.3, fit: 'stretch' },
  ruin_rubble: { model: 'ruin_rubble', h: 0.8, maxW: 0.95 },
  ruin_debris: { h: 0.6 },
  ruin_billboard: { model: 'ruin_billboard', h: 2.2, fit: 'foot' },
  ruin_locker: { model: 'ruin_locker', h: 1.4, fit: 'foot' },
  ruin_vault: { model: 'ruin_vault', h: 1.7, fit: 'foot' },
  shop_counter: { model: 'shop_counter', h: 1.0, fit: 'foot' },
  toxic_pool: { model: 'toxic_pool', h: 0.15, maxW: 1, soft: true },   // flat (0.106 high per unit of width): one tile across
  rad_hound: { model: 'rad_hound', h: 0.7, turn: true },
  glow_slime: { model: 'glow_slime', h: 0.6, turn: true },
  rust_crawler: { model: 'rust_crawler', h: 0.6, turn: true },
  smog_wraith: { model: 'smog_wraith', h: 1.0, hover: 0.9, turn: true },   // the model's tail touches y = 0: lifted 0.45 here, and main.js bobs it
  spore_brute: { model: 'spore_brute', h: 1.6, turn: true },
  scrap_drone: { model: 'scrap_drone', h: 0.55, maxW: 0.9, turn: true }, ash_stalker: { model: 'ash_stalker', h: 0.7, maxW: 1.3, turn: true },
  tunnel_maw: { h: 0.8, turn: true }, bile_spitter: { h: 0.8, turn: true }, hive_carrier: { h: 0.9, turn: true }, spore_nest: { h: 1.3 }, siege_warden: { h: 3.0, turn: true },   // 2026-12-21: built here (no models yet)
  rad_scorpion: { h: 0.9, turn: true }, plasma_wasp: { h: 0.75, hover: 1.1, turn: true }, irradiated_goliath: { h: 1.7, turn: true }, void_sentinel: { h: 1.4, hover: 1.2, turn: true },
  ashfall_broodmother: { h: 2.8, turn: true }, iron_leviathan: { h: 2.8, turn: true }, rad_mantis: { h: 2.9, turn: true }, rail_colossus: { h: 3.2, turn: true }, mire_hydra: { h: 2.9, turn: true },
  wraith_matriarch: { h: 3.0, hover: 1.0, turn: true }, sky_reaper: { h: 2.6, hover: 1.8, turn: true }, slag_juggernaut: { h: 3.3, turn: true }, zero_warden: { h: 3.4, turn: true }, radiation_overlord: { h: 3.8, turn: true },
  relay_pylon: { h: 2.5 }, chimera_runner: { h: 1.05, turn: true }, bio_artillery: { h: 1.35, turn: true },
  spore_mortar: { h: 1.25, turn: true }, volt_stalker: { h: 0.95, turn: true }, iron_mantis: { h: 1.55, turn: true },
  cryo_leech: { h: 1.0, hover: 1.3, turn: true }, bio_berserker: { h: 2.05, turn: true }, gantry_sniper: { h: 1.15, hover: 1.5, turn: true },
  collar_leviathan: { h: 3.4, turn: true }, mire_stalker_boss: { h: 3.0, turn: true }, brood_baron: { h: 3.3, turn: true }, volt_reaper: { h: 3.1, hover: 1.6, turn: true }, beacon_behemoth: { h: 3.6, turn: true },
  chimera_hound: { h: 3.1, turn: true }, gel_hydra: { h: 3.4, turn: true }, razor_mantis: { h: 3.2, hover: 1.3, turn: true }, proving_goliath: { h: 3.6, turn: true }, chimera_warden: { h: 3.9, turn: true },
  armored_rail_beast: { h: 3.5, turn: true }, cryo_wraith: { h: 3.3, hover: 1.4, turn: true }, forge_colossus: { h: 3.8, turn: true }, spire_matriarch: { h: 3.7, hover: 1.2, turn: true }, cryo_scorpion_prime: { h: 4.0, turn: true },
  gantry_titan: { h: 3.9, turn: true }, trench_leviathan: { h: 3.9, turn: true }, ignition_reaper: { h: 3.6, hover: 1.8, turn: true }, exodus_guard: { h: 4.1, turn: true }, project_exodus: { h: 4.6, turn: true },
  scrap_titan: { model: 'scrap_titan', h: 2.6, maxW: 2.0, turn: true }, dragon_battery: { model: 'dragon_battery', h: 1.3, maxW: 1.5, turn: true },   // 2026-11-23
  searched_mark: { h: 0.2 },
  spot_glint: { h: 0.4, hover: 0.5 },   // the sparkle over a treasure spot not yet searched (gold for safes and the vault)
  camp_spot: { h: 0.4 }, camp: { model: 'camp', h: 1.3, maxW: 2.2, fire: [0.2, 0.6, 0.5] }, pallas_jet: { model: 'pallas_jet', h: 1.0, maxW: 2.2 }, hyperion_jet: { model: 'pallas_jet', h: 1.08, maxW: 2.4, reskin: [0x3ce08e, 0x0b3a22, 0x6effb0] }, hyperion_kai_jet: { h: 1.12, maxW: 2.6 }, lobster_kai: { model: 'pallas_jet', h: 0.98, maxW: 2.35, reskin: [0xe83b42, 0x420b0e, 0xff5a4a] },   // safe spots, a built camp, Pallas, Hyperion, Hyperion Kai & Rell's Lobster Kai (FS-41K)
};
export const CITY_MONSTER_KINDS = new Set([
  'rad_hound', 'glow_slime', 'rust_crawler', 'smog_wraith', 'spore_brute', 'scrap_drone', 'ash_stalker', 'scrap_titan', 'tunnel_maw', 'bile_spitter', 'hive_carrier', 'spore_nest', 'siege_warden',
  'rad_scorpion', 'plasma_wasp', 'irradiated_goliath', 'void_sentinel',
  'ashfall_broodmother', 'iron_leviathan', 'rad_mantis', 'rail_colossus', 'mire_hydra', 'wraith_matriarch', 'sky_reaper', 'slag_juggernaut', 'zero_warden', 'radiation_overlord',
  'relay_pylon', 'chimera_runner', 'bio_artillery',
  'spore_mortar', 'volt_stalker', 'iron_mantis', 'cryo_leech', 'bio_berserker', 'gantry_sniper',
  'collar_leviathan', 'mire_stalker_boss', 'brood_baron', 'volt_reaper', 'beacon_behemoth',
  'chimera_hound', 'gel_hydra', 'razor_mantis', 'proving_goliath', 'chimera_warden',
  'armored_rail_beast', 'cryo_wraith', 'forge_colossus', 'spire_matriarch', 'cryo_scorpion_prime',
  'gantry_titan', 'trench_leviathan', 'ignition_reaper', 'exodus_guard', 'project_exodus',
]);

let concreteTex = null, glintTex = null;
function concrete() {                                   // a soft grey-beige concrete with stains, made once
  if (concreteTex) return concreteTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#a8a29a'; g.fillRect(0, 0, 64, 64); let s = 7; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,112,104,.35)' : 'rgba(205,198,188,.35)'; g.fillRect(r() * 64, r() * 64, 1 + r() * 3, 1 + r() * 3); }
  g.fillStyle = 'rgba(90,110,80,.25)'; for (let i = 0; i < 4; i++) g.fillRect(r() * 64, 40 + r() * 24, 3 + r() * 6, 24);
  concreteTex = new THREE.CanvasTexture(c); concreteTex.colorSpace = THREE.SRGBColorSpace; concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping; return concreteTex;
}
const PASTEL = [0x9fd8c8, 0xf2b8a0, 0xa8c8ec, 0xe8d890, 0xd8a8c8, 0xb8d8a0];

export function cityProp(kind, o = {}) {
  const g = new THREE.Group(), f = hashOf(o);
  switch (kind) {
    case 'ruin_tower': {                                 // a collapsed tower: a broken concrete block, a window grid, a jagged top, ivy
      const w = o.w || 3, d = o.d || 3, H = o.hgt || 3, cx = (w - 1) / 2, cz = (d - 1) / 2, mat = std({ map: concrete(), color: [0xe8e2d8, 0xd8d0c8, 0xe0d4c4][Math.floor(f * 3)] });
      g.add(box(w - 0.08, H, d - 0.08, mat, cx, 0, cz));
      for (let i = 0; i < Math.min(6, w); i++) { const hh = 0.2 + (((i * 37 + (o.seed || 0)) % 7) / 7) * 1.1; g.add(box(w / Math.min(6, w) - 0.05, hh, d - 0.3, mat, (i + 0.5) * (w / Math.min(6, w)) - 0.5, H, cz + (i % 2 ? 0.1 : -0.1))); }
      const win = std({ color: 0x2c3440, roughness: 0.4 }), lit = std({ color: 0x3a4a3a });
      for (let y = 0.5; y < H - 0.3; y += 0.9) for (let x = 0.3; x < w - 0.3; x += 0.75) { g.add(box(0.36, 0.42, 0.04, (x * 3 + y) % 5 < 1 ? lit : win, x - 0.5, y, cz + d / 2 - 0.02)); if (x < w - 0.5) g.add(box(0.04, 0.42, 0.36, win, cx + w / 2 - 0.02, y, Math.min(d - 0.8, x) - 0.5 + 0.4)); }
      const ivy = std({ color: 0x5f9a48 }); for (let k = 0; k < 3; k++) g.add(box(0.18, H * (0.4 + 0.2 * k), 0.06, ivy, -0.5 + 0.1 + k * 0.4 * (w - 1) / 2, 0, cz + d / 2));
      g.add(box(0.06, 0.6, 0.06, std({ color: 0x8a5a3a, metalness: 0.4 }), cx + 0.3, H + 0.2, cz), box(0.06, 0.5, 0.06, std({ color: 0x8a5a3a, metalness: 0.4 }), cx - 0.4, H + 0.3, cz + 0.3));
      break;
    }
    case 'ruin_car': {                                   // a little rusted hatchback in a faded pastel
      const body = std({ color: PASTEL[Math.floor(f * PASTEL.length)] }), rust = std({ color: 0x9a5a3a }), tyre = std({ color: 0x2a2624 });
      const c = new THREE.Group(); c.add(box(0.92, 0.3, 0.5, body, 0, 0.12), box(0.5, 0.26, 0.46, std({ color: 0x46525e, roughness: 0.3 }), -0.05, 0.42), box(0.3, 0.04, 0.2, rust, 0.2, 0.42, 0.1));
      for (const [x, z] of [[-0.3, -0.24], [0.3, -0.24], [-0.3, 0.24], [0.3, 0.24]]) { const t = cyl(0.12, 0.12, 0.08, tyre, x, 0, z, 10); t.rotation.x = Math.PI / 2; t.position.y = 0.12; c.add(t); }
      c.rotation.y = f * 6.28; g.add(c); break;
    }
    case 'ruin_bus': {                                   // a rusted city bus along a 1 × 3 footprint
      const d = o.d || 3, cz = (d - 1) / 2, body = std({ color: f < 0.5 ? 0xe8c860 : 0x7ac0b8 }), dark = std({ color: 0x3a4652, roughness: 0.3 });
      g.add(box(0.9, 1.0, d - 0.15, body, 0, 0.12, cz), box(0.92, 0.32, d - 0.4, dark, 0, 0.62, cz), box(0.8, 0.05, d - 0.3, std({ color: 0x6f9a48 }), 0, 1.12, cz));
      for (const z of [0.2, d - 1.2]) for (const x of [-0.45, 0.45]) { const t = cyl(0.16, 0.16, 0.1, std({ color: 0x2a2624 }), x, 0, z, 10); t.rotation.z = Math.PI / 2; t.position.y = 0.16; g.add(t); }
      break;
    }
    case 'ruin_rubble': {                                // a pile worth searching: broken concrete, bricks, a girder, a glint
      const st = std({ map: concrete() }), brick = std({ color: 0xa8664c });
      g.add(ball(0.4, st, 0, 0.18, 0, 1, 0.6, 1), ball(0.28, st, 0.28, 0.15, 0.18, 1, 0.7, 1), ball(0.22, brick, -0.3, 0.12, -0.08), box(0.6, 0.06, 0.1, std({ color: 0x8a5a3a, metalness: 0.4 }), 0.05, 0.36, 0));
      const s = ball(0.05, glow(0xffe08a), 0.12, 0.45, 0.2); s.castShadow = false; s.userData.glint = true; g.add(s); break;
    }
    case 'ruin_debris': {                                // a heap of slabs nobody will sort through
      const st = std({ map: concrete(), color: 0xc8c0b4 });
      for (let i = 0; i < 3; i++) { const b = box(0.5 - i * 0.08, 0.22, 0.4, st, (i - 1) * 0.22, i * 0.12, ((i * 7) % 3 - 1) * 0.12); b.rotation.y = f * 3 + i; b.rotation.z = (i - 1) * 0.25; g.add(b); }
      break;
    }
    case 'ruin_billboard': {                             // a leaning billboard: two posts, blank panels in faded colour blocks
      const post = std({ color: 0x6a5a4a, metalness: 0.3 }); g.add(box(0.08, 1.6, 0.08, post, -0.35), box(0.08, 1.5, 0.08, post, 0.35));
      const p = new THREE.Group(); p.add(box(1.0, 0.6, 0.06, std({ color: 0xe8e0d0 })), box(0.42, 0.45, 0.07, std({ color: PASTEL[Math.floor(f * 6)] }), -0.22, 0.07), box(0.4, 0.2, 0.07, std({ color: PASTEL[(Math.floor(f * 6) + 2) % 6] }), 0.24, 0.33));
      p.position.y = 1.5; p.rotation.z = (f - 0.5) * 0.35; g.add(p); break;
    }
    case 'ruin_locker': {                                // a dented steel locker bank, one door ajar
      const m = std({ color: 0x6f8ca0, metalness: 0.35, roughness: 0.55 });
      for (let i = 0; i < 2; i++) g.add(box(0.36, 1.3, 0.4, m, (i - 0.5) * 0.38, 0, 0), box(0.2, 0.03, 0.01, std({ color: 0x2c3440 }), (i - 0.5) * 0.38, 1.05, 0.21));
      const door = box(0.34, 1.2, 0.03, m, 0, 0.04, 0); door.position.set(0.36, 0.64, 0.3); door.rotation.y = -0.9; g.add(door); break;
    }
    case 'ruin_vault': {                                 // the sealed vault: a round steel door in a concrete frame, a gold glow at its seam
      g.add(box(1.0, 1.6, 0.5, std({ map: concrete() }), 0, 0, -0.1));
      const door = cyl(0.55, 0.55, 0.14, std({ color: 0x9aa4ac, metalness: 0.6, roughness: 0.35 }), 0, 0, 0.18, 24); door.rotation.x = Math.PI / 2; door.position.set(0, 0.85, 0.2); g.add(door);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.03, 8, 32), glow(0xffd36a)); ring.position.set(0, 0.85, 0.26); g.add(ring);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16), std({ color: 0x5a6670, metalness: 0.6 })); wheel.position.set(0, 0.85, 0.3); g.add(wheel); break;
    }
    case 'shop_counter': {                               // a ruined shop counter with a dusty till
      g.add(box(0.95, 0.85, 0.5, std({ color: 0x9a7a5a }), 0, 0, 0), box(1.0, 0.06, 0.58, std({ color: 0x6a5040 }), 0, 0.85, 0), box(0.3, 0.2, 0.25, std({ color: 0x5a6670, metalness: 0.4 }), 0.2, 0.91, 0));
      break;
    }
    case 'toxic_pool': {                                 // bubbles over a glowing lime puddle
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), glow(0x9cff5a, { transparent: true, opacity: 0.55 })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; g.add(disc);
      for (let i = 0; i < 3; i++) { const b = ball(0.05 + i * 0.02, glow(0xd8ff9a, { transparent: true, opacity: 0.8 }), Math.cos(i * 2.1 + f * 6) * 0.22, 0.06, Math.sin(i * 2.1 + f * 6) * 0.22); b.castShadow = false; b.userData.bubble = i; g.add(b); }
      break;
    }
    case 'searched_mark': { const r = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 16), glow(0x7dffb0, { transparent: true, opacity: 0.6, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = 0.05; g.add(r); break; }
    case 'spot_glint': {                                 // a soft bobbing sparkle with a halo, visible from a distance
      const c = o.gold ? 0xffd36a : 0xbff8ff, s = o.gold ? 1.35 : 1;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * s, 0), glow(c)); star.position.y = 1.15; star.castShadow = false; star.userData.spin = true; g.add(star);
      if (!glintTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glintTex = new THREE.CanvasTexture(cv); }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, color: c, transparent: true, opacity: o.gold ? 0.95 : 0.8, depthWrite: false })); halo.scale.setScalar(0.75 * s); halo.position.y = 1.15; g.add(halo);
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.05, 0.9, 6, 1, true), glow(c, { transparent: true, opacity: 0.35, depthWrite: false })); ray.position.y = 0.6; g.add(ray);
      break;
    }
    case 'camp_spot': {                                  // a safe spot: a soft green ring on the ground and a little shield beacon
      const r = new THREE.Mesh(new THREE.RingGeometry(2.7, 2.9, 40), glow(0x7dffb0, { transparent: true, opacity: 0.45, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = 0.04; g.add(r);
      g.add(cyl(0.05, 0.06, 1.1, std({ color: 0x8a98a6, metalness: 0.4 }), 1.2, 0, -1.2, 8), ball(0.11, glow(0x7dffb0), 1.2, 1.18, -1.2));
      if (o.kind === 'bunker') g.add(box(1.4, 0.7, 0.9, std({ color: 0x7a8088, metalness: 0.3 }), -1.1, 0, -1.4), box(0.6, 0.5, 0.05, std({ color: 0x2c3440 }), -1.1, 0, -0.94));
      else if (o.kind === 'rooftop') g.add(box(1.6, 0.25, 1.2, std({ map: concrete() }), -1.1, 0, -1.3), box(0.4, 0.6, 0.4, std({ color: 0x9aa4ac, metalness: 0.4 }), -1.5, 0.25, -1.5));
      else g.add(cyl(0.45, 0.5, 0.35, std({ map: concrete() }), -1.2, 0, -1.2, 14), ball(0.3, std({ color: 0x6fae4c }), -1.2, 0.5, -1.2));
      break;
    }
    case 'camp': {                                       // a built camp: a little tent, a scrap windbreak, a campfire
      const tent = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.95, 4), std({ color: 0xf0a860 })); tent.rotation.y = Math.PI / 4; tent.position.set(-0.6, 0.47, -0.5); tent.castShadow = true; g.add(tent);
      g.add(box(0.3, 0.5, 0.04, std({ color: 0x5a3a24 }), -0.6, 0, -0.04), box(1.4, 0.45, 0.12, std({ color: 0x8a6a50, metalness: 0.3 }), 0.4, 0, -1.2));
      for (let i = 0; i < 6; i++) g.add(ball(0.08, std({ color: 0x8a8580 }), 0.6 + Math.cos(i) * 0.3, 0.05, 0.4 + Math.sin(i) * 0.3));
      const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 7), glow(0xffa040)), f2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 7), glow(0xffe08a)); f1.position.set(0.6, 0.22, 0.4); f2.position.set(0.6, 0.2, 0.4); g.add(f1, f2);
      const pl = new THREE.PointLight(0xffa050, 6, 6, 1.6); pl.position.set(0.6, 0.6, 0.4); g.add(pl); g.userData.fire = [f1, f2];
      break;
    }
    case 'pallas_jet': {                                 // the Pallas folded into its flight form: a white and crimson jet, nose to -Z
      const white = std({ color: 0xf2f0ec, roughness: 0.5 }), red = std({ color: 0x9a1f3a, roughness: 0.5 }), dark = std({ color: 0x2c3440, roughness: 0.3 });
      const body = cyl(0.2, 0.28, 1.6, white, 0, 0, 0, 12); body.rotation.x = Math.PI / 2; body.position.set(0, 0.5, 0); g.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 12), red); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.5, -1.05); g.add(nose);
      g.add(ball(0.16, dark, 0, 0.66, -0.35, 1, 0.7, 1.6));
      const wings = new THREE.Group(); wings.add(box(2.2, 0.05, 0.55, white, 0, 0.45, 0.1), box(0.5, 0.06, 0.3, red, -0.9, 0.46, 0.25), box(0.5, 0.06, 0.3, red, 0.9, 0.46, 0.25)); g.add(wings); g.userData.wings = wings;
      const fin = box(0.05, 0.45, 0.35, red, 0, 0.6, 0.6); g.add(fin, box(0.9, 0.04, 0.25, white, 0, 0.5, 0.7));
      const jet = ball(0.14, glow(0x8ff4ff), 0, 0.5, 0.85); jet.castShadow = false; g.add(jet);
      break;
    }
    case 'hyperion_kai_jet': return buildHyperionKaiJet(o.renderer);
    case 'hyperion_jet': {                               // Hyperion (HU-SN7) flight form: sleek emerald-and-gunmetal forward-swept interceptor, nose to -Z
      const em = std({ color: 0x2ea866, roughness: 0.38, metalness: 0.38 }), dark = std({ color: 0x222933, roughness: 0.35, metalness: 0.55 }), white = std({ color: 0xdce6e2, roughness: 0.42, metalness: 0.25 }), gold = std({ color: 0xe6b84a, roughness: 0.28, metalness: 0.68 }), emGlow = glow(0x6effb0), cyGlow = glow(0x7df4ff);
      const body = cyl(0.15, 0.27, 2.0, dark, 0, 0, 0, 12); body.rotation.x = Math.PI / 2; body.position.set(0, 0.5, 0); g.add(body);
      const spine = box(0.18, 0.12, 1.55, em, 0, 0.6, 0.08); g.add(spine);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.68, 12), em); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.5, -1.32); g.add(nose);
      g.add(ball(0.13, cyGlow, 0, 0.66, -0.45, 0.85, 0.5, 1.9));       // glowing sniper cockpit canopy
      const wings = new THREE.Group();
      wings.add(
        box(2.6, 0.045, 0.46, em, 0, 0.46, 0.12),
        box(2.1, 0.055, 0.12, white, 0, 0.48, 0.02),                    // wing leading stripe
        box(0.65, 0.045, 0.3, dark, -1.1, 0.46, -0.1),                  // forward-swept tips
        box(0.65, 0.045, 0.3, dark, 1.1, 0.46, -0.1),
        box(0.95, 0.04, 0.22, white, 0, 0.48, -0.78)                    // forward canards
      );
      // Twin underwing autolock MG pods + lightning capacitor rails
      for (const s2 of [-0.62, 0.62]) {
        const pod = cyl(0.045, 0.045, 1.05, gold, s2, 0.38, -0.22, 8); pod.rotation.x = Math.PI / 2; wings.add(pod);
        const rail = box(0.03, 0.03, 0.72, cyGlow, s2 * 1.35, 0.49, 0.04); wings.add(rail);
      }
      g.add(wings); g.userData.wings = wings;
      // Twin canted tail stabilizers + twin emerald plasma thrusters
      for (const s2 of [-0.32, 0.32]) {
        const fin = box(0.04, 0.46, 0.4, em, s2, 0.64, 0.66); fin.rotation.z = s2 * 0.62; g.add(fin);
        const thr = ball(0.12, emGlow, s2 * 0.72, 0.48, 1.02); thr.castShadow = false; g.add(thr);
      }
      break;
    }
    case 'lobster_kai': {                                // Rell's FS-41K Lobster Kai ace interceptor (crimson-scarlet pincer wings, dorsal red beam cannon, twin thrusters)
      const crim = std({ color: 0xc8242c, roughness: 0.35, metalness: 0.4 }), dark = std({ color: 0x262b33, roughness: 0.35, metalness: 0.55 }), ivory = std({ color: 0xf4eee4, roughness: 0.4 }), gold = std({ color: 0xf2c230, metalness: 0.65, roughness: 0.25 }), beamG = glow(0xff503c), jetG = glow(0xff9840), canG = glow(0x88f4ff);
      const fuse = cyl(0.14, 0.24, 1.9, crim, 0, 0, 0, 12); fuse.rotation.x = Math.PI / 2; fuse.position.set(0, 0.48, 0); g.add(fuse);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 12), ivory); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.48, -1.25); g.add(nose);
      g.add(ball(0.13, canG, 0, 0.63, -0.35, 0.9, 0.55, 1.8));
      // Swept crimson lobster-pincer wings + white/gold ace stripes + underwing missile pods
      const wings = new THREE.Group();
      wings.add(
        box(2.5, 0.05, 0.5, crim, 0, 0.45, 0.14),
        box(2.2, 0.06, 0.12, ivory, 0, 0.47, 0.04),
        box(0.32, 0.055, 0.95, crim, -1.12, 0.45, -0.25),
        box(0.32, 0.055, 0.95, crim, 1.12, 0.45, -0.25),
        box(0.12, 0.06, 0.5, gold, -1.12, 0.48, -0.45),
        box(0.12, 0.06, 0.5, gold, 1.12, 0.48, -0.45)
      );
      for (const s2 of [-0.68, 0.68]) {
        const pod = cyl(0.065, 0.065, 0.58, dark, s2, 0.34, 0.02, 8); pod.rotation.x = Math.PI / 2; wings.add(pod);
        wings.add(ball(0.055, beamG, s2, 0.34, -0.28));
      }
      g.add(wings); g.userData.wings = wings;
      // Dorsal long-range crimson beam emitter
      const cannon = cyl(0.04, 0.055, 1.25, dark, 0, 0.72, -0.22, 8); cannon.rotation.x = Math.PI / 2; g.add(cannon);
      g.add(ball(0.06, beamG, 0, 0.72, -0.86));
      // Twin tail fins + hot orange-red twin afterburners
      for (const s2 of [-0.28, 0.28]) {
        const fin = box(0.04, 0.42, 0.38, crim, s2, 0.64, 0.68); fin.rotation.z = s2 * 0.55; g.add(fin);
        const nozzle = cyl(0.11, 0.13, 0.34, dark, s2 * 0.85, 0.46, 0.88, 10); nozzle.rotation.x = Math.PI / 2; g.add(nozzle);
        const flame = ball(0.11, jetG, s2 * 0.85, 0.46, 1.08); flame.castShadow = false; g.add(flame);
      }
      break;
    }
    // ---- the creatures: round, a little silly, glowing eyes
    case 'rad_hound': {
      const fur = std({ color: 0xb8a888 }), spot = glow(0xc8ff6a), eye = glow(0xeaff5a);
      g.add(ball(0.24, fur, 0, 0.36, 0, 1.3, 0.9, 1), ball(0.17, fur, 0, 0.5, 0.3), ball(0.05, spot, 0.12, 0.45, -0.1), ball(0.04, spot, -0.1, 0.42, 0.08));
      for (const x of [-0.08, 0.08]) { g.add(ball(0.035, eye, x, 0.55, 0.45)); const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), fur); ear.position.set(x * 1.4, 0.68, 0.28); g.add(ear); }
      for (const [x, z] of [[-0.12, -0.15], [0.12, -0.15], [-0.12, 0.15], [0.12, 0.15]]) g.add(cyl(0.04, 0.04, 0.24, fur, x, 0, z, 6));
      const tail = cyl(0.03, 0.02, 0.25, fur, 0, 0.35, -0.3, 6); tail.rotation.x = -0.8; g.add(tail); break;
    }
    case 'glow_slime': {
      const s = o.small ? 0.6 : 1, jelly = std({ color: 0x8cf0c0, transparent: true, opacity: 0.72, roughness: 0.25, emissive: 0x2a8a5a, emissiveIntensity: 0.5 });
      g.add(ball(0.32 * s, jelly, 0, 0.24 * s, 0, 1.1, 0.78, 1.1), ball(0.11 * s, glow(0xd8ffb0), 0, 0.22 * s, 0));
      for (const x of [-0.09, 0.09]) g.add(ball(0.035 * s, glow(0x1a2a24), x * s, 0.32 * s, 0.28 * s));
      break;
    }
    case 'rust_crawler': {
      const shell = std({ color: 0xb0643a, metalness: 0.3, roughness: 0.6 }), leg = std({ color: 0x5a3424 }), eye = glow(0xffb347);
      const sh = ball(0.32, shell, 0, 0.22, 0, 1.1, 0.6, 1.25); g.add(sh, box(0.04, 0.2, 0.7, std({ color: 0x7a3a24 }), 0, 0.3, 0), ball(0.14, leg, 0, 0.2, 0.36));
      for (const x of [-0.06, 0.06]) g.add(ball(0.035, eye, x, 0.26, 0.48));
      for (let i = 0; i < 6; i++) { const l = cyl(0.02, 0.02, 0.32, leg, 0, 0, 0, 4); l.rotation.z = (i < 3 ? 1 : -1) * 1.0; l.position.set(i < 3 ? 0.3 : -0.3, 0.12, (i % 3 - 1) * 0.22); g.add(l); }
      break;
    }
    case 'smog_wraith': {                                // a floating wisp of toxic smog with a soft face
      const smog = (c, op) => std({ color: c, transparent: true, opacity: op, roughness: 1, depthWrite: false });
      g.add(ball(0.34, smog(0x9a88b0, 0.7), 0, 0.95, 0), ball(0.24, smog(0x7a6a90, 0.55), 0.18, 0.75, -0.08), ball(0.2, smog(0xb0a0c8, 0.5), -0.16, 0.7, 0.05), ball(0.14, smog(0x8a7aa0, 0.4), 0.02, 0.5, -0.1));
      for (const x of [-0.1, 0.1]) g.add(ball(0.045, glow(0xd890ff), x, 1.0, 0.3));
      g.userData.wraith = true; break;
    }
    case 'scrap_drone': {                                // four rotors on rusty arms, one red lens
      const rust = std({ color: 0xa0603a, metalness: 0.4, roughness: 0.6 }), dark = std({ color: 0x3a3632, metalness: 0.5 });
      g.add(ball(0.2, rust, 0, 0.25, 0, 1.2, 0.7, 1.2), ball(0.06, glow(0xff3a2a), 0, 0.22, 0.2));
      for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { g.add(box(0.36, 0.04, 0.05, dark, x / 2, 0.28, z / 2)); g.children.at(-1).rotation.y = Math.atan2(x, z); g.add(cyl(0.16, 0.16, 0.02, std({ color: 0x9aa4ad, transparent: true, opacity: 0.5 }), x, 0.32, z, 10)); }
      break;
    }
    case 'ash_stalker': {                                // a low six-legged lizard, ash-grey, orange spines
      const ash = std({ color: 0x7a7470 }), spine = glow(0xff8a3a), eye = glow(0xffd36a);
      g.add(ball(0.22, ash, 0, 0.26, 0, 0.9, 0.6, 1.8), ball(0.13, ash, 0, 0.28, 0.42, 1, 0.8, 1.3));
      for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 5), spine); sp.position.set(0, 0.42, -0.28 + i * 0.13); g.add(sp); }
      for (const x of [-0.05, 0.05]) g.add(ball(0.025, eye, x, 0.33, 0.55));
      for (let i = 0; i < 6; i++) { const l = cyl(0.025, 0.02, 0.26, ash, 0, 0, 0, 4); l.rotation.z = (i < 3 ? 1 : -1) * 1.1; l.position.set(i < 3 ? 0.2 : -0.2, 0.1, (i % 3 - 1) * 0.25); g.add(l); }
      const tail = cyl(0.05, 0.015, 0.5, ash, 0, 0.18, -0.55, 6); tail.rotation.x = -1.3; g.add(tail); break;
    }
    case 'tunnel_maw': {                                 // a fat segmented worm, all mouth: a ring of teeth round a glowing gullet
      const hide = std({ color: 0x8a6a52 }), ring = std({ color: 0x5e4636 }), tooth = std({ color: 0xf2ead8 });
      g.add(cyl(0.3, 0.36, 0.5, hide, 0, 0, 0, 12), cyl(0.33, 0.3, 0.12, ring, 0, 0.5, 0, 12), ball(0.2, glow(0xff7a3a), 0, 0.5, 0, 1, 0.4, 1));
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), tooth); t.position.set(Math.cos(a) * 0.26, 0.7, Math.sin(a) * 0.26); t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(t); }
      for (const x of [-0.2, 0.2]) g.add(ball(0.04, glow(0xffe08a), x, 0.42, 0.26));
      g.add(cyl(0.5, 0.56, 0.08, std({ color: 0x6a5a4a }), 0, 0, 0, 10)); break;
    }
    case 'bile_spitter': {                               // a squat toad with a swollen green throat sac
      const skin = std({ color: 0x6f8a4a }), sac = std({ color: 0xb8f04a, transparent: true, opacity: 0.8, emissive: 0x6a9a1a, emissiveIntensity: 0.6 });
      g.add(ball(0.3, skin, 0, 0.26, 0, 1.2, 0.8, 1.1), ball(0.2, sac, 0, 0.24, 0.24), ball(0.16, skin, 0, 0.48, 0.12, 1.3, 0.7, 1));
      for (const x of [-0.13, 0.13]) { g.add(ball(0.07, skin, x, 0.6, 0.14), ball(0.04, glow(0xfff06a), x, 0.62, 0.2)); g.add(ball(0.1, skin, x * 2.2, 0.1, -0.05, 1, 0.6, 1.4)); }
      break;
    }
    case 'hive_carrier': {                               // a rusted barrel of a drone-mother under one big rotor, drones in its racks
      const rust = std({ color: 0x8a5234, metalness: 0.4, roughness: 0.6 }), dark = std({ color: 0x2e2a28, metalness: 0.5 });
      g.add(cyl(0.34, 0.28, 0.5, rust, 0, 0.2, 0, 10), cyl(0.05, 0.05, 0.2, dark, 0, 0.7, 0, 6), box(1.3, 0.03, 0.1, dark, 0, 0.9, 0), box(0.1, 0.03, 1.3, dark, 0, 0.9, 0), ball(0.09, glow(0xff3a2a), 0, 0.4, 0.31));
      for (const a of [0.9, 2.2, 4.1, 5.4]) g.add(ball(0.09, glow(0xffb347), Math.cos(a) * 0.34, 0.3, Math.sin(a) * 0.34));
      break;
    }
    case 'spore_nest': {                                 // a heap of pale pods round a pulsing heart, roots across the street
      const pod = std({ color: 0xc9b89a }), root = std({ color: 0x6a5a48 }), heart = glow(0xff5a8a);
      g.add(ball(0.55, pod, 0, 0.4, 0, 1.2, 0.9, 1.2), ball(0.26, heart, 0, 0.75, 0.12));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; g.add(ball(0.24, pod, Math.cos(a) * 0.6, 0.2, Math.sin(a) * 0.6, 1, 1.15, 1), ball(0.07, glow(0xffc0d8), Math.cos(a) * 0.6, 0.48, Math.sin(a) * 0.6)); const r = cyl(0.05, 0.02, 0.9, root, 0, 0, 0, 5); r.rotation.z = Math.PI / 2 - 0.12; r.rotation.y = -a; r.position.set(Math.cos(a) * 1.0, 0.06, Math.sin(a) * 1.0); g.add(r); }
      break;
    }
    case 'siege_warden': {                               // a pre-war siege walker: four legs, an armoured hull, a mortar and one cold blue eye
      const plate = std({ color: 0x8e9ca8, metalness: 0.25, roughness: 0.6 }), dark = std({ color: 0x56626e, metalness: 0.3 }), warn = std({ color: 0xd9a520 }), eye = glow(0x6ad8ff);
      g.add(box(1.4, 0.7, 1.1, plate, 0, 1.3, 0), box(1.0, 0.45, 0.8, dark, 0, 2.0, 0), box(1.42, 0.1, 1.12, warn, 0, 1.25, 0), ball(0.2, eye, 0, 1.65, 0.56));
      for (const [x, z] of [[-0.8, -0.55], [0.8, -0.55], [-0.8, 0.55], [0.8, 0.55]]) g.add(box(0.28, 1.3, 0.28, dark, x, 0, z), box(0.42, 0.14, 0.5, plate, x, 0, z), box(0.4, 0.2, 0.3, plate, x * 0.8, 1.2, z * 0.8));
      const mortar = cyl(0.2, 0.26, 0.8, dark, 0, 2.3, -0.1, 10); mortar.rotation.x = -0.4; g.add(mortar);
      for (const x of [-0.5, 0.5]) { const gun = cyl(0.07, 0.07, 0.9, dark, x, 0, 0, 8); gun.rotation.x = Math.PI / 2; gun.position.set(x, 1.5, 0.8); g.add(gun); }
      break;
    }
    case 'scrap_titan': {                                // a hulking golem of car panels round a green core
      const rust = std({ color: 0x8a5a3a, metalness: 0.4, roughness: 0.7 }), pan = std({ color: 0x5a7a8a, metalness: 0.3 }), core = glow(0x7dffb0);
      g.add(box(1.1, 1.0, 0.7, rust, 0, 0.9, 0), box(0.9, 0.5, 0.6, pan, 0, 1.9, 0), ball(0.18, core, 0, 1.4, 0.36));
      for (const x of [-0.75, 0.75]) g.add(box(0.35, 1.1, 0.35, rust, x, 0.6, 0), box(0.45, 0.4, 0.45, pan, x, 0.35, 0));
      for (const x of [-0.3, 0.3]) g.add(box(0.35, 0.9, 0.4, rust, x, 0, 0));
      for (const x of [-0.18, 0.18]) g.add(ball(0.06, glow(0xc8ff6a), x, 2.05, 0.31));
      break;
    }
    case 'dragon_battery': {                             // the Dragon: a squat white-and-blue battery, twin long barrels
      const wh = std({ color: 0xe9eef3 }), bl = std({ color: 0x3a6ab8 }), gd = std({ color: 0xd8b04a, metalness: 0.6 });
      g.add(cyl(0.55, 0.65, 0.35, bl, 0, 0, 0, 10), box(0.8, 0.45, 0.7, wh, 0, 0.35, 0), box(0.82, 0.06, 0.72, gd, 0, 0.8, 0));
      for (const x of [-0.12, 0.12]) { const b = cyl(0.06, 0.06, 1.0, wh, x, 0, 0, 8); b.rotation.x = Math.PI / 2 - 0.35; b.position.set(x, 0.75, 0.5); g.add(b); }
      for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) g.add(box(0.12, 0.3, 0.12, bl, x, 0, z));
      break;
    }
    case 'spore_brute': {                                // the mini-boss: a chunky mossy mushroom golem
      const moss = std({ color: 0x6a8a4a }), cap = std({ color: 0xc8553d }), dot = glow(0xffe08a), eye = glow(0xc8ff6a);
      g.add(ball(0.5, moss, 0, 0.6, 0, 1, 1.05, 0.9), ball(0.2, moss, 0.55, 0.55, 0.05), ball(0.2, moss, -0.55, 0.55, 0.05), cyl(0.13, 0.15, 0.3, moss, 0.22, 0, 0, 8), cyl(0.13, 0.15, 0.3, moss, -0.22, 0, 0, 8));
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap); c.position.y = 1.05; c.castShadow = true; g.add(c);
      for (let i = 0; i < 7; i++) g.add(ball(0.06, dot, Math.cos(i * 0.9) * 0.42, 1.25 + (i % 2) * 0.15, Math.sin(i * 0.9) * 0.42));
      for (const x of [-0.15, 0.15]) g.add(ball(0.06, eye, x, 0.8, 0.43));
      break;
    }
    // ---- Upgraded Earth Reclamation Enemies (Areas 2-10)
    case 'rad_scorpion': {
      const ch = std({ color: 0x5c3648, metalness: 0.35, roughness: 0.5 }), gl = glow(0xb8ff3c), claw = std({ color: 0x7c4658, metalness: 0.4 });
      g.add(ball(0.32, ch, 0, 0.28, 0, 1.15, 0.65, 1.45), ball(0.14, gl, 0, 0.62, -0.45));
      for (const s2 of [-1, 1]) { g.add(box(0.14, 0.14, 0.48, claw, s2 * 0.34, 0.22, 0.38)); g.add(ball(0.04, gl, s2 * 0.09, 0.34, 0.46)); }
      const st = cyl(0.06, 0.09, 0.65, ch, 0, 0.45, -0.35, 8); st.rotation.x = 0.65; g.add(st);
      break;
    }
    case 'plasma_wasp': {
      const body = std({ color: 0x3a2e46, metalness: 0.4 }), band = glow(0xffaa2a), wing = std({ color: 0xbef6ff, transparent: true, opacity: 0.55 });
      g.add(ball(0.22, body, 0, 0.35, 0, 0.85, 0.85, 1.7), cyl(0.18, 0.16, 0.12, band, 0, 0.35, -0.05, 10), ball(0.07, glow(0xff4a3a), 0, 0.34, 0.35));
      for (const s2 of [-1, 1]) { const w2 = box(0.62, 0.03, 0.22, wing, s2 * 0.38, 0.52, 0); w2.rotation.z = s2 * 0.25; g.add(w2); }
      break;
    }
    case 'irradiated_goliath': {
      const hide = std({ color: 0x4a5e44, roughness: 0.7 }), core = glow(0x9cff44), rock = std({ color: 0x343c32, metalness: 0.3 });
      g.add(box(1.0, 0.95, 0.72, hide, 0, 0.55, 0), ball(0.32, core, 0, 1.05, 0.28), box(0.68, 0.42, 0.52, rock, 0, 1.48, 0));
      for (const x of [-0.66, 0.66]) g.add(box(0.32, 0.9, 0.34, hide, x, 0.35, 0));
      for (const x of [-0.26, 0.26]) g.add(box(0.3, 0.58, 0.36, rock, x, 0, 0));
      break;
    }
    case 'void_sentinel': {
      const dark = std({ color: 0x1e2230, metalness: 0.65, roughness: 0.3 }), vio = glow(0xc86aff);
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), dark), new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 24), vio));
      g.children[0].position.y = 0.65; g.children[1].position.y = 0.65; g.children[1].rotation.x = Math.PI / 2;
      g.add(ball(0.14, glow(0xff52d8), 0, 0.65, 0.38));
      break;
    }
    case 'relay_pylon': {                                // Dr. Vane's Bio-Resonance Relay Pylon: dark spire with glowing violet rings
      const dark = std({ color: 0x242838, metalness: 0.65, roughness: 0.3 }), vio = glow(0xc864ff), cyan = glow(0x52f4ff);
      g.add(cyl(0.45, 0.6, 0.4, dark, 0, 0.2, 0, 8), cyl(0.18, 0.28, 2.2, dark, 0, 1.3, 0, 8), ball(0.28, vio, 0, 2.55, 0));
      for (const y of [0.85, 1.5, 2.1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46 - y * 0.06, 0.055, 8, 20), y === 1.5 ? cyan : vio);
        ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
      }
      break;
    }
    case 'chimera_runner': {                             // Dr. Vane's collared chimera hunter
      const hide = std({ color: 0x342848, metalness: 0.35, roughness: 0.45 }), collar = glow(0xc864ff), eye = glow(0x52f4ff);
      g.add(box(0.55, 0.4, 0.95, hide, 0, 0.52, 0), box(0.36, 0.32, 0.4, hide, 0, 0.68, 0.55), ball(0.08, eye, -0.1, 0.72, 0.74), ball(0.08, eye, 0.1, 0.72, 0.74));
      const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 6, 16), collar); cRing.position.set(0, 0.66, 0.34); g.add(cRing);
      for (const x of [-0.24, 0.24]) for (const z of [-0.32, 0.32]) g.add(box(0.1, 0.36, 0.1, hide, x, 0.18, z));
      break;
    }
    case 'bio_artillery': {                              // Dr. Vane's armored bio-mortar beast
      const shell = std({ color: 0x2a3b48, metalness: 0.5, roughness: 0.38 }), collar = glow(0xc864ff), core = glow(0xff6a3a);
      g.add(box(0.95, 0.65, 1.05, shell, 0, 0.62, 0), cyl(0.22, 0.3, 0.85, shell, 0, 1.12, -0.15, 10), ball(0.24, core, 0, 1.52, -0.15));
      const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 8, 20), collar); cRing.rotation.x = Math.PI / 2; cRing.position.y = 0.72; g.add(cRing);
      for (const x of [-0.45, 0.45]) for (const z of [-0.4, 0.4]) g.add(box(0.16, 0.38, 0.16, shell, x, 0.19, z));
      break;
    }
    case 'spore_mortar': {                               // pulsing fungal mortar beetle
      const body = std({ color: 0x4c5e3a, roughness: 0.65 }), sac = glow(0xb4ff38);
      g.add(ball(0.56, body, 0, 0.52, 0, 1.15, 0.8, 1.25), ball(0.36, sac, 0, 0.92, -0.15));
      for (const x of [-0.42, 0.42]) g.add(box(0.14, 0.35, 0.4, body, x, 0.2, 0));
      break;
    }
    case 'volt_stalker': {                               // fast electric panther
      const hide = std({ color: 0x1e2c44, metalness: 0.4, roughness: 0.35 }), arc = glow(0x52f4ff);
      g.add(box(0.45, 0.36, 0.95, hide, 0, 0.52, 0), box(0.32, 0.26, 0.36, hide, 0, 0.66, 0.52), ball(0.08, arc, -0.1, 0.69, 0.7), ball(0.08, arc, 0.1, 0.69, 0.7));
      const spine = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 14), arc); spine.rotation.y = Math.PI / 2; spine.position.set(0, 0.74, 0); g.add(spine);
      for (const x of [-0.2, 0.2]) for (const z of [-0.34, 0.34]) g.add(box(0.08, 0.38, 0.08, hide, x, 0.19, z));
      break;
    }
    case 'iron_mantis': {                                // twin-scythe armored striker
      const plate = std({ color: 0x526274, metalness: 0.65, roughness: 0.3 }), edge = glow(0xc8ff44);
      g.add(box(0.55, 0.85, 0.55, plate, 0, 0.75, 0), box(0.36, 0.32, 0.4, plate, 0, 1.32, 0.12), ball(0.09, edge, -0.12, 1.34, 0.32), ball(0.09, edge, 0.12, 1.34, 0.32));
      for (const x of [-0.46, 0.46]) g.add(box(0.12, 0.18, 0.95, edge, x, 0.85, 0.42));
      break;
    }
    case 'cryo_leech': {                                 // hovering ice-drain parasite
      const shell = std({ color: 0x26486e, metalness: 0.45, roughness: 0.25 }), ice = glow(0x6ef2ff);
      g.add(new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.95, 8), shell)); g.children[0].position.y = 0.6;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 18), ice); ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; g.add(ring);
      g.add(ball(0.14, ice, 0, 0.95, 0.25));
      break;
    }
    case 'bio_berserker': {                              // collared mutant brute
      const hide = std({ color: 0x522038, metalness: 0.25, roughness: 0.5 }), collar = glow(0xc864ff), crest = glow(0xff3a5a);
      g.add(box(1.15, 1.05, 0.85, hide, 0, 1.0, 0), box(0.68, 0.48, 0.62, hide, 0, 1.68, 0.15), box(0.24, 0.38, 0.5, crest, 0, 2.0, 0.05));
      const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 20), collar); cRing.rotation.x = Math.PI / 2; cRing.position.y = 1.48; g.add(cRing);
      for (const x of [-0.74, 0.74]) g.add(box(0.32, 0.95, 0.38, hide, x, 0.85, 0.12));
      for (const x of [-0.36, 0.36]) g.add(box(0.34, 0.65, 0.38, hide, x, 0.32, 0));
      break;
    }
    case 'gantry_sniper': {                              // collared long-range rail drone
      const dark = std({ color: 0x1e2238, metalness: 0.7, roughness: 0.28 }), lens = glow(0xff3a6a), collar = glow(0xc864ff);
      g.add(box(0.68, 0.34, 0.76, dark, 0, 0.6, 0), cyl(0.08, 0.1, 1.15, dark, 0, 0.6, 0.72, 8), ball(0.14, lens, 0, 0.62, 1.28));
      g.children[1].rotation.x = Math.PI / 2;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 20), collar); halo.rotation.x = Math.PI / 2; halo.position.y = 0.6; g.add(halo);
      break;
    }
    // ---- 30 Unique Earth Sector Bosses (10 Reclamation + 20 Dr. Vane Collared Chimeras)
    case 'ashfall_broodmother': case 'iron_leviathan': case 'rad_mantis': case 'rail_colossus': case 'mire_hydra':
    case 'wraith_matriarch': case 'sky_reaper': case 'slag_juggernaut': case 'zero_warden': case 'radiation_overlord':
    case 'collar_leviathan': case 'mire_stalker_boss': case 'brood_baron': case 'volt_reaper': case 'beacon_behemoth':
    case 'chimera_hound': case 'gel_hydra': case 'razor_mantis': case 'proving_goliath': case 'chimera_warden':
    case 'armored_rail_beast': case 'cryo_wraith': case 'forge_colossus': case 'spire_matriarch': case 'cryo_scorpion_prime':
    case 'gantry_titan': case 'trench_leviathan': case 'ignition_reaper': case 'exodus_guard': case 'project_exodus': {
      const B_STYLE = {
        ashfall_broodmother: { base: 0x5c7a3e, trim: 0xd84c3a, core: 0xffd34a, sc: 1.55, shape: 'bio' },
        iron_leviathan:      { base: 0x546a7a, trim: 0x9a5a3a, core: 0x7dffb0, sc: 1.6,  shape: 'walker' },
        rad_mantis:          { base: 0x3b6e4c, trim: 0xc8ff44, core: 0xff8a2a, sc: 1.55, shape: 'mantis' },
        rail_colossus:       { base: 0x62707e, trim: 0xd9a520, core: 0x6ad8ff, sc: 1.7,  shape: 'walker' },
        mire_hydra:          { base: 0x4a6b38, trim: 0xb8f04a, core: 0xd8ff6a, sc: 1.65, shape: 'bio' },
        wraith_matriarch:    { base: 0x4c3a6e, trim: 0xc86aff, core: 0xff62d8, sc: 1.65, shape: 'air' },
        sky_reaper:          { base: 0x2e3440, trim: 0xc83232, core: 0xff5a3a, sc: 1.7,  shape: 'air' },
        slag_juggernaut:     { base: 0x3c2c28, trim: 0xff6a24, core: 0xffc844, sc: 1.75, shape: 'walker' },
        zero_warden:         { base: 0x34465a, trim: 0x6ef2ff, core: 0xffffff, sc: 1.8,  shape: 'walker' },
        radiation_overlord:  { base: 0x1e1a28, trim: 0xff3060, core: 0x7dff6a, sc: 2.0,  shape: 'overlord' },
        collar_leviathan:    { base: 0x244852, trim: 0xc864ff, core: 0x52f4ff, sc: 1.85, shape: 'walker', collar: 1 },
        mire_stalker_boss:   { base: 0x2c4e3e, trim: 0xc864ff, core: 0x7dff9a, sc: 1.75, shape: 'mantis', collar: 1 },
        brood_baron:         { base: 0x3a4a2e, trim: 0xd864ff, core: 0xffe066, sc: 1.85, shape: 'bio', collar: 1 },
        volt_reaper:         { base: 0x222c44, trim: 0x52f4ff, core: 0xc864ff, sc: 1.8,  shape: 'air', collar: 1 },
        beacon_behemoth:     { base: 0x2a364e, trim: 0xc864ff, core: 0x52f4ff, sc: 2.0,  shape: 'overlord', collar: 1 },
        chimera_hound:       { base: 0x54264e, trim: 0xff52d8, core: 0x6ef2ff, sc: 1.8,  shape: 'mantis', collar: 1 },
        gel_hydra:           { base: 0x3e2a5a, trim: 0x7dff5a, core: 0xff62d8, sc: 1.9,  shape: 'bio', collar: 1 },
        razor_mantis:        { base: 0x462246, trim: 0xff9a3a, core: 0x6ef2ff, sc: 1.85, shape: 'air', collar: 1 },
        proving_goliath:     { base: 0x4a2434, trim: 0xff4c6a, core: 0xffd24a, sc: 1.95, shape: 'walker', collar: 1 },
        chimera_warden:      { base: 0x32183a, trim: 0xff52d8, core: 0x52f4ff, sc: 2.1,  shape: 'overlord', collar: 1 },
        armored_rail_beast:  { base: 0x2c3c4e, trim: 0x52d8ff, core: 0xc864ff, sc: 1.95, shape: 'walker', collar: 1 },
        cryo_wraith:         { base: 0x1e3854, trim: 0x7df4ff, core: 0xffffff, sc: 1.9,  shape: 'air', collar: 1 },
        forge_colossus:      { base: 0x342838, trim: 0xff7a32, core: 0x6ef2ff, sc: 2.05, shape: 'walker', collar: 1 },
        spire_matriarch:     { base: 0x26284a, trim: 0xc864ff, core: 0x52f4ff, sc: 2.05, shape: 'bio', collar: 1 },
        cryo_scorpion_prime: { base: 0x1c2c44, trim: 0x6ef2ff, core: 0xff52d8, sc: 2.15, shape: 'overlord', collar: 1 },
        gantry_titan:        { base: 0x3e2424, trim: 0xff8c2a, core: 0xc864ff, sc: 2.1,  shape: 'walker', collar: 1 },
        trench_leviathan:    { base: 0x2e2638, trim: 0xff5a2a, core: 0x6ef2ff, sc: 2.15, shape: 'bio', collar: 1 },
        ignition_reaper:     { base: 0x281c2c, trim: 0xff6232, core: 0xffe466, sc: 2.05, shape: 'air', collar: 1 },
        exodus_guard:        { base: 0x241e32, trim: 0xff3a5a, core: 0x52f4ff, sc: 2.2,  shape: 'overlord', collar: 1 },
        project_exodus:      { base: 0x161224, trim: 0xff3060, core: 0x52f4ff, sc: 2.4,  shape: 'overlord', collar: 1 },
      }[kind];
      const mBase = std({ color: B_STYLE.base, metalness: B_STYLE.shape === 'bio' ? 0.15 : 0.45, roughness: 0.45 });
      const mTrim = std({ color: B_STYLE.trim, metalness: 0.4, roughness: 0.35 });
      const mCore = glow(B_STYLE.core);
      if (B_STYLE.shape === 'air') {
        g.add(box(2.6, 0.5, 1.5, mBase, 0, 1.2, 0), box(3.4, 0.12, 0.7, mTrim, 0, 1.35, 0), ball(0.4, mCore, 0, 1.45, 0.72));
        for (const x of [-1.2, 1.2]) g.add(cyl(0.24, 0.28, 0.9, mTrim, x, 0.9, 0.1, 10), ball(0.22, mCore, x, 1.0, 0.65));
      } else if (B_STYLE.shape === 'mantis') {
        g.add(ball(0.65, mBase, 0, 1.1, 0, 0.9, 1.3, 1.5), ball(0.38, mTrim, 0, 1.95, 0.55), ball(0.22, mCore, 0, 1.2, 0.68));
        for (const s2 of [-1, 1]) {
          const blade = box(0.16, 1.3, 0.35, mTrim, s2 * 0.85, 0.9, 0.55); blade.rotation.x = 0.55; g.add(blade);
          g.add(box(0.22, 1.0, 0.24, mBase, s2 * 0.55, 0, -0.35), ball(0.1, mCore, s2 * 0.18, 2.05, 0.88));
        }
      } else if (B_STYLE.shape === 'bio') {
        g.add(ball(0.95, mBase, 0, 0.95, 0, 1.2, 0.95, 1.15), ball(0.42, mCore, 0, 1.55, 0.35));
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(ball(0.36, mTrim, Math.cos(a) * 0.85, 0.8 + (i % 2) * 0.35, Math.sin(a) * 0.85)); }
        for (const x of [-0.32, 0.32]) g.add(ball(0.12, mCore, x, 1.35, 0.95));
      } else if (B_STYLE.shape === 'overlord') {
        g.add(box(2.0, 1.5, 1.3, mBase, 0, 1.4, 0), box(1.5, 0.8, 1.0, mTrim, 0, 2.85, 0), ball(0.48, mCore, 0, 2.15, 0.72));
        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 10, 32), mCore); halo.position.set(0, 2.5, -0.2); g.add(halo);
        for (const x of [-1.35, 1.35]) g.add(box(0.55, 1.7, 0.55, mTrim, x, 1.0, 0), ball(0.24, mCore, x, 1.85, 0.32));
        for (const x of [-0.65, 0.65]) g.add(box(0.55, 1.4, 0.65, mBase, x, 0, 0));
      } else {
        g.add(box(1.6, 0.95, 1.2, mBase, 0, 1.35, 0), box(1.2, 0.55, 0.9, mTrim, 0, 2.3, 0), ball(0.3, mCore, 0, 1.85, 0.65));
        for (const [x, z] of [[-0.95, -0.6], [0.95, -0.6], [-0.95, 0.6], [0.95, 0.6]]) g.add(box(0.34, 1.4, 0.34, mTrim, x, 0, z));
        const cannon = cyl(0.22, 0.28, 1.0, mTrim, 0, 2.75, 0.1, 10); cannon.rotation.x = Math.PI / 2 - 0.35; g.add(cannon);
      }
      const aura = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.38, 32), glow(B_STYLE.core, { transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.06; g.add(aura);
      if (B_STYLE.collar) {
        const col = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 8, 24), glow(0xc864ff));
        col.rotation.x = Math.PI / 2; col.position.y = 1.65; g.add(col);
      }
      break;
    }
    default: return null;
  }
  return g;
}

// ---------------------------------------------------------------- the Pallas folds into its flight form (2026-11-20)
// The Pallas model (pallas.glb) is one mesh, normalised to 1 tall (feet at y = 0, front +Z). For the transform it is
// cut by bounds into a body, two legs (below the hips, |x| < 0.19) and two arms with their weapons (|x| ≥ 0.19, below the
// shoulders), each on a pivot at its joint, and two wings are added at the back. pose(k) runs the fold from 0 (standing)
// to 1 (flight-ready): the legs fold up behind, the arms sweep back along the sides, the body tilts forward to level and
// the wings slide out. The procedural robot (no model) folds its own limb groups the same way. restore() puts it back.
const HIP = 0.36, SHOULDER = 0.6, ARM_X = 0.19;
function splitGeometry(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, pos = g.attributes.position, parts = { body: [], legL: [], legR: [], armL: [], armR: [] };
  for (let t = 0; t < pos.count / 3; t++) {
    let cx = 0, cy = 0; for (let k = 0; k < 3; k++) { cx += pos.getX(t * 3 + k) / 3; cy += pos.getY(t * 3 + k) / 3; }
    const side = cx < 0 ? 'L' : 'R';
    parts[cy < SHOULDER && cy > 0.06 && Math.abs(cx) >= ARM_X ? 'arm' + side : cy < HIP && Math.abs(cx) < ARM_X ? 'leg' + side : 'body'].push(t);
  }
  const out = {};
  for (const [name, tris] of Object.entries(parts)) {
    const sub = new THREE.BufferGeometry();
    for (const [an, attr] of Object.entries(g.attributes)) { const n = attr.itemSize, arr = new Float32Array(tris.length * 3 * n); tris.forEach((t, i) => { for (let k = 0; k < 3 * n; k++) arr[i * 3 * n + k] = attr.array[t * 3 * n + k]; }); sub.setAttribute(an, new THREE.BufferAttribute(arr, n)); }
    out[name] = sub;
  }
  return out;
}
let SPLIT = null;
export function pallasFold(actor) {
  const limbs = actor.body && actor.body.userData.limbs;
  const mechKind = actor.body && actor.body.userData && actor.body.userData.mech;
  const wingColor = mechKind === 'hyperion_kai' ? 0xf0f4fa : mechKind === 'hyperion' ? 0x2ea866 : 0xf2f0ec;
  const tipColor = mechKind === 'hyperion_kai' ? 0xf0c048 : mechKind === 'hyperion' ? 0x222933 : 0x9a1f3a;
  const wingMat = new THREE.MeshStandardMaterial({ color: wingColor, roughness: mechKind === 'hyperion_kai' ? 0.25 : 0.5, metalness: mechKind === 'hyperion_kai' ? 0.35 : 0.1 });
  const tipMat = new THREE.MeshStandardMaterial({ color: tipColor, roughness: mechKind === 'hyperion_kai' ? 0.22 : 0.5, metalness: mechKind === 'hyperion_kai' ? 0.85 : 0.2 });
  const makeWings = (scale) => { const w = new THREE.Group(); for (const s of [-1, 1]) { const p = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.16), wingMat), tip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.17), tipMat); m.position.x = s * 0.25; tip.position.x = s * 0.47; p.add(m, tip); p.userData.side = s; w.add(p); } w.scale.setScalar(scale); return w; };
  if (limbs) {                                           // procedural robots (including Hyperion Kai) fold their own limb groups first
    const b = actor.body, wings = makeWings(2.2); wings.position.set(0, 1.7, -0.4); b.add(wings);
    return {
      pose(k, wk) {
        const e = (a) => Math.min(1, Math.max(0, a));
        limbs.L.rotation.x = limbs.R.rotation.x = 1.7 * e(k * 1.6); limbs.A.rotation.x = limbs.B.rotation.x = 1.25 * e(k * 1.4 - 0.15);
        b.rotation.x = 1.35 * e(k * 1.3 - 0.3);
        for (const p of wings.children) p.scale.x = Math.max(0.02, e(wk));
      },
      restore() { b.remove(wings); for (const l of Object.values(limbs)) l.rotation.set(0, 0, 0); b.rotation.x = 0; },
    };
  }
  let mesh = null; actor.body && actor.body.traverse((q) => { if (q.isMesh && !mesh && q.geometry && q.geometry.attributes.position.count > 1000) mesh = q; });
  if (mesh) {                                            // the GLB model: cut into parts on pivots
    if (!SPLIT) SPLIT = splitGeometry(mesh.geometry);
    const rig = new THREE.Group(); rig.position.copy(mesh.position); rig.quaternion.copy(mesh.quaternion); rig.scale.copy(mesh.scale);
    const tilt = new THREE.Group(); rig.add(tilt);
    const part = (name, px, py) => { const p = new THREE.Group(); p.position.set(px, py, 0); const m = new THREE.Mesh(SPLIT[name], mesh.material); m.position.set(-px, -py, 0); m.castShadow = true; p.add(m); tilt.add(p); return p; };
    tilt.add(new THREE.Mesh(SPLIT.body, mesh.material));
    const legL = part('legL', -0.1, HIP), legR = part('legR', 0.1, HIP), armL = part('armL', -ARM_X, SHOULDER), armR = part('armR', ARM_X, SHOULDER);
    const wings = makeWings(1); wings.position.set(0, 0.62, -0.2); tilt.add(wings);
    mesh.parent.add(rig); mesh.visible = false;
    return {
      pose(k, wk) {
        const e = (a) => Math.min(1, Math.max(0, a)), kl = e(k * 1.6), ka = e(k * 1.4 - 0.15), kb = e(k * 1.3 - 0.3);
        legL.rotation.x = legR.rotation.x = 1.7 * kl; legL.position.z = legR.position.z = -0.05 * kl;
        armL.rotation.x = armR.rotation.x = 1.25 * ka; armL.rotation.z = 0.25 * ka; armR.rotation.z = -0.25 * ka;
        tilt.rotation.x = 1.35 * kb; tilt.position.set(0, 0.22 * kb, 0.15 * kb);
        for (const p of wings.children) { p.scale.x = Math.max(0.02, e(wk)); p.rotation.z = p.userData.side * 0.15 * (1 - e(wk)); }
      },
      restore() { mesh.parent && mesh.parent.remove(rig); mesh.visible = true; },
    };
  }
  return { pose(k) { actor.group.scale.set(1, 1 - 0.4 * k, 1); }, restore() { actor.group.scale.set(1, 1, 1); } };   // a picture: just a crouch
}
