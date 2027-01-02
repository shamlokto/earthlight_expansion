// Earthlight: Galactic Chronicles — Full-Screen WebGL2 3D Star Map & Orbital Fleet Diorama
// Zero ROM dependencies. Reuses buildShipModel3D(), getStudioEnv(), isWebGLAvailable(), makeAegisHexMaterial().
import * as THREE from 'three';
import { SECTORS, SECTOR_MAP, WARP_LANES, getNeighbors } from './roster.js';
import {
  buildShipModel3D,
  getStudioEnv,
  isWebGLAvailable,
  makeAegisHexMaterial,
  makeFresnelBubbleMaterial,
} from './ship_models3d.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const MAP_SCALE = 0.42;
const MAP_CX = 500;
const MAP_CY = 310;

// Deterministic gentle Y elevation per sector so the galaxy reads volumetrically when orbited
const SECTOR_ELEV = {
  planet_earth: 6,
  eden_prime: 12,
  willowfall_orbital: 15,
  vesper_watch: -8,
  ceres_belt_mine: -4,
  lancer_station: 8,
  titan_gate_fortress: 14,
  dust_nebula: -12,
  freeport_7: -6,
  iron_graveyard: -14,
  shadow_rift: -10,
  red_horizon: 2,
  arcadia_approach: 10,
  scarlet_march: 16,
  new_arcadia: 6,
  ash_veil: -8,
  brood_nursery: 12,
  vespera_citadel: 18,
};

function sectorToWorld(sec) {
  return new THREE.Vector3(
    (sec.x - MAP_CX) * MAP_SCALE,
    SECTOR_ELEV[sec.id] ?? 0,
    (sec.y - MAP_CY) * MAP_SCALE,
  );
}

function getFactionColors(owner, allyFaction = null) {
  if (owner === 'eden') return { hex: 0x52d6ff, css: '#52d6ff', dim: 0x1a5680, glow: 0x7ef2ff };
  if (owner === 'syndicate') {
    if (allyFaction === 'syndicate') return { hex: 0x45e69e, css: '#45e69e', dim: 0x1a6848, glow: 0x72ffc0 };
    return { hex: 0xf5b84c, css: '#f5b84c', dim: 0x7a5418, glow: 0xffd97a };
  }
  return { hex: 0xff4c92, css: '#ff4c92', dim: 0x701a42, glow: 0xff80b4 };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0);
}

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// === Procedural Shaders ===

function makeGalaxySkyboxMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        // Tilted galactic dust band
        float bandDist = abs(d.y * 1.95 - d.z * 0.35 + d.x * 0.18);
        float band = exp(-pow(bandDist, 1.5) * 2.5);
        float n1 = fbm(d * 3.0 + vec3(0.0, uTime * 0.002, 1.4));
        float n2 = fbm(d * 6.2 - vec3(1.8, 0.5, uTime * 0.0015));
        float n3 = fbm(d * 2.1 + vec3(2.5, -1.2, 0.3));

        float westEden = smoothstep(-0.15, 0.9, -d.x);
        float eastChim = smoothstep(-0.15, 0.9, d.x);
        float coreGlow = exp(-length(d.xy * vec2(1.4, 2.2) - vec2(0.05, -0.05)) * 2.2);

        vec3 base = vec3(0.012, 0.018, 0.046);
        vec3 core = vec3(0.42, 0.30, 0.16) * coreGlow * (0.45 + 0.7 * n1);
        vec3 edenNeb = vec3(0.06, 0.24, 0.52) * westEden * band * (0.4 + 0.95 * n1);
        vec3 chimNeb = vec3(0.42, 0.05, 0.26) * eastChim * band * (0.35 + 0.9 * n3);
        vec3 goldDust = vec3(0.36, 0.26, 0.12) * smoothstep(0.46, 0.84, n2) * band * 0.55;
        vec3 deepViolet = vec3(0.09, 0.04, 0.18) * smoothstep(0.42, 0.85, n3) * 0.65;

        vec3 col = base + core * 0.72 + edenNeb + chimNeb + goldDust + deepViolet;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

function makeStarPointsMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 } },
    vertexShader: /* glsl */`
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 1.9 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uDpr * (680.0 / max(120.0, -mv.z)), 1.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 18.0);
        float halo = smoothstep(0.5, 0.0, d) * 0.45;
        gl_FragColor = vec4(vColor * (1.1 + core * 0.6), (core + halo) * vTwinkle);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function makeAtmosphereMaterial(colorHex = 0x52c4ff, strength = 0.85) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uStrength: { value: strength },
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
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        // BackSide outer halo: ndv = 0 at outer silhouette edge, larger inward near planet limb.
        // Raising ndv to a power feathers the atmosphere smoothly to 0.0 into deep space (zero hard shell edge!).
        float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewPos))), 0.0, 1.0);
        float glow = pow(ndv, 3.6);
        vec3 col = mix(uColor, vec3(0.92, 0.98, 1.0), pow(ndv, 6.0) * 0.45);
        gl_FragColor = vec4(col * 1.35, clamp(glow * uStrength, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}

// === Fast Seamless 3D Value Noise & fBM for Organic Spherical Planet Maps ===

function hash3(ix, iy, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const lerp = (a, b, t) => a + (b - a) * t;
  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);
  return lerp(
    lerp(lerp(n000, n100, ux), lerp(n010, n110, ux), uy),
    lerp(lerp(n001, n101, ux), lerp(n011, n111, ux), uy),
    uz,
  );
}

function fbm3(x, y, z, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum / norm;
}

// === Procedural Planet Textures ===

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeEarthTextures(progress = 15) {
  const W = 512;
  const H = 256;
  const cMap = makeCanvas(W, H);
  if (!cMap) return null;
  const cBump = makeCanvas(W, H);
  const cRough = makeCanvas(W, H);
  const cEmis = makeCanvas(W, H);
  const cCloud = makeCanvas(W, H);

  const gM = cMap.getContext('2d');
  const gB = cBump.getContext('2d');
  const gR = cRough.getContext('2d');
  const gE = cEmis.getContext('2d');
  const gC = cCloud.getContext('2d');

  const imgM = gM.createImageData(W, H);
  const imgB = gB.createImageData(W, H);
  const imgR = gR.createImageData(W, H);
  const imgE = gE.createImageData(W, H);
  const imgC = gC.createImageData(W, H);

  const p = clamp(progress / 100, 0, 1);
  const seaLevel = 0.515 - p * 0.035; // Oceans expand slightly as polar ice & biosphere stabilize

  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const lat = (v - 0.5) * Math.PI; // -PI/2 .. +PI/2
    const absLat = Math.abs(v - 0.5) * 2; // 0 equator .. 1 poles
    const cosLat = Math.cos(lat);
    const sy = Math.sin(lat);

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const lon = u * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sz = cosLat * Math.sin(lon);
      const idx = (y * W + x) * 4;

      // Domain-warped spherical 3D fBM -> seamless organic coastlines with zero seam/circles!
      const warpX = fbm3(sx * 1.4 + 3.1, sy * 1.4 - 1.2, sz * 1.4 + 2.7, 3) * 0.55;
      const warpZ = fbm3(sx * 1.4 - 2.3, sy * 1.4 + 4.1, sz * 1.4 - 0.9, 3) * 0.55;
      const elev = fbm3(sx * 2.1 + warpX + 1.2, sy * 2.1 + 0.5, sz * 2.1 + warpZ - 1.7, 5);
      const detail = fbm3(sx * 6.5 - 2.1, sy * 6.5 + 3.3, sz * 6.5 + 0.8, 3);
      const moist = fbm3(sx * 3.1 + 5.2, sy * 3.1 - 3.0, sz * 3.1 + 1.9, 3);
      const h = elev * 0.86 + detail * 0.14;

      // Polar ice caps
      const iceThreshold = 0.84 - p * 0.04 + (detail - 0.5) * 0.10;
      const isIce = absLat > iceThreshold;

      let r = 0, g = 0, b = 0;
      let bump = 128;
      let rough = 180;
      let er = 0, eg = 0, eb = 0;

      if (isIce) {
        const bright = Math.round(205 + p * 35 + (detail - 0.5) * 20);
        r = bright - 8;
        g = bright;
        b = Math.min(255, bright + 12);
        bump = 152;
        rough = 215;
      } else if (h < seaLevel) {
        // Deep & shallow ocean shelves (dusty teal-slate at low %, luminous Blue Marble sapphire at high %)
        const depth = clamp((seaLevel - h) / 0.24, 0, 1);
        const shelf = 1 - depth;
        const deepR = 8 + (1 - p) * 18;
        const deepG = 32 + p * 28;
        const deepB = 64 + p * 82;
        const shalR = 24 + (1 - p) * 26;
        const shalG = 86 + p * 48;
        const shalB = 112 + p * 74;
        r = Math.round(deepR + (shalR - deepR) * Math.pow(shelf, 1.8));
        g = Math.round(deepG + (shalG - deepG) * Math.pow(shelf, 1.6));
        b = Math.round(deepB + (shalB - deepB) * Math.pow(shelf, 1.4));
        bump = 116;
        rough = 86; // Smooth ocean specular glint!
      } else {
        // Continents: transition smoothly from ashfall rock/ochre -> verdant emerald/forest/highlands
        const alt = clamp((h - seaLevel) / 0.26, 0, 1);
        const greenFactor = clamp((p * 1.15 - (1 - moist) * 0.45) * (1 - alt * 0.65), 0, 1);
        // Arid / ashfall base tone
        const ashR = 112 - p * 18 + alt * 28;
        const ashG = 94 + p * 8 + alt * 22;
        const ashB = 78 - p * 8 + alt * 18;
        // Verdant living biosphere tone
        const bioR = 34 + moist * 18 + alt * 26;
        const bioG = 98 + moist * 42 + alt * 10;
        const bioB = 48 + (1 - moist) * 16;

        r = Math.round(ashR + (bioR - ashR) * greenFactor);
        g = Math.round(ashG + (bioG - ashG) * greenFactor);
        b = Math.round(ashB + (bioB - ashB) * greenFactor);

        // Mountain snow peaks
        if (alt > 0.72) {
          const snow = clamp((alt - 0.72) / 0.22, 0, 1);
          r = Math.round(r + (226 - r) * snow);
          g = Math.round(g + (234 - g) * snow);
          b = Math.round(b + (242 - b) * snow);
        }
        bump = Math.round(132 + alt * 112);
        rough = 212;

        // Tiny amber ashfall fissures at low reclamation (<45%)
        if (p < 0.48 && detail > 0.76 && alt > 0.15 && alt < 0.55) {
          const scar = clamp((0.48 - p) * 2.1, 0, 1);
          er = Math.round(255 * scar * 0.62);
          eg = Math.round(108 * scar * 0.52);
          eb = Math.round(32 * scar * 0.3);
        }
        // Subtle coastal metropolis light clusters (organic coastal noise!)
        if (alt < 0.18 && elev > seaLevel + 0.004 && detail > 0.68 && absLat < 0.72) {
          const city = clamp((detail - 0.68) * 6.0, 0, 1) * (0.35 + p * 0.85);
          er = Math.max(er, Math.round(255 * city));
          eg = Math.max(eg, Math.round(218 * city));
          eb = Math.max(eb, Math.round(145 * city));
        }
      }

      imgM.data[idx] = r; imgM.data[idx + 1] = g; imgM.data[idx + 2] = b; imgM.data[idx + 3] = 255;
      imgB.data[idx] = bump; imgB.data[idx + 1] = bump; imgB.data[idx + 2] = bump; imgB.data[idx + 3] = 255;
      imgR.data[idx] = rough; imgR.data[idx + 1] = rough; imgR.data[idx + 2] = rough; imgR.data[idx + 3] = 255;
      imgE.data[idx] = er; imgE.data[idx + 1] = eg; imgE.data[idx + 2] = eb; imgE.data[idx + 3] = 255;

      // Swirling wispy trade-wind cloud fBM layer
      const cw = fbm3(sx * 2.4 + warpZ * 0.7, sy * 4.2, sz * 2.4 - warpX * 0.7, 4);
      const cAlpha = clamp((cw - 0.52) * 3.8, 0, 1) * (0.62 + 0.25 * (1 - absLat * 0.3));
      const cTint = p < 0.25 ? 210 : 246;
      imgC.data[idx] = cTint;
      imgC.data[idx + 1] = Math.min(255, cTint + (p < 0.25 ? -6 : 4));
      imgC.data[idx + 2] = Math.min(255, cTint + (p < 0.25 ? -14 : 9));
      imgC.data[idx + 3] = Math.round(cAlpha * 230);
    }
  }

  gM.putImageData(imgM, 0, 0);
  gB.putImageData(imgB, 0, 0);
  gR.putImageData(imgR, 0, 0);
  gE.putImageData(imgE, 0, 0);
  gC.putImageData(imgC, 0, 0);

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  const emissiveMap = new THREE.CanvasTexture(cEmis);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  const cloudMap = new THREE.CanvasTexture(cCloud);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap, roughnessMap, emissiveMap, cloudMap };
}

function makeStationBandTexture(accentHex = '#6ef2ff') {
  const c = makeCanvas(256, 64);
  if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = '#253854';
  g.fillRect(0, 0, 256, 64);
  // Staggered hull plating
  g.strokeStyle = 'rgba(10, 18, 32, 0.72)';
  g.lineWidth = 2;
  for (let x = 0; x < 256; x += 32) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke();
  }
  for (let y = 0; y < 64; y += 16) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
  }
  // Crisp deck viewport rows
  for (let x = 6; x < 256; x += 12) {
    if ((x / 12) % 3 !== 0) {
      g.fillStyle = (x / 12) % 5 === 0 ? '#ffe59c' : accentHex;
      g.fillRect(x, 22, 6, 4);
      g.fillRect(x + 2, 38, 5, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBiomePlanetTextures(kind, seed) {
  const W = 256;
  const H = 128;
  const cMap = makeCanvas(W, H);
  if (!cMap) return null;
  const cEmis = makeCanvas(W, H);
  const gM = cMap.getContext('2d');
  const gE = cEmis.getContext('2d');
  const rng = makeRng(seed);

  gE.fillStyle = '#000000';
  gE.fillRect(0, 0, W, H);

  if (kind === 'chimera') {
    gM.fillStyle = '#240b2e';
    gM.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) {
      gM.fillStyle = i % 2 === 0 ? '#3a1040' : '#180720';
      gM.fillRect(0, i * 7, W, 6);
    }
    for (let i = 0; i < 24; i++) {
      const x = rng() * W, y = rng() * H;
      gM.fillStyle = '#5c144a';
      gM.beginPath(); gM.ellipse(x, y, 12 + rng() * 26, 6 + rng() * 14, rng(), 0, Math.PI * 2); gM.fill();
      gE.strokeStyle = i % 3 === 0 ? 'rgba(255,70,150,0.85)' : 'rgba(186,62,255,0.65)';
      gE.lineWidth = 1.6;
      gE.beginPath();
      gE.moveTo(x - 16, y);
      gE.quadraticCurveTo(x, y + (rng() - 0.5) * 18, x + 18, y);
      gE.stroke();
    }
  } else if (kind === 'gas') {
    const hues = ['#1d3b68', '#2a568e', '#3c76b0', '#203f66', '#4a628e'];
    for (let y = 0; y < H; y += 6) {
      gM.fillStyle = hues[Math.floor(rng() * hues.length)];
      gM.fillRect(0, y, W, 7);
      if (rng() > 0.55) {
        gM.fillStyle = 'rgba(180,220,255,0.18)';
        gM.fillRect(0, y + 1, W, 2);
      }
    }
    gM.fillStyle = 'rgba(245, 198, 122, 0.35)';
    gM.beginPath(); gM.ellipse(128, 72, 24, 9, 0.1, 0, Math.PI * 2); gM.fill();
  } else if (kind === 'syndicate') {
    gM.fillStyle = '#3c261c';
    gM.fillRect(0, 0, W, H);
    for (let i = 0; i < 20; i++) {
      gM.fillStyle = i % 2 === 0 ? '#5c3c24' : '#2a1c18';
      gM.beginPath(); gM.ellipse(rng() * W, rng() * H, 16 + rng() * 30, 8 + rng() * 14, rng(), 0, Math.PI * 2); gM.fill();
    }
    for (let i = 0; i < 32; i++) {
      gE.fillStyle = i % 2 === 0 ? 'rgba(255,192,76,0.9)' : 'rgba(255,130,52,0.7)';
      gE.fillRect(rng() * W, rng() * H, 3, 2);
    }
  } else {
    // Eden colony / blue-emerald world
    gM.fillStyle = '#184274';
    gM.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) {
      gM.fillStyle = i % 2 === 0 ? '#2f8274' : '#4fa07e';
      gM.beginPath(); gM.ellipse(rng() * W, 16 + rng() * (H - 32), 16 + rng() * 28, 9 + rng() * 16, rng(), 0, Math.PI * 2); gM.fill();
    }
    for (let i = 0; i < 28; i++) {
      gE.fillStyle = i % 3 === 0 ? 'rgba(110,242,255,0.88)' : 'rgba(255,228,150,0.8)';
      gE.fillRect(rng() * W, 18 + rng() * (H - 36), 2.5, 2.5);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(cEmis);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function makeShipyardRing(level, colorHex) {
  const g = new THREE.Group();
  const count = clamp(level || 0, 0, 3);
  for (let i = 0; i < count; i++) {
    const r = 9.0 + i * 1.45;
    const mat = new THREE.MeshBasicMaterial({
      color: i === 2 ? 0xf5cc6c : colorHex,
      transparent: true,
      opacity: 0.34 + i * 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const arc = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.34, 40, 1, i * 1.1, Math.PI * 1.55), mat);
    arc.rotation.x = Math.PI / 2 + (i - 1) * 0.14;
    g.add(arc);
    // Sleek sculpted metallic drydock gantry node along ring (replaces flat unlit pale box)
    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.18, 0.32),
      new THREE.MeshStandardMaterial({ color: i === 2 ? 0x6c5830 : 0x2c4260, metalness: 0.82, roughness: 0.28 }),
    );
    dock.position.set(Math.cos(i * 1.8) * (r + 0.17), 0, Math.sin(i * 1.8) * (r + 0.17));
    dock.rotation.y = -i * 1.8;
    const navPip = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: i === 2 ? 0xffe49c : 0x7ef2ff }),
    );
    navPip.position.set(0, 0.14, 0);
    dock.add(navPip);
    arc.add(dock);
  }
  return g;
}

// === Main StarMap3D Class ===

export class StarMap3D {
  constructor(canvas3d, overlayCanvas2d, callbacks = {}) {
    this.canvas3d = canvas3d;
    this.overlay = overlayCanvas2d;
    this.ctx = overlayCanvas2d ? overlayCanvas2d.getContext('2d') : null;
    this.cb = callbacks || {};

    this.state = null;
    this.selectedSectorId = null;
    this.selectedFleetId = null;
    this.drawerOpen = false;
    this.hoveredSectorId = null;
    this.hoveredFleetId = null;

    this.mode = 'overview'; // 'overview' | 'orbit'
    this.focusId = null;
    this.width = 1280;
    this.height = 800;

    // Camera state (smoothly damped toward targets)
    this.camTarget = new THREE.Vector3(0, 0, 8);
    this.camGoalTarget = new THREE.Vector3(0, 0, 8);
    this.camYaw = 0.0;
    this.camGoalYaw = 0.0;
    this.camPitch = 0.92;
    this.camGoalPitch = 0.92;
    this.camDist = 330;
    this.camGoalDist = 330;
    this.overviewDist = 330;
    this.orbitBaseDist = 42;
    this.camDrawerShift = 0;
    this.camGoalDrawerShift = 0;

    this.running = false;
    this.rafId = null;
    this.lastNow = 0;
    this.elapsed = 0;
    this._fleetBadges2D = [];
    this._sectorLabels2D = [];

    this._tmpV = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._tmpNdc = new THREE.Vector2();

    this._webglActive = false;
    if (this.canvas3d && isWebGLAvailable()) {
      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas: this.canvas3d,
          antialias: true,
          powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.24;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.envMap = getStudioEnv(this.renderer);
        this._webglActive = true;
      } catch {
        this._webglActive = false;
      }
    }

    if (this._webglActive) {
      this._initScene();
    }

    this._bindInput();
    if (typeof ResizeObserver !== 'undefined' && this.overlay?.parentElement) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.overlay.parentElement);
    }
    this.resize();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03060f);
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.8, 3500);
    this.raycaster = new THREE.Raycaster();

    // Rich 4-light galactic rig so 3D planets & miniature warships gleamed sharply
    this.scene.add(new THREE.HemisphereLight(0x9bd6ff, 0x1e1033, 1.15));
    const sunKey = new THREE.DirectionalLight(0xfff1d8, 2.35);
    sunKey.position.set(-420, 320, 260);
    this.scene.add(sunKey);
    const edenRim = new THREE.DirectionalLight(0x52c4ff, 1.25);
    edenRim.position.set(-340, 120, -280);
    this.scene.add(edenRim);
    const chimRim = new THREE.DirectionalLight(0xff4c92, 0.95);
    chimRim.position.set(420, 140, -160);
    this.scene.add(chimRim);

    // 360° Nebula Skybox Dome + Twinkling Stars + Subtle Galactic Coordinate Plane
    this.skyMat = makeGalaxySkyboxMaterial();
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(2200, 36, 24), this.skyMat));

    const starCount = 2200;
    const sPos = new Float32Array(starCount * 3);
    const sCol = new Float32Array(starCount * 3);
    const sSize = new Float32Array(starCount);
    const sPhase = new Float32Array(starCount);
    const starRng = makeRng(99123);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xa6dcff),
      new THREE.Color(0xffe1ad),
      new THREE.Color(0xdbb8ff),
      new THREE.Color(0xffb8d4),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 650 + starRng() * 1250;
      const th = starRng() * Math.PI * 2;
      const ph = Math.acos(2 * starRng() - 1);
      sPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      sPos[i * 3 + 1] = r * Math.cos(ph);
      sPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const c = palette[i % palette.length];
      const b = 0.55 + starRng() * 0.45;
      sCol[i * 3] = c.r * b;
      sCol[i * 3 + 1] = c.g * b;
      sCol[i * 3 + 2] = c.b * b;
      sSize[i] = 1.6 + starRng() * 4.2;
      sPhase[i] = starRng() * Math.PI * 2;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3));
    sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    sGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
    this.starMat = makeStarPointsMaterial();
    this.scene.add(new THREE.Points(sGeo, this.starMat));

    // Faint galactic polar reference rings underneath the star graph
    const planeGroup = new THREE.Group();
    planeGroup.position.y = -24;
    for (const [r, op] of [[75, 0.08], [140, 0.06], [210, 0.05]]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r, r + 0.55, 84),
        new THREE.MeshBasicMaterial({ color: 0x52a8ff, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      planeGroup.add(ring);
    }
    this.scene.add(planeGroup);

    // Build all 18 celestial sectors
    this.sectorNodes = new Map();
    this.hitMeshes = [];
    this.earthTexKey = -1;
    this.sectorsGroup = new THREE.Group();
    this.scene.add(this.sectorsGroup);
    for (const sec of SECTORS) {
      const entry = this._buildSectorNode(sec);
      this.sectorNodes.set(sec.id, entry);
      this.sectorsGroup.add(entry.group);
      this.hitMeshes.push(entry.hitMesh);
    }

    // Build all 27 curved glowing warp lanes + animated pulse beads
    this.laneEntries = [];
    this.lanesGroup = new THREE.Group();
    this.scene.add(this.lanesGroup);
    for (const [aId, bId] of WARP_LANES) {
      const na = this.sectorNodes.get(aId);
      const nb = this.sectorNodes.get(bId);
      if (!na || !nb) continue;
      const p0 = na.pos.clone();
      const p2 = nb.pos.clone();
      const mid = p0.clone().lerp(p2, 0.5);
      const dist = p0.distanceTo(p2);
      mid.y += clamp(dist * 0.10, 4, 14);
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
      const pts = curve.getPoints(28);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0x3b78b8, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(geo, mat);
      this.lanesGroup.add(line);

      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x62f5a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      this.lanesGroup.add(bead);
      this.laneEntries.push({ aId, bId, curve, line, mat, bead, phase: Math.random() });
    }

    // Fleet orbiting diorama container
    this.fleetsGroup = new THREE.Group();
    this.scene.add(this.fleetsGroup);
    this.fleetVisuals = new Map(); // fleetId -> { group, sectorId, shipModels, orbitRing, orbitMat, ... }
    this.shipCache = new Map();    // divId -> { holder, model, typeId }
  }

  _buildSectorNode(sec) {
    const group = new THREE.Group();
    const pos = sectorToWorld(sec);
    group.position.copy(pos);
    const seed = hashSeed(sec.id);
    const rng = makeRng(seed);
    const animators = [];
    let radius = 5.4;
    let atmoMat = null;
    let earthRef = null;

    if (sec.id === 'planet_earth') {
      radius = 7.8;
      const tex = makeEarthTextures(15);
      const bodyOpts = {
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.9,
        roughness: tex?.roughnessMap ? 0.92 : 0.62,
        metalness: 0.12,
        envMap: this.envMap,
        envMapIntensity: 0.65,
      };
      if (tex) {
        bodyOpts.map = tex.map;
        bodyOpts.bumpMap = tex.bumpMap;
        bodyOpts.bumpScale = 0.22;
        bodyOpts.roughnessMap = tex.roughnessMap;
        bodyOpts.emissiveMap = tex.emissiveMap;
      }
      const bodyMat = new THREE.MeshStandardMaterial(bodyOpts);
      const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 36), bodyMat);
      group.add(earthMesh);

      const cloudOpts = { transparent: true, opacity: 0.78, depthWrite: false };
      if (tex?.cloudMap) cloudOpts.map = tex.cloudMap;
      const cloudMat = new THREE.MeshBasicMaterial(cloudOpts);
      const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.028, 40, 28), cloudMat);
      group.add(cloudMesh);

      atmoMat = makeAtmosphereMaterial(0x52c4ff, 1.12);
      const atmo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.24, 40, 30), atmoMat);
      group.add(atmo);

      // Refined Orbital Elevator spire: slim carbon-ribbon cables + lattice collars + ring counterweight + solar arrays
      const elevGroup = new THREE.Group();
      elevGroup.rotation.z = 0.24;
      const cableH = radius * 0.96;
      const cableMat = new THREE.MeshBasicMaterial({ color: 0xb0f2ff, transparent: true, opacity: 0.78 });
      for (const xo of [-0.08, 0.08]) {
        const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, cableH, 5), cableMat);
        strand.position.set(xo, radius + cableH * 0.48, 0);
        elevGroup.add(strand);
      }
      for (let i = 1; i <= 4; i++) {
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(0.18 + (i === 4 ? 0.14 : 0), 0.028, 6, 12),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf5cc6c : 0x7ef2ff }),
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = radius + (i / 5) * cableH;
        elevGroup.add(collar);
      }
      const anchorY = radius + cableH * 0.96;
      const anchorStation = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.12, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf5cc6c, metalness: 0.88, roughness: 0.2, emissive: 0x5c3e08, emissiveIntensity: 0.35 }),
      );
      anchorStation.position.y = anchorY;
      anchorStation.rotation.x = Math.PI / 2;
      elevGroup.add(anchorStation);
      const anchorHub = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xe6eefc, metalness: 0.75, roughness: 0.22, emissive: 0x4ca8ff, emissiveIntensity: 0.5 }),
      );
      anchorHub.position.y = anchorY;
      elevGroup.add(anchorHub);
      for (const s of [-1, 1]) {
        const solar = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.04, 0.34),
          new THREE.MeshBasicMaterial({ color: 0x52c4ff, transparent: true, opacity: 0.82 }),
        );
        solar.position.set(s * 1.45, anchorY, 0);
        elevGroup.add(solar);
      }
      const pods = [];
      for (let i = 0; i < 3; i++) {
        const pod = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshBasicMaterial({ color: 0xffe49c }),
        );
        elevGroup.add(pod);
        pods.push(pod);
      }
      group.add(elevGroup);

      // Orbiting Moon
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0xb2c0d4, roughness: 0.88, metalness: 0.08 }),
      );
      group.add(moon);

      earthRef = { earthMesh, bodyMat, cloudMesh, cloudMat, elevGroup, pods, atmoMat };
      animators.push((dt, t) => {
        earthMesh.rotation.y += dt * 0.14;
        cloudMesh.rotation.y += dt * 0.19;
        moon.position.set(Math.cos(t * 0.28) * 14.2, Math.sin(t * 0.28) * 1.9, Math.sin(t * 0.28) * 14.2);
        moon.rotation.y += dt * 0.2;
        pods.forEach((p, idx) => {
          const u = (t * 0.32 + idx / pods.length) % 1;
          p.position.y = radius + 0.15 + u * (cableH * 0.90);
        });
      });
    } else if (sec.id === 'titan_gate_fortress') {
      radius = 7.0;
      const metal = new THREE.MeshStandardMaterial({ color: 0x5c6d84, metalness: 0.78, roughness: 0.28, envMap: this.envMap });
      const gold = new THREE.MeshStandardMaterial({ color: 0xf5cc6c, metalness: 0.88, roughness: 0.22, emissive: 0x5c3e08, emissiveIntensity: 0.28, envMap: this.envMap });
      const coreGlow = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 30, 24), metal);
      group.add(sphere);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.24, 0.56, 10, 42), gold);
      r1.rotation.x = Math.PI / 2;
      group.add(r1);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.42, 0.28, 8, 42), coreGlow);
      r2.rotation.x = Math.PI / 2 + 0.12;
      group.add(r2);
      // Polar spires + Thor-Hammer aperture
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.65, radius * 2.9, 8), metal);
      group.add(sp);
      const ap = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.38, 10, 22), new THREE.MeshBasicMaterial({ color: 0xff7733 }));
      ap.position.set(radius * 0.94, 0, 0);
      ap.rotation.y = Math.PI / 2;
      group.add(ap);
      // Translucent hex-grid shield dome!
      const hexMat = makeAegisHexMaterial(0xff9452, 0xf5cc6c);
      const hexDome = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 1.56, 2), hexMat);
      group.add(hexDome);
      animators.push((dt, t) => {
        r1.rotation.z = t * 0.28;
        r2.rotation.z = -t * 0.44;
        hexMat.uniforms.uTime.value = t;
      });
    } else if (['eden_prime', 'willowfall_orbital', 'new_arcadia'].includes(sec.id)) {
      radius = sec.isCapital ? 7.4 : 6.0;
      const tex = makeBiomePlanetTextures('eden', seed);
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.86, 28, 22),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex?.map, emissive: 0xffffff, emissiveMap: tex?.emissiveMap, emissiveIntensity: 0.72, roughness: 0.56, metalness: 0.15, envMap: this.envMap }),
      );
      group.add(planet);
      const atmoColor = sec.id === 'willowfall_orbital' ? 0x62f5a8 : (sec.id === 'new_arcadia' ? 0xff72b8 : 0x52d6ff);
      atmoMat = makeAtmosphereMaterial(atmoColor, 0.74);
      group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.02, 24, 18), atmoMat));

      // Iconic O'Neill Colony Cylinder orbiting the world!
      const colColor = sec.id === 'willowfall_orbital' ? 0x62f5a8 : 0xf5cc6c;
      const cylGroup = new THREE.Group();
      const cylBody = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.15, 5.2, 16),
        new THREE.MeshStandardMaterial({ color: 0xe6eefc, metalness: 0.55, roughness: 0.28, envMap: this.envMap }),
      );
      cylBody.rotation.z = Math.PI / 2;
      cylGroup.add(cylBody);
      for (const s of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.18, 8, 22), new THREE.MeshBasicMaterial({ color: colColor }));
        ring.position.x = s * 2.1;
        ring.rotation.y = Math.PI / 2;
        cylGroup.add(ring);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.85), new THREE.MeshBasicMaterial({ color: 0x52c4ff }));
        wing.position.set(s * 2.8, 0, 0);
        wing.rotation.x = Math.PI / 4;
        cylGroup.add(wing);
      }
      group.add(cylGroup);
      animators.push((dt, t) => {
        planet.rotation.y += dt * 0.16;
        const a = t * 0.42 + (seed % 7);
        cylGroup.position.set(Math.cos(a) * (radius + 3.4), Math.sin(t * 0.8) * 1.2, Math.sin(a) * (radius + 3.4));
        cylGroup.rotation.y = -a;
        cylGroup.rotation.x += dt * 0.55;
      });
    } else if (['ceres_belt_mine', 'freeport_7', 'iron_graveyard', 'dust_nebula', 'shadow_rift', 'red_horizon'].includes(sec.id)) {
      radius = sec.isCapital ? 6.2 : 5.0;
      const isFreeport = sec.id === 'freeport_7';
      const coreTex = makeBiomePlanetTextures('syndicate', seed);
      const hub = new THREE.Mesh(
        new THREE.SphereGeometry(radius * (isFreeport ? 0.56 : 0.46), 18, 14),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: coreTex?.map, emissive: 0xffffff, emissiveMap: coreTex?.emissiveMap, emissiveIntensity: 0.9, metalness: 0.45, roughness: 0.55 }),
      );
      group.add(hub);

      // Opulent docking ring station
      const ringCount = isFreeport ? 3 : 1;
      const rings = [];
      for (let i = 0; i < ringCount; i++) {
        const rm = new THREE.Mesh(
          new THREE.TorusGeometry(radius * (0.85 + i * 0.34), isFreeport ? 0.32 : 0.24, 8, 28),
          new THREE.MeshStandardMaterial({ color: i === 1 ? 0x6e2432 : 0xf5b84c, metalness: 0.8, roughness: 0.25, emissive: 0x663e08, emissiveIntensity: 0.35 }),
        );
        rm.rotation.x = Math.PI / 2 + (i - 1) * 0.2;
        group.add(rm);
        rings.push(rm);
      }

      // Clustered rocky asteroids / salvage hulks!
      const astMat = new THREE.MeshStandardMaterial({ color: sec.id === 'iron_graveyard' ? 0x5c6270 : 0x6e6058, roughness: 0.86, metalness: sec.id === 'iron_graveyard' ? 0.48 : 0.14, flatShading: true });
      const astGeo = new THREE.DodecahedronGeometry(1, 0);
      const belt = new THREE.Group();
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(astGeo, astMat);
        const a = (i / 14) * Math.PI * 2 + rng() * 0.3;
        const dist = radius * (1.25 + rng() * 0.65);
        m.position.set(Math.cos(a) * dist, (rng() - 0.5) * 2.2, Math.sin(a) * dist);
        const s = 0.52 + rng() * 0.72;
        m.scale.set(s, s * 0.75, s * (0.8 + rng() * 0.5));
        m.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        belt.add(m);
      }
      group.add(belt);

      if (sec.id === 'dust_nebula' || sec.id === 'shadow_rift') {
        const hazeColor = sec.id === 'dust_nebula' ? 0xf5a642 : 0x8a52ff;
        const haze = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 2.1, 16, 12),
          new THREE.MeshBasicMaterial({ color: hazeColor, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }),
        );
        group.add(haze);
      }
      animators.push((dt, t) => {
        belt.rotation.y += dt * 0.22;
        hub.rotation.y -= dt * 0.18;
        rings.forEach((r, idx) => { r.rotation.z = t * (idx % 2 === 0 ? 0.26 : -0.34); });
      });
    } else if (['lancer_station', 'vesper_watch'].includes(sec.id)) {
      radius = 5.4;
      const bandTex = makeStationBandTexture(sec.id === 'lancer_station' ? '#6ee8ff' : '#ffd078');
      const hullMat = new THREE.MeshStandardMaterial({
        color: bandTex ? 0xffffff : 0x3b5882,
        map: bandTex || undefined,
        metalness: 0.72,
        roughness: 0.30,
        envMap: this.envMap,
      });
      const alloyMat = new THREE.MeshStandardMaterial({ color: 0xdbe6f8, metalness: 0.74, roughness: 0.26, envMap: this.envMap });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5cc6c, metalness: 0.86, roughness: 0.22, emissive: 0x5c3e08, emissiveIntensity: 0.25, envMap: this.envMap });
      const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x62e8ff });

      // Smooth multi-tier metallic orbital citadel core (no chunky octahedron facets!)
      const core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.56, 36, 26), alloyMat);
      core.scale.set(1, 0.78, 1);
      group.add(core);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.64, radius * 0.68, radius * 0.42, 32), hullMat);
      group.add(drum);
      const lowerDrum = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.32, radius * 0.34, 28), alloyMat);
      lowerDrum.position.y = -radius * 0.36;
      group.add(lowerDrum);
      // Tall command communications spire + beacon tip
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.26, radius * 1.45, 10), alloyMat);
      mast.position.y = radius * 0.75;
      group.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), cyanGlow);
      beacon.position.y = radius * 1.5;
      group.add(beacon);

      // Counter-rotating outer docking torus ring + glowing rail + 6 radial truss spokes
      const ringGroup = new THREE.Group();
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.06, 0.38, 12, 48), hullMat);
      outerRing.rotation.x = Math.PI / 2;
      ringGroup.add(outerRing);
      const trimRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.18, 0.10, 8, 48), goldMat);
      trimRing.rotation.x = Math.PI / 2;
      ringGroup.add(trimRing);
      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.06, 0.09, 8, 48), cyanGlow);
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = 0.24;
      ringGroup.add(glowRing);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.05, 0.22, 0.34), alloyMat);
        spoke.position.set(Math.cos(a) * radius * 0.52, 0, Math.sin(a) * radius * 0.52);
        spoke.rotation.y = -a;
        ringGroup.add(spoke);
        const dockPod = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.72), alloyMat);
        dockPod.position.set(Math.cos(a) * radius * 1.16, 0, Math.sin(a) * radius * 1.16);
        dockPod.rotation.y = -a;
        ringGroup.add(dockPod);
        const portGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.44), cyanGlow);
        portGlow.position.set(Math.cos(a) * radius * 1.24, 0, Math.sin(a) * radius * 1.24);
        portGlow.rotation.y = -a;
        ringGroup.add(portGlow);
      }
      group.add(ringGroup);

      // Subtle upper radar ring
      const upperRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.74, 0.16, 10, 36), goldMat);
      upperRing.rotation.x = Math.PI / 2;
      upperRing.position.y = radius * 0.34;
      group.add(upperRing);

      atmoMat = makeAtmosphereMaterial(0x52d6ff, 0.45);
      group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.12, 24, 18), atmoMat));
      animators.push((dt, t) => {
        drum.rotation.y += dt * 0.08;
        ringGroup.rotation.y = t * 0.18;
        upperRing.rotation.z = -t * 0.36;
      });
    } else if (['vespera_citadel', 'brood_nursery', 'scarlet_march', 'ash_veil', 'arcadia_approach'].includes(sec.id)) {
      radius = sec.isCapital ? 7.6 : 5.8;
      const tex = makeBiomePlanetTextures('chimera', seed);
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 30, 22),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex?.map, emissive: 0xffffff, emissiveMap: tex?.emissiveMap, emissiveIntensity: 0.95, roughness: 0.46, metalness: 0.28 }),
      );
      group.add(planet);
      atmoMat = makeAtmosphereMaterial(0xff4292, 0.85);
      group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.16, 26, 20), atmoMat));

      // Bio-mechanical spore ring & sweeping chitin spires
      const sporeRing = new THREE.Mesh(
        new THREE.RingGeometry(radius * 1.32, radius * 1.62, 36),
        new THREE.MeshBasicMaterial({ color: 0xff4896, transparent: true, opacity: 0.24, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      sporeRing.rotation.x = Math.PI * 0.42;
      sporeRing.rotation.y = 0.2;
      group.add(sporeRing);
      const spires = new THREE.Group();
      const spMat = new THREE.MeshStandardMaterial({ color: 0x2a0c30, metalness: 0.65, roughness: 0.26, emissive: 0x5c0c36, emissiveIntensity: 0.45 });
      for (let i = 0; i < (sec.isCapital ? 6 : 3); i++) {
        const a = (i / (sec.isCapital ? 6 : 3)) * Math.PI * 2;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.62, 4.2, 5), spMat);
        cone.position.set(Math.cos(a) * (radius + 1.8), (i % 2 === 0 ? 1 : -1) * 1.6, Math.sin(a) * (radius + 1.8));
        cone.rotation.z = -Math.cos(a) * 0.8;
        cone.rotation.x = Math.sin(a) * 0.8;
        spires.add(cone);
      }
      group.add(spires);
      animators.push((dt, t) => {
        planet.rotation.y += dt * 0.14;
        spires.rotation.y -= dt * 0.22;
        sporeRing.rotation.z = t * 0.12;
      });
    } else {
      radius = 5.6;
      const tex = makeBiomePlanetTextures('gas', seed);
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 28, 22),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex?.map, roughness: 0.68, metalness: 0.08 }),
      );
      group.add(planet);
      atmoMat = makeAtmosphereMaterial(0x5ca8ff, 0.72);
      group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.14, 24, 18), atmoMat));
      animators.push((dt) => { planet.rotation.y += dt * 0.12; });
    }

    // Subtle glowing selection / jump-target ring beneath world
    const selectRing = new THREE.Mesh(
      new THREE.RingGeometry(radius + 2.8, radius + 3.65, 48),
      new THREE.MeshBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    selectRing.rotation.x = -Math.PI / 2;
    group.add(selectRing);

    // Orbital Shipyard drydock rings (updated dynamically from state)
    const shipyardGroup = new THREE.Group();
    group.add(shipyardGroup);

    // Generous invisible raycast hit sphere so clicking planets at any zoom feels effortless
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(9.5, radius * 1.48), 12, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.userData.sectorId = sec.id;
    group.add(hitMesh);

    return {
      id: sec.id,
      sec,
      pos,
      radius,
      group,
      hitMesh,
      selectRing,
      shipyardGroup,
      shipyardLevel: -1,
      atmoMat,
      earthRef,
      animators,
    };
  }

  _syncEarthTexture(progress) {
    const bucket = Math.round(clamp(progress, 0, 100) / 5) * 5;
    if (bucket === this.earthTexKey) return;
    this.earthTexKey = bucket;
    const node = this.sectorNodes.get('planet_earth');
    if (!node?.earthRef) return;
    const tex = makeEarthTextures(bucket);
    if (!tex) return;
    const er = node.earthRef;
    er.bodyMat.map?.dispose();
    er.bodyMat.bumpMap?.dispose();
    er.bodyMat.roughnessMap?.dispose();
    er.bodyMat.emissiveMap?.dispose();
    er.cloudMat.map?.dispose();
    er.bodyMat.map = tex.map;
    er.bodyMat.bumpMap = tex.bumpMap;
    er.bodyMat.roughnessMap = tex.roughnessMap;
    er.bodyMat.emissiveMap = tex.emissiveMap;
    er.bodyMat.needsUpdate = true;
    er.cloudMat.map = tex.cloudMap;
    er.cloudMat.needsUpdate = true;
    // Shift atmosphere from hazy amber-blue to vivid Blue Marble sapphire!
    const p = bucket / 100;
    const col = new THREE.Color(0x889ab0).lerp(new THREE.Color(0x3cb8ff), p);
    er.atmoMat.uniforms.uColor.value.copy(col);
    er.atmoMat.uniforms.uStrength.value = 0.78 + p * 0.38;
    er.elevGroup.visible = bucket >= 10;
  }

  // === Public API (Frozen Contract) ===

  isWebGLActive() {
    return this._webglActive;
  }

  getMode() {
    return this.mode;
  }

  getZoom() {
    if (this.mode === 'orbit') {
      return +(this.orbitBaseDist / Math.max(12, this.camGoalDist)).toFixed(2);
    }
    return +(this.overviewDist / Math.max(40, this.camGoalDist)).toFixed(2);
  }

  setState(state, opts = {}) {
    this.state = state || null;
    if ('selectedSectorId' in opts) this.selectedSectorId = opts.selectedSectorId || null;
    if ('selectedFleetId' in opts) this.selectedFleetId = opts.selectedFleetId || null;
    if ('drawerOpen' in opts) this.drawerOpen = Boolean(opts.drawerOpen);

    this.camGoalDrawerShift = (this.drawerOpen && this.mode === 'orbit') ? 0.17 : (this.drawerOpen ? 0.12 : 0);

    if (!this._webglActive || !state) return;

    // Update Earth reclamation texture live
    this._syncEarthTexture(state.earthRebuild?.progress ?? 15);

    // Sync sector shipyard rings & liberated atmosphere tint
    const ally = state.treaties?.syndicate === 'alliance' ? 'syndicate' : null;
    for (const [secId, node] of this.sectorNodes.entries()) {
      const liveSec = state.sectors?.[secId];
      if (!liveSec) continue;
      const syLv = liveSec.shipyardLevel || 0;
      const pal = getFactionColors(liveSec.owner, ally);
      if (node.shipyardLevel !== syLv || node._ownerCache !== liveSec.owner) {
        node.shipyardLevel = syLv;
        node._ownerCache = liveSec.owner;
        while (node.shipyardGroup.children.length > 0) node.shipyardGroup.remove(node.shipyardGroup.children[0]);
        if (syLv > 0) node.shipyardGroup.add(makeShipyardRing(syLv, pal.hex));
        if (node.atmoMat && secId !== 'planet_earth' && secId !== 'willowfall_orbital') {
          node.atmoMat.uniforms.uColor.value.setHex(liveSec.owner === 'chimera' ? 0xff4292 : pal.hex);
        }
      }
    }

    // Sync orbiting 3D warship dioramas around planets
    this._syncOrbitingFleets(state, ally);
  }

  _syncOrbitingFleets(state, allyFaction) {
    const fleetsBySector = new Map();
    for (const f of (state.fleets || [])) {
      if (!f || !f.sectorId || !f.divisions?.length) continue;
      if (!fleetsBySector.has(f.sectorId)) fleetsBySector.set(f.sectorId, []);
      fleetsBySector.get(f.sectorId).push(f);
    }

    const activeFleetIds = new Set();
    const activeDivIds = new Set();

    for (const [secId, list] of fleetsBySector.entries()) {
      const node = this.sectorNodes.get(secId);
      if (!node) continue;
      list.forEach((fleet, idx) => {
        activeFleetIds.add(fleet.id);
        const pal = getFactionColors(fleet.faction, allyFaction);
        const orbitR = node.radius + 4.4 + idx * 2.8;
        const orbitElev = (idx % 2 === 0 ? 1 : -1) * (0.9 + idx * 0.55);
        const orbitSpeed = 0.22 - (idx % 3) * 0.04;
        const baseAngle = (idx / Math.max(1, list.length)) * Math.PI * 2 + (hashSeed(fleet.id) % 100) * 0.02;

        let fv = this.fleetVisuals.get(fleet.id);
        if (!fv) {
          const group = new THREE.Group();
          const orbitMat = new THREE.LineBasicMaterial({
            color: pal.hex,
            transparent: true,
            opacity: 0.22,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const pts = [];
          for (let k = 0; k <= 48; k++) {
            const a = (k / 48) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * orbitR, orbitElev, Math.sin(a) * orbitR));
          }
          const orbitRing = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), orbitMat);
          const shipCluster = new THREE.Group();
          group.add(orbitRing, shipCluster);
          this.fleetsGroup.add(group);
          fv = { group, orbitRing, orbitMat, shipCluster, fleet, sectorId: secId, orbitR, orbitElev, orbitSpeed, baseAngle, pal, angle: baseAngle };
          this.fleetVisuals.set(fleet.id, fv);
        } else if (fv.orbitR !== orbitR || fv.orbitElev !== orbitElev) {
          fv.orbitR = orbitR;
          fv.orbitElev = orbitElev;
          const pts = [];
          for (let k = 0; k <= 48; k++) {
            const a = (k / 48) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * orbitR, orbitElev, Math.sin(a) * orbitR));
          }
          fv.orbitRing.geometry.dispose();
          fv.orbitRing.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        }

        fv.fleet = fleet;
        fv.sectorId = secId;
        fv.pal = pal;
        fv.group.position.copy(node.pos);
        fv.orbitMat.color.setHex(pal.hex);

        // Build up to 6 sculpted miniature 3D ships per fleet!
        const divs = fleet.divisions.slice(0, 6);
        while (fv.shipCluster.children.length > 0) fv.shipCluster.remove(fv.shipCluster.children[0]);

        const formationOffsets = [
          [0, 0, 0],
          [-2.8, 0.4, -2.0],
          [-2.8, -0.3, 2.0],
          [-5.2, 0.6, -3.4],
          [-5.2, -0.4, 3.4],
          [-5.8, 0.2, 0],
        ];
        divs.forEach((d, di) => {
          activeDivIds.add(d.id);
          let sc = this.shipCache.get(d.id);
          if (!sc || sc.typeId !== d.typeId) {
            const model = buildShipModel3D(d.typeId, fleet.faction, this.envMap);
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(1, size.x, size.y, size.z);
            const isFlag = d.typeId.startsWith('flagship_') || d.typeId === 'vespera_flagship';
            const targetLen = isFlag ? 3.8 : (di === 0 ? 3.2 : 2.35);
            model.scale.setScalar(targetLen / maxDim);
            sc = { model, typeId: d.typeId };
            this.shipCache.set(d.id, sc);
          }
          const off = formationOffsets[di] || [0, 0, 0];
          sc.model.position.set(off[0], off[1], off[2]);
          sc.model.rotation.set(0, 0, 0);
          fv.shipCluster.add(sc.model);
        });
      });
    }

    for (const [id, fv] of this.fleetVisuals.entries()) {
      if (!activeFleetIds.has(id)) {
        this.fleetsGroup.remove(fv.group);
        fv.orbitRing.geometry.dispose();
        fv.orbitMat.dispose();
        this.fleetVisuals.delete(id);
      }
    }
    for (const id of this.shipCache.keys()) {
      if (!activeDivIds.has(id)) this.shipCache.delete(id);
    }
  }

  focusSector(sectorId, { orbit = true, instant = false } = {}) {
    const sec = SECTOR_MAP[sectorId];
    if (!sec) return;
    const node = this.sectorNodes?.get(sectorId);
    const target = node ? node.pos : sectorToWorld(sec);
    this.selectedSectorId = sectorId;
    this.focusId = sectorId;
    this.mode = orbit ? 'orbit' : 'overview';
    this.camGoalTarget.copy(target);
    if (orbit) {
      this.orbitBaseDist = Math.max(46, (node?.radius || 6) * 8.1);
      this.camGoalDist = this.orbitBaseDist;
      this.camGoalPitch = 0.44;
      this.camGoalYaw = 0.48;
      this.camGoalDrawerShift = this.drawerOpen ? 0.17 : 0;
    } else {
      this.camGoalDrawerShift = this.drawerOpen ? 0.12 : 0;
    }
    if (instant) this._snapCamera();
  }

  returnToGalaxy({ instant = false } = {}) {
    this.mode = 'overview';
    this.focusId = null;
    this.camGoalTarget.set(0, 0, 8);
    this.camGoalDist = this.overviewDist;
    this.camGoalPitch = 0.92;
    this.camGoalYaw = 0.0;
    this.camGoalDrawerShift = this.drawerOpen ? 0.12 : 0;
    if (instant) this._snapCamera();
  }

  zoomBy(factor) {
    if (!Number.isFinite(factor) || factor <= 0) return this.getZoom();
    if (this.mode === 'orbit') {
      const minD = this.orbitBaseDist / 2.4;
      const maxD = this.orbitBaseDist / 0.48;
      this.camGoalDist = clamp(this.camGoalDist / factor, minD, maxD);
    } else {
      const minD = this.overviewDist / 2.8;
      const maxD = this.overviewDist / 0.55;
      this.camGoalDist = clamp(this.camGoalDist / factor, minD, maxD);
    }
    return this.getZoom();
  }

  rotateBy(deltaYaw) {
    this.camGoalYaw += deltaYaw;
  }

  resetView() {
    if (this.mode === 'orbit' && this.focusId) {
      this.focusSector(this.focusId, { orbit: true, instant: false });
    } else {
      this.returnToGalaxy({ instant: false });
    }
  }

  _snapCamera() {
    this.camTarget.copy(this.camGoalTarget);
    this.camYaw = this.camGoalYaw;
    this.camPitch = this.camGoalPitch;
    this.camDist = this.camGoalDist;
    this.camDrawerShift = this.camGoalDrawerShift;
  }

  getSectorScreenPos(sectorId) {
    const sec = SECTOR_MAP[sectorId];
    if (!sec) return { x: 0, y: 0, visible: false };
    if (!this._webglActive) {
      return this._project2DFallback(sec);
    }
    const node = this.sectorNodes.get(sectorId);
    const p = node ? node.pos : sectorToWorld(sec);
    this._updateCameraMatrix();
    this._tmpV.copy(p).project(this.camera);
    const visible = this._tmpV.z > -1 && this._tmpV.z < 1;
    return {
      x: (this._tmpV.x * 0.5 + 0.5) * this.width,
      y: (-this._tmpV.y * 0.5 + 0.5) * this.height,
      visible,
    };
  }

  resize() {
    const parent = this.overlay?.parentElement;
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const dpr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
    const w = Math.max(320, Math.round(parent?.clientWidth || winW || 1280));
    const h = Math.max(240, Math.round(parent?.clientHeight || winH || 800));
    this.width = w;
    this.height = h;
    // Frame entire 352-unit galaxy comfortably on any viewport aspect
    const aspect = Math.max(0.75, w / Math.max(1, h));
    this.overviewDist = aspect < 1.35 ? 430 : (aspect < 1.65 ? 360 : 330);
    if (this.mode === 'overview' && Math.abs(this.camGoalDist - 330) < 5) {
      this.camGoalDist = this.overviewDist;
    }

    if (this.overlay) {
      this.overlay.width = Math.round(w * dpr);
      this.overlay.height = Math.round(h * dpr);
      this.overlay.style.width = `${w}px`;
      this.overlay.style.height = `${h}px`;
      this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (this._webglActive && this.renderer) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.canvas3d.style.width = `${w}px`;
      this.canvas3d.style.height = `${h}px`;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.starMat) this.starMat.uniforms.uDpr.value = dpr;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
      this.lastNow = now;
      this.elapsed += dt;
      this._renderFrame(dt, this.elapsed);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose() {
    this.stop();
    this._unbindInput?.();
    this._ro?.disconnect();
    if (this.renderer) {
      try { this.renderer.dispose(); } catch {}
    }
  }

  _updateCameraMatrix() {
    if (!this._webglActive) return;
    const cp = Math.cos(this.camPitch);
    const sp = Math.sin(this.camPitch);
    const sy = Math.sin(this.camYaw);
    const cy = Math.cos(this.camYaw);

    // Shift look-at smoothly along camera local right when right drawer is open!
    this._tmpRight.set(cy, 0, -sy);
    const rightShift = this.camDist * this.camDrawerShift;
    const lookX = this.camTarget.x + this._tmpRight.x * rightShift;
    const lookY = this.camTarget.y;
    const lookZ = this.camTarget.z + this._tmpRight.z * rightShift;

    this.camera.position.set(
      lookX + sy * cp * this.camDist,
      lookY + sp * this.camDist,
      lookZ + cy * cp * this.camDist,
    );
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld(true);
  }

  _renderFrame(dt, t) {
    // Smooth camera damping
    const k = Math.min(1, dt * 6.5);
    this.camTarget.lerp(this.camGoalTarget, k);
    this.camYaw += (this.camGoalYaw - this.camYaw) * k;
    this.camPitch += (this.camGoalPitch - this.camPitch) * k;
    this.camDist += (this.camGoalDist - this.camDist) * k;
    this.camDrawerShift += (this.camGoalDrawerShift - this.camDrawerShift) * Math.min(1, dt * 7.5);

    if (!this._webglActive) {
      this._render2DFallback(t);
      return;
    }

    this._updateCameraMatrix();
    if (this.skyMat) this.skyMat.uniforms.uTime.value = t;
    if (this.starMat) this.starMat.uniforms.uTime.value = t;

    // Identify valid jump target neighbors when an Eden fleet is selected
    const selectedFleet = this.state?.fleets?.find((f) => f.id === this.selectedFleetId);
    const validTargets = new Set();
    if (selectedFleet && selectedFleet.faction === 'eden' && !selectedFleet.movedThisTurn) {
      for (const n of getNeighbors(selectedFleet.sectorId)) validTargets.add(n);
    }

    // Animate planets, rings, moons, shipyard drydocks & selection halos
    for (const [id, node] of this.sectorNodes.entries()) {
      for (const fn of node.animators) fn(dt, t);
      node.shipyardGroup.rotation.y += dt * 0.16;

      const isSel = id === this.selectedSectorId;
      const isHov = id === this.hoveredSectorId;
      const isJump = validTargets.has(id);
      const sm = node.selectRing.material;
      if (isSel) {
        sm.color.setHex(0xf5cc6c);
        sm.opacity = 0.72 + 0.18 * Math.sin(t * 3.8);
      } else if (isJump) {
        sm.color.setHex(0x45e69e);
        sm.opacity = 0.56 + 0.25 * Math.sin(t * 4.6);
      } else if (isHov) {
        sm.color.setHex(0x52d6ff);
        sm.opacity = 0.58;
      } else {
        sm.opacity = 0;
      }
      node.selectRing.scale.setScalar(isSel ? 1.04 + 0.04 * Math.sin(t * 3.5) : 1.0);
    }

    // Animate curved warp lanes & emerald travel beads
    for (const le of this.laneEntries) {
      const touchesSel = le.aId === this.selectedSectorId || le.bId === this.selectedSectorId;
      const isJumpLane = selectedFleet && !selectedFleet.movedThisTurn && (
        (le.aId === selectedFleet.sectorId && validTargets.has(le.bId))
        || (le.bId === selectedFleet.sectorId && validTargets.has(le.aId))
      );
      if (isJumpLane) {
        le.mat.color.setHex(0x45e69e);
        le.mat.opacity = this.mode === 'orbit' ? 0.34 : (0.68 + 0.22 * Math.sin(t * 4.2));
        if (this.mode === 'orbit') {
          le.bead.material.opacity = 0;
        } else {
          const rev = le.bId === selectedFleet.sectorId;
          const u = (t * 0.45 + le.phase) % 1;
          le.curve.getPoint(rev ? 1 - u : u, le.bead.position);
          le.bead.material.opacity = 0.85;
        }
      } else if (touchesSel) {
        le.mat.color.setHex(0x62d8ff);
        le.mat.opacity = 0.58;
        le.bead.material.opacity = 0;
      } else {
        le.mat.color.setHex(0x3a6e9e);
        le.mat.opacity = this.mode === 'orbit' ? 0.14 : 0.28;
        le.bead.material.opacity = 0;
      }
    }

    // Animate live orbiting 3D warship dioramas!
    for (const fv of this.fleetVisuals.values()) {
      fv.angle += fv.orbitSpeed * dt;
      const ax = Math.cos(fv.angle) * fv.orbitR;
      const az = Math.sin(fv.angle) * fv.orbitR;
      fv.shipCluster.position.set(ax, fv.orbitElev, az);
      // Orient nose (+X) strictly along CCW orbit tangent (-sin(a), 0, cos(a)) -> rotY = angle - PI/2
      fv.shipCluster.rotation.y = -fv.angle - Math.PI / 2;
      fv.shipCluster.rotation.x = 0.14;

      const isFleetSel = fv.fleet.id === this.selectedFleetId;
      const inFocused = fv.sectorId === this.focusId;
      fv.orbitMat.opacity = isFleetSel ? 0.85 : (inFocused && this.mode === 'orbit' ? 0.58 : 0.18);

      for (const m of fv.shipCluster.children) {
        m.userData.onUpdate?.(dt, t);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this._renderOverlay2D(t, validTargets);
  }

  _renderOverlay2D(t, validTargets) {
    const g = this.ctx;
    if (!g) return;
    g.clearRect(0, 0, this.width, this.height);
    if (!this.state) return;

    const ally = this.state.treaties?.syndicate === 'alliance' ? 'syndicate' : null;
    const fleetsBySector = new Map();
    for (const f of (this.state.fleets || [])) {
      if (!f || !f.sectorId) continue;
      if (!fleetsBySector.has(f.sectorId)) fleetsBySector.set(f.sectorId, []);
      fleetsBySector.get(f.sectorId).push(f);
    }

    this._sectorLabels2D = [];
    this._fleetBadges2D = [];

    // 1. Sector labels (minimal & uncluttered in overview; quiet context labels in orbit mode)
    const labelItems = [];
    for (const sec of SECTORS) {
      const sp = this.getSectorScreenPos(sec.id);
      if (!sp.visible || sp.x < -80 || sp.x > this.width + 80 || sp.y < -40 || sp.y > this.height + 40) continue;
      const liveSec = this.state.sectors?.[sec.id] || sec;
      const pal = getFactionColors(liveSec.owner, ally);
      const isSel = sec.id === this.selectedSectorId;
      const isHov = sec.id === this.hoveredSectorId;
      const isJump = validTargets.has(sec.id);
      const fleets = fleetsBySector.get(sec.id) || [];
      const isFocused = this.mode === 'orbit' && sec.id === this.focusId;

      if (this.mode === 'orbit' && !isFocused && !isHov && !isJump) continue;
      labelItems.push({ sec, liveSec, pal, sp, isSel, isHov, isJump, fleets, isFocused });
    }

    // Gentle vertical de-confliction for overview labels
    labelItems.sort((a, b) => a.sp.y - b.sp.y);
    const placed = [];
    g.save();
    for (const it of labelItems) {
      const lyOffset = it.isFocused ? 86 : 24;
      let lx = it.sp.x;
      let ly = it.sp.y + lyOffset;
      if (this.mode === 'overview') {
        for (const prev of placed) {
          if (Math.abs(lx - prev.x) < 88 && Math.abs(ly - prev.y) < 18) {
            ly = prev.y + 18;
          }
        }
      }
      placed.push({ x: lx, y: ly });
      this._sectorLabels2D.push({ id: it.sec.id, x: it.sp.x, y: it.sp.y, lx, ly });

      // Crisp minimal faction pip + planet name
      g.font = it.isSel || it.isFocused ? '700 12.5px Inter, system-ui, sans-serif' : '600 11px Inter, system-ui, sans-serif';
      const earthPct = it.sec.id === 'planet_earth' ? ` ${this.state.earthRebuild?.progress ?? 15}%` : '';
      const name = `${it.sec.name}${earthPct}`;
      const tw = g.measureText(name).width;

      // Subtle translucent dark backing for legibility against nebula glow
      g.fillStyle = it.isSel || it.isFocused ? 'rgba(8, 18, 38, 0.84)' : 'rgba(4, 10, 22, 0.56)';
      g.strokeStyle = it.isSel || it.isFocused ? '#f5cc6c' : (it.isJump ? '#45e69e' : 'rgba(255,255,255,0.14)');
      g.lineWidth = it.isSel || it.isFocused ? 1.4 : 0.8;
      g.beginPath();
      g.roundRect(lx - tw / 2 - 12, ly - 9, tw + 24, 18, 9);
      g.fill();
      g.stroke();

      // Tiny faction dot
      g.fillStyle = it.pal.css;
      g.beginPath();
      g.arc(lx - tw / 2 - 4, ly, 3.2, 0, Math.PI * 2);
      g.fill();

      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = it.isSel || it.isFocused ? '#fff5da' : '#e4eefc';
      g.fillText(name, lx - tw / 2 + 4, ly + 0.5);

      // Tiny orbiting fleet-count diamond badge on overview
      if (this.mode === 'overview' && it.fleets.length > 0) {
        const bx = lx + tw / 2 + 16;
        const by = ly;
        const hasEden = it.fleets.some((f) => f.faction === 'eden');
        const hasEnemy = it.fleets.some((f) => f.faction === 'chimera');
        g.save();
        g.translate(bx, by);
        g.rotate(Math.PI / 4);
        g.fillStyle = hasEden && hasEnemy ? '#ffaa44' : (hasEden ? '#52d6ff' : (hasEnemy ? '#ff4c92' : '#f5b84c'));
        g.fillRect(-5.5, -5.5, 11, 11);
        g.restore();
        g.font = '800 9.5px ui-monospace, monospace';
        g.textAlign = 'center';
        g.fillStyle = '#040a18';
        g.fillText(String(it.fleets.length), bx, by + 0.5);
      }
    }

    // 2. Orbit-Mode live clickable callout pills next to orbiting 3D warship squadrons!
    if (this.mode === 'orbit' && this.focusId) {
      const fleetPills = [];
      for (const fv of this.fleetVisuals.values()) {
        if (fv.sectorId !== this.focusId) continue;
        this._tmpV.copy(fv.shipCluster.position).add(fv.group.position);
        this._tmpV.y += 2.6;
        this._tmpV.project(this.camera);
        if (this._tmpV.z <= -1 || this._tmpV.z >= 1) continue;
        const sx = (this._tmpV.x * 0.5 + 0.5) * this.width;
        const sy = (-this._tmpV.y * 0.5 + 0.5) * this.height;
        const fleet = fv.fleet;
        const label = `${fleet.callsign.split(' ').slice(0, 2).join(' ')} · ${fleet.divisions.length} div`;
        g.font = '700 10.5px Inter, system-ui, sans-serif';
        const tw = g.measureText(label).width + 18;
        fleetPills.push({ fleet, pal: fv.pal, anchorX: sx, anchorY: sy, x: sx, y: sy - 20, w: tw, h: 20, label });
      }
      fleetPills.sort((a, b) => a.y - b.y);
      for (let i = 0; i < fleetPills.length; i++) {
        for (let j = i + 1; j < fleetPills.length; j++) {
          const a = fleetPills[i], b = fleetPills[j];
          if (Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 + 6 && Math.abs(b.y - a.y) < 24) {
            b.y = a.y + 24;
          }
        }
      }
      for (const p of fleetPills) {
        const isSel = p.fleet.id === this.selectedFleetId;
        const isHov = p.fleet.id === this.hoveredFleetId;
        g.strokeStyle = p.pal.css;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(p.anchorX, p.anchorY);
        g.lineTo(p.x, p.y + p.h * 0.5);
        g.stroke();

        g.fillStyle = isSel ? 'rgba(14, 34, 68, 0.94)' : 'rgba(6, 14, 30, 0.86)';
        g.strokeStyle = isSel ? '#f5cc6c' : (isHov ? '#ffffff' : p.pal.css);
        g.lineWidth = isSel || isHov ? 1.6 : 1.0;
        g.beginPath();
        g.roundRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 10);
        g.fill();
        g.stroke();

        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#e8f4ff';
        g.fillText(p.label, p.x, p.y + 0.5);

        this._fleetBadges2D.push({ id: p.fleet.id, x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h });
      }
    }
    g.restore();
  }

  // === Graceful 2D Canvas Fallback (when WebGL is unavailable) ===

  _project2DFallback(sec) {
    const isOrbit = this.mode === 'orbit' && this.focusId && SECTOR_MAP[this.focusId];
    const centerSec = isOrbit ? SECTOR_MAP[this.focusId] : { x: MAP_CX, y: MAP_CY };
    const zoom = isOrbit
      ? clamp((this.orbitBaseDist / Math.max(12, this.camDist)) * 2.2, 0.8, 4.0)
      : clamp(this.overviewDist / Math.max(40, this.camDist), 0.55, 2.8);
    const x = this.width * 0.5 + (sec.x - centerSec.x) * zoom * (this.width / 1150) - (this.drawerOpen ? this.width * 0.14 : 0);
    const y = this.height * 0.5 + (sec.y - centerSec.y) * zoom * (this.height / 720);
    return { x, y, visible: true };
  }

  _render2DFallback(t) {
    const g = this.ctx;
    if (!g) return;
    const bg = g.createRadialGradient(this.width * 0.45, this.height * 0.45, 20, this.width * 0.5, this.height * 0.5, this.width * 0.72);
    bg.addColorStop(0, '#0f1f40');
    bg.addColorStop(0.6, '#070e22');
    bg.addColorStop(1, '#03060f');
    g.fillStyle = bg;
    g.fillRect(0, 0, this.width, this.height);

    g.strokeStyle = 'rgba(82, 160, 240, 0.28)';
    g.lineWidth = 1.4;
    for (const [aId, bId] of WARP_LANES) {
      const a = SECTOR_MAP[aId], b = SECTOR_MAP[bId];
      if (!a || !b) continue;
      const pa = this._project2DFallback(a), pb = this._project2DFallback(b);
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
    }

    const ally = this.state?.treaties?.syndicate === 'alliance' ? 'syndicate' : null;
    for (const sec of SECTORS) {
      const p = this._project2DFallback(sec);
      const owner = this.state?.sectors?.[sec.id]?.owner || sec.startOwner;
      const pal = getFactionColors(owner, ally);
      const r = sec.id === 'planet_earth' || sec.isCapital ? 10 : 7;
      g.fillStyle = pal.css;
      g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
      if (sec.id === this.selectedSectorId) {
        g.strokeStyle = '#f5cc6c'; g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y, r + 5 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2); g.stroke();
      }
      g.font = '600 11px Inter, system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#e8f4ff';
      g.fillText(sec.name, p.x, p.y + r + 14);
    }
  }

  // === Unified Pointer / Wheel / Touch Controls on overlayCanvas2d ===

  _hitTestSector(clientX, clientY) {
    const rect = this.overlay.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    // 1. Check orbiting fleet callout pills first in orbit mode
    if (this.mode === 'orbit') {
      for (const b of this._fleetBadges2D) {
        if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
          return { kind: 'fleet', id: b.id };
        }
      }
    }

    // 2. Raycast 3D hit spheres
    if (this._webglActive && this.raycaster && this.camera) {
      this._tmpNdc.set((sx / this.width) * 2 - 1, -(sy / this.height) * 2 + 1);
      this.raycaster.setFromCamera(this._tmpNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0 && hits[0].object?.userData?.sectorId) {
        return { kind: 'sector', id: hits[0].object.userData.sectorId };
      }
    }

    // 3. Generous screen-space fallback against sector label pips
    let best = null, bestD = 32;
    for (const sec of SECTORS) {
      const p = this.getSectorScreenPos(sec.id);
      if (!p.visible) continue;
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = sec.id; }
    }
    return best ? { kind: 'sector', id: best } : null;
  }

  _bindInput() {
    const el = this.overlay;
    if (!el) return;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';

    let dragging = false;
    let dragBtn = 0;
    let shiftDrag = false;
    let downX = 0, downY = 0, lastX = 0, lastY = 0;
    let movedDist = 0;
    let activePointers = new Map();
    let pinchStart = 0;
    let lastTap = { time: 0, id: null };

    const getPinch = () => {
      const pts = [...activePointers.values()];
      return pts.length < 2 ? 0 : Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    };

    const onPointerDown = (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        pinchStart = getPinch();
        dragging = false;
        return;
      }
      dragging = true;
      dragBtn = e.button;
      shiftDrag = e.shiftKey;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      movedDist = 0;
      el.style.cursor = 'grabbing';
      try { el.setPointerCapture(e.pointerId); } catch {}
    };

    const onPointerMove = (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size === 2 && pinchStart > 8) {
        const cur = getPinch();
        if (cur > 8) {
          this.zoomBy(cur / pinchStart);
          pinchStart = cur;
        }
        return;
      }

      if (!dragging) {
        const hit = this._hitTestSector(e.clientX, e.clientY);
        this.hoveredSectorId = hit?.kind === 'sector' ? hit.id : null;
        this.hoveredFleetId = hit?.kind === 'fleet' ? hit.id : null;
        el.style.cursor = hit ? 'pointer' : 'grab';
        return;
      }

      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDist += Math.hypot(dx, dy);

      if (this.mode === 'orbit' || dragBtn === 2 || shiftDrag) {
        this.camGoalYaw -= dx * 0.0085;
        this.camGoalPitch = clamp(this.camGoalPitch + dy * 0.007, 0.14, 1.42);
      } else {
        // Pan along camera's ground-projected axes
        const panScale = this.camDist * 0.00145;
        const c = Math.cos(this.camYaw);
        const s = Math.sin(this.camYaw);
        this.camGoalTarget.x = clamp(this.camGoalTarget.x - (dx * c + dy * s) * panScale, -220, 220);
        this.camGoalTarget.z = clamp(this.camGoalTarget.z - (-dx * s + dy * c) * panScale, -160, 160);
      }
    };

    const onPointerUp = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStart = 0;
      if (!dragging) return;
      dragging = false;
      el.style.cursor = 'grab';
      try { el.releasePointerCapture(e.pointerId); } catch {}

      if (movedDist <= 6 && dragBtn === 0) {
        const hit = this._hitTestSector(e.clientX, e.clientY);
        if (hit?.kind === 'fleet') {
          this.cb.onSelectFleet?.(hit.id);
        } else if (hit?.kind === 'sector') {
          const now = performance.now();
          if (lastTap.id === hit.id && now - lastTap.time < 340) {
            this.cb.onExploreSector?.(hit.id);
            lastTap = { time: 0, id: null };
          } else {
            lastTap = { time: now, id: hit.id };
            this.cb.onSelectSector?.(hit.id);
          }
        } else {
          this.cb.onBackgroundClick?.();
        }
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.zoomBy(Math.exp(-e.deltaY * 0.0012));
    };

    const onContext = (e) => e.preventDefault();

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onContext);

    this._unbindInput = () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onContext);
    };
  }
}
