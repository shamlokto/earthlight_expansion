// Sato's Harvest: Zero-cost code-rendered cinematic engine (js/farm/cinematics.js).
// Pure deterministic Canvas 2D renderer inspired by frame-addressed cutscene timelines:
// every frame is a pure function of (t, duration, opts), skippable with click / Space / Enter / Esc.
// Zero RunPod cost, zero network assets, works fully offline at 60 fps.

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); };

function stars(g, w, h, t, count = 110, alpha = 1) {
  g.save();
  for (let i = 0; i < count; i++) {
    const x = hash(i * 3.1) * w;
    const y = hash(i * 7.3) * h * 0.72;
    const r = 0.7 + hash(i * 11.7) * 1.9;
    const tw = 0.45 + 0.55 * Math.sin(t * (1.2 + hash(i * 5.9) * 2.4) + i);
    g.fillStyle = `rgba(255,248,230,${(tw * alpha * (0.5 + 0.5 * hash(i))).toFixed(3)})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function drawTitleCards(g, w, h, t, dur, title, subtitle, accent = '#ffd98a') {
  if (!title) return;
  const inA = ease(clamp((t - 0.55) / 0.85));
  const outA = ease(clamp((dur - t - 0.3) / 0.65));
  const a = Math.min(inA, outA);
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha = a;
  g.textAlign = 'center';
  const y = h * 0.48 - (1 - inA) * 16;
  // Soft backing glow
  const gr = g.createRadialGradient(w / 2, y, 10, w / 2, y, w * 0.35);
  gr.addColorStop(0, 'rgba(10,12,20,0.45)');
  gr.addColorStop(1, 'rgba(10,12,20,0)');
  g.fillStyle = gr; g.fillRect(0, y - 90, w, 180);
  // Decorative rule
  const rw = Math.min(280, w * 0.35) * easeOut(clamp((t - 0.7) / 0.8));
  g.strokeStyle = accent; g.lineWidth = 2;
  g.beginPath(); g.moveTo(w / 2 - rw / 2, y + 18); g.lineTo(w / 2 + rw / 2, y + 18); g.stroke();
  g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = 16;
  g.fillStyle = '#fff8ea';
  g.font = `700 ${Math.max(22, Math.round(Math.min(w * 0.048, 52)))}px Georgia, serif`;
  g.fillText(title, w / 2, y);
  if (subtitle) {
    g.shadowBlur = 8; g.fillStyle = accent;
    g.font = `500 ${Math.max(12, Math.round(Math.min(w * 0.018, 19)))}px system-ui, sans-serif`;
    g.fillText(subtitle.toUpperCase(), w / 2, y + 46);
  }
  g.restore();
}

function drawLetterbox(g, w, h, amt = 1) {
  const bh = Math.round(h * 0.11 * clamp(amt));
  if (bh <= 0) return;
  g.fillStyle = '#07090d';
  g.fillRect(0, 0, w, bh);
  g.fillRect(0, h - bh, w, bh);
}

// ---------------------------------------------------------------- Scenes
const SCENES = {
  // 1. Opening / Title live animated panorama (continuous loop)
  title(g, w, h, t) {
    const cycle = (Math.sin(t * 0.08) + 1) * 0.5;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0a1428');
    sky.addColorStop(0.38, '#1e325c');
    sky.addColorStop(0.68, cycle > 0.5 ? '#c27958' : '#7b5478');
    sky.addColorStop(1, '#f0be7a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);

    stars(g, w, h, t, 140, 0.85);

    // Curved Eden orbital colony ring sweeping overhead
    g.save();
    g.strokeStyle = 'rgba(180,224,255,0.22)'; g.lineWidth = Math.max(18, h * 0.045);
    g.beginPath(); g.ellipse(w * 0.5, h * 1.18, w * 0.82, h * 0.96, -0.06, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    g.strokeStyle = 'rgba(255,232,175,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(w * 0.5, h * 1.18, w * 0.82, h * 0.96, -0.06, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    g.restore();

    // Glowing Earthlight sun disc rising gently
    const sx = w * (0.68 + Math.sin(t * 0.05) * 0.04), sy = h * (0.48 - cycle * 0.09);
    const sg = g.createRadialGradient(sx, sy, 8, sx, sy, h * 0.36);
    sg.addColorStop(0, 'rgba(255,250,220,0.95)');
    sg.addColorStop(0.18, 'rgba(255,204,120,0.52)');
    sg.addColorStop(1, 'rgba(255,140,80,0)');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);

    // Distant blue-green Earth sphere peeking behind the ring
    const ex = w * 0.24, ey = h * 0.28, er = Math.min(w, h) * 0.13;
    const eg = g.createRadialGradient(ex - er * 0.3, ey - er * 0.3, er * 0.1, ex, ey, er);
    eg.addColorStop(0, '#72c8ff'); eg.addColorStop(0.58, '#28609e'); eg.addColorStop(1, '#081832');
    g.fillStyle = eg; g.beginPath(); g.arc(ex, ey, er, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(130,220,255,0.35)'; g.lineWidth = 4;
    g.beginPath(); g.arc(ex, ey, er + 3, 0, Math.PI * 2); g.stroke();

    // Shooting shuttle light trail across the upper ring
    const sp = (t * 0.11) % 1;
    const shx = w * (-0.1 + sp * 1.25), shy = h * (0.34 - Math.sin(sp * Math.PI) * 0.14);
    const tr = g.createLinearGradient(shx - 110, shy + 10, shx, shy);
    tr.addColorStop(0, 'rgba(140,240,255,0)'); tr.addColorStop(1, 'rgba(220,255,255,0.95)');
    g.strokeStyle = tr; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(shx - 110, shy + 10); g.lineTo(shx, shy); g.stroke();

    // Layered rolling Eden colony hills & terraced farmland silhouettes
    const hill = (yBase, amp, freq, spd, col) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, yBase + Math.sin(x * freq + t * spd) * amp);
      g.lineTo(w, h); g.closePath(); g.fill();
    };
    hill(h * 0.64, 18, 0.004, 0.05, '#2b3e4f');
    hill(h * 0.72, 14, 0.006, 0.08, '#1f3638');
    hill(h * 0.80, 10, 0.008, 0.11, '#162822');

    // Warm farmhouse silhouette & glowing amber windows
    const fx = w * 0.28, fy = h * 0.74;
    g.fillStyle = '#141e1b';
    g.fillRect(fx - 38, fy - 24, 76, 36);
    g.beginPath(); g.moveTo(fx - 48, fy - 22); g.lineTo(fx, fy - 52); g.lineTo(fx + 48, fy - 22); g.closePath(); g.fill();
    g.fillStyle = `rgba(255,212,118,${(0.82 + 0.18 * Math.sin(t * 1.9)).toFixed(2)})`;
    g.fillRect(fx - 24, fy - 14, 14, 12); g.fillRect(fx + 10, fy - 14, 14, 12);
    g.fillRect(fx - 5, fy - 10, 10, 22);

    // Drifting golden fireflies & sakura petals
    for (let i = 0; i < 42; i++) {
      const px = (hash(i * 4.3) * w + t * (14 + hash(i) * 20)) % (w + 40) - 20;
      const py = h * (0.45 + hash(i * 9.1) * 0.5) + Math.sin(t * 1.4 + i) * 16;
      const a = 0.35 + 0.55 * Math.sin(t * 2.2 + i * 1.7);
      g.fillStyle = i % 3 === 0 ? `rgba(255,190,210,${a.toFixed(2)})` : `rgba(255,232,140,${a.toFixed(2)})`;
      g.beginPath(); g.arc(px, py, 1.4 + hash(i * 2.7) * 2.6, 0, Math.PI * 2); g.fill();
    }
    drawLetterbox(g, w, h, 0.35);
  },

  // 2a. Before final boss fight (Area 30: Project Exodus)
  boss_intro(g, w, h, t, dur) {
    const p = clamp(t / dur);
    const pulse = 0.5 + 0.5 * Math.sin(t * 7.5);
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#120816'); bg.addColorStop(0.55, `rgb(${Math.round(58 + pulse * 48)},16,42)`); bg.addColorStop(1, '#1d1018');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    stars(g, w, h, t, 80, 0.6);

    // Violet Bio-Resonance Collar shock rings expanding from center
    for (let k = 0; k < 3; k++) {
      const rp = (t * 0.65 + k * 0.33) % 1;
      g.strokeStyle = `rgba(200,100,255,${((1 - rp) * 0.55).toFixed(3)})`;
      g.lineWidth = 3 + (1 - rp) * 4;
      g.beginPath(); g.ellipse(w / 2, h * 0.56, rp * w * 0.42, rp * h * 0.16, 0, 0, Math.PI * 2); g.stroke();
    }

    // Towering Orbital Ark rocket silhouette venting cryo-plumes
    const rx = w / 2, ry = h * (0.72 - easeOut(p) * 0.04);
    g.fillStyle = '#0e1018';
    g.beginPath(); g.moveTo(rx, ry - h * 0.44); g.lineTo(rx + 36, ry - h * 0.24); g.lineTo(rx + 46, ry + 80); g.lineTo(rx - 46, ry + 80); g.lineTo(rx - 36, ry - h * 0.24); g.closePath(); g.fill();
    g.fillStyle = `rgba(255,90,110,${(0.65 + pulse * 0.35).toFixed(2)})`;
    g.fillRect(rx - 6, ry - h * 0.22, 12, h * 0.26);
    // Cryo smoke plumes
    for (let i = 0; i < 24; i++) {
      const side = i % 2 ? 1 : -1;
      const u = (t * 0.8 + hash(i) * 1.4) % 1;
      g.fillStyle = `rgba(220,230,255,${((1 - u) * 0.35).toFixed(2)})`;
      g.beginPath(); g.arc(rx + side * (30 + u * 160), ry + 40 + u * 30 - hash(i * 3) * 20, 14 + u * 44, 0, Math.PI * 2); g.fill();
    }

    // HUD targeting reticle locking on
    const lp = easeOut(clamp(t / 1.4));
    const rr = (1 - lp) * 120 + 68;
    g.strokeStyle = 'rgba(110,255,180,0.75)'; g.lineWidth = 2;
    g.beginPath(); g.arc(rx, ry - h * 0.14, rr, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(rx - rr - 18, ry - h * 0.14); g.lineTo(rx - rr + 10, ry - h * 0.14);
    g.moveTo(rx + rr - 10, ry - h * 0.14); g.lineTo(rx + rr + 18, ry - h * 0.14); g.stroke();

    drawLetterbox(g, w, h, 1);
    drawTitleCards(g, w, h, t, dur, 'PROJECT EXODUS', 'Sector 30 · Stop Dr. Vane before liftoff', '#ff7da8');
  },

  // 2b. After final boss fight (Dr. Vane escapes to orbit)
  boss_outro(g, w, h, t, dur) {
    const p = clamp(t / dur);
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040712'); bg.addColorStop(0.55, '#131d3a'); bg.addColorStop(1, '#3b2434');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    stars(g, w, h, t, 150, 0.9);

    // Rising Orbital Ark climbing diagonally into deep space
    const climb = ease(p);
    const rx = w * (0.28 + climb * 0.56), ry = h * (0.88 - climb * 0.82);
    const ex = g.createLinearGradient(rx - 140, ry + 140, rx, ry);
    ex.addColorStop(0, 'rgba(200,100,255,0)');
    ex.addColorStop(0.45, 'rgba(255,140,60,0.65)');
    ex.addColorStop(1, 'rgba(255,250,210,0.98)');
    g.strokeStyle = ex; g.lineWidth = 18 * (1 - climb * 0.55); g.lineCap = 'round';
    g.beginPath(); g.moveTo(rx - 160, ry + 160); g.lineTo(rx, ry); g.stroke();

    // Rocket glow head
    const rg = g.createRadialGradient(rx, ry, 2, rx, ry, 52);
    rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, '#ffbe6a'); rg.addColorStop(1, 'rgba(200,100,255,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(rx, ry, 52, 0, Math.PI * 2); g.fill();

    // Exhaust embers
    for (let i = 0; i < 36; i++) {
      const k = hash(i * 5.7);
      const px = rx - k * 210 + Math.sin(t * 6 + i) * 14;
      const py = ry + k * 210 + Math.cos(t * 5 + i) * 12;
      g.fillStyle = `rgba(255,${Math.round(140 + k * 100)},90,${((1 - k) * 0.75).toFixed(2)})`;
      g.beginPath(); g.arc(px, py, 2 + (1 - k) * 4, 0, Math.PI * 2); g.fill();
    }

    drawLetterbox(g, w, h, 1);
    drawTitleCards(g, w, h, t, dur, 'EARTH RECLAIMED', 'Dr. Vane has fled to orbit — to be continued', '#7df4ff');
  },

  // 3. Establishment of Eden Villa
  villa(g, w, h, t, dur) {
    const p = easeOut(clamp(t / (dur * 0.78)));
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#193052'); bg.addColorStop(0.55, '#d48d68'); bg.addColorStop(1, '#f4cf8a');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    stars(g, w, h, t, 60, 0.45);

    const cx = w / 2, gy = h * 0.78;
    // Terraced Villa rising floor by floor (L1 -> L2 -> L3 roof deck)
    const floors = [
      { y: 0, fw: 320, fh: 64, col: '#2d3b46', win: true },
      { y: 68, fw: 280, fh: 58, col: '#3b4956', win: true },
      { y: 130, fw: 230, fh: 44, col: '#4a5a68', win: true },
    ];
    floors.forEach((f, idx) => {
      const fp = easeOut(clamp((p - idx * 0.18) / 0.45));
      if (fp <= 0) return;
      const fh = f.fh * fp, y0 = gy - f.y - fh;
      // Glowing cyan blueprint outline before settling
      g.strokeStyle = `rgba(110,244,255,${((1 - fp) * 0.9 + 0.25).toFixed(2)})`; g.lineWidth = 2;
      g.strokeRect(cx - f.fw / 2, y0, f.fw, fh);
      g.fillStyle = f.col; g.fillRect(cx - f.fw / 2, y0, f.fw, fh);
      // Warm glass windows lighting up
      if (fp > 0.6) {
        const wa = clamp((fp - 0.6) / 0.4);
        g.fillStyle = `rgba(255,222,138,${(wa * 0.88).toFixed(2)})`;
        const wn = 5 - idx;
        for (let i = 0; i < wn; i++) {
          const wx = cx - f.fw / 2 + 24 + i * ((f.fw - 48) / wn);
          g.fillRect(wx, y0 + 14, ((f.fw - 48) / wn) - 16, fh - 26);
        }
      }
    });
    // Celebratory golden sparkles rising
    for (let i = 0; i < 40; i++) {
      const px = cx + (hash(i * 6.1) - 0.5) * 440;
      const py = gy - ((t * 58 + hash(i * 2.9) * 240) % 280);
      g.fillStyle = `rgba(255,232,140,${(0.4 + 0.55 * Math.sin(t * 5 + i)).toFixed(2)})`;
      g.beginPath(); g.arc(px, py, 2 + hash(i) * 2.5, 0, Math.PI * 2); g.fill();
    }
    drawLetterbox(g, w, h, 1);
    drawTitleCards(g, w, h, t, dur, 'EDEN VILLA', 'Your home among the stars is complete', '#ffd98a');
  },

  // 4. Festivals (lanterns, fireworks & seasonal petals)
  festival(g, w, h, t, dur, opts = {}) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0c1328'); bg.addColorStop(0.6, '#232854'); bg.addColorStop(1, '#58385c');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    stars(g, w, h, t, 120, 0.8);

    // Firework bursts
    const colors = ['#ffd86e', '#ff82a8', '#7df4ff', '#a8ff98'];
    for (let b = 0; b < 4; b++) {
      const bt = (t * 0.72 + b * 0.65) % 2.4;
      if (bt > 1.2) continue;
      const bp = bt / 1.2;
      const bx = w * (0.2 + hash(b * 9.3) * 0.6), by = h * (0.2 + hash(b * 4.7) * 0.28);
      for (let k = 0; k < 22; k++) {
        const ang = (k / 22) * Math.PI * 2;
        const rad = easeOut(bp) * 95;
        g.fillStyle = colors[b % colors.length];
        g.globalAlpha = (1 - bp) * 0.9;
        g.beginPath(); g.arc(bx + Math.cos(ang) * rad, by + Math.sin(ang) * rad + bp * bp * 26, 2.4, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }

    // Floating warm paper lanterns rising gently
    for (let i = 0; i < 16; i++) {
      const lx = w * hash(i * 5.3) + Math.sin(t * 0.9 + i) * 18;
      const ly = h * 0.92 - ((t * 28 + hash(i * 8.1) * h * 0.9) % (h * 0.95));
      const lg = g.createRadialGradient(lx, ly, 2, lx, ly, 26);
      lg.addColorStop(0, 'rgba(255,232,160,0.95)'); lg.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = lg; g.beginPath(); g.arc(lx, ly, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffcb6b'; g.fillRect(lx - 7, ly - 10, 14, 18);
    }

    drawLetterbox(g, w, h, 1);
    drawTitleCards(g, w, h, t, dur, opts.title || 'EDEN FESTIVAL', opts.subtitle || 'A night to remember under the dome', '#ffd98a');
  },

  // 5. Marriage / Wedding
  wedding(g, w, h, t, dur, opts = {}) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2e2246'); bg.addColorStop(0.5, '#b8768c'); bg.addColorStop(1, '#ffe4c4');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);

    // Volumetric warm golden sun rays
    g.save();
    for (let i = 0; i < 7; i++) {
      const ang = -0.55 + i * 0.18 + Math.sin(t * 0.35 + i) * 0.03;
      g.fillStyle = 'rgba(255,244,210,0.08)';
      g.beginPath(); g.moveTo(w / 2, -20);
      g.lineTo(w / 2 + Math.tan(ang - 0.06) * h, h);
      g.lineTo(w / 2 + Math.tan(ang + 0.06) * h, h);
      g.closePath(); g.fill();
    }
    g.restore();

    // Twin interlocking golden rings glowing softly at center
    const rp = easeOut(clamp(t / 1.8));
    const sep = (1 - rp) * 70 + 22;
    g.save();
    g.shadowColor = '#ffe08a'; g.shadowBlur = 24;
    g.strokeStyle = '#ffdf88'; g.lineWidth = 6;
    g.beginPath(); g.arc(w / 2 - sep, h * 0.34, 34, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(w / 2 + sep, h * 0.34, 34, 0, Math.PI * 2); g.stroke();
    g.restore();

    // Swirling rose & sakura petals
    for (let i = 0; i < 48; i++) {
      const px = (hash(i * 3.7) * w + Math.sin(t * 1.1 + i) * 32 + t * 18) % (w + 20) - 10;
      const py = (hash(i * 7.9) * h + t * (28 + hash(i) * 24)) % (h + 20) - 10;
      g.fillStyle = i % 2 ? 'rgba(255,196,214,0.82)' : 'rgba(255,236,240,0.78)';
      g.beginPath(); g.ellipse(px, py, 5, 3, t + i, 0, Math.PI * 2); g.fill();
    }

    drawLetterbox(g, w, h, 1);
    drawTitleCards(g, w, h, t, dur, opts.title || 'TOGETHER UNDER EDEN', opts.subtitle || 'Two lives shared on the colony', '#ffe0a8');
  },

  // 6. Becoming Buddies or Sweethearts
  bond(g, w, h, t, dur, opts = {}) {
    const buddy = opts.kind === 'buddy';
    const bg = g.createLinearGradient(0, 0, 0, h);
    if (buddy) { bg.addColorStop(0, '#0f273c'); bg.addColorStop(0.55, '#1e5b70'); bg.addColorStop(1, '#7de0c8'); }
    else { bg.addColorStop(0, '#2e1638'); bg.addColorStop(0.55, '#9e3f6a'); bg.addColorStop(1, '#ffb8a8'); }
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    stars(g, w, h, t, 85, 0.7);

    // Rising soft bokeh orbs / heart-sparkle glow
    for (let i = 0; i < 28; i++) {
      const px = hash(i * 6.3) * w + Math.sin(t * 0.8 + i) * 22;
      const py = h - ((t * (26 + hash(i) * 28) + hash(i * 3.1) * h) % h);
      const r = 8 + hash(i * 2.3) * 24;
      g.fillStyle = buddy ? 'rgba(130,255,220,0.16)' : 'rgba(255,190,210,0.20)';
      g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
    }
    drawLetterbox(g, w, h, 0.9);
    drawTitleCards(g, w, h, t, dur, opts.title || (buddy ? 'NEW BUDDY' : 'SWEETHEARTS'), opts.subtitle || '', buddy ? '#9effe2' : '#ffc2d4');
  },

  // 7. Sleepover cozy evening window
  sleepover(g, w, h, t, dur, opts = {}) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b1024'); bg.addColorStop(0.6, '#1a2448'); bg.addColorStop(1, '#2b2438');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    stars(g, w, h, t, 120, 0.85);

    // Shooting star across night sky
    const sp = (t * 0.28) % 1.4;
    if (sp < 0.8) {
      const sx = w * (0.15 + sp * 0.75), sy = h * (0.18 + sp * 0.22);
      g.strokeStyle = 'rgba(255,248,220,0.85)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(sx - 64, sy - 18); g.lineTo(sx, sy); g.stroke();
    }
    // Warm swaying string lights at top
    g.strokeStyle = 'rgba(255,220,160,0.35)'; g.lineWidth = 1.5;
    g.beginPath();
    for (let x = 0; x <= w; x += 24) g.lineTo(x, h * 0.17 + Math.sin(x / w * Math.PI) * 32);
    g.stroke();
    for (let i = 1; i < 12; i++) {
      const x = (i / 12) * w, y = h * 0.17 + Math.sin((i / 12) * Math.PI) * 32;
      const lg = g.createRadialGradient(x, y + 6, 1, x, y + 6, 20);
      lg.addColorStop(0, 'rgba(255,232,165,0.95)'); lg.addColorStop(1, 'rgba(255,170,80,0)');
      g.fillStyle = lg; g.beginPath(); g.arc(x, y + 6, 20, 0, Math.PI * 2); g.fill();
    }

    drawLetterbox(g, w, h, 0.85);
    drawTitleCards(g, w, h, t, dur, opts.title || 'A QUIET EVENING', opts.subtitle || 'Stars above Eden Villa', '#ffe0a2');
  },
};

// Mounts a continuous looping animated background canvas (used for the Title / Opening screen).
export function mountBackdrop(el, kind = 'title') {
  if (!el || !SCENES[kind]) return () => {};
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  el.innerHTML = ''; el.appendChild(cv);
  let raf = 0, alive = true, t0 = performance.now();
  const draw = (now) => {
    if (!alive) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.max(1, Math.round(cv.clientWidth * dpr)), ch = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const g = cv.getContext('2d');
    g.save(); g.scale(dpr, dpr);
    SCENES[kind](g, cv.clientWidth, cv.clientHeight, (now - t0) / 1000, 9999);
    g.restore();
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return () => { alive = false; cancelAnimationFrame(raf); cv.remove(); };
}

// Plays a full-screen skippable cinematic overlay. Resolves when finished or skipped.
export function playCinematic(kind, opts = {}) {
  const fn = SCENES[kind];
  if (!fn || typeof document === 'undefined') return Promise.resolve();
  const dur = opts.duration || (kind === 'boss_intro' || kind === 'boss_outro' || kind === 'wedding' || kind === 'villa' ? 4.2 : 3.2);
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:900;background:#05070b;cursor:pointer;opacity:0;transition:opacity .35s';
    const cv = document.createElement('canvas');
    cv.style.cssText = 'width:100%;height:100%;display:block';
    const hint = document.createElement('div');
    hint.textContent = 'Click or press Space to skip';
    hint.style.cssText = 'position:fixed;right:18px;bottom:14px;z-index:901;color:rgba(255,248,230,.55);font:500 12px system-ui,sans-serif;pointer-events:none';
    wrap.appendChild(cv); wrap.appendChild(hint); document.body.appendChild(wrap);
    requestAnimationFrame(() => { wrap.style.opacity = '1'; });

    let raf = 0, done = false, t0 = performance.now();
    const finish = () => {
      if (done) return; done = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      wrap.style.opacity = '0';
      setTimeout(() => { wrap.remove(); resolve(); }, 320);
    };
    const onKey = (e) => { if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); finish(); } };
    wrap.addEventListener('click', finish);
    addEventListener('keydown', onKey);

    const tick = (now) => {
      if (done) return;
      const t = (now - t0) / 1000;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(cv.clientWidth * dpr)), ch = Math.max(1, Math.round(cv.clientHeight * dpr));
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const g = cv.getContext('2d');
      g.save(); g.scale(dpr, dpr);
      fn(g, cv.clientWidth, cv.clientHeight, Math.min(t, dur), dur, opts);
      g.restore();
      if (t >= dur) finish();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}
