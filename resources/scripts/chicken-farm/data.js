/*
 * David's Chicken Farm — every balance number, area and text in one place, so the
 * game can be tuned without touching logic. Money is in Colombian pesos (COP).
 */

/** Fixed simulation step. */
export const TICK_MS = 50;
export const SAVE_KEY = 'egg-finca-save-v1';
export const AUTOSAVE_MS = 10_000;

/**
 * David's everyday lines (a sale, a golden egg, a fox shooed): each is said
 * the first `always` times, then only now and then, with chance `odds` and
 * at most once every `quiet` real seconds, and never within `gap` real
 * seconds of any other line of David's (main.js `routine`; the counts live
 * in state.said, so a reload or a new farm doesn't start them over). Getting
 * paid is said the first `paid` times and then never: the coin and the
 * floating pesos say it. Lines with news in them (a fine, a raid, a loss)
 * aren't routine.
 */
export const ROUTINE = { always: 2, odds: 0.25, quiet: 180, gap: 60, paid: 2 };

/**
 * Offline progress: time away (closed tab or a tab in the background) is
 * caught up when you come back, up to `maxHours`. An absence longer than
 * `reportAfter` seconds is David's vacation: without him the helpers pick up
 * only `work` × the eggs they would, and he spends what the farm made beyond
 * its costs on the trip (all but `keep` of it), so a vacation about breaks
 * even. `rebuy` × the price of the hens lost while away (the zorro, the
 * gripe) stays in the cash first, as long as the surplus covers it, so some
 * of the damage can be made good. Idle keeps the
 * farm afloat, it doesn't make it rich. A farm whose
 * costs (feed, fines, la vacuna) beat its sales still loses pesos. He tells
 * you about it when he's back. Shorter absences run as live.
 */
export const OFFLINE = {
    maxHours: 2,
    reportAfter: 600,
    work: 0.7,
    keep: 0, // share of a vacation's surplus left in the cash
    rebuy: 0.5, // share of the lost hens' price kept before the trip
    trips: [
        'Melgar, the whole family in one car',
        'Cartagena, and all I got was a sunburn',
        'San Andrés, all inclusive (the aguardiente wasn\'t)',
        'the Eje Cafetero, talking about eggs',
        'Santa Marta, on a boat that sold me a necklace',
        'Cali, where I learned I can\'t dance salsa',
    ],
};

/**
 * A fresh farm: one hen in a box nest with a free seat, a little feed, and
 * exactly the price of a second hen — so the first thing to do is buy one.
 */
export const START = { pesos: 2_500, eggs: 0, feed: 40, hens: 1 };

export const EGG = {
    price: 600, // pesos the neighbour pays per egg (better buyers come later)
    goldChance: 0.01,
    goldValue: 25, // a golden egg counts as this many eggs
    groundCap: 40, // hens stop laying when the yard is this full
    spoilAfter: 60, // game seconds an egg survives on the ground in the sun
    spoilWarn: 10, // it blinks for this long before it goes bad
};

/**
 * Game speeds the ⏩ button cycles through. Everything runs faster, including
 * eggs going bad on the ground, so at ×4 there's a quarter of the time to pick them up.
 */
export const SPEEDS = [1, 2, 4];

export const HEN = {
    layEvery: 10, // seconds out foraging between eggs, at laying ×1 (each hen gets ±40%, so they don't move in step)
    eatEvery: 26, // seconds per ración, per hen — laying or not
    forageRate: 0.25, // laying speed with no feed (scratching for bugs)
    sitSeconds: 1.2, // time spent sitting before the egg pops out
    nestTrip: 4.3, // average seconds walking back to the nest from foraging (measured), on top of layEvery and sitSeconds
    walkSpeed: 12, // px per second
    roam: 90, // how far (px) from her coop a hen forages; spread out, she's harder to guard
    pause: [1.5, 4], // seconds pecking at each spot before she walks on
    oldAfter: 900, // game seconds a hen lays at full speed; then she's old
    oldRate: 0.3, // an old hen's laying clock (with the walk and the sit, about 40% of the eggs); she eats as much as ever
    dieAfter: 1_350, // game seconds of age from which a hen can die of old age (never the last hen)
    dieMean: 300, // then she lives this long more on average (a dt / dieMean chance per step), so a batch dies over minutes
    dieWarn: 120, // David's one-time tip comes this long before the oldest hen reaches dieAfter
};

/**
 * Old hens leave the flock in bulk (David always keeps at least one hen).
 * Retired to the pasture, each adds `bonus` to the whole flock's laying, up to
 * `maxBonus`. In the sancocho, each pays `sancocho` × what she cost at her
 * place in the flock, so it's always less than buying her back.
 */
export const OLD_HENS = {
    name: 'Gallinas viejas',
    desc: 'After 15 minutes a hen lays less than half as much, and still eats and keeps her seat. After 22 she can drop dead any minute, worth nothing. Retire her to the pasture (every retired hen: +0,5% laying for the flock, up to +15%) or make sancocho, the chicken soup (a few pesos per hen).',
    bonus: 0.005,
    maxBonus: 0.15,
    sancocho: 0.35,
};

/**
 * La incubadora renews the flock: it hatches basket eggs into pollitos that
 * grow into young hens, and each one takes the seat of the oldest hen, who
 * retires to the pasture (and counts towards its bonus), or the seat of an
 * old hen la planta took on its own (PLANTA `auto`). It only hatches while
 * there are such seats, so it never grows the flock, and the old hens bring
 * in no pesos without la planta (no sancocho loop). One batch at a time: up to
 * `cap` eggs for `hatch` game seconds, each egg hatching with chance
 * `chance`; the chicks grow for `grow` game seconds. It runs only while the
 * farm is played, like ageing. Levels are bought in order.
 */
export const INCUBATOR = {
    hatch: 60,
    grow: 120,
    chance: 0.8,
    levels: [
        { name: 'Incubadora casera', desc: 'A styrofoam box with a light bulb. Hatches 4 basket eggs at a time; the pollitos grow up and take the old hens\' seats, and the old hens retire to the pasture. Only works while there are old hens.', cap: 4, cost: 25_000 },
        { name: 'Incubadora de gabinete', desc: 'A proper cabinet with a thermostat and a little fan. 12 eggs at a time.', cap: 12, cost: 250_000 },
        { name: 'Planta incubadora', desc: 'A whole hatchery behind the house. 40 eggs at a time, and the peeping never stops.', cap: 40, cost: 2_000_000 },
    ],
};

/**
 * La Planta de Beneficio on El Potrero (planta.js). In Colombia a slaughterhouse
 * is a planta de beneficio, and to beneficiar a hen is to kill her. Hens go in
 * from the front of the flock (the oldest first): the old ones on their own
 * once `auto` is on (la incubadora then refills their seats), or any number at
 * once. They wait in the corral, and one is processed every `every` game
 * seconds into a piece of product, while the planta's storage has room
 * (`store`). A piece sells for `price`, but a hen of the flock is never worth
 * more than `share` × what she cost at her place in it (like the sancocho), so
 * killing layers to buy them back never pays. From `dead` on, bodies go in too
 * (old age, the fox's kills, shot zorros and chuchas). From level
 * `engorde.from`, broilers (`engorde`) can be bought for la planta, `batch` at
 * a time at `cost` each, straight into the corral: buying birds to kill them
 * pays where a piece is worth more than a broiler. The meat buyers (CHANNELS
 * with `meat`) take the pieces. Levels are bought in order; `x`/`y` are the
 * building's feet and `corral` the pen the waiting hens stand in (world px).
 */
export const PLANTA = {
    name: 'La Planta de Beneficio',
    needsArea: 'potrero',
    x: 638,
    y: 100,
    corral: { x: [500, 572], y: [108, 134] },
    share: 0.9,
    levels: [
        {
            name: 'Tronco y machete',
            desc: 'David\'s machete and a eucalyptus stump under a blue tarp. In Colombia a slaughterhouse is a planta de beneficio, and to beneficiar a hen is to kill her. She benefits. Somehow. One hen every 15 s, $15.000 a pollo pelado.',
            cost: 2_000_000,
            every: 15,
            price: 15_000,
            store: 40,
            product: ['pollo pelado', 'pollos pelados'],
        },
        {
            name: 'Desplumadora',
            desc: 'A spinning steel drum with rubber fingers. In goes a hen, out comes a pollo, and feathers over the whole potrero. One every 6 s, $24.000 a pollo.',
            cost: 5_000_000,
            every: 6,
            price: 24_000,
            store: 100,
            product: ['pollo', 'pollos'],
        },
        {
            name: 'Línea y cuarto frío',
            desc: 'A real line: shackles on a chain, a scalding tank, a knife that never gets tired, and a cold room for 600 trays. One hen every 3 s, $38.000 a bandeja. The frigorífico buys from a line.',
            cost: 12_000_000,
            every: 3,
            price: 38_000,
            store: 600,
            product: ['bandeja', 'bandejas'],
        },
        {
            name: 'Salchichón de la Casa',
            desc: 'Everything goes in: hens dead of old age, what the fox left, shot zorros and chuchas. Nobody asks what\'s in salchichón. $52.000 a salchichón.',
            cost: 20_000_000,
            every: 3,
            price: 52_000,
            store: 600,
            dead: true,
            product: ['salchichón', 'salchichones'],
        },
        {
            name: 'Nuggets Pollito Feliz',
            desc: 'Breaded nuggets in a box with a smiling chicken on it. $80.000 a box: more than a broiler costs. Buying birds to kill them pays now. One every 2 s.',
            cost: 35_000_000,
            every: 2,
            price: 80_000,
            store: 1_000,
            dead: true,
            product: ['caja de nuggets', 'cajas de nuggets'],
        },
    ],
    engorde: {
        name: 'Pollos de engorde',
        desc: 'Broilers from the hatchery in town, bred for meat: at six weeks they can barely walk. A truck drops 20 straight into the corral. They never lay.',
        from: 4,
        batch: 20,
        cost: 50_000,
    },
    // Down. From the desplumadora up every bird la planta does leaves a handful of feathers (a pluma), up to `plumasMax` in the shed.
    almohadas: {
        name: 'Almohadas Sueño Divino',
        desc: 'La abuela\'s sewing machine on the porch, and a label she drew herself: "Plumas de ganso (de gallina)". She sews a pillow from 5 handfuls of feathers and sells it on her WhatsApp group, one every 6 s at most, $40.000 each. Nobody in the group has met a goose.',
        from: 1,
        cost: 5_000_000,
        per: 5,
        every: 6,
        price: 40_000,
    },
    plumasMax: 500,
    // Live plucking (a toggle, from the almohadas): every hen in the yard gives a handful every `every` s, and lays `lay`× while she's naked.
    desplume: {
        name: 'Desplume en vivo',
        desc: 'Why wait for la planta? David plucks the hens in the yard. Alive. They grow it back, he plucks it again. A handful from every hen every 2 minutes for la abuela, but naked hens shiver and lay about a third less.',
        every: 120,
        lay: 0.6,
    },
    ruanas: {
        name: 'Ruanitas de la abuela',
        desc: 'La abuela knits a tiny wool ruana for every naked hen, in red and mustard stripes. Warm hens lay like before. She hasn\'t spoken to David since.',
        cost: 15_000_000,
    },
    // Against el inspector de sanidad (INSPECTOR), from the first level: a fake.
    // On the wall, his chance of failing la planta is multiplied by `fail`,
    // but failed, the fine (and the mordida) is `caught[n]` times as high,
    // n being the visits in a row he has seen it up before (the last one from
    // there on). A visit with it in the drawer and he forgets.
    carne: {
        name: 'Carné de manipulación de alimentos',
        desc: 'A food handling certificate, with David\'s photo and four stamps. All fake: his cousin made it at the papelería. On the wall, the inspector fails la planta half as often. But if he does fail it, he has seen the stamps too, and the fine goes up. More every visit it hangs there. A visit in the drawer and he forgets.',
        cost: 600_000,
        fail: 0.5,
        caught: [1.25, 1.5, 2, 2.5],
    },
    // Against the meat thieves (LADRON), from the line up.
    candado: {
        name: 'Candado',
        desc: 'A padlock the size of a fist on the cold room\'s door, and a chain through the handles. Stops 3 of 4 meat thieves at the door. The fourth brought bolt cutters.',
        cost: 3_000_000,
        stop: 0.75,
    },
    // Against el apagón (APAGON), from the line up. In Colombia a generator is a planta eléctrica: la planta gets a planta.
    generador: {
        name: 'Planta eléctrica',
        desc: 'A diesel generator on a trailer behind the cold room. In Colombia a generator is a planta eléctrica: now la planta has a planta. It starts itself when the power goes, and keeps the line, the cold rooms and la incubadora running. It drinks diesel.',
        cost: 8_000_000,
    },
    autoName: 'Viejas a la planta',
    autoDesc: 'Old hens walk to la planta on their own as soon as they get old, and la incubadora fills their seats with pollitos.',
    sendName: 'Beneficiar',
    sendDesc: 'Send hens from the front of the flock, the oldest first. David always keeps one.',
    send: [1, 10, 50], // the panel's buttons: hens per tap
};

/*
 * La planta's threats (potrero.js). Each comes on its own timer in game
 * seconds: `first` once la planta has reached level `from`, then every
 * `every`. Prices are in minutes of what la planta makes at full speed at its
 * level (plantaMinute), at least `min`.
 */

/**
 * El inspector de sanidad walks up the road to la planta and fails it with
 * chance `fail[level]` (the stump under a tarp almost always, the salchichón
 * often: he finds a tail), times PLANTA.carne.fail with David's fake
 * carné on the wall (and then a failure costs more: PLANTA.carne.caught).
 * Passed, he leaves. Failed, David answers at the
 * road: the fine (`fine` minutes), a mordida (`bribe` × the fine; with chance
 * `comeback` his jefe comes `back` game seconds later for `boss` × the fine
 * and takes no mordida), or neither: la planta is sealed for `sealed` game
 * seconds (it works no hens, and the meat buyers leave with nothing). He
 * waits `wait` real seconds; silence is a no. He stands at `x` on the road.
 * Away, the family pays the fine (once per absence).
 */
export const INSPECTOR = {
    from: 0,
    first: [240, 420],
    every: [720, 1080],
    fail: [0.9, 0.7, 0.45, 0.6, 0.4],
    fine: 1.5,
    min: 100_000,
    bribe: 0.5,
    comeback: 0.3,
    back: [180, 300],
    boss: 2,
    sealed: 300,
    wait: 20,
    x: 596,
    speed: 30,
};

/**
 * Activistas veganos, from the desplumadora up: `count` of them walk in along
 * the road from the right and protest in front of the corral (the first at
 * `x`, the others `gap` px behind) for `protest` real seconds, and no meat
 * buyer stops while they're there. Tap them: David brings out tinto and
 * empanadas (`empanadas` minutes of la planta, at least `min`) and they leave.
 * Left alone, they open the corral at the end and every hen in it runs off
 * into the monte (`run` px a second). Shot (la escopeta, or a stray of Don
 * Efraín's), the video goes viral: every meat buyer drops la planta (bought
 * again in the shop), and the police captain comes. Away, they free the
 * corral, once per absence.
 */
export const VEGANOS = {
    from: 1,
    first: [300, 480],
    every: [720, 1080],
    count: 3,
    protest: 30,
    empanadas: 0.25,
    min: 20_000,
    x: 512,
    gap: 14,
    speed: 26,
    run: 40,
};

/**
 * Ladrones de carne, from the line up (there's a cold room worth robbing): a
 * man in a hoodie lurks behind the back fence at `x` for `warn` real
 * seconds, jumps it, runs (`speed` px a second) to the cold room's door and
 * fills a sack for `load` game seconds: `share` of what's in storage, at
 * most `max` pieces. Then he runs back over the fence (`flee`). A tap chases
 * him off (he drops the sack). La planta's Candado (PLANTA.candado) stops
 * him at the door with chance `stop`. Shot, he lies there, the sack goes
 * back, and the police come. Away, he takes his sack once per absence.
 */
export const LADRON = {
    from: 2,
    first: [300, 600],
    every: [720, 1080],
    warn: 6,
    load: 2.5,
    share: 0.25,
    max: 150,
    x: 700,
    speed: 36,
    flee: 44,
};

/**
 * El apagón, from the line up (it draws real power): the power goes out for
 * `lasts` game seconds. La planta works no hens, la incubadora's eggs stop
 * hatching, the egg Cuarto frío's eggs age `eggAge`× as fast, and after
 * `grace` seconds la planta's cold room loses `spoil` of its storage a
 * minute. La planta's Planta eléctrica (PLANTA.generador) keeps it all
 * running, for `diesel` minutes of la planta (at least `min`) an outage.
 * Away, it comes once per absence.
 */
export const APAGON = {
    from: 2,
    first: [420, 720],
    every: [900, 1500],
    lasts: [60, 150],
    grace: 20,
    spoil: 0.15,
    eggAge: 5,
    diesel: 0.5,
    min: 100_000,
};

/**
 * La Gallera on El Monte (gallera.js): a cockfighting pit. Gallos finos live
 * in cages beside it (`cages` of them per level, bought at the level's
 * `gallo.cost`, with a fuerza between `gallo.fuerza`); the first comes with
 * the gallera. A rival gallero turns up with his gallo `first`, then `every`
 * game seconds after the last one left, and waits `stays` game seconds. The
 * fight is casada (matched): his gallo's fuerza is yours ± `match`. Pick a
 * bet from the level's `bets`: your gallo wins with chance
 * fuerza × espuelas / (that + his fuerza), and a win pays the bet back plus
 * the bet less the house's `cut`. The winner gets `grow` fuerza (up to
 * `maxFuerza`) and rests `rest` game seconds; the loser dies, and goes to la
 * planta (one piece at its price) if it's built. The fight lasts `fight` game
 * seconds in the pit. Live only: no rivals come while David is away.
 * Espuelas (spurs, tied on every gallo) multiply the fuerza in the fight:
 * the crowd bets on the fuerza it sees. `x`/`y` are the gallera's feet (the
 * pit's front wall), `cages` the bottom-left cage, `rival` where the gallero
 * stands (world px). A campeón can guard the yard (`guard`): a pet in the
 * yard, like Firulais (threats.js), that stops zorros and chuchas.
 * Every rival walks up the hill from `poison.from`, past the cages, to the
 * pit (`walk` px a second); no bet until he's there. A tramposo (chance
 * `chance`) stops at the cages and pours for `pour` real seconds. A tap
 * catches him (there, or walking on to the pit): he leaves cursing. At the
 * pit, the gallo who'd fight is poisoned: in the fight his fuerza counts
 * `weak`×, though the panel shows the odds without it.
 * Brayan, el cuidandero (`cuidador`, in the gallera's panel), catches him
 * at the cages with chance `stop`. Shot (la escopeta), he lies there and
 * the police come.
 */
