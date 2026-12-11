# Earthlight Space Colony Rebuild — version 16: peaceful expeditions and distress calls

The owner (2026-12-11): "the expedition sounds dull and nothing new … you need to send fleet all the time for a little bit
of resources." The children love fighting on the hex battle map. "Some expeditions can become battles. We don't want to
loot anyone but sometimes we have to defend ourselves or save some important people."

So: the Star chart is peaceful by default (exploration, contact, salvage of wrecks nobody owns), belts and comets mine
themselves, and now and then a **distress call** becomes a hand-made hex battle to defend, rescue or escort someone.
The reward is gratitude, not loot.

## 1. Peaceful by default (`js/colony/expeditions.js`)

- **No plunder.** A pirate den gives nothing any more (it was 400 credits and 30 parts a ring): breaking one up is
  self-defence (heat −20, the heat target −5 for good, raids 15% rarer, as before). The texts say so: the den's site
  card, the loot line ("heat −20, fewer raids (nothing is taken)"), the chart's stat ("broken up"), the goal
  (*Break up a pirate den*), How to play. Derelicts and belts are "nobody owns"; outposts are neighbours and traders.
- **Mining routes** (`ROUTE`). Belts and comets are not trips any more (`launchExpedition` refuses them: "a mining route
  now"). `assignRoute(state, sectorId, ids)` puts 1–3 crewed machines (not the General's) on a charted belt or comet;
  they stay out there (`g.away = 'r<routeId>'`: they do not defend Eden, are not repaired, sold or sent elsewhere) and
  the route pays **by itself** every `every[ring − 1]` = **8 / 12 / 16 days**: the old run's haul × `share[n]` =
  **0.5 / 0.8 / 1** for 1 / 2 / 3 machines (a ring-1 belt: 40/64/80 ore and 20/32/40 water; a comet 60/96/120 water and
  15/24/30 air; × ring further out). No trips, no reports, no events. The first assignment surveys the sector (charts the
  ring beyond, as a visit did). `unassignRoute(state, routeId, guardianId?)` brings one machine or all home at once
  (the route closes with its last machine; a machine lost or sold drops off its route). `routeStatus` feeds the panel.
- **State**: `state.expeditions.routes = [{ id, sector, guardians, since, next, paid, cycles }]`, `nextRoute`. Old saves get
  them empty on load; a squadron already bound for a belt in an old save still arrives and comes home with its haul.
- **Interface (Star chart)**: a *Routes* stat; on the chart's home a **Mining routes** list (each route's machines,
  yield, days to the next payment, *Manage*; the belts and comets free to mine); a belt's or comet's card is a route card
  (the yield with 1/2/3 machines, the machines on it with *Call home*, *Close the route*, a picker to add machines,
  *Open the route*). The guard list marks those machines **Mining** ("does not defend Eden").

## 2. Distress calls (`js/colony/distress.js`, pure)

- **When**: once the Star chart has been used (a sector visited or a route opened: `since`), the first call
  **60–90 days** later, then one every **60–90 days** (`DISTRESS.first`, `every`); never two at once, never while a battle
  is being fought; never the same kind twice running. Their own dice (seeded like incidents.js): the main generator is
  untouched. A colony of 700 days in the test: 9 calls.
