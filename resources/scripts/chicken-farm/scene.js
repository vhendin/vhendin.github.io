/*
 * David's Chicken Farm — the farm scene: a wide world seen through a swipeable
 * camera, with parallax layers (sky → mountains → hills → farm).
 *
 * The canvas has a low internal resolution (SCENE_H tall, plus extra sky on
 * top and a wider road with jungle in front when the box it fills is taller;
 * as wide as the box) scaled up by an
 * integer factor. On a phone the scene sets its own height; in the desktop
 * layout (CSS sets --fill: 1 on the host) it fills the room CSS gives it. Static parts of the farm
 * (grass, fence, house, locked areas) are cached in one world-wide canvas and
 * redrawn only when an area is bought. Text (floaters, labels, edge arrows)
 * is DOM on top of the canvas so it stays crisp.
 */

import { AREA_W, AREAS, CHANNELS, COOP_LEVELS, EGG, ESCOPETA, GALLERA, GUARD, MUCHACHOS, PLANTA, ROAD_Y, SICARIOS, THREATS, YARD } from './data.js';
import { sicarioMuzzle } from './sicarios.js';
import { corralHens } from './planta.js';
import { galleraDef, rivalSpot } from './gallera.js';
import { COLD_DOOR, veganSpots } from './potrero.js';
import { SHADOW_Y } from './disease.js';
import { aimPoint, facing, muzzle } from './guard.js';
import { ANIM, SCENE_H, drawSprite, frameAt, makeCanvas } from './render.js';
import { PALETTE } from './sprites.js';
import { basketCap, boostDef, coopSlots, coopSpots, feedPerSecond, guardGun, hasArea, hasDefence, hasPerk, housing, naked, oldHens, perkDef, plantaWorks, powerOut, trayCap, workerDef } from './state.js';
import { WORLD_W, roadVisit } from './world.js';

const HORIZON = 70; // y where the farm's grass starts
const BELT_Y = 113; // top of the conveyor belt, just in front of the coops
const BELT_START = 72; // the belt ends by the house, where the basket is
const DRAG_THRESHOLD = 6; // css px a pointer must move before a tap becomes a drag
const INCUBATOR_SPOT = { x: 22, y: YARD.top + 4 }; // la incubadora's feet, by the house's left wall
const BASKET_SPOT = { x: 70, y: 109 }; // the canasta's (later el huacal's) feet, at the belt's end by the house
const FEED_SPOT = { x: 53, y: 97 }; // the feed sacks' pile, against the house under its right window
const MOTO = { from: -24, stop: 44, ride: 900, stay: 1600 }; // the feed delivery: world x it rides in from and stops at, ms riding each way and stopped
const SIGN_SPOT = { x: 26, y: 151 }; // the HUEVOS sign by the road, once the sobrino tends the gate
const ROOM_SPOT = { x: 70, y: 98 }; // the cuarto de huevos' (later the cuarto frío's) feet, against the house's right wall
const WIRE_Y = [YARD.top - 20, YARD.top - 12]; // the strands of the cerca de púas: over the posts, and between the rails
const GATE_POST = { x: 110, y: 151 }; // the post by la vacuna's spot on the road: the cámaras on top, the mayor's sticker on it
const BATTERY_X = 202; // the cerca eléctrica's car battery, by the fence between the last coop and la torre
const MIN_VIEW = 300; // px of farm a desktop scene tries to show across, before it grows its pixels
const MAX_EXTRA = 110; // px of extra sky and foreground a desktop scene adds rather than show less farm
const MAX_FRONT = 56; // px of foreground (more road, a grass verge, jungle) under the farm; the rest of the extra is sky
const FRONT_PARALLAX = 1.2; // the jungle in front pans a little faster than the farm

/*
 * Where a coop's add-ons go on each level's sprite, in the sprite's own pixels
 * (column, row from its top left, outline not counted). `virgen`: the sticker's
 * top left. `lamp`: the bombillo's cord, under the eave over the door.
 * `perches`: [left, right, row] of a bar across a window, with sleeping hens on
 * it. `radio`: [column, rows in front of the coop] where it stands on the
 * ground. `straw`: [from, to] columns of shavings spilling out on the ground.
 */
const ADDON_SPOTS = [
    { virgen: [10, 3], straw: [[-3, 18]] },
    { virgen: [12, 12], lamp: [20, 7], perches: [[5, 10, 13]], radio: [7, 3], straw: [[9, 13], [26, 30]] },
    { virgen: [26, 17], lamp: [17, 9], perches: [[5, 10, 15], [25, 30, 15]], radio: [30, 3], straw: [[7, 11], [24, 28]] },
    { virgen: [18, 15], lamp: [11, 8], perches: [[16, 25, 11], [28, 37, 11], [40, 49, 11], [52, 61, 11]], radio: [24, 3], straw: [[3, 7], [16, 20]] },
    { virgen: [14, 12], lamp: [9, 7], perches: [[21, 25, 14], [36, 40, 14], [51, 55, 14]], radio: [32, 3], straw: [[1, 5], [14, 18]] },
];

