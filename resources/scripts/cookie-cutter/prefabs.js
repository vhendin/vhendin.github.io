/*
 * Prop prefab library for the Cookie Cutter Stencil Generator.
 *
 * Every prefab is plain data, so new props never touch the app logic.
 *
 * ── How to add a new prefab (takes seconds) ────────────────────────────────
 *  1. Pick a category in PREFAB_LIBRARY (or add a new { id, name, items: [] }).
 *  2. Push an entry like this:
 *
 *       {
 *           id: 'teapot',              // unique id
 *           name: 'Teapot',            // label in the palette
 *           side:  [ ...shapes ],      // silhouette seen from the side
 *           front: [ ...shapes ],      // silhouette seen from the front
 *       }
 *
 *     Leave out `front` or `side` (or set it to 'same') and the other view is reused.
 *
 *  3. A view is a list of shapes that get merged (boolean union) into one solid:
 *
 *       { path: 'M -10 0 L 10 0 L 0 -20 Z' }        SVG path data (curves welcome)
 *       { points: [[-10, 0], [10, 0], [0, -20]] }    polygon point list
 *       { circle: [cx, cy, r] }                      filled circle
 *       { ellipse: [cx, cy, rx, ry] }                filled ellipse
 *       { rect: [x, y, w, h, r] }                    rectangle, optional corner radius r
 *       { stroke: 'M 0 0 C 10 -10 ...', width: 6 }   a line thickened into a solid band
 *
 *  Coordinates are in "design units", y pointing down, roughly centred on 0,0.
 *  A gingerbread figure is about 300 units tall, so a 160-unit bottle is a good size.
 *  Holes and strokes inside a shape are ignored: only the outer perimeter is used.
 * ───────────────────────────────────────────────────────────────────────────
 */

// Builds a saw-tooth edge from (x0, y0) to (x1, y1) with `count` teeth of `depth`.
function teeth(x0, y0, x1, y1, count, depth) {
    const pts = [];
    for (let i = 0; i <= count; i++) {
        const t = i / count;
        pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
        if (i < count) {
            const tm = (i + 0.5) / count;
            pts.push([x0 + (x1 - x0) * tm, y0 + (y1 - y0) * tm + depth]);
        }
    }
    return pts;
}

// A small five-pointed spark/star, used on the bomb fuse.
function star(cx, cy, rOuter, rInner, spikes = 5) {
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? rOuter : rInner;
        const a = -Math.PI / 2 + (i * Math.PI) / spikes;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
}

// Regular polygon with `sides` corners on radius r around (cx, cy), first corner pointing up.
function polygon(cx, cy, r, sides) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
}

