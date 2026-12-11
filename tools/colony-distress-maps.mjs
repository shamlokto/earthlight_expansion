// The distress calls' hand-made battle maps (docs/COLONY-V16.md): three kinds (defend, rescue, escort), two or
// three maps each, written as region paints and hand-placed units, then emitted as mission JSON
// (js/expansion/mission.js format) under missions/colony/distress-*.json. Also prints each map as ASCII.
//   node tools/colony-distress-maps.mjs [--ascii]
// The colony fills in at launch (js/colony/battle.js distressMission): Eden's squadron on `home` ([x, y, ships?]
// nearest-first, the General's machine on `generalAt` if he flies), the people's names (`people` slots: the
// units marked vip, in order) and the enemy levels (+ the sector's ring − 1; Easy −2).
// Modest maps (3 x 2 screens, 44 x 20 playable), 10 to 30 raiders, 10 to 18 turns: a 15-20 minute battle.
import { writeFileSync, mkdirSync } from 'node:fs';

const PAIRS = [
  [0, 0], [1, 0], [2, 0], [3, 0],            // 0-3 void and star fields
  [64, 13],                                  // 4 fortress deck
  [104, 19], [123, 19], [122, 19],           // 5-7 turret railway (unused here; kept so the ids match the Reckoning's maps)
  [227, 30],                                 // 8 turret railway on a hull
  [6, 3], [5, 2], [16, 4], [17, 5],          // 9 asteroid, 10 meteoroids, 11 plasma, 12 gravity flux
  [221, 66],                                 // 13 hull (no ships, craft and mecha only)
  [211, 52],                                 // 14 fortress wall (impassable)
  [34, 12],                                  // 15 bedrock
  [19, 11], [20, 11], [21, 11], [22, 11], [23, 11], [24, 11], [25, 11], [26, 11], [27, 11], [28, 11], [29, 11], [30, 11],   // 16-27 the atmosphere band
];
const CH = { '.': 0, D: 4, A: 9, M: 10, P: 11, G: 12, H: 13, W: 14, B: 15, '~': 16 };
const CHAR = new Map(Object.entries(CH).map(([k, v]) => [v, k]));
const EARTH_BAND = [[16, 17], [18, 19], [20, 21], [22, 23], [24, 25], [26, 27], [27, 27]];
const SHIP_OK = new Set([0, 1, 2, 3, 4]);   // void and deck: ships may stand

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const cube = (x, y) => { const q = x, r = y - ((x - (x & 1)) >> 1); return [q, r, -q - r]; };
const dist = (a, b) => { const [q1, r1, s1] = cube(a.x, a.y), [q2, r2, s2] = cube(b.x, b.y); return Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(s1 - s2)); };

