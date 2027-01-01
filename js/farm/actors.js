// Sato's Harvest: people and machines that walk. An actor shows, in order of preference: a 3D model,
// photographed stills (front / back / side, with walk-cycle sheets when they exist), or a simple
// built figure. dir: 0 south (towards the default camera), 1 north, 2 west, 3 east.
import * as THREE from 'three';
import * as art from './art.js';
import { buildHyperionKaiRobot } from './kai_fx.js';

export const DIRV = [[0, 1], [0, -1], [-1, 0], [1, 0]];
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });

// The built figure: a cute chibi (about three heads tall) with a drawn anime face, cel shading and
// an ink outline. Used for anyone who has no 3D model in the art pack.
let ramp = null;
function toon(color, o = {}) {
  if (!ramp) { ramp = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true; }
  return new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o });
}
const INK = new THREE.MeshBasicMaterial({ color: 0x3a2a22, side: THREE.BackSide });
const FACES = new Map();   // one painted face per look and eyelid, shared by every appearance (not re-painted on each map)
function faceTexture(look, blink) {
  const key = JSON.stringify(look) + '|' + !!blink; if (!FACES.has(key)) FACES.set(key, paintFace(look, blink)); return FACES.get(key);
}
function paintFace(look, blink) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = look.skin || '#f8dcc4'; g.fillRect(0, 0, N, N);
  const ink = '#3a2620', iris = look.eye || '#8a5a2e', ex = 100, ey = 268, rx = look.age === 'old' ? 36 : 54, ry = look.age === 'old' ? 42 : 68;
  const eye = (x, flip) => {
    if (blink) { g.strokeStyle = ink; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(x, ey - 6, rx * 0.8, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke(); return; }
    g.save(); g.beginPath(); g.ellipse(x, ey, rx, ry, 0, 0, 7); g.clip();
    g.fillStyle = '#fffdf8'; g.fillRect(x - rx, ey - ry, rx * 2, ry * 2);
    const gr = g.createLinearGradient(0, ey - ry, 0, ey + ry); gr.addColorStop(0, '#2a1a12'); gr.addColorStop(0.45, iris); gr.addColorStop(1, '#e0a878');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, ey + 6, rx * 0.8, ry * 0.9, 0, 0, 7); g.fill();
    g.fillStyle = '#1a0f0a'; g.beginPath(); g.ellipse(x, ey + 4, rx * 0.36, ry * 0.46, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,20,10,.35)'; g.fillRect(x - rx, ey - ry, rx * 2, ry * 0.42);                         // lid shadow
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - flip * rx * 0.3, ey - ry * 0.38, rx * 0.27, ry * 0.24, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(x + flip * rx * 0.34, ey + ry * 0.48, rx * 0.13, 0, 7); g.fill();
    g.restore();
    g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = 11; g.beginPath(); g.ellipse(x, ey, rx, ry, 0, 1.08 * Math.PI, 1.92 * Math.PI); g.stroke();   // upper lash
    g.lineWidth = 7; g.beginPath(); g.moveTo(x + flip * rx * 0.98, ey - ry * 0.22); g.lineTo(x + flip * (rx + 15), ey - ry * 0.5); g.stroke();
    g.lineWidth = 3; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x, ey, rx, ry, 0, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); g.globalAlpha = 1;
  };
  eye(N / 2 - ex, -1); eye(N / 2 + ex, 1);
  g.strokeStyle = look.brow || ink; g.lineWidth = 7; g.lineCap = 'round';
  for (const f of [-1, 1]) { g.beginPath(); g.moveTo(N / 2 + f * (ex - 34), ey - ry - 26); g.quadraticCurveTo(N / 2 + f * ex, ey - ry - 40, N / 2 + f * (ex + 38), ey - ry - 22); g.stroke(); }
  const bl = (x) => { const r = g.createRadialGradient(x, ey + 82, 2, x, ey + 82, 44); r.addColorStop(0, 'rgba(255,110,120,.6)'); r.addColorStop(1, 'rgba(255,110,120,0)'); g.fillStyle = r; g.fillRect(x - 50, ey + 36, 100, 92); };
  bl(N / 2 - ex - 22); bl(N / 2 + ex + 22);
  if (look.freckles) { g.fillStyle = 'rgba(170,100,60,.55)'; for (const f of [-1, 1]) for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(N / 2 + f * (ex + 4 + (k % 3) * 16), ey + 70 + (k >> 1) * 13 - (k % 3) * 3, 4.5, 0, 7); g.fill(); } }   // Lark's freckles
  if (look.smudge) { g.fillStyle = 'rgba(50,46,44,.55)'; g.beginPath(); g.ellipse(N / 2 + ex + 30, ey + 96, 30, 12, -0.4, 0, 7); g.fill(); g.beginPath(); g.ellipse(N / 2 + ex + 8, ey + 112, 14, 6, -0.3, 0, 7); g.fill(); }   // grease on her cheek (Tika)
  g.strokeStyle = '#b0503f'; g.lineWidth = 6; g.beginPath(); g.arc(N / 2, ey + 100, 17, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke();
  if (look.moustache) { g.fillStyle = look.moustache; g.beginPath(); g.ellipse(N / 2 - 30, ey + 98, 36, 14, -0.25, 0, 7); g.ellipse(N / 2 + 30, ey + 98, 36, 14, 0.25, 0, 7); g.fill(); }
  if (look.age === 'old') { g.strokeStyle = 'rgba(120,80,60,.4)'; g.lineWidth = 3; for (const f of [-1, 1]) { g.beginPath(); g.moveTo(N / 2 + f * (ex + 50), ey + 30); g.lineTo(N / 2 + f * (ex + 64), ey + 40); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function figure(look, tall = 1.62) {
  if (look.suit) look = { ...look, top: '#f2f0ea', bottom: '#e9e6de', bib: false, apron: null };
  else if (look.outfit) {
    const O = {
      military: { top: '#1d2f52', bottom: '#15223c', boot: '#181b22', skirt: '#182744', bib: false, apron: null },
      festival: { top: '#2e2462', bottom: '#251c52', boot: '#c83e4d', skirt: '#251c52', bib: false, apron: null },
      explorer: { top: '#726444', bottom: '#3f3628', boot: '#4b301d', bib: false, apron: null },
      starlight: { top: '#1f2658', bottom: '#161c42', boot: '#7e94f8', bib: false, apron: null },
      rain: { top: '#e8c438', bottom: '#2c4a6e', boot: '#d6a828', bib: false, apron: null },
      smart: { top: '#ece4d4', bottom: '#2b3248', boot: '#3c2a22', skirt: '#2b3248', bib: false, apron: null },
    }[look.outfit];
    if (O) look = { ...look, ...O };
  }
  const g = new THREE.Group(), skinC = look.skin || '#f3d3b8', skin = toon(skinC), hair = toon(look.hair || '#222'), top = toon(look.top || '#e8e2d0'), bot = toon(look.bottom || '#2c3a66'), boot = toon(look.boot || (look.suit ? '#7b8794' : '#6a452c'));
  const part = (geo, mat, x, y, z, ink = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); if (ink) { const o = new THREE.Mesh(geo, INK); o.scale.setScalar(1 + ink); m.add(o); } return m; };
  const st = look.style || 'short', isSato = st === 'bob';
  // legs and boots
  const leg = (x) => { const p = new THREE.Group(); p.position.set(x, 0.42, 0); part(new THREE.CapsuleGeometry(0.085, 0.2, 3, 8), bot, 0, -0.16, 0, 0.1, p); part(new THREE.SphereGeometry(0.105, 10, 8), boot, 0, -0.36, 0.035, 0.1, p).scale.set(1, 0.72, 1.35); g.add(p); return p; };
  const L = leg(-0.105), R = leg(0.105);
  // body: shirt, with dungarees (a bib) for farmers
  part(new THREE.CapsuleGeometry(0.19, 0.2, 4, 12), top, 0, 0.62, 0, 0.06);
  part(new THREE.CylinderGeometry(0.2, 0.215, 0.2, 14), bot, 0, 0.5, 0, 0.06);
  if (look.bib) { part(new THREE.BoxGeometry(0.2, 0.19, 0.05), bot, 0, 0.68, 0.165); for (const x of [-0.08, 0.08]) part(new THREE.BoxGeometry(0.035, 0.26, 0.4), bot, x, 0.74, 0).scale.z = 1; }
  if (look.apron) part(new THREE.BoxGeometry(0.3, 0.34, 0.04), toon(look.apron), 0, 0.56, 0.19);
  // a pastor's stole and white collar tab; a constable's badge and duty belt
  if (look.stole) for (const x of [-0.075, 0.075]) part(new THREE.BoxGeometry(0.06, 0.4, 0.03), toon(look.stole), x, 0.6, 0.185);
  if (look.collar) { part(new THREE.TorusGeometry(0.105, 0.022, 6, 16), toon('#2a2d36'), 0, 0.88, 0).rotation.x = Math.PI / 2; part(new THREE.BoxGeometry(0.06, 0.045, 0.02), toon('#ffffff'), 0, 0.86, 0.11); }
  if (look.badge) part(new THREE.BoxGeometry(0.06, 0.07, 0.02), toon('#e8c45a', { emissive: 0x3a2a00 }), 0.09, 0.71, 0.185);
  if (look.belt) { part(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 14), toon('#1a1c22'), 0, 0.47, 0); part(new THREE.BoxGeometry(0.05, 0.04, 0.02), toon('#cfd6dc'), 0, 0.47, 0.205); }
  // arms
  const arm = (x) => { const p = new THREE.Group(); p.position.set(x, 0.78, 0); p.rotation.z = x < 0 ? -0.22 : 0.22; part(new THREE.CapsuleGeometry(0.058, 0.2, 3, 8), top, 0, -0.14, 0, 0.12, p); part(new THREE.SphereGeometry(0.062, 8, 6), skin, 0, -0.31, 0, 0.12, p); g.add(p); return p; };
  const A = arm(-0.245), B = arm(0.245);
  // head: a big round one, with the drawn face on the front
  const head = new THREE.Group(); head.position.y = 1.13; g.add(head);
  const HR = 0.32, shape = (m) => { m.scale.set(1.04, 0.95, 0.98); return m; };
  shape(part(new THREE.SphereGeometry(HR, 28, 20), skin, 0, 0, 0, 0.04, head));
  const fOpen = faceTexture(look, false), fShut = faceTexture(look, true);
  const fm = toon('#ffffff', { map: fOpen });
  shape(part(new THREE.SphereGeometry(HR * 1.004, 28, 16, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.2, Math.PI * 0.62), fm, 0, 0, 0, 0, head)).castShadow = false;
  for (const x of [-1, 1]) part(new THREE.SphereGeometry(0.05, 8, 6), skin, x * HR * 1.0, -0.04, 0, 0, head);
  // hair: smooth shells around the head (a cap, a fringe, sides and back)
  if (st !== 'bald') {
    const hc = st === 'bandana' ? '#c8402f' : (look.hair || '#222'), hm = toon(hc, { side: THREE.DoubleSide }), R2 = HR * 1.09;
    const shell = (phi0, phiL, th0, thL, ink = 0) => shape(part(new THREE.SphereGeometry(R2, 24, 14, phi0, phiL, th0, thL), hm, 0, 0.005, -0.004, ink, head));
    const longish = st === 'bob' || st === 'long' || st === 'bun' || st === 'braid' || st === 'twintails' || st === 'odango';
    shell(0, Math.PI * 2, 0, Math.PI * 0.3, 0.035);                                                  // cap
    shell(Math.PI, Math.PI, Math.PI * 0.28, Math.PI * (longish ? 0.5 : 0.32));                       // back
    if (st !== 'bandana') {
      shell(Math.PI / 2 - 0.82, 1.64, Math.PI * 0.28, Math.PI * 0.035);                              // fringe band
      for (let i = -2; i <= 2; i++) { const f = part(new THREE.SphereGeometry(0.075, 10, 8), toon(hc), Math.sin(i * 0.36) * R2 * 0.93, HR * 0.66 - Math.abs(i) * 0.012, Math.cos(i * 0.36) * R2 * 0.87 - 0.004, 0, head); f.scale.set(1.5, 0.85, 0.45); f.rotation.y = i * 0.36; f.rotation.z = i * -0.1; }   // fringe tips
    }
    for (const f of [-1, 1]) shell(f > 0 ? -0.62 : Math.PI - 0.32, 0.94, Math.PI * 0.28, Math.PI * (longish ? 0.47 : 0.22));   // sides
    if (st === 'bob') for (const f of [-1, 1]) part(new THREE.SphereGeometry(0.075, 10, 8), toon(hc), f * HR * 0.93, -HR * 0.62, 0.08, 0.05, head).scale.set(0.7, 1.1, 1.3);   // curled-in tips
    if (st === 'long' || st === 'bandana') part(new THREE.CapsuleGeometry(0.07, 0.34, 3, 8), toon(hc === '#c8402f' ? look.hair : hc), 0, -0.36, -0.26, 0.06, head).rotation.x = 0.18;
    if (st === 'bun') part(new THREE.SphereGeometry(0.11, 10, 8), toon(hc), 0, 0.3, -0.16, 0.06, head);
    // Market Lane's styles (2026-11-19): a side braid, a high ponytail, two buns, twin tails; ties in look.ribbon
    const tie = toon(look.ribbon || '#f2f0ea');
    if (st === 'braid') { for (let k = 0; k < 6; k++) part(new THREE.SphereGeometry(0.075 - k * 0.006, 10, 8), toon(hc), 0.2 + k * 0.012, -0.22 - k * 0.1, 0.12 + k * 0.025, 0.05, head); part(new THREE.SphereGeometry(0.04, 8, 6), tie, 0.27, -0.8, 0.26, 0.04, head); }
    if (st === 'ponytail') { part(new THREE.TorusGeometry(0.06, 0.025, 6, 12), tie, 0, 0.22, -0.29, 0, head); const t = part(new THREE.CapsuleGeometry(0.085, 0.34, 4, 10), toon(hc), 0, -0.04, -0.4, 0.05, head); t.rotation.x = 0.5; part(new THREE.SphereGeometry(0.07, 8, 6), toon(hc), 0, -0.3, -0.48, 0.04, head); }
    if (st === 'odango') for (const f of [-1, 1]) { part(new THREE.SphereGeometry(0.105, 12, 10), toon(hc), f * 0.21, 0.27, -0.05, 0.06, head); part(new THREE.TorusGeometry(0.07, 0.02, 6, 12), tie, f * 0.17, 0.2, -0.04, 0, head).rotation.z = f * 0.9; }
    if (st === 'twintails') for (const f of [-1, 1]) { part(new THREE.SphereGeometry(0.05, 8, 6), tie, f * 0.3, 0.12, -0.08, 0.04, head); const t = part(new THREE.CapsuleGeometry(0.08, 0.5, 4, 10), toon(hc), f * 0.4, -0.2, -0.12, 0.05, head); t.rotation.z = f * 0.28; t.rotation.x = 0.12; part(new THREE.SphereGeometry(0.065, 8, 6), toon(hc), f * 0.48, -0.5, -0.07, 0.04, head); }
    if (look.kerchief) { shape(part(new THREE.SphereGeometry(R2 * 1.03, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.2), toon(look.kerchief), 0, 0.01, -0.01, 0.03, head)); part(new THREE.SphereGeometry(0.05, 8, 6), toon(look.kerchief), 0.05, 0.18, -0.31, 0.03, head); }
    if (look.flowerPin) { const fp = new THREE.Group(); fp.position.set(-0.27, 0.12, 0.17); head.add(fp); for (let k = 0; k < 5; k++) part(new THREE.SphereGeometry(0.035, 6, 5), toon(look.flowerPin), Math.cos(k * 1.26) * 0.045, Math.sin(k * 1.26) * 0.045, 0, 0, fp); part(new THREE.SphereGeometry(0.025, 6, 5), toon('#fff4c0'), 0, 0, 0.02, 0, fp); }
    if (st === 'cap') { part(new THREE.SphereGeometry(HR * 1.13, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), toon(look.cap || look.top), 0, 0.03, 0, 0.04, head); part(new THREE.CylinderGeometry(0.17, 0.17, 0.025, 14), toon(look.cap || look.top), 0, 0.15, 0.29, 0, head); }
    if (st === 'cap' && look.capBadge) { part(new THREE.CylinderGeometry(HR * 1.1, HR * 1.1, 0.06, 20), toon('#111827'), 0, 0.13, 0, 0, head); part(new THREE.BoxGeometry(0.07, 0.08, 0.02), toon('#e8c45a', { emissive: 0x3a2a00 }), 0, 0.22, HR * 1.06, 0, head); const vis = part(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 18, 1, false, -Math.PI / 2, Math.PI), toon('#0d1424'), 0, 0.12, HR * 0.86, 0.08, head); vis.rotation.x = 0.25; }
  }
  if (look.suit) {                     // the belt: a white space suit with orange trim, a round glass helmet and a pack
    const suit = toon('#f2f0ea'), trim = toon('#e0782a'), grey = toon('#7b8794');
    part(new THREE.TorusGeometry(0.17, 0.05, 8, 18), grey, 0, 0.86, 0).rotation.x = Math.PI / 2;
    part(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 14), trim, 0, 0.57, 0);
    part(new THREE.BoxGeometry(0.12, 0.09, 0.03), toon('#3fa7a3', { emissive: 0x0a2a28 }), -0.06, 0.7, 0.19);
    const pack = new THREE.Group(); pack.position.set(0, 0.68, -0.2); g.add(pack);
    part(new THREE.BoxGeometry(0.34, 0.36, 0.16), suit, 0, 0, 0, 0.06, pack);
    for (const x of [-0.09, 0.09]) part(new THREE.CapsuleGeometry(0.055, 0.22, 3, 8), trim, x, 0, -0.1, 0.06, pack);
    for (const x of [-0.11, 0.11]) part(new THREE.CylinderGeometry(0.035, 0.05, 0.08, 8), grey, x, -0.22, -0.06, 0, pack);
    const blink = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: '#7dffb0' })); blink.position.set(0.12, 0.16, 0.085); pack.add(blink);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(HR * 1.42, 28, 20), new THREE.MeshStandardMaterial({ color: '#cfeefa', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false }));
    glass.renderOrder = 3; head.add(glass);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(HR * 1.43, 28, 20, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0), toon('#f2f0ea')); shell.castShadow = true; head.add(shell);   // the back of the helmet; the visor is the front
    const rim = new THREE.Mesh(new THREE.TorusGeometry(HR * 1.36, 0.035, 8, 28), grey); rim.rotation.x = Math.PI / 2; rim.position.y = -HR * 0.55; head.add(rim);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 })); shine.position.set(-0.2, 0.22, 0.36); shine.scale.set(1, 1.6, 0.4); head.add(shine);
    const ant = part(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4), grey, 0.2, 0.42, -0.1, 0, head); ant.rotation.z = -0.3;
    part(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff6a5a' }), 0.23, 0.52, -0.1, 0, head);
  } else if ((look.hat || isSato) && !look.outfit) {            // the straw hat, hanging on her back as in her picture
    const straw = toon('#e3bf6a'), hat = new THREE.Group(); hat.position.set(0, 0.86, -0.25); hat.rotation.x = -1.32; g.add(hat);
    part(new THREE.CylinderGeometry(0.34, 0.36, 0.026, 26), straw, 0, 0, 0, 0.04, hat);
    part(new THREE.SphereGeometry(0.2, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), straw, 0, 0, 0, 0.05, hat);
    part(new THREE.CylinderGeometry(0.203, 0.205, 0.045, 20), toon(look.band || '#d94a4a'), 0, 0.03, 0, 0, hat);
  }
  // Pia's tailored 3D outfits & wardrobe costumes (2026-12-30)
  if (!look.suit && look.outfit === 'military') {
    const gold = toon('#f0c850', { emissive: 0x3b2c06 }), navy = toon('#142038'), red = toon('#c83840');
    for (const x of [-0.21, 0.21]) { part(new THREE.BoxGeometry(0.14, 0.045, 0.12), gold, x, 0.84, 0, 0.06); part(new THREE.BoxGeometry(0.11, 0.02, 0.09), red, x, 0.87, 0); }   // gold epaulettes
    for (const x of [-0.06, 0.06]) for (const y of [0.76, 0.67, 0.58]) part(new THREE.SphereGeometry(0.018, 6, 5), gold, x, y, 0.19);   // double-breasted buttons
    part(new THREE.CylinderGeometry(0.212, 0.212, 0.055, 16), toon('#10141e'), 0, 0.49, 0); part(new THREE.BoxGeometry(0.075, 0.05, 0.025), gold, 0, 0.49, 0.21);   // officer belt
    part(new THREE.CylinderGeometry(0.14, 0.14, 0.055, 14), red, 0, 0.86, 0);   // high crimson dress collar
    // Guardians peaked officer cap
    part(new THREE.CylinderGeometry(HR * 1.15, HR * 1.04, 0.15, 20), navy, 0, 0.25, 0, 0.04, head);
    part(new THREE.CylinderGeometry(HR * 1.06, HR * 1.06, 0.05, 20), gold, 0, 0.16, 0, 0, head);
    const vis = part(new THREE.CylinderGeometry(0.25, 0.25, 0.028, 18, 1, false, -Math.PI / 2, Math.PI), toon('#0c111d'), 0, 0.14, HR * 0.82, 0.06, head); vis.rotation.x = 0.24;
    part(new THREE.OctahedronGeometry(0.048, 0), gold, 0, 0.24, HR * 1.08, 0, head);
  } else if (!look.suit && look.outfit === 'festival') {
    const obi = toon('#c82c48'), gold = toon('#f4cc58', { emissive: 0x3a2a08 }), silk = toon('#3a2f7a'), white = toon('#f8f4ec');
    for (const f of [-1, 1]) { const l = part(new THREE.BoxGeometry(0.05, 0.24, 0.03), white, f * 0.05, 0.75, 0.178); l.rotation.z = f * 0.42; }   // kimono collar
    part(new THREE.CylinderGeometry(0.222, 0.23, 0.15, 16), obi, 0, 0.55, 0, 0.04);   // wide crimson obi sash
    part(new THREE.CylinderGeometry(0.228, 0.228, 0.028, 16), gold, 0, 0.55, 0);      // gold obijime cord
    const bow = new THREE.Group(); bow.position.set(0, 0.56, -0.23); g.add(bow);
    part(new THREE.BoxGeometry(0.28, 0.18, 0.08), obi, 0, 0, 0, 0.05, bow);
    part(new THREE.BoxGeometry(0.1, 0.2, 0.095), gold, 0, 0, -0.01, 0, bow);           // taiko obi knot on back
    for (const [armG, f] of [[A, -1], [B, 1]]) { const sl = part(new THREE.BoxGeometry(0.13, 0.24, 0.17), silk, f * 0.02, -0.15, -0.02, 0.06, armG); sl.rotation.z = f * 0.06; }   // bell kimono sleeves
    const kz = new THREE.Group(); kz.position.set(-0.27, 0.16, 0.16); head.add(kz);   // glowing starlight kanzashi hairpin
    for (let k = 0; k < 5; k++) part(new THREE.SphereGeometry(0.038, 6, 5), toon('#ff8fb0', { emissive: 0x481024 }), Math.cos(k * 1.26) * 0.05, Math.sin(k * 1.26) * 0.05, 0, 0, kz);
    part(new THREE.SphereGeometry(0.028, 6, 5), gold, 0, 0, 0.02, 0, kz);
  } else if (!look.suit && look.outfit === 'explorer') {
    const coat = toon('#6b5d3f'), scarf = toon('#cc4826'), leather = toon('#4a2e1a'), brass = toon('#d8a846', { emissive: 0x2e2008 });
    const hem = part(new THREE.CylinderGeometry(0.215, 0.3, 0.28, 16), coat, 0, 0.4, 0, 0.05); hem.scale.z = 0.94;   // trench coat tail
    part(new THREE.TorusGeometry(0.17, 0.058, 8, 18), scarf, 0, 0.84, 0, 0.04).rotation.x = Math.PI / 2;            // neck scarf
    const tail = part(new THREE.BoxGeometry(0.12, 0.34, 0.045), scarf, 0.06, 0.66, -0.22, 0.05); tail.rotation.x = 0.22; tail.rotation.z = -0.14;   // trailing scarf
    part(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), leather, 0, 0.5, 0);
    part(new THREE.BoxGeometry(0.14, 0.16, 0.09), leather, -0.24, 0.44, 0.02, 0.05); part(new THREE.BoxGeometry(0.05, 0.03, 0.02), brass, -0.24, 0.48, 0.07);   // field satchel
    part(new THREE.TorusGeometry(HR * 1.03, 0.026, 6, 24), leather, 0, 0.17, 0, 0, head).rotation.x = Math.PI / 2 - 0.25;
    for (const x of [-0.11, 0.11]) part(new THREE.CylinderGeometry(0.078, 0.078, 0.055, 14), brass, x, 0.2, HR * 0.95, 0, head).rotation.x = Math.PI / 2 - 0.3;   // explorer goggles
  } else if (!look.suit && look.outfit === 'starlight') {
    const plate = toon('#bcc8ff', { emissive: 0x1a2252 }), pauldron = toon('#8598ff', { emissive: 0x1e2864 }), cyan = new THREE.MeshBasicMaterial({ color: '#6df4ff' });
    part(new THREE.BoxGeometry(0.32, 0.24, 0.24), plate, 0, 0.69, 0.02, 0.05);   // star-metal chestplate
    part(new THREE.OctahedronGeometry(0.058, 0), cyan, 0, 0.71, 0.165);          // glowing star-core gem
    part(new THREE.CylinderGeometry(0.215, 0.215, 0.05, 16), plate, 0, 0.48, 0); part(new THREE.BoxGeometry(0.09, 0.045, 0.03), cyan, 0, 0.48, 0.21);
    for (const f of [-1, 1]) {
      const sh = part(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), pauldron, f * 0.25, 0.82, 0, 0.05); sh.rotation.z = -f * 0.38;   // sculpted pauldrons
      part(new THREE.BoxGeometry(0.03, 0.09, 0.12), cyan, f * 0.31, 0.84, 0);
    }
    // Flowing translucent starlight cape on her back
    const capeMat = new THREE.MeshStandardMaterial({ color: '#6c7eff', emissive: 0x2a3690, emissiveIntensity: 0.75, transparent: true, opacity: 0.8, side: THREE.DoubleSide, roughness: 0.35 });
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.68, 2, 2), capeMat);
    cape.position.set(0, 0.5, -0.26); cape.rotation.x = 0.22; cape.castShadow = true; g.add(cape);
    // Floating holographic starlight tiara / visor arc on her forehead
    const halo = new THREE.Mesh(new THREE.TorusGeometry(HR * 1.1, 0.022, 6, 24, Math.PI * 0.85), cyan);
    halo.position.set(0, 0.21, 0.04); halo.rotation.x = Math.PI / 2 - 0.18; halo.rotation.z = Math.PI * 0.075; head.add(halo);
    part(new THREE.OctahedronGeometry(0.045, 0), cyan, 0, 0.26, HR * 1.12, 0, head);
  } else if (!look.suit && look.outfit === 'rain') {
    const slick = toon('#e8c438');
    part(new THREE.CylinderGeometry(0.21, 0.3, 0.26, 16), slick, 0, 0.42, 0, 0.05);
    part(new THREE.TorusGeometry(0.18, 0.045, 8, 16), slick, 0, 0.84, -0.02, 0.04).rotation.x = Math.PI / 2;
  } else if (!look.suit && look.outfit === 'smart') {
    const tie = toon('#a82e40');
    part(new THREE.BoxGeometry(0.055, 0.16, 0.025), tie, 0, 0.72, 0.19);
    part(new THREE.SphereGeometry(0.032, 6, 5), tie, 0, 0.81, 0.19);
  }
  if (look.goggles) { part(new THREE.TorusGeometry(HR * 1.02, 0.025, 6, 24), toon('#3a3a3a'), 0, 0.17, 0, 0, head).rotation.x = Math.PI / 2 - 0.25; for (const x of [-0.11, 0.11]) part(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14), toon('#c9a14a', { emissive: 0x2a2010 }), x, 0.2, HR * 0.95, 0, head).rotation.x = Math.PI / 2 - 0.3; }   // an engineer's goggles, pushed up
  if (look.lantern) { const l = new THREE.Group(); l.position.set(0.3, 0.42, 0.08); g.add(l); part(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 4), toon('#3a3a3a'), 0, 0.1, 0, 0, l); const b = part(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd98a' }), 0, -0.02, 0, 0, l); b.castShadow = false; part(new THREE.CylinderGeometry(0.045, 0.06, 0.03, 8), toon('#c9a14a'), 0, 0.045, 0, 0, l); }   // a little lantern on a string (Moth)
  if (look.headphones) { const hp = toon(look.headphones); const band = part(new THREE.TorusGeometry(HR * 1.12, 0.03, 6, 24, Math.PI), hp, 0, 0.02, 0, 0, head); band.rotation.z = 0; for (const f of [-1, 1]) { part(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14), hp, f * HR * 1.1, 0, 0, 0.05, head).rotation.z = Math.PI / 2; part(new THREE.CylinderGeometry(0.06, 0.06, 0.075, 12), toon(look.headphonesTrim || '#e05c8a'), f * HR * 1.12, 0, 0, 0, head).rotation.z = Math.PI / 2; } }
  if (look.skirt) { const sk = part(new THREE.CylinderGeometry(0.2, 0.31, 0.28, 16), toon(look.skirt), 0, 0.37, 0, 0.05); sk.scale.z = 0.92; }
  if (look.measure) for (const x of [-0.07, 0.07]) part(new THREE.BoxGeometry(0.035, 0.3, 0.012), toon('#e8c840'), x, 0.68, 0.19);   // a tailor's tape round the neck
  if (look.glasses) for (const x of [-0.12, 0.12]) part(new THREE.TorusGeometry(0.075, 0.012, 6, 16), toon('#3a3a3a'), x, -0.03, HR * 0.97, 0, head);
  g.scale.setScalar(tall / 1.52);
  g.userData.limbs = { L, R, A, B, head };
  g.userData.blink = (shut) => { fm.map = shut ? fShut : fOpen; };
  return g;
}
// A generated figurine has no skeleton. This gives it one: it is cut by position into legs, arms
// (it stands with its arms out) and head, each bound to a bone with soft seams, so it can walk.
export function rigFigurine(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), H = box.max.y - box.min.y, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, y0 = box.min.y;
  const root = new THREE.Bone(), bone = (x, y) => { const b = new THREE.Bone(); b.position.set(cx + x * H, y0 + y * H, cz); root.add(b); return b; };
  const HIP = 0.27, NECK = 0.55, L = bone(-0.06, HIP), R = bone(0.06, HIP), A = bone(-0.11, 0.5), B = bone(0.11, 0.5), head = bone(0, NECK);
  const out = new THREE.Group(); out.add(root); out.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([root, L, R, A, B, head]);
  const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const meshes = []; model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry.clone(); g.userData.keep = false; g.applyMatrix4(o.matrixWorld);
    const pos = g.attributes.position, n = pos.count, idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = (pos.getX(i) - cx) / H, y = (pos.getY(i) - y0) / H, ax = Math.abs(x);
      const arm = ss(0.1, 0.15, ax) * (1 - ss(NECK - 0.03, NECK + 0.005, y)) * ss(HIP - 0.02, HIP + 0.04, y), leg = 1 - ss(HIP - 0.05, HIP + 0.03, y), hd = ss(NECK - 0.02, NECK + 0.04, y);
      let b = 0, w = 0;
      if (arm > 0.01) { b = x < 0 ? 3 : 4; w = arm; } else if (leg > 0.01) { b = x < 0 ? 1 : 2; w = leg; } else if (hd > 0.01) { b = 5; w = hd; }
      idx[i * 4] = b; wt[i * 4] = w; idx[i * 4 + 1] = 0; wt[i * 4 + 1] = 1 - w;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
    const sm = new THREE.SkinnedMesh(g, o.material); sm.castShadow = true; sm.receiveShadow = false; sm.frustumCulled = false; out.add(sm); sm.bind(skeleton, new THREE.Matrix4());
  }
  A.rotation.z = 0.5; B.rotation.z = -0.5;                    // arms down from the modelling pose
  out.userData.limbs = { L, R, A, B, head }; out.userData.height = H;
  return out;
}

