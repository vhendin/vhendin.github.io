/*
 * The Egg Finca — saved game state and the economy rules that change it.
 * Everything here is plain data (no DOM), so it saves straight to localStorage.
 * The moving things on the farm (hens walking, eggs on the ground) live in
 * world.js; only what must survive a reload is stored here.
 */

import { AREA_W, AREAS, EGG, HEN, SAVE_KEY, SHOP, START } from './data.js';

export function createState() {
    return {
        version: 1,
        pesos: START.pesos,
        eggs: START.eggs, // collected eggs in the basket, waiting to be sold
        feed: START.feed,
        hens: START.hens,
        nests: START.nests,
        areas: ['casa'],
        groundEggs: [], // [{ x, y, gold }] eggs lying in the yard
        seenIntro: false,
        stats: { laid: 0, collected: 0, sold: 0, earned: 0 },
    };
}

/* ---------- save / load ---------- */

export function save(state) {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, savedAt: Date.now() }));
    } catch {
        // Private mode or full storage: the game keeps running, it just won't persist.
    }
}

/** Load the saved game, filling in any fields a newer version added. */
export function load() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return createState();
        const saved = JSON.parse(raw);
        const fresh = createState();
        return { ...fresh, ...saved, stats: { ...fresh.stats, ...saved.stats } };
    } catch {
        return createState();
    }
}

export function wipe() {
    localStorage.removeItem(SAVE_KEY);
}

/* ---------- prices ---------- */

/** Classic idle-game price curve, rounded up to a tidy 100 pesos. */
export function scaledCost({ base, growth }, bought) {
    return Math.ceil((base * growth ** bought) / 100) * 100;
}

export const henCost = (state) => scaledCost(SHOP.hen, state.hens - START.hens);
export const nestCost = (state) => scaledCost(SHOP.nest, state.nests - START.nests);

export const areaDef = (id) => AREAS.find((a) => a.id === id);
export const hasArea = (state, id) => state.areas.includes(id);

/** The next area that can be bought (areas unlock left to right), or null. */
export function nextArea(state) {
    const next = AREAS[state.areas.length];
    return next && !next.soon ? next : null;
}

/** Nest positions in world pixels for every unlocked area, in fill order. */
export function nestSlots(state) {
    return AREAS.flatMap((area, i) => (hasArea(state, area.id)
        ? area.nests.map(([x, y]) => [x + i * AREA_W, y])
        : []));
}

export const nestRoom = (state) => nestSlots(state).length - state.nests;

/** Eggs per second for the whole flock, ignoring feed (used for the stats line). */
export function eggsPerSecond(state) {
    const nested = Math.min(state.hens, state.nests * HEN.perNest);
    const loose = state.hens - nested;
    return (nested + loose / HEN.noNestSlowdown) / HEN.layEvery;
}

/* ---------- actions (each returns true if something happened) ---------- */

function spend(state, amount) {
    if (state.pesos < amount) return false;
    state.pesos -= amount;
    return true;
}

export function buyHen(state) {
    if (!spend(state, henCost(state))) return false;
    state.hens += 1;
    return true;
}

export function buyNest(state) {
    if (nestRoom(state) <= 0 || !spend(state, nestCost(state))) return false;
    state.nests += 1;
    return true;
}

export function buyFeed(state) {
    if (!spend(state, SHOP.feed.cost)) return false;
    state.feed += SHOP.feed.amount;
    return true;
}

export function buyArea(state) {
    const area = nextArea(state);
    if (!area || !spend(state, area.cost)) return false;
    state.areas.push(area.id);
    return true;
}

/** Sell every egg in the basket at the gate. Returns the pesos earned. */
export function sellAll(state) {
    const pesos = state.eggs * EGG.price;
    state.stats.sold += state.eggs;
    state.stats.earned += pesos;
    state.pesos += pesos;
    state.eggs = 0;
    return pesos;
}
