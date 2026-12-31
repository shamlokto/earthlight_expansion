// Sato's Harvest maps (js/farm/maps.js): every spot the story uses exists and can be stood on, and
// every door, exit, spot and working prop can be walked to.   node tests/farm-maps.mjs
import { readFileSync } from 'node:fs';
import { placeBin, allMaps, ruinsMap, doorTarget, outsideOf, findSpot, FORAGE_SPOTS, CENTRAL_HOUSES, propOn, villaFloors, villaPlace, liftLanding, VILLA_FLOORS, fitHome, HOUSE_W, VILLA_W, VILLA_H, VILLA_LIFT, homeStage, MACHINE_ROOMS, machineSpotWhy } from '../js/farm/maps.js';
import { ESTATE, ESTATE_ORIGINS } from '../js/farm/data.js';
import * as story from '../js/farm/story.js';
import { newGame, enterMine, cityZone, FORAGE_SPOT_COUNT, CITY_PAD, HOME_GROUND, VILLA_RECT, VILLA_BIN, VILLA_SPARE } from '../js/farm/sim.js';

let failures = 0, checks = 0;
const check = (cond, what) => { checks++; if (!cond) { failures++; console.log('FAIL', what); } };
const maps = allMaps();
const NPCSHOP = Object.fromEntries(Object.entries(story.NPCS).filter(([, n]) => n.shop).map(([id, n]) => [id, n.shop + '.counter']));

function reach(m, sx, sy) {                       // flood fill over walkable tiles
  const seen = new Set(), q = [[Math.floor(sx), Math.floor(sy)]]; seen.add(q[0].join());
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!seen.has(k) && !m.solid(x + dx, y + dy)) { seen.add(k); q.push([x + dx, y + dy]); } } }
  return seen;
}
const near = (seen, x, y, r = 1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (seen.has((Math.floor(x) + i) + ',' + (Math.floor(y) + j))) return true; return false; };

