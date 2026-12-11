// More life in the 3D view (version 15, docs/COLONY-V15.md; owner 2026-12-11: "the beautiful graphics, the SimCity-like
// feeling"). Cheap ambient movers that grow with the city:
//   * traffic on Boulevards (road tiles at level 2): small cars running each straight stretch, with headlight and red
//     tail-light trails that glow at night (additive, faded by the day-and-night clock);
//   * liners at the dock: passenger ships come in from beyond the hull, settle on the pads, wait and leave again; more
//     of them, more often, as Eden grows (one per 2,500 colonists, up to 6);
//   * birds over the gardens, once the birds have come back (js/colony/gardens.js wildlife 'birds'): small flocks
//     wheeling over the parks with the most greenery;
//   * Glass Sky-bridges: glass tubes thrown from each sky-bridge tower to up to two tall buildings beside it.
// Built only when the buildings change (refresh), never per frame. update(dt, night) writes the instance matrices in
// place with no allocation; dt is already scaled by the game speed (0 freezes them).
import * as THREE from 'three';
import { BUILDING } from '../data/buildings.js';
import { ROAD } from './kits.js';
import { T } from '../data/terrain.js';

export const LIFE = {
  cars: 72, carsPerRun: 3, runMin: 3, carSpeed: 1.6,
  liners: 6, linerPop: 2500, linerCycle: 34,
  flocks: 6, birdsPerFlock: 7, birdPark: 3,
  bridgeReach: 6, bridgeTall: 2.4, bridges: 2,
};
const PARKY = new Set(['park', 'grove', 'govgarden', 'parkdome', 'skygarden', 'arboretum', 'memorial', 'orchard', 'fountain', 'grandplaza']);
const CAR_COLORS = ['#e8524a', '#3a7ae8', '#f2c14a', '#f4f4f4', '#5ac87a', '#9aa3ad', '#2a2f38', '#e86aa8'];

// A unit "V" for a bird: two wings meeting at the body, tips up; flapping scales its height.
function birdGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.25, 0, 0, 0.25, -0.5, 0.5, 0, 0, 0, -0.25, 0.5, 0.5, 0, 0, 0, 0.25]), 3));
  g.computeVertexNormals();
  return g;
}
// Matrix in place: yaw (c, s) about Y, scale (sx, sy, sz), at (x, y, z). Local +X runs along (c, -s) in x, z.
function put(a, o, x, y, z, c, s, sx, sy, sz) {
  a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0;
  a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
  a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}
const hide = (a, o) => a.fill(0, o, o + 16);