// The tool she carries, as a little built model in her right hand.
function toolMesh(id) {
  const g = new THREE.Group(), wood = toon('#a9774a'), iron = toon('#9aa6b2'), m = (geo, mat, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; };
  const handle = (len = 0.62) => m(new THREE.CylinderGeometry(0.02, 0.022, len, 6), wood, 0, len / 2 - 0.12, 0);
  switch (id) {
    case 'hoe': handle(0.78); m(new THREE.BoxGeometry(0.17, 0.035, 0.1), iron, 0, 0.64, 0.05, 0.5); break;
    case 'axe': handle(); m(new THREE.BoxGeometry(0.03, 0.15, 0.17), iron, 0, 0.44, 0.08); break;
    case 'hammer': handle(); m(new THREE.BoxGeometry(0.1, 0.1, 0.22), toon('#6f7a86'), 0, 0.5, 0); break;
    case 'sickle': handle(0.3); m(new THREE.TorusGeometry(0.11, 0.014, 5, 12, Math.PI * 1.1), iron, 0, 0.28, 0.1, 0, 0).rotation.y = Math.PI / 2; break;
    case 'can': m(new THREE.CylinderGeometry(0.1, 0.11, 0.17, 12), toon('#5fa8d3'), 0, -0.02, 0.1); m(new THREE.CylinderGeometry(0.018, 0.026, 0.2, 6), toon('#5fa8d3'), 0, 0.03, 0.25, 1.0); m(new THREE.TorusGeometry(0.07, 0.012, 5, 10, Math.PI), toon('#4a8fb8'), 0, 0.08, 0.06).rotation.y = Math.PI / 2; break;
    case 'rod': m(new THREE.CylinderGeometry(0.008, 0.02, 1.25, 5), toon('#c8a05a'), 0, 0.35, 0.3, 0.75); break;
    case 'milker': m(new THREE.CylinderGeometry(0.07, 0.09, 0.15, 10), toon('#dfe6ea'), 0, -0.02, 0.08); break;
    case 'brush': m(new THREE.BoxGeometry(0.08, 0.05, 0.17), wood, 0, -0.02, 0.08); break;
    default: return null;
  }
  return g;
}

