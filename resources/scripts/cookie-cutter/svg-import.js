/*
 * Custom SVG import: turns any SVG file into solid closed polygons so it behaves
 * exactly like a built-in prefab.
 *
 *  - Every filled shape (path, rect, circle, ellipse, polygon, polyline, line) is
 *    sampled into rings, honouring its fill-rule and its full transform chain.
 *  - Stroked shapes are thickened into solid bands (stroke → filled outline).
 *  - Text, images, <use> clones, defs, masks and clip paths are dropped.
 *  - All solids are unioned (real holes kept), and the result is centred and scaled
 *    to a sensible size in design units.
 */

import { sampleGeometry, union, strokeLines, bbox } from './geometry.js';

const SHAPES = 'path, rect, circle, ellipse, polygon, polyline, line';
const SKIP_ANCESTORS = 'defs, clipPath, mask, symbol, pattern, marker, metadata, title, desc';
const TARGET_SIZE = 200; // longest side after import, in design units

function isPainted(value) {
    return value && value !== 'none' && !value.startsWith('transparent') && value !== 'rgba(0, 0, 0, 0)';
}

export function importSvg(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
        throw new Error('That file is not a valid SVG.');
    }

    // Never run or load anything from the imported file.
    root.querySelectorAll('script, foreignObject, image, text, iframe').forEach((n) => n.remove());
    for (const el of root.querySelectorAll('*')) {
        for (const attr of [...el.attributes]) {
            if (/^on/i.test(attr.name) || (/href$/i.test(attr.name) && !attr.value.startsWith('#'))) {
                el.removeAttribute(attr.name);
            }
        }
    }

    // Attach it off-screen (not visibility:hidden, which would hide every shape) so the browser computes styles, transforms and lengths.
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-10000px;top:0;width:1000px;height:1000px;opacity:0;pointer-events:none';
    const svg = document.importNode(root, true);
    if (!svg.getAttribute('width')) svg.setAttribute('width', '1000');
    if (!svg.getAttribute('height')) svg.setAttribute('height', '1000');
    host.appendChild(svg);
    document.body.appendChild(host);

    try {
        const solids = [];
        const rootInv = svg.getScreenCTM()?.inverse();
        for (const el of svg.querySelectorAll(SHAPES)) {
            if (el.closest(SKIP_ANCESTORS)) continue;
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            const screen = el.getScreenCTM();
            if (!screen || !rootInv) continue;
            const m = rootInv.multiply(screen);
            const rings = sampleGeometry(el, m, 2500);
            if (!rings.length) continue;

            const tag = el.nodeName.toLowerCase();
            const fillable = tag !== 'line';
            if (fillable && isPainted(style.fill)) {
                const rule = style.fillRule === 'evenodd' ? 'evenodd' : 'nonzero';
                // Fill rule decides how this element's own subpaths combine.
                solids.push(...union(rings, { fillRule: rule, keepHoles: true }).filter((r) => r.length > 2));
            }
            const sw = parseFloat(style.strokeWidth);
            if (isPainted(style.stroke) && sw > 0) {
                const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
                const closed = tag === 'rect' || tag === 'circle' || tag === 'ellipse' || tag === 'polygon' || /z\s*$/i.test(el.getAttribute('d') || '');
                solids.push(...strokeLines(rings, (sw * scale) / 2, closed));
            }
        }

        // Merge everything; holes the artwork really has (e.g. the inside of an "O") are kept.
        const merged = union(solids, { keepHoles: true });
        const box = bbox(merged);
        if (!box || box.w < 1e-6 || box.h < 1e-6) {
            throw new Error('No filled or stroked shapes found in that SVG.');
        }
        const k = TARGET_SIZE / Math.max(box.w, box.h);
        const cx = box.minX + box.w / 2;
        const cy = box.minY + box.h / 2;
        return merged.map((r) => r.map(([x, y]) => [+((x - cx) * k).toFixed(2), +((y - cy) * k).toFixed(2)]));
    } finally {
        host.remove();
    }
}
