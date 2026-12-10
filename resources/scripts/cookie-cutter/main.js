/*
 * Cookie Cutter Stencil Generator — app state, rendering and interaction.
 *
 * Pipeline on every change:
 *   items (figures / prefabs / imports, each with a transform)
 *     → local solid rings (figure rig, prefab shapes or imported polygons)
 *     → world rings → boolean union (outer shells only)
 *     → padding + bend-radius smoothing (offset closing/opening, round joins)
 *     → scaled to the target size in mm → strip length, bend and thin-spot checks.
 */

import { PREFAB_LIBRARY, prefabShapes, findPrefab } from './prefabs.js';
import { JOINTS, PROPORTIONS, restPose, buildFigure, wrapAngle } from './figure.js';
import {
    shapeToRings, union, difference, offset, clean, smoothRing, bbox, perimeter, ringArea, tightestBend,
    itemMatrix, applyMatrix, invertMatrix, transformRings, ringsToPathData,
} from './geometry.js';
import { importSvg } from './svg-import.js';
import { exportPdf, exportPng, exportSvg, fitsPage } from './export.js';

const STORAGE_KEY = 'cookie-cutter-v1';
const SVG_NS = 'http://www.w3.org/2000/svg';

const DEFAULT_SETTINGS = {
    limb: 36, // figure limb thickness, design units
    bendMm: 1.5, // corner rounding radius
    padMm: 0, // grows the whole outline
    minDoughMm: 5, // thinner regions get flagged
    minHoleMm: 8, // enclosed gaps at least this wide stay open as inner cutouts
    target: 110,
    axis: 'height',
    allowance: true,
    allowanceMm: 10,
    page: 'a4',
    showHandles: true,
    showParts: true,
};

const state = {
    view: 'front',
    items: [],
    imports: [], // { id, name, rings } reusable imported SVGs
    selectedId: null,
    nextId: 1,
    settings: { ...DEFAULT_SETTINGS },
    viewBox: { x: -450, y: -380, w: 900, h: 760 },
};

let result = null; // last computed outline (see computeOutline)

// ── DOM helpers ─────────────────────────────────────────────────────────────

const $ = (sel) => document.querySelector(sel);
function el(tag, attrs = {}, children = []) {
    const node = tag.startsWith('svg:') ? document.createElementNS(SVG_NS, tag.slice(4)) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.append(c);
    return node;
}

const stage = $('#stage');
const layers = {
    parts: $('#layerParts'),
    outline: $('#outlinePath'),
    thin: $('#layerThin'),
    ruler: $('#layerRuler'),
    overlay: $('#layerOverlay'),
};

// ── Item model ──────────────────────────────────────────────────────────────

function newItem(props) {
    return { id: state.nextId++, x: 0, y: 0, rot: 0, scale: 1, flip: false, ...props };
}

function itemName(item) {
    if (item.type === 'figure') return item.kind === 'female' ? 'Female figure' : 'Male figure';
    if (item.type === 'prefab') return findPrefab(item.prefabId)?.name || 'Prop';
    return state.imports.find((i) => i.id === item.importId)?.name || 'Imported SVG';
}

// Each item has its own perspective; state.view only sets the palette and new items.
const itemView = (item) => (item.view === 'side' ? 'side' : 'front');

const selected = () => state.items.find((i) => i.id === state.selectedId) || null;

// Local geometry per item is cached until something that affects it changes.
const localCache = new Map();
function localGeometry(item) {
    const view = itemView(item);
    const key = JSON.stringify([view, state.settings.limb, item.type, item.kind, item.prefabId, item.importId,
        item.poses?.[view], item.bust, item.waist, item.hips, ...PROPORTIONS.map((p) => item[p.key])]);
    const hit = localCache.get(item.id);
    if (hit && hit.key === key) return hit.data;
    let data;
    if (item.type === 'figure') {
        data = buildFigure(item, view, state.settings.limb);
    } else if (item.type === 'prefab') {
        data = { rings: prefabRings(item.prefabId, view) };
    } else {
        data = { rings: state.imports.find((i) => i.id === item.importId)?.rings || [] };
    }
    localCache.set(item.id, { key, data });
    return data;
}

const prefabCache = new Map();
function prefabRings(id, view) {
    const key = id + '|' + view;
    if (!prefabCache.has(key)) {
        const prefab = findPrefab(id);
        prefabCache.set(key, prefab ? union(prefabShapes(prefab, view).flatMap(shapeToRings), { keepHoles: true, solid: true }) : []);
    }
    return prefabCache.get(key);
}

function worldRings(item) {
    const rings = transformRings(localGeometry(item).rings, itemMatrix(item));
    // A mirror flips winding order; reverse it back so outers stay outers and holes stay holes.
    return item.flip ? rings.map((r) => r.slice().reverse()) : rings;
}

// ── Outline computation ─────────────────────────────────────────────────────