function robot() {                                  // Sato's Pallas, built in the expansion's colours: white and blue, magenta and gold
  const g = new THREE.Group(), white = std({ color: '#e9edf5', metalness: 0.3, roughness: 0.45 }), blue = std({ color: '#2457b8', metalness: 0.35, roughness: 0.45 }), mag = std({ color: '#c8346f', metalness: 0.3, roughness: 0.5 }), gold = std({ color: '#d9a43a', metalness: 0.6, roughness: 0.35 }), grey = std({ color: '#4a5260', metalness: 0.5 });
  const b = (w, h, d, m, x, y, z, p = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const leg = (x) => { const p = new THREE.Group(); b(0.3, 0.55, 0.34, white, 0, -0.3, 0, p); b(0.34, 0.5, 0.38, blue, 0, -0.8, 0, p); b(0.38, 0.18, 0.6, white, 0, -1.08, 0.08, p); b(0.2, 0.08, 0.06, gold, 0, -0.55, 0.19, p); p.position.set(x, 1.15, 0); g.add(p); return p; };
  const L = leg(-0.28), R = leg(0.28);
  b(0.5, 0.3, 0.36, mag, 0, 1.2, 0); b(0.92, 0.62, 0.56, blue, 0, 1.62, 0); b(0.42, 0.3, 0.06, white, 0, 1.66, 0.29); b(0.5, 0.06, 0.07, gold, 0, 1.4, 0.29);
  b(0.34, 0.3, 0.34, white, 0, 2.08, 0); b(0.26, 0.06, 0.04, new THREE.MeshBasicMaterial({ color: '#7dffb0' }), 0, 2.1, 0.18);
  for (const s2 of [-1, 1]) { const f = b(0.04, 0.26, 0.04, gold, s2 * 0.1, 2.32, 0.12); f.rotation.z = -s2 * 0.6; }                      // the V-fin
  for (const s2 of [-1, 1]) { const w = b(0.12, 0.7, 0.36, white, s2 * 0.42, 2.0, -0.32); w.rotation.z = s2 * 0.35; b(0.05, 0.55, 0.37, mag, s2 * 0.47, 2.0, -0.32).rotation.z = s2 * 0.35; }   // back wings
  const arm = (x, right) => { const p = new THREE.Group(); b(0.34, 0.28, 0.36, white, 0, 0, 0, p); b(0.24, 0.72, 0.26, right ? blue : white, 0, -0.45, 0, p); b(0.1, 0.06, 0.27, gold, 0, -0.2, 0, p);
    if (right) { const sab = b(0.05, 1.1, 0.05, new THREE.MeshBasicMaterial({ color: '#8ff4ff' }), 0, -1.2, 0.25, p); sab.rotation.x = 0.6; b(0.08, 0.18, 0.08, grey, 0, -0.78, 0.05, p); }
    else { b(0.12, 0.14, 0.9, grey, 0, -0.75, 0.3, p); }   // the rifle
    p.position.set(x, 1.92, 0); g.add(p); return p; };
  const A = arm(-0.62, false), B = arm(0.62, true);
  g.userData.limbs = { L, R, A, B };
  return g;
}

function hyperionRobot() {                         // Hyperion (HU-SN7): emerald-and-gunmetal Titan sniper with long rail rifle & dorsal Corona halo ring
  const g = new THREE.Group();
  const em = std({ color: '#2ea866', metalness: 0.35, roughness: 0.38 }), emDark = std({ color: '#1b6640', metalness: 0.4, roughness: 0.45 }), dark = std({ color: '#222933', metalness: 0.55, roughness: 0.38 }), gun = std({ color: '#394452', metalness: 0.6, roughness: 0.32 }), white = std({ color: '#dce6e2', metalness: 0.25, roughness: 0.45 }), gold = std({ color: '#e6b84a', metalness: 0.68, roughness: 0.28 }), glowMat = new THREE.MeshBasicMaterial({ color: '#6effb0' }), cyanMat = new THREE.MeshBasicMaterial({ color: '#7df4ff' });
  const b = (w, h, d, m, x, y, z, p = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const c = (rt, rb, h, m, x, y, z, p = g, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  // Articulated sniper legs with knee guards, ankle pistons & wide stabilizer feet
  const leg = (x) => {
    const p = new THREE.Group();
    b(0.26, 0.56, 0.3, dark, 0, -0.28, 0, p);
    b(0.28, 0.2, 0.14, em, 0, -0.52, 0.15, p);                          // angled knee guard
    b(0.28, 0.52, 0.34, em, 0, -0.82, 0, p);
    b(0.16, 0.36, 0.08, white, 0, -0.82, 0.18, p);                      // shin stripe
    c(0.04, 0.04, 0.42, gold, 0, -0.78, -0.19, p, 8);                   // calf hydraulic piston
    b(0.34, 0.14, 0.62, dark, 0, -1.1, 0.1, p);                         // foot
    b(0.24, 0.08, 0.18, emDark, 0, -1.06, 0.34, p);                     // toe stabilizer
    p.position.set(x, 1.18, 0); g.add(p); return p;
  };
  const L = leg(-0.27), R = leg(0.27);
  // Pelvis & armored sniper torso with layered chest vents & reactor core
  b(0.52, 0.26, 0.36, dark, 0, 1.24, 0);
  b(0.2, 0.22, 0.12, em, 0, 1.24, 0.2);
  b(0.88, 0.64, 0.54, em, 0, 1.66, 0);
  b(0.62, 0.46, 0.12, dark, 0, 1.68, 0.25);                             // chest plate
  b(0.26, 0.16, 0.08, white, 0, 1.76, 0.3);
  b(0.18, 0.08, 0.06, glowMat, 0, 1.62, 0.31);                          // emerald core
  for (const s2 of [-1, 1]) b(0.12, 0.06, 0.08, gold, s2 * 0.26, 1.54, 0.29);
  // Recon head with glowing sniper visor, cheek guards & tall rangefinder fin
  b(0.32, 0.28, 0.36, em, 0, 2.13, 0);
  b(0.34, 0.1, 0.24, white, 0, 2.26, -0.02);                            // crest cowl
  b(0.28, 0.075, 0.05, cyanMat, 0, 2.14, 0.19);                         // glowing optic visor
  c(0.05, 0.05, 0.08, gold, -0.18, 2.15, 0.06, g, 8).rotation.z = Math.PI / 2;   // side rangefinder pod
  const ant = b(0.025, 0.48, 0.03, gold, 0.15, 2.42, -0.04); ant.rotation.z = -0.18;
  // Dorsal Corona Beam Ring array: outer + inner glowing rings + 4 emitter nodes + twin swept stabilizer fins
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.038, 10, 32), glowMat);
  halo.position.set(0, 2.02, -0.38); g.add(halo);
  const haloIn = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 8, 28), cyanMat);
  haloIn.position.set(0, 2.02, -0.38); g.add(haloIn);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    b(0.08, 0.08, 0.1, gold, Math.cos(a) * 0.54, 2.02 + Math.sin(a) * 0.54, -0.38);
  }
  for (const s2 of [-1, 1]) {
    const w = b(0.1, 0.86, 0.36, dark, s2 * 0.5, 1.98, -0.32); w.rotation.z = s2 * 0.44;
    b(0.045, 0.68, 0.37, em, s2 * 0.55, 1.98, -0.32).rotation.z = s2 * 0.44;
    b(0.03, 0.52, 0.06, glowMat, s2 * 0.58, 2.02, -0.16).rotation.z = s2 * 0.44;
  }
  // Arms: Right arm carries an oversized emerald-coil rail sniper rifle; Left arm has a precision stabilizer buckler
  const arm = (x, right) => {
    const p = new THREE.Group();
    b(0.38, 0.3, 0.4, em, 0, 0.02, 0, p);                               // layered shoulder pauldron
    b(0.4, 0.08, 0.42, white, 0, 0.15, 0, p);
    b(0.22, 0.7, 0.24, dark, 0, -0.44, 0, p);
    b(0.12, 0.06, 0.26, gold, 0, -0.22, 0, p);
    if (right) {
      // Long-barrel Hyperion Rail Sniper Rifle with accelerator coils & optic scope
      b(0.12, 0.16, 1.85, gun, 0, -0.72, 0.68, p);
      b(0.05, 0.045, 1.55, glowMat, 0, -0.65, 0.82, p);                 // glowing upper rail
      b(0.05, 0.035, 1.35, cyanMat, 0, -0.79, 0.86, p);                 // glowing lower rail
      for (const z of [0.55, 0.95, 1.32]) b(0.15, 0.19, 0.06, gold, 0, -0.72, z, p);   // coil rings
      const sc = c(0.045, 0.045, 0.42, dark, 0, -0.56, 0.38, p, 10); sc.rotation.x = Math.PI / 2;
      c(0.035, 0.035, 0.04, cyanMat, 0, -0.56, 0.6, p, 10).rotation.x = Math.PI / 2;   // scope lens
    } else {
      // Left stabilizer forearm with mini corona projector
      b(0.16, 0.14, 0.52, em, 0, -0.72, 0.14, p);
      b(0.18, 0.08, 0.34, white, 0, -0.66, 0.16, p);
      b(0.06, 0.06, 0.28, cyanMat, 0, -0.72, 0.34, p);
    }
    p.position.set(x, 1.92, 0); g.add(p); return p;
  };
  const A = arm(-0.6, false), B = arm(0.6, true);
  g.userData.limbs = { L, R, A, B };
  return g;
}

