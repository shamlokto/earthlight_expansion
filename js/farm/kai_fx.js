// Hyperion Kai (HU-SN9K) bespoke WebGL2 visual engineering:
// - Procedural PMREM studio envMap so pearlescent white, obsidian-navy & royal-gold PBR armor gleams under NoToneMapping
// - Custom GLSL ShaderMaterials for Aegis Hex Shield, Super Particle Beam Sword blade, 3D swept slash crescent, and plasma afterburners
// - Bespoke articulated Robot (hyperionKaiRobot) & +Z-oriented Aerospace Fighter (hyperionKaiJet) with zero Pallas GLB reuse
import * as THREE from 'three';

const ENV_CACHE = new WeakMap();

export function studioEnv(renderer) {
  if (!renderer || typeof renderer.getContext !== 'function') return null;
  if (ENV_CACHE.has(renderer)) return ENV_CACHE.get(renderer);
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x162033);
    const panel = (w, h, color, pos, rot) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(...pos);
      m.rotation.set(...rot);
      room.add(m);
    };
    panel(18, 18, 0xf8fbff, [0, 9, 0], [Math.PI / 2, 0, 0]);
    panel(16, 8, 0x7ef4ff, [0, 3, 10], [0, Math.PI, 0]);
    panel(14, 8, 0xffe09a, [10, 3.5, 0], [0, -Math.PI / 2, 0]);
    panel(14, 8, 0x9ab8ff, [-10, 3.5, 0], [0, Math.PI / 2, 0]);
    panel(16, 8, 0xd8a8ff, [0, 2.5, -10], [0, 0, 0]);
    panel(20, 20, 0x1b2436, [0, -6, 0], [-Math.PI / 2, 0, 0]);
    const rt = pmrem.fromScene(room, 0.04);
    room.traverse((o) => { if (o.isMesh) { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); } });
    pmrem.dispose();
    ENV_CACHE.set(renderer, rt.texture);
    return rt.texture;
  } catch {
    return null;
  }
}

