# Earthlight Space Colony Rebuild: version 14, life support at scale

The owner (2026-12-11), on the late game: "the basics is limiting and i kept building tonnes of big farms and air and water facilities."

So life support now scales up instead of out. A 20,000-colonist Eden needs a handful of great structures, not a sea of farms. Everything here is tagged `ver: 14` in the data.

## 1. Upgrades in place (data/buildings.js `LS_LEVELS`, rules.upgrade)

The Vertical Farm, the Water Works and the Atmosphere Processor each get two more levels on the same 3×3 footprint. They are bought from the building's panel like any other upgrade.

| | Level 1 | Level 2 (Stacked Life Support) | Level 3 (Eden-scale Life Support) |
|---|---|---|---|
| Vertical Farm | 800 food for 120 water | **Deep-Tray Farm**: 1,600 food for 240 water | **Agri-Spire**: 2,400 food for 360 water |
| Water Works | 1,800 water | **Reclamation Plant**: 3,600 | **Aquifer Tower**: 5,400 |
| Atmosphere Processor | 1,800 air for 150 water | **Electrolysis Hall**: 3,600 for 300 water | **Sky Lung**: 5,400 for 450 water |
| Upgrade cost | | 4,000 cr, 300 parts, 120 alloy, 12 days | 7,000 cr, 500 parts, 300 alloy, 14 days |
| Power, jobs, upkeep | base | ×1.75, ×1.5, ×1.6 | ×2.5, ×2, ×2.2 |

- A level carries `upTech`. `rules.upgrade` refuses with "Research … first." until that tech is known, and the inspector's **Next level** line says the same.
- At level 3 the next level is the merged one (`mega: 4`). It is never bought, so `upgrade` explains how to merge instead.
- Power, jobs and upkeep grow more slowly than output. Building up saves power and staff as well as floor.
- **Working while upgrading** (version 17, docs/COLONY-V17.md §2). A life-support plant (these three, and any other food, water, air or power producer with paid levels, such as the Solar Array) keeps working at its current level while the crews build the next one. It switches to the new level when the work is finished. Other buildings still stop while they are upgraded.

## 2. Megastructures (network.js megaDay, generalised)

The quads' merging code (docs/COLONY-V11.md §4) now covers these three plants too. `MEGA.life` lists them, and the code reads the footprint size (3) from the data instead of assuming 2.

- **Four at level 3 in a square** merge: a 6×6 block of four 3×3 plants, aligned edge to edge. Pairs never merge for life support.
- Each member moves to level 4 and carries `b.mega = { lead, n: 4, x, y, w: 6, h: 6 }`, as quads do.

| Four of | Merge into | Each member makes | The four together |
|---|---|---|---|
| Agri-Spires | **Biosphere Ring** | 3,600 food for 360 water | **14,400 food** |
| Aquifer Towers | **Hydro Spire** | 8,100 water | **32,400 water** |
| Sky Lungs | **Breath of Eden** | 8,100 air for 450 water | **32,400 air** |

- **Output** is the four's sum ×1.5 (`LIFE_MEGA`). Water use stays the same as the four plants'. Power, jobs and upkeep stay at level 3.
- **Area perk.** A merged member has `service: 4` within 14 tiles. The three plants are in `SERVICE_KINDS` (labels Biosphere Ring, Hydro Spire, Breath of Eden, flag `life`), so homes in range get +4 happiness. Land value rises the same way, since landvalue.js already counts services in reach. The sim counts the plants only once merged.
- **The moment.** A loud log line, which pauses the game and toasts like the quads' merges: "Four Agri-Spires have joined into a Biosphere Ring: 14,400 food a day, and the homes around it are glad of it."
- **Split.**
  - At once if a member is moved or demolished (`megaBreak`, unchanged).
  - After 30 days if a member is out of action, that is, switched off or damaged. These plants have no growth needs to fail.
- **Inspector.**
  - A merged member shows a **Megastructure** line.
  - A level 3 plant shows a **Top level** line that explains the square.
  - Levels 1–2 show a **Next level** line with the output and the tech it waits on.
- **3D** (`view3d/kits.js`). Kits rise with the level:
  - Vertical Farm 4.2 → 5.8 → 7.9 tiles: more floors, glass side wings, a glass crown;
  - Water Works 1.9 → 3.1 → 5.2: condensers stacked two high, then a ringed water tower with a falling curtain;
  - Atmosphere Processor 3.5 → 3.9 → 6.8: an extra storey, then a ringed tower under a vapour dome.
