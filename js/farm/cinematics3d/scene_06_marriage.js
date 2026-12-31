import * as THREE from 'three';
import {
  loadTiledTex,
  placeGLB,
  buildColonyMegastructure,
  lerpAngle,
  animateWalkCycle,
  dressWeddingBride,
  dressWeddingGroom,
  buildProceduralTerrain,
  createEZTree,
  createVolumetricSunShafts,
  resolveNpc,
} from './engine.js';

const GROOMS = [
  { id: 'general', label: 'The General', model: './art/farm/models/general.glb', height: 1.74, subtitle: 'Under the lanterns stands the longest table Willowfall has ever seen — Sato and the General walk down the aisle together.' },
  { id: 'ruess', label: 'Prof. Ruess', model: './art/farm/models/ruess.glb', height: 1.72, subtitle: 'Under the lanterns stands the longest table Willowfall has ever seen — Sato and Prof. Ruess walk down the aisle together.' },
  { id: 'kestrel', label: 'Cmdr. Kestrel', model: './art/farm/models/kestrel.glb', height: 1.73, subtitle: 'Under the lanterns stands the longest table Willowfall has ever seen — Sato and Cmdr. Kestrel walk down the aisle together.' },
  { id: 'mori', label: 'Dr. Mori', model: './art/farm/models/mori.glb', height: 1.69, subtitle: 'Under the lanterns stands the longest table Willowfall has ever seen — Sato and Dr. Mori walk down the aisle together.' },
  { id: 'oduya', label: 'Oduya', model: './art/farm/models/oduya.glb', height: 1.74, subtitle: 'Under the lanterns stands the longest table Willowfall has ever seen — Sato and Oduya walk down the aisle together.' },
];

const ALL_GUEST_CANDIDATES = [
  { id: 'general', model: './art/farm/models/general.glb', height: 1.74 },
  { id: 'ruess', model: './art/farm/models/ruess.glb', height: 1.72 },
  { id: 'kestrel', model: './art/farm/models/kestrel.glb', height: 1.73 },
  { id: 'mori', model: './art/farm/models/mori.glb', height: 1.69 },
  { id: 'oduya', model: './art/farm/models/oduya.glb', height: 1.74 },
  { id: 'yui', model: './art/farm/models/yui.glb', height: 1.62 },
  { id: 'lark', model: './art/farm/models/lark.glb', height: 1.64 },
  { id: 'vesna', model: './art/farm/models/vesna.glb', height: 1.65 },
];