export function makeAegisMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.62 },
      uHit: { value: 0 },
      uHitDir: { value: new THREE.Vector3(0, 0.2, 1) },
      uRecharge: { value: 0 },
      uRatio: { value: 1 },
      uColorA: { value: new THREE.Color(0x4ef6ff) },
      uColorB: { value: new THREE.Color(0xffd66b) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uHit;
      uniform vec3 uHitDir;
      uniform float uRecharge;
      uniform float uRatio;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;

      float hexEdge(vec2 p) {
        p *= 7.5;
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
        return smoothstep(0.41, 0.49, d);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndv, 2.35);

        vec3 an = abs(vLocal);
        float hx = hexEdge(vLocal.yz);
        float hy = hexEdge(vLocal.xz);
        float hz = hexEdge(vLocal.xy);
        vec3 w = pow(an, vec3(4.0));
        w /= max(0.0001, w.x + w.y + w.z);
        float hex = hx * w.x + hy * w.y + hz * w.z;

        float scan = smoothstep(0.84, 1.0, sin(vLocal.y * 8.0 - uTime * 3.4) * 0.5 + 0.5);
        float angDist = acos(clamp(dot(normalize(vLocal), normalize(uHitDir)), -1.0, 1.0));
        float wavePos = (1.0 - uHit) * 2.4;
        float ripple = uHit * exp(-pow((angDist - wavePos) * 5.2, 2.0));
        float hitGlow = uHit * exp(-angDist * 2.6);

        float recBand = uRecharge * smoothstep(0.7, 1.0, sin(vLocal.y * 14.0 - uTime * 7.5) * 0.5 + 0.5);
        float fillMask = smoothstep(-1.05, 1.05, vLocal.y);
        float activeSlice = uRecharge > 0.01 ? (1.0 - smoothstep(uRatio - 0.08, uRatio + 0.08, fillMask)) : 1.0;

        vec3 col = mix(uColorA, uColorB, clamp(fresnel * 0.72 + ripple * 0.85 + (1.0 - uRatio) * 0.35, 0.0, 1.0));
        float alpha = (fresnel * 0.58 + hex * (0.14 + fresnel * 0.42 + scan * 0.24) + ripple * 0.95 + hitGlow * 0.45 + recBand * 0.35) * uOpacity * activeSlice;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col * (1.1 + ripple * 0.9 + hitGlow * 0.6), clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

export function makePlasmaBladeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSwing: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwing;
      varying vec2 vUv;
      void main() {
        float edge = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float tip = (1.0 - smoothstep(0.72, 1.0, vUv.y)) * smoothstep(0.0, 0.08, vUv.y);
        float flow = sin(vUv.y * 18.0 - uTime * 16.0) * 0.5 + 0.5;
        float arc = sin(vUv.y * 34.0 - uTime * 28.0 + vUv.x * 9.0) * 0.5 + 0.5;
        float core = pow(edge, 3.2);
        vec3 cyan = vec3(0.32, 0.97, 1.0);
        vec3 violet = vec3(0.72, 0.36, 1.0);
        vec3 white = vec3(1.0, 0.99, 1.0);
        vec3 col = mix(violet, cyan, clamp(edge * 0.8 + flow * 0.35, 0.0, 1.0));
        col = mix(col, white, clamp(core * 1.2 + uSwing * 0.4, 0.0, 1.0));
        float alpha = clamp((pow(edge, 1.35) * 0.85 + arc * 0.25 * edge) * tip * (0.82 + uSwing * 0.45), 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * (1.15 + uSwing * 0.55), alpha);
      }
    `,
  });
}

export function makeAfterburnerMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uThrust: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uThrust;
      varying vec2 vUv;
      void main() {
        float y = vUv.y;
        float diamond = pow(sin(y * 22.0 - uTime * 34.0) * 0.5 + 0.5, 2.0);
        float fade = smoothstep(0.0, 0.16, y) * pow(1.0 - y, 1.35);
        vec3 core = vec3(0.92, 0.99, 1.0);
        vec3 cyan = vec3(0.28, 0.95, 1.0);
        vec3 violet = vec3(0.68, 0.34, 1.0);
        vec3 col = mix(violet, cyan, 1.0 - y * 0.85);
        col = mix(col, core, diamond * 0.55 + (1.0 - y) * 0.45);
        float alpha = fade * (0.65 + 0.35 * diamond) * clamp(uThrust, 0.4, 1.5);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * 1.25, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

// Custom 3D swept plasma-crescent slash ribbon for the Super Particle Beam Sword
export function makeSlashRibbonMesh(radius = 3.1, arcAngle = 2.65) {
  const segs = 36;
  const innerR = radius * 0.36;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = (u - 0.5) * arcAngle;
    const c = Math.cos(a), s = Math.sin(a);
    const bulge = Math.sin(u * Math.PI);
    const rIn = innerR + (1 - bulge) * 0.45;
    const rOut = radius * (0.82 + 0.24 * bulge);
    const yLift = Math.sin(u * Math.PI) * 0.28;
    pos.push(s * rIn, yLift * 0.4, c * rIn);
    uvs.push(u, 0);
    pos.push(s * rOut, yLift, c * rOut);
    uvs.push(u, 1);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float head = clamp(uProgress * 1.35, 0.01, 1.2);
        float tail = max(0.0, head - 0.85);
        float sweep = smoothstep(tail, max(tail + 0.01, head), vUv.x) * (1.0 - smoothstep(head, head + 0.08, vUv.x));
        float bladeEdge = smoothstep(0.0, 0.22, vUv.y) * pow(vUv.y, 0.55) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
        float outerFlare = smoothstep(0.62, 0.92, vUv.y);
        float streak = sin(vUv.x * 26.0 - uTime * 24.0 + vUv.y * 8.0) * 0.5 + 0.5;
        vec3 violet = vec3(0.70, 0.30, 1.0);
        vec3 cyan = vec3(0.30, 0.96, 1.0);
        vec3 white = vec3(1.0, 0.98, 1.0);
        vec3 col = mix(violet, cyan, clamp(vUv.y * 0.9 + streak * 0.25, 0.0, 1.0));
        col = mix(col, white, clamp(outerFlare * 0.85 + smoothstep(head - 0.14, head, vUv.x) * 0.65, 0.0, 1.0));
        float fade = 1.0 - smoothstep(0.62, 1.0, uProgress);
        float alpha = sweep * (bladeEdge + outerFlare * 0.65) * fade * (0.85 + 0.25 * streak);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * 1.35, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 14;
  return { mesh, mat };
}

function attachAegisAPI(host, mesh, mat, baseOpacity = 0.62) {
  let hitVal = 0;
  let ratioVal = 1;
  let rechargingVal = false;
  let activeVal = true;
  mesh.renderOrder = 12;
  host.userData.aegis = {
    mesh,
    mat,
    hit(dir) {
      hitVal = 1.0;
      if (dir && dir.isVector3 && dir.lengthSq() > 1e-6) mat.uniforms.uHitDir.value.copy(dir).normalize();
      mat.uniforms.uHit.value = 1.0;
    },
    setState(ratio, recharging = false, active = true) {
      ratioVal = Math.max(0, Math.min(1, ratio));
      rechargingVal = !!recharging;
      activeVal = !!active;
      mesh.visible = activeVal && (ratioVal > 0.005 || rechargingVal || hitVal > 0.04);
    },
    tick(dt, t) {
      mat.uniforms.uTime.value = t;
      if (hitVal > 0) {
        hitVal = Math.max(0, hitVal - dt * 2.4);
        mat.uniforms.uHit.value = hitVal;
      }
      mat.uniforms.uRatio.value = ratioVal;
      mat.uniforms.uRecharge.value = rechargingVal ? 1.0 : 0.0;
      mat.uniforms.uOpacity.value = activeVal ? baseOpacity * (0.35 + 0.65 * ratioVal) + hitVal * 0.45 : 0;
      mesh.visible = activeVal && (ratioVal > 0.005 || rechargingVal || hitVal > 0.04);
    },
  };
}

// Bespoke Sovereign Celestial Hyperion Kai Robot (HU-SN9K) — zero reuse of pallas.glb
export function buildHyperionKaiRobot(renderer) {
  const g = new THREE.Group();
  const envMap = studioEnv(renderer);
  const pbr = (color, metalness, roughness, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    if (envMap) { m.envMap = envMap; m.envMapIntensity = 1.25; }
    return m;
  };
  const pearl = pbr(0xf0f4fa, 0.34, 0.22);
  const pearlShade = pbr(0xd8e0ee, 0.40, 0.28);
  const obsidian = pbr(0x141b2c, 0.72, 0.28);
  const slate = pbr(0x24304a, 0.62, 0.32);
  const gold = pbr(0xf0c048, 0.88, 0.20);
  const crimson = pbr(0xc82a42, 0.50, 0.30);
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x54f2ff });
  const violetGlow = new THREE.MeshBasicMaterial({ color: 0xb668ff });
  const goldGlow = new THREE.MeshBasicMaterial({ color: 0xffe07a });

  const b = (w, h, d, m, x, y, z, p = g) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = true;
    p.add(o);
    return o;
  };
  const c = (rt, rb, h, m, x, y, z, p = g, seg = 12) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    o.position.set(x, y, z);
    o.castShadow = true;
    p.add(o);
    return o;
  };

  // Sculpted sovereign legs with angled knee vanes, gold pistons & split talon stabilizers
  const leg = (x) => {
    const p = new THREE.Group();
    b(0.28, 0.52, 0.32, obsidian, 0, -0.26, 0, p);
    b(0.24, 0.36, 0.14, pearl, 0, -0.24, 0.14, p);
    const knee = b(0.22, 0.28, 0.16, pearl, 0, -0.52, 0.19, p);
    knee.rotation.x = -0.22;
    b(0.08, 0.22, 0.05, gold, 0, -0.52, 0.27, p);
    b(0.30, 0.54, 0.36, pearl, 0, -0.82, 0, p);
    b(0.14, 0.42, 0.08, obsidian, 0, -0.82, 0.19, p);
    b(0.05, 0.32, 0.04, cyanGlow, 0, -0.82, 0.23, p);
    c(0.04, 0.04, 0.44, gold, 0, -0.78, -0.21, p, 8);
    b(0.36, 0.13, 0.66, obsidian, 0, -1.11, 0.10, p);
    b(0.24, 0.09, 0.22, pearl, 0, -1.06, 0.36, p);
    b(0.12, 0.06, 0.12, gold, 0, -1.05, 0.46, p);
    p.position.set(x, 1.18, 0);
    g.add(p);
    return p;
  };
  const L = leg(-0.29), R = leg(0.29);

  // Pelvis & armored waist skirt plates
  b(0.54, 0.24, 0.38, obsidian, 0, 1.24, 0);
  b(0.20, 0.26, 0.16, pearl, 0, 1.22, 0.20);
  b(0.12, 0.10, 0.06, gold, 0, 1.24, 0.28);
  for (const s of [-1, 1]) {
    const sk = b(0.20, 0.28, 0.34, pearlShade, s * 0.34, 1.18, 0.04);
    sk.rotation.z = s * 0.16;
    b(0.04, 0.22, 0.36, gold, s * 0.43, 1.16, 0.04).rotation.z = s * 0.16;
  }

  // Layered Sovereign Chest Cuirass & Arc Reactor Core
  b(0.92, 0.66, 0.56, obsidian, 0, 1.66, 0);
  b(0.84, 0.48, 0.18, pearl, 0, 1.72, 0.24);
  b(0.46, 0.30, 0.12, pearlShade, 0, 1.70, 0.31);
  b(0.24, 0.18, 0.06, obsidian, 0, 1.68, 0.36);
  const coreOuter = c(0.10, 0.10, 0.06, gold, 0, 1.68, 0.38, g, 16);
  coreOuter.rotation.x = Math.PI / 2;
  const coreGlow = c(0.065, 0.065, 0.07, cyanGlow, 0, 1.68, 0.39, g, 16);
  coreGlow.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const chev = b(0.24, 0.06, 0.08, gold, s * 0.26, 1.54, 0.34);
    chev.rotation.z = s * 0.26;
    b(0.16, 0.10, 0.14, gold, s * 0.28, 1.98, 0.16);
  }

  // Sovereign Head with swept Royal-Gold V-Fin Crown & Glowing Cyan Visor
  const head = new THREE.Group();
  head.position.set(0, 2.08, 0);
  g.add(head);
  b(0.32, 0.28, 0.36, pearl, 0, 0.08, 0, head);
  b(0.34, 0.10, 0.28, obsidian, 0, 0.22, -0.02, head);
  b(0.28, 0.07, 0.06, cyanGlow, 0, 0.09, 0.19, head);
  b(0.08, 0.07, 0.06, violetGlow, 0, 0.24, 0.15, head);
  for (const s of [-1, 1]) {
    const vfin = b(0.34, 0.045, 0.04, gold, s * 0.17, 0.30, 0.16, head);
    vfin.rotation.z = s * 0.42;
    vfin.rotation.y = -s * 0.22;
    b(0.06, 0.14, 0.22, pearlShade, s * 0.18, 0.04, 0.04, head);
  }

  // Twin Shoulder Seeker-Missile Pods (mounted above shoulders)
  for (const s of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(s * 0.56, 2.12, -0.08);
    pod.rotation.z = -s * 0.12;
    b(0.30, 0.26, 0.42, obsidian, 0, 0, 0, pod);
    b(0.32, 0.06, 0.44, pearl, 0, 0.14, 0, pod);
    b(0.33, 0.05, 0.08, gold, 0, 0.02, 0.20, pod);
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < 3; k++) {
        const tip = c(0.032, 0.032, 0.06, r === 0 ? crimson : goldGlow, (k - 1) * 0.085, (r - 0.5) * 0.10, 0.22, pod, 8);
        tip.rotation.x = Math.PI / 2;
      }
    }
    g.add(pod);
  }

  // Dorsal Seraphim Wing & Counter-Rotating Celestial Halo Array
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 2.04, -0.44);
  g.add(haloGroup);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.036, 10, 40), cyanGlow);
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.022, 8, 32), violetGlow);
  const haloGold = new THREE.Mesh(new THREE.TorusGeometry(0.59, 0.016, 8, 36), gold);
  haloGroup.add(haloOuter, haloInner, haloGold);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    b(0.07, 0.07, 0.09, gold, Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0, haloOuter);
  }
  for (const s of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(s * 0.42, 1.92, -0.34);
    wing.rotation.z = s * 0.42;
    wing.rotation.y = -s * 0.24;
    b(0.10, 1.28, 0.36, obsidian, 0, 0.20, 0, wing);
    b(0.055, 1.18, 0.38, pearl, s * 0.05, 0.24, 0, wing);
    b(0.04, 1.02, 0.08, gold, s * 0.08, 0.28, 0.16, wing);
    b(0.03, 0.96, 0.06, cyanGlow, s * 0.09, 0.28, 0.21, wing);
    const subWing = b(0.06, 0.86, 0.24, pearlShade, s * 0.22, -0.05, -0.08, wing);
    subWing.rotation.z = s * 0.30;
    b(0.03, 0.70, 0.06, violetGlow, s * 0.26, -0.04, 0.05, wing).rotation.z = s * 0.30;
    g.add(wing);
  }

  // Arms: Right Arm = Superlong Twin-Rail Sniper Rifle; Left Arm = Super Particle Beam Sword Gauntlet + Live GLSL Plasma Blade
  let swordBlade = null;
  let swordMat = null;
  const arm = (x, right) => {
    const p = new THREE.Group();
    b(0.42, 0.32, 0.44, pearl, 0, 0.04, 0, p);
    b(0.45, 0.08, 0.46, gold, 0, 0.18, 0, p);
    b(0.24, 0.70, 0.26, obsidian, 0, -0.44, 0, p);
    b(0.26, 0.22, 0.28, pearlShade, 0, -0.62, 0, p);
    if (right) {
      // Superlong Twin-Rail Sniper Rifle
      b(0.14, 0.18, 2.35, obsidian, 0, -0.72, 0.82, p);
      b(0.16, 0.07, 1.45, pearl, 0, -0.62, 0.42, p);
      b(0.045, 0.04, 2.05, cyanGlow, -0.045, -0.66, 0.98, p);
      b(0.045, 0.04, 2.05, violetGlow, 0.045, -0.66, 0.98, p);
      b(0.04, 0.035, 1.85, cyanGlow, 0, -0.79, 1.02, p);
      for (const z of [0.52, 0.96, 1.38, 1.78]) b(0.18, 0.21, 0.065, gold, 0, -0.72, z, p);
      const scope = c(0.05, 0.05, 0.50, slate, 0, -0.54, 0.38, p, 10);
      scope.rotation.x = Math.PI / 2;
      const lens = c(0.04, 0.04, 0.04, cyanGlow, 0, -0.54, 0.64, p, 10);
      lens.rotation.x = Math.PI / 2;
    } else {
      // Left Forearm: Super Particle Beam Sword Emitter Gauntlet + Animated GLSL Plasma Blade
      b(0.20, 0.18, 0.62, pearl, 0, -0.72, 0.16, p);
      b(0.22, 0.08, 0.42, obsidian, 0, -0.64, 0.18, p);
      for (const s of [-0.085, 0.085]) b(0.04, 0.05, 0.28, gold, s, -0.72, 0.52, p);
      const emitterCore = c(0.045, 0.055, 0.12, cyanGlow, 0, -0.72, 0.50, p, 10);
      emitterCore.rotation.x = Math.PI / 2;
      swordMat = makePlasmaBladeMaterial();
      const bladeGeo = new THREE.PlaneGeometry(0.32, 1.75, 1, 8);
      bladeGeo.translate(0, 0.875, 0);
      const b1 = new THREE.Mesh(bladeGeo, swordMat);
      const b2 = new THREE.Mesh(bladeGeo, swordMat);
      b2.rotation.y = Math.PI / 2;
      b1.renderOrder = b2.renderOrder = 11;
      swordBlade = new THREE.Group();
      swordBlade.add(b1, b2);
      swordBlade.position.set(0, -0.72, 0.54);
      swordBlade.rotation.x = Math.PI / 2;
      swordBlade.scale.set(0.65, 0.36, 0.65);
      p.add(swordBlade);
    }
    p.position.set(x, 1.92, 0);
    g.add(p);
    return p;
  };
  const A = arm(-0.62, false), B = arm(0.62, true);

  // Geodesic Aegis Shield Dome
  const aegisMat = makeAegisMaterial();
  const aegisMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.54, 3), aegisMat);
  aegisMesh.position.set(0, 1.32, 0);
  g.add(aegisMesh);
  attachAegisAPI(g, aegisMesh, aegisMat, 0.56);

  let swordFlare = 0;
  g.userData.mech = 'hyperion_kai';
  g.userData.limbs = { L, R, A, B, head };
  g.userData.triggerSword = () => { swordFlare = 1.0; };
  g.userData.onUpdate = (dt, t) => {
    haloOuter.rotation.z = t * 0.7;
    haloInner.rotation.z = -t * 1.1;
    haloGold.rotation.z = t * 0.35;
    if (swordMat) {
      swordMat.uniforms.uTime.value = t;
      swordFlare = Math.max(0, swordFlare - dt * 2.6);
      swordMat.uniforms.uSwing.value = swordFlare;
      const len = 0.36 + swordFlare * 1.05 + Math.sin(t * 5.0) * 0.03;
      const wid = 0.65 + swordFlare * 0.75;
      swordBlade.scale.set(wid, len, wid);
    }
    g.userData.aegis.tick(dt, t);
  };
  return g;
}

// Bespoke Sovereign Celestial Hyperion Kai Aerospace Plane — nose oriented along +Z, zero reuse of pallas_jet.glb
export function buildHyperionKaiJet(renderer) {
  const g = new THREE.Group();
  const envMap = studioEnv(renderer);
  const pbr = (color, metalness, roughness, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    if (envMap) { m.envMap = envMap; m.envMapIntensity = 1.25; }
    return m;
  };
  const pearl = pbr(0xf0f4fa, 0.34, 0.22);
  const pearlShade = pbr(0xd6deec, 0.40, 0.28);
  const obsidian = pbr(0x141b2c, 0.74, 0.26);
  const gold = pbr(0xf0c048, 0.88, 0.20);
  const crimson = pbr(0xc82a42, 0.52, 0.28);
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x54f2ff });
  const violetGlow = new THREE.MeshBasicMaterial({ color: 0xb668ff });
  const goldGlow = new THREE.MeshBasicMaterial({ color: 0xffe07a });

  const b = (w, h, d, m, x, y, z, p = g) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = true;
    p.add(o);
    return o;
  };
  const c = (rt, rb, h, m, x, y, z, p = g, seg = 12) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    o.position.set(x, y, z);
    o.castShadow = true;
    p.add(o);
    return o;
  };

  // Chined Aerospace Fuselage (nose along +Z, engines at -Z)
  const fuse = c(0.16, 0.28, 2.25, pearl, 0, 0.52, 0.05, g, 12);
  fuse.rotation.x = Math.PI / 2;
  b(0.46, 0.16, 1.85, obsidian, 0, 0.44, -0.05);
  b(0.24, 0.14, 1.75, pearl, 0, 0.62, -0.10);
  b(0.08, 0.06, 1.55, gold, 0, 0.70, -0.12);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.82, 12), pearl);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.52, 1.58);
  nose.castShadow = true;
  g.add(nose);
  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 8), gold);
  noseTip.rotation.x = Math.PI / 2;
  noseTip.position.set(0, 0.52, 2.02);
  g.add(noseTip);

  // Teardrop Cyan-Gold Sovereign Cockpit Canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), pbr(0x4ef6ff, 0.2, 0.12, { emissive: 0x1e88a8, emissiveIntensity: 0.75 }));
  canopy.scale.set(0.95, 0.58, 2.35);
  canopy.position.set(0, 0.69, 0.54);
  g.add(canopy);
  b(0.04, 0.06, 0.55, gold, 0, 0.78, 0.46);

  // Forward Canards (+Z)
  for (const s of [-1, 1]) {
    const can = b(0.56, 0.04, 0.24, pearl, s * 0.42, 0.50, 0.92);
    can.rotation.y = -s * 0.34;
    b(0.14, 0.045, 0.22, gold, s * 0.66, 0.50, 0.86).rotation.y = -s * 0.34;
  }

  // Split Swept Celestial Main Wings
  const wings = new THREE.Group();
  g.add(wings);
  g.userData.wings = wings;
  for (const s of [-1, 1]) {
    const mainW = b(1.38, 0.055, 0.64, pearl, s * 0.86, 0.48, -0.14, wings);
    mainW.rotation.y = s * 0.26;
    const edgeW = b(1.32, 0.062, 0.10, gold, s * 0.86, 0.49, 0.12, wings);
    edgeW.rotation.y = s * 0.26;
    const tipBlade = b(0.46, 0.05, 0.96, obsidian, s * 1.46, 0.48, 0.10, wings);
    tipBlade.rotation.y = -s * 0.14;
    b(0.06, 0.06, 0.88, cyanGlow, s * 1.62, 0.50, 0.14, wings).rotation.y = -s * 0.14;
    b(0.05, 0.05, 0.72, violetGlow, s * 1.32, 0.51, 0.06, wings).rotation.y = -s * 0.14;

    // Underwing Auto-MG Rotary Turrets (inner wings)
    const mg = c(0.05, 0.055, 1.05, obsidian, s * 0.58, 0.36, 0.24, wings, 8);
    mg.rotation.x = Math.PI / 2;
    const mgMuzzle = c(0.055, 0.055, 0.12, cyanGlow, s * 0.58, 0.36, 0.78, wings, 8);
    mgMuzzle.rotation.x = Math.PI / 2;
    b(0.08, 0.09, 0.32, gold, s * 0.58, 0.38, 0.05, wings);

    // Wing-Root Cluster-Missile Bays (mid wings)
    b(0.28, 0.14, 0.54, obsidian, s * 0.96, 0.37, -0.06, wings);
    b(0.30, 0.04, 0.56, gold, s * 0.96, 0.43, -0.06, wings);
    for (const dx of [-0.07, 0.07]) {
      const mtip = c(0.032, 0.032, 0.08, crimson, s * 0.96 + dx, 0.36, 0.23, wings, 6);
      mtip.rotation.x = Math.PI / 2;
    }

    // Canted Twin V-Tail Stabilizers (-Z)
    const vtail = b(0.05, 0.56, 0.48, pearlShade, s * 0.42, 0.76, -0.82);
    vtail.rotation.z = -s * 0.46;
    const vtrim = b(0.055, 0.48, 0.08, gold, s * 0.44, 0.78, -0.62);
    vtrim.rotation.z = -s * 0.46;
  }

  // Belly Earthlight Bomb Bay (ventral ordnance housing)
  b(0.36, 0.16, 0.88, obsidian, 0, 0.31, -0.08);
  const bombBody = c(0.10, 0.10, 0.66, crimson, 0, 0.24, -0.04, g, 10);
  bombBody.rotation.x = Math.PI / 2;
  const bombBand = c(0.108, 0.108, 0.12, goldGlow, 0, 0.24, 0.06, g, 10);
  bombBand.rotation.x = Math.PI / 2;

  // Twin Tail Thrusters + Animated GLSL Mach-Diamond Plasma Afterburners (-Z)
  const burnMat = makeAfterburnerMaterial();
  const burnCones = [];
  for (const s of [-0.28, 0.28]) {
    const noz = c(0.14, 0.16, 0.42, obsidian, s, 0.48, -1.04, g, 12);
    noz.rotation.x = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.02, 8, 18), gold);
    ring.position.set(s, 0.48, -1.24);
    g.add(ring);
    const coneGeo = new THREE.ConeGeometry(0.14, 0.92, 12, 1, true);
    coneGeo.translate(0, 0.46, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const cone = new THREE.Mesh(coneGeo, burnMat);
    cone.position.set(s, 0.48, -1.22);
    cone.renderOrder = 10;
    g.add(cone);
    burnCones.push(cone);
  }

  // Streamlined Geodesic Aegis Shield Envelope
  const aegisMat = makeAegisMaterial();
  const aegisMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.48, 3), aegisMat);
  aegisMesh.scale.set(1.22, 0.56, 1.42);
  aegisMesh.position.set(0, 0.52, 0.12);
  g.add(aegisMesh);
  attachAegisAPI(g, aegisMesh, aegisMat, 0.52);

  g.userData.mech = 'hyperion_kai';
  g.userData.onUpdate = (dt, t) => {
    burnMat.uniforms.uTime.value = t;
    const pulse = 0.92 + Math.sin(t * 26.0) * 0.12;
    for (const cone of burnCones) cone.scale.set(1, 1, pulse);
    g.userData.aegis.tick(dt, t);
  };
  return g;
}
