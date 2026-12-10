# Cookie Cutter Stencil Generator — Plan

The goal is a single-page tool for designing hand-bent metal cookie cutters. It has poseable gingerbread figures, an expandable prop library and custom SVG import. Everything merges into one outline, with 1:1 print export and a strip-length readout.
Docs: [COOKIE-CUTTER.md](COOKIE-CUTTER.md).

## Done

- [x] App shell: palette on the left, canvas in the centre, controls on the right; per-item Side/Front view (the top toggle sets the palette and new items)
- [x] Prefab registry `prefabs.js` with side and front views and documented shape types
- [x] Starter prefabs: wine bottle, beer bottle, cocktail glass; wrench, hammer, screwdriver, saw; bomb, revolver, sword, dagger, rifle
- [x] Pictogram-style male rig with 10 joints, in both views: round head, straight torso, capsule limbs, no hands or feet; the lower back bends around a round hip so the joint always stays smooth
- [x] Per-figure proportions: torso, arm and leg length and head size (with reset)
- [x] Female rig: shared skeleton, bust geometry (profile and front), waist and hip tuning
- [x] On-canvas joint handles, angle sliders, Reset pose, a show/hide toggle for handles and skeleton
- [x] Item transforms: move, rotate, scale, flip, duplicate, delete, layer order, with on-canvas rotate and scale handles
- [x] Live boolean union of all parts into one outer outline (Clipper)
- [x] Limb thickness, bend radius (corner rounding), padding and min dough width (thin-spot highlight)
- [x] Calibration: target width/height in mm, 50 mm ruler on the canvas, strip length plus overlap allowance, tightest-bend readout
- [x] SVG import (file picker and drag-and-drop): fills, fill rules, strokes → bands, transforms; text and images stripped
- [x] Export: 1:1 vector PDF (A4/Letter), 300 dpi PNG with a pHYs chunk, single-path SVG
- [x] Undo/redo, keyboard shortcuts, localStorage autosave
- [x] Enclosed gaps wider than "min hole width" stay open as inner cutouts, each with its own strip length
- [x] Basic Shapes category (circle, square, triangle, polygons, star, heart, pill, bar) as building blocks for custom silhouettes

## Ideas / next

- [ ] Tiling across several pages for cutters bigger than the paper
- [ ] Optional inner-detail strips (eyes, buttons) as separate open paths
- [ ] Mirror-symmetric posing (move both arms together)
- [ ] More prefabs: hats, hearts, stars, letters
- [ ] Touch: pinch-zoom on tablets
