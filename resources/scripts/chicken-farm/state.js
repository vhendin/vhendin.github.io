/*
 * David's Chicken Farm — saved game state and the economy rules that change it.
 * Everything here is plain data (no DOM), so it saves straight to localStorage.
 * The moving things on the farm (hens walking, eggs on the ground) live in
 * world.js; only what must survive a reload is stored here.
 */

import {
    ADDONS, AREA_W, AREAS, BASKET_WARN, BASKETS, BELT, BENDICIONES, BOOSTS, CHANNELS, CHUCHA, COOP_LEVELS, COOP_SELL, DEFENCES, DISEASE, EGG, ESCOPETA, FEED_ORDER, FOX, GALLERA, GUARD, HEN, INCUBATOR, INSPECTOR, NEIGHBOUR, OFICINA, OLD_HENS, PERKS, PLANTA, RULETA, SAVE_KEY, SHOP, SPEEDS, START, THREATS, UPGRADE_GROWTH, VACUNA, VEGANOS, WORKERS, LADRON, APAGON,
} from './data.js';
import { guarded, MUCHACHOS_STOPPER } from './muchachos.js';
import { TASER_MISS, TASER_STOPPER, armed, sulking } from './taser.js';

export function createState() {
    return {
        version: 1,
        pesos: START.pesos,
        eggs: START.eggs, // collected eggs in the basket, waiting to be sold
        basketAges: START.eggs ? [{ n: START.eggs, age: 0 }] : [], // the same eggs in batches [{ n, age }], oldest first; `age` in game seconds
        feed: START.feed,
        feedOrder: null, // { on } once the agropecuaria's standing order is bought
        feedGift: false, // the agropecuaria's one free sack, for a farm out of feed and too broke to buy any, is used
        hens: START.hens,
        henAges: [{ n: START.hens, age: 0 }], // the same hens in batches [{ n, age }], oldest first (hen order): `age` in game seconds
        retired: 0, // hens retired to the pasture, ever
        boosts: { next: BOOSTS.first, on: {} }, // `next`: game seconds until a boost turns up (counting from BOOSTS.minHens hens); `on`: game seconds left of each running boost, by id
        ruleta: { charged: 1, at: null, bought: 0, extra: 0 }, // `charged`: free spins saved up (RULETA.bank at most); `at`: when (ms) the next one started charging; `bought`: spins bought since the last one charged; `extra`: free spins the wheel gave
        incubator: null, // { level, eggs, timer, chicks: [{ n, timer }] } once la incubadora is bought: eggs hatching (`timer` game seconds left), chicks growing
        planta: null, // la planta de beneficio once bought: see buyPlanta
        gallera: null,
        oficina: null, // { dead, level, letter, deal } once la gallera is built: see oficina.js
        muchachos: null, // los muchachos from the Coliseo on: see muchachos.js
        sicarios: null, // { timer } from the first win in the pit: game seconds to the sicarios' next visit (sicarios.js) // la gallera once built: see gallera.js
        coops: [{ level: 0, addons: [], slot: 0 }], // left to right; `slot` = its index in coopSlots(), `tray` = eggs in its roll-out tray
        belt: false, // the banda transportadora is bought
        areas: ['casa'],
        basket: 0, // BASKETS level: how many eggs can wait to be sold
        groundEggs: [], // [{ x, y, gold, age }] eggs lying in the yard; `age` in game seconds
        speed: 1, // game speed, one of SPEEDS
        // The neighbour's visit: away → coming → here → leaving → away.
        buyer: { phase: 'away', timer: NEIGHBOUR.firstVisit, x: -12, name: NEIGHBOUR.names[0], want: 0, bought: 0 },
        workers: [], // hired worker ids
        perks: [], // bought perk ids
        // Sales channels bought, by id: { on, timer } (+ `owed` for the tienda's fiado).
        channels: {},
        threatTimer: null, // game seconds until the next threat; null until the flock first reaches THREATS.minHens
        defences: [], // bought defence ids
        escopeta: false, // la escopeta is bought
        robotBroken: false, // a shot hit the Recogetrón: it stands still until repaired
        haywire: 0, // game seconds a zapped Recogetrón runs wild before it breaks (taser.js)
        sulk: {}, // pet kind → game seconds it hides under the house after a zap (taser.js)
        shells: 0, // shells for it
        guard: null, // { pay, asleep, mode, gun } once la torre is bought: `pay` = game seconds to his next wage; `asleep` = unpaid, he sleeps until there's money; `mode` = his orders, 'wait' or 'shoot'; `gun` = his gun, an index in GUARD.guns (data.js GUARD)
        memorials: [], // [{ x, age }] a cross by the fence for every hen killed; `age` in game seconds
        vacunaTimer: null, // game seconds until la vacuna comes; null until the cash first reaches VACUNA.minPesos
        diseaseTimer: null, // game seconds until the next outbreak (and its gallinazo); null until the flock first reaches DISEASE.minHens
        vaccinated: 0, // hens the vet has vaccinated (vacunación); more than the flock means all of it
        vetTimer: 0, // game seconds until the vet's next round
        pending: null, // visitors and a threat a reload must bring back: see pendingVisits in world.js
        goal: 0, // index in GOALS of David's current goal
        goalOpen: false, // the current goal has been announced (goals.js)
        seenIntro: false,
        tips: [], // ids of David's tips already shown (tips.js)
        said: {}, // how often David has said each everyday line (main.js routine)
        bendiciones: { n: 0, fincas: 0, earned: 0 }, // what selling farms left him: blessings, farms sold, pesos earned on them (bendiciones.js)
        // For tuning (the pause menu's Copy save): a sample every minute of play, [played, away, earned, pesos, hens] (recordPlay).
        history: [],
        stats: { played: 0, away: 0, goalsAt: {}, laid: 0, collected: 0, sold: 0, earned: 0, sancocho: 0, rotted: 0, killed: 0, died: 0, eaten: 0, vacuna: 0, broken: 0, boosts: 0, spins: 0, shots: 0, police: 0, wages: 0, sick: 0, culled: 0, cal: 0, vet: 0, beneficiados: 0, engorde: 0, meat: 0, meatEarned: 0, almohadas: 0, almohadaEarned: 0, inspector: 0, sealed: 0, carne: 0, empanadas: 0, freed: 0, stolen: 0, locked: 0, apagones: 0, apagonLost: 0, diesel: 0, generated: 0, peleas: 0, peleasWon: 0, apostado: 0, galleraNet: 0, gallosLost: 0, tramposos: 0, envenenados: 0, sicarios: 0, sicariosKilled: 0, retenes: 0, cartas: 0, lavado: 0, incautado: 0, muertos: 0, muchachos: 0 },
    };
}

/* ---------- time played, for tuning ---------- */

const SAMPLE_EVERY = 60; // game seconds of play between two history samples
const HISTORY_MAX = 1000; // more than this: every other sample goes, so old history gets coarser

/**
 * Count `dt` game seconds of play (stats.played) and take a history sample
 * every minute of it, so an exported save shows how the farm grew: game
 * seconds played and away (stats.away, offline.js), pesos earned, cash and
 * hens at that point.
 */
export function recordPlay(state, dt) {
    const s = state.stats;
    s.played += dt;
    const last = state.history.at(-1);
    if (last && s.played < last[0] + SAMPLE_EVERY) return;
    state.history.push([Math.round(s.played), Math.round(s.away), Math.round(s.earned), Math.round(state.pesos), state.hens]);
    if (state.history.length > HISTORY_MAX) state.history = state.history.filter((_, i) => i % 2 === 0);
}

/* ---------- save / load ---------- */

/** Save `state`, as of `savedAt` (the time the next load catches up from). */
export function save(state, savedAt = Date.now()) {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, savedAt }));
    } catch {
        // Private mode or full storage: the game keeps running, it just won't persist.
    }
}

/** Load the saved game, filling in any fields a newer version added. */
export function load() {
    try {
        return parseSave(localStorage.getItem(SAVE_KEY));
    } catch {
        return createState();
    }
}

/** A saved game from its JSON (null: a new farm), with the fields a newer version added filled in. Throws on bad JSON. */
export function parseSave(raw) {
    if (!raw) return createState();
    const saved = JSON.parse(raw);
    const fresh = createState();
    // Early saves counted box nests instead of storing coops.
    if (!saved.coops && saved.nests) {
        saved.coops = Array.from({ length: Math.min(saved.nests, 3) }, () => ({ level: 0, addons: [] }));
    }
    delete saved.nests;
    // Saves from before coops chose their slot: coop i stood in slot i.
    (saved.coops || []).forEach((coop, i) => { if (coop.slot === undefined) coop.slot = i; });
    if (!SPEEDS.includes(saved.speed)) saved.speed = 1;
    // Saves from before basket ages (or out of step with the count): the basket's eggs start fresh.
    const aged = (saved.basketAges || []).reduce((sum, b) => sum + b.n, 0);
    if (aged !== (saved.eggs || 0)) saved.basketAges = saved.eggs ? [{ n: saved.eggs, age: 0 }] : [];
    // Saves from before hen ages: the whole flock starts young.
    const flock = (saved.henAges || []).reduce((sum, b) => sum + b.n, 0);
    if (saved.hens !== undefined && flock !== saved.hens) saved.henAges = saved.hens ? [{ n: saved.hens, age: 0 }] : [];
    // La planta from before its threats (or a later field): the fields it lacks start fresh.
    if (saved.planta) saved.planta = { ...newPlanta(), ...saved.planta, timers: { ...saved.planta.timers } };
    // Seats to refill only count with la incubadora (sendToPlanta): without one there are none.
    if (saved.planta && !saved.incubator) saved.planta.refill = 0;
    return { ...fresh, ...saved, channels: saved.channels || {}, buyer: { ...fresh.buyer, ...saved.buyer }, boosts: { ...fresh.boosts, ...saved.boosts }, ruleta: { ...fresh.ruleta, ...saved.ruleta }, bendiciones: { ...fresh.bendiciones, ...saved.bendiciones }, stats: { ...fresh.stats, ...saved.stats } };
}