function hyperionAttachments() {
  const g = new THREE.Group();
  const dark = std({ color: '#1f2833', metalness: 0.6, roughness: 0.34 }), em = std({ color: '#26b872', metalness: 0.45, roughness: 0.32 }), gold = std({ color: '#f2c244', metalness: 0.72, roughness: 0.25 }), glowMat = new THREE.MeshBasicMaterial({ color: '#6effb0' }), cyanMat = new THREE.MeshBasicMaterial({ color: '#7df4ff' });
  const b = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  // Dorsal Corona Halo Ring + twin swept sniper stabilizer wings
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.042, 10, 36), glowMat);
  halo.position.set(0, 2.08, -0.46); g.add(halo);
  const haloIn = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.02, 8, 30), cyanMat);
  haloIn.position.set(0, 2.08, -0.46); g.add(haloIn);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b(0.09, 0.09, 0.12, gold, Math.cos(a) * 0.62, 2.08 + Math.sin(a) * 0.62, -0.46); }
  for (const s2 of [-1, 1]) {
    const w = b(0.1, 1.05, 0.4, dark, s2 * 0.62, 2.0, -0.38); w.rotation.z = s2 * 0.48;
    b(0.05, 0.85, 0.41, em, s2 * 0.67, 2.0, -0.38).rotation.z = s2 * 0.48;
    b(0.035, 0.65, 0.07, glowMat, s2 * 0.71, 2.05, -0.2).rotation.z = s2 * 0.48;
  }
  // Long-barrel Hyperion Rail Sniper Rifle mounted on the right arm
  b(0.13, 0.17, 2.05, dark, 0.68, 1.24, 0.68);
  b(0.055, 0.045, 1.72, glowMat, 0.68, 1.32, 0.82);
  b(0.05, 0.035, 1.5, cyanMat, 0.68, 1.16, 0.86);
  for (const z of [0.55, 0.98, 1.4]) b(0.16, 0.2, 0.065, gold, 0.68, 1.24, z);
  const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.46, 10), dark); sc.rotation.x = Math.PI / 2; sc.position.set(0.68, 1.4, 0.36); g.add(sc);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 10), cyanMat); lens.rotation.x = Math.PI / 2; lens.position.set(0.68, 1.4, 0.6); g.add(lens);
  return g;
}

