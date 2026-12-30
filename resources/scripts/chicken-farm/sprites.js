/*
 * David's Chicken Farm — pixel-art sprites written as code.
 *
 * Every sprite frame is a list of strings ("rows"); each character is a key in
 * PALETTE ("." = transparent). Big sprites are painted with a tiny helper
 * (rect/px/blit) that also produces rows, so everything ends up in one format.
 *
 * At build time a 1px dark-roast outline is added around every sprite that has
 * `outline: true`; this grows the sprite by 1px on each side, so a 14×14 hen
 * becomes a 16×16 sprite. The pure functions here (toPixels) have no DOM
 * dependency so a Node script can render the same data to PNG for review.
 */

export const PALETTE = {
    k: '#2A1A12', // dark roast — outline, eyes
    d: '#4A3224', // dark hair
    D: '#6E4B32', // hair highlight
    g: '#5A9E4E', // field green
    G: '#3F7A3A', // dark green
    h: '#7DBE5E', // light green
    s: '#7CC6E6', // andean sky
    y: '#F3C33C', // flag yellow
    Y: '#D99A1E', // dark yellow / beak shade
    b: '#2F6FAE', // door blue
    B: '#1F4E80', // dark blue
    r: '#C8323A', // mulera red
    R: '#8E1F28', // dark red / blood
    t: '#B8432F', // roof tile
    T: '#8E3222', // roof tile shade
    w: '#EFE2C0', // straw
    e: '#CFC0A0', // straw / white shade
    W: '#FFFFFF', // white
    c: '#F3ECDD', // cream / whitewash
    l: '#8A5A2B', // leather
    L: '#B07A3E', // light leather / hen feathers
    n: '#5E3A1C', // dark brown
    u: '#A8794A', // dirt
    U: '#8A5F37', // dirt shade
    p: '#EDBE98', // skin
    P: '#C99370', // skin shade / stubble
    q: '#E4907E', // rosy cheeks
    E: '#E3B98A', // brown egg
    F: '#C08F5E', // brown egg shade
    o: '#FFD84A', // gold
    O: '#E0A81E', // gold shade
    a: '#9C968E', // opossum grey
    A: '#6B6560', // dark grey
};

/* ---------- painter helper for larger sprites ---------- */

function paint(w, h) {
    const g = Array.from({ length: h }, () => Array(w).fill('.'));
    const api = {
        px(x, y, c) {
            if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c;
            return api;
        },
        rect(x, y, rw, rh, c) {
            for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) api.px(x + i, y + j, c);
            return api;
        },
        // Copy string rows onto the grid; "." keeps what is underneath.
        blit(x, y, rows) {
            rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') api.px(x + i, y + j, c); }));
            return api;
        },
        at: (x, y) => g[y]?.[x],
        rows: () => g.map((r) => r.join('')),
    };
    return api;
}

/* ---------- hen (14×14 authored → 16×16) ---------- */

const HEN_BODY = [
    'n.............',
    'nn............',
    'nLLLLLLLLL....',
    'nLLLLnnnLLL...',
    '.LLLnnnnnLL...',
    '.LLLLnnnLLL...',
    '..LLLLLLLL....',
];
const HEN_LEGS = [
    '....Y..Y......',
    '....YY.YY.....',
];
const HEN_HEAD = [
    '........r.r...',
    '.......rrrr...',
    '.......LLLL...',
    '.......LkLLy..',
    '.......LLLLY..',
    '.......LLLr...',
    '......LLLL....',
];

function hen(head, { legs = true, dy = 0 } = {}) {
    const p = paint(14, 14);
    p.blit(0, 5 + dy, HEN_BODY);
    p.blit(0, dy, head);
    if (legs) p.blit(0, 12, HEN_LEGS);
    return p.rows();
}

const henIdle = hen(HEN_HEAD);
const henBlink = hen(HEN_HEAD.map((r, i) => (i === 3 ? r.replace('k', 'L') : r)));
const henPeck = (() => {
    const p = paint(14, 14);
    p.blit(0, 5, HEN_BODY);
    p.blit(0, 5, [
        '..........r...',
        '.........rr...',
        '........LLLL..',
        '........LLkLL.',
        '.........LLLLy',
        '..........rLY.',
    ]);
    p.blit(0, 12, HEN_LEGS);
    return p.rows();
})();
// Sitting / laying: body lowered, legs hidden.
const henSit = hen(HEN_HEAD, { legs: false, dy: 2 });

// Old hens: faded feathers and a pale comb.
const aged = (rows) => rows.map((r) => r.replace(/L/g, 'e').replace(/r/g, 'q'));
// Sick hens (gripe aviar): grey, ruffled feathers and a dark, drooping comb.
const broiler = (rows) => rows.map((r) => r.replace(/L/g, 'W').replace(/n/g, 'e'));
const sickly = (rows) => rows.map((r) => r.replace(/L/g, 'a').replace(/n/g, 'A').replace(/r/g, 'R'));
// Plucked alive (desplume en vivo): bare pink skin.
const plucked = (rows) => rows.map((r) => r.replace(/L/g, 'p').replace(/n/g, 'q'));
// Plucked, in la abuela's ruana: red and mustard stripes over the back (body rows from 7, `dy` lower when sitting), bare neck and chest.
const inRuana = (rows, dy = 0) => rows.map((r, y) => [...r].map((c, x) => {
    if (c !== 'L' && c !== 'n') return c;
    if (y >= 7 + dy && x <= 7) return y % 2 ? 'r' : 'Y';
    return c === 'L' ? 'p' : 'q';
}).join(''));

/* ---------- gallinazo, the black vulture (17×6): wings up, wings down ---------- */

const vultureUp = [
    'k...............k',
    'kk.............kk',
    '.kkk...aa....kkk.',
    '..kkkkkaWkkkkkk..',
    '.....kkkkkkk.....',
    '.......kAk.......',
];
const vultureDown = [
    '.................',
    '.......aa........',
    '...kkkkaWkkkkk...',
    '.kkkkkkkkkkkkkkk.',
    'kkA....kkk....Akk',
    'k.......A.......k',
];

// Shot down by la escopeta: on its back in the yard, wings spread, feet up.
const vultureDead = [...vultureDown].reverse();

/* ---------- chick (8×7) ---------- */

const chick = [
    '...yy...',
    '..yyky..',
    '..yyyyO.',
    'yyyyyy..',
    'yyYyyy..',
    '.yyyy...',
    '..O.O...',
];
// Hop: feet tucked in, so the body reads as lifted off the ground.
const chickHop = [...chick.slice(0, 6), '........'];

/* ---------- eggs (6×8) ---------- */

const egg = [
    '..EE..',
    '.EEwE.',
    '.EwEE.',
    'EEEEEE',
    'EEEEEE',
    'EEEEEF',
    '.EEEF.',
    '..FF..',
];
/** A "?" over a hen without a seat in a coop (5×7). */
const question = [
    '.WWW.',
    'WW.WW',
    '...WW',
    '..WW.',
    '..WW.',
    '.....',
    '..WW.',
];

/**
 * A roll-out tray by a coop door (14×5): a wooden box, empty, with a few eggs,
 * or heaped full.
 */
const TRAY_BOX = [
    '..............',
    '..............',
    'llllllllllllll',
    'lLLLLLLLLLLLLl',
    'nnnnnnnnnnnnnn',
];
const trayEggs = (tops, heap) => paint(14, 5).blit(0, 0, TRAY_BOX)
    .blit(0, 0, [heap, tops]).rows();
const trayEmpty = TRAY_BOX;
const traySome = trayEggs('..EE....EE....', '..............');
const trayFull = trayEggs('.EEwEEEwEEEwE.', '...EE..EE.EE..');

const goldenEgg = egg.map((r) => r.replace(/E/g, 'o').replace(/F/g, 'O').replace(/w/g, 'W'));

/* ---------- nest box (16×9) ---------- */

const nest = (() => {
    const p = paint(16, 9);
    p.blit(0, 0, [
        '..w.e..w..e.w...',
        '.wewwewwewwewe..',
        'wwewwewwewwewwe.',
    ]);
    p.rect(0, 3, 16, 6, 'L');
    p.rect(0, 5, 16, 1, 'l');
    p.rect(0, 8, 16, 1, 'l');
    p.px(1, 4, 'n').px(14, 4, 'n').px(1, 7, 'n').px(14, 7, 'n'); // nails
    return p.rows();
})();

/* ---------- coop (30×24): whitewash, red base stripe, clay roof, blue door ---------- */

const coop = (() => {
    const p = paint(30, 24);
    // Clay-tile roof, widening downwards, alternating tile shades.
    for (let j = 0; j < 6; j++) {
        const x0 = 5 - j;
        for (let i = x0; i < 30 - x0; i++) p.px(i, j, (i + j) % 3 === 0 ? 'T' : 't');
    }
    p.rect(0, 6, 30, 1, 'T'); // eave
    // Walls.
    p.rect(2, 7, 26, 15, 'c');
    p.rect(2, 7, 26, 1, 'e'); // shadow under eave
    p.rect(2, 19, 26, 3, 'r'); // red base stripe
    // Window with blue shutters.
    p.rect(5, 10, 6, 5, 'k');
    p.rect(4, 10, 1, 5, 'b').rect(11, 10, 1, 5, 'b');
    p.rect(7, 10, 1, 5, 'n');
    // Door (open, dark inside) with blue frame and a ramp.
    p.rect(17, 11, 7, 11, 'b');
    p.rect(18, 12, 5, 10, 'k');
    p.blit(15, 20, [
        '......lL.....',
        '.....lLlL....',
    ]);
    p.rect(14, 22, 12, 2, 'l');
    p.rect(14, 22, 12, 1, 'L');
    return p.rows();
})();

/* ---------- David (30×46 → 32×48) ---------- */

// mood: 'happy' (grin, eyes squint), 'worried' (brows up, frown), 'surprised' (wide eyes, O mouth),
// 'sad' (worried, with a tear).
// wear: how far the darkness shows (darkness.js), 0–4. 1: stubble; 2: bags under
// his eyes, the rosy cheeks gone; 3: grey temples, a smaller grin, a dirty shirt;
// 4: the thousand-yard stare: a flat mouth, eyes that don't squint or blink,
// a grey quiff, a lock fallen on his forehead and a spot of blood on the shirt.
function david({ blink = false, mood = 'happy', wear = 0 } = {}) {
    if (mood === 'sad') return paint(30, 46).blit(0, 0, david({ mood: 'worried', wear })).px(11, 11, 's').px(11, 12, 's').rows();
    const p = paint(30, 46);
    // Face (drawn first so the hair can overlap it).
    p.rect(9, 5, 12, 13, 'p');
    p.rect(8, 9, 1, 3, 'p').rect(21, 9, 1, 3, 'p'); // ears
    p.px(21, 12, 'o'); // earring on his left ear
    p.px(10, 12, 'q').px(19, 12, 'q'); // rosy cheeks
    // Voluminous dark hair, swept up and back into a quiff.
    p.blit(6, 0, [
        '.....dddDdd.......',
        '...ddddDDdddd.d...',
        '..dddDDddddddddd..',
        '.ddddDdddddDDdddd.',
        'dddddddddddddddddd',
        'ddd..........ddddd',
        'dd............ddd.',
        '.d.............dd.',
    ]);
    // Eyebrows: worried tilts the inner ends up, surprised raises them.
    if (mood === 'worried') p.rect(10, 7, 2, 1, 'd').px(12, 6, 'd').px(17, 6, 'd').rect(18, 7, 2, 1, 'd');
    else if (mood === 'surprised') p.rect(10, 6, 3, 1, 'd').rect(17, 6, 3, 1, 'd');
    else p.rect(10, 7, 3, 1, 'd').rect(17, 7, 3, 1, 'd');
    // Chunky round tortoiseshell glasses; eyes squint into happy arcs.
    for (const x of [9, 16]) {
        p.blit(x, 8, [
            'kndnk',
            'n...n',
            'd...d',
            '.knk.',
        ]);
        if (blink && wear < 4) p.rect(x + 1, 10, 3, 1, 'k');
        else if (mood === 'happy' && wear < 4) p.px(x + 2, 9, 'k').px(x + 1, 10, 'k').px(x + 3, 10, 'k');
        else if (mood === 'surprised') p.rect(x + 2, 9, 1, 2, 'k');
        else p.px(x + 2, 10, 'k');
    }
    p.rect(14, 9, 2, 1, 'k'); // bridge
    p.px(8, 9, 'n').px(21, 9, 'n'); // temples
    p.px(15, 12, 'P'); // nose
    // Light moustache, big toothy grin, stubble.
    p.rect(12, 13, 6, 1, 'P');
    const grins = [['kWWWWWWk', '.kWWWWk.', '..kkkk..'], ['.kWWWWk.', '..kkkk..', '........'], ['........', '.kkkkkk.', '........']];
    const mouths = {
        happy: grins[wear >= 4 ? 2 : wear >= 3 ? 1 : 0],
        worried: ['........', '..kkkk..', '.k....k.'],
        surprised: ['...kk...', '..kRRk..', '...kk...'],
    };
    p.blit(11, 14, mouths[mood]);
    p.rect(9, 16, 3, 1, 'P').rect(18, 16, 3, 1, 'P');
    p.rect(10, 17, 10, 1, 'P');
    // The darkness on his face: stubble over the jaw (a beard by the end) and bags under the glasses.
    if (wear >= 1) {
        for (let y = 14; y < 18; y++) {
            for (let x = 9; x < 21; x++) if (p.at(x, y) === 'p' && ((wear >= 4 && y >= 16) || (x + y) % 2)) p.px(x, y, 'P');
        }
    }
    if (wear >= 2) for (const x of [9, 16]) p.rect(x + 1, 12, 3, 1, wear >= 4 ? 'F' : 'P');
    if (wear >= 3) p.px(6, 5, 'a').px(7, 6, 'a').px(21, 6, 'a').px(22, 5, 'a');
    if (wear >= 4) {
        for (let y = 0; y < 4; y++) for (let x = 6; x < 24; x++) if (p.at(x, y) === 'D') p.px(x, y, 'a');
        p.px(14, 5, 'd').px(13, 6, 'd');
    }
    // Neck.
    p.rect(13, 18, 4, 2, 'p');
    p.rect(13, 18, 4, 1, 'P');
    // White shirt + arms.
    p.rect(7, 20, 16, 14, 'W');
    p.rect(4, 21, 3, 11, 'W').rect(23, 21, 3, 11, 'W');
    p.rect(6, 21, 1, 11, 'e').rect(23, 21, 1, 11, 'e');
    p.rect(14, 20, 2, 3, 'e'); // collar opening
    p.rect(4, 32, 3, 2, 'p').rect(23, 32, 3, 2, 'p'); // hands
    // Carriel: strap from the right shoulder, bag on the left hip.
    for (let i = 0; i < 8; i++) p.px(21 - i, 20 + i, 'l');
    p.rect(7, 27, 7, 6, 'l');
    p.rect(7, 27, 7, 2, 'n');
    p.px(10, 29, 'y'); // buckle
    // Mulera: red-and-white striped cloth draped over the left shoulder.
    p.rect(5, 20, 6, 2, 'r');
    p.rect(5, 21, 6, 1, 'W');
    for (let j = 22; j < 27; j++) p.rect(7, j, 3, 1, j % 2 ? 'W' : 'r');
    p.px(7, 27, 'r').px(9, 27, 'r'); // fringe
    if (wear >= 3) p.px(12, 23, 'e').px(13, 25, 'e').px(20, 26, 'e'); // a dirty shirt (in the portrait's crop)
    if (wear >= 4) p.px(20, 23, 'R').px(21, 23, 'R').px(21, 24, 'R').px(19, 25, 'R'); // not his
    // Belt and trousers.
    p.rect(8, 33, 14, 1, 'k');
    p.px(15, 33, 'y');
    p.rect(8, 34, 14, 9, 'B');
    p.rect(14, 37, 2, 6, '.');
    p.rect(9, 34, 1, 9, 'b');
    // Alpargatas.
    p.rect(8, 43, 6, 2, 'c').rect(16, 43, 6, 2, 'c');
    p.rect(8, 45, 6, 1, 'n').rect(16, 45, 6, 1, 'n');
    p.rect(9, 43, 4, 1, 'e').rect(17, 43, 4, 1, 'e');
    return p.rows();
}

