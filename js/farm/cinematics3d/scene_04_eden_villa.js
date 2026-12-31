import * as THREE from 'three';
import {
  loadTiledTex,
  placeGLB,
  buildColonyMegastructure,
  buildProceduralTerrain,
  createEZTree,
  createVolumetricSunShafts,
} from './engine.js';

export const SCENE_04_EDEN_VILLA = {
  id: 'eden_villa',
  number: '04',
  name: 'Eden Villa',
  shortDesc: 'Architectural Eden Garden Villa with white alloy, cedar piers, overhanging solar-slate pitched roof & glass skylight',
  duration: 18.0,
  music: './art/farm/music/summer.mp3',
  musicLabel: 'summer.mp3',
  bloomStrength: 0.40,
  bloomThreshold: 1.20,
  warmth: 1.05,
  kicker: 'Eden Terrace · Architectural Milestone',
  title: 'Eden Villa',
  subtitle: 'White alloy, warm cedar, panoramic glass, and a sculpted solar-slate roof over the garden terrace.',
  titleStart: 13.4,
  titleEnd: 18.0,
  techSummary:
    'Three.js r170 · Authentic Eden Villa architecture (white alloy panels, cedar feature piers, glass lift, wrap-around glass balcony with teal trim) · Sculpted overhanging pitched solar-slate roof with cedar soffits, clerestory skylight & garden conservatory · HDR Bloom',
  beats: [
    { t: 0.0, label: '1 · Terrace Foundation' },
    { t: 4.5, label: '2 · Cedar & Alloy Storeys' },
    { t: 9.2, label: '3 · Pitched Roof & Conservatory' },
    { t: 13.5, label: '4 · Eden Villa Complete' },
  ],

  async build(scene) {
    scene.fog = new THREE.FogExp2(0xd8c8ba, 0.0034);

    scene.add(new THREE.HemisphereLight(0xa2d0f8, 0xb88b62, 1.15));
    const sun = new THREE.DirectionalLight(0xffd49e, 2.85);
    sun.position.set(-40, 34, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun);

    const interiorGlow = new THREE.PointLight(0xffbe68, 0, 24, 1.5);
    interiorGlow.position.set(0, 3.6, -5.8);
    scene.add(interiorGlow);

    const colony = buildColonyMegastructure(scene, 'dawn');

    // ---- Ground & Stone Terrace Courtyard ----
    const grassTex = loadTiledTex('./art/farm/textures/grass_spring.webp', 26, 26);
    const patioTex = loadTiledTex('./art/farm/textures/south_coffee_terrace.webp', 5, 5);
    const cedarTex = loadTiledTex('./art/farm/textures/home_cedar_cladding.webp', 3, 2);
    const glassTex = loadTiledTex('./art/farm/textures/home_villa_glass.webp', 2, 1);
    const slateTex = loadTiledTex('./art/farm/textures/home_solar_slate.webp', 4, 2);
    const alloyTex = loadTiledTex('./art/farm/textures/home_alloy_panel.webp', 3, 2);
    const planterTex = loadTiledTex('./art/farm/textures/home_roof_planter.webp', 2, 1);

    // ---- Procedural Rolling Hills Terrain (no flat endless plane!) + Stone Courtyard ----
    const { heightFn: terrH } = buildProceduralTerrain(scene, {
      plazaRadius: 15,
      plazaCenterZ: -5.5,
      hillAmp: 7.8,
      plazaTexUrl: './art/farm/textures/grass_spring.webp',
      plazaColor: 0xcbe0a4,
      grassLow: 0x628e42,
      grassHigh: 0x9ab056,
      rockColor: 0x76757e,
    });
    const sunShafts = createVolumetricSunShafts(scene, {
      count: 4,
      origin: new THREE.Vector3(-8, 15, -18),
      color: 0xffe2ae,
      opacity: 0.06,
      spreadX: 28,
      length: 28,
      width: 5.0,
    });
    for (const [seed, x, z, h, style] of [
      [41, -18, -22, 8.8, 'blossom'],
      [42, -5, -26, 9.2, 'emerald'],
      [43, 8, -25, 8.6, 'blossom'],
      [44, 20, -20, 9.4, 'emerald'],
      [45, -22, -10, 8.2, 'emerald'],
      [46, 22, -9, 8.5, 'blossom'],
    ]) {
      scene.add(createEZTree({ seed, height: h, style, x, y: terrH(x, z), z }));
    }

    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(17.5, 0.24, 13.0),
      new THREE.MeshStandardMaterial({ map: patioTex, roughness: 0.85, color: 0xe6dfd4 })
    );
    patio.position.set(0, 0.12, -5.5);
    patio.receiveShadow = true;
    scene.add(patio);

    // ---- Multi-Stage Animated Eden Garden Villa ----
    const villaGroup = new THREE.Group();
    villaGroup.position.set(0, 0.24, -6.5);
    scene.add(villaGroup);

    const alloyMat = new THREE.MeshStandardMaterial({ map: alloyTex, color: 0xf4f6f7, roughness: 0.34, metalness: 0.16 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.32, metalness: 0.35 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.38, metalness: 0.45 });
    const cedarMat = new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.76 });
    const slateMat = new THREE.MeshStandardMaterial({ map: slateTex, color: 0x3b4d68, roughness: 0.46, metalness: 0.32 });
    const tealMat = new THREE.MeshStandardMaterial({
      color: 0x3fd6c6,
      emissive: new THREE.Color(0x3fd6c6),
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });
    const winMat = new THREE.MeshPhysicalMaterial({
      map: glassTex,
      color: 0xd8ecff,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.74,
      emissive: new THREE.Color(0xffb454),
      emissiveIntensity: 0.0,
    });
    const railGlass = new THREE.MeshPhysicalMaterial({
      color: 0xcbeaf5,
      roughness: 0.08,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const planterMat = new THREE.MeshStandardMaterial({ map: planterTex, roughness: 0.85 });
    const holoMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 2.0, 2.4),
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    });

    // ---- Stage 1: Ground Floor (White Alloy + Cedar Feature Piers + Entry Canopy + Glass Band) ----
    const floor1 = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.28, 7.6), darkTrim);
    plinth.position.y = 0.14;
    const f1Core = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.2, 6.8), alloyMat);
    f1Core.position.y = 1.88;
    f1Core.castShadow = true; f1Core.receiveShadow = true;
    const f1Glass = new THREE.Mesh(new THREE.BoxGeometry(11.48, 1.55, 6.88), winMat);
    f1Glass.position.y = 2.0;

    // Cedar piers flanking the entry (matching futurehome.js)
    for (const px of [-3.3, 3.3]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.1, 0.22), cedarMat);
      pier.position.set(px, 1.82, 3.44);
      pier.castShadow = true;
      floor1.add(pier);
    }
    // Recessed walnut front door + sleek cantilevered canopy with teal edge
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.45, 0.28), darkTrim);
    doorFrame.position.set(0, 1.5, 3.44);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.28, 0.22), new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.72 }));
    doorLeaf.position.set(0, 1.42, 3.50);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.15), trimMat);
    canopy.position.set(0, 2.84, 3.92);
    canopy.castShadow = true;
    const canopyTeal = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.05, 0.06), tealMat);
    canopyTeal.position.set(0, 2.82, 4.48);

    // Level 2 floor slab / wrap-around balcony deck
    const f1Deck = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.28, 8.0), trimMat);
    f1Deck.position.y = 3.58;
    f1Deck.castShadow = true;
    floor1.add(plinth, f1Core, f1Glass, doorFrame, doorLeaf, canopy, canopyTeal, f1Deck);
    villaGroup.add(floor1);

    // ---- Stage 2: Upper Storey + Wrap-around Glass Balcony + Glass Lift Shaft ----
    const floor2 = new THREE.Group();
    const f2Core = new THREE.Mesh(new THREE.BoxGeometry(10.0, 2.9, 6.2), alloyMat);
    f2Core.position.set(0.4, 5.15, -0.15);
    f2Core.castShadow = true;
    const f2Cedar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.85, 6.28), cedarMat);
    f2Cedar.position.set(-2.4, 5.15, -0.15);
    const f2Glass = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.05, 6.30), winMat);
    f2Glass.position.set(1.7, 5.18, -0.15);

    // Front glass balcony rail + teal handrail
    const balcGlass = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.78, 0.06), railGlass);
    balcGlass.position.set(0, 4.10, 3.92);
    const balcTeal = new THREE.Mesh(new THREE.BoxGeometry(12.24, 0.055, 0.08), tealMat);
    balcTeal.position.set(0, 4.50, 3.92);

    // Cylindrical glass lift shaft on the right front corner (iconic Eden Villa detail!)
    const liftShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 6.6, 20), railGlass);
    liftShaft.position.set(5.2, 3.6, 3.15);
    const liftCap = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.70, 0.16, 20), trimMat);
    liftCap.position.set(5.2, 6.95, 3.15);
    const liftRing = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 20), tealMat);
    liftRing.position.set(5.2, 7.06, 3.15);
    floor2.add(f2Core, f2Cedar, f2Glass, balcGlass, balcTeal, liftShaft, liftCap, liftRing);
    villaGroup.add(floor2);

    // ---- Stage 3: Handsome Sculpted Overhanging Pitched Solar-Slate Roof + Clerestory Skylight + Garden Pergola ----
    const roofGroup = new THREE.Group();

    // Warm cedar soffit underside of the overhanging eaves
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 8.2), cedarMat);
    soffit.position.set(0.4, 6.66, -0.15);
    soffit.castShadow = true;

    // Crisp alloy fascia band wrapping the eaves
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.22, 8.4), trimMat);
    fascia.position.set(0.4, 6.76, -0.15);
    const roofTeal = new THREE.Mesh(new THREE.BoxGeometry(12.46, 0.05, 8.46), tealMat);
    roofTeal.position.set(0.4, 6.66, -0.15);

    // Main sculpted pitched hipped pavilion roof (4-sided pyramid frustum with clean ridge!)
    const mainRoofGeo = new THREE.ConeGeometry(8.15, 2.55, 4);
    mainRoofGeo.rotateY(Math.PI / 4);
    mainRoofGeo.scale(1.12, 1.0, 0.78);
    const mainRoof = new THREE.Mesh(mainRoofGeo, slateMat);
    mainRoof.position.set(0.4, 8.12, -0.15);
    mainRoof.castShadow = true;
    mainRoof.receiveShadow = true;

    // Raised glazed clerestory skylight lantern crowning the roof ridge!
    const lanternBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.52, 2.0), winMat);
    lanternBase.position.set(0.4, 9.20, -0.15);
    const lanternCapGeo = new THREE.ConeGeometry(3.4, 0.78, 4);
    lanternCapGeo.rotateY(Math.PI / 4);
    lanternCapGeo.scale(1.06, 1.0, 0.58);
    const lanternCap = new THREE.Mesh(lanternCapGeo, darkTrim);
    lanternCap.position.set(0.4, 9.84, -0.15);
    lanternCap.castShadow = true;

    // Front-left Garden Conservatory Pergola & Rooftop Planter Box on the terrace wing
    const gardenBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 2.0), cedarMat);
    gardenBox.position.set(-4.1, 3.96, 2.4);
    const gardenFoliage = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.34, 1.8), planterMat);
    gardenFoliage.position.set(-4.1, 4.32, 2.4);

    // Sleek overhanging pitched glass porch awning over the left terrace garden
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.10, 2.5), railGlass);
    awning.position.set(-4.1, 6.25, 2.2);
    awning.rotation.x = 0.22;
    const awningBeam = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.12, 0.14), darkTrim);
    awningBeam.position.set(-4.1, 6.0, 3.38);
    const awningPostL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.35, 0.11), darkTrim);
    awningPostL.position.set(-5.82, 4.82, 3.38);
    const awningPostR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.35, 0.11), darkTrim);
    awningPostR.position.set(-2.38, 4.82, 3.38);

    roofGroup.add(soffit, fascia, roofTeal, mainRoof, lanternBase, lanternCap, gardenBox, gardenFoliage, awning, awningBeam, awningPostL, awningPostR);
    villaGroup.add(roofGroup);

    // Holographic Blueprint Scaffold (fades out cleanly as the Villa materializes)
    const holoCage = new THREE.Mesh(new THREE.BoxGeometry(13.0, 10.2, 8.8, 6, 5, 4), holoMat);
    holoCage.position.set(0.3, 5.1, 0);
    villaGroup.add(holoCage);

    // Construction sparks
    const SP_N = 160;
    const sparks = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 6, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.2, 2.5) }),
      SP_N
    );
    const spData = [];
    const dummy = new THREE.Object3D();
    let sd = 333;
    const rand = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < SP_N; i++) {
      spData.push({ x: (rand() - 0.5) * 14, y: rand() * 10, z: -6.5 + (rand() - 0.5) * 9, vy: 0.7 + rand() * 1.4, ph: rand() * 6.28 });
    }
    scene.add(sparks);

    // ---- Real Game GLBs (Sato Smart, Prof. Ruess, Cat, Garden & Trees) ----
    const [sato, ruess, cat] = await Promise.all([
      placeGLB(scene, './art/farm/models/sato_smart.glb', { x: -1.35, y: 0.24, z: 2.6, height: 1.66, rotY: Math.PI * 0.94, rig: true }),
      placeGLB(scene, './art/farm/models/ruess.glb', { x: 1.35, y: 0.24, z: 2.75, height: 1.72, rotY: Math.PI * 1.06, rig: true }),
      placeGLB(scene, './art/farm/models/cat.glb', { x: -0.05, y: 0.24, z: 3.0, height: 0.42, rotY: Math.PI }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: -11.0, y: 0, z: -5.0, height: 6.8, rotY: 0.5 }),
      placeGLB(scene, './art/farm/models/fruit_tree_cherry.glb', { x: 11.4, y: 0, z: -5.5, height: 6.4, rotY: 1.8 }),
      placeGLB(scene, './art/farm/models/tree.glb', { x: -10.0, y: 0, z: -15.5, height: 7.8, rotY: 1.1 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 10.4, y: 0, z: -15.0, height: 7.4, rotY: 2.6 }),
      placeGLB(scene, './art/farm/models/flower_bed.glb', { x: -5.4, y: 0.24, z: -0.4, height: 0.55, rotY: 0 }),
      placeGLB(scene, './art/farm/models/flower_bed.glb', { x: 5.4, y: 0.24, z: -0.4, height: 0.55, rotY: 0 }),
      placeGLB(scene, './art/farm/models/bench.glb', { x: -6.6, y: 0.24, z: 1.8, height: 0.95, rotY: 0.35 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: -7.8, y: 0.24, z: 0.0, height: 3.1, rotY: 0 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: 7.8, y: 0.24, z: 0.0, height: 3.1, rotY: 0 }),
    ]);

    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-14.5, 5.2, 13.0),
      new THREE.Vector3(-7.0, 4.4, 14.2),
      new THREE.Vector3(7.6, 5.4, 14.8),
      new THREE.Vector3(-0.2, 4.4, 17.5),
      new THREE.Vector3(-0.2, 5.0, 19.2),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3.0, -6.5),
      new THREE.Vector3(0, 3.8, -6.5),
      new THREE.Vector3(0, 4.8, -6.5),
      new THREE.Vector3(0, 4.4, -6.5),
      new THREE.Vector3(0, 4.8, -6.5),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        colony.update(timeSec);
        sunShafts.update(timeSec);

        const s1 = THREE.MathUtils.smoothstep(timeSec, 0.8, 4.6);
        const s2 = THREE.MathUtils.smoothstep(timeSec, 4.2, 8.4);
        const s3 = THREE.MathUtils.smoothstep(timeSec, 7.8, 11.8);
        const glow = THREE.MathUtils.smoothstep(timeSec, 10.6, 13.6);

        floor1.scale.set(1, Math.max(0.001, s1), 1);
        floor1.visible = s1 > 0.01;
        floor2.scale.set(1, Math.max(0.001, s2), 1);
        floor2.position.y = (1 - s2) * -1.8;
        floor2.visible = s2 > 0.01;
        roofGroup.scale.set(1, Math.max(0.001, s3), 1);
        roofGroup.position.y = (1 - s3) * 2.2;
        roofGroup.visible = s3 > 0.01;

        holoMat.opacity = Math.max(0, 0.48 * (1 - THREE.MathUtils.smoothstep(timeSec, 9.8, 12.6)));
        holoCage.visible = holoMat.opacity > 0.01;
        winMat.emissiveIntensity = glow * 0.78;
        tealMat.emissiveIntensity = glow * 1.1;
        interiorGlow.intensity = glow * 13.0;

        for (const [actor, ph] of [[sato, 0], [ruess, 1.2]]) {
          if (actor && actor.userData.limbs) {
            const l = actor.userData.limbs;
            l.head.rotation.x = -0.18 - s3 * 0.10 + Math.sin(timeSec * 1.5 + ph) * 0.03;
            l.A.rotation.z = 0.52;
            l.B.rotation.z = -0.52 + glow * Math.sin(timeSec * 4 + ph) * 0.14;
          }
        }
        if (cat) cat.scale.set(1, 1 + Math.sin(timeSec * 2.4) * 0.018, 1);

        const spFade = 1 - THREE.MathUtils.smoothstep(timeSec, 11.5, 14.0);
        sparks.visible = spFade > 0.02;
        if (sparks.visible) {
          for (let i = 0; i < SP_N; i++) {
            const s = spData[i];
            dummy.position.set(s.x, (s.y + timeSec * s.vy) % 10, s.z);
            dummy.scale.setScalar(spFade * (0.6 + 0.4 * Math.sin(timeSec * 5 + s.ph)));
            dummy.updateMatrix();
            sparks.setMatrixAt(i, dummy.matrix);
          }
          sparks.instanceMatrix.needsUpdate = true;
        }

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