export const PREFAB_LIBRARY = [
    {
        id: 'basic',
        name: 'Basic Shapes',
        // Simple building blocks: overlap them to compose custom silhouettes.
        items: [
            { id: 'circle', name: 'Circle', side: [{ circle: [0, 0, 50] }], front: 'same' },
            { id: 'square', name: 'Square', side: [{ rect: [-50, -50, 100, 100, 0] }], front: 'same' },
            { id: 'rectangle', name: 'Rectangle', side: [{ rect: [-60, -35, 120, 70, 0] }], front: 'same' },
            { id: 'rounded-rect', name: 'Rounded rectangle', side: [{ rect: [-60, -40, 120, 80, 16] }], front: 'same' },
            // Circumradius 64 gives ~111 wide; shifted down 16 so the bounding box is centred.
            { id: 'triangle', name: 'Triangle', side: [{ points: polygon(0, 16, 64, 3) }], front: 'same' },
            { id: 'right-triangle', name: 'Right triangle', side: [{ points: [[-50, 50], [50, 50], [-50, -50]] }], front: 'same' },
            { id: 'oval', name: 'Oval', side: [{ ellipse: [0, 0, 60, 40] }], front: 'same' },
            { id: 'semicircle', name: 'Semicircle', side: [{ path: 'M -56 28 A 56 56 0 0 1 56 28 Z' }], front: 'same' },
            { id: 'diamond', name: 'Diamond', side: [{ points: [[0, -60], [40, 0], [0, 60], [-40, 0]] }], front: 'same' },
            { id: 'pentagon', name: 'Pentagon', side: [{ points: polygon(0, 5, 58, 5) }], front: 'same' },
            { id: 'hexagon', name: 'Hexagon', side: [{ points: polygon(0, 0, 56, 6) }], front: 'same' },
            { id: 'star', name: 'Star', side: [{ points: star(0, 6, 60, 24) }], front: 'same' },
            {
                id: 'heart',
                name: 'Heart',
                side: [
                    { path: 'M 0 50 C -20 30 -55 10 -55 -18 C -55 -38 -40 -50 -26 -50 C -12 -50 -3 -40 0 -30 C 3 -40 12 -50 26 -50 C 40 -50 55 -38 55 -18 C 55 10 20 30 0 50 Z' },
                ],
                front: 'same',
            },
            { id: 'pill', name: 'Pill', side: [{ rect: [-60, -24, 120, 48, 24] }], front: 'same' },
            // Thin rounded bar, handy for joining other shapes.
            { id: 'bar', name: 'Bar', side: [{ rect: [-60, -8, 120, 16, 8] }], front: 'same' },
        ],
    },
    {
        id: 'drinks',
        name: 'Bottles & Drinks',
        items: [
            {
                id: 'wine-bottle',
                name: 'Wine bottle',
                // Bottles are round, so both views share one silhouette.
                side: [
                    { path: 'M -22 80 L 22 80 Q 26 80 26 74 L 26 -10 C 26 -32 9 -36 8 -52 L 8 -88 Q 8 -92 4 -92 L -4 -92 Q -8 -92 -8 -88 L -8 -52 C -9 -36 -26 -32 -26 -10 L -26 74 Q -26 80 -22 80 Z' },
                    { rect: [-10, -84, 20, 8, 2] },
                ],
                front: 'same',
            },
            {
                id: 'beer-bottle',
                name: 'Beer bottle',
                side: [
                    { path: 'M -20 70 Q -24 70 -24 64 L -24 -4 C -24 -20 -9 -28 -8 -46 L -8 -72 L 8 -72 L 8 -46 C 9 -28 24 -20 24 -4 L 24 64 Q 24 70 20 70 Z' },
                    { rect: [-10, -80, 20, 10, 2] },
                ],
                front: 'same',
            },
            {
                id: 'cocktail-glass',
                name: 'Cocktail glass',
                side: [
                    { path: 'M -50 -60 L 50 -60 L 5 -8 L 5 44 L 28 52 Q 31 57 26 59 L -26 59 Q -31 57 -28 52 L -5 44 L -5 -8 Z' },
                    // Olive on a pick, poking out above the rim.
                    { stroke: 'M -6 -40 L 22 -82', width: 4 },
                    { circle: [16, -72, 9] },
                ],
                front: [
                    { path: 'M -50 -60 L 50 -60 L 5 -8 L 5 44 L 28 52 Q 31 57 26 59 L -26 59 Q -31 57 -28 52 L -5 44 L -5 -8 Z' },
                    // Lemon slice on the rim.
                    { path: 'M 26 -60 A 20 20 0 0 1 66 -60 Z' },
                ],
            },
        ],
    },
    {
        id: 'tools',
        name: 'Tools',
        items: [
            {
                id: 'wrench',
                name: 'Wrench',
                // Flat face of an open-end wrench with a round box end.
                side: [
                    { path: 'M -88 -9 L 63.5 -9 A 28 28 0 0 1 115.7 -11 L 92 -11 L 92 11 L 115.7 11 A 28 28 0 0 1 63.5 9 L -88 9 Z' },
                    { circle: [-92, 0, 21] },
                ],
                // Seen edge-on from the front: a thin bar with thicker heads.
                front: [
                    { rect: [-112, -5, 228, 10, 4] },
                    { rect: [60, -8, 58, 16, 5] },
                    { rect: [-114, -8, 42, 16, 6] },
                ],
            },
            {
                id: 'hammer',
                name: 'Hammer',
                side: [
                    { path: 'M -62 -84 L -18 -84 L 20 -80 C 42 -78 58 -68 68 -50 L 61 -46 C 52 -58 36 -62 20 -61 L -18 -57 L -62 -57 Z' },
                    { path: 'M -9 -60 L 9 -60 L 11 100 Q 11 112 0 112 Q -11 112 -11 100 Z' },
                ],
                front: [
                    { rect: [-17, -84, 34, 27, 4] },
                    { path: 'M -9 -60 L 9 -60 L 11 100 Q 11 112 0 112 Q -11 112 -11 100 Z' },
                ],
            },
            {
                id: 'screwdriver',
                name: 'Screwdriver',
                side: [
                    { path: 'M -14 -100 Q 0 -108 14 -100 L 18 -40 Q 18 -28 10 -24 L -10 -24 Q -18 -28 -18 -40 Z' },
                    { path: 'M -5 -28 L 5 -28 L 5 82 L 8 98 L -8 98 L -5 82 Z' },
                ],
                front: [
                    { path: 'M -14 -100 Q 0 -108 14 -100 L 18 -40 Q 18 -28 10 -24 L -10 -24 Q -18 -28 -18 -40 Z' },
                    { path: 'M -5 -28 L 5 -28 L 5 84 L 2 98 L -2 98 L -5 84 Z' },
                ],
            },
            {
                id: 'saw',
                name: 'Saw',
                side: [
                    // Blade: straight back, toothed cutting edge.
                    { points: [[-40, -24], [130, -6], ...teeth(130, 10, -40, 34, 14, 7)] },
                    // Handle (closed grip, drawn solid).
                    { path: 'M -96 -42 L -34 -34 L -34 44 L -90 48 Q -104 46 -102 32 L -96 -42 Z' },
                ],
                front: [
                    { rect: [-4, -30, 8, 150, 3] },
                    { rect: [-14, -90, 28, 66, 10] },
                ],
            },
        ],
    },
    {
        id: 'cartoon',
        name: 'Cartoon Props & Weapons',
        items: [
            {
                id: 'bomb',
                name: 'Cartoon bomb',
                side: [
                    { circle: [0, 14, 52] },
                    { rect: [-15, -50, 30, 18, 3] },
                    { stroke: 'M 0 -48 C 4 -72 26 -70 32 -90', width: 6 },
                    { points: star(34, -96, 16, 7) },
                ],
                front: 'same',
            },
            {
                id: 'revolver',
                name: 'Revolver',
                side: [
                    // Barrel, frame, hammer, trigger guard and grip in one profile.
                    { path: 'M 92 -36 L 92 -21 L 14 -21 L 12 -6 Q 10 14 -8 14 L -22 14 L -24 -2 C -28 24 -34 46 -40 62 Q -44 71 -55 69 L -71 65 Q -80 61 -76 50 C -68 30 -62 10 -52 -12 L -54 -30 L -66 -46 L -57 -51 L -42 -42 L -30 -42 L -30 -36 Z' },
                    { points: [[82, -36], [90, -36], [87, -43], [84, -43]] },
                    // Cylinder bulge.
                    { rect: [-26, -44, 38, 30, 6] },
                ],
                front: [
                    { rect: [-14, -44, 28, 40, 6] },
                    { circle: [0, -34, 11] },
                    { path: 'M -12 -8 L 12 -8 L 13 60 Q 13 70 0 70 Q -13 70 -13 60 Z' },
                    { points: [[-2, -46], [2, -46], [1, -52], [-1, -52]] },
                ],
            },
            {
                id: 'sword',
                name: 'Sword',
                side: [
                    // Blade edge-on, then guard, grip and pommel.
                    { path: 'M 0 -150 L 5 -134 L 5 38 L -5 38 L -5 -134 Z' },
                    { rect: [-10, 36, 20, 12, 4] },
                    { rect: [-6, 46, 12, 44, 4] },
                    { circle: [0, 94, 10] },
                ],
                front: [
                    { path: 'M 0 -150 L 13 -128 L 13 38 L -13 38 L -13 -128 Z' },
                    { path: 'M -46 34 Q -50 42 -42 46 L 42 46 Q 50 42 46 34 Z' },
                    { rect: [-7, 44, 14, 46, 4] },
                    { circle: [0, 94, 11] },
                ],
            },
            {
                id: 'dagger',
                name: 'Dagger',
                side: [
                    { path: 'M 0 -80 L 4 -66 L 4 10 L -4 10 L -4 -66 Z' },
                    { rect: [-9, 8, 18, 10, 3] },
                    { rect: [-6, 16, 12, 32, 4] },
                    { circle: [0, 52, 8] },
                ],
                front: [
                    { path: 'M 0 -80 C 10 -60 15 -30 15 10 L -15 10 C -15 -30 -10 -60 0 -80 Z' },
                    { path: 'M -32 6 Q -36 13 -28 16 L 28 16 Q 36 13 32 6 Z' },
                    { rect: [-6, 14, 12, 34, 4] },
                    { circle: [0, 52, 9] },
                ],
            },
            {
                id: 'rifle',
                name: 'Rifle',
                side: [
                    // Stock, receiver, barrel; trigger guard as a solid lump.
                    { path: 'M -150 -8 L -100 -15 L -42 -15 L -38 -21 L 40 -21 L 40 -17 L 152 -17 L 152 -9 L 40 -9 L 30 -3 L 12 -3 L 10 12 L -4 12 L -6 -3 L -40 -3 L -100 12 L -146 30 Q -156 32 -156 22 L -156 0 Q -156 -6 -150 -8 Z' },
                    // Scope.
                    { rect: [-30, -34, 60, 11, 5] },
                    { rect: [-12, -26, 6, 7, 0] },
                    { rect: [8, -26, 6, 7, 0] },
                ],
                front: [
                    { circle: [0, -34, 8] },
                    { rect: [-9, -28, 18, 30, 4] },
                    { path: 'M -10 0 L 10 0 L 13 70 Q 13 78 0 78 Q -13 78 -13 70 Z' },
                ],
            },
        ],
    },
];

// Returns the shape list for a prefab in the given view ('side' | 'front'),
// falling back to the other view when one is missing or marked 'same'.
export function prefabShapes(prefab, view) {
    const own = prefab[view];
    if (Array.isArray(own)) return own;
    const other = prefab[view === 'side' ? 'front' : 'side'];
    return Array.isArray(other) ? other : [];
}

export function findPrefab(id) {
    for (const cat of PREFAB_LIBRARY) {
        const hit = cat.items.find((p) => p.id === id);
        if (hit) return hit;
    }
    return null;
}