/**
 * David after la ruleta rusa (34×38), for the title screen: sat on the ground
 * against the house wall, his head lolled to one side, eyes shut, mouth slack
 * and bleeding, the back of his head gone in a ragged red hole. Built from his
 * own sprite: the head and the torso slumped down onto splayed legs.
 */
function davidDead() {
    const base = david({ blink: true });
    const p = paint(34, 38);
    // The torso first (shirt, arms limp at his sides, hands on the ground), sunk down.
    p.blit(2, 18, base.slice(20, 34));
    // The head, dropped onto his chest and lolled to his left (our right).
    p.blit(5, 0, base.slice(0, 19));
    // The slack mouth over the grin, blood running out of it and down the shirt.
    p.rect(16, 14, 8, 3, 'p');
    p.blit(17, 14, ['.kkk.', '.kRk.', '..R..']);
    p.rect(19, 17, 1, 2, 'R');
    p.rect(19, 19, 1, 5, 'r').px(20, 22, 'r').rect(18, 23, 2, 2, 'r');
    // The back of his head: a ragged hole in the hair, raw red inside.
    p.blit(7, 0, [
        '...R.RR.R.R...',
        '.RRkRRkRRRkR..',
        'RkRrRWrrRrRRk.',
        '.RRrrrrrrWrRR.',
        '..RkRRrRRkR...',
        '...R..R..R....',
    ]);
    // Legs: the trousers flat out in front, knees apart, alpargatas splayed.
    p.rect(9, 32, 16, 2, 'B');
    p.rect(6, 34, 8, 1, 'B').rect(20, 34, 8, 1, 'B');
    p.rect(3, 35, 7, 2, 'c').rect(24, 35, 7, 2, 'c');
    p.rect(3, 37, 7, 1, 'n').rect(24, 37, 7, 1, 'n');
    p.rect(4, 35, 5, 1, 'e').rect(25, 35, 5, 1, 'e');
    p.rect(8, 32, 1, 2, 'k'); // belt end
    return p.rows();
}

/* ---------- coop level 3 (36×28): bigger tiled coop with two windows ---------- */

const coopBig = (() => {
    const p = paint(36, 28);
    for (let j = 0; j < 8; j++) {
        const x0 = 7 - j;
        for (let i = x0; i < 36 - x0; i++) p.px(i, j, (i + j) % 3 === 0 ? 'T' : 't');
    }
    p.rect(0, 8, 36, 1, 'T');
    p.rect(2, 9, 32, 16, 'c');
    p.rect(2, 9, 32, 1, 'e');
    p.rect(2, 22, 32, 3, 'r');
    for (const x of [5, 25]) {
        p.rect(x, 12, 6, 5, 'k');
        p.rect(x + 2, 12, 1, 5, 'n');
        p.rect(x - 1, 12, 1, 5, 'b').rect(x + 6, 12, 1, 5, 'b');
    }
    p.rect(14, 13, 8, 12, 'b');
    p.rect(15, 14, 6, 11, 'k');
    p.rect(12, 25, 12, 3, 'l');
    p.rect(12, 25, 12, 1, 'L');
    p.rect(15, 26, 1, 1, 'n').rect(19, 26, 1, 1, 'n'); // ramp slats
    return p.rows();
})();

/* ---------- coop level 4 (72×24): galpón, a long open shed with mesh sides ---------- */

const galpon = (() => {
    const p = paint(72, 24);
    for (let j = 0; j < 6; j++) {
        const x0 = 5 - j;
        for (let i = x0; i < 72 - x0; i++) p.px(i, j, (i + 2 * j) % 4 === 0 ? 'T' : 't');
    }
    p.rect(0, 6, 72, 1, 'T');
    // Upper half: dark interior behind wire mesh; lower half: whitewashed wall.
    p.rect(2, 7, 68, 9, 'n');
    for (let y = 7; y < 16; y++) for (let x = 2; x < 70; x++) if (x % 3 === 0 || y % 3 === 0) p.px(x, y, 'e');
    p.rect(2, 16, 68, 8, 'c');
    p.rect(2, 21, 68, 3, 'r');
    for (let x = 2; x < 70; x += 12) p.rect(x, 7, 2, 17, 'l'); // posts
    p.rect(68, 7, 2, 17, 'l');
    p.rect(8, 12, 8, 12, 'b');
    p.rect(9, 13, 6, 11, 'k');
    return p.rows();
})();

/* ---------- coop level 5 (72×26): modern galpón, metal roof, fans, flag stripe ---------- */

const galponModern = (() => {
    const p = paint(72, 26);
    for (let j = 0; j < 6; j++) {
        const x0 = 5 - j;
        for (let i = x0; i < 72 - x0; i++) p.px(i, j, i % 3 === 0 ? 'B' : 'b');
    }
    p.rect(0, 6, 72, 1, 'B');
    p.rect(2, 7, 68, 19, 'W');
    p.rect(2, 7, 68, 1, 'e');
    p.rect(2, 22, 68, 1, 'y').rect(2, 23, 68, 1, 'b').rect(2, 24, 68, 2, 'r');
    // Ventilation fans.
    for (const x of [20, 36, 52]) {
        p.blit(x, 10, [
            '.kkkkk.',
            'keekeek',
            'keekeek',
            'kkkkkkk',
            'keekeek',
            'keekeek',
            '.kkkkk.',
        ]);
    }
    p.rect(6, 11, 8, 11, 'B');
    p.rect(7, 12, 6, 4, 'c');
    p.px(12, 17, 'o');
    return p.rows();
})();

/* ---------- small Colombian flag (6×7) for coop roofs ---------- */

const flag = [
    'nyyyyy',
    'nyyyyy',
    'nbbbbb',
    'nrrrrr',
    'n.....',
    'n.....',
    'n.....',
];

/* ---------- the rest of a coop's add-ons (scene.js puts them on each coop level) ---------- */

/** The Virgen del Carmen sticker: a white edge, a gold halo, her face and blue mantle (5×6, no outline). */
const virgen = ['WWWWW', 'WWoWW', 'WbpbW', 'WbbbW', 'WbbbW', 'WWWWW'];

/** The bombillo hanging from the eave on its cord (3×4, no outline; scene.js adds the glow). */
const bulb = ['.k.', '.k.', 'ooo', '.o.'];

/** The radio con vallenato on the ground: a red box, a speaker, a dial, an antenna (8×6). */
const radio = ['.....k..', '......k.', 'rrrrrrrr', 'rAaArwWr', 'raAarkkr', 'rrrrrrrr'];

/** A music note rising from the radio (4×5). */
const note = ['.WW.', '.W.W', '.W..', 'WW..', 'WW..'];

/* ---------- where the basket's eggs wait (BASKETS levels; scene.js puts them by the house) ---------- */

/** La canasta: a woven basket with a handle, empty, with some eggs or heaped full (10×7). */
const canasta = (eggs) => [
    '...nnnn...',
    '..n....n..',
    eggs === 'full' ? '.nEFEEFEn.' : eggs === 'some' ? '.n..EFE.n.' : '.n......n.',
    'LlLlLlLlLl',
    'lLlLlLlLlL',
    '.LlLlLlLl.',
    '..llllll..',
];

/** El huacal: a wooden crate of planks, its eggs showing over the top (14×7). */
const huacal = (eggs) => [
    eggs === 'full' ? '..EE..EE..EE..' : '..............',
    eggs === 'full' ? '.EFEEFEEFEEFE.' : eggs === 'some' ? '...EFE..EFE...' : '..............',
    'lLLLLLLLLLLLLl',
    'lnnnnnnnnnnnnl',
    'lLLLLLLLLLLLLl',
    'lnnnnnnnnnnnnl',
    'lLLLLLLLLLLLLl',
];

/** El cuarto de huevos: a lean-to against the house, a tin roof, a plank door, an egg on a sign (18×18). */
const storeroom = [
    'aAaAaA............',
    'aAaAaAaAaA........',
    'aAaAaAaAaAaAaA....',
    'aAaAaAaAaAaAaAaAaA',
    'AAAAAAAAAAAAAAAAAA',
    '.eeeeeeeeeeeeeeee.',
    '.cccccccccccccccc.',
    '.ccnnnnnnnccccccc.',
    '.ccnlllllncbbbbbc.',
    '.ccnlllllncbbEbbc.',
    '.ccnlllllncbEEEbc.',
    '.ccnlllllncbEEEbc.',
    '.ccnlllloncbEEFbc.',
    '.ccnlllllncbbFbbc.',
    '.ccnlllllncbbbbbc.',
    '.ccnlllllnccccccc.',
    '.rrnlllllnrrrrrrr.',
    '.rrnlllllnrrrrrrr.',
];

/** El cuarto frío: a steel cold room, a snowflake on it, a heavy door, its compressor's fan turning on the roof (18×18). */
function coldroom(turn) {
    const fan = turn ? ['AWaWaWA', 'AaWaWaA'] : ['AaWaWaA', 'AWaWaWA'];
    return [
        '.........AAAAAAA..',
        `.........${fan[0]}..`,
        `.........${fan[1]}..`,
        'AAAAAAAAAAAAAAAAAA',
        '.WWWWWWWWWWWWWWWW.',
        '.bbbbbbbbbbbbbbbb.',
        '.WWWWWWWWWWWWWWWW.',
        '.WAAAAAAAAWWWWWWW.',
        '.WAeeeeeeAWbWbWWW.',
        '.WAeeeeeeAWWbWWWW.',
        '.WAeeeeeeAWbWbWWW.',
        '.WAeeeeAAAWWWWWWW.',
        '.WAeeeeeeAWWWWWWW.',
        '.WAeeeeeeAWWWWWWW.',
        '.WAeeeeeeAWWWWWWW.',
        '.WAeeeeeeAWWWWWWW.',
        '.AAAAAAAAAAAAAAAA.',
        '.AAAAAAAAAAAAAAAA.',
    ];
}

/* ---------- feed: sacks against the house, and the agropecuaria's moto ---------- */

/** A sack of concentrado lying down: white woven plastic, a red band, a green logo (8×6). */
const sack = ['.wwwwww.', 'wWWWWWWw', 'wWrrrrWw', 'wWWgWWWw', 'wWWWWWWw', '.wwwwww.'];

/**
 * The agropecuaria's delivery boy on his moto, facing right: a yellow helmet,
 * a sack strapped behind him (18×16). `bob` lifts him off the wheels on a bump.
 */
function moto({ bob = false } = {}) {
    const body = [
        '.......yyy........',
        '......yyyyy.......',
        '......yyykk.......',
        '.......ppp........',
        '.wwww..bbbb.......',
        '.wWWw..bbbbpp.....',
        '.wrrw..bbbb.ppk...',
        '.wwww..BBBB...k...',
        '.rrrrrrrrrrrrrrk..',
        '..krrrrrrrrrrrk...',
    ];
    const wheels = [
        '..kkk.......kkk...',
        '.kAaAk.....kAaAk..',
        '.kaWak.....kaWak..',
        '.kAaAk.....kAaAk..',
        '..kkk.......kkk...',
    ];
    return bob ? [...body, '...k.........k....', ...wheels] : ['..................', ...body, ...wheels];
}

/* ---------- farmhouse (56×38): whitewash, clay roof, blue door + shutters ---------- */

const house = (() => {
    const p = paint(56, 38);
    for (let j = 0; j < 10; j++) {
        const x0 = 9 - j;
        for (let i = x0; i < 56 - x0; i++) p.px(i, j, (i + 2 * j) % 4 === 0 ? 'T' : 't');
    }
    p.rect(0, 10, 56, 1, 'T'); // eave
    p.rect(3, 11, 50, 25, 'c');
    p.rect(3, 11, 50, 1, 'e'); // shadow under eave
    p.rect(3, 32, 50, 4, 'r'); // red base stripe
    // Two windows with blue shutters and a flower box.
    for (const x of [9, 40]) {
        p.rect(x, 16, 7, 7, 'k');
        p.rect(x + 3, 16, 1, 7, 'n').rect(x, 19, 7, 1, 'n');
        p.rect(x - 2, 16, 2, 7, 'b').rect(x + 7, 16, 2, 7, 'b');
        p.blit(x, 23, ['grgygrg', 'ttttttt']);
    }
    // Door with panels and a gold knob.
    p.rect(23, 18, 10, 18, 'b');
    p.rect(25, 20, 2, 6, 'B').rect(29, 20, 2, 6, 'B');
    p.rect(25, 28, 2, 6, 'B').rect(29, 28, 2, 6, 'B');
    p.px(31, 27, 'o');
    p.rect(21, 36, 14, 2, 'e'); // doorstep
    return p.rows();
})();

