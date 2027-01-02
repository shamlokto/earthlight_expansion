// Earthlight: Galactic Chronicles — Full Three.js WebGL2 3D Tactical Space Fleet Renderer
// Dual-canvas architecture:
//   - canvas3d: Three.js WebGL2 PBR 3D space battlefield (ships, shields, beams, explosions, asteroids, planet)
//   - overlayCanvas: Crisp transparent 2D Canvas on top (banners, floating callouts, drag-select, mouse/trackpad events)
// Automatically falls back to FleetBattleRenderer (2D) when WebGL2 is unavailable (e.g., headless --disable-gpu).
import * as THREE from 'three';
import { FORMATIONS } from './roster.js';
import { FleetBattleRenderer } from './battle_render.js';
import { buildShipModel3D, getStudioEnv, isWebGLAvailable, makeParticleSwordSlashMesh } from './ship_models3d.js';

const CAMERA_PRESETS = [
  { id: 'tactical', name: '3D Tactical', pitch: 0.78, distScale: 1.00 },
  { id: 'cinematic', name: 'Cinematic Low', pitch: 0.36, distScale: 0.88 },
  { id: 'topdown', name: 'Top-Down Chart', pitch: 1.42, distScale: 1.06 },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function makeNebulaSkyboxMaterial() {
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
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float band = exp(-pow(abs(d.y * 2.2 - d.x * 0.38), 1.6) * 2.4);
        float n1 = fbm(d * 3.1 + vec3(0.0, uTime * 0.004, 1.3));
        float n2 = fbm(d * 5.2 - vec3(1.7, 0.4, uTime * 0.003));
        float east = smoothstep(-0.2, 0.85, d.x);
        float west = smoothstep(-0.2, 0.85, -d.x);

        vec3 base = vec3(0.014, 0.024, 0.058);
        vec3 edenCol = vec3(0.06, 0.24, 0.48) * west;
        vec3 chimeraCol = vec3(0.42, 0.06, 0.26) * east;
        vec3 goldDust = vec3(0.32, 0.24, 0.12) * smoothstep(0.48, 0.82, n2) * band;
        vec3 col = base + (edenCol + chimeraCol) * band * (0.45 + 0.9 * n1) + goldDust * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

function makePlanetAtmosphereMaterial(colorHex = 0x52c4ff) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) } },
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
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float rim = pow(1.0 - max(0.0, abs(dot(normalize(vNormal), normalize(vViewPos)))), 2.5);
        gl_FragColor = vec4(uColor * 1.45, rim * 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}

function makeFormationBracket(formId, colorHex) {
  const pts = [];
  if (formId === 'spindle') {
    pts.push(64, 0, 0, -48, 0, -56, -48, 0, -56, -30, 0, 0, -30, 0, 0, -48, 0, 56, -48, 0, 56, 64, 0, 0);
  } else if (formId === 'crescent') {
    for (let i = 0; i < 12; i++) {
      const a0 = -1.15 + (i / 12) * 2.3;
      const a1 = -1.15 + ((i + 1) / 12) * 2.3;
      pts.push(Math.cos(a0) * 62 - 8, 0, Math.sin(a0) * 72, Math.cos(a1) * 62 - 8, 0, Math.sin(a1) * 72);
    }
  } else if (formId === 'line') {
    pts.push(28, 0, -68, 28, 0, 68, -6, 0, -68, -6, 0, 68);
  } else if (formId === 'echelon') {
    pts.push(48, 0, -42, -46, 0, 52, 56, 0, -34, -38, 0, 60);
  } else {
    for (let i = 0; i < 20; i++) {
      const a0 = (i / 20) * Math.PI * 2;
      const a1 = ((i + 1) / 20) * Math.PI * 2;
      pts.push(Math.cos(a0) * 56, 0, Math.sin(a0) * 56, Math.cos(a1) * 56, 0, Math.sin(a1) * 56);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.42 }),
  );
}

function getFactionPalette(sim, faction) {
  if (faction === 'eden') {
    return { hex: 0x52d6ff, css: '#52d6ff', text: '#e8f6ff', bg: 'rgba(6, 14, 30, 0.84)', border: 'rgba(82, 214, 255, 0.50)' };
  }
  if (faction === 'syndicate') {
    const allied = sim?.allyFaction === 'syndicate' || sim?.scenario?.allyFaction === 'syndicate';
    if (allied) {
      return { hex: 0x45e69e, css: '#45e69e', text: '#dcfff0', bg: 'rgba(8, 26, 20, 0.86)', border: 'rgba(245, 204, 108, 0.58)' };
    }
    return { hex: 0xf0a838, css: '#f0a838', text: '#ffebc2', bg: 'rgba(24, 15, 6, 0.86)', border: 'rgba(240, 168, 56, 0.55)' };
  }
  return { hex: 0xff4f86, css: '#ff4f86', text: '#ffd8e8', bg: 'rgba(20, 6, 18, 0.84)', border: 'rgba(255, 79, 134, 0.54)' };
}