/*
 * Merges all items into one outline and measures it.
 * Scale (mm per design unit) depends on the final size, and the smoothing radius
 * depends on the scale, so the two are refined together for a few rounds.
 */
function computeOutline() {
    const s = state.settings;
    const all = state.items.flatMap(worldRings);
    // Keep holes: big enclosed gaps (e.g. between an arm and the body) become inner cutouts.
    const raw = union(all, { keepHoles: true });
    if (!raw.length) return null;

    const dim = (b) => (s.axis === 'width' ? b.w : b.h);
    let mmPer = s.target / dim(bbox(raw));
    let rings = raw;
    for (let i = 0; i < 3; i++) {
        const r = s.bendMm / mmPer;
        const pad = s.padMm / mmPer;
        // Closing (grow then shrink) rounds inside corners and fills narrow gaps,
        // opening (shrink then grow) rounds outside corners. Close → open → close,
        // with padding folded into the first grow, so neither pass re-sharpens the other.
        rings = offset(raw, pad + r);
        rings = offset(rings, -2 * r);
        rings = offset(rings, 2 * r);
        rings = offset(rings, -r);
        rings = union(clean(rings, 0.02), { keepHoles: true }).filter((ring) => Math.abs(ringArea(ring)) > 1);
        if (r > 0) rings = union(rings.map((ring) => smoothRing(ring, Math.max(0.4, r / 3))), { keepHoles: true });
        if (!rings.length) return null;
        const next = s.target / dim(bbox(rings));
        if (Math.abs(next - mmPer) / mmPer < 1e-4) break;
        mmPer = next;
    }

    // A hole stays only if a strip can follow it and dough can be pushed out of it:
    // it must still exist after shrinking by half the minimum hole width.
    const holeHalf = s.minHoleMm / 2 / mmPer;
    let filledHoles = 0;
    rings = rings.filter((ring) => {
        if (ringArea(ring) > 0) return true;
        const keep = offset([ring.slice().reverse()], -holeHalf).length > 0;
        if (!keep) filledHoles++;
        return keep;
    });

    const box = bbox(rings);
    const toMm = (ring) => ring.map(([x, y]) => [(x - box.minX) * mmPer, (y - box.minY) * mmPer]);
    const mmRings = rings.map(toMm);
    const isHole = rings.map((ring) => ringArea(ring) < 0);
    const stripMm = mmRings.reduce((sum, r, i) => sum + (isHole[i] ? 0 : perimeter(r)), 0);
    const innerMm = mmRings.filter((r, i) => isHole[i]).map(perimeter);

    // Tightest bend across all pieces, measured on a 0.5 mm resampling.
    let bend = { radius: Infinity, point: null };
    mmRings.forEach((r) => {
        const b = tightestBend(r, 0.5, 3);
        if (b.radius < bend.radius) bend = b;
    });
    const bendPoint = bend.point ? [bend.point[0] / mmPer + box.minX, bend.point[1] / mmPer + box.minY] : null;

    // Thin dough: whatever disappears when the outline is opened by half the minimum width.
    const half = s.minDoughMm / 2 / mmPer;
    const opened = offset(offset(rings, -half), half);
    const minArea = (s.minDoughMm / mmPer) ** 2 * 0.35;
    const thin = difference(rings, opened).filter((r) => Math.abs(ringArea(r)) > minArea);

    return {
        rings, box, mmPer, stripMm, innerMm, filledHoles, bend: bend.radius, bendPoint, thin,
        width: box.w * mmPer, height: box.h * mmPer, mmRings, pieces: isHole.filter((h) => !h).length,
    };
}

// ── Rendering ───────────────────────────────────────────────────────────────

// World units per screen pixel, so handles keep a constant on-screen size.
function pxToWorld() {
    const rect = stage.getBoundingClientRect();
    return rect.width ? state.viewBox.w / rect.width : 1;
}

function applyViewBox() {
    const rect = stage.getBoundingClientRect();
    const vb = state.viewBox;
    if (rect.width && rect.height) vb.h = (vb.w * rect.height) / rect.width;
    stage.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
}

let frame = 0;
let outlineDirty = true;
function scheduleRender(outlineChanged = true) {
    outlineDirty = outlineDirty || outlineChanged;
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        render();
    });
}

function render() {
    applyViewBox();
    const px = pxToWorld();
    if (outlineDirty) {
        try {
            result = computeOutline();
        } catch (err) {
            console.error(err);
            result = null;
            toast(err.message);
        }
        outlineDirty = false;
        save();
    }

    // Parts layer.
    layers.parts.replaceChildren(
        ...state.items.map((item) => el('svg:path', {
            d: ringsToPathData(worldRings(item)),
            class: `part part-${item.type}${item.id === state.selectedId ? ' is-selected' : ''}`,
            'data-id': item.id,
        })),
    );
    layers.parts.classList.toggle('is-ghost', !state.settings.showParts);

    // Merged outline, thin spots and the tightest-bend marker.
    layers.outline.setAttribute('d', result ? ringsToPathData(result.rings) : '');
    layers.thin.replaceChildren();
    if (result) {
        if (result.thin.length) layers.thin.append(el('svg:path', { d: ringsToPathData(result.thin), class: 'thin-spot' }));
        if (result.bendPoint && result.bend < state.settings.bendMm * 0.9) {
            layers.thin.append(el('svg:circle', { cx: result.bendPoint[0], cy: result.bendPoint[1], r: 9 * px, class: 'bend-marker' }));
        }
    }
    renderRuler(px);
    renderOverlay(px);
    renderReadouts();
    renderInspector();
    $('#emptyHint').hidden = state.items.length > 0;
}

