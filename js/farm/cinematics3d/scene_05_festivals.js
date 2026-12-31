import * as THREE from 'three';
import {
  loadTiledTex,
  placeGLB,
  buildColonyMegastructure,
  buildProceduralTerrain,
  createEZTree,
} from './engine.js';

export const SCENE_05_FESTIVALS = {
  id: 'festivals',
  number: '05',
  name: 'Festivals',
  shortDesc: 'Willowfall Square night festival · Anchored lantern poles, glowing stall fixtures, rising paper lanterns & rocket fireworks',
  duration: 18.0,
  music: './art/farm/music/festival.mp3',
  musicLabel: 'festival.mp3',
  bloomStrength: 0.40,
  bloomThreshold: 1.16,
  warmth: 1.12,
  kicker: 'Willowfall Square · Seasonal Celebration',
  title: 'Lantern & Harvest Festival',
  subtitle: 'Paper lanterns rise from the glowing square toward the curving colony sky as all of Willowfall gathers.',
  titleStart: 13.4,
  titleEnd: 18.0,
  techSummary:
    'Three.js r170 · Physically anchored festival lantern poles & festoon cables · Real fixture PointLights inside colony lamps, hanging stall lanterns & plaza lantern pavilion · Shaded multi-part sky lanterns rising from the square · Rocket-trail fireworks · HDR Bloom',
  beats: [
    { t: 0.0, label: '1 · Willowfall Plaza' },
    { t: 4.5, label: '2 · Lantern Stalls & Friends' },
    { t: 9.0, label: '3 · Sky Lantern Release' },
    { t: 13.5, label: '4 · Fireworks Finale' },
  ],

  async build(scene) {
    scene.fog = new THREE.FogExp2(0x10172b, 0.0082);

    scene.add(new THREE.HemisphereLight(0x3a528a, 0x3b2618, 0.85));
    const moonKey = new THREE.DirectionalLight(0x7fa4e6, 0.85);
    moonKey.position.set(-20, 35, 22);
    moonKey.castShadow = true;
    scene.add(moonKey);

    const colony = buildColonyMegastructure(scene, 'festival');

    // ---- Cobblestone Festival Square surrounded by Sculpted Night Hills & EZ-Trees ----
    const { heightFn: terrH } = buildProceduralTerrain(scene, {
      plazaRadius: 15,
      plazaCenterZ: -4,
      hillAmp: 8.5,
      plazaTexUrl: './art/farm/textures/cobble.webp',
      plazaColor: 0x867e88,
      grassLow: 0x2c423a,
      grassHigh: 0x3b4e54,
      rockColor: 0x343a4d,
      nightTint: 0.72,
    });
    for (const [seed, x, z, h, style] of [
      [51, -18, -20, 9.0, 'twilight'],
      [52, -7, -25, 8.6, 'blossom'],
      [53, 8, -25, 8.8, 'blossom'],
      [54, 19, -20, 9.2, 'twilight'],
    ]) {
      scene.add(createEZTree({ seed, height: h, style, x, y: terrH(x, z), z }));
    }

    // ---- Physically Anchored Timber & Brass Festival Poles + Festoon String Lights ----
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3c2b22, roughness: 0.78 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc99c52, roughness: 0.35, metalness: 0.72 });
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xffd79e,
      emissive: new THREE.Color(0xff9b38),
      emissiveIntensity: 1.45,
      roughness: 0.55,
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d0,
      emissive: new THREE.Color(0xffb454),
      emissiveIntensity: 1.65,
      roughness: 0.3,
    });
    const cableMat = new THREE.LineBasicMaterial({ color: 0x2d2420 });

    const lampLights = [];
    function addHangingLantern(x, y, z, withLight = false) {
      const lg = new THREE.Group();
      lg.position.set(x, y, z);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6), poleMat);
      cord.position.y = 0.26;
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 10), poleMat);
      capTop.position.y = 0.16;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), shadeMat);
      body.scale.set(1.0, 1.25, 1.0);
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.04, 10), brassMat);
      capBot.position.y = -0.22;
      lg.add(cord, capTop, body, capBot);
      if (withLight) {
        const pl = new THREE.PointLight(0xffa448, 8.5, 16, 1.7);
        pl.position.set(0, -0.05, 0);
        lg.add(pl);
        lampLights.push(pl);
      }
      scene.add(lg);
      return lg;
    }

    // 6 real timber festival poles anchoring every single overhead string-light cable!
    for (const z of [-7.5, -2.5, 2.5]) {
      for (const sx of [-7.6, 7.6]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 5.2, 10), poleMat);
        pole.position.set(sx, 2.6, z);
        pole.castShadow = true;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.35, 10), poleMat);
        base.position.set(sx, 0.175, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), poleMat);
        arm.position.set(sx - Math.sign(sx) * 0.35, 4.75, z);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), brassMat);
        finial.position.set(sx, 5.24, z);
        scene.add(pole, base, arm, finial);
        addHangingLantern(sx - Math.sign(sx) * 0.72, 4.38, z, z === -2.5);
      }

      // Festoon cable physically tied from pole (-7.6) to pole (+7.6)
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const frac = i / 14;
        const x = -7.6 + frac * 15.2;
        const sag = -Math.sin(frac * Math.PI) * 0.95;
        pts.push(new THREE.Vector3(x, 4.82 + sag, z));
        if (i > 1 && i < 13 && i % 2 === 0) {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6), poleMat);
          cap.position.set(x, 4.78 + sag, z);
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), bulbMat);
          b.position.set(x, 4.70 + sag, z);
          scene.add(cap, b);
        }
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    }

    // Real glowing glass globes + warm PointLights mounted directly inside the two colony_lamp heads
    for (const lx of [-6.0, 6.0]) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), bulbMat);
      globe.position.set(lx, 2.85, 0.8);
      const pl = new THREE.PointLight(0xffad52, 9.5, 16, 1.7);
      pl.position.set(lx, 2.85, 0.8);
      scene.add(globe, pl);
      lampLights.push(pl);
    }

    // Hanging lanterns right under the market stall eaves
    addHangingLantern(-5.2, 2.45, -2.5, true);
    addHangingLantern(5.2, 2.45, -2.5, true);

    // ---- 110 Shaded Multi-Part Paper Sky Lanterns (Rising naturally from the square!) ----
    const LANTERN_N = 110;
    const skyPaperMat = new THREE.MeshStandardMaterial({
      color: 0xffd088,
      emissive: new THREE.Color(0xff8c2b),
      emissiveIntensity: 1.25,
      roughness: 0.72,
    });
    const skyRimMat = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.85 });
    const lanternBodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.34, 10), skyPaperMat, LANTERN_N);
    const lanternRims = new THREE.InstancedMesh(new THREE.TorusGeometry(0.13, 0.018, 6, 12), skyRimMat, LANTERN_N);

    const lanternData = [];
    const dummy = new THREE.Object3D();
    let sd = 5150;
    const rand = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < LANTERN_N; i++) {
      lanternData.push({
        x: (rand() - 0.5) * 24,
        z: -16 + rand() * 20,
        tLaunch: rand() * 14.0,
        vy: 0.65 + rand() * 0.75,
        ph: rand() * 6.28,
        sway: 0.35 + rand() * 0.5,
      });
    }
    scene.add(lanternBodies, lanternRims);

    // ---- 3D Rocket-Trail + Expanding Firework Bursts ----
    const BURSTS = [
      { cx: -6.5, cy: 14.5, cz: -18, t0: 8.5, col: new THREE.Color(2.6, 1.8, 0.65) },
      { cx: 6.2, cy: 16.0, cz: -20, t0: 10.6, col: new THREE.Color(2.6, 0.85, 1.45) },
      { cx: 0.0, cy: 17.5, cz: -22, t0: 12.8, col: new THREE.Color(0.75, 2.0, 2.8) },
      { cx: -4.2, cy: 15.8, cz: -19, t0: 14.8, col: new THREE.Color(2.5, 1.35, 0.75) },
      { cx: 4.8, cy: 15.2, cz: -19, t0: 15.8, col: new THREE.Color(2.2, 1.1, 2.6) },
    ];
    const SP_PER_BURST = 52;
    const fwMeshes = [];
    for (const b of BURSTS) {
      const m = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.095, 6, 6),
        new THREE.MeshBasicMaterial({ color: b.col }),
        SP_PER_BURST
      );
      const rocket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.06, 1.4, 6),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.9) })
      );
      rocket.visible = false;
      scene.add(m, rocket);
      const dirs = [];
      for (let i = 0; i < SP_PER_BURST; i++) {
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);
        const spd = 2.4 + rand() * 2.2;
        dirs.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * spd, Math.cos(phi) * spd, Math.sin(phi) * Math.sin(theta) * spd));
      }
      fwMeshes.push({ mesh: m, rocket, b, dirs });
    }

    // ---- Real Game GLBs (Townsfolk in Festival Attire + Stalls + Banquet + Trees) ----
    const [sato, rell, yui, lark, oduya, mori] = await Promise.all([
      placeGLB(scene, './art/farm/models/sato_festival.glb', { x: -1.1, y: 0, z: 2.2, height: 1.66, rotY: Math.PI * 0.94, rig: true }),
      placeGLB(scene, './art/farm/models/rell_festival.glb', { x: 1.1, y: 0, z: 2.3, height: 1.72, rotY: Math.PI * 1.06, rig: true }),
      placeGLB(scene, './art/farm/models/yui.glb', { x: -3.6, y: 0, z: -0.2, height: 1.62, rotY: 2.6, rig: true }),
      placeGLB(scene, './art/farm/models/lark.glb', { x: 3.8, y: 0, z: -0.4, height: 1.64, rotY: -2.6, rig: true }),
      placeGLB(scene, './art/farm/models/oduya.glb', { x: -5.2, y: 0, z: -4.2, height: 1.74, rotY: 0.7, rig: true }),
      placeGLB(scene, './art/farm/models/mori.glb', { x: 5.2, y: 0, z: -4.0, height: 1.68, rotY: -0.7, rig: true }),
      placeGLB(scene, './art/farm/models/market_stall.glb', { x: -5.8, y: 0, z: -3.2, height: 3.4, rotY: 0.55 }),
      placeGLB(scene, './art/farm/models/market_stall.glb', { x: 5.8, y: 0, z: -3.2, height: 3.4, rotY: -0.55 }),
      placeGLB(scene, './art/farm/models/table.glb', { x: 0, y: 0, z: -3.5, height: 0.92, rotY: 0 }),
      placeGLB(scene, './art/farm/models/founders_cake.glb', { x: 0, y: 0.92, z: -3.5, height: 0.55, rotY: 0 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: -9.5, y: 0, z: -11.0, height: 6.8, rotY: 0.5 }),
      placeGLB(scene, './art/farm/models/tree_blossom.glb', { x: 9.5, y: 0, z: -11.0, height: 6.8, rotY: 2.2 }),
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: -12.0, y: 0, z: -15.5, height: 6.5, rotY: 0.25 }),
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: 0.0, y: 0, z: -17.0, height: 6.8, rotY: 0 }),
      placeGLB(scene, './art/farm/models/townhouse.glb', { x: 12.0, y: 0, z: -15.5, height: 6.5, rotY: -0.25 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: -6.0, y: 0, z: 0.8, height: 3.2, rotY: 0 }),
      placeGLB(scene, './art/farm/models/colony_lamp.glb', { x: 6.0, y: 0, z: 0.8, height: 3.2, rotY: 0 }),
    ]);

    const actors = [sato, rell, yui, lark, oduya, mori];
    const camPos = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-10, 4.8, 10.5),
      new THREE.Vector3(-4.2, 2.6, 9.2),
      new THREE.Vector3(4.0, 2.6, 9.6),
      new THREE.Vector3(0.0, 2.8, 12.6),
      new THREE.Vector3(0.0, 3.0, 13.8),
    ]);
    const camLook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.2, -5.0),
      new THREE.Vector3(0, 1.8, -2.5),
      new THREE.Vector3(0, 3.6, -10.0),
      new THREE.Vector3(0, 4.2, -10.0),
      new THREE.Vector3(0, 4.8, -11.0),
    ]);

    return {
      update(camera, timeSec, freeOrbit) {
        colony.update(timeSec);

        // Subtle warm candle flicker on physical fixture lights
        lampLights.forEach((pl, idx) => {
          pl.intensity = 8.2 + Math.sin(timeSec * 3.8 + idx * 1.7) * 0.65;
        });

        // Sky lanterns launch gently from plaza level (y ~ 1.4m) and drift skyward
        for (let i = 0; i < LANTERN_N; i++) {
          const l = lanternData[i];
          const age = (timeSec + l.tLaunch) % 22.0;
          const y = 1.4 + age * l.vy;
          const fadeIn = THREE.MathUtils.smoothstep(age, 0.0, 1.2);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(y, 19.0, 23.0);
          const sc = Math.max(0.001, fadeIn * fadeOut);
          const px = l.x + Math.sin(timeSec * 0.85 + l.ph) * l.sway;
          const rz = Math.sin(timeSec + l.ph) * 0.07;

          dummy.position.set(px, y, l.z);
          dummy.rotation.set(0, timeSec * 0.35 + l.ph, rz);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          lanternBodies.setMatrixAt(i, dummy.matrix);

          dummy.position.set(px, y - 0.16 * sc, l.z);
          dummy.rotation.set(Math.PI / 2, 0, rz);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          lanternRims.setMatrixAt(i, dummy.matrix);
        }
        lanternBodies.instanceMatrix.needsUpdate = true;
        lanternRims.instanceMatrix.needsUpdate = true;

        // Rocket launch trail -> 3D firework burst
        for (const fw of fwMeshes) {
          const dt = timeSec - fw.b.t0;
          const launching = dt > -1.0 && dt <= 0;
          fw.rocket.visible = launching;
          if (launching) {
            const rp = dt + 1.0; // 0..1
            fw.rocket.position.set(fw.b.cx, THREE.MathUtils.lerp(2.5, fw.b.cy, rp), fw.b.cz);
          }

          const active = dt > 0 && dt < 2.6;
          fw.mesh.visible = active;
          if (active) {
            const p = dt / 2.6;
            const scale = Math.max(0.001, (1 - p) * 1.25);
            for (let i = 0; i < SP_PER_BURST; i++) {
              const d = fw.dirs[i];
              dummy.position.set(
                fw.b.cx + d.x * dt * (1 - p * 0.35),
                fw.b.cy + d.y * dt - 1.45 * dt * dt,
                fw.b.cz + d.z * dt * (1 - p * 0.35)
              );
              dummy.scale.setScalar(scale);
              dummy.updateMatrix();
              fw.mesh.setMatrixAt(i, dummy.matrix);
            }
            fw.mesh.instanceMatrix.needsUpdate = true;
          }
        }

        // Joyful townsfolk gazing up gently
        const lookUp = THREE.MathUtils.smoothstep(timeSec, 7.5, 11.0);
        actors.forEach((a, idx) => {
          if (!a || !a.userData.limbs) return;
          const l = a.userData.limbs;
          l.head.rotation.x = -0.24 * lookUp + Math.sin(timeSec * 1.7 + idx) * 0.03;
          l.A.rotation.z = 0.52 + Math.sin(timeSec * 3.0 + idx) * 0.06 * lookUp;
          l.B.rotation.z = -0.52 - Math.sin(timeSec * 3.0 + idx) * 0.06 * lookUp;
        });

        if (!freeOrbit) {
          const u = Math.min(Math.max(timeSec / 18.0, 0), 1);
          camera.position.copy(camPos.getPoint(u));
          camera.lookAt(camLook.getPoint(u));
        }
      },
    };
  },
};
