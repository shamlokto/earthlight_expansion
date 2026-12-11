# Earthlight Space Colony Rebuild: version 17, auto-supply and the Colony Overview

The owner (2026-12-11) wants the late game to be about designing the city, not chores: "i kept building tonnes of big farms and air and water facilities". Version 14 made life support scale up (upgrades, megastructures, closed loops). This is the last part of that plan: the colony can now look after its own life support, and one page shows the whole colony.

## 1. Auto-supply (js/colony/autosupply.js, new; sim.js step 12b)

**Settings › Auto-supply life support**, off by default (`state.options.autoSupply`). When it is on, a toggle for each of food, water, air and power appears under it (`state.options.autoGoods`, all on unless unticked). The Overview has the same main switch.

**When the planners act** (`forecast(state, good)`). The forecast reads yesterday's production and use, adds the Emergency Stores to the stock, and counts what is already being built or upgraded for that good, so the planners never pile up orders for one shortage.

| Condition | Rule | The planners may |
|---|---|---|
| **short** | stores run out within **15 days** (`AUTO.horizon`), or the stores are **thin** (under 8 days of use) and the surplus is under 2% | upgrade, else build |
| **soon** | stores run out within **45 days** (`AUTO.upHorizon`), or the surplus is under **25%** of the use | upgrade only |
| **power** | demand above **90%** of supply | upgrade, else build |

- **At most one action per good every 3 days** (`AUTO.every`).
- **A reserve is always kept: 1,000 credits and 100 parts** (`AUTO.reserve`). Extra goods such as alloy must be in store. If nothing is affordable, the planners do nothing and leave a note, which the advisor shows: "The planners cannot cover the air shortage: an Air Plant needs 280 more credits (a reserve of 1,000 is kept)."
- Nothing happens when auto-supply is off, for a good left out, or once the colony is lost.

**1. An upgrade first** (`bestUpgrade`). A plant is a candidate when:
- it stands finished, switched on, not merged, and is not a home, wonder, landmark or quad;
- its next level has a cost, is not the merged level, and its `upTech` is known;
- the upgrade adds the good;
- what it adds is at least a quarter of the gap (gap = the daily deficit + 10% of the use). An upgrade smaller than that is not worth it; the planners build instead.

An upgrade stops the plant while the crews work on it (12 or 14 days for the big three). So an upgrade is ordered only if the stores, together with the Emergency Stores, can carry the lost output for those days plus two. For power, which is not stored, the job must be at most 2 days long and the rest of the supply must still cover the demand.

Among the candidates the planners pick the lowest cost per unit gained (alloy and parts are weighted). A plant that has a same-kind plant lined up three tiles away, and so could become part of a megastructure square, costs 40% less in that comparison.

**2. Else a new producer** (`buildChoices`, `plannerSpot`). The producers are fixed lists:
- food: Vertical Farm, Hydroponics, Mushroom Wall, Farm Field, Fishery, Orchard;
- water: Water Works, Reclaimer, River Pump, Ice Harvester;
- air: Atmosphere Processor, Air Plant, Gas Scoop, Forest Grove;
- power: Sun Mirror, Geothermal Tap, Induction Collector, Solar Array.

Each must be unlocked. Fusion is left out because it burns helium-3.

- **Which one.** A producer is too big when its output is more than six times the gap **and** more than the colony's whole daily use: a Vertical Farm for sixty colonists only takes their jobs and power. Among the producers that are not too big, the planners take the cheapest one that covers the gap. If none covers it, they take the biggest. If every producer is too big, they take the smallest. The first one that can be afforded and placed is built.
- **Where.** The planners use `rules.findSpot`, so a spot is always legal: the right terrain, deck and zone, inside an **open chamber** for interior buildings, never on anything already standing. Nothing is ever demolished. Each open chamber of each allowed deck is searched, and spots are scored:
  - nearer the homes on that deck is better (or the Command Centre, dock or lift if the deck has no homes);
  - a road beside the spot gives −4;
  - farms and orchards want fertile soil (−6 a fertile tile); everything else stays off it (+4 a fertile tile);
  - a spot over an undiscovered secret site is never used;
  - **toward a megastructure**: a spot three tiles from a plant of the same kind, edge to edge or diagonally, gives −60, plus 15 × that plant's level and 10 for each such neighbour. Four of them in a square, once upgraded to level 3, merge as in version 14.
- **Its building** is ordinary: normal cost, normal construction. It carries `planned: <day>`.

**Every action is logged** (`say('planners', …)`) and kept in `state.autosupply.actions` (the last 20):
- "Planners: Vertical Farm upgrading to Deep-Tray Farm (food short in 9 days)."
- "Planners: Atmosphere Processor ordered in Landfall Quarter (air short in 6 days)."
- "Planners: Solar Array ordered (power short: 20 made, 22 needed)."

**Undo.** The Overview's planner list has **Undo** on each building the planners ordered. It demolishes the building under the normal rules (half back). An upgrade is undone the way any building is: from its panel. **Show me** focuses the building.

