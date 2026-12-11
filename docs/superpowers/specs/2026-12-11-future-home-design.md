# Sato's farmhouse grows into a future home: design

Owner, 2026-12-11: "build sato's farmhouse to make it eventually more futurist. for now, it look like an ordinary farm
house and a significant improvements can be made once the game progress. see the space colony game for ideas." Then:
"new homes come with more functions, say solar homestead allow sato to charge many batteries at home, smart house can
have robots to help cooking automatically, hydrohome will come with an extra glasshouse, eden villa will have
observation deck for more stamina and a garage will let sato to fly to mine/earth directly", the weather dome ("sick
and a huge advantage; it will make the greenhouse obsolete too; sato can sell the greenhouse afterward"), built by
"the professor or his student, or both".

## Why

The game feels aimless in the middle. The farmhouse looks the same from day one to the end, and its upgrades are all
homely. A line of five homes, each a visible milestone with real new abilities, gives a long-term goal that grows with
the chapters.

## The path (`state.flags.home_lv`, 1 to 5; `sim.homeLevel`)

| Lv | Home | Built by | Needs | Cost | Does |
|---|---|---|---|---|---|
| 1 | Farmhouse | | | | as now |
| 2 | Solar homestead | Ruess | chapter 2 done | 12,000 cr, 40 lumber, 6 copper, 4 silica | **battery wall**: 12 batteries, all charged every night in any weather |
| 3 | Smart house | Tika | lv 2, chapter 3 done, kitchen refit | 20,000 cr, 6 alloy, 4 copper | **kitchen robot**: up to three standing orders (dish × n) cooked every night from the fridge into the fridge (then the storage box) |
| 4 | Hydro home | Ruess | lv 3, chapter 4 done | 30,000 cr, 80 lumber, 8 silica, 4 alloy | **second glasshouse** (10 × 6, any season) on the farm's south-west corner |
| 5 | Eden villa | Ruess and Tika | lv 4, chapter 5 done | 60,000 cr, 10 alloy, 3 star-metal, 10 silica | **observation deck** (+50 stamina once a day), **Pallas garage** (fly from the farm straight to the belt, any start sector reached, or the Old World, free; home again to the farm), **weather dome** (the farm field and the East Terrace grow anything in any season, no crop dies with the season; storms no longer stop the chargers or the solar yard) |

* Every stage keeps everything bought before; each adds home comfort (+3 a stage).
* After the dome Ruess buys back the greenhouse and the second glasshouse (half of what each cost; crops still in
  them go to the rucksack, then the storage box, or are lost if both are full, and the shop line says so). A sold
  greenhouse stays sold; the goal "Repair the greenhouse" stays done.
* A new chapter 6 goal, "Build the Eden villa", so the HUD points at the next home.
* The look: each stage adds code-built pieces to the farmhouse (solar roof and battery wall; sensor mast and lit
  trim; glasshouse; glass dome on the roof, deck rail, garage and a dome over the fields). Painted textures from Pod B
  Studio can replace the plain colours later (not part of this change).

## Approaches considered

1. **One upgrade line, each stage one purchase (chosen).** Clear milestones, simple to explain, matches the owner's
   list stage by stage.
2. Stages unlock a menu of separate modules bought one by one. More choice, but more shopping and weaker milestones.
3. A new 3D house model per stage. Best look, but Pod B makes pictures and clips only, no 3D models.

## Left to the builder

Exact positions, prices tuning, messages, the shapes of the code-built pieces.

## Rulings made while brainstorming (owner said "go ahead" before these were confirmed)

* The stage-4 glasshouse stays even though the dome later makes it unnecessary; it carries the middle game and sells
  back afterwards.
* Gating is one chapter per stage (2→ch 2, 3→ch 3, 4→ch 4, 5→ch 5).
* The kitchen robot cooks from the fridge only (not the rucksack) and into the fridge, so nothing is taken from Sato's
  pockets in the night.