// PBR 3D outfit accessories attached directly to sato_<outfit>.glb's rigged bones — matched 1:1 to sato_<outfit>.webp portraits.
function attachOutfitAccessories(r, outfit) {
  if (!outfit || !r || !r.userData) return;
  const H = r.userData.height || 1, limbs = r.userData.limbs, hd = limbs && limbs.head;
  const pbr = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2, ...o });
  const add = (geo, mat, x, y, z, parent = r) => {
    const m = new THREE.Mesh(geo, mat); m.castShadow = true;
    m.position.set(x * H, (parent === hd ? y - 0.55 : y) * H, z * H);
    parent.add(m); return m;
  };
  if (outfit === 'starlight') {
    // Matches sato_starlight.webp: shimmering royal-cobalt vanguard suit, large glossy silver shoulder pauldrons with cyan rivets, silver chest star, silver forearm bracers
    r.traverse((q) => { if (q.isMesh && q.material && 'metalness' in q.material) { q.material = q.material.clone(); q.material.metalness = 0.26; q.material.roughness = 0.36; } });
    const silver = pbr('#d6e0ee', { metalness: 0.65, roughness: 0.22 });
    const cyan = new THREE.MeshBasicMaterial({ color: '#52f6ff' });
    for (const f of [-1, 1]) {
      const sh = add(new THREE.SphereGeometry(0.068 * H, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), silver, f * 0.148, 0.466, 0.0);
      sh.rotation.z = -f * 0.45;
      add(new THREE.SphereGeometry(0.013 * H, 8, 6), cyan, f * 0.175, 0.468, 0.042);
    }
    add(new THREE.OctahedronGeometry(0.028 * H, 0), silver, 0, 0.422, 0.088);   // silver chest star emblem
    if (limbs && limbs.A && limbs.B) {
      for (const [armB, f] of [[limbs.A, -1], [limbs.B, 1]]) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * H, 0.038 * H, 0.068 * H, 12), silver);
        br.castShadow = true; br.position.set(f * 0.072 * H, -0.105 * H, 0); br.rotation.z = f * 0.5; armB.add(br);
      }
    }
  } else if (outfit === 'military') {
    // Matches sato_military.webp: royal-navy uniform, teal collar, wide gold braided officer epaulettes
    const gold = pbr('#eac24c', { metalness: 0.58, roughness: 0.28, emissive: 0x3b2a04, emissiveIntensity: 0.22 });
    for (const f of [-1, 1]) {
      const ep = add(new THREE.BoxGeometry(0.076 * H, 0.02 * H, 0.064 * H), gold, f * 0.138, 0.482, 0.0);
      ep.rotation.z = -f * 0.22;
    }
  } else if (outfit === 'festival') {
    // Matches sato_festival.webp: crimson-rose starlight silk kimono dress, gold waves & hem, pale gold obi-age, wide deep teal obi + terracotta cord + teal/gold bow, draped crimson bell sleeves, delicate gold hairpin
    const crimsonSilk = pbr('#c83c4c', { roughness: 0.42, metalness: 0.12 });
    const crimsonFold = pbr('#b43040', { roughness: 0.45 });
    const gold = pbr('#f0c654', { metalness: 0.52, roughness: 0.28, emissive: 0x3a2806, emissiveIntensity: 0.22 });
    const obiAge = pbr('#efd282', { roughness: 0.52 });
    const tealObi = pbr('#1b4e5a', { roughness: 0.5 });
    const cordMat = pbr('#a85c3e', { roughness: 0.55 });
    const skirt = add(new THREE.CylinderGeometry(0.132 * H, 0.168 * H, 0.255 * H, 24), crimsonSilk, 0, 0.215, 0.01);
    skirt.scale.set(1.06, 1, 0.78);
    const hem = add(new THREE.CylinderGeometry(0.170 * H, 0.175 * H, 0.032 * H, 24), gold, 0, 0.10, 0.01);
    hem.scale.set(1.06, 1, 0.78);
    const panel = add(new THREE.BoxGeometry(0.024 * H, 0.245 * H, 0.016 * H), crimsonFold, 0.028, 0.215, 0.128); panel.rotation.z = -0.08;
    // Pale gold obi-age peeking above wide deep teal obi + terracotta obijime cord + teal/gold taiko bow on back
    const age = add(new THREE.CylinderGeometry(0.138 * H, 0.139 * H, 0.024 * H, 22), obiAge, 0, 0.372, 0.01);
    age.scale.set(1.04, 1, 0.78);
    const obiWrap = add(new THREE.CylinderGeometry(0.140 * H, 0.142 * H, 0.082 * H, 22), tealObi, 0, 0.328, 0.01);
    obiWrap.scale.set(1.04, 1, 0.78);
    const cord = add(new THREE.CylinderGeometry(0.146 * H, 0.146 * H, 0.016 * H, 22), cordMat, 0, 0.328, 0.01);
    cord.scale.set(1.04, 1, 0.78);
    add(new THREE.BoxGeometry(0.155 * H, 0.102 * H, 0.054 * H), tealObi, 0, 0.328, -0.106);   // deep teal taiko obi bow
    add(new THREE.BoxGeometry(0.048 * H, 0.108 * H, 0.06 * H), gold, 0, 0.328, -0.112);       // gold sash knot
    // Draped crimson kimono bell sleeves with gold cuffs
    if (limbs && limbs.A && limbs.B) {
      for (const [armB, f] of [[limbs.A, -1], [limbs.B, 1]]) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.095 * H, 0.145 * H, 0.085 * H), crimsonSilk);
        sl.castShadow = true; sl.position.set(f * 0.065 * H, -0.095 * H, 0); sl.rotation.z = f * 0.18; armB.add(sl);
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.098 * H, 0.022 * H, 0.088 * H), gold);
        cuff.position.set(f * 0.075 * H, -0.162 * H, 0); cuff.rotation.z = f * 0.18; armB.add(cuff);
      }
    }
    // Delicate gold hairpin on the right side of her bob hair (as in sato_festival.webp)
    if (hd) {
      add(new THREE.BoxGeometry(0.058 * H, 0.012 * H, 0.012 * H), gold, -0.195, 0.675, 0.095, hd).rotation.z = 0.25;
      add(new THREE.SphereGeometry(0.016 * H, 8, 6), gold, -0.212, 0.682, 0.102, hd);
    }
  } else if (outfit === 'explorer') {
    // Matches sato_explorer.webp: olive-sage open-front field coat tail, brown leather cargo pockets & reinforced cuffs, silver-rimmed teal aviator goggles on forehead
    const coat = pbr('#738252', { roughness: 0.68 }), leather = pbr('#7a462b', { roughness: 0.56 });
    const brass = pbr('#e6b648', { metalness: 0.58, roughness: 0.28 }), silver = pbr('#98aeb8', { metalness: 0.62, roughness: 0.28 });
    const lens = pbr('#6ca4ae', { metalness: 0.3, roughness: 0.15, emissive: 0x163840, emissiveIntensity: 0.35 });
    const coatTail = add(new THREE.CylinderGeometry(0.134 * H, 0.162 * H, 0.175 * H, 20, 1, true, Math.PI * 0.22, Math.PI * 1.56), coat, 0, 0.255, 0.005);
    coatTail.material.side = THREE.DoubleSide; coatTail.scale.set(1.05, 1, 0.8);
    for (const f of [-1, 1]) {
      add(new THREE.BoxGeometry(0.054 * H, 0.066 * H, 0.03 * H), leather, f * 0.094, 0.275, 0.096);
      add(new THREE.BoxGeometry(0.02 * H, 0.014 * H, 0.01 * H), brass, f * 0.094, 0.295, 0.114);
    }
    if (limbs && limbs.A && limbs.B) {
      for (const [armB, f] of [[limbs.A, -1], [limbs.B, 1]]) {
        const rc = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * H, 0.044 * H, 0.032 * H, 12), leather);
        rc.position.set(f * 0.075 * H, -0.115 * H, 0); rc.rotation.z = f * 0.5; armB.add(rc);
      }
    }
    // Silver-rimmed teal-lens aviator goggles on a warm brown leather strap over her forehead
    if (hd) {
      const strap = add(new THREE.TorusGeometry(0.205 * H, 0.018 * H, 8, 28), leather, 0, 0.775, 0.0, hd);
      strap.rotation.x = Math.PI / 2 - 0.18;
      for (const f of [-1, 1]) {
        const rim = add(new THREE.CylinderGeometry(0.048 * H, 0.048 * H, 0.028 * H, 16), silver, f * 0.064, 0.785, 0.175, hd);
        rim.rotation.x = Math.PI / 2 - 0.24; rim.rotation.z = -f * 0.14;
        const gl = add(new THREE.CylinderGeometry(0.036 * H, 0.036 * H, 0.031 * H, 16), lens, f * 0.064, 0.785, 0.177, hd);
        gl.rotation.x = Math.PI / 2 - 0.24; gl.rotation.z = -f * 0.14;
      }
    }
  } else if (outfit === 'rain') {
    r.traverse((q) => { if (q.isMesh && q.material && 'roughness' in q.material) { q.material = q.material.clone(); q.material.roughness = 0.25; } });
  } else if (outfit === 'rell_military') {
    // Matches RELL_OUTFITS.military: ivory-white ceremonial tunic, braided gold epaulettes & gold aiguillette chest cord
    const gold = pbr('#eac24c', { metalness: 0.62, roughness: 0.26, emissive: 0x3b2a04, emissiveIntensity: 0.25 });
    for (const f of [-1, 1]) add(new THREE.BoxGeometry(0.074 * H, 0.022 * H, 0.062 * H), gold, f * 0.132, 0.555, 0.0).rotation.z = -f * 0.18;
    const cord = add(new THREE.TorusGeometry(0.055 * H, 0.008 * H, 6, 16, Math.PI * 1.1), gold, 0.065, 0.50, 0.072);
    cord.rotation.z = -0.6;
  } else if (outfit === 'rell_festival') {
    // Matches RELL_OUTFITS.festival: indigo-navy silk yukata with layered open-front haori coat, crimson/gold kaku-obi & knot, gold crest, draped sleeves
    const haori = pbr('#1c244d', { roughness: 0.44, metalness: 0.12 });
    const obi = pbr('#b82a42', { roughness: 0.48 }), gold = pbr('#f2c850', { metalness: 0.55, roughness: 0.28, emissive: 0x3a2a06, emissiveIntensity: 0.22 });
    const coat = add(new THREE.CylinderGeometry(0.130 * H, 0.152 * H, 0.195 * H, 20, 1, true, Math.PI * 0.2, Math.PI * 1.6), haori, 0, 0.34, 0.0);
    coat.material.side = THREE.DoubleSide; coat.scale.set(1.04, 1, 0.8);
    // Gold kamon crest medallion on haori back
    add(new THREE.CylinderGeometry(0.026 * H, 0.026 * H, 0.01 * H, 14), gold, 0, 0.49, -0.088).rotation.x = Math.PI / 2;
    // Crimson & gold kaku-obi back knot
    add(new THREE.BoxGeometry(0.115 * H, 0.068 * H, 0.042 * H), obi, 0, 0.365, -0.098);
    add(new THREE.BoxGeometry(0.042 * H, 0.074 * H, 0.048 * H), gold, 0, 0.365, -0.104);
    if (limbs && limbs.A && limbs.B) {
      for (const [armB, f] of [[limbs.A, -1], [limbs.B, 1]]) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.092 * H, 0.142 * H, 0.082 * H), haori);
        sl.castShadow = true; sl.position.set(f * 0.068 * H, -0.095 * H, 0); sl.rotation.z = f * 0.18; armB.add(sl);
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.095 * H, 0.02 * H, 0.085 * H), gold);
        cuff.position.set(f * 0.078 * H, -0.16 * H, 0); cuff.rotation.z = f * 0.18; armB.add(cuff);
      }
    }
  } else if (outfit === 'rell_explorer') {
    // Matches RELL_OUTFITS.explorer: chestnut leather bomber jacket, plush cream shearling collar, hip satchel, amber-lens aviator goggles
    const shearling = pbr('#f0e7d4', { roughness: 0.92 }), leather = pbr('#5c341c', { roughness: 0.55 });
    const brass = pbr('#e6b648', { metalness: 0.58, roughness: 0.28 }), silver = pbr('#98aeb8', { metalness: 0.62, roughness: 0.28 });
    const lens = pbr('#e89a42', { metalness: 0.3, roughness: 0.15, emissive: 0x422408, emissiveIntensity: 0.32 });
    const collar = add(new THREE.TorusGeometry(0.092 * H, 0.028 * H, 10, 22), shearling, 0, 0.568, 0.01);
    collar.rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.068 * H, 0.082 * H, 0.044 * H), leather, -0.132, 0.34, 0.0);
    add(new THREE.BoxGeometry(0.024 * H, 0.014 * H, 0.01 * H), brass, -0.132, 0.358, 0.026);
    if (hd) {
      const strap = add(new THREE.TorusGeometry(0.195 * H, 0.016 * H, 8, 28), leather, 0, 0.855, 0.0, hd);
      strap.rotation.x = Math.PI / 2 - 0.15;
      for (const f of [-1, 1]) {
        const rim = add(new THREE.CylinderGeometry(0.044 * H, 0.044 * H, 0.026 * H, 16), silver, f * 0.058, 0.865, 0.168, hd);
        rim.rotation.x = Math.PI / 2 - 0.22;
        const gl = add(new THREE.CylinderGeometry(0.032 * H, 0.032 * H, 0.029 * H, 16), lens, f * 0.058, 0.865, 0.170, hd);
        gl.rotation.x = Math.PI / 2 - 0.22;
      }
    }
  } else if (outfit === 'rell_starlight') {
    // Matches RELL_OUTFITS.starlight: charcoal & cobalt star-metal flight armor, crimson Lobster Kai rivets, silver pauldrons & bracers
    r.traverse((q) => { if (q.isMesh && q.material && 'metalness' in q.material) { q.material = q.material.clone(); q.material.metalness = 0.28; q.material.roughness = 0.34; } });
    const silver = pbr('#cfd8e8', { metalness: 0.65, roughness: 0.22 }), redGlow = new THREE.MeshBasicMaterial({ color: '#ff5a44' });
    for (const f of [-1, 1]) {
      const sh = add(new THREE.SphereGeometry(0.064 * H, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), silver, f * 0.138, 0.545, 0.0);
      sh.rotation.z = -f * 0.42;
      add(new THREE.SphereGeometry(0.013 * H, 8, 6), redGlow, f * 0.162, 0.545, 0.038);
    }
    add(new THREE.OctahedronGeometry(0.028 * H, 0), silver, 0, 0.49, 0.082);
    if (limbs && limbs.A && limbs.B) {
      for (const [armB, f] of [[limbs.A, -1], [limbs.B, 1]]) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * H, 0.036 * H, 0.066 * H, 12), silver);
        br.castShadow = true; br.position.set(f * 0.072 * H, -0.105 * H, 0); br.rotation.z = f * 0.5; armB.add(br);
      }
    }
  }
}

