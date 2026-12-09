# The Egg Finca

A darkly humorous pixel-art idle game about **David**, a Colombian chicken farmer. Mobile first.
Design and roadmap: [`CHICKEN_FARM_PLAN.md`](../CHICKEN_FARM_PLAN.md).

> Status: **Phase 1 — playable core**. Hens lay, you collect and sell eggs, and buy hens, nests, feed and the next farm area.

## Running locally

The game uses ES modules, so it needs a local server:

```sh
npx http-serve -p 3002
```

- Game: <http://localhost:3002/chicken-farm.html>
- Sprite gallery: <http://localhost:3002/chicken-farm.html?sprites>

## How it plays

- Hens wander the yard and lay an egg every few seconds. Each egg eats one *ración* of feed; with no feed, no eggs.
- Hens with a nest (two per *nido de cajón*) walk to it to lay and lay twice as fast as hens without one.
- Tap eggs to put them in the basket (golden eggs, 1%, count as 25). The yard holds at most 40 eggs; then laying stops.
- **Vender huevos** sells the whole basket to the neighbour at the gate (500 pesos each).
- The farm is wider than the screen: swipe/drag (or arrow keys, trackpad) to pan. Yellow arrows at the edges show eggs out of view; tap one to jump there.
- Areas unlock left to right: *La Casa* (start), *El Gallinero* (bought in the shop, room for 8 more nests), *El Potrero* and *El Monte* ("ahorita").
- **David** is not in the yard: his portrait sits in the sky corner and shows his mood (happy, worried when feed runs out or the yard is full, surprised for golden eggs and big buys). He talks in a speech bubble; tap him for a quip.
- The game autosaves to `localStorage` (`egg-finca-save-v1`) every 10 s and when the tab is hidden. "Start over" in the footer wipes it. No offline progress yet.

## Files

| File | Purpose |
|---|---|
| `chicken-farm.html` | Page shell, loads fonts, CSS and `main.js` |
| `resources/styles/chicken-farm.css` | Cream UI, thick borders, hard shadows, gallery styles |
| `resources/scripts/chicken-farm/main.js` | Entry point: `?sprites` → gallery; otherwise boot, fixed-step loop (50 ms), tap handling, autosave |
| `resources/scripts/chicken-farm/data.js` | All balance numbers, shop items, areas, nest slots and texts |
| `resources/scripts/chicken-farm/state.js` | Saved state, save/load, prices (`base × growth^bought`), buy/sell actions |
| `resources/scripts/chicken-farm/world.js` | Runtime farm: hen AI (wander, walk to nest, sit, lay), ground eggs, tap hit tests |
| `resources/scripts/chicken-farm/scene.js` | Swipeable camera, parallax layers, cached ground, y-sorted drawing, edge arrows, floating text |
| `resources/scripts/chicken-farm/ui.js` | Top bar, David's portrait dock + speech bubble, sell button, shop, intro dialog, number formatting |
| `resources/scripts/chicken-farm/sprites.js` | Palette and all sprites written as code; outline + pre-render to canvases |
| `resources/scripts/chicken-farm/render.js` | Canvas helpers (`makeCanvas`, `drawSprite`, `frameAt`), animation loops, gallery + preview scene |

Planned later: `events.js`, `audio.js` (see the plan, section 6).

## Numbers

Pesos use Colombian formatting and the Spanish long scale: `12.500`, `2,5 millones`, `1,5 mil millones`, `1 billón` (10¹²).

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
| `chick` | idle, hop | 10×9 |
| `egg`, `goldenEgg` | idle | 8×10 |
| `nest` | idle | 18×11 |
| `coop` | idle | 32×26 |
| `david` | idle, blink, worried, surprised (based on a photo reference: quiff, round glasses, grin); the UI shows the top 28 rows as a portrait | 32×48 |
| `house` | idle (farmhouse) | 58×40 |
| `signForSale`, `signSoon` | idle (locked area signs) | 14×14 |
| `bush`, `palm` | idle | 16×10, 20×42 |
| `fence` | idle (tile, no outline) | 16×12 |
| `grass`, `dirt` | idle (tiles, no outline) | 16×16 |

To add a sprite: write its rows (or a `paint()` function) in `sprites.js`, register it in `SPRITES`, and check it in the `?sprites` gallery.