class Canvas {
  constructor(sw, sh, seed) {
    this.sw = sw; this.sh = sh; this.cols = sw * 15; this.rows = sh * 10;
    const rnd = rng32(seed);
    this.g = Array.from({ length: this.rows + 2 }, () => Array.from({ length: this.cols + 2 }, () => { const r = rnd(); return r < 0.06 ? 1 : r < 0.12 ? 2 : r < 0.15 ? 3 : 0; }));
    this.used = new Set();
  }
  ok(x, y) { return x >= 1 && x <= this.cols - 1 && y >= 1 && y <= this.rows; }
  set(x, y, c) { if (this.ok(x, y)) this.g[y][x] = typeof c === 'number' ? c : CH[c]; }
  get(x, y) { return this.g[y][x]; }
  rect(x0, y0, x1, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c); }
  blob(cx, cy, r, c) { for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r; x <= cx + r; x++) if (this.ok(x, y) && dist({ x, y }, { x: cx, y: cy }) <= r) this.set(x, y, c); }
  earth() {   // the atmosphere band along the south edge: unenterable
    const top = this.rows + 2 - EARTH_BAND.length;
    EARTH_BAND.forEach((p, i) => { for (let x = 0; x <= this.cols + 1; x++) this.g[top + i][x] = p[x & 1]; });
    this.bandTop = top;
  }
  open(x, y) { return this.ok(x, y) && this.get(x, y) <= 4 && !(this.bandTop && y >= this.bandTop); }
  // n open hexes (void, or deck with `deck`) passing `test`, a hex apart unless `tight`, nearest `centre` first; marked used
  pick(test, centre, n, { deck = false, tight = false } = {}) {
    const c = [];
    for (let y = 1; y <= this.rows; y++) for (let x = 1; x <= this.cols - 1; x++) {
      const v = this.ok(x, y) ? this.get(x, y) : -1;
      if (!test(x, y) || !(v <= 3 || (deck && v === 4)) || (this.bandTop && y >= this.bandTop) || this.used.has(`${x},${y}`)) continue;
      if (!tight && (x + y) % 2) continue;
      c.push({ x, y });
    }
    c.sort((a, b) => dist(a, centre) - dist(b, centre) || a.y - b.y || a.x - b.x);
    const out = c.slice(0, n);
    if (out.length < n) throw new Error(`only ${out.length} of ${n} hexes near ${centre.x},${centre.y}`);
    for (const h of out) this.used.add(`${h.x},${h.y}`);
    return out;
  }
  take(x, y) { this.used.add(`${x},${y}`); return { x, y }; }
  // Eden's start hexes: open hexes in `area` (deck included), nearest `from` first; [x, y, shipsMayStand]
  home(area, from) {
    const out = [];
    for (let y = 1; y <= this.rows; y++) for (let x = 1; x <= this.cols - 1; x++) {
      if (!area(x, y) || !this.open(x, y) || this.used.has(`${x},${y}`)) continue;
      out.push([x, y, SHIP_OK.has(this.get(x, y)) ? 1 : 0]);
    }
    return out.sort((a, b) => dist({ x: a[0], y: a[1] }, from) - dist({ x: b[0], y: b[1] }, from) || a[1] - b[1] || a[0] - b[0]);
  }
  ascii(marks = []) {
    const at = new Map(marks.map((u) => [`${u.x},${u.y}`, u.mark]));
    const out = [];
    for (let y = 1; y <= this.rows; y++) {
      let s = '';
      for (let x = 1; x <= this.cols - 1; x++) { const v = this.g[y][x]; s += at.get(`${x},${y}`) || (v >= 16 ? '~' : v <= 3 ? '.' : CHAR.get(v) || '?'); }
      out.push(`${String(y).padStart(2)} ${s}`);
    }
    return out.join('\n');
  }
}
const grid = (cv) => cv.g.map((r) => [...r]);
const R = (type, level, extra = {}) => ({ type, level, ...extra });   // a raider
const at = (hexes, specs) => specs.map((sp, i) => ({ ...sp, x: hexes[i].x, y: hexes[i].y }));
// a person to save (army 0): civil, named by the colony at launch (`people` slot i)
const P = (type, x, y, extra = {}) => ({ type, army: 0, x, y, vip: true, civil: true, ...extra });

function finish(cv, def) {
  const { units, arrivals, home, generalAt, kind, marks = [] } = def;
  const mission = {
    version: 1, name: def.name, title: def.title, chapter: def.chapter, screensW: cv.sw, screensH: cv.sh,
    pairs: PAIRS.map((p) => [...p]), grid: grid(cv), units, arrivals,
    objective: def.objective, turnLimit: def.turnLimit, flee: true, noFlee: true, awaitArrivals: true, music: def.music ?? 0,
    goal: def.goal, kind, home, generalAt, people: units.filter((u) => u.vip).length,
    briefing: def.briefing.join('\n\n'), strategy: def.strategy,
  };
  const ascii = cv.ascii([
    ...units.map((u) => ({ x: u.x, y: u.y, mark: u.vip ? (u.trapped ? '!' : u.pinned ? 'T' : 'V') : u.army === 0 ? 'S' : u.hold ? 'g' : 'e' })),
    ...arrivals.flatMap((a, i) => a.units.map((u) => ({ x: u.x, y: u.y, mark: String(a.turn + 1).slice(-1) }))),
    ...home.slice(0, 16).map(([x, y]) => ({ x, y, mark: 'o' })), { x: generalAt[0], y: generalAt[1], mark: '@' }, ...marks,
  ]);
  return { mission, ascii };
}