for (const s of story.SPOTS || []) check(!!findSpot(s), `spot ${s} is on a map`);
{ // the shipping bin moves, and its collection spot with it; nothing passed puts it back by the porch (2026-12-06)
  const F = allMaps().farm, b = F.props.find((p) => p.act === 'bin'), [hx, hy] = [b.x, b.y];
  check(placeBin(F, [14, 12]) && b.x === 14 && F.solid(14, 12) && !F.solid(hx, hy) && F.spots['farm.bin'][0] === 15.4, 'the bin moves to 14,12; its old tile is free');
  check(placeBin(F, null) && b.x === hx && b.y === hy && F.solid(hx, hy) && !F.solid(14, 12), 'and goes back home');
  check(!placeBin(F, ['x', 3]) && b.x === hx, 'a bad position leaves it at home');
}
// with every piece of bought furniture in place (decorSolid props count as solid once bought), doors and working props
// can still be walked to (2026-12-06: the dresser sealed the farmhouse back door into its corner)
for (const m of Object.values(maps)) {
  const ALL = Object.fromEntries(m.props.filter((p) => p.when && p.when !== 'home_5').map((p) => [p.when, true]));   // everything bought, before the villa (the sweep below does the villa)
  if (m.id === 'house') fitHome(ALL);   // as wide as the stage those flags build
  const deco = m.props.filter((p) => p.decorSolid && propOn(p, ALL)); if (!deco.length || !m.exitTile || m.liftOnly) continue;
  const full = { solid: (x, y) => m.solid(x, y) || deco.some((p) => x >= Math.floor(p.x) && x < Math.floor(p.x) + p.w && y >= Math.floor(p.y) && y < Math.floor(p.y) + p.d) };
  const seen = reach(full, m.exitTile[0] + 0.5, m.exitTile[1] - 0.6);
  for (const d of m.doors) check(seen.has(d.x + ',' + d.y), `${m.id} fully furnished: door to ${d.to.map} can be reached`);
  for (const p of m.props) if (p.act && propOn(p, ALL)) check(near(seen, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `${m.id} fully furnished: ${p.kind} (${p.act}) can be reached`);
}
{ // the home, every way it can be built (2026-12-11: "run a test for potential conflicts, because you can upgrade another bedroom
  // from professor"): each home stage, with or without each of Ruess's extras and all the bought furniture. On the farm and
  // every floor: nothing that stands overlaps anything else that stands, every working piece and door can be walked to, each
  // extra you own works somewhere you can reach, the lift reaches every built floor, and the bin stands outside the villa.
  const HOME = ['farm', 'house', 'house_back', 'cellar', 'villa_b2', 'villa_deck'], EXTRAS = ['house_back', 'cellar', 'cellar_racks', 'hot_tub', 'kitchen_oven', 'kitchen'];
  const DECOR = [...new Set(HOME.flatMap((id) => (maps[id].layouts ? Object.values(maps[id].layouts).flatMap((L) => L.props) : maps[id].props).map((p) => p.when)).filter((f) => f && !/^home_\d$/.test(f) && !EXTRAS.includes(f)))];
  const cover = (p, x, y) => x >= Math.floor(p.x) && x < Math.floor(p.x) + p.w && y >= Math.floor(p.y) && y < Math.floor(p.y) + p.d;
  let combos = 0; const seenFail = new Set(), ck = (c, what) => { if (c) return check(true, what); if (!seenFail.has(what)) { seenFail.add(what); check(false, what); } };
  for (let lv = 1; lv <= 5; lv++) for (let mask = 0; mask < 1 << EXTRAS.length; mask++) for (const decor of [false, true]) {
    const F = { home_lv: lv, glasshouse2: lv >= 4 }; for (let k = 2; k <= 5; k++) F['home_' + k] = lv >= k;
    EXTRAS.forEach((e, i) => { if (mask & (1 << i)) F[e] = true; }); if (F.cellar_racks && !F.cellar) continue; if (F.kitchen_oven && !F.kitchen) continue;
    if (decor) for (const d of DECOR) F[d] = true; combos++;
    const tag = `stage ${lv} [${EXTRAS.filter((e) => F[e]).join(' ') || 'no extras'}${decor ? ', furnished' : ''}]`, at = {};
    placeBin(maps.farm, lv >= 5 ? VILLA_BIN : null); fitHome(F);   // where the game puts the bin (sim.ensure); the farmhouse as wide as the stage
    const homes = HOME.filter((id) => lv >= 5 || !maps[id].villa);   // the villa's own floors exist once it does
    for (const id of homes) {
      const m = maps[id], up = m.props.filter((p) => (p.solid || p.decorSolid) && propOn(p, F) && p.decorSolid !== false || (p.solid && !p.when && !p.unless));
      const solid = (x, y) => m.solid(x, y) || up.some((p) => p.decorSolid && cover(p, x, y));
      const owner = new Map(); for (const p of up) if (p.decorSolid) for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) { const k = (Math.floor(p.x) + i) + ',' + (Math.floor(p.y) + j); if (owner.has(k) && owner.get(k) !== p) ck(false, `${id}: ${p.kind} and ${owner.get(k).kind} stand on the same tile ${k} at ${tag}`); owner.set(k, p); }
      for (const p of up) if (p.decorSolid) for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) {   // on blocked ground, a fixed solid piece or a post (the bin, the well)
        const x = Math.floor(p.x) + i, y = Math.floor(p.y) + j, inB = m.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.d);
        const q = m.props.find((r) => r !== p && r.solid && !r.when && !r.unless && cover(r, x, y));
        const swap = m.props.some((r) => r !== p && r.unless && F[r.unless] && cover(r, x, y));   // it takes the place of a piece now gone (the oven for the lamp)
        if (q || (m.solid(x, y) && !swap && !(inB && p.kind === 'villa_shell'))) ck(false, `${id}: ${p.kind} stands on ${q ? 'the ' + q.kind : 'blocked ground'} at ${x},${y} at ${tag}`);
      }
      if (id === 'farm') for (const p of up) if (p.decorSolid && p.kind !== 'villa_shell') for (const b of m.buildings) for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) if (Math.floor(p.x) + i >= b.x && Math.floor(p.x) + i < b.x + b.w && Math.floor(p.y) + j >= b.y && Math.floor(p.y) + j < b.y + b.d) ck(false, `farm: ${p.kind} stands inside the ${b.kind} at ${tag}`);
      const start = id === 'farm' ? [7.5, 8.4] : m.liftOnly ? liftLanding(m, F).map((v) => v + 0.5) : [m.exitTile[0] + 0.5, m.exitTile[1] - 0.6];
      ck(!solid(start[0], start[1]), `${id}: the way in is free at ${tag}`);
      const seen = reach({ solid }, start[0], start[1]); at[id] = { seen, m };
      for (const p of m.props) if (p.act && propOn(p, F)) ck(near(seen, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `${id}: ${p.kind} (${p.act}) can be reached at ${tag}`);
      for (const d of m.doors) if (!d.lock || F[d.lock]) ck(seen.has(d.x + ',' + d.y), `${id}: the door to ${d.to.map} can be reached at ${tag}`);
      if (lv >= 5 && maps[id].props.some((p) => p.act === 'villalift')) { const L = liftLanding(m, F).map(Math.floor); ck(!solid(L[0], L[1]) && seen.has(L.join()), `${id}: the lift lets you out on free ground you can walk from at ${tag}`); }
    }
    const works = (act) => homes.some((id) => at[id].m.props.some((p) => p.act === act && propOn(p, F) && near(at[id].seen, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d))));
    if (F.hot_tub) ck(works('hottub'), `the hot tub can be used at ${tag}`);
    if (lv >= 2) ck(works('batterywall'), `the battery wall can be used at ${tag}`);
    if (lv >= 5) ck(works('deck') && works('garage') && works('villalift'), `the deck, the garage and the lift can be used at ${tag}`);
    ck(homes.filter((id) => at[id].m.props.some((p) => p.act === 'hottub' && propOn(p, F))).length === (F.hot_tub ? 1 : 0), `one hot tub, or none, at ${tag}`);
    ck(homes.filter((id) => at[id].m.props.some((p) => p.act === 'batterywall' && propOn(p, F))).length === (lv >= 2 ? 1 : 0), `one battery wall, or none, at ${tag}`);
    if (F.cellar) ck(works('cask'), `the cellar casks can be used at ${tag}`);
    if (lv >= 5) {
      const fl = villaFloors(F); ck(fl.length === 5 && fl.map((f) => f.key).join() === 'B2,B1,1,2,3', `the lift: B2, B1, 1, 2, 3 at ${tag}`);
      for (const f of fl) { ck(f.open === (f.map === 'cellar' ? !!F.cellar : f.map === 'house_back' ? !!F.house_back : true), `floor ${f.key} is open just when it is built at ${tag}`); if (f.open) ck(maps[f.map].props.some((p) => p.act === 'villalift' && propOn(p, F)), `floor ${f.key}: the lift stops there at ${tag}`); ck(!!villaPlace(f.map, F), `floor ${f.key} has a name at ${tag}`); }
      const [bx, by] = VILLA_BIN, [vx, vy, vw, vd] = VILLA_RECT;
      ck(!(bx >= vx && bx < vx + vw && by >= vy && by < vy + vd) && maps.farm.props.some((p) => p.act === 'bin' && p.x === bx && p.y === by) && near(at.farm.seen, bx, by), `the bin's villa spot is outside the villa and can be reached at ${tag}`);
      ck(at.farm.seen.has('6,7'), `the villa's front door (the old farmhouse door) can be reached at ${tag}`);
      for (const [x, y] of VILLA_SPARE) ck(!maps.farm.solid(x, y) && maps.farm.at(x, y) === 'g' && !maps.farm.props.some((p) => p.when && cover(p, x, y)) && near(at.farm.seen, x, y), `spare tile ${x},${y} is open grass you can reach at ${tag}`);
    } else ck(!homes.some((id) => maps[id].props.some((p) => p.act === 'villalift' && propOn(p, F))), `no lift before the villa at ${tag}`);
  }
  placeBin(maps.farm, null);
  { // the farmhouse grows with each stage (2026-12-13): each wing inside its stage's walls, and one more cabinet (and fridge) a stage
    const H = maps.house, cnt = (F, act) => H.props.filter((p) => p.act === act && propOn(p, F)).length; let wide = 0;
    { const F = { home_lv: 5, home_2: true, home_3: true, home_4: true, home_5: true }, h = fitHome(F);   // the villa (2026-12-19): its own plan on every floor, five 24 by 12 floors, nothing kept from the farmhouse's places
      check(homeStage(F) === 5 && !h.liveW && h.w === VILLA_W && h.h === VILLA_H && h.w > HOUSE_W[4], `the villa's living floor is ${h.w} by ${h.h}`);
      check(cnt(F, 'storage') >= 2 && cnt(F, 'fridge') === 1 && cnt(F, 'kitchen') >= 1, 'the villa keeps a pantry, a fridge and a stove');
      for (const id of ['house', 'house_back', 'cellar', 'villa_b2', 'villa_deck']) { const m = maps[id]; check(m.w === VILLA_W && m.h === VILLA_H, `${id} is a full villa floor`);
        const lift = m.props.find((p) => p.act === 'villalift'); check(lift && lift.x === VILLA_LIFT[0] && lift.y === VILLA_LIFT[1] && lift.w === VILLA_LIFT[2] && !m.solid(lift.x, lift.y) && !m.solid(lift.x + 1, lift.y), `${id}: the lift car is in the same shaft and can be walked into`);
        check((id === 'house') === !m.liftOnly, `${id}: only the living floor has a front door`); }
      const C = maps.house.layouts.classic, V = maps.house.layouts.villa, key = (p) => p.kind + '@' + p.x + ',' + p.y;
      const same = V.props.filter((p) => p.act && C.props.some((q) => key(q) === key(p))); check(same.length === 0, `no working piece of the villa stands where the farmhouse had it (${same.map(key).join(' ')})`);
    }
    for (let lv = 1; lv <= 4; lv++) { const F = { home_lv: lv }; for (let k = 2; k <= 5; k++) F['home_' + k] = lv >= k; const h = fitHome(F);
      check(homeStage(F) === lv && h.liveW === HOUSE_W[lv] && h.liveW > wide, `stage ${lv}: the room is ${h.liveW} wide`); wide = h.liveW;
      check(h.at(h.liveW, 3) === 'x' && h.solid(h.liveW, 3) && !h.solid(h.liveW - 1, 7), `stage ${lv}: the east wall is at ${h.liveW}`);
      check(cnt(F, 'storage') === lv && cnt(F, 'fridge') === (lv >= 3 ? lv - 1 : 1), `stage ${lv}: ${cnt(F, 'storage')} cabinets, ${cnt(F, 'fridge')} fridges`);
      for (const p of H.props) if (propOn(p, F) && p.kind !== 'nothing') check(Math.floor(p.x) + p.w <= h.liveW, `stage ${lv}: ${p.kind} at ${p.x},${p.y} is inside the walls`);
      for (const p of H.props) if (p.wing) check(p.wing > 1 && Math.floor(p.x) >= HOUSE_W[p.wing - 1], `${p.kind} at ${p.x} stands in its own stage's wing`);
      for (const p of H.props) if (['shelf', 'aquarium', 'fish_trophy', 'decor_shelf', 'telescope'].includes(p.kind) && !p.wing) { check(p.x === h.liveW - 1, `stage ${lv}: the ${p.kind} stands on the east wall (${p.x})`);   // the shelf, aquarium etc. move out with the wall
        const ALL = { ...F }; for (const q of H.props) if (q.when && !q.when.startsWith('home_')) ALL[q.when] = true;
        for (const q of H.props) if (q !== p && propOn(q, ALL) && q.y === p.y && p.x >= Math.floor(q.x) && p.x < Math.floor(q.x) + q.w) check(false, `stage ${lv}: the ${q.kind} is in the ${p.kind}'s spot on the east wall`); }
    }
  }
  fitHome({ home_5: true, home_4: true, home_3: true, home_2: true });   // the checks below look at every piece, so the room at its widest
  check(combos >= 300, `the home was built ${combos} ways`);
  const v = maps.farm.props.find((p) => p.kind === 'villa_shell'); check(v && v.w * v.d >= 60 && v.x === VILLA_RECT[0] && v.y === VILLA_RECT[1] && v.decorSolid, `the villa stands on ${v.w}×${v.d} tiles, much more than the farmhouse's 5×4`);
  check(VILLA_FLOORS.every((f) => !!maps[f.map]), 'every villa floor is a real map');
}
{ // the villa's rooms do things (2026-12-20): each working piece is there once, the one pool and the one shower, the grand cellar
  const F = { home_lv: 5, home_2: true, home_3: true, home_4: true, home_5: true, house_back: true, cellar: true, cellar_racks: true, hot_tub: true, kitchen: true };
  fitHome(F); const V = ['house', 'house_back', 'cellar', 'villa_b2', 'villa_deck'].map((id) => maps[id]), all = V.flatMap((m) => m.props.filter((p) => propOn(p, F)).map((p) => ({ ...p, map: m.id })));
  const n = (f) => all.filter(f).length;
  check(n((p) => p.act === 'gym' && p.gym === 'run') === 1 && n((p) => p.act === 'gym' && p.gym === 'lift') === 1, 'the villa: a treadmill and a set of weights that train');
  for (const act of ['swim', 'bar', 'grill', 'grandpiano', 'hottub', 'deck']) check(n((p) => p.act === act) === 1, `the villa: one ${act}`);
  { const dk = maps.villa_deck, seen = new Set(), q = [[Math.floor(liftLanding(dk)[0]), Math.floor(liftLanding(dk)[1])]]; seen.add(q[0].join());
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!seen.has(k) && !dk.solid(x + dx, y + dy)) { seen.add(k); q.push([x + dx, y + dy]); } } }
    const free = dk.partySpots.filter(([x, y]) => !dk.solid(x, y) && seen.has(x + ',' + y)), grill = dk.props.find((p) => p.act === 'grill');
    check(free.length >= 10 && new Set(dk.partySpots.map(String)).size === dk.partySpots.length, `the roof has room for ten barbecue guests (${free.length} free spots)`);
    check([[grill.x, grill.y + 1], [grill.x + 1, grill.y + 1], [grill.x - 1, grill.y]].some(([x, y]) => seen.has(x + ',' + y) && !free.slice(0, 10).some(([a, b]) => a === x && b === y)), 'the guests leave a way to the grill'); }
  check(!maps.house.solid(16, 5) && !maps.house.solid(16, 6) && maps.house_back.props.filter((p) => p.kind === 'quilt_bed').length === 2, 'the villa: a free spot for a sleepover guest downstairs and a guest bed upstairs');
  check(n((p) => p.act === 'dance') >= 1 && all.filter((p) => p.act === 'dance').every((p) => p.map === 'villa_deck') && n((p) => p.kind === 'dance_floor') === 1, 'the villa: a dance studio on the roof');
  check(['harvest', 'hoops'].every((g) => n((p) => p.act === 'arcade' && p.game === g) === 1) && all.filter((p) => p.act === 'arcade').every((p) => p.label), 'the villa: two arcade cabinets, one for each game');
  check(n((p) => p.kind === 'rain_shower') === 1 && n((p) => p.kind === 'lap_pool') === 1 && n((p) => ['plunge_pool', 'sauna'].includes(p.kind)) === 0, 'the villa: one shower, one pool, no spares');
  check(n((p) => p.act === 'outfit' && p.map === 'house') === 1 && n((p) => p.act === 'outfit' && p.map === 'house_back') >= 2 && n((p) => p.kind === 'closet') === 1, 'the villa: clothes can be changed in the bedroom and in the walk-in closet');
  const casks = all.filter((p) => p.act === 'cask').map((p) => p.cask).sort((a, b) => a - b); check(casks.length === 18 && casks.every((c, i) => c === i), 'the villa: eighteen casks, numbered 0 to 17');
  check(all.every((p) => !p.act || ['flavour'].includes(p.act) || p.label || !['gym', 'swim', 'bar', 'grill', 'dance', 'grandpiano', 'arcade'].includes(p.act)), 'the villa: every working piece has a label');
  for (const m of V) for (const b of m.props.filter((p) => /bed$/.test(p.kind) && p.act && propOn(p, F))) check(m.props.some((q) => q.kind === 'glass_wall' && q.frost && Math.abs(q.x - b.x) <= 5) && m.props.some((q) => q.kind === 'screen_fins' && q.w > 1 && Math.abs(q.y - b.y) <= 6), `the villa: the ${b.kind} on ${m.id} is in a room of its own`);
  fitHome({});
}
{ // the Eden estate (2026-12-19): the farm's second layout. Everything can be walked to, both ways in and out line up, the fields
  // and pasture are the sizes the save is carried to, and going back to the old farm restores it exactly.
  const before = { w: maps.farm.w, props: maps.farm.props, to: { ...maps.village.exits.find((e) => e.to.map === 'farm').to } };
  const F = { home_lv: 5, home_2: true, home_3: true, home_4: true, home_5: true, estate: true, glasshouse2: true, greenhouse: true, fold: true, duckhouse: true, eastfield: true, feed_mill: true };
  fitHome(F); const m = maps.farm, B = maps.pallas_bay;
  check(m.estate && m.w === ESTATE.size[0] && m.h === ESTATE.size[1] && m.w > before.w, `the estate is ${m.w} by ${m.h}`);
  check(m.field.w === ESTATE.field[2] && m.field.h === ESTATE.field[3] && m.field.x === ESTATE_ORIGINS.farm[0] && m.field.y === ESTATE_ORIGINS.farm[1] && m.eastField.x === ESTATE_ORIGINS.east[0] && m.eastField.y === ESTATE_ORIGINS.east[1] && m.pasture.w === ESTATE.pasture[2] && m.pasture.h === ESTATE.pasture[3], 'the estate: fields and pasture where data.js says');
  for (const f of m.fields) for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (m.at(f.x + x, f.y + y) !== 'f' || m.solid(f.x + x, f.y + y)) { check(false, `the estate: ${f.id} field tile ${x},${y} is open soil`); y = 99; break; }
  const seen = reach(m, m.start[0], m.start[1]);
  for (const [name, [x, y]] of Object.entries(m.spots)) check(!m.solid(x, y) && seen.has(Math.floor(x) + ',' + Math.floor(y)), `the estate: ${name} can be reached`);
  for (const k of ['farm.porch', 'farm.bin', 'farm.gate', 'farm.pond', 'farm.field', 'farm.east', 'farm.fold', 'farm.ducks', 'farm.hill']) check(!!m.spots[k], `the estate keeps the spot ${k}`);
  for (const d of m.doors) { check(seen.has(d.x + ',' + d.y), `the estate: the door to ${d.to.map} can be reached`); const o = outsideOf(d.to.map); check(o.map === 'farm' && !m.solid(o.x, o.y), `the estate: leaving ${d.to.map} puts you outside its door`); }
  for (const id of ['house', 'coop', 'barn', 'greenhouse', 'glasshouse2', 'fold', 'duckhouse', 'pallas_bay']) check(m.doors.some((d) => d.to.map === id), `the estate has a door to ${id}`);
  for (const e of m.exits) { check(seen.has(e.x0 + ',' + e.y0), `the estate: the way to ${e.to.map} can be reached`); const back = maps[e.to.map].exits.find((q) => q.to.map === 'farm').to; check(!m.solid(back.x, back.y) && seen.has(Math.floor(back.x) + ',' + Math.floor(back.y)) && !m.exits.some((q) => Math.floor(back.x) >= q.x0 && Math.floor(back.x) <= q.x1 && Math.floor(back.y) >= q.y0 && Math.floor(back.y) <= q.y1), `the estate: coming back from ${e.to.map} lands on free ground inside`); }
  for (const p of m.props) if (p.act) check(near(seen, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `the estate: ${p.kind} (${p.act}) can be reached`);
  for (const act of ['bin', 'letters', 'well', 'silo', 'transit', 'sign']) check(m.props.some((p) => p.act === act), `the estate has a ${act}`);
  check(seen.has(m.pasture.x + ',' + m.pasture.y) && seen.has((m.pasture.x + m.pasture.w - 1) + ',' + (m.pasture.y + m.pasture.h - 1)), 'the estate: the pasture can be entered');
  for (const r of [m.machineYard, m.solarYard]) for (let y = r[1]; y < r[1] + r[3]; y++) for (let x = r[0]; x < r[0] + r[2]; x++) check(!m.solid(x, y) && seen.has(x + ',' + y), `the estate: yard tile ${x},${y} is free`);
  const [mx, my] = m.millAt; check(!m.solid(mx, my) && near(seen, mx, my, 2), 'the estate: the feed mill has its ground');
  check(m.props.filter((p) => p.kind === 'tree' || p.kind === 'pine').length === 0 && !m.props.some((p) => p.kind === 'weather_dome'), 'the estate: no tall trees in the way, and no domes');
  check(maps.village.props.some((p) => p.act === 'transit' && p.when === 'estate'), 'the village end of the transit pad');
  const bs = reach(B, B.exitTile[0] + 0.5, B.exitTile[1] - 0.6); for (const p of B.props) if (p.act) check(near(bs, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `the Pallas hangar: ${p.kind} (${p.act}) can be reached`);
  check(B.props.some((p) => p.act === 'garage') && B.solid(...B.pallasAt), 'the Pallas hangar: a launch console, and the Pallas stands on solid tiles');
  for (const id of ['barn', 'coop', 'fold', 'duckhouse']) {                 // the four animal houses are rebuilt with it
    const r = maps[id], rs = reach(r, r.exitTile[0] + 0.5, r.exitTile[1] - 0.6), [x0, y0, x1, y1] = r.pen;
    check(r.stable && r.w > r.layouts.classic.w && r.h > r.layouts.classic.h, `the estate ${id} is a bigger room`);
    for (const p of r.props) if (p.act) check(near(rs, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `the estate ${id}: ${p.kind} (${p.act}) can be reached`);
    for (const act of r.layouts.classic.props.filter((p) => p.act).map((p) => p.act)) check(r.props.some((p) => p.act === act), `the estate ${id} keeps the act ${act}`);
    let open = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!r.solid(x, y) && rs.has(x + ',' + y)) open++;
    check(open >= (x1 - x0 + 1) * (y1 - y0 + 1) - 6, `the estate ${id}: the pen is open straw the animals and Sato can walk`);
    check(r.beasts && r.beasts.join() === r.layouts.classic.beasts.join(), `the estate ${id} houses the same animals`);
  }
  for (const id of MACHINE_ROOMS) { const r = maps[id], [cx, cy, cw, ch] = ESTATE.workCorner; let n = 0;
    for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) if (!machineSpotWhy(r, x, y)) n++;
    check(n >= 8, `the estate ${id}: the work corner takes machines (${n} tiles)`); }
  fitHome({ home_lv: 5, home_2: true, home_3: true, home_4: true, home_5: true });
  check(['barn', 'coop', 'fold', 'duckhouse'].every((id) => !maps[id].stable && maps[id].w === maps[id].layouts.classic.w && maps[id].props === maps[id].layouts.classic.props), 'without the estate the old animal houses are back');
  const to = maps.village.exits.find((e) => e.to.map === 'farm').to;
  check(maps.farm.w === before.w && maps.farm.props === before.props && !maps.farm.estate && to.x === before.to.x && to.y === before.to.y, 'without the estate the old farm is back exactly');
}
for (const m of Object.values(maps)) {
  const start = m.start || (m.exitTile ? [m.exitTile[0] + 0.5, m.exitTile[1] - 0.6] : null);
  check(!!start, `${m.id} has a way in`); if (!start) continue;
  check(!m.solid(start[0], start[1]), `${m.id}: the entry tile is free`);
  const seen = reach(m, start[0], start[1]);
  for (const [name, [x, y]] of Object.entries(m.spots)) { check(!m.solid(x, y), `${name} is free ground`); check(seen.has(Math.floor(x) + ',' + Math.floor(y)), `${name} can be reached`); }
  for (const d of m.doors) { check(seen.has(d.x + ',' + d.y), `${m.id}: door to ${d.to.map} can be reached`); check(!!maps[d.to.map], `${m.id}: door leads to a real map`); const t = doorTarget(d.to.map); check(!maps[d.to.map].solid(t.x, t.y), `${d.to.map}: arriving inside is free`); const o = outsideOf(d.to.map); check(o.map === m.id && !m.solid(o.x, o.y), `${d.to.map}: leaving puts you outside its door`); }
  for (const e of m.exits) { check(seen.has(e.x0 + ',' + e.y0), `${m.id}: exit to ${e.to.map} can be reached`); const t = maps[e.to.map]; check(t && !t.solid(e.to.x, e.to.y), `${m.id}: exit to ${e.to.map} arrives on free ground`); check(t && !t.exits.some((q) => Math.floor(e.to.x) >= q.x0 && Math.floor(e.to.x) <= q.x1 && Math.floor(e.to.y) >= q.y0 && Math.floor(e.to.y) <= q.y1), `${m.id}: arriving in ${e.to.map} is not on an exit`); }
  for (const p of m.props) if (p.act) check(near(seen, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `${m.id}: ${p.kind} (${p.act}) can be reached`);
  if (m.field) for (let y = 0; y < m.field.h; y++) for (let x = 0; x < m.field.w; x++) if (m.at(m.field.x + x, m.field.y + y) !== 'f') { check(false, `${m.id}: field tile ${x},${y} is soil`); y = 99; break; }
  if (m.field) check(near(seen, m.field.x, m.field.y), `${m.id}: the field can be reached`);
  if (m.pasture) check(seen.has(m.pasture.x + ',' + m.pasture.y), `${m.id}: the pasture can be entered`);
}
check(maps.glasshouse2 && maps.glasshouse2.field.id === 'glasshouse2' && maps.farm.doors.some((d) => d.to.map === 'glasshouse2' && d.lock === 'glasshouse2'), 'the hydro home glasshouse: a locked door on the farm and its field');   // 2026-12-11
for (const p of maps.farm.props) {   // each solid future-home piece stands on ground sim.HOME_GROUND keeps clear for it (2026-12-11)
  const k = p.when === 'glasshouse2' ? 4 : /^home_\d$/.test(p.when || '') ? +p.when.slice(5) : 0; if (!k || p.decorSolid === false || p.kind === 'weather_dome') continue;
  let inside = true; for (let x = p.x; x < p.x + (p.w || 1); x++) for (let y = p.y; y < p.y + (p.d || 1); y++) inside = inside && (HOME_GROUND[k] || []).some(([gx, gy, w, d]) => x >= gx && x < gx + w && y >= gy && y < gy + d);
  check(inside, `${p.kind} at ${p.x},${p.y} is on stage ${k}'s home ground`);
}

for (const id of MACHINE_ROOMS) { // presses and wheels on every tile they are allowed indoors (2026-12-13): the trough, the pen and the door stay reachable
  const m = maps[id], ok = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (!machineSpotWhy(m, x, y)) ok.push(x + ',' + y);
  check(ok.length >= 6, `${id}: room for machines (${ok.length} tiles)`);
  const full = { solid: (x, y) => m.solid(x, y) || ok.includes(x + ',' + y) }, seen = reach(full, m.exitTile[0] + 0.5, m.exitTile[1] - 0.6);
  for (const p of m.props) if (p.act) check(near(seen, p.x + (p.w - 1) / 2, p.y + (p.d - 1) / 2, Math.max(p.w, p.d)), `${id} full of machines: ${p.kind} (${p.act}) can be reached`);
  check(seen.has(m.pen[0] + ',' + m.pen[1]) && seen.has(m.pen[2] + ',' + m.pen[3]), `${id} full of machines: the pen can be walked into`);
  check(!ok.some((k) => { const [x, y] = k.split(',').map(Number); return x >= m.pen[0] && x <= m.pen[2] && y >= m.pen[1] && y <= m.pen[3]; }), `${id}: nothing in the pen`);
  check(machineSpotWhy(maps.house, 3, 5) && machineSpotWhy(maps.coop, 3, 5), 'not in the farmhouse or the coop');
}
for (const [x, y] of FORAGE_SPOTS) check(!maps.hill.solid(x, y) && near(reach(maps.hill, 1.6, 13), x, y), `forage spot ${x},${y} can be reached`);
check(FORAGE_SPOTS.length === FORAGE_SPOT_COUNT && new Set(FORAGE_SPOTS.map((p) => p.join())).size === FORAGE_SPOTS.length, `${FORAGE_SPOTS.length} different forage spots, as many as the sim rolls`);
check(maps.hill.props.some((p) => p.act === 'onsen' && p.w === 4 && p.d === 3) && findSpot('hill.onsen')?.map === 'hill', 'the Terrace Onsen is on the hill');
// every person's place, at every hour, is a real spot
for (const id of Object.keys(story.NPCS)) if (id !== 'sato') for (let season = 0; season < 4; season++) for (let weekday = 0; weekday < 7; weekday++) for (let minute = 360; minute < 1440; minute += 60) for (const weather of ['sun', 'rain']) {
  const w = story.whereIs(id, { season, day: 1 + weekday, weekday, minute, weather, festival: null }); if (w) check(!!findSpot(w.spot), `${id} stands on a real spot (${w.spot})`);
}
for (const e of story.EVENTS) check(!!maps[e.map], `event ${e.id}: map ${e.map} exists`);
for (const f of story.FESTIVALS) check(!!findSpot(f.spot), `festival ${f.id}: spot exists`);
// the Old World city ruins (2026-11-20): one big map a trip, from a seed. The pad is free and reachable from every
// treasure spot and every creature; zones run suburbs → downtown → core with distance from the pad.
for (const seed of [1, 2, 3, 5, 8, 13, 21, 34]) {
  const S = newGame({ seed: seed * 101 }); enterMine(S, 1, 'earth'); const mine = S.mine, m = ruinsMap(mine), W = mine.w;
  check(mine.mode === 'city' && m.city && m.earth && !m.belt && mine.w >= 90 && mine.h >= 70 && m.w === mine.w + 2, `city ${seed}: one big map (${mine.w}×${mine.h})`);
  check(!m.solid(m.start[0], m.start[1]) && m.props.some((p) => p.act === 'liftup' && p.kind === 'shuttle_pad') && m.props.some((p) => p.kind === 'shuttle'), `city ${seed}: Sato starts on the landing pad, the shuttle beside it`);
  check(!m.props.some((p) => p.kind === 'stairs') && !mine.cells.includes(undefined), `city ${seed}: no way down, no holes`);
  // walk out from the pad on the built map
  const seen = new Uint8Array(m.w * m.h), dist = new Int32Array(m.w * m.h).fill(-1), q = [[Math.floor(m.start[0]), Math.floor(m.start[1])]];
  seen[q[0][1] * m.w + q[0][0]] = 1; dist[q[0][1] * m.w + q[0][0]] = 0;
  for (let k = 0; k < q.length; k++) { const [x, y] = q[k]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + dy) * m.w + x + dx; if (seen[j] || m.solid(x + dx, y + dy)) continue; seen[j] = 1; dist[j] = dist[y * m.w + x] + 1; q.push([x + dx, y + dy]); } }
  const reachCell = (i) => seen[(Math.floor(i / W) + 1) * m.w + (i % W) + 1];
  const besideOpen = (i) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reachCell(i + dy * W + dx)) || (mine.cells[i] === 4 && [i + W, i + 2 * W].some((j) => [[1, 0], [-1, 0], [0, 1]].some(([dx, dy]) => reachCell(j + dy * W + dx))));
  const kinds = new Set(mine.spots.map((s) => s.kind));
  check(mine.spots.length >= 60 && ['rubble', 'car', 'locker', 'safe', 'vault'].every((k) => kinds.has(k)), `city ${seed}: ${mine.spots.length} treasure spots of every kind (${[...kinds].join(', ')})`);
  check(mine.spots.every((s) => besideOpen(s.i)), `city ${seed}: every treasure spot can be reached from the pad`);
  check(mine.monsters.length >= 30 && mine.monsters.every((r) => reachCell(r.y * W + r.x)), `city ${seed}: all ${mine.monsters.length} creatures stand where the Pallas can reach`);
  check(mine.monsters.some((r) => r.kind === 'spore_brute' && r.guard), `city ${seed}: a spore-brute guards the vault`);
  // zones by distance: the mean walking distance from the pad grows suburbs < downtown < core
  const sum = [0, 0, 0], n = [0, 0, 0];
  for (let i = 0; i < mine.cells.length; i++) { const d = dist[(Math.floor(i / W) + 1) * m.w + (i % W) + 1]; if (d < 0) continue; const z = cityZone(i % W, Math.floor(i / W)); sum[z] += d; n[z]++; }
  check(n.every((k) => k > 100) && sum[0] / n[0] < sum[1] / n[1] && sum[1] / n[1] < sum[2] / n[2], `city ${seed}: zones get further from the pad (${sum.map((v, z) => Math.round(v / n[z])).join(' < ')})`);
  check(mine.monsters.filter((r) => r.zone === 2).length > mine.monsters.filter((r) => r.zone === 0).length, `city ${seed}: more creatures in the core than the suburbs`);
  // safe spots (camps): 2-4, spread by zone, one near the pad, on reachable cleared ground, no creature starts near one
  const camps = mine.camps || [];
  check(camps.length >= 2 && camps.length <= 4 && camps.some((c) => c.zone === 0 && Math.hypot(c.x - CITY_PAD[0], c.y - CITY_PAD[1]) < 34) && new Set(camps.map((c) => c.zone)).size === camps.length, `city ${seed}: ${camps.length} safe spots, one per zone, one near the pad`);
  check(camps.every((c) => reachCell(c.y * W + c.x) && !mine.haz[c.y * W + c.x] && mine.cells[c.y * W + c.x] === 0), `city ${seed}: every safe spot is reachable cleared ground with no gas`);
  check(mine.monsters.every((r) => camps.every((c) => Math.hypot(r.x - c.x, r.y - c.y) >= 3)), `city ${seed}: no creature starts inside a safe spot`);
  check(m.at(Math.floor(m.start[0]), Math.floor(m.start[1])) === 'm' && m.g.includes('t') && m.g.includes('n') && m.props.filter((p) => p.kind === 'ruin_tower').length >= 30, `city ${seed}: streets, toxic pools, overgrowth and towers`);
}
// the belt: one long map built from the sim's grid, the pad at the south, a marker buoy pair and signs on every sector line
for (const seed of [1, 7, 31]) {
  const S = newGame({ seed }); S.belt = { seed, gone: {}, reached: 20 }; const mine = enterMine(S, 15, 'belt'), m = ruinsMap(mine);
  check(m.belt && !m.earth && m.w === mine.w + 2 && m.h === mine.h + 2 && m.at(0, 5) === 'x' && m.at(5, 5) === 'v', `belt ${seed}: a dust lane inside a border`);
  check(!m.solid(m.start[0], m.start[1]) && m.props.some((p) => p.act === 'liftup' && Math.floor(p.x) === Math.floor(m.start[0])), `belt ${seed}: the launch pad is where Sato starts`);
  check(m.props.filter((p) => p.kind === 'sector_buoy').length === 2 * 19 && m.props.filter((p) => p.kind === 'sector_sign').length === 2 * 19, `belt ${seed}: buoys and signs on all 19 sector lines`);
  check(mine.marks.every((k) => m.props.some((p) => p.kind === k.kind && p.mark === k.kind && story.BELT.marks[k.kind])), `belt ${seed}: every landmark has a sign with words`);
  check(m.name === 'The belt, sector 15' && mine.start === 15, `belt ${seed}: named for the sector`);
}
// Eden Central's school, church and safety depot; the Arrivals hall; the orbital elevator (2026-11-19)
for (const [kind, room] of [['school', 'school'], ['church', 'church'], ['safety_depot', 'depot'], ['arrivals', 'arrivals']]) {
  const b = maps.central.buildings.find((x) => x.kind === kind); check(!!b && b.to && b.to.map === room && !!maps[room] && maps[room].indoor, `Eden Central has the ${kind}, with its interior ${room}`);
}
for (const k of ['school', 'church', 'safety_depot']) { const b = maps.central.buildings.find((x) => x.kind === k); check(b && b.d > b.w, `${k}: deeper than wide (its door is on a short end)`); }
check(maps.central.areas.some((a) => a[0] === 'School') && maps.central.areas.some((a) => a[0] === 'Church') && maps.central.areas.some((a) => a[0] === 'Safety depot'), 'the map names the new buildings');
const ah = maps.arrivals;
check(ah.at(3, 3) === 'd' && ah.props.some((p) => p.act === 'shuttle') && ah.props.some((p) => p.sign === 'central.arrivals') && ah.props.some((p) => p.sign === 'central.dock'), 'the Arrivals hall: deck floor, the courier desk books the shuttle, both signs');
check(!ah.props.some((p) => ['noticeboard', 'bench', 'desk', 'rug', 'market_stall'].includes(p.kind)), 'no village furniture in the Arrivals hall');
check(maps.church.props.some((p) => p.act === 'candles') && maps.church.props.filter((p) => p.kind === 'pew').length >= 4 && maps.church.props.some((p) => p.kind === 'stained_glass'), 'the church: candles, pews, stained glass');
check(maps.depot.props.some((p) => p.kind === 'lockers') && maps.depot.props.some((p) => p.kind === 'rescue_drone') && maps.depot.props.some((p) => p.sign === 'depot.map'), 'the depot: lockers, drones, the deck map');
check(maps.school.props.filter((p) => p.kind === 'school_desk').length >= 6 && maps.school.props.some((p) => p.kind === 'blackboard') && maps.school.props.some((p) => p.kind === 'cubbies'), 'the school: small desks, a blackboard, cubbies');
const el = maps.hill.buildings.find((b) => b.kind === 'orbital_elevator');
check(el && el.to.map === 'hangar' && el.height >= 8 && !maps.hill.buildings.some((b) => b.kind === 'lift'), 'the orbital elevator replaces the Descent and goes to the hangar');
for (const s of ['central.school', 'central.church', 'central.depot', 'school.board', 'school.cubbies', 'depot.map']) check(typeof story.SIGNS[s] === 'string' && story.SIGNS[s].length > 40, `sign ${s} has words`);
// Market Lane and the bigger farm (2026-11-19): both maps grew east; everything from before keeps its place
{
  const F = maps.farm, V = maps.village;
  check(F.w === 64 && F.h === 34 && V.w === 96 && V.h === 52, `the farm is 64×34 and Willowfall 96×52 (${F.w}×${F.h}, ${V.w}×${V.h})`);
  check(F.field.x === 3 && F.field.y === 11 && F.pasture.x === 26 && F.pasture.y === 12 && F.at(28, 24) === 'w' && F.at(3, 11) === 'f', 'the old field, pasture and pond are where they were');
  const door = (m, map) => m.doors.find((d) => d.to.map === map);
  check(door(F, 'house').x === 6 && door(F, 'house').y === 7 && door(F, 'coop').x === 16 && door(F, 'barn').x === 24 && door(F, 'greenhouse').x === 37, 'the farm doors are where they were');
  check(F.exits.some((e) => e.x0 === 21 && e.y0 === 33 && e.to.map === 'village') && F.exits.some((e) => e.x0 === F.w - 1 && e.y0 === 8 && e.to.map === 'hill'), 'the farm exits: the village gate where it was, the hill road at the east edge');
  check(F.at(F.w - 1, 8) === 'p' && F.at(F.w - 1, 9) === 'p' && !F.props.some((p) => p.kind !== 'nothing' && p.x >= 43 && p.y >= 8 && p.y <= 9), 'the hill road runs clear to the farm\'s east edge');
  { const H = maps.hill; check(H.exits.some((e) => e.to.map === 'farm' && e.to.x > F.w - 3), 'coming back from the hill lands at the farm\'s east edge'); }
  check(JSON.stringify(F.spots['farm.porch']) === '[7.5,8.4]' && JSON.stringify(F.spots['farm.pond']) === '[26.4,25.5]' && JSON.stringify(V.spots['village.square']) === '[31.5,19.6]' && JSON.stringify(V.spots['village.lift']) === '[56.5,13.7]', 'old spots keep their coordinates');
  check(door(V, 'store').x === 17 && door(V, 'store').y === 7 && door(V, 'cafe').x === 45 && door(V, 'ranch').x === 7 && door(V, 'library').x === 49 && V.exits.some((e) => e.x0 === 31 && e.y0 === 0), 'the village doors and exit are where they were');
  check(F.props.filter((p) => p.kind === 'nothing').every((p) => !p.solid) && V.props.filter((p) => p.kind === 'nothing').every((p) => !p.solid), 'cleared props stay in the list as harmless placeholders (prop indices keep their meaning)');
  const E = F.eastField;
  check(E && E.id === 'east' && E.w === 12 && E.h === 10 && F.fields.length === 2 && [...Array(E.h).keys()].every((y) => [...Array(E.w).keys()].every((x) => F.at(E.x + x, E.y + y) === 'f')), 'the East Terrace field is soil, 12 by 10');
  check(!(E.x < F.field.x + F.field.w && E.x + E.w > F.field.x && E.y < F.field.y + F.field.h && E.y + E.h > F.field.y), 'the two fields do not overlap');
  const fs = reach(F, 6.5, 8.5); check(near(fs, E.x, E.y) && near(fs, E.x + E.w - 1, E.y + E.h - 1), 'the East Terrace can be reached from the farmhouse');
  check(door(F, 'fold') && door(F, 'fold').lock === 'fold' && maps.fold.props.some((p) => p.act === 'feedfold') && maps.fold.beasts.join() === 'goat,sheep', 'the fold: locked until mended, a trough, goats and sheep');
  check(door(F, 'duckhouse') && door(F, 'duckhouse').lock === 'duckhouse' && maps.duckhouse.props.some((p) => p.act === 'duckeggs') && maps.duckhouse.props.some((p) => p.act === 'feedduck'), 'the duck house: a nest box and a feeder');
  const P = F.duckPond; check(P && F.at(P[0], P[1]) === 'w' && F.at(P[2], P[3]) === 'w', 'the duck pond is water');
  for (const [kind, room, shop] of [['bakery', 'bakery', 'bakery'], ['tailor', 'tailor', 'tailor'], ['seedhouse', 'florist', 'florist'], ['garage', 'garage', 'garage'], ['radio_station', 'radio', 'radio']]) {
    const b = V.buildings.find((x) => x.kind === kind);
    check(b && b.x >= 64 && b.to.map === room && maps[room] && maps[room].indoor && maps[room].spots[room + '.counter'] && maps[room].props.some((p) => p.act === 'counter'), `Market Lane has the ${kind}, with ${room}.counter behind a counter`);
    check(story.NPCS[Object.keys(story.NPCS).find((id) => story.NPCS[id].shop === shop)], `somebody keeps the ${shop}`);
  }
  check(V.buildings.filter((b) => b.x >= 64 && b.kind.startsWith('cottage')).length === 5 && V.props.filter((p) => p.act === 'house' && /^home_/.test(p.house)).every((p) => typeof CENTRAL_HOUSES[p.house] === 'string'), 'five Lane cottages, each with a note on the door');
  check(V.at(80, 27) === 'w' && V.at(76, 28) === 'k' && V.at(70, 8) === 'c' && V.at(70, 17) === 'p', 'the river runs on east under the Mill Bridge; Market Street and the cross street run on into the Lane');
  check(V.areas.some((a) => a[0] === 'Market Lane') && F.areas.some((a) => a[0] === 'East Terrace'), 'the map names the new districts');
  check(maps.cafe.spots['cafe.stage'] && !maps.cafe.solid(...maps.cafe.spots['cafe.stage']), 'the Hangar has a corner stage for Vesna');
  for (const s of ['village.lane', 'village.bakeryfront', 'village.millbridge', 'village.trialbeds', 'farm.east']) check(typeof story.SIGNS[s] === 'string' && story.SIGNS[s].length > 40, `sign ${s} has words`);
}
// the farmhouse bed is for sleeping; only the catacomb beds (numbered) grow mushrooms (2026-11-19: the two once got mixed up)
{ const all = allMaps(); const hb = all.house.props.find((p) => p.act === 'bed'); check(hb && hb.bed == null, 'the farmhouse bed has no catacomb bed number');
  check(all.lower.props.filter((p) => p.act === 'bed').every((p) => Number.isInteger(p.bed)), 'every catacomb growing bed is numbered');
  check(/p\.act === 'bed' && p\.bed != null\) return bedProbe/.test(readFileSync(new URL('../js/farm/main.js', import.meta.url), 'utf8')), 'only numbered beds go to the mushroom-bed prompt'); }