- **The call** (`makeCall`): a kind, then a charted sector fitting one of the kind's scenarios (any charted sector if
  none fits), the scenario by sector and seed (`hash(seed:sector:count)`), the caller (an outpost's own faction, else
  one of the scenario's), the people's names (unique; a named commander already met is replaced by an ordinary person).
- **The event** (kind `distress`, the caller's speaker, warn tone): what, where, who calls, the people with their faces;
  **Answer the call** (needs the Earth Light pack and a crewed machine at home) and **Decline** (the caller's mood
  **−3**, logged "Eden did not answer a distress call").
- **Answer the call** opens the squadron picker (the strike picker's window, `spMode 'distress'`): every crewed machine
  at home with HP left, not rail guns (`distressCandidates`), best first, the General's machine marked ★ and **optional**
  (if it flies and falls, the battle is lost); it opens with the best 12 without the General (`distressBest`); *Best 12*,
  *All*, *Clear*, *Back* (the call comes back), *Launch* (at least one machine). `commandDistress` loads the map,
  builds the mission, stores it in the raid slot, marks `fighting` and closes the event, then opens the battle page.
  **No auto-resolve.**
- **Settings › Distress calls** (`state.options.distress`, `setDistress`): off withdraws an open call (not one being
  fought) and schedules none.
- **State**: `state.distress = { since, next, count, open, fighting, seq, log, met, gifts }`; old saves get it on load.

## 3. The battles (hand-made maps; `tools/colony-distress-maps.mjs` → `missions/colony/distress-*.json`)

Seven maps, 3 × 2 screens (44 × 20 playable), 14–22 raiders, levels 1–2 on the map (+1 a ring out, Easy −2 more), the
raiders' boss named. At launch `distressMission` places the squadron on the map's `home` hexes (spilling outward), the
General's machine on `generalAt` if he flies, names the people (`vip` units in order). `flee` (Eden's retreat is
physical; a retreat is a loss), `noFlee` (raiders do not break off), `awaitArrivals`.

**Engine** (`js/expansion/battle.js`, `mission.js`, `js/game/ai.js`): units may be `vip` (people to save; army 0, never roster
machines), `civil` (cannot fire, never fire back, take **half damage**), `trapped` (cannot move until a machine of
their side, not one of them, stands beside them: `freeCaptives` after every move; **nobody fires on a prisoner**; the AI
never makes one its goal) or `pinned` (cannot move: transports loading). New objective **`convoy`** `{ edge, keep }`: a
person (or a carrier carrying one) that ends its move on that edge leaves the map; won when every living person is off,
at least `keep` of them. **`keep`** on `hold` too: lost (reason `vips`) once fewer than `keep` people live. Raiders
rank a free person just after the General (priority 0xA0). The HUD: "People to save: n of m alive, k off the edge,
j still trapped; at least `keep` must live". `colonyResult` adds `call`, `vips`, `rescued` (names alive at a win).

Legend: `A` asteroid, `M` meteoroids, `P` plasma, `G` gravity flux, `H` hull, `D` deck, `W` wall, `~` the atmosphere,
`o` Eden's first 16 start hexes, `@` the General (if he flies), `e` raiders at turn 1 (`g`: guards holding their posts),
digits: a wave arriving on that turn, `T` a transport loading (pinned), `!` a person trapped, `V` a convoy ship,
`S` the station's control (a CT-TYX6 on Eden's side: if it falls, the battle is lost).

### Defend (hold to the end of turn 10)

**Haven Outpost** (`distress-haven.json`): a little outpost's deck, hull on three sides, open to the east. Three
transports loading (keep 2); raiders from the east, then north (3), south (5), their boss from the east (7). 20 raiders.

```
 1 ......................3.3...MMM.............
 2 .....................3.3.3..MMM.............
 3 ....................AAA......M............7.
 4 ....................AA.....................7
 5 .....................A....................7.
 6 ....HHHHHHHHH............................7.7
 7 ....DDDDDDDDD...............................
 8 ...HDTDDDDDDD.o.................M..........e
 9 ...HDDDDDDDDooooo..............MMM........e.
10 ...HDDDSDDDDo@ooPPP............MMM.......e.e
11 ...HDDDDDDDDooooPPP.......................e.
12 ...HDTDDDDDDDoo..P..........................
13 ...HDDDDDTDDD...............................
14 ....DDDDDDDDD...........A...................
15 ....HHHHHHHHH.........AAA.A.................
16 ......................A.AAA.........GGG.....
17 ......................AAAAA.........GGG.....
18 .......................AAA...........G......
19 ......................5.5...................
20 .....................5.5.5..................
```

**The Relief Station** (`distress-relief.json`): an Earth relief station above the atmosphere, its mouth to the north;
three transports (keep 2); north, then west (3), east (5), north again (7). 21 raiders.

```
 1 ..............7.7.e.e.e.e.7.................
 2 ...............7...ePPPe...7................
 3 ....................PPP.....................
 4 .....................P..............A.......
 5 3.....A............................AAA......
 6 .....AAA............ooo............AAA.....5
 7 3....AAA...........oo@oo..................5.
 8 .3.................ooooo................G5.5
 9 3.............HHHHHHoooHHHHHH..........GGG5.
10 .3......MMM...HHHDDDDDDDDDHHH...MMM....GGG..
11 ........MMM...HHHDDTDDDDDDHHH...MMM.........
12 .........M....HHHDTDDSDDTDHHH....M..........
13 ..............HHHDDDDDDDDDHHH...............
14 ............................................
15 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
16 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
17 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
18 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
19 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
20 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
```

### Rescue (free them, then off the west edge)

**The Downed Pilot** (`distress-pilot.json`, 16 turns, keep 1): a Union fighter in a clearing in the debris, a lane out
to the west; scavengers round it, more from the east (5), north (7), south (9). 18 raiders. The pilot is **Lt. Ines Farrow**.

```
 1 ..............................7.7...........
 2 ........GGG..................7.7............
 3 ........GGG.................................
 4 .........G..................MMM.......MMM...
 5 ...........................MMMMMe.....MMM...
 6 ..................AAA......MMMMM.e.....M....
 7 ..................AAA......MMMMM....e.......
 8 ....o..............A.......e.M.......e.....5
 9 ..ooooo...................................5.
10 ..ooo@o...............P.........!........5.5
11 ..ooooo...............P............MM.....5.
12 .......................P..........MMMM......
13 .................................MMMMM......
14 ..............AAA.........M......MMMMM......
15 ..............AAA........MMM.......M........
16 ...............A.........MMM................
17 ................................M...........
18 ...............................MMM..........
19 ..............................9MMM..........
20 .............................9.9.9..........
```

**The Stranded Survivors** (`distress-hulk.json`, 18 turns, keep 2 of 3): three lifeboats sealed in a dead freighter
(hull round a deck, one hatch to the west); salvage crews round it, north (4), their boss's carrier from the east (6).
18 raiders. Their bosun is **Bo Achterberg**.

```
 1 ..............................4.4...........
 2 .............................4.4.4......MMM.
 3 ........................................MMM.
 4 ..............A..........................M..
 5 .............AAA.........HHHHBBHHHHHHH......
 6 .............AAA.........HHHHBBHHHHHHH......
 7 .........................HHDDDDDDDDDHH......
 8 ....o................e...HHDDDDDD!DDHH.....6
 9 ..ooooo.............e.eDDDDDD!DDDDDDHH....6.
10 ..ooo@o...P........e.e.DDDDDDDDDDDDDHH...6.6
11 ..ooooo..PPP........e..DDDDDDDDDDDDDHH....6.
12 .........PPP.............HHDDDD!DDDDHH......
13 .........................HHDDDDDDDDDHH......
14 ................AAA......HHHHHHHHHBBHH......
15 ...............AAAAA.....HHHHHHHHHBBHH......
16 ...............AAAAA........................
17 ...............AAAAA......................M.
18 .................A.......................MMM
19 .........................................MMM
20 ............................................
```

**The Scientist at the Den** (`distress-den.json`, 18 turns, keep 1): a den in an asteroid ring, walls inside, a yard
with two gates (west, south); five yard guards hold their posts (`g`), the den's fleet waits at the gates, its master
comes home from the east (4), more behind (7). 19 raiders. The scientist is **Dr. Keziah Lund**.

```
 1 ..............7.7...........................
 2 .............7.7........G...................
 3 ............AAA........GGG..................
 4 ............AAA........GGG........A.........
 5 .............A..................AAAAA.......
 6 ..............................AAAAWAAAA.....
 7 ............................AAAAWWDWWAAAA...
 8 ....o...............MMM..e..AAWWDDDDDWWAA..4
 9 ..ooooo.............MMM.e.e.DDDDgggD!DWAA.4.
10 ..ooo@o..............M.e.e..DDDDggDDDDWAA4.4
11 ..ooooo.....................AAWDDDDDDDWAA.4.
12 ........PPP.................AAWDDDDDDDWAA...
13 ........PPP.................AAAWWDDDWWAAA...
14 .........P......AAA..........AAAAWDDAAAA....
15 ................AAA............AAADDAA......
16 .................A...............ADD........
17 ............................................
18 ............................................
19 ............................................
20 ............................................
```

### Escort (see the convoy off the east edge, 16 turns)

**The Ark Run** (`distress-ark.json`, keep 2 of 4): four slow ships cross raider space between rocks; raiders in the
middle, north (3), south (5), a carrier ahead (8). 22 raiders.

```
 1 ................3.3...............MMM.......
 2 ............AAA3.3.3......A.......MMM.......
 3 ............AAA.........AAAAA......M........
 4 .............A..........AAAAA...............
 5 ........................AAAAA...............
 6 .......................e.AAA..........A.....
 7 .....................................AAA....
 8 ...Vooo.........G....................AAA...8
 9 ...ooooo.......GGG....MMM...PPP...........8.
10 .V.Voo@o.......GGG....MMM...PPP..........8.8
11 ...oooo................M.....P............8.
12 ...V........................................
13 ............................................
14 ........MMM..........e.e.e.e....A...........
15 ........MMM.......AAA..........AAA..........
16 .........M.......AAAAA.........AAA......MMM.
17 .................AAAAA..................MMM.
18 .................AAAAA...................M..
19 ...................A....5.5.................
20 .......................5.5.5................
```

**Through the Narrows** (`distress-narrows.json`, keep 2 of 3): a relief convoy through a channel between two asteroid
walls, small passages round the walls; the "toll" crew inside and at the mouth, a few behind (5). 14 raiders.

```
 1 ....5.5....AAAAAAAAAAAAAAAAAAAAAAA..........
 2 ...5.5.....AAAAAAAAAAAAAAAAAAAAAAA..........
 3 ...........AAAAAAAAAAAAAAAAAAAAAAA..GGG.....
 4 ...........AAAA..AAAAAAAAAAAAAAAAA..GGG.....
 5 ...........AAAA.MMMAAAAAAAAAMMMAAA...G......
 6 ...........A..A.MMM.A..A..A.MMM.A...........
 7 .................M...........M..............
 8 ....ooo.....................................
 9 ..Vooooo..............P.e.e...........e.e...
10 V..ooo@o.............PPP.e.e...........e.e..
11 ..Vooo...............PPP..e.............e...
12 ............................................
13 ........................MMM.................
14 ...........A..A..A..A..AMMM..A..A...........
15 ...........AAAAAAAAAAAAAAMA.AAAAAA..........
16 ...........AAAAAAAAAAAAAAAA..AAAAA..........
17 ...........AAAAAAAAAAAAAAAAAAAAAAA..........
18 ...........AAAAAAAAAAAAAAAAAAAAAAA..........
19 ...........AAAAAAAAAAAAAAAAAAAAAAA..........
20 ...........AAAAAAAAAAAAAAAAAAAAAAA..........
```

| Scenario | Kind | Map | Sites it fits | Callers | People (keep) | Colonists per person saved | Named |
|---|---|---|---|---|---|---|---|
| haven | defend | Haven Outpost | outpost, belt, comet | Union, Galt | 3 families (2) | 5 | — |
| relief | defend | The Relief Station | relief | Union, Galt | Sister Vel + 2 pilots (2) | 3 | Vel (50%) |
| pilot | rescue | The Downed Pilot | derelict, belt, comet, den | Union | the pilot (1) | — | Farrow |
| hulk | rescue | The Stranded Survivors | derelict, bunker, belt | Galt, Union, Cartel | Achterberg + 2 families (2) | 6 | Achterberg (60%) |
| den | rescue | The Scientist at the Den | den | Galt | the scientist (1) | — (+250 research) | Lund |
| ark | escort | The Ark Run | outpost, relief, belt, comet | Union, Galt | 3 families + a leader (2) | 4 | — (first win: the Lantern's blueprint) |
| narrows | escort | Through the Narrows | outpost, relief, derelict, den | Galt, Union | Sister Vel + family + pilot (2) | 2 | Vel (50%) (first win: a rare machine) |

**AI against AI** (`tests/colony-distress.mjs`; both sides the Union AI; Eden played as a careful player: the people
move themselves towards the exit away from raiders and beside friends, also right after a machine frees them; the
nearest machine goes alongside each trapped person while the rest move as a group and fight what comes within 6
hexes; defenders and escorts keep a leash of 7–9 hexes round the people). 3 games each:

| Map | 12 machines, level 6, a mix | 4 light machines, level 2 |
|---|---|---|
| Haven Outpost | 3/3 won (turn 11) | 0/3 (people lost by turn 7) |
| The Relief Station | 3/3 (turns 10–11) | 0/3 |
| The Downed Pilot | 3/3 (turn 9) | 0/3 |
| The Stranded Survivors | 3/3 (turns 10–15) | 0/3 (time up) |
| The Scientist at the Den | 3/3 (turns 12–13) | 0/3 (time up) |
| The Ark Run | 2/3 (turns 11–16) | 0/3 |
| Through the Narrows | 3/3 (turns 7–13) | 0/3 |

Tuning history: the first maps (20–30 raiders, levels 2–3, people with no armour, raiders hunting the people across the
map) were lost by a 10-machine level-5 squadron every time, the AI feeding its machines in one by one; the raider groups
were cut by a third and lowered a level, the people take half damage, raiders rank them high but no longer hunt them from
across the map, the pilot's clearing got a lane out and the waves that met her on the way home now come from further east.
A player keeps the squadron together and moves the people, which the harness only imitates.

## 4. Gratitude, not loot (`resolveDistressBattle`)

- **Won**: the people saved come to live in Eden (`pop` per person saved, the table); a **named commander** among them
  joins Eden's commanders (`RESCUED_COMMANDERS`, `js/colony/data/commanders.js`; if there is no room, a wanderer at the
  Lodge for 120 days), once each (`met`); the caller's mood **+12**, the other two neighbours (not the Cartel) **+3**;
  a **gift** now and then (40%, Easy 50%; always on a scenario's first win when it names one): the **Lantern of Thanks**'
  blueprint (once), a **rare machine given freely** (Crane Kai, Fenrir Kai, Athena Kai, Lobster Kai or Selene Kai, level 3,
  30 free days of upkeep), or research (150 × ring). The machines come home as from a raid (HP kept, +1 level, +2 with a
  fit commander; lost ones gone, their commander injured).
- **Lost** (`vips`, `tower`, `retreat`, `timeup`, `general`): nobody joins; no mood is lost ("they know Eden tried").
- **The window** (kind `distressresult`): *They are safe* / *The call ends in grief*, the people's **faces** (the named
  ones' SVG busts; families and others a drawn monogram, a roof over a family's letter), *safe* / *lost* under each, the
  commander who joins with her or his story, what came of it. The battle page's own result: *They are safe* (*The
  transports are away* / *The convoy is through* / *Brought home*), the names saved.