/**
 * La incubadora, one sprite per level, in front of the house. The `b` frame
 * is its light blinking.
 * - casera (12×9): a styrofoam box with a window, a bulb on top.
 * - gabinete (14×17): a grey cabinet, eggs on racks behind the glass, a fan, a red light.
 * - planta (26×22): a little whitewashed hatchery, a yellow sign, pollitos in the lit window.
 */
const incubatorBox = (on) => [
    '.....kk.....',
    `....y${on ? 'oo' : 'yy'}y....`,
    '....yYYy....',
    '.eeeeeeeeee.',
    'cccccccccccc',
    'cckkkkkkkkcc',
    'cckEEFEEFkcc',
    'cckkkkkkkkcc',
    'eeeeeeeeeeee',
];
function incubatorCabinet(on) {
    const p = paint(14, 17);
    p.rect(0, 0, 14, 17, 'a').rect(0, 0, 14, 1, 'A').rect(0, 16, 14, 1, 'A').rect(0, 0, 1, 17, 'A').rect(13, 0, 1, 17, 'A');
    p.rect(2, 2, 6, 2, 'A').rect(3, 2, 1, 2, 'a').rect(5, 2, 1, 2, 'a'); // the fan's grille
    p.px(11, 2, on ? 'r' : 'R');
    p.rect(2, 5, 10, 9, 'k');
    for (const y of [6, 9, 12]) {
        p.rect(3, y + 1, 8, 1, 'A');
        for (let x = 3; x < 11; x += 2) p.px(x, y, 'E');
    }
    p.rect(1, 15, 2, 1, 'k').rect(11, 15, 2, 1, 'k');
    return p.rows();
}
function incubatorPlant(on) {
    const p = paint(26, 22);
    for (let j = 0; j < 5; j++) p.rect(4 - j, j, 18 + 2 * j, 1, j % 2 ? 'T' : 't');
    p.rect(1, 5, 24, 17, 'c').rect(1, 5, 24, 1, 'e').rect(1, 19, 24, 3, 'r');
    p.rect(4, 7, 18, 4, 'y').rect(4, 7, 18, 1, 'Y');
    for (let x = 6; x < 21; x += 2) p.px(x, 9, 'k'); // INCUBADORA, too small to read
    p.rect(3, 13, 9, 6, 'k');
    if (on) p.rect(4, 14, 7, 4, 'Y');
    for (const x of [5, 7, 9]) p.px(x, 16, 'y').px(x, 15, 'o');
    p.rect(15, 12, 7, 10, 'b').rect(16, 13, 2, 3, 'B').rect(19, 13, 2, 3, 'B').px(20, 17, 'o');
    return p.rows();
}

/* ---------- la planta de beneficio (El Potrero), its corral, the meat buyers ---------- */

/**
 * La planta, one sprite per level; the `b` frame is it at work.
 * - tronco (34×24): a blue tarp on two poles over a eucalyptus stump with the
 *   machete in it (raised, at work), a bucket, feathers on the ground.
 * - desplumadora (46×28): the same tarp, wider, over the stump and a steel
 *   drum on legs with rubber fingers (they turn at work), a heap of feathers.
 */
function plantaStump(work) {
    const p = paint(34, 24);
    plantaTarp(p, 34);
    stump(p, 10, work);
    p.rect(25, 18, 6, 6, 'a').rect(25, 18, 6, 1, 'A').rect(26, 19, 4, 1, 'R').rect(25, 23, 6, 1, 'A'); // the bucket
    feathers(p, [[3, 23], [7, 22], [21, 23], [32, 22], [9, 23]]);
    return p.rows();
}
function plantaPlucker(work) {
    const p = paint(46, 28);
    plantaTarp(p, 46);
    stump(p, 5, work, 4);
    // The drum: a steel cylinder on four legs, open at the top, rubber fingers inside.
    p.rect(21, 13, 16, 10, 'a').rect(21, 13, 16, 1, 'W').rect(21, 22, 16, 1, 'A');
    p.rect(20, 14, 1, 8, 'A').rect(37, 14, 1, 8, 'A');
    for (let x = 23; x < 36; x += 3) p.rect(x + (work ? 1 : 0), 16, 1, 2, 'k').rect(x + (work ? 0 : 1), 19, 1, 2, 'k');
    p.rect(22, 23, 1, 5, 'A').rect(35, 23, 1, 5, 'A').rect(26, 23, 1, 5, 'A').rect(31, 23, 1, 5, 'A');
    p.rect(37, 17, 3, 2, 'A').rect(39, 16, 2, 1, 'k'); // the motor
    if (work) feathers(p, [[24, 10], [30, 8], [34, 11], [27, 6]]);
    // The heap of feathers by the drum.
    p.rect(39, 25, 6, 3, 'W').rect(40, 24, 4, 1, 'W').px(41, 25, 'e').px(43, 26, 'L').px(39, 27, 'e');
    feathers(p, [[2, 27], [17, 26], [8, 27]]);
    return p.rows();
}
/** The blue tarp on two poles, sagging in the middle, `w` wide. */
function plantaTarp(p, w) {
    p.rect(1, 3, 1, p.rows().length - 3, 'n').rect(w - 2, 3, 1, p.rows().length - 3, 'n');
    for (let x = 0; x < w; x++) {
        const sag = Math.round(Math.sin((x / (w - 1)) * Math.PI) * 2);
        p.rect(x, 1 + sag, 1, 3, x % 6 < 3 ? 'b' : 'B');
    }
}
/** A stump at x, the machete in it (raised and bloody at work), `dy` rows down. */
function stump(p, x, work, dy = 0) {
    p.rect(x, 17 + dy, 9, 7, 'l').rect(x, 16 + dy, 9, 1, 'L').rect(x + 2, 16 + dy, 5, 1, 'u');
    p.rect(x + 1, 18 + dy, 1, 5, 'n').rect(x + 6, 19 + dy, 1, 4, 'n').px(x + 3, 16 + dy, 'R').px(x + 5, 17 + dy, 'R');
    if (work) p.blit(x + 1, 6 + dy, ['......kk', '.....kk.', '....aW..', '...aW...', '..aW....', '.aW.....', 'aR......', 'R.......']);
    else p.blit(x + 3, 10 + dy, ['...k', '...k', '..kk', '..a.', '.aW.', '.aW.']);
}
function feathers(p, spots) {
    spots.forEach(([x, y], i) => p.px(x, y, i % 2 ? 'L' : 'W'));
}

/**
 * The line's building (72×40; 72×52 with a sign on the roof), from the line
 * up: a tin roof, white tiled walls, a steel roll-up door, a chimney, and the
 * cold room on its right with the compressor's fan (it turns at work).
 * `sign`: 'salchichon' (a giant sausage tied with string on the roof) or
 * 'nuggets' (yellow walls, and a smiling chicken on the roof).
 */
function plantaBuilding({ work = false, sign = null } = {}) {
    const top = sign ? 12 : 0;
    const p = paint(72, 40 + top);
    const wall = sign === 'nuggets' ? 'y' : 'W';
    const line = sign === 'nuggets' ? 'Y' : 'e';
    // Chimney, smoking at work.
    p.rect(8, top - 0, 4, 6, 'A').rect(8, top, 4, 1, 'k');
    if (work && top >= 4) p.rect(9, top - 3, 2, 2, 'e').rect(11, top - 5, 2, 2, 'e');
    // Tin roof: corrugated, light and dark columns.
    for (let x = 0; x < 52; x++) p.rect(x, top + 4, 1, 5, x % 2 ? 'a' : 'A');
    p.rect(0, top + 9, 52, 1, 'k');
    // Walls: white tiles with grout lines.
    p.rect(1, top + 10, 50, 30, wall);
    for (let y = top + 13; y < top + 37; y += 4) p.rect(1, y, 50, 1, line);
    p.rect(1, top + 37, 50, 3, 'A');
    // The roll-up door, half open: the dark inside, a shackle line with hens hanging.
    p.rect(6, top + 18, 18, 19, 'a');
    for (let y = top + 19; y < top + 26; y += 2) p.rect(6, y, 18, 1, 'A');
    p.rect(7, top + 27, 16, 10, 'k').rect(7, top + 28, 16, 1, 'A');
    for (let x = 9; x < 22; x += 4) p.rect(x + (work ? 1 : 0), top + 29, 2, 3, 'W').px(x + (work ? 1 : 0), top + 32, 'Y');
    // A sign over the door (too small to read) and a little window.
    p.rect(28, top + 14, 18, 5, 'b').rect(29, top + 16, 16, 1, 'W');
    p.rect(31, top + 23, 8, 6, 'k').rect(32, top + 24, 6, 4, 's').rect(34, top + 24, 1, 4, 'k');
    p.rect(42, top + 24, 6, 13, 'A').rect(43, top + 25, 4, 11, 'a').px(46, top + 30, 'k'); // a side door
    // The cold room: steel, a blue band, a snowflake, the compressor on its roof.
    p.rect(52, top + 13, 19, 27, 'a').rect(52, top + 13, 19, 1, 'W').rect(52, top + 37, 19, 3, 'A');
    p.rect(52, top + 18, 19, 3, 'b');
    p.blit(58, top + 24, ['W.W.W', '.WWW.', 'WWWWW', '.WWW.', 'W.W.W']);
    p.rect(55, top + 7, 13, 6, 'A').rect(56, top + 8, 11, 4, 'a');
    p.blit(57, top + 8, work ? ['AWaWaWAWa', 'aWaWaWaWA'] : ['aWaWaWaWA', 'AWaWaWAWa']);
    if (sign === 'salchichon') {
        // A giant salchichón on two poles, tied off with string at both ends.
        p.rect(16, 7, 1, 6, 'n').rect(36, 7, 1, 6, 'n');
        p.rect(12, 1, 30, 7, 'R').rect(11, 2, 1, 5, 'R').rect(42, 2, 1, 5, 'R');
        p.rect(13, 1, 28, 1, 'r').rect(14, 3, 3, 1, 'r').rect(22, 4, 2, 1, 'W').rect(30, 3, 2, 1, 'W').rect(36, 5, 2, 1, 'W');
        p.px(10, 4, 'w').px(9, 3, 'w').px(9, 5, 'w').px(43, 4, 'w').px(44, 3, 'w').px(44, 5, 'w');
    } else if (sign === 'nuggets') {
        // A round sign: a white chicken head smiling, its comb red, on a pole.
        p.rect(24, 9, 1, 4, 'n');
        p.rect(18, 1, 13, 8, 'r').rect(17, 2, 15, 6, 'r');
        p.rect(19, 2, 11, 6, 'W').rect(22, 0, 1, 2, 'r').rect(24, 0, 2, 2, 'r').rect(27, 0, 1, 2, 'r');
        p.px(22, 4, 'k').px(26, 4, 'k').rect(23, 5, 3, 1, 'Y').px(22, 6, 'k').rect(23, 7, 3, 1, 'k').px(26, 6, 'k');
        p.rect(34, 3, 10, 6, 'y').rect(34, 3, 10, 1, 'Y').rect(36, 5, 2, 2, 'O').rect(39, 6, 2, 2, 'O'); // a box of nuggets beside it
    }
    return p.rows();
}

/**
 * La planta's Planta eléctrica (18×15): a yellow diesel generator on a
 * trailer, a control panel, vents, an exhaust pipe. Running (`run`), its
 * light is on, it shakes a pixel and the pipe puffs smoke.
 */
function generador(run) {
    const p = paint(18, 15);
    const dy = run ? 1 : 0;
    p.rect(1, 5 - dy, 16, 7, 'y').rect(1, 5 - dy, 16, 1, 'o').rect(1, 11 - dy, 16, 1, 'Y');
    p.rect(3, 7 - dy, 5, 3, 'a').px(4, 8 - dy, run ? 'r' : 'R').px(6, 8 - dy, 'k');
    for (let x = 10; x < 16; x += 2) p.rect(x, 7 - dy, 1, 4, 'Y');
    p.rect(13, 2 - dy, 2, 3, 'A');
    if (run) p.px(12, 0, 'e').px(14, 0, 'a').px(13, 1, 'e');
    p.rect(0, 12, 18, 1, 'A').rect(3, 13, 3, 2, 'k').px(4, 13, 'a').rect(12, 13, 3, 2, 'k').px(13, 13, 'a');
    return p.rows();
}

/**
 * The corral where hens wait (80×36): a back fence of rough posts and two
 * rails, and the side posts, all behind the hens; the front fence (80×8),
 * with a gap for the gate on the right, is a sprite of its own, drawn in front of them.
 */
const corralBack = (() => {
    const p = paint(80, 36);
    for (let x = 0; x < 80; x += 9) p.rect(x, 0, 2, 8, 'n');
    p.rect(0, 2, 80, 1, 'l').rect(0, 5, 80, 1, 'l');
    p.rect(0, 0, 2, 36, 'n').rect(78, 0, 2, 36, 'n');
    p.rect(0, 14, 1, 1, 'l').rect(79, 14, 1, 1, 'l').rect(0, 24, 1, 1, 'l').rect(79, 24, 1, 1, 'l');
    return p.rows();
})();
const corralFront = (() => {
    const p = paint(80, 8);
    for (let x = 0; x < 62; x += 9) p.rect(x, 0, 2, 8, 'n');
    p.rect(78, 0, 2, 8, 'n').rect(62, 0, 2, 8, 'n');
    p.rect(0, 2, 64, 1, 'l').rect(0, 5, 64, 1, 'l');
    return p.rows();
})();

/**
 * Don Aurelio's motocarro (30×22, facing right): a three-wheeler with a white
 * cooler box on the back, a rider in a bloodied white apron and a cap.
 * `bob` lifts the body a pixel for a bumpy-road frame.
 */
