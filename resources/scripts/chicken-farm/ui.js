/*
 * The Egg Finca — DOM interface around the farm scene: top bar, David's
 * portrait dock with speech bubble, sell button, shop and the intro dialog.
 * The scene (canvas) is mounted into `sceneHost` by main.js.
 */

import { EGG, SHOP, TEXT } from './data.js';
import { eggsPerSecond, henCost, nestCost, nestRoom, nextArea } from './state.js';

/* ---------- number formatting (Spanish long scale) ---------- */

const SCALES = [
    [1e21, 'mil trillones'],
    [1e18, 'trillones'],
    [1e15, 'mil billones'],
    [1e12, 'billones'],
    [1e9, 'mil millones'],
    [1e6, 'millones'],
];

/** 12500 → "12.500"; 2_500_000 → "2,5 millones"; 1e12 → "1 billón". */
export function formatNumber(n) {
    n = Math.floor(n);
    if (Math.abs(n) < 1e6) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    for (const [value, name] of SCALES) {
        if (Math.abs(n) < value) continue;
        const x = n / value;
        const digits = x < 10 ? 2 : x < 100 ? 1 : 0;
        const num = (Math.floor(x * 10 ** digits) / 10 ** digits).toString().replace('.', ',');
        // "1 millón", "1 billón" — the singular only exists for the plain scales.
        const unit = num === '1' && !name.startsWith('mil ') ? name.replace('ones', 'ón') : name;
        return `${num} ${unit}`;
    }
    return String(n);
}

export const formatPesos = (n) => `$${formatNumber(n)}`;

/* ---------- helpers ---------- */

function el(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
}

/** Head-and-torso crop of a David frame, drawn into `canvas`. */
function drawPortrait(canvas, sprites, frame) {
    const img = sprites.david[frame];
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, img.width, canvas.height, 0, 0, img.width, canvas.height);
}

function portraitCanvas() {
    const canvas = el('canvas', 'portrait');
    canvas.width = 32;
    canvas.height = 28;
    return canvas;
}

/* ---------- the interface ---------- */