// 50 mm calibration bar in 10 mm blocks, under the outline.
function renderRuler(px) {
    layers.ruler.replaceChildren();
    if (!result) return;
    const u = 1 / result.mmPer; // design units per mm
    const x0 = result.box.minX;
    const y0 = result.box.maxY + 24 * px;
    const h = 2.5 * u;
    for (let i = 0; i < 5; i++) {
        layers.ruler.append(el('svg:rect', { x: x0 + i * 10 * u, y: y0, width: 10 * u, height: h, class: i % 2 ? 'ruler-open' : 'ruler-fill' }));
    }
    const fs = 11 * px;
    for (let i = 0; i <= 5; i++) {
        layers.ruler.append(el('svg:text', { x: x0 + i * 10 * u, y: y0 + h + fs * 1.2, 'font-size': fs, 'text-anchor': 'middle', text: String(i * 10) }));
    }
    layers.ruler.append(el('svg:text', { x: x0 + 50 * u + 8 * px, y: y0 + h, 'font-size': fs, text: 'mm' }));
}

function renderOverlay(px) {
    layers.overlay.replaceChildren();
    const s = state.settings;

    // Skeleton guides and joint handles on every figure.
    if (s.showHandles) {
        for (const item of state.items.filter((i) => i.type === 'figure')) {
            const m = itemMatrix(item);
            const geo = localGeometry(item);
            const d = geo.bones.map(([a, b]) => {
                const p = applyMatrix(m, a);
                const q = applyMatrix(m, b);
                return `M${p[0]} ${p[1]} L${q[0]} ${q[1]}`;
            }).join(' ');
            layers.overlay.append(el('svg:path', { d, class: 'skeleton' }));
            for (const h of geo.handles) {
                const [x, y] = applyMatrix(m, h.pos);
                const handle = el('svg:circle', { cx: x, cy: y, r: 6.5 * px, class: 'joint', 'data-joint': h.param, 'data-id': item.id });
                handle.append(el('svg:title', { text: JOINTS.find((j) => j.key === h.param).label }));
                layers.overlay.append(handle);
            }
        }
    }

    // Selection box with rotate and scale handles.
    const item = selected();
    if (!item) return;
    const b = bbox(worldRings(item));
    if (!b) return;
    const pad = 8 * px;
    layers.overlay.append(el('svg:rect', { x: b.minX - pad, y: b.minY - pad, width: b.w + pad * 2, height: b.h + pad * 2, class: 'sel-box' }));
    const cx = b.minX + b.w / 2;
    const top = b.minY - pad;
    layers.overlay.append(el('svg:line', { x1: cx, y1: top, x2: cx, y2: top - 26 * px, class: 'sel-stem' }));
    layers.overlay.append(el('svg:circle', { cx, cy: top - 26 * px, r: 7 * px, class: 'sel-handle rotate', 'data-action': 'rotate' }, [el('svg:title', { text: 'Drag to rotate (Shift snaps to 15°)' })]));
    layers.overlay.append(el('svg:rect', {
        x: b.maxX + pad - 6 * px, y: b.maxY + pad - 6 * px, width: 12 * px, height: 12 * px,
        class: 'sel-handle scale', 'data-action': 'scale',
    }, [el('svg:title', { text: 'Drag to scale' })]));
}

const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');

