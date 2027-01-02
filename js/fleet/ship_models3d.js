// Earthlight: Galactic Chronicles — Bespoke 3D PBR Ship Models, WebGL2 Shaders & Interactive 360° Turntable
// Zero ROM dependencies: pure procedural Three.js geometry, cached 256×256 canvas PBR textures & GLSL shaders.
// Convention: Nose points strictly along +X, Y is up, Z is starboard/port (maps to 2D simulation +Y).
import * as THREE from 'three';
import { getShipPreviewDataUrl } from './art_bridge.js';

const envCache = new WeakMap();
const hullMatCache = new Map();
const deckMatCache = new Map();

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
      { pos: [0, 13, 0], size: [28, 1, 28], color: 0xa6e2ff, intensity: 2.35 },
      { pos: [14, 5, 9], size: [1, 14, 18], color: 0xffd699, intensity: 2.0 },
      { pos: [-14, 3, -9], size: [1, 14, 18], color: 0x4cb0ff, intensity: 1.65 },
      { pos: [0, -10, 0], size: [28, 1, 28], color: 0x26143a, intensity: 0.95 },
      { pos: [0, 6, -15], size: [24, 10, 1], color: 0xff62a8, intensity: 0.85 },
      { pos: [0, 4, 15], size: [18, 6, 1], color: 0x7ef0ff, intensity: 1.1 },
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
        float shock = 0.85 + 0.15 * sin(vUv.y * 28.0 - uTime * 36.0);
        float flicker = 0.80 + 0.20 * sin(uTime * 28.0 + vUv.y * 14.0);
        vec3 col = mix(vec3(1.0, 0.98, 0.94), uColor, smoothstep(0.0, 0.62, vUv.y));
        gl_FragColor = vec4(col * 1.45 * flicker * shock, tip * 0.88);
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
    uniforms: { uLife: { value: 1.0 } },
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

// === Procedural 256×256 PBR Hull Texture Engine ===

function hexToCss(hex) {
  return `#${new THREE.Color(hex).getHexString()}`;
}

function shiftHex(hex, amt) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.max(0, Math.min(1, hsl.s)), Math.max(0, Math.min(1, hsl.l + amt)));
  return `#${c.getHexString()}`;
}

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvas(size = 256) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function configureTex(canvas, isColor = true, repeat = 1.6) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildHullTextures(palette) {
  const S = 256;
  const cMap = makeCanvas(S);
  if (!cMap) return null;
  const cBump = makeCanvas(S);
  const cRough = makeCanvas(S);
  const cEmis = makeCanvas(S);

  const gM = cMap.getContext('2d');
  const gB = cBump.getContext('2d');
  const gR = cRough.getContext('2d');
  const gE = cEmis.getContext('2d');

  const baseCss = hexToCss(palette.baseHex);
  const lightCss = shiftHex(palette.baseHex, 0.06);
  const darkCss = shiftHex(palette.baseHex, -0.09);
  const seamCss = shiftHex(palette.baseHex, -0.22);
  const accentCss = hexToCss(palette.accentHex ?? palette.trimHex ?? 0xf5cc6c);
  const winCss = hexToCss(palette.windowHex ?? palette.glowHex ?? 0x88e8ff);

  gM.fillStyle = baseCss;
  gM.fillRect(0, 0, S, S);
  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, S, S);
  gR.fillStyle = palette.bio ? '#6e6e6e' : '#969696';
  gR.fillRect(0, 0, S, S);
  gE.fillStyle = '#000000';
  gE.fillRect(0, 0, S, S);

  if (palette.bio) {
    // Organic striated chitin plates & glowing bio-veins
    for (let i = 0; i < 16; i++) {
      const y = i * 16;
      const tone = hash2d(i, 3) > 0.5 ? lightCss : darkCss;
      gM.fillStyle = tone;
      gM.fillRect(0, y, S, 13);
      gB.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#646464';
      gB.fillRect(0, y + 1, S, 11);
      gR.fillStyle = i % 2 === 0 ? '#444444' : '#787878';
      gR.fillRect(0, y + 1, S, 11);
      gM.strokeStyle = seamCss;
      gM.lineWidth = 2;
      gM.beginPath();
      gM.moveTo(0, y);
      for (let x = 0; x <= S; x += 32) {
        gM.lineTo(x, y + Math.sin(x * 0.05 + i) * 3);
      }
      gM.stroke();
      if (i % 4 === 2) {
        gE.strokeStyle = winCss;
        gE.lineWidth = 1.6;
        gE.globalAlpha = 0.72;
        gE.beginPath();
        gE.moveTo(0, y + 7);
        for (let x = 0; x <= S; x += 32) {
          gE.lineTo(x, y + 7 + Math.sin(x * 0.07 + i * 2) * 2.5);
        }
        gE.stroke();
        gE.globalAlpha = 1.0;
      }
    }
    // Ribbed cross-veins
    for (let k = 0; k < 6; k++) {
      const x = k * 44 + 12;
      gM.strokeStyle = accentCss;
      gM.globalAlpha = 0.42;
      gM.lineWidth = 2;
      gM.beginPath();
      gM.moveTo(x, 0);
      gM.quadraticCurveTo(x + 14, S * 0.5, x, S);
      gM.stroke();
      gM.globalAlpha = 1.0;
    }
  } else {
    // Crisp staggered naval armor plate seams, bevels, rivets & specular strips
    const rows = 8;
    const rh = S / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const cols = r % 2 === 0 ? 4 : 5;
      const cw = S / cols;
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const n = hash2d(c + 10, r + 3);
        // Plate tonal variation
        gM.fillStyle = n > 0.66 ? lightCss : (n < 0.28 ? darkCss : baseCss);
        gM.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
        // Subtle bevel highlight top/left
        gM.fillStyle = 'rgba(255,255,255,0.08)';
        gM.fillRect(x + 2, y + 2, cw - 4, 2);
        // Recessed seam border
        gM.strokeStyle = seamCss;
        gM.lineWidth = 1.8;
        gM.strokeRect(x + 0.5, y + 0.5, cw - 1, rh - 1);

        // Bump plate face & groove
        gB.fillStyle = n > 0.55 ? '#969696' : '#7a7a7a';
        gB.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        gB.strokeStyle = '#323232';
        gB.lineWidth = 2;
        gB.strokeRect(x + 0.5, y + 0.5, cw - 1, rh - 1);

        // Corner rivets in bump & albedo
        gB.fillStyle = '#cfcfcf';
        gM.fillStyle = 'rgba(255,255,255,0.16)';
        const inset = 5;
        for (const [rx, ry] of [[x + inset, y + inset], [x + cw - inset, y + inset], [x + inset, y + rh - inset], [x + cw - inset, y + rh - inset]]) {
          gB.fillRect(rx - 1, ry - 1, 2, 2);
          gM.fillRect(rx - 0.7, ry - 0.7, 1.4, 1.4);
        }

        // Roughness contrast: some brushed glossy panels, mostly matte tactical armor
        gR.fillStyle = n > 0.78 ? '#3e3e3e' : (n < 0.3 ? '#b8b8b8' : '#888888');
        gR.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      }

      // Hull window deck rows (emissive!)
      if (r === 2 || r === 5) {
        for (let wx = 8; wx < S - 8; wx += 11) {
          const lit = hash2d(wx, r * 17);
          if (lit > 0.34) {
            gE.fillStyle = lit > 0.88 ? '#ffffff' : winCss;
            gE.fillRect(wx, y + rh * 0.44, 5, 2.6);
            gM.fillStyle = winCss;
            gM.globalAlpha = 0.35;
            gM.fillRect(wx, y + rh * 0.44, 5, 2.6);
            gM.globalAlpha = 1;
          }
        }
      }
    }

    // Command accent racing/hull identification stripe
    gM.fillStyle = accentCss;
    gM.globalAlpha = 0.78;
    gM.fillRect(0, 114, S, 7);
    gM.fillRect(0, 126, S, 3);
    gM.globalAlpha = 1;
    // Glossy stripe roughness
    gR.fillStyle = '#2c2c2c';
    gR.fillRect(0, 114, S, 7);
    gR.fillRect(0, 126, S, 3);
    // Subtle micro-greeble vents
    gM.fillStyle = seamCss;
    for (let v = 0; v < 6; v++) {
      gM.fillRect(20 + v * 38, 198, 16, 4);
      gB.fillStyle = '#282828';
      gB.fillRect(20 + v * 38, 198, 16, 4);
    }
  }

  return {
    map: configureTex(cMap, true, palette.repeat ?? 0.08),
    bumpMap: configureTex(cBump, false, palette.repeat ?? 0.08),
    roughnessMap: configureTex(cRough, false, palette.repeat ?? 0.08),
    emissiveMap: configureTex(cEmis, true, palette.repeat ?? 0.08),
  };
}

function buildDeckTexture(runwayHex = 0x78f5ff) {
  const S = 256;
  const c = makeCanvas(S);
  if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = '#181f2c';
  g.fillRect(0, 0, S, S);
  // Subtle deck grating
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  for (let x = 0; x < S; x += 16) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke();
  }
  const glowCss = hexToCss(runwayHex);
  // Side deck safety stripes
  g.fillStyle = '#e8ecf4';
  g.fillRect(0, 18, S, 4);
  g.fillRect(0, S - 22, S, 4);
  // Center illuminated catapult track
  g.fillStyle = glowCss;
  g.fillRect(0, S / 2 - 4, S, 8);
  // Launch directional chevrons pointing +X (right)
  g.strokeStyle = glowCss;
  g.lineWidth = 5;
  for (let x = 24; x < S; x += 64) {
    g.beginPath();
    g.moveTo(x - 16, 52);
    g.lineTo(x + 14, S / 2);
    g.lineTo(x - 16, S - 52);
    g.stroke();
  }
  // Guide lights along edges
  g.fillStyle = glowCss;
  for (let x = 12; x < S; x += 32) {
    g.fillRect(x, 30, 10, 4);
    g.fillRect(x, S - 34, 10, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function pbr(color, { metalness = 0.55, roughness = 0.34, emissive = 0x000000, emissiveIntensity = 0, envMap = null, transparent = false, opacity = 1 } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive,
    emissiveIntensity,
    envMap,
    envMapIntensity: envMap ? 1.2 : 0,
    transparent,
    opacity,
  });
}

export function createDeckMaterial(runwayHex = 0x78f5ff, envMap = null) {
  const key = `${runwayHex}_${envMap ? envMap.uuid : '0'}`;
  if (deckMatCache.has(key)) return deckMatCache.get(key);
  const tex = buildDeckTexture(runwayHex);
  const opts = {
    color: tex ? 0xffffff : 0x181f2c,
    emissive: runwayHex,
    emissiveIntensity: tex ? 0.55 : 0.25,
    metalness: 0.42,
    roughness: 0.58,
    envMap,
    envMapIntensity: envMap ? 0.65 : 0,
  };
  if (tex) {
    opts.map = tex;
    opts.emissiveMap = tex;
  }
  const mat = new THREE.MeshStandardMaterial(opts);
  deckMatCache.set(key, mat);
  return mat;
}

/**
 * Procedural PBR Hull Material Set generator with 256×256 cached CanvasTextures.
 * Produces armor plate map, bumpMap, roughnessMap (matte armor vs glossy trim), and emissiveMap windows.
 */
export function createHullMaterialSet(palette, envMap = null) {
  const key = `${palette.key}_${envMap ? envMap.uuid : '0'}`;
  if (hullMatCache.has(key)) return hullMatCache.get(key);

  const tex = buildHullTextures(palette);
  const darkTex = buildHullTextures({
    key: `${palette.key}_dark`,
    baseHex: palette.darkHex ?? 0x1a2538,
    accentHex: palette.trimHex ?? 0xf5cc6c,
    windowHex: palette.windowHex ?? palette.glowHex ?? 0x7ce8ff,
    bio: palette.bio,
    repeat: palette.repeat ?? 0.08,
  });

  const hullOpts = {
    color: tex ? 0xffffff : (palette.baseHex ?? 0x8899bb),
    roughness: tex?.roughnessMap ? 0.86 : (palette.roughness ?? 0.34),
    metalness: palette.metalness ?? 0.48,
    emissive: palette.windowHex ?? palette.glowHex ?? 0x78e8ff,
    emissiveIntensity: tex?.emissiveMap ? 0.78 : 0,
    envMap,
    envMapIntensity: envMap ? 1.15 : 0,
  };
  if (tex) {
    hullOpts.map = tex.map;
    hullOpts.bumpMap = tex.bumpMap;
    hullOpts.bumpScale = palette.bio ? 0.16 : 0.10;
    hullOpts.roughnessMap = tex.roughnessMap;
    hullOpts.emissiveMap = tex.emissiveMap;
  }
  const hull = new THREE.MeshStandardMaterial(hullOpts);

  const darkOpts = {
    color: darkTex ? 0xffffff : (palette.darkHex ?? 0x1a2538),
    roughness: darkTex?.roughnessMap ? 0.82 : 0.36,
    metalness: 0.68,
    emissive: palette.windowHex ?? palette.glowHex ?? 0x78e8ff,
    emissiveIntensity: darkTex?.emissiveMap ? 0.52 : 0,
    envMap,
    envMapIntensity: envMap ? 1.1 : 0,
  };
  if (darkTex) {
    darkOpts.map = darkTex.map;
    darkOpts.bumpMap = darkTex.bumpMap;
    darkOpts.bumpScale = 0.10;
    darkOpts.roughnessMap = darkTex.roughnessMap;
    darkOpts.emissiveMap = darkTex.emissiveMap;
  }
  const dark = new THREE.MeshStandardMaterial(darkOpts);

  const trim = pbr(palette.trimHex ?? 0xf5cc6c, {
    metalness: 0.88,
    roughness: 0.22,
    emissive: palette.trimHex ?? 0x5c3e08,
    emissiveIntensity: 0.16,
    envMap,
  });
  const accent = pbr(palette.accentHex ?? 0x264b8c, {
    metalness: 0.58,
    roughness: 0.30,
    envMap,
  });
  const glow = pbr(palette.glowHex ?? 0x78f5ff, {
    metalness: 0.15,
    roughness: 0.12,
    emissive: palette.glowHex ?? 0x52dcff,
    emissiveIntensity: 1.55,
  });
  const nozzle = pbr(0x161c28, { metalness: 0.84, roughness: 0.30, envMap });
  const deck = createDeckMaterial(palette.runwayHex ?? palette.glowHex ?? 0x78f5ff, envMap);
  const glass = pbr(palette.glassHex ?? 0x9ef5ff, {
    metalness: 0.25,
    roughness: 0.08,
    emissive: palette.glassHex ?? 0x52e0a8,
    emissiveIntensity: 0.48,
    envMap,
    transparent: true,
    opacity: 0.62,
  });

  const set = { hull, dark, trim, accent, glow, nozzle, deck, glass, textures: tex };
  hullMatCache.set(key, set);
  return set;
}

// === Sculpted Geometry Helpers (All oriented strictly Nose = +X, Y = Up, Z = Starboard/Port) ===

