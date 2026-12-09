/*
 * The Egg Finca — entry point.
 * ?sprites opens the sprite gallery; ?nointro skips David's intro dialog.
 * Otherwise the game boots: load the save,
 * build the UI and scene, then run a fixed-step simulation (TICK_MS) with
 * rendering on every animation frame. Autosaves on a timer and when the tab
 * is hidden or closed.
 */

import { AREA_W, AREAS, AUTOSAVE_MS, COOP_LEVELS, EGG, TEXT, TICK_MS } from './data.js';
import { renderGallery } from './render.js';
import { createScene } from './scene.js';
import { buildSprites } from './sprites.js';
import * as S from './state.js';
import { createUI, formatNumber, formatPesos } from './ui.js';
import { createWorld, henAt, pickEgg, stepWorld, syncHens } from './world.js';

const root = document.getElementById('app');
const sprites = buildSprites();
const params = new URLSearchParams(location.search);

if (params.has('sprites')) {
    root.classList.add('gallery');
    renderGallery(root, sprites);
} else {
    startGame();
}

function startGame() {
    const state = S.load();
    const world = createWorld(state);
    let resetting = false;

    // Warnings fire once, then stay quiet until the problem is fixed.
    const warned = { hungry: false, yardFull: false, homeless: false };

    const ui = createUI(root, state, sprites, {
        sell() {
            if (state.eggs === 0) return ui.say(TEXT.soldNothing, 'worried');
            const count = state.eggs;
            const pesos = S.sellAll(state);
            ui.say(`Sold ${formatNumber(count)} eggs to the neighbour: ${formatPesos(pesos)} pesos. ¡Bacano!`);
        },
        buyHen() {
            if (S.buyHen(state)) syncHens(world, true);
        },
        buyCoop() {
            if (!S.buyCoop(state)) return;
            warned.homeless = false;
            const slot = S.coopSlots(state)[state.coops.length - 1];
            scene.centerOn(slot.x);
        },
        upgradeCoop(i) {
            if (!S.upgradeCoop(state, i)) return;
            warned.homeless = false;
            const level = COOP_LEVELS[state.coops[i].level];
            ui.say(TEXT.upgraded(level.name, level.cap), 'surprised');
        },
        buyAddon(i, id) {
            S.buyAddon(state, i, id);
        },
        buyFeed() {
            if (S.buyFeed(state)) warned.hungry = false;
        },
        buyArea() {
            const area = S.nextArea(state);
            if (!S.buyArea(state)) return;
            scene.rebuild();
            scene.panTo(AREAS.indexOf(area) * AREA_W);
            ui.say(`¡Qué chimba! ${area.name} is ours. More room for the hens.`, 'surprised');
        },
        reset() {
            if (!confirm('Start over? Your farm, hens and pesos will be gone.')) return;
            resetting = true;
            S.wipe();
            location.reload();
        },
    });

    const scene = createScene(ui.sceneHost, sprites, world, { onTap });

    /** Tap on the farm: pick up an egg, poke a hen, or ask about a locked area. */
    function onTap(x, y, radius) {
        const egg = pickEgg(world, x, y, radius);
        if (egg) {
            const value = egg.gold ? EGG.goldValue : 1;
            state.eggs += value;
            state.stats.collected += value;
            scene.float(`+${value}`, egg.x, egg.y - 10, egg.gold ? 'gold' : '');
            if (state.groundEggs.length < EGG.groundCap) warned.yardFull = false;
            return;
        }
        const coop = scene.coopAt(x, y);
        if (coop >= 0) {
            ui.openCoop(coop);
            return;
        }
        const area = AREAS[Math.floor(x / AREA_W)];
        if (area && !S.hasArea(state, area.id)) {
            ui.say(area.soon ? TEXT.areaSoon(area.name) : TEXT.areaLocked(area.name, formatPesos(area.cost)));
            return;
        }
        const hen = henAt(world, x, y);
        if (hen) scene.float(TEXT.henTaps[Math.floor(Math.random() * TEXT.henTaps.length)], hen.x, hen.y - 18, 'small');
    }

    function handleEvents() {
        for (const event of world.events) {
            if (event.type === 'golden') ui.say(TEXT.golden, 'surprised');
            if (event.type === 'hungry' && !warned.hungry) {
                warned.hungry = true;
                ui.say(TEXT.hungry, 'worried', 7000);
            }
            if (event.type === 'homeless' && !warned.homeless) {
                warned.homeless = true;
                ui.say(TEXT.homeless, 'worried', 8000);
            }
            if (event.type === 'yardFull' && !warned.yardFull) {
                warned.yardFull = true;
                ui.say(TEXT.yardFull, 'worried', 7000);
            }
        }
        world.events.length = 0;
    }

    /* ---------- loop: fixed simulation steps, render every frame ---------- */

    let last = performance.now();
    let acc = 0;
    function frame(now) {
        // Cap the catch-up so a background tab doesn't fast-forward (offline progress is Phase 2).
        const dt = Math.min(Math.max(0, now - last), 1000);
        last = now;
        acc += dt;
        while (acc >= TICK_MS) {
            stepWorld(world, TICK_MS / 1000);
            acc -= TICK_MS;
        }
        handleEvents();
        scene.draw(now, dt / 1000);
        ui.update(now, { worried: state.feed <= 0 || state.groundEggs.length >= EGG.groundCap });
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    /* ---------- saving ---------- */

    const persist = () => { if (!resetting) S.save(state); };
    setInterval(persist, AUTOSAVE_MS);
    document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
    window.addEventListener('pagehide', persist);

    if (params.has('nointro')) state.seenIntro = true;
    if (!state.seenIntro) {
        ui.intro(() => {
            state.seenIntro = true;
            persist();
        });
    }
}