function motocarro({ bob = 0 } = {}) {
    const p = paint(30, 22);
    const y0 = 1 - bob;
    // The cooler box: white, a red cross-shaped meat logo, a lid.
    p.rect(1, y0 + 4, 15, 11, 'W').rect(1, y0 + 3, 15, 1, 'e').rect(1, y0 + 14, 15, 1, 'e');
    p.rect(6, y0 + 7, 5, 2, 'r').rect(7, y0 + 6, 3, 4, 'r');
    // The rider: cap, face, apron with stains, arms to the handlebar.
    p.rect(18, y0, 6, 2, 'r').rect(23, y0 + 1, 2, 1, 'r');
    p.rect(18, y0 + 2, 5, 4, 'p').px(21, y0 + 3, 'k').rect(19, y0 + 5, 3, 1, 'd');
    p.rect(17, y0 + 6, 7, 7, 'W').px(19, y0 + 8, 'R').px(21, y0 + 10, 'R').px(18, y0 + 11, 'R');
    p.rect(23, y0 + 7, 4, 2, 'W').rect(26, y0 + 8, 1, 1, 'p');
    p.rect(17, y0 + 13, 6, 2, 'B'); // trousers on the seat
    // Frame and handlebar, the front wheel's fork.
    p.rect(1, 15, 26, 1, 'A').rect(26, y0 + 6, 1, 10, 'A').rect(25, y0 + 5, 3, 1, 'k');
    p.rect(27, 12, 2, 2, 'r').px(29, 12, 'o'); // the little front fender and its headlight
    for (const x of [2, 22]) {
        p.rect(x + 1, 16, 4, 1, 'k').rect(x, 17, 6, 4, 'k').rect(x + 1, 21, 4, 1, 'k');
        p.rect(x + 2, 18, 2, 2, 'a');
    }
    return p.rows();
}

/**
 * The frigorífico's truck (52×28, facing right): a long white refrigerated
 * box, a blue band lettered FRIO, the cooling unit on top; a blue cab.
 */
function frigoTruck({ bob = 0, left = false } = {}) {
    const h = 28;
    const p = paint(52, h);
    const y0 = 2 - bob;
    p.rect(1, y0 + 1, 37, h - 6 - y0 - 1, 'W');
    p.rect(1, h - 7 - bob, 37, 1, 'e');
    p.rect(3, y0 - 1, 10, 2, 'a').rect(4, y0 - 2, 8, 1, 'A'); // cooling unit at the front of the box
    p.rect(1, y0 + 7, 37, 7, 'b');
    p.blit(30, y0 + 2, ['W.W', '.W.', 'W.W']); // a snowflake, small
    p.rect(1, h - 6, 37, 1, 'A');
    truckCab(p, 38, y0 + 6, h, 'B');
    for (const x of [4, 13, 28, 40]) wheel(p, x, h);
    return lettered(p, 52, left, [12, y0 + 8, 'FRIO', 'W']);
}

/* ---------- signs (12×12): "se vende" (buyable) and wooden (ahorita) ---------- */

/**
 * The chiva (60×34, facing right): a painted wooden country bus with open
 * sides, passengers on benches and the roof piled with sacks and plantains.
 * `bob` lifts the body a pixel for a bumpy-road frame.
 */
function chiva({ bob = 0 } = {}) {
    const p = paint(60, 34);
    const y0 = 1 - bob; // body top; wheels stay on the road
    // Cargo on the roof: sacks, a plantain bunch, a crate, a suitcase.
    p.blit(6, y0, [
        '..wwww.....GG.........nnnnnn......wwww....',
        '.wwewwww..GhGG..LLLL..nlllln.....wewwww...',
        '.wwwwewwGGhGGhG.LLLLL.nlllln.bbbbwwwwwew..',
        'wwwewwwwwGGGGGGLLLLLL.nnnnnnbbbbbwwewwww..',
    ]);
    p.rect(4, y0 + 4, 46, 1, 'n'); // roof rack
    p.rect(3, y0 + 5, 48, 2, 'r'); // roof edge
    p.rect(3, y0 + 7, 48, 1, 'y');
    // Open sides: dark interior with passengers between painted pillars.
    p.rect(3, y0 + 8, 48, 9, 'k');
    for (let i = 0; i < 6; i++) {
        const x = 4 + i * 8;
        p.rect(x + 2, y0 + 10, 4, 4, i % 2 ? 'd' : 'n'); // hair
        p.rect(x + 2, y0 + 12, 4, 3, 'p'); // face
        p.px(x + 4, y0 + 13, 'k');
        p.rect(x + 1, y0 + 15, 6, 2, ['r', 'b', 'y', 'g', 'W', 'r'][i]); // shirt
    }
    for (let i = 0; i <= 6; i++) p.rect(3 + i * 8, y0 + 8, 1, 9, ['y', 'r', 'b', 'g'][i % 4]);
    // Painted lower body: flag stripes and a zigzag.
    p.rect(3, y0 + 17, 48, 2, 'y');
    p.rect(3, y0 + 19, 48, 2, 'b');
    p.rect(3, y0 + 21, 48, 2, 'r');
    for (let x = 3; x < 51; x++) p.px(x, y0 + 23 - (x % 4 === 0 ? 1 : 0), 'g');
    p.rect(3, y0 + 24, 48, 1, 'G');
    // Cab and bonnet on the right, with a windscreen and a headlight.
    p.rect(51, y0 + 5, 2, 20, 'r');
    p.rect(53, y0 + 7, 4, 7, 's');
    p.rect(53, y0 + 5, 4, 2, 'r');
    p.rect(53, y0 + 14, 7, 11, 'y');
    p.rect(53, y0 + 17, 7, 2, 'b');
    p.px(59, y0 + 15, 'W').px(58, y0 + 15, 'W');
    p.rect(52, y0 + 25, 8, 1, 'e'); // bumper
    // Wheels (fixed to the road).
    for (const x of [8, 40]) {
        p.rect(x, 26, 8, 8, 'k');
        p.rect(x + 1, 25, 6, 1, 'k').rect(x + 1, 34, 6, 1, 'k');
        p.rect(x + 3, 29, 2, 2, 'e');
    }
    return p.rows();
}

/** A 3×5 pixel font for the lettering on the trucks. */
const FONT = {
    S: ['xxx', 'x..', 'xxx', '..x', 'xxx'],
    U: ['x.x', 'x.x', 'x.x', 'x.x', 'xxx'],
    P: ['xxx', 'x.x', 'xxx', 'x..', 'x..'],
    E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'],
    R: ['xx.', 'x.x', 'xx.', 'x.x', 'x.x'],
    H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
    V: ['x.x', 'x.x', 'x.x', 'x.x', '.x.'],
    O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
    F: ['xxx', 'x..', 'xx.', 'x..', 'x..'],
    I: ['xxx', '.x.', '.x.', '.x.', 'xxx'],
};
function letters(p, x, y, text, c) {
    [...text].forEach((ch, i) => p.blit(x + i * 4, y, FONT[ch].map((r) => r.replace(/x/g, c))));
}

/**
 * A lettered truck facing right, or (`left`) mirrored for the drive back with
 * its lettering repainted so it still reads the right way round.
 */
function lettered(p, w, left, [x, y, text, c]) {
    if (!left) {
        letters(p, x, y, text, c);
        return p.rows();
    }
    const m = paint(w, p.rows().length).blit(0, 0, p.rows().map((r) => [...r].reverse().join('')));
    letters(m, w - x - text.length * 4 + 1, y, text, c);
    return m.rows();
}

/** A truck wheel (8×9) at x, its tyre on the road (bottom row `h - 1`). */
function wheel(p, x, h) {
    p.rect(x, h - 8, 8, 7, 'k');
    p.rect(x + 1, h - 9, 6, 1, 'k').rect(x + 1, h - 1, 6, 1, 'k');
    p.rect(x + 3, h - 6, 2, 2, 'a');
}

/** A truck cab facing right at x (14 wide), body top at y0, bumper on the road. */
function truckCab(p, x, y0, h, paintColor) {
    p.rect(x, y0 + 4, 10, h - 5 - y0 - 4, paintColor);
    p.rect(x + 1, y0, 8, 4, paintColor);
    p.rect(x + 3, y0 + 1, 6, 5, 's'); // windscreen
    p.rect(x + 10, y0 + 9, 4, h - 6 - y0 - 9, paintColor); // bonnet
    p.px(x + 13, y0 + 11, 'o'); // headlight
    p.rect(x + 1, y0 + 8, 2, 1, 'A'); // door handle
    p.rect(x, h - 5, 14, 1, 'A'); // bumper line
}

/**
 * El súper's truck (50×28, facing right): a white refrigerated box with
 * "SUPER" on a red band and a cooling unit on top; a red cab.
 * `bob` lifts the body a pixel for a bumpy-road frame.
 */
function superTruck({ bob = 0, left = false } = {}) {
    const h = 28;
    const p = paint(50, h);
    const y0 = 2 - bob;
    p.rect(2, y0 + 1, 34, h - 6 - y0 - 1, 'W');
    p.rect(2, h - 7 - bob, 34, 1, 'e');
    p.rect(26, y0 - 1, 8, 2, 'a').rect(27, y0 - 2, 6, 1, 'A'); // cooling unit
    p.rect(2, y0 + 7, 34, 7, 'r');
    p.rect(4, y0 + 3, 4, 2, 'y').px(5, y0 + 2, 'y'); // a little star on the box
    p.rect(2, h - 6, 34, 1, 'A'); // chassis
    truckCab(p, 36, y0 + 6, h, 'r');
    for (const x of [6, 26, 38]) wheel(p, x, h);
    return lettered(p, 50, left, [9, y0 + 8, 'SUPER', 'W']);
}

/**
 * La planta's tanker (56×28, facing right): a steel tank with a white band,
 * a fried-egg logo and "HUEVO" lettering; a blue cab.
 */
function tankerTruck({ bob = 0, left = false } = {}) {
    const h = 28;
    const p = paint(56, h);
    const y0 = 3 - bob;
    // The tank: rounded ends, light top, dark belly.
    p.rect(3, y0 + 1, 36, 15, 'a');
    p.rect(2, y0 + 3, 1, 11, 'a').rect(39, y0 + 3, 1, 11, 'a');
    p.rect(4, y0 + 2, 34, 2, 'e');
    p.rect(3, y0 + 13, 36, 3, 'A');
    p.rect(17, y0 - 1, 6, 2, 'A'); // hatch
    p.rect(3, y0 + 6, 36, 6, 'W');
    // Fried egg: white with a yolk.
    p.rect(6, y0 + 6, 7, 6, 'c').rect(8, y0 + 7, 3, 3, 'y').px(9, y0 + 7, 'o');
    p.rect(2, h - 6, 38, 1, 'A'); // chassis
    p.rect(1, h - 7 - bob, 2, 2, 'k'); // the tap at the back
    truckCab(p, 41, y0 + 5, h, 'b');
    for (const x of [5, 15, 30, 43]) wheel(p, x, h);
    return lettered(p, 56, left, [16, y0 + 7, 'HUEVO', 'b']);
}

/**
 * Don Chepe on his cargo tricycle (28×24, facing right): straw hat, white
 * shirt, pedalling behind a wooden box full of egg cartons. `pedal` swaps the legs.
 */
function tiendaTrike({ pedal = false } = {}) {
    const p = paint(28, 24);
    // Don Chepe: hat, face, moustache, shirt, apron.
    p.rect(3, 0, 8, 1, 'w').rect(1, 1, 12, 1, 'w').rect(4, 1, 6, 1, 'Y');
    p.rect(4, 2, 6, 4, 'p').px(8, 3, 'k').rect(7, 5, 3, 1, 'd');
    p.rect(3, 6, 8, 6, 'W').rect(9, 7, 4, 2, 'W').rect(12, 8, 2, 1, 'p'); // arm on the handlebar
    p.rect(4, 9, 6, 4, 'b'); // apron
    // Legs and pedals.
    if (pedal) p.rect(6, 13, 2, 3, 'B').rect(8, 15, 2, 3, 'B').rect(4, 13, 2, 2, 'B');
    else p.rect(4, 13, 2, 4, 'B').rect(6, 16, 2, 2, 'B').rect(8, 13, 2, 2, 'B');
    p.rect(2, 12, 5, 1, 'k'); // saddle
    p.rect(5, 13, 1, 6, 'A'); // seat post
    p.rect(4, 19, 18, 1, 'A'); // frame
    p.rect(12, 9, 1, 10, 'A').rect(11, 8, 3, 1, 'k'); // handlebar stem
    // The box: wooden, full of cartons with eggs peeking out.
    p.rect(14, 9, 13, 9, 'L').rect(14, 9, 13, 1, 'n').rect(14, 17, 13, 1, 'n');
    p.rect(15, 7, 11, 2, 'e');
    for (const x of [16, 19, 22]) p.rect(x, 6, 2, 2, 'E');
    p.rect(17, 12, 7, 3, 'c'); // "TIENDA" label, too small to read
    p.rect(18, 13, 5, 1, 'r');
    // Wheels: one at the back, two under the box (one hidden behind the other).
    for (const x of [1, 18]) {
        p.rect(x + 1, 18, 4, 1, 'k').rect(x, 19, 6, 4, 'k').rect(x + 1, 23, 4, 1, 'k');
        p.rect(x + 2, 20, 2, 2, 'a');
    }
    return p.rows();
}

const signPost = ['.....nn.....', '.....nn.....', '.....nn.....', '.....nn.....', '.....nn.....'];
const signForSale = [
    'llllllllllll',
    'lWWWWWWWWWWl',
    'lWrrWrWrrrWl',
    'lWWWWWWWWWWl',
    'lWrWrrrWrrWl',
    'lWWWWWWWWWWl',
    'llllllllllll',
    ...signPost,
];
const signSoon = signForSale.map((r) => r.replace(/W/g, 'L').replace(/r/g, 'n'));

/* ---------- the helpers' perks (scene.js draws them on and around the helpers) ---------- */

/** "HUEVOS" painted on a board by the road: the sobrino tends the gate (27×11). */
const signHuevos = (() => {
    const p = paint(27, 11).rect(0, 0, 27, 7, 'l').rect(1, 1, 25, 5, 'W');
    letters(p, 2, 1, 'HUEVOS', 'r');
    return p.rect(4, 7, 2, 4, 'n').rect(21, 7, 2, 4, 'n').rows();
})();

/** El balde: a blue plastic bucket on a wire handle (5×5). */
const balde = ['.kkk.', 'k...k', 'bbbbb', 'bWbbb', '.bbb.'];

/** No phone plan: a red cross by the signal bars, over the sobrino on his phone (7×4). */
const noSignal = ['r.r...W', '.r...WW', 'r.r.WWW', '...WWWW'];

/* ---------- fence (16×12 tile), bush (14×8), palm (18×40) ---------- */