function makeBeveledHull(pointsXZ, height = 3.0, bevelSize = 0.28, bevelThickness = 0.28) {
  const shape = new THREE.Shape();
  pointsXZ.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  });
  shape.closePath();

  const bThick = Math.min(bevelThickness, height * 0.35);
  const depth = Math.max(0.18, height - bThick * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0.01,
    bevelThickness: bThick,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateX(Math.PI / 2); // (x, y_shape, z_ext) -> (x, -z_ext, y_shape) so +X nose stays +X!
  geo.computeVertexNormals();
  return geo;
}

function addHull(parent, pointsXZ, height, mat, x = 0, y = 0, z = 0, bevelSize = 0.28, bevelThickness = 0.28) {
  const m = new THREE.Mesh(makeBeveledHull(pointsXZ, height, bevelSize, bevelThickness), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addSideHull(parent, pointsXZ, height, mat, side = 1, x = 0, y = 0, z = 0, bevelSize = 0.28, bevelThickness = 0.28) {
  const pts = side === 1 ? pointsXZ : pointsXZ.map(([px, pz]) => [px, -pz]).reverse();
  return addHull(parent, pts, height, mat, x, y, z, bevelSize, bevelThickness);
}

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCyl(parent, rTop, rBot, len, segs, mat, x = 0, y = 0, z = 0, rz = Math.PI / 2, rx = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  parent.add(m);
  return m;
}

function addWing(parent, pointsXZ, thickness, mat, x = 0, y = 0, z = 0, side = 1, dihedral = 0, sweepTwist = 0) {
  const pts = side === 1 ? pointsXZ : pointsXZ.map(([px, pz]) => [px, -pz]).reverse();
  const m = addHull(parent, pts, thickness, mat, x, y, z, 0.14, Math.min(0.12, thickness * 0.28));
  m.rotation.x = side * dihedral;
  m.rotation.z = sweepTwist;
  return m;
}

function addMultiTurret(parent, matBase, matBarrel, x, y, z, scale = 1, barrels = 2, glowMat = null) {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  // Barbette collar + armored octagonal turret house
  addCyl(t, 1.35 * scale, 1.75 * scale, 0.72 * scale, 8, matBase, 0, -0.25 * scale, 0, 0);
  addHull(t, [
    [1.4 * scale, -0.75 * scale], [1.4 * scale, 0.75 * scale],
    [-0.9 * scale, 1.35 * scale], [-1.75 * scale, 0.85 * scale],
    [-1.75 * scale, -0.85 * scale], [-0.9 * scale, -1.35 * scale],
  ], 1.15 * scale, matBase, 0, 0.45 * scale, 0, 0.12 * scale, 0.14 * scale);

  const offsets = barrels === 1 ? [0]
    : barrels === 2 ? [-0.42, 0.42]
    : barrels === 3 ? [-0.62, 0, 0.62]
    : [-0.78, -0.26, 0.26, 0.78];

  for (const zo of offsets) {
    addCyl(t, 0.17 * scale, 0.23 * scale, 3.8 * scale, 7, matBarrel, 2.15 * scale, 0.42 * scale, zo * scale, Math.PI / 2);
    // Muzzle brake collar
    addCyl(t, 0.22 * scale, 0.22 * scale, 0.42 * scale, 7, glowMat || matBase, 3.95 * scale, 0.42 * scale, zo * scale, Math.PI / 2);
  }
  if (glowMat) {
    addBox(t, 1.4 * scale, 0.18 * scale, 0.35 * scale, glowMat, 0.2 * scale, 1.05 * scale, 0);
  }
  parent.add(t);
  return t;
}

function addFlightDeck(parent, deckMat, railMat, glowMat, x, y, z, length, width, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  addBox(g, length, 0.22, width, deckMat, 0, 0, 0);
  // Coaming side rails with tiny glowing guidance strips
  for (const s of [-1, 1]) {
    addBox(g, length + 0.4, 0.48, 0.42, railMat, 0, 0.18, s * (width * 0.5 + 0.16));
    addBox(g, length * 0.92, 0.16, 0.16, glowMat, 0, 0.44, s * (width * 0.5 + 0.16));
  }
  // Launch threshold bar at bow (+X)
  addBox(g, 0.42, 0.28, width * 0.92, glowMat, length * 0.48, 0.08, 0);
  parent.add(g);
  return g;
}

function addThruster(parent, plumeMat, matNozzle, glowMat, x, y, z, radius = 1.6, len = 7.5, plumes = null) {
  // Flared armored engine bell housing
  addCyl(parent, radius * 0.78, radius * 1.14, radius * 1.55, 12, matNozzle, x, y, z, Math.PI / 2);
  // Glowing internal plasma collar
  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.72, radius * 0.14, 8, 14),
    glowMat,
  );
  coreRing.position.set(x - radius * 0.74, y, z);
  coreRing.rotation.y = Math.PI / 2;
  parent.add(coreRing);

  const coneGeo = new THREE.ConeGeometry(radius * 0.80, len, 12, 1, true);
  coneGeo.translate(0, len * 0.5, 0);
  coneGeo.rotateZ(Math.PI / 2); // Base at nozzle, apex trails toward -X
  const plume = new THREE.Mesh(coneGeo, plumeMat);
  plume.position.set(x - radius * 0.65, y, z);
  plume.renderOrder = 3;
  parent.add(plume);
  if (plumes) plumes.push(plume);
  return plume;
}

function addBridgeTower(parent, mats, x, y, z, scale = 1, tiers = 3) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  for (let i = 0; i < tiers; i++) {
    const f = 1 - i * 0.22;
    addHull(g, [
      [2.8 * f * scale, -1.6 * f * scale],
      [2.8 * f * scale, 1.6 * f * scale],
      [-2.2 * f * scale, 2.3 * f * scale],
      [-3.4 * f * scale, 1.5 * f * scale],
      [-3.4 * f * scale, -1.5 * f * scale],
      [-2.2 * f * scale, -2.3 * f * scale],
    ], 1.75 * scale, i % 2 === 0 ? mats.hull : mats.dark, -i * 0.55 * scale, (i * 1.65 + 0.8) * scale, 0, 0.14 * scale, 0.14 * scale);
  }
  // Wide admiral command bridge wing & glowing visor slit
  const topY = tiers * 1.65 * scale;
  addBox(g, 1.9 * scale, 0.9 * scale, 4.8 * scale, mats.trim, -0.5 * (tiers - 1) * scale, topY + 0.25 * scale, 0);
  addBox(g, 0.45 * scale, 0.42 * scale, 3.8 * scale, mats.glow, 0.42 * scale - 0.5 * (tiers - 1) * scale, topY + 0.28 * scale, 0);
  // Sensor mast + cross-bar + beacon
  addAntennaMast(g, mats.trim, mats.glow, -1.3 * scale, topY + 0.5 * scale, 0, 4.2 * scale, scale);
  parent.add(g);
  return g;
}

function addAntennaMast(parent, mat, glowMat, x, y, z, height = 4.6, scale = 1) {
  addCyl(parent, 0.08 * scale, 0.22 * scale, height, 6, mat, x, y + height * 0.5, z, 0);
  addBox(parent, 0.22 * scale, 0.18 * scale, 2.2 * scale, mat, x, y + height * 0.58, z);
  addBox(parent, 0.18 * scale, 0.16 * scale, 1.4 * scale, mat, x, y + height * 0.82, z);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 8, 8), glowMat);
  tip.position.set(x, y + height + 0.1 * scale, z);
  parent.add(tip);
}

function addBroadsideSponson(parent, mats, x, y, z, side, len = 10, w = 2.6, h = 1.8) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addHull(g, [
    [len * 0.5, -w * 0.42], [len * 0.36, w * 0.5],
    [-len * 0.42, w * 0.5], [-len * 0.5, -w * 0.42],
  ], h, mats.dark, 0, 0, 0, 0.16, 0.16);
  // Recessed glowing broadside casemate ports
  for (let i = 0; i < 4; i++) {
    const px = -len * 0.32 + i * (len * 0.21);
    addBox(g, 0.9, 0.35, 0.32, mats.glow, px, 0.05, side * (w * 0.5 + 0.06));
  }
  parent.add(g);
  return g;
}

function makeOrbitFighter(bodyColor, accentColor, engineColor) {
  const g = new THREE.Group();
  const body = pbr(bodyColor, { metalness: 0.48, roughness: 0.30 });
  const trim = pbr(accentColor, { metalness: 0.82, roughness: 0.22, emissive: accentColor, emissiveIntensity: 0.32 });
  const fuse = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.6, 4), body);
  fuse.rotation.z = -Math.PI / 2;
  fuse.scale.set(1, 0.42, 1.3);
  g.add(fuse);
  addWing(g, [[0.8, 0.2], [-1.4, 2.3], [-2.0, 2.0], [-1.2, 0.2]], 0.22, body, 0, 0, 0, 1);
  addWing(g, [[0.8, 0.2], [-1.4, 2.3], [-2.0, 2.0], [-1.2, 0.2]], 0.22, body, 0, 0, 0, -1);
  addBox(g, 0.9, 0.24, 1.4, trim, -0.8, 0.12, 0);
  const eng = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), new THREE.MeshBasicMaterial({ color: engineColor }));
  eng.position.set(-1.9, 0, 0);
  g.add(eng);
  return g;
}

// === SHARED FACTION PALETTES ===
const PALETTES = {
  elysium: { key: 'elysium', baseHex: 0xf2f6ff, darkHex: 0x16264a, accentHex: 0x204080, trimHex: 0xf5cc6c, glowHex: 0x72f4ff, windowHex: 0x8ef7ff, runwayHex: 0x72f4ff, metalness: 0.46 },
  vanguard: { key: 'vanguard', baseHex: 0x264b8c, darkHex: 0x14223a, accentHex: 0x1b325c, trimHex: 0xf5cc6c, glowHex: 0x5ccfff, windowHex: 0xffd97a, runwayHex: 0x5ccfff, metalness: 0.62 },
  zephyr: { key: 'zephyr', baseHex: 0xf6f4f0, darkHex: 0x1c283d, accentHex: 0xd92f4d, trimHex: 0x62e8ff, glowHex: 0x66f0ff, windowHex: 0x8ff5ff, runwayHex: 0xff5470, metalness: 0.42 },
  willowfall: { key: 'willowfall', baseHex: 0xf2f7f4, darkHex: 0x1c4a3e, accentHex: 0x38a878, trimHex: 0xf2cb6b, glowHex: 0x66f5aa, windowHex: 0xffe49c, runwayHex: 0x66f5aa, glassHex: 0x9effd0, metalness: 0.38 },
  imperial: { key: 'imperial', baseHex: 0x2c3648, darkHex: 0x141a26, accentHex: 0xdbe2ee, trimHex: 0xf7ce68, glowHex: 0xffb84a, windowHex: 0xffe096, runwayHex: 0xffc65c, metalness: 0.68 },
  chimera: { key: 'chimera', baseHex: 0x260c2e, darkHex: 0x15061c, accentHex: 0xff3b8d, trimHex: 0xff62a8, glowHex: 0xff4896, windowHex: 0xff70b8, runwayHex: 0xff4896, bio: true, metalness: 0.54 },
  syndicate: { key: 'syndicate', baseHex: 0x6e2432, darkHex: 0x2a1a1c, accentHex: 0xb87e34, trimHex: 0xf5c058, glowHex: 0xffd068, windowHex: 0xffde88, runwayHex: 0xffb844, metalness: 0.66 },
  edenNaval: { key: 'edenNaval', baseHex: 0xe3eaf7, darkHex: 0x182640, accentHex: 0x2c569e, trimHex: 0xf5cc6c, glowHex: 0x6ce8ff, windowHex: 0x96f0ff, runwayHex: 0x6ce8ff, metalness: 0.52 },
  edenSteel: { key: 'edenSteel', baseHex: 0x566c85, darkHex: 0x1a2636, accentHex: 0x355070, trimHex: 0xf2c864, glowHex: 0x72e6ff, windowHex: 0xffe194, runwayHex: 0x72e6ff, metalness: 0.64 },
  edenViolet: { key: 'edenViolet', baseHex: 0xdcd6f4, darkHex: 0x221b40, accentHex: 0x7d58d8, trimHex: 0xf0cc74, glowHex: 0xc28cff, windowHex: 0xdbc0ff, runwayHex: 0xc28cff, metalness: 0.48 },
  edenTeal: { key: 'edenTeal', baseHex: 0xd8f2f0, darkHex: 0x18343a, accentHex: 0x2c9c9a, trimHex: 0xf2cc6a, glowHex: 0x5cf5d4, windowHex: 0x90ffe4, runwayHex: 0x5cf5d4, metalness: 0.48 },
  edenAmber: { key: 'edenAmber', baseHex: 0x2c3040, darkHex: 0x181b26, accentHex: 0xd96b2c, trimHex: 0xf5be5c, glowHex: 0xff9d52, windowHex: 0xffca7a, runwayHex: 0xffa652, metalness: 0.62 },
  edenCrimson: { key: 'edenCrimson', baseHex: 0x8f222c, darkHex: 0x1a1f30, accentHex: 0xb83a34, trimHex: 0xf5cc6c, glowHex: 0xff7844, windowHex: 0xffb878, runwayHex: 0xff7d44, metalness: 0.58 },
  chimeraBio: { key: 'chimeraBio', baseHex: 0x31103d, darkHex: 0x18071f, accentHex: 0xc838ff, trimHex: 0xe668ff, glowHex: 0xd958ff, windowHex: 0xee94ff, runwayHex: 0xd958ff, bio: true, metalness: 0.52 },
  corsair: { key: 'corsair', baseHex: 0x42382f, darkHex: 0x201c1a, accentHex: 0xc48b34, trimHex: 0xf5c45c, glowHex: 0xffd068, windowHex: 0xffe096, runwayHex: 0xffb844, metalness: 0.62 },
};

// =====================================================================
// 1. SEVEN BESPOKE UNIQUE ADMIRAL FLAGSHIPS (40–80+ sculpted meshes each)
// =====================================================================

