import * as THREE from 'three';
import {
  placeMech,
  earthCalderaHeight,
  buildEarthCalderaLandscape,
  buildProjectExodusBoss,
  createCurlSmokePlume,
  createVolumetricSunShafts,
} from './engine.js';

export const SCENE_03_BOSS_OUTRO = {
  id: 'boss_outro',
  number: '03',
  name: 'Final Boss Outro',
  shortDesc: 'Earth Area 30 · Same rocky caldera as Intro, Hyperion Kai / Pallas victorious as damaged Project Exodus flees into breaking dawn',
  duration: 18.0,
  music: './art/farm/music/spring.mp3',
  musicLabel: 'spring.mp3',
  bloomStrength: 0.48,
  bloomThreshold: 1.15,
  warmth: 1.02,
  kicker: 'Earth · Area 30 · Victory',
  title: 'Earth Reclaimed',
  subtitle: 'Its collars shattered, Project Exodus flees into the breaking clouds as Sato’s mech holds the caldera.',
  titleStart: 13.4,
  titleEnd: 18.0,
  variantLabel: 'Sato’s Mech',
  variants: [
    { id: 'hyperion_kai', label: 'Hyperion Kai (HU-SN9K)' },
    { id: 'hyperion', label: 'Hyperion (HU-SN7)' },
    { id: 'pallas', label: 'Pallas HU' },
  ],
  techSummary:
    'Three.js r170 · Identical Earth Area 30 caldera landscape from Scene 02 (no terrain swap) · Hyperion Kai / Pallas mech holding the ridge · Damaged Project Exodus boss fleeing skyward (no random shuttle) · Parting storm-to-dawn sky · HDR Bloom',
  beats: [
    { t: 0.0, label: '1 · Shattered Collars' },
    { t: 4.5, label: '2 · Boss Retreat Ignition' },
    { t: 9.2, label: '3 · Project Exodus Flees' },
    { t: 13.5, label: '4 · Dawn Over the Caldera' },
  ],

  async build(scene, variant) {
    const mechType = (variant && variant.id) || 'hyperion';
    scene.fog = new THREE.FogExp2(0x3a2b36, 0.0055);

    scene.add(new THREE.HemisphereLight(0x9ab4de, 0x4d3a34, 1.05));
    const dawnSun = new THREE.DirectionalLight(0xffcf94, 2.2);
    dawnSun.position.set(-38, 34, -50);
    dawnSun.castShadow = true;
    dawnSun.shadow.mapSize.set(2048, 2048);
    dawnSun.shadow.camera.left = -45;
    dawnSun.shadow.camera.right = 45;
    dawnSun.shadow.camera.top = 45;
    dawnSun.shadow.camera.bottom = -45;
    scene.add(dawnSun);

    const bossLight = new THREE.PointLight(0xd968ff, 20, 55, 1.4);
    bossLight.position.set(0, 9.0, -18);
    scene.add(bossLight);

    const mechRim = new THREE.PointLight(mechType === 'hyperion_kai' ? 0x54f2ff : mechType === 'hyperion' ? 0x62ffad : 0x72caff, 8, 18, 1.5);
    mechRim.position.set(-4.2, 3.4, 1.8);
    scene.add(mechRim);

    // ---- Dynamic Parting-Storm to Breaking-Dawn Sky Shader ----
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uClear: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.34, 0.22, -0.91).normalize() },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uClear; uniform vec3 uSunDir; varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.04; a*=0.5; } return v; }
        void main(){
          vec3 d = normalize(vDir);
          float y = clamp(d.y, 0.0, 1.0);
          vec3 horStorm = vec3(0.26, 0.14, 0.28), horDawn = vec3(0.95, 0.64, 0.48);
          vec3 topStorm = vec3(0.05, 0.04, 0.12), topDawn = vec3(0.14, 0.34, 0.66);
          vec3 col = mix(mix(horStorm, horDawn, uClear), mix(topStorm, topDawn, uClear), smoothstep(0.0, 0.65, y));

          float sunDot = max(dot(d, uSunDir), 0.0);
          col += vec3(1.25, 0.68, 0.34) * pow(sunDot, 5.0) * (0.25 + uClear * 0.72);
          col += vec3(3.2, 2.3, 1.35) * pow(sunDot, 160.0) * (0.2 + uClear * 0.85);

          if (y > 0.02) {
            vec2 uv = d.xz / (y + 0.25) * 1.25 + vec2(uTime * 0.018, 0.0);
            float c = fbm(uv);
            float cMask = smoothstep(0.36 + uClear * 0.26, 0.82, c) * smoothstep(0.02, 0.2, y);
            vec3 cCol = mix(vec3(0.30, 0.18, 0.36), vec3(1.08, 0.84, 0.72), uClear);
            col = mix(col, cCol, cMask * 0.76);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(360, 40, 28), skyMat));

    // ---- EXACT SAME Earth Area 30 Caldera Landscape as Scene 02 ----
    const { crackRing } = await buildEarthCalderaLandscape(scene, 'dawn');
    const { bossGroup, collarRings, eyeCore, plume } = buildProjectExodusBoss(scene, { damaged: true });
    const smokePlume = createCurlSmokePlume(scene, {
      count: 22,
      origin: new THREE.Vector3(0, earthCalderaHeight(0, -18) + 1.5, -18),
      spread: 22,
      height: 18,
      color: 0xc29a84,
      opacity: 0.20,
      speed: 1.2,
    });
    const sunShafts = createVolumetricSunShafts(scene, {
      count: 5,
      origin: new THREE.Vector3(-12, 18, -26),
      color: 0xffd79b,
      opacity: 0.08,
      spreadX: 38,
      length: 36,
      width: 6.2,
      tiltZ: 0.32,
    });

    // Rising embers & settling caldera dust
    const EMBER_N = 260;
    const embers = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.075, 6, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.35, 0.75) }),
      EMBER_N
    );
    const emberData = [];
    const dummy = new THREE.Object3D();
    let sd = 777;
    const rand = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < EMBER_N; i++) {
      emberData.push({ x: (rand() - 0.5) * 44, y: rand() * 18, z: -28 + rand() * 44, vy: 0.45 + rand() * 0.95, ph: rand() * 6.28 });
    }
    scene.add(embers);

    // ---- Sato's Mech (Hyperion Kai or Pallas) holding the exact same ridge as Scene 02 ----
    const mechX = -4.2;
    const mechZ = 1.8;
    const mechY = earthCalderaHeight(mechX, mechZ);
    const mech = await placeMech(scene, mechType, { x: mechX, y: mechY, z: mechZ, height: 3.8, rotY: Math.PI - 0.14 });

    // ---- Wide Caldera Framing matching Scene 02 ----
    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-15, 9.5, 27),
      new THREE.Vector3(-5.5, 8.6, 28.0),
      new THREE.Vector3(6.0, 9.2, 30.0),
      new THREE.Vector3(1.5, 9.6, 32.0),
      new THREE.Vector3(0.0, 10.2, 33.5),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.2, 5.4, -12),
      new THREE.Vector3(-1.0, 6.6, -14),
      new THREE.Vector3(0.0, 8.2, -16),
      new THREE.Vector3(-0.5, 7.2, -14),
      new THREE.Vector3(-0.5, 6.8, -12),
    ]);

    const bossBaseY = earthCalderaHeight(0, -18);

    return {
      update(camera, timeSec, freeOrbit) {
        const clear = THREE.MathUtils.smoothstep(timeSec, 1.5, 12.5);
        skyMat.uniforms.uTime.value = timeSec;
        skyMat.uniforms.uClear.value = clear;
        dawnSun.intensity = 1.2 + clear * 2.2;
        smokePlume.update(camera, timeSec);
        sunShafts.update(timeSec);
        scene.fog.color.setRGB(
          THREE.MathUtils.lerp(0.16, 0.48, clear),
          THREE.MathUtils.lerp(0.11, 0.36, clear),
          THREE.MathUtils.lerp(0.19, 0.34, clear)
        );

        // Damaged Project Exodus shudders (0..4.5s), ignites thrusters, and FLEES skyward into the breaking clouds!
        const flee = THREE.MathUtils.smoothstep(timeSec, 4.2, 17.5);
        const shudder = (1 - flee) * Math.sin(timeSec * 24) * 0.22;
        const bx = shudder + flee * 6.5;
        const by = bossBaseY + Math.pow(flee, 1.55) * 38.0;
        const bz = -18 - flee * 34.0;
        bossGroup.position.set(bx, by, bz);
        bossGroup.rotation.x = -flee * 0.42;
        bossGroup.rotation.z = Math.sin(timeSec * 5.0) * 0.14 * (1 - flee * 0.5) - flee * 0.18;

        // Sputtering, tilted damaged collar rings
        collarRings[0].rotation.z = timeSec * 1.4;
        collarRings[0].rotation.x = 0.55 + Math.sin(timeSec * 6.0) * 0.15;
        collarRings[1].rotation.z = -timeSec * 0.9;
        collarRings[1].rotation.y = 0.65;
        collarRings[2].rotation.y = timeSec * 0.5;
        eyeCore.scale.setScalar(0.65 + Math.abs(Math.sin(timeSec * 14)) * 0.25);
        plume.scale.set(0.6 + flee * 1.0, 0.5 + flee * 2.2 + Math.sin(timeSec * 28) * 0.18, 0.6 + flee * 1.0);
        bossLight.position.set(bx, by + 6, bz);
        bossLight.intensity = (1.0 - flee * 0.7) * (18 + Math.sin(timeSec * 18) * 5);
        crackRing.material.opacity = Math.max(0.08, 0.55 * (1 - clear * 0.75));

        // Hyperion Kai / Pallas stands victorious, dorsal halo spinning calmly as it tracks the fleeing boss
        if (mech) {
          mech.position.set(mechX, mechY, mechZ);
          mech.rotation.y = Math.PI - 0.14 - flee * 0.12;
          if (mech.userData.kit && mech.userData.kit.userData.halo) {
            mech.userData.kit.userData.halo.rotation.z = timeSec * 0.9;
            mech.userData.kit.userData.haloIn.rotation.z = -timeSec * 1.3;
          }
          if (mech.userData.onUpdate) mech.userData.onUpdate(0.016, timeSec, mech);
        }

        for (let i = 0; i < EMBER_N; i++) {
          const m = emberData[i];
          const y = (m.y + timeSec * m.vy) % 18;
          dummy.position.set(m.x + Math.sin(timeSec + m.ph) * 0.6, y, m.z);
          dummy.scale.setScalar(0.55 + 0.45 * Math.sin(timeSec * 3 + m.ph));
          dummy.updateMatrix();
          embers.setMatrixAt(i, dummy.matrix);
        }
        embers.instanceMatrix.needsUpdate = true;

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
