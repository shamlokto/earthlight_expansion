import * as THREE from 'three';
import {
  loadTiledTex,
  placeGLB,
  buildColonyMegastructure,
  lerpAngle,
  animateWalkCycle,
  buildProceduralTerrain,
  createEZTree,
  createVolumetricSunShafts,
  resolveNpc,
} from './engine.js';

const COMPANIONS = [
  { id: 'yui', label: 'Yui (Buddy)', model: './art/farm/models/yui.glb', height: 1.62, kind: 'Buddy', title: 'Best Buddies', subtitle: 'An evening walk with Yui under the blossom boughs — a friendship that makes Eden feel like home.' },
  { id: 'lark', label: 'Lark (Buddy)', model: './art/farm/models/lark.glb', height: 1.64, kind: 'Buddy', title: 'Best Buddies', subtitle: 'An evening walk with Lark under the blossom boughs — laughter and quiet company beneath the stars.' },
  { id: 'vesna', label: 'Vesna (Buddy)', model: './art/farm/models/vesna.glb', height: 1.65, kind: 'Buddy', title: 'Best Buddies', subtitle: 'An evening walk with Vesna under the blossom boughs — two friends sharing the stillness of Eden.' },
  { id: 'general', label: 'General (Sweetheart)', model: './art/farm/models/general.glb', height: 1.74, kind: 'Sweetheart', title: 'Sweethearts', subtitle: 'Under the blossom boughs at twilight, Sato and the General share an unspoken promise.' },
  { id: 'ruess', label: 'Prof. Ruess (Sweetheart)', model: './art/farm/models/ruess.glb', height: 1.72, kind: 'Sweetheart', title: 'Sweethearts', subtitle: 'Under the blossom boughs at twilight, Sato and Prof. Ruess pause together beneath the rising stars.' },
  { id: 'kestrel', label: 'Cmdr. Kestrel (Sweetheart)', model: './art/farm/models/kestrel.glb', height: 1.73, kind: 'Sweetheart', title: 'Sweethearts', subtitle: 'Under the blossom boughs at twilight, Sato and Cmdr. Kestrel find quiet warmth beyond duty.' },
  { id: 'mori', label: 'Dr. Mori (Sweetheart)', model: './art/farm/models/mori.glb', height: 1.69, kind: 'Sweetheart', title: 'Sweethearts', subtitle: 'Under the blossom boughs at twilight, Sato and Dr. Mori linger in the glow of the lanterns.' },
  { id: 'oduya', label: 'Oduya (Sweetheart)', model: './art/farm/models/oduya.glb', height: 1.74, kind: 'Sweetheart', title: 'Sweethearts', subtitle: 'Under the blossom boughs at twilight, Sato and Oduya share an easy, sunlit warmth.' },
];