function buildFlagshipMagician(env) {
  // Elysium Dawn (FLG-01): pearlescent alabaster/royal-navy/gold asymmetrical command dreadnought,
  // dual forward launch bays, twin glowing cyan ring-halo emitters, tall spire bridge.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.elysium, env);
  const plumeMat = makeEnginePlumeMaterial(0x72f4ff);
  const turrets = [];

  // Tapered grand alabaster core hull
  addHull(root, [
    [25, -2.2], [25, 2.2], [17, 6.2], [2, 8.2], [-16, 7.6], [-23, 5.2], [-23, -5.2], [-16, -7.6], [2, -8.2], [17, -6.2],
  ], 4.2, mats.hull, 0, 0, 0, 0.45, 0.45);
  // Lower royal-navy armored keel
  addHull(root, [
    [22, -1.8], [22, 1.8], [14, 5.2], [-18, 6.0], [-22, 3.6], [-22, -3.6], [-18, -6.0], [14, -5.2],
  ], 2.4, mats.dark, 0, -2.4, 0, 0.3, 0.3);
  // Golden prow crest & keel trim blade
  addHull(root, [[28.5, 0], [23.5, 2.8], [21, 1.4], [21, -1.4], [23.5, -2.8]], 2.2, mats.trim, 0, 0.2, 0, 0.2, 0.2);
  addBox(root, 44, 0.45, 0.65, mats.trim, 1, 2.25, 0);

  // Dual forward recessed launch bays (asymmetrical subtle length offset!)
  addHull(root, [[24, -1.6], [24, 2.6], [4, 2.8], [4, -1.8]], 2.8, mats.dark, 0, 0.9, -6.6, 0.24, 0.24);
  addFlightDeck(root, mats.deck, mats.trim, mats.glow, 13.5, 2.45, -6.2, 18.5, 3.4);
  addHull(root, [[22, -2.6], [22, 1.6], [2, 1.8], [2, -2.8]], 2.6, mats.dark, 0, 0.7, 6.5, 0.24, 0.24);
  addFlightDeck(root, mats.deck, mats.trim, mats.glow, 11.5, 2.15, 6.2, 17.5, 3.2);

  // Port-offset asymmetrical heavy royal-navy wing fin + starboard sensor boom
  addWing(root, [[4, 7.6], [-8, 16.5], [-19, 14.5], [-17, 7.0]], 1.25, mats.accent, 0, 0.6, 0, -1, -0.14);
  addWing(root, [[1, 7.6], [-7, 13.2], [-15, 11.8], [-15, 7.2]], 0.95, mats.hull, 0, -0.2, 0, 1, 0.08);
  addBox(root, 14, 0.4, 0.45, mats.trim, -9, 1.35, -12.5, 0, 0.22, 0);
  addBox(root, 11, 0.35, 0.4, mats.trim, -7, 0.4, 10.5, 0, -0.18, 0);

  // Twin glowing cyan ring-halo tactical emitters (spinning counter-clockwise!)
  const haloRings = [];
  for (const [hx, hy, hz, rad] of [[-4, 2.5, -11.2, 3.9], [-2, 1.8, 10.0, 3.3]]) {
    const outer = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.32, 10, 28), mats.trim);
    outer.position.set(hx, hy, hz);
    outer.rotation.x = Math.PI / 2;
    root.add(outer);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(rad - 0.55, 0.22, 10, 28), mats.glow);
    inner.position.set(hx, hy, hz);
    inner.rotation.x = Math.PI / 2;
    root.add(inner);
    haloRings.push(outer, inner);
    addCyl(root, 0.65, 0.85, 2.2, 8, mats.dark, hx, hy - 1.1, hz, 0);
  }

  // Tall radiant asymmetrical command spire bridge (slightly port-offset!)
  addBridgeTower(root, mats, -9.5, 2.0, -1.2, 1.32, 4);
  addAntennaMast(root, mats.trim, mats.glow, -13.5, 2.4, 2.2, 8.2, 1.0);
  addAntennaMast(root, mats.trim, mats.glow, -6.5, 2.2, 3.8, 5.4, 0.85);

  // Dorsal & flank broadside batteries + turrets
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 14.5, 2.6, 0, 1.05, 3, mats.glow));
  turrets.push(addMultiTurret(root, mats.hull, mats.dark, 6.5, 2.8, 0, 0.95, 2, mats.glow));
  turrets.push(addMultiTurret(root, mats.hull, mats.dark, -15.5, 2.8, 3.2, 0.82, 2, mats.glow));
  turrets.push(addMultiTurret(root, mats.hull, mats.dark, -15.5, 2.8, -4.4, 0.82, 2, mats.glow));
  addBroadsideSponson(root, mats, -3, -0.4, -8.5, -1, 13, 2.4, 1.8);
  addBroadsideSponson(root, mats, -3, -0.4, 8.5, 1, 13, 2.4, 1.8);

  // Upper ventral fin & quad+center engine bank
  addBox(root, 12, 3.4, 0.65, mats.accent, -14, -4.2, 0);
  addBox(root, 9, 0.35, 0.8, mats.glow, -14, -5.8, 0);
  for (const [y, z, r, l] of [[0.6, 0, 2.3, 12.5], [0.2, -4.6, 1.9, 10.5], [0.2, 4.6, 1.9, 10.5], [-1.6, -2.5, 1.45, 8.5], [-1.6, 2.5, 1.45, 8.5]]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -23.2, y, z, r, l);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.65 + i * 1.1) * 0.18; });
    haloRings.forEach((r, i) => { r.rotation.z = t * (i % 2 === 0 ? 0.6 : -1.1); });
  };
  return root;
}

function buildFlagshipRell(env) {
  // Vanguard Sovereign (FLG-02): massive armored sapphire-blue/gunmetal/gold siege-vanguard battleship,
  // triple heavy quad-barrel dorsal turrets, heavy armored prow ram, broadside lance sponsons.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.vanguard, env);
  const plumeMat = makeEnginePlumeMaterial(0x5ccfff);
  const turrets = [];

  // Heavy slab-sided dreadnought armor deck
  addHull(root, [
    [25, -3.5], [25, 3.5], [16, 8.8], [-12, 10.6], [-23, 8.2], [-25, 4.5], [-25, -4.5], [-23, -8.2], [-12, -10.6], [16, -8.8],
  ], 5.6, mats.hull, 0, 0, 0, 0.5, 0.5);
  // Lower gunmetal armored citadel belly
  addHull(root, [
    [22, -2.6], [22, 2.6], [13, 7.6], [-19, 8.4], [-22, 5.2], [-22, -5.2], [-19, -8.4], [13, -7.6],
  ], 3.2, mats.dark, 0, -3.4, 0, 0.35, 0.35);

  // Heavy golden siege prow ram + twin reinforced plow cheeks
  addHull(root, [[30.5, 0], [24.5, 4.4], [22, 3.2], [22, -3.2], [24.5, -4.4]], 4.0, mats.trim, 0, -0.3, 0, 0.28, 0.32);
  addBox(root, 9, 1.4, 1.8, mats.dark, 25, -0.2, 0);
  addBox(root, 5.5, 0.55, 0.9, mats.glow, 26.8, 1.85, 0);
  for (const s of [-1, 1]) {
    addSideHull(root, [[24, 3.8], [15, 9.6], [9, 9.8], [18, 4.0]], 3.2, mats.trim, s, 0, 0.2, 0, 0.18, 0.18);
    // Broadside armored lance sponsons with recessed emitter barrels
    addBroadsideSponson(root, mats, -2, 0.0, s * 11.4, s, 21, 3.4, 2.8);
    addCyl(root, 0.35, 0.45, 9.5, 8, mats.trim, 7.5, 0.2, s * 11.8, Math.PI / 2);
    addCyl(root, 0.24, 0.24, 8.5, 8, mats.glow, 10.5, 0.2, s * 11.8, Math.PI / 2);
    // Flanking secondary triple turrets
    turrets.push(addMultiTurret(root, mats.dark, mats.trim, -5, 2.9, s * 7.8, 0.78, 3, mats.glow));
    // Shoulder launch deck strips (small 2-slot hangar!)
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, -13, 3.0, s * 6.8, 11.5, 2.2);
  }

  // Stepped armored dorsal deck & TRIPLE heavy quad-barrel main turrets
  addHull(root, [[16, -4.6], [16, 4.6], [-8, 5.4], [-8, -5.4]], 1.9, mats.dark, 0, 3.4, 0, 0.24, 0.24);
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 14.5, 3.8, 0, 1.42, 4, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 6.2, 4.6, 0, 1.48, 4, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, -18.5, 3.6, 0, 1.38, 4, mats.glow));

  // Heavy citadel conning tower + dual rangefinder arms
  addBridgeTower(root, mats, -9.5, 3.2, 0, 1.42, 3);
  addBox(root, 1.6, 1.0, 9.2, mats.trim, -10.5, 7.8, 0);
  addBox(root, 0.6, 0.5, 8.2, mats.glow, -9.6, 7.8, 0);

  // Massive sextuple thruster stern array
  for (const [y, z, r, l] of [
    [0.8, -5.8, 2.1, 11.5], [0.8, 5.8, 2.1, 11.5],
    [1.0, -2.1, 2.4, 13.0], [1.0, 2.1, 2.4, 13.0],
    [-2.0, -3.9, 1.7, 9.5], [-2.0, 3.9, 1.7, 9.5],
  ]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -25.4, y, z, r, l);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.52 + i * 0.9) * 0.16; });
  };
  return root;
}

function buildFlagshipMoth(env) {
  // Zephyr Valkyrie (FLG-03): ultra-sleek swept-wing ivory/cyan/crimson fast battle-carrier,
  // angled starboard/port launch runways, twin forward canards, high-thrust quad racing engines.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.zephyr, env);
  const plumeMat = makeEnginePlumeMaterial(0x66f0ff);

  // Sleek needle-like catamaran battle-carrier fuselage
  addHull(root, [
    [27, -0.8], [27, 0.8], [16, 4.2], [-2, 6.2], [-18, 5.8], [-22, 3.2], [-22, -3.2], [-18, -5.8], [-2, -6.2], [16, -4.2],
  ], 3.1, mats.hull, 0, 0, 0, 0.34, 0.34);
  // Crimson racing dorsal spine ridge
  addHull(root, [[24, -0.5], [24, 0.5], [8, 2.0], [-19, 2.2], [-19, -2.2], [8, -2.0]], 1.45, mats.accent, 0, 1.85, 0, 0.18, 0.18);

  // Twin swept forward canard wings
  for (const s of [-1, 1]) {
    addWing(root, [[21, 1.8], [13.5, 8.8], [10.0, 8.0], [14.5, 1.8]], 0.58, mats.accent, 0, 0.25, 0, s, 0.06);
    addBox(root, 4.8, 0.35, 0.45, mats.trim, 12.2, 0.4, s * 7.8, 0, s * -0.45, 0);
  }

  // Swept delta main carrier wings with angled launch runways!
  for (const s of [-1, 1]) {
    addWing(root, [[11, 5.2], [-6, 19.5], [-17, 17.5], [-16, 5.2]], 1.0, mats.hull, 0, 0.0, 0, s, -0.05);
    addWing(root, [[3, 10.5], [-6.5, 19.8], [-15.5, 18.2], [-11.5, 10.0]], 0.42, mats.accent, 0, 0.55, 0, s, -0.05);
    // Angled catapult runway decks on port and starboard!
    addFlightDeck(root, mats.deck, mats.dark, mats.glow, -2.5, 0.72, s * 10.6, 19.5, 3.6, s * -0.24);
    // Wingtip high-speed racing booster pods
    addCyl(root, 0.82, 1.28, 12.5, 10, mats.dark, -10.5, 0.1, s * 18.6, Math.PI / 2);
    addCyl(root, 0.42, 0.56, 2.2, 8, mats.glow, -4.6, 0.1, s * 18.6, Math.PI / 2);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -17.0, 0.1, s * 18.6, 1.15, 10.5);
  }

  // Sleek swept vertical tail fins
  for (const s of [-1, 1]) {
    const fin = addHull(root, [[-7, 0], [-18, 6.2], [-21, 5.6], [-18, 0]], 0.55, mats.accent, -1, 1.8, s * 4.5, 0.12, 0.12);
    fin.rotation.x = Math.PI * 0.5 + s * 0.34;
  }

  // Low-profile aerodynamic fighter-carrier bridge island
  addBridgeTower(root, mats, -7.5, 2.2, 0, 0.96, 2);
  addMultiTurret(root, mats.dark, mats.trim, 6.5, 2.6, 0, 0.82, 2, mats.glow);

  // Quad oversized afterburning racing engines
  for (const [y, z, r] of [[0.65, -3.0, 1.9], [0.65, 3.0, 1.9], [-0.95, -1.6, 1.65], [-0.95, 1.6, 1.65]]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -22.2, y, z, r, 14.0);
  }

  // Orbiting interceptor escort craft
  const escort = [];
  for (let i = 0; i < 3; i++) {
    const f = makeOrbitFighter(0xf4f8ff, 0xd92f4d, 0x66f0ff);
    root.add(f);
    escort.push(f);
  }
  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    escort.forEach((f, i) => {
      const a = t * 1.9 + (i * Math.PI * 2) / 3;
      f.position.set(Math.cos(a) * 24, 5.4 + Math.sin(t * 3 + i) * 1.4, Math.sin(a) * 17);
      f.rotation.y = -a - Math.PI / 2;
      f.rotation.x = 0.25;
    });
  };
  return root;
}

function buildFlagshipSato(env) {
  // Willowfall Ark (FLG-04): benevolent emerald-white/warm-gold sanctuary carrier,
  // central luminous glass greenhouse bio-dome spine, twin repair gantry cranes, wide cargo-hangar decks.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.willowfall, env);
  const plumeMat = makeEnginePlumeMaterial(0x66f5aa);
  const greeneryMat = pbr(0x36b872, { metalness: 0.08, roughness: 0.72, emissive: 0x165e36, emissiveIntensity: 0.35 });

  // Broad benevolent catamaran ark hull
  addHull(root, [
    [22, -4.8], [22, 4.8], [15, 11.2], [-17, 11.6], [-23, 8.2], [-23, -8.2], [-17, -11.6], [15, -11.2],
  ], 4.2, mats.hull, 0, -0.4, 0, 0.45, 0.45);
  addHull(root, [
    [19, -3.5], [19, 3.5], [-19, 8.2], [-19, -8.2],
  ], 2.2, mats.dark, 0, -2.8, 0, 0.3, 0.3);

  // Central luminous glass greenhouse bio-dome spine with living emerald park inside!
  addHull(root, [[12, -3.4], [12, 3.4], [-10, 3.8], [-10, -3.8]], 1.2, mats.trim, 0, 1.85, 0, 0.22, 0.22);
  addHull(root, [[11, -2.8], [11, 2.8], [-9, 3.2], [-9, -3.2]], 0.55, greeneryMat, 0, 2.55, 0, 0.1, 0.1);
  // Stylized miniature willow trees inside the bio-dome
  for (const [tx, tz, tr] of [[6.5, -1.0, 1.1], [2.5, 1.2, 1.3], [-1.8, -0.8, 1.4], [-5.5, 1.1, 1.0]]) {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(tr, 10, 8), greeneryMat);
    crown.position.set(tx, 3.5, tz);
    crown.scale.set(1.1, 0.72, 1.0);
    root.add(crown);
  }
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 22, 16, 1, false, 0, Math.PI), mats.glass);
  dome.rotation.z = Math.PI / 2;
  dome.rotation.x = Math.PI / 2;
  dome.position.set(1, 2.4, 0);
  dome.scale.set(1, 1, 1.15);
  root.add(dome);
  // Golden bio-dome structural arch ribs
  for (let i = 0; i < 5; i++) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.24, 8, 20, Math.PI), mats.trim);
    arch.position.set(-7.5 + i * 4.2, 2.4, 0);
    arch.rotation.y = Math.PI / 2;
    root.add(arch);
  }

  // Wide port & starboard cargo-hangar flight decks + twin repair gantry cranes!
  for (const s of [-1, 1]) {
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, 3.5, 1.88, s * 8.4, 24.5, 4.2);
    // Repair gantry crane towers arching slightly forward
    addBox(root, 2.4, 6.2, 1.8, mats.trim, 14.5, 2.6, s * 10.6);
    addBox(root, 9.2, 1.0, 1.2, mats.hull, 18.2, 5.2, s * 9.0, 0, s * 0.22, 0);
    addBox(root, 1.4, 1.4, 1.4, mats.glow, 22.0, 4.6, s * 8.0);
    // Cylindrical grain/medical supply silo pods underneath
    addCyl(root, 2.0, 2.0, 13.5, 12, mats.hull, -2, -1.6, s * 11.4, Math.PI / 2);
    addCyl(root, 2.15, 2.15, 1.2, 12, mats.glow, 2, -1.6, s * 11.4, Math.PI / 2);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -23.2, 0, s * 7.8, 2.1, 9.5);
  }

  // Gentle glowing sanctuary repair ring orbiting aft arch
  const repairRing = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.28, 8, 28), mats.glow);
  repairRing.position.set(16, 1.6, 0);
  repairRing.rotation.y = Math.PI / 2;
  root.add(repairRing);

  addBridgeTower(root, mats, -15.5, 1.8, 0, 1.28, 3);
  addMultiTurret(root, mats.trim, mats.dark, 15.5, 1.9, 0, 0.85, 2, mats.glow);
  addThruster(root, plumeMat, mats.nozzle, mats.glow, -23.4, 0.2, 0, 2.4, 10.5);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    repairRing.rotation.x = t * 0.8;
    repairRing.scale.setScalar(0.95 + 0.05 * Math.sin(t * 2.6));
  };
  return root;
}

