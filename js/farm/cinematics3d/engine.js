import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/addons/GLTFLoader.js';
import { buildHyperionKaiRobot } from '../kai_fx.js';

// ---- Shared GLB Cache & Procedural Auto-Rigger (from earthlight_expansion/js/farm/actors.js) ----
const gltfLoader = new GLTFLoader();
const glbCache = new Map();
const texLoader = new THREE.TextureLoader();

export function loadTiledTex(url, rx = 1, ry = 1) {
  const tx = texLoader.load(url);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.repeat.set(rx, ry);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 8;
  return tx;
}

export function loadGLBTemplate(url) {
  if (!glbCache.has(url)) {
    glbCache.set(
      url,
      new Promise((resolve) => {
        gltfLoader.load(
          url,
          (gltf) => resolve(gltf.scene),
          undefined,
          (err) => {
            console.warn('GLB failed:', url, err);
            resolve(null);
          }
        );
      })
    );
  }
  return glbCache.get(url);
}

export function rigFigurine(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const H = box.max.y - box.min.y;
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const y0 = box.min.y;
  const root = new THREE.Bone();
  const bone = (x, y) => {
    const b = new THREE.Bone();
    b.position.set(cx + x * H, y0 + y * H, cz);
    root.add(b);
    return b;
  };
  const HIP = 0.27, NECK = 0.55;
  const L = bone(-0.06, HIP), R = bone(0.06, HIP);
  const A = bone(-0.11, 0.5), B = bone(0.11, 0.5), head = bone(0, NECK);
  const out = new THREE.Group();
  out.add(root);
  out.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([root, L, R, A, B, head]);
  const ss = (a, b, v) => {
    const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const pos = g.attributes.position, n = pos.count;
    const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = (pos.getX(i) - cx) / H, y = (pos.getY(i) - y0) / H, ax = Math.abs(x);
      const arm = ss(0.10, 0.15, ax) * (1 - ss(NECK - 0.03, NECK + 0.005, y)) * ss(HIP - 0.02, HIP + 0.04, y);
      const leg = 1 - ss(HIP - 0.05, HIP + 0.03, y);
      const hd = ss(NECK - 0.015, NECK + 0.018, y);
      let b = 0, w = 0;
      if (arm > 0.01) { b = x < 0 ? 3 : 4; w = arm; }
      else if (leg > 0.01) { b = x < 0 ? 1 : 2; w = leg; }
      else if (hd > 0.01) { b = 5; w = hd; }
      idx[i * 4] = b; wt[i * 4] = w;
      idx[i * 4 + 1] = 0; wt[i * 4 + 1] = 1 - w;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
    const sm = new THREE.SkinnedMesh(g, o.material);
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    out.add(sm);
    sm.bind(skeleton, new THREE.Matrix4());
  }
  A.rotation.z = 0.52;
  B.rotation.z = -0.52;
  out.userData.limbs = { L, R, A, B, head };
  return out;
}

export async function placeGLB(parent, url, opts) {
  const tmpl = await loadGLBTemplate(url);
  if (!tmpl) return null;
  const root = opts.rig ? rigFigurine(tmpl.clone(true)) : tmpl.clone(true);
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = opts.castShadow !== false;
      obj.receiveShadow = true;
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const scale = opts.height / Math.max(size.y, 0.001);
  root.scale.setScalar(scale);
  root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  const holder = new THREE.Group();
  holder.add(root);
  holder.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
  holder.rotation.y = opts.rotY || 0;
  holder.userData.limbs = root.userData.limbs || null;
  holder.userData.rootScale = scale;
  parent.add(holder);
  return holder;
}

export function attachHoe(actorHolder) {
  if (!actorHolder || !actorHolder.userData.limbs) return;
  const rs = actorHolder.userData.rootScale || 1;
  const hoeGroup = new THREE.Group();
  const woodM = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.85 });
  const ironM = new THREE.MeshStandardMaterial({ color: 0x7e8a96, roughness: 0.42, metalness: 0.62 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017 / rs, 0.019 / rs, 1.22 / rs, 8), woodM);
  handle.position.y = 0.12 / rs;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.19 / rs, 0.024 / rs, 0.085 / rs), ironM);
  blade.position.set(0.07 / rs, 0.70 / rs, 0);
  blade.rotation.z = -0.25;
  handle.castShadow = true;
  blade.castShadow = true;
  hoeGroup.add(handle, blade);
  hoeGroup.position.set(0.16 / rs, -0.22 / rs, 0.06 / rs);
  hoeGroup.rotation.set(0.08, 0.25, -0.32);
  actorHolder.userData.limbs.B.add(hoeGroup);
}