export function createScene(host, sprites, world, { onTap }) {
    const { state } = world;
    const wrap = el('div', 'scene');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const overlay = el('div', 'scene-overlay');
    const label = el('div', 'scene-label');
    const edgeL = edgeButton('left');
    const edgeR = edgeButton('right');
    overlay.append(label, edgeL, edgeR);
    wrap.append(canvas, overlay);
    host.append(wrap);

    let scale = 2;
    let viewW = 240;
    let skyTop = 0; // rows of extra sky above the farm's SCENE_H
    let front = 0; // rows of foreground under it
    let road = null; // the foreground's road and verge, world-wide (dimmed under locked areas)
    let jungle = null; // the foreground's jungle, as wide as its parallax needs
    let camX = 0;
    let velocity = 0; // px/s, for drag inertia
    let target = null; // camera x we're gliding to (edge-arrow taps)
    let sky = null;
    let ground = null;

    /* ---------- sizing ---------- */

    function resize() {
        const cssW = host.clientWidth;
        const fill = getComputedStyle(host).getPropertyValue('--fill').trim() === '1';
        let rows = SCENE_H;
        if (fill) {
            // Desktop: fill the host. The biggest scale whose farm fits its height, made
            // smaller while that shows too little farm across and the extra sky stays modest.
            const cssH = Math.max(SCENE_H * 2, host.clientHeight);
            scale = Math.max(2, Math.min(Math.floor(cssH / SCENE_H), Math.floor(cssW / 200)));
            while (scale > 2 && cssW / scale < MIN_VIEW && cssH / (scale - 1) - SCENE_H <= MAX_EXTRA) scale--;
            rows = Math.ceil(cssH / scale); // the part row on top is cut off: the scene sits on the host's floor
        } else {
            // Phone: prefer filling the width; drop the scale if the scene would be too tall, but never under 2.
            const maxCssH = Math.max(260, window.innerHeight * 0.55);
            scale = Math.max(2, Math.min(Math.ceil(cssW / AREA_W), Math.floor(maxCssH / SCENE_H)));
        }
        const w = Math.min(WORLD_W, Math.ceil(cssW / scale));
        if (w === viewW && rows === canvas.height && `${rows * scale}px` === wrap.style.height && canvas.width === w) return;
        viewW = w;
        // The extra rows: two thirds (up to MAX_FRONT) in front of the farm, the rest sky. A phone has none.
        front = Math.min(MAX_FRONT, Math.round(((rows - SCENE_H) * 2) / 3));
        skyTop = rows - SCENE_H - front;
        canvas.width = viewW;
        canvas.height = rows;
        canvas.style.width = `${viewW * scale}px`;
        canvas.style.height = `${rows * scale}px`;
        wrap.style.height = `${rows * scale}px`;
        ctx.imageSmoothingEnabled = false;
        sky = buildSky(viewW, skyTop);
        road = front ? buildRoad(sprites, state, front) : null;
        jungle = front ? buildJungle(Math.ceil((WORLD_W - viewW) * FRONT_PARALLAX) + viewW + 1, front) : null;
        clampCamera();
    }

    function clampCamera() {
        camX = Math.max(0, Math.min(WORLD_W - viewW, camX));
    }

    /** Redraw the cached static farm (call after buying an area). */
    function rebuild() {
        ground = buildGround(sprites, state);
        if (front) road = buildRoad(sprites, state, front);
    }

    /* ---------- input: drag to pan, tap to act ---------- */

    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
        drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, startCam: camX, lastX: e.clientX, lastT: e.timeStamp, moved: false };
        velocity = 0;
        target = null;
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.startX;
        if (!drag.moved && Math.abs(dx) > DRAG_THRESHOLD && Math.abs(dx) > Math.abs(e.clientY - drag.startY)) {
            drag.moved = true;
            canvas.setPointerCapture(e.pointerId);
        }
        if (!drag.moved) return;
        camX = drag.startCam - dx / scale;
        clampCamera();
        const dt = Math.max(1, e.timeStamp - drag.lastT) / 1000;
        velocity = (-(e.clientX - drag.lastX) / scale) / dt;
        drag.lastX = e.clientX;
        drag.lastT = e.timeStamp;
    });
    canvas.addEventListener('pointerup', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
            const rect = canvas.getBoundingClientRect();
            const sx = (e.clientX - rect.left) / scale;
            const sy = (e.clientY - rect.top) / scale - skyTop;
            onTap(camX + sx, sy, 22 / scale);
            velocity = 0;
        }
        drag = null;
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    // Trackpads: horizontal scroll pans the farm.
    canvas.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault();
        camX += e.deltaX / scale;
        target = null;
        clampCamera();
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
        if (e.target.closest?.('input, textarea, button')) return;
        if (e.key === 'ArrowLeft') panBy(-AREA_W / 2);
        if (e.key === 'ArrowRight') panBy(AREA_W / 2);
    });
    window.addEventListener('resize', resize);
    new ResizeObserver(resize).observe(host);

    function panBy(dx) {
        panTo((target ?? camX) + dx);
    }

    /** Glide the camera so world x is at the left edge (clamped). */
    function panTo(x) {
        target = Math.max(0, Math.min(WORLD_W - viewW, x));
        velocity = 0;
    }

    /* ---------- edge indicators: eggs out of view ---------- */

    function edgeButton(side) {
        const btn = el('button', `edge edge-${side}`);
        btn.type = 'button';
        btn.addEventListener('click', () => {
            const t = world.threat;
            if (btn.classList.contains('alarm') && t) return panTo(t.x - viewW / 2);
            if (btn.dataset.boost) return panTo(world.boost.x - viewW / 2);
            const eggs = state.groundEggs.filter((egg) => (side === 'left' ? egg.x < camX : egg.x > camX + viewW));
            if (!eggs.length) return;
            const nearest = side === 'left' ? Math.max(...eggs.map((e) => e.x)) : Math.min(...eggs.map((e) => e.x));
            panTo(nearest - viewW / 2);
        });
        return btn;
    }

    function updateOverlay() {
        let left = 0;
        let right = 0;
        for (const egg of state.groundEggs) {
            if (egg.x < camX + 2) left++;
            else if (egg.x > camX + viewW - 2) right++;
        }
        // A boost out of view: its icon on that side's button too.
        const b = world.boost;
        const icon = b ? boostDef(b.id).icon : '';
        setEdge(edgeL, left, '◀', b && b.x < camX ? icon : '');
        setEdge(edgeR, right, '▶', b && b.x > camX + viewW ? icon : '');
        // A threat out of view: that side's button points at it instead.
        const t = world.threat?.phase === 'flee' ? null : world.threat;
        const side = t && (t.x < camX ? edgeL : t.x > camX + viewW ? edgeR : null);
        for (const btn of [edgeL, edgeR]) btn.classList.toggle('alarm', btn === side);
        if (side) {
            side.hidden = false;
            const text = `${side === edgeL ? '◀' : '▶'} ${t.kind === 'fox' ? '🦊' : '🐀'} !`;
            if (side.textContent !== text) side.textContent = text;
            side.setAttribute('aria-label', `${t.kind === 'fox' ? 'A fox' : 'A chucha'} that way`);
        }
        const area = AREAS[Math.min(AREAS.length - 1, Math.floor((camX + viewW / 2) / AREA_W))];
        const suffix = hasArea(state, area.id) ? '' : area.soon ? ' · ahorita' : ' · se vende';
        const text = area.name + suffix;
        if (label.textContent !== text) label.textContent = text;
    }

    function setEdge(btn, count, arrow, boost) {
        btn.hidden = count === 0 && !boost;
        if (boost) btn.dataset.boost = '1';
        else delete btn.dataset.boost;
        const text = [arrow, boost, count ? `🥚 ${count}` : ''].filter(Boolean).join(' ');
        if (btn.textContent !== text) btn.textContent = text;
        btn.setAttribute('aria-label', boost ? `A boost${count ? ` and ${count} eggs` : ''} that way` : `${count} eggs that way`);
    }

    /* ---------- floating text ---------- */

    /** Rising text at a world position, e.g. "+1" when an egg is picked up. */
    function float(text, x, y, className = '') {
        const node = el('div', `floater ${className}`);
        node.textContent = text;
        node.style.left = `${(x - camX) * scale}px`;
        node.style.top = `${(y + skyTop) * scale}px`;
        node.addEventListener('animationend', () => node.remove());
        overlay.append(node);
    }

    /* ---------- la escopeta's blast ---------- */

    const BLAST_MS = 900;
    const SHAKE_MS = 260;
    let blasts = []; // { x, y, at, pellets: [[dx, dy]], puffs: [[dx, vx, size]] }
    let shakeAt = -Infinity;
    let shakeFor = SHAKE_MS;
    let shakePx = 6;

    /**
     * A shot landing at world (x, y): a white flash over the farm, a burst of
     * fire at the impact, the pellet holes over the whole spread (ESCOPETA.radius
     * px around it, as far as the shot hits), smoke rising, and the
     * scene shakes (unless the player prefers reduced motion).
     */
    function blast(x, y) {
        const at = performance.now();
        const pellets = Array.from({ length: 16 }, () => {
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(Math.random()) * ESCOPETA.radius;
            return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)];
        });
        const puffs = Array.from({ length: 4 }, (_, i) => [(i - 1.5) * 4, (Math.random() - 0.5) * 6, 3 + Math.floor(Math.random() * 3)]);
        blasts.push({ x, y, at, pellets, puffs });
        shake(at, SHAKE_MS, 6);
    }

    /** Shake the canvas for `ms`, up to `px` CSS px each way (unless the player prefers reduced motion). */
    function shake(at, ms, px) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        shakeAt = at;
        shakeFor = ms;
        shakePx = px;
    }

    /* ---------- the chiva blowing up ---------- */

    const BOOM_MS = 2600;
    const BUS_COLORS = [PALETTE.r, PALETTE.y, PALETTE.b, PALETTE.g, PALETTE.n, PALETTE.w, PALETTE.L, PALETTE.k];
    let booms = []; // { x, y, at, bits: [{ x, y, vx, vy, size, color }], puffs: [[dx, vx, size]] }

    /**
     * The chiva going up at world (x, y): a long white flash, a fireball that
     * swells and burns down, bits of bus, sacks and plantains flying out and
     * falling back on the road, a black smoke column, and a long hard shake.
     */
    function explode(x, y) {
        const at = performance.now();
        const bits = Array.from({ length: 28 }, () => {
            const a = -Math.PI * Math.random(); // upwards, any side
            const v = 40 + Math.random() * 90;
            return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, size: 2 + Math.floor(Math.random() * 3), color: BUS_COLORS[Math.floor(Math.random() * BUS_COLORS.length)] };
        });
        const puffs = Array.from({ length: 9 }, (_, i) => [(i - 4) * 5, (Math.random() - 0.5) * 10, 6 + Math.floor(Math.random() * 5)]);
        booms.push({ x, y, at, bits, puffs, last: at });
        shake(at, 800, 14);
    }

    function drawBooms(now) {
        booms = booms.filter((b) => now - b.at < BOOM_MS);
        for (const b of booms) {
            const ms = now - b.at;
            const dt = Math.min(0.05, (now - b.last) / 1000);
            b.last = now;
            // Black smoke, rising high and spreading.
            if (ms > 200) {
                const p = (ms - 200) / (BOOM_MS - 200);
                ctx.globalAlpha = 0.9 * (1 - p);
                for (const [dx, vx, size] of b.puffs) blob(b.x + dx * (1 + p) + vx * p * 4, b.y - 10 - p * 70 - Math.abs(dx) * 0.5, size + Math.round(p * 12), PALETTE.A);
                ctx.globalAlpha = 1;
            }
            // The fireball: white, then a billowing red, orange and yellow cloud, burning down and rising.
            if (ms < 120) {
                disc(b.x, b.y - 6, 26, PALETTE.W);
                rays(b.x, b.y - 6, 24, 16, PALETTE.y);
            } else if (ms < 1100) {
                const grow = Math.min(1, (ms - 120) / 330);
                const fade = ms < 450 ? 0 : (ms - 450) / 650;
                const r = (16 + grow * 10) * (1 - fade * 0.8);
                const cy = b.y - 8 - fade * 18;
                const lobes = [[0, 0, 1], [-0.9, 0.3, 0.7], [0.9, 0.3, 0.7], [-0.5, -0.7, 0.65], [0.5, -0.7, 0.65]];
                const layers = fade < 0.5 ? [[PALETTE.r, 1], [PALETTE.Y, 0.72], [PALETTE.y, 0.45]] : [[PALETTE.A, 1], [PALETTE.R, 0.7], [PALETTE.r, 0.4]];
                for (const [color, k] of layers) for (const [dx, dy, size] of lobes) disc(b.x + dx * r, cy + dy * r, r * size * k, color);
                if (ms < 450) rays(b.x, cy, r + 4, 10, PALETTE.o);
            }
            // Bits of bus: fly out, fall, and lie on the road.
            for (const bit of b.bits) {
                if (bit.y < ROAD_Y + 2 || bit.vy < 0) {
                    bit.vy += 160 * dt;
                    bit.x += bit.vx * dt;
                    bit.y = Math.min(ROAD_Y + 2, bit.y + bit.vy * dt);
                }
                blob(bit.x, bit.y, bit.size, bit.color);
            }
        }
    }

    /** A filled pixel circle of radius `r`. */
    function disc(x, y, r, color) {
        if (r < 1) return;
        ctx.fillStyle = color;
        for (let dy = -Math.floor(r); dy <= r; dy++) {
            const w = Math.round(Math.sqrt(r * r - dy * dy));
            ctx.fillRect(Math.round(x - w), Math.round(y + dy), w * 2, 1);
        }
    }

    /** The wrecks on the road: flames along the top of each, dying down, and smoke. */
    function drawWreck(now) {
        for (const w of world.wrecks) {
            const img = sprites[`${w.kind}Wreck`].idle;
            const top = SCENE_H - img.height + 6; // where the flames burn: the top of the charred body
            const span = img.width - 16;
            const left = w.time / ESCOPETA.chiva.wreck;
            const flames = Math.ceil(left * (Math.floor(span / 9) + 1)); // 9 px apart, dying out from the front
            for (let k = 0; k < flames; k++) {
                const fx = w.x - span / 2 + k * 9 + Math.sin(now / 90 + k * 2) * 1.5;
                const h = 4 + ((Math.floor(now / 80) + k * 3) % 4);
                blob(fx, top - h / 2, 4, PALETTE.r);
                blob(fx, top - 1 - h / 2, 3, PALETTE.Y);
                blob(fx, top - h, 2, PALETTE.y);
            }
            for (let k = 0; k < 4; k++) {
                const p = (now / 2000 + k / 4) % 1;
                ctx.globalAlpha = 0.6 * (1 - p) * Math.min(1, left * 2);
                blob(w.x - span / 4 + (k * span) / 8 + Math.sin(p * 5 + k) * 4, top - 6 - p * 40, 5 + Math.round(p * 7), PALETTE.A);
            }
            ctx.globalAlpha = 1;
        }
    }

    /** Burst rays: 8 directions, `len` long from radius `r`, in `color`. */
    function rays(x, y, r, len, color) {
        ctx.fillStyle = color;
        for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            for (let d = r; d < r + len; d++) ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.7), 2, 2);
        }
    }

    /** A pixel blob: a square with its corners cut, `size` across. */
    function blob(x, y, size, color) {
        size = Math.round(size);
        ctx.fillStyle = color;
        if (size <= 2) return ctx.fillRect(Math.round(x), Math.round(y), size, size);
        ctx.fillRect(Math.round(x - size / 2) + 1, Math.round(y - size / 2), size - 2, size);
        ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2) + 1, size, size - 2);
    }

    /* ---------- el taser de papá: the bolt, and what it leaves behind ---------- */

    const ZAP_MS = 380;
    let zaps = []; // { from: { x, y }, x, y, at }

    /** A boy's taser from `from` to world (x, y): a jagged blue-white bolt and a crackle of sparks where it lands. */
    function zap(from, x, y) {
        zaps.push({ from: { x: from.x + 3, y: from.y - 8 }, x, y: y - 4, at: performance.now() });
    }

    function drawZaps(now) {
        zaps = zaps.filter((z) => now - z.at < ZAP_MS);
        for (const z of zaps) {
            const flick = Math.floor((now - z.at) / 50); // a new jag every 50 ms
            const n = 5;
            let px = z.from.x;
            let py = z.from.y;
            for (let i = 1; i <= n; i++) {
                const jag = i < n ? (((flick * 7 + i * 13) % 7) - 3) : 0;
                const nx = z.from.x + ((z.x - z.from.x) * i) / n;
                const ny = z.from.y + ((z.y - z.from.y) * i) / n + jag;
                line(px, py, nx, ny, flick % 2 ? '#9FE8FF' : PALETTE.W);
                px = nx;
                py = ny;
            }
            for (let k = 0; k < 4; k++) {
                const a = flick + k * 1.7;
                ctx.fillStyle = k % 2 ? '#9FE8FF' : PALETTE.o;
                ctx.fillRect(Math.round(z.x + Math.cos(a) * 4), Math.round(z.y + Math.sin(a) * 3), 1, 1);
            }
        }
    }

    /** A zapped boy twitches on the grass with a spark now and then; a zapped Recogetrón runs wild, sparking and smoking. */
    function drawZapped(now) {
        for (const w of world.workers) {
            const wild = w.id === 'robot' && state.haywire > 0 && !state.robotBroken;
            if (w.mode !== 'zapped' && !wild) continue;
            if (Math.floor(now / 110) % 3 === 0) {
                ctx.fillStyle = wild ? PALETTE.o : '#9FE8FF';
                ctx.fillRect(Math.round(w.x) - 3 + (Math.floor(now / 37) % 7), Math.round(w.y) - (wild ? 15 : 6) - (Math.floor(now / 53) % 3), 1, 1);
            }
            if (!wild) continue;
            const p = (now / 700) % 1;
            ctx.globalAlpha = 0.6 * (1 - p);
            blob(w.x, w.y - 16 - p * 10, 2 + Math.round(p * 2), PALETTE.A);
            ctx.globalAlpha = 1;
        }
    }

    /** A shot robot smokes, and now and then sparks. */
    function drawBrokenRobot(now) {
        const robot = state.robotBroken && world.workers.find((w) => w.id === 'robot');
        if (!robot) return;
        for (let k = 0; k < 3; k++) {
            const p = ((now / 1400 + k / 3) % 1);
            ctx.globalAlpha = 0.7 * (1 - p);
            blob(robot.x + Math.sin(p * 6 + k) * 3, robot.y - 16 - p * 14, 3 + Math.round(p * 3), PALETTE.A);
        }
        ctx.globalAlpha = 1;
        if (Math.floor(now / 90) % 13 === 0) {
            ctx.fillStyle = PALETTE.o;
            ctx.fillRect(Math.round(robot.x) + 3, Math.round(robot.y) - 11, 1, 1);
            ctx.fillRect(Math.round(robot.x) + 5, Math.round(robot.y) - 13, 1, 1);
        }
    }

    /**
     * The post by the gate: with the cámaras a tall pole, the camera on a
     * bracket looking down at the road, its red light blinking; with palanca
     * the mayor's campaign sticker (his face, the flag's stripes) on it.
     */
    function drawGatePost(time) {
        const { x, y } = GATE_POST;
        const camaras = hasDefence(state, 'camaras');
        const top = y - (camaras ? 26 : 14);
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(x - 1, top, 3, y - top);
        ctx.fillStyle = camaras ? PALETTE.A : PALETTE.n;
        ctx.fillRect(x, top, 1, y - top);
        if (camaras) {
            // The bracket, and the camera on it, its lens to the left (the road and the gate).
            ctx.fillStyle = PALETTE.k;
            ctx.fillRect(x - 3, top - 1, 4, 1);
            ctx.fillRect(x - 9, top - 5, 9, 5);
            ctx.fillStyle = PALETTE.c;
            ctx.fillRect(x - 8, top - 4, 7, 3);
            ctx.fillStyle = PALETTE.a;
            ctx.fillRect(x - 8, top - 2, 7, 1);
            ctx.fillStyle = PALETTE.k;
            ctx.fillRect(x - 10, top - 4, 2, 3);
            if (Math.floor(time / 600) % 2) {
                ctx.fillStyle = PALETTE.r;
                ctx.fillRect(x - 2, top - 4, 1, 1);
            }
        }
        if (!hasDefence(state, 'palanca')) return;
        // The sticker: 7×8, his face over the stripes.
        const sx = x - 3;
        const sy = y - 12;
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(sx - 1, sy - 1, 9, 10);
        ctx.fillStyle = PALETTE.W;
        ctx.fillRect(sx, sy, 7, 8);
        ctx.fillStyle = PALETTE.d;
        ctx.fillRect(sx + 2, sy + 1, 3, 1);
        ctx.fillStyle = PALETTE.p;
        ctx.fillRect(sx + 2, sy + 2, 3, 2);
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(sx + 2, sy + 2, 1, 1);
        ctx.fillRect(sx + 4, sy + 2, 1, 1);
        ctx.fillStyle = PALETTE.B;
        ctx.fillRect(sx + 1, sy + 4, 5, 1);
        ctx.fillStyle = PALETTE.y;
        ctx.fillRect(sx, sy + 5, 7, 1);
        ctx.fillStyle = PALETTE.b;
        ctx.fillRect(sx, sy + 6, 7, 1);
        ctx.fillStyle = PALETTE.r;
        ctx.fillRect(sx, sy + 7, 7, 1);
    }

    /** The blasts in world space (inside the camera transform). */
    /** The cerca eléctrica: now and then a spark jumps somewhere along the wire. */
    function drawSparks(time) {
        if (!hasDefence(state, 'electrica')) return;
        const tick = Math.floor(time / 90);
        if (tick % 9) return;
        const width = state.areas.length * AREA_W;
        const x = Math.round(camX + ((tick * 97) % Math.max(1, Math.min(viewW, width - camX))));
        const y = WIRE_Y[(tick >> 3) % 2];
        ctx.fillStyle = PALETTE.o;
        ctx.fillRect(x, y - 1, 1, 3);
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillStyle = PALETTE.W;
        ctx.fillRect(x, y, 1, 1);
    }

    /* ---------- la torre: the laser sight, rifle shots, and Zzz ---------- */

    const TRACER_MS = 500;
    let tracers = []; // { from: { x, y }, x, y, at }

    /** A rifle shot from `from` to world (x, y): a muzzle flash, a streak, and dust where it lands. */
    function tracer(from, x, y) {
        const at = performance.now();
        tracers.push({ from, x, y, at });
        shake(at, 120, 2);
    }

    /** One pixel every step along the line from (x0, y0) to (x1, y1). */
    function line(x0, y0, x1, y1, color) {
        const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
        ctx.fillStyle = color;
        for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
    }

    /**
     * The laser while Don Efraín aims: a faint red line from his rifle to a
     * dot that wobbles around the target and steadies as he's about to fire.
     * Asleep, a "z" drifts up from the tower. Then the shots' streaks.
     */
    function drawGuard(time, now) {
        if (state.guard?.asleep) {
            const p = (time / 1600) % 1;
            ctx.globalAlpha = 1 - p;
            ctx.fillStyle = PALETTE.W;
            const zx = Math.round(GUARD.x + 6 + p * 6);
            const zy = Math.round(GUARD.y - 52 - p * 10);
            ctx.fillRect(zx, zy, 3, 1);
            ctx.fillRect(zx + 1, zy + 1, 1, 1);
            ctx.fillRect(zx, zy + 2, 3, 1);
            ctx.globalAlpha = 1;
        }
        const aim = world.aim;
        if (aim && guardGun(state).laser) {
            const at = aimPoint(world, aim.target);
            const shaky = 1 + 5 * (aim.timer / aim.timerFull);
            const x = at.x + Math.sin(time / 70) * shaky;
            const y = at.y + Math.cos(time / 110) * shaky * 0.7;
            const from = muzzle(at.x);
            ctx.globalAlpha = 0.75;
            line(from.x, from.y, x, y, PALETTE.r);
            ctx.globalAlpha = 1;
            ctx.fillStyle = PALETTE.r;
            ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
            ctx.fillStyle = PALETTE.W;
            if (Math.floor(time / 120) % 2) ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        }
        tracers = tracers.filter((t) => now - t.at < TRACER_MS);
        for (const t of tracers) {
            const ms = now - t.at;
            if (ms < 70) {
                blob(t.from.x, t.from.y, 4, PALETTE.y);
                line(t.from.x, t.from.y, t.x, t.y, PALETTE.W);
            } else if (ms < 140) line(t.from.x, t.from.y, t.x, t.y, PALETTE.y);
            if (ms < 120) blob(t.x, t.y, 4, PALETTE.W);
            const p = ms / TRACER_MS;
            ctx.globalAlpha = 0.8 * (1 - p);
            for (const dx of [-3, 0, 3]) blob(t.x + dx * (1 + p), t.y - p * 8 - Math.abs(dx), 2 + Math.round(p * 3), '#D8D0C0');
            ctx.globalAlpha = 1;
        }
    }

    function drawBlasts(now) {
        blasts = blasts.filter((b) => now - b.at < BLAST_MS);
        for (const b of blasts) {
            const ms = now - b.at;
            // Pellet holes and dirt kicked up, for most of it.
            if (ms < 700) for (const [dx, dy] of b.pellets) blob(b.x + dx, b.y + dy, 2, PALETTE.k);
            if (ms < 90) {
                blob(b.x, b.y, 12, PALETTE.W);
                rays(b.x, b.y, 6, 6, PALETTE.y);
            } else if (ms < 180) {
                blob(b.x, b.y, 10, PALETTE.y);
                blob(b.x, b.y, 5, PALETTE.W);
                rays(b.x, b.y, 7, 9, PALETTE.Y);
            } else if (ms < 280) {
                blob(b.x, b.y, 8, PALETTE.Y);
                rays(b.x, b.y, 11, 5, PALETTE.r);
            }
            // Smoke, rising and thinning out.
            if (ms > 120) {
                const p = (ms - 120) / (BLAST_MS - 120);
                ctx.globalAlpha = 0.85 * (1 - p);
                for (const [dx, vx, size] of b.puffs) blob(b.x + dx + vx * p * 3, b.y - 2 - p * 18, size + Math.round(p * 4), '#D8D0C0');
                ctx.globalAlpha = 1;
            }
        }
    }

    /* ---------- the agropecuaria's moto, delivering feed ---------- */

    let moto = null; // { at } once it's on its way (at: the draw time it set off; null until the next draw)

    /** The feed order (or Doña Fanny's free sack) arrives: the moto rides up the road to the house, stops, and rides back. */
    function deliver() {
        moto = { at: null };
    }

    function drawMoto(time, things) {
        if (!moto) return;
        moto.at ??= time;
        const ms = time - moto.at;
        const back = ms > MOTO.ride + MOTO.stay;
        if (ms > MOTO.ride * 2 + MOTO.stay) {
            moto = null;
            return;
        }
        const p = Math.min(1, back ? (ms - MOTO.ride - MOTO.stay) / MOTO.ride : ms / MOTO.ride);
        const x = back ? MOTO.stop + (MOTO.from - MOTO.stop) * p : MOTO.from + (MOTO.stop - MOTO.from) * p;
        const riding = ms < MOTO.ride || back;
        things.push([ROAD_Y + 0.6, sprites.moto[riding && Math.floor(time / 90) % 2 ? 'bob' : 'idle'], Math.round(x), ROAD_Y + 1, back]);
    }

    /**
     * La planta de beneficio on El Potrero, at work while there are hens in
     * the corral; the corral with the hens waiting in it (the front fence
     * over them), and the hens on their way there. Its threats: the
     * dark in an apagón, its Planta eléctrica, the inspector's seal over it,
     * the Candado on its cold room, David's fake carné on its wall, the inspector
     * and the vegans on the road, the hens the vegans freed running off, and
     * a meat thief.
     */
    function drawPlanta(time, cam, things) {
        const p = state.planta;
        if (!p) return;
        const waiting = corralHens(world);
        const working = waiting > 0 && p.stock < PLANTA.levels[p.level].store && plantaWorks(state);
        const img = sprites[`planta${p.level}`][working && Math.floor(time / 260) % 2 ? 'b' : 'idle'];
        // In an apagón (no generator) la planta stands dark, a candle flickering in its window.
        const dark = powerOut(state);
        things.push([PLANTA.y, dark ? darkened(img) : img, PLANTA.x, PLANTA.y, false]);
        if (dark && p.level >= 2) things.push([PLANTA.y + 0.004, () => drawCandle(img, time)]);
        // The Planta eléctrica behind the cold room: running, shaking and smoking, while the power's out.
        if (p.generador) things.push([PLANTA.y - 0.5, sprites.generador[p.apagon > 0 && Math.floor(time / 90) % 2 ? 'run' : 'idle'], PLANTA.x + 47, PLANTA.y - 1, false]);
        const [x0, x1] = PLANTA.corral.x;
        const [y0, y1] = PLANTA.corral.y;
        const cx = (x0 + x1) / 2;
        things.push([y0 - 1, sprites.corralBack.idle, cx, y1 + 4, false]);
        things.push([y1 + 4, sprites.corralFront.idle, cx, y1 + 4, false]);
        // Up to 18 hens shown, spread out on a fixed pattern so they don't jump about.
        for (let k = 0; k < Math.min(18, waiting); k++) {
            const x = x0 + 4 + ((k * 23) % (x1 - x0 - 8));
            const y = y0 + 8 + ((k * 7) % (y1 - y0 - 6));
            const frame = frameAt(ANIM.hen, time, k * 517);
            things.push([y, sprites.hen[frame], x, y, k % 3 === 0]);
        }
        for (const hen of world.toPlanta) {
            if (hen.x < cam - 16 || hen.x > cam + viewW + 16) continue;
            const bob = Math.floor(time / 110 + hen.anim) % 2;
            things.push([hen.y, (hen.broiler ? sprites.henWhite : hen.old ? sprites.henOld : sprites.hen).idle, hen.x, hen.y - bob, hen.flip]);
        }
        if (p.sealed > 0) things.push([PLANTA.y + 0.01, () => drawSeal(img)]);
        if (p.carne && p.carneUp) things.push([PLANTA.y + 0.005, () => drawCarne(img)]);
        if (p.candado && p.level >= 2) things.push([PLANTA.y + 0.005, drawCandado]);
        // A meat thief: crouched behind the back fence (a "!" over him), running, filling his sack, running off with it.
        const t = world.ladron;
        if (t) {
            const running = (t.phase === 'run' || t.phase === 'flee') && Math.floor(time / 110) % 2;
            const frame = t.sack?.count ? (running ? 'sackRun' : 'sack') : running ? 'run' : 'idle';
            const bend = t.phase === 'load' && Math.floor(time / 250) % 2 ? 1 : 0;
            things.push([t.y, sprites.ladron[frame], Math.round(t.x), Math.round(t.y) + bend, t.flip]);
            if (t.phase === 'warn') things.push([t.y + 0.01, sprites.alert.idle, Math.round(t.x), t.y - 21 - (Math.floor(time / 250) % 2) * 2, false]);
        }
        // El inspector de sanidad on the road (potrero.js).
        const v = world.inspector;
        if (v) things.push([ROAD_Y, sprites.inspector[v.phase !== 'here' && Math.floor(time / 180) % 2 ? 'walk' : 'idle'], Math.round(v.x), ROAD_Y, v.flip]);
        // The vegans: walking, or chanting in front of the corral (their placards go up and down out of step).
        const vg = world.veganos;
        if (vg) {
            veganSpots(vg).forEach((m, i) => {
                const walking = vg.phase !== 'protest' && Math.floor(time / (vg.run ? 90 : 170) + i) % 2;
                const chant = vg.phase === 'protest' && Math.floor(time / 300 + i * 0.7) % 2;
                things.push([ROAD_Y + i * 0.01, sprites[`vegano${m.look}`][walking ? 'walk' : 'idle'], Math.round(m.x), ROAD_Y - (chant ? 1 : 0), vg.flip]);
            });
        }
        // The hens they let out, running for the back fence.
        for (const hen of world.runaways) {
            const bob = Math.floor(time / 80 + hen.anim) % 2;
            things.push([hen.y, sprites.hen.idle, hen.x, hen.y - bob, false]);
        }
    }

    /**
     * La gallera on El Monte: its building with the pit, the gallos in their
     * cages (empty, waiting, or resting with a bandage), the rival gallero
     * with his gallo under his arm, and a fight: the two gallos in the pit,
     * jumping at each other in turns, feathers flying, the crowd on its feet;
     * in its last moment the loser lies in the sand.
     */
    let galleraOver = null; // { won, until }: the moment after a fight, the winner over the body (`until`: the farm's clock, ms, set at its first frame)
    function drawGallera(time, things) {
        const g = state.gallera;
        if (!g) return;
        const fight = g.fight;
        if (galleraOver && galleraOver.until === null) galleraOver.until = time + 2500;
        if (galleraOver && (fight || time > galleraOver.until)) galleraOver = null;
        const img = sprites[`gallera${g.level}`][fight && Math.floor(time / 220) % 2 ? 'b' : 'idle'];
        things.push([GALLERA.y, img, GALLERA.x, GALLERA.y, false]);
        things.push([GALLERA.y + 0.02, sprites.galleraFront.idle, GALLERA.x, GALLERA.y + 1, false]);
        const { x: cx, y: cy, cols, w, h } = GALLERA.cageAt;
        for (let k = 0; k < galleraDef(state).cages; k++) {
            const gallo = g.gallos[k];
            const look = !gallo || (fight && fight.gallo === k) ? 'empty' : gallo.rest > 0 ? 'rest' : 'full';
            const y = cy - Math.floor(k / cols) * h;
            things.push([cy + (k < cols ? 0 : -0.01), sprites.jaula[look], cx + (k % cols) * w, y, false]);
        }
        const r = GALLERA.rival;
        // The rival at the pit (facing it), or walking up past the cages (a tramposo pours there, facing them).
        const spot = rivalSpot(state);
        if (spot?.phase === 'here') things.push([r.y, sprites.gallero.idle, r.x, r.y, true]);
        else if (spot) {
            const frame = spot.phase === 'pour' ? 'pour' : Math.floor(time / 200) % 2 ? 'walk' : 'idle';
            things.push([spot.y, sprites.gallero[frame], Math.round(spot.x), spot.y, spot.phase === 'pour']);
        }
        // Brayan by the cages: asleep, or up while a gallero walks past them.
        if (g.cuidador) things.push([cy + 0.02, sprites.brayan[spot && spot.phase !== 'here' ? 'awake' : 'idle'], GALLERA.cuidador.x, cy + 1, false]);
        if (!fight && galleraOver) {
            // The fight's over: the winner stands over the loser a moment, then the pit is raked.
            const { won } = galleraOver;
            things.push([GALLERA.y + 0.01, won ? sprites.gallo.idle : sprites.galloDead.idle, GALLERA.x - 8, GALLERA.y - 3, false]);
            things.push([GALLERA.y + 0.011, won ? sprites.galloRivalDead.idle : sprites.galloRival.idle, GALLERA.x + 8, GALLERA.y - 3, true]);
            if (!g.rival) things.push([r.y, sprites.gallero[won ? 'stand' : 'cheer'], r.x, r.y, true]);
        }
        if (!fight) return;
        things.push([r.y, sprites.gallero[Math.floor(time / 300) % 2 ? 'cheer' : 'stand'], r.x, r.y, true]);
        // In the pit: David's gallo on the left facing right, the rival's on the right. They take turns in the air.
        const feet = GALLERA.y - 3;
        const over = fight.t < GALLERA.fight * 0.2;
        const beat = Math.floor(time / 260) % 4;
        const sway = Math.round(Math.sin(time / 180) * 2);
        const mine = over && !fight.win ? sprites.galloDead.idle : sprites.gallo[!over && beat === 1 ? 'jump' : 'idle'];
        const his = over && fight.win ? sprites.galloRivalDead.idle : sprites.galloRival[!over && beat === 3 ? 'jump' : 'idle'];
        const up = (b) => (!over && beat === b ? 4 : 0);
        things.push([GALLERA.y + 0.01, mine, GALLERA.x - 8 + (over ? 0 : sway), feet - up(1), false]);
        things.push([GALLERA.y + 0.011, his, GALLERA.x + 8 - (over ? 0 : sway), feet - up(3), true]);
        if (!over && beat % 2 && Math.floor(time / 130) % 3 === 0) {
            things.push([GALLERA.y + 0.012, () => {
                ctx.fillStyle = Math.floor(time / 90) % 2 ? PALETTE.R : PALETTE.O;
                ctx.fillRect(GALLERA.x + ((Math.floor(time / 70) * 7) % 13) - 6, feet - 12 - (Math.floor(time / 50) % 6), 1, 1);
            }]);
        }
    }

    /** Los policías acostados: two speed bumps across the road, in yellow and black stripes. */
    function drawBumps() {
        for (const bx of SICARIOS.bumps) {
            for (let y = ROAD_Y - 7; y < SCENE_H; y++) {
                ctx.fillStyle = Math.floor((y - ROAD_Y) / 2) % 2 ? PALETTE.k : PALETTE.y;
                ctx.fillRect(bx - 2, y, 5, 1);
            }
            ctx.fillStyle = PALETTE.Y;
            ctx.fillRect(bx + 3, ROAD_Y - 7, 1, SCENE_H - ROAD_Y + 7);
        }
    }

    /** Los sicarios on the road, riding left: both on the moto (the parrillero's arm out just after a round, and a flash), or the driver alone. */
    function drawSicarios(time, things) {
        const m = world.sicarios;
        if (!m) return;
        const bob = Math.floor(time / 80) % 2;
        const shooting = m.riders === 2 && Date.now() - m.fired < 220;
        const frame = m.riders === 1 ? (bob ? 'soloBob' : 'solo') : shooting ? (bob ? 'shootBob' : 'shoot') : bob ? 'bob' : 'idle';
        things.push([ROAD_Y + 0.7, sprites.sicarios[frame], Math.round(m.x), ROAD_Y + 1, true]);
        if (shooting && Date.now() - m.fired < 70) {
            const at = sicarioMuzzle(m);
            things.push([ROAD_Y + 0.71, () => blob(at.x - 2, at.y, 2, PALETTE.y)]);
        }
    }

    /* ---------- los muchachos at the gate ---------- */

    const MUCHACHO = { x: MUCHACHOS.parkX + 43, y: ROAD_Y + 1 }; // the one who shoots, in front of the camioneta's bonnet
    let muchachoAim = null; // { x, until }: he aims at a threat he shoots, for a moment

    /** Their white camioneta parked on the road by the house (from the offer on), one of them by its door, the other in front. During la toma: the raid's camioneta and four of them. */
    function drawMuchachos(things) {
        if (toma) return drawTomaCrew(things);
        const m = state.muchachos;
        if (m?.phase !== 'offer' && m?.phase !== 'on') return;
        const truck = sprites.muchachosTruck.idle;
        things.push([ROAD_Y + 0.4, truck, MUCHACHOS.parkX + truck.width / 2, SCENE_H, false]);
        things.push([ROAD_Y + 0.8, sprites.muchacho.idle, MUCHACHOS.parkX + 18, MUCHACHO.y, true]);
        const aim = muchachoAim && performance.now() < muchachoAim.until ? muchachoAim : null;
        things.push([ROAD_Y + 0.8, sprites.muchacho[aim ? 'aim' : 'idle'], MUCHACHO.x, MUCHACHO.y, aim ? aim.x < MUCHACHO.x : false]);
    }

    /** One of them shoots a threat at (x, y): he aims, a streak from his rifle. */
    function muchachosFire(x, y) {
        muchachoAim = { x, until: performance.now() + 900 };
        const left = x < MUCHACHO.x;
        tracer({ x: MUCHACHO.x + (left ? -8 : 8), y: MUCHACHO.y - 12 }, x, y - 4);
    }

    /* ---------- la toma: the raid at night ---------- */

    // Its timeline in real ms: night falls (with the title), the camioneta drives up, four jump out and shoot, a coop goes up, they drive off, day comes back.
    const TOMA = { dark: 1400, title: [300, 2900], drive: [1800, 3600], shoot: [3800, 8200], kill: 4300, burn: 5800, leave: [8600, 10200], day: [10000, 11600] };
    const TOMA_NIGHT = 0.68; // the night's darkness, at its deepest
    const CREW_X = [MUCHACHOS.parkX + 50, MUCHACHOS.parkX + 64, MUCHACHOS.parkX + 80, MUCHACHOS.parkX + 96]; // where the four stand on the road, shooting into the yard
    let toma = null; // { at, hooks, shots: [{ from, x, y, at }], next, burnt: { x, y } | null, killed, done }
    let burning = []; // coops on fire after la toma: { i, until }

    /**
     * Play la toma over the farm (main.js freezes it): `hooks.shoot()` when
     * the shooting starts (the hens it kills, [{ x, y }]), `hooks.burn()` at
     * the fire (the coop's index, or -1), `hooks.done()` once day is back.
     */
    function playToma(hooks) {
        toma = { at: performance.now(), hooks, shots: [], next: 0, burnt: null, killed: [], done: false };
        panTo(0);
    }

    /** Where the camioneta is (its centre), `ms` into la toma. */
    function tomaTruckX(ms) {
        const park = MUCHACHOS.parkX + 23;
        const [d0, d1] = TOMA.drive;
        const [l0, l1] = TOMA.leave;
        if (ms < d0) return -60;
        if (ms < d1) return -60 + (park + 60) * Math.min(1, (ms - d0) / (d1 - d0)) ** 0.6;
        if (ms < l0) return park;
        return park - (park + 60) * ((ms - l0) / (l1 - l0)) ** 1.6;
    }

    function drawTomaCrew(things) {
        const ms = performance.now() - toma.at;
        const truck = sprites.muchachosTruck[ms > TOMA.drive[0] && ms < TOMA.drive[1] + 200 ? 'b' : 'idle'];
        things.push([ROAD_Y + 0.4, truck, Math.round(tomaTruckX(ms)), SCENE_H, false]);
        if (ms < TOMA.drive[1] + 150 || ms > TOMA.leave[0]) return;
        CREW_X.forEach((x, k) => {
            const firing = ms > TOMA.shoot[0] && ms < TOMA.shoot[1] && toma.shots.some((s) => s.k === k && performance.now() - s.at < 160);
            things.push([ROAD_Y + 0.8, sprites.muchacho[firing || (ms > TOMA.shoot[0] && ms < TOMA.shoot[1]) ? 'aim' : 'idle'], x, ROAD_Y + 1 + (k % 2), false]);
        });
    }

    /** La toma's clock: the shots, the kills, the fire, the end. Then the night over everything, and what glows in it. */
    function drawToma(now, cam) {
        if (!toma) return;
        const ms = now - toma.at;
        if (ms > TOMA.kill && !toma.killed.length) toma.killed = toma.hooks.shoot() || [{}];
        if (ms > TOMA.burn && !toma.burnt) {
            const i = toma.hooks.burn();
            const spot = i >= 0 ? coopSpots(state)[i] : null;
            toma.burnt = spot ? { x: spot.x, y: spot.y - 14 } : { none: true };
            if (spot) {
                explode(spot.x, spot.y - 10);
                burning.push({ i, until: now + 25_000 });
                panTo(Math.max(0, spot.x - viewW * 0.6)); // the fire, and as much of the raid as fits
            }
        }
        if (ms > TOMA.leave[0] && !toma.back) {
            toma.back = true;
            panTo(0); // the camioneta driving off
        }
        // Rifle fire: a shot every ~110 ms from one of the four, into the yard.
        if (ms > TOMA.shoot[0] && ms < TOMA.shoot[1] && now >= toma.next) {
            const k = Math.floor(Math.random() * CREW_X.length);
            const x = 60 + Math.random() * Math.min(260, AREA_W * state.areas.length - 80);
            const y = YARD.top + 6 + Math.random() * (YARD.bottom - YARD.top - 10);
            toma.shots.push({ k, at: now });
            tracer({ x: CREW_X[k] + 8, y: ROAD_Y + 1 - 12 }, x, y);
            toma.next = now + 70 + Math.random() * 90;
            onTomaShot?.();
        }
        toma.shots = toma.shots.filter((s) => now - s.at < 300);
        if (ms > TOMA.day[1] && !toma.done) {
            toma.done = true;
            const { hooks } = toma;
            toma = null;
            hooks.done();
        }
    }

    /** The night over the farm (its depth `a`, 0–1 of TOMA_NIGHT), the house's lit windows, the headlights, the fire's glow. In farm px, after the jungle. */
    function drawNight(now, cam) {
        if (!toma) return;
        const ms = now - toma.at;
        const a = ms < TOMA.dark ? ms / TOMA.dark : ms < TOMA.day[0] ? 1 : Math.max(0, 1 - (ms - TOMA.day[0]) / (TOMA.day[1] - TOMA.day[0]));
        ctx.fillStyle = `rgba(10, 14, 46, ${TOMA_NIGHT * a})`;
        ctx.fillRect(0, -skyTop, viewW, SCENE_H + skyTop + front);
        ctx.save();
        ctx.translate(-cam, 0);
        // The house's windows: somebody's home.
        ctx.globalAlpha = a;
        ctx.fillStyle = PALETTE.o;
        for (const x of [21, 52]) ctx.fillRect(x, 73, 7, 7);
        ctx.fillStyle = PALETTE.n;
        for (const x of [21, 52]) ctx.fillRect(x + 3, 73, 1, 7);
        // The headlights: a cone up the road ahead of the camioneta.
        const tx = tomaTruckX(ms);
        if (tx > -58) {
            const going = ms > TOMA.leave[0];
            const nose = going ? tx - 23 : tx + 23;
            const dir = going ? -1 : 1;
            ctx.globalAlpha = 0.28 * a;
            ctx.fillStyle = '#FFF1B0';
            ctx.beginPath();
            ctx.moveTo(nose, ROAD_Y - 9);
            ctx.lineTo(nose + dir * 110, ROAD_Y - 20);
            ctx.lineTo(nose + dir * 110, ROAD_Y + 10);
            ctx.lineTo(nose, ROAD_Y - 6);
            ctx.fill();
            ctx.globalAlpha = a;
            ctx.fillStyle = PALETTE.o;
            ctx.fillRect(nose - (going ? 0 : 1), ROAD_Y - 9, 2, 2);
        }
        // The fire glows through the dark.
        for (const b of burning) {
            const spot = coopSpots(state)[b.i];
            if (!spot) continue;
            ctx.globalAlpha = 0.25 * a * (0.8 + 0.2 * Math.sin(now / 60));
            blob(spot.x, spot.y - 14, 46, PALETTE.Y);
        }
        ctx.globalAlpha = 1;
        // Muzzle flashes, bright in the night.
        for (const s of toma.shots) if (now - s.at < 70) blob(CREW_X[s.k] + 9, ROAD_Y + 1 - 12, 4, PALETTE.y);
        ctx.restore();
        // "Esa noche…"
        const [t0, t1] = TOMA.title;
        if (ms > t0 && ms < t1) {
            const p = (ms - t0) / (t1 - t0);
            ctx.globalAlpha = Math.min(1, p * 4, (1 - p) * 4);
            ctx.fillStyle = PALETTE.c;
            ctx.font = '16px "Pixelify Sans", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(tomaTitle, viewW / 2, 40);
            ctx.textAlign = 'start';
            ctx.globalAlpha = 1;
        }
    }

    /** A coop on fire after la toma: flames along its roof and smoke, dying down. */
    function drawBurning(now) {
        burning = burning.filter((b) => b.until > now);
        for (const b of burning) {
            const spot = coopSpots(state)[b.i];
            const coop = state.coops[b.i];
            if (!spot || !coop) continue;
            const img = sprites[COOP_LEVELS[coop.level].sprite].idle;
            const top = spot.y - img.height + 4;
            const left = (b.until - now) / 25_000;
            const span = img.width - 8;
            const flames = Math.ceil(left * (Math.floor(span / 7) + 1));
            for (let k = 0; k < flames; k++) {
                const fx = spot.x - span / 2 + k * 7 + Math.sin(now / 90 + k * 2) * 1.5;
                const h = 5 + ((Math.floor(now / 80) + k * 3) % 5);
                blob(fx, top - h / 2, 5, PALETTE.r);
                blob(fx, top - 1 - h / 2, 4, PALETTE.Y);
                blob(fx, top - h, 2, PALETTE.y);
            }
            for (let k = 0; k < 5; k++) {
                const p = (now / 2200 + k / 5) % 1;
                ctx.globalAlpha = 0.6 * (1 - p) * Math.min(1, left * 2);
                blob(spot.x - span / 3 + (k * span) / 7 + Math.sin(p * 5 + k) * 4, top - 8 - p * 50, 6 + Math.round(p * 8), PALETTE.A);
            }
            ctx.globalAlpha = 1;
        }
    }

    let tomaTitle = '';
    let onTomaShot = null;

    /** True if a tap (world px) is on la gallera, its cages or the rival gallero. */
    function galleraAt(x, y) {
        const g = state.gallera;
        if (!g) return false;
        const img = sprites[`gallera${g.level}`].idle;
        if (Math.abs(x - GALLERA.x) <= img.width / 2 + 2 && y <= GALLERA.y + 4 && y >= GALLERA.y - img.height) return true;
        const { x: cx, y: cy, cols, w, h } = GALLERA.cageAt;
        const rows = Math.ceil(galleraDef(state).cages / cols);
        if (x >= cx - w / 2 - 2 && x <= cx + (cols - 0.5) * w + 2 && y <= cy + 3 && y >= cy - rows * h - 2) return true;
        const r = GALLERA.rival;
        return (!!g.rival || !!g.fight) && Math.abs(x - r.x) <= 9 && y <= r.y + 3 && y >= r.y - 21;
    }

    /** A sprite in the dark (an apagón): a darkened copy, made once. */
    const darkCopies = new WeakMap();
    function darkened(img) {
        let copy = darkCopies.get(img);
        if (copy) return copy;
        const { canvas, ctx: c } = makeCanvas(img.width, img.height, 1);
        copy = canvas;
        c.drawImage(img, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = 'rgba(20, 16, 40, 0.5)';
        c.fillRect(0, 0, img.width, img.height);
        darkCopies.set(img, copy);
        return copy;
    }

    /** A candle in the line building's window (its sprite `img`), flickering. */
    function drawCandle(img, time) {
        const left = Math.round(PLANTA.x - img.width / 2) + 1;
        const x = left + 36;
        const y = PLANTA.y - 15; // the window's sill: its bottom row is 13 px over the feet
        ctx.fillStyle = PALETTE.W;
        ctx.fillRect(x, y, 1, 2);
        ctx.fillStyle = Math.floor(time / 140) % 3 ? PALETTE.o : PALETTE.O;
        ctx.fillRect(x, y - 2 + (Math.floor(time / 200) % 2), 1, 2);
    }

    /** David's carné on la planta (its sprite `img`): a framed certificate with a photo and a stamp. */
    function drawCarne(img) {
        const building = state.planta.level >= 2; // under the window; on the stands before, it hangs from the tarp
        const x = Math.round(PLANTA.x - img.width / 2) + (building ? 30 : 4);
        const y = PLANTA.y - (building ? 10 : img.height - 7);
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(x, y, 8, 6);
        ctx.fillStyle = PALETTE.W;
        ctx.fillRect(x + 1, y + 1, 6, 4);
        ctx.fillStyle = PALETTE.A;
        ctx.fillRect(x + 2, y + 2, 1, 2);
        ctx.fillStyle = PALETTE.o;
        ctx.fillRect(x + 5, y + 3, 1, 1);
    }

    /** La planta's Candado: a brass padlock on a chain across the cold room's door. */
    function drawCandado() {
        const x = COLD_DOOR.x - 1;
        const y = PLANTA.y - 8;
        ctx.fillStyle = PALETTE.A;
        ctx.fillRect(x - 6, y, 13, 1);
        ctx.fillRect(x - 1, y - 2, 3, 1);
        ctx.fillRect(x - 1, y - 2, 1, 3);
        ctx.fillRect(x + 1, y - 2, 1, 3);
        ctx.fillStyle = PALETTE.O;
        ctx.fillRect(x - 2, y + 1, 5, 4);
        ctx.fillStyle = PALETTE.o;
        ctx.fillRect(x - 1, y + 1, 2, 1);
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(x, y + 3, 1, 1);
    }

    /** The inspector's seal over la planta (its sprite `img`): yellow-and-black tape in a cross, and a white notice in the middle. */
    function drawSeal(img) {
        const left = Math.round(PLANTA.x - img.width / 2) + 3;
        const right = left + img.width - 7;
        const top = PLANTA.y - img.height + Math.min(14, Math.round(img.height / 3));
        const bottom = PLANTA.y - 3;
        for (const [x0, y0, x1, y1] of [[left, top, right, bottom], [left, bottom, right, top]]) {
            const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
            for (let i = 0; i <= n; i++) {
                ctx.fillStyle = Math.floor(i / 3) % 2 ? PALETTE.k : PALETTE.y;
                ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 2);
            }
        }
        const cx = Math.round(PLANTA.x);
        const cy = Math.round((top + bottom) / 2);
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(cx - 5, cy - 4, 10, 8);
        ctx.fillStyle = PALETTE.W;
        ctx.fillRect(cx - 4, cy - 3, 8, 6);
        ctx.fillStyle = PALETTE.r;
        ctx.fillRect(cx - 3, cy - 2, 6, 1);
        ctx.fillRect(cx - 3, cy, 4, 1);
    }

    /** True if a tap (world px) is on la planta, once it's built. */
    function plantaAt(x, y) {
        if (!state.planta) return false;
        const img = sprites[`planta${state.planta.level}`].idle;
        return Math.abs(x - PLANTA.x) <= img.width / 2 + 2 && y <= PLANTA.y + 4 && y >= PLANTA.y - img.height;
    }

    /** True if world x is on screen. */
    const onScreen = (x) => x > camX - 20 && x < camX + viewW + 20;

    /* ---------- drawing ---------- */

    function draw(time, dt) {
        // Camera physics: glide to target, or coast after a flick.
        if (target !== null) {
            camX += (target - camX) * Math.min(1, dt * 8);
            if (Math.abs(target - camX) < 0.5) {
                camX = target;
                target = null;
            }
        } else if (!drag && Math.abs(velocity) > 1) {
            camX += velocity * dt;
            velocity *= Math.exp(-dt * 5);
        }
        clampCamera();
        const cam = Math.round(camX);

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(sky, 0, 0);
        // Everything else is drawn in farm coordinates, under the extra sky.
        ctx.translate(0, skyTop);
        if (skyTop > 12) {
            drawClouds(ctx, viewW, cam * 0.03, skyTop, time);
            drawRange(ctx, viewW, cam * 0.05, skyTop);
        }
        drawMountains(ctx, viewW, cam * 0.1);
        drawHills(ctx, sprites, viewW, cam * 0.35);
        ctx.drawImage(ground, cam, 0, viewW, SCENE_H, 0, 0, viewW, SCENE_H);
        if (road) ctx.drawImage(road, cam, 0, viewW, front, 0, SCENE_H, viewW, front);

        const slots = coopSpots(state);
        ctx.save();
        ctx.translate(-cam, 0);
        // Coops, hens and eggs, sorted by their feet so nearer things overlap farther ones.
        const things = [];
        if (state.belt) drawBelt(time, slots, things);
        state.coops.forEach((coop, i) => {
            const img = coopSprite(coop);
            const { x, y } = slots[i];
            things.push([y - 0.5, img, x, y, false]);
            if (coop.addons.includes('flag')) things.push([y - 0.4, sprites.flag.idle, x + img.width / 2 - 8, y - img.height + 3, false]);
            addons(coop, i, img, x, y, time, things);
            // Roll-out nests: the tray by the door, filling up.
            const cap = trayCap(coop);
            if (cap) {
                const fill = !coop.tray ? 'empty' : coop.tray < cap / 2 ? 'some' : 'full';
                things.push([y + 4, sprites.tray[fill], x + COOP_LEVELS[coop.level].door, y + 5, false]);
            }
        });
        // La incubadora, in front of the house's left wall: its light blinks.
        if (state.incubator) {
            const level = Math.min(2, state.incubator.level);
            const lit = !powerOut(state) && Math.floor(time / 700) % 4; // dark in an apagón
            things.push([INCUBATOR_SPOT.y, sprites[`incubator${level}`][lit ? 'idle' : 'b'], INCUBATOR_SPOT.x - (level === 2 ? 6 : 0), INCUBATOR_SPOT.y, false]);
        }
        // Where the basket's eggs wait: la canasta, then el huacal, filling up; from the third level a
        // storeroom against the house too, and at the fourth a cold room with its fan turning.
        const fill = !state.eggs ? 'empty' : state.eggs < basketCap(state) / 2 ? 'some' : 'full';
        things.push([BASKET_SPOT.y, sprites[state.basket ? 'huacal' : 'canasta'][fill], BASKET_SPOT.x, BASKET_SPOT.y, false]);
        if (state.basket >= 3) things.push([ROOM_SPOT.y, sprites.coldroom[!powerOut(state) && Math.floor(time / 120) % 2 ? 'b' : 'idle'], ROOM_SPOT.x, ROOM_SPOT.y, false]);
        else if (state.basket === 2) things.push([ROOM_SPOT.y, sprites.storeroom.idle, ROOM_SPOT.x, ROOM_SPOT.y, false]);
        // The feed sacks against the house: none when the feed's gone, three with 3 minutes or more left.
        const left = state.feed / Math.max(1e-9, feedPerSecond(state));
        const sacks = state.feed <= 0 ? 0 : left < 60 ? 1 : left < 180 ? 2 : 3;
        [[-4, 0], [4, 0], [0, -5]].slice(0, sacks).forEach(([dx, dy], k) => {
            things.push([FEED_SPOT.y + k * 0.01, sprites.sack.idle, FEED_SPOT.x + dx, FEED_SPOT.y + dy, false]);
        });
        drawMoto(time, things);
        drawPlanta(time, cam, things);
        drawGallera(time, things);
        const homes = housing(state);
        const old = oldHens(state);
        const plucked = !!state.planta?.desplume;
        const cold = naked(state);
        world.hens.forEach((hen, i) => {
            if (hen.mode === 'inside' || hen.x < cam - 16 || hen.x > cam + viewW + 16) return;
            let frame = hen.mode === 'sit' ? 'sit' : frameAt(ANIM.hen, time, hen.anim);
            let bob = 0;
            if (hen.mode === 'eat') frame = Math.floor(time / 170 + hen.anim) % 2 ? 'peck' : 'idle';
            if (hen.mode === 'walk' || hen.mode === 'toNest' || hen.mode === 'toFood') {
                frame = 'idle';
                bob = Math.floor(time / 140 + hen.anim) % 2;
            }
            // Sick (disease.js): grey, and swaying from side to side. Plucked alive: pink, and shivering without a ruana.
            let sway = hen.sick ? Math.round(Math.sin(time / 220 + hen.anim)) : 0;
            if (cold && !hen.sick) sway = Math.floor(time / 60 + hen.anim * 7) % 2;
            const look = hen.sick ? sprites.henSick : plucked ? (state.planta.ruanas ? sprites.henRuana : sprites.henNaked) : i < old ? sprites.henOld : sprites.hen;
            things.push([hen.y, look[frame], hen.x + sway, hen.y - bob, hen.flip]);
            // No seat in a coop: a bobbing "?" over her head.
            if (homes[i] < 0) things.push([hen.y + 0.01, sprites.question.idle, hen.x, hen.y - 16 - (Math.floor(time / 400) % 2), false]);
        });
        // Pollitos growing up in front of the house (la incubadora).
        for (const chick of world.chicks || []) {
            const hop = chick.moving && Math.floor(time / 120 + chick.anim) % 2;
            things.push([chick.y, sprites.chick[hop ? 'hop' : 'idle'], chick.x, chick.y, chick.flip]);
        }
        for (const w of world.workers) {
            if (w.x < cam - 16 || w.x > cam + viewW + 16) continue;
            const frames = sprites[w.sprite];
            const broken = w.id === 'robot' && state.robotBroken;
            if (w.mode === 'zapped' && frames.zapped) {
                // Flat on the grass after his own taser, twitching.
                things.push([w.y, frames.zapped, w.x + (Math.floor(time / 90) % 2), w.y, w.flip]);
                continue;
            }
            const running = w.mode === 'taser';
            const frame = broken ? 'broken' : w.mode === 'phone' ? 'phone' : (w.mode === 'walk' || running) && Math.floor(time / (running ? 90 : 160) + w.anim) % 2 ? 'walk' : 'idle';
            things.push([w.y, frames[frame], w.x, w.y, w.flip]);
            helperPerks(w, frame, time, things);
        }
        if (hasPerk(state, 'puerta') && state.workers.includes('sobrino')) things.push([SIGN_SPOT.y, sprites.signHuevos.idle, SIGN_SPOT.x, SIGN_SPOT.y, false]);
        const buyer = state.buyer;
        if (buyer.phase !== 'away') {
            const walking = buyer.phase !== 'here';
            const frame = walking && Math.floor(time / 180) % 2 ? 'walk' : 'idle';
            things.push([ROAD_Y, sprites.vecina[frame], Math.round(buyer.x), ROAD_Y, buyer.phase === 'leaving']);
        }
        if (world.vacuna) {
            const frame = world.vacuna.phase !== 'here' && Math.floor(time / 180) % 2 ? 'walk' : 'idle';
            things.push([ROAD_Y, sprites.vacuna[frame], Math.round(world.vacuna.x), ROAD_Y, world.vacuna.phase === 'leaving']);
        }
        if (world.family) {
            const frame = world.family.phase !== 'here' && Math.floor(time / 180) % 2 ? 'walk' : 'idle';
            things.push([ROAD_Y, sprites.hermana[frame], Math.round(world.family.x), ROAD_Y, world.family.flip]);
        }
        if (world.mensajero) {
            const frame = Math.floor(time / 120) % 2 ? 'ride' : 'idle';
            things.push([ROAD_Y, sprites.mensajero[frame], Math.round(world.mensajero.x), ROAD_Y, world.mensajero.flip]);
        }
        if (world.police) {
            const frame = world.police.phase !== 'here' && Math.floor(time / 180) % 2 ? 'walk' : 'idle';
            things.push([ROAD_Y, sprites.police[frame], Math.round(world.police.x), ROAD_Y, world.police.flip]);
        }
        if (world.chiva) {
            // Bumpy road: the body bobs while driving, and rests while loading.
            const frame = world.chiva.phase !== 'loading' && Math.floor(time / 120) % 2 ? 'bob' : 'idle';
            things.push([ROAD_Y + 1, sprites.chiva[frame], Math.round(world.chiva.x), SCENE_H, false]);
        }
        // The other buyers' pickups: Don Chepe's tricycle, the súper's truck, the plant's tanker, the meat buyers.
        for (const def of CHANNELS) {
            const visit = def.visit && roadVisit(world, def);
            if (!visit) continue;
            const frames = sprites[def.id];
            const leaving = visit.phase === 'leaving';
            const moving = visit.phase !== 'here' && Math.floor(time / (def.id === 'tienda' ? 200 : 120)) % 2;
            if (!frames.left) {
                // No lettering to keep the right way round (the tricycle, the motocarro): mirrored for the drive back.
                things.push([ROAD_Y, moving ? frames.b : frames.idle, Math.round(visit.x), SCENE_H, leaving]);
                continue;
            }
            // The trucks have their own left-facing frames, so the lettering isn't mirrored.
            const frame = leaving ? (moving ? 'leftBob' : 'left') : moving ? 'bob' : 'idle';
            things.push([ROAD_Y + 0.5, frames[frame], Math.round(visit.x), SCENE_H, false]);
        }
        for (const w of world.wrecks) things.push([ROAD_Y + 1, sprites[`${w.kind}Wreck`].idle, Math.round(w.x), SCENE_H, false]);
        drawThreats(time, cam, things);
        // La torre, with Don Efraín behind its railing: aiming, holding the rifle, or asleep.
        if (state.guard) {
            const aim = world.aim && aimPoint(world, world.aim.target);
            const frame = state.guard.asleep ? 'sleep' : aim ? 'aim' : 'idle';
            things.push([GUARD.y, sprites.tower.idle, GUARD.x, GUARD.y, false]);
            // His body is on the back half of the sprite: shift it so he stands in the middle of the cabin.
            const face = aim ? facing(aim.x) : 1;
            things.push([GUARD.y + 0.01, sprites.guard[frame], GUARD.x + face * 4, GUARD.y - 30, face < 0]);
        }
        if (hasDefence(state, 'camaras') || hasDefence(state, 'palanca')) things.push([GATE_POST.y, () => drawGatePost(time)]);
        if (hasDefence(state, 'policias')) things.push([ROAD_Y - 8, drawBumps]);
        drawSicarios(time, things);
        drawMuchachos(things);
        // A boost in the yard: it bobs, and blinks in its last seconds.
        const b = world.boost;
        if (b && !(b.life < 5 && Math.floor(time / 150) % 2)) {
            const img = sprites[b.id][Math.floor(time / 300) % 2 ? 'b' : 'idle'];
            things.push([b.y, img, b.x, b.y - (Math.floor(time / 400) % 2), false]);
        }
        const now = performance.now();
        for (const egg of state.groundEggs) {
            if (egg.x < cam - 8 || egg.x > cam + viewW + 8) continue;
            // Blink when it's about to go bad.
            if (egg.age > EGG.spoilAfter - EGG.spoilWarn && Math.floor(time / 150) % 2) continue;
            const age = now - (egg.born || 0);
            const hop = age < 350 ? Math.round(Math.sin((age / 350) * Math.PI) * 5) : 0;
            things.push([egg.y - 0.1, egg.gold ? sprites.goldenEgg.idle : sprites.egg.idle, egg.x, egg.y - hop, false]);
        }
        things.sort((a, b) => a[0] - b[0]);
        // A thing is a sprite, or a function that paints itself (a coop's add-ons).
        for (const [, img, x, y, flip] of things) {
            if (typeof img === 'function') img();
            else drawSprite(ctx, img, x, y, flip);
        }
        drawBrokenRobot(now);
        drawZapped(now);
        drawZaps(now);
        drawWreck(now);
        drawGuard(time, now);
        drawSparks(time);
        drawBlasts(now);
        drawBooms(now);
        drawPlacing(time);
        drawGallinazo(time);
        drawBurning(now);
        drawToma(now, cam);
        ctx.restore();
        // The jungle in front, over the bottom of the road.
        if (jungle) ctx.drawImage(jungle, Math.round(cam * FRONT_PARALLAX), 0, viewW, jungle.height, 0, SCENE_H + front - jungle.height, viewW, jungle.height);
        drawNight(now, cam);
        // The blast's flash over the whole farm (longer for the chiva), and the shake.
        const since = now - (blasts.at(-1)?.at ?? -Infinity);
        const boomSince = now - (booms.at(-1)?.at ?? -Infinity);
        const flash = boomSince < 300 ? 0.85 * (1 - boomSince / 300) : since < 120 ? 0.55 * (1 - since / 120) : 0;
        if (flash > 0) {
            ctx.globalAlpha = flash;
            ctx.fillStyle = PALETTE.W;
            ctx.fillRect(0, -skyTop, viewW, SCENE_H + skyTop + front);
            ctx.globalAlpha = 1;
        }
        const shaking = now - shakeAt < shakeFor;
        const amp = shakePx * (1 - (now - shakeAt) / shakeFor);
        canvas.style.transform = shaking ? `translate(${Math.round((Math.random() - 0.5) * 2 * amp)}px, ${Math.round((Math.random() - 0.5) * 2 * amp)}px)` : '';

        updateOverlay();
    }

    /**
     * A coop's add-ons, at its level's ADDON_SPOTS: wood shavings spilling on
     * the ground in front, the Virgen sticker on the wall, perches with
     * sleeping hens through the windows, the bombillo glowing over the door,
     * and the radio in front with notes rising from it.
     */
    function addons(coop, i, img, x, y, time, things) {
        const spot = ADDON_SPOTS[coop.level];
        const has = (id) => coop.addons.includes(id);
        const ox = Math.round(x - img.width / 2) + 1; // the sprite's own pixel (0, 0)
        const oy = y - img.height + 1;
        const dot = (px, py, w, h, color) => {
            ctx.fillStyle = color;
            ctx.fillRect(px, py, w, h);
        };
        if (has('straw')) {
            // On the ground: drawn just before the coop, so its outline goes over the shavings.
            things.push([y - 0.6, () => {
                const colors = [PALETTE.w, PALETTE.e, PALETTE.w, PALETTE.o, PALETTE.L];
                for (const [from, to] of spot.straw) {
                    for (let c = from; c <= to; c++) {
                        const k = c * 7 + i * 3;
                        // A low heap: two rows, a third in the middle, and a few loose curls in front.
                        const edge = Math.min(c - from, to - c);
                        dot(ox + c, y, 1, 1, colors[k % 5]);
                        dot(ox + c, y - 1, 1, 1, colors[(k + 2) % 5]);
                        if (edge > 0 && k % 3) dot(ox + c, y - 2, 1, 1, colors[(k + 4) % 5]);
                        if (k % 4 === 1) dot(ox + c, y + 2, 1, 1, PALETTE.w);
                    }
                }
            }]);
        }
        things.push([y - 0.45, () => {
            if (has('perch') && spot.perches) {
                for (const [left, right, row] of spot.perches) {
                    dot(ox + left, oy + row, right - left + 1, 1, PALETTE.L);
                    for (let c = left; c < right; c += 4) {
                        dot(ox + c, oy + row - 1, 2, 1, PALETTE.w);
                        dot(ox + c + 1, oy + row - 2, 1, 1, PALETTE.r);
                    }
                }
            }
            if (has('virgen')) drawSprite(ctx, sprites.virgen.idle, ox + spot.virgen[0] + 2.5, oy + spot.virgen[1] + 6);
            if (has('lamp') && spot.lamp) {
                const [c, row] = spot.lamp;
                const bulb = sprites.bulb.idle;
                drawSprite(ctx, bulb, ox + c, oy + row + bulb.height);
                // The glow: steady, with a flicker now and then.
                ctx.globalAlpha = Math.floor(time / 90 + i * 7) % 37 ? 0.22 : 0.08;
                disc(ox + c, oy + row + 3, 5, PALETTE.o);
                ctx.globalAlpha = 1;
            }
        }]);
        if (has('radio') && spot.radio) {
            const rx = ox + spot.radio[0];
            const ry = y + spot.radio[1];
            things.push([ry, sprites.radio.idle, rx, ry, false]);
            // A note rising from it every 1.4 s, swaying and fading.
            const p = (time / 1400 + i * 0.37) % 1;
            things.push([ry + 0.01, () => {
                ctx.globalAlpha = 1 - p;
                drawSprite(ctx, sprites.note.idle, rx + 2 + Math.round(Math.sin(p * 6) * 2), ry - 8 - Math.round(p * 12));
                ctx.globalAlpha = 1;
            }]);
        }
    }

    /**
     * What a helper's perks look like. The sobrino and the primos: the bucket
     * in his hand (put down while he's on his phone), dust behind him when
     * he's had his lunch, and no signal on his phone with no phone plan. The
     * robot: a glint running over its oiled head, and the second gripper's
     * pincers on its arms.
     */
    function helperPerks(w, frame, time, things) {
        const def = workerDef(w.id);
        const has = (id) => hasPerk(state, id) && perkDef(id).worker === (def.family || w.id);
        const img = sprites[w.sprite].idle;
        const left = Math.round(w.x - img.width / 2);
        const top = Math.round(w.y) - img.height;
        const dir = w.flip ? -1 : 1;
        if (has('balde')) {
            // In his hand: the sprite's column 9, row 9 (mirrored when he faces left).
            if (frame === 'phone') things.push([w.y - 0.01, sprites.balde.idle, left + (w.flip ? -2 : 16), w.y, false]);
            else things.push([w.y + 0.01, sprites.balde.idle, left + (w.flip ? 3.5 : 10.5), w.y - 2, false]);
        }
        if (has('almuerzo') && w.mode === 'walk') {
            things.push([w.y - 0.02, () => {
                for (let k = 0; k < 2; k++) {
                    const p = (time / 320 + k / 2) % 1;
                    ctx.globalAlpha = 0.8 * (1 - p);
                    blob(w.x - dir * (5 + p * 6), w.y - 1 - p * 3, 2 + p * 2, PALETTE.e);
                }
                ctx.globalAlpha = 1;
            }]);
        }
        if (has('datos') && frame === 'phone' && Math.floor(time / 500) % 3) {
            things.push([w.y + 0.02, sprites.noSignal.idle, Math.round(w.x), top - 1, false]);
        }
        if (has('aceite') && !state.robotBroken) {
            // Every 2.4 s, for a moment, a glint runs across the top of its head.
            const p = (time / 2400 + w.anim) % 1;
            if (p < 0.2) {
                things.push([w.y + 0.02, () => {
                    const gx = left + 5 + Math.round((p / 0.2) * 6);
                    ctx.fillStyle = PALETTE.W;
                    ctx.fillRect(gx, top + 3, 1, 3);
                    ctx.fillRect(gx - 1, top + 4, 3, 1);
                }]);
            }
        }
        if (has('pinza')) {
            // Open pincers at the end of both arms (the sprite's columns 0 and 13, under row 12).
            things.push([w.y + 0.01, () => {
                for (const c of [0, 13]) {
                    const px = left + 1 + c;
                    ctx.fillStyle = PALETTE.k;
                    ctx.fillRect(px - 2, top + 14, 5, 4);
                    ctx.fillStyle = PALETTE.a;
                    ctx.fillRect(px - 1, top + 14, 3, 1);
                    ctx.fillRect(px - 1, top + 15, 1, 2);
                    ctx.fillRect(px + 1, top + 15, 1, 2);
                    ctx.fillStyle = PALETTE.k;
                    ctx.fillRect(px, top + 15, 1, 2);
                }
            }]);
        }
    }

    /**
     * Memorial crosses by the fence, bodies in the yard, the pets, and the
     * threat: behind the fence under a red "!" while it lurks, running once it's in.
     */
    function drawThreats(time, cam, things) {
        const visible = (x) => x > cam - 16 && x < cam + viewW + 16;
        state.memorials.forEach((m, i) => {
            if (visible(m.x)) things.push([YARD.top - 1, sprites.cross[Math.floor(time / 300 + i) % 2 ? 'a' : 'b'], m.x, YARD.top - 1, false]);
        });
        for (const c of world.corpses) {
            // A hen is eaten in three steps: whole, half, bones. A shot zorro, chucha or man: whole, then bones.
            const left = c.time / THREATS.corpse;
            const frame = left > 2 / 3 ? 'idle' : left > 1 / 3 ? 'half' : 'bones';
            const img = c.kind && frame !== 'bones' ? sprites[`${c.kind}Dead`].idle : sprites.henDead[frame];
            things.push([c.y - 0.3, sprites.blood.idle, c.x, c.y + 1, c.flip]);
            things.push([c.y - 0.2, img, c.x, c.y, c.flip]);
        }
        for (const pet of world.pets) {
            if (pet.hidden) continue; // zapped: sulking under the house
            const frame = pet.mode === 'run' && Math.floor(time / 120) % 2 ? 'run' : 'idle';
            things.push([pet.y, sprites[pet.kind][frame], pet.x, pet.y - (pet.mode === 'bark' && Math.floor(time / 150) % 2 ? 1 : 0), pet.flip]);
        }
        const t = world.threat;
        if (!t || !visible(t.x)) return;
        const frames = sprites[t.kind];
        if (t.phase === 'warn') {
            // Crouched behind the fence, looking at the yard.
            const img = frames.idle;
            things.push([t.y, img, t.x, t.y, false]);
            things.push([t.y + 0.01, sprites.alert.idle, t.x, t.y - img.height - 2 - (Math.floor(time / 250) % 2) * 2, false]);
            return;
        }
        const frame = Math.floor(time / 110) % 2 ? 'run' : 'idle';
        things.push([t.y, frames[frame], t.x, t.y, t.flip]);
    }

    /**
     * The gallinazo (disease.js), above everything: wings flapping now and
     * then between glides, and its shadow sliding over the yard while it circles.
     */
    function drawGallinazo(time) {
        const d = world.disease;
        if (!d || d.phase === 'outbreak') return;
        if (d.phase === 'omen') {
            ctx.globalAlpha = 0.25;
            ctx.fillStyle = PALETTE.k;
            ctx.beginPath();
            ctx.ellipse(Math.round(d.x), SHADOW_Y, 7, 2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }
        const flap = d.phase === 'leaving' ? Math.floor(time / 120) % 2 : Math.floor(time / 1600) % 3 === 0 && Math.floor(time / 200) % 2;
        const img = sprites.gallinazo[flap ? 'down' : 'up'];
        drawSprite(ctx, img, Math.round(d.x), Math.round(d.y) + img.height / 2, d.flip);
    }

    /**
     * The conveyor belt: from the last coop to the house, on the ground under
     * everything else. Its rollers turn and eggs ride it while it's busy; the
     * eggs go into `things`, so they pass in front of the trays.
     */
    function drawBelt(time, slots, things) {
        const end = Math.max(...slots.map((s) => s.x)) + 24;
        const busy = world.beltBusy > 0;
        const shift = busy ? Math.floor(time / 40) : 0; // px moved, towards the house
        ctx.fillStyle = PALETTE.k;
        ctx.fillRect(BELT_START, BELT_Y, end - BELT_START, 5);
        ctx.fillStyle = PALETTE.n;
        ctx.fillRect(BELT_START, BELT_Y + 1, end - BELT_START, 3);
        ctx.fillStyle = PALETTE.U;
        for (let x = BELT_START + ((shift % 6) + 6) % 6; x < end; x += 6) ctx.fillRect(end - (x - BELT_START), BELT_Y + 2, 2, 1);
        ctx.fillStyle = PALETTE.e;
        ctx.fillRect(BELT_START - 3, BELT_Y - 1, 3, 7); // the end post by the house
        if (!busy) return;
        for (let x = end - (shift % 22); x > BELT_START + 4; x -= 22) things.push([BELT_Y, sprites.egg.idle, x, BELT_Y + 2, false]);
    }

    const coopSprite = (coop) => sprites[COOP_LEVELS[coop.level].sprite].idle;

    /* ---------- placing a new coop: the free slots light up ---------- */

    let placing = null; // slot indices (into coopSlots) to choose from, while a coop is being placed

    /** A free slot's frame: the size of the biggest coop it fits, standing on its spot. */
    function slotBox(slot) {
        const img = slot.big ? sprites.galponModern.idle : sprites.coopBig.idle;
        return { left: Math.round(slot.x - img.width / 2), top: slot.y - img.height, w: img.width, h: img.height };
    }

    /** Pulsing frames with a plus over every free slot. */
    function drawPlacing(time) {
        if (!placing) return;
        const slots = coopSlots(state);
        const on = Math.floor(time / 400) % 2;
        for (const i of placing) {
            const { left, top, w, h } = slotBox(slots[i]);
            ctx.fillStyle = on ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.2)';
            ctx.fillRect(left, top, w, h);
            ctx.fillStyle = PALETTE.y;
            ctx.fillRect(left, top, w, 1);
            ctx.fillRect(left, top + h - 1, w, 1);
            ctx.fillRect(left, top, 1, h);
            ctx.fillRect(left + w - 1, top, 1, h);
            const cx = left + Math.floor(w / 2);
            const cy = top + Math.floor(h / 2);
            ctx.fillStyle = PALETTE.k;
            ctx.fillRect(cx - 5, cy - 2, 11, 5);
            ctx.fillRect(cx - 2, cy - 5, 5, 11);
            ctx.fillStyle = PALETTE.y;
            ctx.fillRect(cx - 4, cy - 1, 9, 3);
            ctx.fillRect(cx - 1, cy - 4, 3, 9);
        }
    }

    /** The free slot under a tap (world px) while placing, or -1. */
    function slotAt(x, y) {
        if (!placing) return -1;
        const slots = coopSlots(state);
        return placing.find((i) => {
            const { left, top, w, h } = slotBox(slots[i]);
            return x >= left - 4 && x <= left + w + 4 && y >= top - 4 && y <= top + h + 8;
        }) ?? -1;
    }

    /** Index of the coop drawn under a tap (world px), or -1. */
    function coopAt(x, y) {
        const slots = coopSpots(state);
        return state.coops.findIndex((coop, i) => {
            const img = coopSprite(coop);
            return Math.abs(x - slots[i].x) <= img.width / 2 && y <= slots[i].y && y >= slots[i].y - img.height;
        });
    }

    /** True if a tap (world px) is on la incubadora, once it's bought. */
    function incubatorAt(x, y) {
        if (!state.incubator) return false;
        const level = Math.min(2, state.incubator.level);
        const img = sprites[`incubator${level}`].idle;
        const left = INCUBATOR_SPOT.x - (level === 2 ? 6 : 0) - img.width / 2;
        return x >= left - 2 && x <= left + img.width + 2 && y <= INCUBATOR_SPOT.y + 3 && y >= INCUBATOR_SPOT.y - img.height - 2;
    }

    /** True if a tap (world px) is on the basket, or on the room behind it from the cuarto de huevos on. */
    function basketAt(x, y) {
        const near = (spot, img) => Math.abs(x - spot.x) <= img.width / 2 + 2 && y <= spot.y + 3 && y >= spot.y - img.height - 2;
        if (near(BASKET_SPOT, sprites[state.basket ? 'huacal' : 'canasta'].full)) return true;
        if (state.basket >= 3) return near(ROOM_SPOT, sprites.coldroom.idle);
        return state.basket === 2 && near(ROOM_SPOT, sprites.storeroom.idle);
    }

    /** True if a tap (world px) is on la torre, once it's built. */
    function towerAt(x, y) {
        if (!state.guard) return false;
        const img = sprites.tower.idle;
        return Math.abs(x - GUARD.x) <= img.width / 2 + 2 && y <= GUARD.y + 4 && y >= GUARD.y - img.height - 4;
    }

    resize();
    rebuild();
    /** La escopeta's aim: a crosshair over the farm while the next tap is a shot. */
    const setAiming = (on) => wrap.classList.toggle('aiming', on);

    return { draw, rebuild, float, blast, explode, tracer, zap, muchachosFire, playToma: (hooks, title, onShot) => { tomaTitle = title; onTomaShot = onShot; playToma(hooks); }, tomaOn: () => !!toma, panTo, setAiming, centerOn: (x) => panTo(x - viewW / 2), centerX: () => camX + viewW / 2, coopAt, towerAt, plantaAt, galleraAt, galleraDone: (won) => { galleraOver = { won, until: null }; }, incubatorAt, basketAt, onScreen, slotAt, setPlacing: (slots) => { placing = slots; }, basketX: BASKET_SPOT.x, deliver, element: wrap };
}