function buildFlagshipGeneral(env) {
  // Imperial Bastion (FLG-00): monumental dark-slate/platinum/gold ancient grand-marshal super-dreadnought,
  // massive stepped fortress citadel tower, twin spinal cannon barrels, dual recessed launch trenches.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.imperial, env);
  const plumeMat = makeEnginePlumeMaterial(0xffc65c);
  const turrets = [];

  // Colossal multi-tiered armored hull
  addHull(root, [
    [28, -3.2], [28, 3.2], [20, 9.2], [-10, 12.2], [-25, 10.2], [-27, 5.5], [-27, -5.5], [-25, -10.2], [-10, -12.2], [20, -9.2],
  ], 6.4, mats.hull, 0, 0, 0, 0.55, 0.55);
  addHull(root, [
    [24, -2.5], [24, 2.5], [16, 7.6], [-21, 9.4], [-25, 6.2], [-25, -6.2], [-21, -9.4], [16, -7.6],
  ], 3.8, mats.dark, 0, -3.8, 0, 0.4, 0.4);
  // Platinum upper armor deck plate
  addHull(root, [[21, -5.2], [21, 5.2], [-18, 7.2], [-22, 4.0], [-22, -4.0], [-18, -7.2]], 1.4, mats.accent, 0, 3.4, 0, 0.28, 0.28);

  // Twin colossal forward spinal cannon barrels extending past prow!
  for (const s of [-1, 1]) {
    addBox(root, 28, 2.4, 2.2, mats.dark, 18.5, 0.4, s * 2.1);
    addBox(root, 24, 0.65, 2.5, mats.trim, 18.0, 1.5, s * 2.1);
    addCyl(root, 0.62, 0.72, 18.0, 10, mats.trim, 23.0, 0.4, s * 2.1, Math.PI / 2);
    addBox(root, 18, 0.45, 0.45, mats.glow, 22.0, 0.4, s * 0.9);
    // Dual recessed launch trenches along flank wings
    addSideHull(root, [[16, 9.6], [10, 13.8], [-19, 13.8], [-22, 10.2]], 3.6, mats.dark, s, 0, 0.2, 0, 0.28, 0.28);
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, -3.5, 2.22, s * 11.4, 27.5, 3.8);
    // Flanking heavy quad batteries
    turrets.push(addMultiTurret(root, mats.trim, mats.dark, 11.0, 4.1, s * 4.8, 1.05, 3, mats.glow));
    turrets.push(addMultiTurret(root, mats.trim, mats.dark, -1.5, 4.1, s * 6.0, 0.98, 3, mats.glow));
  }
  // Golden prow crest crown
  addBox(root, 1.8, 5.2, 8.6, mats.trim, 26.8, 1.2, 0);
  addBox(root, 0.6, 3.6, 6.2, mats.glow, 27.8, 1.2, 0);

  // Monumental stepped Grand Marshal fortress citadel tower
  addBridgeTower(root, mats, -11.5, 3.8, 0, 1.68, 4);
  addBox(root, 2.8, 2.2, 11.4, mats.trim, -13.0, 10.2, 0);
  addBox(root, 0.7, 0.85, 9.6, mats.glow, -11.4, 10.2, 0);
  addAntennaMast(root, mats.trim, mats.glow, -14.5, 11.0, -3.5, 6.5, 1.0);
  addAntennaMast(root, mats.trim, mats.glow, -14.5, 11.0, 3.5, 6.5, 1.0);

  // Heavy stern octuple engine fortress wall
  for (const [y, z, r, l] of [
    [1.6, -7.2, 2.1, 11.5], [1.6, 7.2, 2.1, 11.5],
    [1.6, -2.6, 2.6, 13.5], [1.6, 2.6, 2.6, 13.5],
    [-1.8, -5.2, 1.9, 10.5], [-1.8, 5.2, 1.9, 10.5],
    [-2.0, 0, 2.3, 12.0],
  ]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -27.4, y, z, r, l);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.45 + i * 1.2) * 0.14; });
  };
  return root;
}

function buildVesperaFlagship(env) {
  // Sovereign Chrysalis (CHM-00): terrifying obsidian-violet/hot-magenta bio-mechanical alien super-dreadnought,
  // sweeping chitin dorsal fins, pulsing rose-crimson spinal maw cannon, glowing brood bay ribs.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.chimera, env);
  const coreMat = pbr(0xff9ee0, { metalness: 0.1, roughness: 0.1, emissive: 0xff2882, emissiveIntensity: 1.9 });
  const bladeMat = pbr(0xff3e92, { metalness: 0.48, roughness: 0.22, emissive: 0xb81058, emissiveIntensity: 0.65, envMap: env });
  const plumeMat = makeEnginePlumeMaterial(0xff4292);

  // Obsidian-violet sculpted organic carapace body
  addHull(root, [
    [24, -1.8], [24, 1.8], [16, 7.2], [4, 9.6], [-12, 8.8], [-22, 6.2], [-25, 2.8], [-25, -2.8], [-22, -6.2], [-12, -8.8], [4, -9.6], [16, -7.2],
  ], 5.0, mats.hull, 0, 0, 0, 0.48, 0.48);

  // Pulsing luminous rose-crimson brood core inside ribcage
  const core = new THREE.Mesh(new THREE.SphereGeometry(5.6, 20, 16), coreMat);
  core.scale.set(2.3, 0.88, 1.15);
  core.position.set(1.5, 1.0, 0);
  root.add(core);

  // Curved chitin brood-bay rib arches wrapping the core
  const ribs = [];
  for (let i = 0; i < 6; i++) {
    const rad = 6.2 - i * 0.48;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.72, 10, 22, Math.PI * 1.38), i % 2 === 0 ? mats.dark : mats.hull);
    rib.position.set(13 - i * 5.2, 0.9, 0);
    rib.rotation.set(0, Math.PI / 2, Math.PI * 0.81);
    root.add(rib);
    ribs.push(rib);
    // Glowing bio-pore beneath each rib
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), mats.glow);
    node.position.set(13 - i * 5.2, 5.2, 0);
    root.add(node);
  }

  // Forward pulsing rose-crimson spinal maw cannon mandibles
  for (const s of [-1, 1]) {
    addSideHull(root, [[32, 2.0], [22, 6.8], [16, 4.8], [21, 1.2]], 2.8, mats.hull, s, 0, 0.2, 0, 0.26, 0.26);
    addBox(root, 12, 0.55, 1.0, bladeMat, 25.5, 0.8, s * 3.1, 0, s * -0.22, 0);
    // Sweeping outer chitin warship wing-fins (layered pairs!)
    addWing(root, [[12, 7.6], [-2, 19.5], [-19, 21.0], [-24, 15.2], [-15, 7.6]], 1.35, mats.dark, 0, 0.3, 0, s, -0.18);
    addWing(root, [[8, 9.6], [-4, 21.8], [-18, 22.8], [-22, 18.0]], 0.52, bladeMat, 0, 1.15, 0, s, -0.18);
    // Glowing brood launch bay rib channels
    addFlightDeck(root, mats.deck, mats.dark, mats.glow, -4, 1.25, s * 10.6, 17.5, 3.2, s * -0.16);
    addThruster(root, plumeMat, mats.dark, mats.glow, -23.0, 0.2, s * 7.2, 2.2, 12.0);
  }

  // Sweeping vertical dorsal chitin crest fins
  for (let i = 0; i < 3; i++) {
    const fin = addHull(root, [[-4 - i * 5.2, 0], [-9 - i * 5.2, 7.5 - i * 1.4], [-13 - i * 5.2, 5.2 - i], [-11 - i * 5.2, 0]], 0.72, i === 0 ? bladeMat : mats.dark, 0, 4.4, 0, 0.14, 0.14);
    fin.rotation.x = Math.PI / 2;
  }

  // Maw core emitter orb
  const maw = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 12), coreMat);
  maw.position.set(22.5, 0.2, 0);
  root.add(maw);
  addThruster(root, plumeMat, mats.dark, mats.glow, -25.2, 0.4, 0, 3.0, 15.0);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    const p = 1 + 0.08 * Math.sin(t * 3.8);
    core.scale.set(2.3 * p, 0.88 * p, 1.15 * p);
    maw.scale.setScalar(0.92 + 0.14 * Math.sin(t * 5.2));
  };
  return root;
}

function buildFlagshipMoraine(env) {
  // Gilded Horizon (SYN-00): opulent burnished-bronze/burgundy/amber-gold syndicate super-carrier flagship,
  // triple outrigger amber launch decks, offset armored bridge tower, broadside turret batteries.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.syndicate, env);
  const plumeMat = makeEnginePlumeMaterial(0xffb844);
  const turrets = [];

  // Heavy opulent bronze-and-burgundy flagship core hull
  addHull(root, [
    [24, -3.4], [24, 3.4], [14, 8.2], [-18, 9.2], [-24, 5.6], [-24, -5.6], [-18, -9.2], [14, -8.2],
  ], 4.6, mats.hull, 0, 0, 0, 0.42, 0.42);
  addHull(root, [[21, -2.5], [21, 2.5], [-19, 6.8], [-19, -6.8]], 2.2, mats.dark, 0, -2.8, 0, 0.3, 0.3);

  // TRIPLE outrigger amber launch decks (Center + Port + Starboard!)
  addFlightDeck(root, mats.deck, mats.trim, mats.glow, 4.0, 2.48, 0, 28.0, 4.2);
  for (const s of [-1, 1]) {
    // Structural bronze truss struts connecting outriggers
    addBox(root, 4.2, 1.8, 6.4, mats.trim, 6.5, -0.2, s * 10.6);
    addBox(root, 4.2, 1.8, 6.4, mats.trim, -8.5, -0.2, s * 10.6);
    // Outrigger launch hull pod
    addHull(root, [[19, -2.4], [19, 2.4], [-17, 2.8], [-17, -2.8]], 2.8, mats.accent, 0, 0.3, s * 13.8, 0.25, 0.25);
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, 1.0, 1.86, s * 13.8, 30.0, 3.6);
    // Cylindrical golden wealth/reactor drums flanking main hull
    addCyl(root, 2.1, 2.1, 16, 12, mats.trim, -2, -1.6, s * 8.8, Math.PI / 2);
    addCyl(root, 2.24, 2.24, 1.2, 12, mats.glow, 3.5, -1.6, s * 8.8, Math.PI / 2);
    // Broadside heavy turret batteries on both outriggers & flank hull
    turrets.push(addMultiTurret(root, mats.trim, mats.dark, 11.5, 2.1, s * 6.0, 0.96, 3, mats.glow));
    turrets.push(addMultiTurret(root, mats.trim, mats.dark, -10.5, 2.1, s * 6.0, 0.96, 3, mats.glow));
    addBroadsideSponson(root, mats, -1, 0.4, s * 16.4, s, 16, 2.0, 1.9);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -17.5, 0.2, s * 13.8, 1.9, 10.0);
  }

  // Offset opulent armored bridge tower on starboard side
  addBridgeTower(root, mats, -11.5, 2.4, 5.4, 1.38, 3);
  addBox(root, 2.8, 0.9, 5.8, mats.trim, -11.5, 8.2, 5.4);
  addAntennaMast(root, mats.trim, mats.glow, -12.0, 2.6, -5.2, 6.2, 0.95);

  // Twin gilded prow ram horns
  for (const s of [-1, 1]) {
    addSideHull(root, [[27.5, 3.2], [22, 4.8], [21, 1.8]], 2.2, mats.trim, s, 0, 0.2, 0, 0.16, 0.16);
  }

  // Main stern engine cluster
  for (const [z, r] of [[-4.8, 2.2], [0, 2.6], [4.8, 2.2]]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -24.4, 0.2, z, r, 11.5);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.6 + i * 1.3) * 0.2; });
  };
  return root;
}

// =====================================================================
// 2. CARRIERS (9 distinct sculpted silhouettes!)
// =====================================================================

function buildCarrierTwinHull(env, palette, { scale = 1.0, fighterCount = 3, tripleDeck = false, angledOutriggers = false, dorsalArcs = false, sidePods = false } = {}) {
  const root = new THREE.Group();
  const mats = createHullMaterialSet(palette, env);
  const plumeMat = makeEnginePlumeMaterial(palette.glowHex);
  const turrets = [];

  // Twin catamaran hulls with beveled prow ramps
  for (const s of [-1, 1]) {
    const hz = s * (5.2 * scale);
    addHull(root, [
      [15.5 * scale, -2.1 * scale], [15.5 * scale, 2.1 * scale],
      [-14.5 * scale, 2.6 * scale], [-16.0 * scale, 1.4 * scale], [-16.0 * scale, -1.4 * scale], [-14.5 * scale, -2.6 * scale],
    ], 3.0 * scale, mats.hull, 0, 0, hz, 0.28, 0.28);
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, 0.4 * scale, 1.66 * scale, hz, 27.5 * scale, 3.6 * scale, angledOutriggers ? s * -0.14 : 0);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -16.2 * scale, 0, hz, 1.7 * scale, 8.8 * scale);
    if (sidePods) {
      addCyl(root, 1.6 * scale, 1.6 * scale, 14 * scale, 10, mats.accent, -1 * scale, -0.5 * scale, s * 8.8 * scale, Math.PI / 2);
      addBox(root, 12 * scale, 0.35 * scale, 0.35 * scale, mats.glow, -1 * scale, 0.4 * scale, s * 10.3 * scale);
    }
  }
  // Central connector deck spine
  addHull(root, [[11 * scale, -4.6 * scale], [11 * scale, 4.6 * scale], [-13 * scale, 5.2 * scale], [-13 * scale, -5.2 * scale]], 2.2 * scale, mats.dark, 0, -0.6 * scale, 0, 0.24, 0.24);

  if (tripleDeck) {
    addHull(root, [[17 * scale, -2.8 * scale], [17 * scale, 2.8 * scale], [-12 * scale, 3.2 * scale], [-12 * scale, -3.2 * scale]], 2.0 * scale, mats.accent, 0, 1.9 * scale, 0, 0.24, 0.24);
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, 2.5 * scale, 3.06 * scale, 0, 26.5 * scale, 4.2 * scale);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -13.6 * scale, 0.8 * scale, 0, 1.9 * scale, 9.8 * scale);
  }
  if (dorsalArcs) {
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(6.2 * scale, 0.32 * scale, 8, 22, Math.PI), mats.trim);
      arc.position.set(-4 * scale + i * 5.2 * scale, 1.6 * scale, 0);
      arc.rotation.y = Math.PI / 2;
      root.add(arc);
    }
  }

  addBridgeTower(root, mats, -6.5 * scale, 1.6 * scale, -5.4 * scale, 1.0 * scale, 2);
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 9.5 * scale, 0.8 * scale, 0, 0.78 * scale, 2, mats.glow));

  const fighters = [];
  for (let i = 0; i < fighterCount; i++) {
    const f = makeOrbitFighter(palette.baseHex, palette.trimHex, palette.glowHex);
    root.add(f);
    fighters.push(f);
  }
  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr) => { tr.rotation.y = Math.sin(t * 0.8) * 0.2; });
    fighters.forEach((f, i) => {
      const ang = t * 1.48 + (i / fighterCount) * Math.PI * 2;
      f.position.set(Math.cos(ang) * 19 * scale, 5.2 * scale + Math.sin(t * 2.5 + i * 2) * 1.6, Math.sin(ang) * 13 * scale);
      f.rotation.y = -ang - Math.PI / 2;
      f.rotation.x = 0.24;
    });
  };
  return root;
}

