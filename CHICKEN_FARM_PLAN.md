# David's Chicken Farm — Plan

A humorous pixel-art idle game. **David**, a Colombian chicken farmer, builds a chicken farm in the Colombian countryside. No specific region: humour and slang stay pan-Colombian.
Cute on the surface, dark underneath: foxes, extortionists, loan sharks and power cuts all want a piece of your eggs.
**Mobile first** (portrait phone), with tablet/desktop as a wider layout.

> Status: **Phase 1 done**, Phase 2 done (sales channels, game speed, tips, basket spoilage, the hen lifecycle; the incubadora was split off as its own item), **Phase 3 started** (fox, chucha, first defences, memorials). Work happens straight on `master`.

---

## 0. Visual style (from the mood board)

Source: `Mood Board v2.pdf` (kept outside the repo: it contains a photo of a real person and this repo is public).
The mood board is a **style** reference only, not a feature spec.

- **Setting** (visuals only, not a regional identity): green Andean hills, tall palms, snow-capped mountain in the distance, whitewashed farmhouse with clay roof tiles, blue doors and a red base stripe; dirt path; sunny dithered sky.
- **Palette**: Field green `#5A9E4E`, Andean sky `#7CC6E6`, Flag yellow `#F3C33C`, Door blue `#2F6FAE`, Mulera red `#C8323A`, Roof tile `#B8432F`, Straw `#EFE2C0`, Leather `#8A5A2B`, Dark roast `#2A1A12` (+ derived shades). Flag colours on doors, the chiva and UI buttons.
- **Sprites**: every sprite has a **1px dark-roast outline**. Farmer sprite 32×48, dialog portraits 64×64, hens/items ~16×16.
- **David**: matched to a photo reference (kept outside the repo): dark voluminous hair swept up into a quiff, light skin with rosy cheeks, chunky dark round tortoiseshell glasses, big toothy grin, light moustache + stubble, small earring on his left ear. No hat by default so the hair shows (an aguadeño hat can be a cosmetic/sunny-day variant). Outfit: white shirt, red-white *mulera*, *carriel*, *alpargatas*.
- **Portraits**: David is not a character in the yard (he'd be in the way); he lives in a portrait dock in the sky corner that always shows his mood and opens a speech bubble when he talks. Moods so far: happy, worried, surprised (+ needed for the dark events: *scared*, *angry*, *sad*).
- **UI**: cream background (`#F3ECDD`-ish), thick dark borders with hard offset shadow, chunky yellow price buttons, big red primary button. Top bar with egg count + pesos (COP). Upgrade list below the farm on phone; on a desktop the game fills the window, the farm on the left and the shop in a sidebar on the right. No up-front tutorial: a short welcome, then one contextual tip at a time from David, with a blinking highlight on the button it's about.
- **Type**: *Pixelify Sans* for titles/numbers/buttons, *IBM Plex Sans* for dialog and descriptions (Google Fonts).
- **Voice**: warm, friendly, farm humour — which makes the dark events hit harder by contrast.

---

## 1. Core loop

1. **Hens lay eggs** → eggs pop up in the yard.
2. **Collect eggs** (click at first, automated later).
3. **Sell eggs** for pesos (COP) via sales channels.
4. **Spend pesos** on hens, coops, feed, automation, defences.
5. **Threats** periodically hit the farm → buy countermeasures.
6. **Prestige** when growth slows → restart with a permanent multiplier.

### Chicken lifecycle (gives meaningful choices)
- **Pollito (chick)** → grows into **Gallina (hen)** over time (needs feed).
- Hens have **age**: productivity peaks, then declines.
- Old hens: keep them (low output, eats feed), **retire** them to a pasture (small happiness bonus), or **"Sancocho"** — sell for slaughter for quick cash (always < purchase price, ~30–40%).
- Eggs can be sold **or** put in an **incubadora** to hatch new chicks (cheaper than buying, but slower).

### Hen needs (kept simple, 3 stats max)
- **Food** (concentrado / maíz) — empty feeder = no eggs.
- **Rest** — coops/nests give a laying multiplier; overcrowding lowers it.
- **Mood** — affected by threats, music (vallenato radio), roosters.

---

## 2. Progression & upgrades (tiers)

| Tier | Collection | Selling | Production |
|---|---|---|---|
| 0 | Click eggs by hand | Neighbour buys at the gate | 1–3 criolla hens, wooden box nest |
| 1 | **El sobrino** (lazy nephew, sometimes on his phone) | **Tienda de la esquina** (buys *fiado* — pays late, sometimes never) | Basic coop, feeder |
| 2 | Wheelbarrow + 2 workers | **Plaza de mercado** | Ponedora breed, bigger coops, water system |
| 3 | **Recogetrón 3000** (rusty robot) | Supermarket contract (egg grades AAA/AA/A) | Incubadora, lighting (longer "day") |
| 4 | Conveyor belts | **"Rapidito"** delivery app (parody) | Climate control, vitamins |
| 5 | Drone fleet | Export ("to the gringos") | Genetic lab: **Gallina de Oro** |

Every purchasable thing follows the classic idle formula `cost = base × growth^owned` (growth ≈ 1.07–1.15). Hens are the exception: a farm holds hundreds and each lays the same, so they use a polynomial `base × (1 + owned/10)^1.5`.

### The arc: it gets darker, plot by plot
Just more egg business gets boring. Each new plot takes the farm a step further down, and the protection gets more violent with it.

| Act | Plot | What the hens are | Protection |
|---|---|---|---|
| 1 | La Casa + El Gallinero | Pets that lay eggs | Fences, Firulais, Michi |
| 2 | **El Potrero → La Planta de Beneficio** | Raw material | Don Efraín, la escopeta, guard dogs |
| 3 | **El Monte → La Gallera** | Fighters, bet on | Trained gallos, high voltage, Los Muchachos |
| 4 | A later plot | Mules (the narco turn, saved for this plot) | Whatever it takes |

- **La Planta de Beneficio** (the meat plant). In Colombia a slaughterhouse really is a *planta de beneficio*, and to *beneficiar* a chicken is to kill it, so David is "benefiting" the hens. Old hens go in, meat comes out. This breaks the "slaughter is never a profit loop" rule on purpose: buying hens to kill them becomes a strategy, the line the game crosses (rebalance with the sim). Upgrades as escalation: David's machete and a stump → a *desplumadora* (a spinning drum with rubber fingers) → a line and a cold room (spoils in an *apagón*) → **"Salchichón de la Casa"**: everything goes in, old-age deaths and shot zorros and chuchas too ("nobody asks what's in salchichón") → branded nuggets with a happy chicken on the box.
- **Down, from the same plot**: the plucker's feathers become pillows, *Almohadas Sueño Divino* ("plumas de ganso (de gallina)"). The darker upgrade is live plucking: naked hens shiver in the yard until you buy tiny *ruanas* that la abuela knits.
- **La Gallera** (cockfighting): breed roosters with razor spurs (*espuelas*), bet on fights, money in bursts. Losers go to the planta. Trained gallos also patrol the yard.
- **Protection escalates**: Firulais → Dóbermans (fed from the planta's scraps); the escopeta → a double barrel → "something from the pawn shop" that fires in bursts; the electric fence → high voltage (the vacuna man fries, the farm smells of bacon for a minute); and **Los Muchachos**, a private security crew that stops every threat until they start charging their own vacuna. The protection becomes the extortion, a lead-in to prestige (sell the finca, or flee).
- **Threats per plot**: the planta brings the health inspector (a fine or a *mordida*), vegan activists at the gate who free hens (shooting them goes very badly), meat thieves, the apagón. The gallera: a rival gallero who poisons your rooster, the sicarios. Disease and the gallinazo fit every act.
- **The darkness shows**: David's portrait wears down act by act (stubble, eye bags, a thousand-yard stare), the vallenato radio turns melancholic, the sky slowly desaturates. Prestige's *Bendiciones de la Abuela* gets an ironic edge: the darker the run, the more blessings he begs for at confession.

Milestones (e.g. 10/25/50/100 owned) double output of that thing.

### Coop upgrades (a main money sink)
Each coop goes up through **levels**, and each level has its own sprite and holds more hens with a better rest multiplier:

| Level | Coop | Capacity | Notes |
|---|---|---|---|
| 1 | Wooden box nest | 2 | Start. Hens **only lay with a seat**; extra hens eat and wander until one opens |
| 2 | Small whitewashed coop | 6 | Current sprite |
| 3 | Bigger coop with clay roof + perches | 12 | |
| 4 | *Galpón* (long shed) | 30 | Needs the Gallinero area |
| 5 | Modern galpón (climate control) | 80 | Late game; draws power → apagón risk |

**Add-ons**, bought per coop (each a small multiplier or a defence; all go into `data.js`):
- *Comfort*: perches, extra nests, straw bedding (better rest)
- *Feeding*: automatic feeder, water nipples (fewer "hungry" stalls)
- *Production*: lamps (longer day), egg-roll-out nests (cleaner eggs → higher grade)
- *Defence*: latch → padlock (fox), wire mesh (chucha), raised floor
- *Climate*: fans, shade cloth (El Niño)
- *Cosmetic/humour*: Virgin del Carmen sticker (+1% luck, "she protects drivers and hens"), radio, a tiny Colombian flag

More money sinks (later): David's cosmetics (hat, ruana), farm decorations, Firulais' doghouse, upgrades for the house itself.

### Egg grades (real Colombian grading, used as quality mechanic)
B → A → AA → AAA → Jumbo. Better feed/rest/breed shifts the distribution upward; higher grade = higher price.

### Two resources
Eggs and pesos are separate counters (as on the mood board): eggs pile up and are sold, manually or by sales channels. Unsold eggs can rot or get eaten (the chucha).

### Boosts / consumables
- **Golden egg**: rare drop worth ~100 eggs; tapping it gives a burst.
- **Tinto** (coffee): hens lay twice as fast for 30 s.
- **Vallenato radio**: hen mood +, laying +10%.
- **Aguardiente**: workers +50% speed, −precision (drop eggs). Humorous risk/reward.

---

## 3. Threats & countermeasures

Every threat has: a warning tell (a sprite or sound), an effect, and at least one counter. Threats scale with farm size so the late game stays tense.

| Threat | Effect | Countermeasure(s) |
|---|---|---|
| **Zorro** (fox) | Steals 1 hen at night | Fence → electric fence, guard dog (*Firulais*), floodlights |
| **La chucha** (opossum — also slang for body odour) | Eats eggs left uncollected | Raised nests, faster collection, a cat |
| **Gallinazo** (vulture circling) | Omen: disease incoming | Clean coops, vacuna |
| **Gripe aviar / Newcastle** | Spreads, hens die | **Vacuna** (vaccine) — pun with the extortion below |
| **"La Vacuna"** (extortion) | A guy in sunglasses demands weekly payment; refuse → hens "disappear" | Pay it, hire a *celador*, cameras, or get *palanca* with the mayor |
| **Sicarios en moto** (the dark one) | Drive-by: executes several hens | **"Policías acostados"** (speed bumps), **Ley del parrillero** decree, wall |
| **Cobrador gota a gota** | Optional loan shark loans: fast cash, daily interest; miss a payment and he takes things | Pay on time, or don't borrow |
| **Apagón / racionamiento** | Power cut: incubators & robots stop | Generator, solar panels |
| **Paro camionero** | Feed price ×3 for a while | Feed silo (stockpile) |
| **Pico y placa** | Delivery truck can't run on certain days | Second truck with other plate number |
| **Fenómeno de El Niño** | Heat: laying −30% | Fans, shade, water system |
| **La DIAN** (tax office) | Audit: lose a % of cash unless books are in order | Hire a *contador* |
| **The politician** | Visits for a photo op, promises a road, eats your eggs | Nothing. Just endure it. |

*Dropped:* gota a gota, apagón's solar panels, paro camionero, pico y placa, El Niño, la DIAN's audit (it's a slice of la ruleta instead) and the politician didn't seem fun, so they won't be built. The rest of the table is in the game.

### La escopeta (shotgun)
A shop item: David's old shotgun, and the one countermeasure that needs the player's own aim.
- While a threat is on screen, a shotgun button shows up. Tap it, then tap the target: **one shot** per threat, with ammo bought in the shop.
- The shot has a small spread and the targets move. Miss, and the shot can hit **a hen or the neighbour** by mistake. The risk is the whole point: a fox right next to the coop is a hard shot.
- Hitting the threat drives it off (or kills it). Hitting a hen kills it, with the usual memorial. Hitting the neighbour: no gate sales for a few minutes, David's portrait turns scared, and later **the police come asking questions**. Pay a fine, or slip them a *mordida* (bribe): cheaper, but it can come back to bite.
- **La vacuna, answered with lead.** With the shotgun, refusing la vacuna isn't the end of it: he walks back down the road, and if he's shot before he's off the screen, nobody comes back for the hens and nothing is paid.
- **Corpses become hen food.** A shot fox, hen or neighbour stays where it fell, and hens come over to peck at it. It shrinks in steps as it's eaten and counts as feed while it lasts, then it's gone. Dark, practical, very finca.

**Tone: dark, not whimsical.** Attacks are shown on screen: hens get hit, flop over, small pixel blood splats and feathers, the attackers leave. Then a short, sad memorial moment: the bodies stay a few seconds, David's portrait turns sad/angry, tiny crosses with candles appear by the fence and stay for a while. The warm, friendly voice everywhere else is the contrast that makes it hurt.

---

## 4. Colombian flavour & jokes

**Language**: English text with Colombian Spanish words and slang mixed in. Double meanings (*perico, vacuna, culebra, policías acostados*) work through context; an in-game *Diccionario de David* (glossary) explains them with a joke for non-Spanish speakers.

- Currency in **pesos** with huge numbers: idle-game inflation fits naturally ("¡Un millón! …that's like 250 dollars").
- **Huevos pericos** recipe upgrade: "We said *pericos*. The tomato and onion kind. Stop asking." (perico double meaning)
- **Arepa con huevo** stand as a sales channel.
- **"Ahorita"** — the nephew's ETA is always "ahorita", which means anything from 1 minute to never.
- David uses widely understood Colombian slang: *¡Quiubo, parce!, bacano, qué chimba, berraco, hágale, qué pena con usted, ¡uy, juemadre!, ¡no joda!, ¡ay, Dios mío!*
- **Arepa con huevo** / **changua** milestones: food that only makes sense with lots of eggs.
- **Pagar la culebra** (pay off a debt) — debt UI shows a little snake.
- **Telenovela hour**: workers stop working when the novela is on; buy a second TV for the barn as a fix.
- **Chiva** bus as the mid-game sales upgrade (takes eggs to the town market).
- **Willys jeep** as a transport upgrade: load it absurdly high.
- **The neighbour's rooster** crows at 3 AM: mood −, until you buy earplugs… for the hens.
- Seasonal events: **Día de las Velitas** (Dec 7), **Novena de aguinaldos**, **Feria de las Flores**.
- **Mamagallismo**: the in-game achievement titles constantly tease the player.

Prestige idea: **"Vender la finca y empezar de nuevo"**. You keep **Bendiciones de la Abuela** (permanent multipliers), earned from lifetime eggs.

---

## 5. Balancing approach

- **Target pacing** (first run): first automation in ~5 min, first threat at ~8 min, tier 3 in ~45 min, first prestige available in ~2–3 h.
- **Rates as data**: all numbers live in one config file (`data.js`) so they can be tuned without touching logic.
- **Simulation helper**: `tools/egg-finca-sim.mjs` plays the real game code headless with a scripted player over many seeds and checks the targets below (see the docs, *Tuning with the sim*). An in-game `?debug` time-skip panel is left for later, if ever needed.
- **Threat budget**: an expected loss of ≤15% of income if unprotected, ~2% if protected. Countermeasures should pay for themselves within ~3–5 threat events.
- **Slaughter value**: 30–40% of current hen price, so it's an emergency lever and never a profit loop.
- **Offline progress**: capped at 2 h (upgradable later). It keeps the farm afloat, no more: David spends the surplus on his vacation, so the cash comes back about where it was. Only being there makes the farm grow. Threats happen offline too, mildly (the fox takes at most 3 hens per absence), so coming back isn't always good news.
- **Big numbers**: format as *mil, millones, mil millones, billones* (Spanish long scale — another small joke for English speakers).

---

## 6. Tech & file structure

Vanilla JS with ES modules, no build step, plus a `<canvas>` for the farm scene and DOM for the UI panels. Saved to `localStorage`.
Canvas has a fixed low internal resolution (e.g. 240×160) scaled by an integer factor to fit the screen; touch-friendly hit areas.

### Farm layout (swipeable)
The farm is a wide horizontal world; the viewport shows one screen-width and is panned by swipe/drag (mouse drag + arrow keys on desktop). Parallax background (sky → mountain → hills → field).
Areas unlock left to right and are bought like upgrades:

| Area | Contains |
|---|---|
| **Casa** (start) | Farmhouse, first hens, David |
| **Gallinero** | Coops, nests, feeders |
| **Potrero** | La Planta de Beneficio: meat and down (see *The arc*) |
| **Incubadora / bodega** | Incubators, feed silo, generator |
| **La carretera** | Road edge: chiva, delivery truck, Willys — and where motorbikes, extortionists and the politician arrive |
| **Monte** (edge of the forest) | La Gallera, the cockfights; where the fox and the chucha come from |

Threat entry points are off-screen: an **edge indicator** (arrow + icon at the screen side) warns the player and a tap pans the camera there. A mini-map strip under the scene shows hens/eggs/threats per area.

```
chicken-farm.html
resources/styles/chicken-farm.css
resources/scripts/chicken-farm/
  main.js      – boot, game loop (fixed tick), save/load, event wiring
  data.js      – all balance numbers, upgrades, sales channels, texts
  state.js     – game state, economy calculations, purchases
  world.js     – the living farm: hens, eggs, workers, buyers, chiva
  scene.js     – canvas scene, camera, parallax, floaters
  render.js    – drawing helpers + ?sprites gallery
  sprites.js   – pixel-art definitions (palette + frames)
  ui.js        – shop panels, coop panel, David's dock, highlights
  tips.js      – contextual tips, one at a time
  offline.js   – catch up time away, "while you were away" report
  (planned) events.js – threats; audio.js – Web Audio synth
docs/CHICKEN-FARM.md
```

### Pixel art & animation approach (no MCP needed)
- Sprites are **written as code**: each sprite is a small grid of characters mapped to a fixed palette (e.g. 16×16 hen, 2–4 frames per animation).
- At startup each frame is rendered once to an offscreen canvas and cached; the scene draws them scaled ×3/×4 with `imageSmoothingEnabled = false` for crisp pixels.
- Animations are frame lists + timings (idle bob, peck, walk, lay egg, fox sneak, motorbike drive-by).
- Plus simple tweens: squash/stretch on egg pop, floating "+$" text, feather particles.
- **Preview/QA**: a `?sprites` gallery view, and I can render sprites to PNG with a small script and look at them myself while iterating.
- If you later want hand-made art, the renderer can swap to PNG spritesheets (e.g. drawn in Aseprite/Piskel) without changing game logic.

---

### Sound & music (no audio files)
- Everything is synthesised with the **Web Audio API**: small oscillator/noise "instruments" (square/triangle lead, bass, noise percussion) in a retro chiptune style.
- **Effects**: cluck, egg pop, coin, upgrade fanfare, robot whirr, chiva horn, fox growl, motorbike engine (pitch rises/falls as it passes), gunshots, sad sting for the memorial.
- **Music**: a short looping tune with a cumbia/vallenato feel (cumbia rhythm: guacharaca-style noise shaker on the offbeat, accordion-like lead). It's a simple pattern sequencer in `audio.js`, with songs written as note data in `data.js`.
- **Dramatic cuts**: the music stops dead when an attack starts and comes back slowly (fade in) after the memorial.
- **Muted by default** (mobile; browsers also require a user gesture), with a clear speaker toggle in the top bar; separate music/SFX volume in settings.

---

## 7. Todo

### Next up (backlog review, 30 Dec 2026)
Each open item was gone through one at a time; the decisions are marked on the items below. In order:
1. ~~Quick fixes before prestige~~ (done): browser tests for los sicarios, the colecta and la gallera; the two reload bugs (see *Bugs*); and a check that the first-time cards don't bunch up on a new farm
2. ~~Prestige~~ (done): *Vender la finca*, las Bendiciones de la Abuela, Los Muchachos and la toma, el patrón's last letter, la abuela's confession
3. ~~*The darkness shows*~~ (done: David's face, the colour, the radio; a sold finca starts bright again). Then: achievements (Mamagallismo titles, shaped by prestige)
4. Waiting on a late-game save from real play: check the sim's pacing against it (`--from`)

Dropped: more countermeasures (floodlights, raised nests, coop locks), seasonal events, the narco turn, the rest of the escalating protection (Dóbermans, double barrel, high voltage) and the rest of the threat table.

### Phase 0 — Foundation
- [x] Resolve open questions (below)
- [x] Get mood board for visual reference
- [x] Create `feat/chicken-farm` branch from `master`
- [x] `docs/CHICKEN-FARM.md` documentation stub
- [x] Palette + base sprites (hen, chick, eggs, nest, coop, David, ground tiles) + sprite gallery (`?sprites`)

### Phase 1 — Playable core
- [x] Game loop, state, save/load
- [x] Swipeable world camera, parallax, edge indicators
- [x] Hens lay eggs, click to collect, sell at gate
- [x] Shop: buy hens, feed, nests (+ buy the Gallinero area)
- [x] Number formatting, basic UI layout
- [x] David as a portrait dock (not in the yard) with moods: happy, worried, surprised

### Phase 2 — Idle depth
- [x] Neighbour as a visiting buyer with limited demand (no spammable sell button)
- [x] Basket capacity + basket upgrades (Canasta → Huacal → Cuarto de huevos → Cuarto frío)
- [x] Automation tier 1–2: el sobrino (phone breaks, perks incl. selling at the gate), Recogetrón 3000
- [x] Automation: roll-out trays (Nidos de rodillo add-on from coop level 3; tap a coop to empty it, helpers take a whole tray) and the Banda transportadora (empties every tray into the basket)
- [x] Automation: more workers: los primos, up to 3 more nephews (20.000 ×3 each), sharing the sobrino's perks; each adds ~1,25 eggs/s
- [x] Helper perks that act on the pick, not the walk (speed perks barely help: picking up dominates): *Balde* for the nephews (90.000, scoops every egg within 16 px, ~×2), *Doble pinza* for the robot (350.000, half the pick-up time, ~+35%); speed perks cheaper (almuerzo 6.000, aceite 120.000)
- [x] Sales channels (tienda fiado, chiva to the plaza, supermarket contract with a minimum and a penalty) — batch buyers that pay more per egg, each can be paused
- [x] Rebalance the hen price curve: polynomial instead of ×1.15 per hen (hen #35: 22k instead of 290k; pacing sim at 120 min: 81 hens instead of 36)
- [x] Game speed button (×1/×2/×4) for the slow start; eggs on the ground go bad after 60 game seconds, so speeding up costs eggs unless you (or helpers) keep up
- [x] Egg spoilage in the basket: eggs keep their age in the basket, every sale takes the oldest first, and eggs past the basket's shelf life are thrown out (Canasta 5 min, Huacal 8, Cuarto de huevos 12, Cuarto frío 60; game time, so ×4 rots 4× faster). The egg count in the top bar turns orange when eggs go bad within a minute, and David gives a one-time tip the first time it happens; offline, rotten eggs count in the vacation report. The chucha raiding the storeroom comes with Phase 3
- [x] Coops / rest multiplier: hens only lay with a seat in a coop; seatless hens eat and wander until a seat opens
- [x] Coop levels 1–5 (sprite per level) + per-coop add-ons (coop panel; defence add-ons come with Phase 3)
- [x] Feed eaten over time by every hen (not per egg)
- [x] Hen lifecycle, sancocho. Flock-level, not per hen: ages in batches (`henAges`, oldest first = first in hen order). Full laying for 20 game min, then old: laying clock ×0,3 (≈40% of the eggs), same feed, keeps her seat, drawn pale. Ages offline too. The shop's *Gallinas viejas* row (under the hen row, not in the coop panel, since it's flock-wide) acts on all old hens at once, always keeping one hen: *Jubilar* (each retired hen +0,5% laying for the flock, max +15%) or *Sancocho* (35% of what each cost at her place in the flock). One-time tip from David
- [x] Pollitos + incubadora: hatch basket eggs into chicks that grow into young hens and take old hens' seats (the old ones retire to the pasture). Replacement only: it never grows the flock, and the old hens pay nothing (no sancocho loop). Three levels (4/12/40 eggs a batch, 25.000/250.000/2 M), its own goal after the first defence, a tip
- [x] Balancing: replacing old hens never paid (buying one back costs her full price, ~90.000 at 100 hens, while a young hen earns ~40.000 more than an old one): the incubadora replaces them for about an egg
- [x] Offline progress: closed or background tab caught up on return (max 2 h); only helpers collect and only automated sales sell, so uncollected eggs go bad. Time away (from 10 min) is David's vacation: helpers slack (70%) and he spends 30% of the earnings on the trip, so away ≈ half of being there; he tells you about the trip when he's back. Later: longer caps as a money sink. Threats while away came with Phase 3
- [x] Helpers don't scale: walking egg to egg they pick up ~1–2 eggs/s while 80 hens lay ~12/s. Fixed with roll-out trays + the belt (sim at 80 hens: sobrino + trays ≈ 5–6/s, both helpers + trays or the belt: everything)
- [x] Honest egg rate: the eggs/s stat now counts the walk to the nest and the sit (it showed ~2× the real rate, which also inflated offline progress); the neighbour's `spread` went 1 → 2 to keep her demand where it was. Pacing sim: Gallinero ≈ 13 min, trays from ≈ 26 min, belt ≈ 72 min, 108 hens at 60 min (late game is now quicker: tune in the balancing pass)

### Phase 3 — Threats
- [x] Event system with warnings (`threats.js`): from 8 hens, one threat every 4–7 game min (sooner with a bigger flock, ≥ 1,5 min). It lurks behind the back fence under a red "!" for 5 real seconds (not behind a coop), David shouts, a red edge arrow points at it out of view; then it comes in. Tap it to chase it off. Offline: same timer and defences, mild (no taps, fox ≤ 3 hens per absence), listed in the report
- [x] Fox (kills 1 hen in the open, +1 per 60 hens, max 4, never the last) and chucha (eats yard eggs, then a roll-out tray, then the basket: 6 + flock/4)
- [x] Sancocho after playtest (a misclick sent a hen to the pot): sancocho asks first (`ui.ask`), and the old-hens row ignores taps for a second after it pops in
- [x] More pressure after playtest ("it just keeps going", 200k unspent): threats every 2–4 min (was 4–7, floor 1 min)
- [x] David's goals (`goals.js`): 22 goals in order (hens, buildings, helpers, channels, defences), one at a time under the pickups, pesos rewards; goals met before they come up are skipped without reward
- [x] La Vacuna (extortion): from 50.000 in cash, every 5–8 min, wants 15% of the cash; a dialog: pay or refuse; refused → 10% of the flock disappears (1–8, never the last). Offline the family pays, once per absence. Choices use a new `ui.ask` dialog
- [x] La Vacuna waits 15 s for an answer (30 s the first time; a draining bar), then takes silence as a refusal
- [x] La Vacuna's countermeasures (the celador is la torre): *Cámaras de seguridad* (350k, a camera on a pole by the gate: after a no, half as many hens go) and *Palanca con el alcalde* (900k, his sticker on the post: a third answer at the gate, calling the mayor, who sends the man off for 40% of his demand; 15% of the time he's in Miami and it's a no). Shown under Defence once la vacuna has visited; live only
- [x] Leakier automation (from the playtest): automation keeps the farm alive but being there and deciding pays noticeably more → done with the break-even vacation (Phase 2, balancing)
- [x] More spins, for a game played in a day: la ruleta gives a free spin every 15 real minutes (time away counts), up to 3 saved, instead of one a calendar day; bought spins double until the next free one. Sim: about 8 free spins a 2 h run, net 15% of income, the Recogetrón at ~52 min, all targets met
- [x] Disease with the gallinazo omen (`disease.js`): from 30 hens, every 20–30 game min a black vulture circles for 25 s; tap it to lime the coops (1 min of income, stops it 3 in 4). Otherwise gripe aviar breaks out: sick hens go grey, sway, stop laying and die in 30–45 s, passing it to a hen near them (at most a quarter of the flock). Tap a sick hen to cull her. *Vacunación (la de verdad)* under Defence (400k, then the vet's rounds at 1.000 a new hen): vaccinated hens never get sick. Away: 8% of the unvaccinated flock, once per absence. Sim: about 4 outbreaks a 2 h run, an attentive player loses about 2 hens each (6% of income with cal), the Recogetrón at ~56 min, all targets met
- [x] Vacations pay for the hens they cost: before the trip spends the surplus, half the price of buying back the hens lost while away (zorro, gripe) quietly stays in the cash, as far as the surplus covers it (`OFFLINE.rebuy`; it shows in the net, not as a row). Sim: away still breaks even (0.01), all targets met
- [x] Sicarios (with La Gallera), apagón (with La Planta), and the rest of the threat table (the rest dropped after a look: gota a gota, paro camionero, pico y placa, El Niño, la DIAN's audit and the politician didn't seem fun; see the note under section 3's table)
  - [x] La gallera's tramposo: every rival walks up past the cages; 3 in 10 stop to pour (6 s): a tap catches him, else the next fighter's fuerza ×0,35 in that fight while the odds shown don't change (the roster marks him 🧪). Brayan, el cuidandero (6M), catches 3 in 4 at the cages. La escopeta can shoot a gallero (police). Sim: ≈ 2½ gallos poisoned a run
  - [x] Sicarios en moto: from the first win in the pit, every 15–25 min a moto with a parrillero rides along the road and shoots 8% of the flock (4–28) over the yard; one round in seven goes at a nephew (his mother comes for a colecta, a quarter, no penalty for a no) or the neighbour (she stays away), no police. Don Efraín shoots them first (the parrillero answers the tower); a dead parrillero has a minute of income on him; la escopeta blows the moto up. Policías acostados (4M: half speed, half the rounds miss), Ley del parrillero (12M, needs palanca: a checkpoint stops 6 in 10). Per visit: 10 hens with no tower, 6/4/under 2 by gun. Sim (buying the bumps, the palanca and the Ley after a first visit): ≈ 4½ visits a 600 min run, 6 more stopped at the checkpoint, 41 hens
  - [x] La oficina (late game, from la gallera): every 3 dead vacuna men a messenger brings a letter (indemnización → sufragio, twice the vacuna → el patrón's invitation). Accepted: no more vacuna, the camioneta buys eggs at 10.000 (Fiscalía raids, 12%: 10% of the cash). Refused or the camioneta blown up: la ruleta rusa, 1 in 6 permadeath (the save is wiped), else a fresh start and el patrón keeps something
  - [x] After the bullet, the title screen shows David dead, slumped against the farmhouse wall (back of his head blown out, blood up the wall, a hen pecking at the pool, a gallinazo circling) until a new farm starts
- [x] First countermeasures + memorials: shop section *Defensa* (from the first threat): Cerca de púas (40% of foxes), Cerca eléctrica (75%, needs púas), Firulais (60% of foxes, runs at it), Michi (60% of chuchas); a pet and a fence stack. Killed hens: body in blood for 6 s, a cross with a candle by the fence for 10 min, David sad (sad messages aren't cut short). First loss without defences: David's advice + highlight
- [x] Defences re-priced after playtest (they were bought within minutes and the threats felt harmless): Michi 120k, púas 150k, Firulais 250k, electric fence 2M (≈ 10 min of income at 8 hens for the first pet); the "Buy a defence" goal moved to after 25 hens (40k)
- [x] Don Efraín's rifle, bought up in the tower's panel: iron sights (2,2 s, 6 in 10), Mira láser (2,5M: 1,6 s, 8 in 10; old towers keep it), Fusil semiautomático (20M: 1 s, 3-round bursts at 7 in 10 each). Every missed round is a stray
- [x] ~~More countermeasures: floodlights (with a night cycle), raised nests, the per-coop defence add-ons (latch, mesh, padlock)~~ dropped: the defences are deep enough, and a night cycle is a big change for one floodlight
- [x] Bodies as hen food: a killed hen's body lies 30 s; once the yard is clear, up to 5 nearby hens flock round and peck at it; it shrinks (whole, ribs, bones) and counts as feed while they eat
- [x] La torre del vigilante (a fun, questionable upgrade): Don Efraín in a watchtower by the fence, 450k plus a wage every 5 min (half a minute of income; unpaid he sleeps until there's money). Laser sight on a zorro, a chucha or a refused vacuna man walking off, one shot each; 1 in 4 misses: the stray hits whatever it lands on, the zorro jumps in and kills a hen on the spot, the chucha grabs all her eggs and runs, the vacuna man shoots his hens himself and runs. Live only
- [x] La escopeta shoots anything: pollitos die (one fewer young hen coming), Firulais and Michi die (the defence has to be bought again), and the chiva blows up: a big round fireball, flying debris, smoke column, long shake and a boom; the blast hits everything within 30 px; the channel has to be bought again, the wreck burns on the road for a minute, and the police come for a double fine
- [x] La escopeta, any time: comes with a box of 5 shells, its button (the gun and the shell count, no blinking) sits beside 🎡 whenever it's owned (shells are the only limit), the vacuna man can be shot on the road coming or going. A shot nephew dies (re-hireable) and his mother comes for funeral money (refused or ignored: 1,5×); a shot robot breaks until repaired (30% of its price). A big blast on every shot: flash, fire burst, pellet holes, smoke, shake, big ¡PUM!
- [x] La escopeta: bought under Defensa, shells in boxes of 5; a button while a threat or a refused vacuna man is on screen, one aimed shot per visit with spread; it hits everything near the impact. A shot threat dies (next one waits ×2), a shot vacuna man means no revenge, hit hens die, a hit neighbour stays away and sends the police (fine, or a mordida that may come back as a double fine). Shot bodies become hen food. Live only; the sim bot doesn't shoot

### Phase 4 — Flavour & polish
- [x] ⏸ Pause button (and P / space): stops the simulation under a *Pausa* cover; shop and panning still work
- [x] Shop tabs (Farm, Sales, Helpers, Defence; first Granja, Ventas, Ayudantes, Defensa) with a dot for rows not seen yet; on wide screens the shop matches the farm column's height and scrolls inside
- [x] Goal popup: a met goal pauses the farm under a card with confetti (goal, reward, next goal); the reward is paid on *¡Cobrar!*
- [x] Vacation report you can't miss: a card over the paused farm (David's opening line, one row per thing that happened, bad ones in red, the pesos gained or lost since you left), open until *¡Hágale!*; short absences keep their one-line remark
- [x] Texts readable without Spanish (playtest: some were hard to understand): buttons, shop tabs and labels in English; Spanish names kept, with the descriptions saying what they are; story words glossed where they first come up or where they're a choice (zorro, chucha, sancocho, mordida, la DIAN, concentrado, tinto…); la ruleta's slices named in English (Jackpot, Tax audit, Bird flu…)
- [x] Dialogue/notification texts, slang, jokes: closed, the lines come with each feature (and the polish run's talking taps)
- [x] Something new gets a card (playtest: the plague's first warning was easy to miss in the bubble): the first time of each event (threats, boosts, the gallinazo and gripe aviar, the apagón, the meat thief, the vegans, los sicarios, la gallera's rival and tramposo, and the two pieces of Defence advice after a loss) opens a card over the paused farm, one at a time; later visits get a bubble line. Browser test: *first time*
- [x] The tips about how the farm works go on the card too: hens without a seat, old hens, hens dying of old age, eggs going bad in the basket and la ruleta (`card: true` in `tips.js`); the shop nudges stay in the bubble
- [x] Polish: taps that talk (`quips.js`). David's face answers about what's going on at the farm half the time (broke, rich, Don Efraín, la planta, naked hens, the deal, the Fiscalía…), with six more everyday lines; hens answer by what they are (old, broiler, plucked, in a ruana); Firulais, Michi and the gallo de patio answer; the title screen's tagline changes each time, sometimes about the saved farm
- [x] Boosts (tinto, vallenato, aguardiente): pop up in the yard every 2–4 min of play, tap within 20 s, 60 s each: helpers ×2 (and scooping taps), laying ×2, prices ×1,5 with 15% of the eggs broken. Only while playing. Sim: ≈ +4% income, goals 1–3 active min sooner, all targets met
- [x] La ruleta: a prize wheel from the first threat on, one free spin a day and more bought (3 min of income, doubling per spin that day). 75% good (pesos, hens, a boost, golden eggs, another spin), 25% bad (la DIAN takes 20% of the cash, la vacuna now, gripe aviar kills half the flock at 5%). Sim: one free spin a run, pacing unchanged, all targets met
- [x] Sound effects (Web Audio): `audio.js`, synthesised, on from the first tap with a 🔊 mute toggle (remembered); every event and purchase has a sound, throttled per effect
- [x] Music sequencer + cumbia loop, attack music-cut: a 16-bar chiptune cumbia (96 BPM, A minor) on a look-ahead step sequencer in `audio.js`, quieter than the effects, its own 🎵 toggle (remembered); attacks cut it with a record scratch to a tense 2-bar loop, and it resumes at the bar where it stopped
- [x] ⏸ Pause stops the music too; ▶ picks it up at the bar where it stopped
- [x] Pause menu (after the title screen): ⏸, P or Esc opens a card over the frozen farm: Continuar, Cómo jugar (the basics, one row each), Sonido and Música on/off, Menú principal (save, back to the title screen) and Nuevo juego (asks first). The 🔊/🎵 buttons left the top bar and "Start over" left the footer; the shop can't be used while paused any more
- [x] Wider shotgun spread: a shot hits everything within 9 px of where it lands (was 3), and the pellet holes cover that whole circle
- [x] The fences and la incubadora show on the farm (after playtest: "everything we can buy should be visible"): barbed strands on the back fence; the eléctrica adds insulators, a car battery and sparks; la incubadora in front of the house, one sprite per level with a blinking light
- [x] The other egg buyers show on the road: Don Chepe's cargo tricycle (tienda), the súper's red-and-white truck and the huevo líquido plant's tanker drive in from the left a few seconds before each pickup, wait while they load, and drive back off. Placed from the channel timers alone (`channelVisit`), so nothing new is saved
- [x] Don Efraín's bullets never hit vehicles (after playtest: losing the chiva is too big a consequence unless the player did it with la escopeta)
- [x] La escopeta hits every vehicle on the road, not just the chiva (playtest: "I can't shoot all vehicles"): Don Chepe's tricycle, the súper's truck and the plant's tanker blow up like the chiva: fireball (which can set off the next vehicle), charred wreck, that buyer gone until bought again, the police with a double fine; David and the police have a line for each
- [x] The rest of what's bought shows on the farm too: the basket at the belt's end by the house, filling up (canasta, then huacal), with a storeroom and then a steel cold room against the house; feed sacks against the house (none to three, by the minutes of feed left) and the agropecuaria's moto riding up the road with each delivery; on every coop level the cama de viruta spilling out, the Virgen sticker, perches with sleeping hens in the windows, the bombillo glowing over the door and the radio with notes rising from it; the helpers' perks (the nephews' bucket, lunch dust and no signal on the phone, a HUEVOS sign by the road for *Atender la puerta*, the robot's oil glint and pincers). Buying an add-on or a basket glides the camera over to it
- [x] UI review: what's on the farm is upgraded on the farm. Panels for the basket, la incubadora and the helpers' perks (tap them, or their buttons in the shop); la planta's levels only in its panel; the shop sells only what isn't on the farm yet (the perk rows, the basket row and la planta's later levels left it). Bought rows shrink to one line and sink to the bottom of their tab (tap the name for the description). Panels with more than four rows go to two columns where they fit. Dialogs keep clear of the iPhone status bar. An empty escopeta offers a box of shells right there. A tip says where the sobrino's perks went
- [ ] Achievements (Mamagallismo titles): after prestige, which shapes them
- [x] Title screen / main menu (playtest: the game just drops you in): a stylised pixel-art title over a background of Colombian mountains (the Andes, coffee slopes), Colombian flags, chickens and David. "Continuar" when a save exists (with the save's hens and pesos under it), "Nuevo juego" (asks before wiping a save), and the 🔊/🎵 toggles. The first tap there also unlocks audio, so the music can start with the menu. Done in `title.js`: the scene is drawn at a whole-pixel scale of the window (phones get it bigger), and "Start over" in the game skips it on its reload
- [x] The desktop uses the whole window (after the title screen: it fills the screen, the game was a cramped 1100 px column with the farm a ~700×330 box): the farm fills the left from the top bar to the bottom, at the biggest whole-pixel scale that still shows ~300 px of farm across, with the height left over (rather than stretched pixels) split into a wider road, a grass verge and a strip of jungle in front (two thirds, up to 56 px) and extra sky above (deeper blues, drifting clouds, a far hazy range), so the farm sits in the middle of the screen; a sidebar holds the sell button, pickups, goal and the shop, whose tab scrolls inside. No page scroll. Phone tweaks with it: the top bar fits one row down to 375 px, the scene's buttons are smaller, the shop tabs stick under the top bar while the shop scrolls, and a phone held sideways gets the stacked layout with 2× pixels instead of a 1× strip
- [x] The farm stays on screen on a phone held upright (playtest: it scrolled away while shopping): it sticks under the top bar and the shop scrolls by under it, with the shop tabs sticking under the farm
- [x] Home-screen icon (playtest: added to an iPhone home screen, it got a screenshot): David's face, rendered from his sprite by `tools/egg-finca-icon.mjs` to `resources/images/egg-finca-icon.png` (180×180, sky behind), used as `apple-touch-icon` and favicon

### Phase 5 — Long game
- [x] Prestige, *Vender la finca*, with Los Muchachos as its lead-in. Designed 30 Dec 2026: every path ends at the sale or at la ruleta rusa, whatever the player does
  - [x] Las Bendiciones de la Abuela and the sale (`bendiciones.js`): each blessing makes everything the farm sells (eggs, meat, pillows, sancocho) pay 10% more, on every farm after. √(lifetime earned / 5 M) blessings in all, so each farm adds fewer; one more for every 3 people dead on the farm (la abuela's tally: his shots, fireballs, los sicarios). The sale keeps the blessings, the farms sold, the lifetime pesos and the tips seen; everything else starts over. La ruleta rusa's bullet still wipes everything, blessings too. 🙏 in the top bar from the second farm. Sim: ≈ 10 blessings by minute 360 (just past the Coliseo); with 10, a second farm reaches the Recogetrón ≈ 23 min (56), la gallera ≈ 96 (231), the Coliseo ≈ 208 (334). `--blessings N` in the sim
  - [x] Los Muchachos turn up uninvited after the Coliseo (not bought) and offer protection (`muchachos.js`): a white camioneta by the house, two with rifles. Accepted: the zorro and the chucha shot dead at the fence (a streak from the rifle), la vacuna, los sicarios, the meat thieves and the vegans stay away; every 2 minutes a colaboración of what the farm earned, 5% → 40% in steps of 5%, and there's no firing them. Away too. Sim: taken on ≈ minute 336, their cut ≈ 13% of a 420-minute run
  - [x] Refused: *la toma*, a raid that no defence stops. A title card ("Esa noche…"), the farm fades to night, their camioneta comes up the road with its lights on, four muchachos jump out; muzzle flashes, hens scatter and die, a coop goes up in a fireball and burns (a level down), the fox slips in. The escopeta's shells bounce off the camioneta, the guard hides, Firulais whimpers. Day comes back, a card of what was lost, and the offer again; every refusal brings the next raid sooner and harder. Built: 1–1½ minutes after a no (×0,7 a raid), 12% of the flock (+6% a raid, up to 40%), the best coop a level down; a reload replays it without doing it twice; the farm stands still while it plays (≈ 12 s)
  - [x] Either way el patrón hears of it (paying another outfit, or a war on his road): his last letter, "véndame la finca". Sell: the confession with la abuela, the blessings counted, a new farm. Refuse: la ruleta rusa: survived, the sale goes through all the same (the normal blessings); the bullet ends it all Built: the letter at a 40% cut or after two tomas (sim: ≈ minute 354 on a first farm); the confession card counts the blessings; *Empezar de nuevo* loads the new farm, whose first card explains them
- [x] ~~Gota a gota loans, DIAN, paro, El Niño~~ dropped: they didn't seem fun (la DIAN lives on as a slice of la ruleta)
- [x] ~~Seasonal events~~ dropped: few would see a calendar event
- [x] Browser tests (`tools/egg-finca-e2e.mjs`): late-game scenarios in headless Chromium on saves built from the real modules, a `?test` handle (`window.farm`: advance game time, shoot), seeded `Math.random` with rigged rolls; la oficina's letters, messenger, deal, camioneta, la ruleta rusa (stings and death) and the Fiscalía away
- [x] Pacing simulator (`tools/egg-finca-sim.mjs`): real game modules headless, a goal-following bot, Attentive and Check-in idler profiles, 20 seeds, milestones, income, losses and the section 5 targets; `--set` tries a balance change before it's made
- [x] Balancing pass 1 with the sim: the mid-game stall (hens ≈ 84 and income flat at ≈ 114.000/min from 50 to 100 min) was the buyers, not the seats: sales sat at 148 eggs/min (neighbour + tienda + chiva) while the hens laid more and the basket was full 70% of the time. The supermarket goal moved up to right after "Get 50 hens" (it came after the belt): super ≈ 56 min (was ≈ 93), belt ≈ 78 (≈ 100), 140 hens and 18,7 M earned at 2 h (108, 12,6 M). Defended threat losses (4%) were the bot only buying Michi: buying a fox defence after losses gives 1,8%. Tried and dropped: capping the fox away at 10% of the flock (the idler kept ≈ 29 hens, away income went over half)
- [x] Pacing in sessions, not sittings (nobody plays an hour in one go): the sim counts active minutes over sessions, the *Sessions* profile (10 min on, 2 h away) replaces the idler, and the tier 3 target is the Recogetrón within ≈ 60–75 active minutes (about six sessions)
- [x] Idle keeps the farm afloat, it doesn't pay: on a vacation David spends the whole surplus on the trip (`OFFLINE.keep` = 0; was 30% of the earnings), so away breaks even. Before, a 10-min/2-h player finished every goal in ≈ 50 active minutes with ≈ 30 M in cash
- [x] Hens only age while the farm is played (with ageing away, every session started with an all-old flock: Recogetrón at ≈ 86 active min instead of ≈ 74)
- [x] Planta de huevo líquido: an industrial surplus buyer (3 M, needs the super and the Cuarto frío): 1.000 eggs every 3 min at 500, only what the other channels leave; its own goal (600.000). Lifts the ≈ 238 eggs/min cap: 200 hens at ≈ 171 min in one sitting
- [x] Planta de huevo líquido 3 → 1,5 M (found in play: too long a wait after the Cuarto frío). Sim, attentive: signed ≈ minute 93 (was 104), 15 minutes after the Cuarto frío (26)
- [x] Old hens pile up → la incubadora. Sim: old hens at the end ≈ 89% → ≈ 14% of the flock (Sessions), earned 183 → 208 M, Recogetrón ≈ 74 → ≈ 71 active min; one sitting 19,9 → 20,7 M
- [x] Sessions: ≈ 26% of eggs go bad, mostly away, where only helpers pick up at 70%. Accepted: away breaks even by design (the surplus goes on the trip anyway), so the spoilage only trims money the player never sees
- [x] Slow down early progression (first pass): lay every 12 s, egg 300 COP, cheaper early hens/coops; first coop upgrade ≈ 13 min, Gallinero ≈ 29 min in the pacing sim
- [x] Speed the start back up after phone testing (it felt like watching paint dry): lay every 4 s, neighbour every 20–40 s, Canasta 50 / Huacal 150, sobrino 6.000. Pacing sim: sobrino ≈ 3,5 min, Gallinero ≈ 13 min, chiva ≈ 23 min
- [x] Tips instead of a long intro: a short welcome, then one tip at a time when it becomes useful (once per farm), with a highlight on what it's about
- [x] Make the seat limit visible: a "?" over hens without a seat, plus a tip the first time it happens (phone test: 4 hens in one box looked fine, but 2 of them weren't laying)
- [x] ~~Maybe: hens queue at a full coop instead of seatless hens~~ → decided: keep the "?" markers
- [x] Feed scales with the flock: one tap buys 3 minutes of feed (or what the pesos cover), and the agropecuaria's standing order (30.000, pausable, +10%) delivers when under a minute is left. Pacing sim at 60 min: 80 hens, hungry 0.5% of the time with the order
- [x] Playtest fixes: hens forage for 10 s (±40%) up to 90 px from their coop before going back to lay, so they spread out and don't swarm the door in step (~one egg per 15,5 s at ×1, about 2,3× slower). To keep the economy whole: eggs cost double (neighbour 600, tienda 750, chiva 900, super 1.300; fine 800), hens eat every 26 s. The neighbour buys at most a cartón (30 eggs), so a growing farm needs the stores; the chiva comes every 2 min for 200 and the super every 3 min for 300. Pacing sim at 60 min: sobrino ≈ 4,5 min, Gallinero ≈ 18,6 min, super ≈ 49 min, 77 hens; the basket is often full before the super (an incentive to buy stores)
- [x] No-feed deadlock: hens forage at 25% speed with no feed, so a broke farm can always recover
- [x] Hens die of old age: from 30 game min of age, a random chance per step (≈5 min more on average), never the last hen; a body for the flock, no cross; one-time tip 2 min before. The sim reports deaths per run (0 for the scripted player, who renews the flock first)
- [x] Broke and out of feed: the first time, Doña Fanny at the agropecuaria gives one sack free (a card from David, once per farm); after that David says to sell eggs until a sack is affordable
- [x] Export the game state for tuning (done: *Copy save (for tuning)* in the pause menu; the save keeps `stats.played`, `stats.away`, `stats.goalsAt` and a `history` sample a minute; `--from save.json` in the sim): a way to copy the save from the game (a button in the menu, or a `?debug` link, that copies it to the clipboard as JSON) so real play can feed the sim and balancing. Besides the save itself it needs what the save doesn't keep yet: time played (active and away), income per minute over time (a small sampled history), and when each goal was reached. Then a sim option to start from a pasted save
- [x] Pickup countdowns under the sell button (playtest: hard to plan without knowing what's coming): every active channel, soonest first; the super's line goes red with the fine when the basket is short

### Phase 6 — Darker (the arc, section 2)
- [x] Buildings: tap a coop to sell it (half the base prices of the coop, its levels and add-ons; never the last one), choose the slot when buying one (the free slots light up, the next tap builds there)
- [x] Defences can be tapped too, with a response mode: la torre gets *shoot first* (Don Efraín fires on a vacuna man before David is asked) or *wait* (David decides, pay or refuse, and he only shoots a refused one, as now)
- [x] La Planta de Beneficio on El Potrero: old hens → meat, the upgrade chain up to the salchichón and nuggets, rebalanced with the sim (slaughter becomes a profit loop on purpose: from the nuggets on, broilers bought for la planta pay)
- [x] Down from the planta's feathers: pillows; live plucking, naked hens, la abuela's ruanas. Feathers from the desplumadora up; la abuela sews Almohadas Sueño Divino (5 M, $40.000 a pillow, one every 6 s at most); live plucking is a toggle (a handful a hen every 2 min, naked hens lay ×0,6) until the ruanas (15 M). Sim (Attentive, 450 min): pillows ≈ 16% of income, nuggets ≈ 341 min (≈ 370 before)
- [x] Planta threats: the health inspector, vegan activists, meat thieves, the apagón and the cold room
  - [x] El inspector de sanidad: walks up to la planta every 12–18 min and fails it by level; the fine (1½ min of la planta), a mordida (half; his jefe may come back for double) or the seal (5 min without working or selling meat). Shot, the police captain comes. Away, the family pays the fine
  - [x] Activistas veganos: a protest by the corral every 12–18 min (from the desplumadora) that keeps the meat buyers away; tap them for tinto and empanadas, or they free the corral. Shot, a viral video loses every meat buyer and the police captain comes
  - [x] Ladrones de carne (from the line): over the fence behind la planta for a quarter of its cold room; tap to chase him off (he drops the sack); the Candado (3 M) stops 3 in 4; shot, the police come
  - [x] El apagón (from the line): la planta and la incubadora stop, the cold rooms warm (meat spoils after 20 s, eggs age 5×); the Planta eléctrica (8 M) runs through it on diesel
- [x] La Gallera on El Monte: fighting roosters, espuelas, bets; losers to the planta; gallos as yard guards
  - [x] El Monte (50 M) and la gallera (`gallera.js`) in three levels (patio 20 M, gradería 60 M, coliseo 150 M): gallos finos in cages with a fuerza, a rival gallero every 1–2 min with a matched gallo, three bets a level (a win pays 1,9×), the fight in the pit, the winner grows and rests, the loser goes to la planta; espuelas de carey (×1,4) and navajas (×1,8, needs the gradería); eight goals. Sim (Attentive, 600 min): El Monte ≈ 370 min, the coliseo ≈ 465, ≈ 110 fights a run, net bets 26% of income against 10% on gallos (first try: gallos at 2–12 M cost more than the bets made)
  - [x] Gallos as yard guards: a campeón (5 wins) out in the yard, a pet like Firulais: stops 5 in 10 zorros and chuchas (7 with navajas), stacking with the fences and pets; he doesn't fight meanwhile, la escopeta can shoot him. Sim: ≈ 25 threats a run stopped by him
- [x] Pacing (playtest: "Get 200 hens" turned into a waiting game, the hens getting dearer with nothing new to buy): the goal is now "Make sancocho of 10 old hens", a taste of la planta right before it. Sim, attentive: El Potrero ≈ 125 active minutes (was ≈ 170), la planta ≈ 133 (was ≈ 170)
- [x] Pacing after la planta (sim: income levels off at ≈ 1M a minute once the meat runs, bounded by the old hens, and the hens bought in between take most of it; El Monte came at ≈ 330 active minutes in half the runs, the Coliseo never): la planta, El Monte and la gallera cost about 40% less. Desplumadora 8 → 5M, línea 20 → 12M, salchichón 40 → 20M, nuggets 70 → 35M, El Monte 50 → 25M, gallera de patio 20 → 12M, gradería 60 → 36M, coliseo 150 → 90M. Sim, attentive: desplumadora ≈ 152 (was 168), línea ≈ 175 (203), salchichón ≈ 207 (262), El Monte and la gallera ≈ 231 (330, half the runs), gradería ≈ 252, the Coliseo ≈ 329 in 6 of 8 runs (never)
- [ ] Escalating protection: only **Los Muchachos** (who end up charging their own vacuna), built with prestige as its lead-in (see Phase 5). ~~Dóbermans, the double barrel, high voltage~~ dropped: the existing defences cover them (the pawn-shop gun is Don Efraín's semiautomático)
- [x] The darkness shows (`darkness.js`): 0–4, one step per act (la planta, la gallera, la oficina's notice, Los Muchachos), the dead pushing it up to a step ahead (3/8/15/25); David's portrait wears down (stubble, bags, grey, the thousand-yard stare), the scene's colour drains (CSS filter, 92% → 55% saturation), the cumbia slows, muffles and loses its instruments. A sold finca starts at 0
- [x] ~~A later plot: the narco turn~~ dropped: la oficina plays that role, and prestige gives the replay

### From play (2026-12-31)

- [x] **El taser de papá**: a sobrino perk (the primos share it), 400.000. The boys are a defence against el zorro and la chucha: the nearest boy off his phone runs at the fence and zaps it. Four mishaps: himself (flat on the grass), a hen (fried, or a golden egg), the pet (sulks under the house), the Recogetrón (runs wild, then breaks); after one the threat gets in. Later, if it's fun: the human intruders (thieves, vegans, the inspector, the tramposo, a nephew running at los sicarios) and his dad coming back for it
- [x] David talks less: everyday lines are said 3 times, then only now and then (1 in 4, at most every 3 minutes per line); the golden egg 3 times and never again
- [x] Tapping the 🎯 goal shows where it's bought (found in play: nobody could find *Línea y cuarto frío*, which lives in la planta's panel)
- [x] La escopeta couldn't hit the gallinazo (found in play): it's a target now. Shot down, it falls into the yard, and with the cal's odds its omen goes with it; otherwise the outbreak comes at once
- [x] **El Carné de manipulación de alimentos** (asked for in play: the inspector had no defence): a fake, 600.000 in la planta's panel from its first level. On the wall it halves his chance of failing la planta, but caught, the fine goes ×1,25, ×1,5, ×2, ×2,5 the more visits in a row he sees it; a visit in the drawer and he forgets. A fixed penalty would leave the toggle one right answer (at ×2 it breaks even at every level), hence the climb. His jefe always fails la planta: hide it
- [x] David's questions fit on a phone: held sideways, the inspector's other answers and his timer were off the screen. A smaller David on short screens, a wide card without him sideways, and any dialog that's still too tall scrolls.
- [x] Hens age faster (found in play: la planta sat waiting for old hens): old at 15 game minutes instead of 20, dying from 22.5 instead of 30. Killing healthy hens stays a loss on purpose (a piece is worth far less than her eggs and her replacement). Sim (Attentive, 180 min): Recogetrón 54.6 min (was 53.8), la planta 127 (was 125), ≈ 13% more hens sent to la planta
- [x] David talks less again (found in play: the bubble kept covering the top of the farm, worst on a phone): everyday lines 2 times instead of 3, and never within a minute of another line; getting paid said twice and then never (the coin and the pesos float say it); an egg gone bad and the first renewed hens once ever; full basket, tray and yard as everyday lines

### Bugs

- [x] The farm froze early on with no card to close (found in play, after buying hens): la ruleta's tip card (and the old hens') asked for David's 'happy' face, which has no frame, so the card threw before it opened. 'happy' is now his idle face and any unknown frame falls back to it; a browser test covers it
- [x] Code review sweep (three reviewers over the simulation, the late-game modules and the UI; each finding checked before fixing):
  - Shooting la oficina's kid on his way home sent a second letter; the wheel's La vacuna slice did nothing during the deal; Don Efraín's burst kept "hitting" a target that had died between rounds; a shot while the police walked off brought no police
  - A tab closed while hidden lost the hidden time; back in a hidden tab, a threat, a vacuna or a chiva sale could come twice; a reload paid la vacuna twice
  - `planta.refill` grew without an incubadora, so a later one hatched the flock back for a few eggs; away laying ignored hens los sicarios killed; a shot Recogetrón emptied trays while away
  - David came back alive on the title screen if the page closed during the ruleta rusa's death; Enter on a focused button could stack two "sell this coop?" dialogs and sell two coops; tips ran behind la ruleta rusa
  - Left for later (fixed in the backlog review, see below): a threat brought back by a reload rolls its defence again; los sicarios come back with a full magazine after a reload

- [x] A Fiscalía raid while away was listed as "Supermercado fines" in the vacation report (found by the browser tests). Fixed: its own row, *Fiscalía raids on la oficina's camioneta*

- [x] A threat brought back by a reload rolls its defence again (a reload can turn one the fence let through into one it stops); los sicarios come back with a full magazine. Fixed: `pending` keeps the stopper's id and the parrillero's rounds left (and hens hit)
- [x] Browser tests for los sicarios, the colecta and la gallera (a won bet starts los sicarios, the tramposo caught at the cages; los sicarios over a reload and blown up by la escopeta; a colecta declined and given)
- [x] The first-time cards on a new farm: checked in the sim (`--log` lists them). The plague stacked three cards in half a minute (gallinazo, sick hens, the vacuna advice) and the first fox brought the defence advice seconds later. Fixed: advice and tip cards wait for 30 s of quiet after a card (`CARD_GAP`); what's left close together is two real events (the gallinazo, then the outbreak 25 s on)

- [x] Refreshing during la vacuna made the extortionist vanish, unpaid (the visit lived only in the runtime world). Fixed: the save keeps `pending` (`pendingVisits` in world.js): la vacuna, the police and the sister on the road or at the gate walk up again after a reload, a refused vacuna's revenge and police or a sister still to come keep their timers, and a threat at the fence or in the yard comes back to the fence

---

## 8. Open questions
1. ~~Mood board access~~ → PDF, see section 0
2. ~~Platform~~ → mobile first (from mood board)
3. ~~Title~~ → "David's Chicken Farm" (was the working title "The Egg Finca"): on the title screen "David's" small over "Chicken Farm"
4. ~~Tone~~ → dark: attacks shown on screen, pixel blood, memorial moment
5. ~~Language~~ → English with Colombian Spanish words/slang mixed in
6. ~~Scene~~ → horizontally swipeable farm that grows with new areas
7. ~~Sound~~ → effects + music, generated with Web Audio