/* ---------- static layers ---------- */

function el(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
}

/**
 * Sky with a dithered band towards the horizon (screen-fixed). `top` rows of
 * extra sky go above it, darkening upwards through dithered bands.
 */
function buildSky(w, top = 0) {
    const { canvas, ctx } = makeCanvas(w, SCENE_H + top, 1);
    ctx.fillStyle = PALETTE.s;
    ctx.fillRect(0, 0, w, top + HORIZON);
    // Above the farm's own sky: one deeper blue per 30 rows, dithered into the next.
    const bands = [PALETTE.s, '#5FA8D6', '#4A8CC4', '#3E74B0'];
    for (let y = top - 1; y >= 0; y--) {
        const depth = (top - y) / 30;
        const band = Math.min(bands.length - 1, Math.floor(depth));
        const next = Math.min(bands.length - 1, band + 1);
        const mix = depth - Math.floor(depth); // how far into the dither towards the next band
        for (let x = 0; x < w; x++) {
            const dither = mix > 0.5 && (x + y) % 2 === 0 && (mix > 0.75 || (x + 2 * y) % 4 === 0);
            ctx.fillStyle = bands[dither ? next : band];
            ctx.fillRect(x, y, 1, 1);
        }
    }
    ctx.fillStyle = '#A6DAEE';
    for (let y = 40; y < HORIZON; y += 2) {
        for (let x = (y / 2) % 2; x < w; x += 2) {
            if (y > 52 || (x + y) % 4 === 0) ctx.fillRect(x, top + y, 1, 1);
        }
    }
    return canvas;
}

