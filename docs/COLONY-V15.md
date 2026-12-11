# Earthlight Space Colony Rebuild: version 15, growth that feels rewarding

The owner (2026-12-11), on the late game: "The incentive to grow is reduced". Their fun is "building new things and the beautiful graphics, the SimCity-like feeling".

So Eden now earns a **rank** as it grows. Each rank brings:
- a moment with Ruess, Sato or the General;
- a small bonus that is kept for good;
- the title in the top bar;
- a new set of city-beautification pieces to place and look at.

The view also gains some cheap ambient life. New data is tagged `ver: 15`: 9 buildings and no techs.

## 1. City ranks (js/colony/ranks.js, new)

| Rank | Colonists | Speaker | Bonus (kept for good) | Unlocks (Beautify tab) |
|---|---|---|---|---|
| Settlement | 0 | | | |
| **Town** | 1,000 | Ruess | **+1 construction crew** (`rules.crewsOf`) | Boulevard, Fountain Square, Statue of the General |
| **City** | 5,000 | Sato | **tourism ×1.15** (a "Eden is a City" part in `tourismOf`) | Grand Plaza, Park Dome, Canal Waterfront |
| **Metropolis** | 10,000 | the General | **Market sales ×1.1** (`rules.sell`) | Glass Sky-bridge, Light Tower |
| **Jewel of Orbit** | 20,000 | the General | **+4 happiness** for the whole colony (`rankHappy`, sim.js step 7) | Skyline Crown |

- **Who counts.** The count is Eden's colonists **plus the Hope's** (`state.hope.pop`). The Ark carries Eden's own people down to Earth, so sending them should never feel like shrinking.
- **Kept for good.** A rank once reached is never lost, as with a landmark's requirement. Losing colonists later takes nothing away: neither the title, nor the bonus, nor the pieces.
- **The day.** `ranksDay(state, { say, ask })` runs in sim.js right after the landmarks. When a rank is reached it:
  - records the day (`state.ranks = { at, days }`);
  - pushes the rank's pieces into `state.unlocked`;
  - asks a `rank` event: the title "Eden is a Town", the bonus, the new pieces, and the speaker's line.
- **Old saves.** An old save that is already past several ranks gets one moment, for the highest rank. The lower ranks get a log line each.
- **The event.** The `rank` event is shown like a landmark's moment: a gold window with the speaker's quote. Its kind label is "Eden grows".
- **Top bar.** The `Eden` label beside the day now reads **"Eden · Town"**. Its tooltip gives the count, the next rank and how far along the way Eden is (`rankStatus`).
- **Locked cards.** A locked piece says "Unlocks when Eden becomes a City (5,000 colonists)." (`rankWhy`, used by `buildable`, `placeCheck` and `lockedWhy`). New colonies and `upgradeState` never unlock a piece early: the `!d.rank` guards are in state.js and rules.js.

## 2. The pieces (data/buildings.js, category `beauty`, "Beautify")

New data fields:
- `rank`: the rank that unlocks the piece;
- `beauty: { value, radius }`: land value around it;
- `tour`: tourism attraction.

| Piece | Rank | Size | Cost | Effect |
|---|---|---|---|---|
| **Boulevard** | Town | road | 40 cr, 3 parts a tile | a road in every way (it is a `road` at level 2); land value **+6 within 2 tiles**; tourism 0.2 a tile |
| **Fountain Square** | Town | 2×2 | 900 / 50 | service 3 within 9; park 3; value +6 (r 6); tourism 3 |
| **Statue of the General** | Town | 2×2 | 1,200 / 80 | service 3 within 12; value +5 (r 8); tourism 5 |
| **Grand Plaza** | City | 4×4 | 4,000 / 250 | service 10 within 22; park 8; leisure 2; value +10 (r 10); tourism 8 |
| **Park Dome** | City | 3×3 | 2,600 / 180 | park 10 within 12; 40 air a day; value +6 (r 8); tourism 6 |
| **Canal Waterfront** | City | 2×2, beside the river or a lake | 1,400 / 90 | service 3 within 8; leisure 2; value +8 (r 6); tourism 6 |
| **Glass Sky-bridge** | Metropolis | 1×1 | 1,500 / 120 / 40 alloy | service 2 within 6; value +8 (r 6); tourism 3; glass bridges to up to two tall neighbours |
| **Light Tower** | Metropolis | 2×2 | 5,000 / 300 / 150 alloy | service 4 within 18; value +8 (r 14); tourism 12 |
| **Skyline Crown** | Jewel | 3×3 | 12,000 / 800 / 400 alloy | service 6 within 28; value +12 (r 18); tourism 25 |

**How the effects add up:**
- **Land value** (landvalue.js). The `beauty` values in reach are summed and capped at **+20** (`LV.beautyMax`); the reasons show "Beautified (…)". A Boulevard within 2 tiles adds **+6** ("A Boulevard nearby").
- **Happiness.** There are two new service kinds, **Squares and statues** (Fountain Square, Statue, Grand Plaza, Waterfront) and **The skyline** (Sky-bridge, Light Tower, Skyline Crown). The best piece of each kind counts, so the pieces never stack without end.
  - `SERVICE_KINDS` entries may now list several `keys`, read through `rules.ofKind`.
  - sim.js and landvalue.js use it.
