# Future home: plan

Spec: `docs/superpowers/specs/2026-12-11-future-home-design.md`. Tests: `node tests/farm-sim.mjs`,
`node tests/farm-maps.mjs`, `node tests/farm-story.mjs`, `node tests/farm-lint.mjs`. Rules stay pure in `sim.js`; new
tests go in `tests/farm-sim.mjs` as a "future home" block. Comments at the end of a line (farm-lint).

## Task 1: home levels and their purchase
- Test first: a new game is lv 1; stage 2 is not offered before chapter 2's goals are done; with them done, money,
  lumber and ore it is offered at the workshop and buying it sets lv 2; stage 3 at the garage needs lv 2, chapter 3
  and the kitchen; stages 4 and 5 at the workshop; comfort rises 3 a stage; goal `c6_villa` done at lv 5;
  `c2_greenhouse` stays done after the greenhouse is sold.
- Build: `HOME_LEVELS`, `homeLevel`, `chapterDone(state, c)`, offers in `laneShelves` (workshop, garage), comfort,
  goal.

## Task 2: battery wall (lv 2)
- Test: `useWall` puts every empty battery from the rucksack in (up to 12), overnight all are charged in a storm,
  `useWall` then takes the charged ones out; refused below lv 2.
- Build: `state.wall = { slots }`, `WALL_SLOTS = 12`, `useWall`, `wallOvernight` in `sleep`.

## Task 3: kitchen robot (lv 3)
- Test: `setBotOrder` takes up to 3 orders and refuses below lv 3 or a recipe the kitchen cannot make; overnight it
  cooks from the fridge only (rucksack untouched) into the fridge, stops at what the fridge and storage box hold,
  and says what it made.
- Build: `state.kitchenBot = { orders }`, `setBotOrder`, `botOvernight`.

## Task 4: second glasshouse (lv 4)
- Test: field `glasshouse2` exists in old and new saves; it is planted out of season only at lv 4; robots tend it;
  maps: the farm has a `glasshouse2` door and prop, and the `glasshouse2` room has its field.
- Build: `FIELD_SIZES.glasshouse2`, `ensure`, plant/water/harvest locks, `robotsWork` fields, maps.

## Task 5: Eden villa (lv 5)
- Test: `useDeck` +50 once a day; with the dome a summer crop plants in winter on the farm and the East Terrace and
  survives the season change; storms charge the chargers and the yard; `sellGreenhouse` refunds half, empties the
  field into the rucksack and cannot be bought back.
- Build: `domeOn`, plant/sleep/east checks, `chargeOvernight`/`yardOvernight`, workshop sale lines, `useDeck`.

## Task 6: the game (main.js, ui.js, world.js, maps.js)
- Farm props: battery wall, deck ladder, garage, glasshouse2 (decorSolid by flag); house pieces by level; a dome over
  the fields. E actions: wall, deck, garage (launch menu; returns land on the farm), kitchen window robot section.
- Check in the browser with Playwright: each stage bought, each action used, no console errors; screenshots.

## Task 7: docs and merge
- `docs/FARM.md` section; run every test; PR into main.