function renderReadouts() {
    const s = state.settings;
    const r = result;
    $('#outSize').textContent = r ? `${fmt(r.width)} × ${fmt(r.height)} mm` : '–';
    const allow = s.allowance ? s.allowanceMm : 0;
    $('#outStrip').textContent = r ? `${fmt(r.stripMm)} mm` : '–';
    $('#outInnerRow').hidden = $('#outInner').hidden = !r?.innerMm.length;
    if (r?.innerMm.length) $('#outInner').textContent = r.innerMm.map((m) => fmt(m)).join(' + ') + ' mm';
    // Every strip (outer and each inner hole) gets its own overlap allowance.
    $('#outCut').textContent = r
        ? `${fmt(r.stripMm + allow + r.innerMm.reduce((sum, m) => sum + m + allow, 0))} mm`
        : '–';
    $('#outBend').textContent = r ? `${fmt(r.bend)} mm` : '–';
    $('#outBend').classList.toggle('is-warn', !!r && r.bend < s.bendMm * 0.9);

    const warnings = [];
    if (r && r.pieces > 1) warnings.push(`${r.pieces} separate pieces — overlap them to get one continuous outline (each piece needs its own strip).`);
    if (r && r.innerMm.length) warnings.push(`${r.innerMm.length} enclosed hole${r.innerMm.length > 1 ? 's' : ''} kept as inner cutout${r.innerMm.length > 1 ? 's' : ''} — each needs its own strip, bent separately.`);
    if (r && r.filledHoles) warnings.push(`${r.filledHoles} small gap${r.filledHoles > 1 ? 's' : ''} narrower than ${s.minHoleMm} mm filled in.`);
    if (r && r.thin.length) warnings.push(`${r.thin.length} thin spot${r.thin.length > 1 ? 's' : ''} narrower than ${s.minDoughMm} mm (red) — dough may break there. Thicken limbs or add padding.`);
    if (r && r.bend < s.bendMm * 0.9) warnings.push(`A bend tighter than ${s.bendMm} mm remains (circled). Raise the bend radius for easier hand bending.`);
    if (r && !fitsPage(r, s.page)) warnings.push(`The outline is larger than the printable area of the selected page.`);
    $('#warnings').replaceChildren(...warnings.map((w) => el('li', { text: w })));
    $('#warnings').hidden = !warnings.length;

    for (const id of ['exportPdf', 'exportPng', 'exportSvg']) $('#' + id).disabled = !r;
    $('#undoBtn').disabled = !history.undo.length;
    $('#redoBtn').disabled = !history.redo.length;
}

// ── Inspector (selected item) ───────────────────────────────────────────────

let inspectorKey = '';
function renderInspector() {
    const box = $('#inspector');
    const item = selected();
    box.hidden = !item;
    if (!item) {
        inspectorKey = '';
        return;
    }
    // Rebuild only when the selection, view or item type changes; otherwise sync values.
    const key = `${item.id}|${itemView(item)}`;
    if (key !== inspectorKey) {
        inspectorKey = key;
        buildInspector(item);
    }
    for (const input of box.querySelectorAll('[data-bind]')) {
        const v = readBinding(item, input.dataset.bind);
        if (document.activeElement !== input) input.value = v;
        const out = input.parentElement.querySelector('output');
        if (out) out.textContent = input.dataset.bind === 'scale' ? `${Math.round(v * 100)}%` : input.dataset.bind.startsWith('pose.') || input.dataset.bind === 'rot' ? `${Math.round(v)}°` : `${Math.round(v * 100)}%`;
    }
}

function readBinding(item, bind) {
    if (bind.startsWith('pose.')) return item.poses?.[itemView(item)]?.[bind.slice(5)] ?? 0;
    const defaults = { bust: 1, waist: 0.82, hips: 1.1, ...Object.fromEntries(PROPORTIONS.map((p) => [p.key, 1])) };
    return item[bind] ?? defaults[bind];
}

function writeBinding(item, bind, value) {
    if (bind.startsWith('pose.')) {
        item.poses ??= {};
        const view = itemView(item);
        item.poses[view] = { ...restPose(), ...(item.poses[view] || {}), [bind.slice(5)]: value };
    } else {
        item[bind] = value;
    }
}

function slider(label, bind, min, max, step) {
    const input = el('input', { type: 'range', min, max, step, 'data-bind': bind });
    input.addEventListener('input', () => {
        const item = selected();
        if (!item) return;
        writeBinding(item, bind, parseFloat(input.value));
        scheduleRender();
    });
    input.addEventListener('change', commit);
    return el('label', { class: 'slider' }, [el('span', { text: label }), input, el('output')]);
}