/**
 * Puffy clouds drifting through the extra sky of a tall scene (`top` rows),
 * behind the far range; `offset` is the parallax-scaled camera x.
 */
function drawClouds(ctx, w, offset, top, time) {
    const span = w + 80; // a cloud wraps around after drifting off the right edge
    const count = Math.max(2, Math.round(w / 90));
    for (let i = 0; i < count; i++) {
        const seed = Math.sin(i * 91.7) * 1000;
        const width = 18 + Math.round((seed - Math.floor(seed)) * 16);
        const speed = 2 + (i % 3); // px per second
        const x = ((((i * span) / count + (time / 1000) * speed - offset) % span) + span) % span - 40;
        const y = Math.round(-top + 12 + ((i * 37) % Math.max(1, top - 4)) * 0.8);
        const left = Math.round(x);
        ctx.fillStyle = PALETTE.W;
        ctx.fillRect(left, y - 3, width, 3);
        ctx.fillRect(left + 3, y - 6, width - 8, 3);
        ctx.fillRect(left + Math.round(width / 3), y - 8, Math.round(width / 3), 2);
        ctx.fillStyle = '#DDEBF3';
        ctx.fillRect(left + 1, y, width - 2, 1);
    }
}

/**
 * A far, hazy range behind the peaks, rising into the extra sky of a tall
 * scene (`top` rows); `offset` is the parallax-scaled camera x.
 */
