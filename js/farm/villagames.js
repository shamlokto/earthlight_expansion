// Sato's Harvest: the villa's playable things (2026-12-20; docs/FARM.md §30). Three small overlays, each a promise that
// resolves when it closes: the grand piano's keyboard, the dance studio's eight-beat routine, and the arcade's Star Harvest.
// The rules that matter (scores, what falls) are in sim.js so they can be tested; this file is only the screen and the keys.
import * as sim from './sim.js';
import { sfx, note } from './sfx.js';

const SHELL = 'background:#1b2430;color:#f2eee4;border:2px solid #d9a520;border-radius:14px;padding:18px 22px;width:min(520px,94vw);font:15px/1.4 system-ui,sans-serif;text-align:center';
function overlay(html) {
  const el = document.createElement('div'); el.innerHTML = `<div style="${SHELL}">${html}</div>`;
  Object.assign(el.style, { position: 'fixed', inset: '0', display: 'grid', placeItems: 'center', background: 'rgba(8,12,20,.6)', zIndex: 80, touchAction: 'none' });
  document.body.appendChild(el); return el;
}
const BTN = 'margin-top:12px;padding:8px 18px;border-radius:10px;border:0;background:#d9a520;color:#1b2430;font:600 15px system-ui,sans-serif;cursor:pointer';

// ---- the grand piano: thirteen keys from middle C. Resolves with how many notes were played.
const KEYS = [['KeyA', 261.63, 0], ['KeyW', 277.18, 1], ['KeyS', 293.66, 0], ['KeyE', 311.13, 1], ['KeyD', 329.63, 0], ['KeyF', 349.23, 0], ['KeyT', 369.99, 1], ['KeyG', 392.0, 0], ['KeyY', 415.3, 1], ['KeyH', 440.0, 0], ['KeyU', 466.16, 1], ['KeyJ', 493.88, 0], ['KeyK', 523.25, 0]];
export function pianoWindow() {
  return new Promise((res) => {
    let n = 0, wx = 0; const whites = KEYS.filter((k) => !k[2]).length, W = 100 / whites;
    const keys = KEYS.map(([code, f, black], i) => { if (!black) wx++; const left = black ? (wx * W - W * 0.3) : ((wx - 1) * W);
      return `<div data-k="${i}" style="position:absolute;top:0;left:${left}%;width:${black ? W * 0.6 : W}%;height:${black ? 60 : 100}%;box-sizing:border-box;border:1px solid #1b2430;border-radius:0 0 6px 6px;background:${black ? '#16181c' : '#f6f2e8'};z-index:${black ? 2 : 1};display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px;color:${black ? '#c9c2b0' : '#6a6458'};font:600 12px system-ui;cursor:pointer;user-select:none">${code.slice(3)}</div>`; }).join('');
    const el = overlay(`<b style="font-size:18px">The grand piano</b><p style="margin:6px 0 10px">Play with the letter keys shown, or tap. Eight notes make a tune. <span data-n style="color:#ffd76a">0</span> played.</p><div data-board style="position:relative;height:150px;border-radius:8px;overflow:hidden;background:#0d0e10">${keys}</div><button data-done style="${BTN}">Close the lid</button>`);
    const num = el.querySelector('[data-n]');
    const play = (i) => { const k = KEYS[i]; if (!k) return; note(k[1]); n++; num.textContent = n; const d = el.querySelector(`[data-k="${i}"]`); d.style.filter = 'brightness(0.75)'; setTimeout(() => { d.style.filter = ''; }, 140); };
    const done = () => { window.removeEventListener('keydown', key, true); el.remove(); res(n); };
    const key = (e) => { e.stopPropagation(); if (e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); return done(); } if (e.repeat) return; const i = KEYS.findIndex((k) => k[0] === e.code); if (i >= 0) { e.preventDefault(); play(i); } };
    window.addEventListener('keydown', key, true);
    el.querySelector('[data-board]').addEventListener('pointerdown', (e) => { const d = e.target.closest('[data-k]'); if (d) play(+d.dataset.k); });
    el.querySelector('[data-done]').addEventListener('click', done);
  });
}