function buildInspector(item) {
    const body = $('#inspectorBody');
    $('#inspectorTitle').textContent = itemName(item);
    const parts = [];
    if (item.type !== 'svg') {
        // Per-item perspective: switching it swaps this item's silhouette only.
        parts.push(el('div', { class: 'seg seg-item', role: 'group', 'aria-label': 'Item view' },
            ['side', 'front'].map((v) => el('button', {
                type: 'button', text: v === 'side' ? 'Side view' : 'Front view', 'aria-pressed': String(itemView(item) === v),
                onclick: () => mutate((i) => (i.view = v)),
            }))));
    }
    parts.push(
        slider('Rotate', 'rot', -180, 180, 1),
        slider('Scale', 'scale', 0.2, 3, 0.01),
        el('div', { class: 'btn-row' }, [
            el('button', { type: 'button', text: 'Flip ⇋', onclick: () => mutate((i) => (i.flip = !i.flip)) }),
            el('button', { type: 'button', text: 'Duplicate', onclick: duplicateSelected }),
            el('button', { type: 'button', text: 'Delete', class: 'danger', onclick: deleteSelected }),
        ]),
        el('div', { class: 'btn-row' }, [
            el('button', { type: 'button', text: 'Bring to front', onclick: () => reorder(1) }),
            el('button', { type: 'button', text: 'Send to back', onclick: () => reorder(-1) }),
        ]),
    );
    if (item.type === 'figure') {
        parts.push(el('h3', { text: `Pose (${itemView(item)} view)` }));
        for (const j of JOINTS) parts.push(slider(j.label, 'pose.' + j.key, j.min, j.max, 1));
        parts.push(el('button', { type: 'button', class: 'wide', text: 'Reset pose', onclick: () => mutate((i) => {
            i.poses = { ...(i.poses || {}), [itemView(i)]: restPose() };
        }) }));
        parts.push(el('h3', { text: 'Proportions' }));
        for (const p of PROPORTIONS) parts.push(slider(p.label, p.key, p.min, p.max, 0.01));
        parts.push(el('button', { type: 'button', class: 'wide', text: 'Reset proportions', onclick: () => mutate((i) => {
            for (const p of PROPORTIONS) delete i[p.key];
        }) }));
        if (item.kind === 'female') {
            parts.push(el('h3', { text: 'Figure shape' }));
            parts.push(slider('Bust', 'bust', 0, 2.5, 0.05));
            parts.push(slider('Waist', 'waist', 0.6, 1.1, 0.01));
            parts.push(slider('Hips', 'hips', 0.85, 1.4, 0.01));
        }
    }
    body.replaceChildren(...parts);
}

// ── Mutations and history ───────────────────────────────────────────────────

const history = { undo: [], redo: [], last: '' };
const snapshot = () => JSON.stringify({ items: state.items, nextId: state.nextId });

function commit() {
    const now = snapshot();
    if (now === history.last) return;
    history.undo.push(history.last);
    if (history.undo.length > 100) history.undo.shift();
    history.redo = [];
    history.last = now;
    scheduleRender(false);
}

function restore(snap) {
    const data = JSON.parse(snap);
    state.items = data.items;
    state.nextId = data.nextId;
    if (!state.items.some((i) => i.id === state.selectedId)) state.selectedId = null;
    history.last = snap;
    inspectorKey = '';
    scheduleRender();
}

function undo() {
    if (!history.undo.length) return;
    history.redo.push(history.last);
    restore(history.undo.pop());
}

function redo() {
    if (!history.redo.length) return;
    history.undo.push(history.last);
    restore(history.redo.pop());
}

function mutate(fn) {
    const item = selected();
    if (!item) return;
    fn(item);
    commit();
    scheduleRender();
}

function addItem(props) {
    // Drop new items at the centre of the current view, nudged so copies don't stack exactly.
    const vb = state.viewBox;
    const n = state.items.length % 6;
    const item = newItem({ x: vb.x + vb.w / 2 + n * 14, y: vb.y + vb.h / 2 + n * 14, view: state.view, ...props });
    state.items.push(item);
    state.selectedId = item.id;
    commit();
    scheduleRender();
    return item;
}

function addFigure(kind) {
    addItem({ type: 'figure', kind, poses: { front: restPose(), side: restPose() }, ...(kind === 'female' ? { bust: 1, waist: 0.82, hips: 1.1 } : {}) });
}

function duplicateSelected() {
    const item = selected();
    if (!item) return;
    const copy = { ...structuredClone(item), id: state.nextId++, x: item.x + 30, y: item.y + 30 };
    state.items.push(copy);
    state.selectedId = copy.id;
    commit();
    scheduleRender();
}

function deleteSelected() {
    if (!selected()) return;
    state.items = state.items.filter((i) => i.id !== state.selectedId);
    state.selectedId = null;
    commit();
    scheduleRender();
}

function reorder(dir) {
    const item = selected();
    if (!item) return;
    state.items = state.items.filter((i) => i !== item);
    if (dir > 0) state.items.push(item);
    else state.items.unshift(item);
    commit();
    scheduleRender(false);
}

// ── Palette ─────────────────────────────────────────────────────────────────

function thumb(rings) {
    const b = bbox(rings);
    const svg = el('svg:svg', { class: 'thumb', 'aria-hidden': 'true' });
    if (!b) return svg;
    const pad = Math.max(b.w, b.h) * 0.08;
    svg.setAttribute('viewBox', `${b.minX - pad} ${b.minY - pad} ${b.w + pad * 2} ${b.h + pad * 2}`);
    svg.append(el('svg:path', { d: ringsToPathData(rings, (v) => v.toFixed(1)) }));
    return svg;
}

function tile(label, rings, onclick) {
    return el('button', { type: 'button', class: 'tile', title: `Add ${label}`, onclick }, [thumb(rings), el('span', { text: label })]);
}