function drawRange(ctx, w, offset, top) {
    const rise = Math.min(top, 70) * 0.8; // how far above the farm's sky its tallest peaks reach
    const peaks = [[0, 0.55, 60], [110, 1, 70], [230, 0.7, 55], [330, 0.9, 75], [450, 0.6, 60]];
    for (const [px, height, half] of peaks) {
        const tip = Math.round(36 - rise * height);
        const cx = Math.round(px - offset);
        if (cx + half < 0 || cx - half > w) continue;
        for (let y = tip; y < 64; y++) {
            const span = Math.round(((y - tip) / (64 - tip)) * half);
            ctx.fillStyle = y - tip < 5 ? '#E4EEF4' : '#A9BFCD';
            ctx.fillRect(cx - span, y, span * 2 + 1, 1);
        }
    }
}

/** Far snow-capped peaks; `offset` is the parallax-scaled camera x. */
function drawMountains(ctx, w, offset) {
    const peaks = [[60, 30, 34], [170, 18, 46], [290, 28, 36], [400, 22, 42]];
    for (const [px, top, half] of peaks) {
        const cx = Math.round(px - offset);
        if (cx + half < 0 || cx - half > w) continue;
        for (let i = 0; top + i < 64; i++) {
            const span = Math.round((i / (64 - top)) * half);
            ctx.fillStyle = i < 7 ? PALETTE.W : '#8FA7B8';
            ctx.fillRect(cx - span, top + i, span * 2 + 1, 1);
        }
    }
}

