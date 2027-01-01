import * as THREE from 'three';
import {
  placeGLB,
  placeMech,
  earthCalderaHeight,
  buildEarthCalderaLandscape,
  buildProjectExodusBoss,
  createForkedLightning,
  createCurlSmokePlume,
} from './engine.js';

export const SCENE_02_BOSS_INTRO = {
  id: 'boss_intro',
  number: '02',
  name: 'Final Boss Intro',
  shortDesc: 'Earth Area 30 · Wide caldera wasteland, Hyperion Kai / Pallas mech drop-in & collared Project Exodus awakening',
  duration: 18.0,
  music: './art/farm/music/ruins.mp3',
  musicLabel: 'ruins.mp3',
  bloomStrength: 0.52,
  bloomThreshold: 1.08,
  warmth: 0.35,
  kicker: 'Earth · Area 30 · Final Encounter',
  title: 'Project Exodus',
  subtitle: 'Inside the irradiated caldera, Sato’s mech locks onto the awakening collared titan of the Old World.',
  titleStart: 13.4,
  titleEnd: 18.0,
  variantLabel: 'Sato’s Mech',
  variants: [
    { id: 'hyperion_kai', label: 'Hyperion Kai (HU-SN9K)' },
    { id: 'hyperion', label: 'Hyperion (HU-SN7)' },
    { id: 'pallas', label: 'Pallas HU' },
  ],
  techSummary:
    'Three.js r170 · Wide-angle Earth Area 30 caldera landscape (shared with Outro) · Hyperion Kai / Pallas mech (Sato never steps out on Earth) · Articulated 3-ring Project Exodus Titan · Lightning storm sky & swirling ash · HDR Bloom',
  beats: [
    { t: 0.0, label: '1 · Caldera Panorama' },
    { t: 4.6, label: '2 · Mech Drop-In' },
    { t: 9.4, label: '3 · Collar Ignition' },
    { t: 13.5, label: '4 · Project Exodus' },
  ],

  async build(scene, variant) {
    const mechType = (variant && variant.id) || 'hyperion';
    scene.fog = new THREE.FogExp2(0x1b1224, 0.0068);

    // ---- Dramatic Storm & Reactor Lighting ----
    scene.add(new THREE.HemisphereLight(0x5a407a, 0x2a1824, 0.95));
    const stormKey = new THREE.DirectionalLight(0xc8b2ff, 1.55);
    stormKey.position.set(-34, 42, 28);
    stormKey.castShadow = true;
    stormKey.shadow.mapSize.set(2048, 2048);
    stormKey.shadow.camera.left = -45;
    stormKey.shadow.camera.right = 45;
    stormKey.shadow.camera.top = 45;
    stormKey.shadow.camera.bottom = -45;
    scene.add(stormKey);

    const coreLight = new THREE.PointLight(0xb84dff, 26, 60, 1.4);
    coreLight.position.set(0, 9.5, -18);
    scene.add(coreLight);

    const thrusterLight = new THREE.PointLight(mechType === 'hyperion_kai' ? 0x54f2ff : mechType === 'hyperion' ? 0x56ffa8 : 0x58c4ff, 16, 26, 1.5);
    thrusterLight.position.set(-3.5, 4.0, 6.5);
    scene.add(thrusterLight);

    const lightningLight = new THREE.DirectionalLight(0xe5dcff, 0);
    lightningLight.position.set(24, 55, -30);
    scene.add(lightningLight);

    // ---- Custom GLSL Irradiated Storm Sky Dome ----
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uFlash; varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
        }
        float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.05; a*=0.5; } return v; }
        void main(){
          vec3 d = normalize(vDir);
          float y = clamp(d.y, 0.0, 1.0);
          vec3 low = vec3(0.24, 0.11, 0.24);
          vec3 mid = vec3(0.09, 0.06, 0.16);
          vec3 top = vec3(0.03, 0.02, 0.07);
          vec3 col = mix(low, mid, smoothstep(0.0, 0.35, y));
          col = mix(col, top, smoothstep(0.3, 0.85, y));
          vec2 uv = d.xz / (y + 0.22) * 1.4 + vec2(uTime * 0.035, -uTime * 0.02);
          float c = fbm(uv);
          float ridge = smoothstep(0.42, 0.78, c);
          col = mix(col, vec3(0.42, 0.16, 0.48), ridge * 0.55);
          col += vec3(0.75, 0.65, 1.15) * uFlash * smoothstep(0.45, 0.85, c) * (1.0 - y * 0.5);
          float hor = exp(-abs(d.y - 0.03) * 16.0) * smoothstep(-0.2, 0.9, -d.z);
          col += vec3(0.65, 0.22, 0.85) * hor * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(360, 40, 28), skyMat));

    // ---- Shared Earth Area 30 Caldera Landscape + Project Exodus Boss ----
    const { crackRing } = await buildEarthCalderaLandscape(scene, 'storm');
    const { bossGroup, collarRings, eyeCore, plume } = buildProjectExodusBoss(scene, { damaged: false });

    // ---- Swirling Ash & Violet Spark Particles ----
    const ASH_N = 320;
    const ashMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xd9a8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
      ASH_N
    );
    const ashData = [];
    const dummy = new THREE.Object3D();
    let sd = 9001;
    const rand = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < ASH_N; i++) {
      ashData.push({
        a: rand() * 6.28, r: 6 + rand() * 34, y: rand() * 22,
        vy: 0.8 + rand() * 1.8, va: 0.22 + rand() * 0.5,
      });
    }
    scene.add(ashMesh);

    // ---- Sato's Mech (Hyperion Kai or Pallas — NEVER on foot!) + Escort Drones ----
    const mechX = -4.2;
    const mechZ = 1.8;
    const mechGroundY = earthCalderaHeight(mechX, mechZ);

    const [mech, droneA, droneB] = await Promise.all([
      placeMech(scene, mechType, { x: mechX, y: mechGroundY + 14.0, z: mechZ, height: 3.8, rotY: Math.PI - 0.16 }),
      placeGLB(scene, './art/farm/models/drone.glb', { x: -8.5, y: 11.0, z: -14.0, height: 1.6, rotY: 0.5 }),
      placeGLB(scene, './art/farm/models/drone_swarm.glb', { x: 9.0, y: 12.0, z: -15.0, height: 2.0, rotY: -0.5 }),
    ]);

    // Thruster exhaust cones beneath Sato's mech during drop-in landing
    const thrustMat = new THREE.MeshBasicMaterial({
      color: mechType === 'hyperion_kai' ? new THREE.Color(0.55, 2.2, 2.8) : mechType === 'hyperion' ? new THREE.Color(0.6, 2.4, 1.5) : new THREE.Color(0.6, 1.8, 3.0),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const thrustCone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.0, 12, 1, true), thrustMat);
    thrustCone.position.set(0, -1.2, -0.35);
    if (mech) mech.add(thrustCone);

    // Tool 3 & 4 VFX: 3D Forked Lightning Bolts + Curl-Advected Caldera Ash/Smoke Plume
    const lightning = createForkedLightning(scene, 0xd8b8ff);
    const smokePlume = createCurlSmokePlume(scene, {
      count: 26,
      origin: new THREE.Vector3(0, earthCalderaHeight(0, -18) + 1.5, -18),
      spread: 26,
      height: 20,
      color: 0x6f4c8a,
      opacity: 0.24,
      speed: 1.5,
    });

    // ---- Zoomed-Out Wide Landscape Camera Path ----
    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(28, 16.5, 30),
      new THREE.Vector3(14, 11.2, 28),
      new THREE.Vector3(-13, 8.4, 24),
      new THREE.Vector3(-2.0, 7.4, 25.5),
      new THREE.Vector3(1.5, 8.6, 28.5),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 5.5, -15),
      new THREE.Vector3(-3.0, 4.2, 0.0),
      new THREE.Vector3(-1.5, 5.0, -10.0),
      new THREE.Vector3(-0.6, 5.4, -14),
      new THREE.Vector3(-0.4, 6.0, -14),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        const flash = Math.pow(Math.max(0, Math.sin(timeSec * 1.7) * Math.sin(timeSec * 7.3)), 14.0);
        skyMat.uniforms.uTime.value = timeSec;
        skyMat.uniforms.uFlash.value = flash;
        lightningLight.intensity = flash * 4.8;
        lightning.update(timeSec, flash, 0, -18);
        smokePlume.update(camera, timeSec);

        // Hyperion Kai / Pallas drops into the caldera with thrusters firing, then lands & locks onto Boss
        if (mech) {
          const drop = THREE.MathUtils.smoothstep(timeSec, 1.8, 6.8);
          const hover = Math.sin(timeSec * 4.0) * 0.14 * (1 - drop);
          const my = THREE.MathUtils.lerp(mechGroundY + 14.0, mechGroundY, drop) + hover;
          const brace = THREE.MathUtils.smoothstep(timeSec, 8.6, 11.2);
          mech.position.set(mechX, my, mechZ - brace * 0.6);
          mech.rotation.x = (1 - drop) * 0.14 - brace * 0.05;
          const thrustVis = Math.max(0, 1 - THREE.MathUtils.smoothstep(timeSec, 6.4, 7.5));
          thrustCone.visible = thrustVis > 0.02;
          thrustCone.scale.set(0.7 + thrustVis * 0.4, 0.5 + thrustVis * 1.1 + Math.sin(timeSec * 32) * 0.12, 0.7 + thrustVis * 0.4);
          thrusterLight.position.set(mechX, my + 0.8, mechZ);
          thrusterLight.intensity = thrustVis * (18 + Math.sin(timeSec * 28) * 4) + 3.5;

          if (mech.userData.kit && mech.userData.kit.userData.halo) {
            mech.userData.kit.userData.halo.rotation.z = timeSec * 1.2;
            mech.userData.kit.userData.haloIn.rotation.z = -timeSec * 1.8;
          }
          if (mech.userData.onUpdate) mech.userData.onUpdate(0.016, timeSec, mech);
        }

        // Project Exodus awakening & spinning violet collar rings
        const wake = THREE.MathUtils.smoothstep(timeSec, 8.0, 12.6);
        const bossBaseY = earthCalderaHeight(0, -18);
        bossGroup.position.y = bossBaseY + THREE.MathUtils.lerp(-3.2, 0.0, wake) + Math.sin(timeSec * 1.4) * 0.4 * wake;
        collarRings[0].rotation.z = timeSec * (0.6 + wake * 1.8);
        collarRings[0].rotation.y = Math.sin(timeSec * 0.8) * 0.45;
        collarRings[1].rotation.z = -timeSec * (0.4 + wake * 1.3);
        collarRings[1].rotation.x = -0.34 + Math.cos(timeSec * 0.7) * 0.35;
        collarRings[2].rotation.y = timeSec * (0.3 + wake * 0.9);
        eyeCore.scale.setScalar(0.85 + wake * 0.35 + Math.sin(timeSec * 8.0) * 0.08);
        plume.scale.set(0.4 + wake * 0.8, 0.2 + wake * 0.95, 0.4 + wake * 0.8);
        coreLight.intensity = 12 + wake * 26 + Math.sin(timeSec * 9.0) * 4;
        crackRing.scale.setScalar(0.9 + wake * 0.25 + Math.sin(timeSec * 4) * 0.04);

        if (droneA) {
          droneA.position.set(Math.cos(timeSec * 0.9) * 11.5, 11.0 + Math.sin(timeSec * 2.1) * 0.9, -18 + Math.sin(timeSec * 0.9) * 10.0);
          droneA.rotation.y = -timeSec * 0.9;
        }
        if (droneB) {
          droneB.position.set(Math.cos(timeSec * 0.7 + 2.8) * 13.0, 12.6 + Math.cos(timeSec * 1.8) * 1.0, -18 + Math.sin(timeSec * 0.7 + 2.8) * 11.0);
          droneB.rotation.y = -timeSec * 0.7;
        }

        for (let i = 0; i < ASH_N; i++) {
          const a = ashData[i];
          const ang = a.a + timeSec * a.va;
          const y = (a.y + timeSec * a.vy) % 22;
          dummy.position.set(Math.cos(ang) * a.r, y, -14 + Math.sin(ang) * a.r);
          dummy.rotation.set(timeSec * 2, ang, timeSec);
          dummy.scale.setScalar(0.75 + wake * 0.55);
          dummy.updateMatrix();
          ashMesh.setMatrixAt(i, dummy.matrix);
        }
        ashMesh.instanceMatrix.needsUpdate = true;

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
