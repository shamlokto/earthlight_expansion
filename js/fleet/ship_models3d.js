// Earthlight: Galactic Chronicles — Bespoke 3D PBR Ship Models, WebGL2 Shaders & Live 3D Turntable
// Zero ROM dependencies: pure procedural Three.js r170 geometry & GLSL shaders.
// Convention: Nose points strictly along +X, Y is up, Z maps to 2D simulation +Y.
import * as THREE from 'three';
import { getShipPreviewDataUrl } from './art_bridge.js';

const envCache = new WeakMap();

/**
 * Generates a lightweight cached studio PMREM environment map per WebGLRenderer
 * so metallic/pearlescent hulls gleam realistically under ACESFilmicToneMapping.
 */
export function getStudioEnv(renderer) {
  if (!renderer) return null;
  if (envCache.has(renderer)) return envCache.get(renderer);
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x0b162c);

    const panels = [
      { pos: [0, 12, 0], size: [26, 1, 26], color: 0x99dcff, intensity: 2.2 },
      { pos: [14, 4, 8], size: [1, 14, 18], color: 0xffd292, intensity: 1.9 },
      { pos: [-14, 3, -8], size: [1, 14, 18], color: 0x4ca8ff, intensity: 1.5 },
      { pos: [0, -10, 0], size: [26, 1, 26], color: 0x26143a, intensity: 0.9 },
      { pos: [0, 5, -14], size: [22, 10, 1], color: 0xff5a9d, intensity: 0.7 },
    ];
    const disposables = [];
    for (const p of panels) {
      const geo = new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.color).multiplyScalar(p.intensity),
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(p.pos[0], p.pos[1], p.pos[2]);
      room.add(m);
      disposables.push(geo, mat);
    }

    const target = pmrem.fromScene(room, 0.04);
    for (const d of disposables) d.dispose();
    pmrem.dispose();
    envCache.set(renderer, target.texture);
    return target.texture;
  } catch {
    return null;
  }
}

// === Custom WebGL2 GLSL Shaders (strictly increasing smoothstep bounds!) ===

export function makeAegisHexMaterial(colorHex = 0x5ae8ff, accentHex = 0xf5cc6c) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHit: { value: 0 },
      uRatio: { value: 1.0 },
      uColor: { value: new THREE.Color(colorHex) },
      uAccent: { value: new THREE.Color(accentHex) },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uHit;
      uniform float uRatio;
      uniform vec3 uColor;
      uniform vec3 uAccent;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      float hexDist(vec2 p) {
        p = abs(p);
        float c = dot(p, normalize(vec2(1.0, 1.73205)));
        return max(c, p.x);
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - max(0.0, abs(dot(N, V))), 2.3);

        // Tri-planar-like spherical hex lattice
        vec2 uv = vec2(atan(vLocalPos.z, vLocalPos.x) * 2.55, asin(clamp(vLocalPos.y, -1.0, 1.0)) * 3.18);
        vec2 r = vec2(1.0, 1.73205);
        vec2 h = r * 0.5;
        vec2 a = mod(uv, r) - h;
        vec2 b = mod(uv - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float hd = hexDist(gv);
        float edge = smoothstep(0.36, 0.48, hd);

        float scan = 0.5 + 0.5 * sin(vLocalPos.y * 12.0 - uTime * 3.6);
        float pulse = 0.72 + 0.28 * sin(uTime * 2.4 + vLocalPos.x * 4.0);
        vec3 baseCol = mix(uColor, uAccent, fresnel * 0.42 + uHit * 0.78);
        float alpha = (fresnel * 0.55 + edge * 0.28 + scan * 0.08 + uHit * 0.45) * pulse * clamp(uRatio, 0.15, 1.0);
        gl_FragColor = vec4(baseCol * (1.15 + uHit * 1.4), clamp(alpha, 0.0, 0.88));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function makeFresnelBubbleMaterial(colorHex = 0x52d6ff) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHit: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uHit;
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float fresnel = pow(1.0 - max(0.0, abs(dot(normalize(vNormal), normalize(vViewPos)))), 2.8);
        float alpha = fresnel * (0.16 + uHit * 0.72) * (0.85 + 0.15 * sin(uTime * 3.0));
        gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.94, 0.78), uHit * 0.6) * (1.2 + uHit), clamp(alpha, 0.0, 0.75));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function makeEnginePlumeMaterial(colorHex = 0x62dcff) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float tip = 1.0 - smoothstep(0.0, 1.0, vUv.y);
        float flicker = 0.78 + 0.22 * sin(uTime * 28.0 + vUv.y * 16.0);
        vec3 col = mix(vec3(1.0), uColor, smoothstep(0.0, 0.65, vUv.y));
        gl_FragColor = vec4(col * 1.35 * flicker, tip * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function makeParticleSwordSlashMesh(radius = 52) {
  const geo = new THREE.RingGeometry(radius * 0.58, radius, 28, 1, -0.95, 1.9);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uLife: { value: 1.0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        vUv = uv;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uLife;
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        float ang = atan(vPos.z, vPos.x);
        float normA = clamp((ang + 0.95) / 1.9, 0.0, 1.0);
        float arcFade = smoothstep(0.0, 0.25, normA) * (1.0 - smoothstep(0.75, 1.0, normA));
        vec3 col = mix(vec3(0.45, 0.96, 1.0), vec3(0.84, 0.52, 1.0), normA);
        col = mix(col, vec3(1.0), smoothstep(0.55, 0.95, vUv.y));
        float alpha = arcFade * uLife * 0.95;
        gl_FragColor = vec4(col * 1.8, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 6;
  return mesh;
}

// === Material & Geometry Helpers ===
function pbr(color, { metalness = 0.55, roughness = 0.34, emissive = 0x000000, emissiveIntensity = 0, envMap = null } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive,
    emissiveIntensity,
    envMap,
    envMapIntensity: envMap ? 1.15 : 0,
  });
}

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCyl(parent, rTop, rBot, len, segs, mat, x = 0, y = 0, z = 0, rz = Math.PI / 2) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
  m.position.set(x, y, z);
  m.rotation.z = rz;
  parent.add(m);
  return m;
}