export class FleetBattleRenderer3D {
  constructor(canvas3d, overlayCanvas, minimap) {
    this.canvas3d = canvas3d;
    this.canvas = overlayCanvas;
    this.ctx = overlayCanvas.getContext('2d');
    this.minimap = minimap;
    this.mctx = minimap.getContext('2d');

    this.cam = { x: 1100, y: 680, zoom: 0.78, yaw: 0, pitch: 0.78, targetYaw: 0, targetPitch: 0.78 };
    this.presetIdx = 0;
    this.shake = 0;
    this.fallback2d = null;

    // Attempt WebGL2 initialization (silent pre-probe avoids noisy Three.js console errors on --disable-gpu)
    if (!isWebGLAvailable()) {
      this.fallback2d = new FleetBattleRenderer(overlayCanvas, minimap);
      this.resize();
      return;
    }
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: canvas3d,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.22;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.envMap = getStudioEnv(this.renderer);
    } catch {
      this.fallback2d = new FleetBattleRenderer(overlayCanvas, minimap);
      this.resize();
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040711);
    this.scene.fog = new THREE.FogExp2(0x060b1a, 0.00022);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 10, 9000);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._tmpVec = new THREE.Vector3();
    this._tmpNdc = new THREE.Vector2();
    this._tmpHit = new THREE.Vector3();

    // Lighting rig (Homeworld-style crisp key + cool ambient + magenta rim)
    this.scene.add(new THREE.HemisphereLight(0x8bcfff, 0x1a0e2b, 1.35));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
    keyLight.position.set(1200, 1400, 900);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x4cb8ff, 1.15);
    rimLight.position.set(-900, 500, -1100);
    this.scene.add(rimLight);
    const enemyRim = new THREE.DirectionalLight(0xff4f96, 0.75);
    enemyRim.position.set(2200, 350, -600);
    this.scene.add(enemyRim);

    // Environment & pools
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);
    this.buildSpaceBackdrop();

    this.gridGroup = new THREE.Group();
    this.scene.add(this.gridGroup);
    this.lastArenaKey = '';

    this.shipMeshes = new Map();       // divId -> THREE.Group
    this.fleetHalos = new Map();       // fleetId -> { group, ring, rangeRing, chevron }
    this.orderGroup = new THREE.Group();
    this.scene.add(this.orderGroup);
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.vfxGroup);
    this.slashMeshes = new WeakMap();
    this.boomMeshes = new WeakMap();
    this.beamPool = [];
    this.muzzlePool = [];
    this.missilePool = [];
    this.sparks = [];
    this.lastBoomCount = 0;
    this.battleGroupVisible = true;

    // Pooled InstancedMesh & contrail buffers for live Carrier Sortie fighter/HU squadrons (60+ fps!)
    this.maxSorties = 128;
    const sortieGeo = new THREE.ConeGeometry(3.2, 11.5, 4);
    sortieGeo.rotateZ(-Math.PI / 2);
    sortieGeo.scale(1.0, 0.36, 1.35);
    this.sortieBodies = new THREE.InstancedMesh(
      sortieGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.45, roughness: 0.25, emissive: 0x1a283c, emissiveIntensity: 0.35 }),
      this.maxSorties,
    );
    this.sortieBodies.count = 0;
    this.sortieBodies.frustumCulled = false;
    this.sortieBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.vfxGroup.add(this.sortieBodies);

    this.sortieEngines = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1.75, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92, depthWrite: false }),
      this.maxSorties,
    );
    this.sortieEngines.count = 0;
    this.sortieEngines.frustumCulled = false;
    this.sortieEngines.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.vfxGroup.add(this.sortieEngines);

    // Luminous contrail LineSegments (up to 6 segments per sortie = 12 vertices * maxSorties)
    this.sortieTrailSegs = 6;
    const maxTrailVerts = this.maxSorties * this.sortieTrailSegs * 2;
    const trailPos = new Float32Array(maxTrailVerts * 3);
    const trailCol = new Float32Array(maxTrailVerts * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3).setUsage(THREE.DynamicDrawUsage));
    trailGeo.setDrawRange(0, 0);
    this.sortieTrails = new THREE.LineSegments(
      trailGeo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.sortieTrails.frustumCulled = false;
    this.vfxGroup.add(this.sortieTrails);

    // Micro-weapon flash LineSegments for active sortie strafing runs
    const maxShotVerts = this.maxSorties * 2;
    const shotGeo = new THREE.BufferGeometry();
    shotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxShotVerts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    shotGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(maxShotVerts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    shotGeo.setDrawRange(0, 0);
    this.sortieShots = new THREE.LineSegments(
      shotGeo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.sortieShots.frustumCulled = false;
    this.vfxGroup.add(this.sortieShots);

    this.sortieTrailHistory = new Map(); // sortieId -> Array<{x,y,z}>
    this._dummyObj = new THREE.Object3D();
    this._tmpColor = new THREE.Color();

    // Dynamic explosion PointLight pool (3 lights illuminate nearby 3D hulls!)
    this.blastLights = [];
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffb868, 0, 420, 1.5);
      pl.userData.life = 0;
      this.scene.add(pl);
      this.blastLights.push(pl);
    }
    this.nextBlastLight = 0;

    // 3D Live Armada Showcase for Title Screen backdrop
    this.showcaseGroup = new THREE.Group();
    this.showcaseGroup.visible = false;
    this.scene.add(this.showcaseGroup);
    this.buildTitleShowcase();

    this.lastTime = 0;
    this.resize();
  }

  buildTitleShowcase() {
    const lineUp = [
      { id: 'flagship_magician', pos: [-92, 12, 32], yaw: -0.18, sc: 1.95 },
      { id: 'flagship_rell', pos: [-175, -8, -46], yaw: -0.14, sc: 1.9 },
      { id: 'flagship_moth', pos: [-148, 28, 124], yaw: -0.22, sc: 1.85 },
      { id: 'flagship_sato', pos: [-238, 10, 48], yaw: -0.12, sc: 1.75 },
      { id: 'azoras_kai', pos: [-35, -6, -68], yaw: -0.16, sc: 1.7 },
      { id: 'hyperion_kai', pos: [-12, 10, 8], yaw: -0.15, sc: 1.95 },
      { id: 'vespera_flagship', pos: [148, 16, -24], yaw: Math.PI - 0.16, sc: 2.05 },
      { id: 'flagship_moraine', pos: [215, -10, 88], yaw: Math.PI + 0.12, sc: 1.72 },
    ];
    for (const s of lineUp) {
      const m = buildShipModel3D(s.id, this.envMap);
      m.position.set(s.pos[0], s.pos[1], s.pos[2]);
      m.rotation.y = s.yaw;
      m.scale.setScalar(s.sc);
      this.showcaseGroup.add(m);
    }
  }

  renderShowcase(t) {
    if (this.fallback2d) return;
    this.showcaseGroup.visible = true;
    this.gridGroup.visible = false;
    this.orderGroup.visible = false;
    this.vfxGroup.visible = false;
    for (const h of this.fleetHalos.values()) h.group.visible = false;
    for (const s of this.shipMeshes.values()) s.holder.visible = false;

    if (this.skyMat) this.skyMat.uniforms.uTime.value = t;
    for (const ch of this.showcaseGroup.children) {
      ch.userData.onUpdate?.(0.016, t);
    }
    if (this.moon) {
      this.moon.position.set(
        this.planetPos.x + Math.cos(t * 0.16) * 690,
        this.planetPos.y + Math.sin(t * 0.16) * 140,
        this.planetPos.z + Math.sin(t * 0.16) * 690,
      );
    }

    const ang = t * 0.13 + 0.55;
    this.camera.position.set(Math.sin(ang) * 340, 88 + Math.sin(t * 0.35) * 18, Math.cos(ang) * 340);
    this.camera.lookAt(0, 6, 8);
    this.renderer.render(this.scene, this.camera);
  }

  get cameraPresetName() {
    return CAMERA_PRESETS[this.presetIdx]?.name || '3D Tactical';
  }

  cycleCameraPreset() {
    this.presetIdx = (this.presetIdx + 1) % CAMERA_PRESETS.length;
    this.cam.targetPitch = CAMERA_PRESETS[this.presetIdx].pitch;
    return this.cameraPresetName;
  }

  rotateBy(dYaw, dPitch = 0) {
    this.cam.targetYaw = (this.cam.targetYaw ?? 0) + dYaw;
    this.cam.targetPitch = clamp((this.cam.targetPitch ?? 0.78) + dPitch, 0.18, 1.44);
  }

  orbitDrag(dx, dy) {
    this.cam.yaw = (this.cam.yaw ?? 0) - dx * 0.006;
    this.cam.targetYaw = this.cam.yaw;
    this.cam.pitch = clamp((this.cam.pitch ?? 0.78) + dy * 0.004, 0.18, 1.44);
    this.cam.targetPitch = this.cam.pitch;
  }

  panByScreen(sx, sy) {
    const yaw = this.cam.yaw || 0;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.cam.x += sx * c + sy * s;
    this.cam.y += -sx * s + sy * c;
  }

  buildSpaceBackdrop() {
    // 360° Procedural WebGL2 fBM Nebula Skybox Dome
    this.skyMat = makeNebulaSkyboxMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 20), this.skyMat);
    skyDome.position.set(1100, 0, 680);
    this.envGroup.add(skyDome);

    // 3,200 multi-color 3D stars
    const count = 3200;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xa6dcff),
      new THREE.Color(0xffe0b0),
      new THREE.Color(0xd2b8ff),
    ];
    for (let i = 0; i < count; i++) {
      const r = 2400 + Math.random() * 2400;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = 1100 + r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph);
      pos[i * 3 + 2] = 680 + r * Math.sin(ph) * Math.sin(th);
      const c = palette[i % palette.length];
      const b = 0.55 + Math.random() * 0.45;
      col[i * 3] = c.r * b;
      col[i * 3 + 1] = c.g * b;
      col[i * 3 + 2] = c.b * b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.envGroup.add(new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 8.5, vertexColors: true, transparent: true, opacity: 0.9, sizeAttenuation: true }),
    ));

    // Distant illuminated ringed gas giant with Fresnel atmosphere halo + orbiting moon
    this.planetPos = new THREE.Vector3(2750, -320, -1450);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(420, 32, 24),
      new THREE.MeshStandardMaterial({ color: 0x1b3a66, roughness: 0.72, metalness: 0.1, emissive: 0x0b1f3d, emissiveIntensity: 0.48 }),
    );
    planet.position.copy(this.planetPos);
    this.envGroup.add(planet);

    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(468, 32, 24),
      makePlanetAtmosphereMaterial(0x62cbff),
    );
    atmo.position.copy(this.planetPos);
    this.envGroup.add(atmo);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(540, 820, 56),
      new THREE.MeshBasicMaterial({ color: 0x62a8e8, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
    );
    ring.position.copy(this.planetPos);
    ring.rotation.set(Math.PI * 0.42, 0.25, -0.35);
    this.envGroup.add(ring);

    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(68, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0x9ab0cc, roughness: 0.85, metalness: 0.1 }),
    );
    this.envGroup.add(this.moon);

    // Warm golden distant star glow on Eden's western horizon
    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = 128; sunCanvas.height = 128;
    const sg = sunCanvas.getContext('2d');
    const gr = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,248,220,1)');
    gr.addColorStop(0.28, 'rgba(255,210,125,0.62)');
    gr.addColorStop(1, 'rgba(255,150,60,0)');
    sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(sunCanvas),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }));
    sunSprite.position.set(-1450, 420, -1100);
    sunSprite.scale.set(900, 900, 1);
    this.envGroup.add(sunSprite);

    // Drifting outer-edge atmospheric asteroids framing the corridor
    this.asteroids = [];
    const astMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.88, metalness: 0.15, flatShading: true });
    const astGeo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(astGeo, astMat);
      const topSide = i % 2 === 0;
      m.position.set(
        Math.random() * 2400 - 100,
        -55 - Math.random() * 110,
        topSide ? (-60 - Math.random() * 260) : (1420 + Math.random() * 260),
      );
      const s = 14 + Math.random() * 34;
      m.scale.set(s * (0.8 + Math.random() * 0.6), s * (0.6 + Math.random() * 0.5), s);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      m.userData.spin = (Math.random() - 0.5) * 0.25;
      this.envGroup.add(m);
      this.asteroids.push(m);
    }
  }

  ensureArenaGrid(sim) {
    const key = `${sim.arena.w}x${sim.arena.h}`;
    if (this.lastArenaKey === key) return;
    this.lastArenaKey = key;
    while (this.gridGroup.children.length > 0) this.gridGroup.remove(this.gridGroup.children[0]);

    const { w, h } = sim.arena;
    const pts = [];
    const step = 200;
    for (let x = 0; x <= w; x += step) {
      pts.push(x, -18, 0, x, -18, h);
    }
    for (let y = 0; y <= h; y += step) {
      pts.push(0, -18, y, w, -18, y);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.gridGroup.add(new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x3b86d6, transparent: true, opacity: 0.16 }),
    ));

    // Glowing arena boundary frame
    const bPts = [
      0, -16, 0, w, -16, 0,
      w, -16, 0, w, -16, h,
      w, -16, h, 0, -16, h,
      0, -16, h, 0, -16, 0,
    ];
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPts, 3));
    this.gridGroup.add(new THREE.LineSegments(
      bGeo,
      new THREE.LineBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: 0.42 }),
    ));
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.w = w;
    this.h = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.fallback2d) {
      this.fallback2d.cam = this.cam;
      this.fallback2d.resize();
      return;
    }

    this.renderer.setSize(w, h, false);
    this.canvas3d.style.width = `${w}px`;
    this.canvas3d.style.height = `${h}px`;
    this.camera.aspect = Math.max(0.5, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
  }

  updateCamera(dt = 0) {
    if (this.fallback2d) return;
    if (dt > 0) {
      const k = Math.min(1, dt * 10);
      this.cam.yaw += ((this.cam.targetYaw ?? this.cam.yaw) - this.cam.yaw) * k;
      this.cam.pitch += ((this.cam.targetPitch ?? this.cam.pitch) - this.cam.pitch) * k;
    }
    this.cam.pitch = clamp(this.cam.pitch ?? 0.78, 0.18, 1.44);
    const cp = Math.cos(this.cam.pitch);
    const dist = 1080 / Math.max(0.38, this.cam.zoom);

    const shakeX = this.shake > 0.01 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    const shakeY = this.shake > 0.01 ? (Math.random() - 0.5) * this.shake * 10 : 0;

    // Exact Sato's Harvest spherical orbit camera formula
    this.camera.position.set(
      this.cam.x + Math.sin(this.cam.yaw) * cp * dist + shakeX,
      Math.sin(this.cam.pitch) * dist + shakeY,
      this.cam.y + Math.cos(this.cam.yaw) * cp * dist,
    );
    this.camera.lookAt(this.cam.x, 0, this.cam.y);
    this.camera.updateMatrixWorld(true);
  }

  screenToWorld(sx, sy) {
    if (this.fallback2d) {
      this.fallback2d.cam = this.cam;
      return this.fallback2d.screenToWorld(sx, sy);
    }
    this.updateCamera();
    this._tmpNdc.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1);
    this.raycaster.setFromCamera(this._tmpNdc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._tmpHit);
    if (!hit) return { x: this.cam.x, y: this.cam.y };
    return { x: hit.x, y: hit.z };
  }

  worldToScreen(wx, wy, height = 0) {
    if (this.fallback2d) {
      this.fallback2d.cam = this.cam;
      return this.fallback2d.worldToScreen(wx, wy);
    }
    this.updateCamera();
    this._tmpVec.set(wx, height, wy).project(this.camera);
    return {
      x: (this._tmpVec.x * 0.5 + 0.5) * this.w,
      y: (-this._tmpVec.y * 0.5 + 0.5) * this.h,
    };
  }

  centerOn(sim) {
    this.cam.x = sim.arena.w * 0.5;
    this.cam.y = sim.arena.h * 0.5;
    this.cam.yaw = 0;
    this.cam.targetYaw = 0;
    this.cam.pitch = CAMERA_PRESETS[this.presetIdx].pitch;
    this.cam.targetPitch = this.cam.pitch;
    const fitX = (this.w - 280) / sim.arena.w;
    const fitY = (this.h - 240) / sim.arena.h;
    this.cam.zoom = Math.max(0.68, Math.min(1.08, Math.min(fitX, fitY) * 1.38));
    if (this.fallback2d) {
      this.fallback2d.cam = this.cam;
      this.fallback2d.centerOn(sim);
    }
    this.updateCamera();
  }

  getBeamMesh(idx) {
    if (!this.beamPool[idx]) {
      const group = new THREE.Group();
      const outerGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
      outerGeo.rotateZ(Math.PI / 2);
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const outer = new THREE.Mesh(outerGeo, outerMat);
      const coreGeo = new THREE.CylinderGeometry(0.42, 0.42, 1, 5, 1, true);
      coreGeo.rotateZ(Math.PI / 2);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      group.add(outer, core);
      group.renderOrder = 5;
      this.vfxGroup.add(group);
      this.beamPool[idx] = { group, outerMat, coreMat };
    }
    return this.beamPool[idx];
  }

  getMissileEntry(idx) {
    if (!this.missilePool[idx]) {
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending });
      const line = new THREE.Line(lineGeo, lineMat);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(2.8, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending }),
      );
      this.vfxGroup.add(line, head);
      this.missilePool[idx] = { line, lineGeo, lineMat, head };
    }
    return this.missilePool[idx];
  }

  render(sim, uiState) {
    if (this.fallback2d) {
      this.fallback2d.cam = this.cam;
      this.fallback2d.render(sim, uiState);
      return;
    }

    const t = sim.time;
    const dt = Math.max(0.001, Math.min(0.05, t - this.lastTime || 0.016));
    this.lastTime = t;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.8);

    // Ensure battle scene visible & showcase hidden
    this.showcaseGroup.visible = false;
    this.gridGroup.visible = true;
    this.orderGroup.visible = true;
    this.vfxGroup.visible = true;
    if (this.skyMat) this.skyMat.uniforms.uTime.value = t;
    if (this.moon) {
      this.moon.position.set(
        this.planetPos.x + Math.cos(t * 0.16) * 690,
        this.planetPos.y + Math.sin(t * 0.16) * 140,
        this.planetPos.z + Math.sin(t * 0.16) * 690,
      );
    }

    this.ensureArenaGrid(sim);
    this.updateCamera(dt);

    // Update dynamic blast PointLights
    for (const pl of this.blastLights) {
      if (pl.userData.life > 0) {
        pl.userData.life = Math.max(0, pl.userData.life - dt * 2.4);
        pl.intensity = pl.userData.life * 6.5;
      }
    }

    // Animate asteroids gently
    for (const ast of this.asteroids) {
      ast.rotation.y += ast.userData.spin * dt;
      ast.rotation.x += ast.userData.spin * 0.4 * dt;
    }

    // Track alive division IDs & fleet IDs to clean up destroyed meshes
    const aliveDivIds = new Set();
    const aliveFleetIds = new Set();

    // 1. Sync 3D ships, Aegis shields, drop pins, and fleet halos
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      aliveFleetIds.add(f.id);
      const pal = getFactionPalette(sim, f.faction);
      const selected = uiState.selectedIds.includes(f.id);

      let halo = this.fleetHalos.get(f.id);
      if (!halo) {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(64, 69, 48),
          new THREE.MeshBasicMaterial({ color: pal.hex, transparent: true, opacity: 0.65, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -14;
        const rangeRing = new THREE.Mesh(
          new THREE.RingGeometry(262, 265, 64),
          new THREE.MeshBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        rangeRing.rotation.x = -Math.PI / 2;
        rangeRing.position.y = -16;
        const chevGeo = new THREE.ConeGeometry(8, 18, 3);
        chevGeo.rotateZ(-Math.PI / 2);
        const chevron = new THREE.Mesh(
          chevGeo,
          new THREE.MeshBasicMaterial({ color: pal.hex, transparent: true, opacity: 0.72 }),
        );
        chevron.position.set(78, -12, 0);
        chevron.scale.set(1, 0.25, 1);
        g.add(ring, rangeRing, chevron);
        this.scene.add(g);
        halo = { group: g, ring, rangeRing, chevron, bracket: null, formId: '' };
        this.fleetHalos.set(f.id, halo);
      }

      if (halo.formId !== f.formation) {
        if (halo.bracket) halo.group.remove(halo.bracket);
        halo.bracket = makeFormationBracket(f.formation, pal.hex);
        halo.bracket.position.y = -15;
        halo.group.add(halo.bracket);
        halo.formId = f.formation;
      }

      halo.group.visible = true;
      halo.group.position.set(f.x, 0, f.y);
      halo.group.rotation.y = -f.yaw;
      halo.ring.visible = selected || f.skillTimer > 0;
      halo.ring.material.color.setHex(f.skillTimer > 0 ? 0xf5cc6c : pal.hex);
      halo.ring.scale.setScalar(1 + Math.sin(t * 4.5) * 0.03);
      halo.rangeRing.visible = selected;
      halo.chevron.material.opacity = selected ? 0.92 : 0.45;
      if (halo.bracket) halo.bracket.visible = selected || f.skillTimer > 0;

      for (const d of f.divisions) {
        if (!d.alive) continue;
        aliveDivIds.add(d.id);

        let entry = this.shipMeshes.get(d.id);
        if (!entry) {
          const holder = new THREE.Group();
          const model = buildShipModel3D(d.typeId, this.envMap);
          const sc = d.spec.isFortressEntity ? 1.62 : (d.spec.size / 14.8);
          model.scale.setScalar(sc);
          holder.add(model);

          // Tactical drop-pin line connecting ship down to y = -18 plane
          const pinGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, -18, 0),
            new THREE.Vector3(0, 0, 0),
          ]);
          const pin = new THREE.Line(pinGeo, new THREE.LineBasicMaterial({ color: pal.hex, transparent: true, opacity: 0.28 }));
          holder.add(pin);

          this.scene.add(holder);
          entry = { holder, model, pin };
          this.shipMeshes.set(d.id, entry);
        }

        const bob = d.spec.isFortressEntity ? 0 : Math.sin(t * 2.0 + d.slotIdx * 1.7) * 3.2;
        entry.holder.visible = true;
        entry.holder.position.set(d.x, bob, d.y);
        entry.model.rotation.y = -d.yaw;
        entry.model.rotation.x = Math.sin(t * 1.4 + d.slotIdx) * 0.06;

        // Update animated 3D parts (orbiting fighters, thrusters, fortress rings, turrets)
        entry.model.userData.onUpdate?.(dt, t, d);

        // Update WebGL2 Aegis Hex Dome / Fresnel shield bubble
        if (entry.model.userData.shieldMesh && entry.model.userData.shieldMat) {
          const sm = entry.model.userData.shieldMesh;
          const mat = entry.model.userData.shieldMat;
          const active = d.shield > 0;
          sm.visible = d.typeId === 'hyperion_kai' ? active : (active && d.aegisHit > 0.04);
          if (mat.uniforms.uTime) mat.uniforms.uTime.value = t;
          if (mat.uniforms.uHit) mat.uniforms.uHit.value = d.aegisHit || 0;
          if (mat.uniforms.uRatio) mat.uniforms.uRatio.value = d.maxShield > 0 ? d.shield / d.maxShield : 1;
        }
      }
    }

    for (const [id, entry] of this.shipMeshes.entries()) {
      if (!aliveDivIds.has(id)) {
        this.scene.remove(entry.holder);
        this.shipMeshes.delete(id);
      }
    }
    for (const [id, halo] of this.fleetHalos.entries()) {
      if (!aliveFleetIds.has(id)) {
        this.scene.remove(halo.group);
        this.fleetHalos.delete(id);
      }
    }

    // 2. Rebuild dynamic order lines & Hephaestus supply tethers
    while (this.orderGroup.children.length > 0) this.orderGroup.remove(this.orderGroup.children[0]);
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      const sel = uiState.selectedIds.includes(f.id);
      if (f.faction === 'eden' && f.moveTarget) {
        const lg = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(f.x, -12, f.y),
          new THREE.Vector3(f.moveTarget.x, -12, f.moveTarget.y),
        ]);
        this.orderGroup.add(new THREE.Line(lg, new THREE.LineBasicMaterial({
          color: 0x52d6ff, transparent: true, opacity: sel ? 0.85 : 0.30,
        })));
        const beacon = new THREE.Mesh(
          new THREE.RingGeometry(8, 12, 24),
          new THREE.MeshBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: sel ? 0.85 : 0.35, side: THREE.DoubleSide }),
        );
        beacon.rotation.x = -Math.PI / 2;
        beacon.position.set(f.moveTarget.x, -12, f.moveTarget.y);
        this.orderGroup.add(beacon);
      } else if (f.faction === 'eden' && f.attackTargetId) {
        const tgt = sim.fleets.find((fl) => fl.id === f.attackTargetId && sim.fleetAlive(fl));
        if (tgt) {
          const lg = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(f.x, -10, f.y),
            new THREE.Vector3(tgt.x, -10, tgt.y),
          ]);
          this.orderGroup.add(new THREE.Line(lg, new THREE.LineBasicMaterial({
            color: 0xff5a88, transparent: true, opacity: sel ? 0.82 : 0.28,
          })));
        }
      }
      // Hephaestus glowing green supply beam arcs
      if (f.divisions.some((d) => d.alive && d.spec.repairRate)) {
        for (const ally of sim.fleets) {
          if (ally.id === f.id || ally.faction !== f.faction || !sim.fleetAlive(ally)) continue;
          if (Math.hypot(ally.x - f.x, ally.y - f.y) < 420) {
            const curve = new THREE.QuadraticBezierCurve3(
              new THREE.Vector3(f.x, 4, f.y),
              new THREE.Vector3((f.x + ally.x) * 0.5, 42, (f.y + ally.y) * 0.5),
              new THREE.Vector3(ally.x, 4, ally.y),
            );
            const cg = new THREE.BufferGeometry().setFromPoints(curve.getPoints(16));
            this.orderGroup.add(new THREE.Line(cg, new THREE.LineBasicMaterial({
              color: 0x64f5a8, transparent: true, opacity: 0.42 + 0.16 * Math.sin(t * 6),
            })));
          }
        }
      }
    }

    // 3. Pooled 3D Laser Beams + Muzzle Flash Blooms
    const maxBeams = Math.min(sim.beams.length, 160);
    let muzzleUsed = 0;
    for (let i = 0; i < maxBeams; i++) {
      const b = sim.beams[i];
      const slot = this.getBeamMesh(i);
      const a = Math.max(0, b.life / b.maxLife);
      const dx = b.x2 - b.x1, dz = b.y2 - b.y1;
      const len = Math.max(1, Math.hypot(dx, dz));
      slot.group.visible = true;
      slot.group.position.set((b.x1 + b.x2) * 0.5, 2, (b.y1 + b.y2) * 0.5);
      slot.group.rotation.y = -Math.atan2(dz, dx);
      const w = (b.width || 1.8) * (b.heavy ? 1.45 : 0.95);
      slot.group.scale.set(len, w, w);
      slot.outerMat.color.set(b.color);
      slot.outerMat.opacity = a * 0.85;
      slot.coreMat.opacity = a;

      if (a > 0.72 && muzzleUsed < 40) {
        if (!this.muzzlePool[muzzleUsed]) {
          const mm = new THREE.Mesh(
            new THREE.SphereGeometry(1, 7, 7),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
          );
          this.vfxGroup.add(mm);
          this.muzzlePool[muzzleUsed] = mm;
        }
        const mz = this.muzzlePool[muzzleUsed++];
        mz.visible = true;
        mz.position.set(b.x1, 2, b.y1);
        mz.scale.setScalar((b.heavy ? 8.5 : 4.2) * a);
        mz.material.color.set(b.color);
        mz.material.opacity = a * 0.9;
      }
    }
    for (let i = maxBeams; i < this.beamPool.length; i++) this.beamPool[i].group.visible = false;
    for (let i = muzzleUsed; i < this.muzzlePool.length; i++) this.muzzlePool[i].visible = false;

    // 4. Pooled 3D Missiles & Trails
    const maxMis = Math.min(sim.missiles.length, 90);
    for (let i = 0; i < maxMis; i++) {
      const m = sim.missiles[i];
      const slot = this.getMissileEntry(i);
      slot.line.visible = m.trail.length > 1;
      slot.head.visible = true;
      slot.head.position.set(m.x, 3, m.y);
      slot.head.material.color.set(m.color);
      if (m.trail.length > 1) {
        const attr = slot.lineGeo.attributes.position;
        const n = m.trail.length;
        for (let k = 0; k < 12; k++) {
          const p = m.trail[Math.min(n - 1, k)];
          attr.setXYZ(k, p.x, 3, p.y);
        }
        slot.lineGeo.setDrawRange(0, Math.min(12, n));
        attr.needsUpdate = true;
        slot.lineMat.color.set(m.color);
      }
    }
    for (let i = maxMis; i < this.missilePool.length; i++) {
      this.missilePool[i].line.visible = false;
      this.missilePool[i].head.visible = false;
    }

    // 4b. Pooled InstancedMesh 3D Carrier Sortie Squadrons (fighters/HUs) + luminous contrails + micro-weapon flashes!
    this.renderSorties(sim, t);

    // 5. 3D Hyperion Kai Super Particle Sword Slashes
    const activeSlashes = new Set(sim.slashes);
    for (const s of sim.slashes) {
      let sm = this.slashMeshes.get(s);
      if (!sm) {
        sm = makeParticleSwordSlashMesh(s.r || 56);
        this.vfxGroup.add(sm);
        this.slashMeshes.set(s, sm);
      }
      sm.position.set(s.x, 4, s.y);
      sm.rotation.y = -s.ang;
      sm.material.uniforms.uLife.value = Math.max(0, s.life / s.maxLife);
    }

    // 6. 3D Explosions & Tilted Shockwave Rings + Dynamic PointLights + Debris Sparks + Camera Shake
    if (sim.explosions.length > this.lastBoomCount) {
      const newest = sim.explosions[sim.explosions.length - 1];
      if (newest) {
        const pl = this.blastLights[this.nextBlastLight % this.blastLights.length];
        this.nextBlastLight++;
        pl.position.set(newest.x, 18, newest.y);
        pl.color.set(newest.color || '#ffb868');
        pl.userData.life = 1.0;

        if (newest.maxR >= 44) this.shake = Math.min(1.0, this.shake + (newest.maxR >= 80 ? 0.9 : 0.35));

        const sparkCnt = newest.maxR >= 44 ? 18 : 8;
        if (this.sparks.length < 140) {
          for (let k = 0; k < sparkCnt; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 45 + Math.random() * (newest.maxR >= 44 ? 140 : 75);
            const vy = (Math.random() - 0.35) * 90;
            const sm = new THREE.Mesh(
              new THREE.BoxGeometry(2.2, 2.2, 5.2),
              new THREE.MeshBasicMaterial({ color: k % 3 === 0 ? 0xfff0c0 : newest.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
            );
            sm.position.set(newest.x, 4, newest.y);
            this.vfxGroup.add(sm);
            this.sparks.push({ mesh: sm, vx: Math.cos(ang) * spd, vy, vz: Math.sin(ang) * spd, life: 0.75 + Math.random() * 0.45, maxLife: 1.0 });
          }
        }
      }
    }
    this.lastBoomCount = sim.explosions.length;

    // Step sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.vfxGroup.remove(sp.mesh);
        sp.mesh.geometry.dispose();
        sp.mesh.material.dispose();
        this.sparks.splice(i, 1);
      } else {
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.rotation.x += dt * 4;
        sp.mesh.rotation.y += dt * 5;
        sp.mesh.material.opacity = Math.min(1, sp.life / sp.maxLife);
      }
    }

    const activeBooms = new Set(sim.explosions);
    for (const e of sim.explosions) {
      let bm = this.boomMeshes.get(e);
      if (!bm) {
        const g = new THREE.Group();
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(1, 14, 10),
          new THREE.MeshBasicMaterial({ color: e.color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        const shock = new THREE.Mesh(
          new THREE.RingGeometry(0.78, 1.0, 28),
          new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        shock.rotation.x = -Math.PI / 2;
        g.add(ball, shock);
        g.position.set(e.x, 3, e.y);
        this.vfxGroup.add(g);
        bm = { group: g, ball, shock };
        this.boomMeshes.set(e, bm);
      }
      const a = Math.max(0, e.life / e.maxLife);
      bm.ball.scale.setScalar(Math.max(1, e.r * 0.72));
      bm.ball.material.opacity = a * 0.92;
      bm.shock.scale.setScalar(Math.max(1, e.r * 1.25));
      bm.shock.material.opacity = a * 0.78;
    }

    // Prune finished slashes & explosions from vfxGroup
    for (let i = this.vfxGroup.children.length - 1; i >= 0; i--) {
      const ch = this.vfxGroup.children[i];
      if (ch.userData.kind === 'slash' && !activeSlashes.has(ch.userData.ref)) {
        this.vfxGroup.remove(ch);
      } else if (ch.userData.kind === 'boom' && !activeBooms.has(ch.userData.ref)) {
        this.vfxGroup.remove(ch);
      }
    }
    for (const s of sim.slashes) {
      const sm = this.slashMeshes.get(s);
      if (sm) { sm.userData.kind = 'slash'; sm.userData.ref = s; }
    }
    for (const e of sim.explosions) {
      const bm = this.boomMeshes.get(e);
      if (bm) { bm.group.userData.kind = 'boom'; bm.group.userData.ref = e; }
    }

    // Render WebGL2 3D Scene
    this.renderer.render(this.scene, this.camera);

    // 7. Crisp 2D HUD Overlay Layer (transparent background!) with screen-space vertical de-confliction
    const g = this.ctx;
    g.clearRect(0, 0, this.w, this.h);

    this.drawDeconflictedBanners(g, sim, uiState);

    // Floating tactical callouts
    g.textAlign = 'center';
    g.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (const fl of sim.floaters) {
      const sp = this.worldToScreen(fl.x, fl.y, 18);
      g.globalAlpha = Math.min(1, (fl.life / fl.maxLife) * 1.4);
      g.fillStyle = '#040812';
      g.fillText(fl.text, sp.x + 1, sp.y + 1);
      g.fillStyle = fl.color;
      g.fillText(fl.text, sp.x, sp.y);
    }
    g.globalAlpha = 1;

    // Selection box & facing drag line
    if (uiState.boxSelect) {
      const b = uiState.boxSelect;
      const x = Math.min(b.x1, b.x2), y = Math.min(b.y1, b.y2);
      const w = Math.abs(b.x2 - b.x1), h = Math.abs(b.y2 - b.y1);
      g.fillStyle = 'rgba(82, 214, 255, 0.14)';
      g.strokeStyle = 'rgba(82, 214, 255, 0.90)';
      g.lineWidth = 1.6;
      g.fillRect(x, y, w, h);
      g.strokeRect(x, y, w, h);
    }
    if (uiState.faceDrag) {
      const d = uiState.faceDrag;
      g.strokeStyle = '#f5cc6c';
      g.lineWidth = 2;
      g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(d.sx, d.sy); g.lineTo(d.ex, d.ey); g.stroke();
      g.setLineDash([]);
    }

    this.drawMinimap(sim, uiState);
  }

  renderSorties(sim, t) {
    const sorties = Array.isArray(sim.sorties) ? sim.sorties : [];
    const n = Math.min(sorties.length, this.maxSorties);
    if (n === 0) {
      this.sortieBodies.count = 0;
      this.sortieEngines.count = 0;
      this.sortieTrails.geometry.setDrawRange(0, 0);
      this.sortieShots.geometry.setDrawRange(0, 0);
      if (this.sortieTrailHistory.size > 0) this.sortieTrailHistory.clear();
      return;
    }

    // Quick lookup for sortie target positions so micro-weapon flashes hit exact targets
    const divPosById = new Map();
    for (const f of sim.fleets) {
      for (const d of f.divisions) {
        if (d.alive) divPosById.set(d.id, d);
      }
    }

    const activeIds = new Set();
    const trailPosAttr = this.sortieTrails.geometry.attributes.position;
    const trailColAttr = this.sortieTrails.geometry.attributes.color;
    const shotPosAttr = this.sortieShots.geometry.attributes.position;
    const shotColAttr = this.sortieShots.geometry.attributes.color;
    let trailVert = 0;
    let shotVert = 0;

    for (let i = 0; i < n; i++) {
      const s = sorties[i];
      activeIds.add(s.id);
      const yaw = Number.isFinite(s.yaw) ? s.yaw : Math.atan2(s.vy || 0, s.vx || 1);
      const alt = 14 + (i % 5) * 3.8 + Math.sin(t * 4.5 + i * 1.7) * 2.6;
      const bank = Math.sin(t * 3.2 + i * 2.3) * 0.35;
      const isKai = s.wingTypeId === 'hyperion_kai' || s.wingTypeId === 'pallas_kai';
      const sc = isKai ? 1.18 : 0.92;

      this._dummyObj.position.set(s.x, alt, s.y);
      this._dummyObj.rotation.set(bank, -yaw, 0);
      this._dummyObj.scale.setScalar(sc);
      this._dummyObj.updateMatrix();
      this.sortieBodies.setMatrixAt(i, this._dummyObj.matrix);

      this._tmpColor.set(s.color || (s.faction === 'eden' ? '#78f5ff' : (s.faction === 'syndicate' ? '#ffd068' : '#ff58a6')));
      this.sortieBodies.setColorAt(i, this._tmpColor);

      // Engine flare sphere slightly behind tail
      this._dummyObj.position.set(s.x - Math.cos(yaw) * 5.8 * sc, alt, s.y - Math.sin(yaw) * 5.8 * sc);
      this._dummyObj.rotation.set(0, 0, 0);
      this._dummyObj.scale.setScalar((0.8 + 0.25 * Math.sin(t * 24 + i)) * sc);
      this._dummyObj.updateMatrix();
      this.sortieEngines.setMatrixAt(i, this._dummyObj.matrix);
      this.sortieEngines.setColorAt(i, this._tmpColor);

      // Update rolling contrail history
      let hist = this.sortieTrailHistory.get(s.id);
      if (!hist) {
        hist = [];
        this.sortieTrailHistory.set(s.id, hist);
      }
      const tailX = s.x - Math.cos(yaw) * 4.5 * sc;
      const tailZ = s.y - Math.sin(yaw) * 4.5 * sc;
      const last = hist[hist.length - 1];
      if (!last || Math.hypot(tailX - last.x, tailZ - last.z) > 4.2) {
        hist.push({ x: tailX, y: alt, z: tailZ });
        if (hist.length > this.sortieTrailSegs + 1) hist.shift();
      }
      for (let k = 1; k < hist.length; k++) {
        const p0 = hist[k - 1];
        const p1 = hist[k];
        const f0 = (k - 1) / Math.max(1, hist.length - 1);
        const f1 = k / Math.max(1, hist.length - 1);
        trailPosAttr.setXYZ(trailVert, p0.x, p0.y, p0.z);
        trailColAttr.setXYZ(trailVert, this._tmpColor.r * f0 * 0.85, this._tmpColor.g * f0 * 0.85, this._tmpColor.b * f0 * 0.85);
        trailVert++;
        trailPosAttr.setXYZ(trailVert, p1.x, p1.y, p1.z);
        trailColAttr.setXYZ(trailVert, this._tmpColor.r * f1, this._tmpColor.g * f1, this._tmpColor.b * f1);
        trailVert++;
      }

      // Micro-weapon flash toward target when actively engaging
      const target = s.targetId ? divPosById.get(s.targetId) : null;
      const firing = target && (s.fireCd !== undefined ? s.fireCd > 0 && s.fireCd < 0.22 : (s.phase === 'strike' || s.phase === 'attack'));
      if (firing) {
        const d = Math.hypot(target.x - s.x, target.y - s.y);
        if (d < 220) {
          shotPosAttr.setXYZ(shotVert, s.x, alt, s.y);
          shotColAttr.setXYZ(shotVert, 1.0, 0.98, 0.9);
          shotVert++;
          shotPosAttr.setXYZ(shotVert, target.x, 4, target.y);
          shotColAttr.setXYZ(shotVert, this._tmpColor.r, this._tmpColor.g, this._tmpColor.b);
          shotVert++;
        }
      }
    }

    // Prune ended sortie trail histories
    for (const id of this.sortieTrailHistory.keys()) {
      if (!activeIds.has(id)) this.sortieTrailHistory.delete(id);
    }

    this.sortieBodies.count = n;
    this.sortieBodies.instanceMatrix.needsUpdate = true;
    if (this.sortieBodies.instanceColor) this.sortieBodies.instanceColor.needsUpdate = true;
    this.sortieEngines.count = n;
    this.sortieEngines.instanceMatrix.needsUpdate = true;
    if (this.sortieEngines.instanceColor) this.sortieEngines.instanceColor.needsUpdate = true;

    trailPosAttr.needsUpdate = true;
    trailColAttr.needsUpdate = true;
    this.sortieTrails.geometry.setDrawRange(0, trailVert);

    shotPosAttr.needsUpdate = true;
    shotColAttr.needsUpdate = true;
    this.sortieShots.geometry.setDrawRange(0, shotVert);
  }

  drawDeconflictedBanners(g, sim, uiState) {
    // Measure live left #fleetRoster panel so projected banners never clip behind it
    let rosterRight = 236;
    let rosterTop = 58;
    let rosterBottom = this.h - 170;
    if (typeof document !== 'undefined') {
      const rEl = document.getElementById('fleetRoster');
      if (rEl && rEl.offsetParent !== null) {
        const rect = rEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          rosterRight = rect.right + 12;
          rosterTop = rect.top - 10;
          rosterBottom = rect.bottom + 14;
        }
      }
    }

    const items = [];
    g.save();
    g.font = '700 11px Inter, system-ui, sans-serif';
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      const pal = getFactionPalette(sim, f.faction);
      const sp = this.worldToScreen(f.x, f.y, 38);
      if (sp.x < -120 || sp.x > this.w + 120 || sp.y < -80 || sp.y > this.h + 80) continue;

      const ships = sim.fleetShips(f);
      const formName = FORMATIONS[f.formation]?.short || f.formation;
      const label = `${f.admiral.name} · ${ships} [${formName}]`;
      const tw = Math.max(134, g.measureText(label).width + 18);
      const by = clamp(sp.y - 16, 76, this.h - 165);
      const overlapsRosterY = by + 16 > rosterTop && by - 20 < rosterBottom;
      const minX = (overlapsRosterY ? rosterRight : 12) + tw / 2;
      const bx = clamp(sp.x, minX, this.w - tw / 2 - 12);
      items.push({ f, pal, label, tw, bx, by, anchorX: sp.x, anchorY: sp.y, selected: uiState.selectedIds.includes(f.id) });
    }
    g.restore();

    // Multi-pass vertical + horizontal overlap de-confliction so nearby fleets never collide or clip behind #fleetRoster
    const minSepY = 36;
    const minBy = 76;
    const maxBy = Math.max(minBy, this.h - 165);
    const getMinX = (item) => {
      const overlapsRosterY = item.by + 16 > rosterTop && item.by - 20 < rosterBottom;
      return (overlapsRosterY ? rosterRight : 12) + item.tw / 2;
    };

    items.sort((a, b) => a.by - b.by || a.bx - b.bx);
    for (let pass = 0; pass < 10; pass++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          const reqX = (a.tw + b.tw) * 0.5 + 10;
          if (Math.abs(a.bx - b.bx) >= reqX) continue;
          const dy = b.by - a.by;
          if (Math.abs(dy) < minSepY) {
            const push = (minSepY - Math.abs(dy)) * 0.55;
            a.by = clamp(a.by - push, minBy, maxBy);
            b.by = clamp(b.by + push, minBy, maxBy);
            if (b.by - a.by < minSepY) {
              if (b.by >= maxBy - 1) a.by = clamp(b.by - minSepY, minBy, maxBy);
              else b.by = clamp(a.by + minSepY, minBy, maxBy);
            }
            // Re-clamp horizontal bounds after vertical shift (in case one entered/exited #fleetRoster Y band)
            a.bx = clamp(a.bx, getMinX(a), this.w - a.tw / 2 - 12);
            b.bx = clamp(b.bx, getMinX(b), this.w - b.tw / 2 - 12);
            // If still colliding vertically at viewport edge, nudge horizontally apart
            if (Math.abs(b.by - a.by) < minSepY && Math.abs(a.bx - b.bx) < reqX) {
              const hx = (reqX - Math.abs(a.bx - b.bx)) * 0.55;
              const dir = a.bx <= b.bx ? -1 : 1;
              a.bx = clamp(a.bx + dir * hx, getMinX(a), this.w - a.tw / 2 - 12);
              b.bx = clamp(b.bx - dir * hx, getMinX(b), this.w - b.tw / 2 - 12);
            }
            moved = true;
          }
        }
      }
      if (!moved) break;
    }

    for (const item of items) {
      this.drawFleetBannerAt(g, sim, item);
    }
  }

  drawFleetBannerAt(g, sim, { f, pal, label, tw, bx, by, anchorX, anchorY, selected }) {
    g.save();
    g.font = '700 11px Inter, system-ui, sans-serif';

    // Subtle leader tick connecting displaced banner to its true fleet position
    const shift = Math.hypot(bx - anchorX, by + 12 - anchorY);
    if (shift > 28) {
      g.strokeStyle = pal.border;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(anchorX, anchorY);
      g.lineTo(bx, by + (by < anchorY ? 12 : -16));
      g.stroke();
    }

    g.fillStyle = selected ? 'rgba(14, 34, 68, 0.92)' : pal.bg;
    g.strokeStyle = f.skillTimer > 0 ? '#f5cc6c' : (selected ? '#f5cc6c' : pal.border);
    g.lineWidth = selected || f.skillTimer > 0 ? 1.8 : 1.1;
    g.beginPath();
    g.roundRect(bx - tw / 2, by - 16, tw, 28, 6);
    g.fill();
    g.stroke();

    g.fillStyle = pal.text;
    g.textAlign = 'center';
    g.fillText(label, bx, by - 3);

    const bw = tw - 16;
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(bx - bw / 2, by + 3, bw, 3);
    g.fillStyle = pal.css;
    g.fillRect(bx - bw / 2, by + 3, bw * sim.fleetHpRatio(f), 3);

    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(bx - bw / 2, by + 7, bw, 2.5);
    g.fillStyle = '#f5cc6c';
    g.fillRect(bx - bw / 2, by + 7, bw * (f.morale / 100), 2.5);
    g.restore();
  }

  drawMinimap(sim, uiState) {
    const g = this.mctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mw = 216, mh = 132;
    if (this.minimap.width !== mw * dpr || this.minimap.height !== mh * dpr) {
      this.minimap.width = mw * dpr;
      this.minimap.height = mh * dpr;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sx = mw / sim.arena.w, sy = mh / sim.arena.h;
    const t = sim.time || 0;

    // Deep radar background + concentric tactical rings
    const bg = g.createRadialGradient(mw * 0.5, mh * 0.5, 4, mw * 0.5, mh * 0.5, mw * 0.6);
    bg.addColorStop(0, '#0a1830');
    bg.addColorStop(1, '#030712');
    g.fillStyle = bg;
    g.fillRect(0, 0, mw, mh);

    g.strokeStyle = 'rgba(82, 160, 240, 0.14)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(mw / 2, 0); g.lineTo(mw / 2, mh);
    g.moveTo(0, mh / 2); g.lineTo(mw, mh / 2);
    g.stroke();
    for (const r of [24, 48, 72]) {
      g.beginPath();
      g.ellipse(mw / 2, mh / 2, r * 1.15, r * 0.72, 0, 0, Math.PI * 2);
      g.stroke();
    }

    // Subtle rotating radar sweep beam
    const swAng = (t * 0.9) % (Math.PI * 2);
    g.save();
    g.strokeStyle = 'rgba(82, 214, 255, 0.24)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(mw / 2, mh / 2);
    g.lineTo(mw / 2 + Math.cos(swAng) * 120, mh / 2 + Math.sin(swAng) * 90);
    g.stroke();
    g.restore();

    // Hephaestus supply auras
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f) || !f.divisions.some((d) => d.alive && d.spec.repairRate)) continue;
      g.fillStyle = 'rgba(100, 245, 168, 0.08)';
      g.strokeStyle = 'rgba(100, 245, 168, 0.35)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(f.x * sx, f.y * sy, 420 * sx, 420 * sy, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }

    // Order lines (Move cyan, Attack crimson)
    g.save();
    g.lineWidth = 1;
    g.setLineDash([3, 3]);
    for (const f of sim.fleets) {
      if (f.faction !== 'eden' || !sim.fleetAlive(f)) continue;
      if (f.moveTarget) {
        g.strokeStyle = 'rgba(82, 214, 255, 0.65)';
        g.beginPath(); g.moveTo(f.x * sx, f.y * sy); g.lineTo(f.moveTarget.x * sx, f.moveTarget.y * sy); g.stroke();
      } else if (f.attackTargetId) {
        const tgt = sim.fleets.find((fl) => fl.id === f.attackTargetId && sim.fleetAlive(fl));
        if (tgt) {
          g.strokeStyle = 'rgba(255, 90, 136, 0.72)';
          g.beginPath(); g.moveTo(f.x * sx, f.y * sy); g.lineTo(tgt.x * sx, tgt.y * sy); g.stroke();
        }
      }
    }
    g.restore();

    // Live clash sparks from explosions
    for (const e of sim.explosions) {
      const a = Math.max(0, e.life / e.maxLife);
      g.fillStyle = `rgba(255, 224, 140, ${a * 0.9})`;
      g.beginPath();
      g.arc(e.x * sx, e.y * sy, 2 + (1 - a) * 5, 0, Math.PI * 2);
      g.fill();
    }

    // Directional fleet heading triangles & Fortress marker
    for (const f of sim.fleets) {
      if (!sim.fleetAlive(f)) continue;
      const pal = getFactionPalette(sim, f.faction);
      const x = f.x * sx, y = f.y * sy;
      const selected = uiState.selectedIds.includes(f.id);
      const isFort = f.divisions.some((d) => d.alive && d.spec.isFortressEntity);

      if (f.skillTimer > 0) {
        g.strokeStyle = 'rgba(245, 204, 108, 0.85)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(x, y, 7 + Math.sin(t * 9) * 2, 0, Math.PI * 2);
        g.stroke();
      }

      if (isFort) {
        g.save();
        g.translate(x, y);
        g.rotate(Math.PI / 4);
        g.fillStyle = pal.css;
        g.fillRect(-4, -4, 8, 8);
        g.strokeStyle = '#f5cc6c';
        g.lineWidth = 1.2;
        g.strokeRect(-5.5, -5.5, 11, 11);
        g.restore();
      } else {
        const ships = sim.fleetShips(f);
        const sz = clamp(4.2 + ships * 0.015, 4.2, 6.8);
        g.save();
        g.translate(x, y);
        g.rotate(f.yaw);
        g.fillStyle = pal.css;
        g.beginPath();
        g.moveTo(sz, 0);
        g.lineTo(-sz * 0.72, -sz * 0.62);
        g.lineTo(-sz * 0.35, 0);
        g.lineTo(-sz * 0.72, sz * 0.62);
        g.closePath();
        g.fill();
        if (selected) {
          g.strokeStyle = '#f5cc6c';
          g.lineWidth = 1.4;
          g.stroke();
        }
        g.restore();
      }
    }

    // Rotated camera viewport frustum & facing chevron
    const cx = this.cam.x * sx;
    const cy = this.cam.y * sy;
    const vw = (this.w / this.cam.zoom) * sx * 0.62;
    const vh = (this.h / this.cam.zoom) * sy * 0.62;
    g.save();
    g.translate(cx, cy);
    g.rotate(this.cam.yaw || 0);
    g.strokeStyle = 'rgba(245, 204, 108, 0.88)';
    g.lineWidth = 1.25;
    g.strokeRect(-vw / 2, -vh / 2, vw, vh);
    g.fillStyle = 'rgba(245, 204, 108, 0.92)';
    g.beginPath();
    g.moveTo(0, -vh / 2 - 4); g.lineTo(-4, -vh / 2 + 2); g.lineTo(4, -vh / 2 + 2);
    g.closePath(); g.fill();
    g.restore();
  }
}