// ---- the dance studio: four beats to count in, then eight to step on. Resolves with eight scores (sim.danceStep), or null if
// she walks away before the music ends.
export function danceGame(bpm = 84) {
  return new Promise((res) => {
    const beat = 60000 / bpm, N = sim.VILLA_LIFE.beats, IN = 4, ARROWS = ['←', '↑', '→', '↓', '↑', '←', '→', '★'];
    const el = overlay(`<b style="font-size:18px">Dance studio · ${bpm} beats a minute</b><p style="margin:6px 0 12px">Step on each beat as the ring closes on the circle: Space, E or a tap. Four beats to count in.</p>
      <div style="position:relative;height:150px"><div data-ring style="position:absolute;left:50%;top:50%;width:130px;height:130px;margin:-65px;border-radius:50%;border:4px solid #ff7ab8;box-sizing:border-box"></div><div style="position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px;border-radius:50%;background:#2a3646;border:3px solid #f2eee4;box-sizing:border-box;display:grid;place-items:center;font-size:28px" data-arrow>4</div></div>
      <div data-dots style="display:flex;gap:6px;justify-content:center;margin-top:8px">${Array.from({ length: N }, () => '<i style="width:18px;height:18px;border-radius:50%;background:#2a3646;display:inline-block"></i>').join('')}</div><p data-log style="min-height:1.4em;margin:8px 0 0;color:#ffd76a"></p><button data-done style="${BTN};background:#3a4656;color:#f2eee4">Stop</button>`);
    const ring = el.querySelector('[data-ring]'), arrow = el.querySelector('[data-arrow]'), dots = [...el.querySelectorAll('[data-dots] i')], log = el.querySelector('[data-log]');
    const t0 = performance.now() + beat, offs = new Array(N).fill(null); let raf = 0, last = -1, over = false;
    const end = (out) => { if (over) return; over = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', key, true); el.remove(); res(out); };
    const paint = (i) => { const s = sim.danceStep(offs[i]); dots[i].style.background = ['#d04858', '#f2b84b', '#7ff0a0'][s]; log.textContent = ['Missed it.', 'Near enough.', 'On the beat!'][s]; };
    const step = () => { const b = (performance.now() - t0) / beat - IN, i = Math.round(b); if (i < 0 || i >= N || offs[i] != null) return; offs[i] = b - i; sfx(sim.danceStep(offs[i]) ? 'good' : 'drop'); paint(i); };
    const key = (e) => { e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); return end(null); } if (e.repeat) return; if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); step(); } };
    const draw = (t) => {
      const b = (t - t0) / beat, k = Math.floor(b), ph = b - k, up = k + 1;   // the ring closes on the circle exactly on the beat
      ring.style.transform = `scale(${1.5 - ph})`; ring.style.opacity = String(0.35 + ph * 0.65);
      arrow.textContent = up < IN ? String(IN - Math.max(0, up)) : ARROWS[Math.min(N - 1, up - IN)];
      if (k !== last && k >= 0) { last = k; note(k < IN ? 440 : [523.25, 587.33, 659.25, 587.33, 523.25, 659.25, 783.99, 1046.5][(k - IN) % 8], 0.25, 0.08);
        const prev = k - IN - 1; if (prev >= 0 && prev < N && offs[prev] == null) { offs[prev] = 9; paint(prev); } }
      if (b > IN + N - 0.5) { for (let i = 0; i < N; i++) if (offs[i] == null) offs[i] = 9; return setTimeout(() => end(offs.map((o) => sim.danceStep(o))), 500); }
      raf = requestAnimationFrame(draw);
    };
    window.addEventListener('keydown', key, true); el.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-done]')) return end(null); step(); }); raf = requestAnimationFrame(draw);
  });
}