function buildArtemisKai(env) {
  // Massive dual-deck catapult fleet super-carrier!
  const root = buildCarrierTwinHull(env, { ...PALETTES.edenNaval, key: 'artemis', baseHex: 0xedf4ff, accentHex: 0x1e4c9a, trimHex: 0xf7ce68, glowHex: 0x6ef5ff, runwayHex: 0x6ef5ff }, { scale: 1.24, fighterCount: 5, tripleDeck: true, dorsalArcs: false });
  const mats = createHullMaterialSet(PALETTES.edenNaval, env);
  // Signature twin forward magnetic catapult rails extending past bow!
  for (const s of [-1, 1]) {
    addBox(root, 12, 0.9, 1.35, mats.trim, 23.0, 1.5, s * 6.4);
    addBox(root, 11, 0.42, 0.55, mats.glow, 23.5, 2.0, s * 6.4);
  }
  addBox(root, 2.2, 2.2, 16.5, mats.trim, 12.5, 3.2, 0);
  addAntennaMast(root, mats.trim, mats.glow, -7.8, 5.5, 6.2, 6.8, 1.0);
  return root;
}

function buildIrisKai(env) {
  // Sleek cyan-trimmed twin-catapult light escort carrier with arched bridge visor
  return buildCarrierTwinHull(env, { ...PALETTES.edenTeal, key: 'iris', baseHex: 0xdff5fc, accentHex: 0x1e7fa8, trimHex: 0x99ecff, glowHex: 0x4ce8ff, runwayHex: 0x4ce8ff }, { scale: 0.98, fighterCount: 4, angledOutriggers: true, sidePods: true });
}

function buildHasturKai(env) {
  // Heavy amber-gold arched deck carrier with sensor gantries
  return buildCarrierTwinHull(env, { ...PALETTES.edenAmber, key: 'hastur', baseHex: 0x3b4458, accentHex: 0xd98a2c, trimHex: 0xf5cc6c, glowHex: 0xffb84c, runwayHex: 0xffb84c }, { scale: 1.02, fighterCount: 3, dorsalArcs: true });
}

function buildSirenKai(env) {
  // Crimson-ivory sleek strike carrier with wing-mounted launch pods
  return buildCarrierTwinHull(env, { ...PALETTES.edenCrimson, key: 'siren', baseHex: 0xede6f0, accentHex: 0xb82852, trimHex: 0xf5cc6c, glowHex: 0xff62a8, runwayHex: 0xff62a8 }, { scale: 1.06, fighterCount: 4, angledOutriggers: true, tripleDeck: false });
}

function buildHephaestus(env) {
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.willowfall, env);
  const plumeMat = makeEnginePlumeMaterial(0x64f5a8);

  // Heavy industrial repair frame spine & emerald docking bay
  addHull(root, [[12, -3.5], [12, 3.5], [-14, 4.2], [-14, -4.2]], 2.4, mats.dark, 0, -1.8, 0, 0.25, 0.25);
  addFlightDeck(root, mats.deck, mats.trim, mats.glow, -1, -0.45, 0, 22, 4.2);

  for (const s of [-1, 1]) {
    // Articulated forward drydock gantry arms
    addHull(root, [[16, -1.2], [16, 1.2], [-12, 1.6], [-12, -1.6]], 2.4, mats.accent, 0, 1.5, s * 6.8, 0.2, 0.2);
    addBox(root, 3.2, 2.8, 2.8, mats.glow, 15.2, 1.5, s * 5.8);
    // Cylindrical supply canisters along flanks
    addCyl(root, 2.1, 2.1, 10.5, 12, mats.hull, -3.5, 0.7, s * 9.0, Math.PI / 2);
    addCyl(root, 2.25, 2.25, 1.2, 12, mats.trim, 0, 0.7, s * 9.0, Math.PI / 2);
    addCyl(root, 2.25, 2.25, 1.2, 12, mats.glow, -5.5, 0.7, s * 9.0, Math.PI / 2);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -15.5, 0.2, s * 5.4, 2.0, 8.2);
  }
  addBox(root, 5.2, 7.2, 16.4, mats.dark, -12, 2.2, 0);
  addBox(root, 1.0, 1.1, 12.2, mats.glow, -9.2, 5.0, 0);
  addAntennaMast(root, mats.trim, mats.glow, -12, 5.8, -5.5, 5.2, 0.85);
  addAntennaMast(root, mats.trim, mats.glow, -12, 5.8, 5.5, 5.2, 0.85);

  const core = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.35, 10, 24), mats.glow);
  core.position.set(5.5, 1.8, 0);
  core.rotation.y = Math.PI / 2;
  root.add(core);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    core.rotation.x = t * 1.1;
    core.scale.setScalar(0.92 + 0.08 * Math.sin(t * 3.0));
  };
  return root;
}

// =====================================================================
// 3. BATTLESHIPS (9 distinct sculpted silhouettes!)
// =====================================================================

function buildAzoras(env, isKai = false) {
  // Battlecruiser-carrier hybrid! Kai gets larger twin flight bays, heavy wing beams, gold crown & bigger turrets.
  const root = new THREE.Group();
  const mats = createHullMaterialSet(isKai ? { ...PALETTES.elysium, key: 'azoras_kai' } : PALETTES.edenNaval, env);
  const plumeMat = makeEnginePlumeMaterial(isKai ? 0x72f4ff : 0x52c8ff);
  const turrets = [];
  const w = isKai ? 1.24 : 1.0;

  // Sleek tapered armored hull
  addHull(root, [
    [22, -1.8 * w], [22, 1.8 * w], [14, 5.4 * w], [-12, 6.4 * w], [-18, 4.4 * w], [-18, -4.4 * w], [-12, -6.4 * w], [14, -5.4 * w],
  ], 3.8, mats.hull, 0, 0, 0, 0.36, 0.36);
  addHull(root, [[19, -1.5 * w], [19, 1.5 * w], [-16, 4.8 * w], [-16, -4.8 * w]], 2.1, mats.dark, 0, -2.2, 0, 0.26, 0.26);
  // Twin forward armored prows with glowing spinal trench
  for (const s of [-1, 1]) {
    addSideHull(root, [[24, 1.4 * w], [24, 3.8 * w], [12, 4.2 * w], [12, 1.2 * w]], 2.8, mats.hull, s, 0, 0.3, 0, 0.2, 0.2);
    addBox(root, 4.0, 1.8, 2.0 * w, mats.trim, 23, 0.3, s * 2.6 * w);
    // Flight bays tucked along sides (larger on Kai!)
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, -1.5, 1.98, s * 4.8 * w, isKai ? 17.5 : 12.0, isKai ? 2.8 : 2.0);
  }
  addBox(root, 18, 0.65, 1.0, mats.glow, 11, 0.2, 0);

  // Wing beams & Kai's signature golden crown fins!
  for (const s of [-1, 1]) {
    addWing(root, [[4, 6.0 * w], [-6, 10.6 * w], [-15, 9.6 * w], [-14, 5.8 * w]], 1.0, mats.dark, 0, -0.2, 0, s, -0.06);
    if (isKai) {
      // Heavy wing beam cannons + flared gold crown wings
      addWing(root, [[3, 9.2], [-7, 15.8], [-15, 13.6], [-13, 8.8]], 0.85, mats.trim, 0, 1.15, 0, s, -0.24);
      addCyl(root, 0.34, 0.42, 12.0, 8, mats.accent, 0.5, 1.2, s * 10.2, Math.PI / 2);
      addCyl(root, 0.22, 0.22, 9.5, 8, mats.glow, 3.8, 1.2, s * 10.2, Math.PI / 2);
    }
  }
  if (isKai) {
    // Golden crown halo arch over bridge!
    const crown = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.34, 8, 18, Math.PI), mats.trim);
    crown.position.set(-7.5, 6.8, 0);
    crown.rotation.y = Math.PI / 2;
    root.add(crown);
  }

  addBridgeTower(root, mats, -7.8, 2.0, 0, isKai ? 1.22 : 1.0, 3);
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 11.5, 2.2, 0, isKai ? 1.22 : 0.98, isKai ? 3 : 2, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 4.0, 2.4, 0, isKai ? 1.18 : 0.94, isKai ? 3 : 2, mats.glow));

  for (const [z, y, r] of [[-4.4 * w, 0.2, 1.9], [4.4 * w, 0.2, 1.9], [-1.8, 1.0, 1.65], [1.8, 1.0, 1.65]]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -18.2, y, z, r, isKai ? 11.0 : 8.2);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.72 + i * 1.4) * 0.22; });
  };
  return root;
}

function buildTiamatKai(env) {
  // Heavy conventional line battleship: FOUR heavy triple-barrel turrets!
  const root = new THREE.Group();
  const mats = createHullMaterialSet({ ...PALETTES.edenSteel, key: 'tiamat', baseHex: 0x3a4f6e, accentHex: 0x22324c, trimHex: 0xf2c864, glowHex: 0x6ce8ff }, env);
  const plumeMat = makeEnginePlumeMaterial(0x6ce8ff);
  const turrets = [];

  addHull(root, [
    [22, -2.2], [22, 2.2], [14, 6.2], [-14, 6.6], [-20, 4.2], [-20, -4.2], [-14, -6.6], [14, -6.2],
  ], 4.2, mats.hull, 0, 0, 0, 0.38, 0.38);
  addHull(root, [[19, -1.6], [19, 1.6], [-18, 5.2], [-18, -5.2]], 2.2, mats.dark, 0, -2.5, 0, 0.25, 0.25);

  // Super-firing quadruple triple-turret battery!
  addBox(root, 18, 1.4, 5.4, mats.dark, 2.5, 2.4, 0);
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 14.5, 2.4, 0, 1.15, 3, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 7.2, 3.4, 0, 1.18, 3, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, -1.5, 3.4, 0, 1.18, 3, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, -15.5, 2.5, 0, 1.12, 3, mats.glow));

  addBridgeTower(root, mats, -9.2, 2.2, 0, 1.16, 3);
  for (const s of [-1, 1]) {
    addBroadsideSponson(root, mats, -1, 0.1, s * 7.2, s, 14, 2.0, 2.0);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -20.2, 0.2, s * 3.0, 1.85, 9.2);
  }
  addThruster(root, plumeMat, mats.nozzle, mats.glow, -20.2, 0.4, 0, 1.65, 8.6);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.58 + i * 0.8) * 0.2; });
  };
  return root;
}

function buildNodensKai(env) {
  // Heavy fortified turretless missile carapace battleship! Dense VLS missile silos across armored back.
  const root = new THREE.Group();
  const mats = createHullMaterialSet({ ...PALETTES.edenSteel, key: 'nodens', baseHex: 0x364a4c, accentHex: 0x1e2c32, trimHex: 0xe8b85c, glowHex: 0xffaa4c }, env);
  const plumeMat = makeEnginePlumeMaterial(0xffaa4c);

  // Broad turtle-back fortified armor carapace
  addHull(root, [
    [19, -4.5], [19, 4.5], [12, 9.6], [-12, 10.2], [-19, 7.6], [-21, 3.8], [-21, -3.8], [-19, -7.6], [-12, -10.2], [12, -9.6],
  ], 5.6, mats.hull, 0, 0, 0, 0.52, 0.52);
  addHull(root, [[14, -6.2], [14, 6.2], [-12, 7.2], [-12, -7.2]], 2.2, mats.dark, 0, 3.1, 0, 0.35, 0.35);

  // Dense VLS missile hatch grid (NO exposed turrets!)
  for (let row = 0; row < 5; row++) {
    for (let col = -2; col <= 2; col++) {
      const mx = 10.5 - row * 4.4;
      const mz = col * 2.4;
      addBox(root, 2.2, 0.55, 1.5, mats.trim, mx, 4.25, mz);
      addBox(root, 1.6, 0.24, 0.9, mats.glow, mx, 4.55, mz);
    }
  }
  // Armored flush bridge bunker at aft edge
  addHull(root, [[-11, -3.8], [-11, 3.8], [-17, 4.4], [-17, -4.4]], 2.8, mats.hull, 0, 3.6, 0, 0.25, 0.25);
  addBox(root, 0.6, 0.5, 5.2, mats.glow, -10.9, 4.4, 0);
  addAntennaMast(root, mats.trim, mats.glow, -15, 5.0, 0, 4.8, 0.9);

  for (const [z, r] of [[-5.6, 2.0], [-1.9, 2.1], [1.9, 2.1], [5.6, 2.0]]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -21.2, 0, z, r, 9.5);
  }
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildAsuraKai(env) {
  // Dual quad railguns crimson cathedral dreadnought
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.edenCrimson, env);
  const plumeMat = makeEnginePlumeMaterial(0xff7d44);
  const turrets = [];

  addHull(root, [
    [18, -3.4], [18, 3.4], [10, 8.2], [-14, 8.8], [-20, 5.6], [-20, -5.6], [-14, -8.8], [10, -8.2],
  ], 4.8, mats.dark, 0, 0, 0, 0.42, 0.42);
  addHull(root, [[15, -2.6], [15, 2.6], [-16, 6.2], [-16, -6.2]], 2.6, mats.hull, 0, 2.2, 0, 0.3, 0.3);

  // Split forward dual quad railgun mandibles!
  for (const s of [-1, 1]) {
    addSideHull(root, [[26, 2.4], [26, 5.4], [9, 6.2], [9, 2.4]], 3.2, mats.hull, s, 0, 0.4, 0, 0.22, 0.22);
    // Four stacked railgun barrels inside each mandible!
    for (const [ry, rz] of [[0.9, 3.2], [0.9, 4.4], [-0.2, 3.2], [-0.2, 4.4]]) {
      addCyl(root, 0.22, 0.26, 12.5, 7, mats.trim, 23.0, ry, s * rz, Math.PI / 2);
    }
    addBroadsideSponson(root, mats, -2, 0.2, s * 9.8, s, 14, 2.4, 2.2);
    turrets.push(addMultiTurret(root, mats.trim, mats.dark, 3.5, 3.6, s * 4.2, 1.0, 2, mats.glow));
  }
  addBox(root, 18, 0.85, 1.4, mats.glow, 14.5, 0.4, 0);

  // Towering crimson cathedral bridge
  addBridgeTower(root, mats, -9.5, 3.2, 0, 1.38, 3);
  for (const [z, r] of [[-5.6, 2.2], [0, 2.7], [5.6, 2.2]]) {
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -20.2, 0.2, z, r, 11.8);
  }
  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.68 + i) * 0.18; });
  };
  return root;
}