function addTurret(parent, matBase, matBarrel, x, y, z, scale = 1, twin = true) {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  addCyl(t, 1.6 * scale, 1.9 * scale, 1.1 * scale, 8, matBase, 0, 0, 0, 0);
  if (twin) {
    addCyl(t, 0.22 * scale, 0.26 * scale, 3.6 * scale, 6, matBarrel, 2.0 * scale, 0.1 * scale, -0.5 * scale, Math.PI / 2);
    addCyl(t, 0.22 * scale, 0.26 * scale, 3.6 * scale, 6, matBarrel, 2.0 * scale, 0.1 * scale, 0.5 * scale, Math.PI / 2);
  } else {
    addCyl(t, 0.30 * scale, 0.34 * scale, 4.0 * scale, 6, matBarrel, 2.1 * scale, 0.1 * scale, 0, Math.PI / 2);
  }
  parent.add(t);
  return t;
}

function addThruster(parent, plumeMat, matNozzle, x, y, z, radius = 1.6, len = 6.5, plumes = null) {
  addCyl(parent, radius * 0.85, radius * 1.1, radius * 1.4, 10, matNozzle, x, y, z, Math.PI / 2);
  const coneGeo = new THREE.ConeGeometry(radius * 0.82, len, 10, 1, true);
  // Orient apex to -X (trailing behind stern) and wide base at nozzle x
  coneGeo.translate(0, len * 0.5, 0);
  coneGeo.rotateZ(Math.PI / 2);
  const plume = new THREE.Mesh(coneGeo, plumeMat);
  plume.position.set(x - radius * 0.5, y, z);
  plume.renderOrder = 3;
  parent.add(plume);
  if (plumes) plumes.push(plume);
  return plume;
}

function makeOrbitFighter(bodyColor, accentColor, engineColor) {
  const g = new THREE.Group();
  const body = pbr(bodyColor, { metalness: 0.45, roughness: 0.35 });
  const trim = pbr(accentColor, { metalness: 0.72, roughness: 0.25, emissive: accentColor, emissiveIntensity: 0.35 });
  const geo = new THREE.ConeGeometry(0.95, 3.8, 4);
  geo.rotateZ(-Math.PI / 2);
  const fuse = new THREE.Mesh(geo, body);
  fuse.scale.set(1, 0.45, 1.35);
  g.add(fuse);
  addBox(g, 1.6, 0.18, 4.2, body, -0.5, 0, 0);
  addBox(g, 0.9, 0.2, 2.2, trim, -0.8, 0.08, 0);
  const eng = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 6, 6),
    new THREE.MeshBasicMaterial({ color: engineColor }),
  );
  eng.position.set(-2.0, 0, 0);
  g.add(eng);
  return g;
}

// === INDIVIDUAL BESPOKE SHIP BUILDERS ===