function renderPalette() {
    const figures = $('#figureTiles');
    figures.replaceChildren(
        ...['male', 'female'].map((kind) => {
            const fig = { kind, bust: 1, waist: 0.82, hips: 1.1 };
            return tile(kind === 'male' ? 'Male' : 'Female', buildFigure(fig, state.view, state.settings.limb).rings, () => addFigure(kind));
        }),
    );
    $('#prefabSections').replaceChildren(
        ...PREFAB_LIBRARY.map((cat) => el('details', { class: 'pal-section', open: true }, [
            el('summary', { text: cat.name }),
            el('div', { class: 'tiles' }, cat.items.map((p) => tile(p.name, prefabRings(p.id, state.view), () => addItem({ type: 'prefab', prefabId: p.id })))),
        ])),
    );
    $('#importTiles').replaceChildren(
        ...state.imports.map((imp) => {
            const t = tile(imp.name, imp.rings, () => addItem({ type: 'svg', importId: imp.id }));
            const remove = el('span', { class: 'tile-remove', title: 'Remove from library', text: '×', role: 'button' });
            remove.addEventListener('click', (e) => {
                e.stopPropagation();
                state.imports = state.imports.filter((i) => i !== imp);
                state.items = state.items.filter((i) => i.importId !== imp.id);
                commit();
                renderPalette();
                scheduleRender();
            });
            t.append(remove);
            return t;
        }),
    );
}

// ── SVG import ──────────────────────────────────────────────────────────────