export class Actor {
  constructor(world, id, look = {}, o = {}) {
    this.id = id; this.x = 0; this.y = 0; this.dir = 0; this.moving = false; this.phase = Math.random() * 6; this.tall = o.tall || 1.5;
    this.group = new THREE.Group(); world.dyn.add(this.group); this.world = world;
    const isMech = !!(o.pallas || o.hyperion || o.hyperionKai);
    this.group.add(world.blob(isMech ? 0.8 : 0.3));
    const key = o.pallas || o.hyperion ? 'sprites/pallas' : 'people/' + (o.modelId || id);
    this.views = o.hyperionKai ? {} : { front: art.pic(key + '_front'), back: art.pic(key + '_back'), side: art.pic(key + '_side') };
    this.sheets = isMech ? {} : { front: art.sheet(key + '_walk_front'), back: art.sheet(key + '_walk_back'), side: art.sheet(key + '_walk_side') };
    this.idle = isMech ? null : art.sheet(key + '_idle_front');
    this.acts = {}; if (!isMech) for (const a of ['hoe', 'water', 'fish']) this.acts[a] = art.sheet(`${key}_${a}`);
    this.act = null; this.actT = 0;
    const mname = o.modelId || (o.hyperionKai ? null : o.pallas || o.hyperion ? 'pallas' : o.suit || o.noModel ? null : id);
    if (mname && art.hasModel(mname)) {
      this.mode = 'model'; this.body = new THREE.Group(); this.inner = new THREE.Group(); this.body.add(this.inner); this.group.add(this.body);
      art.model(mname).then((m) => {
        if (!m) return; const s = art.modelInfo(mname).size || [1, 1, 1];
        if (!isMech) {
          if (o.tint) { const tc = new THREE.Color(o.tint); m.traverse((q) => { if (!q.isMesh || !q.material) return; const fn = (mt) => { const c = mt.clone(); if (c.color) c.color.multiply(tc); return c; }; q.material = Array.isArray(q.material) ? q.material.map(fn) : fn(q.material); }); }
          const r = rigFigurine(m); r.scale.setScalar(this.tall / r.userData.height); this.body.userData.limbs = r.userData.limbs; this.inner.add(r); this.rigged = true; this.rigH = r.userData.height; this.applyTool();
          if (o.outfit) attachOutfitAccessories(r, o.outfit);
          if (o.outfitTint) this.setOutfit(o.outfitTint);
        } else {
          m.scale.setScalar(this.tall / (s[1] || 1));
          if (o.hyperion) {
            const emTint = new THREE.Color(0x46e094), emGlow = new THREE.Color(0x0b3a22);
            m.traverse((q) => { if (!q.isMesh || !q.material) return; const fn = (mt) => { const c = mt.clone(); if (c.color) c.color.multiply(emTint); if (c.emissive) { c.emissive.copy(emGlow); c.emissiveIntensity = 0.45; } if ('metalness' in c) c.metalness = Math.max(c.metalness || 0, 0.48); if ('roughness' in c) c.roughness = Math.min(c.roughness ?? 0.6, 0.36); return c; }; q.material = Array.isArray(q.material) ? q.material.map(fn) : fn(q.material); });
            const kit = hyperionAttachments(); kit.scale.setScalar(this.tall / 2.4); this.inner.add(kit);
          }
          this.inner.add(m);
        }
      });
    } else if (isMech && !o.hyperionKai && this.views.front && !o.suit) {
      this.mode = 'pic'; this.mat = world.spriteMat(this.views.front.tex);
      this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); this.plane.geometry.translate(0, 0.5, 0);
      this.body = new THREE.Group(); this.body.add(this.plane); this.group.add(this.body); world.facers.push(this.body);
    } else {
      this.mode = 'figure';
      this.body = o.hyperionKai ? buildHyperionKaiRobot(world && world.renderer) : (o.hyperion ? hyperionRobot() : (o.pallas ? robot() : figure(look, this.tall)));
      if (isMech) this.body.scale.setScalar(this.tall / 2.4);
      this.group.add(this.body);
    }
    this.frame = 0;
  }
  dispose() { this.world.dyn.remove(this.group); this.group.traverse((o) => { const g = o.geometry; if (g && !g.userData.keep && g.dispose) g.dispose(); }); const k = this.world.facers.indexOf(this.body); if (k >= 0) this.world.facers.splice(k, 1); }
  // Play an action loop (hoe, water, fish) for `secs`, if there is art for it.
  play(action, secs = 0.9) { if (this.acts && this.acts[action]) { this.act = action; this.actT = secs; } }
  // Show the held tool (or nothing) in her hand.
  setTool(id) {
    if (this.toolId === id) return; this.toolId = id; this.wantTool = id; this.applyTool();
  }
  applyTool() {
    const l = this.body && this.body.userData.limbs; if (!l || !l.B) return;
    if (this.tool) { this.tool.parent && this.tool.parent.remove(this.tool); this.tool = null; }
    const t = this.wantTool && toolMesh(this.wantTool); if (!t) return;
    if (this.rigged) { const H = this.rigH || 1; t.scale.setScalar(H / this.tall * 1.1); t.position.set(0.2 * H, -0.17 * H, 0.03 * H); t.rotation.z = 0.5; }
    else { t.scale.setScalar(1.52 / this.tall); t.position.set(0, -0.31, 0.03); t.rotation.z = -0.22; }
    l.B.add(t); this.tool = t;
  }
  // Live outfit avatar swap: tints both rigged 3D figurines and procedural figures (reversible back to everyday)
  setOutfit(tintHex) {
    if (!this.body) return;
    const tc = tintHex ? new THREE.Color(tintHex) : null;
    this.body.traverse((q) => {
      if (!q.isMesh || !q.material) return;
      const apply = (mt) => {
        if (!mt || !mt.color) return;
        if (!mt.userData._origColor) mt.userData._origColor = mt.color.clone();
        if (tc) mt.color.copy(mt.userData._origColor).lerp(tc, 0.52);
        else mt.color.copy(mt.userData._origColor);
      };
      if (Array.isArray(q.material)) q.material.forEach(apply);
      else apply(q.material);
    });
  }
  // Step on or off the hover-board: a teal-lit deck under her feet (owner 2026-12-21).
  setBoard(on) {
    this.board = !!on;
    if (on && !this.boardMesh) {
      const g = new THREE.Group(), deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 1.0), new THREE.MeshStandardMaterial({ color: 0x2b3440, metalness: 0.5, roughness: 0.4 }));
      const glow = new THREE.MeshBasicMaterial({ color: 0x5ff0e0 }), pad = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.8), glow); pad.position.y = -0.035;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.7), new THREE.MeshStandardMaterial({ color: 0xd9a520, roughness: 0.8 })); grip.position.y = 0.03;
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 14), deck.material); nose.position.z = 0.5; const tail = nose.clone(); tail.position.z = -0.5;
      const lamp = new THREE.PointLight(0x5ff0e0, 0.9, 3); lamp.position.y = -0.1;
      g.add(deck, pad, grip, nose, tail, lamp); this.boardMesh = g; this.group.add(g);
    }
    if (this.boardMesh) this.boardMesh.visible = this.board;
    if (!this.board && this.body) { this.body.position.y = 0; if (this.inner) this.inner.rotation.z = 0; }
  }
  face(x, y) { const dx = x - this.x, dy = y - this.y; this.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0); }
  update(dt, world) {
    this.group.position.set(this.x, 0, this.y);
    this.phase += dt * (this.moving ? (this.running ? 15 : 9) : 1.6);   // running: a quicker, longer stride (2026-11-22)
    const [dx, dz] = DIRV[this.dir], fa = Math.atan2(dx, dz);
    if (this.mode === 'figure' || this.mode === 'model') {
      if (this.group.children[0]) this.group.children[0].visible = !this.sleeping;
      if (this.sleeping) {
        this.body.rotation.y = 0; this.body.rotation.x = -Math.PI / 2;
        this.body.position.set(0, 0.54 + Math.sin(this.world.t * 1.6) * 0.01, 0);
        if (this.inner) { this.inner.rotation.set(0, 0, 0); this.inner.position.y = 0; this.inner.scale.set(1, 1, 1); }
        const l = this.body.userData.limbs;
        if (l) { l.L.rotation.x = 0; l.R.rotation.x = 0; l.A.rotation.x = 0; l.B.rotation.x = 0; if (l.head) { l.head.rotation.x = 0; l.head.rotation.z = 0; } }
        if (this.body.userData.blink) this.body.userData.blink(true);
        return;
      }
      if (this.inner) this.body.rotation.x = 0;
      let d = fa - this.body.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.body.rotation.y += d * Math.min(1, dt * 14);
      if (this.spin > 0) { this.spin -= dt; this.body.rotation.y = fa + (1 - Math.max(0, this.spin) / 0.32) * Math.PI * 2; }   // a spin attack (2026-11-23)
      const l = this.body.userData.limbs, s = this.moving ? Math.sin(this.phase) * (this.running ? 1.05 : 0.7) : 0;
      if (l) { l.L.rotation.x = s; l.R.rotation.x = -s; l.A.rotation.x = -s * 0.8; l.B.rotation.x = s * 0.8 - (this.swing || 0) * 2.2; if (l.head) { l.head.rotation.z = this.moving ? Math.sin(this.phase) * 0.05 : Math.sin(this.phase * 0.6) * 0.025; l.head.rotation.x = this.swing ? this.swing * 0.25 : 0; } }
      if (this.body.userData.blink) this.body.userData.blink((this.phase * 0.37) % 4.2 > 4.05 || (this.world.t * 0.9 + this.tall * 7) % 3.7 > 3.58);
      this.body.position.y = this.moving ? Math.abs(Math.sin(this.phase)) * (this.running ? 0.09 : 0.05) : Math.sin(this.phase * 0.6) * 0.008;
      if (this.kick) { this.kick = Math.max(0, this.kick - dt * 6); this.body.position.x = -dx * this.kick * 0.14; this.body.position.z = -dz * this.kick * 0.14; } else if (this.body.position.x || this.body.position.z) this.body.position.x = this.body.position.z = 0;   // recoil from a shot
      this.lean = (this.lean || 0) + (((this.moving && this.running) ? 0.22 : 0) - (this.lean || 0)) * Math.min(1, dt * 10);   // a runner leans into it
      if (this.inner) this.inner.rotation.x = this.lean; else if (l) this.body.rotation.x = this.lean;
      if (this.inner && !this.rigged) {                  // a model with no joints moves like a little toy: hop, waddle, lean
        const k = this.moving ? 1 : 0, w = Math.sin(this.phase);
        this.inner.position.y = k * Math.abs(w) * 0.07; this.inner.rotation.z = k * w * 0.075; this.inner.rotation.x = k * 0.07 + (this.swing || 0) * 0.3 + (this.lean || 0);
        const sq = 1 + (k ? Math.cos(this.phase * 2) * 0.03 : Math.sin(this.phase) * 0.012); this.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      }
      if (this.board && this.boardMesh) {                // riding: feet still, knees soft, the whole figure floating and leaning
        const bob = Math.sin(this.world.t * 3.2) * 0.03, b = this.boardMesh;
        b.rotation.y = this.body.rotation.y; b.position.y = 0.2 + bob; b.rotation.z = this.moving ? Math.sin(this.world.t * 2.1) * 0.04 : 0;
        this.body.position.y = 0.23 + bob;
        if (l) { l.L.rotation.x = 0.12; l.R.rotation.x = -0.12; l.A.rotation.x = this.moving ? 0.5 : 0.15; l.B.rotation.x = this.moving ? -0.5 : -0.15 - (this.swing || 0) * 2.2; }
        const lean = this.moving ? 0.16 : 0; this.lean += (lean - this.lean) * Math.min(1, dt * 6); if (this.inner) { this.inner.rotation.x = this.lean; this.inner.position.y = 0; this.inner.rotation.z = 0; this.inner.scale.set(1, 1, 1); } else if (l) this.body.rotation.x = this.lean;
      }
      if (this.swing) this.swing = Math.max(0, this.swing - dt * 5);
      if (this.body && this.body.userData && this.body.userData.onUpdate) this.body.userData.onUpdate(dt, (world && world.t) || 0, this);
      return;
    }
    const rel = fa - world.yaw, c = Math.cos(rel), s = Math.sin(rel);
    let view = c > 0.5 ? 'front' : c < -0.5 ? 'back' : 'side', flip = view === 'side' && s > 0;
    if (!this.views[view]) { view = 'front'; flip = false; }
    if (this.act && (this.moving || (this.actT -= dt) <= 0)) this.act = null;
    const acting = this.act && this.acts[this.act];
    if (acting) { view = 'front'; flip = false; }
    const sh = acting || (this.moving ? this.sheets[view] : (view === 'front' && this.idle));
    let p = this.views[view], w, h = this.tall;
    if (sh) {
      if (sh !== this.lastSheet) { this.frame = 0; this.lastSheet = sh; }
      this.frame = (this.frame + dt * sh.fps) % sh.frames; const f = Math.floor(this.frame);
      sh.tex.offset.set((f % sh.cols) / sh.cols, 1 - (Math.floor(f / sh.cols) + 1) / sh.rows);
      if (this.mat.map !== sh.tex) { this.mat.map = sh.tex; this.mat.needsUpdate = true; }
      w = h * (sh.fw / sh.fh);
    } else {
      if (this.mat.map !== p.tex) { this.mat.map = p.tex; this.mat.needsUpdate = true; }
      w = h * (p.w / p.h);
    }
    this.plane.scale.set(flip ? -w : w, h, 1);
    this.plane.position.y = this.moving && !sh ? Math.abs(Math.sin(this.phase)) * 0.06 : 0;
    this.plane.rotation.z = this.moving && !sh ? Math.sin(this.phase) * 0.035 : (this.swing ? Math.sin(this.swing * 3) * 0.12 : 0);
    if (this.swing) this.swing = Math.max(0, this.swing - dt * 5);
  }
}
