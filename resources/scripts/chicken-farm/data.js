/*
 * The Egg Finca — every balance number, area and text in one place, so the
 * game can be tuned without touching logic. Money is in Colombian pesos (COP).
 */

/** Fixed simulation step. */
export const TICK_MS = 50;
export const SAVE_KEY = 'egg-finca-save-v1';
export const AUTOSAVE_MS = 10_000;

/** A fresh farm: two hens, one box nest (fits two), a little feed, no money. */
export const START = { pesos: 0, eggs: 0, feed: 40, hens: 2, nests: 1 };

export const EGG = {
    price: 500, // what the neighbour pays at the gate
    goldChance: 0.01,
    goldValue: 25, // a golden egg counts as this many eggs
    groundCap: 40, // hens stop laying when the yard is this full
};

export const HEN = {
    layEvery: 6, // seconds between eggs for a hen with a nest
    noNestSlowdown: 2, // hens without a nest lay this many times slower
    perNest: 2, // hens per box nest
    sitSeconds: 1.2, // time spent sitting before the egg pops out
    walkSpeed: 12, // px per second
};

/** Shop items. Scaling items cost `base × growth^bought`, rounded up to 100 pesos. */
export const SHOP = {
    hen: {
        name: 'Gallina criolla',
        desc: 'A tough little country hen. Lays eggs, judges you.',
        base: 5_000,
        growth: 1.15,
    },
    nest: {
        name: 'Nido de cajón',
        desc: 'A wooden box with straw. Fits two hens. Nested hens lay twice as fast.',
        base: 4_000,
        growth: 1.22,
    },
    feed: {
        name: 'Bulto de concentrado',
        desc: 'A sack of feed: 50 raciones. One ración per egg. No feed, no eggs.',
        cost: 5_000,
        amount: 50,
    },
};

/** Internal pixel width of one farm area; the world is AREA_W × AREAS.length wide. */
export const AREA_W = 240;

/** Where hens can walk (y of their feet). */
export const YARD = { top: 98, bottom: 150 };

/**
 * Farm areas, left to right. Nest slots are positions relative to the area's
 * left edge. Areas with `soon` are shown but cannot be bought yet.
 */
export const AREAS = [
    {
        id: 'casa',
        name: 'La Casa',
        cost: 0,
        nests: [[86, 104], [106, 104], [126, 104], [146, 104]],
    },
    {
        id: 'gallinero',
        name: 'El Gallinero',
        desc: 'More room for hens and space for eight more nests.',
        cost: 60_000,
        nests: [[30, 104], [54, 104], [78, 104], [102, 104], [126, 104], [150, 104], [174, 104], [198, 104]],
    },
    { id: 'potrero', name: 'El Potrero', soon: true, nests: [] },
    { id: 'monte', name: 'El Monte', soon: true, nests: [] },
];

/** Where David stands, in world pixels. */
export const DAVID_POS = [200, 122];

export const TEXT = {
    intro: [
        '¡Quiubo, parce! I\'m David. This is my finca.',
        'Two hens, one nest, zero pesos. Tap the eggs to pick them up, then sell them at the gate.',
        'Swipe the farm to look around. Buy more hens, more nests, and keep the feed sack full.',
    ],
    hungry: '¡Juemadre! The concentrado ran out. No feed, no eggs. The hens are on strike.',
    yardFull: 'The yard is full of eggs, parce. Pick them up before something else does.',
    golden: '¡Uy! A golden egg! Worth 25 eggs. Don\'t tell the neighbours.',
    soldNothing: 'Nothing to sell. The neighbour looks at your empty basket. You look back.',
    areaLocked: (area, price) => `${area} is for sale: ${price}. Buy it in the shop.`,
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
