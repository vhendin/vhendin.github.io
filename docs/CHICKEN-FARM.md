# The Egg Finca

A darkly humorous pixel-art idle game about **David**, a Colombian chicken farmer. Mobile first.
Design and roadmap: [`CHICKEN_FARM_PLAN.md`](../CHICKEN_FARM_PLAN.md).

> Status: **Phase 0 — foundation**. The page shows a placeholder title screen; the game loop arrives in Phase 1.

## Running locally

The game uses ES modules, so it needs a local server:

```sh
npx http-serve -p 3002
```

- Game: <http://localhost:3002/chicken-farm.html>
- Sprite gallery: <http://localhost:3002/chicken-farm.html?sprites>

## Files

| File | Purpose |
|---|---|
| `chicken-farm.html` | Page shell, loads fonts, CSS and `main.js` |
| `resources/styles/chicken-farm.css` | Cream UI, thick borders, hard shadows, gallery styles |
| `resources/scripts/chicken-farm/main.js` | Entry point: routes `?sprites` to the gallery, otherwise the title screen |
| `resources/scripts/chicken-farm/sprites.js` | Palette and all sprites written as code; outline + pre-render to canvases |
| `resources/scripts/chicken-farm/render.js` | Canvas helpers (`makeCanvas`, `drawSprite`, `frameAt`), animation loops, gallery + preview scene |

Planned later: `data.js`, `state.js`, `events.js`, `ui.js`, `audio.js` (see the plan, section 6).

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
| `david` | idle, blink (based on a photo reference: quiff, round glasses, grin) | 32×48 |
| `grass`, `dirt` | idle (tiles, no outline) | 16×16 |

To add a sprite: write its rows (or a `paint()` function) in `sprites.js`, register it in `SPRITES`, and check it in the `?sprites` gallery.
