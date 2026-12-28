/*
 * David's Chicken Farm — the title screen, shown before the farm boots.
 *
 * A pixel-art morning in the Andes, drawn on a low-resolution canvas scaled
 * up by an integer factor: snowy peaks, coffee slopes, Colombian flags with
 * bunting between them, David and his hens. Over it the title and the menu:
 * "Continuar" when there is a save (with a line on how the farm stands),
 * "New game" (which asks before wiping a save) and the 🔊/🎵 toggles.
 * The first tap anywhere also unlocks the audio (audio.js), so the cumbia
 * starts with the menu.
 *
 * After David loses la ruleta rusa (`rip`), the farmhouse wall stands in the
 * yard instead, with David slumped dead against it: blood up the wall and
 * a smear where he slid down, his revolver by his hand, a hen pecking at the
 * pool and a gallinazo circling. That stays until the next farm starts.
 */

import { TEXT } from './data.js';
import { ANIM, drawSprite, frameAt } from './render.js';
import { tagline as pickTagline } from './quips.js';
import { PALETTE } from './sprites.js';
import { formatNumber, formatPesos } from './ui.js';

const P = PALETTE;

/** Small seeded random numbers, so the mountains and bushes stay put between redraws. */
function seeded(seed) {
    let s = seed;
    return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
    };
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

/**
 * Shows the title screen. `save` is the saved game (or null); `onStart(fresh)`
 * runs once a choice is made, `fresh` true for a new game (the save is then
 * already wiped by the caller's `wipe`). `rip` draws David dead (see above).
 */