// people walk (2026-11-19, docs/FARM.md §15): every spot on a map can be walked to from every other, and to every door and exit
{
  const paths = await import('../js/farm/paths.js'); const { lowerState, HOMES } = await import('../js/farm/maps.js');
  const FULL = Object.fromEntries(['ld_lights', 'ld_pumps', 'ld_pump2', 'ld_pump3', 'ld_catacombs', 'ld_enclave', 'ld_rehoused', 'ld_works', 'ld_arena', 'ld_vents', 'ld_vault'].map((k) => [k, true]));
  lowerState(maps.lower, FULL);
  const P = paths.portals(); let pairs = 0;
  for (const m of Object.values(maps)) {
    const spots = (story.SPOTS || []).map((n) => [n, findSpot(n)]).filter(([, a]) => a && a.map === m.id);
    for (const [a, A] of spots) {
      for (const [b, B] of spots) if (a < b) { pairs++; check(paths.distance(m, A.x, A.y, B.x, B.y) < Infinity, `${m.id}: a walk from ${a} to ${b}`); }
      for (const p of P[m.id] || []) check(paths.distance(m, A.x, A.y, p.x, p.y) < Infinity, `${m.id}: a walk from ${a} to the way to ${p.to}`);
    }
  }
  check(pairs > 400, `spot pairs walked (${pairs})`);
  const wp = paths.walkPath(maps.village, 31.5, 19.6, 18.6, 8.6); check(wp && wp.length >= 2 && wp.every(([x, y]) => !maps.village.solid(x, y)), 'a walk across the square keeps to open ground');
  check(Object.keys(HOMES).length >= 24 && Object.values(HOMES).every((h) => maps[h.room] && maps[h.room].indoor && (h.back ? maps[h.room].backTo : maps[h.map].doors.some((d) => d.home === h.key))), 'every home has a room and a way in');
  check(Object.values(HOMES).every((h) => (P[h.room] || []).some((p) => p.to === h.map) && (P[h.map] || []).some((p) => p.to === h.room)), 'people can walk in and out of every home');
  // a whole day for everybody, each weekday, early and late in the story: every move between two places has a walk
  const ids = Object.keys(story.NPCS).filter((k) => k !== 'sato');
  const MID = Object.fromEntries(['ld_lights', 'ld_pumps', 'ld_pump2', 'ld_pump3', 'ld_catacombs', 'ld_enclave'].map((k) => [k, true]));
  for (const [flags, year] of [[{}, 1], [MID, 1], [FULL, 2]]) {
    lowerState(maps.lower, flags);
    for (let wd = 0; wd < 7; wd++) for (const weather of ['sun', 'rain']) {
      const sched = (id, m) => { const c = { season: 1, day: 1 + wd, weekday: wd, minute: m, weather, festival: null, year, flags }; const w = story.whereIs(id, c); if (w) return { spot: w.spot, vis: true }; const h = story.homeSpot(id, c); return h ? { spot: h, vis: false } : null; };
      const plan = paths.planDay(ids, sched); let moves = 0, walked = 0;
      for (const id of ids) plan[id].stops.forEach((st, i) => { const pr = plan[id].stops[i - 1]; if (!pr || !pr.at || !st.at || pr.spot === st.spot) return; moves++; if (st.route) walked++; else check(false, `no walk for ${id}: ${pr.spot} → ${st.spot} (wd ${wd}, ${weather}, ${flags.ld_vault ? 'late' : 'early'})`); });
      check(walked === moves && moves > 60, `wd ${wd} ${weather}: ${walked}/${moves} moves walked`);
      for (const id of ids) for (let t = 360; t < 1440; t += 7) { const L = paths.locate(plan, id, t); if (L) { const m = maps[L.map]; check(m && Number.isFinite(L.x) && Number.isFinite(L.y) && !m.solid(L.x, L.y) && (m.at(L.x, L.y) !== 'f' || !L.moving), `${id} is somewhere real, not in a wall or on the soil, at ${t} (${L.map} ${L.x?.toFixed(1)},${L.y?.toFixed(1)})`); if (L.moving) check(!m.posts.some(([px, py, pr]) => Math.hypot(px - L.x, py - L.y) < pr * 0.8), `${id} does not walk through a post at ${t} (${L.map} ${L.x.toFixed(1)},${L.y.toFixed(1)})`); } }
      for (let t = 420; t < 1380; t += 30) { const here = ids.map((id) => [id, paths.locate(plan, id, t)]).filter(([, L]) => L && L.vis && !L.moving); for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++) { const [a, A] = here[i], [b, B] = here[j]; if (A.map === B.map) check(Math.hypot(A.x - B.x, A.y - B.y) > 0.45, `${a} and ${b} do not stand inside each other (${A.map} ${A.x.toFixed(1)},${A.y.toFixed(1)} at ${t})`); } }
      for (const id of ids) for (const st of plan[id].stops) if (st.route && !st.shuffle && paths.DUTY.test(st.spot)) check(st.A <= st.T + 0.01, `${id} reaches ${st.spot} on time (wd ${wd}, ${weather}, ${flags.ld_vault ? 'late' : flags.ld_enclave ? 'middle' : 'early'}: due ${st.T}, arrives ${st.A.toFixed(0)})`);   // every post, shop or not (2026-11-20)
    }
  }
}
// opening-hours signs and mailboxes (2026-11-20)
{
  const { HOURS_SIGNS, MAILBOXES, HOMES, lowerState } = await import('../js/farm/maps.js');
  lowerState(maps.lower, Object.fromEntries(['ld_lights', 'ld_pumps', 'ld_pump2', 'ld_pump3', 'ld_catacombs', 'ld_enclave', 'ld_works'].map((k) => [k, true])));   // the whole deck open
  for (const place of Object.keys(story.PLACES)) {
    const sg = HOURS_SIGNS.find((q) => q.place === place); check(!!sg, `${place} has an opening-hours sign`); if (!sg) continue;
    const m = maps[sg.map], st = m.start || [m.exitTile[0] + 0.5, m.exitTile[1] - 0.6];
    check(sg.p.act === 'hours' && near(reach(m, st[0], st[1]), sg.x, sg.y), `${place}: the sign can be reached`);
    check(!m.doors.some((d) => d.x === sg.x && d.y === sg.y) && !m.solid(sg.x, sg.y), `${place}: the sign is not on a doorway`);
    const t = story.hoursSign(place); check(typeof t === 'string' && t.startsWith(story.PLACES[place].name) && t.length < 400, `${place}: the sign has words`);
    if (story.PLACES[place].keeper) check(!t.includes(story.NPCS[story.PLACES[place].keeper].name) || place === 'undercroft', `${place}: the sign names the place, not who runs it`);
  }
  check(/Sun closed/.test(story.hoursSign('store')) && /Thu closed/.test(story.hoursSign('ranch')) && /Wed closed/.test(story.hoursSign('workshop')) && /Mon closed/.test(story.hoursSign('library')) && /10:00–22:00/.test(story.hoursSign('cafe')), 'the hours come from the schedules, closed days and all');
  for (const H of Object.values(HOMES)) {
    const mb = MAILBOXES.find((q) => q.home === H.key); check(!!mb, `${H.label} has a mailbox`); if (!mb) continue;
    const m = maps[mb.map], st = m.start || [m.exitTile[0] + 0.5, m.exitTile[1] - 0.6];
    check(mb.p.act === 'mail' && near(reach(m, st[0], st[1]), mb.x, mb.y) && Math.abs(mb.x - H.x) + Math.abs(mb.y - H.y) <= 3, `${H.label}: the mailbox is by the door and can be reached`);
    check(!m.doors.some((d) => d.x === mb.x && d.y === mb.y), `${H.label}: the mailbox is not on a doorway`);
  }
  lowerState(maps.lower, Object.fromEntries(['ld_lights', 'ld_pumps', 'ld_pump2', 'ld_pump3', 'ld_catacombs', 'ld_enclave', 'ld_works'].map((k) => [k, true])));
  const paths = await import('../js/farm/paths.js');
  for (const x of [...HOURS_SIGNS, ...MAILBOXES]) { const m = maps[x.map], d = m.doors.length ? m.doors.reduce((a, q) => (Math.hypot(q.x - x.x, q.y - x.y) < Math.hypot(a.x - x.x, a.y - x.y) ? q : a)) : null; if (d && Math.hypot(d.x - x.x, d.y - x.y) < 4) { const st = m.start || [m.exitTile[0] + 0.5, m.exitTile[1] - 0.6]; check(paths.distance(m, d.x + 0.5, d.y + 0.5, st[0], st[1]) < Infinity, `${x.map}: the door at ${d.x},${d.y} is still open to walkers beside the ${x.place || x.home} ${x.place ? 'sign' : 'mailbox'}`); } }
  // 2026-12-31 invariant: no conditional prop in lower() may bake solid:true into map.block[] (prevents invisible walls)
  for (const p of maps.lower.props) {
    if (p.when) check(p.solid === false, `lower prop ${p.kind} at (${p.x},${p.y}) with when:${p.when} must not have static solid:true`);
  }
}
console.log(failures ? `${failures} of ${checks} checks failed` : `farm-maps: all ${checks} checks passed`);
process.exit(failures ? 1 : 0);