function buildNineveh(env) {
  // Colossal fortress ship with central sweeping spinal accelerator cannon + twin hull towers!
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.edenSteel, env);
  const plumeMat = makeEnginePlumeMaterial(0x72e6ff);

  // Massive fortress twin flanks
  for (const s of [-1, 1]) {
    addSideHull(root, [[22, 3.6], [22, 8.8], [-16, 10.6], [-21, 7.2], [-21, 3.6]], 5.4, mats.hull, s, 0, 0, 0, 0.4, 0.4);
    // Tall fortress hull towers rising port & starboard
    addBridgeTower(root, mats, -7.5, 2.6, s * 6.8, 1.02, 3);
    // Small recessed hangar bay on flank cheek
    addFlightDeck(root, mats.deck, mats.trim, mats.glow, 7.5, 2.86, s * 6.2, 13.5, 2.4);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -21.2, 0.2, s * 6.6, 2.3, 10.5);
  }
  // Central sweeping spinal rail cannon core + 6 counter-rotating accelerator rings!
  addBox(root, 40, 1.4, 2.0, mats.glow, 4, 0.4, 0);
  addBox(root, 42, 1.2, 1.2, mats.trim, 4, 1.8, 0);
  addBox(root, 42, 1.2, 1.2, mats.trim, 4, -1.0, 0);
  const rings = [];
  for (let i = 0; i < 6; i++) {
    const rm = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.44, 10, 22), i % 2 === 0 ? mats.glow : mats.dark);
    rm.position.set(19 - i * 6.2, 0.4, 0);
    rm.rotation.y = Math.PI / 2;
    root.add(rm);
    rings.push(rm);
  }
  // Aft monolithic reactor bulkhead bridging both hulls
  addHull(root, [[-11, -7.8], [-11, 7.8], [-22, 6.2], [-22, -6.2]], 6.8, mats.dark, 0, 0.4, 0, 0.35, 0.35);
  addThruster(root, plumeMat, mats.nozzle, mats.glow, -22.2, 0.4, 0, 2.8, 12.5);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    rings.forEach((rm, i) => { rm.rotation.x = t * (i % 2 === 0 ? 1.25 : -0.95); });
  };
  return root;
}

function buildAcidLeviathan(env) {
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.chimeraBio, env);
  const plumeMat = makeEnginePlumeMaterial(0xd958ff);

  addHull(root, [
    [18, -2.5], [18, 2.5], [10, 7.2], [-12, 7.8], [-18, 5.2], [-18, -5.2], [-12, -7.8], [10, -7.2],
  ], 4.6, mats.hull, 0, 0, 0, 0.46, 0.46);
  for (const s of [-1, 1]) {
    addSideHull(root, [[23, 2.2], [17, 5.4], [14, 2.8]], 2.8, mats.glow, s, 0, 0.2, 0, 0.2, 0.2);
    // Glowing acid gill vents along carapace flanks
    for (let i = 0; i < 5; i++) {
      addBox(root, 1.8, 1.9, 1.1, mats.glow, 8 - i * 4.5, 0.6, s * 7.6, 0, s * 0.2, 0);
    }
    addThruster(root, plumeMat, mats.dark, mats.glow, -18.2, 0, s * 3.8, 2.0, 9.5);
  }
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildSyndicateDreadnought(env) {
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.corsair, env);
  const plumeMat = makeEnginePlumeMaterial(0xffb844);
  const turrets = [];

  addHull(root, [
    [20, -2.8], [20, 2.8], [12, 6.2], [-14, 6.8], [-19, 4.4], [-19, -4.4], [-14, -6.8], [12, -6.2],
  ], 4.4, mats.hull, 0, 0, 0, 0.36, 0.36);
  addBridgeTower(root, mats, -8.5, 2.2, 0, 1.15, 3);
  for (const s of [-1, 1]) {
    addCyl(root, 2.6, 2.6, 18.5, 12, mats.trim, -1, -0.2, s * 7.6, Math.PI / 2);
    addCyl(root, 2.75, 2.75, 1.4, 12, mats.glow, 3.8, -0.2, s * 7.6, Math.PI / 2);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -19.2, 0, s * 3.8, 2.1, 9.5);
  }
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 11.5, 2.4, 0, 1.12, 3, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 4.0, 2.6, 0, 1.12, 3, mats.glow));
  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.7 + i) * 0.2; });
  };
  return root;
}

function buildFortressBastion(env) {
  const root = new THREE.Group();
  const mats = createHullMaterialSet(PALETTES.imperial, env);
  const hammer = pbr(0xffaa44, { metalness: 0.2, roughness: 0.1, emissive: 0xff6222, emissiveIntensity: 1.9 });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(26, 32, 24), mats.hull);
  root.add(sphere);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(32, 2.2, 12, 42), mats.trim);
  ring1.rotation.x = Math.PI / 2;
  root.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(36.5, 1.1, 10, 42), hammer);
  ring2.rotation.x = Math.PI / 2;
  root.add(ring2);
  // Polar antenna spires + equatorial armored bastion armor bands & turret batteries
  addCyl(root, 0.5, 2.2, 26, 8, mats.dark, 0, 34, 0, 0);
  addCyl(root, 2.2, 0.5, 26, 8, mats.dark, 0, -34, 0, 0);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    if (Math.abs(ang) < 0.35 || Math.abs(ang - Math.PI * 2) < 0.35) continue;
    const px = Math.cos(ang) * 26.8;
    const pz = Math.sin(ang) * 26.8;
    addBox(root, 4.2, 4.6, 4.2, mats.dark, px, 0, pz, 0, -ang, 0);
    addBox(root, 1.2, 1.2, 2.4, mats.glow, Math.cos(ang) * 28.8, 0, Math.sin(ang) * 28.8, 0, -ang, 0);
  }
  for (const sy of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(23.5, 1.0, 8, 32), mats.dark);
    band.rotation.x = Math.PI / 2;
    band.position.y = sy * 11.5;
    root.add(band);
  }

  const ap = new THREE.Mesh(new THREE.TorusGeometry(6.8, 1.4, 12, 28), hammer);
  ap.position.set(24.5, 0, 0);
  ap.rotation.y = Math.PI / 2;
  root.add(ap);
  const core = new THREE.Mesh(new THREE.CircleGeometry(5.8, 22), new THREE.MeshBasicMaterial({ color: 0xffeed2 }));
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

// =====================================================================
// 4. CRUISERS (5 distinct sculpted silhouettes!)
// =====================================================================

function buildHannibalKai(env) {
  // Balanced armored heavy cruiser with triple twin turrets & flared armored prow
  const root = new THREE.Group();
  const mats = createHullMaterialSet({ ...PALETTES.edenNaval, key: 'hannibal', baseHex: 0x3b5882, accentHex: 0xdce6f5, trimHex: 0xf5cc6c, glowHex: 0x72dcff }, env);
  const plumeMat = makeEnginePlumeMaterial(0x72dcff);
  const turrets = [];

  addHull(root, [
    [16.5, -1.5], [16.5, 1.5], [10, 4.4], [-11, 4.8], [-15, 3.0], [-15, -3.0], [-11, -4.8], [10, -4.4],
  ], 3.0, mats.hull, 0, 0, 0, 0.28, 0.28);
  addBridgeTower(root, mats, -6.5, 1.6, 0, 0.9, 2);
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 9.5, 1.7, 0, 0.85, 2, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, 3.2, 1.9, 0, 0.85, 2, mats.glow));
  turrets.push(addMultiTurret(root, mats.trim, mats.dark, -11.5, 1.7, 0, 0.80, 2, mats.glow));
  for (const s of [-1, 1]) {
    addWing(root, [[2, 4.2], [-5, 7.6], [-11, 6.8], [-10, 4.2]], 0.72, mats.accent, 0, -0.2, 0, s);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -15.2, 0, s * 2.1, 1.35, 7.5);
  }
  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.9 + i) * 0.24; });
  };
  return root;
}

function buildRegulusKai(env) {
  // Dense anti-air cruiser bristling with 8 compact AA twin turret arrays & radar domes!
  const root = new THREE.Group();
  const mats = createHullMaterialSet({ ...PALETTES.edenTeal, key: 'regulus', baseHex: 0x2c4b6e, accentHex: 0x4cc4d4, trimHex: 0xf5cc6c, glowHex: 0x72f4ff }, env);
  const plumeMat = makeEnginePlumeMaterial(0x72f4ff);
  const turrets = [];

  addHull(root, [
    [15.5, -1.8], [15.5, 1.8], [9, 5.2], [-10, 5.6], [-14.5, 3.2], [-14.5, -3.2], [-10, -5.6], [9, -5.2],
  ], 2.9, mats.hull, 0, 0, 0, 0.28, 0.28);
  // Wide twin-wing AA firing decks + 8 rapid AA turrets!
  for (const s of [-1, 1]) {
    addWing(root, [[8, 4.8], [1, 8.8], [-10, 8.2], [-11, 4.8]], 0.75, mats.dark, 0, 0.1, 0, s);
    for (const [tx, tz] of [[8.5, 3.0], [3.0, 5.8], [-3.0, 6.2], [-9.2, 4.6]]) {
      turrets.push(addMultiTurret(root, mats.trim, mats.dark, tx, 1.55, s * tz, 0.56, 2, mats.glow));
    }
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -14.8, 0, s * 2.2, 1.25, 7.2);
  }
  // Dual rotating spherical fire-control radar domes!
  const dish = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 5.2), mats.glow);
  dish.position.set(-2.5, 4.6, 0);
  root.add(dish);
  addBridgeTower(root, mats, -5.5, 1.5, 0, 0.85, 2);

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    dish.rotation.y = t * 2.4;
    turrets.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 2.2 + i * 0.9) * 0.45; });
  };
  return root;
}

function buildCorvusKai(env) {
  // Boarding / disruptor cruiser with dramatic extended forward grappling claws!
  const root = new THREE.Group();
  const mats = createHullMaterialSet({ ...PALETTES.edenViolet, key: 'corvus', baseHex: 0x3b3656, accentHex: 0x8060c8, trimHex: 0xf5cc6c, glowHex: 0xc892ff }, env);
  const plumeMat = makeEnginePlumeMaterial(0xc892ff);

  addHull(root, [
    [13, -2.2], [13, 2.2], [6, 5.0], [-11, 4.6], [-14.5, 2.8], [-14.5, -2.8], [-11, -4.6], [6, -5.0],
  ], 3.0, mats.hull, 0, 0, 0, 0.28, 0.28);
  // Signature twin articulated grappling claw mandibles extending far forward (+X)!
  for (const s of [-1, 1]) {
    addSideHull(root, [[21.5, 1.4], [19.5, 4.8], [10.0, 5.4], [10.0, 3.2], [16.5, 3.0], [18.5, 1.0]], 1.4, mats.trim, s, 0, 0.1, 0, 0.16, 0.16);
    addBox(root, 5.2, 0.35, 0.42, mats.glow, 17.5, 0.1, s * 2.2, 0, s * -0.45, 0);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -14.8, 0, s * 2.0, 1.28, 7.5);
  }
  addBridgeTower(root, mats, -6.0, 1.6, 0, 0.88, 2);
  addMultiTurret(root, mats.trim, mats.dark, 5.5, 1.8, 0, 0.8, 2, mats.glow);
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

function buildPalmyraKai(env) {
  // Missile barrage cruiser with elevated angled box missile racks port & starboard!
  const root = new THREE.Group();
  const mats = createHullMaterialSet({ ...PALETTES.edenAmber, key: 'palmyra', baseHex: 0x3b4450, accentHex: 0xd97d32, trimHex: 0xf5c864, glowHex: 0xffa852 }, env);
  const plumeMat = makeEnginePlumeMaterial(0xffa852);

  addHull(root, [
    [15, -1.8], [15, 1.8], [8, 4.6], [-12, 5.0], [-15, 3.0], [-15, -3.0], [-12, -5.0], [8, -4.6],
  ], 2.9, mats.hull, 0, 0, 0, 0.28, 0.28);
  // Elevated twin angled missile battery pods
  for (const s of [-1, 1]) {
    const rack = new THREE.Group();
    rack.position.set(1.5, 1.5, s * 6.0);
    addBox(rack, 11.5, 2.2, 2.8, mats.dark, 0, 0, 0);
    addBox(rack, 11.0, 0.55, 3.0, mats.accent, 0, 1.15, 0);
    // Glowing missile tube apertures facing +X
    for (const [ry, rz] of [[0.45, -0.7], [0.45, 0.7], [-0.45, -0.7], [-0.45, 0.7]]) {
      addBox(rack, 0.4, 0.52, 0.52, mats.glow, 5.8, ry, rz);
    }
    root.add(rack);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -15.2, 0, s * 2.2, 1.35, 7.6);
  }
  addBridgeTower(root, mats, -7.2, 1.6, 0, 0.9, 2);
  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

// =====================================================================
// 5. DESTROYERS & COMPACT ESCORTS (6 distinct sculpted silhouettes!)
// =====================================================================