const fence = [
    '.nn.............',
    '.ln.............',
    '.ln.............',
    'lLlLLLLLLLLLLLLL',
    'nnnnnnnnnnnnnnnn',
    '.ln.............',
    '.ln.............',
    '.ln.............',
    'lLlLLLLLLLLLLLLL',
    'nnnnnnnnnnnnnnnn',
    '.ln.............',
    '.ln.............',
];

const bush = [
    '....GGG.GG....',
    '..GGgggGggGG..',
    '.GgghggggghgG.',
    'GgghhgggggggGG',
    'GggggggghggggG',
    'GGgggGgggggGGG',
    '.GGGGGGGGGGGG.',
    '..GGGG..GGGG..',
];

const palm = (() => {
    const p = paint(18, 40);
    // Slightly curved trunk with ring marks.
    for (let j = 7; j < 40; j++) {
        const x = 7 + Math.round(Math.sin(j / 20));
        p.rect(x, j, 3, 1, j % 3 === 0 ? 'U' : 'u').px(x + 2, j, 'U');
    }
    p.blit(0, 0, [
        '.....GG....GG.....',
        '...GGggG..GggGG...',
        '..GggGGggGGgGggG..',
        '.Gg.G..GggG..G.gG.',
        'Gg....GgGGgG....gG',
        'G....Gg.nn.gG....G',
        '....Gg..nn..gG....',
        '...G..........G...',
    ]);
    return p.rows();
})();

/* ---------- ground tiles (16×16, no outline) ---------- */

// Deterministic pseudo-random sprinkle so tiles look hand-dithered but stable.
function noiseTile(base, specks) {
    const p = paint(16, 16).rect(0, 0, 16, 16, base);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [c, count] of specks) {
        for (let i = 0; i < count; i++) p.px(Math.floor(rand() * 16), Math.floor(rand() * 16), c);
    }
    return p.rows();
}
const grass = noiseTile('g', [['G', 22], ['h', 14]]);
const dirt = noiseTile('u', [['U', 20], ['w', 5]]);

/* ---------- people & machines in the yard (facing right; flipped when walking left) ---------- */

/** The neighbour (14×17): hair in a bun, red polka-dot dress, egg basket on her arm. */
const vecinaTop = [
    '.....dddd.....',
    '....dddddd....',
    '....dppppd....',
    '....dpkpkd....',
    '.....pqqp.....',
    '......pp......',
    '....rrrrrr.ll.',
    '...rrWrrWrrl.l',
    '...rrrrrrrpl.l',
    '...prWrrWrLLLL',
    '....rrrrrrLwwL',
    '....rWrrWrLLLL',
    '...rrrrrrrr...',
    '...rrWrrWrr...',
];
const vecina = [...vecinaTop, '....pp..pp....', '....pp..pp....', '...kkk..kkk...'];
const vecinaWalk = [...vecinaTop, '.....pp.pp....', '....pp...pp...', '...kk.....kk..'];
/** The sister, come for a shot nephew: the neighbour's shape in mourning (black veil, grey dress). */
const mourning = (rows) => rows.map((row) => row.replaceAll('d', 'k').replaceAll('r', 'A').replaceAll('W', 'a'));

/**
 * El sobrino (12×17): backwards cap, yellow jersey, jeans; `phone` = head down, phone up.
 * The primos are the same boy in another `cap` and `shirt` colour.
 */
function sobrino({ walk = false, phone = false, cap = 'b', shirt = 'y' } = {}) {
    const head = [
        '....bbbb....',
        '...bbbbbb...',
        '.bbbdpppp...',
        phone ? '....pppPp...' : '....ppkpk...',
        phone ? '....ppkpk...' : '....pppPp...',
        '.....ppp....',
    ];
    const body = phone
        ? ['...yyyyyy...', '..yyyyyykk..', '..yyyyyypk..', '..yyyyyyp...', '....yyyy....']
        : ['...yyyyyy...', '..yyyByyyy..', '..yyyyyyyy..', '..pyyyyyyp..', '....yyyy....'];
    const legs = walk
        ? ['....BBBB....', '....BB.BB...', '...BB...BB..', '...BB...BB..', '..WWW..WWW..', '............']
        : ['....BBBB....', '....BBBB....', '....BB.BB...', '....BB.BB...', '....BB.BB...', '...WWW.WWW..'];
    const tint = (rows, from, to) => rows.map((row) => row.replaceAll(from, to));
    return [...tint(head, 'b', cap), ...tint(body, 'y', shirt), ...legs];
}

/** A worker's frames: idle, walk, on the phone, and flat on the grass after his own taser. */
const boy = (colours) => ({
    outline: true,
    frames: { idle: sobrino(colours), walk: sobrino({ ...colours, walk: true }), phone: sobrino({ ...colours, phone: true }), zapped: lyingDown(sobrino(colours)) },
});

/** Recogetrón 3000 (14×16): a rusty box on treads with a warning light; `broken` (shot): light out, eyes crossed. */
function robot({ walk = false, broken = false } = {}) {
    return [
        '......k.......',
        broken ? '......k.......' : '......o.......',
        '...uuuuuuuu...',
        '...uUUUUUUu...',
        broken ? '...uUkAUAku...' : '...uUbbUbbu...',
        '...uUUUUUUu...',
        '...uUkkkkUu...',
        '...uuuuuuuu...',
        '.....nnnn.....',
        '..uuuuuuuuuu..',
        'nnuUUUyyUUUunn',
        'n.uUUUyyUUUu.n',
        'n.uUUUUUUUUu.n',
        '..uuuuuuuuuu..',
        walk ? '..nknknknknk..' : '..knknknknkn..',
        '...kkkkkkkk...',
    ];
}

/* ---------- threats (facing right) ---------- */

/** El zorro (16×10): orange, white chest and tail tip; `run` spreads the legs. */
function fox({ run = false } = {}) {
    return [
        '............t.t.',
        '............ttt.',
        '.W.........ttkt.',
        'tWt........ttttk',
        'ttt.tttttttWWW..',
        '.ttttttttttWW...',
        '..tTtttttttW....',
        '...ttttttttt....',
        run ? '..k...k..k...k..' : '...k.k....k.k...',
        run ? '.k.....kk.....k.' : '...k.k....k.k...',
    ];
}
/** La chucha (15×7): a grey opossum with a white face, pink nose and a bare pink tail. */
function chucha({ run = false } = {}) {
    return [
        '...........AA..',
        '....aaaaaaWWW..',
        '...aaaaaaaWkWW.',
        '..aaaaaaaaaWWWq',
        'qqaAaaaaaaaWW..',
        'q..aaaaaaaa....',
        run ? '...k...kk...k..' : '....k.k..k.k...',
    ];
}

/** Firulais (14×10): a brown street dog with a white muzzle and a tail up. */
function dog({ run = false } = {}) {
    return [
        '..........n...',
        '.........nLLL.',
        '.........LkLL.',
        'n........LLLWk',
        '.n.......LLL..',
        '..LLLLLLLLLL..',
        '..LWWLLLLLLL..',
        '..LLLLLLLLL...',
        run ? '.L...L...L..L.' : '..L.L....L.L..',
        run ? 'L.....L.L....L' : '..L.L....L.L..',
    ];
}

/** Michi (11×7): a black cat with yellow eyes. */
function cat({ run = false } = {}) {
    return [
        '.......d.d.',
        '.......dddd',
        'd......dydy',
        'd......dddd',
        '.dddddddd..',
        '..ddddddd..',
        run ? '.d...dd...d' : '..d.d..d.d.',
    ];
}

/** The man from la vacuna (14×17): slicked hair, sunglasses, leather jacket, gold chain. */
const vacunaTop = [
    '.....dddd.....',
    '....dddddd....',
    '....dppppd....',
    '....kkkkkk....',
    '.....pppp.....',
    '......pp......',
    '....nnnnnn....',
    '...nnnoonnn...',
    '...nnnnonnn...',
    '...pnnnnnnp...',
    '....nnnnnn....',
    '....nnnnnn....',
    '....BBBBBB....',
];
const vacunaMan = [...vacunaTop, '....BB..BB....', '....BB..BB....', '....BB..BB....', '...kkk..kkk...'];
const vacunaWalk = [...vacunaTop, '....BB.BB.....', '.....BB.BB....', '....BB...BB...', '...kk.....kk..'];

/** A policeman (14×17): green cap with a badge, green uniform, a moustache, a belt, black boots. */
const policeTop = [
    '.....GGGG.....',
    '....GGyGGG....',
    '...kkkkkkkk...',
    '....pkppkp....',
    '.....PPPP.....',
    '......pp......',
    '....GGGGGG....',
    '...GGyGGGGG...',
    '...GGGGGGGG...',
    '...pGGGGGGp...',
    '....kkkkkk....',
    '....GGGGGG....',
    '....GGGGGG....',
];
const policeMan = [...policeTop, '....GG..GG....', '....GG..GG....', '...kkk..kkk...'];
const policeWalk = [...policeTop, '.....GG.GG....', '....GG...GG...', '...kk.....kk..'];

/** El inspector de sanidad (14×17): a white hairnet cap, glasses, a white coat with a pen in the pocket, a clipboard, grey trousers. */
const inspectorTop = [
    '.....WWWW.....',
    '....WWWWWW....',
    '....dppppd....',
    '....kkpkkp....',
    '.....pppp.....',
    '......pp......',
    '....WWWWWW....',
    '...WWbWWWWW...',
    '...WWWWWnnnn..',
    '...WWWWWnwwn..',
    '...pWWWWnwwn..',
    '....WWWWnnnn..',
    '....WWWWWW....',
];
const inspectorMan = [...inspectorTop, '....AA..AA....', '....AA..AA....', '...kkk..kkk...'];
const inspectorWalk = [...inspectorTop, '.....AA.AA....', '....AA...AA...', '...kk.....kk..'];

/**
 * A vegan protester (16×22), a placard up on a pole in the right hand: long
 * `hair` or short, a `shirt`, jeans. `sign` 0: ¡ASESINO! scrawled in red; 1:
 * a hen with a heart; 2: a red X over a drumstick. `walk` swaps the legs.
 */
function vegano({ hair = 'd', long = false, shirt = 'h', sign = 0, walk = false } = {}) {
    const p = paint(16, 22);
    p.rect(6, 0, 10, 6, 'W').rect(6, 5, 10, 1, 'e');
    if (sign === 0) p.rect(7, 1, 3, 1, 'r').rect(11, 1, 4, 1, 'r').rect(7, 3, 6, 1, 'r').px(14, 3, 'r').px(14, 2, 'r');
    else if (sign === 1) p.rect(8, 2, 3, 2, 'L').px(11, 1, 'r').px(7, 3, 'Y').px(12, 2, 'r').px(13, 2, 'r').px(12, 3, 'r').px(13, 1, 'r').px(14, 1, 'r');
    else p.rect(9, 2, 3, 2, 'L').px(12, 3, 'c').px(8, 1, 'r').px(13, 1, 'r').px(9, 2, 'r').px(12, 2, 'r').px(10, 3, 'r').px(11, 3, 'r').px(8, 4, 'r').px(13, 4, 'r');
    p.rect(11, 6, 1, 8, 'n');
    // Head: hair, face, eyes.
    p.rect(4, 6, 5, 1, hair).rect(3, 7, 7, 1, hair).rect(3, 8, 1, 2, hair).rect(9, 8, 1, 1, hair);
    p.rect(4, 8, 5, 4, 'p').px(5, 9, 'k').px(7, 9, 'k').px(6, 11, 'P');
    if (long) p.rect(3, 8, 1, 6, hair).rect(9, 8, 1, 5, hair);
    p.rect(5, 12, 3, 1, 'p');
    // Shirt, the left arm down, the right up to the pole.
    p.rect(3, 13, 7, 5, shirt).rect(2, 14, 1, 3, shirt).px(2, 17, 'p').rect(10, 12, 1, 2, shirt).px(10, 11, 'p').px(11, 11, 'p');
    // Jeans and shoes.
    if (walk) p.rect(4, 18, 2, 3, 'B').rect(7, 18, 2, 2, 'B').rect(8, 20, 2, 1, 'B').rect(3, 21, 3, 1, 'k').rect(8, 21, 3, 1, 'k');
    else p.rect(4, 18, 2, 3, 'B').rect(7, 18, 2, 3, 'B').rect(3, 21, 3, 1, 'k').rect(7, 21, 3, 1, 'k');
    return p.rows();
}
const VEGAN_LOOKS = [{ hair: 'o', long: true, shirt: 'h', sign: 0 }, { hair: 'd', shirt: 'y', sign: 1 }, { hair: 'n', long: true, shirt: 's', sign: 2 }];

/** A meat thief (14×17): hood up, his face in its shadow, a grey hoodie, jeans; `sack` over his shoulder once he's loaded. */
const ladronTop = [
    '.....AAAA.....',
    '....AAAAAA....',
    '....AAPPPA....',
    '....APkPkA....',
    '....AAPPPA....',
    '.....AAAA.....',
    '....AAAAAA....',
    '...AAAaAAAA...',
    '...AAAaAAAA...',
    '...PAAaAAAP...',
    '....AAaAAA....',
    '....AAAAAA....',
    '....BBBBBB....',
];
const ladronLegs = ['....BB..BB....', '....BB..BB....', '....BB..BB....', '...kkk..kkk...'];
const ladronRun = ['....BB.BB.....', '.....BB.BB....', '....BB...BB...', '...kk.....kk..'];
function ladron({ run = false, sack = false } = {}) {
    const p = paint(14, 17).blit(0, 0, [...ladronTop, ...(run ? ladronRun : ladronLegs)]);
    if (sack) p.blit(0, 3, ['.ww...', 'wwwe..', 'wwwwe.', 'wwwwe.', 'ewwwe.', '.eee..']);
    return p.rows();
}

/**
 * La oficina's messenger (20×18, facing right): a kid in a red cap on a red
 * bicycle, a backpack, and the envelope between his teeth. `pedal` swaps the legs.
 */
