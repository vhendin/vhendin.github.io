# The Egg Finca

A darkly humorous pixel-art idle game about **David**, a Colombian chicken farmer. Mobile first.
Design and roadmap: [`CHICKEN_FARM_PLAN.md`](../CHICKEN_FARM_PLAN.md).

> Status: **Phase 2 — idle depth, in progress**. Hens lay in coops; you collect eggs (or hire helpers to), sell them to the neighbour when she visits (or through the tienda, the chiva and a supermarket contract), and buy hens, coops, upgrades, feed, baskets and the next farm area.

## Running locally

The game uses ES modules, so it needs a local server:

```sh
npx http-serve -p 3002 -c-1
```

`-c-1` turns off caching. Without it the browser keeps modules for an hour and can mix old and new files after an edit (e.g. "doesn't provide an export named …").

- Game: <http://localhost:3002/chicken-farm.html>
- Sprite gallery: <http://localhost:3002/chicken-farm.html?sprites>
- Skip the intro dialog: <http://localhost:3002/chicken-farm.html?nointro> (also marks it as seen in the save)

## How it plays

- Hens only lay with a **seat in a coop**. Between eggs a hen forages: she walks to spots up to 90 px from her coop and pecks at each for 1,5–4 s, so the flock spreads over the yard. The laying clock runs 10 s (±40% per egg, so hens don't move in step) at laying ×1 (coop level and add-ons speed it up), then she walks back to the nest (~4,3 s) and sits (1,2 s), so a hen at ×1 lays about one egg every 15,5 s. The eggs/s stat (`henRate`) counts all three. Every hen eats one *ración* of feed every 26 s, laying or not; with no feed they scratch for bugs and lay at a quarter of the speed (so the farm can never get stuck).
- **Feed** comes in sacks of 50 raciones (5.000 each). One tap on *Bultos de concentrado* buys enough sacks for 3 minutes of the whole flock eating, or as many as the pesos cover. The *Pedido de la agropecuaria* (30.000, bought once, pausable) delivers the same amount (+10% fee) whenever less than a minute of feed is left; a 🛵 floater at the gate shows each delivery.
- **Hens get old**: a hen lays at full speed for 20 game minutes, then she's old: pale feathers and comb, a laying clock at 30% (about 40% of the eggs, with the walk and the sit), the same feed, and she keeps her seat. The flock is tracked as a whole: `henAges` holds the hens' ages in batches (oldest first, hens bought within 30 s share a batch, next to the plain `hens` count), and hen *i* in hen order is the *i*-th oldest, so the old hens are the first ones and also hold the first seats. Hens only age while the farm is played: time away doesn't make them older. Once a hen is old, the shop shows *Gallinas viejas* under the hen row (its buttons ignore taps for a second after it pops in, since it pushes the shop down), with two bulk buttons for all the old hens (David always keeps at least one hen): **Jubilar** retires them to the pasture, and every retired hen ever gives the whole flock +0,5% laying, up to +15% (`retired`); **🍲 Sancocho** (asks first: there's no taking it back) pays 35% of what each one cost at her place in the flock, so it's always less than buying them back. Hens leaving float a 🌿 or 🍲, and David gives a one-time tip when the first hens get old. Fewer hens also make the next hen cheaper again.
- **La incubadora** (`INCUBATOR`, shop row under the old hens, shown once a hen is old) renews the flock: *Incubadora casera* (25.000, 4 eggs at a time) → *de gabinete* (250.000, 12) → *Planta incubadora* (2 millones, 40). While there are old hens no chick is on its way for, it takes basket eggs, hatches them in 60 game seconds (4 in 5 hatch, 🐣 floater), and the pollitos peep about in front of the house for 120 s. A grown one takes the oldest hen's seat: the old hen retires to the pasture (🌿, counts towards the +15% bonus) and a young hen walks out of the house, so the flock stays the same size. It never hatches without an old hen to replace, so it can't grow the flock past the hen prices, and the old hens bring in no pesos (no sancocho loop). One batch at a time keeps up with about 3, 10 and 32 hens getting old a minute (flocks of ~60, ~190 and ~640). It runs only while you play, like ageing. Replacing a hen this way costs about an egg and a few minutes; buying her back would cost her full price, which a young hen never earns back. David gives a one-time tip once a hen is old and the casera is affordable.
- **Boosts** (`BOOSTS`): from 4 hens and 2½ minutes in, one turns up somewhere in the yard every 2–4 game minutes and lies there for 20 real seconds (it bobs, blinks at the end, and an edge button shows its icon when it's out of view); tap it to use it for 60 game seconds. *Tinto* ☕: helpers walk and pick up twice as fast, and a tap scoops up the eggs within 14 px. *Vallenato* 🪗 (an acordeón in the yard): hens lay twice as fast. *Aguardiente* 🍶: every buyer pays 1,5× per egg, but David is drunk and 15% of the eggs he hands over break on the way (taken from the basket, not paid; `stats.broken`). Different boosts run side by side, each with a yellow line and countdown above the pickups; picking up a running one starts its clock again. The first of each kind gets David's explanation. They only exist while you play: offline they neither turn up nor run out, and no sale away uses aguardiente. In the sim they bring about 4% more income and the goals 1–3 active minutes sooner; tinto and vallenato do little once the buyers are the limit (the basket is full most of the mid game), aguardiente always pays.
- Hens without a seat just eat and wander. Seats fill in hen order, so they move in as soon as a coop is built or upgraded. The top bar shows 🐔 hens/seats (red when hens outnumber seats).
- **Coops** stand in fixed slots (3 small in La Casa, 3 big in El Gallinero) and level up: Nido de cajón (2 seats) → Gallinerito (6) → Gallinero de teja (12) → Galpón (30, big slots only) → Galpón moderno (80). Each level lays faster. From level 2, hens go inside to lay and the egg rolls out of the door.
- Tap a coop (or its button in the shop) to open its panel: upgrade it, or buy add-ons (wood shavings, perches, light bulb, vallenato radio, Virgen del Carmen sticker for golden eggs, a little flag on the roof).
- Tap eggs to put them in the basket (golden eggs, 1%, count as 25). The yard holds at most 40 eggs; then laying stops. Eggs on the ground go bad after 60 game seconds (they blink for the last 10, then vanish with a 💨).
- **The basket has a size**: Canasta (50) → Huacal (150) → Cuarto de huevos (400) → Cuarto frío (2.000), bought in the shop. When it's full, eggs stay on the ground. The top bar shows 🥚 eggs/room.
- **Basket eggs go bad too**: each basket keeps eggs for a while (Canasta 5 min, Huacal 8, Cuarto de huevos 12, Cuarto frío 60, in game time, so ×4 speed rots them 4× faster). The basket remembers egg ages in batches (`basketAges`, oldest first, next to the plain `eggs` count); every sale takes the oldest first, and eggs past the shelf life are thrown out. A bigger basket also lengthens the life of the eggs already in it. The 🥚 count turns orange (with a tooltip) while some eggs go bad within a minute, and David gives a one-time tip the first time it happens.
- **Selling**: a neighbour walks up the road to the gate every 20–40 s and waits 30 s. Only then can you sell (600 pesos an egg). She wants a handful (6–12) plus about what the flock lays between two visits, but never more than a cartón (30 eggs): one household only eats so many eggs, so a bigger farm needs the stores. The button can't be spammed. If she leaves with nothing, David hears about it. The sell button shows who's there, how many they want and the countdown.
- **⏩ Game speed** (bottom-right of the scene): ×1 → ×2 → ×4, saved with the game. Everything runs faster, eggs going bad included, so at ×4 there are only 15 real seconds to pick an egg up. The countdowns on the sell button and in the shop show real time.
- **The shop has tabs**: *Granja* (hens, old hens, coops, feed, basket, areas), *Ventas*, *Ayudantes* and *Defensa* (once threats have started). A red dot marks a tab that got a row you haven't seen (a perk after hiring, a new area, Defensa opening); opening the tab clears it. A tip that points at a shop row opens its tab first. On a wide screen the shop is as tall as the farm column beside it and the tab scrolls inside it; on a phone it's stacked under the farm as before.
- **⏸ Pause** (next to the speed button, or P / the space bar): the farm stops (no laying, eating, ageing, visitors, threats or la vacuna's patience) and a dim *Pausa* cover lies over the scene; tap it (or ▶) to play on. You can still pan and shop, but not tap the farm. Not saved: a reload plays on. A tab hidden while paused stays paused (no catch-up on return); a closed tab is time away as usual.
- **Ventas** (sales channels), bought once in the shop, collect from the basket on a timer and pay more per egg. Each has a *Pausar/Activar* button so they don't fight over the eggs, and the neighbour asks only for what the active channels leave over:
  - *Tienda de la esquina* (20.000): 20 eggs every minute at 750, but on *fiado*: Don Chepe pays 1–2 minutes later, and 1 time in 10 never. The shop row shows what he owes.
  - *Chiva a la plaza* (90.000, needs El Gallinero): the painted bus drives along the road every 2 minutes, stops at the gate for 4 s and takes up to 200 eggs at 900, cash.
  - *Contrato con el supermercado* (600.000, needs the Cuarto de huevos): 300 eggs every 3 minutes at 1.300. Every missing egg costs an 800-peso fine; David warns 30 s ahead if the basket is short.
  - *Planta de huevo líquido* (3 millones, needs the supermarket contract and the Cuarto frío): a tanker truck takes up to 1.000 eggs every 3 minutes at 500, the lowest price of anyone, but only what the other active channels' next pickups leave in the basket (so it never empties the basket before the super). The neighbour's demand doesn't count it. The outlet for a big flock once the other buyers are full.
  - **Next pickups** (under the sell button): one line per active channel, soonest first, with the eggs it takes and a real-time countdown. The chiva's countdown runs until it leaves loaded ("on the road" while it drives in). The supermarket's line turns red, with the fine, while the basket holds fewer than 300 eggs. Paused channels aren't listed.
- **Ayudantes** (helpers) collect eggs for you:
  - *El sobrino* (6.000) walks to the nearest egg that fits in the basket, but takes phone breaks. Perks: lunch (6.000, +40% speed), *Atender la puerta* (he sells to the neighbour once the basket covers her order, or just before she leaves), cutting his data plan (half the phone breaks) and the *Balde* (90.000: a bucket, so at every stop he also scoops up every yard egg within 16 px; about doubles his eggs/s in a busy yard).
  - *Los primos* (needs the sobrino): up to 3 more nephews, Brayan, Yeison and Stiven, each in his own cap and shirt. 20.000, then 60.000, then 180.000 (×3 each). They work like the sobrino and get all his perks. Each adds ~1,25 eggs/s (with lunch and no data plan), so picking power grows with the flock: the sobrino plus 3 primos pick ~5 eggs/s.
  - *Recogetrón 3000* (400.000, needs El Gallinero): faster, never on his phone. Perks: oil (120.000, +50% speed) and the *Doble pinza* (350.000: a second gripper, half the time per pick-up, ~+35% eggs/s).
  - About half a helper's time goes into stopping to pick an egg up, so the perks that act on the stop (balde, pinza) help far more than walking faster.
  - Walking egg to egg, a helper picks up only ~1–2 eggs/s, far less than a big flock lays. Helpers pick what's worth most per step walked, so a roll-out tray beats a single egg nearby.
- **Roll-out trays**: from the Gallinero de teja (level 3) up, a coop can get *Nidos de rodillo* (add-on, 30.000 × coop level). Its eggs roll into a tray by the door (40 / 100 / 250 eggs for level 3 / 4 / 5) instead of the yard: they don't go bad, one tap on the coop empties the tray into the basket (a coop with an empty tray opens its panel), and a helper takes a whole tray per trip once it has 5 eggs. Golden eggs are too big and still roll into the yard. A full tray spills into the yard again (David warns once).
- **Banda transportadora** (1,2 millones, needs El Gallinero, under Ayudantes): a conveyor belt in front of the coops, from the last coop to the house, that empties every tray into the basket as fast as the hens lay. Eggs ride it while it's busy. Pacing sim: sobrino + trays collect ~5–6 eggs/s at 80 hens, sobrino + robot + trays or the belt collect everything.
- The farm is wider than the screen: swipe/drag (or arrow keys, trackpad) to pan. Yellow arrows at the edges show eggs out of view; tap one to jump there.
- Areas unlock left to right: *La Casa* (start), *El Gallinero* (bought in the shop, three big coop slots), *El Potrero* and *El Monte* ("ahorita").
- **Threats** (`threats.js`): once the flock first reaches 8 hens, something comes for the farm every 2–4 game minutes, sooner as the flock grows (never under 1 min). Two kinds so far, one at a time:
  - **El zorro** kills hens in the yard (hens inside a coop are safe): 1, plus one more per 60 hens, up to 4, and never David's last hen.
  - **La chucha** eats eggs: yard eggs first (not golden ones), then the fullest roll-out tray, then the basket by the house (in bites, oldest eggs first): 6 + a quarter of the flock.
  - It first lurks behind the back fence under a red "!" for 5 real seconds (real time, so ×4 speed still gives you time to react), never behind a coop or the house. David shouts (the first time of each kind he explains: tap it). If it's out of view, that side's edge arrow turns red with 🦊/🐀 and jumps to it. Then it jumps in and goes for its target. **Tap it** while it lurks or hunts to chase it off ("¡Fuera!").
  - **Dark, not whimsical**: a killed hen leaves a body (on her side, legs up, in blood and feathers) for 30 game seconds. Once nothing is hunting in the yard, up to 5 of the nearest free hens (within 100 px) walk over, stand round it facing it and peck: the body shrinks in three steps (whole, pecked open to the ribs, bones) and counts as feed while they eat (10 raciones with all 5 at it the whole time; hens don't lay while eating). It also leaves a white cross with a flickering candle by the fence for 10 game minutes (`memorials`, saved). When the fox is gone David mourns with a sad face (a tear); a sad message isn't replaced by chatter until it times out. The first loss on a farm without defences adds his advice to buy some, and the Defensa section blinks.
  - **Defensa** (shop tab, shown once threats have started; `defences`): *Cerca de púas* (150.000, stops 40% of foxes), *Cerca eléctrica* (2.000.000, needs the púas, 75%; the best fence counts), *Firulais* the dog (250.000, 60% of foxes) and *Michi* the cat (120.000, 60% of chuchas). They're priced to take saving for: at 8 hens (≈ 20.000 a minute) the first pet is about 10 minutes away, so the first threats land on an open farm. A pet sleeps by the house and runs at the threat while it lurks (the warning lasts until he gets there); a fence holds at the end of the warning (⚡ ¡zzzt!). A pet and a fence stack: púas + Firulais stop 76%, the electric fence + Firulais 90%. Each row shows the current chance.
- **La Vacuna** (extortion): once the cash first reaches 50.000, a man in sunglasses and a gold chain walks up the road to the gate every 5–8 game minutes (while the farm still has 50.000) and wants 15% of the cash, rounded to 1.000. A dialog asks (the first time David explains what "la vacuna" is): **Pagar** or **No pago**. He waits 15 real seconds (30 the first time), shown as a draining red bar; no answer counts as a refusal, so leaving the question open can't keep the farm earning for free. Refused, 20–40 game seconds later 10% of the flock (at least 1, at most 8, never the last hen) disappears from the open yard (💨, a cross each). Away from the farm the family pays him, once per absence at most (in the report). Countermeasures (celador, cameras, palanca) come later.
- **Questions that can't be missed**: choices (la vacuna, the sancocho) open a dialog with David's portrait over the game (`ui.ask`); the game keeps running behind it, and its buttons ignore taps for 0,6 s so a tap meant for something else can't answer.
- **David's goals** (`goals.js`): one goal at a time under the pickups (🎯, with progress for counts and the reward), from "Get 4 hens" to "Get 200 hens" through every building, helper and sales channel (`GOALS` in data.js, 24 goals). Met: the farm pauses under a popup with pixel confetti (none with reduced motion): David, the goal, the reward and the next goal; *¡Cobrar!* pays the reward (a floater) and play goes on. Until it's collected nothing is paid, so a reload with the popup open shows it again. A goal already met when it comes up (an older save, or done early) is skipped without a reward, so an older farm starts at its next real goal. Tap the line to hear it again. The first announcement after loading waits 15 s, and nothing comes up while the vacation report is open.
- **David** is not in the yard: his portrait sits in the sky corner and shows his mood (happy, worried when feed runs out or the yard is full, surprised for golden eggs, big buys and threats, sad when hens die). He talks in a speech bubble; tap him for a quip.
- **Tips instead of a tutorial**: the intro is a short welcome. After that David gives one tip at a time, each once per farm, when it becomes useful: buy a second hen, tap an egg, sell to the neighbour, hens without a seat, low feed, a coop upgrade you can afford, the sobrino, los primos (once the sobrino is hired and 20 eggs lie in the yard), the tienda, the feed order (from 12 hens), roll-out nests (once a coop can take them), the belt, the next area, the first old hens, eggs gone bad in the basket and (after 3 minutes) the speed button. The first warning of each threat and the first loss without defences are one-time explanations too (saved in `tips` as `threat-fox`, `threat-chucha`, `defence`). At least 8 s pass between tips, a tip closes once you've done what it says, and the shop row, button or coop list it talks about blinks with a dashed frame. Seen tips are saved (`tips`). The feed and basket-full warnings also point at their shop rows.
- Hens without a seat in a coop have a bobbing **?** over their heads.
- The neighbour, the chiva and the helpers are drawn in the scene: she and the chiva use the road at the front, the helpers in the yard (📱 floaters show the nephews' phone breaks).
- The game autosaves to `localStorage` (`egg-finca-save-v1`) every 10 s and when the tab is hidden. "Start over" in the footer wipes it.
- **Offline progress**: time away (a closed tab, or a tab in the background) is caught up on return, up to 2 h, in a quick 1 s-step simulation without walking hens. Hens lay as usual (they don't age while you're away), but only helpers pick up eggs from the yard (at their measured pick rate: each nephew ≈ 0,9–2,7 eggs/s with perks, robot ≈ 1,8–3); roll-out trays are emptied by the belt or, with any helper hired, by the helpers; eggs nobody picks up go bad, basket eggs past their shelf life are thrown out (both count as "went bad" in the report), and the basket cap still applies. Only automated sales happen: the sales channels (fiado and supermarket fines included) and the sobrino at the gate if he has *Atender la puerta*. Feed and the feed order work as live. Threats come on the same timer with the same defences, but mildly: nobody taps them, the fox takes at most 3 hens per absence (crosses go up by the fence), and the chucha eats from the trays and the basket; the report lists hens lost, eggs eaten, visitors the defences stopped and what the family paid la vacuna (after a short absence David still tells you if something got in). An absence of more than 10 minutes is **David's vacation**: without him the helpers pick up only 70% of the eggs they would, he spends whatever the farm made beyond its costs on the trip (`OFFLINE.keep` = 0: none of the surplus stays), so a vacation about breaks even, and back home he tells you where he went and what happened. **The vacation report** is a card over the paused farm, open until you tap *¡Hágale!*: David's face (sad after a fox, worried after hunger, fines or the chucha), where he went and for how long (and if the farm stopped at the 2 h cap), then one row per thing that happened (eggs laid, picked up, sold and for how much, the trip, fines, la vacuna, eggs gone bad, the feed running out, hens the zorro got, eggs the chucha ate, visitors the defences stopped; the bad ones in red), and the pesos gained or lost since you left (`net` in the report: sales, the trip, fines, la vacuna and feed deliveries together). No tips appear behind it, and a goal popup waits 3 s after it closes. **Idle keeps the farm afloat; only being there makes it grow**: with good automation the cash comes back about where it was, and a farm whose sales don't cover feed, fines and la vacuna loses pesos (the trip is then free). Losses away (hens to the fox, eggs gone bad) are the slow slide. Shorter absences (switching apps, a quick break) are caught up at full rate, without a report.

## Files

| File | Purpose |
|---|---|
| `chicken-farm.html` | Page shell, loads fonts, CSS and `main.js` |
| `resources/styles/chicken-farm.css` | Cream UI, thick borders, hard shadows, gallery styles |
| `resources/scripts/chicken-farm/main.js` | Entry point: `?sprites` → gallery; otherwise boot, fixed-step loop (50 ms), tap handling, autosave, the vacation report card and the short-absence remark |
| `resources/scripts/chicken-farm/data.js` | All balance numbers, shop items, coop levels, add-ons, areas with coop slots, and texts |
| `resources/scripts/chicken-farm/state.js` | Saved state, save/load, prices (`base × growth^bought`; hens `base × (1 + bought/10)^1.5`), buy/sell actions, sales channels |
| `resources/scripts/chicken-farm/world.js` | Runtime farm: hen AI (wander, walk to coop, go inside, lay), la incubadora (hatching, chicks, renewing old hens), boosts (drop, countdown, tap hit test), feed use, ground eggs, helper AI (fetch eggs or whole trays, phone breaks), roll-out trays, the conveyor belt, the neighbour's visits, sales channel timers, fiado and the chiva, tap hit tests |
| `resources/scripts/chicken-farm/threats.js` | Live threats: the timer's spawn, warn → hunt → flee, the fox and the chucha, tap to shoo, pets (Firulais, Michi), bodies and memorials; la vacuna's visit, answer and revenge |
| `resources/scripts/chicken-farm/goals.js` | David's goals: when each is met, skipping met ones, paying rewards on collect |
| `resources/scripts/chicken-farm/scene.js` | Swipeable camera, parallax layers, cached ground, y-sorted drawing, edge arrows (red for a threat out of view), floating text |
| `resources/scripts/chicken-farm/offline.js` | Offline progress: catches up time away on the saved state (laying, helper pick rate, trays and the belt, feed, channels, the sobrino at the gate, mild threats) and returns the report |
| `resources/scripts/chicken-farm/tips.js` | David's tips: when each one fires (rules in priority order), one at a time, highlight targets |
| `resources/scripts/chicken-farm/ui.js` | Top bar, David's portrait dock + speech bubble, sell button, shop with tabs, coop panel, questions, goal popup with confetti, intro dialog, number formatting |
| `resources/scripts/chicken-farm/sprites.js` | Palette and all sprites written as code; outline + pre-render to canvases |
| `resources/scripts/chicken-farm/render.js` | Canvas helpers (`makeCanvas`, `drawSprite`, `frameAt`), animation loops, gallery + preview scene |

Planned later: `audio.js` (see the plan, section 6).

## Tuning with the sim

`tools/egg-finca-sim.mjs` plays the game headless in Node (no browser, no server): it imports the real `data.js`, `state.js`, `world.js`, `threats.js`, `goals.js` and `offline.js` and runs them in the game's own 50 ms steps, so a balance change shows up exactly as the game would play it. 40 two-hour runs take a few seconds (one worker thread per run).

```sh
node tools/egg-finca-sim.mjs                          # both profiles, 20 seeds, 2 h
node tools/egg-finca-sim.mjs --profile attentive --seeds 5 --minutes 60
node tools/egg-finca-sim.mjs --set HEN.layEvery=12 --set CHANNELS.2.price=1500
node tools/egg-finca-sim.mjs --seeds 1 --log          # one run, every purchase and threat
```

- **The player** is a script: it taps eggs (1,5 a second, the oldest first, and empties a roll-out tray once it has 10), sells to the neighbour when she arrives, taps a share of the threats, answers la vacuna, picks up 80% of the boosts (after its reaction time; on a tinto its taps scoop) and collects goals at once. It buys towards **David's current goal**; while that's more than 90 s of income away, it spends on fillers costing at most a quarter of the goal: fixes when something goes wrong (the feed order; a bigger basket and the next sales channel when the basket keeps filling up, the channel at any price; a primo when eggs go bad; helper perks; roll-out nests; a fox defence after losing hens; the incubadora's next level when old hens pile up faster than it renews them; old hens out and bought back at once when a third of the flock is old and the pesos cover it), else the best laying buy per peso (a hen, seats, or a laying add-on). Feed money is kept aside first.
- **Profiles** (`PROFILES` at the top of the script): *Attentive* plays in one sitting; *Sessions* plays 10 minutes, then is away 2 hours (the real `catchUp`, vacation included), and again, which is how the game is really played.
- **Active minutes**: every time in the report is time on the farm, added up over the sessions; time away isn't counted (`--minutes` too).
- **`--set PATH=VALUE`** changes any number in `data.js` for that run (`HEN.layEvery`, `COOP_LEVELS.3.cost`, `GOALS.0.reward`…), so a change can be tried before it's made. A path that doesn't exist is an error.
- **The report** (active minutes, median and 10th–90th percentile over the seeds): when each goal was met and the first threat came; hens, eggs/s, income per minute and cash every 10 minutes; eggs laid and sold per minute (sold flat below laid = the buyers are the limit); eggs gone bad or eaten, time hungry, time with the basket full, threat losses (killed hens at their replacement price, eaten eggs at 600) as a share of income before and after the first defence, la vacuna, fines, goal rewards and (sessions) away net pesos vs live income and old hens at the end; the farm at the end.
- **Targets** (`TARGETS` at the top, from the plan's section 5) are checked against the medians and marked ✓ / ✗; a share with nothing to measure yet is shown as *no data*.

It measures pacing, not fun: the bot doesn't get bored, misread the shop or play at ×4. Phone playtests still decide how it feels.

## Numbers

Money is Colombian pesos (COP; Colombians also write `$`, so on wider screens the top bar adds a small "COP" label). Prices are roughly realistic: an egg sells for 600 pesos (≈ 15 US cents), about what a Colombian egg costs. Pesos use Colombian formatting and the Spanish long scale: `12.500`, `2,5 millones`, `1,5 mil millones`, `1 billón` (10¹²). The top bar has no room for that on a phone, so it uses a short form from a million up: `12,3 M`, `1,23 mil M`, `B` for billones (`formatShort`; below a million the full number, `999.999`, is as short as any abbreviation); totals ("/2.000") are printed small after the value, and with truly huge numbers the bar wraps to a second row rather than overflow. The page can't be zoomed (no pinch, no double-tap zoom): `touch-action: pan-x pan-y`, `user-scalable=no`, and iOS Safari's gesture events are cancelled.

## Sprites

- Each frame is a list of strings; every character is a key in `PALETTE` (`.` = transparent).
- Larger sprites (coop, nest, David) are painted with a small helper (`rect`, `px`, `blit`) that outputs the same string rows.
- Sprites with `outline: true` get a 1px dark-roast (`#2A1A12`) outline at build time, which adds 1px on each side (a 14×14 hen becomes 16×16).
- `buildSprites()` renders every frame once to an offscreen canvas at 1×; the scene draws them at a low internal resolution (240×160) scaled by an integer factor with smoothing off.
- `drawSprite(ctx, img, x, y)` anchors at the bottom centre (the sprite's feet).
- `toPixels()` has no DOM dependency, so a Node script can render the same data to PNG for review.

Current sprites:

| Sprite | Frames | Size |
|---|---|---|
| `hen` | idle, blink, peck, sit | 16×16 |
| `henOld` | the hen's frames with faded feathers and a pale comb | 16×16 |
| `henDead`, `blood` | idle (a killed hen on her side; blood and feathers under her, no outline) | 18×9, 20×5 |
| `fox`, `chucha` | idle, run (the threats; the opossum adds two greys to the palette) | 18×12, 17×9 |
| `dog`, `cat` | idle, run (Firulais and Michi) | 16×12, 13×9 |
| `cross` | a, b (memorial cross with a flickering candle) | 10×13 |
| `alert` | idle (red "!" over a lurking threat) | 5×10 |
| `chick` | idle, hop (the incubadora's pollitos, in front of the house) | 10×9 |
| `tinto`, `vallenato`, `aguardiente` | idle, b (boosts in the yard: a steaming cup, an acordeón breathing, a bottle with a glint) | 10×11, 12×9, 6×12 |
| `egg`, `goldenEgg` | idle | 8×10 |
| `question` | idle (over hens without a seat) | 7×9 |
| `tray` | empty, some, full (roll-out tray by a coop door) | 16×7 |
| `nest` | idle | 18×11 |
| `coop`, `coopBig` | idle (coop levels 2 and 3) | 32×26, 38×30 |
| `galpon`, `galponModern` | idle (coop levels 4 and 5) | 74×26, 74×28 |
| `flag` | idle (roof add-on) | 8×9 |
| `david` | idle, blink, worried, surprised, sad (based on a photo reference: quiff, round glasses, grin); the UI shows the top 28 rows as a portrait | 32×48 |
| `vecina` | idle, walk (the neighbour, with a basket) | 16×19 |
| `vacuna` | idle, walk (the extortionist: sunglasses, leather jacket, gold chain) | 16×19 |
| `sobrino` | idle, walk, phone | 14×19 |
| `primoRed`, `primoGreen`, `primoWhite` | the sobrino recoloured (cap, shirt) for Brayan, Yeison and Stiven | 14×19 |
| `robot` | idle, walk (Recogetrón 3000) | 16×18 |
| `chiva` | idle, bob (the painted bus; `bob` lifts the body for a bumpy road) | 62×36 |
| `house` | idle (farmhouse) | 58×40 |
| `signForSale`, `signSoon` | idle (locked area signs) | 14×14 |
| `bush`, `palm` | idle | 16×10, 20×42 |
| `fence` | idle (tile, no outline) | 16×12 |
| `grass`, `dirt` | idle (tiles, no outline) | 16×16 |

To add a sprite: write its rows (or a `paint()` function) in `sprites.js`, register it in `SPRITES`, and check it in the `?sprites` gallery.