/** Rolling green hills with a few palms; `offset` is the parallax-scaled camera x. */
function drawHills(ctx, sprites, w, offset) {
    ctx.fillStyle = PALETTE.G;
    for (let x = 0; x < w; x++) {
        const hx = x + offset;
        const top = 58 + Math.round(Math.sin(hx / 22) * 5 + Math.sin(hx / 9) * 2);
        ctx.fillRect(x, top, 1, HORIZON + 2 - top);
    }
    for (const px of [30, 150, 175, 330, 420]) {
        const x = px - offset;
        if (x > -20 && x < w + 20) drawSprite(ctx, sprites.palm.idle, x, 66 + Math.round(Math.sin(px / 22) * 3));
    }
}

/** The whole farm's static ground: grass, path, fence, house, locked areas. */
function buildGround(sprites, state) {
    const { canvas, ctx } = makeCanvas(WORLD_W, SCENE_H, 1);
    for (let y = HORIZON; y < SCENE_H; y += 16) {
        for (let x = 0; x < WORLD_W; x += 16) ctx.drawImage(sprites.grass.idle, x, y);
    }
    ctx.fillStyle = PALETTE.g;
    ctx.fillRect(0, HORIZON, WORLD_W, 2);
    // Dirt road along the front of the farm.
    for (let x = 0; x < WORLD_W; x += 16) ctx.drawImage(sprites.dirt.idle, 0, 0, 16, 8, x, SCENE_H - 8, 16, 8);

    AREAS.forEach((area, i) => {
        const x0 = i * AREA_W;
        if (hasArea(state, area.id)) {
            // Fence along the back of the yard.
            for (let x = x0; x < x0 + AREA_W; x += 16) ctx.drawImage(sprites.fence.idle, x, YARD.top - 18);
            // El Monte: scrub growing up against the fence and at the far end.
            if (area.id === 'monte') for (const [bx, by] of [[8, 98], [64, 97], [196, 98], [226, 120], [232, 146]]) drawSprite(ctx, sprites.bush.idle, x0 + bx, by);
            return;
        }
        // Locked: overgrown, dimmed, with a sign in the middle.
        for (const [bx, by] of [[30, 100], [80, 128], [150, 108], [200, 140], [120, 146]]) {
            drawSprite(ctx, sprites.bush.idle, x0 + bx, by);
        }
        ctx.fillStyle = 'rgba(42, 26, 18, 0.28)';
        ctx.fillRect(x0, HORIZON, AREA_W, SCENE_H - HORIZON);
        drawSprite(ctx, area.soon ? sprites.signSoon.idle : sprites.signForSale.idle, x0 + AREA_W / 2, 124);
    });

    drawFenceWire(ctx, state);
    drawSprite(ctx, sprites.house.idle, 40, YARD.top - 2);
    return canvas;
}