// ---- the arcade: Star Harvest. A basket along the bottom, crops and rocks falling. Forty-five seconds or three rocks.
// Resolves with the score, or null if she steps away before it starts counting.
const LOOK = { turnip: ['#f4f0e6', '#7fc66a'], tomato: ['#e0483a', '#4f9a4a'], pumpkin: ['#f08a2c', '#5a8a3a'], star: ['#ffe066', '#fff6c0'], rock: ['#6f7780', '#4a5058'] };
export function harvestGame(best = 0) {
  return new Promise((res) => {
    const G = sim.HARVEST_GAME, CW = 360, CH = 440;
    const el = overlay(`<b style="font-size:18px">★ Star Harvest ★</b><p style="margin:4px 0 8px">Catch the crops, dodge the rocks. ← → or A D, or drag. Best: ${best}</p><canvas width="${CW}" height="${CH}" style="width:min(360px,84vw);border-radius:10px;background:#0f1626;touch-action:none"></canvas><br><button data-done style="${BTN};background:#3a4656;color:#f2eee4">Walk away</button>`);
    const cv = el.querySelector('canvas'), c = cv.getContext('2d'), held = new Set(), things = [];
    let x = CW / 2, score = 0, lives = G.lives, t = 0, next = 0.4, prev = performance.now(), raf = 0, over = false, flash = 0;
    const end = (out) => { if (over) return; over = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); el.remove(); res(out); };
    const kd = (e) => { e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); return end(t > 1 ? score : null); } if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) { e.preventDefault(); held.add(e.code); } };
    const ku = (e) => { held.delete(e.code); };
    const drag = (e) => { const r = cv.getBoundingClientRect(); x = Math.max(30, Math.min(CW - 30, (e.clientX - r.left) / r.width * CW)); };
    cv.addEventListener('pointerdown', drag); cv.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') drag(e); });
    el.querySelector('[data-done]').addEventListener('click', () => end(t > 1 ? score : null));
    const blob = (q) => { const [a, b] = LOOK[q.kind]; c.fillStyle = a; c.beginPath();
      if (q.kind === 'star') { for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 14, an = i * Math.PI / 5 - Math.PI / 2; c.lineTo(q.x + Math.cos(an) * r, q.y + Math.sin(an) * r); } c.fill(); return; }
      if (q.kind === 'rock') { c.moveTo(q.x - 13, q.y + 8); c.lineTo(q.x - 9, q.y - 9); c.lineTo(q.x + 6, q.y - 12); c.lineTo(q.x + 14, q.y + 2); c.lineTo(q.x + 7, q.y + 11); c.fill(); c.fillStyle = b; c.fillRect(q.x - 4, q.y - 3, 7, 3); return; }
      c.ellipse(q.x, q.y, q.kind === 'pumpkin' ? 15 : 11, q.kind === 'pumpkin' ? 12 : 11, 0, 0, 7); c.fill(); c.fillStyle = b; c.fillRect(q.x - 2, q.y - (q.kind === 'pumpkin' ? 17 : 16), 4, 7); };
    const frame = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now; t += dt; flash = Math.max(0, flash - dt);
      const dir = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0); x = Math.max(30, Math.min(CW - 30, x + dir * 300 * dt));
      if ((next -= dt) <= 0) { next = Math.max(0.28, 0.75 - t * 0.009); things.push({ kind: sim.harvestDrop(Math.random(), t), x: 20 + Math.random() * (CW - 40), y: -16, v: 120 + t * 3.2 + Math.random() * 50 }); }
      for (let i = things.length - 1; i >= 0; i--) { const q = things[i]; q.y += q.v * dt;
        if (q.y > CH - 52 && q.y < CH - 20 && Math.abs(q.x - x) < 36) { things.splice(i, 1); if (q.kind === 'rock') { lives--; flash = 0.3; sfx('drop'); } else { score += G.things[q.kind]; sfx(q.kind === 'star' ? 'good' : 'pick'); } } else if (q.y > CH + 20) things.splice(i, 1); }
      c.fillStyle = flash ? '#3a1820' : '#0f1626'; c.fillRect(0, 0, CW, CH); c.fillStyle = '#ffffff'; for (let i = 0; i < 40; i++) c.fillRect((i * 97) % CW, (i * 53 + t * (8 + i % 5 * 4)) % CH, 1.5, 1.5);
      c.fillStyle = '#2f4a2a'; c.fillRect(0, CH - 14, CW, 14); for (const q of things) blob(q);
      c.fillStyle = '#b9824a'; c.beginPath(); c.moveTo(x - 34, CH - 46); c.lineTo(x + 34, CH - 46); c.lineTo(x + 26, CH - 16); c.lineTo(x - 26, CH - 16); c.fill(); c.fillStyle = '#8a5a2c'; c.fillRect(x - 36, CH - 50, 72, 6);
      c.fillStyle = '#f2eee4'; c.font = '600 16px system-ui'; c.textAlign = 'left'; c.fillText(`Score ${score}`, 10, 22); c.textAlign = 'right'; c.fillText(`${Math.max(0, Math.ceil(G.secs - t))}s  ${'♥'.repeat(Math.max(0, lives))}`, CW - 10, 22);
      if (lives <= 0 || t >= G.secs) return setTimeout(() => end(score), 600);
      raf = requestAnimationFrame(frame);
    };
    window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true); raf = requestAnimationFrame(frame);
  });
}