export const SCENE_07_HEARTS = {
  id: 'hearts',
  number: '07',
  name: 'Buddies & Sweethearts',
  shortDesc: 'Twilight blossom overlook · All 8 buddies & sweethearts walking together under fireflies (no Earthlight pendant needed)',
  duration: 18.0,
  music: './art/farm/music/lantern.mp3',
  musicLabel: 'lantern.mp3',
  bloomStrength: 0.38,
  bloomThreshold: 1.20,
  warmth: 1.12,
  kicker: 'Eden Overlook · Heart Milestone',
  title: COMPANIONS[0].title,
  subtitle: COMPANIONS[0].subtitle,
  titleStart: 13.4,
  titleEnd: 18.0,
  variantLabel: 'Companion',
  variants: COMPANIONS,
  techSummary:
    'Three.js r170 · All 8 heart companions (Yui, Lark, Vesna, General, Ruess, Kestrel, Mori, Oduya) · Natural synchronized walk along the blossom path & warm conversation by the bench · No Earthlight pendant · Dusk colony sky & 160 fireflies',
  beats: [
    { t: 0.0, label: '1 · Twilight Blossom Walk' },
    { t: 4.5, label: '2 · Arriving at Overlook' },
    { t: 9.0, label: '3 · Quiet Conversation' },
    { t: 13.5, label: '4 · Buddies & Sweethearts' },
  ],

  async build(scene, variant) {
    const heroIsRell = !!(variant && variant.heroIsRell);
    const isSweet = variant && (variant.kind === 'sweet' || variant.kind === 'Sweetheart');
    const heroSpec = resolveNpc(heroIsRell ? 'rell' : 'sato');
    const comp = resolveNpc(variant && variant.id, heroIsRell ? 'general' : 'yui');
    scene.fog = new THREE.FogExp2(0x1f2140, 0.009);

    scene.add(new THREE.HemisphereLight(0x8894e0, 0x45323c, 1.05));
    const duskKey = new THREE.DirectionalLight(0xffb88e, 1.65);
    duskKey.position.set(-28, 22, 26);
    duskKey.castShadow = true;
    scene.add(duskKey);

    // Warm light strictly inside the real colony_lamp head
    const lampLight = new THREE.PointLight(0xffbd6b, 11, 18, 1.6);
    lampLight.position.set(-3.2, 2.85, -1.8);
    scene.add(lampLight);

    const colony = buildColonyMegastructure(scene, 'dusk');

    // ---- Sculpted Twilight Hillside Overlook + EZ-Tree Blossom Grove ----
    const { heightFn: terrH } = buildProceduralTerrain(scene, {
      plazaRadius: 10.5,
      plazaCenterZ: -1.5,
      hillAmp: 7.5,
      plazaTexUrl: './art/farm/textures/grass_spring.webp',
      plazaColor: 0x6c8468,
      grassLow: 0x3b5248,
      grassHigh: 0x546266,
      rockColor: 0x454a5c,
      nightTint: 0.82,
    });
    const sunShafts = createVolumetricSunShafts(scene, {
      count: 4,
      origin: new THREE.Vector3(-8, 13, -16),
      color: 0xffc694,
      opacity: 0.055,
      spreadX: 24,
      length: 26,
      width: 4.6,
    });
    for (const [seed, x, z, h, style] of [
      [71, -13, -12, 8.6, 'twilight'],
      [72, -5.5, -16, 8.2, 'blossom'],
      [73, 5.5, -16, 8.4, 'blossom'],
      [74, 13.5, -12, 8.8, 'twilight'],
    ]) {
      scene.add(createEZTree({ seed, height: h, style, x, y: terrH(x, z), z }));
    }

    const pathMat = new THREE.MeshStandardMaterial({ color: 0xc8beb2, roughness: 0.88 });
    for (let i = 0; i < 9; i++) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.60, 0.06, 12), pathMat);
      stone.position.set(-3.8 + i * 0.62, 0.02, 2.6 - i * 0.52);
      stone.receiveShadow = true;
      scene.add(stone);
    }

    // ---- 160 Warm Golden-Mint (Buddy) or Rose-Gold (Sweetheart) Fireflies ----
    const FF_N = 160;
    const ffMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.052, 6, 6),
      new THREE.MeshBasicMaterial({
        color: isSweet ? new THREE.Color(2.4, 1.45, 1.75) : new THREE.Color(1.9, 2.3, 1.35),
      }),
      FF_N
    );
    const ffData = [];
    const dummy = new THREE.Object3D();
    let sd = 7007;
    const rand = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < FF_N; i++) {
      ffData.push({
        x: (rand() - 0.5) * 18, y: 0.4 + rand() * 5.6, z: -9 + rand() * 14,
        ph: rand() * 6.28, sp: 0.8 + rand() * 1.3,
      });
    }
    scene.add(ffMesh);

    // ---- Real Game GLBs (Hero & Chosen Buddy/Sweetheart walking to the blossom overlook bench) ----
    const [sato, partner] = await Promise.all([
      placeGLB(scene, heroSpec.model, { x: -4.2, y: 0, z: 2.2, height: heroSpec.height, rotY: 2.35, rig: true }),
      placeGLB(scene, comp.model, { x: -3.2, y: 0, z: 3.1, height: comp.height, rotY: 2.35, rig: true }),
      placeGLB(scene, './art/farm/models/bench.glb', { x: 0.0, y: 0, z: -2.8, height: 0.95, rotY: 0 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: -4.8, y: 0, z: -4.2, height: 6.4, rotY: 0.8 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 5.0, y: 0, z: -4.5, height: 6.6, rotY: 2.3 }),
      placeGLB(scene, './art/farm/models/tree.glb', { x: -10.0, y: 0, z: -12.0, height: 7.5, rotY: 1.1 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 0.5, y: 0, z: -14.5, height: 7.2, rotY: 2.0 }),
      placeGLB(scene, './art/farm/models/tree.glb', { x: 10.5, y: 0, z: -12.5, height: 7.6, rotY: 0.4 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: -3.2, y: 0, z: -1.8, height: 3.1, rotY: 0 }),
      placeGLB(scene, './art/farm/models/flowers.glb', { x: -2.2, y: 0, z: -0.4, height: 0.46, rotY: 0.6 }),
      placeGLB(scene, './art/farm/models/flowers.glb', { x: 2.3, y: 0, z: -0.5, height: 0.46, rotY: 2.1 }),
    ]);

    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.4, 2.5, 6.2),
      new THREE.Vector3(-2.6, 1.85, 4.4),
      new THREE.Vector3(2.2, 1.75, 3.8),
      new THREE.Vector3(0.0, 1.75, 4.4),
      new THREE.Vector3(0.0, 2.05, 5.4),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.2, 1.2, 1.0),
      new THREE.Vector3(-0.6, 1.25, -0.6),
      new THREE.Vector3(0.0, 1.35, -1.4),
      new THREE.Vector3(0.0, 1.65, -2.2),
      new THREE.Vector3(0.0, 2.15, -3.2),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        colony.update(timeSec);
        sunShafts.update(timeSec);

        // Beat 1-2 (0.3s..7.0s): Natural walk along the stepping stones to the blossom overlook!
        const walkP = THREE.MathUtils.smoothstep(timeSec, 0.3, 7.0);
        const walkW =
          THREE.MathUtils.smoothstep(timeSec, 0.3, 1.1) *
          (1.0 - THREE.MathUtils.smoothstep(timeSec, 6.0, 7.0));
        const turnFace = THREE.MathUtils.smoothstep(timeSec, 7.0, 8.8);
        const phase = timeSec * 5.0;

        if (sato) {
          sato.position.x = THREE.MathUtils.lerp(-4.2, -0.82, walkP);
          sato.position.z = THREE.MathUtils.lerp(2.2, -1.45, walkP);
          sato.rotation.y = lerpAngle(2.35, Math.PI * 0.44, turnFace);
          animateWalkCycle(sato, phase, walkW, {
            headPitch: Math.sin(timeSec * 1.5) * 0.035 * turnFace,
            headYaw: Math.sin(timeSec * 0.7) * 0.06 * turnFace,
          });
        }
        if (partner) {
          partner.position.x = THREE.MathUtils.lerp(-3.2, 0.82, walkP);
          partner.position.z = THREE.MathUtils.lerp(3.1, -1.45, walkP);
          partner.rotation.y = lerpAngle(2.35, -Math.PI * 0.44, turnFace);
          animateWalkCycle(partner, phase + 0.4, walkW, {
            headPitch: Math.sin(timeSec * 1.5 + 1.4) * 0.035 * turnFace,
            headYaw: -Math.sin(timeSec * 0.7 + 0.8) * 0.06 * turnFace,
          });
        }

        for (let i = 0; i < FF_N; i++) {
          const f = ffData[i];
          dummy.position.set(
            f.x + Math.sin(timeSec * f.sp + f.ph) * 0.65,
            f.y + Math.cos(timeSec * f.sp * 0.7 + f.ph) * 0.4,
            f.z + Math.cos(timeSec * f.sp * 0.5 + f.ph) * 0.5
          );
          dummy.scale.setScalar(0.55 + 0.55 * Math.sin(timeSec * 3.2 + f.ph));
          dummy.updateMatrix();
          ffMesh.setMatrixAt(i, dummy.matrix);
        }
        ffMesh.instanceMatrix.needsUpdate = true;

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