/**
 * The foreground's road and verge under the farm (`h` rows): the dirt road
 * goes on, with wheel ruts, then a grass verge. Dimmed under locked areas,
 * like the farm above it.
 */
function buildRoad(sprites, state, h) {
    const { canvas, ctx } = makeCanvas(WORLD_W, h, 1);
    const dirtRows = Math.min(12, Math.round(h * 0.35));
    // The dirt tile's lower half first: the farm's road ends with its upper half.
    for (let y = 0; y < dirtRows; y += 8) {
        for (let x = 0; x < WORLD_W; x += 16) ctx.drawImage(sprites.dirt.idle, 0, ((y / 8) % 2 ? 0 : 8), 16, 8, x, y, 16, 8);
    }
    ctx.fillStyle = PALETTE.U;
    for (const ry of [Math.round(dirtRows * 0.3), Math.round(dirtRows * 0.75)]) {
        for (let x = 0; x < WORLD_W; x++) if ((x * 7) % 23 > 3) ctx.fillRect(x, ry, 1, 1);
    }
    for (let y = dirtRows; y < h; y += 16) {
        for (let x = 0; x < WORLD_W; x += 16) ctx.drawImage(sprites.grass.idle, x, y);
    }
    ctx.fillStyle = PALETTE.g;
    ctx.fillRect(0, dirtRows, WORLD_W, 1);
    AREAS.forEach((area, i) => {
        if (hasArea(state, area.id)) return;
        ctx.fillStyle = 'rgba(42, 26, 18, 0.28)';
        ctx.fillRect(i * AREA_W, 0, AREA_W, h);
    });
    return canvas;
}