export const SCENE_06_MARRIAGE = {
  id: 'marriage',
  number: '06',
  name: 'Marriage',
  shortDesc: 'Willowfall Square wedding · Selectable partner, bridal gown & tuxedo, natural aisle walk & Pastor Ines at center arch',
  duration: 18.0,
  music: './art/farm/music/wedding.mp3',
  musicLabel: 'wedding.mp3',
  bloomStrength: 0.42,
  bloomThreshold: 1.16,
  warmth: 1.15,
  kicker: 'Willowfall Square · Under the Lanterns',
  title: 'Share My Table',
  subtitle: GROOMS[0].subtitle,
  titleStart: 13.4,
  titleEnd: 18.0,
  variantLabel: 'Partner',
  variants: GROOMS,
  techSummary:
    'Three.js r170 · Selectable marriage partner (General, Ruess, Kestrel, Mori, Oduya) · Pastor Ines Calloway (calloway.glb) officiating at center arch · Bridal gown/veil/bouquet & Groom tuxedo · Natural bipedal aisle walk cycle · Interlocking gold rings & petals',
  beats: [
    { t: 0.0, label: '1 · Walking Down the Aisle' },
    { t: 4.5, label: '2 · Approaching Pastor Ines' },
    { t: 9.0, label: '3 · Vows & Golden Rings' },
    { t: 13.5, label: '4 · Share My Table' },
  ],

  async build(scene, variant) {
    const heroIsRell = !!(variant && variant.heroIsRell);
    const partnerSpec = resolveNpc(variant && variant.id, heroIsRell ? 'sato' : 'general');
    const brideSpec = heroIsRell ? partnerSpec : resolveNpc('sato');
    const groomSpec = heroIsRell ? resolveNpc('rell') : partnerSpec;
    scene.fog = new THREE.FogExp2(0xe6ccb8, 0.0040);

    scene.add(new THREE.HemisphereLight(0xffe6c8, 0xb88462, 1.2));
    const goldenSun = new THREE.DirectionalLight(0xffcb84, 2.9);
    goldenSun.position.set(-36, 26, 32);
    goldenSun.castShadow = true;
    goldenSun.shadow.mapSize.set(2048, 2048);
    scene.add(goldenSun);

    const archGlow = new THREE.PointLight(0xffd288, 9, 18, 1.6);
    archGlow.position.set(0, 3.8, -4.5);
    scene.add(archGlow);

    const colony = buildColonyMegastructure(scene, 'dawn');

    // ---- Stone Wedding Plaza seamlessly ringed by Rolling Eden Hills & EZ-Tree Cherry Grove! ----
    const { heightFn: terrH } = buildProceduralTerrain(scene, {
      plazaRadius: 12.5,
      plazaCenterZ: -2.0,
      hillAmp: 8.2,
      plazaTexUrl: './art/farm/textures/south_coffee_terrace.webp',
      plazaColor: 0xeae0d2,
      grassLow: 0x5d8d40,
      grassHigh: 0x8fa94e,
      rockColor: 0x7a7982,
    });
    const sunShafts = createVolumetricSunShafts(scene, {
      count: 4,
      origin: new THREE.Vector3(-6, 14, -18),
      color: 0xffe2ae,
      opacity: 0.065,
      spreadX: 26,
      length: 26,
      width: 4.8,
    });
    for (const [seed, x, z, h, style] of [
      [61, -15, -15, 8.8, 'blossom'],
      [62, -7.5, -19, 8.4, 'blossom'],
      [63, 0, -22, 9.2, 'emerald'],
      [64, 7.5, -19, 8.5, 'blossom'],
      [65, 15, -15, 8.9, 'blossom'],
      [66, -19, -7, 8.2, 'emerald'],
      [67, 19, -7, 8.2, 'emerald'],
    ]) {
      scene.add(createEZTree({ seed, height: h, style, x, y: terrH(x, z), z }));
    }

    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 13.5),
      new THREE.MeshStandardMaterial({ color: 0xfaf3ea, roughness: 0.9 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.015, 1.6);
    runner.receiveShadow = true;
    scene.add(runner);

    // ---- Floral Blossom Wedding Arch + Center Ceremonial Lectern ----
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -4.9);
    scene.add(archGroup);
    const archWood = new THREE.MeshStandardMaterial({ color: 0xf5ece0, roughness: 0.7 });
    const archTorus = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 10, 40, Math.PI), archWood);
    archTorus.position.y = 2.05;
    archGroup.add(archTorus);
    for (const sx of [-2.6, 2.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.1, 10), archWood);
      col.position.set(sx, 1.05, 0);
      col.castShadow = true;
      archGroup.add(col);
    }
    const bloomCols = [0xffb7cc, 0xfff3f7, 0xffd1df];
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * Math.PI;
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.20 + (i % 3) * 0.04, 10, 8),
        new THREE.MeshStandardMaterial({ color: bloomCols[i % 3], roughness: 0.65 })
      );
      b.position.set(Math.cos(a) * 2.6, 2.05 + Math.sin(a) * 2.6, i % 2 ? 0.12 : -0.12);
      archGroup.add(b);
    }

    // Center lectern right in front of Pastor Ines
    const lectern = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.76, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x6b472e, roughness: 0.72 })
    );
    lectern.position.set(0, 0.38, -4.05);
    lectern.castShadow = true;
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.05, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf6eedf, roughness: 0.65 })
    );
    book.position.set(0, 0.79, -4.05);
    book.rotation.x = 0.2;
    scene.add(lectern, book);

    // ---- Twin Luminous Interlocking Gold Rings rising gently above the vows ----
    const ringsGroup = new THREE.Group();
    ringsGroup.position.set(0, 3.1, -3.6);
    scene.add(ringsGroup);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd978,
      metalness: 0.92,
      roughness: 0.18,
      emissive: new THREE.Color(0xffb840),
      emissiveIntensity: 0.75,
    });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.064, 16, 48), goldMat);
    ringA.position.x = -0.25;
    ringA.rotation.set(0.22, 0.25, 0.08);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.064, 16, 48), goldMat);
    ringB.position.x = 0.25;
    ringB.rotation.set(-0.22, -0.25, -0.08);
    ringsGroup.add(ringA, ringB);

    // ---- Swirling Rose & Ivory Petals ----
    const PETAL_N = 260;
    const petals = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.11, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xffdce6, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
      PETAL_N
    );
    const pData = [];
    const dummy = new THREE.Object3D();
    let sd = 6006;
    const rand = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < PETAL_N; i++) {
      pData.push({
        x: (rand() - 0.5) * 20, y: 0.5 + rand() * 8.5, z: -12 + rand() * 20,
        vx: 0.35 + rand() * 0.5, vy: -0.22 - rand() * 0.18, ph: rand() * 6.28, sp: 1.4 + rand() * 2.0,
      });
    }
    scene.add(petals);

    // ---- Build Guest Crowd (exclude both bride & groom so zero duplicates!) ----
    const guestList = ALL_GUEST_CANDIDATES.filter((g) => g.id !== groomSpec.id && g.id !== brideSpec.id).slice(0, 6);
    const guestSpots = [
      { x: -3.2, z: -1.4, rotY: 2.5 },
      { x: -3.5, z: 0.5, rotY: 2.2 },
      { x: -3.1, z: 2.3, rotY: 2.0 },
      { x: 3.2, z: -1.4, rotY: -2.5 },
      { x: 3.5, z: 0.5, rotY: -2.2 },
      { x: 3.1, z: 2.3, rotY: -2.0 },
    ];

    const [sato, groom, pastor, cat, ...guests] = await Promise.all([
      placeGLB(scene, brideSpec.model, { x: -0.78, y: 0, z: 3.4, height: brideSpec.height, rotY: Math.PI, rig: true }),
      placeGLB(scene, groomSpec.model, { x: 0.78, y: 0, z: 3.4, height: groomSpec.height, rotY: Math.PI, rig: true }),
      // Pastor Ines Calloway officiating right at the CENTER under the floral arch!
      placeGLB(scene, './art/farm/models/calloway.glb', { x: 0.0, y: 0, z: -4.65, height: 1.68, rotY: 0.0, rig: true }),
      placeGLB(scene, './art/farm/models/cat.glb', { x: -1.9, y: 0, z: -3.6, height: 0.42, rotY: 0.7 }),
      ...guestList.map((g, i) =>
        placeGLB(scene, g.model, { x: guestSpots[i].x, y: 0, z: guestSpots[i].z, height: g.height, rotY: guestSpots[i].rotY, rig: true })
      ),
      placeGLB(scene, './art/farm/models/table.glb', { x: -4.6, y: 0, z: -2.4, height: 0.92, rotY: Math.PI / 2 }),
      placeGLB(scene, './art/farm/models/table.glb', { x: 4.6, y: 0, z: -2.4, height: 0.92, rotY: Math.PI / 2 }),
      placeGLB(scene, './art/farm/models/founders_cake.glb', { x: -4.6, y: 0.92, z: -2.4, height: 0.54, rotY: 0 }),
      placeGLB(scene, './art/farm/models/honey_cake.glb', { x: 4.6, y: 0.92, z: -2.4, height: 0.46, rotY: 0 }),
      placeGLB(scene, './art/farm/models/flower_bed.glb', { x: -2.9, y: 0, z: -5.0, height: 0.55, rotY: 0.3 }),
      placeGLB(scene, './art/farm/models/flower_bed.glb', { x: 2.9, y: 0, z: -5.0, height: 0.55, rotY: -0.3 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: -7.5, y: 0, z: -9.5, height: 6.8, rotY: 0.6 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 7.5, y: 0, z: -9.5, height: 6.8, rotY: 2.1 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: -4.8, y: 0, z: -4.5, height: 3.1, rotY: 0 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: 4.8, y: 0, z: -4.5, height: 3.1, rotY: 0 }),
    ]);

    // Dress Sato in bridal gown/veil/bouquet and chosen partner in formal wedding tuxedo!
    dressWeddingBride(sato);
    dressWeddingGroom(groom);

    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.2, 2.3, 8.2),
      new THREE.Vector3(0.0, 2.1, 6.4),
      new THREE.Vector3(0.0, 2.1, 3.6),
      new THREE.Vector3(0.0, 2.5, 6.8),
      new THREE.Vector3(0.0, 2.9, 9.2),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.4, 1.2),
      new THREE.Vector3(0, 1.4, -1.6),
      new THREE.Vector3(0, 1.65, -3.8),
      new THREE.Vector3(0, 1.9, -4.2),
      new THREE.Vector3(0, 2.3, -4.5),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        colony.update(timeSec);
        sunShafts.update(timeSec);

        // Beat 1-2 (0.4s..7.6s): Couple walks naturally down the floral aisle toward Pastor Ines!
        const walkProgress = THREE.MathUtils.smoothstep(timeSec, 0.4, 7.6);
        const walkSpeedWeight =
          THREE.MathUtils.smoothstep(timeSec, 0.4, 1.2) *
          (1.0 - THREE.MathUtils.smoothstep(timeSec, 6.6, 7.6));
        const zNow = THREE.MathUtils.lerp(3.4, -2.85, walkProgress);
        const xSpread = THREE.MathUtils.lerp(0.76, 0.88, THREE.MathUtils.smoothstep(timeSec, 7.4, 9.0));

        // Beat 2-3 (7.6s..9.4s): After stopping before Pastor Ines, turn smoothly toward each other for vows!
        const turnToEachOther = THREE.MathUtils.smoothstep(timeSec, 7.8, 9.4);
        const walkPhase = timeSec * 5.2;

        if (sato) {
          sato.position.x = -xSpread;
          sato.position.z = zNow;
          sato.rotation.y = lerpAngle(Math.PI, Math.PI * 0.56, turnToEachOther);
          animateWalkCycle(sato, walkPhase, walkSpeedWeight, {
            armPitchL: -0.25, // holding bouquet naturally
            headPitch: Math.sin(timeSec * 1.4) * 0.03 * (1 - walkSpeedWeight),
          });
        }
        if (groom) {
          groom.position.x = xSpread;
          groom.position.z = zNow;
          groom.rotation.y = lerpAngle(Math.PI, -Math.PI * 0.56, turnToEachOther);
          animateWalkCycle(groom, walkPhase + 0.35, walkSpeedWeight, {
            headPitch: Math.sin(timeSec * 1.4 + 1.0) * 0.03 * (1 - walkSpeedWeight),
          });
        }

        // Pastor Ines Calloway at the center presiding warmly over the vows
        if (pastor && pastor.userData.limbs) {
          const pl = pastor.userData.limbs;
          const officiate = THREE.MathUtils.smoothstep(timeSec, 7.2, 9.0);
          pl.head.rotation.x = Math.sin(timeSec * 1.6) * 0.05 * officiate;
          pl.head.rotation.y = Math.sin(timeSec * 0.9) * 0.14 * officiate;
          pl.A.rotation.z = 0.52;
          pl.B.rotation.z = -0.52;
          pl.A.rotation.x = -0.22 * officiate + Math.sin(timeSec * 2.0) * 0.06 * officiate;
          pl.B.rotation.x = -0.22 * officiate - Math.sin(timeSec * 2.0) * 0.06 * officiate;
        }

        // Luminous interlocking rings rise & rotate gently during Beat 3-4
        const ringShow = THREE.MathUtils.smoothstep(timeSec, 8.6, 11.4);
        ringsGroup.scale.setScalar(Math.max(0.001, ringShow));
        ringsGroup.position.y = 2.65 + ringShow * 0.45 + Math.sin(timeSec * 1.8) * 0.08;
        ringsGroup.rotation.y = timeSec * 0.65;

        // Guests turn gently to watch the couple walk past and cheer during the vows
        guests.slice(0, 6).forEach((g, idx) => {
          if (g && g.userData.limbs) {
            g.userData.limbs.A.rotation.z = 0.52 + Math.sin(timeSec * 3.2 + idx) * 0.07 * ringShow;
            g.userData.limbs.B.rotation.z = -0.52 - Math.sin(timeSec * 3.2 + idx) * 0.07 * ringShow;
          }
        });
        if (cat) cat.scale.set(1, 1 + Math.sin(timeSec * 2.4) * 0.018, 1);

        for (let i = 0; i < PETAL_N; i++) {
          const p = pData[i];
          const px = ((p.x + timeSec * p.vx + 10) % 20) - 10;
          const py = ((p.y + timeSec * p.vy + 9) % 9) + 0.3;
          dummy.position.set(px, py + Math.sin(timeSec * p.sp + p.ph) * 0.18, p.z);
          dummy.rotation.set(timeSec * p.sp, timeSec + p.ph, p.ph);
          dummy.scale.setScalar(1.0);
          dummy.updateMatrix();
          petals.setMatrixAt(i, dummy.matrix);
        }
        petals.instanceMatrix.needsUpdate = true;

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