function buildAzoras(env, isKai = false) {
  const root = new THREE.Group();
  const hull = pbr(isKai ? 0xf2f5fc : 0xdde4f2, { metalness: 0.52, roughness: 0.30, envMap: env });
  const navy = pbr(isKai ? 0x162442 : 0x1b2b4a, { metalness: 0.62, roughness: 0.34, envMap: env });
  const gold = pbr(0xf5cc6c, { metalness: 0.85, roughness: 0.22, emissive: 0x5c3e08, emissiveIntensity: 0.22, envMap: env });
  const glow = pbr(isKai ? 0x78f5ff : 0xffd268, { metalness: 0.2, roughness: 0.15, emissive: isKai ? 0x45d8ff : 0xffbb44, emissiveIntensity: 1.4 });
  const nozzle = pbr(0x1b2234, { metalness: 0.78, roughness: 0.35, envMap: env });
  const plumeMat = makeEnginePlumeMaterial(isKai ? 0x6ce8ff : 0x52c8ff);
  const plumes = [];
  const turrets = [];

  const wScale = isKai ? 1.24 : 1.0;
  // Twin-prow armored keel
  addBox(root, 26, 4.0, 7.6 * wScale, navy, -1, 0, 0);
  addBox(root, 18, 2.8, 11.2 * wScale, hull, -2, 0.2, 0);
  // Twin forward armored prows (+X)
  addBox(root, 11, 3.0, 3.0 * wScale, hull, 13, 0.2, -2.8 * wScale);
  addBox(root, 11, 3.0, 3.0 * wScale, hull, 13, 0.2, 2.8 * wScale);
  // Golden ramming prows & recessed spinal trench
  addBox(root, 15, 0.8, 1.0, glow, 9, 0.1, 0);
  addBox(root, 3.5, 2.0, 2.2 * wScale, gold, 18, 0.2, -2.8 * wScale);
  addBox(root, 3.5, 2.0, 2.2 * wScale, gold, 18, 0.2, 2.8 * wScale);

  // Dorsal spine & bridge tower
  addBox(root, 11, 2.4, 5.2, hull, -5, 2.8, 0);
  addBox(root, 5.5, 3.6, 3.4, navy, -7, 5.4, 0);
  addBox(root, 2.2, 0.9, 6.2, gold, -6.5, 6.8, 0);
  addBox(root, 0.8, 0.6, 4.6, glow, -5.2, 6.8, 0);

  // Side armored wing sponsons (Kai gets wider swept gold fins & shield pylons)
  addBox(root, 14, 1.4, 4.2 * wScale, navy, -2, -0.4, -7.2 * wScale, 0, -0.18, 0.08);
  addBox(root, 14, 1.4, 4.2 * wScale, navy, -2, -0.4, 7.2 * wScale, 0, 0.18, -0.08);
  if (isKai) {
    addBox(root, 10, 0.7, 9.5, gold, -5, 1.2, -10.2, 0, -0.35, 0.28);
    addBox(root, 10, 0.7, 9.5, gold, -5, 1.2, 10.2, 0, 0.35, -0.28);
    addCyl(root, 0.9, 0.9, 4.6, 8, glow, -2, 1.8, -8.8, Math.PI / 2);
    addCyl(root, 0.9, 0.9, 4.6, 8, glow, -2, 1.8, 8.8, Math.PI / 2);
  }

  // Rotating dorsal twin-barrel turrets
  turrets.push(addTurret(root, gold, navy, 8.5, 2.0, 0, isKai ? 1.15 : 0.95));
  turrets.push(addTurret(root, gold, navy, 2.5, 2.6, 0, isKai ? 1.15 : 0.95));
  turrets.push(addTurret(root, navy, gold, -1.5, 2.1, -5.2 * wScale, 0.8));
  turrets.push(addTurret(root, navy, gold, -1.5, 2.1, 5.2 * wScale, 0.8));

  // Quad thruster bank + glowing hull viewport / running-light strips
  for (const s of [-1, 1]) {
    addBox(root, 12, 0.35, 0.25, glow, -1, 0.6, s * 5.7 * wScale);
    addBox(root, 8, 0.28, 0.25, glow, 11, 0.5, s * 4.35 * wScale);
  }
  for (const [z, y, r] of [[-4.2 * wScale, 0.2, 1.9], [4.2 * wScale, 0.2, 1.9], [-1.8, 0.9, 1.6], [1.8, 0.9, 1.6]]) {
    addThruster(root, plumeMat, nozzle, -14.5, y, z, r, isKai ? 10 : 7.5, plumes);
  }

  root.userData.plumeMats = [plumeMat];
  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.7 + i * 1.4) * 0.22; });
  };
  return root;
}

function buildAsuraKai(env) {
  const root = new THREE.Group();
  const crimson = pbr(0x9e242a, { metalness: 0.56, roughness: 0.30, envMap: env });
  const armor = pbr(0x1e2230, { metalness: 0.68, roughness: 0.32, envMap: env });
  const gold = pbr(0xf5cc6c, { metalness: 0.88, roughness: 0.20, emissive: 0x5c3608, emissiveIntensity: 0.24, envMap: env });
  const plasma = pbr(0xff8844, { metalness: 0.2, roughness: 0.1, emissive: 0xff5522, emissiveIntensity: 1.55 });
  const nozzle = pbr(0x161922, { metalness: 0.8, roughness: 0.3, envMap: env });
  const plumeMat = makeEnginePlumeMaterial(0xff7d44);

  // Massive cathedral flagship hull
  addBox(root, 30, 4.8, 10.5, armor, -2, 0, 0);
  addBox(root, 20, 3.0, 15.2, crimson, -3, 0.2, 0);

  // Split forward railgun mandibles
  addBox(root, 15, 2.8, 3.0, crimson, 15, 0.4, -4.4);
  addBox(root, 15, 2.8, 3.0, crimson, 15, 0.4, 4.4);
  addBox(root, 14, 0.9, 1.4, plasma, 13, 0.4, 0);
  addBox(root, 4, 2.0, 1.2, gold, 22, 0.4, -4.4);
  addBox(root, 4, 2.0, 1.2, gold, 22, 0.4, 4.4);

  // Towering cathedral bridge
  addBox(root, 10, 4.2, 5.6, armor, -7, 4.2, 0);
  addBox(root, 5.0, 4.5, 3.6, crimson, -9, 7.6, 0);
  addBox(root, 1.8, 3.2, 8.2, gold, -8.5, 8.8, 0);
  addBox(root, 1.0, 0.8, 6.2, plasma, -7.2, 9.0, 0);

  // Broadside sponsons, hull window strips & turrets
  for (const s of [-1, 1]) {
    addBox(root, 16, 2.0, 4.0, armor, -1, 0.0, s * 9.0);
    addBox(root, 14, 0.7, 1.2, gold, 0, 1.2, s * 9.6);
    addBox(root, 13, 0.32, 0.26, plasma, -1, 0.2, s * 11.1);
    addBox(root, 9, 0.28, 0.24, plasma, 13, 0.4, s * 5.95);
    addTurret(root, gold, armor, 6, 2.8, s * 4.5, 1.05);
    addTurret(root, gold, armor, -4, 1.4, s * 9.0, 1.0);
  }
  addTurret(root, gold, armor, 1.5, 3.6, 0, 1.25);

  for (const [z, r] of [[-5.6, 2.4], [0, 2.9], [5.6, 2.4]]) {
    addThruster(root, plumeMat, nozzle, -17.5, 0.2, z, r, 11.5);
  }
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildNineveh(env) {
  const root = new THREE.Group();
  const steel = pbr(0x5d728a, { metalness: 0.65, roughness: 0.36, envMap: env });
  const dark = pbr(0x182536, { metalness: 0.72, roughness: 0.35, envMap: env });
  const ringGlow = pbr(0x7ce8ff, { metalness: 0.25, roughness: 0.15, emissive: 0x3ad4ff, emissiveIntensity: 1.5 });
  const plumeMat = makeEnginePlumeMaterial(0x7ce8ff);

  // Long industrial spinal siege rail cannon
  addBox(root, 34, 1.6, 2.2, steel, 2, 0.6, -2.6);
  addBox(root, 34, 1.6, 2.2, steel, 2, 0.6, 2.6);
  addBox(root, 32, 0.9, 1.0, ringGlow, 3, 0.6, 0);

  // 5 glowing cyan accelerator rings
  const rings = [];
  for (let i = 0; i < 5; i++) {
    const rm = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.42, 8, 16), i % 2 === 0 ? ringGlow : dark);
    rm.position.set(14 - i * 6.0, 0.6, 0);
    rm.rotation.y = Math.PI / 2;
    root.add(rm);
    rings.push(rm);
  }

  // Aft reactor & heavy engine block
  addBox(root, 11, 5.4, 9.8, dark, -13, 0.2, 0);
  addBox(root, 4.5, 3.2, 4.2, steel, -11, 4.2, 0);
  addTurret(root, steel, dark, -8, 3.4, 0, 0.85);
  addThruster(root, plumeMat, dark, -18.5, 0.2, -3.2, 2.0, 8.5);
  addThruster(root, plumeMat, dark, -18.5, 0.2, 3.2, 2.0, 8.5);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    rings.forEach((rm, i) => { rm.rotation.x = t * (i % 2 === 0 ? 1.2 : -1.0); });
  };
  return root;
}

