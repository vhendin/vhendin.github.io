/*
 * David's Chicken Farm — canvas rendering helpers and the ?sprites gallery.
 * Sprites arrive pre-rendered at 1× (see sprites.js); everything is drawn at a
 * low internal resolution and scaled up by an integer factor with smoothing off.
 */

import { PALETTE, SPRITES } from './sprites.js';

export const SCENE_W = 240;
export const SCENE_H = 160;

/** Canvas with a low internal resolution, displayed `scale` times larger. */
export function makeCanvas(w, h, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${w * scale}px`;
    canvas.style.height = `${h * scale}px`;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
}

/** Draw a sprite frame with its feet at (x, y) — bottom-centre anchored; `flip` mirrors it. */
export function drawSprite(ctx, img, x, y, flip = false) {
    const left = Math.round(x - img.width / 2);
    const top = Math.round(y - img.height);
    if (!flip) {
        ctx.drawImage(img, left, top);
        return;
    }
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(img, -left - img.width, top);
    ctx.restore();
}

/** Pick a frame name from a looping list of [frame, durationMs] pairs. */
export function frameAt(sequence, timeMs, offsetMs = 0) {
    const total = sequence.reduce((sum, [, ms]) => sum + ms, 0);
    let t = (timeMs + offsetMs) % total;
    for (const [frame, ms] of sequence) {
        if (t < ms) return frame;
        t -= ms;
    }
    return sequence[0][0];
}

// Animation loops used by the gallery and the preview scene.
export const ANIM = {
    hen: [['idle', 1400], ['blink', 120], ['idle', 600], ['peck', 220], ['idle', 160], ['peck', 220]],
    chick: [['idle', 300], ['hop', 200]],
    david: [['idle', 2600], ['blink', 140]],
};

/* ---------- static background pieces ---------- */

function drawBackground(ctx, sprites) {
    // Sky with a dithered band towards the horizon.
    ctx.fillStyle = PALETTE.s;
    ctx.fillRect(0, 0, SCENE_W, 70);
    ctx.fillStyle = '#A6DAEE';
    for (let y = 40; y < 70; y += 2) {
        for (let x = (y / 2) % 2; x < SCENE_W; x += 2) {
            if (y > 52 || (x + y) % 4 === 0) ctx.fillRect(x, y, 1, 1);
        }
    }
    // Snow-capped mountain.
    ctx.fillStyle = '#8FA7B8';
    for (let i = 0; i < 40; i++) ctx.fillRect(170 - i, 22 + i, i * 2 + 1, 1);
    ctx.fillStyle = PALETTE.W;
    for (let i = 0; i < 8; i++) ctx.fillRect(170 - i, 22 + i, i * 2 + 1, 1);
    // Rolling hills.
    ctx.fillStyle = PALETTE.G;
    for (let x = 0; x < SCENE_W; x++) {
        const top = 58 + Math.round(Math.sin(x / 22) * 5 + Math.sin(x / 9) * 2);
        ctx.fillRect(x, top, 1, 80 - top);
    }
    // Grass field.
    for (let y = 72; y < SCENE_H; y += 16) {
        for (let x = 0; x < SCENE_W; x += 16) ctx.drawImage(sprites.grass.idle, x, y);
    }
    ctx.fillStyle = PALETTE.g;
    ctx.fillRect(0, 70, SCENE_W, 2);
    // Dirt path across the yard.
    for (let x = 0; x < SCENE_W; x += 16) ctx.drawImage(sprites.dirt.idle, 0, 0, 16, 12, x, 128, 16, 12);
}

/* ---------- gallery ---------- */

function el(tag, attrs = {}, children = []) {
    const node = Object.assign(document.createElement(tag), attrs);
    node.append(...children);
    return node;
}

export function renderGallery(root, sprites) {
    const scale = 4;
    root.append(
        el('h1', { textContent: "David's Chicken Farm — sprites" }),
        el('p', { innerHTML: 'All sprites are written as code in <code>sprites.js</code>. <a href="?">Back to the game</a>' }),
    );

    // Palette swatches.
    const swatches = el('div', { className: 'swatches' });
    for (const [key, hex] of Object.entries(PALETTE)) {
        const chip = el('span');
        chip.style.background = hex;
        swatches.append(el('div', { className: 'swatch' }, [chip, `${key} ${hex}`]));
    }
    root.append(el('section', { className: 'card' }, [el('h2', { textContent: 'Palette' }), swatches]));

    // Every frame of every sprite.
    const grid = el('div', { className: 'gallery-grid' });
    for (const [name, frames] of Object.entries(sprites)) {
        for (const [frame, img] of Object.entries(frames)) {
            const { canvas, ctx } = makeCanvas(img.width, img.height, scale);
            ctx.drawImage(img, 0, 0);
            grid.append(el('div', { className: 'sprite-cell' }, [
                canvas,
                `${name}.${frame}`,
                el('small', { textContent: `${img.width}×${img.height}${SPRITES[name].outline ? '' : ' · tile'}` }),
            ]));
        }
    }
    root.append(el('section', { className: 'card' }, [el('h2', { textContent: 'Frames' }), grid]));

    // Animated preview scene at the game's internal resolution.
    const sceneScale = Math.max(1, Math.min(4, Math.floor((root.clientWidth - 40) / SCENE_W)));
    const { canvas: scene, ctx } = makeCanvas(SCENE_W, SCENE_H, sceneScale);
    scene.className = 'scene-preview';
    root.append(el('section', { className: 'card' }, [el('h2', { textContent: 'Scene preview' }), scene]));

    const bg = makeCanvas(SCENE_W, SCENE_H, 1);
    drawBackground(bg.ctx, sprites);

    const hens = [[100, 96, 0], [98, 116, 700], [124, 104, 1500], [60, 140, 300], [150, 146, 1100]];
    const eggs = [[84, 120, 'egg'], [112, 124, 'egg'], [138, 110, 'goldenEgg']];

    function tick(time) {
        ctx.drawImage(bg.canvas, 0, 0);
        drawSprite(ctx, sprites.coop.idle, 28, 112);
        drawSprite(ctx, sprites.nest.idle, 70, 124);
        drawSprite(ctx, sprites.hen.sit, 70, 117);
        for (const [x, y, kind] of eggs) drawSprite(ctx, sprites[kind].idle, x, y);
        for (const [x, y, offset] of hens) drawSprite(ctx, sprites.hen[frameAt(ANIM.hen, time, offset)], x, y);
        drawSprite(ctx, sprites.chick[frameAt(ANIM.chick, time)], 112, 140);
        drawSprite(ctx, sprites.chick[frameAt(ANIM.chick, time, 250)], 122, 142);
        drawSprite(ctx, sprites.david[frameAt(ANIM.david, time)], 196, 134);
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}