function mensajero({ pedal = false } = {}) {
    const p = paint(20, 18);
    p.rect(7, 0, 5, 2, 'r').rect(11, 1, 3, 1, 'r'); // cap, brim forward
    p.rect(7, 2, 5, 3, 'p').px(10, 3, 'k').px(7, 2, 'd'); // face, eye, hair under the cap
    p.rect(11, 4, 3, 2, 'W').px(12, 4, 'e'); // the envelope
    p.rect(7, 5, 4, 5, 'c'); // shirt, leaning forward
    p.rect(10, 6, 3, 1, 'c').px(13, 6, 'p'); // arm to the handlebar
    p.rect(5, 5, 2, 4, 'b'); // backpack
    p.rect(5, 10, 4, 1, 'k'); // saddle
    if (pedal) p.rect(8, 10, 2, 3, 'B').rect(9, 13, 2, 1, 'k').rect(6, 11, 2, 2, 'B');
    else p.rect(7, 10, 2, 2, 'B').rect(8, 12, 2, 2, 'B').rect(8, 14, 2, 1, 'k');
    p.rect(7, 11, 1, 4, 'r'); // seat tube
    p.rect(7, 14, 7, 1, 'r'); // down tube
    p.rect(14, 7, 1, 8, 'A').rect(13, 6, 3, 1, 'k'); // fork and handlebar
    for (const x of [1, 12]) {
        p.rect(x + 1, 12, 4, 1, 'k').rect(x, 13, 1, 4, 'k').rect(x + 5, 13, 1, 4, 'k').rect(x + 1, 17, 4, 1, 'k');
        p.px(x + 3, 15, 'a');
    }
    return p.rows();
}

/**
 * La oficina's camioneta (46×24, facing right): a big dark SUV with tinted
 * windows, roof rails and chrome. `bob` lifts the body a pixel; `body` is its
 * paint (los muchachos' is white).
 */
function camioneta({ bob = 0, body = 'A' } = {}) {
    const h = 24;
    const p = paint(46, h);
    const y0 = 3 - bob;
    p.rect(1, y0 + 7, 44, 10, body); // body
    p.rect(4, y0, 31, 8, body); // cabin
    p.rect(35, y0 + 3, 3, 5, body); // windscreen slope
    p.rect(3, y0 - 1, 29, 1, 'a'); // roof rails
    for (const x of [6, 16, 26]) p.rect(x, y0 + 2, 8, 5, 'k'); // tinted windows
    p.rect(35, y0 + 4, 2, 3, 'k'); // windscreen
    p.rect(1, y0 + 11, 44, 1, 'a'); // chrome line
    p.rect(15, y0 + 8, 1, 7, 'k').rect(25, y0 + 8, 1, 7, 'k'); // doors
    p.px(44, y0 + 8, 'o').px(44, y0 + 9, 'o'); // headlight
    p.px(1, y0 + 8, 'r').px(1, y0 + 9, 'r'); // tail light
    p.rect(40, y0 + 14, 5, 1, 'a'); // bumper
    for (const x of [6, 33]) wheel(p, x, h);
    return p.rows();
}

/**
 * El patrón (32×28, for la ruleta rusa): white hat, dark glasses, black
 * moustache, open shirt, gold chain, a cigar.
 */
const patron = (() => {
    const p = paint(32, 28);
    p.rect(6, 4, 20, 2, 'c').rect(10, 0, 12, 5, 'c').rect(10, 3, 12, 1, 'k'); // hat with a black band
    p.rect(11, 6, 10, 11, 'P'); // face
    p.rect(10, 9, 1, 3, 'P').rect(21, 9, 1, 3, 'P'); // ears
    p.rect(11, 8, 4, 2, 'k').rect(17, 8, 4, 2, 'k').rect(15, 8, 2, 1, 'k'); // dark glasses
    p.px(12, 8, 'A').px(18, 8, 'A'); // glint
    p.rect(13, 12, 6, 2, 'k'); // moustache
    p.rect(14, 14, 4, 1, 'R'); // mouth
    p.rect(18, 14, 6, 1, 'n').px(24, 14, 'r').px(25, 13, 'a'); // cigar, ember, smoke
    p.rect(14, 17, 4, 2, 'P'); // neck
    p.rect(5, 19, 22, 9, 'W'); // shirt
    p.rect(13, 19, 6, 5, 'P'); // open collar
    for (let i = 0; i < 6; i++) p.px(12 + i, 21 + (i < 3 ? i : 5 - i), 'o'); // gold chain
    p.px(15, 24, 'O').px(16, 24, 'O'); // its medallion
    p.rect(5, 19, 2, 9, 'e').rect(25, 19, 2, 9, 'e');
    return p.rows();
})();

/** The revolver (16×9, barrel to the left): grey barrel and cylinder, brown grip. */
const revolver = [
    '..k.............',
    'AAAAAAAAAkk.....',
    'aaaaaaaaAAAk....',
    '.......kAaaAk...',
    '.......kAaaAAk..',
    '........kk.knnn.',
    '..........k.nnnn',
    '.............nnn',
    '..............nn',
];

/** La escopeta (16×4), for its button: wooden stock, grey double barrel, trigger. */
const shotgun = [
    'nnn.............',
    'nnnnllAAAAAAAAAA',
    '.nnnlkkAAAAAAAAA',
    '..n...k.........',
];

/**
 * La torre del vigilante (22×44): a tin roof on four posts, a railing around
 * the platform, splayed stilts with cross braces and a ladder. Don Efraín is
 * drawn on it separately, standing behind the railing.
 */
const tower = (() => {
    const p = paint(22, 44);
    p.rect(3, 0, 16, 1, 'A').rect(2, 1, 18, 1, 'a').rect(1, 2, 20, 1, 'a').rect(0, 3, 22, 1, 'A');
    p.rect(2, 4, 1, 15, 'n').rect(19, 4, 1, 15, 'n');
    p.rect(2, 15, 18, 1, 'n').rect(2, 16, 18, 3, 'l');
    for (let x = 5; x < 19; x += 4) p.rect(x, 16, 1, 3, 'n');
    p.rect(0, 19, 22, 1, 'n').rect(1, 20, 20, 1, 'l');
    for (let y = 21; y < 44; y++) {
        const k = Math.floor((y - 21) / 8);
        p.px(4 - k, y, 'n').px(3 - k, y, 'n').px(17 + k, y, 'n').px(18 + k, y, 'n');
    }
    // Cross braces between the stilts, and the ladder up the middle.
    for (let i = 0; i < 10; i++) {
        p.px(5 + i, 22 + i, 'l').px(16 - i, 22 + i, 'l');
        p.px(4 + i, 33 + i, 'l').px(17 - i, 33 + i, 'l');
    }
    p.rect(9, 21, 1, 23, 'L').rect(12, 21, 1, 23, 'L');
    for (let y = 22; y < 44; y += 3) p.rect(10, y, 2, 1, 'L');
    return p.rows();
})();

/** Don Efraín (16×9, from the waist up, facing right): blue cap and shirt, a badge, his rifle up, aimed (laser pointer taped under the barrel), or asleep. */
const guardIdle = [
    '...BBB......A...',
    '..BBBBBB...A....',
    '...ppkp...A.....',
    '...pppp..A......',
    '...PPP..A.......',
    '..BBBBBpn.......',
    '.BBBBBBnn.......',
    '.BBByBBB........',
    '.BBBBBBB........',
];
const guardAim = [
    '...BBB..........',
    '..BBBBBB........',
    '...ppkp.........',
    '...pppp.........',
    '...PPPPnnkkkkkkk',
    '..BBBBpp..rr....',
    '.BBBBBBB........',
    '.BBByBBB........',
    '.BBBBBBB........',
];
const guardSleep = [
    '................',
    '...BBB.......A..',
    '..BBBBBB....A...',
    '...BBBBp...A....',
    '...pppP...A.....',
    '..BBBBBBnn......',
    '.BBBBBBBn.......',
    '.BBByBBB........',
    '.BBBBBBB........',
];

/** One of los muchachos (16×16): black cap, dark glasses, stubble, a camouflage shirt, jeans, a rifle (held across, or aimed to the right). */
const muchachoLegs = [
    '....BBBBB.......',
    '....BB.BB.......',
    '....BB.BB.......',
    '....BB.BB.......',
    '...kkk.kkk......',
];
const muchachoIdle = [
    '....kkkk........',
    '...kkkkkkk......',
    '....kkpkk.......',
    '....pppp........',
    '....PPPP........',
    '.....pp......A..',
    '...GgGGgG...A...',
    '..GGgGGGgG.A....',
    '..pGGgGGpnA.....',
    '...gGGGgGA......',
    '...GGgGGn.......',
    ...muchachoLegs,
];
const muchachoAim = [
    '....kkkk........',
    '...kkkkkkk......',
    '....kkpkk.......',
    '....pppp........',
    '....PPPPnnAAAAAA',
    '.....ppp..A.....',
    '...GgGGgp.......',
    '..GGgGGGgG......',
    '..GGGgGGGG......',
    '...gGGGgG.......',
    '...GGgGGG.......',
    ...muchachoLegs,
];

/** A dead animal: the live sprite upside down, legs in the air. */
const upsideDown = (rows) => [...rows].reverse();

/** A dead person: the standing sprite turned on its back (rotated, head to the right), empty rows trimmed. */
function lyingDown(rows) {
    const h = rows.length;
    const turned = [...rows[0]].map((_, x) => rows.map((_, y) => rows[h - 1 - y][x]).join(''));
    return turned.filter((row) => /[^.]/.test(row));
}

/**
 * The chiva after la escopeta (60×34): burnt black and grey, the cargo and
 * the passengers gone, a few embers in the frame.
 */
function charred(rows, { cargo = 5, hubs = 25 } = {}) {
    return rows.map((row, y) => [...row].map((c, x) => {
        if (c === '.' || y < cargo) return '.'; // the roof cargo (the rows above `cargo`) is gone
        if (c === 'e' && y > hubs) return 'A'; // hubcaps
        if (c === 'k') return 'k';
        const n = (x * 7 + y * 13) % 11;
        return n === 0 ? 'R' : n < 4 ? 'A' : n < 8 ? 'k' : 'n';
    }).join(''));
}

/** A dead hen (16×7): flat on her side, legs in the air, comb limp, eye shut. */
const henDead = [
    '.....Y...Y......',
    '.....Y...Y......',
    '....YY..YY......',
    '..LLLLLLLLLLrr..',
    '.LLLnnnnnLLLLLr.',
    'nLLLLnnnLLLLkkLy',
    '.nLLLLLLLLLLLLL.',
];

/** Half eaten: the middle pecked open down to the ribs. */
const henDeadHalf = [
    '.....Y...Y......',
    '.....Y...Y......',
    '....YY..YY......',
    '..LLL.c.c...rr..',
    '.LLnRcRcRcRLLLr.',
    'nLLRRRRRRRRLkkLy',
    '.nLLLRRRRRLLLLL.',
];

/** Picked clean: ribs, a skull, the feet and a few feathers. */
const henDeadBones = [
    '................',
    '.....Y...Y......',
    '....YY..YY......',
    '...c.c.c.c...cc.',
    '..cccccccccc.ckc',
    '.L..c.c.c.c..cc.',
    '..........L.....',
];

/** Blood and loose feathers under a body (20×5, no outline). */
const blood = [
    'L.......R......e....',
    '...RRRRRRRRR.R......',
    '.RRRRRRRRRRRRRRR...L',
    '..RRRRrRRRRRRRRRR...',
    'e...RR..RRRR..RR.R..',
];

/** A memorial cross with a candle (8×11); the flame flickers between two frames. */
function cross(flame) {
    return [
        '...c....',
        '...c....',
        '.ccccc..',
        '...c..' + flame[0] + '.',
        '...c..' + flame[1] + '.',
        '...c..W.',
        '...c..W.',
        '...c..W.',
        '...c..W.',
        '.uuuuuuu',
        'uuuuuuuu',
    ];
}

/* ---------- boosts lying in the yard ---------- */

/** A tinto: a little white cup of black coffee, steaming (8×9). */
const tintoCup = [
    'cnnnnc..',
    'ccccccc.',
    'cccccc.c',
    'ccccccc.',
    '.cccc...',
    'eeeeee..',
];
const tinto = (steam) => [...steam, ...tintoCup];
const tintoA = tinto(['.W..W...', '..W..W..', '.W..W...']);
const tintoB = tinto(['..W..W..', '.W..W...', '..W..W..']);

/** An acordeón left in the yard, its bellows breathing (10×7): red end boards, keys on the left. */
const accordion = (fold) => Array.from({ length: 7 }, (_, i) => `r${i % 2 ? 'W' : 'r'}${fold}rr`);
const accordionA = accordion('wewewe');
const accordionB = accordion('.wewe.');

/** A bottle of aguardiente: blue cap, white-and-blue label (4×10). */
const bottle = ['.bb.', '.ss.', '.ss.', 'ssss', 'ssss', 'WWWW', 'WbbW', 'WWWW', 'ssss', 'ssss'];
const bottleShine = bottle.map((r, i) => (i === 3 || i === 4 ? 'sWss' : r));

/** A red "!" over a threat behind the fence (3×8). */
const alert = ['.r.', 'rrr', 'rrr', 'rrr', '.r.', '.r.', '...', '.r.'];

/* ---------- la gallera (El Monte) ---------- */

/**
 * A gallo fino (14×16, facing right): upright, long yellow legs, the comb cut
 * down to a nub, gold hackles, a red-brown body and a black sickle tail with
 * a green sheen. `jump`: up in the air, spurs forward, wings out.
 * `rival` swaps him to a white-and-grey gallo giro.
 */
const GALLO_TOP = [
    '..........r...',
    '.........rOO..',
    '.........OkOy.',
    '.........OOOY.',
    'kk.......oOr..',
    'kGk.....oOO...',
    'kkGk...oOOO...',
    '.kGkRRRRROO...',
    '.kkRRRRRRRO...',
    '..kRRrrrRRR...',
    '...RRRrrRRR...',
    '....RRRRRR....',
];
function gallo({ jump = false, rival = false } = {}) {
    const p = paint(14, 16);
    if (jump) {
        p.blit(0, 0, GALLO_TOP.map((r, i) => (i === 7 || i === 8 ? r.replace('RRRRR', 'RkkRR') : r)));
        p.blit(0, 6, ['...rr.........', '..rRr.........']); // a wing flung up
        p.blit(0, 12, ['......Y..Y....', '.......Y..YY..', '........YY..Y.', '..............']);
    } else {
        p.blit(0, 0, GALLO_TOP);
        p.blit(0, 12, ['.....Y..Y.....', '.....Y..Y.....', '.....Y..Y.....', '....YY.YY.....']);
    }
    const rows = p.rows();
    // The rival: grey body, white hackles; his comb and wattle stay red.
    return rival ? rows.map((r, y) => r.replace(/R/g, 'a').replace(/r/g, y > 6 ? 'W' : 'r').replace(/O/g, 'W').replace(/o/g, 'e').replace(/G/g, 'A')) : rows;
}