export function wipe() {
    localStorage.removeItem(SAVE_KEY);
}

/** There is a saved game (the title screen offers "Continuar"). */
export function hasSave() {
    try {
        return localStorage.getItem(SAVE_KEY) !== null;
    } catch {
        return false;
    }
}

/* ---------- prices ---------- */

/** Las Bendiciones de la Abuela: what everything the farm sells pays, × this (1 on a first farm). */
export const blessed = (state) => 1 + BENDICIONES.each * (state.bendiciones?.n || 0);

/** Classic idle-game price curve, rounded up to a tidy 100 pesos. */
export function scaledCost({ base, growth }, bought) {
    return Math.ceil((base * growth ** bought) / 100) * 100;
}

/** Hens: `base × (1 + bought/step)^power`, rounded up to 100 pesos; `count` = the flock before buying. */
function henPrice(count) {
    const { base, step, power } = SHOP.hen;
    return Math.ceil((base * (1 + (count - START.hens) / step) ** power) / 100) * 100;
}
export const henCost = (state) => henPrice(state.hens);

/** What buying back `n` lost hens costs: the flock's next `n` hens, one at a time. */
export function rebuyCost(state, n) {
    let total = 0;
    for (let k = 0; k < n; k++) total += henPrice(state.hens + k);
    return total;
}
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

/** Where each coop stands, in world pixels: [{ x, y, big }] in coop order. */
export function coopSpots(state) {
    const slots = coopSlots(state);
    return state.coops.map((coop) => slots[coop.slot]);
}

/** Indices (into coopSlots) of the slots with no coop, left to right. */
export function freeSlots(state) {
    const taken = new Set(state.coops.map((c) => c.slot));
    return coopSlots(state).map((_, i) => i).filter((i) => !taken.has(i));
}

/* ---------- coops ---------- */

export const addonDef = (id) => ADDONS.find((a) => a.id === id);

/** Laying multiplier of a coop: its level plus every comfort add-on. */
export function coopRest(coop) {
    return coop.addons.reduce((sum, id) => sum + (addonDef(id).rest || 0), COOP_LEVELS[coop.level].rest);
}

export function coopGold(coop) {
    return coop.addons.reduce((sum, id) => sum + (addonDef(id).gold || 0), EGG.goldChance);
}

/** Roll-out nests: the coop's eggs go into its tray (of `trayCap` eggs) instead of the yard. */
export const hasRollout = (coop) => coop.addons.some((id) => addonDef(id)?.rollout);
export const trayCap = (coop) => (hasRollout(coop) ? COOP_LEVELS[coop.level].tray || 0 : 0);

