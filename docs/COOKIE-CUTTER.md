# Cookie Cutter Stencil Generator

`cookie-cutter.html` is a single-page tool for designing **hand-bent metal cookie cutters**. You pose gingerbread figures, add props or your own SVGs, and the app merges everything into one continuous outline. You can print the outline 1:1 as a bending template, and the app tells you how long a metal strip to cut.

Plan and to-do list: [COOKIE-CUTTER-PLAN.md](COOKIE-CUTTER-PLAN.md).

## Running it

The scripts are ES modules, so serve the repo root instead of opening the file directly:

```sh
npx http-serve -p 3002   # then open http://localhost:3002/cookie-cutter.html
```

Clipper (`clipper-lib@6.4.2`) loads from jsDelivr, so the page needs a network connection on first load.

## Layout

| Area | What's there |
| --- | --- |
| Top bar | "New items" Side / Front toggle (sets the palette's perspective and the view new items start in), undo/redo, clear |
| Left | Figure, prefab and imported-SVG palette (thumbnails follow the "New items" view) |
| Centre | SVG canvas: parts, merged outline, thin-spot overlay, 50 mm ruler, handles |
| Right | Selected-item inspector (transform, pose, figure shape), geometry, scale and strip length, export |

## Files

| File | Role |
| --- | --- |
| `cookie-cutter.html` | Markup and panels |
| `resources/styles/cookie-cutter.css` | Styles |
| `resources/scripts/cookie-cutter/prefabs.js` | `PREFAB_LIBRARY`: all prop prefabs as plain data |
| `resources/scripts/cookie-cutter/figure.js` | Male/female gingerbread rigs, forward kinematics, joint handles |
| `resources/scripts/cookie-cutter/geometry.js` | Shape sampling, Clipper union/offset wrappers, measuring, transforms |
| `resources/scripts/cookie-cutter/svg-import.js` | SVG file → solid polygons |
| `resources/scripts/cookie-cutter/export.js` | 1:1 PDF (hand-written), 300 dpi PNG, SVG |
| `resources/scripts/cookie-cutter/main.js` | State, rendering, interaction, history, autosave |

## Geometry pipeline

1. Each item (figure, prefab or import) yields **local solid rings**:
   - Figures: pictogram style. A round head on a short neck, a straight torso with near-square shoulders, and arms and legs as plain round-ended capsules (no hands or feet). The legs hang side by side with a small gap. The torso has two parts. The hip joint is a circle that just spans the legs (in profile it sits where both legs start), plus a filler down to the leg tops. The back pivots around the same centre (the "Lower back" joint); its bottom is a half circle with the hip's radius, so bending swings it around inside the hip and legs with no corner and no bulge. Everything is unioned, and gaps the limbs enclose are kept as holes.
   - Prefabs: their shape list (path / points / circle / ellipse / rect / stroke) is sampled and unioned. Results are cached per prefab and view.
   - Imports: the polygons stored when the file was imported.
2. Rings are transformed to world space: translate → rotate → scale (with x flip).
3. All rings are **unioned** (nonzero). Rings keep Clipper orientation (outers positive, holes negative); a flipped item has its rings reversed so mirroring doesn't swap the two.
4. Smoothing in design units: grow by `pad + r`, then shrink `2r`, grow `2r`, shrink `r`. That runs closing → opening → closing with radius `r` (the bend radius) and folds the padding into the first grow. A Taubin smoothing pass then removes the tiny cusps that chained offsets can leave.
5. Scale: `mm per unit = target size / outline height (or width)`. The bend radius and padding are set in mm, so steps 4–5 repeat a few times until the scale settles.
6. **Holes**: an enclosed hole is kept as an inner cutout only if it still exists after shrinking by half the "min hole width" (default 8 mm). Smaller gaps are filled in. Gaps smaller than about 2× the bend radius are already closed by step 4.
7. Measurements on the mm outline:
   - **Strip length**: the outer strip is the perimeter of all outer pieces. Each kept hole is its own inner strip. "Strip to cut" adds the overlap allowance once per strip.
   - **Tightest bend**: the smallest circumradius over points 1.5 mm apart along a 0.5 mm resampling.
   - **Thin spots**: whatever disappears when the outline is opened by half the "min dough width". These areas are shown in red.

Bend radius also removes features thinner than about 2× the radius. Padding counteracts that.

## Figures

- The legs start at y = 0 and the figure stands about 370 units tall. Base lengths are in `LEN` in `figure.js`. Each figure has Proportions sliders (torso length, arm length, leg length, head size; stored as `torsoLen`, `armLen`, `legLen` and `headSize` on the item) that multiply them. Widths follow the limb thickness slider, so a thicker limb also widens the torso. The joints are lower back, head tilt, L/R shoulder, L/R elbow, L/R hip and L/R knee. The lower back bends around the centre of the round hip.
- Every item has its own perspective (`item.view`, `'front'` or `'side'`), switched in its panel. Figures and prefabs in different views can be mixed on one canvas.
- Pose values are offsets from the rest pose and are stored **per view** (`item.poses.front`, `item.poses.side`). Switching an item's view keeps both poses.
- In side view the figure faces +x: "L" is the far limb and "R" the near one.
- Female rig: the same skeleton plus bust bumps (a gentle curve at the sides in front view, forward in profile), with `bust`, `waist` and `hips` sliders. Bust (0–2.5) scales both the bump size and how far it sticks out past the torso. In front view the torso sides ease from the hips (Hips also spreads the legs) in to the waist and out to the shoulders. On the male they run straight.
- Dragging a joint handle rotates the bone that ends there. The mouse is mapped into the figure's local frame, so rotation, scale and flip all work. Hold Shift to snap to 15°.

## Adding prefabs

Edit `prefabs.js` only. The header comment there shows the format. Each prefab has `side` and `front` shape lists; leave one out or set it to `'same'` to reuse the other view. New categories appear in the palette automatically.

## SVG import

- Shapes are sampled through the browser's own geometry engine (`getPointAtLength`) with their full transform chain.
- Fill rules are honoured, and strokes are thickened into solid bands.
- Text, images, `<use>`, defs, masks and scripts are dropped. Event handlers and external links are stripped before the file is attached to the page.
- The result is unioned, keeping real holes (like the inside of an "O"), then scaled so its longest side is 200 units. Whether a hole survives is decided by the same min-hole-width rule as everything else.
- Imported shapes are added to the palette and saved with the scene.

## Exports

- **PDF**: a minimal hand-written PDF 1.4 with vector paths in points (1 mm = 72/25.4 pt). The outline is centred on A4 or Letter, with a 50 mm calibration bar and notes giving the size and strip length.
- **PNG**: the same layout at 300 dpi, with a `pHYs` chunk inserted so viewers and printers know its physical size.
- **SVG**: a single `<path>` in mm units (`width`/`height` in mm).

## Keyboard and mouse

- Wheel: zoom. Dragging the background (or middle-dragging): pan.
- <kbd>F</kbd> flip, <kbd>[</kbd>/<kbd>]</kbd> rotate ±15°, arrows nudge (Shift ×10).
- <kbd>Del</kbd> delete, <kbd>⌘/Ctrl+D</kbd> duplicate, <kbd>⌘/Ctrl+Z</kbd> undo, <kbd>⇧⌘/Ctrl+Z</kbd> redo, <kbd>Esc</kbd> deselect.

## Storage

The scene, imports and settings autosave to `localStorage` under the key `cookie-cutter-v1`.