async function importFiles(files) {
    for (const file of files) {
        if (!/\.svg$/i.test(file.name) && file.type !== 'image/svg+xml') {
            toast(`${file.name} is not an SVG file.`);
            continue;
        }
        try {
            const rings = importSvg(await file.text());
            const imp = { id: 'imp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: file.name.replace(/\.svg$/i, '').slice(0, 24), rings };
            state.imports.push(imp);
            addItem({ type: 'svg', importId: imp.id });
            renderPalette();
        } catch (err) {
            console.error(err);
            toast(`Could not import ${file.name}: ${err.message}`);
        }
    }
}

// ── Pointer interaction on the stage ────────────────────────────────────────

function toWorld(evt) {
    const p = new DOMPoint(evt.clientX, evt.clientY).matrixTransform(stage.getScreenCTM().inverse());
    return [p.x, p.y];
}

let drag = null;

stage.addEventListener('pointerdown', (evt) => {
    if (evt.button !== 0 && evt.button !== 1) return;
    const target = evt.target;
    const p = toWorld(evt);
    const id = Number(target.dataset?.id);

    if (evt.button === 1) {
        drag = { mode: 'pan', start: [evt.clientX, evt.clientY], vb: { ...state.viewBox } };
    } else if (target.dataset?.joint) {
        state.selectedId = id;
        drag = { mode: 'joint', item: selected(), param: target.dataset.joint };
    } else if (target.dataset?.action === 'rotate') {
        const item = selected();
        drag = { mode: 'rotate', item, startRot: item.rot, startAngle: Math.atan2(p[1] - item.y, p[0] - item.x) };
    } else if (target.dataset?.action === 'scale') {
        const item = selected();
        drag = { mode: 'scale', item, startScale: item.scale, startDist: Math.hypot(p[0] - item.x, p[1] - item.y) || 1 };
    } else if (id) {
        state.selectedId = id;
        const item = selected();
        drag = { mode: 'move', item, offset: [p[0] - item.x, p[1] - item.y] };
    } else {
        state.selectedId = null;
        drag = { mode: 'pan', start: [evt.clientX, evt.clientY], vb: { ...state.viewBox } };
    }
    stage.setPointerCapture(evt.pointerId);
    stage.classList.toggle('is-panning', drag.mode === 'pan');
    scheduleRender(false);
    evt.preventDefault();
});

stage.addEventListener('pointermove', (evt) => {
    if (!drag) return;
    const p = toWorld(evt);
    const { item } = drag;
    switch (drag.mode) {
        case 'pan': {
            const k = pxToWorld();
            state.viewBox.x = drag.vb.x - (evt.clientX - drag.start[0]) * k;
            state.viewBox.y = drag.vb.y - (evt.clientY - drag.start[1]) * k;
            scheduleRender(false);
            return;
        }
        case 'move':
            item.x = p[0] - drag.offset[0];
            item.y = p[1] - drag.offset[1];
            break;
        case 'rotate': {
            const a = Math.atan2(p[1] - item.y, p[0] - item.x);
            let rot = drag.startRot + ((a - drag.startAngle) * 180) / Math.PI;
            if (evt.shiftKey) rot = Math.round(rot / 15) * 15;
            item.rot = wrapAngle(rot);
            break;
        }
        case 'scale': {
            const d = Math.hypot(p[0] - item.x, p[1] - item.y);
            item.scale = Math.min(5, Math.max(0.1, (drag.startScale * d) / drag.startDist));
            break;
        }
        case 'joint': {
            // Work in the figure's local frame so rotation, scale and flip all just work.
            const local = applyMatrix(invertMatrix(itemMatrix(item)), p);
            const h = localGeometry(item).handles.find((x) => x.param === drag.param);
            const ang = (Math.atan2(local[1] - h.pivot[1], local[0] - h.pivot[0]) * 180) / Math.PI;
            const j = JOINTS.find((x) => x.key === drag.param);
            let v = wrapAngle(ang - h.base);
            if (evt.shiftKey) v = Math.round(v / 15) * 15;
            writeBinding(item, 'pose.' + drag.param, Math.max(j.min, Math.min(j.max, Math.round(v))));
            break;
        }
    }
    scheduleRender();
});

function endDrag() {
    if (!drag) return;
    const wasPan = drag.mode === 'pan';
    drag = null;
    stage.classList.remove('is-panning');
    if (!wasPan) commit();
    save();
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

stage.addEventListener('wheel', (evt) => {
    evt.preventDefault();
    const p = toWorld(evt);
    const k = Math.exp(evt.deltaY * 0.0015);
    zoomAt(p, k);
}, { passive: false });

function zoomAt([px, py], k) {
    const vb = state.viewBox;
    const w = Math.min(6000, Math.max(80, vb.w * k));
    const f = w / vb.w;
    vb.x = px - (px - vb.x) * f;
    vb.y = py - (py - vb.y) * f;
    vb.w = w;
    scheduleRender(false);
}

function fitView() {
    const b = bbox(state.items.flatMap(worldRings));
    const rect = stage.getBoundingClientRect();
    const aspect = rect.height / rect.width || 0.8;
    if (!b) {
        state.viewBox = { x: -450, y: -450 * aspect, w: 900, h: 900 * aspect };
    } else {
        const pad = 80;
        let w = b.w + pad * 2;
        if ((b.h + pad * 2.6) / aspect > w) w = (b.h + pad * 2.6) / aspect;
        state.viewBox = { x: b.minX + b.w / 2 - w / 2, y: b.minY + b.h / 2 - (w * aspect) / 2 + pad * 0.3, w, h: w * aspect };
    }
    scheduleRender(false);
}

// ── Keyboard ────────────────────────────────────────────────────────────────

document.addEventListener('keydown', (evt) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' && document.activeElement.type !== 'range') return;
    if (tag === 'SELECT' || tag === 'TEXTAREA') return;
    const mod = evt.metaKey || evt.ctrlKey;
    const item = selected();
    if (mod && evt.key.toLowerCase() === 'z') {
        evt.preventDefault();
        if (evt.shiftKey) redo();
        else undo();
    } else if (mod && evt.key.toLowerCase() === 'y') {
        evt.preventDefault();
        redo();
    } else if (mod && evt.key.toLowerCase() === 'd') {
        evt.preventDefault();
        duplicateSelected();
    } else if (!item || tag === 'INPUT') {
        return;
    } else if (evt.key === 'Delete' || evt.key === 'Backspace') {
        evt.preventDefault();
        deleteSelected();
    } else if (evt.key.startsWith('Arrow')) {
        evt.preventDefault();
        const step = evt.shiftKey ? 10 : 1;
        if (evt.key === 'ArrowLeft') item.x -= step;
        if (evt.key === 'ArrowRight') item.x += step;
        if (evt.key === 'ArrowUp') item.y -= step;
        if (evt.key === 'ArrowDown') item.y += step;
        commit();
        scheduleRender();
    } else if (evt.key === 'f' || evt.key === 'F') {
        mutate((i) => (i.flip = !i.flip));
    } else if (evt.key === '[' || evt.key === ']') {
        mutate((i) => (i.rot = wrapAngle(i.rot + (evt.key === ']' ? 15 : -15))));
    } else if (evt.key === 'Escape') {
        state.selectedId = null;
        scheduleRender(false);
    }
});

// ── Settings panel ──────────────────────────────────────────────────────────

function bindSetting(id, key, { parse = parseFloat, format, rerenderPalette = false } = {}) {
    const input = $('#' + id);
    const out = input.parentElement.querySelector('output');
    const show = () => {
        if (input.type === 'checkbox') input.checked = state.settings[key];
        else input.value = state.settings[key];
        if (out && format) out.textContent = format(state.settings[key]);
    };
    show();
    input.addEventListener(input.type === 'checkbox' || input.tagName === 'SELECT' ? 'change' : 'input', () => {
        const v = input.type === 'checkbox' ? input.checked : parse(input.value);
        if (input.type === 'number' && !(v > 0)) return;
        state.settings[key] = v;
        if (out && format) out.textContent = format(v);
        if (rerenderPalette) paletteDirty();
        scheduleRender();
    });
}

let paletteTimer = 0;
function paletteDirty() {
    clearTimeout(paletteTimer);
    paletteTimer = setTimeout(renderPalette, 150);
}

// Sets the palette's perspective, which new items start in. Items on the canvas keep theirs.
function setView(view) {
    state.view = view;
    for (const b of document.querySelectorAll('#viewToggle button')) {
        b.setAttribute('aria-pressed', String(b.dataset.view === view));
    }
    renderPalette();
    save();
}

// ── Persistence ─────────────────────────────────────────────────────────────

let saveTimer = 0;
function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                view: state.view, items: state.items, imports: state.imports, nextId: state.nextId, settings: state.settings,
            }));
        } catch {
            // Storage full or blocked: the session still works, it just won't be restored.
        }
    }, 300);
}