export const GALLERA = {
    name: 'La Gallera',
    needsArea: 'monte',
    x: 856,
    y: 106,
    cageAt: { x: 748, y: 108, cols: 5, w: 12, h: 11 },
    rival: { x: 908, y: 112 },
    first: [20, 40],
    every: [60, 120],
    stays: 150,
    match: 2,
    cut: 0.1,
    grow: 1,
    maxFuerza: 15,
    rest: 240,
    fight: 6,
    // A campeón (`wins` wins or more) can patrol the yard instead of fighting: he runs at zorros and chuchas, and stops `stop` of them (`navajas` with the navajas tied on).
    poison: { chance: 0.3, from: 724, walk: 26, pour: 6, weak: 0.35 },
    cuidador: { name: 'Brayan, el cuidandero', desc: 'Brayan, fourteen, sleeps on a sack by the cages for a plate of food a day and a gallo of his own one day. He catches 3 of 4 galleros who come to the cages with a little bottle. The fourth gave him a gaseosa.', cost: 6_000_000, stop: 0.75, x: 734 },
    guard: { name: 'Gallo de patio', desc: 'A campeón, a gallo with 5 wins or more, patrols the yard instead of fighting. Zorros and chuchas meet a gallo fino: he stops 5 of 10 (7 of 10 with navajas), on top of the fences and the pets. He doesn\'t fight while he guards.', wins: 5, stop: 0.5, navajas: 0.7, threats: ['fox', 'chucha'] },
    levels: [
        {
            name: 'Gallera de patio',
            desc: 'A ring of planks in the scrub, sand inside, and a crate to stand on. Gallos finos fight in the pit while the men bet with wads of cash. The losers go to la planta. Comes with one gallo. 3 cages.',
            cost: 12_000_000,
            cages: 3,
            bets: [1_000_000, 3_000_000, 8_000_000],
            gallo: { cost: 400_000, fuerza: [3, 6] },
        },
        {
            name: 'Gallera con gradería',
            desc: 'Wooden bleachers around the pit and a zinc roof on poles. The real galleros come now, with real money. Bets up to $25 millones. 6 cages.',
            cost: 36_000_000,
            cages: 6,
            bets: [3_000_000, 10_000_000, 25_000_000],
            gallo: { cost: 1_200_000, fuerza: [5, 8] },
        },
        {
            name: 'Coliseo Gallístico El Espolón',
            desc: 'A round coliseo with a red roof, floodlights and a sound system. On Saturdays the whole pueblo comes, and the alcalde sits in the front row. Bets up to $60 millones. 10 cages.',
            cost: 90_000_000,
            cages: 10,
            bets: [8_000_000, 25_000_000, 60_000_000],
            gallo: { cost: 3_000_000, fuerza: [7, 11] },
        },
    ],
    espuelas: [
        { id: 'carey', name: 'Espuelas de carey', desc: 'Spurs of turtle shell, filed sharp and tied over the gallos\' own. The crowd bets on the fuerza it sees; the carey hits harder. ×1,4 fuerza in the pit.', cost: 12_000_000, edge: 1.4 },
        { id: 'navajas', name: 'Navajas', desc: 'Steel blades, two centimetres, taped to the legs. The fights are short now. ×1,8 fuerza in the pit. The vet won\'t come up the hill any more.', cost: 40_000_000, edge: 1.8, needs: 1 },
    ],
    // The gallos' names: David's, then the rivals'.
    names: ['Pichirilo', 'El Cañonazo', 'Tormenta', 'El Bacán', 'Relámpago', 'Pecho e\' Plata', 'El Tigrillo', 'Carepiña', 'Sancocho', 'El Mocho', 'Bombillo', 'Machete', 'El Ñato', 'Platanito', 'Diomedes'],
    rivals: ['El Huracán', 'Satanás', 'El Coronel', 'Chicharrón', 'El Diablito', 'La Fiera', 'El Patrón', 'Malacara', 'El Zarco', 'Pólvora'],
    galleros: ['Don Toño', 'El Mono Restrepo', 'Don Chucho', 'El Paisa', 'Don Abelardo', 'La Mona', 'El Costeño', 'Don Rubiel'],
};

/**
 * Los sicarios en moto (sicarios.js): somebody at la gallera didn't take a
 * loss well. From David's first win in the pit, `first` and then every
 * `every` game seconds, a motorbike with two men rides in along the road
 * from the right (`speed` px a second). Over the yard (x in `zone`) it slows
 * to `slow` and the parrillero shoots hens in the open, one every `gap`
 * game seconds, `kills` of the flock's share (between `min` and `max`);
 * with chance `people` a round goes at a nephew or the neighbour near the
 * moto instead (his mother comes for a colecta, not a demand; the
 * neighbour runs and stays away; no police);
 * then they speed off left (`flee`). Shot at by Don Efraín, the parrillero
 * shoots back at the tower instead, `back` rounds. A hit (Don Efraín, one
 * rider a hit, the parrillero first) kills him: the parrillero dead, the
 * driver flees; the driver dead, the moto crashes (`wreck` game seconds on
 * the road). La escopeta blows the moto up (a fireball like the chiva's), both dead. In a dead
 * parrillero's jacket: `loot` minutes of income (at least `lootMin`). No
 * police: "un ajuste de cuentas". Countered by the policías acostados and
 * the Ley del parrillero (DEFENCES). Away, they come once per absence.
 */
export const SICARIOS = {
    first: [300, 600],
    every: [900, 1500],
    speed: 70,
    slow: 30,
    flee: 120,
    zone: [12, 250],
    gap: 0.3,
    kills: { share: 0.08, min: 4, max: 28 },
    people: 0.15, // a round goes at a person in reach instead (a nephew in the yard, the neighbour on the road)
    back: 2,
    wreck: 60,
    loot: 1,
    lootMin: 500_000,
    bumps: [70, 196], // where the policías acostados lie across the road
};

/**
 * La oficina (oficina.js): whoever employs the vacuna men. Late in the game
 * (once la gallera is built) it counts the vacuna men who die on the farm;
 * every `every` dead, a kid on a bicycle (el mensajero) rides up the road at
 * `speed` px a second, drops a letter at the gate (`gateX`) and rides off.
 * Shot, he's one more dead, and the letter is still in his backpack.
 * The letters, by state.oficina.level:
 *   0 – a polite letter: an indemnización, `letters[0]` (`share` of the cash,
 *       at least `min`). Paid, it's settled; ignored, the next is level 1.
 *   1 – a sufragio, a funeral card with David's name on it, and a bigger
 *       sum (`letters[1]`). Paid, back to level 0; ignored, the vacuna comes
 *       `often` × as often and asks `asks` × as much until the next letter.
 *   2 – an invitation: el patrón wants to do business. Accepted, the vacuna
 *       never comes again and the oficina's camioneta buys eggs (the 'lavado'
 *       channel), followed now and then by the Fiscalía: with chance
 *       `raid.chance` a pickup brings a raid that seizes `raid.share` of the
 *       cash (at least `raid.min`). Refused (or the camioneta blown up), two
 *       men take David to el patrón's finca for la ruleta rusa: one bullet in
 *       `chambers`. The bullet ends the game for good (the save is wiped).
 *       Otherwise fate has spoken: everything with la oficina starts over,
 *       and el patrón keeps something (`stings`, by weight; `cash`: that
 *       share of the cash).
 */
export const OFICINA = {
    every: 3,
    speed: 40,
    gateX: 84,
    letters: [{ share: 0.2, min: 10_000_000 }, { share: 0.35, min: 25_000_000 }],
    often: 0.5,
    asks: 2,
    raid: { chance: 0.12, share: 0.1, min: 5_000_000 },
    chambers: 6,
    stings: { cash: 3, channel: 2, nothing: 1 },
    cash: 0.3,
};

/**
 * Los Muchachos (muchachos.js): a private security crew that turns up
 * uninvited `after` game seconds after the Coliseo is built. Their white
 * camioneta parks on the road at `parkX`, two of them by it, and their jefe
 * offers protection. Accepted, they stop every threat (the fox and the
 * chucha shot at the fence, la vacuna, los sicarios, la planta's thieves and
 * vegans: nobody comes), and every `every` game seconds they take their own
 * vacuna, a cut of what the farm earned since the last: `cut.first`, then
 * `cut.step` more each time, up to `cut.max`. They can't be fired.
 * Refused: la toma, a raid at night, `toma.after` game seconds later (×
 * `toma.sooner` for every raid before): the farm stands still while they
 * shoot `toma.hens` of the flock (`first`, `step` more each raid, up to
 * `max`; never the last hen), set the best coop on fire (a level down),
 * and let the zorro in on their way out. No defence stops them. Then the
 * offer again.
 * Either way el patrón hears of it: once their cut reaches `cut.max`, or
 * after `patron.tomas` raids, his last letter asks for the finca (see
 * bendiciones.js for the sale; a no means la ruleta rusa, and the sale
 * goes through all the same if David lives).
 */
export const MUCHACHOS = {
    after: [90, 150],
    every: 120,
    cut: { first: 0.05, step: 0.05, max: 0.4 },
    toma: { after: [60, 90], sooner: 0.7, hens: { first: 0.12, step: 0.06, max: 0.4 } },
    patron: { tomas: 2 },
    parkX: 6,
};

/**
 * Las Bendiciones de la Abuela: what David keeps when he sells the finca
 * (bendiciones.js). Every blessing pays `each` more for everything the farm
 * sells (eggs, meat, pillows, sancocho), on every farm after. They come from
 * the pesos earned on all his farms together: √(earned / `per`) blessings in
 * all, so each farm adds fewer than the one before; and the darker the farm,
 * the more he begs for at confession: one more for every `sins` people dead
 * on it (his shots, la escopeta's fireballs, los sicarios).
 */
export const BENDICIONES = {
    each: 0.1,
    per: 5_000_000,
    sins: 3,
};

/**
 * The darkness shows (darkness.js): a farm goes from 0 (bright) to 4, one
 * step per act: la planta, la gallera, la oficina's notice (a letter, the
 * sicarios or the Coliseo), Los Muchachos. People dead on the farm push it up
 * to one step ahead of the story: 1 at `sins[0]` dead, 2 at `sins[1]`, and so on.
 * What a step looks and sounds like is in sprites.js (David's face), the
 * stylesheet (the colour) and audio.js (the radio).
 */
export const DARKNESS = {
    max: 4,
    sins: [3, 8, 15, 25],
};

/**
 * Boosts: now and then, while the farm is played, one turns up in the yard
 * for `lies` real seconds; tap it to use it. The first comes `first` game
 * seconds into the game (from `minHens` hens), then one every `every` game
 * seconds. Each runs for `lasts` game seconds; different boosts run side by
 * side, and picking up one that's running starts its clock again. They stand
 * still while you're away: only being there pays.
 * - tinto: helpers walk and pick up `work`× faster, and a tap scoops up the
 *   eggs within `scoop` px.
 * - vallenato: hens lay `lay`× faster.
 * - aguardiente: every buyer pays `price`× per egg, but David is drunk:
 *   `breaks` of the eggs he hands over break on the way (taken, not paid).
 */
export const BOOSTS = {
    first: 150,
    minHens: 4,
    every: [120, 240],
    lies: 20,
    kinds: [
        { id: 'tinto', name: 'Tinto', icon: '☕', lasts: 60, work: 2, scoop: 14 },
        { id: 'vallenato', name: 'Vallenato', icon: '🪗', lasts: 60, lay: 2 },
        { id: 'aguardiente', name: 'Aguardiente', icon: '🍶', lasts: 60, price: 1.5, breaks: 0.15 },
    ],
};

/**
 * La ruleta: a prize wheel, open from the first threat on (when the flock
 * first reaches THREATS.minHens). A free spin every `every` real seconds
 * (time away counts), up to `bank` saved; more cost `costMinutes` of income,
 * doubling (`costGrowth`) with each one bought until the next free one. Income here is the flock's laying at the neighbour's
 * price, at least `minIncome` pesos a minute. A slice's `weight` is its share
 * of the wheel (they add up to 100): mostly good, now and then bad.
 * - premio, plata: `minutes` of income in pesos.
 * - gallinas: `share` of the flock as young hens (`min` to `max`).
 * - boost: a random boost (BOOSTS) starts.
 * - otra: another free spin.
 * - oro: `eggs` golden eggs drop in the yard.
 * - dian: a tax audit takes `share` of the cash.
 * - vacuna: la vacuna comes now (if the cash is too small for him, el zorro does).
 * - gripe: `share` of the flock dies; a flock under `minHens` is spared.
 */
export const RULETA = {
    every: 15 * 60,
    bank: 3,
    costMinutes: 3,
    costGrowth: 2,
    minIncome: 2_000,
    slices: [
        { id: 'premio', name: 'Jackpot', icon: '💰', weight: 10, minutes: 10, color: '#F3C33C' },
        { id: 'gallinas', name: 'Hens', icon: '🐔', weight: 15, share: 0.1, min: 2, max: 30, color: '#7CC6E6' },
        { id: 'dian', name: 'Tax audit', icon: '🧾', weight: 12, share: 0.2, bad: true, color: '#C8323A' },
        { id: 'plata', name: 'Some cash', icon: '💵', weight: 18, minutes: 3, color: '#5A9E4E' },
        { id: 'oro', name: 'Golden eggs', icon: '🥚', weight: 10, eggs: 3, color: '#F3ECDD' },
        { id: 'vacuna', name: 'La vacuna', icon: '🕶️', weight: 8, bad: true, color: '#8A5A2B' },
        { id: 'boost', name: 'A boost', icon: '🎁', weight: 14, color: '#2F6FAE' },
        { id: 'otra', name: 'Spin again', icon: '🔄', weight: 8, color: '#EFE2C0' },
        { id: 'gripe', name: 'Bird flu', icon: '☠️', weight: 5, share: 0.5, minHens: 10, bad: true, color: '#2A1A12' },
    ],
};

/** Shop items. Scaling items cost `base × growth^bought` (hens: a gentler polynomial), rounded up to 100 pesos. */
export const SHOP = {
    hen: {
        name: 'Gallina criolla',
        desc: 'A tough little country hen. Lays eggs, judges you. Only lays with a seat in a coop; without one she just eats and wanders.',
        // Polynomial, not exponential: a farm can hold hundreds of hens, and each
        // one lays the same, so the price only grows about as fast as the flock.
        base: 2_500,
        step: 10, // cost = base × (1 + bought / step)^power
        power: 1.5,
    },
    coop: {
        name: 'Nido de cajón',
        desc: 'A new coop, starting as a wooden box with straw: two seats. Hens only lay in a coop. You pick the spot. Tap a coop on the farm to upgrade or sell it.',
        base: 3_000,
        growth: 1.22,
    },
    // One tap buys whole sacks: enough for `minutes` of the flock eating (at least one sack).
    feed: {
        name: 'Bultos de concentrado',
        desc: 'Feed sacks, 50 raciones each: as many as the flock eats in 3 minutes (or as many as you can pay for). Every hen eats one ración every 26 s, laying or not. No feed: hens scratch for bugs and lay at a quarter of the speed.',
        cost: 5_000, // per sack
        amount: 50, // raciones per sack
        minutes: 3,
    },
};

/**
 * A standing order at the agropecuaria (the feed store), bought once and
 * pausable. When less than `below` seconds of feed are left, a delivery of
 * the same size as the feed button's arrives, with a `fee` on top.
 */
export const FEED_ORDER = {
    name: 'Pedido de la agropecuaria',
    desc: 'The feed store sends sacks on a motorbike whenever the feed runs low. 10% extra for the delivery boy. Pausable.',
    cost: 30_000,
    below: 60,
    fee: 0.1,
};

/**
 * The neighbour: the only buyer for now. She walks up the road to the gate
 * now and then, wants a handful of eggs and waits a while. Selling is only
 * possible while she's there, so the sell button can't be spammed.
 * Word gets around: on top of `want` she also buys `spread` × what the
 * flock lays between two visits, so she keeps up as the farm grows.
 */
export const NEIGHBOUR = {
    names: ['Doña Marta', 'Don Jairo', 'La profe Gloria', 'Doña Rubiela', 'Don Eliécer'],
    firstVisit: 6, // seconds until the very first visit
    every: [20, 40], // seconds between visits
    stay: 30, // seconds she waits at the gate
    want: [6, 12],
    spread: 2,
    maxWant: 30, // one cartón: a household only eats so many eggs; more needs a store
    walkSpeed: 20, // px per second
    gateX: 66, // where she stands on the road, next to the house
};

/**
 * Sales channels: batch buyers bought once in the shop. Each comes by every
 * `every` seconds, takes up to `take` eggs from the basket and pays `price`
 * per egg. They can be paused, so they don't fight over the eggs.
 * - tienda: pays on fiado, `after` seconds later; with chance `never` it doesn't pay at all.
 * - chiva: drives past on the road and stops at the gate to load.
 * - super: wants exactly `take` eggs; every missing egg costs `penalty` pesos.
 * - liquido: `surplus` buyer: it only takes what the other active channels'
 *   next pickups leave in the basket, at the lowest price. `needsChannel`: bought first.
 * - carniceria, frigorifico: `meat` buyers. They take la planta's product
 *   (PLANTA), not eggs, and pay what it's worth. `needsPlanta`: that planta level first.
 * `visit` (all but the chiva, which drives itself): how the pickup shows on the
 * road. It drives in from the left at `speed` px/s to arrive `stay` seconds
 * before the pickup, waits at `stopX`, and drives back off to the left.
 */