/**
 * A cage for a gallo (12×11): a crate of slats, its inside in shadow; `full`
 * with a gallo behind the slats, `rest` with one sitting, a bandage on his head.
 */
function jaula(look = 'empty') {
    const p = paint(12, 11);
    p.rect(0, 0, 12, 11, 'n').rect(1, 1, 10, 9, 'U');
    if (look === 'full') p.blit(1, 1, ['.......rr.', '......rOOy', '......OOO.', '.kk..oOO..', 'kGRRRRRO..', '.kRRRRRR..', '..RRRRRR..', '...Y..Y...', '...Y..Y...']);
    if (look === 'rest') p.blit(1, 1, ['..........', '......WWW.', '......OkOy', '.kk..oOOO.', 'kGRRRRRO..', '.kRRRRRR..', '..RRRRRR..', '..RRRRRR..', '..........']);
    for (let x = 3; x < 11; x += 3) p.rect(x, 1, 1, 9, 'n');
    p.rect(0, 0, 12, 1, 'L');
    return p.rows();
}

/** The pit (shared by every level): sand in an oval, `w` wide, its bottom on the sprite's last row; the back plank wall over its far edge. */
function pit(p, w, h) {
    const left = Math.round((w - 48) / 2);
    p.rect(left + 2, h - 9, 44, 9, 'w').rect(left, h - 7, 48, 7, 'w');
    p.rect(left + 4, h - 3, 6, 1, 'e').rect(left + 30, h - 5, 8, 1, 'e').rect(left + 16, h - 2, 5, 1, 'e').px(left + 24, h - 6, 'R').px(left + 25, h - 6, 'R'); // footprints, a little blood
    p.rect(left + 1, h - 14, 46, 5, 'l').rect(left + 1, h - 14, 46, 1, 'L');
    for (let x = left + 4; x < left + 46; x += 5) p.rect(x, h - 13, 1, 4, 'n');
}

/** Spectators: a head (hat `hat`), a shirt, at x (centre) with the head's top at y; `cheer` raises the arms, cash in a fist. */
function fan(p, x, y, hat, shirt, cheer) {
    if (hat === 'v') p.rect(x - 3, y + 1, 7, 1, 'w').rect(x - 1, y, 3, 1, 'w').px(x - 2, y + 1, 'k').px(x + 2, y + 1, 'k'); // a sombrero vueltiao
    else p.rect(x - 1, y, 3, 2, hat);
    p.rect(x - 1, y + 2, 3, 2, 'p').px(x, y + 3, 'P');
    p.rect(x - 2, y + 4, 5, 3, shirt);
    if (cheer) p.px(x - 3, y + 1, 'p').px(x - 3, y + 2, 'p').px(x + 3, y + 1, 'p').px(x + 3, y, 'h');
    else p.px(x - 3, y + 5, 'p').px(x + 3, y + 5, 'p');
}

/**
 * La gallera, one sprite per level, with the pit at the bottom (its feet);
 * the `b` frame is the crowd at a fight, arms up.
 * - patio (56×26): the plank ring in the scrub, four men standing behind it.
 * - gradería (64×40): three tiers of bleachers full of men, a zinc roof on poles.
 * - coliseo (80×50): a round whitewashed coliseo with a red cone roof and a
 *   rooster on its flag, floodlights, the bleachers inside the open front.
 */
const FANS = [['v', 'r'], ['k', 'W'], ['v', 'b'], ['n', 'y'], ['v', 'W'], ['k', 'h'], ['v', 'r'], ['n', 'b']];
function galleraPatio(cheer) {
    const p = paint(56, 26);
    p.rect(2, 16, 4, 4, 'l').rect(2, 16, 4, 1, 'L'); // a crate to stand on
    [10, 22, 34, 46].forEach((x, i) => fan(p, x, 6 + (i % 2), ...FANS[i], cheer && i !== 1));
    pit(p, 56, 26);
    return p.rows();
}
function galleraGraderia(cheer) {
    const p = paint(64, 40);
    // The zinc roof on four poles.
    for (let x = 0; x < 64; x++) p.rect(x, 0, 1, 3, x % 2 ? 'a' : 'A');
    p.rect(0, 3, 64, 1, 'k');
    for (const x of [1, 21, 42, 62]) p.rect(x, 4, 1, 22, 'n');
    // Three tiers, the back one highest, a row of men on each.
    for (let t = 0; t < 3; t++) {
        const y = 11 + t * 5;
        p.rect(3, y + 4, 58, 1, 'n').rect(3, y + 5, 58, 1, 'l');
        for (let k = 0; k < 7; k++) {
            const [hat, shirt] = FANS[(k + t * 3) % FANS.length];
            fan(p, 7 + k * 8 + (t % 2) * 4, y - 3, hat, shirt, cheer && (k + t) % 3 !== 0);
        }
    }
    pit(p, 64, 40);
    return p.rows();
}
function galleraColiseo(cheer) {
    const p = paint(80, 50);
    // The cone roof and its flag: a red gallo on white.
    for (let y = 0; y < 12; y++) {
        const half = 8 + y * 3;
        p.rect(40 - half, 6 + y, half * 2, 1, y % 3 === 2 ? 'T' : 't');
    }
    p.rect(39, 0, 1, 7, 'n').rect(40, 0, 7, 5, 'W').rect(42, 1, 3, 3, 'r').px(44, 0, 'r');
    // Whitewashed round walls; the open front shows the bleachers inside.
    p.rect(4, 18, 72, 22, 'c').rect(4, 18, 72, 1, 'e').rect(4, 38, 72, 2, 'e');
    p.rect(12, 20, 56, 18, 'd');
    for (let t = 0; t < 3; t++) {
        const y = 22 + t * 5;
        p.rect(12, y + 4, 56, 1, 'n');
        for (let k = 0; k < 7; k++) {
            const [hat, shirt] = FANS[(k * 3 + t) % FANS.length];
            fan(p, 15 + k * 8 + (t % 2) * 3, y - 2, hat, shirt, cheer && (k + t) % 3 !== 1);
        }
    }
    // Floodlights on poles at both sides, lit at a fight.
    for (const x of [1, 77]) p.rect(x, 8, 1, 32, 'A').rect(x - 1, 6, 3, 2, cheer ? 'o' : 'e').rect(x - 1, 8, 3, 1, 'k');
    // A sign over the opening: red, a white band (too small to read).
    p.rect(26, 17, 28, 4, 'r').rect(28, 18, 24, 1, 'W').rect(30, 20, 20, 1, 'W');
    pit(p, 80, 50);
    return p.rows();
}
/** The pit's front wall (50×6), drawn in front of the gallos fighting. */
const galleraFront = (() => {
    const p = paint(50, 6);
    p.rect(0, 0, 50, 6, 'l').rect(0, 0, 50, 1, 'L').rect(0, 5, 50, 1, 'n');
    for (let x = 3; x < 50; x += 5) p.rect(x, 1, 1, 4, 'n');
    return p.rows();
})();

/**
 * A rival gallero (14×19): a sombrero vueltiao, a moustache, a white
 * guayabera; his gallo under his arm (`gallo`), or both arms up at the fight
 * (`cheer`). A tramposo walks (`walk`) to the cages and holds out a little
 * green bottle (`pour`).
 */
function gallero({ gallo: holding = true, cheer = false, walk = false, pour = false } = {}) {
    const p = paint(14, 19);
    // The sombrero vueltiao: a cream crown and a wide brim, both with black bands.
    p.rect(5, 0, 4, 2, 'w').rect(5, 1, 4, 1, 'k').rect(1, 2, 12, 1, 'w').px(2, 2, 'k').px(4, 2, 'k').px(9, 2, 'k').px(11, 2, 'k');
    p.rect(5, 3, 4, 3, 'p').px(6, 3, 'k').px(8, 3, 'k').rect(5, 4, 4, 1, 'd').px(7, 5, 'P');
    p.rect(4, 6, 6, 7, 'W').rect(4, 12, 6, 1, 'e').px(5, 8, 'e').px(5, 10, 'e');
    if (walk) p.rect(4, 13, 2, 4, 'B').rect(9, 13, 2, 4, 'B').rect(3, 17, 3, 2, 'k').rect(9, 17, 3, 2, 'k');
    else p.rect(5, 13, 2, 4, 'B').rect(8, 13, 2, 4, 'B').rect(4, 17, 3, 2, 'k').rect(8, 17, 3, 2, 'k');
    if (pour) p.rect(3, 7, 1, 5, 'p').rect(10, 7, 3, 1, 'p').rect(12, 8, 2, 3, 'h').px(12, 8, 'W').px(13, 11, 'h');
    else if (cheer) p.rect(2, 3, 1, 4, 'p').rect(11, 3, 1, 4, 'p').px(11, 2, 'h').px(2, 2, 'h');
    else p.rect(3, 7, 1, 5, 'p').rect(10, 7, 1, 5, 'p');
    if (holding) p.blit(8, 6, ['...r.', '..WWy', '..Wr.', 'aWWW.', 'aaWW.', '.aaa.']); // the gallo giro under his arm
    return p.rows();
}

/** Brayan, el cuidandero (12×15): a boy sitting on the ground by the cages in a green shirt and a brown cap, asleep (`sleep`: eyes shut) or awake. */
function brayan(sleep) {
    const rows = sobrino({ cap: 'n', shirt: 'h' }).slice(0, 11);
    if (sleep) rows[3] = '....ppPpP...';
    return [...rows, '..BBBBBBBB..', '..BBBBBBBB..', '.WWW....WWW.', '............'];
}

/**
 * Los sicarios en moto (24×21, facing right; drawn flipped, riding left): a
 * black motorbike with a red tank, the driver in a black helmet and a blue
 * jacket, the parrillero behind him in a grey helmet and a dark hoodie
 * (`riders`: 2, 1 or 0). `shoot`: the parrillero's arm out with a pistol.
 * `bob`: the body a pixel lower, for the ride.
 */
function sicarios({ riders = 2, shoot = false, bob = false } = {}) {
    const p = paint(24, 21);
    const o = bob ? 1 : 0;
    for (const wx of [2, 17]) p.blit(wx, 16, ['.kkk.', 'kAaAk', 'kaWak', 'kAaAk', '.kkk.']);
    // The bike: seat, red tank, engine, exhaust, fork and handlebar.
    p.rect(5, 12 + o, 9, 2, 'k').rect(13, 11 + o, 4, 3, 'r').px(14, 11 + o, 'W').rect(9, 14 + o, 6, 2, 'A').rect(1, 14 + o, 5, 1, 'a');
    p.rect(18, 9 + o, 1, 8, 'A').rect(17, 8 + o, 3, 1, 'k').px(20, 10 + o, 'y');
    if (riders >= 1) {
        // The driver: black helmet with a grey visor, blue jacket, arms to the bars, jeans, boots.
        p.rect(12, 1 + o, 4, 4, 'k').rect(14, 2 + o, 2, 1, 'A');
        p.rect(11, 5 + o, 5, 6, 'B').rect(15, 7 + o, 3, 1, 'B').px(18, 8 + o, 'p');
        p.rect(12, 11 + o, 4, 1, 'b').rect(15, 12 + o, 1, 3, 'b').rect(15, 15 + o, 2, 1, 'k');
    }
    if (riders >= 2) {
        // The parrillero, higher on the back: grey helmet, dark hoodie; his pistol out over the driver's shoulder.
        p.rect(6, 0 + o, 4, 4, 'A').rect(8, 1 + o, 2, 1, 'k');
        p.rect(5, 4 + o, 5, 7, 'n').rect(6, 11 + o, 4, 1, 'B').rect(6, 12 + o, 1, 3, 'B').rect(6, 15 + o, 2, 1, 'k');
        if (shoot) p.px(10, 4 + o, 'n').px(11, 4 + o, 'n').px(11, 3 + o, 'n').px(12, 3 + o, 'n').px(12, 2 + o, 'n').px(13, 1 + o, 'p').rect(14, 0 + o, 4, 1, 'k').px(14, 1 + o, 'k');
        else p.rect(9, 6 + o, 2, 3, 'n').px(11, 8 + o, 'p');
    }
    return p.rows();
}

/** A sicario off his moto (10×17): helmet, jacket, jeans; for the body on the road. */
const sicarioMan = (() => {
    const p = paint(10, 17);
    p.rect(3, 0, 4, 4, 'k').rect(5, 1, 2, 1, 'A');
    p.rect(2, 4, 6, 6, 'B').rect(1, 5, 1, 4, 'B').rect(8, 5, 1, 4, 'B').px(1, 9, 'p').px(8, 9, 'p');
    p.rect(3, 10, 2, 5, 'b').rect(6, 10, 2, 5, 'b').rect(2, 15, 3, 2, 'k').rect(6, 15, 3, 2, 'k');
    return p.rows();
})();

/* ---------- registry ---------- */

