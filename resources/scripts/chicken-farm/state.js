/*
 * The Egg Finca — saved game state and the economy rules that change it.
 * Everything here is plain data (no DOM), so it saves straight to localStorage.
 * The moving things on the farm (hens walking, eggs on the ground) live in
 * world.js; only what must survive a reload is stored here.
 */

import { ADDONS, AREA_W, AREAS, COOP_LEVELS, EGG, HEN, SAVE_KEY, SHOP, START, UPGRADE_GROWTH } from './data.js';

export function createState() {
    return {
        version: 1,
        pesos: START.pesos,
        eggs: START.eggs, // collected eggs in the basket, waiting to be sold
        feed: START.feed,
        hens: START.hens,
        coops: [{ level: 0, addons: [] }], // coop i stands in coop slot i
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
        // Early saves counted box nests instead of storing coops.
        if (!saved.coops && saved.nests) {
            saved.coops = Array.from({ length: Math.min(saved.nests, 3) }, () => ({ level: 0, addons: [] }));
        }
        delete saved.nests;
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
export const coopCost = (state) => scaledCost(SHOP.coop, state.coops.length - 1);

export const areaDef = (id) => AREAS.find((a) => a.id === id);
export const hasArea = (state, id) => state.areas.includes(id);

/** The next area that can be bought (areas unlock left to right), or null. */
export function nextArea(state) {
    const next = AREAS[state.areas.length];
    return next && !next.soon ? next : null;
}

/** Coop slots in world pixels for every unlocked area, in fill order: [{ x, y, big }]. */
export function coopSlots(state) {
    return AREAS.flatMap((area, i) => (hasArea(state, area.id)
        ? area.slots.map(([x, y, big]) => ({ x: x + i * AREA_W, y, big }))
        : []));
}

export const coopRoom = (state) => coopSlots(state).length - state.coops.length;

/* ---------- coops ---------- */

export const addonDef = (id) => ADDONS.find((a) => a.id === id);

/** Laying multiplier of a coop: its level plus every comfort add-on. */
export function coopRest(coop) {
    return coop.addons.reduce((sum, id) => sum + (addonDef(id).rest || 0), COOP_LEVELS[coop.level].rest);
}

export function coopGold(coop) {
    return coop.addons.reduce((sum, id) => sum + (addonDef(id).gold || 0), EGG.goldChance);
}

export const totalCapacity = (state) => state.coops.reduce((sum, c) => sum + COOP_LEVELS[c.level].cap, 0);

/** Which coop each hen lives in (index, or -1 if there's no room): coops fill up in order. */
export function housing(state) {
    const homes = [];
    state.coops.forEach((coop, i) => {
        for (let k = 0; k < COOP_LEVELS[coop.level].cap && homes.length < state.hens; k++) homes.push(i);
    });
    while (homes.length < state.hens) homes.push(-1);
    return homes;
}

/** Why coop i can't go up a level (empty string if it can). */
export function upgradeBlock(state, i) {
    const next = COOP_LEVELS[state.coops[i].level + 1];
    if (!next) return 'Nivel máximo';
    if (next.big && !coopSlots(state)[i]?.big) return 'Needs a big slot';
    return '';
}

export function upgradeCost(state, i) {
    const nextLevel = state.coops[i].level + 1;
    const next = COOP_LEVELS[nextLevel];
    if (!next) return 0;
    const already = state.coops.filter((c) => c.level >= nextLevel).length;
    return Math.ceil((next.cost * UPGRADE_GROWTH ** already) / 100) * 100;
}

export const addonCost = (coop, addon) => addon.base * (coop.level + 1);

/** Eggs per second for the whole flock, ignoring feed (used for the stats line). Hens without a seat lay nothing. */
export function eggsPerSecond(state) {
    const rests = state.coops.map(coopRest);
    return housing(state).reduce((sum, home) => sum + (home < 0 ? 0 : rests[home]), 0) / HEN.layEvery;
}

export const feedPerSecond = (state) => state.hens / HEN.eatEvery;
export const housedHens = (state) => Math.min(state.hens, totalCapacity(state));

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

export function buyCoop(state) {
    if (coopRoom(state) <= 0 || !spend(state, coopCost(state))) return false;
    state.coops.push({ level: 0, addons: [] });
    return true;
}

export function upgradeCoop(state, i) {
    if (upgradeBlock(state, i) || !spend(state, upgradeCost(state, i))) return false;
    state.coops[i].level += 1;
    return true;
}

export function buyAddon(state, i, id) {
    const coop = state.coops[i];
    const addon = addonDef(id);
    if (coop.addons.includes(id) || coop.level < (addon.minLevel || 0)) return false;
    if (!spend(state, addonCost(coop, addon))) return false;
    coop.addons.push(id);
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