function load() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (!data) return false;
        state.view = data.view === 'side' ? 'side' : 'front';
        state.items = Array.isArray(data.items) ? data.items : [];
        // Scenes saved before views were per item: items take the scene's view.
        for (const item of state.items) item.view ??= state.view;
        state.imports = Array.isArray(data.imports) ? data.imports : [];
        state.nextId = data.nextId || state.items.reduce((m, i) => Math.max(m, i.id + 1), 1);
        state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
        return true;
    } catch {
        return false;
    }
}

// ── Toasts ──────────────────────────────────────────────────────────────────

function toast(message) {
    const t = el('div', { class: 'toast', role: 'status', text: message });
    $('#toasts').append(t);
    setTimeout(() => t.remove(), 4200);
}

// ── Boot ────────────────────────────────────────────────────────────────────

function exportOutline() {
    const s = state.settings;
    return {
        rings: result.mmRings, width: result.width, height: result.height, stripMm: result.stripMm,
        innerMm: result.innerMm, allowanceMm: s.allowance ? s.allowanceMm : 0, pieces: result.pieces,
    };
}

function boot() {
    if (!window.ClipperLib) {
        $('#emptyHint').textContent = 'The geometry library could not be loaded. Check your connection and reload.';
        return;
    }
    const restored = load();

    bindSetting('setLimb', 'limb', { format: (v) => `${v}`, rerenderPalette: true });
    bindSetting('setBend', 'bendMm', { format: (v) => `${v.toFixed(1)} mm` });
    bindSetting('setPad', 'padMm', { format: (v) => `${v.toFixed(1)} mm` });
    bindSetting('setMinDough', 'minDoughMm', { format: (v) => `${v.toFixed(1)} mm` });
    bindSetting('setMinHole', 'minHoleMm', { format: (v) => `${v.toFixed(0)} mm` });
    bindSetting('setTarget', 'target');
    bindSetting('setAxis', 'axis', { parse: String });
    bindSetting('setAllowance', 'allowance');
    bindSetting('setAllowanceMm', 'allowanceMm');
    bindSetting('setPage', 'page', { parse: String });
    bindSetting('setHandles', 'showHandles');
    bindSetting('setParts', 'showParts');

    for (const b of document.querySelectorAll('#viewToggle button')) b.addEventListener('click', () => setView(b.dataset.view));
    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#fitBtn').addEventListener('click', fitView);
    $('#zoomIn').addEventListener('click', () => zoomAt([state.viewBox.x + state.viewBox.w / 2, state.viewBox.y + state.viewBox.h / 2], 0.8));
    $('#zoomOut').addEventListener('click', () => zoomAt([state.viewBox.x + state.viewBox.w / 2, state.viewBox.y + state.viewBox.h / 2], 1.25));
    $('#clearBtn').addEventListener('click', () => {
        if (!state.items.length || !confirm('Remove everything from the canvas?')) return;
        state.items = [];
        state.selectedId = null;
        commit();
        scheduleRender();
    });

    $('#exportPdf').addEventListener('click', () => result && exportPdf(exportOutline(), state.settings.page));
    $('#exportPng').addEventListener('click', () => result && exportPng(exportOutline(), state.settings.page));
    $('#exportSvg').addEventListener('click', () => result && exportSvg(exportOutline()));

    // SVG import: file picker, and drag-and-drop anywhere on the window.
    $('#svgInput').addEventListener('change', (e) => {
        importFiles([...e.target.files]);
        e.target.value = '';
    });
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        dragDepth++;
        document.body.classList.add('is-dropping');
    });
    window.addEventListener('dragleave', () => {
        dragDepth = Math.max(0, dragDepth - 1);
        if (!dragDepth) document.body.classList.remove('is-dropping');
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
        e.preventDefault();
        dragDepth = 0;
        document.body.classList.remove('is-dropping');
        if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]);
    });

    new ResizeObserver(() => scheduleRender(false)).observe(stage);

    setView(state.view);
    if (!restored) {
        // Start with a gingerbread figure holding a bottle, so the merge is visible at once.
        state.selectedId = null;
        const fig = newItem({ type: 'figure', kind: 'male', view: 'front', poses: { front: { ...restPose(), rShoulder: -70, rElbow: -40 }, side: restPose() } });
        const bottle = newItem({ type: 'prefab', prefabId: 'wine-bottle', view: 'front', x: 120, y: -140, rot: 20, scale: 0.8 });
        state.items.push(fig, bottle);
    }
    history.last = snapshot();
    requestAnimationFrame(fitView);
}

boot();
