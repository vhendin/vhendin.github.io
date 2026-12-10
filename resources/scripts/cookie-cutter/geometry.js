/*
 * Geometry engine: shape → polygon conversion, boolean union, offsetting and
 * measuring. Boolean work is done by Clipper (window.ClipperLib, loaded from a CDN),
 * which works on integer coordinates, so polygons are scaled by SCALE on the way in.
 *
 * A polygon ("ring") is an array of [x, y] points; a shape set is an array of rings.
 */

const SCALE = 100;

function lib() {
    if (!window.ClipperLib) throw new Error('Clipper library failed to load');
    return window.ClipperLib;
}

const toClip = (rings) => rings.map((r) => r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) })));
const fromClip = (paths) => paths.map((p) => p.map((pt) => [pt.X / SCALE, pt.Y / SCALE]));

export function ringArea(ring) {
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
    }
    // Same sign convention as ClipperLib.Clipper.Area: outer contours are positive.
    return -a / 2;
}

// ── Shape sampling ──────────────────────────────────────────────────────────

// A hidden SVG used to measure path data with the browser's own path engine.
let measureSvg = null;
function measurePath(d) {
    if (!measureSvg) {
        measureSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        measureSvg.setAttribute('aria-hidden', 'true');
        measureSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
        document.body.appendChild(measureSvg);
    }
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    measureSvg.appendChild(p);
    return p;
}

/*
 * Samples any SVGGeometryElement into point lists, one per subpath. Subpaths are
 * found by watching for jumps between consecutive samples (a moveto has zero length,
 * so the next sample lands far away from the previous one).
 * `matrix` (DOMMatrix, optional) maps the element's coordinates into the output space.
 */
export function sampleGeometry(el, matrix = null, maxSamples = 1500) {
    const len = el.getTotalLength();
    if (!(len > 0)) return [];
    const n = Math.max(24, Math.min(maxSamples, Math.ceil(len / 1.5)));
    const step = len / n;
    const rings = [];
    let cur = [];
    let prev = null;
    for (let i = 0; i <= n; i++) {
        const p = el.getPointAtLength(Math.min(len, i * step));
        let x = p.x;
        let y = p.y;
        if (matrix) {
            const q = new DOMPoint(x, y).matrixTransform(matrix);
            x = q.x;
            y = q.y;
        }
        if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > step * 2.5) {
            if (cur.length > 2) rings.push(cur);
            cur = [];
        }
        cur.push([x, y]);
        prev = p;
    }
    if (cur.length > 2) rings.push(cur);
    return rings;
}

export function samplePathData(d, maxSamples) {
    const el = measurePath(d);
    const rings = sampleGeometry(el, null, maxSamples);
    el.remove();
    return rings;
}

export function ellipseRing(cx, cy, rx, ry, segs = 64) {
    const pts = [];
    for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return pts;
}

export function circleRing(cx, cy, r, segs = 48) {
    return ellipseRing(cx, cy, r, r, segs);
}

function roundRectRing(x, y, w, h, r = 0) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (r === 0) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const pts = [];
    const corners = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]];
    for (const [cx, cy, start] of corners) {
        for (let i = 0; i <= 6; i++) {
            const a = ((start + i * 15) * Math.PI) / 180;
            pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
    }
    return pts;
}

// Converts one prefab shape description (see prefabs.js) into solid rings.
export function shapeToRings(shape) {
    if (shape.path) return samplePathData(shape.path);
    if (shape.points) return [shape.points.map((p) => [p[0], p[1]])];
    if (shape.circle) return [circleRing(...shape.circle)];
    if (shape.ellipse) return [ellipseRing(...shape.ellipse)];
    if (shape.rect) return [roundRectRing(...shape.rect)];
    if (shape.stroke) {
        const lines = samplePathData(shape.stroke);
        return strokeLines(lines, (shape.width || 4) / 2, false);
    }
    return [];
}

// ── Boolean operations ──────────────────────────────────────────────────────

// Makes every ring counter-clockwise in Clipper's sense, so a nonzero union of
// outer shells never cancels out overlapping parts.
function normalise(rings) {
    return rings.filter((r) => r.length > 2).map((r) => (ringArea(r) < 0 ? r.slice().reverse() : r));
}

/*
 * Unions rings into a solid.
 *  - keepHoles = false: every ring is treated as a solid shell and only outer
 *    contours come back (enclosed gaps are filled).
 *  - keepHoles = true: rings keep their orientation (Clipper convention: outers
 *    positive, holes negative) or the given fill rule, and holes come back too.
 *  - solid = true (with keepHoles): every input ring is a solid shell, but gaps
 *    the shells enclose between them come back as holes.
 */
export function union(rings, { fillRule = 'nonzero', keepHoles = false, solid = false } = {}) {
    const C = lib();
    const input = keepHoles && !solid ? rings.filter((r) => r.length > 2) : normalise(rings);
    if (!input.length) return [];
    const cpr = new C.Clipper();
    cpr.AddPaths(toClip(input), C.PolyType.ptSubject, true);
    const out = new C.Paths();
    const ft = fillRule === 'evenodd' ? C.PolyFillType.pftEvenOdd : C.PolyFillType.pftNonZero;
    cpr.Execute(C.ClipType.ctUnion, out, ft, ft);
    let res = fromClip(out);
    if (!keepHoles) res = res.filter((r) => ringArea(r) > 0);
    return res;
}