/** Move a coop's tray into the basket (as much as fits). Returns the eggs moved. */
export function emptyTray(state, i) {
    const coop = state.coops[i];
    const count = Math.min(coop.tray || 0, basketCap(state) - state.eggs);
    if (count <= 0) return 0;
    coop.tray -= count;
    putEggs(state, count);
    state.stats.collected += count;
    return count;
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
    if (!next) return 'Max level';
    if (next.big && !coopSlots(state)[state.coops[i].slot]?.big) return 'Needs a big slot';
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

/* ---------- basket, buyer, workers ---------- */

export const basketCap = (state) => BASKETS[state.basket].cap;
export const basketLife = (state) => BASKETS[state.basket].life;
export const nextBasket = (state) => BASKETS[state.basket + 1] || null;

/* The basket keeps its eggs in batches by age (state.basketAges, oldest first),
 * next to the plain count in state.eggs. Everything that adds or takes basket
 * eggs goes through putEggs/takeEggs so the two stay in step. */

const BATCH = 5; // game seconds: eggs added within this of the newest batch join it

/** Add `count` fresh eggs to the basket (the caller checks there's room). */
export function putEggs(state, count) {
    if (count <= 0) return;
    const newest = state.basketAges[state.basketAges.length - 1];
    if (newest && newest.age < BATCH) newest.n += count;
    else state.basketAges.push({ n: count, age: 0 });
    state.eggs += count;
}

/** Take `count` eggs out of the basket, oldest first. Returns the batches taken. */
export function takeEggs(state, count) {
    const taken = [];
    count = Math.min(count, state.eggs);
    state.eggs -= count;
    while (count > 0) {
        const oldest = state.basketAges[0];
        const n = Math.min(oldest.n, count);
        taken.push({ n, age: oldest.age });
        oldest.n -= n;
        count -= n;
        if (!oldest.n) state.basketAges.shift();
    }
    return taken;
}

/** Put batches from takeEggs back where they were (in front: they're the oldest). */
export function returnEggs(state, batches) {
    state.basketAges.unshift(...batches);
    state.eggs += batches.reduce((sum, b) => sum + b.n, 0);
}

/** Basket eggs age by `dt` game seconds (faster in the cuarto frío during an apagón); the ones past the basket's shelf life are thrown out. Returns how many. */
export function ageBasket(state, dt) {
    const life = basketLife(state);
    let rotted = 0;
    // An apagón warms up the cuarto frío: its eggs go off faster.
    const warm = state.basket >= 3 && powerOut(state) ? APAGON.eggAge : 1;
    for (const batch of state.basketAges) batch.age += dt * warm;
    while (state.basketAges.length && state.basketAges[0].age >= life) rotted += state.basketAges.shift().n;
    state.eggs -= rotted;
    state.stats.rotted += rotted;
    return rotted;
}

/** Eggs in the basket that go bad within BASKET_WARN game seconds. */
export function eggsRottingSoon(state) {
    const soon = basketLife(state) - BASKET_WARN;
    return state.basketAges.reduce((sum, b) => sum + (b.age >= soon ? b.n : 0), 0);
}

/** Put a collected egg (worth `value`) in the basket, if it fits. */
export function addToBasket(state, value) {
    if (state.eggs + value > basketCap(state)) return false;
    putEggs(state, value);
    state.stats.collected += value;
    return true;
}

/**
 * How many eggs the neighbour asks for on this visit: a handful, plus her
 * share of what the flock lays that the active sales channels don't already take.
 */
export function buyerWants(state) {
    const [min, max] = NEIGHBOUR.want;
    const [a, b] = NEIGHBOUR.every;
    const handful = min + Math.floor(Math.random() * (max - min + 1));
    const left = Math.max(0, eggsPerSecond(state) - channelRate(state));
    return Math.min(NEIGHBOUR.maxWant, handful + Math.round(left * ((a + b) / 2) * NEIGHBOUR.spread));
}

/* ---------- sales channels ---------- */

export const channelDef = (id) => CHANNELS.find((c) => c.id === id);
export const channelActive = (state, id) => !!state.channels[id]?.on;

/** Why a channel can't be bought yet (empty string if it can). */
export function channelBlock(state, def) {
    if (def.oficina && !state.oficina?.deal) return 'Needs a deal with la oficina';
    if (def.needsArea && !hasArea(state, def.needsArea)) return `Needs ${areaDef(def.needsArea).name}`;
    if (def.needsChannel && !state.channels[def.needsChannel]) return `Needs ${channelDef(def.needsChannel).name}`;
    if (def.needsBasket && state.basket < def.needsBasket) return `Needs a ${BASKETS[def.needsBasket].name}`;
    if (def.needsPlanta !== undefined && (state.planta?.level ?? -1) < def.needsPlanta) {
        return def.needsPlanta ? `Needs the ${PLANTA.levels[def.needsPlanta].name}` : `Needs ${PLANTA.name.replace(/^La /, 'la ')}`;
    }
    return '';
}

/**
 * Where a channel's pickup is on the road, from its timer alone (nothing is
 * saved): { x, phase } with phase 'coming', 'here' or 'leaving', or null when
 * it's away or paused. 'leaving' covers the moments after any pickup, so the
 * scene only shows it after it saw the vehicle arrive.
 */
export function channelVisit(state, def) {
    const channel = state.channels[def.id];
    const v = def.visit;
    if (!v || !channel?.on) return null;
    const drive = (v.stopX + 32) / v.speed;
    const t = channel.timer;
    if (t <= v.stay) return { x: v.stopX, phase: 'here' };
    if (t <= v.stay + drive) return { x: v.stopX - (t - v.stay) * v.speed, phase: 'coming' };
    const gone = def.every - t;
    if (gone < drive) return { x: v.stopX - gone * v.speed, phase: 'leaving' };
    return null;
}

/** Eggs per second all active channels take, at most. A surplus buyer (the plant) only takes leftovers, so the neighbour still gets her share. Meat buyers take no eggs. */
export const channelRate = (state) => CHANNELS.reduce((sum, c) => sum + (channelActive(state, c.id) && !c.surplus && !c.meat ? c.take / c.every : 0), 0);

/** Eggs a surplus buyer leaves in the basket: the other active egg channels' next pickups. */
const surplusReserve = (state, def) => (def.surplus
    ? CHANNELS.reduce((sum, c) => sum + (c !== def && !c.meat && channelActive(state, c.id) ? c.take : 0), 0)
    : 0);

/** Pesos the tienda owes on fiado (including the ones it will never pay). */
export const fiadoOwed = (state) => (state.channels.tienda?.owed || []).reduce((sum, o) => sum + o.pesos, 0);

/**
 * A channel collects: takes up to `take` eggs from the basket and pays for
 * them (the tienda only promises to). The supermarket fines missing eggs.
 * The plant (a surplus buyer) leaves the other channels' pickups in the basket.
 * A meat buyer takes la planta's pieces instead (sellMeat).
 * Returns { count, pesos, fine }.
 */
export function sellToChannel(state, id) {
    const def = channelDef(id);
    if (def.meat) return sellMeat(state, def);
    const count = Math.max(0, Math.min(state.eggs - surplusReserve(state, def), def.take));
    takeEggs(state, count);
    const { broken, pesos } = handOver(state, count, def.price);
    let fine = 0;
    if (def.after) {
        const [a, b] = def.after;
        if (count) state.channels[id].owed.push({ pesos, timer: a + Math.random() * (b - a), bad: Math.random() < def.never });
    } else {
        state.pesos += pesos;
        state.stats.earned += pesos;
    }
    if (def.penalty) {
        fine = Math.min(state.pesos, (def.take - count) * def.penalty);
        state.pesos -= fine;
    }
    // La oficina's camioneta: the money is counted, and now and then the Fiscalía followed it (a raid seizes cash).
    let seized = 0;
    if (def.oficina) {
        state.stats.lavado += pesos;
        if (count && Math.random() < OFICINA.raid.chance) {
            seized = Math.min(state.pesos, Math.max(OFICINA.raid.min, Math.round((state.pesos * OFICINA.raid.share) / 1_000) * 1_000));
            state.pesos -= seized;
            state.stats.incautado += seized;
            fine = seized;
        }
    }
    return { count, pesos, fine, broken, seized };
}

/**
 * `count` eggs, already out of the basket, go to a buyer at `price` each.
 * With aguardiente running the price goes up, and some break on the way:
 * they're gone, but not paid. Returns { broken, pesos } (pesos not yet paid out).
 */
function handOver(state, count, price) {
    const drunk = boostOn(state, 'aguardiente') ? boostDef('aguardiente') : null;
    const broken = drunk ? Math.round(count * drunk.breaks) : 0;
    state.stats.sold += count - broken;
    state.stats.broken += broken;
    return { broken, pesos: Math.round((count - broken) * price * (drunk ? drunk.price : 1) * blessed(state)) };
}

/* ---------- boosts ---------- */

export const boostDef = (id) => BOOSTS.kinds.find((b) => b.id === id);
export const boostOn = (state, id) => (state.boosts.on[id] || 0) > 0;

/** The running boosts' multiplier for `key` (work, lay, …): 1 with none running. */
export function boostFactor(state, key) {
    let factor = 1;
    for (const def of BOOSTS.kinds) if (def[key] && boostOn(state, def.id)) factor *= def[key];
    return factor;
}

/** Start a boost (or start its clock again). */
export function useBoost(state, id) {
    state.boosts.on[id] = boostDef(id).lasts;
    state.stats.boosts += 1;
}

/** Running boosts count down by `dt` game seconds. Returns the ids that just ran out. */
export function tickBoosts(state, dt) {
    const ended = [];
    for (const [id, left] of Object.entries(state.boosts.on)) {
        if (left - dt > 0) state.boosts.on[id] = left - dt;
        else {
            delete state.boosts.on[id];
            ended.push(id);
        }
    }
    return ended;
}

/** Counts down to the next boost (from BOOSTS.minHens hens); true when one is due. */
export function boostDue(state, dt) {
    if (state.hens < BOOSTS.minHens) return false;
    state.boosts.next -= dt;
    if (state.boosts.next > 0) return false;
    const [a, b] = BOOSTS.every;
    state.boosts.next = a + Math.random() * (b - a);
    return true;
}

export const workerDef = (id) => WORKERS.find((w) => w.id === id);
export const perkDef = (id) => PERKS.find((p) => p.id === id);
export const hasPerk = (state, id) => state.perks.includes(id);

/** A worker's name mid-sentence: "el sobrino", "los primos", but "Recogetrón 3000". */
export const workerTitle = (def) => def.name.replace(/^(El|Los) /, (article) => article.toLowerCase());

/** How many of a worker are hired (the primos can be hired more than once). */
export const workerCount = (state, id) => state.workers.filter((w) => w === id).length;

/** What hiring the next one costs: `cost × growth^(already hired)`, rounded up to 100 pesos. */
export function workerCost(state, id) {
    const def = workerDef(id);
    return Math.ceil((def.cost * (def.growth || 1) ** workerCount(state, id)) / 100) * 100;
}

/** Why a worker can't be hired (empty string if he can): all hired, or something missing. */
export function workerBlock(state, id) {
    const def = workerDef(id);
    if (workerCount(state, id) >= (def.max || 1)) return 'hired';
    if (def.needsArea && !hasArea(state, def.needsArea)) return `Needs ${areaDef(def.needsArea).name}`;
    if (def.needsWorker && !state.workers.includes(def.needsWorker)) return `Needs ${workerTitle(workerDef(def.needsWorker))}`;
    return '';
}

/** A worker's walking speed, phone-break scale, gate selling, scoop radius and pick-up time scale, with perks (his family's, for the primos). */
export function workerStats(state, id) {
    const def = workerDef(id);
    const perks = PERKS.filter((p) => p.worker === (def.family || id) && hasPerk(state, p.id));
    return {
        speed: def.speed * (1 + perks.reduce((sum, p) => sum + (p.speed || 0), 0)),
        phone: perks.reduce((scale, p) => scale * (p.phone ?? 1), 1),
        sells: perks.some((p) => p.sells),
        scoop: Math.max(0, ...perks.map((p) => p.scoop || 0)),
        pick: perks.reduce((scale, p) => scale * (p.pick ?? 1), 1),
    };
}

/**
 * Eggs per second one hen lays in a coop with laying multiplier `rest`: the
 * laying clock, plus the walk to the nest and the sit (those don't speed up).
 */
export const henRate = (rest) => 1 / (HEN.layEvery / rest + HEN.nestTrip + HEN.sitSeconds);

/** Eggs per second for the whole flock, ignoring feed (used for the stats line). Hens without a seat lay nothing. */
export function eggsPerSecond(state) {
    const rests = state.coops.map(coopRest);
    const old = oldHens(state);
    return housing(state).reduce((sum, home, i) => sum + (home < 0 ? 0 : henRate(rests[home] * henFactor(state, i, old))), 0);
}

/* ---------- the flock's age ---------- */

/* Hens are a count (state.hens) plus their ages in batches (state.henAges,
 * oldest first). Hen i of the flock is the i-th oldest, so the first
 * oldHens() hens in hen order are the old ones; they also get the first seats. */

const HEN_BATCH = 30; // game seconds: hens bought within this of the newest batch join it

/** Hens age by `dt` game seconds. */
export function ageFlock(state, dt) {
    for (const batch of state.henAges) batch.age += dt;
}

/** How many hens are old (past HEN.oldAfter). */
export const oldHens = (state) => state.henAges.reduce((sum, b) => sum + (b.age >= HEN.oldAfter ? b.n : 0), 0);

/** How many hens are old enough to die of old age (past HEN.dieAfter): the first ones in hen order. */
export const dyingHens = (state) => state.henAges.reduce((sum, b) => sum + (b.age >= HEN.dieAfter ? b.n : 0), 0);

/** The oldest hen is close to the age hens start dying at (and isn't the only hen, who never dies). */
export const nearDeath = (state) => state.hens > 1 && (state.henAges[0]?.age ?? 0) >= HEN.dieAfter - HEN.dieWarn;

/** Hen i (in hen order) dies of old age: no cross, no fox to blame. */
export function henDied(state, i) {
    removeHen(state, i);
    state.stats.died += 1;
}

/** Old hens that can leave: all of them, but David keeps at least one hen. */
export const leavingHens = (state) => Math.min(oldHens(state), state.hens - 1);

/** The pasture's laying bonus for the whole flock (0.05 = +5%). */
export const pastureBonus = (state) => Math.min(OLD_HENS.maxBonus, state.retired * OLD_HENS.bonus);

/** Laying multiplier of hen i (in hen order) on top of her coop's: old hens lay slower; the pasture helps everyone; plucked hens without a ruana shiver. */
export const henFactor = (state, i, old = oldHens(state)) => (i < old ? HEN.oldRate : 1) * (1 + pastureBonus(state)) * (naked(state) ? PLANTA.desplume.lay : 1);

/** What the sancocho pays for the leaving hens: a share of what each cost at her place in the flock. */
export function sancochoPay(state) {
    let pesos = 0;
    for (let k = 1; k <= leavingHens(state); k++) pesos += henPrice(state.hens - k) * OLD_HENS.sancocho;
    return Math.round((pesos * blessed(state)) / 100) * 100;
}

/** Take the leaving (old) hens out of the flock, oldest first. Returns how many left. */
const removeOldHens = (state) => removeOldest(state, leavingHens(state));

/** Take `count` hens out of the front of the flock (the oldest). Returns `count`. */
function removeOldest(state, count) {
    const left = count;
    state.hens -= count;
    while (count > 0) {
        const oldest = state.henAges[0];
        const n = Math.min(oldest.n, count);
        oldest.n -= n;
        count -= n;
        if (!oldest.n) state.henAges.shift();
    }
    return left;
}

/** Old hens go to the pasture. Returns how many (0 if none). */
export function retireHens(state) {
    const count = removeOldHens(state);
    state.retired += count;
    return count;
}

/* ---------- la incubadora ---------- */

export const incubatorDef = (state) => (state.incubator ? INCUBATOR.levels[state.incubator.level] : null);
export const nextIncubator = (state) => INCUBATOR.levels[state.incubator ? state.incubator.level + 1 : 0] || null;
/** Chicks growing up, waiting to take an old hen's seat. */
export const pendingChicks = (state) => (state.incubator ? state.incubator.chicks.reduce((sum, c) => sum + c.n, 0) : 0);

/** Buy la incubadora, or its next level. */
export function buyIncubator(state) {
    const next = nextIncubator(state);
    if (!next || !spend(state, next.cost)) return false;
    if (state.incubator) state.incubator.level += 1;
    else state.incubator = { level: 0, eggs: 0, timer: 0, chicks: [] };
    return true;
}

/** Seats la incubadora has to fill: the old hens', and those of the old hens that went to la planta on their own. */
export const seatsToRenew = (state) => oldHens(state) + (state.planta?.refill || 0);

/**
 * `k` grown chicks take the seats of the oldest hens (old ones only), who
 * retire to the pasture, then those the old hens la planta took left empty
 * (they join the flock). Returns how many chicks found a seat.
 */
export function renewHens(state, k) {
    const added = Math.min(k, state.planta?.refill || 0);
    if (added) {
        state.planta.refill -= added;
        state.hens += added;
        addYoung(state, added);
    }
    k = Math.min(k - added, oldHens(state));
    if (k <= 0) return added;
    for (let left = k; left > 0;) {
        const oldest = state.henAges[0];
        const n = Math.min(oldest.n, left);
        oldest.n -= n;
        left -= n;
        if (!oldest.n) state.henAges.shift();
    }
    addYoung(state, k);
    state.retired += k;
    return k + added;
}

/** `n` young hens at the young end of the flock's ages (the hen count is the caller's). */
function addYoung(state, n) {
    const newest = state.henAges[state.henAges.length - 1];
    if (newest && newest.age < HEN_BATCH) newest.n += n;
    else state.henAges.push({ n, age: 0 });
}

/* ---------- la planta de beneficio ---------- */

/*
 * state.planta, once bought: { level, auto, queue, timer, stock, worth, refill, …, sealed, timers }.
 * `auto`: old hens go in on their own. `queue`: birds in the corral, in
 * batches [{ n, cap }], `cap` being the most one of them can be worth
 * (PLANTA.share × what a hen cost at her place in the flock; none for a
 * broiler). `timer`: game seconds to the next bird done. `stock`: pieces in
 * storage, `worth` their pesos together. `refill`: seats of old hens that went
 * in on their own, for la incubadora to fill (seatsToRenew).
 * Down: `plumas` handfuls of feathers in the shed (from the desplumadora up,
 * one a bird, and from live plucking), `almohadas` la abuela sews pillows from
 * them (`sewTimer`: game seconds to her next one), `desplume` the hens are
 * plucked alive, `ruanas` they wear ruanas (and lay as before).
 * Its threats (potrero.js): `sealed` game seconds left under the
 * inspector's seal; `timers` game seconds to each threat's next visit, by
 * kind ('inspector', 'veganos', 'ladron', 'apagon'), missing until la planta
 * reaches its level. `carne`: David has his fake food handling
 * certificate, `carneUp` it's on the wall, `carneSeen` the inspector's visits in a row that found it there.
 * `candado`: the cold room's padlock is bought.
 * `generador`: the Planta eléctrica is bought. `apagon`: game seconds left
 * of a power cut, `dark` how long it's been on, `rot` the fraction of a
 * piece going off, `lost` the pieces it cost so far and `lostWorth` their pesos.
 */

/** A new planta, at its first level. */
const newPlanta = () => ({ level: 0, auto: false, queue: [], timer: PLANTA.levels[0].every, stock: 0, worth: 0, refill: 0, plumas: 0, almohadas: false, sewTimer: 0, desplume: false, ruanas: false, sealed: 0, carne: false, carneUp: false, carneSeen: 0, candado: false, generador: false, apagon: 0, dark: 0, rot: 0, lost: 0, lostWorth: 0, timers: {} });

export const plantaDef = (state) => (state.planta ? PLANTA.levels[state.planta.level] : null);
export const nextPlanta = (state) => PLANTA.levels[state.planta ? state.planta.level + 1 : 0] || null;

/** Why la planta can't be built yet (empty string if it can). */
export const plantaBlock = (state) => (hasArea(state, PLANTA.needsArea) ? '' : `Needs ${areaDef(PLANTA.needsArea).name}`);

/** Build la planta, or its next level. */
export function buyPlanta(state) {
    const next = nextPlanta(state);
    if (!next || plantaBlock(state) || !spend(state, next.cost)) return false;
    if (state.planta) {
        state.planta.level += 1;
        state.planta.timer = Math.min(state.planta.timer, next.every);
    } else {
        state.planta = newPlanta();
    }
    return true;
}

export function togglePlantaAuto(state) {
    if (!state.planta) return false;
    state.planta.auto = !state.planta.auto;
    return true;
}

/** Hens waiting in the corral. */
export const plantaQueue = (state) => (state.planta ? state.planta.queue.reduce((sum, b) => sum + b.n, 0) : 0);

/** Hens that can go to la planta: all but one (David keeps the last). */
export const sendableHens = (state) => Math.max(0, state.hens - 1);

/** The most a hen at place `count` of the flock can be worth in la planta: PLANTA.share of what she cost. */
const henCap = (count) => henPrice(Math.max(0, count)) * PLANTA.share;

/** What a piece from the next hen sent is worth at today's level: the level's price, at most her cap. */
export const pieceWorth = (state) => Math.round(Math.min(plantaDef(state)?.price || 0, henCap(state.hens - 1)) * blessed(state));

/**
 * `n` hens from the front of the flock (the oldest) walk to the corral
 * (`auto`: old hens going on their own, whose seats la incubadora refills).
 * Returns how many went.
 */
export function sendToPlanta(state, n, auto = false) {
    if (!state.planta) return 0;
    n = Math.min(n, sendableHens(state));
    if (n <= 0) return 0;
    // One batch per hen's cap would be exact; the batch's lowest cap (its last hen's) is close enough and never too generous.
    const cap = henCap(state.hens - n);
    removeOldest(state, n);
    state.planta.queue.push({ n, cap });
    state.stats.beneficiados += n;
    if (auto && state.incubator) state.planta.refill += n; // seats la incubadora will fill: without one, they're simply gone
    return n;
}

/** A body goes in (from the salchichón up), at most worth a hen at the flock's front. Returns true if la planta took it. */
export function addBody(state) {
    if (!plantaDef(state)?.dead) return false;
    state.planta.queue.push({ n: 1, cap: henCap(state.hens) });
    return true;
}

/** A gallo that lost at la gallera goes in (any level), worth a full piece: he wasn't a layer. Returns true if la planta took him. */
export function addGallo(state) {
    if (!state.planta) return false;
    state.planta.queue.push({ n: 1, cap: Infinity });
    return true;
}

/** Broilers can be bought for la planta (from PLANTA.engorde.from). */
export const engordeOpen = (state) => (state.planta?.level ?? -1) >= PLANTA.engorde.from;
export const engordeCost = () => PLANTA.engorde.batch * PLANTA.engorde.cost;

/** A truckload of broilers into the corral. Returns how many (0 if it couldn't be bought). */
export function buyEngorde(state) {
    if (!engordeOpen(state) || !spend(state, engordeCost())) return 0;
    state.planta.queue.push({ n: PLANTA.engorde.batch, cap: Infinity });
    state.stats.engorde += PLANTA.engorde.batch;
    return PLANTA.engorde.batch;
}

/**
 * La planta works for `dt` game seconds: one hen from the corral every
 * `every` seconds becomes a piece in storage, while there's room, `max` hens
 * at most (the ones that have reached the corral). Idle (no hens, or storage
 * full), the clock waits a whole `every` again. Returns the pieces made.
 */
export function processPlanta(state, dt, max = Infinity) {
    const p = state.planta;
    if (!p) return 0;
    const def = plantaDef(state);
    if (!plantaWorks(state)) {
        p.timer = Math.max(p.timer, def.every);
        return 0;
    }
    let made = 0;
    p.timer -= dt;
    while (p.timer <= 0 && made < max && p.queue.length && p.stock < def.store) {
        p.timer += def.every;
        const batch = p.queue[0];
        if (!(batch.n -= 1)) p.queue.shift();
        p.stock += 1;
        p.worth += Math.min(def.price, batch.cap ?? Infinity);
        if (p.level >= PLANTA.almohadas.from) addPlumas(state, 1);
        made += 1;
    }
    if (made >= max || !p.queue.length || p.stock >= def.store) p.timer = Math.max(p.timer, def.every);
    return made;
}

/* ---------- la planta's threats: the timers, the inspector's seal ---------- */

/** Threats by kind, as potrero.js and offline.js name them. */
const PLANTA_THREATS = { inspector: INSPECTOR, veganos: VEGANOS, ladron: LADRON, apagon: APAGON };

/**
 * Count down to a planta threat's next visit (`dt` game seconds). Its timer
 * starts when la planta first reaches the threat's level. Returns true when it's due.
 */
export function plantaThreatDue(state, kind, dt) {
    const p = state.planta;
    const def = PLANTA_THREATS[kind];
    if (!p || p.level < def.from) return false;
    p.timers[kind] ??= rand(...def.first);
    p.timers[kind] -= dt;
    if (p.timers[kind] > 0) return false;
    p.timers[kind] = rand(...def.every);
    // Los muchachos keep the thieves and the vegans away (not the inspector, nor the power).
    return !(guarded(state) && (kind === 'ladron' || kind === 'veganos'));
}

/** What la planta makes in a minute at full speed at its level, in pesos: the yardstick for its threats' prices. */
export const plantaMinute = (state) => {
    const def = plantaDef(state);
    return def ? (60 / def.every) * def.price : 0;
};

/** `minutes` of la planta at full speed, rounded up to 1.000, at least `min`. */
const plantaPrice = (state, minutes, min) => Math.max(min, Math.ceil((plantaMinute(state) * minutes) / 1_000) * 1_000);

/** David's fake carné is on the wall, for the inspector to see. */
export const carneUp = (state) => !!(state.planta?.carne && state.planta.carneUp);

/** How many times the fine a failed inspection costs with the carné on the wall now: more every visit he has seen it there. */
export const carneCaught = (state) => PLANTA.carne.caught[Math.min(state.planta.carneSeen || 0, PLANTA.carne.caught.length - 1)];

/** The inspector leaves after a visit (not his jefe's), having seen the carné on the wall (`fake`) or not: then he forgets about it. */
export function inspectorSaw(state, fake) {
    state.planta.carneSeen = fake ? (state.planta.carneSeen || 0) + 1 : 0;
}

/** The inspector's fine (`boss`: his jefe's, after a mordida) and his mordida; `fake`: he saw through the carné on the wall, and it's in the price. */
export function inspectorDemand(state, boss = false) {
    const fake = carneUp(state);
    const times = fake ? carneCaught(state) : 1;
    const fine = plantaPrice(state, INSPECTOR.fine * (boss ? INSPECTOR.boss : 1) * times, INSPECTOR.min * times);
    return { fake, fine, bribe: Math.max(1_000, Math.round((fine * INSPECTOR.bribe) / 1_000) * 1_000) };
}

/** Does la planta fail this inspection? (His jefe always finds something.) Counts the ones only the carné got it through. */
export function inspectorFails(state, boss = false) {
    if (boss) return true;
    const roll = Math.random();
    const fail = INSPECTOR.fail[state.planta.level];
    if (roll >= fail) return false;
    if (!carneUp(state) || roll < fail * PLANTA.carne.fail) return true;
    state.stats.carne = (state.stats.carne || 0) + 1;
    return false;
}

/** The Carné de manipulación de alimentos, for sale as soon as la planta stands. */
export function buyCarne(state) {
    if (!state.planta || state.planta.carne || !spend(state, PLANTA.carne.cost)) return false;
    state.planta.carne = true;
    state.planta.carneUp = true;
    return true;
}

/** The carné up on the wall, or into the drawer. */
export function toggleCarne(state) {
    if (!state.planta?.carne) return false;
    state.planta.carneUp = !state.planta.carneUp;
    return true;
}

/** Pay the inspector (as much as there is). Returns the pesos paid. */
export function payInspector(state, pesos) {
    const paid = Math.min(state.pesos, pesos);
    state.pesos -= paid;
    state.stats.inspector += paid;
    return paid;
}

/** The inspector seals la planta for INSPECTOR.sealed game seconds. */
export function sealPlanta(state) {
    state.planta.sealed = INSPECTOR.sealed;
    state.stats.sealed += 1;
}

/** Tinto and empanadas for the vegans at the corral. */
export const empanadasCost = (state) => plantaPrice(state, VEGANOS.empanadas, VEGANOS.min);

/** Pay for the empanadas (as much as there is). Returns the pesos paid. */
export function payEmpanadas(state) {
    const paid = Math.min(state.pesos, empanadasCost(state));
    state.pesos -= paid;
    state.stats.empanadas += paid;
    return paid;
}

/** The vegans open the corral: every hen waiting in it runs off. Returns how many. */
export function freeCorral(state) {
    const count = plantaQueue(state);
    state.planta.queue = [];
    state.stats.freed += count;
    return count;
}

/** A meat thief fills his sack at the cold room: LADRON.share of the storage, at most LADRON.max. Returns { count, pesos }. */
export function stealMeat(state) {
    const p = state.planta;
    const count = Math.min(LADRON.max, Math.ceil(p.stock * LADRON.share));
    if (!count) return { count: 0, pesos: 0 };
    const pesos = Math.round((p.worth * count) / p.stock);
    p.stock -= count;
    p.worth = p.stock ? p.worth - pesos : 0;
    return { count, pesos };
}

/** The sack goes back into the cold room (dropped, or its thief shot). */
export function returnMeat(state, sack) {
    state.planta.stock += sack.count;
    state.planta.worth += sack.pesos;
}

/** He got away with it: it counts as stolen. */
export const meatStolen = (state, sack) => {
    state.stats.stolen += sack.count;
};

/** Does the Candado stop this thief at the door? */
export const candadoStops = (state) => !!state.planta.candado && Math.random() < PLANTA.candado.stop;

/** The Candado is for sale from the line up. Why not yet, or '' if it can be bought. */
export const candadoBlock = (state) => (state.planta.level < LADRON.from ? `Needs the ${PLANTA.levels[LADRON.from].name}` : '');

export function buyCandado(state) {
    if (!state.planta || state.planta.candado || candadoBlock(state) || !spend(state, PLANTA.candado.cost)) return false;
    state.planta.candado = true;
    return true;
}

export const plantaSealed = (state) => (state.planta?.sealed || 0) > 0;

/** An apagón is on and nothing makes up for it: no Planta eléctrica. */
export const powerOut = (state) => (state.planta?.apagon || 0) > 0 && !state.planta.generador;

/** La planta can work hens: not under seal, and with power. */
export const plantaWorks = (state) => !plantaSealed(state) && !powerOut(state);

/** Diesel for the Planta eléctrica, an outage. */
export const dieselCost = (state) => plantaPrice(state, APAGON.diesel, APAGON.min);

/** The power goes out for APAGON.lasts game seconds. With the Planta eléctrica it runs on diesel. Returns { diesel } (pesos paid for it). */
export function startApagon(state) {
    const p = state.planta;
    p.apagon = rand(...APAGON.lasts);
    p.dark = 0;
    p.lost = 0;
    p.lostWorth = 0;
    state.stats.apagones += 1;
    if (!p.generador) return { diesel: 0 };
    state.stats.generated += 1;
    const diesel = Math.min(state.pesos, dieselCost(state));
    state.pesos -= diesel;
    state.stats.diesel += diesel;
    return { diesel };
}

/** The Planta eléctrica is for sale from the line up. Why not yet, or '' if it can be bought. */
export const generadorBlock = (state) => (state.planta.level < APAGON.from ? `Needs the ${PLANTA.levels[APAGON.from].name}` : '');

export function buyGenerador(state) {
    if (!state.planta || state.planta.generador || generadorBlock(state) || !spend(state, PLANTA.generador.cost)) return false;
    state.planta.generador = true;
    return true;
}

/**
 * La planta's own clocks for `dt` game seconds: the seal runs out, and an
 * apagón runs its course (without power, after APAGON.grace seconds, the
 * cold room's storage goes off at APAGON.spoil a minute). Returns
 * { reopened, back, lost, lostWorth }: the seal came off, the power came
 * back (and `lost`, the pieces that went off in that outage, worth `lostWorth`).
 */
export function tickPlanta(state, dt) {
    const p = state.planta;
    if (!p) return { reopened: false, back: false, lost: 0, lostWorth: 0 };
    const sealed = p.sealed > 0;
    p.sealed = Math.max(0, p.sealed - dt);
    const result = { reopened: sealed && p.sealed === 0, back: false, lost: 0, lostWorth: 0 };
    if (!(p.apagon > 0)) return result;
    if (!p.generador && (p.dark += dt) > APAGON.grace && p.stock > 0) {
        p.rot += (p.stock * APAGON.spoil * dt) / 60;
        const n = Math.min(p.stock, Math.floor(p.rot));
        if (n > 0) {
            p.rot -= n;
            const pesos = Math.round((p.worth * n) / p.stock);
            p.stock -= n;
            p.worth = p.stock ? p.worth - pesos : 0;
            p.lost += n;
            p.lostWorth += pesos;
            state.stats.apagonLost += n;
        }
    }
    p.apagon = Math.max(0, p.apagon - dt);
    if (p.apagon === 0) {
        result.back = true;
        result.lost = p.lost;
        result.lostWorth = p.lostWorth;
        p.rot = 0;
    }
    return result;
}

/* ---------- down: feathers, la abuela's pillows, live plucking ---------- */

/** Put `n` handfuls of feathers in the shed, up to PLANTA.plumasMax. */
function addPlumas(state, n) {
    const p = state.planta;
    p.plumas = Math.min(PLANTA.plumasMax, (p.plumas || 0) + n);
}

/** The flock is plucked alive and has no ruanas: it shivers, and lays less (henFactor). */
export const naked = (state) => !!(state.planta?.desplume && !state.planta.ruanas);

/** La abuela can be set to sewing (from the desplumadora). */
export const almohadasOpen = (state) => (state.planta?.level ?? -1) >= PLANTA.almohadas.from;

export function buyAlmohadas(state) {
    if (!almohadasOpen(state) || state.planta.almohadas || !spend(state, PLANTA.almohadas.cost)) return false;
    state.planta.almohadas = true;
    state.planta.sewTimer = PLANTA.almohadas.every;
    return true;
}

/** Live plucking on or off (once la abuela sews). */
export function toggleDesplume(state) {
    if (!state.planta?.almohadas) return false;
    state.planta.desplume = !state.planta.desplume;
    return true;
}

export function buyRuanas(state) {
    if (!state.planta?.almohadas || state.planta.ruanas || !spend(state, PLANTA.ruanas.cost)) return false;
    state.planta.ruanas = true;
    return true;
}

/**
 * Down for `dt` game seconds: plucked hens grow feathers for the shed, and
 * la abuela sews a pillow from PLANTA.almohadas.per handfuls every `every`
 * seconds at most and sells it on the spot. Returns { count, pesos } sold.
 */
export function stepDown(state, dt) {
    const p = state.planta;
    if (!p?.almohadas) return { count: 0, pesos: 0 };
    if (p.desplume) addPlumas(state, (state.hens * dt) / PLANTA.desplume.every);
    const def = PLANTA.almohadas;
    let count = 0;
    p.sewTimer -= dt;
    while (p.sewTimer <= 0 && p.plumas >= def.per) {
        p.sewTimer += def.every;
        p.plumas -= def.per;
        count += 1;
    }
    if (p.plumas < def.per) p.sewTimer = Math.max(p.sewTimer, 0); // she starts as soon as there's enough
    const pesos = Math.round(count * def.price * blessed(state));
    state.pesos += pesos;
    state.stats.earned += pesos;
    state.stats.almohadas += count;
    state.stats.almohadaEarned += pesos;
    return { count, pesos };
}

/** A meat buyer takes up to `take` pieces from la planta's storage and pays what they're worth. */
function sellMeat(state, def) {
    const p = state.planta;
    if (plantaSealed(state)) return { count: 0, pesos: 0, fine: 0, broken: 0, sealed: true };
    const count = Math.min(p?.stock || 0, def.take);
    if (!count) return { count: 0, pesos: 0, fine: 0, broken: 0 };
    const worth = Math.round((p.worth * count) / p.stock);
    const pesos = Math.round(worth * blessed(state));
    p.stock -= count;
    p.worth = p.stock ? p.worth - worth : 0;
    state.pesos += pesos;
    state.stats.earned += pesos;
    state.stats.meat += count;
    state.stats.meatEarned += pesos;
    return { count, pesos, fine: 0, broken: 0 };
}

/* ---------- la ruleta ---------- */

/** The wheel opens with the threats: once the flock has reached THREATS.minHens. */
export const ruletaOpen = (state) => state.threatTimer !== null;

/**
 * Charge the free spins up to `now` (ms, wall clock: away time counts too):
 * one every RULETA.every seconds, RULETA.bank at most, and only once the
 * wheel is open. A new one resets the price of bought spins. A save from
 * before (a daily spin, `day`) gets today's spin if it wasn't used.
 */
export function chargeSpins(state, now = Date.now()) {
    const r = state.ruleta;
    if (r.day !== undefined) {
        const d = new Date(now);
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        r.charged = r.day === today ? 0 : 1;
        delete r.day;
    }
    if (r.at === null || r.at === undefined || !ruletaOpen(state) || r.charged >= RULETA.bank) {
        r.at = now;
        return;
    }
    const n = Math.floor((now - r.at) / (RULETA.every * 1000));
    if (n <= 0) return;
    r.charged = Math.min(RULETA.bank, r.charged + n);
    r.at = r.charged >= RULETA.bank ? now : r.at + n * RULETA.every * 1000;
    r.bought = 0;
}

/** Free spins waiting: those charged, plus any the wheel gave. */
export function freeSpins(state, now = Date.now()) {
    chargeSpins(state, now);
    return state.ruleta.charged + state.ruleta.extra;
}

/** Seconds until the next free spin charges (0 while the bank is full). */
export function nextSpinIn(state, now = Date.now()) {
    chargeSpins(state, now);
    const r = state.ruleta;
    return r.charged >= RULETA.bank ? 0 : Math.max(0, RULETA.every - (now - r.at) / 1000);
}

/** Pesos a minute, as la ruleta counts them: the flock's laying at the neighbour's price (at least RULETA.minIncome). */
export const ruletaIncome = (state) => Math.max(RULETA.minIncome, eggsPerSecond(state) * 60 * EGG.price * blessed(state));

/** A bought spin: RULETA.costMinutes of income, doubling with each spin bought since the last free one charged. */
export const spinCost = (state) => Math.ceil((ruletaIncome(state) * RULETA.costMinutes) / 1_000) * 1_000 * RULETA.costGrowth ** state.ruleta.bought;

/** Pay for a spin: a charged free one, then a free one the wheel gave, then pesos. False if it can't be paid. */
export function paySpin(state, now = Date.now()) {
    chargeSpins(state, now);
    const r = state.ruleta;
    if (r.charged > 0) {
        r.charged -= 1; // a full bank was charging nothing: chargeSpins held `at` at now
    } else if (r.extra > 0) {
        r.extra -= 1;
    } else if (spend(state, spinCost(state))) {
        r.bought += 1;
    } else {
        return false;
    }
    state.stats.spins += 1;
    return true;
}

/** `n` young hens join the flock for free (la ruleta). */
export function giftHens(state, n) {
    state.hens += n;
    state.henAges.push({ n, age: 0 });
}

/** Old hens go in the pot. Returns { count, pesos }. */
export function sancocho(state) {
    const pesos = sancochoPay(state);
    const count = removeOldHens(state);
    if (!count) return { count: 0, pesos: 0 };
    state.pesos += pesos;
    state.stats.earned += pesos;
    state.stats.sancocho += count;
    return { count, pesos };
}

/* ---------- threats: the timer, losses and defences ---------- */

const rand = (min, max) => min + Math.random() * (max - min);

/** Game seconds until the next threat: sooner as the flock grows. */
export function threatWait(state) {
    const busy = Math.min(1, (THREATS.minHens / Math.max(state.hens, THREATS.minHens)) ** 0.3);
    return Math.max(THREATS.minEvery, rand(...THREATS.every) * busy);
}

/**
 * Count down to the next threat (`dt` game seconds). The timer starts when
 * the flock first reaches THREATS.minHens; a smaller flock is left alone.
 * Returns true when a threat is due.
 */
export function threatDue(state, dt) {
    if (state.threatTimer === null) {
        if (state.hens < THREATS.minHens) return false;
        state.threatTimer = rand(...THREATS.first);
    }
    state.threatTimer -= dt;
    if (state.threatTimer > 0) return false;
    state.threatTimer = threatWait(state);
    return state.hens >= THREATS.minHens;
}

/**
 * La vacuna's timer: starts when the cash first reaches VACUNA.minPesos,
 * runs on game time, and he only comes while the farm still has that much.
 * Returns true when he's due.
 */
export function vacunaDue(state, dt) {
    if (state.vacunaTimer === null) {
        if (state.pesos < VACUNA.minPesos) return false;
        state.vacunaTimer = rand(...VACUNA.first);
    }
    // In business with la oficina, or under los muchachos' protection, he never comes again.
    if (state.oficina?.deal || guarded(state)) return false;
    state.vacunaTimer -= dt;
    if (state.vacunaTimer > 0) return false;
    state.vacunaTimer = rand(...VACUNA.every) * (angryOficina(state) ? OFICINA.often : 1);
    return state.pesos >= VACUNA.minPesos;
}

/** La oficina's sufragio was ignored: until el patrón's invitation is answered, la vacuna comes more often and asks more. */
export const angryOficina = (state) => !state.oficina?.deal && state.oficina?.level >= 2;

/** What la vacuna wants: a share of the cash (more while la oficina is angry), rounded to 1.000 pesos. */
export const vacunaDemand = (state) => Math.max(1_000, Math.round((state.pesos * VACUNA.share * (angryOficina(state) ? OFICINA.asks : 1)) / 1_000) * 1_000);

/** Pay la vacuna (as much as there is). Returns the pesos paid. */
export function payVacuna(state, demand) {
    const paid = Math.min(state.pesos, demand);
    state.pesos -= paid;
    state.stats.vacuna += paid;
    return paid;
}

/** How many hens disappear when la vacuna is refused (never the last one); the cámaras cut it, to at least 1. */
export function vacunaTakes(state) {
    const cut = hasDefence(state, 'camaras') ? defenceDef('camaras').cut : 1;
    return Math.min(state.hens - 1, Math.max(1, Math.round(Math.min(VACUNA.maxTakes, state.hens * VACUNA.takes) * cut)));
}

/** What the mayor's campaign wants for a call that sends la vacuna away: a share of his demand, rounded to 1.000. */
export const mayorFee = (state, demand) => Math.max(1_000, Math.round((demand * defenceDef('palanca').fee) / 1_000) * 1_000);

/** Pay the mayor's campaign (as much as there is), counted with la vacuna. Returns the pesos paid. */
export const payMayor = (state, demand) => payVacuna(state, mayorFee(state, demand));

/* ---------- disease: the timer, la cal and the vet ---------- */

/**
 * The outbreak timer: starts when the flock first reaches DISEASE.minHens,
 * runs on game time, and an outbreak only comes while the flock is that big.
 * Returns true when one is due (its gallinazo turns up).
 */
export function diseaseDue(state, dt) {
    if (state.diseaseTimer === null) {
        if (state.hens < DISEASE.minHens) return false;
        state.diseaseTimer = rand(...DISEASE.first);
    }
    state.diseaseTimer -= dt;
    if (state.diseaseTimer > 0) return false;
    state.diseaseTimer = rand(...DISEASE.every);
    return state.hens >= DISEASE.minHens;
}

/** Liming the coops when the gallinazo circles: DISEASE.calMinutes of income, rounded up to 1.000. */
export const calCost = (state) => Math.max(DISEASE.calMin, Math.ceil((ruletaIncome(state) * DISEASE.calMinutes) / 1_000) * 1_000);

/** Pay for the cal. Returns false if the cash doesn't cover it. */
export function payCal(state) {
    const cost = calCost(state);
    if (!spend(state, cost)) return false;
    state.stats.cal += cost;
    return true;
}

/** Hens that are vaccinated: the vet's count, but never more than the flock (hens that died or left took theirs with them). */
export const vaccinatedHens = (state) => (hasDefence(state, 'vacunacion') ? Math.min(state.vaccinated, state.hens) : 0);

/**
 * The vet's round (`dt` game seconds): every `every` seconds she vaccinates
 * the hens that came since her last, as many as the cash pays for. Returns
 * { n, pesos } when she vaccinated any, else null.
 */
export function vetRound(state, dt) {
    const def = defenceDef('vacunacion');
    if (!hasDefence(state, 'vacunacion') || (state.vetTimer -= dt) > 0) return null;
    state.vetTimer = def.every;
    state.vaccinated = vaccinatedHens(state);
    const n = Math.min(state.hens - state.vaccinated, Math.floor(state.pesos / def.perHen));
    if (n <= 0) return null;
    const pesos = n * def.perHen;
    state.pesos -= pesos;
    state.stats.vet += pesos;
    state.vaccinated += n;
    return { n, pesos };
}

/** Hen i (in hen order) dies of the disease (`culled`: by David's hand): a cross by the fence at `x`. */
export function loseSickHen(state, i, x, culled = false) {
    loseHen(state, i, x);
    state.stats[culled ? 'culled' : 'sick'] += 1;
}

/** How many hens the fox kills on one visit, and how many eggs the chucha eats. */
export const foxKills = (state) => Math.min(FOX.max, 1 + Math.floor(state.hens / FOX.perHens));
export const chuchaEats = (state) => Math.round(CHUCHA.eggs + state.hens * CHUCHA.perHen);

export const defenceDef = (id) => DEFENCES.find((d) => d.id === id);
export const hasDefence = (state, id) => state.defences.includes(id);

/**
 * The defences against `kind` that are bought: the best fence, the pet (not
 * while it sulks after a zap), la gallera's gallo de patio if a campeón guards
 * the yard (a pet too: { id: 'gallo', pet: 'gallo', stop, name }), and the
 * boys with el taser de papá.
 */
function guards(state, kind) {
    const owned = DEFENCES.filter((d) => d.threat === kind && hasDefence(state, d.id));
    const fence = owned.filter((d) => d.fence).sort((a, b) => b.stop - a.stop)[0] || null;
    const guard = GALLERA.guard.threats.includes(kind) && state.gallera?.gallos.find((g) => g.guard);
    const gallo = guard ? { id: 'gallo', pet: 'gallo', name: guard.name, stop: state.gallera.espuelas.includes('navajas') ? GALLERA.guard.navajas : GALLERA.guard.stop } : null;
    const pet = owned.find((d) => d.pet && !sulking(state, d.pet)) || null;
    const taser = armed(state) && (kind === 'fox' || kind === 'chucha') ? TASER_STOPPER : null;
    return { fence, pet, gallo, taser, muchachos: guarded(state) ? MUCHACHOS_STOPPER : null };
}

/** The chance a threat of `kind` is stopped before it gets in (0–1). */
export function stopChance(state, kind) {
    const { fence, pet, gallo, taser, muchachos } = guards(state, kind);
    if (muchachos) return 1;
    const zaps = taser ? taser.stop * (1 - TASER_MISS) : 0; // a zap that goes wrong lets it in
    return 1 - (1 - (fence?.stop || 0)) * (1 - (pet?.stop || 0)) * (1 - (gallo?.stop || 0)) * (1 - zaps);
}

/** The stopper a reloaded threat had rolled, by id (null: it got in; a defence no longer there stops nothing). */
export function stopperById(state, kind, id) {
    return Object.values(guards(state, kind)).find((d) => d && d.id === id) || null;
}

/** Roll which defence stops this threat: the pet goes first, then the gallo de patio, the boys' taser, then the fence. Returns its def, or null. */
export function rollStopper(state, kind) {
    const { fence, pet, gallo, taser, muchachos } = guards(state, kind);
    if (muchachos) return muchachos;
    if (pet && Math.random() < pet.stop) return pet;
    if (gallo && Math.random() < gallo.stop) return gallo;
    if (taser && Math.random() < taser.stop) return taser;
    if (fence && Math.random() < fence.stop) return fence;
    return null;
}

/** Why a defence can't be bought (empty string if it can). */
export function defenceBlock(state, def) {
    if (hasDefence(state, def.id)) return 'owned';
    if (def.needs && !hasDefence(state, def.needs)) return `Needs ${defenceDef(def.needs).name}`;
    return '';
}

export function buyDefence(state, id) {
    const def = defenceDef(id);
    if (defenceBlock(state, def) || !spend(state, def.cost)) return false;
    state.defences.push(id);
    // The vacunación starts with the whole flock vaccinated, and the vet's round.
    if (def.perHen) {
        state.vaccinated = state.hens;
        state.vetTimer = def.every;
    }
    return true;
}

/* ---------- la escopeta ---------- */

/** A box of shells: ESCOPETA.packMinutes of income (as la ruleta counts it), rounded up to 1.000. */
export const shellCost = (state) => Math.max(ESCOPETA.minPack, Math.ceil((ruletaIncome(state) * ESCOPETA.packMinutes) / 1_000) * 1_000);

export function buyEscopeta(state) {
    if (state.escopeta || !spend(state, ESCOPETA.cost)) return false;
    state.escopeta = true;
    state.shells += ESCOPETA.shells; // it comes with a box
    return true;
}

/** A shot worker (a nephew) is gone: one fewer of his kind hired. */
export function loseWorker(state, id) {
    const i = state.workers.lastIndexOf(id);
    if (i >= 0) state.workers.splice(i, 1);
}

/** A shot pollito: one fewer chick growing, from the youngest batch. */
export function loseChick(state) {
    const groups = state.incubator?.chicks;
    if (!groups?.length) return;
    const youngest = groups.reduce((a, b) => (b.timer > a.timer ? b : a));
    youngest.n -= 1;
    state.incubator.chicks = groups.filter((g) => g.n > 0);
}

/** A shot pet (`kind` 'dog' or 'cat'): its defence is gone until bought again; the gallo de patio ('gallo') is dead. Returns the pet's name. */
export function losePet(state, kind) {
    if (kind === 'gallo') {
        const g = state.gallera;
        const i = g ? g.gallos.findIndex((gallo) => gallo.guard) : -1;
        if (i < 0) return '';
        const [gallo] = g.gallos.splice(i, 1);
        if (g.fight && g.fight.gallo > i) g.fight.gallo -= 1;
        state.stats.gallosLost += 1;
        return gallo.name;
    }
    const def = DEFENCES.find((d) => d.pet === kind);
    state.defences = state.defences.filter((id) => id !== def.id);
    return def.name;
}

/** A blown-up channel (the chiva): gone until bought again. */
export function loseChannel(state, id) {
    delete state.channels[id];
}

/** What fixing the shot Recogetrón costs: a share of its price. */
export const repairCost = () => Math.ceil((workerDef('robot').cost * ESCOPETA.repair) / 100) * 100;

export function repairRobot(state) {
    if (!state.robotBroken || !spend(state, repairCost())) return false;
    state.robotBroken = false;
    return true;
}

/** What the sister wants for the funeral of `n` shot nephews; refused (or ignored), she takes `refuse` × that. */
export function familyDemand(state, n) {
    const f = ESCOPETA.family;
    return Math.ceil((Math.max(f.min, state.pesos * f.share) * n) / 1_000) * 1_000;
}

export function buyShells(state) {
    if (!state.escopeta || !spend(state, shellCost(state))) return false;
    state.shells += ESCOPETA.shells;
    return true;
}

/* ---------- la torre del vigilante ---------- */

/** Don Efraín's wage for a shift: GUARD.wage.minutes of income (as la ruleta counts it), rounded up to 1.000. */
export const guardWage = (state) => Math.max(GUARD.wage.min, Math.ceil((ruletaIncome(state) * GUARD.wage.minutes) / 1_000) * 1_000);

export function buyGuard(state) {
    if (state.guard || !spend(state, GUARD.cost)) return false;
    state.guard = { pay: GUARD.shift, asleep: false, mode: 'wait', gun: 0 }; // the first shift is in the price
    return true;
}

/** Don Efraín's gun (GUARD.guns): the iron sights before the tower is bought. A tower from before the guns has no `gun`: it was sold with the laser. */
export const guardGun = (state) => GUARD.guns[state.guard ? (state.guard.gun ?? 1) : 0];
/** The next gun for him, or null. */
export const nextGun = (state) => (state.guard ? GUARD.guns[(state.guard.gun ?? 1) + 1] || null : null);

/** Buy Don Efraín the next gun. */
export function buyGun(state) {
    const next = nextGun(state);
    if (!next || !spend(state, next.cost)) return false;
    state.guard.gun = GUARD.guns.indexOf(next);
    return true;
}

/** Don Efraín's orders: 'wait' (for David's answer to la vacuna) or 'shoot' (first). */
export const guardMode = (state) => (state.guard?.mode === 'shoot' ? 'shoot' : 'wait');

export function setGuardMode(state, mode) {
    if (!state.guard || guardMode(state) === mode) return false;
    state.guard.mode = mode;
    return true;
}

/**
 * Count down to Don Efraín's wage (`dt` game seconds). On payday he takes it
 * from the cash, or falls asleep without it; asleep, he wakes (and is paid,
 * starting a new shift) as soon as the cash covers it. Returns 'paid',
 * 'asleep', 'awake' (paid after a nap), or null.
 */
export function guardPayday(state, dt) {
    const guard = state.guard;
    if (!guard) return null;
    if (!guard.asleep && (guard.pay -= dt) > 0) return null;
    const wage = guardWage(state);
    if (state.pesos < wage) {
        const fell = !guard.asleep;
        guard.asleep = true;
        return fell ? 'asleep' : null;
    }
    state.pesos -= wage;
    state.stats.wages += wage;
    guard.pay = GUARD.shift;
    const woke = guard.asleep;
    guard.asleep = false;
    return woke ? 'awake' : 'paid';
}

/** What the police want for a shot neighbour: { fine, bribe }; a captain (after a mordida) doubles the fine, and `times` multiplies it (the chiva). */
export function policeDemand(state, captain = false, times = 1) {
    const { share, min, bribe } = ESCOPETA.police;
    const fine = Math.max(min, Math.round((state.pesos * share) / 1_000) * 1_000) * (captain ? 2 : 1) * times;
    return { fine, bribe: Math.round((fine * bribe) / 1_000) * 1_000 };
}

/** Pay the police (as much as there is). Returns the pesos paid. */
export function payPolice(state, pesos) {
    const paid = Math.min(state.pesos, pesos);
    state.pesos -= paid;
    state.stats.police += paid;
    return paid;
}

/** Hen i (in hen order) leaves the flock. */
function removeHen(state, i) {
    let k = i;
    for (let b = 0; b < state.henAges.length; b++) {
        const batch = state.henAges[b];
        if (k < batch.n) {
            batch.n -= 1;
            if (!batch.n) state.henAges.splice(b, 1);
            break;
        }
        k -= batch.n;
    }
    state.hens -= 1;
}

/** Hen i (in hen order) is killed: she leaves the flock, and gets a cross by the fence at `x` (unless `cross` is false). */
export function loseHen(state, i, x, cross = true) {
    removeHen(state, i);
    state.stats.killed += 1;
    if (cross) state.memorials.push({ x: Math.round(x), age: 0 });
}

/** Memorial crosses age by `dt` game seconds and are taken down after THREATS.memorial. */
export function ageMemorials(state, dt) {
    for (const m of state.memorials) m.age += dt;
    if (state.memorials.some((m) => m.age >= THREATS.memorial)) state.memorials = state.memorials.filter((m) => m.age < THREATS.memorial);
}

export const feedPerSecond = (state) => state.hens / HEN.eatEvery;
export const housedHens = (state) => Math.min(state.hens, totalCapacity(state));

/* ---------- actions (each returns true if something happened) ---------- */

export function spend(state, amount) {
    if (state.pesos < amount) return false;
    state.pesos -= amount;
    return true;
}

export function buyHen(state) {
    if (!spend(state, henCost(state))) return false;
    state.hens += 1;
    const newest = state.henAges[state.henAges.length - 1];
    if (newest && newest.age < HEN_BATCH) newest.n += 1;
    else state.henAges.push({ n: 1, age: 0 });
    return true;
}

/** Buy a coop for slot `slot` (default: the first free one). Coops stay sorted left to right, so they fill with hens in that order. */
export function buyCoop(state, slot = freeSlots(state)[0]) {
    if (!freeSlots(state).includes(slot) || !spend(state, coopCost(state))) return false;
    state.coops.push({ level: 0, addons: [], slot });
    state.coops.sort((a, b) => a.slot - b.slot);
    return true;
}

/**
 * What selling coop i pays: COOP_SELL of the base prices of the coop, its
 * levels and its add-ons. Base prices, not what was paid, so it's always
 * less than building it again: never a money loop.
 */
export function coopSellValue(state, i) {
    const coop = state.coops[i];
    let worth = SHOP.coop.base + coop.addons.reduce((sum, id) => sum + addonDef(id).base, 0);
    for (let level = 1; level <= coop.level; level++) worth += COOP_LEVELS[level].cost;
    return Math.floor((worth * COOP_SELL) / 100) * 100;
}

/** Why coop i can't be sold (empty string if it can). */
export const sellBlock = (state) => (state.coops.length <= 1 ? 'The last coop' : '');

/** Sell coop i: its tray goes into the basket (what fits), its hens lose their seats. Returns the pesos paid, or 0. */
export function sellCoop(state, i) {
    if (sellBlock(state) || !state.coops[i]) return 0;
    if (state.coops[i].tray) emptyTray(state, i);
    const pesos = coopSellValue(state, i);
    state.coops.splice(i, 1);
    state.pesos += pesos;
    return pesos;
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

/** How many sacks one feed purchase is: `minutes` of the flock eating, rounded up, at least one. */
export const feedSacks = (state) => Math.max(1, Math.ceil((feedPerSecond(state) * 60 * SHOP.feed.minutes) / SHOP.feed.amount));
export const feedCost = (state) => feedSacks(state) * SHOP.feed.cost;
/** The same sacks, delivered: plus the delivery fee. */
const sackDelivered = Math.ceil((SHOP.feed.cost * (1 + FEED_ORDER.fee)) / 100) * 100;
export const deliveryCost = (state) => feedSacks(state) * sackDelivered;

/**
 * Buy up to feedSacks() sacks at `perSack`: as many as the pesos cover, so a
 * farm that just spent its money still gets some feed. Returns sacks bought.
 */
function buySacks(state, perSack) {
    const sacks = Math.min(feedSacks(state), Math.floor(state.pesos / perSack));
    if (sacks < 1) return 0;
    state.pesos -= sacks * perSack;
    state.feed += sacks * SHOP.feed.amount;
    return sacks;
}

export const buyFeed = (state) => buySacks(state, SHOP.feed.cost) > 0;

/** Not even one sack's worth of pesos. */
export const SACK_COST = SHOP.feed.cost;
export const feedBroke = (state) => state.pesos < SACK_COST;

/**
 * Out of feed and too broke for a sack: the agropecuaria gives one sack, once
 * per farm, so a new farm that spent everything isn't stuck. Returns true if it did.
 */
export function giftFeed(state) {
    if (state.feedGift || state.feed > 0 || !feedBroke(state)) return false;
    state.feedGift = true;
    state.feed += SHOP.feed.amount;
    return true;
}

/** Why the conveyor belt can't be bought yet (empty string if it can). */
export const beltBlock = (state) => (hasArea(state, BELT.needsArea) ? '' : `Needs ${areaDef(BELT.needsArea).name}`);

export function buyBelt(state) {
    if (state.belt || beltBlock(state) || !spend(state, BELT.cost)) return false;
    state.belt = true;
    return true;
}

export function buyFeedOrder(state) {
    if (state.feedOrder || !spend(state, FEED_ORDER.cost)) return false;
    state.feedOrder = { on: true };
    return true;
}

export function toggleFeedOrder(state) {
    if (!state.feedOrder) return false;
    state.feedOrder.on = !state.feedOrder.on;
    return true;
}

/** The standing order delivers when feed is low, as many sacks as the pesos cover. Returns the raciones delivered (0 if none). */
export function deliverFeed(state) {
    if (!state.feedOrder?.on || state.feed >= feedPerSecond(state) * FEED_ORDER.below) return 0;
    return buySacks(state, sackDelivered) * SHOP.feed.amount;
}

export function buyBasket(state) {
    const next = nextBasket(state);
    if (!next || !spend(state, next.cost)) return false;
    state.basket += 1;
    return true;
}

export function hireWorker(state, id) {
    if (workerBlock(state, id) || !spend(state, workerCost(state, id))) return false;
    state.workers.push(id);
    return true;
}

export function buyPerk(state, id) {
    const def = perkDef(id);
    if (hasPerk(state, id) || !state.workers.includes(def.worker) || !spend(state, def.cost)) return false;
    state.perks.push(id);
    return true;
}

export function buyChannel(state, id) {
    const def = channelDef(id);
    if (state.channels[id] || channelBlock(state, def) || !spend(state, def.cost)) return false;
    state.channels[id] = { on: true, timer: def.every, ...(def.after ? { owed: [] } : {}) };
    return true;
}

/** Pause or resume a bought channel. */
export function toggleChannel(state, id) {
    const channel = state.channels[id];
    if (!channel) return false;
    channel.on = !channel.on;
    return true;
}

/** Next game speed (×1 → ×2 → ×4 → ×1). */
export function cycleSpeed(state) {
    state.speed = SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length];
    return state.speed;
}

export function buyArea(state) {
    const area = nextArea(state);
    if (!area || !spend(state, area.cost)) return false;
    state.areas.push(area.id);
    return true;
}

/**
 * Sell to the neighbour at the gate: as many as she wants, up to what's in
 * the basket. She walks off once she has all she wanted.
 * Returns { count, pesos } (count 0 if she isn't there or the basket is empty).
 */
export function sellToBuyer(state) {
    const { buyer } = state;
    if (buyer.phase !== 'here') return { count: 0, pesos: 0 };
    const count = Math.min(state.eggs, buyer.want);
    takeEggs(state, count);
    const { broken, pesos } = handOver(state, count, EGG.price);
    buyer.want -= count;
    buyer.bought += count;
    state.stats.earned += pesos;
    state.pesos += pesos;
    if (buyer.want <= 0) buyer.phase = 'leaving';
    return { count, pesos, broken };
}