// ====================================================================== DEFEND
// An outpost under raider attack: hold until the civilians' transports can launch. The station's relay (a CT-TYX6
// on Eden's side) must stand; the transports are on the deck and cannot move (trapped: still loading).
function defendHaven() {
  const cv = new Canvas(3, 2, 0xd1f1);
  cv.rect(5, 7, 13, 14, 'D'); cv.rect(4, 8, 4, 13, 'H'); cv.rect(5, 6, 13, 6, 'H'); cv.rect(5, 15, 13, 15, 'H');   // the outpost: a deck, hull round three sides, open to the east
  cv.blob(22, 4, 1, 'A'); cv.blob(25, 16, 2, 'A'); cv.blob(33, 9, 1, 'M'); cv.blob(18, 11, 1, 'P'); cv.blob(38, 17, 1, 'G'); cv.blob(30, 2, 1, 'M');
  for (const [x, y] of [[23, 4], [24, 16], [26, 15]]) cv.set(x, y, 0);   // gaps through the rocks
  const relay = cv.take(8, 10);
  const people = [cv.take(6, 8), cv.take(6, 12), cv.take(10, 13)];
  const units = [
    { type: 56, army: 0, x: relay.x, y: relay.y, name: 'Haven relay' },
    ...people.map((h) => P(41, h.x, h.y, { pinned: true })),   // transports loading: they launch when the hold ends
  ];
  const home = cv.home((x, y) => x >= 6 && x <= 20 && y >= 4 && y <= 17, { x: 15, y: 10 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const start = at(cv.pick((x) => x >= 41, { x: 44, y: 10 }, 7), [R(8, 1), R(9, 1), R(0, 1), R(3, 1), R(49, 1)]);
  const north = at(cv.pick((x, y) => y <= 2 && x >= 14, { x: 24, y: 1 }, 6), [R(12, 1), R(9, 1), R(1, 1), R(0, 1), R(15, 1)]);
  const south = at(cv.pick((x, y) => y >= 19 && x >= 14, { x: 24, y: 20 }, 6), [R(10, 1), R(8, 1), R(3, 1), R(2, 1), R(50, 1)]);
  const east = at(cv.pick((x) => x >= 41, { x: 44, y: 6 }, 6), [R(39, 2, { name: 'Hannibal · the raiders\' boss' }), R(12, 2), R(16, 2), R(1, 1), R(51, 1)]);
  return finish(cv, {
    name: 'HAVEN', title: 'Haven Outpost', chapter: 'Distress call · defend', kind: 'defend',
    units: [...units, ...start.map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 2, army: 1, wave: 'north', units: north }, { turn: 4, army: 1, wave: 'south', units: south }, { turn: 6, army: 1, wave: 'east', units: east }],
    objective: { kind: 'hold', turns: 10, keep: 2 },
    goal: 'Hold to the end of turn 10, while the transports load: the relay must stand and at least two of the three transports must live. Destroying every raider also wins.',
    home, generalAt: [14, 10],
    briefing: [
      'Haven is a little outpost: a relay, a deck and the people who keep them. Raiders are coming for its stores, and the people want out.',
      'Three transports are loading on the deck. They need ten turns to launch. Until then they cannot move, and they cannot fight.',
      'We are not here to take anything. Hold the deck, keep the relay standing, and let them go.',
    ],
    strategy: ['Raiders come from the east first, then round the north on turn 3, the south on turn 5, and their boss from the east on turn 7.', 'Keep a ring on the open east side of the deck: the hull covers the other three.'],
  });
}

// An Earth relief station above the atmosphere: the transports wait at its south dock; raiders come down from the north.
function defendRelief() {
  const cv = new Canvas(3, 2, 0x4e11ef);
  cv.earth();   // rows 15+: the atmosphere
  cv.rect(15, 9, 29, 13, 'H'); cv.rect(18, 10, 26, 13, 'D'); cv.rect(21, 8, 23, 9, 'D');   // the station: a hull, a deck with a mouth to the north
  cv.blob(7, 6, 1, 'A'); cv.blob(37, 5, 1, 'A'); cv.blob(22, 3, 1, 'P'); cv.blob(10, 11, 1, 'M'); cv.blob(34, 11, 1, 'M'); cv.blob(41, 9, 1, 'G');
  const relay = cv.take(22, 12);
  const people = [cv.take(19, 12), cv.take(25, 12), cv.take(20, 11)];
  const units = [
    { type: 56, army: 0, x: relay.x, y: relay.y, name: 'Relief station control' },
    P(41, people[0].x, people[0].y, { pinned: true }), P(41, people[1].x, people[1].y, { pinned: true }), P(42, people[2].x, people[2].y, { pinned: true }),
  ];
  const home = cv.home((x, y) => x >= 12 && x <= 32 && y >= 5 && y <= 13, { x: 22, y: 8 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const start = at(cv.pick((x, y) => y <= 2, { x: 22, y: 1 }, 8), [R(8, 1), R(9, 1), R(12, 1), R(0, 1), R(3, 1), R(49, 1)]);
  const west = at(cv.pick((x, y) => x <= 2 && y <= 13, { x: 1, y: 8 }, 6), [R(10, 1), R(8, 1), R(16, 1), R(2, 1), R(50, 1)]);
  const east = at(cv.pick((x, y) => x >= 42 && y <= 13, { x: 44, y: 8 }, 6), [R(12, 1), R(9, 1), R(15, 1), R(3, 1), R(51, 1)]);
  const last = at(cv.pick((x, y) => y <= 2, { x: 22, y: 1 }, 6), [R(42, 2, { name: 'Corvus · raider captain' }), R(12, 2), R(16, 2), R(0, 1), R(9, 1)]);
  return finish(cv, {
    name: 'RELIEF', title: 'The Relief Station', chapter: 'Distress call · defend', kind: 'defend',
    units: [...units, ...start.map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 2, army: 1, wave: 'west', units: west }, { turn: 4, army: 1, wave: 'east', units: east }, { turn: 6, army: 1, wave: 'last', units: last }],
    objective: { kind: 'hold', turns: 10, keep: 2 },
    goal: 'Hold to the end of turn 10 while the transports make ready to drop to Earth: the station control must stand and at least two of the three transports must live. Destroying every raider also wins.',
    home, generalAt: [22, 7],
    briefing: [
      'An Earth relief station, hanging above the atmosphere. Its transports are full of food and people bound for the ground, and raiders have smelled them.',
      'The transports need ten turns to make ready for the drop. Hold the station until then.',
      'Nobody gets past Eden today, and nobody is robbed.',
    ],
    strategy: ['The station\'s mouth faces north; its hull shields the deck from the sides.', 'Raiders come from the north first, then the west on turn 3, the east on turn 5, and the north again on turn 7.'],
  });
}

// ====================================================================== RESCUE
// A downed pilot in a debris field: reach the wreck, then bring the pilot home off the west edge.
function rescuePilot() {
  const cv = new Canvas(3, 2, 0x9170);
  for (const [x, y, r] of [[30, 6, 2], [36, 13, 2], [27, 15, 1], [40, 5, 1], [33, 18, 1]]) cv.blob(x, y, r, 'M');
  cv.blob(20, 7, 1, 'A'); cv.blob(16, 15, 1, 'A'); cv.blob(24, 11, 1, 'P'); cv.blob(10, 3, 1, 'G');
  const pilot = cv.take(33, 10);
  cv.blob(33, 10, 2, '.');   // the clearing round the wreck, and a lane out of the debris to the west
  for (let x = 24; x <= 31; x++) for (const y of [9, 10, 11]) cv.set(x, y, 0);
  const units = [P(4, pilot.x, pilot.y, { trapped: true, hp: 6 })];
  const home = cv.home((x, y) => x <= 9, { x: 5, y: 10 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const near = at(cv.pick((x, y) => x >= 26 && x <= 42 && dist({ x, y }, pilot) >= 5, { x: 33, y: 10 }, 6), [R(8, 1), R(9, 1), R(0, 1), R(3, 1), R(12, 1)]);
  const east = at(cv.pick((x) => x >= 42, { x: 44, y: 10 }, 6), [R(8, 1), R(10, 1), R(1, 1), R(49, 1), R(9, 1)]);
  const north = at(cv.pick((x, y) => y <= 2 && x >= 26, { x: 32, y: 1 }, 5), [R(12, 2, { name: 'Horus · the scavengers\' leader' }), R(9, 1), R(2, 1), R(8, 1)]);
  const south = at(cv.pick((x, y) => y >= 19 && x >= 26, { x: 32, y: 20 }, 4), [R(8, 1), R(3, 1), R(9, 1), R(16, 1)]);
  return finish(cv, {
    name: 'PILOT', title: 'The Downed Pilot', chapter: 'Distress call · rescue', kind: 'rescue',
    units: [...units, ...near.map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 4, army: 1, wave: 'east', units: east }, { turn: 6, army: 1, wave: 'north', units: north }, { turn: 8, army: 1, wave: 'south', units: south }],
    objective: { kind: 'convoy', edge: 'west', keep: 1 }, turnLimit: 16,
    goal: 'Reach the downed pilot (bring a machine alongside the wreck), then get the pilot off the west edge within 16 turns. The pilot must live.',
    home, generalAt: [6, 10],
    briefing: [
      'A Union fighter went down in the debris east of here. The beacon is still calling, so the pilot is alive.',
      'Scavengers are already picking at the field. They have not found the wreck yet. Get there first.',
      'Bring any machine alongside the wreck to get the pilot out, then cover the run home off the west edge.',
    ],
    strategy: ['The wreck is in a clearing in the meteoroids, about two thirds of the way east.', 'More scavengers come from the east on turn 5, the north on turn 7 and the south on turn 9: the pilot\'s machine is fast but has almost no armour left.'],
  });
}

// Stranded survivors in a derelict hulk: cut them out (bring a machine alongside each lifeboat) and see them home west.
function rescueSurvivors() {
  const cv = new Canvas(3, 2, 0x5a1e);
  cv.rect(26, 5, 38, 15, 'H'); cv.rect(28, 7, 36, 13, 'D'); cv.rect(24, 9, 27, 11, 'D');   // the hulk: hull round a deck, its west hatch open
  cv.rect(30, 5, 31, 6, 'B'); cv.rect(35, 14, 36, 15, 'B');
  cv.blob(15, 5, 1, 'A'); cv.blob(18, 16, 2, 'A'); cv.blob(42, 3, 1, 'M'); cv.blob(43, 18, 1, 'M'); cv.blob(11, 11, 1, 'P');
  const boats = [cv.take(30, 9), cv.take(32, 12), cv.take(34, 8)];
  const units = boats.map((h) => P(41, h.x, h.y, { trapped: true }));
  const home = cv.home((x, y) => x <= 9, { x: 5, y: 10 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const scav = at(cv.pick((x, y) => (x >= 20 && x <= 25) || (x >= 39 && x <= 42), { x: 22, y: 10 }, 8), [R(8, 1), R(9, 1), R(0, 1), R(3, 1), R(16, 1), R(49, 1)]);
  const north = at(cv.pick((x, y) => y <= 2 && x >= 16, { x: 32, y: 1 }, 6), [R(10, 1), R(8, 1), R(2, 1), R(15, 1), R(50, 1)]);
  const east = at(cv.pick((x) => x >= 42, { x: 44, y: 10 }, 7), [R(38, 2, { name: 'Selene · the salvage boss', cargo: [8, 9] }), R(12, 2), R(16, 1), R(0, 1), R(51, 1)]);
  return finish(cv, {
    name: 'HULK', title: 'The Stranded Survivors', chapter: 'Distress call · rescue', kind: 'rescue',
    units: [...units, ...scav.map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 3, army: 1, wave: 'north', units: north }, { turn: 5, army: 1, wave: 'east', units: east }],
    objective: { kind: 'convoy', edge: 'west', keep: 2 }, turnLimit: 18,
    goal: 'Cut the survivors\' lifeboats free (bring a machine alongside each), then get them off the west edge within 18 turns. At least two of the three boats must make it.',
    home, generalAt: [6, 10],
    briefing: [
      'A dead freighter, drifting. Inside: survivors who have lived in its lifeboats since the war, sealed in, waiting for anyone at all.',
      'Salvage crews have found the hulk too, and they do not care who is aboard.',
      'Go in through the west hatch, cut the boats free one by one, and walk them home.',
    ],
    strategy: ['Only the west hatch lets ships into the hulk; craft and mecha can cross its hull.', 'The salvage crews are round the hulk now; more come from the north on turn 4 and their boss from the east on turn 6.'],
  });
}

// A scientist held at a raider den: break in, free the shuttle and bring it out west.
function rescueScientist() {
  const cv = new Canvas(3, 2, 0x5c1e);
  // the den: an asteroid ring in the east, walls on its inner face, a yard (deck) inside, two gates (west and south)
  cv.blob(35, 10, 6, 'A');
  cv.blob(35, 10, 4, 'W');
  cv.blob(35, 10, 3, 'D');
  for (const [x, y] of [[29, 9], [30, 9], [31, 9], [32, 9], [29, 10], [30, 10], [31, 10], [32, 10]]) cv.set(x, y, 'D');   // the west gate
  for (const [x, y] of [[35, 14], [35, 15], [35, 16], [36, 14], [36, 15], [36, 16]]) cv.set(x, y, 'D');   // the south gate
  cv.blob(14, 4, 1, 'A'); cv.blob(18, 15, 1, 'A'); cv.blob(22, 9, 1, 'M'); cv.blob(10, 13, 1, 'P'); cv.blob(25, 3, 1, 'G');
  const sci = cv.take(37, 9);
  const units = [P(9, sci.x, sci.y, { trapped: true })];
  const home = cv.home((x, y) => x <= 9, { x: 5, y: 10 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const yard = at(cv.pick((x, y) => dist({ x, y }, { x: 35, y: 10 }) <= 3, { x: 34, y: 10 }, 5, { deck: true, tight: true }), [R(16, 2, { hold: 99 }), R(1, 1, { hold: 99 }), R(15, 1, { hold: 99 }), R(2, 1, { hold: 99 }), R(16, 1, { hold: 99 })]);
  const guard = at(cv.pick((x, y) => x >= 22 && x <= 29 || (y >= 17 && x >= 30), { x: 26, y: 10 }, 7), [R(8, 1), R(9, 1), R(3, 1), R(0, 1), R(12, 1)]);
  const back = at(cv.pick((x, y) => x >= 42, { x: 44, y: 10 }, 6), [R(39, 2, { name: 'Hannibal · the den\'s master' }), R(10, 1), R(9, 1), R(1, 1), R(50, 1)]);
  const west = at(cv.pick((x, y) => (y <= 2 || y >= 19) && x >= 10 && x <= 24, { x: 16, y: 1 }, 5), [R(12, 1), R(8, 1), R(3, 1), R(9, 1)]);
  return finish(cv, {
    name: 'DEN', title: 'The Scientist at the Den', chapter: 'Distress call · rescue', kind: 'rescue',
    units: [...units, ...[...yard, ...guard].map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 3, army: 1, wave: 'back', units: back }, { turn: 6, army: 1, wave: 'behind', units: west }],
    objective: { kind: 'convoy', edge: 'west', keep: 1 }, turnLimit: 18,
    goal: 'Break into the den, bring a machine alongside the scientist\'s shuttle to free it, and get the shuttle off the west edge within 18 turns. The scientist must live.',
    home, generalAt: [6, 10],
    briefing: [
      'A raider den has taken a scientist and her shuttle, and wants a ransom from her people.',
      'We pay nobody. We go in, we bring her out, and we take nothing else.',
      'The yard has two gates, west and south. The guards inside hold their posts until someone comes through.',
      'Nobody fires on her while she is their prisoner. Once she is free, they will.',
    ],
    strategy: ['The yard guards stay at their posts; the den\'s fleet waits in front of the west gate and below the south gate.', 'The den\'s master comes home from the east on turn 4; more raiders come behind you, from the north and south, on turn 7.'],
  });
}

// ====================================================================== ESCORT
// The Ark run: the transports cross raider space west to east; Eden's squadron escorts them.
function escortArk() {
  const cv = new Canvas(3, 2, 0xa4c);
  for (const [x, y, r] of [[14, 3, 1], [20, 17, 2], [27, 4, 2], [33, 15, 1], [39, 7, 1]]) cv.blob(x, y, r, 'A');
  for (const [x, y, r] of [[10, 15, 1], [24, 10, 1], [36, 2, 1], [42, 17, 1]]) cv.blob(x, y, r, 'M');
  cv.blob(30, 10, 1, 'P'); cv.blob(17, 9, 1, 'G');
  const ark = [cv.take(4, 8), cv.take(4, 10), cv.take(4, 12), cv.take(2, 10)];
  const units = [P(41, ark[0].x, ark[0].y), P(41, ark[1].x, ark[1].y), P(41, ark[2].x, ark[2].y), P(42, ark[3].x, ark[3].y)];
  const home = cv.home((x, y) => x <= 10, { x: 6, y: 10 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const mid = at(cv.pick((x, y) => x >= 20 && x <= 30 && (y <= 6 || y >= 14), { x: 25, y: 10 }, 6), [R(8, 1), R(9, 1), R(0, 1), R(3, 1), R(16, 1)]);
  const north = at(cv.pick((x, y) => y <= 2 && x >= 10 && x <= 30, { x: 18, y: 1 }, 6), [R(10, 1), R(8, 1), R(1, 1), R(9, 1), R(49, 1)]);
  const south = at(cv.pick((x, y) => y >= 19 && x >= 16 && x <= 36, { x: 26, y: 20 }, 6), [R(12, 1), R(9, 1), R(2, 1), R(8, 1), R(50, 1)]);
  const ahead = at(cv.pick((x) => x >= 42, { x: 44, y: 10 }, 6), [R(38, 2, { name: 'Selene · the raiders\' carrier', cargo: [8, 9] }), R(12, 2), R(3, 1), R(9, 1), R(51, 1)]);
  return finish(cv, {
    name: 'ARKRUN', title: 'The Ark Run', chapter: 'Distress call · escort', kind: 'escort',
    units: [...units, ...mid.map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 2, army: 1, wave: 'north', units: north }, { turn: 4, army: 1, wave: 'south', units: south }, { turn: 7, army: 1, wave: 'ahead', units: ahead }],
    objective: { kind: 'convoy', edge: 'east', keep: 2 }, turnLimit: 16,
    goal: 'Escort the convoy across and off the east edge within 16 turns. At least two of the four ships must make it.',
    home, generalAt: [7, 10],
    briefing: [
      'A convoy of families bound for a new start, and the shortest way runs through raider space.',
      'Four ships, slow and unarmed. They will steer for the east edge; you keep the raiders off them.',
      'Get them across. That is all anyone asks.',
    ],
    strategy: ['Raiders lie in wait round the middle of the crossing; more from the north on turn 3, the south on turn 5, and a carrier ahead from the east on turn 8.', 'Move the convoy yourself: they are yours to steer. Keep a screen ahead of them and one on each flank.'],
  });
}

// A relief convoy through the Narrows: a channel between two asteroid walls, with raiders in it.
function escortNarrows() {
  const cv = new Canvas(3, 2, 0x4a77);
  for (let x = 12; x <= 34; x++) { for (let y = 1; y <= 5 + ((x * 7) % 3 === 0 ? 1 : 0); y++) cv.set(x, y, 'A'); for (let y = 15 - ((x * 5) % 3 === 0 ? 1 : 0); y <= 20; y++) cv.set(x, y, 'A'); }
  for (const [x, y] of [[18, 6], [26, 14], [30, 6]]) cv.blob(x, y, 1, 'M');
  cv.blob(23, 10, 1, 'P'); cv.blob(38, 4, 1, 'G');
  for (const [x, y] of [[16, 5], [16, 4], [17, 4], [28, 15], [28, 16], [29, 16]]) cv.set(x, y, 0);   // side passages
  const conv = [cv.take(3, 9), cv.take(3, 11), cv.take(1, 10)];
  const units = [P(41, conv[0].x, conv[0].y), P(42, conv[1].x, conv[1].y), P(41, conv[2].x, conv[2].y)];
  const home = cv.home((x, y) => x <= 10, { x: 6, y: 10 });
  for (const [x, y] of home.slice(0, 24)) cv.used.add(`${x},${y}`);
  const inside = at(cv.pick((x, y) => x >= 20 && x <= 33, { x: 27, y: 10 }, 7), [R(8, 1), R(9, 1), R(0, 1), R(16, 1), R(3, 1)]);
  const exit = at(cv.pick((x) => x >= 37, { x: 41, y: 10 }, 6), [R(42, 2, { name: 'Corvus · the toll-taker' }), R(1, 1), R(15, 1), R(8, 1), R(9, 1)]);
  const behind = at(cv.pick((x, y) => x <= 10 && (y <= 2 || y >= 19), { x: 6, y: 1 }, 5), [R(12, 1), R(8, 1), R(10, 1), R(2, 1)]);
  return finish(cv, {
    name: 'NARROWS', title: 'Through the Narrows', chapter: 'Distress call · escort', kind: 'escort',
    units: [...units, ...[...inside, ...exit].map((u) => ({ ...u, army: 1 }))],
    arrivals: [{ turn: 4, army: 1, wave: 'behind', units: behind }],
    objective: { kind: 'convoy', edge: 'east', keep: 2 }, turnLimit: 16,
    goal: 'Escort the relief convoy through the Narrows and off the east edge within 16 turns. At least two of the three ships must make it.',
    home, generalAt: [7, 10],
    briefing: [
      'A relief convoy for the settlements beyond the Narrows: food, medicine, seed. Raiders have set up a "toll" in the channel.',
      'There is no toll. Clear the way and bring the convoy through.',
    ],
    strategy: ['The channel runs east between two asteroid walls; small gaps lead round the walls near the middle.', 'Raiders wait inside the channel and at its mouth; a few more slip in behind you on turn 5.'],
  });
}

export const DISTRESS_MAPS = {
  defend: [['distress-haven.json', defendHaven], ['distress-relief.json', defendRelief]],
  rescue: [['distress-pilot.json', rescuePilot], ['distress-hulk.json', rescueSurvivors], ['distress-den.json', rescueScientist]],
  escort: [['distress-ark.json', escortArk], ['distress-narrows.json', escortNarrows]],
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = new URL('../missions/colony/', import.meta.url);
  mkdirSync(out, { recursive: true });
  for (const list of Object.values(DISTRESS_MAPS)) for (const [file, make] of list) {
    const { mission, ascii } = make();
    const json = JSON.stringify(mission, null, 1).replace(/\[\s+([\d,\s-]+?)\s+\]/g, (m, inner) => `[${inner.replace(/\s+/g, '')}]`);
    writeFileSync(new URL(file, out), json + '\n');
    const foes = mission.units.filter((u) => u.army === 1).reduce((t, u) => t + 1 + (u.cargo || []).length, 0) + mission.arrivals.reduce((t, a) => t + a.units.reduce((k, u) => k + 1 + (u.cargo || []).length, 0), 0);
    if (process.argv.includes('--ascii')) console.log(`\n${mission.title} (${file}: ${foes} raiders, ${mission.objective.kind} ${mission.objective.turns || mission.objective.edge})\n${ascii}`);
    else console.log(`wrote missions/colony/${file}: ${foes} raiders`);
  }
}