export const SPRITES = {
    hen: { outline: true, frames: { idle: henIdle, blink: henBlink, peck: henPeck, sit: henSit } },
    henOld: { outline: true, frames: { idle: aged(henIdle), blink: aged(henBlink), peck: aged(henPeck), sit: aged(henSit) } },
    // A pollo de engorde: white, bred for la planta.
    henWhite: { outline: true, frames: { idle: broiler(henIdle) } },
    henNaked: { outline: true, frames: { idle: plucked(henIdle), blink: plucked(henBlink), peck: plucked(henPeck), sit: plucked(henSit) } },
    henRuana: { outline: true, frames: { idle: inRuana(henIdle), blink: inRuana(henBlink), peck: inRuana(henPeck), sit: inRuana(henSit, 2) } },
    henSick: { outline: true, frames: { idle: sickly(henIdle), blink: sickly(henBlink), peck: sickly(henPeck), sit: sickly(henSit) } },
    gallinazo: { outline: false, frames: { up: vultureUp, down: vultureDown } },
    gallinazoDead: { outline: true, frames: { idle: vultureDead } },
    chick: { outline: true, frames: { idle: chick, hop: chickHop } },
    egg: { outline: true, frames: { idle: egg } },
    goldenEgg: { outline: true, frames: { idle: goldenEgg } },
    question: { outline: true, frames: { idle: question } },
    tray: { outline: true, frames: { empty: trayEmpty, some: traySome, full: trayFull } },
    nest: { outline: true, frames: { idle: nest } },
    coop: { outline: true, frames: { idle: coop } },
    coopBig: { outline: true, frames: { idle: coopBig } },
    galpon: { outline: true, frames: { idle: galpon } },
    galponModern: { outline: true, frames: { idle: galponModern } },
    flag: { outline: true, frames: { idle: flag } },
    virgen: { outline: false, frames: { idle: virgen } },
    bulb: { outline: false, frames: { idle: bulb } },
    radio: { outline: true, frames: { idle: radio } },
    note: { outline: true, frames: { idle: note } },
    canasta: { outline: true, frames: { empty: canasta('empty'), some: canasta('some'), full: canasta('full') } },
    huacal: { outline: true, frames: { empty: huacal('empty'), some: huacal('some'), full: huacal('full') } },
    storeroom: { outline: true, frames: { idle: storeroom } },
    sack: { outline: true, frames: { idle: sack } },
    signHuevos: { outline: true, frames: { idle: signHuevos } },
    balde: { outline: true, frames: { idle: balde } },
    noSignal: { outline: true, frames: { idle: noSignal } },
    moto: { outline: true, frames: { idle: moto(), bob: moto({ bob: true }) } },
    coldroom: { outline: true, frames: { idle: coldroom(false), b: coldroom(true) } },
    // David's faces, then each again as the darkness wears him down: 'idle1' … 'sad4' (see david()).
    david: {
        outline: true,
        frames: Object.fromEntries([0, 1, 2, 3, 4].flatMap((wear) => [
            [`idle${wear || ''}`, david({ wear })],
            [`blink${wear || ''}`, david({ blink: true, wear })],
            [`worried${wear || ''}`, david({ mood: 'worried', wear })],
            [`surprised${wear || ''}`, david({ mood: 'surprised', wear })],
            [`sad${wear || ''}`, david({ mood: 'sad', wear })],
        ])),
    },
    davidDead: { outline: true, frames: { idle: davidDead() } },
    fox: { outline: true, frames: { idle: fox(), run: fox({ run: true }) } },
    chucha: { outline: true, frames: { idle: chucha(), run: chucha({ run: true }) } },
    dog: { outline: true, frames: { idle: dog(), run: dog({ run: true }) } },
    cat: { outline: true, frames: { idle: cat(), run: cat({ run: true }) } },
    henDead: { outline: true, frames: { idle: henDead, half: henDeadHalf, bones: henDeadBones } },
    vacuna: { outline: true, frames: { idle: vacunaMan, walk: vacunaWalk } },
    police: { outline: true, frames: { idle: policeMan, walk: policeWalk } },
    inspector: { outline: true, frames: { idle: inspectorMan, walk: inspectorWalk } },
    ladron: { outline: true, frames: { idle: ladron(), run: ladron({ run: true }), sack: ladron({ sack: true }), sackRun: ladron({ run: true, sack: true }) } },
    ladronDead: { outline: true, frames: { idle: lyingDown(ladron()) } },
    // La oficina: the messenger on his bicycle (and shot: the kid on his back), the camioneta, el patrón and his revolver.
    mensajero: { outline: true, frames: { idle: mensajero(), ride: mensajero({ pedal: true }) } },
    mensajeroDead: { outline: true, frames: { idle: lyingDown(sobrino({ cap: 'r', shirt: 'c' })) } },
    lavado: { outline: true, frames: { idle: camioneta(), b: camioneta({ bob: 1 }) } },
    lavadoWreck: { outline: true, frames: { idle: charred(camioneta(), { cargo: 1, hubs: 19 }) } },
    muchachosTruck: { outline: true, frames: { idle: camioneta({ body: 'c' }), b: camioneta({ body: 'c', bob: 1 }) } },
    muchacho: { outline: true, frames: { idle: muchachoIdle, aim: muchachoAim } },
    patron: { outline: false, frames: { idle: patron } },
    revolver: { outline: true, frames: { idle: revolver } },
    // The vegans at the corral, each with a placard, and shot (lying on the road, the placard beside them).
    ...Object.fromEntries(VEGAN_LOOKS.map((look, i) => [`vegano${i}`, { outline: true, frames: { idle: vegano(look), walk: vegano({ ...look, walk: true }) } }])),
    ...Object.fromEntries(VEGAN_LOOKS.map((look, i) => [`vegano${i}Dead`, { outline: true, frames: { idle: lyingDown(vegano(look)) } }])),
    shotgun: { outline: true, frames: { idle: shotgun } },
    tower: { outline: true, frames: { idle: tower } },
    incubator0: { outline: true, frames: { idle: incubatorBox(true), b: incubatorBox(false) } },
    incubator1: { outline: true, frames: { idle: incubatorCabinet(true), b: incubatorCabinet(false) } },
    incubator2: { outline: true, frames: { idle: incubatorPlant(true), b: incubatorPlant(false) } },
    guard: { outline: true, frames: { idle: guardIdle, aim: guardAim, sleep: guardSleep } },
    // Shot bodies (la escopeta): whole until they're half eaten, then the same bones as a hen.
    foxDead: { outline: true, frames: { idle: upsideDown(fox()) } },
    chuchaDead: { outline: true, frames: { idle: upsideDown(chucha()) } },
    vacunaDead: { outline: true, frames: { idle: lyingDown(vacunaMan) } },
    inspectorDead: { outline: true, frames: { idle: lyingDown(inspectorMan) } },
    blood: { outline: false, frames: { idle: blood } },
    cross: { outline: true, frames: { a: cross('oO'), b: cross('.y') } },
    alert: { outline: true, frames: { idle: alert } },
    tinto: { outline: true, frames: { idle: tintoA, b: tintoB } },
    vallenato: { outline: true, frames: { idle: accordionA, b: accordionB } },
    aguardiente: { outline: true, frames: { idle: bottle, b: bottleShine } },
    vecina: { outline: true, frames: { idle: vecina, walk: vecinaWalk } },
    sobrino: boy({}),
    primoRed: boy({ cap: 'y', shirt: 'r' }),
    primoGreen: boy({ cap: 'B', shirt: 'h' }),
    primoWhite: boy({ cap: 'r', shirt: 'W' }),
    robot: { outline: true, frames: { idle: robot(), walk: robot({ walk: true }), broken: robot({ broken: true }) } },
    hermana: { outline: true, frames: { idle: mourning(vecina), walk: mourning(vecinaWalk) } },
    // Shot nephews, lying where they fell.
    sobrinoDead: { outline: true, frames: { idle: lyingDown(sobrino()) } },
    primoRedDead: { outline: true, frames: { idle: lyingDown(sobrino({ cap: 'y', shirt: 'r' })) } },
    primoGreenDead: { outline: true, frames: { idle: lyingDown(sobrino({ cap: 'B', shirt: 'h' })) } },
    primoWhiteDead: { outline: true, frames: { idle: lyingDown(sobrino({ cap: 'r', shirt: 'W' })) } },
    // Shot pollitos and pets, feet up.
    chickDead: { outline: true, frames: { idle: upsideDown(chick) } },
    dogDead: { outline: true, frames: { idle: upsideDown(dog()) } },
    catDead: { outline: true, frames: { idle: upsideDown(cat()) } },
    house: { outline: true, frames: { idle: house } },
    signForSale: { outline: true, frames: { idle: signForSale } },
    signSoon: { outline: true, frames: { idle: signSoon } },
    bush: { outline: true, frames: { idle: bush } },
    palm: { outline: true, frames: { idle: palm } },
    chiva: { outline: true, frames: { idle: chiva(), bob: chiva({ bob: 1 }) } },
    chivaWreck: { outline: true, frames: { idle: charred(chiva()) } },
    // The other buyers' vehicles, shot: Don Chepe's hat and the cartons are gone with the top rows.
    tiendaWreck: { outline: true, frames: { idle: charred(tiendaTrike(), { cargo: 6, hubs: 18 }) } },
    superWreck: { outline: true, frames: { idle: charred(superTruck(), { cargo: 1, hubs: 22 }) } },
    liquidoWreck: { outline: true, frames: { idle: charred(tankerTruck(), { cargo: 1, hubs: 22 }) } },
    carniceriaWreck: { outline: true, frames: { idle: charred(motocarro(), { cargo: 3, hubs: 17 }) } },
    frigorificoWreck: { outline: true, frames: { idle: charred(frigoTruck(), { cargo: 1, hubs: 22 }) } },
    tienda: { outline: true, frames: { idle: tiendaTrike(), b: tiendaTrike({ pedal: true }) } },
    super: { outline: true, frames: { idle: superTruck(), bob: superTruck({ bob: 1 }), left: superTruck({ left: true }), leftBob: superTruck({ bob: 1, left: true }) } },
    liquido: { outline: true, frames: { idle: tankerTruck(), bob: tankerTruck({ bob: 1 }), left: tankerTruck({ left: true }), leftBob: tankerTruck({ bob: 1, left: true }) } },
    carniceria: { outline: true, frames: { idle: motocarro(), b: motocarro({ bob: 1 }) } },
    frigorifico: { outline: true, frames: { idle: frigoTruck(), bob: frigoTruck({ bob: 1 }), left: frigoTruck({ left: true }), leftBob: frigoTruck({ bob: 1, left: true }) } },
    // La planta de beneficio, by level (`b`: at work), and its corral.
    planta0: { outline: true, frames: { idle: plantaStump(false), b: plantaStump(true) } },
    planta1: { outline: true, frames: { idle: plantaPlucker(false), b: plantaPlucker(true) } },
    planta2: { outline: true, frames: { idle: plantaBuilding(), b: plantaBuilding({ work: true }) } },
    planta3: { outline: true, frames: { idle: plantaBuilding({ sign: 'salchichon' }), b: plantaBuilding({ work: true, sign: 'salchichon' }) } },
    planta4: { outline: true, frames: { idle: plantaBuilding({ sign: 'nuggets' }), b: plantaBuilding({ work: true, sign: 'nuggets' }) } },
    corralBack: { outline: false, frames: { idle: corralBack } },
    generador: { outline: true, frames: { idle: generador(false), run: generador(true) } },
    // La gallera on El Monte, by level (`b`: the crowd at a fight), its pit's front wall, the gallos, their cages and a rival gallero.
    gallera0: { outline: true, frames: { idle: galleraPatio(false), b: galleraPatio(true) } },
    gallera1: { outline: true, frames: { idle: galleraGraderia(false), b: galleraGraderia(true) } },
    gallera2: { outline: true, frames: { idle: galleraColiseo(false), b: galleraColiseo(true) } },
    galleraFront: { outline: true, frames: { idle: galleraFront } },
    gallo: { outline: true, frames: { idle: gallo(), jump: gallo({ jump: true }), run: gallo({ jump: true }) } },
    galloRival: { outline: true, frames: { idle: gallo({ rival: true }), jump: gallo({ jump: true, rival: true }) } },
    galloDead: { outline: true, frames: { idle: upsideDown(gallo()) } },
    galloRivalDead: { outline: true, frames: { idle: upsideDown(gallo({ rival: true })) } },
    jaula: { outline: true, frames: { empty: jaula(), full: jaula('full'), rest: jaula('rest') } },
    gallero: { outline: true, frames: { idle: gallero(), stand: gallero({ gallo: false }), cheer: gallero({ gallo: false, cheer: true }), walk: gallero({ walk: true }), pour: gallero({ gallo: false, pour: true }) } },
    galleroDead: { outline: true, frames: { idle: lyingDown(gallero({ gallo: false })) } },
    brayan: { outline: true, frames: { idle: brayan(true), awake: brayan(false) } },
    sicarios: { outline: true, frames: { idle: sicarios(), bob: sicarios({ bob: true }), shoot: sicarios({ shoot: true }), shootBob: sicarios({ shoot: true, bob: true }), solo: sicarios({ riders: 1 }), soloBob: sicarios({ riders: 1, bob: true }), empty: sicarios({ riders: 0 }) } },
    sicariosWreck: { outline: true, frames: { idle: charred(sicarios({ riders: 0 }), { cargo: 8, hubs: 30 }) } },
    sicarioDead: { outline: true, frames: { idle: lyingDown(sicarioMan) } },
    corralFront: { outline: false, frames: { idle: corralFront } },
    fence: { outline: false, frames: { idle: fence } },
    grass: { outline: false, frames: { idle: grass } },
    dirt: { outline: false, frames: { idle: dirt } },
};

/* ---------- pure conversion (no DOM) ---------- */

/** Rows → 2D array of hex colours (null = transparent), with optional outline. */
export function toPixels(rows, outline) {
    const w = rows[0].length;
    rows.forEach((r, i) => {
        if (r.length !== w) throw new Error(`sprite row ${i} is ${r.length} wide, expected ${w}`);
    });
    let grid = rows.map((r) => [...r].map((c) => {
        if (c === '.') return null;
        if (!(c in PALETTE)) throw new Error(`unknown palette key "${c}"`);
        return PALETTE[c];
    }));
    if (!outline) return grid;
    // Pad by 1px, then paint every empty pixel that touches a filled one (4-neighbourhood).
    const H = grid.length + 2;
    const W = w + 2;
    const filled = (x, y) => x > 0 && y > 0 && x <= w && y <= grid.length && grid[y - 1][x - 1] !== null;
    const out = [];
    for (let y = 0; y < H; y++) {
        const row = [];
        for (let x = 0; x < W; x++) {
            if (filled(x, y)) row.push(grid[y - 1][x - 1]);
            else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) row.push(PALETTE.k);
            else row.push(null);
        }
        out.push(row);
    }
    return out;
}

/* ---------- browser: pre-render every frame to an offscreen canvas ---------- */

/** Returns { [sprite]: { [frame]: HTMLCanvasElement } } at 1× scale. */
export function buildSprites(doc = document) {
    const result = {};
    for (const [name, def] of Object.entries(SPRITES)) {
        result[name] = {};
        for (const [frame, rows] of Object.entries(def.frames)) {
            const px = toPixels(rows, def.outline);
            const canvas = doc.createElement('canvas');
            canvas.width = px[0].length;
            canvas.height = px.length;
            const ctx = canvas.getContext('2d');
            px.forEach((row, y) => row.forEach((c, x) => {
                if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }
            }));
            result[name][frame] = canvas;
        }
    }
    return result;
}
