// Three.js WebGL2 code-rendered cinematics player for Sato's Harvest
// Zero RunPod cost, zero external CDN dependencies, offline-ready.
import * as THREE from 'three';
import { createPostProcessor, applySceneEnvironment } from './cinematics3d/engine.js';
import { SCENE_01_OPENING } from './cinematics3d/scene_01_opening.js';
import { SCENE_02_BOSS_INTRO } from './cinematics3d/scene_02_boss_intro.js';
import { SCENE_03_BOSS_OUTRO } from './cinematics3d/scene_03_boss_outro.js';
import { SCENE_04_EDEN_VILLA } from './cinematics3d/scene_04_eden_villa.js';
import { SCENE_05_FESTIVALS } from './cinematics3d/scene_05_festivals.js';
import { SCENE_06_MARRIAGE } from './cinematics3d/scene_06_marriage.js';
import { SCENE_07_HEARTS } from './cinematics3d/scene_07_hearts.js';
import { SCENE_08_SLEEPOVER } from './cinematics3d/scene_08_sleepover.js';

const SCENE_MAP = {
  title: { spec: SCENE_01_OPENING, env: 'dawn' },
  opening: { spec: SCENE_01_OPENING, env: 'dawn' },
  boss_intro: { spec: SCENE_02_BOSS_INTRO, env: 'storm' },
  boss_outro: { spec: SCENE_03_BOSS_OUTRO, env: 'dawn' },
  villa: { spec: SCENE_04_EDEN_VILLA, env: 'dawn' },
  festival: { spec: SCENE_05_FESTIVALS, env: 'night' },
  wedding: { spec: SCENE_06_MARRIAGE, env: 'dawn' },
  bond: { spec: SCENE_07_HEARTS, env: 'dusk' },
  sleepover: { spec: SCENE_08_SLEEPOVER, env: 'interior' },
};

function easeOutExpo(x) {
  return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -9 * x);
}

function disposeScene(sc) {
  if (!sc) return;
  sc.traverse((o) => {
    if (o.geometry && o.userData && o.userData.disposable) o.geometry.dispose();
  });
}

// Mounts a live looping 3D WebGL2 backdrop inside #titleArt (pauses automatically when hidden)
export function mountBackdrop(el, kind = 'title') {
  if (!el) return () => {};
  const entry = SCENE_MAP[kind] || SCENE_MAP.title;
  const spec = entry.spec;

  el.innerHTML = '';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  el.appendChild(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('[cinematics] WebGL2 backdrop unavailable:', err);
    return () => {};
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1400);
  const post = createPostProcessor(renderer);
  const scene = new THREE.Scene();
  applySceneEnvironment(renderer, scene, entry.env);

  let ctrl = null;
  let stopped = false;
  let rafId = 0;
  let t = 0;
  let lastNow = performance.now();

  const resize = () => {
    if (stopped) return;
    const w = Math.max(2, el.clientWidth || window.innerWidth);
    const h = Math.max(2, el.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    post.setSize(Math.floor(w * pr), Math.floor(h * pr));
  };
  window.addEventListener('resize', resize);
  resize();

  const tick = (now) => {
    if (stopped) return;
    rafId = requestAnimationFrame(tick);
    const parentSection = el.closest('section');
    if (document.hidden || (parentSection && parentSection.hidden)) {
      lastNow = now;
      return;
    }
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    if (!ctrl) return;
    t = (t + dt) % spec.duration;
    ctrl.update(camera, t, false);
    post.render(
      scene,
      camera,
      t,
      true,
      spec.bloomStrength ?? 0.36,
      spec.bloomThreshold ?? 1.22,
      spec.warmth ?? 1.0,
      spec.focusDist ?? 13.5,
      spec.dofStrength ?? 0.45
    );
  };

  spec.build(scene, null).then((built) => {
    if (stopped) return;
    ctrl = built;
    lastNow = performance.now();
    rafId = requestAnimationFrame(tick);
  }).catch((err) => console.warn('[cinematics] backdrop build error:', err));

  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    disposeScene(scene);
    renderer.dispose();
    if (canvas.parentNode === el) el.removeChild(canvas);
  };
}