- **Tourism** (tourism.js). A new part, **"The city beautiful"**, sums the pieces' `tour` and the Boulevard tiles, up to 40.
- **The Canal Waterfront** needs water beside it. `adj` may now be a list (`['river', 'lake']`), and its refusal says "beside the artificial river or a lake".

**The Boulevard** is laid with the road tool's two clicks, from the Beautify tab:
- `rules.planRoad(…, blvd)` and `buildRoad(…, blvd)`:
  - a plain road on the line is upgraded in place to level 2;
  - empty tiles get a new road at level 2;
  - a Boulevard already there counts as built.
- `build(state, 'boulevard', x, y)` lays one tile. `placeCheck` explains "This is a Boulevard already.".
- Network, movers, minimap and districts all see `key: 'road'`, so a Boulevard is a road everywhere.
- The inspector of a road shows a **Boulevard** line.

## 3. 3D

**Kits** (view3d/kits.js). Nine new kits, all with GLOW parts that come into their own at night:
- **Fountain Square**: a three-tiered fountain lit from below, trees, benches, lamps.
- **Statue of the General**: the General in bronze in a greatcoat, one hand raised, on a stepped plinth; floodlights, cypresses and a faint light column.
- **Grand Plaza**: patterned paving; a colonnade with a gold band; a clock tower with a lit face; a long reflecting pool; two fountains; three cafés with striped awnings; rows of trees and lamps.
- **Park Dome**: a meadow, pond and trees under a see-through glass dome with eight white ribs and glowing rings.
- **Canal Waterfront**: steps down to the water, a boardwalk, two cafés, a string of coloured lanterns, a boat at a pier.
- **Glass Sky-bridge**: a glass lift tower with lit floor bands.
- **Light Tower** (7.5 tiles tall): a white tower ringed with alternating warm and cyan light bands, a gold-framed lantern and a beam.
- **Skyline Crown** (10.8 tiles, the tallest kit in Eden outside the wonders): a glass tower with gold fins, a ring of light, a crown of gold spikes and a spire.
- **Boulevard**: the placement ghost only.

**Boulevards** (view.js `syncRoads`) are drawn with the roads, in the same instanced meshes:
- a lighter asphalt and pale stone kerbs;
- a green median with a tree on every other tile (one new instanced mesh, `boulevard-trees`);
- lamps on **both** kerbs every other tile, with their pools of light at night.

**More life** (view3d/citylife.js, new; `view.debug.cityLife.stats()`). Fixed instanced pools are made once. `refresh` runs only when the buildings change (`buildVersion`), the population passes a step of 2,500, or the birds return. `update(dt, night)` writes the matrices in place with no allocation.

| Mover | Count | What it does |
|---|---|---|
| **Boulevard traffic** | up to 72 cars | 1–3 cars ping-pong on each straight stretch of 3+ Boulevard tiles, keeping to a lane. At night, a white headlight glow and a long red tail-light trail (additive, faded by the day-and-night clock). |
| **Liners at the dock** | one per 2,500 colonists, up to 6 | They come in from beyond the nearest map edge, settle on pads around the dock, wait with their engines low and leave again, each on its own ~34 s cycle at ×1. |
| **Birds** | up to 6 flocks of 7 | Once the birds are back (gardens.js wildlife `birds`), flocks wheel over the greenest parks (park ≥ 3; at least 10 tiles apart) with flapping wings. |
| **Sky-bridges** | | Glass tubes with lit floors run from each Glass Sky-bridge to up to two buildings within 6 tiles that stand 2.4+ tiles tall, plus a second, lower tube to those over 3.6. |

- **Guarded.** It runs under the view's `guard('city life')` (refresh and frame alike), so a failure stops only this part.
- **Earth.** On the Hope's deck the module draws nothing.

## 4. Interface, art, help

- **Beautify tab.** It is pink (`CAT_COLOR.beauty`).
- **Top bar.** The rank label sits beside the day.
- **How to play.** A new section, **Growing Eden** (`help-growing`), covers the ranks, their bonuses, the pieces and the new life in the view.
- **Card art.** There are 9 new slots (`card/<key>`, art.js SLOTS). Their prompts are in `tools/art/colony/prompts/card-<key>.txt`, written but not generated.

## 5. Tests and files

- **New:** `tests/colony-ranks.mjs`, 49 checks. It covers:
  - the data, kits (distinct, lit, the Crown the tallest), art and help;
  - the pieces being locked, the thresholds, the moment and its speaker, and a rank kept after colonists leave;
  - the Hope counting, `rankStatus`, save and load, and an old save's single moment;
  - each bonus (crews, tourism, trade, happiness);
  - the pieces at work: land value, its cap, tourism, happiness, the Waterfront's water;
  - the Boulevard: locked, upgrade, `build`, still a road, land value.
- **Updated:**
  - `tests/colony-sim.mjs`: the build menu is now 104 (`ver: 15` counted);
  - `tests/colony-landmarks.mjs`: the Lantern and the Elevator top the skyline among the buildings other than the rank pieces.
- **Files:**
  - new: `js/colony/ranks.js`, `js/colony/view3d/citylife.js`, `tests/colony-ranks.mjs`, 9 prompts;
  - changed: `data/buildings.js`, `rules.js`, `sim.js`, `state.js`, `landvalue.js`, `tourism.js`, `ui.js`, `main.js`, `art.js`, `view3d/kits.js`, `view3d/view.js`.