The advisor no longer warns about a shortage of a good auto-supply covers unless it is under 5 days away. The planners' notes take that warning's place.

## 2. The Colony Overview (js/colony/overview.js, new, pure; ui.js)

Open it with **O**, or the **▤ Overview** button at the left of the top bar's tools. It opens like the Journal, and on a phone it fills the screen in a single column. Esc, O or × closes it. It redraws once a day while it is open.

| Card | Shows | Buttons |
|---|---|---|
| **Rank** | Eden's rank, a bar to the next rank, and the next rank's bonus | |
| **People** | colonists; homes (free); jobs (unfilled, or without work) | More homes |
| **Happiness** | the value against the ships' threshold, and the three worst factors | Breakdown (the happiness pop) |
| **Life support** | food, water, air and power: made, used, stock/cap, how long it lasts, a trend arrow (▲ ▼ ▶, ±2% of use). With auto-supply on, an **AUTO** badge and the planners' next step ("next: upgrade a Vertical Farm to Deep-Tray Farm") | Show me (build) when auto-supply is off |
| **Stories** | the Reckoning's stage (and days to the attack), the Hope's recovery % and its people, an open distress call, each open petition with its days and reward | Show me (Defence › Raids, Earth, the Star chart sector, the petition's own) |
| **Ready now** | Beautify pieces unlocked (cost, or why not yet); upgrades the colony can afford now, grouped ("3 Vertical Farms → Deep-Tray Farm", life support first); wonders and landmarks whose requirement is met and not yet built; techs ready to study | Show me. Items new since the Overview was last opened are marked **NEW** (`state.flags.ovSeen`) |
| **Planners** | the switch, the planners' notes, and their last 8 actions | Show me, Undo |

`main.js doShow` gains `{ earth: true }` (to the Hope's deck). The T, G, J and X keys close the Overview before opening their panel.

## 3. Tests (tests/colony-autosupply.mjs, new: 40 checks)

- **Off (the default)**: 120 days of a colony left to go short. The planners never build or upgrade anything.
- **On, a growing colony for 200 days.** The script builds only homes. The colony grows from 40 to 286 colonists, and the planners build everything else. On days 10–200 there were **0 days short** of food, water, air or power.
  - About 20 actions, never more than one per good per 3 days.
  - Nothing megaproject-sized for a small colony.
  - Every planned building stands where `placeCheck` allows.
  - Undo demolishes a planned building with half back.
  - Save and load keep the setting and the actions.
- **Upgrades over new buildings.**
  - With a comfortable surplus, nothing happens.
  - When the stores cannot carry a Vertical Farm's 12-day upgrade, the planners build a second farm three tiles from it, toward a Biosphere Ring square.
  - With 20,000 food in store and the surplus gone, they upgrade instead: "Planners: Vertical Farm upgrading to Deep-Tray Farm (…)". No new building is placed, no second action is taken the same day, and the upgrade counts in the forecast.
  - Without Stacked Life Support they build.
- **Reserve.**
  - A Forest Grove that leaves more than 1,000 credits is built.
  - At 1,020 credits nothing is bought, and the advisor says so.
  - The parts reserve holds too.
  - A good left out in Settings is left alone.
- **Choices and spots.** A small gap gets a small producer, a big gap the Vertical Farm. A planned spot is free and in an open chamber.
- **Overview.**
  - Rank and progress.
  - People, the three goods, power and happiness.
  - Ready now, each item with a Show me.
  - New Beautify pieces marked NEW.
  - Stories and the planners.
  - How to play has the new section.

All `tests/colony-*.mjs` pass.

## 4. How to play

A new section, **Auto-supply and the Overview**, comes after Growing Eden: the triggers, upgrade-then-build, where the planners build, the reserve, the log and Undo, and the Overview's cards. The key lists in the help and in Settings include O.

## 5. Files

- **New:** `js/colony/autosupply.js`, `js/colony/overview.js`, `tests/colony-autosupply.mjs`, this document.
- **Changed:**
  - `js/colony/sim.js`: `autoSupplyDay` after the day's stats;
  - `js/colony/goals.js`: the advisor's notes, and quieter shortage warnings for goods the planners cover;
  - `js/colony/ui.js`: the Overview window and button, the Settings switch and per-good toggles, the help section, closing the Overview from the other panels;
  - `js/colony/main.js`: the O key, `{ earth: true }` in Show me;
  - `css/colony.css`: the Overview's styles, phone layout included.

## 6. Known limits

- **Upgrades are rare at large scale.** An upgrade stops a 3×3 plant for 12–14 days. A colony that eats 1,000 food a day out of a 4,800-food store cannot carry a Vertical Farm's 800 a day for that long, so the planners build a second farm, beside the first, instead. With more storage (Granaries, Warehouses, Water Cisterns) or the Emergency Stores, they upgrade, and the squares fill toward a megastructure.
- **Power lags at the very start.** In the 200-day run the colony was never short of power after day 10. Shortages can still happen in the first days, or when homes grow by themselves. Power is not stored, and a Solar Array waits for a free crew like anything else.
