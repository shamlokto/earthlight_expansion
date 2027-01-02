// Decodes de novo ROM-free unit art from js/art/own.js + generates bespoke procedural hulls
// (Hyperion, Hyperion Kai, Vespera's Chimera bio-ships, Eden Ascendant Carrier, Syndicate Corsair hulls,
// Titan Gate Fortress Bastion) & custom portraits + art/farm/people/*.webp mapping.
import { ownArt, ownRgba } from '../art/own.js';
import { SHIP_TYPES } from './roster.js';

const spriteCache = new Map();
const previewUrlCache = new Map();
const portraitCache = new Map();

function rgbaToCanvas(rgbaObj) {
  const c = document.createElement('canvas');
  c.width = rgbaObj.w;
  c.height = rgbaObj.h;
  const ctx = c.getContext('2d');
  const img = new ImageData(rgbaObj.data, rgbaObj.w, rgbaObj.h);
  ctx.putImageData(img, 0, 0);
  return c;
}

function drawProcHyperion(kai) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);

  if (kai) {
    // Sovereign Celestial Hyperion Kai — delta-canard pearlescent white/navy/gold/cyan-violet
    const tg = g.createRadialGradient(-20, 0, 2, -20, 0, 16);
    tg.addColorStop(0, 'rgba(180,255,255,0.95)');
    tg.addColorStop(0.5, 'rgba(120,160,255,0.55)');
    tg.addColorStop(1, 'rgba(140,80,255,0)');
    g.fillStyle = tg;
    g.beginPath(); g.arc(-20, 0, 16, 0, Math.PI * 2); g.fill();

    g.fillStyle = '#e9f2ff';
    g.beginPath();
    g.moveTo(24, 0);
    g.lineTo(4, -7);
    g.lineTo(-10, -26);
    g.lineTo(-18, -22);
    g.lineTo(-12, -6);
    g.lineTo(-20, -4);
    g.lineTo(-20, 4);
    g.lineTo(-12, 6);
    g.lineTo(-18, 22);
    g.lineTo(-10, 26);
    g.lineTo(4, 7);
    g.closePath();
    g.fill();

    g.fillStyle = '#141e38';
    g.beginPath();
    g.moveTo(14, 0);
    g.lineTo(-6, -15);
    g.lineTo(-14, -12);
    g.lineTo(-8, 0);
    g.lineTo(-14, 12);
    g.lineTo(-6, 15);
    g.closePath();
    g.fill();

    g.strokeStyle = '#f5cc6c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(20, 0); g.lineTo(-10, -21);
    g.moveTo(20, 0); g.lineTo(-10, 21);
    g.stroke();

    g.strokeStyle = '#78f5ff';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(8, -5); g.lineTo(29, -3);
    g.moveTo(8, 5); g.lineTo(29, 3);
    g.stroke();

    g.fillStyle = '#78f5ff';
    g.beginPath(); g.ellipse(6, 0, 6, 2.6, 0, 0, Math.PI * 2); g.fill();
  } else {
    // Hyperion — emerald & gunmetal long-range sniper interceptor
    g.fillStyle = '#1c2b28';
    g.beginPath();
    g.moveTo(24, 0); g.lineTo(-6, -20); g.lineTo(-16, -15);
    g.lineTo(-12, 0); g.lineTo(-16, 15); g.lineTo(-6, 20);
    g.closePath(); g.fill();

    g.fillStyle = '#3ce08e';
    g.beginPath();
    g.moveTo(20, 0); g.lineTo(-4, -12); g.lineTo(-12, 0); g.lineTo(-4, 12);
    g.closePath(); g.fill();

    g.strokeStyle = '#9effcc';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(10, 0); g.lineTo(29, 0); g.stroke();
  }
  return c;
}

function drawProcEdenCarrier() {
  // Ascendant Strike Carrier — dual flight-deck royal-navy / alabaster / gold-trimmed fleet carrier
  const c = document.createElement('canvas');
  c.width = 80; c.height = 80;
  const g = c.getContext('2d');
  g.translate(40, 40);

  // Subtle cyan reactor aura at stern
  const tg = g.createRadialGradient(-26, 0, 2, -26, 0, 18);
  tg.addColorStop(0, 'rgba(110, 235, 255, 0.85)');
  tg.addColorStop(1, 'rgba(50, 140, 255, 0)');
  g.fillStyle = tg;
  g.beginPath(); g.arc(-26, 0, 18, 0, Math.PI * 2); g.fill();

  // Main twin-prong carrier hull
  g.fillStyle = '#1c3258';
  g.strokeStyle = '#6ad4ff';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(32, -9);
  g.lineTo(32, -2);
  g.lineTo(14, -2);
  g.lineTo(14, 2);
  g.lineTo(32, 2);
  g.lineTo(32, 9);
  g.lineTo(12, 20);
  g.lineTo(-26, 22);
  g.lineTo(-32, 12);
  g.lineTo(-24, 0);
  g.lineTo(-32, -12);
  g.lineTo(-26, -22);
  g.lineTo(12, -20);
  g.closePath();
  g.fill();
  g.stroke();

  // Flight decks (upper & lower runways)
  g.fillStyle = '#dce8fa';
  g.fillRect(-18, -16, 42, 7);
  g.fillRect(-18, 9, 42, 7);

  // Illuminated catapult centerlines
  g.strokeStyle = '#68f0ff';
  g.lineWidth = 1.6;
  g.setLineDash([4, 3]);
  g.beginPath();
  g.moveTo(-14, -12.5); g.lineTo(28, -12.5);
  g.moveTo(-14, 12.5); g.lineTo(28, 12.5);
  g.stroke();
  g.setLineDash([]);

  // Central command island & gold trim
  g.fillStyle = '#0f1b33';
  g.strokeStyle = '#f5cc6c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.roundRect(-14, -6, 24, 12, 3);
  g.fill();
  g.stroke();

  g.fillStyle = '#8ef7ff';
  g.beginPath(); g.arc(2, 0, 2.8, 0, Math.PI * 2); g.fill();
  return c;
}

