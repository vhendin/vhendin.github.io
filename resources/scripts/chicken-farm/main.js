/*
 * The Egg Finca — entry point.
 * ?sprites opens the sprite gallery; otherwise a placeholder title screen is
 * shown until the game loop exists (Phase 1).
 */

import { buildSprites } from './sprites.js';
import { ANIM, drawSprite, frameAt, makeCanvas, renderGallery } from './render.js';

const root = document.getElementById('app');
const sprites = buildSprites();
const params = new URLSearchParams(location.search);

if (params.has('sprites')) {
    renderGallery(root, sprites);
} else {
    renderTitle();
}

function renderTitle() {
    const screen = document.createElement('section');
    screen.className = 'title-screen';
    screen.innerHTML = `
        <h1>The Egg Finca</h1>
        <p>¡Quiubo, parce! The farm opens <em>ahorita</em>. Which means… sometime.</p>
        <a class="btn" href="?sprites">See the sprites</a>
    `;
    const { canvas, ctx } = makeCanvas(64, 52, 4);
    screen.querySelector('p').before(canvas);
    root.append(screen);

    function tick(time) {
        ctx.clearRect(0, 0, 64, 52);
        drawSprite(ctx, sprites.david[frameAt(ANIM.david, time)], 20, 50);
        drawSprite(ctx, sprites.hen[frameAt(ANIM.hen, time)], 48, 50);
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}