export const CHANNELS = [
    {
        id: 'tienda',
        name: 'Tienda de la esquina',
        short: '🏪 Tienda', // in the pickup countdowns
        desc: 'Don Chepe\'s corner shop takes 20 eggs every minute and pays more. On fiado: he pays later. Usually.',
        cost: 20_000,
        every: 60,
        take: 20,
        price: 750,
        after: [60, 120],
        never: 0.1,
        visit: { stopX: 24, speed: 16, stay: 4 }, // Don Chepe's tricycle, in front of the house
    },
    {
        id: 'chiva',
        name: 'Chiva a la plaza',
        short: '🚌 Chiva',
        desc: 'The painted bus to the town market stops at the gate every 2 minutes and takes up to 200 eggs. Pays cash.',
        cost: 90_000,
        every: 120,
        take: 200,
        price: 900,
        needsArea: 'gallinero',
        speed: 40, // px per second
        stopX: 110, // where it stops on the road (centre)
        stopFor: 4, // seconds loading at the gate
    },
    {
        id: 'super',
        name: 'Contrato con el supermercado',
        short: '🚚 Súper',
        desc: 'A truck every 3 minutes for exactly 300 eggs, at the best price. Short on eggs? They fine you 800 pesos for every missing one.',
        cost: 600_000,
        every: 180,
        take: 300,
        price: 1_300,
        penalty: 800,
        needsBasket: 2,
        visit: { stopX: 162, speed: 45, stay: 5 },
    },
    {
        id: 'liquido',
        name: 'Planta de huevo líquido',
        short: '🛢️ Planta',
        desc: 'A tanker truck from the industrial park. They crack, pasteurize and sell your eggs by the litre: up to 1.000 every 3 minutes. Pays the least of anyone, and only takes what your other buyers leave.',
        cost: 1_500_000,
        every: 180,
        take: 1_000,
        price: 500,
        surplus: true,
        needsChannel: 'super',
        needsBasket: 3,
        visit: { stopX: 214, speed: 35, stay: 6 },
    },
    // Meat buyers (la planta's product, not eggs): they stop on the road in front of El Potrero.
    {
        id: 'carniceria',
        name: 'Carnicería del pueblo',
        short: '🔪 Carnicería',
        desc: 'Don Aurelio\'s butcher shop in town sends his motocarro for 20 pieces every 2 minutes. Pays what the meat is worth, in cash, and asks nothing.',
        cost: 1_500_000,
        every: 120,
        take: 20,
        meat: true,
        needsPlanta: 0,
        visit: { stopX: 548, speed: 26, stay: 5 },
    },
    {
        id: 'frigorifico',
        name: 'Frigorífico',
        short: '🧊 Frigorífico',
        desc: 'A refrigerated truck from the city: up to 200 pieces every 3 minutes, for supermarkets, school lunches and a fast-food chain that shall not be named. Only buys from a line with a cold room.',
        cost: 10_000_000,
        every: 180,
        take: 200,
        meat: true,
        needsPlanta: 2,
        visit: { stopX: 676, speed: 40, stay: 6 },
    },
    // La oficina's camioneta (oficina.js): never for sale, it comes with the deal David makes with el patrón.
    {
        id: 'lavado',
        name: 'La oficina',
        short: '💼 Oficina',
        desc: 'A black camioneta with tinted windows. El patrón buys eggs at ten times what they\'re worth, and the books say the farm sells a lot of very expensive eggs. Sometimes the Fiscalía follows the camioneta.',
        cost: 0,
        every: 120,
        take: 300,
        price: 10_000,
        oficina: true,
        visit: { stopX: 140, speed: 50, stay: 5 },
    },
];

/** Basket levels: how many collected eggs can wait to be sold. Bought in order. */
/**
 * Where collected eggs wait to be sold. `cap`: how many fit. `life`: game
 * seconds an egg keeps in it before it goes bad (sales take the oldest first).
 */
export const BASKETS = [
    { name: 'Canasta', cap: 50, life: 300 },
    { name: 'Huacal', desc: 'A wooden crate. Holds 150 eggs, and they keep 8 minutes.', cap: 150, life: 480, cost: 6_000 },
    { name: 'Cuarto de huevos', desc: 'A little storeroom behind the house. Holds 400 eggs, and they keep 12 minutes.', cap: 400, life: 720, cost: 60_000 },
    { name: 'Cuarto frío', desc: 'A cold room. Holds 2.000 eggs and keeps them an hour. Hums all night.', cap: 2_000, life: 3_600, cost: 500_000 },
];

/** The basket count in the top bar turns orange when eggs go bad within this many game seconds. */
export const BASKET_WARN = 60;

/**
 * Workers pick up eggs in the yard (and can learn to sell at the gate).
 * `work`/`phone`: seconds of work between phone breaks, and how long a break lasts.
 * `max`: how many can be hired (default 1); the nth costs `cost × growth^(n-1)`.
 * `family`: whose perks apply (the primos get the sobrino's). `needsWorker`: hired first.
 * `names`/`sprites`: one per hire.
 */
export const WORKERS = [
    {
        id: 'sobrino',
        name: 'El sobrino',
        desc: 'Your nephew. Picks up eggs for a few pesos. Says he\'s coming "ahorita". Spends a lot of time on his phone.',
        cost: 6_000,
        speed: 14, // px per second
        pickRate: 1.43, // eggs per second while working, with eggs everywhere (measured; used for offline progress)
        work: [12, 25],
        phone: [6, 14],
        sprite: 'sobrino',
    },
    {
        id: 'primo',
        name: 'Los primos',
        desc: 'More nephews: your sister\'s boys. Same phone, same "ahorita", different shirt. Whatever the sobrino learns, they learn too.',
        cost: 20_000,
        growth: 3,
        max: 3,
        family: 'sobrino',
        needsWorker: 'sobrino',
        speed: 14,
        pickRate: 1.43,
        work: [12, 25],
        phone: [6, 14],
        names: ['Brayan', 'Yeison', 'Stiven'],
        sprites: ['primoRed', 'primoGreen', 'primoWhite'],
    },
    {
        id: 'robot',
        name: 'Recogetrón 3000',
        desc: 'A rusty egg-picking robot from a cousin in Bogotá. Never on his phone. Only caught fire once.',
        cost: 400_000,
        speed: 24,
        pickRate: 1.83,
        sprite: 'robot',
        needsArea: 'gallinero',
    },
];

/**
 * La banda transportadora: a conveyor belt along the coops that carries every
 * roll-out tray straight to the basket, as fast as the hens lay. Bought once.
 */
export const BELT = {
    name: 'Banda transportadora',
    desc: 'A conveyor belt from every coop with roll-out nests to the basket. Secondhand from a bottling plant in Itagüí. Clanks.',
    cost: 1_200_000,
    needsArea: 'gallinero',
};

/**
 * El taser de papá (taser.js), a perk for the sobrino and the primos: a
 * zorro or a chucha at the fence is theirs with chance `stop` (a defence like
 * Firulais, after the pets and before the fence). The nearest boy off his
 * phone runs at it (`run` × his speed; on the phone, nobody notices, and
 * the warning runs out as usual) and zaps it, unless something goes wrong,
 * with these chances: he zaps himself (`self`: twitching in the yard for
 * `stunned` game seconds), a hen (`hen`: she dies with chance `fried`, else
 * she lays a golden egg on the spot), the pet (`pet`: it sulks under the
 * house for `sulk` game seconds and stops nothing), or the Recogetrón
 * (`robot`: twice as fast for `haywire` game seconds, then broken). A mishap
 * with nobody to happen to (no pet, no robot) is a clean zap instead; one
 * whose victim is further than `near` from the boy is his own.
 * Something went wrong: the threat gets in. Away, the zaps that work count.
 */
export const TASER = {
    stop: 0.7,
    run: 2.2,
    reach: 8,
    near: 40, // px: a hen, the pet or the Recogetrón any further from the boy can't be the one he zaps (he gets himself instead)
    mishaps: { self: 0.08, hen: 0.07, pet: 0.05, robot: 0.04 },
    stunned: 20,
    fried: 0.35,
    sulk: 180,
    haywire: 30,
    haywireSpeed: 2.5,
};

/**
 * Perks for a worker, bought once. `speed` adds to walking speed, `phone` scales phone breaks, `sells` = sells at the gate,
 * `scoop` = also picks up every egg within this many px of the one he stops at, `pick` scales the time a pick-up takes.
 * Picking up takes longer than walking, so `scoop` and `pick` help far more than `speed`.
 */
export const PERKS = [ // `taser`: the boys zap foxes and chuchas at the fence (TASER, taser.js)
    { id: 'almuerzo', worker: 'sobrino', name: 'Almuerzo corrientazo', desc: 'Feed him lunch and he walks faster. +40% speed.', speed: 0.4, cost: 6_000 },
    { id: 'puerta', worker: 'sobrino', name: 'Atender la puerta', desc: 'He sells to the neighbour for you, when he\'s not on his phone.', sells: true, cost: 30_000 },
    { id: 'datos', worker: 'sobrino', name: 'Se acabaron los datos', desc: 'You stop paying for his phone plan. Half the phone breaks.', phone: 0.5, cost: 45_000 },
    { id: 'balde', worker: 'sobrino', name: 'Balde', desc: 'A bucket instead of his hands. Every stop, he scoops up all the eggs around him.', scoop: 16, cost: 90_000 },
    { id: 'taser', worker: 'sobrino', name: 'El taser de papá', desc: 'His dad\'s taser, from his night shifts as a guard at a mall in Medellín. When a zorro or a chucha shows up at the fence, the nearest boy off his phone runs at it and zaps it. Mostly it.', taser: true, cost: 400_000 },
    { id: 'aceite', worker: 'robot', name: 'Aceite 3 en 1', desc: 'Oil for the joints. +50% speed, less squeaking.', speed: 0.5, cost: 120_000 },
    { id: 'pinza', worker: 'robot', name: 'Doble pinza', desc: 'A second gripper, welded on by the same cousin. Picks up eggs twice as fast. Mostly.', pick: 0.5, cost: 350_000 },
];

/**
 * Threats: once the flock first reaches `minHens`, something comes for the
 * farm every `every` game seconds (sooner as the flock grows, never under
 * `minEvery`). It lurks behind the back fence for `warn` real seconds, then
 * jumps in. Tap it to chase it off. Defences can stop it before it gets in.
 * The dead are remembered with a cross by the fence for `memorial` game seconds.
 * Away from the farm, the fox takes at most `offlineHens` hens per absence.
 */
export const THREATS = {
    minHens: 8,
    first: [60, 120],
    every: [120, 240],
    minEvery: 60,
    warn: 5,
    memorial: 600,
    corpse: 30, // game seconds a body lies in the yard, shrinking as it's eaten
    corpseFeed: 10, // raciones a body is worth, if a full flock of eaters is at it the whole time
    eaters: 5, // hens that come to peck at a body, once the yard is clear
    eatReach: 100, // px: hens farther away than this don't come over
    offlineHens: 3,
};

/**
 * El zorro kills hens in the yard (not inside a coop): 1, plus one more for
 * every `perHens` hens, up to `max`. It never takes David's last hen.
 * La chucha eats eggs: yard eggs first, then a roll-out tray, then the basket
 * by the house; `eggs` plus `perHen` × the flock, `bite` seconds a bite.
 */
export const FOX = { name: 'el zorro', speed: 34, flee: 60, perHens: 60, max: 4 };
export const CHUCHA = { name: 'la chucha', speed: 22, flee: 40, eggs: 6, perHen: 0.25, bite: 0.6, bites: 6 };

/**
 * La Vacuna: extortion. When the farm sits on at least `minPesos`, a man in
 * sunglasses comes up the road every `every` game seconds and wants `share`
 * of the cash (rounded to 1.000). Pay, or refuse: `revenge` game seconds
 * later `takes` × the flock (at least 1, at most `maxTakes`, never the last
 * hen) disappears. He waits `wait` real seconds for an answer (`firstWait`
 * the first time, while David explains); no answer counts as a refusal.
 * Away from the farm, the family pays (once per absence).
 */
export const VACUNA = {
    minPesos: 50_000,
    first: [60, 180], // game seconds after the cash first reaches minPesos
    every: [300, 480],
    share: 0.15,
    takes: 0.1,
    maxTakes: 8,
    revenge: [20, 40],
    wait: 15, // real seconds at the gate before silence counts as no
    firstWait: 30,
    gateX: 96, // where he stands on the road, past the neighbour
    walkSpeed: 18,
};

/**
 * Disease: gripe aviar or Newcastle (disease.js). Once the flock reaches
 * `minHens`, an outbreak comes every `every` game seconds (`first` the first
 * time). A gallinazo (black vulture) circles over the farm for `omen` real
 * seconds first. Tap it to have the coops limed (cal) for `calMinutes` of
 * income (at least `calMin`): then the outbreak doesn't come with chance
 * `calStops`. Otherwise `zero` hens get sick, plus one for every `zeroPer`
 * more. A sick hen doesn't lay, wobbles, and dies `sickFor` game seconds later
 * (a cross, and no body: it's burned). Every `spread` game seconds she gives
 * it to the nearest healthy hen within `reach` px with chance `catch`. One
 * outbreak makes at most `share` × the flock sick (at most `max`), and never
 * kills the last hen. Tap a sick hen to cull her before she spreads it.
 * Vaccinated hens (the vacunación defence) never get sick. Away from the
 * farm, an outbreak kills `offline` × the unvaccinated flock, once per absence.
 */
export const DISEASE = {
    minHens: 30,
    first: [600, 900],
    every: [1200, 1800],
    omen: 25,
    calMinutes: 1,
    calMin: 5_000,
    calStops: 0.75,
    zero: 1,
    zeroPer: 60,
    sickFor: [30, 45],
    spread: 8,
    reach: 40,
    catch: 0.4,
    share: 0.25,
    max: 30,
    offline: 0.08,
};

/**
 * David's goals, one at a time, in order: reach a mark, get `reward` pesos.
 * `kind` says what's measured (goals.js): hens (flock size), sold (eggs ever
 * sold), coop (a coop at level `n`, 0-based), worker / channel / area /
 * addon (`id` bought), defence (anything from the Defence tab: a DEFENCES row, la escopeta or the tower), belt, basket (level `n`), incubator (any),
 * planta (level `n`), almohadas / ruanas (la abuela sewing pillows / knitting ruanas).
 * A goal already met when it comes up is skipped without a reward.
 */
export const GOALS = [
    { kind: 'hens', n: 4, text: 'Get 4 hens', reward: 3_000 },
    { kind: 'sold', n: 50, text: 'Sell 50 eggs', reward: 4_000 },
    { kind: 'coop', n: 1, text: 'Upgrade a coop to a Gallinerito', reward: 6_000 },
    { kind: 'worker', id: 'sobrino', text: 'Hire the sobrino', reward: 8_000 },
    { kind: 'hens', n: 12, text: 'Get 12 hens', reward: 12_000 },
    { kind: 'channel', id: 'tienda', text: 'Open the tienda de la esquina (corner shop)', reward: 15_000 },
    { kind: 'area', id: 'gallinero', text: 'Buy El Gallinero', reward: 30_000 },
    { kind: 'hens', n: 25, text: 'Get 25 hens', reward: 40_000 },
    { kind: 'defence', text: 'Buy a defence', reward: 40_000 },
    { kind: 'incubator', text: 'Build an incubadora', reward: 15_000 },
    { kind: 'coop', n: 2, text: 'Build a Gallinero de teja', reward: 50_000 },
    { kind: 'channel', id: 'chiva', text: 'Send eggs on the chiva', reward: 60_000 },
    { kind: 'addon', id: 'rollout', text: 'Put Nidos de rodillo in a coop', reward: 60_000 },
    { kind: 'basket', n: 2, text: 'Build the Cuarto de huevos', reward: 40_000 },
    { kind: 'hens', n: 50, text: 'Get 50 hens', reward: 150_000 },
    { kind: 'channel', id: 'super', text: 'Sign with the supermercado', reward: 300_000 },
    { kind: 'coop', n: 3, text: 'Build a Galpón', reward: 200_000 },
    { kind: 'worker', id: 'robot', text: 'Buy the Recogetrón 3000', reward: 200_000 },
    { kind: 'belt', text: 'Install the banda transportadora', reward: 400_000 },
    { kind: 'hens', n: 100, text: 'Get 100 hens', reward: 500_000 },
    { kind: 'basket', n: 3, text: 'Build the Cuarto frío', reward: 300_000 },
    { kind: 'channel', id: 'liquido', text: 'Sign with the huevo líquido plant', reward: 600_000 },
    { kind: 'coop', n: 4, text: 'Build a Galpón moderno', reward: 1_500_000 },
    { kind: 'sancocho', n: 10, text: 'Make sancocho of 10 old hens', reward: 2_000_000 }, // a taste of what la planta does next
    { kind: 'area', id: 'potrero', text: 'Buy El Potrero', reward: 1_000_000 },
    { kind: 'planta', n: 0, text: 'Set up la planta de beneficio', reward: 1_000_000 },
    { kind: 'channel', id: 'carniceria', text: 'Sell meat to the carnicería', reward: 1_500_000 },
    { kind: 'planta', n: 1, text: 'Buy the desplumadora', reward: 3_000_000 },
    { kind: 'almohadas', text: 'Sew Almohadas Sueño Divino', reward: 2_000_000 },
    { kind: 'planta', n: 2, text: 'Build the line with a cold room', reward: 8_000_000 },
    { kind: 'channel', id: 'frigorifico', text: 'Sign with the frigorífico', reward: 8_000_000 },
    { kind: 'ruanas', text: 'Knit ruanas for the plucked hens', reward: 5_000_000 },
    { kind: 'planta', n: 3, text: 'Make Salchichón de la Casa', reward: 15_000_000 },
    { kind: 'planta', n: 4, text: 'Make nuggets', reward: 30_000_000 },
    { kind: 'area', id: 'monte', text: 'Buy El Monte', reward: 10_000_000 },
    { kind: 'gallera', n: 0, text: 'Build la gallera, the cockfighting pit', reward: 10_000_000 },
    { kind: 'peleas', n: 1, text: 'Win a cockfight', reward: 5_000_000 },
    { kind: 'espuelas', id: 'carey', text: 'Tie on espuelas de carey', reward: 10_000_000 },
    { kind: 'gallera', n: 1, text: 'Build the gradería', reward: 20_000_000 },
    { kind: 'espuelas', id: 'navajas', text: 'Tie on navajas', reward: 30_000_000 },
    { kind: 'peleas', n: 25, text: 'Win 25 cockfights', reward: 40_000_000 },
    { kind: 'gallera', n: 2, text: 'Build the Coliseo El Espolón', reward: 60_000_000 },
];