function drawProcSyndicate(kind) {
  const c = document.createElement('canvas');
  c.width = 76; c.height = 76;
  const g = c.getContext('2d');
  g.translate(38, 38);

  if (kind === 'proc_corsair_carrier') {
    // Free Belt Syndicate Pocket Carrier — copper/amber industrial flight deck + outrigger hangars
    g.fillStyle = '#332011';
    g.strokeStyle = '#f0a838';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(28, -7);
    g.lineTo(28, 7);
    g.lineTo(10, 20);
    g.lineTo(-22, 22);
    g.lineTo(-28, 10);
    g.lineTo(-22, 0);
    g.lineTo(-28, -10);
    g.lineTo(-22, -22);
    g.lineTo(10, -20);
    g.closePath();
    g.fill();
    g.stroke();

    // Recessed amber launch deck
    g.fillStyle = '#5c3818';
    g.fillRect(-16, -11, 38, 22);
    g.strokeStyle = '#ffd170';
    g.lineWidth = 1.5;
    g.setLineDash([4, 3]);
    g.beginPath();
    g.moveTo(-12, -5); g.lineTo(24, -5);
    g.moveTo(-12, 5); g.lineTo(24, 5);
    g.stroke();
    g.setLineDash([]);

    // Offset bridge pod
    g.fillStyle = '#1f140c';
    g.strokeStyle = '#e59235';
    g.lineWidth = 1.4;
    g.fillRect(-10, -18, 16, 6);
    g.strokeRect(-10, -18, 16, 6);
    g.fillStyle = '#ffdf88';
    g.beginPath(); g.arc(4, 0, 2.5, 0, Math.PI * 2); g.fill();
  } else if (kind === 'proc_syndicate_bb') {
    // Syndicate Dreadnought — heavy armored amber/bronze/gunmetal broadside warship
    const glow = g.createRadialGradient(-22, 0, 2, -22, 0, 16);
    glow.addColorStop(0, 'rgba(255, 190, 75, 0.85)');
    glow.addColorStop(1, 'rgba(240, 120, 30, 0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(-22, 0, 16, 0, Math.PI * 2); g.fill();

    g.fillStyle = '#2e1d12';
    g.strokeStyle = '#f5b84c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(14, -14);
    g.lineTo(-4, -22);
    g.lineTo(-24, -18);
    g.lineTo(-28, -8);
    g.lineTo(-20, 0);
    g.lineTo(-28, 8);
    g.lineTo(-24, 18);
    g.lineTo(-4, 22);
    g.lineTo(14, 14);
    g.closePath();
    g.fill();
    g.stroke();

    // Copper armor plating & dorsal rail turrets
    g.fillStyle = '#8b5122';
    g.beginPath();
    g.moveTo(22, 0); g.lineTo(2, -11); g.lineTo(-16, -9); g.lineTo(-16, 9); g.lineTo(2, 11);
    g.closePath(); g.fill();

    g.strokeStyle = '#ffe39a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(8, -7); g.lineTo(24, -5);
    g.moveTo(8, 7); g.lineTo(24, 5);
    g.stroke();

    g.fillStyle = '#ffd670';
    g.beginPath(); g.ellipse(-2, 0, 6, 3, 0, 0, Math.PI * 2); g.fill();
  } else {
    // proc_corsair_ca — Syndicate Corsair Cruiser (agile swept-wing amber raider)
    g.fillStyle = '#332114';
    g.strokeStyle = '#f2ae44';
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(26, 0);
    g.lineTo(4, -10);
    g.lineTo(-14, -20);
    g.lineTo(-22, -12);
    g.lineTo(-14, 0);
    g.lineTo(-22, 12);
    g.lineTo(-14, 20);
    g.lineTo(4, 10);
    g.closePath();
    g.fill();
    g.stroke();

    g.fillStyle = '#b96e28';
    g.beginPath();
    g.moveTo(18, 0); g.lineTo(-4, -8); g.lineTo(-10, 0); g.lineTo(-4, 8);
    g.closePath(); g.fill();

    g.fillStyle = '#ffe18c';
    g.beginPath(); g.arc(7, 0, 2.8, 0, Math.PI * 2); g.fill();
  }
  return c;
}

function drawProcFortressBastion() {
  // Iserlohn-style Titan Gate Fortress Bastion — armored orbital sphere/ring citadel with radial pylons
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const g = c.getContext('2d');
  g.translate(48, 48);

  const aura = g.createRadialGradient(0, 0, 12, 0, 0, 44);
  aura.addColorStop(0, 'rgba(130, 225, 255, 0.35)');
  aura.addColorStop(0.65, 'rgba(190, 110, 255, 0.16)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = aura;
  g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill();

  // Outer armored ring
  g.strokeStyle = '#92b6d8';
  g.lineWidth = 6;
  g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.stroke();

  g.strokeStyle = '#334c6e';
  g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 35, 0, Math.PI * 2); g.stroke();

  // 8 radial heavy turret pylons
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i;
    g.save();
    g.rotate(a);
    g.fillStyle = '#47658a';
    g.strokeStyle = '#d4e8ff';
    g.lineWidth = 1.2;
    g.fillRect(24, -4, 15, 8);
    g.strokeRect(24, -4, 15, 8);
    g.fillStyle = '#ffd67a';
    g.fillRect(36, -1.5, 5, 3);
    g.restore();
  }

  // Liquid-metal / armored inner sphere
  const sphere = g.createRadialGradient(-6, -6, 3, 0, 0, 22);
  sphere.addColorStop(0, '#eef7ff');
  sphere.addColorStop(0.45, '#5b7aa1');
  sphere.addColorStop(1, '#1a2840');
  g.fillStyle = sphere;
  g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.strokeStyle = '#80e5ff'; g.lineWidth = 1.8; g.fill(); g.stroke();

  // Central Thor-Hammer main cannon aperture pointing +X
  g.fillStyle = '#10182a';
  g.beginPath(); g.arc(6, 0, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7bf5ff';
  g.beginPath(); g.arc(7, 0, 4, 0, Math.PI * 2); g.fill();

  return c;
}

function drawProcChimera(kind) {
  const c = document.createElement('canvas');
  c.width = 72; c.height = 72;
  const g = c.getContext('2d');
  g.translate(36, 36);

  if (kind === 'proc_vespera_flag') {
    const glow = g.createRadialGradient(0, 0, 4, 0, 0, 32);
    glow.addColorStop(0, 'rgba(255,60,150,0.45)');
    glow.addColorStop(1, 'rgba(180,20,120,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.fill();

    g.fillStyle = '#2d0c28';
    g.strokeStyle = '#ff4f98';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(30, 0);
    g.quadraticCurveTo(14, -22, -14, -26);
    g.lineTo(-26, -12);
    g.lineTo(-18, 0);
    g.lineTo(-26, 12);
    g.lineTo(-14, 26);
    g.quadraticCurveTo(14, 22, 30, 0);
    g.closePath();
    g.fill(); g.stroke();

    g.fillStyle = '#ff72b6';
    g.beginPath(); g.ellipse(4, 0, 13, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffe0f4';
    g.beginPath(); g.ellipse(12, 0, 5, 2.2, 0, 0, Math.PI * 2); g.fill();
  } else if (kind === 'proc_hive_carrier') {
    g.fillStyle = '#29102e';
    g.strokeStyle = '#d957ff';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(24, 0); g.lineTo(8, -18); g.lineTo(-20, -16);
    g.lineTo(-24, 0); g.lineTo(-20, 16); g.lineTo(8, 18);
    g.closePath(); g.fill(); g.stroke();

    g.fillStyle = '#ff58a6';
    for (let i = -1; i <= 1; i++) {
      g.beginPath(); g.arc(-2 + i * 8, -7, 3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(-2 + i * 8, 7, 3, 0, Math.PI * 2); g.fill();
    }
  } else {
    // Spore Stalker Frigate (proc_spore_dd)
    g.fillStyle = '#2a0f2e';
    g.strokeStyle = '#c45cff';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(22, 0); g.lineTo(-10, -14); g.lineTo(-18, -5);
    g.lineTo(-12, 0); g.lineTo(-18, 5); g.lineTo(-10, 14);
    g.closePath(); g.fill(); g.stroke();

    g.fillStyle = '#ff68c4';
    g.beginPath(); g.arc(6, 0, 3.5, 0, Math.PI * 2); g.fill();
  }
  return c;
}

function drawProcFlagship(key) {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const g = c.getContext('2d');
  g.translate(48, 48);

  const palette = {
    proc_flagship_magician: { hull: '#1a2d54', trim: '#70e2ff', deck: '#e8f4ff', glow: 'rgba(112,226,255,0.75)' },
    proc_flagship_rell:     { hull: '#382a1a', trim: '#ffd166', deck: '#f5e7c4', glow: 'rgba(255,209,102,0.75)' },
    proc_flagship_moth:     { hull: '#2e1a3f', trim: '#ff85d8', deck: '#f2e0f8', glow: 'rgba(255,133,216,0.75)' },
    proc_flagship_sato:     { hull: '#14332d', trim: '#64f5a8', deck: '#dffcf0', glow: 'rgba(100,245,168,0.75)' },
    proc_flagship_general:  { hull: '#1e2538', trim: '#ffe588', deck: '#f8f2d8', glow: 'rgba(255,229,136,0.85)' },
    proc_flagship_moraine:  { hull: '#362210', trim: '#f5b84c', deck: '#fae5bf', glow: 'rgba(245,184,76,0.78)' },
  }[key] || { hull: '#1a2d54', trim: '#70e2ff', deck: '#e8f4ff', glow: 'rgba(112,226,255,0.75)' };

  const aura = g.createRadialGradient(-28, 0, 2, -28, 0, 22);
  aura.addColorStop(0, palette.glow);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = aura;
  g.beginPath(); g.arc(-28, 0, 22, 0, Math.PI * 2); g.fill();

  g.fillStyle = palette.hull;
  g.strokeStyle = palette.trim;
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(40, 0);
  g.lineTo(18, -11);
  g.lineTo(-4, -22);
  g.lineTo(-30, -24);
  g.lineTo(-36, -12);
  g.lineTo(-28, 0);
  g.lineTo(-36, 12);
  g.lineTo(-30, 24);
  g.lineTo(-4, 22);
  g.lineTo(18, 11);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = palette.deck;
  g.fillRect(-20, -16, 40, 5);
  g.fillRect(-20, 11, 40, 5);

  g.strokeStyle = palette.trim;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-16, 0); g.lineTo(34, 0);
  g.stroke();

  g.fillStyle = palette.trim;
  g.beginPath(); g.ellipse(4, 0, 8, 4, 0, 0, Math.PI * 2); g.fill();
  return c;
}

function drawProcClassFallback(key) {
  const st = Object.values(SHIP_TYPES).find((s) => s.artKey === key);
  const cls = st?.class || 'cruiser';
  const color = st?.color || '#78d8ff';
  const c = document.createElement('canvas');
  c.width = 72; c.height = 72;
  const g = c.getContext('2d');
  g.translate(36, 36);

  const glow = g.createRadialGradient(-18, 0, 2, -18, 0, 15);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.45;
  g.fillStyle = glow;
  g.beginPath(); g.arc(-18, 0, 15, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;

  g.fillStyle = '#182640';
  g.strokeStyle = color;
  g.lineWidth = 1.8;
  g.beginPath();
  if (cls === 'carrier') {
    g.moveTo(28, -9); g.lineTo(28, 9); g.lineTo(8, 20); g.lineTo(-24, 20);
    g.lineTo(-28, 10); g.lineTo(-22, 0); g.lineTo(-28, -10); g.lineTo(-24, -20); g.lineTo(8, -20);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#e6f2ff';
    g.fillRect(-16, -13, 36, 5);
    g.fillRect(-16, 8, 36, 5);
  } else if (cls === 'battleship') {
    g.moveTo(30, 0); g.lineTo(14, -13); g.lineTo(-10, -18); g.lineTo(-28, -14);
    g.lineTo(-22, 0); g.lineTo(-28, 14); g.lineTo(-10, 18); g.lineTo(14, 13);
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#f8f0c8'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(6, -6); g.lineTo(24, -4); g.moveTo(6, 6); g.lineTo(24, 4); g.stroke();
  } else if (cls === 'cruiser') {
    g.moveTo(26, 0); g.lineTo(4, -9); g.lineTo(-18, -14); g.lineTo(-24, -7);
    g.lineTo(-18, 0); g.lineTo(-24, 7); g.lineTo(-18, 14); g.lineTo(4, 9);
    g.closePath(); g.fill(); g.stroke();
  } else if (cls === 'destroyer') {
    g.moveTo(24, 0); g.lineTo(0, -8); g.lineTo(-16, -15); g.lineTo(-22, 0);
    g.lineTo(-16, 15); g.lineTo(0, 8);
    g.closePath(); g.fill(); g.stroke();
  } else {
    g.moveTo(22, 0); g.lineTo(-4, -18); g.lineTo(-14, -12); g.lineTo(-8, 0);
    g.lineTo(-14, 12); g.lineTo(-4, 18);
    g.closePath(); g.fill(); g.stroke();
  }
  g.fillStyle = color;
  g.beginPath(); g.arc(4, 0, 2.8, 0, Math.PI * 2); g.fill();
  return c;
}

export function getShipSprite(artKey) {
  const key = artKey || 'proc_hyperion';
  if (spriteCache.has(key)) return spriteCache.get(key);

  let canvas = null;
  if (key === 'proc_hyperion') canvas = drawProcHyperion(false);
  else if (key === 'proc_hyperion_kai') canvas = drawProcHyperion(true);
  else if (key === 'proc_eden_carrier') canvas = drawProcEdenCarrier();
  else if (key === 'proc_corsair_carrier' || key === 'proc_syndicate_bb' || key === 'proc_corsair_ca') {
    canvas = drawProcSyndicate(key);
  } else if (key === 'proc_fortress_bastion') canvas = drawProcFortressBastion();
  else if (key === 'proc_vespera_flag' || key === 'proc_hive_carrier' || key === 'proc_spore_dd') {
    canvas = drawProcChimera(key);
  } else if (key.startsWith('proc_flagship_')) canvas = drawProcFlagship(key);
  else if (key.startsWith('proc_')) canvas = drawProcClassFallback(key);
  else {
    const set = ownArt({ u: { ownArt: key } }, 'u');
    if (set) {
      let pic = set.tokenArt || set.hullArt || set.iconArt || null;
      let fromPosesArt = false;
      if (!pic && set.posesArt) {
        const vals = Object.values(set.posesArt);
        if (vals.length > 0) {
          pic = vals[0];
          fromPosesArt = true;
        }
      }
      if (pic && pic.palette) {
        canvas = rgbaToCanvas(ownRgba(pic));
        // Mirror horizontally when sprite faces left or comes from posesArt without explicit 'right'
        if (pic.faces === 'left' || (fromPosesArt && pic.faces !== 'right')) {
          const flipped = document.createElement('canvas');
          flipped.width = canvas.width; flipped.height = canvas.height;
          const g = flipped.getContext('2d');
          g.translate(flipped.width, 0); g.scale(-1, 1);
          g.drawImage(canvas, 0, 0);
          canvas = flipped;
        }
      }
    }
  }

  if (!canvas) canvas = drawProcHyperion(false);
  spriteCache.set(key, canvas);
  return canvas;
}

export function getShipPreviewDataUrl(artKey) {
  const key = artKey || 'proc_hyperion';
  if (previewUrlCache.has(key)) return previewUrlCache.get(key);
  const canvas = getShipSprite(key);
  const url = canvas.toDataURL('image/png');
  previewUrlCache.set(key, url);
  return url;
}

// Generate crisp RTK8 / anime-inspired multi-layered SVG portraits for procedural characters
function makeSvgPortrait({ bg1, bg2, coat, accent, hair, skin, eyes, crown, female, alien, visor, halo }) {
  const hairBack = female
    ? `<path d="M18 46 Q16 10 50 10 Q84 10 82 46 L88 86 Q74 78 68 62 L32 62 Q26 78 12 86 Z" fill="${hair}"/>`
    : `<path d="M23 44 Q22 14 50 12 Q78 14 77 44 L73 56 L27 56 Z" fill="${hair}"/>`;
  const hairFront = female
    ? `<path d="M26 36 Q32 18 50 18 Q68 18 74 36 Q66 28 57 32 Q50 26 42 33 Q33 27 26 36 Z" fill="${hair}"/>
       <path d="M26 36 Q24 52 31 64 L34 46 Z" fill="${hair}"/>
       <path d="M74 36 Q76 52 69 64 L66 46 Z" fill="${hair}"/>
       <path d="M35 22 Q50 16 65 22" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.28" stroke-linecap="round"/>`
    : `<path d="M25 36 Q30 16 50 15 Q70 16 75 36 Q67 27 58 31 Q50 23 41 31 Q33 26 25 36 Z" fill="${hair}"/>
       <path d="M34 21 Q50 15 66 21" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.25" stroke-linecap="round"/>`;
  const crownSvg = crown
    ? `<path d="M30 23 L38 9 L46 18 L50 7 L54 18 L62 9 L70 23 Z" fill="url(#acc)" stroke="#ffffff" stroke-width="0.6" stroke-opacity="0.6"/>
       <circle cx="50" cy="18" r="2.2" fill="#fff0f8"/>`
    : '';
  const haloSvg = halo
    ? `<ellipse cx="50" cy="22" rx="30" ry="6.5" fill="none" stroke="${accent}" stroke-width="2.2" opacity="0.88"/>
       <ellipse cx="50" cy="22" rx="22" ry="4" fill="none" stroke="#ffffff" stroke-width="0.8" opacity="0.5"/>`
    : '';
  const veins = alien
    ? `<path d="M32 45 L38 50 L36 56 M68 45 L62 50 L64 56" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.72" stroke-linecap="round"/>`
    : '';
  const visorSvg = visor
    ? `<path d="M51 39 L67 38 L66 49 L51 48 Z" fill="${accent}" opacity="0.72" stroke="#ffffff" stroke-width="0.8"/>
       <line x1="34" y1="43" x2="51" y2="43" stroke="${accent}" stroke-width="1.6"/>`
    : '';
  const epaulets = alien
    ? `<path d="M18 76 Q26 67 38 71 L35 78 L18 82 Z" fill="url(#acc)" opacity="0.82"/>
       <path d="M82 76 Q74 67 62 71 L65 78 L82 82 Z" fill="url(#acc)" opacity="0.82"/>`
    : `<rect x="17" y="70" width="16" height="6" rx="2" fill="url(#acc)" transform="rotate(-14 25 73)"/>
       <rect x="67" y="70" width="16" height="6" rx="2" fill="url(#acc)" transform="rotate(14 75 73)"/>
       <path d="M26 78 L50 96 L74 78" fill="none" stroke="${accent}" stroke-width="1.8" opacity="0.78"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
      <radialGradient id="aura" cx="50%" cy="42%" r="48%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="acc" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff4d6"/><stop offset="50%" stop-color="${accent}"/><stop offset="100%" stop-color="${bg1}"/>
      </linearGradient>
      <linearGradient id="faceGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${skin}"/><stop offset="100%" stop-color="#c9a89d"/>
      </linearGradient>
    </defs>
    <rect width="100" height="100" fill="url(#bg)"/>
    <circle cx="50" cy="42" r="46" fill="url(#aura)"/>
    <circle cx="50" cy="44" r="34" fill="none" stroke="${accent}" stroke-width="0.9" stroke-dasharray="4 4" opacity="0.35"/>
    ${haloSvg}
    ${hairBack}
    <!-- Uniform / Armor -->
    <path d="M8 100 Q14 70 50 67 Q86 70 92 100 Z" fill="${coat}" stroke="${accent}" stroke-width="1" stroke-opacity="0.45"/>
    <path d="M36 69 L50 96 L64 69 L58 65 L50 75 L42 65 Z" fill="#0d1324" opacity="0.88"/>
    <path d="M38 69 L50 92 L62 69" fill="none" stroke="url(#acc)" stroke-width="2.4"/>
    ${epaulets}
    <circle cx="50" cy="83" r="3.2" fill="url(#acc)"/>
    <!-- Neck & Shadow -->
    <rect x="43" y="58" width="14" height="14" rx="5" fill="${skin}"/>
    <ellipse cx="50" cy="61" rx="7" ry="4" fill="#000000" opacity="0.22"/>
    <!-- Sculpted Face -->
    <path d="M31 40 Q31 24 50 24 Q69 24 69 40 Q68 58 50 64 Q32 58 31 40 Z" fill="url(#faceGrad)"/>
    <path d="M31 41 Q32 57 50 64" fill="none" stroke="${accent}" stroke-width="1.1" opacity="0.55"/>
    ${veins}
    <!-- Expressive Eyes with Iris & Catchlights -->
    <ellipse cx="41.5" cy="43.5" rx="4.2" ry="2.8" fill="#ffffff"/>
    <ellipse cx="58.5" cy="43.5" rx="4.2" ry="2.8" fill="#ffffff"/>
    <circle cx="42" cy="43.5" r="2.6" fill="${eyes}"/>
    <circle cx="58" cy="43.5" r="2.6" fill="${eyes}"/>
    <circle cx="42" cy="43.5" r="1.2" fill="#0a0e1a"/>
    <circle cx="58" cy="43.5" r="1.2" fill="#0a0e1a"/>
    <circle cx="43.1" cy="42.4" r="0.9" fill="#ffffff"/>
    <circle cx="59.1" cy="42.4" r="0.9" fill="#ffffff"/>
    <path d="M36 41 Q41.5 38.5 46.5 41.2 M53.5 41.2 Q58.5 38.5 64 41" fill="none" stroke="#1c1622" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M36 37.5 Q41.5 35 46.5 37.5 M53.5 37.5 Q58.5 35 64 37.5" fill="none" stroke="${hair}" stroke-width="1.4" stroke-linecap="round"/>
    ${visorSvg}
    <!-- Nose & Mouth -->
    <path d="M49.5 46 L48.8 51.2 L51 51.6" fill="none" stroke="#8a6560" stroke-width="0.9" opacity="0.65" stroke-linecap="round"/>
    <path d="M44.5 56 Q50 58.2 55.5 56" fill="none" stroke="${female ? '#b85068' : '#7a4a48'}" stroke-width="1.4" stroke-linecap="round"/>
    ${hairFront}
    ${crownSvg}
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const PORTRAIT_FILES = {
  // Returning Sato's Harvest bust portraits (verified on disk under art/farm/people/portraits/)
  sato: 'art/farm/people/sato_military.webp',
  sato_military: 'art/farm/people/sato_military.webp',
  rell: 'art/farm/people/portraits/farmer_rell_neutral.webp',
  farmer_rell: 'art/farm/people/portraits/farmer_rell_neutral.webp',
  moth: 'art/farm/people/portraits/moth_neutral.webp',
  retired_general: 'art/farm/people/portraits/general_neutral.webp',
  general: 'art/farm/people/portraits/general_neutral.webp',
  tika: 'art/farm/people/portraits/tika_neutral.webp',
  ruess: 'art/farm/people/portraits/ruess_neutral.webp',
  moraine: 'art/farm/people/portraits/moraine_neutral.webp',
  kestrel: 'art/farm/people/portraits/kestrel_neutral.webp',
  corran: 'art/farm/people/portraits/corran_neutral.webp',
  maris: 'art/farm/people/portraits/maris_neutral.webp',
  vashti: 'art/farm/people/portraits/vashti_neutral.webp',
  hana: 'art/farm/people/portraits/hana_neutral.webp',
  thorne: 'art/farm/people/portraits/thorne_neutral.webp',
  lark: 'art/farm/people/portraits/lark_neutral.webp',
  noor: 'art/farm/people/portraits/noor_neutral.webp',
  wick: 'art/farm/people/portraits/wick_neutral.webp',
  dr_vane: 'art/farm/people/dr_vane_portrait.webp',
  vane: 'art/farm/people/dr_vane_portrait.webp',
  calloway: 'art/farm/people/portraits/calloway_neutral.webp',
  captain: 'art/farm/people/portraits/captain_neutral.webp',
  fenn: 'art/farm/people/portraits/fenn_neutral.webp',
  marrow: 'art/farm/people/portraits/marrow_neutral.webp',
  mori: 'art/farm/people/portraits/mori_neutral.webp',
  oduya: 'art/farm/people/portraits/oduya_neutral.webp',
  pia: 'art/farm/people/portraits/pia_neutral.webp',
  seln: 'art/farm/people/portraits/seln_neutral.webp',
  venn: 'art/farm/people/portraits/venn_neutral.webp',
  vesna: 'art/farm/people/portraits/vesna_neutral.webp',
  yui: 'art/farm/people/portraits/yui_neutral.webp',

  // RunPod cel-shaded anime OVA portraits (art/fleet/portraits/)
  proc_cic_male: 'art/fleet/portraits/cic_male.webp',
  proc_player_m: 'art/fleet/portraits/cic_male.webp',
  player_m: 'art/fleet/portraits/cic_male.webp',
  cic_male: 'art/fleet/portraits/cic_male.webp',
  proc_cic_female: 'art/fleet/portraits/cic_female.webp',
  proc_player_f: 'art/fleet/portraits/cic_female.webp',
  player_f: 'art/fleet/portraits/cic_female.webp',
  cic_female: 'art/fleet/portraits/cic_female.webp',
  proc_vespera: 'art/fleet/portraits/vespera.webp',
  vespera: 'art/fleet/portraits/vespera.webp',
  proc_kraven: 'art/fleet/portraits/kraven.webp',
  kraven: 'art/fleet/portraits/kraven.webp',
  proc_nyx: 'art/fleet/portraits/nyx.webp',
  nyx: 'art/fleet/portraits/nyx.webp',
  proc_lyra: 'art/fleet/portraits/lyra.webp',
  lyra: 'art/fleet/portraits/lyra.webp',
  lyra_mutant: 'art/fleet/portraits/lyra.webp',
  proc_kael: 'art/fleet/portraits/kael.webp',
  kael: 'art/fleet/portraits/kael.webp',
  kael_mutant: 'art/fleet/portraits/kael.webp',
  proc_seraph: 'art/fleet/portraits/seraph.webp',
  seraph: 'art/fleet/portraits/seraph.webp',
  seraph_mutant: 'art/fleet/portraits/seraph.webp',
  proc_drex: 'art/fleet/portraits/drex.webp',
  drex: 'art/fleet/portraits/drex.webp',
  arkin: 'art/fleet/portraits/arkin.webp',
  sora: 'art/fleet/portraits/sora.webp',
  vance: 'art/fleet/portraits/vance.webp',
  generic_admiral: 'art/fleet/portraits/generic_admiral.webp',
  generic_pilot: 'art/fleet/portraits/generic_pilot.webp',
};

const CUTIN_FILES = {
  player_m: 'art/fleet/cutins/cutin_player_m.webp',
  player_f: 'art/fleet/cutins/cutin_player_f.webp',
  rell: 'art/fleet/cutins/cutin_rell.webp',
  moth: 'art/fleet/cutins/cutin_moth.webp',
  sato: 'art/fleet/cutins/cutin_sato.webp',
  retired_general: 'art/fleet/cutins/cutin_general.webp',
  general: 'art/fleet/cutins/cutin_general.webp',
  vespera: 'art/fleet/cutins/cutin_vespera.webp',
  moraine: 'art/fleet/cutins/cutin_moraine.webp',
};

export function getShipCardArtUrl(shipId) {
  if (!shipId) return 'art/fleet/ships/azoras.webp';
  const spec = SHIP_TYPES[shipId];
  if (spec?.cardArt) return spec.cardArt;
  if (shipId === 'vespera_flagship') return 'art/fleet/ships/flagship_vespera.webp';
  return `art/fleet/ships/${shipId}.webp`;
}

export function getTechArtUrl(techId) {
  if (!techId) return 'art/fleet/tech/kai_hull_refit.webp';
  return `art/fleet/tech/${techId}.webp`;
}

export function getCutinArtUrl(admiralId, playerGender = 'male') {
  if (!admiralId) return getPortraitUrl('proc_cic_male');
  if (admiralId === 'player') {
    return playerGender === 'female' ? CUTIN_FILES.player_f : CUTIN_FILES.player_m;
  }
  return CUTIN_FILES[admiralId] || getPortraitUrl(admiralId);
}

export function getEventArtUrl(eventKey) {
  if (!eventKey) return 'art/fleet/events/victory_eden.webp';
  return `art/fleet/events/${eventKey}.webp`;
}

export function getBiomeBackdropUrl(biomeKey, earthStage = 0) {
  if (biomeKey === 'rebuilding_earth') {
    const st = Math.max(0, Math.min(3, earthStage | 0));
    return `art/fleet/biomes/earth_stage${st}.webp`;
  }
  return `art/fleet/biomes/${biomeKey || 'eden_town'}.webp`;
}

export function getUpgradeArtUrl(key) {
  return `art/fleet/ui/${key}.webp`;
}

export function getSimArtUrl(key) {
  return `art/fleet/sim/${key}.webp`;
}

export function getScenarioArtUrl(key) {
  return `art/fleet/scenarios/${key}.webp`;
}

const PROC_ALIASES = {
  proc_cic_male: 'proc_player_m',
  player_m: 'proc_player_m',
  proc_cic_female: 'proc_player_f',
  player_f: 'proc_player_f',
  vespera: 'proc_vespera',
  kraven: 'proc_kraven',
  nyx: 'proc_nyx',
  drex: 'proc_drex',
  lyra: 'proc_lyra',
  lyra_mutant: 'proc_lyra',
  kael: 'proc_kael',
  kael_mutant: 'proc_kael',
  seraph: 'proc_seraph',
  seraph_mutant: 'proc_seraph',
};

export function getPortraitUrl(keyOrId) {
  if (!keyOrId) return getPortraitUrl('proc_player_m');
  const raw = String(keyOrId);

  // Already a full path, webp path, or data URL
  if (raw.startsWith('data:') || raw.includes('/')) return raw;
  if (raw.endsWith('.webp')) return `art/farm/people/${raw}`;

  if (PORTRAIT_FILES[raw]) return PORTRAIT_FILES[raw];

  const procKey = PROC_ALIASES[raw] || raw;
  if (!procKey.startsWith('proc_')) {
    return `art/farm/people/${raw}_front.webp`;
  }

  if (portraitCache.has(procKey)) return portraitCache.get(procKey);

  let url;
  if (procKey === 'proc_player_m') {
    url = makeSvgPortrait({
      bg1: '#0c2344', bg2: '#050d1c', coat: '#18345e', accent: '#f5cc6c',
      hair: '#1e2738', skin: '#efd0b6', eyes: '#52d6ff', female: false,
    });
  } else if (procKey === 'proc_player_f') {
    url = makeSvgPortrait({
      bg1: '#10284e', bg2: '#050e20', coat: '#1c3a66', accent: '#f5cc6c',
      hair: '#222b42', skin: '#f2d4bc', eyes: '#69e4ff', female: true,
    });
  } else if (procKey === 'proc_vespera') {
    url = makeSvgPortrait({
      bg1: '#3b0b2d', bg2: '#0e0414', coat: '#240924', accent: '#ff4f98',
      hair: '#e8d7ff', skin: '#e8dff2', eyes: '#ff3d8c', crown: true, female: true, alien: true,
    });
  } else if (procKey === 'proc_kraven') {
    url = makeSvgPortrait({
      bg1: '#331018', bg2: '#0d0409', coat: '#2b121c', accent: '#ff6e48',
      hair: '#2e1620', skin: '#c8b6c4', eyes: '#ff9040', female: false, alien: true,
    });
  } else if (procKey === 'proc_drex') {
    url = makeSvgPortrait({
      bg1: '#331f0c', bg2: '#100904', coat: '#462a14', accent: '#f5b342',
      hair: '#2b1d14', skin: '#d8b496', eyes: '#ffd26a', female: false, visor: true,
    });
  } else if (procKey === 'proc_lyra') {
    url = makeSvgPortrait({
      bg1: '#230d38', bg2: '#0c0519', coat: '#2a1644', accent: '#62f5c8',
      hair: '#cbb8f5', skin: '#e3dbf4', eyes: '#68ffce', female: true, alien: true,
    });
  } else if (procKey === 'proc_kael') {
    url = makeSvgPortrait({
      bg1: '#2e0b2b', bg2: '#0d0414', coat: '#33112d', accent: '#ff70a6',
      hair: '#241335', skin: '#d7c3df', eyes: '#ff7ec4', female: false, alien: true,
    });
  } else if (procKey === 'proc_seraph') {
    url = makeSvgPortrait({
      bg1: '#1d133e', bg2: '#080517', coat: '#241b4e', accent: '#ffe078',
      hair: '#f2e8ff', skin: '#ece5f8', eyes: '#b88cff', female: true, alien: true, halo: true,
    });
  } else {
    // proc_nyx & fallback mutant portrait
    url = makeSvgPortrait({
      bg1: '#230d38', bg2: '#090414', coat: '#1b0d2c', accent: '#c45cff',
      hair: '#3a1a52', skin: '#d8cce8', eyes: '#df78ff', female: true, alien: true,
    });
  }
  portraitCache.set(procKey, url);
  return url;
}
