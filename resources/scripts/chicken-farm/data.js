/*
 * The Egg Finca — every balance number, area and text in one place, so the
 * game can be tuned without touching logic. Money is in Colombian pesos (COP).
 */

/** Fixed simulation step. */
export const TICK_MS = 50;
export const SAVE_KEY = 'egg-finca-save-v1';
export const AUTOSAVE_MS = 10_000;

/**
 * A fresh farm: one hen in a box nest with a free seat, a little feed, and
 * exactly the price of a second hen — so the first thing to do is buy one.
 */
export const START = { pesos: 2_500, eggs: 0, feed: 40, hens: 1 };

export const EGG = {
    price: 300, // pesos the neighbour pays at the gate (better buyers come later)
    goldChance: 0.01,
    goldValue: 25, // a golden egg counts as this many eggs
    groundCap: 40, // hens stop laying when the yard is this full
};

export const HEN = {
    layEvery: 12, // seconds between eggs for a seated hen at laying ×1
    eatEvery: 12, // seconds per ración, per hen — laying or not
    forageRate: 0.25, // laying speed with no feed (scratching for bugs)
    sitSeconds: 1.2, // time spent sitting before the egg pops out
    walkSpeed: 12, // px per second
};

/** Shop items. Scaling items cost `base × growth^bought`, rounded up to 100 pesos. */
export const SHOP = {
    hen: {
        name: 'Gallina criolla',
        desc: 'A tough little country hen. Lays eggs, judges you. Only lays with a seat in a coop; without one she just eats and wanders.',
        base: 2_500,
        growth: 1.15,
    },
    coop: {
        name: 'Nido de cajón',
        desc: 'A new coop, starting as a wooden box with straw: two seats. Hens only lay in a coop. Tap a coop on the farm to upgrade it.',
        base: 3_000,
        growth: 1.22,
    },
    feed: {
        name: 'Bulto de concentrado',
        desc: 'A sack of feed: 50 raciones. Every hen eats one every 12 s, laying or not. No feed: hens scratch for bugs and lay at a quarter of the speed.',
        cost: 5_000,
        amount: 50,
    },
};

/** Internal pixel width of one farm area; the world is AREA_W × AREAS.length wide. */
export const AREA_W = 240;

/** Where hens can walk (y of their feet). */
export const YARD = { top: 98, bottom: 150 };

/**
 * Coop levels (index 0–4). Each coop holds `cap` hens; `rest` multiplies how
 * fast they lay. `door` is the x offset of the door from the coop's centre:
 * hens walk there to lay; from level 2 they go inside (hidden) and the egg
 * rolls out of the door. Galpones (`big`) only fit in big slots.
 * Upgrading to a level costs `cost × upgradeGrowth^(coops already at that level or above)`.
 */
export const COOP_LEVELS = [
    { name: 'Nido de cajón', sprite: 'nest', cap: 2, rest: 1, door: 0, inside: false },
    { name: 'Gallinerito', sprite: 'coop', cap: 6, rest: 1.1, door: 5, inside: true, cost: 9_000 },
    { name: 'Gallinero de teja', sprite: 'coopBig', cap: 12, rest: 1.25, door: 0, inside: true, cost: 90_000 },
    { name: 'Galpón', sprite: 'galpon', cap: 30, rest: 1.4, door: -24, inside: true, cost: 450_000, big: true },
    { name: 'Galpón moderno', sprite: 'galponModern', cap: 80, rest: 1.6, door: -26, inside: true, cost: 3_000_000, big: true },
];
export const UPGRADE_GROWTH = 1.3;

/**
 * Add-ons, bought once per coop. `rest` adds to the coop's laying multiplier,
 * `gold` to its golden-egg chance. `minLevel` 1 = needs walls (not the box nest).
 * Price: `base × (coop level + 1)` — bigger coops need more of everything.
 * Defence add-ons (latch, mesh, padlock) arrive with the threats.
 */
export const ADDONS = [
    { id: 'straw', name: 'Cama de viruta', desc: 'Fresh wood shavings. Comfier hens, +5% laying.', rest: 0.05, base: 2_000 },
    { id: 'virgen', name: 'Sticker de la Virgen del Carmen', desc: 'She protects drivers, and now hens. +1% golden eggs.', gold: 0.01, base: 8_000 },
    { id: 'perch', name: 'Palos de dormir', desc: 'Perches. Hens sleep up high, like tiny judges. +10% laying.', rest: 0.1, base: 5_000, minLevel: 1 },
    { id: 'lamp', name: 'Bombillo', desc: 'A light bulb: a longer day means more eggs. +15% laying.', rest: 0.15, base: 12_000, minLevel: 1 },
    { id: 'radio', name: 'Radio con vallenato', desc: 'Happy hens lay more. Accordion on repeat. +10% laying.', rest: 0.1, base: 15_000, minLevel: 1 },
    { id: 'flag', name: 'Banderita', desc: 'A tiny Colombian flag on the roof. +0% eggs, +100% patriotism.', base: 3_000, minLevel: 1 },
];

/**
 * Farm areas, left to right. Coop slots are [x, y, big] relative to the area's
 * left edge (y = the coop's bottom). Areas with `soon` are shown but cannot be bought yet.
 */
export const AREAS = [
    {
        id: 'casa',
        name: 'La Casa',
        cost: 0,
        slots: [[92, 106, false], [134, 106, false], [176, 106, false]],
    },
    {
        id: 'gallinero',
        name: 'El Gallinero',
        desc: 'More room for hens, and three big coop slots that fit a galpón.',
        cost: 60_000,
        slots: [[48, 106, true], [122, 106, true], [196, 106, true]],
    },
    { id: 'potrero', name: 'El Potrero', soon: true, slots: [] },
    { id: 'monte', name: 'El Monte', soon: true, slots: [] },
];

export const TEXT = {
    intro: [
        '¡Quiubo, parce! I\'m David. This is my finca.',
        'One hen, one box nest with a free seat, and just enough pesos for a second hen. Buy her a friend in the shop below.',
        'Then tap the eggs to pick them up and sell them at the gate.',
        'Swipe the farm to look around. Buy hens, build coops (tap one to upgrade it) and keep the feed sack full.',
    ],
    homeless: 'Parce, some hens have no seat in a coop. They eat, they wander, they don\'t lay. Build or upgrade a coop and they\'ll move in.',
    hungry: '¡Juemadre! The concentrado ran out. The hens are scratching for bugs and barely laying. Buy a sack!',
    yardFull: 'The yard is full of eggs, parce. Pick them up before something else does.',
    golden: '¡Uy! A golden egg! Worth 25 eggs. Don\'t tell the neighbours.',
    soldNothing: 'Nothing to sell. The neighbour looks at your empty basket. You look back.',
    areaLocked: (area, price) => `${area} is for sale: ${price}. Buy it in the shop.`,
    upgraded: (name, cap) => `¡Uy, qué belleza! A ${name}. Room for ${cap} hens. The neighbours are jealous already.`,
    areaSoon: (area) => `${area} opens ahorita. Which means… sometime.`,
    henTaps: ['¡Cocoroco!', 'bwak.', '*judges you*', 'bwaaak!', '¿Y qué?', '*stares*'],
    davidTaps: [
        '¡Qué chimba de finca!',
        'Hágale, parce, those eggs won\'t pick themselves up.',
        'My abuela had 300 hens. She named every one. I named mine "Gallina".',
        'One day: a Willys jeep full of eggs. Today: a basket.',
        '¡Bacano! The hens are working. I am supervising.',
        'Huevos pericos for breakfast. Tomato and onion. Stop asking.',
    ],
};