export function createCityLife(parent) {
  const group = new THREE.Group();
  group.name = 'citylife';
  parent.add(group);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1), birdGeo = birdGeometry();
  const carMat = new THREE.MeshLambertMaterial();
  const trailMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const shipMat = new THREE.MeshLambertMaterial({ color: '#f2f5f8' }), shipGlow = new THREE.MeshBasicMaterial({ color: '#7fe0ff' });
  const engineMat = new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const birdMat = new THREE.MeshBasicMaterial({ color: '#2a2c34', side: THREE.DoubleSide });
  const glassMat = new THREE.MeshLambertMaterial({ color: '#cfeeff', transparent: true, opacity: 0.55, depthWrite: false });
  const bridgeGlow = new THREE.MeshBasicMaterial({ color: '#7fe0ff' });
  const mk = (geo, mat, n, name, colors = false) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    if (colors) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
    m.count = n; m.frustumCulled = false; m.name = name; group.add(m);
    return m;
  };
  // Fixed pools, made once: nothing is allocated after this
  const cars = mk(boxGeo, carMat, LIFE.cars, 'boulevard-cars', true), trails = mk(boxGeo, trailMat, LIFE.cars * 2, 'boulevard-trails', true);
  const ships = mk(boxGeo, shipMat, LIFE.liners * 2, 'liners'), shipWin = mk(boxGeo, shipGlow, LIFE.liners, 'liner-windows'), engines = mk(boxGeo, engineMat, LIFE.liners, 'liner-engines');
  const birds = mk(birdGeo, birdMat, LIFE.flocks * LIFE.birdsPerFlock, 'birds');
  let glass = null, glassLit = null;
  // per car: [ax, z0, len, horizontal, u, dir, speed, y, lane]
  const carData = new Float32Array(LIFE.cars * 9), shipData = new Float32Array(LIFE.liners * 10), flockData = new Float32Array(LIFE.flocks * 4);
  let nCars = 0, nShips = 0, nFlocks = 0, sig = '', clock = 0;
  const c4 = new THREE.Color();
  for (let i = 0; i < LIFE.cars; i++) {
    c4.set(CAR_COLORS[i % CAR_COLORS.length]); cars.instanceColor.array.set([c4.r, c4.g, c4.b], i * 3);
    c4.set('#fff2c8'); trails.instanceColor.array.set([c4.r, c4.g, c4.b], i * 6);
    c4.set('#ff3a2a'); trails.instanceColor.array.set([c4.r, c4.g, c4.b], i * 6 + 3);
  }
  cars.instanceColor.needsUpdate = trails.instanceColor.needsUpdate = true;
  for (const m of [cars, trails, ships, shipWin, engines, birds]) { m.instanceMatrix.array.fill(0); m.count = 0; }

  // ---- the boulevards' straight stretches, a few cars on each
  function syncCars(view, W, H) {
    const is = new Uint8Array(W * H), top = new Float32Array(W * H);
    for (const b of view.buildings || []) if (b.key === 'road' && b.level >= 2 && !(b.build > 0) && b.x >= 0 && b.y >= 0 && b.x < W && b.y < H) { is[b.y * W + b.x] = 1; top[b.y * W + b.x] = view.map.t[b.y * W + b.x] === T.GATE ? ROAD.gateTop : ROAD.top; }
    nCars = 0;
    const run = (x0, y0, len, hor) => {
      const k = Math.min(LIFE.carsPerRun, 1 + Math.floor(len / 5));
      for (let j = 0; j < k && nCars < LIFE.cars; j++, nCars++) {
        const o = nCars * 9;
        carData[o] = hor ? x0 + 0.5 : x0 + 0.5; carData[o + 1] = hor ? y0 + 0.5 : y0 + 0.5; carData[o + 2] = len - 1; carData[o + 3] = hor ? 1 : 0;
        carData[o + 4] = ((j + 0.3) / k + nCars * 0.137) % 1; carData[o + 5] = j % 2 ? -1 : 1; carData[o + 6] = LIFE.carSpeed * (0.85 + 0.3 * ((nCars * 0.618) % 1)) / Math.max(1, len - 1);
        carData[o + 7] = top[y0 * W + x0] + 0.06; carData[o + 8] = 0.17;
      }
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // horizontal runs
      if (!is[y * W + x] || (x > 0 && is[y * W + x - 1])) continue;
      let n = 0; while (x + n < W && is[y * W + x + n]) n++;
      if (n >= LIFE.runMin) run(x, y, n, true);
    }
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {   // vertical runs
      if (!is[y * W + x] || (y > 0 && is[(y - 1) * W + x])) continue;
      let n = 0; while (y + n < H && is[(y + n) * W + x]) n++;
      if (n >= LIFE.runMin) run(x, y, n, false);
    }
    cars.count = nCars; trails.count = nCars * 2;
  }

  // ---- liners at the dock: more with the colony
  function syncShips(full, view, topAt, W, H) {
    const docks = (view.buildings || []).filter((b) => b.key === 'dock' && b.build === 0);
    const pop = (full.pop || 0) + (full.hope?.pop || 0);
    nShips = docks.length ? Math.min(LIFE.liners, Math.floor(pop / LIFE.linerPop)) : 0;
    for (let i = 0; i < nShips; i++) {
      const d = docks[i % docks.length], cx = d.x + 1, cz = d.y + 1;
      const edges = [cz, W - cx, H - cz, cx];   // the nearest map edge: the ship comes in from beyond it
      let e = 0; for (let k = 1; k < 4; k++) if (edges[k] < edges[e]) e = k;
      const dir = [[0, -1], [1, 0], [0, 1], [-1, 0]][e], side = ((i * 0.37) % 1) - 0.5, far = 70;
      const o = i * 10, slot = [[0.15, 0.9], [-0.9, 0.2], [1.1, -0.4], [-0.4, -1.0], [0.9, 1.2], [-1.2, 1.1]][i % 6];
      shipData[o] = cx + slot[0]; shipData[o + 1] = topAt(d.x, d.y) + 0.55; shipData[o + 2] = cz + slot[1];
      shipData[o + 3] = cx + dir[0] * far + dir[1] * side * 40; shipData[o + 4] = 18 + 6 * ((i * 0.61) % 1); shipData[o + 5] = cz + dir[1] * far + dir[0] * side * 40;
      shipData[o + 6] = (i / Math.max(1, nShips) + 0.11 * i) % 1;   // phase
      shipData[o + 7] = 1 / (LIFE.linerCycle * (0.9 + 0.25 * ((i * 0.73) % 1)));
    }
    ships.count = nShips * 2; shipWin.count = nShips; engines.count = nShips;
    if (!nShips) for (const m of [ships, shipWin, engines]) m.count = 0;
  }

  // ---- birds over the greenest parks, once they are back
  function syncBirds(full, view, topAt) {
    nFlocks = 0;
    if (full.gardens?.wildlife?.birds == null) { birds.count = 0; return; }
    const parks = (view.buildings || []).filter((b) => b.build === 0 && PARKY.has(b.key) && (BUILDING[b.key]?.park || 0) >= LIFE.birdPark)
      .sort((p, q) => (BUILDING[q.key].park || 0) - (BUILDING[p.key].park || 0) || p.id - q.id);
    const taken = [];
    for (const b of parks) {
      if (nFlocks >= LIFE.flocks) break;
      const n = BUILDING[b.key].size || 1, cx = b.x + n / 2, cz = b.y + n / 2;
      if (taken.some(([x, z]) => Math.abs(x - cx) + Math.abs(z - cz) < 10)) continue;
      taken.push([cx, cz]);
      const o = nFlocks++ * 4;
      flockData[o] = cx; flockData[o + 1] = topAt(b.x, b.y) + 2.6 + n * 0.25; flockData[o + 2] = cz; flockData[o + 3] = 1.2 + n * 0.35;
    }
    birds.count = nFlocks * LIFE.birdsPerFlock;
  }

  // ---- glass sky-bridges to the tall buildings beside each sky-bridge tower
  function syncBridges(view, topAt, heightAt) {
    for (const m of [glass, glassLit]) if (m) { group.remove(m); m.dispose(); }
    glass = glassLit = null;
    const towers = (view.buildings || []).filter((b) => b.key === 'skybridge' && b.build === 0);
    if (!towers.length) return;
    const out = [];
    for (const t of towers) {
      const tx = t.x + 0.5, tz = t.y + 0.5, g = topAt(t.x, t.y);
      const near = [];
      for (const b of view.buildings) {
        if (b === t || b.key === 'road' || b.key === 'skybridge' || b.build > 0) continue;
        const n = BUILDING[b.key]?.size || 1, cx = b.x + n / 2, cz = b.y + n / 2, d = Math.hypot(cx - tx, cz - tz);
        if (d > LIFE.bridgeReach + n / 2) continue;
        const h = heightAt(Math.floor(cx), Math.floor(cz)) - g;
        if (h >= LIFE.bridgeTall) near.push({ cx, cz, n, h, d });
      }
      near.sort((p, q) => p.d - q.d);
      for (const nb of near.slice(0, LIFE.bridges)) {
        const dx = nb.cx - tx, dz = nb.cz - tz, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        const reach = Math.max(0.4, l - nb.n * 0.42), y = g + Math.min(3.0, nb.h * 0.7);
        out.push([tx + ux * reach / 2, y, tz + uz * reach / 2, ux, -uz, reach]);
        if (nb.h > 3.6) out.push([tx + ux * reach / 2, g + 1.7, tz + uz * reach / 2, ux, -uz, reach]);
      }
    }
    if (!out.length) return;
    glass = mk(boxGeo, glassMat, out.length, 'skybridge-glass'); glassLit = mk(boxGeo, bridgeGlow, out.length, 'skybridge-lights');
    out.forEach(([x, y, z, c, s, len], k) => {
      put(glass.instanceMatrix.array, k * 16, x, y, z, c, s, len, 0.26, 0.3);
      put(glassLit.instanceMatrix.array, k * 16, x, y - 0.11, z, c, s, len, 0.04, 0.32);
    });
    glass.instanceMatrix.needsUpdate = glassLit.instanceMatrix.needsUpdate = true;
  }

  // full: the whole colony; view: the deck on show (deckView); topAt(x, y): ground; heightAt(x, y): the tallest
  // thing on a tile; version: bumps when the buildings change.
  function refresh(full, view, deck, { topAt, heightAt, version }) {
    const W = view.map.w, H = view.map.h;
    const s = `${deck}|${version}|${Math.floor(((full.pop || 0) + (full.hope?.pop || 0)) / LIFE.linerPop)}|${full.gardens?.wildlife?.birds ?? '-'}`;
    if (s === sig) return;
    sig = s;
    if (deck === 'earth') { nCars = nShips = nFlocks = 0; for (const m of [cars, trails, ships, shipWin, engines, birds]) m.count = 0; syncBridges({ buildings: [] }, topAt, heightAt); return; }
    syncCars(view, W, H);
    syncShips(full, view, topAt, W, H);
    syncBirds(full, view, topAt);
    syncBridges(view, topAt, heightAt);
    update(0, 0);
  }

  function update(dt, night = 0) {
    clock += dt;
    // cars: ping-pong along their stretch, on the right-hand lane of their way
    if (nCars) {
      const a = cars.instanceMatrix.array, ta = trails.instanceMatrix.array, glow = night > 0.05;
      for (let i = 0; i < nCars; i++) {
        const o = i * 9;
        let u = carData[o + 4] + carData[o + 5] * carData[o + 6] * dt;
        if (u > 1) { u = 2 - u; carData[o + 5] = -1; } else if (u < 0) { u = -u; carData[o + 5] = 1; }
        carData[o + 4] = u;
        const dir = carData[o + 5], hor = carData[o + 3] === 1, along = u * carData[o + 2], lane = carData[o + 8] * dir;
        const x = hor ? carData[o] + along : carData[o] - lane, z = hor ? carData[o + 1] + lane : carData[o + 1] + along, y = carData[o + 7];
        const c = hor ? dir : 0, s = hor ? 0 : -dir;
        put(a, i * 16, x, y + 0.06, z, c, s, 0.42, 0.12, 0.2);
        const fx = hor ? dir : 0, fz = hor ? 0 : dir;
        if (glow) {
          put(ta, i * 32, x + fx * 0.42, y + 0.05, z + fz * 0.42, c, s, 0.45, 0.04, 0.16);
          put(ta, i * 32 + 16, x - fx * 0.8, y + 0.07, z - fz * 0.8, c, s, 1.2, 0.04, 0.12);
        } else { hide(ta, i * 32); hide(ta, i * 32 + 16); }
      }
      cars.instanceMatrix.needsUpdate = trails.instanceMatrix.needsUpdate = true;
      trailMat.color.setScalar(Math.min(1, night * 1.6));
    }
    // liners: in from beyond the hull, settle, wait, out again
    if (nShips) {
      const a = ships.instanceMatrix.array, wa = shipWin.instanceMatrix.array, ea = engines.instanceMatrix.array;
      for (let i = 0; i < nShips; i++) {
        const o = i * 10;
        let p = shipData[o + 6] + shipData[o + 7] * dt;
        p -= Math.floor(p);
        shipData[o + 6] = p;
        if (p > 0.88) { hide(a, i * 32); hide(a, i * 32 + 16); hide(wa, i * 16); hide(ea, i * 16); continue; }
        // 0–0.32 coming in, 0.32–0.56 at the pad, 0.56–0.88 leaving
        const inb = p < 0.32, at = p >= 0.32 && p < 0.56;
        const k = inb ? 1 - p / 0.32 : at ? 0 : (p - 0.56) / 0.32, e = k * k * (3 - 2 * k);
        const px = shipData[o], py = shipData[o + 1], pz = shipData[o + 2], fx = shipData[o + 3], fy = shipData[o + 4], fz = shipData[o + 5];
        const x = px + (fx - px) * e, z = pz + (fz - pz) * e, y = py + (fy - py) * Math.pow(e, 0.6);
        const dx = fx - px, dz = fz - pz, l = Math.hypot(dx, dz) || 1, c = (inb ? -dx : dx) / l, s = -(inb ? -dz : dz) / l;
        put(a, i * 32, x, y, z, c, s, 2.1, 0.4, 0.7);
        put(a, i * 32 + 16, x - c * 0.15, y + 0.3, z + s * 0.15, c, s, 1.0, 0.24, 0.46);
        put(wa, i * 16, x + c * 0.05, y + 0.12, z - s * 0.05, c, s, 1.9, 0.08, 0.72);
        const burn = at ? 0.25 : 1;
        put(ea, i * 16, x - c * (1.05 + 0.45 * burn), y, z + s * (1.05 + 0.45 * burn), c, s, 0.9 * burn + 0.1, 0.26, 0.5);
      }
      ships.instanceMatrix.needsUpdate = shipWin.instanceMatrix.needsUpdate = engines.instanceMatrix.needsUpdate = true;
    }
    // birds: each flock wheels round its park, every bird on its own radius and beat
    if (nFlocks) {
      const a = birds.instanceMatrix.array, B = LIFE.birdsPerFlock;
      for (let f = 0; f < nFlocks; f++) {
        const o = f * 4, cx = flockData[o], cy = flockData[o + 1], cz = flockData[o + 2], r = flockData[o + 3];
        for (let j = 0; j < B; j++) {
          const ang = clock * (0.35 + 0.04 * j) + j * 0.55 + f * 1.7, rr = r * (0.75 + 0.08 * j);
          const x = cx + Math.cos(ang) * rr, z = cz + Math.sin(ang) * rr, y = cy + 0.25 * Math.sin(clock * 0.7 + j);
          const flap = 0.35 + 0.65 * Math.abs(Math.sin(clock * 9 + j * 1.3));
          put(a, (f * B + j) * 16, x, y, z, -Math.sin(ang), -Math.cos(ang), 0.24, 0.12 * flap, 0.24);
        }
      }
      birds.instanceMatrix.needsUpdate = true;
    }
  }

  function reset() { sig = ''; }
  function dispose() {
    for (const m of [glass, glassLit]) if (m) m.dispose();
    for (const m of [cars, trails, ships, shipWin, engines, birds]) m.dispose();
    parent.remove(group); boxGeo.dispose(); birdGeo.dispose();
    for (const m of [carMat, trailMat, shipMat, shipGlow, engineMat, birdMat, glassMat, bridgeGlow]) m.dispose();
  }
  return { refresh, update, reset, dispose, group, stats: () => ({ cars: nCars, liners: nShips, flocks: nFlocks, birds: nFlocks * LIFE.birdsPerFlock, bridges: glass?.count || 0 }) };
}