- **The megastructures** are drawn by the lead over the 6×6 block; the other members draw nothing (`lifeMegaKit`):
  - **Biosphere Ring** (9.9 tiles): a green-glass ring of farm terraces on pylons round a domed forest, four farm towers at the corners;
  - **Hydro Spire** (13.1): a tapering ringed spire, curtains of water into four round pools;
  - **Breath of Eden** (10.4): a tree of a tower, five scrubber stacks under a canopy of vapour domes.

## 3. Closed loops (js/colony/lifesupport.js, new; sim.js step 6)

**Techs** (life branch):

| Tech | Cost | Needs | Does |
|---|---|---|---|
| Stacked Life Support | 600 | Vertical Farms, Water Works, Atmosphere Processors | level 2 |
| Eden-scale Life Support | 1,000 | Stacked Life Support, Arcologies | level 3, and so the megastructures |
| Closed-loop Kitchens | 500 | Stacked Life Support | food per colonist **×0.85** |
| Total Water Recovery | 500 | Stacked Life Support | water per colonist **×0.88** |
| Bioregenerative Air | 500 | Stacked Life Support | air per colonist **×0.88** |

- The cuts are `need` effects, read through `techEffect`, so several on one good multiply together.
- **Recycling homes.**
  - An Arcology's residents need **20%** less water and air.
  - The Spin-Gravity Ring's residents need **25%** less.
  - Residents are a home's beds × min(1, colonists ÷ beds).
- **Garden District at tier 3** (75% built to fit): every home in its chamber needs **20%** less air. This is on top of an Arcology's own share, not counted twice. The district's bonus text says so at tier 3.
- **`colonistNeed(state)`** gives `{ food, water, air }`: (colonists − saved at home) × the tech cuts. The difficulty, rationing and the chambers' leaks are applied after it, as before.
- The needs step of `sim.js`, and the resource tooltip's "colonists eat / drink / breathe", read it.
- `homeSavings` explains the saving source by source.

## 4. 20,000 colonists: before and after (`tests/colony-lifesupport.mjs`)

The plan counts the fewest plants that cover the need on Normal, the plants' own water included. It assumes the conservative case: no Arcologies, no Ring and no Garden District. Both plans are then run in the real `dayTick` for a day from empty stores, and both keep 20,000 fed, watered and breathing.

| | Need (food / water / air) | Farms | Water | Air | **Plants** |
|---|---|---|---|---|---|
| Before (level 1, no loops) | 20,000 / 20,000 / 20,011 | 25 | 14 | 12 | **51** |
| After (all v14 techs) | 17,000 / 17,600 / 17,611 | 6: a Biosphere Ring and 2 Agri-Spires | 4: a Hydro Spire | 4: the Breath of Eden | **14** |

With Arcology homes (20% less water and air) the after case has room to spare. On Easy (needs ×0.8), one Biosphere Ring alone feeds 20,000.

## 5. Interface, art, tests, files

- **How to play** has a new section, "Life support at scale": the upgrades, the squares, the loops, the recycling homes and the 20k sum.
- **Card art.** There are 9 new slots in `js/colony/art.js`, with prompts in `tools/art/colony/prompts/card-lvl-<name>.txt`:
  - `lvl-deep-tray-farm`, `lvl-agri-spire`, `lvl-biosphere-ring`;
  - `lvl-reclamation-plant`, `lvl-aquifer-tower`, `lvl-hydro-spire`;
  - `lvl-electrolysis-hall`, `lvl-sky-lung`, `lvl-breath-of-eden`.

  **No images were generated**: xAI was not called. The inspector falls back to the building's own card (`ui.levelCard`).
- **Tests.**
  - New: `tests/colony-lifesupport.mjs` covers the data, kits, slots and help; upgrades (gated, paid, ×2/×3 in a day of the sim); merge and split (demolish, move, 30 days off); pairs and mixed squares not merging; the area perk; save and load; the tech cuts and their product; recycling homes; the Garden District; and the 20k count.
  - Updated: `tests/colony-v2.mjs` now expects 56 techs.
- **Files.**
  - New: `js/colony/lifesupport.js`, `tests/colony-lifesupport.mjs`, the 9 prompts, this document.
  - Changed: `js/colony/data/buildings.js`, `data/tech.js`, `network.js`, `rules.js`, `sim.js`, `districts.js`, `ui.js`, `art.js`, `view3d/kits.js`.
