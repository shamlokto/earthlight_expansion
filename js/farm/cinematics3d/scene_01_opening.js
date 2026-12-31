import * as THREE from 'three';
import {
  loadTiledTex,
  loadGLBTemplate,
  placeGLB,
  attachHoe,
  buildColonyMegastructure,
  createEZTree,
  createVolumetricSunShafts,
} from './engine.js';

export const SCENE_01_OPENING = {
  id: 'opening',
  number: '01',
  name: 'Opening Cinematic',
  shortDesc: '3D Eden O’Neill colony dawn, sculpted crops, creek & bridge, walking Sato & seated cat',
  duration: 22.0,
  music: './art/farm/music/title.mp3',
  musicLabel: 'title.mp3',
  bloomStrength: 0.36,
  bloomThreshold: 1.24,
  warmth: 1.0,
  kicker: 'Earth Light · After the War',
  title: "Sato's Harvest",
  subtitle: "Captain Mira Sato handed in her bars and bought a neglected field on Eden's river terrace.",
  titleStart: 16.4,
  titleEnd: 22.0,
  techSummary:
    'Three.js r170 · 3D O’Neill cylinder + ribs + FBM Earth + shuttles · 15k wind grass · 88 real sculpted crop GLBs · Rigged walking Sato + natural seated cat · GLSL creek & bridge · HDR Bloom',
  beats: [
    { t: 0.0, label: '1 · Eden Colony Dawn' },
    { t: 5.5, label: '2 · Creek & Orchard Glide' },
    { t: 11.5, label: '3 · Mira Sato Arrives' },
    { t: 16.5, label: '4 · Hero Title Frame' },
  ],

  async build(scene) {
    scene.fog = new THREE.FogExp2(0xd8c6bc, 0.0033);

    // ---- Lighting ----
    scene.add(new THREE.HemisphereLight(0x8ec2f5, 0xb8865c, 1.08));
    const sunLight = new THREE.DirectionalLight(0xffcf92, 2.95);
    sunLight.position.set(-46, 28, -56);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 170;
    const sc = 42;
    sunLight.shadow.camera.left = -sc;
    sunLight.shadow.camera.right = sc;
    sunLight.shadow.camera.top = sc;
    sunLight.shadow.camera.bottom = -sc;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const ringFill = new THREE.DirectionalLight(0x7cb8ff, 0.72);
    ringFill.position.set(18, 48, 22);
    scene.add(ringFill);

    const houseLight = new THREE.PointLight(0xffb45c, 4.8, 16, 1.7);
    houseLight.position.set(12.2, 2.5, -10.5);
    scene.add(houseLight);

    // ---- 3D O'Neill Space Colony Megastructure + Volumetric Sun Shafts & EZ-Tree Grove ----
    const colony = buildColonyMegastructure(scene, 'dawn');
    const sunShafts = createVolumetricSunShafts(scene, {
      count: 5,
      origin: new THREE.Vector3(-10, 14, -28),
      color: 0xffdfaa,
      opacity: 0.065,
      spreadX: 34,
      length: 30,
      width: 5.5,
      tiltZ: 0.36,
    });

    // ---- Intentional Architectural Site Plan ----
    // Field: x in [-7.6, +2.8], z in [-16.0, +2.0] (100% flat, zero rocks/grass inside!)
    // Creek: x = 8.4 + sin(z * 0.09) * 0.7 (safely 5.6m+ east of crop border!)
    // Farmstead Courtyard: x in [10.5, 25.0], z in [-19.0, -1.0] (leveled flat yard!)
    const creekCenterX = (z) => 8.4 + Math.sin(z * 0.09 + 0.4) * 0.65;

    function terrainHeight(x, z) {
      // Keep entire farmstead terrace (field + path + creek banks + farmhouse courtyard) flat & grounded
      const inTerrace =
        Math.max(Math.max(-9.5 - x, x - 25.5), Math.max(-22.0 - z, z - 8.5), 0);
      const ramp = Math.min(inTerrace / 16, 1);
      const smooth = ramp * ramp * (3 - 2 * ramp);
      const hills =
        Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.04 - 0.3) * 4.2 +
        Math.sin(x * 0.09 - z * 0.07) * 1.6 +
        Math.max(0, (-z - 32) * 0.14);

      let creekCarve = 0;
      if (z > -26 && z < 8) {
        const cd = Math.abs(x - creekCenterX(z));
        if (cd < 2.1) {
          const k = 1 - cd / 2.1;
          creekCarve = -0.52 * k * k * (3 - 2 * k);
        }
      }
      return hills * smooth + creekCarve;
    }

    const grassTex = loadTiledTex('./art/farm/textures/grass_spring.webp', 30, 30);
    const soilTex = loadTiledTex('./art/farm/textures/soil_tilled.webp', 6, 10);
    const wetSoilTex = loadTiledTex('./art/farm/textures/soil_wet.webp', 6, 10);
    const cobbleTex = loadTiledTex('./art/farm/textures/cobble.webp', 3, 12);
    const woodTex = loadTiledTex('./art/farm/textures/plank_wall.webp', 4, 1);

    const groundGeo = new THREE.PlaneGeometry(240, 240, 144, 144);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      gPos.setY(i, terrainHeight(gPos.getX(i), gPos.getZ(i)));
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, color: 0xcfe0a6 })
    );
    ground.receiveShadow = true;
    scene.add(ground);

    // ---- Shimmering GLSL Irrigation Brook (strictly at x ~ 8.4) ----
    const waterGeo = new THREE.PlaneGeometry(3.3, 34, 16, 72);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    for (let i = 0; i < wPos.count; i++) {
      const lx = wPos.getX(i);
      const lz = wPos.getZ(i) - 9;
      wPos.setX(i, creekCenterX(lz) + lx);
      wPos.setZ(i, lz);
      wPos.setY(i, -0.14);
    }
    waterGeo.computeVertexNormals();
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.46, 0.24, -0.85).normalize() },
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vWorldPos;
        void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }
      `,
      fragmentShader: `
        uniform float uTime; uniform vec3 uSunDir;
        varying vec2 vUv; varying vec3 vWorldPos;
        void main() {
          float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float r1 = sin(vWorldPos.z * 3.8 + uTime * 3.2 + sin(vWorldPos.x * 5.0));
          float r2 = cos(vWorldPos.z * 6.4 - uTime * 2.4 + vWorldPos.x * 7.0);
          vec3 n = normalize(vec3((r1 + r2) * 0.08, 1.0, (r1 - r2) * 0.06));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(n, V), 0.0), 3.0);
          float spec = pow(max(dot(n, normalize(uSunDir + V)), 0.0), 96.0);
          vec3 col = mix(vec3(0.14, 0.34, 0.44), vec3(0.68, 0.84, 0.98), 0.32 + fresnel * 0.58);
          col += vec3(1.8, 1.45, 1.0) * spec * 1.4;
          float foam = smoothstep(0.45, 0.95, r1 * 0.5 + 0.5) * (1.0 - smoothstep(0.08, 0.28, min(vUv.x, 1.0 - vUv.x)));
          col = mix(col, vec3(0.95, 0.98, 1.0), foam * 0.42);
          gl_FragColor = vec4(col, edge * 0.86);
        }
      `,
    });
    scene.add(new THREE.Mesh(waterGeo, waterMat));

    // ---- Sculpted Organic Raised Farmland Beds (x: -7.6 .. +2.8, z: -16.0 .. +2.0) ----
    const fieldGroup = new THREE.Group();
    scene.add(fieldGroup);

    const plotBase = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 18.0),
      new THREE.MeshStandardMaterial({ map: wetSoilTex, roughness: 0.88, color: 0x5c4433 })
    );
    plotBase.rotation.x = -Math.PI / 2;
    plotBase.position.set(-2.4, 0.015, -7.0);
    plotBase.receiveShadow = true;
    fieldGroup.add(plotBase);

    function makeMoundGeometry(width, height, length) {
      const g = new THREE.PlaneGeometry(width, length, 10, 40);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        const nx = x / (width * 0.5), nz = z / (length * 0.5);
        const archX = Math.max(0, 1 - nx * nx);
        const endTaper = Math.min(1, (1 - Math.abs(nz)) * 8.5);
        const clod = Math.sin(x * 18 + z * 6.5) * 0.016 + Math.cos(z * 11 - x * 9) * 0.012;
        p.setY(i, Math.pow(archX, 0.72) * Math.max(0, endTaper) * height + clod * archX);
      }
      g.computeVertexNormals();
      return g;
    }

    const moundGeo = makeMoundGeometry(0.92, 0.20, 15.2);
    const moundMat = new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.92, color: 0x765640 });
    const timberMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.86, color: 0x9b7451 });

    // Clean timber garden border with corner posts
    const borders = [
      { w: 10.6, h: 0.16, d: 0.16, x: -2.4, z: -16.0 },
      { w: 10.6, h: 0.16, d: 0.16, x: -2.4, z: 2.0 },
      { w: 0.16, h: 0.16, d: 18.1, x: -7.6, z: -7.0 },
      { w: 0.16, h: 0.16, d: 18.1, x: 2.8, z: -7.0 },
    ];
    for (const b of borders) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), timberMat);
      m.position.set(b.x, b.h * 0.5, b.z);
      m.castShadow = true;
      m.receiveShadow = true;
      fieldGroup.add(m);
    }

    const ROW_XS = [-6.4, -5.2, -4.0, -2.8, -1.6, -0.4, 0.8, 2.0];
    for (const rx of ROW_XS) {
      const mound = new THREE.Mesh(moundGeo, moundMat);
      mound.position.set(rx, 0.01, -7.0);
      mound.castShadow = true;
      mound.receiveShadow = true;
      fieldGroup.add(mound);
    }

    // Clean cobble stepping stones curving from Sato's field gate to the bridge entrance
    const stoneMat = new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.9, color: 0xc8c0b4 });
    const stepPoints = [
      [3.8, 2.2], [4.3, 1.0], [4.7, -0.2], [5.1, -1.5], [5.4, -2.8], [5.8, -4.1], [6.2, -5.3],
      [10.2, -6.4], [11.2, -7.2], [12.0, -8.3],
    ];
    for (let i = 0; i < stepPoints.length; i++) {
      const [sx, sz] = stepPoints[i];
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 8), stoneMat);
      st.position.set(sx, terrainHeight(sx, sz) + 0.02, sz);
      st.rotation.y = i * 1.1;
      st.receiveShadow = true;
      scene.add(st);
    }

    // ---- 15,000 Instanced Wind-Swaying Grass Blades (strictly outside field, creek & courtyard) ----
    const GRASS_COUNT = 15000;
    const bladeGeo = new THREE.PlaneGeometry(0.11, 0.56, 1, 3);
    bladeGeo.translate(0, 0.28, 0);
    const grassMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFogColor: { value: new THREE.Color(0xd8c6bc) },
        uFogDensity: { value: 0.0033 },
      },
      vertexShader: `
        uniform float uTime;
        varying float vH; varying float vRand; varying float vFogDepth;
        void main() {
          vH = uv.y;
          vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vRand = fract(sin(dot(worldBase.xz, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 p = position;
          p.x *= (1.0 - vH * 0.88);
          float wave = sin(uTime * 2.2 + worldBase.x * 0.26 + worldBase.z * 0.22 + vRand * 3.14);
          float gust = sin(uTime * 0.9 + worldBase.x * 0.09 - worldBase.z * 0.11) * 0.5 + 0.5;
          float bend = (wave * 0.17 + gust * 0.14) * vH * vH;
          p.x += bend; p.z += bend * 0.55;
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uFogColor; uniform float uFogDensity;
        varying float vH; varying float vRand; varying float vFogDepth;
        void main() {
          vec3 col = mix(vec3(0.11, 0.25, 0.10), mix(vec3(0.36, 0.58, 0.20), vec3(0.64, 0.70, 0.28), vRand), vH);
          col += vec3(0.18, 0.13, 0.04) * pow(vH, 2.6);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          gl_FragColor = vec4(mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0)), 1.0);
        }
      `,
    });

    const grassMesh = new THREE.InstancedMesh(bladeGeo, grassMat, GRASS_COUNT);
    const dummy = new THREE.Object3D();
    let gIdx = 0, seed = 4242;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    while (gIdx < GRASS_COUNT) {
      const gx = (rand() - 0.5) * 108;
      const gz = (rand() - 0.5) * 108 - 12;
      const inField = gx > -8.2 && gx < 3.4 && gz > -16.6 && gz < 2.8;
      const inPath = gx > 3.2 && gx < 6.8 && gz > -6.5 && gz < 2.9;
      const inCreek = gz > -26 && gz < 8 && Math.abs(gx - creekCenterX(gz)) < 2.0;
      const inYard = gx > 10.2 && gx < 17.0 && gz > -14.0 && gz < -6.5;
      if (inField || inPath || inCreek || inYard) continue;
      dummy.position.set(gx, terrainHeight(gx, gz) - 0.02, gz);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.16);
      dummy.scale.set(0.8 + rand() * 0.5, 0.65 + rand() * 1.15, 1);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(gIdx++, dummy.matrix);
    }
    grassMesh.instanceMatrix.needsUpdate = true;
    scene.add(grassMesh);

    // ---- Morning Mist & Drifting Cherry Petals ----
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = mistCanvas.height = 256;
    const mctx = mistCanvas.getContext('2d');
    const mg = mctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    mg.addColorStop(0, 'rgba(255, 238, 222, 0.25)');
    mg.addColorStop(0.55, 'rgba(255, 226, 204, 0.09)');
    mg.addColorStop(1, 'rgba(255, 226, 204, 0.0)');
    mctx.fillStyle = mg; mctx.fillRect(0, 0, 256, 256);
    const mistTex = new THREE.CanvasTexture(mistCanvas);
    mistTex.colorSpace = THREE.SRGBColorSpace;
    const mistPlanes = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(18 + rand() * 14, 3.8 + rand() * 2.2),
        new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.34 + rand() * 0.2 })
      );
      const mx = (rand() - 0.5) * 62, mz = -12 - rand() * 40;
      m.position.set(mx, terrainHeight(mx, mz) + 1.2 + rand() * 1.1, mz);
      m.userData = { baseX: mx, phase: rand() * 6.28 };
      scene.add(m);
      mistPlanes.push(m);
    }

    const PETAL_COUNT = 240;
    const petals = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.10, 0.075),
      new THREE.MeshBasicMaterial({ color: 0xffd7e2, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
      PETAL_COUNT
    );
    const petalData = [];
    for (let i = 0; i < PETAL_COUNT; i++) {
      petalData.push({
        x: (rand() - 0.5) * 34, y: 0.5 + rand() * 9.5, z: -24 + rand() * 32,
        vx: 0.55 + rand() * 0.7, vy: -0.18 - rand() * 0.2, vz: 0.15 + rand() * 0.3,
        ph: rand() * 6.28, sp: 1.5 + rand() * 2.4,
      });
    }
    scene.add(petals);

    // ---- Load Real Game GLBs (Strictly Audited Site-Plan Coordinates!) ----
    const gY = (x, z) => terrainHeight(x, z);
    const satoJob = placeGLB(scene, './art/farm/models/sato.glb', {
      x: -1.6, y: gY(-1.6, 6.8), z: 6.8, height: 1.66, rotY: Math.PI, rig: true,
    });
    // Cat is a SEATED model: perch it cleanly on the warm sunny timber garden border beside Sato's arrival spot!
    const catJob = placeGLB(scene, './art/farm/models/cat.glb', {
      x: 0.55, y: 0.16, z: 2.0, height: 0.42, rotY: Math.PI * 0.55,
    });

    const propJobs = [
      // Farmstead courtyard (east of the creek, x >= 10.5)
      placeGLB(scene, './art/farm/models/farmhouse.glb', { x: 13.8, y: 0, z: -10.6, height: 5.4, rotY: -0.62 }),
      placeGLB(scene, './art/farm/models/rocking_chair.glb', { x: 12.1, y: 0, z: -9.5, height: 1.0, rotY: -0.9 }),
      placeGLB(scene, './art/farm/models/flower_bed.glb', { x: 12.3, y: 0, z: -12.2, height: 0.52, rotY: -0.62 }),
      placeGLB(scene, './art/farm/models/well.glb', { x: 10.8, y: 0, z: -7.5, height: 2.0, rotY: 0.35 }),
      placeGLB(scene, './art/farm/models/workbench.glb', { x: 15.2, y: 0, z: -13.6, height: 1.15, rotY: -0.6 }),
      placeGLB(scene, './art/farm/models/barn.glb', { x: 20.4, y: 0, z: -17.5, height: 6.4, rotY: -0.35 }),
      placeGLB(scene, './art/farm/models/silo.glb', { x: 24.4, y: 0, z: -18.5, height: 8.5, rotY: 0.2 }),
      placeGLB(scene, './art/farm/models/water_tank.glb', { x: 18.0, y: 0, z: -12.5, height: 3.3, rotY: 0.3 }),
      placeGLB(scene, './art/farm/models/greenhouse_ruin.glb', { x: 14.2, y: 0, z: -1.8, height: 3.0, rotY: -0.62 }),

      // Bridge spanning cleanly over the creek at z = -6.0
      placeGLB(scene, './art/farm/models/bridge.glb', { x: creekCenterX(-6.0), y: -0.04, z: -6.0, height: 1.15, rotY: Math.PI / 2 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: 6.3, y: 0, z: -4.2, height: 3.1, rotY: 0 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: 11.1, y: 0, z: -10.2, height: 3.1, rotY: 0 }),

      // Small natural riverbank stones strictly along outer creek banks (NEVER near crops or bridge!)
      ...[-15.5, -11.5, -1.8, 2.2].map((rz, idx) =>
        placeGLB(scene, './art/farm/models/rock.glb', {
          x: creekCenterX(rz) + (idx % 2 ? 1.6 : -1.55),
          y: gY(creekCenterX(rz) + (idx % 2 ? 1.6 : -1.55), rz) - 0.04,
          z: rz,
          height: 0.38 + (idx % 2) * 0.14,
          rotY: idx * 1.6,
        })
      ),
      ...[-14.5, -9.8, -0.5, 3.2].map((bz, idx) =>
        placeGLB(scene, './art/farm/models/bush.glb', {
          x: creekCenterX(bz) + (idx % 2 ? -1.85 : 1.9),
          y: gY(creekCenterX(bz) + (idx % 2 ? -1.85 : 1.9), bz),
          z: bz,
          height: 0.85 + (idx % 2) * 0.22,
          rotY: idx * 2.0,
        })
      ),

      // Garden edge & west fence (strictly outside crop beds!)
      placeGLB(scene, './art/farm/models/scarecrow.glb', { x: -7.9, y: 0, z: -7.5, height: 1.85, rotY: 0.45 }),
      placeGLB(scene, './art/farm/models/signpost.glb', { x: -8.3, y: 0, z: 2.3, height: 1.65, rotY: 0.35 }),
      placeGLB(scene, './art/farm/models/crate.glb', { x: 3.45, y: 0, z: 0.15, height: 0.62, rotY: 0.25 }),
      placeGLB(scene, './art/farm/models/crate.glb', { x: 3.55, y: 0, z: -0.60, height: 0.52, rotY: -0.35 }),
      ...[-15, -12, -9, -6, -3, 0].map((fz) =>
        placeGLB(scene, './art/farm/models/fence.glb', { x: -8.6, y: 0, z: fz, height: 1.05, rotY: Math.PI / 2 })
      ),
      placeGLB(scene, './art/farm/models/sunflower.glb', { x: -8.1, y: 0, z: -1.5, height: 1.55, rotY: 0.3 }),
      placeGLB(scene, './art/farm/models/sunflower.glb', { x: -8.1, y: 0, z: -2.5, height: 1.38, rotY: -0.2 }),
      placeGLB(scene, './art/farm/models/flowers.glb', { x: -5.4, y: 0, z: 2.55, height: 0.44, rotY: 1.8 }),
      placeGLB(scene, './art/farm/models/flowers.glb', { x: 2.3, y: 0, z: 2.55, height: 0.44, rotY: 0.4 }),

      // Retired Pallas shuttle on west meadow clearing
      placeGLB(scene, './art/farm/models/pallas_unarmed.glb', { x: -18.5, y: gY(-18.5, -23.5), z: -23.5, height: 4.9, rotY: 0.62 }),

      // Orchard & windbreak trees
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: -11.8, y: gY(-11.8, -13.5), z: -13.5, height: 6.8, rotY: 0.5 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: -14.5, y: gY(-14.5, -3.5), z: -3.5, height: 6.1, rotY: 2.1 }),
      placeGLB(scene, './art/farm/models/fruit_tree_cherry.glb', { x: 18.2, y: 0, z: -7.0, height: 5.9, rotY: 1.1 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 6.8, y: gY(6.8, -22.5), z: -22.5, height: 7.4, rotY: 3.2 }),
      placeGLB(scene, './art/farm/models/tree.glb', { x: -9.5, y: gY(-9.5, -25.0), z: -25.0, height: 7.5, rotY: 0.8 }),
      placeGLB(scene, './art/farm/models/fruit_tree_peach.glb', { x: 13.5, y: 0, z: 2.8, height: 5.2, rotY: 2.5 }),

      // Distant hillside Eden colony village + grazing cows
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: -13.0, y: gY(-13.0, -44.0), z: -44.0, height: 6.2, rotY: 0.35 }),
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: -3.5, y: gY(-3.5, -47.0), z: -47.0, height: 6.5, rotY: 0.12 }),
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: 7.5, y: gY(7.5, -45.0), z: -45.0, height: 6.0, rotY: -0.25 }),
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: 18.0, y: gY(18.0, -42.0), z: -42.0, height: 6.4, rotY: -0.42 }),
      placeGLB(scene, './art/farm/models/tree.glb', { x: -8.5, y: gY(-8.5, -43.0), z: -43.0, height: 7.8, rotY: 1.1 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 2.0, y: gY(2.0, -45.0), z: -45.0, height: 7.5, rotY: 2.4 }),
      placeGLB(scene, './art/farm/models/cow.glb', { x: -13.5, y: gY(-13.5, -19.5), z: -19.5, height: 1.45, rotY: 0.8 }),
      placeGLB(scene, './art/farm/models/cow_brown.glb', { x: -10.8, y: gY(-10.8, -21.5), z: -21.5, height: 1.40, rotY: -0.6 }),
    ];

    const rowCrops = [
      { url: './art/farm/models/crop_sunflower.glb', h: 0.90 },
      { url: './art/farm/models/crop_tulip.glb', h: 0.44 },
      { url: './art/farm/models/crop_cabbage.glb', h: 0.38 },
      { url: './art/farm/models/crop_turnip.glb', h: 0.42 },
      { url: './art/farm/models/crop_carrot.glb', h: 0.40 },
      { url: './art/farm/models/crop_strawberry.glb', h: 0.38 },
      { url: './art/farm/models/crop_cosmos.glb', h: 0.50 },
      { url: './art/farm/models/crop_pumpkin.glb', h: 0.44 },
    ];

    const [sato, cat] = await Promise.all([
      satoJob,
      catJob,
      ...propJobs,
      ...rowCrops.map((c) => loadGLBTemplate(c.url)),
    ]);
    attachHoe(sato);

    // Plant 88 real sculpted 3D crops along the 8 organic rows
    const cropAnimNodes = [];
    for (let r = 0; r < ROW_XS.length; r++) {
      const rx = ROW_XS[r], spec = rowCrops[r];
      const tmpl = await loadGLBTemplate(spec.url);
      if (!tmpl) continue;
      const b = new THREE.Box3().setFromObject(tmpl);
      const sz = new THREE.Vector3(), ct = new THREE.Vector3();
      b.getSize(sz); b.getCenter(ct);
      const baseScale = spec.h / Math.max(sz.y, 0.001);
      for (let s = 0; s < 11; s++) {
        const cz = -13.8 + s * 1.35 + Math.sin(r * 5 + s * 2.7) * 0.08;
        const clone = tmpl.clone(true);
        clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        const scF = baseScale * (0.86 + 0.28 * ((s * 3 + r) % 4) / 3);
        clone.scale.setScalar(scF);
        clone.position.set(-ct.x * scF, -b.min.y * scF, -ct.z * scF);
        const node = new THREE.Group();
        node.add(clone);
        node.position.set(rx + Math.sin(s * 4 + r) * 0.05, 0.18, cz);
        node.rotation.y = (r * 1.3 + s * 2.1) % 6.28;
        node.userData.phase = r * 0.9 + s * 0.65;
        fieldGroup.add(node);
        cropAnimNodes.push(node);
      }
    }

    // Add EZ-Tree procedural branching trees along the distant hillside & orchard perimeter
    const ezSpecs = [
      { seed: 11, x: -20, z: -36, h: 9.2, style: 'blossom' },
      { seed: 12, x: -6, z: -39, h: 8.6, style: 'emerald' },
      { seed: 13, x: 11, z: -38, h: 9.0, style: 'blossom' },
      { seed: 14, x: 25, z: -34, h: 9.5, style: 'emerald' },
      { seed: 15, x: -26, z: -20, h: 8.8, style: 'blossom' },
    ];
    for (const e of ezSpecs) {
      scene.add(createEZTree({ seed: e.seed, height: e.h, style: e.style, x: e.x, y: gY(e.x, e.z), z: e.z }));
    }

    // ---- Camera Spline ----
    const camPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-18, 12.0, -22),
      new THREE.Vector3(-3.5, 5.2, -13),
      new THREE.Vector3(6.8, 2.3, -2.0),
      new THREE.Vector3(2.8, 1.68, 6.4),
      new THREE.Vector3(-0.3, 1.68, 7.7),
      new THREE.Vector3(-0.5, 1.88, 8.7),
    ]);
    const camLookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2, 26.0, -72),
      new THREE.Vector3(9.5, 2.6, -9.5), // Farmhouse, bridge & creek cleanly in view!
      new THREE.Vector3(-1.0, 1.15, 2.4),
      new THREE.Vector3(-0.95, 1.15, 2.85),
      new THREE.Vector3(0.4, 3.2, -26),
      new THREE.Vector3(0.4, 4.4, -28),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        colony.update(timeSec);
        sunShafts.update(timeSec);
        grassMat.uniforms.uTime.value = timeSec;
        waterMat.uniforms.uTime.value = timeSec;

        for (const cn of cropAnimNodes) {
          cn.rotation.z = Math.sin(timeSec * 1.9 + cn.userData.phase) * 0.04;
        }
        for (const m of mistPlanes) {
          m.position.x = m.userData.baseX + Math.sin(timeSec * 0.14 + m.userData.phase) * 3.6;
          m.lookAt(camera.position.x, m.position.y, camera.position.z);
        }
        for (let i = 0; i < PETAL_COUNT; i++) {
          const p = petalData[i];
          const px = ((p.x + timeSec * p.vx + 17) % 34) - 17;
          const py = ((p.y + timeSec * p.vy + 10) % 10) + 0.35;
          const pz = ((p.z + timeSec * p.vz + 24) % 32) - 24;
          dummy.position.set(px, py + Math.sin(timeSec * p.sp + p.ph) * 0.22, pz);
          dummy.rotation.set(timeSec * p.sp, timeSec * (p.sp * 0.7) + p.ph, p.ph);
          dummy.scale.setScalar(1.0);
          dummy.updateMatrix();
          petals.setMatrixAt(i, dummy.matrix);
        }
        petals.instanceMatrix.needsUpdate = true;

        // Mira Sato walks cleanly up to the Hollin garden border (2.0..13.5s), then pauses & looks up
        if (sato) {
          const wf = Math.min(Math.max((timeSec - 2.0) / 11.5, 0), 1);
          const sw = wf * wf * (3 - 2 * wf);
          const walking = timeSec > 2.0 && timeSec < 13.5;
          const fade = walking
            ? Math.sin(Math.min(wf * 6, 1) * Math.PI * 0.5) * Math.sin(Math.min((1 - wf) * 6, 1) * Math.PI * 0.5)
            : 0;
          const sx = THREE.MathUtils.lerp(-1.6, -0.95, sw);
          const sz = THREE.MathUtils.lerp(6.8, 2.85, sw);
          const bob = Math.abs(Math.sin(timeSec * 5.6)) * 0.04 * fade + Math.sin(timeSec * 2.1) * 0.01 * (1 - fade);
          sato.position.set(sx, gY(sx, sz) + bob, sz);
          sato.rotation.y = Math.PI + Math.sin(timeSec * 0.45) * 0.03 * (1 - fade);
          const limbs = sato.userData.limbs;
          if (limbs) {
            const stride = Math.sin(timeSec * 5.6) * 0.45 * fade;
            limbs.L.rotation.x = stride;
            limbs.R.rotation.x = -stride;
            limbs.A.rotation.x = -stride * 0.68;
            limbs.B.rotation.x = stride * 0.5 - 0.14 * (1 - fade);
            limbs.A.rotation.z = 0.52;
            limbs.B.rotation.z = -0.48;
            const lookSide = (1 - fade) * Math.sin(Math.max(0, timeSec - 13.5) * 0.6) * 0.22;
            const gazeUp = (1 - fade) * THREE.MathUtils.smoothstep(timeSec, 15.0, 18.0) * -0.14;
            limbs.head.rotation.y = lookSide;
            limbs.head.rotation.x = gazeUp + Math.sin(timeSec * 1.6) * 0.02;
          }
        }

        // Seated Cat: calm, natural cat perched on the warm wooden garden border — NO hopping/sliding!
        // Watches Sato walk up (turning smoothly toward her), then turns gently to look out at the horizon with her
        if (cat) {
          const turnToHorizon = THREE.MathUtils.smoothstep(timeSec, 12.2, 15.2);
          const baseYaw = THREE.MathUtils.lerp(Math.PI * 0.58, Math.PI * 0.96, turnToHorizon);
          cat.position.set(0.55, 0.16, 2.0);
          cat.rotation.y = baseYaw + Math.sin(timeSec * 0.85) * 0.05;
          cat.rotation.x = 0;
          cat.rotation.z = Math.sin(timeSec * 1.3) * 0.015;
          const breath = 1.0 + Math.sin(timeSec * 2.4) * 0.018;
          cat.scale.set(1.0, breath, 1.0);
        }

        houseLight.intensity = 4.4 + Math.sin(timeSec * 5.2) * 0.35 + Math.sin(timeSec * 11.3) * 0.18;

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 22.0, 0), 1);
          const eased = u < 0.85 ? (u / 0.85) * 0.92 : 0.92 + ((u - 0.85) / 0.15) * 0.08;
          camera.position.copy(camPosCurve.getPoint(eased));
          camera.lookAt(camLookCurve.getPoint(eased));
        }
      },
    };
  },
};