function buildCarrier(env, { hullHex, trimHex, runwayHex, engineHex, fighterBody, fighterTrim, fighterCount = 3, isSuper = false }) {
  const root = new THREE.Group();
  const hull = pbr(hullHex, { metalness: 0.50, roughness: 0.34, envMap: env });
  const trim = pbr(trimHex, { metalness: 0.78, roughness: 0.24, envMap: env });
  const runway = pbr(runwayHex, { metalness: 0.2, roughness: 0.15, emissive: runwayHex, emissiveIntensity: 1.35 });
  const dark = pbr(0x161d2e, { metalness: 0.72, roughness: 0.35, envMap: env });
  const plumeMat = makeEnginePlumeMaterial(engineHex);
  const scale = isSuper ? 1.22 : 1.0;

  // Catamaran / multi-deck carrier hulls
  addBox(root, 24 * scale, 2.8, 5.0 * scale, hull, 0, 0, -4.6 * scale);
  addBox(root, 24 * scale, 2.8, 5.0 * scale, hull, 0, 0, 4.6 * scale);
  addBox(root, 20 * scale, 2.2, 6.4 * scale, dark, -2, -0.4, 0);
  if (isSuper) {
    addBox(root, 22 * scale, 1.5, 4.2 * scale, trim, 1, 1.4, 0);
    addBox(root, 20 * scale, 0.25, 1.1, runway, 1, 2.25, 0);
  }
  // Glowing flight deck runway strips
  addBox(root, 22 * scale, 0.25, 1.2, runway, 0.5, 1.5, -4.6 * scale);
  addBox(root, 22 * scale, 0.25, 1.2, runway, 0.5, 1.5, 4.6 * scale);

  // Command island bridge
  addBox(root, 6.5, 4.6, 2.8, hull, -5, 3.4, -4.8 * scale);
  addBox(root, 3.2, 1.4, 3.4, trim, -4.5, 5.8, -4.8 * scale);
  addBox(root, 0.8, 0.6, 2.6, runway, -2.8, 5.8, -4.8 * scale);

  addThruster(root, plumeMat, dark, -12.5 * scale, 0, -4.6 * scale, 1.8 * scale, 8.0, null);
  addThruster(root, plumeMat, dark, -12.5 * scale, 0, 4.6 * scale, 1.8 * scale, 8.0, null);

  // Orbiting 3D micro-fighters around the carrier deck!
  const fighters = [];
  for (let i = 0; i < fighterCount; i++) {
    const f = makeOrbitFighter(fighterBody, fighterTrim, engineHex);
    root.add(f);
    fighters.push(f);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    fighters.forEach((f, i) => {
      const ang = t * 1.45 + (i / fighterCount) * Math.PI * 2;
      const rx = 18 * scale + (i % 2) * 3;
      const rz = 13 * scale + (i % 2) * 2.5;
      f.position.set(Math.cos(ang) * rx, 4.6 + Math.sin(t * 2.4 + i * 2) * 1.8, Math.sin(ang) * rz);
      f.rotation.y = -ang - Math.PI / 2;
      f.rotation.x = 0.28;
    });
  };
  return root;
}