// Subject minus clip. Both keep their orientation, so holes stay holes.
export function difference(subject, clip) {
    const C = lib();
    const cpr = new C.Clipper();
    cpr.AddPaths(toClip(subject), C.PolyType.ptSubject, true);
    cpr.AddPaths(toClip(clip), C.PolyType.ptClip, true);
    const out = new C.Paths();
    cpr.Execute(C.ClipType.ctDifference, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    return fromClip(out);
}

// Grows (delta > 0) or shrinks (delta < 0) closed solids with round joins.
export function offset(rings, delta) {
    if (!delta || !rings.length) return rings;
    const C = lib();
    const arcTol = Math.max(0.02, Math.abs(delta) * 0.004) * SCALE;
    const co = new C.ClipperOffset(2, arcTol);
    co.AddPaths(toClip(rings), C.JoinType.jtRound, C.EndType.etClosedPolygon);
    const out = new C.Paths();
    co.Execute(out, delta * SCALE);
    return fromClip(out);
}

// Turns open (or closed) polylines into solid bands of half-width `halfWidth`.
export function strokeLines(lines, halfWidth, closed) {
    if (!lines.length || !(halfWidth > 0)) return [];
    const C = lib();
    const co = new C.ClipperOffset(2, Math.max(0.02, halfWidth * 0.01) * SCALE);
    co.AddPaths(toClip(lines), C.JoinType.jtRound, closed ? C.EndType.etClosedLine : C.EndType.etOpenRound);
    const out = new C.Paths();
    co.Execute(out, halfWidth * SCALE);
    return union(fromClip(out));
}

// Removes near-duplicate points and tiny collinear wiggles.
export function clean(rings, distance = 0.05) {
    const C = lib();
    return fromClip(C.Clipper.CleanPolygons(toClip(rings), distance * SCALE));
}

// ── Measuring ───────────────────────────────────────────────────────────────

export function bbox(rings) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of rings) {
        for (const [x, y] of r) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
        }
    }
    if (minX === Infinity) return null;
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

export function perimeter(ring) {
    let len = 0;
    for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        len += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return len;
}

// Resamples a closed ring at even spacing (used for curvature checks).
export function resample(ring, spacing) {
    const total = perimeter(ring);
    const n = Math.max(8, Math.round(total / spacing));
    const step = total / n;
    const out = [];
    let seg = 0;
    let segStart = 0;
    let a = ring[0];
    let b = ring[1 % ring.length];
    let segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i < n; i++) {
        const d = i * step;
        while (d > segStart + segLen && seg < ring.length - 1) {
            segStart += segLen;
            seg++;
            a = ring[seg];
            b = ring[(seg + 1) % ring.length];
            segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        }
        const t = segLen ? (d - segStart) / segLen : 0;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
}

/*
 * Taubin smoothing (alternating shrink/inflate Laplacian steps) on an evenly
 * resampled closed ring. Irons out the tiny cusps that chained offsets can leave
 * where a rounded fill meets a rounded edge, without shrinking the shape.
 */
export function smoothRing(ring, spacing, iterations = 8) {
    let pts = resample(ring, spacing);
    const n = pts.length;
    for (let it = 0; it < iterations * 2; it++) {
        const k = it % 2 === 0 ? 0.5 : -0.53;
        pts = pts.map((p, i) => {
            const a = pts[(i - 1 + n) % n];
            const c = pts[(i + 1) % n];
            return [p[0] + k * ((a[0] + c[0]) / 2 - p[0]), p[1] + k * ((a[1] + c[1]) / 2 - p[1])];
        });
    }
    return pts;
}

/*
 * Finds the tightest bend on a closed ring: the smallest circumradius through
 * points `span` apart along an evenly resampled outline. Concave and convex bends
 * both count, since the metal strip has to follow either way.
 */
export function tightestBend(ring, spacing, span = 2) {
    const pts = resample(ring, spacing);
    let best = { radius: Infinity, point: null };
    const n = pts.length;
    for (let i = 0; i < n; i++) {
        const a = pts[(i - span + n) % n];
        const b = pts[i];
        const c = pts[(i + span) % n];
        const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
        const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
        const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
        if (cross < 1e-9) continue;
        const r = (ab * bc * ca) / (2 * cross);
        if (r < best.radius) best = { radius: r, point: b };
    }
    return best;
}

// ── Affine transforms (2×3 matrices [a, b, c, d, e, f] like SVG) ──────────────

export function itemMatrix(item) {
    const rad = (item.rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx = item.scale * (item.flip ? -1 : 1);
    const sy = item.scale;
    return [cos * sx, sin * sx, -sin * sy, cos * sy, item.x, item.y];
}

export function applyMatrix(m, [x, y]) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function invertMatrix(m) {
    const det = m[0] * m[3] - m[1] * m[2];
    return [
        m[3] / det,
        -m[1] / det,
        -m[2] / det,
        m[0] / det,
        (m[2] * m[5] - m[3] * m[4]) / det,
        (m[1] * m[4] - m[0] * m[5]) / det,
    ];
}

export function transformRings(rings, m) {
    return rings.map((r) => r.map((p) => applyMatrix(m, p)));
}

export function ringsToPathData(rings, fmt = (v) => v.toFixed(2)) {
    return rings
        .map((r) => 'M' + r.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(' L') + ' Z')
        .join(' ');
}