**The four rescued commanders** (SVG busts in `js/expansion/portraits.js`, the cast's own style):

| | Who | Grades | Perk | Story |
|---|---|---|---|---|
| Lt. Ines Farrow | Union fighter pilot | planes S | ace | Flew Union patrol nine years; went down covering a convoy and counted her air for three days. |
| Dr. Keziah Lund | Galt botanist (wits 94) | support A | quartermaster | Bred the moss that keeps the Galt bunkers breathing; taught her captors to grow tomatoes. |
| Bo Achterberg | Lifeboat bosun (charm 86) | HU, armour, support B | steady | Kept forty people alive in three lifeboats for six years. |
| Sister Amaru Vel | Relief convoy master (charm 92) | ships A | mechanic | Has run relief convoys through raider space unarmed since the war; never paid a toll. |

**The Lantern of Thanks** (`thankslantern`, `data/buildings.js`, Build › Beautify, `gift: true, one: true`): 2 × 2, 600
credits and 40 parts, happiness within 12 tiles, a little park, land value +7 within 8, tourism 4. Locked until its
blueprint is given ("comes as a gift"); one only. A 3-D kit (an open lantern hall); card art slot and prompt written,
picture not made.

## 5. Interface

The Star chart (routes, §1); the distress event and its picker (§2); the result window (§4); **Settings › Distress
calls**; **How to play**: Expeditions rewritten (mining routes, nothing is taken) and a new **Distress calls** section;
the goals *Send out a squadron* (mentions routes) and *Break up a pirate den*. Checked in a browser (Playwright, no ROM: a
fake ROM record in IndexedDB makes *Answer the call* available): the call with three faces, the picker (8 machines at
home, 2 on a route; the General unticked), *Back* returns to the call, *Clear* disables *Launch*, *Launch* stores the
mission and opens the battle page; a won result back at Eden shows the faces, the bosun's bust and the gift; the route
card opens, a third machine is added; the Settings switch and the How to play section show; no console errors. The battle
itself was not played in a browser (it needs the ROM).

## 6. Files

`js/colony/distress.js` (new), `js/colony/expeditions.js` (routes, dens), `js/colony/battle.js` (`distressMission`,
`distressCandidates`, `distressBest`, `distressSelection`, `commandDistress`), `js/colony/rules.js` (re-exports, answer,
upgrade, the gift building's checks), `js/colony/sim.js`, `js/colony/main.js` (the result), `js/colony/state.js`,
`js/colony/ui.js`, `js/colony/goals.js`, `js/colony/art.js`, `js/colony/data/commanders.js`, `js/colony/data/buildings.js`,
`js/colony/view3d/kits.js`, `js/expansion/battle.js`, `js/expansion/mission.js`, `js/expansion/portraits.js`,
`js/game/ai.js`, `js/gameapp.js`, `tools/colony-distress-maps.mjs` (new), `missions/colony/distress-*.json` (7, new),
`tools/art/colony/prompts/card-thankslantern.txt`, `tests/colony-distress.mjs` (new), `tests/colony-expeditions.mjs`,
`tests/colony-sim.mjs` (105 buildings), `tests/colony-ranks.mjs` (10 in Beautify).