function buildHephaestus(env) {
  const root = new THREE.Group();
  const frame = pbr(0x3a4c5e, { metalness: 0.65, roughness: 0.36, envMap: env });
  const green = pbr(0x64f5a8, { metalness: 0.2, roughness: 0.15, emissive: 0x26d87d, emissiveIntensity: 1.4 });
  const hull = pbr(0xd6e6df, { metalness: 0.45, roughness: 0.38, envMap: env });
  const plumeMat = makeEnginePlumeMaterial(0x64f5a8);

  // Central gantry spine & glowing emerald repair bay
  addBox(root, 24, 2.2, 6.2, frame, -3, -1.6, 0);
  addBox(root, 20, 0.8, 1.8, green, -1, 0.0, 0);

  // Twin articulated forward repair arms
  for (const s of [-1, 1]) {
    addBox(root, 22, 2.2, 2.6, frame, 4, 1.4, s * 6.8);
    addBox(root, 3.0, 2.6, 2.6, green, 14.5, 1.4, s * 5.8);
    // Cylindrical supply pods along flanks
    addCyl(root, 2.0, 2.0, 8.0, 10, hull, -4, 0.8, s * 8.2, Math.PI / 2);
    addCyl(root, 2.1, 2.1, 1.2, 10, green, -4, 0.8, s * 8.2, Math.PI / 2);
  }
  // Aft bridge arch
  addBox(root, 5.5, 6.8, 16.0, frame, -12, 2.2, 0);
  addBox(root, 1.0, 1.0, 12.0, green, -9.2, 5.0, 0);
  addThruster(root, plumeMat, frame, -15.5, 0, -5.2, 2.0, 7.5);
  addThruster(root, plumeMat, frame, -15.5, 0, 5.2, 2.0, 7.5);

  // Pulsing repair core ring
  const core = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.35, 8, 18), green);
  core.position.set(5, 1.6, 0);
  core.rotation.y = Math.PI / 2;
  root.add(core);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    core.rotation.x = t * 1.1;
    core.scale.setScalar(0.92 + 0.08 * Math.sin(t * 3.0));
  };
  return root;
}

function buildVesperaFlagship(env) {
  const root = new THREE.Group();
  const chitin = pbr(0x2d0d2c, { metalness: 0.62, roughness: 0.28, envMap: env });
  const rim = pbr(0xff4f98, { metalness: 0.45, roughness: 0.22, emissive: 0xd91868, emissiveIntensity: 0.72, envMap: env });
  const coreMat = pbr(0xff9ee0, { metalness: 0.1, roughness: 0.1, emissive: 0xff3b99, emissiveIntensity: 1.8 });
  const plumeMat = makeEnginePlumeMaterial(0xff4896);

  // Pulsing translucent bio-core
  const core = new THREE.Mesh(new THREE.SphereGeometry(5.8, 18, 14), coreMat);
  core.scale.set(1.9, 0.85, 1.0);
  core.position.set(2, 0.6, 0);
  root.add(core);

  // Curved chitinous rib-cage & outer wing blades
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(5.2 - i * 0.6, 0.7, 8, 16, Math.PI * 1.4), chitin);
    rib.position.set(10 - i * 5.2, 0.6, 0);
    rib.rotation.set(0, Math.PI / 2, Math.PI * 0.8);
    root.add(rib);
  }
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(24, 1.2, 6.2), chitin);
    wing.position.set(-2, 0.2, s * 10.5);
    wing.rotation.set(s * -0.18, s * 0.42, 0);
    root.add(wing);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 1.2), rim);
    blade.position.set(-1, 0.8, s * 13.0);
    blade.rotation.set(s * -0.18, s * 0.42, 0);
    root.add(blade);
    addThruster(root, plumeMat, chitin, -15, 0.2, s * 5.5, 2.2, 11.0);
  }
  addThruster(root, plumeMat, chitin, -16, 0.4, 0, 2.8, 13.0);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    core.scale.set(1.9 + 0.08 * Math.sin(t * 3.8), 0.85 + 0.06 * Math.sin(t * 3.8), 1.0 + 0.06 * Math.sin(t * 3.8));
  };
  return root;
}

function buildAcidLeviathan(env) {
  const root = new THREE.Group();
  const shell = pbr(0x30143d, { metalness: 0.55, roughness: 0.34, envMap: env });
  const gill = pbr(0xe655ff, { metalness: 0.2, roughness: 0.15, emissive: 0xc032ff, emissiveIntensity: 1.35 });
  const plumeMat = makeEnginePlumeMaterial(0xc45cff);

  // Heavy segmented bio-carapace
  addBox(root, 24, 4.4, 10.2, shell, -1, 0, 0);
  addBox(root, 12, 3.2, 7.6, shell, 10, -0.2, 0);
  for (const s of [-1, 1]) {
    addBox(root, 9, 1.8, 2.2, gill, 14, 0.2, s * 3.2, 0, s * -0.25, 0);
    for (let i = 0; i < 4; i++) {
      addBox(root, 2.2, 1.8, 1.2, gill, 4 - i * 4.5, 0.6, s * 5.5);
    }
    addThruster(root, plumeMat, shell, -13.5, 0, s * 3.5, 1.9, 8.5);
  }
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildSyndicateDreadnought(env) {
  const root = new THREE.Group();
  const brass = pbr(0xb58638, { metalness: 0.72, roughness: 0.32, envMap: env });
  const slate = pbr(0x282d3a, { metalness: 0.65, roughness: 0.38, envMap: env });
  const glow = pbr(0xffd066, { metalness: 0.2, roughness: 0.15, emissive: 0xf5a623, emissiveIntensity: 1.3 });
  const plumeMat = makeEnginePlumeMaterial(0xf5b84c);

  addBox(root, 25, 4.6, 8.8, slate, -1, 0, 0);
  addBox(root, 10, 3.8, 6.2, brass, -6, 3.8, 0);
  addBox(root, 1.2, 0.8, 4.8, glow, -0.8, 4.8, 0);
  for (const s of [-1, 1]) {
    // Cylindrical flank reactor drums
    addCyl(root, 2.6, 2.6, 18, 10, brass, -1, -0.2, s * 6.8, Math.PI / 2);
    addCyl(root, 2.75, 2.75, 1.5, 10, glow, 3, -0.2, s * 6.8, Math.PI / 2);
    addThruster(root, plumeMat, slate, -14, 0, s * 3.6, 2.1, 8.5);
  }
  addTurret(root, brass, slate, 8, 2.8, 0, 1.05);
  addTurret(root, brass, slate, 2, 2.8, 0, 1.05);
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildFortressBastion(env) {
  const root = new THREE.Group();
  const metal = pbr(0x526074, { metalness: 0.72, roughness: 0.30, envMap: env });
  const gold = pbr(0xf5cc6c, { metalness: 0.85, roughness: 0.22, emissive: 0x5c3608, emissiveIntensity: 0.25, envMap: env });
  const hammer = pbr(0xffaa44, { metalness: 0.2, roughness: 0.1, emissive: 0xff6222, emissiveIntensity: 1.9 });

  // Colossal Iserlohn-class metallic sphere
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(26, 28, 22), metal);
  root.add(sphere);

  // Equatorial firing rings (counter-rotating)
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(32, 2.2, 10, 36), gold);
  ring1.rotation.x = Math.PI / 2;
  root.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(36, 1.1, 8, 36), hammer);
  ring2.rotation.x = Math.PI / 2;
  root.add(ring2);

  // Polar antenna spires
  addCyl(root, 0.5, 2.0, 26, 8, metal, 0, 34, 0, 0);
  addCyl(root, 2.0, 0.5, 26, 8, metal, 0, -34, 0, 0);

  // Thor-Hammer forward cannon aperture (+X)
  const ap = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.4, 10, 24), hammer);
  ap.position.set(24.5, 0, 0);
  ap.rotation.y = Math.PI / 2;
  root.add(ap);
  const core = new THREE.Mesh(new THREE.CircleGeometry(5.6, 20), new THREE.MeshBasicMaterial({ color: 0xffeed2 }));
  core.position.set(24.8, 0, 0);
  core.rotation.y = Math.PI / 2;
  root.add(core);

  root.userData.onUpdate = (dt, t) => {
    ring1.rotation.z = t * 0.28;
    ring2.rotation.z = -t * 0.44;
    ap.scale.setScalar(0.95 + 0.06 * Math.sin(t * 4.0));
  };
  return root;
}

