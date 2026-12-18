/*
 * The Egg Finca — the farm scene: a wide world seen through a swipeable
 * camera, with parallax layers (sky → mountains → hills → farm).
 *
 * The canvas has a low internal resolution (always SCENE_H tall; as wide as
 * the screen allows) scaled up by an integer factor. Static parts of the farm
 * (grass, fence, house, locked areas) are cached in one world-wide canvas and
 * redrawn only when an area is bought. Text (floaters, labels, edge arrows)
 * is DOM on top of the canvas so it stays crisp.
 */

import { AREA_W, AREAS, CHANNELS, COOP_LEVELS, EGG, ESCOPETA, GUARD, ROAD_Y, THREATS, YARD } from './data.js';
import { aimPoint, facing, muzzle } from './guard.js';
import { ANIM, SCENE_H, drawSprite, frameAt, makeCanvas } from './render.js';
import { PALETTE } from './sprites.js';
import { boostDef, channelVisit, coopSlots, hasArea, hasDefence, housing, oldHens, trayCap } from './state.js';
import { WORLD_W } from './world.js';

/** Channel pickups the scene saw arrive, so one only drives off after it came. */
const visitSeen = {};

const HORIZON = 70; // y where the farm's grass starts
const BELT_Y = 113; // top of the conveyor belt, just in front of the coops
const BELT_START = 72; // the belt ends by the house, where the basket is
const DRAG_THRESHOLD = 6; // css px a pointer must move before a tap becomes a drag
const INCUBATOR_SPOT = { x: 22, y: YARD.top + 4 }; // la incubadora's feet, by the house's left wall
const WIRE_Y = [YARD.top - 20, YARD.top - 12]; // the strands of the cerca de púas: over the posts, and between the rails
const BATTERY_X = 202; // the cerca eléctrica's car battery, by the fence between the last coop and la torre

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
    let camX = 0;
    let velocity = 0; // px/s, for drag inertia
    let target = null; // camera x we're gliding to (edge-arrow taps)
    let sky = null;
    let ground = null;

    /* ---------- sizing ---------- */

    function resize() {
        const cssW = wrap.clientWidth;
        const maxCssH = Math.max(260, window.innerHeight * 0.55);
        // Prefer filling the width; drop the scale if the scene would be too tall.
        scale = Math.max(1, Math.min(Math.ceil(cssW / AREA_W), Math.floor(maxCssH / SCENE_H)));
        viewW = Math.min(WORLD_W, Math.ceil(cssW / scale));
        canvas.width = viewW;
        canvas.height = SCENE_H;
        canvas.style.width = `${viewW * scale}px`;
        canvas.style.height = `${SCENE_H * scale}px`;
        wrap.style.height = `${SCENE_H * scale}px`;
        ctx.imageSmoothingEnabled = false;
        sky = buildSky(viewW);
        clampCamera();
    }

    function clampCamera() {
        camX = Math.max(0, Math.min(WORLD_W - viewW, camX));
    }

    /** Redraw the cached static farm (call after buying an area). */
    function rebuild() {
        ground = buildGround(sprites, state);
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
            const sy = (e.clientY - rect.top) / scale;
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
        node.style.top = `${y * scale}px`;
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

    /** The chiva's wreck on the road: flames that die down, and smoke. */
    function drawWreck(now) {
        const w = world.wreck;
        if (!w) return;
        const left = w.time / ESCOPETA.chiva.wreck;
        const flames = Math.ceil(left * 6);
        for (let k = 0; k < flames; k++) {
            const fx = w.x - 22 + k * 9 + Math.sin(now / 90 + k * 2) * 1.5;
            const h = 4 + ((Math.floor(now / 80) + k * 3) % 4);
            blob(fx, SCENE_H - 26 - h / 2, 4, PALETTE.r);
            blob(fx, SCENE_H - 27 - h / 2, 3, PALETTE.Y);
            blob(fx, SCENE_H - 26 - h, 2, PALETTE.y);
        }
        for (let k = 0; k < 4; k++) {
            const p = (now / 2000 + k / 4) % 1;
            ctx.globalAlpha = 0.6 * (1 - p) * Math.min(1, left * 2);
            blob(w.x - 10 + k * 7 + Math.sin(p * 5 + k) * 4, SCENE_H - 32 - p * 40, 5 + Math.round(p * 7), PALETTE.A);
        }
        ctx.globalAlpha = 1;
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
        if (aim) {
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

        ctx.drawImage(sky, 0, 0);
        drawMountains(ctx, viewW, cam * 0.1);
        drawHills(ctx, sprites, viewW, cam * 0.35);
        ctx.drawImage(ground, cam, 0, viewW, SCENE_H, 0, 0, viewW, SCENE_H);

        const slots = coopSlots(state);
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
            things.push([INCUBATOR_SPOT.y, sprites[`incubator${level}`][Math.floor(time / 700) % 4 ? 'idle' : 'b'], INCUBATOR_SPOT.x - (level === 2 ? 6 : 0), INCUBATOR_SPOT.y, false]);
        }
        const homes = housing(state);
        const old = oldHens(state);
        world.hens.forEach((hen, i) => {
            if (hen.mode === 'inside' || hen.x < cam - 16 || hen.x > cam + viewW + 16) return;
            let frame = hen.mode === 'sit' ? 'sit' : frameAt(ANIM.hen, time, hen.anim);
            let bob = 0;
            if (hen.mode === 'eat') frame = Math.floor(time / 170 + hen.anim) % 2 ? 'peck' : 'idle';
            if (hen.mode === 'walk' || hen.mode === 'toNest' || hen.mode === 'toFood') {
                frame = 'idle';
                bob = Math.floor(time / 140 + hen.anim) % 2;
            }
            things.push([hen.y, (i < old ? sprites.henOld : sprites.hen)[frame], hen.x, hen.y - bob, hen.flip]);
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
            const frame = broken ? 'broken' : w.mode === 'phone' ? 'phone' : w.mode === 'walk' && Math.floor(time / 160 + w.anim) % 2 ? 'walk' : 'idle';
            things.push([w.y, frames[frame], w.x, w.y, w.flip]);
        }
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
        if (world.police) {
            const frame = world.police.phase !== 'here' && Math.floor(time / 180) % 2 ? 'walk' : 'idle';
            things.push([ROAD_Y, sprites.police[frame], Math.round(world.police.x), ROAD_Y, world.police.flip]);
        }
        if (world.chiva) {
            // Bumpy road: the body bobs while driving, and rests while loading.
            const frame = world.chiva.phase !== 'loading' && Math.floor(time / 120) % 2 ? 'bob' : 'idle';
            things.push([ROAD_Y + 1, sprites.chiva[frame], Math.round(world.chiva.x), SCENE_H, false]);
        }
        // The other buyers' pickups: Don Chepe's tricycle, the súper's truck, the plant's tanker.
        for (const def of CHANNELS) {
            const visit = channelVisit(state, def);
            if (visit && visit.phase !== 'leaving') visitSeen[def.id] = true;
            if (!visit || (visit.phase === 'leaving' && !visitSeen[def.id])) {
                visitSeen[def.id] = false;
                continue;
            }
            const frames = sprites[def.id];
            const leaving = visit.phase === 'leaving';
            const moving = visit.phase !== 'here' && Math.floor(time / (def.id === 'tienda' ? 200 : 120)) % 2;
            if (def.id === 'tienda') {
                things.push([ROAD_Y, moving ? frames.b : frames.idle, Math.round(visit.x), SCENE_H, leaving]);
                continue;
            }
            // The trucks have their own left-facing frames, so the lettering isn't mirrored.
            const frame = leaving ? (moving ? 'leftBob' : 'left') : moving ? 'bob' : 'idle';
            things.push([ROAD_Y + 0.5, frames[frame], Math.round(visit.x), SCENE_H, false]);
        }
        if (world.wreck) things.push([ROAD_Y + 1, sprites.chivaWreck.idle, Math.round(world.wreck.x), SCENE_H, false]);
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
        for (const [, img, x, y, flip] of things) drawSprite(ctx, img, x, y, flip);
        drawBrokenRobot(now);
        drawWreck(now);
        drawGuard(time, now);
        drawSparks(time);
        drawBlasts(now);
        drawBooms(now);
        ctx.restore();
        // The blast's flash over the whole farm (longer for the chiva), and the shake.
        const since = now - (blasts.at(-1)?.at ?? -Infinity);
        const boomSince = now - (booms.at(-1)?.at ?? -Infinity);
        const flash = boomSince < 300 ? 0.85 * (1 - boomSince / 300) : since < 120 ? 0.55 * (1 - since / 120) : 0;
        if (flash > 0) {
            ctx.globalAlpha = flash;
            ctx.fillStyle = PALETTE.W;
            ctx.fillRect(0, 0, viewW, SCENE_H);
            ctx.globalAlpha = 1;
        }
        const shaking = now - shakeAt < shakeFor;
        const amp = shakePx * (1 - (now - shakeAt) / shakeFor);
        canvas.style.transform = shaking ? `translate(${Math.round((Math.random() - 0.5) * 2 * amp)}px, ${Math.round((Math.random() - 0.5) * 2 * amp)}px)` : '';

        updateOverlay();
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
     * The conveyor belt: from the last coop to the house, on the ground under
     * everything else. Its rollers turn and eggs ride it while it's busy; the
     * eggs go into `things`, so they pass in front of the trays.
     */
    function drawBelt(time, slots, things) {
        const end = slots[state.coops.length - 1].x + 24;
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

    /** Index of the coop drawn under a tap (world px), or -1. */
    function coopAt(x, y) {
        const slots = coopSlots(state);
        return state.coops.findIndex((coop, i) => {
            const img = coopSprite(coop);
            return Math.abs(x - slots[i].x) <= img.width / 2 && y <= slots[i].y && y >= slots[i].y - img.height;
        });
    }

    resize();
    rebuild();
    /** La escopeta's aim: a crosshair over the farm while the next tap is a shot. */
    const setAiming = (on) => wrap.classList.toggle('aiming', on);

    return { draw, rebuild, float, blast, explode, tracer, panTo, setAiming, centerOn: (x) => panTo(x - viewW / 2), centerX: () => camX + viewW / 2, coopAt, element: wrap };
}

/* ---------- static layers ---------- */

function el(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
}

/** Sky with a dithered band towards the horizon (screen-fixed). */
function buildSky(w) {
    const { canvas, ctx } = makeCanvas(w, SCENE_H, 1);
    ctx.fillStyle = PALETTE.s;
    ctx.fillRect(0, 0, w, HORIZON);
    ctx.fillStyle = '#A6DAEE';
    for (let y = 40; y < HORIZON; y += 2) {
        for (let x = (y / 2) % 2; x < w; x += 2) {
            if (y > 52 || (x + y) % 4 === 0) ctx.fillRect(x, y, 1, 1);
        }
    }
    return canvas;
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