// Plays a fullscreen skippable 3D WebGL2 cutscene overlay
export function playCinematic(kind, opts = {}) {
  const entry = SCENE_MAP[kind];
  if (!entry) return Promise.resolve();
  const spec = entry.spec;

  // Build dynamic variant descriptor so ALL romance partners, buddies & sleepover guests work
  let variant = null;
  const wantedId = opts.variantId || opts.mech || opts.partnerId || opts.npcId || opts.guestId;
  if (spec.variants && spec.variants.length) {
    variant = spec.variants.find((v) => v.id === wantedId) || null;
  }
  if (!variant && wantedId) {
    variant = { id: wantedId };
  }
  if (variant || opts.heroIsRell || opts.kind) {
    variant = { ...(variant || {}), id: wantedId || (variant && variant.id), heroIsRell: !!opts.heroIsRell, kind: opts.kind || (variant && variant.kind) };
  }

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:9999;background:#05070c;overflow:hidden;',
      'opacity:0;transition:opacity 0.35s ease;font-family:inherit;color:#fffdf7;',
    ].join('');

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    overlay.appendChild(canvas);

    const lbTop = document.createElement('div');
    lbTop.style.cssText = 'position:absolute;left:0;right:0;top:0;height:6.5%;background:#040508;pointer-events:none;z-index:2;';
    const lbBot = document.createElement('div');
    lbBot.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:6.5%;background:#040508;pointer-events:none;z-index:2;';
    overlay.append(lbTop, lbBot);

    const titleWrap = document.createElement('div');
    titleWrap.style.cssText = [
      'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;',
      'justify-content:flex-start;padding-top:12.5%;pointer-events:none;z-index:3;opacity:0;text-align:center;',
      'background:radial-gradient(ellipse 68% 38% at 50% 24%,rgba(8,14,28,0.52),rgba(8,14,28,0) 76%);',
    ].join('');

    const kickerEl = document.createElement('div');
    kickerEl.style.cssText = 'font-size:12px;letter-spacing:0.34em;text-transform:uppercase;color:#ffe2a8;text-shadow:0 2px 10px rgba(0,0,0,0.88);margin-bottom:9px;';
    kickerEl.textContent = opts.kicker || (variant && variant.kicker) || spec.kicker || '';

    const ruleEl = document.createElement('div');
    ruleEl.style.cssText = 'width:110px;height:1px;margin:2px 0 11px;background:linear-gradient(90deg,rgba(255,226,168,0),rgba(255,226,168,0.85),rgba(255,226,168,0));transform-origin:center;';

    const h2El = document.createElement('h2');
    h2El.style.cssText = 'margin:0;font-family:Georgia,"Times New Roman",serif;font-size:clamp(32px,4.8vw,58px);font-weight:600;color:#fffdf7;text-shadow:0 4px 26px rgba(10,14,24,0.88),0 0 34px rgba(255,196,112,0.3);';
    h2El.textContent = opts.title || (variant && variant.title) || spec.title || spec.name;

    const subEl = document.createElement('div');
    subEl.style.cssText = 'margin-top:10px;font-size:14px;color:rgba(255,250,240,0.96);max-width:540px;line-height:1.5;padding:0 20px;text-shadow:0 2px 14px rgba(6,10,20,0.96);';
    subEl.textContent = opts.subtitle || (variant && variant.subtitle) || spec.subtitle || '';

    titleWrap.append(kickerEl, ruleEl, h2El, subEl);
    overlay.appendChild(titleWrap);

    const skipHint = document.createElement('div');
    skipHint.style.cssText = [
      'position:absolute;right:18px;bottom:8.5%;z-index:4;padding:5px 12px;border-radius:999px;',
      'background:rgba(10,14,22,0.66);border:1px solid rgba(255,255,255,0.16);',
      'font-size:11.5px;color:rgba(255,255,255,0.78);cursor:pointer;backdrop-filter:blur(6px);',
    ].join('');
    skipHint.textContent = 'Click or press Space / Esc to skip';
    overlay.appendChild(skipHint);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      console.warn('[cinematics] WebGL2 overlay unavailable:', err);
      overlay.remove();
      resolve();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 1400);
    const post = createPostProcessor(renderer);
    const scene = new THREE.Scene();
    applySceneEnvironment(renderer, scene, entry.env);

    let done = false;
    let rafId = 0;
    let ctrl = null;
    let t = 0;
    let lastNow = performance.now();

    const resize = () => {
      if (done) return;
      const w = Math.max(2, window.innerWidth);
      const h = Math.max(2, window.innerHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const pr = renderer.getPixelRatio();
      post.setSize(Math.floor(w * pr), Math.floor(h * pr));
    };
    window.addEventListener('resize', resize);
    resize();

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      overlay.removeEventListener('click', finish);
      overlay.style.opacity = '0';
      setTimeout(() => {
        disposeScene(scene);
        renderer.dispose();
        overlay.remove();
        resolve();
      }, 320);
    };

    const onKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    overlay.addEventListener('click', finish);

    const dur = spec.duration || 18.0;
    const ts = spec.titleStart ?? dur * 0.72;
    const te = spec.titleEnd ?? dur;

    const tick = (now) => {
      if (done) return;
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      if (!ctrl) return;
      t += dt;
      if (t >= dur) {
        finish();
        return;
      }

      ctrl.update(camera, t, false);

      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, te - 0.9, te);
      const show = t >= ts && t <= te;
      const pK = show ? easeOutExpo(Math.min(1, (t - ts) / 0.85)) * fadeOut : 0;
      const pR = show ? easeOutExpo(Math.min(1, Math.max(0, t - ts - 0.16) / 0.75)) * fadeOut : 0;
      const pH = show ? easeOutExpo(Math.min(1, Math.max(0, t - ts - 0.25) / 1.0)) * fadeOut : 0;
      const pS = show ? easeOutExpo(Math.min(1, Math.max(0, t - ts - 0.48) / 0.95)) * fadeOut : 0;
      titleWrap.style.opacity = Math.max(pK, pH).toFixed(3);
      kickerEl.style.opacity = pK.toFixed(3);
      kickerEl.style.transform = `translateY(${((1 - pK) * 10).toFixed(1)}px)`;
      ruleEl.style.opacity = pR.toFixed(3);
      ruleEl.style.transform = `scaleX(${pR.toFixed(3)})`;
      h2El.style.opacity = pH.toFixed(3);
      h2El.style.transform = `translateY(${((1 - pH) * 16).toFixed(1)}px)`;
      h2El.style.letterSpacing = `${(0.11 - 0.07 * pH).toFixed(3)}em`;
      subEl.style.opacity = pS.toFixed(3);
      subEl.style.transform = `translateY(${((1 - pS) * 12).toFixed(1)}px)`;

      post.render(
        scene,
        camera,
        t,
        true,
        spec.bloomStrength ?? 0.38,
        spec.bloomThreshold ?? 1.2,
        spec.warmth ?? 1.0,
        spec.focusDist ?? 13.5,
        spec.dofStrength ?? 0.45
      );
    };

    spec.build(scene, variant).then((built) => {
      if (done) return;
      ctrl = built;
      lastNow = performance.now();
      rafId = requestAnimationFrame(tick);
    }).catch((err) => {
      console.warn('[cinematics] build error:', err);
      finish();
    });
  });
}