function buildCompactShip(env, { hullHex, trimHex, glowHex, length = 18, width = 8, wings = true, twinProng = false }) {
  const root = new THREE.Group();
  const hull = pbr(hullHex, { metalness: 0.56, roughness: 0.32, envMap: env });
  const trim = pbr(trimHex, { metalness: 0.72, roughness: 0.26, envMap: env });
  const glow = pbr(glowHex, { metalness: 0.2, roughness: 0.15, emissive: glowHex, emissiveIntensity: 1.4 });
  const plumeMat = makeEnginePlumeMaterial(glowHex);

  const noseGeo = new THREE.ConeGeometry(width * 0.42, length * 0.58, 4);
  noseGeo.rotateZ(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, hull);
  nose.scale.set(1, 0.5, 1.15);
  nose.position.set(length * 0.32, 0, 0);
  root.add(nose);

  addBox(root, length * 0.65, width * 0.32, width * 0.68, hull, -length * 0.14, 0, 0);
  addBox(root, length * 0.32, width * 0.32, width * 0.35, trim, -length * 0.22, width * 0.24, 0);
  addBox(root, length * 0.28, 0.5, width * 0.18, glow, length * 0.1, width * 0.18, 0);

  if (wings) {
    for (const s of [-1, 1]) {
      addBox(root, length * 0.45, 0.65, width * 0.9, trim, -length * 0.16, -0.2, s * width * 0.68, 0, s * 0.32, 0);
    }
  }
  if (twinProng) {
    for (const s of [-1, 1]) {
      addBox(root, length * 0.45, 1.0, 1.1, trim, length * 0.35, 0, s * width * 0.35);
    }
  }
  addThruster(root, plumeMat, trim, -length * 0.5, 0, 0, width * 0.18, length * 0.36);

  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildStrikeSquadron(env, typeId) {
  const root = new THREE.Group();
  const isKai = typeId === 'hyperion_kai';
  const isHyp = typeId === 'hyperion';
  const isAthena = typeId === 'athena_kai';
  const isTalos = typeId === 'dir_talos';

  const bodyHex = isKai ? 0xf0f6ff : (isHyp ? 0x263834 : (isAthena ? 0xfceef8 : (isTalos ? 0x3b121c : 0xeaf4ff)));
  const trimHex = isKai ? 0xf5cc6c : (isHyp ? 0x3ce08e : (isAthena ? 0xff85d8 : (isTalos ? 0xff4868 : 0x52c8ff)));
  const glowHex = isKai ? 0x78f5ff : (isHyp ? 0x6effb8 : (isAthena ? 0xffa6e8 : (isTalos ? 0xff5570 : 0x62d8ff)));
  const navyHex = isKai ? 0x16223f : bodyHex;

  const hull = pbr(bodyHex, { metalness: isKai ? 0.48 : 0.45, roughness: isKai ? 0.24 : 0.32, envMap: env });
  const navy = pbr(navyHex, { metalness: 0.65, roughness: 0.3, envMap: env });
  const trim = pbr(trimHex, { metalness: 0.85, roughness: 0.22, emissive: trimHex, emissiveIntensity: isKai ? 0.45 : 0.35, envMap: env });
  const glow = pbr(glowHex, { metalness: 0.2, roughness: 0.12, emissive: glowHex, emissiveIntensity: 1.6 });
  const plumeMat = makeEnginePlumeMaterial(glowHex);

  const offsets = isKai
    ? [[4, 0.8, 0], [-5.5, -0.4, -7.8], [-5.5, -0.4, 7.8]]
    : [[3.5, 0.4, 0], [-4.5, 0, -6.2], [-4.5, 0, 6.2]];

  const crafts = [];
  for (const [ox, oy, oz] of offsets) {
    const c = new THREE.Group();
    c.position.set(ox, oy, oz);

    const fuseGeo = new THREE.ConeGeometry(isKai ? 2.1 : 1.7, isKai ? 10.5 : 8.2, 4);
    fuseGeo.rotateZ(-Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, hull);
    fuse.scale.set(1, 0.42, 1.15);
    c.add(fuse);

    // Swept delta wings
    for (const s of [-1, 1]) {
      addBox(c, isKai ? 5.6 : 4.4, 0.38, isKai ? 4.8 : 3.8, isKai ? navy : hull, -1.6, -0.05, s * (isKai ? 3.2 : 2.5), 0, s * 0.42, 0);
      addBox(c, isKai ? 5.2 : 3.8, 0.22, 0.55, trim, -1.2, 0.18, s * (isKai ? 3.4 : 2.6), 0, s * 0.42, 0);
      if (isKai) {
        // Forward delta canards + twin superlong railguns
        addBox(c, 2.2, 0.22, 1.8, trim, 2.2, 0, s * 1.4, 0, s * 0.3, 0);
        addCyl(c, 0.18, 0.22, 6.8, 6, glow, 3.8, 0.1, s * 1.2, Math.PI / 2);
      }
    }
    if (isHyp) {
      addCyl(c, 0.2, 0.24, 7.6, 6, glow, 4.2, 0.1, 0, Math.PI / 2);
    }
    // Glowing canopy
    addBox(c, 2.4, 0.48, 0.95, glow, 0.8, 0.45, 0);
    addThruster(c, plumeMat, navy, -4.6, 0, 0, isKai ? 0.9 : 0.72, isKai ? 5.6 : 4.2);

    root.add(c);
    crafts.push(c);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    crafts.forEach((c, i) => {
      c.position.y = offsets[i][1] + Math.sin(t * 3.0 + i * 2.1) * 0.65;
    });
  };
  return root;
}

/**
 * Main factory: builds a bespoke 3D PBR model group for any ship typeId in SHIP_TYPES.
 * Always includes optional Aegis Hex Dome or Fresnel shield bubble for shielded ships.
 */
export function buildShipModel3D(typeId, envMap = null) {
  let model;
  switch (typeId) {
    case 'azoras': model = buildAzoras(envMap, false); break;
    case 'azoras_kai': model = buildAzoras(envMap, true); break;
    case 'asura_kai': model = buildAsuraKai(envMap); break;
    case 'nineveh': model = buildNineveh(envMap); break;
    case 'selene_kai':
      model = buildCarrier(envMap, {
        hullHex: 0xd9d2ef, trimHex: 0x9966ff, runwayHex: 0xc48bff, engineHex: 0xc48bff,
        fighterBody: 0xe6e0ff, fighterTrim: 0xc48bff, fighterCount: 3,
      });
      break;
    case 'eden_carrier':
      model = buildCarrier(envMap, {
        hullHex: 0xf0f6ff, trimHex: 0xf5cc6c, runwayHex: 0x78f5ff, engineHex: 0x78f5ff,
        fighterBody: 0xf4f8ff, fighterTrim: 0xf5cc6c, fighterCount: 4, isSuper: true,
      });
      break;
    case 'hephaestus': model = buildHephaestus(envMap); break;
    case 'hive_carrier':
      model = buildCarrier(envMap, {
        hullHex: 0x2d1033, trimHex: 0xff4f98, runwayHex: 0xff63a8, engineHex: 0xe655ff,
        fighterBody: 0x3b1238, fighterTrim: 0xff58a6, fighterCount: 3,
      });
      break;
    case 'corsair_carrier':
      model = buildCarrier(envMap, {
        hullHex: 0x3d352d, trimHex: 0xf0a838, runwayHex: 0xffd068, engineHex: 0xf5b84c,
        fighterBody: 0xc99c4c, fighterTrim: 0xffe08a, fighterCount: 3,
      });
      break;
    case 'vespera_flagship': model = buildVesperaFlagship(envMap); break;
    case 'acid_leviathan': model = buildAcidLeviathan(envMap); break;
    case 'syndicate_dreadnought': model = buildSyndicateDreadnought(envMap); break;
    case 'fortress_bastion': model = buildFortressBastion(envMap); break;
    case 'fenrir_kai':
      model = buildCompactShip(envMap, { hullHex: 0x262938, trimHex: 0xff944d, glowHex: 0xffb366, length: 21, width: 9.5, wings: true });
      break;
    case 'corsair_cruiser':
      model = buildCompactShip(envMap, { hullHex: 0x343844, trimHex: 0xf5b84c, glowHex: 0xffd97a, length: 20, width: 8.5, wings: true });
      break;
    case 'naga':
      model = buildCompactShip(envMap, { hullHex: 0xd9f5ee, trimHex: 0x2cd4a6, glowHex: 0x55ffd0, length: 18, width: 5.8, wings: true });
      break;
    case 'mars_kai':
      model = buildCompactShip(envMap, { hullHex: 0x2c2833, trimHex: 0xffb347, glowHex: 0xffc864, length: 18, width: 7.5, wings: true });
      break;
    case 'dir_medusa':
      model = buildCompactShip(envMap, { hullHex: 0x331424, trimHex: 0xff5c8a, glowHex: 0xff6e9c, length: 19, width: 8.2, wings: true, twinProng: true });
      break;
    case 'spore_destroyer':
      model = buildCompactShip(envMap, { hullHex: 0x2c1030, trimHex: 0xc45cff, glowHex: 0xdf78ff, length: 17, width: 7.2, wings: true });
      break;
    case 'pallas':
    case 'athena_kai':
    case 'dir_talos':
    case 'hyperion':
    case 'hyperion_kai':
      model = buildStrikeSquadron(envMap, typeId);
      break;
    default:
      model = buildAzoras(envMap, false);
      break;
  }

  // Attach Aegis Hex Dome for Hyperion Kai or Fresnel Shield Bubble for other major shielded ships
  if (typeId === 'hyperion_kai') {
    const aegisMat = makeAegisHexMaterial(0x5eeeff, 0xf5cc6c);
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(14.5, 2), aegisMat);
    dome.scale.set(1.15, 0.72, 1.05);
    dome.renderOrder = 4;
    model.add(dome);
    model.userData.shieldMesh = dome;
    model.userData.shieldMat = aegisMat;
  } else if (['azoras_kai', 'asura_kai', 'vespera_flagship', 'eden_carrier', 'selene_kai', 'fortress_bastion'].includes(typeId)) {
    const col = typeId === 'vespera_flagship' ? 0xff4f98 : (typeId === 'fortress_bastion' ? 0xff9d4a : 0x52d6ff);
    const rad = typeId === 'fortress_bastion' ? 30.5 : (typeId === 'vespera_flagship' ? 19.5 : 17.5);
    const sMat = makeFresnelBubbleMaterial(col);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 12), sMat);
    bubble.scale.set(typeId === 'fortress_bastion' ? 1.0 : 1.25, typeId === 'fortress_bastion' ? 1.0 : 0.62, 0.9);
    bubble.visible = false;
    bubble.renderOrder = 4;
    model.add(bubble);
    model.userData.shieldMesh = bubble;
    model.userData.shieldMat = sMat;
  }

  return model;
}