/**
 * The jungle in front of the farm (`w` wide, for its parallax): a dark wall
 * of undergrowth along the bottom of a foreground `h` rows tall, and out of
 * it broad banana leaves, heart-shaped malanga leaves, ferns and now and then
 * a red-and-yellow heliconia.
 */
function buildJungle(w, h) {
    const tall = Math.max(8, Math.min(34, Math.round(h * 0.85))); // the tallest leaves; the road and more verge, the taller it is, show above
    const { canvas, ctx } = makeCanvas(w, tall, 1);
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const C = { dark: '#1E3B1B', shade: '#2A5224', leaf: '#3F7D34', bright: '#58A043', light: '#8CC85E' };
    const dot = (x, y, c) => {
        ctx.fillStyle = c;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    };
    /*
     * A leaf from its base at `angle` (radians, 0 = right, π/2 = up), drooping
     * under its weight, `width` px each side at its widest: filled across its
     * own axis, the upper half lighter, with a pale midrib.
     */
    const leaf = (x0, y0, angle, len, width, droop) => {
        let x = x0;
        let y = y0;
        let a = angle;
        const steps = Math.ceil(len * 2);
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const half = width * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95));
            const nx = -Math.sin(a);
            const ny = -Math.cos(a);
            for (let k = -half; k <= half; k += 0.5) dot(x + nx * k, y + ny * k, k > 0 ? C.bright : C.leaf);
            if (t > 0.1 && t < 0.9) dot(x, y, C.light);
            x += Math.cos(a) * 0.5;
            y -= Math.sin(a) * 0.5;
            a -= droop * Math.sign(Math.cos(a) || 1) / steps; // tips bend down, away from the stem
        }
    };
    // Back: the undergrowth's bumpy wall.
    for (let x = 0; x < w; x++) {
        const top = Math.round(tall * 0.42 + Math.sin(x / 9) * 3 + Math.sin(x / 3.7) * 1.5);
        ctx.fillStyle = C.dark;
        ctx.fillRect(x, top, 1, tall - top);
        if ((x * 13) % 7 === 0) dot(x, top + 2 + (x % 5), C.shade);
    }
    const base = tall + 2;
    for (let x = 4 + rand() * 6; x < w; x += 9 + rand() * 12) {
        const kind = rand();
        if (kind < 0.4) {
            // Banana: three or four long broad leaves, arching out to both sides.
            const n = 3 + Math.floor(rand() * 2);
            for (let k = 0; k < n; k++) {
                const side = k % 2 ? 1 : -1;
                const a = side > 0 ? 0.5 + rand() * 0.7 : Math.PI - 0.5 - rand() * 0.7;
                leaf(x, base - rand() * 3, a, tall * (0.75 + rand() * 0.35), 2.6, 1.1);
            }
        } else if (kind < 0.7) {
            // Malanga: a stem or two, each ending in a big heart-shaped leaf.
            for (let k = 0; k < 1 + Math.floor(rand() * 2); k++) {
                const lx = x + (k ? 5 : 0);
                const top = Math.round(tall * (0.2 + rand() * 0.25));
                ctx.fillStyle = C.shade;
                ctx.fillRect(Math.round(lx), top + 3, 1, base - top);
                for (let dy = 0; dy < 8; dy++) {
                    const half = Math.round(4.5 * Math.sin((Math.PI * (dy + 1)) / 9) + (dy < 2 ? 1 : 0));
                    for (let dx = -half; dx <= half; dx++) dot(lx + dx, top + dy, dx < 0 ? C.leaf : C.bright);
                }
                dot(lx, top, C.dark); // the notch at the top of the heart
                for (let dy = 1; dy < 7; dy++) dot(lx, top + dy, C.light);
            }
        } else {
            // Fern: a fan of fronds with leaflets.
            for (let k = -3; k <= 3; k++) leaf(x, base, Math.PI / 2 + k * 0.36, tall * (0.5 + rand() * 0.3), 1.2, 0.6);
        }
        if (rand() < 0.2) {
            // A heliconia: a hanging zigzag of red bracts tipped yellow.
            const fy = Math.round(tall * (0.2 + rand() * 0.2));
            const fx = Math.round(x + (rand() - 0.5) * 8);
            for (let j = 0; j < 4; j++) {
                const zx = fx + (j % 2 ? 1 : -1);
                ctx.fillStyle = PALETTE.r;
                ctx.fillRect(zx, fy + j * 2, 2, 2);
                dot(zx + (j % 2 ? 1 : 0), fy + j * 2, PALETTE.y);
            }
        }
    }
    return canvas;
}

/**
 * The cerca de púas on the back fence of every bought area: two grey strands
 * (over the posts, and between the rails) sagging a little between posts,
 * with barbs. The cerca eléctrica adds yellow insulators on the posts and a
 * car battery by the fence; its sparks are drawn live (drawSparks).
 */
function drawFenceWire(ctx, state) {
    if (!hasDefence(state, 'puas')) return;
    const electric = hasDefence(state, 'electrica');
    const width = state.areas.length * AREA_W;
    for (const y of WIRE_Y) {
        for (let x = 0; x < width; x++) {
            const sag = Math.round(Math.sin(((x % 16) / 16) * Math.PI));
            ctx.fillStyle = PALETTE.A;
            ctx.fillRect(x, y + sag, 1, 1);
            if (x % 6 === 3) {
                ctx.fillRect(x - 1, y + sag - 1, 1, 1);
                ctx.fillRect(x + 1, y + sag + 1, 1, 1);
                ctx.fillRect(x + 1, y + sag - 1, 1, 1);
                ctx.fillRect(x - 1, y + sag + 1, 1, 1);
            }
        }
        if (!electric) continue;
        ctx.fillStyle = PALETTE.y;
        for (let x = 1; x < width; x += 16) ctx.fillRect(x, y - 1, 2, 3);
    }
    if (!electric) return;
    // The car battery on the ground, with its cable up to the wire.
    const bx = BATTERY_X;
    const by = YARD.top - 7;
    ctx.fillStyle = PALETTE.k;
    ctx.fillRect(bx - 4, by, 8, 7);
    ctx.fillStyle = PALETTE.A;
    ctx.fillRect(bx - 3, by + 1, 6, 5);
    ctx.fillStyle = PALETTE.r;
    ctx.fillRect(bx - 3, by - 1, 2, 1);
    ctx.fillStyle = PALETTE.k;
    ctx.fillRect(bx + 1, by - 1, 2, 1);
    ctx.fillStyle = PALETTE.y;
    ctx.fillRect(bx - 2, by + 3, 4, 1);
    ctx.fillStyle = PALETTE.r;
    for (let y = WIRE_Y[1]; y < by - 1; y++) ctx.fillRect(bx - 2, y, 1, 1);
}