// ---- Shared 3D O'Neill Space Colony Megastructure (Dawn / Day / Dusk / Night modes) ----
export function buildColonyMegastructure(scene, mode = 'dawn') {
  const isNight = mode === 'night' || mode === 'festival';
  const isDusk = mode === 'dusk';

  const spaceSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.36, 0.14, -0.92).normalize() },
      uHorizon: { value: new THREE.Color(isNight ? 0x161d36 : isDusk ? 0xd8744e : 0xf2b58e) },
      uAtmo: { value: new THREE.Color(isNight ? 0x0b1228 : isDusk ? 0x3b4880 : 0x3d7fd6) },
      uSpace: { value: new THREE.Color(0x060b1c) },
      uStarMult: { value: isNight ? 2.4 : isDusk ? 1.6 : 1.15 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uHorizon;
      uniform vec3 uAtmo;
      uniform vec3 uSpace;
      uniform float uStarMult;
      varying vec3 vDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.07 + vec2(1.7, 9.2); a *= 0.5; }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, -0.1, 1.0);
        vec3 col = mix(uHorizon, uAtmo, smoothstep(-0.02, 0.18, y));
        col = mix(col, uSpace, smoothstep(0.16, 0.62, y));

        float sunDot = max(dot(d, uSunDir), 0.0);
        if (uStarMult < 2.0) {
          col += vec3(1.15, 0.55, 0.25) * pow(sunDot, 8.0) * 0.55;
          col += vec3(3.0, 2.1, 1.2) * pow(sunDot, 220.0);
        }

        if (y > 0.10) {
          vec2 starUV = vec2(atan(d.x, d.z) * 58.0, asin(clamp(d.y, -1.0, 1.0)) * 58.0);
          vec2 cell = floor(starUV);
          vec2 f = fract(starUV) - 0.5;
          float h = hash(cell);
          if (h > 0.962) {
            float dist = length(f);
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + h * 120.0);
            float star = exp(-dist * dist * 48.0) * twinkle * smoothstep(0.10, 0.30, y);
            col += vec3(0.9, 0.96, 1.15) * star * uStarMult;
          }
        }

        // Photoreal/Ghibli crescent Earth in the upper-left glass bay
        vec3 earthDir = normalize(vec3(-0.22, 0.30, -0.93));
        float eAng = acos(clamp(dot(d, earthDir), -1.0, 1.0));
        float eRad = 0.085;
        if (eAng < eRad * 1.35) {
          float halo = exp(-max(eAng - eRad, 0.0) * 42.0) * 0.55;
          col += vec3(0.28, 0.62, 1.15) * halo;
          if (eAng < eRad) {
            vec3 eUp = vec3(0.0, 1.0, 0.0);
            vec3 eRight = normalize(cross(earthDir, eUp));
            vec3 eTrueUp = cross(eRight, earthDir);
            vec2 local = vec2(dot(d - earthDir, eRight), dot(d - earthDir, eTrueUp)) / eRad;
            float z = sqrt(max(0.0, 1.0 - dot(local, local)));
            vec3 n = normalize(vec3(local.x, local.y, z));
            float lit = smoothstep(-0.18, 0.58, dot(n, normalize(vec3(-0.68, 0.35, 0.64))));
            vec2 sphereUV = vec2(atan(n.x, n.z) * 1.4, asin(clamp(n.y, -1.0, 1.0)) * 2.2);
            float cont = fbm(sphereUV * 1.6 + vec2(2.3, 0.8));
            float cloudSwirl = fbm(sphereUV * 2.6 + vec2(uTime * 0.015, -0.5) + vec2(fbm(sphereUV * 2.0) * 0.8));
            vec3 ocean = vec3(0.08, 0.28, 0.68);
            vec3 land = mix(vec3(0.22, 0.48, 0.28), vec3(0.56, 0.52, 0.34), smoothstep(0.58, 0.78, cont));
            vec3 earthSurf = mix(ocean, land, smoothstep(0.49, 0.56, cont));
            earthSurf = mix(earthSurf, vec3(0.96, 0.99, 1.05), smoothstep(0.48, 0.72, cloudSwirl) * 0.82);
            float rim = pow(1.0 - z, 3.2);
            vec3 earthCol = earthSurf * (0.06 + lit * 1.28) + vec3(0.38, 0.76, 1.32) * rim * (0.22 + lit * 0.95);
            col = mix(col, earthCol, smoothstep(eRad, eRad - 0.004, eAng));
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(720, 48, 32), spaceSkyMat));

  const colonyGroup = new THREE.Group();
  colonyGroup.position.set(0, 162, -140);
  scene.add(colonyGroup);

  const COL_R = 148, COL_LEN = 520;
  const cylWallMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: isNight ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uNight;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      void main() {
        if (vWorldPos.y < 14.0) discard;
        float sector = fract(vUv.x * 3.0 + 0.16);
        float isWindow = step(0.56, sector);
        float beamDist = min(abs(sector - 0.56), min(sector, 1.0 - sector));
        float longBeam = 1.0 - smoothstep(0.008, 0.018, beamDist);

        if (isWindow > 0.5 && longBeam < 0.5) {
          float mullionZ = abs(fract(vUv.y * 28.0) - 0.5);
          float mullionX = abs(fract(sector * 16.0) - 0.5);
          float grid = max(1.0 - smoothstep(0.012, 0.025, mullionZ), 1.0 - smoothstep(0.015, 0.03, mullionX));
          vec3 glassCol = mix(vec3(0.28, 0.48, 0.72), vec3(0.22, 0.30, 0.42), grid);
          float alpha = mix(0.10, 0.46, grid) * smoothstep(14.0, 42.0, vWorldPos.y);
          gl_FragColor = vec4(glassCol, alpha);
          return;
        }
        if (longBeam > 0.5) {
          gl_FragColor = vec4(mix(vec3(0.38, 0.46, 0.58), vec3(0.15, 0.20, 0.30), uNight), 0.78 * smoothstep(14.0, 32.0, vWorldPos.y));
          return;
        }

        vec2 landUV = vec2(sector * 5.2, vUv.y * 14.0);
        vec2 cell = floor(landUV);
        vec2 f = fract(landUV);
        float id = hash(cell);
        vec3 c1 = vec3(0.26, 0.52, 0.28), c2 = vec3(0.48, 0.64, 0.30), c3 = vec3(0.72, 0.64, 0.36), c4 = vec3(0.16, 0.36, 0.24);
        vec3 land = id < 0.30 ? c1 : (id < 0.58 ? c2 : (id < 0.78 ? c3 : c4));
        land *= mix(0.76, 1.0, smoothstep(0.0, 0.06, f.x) * smoothstep(0.0, 0.06, f.y));
        land *= mix(1.0, 0.16, uNight);

        if (id > 0.80) {
          float winGlow = step(0.55, hash(floor(landUV * 6.0)));
          land += vec3(1.3, 0.92, 0.45) * winGlow * mix(0.45, 1.25, uNight);
        }

        float rCenter = 0.28 + 0.08 * sin(vUv.y * 18.0 + sector * 3.0);
        float river = 1.0 - smoothstep(0.022, 0.042, abs(sector - rCenter));
        land = mix(land, mix(vec3(0.65, 0.90, 1.18), vec3(0.14, 0.26, 0.44), uNight), river);

        float distFade = smoothstep(14.0, 48.0, vWorldPos.y);
        vec3 hazeCol = mix(vec3(0.46, 0.68, 0.92), vec3(0.08, 0.12, 0.24), uNight);
        gl_FragColor = vec4(mix(land, hazeCol, 0.34), 0.90 * distFade);
      }
    `,
  });

  const cylGeo = new THREE.CylinderGeometry(COL_R, COL_R, COL_LEN, 72, 1, true);
  cylGeo.rotateX(Math.PI / 2);
  colonyGroup.add(new THREE.Mesh(cylGeo, cylWallMat));

  const ribMat = new THREE.MeshBasicMaterial({
    color: isNight ? 0x2a3852 : 0x6f89a8,
    transparent: true,
    opacity: 0.62,
    fog: false,
  });
  const strutMat = new THREE.MeshBasicMaterial({
    color: isNight ? 0x3b4f70 : 0x8ea8c6,
    transparent: true,
    opacity: 0.36,
    fog: false,
  });

  for (const rz of [-220, -140, -60, 20, 100]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(COL_R - 1.5, 1.8, 8, 64), ribMat);
    rib.position.z = rz;
    colonyGroup.add(rib);
    for (let k = 0; k < 7; k++) {
      const ang = Math.PI * 0.16 + (k / 6) * Math.PI * 0.68;
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 8, 8),
        new THREE.MeshBasicMaterial({ color: isNight ? 0xffb860 : 0xffd28a, fog: false })
      );
      beacon.position.set(Math.cos(ang) * (COL_R - 4.2), Math.sin(ang) * (COL_R - 4.2), rz);
      colonyGroup.add(beacon);
    }
  }

  const sunTubeCore = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, COL_LEN * 0.95, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: isNight ? new THREE.Color(0.45, 0.62, 1.15) : new THREE.Color(2.2, 1.85, 1.45),
      transparent: true,
      opacity: 0.42,
      fog: false,
    })
  );
  sunTubeCore.rotation.x = Math.PI / 2;
  colonyGroup.add(sunTubeCore);

  for (let z = -210; z <= 110; z += 55) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.45, 8, 24), ribMat);
    collar.position.z = z;
    colonyGroup.add(collar);
    for (const a of [0.42, Math.PI - 0.42]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, COL_R - 6, 4), strutMat);
      strut.position.set(Math.cos(a) * (COL_R * 0.5), Math.sin(a) * (COL_R * 0.5), z);
      strut.rotation.z = a - Math.PI / 2;
      colonyGroup.add(strut);
    }
  }

  const endCapHub = new THREE.Mesh(
    new THREE.TorusGeometry(26, 1.3, 10, 40),
    new THREE.MeshBasicMaterial({ color: isNight ? 0x45608a : 0x9cb8d8, transparent: true, opacity: 0.24, fog: false })
  );
  endCapHub.position.z = -258;
  colonyGroup.add(endCapHub);

  const shuttles = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.2, 6), new THREE.MeshBasicMaterial({ color: 0xe6eef8, fog: false }));
    hull.rotation.x = -Math.PI / 2;
    const engine = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 3.0), fog: false }));
    engine.position.z = 2.3;
    const trail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.55, 22, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x99d0ff, transparent: true, opacity: 0.45, fog: false })
    );
    trail.rotation.x = Math.PI / 2;
    trail.position.z = 13.5;
    g.add(hull, engine, trail);
    g.userData = { x: -36 + i * 24, y: -48 + (i % 2) * 18, z0: -180 + i * 95, speed: 14 + i * 3.5 };
    colonyGroup.add(g);
    shuttles.push(g);
  }

  return {
    update(timeSec) {
      spaceSkyMat.uniforms.uTime.value = timeSec;
      cylWallMat.uniforms.uTime.value = timeSec;
      for (const sh of shuttles) {
        const u = sh.userData;
        const z = ((u.z0 - timeSec * u.speed + 260) % 520) - 260;
        sh.position.set(u.x, u.y + Math.sin(timeSec * 0.6 + u.x) * 1.5, z);
      }
    },
  };
}

// ---- Cinematic Multi-Pass Post-Processor (pmndrs/postprocessing grade: Depth-of-Field + 3-Scale Bloom + Chromatic Aberration + ACES Filmic) ----
export function createPostProcessor(renderer) {
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsqGeo = new THREE.PlaneGeometry(2, 2);

  const depthTex = new THREE.DepthTexture(1280, 720);
  depthTex.type = THREE.UnsignedIntType;
  const rtScene = new THREE.WebGLRenderTarget(1280, 720, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    depthTexture: depthTex,
  });
  const rtBright = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, depthBuffer: false });
  const rtBlurA = new THREE.WebGLRenderTarget(320, 180, { type: THREE.HalfFloatType, depthBuffer: false });
  const rtBlurB = new THREE.WebGLRenderTarget(320, 180, { type: THREE.HalfFloatType, depthBuffer: false });
  const rtWideA = new THREE.WebGLRenderTarget(160, 90, { type: THREE.HalfFloatType, depthBuffer: false });
  const rtWideB = new THREE.WebGLRenderTarget(160, 90, { type: THREE.HalfFloatType, depthBuffer: false });

  const quadVS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: 1.22 } },
    vertexShader: quadVS,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uThreshold;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.65, l), 1.0);
      }
    `,
  });
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1 / 320, 0) } },
    vertexShader: quadVS,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uDir;
      varying vec2 vUv;
      void main() {
        vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;
        s += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.316216;
        s += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.316216;
        s += texture2D(tDiffuse, vUv + uDir * 3.2307).rgb * 0.070270;
        s += texture2D(tDiffuse, vUv - uDir * 3.2307).rgb * 0.070270;
        gl_FragColor = vec4(s, 1.0);
      }
    `,
  });
  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tDepth: { value: depthTex },
      tBloom: { value: null },
      tBloomWide: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uNear: { value: 0.1 },
      uFar: { value: 1400.0 },
      uFocusDist: { value: 12.0 },
      uDofStrength: { value: 0.55 },
      uBloomStrength: { value: 0.36 },
      uTime: { value: 0 },
      uWarmth: { value: 1.0 },
    },
    vertexShader: quadVS,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tDepth;
      uniform sampler2D tBloom;
      uniform sampler2D tBloomWide;
      uniform vec2 uTexel;
      uniform float uNear;
      uniform float uFar;
      uniform float uFocusDist;
      uniform float uDofStrength;
      uniform float uBloomStrength;
      uniform float uTime;
      uniform float uWarmth;
      varying vec2 vUv;

      float linearDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
      }

      vec3 acesFilm(vec3 x) {
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

      void main() {
        vec2 q = vUv - 0.5;
        float r2 = dot(q, q);

        // Subtle lens chromatic aberration near frame edges
        vec2 caOff = q * r2 * 0.0042;
        vec3 baseCol = vec3(
          texture2D(tScene, vUv + caOff).r,
          texture2D(tScene, vUv).g,
          texture2D(tScene, vUv - caOff).b
        );

        // Soft Depth-of-Field bokeh blur on far background (keeps crisp focus on hero distance!)
        float rawD = texture2D(tDepth, vUv).r;
        float linD = linearDepth(rawD);
        float coc = clamp((linD - uFocusDist * 1.45) / (uFocusDist * 3.8), 0.0, 1.0) * uDofStrength;
        // Keep sky dome crisp (don't blur Earth/stars)
        coc *= 1.0 - smoothstep(140.0, 220.0, linD);

        vec3 col = baseCol;
        if (coc > 0.02) {
          float rad = coc * 3.2;
          vec3 bokeh = baseCol * 0.28;
          bokeh += texture2D(tScene, vUv + vec2( rad,  0.0) * uTexel).rgb * 0.12;
          bokeh += texture2D(tScene, vUv + vec2(-rad,  0.0) * uTexel).rgb * 0.12;
          bokeh += texture2D(tScene, vUv + vec2( 0.0,  rad) * uTexel).rgb * 0.12;
          bokeh += texture2D(tScene, vUv + vec2( 0.0, -rad) * uTexel).rgb * 0.12;
          bokeh += texture2D(tScene, vUv + vec2( rad,  rad) * uTexel * 0.72).rgb * 0.06;
          bokeh += texture2D(tScene, vUv + vec2(-rad,  rad) * uTexel * 0.72).rgb * 0.06;
          bokeh += texture2D(tScene, vUv + vec2( rad, -rad) * uTexel * 0.72).rgb * 0.06;
          bokeh += texture2D(tScene, vUv + vec2(-rad, -rad) * uTexel * 0.72).rgb * 0.06;
          col = mix(baseCol, bokeh, smoothstep(0.02, 0.4, coc));
        }

        // Dual-scale silky cinematic bloom (tight core + wide atmospheric halation)
        vec3 bloomTight = texture2D(tBloom, vUv).rgb;
        vec3 bloomWide = texture2D(tBloomWide, vUv).rgb;
        col += (bloomTight * 0.62 + bloomWide * 0.52) * uBloomStrength;

        // Filmic split-tone color grading (rich cool shadows + warm sunlit highlights)
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 warmHi = mix(vec3(0.98, 1.0, 1.04), vec3(1.07, 1.01, 0.93), uWarmth);
        col = mix(col * vec3(0.93, 0.98, 1.06), col * warmHi, smoothstep(0.16, 0.85, lum));

        // Gentle S-curve contrast lift + ACES Filmic tone mapping
        col = pow(acesFilm(col * 1.07), vec3(1.0 / 2.2));
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.12);

        // Soft anamorphic vignette + fine film grain
        col *= clamp(1.0 - r2 * 0.38, 0.66, 1.0);
        col += (hash(vUv * 900.0 + fract(uTime) * 37.0) - 0.5) * 0.012;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const fsqMesh = new THREE.Mesh(fsqGeo, compositeMat);
  postScene.add(fsqMesh);

  return {
    setSize(rw, rh) {
      rtScene.setSize(rw, rh);
      rtBright.setSize(Math.max(2, rw >> 1), Math.max(2, rh >> 1));
      rtBlurA.setSize(Math.max(2, rw >> 2), Math.max(2, rh >> 2));
      rtBlurB.setSize(Math.max(2, rw >> 2), Math.max(2, rh >> 2));
      rtWideA.setSize(Math.max(2, rw >> 3), Math.max(2, rh >> 3));
      rtWideB.setSize(Math.max(2, rw >> 3), Math.max(2, rh >> 3));
      compositeMat.uniforms.uTexel.value.set(1 / Math.max(2, rw), 1 / Math.max(2, rh));
    },
    render(scene, camera, timeSec, bloomEnabled, bloomStrength = 0.36, threshold = 1.22, warmth = 1.0, focusDist = 14.0, dofStrength = 0.55) {
      compositeMat.uniforms.uTime.value = timeSec;
      compositeMat.uniforms.uWarmth.value = warmth;
      compositeMat.uniforms.uNear.value = camera.near;
      compositeMat.uniforms.uFar.value = camera.far;
      compositeMat.uniforms.uFocusDist.value = focusDist;
      compositeMat.uniforms.uDofStrength.value = bloomEnabled ? dofStrength : 0.0;
      brightMat.uniforms.uThreshold.value = threshold;

      renderer.setRenderTarget(rtScene);
      renderer.render(scene, camera);

      if (bloomEnabled) {
        brightMat.uniforms.tDiffuse.value = rtScene.texture;
        fsqMesh.material = brightMat;
        renderer.setRenderTarget(rtBright);
        renderer.render(postScene, postCam);

        fsqMesh.material = blurMat;
        blurMat.uniforms.tDiffuse.value = rtBright.texture;
        blurMat.uniforms.uDir.value.set(1.6 / rtBlurA.width, 0);
        renderer.setRenderTarget(rtBlurA);
        renderer.render(postScene, postCam);

        blurMat.uniforms.tDiffuse.value = rtBlurA.texture;
        blurMat.uniforms.uDir.value.set(0, 1.6 / rtBlurB.height);
        renderer.setRenderTarget(rtBlurB);
        renderer.render(postScene, postCam);

        // Wide atmospheric halation pass (half-res of tight bloom)
        blurMat.uniforms.tDiffuse.value = rtBlurB.texture;
        blurMat.uniforms.uDir.value.set(2.2 / rtWideA.width, 0);
        renderer.setRenderTarget(rtWideA);
        renderer.render(postScene, postCam);

        blurMat.uniforms.tDiffuse.value = rtWideA.texture;
        blurMat.uniforms.uDir.value.set(0, 2.2 / rtWideB.height);
        renderer.setRenderTarget(rtWideB);
        renderer.render(postScene, postCam);
      }

      compositeMat.uniforms.tScene.value = rtScene.texture;
      compositeMat.uniforms.tDepth.value = rtScene.depthTexture;
      compositeMat.uniforms.tBloom.value = rtBlurB.texture;
      compositeMat.uniforms.tBloomWide.value = rtWideB.texture;
      compositeMat.uniforms.uBloomStrength.value = bloomEnabled ? bloomStrength : 0.0;
      fsqMesh.material = compositeMat;
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
  };
}

// ---- Shortest-Arc Angle Interpolation (prevents backward 280-degree spins!) ----
export function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// ---- Natural Bipedal Walk Cycle & Idle Helper ----
export function animateWalkCycle(actor, phase, weight, opts = {}) {
  if (!actor) return;
  const w = Math.max(0, Math.min(1, weight));
  const baseY = opts.baseY ?? 0;
  const strideBounce = Math.abs(Math.sin(phase)) * 0.036 * w;
  actor.position.y = baseY + strideBounce;

  const l = actor.userData.limbs;
  if (!l) return;
  const legSwing = Math.sin(phase) * 0.50 * w;
  const armSwing = Math.sin(phase) * 0.34 * w;
  l.L.rotation.x = legSwing;
  l.R.rotation.x = -legSwing;
  l.A.rotation.x = -armSwing + (opts.armPitchL ?? 0);
  l.B.rotation.x = armSwing + (opts.armPitchR ?? 0);
  l.A.rotation.z = opts.armZ ?? 0.52;
  l.B.rotation.z = -(opts.armZ ?? 0.52);
  l.head.rotation.x = (opts.headPitch ?? 0) + Math.sin(phase * 2) * 0.015 * w;
  l.head.rotation.y = opts.headYaw ?? 0;
  l.head.rotation.z = Math.cos(phase) * 0.02 * w;
}

// ---- Hyperion Kai / Pallas Humanoid Mech Builder (matches earthlight_expansion/js/farm/actors.js) ----
function buildHyperionAttachments() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2833, metalness: 0.62, roughness: 0.32 });
  const em = new THREE.MeshStandardMaterial({ color: 0x26b872, metalness: 0.45, roughness: 0.30 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c244, metalness: 0.72, roughness: 0.25 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.65, 2.5, 1.45) });
  const cyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 2.8) });
  const b = (w, h, d, m, x, y, z) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  // Dorsal Corona Halo Ring + twin swept sniper stabilizer wings
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.044, 10, 36), glowMat);
  halo.position.set(0, 2.08, -0.46);
  g.add(halo);
  const haloIn = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.022, 8, 30), cyanMat);
  haloIn.position.set(0, 2.08, -0.46);
  g.add(haloIn);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    b(0.09, 0.09, 0.12, gold, Math.cos(a) * 0.64, 2.08 + Math.sin(a) * 0.64, -0.46);
  }
  for (const s2 of [-1, 1]) {
    const w = b(0.10, 1.08, 0.42, dark, s2 * 0.64, 2.0, -0.38);
    w.rotation.z = s2 * 0.48;
    b(0.05, 0.88, 0.43, em, s2 * 0.69, 2.0, -0.38).rotation.z = s2 * 0.48;
    b(0.035, 0.68, 0.07, glowMat, s2 * 0.73, 2.05, -0.20).rotation.z = s2 * 0.48;
  }
  // Long-barrel Hyperion Rail Sniper Rifle mounted on the right arm
  b(0.13, 0.17, 2.15, dark, 0.72, 1.26, 0.72);
  b(0.055, 0.045, 1.80, glowMat, 0.72, 1.34, 0.86);
  b(0.05, 0.035, 1.56, cyanMat, 0.72, 1.18, 0.90);
  for (const z of [0.55, 1.0, 1.45]) b(0.16, 0.20, 0.065, gold, 0.72, 1.26, z);
  const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.48, 10), dark);
  sc.rotation.x = Math.PI / 2;
  sc.position.set(0.72, 1.42, 0.36);
  g.add(sc);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 10), cyanMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0.72, 1.42, 0.61);
  g.add(lens);
  g.userData.halo = halo;
  g.userData.haloIn = haloIn;
  return g;
}

export async function placeMech(parent, mechType = 'hyperion', opts = {}) {
  const height = opts.height || 3.6;
  if (mechType === 'hyperion_kai') {
    const holder = new THREE.Group();
    const kai = buildHyperionKaiRobot(opts.renderer || null);
    kai.scale.setScalar(height / 2.4);
    holder.add(kai);
    holder.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotY != null) holder.rotation.y = opts.rotY;
    holder.userData.onUpdate = kai.userData.onUpdate;
    holder.userData.aegis = kai.userData.aegis;
    parent.add(holder);
    return holder;
  }
  const holder = await placeGLB(parent, './art/farm/models/pallas.glb', {
    ...opts,
    height,
    rig: false,
  });
  if (!holder) return null;
  if (mechType === 'hyperion') {
    holder.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        if (o.material.color) o.material.color.lerp(new THREE.Color(0x46c88a), 0.38);
        if ('metalness' in o.material) o.material.metalness = Math.max(o.material.metalness || 0, 0.42);
        if ('roughness' in o.material) o.material.roughness = Math.min(o.material.roughness || 0.7, 0.38);
      }
    });
    const kit = buildHyperionAttachments();
    kit.scale.setScalar(height / 2.4);
    holder.add(kit);
    holder.userData.kit = kit;
  }
  return holder;
}

// ---- Shared Earth Area 30 Caldera Landscape (identical in Scene 2 Intro & Scene 3 Outro!) ----
export function earthCalderaHeight(x, z) {
  const r = Math.hypot(x, z + 10);
  const basin = Math.max(0, (r - 22) * 0.28);
  const rimWall = basin * basin * 0.045;
  const ridge = Math.sin(x * 0.095 + 0.6) * Math.cos(z * 0.085 - 0.3) * 2.2 * Math.min(1, Math.max(0, (r - 14) / 18));
  const detail = Math.sin(x * 0.23 - z * 0.19) * 0.35 * Math.min(1, Math.max(0, (r - 10) / 12));
  return rimWall + ridge + detail;
}

export async function buildEarthCalderaLandscape(scene, mode = 'storm') {
  const isDawn = mode === 'dawn';
  const cliffTex = loadTiledTex('./art/farm/textures/cliff_rock.webp', 26, 26);

  const gGeo = new THREE.PlaneGeometry(260, 260, 128, 128);
  gGeo.rotateX(-Math.PI / 2);
  const gp = gGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    gp.setY(i, earthCalderaHeight(gp.getX(i), gp.getZ(i)));
  }
  gGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({
    map: cliffTex,
    roughness: 0.92,
    color: isDawn ? 0x7b6a64 : 0x52465c,
  });
  const ground = new THREE.Mesh(gGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // Cracked caldera energy ring beneath Project Exodus's launch crater
  const crackRing = new THREE.Mesh(
    new THREE.RingGeometry(4.8, 7.0, 48),
    new THREE.MeshBasicMaterial({
      color: isDawn ? new THREE.Color(1.4, 0.72, 0.45) : new THREE.Color(1.8, 0.55, 2.8),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isDawn ? 0.42 : 0.72,
    })
  );
  crackRing.rotation.x = -Math.PI / 2;
  crackRing.position.set(0, earthCalderaHeight(0, -18) + 0.08, -18);
  scene.add(crackRing);

  // Identical ruined Earth landmarks so Scene 2 & Scene 3 clearly take place in the exact same caldera!
  const yAt = (x, z, off = 0) => earthCalderaHeight(x, z) + off;
  await Promise.all([
    placeGLB(scene, './art/farm/models/ruin_tower.glb', { x: -24, y: yAt(-24, -26, -0.3), z: -26, height: 18.0, rotY: 0.4 }),
    placeGLB(scene, './art/farm/models/ruin_tower.glb', { x: 25, y: yAt(25, -28, -0.3), z: -28, height: 19.5, rotY: -0.6 }),
    placeGLB(scene, './art/farm/models/ruin_tower.glb', { x: -34, y: yAt(-34, -8, -0.4), z: -8, height: 14.5, rotY: 1.1 }),
    placeGLB(scene, './art/farm/models/ruin_tower.glb', { x: 35, y: yAt(35, -10, -0.4), z: -10, height: 15.0, rotY: -1.2 }),
    placeGLB(scene, './art/farm/models/catacomb_arch.glb', { x: -13.5, y: yAt(-13.5, -5), z: -5, height: 7.0, rotY: 0.35 }),
    placeGLB(scene, './art/farm/models/catacomb_arch.glb', { x: 14.0, y: yAt(14.0, -5.5), z: -5.5, height: 7.0, rotY: -0.4 }),
    placeGLB(scene, './art/farm/models/ruin_wall.glb', { x: -19, y: yAt(-19, 6), z: 6, height: 4.2, rotY: 0.55 }),
    placeGLB(scene, './art/farm/models/ruin_wall.glb', { x: 18.5, y: yAt(18.5, 5), z: 5, height: 4.4, rotY: -0.48 }),
    placeGLB(scene, './art/farm/models/ruin_car.glb', { x: 10.5, y: yAt(10.5, 5.5), z: 5.5, height: 1.8, rotY: -0.8 }),
    placeGLB(scene, './art/farm/models/ruin_lamp.glb', { x: -7.5, y: yAt(-7.5, 2.5), z: 2.5, height: 3.4, rotY: 0 }),
    placeGLB(scene, './art/farm/models/ruin_lamp.glb', { x: 7.8, y: yAt(7.8, 2.2), z: 2.2, height: 3.4, rotY: 0 }),
    ...[
      [-16, -14, 2.6],
      [-9, -11, 2.0],
      [9.5, -12, 2.2],
      [17, -15, 2.8],
      [-14, 11, 2.4],
      [15, 10, 2.5],
    ].map(([rx, rz, rh], i) =>
      placeGLB(scene, './art/farm/models/rock.glb', { x: rx, y: yAt(rx, rz, -0.15), z: rz, height: rh, rotY: i * 1.15 })
    ),
  ]);

  return { ground, groundMat, crackRing };
}

// ---- Shared Articulated Project Exodus Collared Boss Titan (Scene 2 Intro & Scene 3 Fleeing Outro) ----
export function buildProjectExodusBoss(scene, { damaged = false } = {}) {
  const bossGroup = new THREE.Group();
  bossGroup.position.set(0, earthCalderaHeight(0, -18), -18);
  scene.add(bossGroup);

  const armorMat = new THREE.MeshStandardMaterial({ color: 0x222634, metalness: 0.78, roughness: 0.32 });
  const collarMat = new THREE.MeshBasicMaterial({
    color: damaged ? new THREE.Color(1.9, 0.75, 2.4) : new THREE.Color(2.2, 0.65, 3.4),
  });

  const torso = new THREE.Mesh(new THREE.OctahedronGeometry(3.8, 1), armorMat);
  torso.scale.set(1.18, 1.68, 0.96);
  torso.position.y = 8.0;
  torso.castShadow = true;
  bossGroup.add(torso);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.2, 6), armorMat);
  crown.position.y = 14.5;
  bossGroup.add(crown);

  for (const sx of [-4.8, 4.8]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.6, 2.8), armorMat);
    pauldron.position.set(sx, 9.4, 0.4);
    pauldron.rotation.z = sx < 0 ? 0.25 : -0.25;
    pauldron.castShadow = true;
    bossGroup.add(pauldron);
  }

  const eyeCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 24, 24),
    new THREE.MeshBasicMaterial({
      color: damaged ? new THREE.Color(2.6, 0.9, 2.2) : new THREE.Color(3.2, 0.85, 4.2),
    })
  );
  eyeCore.position.set(0, 8.8, 2.9);
  bossGroup.add(eyeCore);

  const collarRings = [];
  const ringSpecs = [
    { r: 6.2, tube: 0.17, y: 8.8, tilt: 0.22 },
    { r: 8.0, tube: 0.15, y: 8.8, tilt: -0.34 },
    { r: 9.8, tube: 0.13, y: 8.8, tilt: 0.12 },
  ];
  for (const rs of ringSpecs) {
    const rg = new THREE.Group();
    rg.position.y = rs.y;
    rg.rotation.x = rs.tilt;
    rg.add(new THREE.Mesh(new THREE.TorusGeometry(rs.r, rs.tube, 10, 64), collarMat));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const node = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.95), armorMat);
      node.position.set(Math.cos(a) * rs.r, Math.sin(a) * rs.r, 0);
      node.rotation.z = a;
      rg.add(node);
    }
    bossGroup.add(rg);
    collarRings.push(rg);
  }

  const plume = new THREE.Group();
  plume.position.y = damaged ? 2.2 : 7.2;
  const plumeOuter = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 13.5, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: damaged ? new THREE.Color(1.15, 0.45, 1.9) : new THREE.Color(0.85, 0.35, 1.65),
      transparent: true,
      opacity: damaged ? 0.24 : 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  plumeOuter.rotation.x = Math.PI;
  plumeOuter.position.y = -3.8;
  const plumeMid = new THREE.Mesh(
    new THREE.ConeGeometry(1.5, 9.5, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: damaged ? new THREE.Color(1.9, 0.85, 2.6) : new THREE.Color(1.3, 0.65, 2.4),
      transparent: true,
      opacity: damaged ? 0.36 : 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  plumeMid.rotation.x = Math.PI;
  plumeMid.position.y = -2.2;
  const plumeCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 5.2, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.8, 1.9, 3.2),
      transparent: true,
      opacity: damaged ? 0.55 : 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  plumeCore.rotation.x = Math.PI;
  plumeCore.position.y = -0.6;
  plume.add(plumeOuter, plumeMid, plumeCore);
  bossGroup.add(plume);

  return { bossGroup, collarRings, eyeCore, plume };
}

// ---- Wedding Attire Attachments (Bride Gown/Veil/Bouquet & Groom Tuxedo/Bowtie/Boutonniere) ----
export function dressWeddingBride(actor) {
  if (!actor) return;
  const silk = new THREE.MeshStandardMaterial({ color: 0xfbf8f3, roughness: 0.48, metalness: 0.04 });
  const satin = new THREE.MeshStandardMaterial({ color: 0xfffdf9, roughness: 0.32, metalness: 0.08 });
  const goldTrim = new THREE.MeshStandardMaterial({ color: 0xe8c474, roughness: 0.28, metalness: 0.68 });
  const veilMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.35,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Layered ivory wedding gown skirt & pearl bodice fitted around Sato's torso/legs
  const gown = new THREE.Group();
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.44, 0.68, 22), silk);
  skirt.position.set(0, 0.42, 0);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  const overskirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 0.46, 20), satin);
  overskirt.position.set(0, 0.52, -0.02);
  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.20, 0.34, 16), satin);
  bodice.position.set(0, 0.78, 0);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.024, 8, 24), goldTrim);
  sash.rotation.x = Math.PI / 2;
  sash.position.set(0, 0.70, 0);
  // Subtle rear ribbon bow
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), satin);
  bow.position.set(0, 0.70, -0.21);
  gown.add(skirt, overskirt, bodice, sash, bow);
  actor.add(gown);

  // Bridal floral tiara (seated snugly on hair crown) + flowing translucent veil + puff sleeves + bouquet
  const rs = actor.userData.rootScale || 1;
  const limbs = actor.userData.limbs;
  if (limbs && limbs.head) {
    const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.17 / rs, 0.016 / rs, 8, 20, Math.PI), goldTrim);
    tiara.position.set(0, 0.39 / rs, 0.04 / rs);
    tiara.rotation.x = -0.25;
    limbs.head.add(tiara);

    const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.13 / rs, 0.34 / rs, 0.84 / rs, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), veilMat);
    veil.position.set(0, -0.02 / rs, -0.15 / rs);
    veil.rotation.x = 0.14;
    limbs.head.add(veil);
  }
  if (limbs && limbs.A && limbs.B) {
    for (const [arm, sx] of [[limbs.A, -1], [limbs.B, 1]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.088 / rs, 10, 8), satin);
      puff.scale.set(1.0, 1.15, 1.0);
      puff.position.set(sx * 0.02 / rs, -0.04 / rs, 0);
      arm.add(puff);
    }
  }
  if (limbs && limbs.A) {
    const bouquet = new THREE.Group();
    const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.085 / rs, 0.18 / rs, 10), satin);
    wrap.rotation.x = Math.PI;
    bouquet.add(wrap);
    const roseCols = [0xffb7cc, 0xfff3f7, 0xff8fab, 0xffe4ec];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.055 / rs;
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.042 / rs, 8, 8),
        new THREE.MeshStandardMaterial({ color: roseCols[i % roseCols.length], roughness: 0.55 })
      );
      fl.position.set(Math.cos(a) * r, 0.08 / rs, Math.sin(a) * r);
      bouquet.add(fl);
    }
    bouquet.position.set(-0.08 / rs, -0.20 / rs, 0.14 / rs);
    bouquet.rotation.set(0.55, 0, 0.18);
    limbs.A.add(bouquet);
  }
}

export function dressWeddingGroom(actor) {
  if (!actor) return;
  const tuxMat = new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.52, metalness: 0.12 });
  const lapelMat = new THREE.MeshStandardMaterial({ color: 0x121620, roughness: 0.25, metalness: 0.25 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8f8fa, roughness: 0.45 });
  const bowMat = new THREE.MeshStandardMaterial({ color: 0x2a1622, roughness: 0.35 });
  const roseMat = new THREE.MeshStandardMaterial({ color: 0xffd0dc, roughness: 0.5 });

  const tux = new THREE.Group();
  // Tailored dark tuxedo jacket over torso (cleanly covers lab coats/tunics across all 5 grooms)
  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.58, 18), tuxMat);
  jacket.position.set(0, 0.70, 0);
  jacket.castShadow = true;
  // Crisp white shirt front V-placket
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.08), shirtMat);
  shirt.position.set(0, 0.78, 0.21);
  // Satin lapels flanking shirt
  for (const s of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.30, 0.05), lapelMat);
    lapel.position.set(s * 0.085, 0.78, 0.23);
    lapel.rotation.z = s * 0.22;
    tux.add(lapel);
  }
  // Formal silk bowtie
  const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.065, 6), bowMat);
  bowL.rotation.z = -Math.PI / 2;
  bowL.position.set(-0.032, 0.90, 0.26);
  const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.065, 6), bowMat);
  bowR.rotation.z = Math.PI / 2;
  bowR.position.set(0.032, 0.90, 0.26);
  // Miniature rose boutonniere on left lapel
  const bout = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), roseMat);
  bout.position.set(0.105, 0.83, 0.26);
  // Tuxedo coat tails at back
  const tails = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.06), tuxMat);
  tails.position.set(0, 0.40, -0.21);
  tux.add(jacket, shirt, bowL, bowR, bout, tails);
  actor.add(tux);

  // Tailored dark tuxedo sleeves & trousers attached to limbs so all 5 grooms match cleanly
  const rs = actor.userData.rootScale || 1;
  const limbs = actor.userData.limbs;
  if (limbs) {
    for (const [arm, sx] of [[limbs.A, -1], [limbs.B, 1]]) {
      if (!arm) continue;
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.088 / rs, 0.078 / rs, 0.28 / rs, 10), tuxMat);
      sleeve.position.set(sx * 0.04 / rs, -0.14 / rs, 0);
      arm.add(sleeve);
    }
    for (const leg of [limbs.L, limbs.R]) {
      if (!leg) continue;
      const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.105 / rs, 0.095 / rs, 0.34 / rs, 10), tuxMat);
      pant.position.set(0, -0.18 / rs, 0);
      leg.add(pant);
    }
  }
}


// ============================================================================
// TOOLBOX POLISH MODULES (Tools 1–7 & 17: PMREM IBL, EZ-Tree, Procedural
// Splat Terrain, Forked 3D Lightning, Curl-Noise Smoke, Volumetric Sun Shafts)
// ============================================================================

const envCache = new Map();

/**
 * Generates a lightweight PMREM studio/sky environment map so PBR materials
 * (mechs, villa glass, gold rings, hardwood, alloy) have genuine IBL reflections.
 */
export function applySceneEnvironment(renderer, scene, mode = 'dawn') {
  if (!envCache.has(mode)) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    const palettes = {
      dawn: { top: 0x62a4e8, mid: 0xffd2a8, bot: 0x6d5846, sun: 0xffe4b0 },
      storm: { top: 0x261a3d, mid: 0x563274, bot: 0x1a1324, sun: 0xc27cff },
      dusk: { top: 0x2b3466, mid: 0xe68868, bot: 0x2b2434, sun: 0xffb878 },
      night: { top: 0x0e1836, mid: 0x283a66, bot: 0x141826, sun: 0xffc478 },
      interior: { top: 0x3b3028, mid: 0xffc988, bot: 0x423022, sun: 0xffd89c },
    };
    const pal = palettes[mode] || palettes.dawn;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uTop: { value: new THREE.Color(pal.top) },
          uMid: { value: new THREE.Color(pal.mid) },
          uBot: { value: new THREE.Color(pal.bot) },
          uSun: { value: new THREE.Color(pal.sun) },
        },
        vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uTop, uMid, uBot, uSun; varying vec3 vP;
          void main(){
            float y = vP.y;
            vec3 c = y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.75, y)) : mix(uMid, uBot, smoothstep(0.0, 0.6, -y));
            float s = max(dot(vP, normalize(vec3(-0.4, 0.35, -0.84))), 0.0);
            c += uSun * pow(s, 18.0) * 1.4;
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      })
    );
    envScene.add(sky);
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    envCache.set(mode, rt.texture);
  }
  scene.environment = envCache.get(mode);
}

// ---- Tool 6 (EZ-Tree inspired): Procedural 3D Branching Trees + Feathered Leaf Clusters ----
let _leafTexCache = null;
function getFoliageLeafTexture() {
  if (_leafTexCache) return _leafTexCache;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.2;
    const r = 16 + (i % 4) * 10;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const shade = 215 + (i % 4) * 10;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.92)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  _leafTexCache = tx;
  return tx;
}

export function createEZTree({
  seed = 1,
  height = 7.2,
  style = 'blossom', // 'blossom' | 'emerald' | 'autumn' | 'twilight'
  x = 0,
  y = 0,
  z = 0,
} = {}) {
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };

  const group = new THREE.Group();
  group.position.set(x, y, z);

  const barkMat = new THREE.MeshStandardMaterial({
    color: style === 'blossom' ? 0x5c4338 : 0x4e392c,
    roughness: 0.92,
  });

  const palette = {
    blossom: [0xffc4d6, 0xffe0ea, 0xf29eb9],
    emerald: [0x4c8a3c, 0x6ca848, 0x386e2e],
    autumn: [0xd97336, 0xe8a43e, 0xb8462c],
    twilight: [0x886ea8, 0xc98eb8, 0x594a7a],
  }[style] || [0x4c8a3c, 0x6ca848, 0x386e2e];

  const leafTex = getFoliageLeafTexture();
  const leafMats = palette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        map: leafTex,
        color: hex,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.72,
      })
  );

  // Main trunk
  const trunkH = height * 0.44;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(height * 0.028, height * 0.056, trunkH, 7),
    barkMat
  );
  trunk.position.y = trunkH * 0.5;
  trunk.rotation.z = (rnd() - 0.5) * 0.08;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Recursive-style primary & secondary branches + crossed foliage leaf cards
  const branchCount = 5 + Math.floor(rnd() * 3);
  const cardGeo = new THREE.PlaneGeometry(height * 0.24, height * 0.24);
  for (let b = 0; b < branchCount; b++) {
    const az = (b / branchCount) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
    const pitch = 0.42 + rnd() * 0.45;
    const bLen = height * (0.28 + rnd() * 0.16);
    const startY = trunkH * (0.68 + rnd() * 0.3);

    const bg = new THREE.Group();
    bg.position.set(0, startY, 0);
    bg.rotation.y = az;
    const limb = new THREE.Mesh(
      new THREE.CylinderGeometry(height * 0.011, height * 0.024, bLen, 5),
      barkMat
    );
    limb.position.set(Math.sin(pitch) * bLen * 0.5, Math.cos(pitch) * bLen * 0.5, 0);
    limb.rotation.z = -pitch;
    limb.castShadow = true;
    bg.add(limb);

    // Foliage canopy cluster at branch tip & mid-branch
    for (let k = 0; k < 5; k++) {
      const f = 0.55 + (k / 4) * 0.52;
      const cx = Math.sin(pitch) * bLen * f + (rnd() - 0.5) * height * 0.18;
      const cy = Math.cos(pitch) * bLen * f + (rnd() - 0.5) * height * 0.12;
      const cz = (rnd() - 0.5) * height * 0.18;
      const mat = leafMats[(b + k) % leafMats.length];
      for (let p = 0; p < 2; p++) {
        const card = new THREE.Mesh(cardGeo, mat);
        card.position.set(cx, cy, cz);
        card.rotation.set((rnd() - 0.5) * 0.8, p * Math.PI * 0.5 + rnd() * 1.2, (rnd() - 0.5) * 0.6);
        card.scale.setScalar(0.75 + rnd() * 0.6);
        card.castShadow = true;
        bg.add(card);
      }
    }
    group.add(bg);
  }

  // Crown apex cluster
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const card = new THREE.Mesh(cardGeo, leafMats[k % leafMats.length]);
    card.position.set(Math.cos(a) * height * 0.11, height * 0.82 + (rnd() - 0.5) * height * 0.1, Math.sin(a) * height * 0.11);
    card.rotation.set((rnd() - 0.5) * 0.7, a + 0.6, (rnd() - 0.5) * 0.5);
    card.scale.setScalar(0.95 + rnd() * 0.4);
    card.castShadow = true;
    group.add(card);
  }

  return group;
}

// ---- Tool 7 (ProceduralTerrains + LYGIA-style splat shading): Sculpted Hills + Plaza Blending ----
export function buildProceduralTerrain(scene, {
  plazaRadius = 12,
  plazaCenterZ = -2,
  size = 240,
  segments = 112,
  hillAmp = 8.5,
  plazaTexUrl = './art/farm/textures/south_coffee_terrace.webp',
  plazaColor = 0xe8dfd2,
  grassLow = 0x5c8a42,
  grassHigh = 0x90a850,
  rockColor = 0x6b6a72,
  nightTint = 1.0,
} = {}) {
  const heightFn = (x, z) => {
    const d = Math.hypot(x, z - plazaCenterZ);
    const ramp = Math.min(Math.max((d - plazaRadius) / 18, 0), 1);
    const sm = ramp * ramp * (3 - 2 * ramp);
    const ridged =
      (1.0 - Math.abs(Math.sin(x * 0.032 + 0.7) * Math.cos(z * 0.030 - 0.4))) * hillAmp +
      Math.sin(x * 0.085 - z * 0.072) * (hillAmp * 0.24) +
      Math.max(0, (-z - 28) * 0.16);
    return ridged * sm;
  };

  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cPlaza = new THREE.Color(plazaColor).multiplyScalar(nightTint);
  const cLow = new THREE.Color(grassLow).multiplyScalar(nightTint);
  const cHigh = new THREE.Color(grassHigh).multiplyScalar(nightTint);
  const cRock = new THREE.Color(rockColor).multiplyScalar(nightTint);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = heightFn(x, z);
    pos.setY(i, y);

    const d = Math.hypot(x, z - plazaCenterZ);
    const plazaBlend = 1.0 - THREE.MathUtils.smoothstep(d, plazaRadius - 1.5, plazaRadius + 3.5);
    const hBlend = THREE.MathUtils.smoothstep(y, 0.5, hillAmp * 0.9);
    const rockBlend = THREE.MathUtils.smoothstep(y, hillAmp * 0.78, hillAmp * 1.35);

    tmp.copy(cLow).lerp(cHigh, hBlend).lerp(cRock, rockBlend * 0.65).lerp(cPlaza, plazaBlend);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();

  const tex = loadTiledTex(plazaTexUrl, 22, 22);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: tex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, heightFn };
}

// ---- Tool 3 (00GameDevs VFX): 3D Forked Lightning Bolt System ----
export function createForkedLightning(scene, colorHex = 0xc8a4ff) {
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
  const mainLine = new THREE.Line(new THREE.BufferGeometry(), mat);
  const branchLine = new THREE.Line(new THREE.BufferGeometry(), mat);
  group.add(mainLine, branchLine);
  group.visible = false;
  scene.add(group);

  let lastSeed = -1;
  return {
    update(timeSec, flashIntensity, targetX = 0, targetZ = -18) {
      const show = flashIntensity > 0.25;
      group.visible = show;
      if (!show) return;
      const bucket = Math.floor(timeSec * 6);
      if (bucket !== lastSeed) {
        lastSeed = bucket;
        let s = (bucket * 48271 + 13) % 2147483647;
        const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
        const pts = [];
        let cx = targetX + (r() - 0.5) * 26;
        let cz = targetZ + (r() - 0.5) * 18;
        for (let i = 0; i <= 10; i++) {
          const y = 52 * (1 - i / 10);
          pts.push(new THREE.Vector3(cx, y, cz));
          cx += (r() - 0.5) * 4.5;
          cz += (r() - 0.5) * 3.5;
        }
        mainLine.geometry.setFromPoints(pts);
        const bStart = pts[4].clone();
        const bPts = [bStart];
        for (let i = 1; i <= 4; i++) {
          bPts.push(new THREE.Vector3(bStart.x + i * (r() - 0.3) * 3.8, bStart.y - i * 4.2, bStart.z + (r() - 0.5) * 2.5));
        }
        branchLine.geometry.setFromPoints(bPts);
      }
      mat.opacity = Math.min(1, flashIntensity * 1.4);
    },
  };
}

// ---- Tool 4 (WebGL Fluid curl-advected soft smoke/mist billboards) ----
let _smokeTex = null;
function getSoftSmokeTexture() {
  if (_smokeTex) return _smokeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _smokeTex = new THREE.CanvasTexture(c);
  _smokeTex.colorSpace = THREE.SRGBColorSpace;
  return _smokeTex;
}

export function createCurlSmokePlume(scene, {
  count = 28,
  origin = new THREE.Vector3(0, 1, -18),
  spread = 16,
  height = 18,
  color = 0x8a649e,
  opacity = 0.28,
  speed = 1.2,
} = {}) {
  const mat = new THREE.MeshBasicMaterial({
    map: getSoftSmokeTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const geo = new THREE.PlaneGeometry(5.5, 5.5);
  const planes = [];
  let s = 31415;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.userData = {
      ox: origin.x + (rnd() - 0.5) * spread,
      oy: origin.y + rnd() * height,
      oz: origin.z + (rnd() - 0.5) * spread,
      ph: rnd() * 6.28,
      sc: 0.7 + rnd() * 1.1,
    };
    scene.add(m);
    planes.push(m);
  }
  return {
    update(camera, timeSec) {
      for (const m of planes) {
        const u = m.userData;
        const y = origin.y + ((u.oy - origin.y + timeSec * speed) % height);
        const curlX = Math.sin(timeSec * 0.65 + y * 0.22 + u.ph) * 2.4;
        const curlZ = Math.cos(timeSec * 0.55 + y * 0.18 + u.ph) * 2.0;
        m.position.set(u.ox + curlX, y, u.oz + curlZ);
        m.scale.setScalar(u.sc * (0.75 + 0.5 * ((y - origin.y) / height)));
        m.lookAt(camera.position);
      }
    },
  };
}

// ---- Tool 3: Additive Volumetric Sun / Moonlight Shafts ----
export function createVolumetricSunShafts(scene, {
  count = 5,
  origin = new THREE.Vector3(-12, 16, -24),
  color = 0xffe0aa,
  opacity = 0.085,
  spreadX = 24,
  length = 28,
  width = 4.2,
  tiltZ = 0.34,
} = {}) {
  const group = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.72, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const tx = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({
    map: tx,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < count; i++) {
    const f = count > 1 ? i / (count - 1) - 0.5 : 0;
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
    beam.position.set(origin.x + f * spreadX, origin.y, origin.z + Math.sin(i * 1.9) * 3.5);
    beam.rotation.z = tiltZ + f * 0.08;
    group.add(beam);
  }
  scene.add(group);
  return {
    update(timeSec) {
      mat.opacity = opacity * (0.85 + 0.15 * Math.sin(timeSec * 0.9));
    },
  };
}


// ---- Universal NPC Roster Resolver (all romance, buddy, & sleepover/match-night NPCs) ----
export const NPC_CATALOG = {
  sato:     { name: 'Mira Sato',     model: './art/farm/models/sato_starlight.glb', height: 1.66 },
  rell:     { name: 'Rell Kestrel',  model: './art/farm/models/rell_starlight.glb', height: 1.72 },
  kestrel:  { name: 'Cmdr. Kestrel', model: './art/farm/models/kestrel.glb',        height: 1.72 },
  general:  { name: 'The General',   model: './art/farm/models/general.glb',        height: 1.74 },
  ruess:    { name: 'Prof. Ruess',   model: './art/farm/models/ruess.glb',          height: 1.72 },
  mori:     { name: 'Dr. Mori',      model: './art/farm/models/mori.glb',           height: 1.68 },
  oduya:    { name: 'Oduya',         model: './art/farm/models/oduya.glb',          height: 1.74 },
  yui:      { name: 'Yui',           model: './art/farm/models/yui.glb',            height: 1.62 },
  lark:     { name: 'Lark',          model: './art/farm/models/lark.glb',           height: 1.64 },
  vesna:    { name: 'Vesna',         model: './art/farm/models/vesna.glb',          height: 1.65 },
  marrow:   { name: 'Marrow',        model: './art/farm/models/marrow.glb',         height: 1.60 },
  seln:     { name: 'Seln',          model: './art/farm/models/seln.glb',           height: 1.64 },
  maris:    { name: 'Maris',         model: './art/farm/models/maris.glb',          height: 1.66 },
  vashti:   { name: 'Vashti',        model: './art/farm/models/vashti.glb',         height: 1.68 },
  moraine:  { name: 'Moraine',       model: './art/farm/models/moraine.glb',        height: 1.66 },
  calloway: { name: 'Pastor Ines',   model: './art/farm/models/calloway.glb',       height: 1.64 },
  pia:      { name: 'Pia',           model: './art/farm/models/pia.glb',            height: 1.63 },
  noor:     { name: 'Noor',          model: './art/farm/models/noor.glb',           height: 1.64 },
  tika:     { name: 'Tika',          model: './art/farm/models/tika.glb',           height: 1.62 },
  thorne:   { name: 'Thorne',        model: './art/farm/models/thorne.glb',         height: 1.68 },
  moth:     { name: 'Moth',          model: './art/farm/models/moth.glb',           height: 1.48 },
  hana:     { name: 'Hana',          model: './art/farm/models/hana.glb',           height: 1.56 },
  corran:   { name: 'Corran',        model: './art/farm/models/corran.glb',         height: 1.72 },
  fenn:     { name: 'Fenn',          model: './art/farm/models/fenn.glb',           height: 1.70 },
  venn:     { name: 'Venn',          model: './art/farm/models/venn.glb',           height: 1.70 },
  wick:     { name: 'Wick',          model: './art/farm/models/wick.glb',           height: 1.68 },
};

export function resolveNpc(id, fallbackId = 'yui') {
  const key = id && NPC_CATALOG[id] ? id : fallbackId;
  return { id: key, ...NPC_CATALOG[key] };
}