/**
 * Defences, bought once. `stop`: the chance a threat of kind `threat` never
 * gets in. Fences hold at the end of the warning; a pet (`pet`) runs at the
 * threat while it lurks. The best fence counts, and a pet on top of it.
 * Against la vacuna: the cámaras leave `cut` × the hens taken after a no
 * (at least 1); the palanca adds an answer at the gate, calling the mayor:
 * the man leaves with nothing, and the campaign gets `fee` × his demand. The
 * mayor doesn't pick up with chance `miami`: that's a no.
 * Against disease: the vacunación vaccinates the whole flock when it's bought.
 * Then the vet comes every `every` game seconds and vaccinates the hens that
 * came since, at `perHen` pesos each (as many as the cash pays for).
 */
export const DEFENCES = [
    { id: 'puas', name: 'Cerca de púas', desc: 'Barbed wire along the back fence. Stops 4 of 10 foxes. The rest find the hole.', threat: 'fox', fence: true, stop: 0.4, cost: 150_000 },
    { id: 'electrica', name: 'Cerca eléctrica', desc: 'The barbed wire, now with 12 volts from a car battery. Stops 3 of 4 foxes. Also the sobrino, once.', threat: 'fox', fence: true, stop: 0.75, cost: 2_000_000, needs: 'puas' },
    { id: 'firulais', name: 'Firulais', desc: 'A street dog of no known breed. Sleeps by the house, and runs at any fox he smells: 6 of 10 never get in.', threat: 'fox', pet: 'dog', stop: 0.6, cost: 250_000 },
    { id: 'michi', name: 'Michi', desc: 'A black cat who showed up and stayed. Chases off 6 of 10 chuchas. Ignores you.', threat: 'chucha', pet: 'cat', stop: 0.6, cost: 120_000 },
    // Against la vacuna (threats.js): the cameras cut what a no costs, the palanca adds an answer at the gate.
    { id: 'camaras', name: 'Cámaras de seguridad', desc: 'A camera on a pole by the gate, red light blinking. The men who come for the hens after a no work fast on camera: half as many go. Nobody is ever identified. They wear hoodies.', threat: 'vacuna', cut: 0.5, cost: 350_000 },
    { id: 'palanca', name: 'Palanca con el alcalde', desc: 'Palanca: pull, connections. A donation to the mayor\'s campaign and his personal number. At the gate, call him: the vacuna man takes the call, goes pale, and leaves. The campaign wants a share of what he asked. The mayor is sometimes in Miami.', threat: 'vacuna', fee: 0.4, miami: 0.15, cost: 900_000 },
    // Against los sicarios (sicarios.js): speed bumps slow them over the yard and spoil the parrillero's aim; the decree (through the mayor) stops them at a checkpoint.
    { id: 'policias', name: 'Policías acostados', desc: 'Policías acostados, "lying policemen": two speed bumps across the road in front of the house, painted yellow and black. A moto over them crawls, and a parrillero bouncing on the back misses one shot in two. It also gives Don Efraín time.', threat: 'sicarios', slow: 0.5, miss: 0.5, cost: 4_000_000 },
    { id: 'parrillero', name: 'Ley del parrillero', desc: 'A decree from the alcalde, for a donation: no man may ride on the back of a motorbike in the municipio. A police checkpoint at the entrance of the pueblo stops 6 of 10 motos with a parrillero. The other 4 take the back road.', threat: 'sicarios', stop: 0.6, cost: 12_000_000, needs: 'palanca' },
    // Against disease (disease.js): the real vaccine.
    { id: 'vacunacion', name: 'Vacunación (la de verdad)', desc: 'The real vacuna, for once: a vet in rubber boots vaccinates the whole flock against gripe aviar and Newcastle. She comes back now and then for the new hens and charges for each one. Vaccinated hens never get sick.', threat: 'disease', perHen: 1_000, every: 300, cost: 400_000 },
];

/** Internal pixel width of one farm area; the world is AREA_W × AREAS.length wide. */
/**
 * La escopeta: David's old shotgun, bought once under Defence (`cost`), with
 * one pack of shells; more come `shells` to a pack for `packMinutes` of
 * income (as la ruleta counts it, at least `minPack`). It's out whenever it's
 * owned: aim with a tap, as often as there are shells. The pellets land up
 * to `spread` px off the tap and hit everything within `radius` px: the
 * target, but also hens, helpers and the neighbour next to it.
 * - A shot zorro or chucha dies (a body for the hens), and the next threat
 *   waits `peace` × as long.
 * - A vacuna man shot on the road (coming, or walking off): he never gets
 *   paid, and nobody comes back for the hens.
 * - A hit hen dies, with a cross by the fence.
 * - A hit neighbour runs off and stays away `scared` game seconds; then the
 *   police come (`police.after` game seconds later) and want `share` of the
 *   cash (at least `min`) as a fine, or `bribe` × that as a mordida. A mordida
 *   comes back as a double fine with chance `comeback` (`back` seconds later).
 *   He waits `wait` real seconds at the gate; silence is the fine.
 * - A hit nephew (the sobrino or a primo) dies (a body for the hens, and he
 *   can be hired again). `family.after` game seconds later his mother comes
 *   to the gate for the funeral: `share` of the cash (at least `min`) per dead
 *   nephew. Refused, or ignored for `wait` real seconds, she takes `refuse` ×.
 * - A hit Recogetrón breaks: it stands still until repaired, for `repair` ×
 *   its price.
 * - A hit pollito dies (one fewer young hen on the way). A hit Firulais or
 *   Michi dies, and the defence is gone until it's bought again.
 * - A hit vehicle on the road (the chiva, or another buyer's tricycle, truck
 *   or tanker) blows up: that channel is gone until it's bought again, the
 *   fireball hits everything within `chiva.radius` px of it (as a shot would,
 *   and can set off the next vehicle), the wreck burns on the road for
 *   `chiva.wreck` game seconds, and the police come for `chiva.fine` × the fine.
 */
export const ESCOPETA = {
    cost: 300_000,
    shells: 5,
    packMinutes: 1,
    minPack: 20_000,
    spread: 5,
    radius: 9,
    peace: 2,
    scared: 240,
    police: { after: [40, 90], share: 0.1, min: 50_000, bribe: 0.5, comeback: 0.3, back: [120, 240], wait: 20 },
    family: { after: [8, 15], share: 0.15, min: 30_000, refuse: 1.5, wait: 20, colecta: 0.25 }, // colecta: the share she asks for when the sicarios killed him
    repair: 0.3,
    chiva: { radius: 30, wreck: 60, fine: 2 },
};

/**
 * La torre: a watchtower by the back fence with a vigilante in it, bought
 * once under Defence (`cost`). Every `shift` game seconds he wants his wage:
 * `wage.minutes` of income (as la ruleta counts it, at least `wage.min`).
 * Without the money he sleeps in the tower, and wakes up (paid) as soon as
 * there is enough. He goes home while David is away: no wage, no shots.
 * Awake, he aims at a zorro or a chucha (at the fence or in the yard), or at
 * a vacuna man walking off after a no, for his gun's `aim` game seconds (so
 * the game speed doesn't outrun him), then fires at it: one round, or a
 * `burst` of them `gap` game seconds apart, stopping once one hits. Each
 * round misses with the gun's chance `miss`: it lands `missBy` px off and
 * hits whatever is there (as la escopeta's shot would, within `radius` px).
 * If every round missed, the target gets angry:
 * - the zorro jumps in and kills the nearest hen on the spot;
 * - the chucha grabs a beakful of eggs (everything she came for) and runs;
 * - the vacuna man pulls a gun and shoots his revenge's hens himself, one
 *   every `backEvery` game seconds, then runs (`run` × his walk).
 * A hit does what la escopeta's would: a dead zorro or chucha, a dead man
 * on the road and nobody coming for the hens.
 * His orders (state.guard.mode, set by tapping the tower): 'wait' shoots a
 * vacuna man only after David's no; 'shoot' aims at him as soon as he's on
 * the road, before he can ask for anything (he still asks at the gate, if
 * he gets there before the shot).
 * His gun (state.guard.gun, an index in `guns`) is bought up from the tower's
 * panel: iron sights, then a laser taped on (towers bought before the guns
 * came had it already), then a semi-automatic rifle that fires bursts.
 */
export const GUARD = {
    name: 'Torre del vigilante',
    desc: 'A watchtower by the back fence, and Don Efraín in it: retired from the army, an old hunting rifle with iron sights, and glasses he refuses to wear. He shoots zorros, chuchas and refused vacuna men. Sometimes. Tap the tower to give him his orders and a better gun.',
    cost: 450_000,
    shift: 300,
    wage: { minutes: 0.5, min: 10_000 },
    guns: [
        { id: 'hierro', name: 'Mira de hierro', aim: 2.2, miss: 0.4, burst: 1 },
        { id: 'laser', name: 'Mira láser', desc: 'A laser pointer from the papelería, taped to the barrel with electrical tape. A red dot on the target, and on everything else he looks at. He aims faster and hits 8 shots in 10.', cost: 2_500_000, aim: 1.6, miss: 0.2, burst: 1, laser: true },
        { id: 'semi', name: 'Fusil semiautomático', desc: 'An army rifle, second hand, no questions asked: three rounds a time, the laser moved over. He aims in a second and rarely misses all three. The strays still land somewhere.', cost: 20_000_000, aim: 1, miss: 0.3, burst: 3, gap: 0.15, laser: true },
    ],
    missBy: [16, 40],
    radius: 3,
    backEvery: 0.5,
    run: 2.5,
    x: 220, // the tower's feet, at the back of the yard
    y: 99,
};

export const AREA_W = 240;

/** Where hens can walk (y of their feet). */
export const YARD = { top: 98, bottom: 150 };
/** Feet of people walking along the road (the neighbour, la vacuna, the police). */
export const ROAD_Y = 158;

/**
 * Coop levels (index 0–4). Each coop holds `cap` hens; `rest` multiplies how
 * fast they lay. `door` is the x offset of the door from the coop's centre:
 * hens walk there to lay; from level 2 they go inside (hidden) and the egg
 * rolls out of the door. Galpones (`big`) only fit in big slots.
 * Upgrading to a level costs `cost × upgradeGrowth^(coops already at that level or above)`.
 * `tray`: how many eggs the roll-out nests' tray holds (see the 'rollout' add-on).
 */
export const COOP_LEVELS = [
    { name: 'Nido de cajón', sprite: 'nest', cap: 2, rest: 1, door: 0, inside: false },
    { name: 'Gallinerito', sprite: 'coop', cap: 6, rest: 1.1, door: 5, inside: true, cost: 9_000 },
    { name: 'Gallinero de teja', sprite: 'coopBig', cap: 12, rest: 1.25, door: 0, inside: true, cost: 90_000, tray: 40 },
    { name: 'Galpón', sprite: 'galpon', cap: 30, rest: 1.4, door: -24, inside: true, cost: 450_000, big: true, tray: 100 },
    { name: 'Galpón moderno', sprite: 'galponModern', cap: 80, rest: 1.6, door: -26, inside: true, cost: 3_000_000, big: true, tray: 250 },
];
export const UPGRADE_GROWTH = 1.3;
/** Selling a coop pays this share of the base prices of the coop, its levels and its add-ons. */
export const COOP_SELL = 0.5;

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
    // Eggs roll into a tray at the door instead of the yard: they don't go bad, and one tap (or one helper trip) empties it.
    { id: 'rollout', name: 'Nidos de rodillo', desc: 'Sloped nests: the eggs roll into a tray by the door. No more eggs in the mud. Tap the coop to empty the tray. Golden eggs are too big and still roll out.', base: 30_000, minLevel: 2, rollout: true },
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
    {
        id: 'potrero',
        name: 'El Potrero',
        desc: 'The pasture where the retired hens go. Room to roam, no coops, and space for a project David has been thinking about.',
        cost: 3_000_000,
        slots: [], // no coops: la planta de beneficio stands here (PLANTA)
    },
    {
        id: 'monte',
        name: 'El Monte',
        desc: 'Scrub and guayabos up the hill, where the road ends and nobody looks. No coops. Room for a gallera, a cockfighting pit.',
        cost: 25_000_000,
        slots: [], // no coops: la gallera stands here (GALLERA)
    },
];