export function showTitle(sprites, audio, { save, wipe, rip = false }, onStart) {
    const t = TEXT.title;
    const screen = el('div', 'title-screen');
    const canvas = el('canvas', 'title-art');
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');

    const menu = el('div', 'title-menu');
    const logo = el('h1', 'title-logo');
    logo.append(el('span', 'title-owner', "David's"), el('span', 'title-main', 'Chicken'), el('span', 'title-main', 'Farm'));
    const tagline = el('p', 'title-tagline', rip ? t.ripTagline : pickTagline(save));
    const buttons = el('div', 'title-buttons');

    const button = (label, primary, run) => {
        const b = el('button', `btn title-btn${primary ? ' btn-primary' : ''}`);
        b.type = 'button';
        b.append(el('span', null, label));
        b.addEventListener('click', run);
        return b;
    };

    if (save) {
        const cont = button(t.continue, true, () => start(false));
        cont.append(el('small', 'title-save', t.saveLine(formatNumber(save.hens || 0), formatPesos(save.pesos || 0))));
        buttons.append(cont, button(t.newGame, false, askNew));
    } else {
        buttons.append(button(t.newGame, true, () => start(true)));
    }

    // 🔊/🎵 (in the game they're in the pause menu).
    const toggles = el('div', 'title-toggles');
    const soundBtn = el('button', 'sound-btn');
    const musicBtn = el('button', 'sound-btn music-btn');
    soundBtn.type = musicBtn.type = 'button';
    const showToggles = () => {
        soundBtn.textContent = audio.muted ? '🔈' : '🔊';
        soundBtn.setAttribute('aria-label', audio.muted ? 'Sound off: turn on' : 'Sound on: mute');
        soundBtn.classList.toggle('off', audio.muted);
        musicBtn.textContent = '🎵';
        musicBtn.setAttribute('aria-label', audio.musicOn ? 'Music on: turn off' : 'Music off: turn on');
        musicBtn.classList.toggle('off', !audio.musicOn);
    };
    soundBtn.addEventListener('click', () => { audio.toggle(); showToggles(); });
    musicBtn.addEventListener('click', () => { audio.toggleMusic(); showToggles(); });
    showToggles();
    toggles.append(soundBtn, musicBtn);

    menu.append(logo, tagline, buttons);
    screen.append(canvas, menu, toggles);
    document.body.append(screen);
    document.body.classList.add('on-title');
    buttons.querySelector('button').focus({ preventScroll: true });

    /** "New game" over a save: a card asks first. */
    function askNew() {
        const card = el('div', 'title-confirm card');
        card.setAttribute('role', 'alertdialog');
        const yes = button(t.wipeYes, true, () => {
            wipe();
            start(true);
        });
        const no = button(t.wipeNo, false, () => {
            card.remove();
            buttons.hidden = false;
            buttons.querySelector('button').focus({ preventScroll: true });
        });
        const row = el('div', 'title-confirm-row');
        row.append(yes, no);
        card.append(el('p', null, t.wipeSure), row);
        buttons.hidden = true;
        menu.append(card);
        no.focus({ preventScroll: true });
    }

    let done = false;
    function start(fresh) {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', layout);
        screen.remove();
        document.body.classList.remove('on-title');
        onStart(fresh);
    }

    /* ---------- the art ---------- */

    let W = 0;
    let H = 0;
    let groundY = 0; // the top of the yard
    let sky = null; // the sky, cached
    let land = null; // mountains, slopes and yard, cached (clear above them)
    let hens = [];
    let clouds = [];
    let wall = null; // rip: the farmhouse wall in the yard, { x, w, top, bottom }, and David against it
    let front = null; // rip: the wall and the blood, cached (drawn over the bunting)

    function offscreen() {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        return c;
    }

    /** Sizes the canvas to the window at a whole-pixel scale, then redraws the cached layers. */
    function layout() {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const scale = Math.max(2, Math.min(Math.floor(vh / 180), Math.floor(vw / 130)));
        W = Math.ceil(vw / scale);
        H = Math.ceil(vh / scale);
        canvas.width = W;
        canvas.height = H;
        canvas.style.width = `${W * scale}px`;
        canvas.style.height = `${H * scale}px`;
        ctx.imageSmoothingEnabled = false;
        groundY = H - 34;
        if (rip) {
            const w = 84;
            const x = Math.round(W / 2 - w / 2);
            wall = { x, w, top: groundY - 40, bottom: groundY + 14, davidX: x + 30, davidY: groundY + 22 };
        }
        sky = drawSky();
        land = drawLand();
        front = rip ? drawFront() : null;
        const rand = seeded(7);
        hens = Array.from({ length: Math.max(4, Math.round(W / 40)) }, () => ({
            x: 10 + rand() * (W - 20),
            y: groundY + 12 + rand() * 18,
            dir: rand() < 0.5 ? -1 : 1,
            walk: 0, // seconds left walking; standing pecks otherwise
            rest: 1 + rand() * 4,
            offset: Math.floor(rand() * 2000),
        }));
        if (rip) {
            // One hen stays at the pool of blood, pecking.
            hens[1] = { ...hens[1], x: wall.davidX - 44, y: groundY + 25, dir: 1, walk: 0, rest: Infinity, pecker: true };
        }
        hens.sort((a, b) => a.y - b.y);
        clouds = Array.from({ length: Math.max(3, Math.round(W / 70)) }, () => ({
            x: rand() * W,
            y: Math.max(12, groundY - 125) + rand() * 45, // low in the sky, drifting behind the peaks (and clear of the title)
            w: 14 + Math.floor(rand() * 18),
            speed: 1.5 + rand() * 2.5,
        }));
    }

    /** Morning sky: deep blue at the top to a warm glow over the peaks, in dithered bands, and the sun. */
    function drawSky() {
        const c = offscreen();
        const g = c.getContext('2d');
        const bands = ['#3E66A8', '#5487C4', P.s, '#A6DAEE', '#F6E3A8'];
        const top = Math.max(0, groundY - 150);
        const step = Math.max(10, Math.round((groundY - 40 - top) / bands.length));
        g.fillStyle = bands[0];
        g.fillRect(0, 0, W, H);
        for (let i = 1; i < bands.length; i++) {
            const y0 = top + i * step;
            g.fillStyle = bands[i];
            g.fillRect(0, y0, W, H - y0);
            // A checkered seam of the new colour above each band.
            for (let y = y0 - 4; y < y0; y++) {
                for (let x = (y % 2); x < W; x += 2) if ((y0 - y) < 3 || (x + y) % 4 === 0) g.fillRect(x, y, 1, 1);
            }
        }
        // The sun, behind the peaks.
        const sx = Math.round(W * 0.72);
        const sy = groundY - 92;
        for (let dy = -9; dy <= 9; dy++) {
            for (let dx = -9; dx <= 9; dx++) {
                const d = dx * dx + dy * dy;
                if (d > 81) continue;
                g.fillStyle = d > 60 ? P.y : P.o;
                g.fillRect(sx + dx, sy + dy, 1, 1);
            }
        }
        return c;
    }

    /** A mountain range's ridge line: a few peaks plus a wobble, `base` px above the yard, peaks up to `height`. */
    function ridge(rand, base, height, peaks) {
        const tops = Array.from({ length: peaks }, (_, i) => ({ x: ((i + 0.3 + rand() * 0.4) / peaks) * W, h: height * (0.6 + rand() * 0.4), w: 18 + rand() * 30 }));
        const line = [];
        for (let x = 0; x < W; x++) {
            let h = base + Math.sin(x / 11 + rand() * 0.05) * 2;
            for (const p of tops) h = Math.max(h, p.h - Math.abs(x - p.x) * (p.h / p.w) * 0.9);
            line.push(Math.round(groundY - h));
        }
        return line;
    }

    /** Snowy peaks far off, a nearer blue range, the green coffee slopes with their rows of bushes, and the yard. */
    function drawLand() {
        const c = offscreen();
        const g = c.getContext('2d');
        const rand = seeded(42);
        const px = (x, y, colour) => {
            g.fillStyle = colour;
            g.fillRect(x, y, 1, 1);
        };

        // The far cordillera: pale, with snow on the tops.
        const far = ridge(rand, 40, Math.max(116, groundY * 0.5), Math.max(3, Math.round(W / 55)));
        for (let x = 0; x < W; x++) {
            for (let y = far[x]; y < groundY; y++) px(x, y, y < groundY - 96 ? P.W : y < groundY - 92 && (x + y) % 2 ? P.W : '#9DB3C7');
            // Light on the left of each slope, shade on the right.
            if (far[x] < (far[x - 1] ?? far[x])) for (let y = far[x]; y < Math.min(groundY, far[x] + 6); y++) if ((x + y) % 3) px(x, y, y < groundY - 96 ? '#DCE6EE' : '#B4C6D6');
        }
        // A nearer range, bluer and darker.
        const mid = ridge(rand, 28, 74, Math.max(3, Math.round(W / 45)));
        for (let x = 0; x < W; x++) {
            for (let y = mid[x]; y < groundY; y++) px(x, y, (x + y) % 7 === 0 ? '#5F8296' : '#6F93A6');
        }
        // The coffee slopes: rolling green hills.
        const hill = [];
        for (let x = 0; x < W; x++) hill.push(Math.round(groundY - 30 - Math.sin(x / 26) * 7 - Math.sin(x / 9 + 1) * 2));
        for (let x = 0; x < W; x++) {
            for (let y = hill[x]; y < groundY; y++) px(x, y, y - hill[x] < 2 ? P.h : P.g);
        }
        // Rows of coffee bushes following the slope, a few with red cherries.
        for (let row = 0; row < 4; row++) {
            for (let x = 2 + (row % 2) * 3; x < W - 2; x += 6) {
                const y = hill[x] + 4 + row * 7;
                if (y > groundY - 3) continue;
                g.fillStyle = P.G;
                g.fillRect(x - 1, y - 1, 3, 2);
                g.fillRect(x, y - 2, 1, 1);
                if (rand() < 0.35) px(x + (rand() < 0.5 ? -1 : 1), y - 1, P.r);
            }
        }
        // The farmhouse up on the slope, and a palm or two.
        const houseX = Math.round(W * 0.32);
        if (!rip) drawSprite(g, sprites.house.idle, houseX, hill[Math.min(W - 1, houseX)] + 14);
        drawSprite(g, sprites.palm.idle, Math.round(W * 0.06), groundY + 2);
        if (W > 220) drawSprite(g, sprites.palm.idle, Math.round(W * 0.93), groundY + 2);

        // The yard: grass tiles with a dirt path.
        for (let y = groundY; y < H; y += 16) {
            for (let x = 0; x < W; x += 16) g.drawImage(sprites.grass.idle, x, y);
        }
        g.fillStyle = P.G;
        g.fillRect(0, groundY, W, 1);
        g.drawImage(sprites.coop.idle, Math.round(W * 0.78) - Math.round(sprites.coop.idle.width / 2), groundY + 22 - sprites.coop.idle.height);
        return c;
    }

    function drawFront() {
        const c = offscreen();
        const g = c.getContext('2d');
        drawWall(g, (x, y, colour) => {
            g.fillStyle = colour;
            g.fillRect(x, y, 1, 1);
        });
        return c;
    }

    /**
     * rip: the farmhouse up close (whitewash, clay roof, a shuttered window,
     * the red base stripe), the blood David left on it and on the ground,
     * and his revolver. David himself is drawn in the loop, among the hens.
     */
    function drawWall(g, px) {
        const { x, w, top, bottom, davidX, davidY } = wall;
        // Roof tiles over an eave, a little wider than the wall.
        for (let j = 0; j < 7; j++) {
            for (let i = x - 4 + Math.max(0, 3 - j); i < x + w + 4 - Math.max(0, 3 - j); i++) px(i, top - 7 + j, (i + 2 * j) % 4 === 0 ? P.T : P.t);
        }
        g.fillStyle = P.T;
        g.fillRect(x - 4, top, w + 8, 1);
        g.fillStyle = P.c;
        g.fillRect(x, top + 1, w, bottom - top - 1);
        g.fillStyle = P.e;
        g.fillRect(x, top + 1, w, 1);
        g.fillRect(x + w - 1, top + 1, 1, bottom - top - 1); // the corner in shade
        g.fillStyle = P.r;
        g.fillRect(x, bottom - 6, w, 6);
        // A window with blue shutters and a flower box, clear of David.
        const wx = x + w - 22;
        const wy = top + 10;
        g.fillStyle = P.k;
        g.fillRect(wx, wy, 9, 9);
        g.fillStyle = P.n;
        g.fillRect(wx + 4, wy, 1, 9);
        g.fillRect(wx, wy + 4, 9, 1);
        g.fillStyle = P.b;
        g.fillRect(wx - 3, wy, 3, 9);
        g.fillRect(wx + 9, wy, 3, 9);
        [...'grgygrgyg'].forEach((k, i) => px(wx + i, wy + 9, P[k]));
        g.fillStyle = P.t;
        g.fillRect(wx, wy + 10, 9, 1);

        const head = { x: davidX - 8, y: davidY - 36 }; // the hole in the back of his head
        const rand = seeded(13);
        // The spray up the wall behind his head, thick near it and flecked further out.
        for (let i = 0; i < 70; i++) {
            const a = Math.PI * (1.05 + rand() * 0.9);
            const d = 2 + rand() * rand() * 22;
            const sx = Math.round(head.x + Math.cos(a) * d * 1.3);
            const sy = Math.round(head.y - 6 + Math.sin(a) * d);
            px(sx, sy, d < 9 && rand() < 0.6 ? P.R : P.r);
            if (rand() < 0.25) px(sx, sy + 1, P.R);
        }
        // Drips running down from the spray.
        for (let i = 0; i < 7; i++) {
            const dx = Math.round(head.x - 14 + rand() * 22);
            const dy = Math.round(head.y - 14 + rand() * 6);
            g.fillStyle = P.R;
            g.fillRect(dx, dy, 1, 3 + Math.floor(rand() * 7));
        }
        // The smear where he slid down the wall, from where his head was to where it is.
        for (let y = head.y - 12; y < head.y + 4; y++) {
            const wobble = Math.round(Math.sin(y / 3));
            g.fillStyle = P.R;
            g.fillRect(head.x - 2 + wobble, y, 3, 1);
            if (y % 3) px(head.x - 1 + wobble, y, P.r);
        }
        // The pool by his side, and the revolver where his hand dropped it.
        g.fillStyle = P.R;
        g.beginPath();
        g.ellipse(davidX - 25, davidY + 1, 15, 3, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = P.r;
        g.fillRect(davidX - 31, davidY, 7, 1);
        g.fillRect(davidX - 20, davidY + 1, 4, 1);
        drawSprite(g, sprites.revolver.idle, davidX - 12, davidY + 3, true);
    }

    /** A Colombian flag on a pole, its cloth waving: half yellow, a quarter blue, a quarter red. */
    function drawFlag(x, time, phase) {
        const poleTop = groundY - 36;
        ctx.fillStyle = P.n;
        ctx.fillRect(x, poleTop, 1, groundY + 10 - poleTop);
        ctx.fillStyle = P.o;
        ctx.fillRect(x - 1, poleTop - 1, 3, 1);
        const fw = 18;
        const fh = 12;
        for (let i = 0; i < fw; i++) {
            const wave = Math.round(Math.sin(time / 260 + phase - i / 3) * 1.3 * (i / fw + 0.2));
            for (let j = 0; j < fh; j++) {
                ctx.fillStyle = j < fh / 2 ? P.y : j < (fh * 3) / 4 ? P.b : P.r;
                if (j === 0 && (i + Math.floor(time / 260)) % 7 === 0) ctx.fillStyle = '#FFE680'; // a glint on the fold
                ctx.fillRect(x + 1 + i, poleTop + 1 + j + wave, 1, 1);
            }
        }
        return { x, y: poleTop + 1 };
    }

    /** Bunting on a sagging string between the two flag poles: little yellow, blue and red pennants. */
    function drawBunting(a, b, time) {
        const span = b.x - a.x;
        const colours = [P.y, P.b, P.r];
        for (let i = 0; i <= span; i++) {
            const t = i / span;
            const y = Math.round(a.y + (b.y - a.y) * t + Math.sin(Math.PI * t) * 10 + Math.sin(time / 700) * Math.sin(Math.PI * t));
            ctx.fillStyle = P.k;
            ctx.fillRect(a.x + i, y, 1, 1);
            if (i % 7 === 3) {
                ctx.fillStyle = colours[Math.floor(i / 7) % 3];
                ctx.fillRect(a.x + i - 2, y + 1, 5, 1);
                ctx.fillRect(a.x + i - 1, y + 2, 3, 1);
                ctx.fillRect(a.x + i, y + 3, 1, 1);
            }
        }
    }

    /** A puffy pixel cloud `w` wide with its flat bottom at (x, y). */
    function drawCloud(x, y, w) {
        const left = Math.round(x);
        ctx.fillStyle = P.W;
        ctx.fillRect(left, y - 3, w, 3);
        ctx.fillRect(left + 3, y - 6, w - 8, 3);
        ctx.fillRect(left + Math.round(w / 3), y - 8, Math.round(w / 3), 2);
        ctx.fillStyle = '#DDEBF3';
        ctx.fillRect(left + 1, y, w - 2, 1);
    }

    /* ---------- the loop ---------- */

    let last = performance.now();
    let raf = 0;
    function frame(now) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        ctx.drawImage(sky, 0, 0);
        for (const c of clouds) {
            c.x += c.speed * dt;
            if (c.x > W + 4) c.x = -c.w - 4;
            drawCloud(c.x, c.y, c.w);
        }
        ctx.drawImage(land, 0, 0);
        const left = drawFlag(Math.round(W * 0.1), now, 0);
        const right = drawFlag(Math.round(W * 0.9) - 19, now, 1.7);
        drawBunting({ x: left.x, y: left.y }, { x: right.x, y: right.y }, now);
        if (front) ctx.drawImage(front, 0, 0);

        // The hens peck about, now and then strolling off a little way.
        const davidX = rip ? wall.davidX : Math.round(W / 2);
        const davidY = rip ? wall.davidY : groundY + 22;
        if (rip) {
            // A gallinazo circling over him.
            const a = now / 2400;
            const vulture = sprites.gallinazo[Math.floor(now / 260) % 2 ? 'up' : 'down'];
            drawSprite(ctx, vulture, davidX + Math.cos(a) * 40, groundY - 72 + Math.sin(a) * 8, Math.sin(a) > 0);
        }
        const drawn = [];
        for (const hen of hens) {
            if (hen.walk > 0) {
                hen.walk -= dt;
                hen.x += hen.dir * 9 * dt;
                if (hen.x < 8 || hen.x > W - 8) hen.dir *= -1;
            } else if ((hen.rest -= dt) <= 0) {
                hen.walk = 0.6 + Math.random() * 1.6;
                hen.rest = 2 + Math.random() * 5;
                if (Math.random() < 0.5) hen.dir *= -1;
            }
            const walking = hen.walk > 0;
            const frameName = walking ? 'idle' : hen.pecker ? (Math.floor((now + hen.offset) / 220) % 3 ? 'peck' : 'idle') : frameAt(ANIM.hen, now, hen.offset);
            const bob = walking && Math.floor(now / 120) % 2 ? 1 : 0;
            drawn.push([hen.y, sprites.hen[frameName], hen.x, hen.y - bob, hen.dir < 0]);
        }
        drawn.push([davidY, rip ? sprites.davidDead.idle : sprites.david[frameAt(ANIM.david, now)], davidX, davidY, false]);
        // Two chicks hop after the first hen.
        const lead = hens[0];
        for (const k of [1, 2]) {
            const cx = lead.x - lead.dir * (7 * k);
            drawn.push([lead.y + k, sprites.chick[frameAt(ANIM.chick, now, k * 250)], cx, lead.y + k, lead.dir < 0]);
        }
        drawn.sort((a, b) => a[0] - b[0]);
        for (const [, img, x, y, flip] of drawn) drawSprite(ctx, img, Math.round(x), Math.round(y), flip);
        raf = requestAnimationFrame(frame);
    }

    layout();
    window.addEventListener('resize', layout);
    raf = requestAnimationFrame(frame);
}