// === Reusable Shared Live 3D Ship Turntable Preview ===
let sharedTurntable = null;
let webglUnavailable = false;

export function isWebGLAvailable() {
  if (webglUnavailable) return false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: false })
      || c.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) {
      webglUnavailable = true;
      return false;
    }
    return true;
  } catch {
    webglUnavailable = true;
    return false;
  }
}

function getSharedTurntable() {
  if (sharedTurntable) return sharedTurntable;
  if (!isWebGLAvailable()) return null;
  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    const env = getStudioEnv(renderer);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.6, 0.5, 400);
    camera.position.set(36, 20, 38);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0x88ccff, 0x1a102b, 1.2));
    const key = new THREE.DirectionalLight(0xfff2dc, 2.2);
    key.position.set(30, 45, 25);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x4cb8ff, 1.4);
    rim.position.set(-28, 12, -28);
    scene.add(rim);

    // Holographic pedestal ring
    const ped = new THREE.Mesh(
      new THREE.RingGeometry(15.5, 16.6, 48),
      new THREE.MeshBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    ped.rotation.x = -Math.PI / 2;
    ped.position.y = -7.5;
    scene.add(ped);

    sharedTurntable = { renderer, env, scene, camera, ped, activeModel: null, activeType: null, rafId: null, mount: null };
    return sharedTurntable;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

export function mountShipTurntable(container, typeId, artKeyFallback = null) {
  if (!container) return;
  const tt = getSharedTurntable();
  if (!tt) {
    // Graceful 2D fallback when WebGL is unavailable (e.g., headless --disable-gpu)
    const imgUrl = artKeyFallback ? getShipPreviewDataUrl(artKeyFallback) : '';
    container.innerHTML = imgUrl
      ? `<img class="tt-fallback-img" src="${imgUrl}" alt="${typeId}">`
      : '';
    return;
  }

  const w = Math.max(180, container.clientWidth || 240);
  const h = Math.max(110, container.clientHeight || 145);
  tt.renderer.setSize(w, h, false);
  tt.renderer.domElement.style.width = '100%';
  tt.renderer.domElement.style.height = '100%';
  tt.camera.aspect = w / h;
  tt.camera.updateProjectionMatrix();

  if (tt.mount !== container || !container.contains(tt.renderer.domElement)) {
    container.innerHTML = '';
    container.appendChild(tt.renderer.domElement);
    tt.mount = container;
  }

  if (tt.activeType !== typeId) {
    if (tt.activeModel) tt.scene.remove(tt.activeModel);
    tt.activeModel = buildShipModel3D(typeId, tt.env);
    tt.activeType = typeId;
    const box = new THREE.Box3().setFromObject(tt.activeModel);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(1, size.x, size.y, size.z);
    const norm = 26 / maxDim;
    tt.activeModel.scale.setScalar(norm);
    tt.activeModel.position.set(0, 0.8, 0);
    tt.scene.add(tt.activeModel);
  }

  if (!tt.rafId) {
    const start = performance.now();
    const tick = (now) => {
      if (!tt.mount || !document.body.contains(tt.mount)) {
        tt.rafId = null;
        return;
      }
      const t = (now - start) / 1000;
      if (tt.activeModel) {
        tt.activeModel.rotation.y = t * 0.55 + 0.55;
        tt.activeModel.userData.onUpdate?.(0.016, t);
      }
      tt.renderer.render(tt.scene, tt.camera);
      tt.rafId = requestAnimationFrame(tick);
    };
    tt.rafId = requestAnimationFrame(tick);
  }
}

export function stopShipTurntable() {
  if (sharedTurntable?.rafId) {
    cancelAnimationFrame(sharedTurntable.rafId);
    sharedTurntable.rafId = null;
  }
}