function buildDestroyer(env, palette, { len = 21, w = 6.2, style = 'sleek' } = {}) {
  const root = new THREE.Group();
  const mats = createHullMaterialSet(palette, env);
  const plumeMat = makeEnginePlumeMaterial(palette.glowHex);
  const hl = len * 0.5;
  const hw = w * 0.5;

  if (style === 'cerberus') {
    // Triple-prow aggressive gun-destroyer!
    addHull(root, [[hl * 0.6, -hw * 0.9], [hl * 0.6, hw * 0.9], [-hl * 0.85, hw], [-hl, hw * 0.6], [-hl, -hw * 0.6], [-hl * 0.85, -hw]], 2.2, mats.hull, 0, 0, 0, 0.22, 0.22);
    for (const pz of [-hw * 0.72, 0, hw * 0.72]) {
      addBox(root, hl * 0.7, 0.9, 0.85, mats.trim, hl * 0.68, 0.1, pz);
      addBox(root, 0.4, 0.4, 0.5, mats.glow, hl * 1.03, 0.1, pz);
    }
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -hl - 0.2, 0, -hw * 0.45, 0.95, 6.2);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -hl - 0.2, 0, hw * 0.45, 0.95, 6.2);
  } else if (style === 'cyclops') {
    // Central glowing eye-lens siege cannon destroyer!
    addHull(root, [[hl * 0.85, -hw * 0.7], [hl * 0.85, hw * 0.7], [-hl * 0.8, hw * 1.15], [-hl, hw * 0.65], [-hl, -hw * 0.65], [-hl * 0.8, -hw * 1.15]], 2.5, mats.hull, 0, 0, 0, 0.25, 0.25);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.45, 14, 12), mats.glow);
    lens.position.set(hl * 0.72, 0.1, 0);
    lens.scale.set(0.6, 0.9, 1.1);
    root.add(lens);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.52, 0.24, 8, 18), mats.trim);
    collar.position.set(hl * 0.78, 0.1, 0);
    collar.rotation.y = Math.PI / 2;
    root.add(collar);
    addThruster(root, plumeMat, mats.nozzle, mats.glow, -hl - 0.2, 0, 0, 1.25, 6.8);
  } else if (style === 'gulon') {
    // Heavy twin-hammerhead torpedo destroyer
    addHull(root, [[hl * 0.92, -hw * 0.5], [hl * 0.92, hw * 0.5], [0, hw * 0.85], [-hl * 0.85, hw * 0.95], [-hl, hw * 0.5], [-hl, -hw * 0.5], [-hl * 0.85, -hw * 0.95], [0, -hw * 0.85]], 2.4, mats.hull, 0, 0, 0, 0.22, 0.22);
    for (const s of [-1, 1]) {
      addCyl(root, 0.72, 0.72, hl * 0.85, 8, mats.dark, 2.5, 0.1, s * hw * 1.15, Math.PI / 2);
      addCyl(root, 0.76, 0.76, 0.6, 8, mats.glow, hl * 0.58, 0.1, s * hw * 1.15, Math.PI / 2);
      addThruster(root, plumeMat, mats.nozzle, mats.glow, -hl - 0.2, 0, s * hw * 0.45, 0.92, 6.0);
    }
  } else {
    // Sleek lance-nose destroyer (fenrir_kai, naga, spore_destroyer, corsair_cruiser)
    addHull(root, [[hl, 0], [hl * 0.3, hw * 0.78], [-hl * 0.82, hw * 0.92], [-hl, hw * 0.52], [-hl, -hw * 0.52], [-hl * 0.82, -hw * 0.92], [hl * 0.3, -hw * 0.78]], 2.3, mats.hull, 0, 0, 0, 0.24, 0.24);
    for (const s of [-1, 1]) {
      addWing(root, [[hl * 0.1, hw * 0.65], [-hl * 0.55, hw * 1.9], [-hl * 0.88, hw * 1.5], [-hl * 0.75, hw * 0.65]], 0.45, mats.accent, 0, -0.1, 0, s);
      addThruster(root, plumeMat, mats.nozzle, mats.glow, -hl - 0.1, 0, s * hw * 0.38, 0.88, 6.2);
    }
    if (style === 'fenrir') {
      addMultiTurret(root, mats.trim, mats.dark, 2.8, 1.35, 0, 0.68, 2, mats.glow);
    }
  }

  addHull(root, [[-1.5, -1.2], [-1.5, 1.2], [-5.2, 1.5], [-5.2, -1.5]], 1.4, mats.dark, 0, 1.6, 0, 0.12, 0.12);
  addBox(root, 0.45, 0.36, 1.9, mats.glow, -1.4, 1.75, 0);
  addAntennaMast(root, mats.trim, mats.glow, -3.5, 2.2, 0, 2.6, 0.65);

  root.userData.onUpdate = (dt, t) => { plumeMat.uniforms.uTime.value = t; };
  return root;
}

// =====================================================================
// 6. FIGHTERS & HUs (11 distinct sculpted strike squadron silhouettes!)
// =====================================================================

function buildStrikeSquadron(env, typeId) {
  const root = new THREE.Group();
  const cfg = {
    mars_kai: { body: 0x3b3545, navy: 0x1a1a28, trim: 0xffb347, glow: 0xffcf70, sweep: 0.45, twinGun: false, rifle: false, halo: false, canard: false, count: 3, scale: 0.92 },
    titan_kai: { body: 0xd8e0ec, navy: 0x2a364c, trim: 0xf5cc6c, glow: 0x72dcff, sweep: 0.25, twinGun: true, rifle: false, halo: false, canard: false, count: 3, scale: 1.04 },
    lobster_kai: { body: 0xe62e4d, navy: 0x261224, trim: 0xf5cc6c, glow: 0xff92a8, sweep: 0.72, twinGun: false, rifle: false, halo: false, canard: true, count: 3, scale: 0.96 },
    crane_kai: { body: 0xf2f6fa, navy: 0x243b5c, trim: 0x52e0c8, glow: 0x72ffe8, sweep: 0.15, twinGun: false, rifle: false, halo: false, canard: false, count: 3, scale: 1.02 },
    athena_kai: { body: 0xfceef8, navy: 0x3b1e38, trim: 0xff85d8, glow: 0xffa6e8, sweep: 0.52, twinGun: false, rifle: false, halo: false, canard: true, count: 3, scale: 1.0 },
    pallas: { body: 0xdfefff, navy: 0x1e385c, trim: 0x52c8ff, glow: 0x78e8ff, sweep: 0.42, twinGun: false, rifle: false, halo: false, canard: false, count: 3, scale: 0.96 },
    pallas_kai: { body: 0xf4f8ff, navy: 0x162b52, trim: 0xf5cc6c, glow: 0x6ef2ff, sweep: 0.58, twinGun: true, rifle: false, halo: false, canard: true, count: 3, scale: 1.08 },
    hyperion: { body: 0x243e36, navy: 0x10221c, trim: 0x3ee092, glow: 0x6effb8, sweep: 0.36, twinGun: false, rifle: true, halo: false, canard: false, count: 3, scale: 1.04 },
    hyperion_kai: { body: 0xf4f8ff, navy: 0x16223f, trim: 0xf5cc6c, glow: 0x78f5ff, sweep: 0.48, twinGun: true, rifle: true, halo: true, canard: true, count: 3, scale: 1.16 },
    dir_talos: { body: 0x3b121c, navy: 0x1e0810, trim: 0xff4868, glow: 0xff627c, sweep: 0.60, twinGun: false, rifle: false, halo: false, canard: false, count: 3, scale: 0.96 },
    dir_medusa: { body: 0x30142a, navy: 0x180a18, trim: 0xff5c8a, glow: 0xff7aa8, sweep: 0.32, twinGun: true, rifle: false, halo: false, canard: true, count: 3, scale: 1.02 },
  }[typeId] || { body: 0xeaf4ff, navy: 0x1c2c48, trim: 0x52c8ff, glow: 0x62d8ff, sweep: 0.42, count: 3, scale: 0.96 };

  const hull = pbr(cfg.body, { metalness: 0.48, roughness: 0.24, envMap: env });
  const navy = pbr(cfg.navy, { metalness: 0.68, roughness: 0.30, envMap: env });
  const trim = pbr(cfg.trim, { metalness: 0.86, roughness: 0.20, emissive: cfg.trim, emissiveIntensity: 0.28, envMap: env });
  const glow = pbr(cfg.glow, { metalness: 0.15, roughness: 0.1, emissive: cfg.glow, emissiveIntensity: 1.65 });
  const plumeMat = makeEnginePlumeMaterial(cfg.glow);

  const offsets = cfg.scale > 1.1
    ? [[5.0, 1.0, 0], [-6.2, -0.5, -8.8], [-6.2, -0.5, 8.8]]
    : [[4.0, 0.5, 0], [-5.2, 0, -7.0], [-5.2, 0, 7.0]];

  const crafts = [];
  for (const [ox, oy, oz] of offsets) {
    const c = new THREE.Group();
    c.position.set(ox, oy, oz);
    const sc = cfg.scale;

    // Sculpted beveled fighter/HU fuselage
    addHull(c, [
      [5.4 * sc, 0], [1.6 * sc, 1.45 * sc], [-3.8 * sc, 1.65 * sc], [-4.8 * sc, 0.85 * sc], [-4.8 * sc, -0.85 * sc], [-3.8 * sc, -1.65 * sc], [1.6 * sc, -1.45 * sc],
    ], 1.15 * sc, hull, 0, 0, 0, 0.12 * sc, 0.12 * sc);

    // Swept variable wing silhouette per class!
    for (const s of [-1, 1]) {
      const tipX = -1.2 * sc - cfg.sweep * 4.5 * sc;
      const tipZ = (typeId === 'crane_kai' ? 6.2 : (typeId === 'lobster_kai' ? 5.6 : 4.8)) * sc;
      addWing(c, [[1.4 * sc, 1.2 * sc], [tipX + 1.2 * sc, tipZ], [tipX - 1.4 * sc, tipZ * 0.92], [-3.4 * sc, 1.3 * sc]], 0.34 * sc, cfg.halo ? navy : hull, 0, 0, 0, s, typeId === 'lobster_kai' ? 0.12 : -0.04);
      addBox(c, 3.6 * sc, 0.2 * sc, 0.42 * sc, trim, tipX * 0.5, 0.16 * sc, s * tipZ * 0.65, 0, s * -cfg.sweep * 0.7, 0);

      if (cfg.canard) {
        addWing(c, [[3.8 * sc, 0.7 * sc], [2.0 * sc, 2.4 * sc], [1.2 * sc, 2.0 * sc], [2.2 * sc, 0.7 * sc]], 0.22 * sc, trim, 0, 0.05 * sc, 0, s);
      }
      if (cfg.twinGun) {
        addCyl(c, 0.16 * sc, 0.20 * sc, 6.4 * sc, 6, glow, 3.8 * sc, 0.12 * sc, s * 1.15 * sc, Math.PI / 2);
      }
      if (typeId === 'lobster_kai') {
        // Signature twin forward swept claw pincers!
        addSideHull(c, [[6.8 * sc, 0.8 * sc], [4.2 * sc, 2.4 * sc], [2.2 * sc, 1.5 * sc]], 0.42 * sc, trim, s, 0, -0.05, 0, 0.06, 0.06);
      }
    }
    if (cfg.rifle) {
      // Iconic long emerald/cyan particle sniper rifle!
      addCyl(c, 0.18 * sc, 0.26 * sc, 9.2 * sc, 7, navy, 4.6 * sc, 0.15 * sc, 0, Math.PI / 2);
      addCyl(c, 0.11 * sc, 0.11 * sc, 9.8 * sc, 6, glow, 5.1 * sc, 0.15 * sc, 0, Math.PI / 2);
    }

    // Glowing cockpit canopy + twin vertical fins
    addBox(c, 2.3 * sc, 0.48 * sc, 0.9 * sc, glow, 0.8 * sc, 0.52 * sc, 0);
    for (const s of [-1, 1]) {
      addBox(c, 2.0 * sc, 1.4 * sc, 0.18 * sc, navy, -3.2 * sc, 0.82 * sc, s * 1.1 * sc, s * 0.26, 0, 0.2);
    }
    addThruster(c, plumeMat, navy, glow, -4.9 * sc, 0, 0, 0.72 * sc, 4.8 * sc);

    root.add(c);
    crafts.push(c);
  }

  root.userData.onUpdate = (dt, t) => {
    plumeMat.uniforms.uTime.value = t;
    crafts.forEach((c, i) => {
      c.position.y = offsets[i][1] + Math.sin(t * 3.1 + i * 2.1) * 0.65;
    });
  };
  return root;
}

// =====================================================================
// 7. MAIN FACTORY — All 47 Ships!
// =====================================================================

/**
 * Builds a bespoke 3D PBR model group for any ship ID in SHIP_TYPES.
 * Accepts both buildShipModel3D(shipId, envMap) and buildShipModel3D(shipId, faction, envMap).
 */
export function buildShipModel3D(typeId, factionOrEnv = null, maybeEnvMap = null) {
  let envMap = null;
  if (typeof factionOrEnv === 'string' || factionOrEnv === undefined) {
    envMap = maybeEnvMap || null;
  } else {
    envMap = factionOrEnv || maybeEnvMap || null;
  }

  let model;
  switch (typeId) {
    // --- 7 Unique Admiral Flagships ---
    case 'flagship_magician': model = buildFlagshipMagician(envMap); break;
    case 'flagship_rell': model = buildFlagshipRell(envMap); break;
    case 'flagship_moth': model = buildFlagshipMoth(envMap); break;
    case 'flagship_sato': model = buildFlagshipSato(envMap); break;
    case 'flagship_general': model = buildFlagshipGeneral(envMap); break;
    case 'vespera_flagship': model = buildVesperaFlagship(envMap); break;
    case 'flagship_moraine': model = buildFlagshipMoraine(envMap); break;

    // --- 9 Carriers ---
    case 'selene_kai': model = buildCarrierTwinHull(envMap, PALETTES.edenViolet, { scale: 1.0, fighterCount: 3 }); break;
    case 'iris_kai': model = buildIrisKai(envMap); break;
    case 'hastur_kai': model = buildHasturKai(envMap); break;
    case 'siren_kai': model = buildSirenKai(envMap); break;
    case 'artemis_kai': model = buildArtemisKai(envMap); break;
    case 'eden_carrier': model = buildCarrierTwinHull(envMap, PALETTES.elysium, { scale: 1.18, fighterCount: 4, tripleDeck: true, sidePods: true }); break;
    case 'hephaestus': model = buildHephaestus(envMap); break;
    case 'hive_carrier': model = buildCarrierTwinHull(envMap, PALETTES.chimera, { scale: 1.04, fighterCount: 3, dorsalArcs: true }); break;
    case 'corsair_carrier': model = buildCarrierTwinHull(envMap, PALETTES.corsair, { scale: 1.0, fighterCount: 3, angledOutriggers: true }); break;

    // --- 9 Battleships ---
    case 'tiamat_kai': model = buildTiamatKai(envMap); break;
    case 'nodens_kai': model = buildNodensKai(envMap); break;
    case 'asura_kai': model = buildAsuraKai(envMap); break;
    case 'azoras': model = buildAzoras(envMap, false); break;
    case 'azoras_kai': model = buildAzoras(envMap, true); break;
    case 'nineveh': model = buildNineveh(envMap); break;
    case 'acid_leviathan': model = buildAcidLeviathan(envMap); break;
    case 'syndicate_dreadnought': model = buildSyndicateDreadnought(envMap); break;
    case 'fortress_bastion': model = buildFortressBastion(envMap); break;

    // --- 5 Cruisers ---
    case 'hannibal_kai': model = buildHannibalKai(envMap); break;
    case 'regulus_kai': model = buildRegulusKai(envMap); break;
    case 'corvus_kai': model = buildCorvusKai(envMap); break;
    case 'palmyra_kai': model = buildPalmyraKai(envMap); break;
    case 'corsair_cruiser': model = buildDestroyer(envMap, PALETTES.corsair, { len: 26, w: 7.4, style: 'fenrir' }); break;

    // --- 6 Destroyers ---
    case 'fenrir_kai': model = buildDestroyer(envMap, PALETTES.edenAmber, { len: 23, w: 7.0, style: 'fenrir' }); break;
    case 'naga': model = buildDestroyer(envMap, PALETTES.edenTeal, { len: 21, w: 5.6, style: 'sleek' }); break;
    case 'cerberus_kai': model = buildDestroyer(envMap, PALETTES.edenCrimson, { len: 22, w: 7.2, style: 'cerberus' }); break;
    case 'gulon_kai': model = buildDestroyer(envMap, PALETTES.edenSteel, { len: 22, w: 6.8, style: 'gulon' }); break;
    case 'cyclops_kai': model = buildDestroyer(envMap, PALETTES.edenViolet, { len: 22, w: 6.6, style: 'cyclops' }); break;
    case 'spore_destroyer': model = buildDestroyer(envMap, PALETTES.chimeraBio, { len: 20, w: 6.2, style: 'sleek' }); break;

    // --- 11 Fighters & HUs ---
    case 'mars_kai':
    case 'titan_kai':
    case 'lobster_kai':
    case 'crane_kai':
    case 'athena_kai':
    case 'pallas':
    case 'pallas_kai':
    case 'hyperion':
    case 'hyperion_kai':
    case 'dir_talos':
    case 'dir_medusa':
      model = buildStrikeSquadron(envMap, typeId);
      break;

    default:
      model = buildAzoras(envMap, false);
      break;
  }

  // Attach Aegis Hex Dome for Hyperion Kai or Fresnel Shield Bubble for flagships & heavy shielded hulls
  if (typeId === 'hyperion_kai') {
    const aegisMat = makeAegisHexMaterial(0x5eeeff, 0xf5cc6c);
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(15.5, 2), aegisMat);
    dome.scale.set(1.18, 0.72, 1.08);
    dome.renderOrder = 4;
    model.add(dome);
    model.userData.shieldMesh = dome;
    model.userData.shieldMat = aegisMat;
  } else if ([
    'flagship_magician', 'flagship_rell', 'flagship_moth', 'flagship_sato', 'flagship_general', 'flagship_moraine',
    'vespera_flagship', 'azoras_kai', 'asura_kai', 'nineveh', 'eden_carrier', 'artemis_kai', 'selene_kai', 'fortress_bastion',
  ].includes(typeId)) {
    const col = typeId === 'vespera_flagship' ? 0xff4f98
      : (typeId === 'flagship_sato' ? 0x66f5aa
      : (typeId === 'flagship_moraine' ? 0xffc052
      : (typeId === 'flagship_general' || typeId === 'fortress_bastion' ? 0xffb852 : 0x52d6ff)));
    const isFlag = typeId.startsWith('flagship_') || typeId === 'vespera_flagship';
    const rad = typeId === 'fortress_bastion' ? 31.0 : (isFlag ? 27.5 : 19.5);
    const sMat = makeFresnelBubbleMaterial(col);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 12), sMat);
    bubble.scale.set(typeId === 'fortress_bastion' ? 1.0 : 1.25, typeId === 'fortress_bastion' ? 1.0 : 0.56, 0.88);
    bubble.visible = false;
    bubble.renderOrder = 4;
    model.add(bubble);
    model.userData.shieldMesh = bubble;
    model.userData.shieldMat = sMat;
  }

  return model;
}