export function createUI(root, state, sprites, actions) {
    // Top bar: money, basket, feed.
    const bar = el('header', 'topbar');
    const pesos = stat(bar, '💰', 'Pesos');
    const eggs = stat(bar, '🥚', 'Eggs in the basket');
    const feed = stat(bar, '🌽', 'Feed (raciones)');
    const rate = el('div', 'rate');
    bar.append(rate);

    const layout = el('div', 'layout');
    const farm = el('div', 'farm');
    const sceneHost = el('div', 'scene-host');
    const sellBtn = el('button', 'btn btn-primary sell');
    sellBtn.type = 'button';
    sellBtn.addEventListener('click', actions.sell);
    farm.append(sceneHost, sellBtn);

    const shop = el('aside', 'shop card');
    shop.append(el('h2', '', 'La tienda'));
    const items = [
        {
            ...SHOP.hen,
            meta: () => `${state.hens} hens`,
            price: () => henCost(state),
            buy: actions.buyHen,
        },
        {
            ...SHOP.nest,
            meta: () => `${state.nests} nests · ${nestRoom(state) > 0 ? `room for ${nestRoom(state)} more` : 'no room left'}`,
            price: () => nestCost(state),
            blocked: () => (nestRoom(state) <= 0 ? 'Sin espacio' : ''),
            buy: actions.buyNest,
        },
        {
            ...SHOP.feed,
            meta: () => `${state.feed} raciones left`,
            price: () => SHOP.feed.cost,
            buy: actions.buyFeed,
        },
        {
            name: '',
            desc: '',
            dynamic: () => nextArea(state),
            meta: () => 'New area, to the right of the farm',
            price: () => nextArea(state)?.cost ?? 0,
            buy: actions.buyArea,
        },
    ].map((item) => shopRow(shop, item));

    layout.append(farm, shop);

    const footer = el('footer', 'footer');
    footer.innerHTML = '<a href="?sprites">Sprites</a> · ';
    const reset = el('button', 'linkish', 'Start over');
    reset.type = 'button';
    reset.addEventListener('click', actions.reset);
    footer.append(reset);

    root.append(bar, layout, footer);

    /* ---------- David's dock (portrait + speech bubble, top-left of the scene) ---------- */

    const dock = el('div', 'dock');
    const portrait = portraitCanvas();
    const bubble = el('div', 'bubble');
    bubble.hidden = true;
    const face = el('button', 'face');
    face.type = 'button';
    face.setAttribute('aria-label', 'Talk to David');
    face.append(portrait);
    dock.append(face, bubble);
    sceneHost.append(dock);

    let message = null; // { mood, until }
    let baseMood = 'happy';
    let shownFrame = '';
    let quip = 0;

    face.addEventListener('click', () => {
        if (!bubble.hidden) return hideBubble();
        say(TEXT.davidTaps[quip++ % TEXT.davidTaps.length]);
    });
    bubble.addEventListener('click', hideBubble);

    /** David says something; `mood` changes his face while the bubble is open. */
    function say(text, mood = 'happy', ms = 4500) {
        bubble.textContent = text;
        bubble.hidden = false;
        message = { mood, until: performance.now() + ms };
    }

    function hideBubble() {
        bubble.hidden = true;
        message = null;
    }

    function animateFace(time) {
        if (message && time > message.until) hideBubble();
        const mood = message?.mood ?? baseMood;
        // Happy David blinks now and then; other moods hold their face.
        const frame = mood === 'happy' ? (time % 3200 < 140 ? 'blink' : 'idle') : mood;
        if (frame !== shownFrame) {
            drawPortrait(portrait, sprites, frame);
            shownFrame = frame;
        }
    }

    /* ---------- per-frame refresh (cheap: only touches changed text) ---------- */

    function update(time, { worried }) {
        baseMood = worried ? 'worried' : 'happy';
        animateFace(time);
        setText(pesos, formatPesos(state.pesos));
        setText(eggs, formatNumber(state.eggs));
        setText(feed, formatNumber(state.feed));
        feed.parentElement.classList.toggle('warn', state.feed < 10);
        setText(rate, `${eggsPerSecond(state).toFixed(2).replace('.', ',')} eggs/s`);
        setText(sellBtn, state.eggs > 0
            ? `Vender ${formatNumber(state.eggs)} huevos · ${formatPesos(state.eggs * EGG.price)}`
            : 'Vender huevos (basket empty)');
        sellBtn.classList.toggle('empty', state.eggs === 0);
        for (const row of items) row.update();
    }

    function stat(parent, icon, title) {
        const box = el('div', 'stat');
        box.title = title;
        box.append(el('span', 'icon', icon));
        const value = el('span', 'value', '0');
        box.append(value);
        parent.append(box);
        return value;
    }

    function shopRow(parent, item) {
        const row = el('div', 'shop-item');
        const text = el('div', 'shop-text');
        const name = el('h3', '', item.name);
        const desc = el('p', 'desc', item.desc);
        const meta = el('p', 'meta');
        text.append(name, desc, meta);
        const btn = el('button', 'btn price');
        btn.type = 'button';
        btn.addEventListener('click', () => item.buy());
        row.append(text, btn);
        parent.append(row);
        return {
            update() {
                if (item.dynamic) {
                    const def = item.dynamic();
                    row.hidden = !def;
                    if (!def) return;
                    setText(name, def.name);
                    setText(desc, def.desc);
                }
                setText(meta, item.meta());
                const blocked = item.blocked?.() || '';
                const price = item.price();
                setText(btn, blocked || formatPesos(price));
                btn.disabled = !!blocked || state.pesos < price;
            },
        };
    }

    /* ---------- intro dialog (first visit) ---------- */

    function intro(onDone) {
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card');
        const big = portraitCanvas();
        drawPortrait(big, sprites, 'idle');
        const line = el('p');
        const next = el('button', 'btn btn-primary');
        next.type = 'button';
        card.append(big, line, next);
        backdrop.append(card);
        document.body.append(backdrop);
        let i = 0;
        const show = () => {
            line.textContent = TEXT.intro[i];
            next.textContent = i < TEXT.intro.length - 1 ? 'Siga…' : '¡Hágale!';
        };
        next.addEventListener('click', () => {
            if (++i < TEXT.intro.length) return show();
            backdrop.remove();
            onDone();
        });
        show();
        next.focus();
    }

    return { sceneHost, update, say, intro };
}
