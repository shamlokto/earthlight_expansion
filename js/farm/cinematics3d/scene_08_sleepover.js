import * as THREE from 'three';
import { loadTiledTex, placeGLB, buildColonyMegastructure, createVolumetricSunShafts, resolveNpc } from './engine.js';

const SLEEPOVER_FRIENDS = [
  { id: 'yui', label: 'Yui', model: './art/farm/models/yui.glb', height: 1.58, subtitle: 'Warm tea, soft lamplight, and the slow stars of Eden drifting past the glass wall of Eden Villa with Yui.' },
  { id: 'lark', label: 'Lark', model: './art/farm/models/lark.glb', height: 1.62, subtitle: 'Warm tea, soft lamplight, and the slow stars of Eden drifting past the glass wall of Eden Villa with Lark.' },
  { id: 'vesna', label: 'Vesna', model: './art/farm/models/vesna.glb', height: 1.64, subtitle: 'Warm tea, soft lamplight, and the slow stars of Eden drifting past the glass wall of Eden Villa with Vesna.' },
];

export const SCENE_08_SLEEPOVER = {
  id: 'sleepover',
  number: '08',
  name: 'Sleepovers',
  shortDesc: 'Eden Villa upper suite · White alloy & cedar feature wall, teal cove lights, glass balcony terrace & starry colony view',
  duration: 18.0,
  music: './art/farm/music/night.mp3',
  musicLabel: 'night.mp3',
  bloomStrength: 0.40,
  bloomThreshold: 1.15,
  warmth: 1.12,
  kicker: 'Eden Villa · Upper Suite · Late Evening',
  title: 'A Quiet Night In',
  subtitle: SLEEPOVER_FRIENDS[0].subtitle,
  titleStart: 13.4,
  titleEnd: 18.0,
  variantLabel: 'Guest',
  variants: SLEEPOVER_FRIENDS,
  techSummary:
    'Three.js r170 · Authentic Eden Villa suite interior (matching villainterior.js: white alloy walls, cedar feature wall, light oak floor, dark-mullion panoramic glass wall, glowing teal architectural cove & exterior glass balcony rail) · Soft flattering portrait fill lighting · Selectable buddy (Yui, Lark, Vesna)',
  beats: [
    { t: 0.0, label: '1 · Eden Villa Panorama' },
    { t: 4.5, label: '2 · Warm Lamplight & Tea' },
    { t: 9.2, label: '3 · Friends & Cat Cozy' },
    { t: 13.5, label: '4 · A Quiet Night In' },
  ],

  async build(scene, variant) {
    const heroIsRell = !!(variant && variant.heroIsRell);
    const heroSpec = resolveNpc(heroIsRell ? 'rell' : 'sato');
    const friendSpec = resolveNpc(variant && variant.id, heroIsRell ? 'general' : 'yui');
    scene.fog = new THREE.FogExp2(0x101828, 0.0065);

    // Soft, flattering balanced interior lighting so faces (especially Yui's) never have harsh shadows
    scene.add(new THREE.HemisphereLight(0xd8e4f8, 0x7c624e, 1.15));
    const frontSoftFill = new THREE.DirectionalLight(0xfff1dc, 0.78);
    frontSoftFill.position.set(1.5, 3.2, 6.5);
    scene.add(frontSoftFill);

    const lampWarmA = new THREE.PointLight(0xffbe74, 9.5, 14, 1.6);
    lampWarmA.position.set(-2.5, 1.65, -0.35);
    lampWarmA.castShadow = true;
    const lampWarmB = new THREE.PointLight(0xffb868, 7.5, 14, 1.6);
    lampWarmB.position.set(3.5, 1.9, -3.2);
    const tealCoveLight = new THREE.PointLight(0x46e0d0, 4.5, 14, 1.8);
    tealCoveLight.position.set(0, 3.85, -4.2);
    scene.add(lampWarmA, lampWarmB, tealCoveLight);

    const colony = buildColonyMegastructure(scene, 'night');

    // ---- Authentic Eden Villa Upper Suite (matches villainterior.js & Scene 04!) ----
    const floorTex = loadTiledTex('./art/farm/textures/wood_floor.webp', 4, 4);
    const alloyTex = loadTiledTex('./art/farm/textures/home_alloy_panel.webp', 3, 2);
    const cedarTex = loadTiledTex('./art/farm/textures/home_cedar_cladding.webp', 3, 2);
    const planterTex = loadTiledTex('./art/farm/textures/home_roof_planter.webp', 2, 1);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 10.4),
      new THREE.MeshStandardMaterial({ map: floorTex, color: 0xdec4a4, roughness: 0.36, metalness: 0.08 })
    );
    const moonShafts = createVolumetricSunShafts(scene, {
      count: 3,
      origin: new THREE.Vector3(-0.6, 2.3, -3.6),
      color: 0x9ec8ff,
      opacity: 0.045,
      spreadX: 4.8,
      length: 5.5,
      width: 1.4,
      tiltZ: 0.28,
    });
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Soft woven linen rug in the center lounge
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 3.6),
      new THREE.MeshStandardMaterial({ color: 0xebe4d8, roughness: 0.94 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, 0.25);
    rug.receiveShadow = true;
    scene.add(rug);

    // White alloy interior walls + warm cedar feature wall + dark alloy window mullions
    const whiteAlloyMat = new THREE.MeshStandardMaterial({ map: alloyTex, color: 0xedf0f2, roughness: 0.32, metalness: 0.12 });
    const cedarMat = new THREE.MeshStandardMaterial({ map: cedarTex, color: 0xd4a47c, roughness: 0.72 });
    const darkMullionMat = new THREE.MeshStandardMaterial({ color: 0x242a32, roughness: 0.35, metalness: 0.45 });
    const tealStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.55, 1.45) });
    const balcGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbeaf5,
      roughness: 0.08,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    // Left white alloy wall with inset cedar lounge feature panel
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.3, 10.4), whiteAlloyMat);
    leftWall.position.set(-5.7, 2.15, 0);
    const leftCedarFeature = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 4.4), cedarMat);
    leftCedarFeature.position.set(-5.52, 1.9, -1.6);

    // Right white alloy wall with sleek cedar vertical piers
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.3, 10.4), whiteAlloyMat);
    rightWall.position.set(5.7, 2.15, 0);
    const rightCedarPier = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.8, 2.2), cedarMat);
    rightCedarPier.position.set(5.52, 1.95, -2.0);

    // Crisp bright white ceiling with glowing teal architectural cove light strips!
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.25, 10.6), whiteAlloyMat);
    ceiling.position.set(0, 4.3, 0);
    const tealCoveBack = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.055, 0.06), tealStripMat);
    tealCoveBack.position.set(0, 4.14, -4.65);
    const tealCoveL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 9.4), tealStripMat);
    tealCoveL.position.set(-5.48, 4.14, 0);
    const tealCoveR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 9.4), tealStripMat);
    tealCoveR.position.set(5.48, 4.14, 0);

    // Low knee-wall sill + header transom + sleek dark anodized 2.4m pane mullions (matching villainterior.js)
    const sill = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.55, 0.28), whiteAlloyMat);
    sill.position.set(0, 0.275, -4.85);
    const header = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.42, 0.28), whiteAlloyMat);
    header.position.set(0, 4.02, -4.85);
    for (const mx of [-5.4, -2.7, 0.0, 2.7, 5.4]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.10, 3.4, 0.14), darkMullionMat);
      mullion.position.set(mx, 2.2, -4.85);
      scene.add(mullion);
    }

    // ---- Visible Eden Villa Exterior Balcony Terrace outside the Panoramic Glass! ----
    const balcDeck = new THREE.Mesh(
      new THREE.BoxGeometry(13.0, 0.22, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.45, metalness: 0.2 })
    );
    balcDeck.position.set(0, -0.05, -6.2);
    const balcRailGlass = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.92, 0.06), balcGlassMat);
    balcRailGlass.position.set(0, 0.52, -7.42);
    const balcRailTeal = new THREE.Mesh(new THREE.BoxGeometry(12.85, 0.05, 0.08), tealStripMat);
    balcRailTeal.position.set(0, 1.0, -7.42);
    // Rooftop garden planter visible on the exterior balcony
    const extPlanterBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.72), cedarMat);
    extPlanterBox.position.set(-3.4, 0.28, -6.85);
    const extPlanterLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 0.32, 0.60),
      new THREE.MeshStandardMaterial({ map: planterTex, roughness: 0.85 })
    );
    extPlanterLeaf.position.set(-3.4, 0.62, -6.85);

    scene.add(
      leftWall, leftCedarFeature, rightWall, rightCedarPier, ceiling,
      tealCoveBack, tealCoveL, tealCoveR, sill, header,
      balcDeck, balcRailGlass, balcRailTeal, extPlanterBox, extPlanterLeaf
    );

    // ---- Subtle Warm Fairy Lights draped cleanly along the top window transom ----
    const fairyBulbs = [];
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: new THREE.Color(0xffb456),
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    for (let i = 0; i <= 14; i++) {
      const frac = i / 14;
      const x = -4.9 + frac * 9.8;
      const baseY = 3.74 - Math.sin(frac * Math.PI) * 0.34;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), bulbMat);
      b.position.set(x, baseY, -4.65);
      b.userData = { x, baseY, ph: i * 0.45 };
      scene.add(b);
      fairyBulbs.push(b);
    }

    // ---- Occasional Shooting Star streaking across the starry Eden Colony night sky ----
    const meteor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.14, 7.2, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.5, 3.2), transparent: true, opacity: 0.85, fog: false })
    );
    meteor.rotation.z = 1.15;
    scene.add(meteor);

    // ---- Real Game GLBs (Eden Villa Suite Furnishings, Hero, Any Sleepover/Match-Night Guest & Cat) ----
    const [sato, friend, cat] = await Promise.all([
      placeGLB(scene, heroSpec.model, { x: -0.92, y: 0, z: 0.45, height: heroSpec.height, rotY: 0.62, rig: true }),
      placeGLB(scene, friendSpec.model, { x: 0.96, y: 0, z: 0.32, height: friendSpec.height, rotY: -0.68, rig: true }),
      placeGLB(scene, './art/farm/models/cat.glb', { x: 0.02, y: 0.02, z: -0.95, height: 0.40, rotY: 0.22 }),
      placeGLB(scene, './art/farm/models/double_bed.glb', { x: -2.9, y: 0, z: -2.1, height: 1.35, rotY: Math.PI / 2 }),
      placeGLB(scene, './art/farm/models/side_table.glb', { x: -2.5, y: 0, z: -0.35, height: 0.72, rotY: 0 }),
      placeGLB(scene, './art/farm/models/lamp.glb', { x: -2.5, y: 0.72, z: -0.35, height: 0.65, rotY: 0 }),
      placeGLB(scene, './art/farm/models/sofa.glb', { x: 2.55, y: 0, z: -2.1, height: 1.15, rotY: -0.55 }),
      placeGLB(scene, './art/farm/models/bookcase_small.glb', { x: 3.9, y: 0, z: -0.5, height: 1.85, rotY: -Math.PI / 2 }),
      placeGLB(scene, './art/farm/models/cat_bed.glb', { x: 0.02, y: 0.01, z: -0.95, height: 0.22, rotY: 0 }),
      placeGLB(scene, './art/farm/models/glow_lamp.glb', { x: 3.6, y: 0, z: -3.5, height: 1.35, rotY: 0 }),
      placeGLB(scene, './art/farm/models/table.glb', { x: 0.0, y: 0, z: 1.35, height: 0.56, rotY: 0 }),
    ]);

    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.2, 2.25, 4.8),
      new THREE.Vector3(-1.3, 1.92, 5.1),
      new THREE.Vector3(1.8, 1.92, 5.0),
      new THREE.Vector3(0.0, 2.02, 5.7),
      new THREE.Vector3(0.0, 2.15, 6.2),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 2.1, -5.0),
      new THREE.Vector3(-0.25, 1.25, -0.6),
      new THREE.Vector3(0.25, 1.25, -0.8),
      new THREE.Vector3(0.0, 1.55, -2.8),
      new THREE.Vector3(0.0, 1.75, -3.4),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        colony.update(timeSec);
        moonShafts.update(timeSec);

        for (const b of fairyBulbs) {
          b.position.x = b.userData.x + Math.sin(timeSec * 1.4 + b.userData.ph) * 0.025;
          b.position.y = b.userData.baseY + Math.cos(timeSec * 1.1 + b.userData.ph) * 0.015;
        }

        lampWarmA.intensity = 9.2 + Math.sin(timeSec * 3.8) * 0.45;
        lampWarmB.intensity = 7.4 + Math.cos(timeSec * 3.2) * 0.4;

        const mCycle = (timeSec + 1.5) % 9.0;
        const mVis = mCycle < 1.6;
        meteor.visible = mVis;
        if (mVis) {
          const mp = mCycle / 1.6;
          meteor.position.set(THREE.MathUtils.lerp(28, -28, mp), THREE.MathUtils.lerp(22, 10, mp), -46);
        }

        // Gentle, natural conversation motion (keep head rotation very subtle so chibi faces stay crisp and clean!)
        for (const [actor, ph] of [[sato, 0], [friend, 1.6]]) {
          if (actor && actor.userData.limbs) {
            const l = actor.userData.limbs;
            l.head.rotation.x = Math.sin(timeSec * 1.6 + ph) * 0.032;
            l.head.rotation.y = Math.sin(timeSec * 0.7 + ph) * 0.045;
            l.A.rotation.z = 0.52;
            l.B.rotation.z = -0.52;
          }
        }
        if (cat) cat.scale.set(1, 1 + Math.sin(timeSec * 2.1) * 0.02, 1);

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