export const TEXT = {
    // The title screen (title.js).
    title: {
        ripTagline: 'Q.E.P.D. Don David. The hens are taking it well.',
        continue: 'Continuar',
        saveLine: (hens, pesos) => `🐔 ${hens} · ${pesos}`,
        newGame: 'New game',
        wipeSure: '¿Empezar de cero? Your farm, hens and pesos will be gone.',
        wipeYes: 'Sí, start over',
        wipeNo: 'No',
    },
    // Los Muchachos (muchachos.js): the protection that becomes the extortion.
    muchachos: {
        offer: 'A white camioneta parks by the house. Two men with rifles get out, and a third leans on the gate: "Bonita finca, don David. Con tanto zorro, tanto sicario y tanto vacunador por ahí… Nosotros se la cuidamos. Por una colaboración, nada más."',
        after: 'The jefe was back at the gate before the smoke cleared, as if nothing had happened. "Qué pena lo de anoche, don David. Por eso le digo: con nosotros, eso no pasa. ¿Ahora sí?"',
        accept: 'Acepto, cuídenme la finca',
        refuse: 'No, gracias',
        accepted: '"Tranquilo, patrón. De aquí en adelante, nadie le toca nada." They stayed by the camioneta. Nobody said how much the colaboración is.',
        refused: '"Como quiera, don David. Nosotros volvemos." They took their time getting back in the camioneta.',
        // La toma: the raid after a no.
        toma: {
            night: 'Esa noche…',
            title: 'La toma',
            intro: (n) => (n === 1
                ? 'They came at night with the lights off and the radio on. Nobody saw anything. Nobody ever does.'
                : `${n === 2 ? 'Again' : `The ${['', '', '', 'third', 'fourth', 'fifth'][n] || `${n}th`} time`}. Sooner, and worse. The neighbours closed their shutters before the camioneta even stopped.`),
            hens: (n) => `${n} ${n === 1 ? 'hen' : 'hens'} shot in the yard`,
            coop: (from, to) => `The ${from} burnt down to a ${to}`,
            guard: 'Don Efraín hid in the tower. "Eran cuatro, patrón. Con fusiles."',
            dog: 'Firulais spent the night under the house',
            escopeta: 'La escopeta stayed behind the door. Against all those rifles?',
            lost: 'What it costs to put back',
            ok: 'Ay, Dios mío',
        },
        first: 'Los Muchachos guard the farm now: the zorro and the chucha get shot at the fence, and la vacuna, los sicarios, the meat thieves and the vegans stay away.\n\nEvery 2 minutes they take their colaboración: a share of everything the farm earned since the last time. 5% at first, and a little more each time, up to 40%.\n\nAnd there\'s no firing them.',
        cut: (pesos, pct, next) => `Los muchachos took their colaboración: ${pesos}, ${pct}% of what the farm made. "La próxima es el ${next}, patrón. Todo sube."`,
        capped: (pesos, pct) => `Los muchachos took their ${pct}%: ${pesos}. "Es lo justo, patrón." Is this still my farm?`,
        shot: ['¡Pum! One of the muchachos got it at the fence. He didn\'t even take the cigarette out of his mouth.', '¡Pum! "Uno menos, patrón." I didn\'t ask them to kill it.', '¡Pum! The hens didn\'t even look up. They\'re used to it now.'],
        sicarios: 'A moto came up the road, saw the white camioneta and turned around. One of the muchachos waved at it.',
        // El patrón's last letter: the end of a farm.
        patron: {
            letter: {
                paid: 'A letter on thick paper, sealed in red wax.\n\n"Estimado don David: Me cuentan que ahora le paga la vacuna a unos muchachos que no son los míos. En esta región eso no se hace. Le compro la finca, a buen precio y sin problemas. Mis abogados pasan el lunes con los papeles.\n\nUn abrazo,\nEl Patrón"',
                war: 'A letter on thick paper, sealed in red wax.\n\n"Estimado don David: Me cuentan que en su finca hay tiros todas las noches, y en mi carretera. Eso espanta a mis clientes. Le compro la finca, a buen precio y sin problemas. Mis abogados pasan el lunes con los papeles.\n\nUn abrazo,\nEl Patrón"',
            },
            sell: 'Vender la finca',
            refuse: 'No se la vendo',
            taken: 'Two camionetas this time, and nobody got out of them to ask. "El patrón quiere hablar con usted, don David." I know this road.',
            survived: '"Usted tiene suerte, don David." He slid the papers across the table anyway, with a pen. The finca is his. At least I walk out of here.',
        },
    },
    // Las Bendiciones de la Abuela (bendiciones.js): the top bar's 🙏, from the second farm on.
    bendiciones: {
        title: 'Vender la finca',
        intro: (ruleta) => `${ruleta ? 'The papers signed with a shaking hand. ' : 'The papers signed on Monday. '}On Sunday, la abuela takes David to confession in the pueblo, holding his arm the whole way. He kneels a long time. She counts the blessings on her rosary.`,
        earned: (pesos) => `${pesos} earned on this farm`,
        sins: (n) => `${n} dead on this farm. "Ay, mijo." He begs for more`,
        noSins: 'Nobody dead on this farm. "Bendito sea Dios"',
        fincas: (n) => (n === 1 ? 'The first farm he sold' : `Farms sold: ${n}`),
        total: 'Bendiciones de la Abuela',
        ok: 'Empezar de nuevo',
        first: (n, pct) => `A new farm, one hen, and ${n} ${n === 1 ? 'blessing' : 'blessings'} from la abuela (the 🙏 at the top). Everything this farm sells pays ${pct}% more: eggs, meat, pillows, sancocho.\n\nThey stay with every farm after this one, and every farm sold adds more. But la ruleta rusa takes them with everything else.`,
        again: (n, pct) => `A new farm. ${n} blessings from la abuela: everything sells for ${pct}% more. "Esta vez, mijo, sin muertos."`,
        chip: (n, pct) => `Bendiciones de la Abuela: ${n} ${n === 1 ? 'blessing' : 'blessings'}, everything the farm sells pays +${pct}%`,
    },
    // The pause menu (⏸, P or Esc): a card over the frozen farm (ui.js).
    pause: {
        title: 'Pausa',
        resume: 'Continuar',
        howTo: 'How to play',
        sound: (on) => (on ? '🔊 Sound' : '🔈 Sound'),
        music: '🎵 Music',
        menu: 'Main menu',
        newGame: 'New game',
        back: 'Back',
        copy: 'Copy save (for tuning)',
        copied: 'Copied ✓',
        copyByHand: 'The browser won\'t let me copy it. Select it all and copy it by hand:',
        // How to play: the basics, one row each.
        rules: [
            ['🥚', 'Tap eggs on the ground to put them in the basket. Left in the mud, they go bad.'],
            ['💰', 'Sell at the gate with the red button. The buyers under Sales come and buy on their own.'],
            ['🌽', 'Keep the feed sack full. Hungry hens scratch for bugs and barely lay.'],
            ['🏠', 'Every hen needs a seat in a coop to lay: a ? means she has none. Build coops, or tap one to upgrade it.'],
            ['👦', 'Helpers pick up the eggs for you. Not all of them, and not for free.'],
            ['👵', 'Old hens lay less: retire them to the pasture, make soup of them, or let la incubadora replace them.'],
            ['🦊', 'Trouble shows up behind the back fence with a red !. Tap it to chase it off, and buy a defence.'],
            ['⭐', 'David\'s goals pay pesos. Close the game and he keeps the farm going, but he spends the surplus on trips.'],
        ],
    },
    intro: [
        '¡Quiubo, parce! I\'m David, and this is my finca.',
        'One hen, one box nest, and just enough pesos for a second hen. Let\'s buy her a friend. I\'ll tell you the rest as we go.',
    ],
    // Tips, each shown once per farm when it becomes useful (rules in tips.js).
    tips: {
        firstHen: 'Buy a second hen: "Gallina criolla", in the shop. She\'s lonely.',
        plantaAuto: 'Old hens, and la planta right there. Tap la planta and switch on "Viejas a la planta": the old ones go on their own, and la incubadora refills their seats.',
        plantaSell: 'La planta has pieces in storage and nobody to buy them. The carnicería, under Sales in the shop, takes them.',
        tapEgg: 'An egg! Tap it to put it in the basket. Eggs left on the ground go bad after a minute.',
        sell: (name) => `${name} is at the gate. Tap the red button to sell her eggs, before she leaves!`,
        homeless: 'Parce, the hens with a ? over their heads have no seat in a coop. They eat and wander but don\'t lay. A box nest has 2 seats: build another coop, or upgrade one.',
        upgrade: 'We can afford a coop upgrade! Tap a coop on the farm (or its button in the shop) to see what it can become.',
        feedLow: 'The feed sack is almost empty. Without concentrado (feed) the hens scratch for bugs and barely lay. Buy a sack in the shop.',
        sobrino: 'We can pay my sobrino to pick up eggs now. "El sobrino", in the shop under Helpers. Don\'t expect miracles.',
        primo: 'Eggs everywhere and one nephew. My sister has more boys: "Los primos" (the cousins), under Helpers. Each one picks up about as much as the sobrino.',
        area: (name) => `${name} is for sale, to the right of the farm. Swipe the farm to have a look.`,
        tienda: 'Don Chepe\'s corner shop, the tienda, would buy our eggs every minute, at a better price. Look under Sales in the shop.',
        rollout: 'A Gallinero de teja can get Nidos de rodillo: the eggs roll into a tray instead of the mud, and one tap on the coop empties it. Tap the coop to see.',
        belt: 'Parce, a conveyor belt is for sale: the Banda transportadora carries the roll-out trays to the basket by itself. Under Helpers.',
        feedOrder: 'Buying feed by hand all day? The agropecuaria, the feed store, delivers when we run low. "Pedido de la agropecuaria", in the shop.',
        oldAge: 'The oldest hens are ancient now, parce. Hens don\'t live forever: in a couple of minutes they start dropping dead in the yard, worth nothing. Retire them, make sancocho (chicken soup), or let la incubadora replace them.',
        oldHens: 'Some hens are getting old, parce: they lay less than half, but eat just as much and keep their seat. Look under "Gallinas viejas" (old hens) in the shop: the pasture or the soup pot.',
        basketRot: 'Eggs went bad in the basket, parce. We sell the oldest first, but they only keep a few minutes. When the egg count up top turns orange, some are about to go. Sell faster, or get a bigger basket (tap the basket by the house): eggs keep longer in it.',
        perks: 'My sobrino could learn a thing or two, parce. Tap him on the farm, or "Perks" under Helpers: lunch, a bucket, fewer phone breaks.',
        speed: 'Slow day? The ⏩ button on the farm makes time run faster. Eggs on the ground go bad faster too, so keep up.',
        incubator: 'Old hens and no money to replace them? Hatch our own, parce. An "Incubadora casera", a homemade incubator, turns basket eggs into pollitos (chicks), and each one takes an old hen\'s seat when it grows up. In the shop, under the old hens.',
        ruleta: 'My tío won a ruleta, a prize wheel, at the fair in Girardota and gave it to me. A free spin every 15 minutes, parce: the 🎡 button on the farm. It mostly pays. Mostly.',
        defence: 'We can\'t watch the fence all day, parce. Look under Defence in the shop: barbed wire, a dog, a cat. They stop most of them before they get in.',
    },
    // Threats (threats.js): the first warning of each kind explains what to do.
    threatFirst: {
        fox: '¡Ojo, parce! A zorro, a fox, behind the fence. It\'s after the hens. Tap it to chase it off!',
        chucha: '¡Uy! A chucha by the fence: an opossum, and it smells the eggs. Tap it to chase it off!',
    },
    threatWarn: {
        fox: ['¡El zorro! Behind the fence!', '¡Zorro! Tap it, tap it!', 'Something orange behind the fence. ¡Ojo!'],
        chucha: ['¡La chucha! After the eggs again.', 'That smell… ¡la chucha!', '¡Chucha! Behind the fence!'],
    },
    stopped: {
        firulais: '¡Eso, Firulais! The zorro ran off with its tail between its legs.',
        michi: 'Michi stared at the chucha until it left. Then Michi left too.',
        puas: 'The zorro got stuck on the barbed wire and thought better of it.',
        electrica: '¡Zzzt! The zorro touched the cerca eléctrica. It won\'t come back today.',
        gallo: (name) => `${name} flew at it over the fence, spurs first. It ran back into the monte, bleeding. ¡Eso, campeón!`,
    },
    shooed: {
        fox: ['¡Fuera, zorro! ¡Fuera!', 'The zorro ran back into the monte. ¡Bien!', '¡Juemadre, that was close!'],
        chucha: ['¡Fuera, cochina! And take your smell with you.', 'The chucha waddled off. Slowly. Insultingly slowly.'],
    },
    incubatorBought: [
        'A styrofoam box, a light bulb and four eggs. In a few minutes: pollitos. My grandmother did it in a shoebox.',
        'The cabinet incubator hums like a fridge. Twelve at a time now, and the pollitos come out angry.',
        'A whole planta incubadora! The house smells like a hatchery and nobody sleeps. Progress, parce.',
    ],
    // Boosts: the first time one turns up David explains it; then a word when it's picked up.
    boostFirst: {
        tinto: '¡Un tinto! A little black coffee. Tap it before it goes cold, parce: the helpers work twice as fast for a minute, and your taps scoop up the eggs around.',
        vallenato: 'Somebody left an accordion in the yard. Tap it: a little vallenato, the accordion music from the coast, and the hens lay twice as fast for a minute. They love Diomedes.',
        aguardiente: 'A bottle of aguardiente, the anise firewater, in the yard! Tap it: for a minute I sell everything at 1,5× the price. Some eggs might break. I\'ll be fine.',
    },
    boostSeen: {
        tinto: 'Tinto! In the yard!',
        vallenato: '¡Un acordeón! Tap it.',
        aguardiente: '¿Un aguardientico? Tap it.',
    },
    boostOn: {
        tinto: ['¡Tinto para todos! Everybody move.', 'Coffee in the veins. ¡A recoger!', 'Black, sweet and hot. Like my abuela\'s.'],
        vallenato: ['¡Ay, hombe! The hens are dancing.', 'Diomedes would be proud: the hens remember who they are.', 'Una parranda vallenata. Lay, mis amores, lay!'],
        aguardiente: ['¡Salud! Prices up, coordination down.', 'One little shot. For the business. ¡Salud!', 'Ay, guaro. Now I can sell anything to anyone.'],
    },
    boostGone: (name) => `The ${name.toLowerCase()} is gone. Next time, parce.`,
    broke: (n) => `-${n} 🥚 ¡ups!`,
    // La ruleta (main.js): the card, then David on what the wheel landed on.
    ruleta: {
        title: 'La ruleta',
        intro: 'A free spin every 15 minutes, up to 3 saved. More cost pesos. The wheel doesn\'t care about your feelings.',
        free: (n) => `Free spin${n > 1 ? ` (${n})` : ''}`,
        pay: (pesos, minutes) => `Spin: ${pesos}${minutes ? ` · free in ${minutes} min` : ''}`,
        close: 'Done',
        spinning: '¡Gira, gira, gira…!',
        premio: (pesos) => `¡PREMIO GORDO! ${pesos}. My abuela screamed so loud the hens stopped laying.`,
        plata: (pesos) => `${pesos}. Platica for the coffee tin. Not bad, parce.`,
        gallinas: (n) => `${n} hens! A truck from the fair dropped them at the gate. Nobody asked where they came from.`,
        boost: (name) => `${name}! It starts as soon as we're back on the farm.`,
        otra: 'Otra vuelta: another spin, free. The wheel likes you today.',
        oro: (n) => `${n} golden eggs in the yard! Pick them up before they go bad.`,
        dian: (pesos) => `La DIAN, the tax office. An audit, out of nowhere: ${pesos}. "Es la ley, señor."`,
        dianNone: 'La DIAN, the tax office, came and found an empty coffee tin. They left. Embarrassed.',
        vacuna: 'The wheel says la vacuna. And there he is, already walking up the road.',
        zorro: 'The wheel says la vacuna, but he only visits rich farms. It sent el zorro instead.',
        gripe: (n) => `Gripe aviar: bird flu. ${n} hens, gone in one night. Que descansen. I'm never spinning that thing again. (I am.)`,
        gripeMiss: 'Gripe aviar, bird flu! … No, false alarm: a cold. The flock is too small for a real gripe. ¡Gracias a Dios!',
    },
    hatched: (n) => `🐣 ${n === 1 ? 'A pollito hatched' : `${n} pollitos hatched`}. Pío pío.`,
    renewed: (n) => `${n === 1 ? 'A pollita grew up and took an old hen\'s seat' : `${n} pollitas grew up and took old hens' seats`}. The old ones are off to the pasture. Dignified.`,
    defenceBought: {
        puas: 'Barbed wire all along the back fence. I scratched myself 14 times. Worth it.',
        electrica: 'A car battery on the fence. Don\'t touch it, parce. I mean it. Ask the sobrino.',
        firulais: '¡Firulais! He followed me home from the tienda. He sleeps all day, but he smells a zorro a kilometre away.',
        michi: 'This is Michi. Nobody bought Michi. Michi just lives here now. Chuchas hate Michi.',
        camaras: 'Cameras by the gate. The red light blinks all night. I feel safer. The hens don\'t care.',
        palanca: 'A photo with el alcalde, his number in my phone, and a sticker of his face on the gate post. Democracy, parce.',
        policias: 'Two speed bumps across the road, yellow and black: policías acostados. The bus driver hates me already.',
        parrillero: 'The alcalde signed the Ley del parrillero, with my donation in his pocket. No men on the back of motos in the municipio. The police set up a checkpoint by the pueblo. Most days.',
        vacunacion: 'The vet came in rubber boots and vaccinated every hen. They screamed like I was killing them. Now they\'re fine. I\'m the one with the bill.',
    },
    henKilled: (n) => (n === 1
        ? 'The zorro got one of the hens. Que descanse. I\'ll put a candle by the fence.'
        : `The zorro killed ${n} hens. ${n} candles by the fence tonight.`),
    eaten: (n) => `The chucha ate ${n} ${n === 1 ? 'egg' : 'eggs'}. And left the shells all over the yard. Cochina.`,
    // Back from a short absence (no vacation report) when something came by.
    goalNew: (text) => `Next goal, parce: ${text}.`,
    // A tap on the goal: where to buy it, when it's in a panel rather than the shop's lists.
    goalWhere: {
        planta: 'It\'s in la planta\'s panel: tap la planta on the farm, or its button under Farm.',
        gallera: 'It\'s in la gallera\'s panel: tap la gallera on the farm, or its button under Farm.',
        coop: 'Tap a coop on the farm, or its button under Farm, to upgrade it.',
    },
    goal: {
        title: '¡Meta cumplida!',
        reward: 'My abuela sends this from her coffee tin:',
        next: (text) => `Next goal: ${text}.`,
        collect: (pesos) => `¡Cobrar! Collect ${pesos}`,
    },
    goalsDone: 'That was the last goal I had, parce. Now we just get rich. Or richer.',
    // The card for something new on the farm (main.js explainFirst), by its tip id.
    explainKicker: 'Something new on the farm',
    explainOk: '¡Entendido!',
    explainTitle: {
        'threat-fox': '¡Un zorro!',
        'threat-chucha': '¡Una chucha!',
        defence: 'Defence',
        'boost-tinto': 'Un tinto',
        'boost-vallenato': 'Vallenato',
        'boost-aguardiente': 'Aguardiente',
        disease: 'El gallinazo',
        sick: 'Gripe aviar',
        vacunacion: 'La vacuna de verdad',
        apagon: '¡Se fue la luz!',
        ladron: 'El ladrón de carne',
        veganos: 'Los veganos',
        sicarios: 'Sicarios',
        galleraFirst: '¡Hay pelea!',
        galleraSneak: 'El tramposo',
        muchachos: 'Los Muchachos',
        bendiciones: 'Las Bendiciones de la Abuela',
        // David's tips that explain how the farm works (tips.js, `card`).
        homeless: 'Hens without a seat',
        oldHens: 'Old hens',
        oldAge: 'Hens don\'t live forever',
        basketRot: 'Eggs go bad',
        ruleta: 'La ruleta',
    },
    vacuna: {
        here: (pesos) => `A man in sunglasses at the gate. "Buenas, patrón. Pa' la vacuna: ${pesos}. So nothing happens to the hens."`,
        first: 'La vacuna, "the vaccine". Not for the hens: it\'s what they call the "protection" money. Pay, or the hens start disappearing.',
        paid: (pesos) => `Paid ${pesos}. "Muy amable, patrón. See you next time." He will.`,
        refused: '"Como quiera, patrón." He smiled. I don\'t like that smile.',
        ignored: 'He got tired of waiting. "Como quiera, patrón." That was a no, as far as he\'s concerned.',
        taken: (n) => `${n === 1 ? 'One hen is' : `${n} hens are`} gone. No feathers, no tracks. Just gone. I should have paid.`,
        pay: (pesos) => `Pagar ${pesos}`,
        refuse: 'No pago: refuse',
        // With the cámaras de seguridad.
        filmed: ' He waves at the camera.',
        takenFilmed: (n) => `${n === 1 ? 'One hen is' : `${n} hens are`} gone. The cameras got it all: men in hoodies, at three in the morning, in a hurry. The police watched it twice. "Can't identify a hoodie, don David."`,
        // With palanca con el alcalde.
        call: (pesos) => `Llamar al alcalde: ${pesos}`,
        called: (pesos) => `I called el alcalde and passed the phone over the gate. The vacuna man listened, went pale, said "sí, señor" four times and left. The campaign thanks me for my ${pesos}. They're cousins, I think.`,
        miami: 'El alcalde didn\'t pick up. His voicemail says he\'s in Miami "on official business". The vacuna man heard the whole thing. "Como quiera, patrón."',
    },
    // Disease and the gallinazo (disease.js, main.js).
    disease: {
        omenFirst: (pesos) => `A gallinazo is circling over the farm. A black vulture. They smell sickness before anyone else does: gripe aviar, Newcastle. Tap it and I'll lime the coops (cal, white lime powder) for ${pesos}. Maybe it moves on.`,
        omen: [
            (pesos) => `The gallinazo is back, circling. Tap it to lime the coops: ${pesos}.`,
            (pesos) => `A vulture over the coops again. Cal, quick (${pesos}), or something's coming.`,
            (pesos) => `Gallinazo. Up there, waiting. Tap it, parce: ${pesos} of cal.`,
        ],
        limed: 'Cal everywhere. The coops are white, the hens are white, I\'m white. The gallinazo flew off to find a dirtier farm.',
        limedFailed: 'Cal everywhere, and the gallinazo is still up there. It knows something I don\'t.',
        broke: (pesos) => `Cal costs ${pesos}, and the cash box doesn't have it.`,
        first: 'Some hens are sick, parce. Grey, wobbling, not laying: gripe aviar, or Newcastle. It spreads from hen to hen. Tap a sick one to cull her before she passes it on. Yes, really. I\'m sorry.',
        outbreak: (n) => `${n === 1 ? 'A hen is' : `${n} hens are`} sick. Grey and wobbling. Tap them before it spreads.`,
        fizzled: 'The gallinazo came down, looked at the vaccinated hens and left. Nothing for it here.',
        culled: ['Culled. Into the fire.', 'Lo siento, mija.', 'One less to spread it.', 'Sacrificada.'],
        died: ['✝', 'q.e.p.d.', '🔥'],
        over: (dead, culled) => (dead + culled
            ? `It's over. ${dead + culled} ${dead + culled === 1 ? 'hen' : 'hens'} gone${culled ? `, ${culled} of them by my own hand` : ''}. We burned them behind the house. The smoke went on all evening.`
            : 'It\'s over. Nobody died. I don\'t believe it either.'),
        vet: (n, pesos) => `The vet came back and vaccinated ${n} new ${n === 1 ? 'hen' : 'hens'}: ${pesos}.`,
        vetFloat: '💉',
        tip: 'It\'ll come back, parce, and it\'ll be the same unless they\'re vaccinated. The real vacuna is under Defence: the one for the hens.',
    },
    // La escopeta (main.js).
    escopeta: {
        name: 'La escopeta del abuelo',
        desc: 'My abuelo\'s old shotgun, from the wardrobe, with a box of 5 cartuchos (shells). Aim and shoot, any time. Shotguns spread, parce: mind the hens. And the family.',
        shells: (n) => `Cartuchos ×${n}`,
        shellsDesc: (have) => `Shells for la escopeta, a box at a time. ${have ? `${have} in the drawer.` : 'The drawer is empty.'}`,
        bought: 'My abuelo\'s escopeta. It smells of oil and old arguments. I\'ll buy shells.',
        aim: '¡Apunte… y dispare! Aim… and fire! Tap where to shoot.',
        noShells: 'No shells, parce, and no money for a box. Cartuchos are in the shop, under Defence.',
        buyShells: (n, price) => `No shells, parce. A box of ${n} cartuchos for ${price}?`,
        buyYes: 'Buy them',
        buyNo: 'Not now',
        bang: '¡PUM!',
        miss: ['Missed. The monte laughs at us.', 'Nothing. I need glasses. New glasses.', 'Pellets everywhere except where they should be.'],
        killed: {
            fox: ['¡Le di! One zorro less. The others will think twice.', 'Got the zorro. The hens will eat well. Don\'t look.'],
            chucha: ['¡Chao, chucha! The yard smells better already.', 'One shot, one chucha. My abuelo would be proud.'],
        },
        vacuna: 'Down on the road, sunglasses and all. Nobody\'s coming for the hens. Nobody saw anything, parce. Right?',
        gallinazo: '¡Pum! The gallinazo came down in the yard like a wet umbrella. My abuela would cross herself. Whatever it smelled went down with it.',
        gallinazoSick: '¡Pum! The gallinazo came down in the yard. It didn\'t help: it already knew. The hens are coughing.',
        hen: (n) => (n === 1 ? '¡No, no, no! I hit a hen. Forgive me, mija.' : `¡Juemadre! ${n} hens caught the pellets. I'll light the candles.`),
        neighbour: (name) => `¡AY! I hit ${name}! Birdshot, in the… she'll live. She ran off screaming. This won't end well.`,
        nephew: (names) => `¡NO! ${names.join(' and ')}… dead. In the yard. With the hens looking. My sister is going to kill me.`,
        chick: (n) => (n === 1 ? 'A pollito. I shot a pollito. That\'s it, I\'m going to hell.' : `${n} pollitos in one shot. The incubator hums like nothing happened.`),
        pet: (names) => `¡${names.join(' y ')}! Shot, guarding the hens. The shop sells another one. It won't be the same.`,
        // A vehicle on the road blown up, by kind (the first one, if a fireball set off another).
        vehicle: {
            chiva: 'The chiva went up like the fireworks on New Year\'s. Sacks, plantains, a chicken in the air. The passengers… let\'s not talk about the passengers.',
            tienda: 'Don Chepe\'s tricycle went up in a cloud of egg cartons. Don Chepe walked off with his hat smoking. The tienda won\'t buy from us again. Or say hello.',
            super: 'The súper\'s truck exploded. A whole fridge of yoghurt raining down on the road. Their lawyers will call. Their buyer won\'t.',
            liquido: 'The tanker blew up and it rained liquid egg over half the vereda. Omelette for everyone. La planta has torn up the contract.',
            carniceria: 'Don Aurelio\'s motocarro went up in a ball of fire and frozen pollos. It smelled like a barbecue for an hour. The carnicería buys from someone else now.',
            frigorifico: 'The frigorífico\'s truck blew up and it snowed bandejas over the road. The dogs of the vereda will remember this day. The contract won\'t survive it.',
        },
        robot: 'Pellets in the Recogetrón. Sparks, smoke, a sad beep. It\'s not picking anything up until it\'s fixed: in the shop, under Helpers.',
        repaired: 'The cousin welded the holes shut. The Recogetrón beeps again. Mostly happily.',
        broken: 'Shot. Not working.',
        repair: 'Repair',
        family: {
            // The sobrino has no name of his own: to his mother he's "Mijito".
            here: (names, pesos) => `My sister at the gate, all in black. "¡${names.map((n) => (n === 'El sobrino' ? 'Mijito' : n)).join(' y ')}! My boy${names.length > 1 ? 's' : ''}!" She wants ${pesos} for the funeral, the flowers and the mariachis.`,
            pay: (pesos) => `Pay the funeral: ${pesos}`,
            refuse: 'No pago: refuse',
            paid: (pesos) => `${pesos} for the funeral. She took it without looking at me. Christmas is going to be awkward.`,
            took: (pesos) => `She went straight to the coffee tin and took ${pesos}. "¡Y la corona, desgraciado!" The wreath too, you wretch. Fair.`,
            // After the sicarios: she doesn't blame David, she asks for a colecta toward the funeral.
            colecta: (names, pesos) => `My sister at the gate, all in black, her eyes red. "They shot ${names.map((n) => (n === 'El sobrino' ? 'mijito' : n)).join(' y ')} from a moto, hermano. On your road." She's collecting for the funeral: whatever you can, ${pesos} would cover the flowers.`,
            give: (pesos) => `Give ${pesos}`,
            decline: 'Not now',
            gave: (pesos) => `${pesos} for the colecta. She hugged me. She smelled of candles. I'm going to the funeral; Don Efraín is coming, armed.`,
            declined: 'She nodded and walked back down the road without a word. That was worse than the coffee tin.',
        },
        police: {
            here: (pesos) => `A policeman at the gate. "Buenas. A neighbour says she was shot from this finca." The fine: ${pesos}.`,
            captain: (pesos) => `The policeman is back, with his captain. "We heard about the mordida." The bribe. The fine is now ${pesos}, and nobody's smiling.`,
            fine: (pesos) => `Multa, the fine: ${pesos}`,
            bribe: (pesos) => `Mordida, a bribe: ${pesos}`,
            paid: (pesos) => `Paid the fine: ${pesos}. With a receipt and everything.`,
            bribed: (pesos) => `${pesos} in a folded newspaper. "Aquí no pasó nada": nothing happened here. Let's hope.`,
            // After a blown-up vehicle, by kind.
            vehicle: {
                chiva: (pesos) => `The police at the gate, sweating. "The chiva to the plaza blew up in front of this finca. With people on it." The fine: ${pesos}.`,
                tienda: (pesos) => `The police at the gate. "Don Chepe's tricycle blew up in front of this finca. With Don Chepe on it. He's fine. The tricycle isn't." The fine: ${pesos}.`,
                super: (pesos) => `The police at the gate, with a man in a tie from the súper. "Their truck blew up in front of this finca." The fine: ${pesos}.`,
                liquido: (pesos) => `The police at the gate, egg in their hair. "The plant's tanker blew up in front of this finca. The whole road is an omelette." The fine: ${pesos}.`,
                carniceria: (pesos) => `The police at the gate, chewing. "The butcher's motocarro blew up in front of this finca. We found him in the ditch, alive, holding a chicken." The fine: ${pesos}.`,
                frigorifico: (pesos) => `The police at the gate, with frost on their boots. "A refrigerated truck blew up in front of this finca. Every dog in the vereda is fat now." The fine: ${pesos}.`,
            },
            ignored: (pesos) => `He got tired of waiting and wrote the fine anyway: ${pesos}, straight from the coffee tin.`,
            // After a shot official, by who it was: the captain comes himself.
            why: {
                inspector: (pesos) => `The police captain at the gate, hat in his hands. "An inspector de sanidad was shot on the road to your planta, don David. A public servant." No mordida for that. The fine: ${pesos}.`,
                ladron: (pesos) => `A policeman at the gate. "A man was shot at your planta, don David. Yes, we know he was stealing. Still." The fine: ${pesos}.`,
                gallero: (pesos) => `A policeman at the gate, out of breath from the hill. "A gallero was shot at your gallera, don David, in front of forty witnesses. Forty-one: one was my cousin." The fine: ${pesos}.`,
                vegano: (pesos) => `The police captain at the gate, a news van behind him. "Half the country has seen the video, don David. Half the country wants you in jail. The other half wants your recipe." No mordida, with the cameras on. The fine: ${pesos}.`,
            },
        },
    },
    guard: {
        bought: 'Don Efraín climbed the tower, saluted the hens and squinted down his rifle\'s iron sights. "Nobody touches this finca, patrón." His glasses stayed in his pocket.',
        meta: (wage, gun) => `Wage: ${wage} every 5 minutes · ${gun}`,
        // His gun on the meta line: name, and how often it hits (`burst` rounds a go).
        gun: (name, hits, burst) => `${name}: hits ${hits} in 10${burst > 1 ? `, ${burst} rounds a go` : ''}`,
        gunsTitle: 'His rifle',
        gunNow: (name) => `He has: ${name}`,
        gunBought: {
            laser: 'Don Efraín taped the laser to the barrel and spent ten minutes pointing it at the hens. "Calibrating, patrón."',
            semi: 'Don Efraín held the rifle like a baby. "Ay, patrón. Now we\'re talking." He fired three rounds into the monte to try it. Something screamed.',
        },
        asleep: (wage) => `Asleep: unpaid. He wakes up when there's ${wage}`,
        ordersBtn: 'Orders & gun',
        orders: {
            title: 'Don Efraín\'s orders',
            meta: (mode) => (mode === 'shoot' ? 'Orders: shoot first' : 'Orders: wait for David'),
            wait: { name: 'Wait for me', desc: 'Zorros and chuchas, always. A vacuna man only after I say no: I decide, pay or refuse.' },
            shoot: { name: 'Shoot first', desc: 'Zorros, chuchas, and any vacuna man on the road, before he reaches the gate. Nobody asks for anything. Nobody pays anything.' },
            on: '✓ Orders',
            pick: 'Give order',
            given: {
                wait: '"Entendido, patrón. I wait for your word." He sounded disappointed.',
                shoot: '"Entendido, patrón." He took his glasses out, looked at them, and put them back in his pocket.',
            },
        },
        paid: (pesos) => `−${pesos} 💂`,
        sleeps: (wage) => `No money for Don Efraín's wage (${wage}). He says he'll guard "with his eyes closed". Literally: he's asleep in the tower.`,
        wakes: 'Don Efraín got his wage and woke up. He counted it twice.',
        crack: '¡PAH!',
        killed: {
            fox: ['¡Le dio! Don Efraín got the zorro. He wants it noted in his file.', 'One shot, one zorro. Don Efraín blew on the barrel like in the movies.'],
            chucha: ['Don Efraín got the chucha. "Enemy neutralised, patrón."', 'Chucha down. Don Efraín says it was a hard shot. It was standing still.'],
        },
        vacuna: 'Don Efraín put the red dot on the vacuna man\'s back and… down on the road. "Nobody saw anything, patrón." I\'m starting to worry about Don Efraín.',
        vacunaFirst: 'The vacuna man never got to ask. Don Efraín says he was "approaching in a hostile manner". He was walking. My orders, I suppose.',
        missed: {
            fox: 'Don Efraín missed, and the zorro took it personally. It jumped straight in and went for a hen.',
            chucha: 'Don Efraín missed. The chucha grabbed every egg in reach and ran. I think she was laughing.',
            vacuna: 'Don Efraín missed. The vacuna man pulled a pistol and started shooting hens. ¡Al suelo!',
            sicarios: 'Don Efraín missed the moto. "They\'re moving, patrón! In the army they stood still!"',
        },
        shotBack: (n) => `He shot ${n === 1 ? 'a hen' : `${n} hens`} and ran off down the road. Don Efraín says the sun was in his eyes. At least nobody's coming back for more.`,
        hen: (n) => (n === 1 ? 'Don Efraín\'s bullet missed and hit a hen. He says she moved.' : `Don Efraín\'s bullet went through ${n} hens. He says that's a skill.`),
        neighbour: (name) => `Don Efraín missed and hit ${name}! She ran off holding her… she'll live. The police will want a word.`,
        nephew: (names) => `Don Efraín missed and hit ${names.join(' and ')}. "He was in the line of fire, patrón." My sister is going to kill us both.`,
        chick: (n) => (n === 1 ? 'Don Efraín\'s stray bullet got a pollito. He took his cap off.' : `${n} pollitos. One bullet. Don Efraín says it's a record.`),
        pet: (names) => `Don Efraín\'s bullet hit ${names.join(' y ')}. He says from up there they look like zorros.`,
        robot: 'Don Efraín\'s bullet hit the Recogetrón. "It was looking at me funny, patrón."',
    },
    sancochoSure: (n, pesos) => `Sancocho (chicken soup): ${n === 1 ? 'one old hen' : `${n} old hens`} into the pot for ${pesos}? There's no taking it back.`,
    whileAway: (r) => [r.killed ? `While you were out the zorro got ${r.killed} ${r.killed === 1 ? 'hen' : 'hens'}.` : '', r.eaten ? `The chucha ate ${r.eaten} eggs.` : '', r.sick ? `Gripe aviar took ${r.sick === 1 ? 'a hen' : `${r.sick} hens`}.` : ''].filter(Boolean).join(' '),
    feedOrderOpen: 'The agropecuaria will send feed when we run low. The delivery boy wants a tip. Of course he does.',
    feedDelivered: ['🛵 feed!', '🛵 ¡domicilio!', '🛵 delivery!'],
    // The vacation report card (main.js builds the lines from offline.js's report, only the ones that happened).
    away: {
        title: '¡Volví, parce!',
        // `ran` is set when the absence was longer than the farm runs offline (OFFLINE.maxHours).
        trip: (time, trip, ran) => `${time} in ${trip}.${ran ? ` The farm stopped after ${ran}: everybody slept.` : ''} Here's what it did without me:`,
        laid: 'Eggs laid',
        collected: 'Picked up',
        sold: (n) => `Sold ${n} eggs`,
        none: 'none',
        spent: 'The trip (worth it)',
        fines: 'Supermercado fines',
        seized: 'Fiscalía raids on la oficina\'s camioneta',
        spoiled: 'Eggs gone bad',
        hungry: 'The feed ran out',
        killed: (n) => `The zorro got ${n === 1 ? 'a hen' : `${n} hens`}: candles by the fence`,
        eaten: 'Eggs the chucha ate',
        vacuna: 'La vacuna (the family paid)',
        muchachos: 'Los muchachos\' colaboración',
        inspector: 'The health inspector\'s fine (the family paid)',
        freed: (n) => `Vegans freed ${n === 1 ? 'a hen' : `${n} hens`} from the corral`,
        stolen: 'Pieces a meat thief got away with',
        apagon: 'An apagón: pieces that went off in the cold room',
        diesel: 'Diesel for the Planta eléctrica',
        sick: (n) => `Gripe aviar: ${n === 1 ? 'a hen' : `${n} hens`} died. The family burned them`,
        meat: (n) => `Sold ${n} pieces from la planta`,
        almohadas: (n) => `La abuela sold ${n} ${n === '1' ? 'pillow' : 'pillows'}`,
        stopped: 'Visitors the defences stopped',
        net: 'Pesos since you left',
        ok: '¡Hágale!',
    },
    beltOn: '¡La banda! It clanks, it squeaks, and the eggs ride to the basket on their own. I could watch this all day.',
    trayFull: 'A roll-out tray is full, parce: the eggs are rolling into the mud again. Tap the coop to empty it.',
    hungry: '¡Juemadre! The concentrado, the feed, ran out. The hens are scratching for bugs and barely laying. Buy a sack!',
    hungryBroke: (pesos) => `¡Juemadre! The feed ran out, and we can't even pay for a sack. The hens scratch for bugs and lay slowly: pick up every egg and sell it until we have ${pesos} for a sack.`,
    feedGift: (pesos) => `The feed ran out and the cash box is empty, so I called Doña Fanny at the agropecuaria, the feed store. "Ay, mijo, those poor hens. Here, one sack. Pay me never." One sack, free. She won't do it twice, so keep ${pesos} aside for the next one.`,
    feedGiftOk: '¡Dios se lo pague! God bless you, doña!',
    oldAge: [
        'One of the old girls just keeled over. Old age, parce. Not even good for soup now.',
        'Another old hen dropped dead in the yard. The others are already pecking at her. Así es el campo.',
        'Se nos fue una viejita: we lost an old girl. We should have retired her while she was still worth something.',
        'An old hen lay down and didn\'t get up. The flock didn\'t even wait for the body to cool.',
    ],
    oldAgeFloat: ['q.e.p.d.', 'RIP', '✝'],
    spoiled: 'An egg went bad in the sun, parce. Eggs on the ground last a minute, and when time runs faster they go bad faster. Pick them up!',
    speedUp: '¡Hágale, más rápido! Hens lay faster, buyers come faster… and eggs on the ground go bad faster too.',
    yardFull: 'The yard is full of eggs, parce. Pick them up before something else does.',
    golden: '¡Uy! A golden egg! Worth 25 eggs. Don\'t tell the neighbours.',
    soldNothing: (name) => `Nothing to sell. ${name} looks at your empty basket. You look back.`,
    nobodyHere: 'Nobody at the gate. You wave the basket at the road. A dog looks back.',
    sold: (n, name, pesos) => `Sold ${n} eggs to ${name}: ${pesos} pesos. ¡Bacano!`,
    buyerHere: ['¿Hay huevitos?', '¡Buenas, vecino!', '¿Fiado no?', 'Quiubo pues…'],
    buyerLeft: (name) => `${name} left with an empty bag. Now the whole vereda will know.`,
    basketFull: 'The basket is full, parce. Sell some eggs, or get something bigger: tap the basket by the house.',
    basketInfo: (eggs, cap, minutes) => `${eggs}/${cap} eggs · they keep ${minutes} min`,
    panelOpen: 'Open ›', // a shop row's button to its thing's panel
    // What a locked coop row needs (ui.js): room for a new one, a big slot for a galpón.
    coopNeeds: {
        room: (area) => `No room left: needs ${area}, which has more coop slots`,
        full: 'No room left: every slot has a coop. Upgrade them instead',
        bigSlot: (area) => `Needs a big slot: buy ${area}, where all slots are big`,
        bigSlotOwned: (area) => `Needs a big slot: only ${area} has them. Make a galpón of a coop there`,
    },
    // The next level in a panel, when there is none.
    biggest: {
        name: 'Nothing bigger',
        incubator: 'The biggest hatchery in the vereda. The peeping can be heard from the road.',
        basket: 'Nobody sells anything colder. Two thousand eggs, humming in the dark.',
    },
    // A worker's panel (tap him on the farm, or his button under Helpers): his perks.
    perks: {
        open: 'Perks ›',
        count: (n, of) => `Perks: ${n} of ${of} · tap him on the farm too`,
        family: (primos, n) => `Whatever he learns, ${primos} learn too (${n} hired).`,
        repairName: 'Fix the Recogetrón',
    },
    basketUp: (name, cap) => `A ${name}! Room for ${cap} eggs. Look at us, so organised.`,
    hired: {
        sobrino: '¡Llegó mi sobrino! He\'ll pick up the eggs. When he\'s not on his phone. Ahorita.',
        robot: '¡El Recogetrón 3000! My cousin swears it only caught fire once. Stand back.',
        primo: (name) => `¡Llegó ${name}! Another nephew. He brought his own charger. That's a good sign. I think.`,
    },
    perk: {
        almuerzo: 'A corrientazo with soup and juice. Look at him go. Well. Walk.',
        puerta: 'Now he talks to the neighbours. Mostly about his phone.',
        datos: 'I cut his phone plan. He is not talking to me. More eggs, though.',
        aceite: 'Oiled. It squeaks in a lower key now.',
        balde: 'A bucket! He swings it like a handbag. Not one egg broken. Yet.',
        pinza: 'Two grippers. It picks up an egg with one and waves at me with the other. I think it\'s waving.',
        taser: 'My brother lent the boys his taser from the mall. "Only for the zorro," I said. They zapped a mango to test it. The mango is fine. I think.',
    },
    // El taser de papá at the fence (taser.js, main.js): `name` is the boy who zapped.
    taser: {
        zapped: {
            fox: [(name) => `¡Tssssk! ${name} zapped the zorro. It went stiff, fell over, got up and walked home smoking.`, (name) => `${name} and the taser: one zorro, zero chances. It ran off with its fur standing up.`],
            chucha: [(name) => `¡Tssssk! ${name} zapped the chucha. She played dead. Then she was dead for real, for a bit. Then she left.`, (name) => `${name} zapped the chucha. The smell is worse now. But she's gone.`],
        },
        self: (name) => `${name} zapped himself. He's lying in the yard, twitching. He says he's fine. He says it very fast.`,
        hen: (name) => `${name} zapped a hen instead. Pollo a la brasa, in the yard, at noon. And the zorro got in while he said sorry.`,
        henGold: (name) => `${name} zapped a hen. She stood there, every feather straight up… and laid a golden egg. On the spot. Science.`,
        pet: (name, pet) => `${name} zapped ${pet}. ${pet} is under the house and isn't coming out. Not for us, not for any zorro.`,
        petBack: (pet) => `${pet} came out from under the house. Forgiven. Not forgotten.`,
        robot: (name) => `${name} zapped the Recogetrón. Now it's going twice as fast and smoking. That can't last.`,
        robotDone: 'The Recogetrón: sparks, a bang, a smell of burnt cable. It\'s not moving. A repair, under Helpers.',
        float: { zapped: '⚡ ¡tsssk!', self: '⚡ ¡ayyy!', hen: '⚡ ¡pío!', pet: '⚡ ¡caí!', robot: '⚡ ¡bzzt!' },
        sulking: 'sulking under the house',
    },
    channelOpen: {
        tienda: 'Don Chepe will take eggs for the tienda. "¿Fiado? On credit? Claro, vecino, I pay you next week." Hmm.',
        chiva: 'The chiva will stop at our gate! Eggs to the plaza, between the plantains and somebody\'s goat.',
        super: 'A contract with the supermercado, the supermarket! 300 eggs every 3 minutes, sharp. They have lawyers, parce.',
        liquido: 'We sell to the huevo líquido plant now. A steel tanker, a hose, and our eggs come out the other end as "producto". Don\'t ask what else goes in.',
        carniceria: 'Don Aurelio\'s carnicería will buy what la planta makes. He came to look, smelled the stump, and said "fresh". That\'s the word he chose.',
        frigorifico: 'The frigorífico signed! Our pollo goes to supermarkets, schools and a fast-food chain. Children will eat our hens. Our hens, parce.',
    },
    // A meat buyer took la planta's pieces (`what`: the product's name, plural).
    meatSold: {
        carniceria: (n, what, pesos) => `Don Aurelio took ${n} ${what}: ${pesos}. He paid in cash and didn't look me in the eye.`,
        frigorifico: (n, what, pesos) => `The frigorífico loaded ${n} ${what}: ${pesos}. Cold chain, cold truck, cold money.`,
    },
    meatEmpty: (name) => `${name} came for meat and left with nothing. La planta needs hens, parce.`,
    // La planta de beneficio (planta.js, the panel in ui.js).
    planta: {
        bought: [
            'A stump, a machete and a blue tarp: la planta de beneficio. To beneficiar a hen is to kill her. She benefits. I\'m told. Tap it to send it hens.',
            'The desplumadora! A drum with rubber fingers: a hen goes in, a pollo comes out, the feathers go everywhere. The neighbours think it snowed.',
            'A real line, parce, with a cold room. Shackles, a scalding tank, a knife that doesn\'t get tired. I wear a white coat now. It doesn\'t stay white.',
            'Salchichón de la Casa. Everything goes in: the old ones, the dead ones, the zorros I shoot. Nobody asks what\'s in salchichón. Nobody.',
            'Nuggets Pollito Feliz, with a smiling chicken on the box. A box sells for more than a broiler costs: buy a pollo de engorde, beneficiar a pollo de engorde. My abuela would cry.',
        ],
        on: 'On',
        off: 'Off',
        autoOn: 'From now on the old hens walk to la planta on their own. La incubadora fills their seats. Nobody has to decide anything. That\'s the trick.',
        autoOff: 'The old hens stay. For now.',
        sent: (n) => (n === 1 ? 'One hen walks off to la planta. She looked back once.' : `${n} hens walk off to la planta in a line. They think it's a new coop.`),
        firstAuto: (n) => `${n === 1 ? 'An old hen' : `${n} old hens`} just walked off to la planta on their own. Like they knew.`,
        firstBody: 'Into the salchichón with the body. Waste not, parce. Que descanse.',
        full: (what) => `La planta's storage is full of ${what}: it stopped. We need more meat buyers, or a bigger planta.`,
        info: (queue, stock, store, what) => `In the corral: ${queue} ${queue === 1 ? 'hen' : 'hens'} · storage: ${stock}/${store} ${what}`,
        each: (pesos) => `A hen sent now makes a piece worth ${pesos}`,
        engorde: (n) => `${n} pollos de engorde off the truck and into the corral. They're so heavy they can barely walk there.`,
        engordeMeta: (piece, cost) => `A piece sells for ${piece}; a broiler costs ${cost}`,
        open: 'La planta ›',
        none: 'No hens to spare: David keeps the last one.',
        // Down (the almohadas, live plucking, the ruanas).
        plumas: (n, max) => `Feathers in the shed: ${n}/${max} handfuls`,
        plumasIdle: (n, max) => `Feathers in the shed: ${n}/${max} handfuls. Nobody wants them. Yet.`,
        almohadasBought: 'La abuela is sewing pillows from the feathers: "Almohadas Sueño Divino, plumas de ganso". I asked her, "¿de ganso, abuela?" She said, "¿Y quién va a revisar, mijo?"',
        almohadasMeta: (n, pesos) => `Pillows sold: ${n}, for ${pesos}`,
        desplumeOn: 'I pluck them in the yard now. Alive. They scream, then they forget. Then I pluck them again. They don\'t lay much, naked. Who would.',
        desplumeOff: 'No more plucking. The feathers grow back. The hens look at me like they remember.',
        desplumeFirst: 'Look at them shiver, parce. Naked hens don\'t lay. La abuela says she can knit something. She also says I\'m going to hell.',
        ruanasBought: 'Every naked hen in a tiny ruana, red and mustard stripes. They lay like before. La abuela hasn\'t said a word to me since. She keeps knitting.',
        sealed: (time) => `SELLADO: closed by the inspector, ${time} left`,
    },
    // La gallera on El Monte (gallera.js, main.js, ui.js).
    gallera: {
        bought: [
            'A ring of planks in the monte, sand inside: la gallera, a cockfighting pit. And our first gallo fino, Pichirilo. He has never lost. He has never fought. When a gallero comes up the hill, tap la gallera and bet.',
            'Bleachers and a zinc roof. The real galleros came up the hill the same night, with real money and pistols in their belts. Nobody takes them off. Nobody asks.',
            'El Coliseo Gallístico El Espolón: floodlights, a sound system, the alcalde in the front row. On Saturdays the whole pueblo comes up. On Sundays they go to mass.',
        ],
        open: 'La gallera ›',
        info: (n, cages, won, fights, net) => `Gallos: ${n}/${cages}${fights ? ` · fights won: ${won} of ${fights} · ${net}` : ''}`,
        fightName: '¡Pelea!',
        matchup: (rival, mine) => `${rival.gallero} brought ${rival.name}, fuerza ${rival.fuerza}. Your ${mine.name} goes in: fuerza ${mine.fuerza}${mine.wins ? `, ${mine.wins} ${mine.wins === 1 ? 'win' : 'wins'}` : ''}. The loser dies.`,
        chance: (pct, pays, time) => `Your chance: ${pct}% · a win pays the bet back plus ${pays}% · he waits ${time}`,
        betTitle: (bet, total) => `Bet ${bet}: a win pays ${total}`,
        noRival: 'No gallero in the pit. One comes up the hill now and then, while you\'re here.',
        noGallos: (rival) => `${rival.gallero} is here with ${rival.name}, and the cages are empty. Buy a gallo.`,
        allResting: (rival, time) => `${rival.gallero} is here with ${rival.name}, but your gallos are licking their wounds. The first is ready in ${time}.`,
        fighting: (mine, rival, bet) => `${mine} and ${rival} are in the pit, ${bet} on it. The crowd is on its feet.`,
        galloName: 'Gallo fino',
        galloDesc: 'A fighting rooster from the criadero down the road: comb cut off, legs like a dancer, a stare like a tax inspector. The better the gallera, the better the gallos it gets.',
        gallo: (name, fuerza, wins, rest, guard, poisoned) => `${name} ${fuerza}${wins ? ` (${wins}W)` : ''}${guard ? ' 🛡️' : rest ? ` 🩹${rest}` : ''}${poisoned ? ' 🧪' : ''}`,
        empty: 'The cages are empty',
        galloBought: (name, fuerza) => `A new gallo for the cages: ${name}, fuerza ${fuerza}. He tried to kill me on the way up the hill. Good sign.`,
        espuelas: {
            carey: 'Espuelas de carey on every gallo, turtle shell filed to a point. The crowd sees a gallo. The rival sees God.',
            navajas: 'Navajas: two centimetres of steel taped to each leg. The fights are short now. Don Efraín says in the army they had rules for this. Then he bet on Pichirilo.',
        },
        rivalFirst: (gallero, rival, fuerza) => `${gallero} came up the hill with ${rival} under his arm, fuerza ${fuerza}: ¡hay pelea! Tap la gallera to bet. The fights are matched, casadas, so the fuerzas are close; the espuelas are where we win.`,
        rivalCame: (gallero, rival, fuerza) => `¡Hay pelea! ${gallero} is at la gallera with ${rival}, fuerza ${fuerza}.`,
        rivalLeft: (gallero) => `${gallero} got tired of waiting and took his gallo home. "¿Miedo, David?"`,
        won: (mine, rival, pesos, wins) => `¡GANÓ ${mine.toUpperCase()}! ${rival} is dead in the sand, and the crowd pays up: +${pesos}.${wins === 5 ? ` Five wins: ${mine} is a campeón now.` : ''}`,
        lost: (mine, rival, pesos, planta) => `${rival} killed ${mine}. ${pesos} gone, and ${planta ? `${mine} goes down the hill to la planta, in a sack.` : 'sancocho de gallo tonight.'}`,
        guardOn: (name) => `${name} is out in the yard now, strutting along the fence like he owns it. The hens give him room.`,
        guardOff: (name) => `${name} is back in his cage. He wants to fight something with money on it.`,
        guardMeta: (name) => `${name} is guarding the yard`,
        guardWho: (name) => `${name} would go`,
        guardNone: (wins) => `Needs a campeón: a gallo with ${wins} wins`,
        guardSend: 'Send him',
        guardBack: 'To the cage',
        sneak: (gallero) => `${gallero} stopped at your cages. With a little bottle. Tap him, ¡rápido!`,
        sneakFirst: (gallero) => `Wait. ${gallero} stopped at our cages on his way up, with a little bottle in his hand. Galleros poison each other\'s gallos, parce: tap him before he's done!`,
        sneakBet: (gallero) => `${gallero} stopped at your cages on his way up. With a little bottle. No bets until he's at the pit.`,
        walking: (gallero, rival) => `${gallero} is walking up to the pit with ${rival}. Bets when he's there.`,
        caught: (gallero) => `¡Pillado! ${gallero} says he was "just admiring the plumage". He took his gallo and went down the hill, cursing.`,
        caughtBrayan: (gallero) => `Brayan caught ${gallero} at the cages with a little bottle. He said it was holy water. He went down the hill fast.`,
        poured: (gallero) => `${gallero} strolled on to the pit, whistling. I don't like that whistle.`,
        poisonedLost: (mine) => `${mine} was foaming at the beak before the first pass. Poison. That hijueputa did something to the water.`,
        poisonedWon: (mine) => `${mine} won with poison in him! He staggered, he foamed, he killed. A campeón.`,
        cuidadorBought: 'Brayan moved his sack next to the cages. He says nobody gets past him. He\'s asleep already.',
        cuidadorMeta: (n) => (n ? `Caught ${n} at the cages` : 'Sleeping by the cages'),
        shot: (gallero) => `${gallero} is dead by the pit, and his gallo walked off into the monte. The crowd saw everything. Somebody already called the police.`,
        firstLoss: 'He fought well, parce. Que descanse. In la planta he\'s worth something, at least. That\'s more than most of us.',
    },
    // El inspector de sanidad at la planta (potrero.js, main.js).
    inspector: {
        coming: 'A man in a white coat with a clipboard is walking up to la planta. El inspector de sanidad. Of course he is.',
        // What he finds, by la planta's level.
        found: [
            'Blood on the stump, flies on the blood, and the machete has never met soap.',
            'Feathers in the drum, feathers in the drain, feathers in his coffee.',
            'The scalding tank is barely warm, and the knife has rust on it.',
            'A tail in the salchichón. A zorro\'s tail. He held it up so I could see.',
            'The smiling chicken on the box is misleading, he says. Also, a feather in a nugget.',
        ],
        // `stamp`: what gave the fake carné away, if it was on the wall (`caught`).
        here: (found, pesos, stamp) => `"Buenas, don David. Inspección sanitaria." He looked around and wrote for a long time. "${found}" ${stamp}The fine: ${pesos}. Or he seals la planta.`,
        boss: (pesos, stamp) => `The inspector is back, with his jefe. "We heard about the mordida." ${stamp}The jefe takes no mordida. The fine: ${pesos}. Or the seal.`,
        passed: [
            '"Todo en orden, don David." He signed, he left. I don\'t know what he saw. I\'m not asking.',
            'The inspector looked, sniffed, signed. "Aceptable." That\'s the best review la planta will ever get.',
        ],
        // His jefe setting off up the road, after a mordida.
        bossComing: 'The inspector again, and this time he brought his jefe. Somebody talked about the mordida, parce.',
        bossCarne: 'He knows a fake when he sees one. The carné, into the drawer, quick!',
        // David's fake carné (PLANTA.carne): passed with it on the wall.
        passedCarne: [
            'The inspector read my carné, all four stamps. "Todo en regla, don David." He didn\'t look at the floor. Thank you, cousin.',
            'He asked for the carné, I pointed at the wall, he signed. A ten-hour course, parce, and I didn\'t miss one hour of it. There weren\'t any.',
        ],
        // Failed with it on the wall: he looked at it too.
        caught: [
            '"And this stamp, don David, says Alcaldía de Macondo."',
            '"And this carné expires on the 31st of February."',
            '"And in the photo on this carné you\'re making your first communion."',
            '"And this stamp, don David. This is a potato."',
        ],
        hintCarne: 'A Carné de manipulación de alimentos would make him kinder: it\'s in la planta\'s panel.',
        boughtCarne: 'I\'m a certified food handler, parce! My cousin at the papelería says the exam went very well. It hangs where the inspector can see it. Not too often, or he\'ll start reading it.',
        carneUp: 'Back on the wall. A little crooked, like the real ones.',
        carneDown: 'Into the drawer, under the machete. What carné?',
        on: '✓ On the wall',
        off: 'In the drawer',
        // His mood, by the visits in a row he has seen it.
        mood: ['He hasn\'t seen it lately.', 'He read the stamps last time.', 'He took a photo of it last time.', 'He asked for my cousin\'s name last time.'],
        metaUp: (mood, times) => `${mood} If he fails la planta: the fine ×${times}`,
        metaDown: (seen) => (seen ? 'One visit without seeing it and he forgets about it.' : 'He has forgotten about it.'),
        metaSaved: (n) => ` · Inspections it saved: ${n}`,
        fine: (pesos) => `Pagar la multa: ${pesos}`,
        bribe: (pesos) => `Mordida: ${pesos}`,
        seal: 'Que la selle: let him seal it',
        paid: (pesos) => `Paid the fine: ${pesos}. He gave me a receipt and a pamphlet on handwashing.`,
        bribed: (pesos) => `${pesos} under the clipboard. "I see no feathers, don David." Let's hope his jefe doesn't either.`,
        sealed: (time) => `He taped la planta shut: SELLADO. ${time} without killing anything. The hens in the corral don't know how lucky they are.`,
        ignored: (time) => `He got tired of waiting and taped la planta shut: SELLADO, for ${time}. Silence is a no, apparently.`,
        reopened: 'The seal is off. La planta is back to work. The hens in the corral had a nice few minutes.',
        sealedSale: (name) => `${name} came for meat, saw the SELLADO tape and drove off. Nobody buys from a sealed planta.`,
        shot: 'I shot the inspector de sanidad. Clipboard and all. That\'s one inspection la planta passed. The police will want a word.',
    },
    // Los ladrones de carne at the cold room (potrero.js, main.js).
    ladron: {
        warnFirst: 'Somebody in a hoodie behind la planta\'s fence. A meat thief: they\'re after the cold room. Tap him before he gets in! A Candado on the door would help: it\'s in la planta\'s panel.',
        warn: ['A hoodie behind la planta\'s fence again. Tap him!', 'Meat thief at the back fence, parce. Tap him!', 'Somebody\'s eyeing the cold room. Tap him before he jumps!'],
        locked: 'He got to the cold room, rattled the Candado, swore at it and ran. Best 3 millones I ever spent.',
        shooed: ['¡Fuera, ladrón! He ran off with nothing but his hoodie.', 'He jumped back over the fence like a zorro. Empty-handed.'],
        dropped: (n) => `He dropped the sack and ran! ${n} pieces back in the cold room, a bit dusty. Nobody will know.`,
        gone: (n, pesos) => `He got away with a sack of ${n} pieces. ${pesos} of meat, over the fence, gone. They'll be on sale in the plaza tomorrow, cheaper than ours.`,
        goneCandado: (n, pesos) => `He got away with a sack of ${n} pieces: ${pesos}. A Candado on the cold room door would stop most of them: it's in la planta's panel.`,
        shot: 'I shot the meat thief. Hoodie and all. The sack is back in the cold room. The police will come, thief or no thief.',
        bought: 'A padlock on the cold room door, a chain through the handles. Let them try now.',
        meta: (n) => (n ? `Thieves it stopped: ${n}` : 'Nobody has tried it yet'),
    },
    // Los sicarios en moto (sicarios.js, main.js).
    sicarios: {
        comingFirst: (gallero) => `A moto on the road, two men, black helmets. The one on the back has his hand in his jacket. Sicarios, parce. ${gallero ? `${gallero} didn't take his loss at la gallera well.` : 'Somebody at la gallera didn\'t take a loss well.'} The hens! Don Efraín, la escopeta, anything!`,
        coming: ['Sicarios! A moto with a parrillero, coming along the road. The hens!', 'That moto again. Two men, black helmets. ¡Al suelo!', 'Moto with a parrillero on the road. Don Efraín, ¡despierte!'],
        gone: (n) => `They shot ${n === 1 ? 'a hen' : `${n} hens`} and roared off down the road. Nobody saw anything. Nobody ever sees anything.`,
        goneNone: 'They shot at the yard and missed everything, and roared off. The speed bumps, parce: he couldn\'t aim.',
        stopped: 'The police stopped a moto with a parrillero at the checkpoint by the pueblo: Ley del parrillero. Two pistols. They let them go, but they turned back.',
        parrillero: (pesos) => `¡Le dio! The parrillero is down on the road, and the driver gunned it out of here alone. In the dead man's jacket: ${pesos} and a photo of our house. I don't want to think about that photo.`,
        driver: 'The driver is down and the moto went into the ditch. If the parrillero was still on it, he isn\'t now.',
        crashed: (pesos) => `The moto went down with both of them. Don Efraín says he's "done this before". In a jacket: ${pesos}. I'm going to need a tinto.`,
        blown: (pesos) => `La escopeta hit the moto's tank and it went up with both of them. ¡BUUUM! In what was left of a jacket: ${pesos}. The police came, looked, said "ajuste de cuentas", score-settling, and left.`,
        nephew: (name) => `They shot ${name === 'El sobrino' ? 'the sobrino' : name}. From the moto, like he was a hen. The police came later, took a statement, and left. My sister is going to come.`,
        neighbour: (name) => `They shot at ${name} on the road! She ran, bleeding from the arm. She'll live. She won't come for eggs for a while. The police took a statement and left.`,
        backAtTower: 'The parrillero is shooting at the tower! Don Efraín ducked. He\'s shouting things about the army.',
        away: (n) => `Sicarios on a moto shot ${n === 1 ? 'a hen' : `${n} hens`}`,
    },
    // La oficina: its letters, the deal, the camioneta and la ruleta rusa (oficina.js, main.js).
    oficina: {
        coming: 'A kid on a bicycle, pedalling up the road with an envelope in his teeth. Nobody sends letters anymore. Except some people.',
        shotMessenger: 'I shot the kid on the bicycle. The envelope was in his backpack. It has a bit of him on it now. And it was addressed to me.',
        shotMessengerHome: 'I shot the kid on the bicycle, on his way home. He had already delivered. His backpack had a sandwich in it. I don\'t know why I did that.',
        letter: [
            (pesos, n) => `A letter, typed, on good paper:\n\n"Estimado don David: ${n} of our employees went to your farm and did not come home. Their families are asking. An indemnización of ${pesos} would close the matter. Atentamente, La Oficina."`,
            (pesos, n) => `Another envelope. Inside, a funeral card: "La familia invites you to the funeral of DON DAVID", my name, in gold letters, the date left blank. On the back, in pen: "${n} more. ${pesos} and we forget about the date."`,
            (_, n) => `A thick envelope, perfumed. A handwritten card:\n\n"Don David: a man who can lose ${n} of my boys and still sell eggs is a man I can do business with. Come to the finca on Sunday. We'll talk about eggs. — El Patrón."\n\nWe both know it isn't about eggs.`,
        ],
        pay: (pesos) => `Pagar ${pesos}`,
        ignore: 'Romperla: tear it up',
        accept: 'Ir a la finca: talk business',
        refuse: 'No, gracias',
        paid: (pesos) => `I sent ${pesos} back with the kid, in a shoebox. The matter is closed. For now.`,
        broke: (pesos) => `They want ${pesos} and the cash box doesn't have it.`,
        ignored: 'I tore it up and put it in the stove. That felt good for about a minute.',
        sufragioIgnored: 'I burned the funeral card too. Since then the vacuna comes twice as often and asks twice as much. The men don\'t smile anymore.',
        deal: 'I went to the finca. A swimming pool, a hippo, gold everywhere. El patrón buys our eggs now, at ten times the price, and nobody asks why a farm sells that many eggs. The vacuna won\'t come again. We\'re family now, he says.',
        lavadoSold: (n, pesos) => `La oficina's camioneta took ${n} eggs and left ${pesos}. Clean as a whistle.`,
        lavadoEmpty: 'La oficina\'s camioneta came, and the basket was empty. The driver wrote something in a little notebook. I don\'t like little notebooks.',
        raid: (pesos) => `¡Allanamiento! The Fiscalía followed the camioneta: men in vests, dogs, a helicopter. They counted the eggs, counted the money, and seized ${pesos}. "Extinción de dominio, don David." El patrón sends his regards.`,
        blown: 'I blew up la oficina\'s camioneta. With their money in it. And their driver. Two men in a Toyota came to the gate ten minutes later and asked me, very politely, to get in.',
        taken: 'Two men in a Toyota came to the gate and asked me, very politely, to get in. Nobody refuses el patrón twice.',
        // La ruleta rusa (ui.js).
        rouletteTitle: 'La ruleta rusa',
        rouletteIntro: 'El patrón\'s finca. A table, a bottle of aguardiente, a revolver with one bullet. "You don\'t want to do business, don David. Fine. Then we let God decide."',
        spin: 'Girar el tambor: spin',
        pull: 'Apretar el gatillo: pull',
        spun: 'The cylinder spins and clicks shut. My hand is shaking. The barrel is cold.',
        click: '...click.',
        bang: '¡BANG!',
        survived: '"El destino ha hablado." Fate has spoken. El patrón pours two aguardientes and says we\'re even. Everything starts over.',
        stings: {
            cash: (pesos) => `On the way out, his men took ${pesos} from the farm. "For the trouble."`,
            channel: (name) => `On the way out, his men took the ${name}. "For the trouble."`,
            nothing: 'They drove me home. I need new trousers.',
        },
        goHome: 'Volver a la finca',
        dead: 'David\'s Chicken Farm is closed. The hens were sold at the market in the pueblo, by the pound.',
        deadTitle: 'Q.E.P.D. Don David',
        deadStats: (hens, earned) => `He had ${hens} hens and had earned ${earned}.`,
        restart: 'Empezar de cero',
    },
    // El apagón (potrero.js, main.js).
    apagon: {
        out: 'Se fue la luz: the power\'s gone! La planta\'s line has stopped, la incubadora is going cold, and so are both cold rooms. It always goes when you need it.',
        outFirst: 'Se fue la luz: the power\'s gone! La planta\'s line has stopped, la incubadora is going cold, and so are both cold rooms: the meat starts to spoil, the eggs go off five times as fast. A Planta eléctrica, a generator, would keep it all running: it\'s in la planta\'s panel.',
        generator: (pesos) => `Se fue la luz. The Planta eléctrica coughed, roared and took over: everything's running. ${pesos} of diesel, and the potrero smells like a bus station.`,
        back: 'The power\'s back. The fans spin, la incubadora hums, la planta clanks back to work.',
        backLost: (n, pesos) => `The power's back. The cold room didn't make it: ${n} pieces went off, ${pesos} in the trash. The gallinazos are circling the bin.`,
        bought: 'A Planta eléctrica behind the cold room. La planta has its own planta now. Let the power go.',
        meta: (n) => (n ? `Outages it ran through: ${n}` : 'No apagón yet'),
        info: (time) => `APAGÓN: no power, ${time} left`,
    },
    // Activistas veganos at the corral (potrero.js, main.js).
    veganos: {
        here: (pesos) => `Vegans at the corral! Signs, a megaphone, "¡ASESINO!". No meat buyer will stop while they're there, and they keep eyeing the gate. Tap them: I'll bring out tinto and empanadas (${pesos}).`,
        fed: (pesos) => `I brought them tinto and empanadas, ${pesos}. They loved them. Then one asked what was in the empanadas. They left very fast, and very pale.`,
        freed: (n) => (n === 1 ? 'They opened the corral! One hen ran off into the monte. The vegans cheered. She looked back, once.' : `They opened the corral! ${n} hens ran off into the monte, the vegans cheering behind them. Free at last. The zorro says thanks.`),
        freedNone: 'They opened the corral. It was empty. They took a selfie with the gate and went home.',
        picket: (name) => `${name} saw the vegans at the corral and kept driving. Nobody crosses a picket line with a cooler full of pollo.`,
        shot: 'I shot a vegan. On the road. In front of the other two, and their phones. It\'s on TikTok already. It\'s on the news. Every meat buyer just dropped la planta.',
        shotNoBuyers: 'I shot a vegan. On the road. In front of the other two, and their phones. It\'s on TikTok already. Nobody will buy our meat for a while. Nobody did anyway.',
    },
    tiendaTook: (n, pesos) => `Don Chepe took ${n} eggs. ${pesos} on fiado: he pays later.`,
    fiadoPaid: (pesos) => `Don Chepe paid his fiado: ${pesos}. ¡Milagro!`,
    fiadoLost: [
        (pesos) => `Don Chepe says he already paid the ${pesos}. He didn't. He never will.`,
        (pesos) => `"¿Cuál fiado?" says Don Chepe. ${pesos}, gone. Write it in the notebook of lost causes.`,
        (pesos) => `Don Chepe's tienda was "closed for inventory". The ${pesos} he owes is inventory now.`,
    ],
    chivaHonk: '¡Pííí, pííí!',
    chivaSold: (n, pesos) => `The chiva took ${n} eggs to the plaza: ${pesos}. ¡Qué chimba!`,
    chivaEmpty: 'The chiva stopped, honked, and left without eggs. The goat on the roof looked disappointed.',
    superSold: (n, pesos) => `The supermercado truck took ${n} eggs: ${pesos}. Very professional. Very cold.`,
    superFined: (missing, pesos) => `The supermercado was ${missing} eggs short. Fine: ${pesos}. "Es el contrato, señor." It's in the contract.`,
    liquidoSold: (n, pesos) => `The tanker sucked up ${n} eggs: ${pesos}. Somewhere, a mayonnaise is born.`,
    superSoon: (have, need) => `The supermercado truck comes in 30 seconds and the basket has ${have}/${need} eggs. ¡Juemadre!`,
    phone: ['📱 ahorita…', '📱 un momentico', '📱 jajaja', '📱 *scrolling*'],
    areaLocked: (area, price) => `${area} is for sale: ${price}. Buy it in the shop.`,
    // Placing and selling coops (main.js, the coop panel in ui.js).
    placeCoop: 'Where does it go, parce? Tap a free spot. The big ones in El Gallinero fit a galpón later.',
    sellCoop: {
        name: 'Vender',
        desc: (hens) => `Sell it for half of what it's worth, add-ons and all.${hens ? ` Its ${hens === 1 ? 'hen loses her seat' : `${hens} hens lose their seats`}.` : ''}`,
        last: 'The last coop stays. Hens without a coop don\'t lay.',
    },
    sellCoopSure: (name, pesos, hens) => `Sell the ${name} for ${pesos}?${hens ? ` ${hens === 1 ? 'One hen ends up' : `${hens} hens end up`} sleeping in the mud.` : ''} There's no taking it back.`,
    coopSold: 'Sold. The wood went to the neighbour\'s fire. Así es.',
    upgraded: (name, cap) => `¡Uy, qué belleza! A ${name}. Room for ${cap} hens. The neighbours are jealous already.`,
    areaSoon: (area) => `${area} opens ahorita. Which means… sometime.`,
    retired: (n) => `${n === 1 ? 'One hen' : `${n} hens`} off to the pasture. They'll sit in the sun and judge the young ones. The flock lays a little happier.`,
    sancocho: (n, pesos) => `Sancocho, chicken soup, for the whole vereda: ${n === 1 ? 'one hen' : `${n} hens`}, ${pesos}. With yuca, corn and cilantro. Que descansen.`,
    henTaps: ['¡Cocoroco!', 'bwak.', '*judges you*', 'bwaaak!', '¿Y qué?', '*stares*', '*lays nothing, out of spite*', 'cluck?', '*plots*', '*pecks your shoe*'],
    davidTaps: [
        '¡Qué chimba de finca!',
        'Hágale, parce, those eggs won\'t pick themselves up.',
        'My abuela had 300 hens. She named every one. I named mine "Gallina".',
        'One day: a Willys jeep full of eggs. Today: a basket.',
        '¡Bacano! The hens are working. I am supervising.',
        'Huevos pericos for breakfast. Tomato and onion. Stop asking.',
        'I talk to the hens. Sometimes they answer. Usually "bwak".',
        'The secret to a happy hen? Low expectations. It works for me too.',
        'Gallina que no pone, sopa. My abuela\'s motto. Also her business plan.',
        'My mother wanted me to be a lawyer. Now I know three lawyers. All of them for the farm.',
        'An egg a day keeps the DIAN away. That\'s not true. Nothing keeps the DIAN away.',
        'Which came first, the hen or the egg? The bill. The bill came first.',
    ],
    // Taps on David, the hens and the pets that depend on the farm (quips.js picks; the conditions are there).
    quips: {
        david: {
            broke: [
                'The coffee tin echoes. I tapped it to check.',
                'We\'re not poor, parce. We\'re pre-rich.',
                'My abuela lends me money at 20% a week. She calls it love.',
            ],
            rich: [
                'I bought a gold chain. The hens didn\'t notice. The vacuna man did.',
                'So much money, parce. I count it at night instead of sheep. Instead of hens.',
                'Rich enough for an accountant. Poor enough that he\'s my cousin.',
            ],
            hungry: [
                'The hens are looking at me the way I look at them at lunch.',
                'No concentrado. They eat bugs, I eat arepa. We\'re all suffering.',
            ],
            flock: [
                'So many hens, and I still know them all. That one\'s Gallina. And that one. And that one.',
                'The vereda says you can hear our hens from the pueblo. The pueblo agrees.',
            ],
            sobrino: [
                'My sobrino asked for a raise. I asked for an egg. We\'re both still waiting.',
                'The sobrino has 4.000 followers. He films the hens. The hens should get a cut.',
            ],
            robot: ['The Recogetrón still beeps when I walk past. Accusingly.'],
            fiado: ['Don Chepe owes me so much he waves at me from behind the counter now. Lower each time.'],
            escopeta: [
                'My abuelo\'s escopeta hangs by the door. The hens walk the long way round.',
                'I sleep with the escopeta now. My girlfriend sleeps at her mother\'s.',
            ],
            guard: [
                'Don Efraín says he\'s never lost a finca. He didn\'t say how many he\'s had.',
                'Don Efraín salutes me every morning. I salute back. Neither of us knows why.',
            ],
            shootFirst: ['Don Efraín has orders to shoot first. He asks questions never.'],
            planta: [
                'La planta has a smell. You stop noticing it. That\'s the worrying part.',
                'The hens walk past la planta every day and don\'t look. Smart girls.',
            ],
            planted: ['So many hens through la planta, the incubadora thinks it\'s part of the line.'],
            naked: ['Naked hens everywhere, parce. The neighbours have stopped bringing their kids by.'],
            ruanas: ['A yard full of hens in ruanas. It looks like a very small, very sad town meeting.'],
            gallera: [
                'At la gallera they call me "el pollero". I\'ve decided it\'s a compliment.',
                'Pichirilo crows at four in the morning. Then at five. Then at me.',
            ],
            police: ['The police station has a chair with my name on it. Somebody wrote it in marker.'],
            vacuna: ['The vacuna man knows my birthday now. He brought a cake. Then he charged for it.'],
            shots: ['I\'ve fired so many shells the hens don\'t flinch anymore. The neighbours still do.'],
            deal: [
                'El patrón sent a fruit basket. Under the fruit: money. Under the money: a photo of my house. They love that photo.',
                'We\'re "family" now, el patrón says. My real family won\'t sit next to me at Christmas.',
            ],
            lavado: ['Our egg money is the cleanest money in Antioquia. It\'s been washed more than my car.'],
            incautado: ['The Fiscalía has a folder on me. A thick one. Somebody drew a hen on the cover.'],
        },
        // A tapped hen, by what she is (an ordinary one gets henTaps).
        hen: {
            old: ['*creaks*', 'in my day…', 'bwak. *sighs*', '*remembers the war*'],
            naked: ['*shivers*', 'brrr', '*covers herself*', '*glares*'],
            ruana: ['*twirls*', 'bwak (cozy)', '*fashion*'],
            broiler: ['*can\'t walk*', '*heavy breathing*', 'bwa… *wheeze*'],
        },
        // A tapped pet (world.pets kinds).
        pet: {
            dog: ['*wag*', 'woof', '*sleeps harder*', '*smells zorro*'],
            cat: ['*ignores you*', 'mrrp.', '*knocks an egg over*', '*judges harder than the hens*'],
            gallo: ['¡KIKIRIKÍ!', '*stares at your shins*', '*wants money on it*'],
        },
        // The title screen's tagline: any of `any`, or a line for the saved farm.
        tagline: {
            any: [
                'Huevos frescos. Problems included.',
                'Farm to table. Mostly table.',
                'Free-range. The hens, not David.',
                'No hens were harmed. Some were sold.',
            ],
            planta: ['From our yard to your nuggets.'],
            guard: ['Guarded by Don Efraín. God help us.'],
            deal: ['Huevos frescos. Money even fresher.'],
        },
    },
};