// =====================================================================
// 8. INTERACTIVE 360° ORBIT & ZOOM MULTI-CONTAINER 3D TURNTABLE POOL
// =====================================================================

const MAX_TURNTABLE_SLOTS = 3;
const turntableSlots = [];
const containerToSlot = new WeakMap();
let webglUnavailable = false;

export function isWebGLAvailable() {
  if (webglUnavailable) return false;
  if (typeof document === 'undefined') return false;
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

function createTurntableSlot() {
  if (!isWebGLAvailable()) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const env = getStudioEnv(renderer);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.6, 0.5, 400);

    scene.add(new THREE.HemisphereLight(0xa2dcff, 0x1a102b, 1.38));
    const key = new THREE.DirectionalLight(0xfff5e4, 2.55);
    key.position.set(36, 50, 30);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xcbe8ff, 0.78);
    fill.position.set(-24, 24, 28);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x52c4ff, 1.75);
    rim.position.set(-32, 16, -32);
    scene.add(rim);
    const accentRim = new THREE.DirectionalLight(0xff84bc, 0.72);
    accentRim.position.set(0, -14, -34);
    scene.add(accentRim);

    // Dual concentric holographic pedestal rings
    const ped = new THREE.Mesh(
      new THREE.RingGeometry(15.2, 16.2, 56),
      new THREE.MeshBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: 0.48, side: THREE.DoubleSide }),
    );
    ped.rotation.x = -Math.PI / 2;
    ped.position.y = -7.8;
    scene.add(ped);
    const pedInner = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 11.75, 48),
      new THREE.MeshBasicMaterial({ color: 0xf5cc6c, transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
    );
    pedInner.rotation.x = -Math.PI / 2;
    pedInner.position.y = -7.8;
    scene.add(pedInner);

    const slot = {
      renderer, env, scene, camera, ped, canvas,
      activeModel: null, activeType: null,
      mount: null, rafId: null, resizeObserver: null,
      cleanupListeners: null, lastUsed: performance.now(),
      yaw: 0.58, pitch: 0.34, zoom: 1.0,
      targetYaw: 0.58, targetPitch: 0.34, targetZoom: 1.0,
      autoRotate: true, interactive: true, allowZoom: true,
      minZoom: 0.42, maxZoom: 2.8,
      dragging: false, dragResumeAt: 0,
    };
    turntableSlots.push(slot);
    return slot;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

function cleanupSlot(slot) {
  if (!slot) return;
  if (slot.rafId) {
    cancelAnimationFrame(slot.rafId);
    slot.rafId = null;
  }
  if (slot.resizeObserver) {
    slot.resizeObserver.disconnect();
    slot.resizeObserver = null;
  }
  if (slot.cleanupListeners) {
    slot.cleanupListeners();
    slot.cleanupListeners = null;
  }
  if (slot.mount) {
    containerToSlot.delete(slot.mount);
    slot.mount = null;
  }
}

function acquireSlotFor(container) {
  const existing = containerToSlot.get(container);
  if (existing) return existing;

  // Prefer reclaiming any disconnected slot
  const dead = turntableSlots.find((s) => !s.mount || !document.body.contains(s.mount));
  if (dead) {
    cleanupSlot(dead);
    return dead;
  }
  if (turntableSlots.length < MAX_TURNTABLE_SLOTS) {
    return createTurntableSlot();
  }
  // Recycle oldest slot
  turntableSlots.sort((a, b) => a.lastUsed - b.lastUsed);
  const oldest = turntableSlots[0];
  cleanupSlot(oldest);
  return oldest;
}

function resizeSlot(slot) {
  if (!slot.mount) return;
  const w = Math.max(160, Math.round(slot.mount.clientWidth || 240));
  const h = Math.max(100, Math.round(slot.mount.clientHeight || 150));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (slot.renderer.getPixelRatio() !== dpr) slot.renderer.setPixelRatio(dpr);
  slot.renderer.setSize(w, h, false);
  slot.camera.aspect = w / h;
  slot.camera.updateProjectionMatrix();
}

function setSlotShip(slot, typeId) {
  if (slot.activeType === typeId && slot.activeModel) return;
  if (slot.activeModel) slot.scene.remove(slot.activeModel);
  slot.activeModel = buildShipModel3D(typeId, slot.env);
  slot.activeType = typeId;
  const box = new THREE.Box3().setFromObject(slot.activeModel);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(1, size.x, size.y, size.z);
  const norm = 26.5 / maxDim;
  slot.activeModel.scale.setScalar(norm);
  const center = box.getCenter(new THREE.Vector3()).multiplyScalar(norm);
  slot.activeModel.position.set(-center.x, -center.y + 0.6, -center.z);
  slot.scene.add(slot.activeModel);
}

/**
 * Interactive 360° Orbit & Zoom 3D PBR Ship Turntable.
 * opts: { interactive = true, zoom = true, autoRotate = true, initialYaw = 0.58, initialPitch = 0.34, initialZoom = 1.0, minZoom = 0.42, maxZoom = 2.8 }
 * Zoom semantics: higher zoom = closer camera (dist = 48 / zoom), so zoomBy(1.25) zooms IN and zoomBy(0.8) zooms OUT.
 */
export function mountShipTurntable(container, typeId, artKeyFallback = null, opts = {}) {
  if (!container) return null;
  const minZoom = opts.minZoom ?? 0.42;
  const maxZoom = opts.maxZoom ?? 2.8;
  const clampZ = (z) => Math.max(minZoom, Math.min(maxZoom, Number.isFinite(z) ? z : 1.0));
  const slot = acquireSlotFor(container);
  if (!slot) {
    const imgUrl = artKeyFallback ? getShipPreviewDataUrl(artKeyFallback) : '';
    container.innerHTML = imgUrl
      ? `<img class="tt-fallback-img" src="${imgUrl}" alt="${typeId}">`
      : '';
    let fbZoom = clampZ(opts.initialZoom ?? 1.0);
    return {
      stop() {},
      setShip() {},
      setZoom(z) { fbZoom = clampZ(z); return fbZoom; },
      getZoom() { return fbZoom; },
      zoomBy(factor) { fbZoom = clampZ(fbZoom * factor); return fbZoom; },
      resetView() { fbZoom = clampZ(opts.initialZoom ?? 1.0); },
    };
  }

  cleanupSlot(slot);
  slot.mount = container;
  slot.lastUsed = performance.now();
  containerToSlot.set(container, slot);

  slot.interactive = opts.interactive !== false;
  slot.allowZoom = opts.zoom !== false;
  slot.autoRotate = opts.autoRotate !== false;
  slot.minZoom = minZoom;
  slot.maxZoom = maxZoom;
  slot.yaw = slot.targetYaw = opts.initialYaw ?? 0.58;
  slot.pitch = slot.targetPitch = opts.initialPitch ?? 0.34;
  slot.zoom = slot.targetZoom = clampZ(opts.initialZoom ?? 1.0);
  slot.dragging = false;
  slot.dragResumeAt = 0;

  if (!container.contains(slot.canvas)) {
    container.innerHTML = '';
    container.appendChild(slot.canvas);
  }
  slot.canvas.style.cursor = slot.interactive ? 'grab' : 'default';
  resizeSlot(slot);
  setSlotShip(slot, typeId);

  // ResizeObserver keeps high-DPI sizing crisp across modal open/close & layout changes
  if (typeof ResizeObserver !== 'undefined') {
    slot.resizeObserver = new ResizeObserver(() => resizeSlot(slot));
    slot.resizeObserver.observe(container);
  }

  // Interactive mouse/trackpad orbit drag + wheel/pinch zoom (with smooth damping)
  if (slot.interactive) {
    let lastX = 0;
    let lastY = 0;
    const activePointers = new Map();
    let pinchStartDist = 0;
    let pinchStartZoom = 1.0;

    const getPinchDist = () => {
      const pts = [...activePointers.values()];
      if (pts.length < 2) return 0;
      return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2 && slot.allowZoom) {
        pinchStartDist = getPinchDist();
        pinchStartZoom = slot.targetZoom;
        slot.dragging = false;
      } else {
        slot.dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        slot.canvas.style.cursor = 'grabbing';
      }
      try { slot.canvas.setPointerCapture(e.pointerId); } catch {}
    };
    const onPointerMove = (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2 && slot.allowZoom && pinchStartDist > 8) {
        const cur = getPinchDist();
        if (cur > 8) {
          slot.targetZoom = Math.max(slot.minZoom, Math.min(slot.maxZoom, pinchStartZoom * (cur / pinchStartDist)));
          slot.dragResumeAt = performance.now() + 2200;
        }
        return;
      }
      if (!slot.dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      slot.targetYaw -= dx * 0.011;
      slot.targetPitch = Math.max(-0.55, Math.min(1.22, slot.targetPitch + dy * 0.009));
      slot.dragResumeAt = performance.now() + 2600;
    };
    const onPointerUp = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStartDist = 0;
      if (activePointers.size === 0) {
        slot.dragging = false;
        slot.canvas.style.cursor = 'grab';
        slot.dragResumeAt = performance.now() + 2600;
      }
      try { slot.canvas.releasePointerCapture(e.pointerId); } catch {}
    };
    const onWheel = (e) => {
      if (!slot.allowZoom) return;
      e.preventDefault();
      e.stopPropagation();
      // Scroll up / pinch-out (negative deltaY) zooms IN (increases targetZoom)
      const factor = Math.exp(-e.deltaY * 0.0013);
      slot.targetZoom = Math.max(slot.minZoom, Math.min(slot.maxZoom, slot.targetZoom * factor));
      slot.dragResumeAt = performance.now() + 2000;
    };
    const onDblClick = () => {
      slot.targetYaw = opts.initialYaw ?? 0.58;
      slot.targetPitch = opts.initialPitch ?? 0.34;
      slot.targetZoom = clampZ(opts.initialZoom ?? 1.0);
    };

    slot.canvas.addEventListener('pointerdown', onPointerDown);
    slot.canvas.addEventListener('pointermove', onPointerMove);
    slot.canvas.addEventListener('pointerup', onPointerUp);
    slot.canvas.addEventListener('pointercancel', onPointerUp);
    slot.canvas.addEventListener('wheel', onWheel, { passive: false });
    slot.canvas.addEventListener('dblclick', onDblClick);
    slot.cleanupListeners = () => {
      slot.canvas.removeEventListener('pointerdown', onPointerDown);
      slot.canvas.removeEventListener('pointermove', onPointerMove);
      slot.canvas.removeEventListener('pointerup', onPointerUp);
      slot.canvas.removeEventListener('pointercancel', onPointerUp);
      slot.canvas.removeEventListener('wheel', onWheel);
      slot.canvas.removeEventListener('dblclick', onDblClick);
    };
  }

  let prev = performance.now();
  const start = prev;
  const tick = (now) => {
    if (!slot.mount || !document.body.contains(slot.mount)) {
      cleanupSlot(slot);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
    prev = now;
    const t = (now - start) / 1000;
    slot.lastUsed = now;

    if (slot.autoRotate && !slot.dragging && now >= slot.dragResumeAt) {
      slot.targetYaw += dt * 0.42;
    }
    const orbitEase = Math.min(1, dt * 10);
    const zoomEase = Math.min(1, dt * 8.5);
    slot.yaw += (slot.targetYaw - slot.yaw) * orbitEase;
    slot.pitch += (slot.targetPitch - slot.pitch) * orbitEase;
    slot.zoom += (slot.targetZoom - slot.zoom) * zoomEase;

    const dist = 48.0 / Math.max(0.25, slot.zoom);
    const cp = Math.cos(slot.pitch);
    slot.camera.position.set(
      Math.sin(slot.yaw) * cp * dist,
      Math.sin(slot.pitch) * dist + 1.2,
      Math.cos(slot.yaw) * cp * dist,
    );
    slot.camera.lookAt(0, 0.2, 0);

    if (slot.activeModel) {
      slot.activeModel.userData.onUpdate?.(dt, t);
    }
    slot.renderer.render(slot.scene, slot.camera);
    slot.rafId = requestAnimationFrame(tick);
  };
  slot.rafId = requestAnimationFrame(tick);

  const setZoom = (z) => {
    slot.targetZoom = Math.max(slot.minZoom, Math.min(slot.maxZoom, Number.isFinite(z) ? z : 1.0));
    slot.dragResumeAt = performance.now() + 2000;
    return slot.targetZoom;
  };

  return {
    stop() { cleanupSlot(slot); },
    setShip(newId) { setSlotShip(slot, newId); },
    setZoom,
    getZoom() { return slot.targetZoom; },
    zoomBy(factor) { return setZoom(slot.targetZoom * (Number.isFinite(factor) && factor > 0 ? factor : 1.0)); },
    resetView() {
      slot.targetYaw = opts.initialYaw ?? 0.58;
      slot.targetPitch = opts.initialPitch ?? 0.34;
      slot.targetZoom = clampZ(opts.initialZoom ?? 1.0);
    },
  };
}

export function stopShipTurntable(container = null) {
  if (container) {
    const slot = containerToSlot.get(container);
    if (slot) cleanupSlot(slot);
    return;
  }
  for (const slot of turntableSlots) cleanupSlot(slot);
}
