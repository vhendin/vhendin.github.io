/*
 * David's Chicken Farm — entry point.
 * ?sprites opens the sprite gallery; ?nointro skips the title screen and
 * David's intro dialog. Otherwise the title screen (title.js) comes first,
 * and once it's left the game boots: load the save,
 * build the UI and scene, then run a fixed-step simulation (TICK_MS) with
 * rendering on every animation frame. Autosaves on a timer and when the tab
 * is hidden or closed; time away is caught up on return (offline.js).
 */

import { AREA_W, AREAS, AUTOSAVE_MS, ROUTINE, BASKETS, COOP_LEVELS, EGG, BENDICIONES, ESCOPETA, GALLERA, GUARD, INSPECTOR, MUCHACHOS, NEIGHBOUR, OFFLINE, PLANTA, RULETA, TEXT, TICK_MS, VEGANOS, YARD } from './data.js';
import { createAudio } from './audio.js';
import { catchUp } from './offline.js';
import { renderGallery } from './render.js';
import { createScene } from './scene.js';
import { buildSprites } from './sprites.js';
import * as S from './state.js';
import { createUI, formatNumber, formatPesos } from './ui.js';
import { createTips } from './tips.js';
import { henQuip, petQuip } from './quips.js';
import { showTitle } from './title.js';
import { collectGoal, stepGoals } from './goals.js';
import { answerFamily, answerPolice, canShoot, fire } from './escopeta.js';
import { applySlice, rollSlice } from './ruleta.js';
import { answerLetter, pullTrigger, survive } from './oficina.js';
import { answerMuchachos, answerPatron, endToma, soldOff, tomaBurn, tomaShoot } from './muchachos.js';
import { blessingsFor, sellFinca, sins } from './bendiciones.js';
import { darkness } from './darkness.js';
import { answerVacuna, callMayor, shooThreat, spawn, syncPets } from './threats.js';
import { cullHen, limeCoops, sickHenAt, vaccinateAll, vultureAt } from './disease.js';
import { buyBroilers, sendHens } from './planta.js';
import { answerInspector, feedVeganos, shooLadron } from './potrero.js';
import { CAGE_SPOT, buyCuidador, buyEspuela, buyGallera, buyGallo, catchRival, fighter, guardGallo, placeBet, rivalSpot, sneaking, toggleGuard } from './gallera.js';
import { boostAt, collectEgg, createWorld, eggAt, forgetTrays, henAt, pendingVisits, removeHens, scoopEggs, stepWorld, syncHens, syncWorkers, takeBoost, workerAt } from './world.js';

const root = document.getElementById('app');
const sprites = buildSprites();
const params = new URLSearchParams(location.search);
const FRESH_KEY = 'egg-finca-fresh'; // sessionStorage: set by the pause menu's "New game" so the reload skips the title screen
const RIP_KEY = 'egg-finca-rip'; // localStorage: David lost la ruleta rusa; the title screen shows him dead until a new farm starts
const ABUELA_X = 40; // where la abuela's pillow sales float up: the house's porch

// iOS Safari ignores user-scalable=no: cancel its pinch gestures so the game never zooms.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault());

if (params.has('sprites')) {
    root.classList.add('gallery');
    renderGallery(root, sprites);
} else {
    // One audio for the title screen and the game: the menu's first tap starts the music.
    const audio = createAudio();
    // Right after the pause menu's "New game" (a reload), the player already chose: straight to the new farm.
    let fresh = false;
    try {
        fresh = sessionStorage.getItem(FRESH_KEY) === '1';
        sessionStorage.removeItem(FRESH_KEY);
    } catch {
        // No storage: the title screen shows.
    }
    let rip = false;
    try {
        rip = localStorage.getItem(RIP_KEY) === '1';
    } catch {
        // No storage: David is alive.
    }
    const buryDavid = () => {
        try {
            localStorage.removeItem(RIP_KEY);
        } catch {
            // No storage: nothing to clear.
        }
    };
    if (params.has('nointro') || fresh) {
        buryDavid();
        startGame(audio);
    } else {
        showTitle(sprites, audio, { save: S.hasSave() ? S.load() : null, wipe: S.wipe, rip }, () => {
            buryDavid();
            startGame(audio);
        });
    }
}

/** "2 h 13 min", "5 min", "40 s". */
function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h) return m ? `${h} h ${m} min` : `${h} h`;
    return m ? `${m} min` : `${Math.round(seconds)} s`;
}

function startGame(audio) {
    const state = S.load();
    // Time since the last save (a closed tab) is caught up before the farm is built.
    const away = state.savedAt ? catchUp(state, (Date.now() - state.savedAt) / 1000, { threat: !!state.pending?.threat, vacuna: !!state.pending?.vacuna }) : null; // who was at the fence or the gate comes back (restoreVisits), not sent twice
    const world = createWorld(state);
    let resetting = false;

    // Warnings fire once, then stay quiet until the problem is fixed.
    let paused = false; // ⏸: the simulation stops (not saved: a reload plays on)
    let celebrating = false; // a met goal's popup is open: the farm holds still behind it
    let reporting = false; // the vacation report is open: same
    let spinning = false; // la ruleta's card is open: same
    let roulette = false; // la ruleta rusa is on: same
    let explaining = false; // David's card about something new is open: same
    let raiding = false; // los muchachos' toma is on, and then its card: same
    let selling = false; // the finca is sold: la abuela's confession is open
    const frozen = () => paused || celebrating || reporting || spinning || roulette || explaining || raiding || selling;
    // P or Esc (or the space bar, outside a button) pauses and resumes; in the pause menu P and Esc play on.
    window.addEventListener('keydown', (e) => {
        if (e.repeat || celebrating || reporting || spinning || roulette) return;
        const inMenu = !!e.target.closest?.('.pause-menu');
        if (e.target.closest?.('input, textarea, button') && !inMenu) return;
        if (e.key === 'Escape' && placing) return setPlacing(null);
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape' || (e.key === ' ' && !inMenu)) {
            e.preventDefault();
            paused = !paused;
        }
    });
    const warned = { trayFull: false, hungry: false, yardFull: false, basketFull: false, speedUp: false };
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const sfx = audio.play;

    /**
     * An everyday line (ROUTINE): said the first `always` times under `key`,
     * then only now and then (`odds`, ROUTINE's by default; 0: never again),
     * never twice within ROUTINE.quiet seconds and never right after another
     * line of David's (ROUTINE.gap).
     */
    const PAID = { always: ROUTINE.paid, odds: 0 }; // getting paid: news the first times, then just the coin
    const routineAt = {}; // key → performance.now() it was last said
    function routine(key, text, mood = 'happy', ms = 4500, { odds = ROUTINE.odds, always = ROUTINE.always } = {}) {
        const n = state.said[key] || 0;
        const now = performance.now();
        if (n >= always && (odds <= 0 || ui.sinceSaid() < ROUTINE.gap * 1000 || now - (routineAt[key] ?? -Infinity) < ROUTINE.quiet * 1000 || Math.random() >= odds)) return;
        state.said[key] = n + 1;
        routineAt[key] = now;
        ui.say(text, mood, ms);
        return true;
    }

    const ui = createUI(root, state, sprites, withSounds({
        sound: sfx,
        toggleSound: () => audio.toggle(),
        toggleMusic: () => audio.toggleMusic(),
        sell() {
            const { buyer } = state;
            if (buyer.phase !== 'here' || state.eggs === 0) sfx('nope');
            if (buyer.phase !== 'here') return ui.say(TEXT.nobodyHere, 'worried');
            if (state.eggs === 0) return ui.say(TEXT.soldNothing(buyer.name), 'worried');
            const { count, pesos, broken } = S.sellToBuyer(state);
            sfx('coin');
            warned.basketFull = false;
            if (broken) scene.float(TEXT.broke(broken), NEIGHBOUR.gateX, 126, 'small');
            routine('sold', TEXT.sold(formatNumber(count - broken), buyer.name, formatPesos(pesos)), 'happy', 4500, PAID);
        },
        buyBasket() {
            if (!S.buyBasket(state)) return;
            warned.basketFull = false;
            scene.centerOn(scene.basketX);
            ui.say(TEXT.basketUp(BASKETS[state.basket].name, S.basketCap(state)), 'surprised');
        },
        hire(id) {
            if (!S.hireWorker(state, id)) return;
            sfx('fanfare');
            syncWorkers(world);
            const text = TEXT.hired[id];
            ui.say(typeof text === 'function' ? text(world.workers.at(-1).name) : text, 'surprised', 6000);
        },
        repairRobot() {
            if (!S.repairRobot(state)) return;
            ui.say(TEXT.escopeta.repaired, 'happy', 6000);
        },
        buyPerk(id) {
            if (S.buyPerk(state, id)) ui.say(TEXT.perk[id]);
        },
        togglePause() {
            paused = !paused;
        },
        openRuleta,
        cycleSpeed() {
            if (S.cycleSpeed(state) > 1 && !warned.speedUp) {
                warned.speedUp = true;
                ui.say(TEXT.speedUp, 'surprised', 6000);
            }
        },
        buyChannel(id) {
            if (!S.buyChannel(state, id)) return;
            sfx('fanfare');
            ui.say(TEXT.channelOpen[id], 'surprised', 6000);
        },
        toggleChannel(id) {
            S.toggleChannel(state, id);
        },
        buyHen() {
            if (S.buyHen(state)) syncHens(world, true);
        },
        buyPlanta() {
            if (!S.buyPlanta(state)) return;
            sfx('fanfare');
            scene.centerOn(PLANTA.x - 40);
            ui.say(TEXT.planta.bought[state.planta.level], 'surprised', 9000);
        },
        togglePlantaAuto() {
            if (!S.togglePlantaAuto(state)) return;
            sfx('pick');
            ui.say(state.planta.auto ? TEXT.planta.autoOn : TEXT.planta.autoOff, state.planta.auto ? 'worried' : 'happy', 7000);
        },
        /** Send `n` hens from the front of the flock (what there is, if fewer). */
        beneficiar(n) {
            const count = sendHens(world, n);
            if (!count) return;
            sfx('cluck');
            ui.say(TEXT.planta.sent(count), 'sad', 5000);
        },
        buyEngorde() {
            const count = buyBroilers(world);
            if (count) ui.say(TEXT.planta.engorde(count), 'sad', 5000);
        },
        buyAlmohadas() {
            if (!S.buyAlmohadas(state)) return;
            sfx('coin');
            ui.say(TEXT.planta.almohadasBought, 'happy', 9000);
        },
        toggleDesplume() {
            if (!S.toggleDesplume(state)) return;
            sfx(state.planta.desplume ? 'cluck' : 'pick');
            // The first time, the shivering gets a word of its own (unless the ruanas are already knitted).
            const first = state.planta.desplume && !state.planta.ruanas && !state.tips.includes('desplumeFirst');
            if (first) state.tips.push('desplumeFirst');
            ui.say(first ? TEXT.planta.desplumeFirst : state.planta.desplume ? TEXT.planta.desplumeOn : TEXT.planta.desplumeOff, state.planta.desplume ? 'worried' : 'sad', 8000);
        },
        buyRuanas() {
            if (!S.buyRuanas(state)) return;
            sfx('fanfare');
            ui.say(TEXT.planta.ruanasBought, 'sad', 9000);
        },
        buyGenerador() {
            if (!S.buyGenerador(state)) return;
            sfx('buy');
            ui.say(TEXT.apagon.bought, 'happy', 6000);
        },
        buyCarne() {
            if (!S.buyCarne(state)) return;
            sfx('buy');
            ui.say(TEXT.inspector.boughtCarne, 'happy', 7000);
        },
        toggleCarne() {
            if (!S.toggleCarne(state)) return;
            sfx('pick');
            ui.say(S.carneUp(state) ? TEXT.inspector.carneUp : TEXT.inspector.carneDown, 'happy', 4500);
        },
        buyCandado() {
            if (!S.buyCandado(state)) return;
            sfx('buy');
            ui.say(TEXT.ladron.bought, 'happy', 6000);
        },
        buyGallera() {
            if (!buyGallera(state)) return;
            sfx('fanfare');
            scene.centerOn(GALLERA.x - 40);
            ui.say(TEXT.gallera.bought[state.gallera.level], 'surprised', 9000);
        },
        buyGallo() {
            const gallo = buyGallo(state);
            if (!gallo) return;
            sfx('crow');
            ui.say(TEXT.gallera.galloBought(gallo.name, gallo.fuerza), 'happy', 6000);
        },
        buyEspuela(id) {
            if (!buyEspuela(state, id)) return;
            sfx('fanfare');
            ui.say(TEXT.gallera.espuelas[id], 'worried', 8000);
        },
        buyCuidador() {
            if (!buyCuidador(state)) return;
            sfx('fanfare');
            ui.say(TEXT.gallera.cuidadorBought, 'happy', 7000);
        },
        /** The gallo de patio: a campeón out to guard the yard, or back to his cage. */
        toggleGuard() {
            const gallo = toggleGuard(state);
            if (!gallo) return;
            syncPets(world);
            sfx(gallo.guard ? 'crow' : 'pick');
            ui.say(gallo.guard ? TEXT.gallera.guardOn(gallo.name) : TEXT.gallera.guardOff(gallo.name), 'happy', 7000);
            if (gallo.guard) scene.centerOn(world.pets.find((p) => p.kind === 'gallo').home.x);
        },
        /** Bet `pesos` on the gallo who'd fight now: the panel closes and the camera goes to the pit. */
        bet(pesos) {
            if (!placeBet(state, pesos)) return;
            sfx('crowd');
            ui.closePanel();
            scene.centerOn(GALLERA.x);
        },
        buyIncubator() {
            if (!S.buyIncubator(state)) return;
            sfx('fanfare');
            ui.say(TEXT.incubatorBought[state.incubator.level], 'surprised', 7000);
        },
        retireHens() {
            const leaving = removeHens(world, S.leavingHens(state));
            const count = S.retireHens(state);
            if (!count) return;
            for (const hen of leaving) scene.float('🌿', hen.x, hen.y - 14, 'small');
            ui.say(TEXT.retired(count), 'happy', 6000);
        },
        sancocho() {
            const count = S.leavingHens(state);
            if (!count) return;
            ui.ask(TEXT.sancochoSure(count, formatPesos(S.sancochoPay(state))), [
                { label: '🍲 Sancocho', primary: true, run: makeSancocho },
                { label: 'No' },
            ], 'surprised');
        },
        buyEscopeta() {
            if (!S.buyEscopeta(state)) return;
            sfx('fanfare');
            ui.say(TEXT.escopeta.bought, 'happy', 6000);
        },
        buyShells() {
            S.buyShells(state);
        },
        buyGuard() {
            if (!S.buyGuard(state)) return;
            sfx('fanfare');
            scene.centerOn(GUARD.x);
            ui.say(TEXT.guard.bought, 'happy', 8000);
        },
        /** Don Efraín's orders, from the tower's panel: 'wait' or 'shoot' (first). */
        buyGun() {
            if (!S.buyGun(state)) return;
            sfx('fanfare');
            scene.centerOn(GUARD.x);
            ui.say(TEXT.guard.gunBought[S.guardGun(state).id], 'happy', 9000);
        },
        guardOrders(mode) {
            if (!S.setGuardMode(state, mode)) return;
            sfx(mode === 'shoot' ? 'laser' : 'pick');
            ui.say(TEXT.guard.orders.given[mode], mode === 'shoot' ? 'worried' : 'happy', 6000);
        },
        openTower() {
            if (state.guard) ui.openTower();
        },
        shoot() {
            if (aiming) return setAiming(false);
            if (!canShoot(world)) return;
            if (state.shells <= 0) {
                // Out of shells: offer a box right here, if there's money for one.
                const price = S.shellCost(state);
                if (state.pesos < price) {
                    sfx('nope');
                    return ui.say(TEXT.escopeta.noShells, 'worried', 6000);
                }
                ui.ask(TEXT.escopeta.buyShells(ESCOPETA.shells, formatPesos(price)), [
                    { label: TEXT.escopeta.buyYes, primary: true, run: () => S.buyShells(state) && sfx('buy') },
                    { label: TEXT.escopeta.buyNo },
                ]);
                return;
            }
            setAiming(true);
            ui.say(TEXT.escopeta.aim, 'surprised', 4000);
        },
        buyDefence(id) {
            if (!S.buyDefence(state, id)) return;
            syncPets(world);
            if (id === 'vacunacion') vaccinateAll(world); // mid-outbreak, the healthy hens are safe from now on
            scene.rebuild(); // the fences show on the cached ground
            ui.say(TEXT.defenceBought[id], 'happy', 6000);
        },
        buyCoop() {
            // One free slot: build it there. More: the free slots light up and the next tap on one picks it.
            const free = S.freeSlots(state);
            if (!free.length || state.pesos < S.coopCost(state)) return;
            if (free.length === 1) return placeCoop(free[0]);
            setAiming(false);
            setPlacing(free);
            scene.centerOn(S.coopSlots(state)[free[0]].x);
            ui.say(TEXT.placeCoop, 'happy', 6000);
        },
        sellCoop(i) {
            const level = COOP_LEVELS[state.coops[i].level];
            const living = S.housing(state).filter((h) => h === i).length;
            ui.ask(TEXT.sellCoopSure(level.name, formatPesos(S.coopSellValue(state, i)), living), [
                { label: '💰 Sell', primary: true, run: () => sellCoop(i) },
                { label: 'No' },
            ], 'worried');
        },
        upgradeCoop(i) {
            if (!S.upgradeCoop(state, i)) return;
            sfx('fanfare');
            const level = COOP_LEVELS[state.coops[i].level];
            ui.say(TEXT.upgraded(level.name, level.cap), 'surprised');
        },
        buyAddon(i, id) {
            // Glide over to the coop, so the new add-on shows.
            if (S.buyAddon(state, i, id)) scene.centerOn(S.coopSpots(state)[i].x);
        },
        buyFeed() {
            if (S.buyFeed(state)) warned.hungry = false;
        },
        buyBelt() {
            if (!S.buyBelt(state)) return;
            sfx('fanfare');
            ui.say(TEXT.beltOn, 'surprised', 6000);
        },
        buyFeedOrder() {
            if (S.buyFeedOrder(state)) ui.say(TEXT.feedOrderOpen, 'surprised', 6000);
        },
        toggleFeedOrder() {
            S.toggleFeedOrder(state);
        },
        buyArea() {
            const area = S.nextArea(state);
            if (!S.buyArea(state)) return;
            sfx('fanfare');
            scene.rebuild();
            scene.panTo(AREAS.indexOf(area) * AREA_W);
            ui.say(`¡Qué chimba! ${area.name} is ours. More room for the hens.`, 'surprised');
        },
        // Main menu: save, and the reload shows the title screen (without ?nointro, which skips it).
        /** The save as JSON, as it would be saved right now: for tuning (the pause menu's Copy save). */
        saveJson() {
            return JSON.stringify({ ...state, savedAt: Date.now() });
        },
        mainMenu() {
            persist();
            resetting = true; // nothing saves over it on the way out
            const url = new URL(location.href);
            url.searchParams.delete('nointro');
            location.replace(url);
        },
        // New game, once the pause menu asked "sure?".
        reset() {
            resetting = true;
            S.wipe();
            try {
                sessionStorage.setItem(FRESH_KEY, '1');
            } catch {
                // No storage: the title screen shows first.
            }
            location.reload();
        },
    }));

    /**
     * Every action that spends pesos makes the buy sound, except the big
     * buys (FANFARE), which play a fanfare of their own when they go through.
     */
    function withSounds(actions) {
        const FANFARE = new Set(['hire', 'buyChannel', 'buyIncubator', 'upgradeCoop', 'buyBelt', 'buyArea', 'buyEscopeta', 'buyGuard', 'openRuleta', 'sancocho', 'buyCoop', 'buyPlanta', 'buyGallera', 'buyGallo', 'buyEspuela', 'bet', 'buyGun', 'buyCuidador']); // these play their own sound (buyCoop: when the coop is placed)
        for (const [name, run] of Object.entries(actions)) {
            if (typeof run !== 'function' || name === 'sound') continue;
            actions[name] = (...args) => {
                const before = state.pesos;
                const result = run(...args);
                if (state.pesos < before && !FANFARE.has(name)) sfx('buy');
                return result;
            };
        }
        return actions;
    }

    /**
     * La ruleta's card, over the farm standing still. Each spin is done as
     * the wheel stops (David says what it landed on); the farm shows what
     * happened once the card is closed.
     */
    function openRuleta() {
        if (spinning || celebrating || reporting) return;
        spinning = true;
        const results = [];
        ui.ruleta({
            spinLabel() {
                const free = S.freeSpins(state);
                if (free) return { text: TEXT.ruleta.free(free), ok: true };
                const cost = S.spinCost(state);
                return { text: TEXT.ruleta.pay(formatPesos(cost), Math.ceil(S.nextSpinIn(state) / 60)), ok: state.pesos >= cost };
            },
            spin: () => (S.paySpin(state) ? rollSlice() : null),
            landed(i) {
                const result = applySlice(world, i, scene.centerX());
                sfx(result.id === 'gripe' && !result.spared ? 'sad' : RULETA.slices[i].bad ? 'nope' : 'fanfare');
                results.push(result);
                return ruletaLine(result);
            },
        }, () => {
            spinning = false;
            goalsFrom = Math.max(goalsFrom, performance.now() + 3000); // a goal popup doesn't follow right on top of it
            for (const result of results) showSpin(result);
            persist();
        });
    }

    /** David's line for what the wheel landed on (applySlice's result). */
    function ruletaLine(r) {
        const t = TEXT.ruleta;
        const def = r.boost && S.boostDef(r.boost);
        return {
            premio: () => t.premio(formatPesos(r.pesos)),
            plata: () => t.plata(formatPesos(r.pesos)),
            gallinas: () => t.gallinas(r.hens),
            boost: () => `${def.icon} ${t.boost(def.name)}`,
            otra: () => t.otra,
            oro: () => t.oro(r.eggs),
            dian: () => (r.pesos ? t.dian(formatPesos(r.pesos)) : t.dianNone),
            vacuna: () => (r.instead ? t.zorro : t.vacuna),
            gripe: () => (r.spared ? t.gripeMiss : t.gripe(r.hens)),
        }[r.id]();
    }

    /** Back on the farm after la ruleta: what a spin did, where it shows. */
    function showSpin(r) {
        if (r.id === 'premio' || r.id === 'plata') scene.float(`+${formatPesos(r.pesos)}`, scene.centerX(), 60, 'gold');
        if (r.id === 'dian' && r.pesos) scene.float(`−${formatPesos(r.pesos)}`, scene.centerX(), 60, '');
        if (r.id === 'gallinas') scene.float(`🐔 +${r.hens}`, 46, 110, '');
        if (r.id === 'gripe' && r.hens) {
            for (const spot of r.spots.slice(0, 30)) scene.float('💀', spot.x, spot.y - 10, 'small');
            ui.say(ruletaLine(r), 'sad', 8000);
        }
    }

    /** The old hens go in the pot (after the player confirmed). */
    function makeSancocho() {
        const leaving = removeHens(world, S.leavingHens(state));
        const { count, pesos } = S.sancocho(state);
        if (!count) return;
        sfx('coin');
        for (const hen of leaving) scene.float('🍲', hen.x, hen.y - 14, 'small');
        ui.say(TEXT.sancocho(count, formatPesos(pesos)), 'surprised', 6000);
    }

    const scene = createScene(ui.sceneHost, sprites, world, { onTap });

    /** The darkness shows (darkness.js): the scene's colour drains (the stylesheet, by data-dark) and the radio wears down. */
    function showDarkness() {
        const dark = darkness(state);
        audio.setDarkness(dark);
        if (ui.sceneHost.dataset.dark !== String(dark)) ui.sceneHost.dataset.dark = String(dark);
    }
    showDarkness(); // before the first frame, so a loaded farm doesn't fade into its darkness
    const tips = createTips(state, ui, () => state.seenIntro, (id, text, mood, then) => explainFirst(id, text, mood, then, { wait: true }));

    /**
     * The first time something new happens on the farm (a zorro, the
     * gallinazo, an apagón…), David explains it on a card while the farm holds
     * still, so it can't scroll past in his bubble. `id` is its tip id
     * (state.tips, saved, so it's once per farm) and names its title in
     * TEXT.explainTitle; `then` runs when the card is closed. Cards that come
     * together wait their turn. Returns false, doing nothing, if it was
     * already explained: then the caller says the short line instead.
     *
     * What's happening right now gets its card at once. Advice and tips
     * don't pile on: within CARD_GAP of play after a card, `wait` (a tip)
     * returns false and is asked again later; `later` (advice) returns false
     * too, so the caller says its line, and the card comes with the `later`
     * text once the farm has been quiet that long (laterCard).
     */
    const CARD_GAP = 30_000; // ms of play (farmTime)
    let cardClosed = -Infinity; // farmTime the last card was closed
    const explainQueue = [];
    const laterCards = [];
    function explainFirst(id, text, mood = 'surprised', then = null, { wait = false, later = null } = {}) {
        if (state.tips.includes(id) || laterCards.some((c) => c.id === id)) return false;
        const busy = explaining || farmTime - cardClosed < CARD_GAP;
        if (busy && wait) return false;
        if (busy && later) {
            laterCards.push({ id, text: later, mood, then });
            return false;
        }
        state.tips.push(id);
        explainQueue.push({ id, text, mood, then });
        if (!explaining) explainNext();
        return true;
    }
    function explainNext() {
        const next = explainQueue.shift();
        explaining = !!next;
        if (!next) return;
        ui.explain(TEXT.explainTitle[next.id], next.text, next.mood, () => {
            next.then?.();
            cardClosed = farmTime;
            explainNext();
            persist();
        });
    }
    /** Advice that waited (explainFirst's `later`): its card, once the farm has been quiet for CARD_GAP. */
    function laterCard() {
        if (!laterCards.length || frozen() || farmTime - cardClosed < CARD_GAP) return;
        const next = laterCards.shift();
        state.tips.push(next.id);
        explainQueue.push(next);
        explainNext();
    }

    /** La escopeta: while aiming, the next tap on the farm is a shot. */
    let aiming = false;
    function setAiming(on) {
        aiming = on;
        scene.setAiming(on);
        if (on) setPlacing(null);
    }

    /** Placing a coop: the free slots (indices into coopSlots) to choose from, or null. */
    let placing = null;
    function setPlacing(slots) {
        if (!slots) ui.unsay(TEXT.placeCoop);
        placing = slots;
        scene.setPlacing(slots);
    }

    /** Build the new coop in slot `slot` (the price is checked again: time went by). */
    function placeCoop(slot) {
        setPlacing(null);
        if (!S.buyCoop(state, slot)) return sfx('nope');
        forgetTrays(world);
        sfx('buy');
        scene.centerOn(S.coopSlots(state)[slot].x);
    }

    function sellCoop(i) {
        if (!state.coops[i]) return;
        const { x, y } = S.coopSpots(state)[i];
        const pesos = S.sellCoop(state, i);
        if (!pesos) return sfx('nope');
        forgetTrays(world);
        ui.closePanel();
        sfx('coin');
        scene.float(`+${formatPesos(pesos)}`, x, y - 20, '');
        ui.say(TEXT.coopSold, 'sad', 5000);
    }

    /** Tap on the farm (or the shot, while aiming): chase off a threat, lime the coops under the gallinazo, cull a sick hen, use a boost, pick up an egg, poke a hen, or ask about a locked area. */
    function onTap(x, y, radius) {
        if (frozen()) return;
        if (aiming) {
            setAiming(false);
            if (canShoot(world) && state.shells > 0) fire(world, x, y);
            return;
        }
        if (placing) {
            // A tap on a free slot builds there; anywhere else calls it off.
            const slot = scene.slotAt(x, y);
            if (slot >= 0) placeCoop(slot);
            else setPlacing(null);
            return;
        }
        if (shooThreat(world, x, y, radius)) return; // its sound comes with the threatStopped event
        if (feedVeganos(world, x, y, radius) !== null) return; // David's word comes with the veganFed event
        if (shooLadron(world, x, y, radius)) return; // its sound comes with the ladronShooed / ladronDropped event
        if (catchTramposo(x, y, radius)) return;
        if (vultureAt(world, x, y, radius)) return lime();
        const sick = sickHenAt(world, x, y, radius);
        if (sick && cullHen(world, sick)) return; // its sound comes with the henCulled event
        const boost = boostAt(world, x, y, radius);
        if (boost) {
            const id = takeBoost(world);
            sfx('powerup');
            scene.float(`${S.boostDef(id).icon} ×${S.boostDef(id).work || S.boostDef(id).lay || S.boostDef(id).price}`.replace('.', ','), boost.x, boost.y - 14, 'gold');
            routine(`boost-${id}`, pick(TEXT.boostOn[id]), 'happy', 5000);
            return;
        }
        const egg = eggAt(world, x, y, radius);
        if (egg) {
            if (!collectEgg(world, egg)) {
                scene.float('Basket full!', egg.x, egg.y - 10, 'small');
                sfx('nope');
                if (!warned.basketFull) {
                    warned.basketFull = true;
                    if (routine('basketFull', TEXT.basketFull, 'worried', 6000)) ui.highlight('basket');
                }
                return;
            }
            const value = egg.gold ? EGG.goldValue : 1;
            sfx(egg.gold ? 'gold' : 'pick');
            scene.float(`+${value}`, egg.x, egg.y - 10, egg.gold ? 'gold' : '');
            // On a tinto, a tap scoops up the eggs around it too.
            if (S.boostOn(state, 'tinto')) scoopEggs(world, egg, S.boostDef('tinto').scoop);
            if (state.groundEggs.length < EGG.groundCap) warned.yardFull = false;
            return;
        }
        const worker = workerAt(world, x, y, radius);
        if (worker) return ui.openWorker(worker.id);
        if (scene.towerAt(x, y)) return ui.openTower();
        if (scene.plantaAt(x, y)) return ui.openPlanta();
        if (scene.galleraAt(x, y)) return ui.openGallera();
        if (scene.incubatorAt(x, y)) return ui.openIncubator();
        if (scene.basketAt(x, y)) return ui.openBasket();
        const coop = scene.coopAt(x, y);
        if (coop >= 0) {
            // A coop with eggs in its roll-out tray: empty it. Otherwise open its panel.
            if (state.coops[coop].tray > 0) return emptyTrayByHand(coop);
            ui.openCoop(coop);
            return;
        }
        const area = AREAS[Math.floor(x / AREA_W)];
        if (area && !S.hasArea(state, area.id)) {
            ui.say(area.soon ? TEXT.areaSoon(area.name) : TEXT.areaLocked(area.name, formatPesos(area.cost)));
            return;
        }
        const hen = henAt(world, x, y);
        if (hen) {
            sfx('cluck');
            const old = world.hens.indexOf(hen) < S.oldHens(state); // the flock's oldest come first
            scene.float(henQuip(state, { old, broiler: hen.broiler }), hen.x, hen.y - 18, 'small');
            return;
        }
        // Firulais, Michi or the gallo de patio.
        const pet = world.pets.find((p) => !p.hidden && Math.abs(p.x - x) < 9 && y < p.y + 2 && y > p.y - 14);
        if (pet) {
            sfx(pet.kind === 'gallo' ? 'crow' : 'pick');
            scene.float(petQuip(pet.kind), pet.x, pet.y - 18, 'small');
        }
    }

    function emptyTrayByHand(i) {
        const slot = S.coopSpots(state)[i];
        const count = S.emptyTray(state, i);
        if (!count) {
            scene.float('Basket full!', slot.x, slot.y - 30, 'small');
            return;
        }
        scene.float(`+${count}`, slot.x, slot.y - 30, '');
        sfx('pick');
        warned.trayFull = false;
    }

    function handleEvents() {
        for (const event of world.events) {
            if (event.type === 'feedDelivered') {
                scene.float(pick(TEXT.feedDelivered), NEIGHBOUR.gateX, 132, 'small');
                scene.deliver();
                sfx('moto');
                warned.hungry = false;
            }
            if (event.type === 'trayFull' && !warned.trayFull) {
                warned.trayFull = true;
                routine('trayFull', TEXT.trayFull, 'worried', 6000);
            }
            if (event.type === 'golden') {
                sfx('sparkle');
                routine('golden', TEXT.golden, 'surprised', 4500, { odds: 0 }); // news only on a new farm's first few
            }
            if (event.type === 'hungry' && !warned.hungry) feedOut();
            if (event.type === 'collected') {
                scene.float(`+${event.value}`, event.egg.x, event.egg.y - 10, event.egg.gold ? 'gold' : 'small');
            }
            if (event.type === 'henDied') henDied(event);
            if (event.type === 'phone') scene.float(pick(TEXT.phone), event.worker.x, event.worker.y - 22, 'small');
            if (event.type === 'buyerHere') scene.float(pick(TEXT.buyerHere), NEIGHBOUR.gateX, 138, 'small');
            if (event.type === 'buyerLeft') routine('buyerLeft', TEXT.buyerLeft(event.name), 'worried', 5000);
            if (event.type === 'autoSold' && event.count) {
                scene.float(`+${formatPesos(event.pesos)}`, NEIGHBOUR.gateX, 132, 'gold');
                sfx('coin');
                warned.basketFull = false;
            }
            if (event.type === 'spoiled') {
                scene.float('💨', event.egg.x, event.egg.y - 8, 'small');
                sfx('spoil');
                routine('spoiled', TEXT.spoiled, 'worried', 7000, { always: 1, odds: 0 }); // once: after that the 💨 says it
            }
            if (event.type === 'channelSold') onChannelSold(event);
            if (event.type.startsWith('planta') || event.type === 'bodyCarted') onPlanta(event);
            if (event.type === 'shot') onShot(event);
            if (event.type.startsWith('guard') || event.type.startsWith('vacunaS') || event.type === 'vacunaFled') onGuard(event);
            if (event.type === 'policeHere') {
                sfx('whistle');
                askPolice(event);
            }
            if (event.type === 'familyHere') {
                sfx('sad');
                askFamily(event);
            }
            if (event.type === 'familyTook') {
                closeFamily?.();
                ui.say(event.pesos || !event.colecta ? TEXT.escopeta.family.took(formatPesos(event.pesos)) : TEXT.escopeta.family.declined, 'sad', 7000);
            }
            if (event.type.startsWith('inspector') || event.type === 'plantaReopened') onInspector(event);
            if (event.type.startsWith('vegan')) onVeganos(event);
            if (event.type.startsWith('ladron')) onLadron(event);
            if (event.type.startsWith('apagon')) onApagon(event);
            if (event.type.startsWith('gallera')) onGallera(event);
            if (event.type.startsWith('sicarios')) onSicarios(event);
            if (event.type.startsWith('oficina')) onOficina(event);
            if (event.type.startsWith('muchachos')) onMuchachos(event);
            if (event.type.startsWith('taser')) onTaser(event);
            if (event.type === 'policeIgnored') {
                closePolice?.();
                ui.say(TEXT.escopeta.police.ignored(formatPesos(event.paid)), 'worried', 7000);
            }
            if (event.type === 'boostDrop') {
                // The first of each kind: David explains it on a card. Then a word over it.
                explainFirst(`boost-${event.id}`, TEXT.boostFirst[event.id]);
                scene.float(TEXT.boostSeen[event.id], event.x, event.y - 18, 'small');
                sfx('sparkle');
            }
            if (event.type === 'boostMissed') routine('boostMissed', TEXT.boostGone(S.boostDef(event.id).name), 'worried', 4000);
            if (event.type === 'hatched' && event.count) {
                scene.float(`🐣 +${event.count}`, 46, 118, 'small');
                sfx('hatch');
            }
            if (event.type === 'hensRenewed') {
                scene.float(`🌿 ${event.count}`, 40, 110, 'small');
                routine('renewed', TEXT.renewed(event.count), 'happy', 6000, { always: 1, odds: 0 });
            }
            if (event.type === 'channelSoon') ui.say(TEXT.superSoon(formatNumber(event.have), formatNumber(event.need)), 'worried', 6000);
            if (event.type === 'fiadoPaid') sfx('coin');
            if (event.type === 'fiadoLost') sfx('nope');
            if (event.type === 'fiadoPaid') routine('fiadoPaid', TEXT.fiadoPaid(formatPesos(event.pesos)), 'surprised', 4500, PAID);
            if (event.type === 'fiadoLost') ui.say(pick(TEXT.fiadoLost)(formatPesos(event.pesos)), 'worried', 6000);
            if (event.type === 'chivaHonk') sfx('horn');
            if (event.type === 'chivaHonk') scene.float(TEXT.chivaHonk, S.channelDef('chiva').stopX, 118, 'small');
            if (event.type.startsWith('disease') || ['henSick', 'henDiedSick', 'henCulled', 'vetRound'].includes(event.type)) onDisease(event);
            if (event.type.startsWith('threat') || ['henKilled', 'eggEaten', 'vacunaHere', 'vacunaIgnored', 'hensTaken'].includes(event.type)) onThreat(event);
            if (event.type === 'yardFull' && !warned.yardFull) {
                warned.yardFull = true;
                routine('yardFull', TEXT.yardFull, 'worried', 7000);
            }
        }
        world.events.length = 0;
    }

    /**
     * Threat events: David warns (explaining the first time), cheers a
     * defence or a good tap, and mourns the dead when the attacker is gone.
     */
    function onThreat(event) {
        const { type, kind } = event;
        if (type === 'vacunaHere') {
            sfx('ominous');
            askVacuna(event.demand);
        }
        if (type === 'vacunaIgnored') {
            closeVacuna?.();
            ui.say(TEXT.vacuna.ignored, 'worried', 7000);
        }
        if (type === 'hensTaken') {
            for (const spot of event.spots) scene.float('💨', spot.x, spot.y - 10, '');
            sfx('sad');
            ui.say((event.filmed ? TEXT.vacuna.takenFilmed : TEXT.vacuna.taken)(event.spots.length), 'sad', 9000);
        }
        if (type === 'threatWarn') sfx('warn');
        if (type === 'threatIn') sfx(kind === 'fox' ? 'growl' : 'hiss');
        if (type === 'threatWarn') {
            if (!explainFirst(`threat-${kind}`, TEXT.threatFirst[kind])) routine(`warn-${kind}`, pick(TEXT.threatWarn[kind]), 'surprised', 5000);
        }
        if (type === 'threatStopped' && event.by === 'taser') {
            // The boy's zap has its own event (onTaser).
        } else if (type === 'threatStopped' && event.by === 'muchachos') {
            sfx('bang');
            scene.muchachosFire(event.x, event.y);
            routine('muchachosShot', pick(TEXT.muchachos.shot), 'worried', 6000);
        } else if (type === 'threatStopped') {
            sfx({ tap: 'shoo', firulais: 'bark', electrica: 'zap', gallo: 'crow' }[event.by] || 'shoo');
            if (event.by === 'tap') {
                scene.float('¡Fuera!', event.x, event.y - 14, '');
                routine(`shooed-${kind}`, pick(TEXT.shooed[kind]), 'happy');
            } else {
                scene.float({ electrica: '⚡ ¡zzzt!', puas: '¡ay!', gallo: '¡kikirikí!' }[event.by] || '¡guau!', event.x, event.y - 14, event.by === 'michi' ? 'small' : '');
                const line = TEXT.stopped[event.by];
                routine(`stopped-${event.by}`, typeof line === 'function' ? line(guardGallo(state)?.name || 'El gallo') : line, 'happy', 6000);
            }
        }
        if (type === 'henKilled') {
            sfx('kill');
            for (const dx of [-5, 0, 5]) scene.float('🪶', event.x + dx, event.y - 8, 'small');
        }
        if (type === 'eggEaten') scene.float(`-${event.count} 🥚`, event.x, event.y - 12, 'small');
        if (type === 'threatGone' && event.enraged) sfx(event.killed ? 'sad' : 'nope');
        else if (type === 'threatGone' && (event.killed || event.eaten)) {
            // The first loss with no defences bought: David points at the Defence tab, on a card.
            const text = event.killed ? TEXT.henKilled(event.killed) : TEXT.eaten(event.eaten);
            const mood = event.killed ? 'sad' : 'worried';
            sfx(event.killed ? 'sad' : 'nope');
            const advise = !state.defences.length && explainFirst('defence', `${text}\n\n${TEXT.tips.defence}`, mood, () => ui.highlight('defence'), { later: TEXT.tips.defence });
            if (!advise) ui.say(text, mood, 7000);
        }
    }

    /**
     * El taser de papá (taser.js): a boy zapped at the fence. The bolt, a
     * word over what it hit, and David on how it went: a clean zap is an
     * everyday line, a mishap is news.
     */
    function onTaser(event) {
        const t = TEXT.taser;
        if (event.type === 'taserPetBack') return routine('taserPetBack', t.petBack(event.pet), 'happy', 6000);
        if (event.type === 'taserRobotDone') {
            sfx('boom');
            return ui.say(t.robotDone, 'worried', 8000);
        }
        const at = event.outcome === 'self' ? { x: event.from.x, y: event.from.y } : event.at || { x: event.x, y: event.y };
        sfx('zap');
        scene.zap(event.from, at.x, at.y);
        scene.float(t.float[event.outcome], at.x, at.y - 14, '');
        if (event.outcome === 'zapped') return routine(`taser-${event.kind}`, pick(t.zapped[event.kind])(event.name), 'happy', 6000);
        if (event.outcome === 'hen' && event.fried) sfx('sad');
        const line = { self: t.self, hen: event.fried ? t.hen : t.henGold, pet: (name) => t.pet(name, event.pet), robot: t.robot }[event.outcome];
        ui.say(line(event.name), event.outcome === 'hen' && !event.fried ? 'surprised' : 'worried', 8000);
    }

    /** The gallinazo is tapped: lime the coops, if the cash covers the cal. */
    function lime() {
        const t = TEXT.disease;
        const result = limeCoops(world);
        if (!result) return;
        if (result.broke) {
            sfx('nope');
            ui.say(t.broke(formatPesos(S.calCost(state))), 'worried', 5000);
            return;
        }
        sfx('shoo');
        scene.float('☁️ cal', world.disease.x, world.disease.y + 70, '');
        if (result.stopped) setTimeout(() => sfx('croak'), 300);
        ui.say(result.stopped ? t.limed : t.limedFailed, result.stopped ? 'happy' : 'worried', 7000);
    }

    /** Disease: the gallinazo, hens falling sick, dying and culled, the end of it, and the vet's rounds. */
    let sickSaidAt = -Infinity;
    function onDisease(event) {
        const t = TEXT.disease;
        const { type } = event;
        if (type === 'diseaseOmen') {
            sfx('croak');
            const pesos = formatPesos(event.cal);
            if (!explainFirst('disease', t.omenFirst(pesos), 'worried')) ui.say(pick(t.omen)(pesos), 'worried', 7000);
        }
        if (type === 'diseaseStart') {
            sfx('sneeze');
            if (!explainFirst('sick', t.first, 'worried')) ui.say(t.outbreak(event.count), 'worried', 7000);
            sickSaidAt = performance.now();
        }
        if (type === 'diseaseFizzled') ui.say(t.fizzled, 'happy', 6000);
        if (type === 'henSick') {
            sfx('sneeze');
            scene.float('🤧', event.x, event.y - 16, 'small');
            // A reminder that tapping helps, at most every 20 s while it spreads.
            if (performance.now() - sickSaidAt > 20_000) {
                sickSaidAt = performance.now();
                ui.say(t.outbreak(world.hens.filter((h) => h.sick).length), 'worried', 5000);
            }
        }
        if (type === 'henDiedSick') {
            sfx('kill');
            scene.float(pick(t.died), event.x, event.y - 12, 'small');
        }
        if (type === 'henCulled') {
            sfx('kill');
            scene.float(pick(t.culled), event.x, event.y - 14, 'small');
        }
        if (type === 'diseaseOver') {
            sfx(event.dead + event.culled ? 'sad' : 'fanfare');
            // After the first deaths without the vaccine, David points at the Defence tab, on a card.
            const text = t.over(event.dead, event.culled);
            const advise = event.dead + event.culled > 0 && !S.hasDefence(state, 'vacunacion')
                && explainFirst('vacunacion', `${text}\n\n${t.tip}`, 'sad', () => ui.highlight('defence'), { later: t.tip });
            if (!advise) ui.say(text, 'sad', 8000);
        }
        if (type === 'vetRound') scene.float(`${t.vetFloat} −${formatPesos(event.pesos)}`, 40, YARD.top, 'small');
    }

    /** La escopeta went off: a bang where it landed, and David on what it hit (the worst first). */
    function onShot(result) {
        const t = TEXT.escopeta;
        scene.blast(result.x, result.y);
        scene.float(t.bang, result.x, result.y - 10, 'bang');
        sfx('bang');
        if (sayHits(result, t)) return;
        if (result.gallinazo) ui.say(result.gallinazo === 'clean' ? t.gallinazo : t.gallinazoSick, result.gallinazo === 'clean' ? 'surprised' : 'worried', 8000);
        else if (result.vacuna) ui.say(t.vacuna, 'surprised', 8000);
        else if (result.kill) ui.say(pick(t.killed[result.kill]), 'happy', 6000);
        else ui.say(pick(t.miss), 'worried', 5000);
    }

    /**
     * Don Efraín and his tower: the laser's beep, his shot (a streak from the
     * tower, then what it hit, or the target's answer to a miss), a missed
     * vacuna man shooting hens, and the wage.
     */
    function onGuard(event) {
        const t = TEXT.guard;
        const { type } = event;
        if (type === 'guardAim') sfx(event.laser ? 'laser' : 'tick');
        if (type === 'guardPaid') scene.float(t.paid(formatPesos(S.guardWage(state))), GUARD.x, GUARD.y - 44, 'small');
        if (type === 'guardAsleep') ui.say(t.sleeps(formatPesos(S.guardWage(state))), 'worried', 8000);
        if (type === 'guardAwake') ui.say(t.wakes, 'happy', 6000);
        if (type === 'vacunaShot') {
            scene.tracer(event.from, event.x, event.y);
            sfx('crack');
            setTimeout(() => sfx('kill'), 100);
            for (const dx of [-5, 0, 5]) scene.float('🪶', event.x + dx, event.y - 4, 'small');
        }
        if (type === 'vacunaFled' && event.hens) ui.say(t.shotBack(event.hens), 'sad', 9000);
        if (type !== 'guardShot') return;
        // Shot at the gate (orders to shoot first): nobody is waiting for an answer any more.
        if (world.vacuna?.phase !== 'here') closeVacuna?.();
        scene.tracer(event.from, event.x, event.y);
        scene.float(t.crack, event.x, event.y - 10, 'bang');
        sfx('crack');
        if (sayHits(event, t) || !event.last) return; // a burst: David speaks after its last round
        if (event.vacuna) ui.say(event.first ? t.vacunaFirst : t.vacuna, 'surprised', 8000);
        else if (event.kill) ui.say(pick(t.killed[event.kill]), 'happy', 6000);
        else ui.say(t.missed[event.target], 'worried', 8000);
    }

    /**
     * What a shot (la escopeta's or Don Efraín's) hit besides a threat or a
     * vacuna man: vehicles going up, sounds and feathers, and David on the
     * worst of it, in the lines of `t`. Returns true if he said anything.
     */
    function sayHits({ x, y, hens, neighbour, nephews, robot, chicks, pets, inspector, veganos, viral = [], ladron, gallero, sicarios, mensajero, camioneta, vehicles = [] }, t) {
        vehicles.forEach((v, i) => {
            setTimeout(() => {
                scene.explode(v.x, v.y);
                sfx('boom');
                scene.float('¡BUUUM!', v.x, v.y - 30, 'bang');
            }, 60 + i * 250); // a chain of them goes off one after another
        });
        if (inspector) closeInspector?.();
        // La oficina's camioneta: two men in a Toyota come for David.
        if (camioneta) {
            ui.say(TEXT.oficina.blown, 'surprised', 10000);
            setTimeout(openRuletaRusa, 4000);
            return true;
        }
        if (neighbour || nephews.length || mensajero || pets.length || inspector || veganos || ladron || gallero) setTimeout(() => sfx('yelp'), 150);
        else if (robot) setTimeout(() => sfx('zap'), 120);
        else if (hens || chicks) setTimeout(() => sfx('kill'), 120);
        if (hens) for (const dx of [-6, 0, 6]) scene.float('🪶', x + dx, y, 'small');
        if (sicarios) {
            // Dead sicarios: what their jackets had, and David on it.
            const s = TEXT.sicarios;
            const loot = formatPesos(sicarios.loot);
            if (sicarios.loot) scene.float(`+${loot}`, x, y - 22, 'gold');
            const line = vehicles.some((v) => v.kind === 'sicarios') ? s.blown(loot) : sicarios.crashed ? (sicarios.loot ? s.crashed(loot) : s.driver) : s.parrillero(loot);
            ui.say(line, 'surprised', 10000);
            return true;
        }
        if (nephews.length) {
            setTimeout(() => sfx('sad'), 700);
            ui.say(t.nephew(nephews), 'sad', 9000);
        } else if (mensajero) ui.say(mensajero === 'letter' ? TEXT.oficina.shotMessenger : TEXT.oficina.shotMessengerHome, 'sad', 9000);
        else if (vehicles.length) ui.say(t.vehicle[vehicles[0].kind], 'surprised', 10000);
        else if (veganos) ui.say(viral.length ? TEXT.veganos.shot : TEXT.veganos.shotNoBuyers, 'sad', 10000);
        else if (inspector) ui.say(TEXT.inspector.shot, 'surprised', 9000);
        else if (ladron) ui.say(TEXT.ladron.shot, 'surprised', 8000);
        else if (gallero) ui.say(TEXT.gallera.shot(gallero), 'surprised', 9000);
        else if (neighbour) ui.say(t.neighbour(neighbour), 'sad', 9000);
        else if (pets.length) ui.say(t.pet(pets), 'sad', 9000);
        else if (hens) ui.say(t.hen(hens), 'sad', 8000);
        else if (chicks) ui.say(t.chick(chicks), 'sad', 8000);
        else if (robot) ui.say(t.robot, 'worried', 8000);
        else return false;
        return true;
    }

    /**
     * The feed ran out. Too broke for a sack, the first time, the agropecuaria
     * sends one free (David explains in a card). Otherwise David warns, and
     * when a sack is out of reach he says how to earn one.
     */
    function feedOut() {
        if (S.giftFeed(state)) {
            sfx('moto');
            scene.deliver();
            scene.float(pick(TEXT.feedDelivered), NEIGHBOUR.gateX, 132, 'small');
            ui.ask(TEXT.feedGift(formatPesos(S.feedCost(state))), [{ label: TEXT.feedGiftOk, primary: true }], 'surprised');
            warned.hungry = false;
            return;
        }
        warned.hungry = true;
        sfx('nope');
        if (S.feedBroke(state)) {
            ui.say(TEXT.hungryBroke(formatPesos(S.SACK_COST)), 'worried', 9000);
        } else {
            ui.say(TEXT.hungry, 'worried', 7000);
            ui.highlight('feed');
        }
    }

    /** An old hen died: a sad sting and a floater; David says so, at most every 30 s (they tend to go in a row). */
    let mournedAt = -Infinity;
    function henDied({ x, y }) {
        sfx('sad');
        scene.float(pick(TEXT.oldAgeFloat), x, y - 10, 'small');
        if (performance.now() - mournedAt < 30_000) return;
        mournedAt = performance.now();
        routine('oldAge', pick(TEXT.oldAge), 'sad', 7000);
    }

    /**
     * Something is after the farm: a threat at the fence or in the yard (not
     * running off), the gallinazo or an outbreak, la vacuna, the police or the
     * sister on their way or at the gate, a refused vacuna man walking off,
     * the inspector on his way to la planta, the vegans at its corral, or a
     * meat thief (until he's off without a sack). The music goes tense.
     */
    function underAttack() {
        const { threat: t, vacuna: v, police: p, family: f, disease: d, inspector: i, veganos: g, ladron: l } = world;
        return (d && d.phase !== 'leaving') || (t && t.phase !== 'flee') || (v && (v.phase !== 'leaving' || v.refused)) || (p && p.phase !== 'leaving') || (f && f.phase !== 'leaving') || (i && i.phase !== 'leaving') || (g && g.phase !== 'leaving') || (l && (l.phase !== 'flee' || l.sack?.count));
    }

    /** Closes the open funeral question, if any. */
    let closeFamily = null;

    /** The sister at the gate after a shot nephew: pay the funeral, or she takes more. The bar is her patience. */
    function askFamily({ names, demand, colecta }) {
        const t = TEXT.escopeta.family;
        const pesos = formatPesos(demand);
        // After the sicarios it's a colecta, not a demand: giving is up to David, and a no costs nothing.
        closeFamily = ui.ask((colecta ? t.colecta : t.here)(names, pesos), [
            { label: (colecta ? t.give : t.pay)(pesos), primary: true, run: () => {
                const paid = answerFamily(world, true);
                if (paid !== null) ui.say((colecta ? t.gave : t.paid)(formatPesos(paid)), 'sad', 7000);
            } },
            { label: colecta ? t.decline : t.refuse, run: () => {
                const took = answerFamily(world, false);
                if (took !== null) ui.say(colecta ? t.declined : t.took(formatPesos(took)), colecta ? 'sad' : 'worried', 7000);
            } },
        ], 'sad', () => (world.family?.phase === 'here' ? world.family.wait / world.family.waitFull : 0));
    }

    /** Closes the open police question, if any. */
    let closePolice = null;

    /** The police at the gate after a shot neighbour or a blown-up vehicle: pay the fine, or a mordida (a captain takes none). */
    function askPolice({ captain, chiva, why, fine, bribe }) {
        const t = TEXT.escopeta.police;
        const choices = [{ label: t.fine(formatPesos(fine)), primary: true, run: () => {
            const paid = answerPolice(world, 'fine');
            if (paid !== null) ui.say(t.paid(formatPesos(paid)), 'worried', 6000);
        } }];
        if (!captain) choices.push({ label: t.bribe(formatPesos(bribe)), run: () => {
            const paid = answerPolice(world, 'bribe');
            if (paid !== null) ui.say(t.bribed(formatPesos(paid)), 'worried', 6000);
        } });
        const vehicle = chiva === true ? 'chiva' : chiva; // the blown-up vehicle's kind
        closePolice = ui.ask((why ? t.why[why] : captain ? t.captain : vehicle ? t.vehicle[vehicle] : t.here)(formatPesos(fine)), choices, 'worried',
            () => (world.police?.phase === 'here' ? world.police.wait / world.police.waitFull : 0));
    }

    /** Closes the open inspector question, if any. */
    let closeInspector = null;

    /**
     * El inspector de sanidad (potrero.js): on his way, passed, or at la
     * planta with what he found (David answers: the fine, a mordida, the
     * seal), the seal for silence, and the seal coming off.
     */
    function onInspector(event) {
        const t = TEXT.inspector;
        const sealed = formatDuration(INSPECTOR.sealed);
        if (event.type === 'inspectorComing') ui.say(event.boss ? `${t.bossComing}${S.carneUp(state) ? ` ${t.bossCarne}` : ''}` : t.coming, 'worried', event.boss ? 9000 : 6000);
        if (event.type === 'inspectorPassed') routine('inspectorPassed', pick(event.carne ? t.passedCarne : t.passed), 'happy', 6000);
        if (event.type === 'inspectorIgnored') {
            closeInspector?.();
            ui.say(t.ignored(sealed), 'worried', 7000);
        }
        if (event.type === 'plantaReopened') ui.say(t.reopened, 'happy', 6000);
        if (event.type !== 'inspectorHere') return;
        sfx('ominous');
        scene.centerOn(PLANTA.x - 20); // la planta and the inspector on the road, behind the question
        const { boss, level, fine, bribe, fake } = event;
        const choices = [{ label: t.fine(formatPesos(fine)), primary: true, run: () => {
            const r = answerInspector(world, 'fine');
            if (r) ui.say(t.paid(formatPesos(r.paid)), 'worried', 6000);
        } }];
        if (!boss) choices.push({ label: t.bribe(formatPesos(bribe)), run: () => {
            const r = answerInspector(world, 'bribe');
            if (r) ui.say(t.bribed(formatPesos(r.paid)), 'worried', 6000);
        } });
        choices.push({ label: t.seal, run: () => {
            if (answerInspector(world, 'seal')) ui.say(t.sealed(sealed), 'sad', 7000);
        } });
        const stamp = fake ? `${pick(t.caught)} ` : '';
        const hint = boss || state.planta.carne ? '' : ` (${t.hintCarne})`;
        const text = `${boss ? t.boss(formatPesos(fine), stamp) : t.here(t.found[level], formatPesos(fine), stamp)}${hint}`;
        closeInspector = ui.ask(text, choices, 'worried', () => (world.inspector?.phase === 'here' ? world.inspector.wait / world.inspector.waitFull : 0));
    }

    /**
     * Los veganos (potrero.js): at the corral (the camera glides over, and
     * David says to tap them), fed and gone, or the corral opened.
     */
    function onVeganos(event) {
        const t = TEXT.veganos;
        if (event.type === 'veganHere') {
            sfx('whistle');
            scene.centerOn(VEGANOS.x);
            const text = t.here(formatPesos(S.empanadasCost(state)));
            if (!explainFirst('veganos', text)) ui.say(text, 'surprised', 9000);
        }
        if (event.type === 'veganFed') {
            sfx('buy');
            ui.say(t.fed(formatPesos(event.pesos)), 'happy', 8000);
        }
        if (event.type === 'veganFreed') {
            sfx(event.count ? 'sad' : 'nope');
            ui.say(event.count ? t.freed(event.count) : t.freedNone, event.count ? 'sad' : 'worried', 8000);
        }
    }

    /**
     * El ladrón de carne (potrero.js): behind the fence (the camera glides
     * over; the first time David explains, and points at the Candado),
     * stopped by it, chased off (with or without his sack), or gone with it.
     */
    function onLadron(event) {
        const t = TEXT.ladron;
        if (event.type === 'ladronWarn') {
            sfx('warn');
            scene.centerOn(event.x - 40);
            if (!explainFirst('ladron', t.warnFirst)) ui.say(pick(t.warn), 'surprised', 5000);
        }
        if (event.type === 'ladronLocked') {
            sfx('nope');
            ui.say(t.locked, 'happy', 7000);
        }
        if (event.type === 'ladronShooed' || event.type === 'ladronDropped') {
            sfx('shoo');
            scene.float('¡Fuera!', event.x, event.y - 22, 'small');
            ui.say(event.count ? t.dropped(formatNumber(event.count)) : pick(t.shooed), 'happy', 6000);
        }
        if (event.type === 'ladronGone') {
            sfx('sad');
            const line = state.planta.candado ? t.gone : t.goneCandado;
            ui.say(line(formatNumber(event.count), formatPesos(event.pesos)), 'sad', 8000);
        }
    }

    /**
     * El apagón: the power goes (the first time without a generator, David
     * points at the Planta eléctrica), or the generator takes over, and the
     * power comes back (with what went off in la planta's cold room).
     */
    function onApagon(event) {
        const t = TEXT.apagon;
        if (event.type === 'apagonOut') {
            sfx(event.generator ? 'moto' : 'zap');
            if (event.generator) ui.say(t.generator(formatPesos(event.diesel)), 'happy', 7000);
            else if (!explainFirst('apagon', t.outFirst, 'worried')) ui.say(t.out, 'worried', 7000);
        }
        if (event.type === 'apagonBack' && !event.generator) {
            sfx(event.lost ? 'spoil' : 'powerup');
            ui.say(event.lost ? t.backLost(formatNumber(event.lost), formatPesos(event.lostWorth)) : t.back, event.lost ? 'sad' : 'happy', 7000);
        }
    }

    /** Closes the open vacuna question, if any. */
    let closeVacuna = null;

    /**
     * La vacuna at the gate: pay or refuse, or with palanca call the mayor
     * (the first time, David explains what it is). The bar shows how long he waits before taking silence as a no.
     */
    function askVacuna(demand) {
        const first = !state.tips.includes('vacuna');
        if (first) state.tips.push('vacuna');
        const pesos = formatPesos(demand);
        const filmed = S.hasDefence(state, 'camaras') ? TEXT.vacuna.filmed : '';
        const choices = [
            { label: TEXT.vacuna.pay(pesos), primary: true, run: () => {
                const paid = answerVacuna(world, true);
                if (paid !== null) ui.say(TEXT.vacuna.paid(formatPesos(paid)), 'worried', 6000);
            } },
            { label: TEXT.vacuna.refuse, run: () => {
                if (answerVacuna(world, false) !== null) ui.say(TEXT.vacuna.refused, 'worried', 6000);
            } },
        ];
        // Palanca con el alcalde: a third answer, the mayor on the phone.
        if (S.hasDefence(state, 'palanca')) choices.splice(1, 0, { label: TEXT.vacuna.call(formatPesos(S.mayorFee(state, demand))), run: () => {
            const call = callMayor(world);
            if (!call) return;
            sfx('ring');
            if (call.miami) ui.say(TEXT.vacuna.miami, 'worried', 8000);
            else ui.say(TEXT.vacuna.called(formatPesos(call.fee)), 'surprised', 9000);
        } });
        closeVacuna = ui.ask(`${TEXT.vacuna.here(pesos)}${filmed}${first ? `\n\n${TEXT.vacuna.first}` : ''}`, choices, 'worried', () => (world.vacuna?.phase === 'here' ? world.vacuna.wait / world.vacuna.waitFull : 0));
    }

    /**
     * David's goals: announce the next one in his bubble; a met one gets a
     * popup with confetti, the farm paused, and pays when it's collected.
     * Not in the first seconds after loading, nor right after the vacation report.
     */
    let goalsFrom = performance.now() + 15_000;
    function checkGoals() {
        if (celebrating || !state.seenIntro || performance.now() < goalsFrom) return;
        const result = stepGoals(state);
        if (!result) return;
        if (!result.done) return ui.say(TEXT.goalNew(result.next.text), 'happy', 7000);
        celebrating = true;
        sfx('fanfare');
        ui.celebrate(result.done, result.next, () => {
            celebrating = false;
            collectGoal(state); // the farm stood still, so the goal is still met
            sfx('coin');
            scene.float(`+${formatPesos(result.done.reward)}`, scene.centerX(), 60, 'gold');
            persist();
        });
    }

    /**
     * La gallera: a rival comes up the hill (the first time David explains,
     * and the camera goes over), one goes home unfought while a gallo was
     * ready, and a fight ends: the winnings, or the dead gallo.
     */
    /**
     * Los sicarios: the moto coming (the engine, an alarm, the camera over the
     * yard; the first time David says who sent them), the parrillero's rounds
     * (a streak, and feathers if a hen fell, or a ding off the tower), the
     * getaway, and a moto stopped at the checkpoint.
     */
    /**
     * Los Muchachos: their jefe's offer at the gate (it waits for an answer, a
     * reload asks again), and their colaboración when they come for it.
     */
    function onMuchachos(event) {
        const t = TEXT.muchachos;
        if (event.type === 'muchachosOffer') {
            sfx('ominous');
            askMuchachos();
        }
        if (event.type === 'muchachosToma') playToma();
        if (event.type === 'muchachosLetter') {
            sfx('ominous');
            askPatron();
        }
        if (event.type === 'muchachosCut' && event.pesos) {
            sfx('nope');
            scene.float(`−${formatPesos(event.pesos)}`, MUCHACHOS.parkX + 24, 120, '');
            const pct = (share) => Math.round(share * 100);
            routine(event.share >= MUCHACHOS.cut.max ? 'muchachosCapped' : 'muchachosCut', event.share >= MUCHACHOS.cut.max ? t.capped(formatPesos(event.pesos), pct(event.share)) : t.cut(formatPesos(event.pesos), pct(event.share), pct(event.next)), 'worried', 8000);
        }
    }
    let closeMuchachos = null;
    function askMuchachos() {
        if (state.muchachos?.phase !== 'offer' || closeMuchachos) return;
        const t = TEXT.muchachos;
        const answer = (yes) => () => {
            closeMuchachos = null;
            if (!answerMuchachos(state, yes)) return;
            if (yes) {
                sfx('buy');
                if (!explainFirst('muchachos', t.first, 'worried')) ui.say(t.accepted, 'worried', 9000);
            } else ui.say(t.refused, 'worried', 8000);
            persist();
        };
        scene.centerOn(MUCHACHOS.parkX + 60);
        closeMuchachos = ui.ask(state.muchachos.tomas ? t.after : t.offer, [
            { label: t.accept, primary: true, run: answer(true) },
            { label: t.refuse, run: answer(false) },
        ], 'worried');
        state.muchachos.asked = true;
    }

    /**
     * La toma, over the farm standing still (a reload plays it again, without
     * doing it twice): night falls, their camioneta drives up, they shoot the
     * hens and set the best coop on fire, and drive off. Then a card of what
     * was lost, the zorro slipping in behind them, and the offer again.
     */
    function playToma() {
        if (raiding || state.muchachos?.phase !== 'toma') return;
        raiding = true;
        setAiming(false);
        sfx('ominous');
        scene.playToma({
            shoot: () => {
                const spots = tomaShoot(world);
                for (const spot of spots.slice(0, 12)) scene.float('✚', spot.x, spot.y - 8, 'small');
                sfx('kill');
                return spots;
            },
            burn: () => {
                const i = tomaBurn(state);
                if (i >= 0) sfx('boom');
                return i;
            },
            done: () => {
                const lost = endToma(state);
                persist();
                if (!lost) {
                    raiding = false;
                    return;
                }
                const t = TEXT.muchachos;
                const rows = [
                    { icon: '🐔', label: t.toma.hens(lost.hens), value: `−${formatNumber(lost.hens)}`, bad: true },
                    lost.coop && { icon: '🔥', label: t.toma.coop(lost.coop.from, lost.coop.to), bad: true },
                    state.guard && { icon: '🗼', label: t.toma.guard },
                    S.hasDefence(state, 'firulais') && { icon: '🐕', label: t.toma.dog },
                    state.escopeta && { icon: '🔫', label: t.toma.escopeta },
                ].filter(Boolean);
                ui.report({ mood: 'sad', title: t.toma.title, intro: t.toma.intro(lost.tomas), rows, net: -lost.pesos, netLabel: t.toma.lost, ok: t.toma.ok }, () => {
                    raiding = false;
                    // The zorro got in behind them: nobody's guarding anything now.
                    if (!world.threat && state.hens > 1) spawn(world, 'fox', null);
                    setTimeout(askMuchachos, 2500);
                });
            },
        }, TEXT.muchachos.toma.night, () => sfx('bang'));
    }

    /**
     * El patrón's last letter (it waits for an answer, a reload asks again):
     * sell him the finca, or say no and go to la ruleta rusa, after which he
     * has it all the same.
     */
    let closePatron = null;
    function askPatron() {
        const m = state.muchachos;
        if (m?.letter !== 'waiting' || closePatron) return;
        const t = TEXT.muchachos.patron;
        const answer = (sell) => () => {
            closePatron = null;
            if (!answerPatron(state, sell)) return;
            persist();
            if (sell) return confess();
            ui.say(t.taken, 'worried', 8000);
            setTimeout(openRuletaRusa, 3500);
        };
        closePatron = ui.ask(t.letter[m.phase === 'on' ? 'paid' : 'war'], [
            { label: t.sell, primary: true, run: answer(true) },
            { label: t.refuse, run: answer(false) },
        ], 'surprised');
    }

    /**
     * Vender la finca: la abuela's confession over the farm standing still,
     * the blessings it brings counted out; then the new farm (the save
     * replaced, the page loaded again without the title screen).
     */
    function confess() {
        if (selling || !soldOff(state)) return;
        selling = true;
        closeMuchachos?.();
        const t = TEXT.bendiciones;
        const gain = blessingsFor(state);
        const dead = sins(state);
        const total = state.bendiciones.n + gain.total;
        const rows = [
            { icon: '💰', label: t.earned(formatPesos(state.stats.earned)), value: `+${formatNumber(gain.earned)} 🙏` },
            { icon: '🕯️', label: dead ? t.sins(formatNumber(dead)) : t.noSins, value: `+${formatNumber(gain.sins)} 🙏`, bad: dead > 0 },
            { icon: '🏡', label: t.fincas(state.bendiciones.fincas + 1) },
        ];
        sfx('ominous');
        ui.report({ mood: 'sad', title: t.title, intro: t.intro(state.muchachos?.sale === 'ruleta'), rows, netLabel: t.total, netText: `${formatNumber(total)} 🙏 · +${Math.round(total * BENDICIONES.each * 100)}%`, net: 1, ok: t.ok }, () => {
            const next = sellFinca(state);
            resetting = true; // the old farm saves nothing over the new one
            S.save(next);
            try {
                sessionStorage.setItem(FRESH_KEY, '1');
            } catch {
                // No storage: the title screen shows first.
            }
            location.reload();
        });
    }

    /** La oficina: the kid on the bicycle and the letter he drops at the gate. */
    function onOficina(event) {
        if (event.type === 'oficinaComing') ui.say(TEXT.oficina.coming, 'worried', 7000);
        if (event.type === 'oficinaLetter') {
            sfx('ominous');
            askLetter();
        }
    }

    /**
     * La oficina's waiting letter (it stays until answered, a reload brings it
     * back): pay or tear up the first two, accept or refuse the invitation.
     * Refused, la ruleta rusa.
     */
    let closeLetter = null;
    function askLetter() {
        const letter = state.oficina?.letter;
        if (!letter || closeLetter) return;
        const t = TEXT.oficina;
        const pesos = formatPesos(letter.demand);
        const answer = (choice, then) => () => {
            closeLetter = null;
            const result = answerLetter(state, choice);
            if (result) then(result);
            persist();
        };
        const choices = letter.level < 2 ? [
            { label: t.pay(pesos), primary: true, run: answer('pay', (r) => {
                if (r.broke) {
                    ui.say(t.broke(pesos), 'worried', 6000);
                    setTimeout(askLetter, 3000);
                    return;
                }
                sfx('buy');
                ui.say(t.paid(pesos), 'worried', 7000);
            }) },
            { label: t.ignore, run: answer('ignore', (r) => ui.say(r.level === 2 ? t.sufragioIgnored : t.ignored, 'worried', 9000)) },
        ] : [
            { label: t.accept, primary: true, run: answer('accept', () => {
                sfx('fanfare');
                ui.say(t.deal, 'surprised', 14000);
            }) },
            { label: t.refuse, run: answer('refuse', () => {
                ui.say(t.taken, 'worried', 8000);
                setTimeout(openRuletaRusa, 3500);
            }) },
        ];
        closeLetter = ui.ask(t.letter[letter.level](pesos, letter.n), choices, letter.level === 2 ? 'surprised' : 'worried');
    }

    /**
     * La ruleta rusa at el patrón's finca, over the farm standing still (a
     * reload brings it back: there's no getting out of it). The bullet wipes
     * the save on the spot and the game is over; otherwise la oficina starts
     * over and el patrón keeps something.
     */
    function openRuletaRusa() {
        if (roulette || !state.oficina?.ruleta) return;
        roulette = true;
        closeLetter?.();
        closeLetter = null;
        const t = TEXT.oficina;
        ui.ruletaRusa({
            pull() {
                if (!pullTrigger()) return false;
                resetting = true; // nothing saves over the end
                S.wipe();
                // David lies against the house on the title screen, even if the page closes before the obituary.
                try {
                    localStorage.setItem(RIP_KEY, '1');
                } catch {
                    // No storage: the title screen shows him alive.
                }
                return true;
            },
            survived() {
                // A no to el patrón's offer for the finca: he has it all the same.
                if (state.muchachos?.sale === 'ruleta') {
                    state.oficina.ruleta = false;
                    persist();
                    return TEXT.muchachos.patron.survived;
                }
                const sting = survive(state);
                persist();
                if (sting.kind === 'cash' && sting.pesos) return t.stings.cash(formatPesos(sting.pesos));
                if (sting.kind === 'channel') return t.stings.channel(S.channelDef(sting.id).name);
                return t.stings.nothing;
            },
            dead: { hens: formatNumber(state.hens), earned: formatPesos(state.stats.earned) },
        }, (dead) => {
            if (dead) {
                // Back to the title screen, where David lies against the house (RIP_KEY, set in pull).
                const url = new URL(location.href);
                url.searchParams.delete('nointro'); // which would skip the title screen
                location.replace(url);
                return;
            }
            roulette = false;
            goalsFrom = Math.max(goalsFrom, performance.now() + 3000);
            if (soldOff(state)) confess();
        });
    }

    function onSicarios(event) {
        const t = TEXT.sicarios;
        if (event.type === 'sicariosComing') {
            sfx('moto');
            sfx('warn');
            scene.centerOn(130);
            // The first time explained on a card; its tip id also shows the defences against them from now on.
            if (!explainFirst('sicarios', t.comingFirst(event.gallero))) ui.say(pick(t.coming), 'surprised', 9000);
        }
        if (event.type === 'sicariosShot') {
            scene.tracer(event.from, event.x, event.y);
            sfx('crack');
            if (event.hen) {
                setTimeout(() => sfx('kill'), 100);
                for (const dx of [-5, 0, 5]) scene.float('🪶', event.x + dx, event.y - 4, 'small');
            }
            if (event.nephew || event.neighbour) {
                setTimeout(() => sfx('yelp'), 100);
                if (event.nephew) setTimeout(() => sfx('sad'), 700);
                ui.say(event.nephew ? t.nephew(event.nephew) : t.neighbour(event.neighbour), 'sad', 10000);
            }
            if (event.tower && !warned.sicariosBack) {
                warned.sicariosBack = true;
                ui.say(t.backAtTower, 'worried', 6000);
            }
        }
        if (event.type === 'sicariosGone') {
            warned.sicariosBack = false;
            if (event.riders === 2 && !event.people) ui.say(event.hens ? t.gone(event.hens) : t.goneNone, 'sad', 9000); // after a shot nephew or neighbour, David's line about them stays up
            if (event.hens) setTimeout(() => sfx('sad'), 400);
        }
        if (event.type === 'sicariosStopped') ui.say(event.by === 'muchachos' ? TEXT.muchachos.sicarios : t.stopped, 'happy', 8000);
    }

    /** A tap on a rival gallero away from the pit, on his way to the cages or back: caught. Returns true if he was there. */
    function catchTramposo(x, y, radius) {
        const spot = sneaking(state.gallera?.rival) && rivalSpot(state);
        if (!spot || Math.abs(spot.x - x) > radius + 7 || y > spot.y + 4 || y < spot.y - 22) return false;
        const gallero = catchRival(state);
        sfx('shoo');
        scene.float('¡Pillado!', spot.x, spot.y - 24, 'small');
        ui.say(TEXT.gallera.caught(gallero), 'surprised', 7000);
        return true;
    }

    function onGallera(event) {
        const t = TEXT.gallera;
        const r = GALLERA.rival;
        // The tramposo: off to the cages (the camera goes over), caught by Brayan, back at the pit after pouring.
        if (event.type === 'galleraSneak') {
            sfx('warn');
            scene.centerOn(CAGE_SPOT.x);
            if (!explainFirst('galleraSneak', t.sneakFirst(event.gallero), 'worried')) ui.say(t.sneak(event.gallero), 'worried', 9000);
        }
        if (event.type === 'galleraCaught') {
            sfx('shoo');
            scene.float('¡Pillado!', CAGE_SPOT.x, CAGE_SPOT.y - 24, 'small');
            ui.say(t.caughtBrayan(event.gallero), 'happy', 7000);
        }
        if (event.type === 'galleraPoured') ui.say(t.poured(event.gallero), 'worried', 6000);
        if (event.type === 'galleraRival') {
            sfx('crow');
            if (scene.onScreen(r.x)) scene.float('¡Pelea!', r.x, r.y - 24, 'small');
            if (!state.tips.includes('galleraFirst')) {
                scene.centerOn(GALLERA.x);
                explainFirst('galleraFirst', t.rivalFirst(event.gallero, event.name, event.fuerza), 'surprised', () => ui.highlight('gallera'));
            } else {
                ui.say(t.rivalCame(event.gallero, event.name, event.fuerza), 'surprised', 5000);
            }
        }
        if (event.type === 'galleraRivalLeft' && fighter(state) >= 0) ui.say(t.rivalLeft(event.gallero), 'worried', 5000);
        if (event.type === 'galleraFight') {
            scene.galleraDone(event.won);
            if (event.won) {
                sfx('fanfare');
                scene.float(`+${formatPesos(event.pesos)}`, GALLERA.x, GALLERA.y - 24, 'gold');
                ui.say(`${t.won(event.name, event.rival.name, formatPesos(event.pesos), event.wins)}${event.poisoned ? ` ${t.poisonedWon(event.name)}` : ''}`, 'surprised', 8000);
                return;
            }
            sfx('sad');
            scene.float('✝', GALLERA.x - 8, GALLERA.y - 14, 'small');
            const first = event.planta && !state.tips.includes('galleraLoss');
            if (first) state.tips.push('galleraLoss');
            ui.say(`${event.poisoned ? `${t.poisonedLost(event.name)} ` : ''}${t.lost(event.name, event.rival.name, formatPesos(event.pesos), event.planta)}${first ? ` ${t.firstLoss}` : ''}`, 'sad', 9000);
        }
    }

    /**
     * La planta: hens off on their own (David says so the first time), bodies
     * carted off, pieces made (a chop and feathers, if it's on screen), la
     * abuela's pillows sold, and a warning once when the storage fills up.
     */
    function onPlanta(event) {
        if (event.type === 'plantaSent' && event.auto && !state.tips.includes('plantaFirstAuto')) {
            state.tips.push('plantaFirstAuto');
            ui.say(TEXT.planta.firstAuto(event.count), 'sad', 7000);
        }
        if (event.type === 'bodyCarted') {
            scene.float('🌭', event.x, event.y - 10, 'small');
            if (!state.tips.includes('plantaBody')) {
                state.tips.push('plantaBody');
                ui.say(TEXT.planta.firstBody, 'sad', 6000);
            }
        }
        // La abuela sold a pillow: pesos over the porch, where she sews.
        if (event.type === 'plantaAlmohada' && scene.onScreen(ABUELA_X)) scene.float(`🪶 +${formatPesos(event.pesos)}`, ABUELA_X, 78, 'small');
        if (event.type === 'plantaMade') {
            if (scene.onScreen(PLANTA.x)) {
                sfx('chop');
                scene.float('🪶', PLANTA.x - 10 + Math.random() * 20, PLANTA.y - 20, 'small');
            }
            const def = S.plantaDef(state);
            if (state.planta.stock >= def.store && !warned.plantaFull) {
                warned.plantaFull = true;
                ui.say(TEXT.planta.full(def.product[1]), 'worried', 7000);
            }
        }
    }

    /** A sales channel collected: a pesos floater over the gate, and a word from David now and then. */
    function onChannelSold({ id, count, pesos, fine, broken, sealed, picket, seized }) {
        const def = S.channelDef(id);
        if (def.meat) {
            if (picket) {
                ui.say(TEXT.veganos.picket(def.name), 'worried', 6000);
            } else if (sealed) {
                ui.say(TEXT.inspector.sealedSale(def.name), 'worried', 6000);
            } else if (count) {
                sfx('coin');
                warned.plantaFull = false;
                scene.float(`+${formatPesos(pesos)}`, def.visit.stopX, 132, 'gold');
                routine(`sold-${id}`, TEXT.meatSold[id](formatNumber(count), S.plantaDef(state).product[count === 1 ? 0 : 1], formatPesos(pesos)), 'happy', 4500, PAID);
            } else {
                routine(`empty-${id}`, TEXT.meatEmpty(def.name), 'worried', 5000);
            }
            return;
        }
        if (count) warned.basketFull = false;
        if (fine && !seized) sfx('nope');
        else if (count && id !== 'tienda') sfx('coin');
        if (broken) scene.float(TEXT.broke(broken), NEIGHBOUR.gateX, 126, 'small');
        if (id === 'tienda') {
            if (count) scene.float(`fiado ${formatPesos(pesos)}`, NEIGHBOUR.gateX, 132, 'small');
        } else if (id === 'chiva') {
            if (count) scene.float(`+${formatPesos(pesos)}`, S.channelDef('chiva').stopX, 118, 'gold');
            if (count) routine('sold-chiva', TEXT.chivaSold(formatNumber(count), formatPesos(pesos)), 'happy', 4500, PAID);
            else routine('empty-chiva', TEXT.chivaEmpty, 'worried');
        } else if (id === 'super') {
            if (fine) ui.say(TEXT.superFined(formatNumber(S.channelDef('super').take - count), formatPesos(fine)), 'worried', 7000);
            else routine('sold-super', TEXT.superSold(formatNumber(count), formatPesos(pesos)), 'happy', 4500, PAID);
        } else if (id === 'liquido' && count) {
            routine('sold-liquido', TEXT.liquidoSold(formatNumber(count), formatPesos(pesos)), 'happy', 4500, PAID);
        } else if (id === 'lavado') {
            if (count) scene.float(`+${formatPesos(pesos)}`, def.visit.stopX, 132, 'gold');
            if (seized) {
                setTimeout(() => sfx('whistle'), 400);
                ui.say(TEXT.oficina.raid(formatPesos(seized)), 'surprised', 11000);
            } else if (count) routine('sold-lavado', TEXT.oficina.lavadoSold(formatNumber(count), formatPesos(pesos)), 'happy', 6000, PAID);
            else routine('empty-lavado', TEXT.oficina.lavadoEmpty, 'worried', 6000);
        }
    }

    /* ---------- loop: fixed simulation steps, render every frame ---------- */

    let last = performance.now();
    let acc = 0;
    // The farm's own clock for animation: it stands still while paused, so hens freeze mid-step.
    let farmTime = last;
    function frame(now) {
        // Cap the frame time: a hidden tab is caught up by offline.js instead, on return.
        // The ⏩ speed runs more simulation steps per real millisecond.
        const dt = Math.min(Math.max(0, now - last), 1000);
        last = now;
        if (!frozen()) {
            farmTime += dt;
            acc += dt * state.speed;
            while (acc >= TICK_MS) {
                stepWorld(world, TICK_MS / 1000);
                acc -= TICK_MS;
            }
        }
        handleEvents();
        if (!frozen()) checkGoals();
        scene.draw(farmTime, dt / 1000); // real dt: panning still works while paused
        if (!celebrating && !reporting && !spinning && !roulette && !explaining) tips(paused ? 0 : dt / 1000); // no tip behind a popup, where it would be missed
        laterCard();
        // La escopeta's button: up while there's something to shoot; aiming ends when the target is gone.
        const shootable = canShoot(world);
        audio.setMood(underAttack() ? 'tense' : 'calm');
        audio.hold(paused);
        showDarkness();
        if (aiming && (!shootable || frozen())) setAiming(false);
        ui.update(now, { worried: state.feed <= 0 || state.groundEggs.length >= EGG.groundCap, paused, shoot: !shootable ? 'off' : aiming ? 'aiming' : 'ready', muted: audio.muted, music: audio.musicOn });
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    /* ---------- saving ---------- */

    let hiddenAt = 0; // when the tab was hidden (0: it isn't); see the visibilitychange handler below
    const persist = () => {
        if (resetting) return;
        state.pending = pendingVisits(world); // who's at the gate (or in the yard) comes back after a reload
        // A hidden tab doesn't run the farm: saved as of when it was hidden, so a load catches up that time too.
        S.save(state, document.hidden && hiddenAt && !frozen() ? hiddenAt : Date.now());
    };
    setInterval(persist, AUTOSAVE_MS);
    window.addEventListener('pagehide', persist);

    /**
     * Back from an absence. A vacation (OFFLINE.reportAfter or longer) opens
     * David's report card over the paused farm, one row per thing that
     * happened; a shorter absence only gets a remark if a threat struck.
     */
    function reportAway(report) {
        if (report && !report.vacation && (report.killed || report.eaten || report.sick)) ui.say(TEXT.whileAway(report), report.killed || report.sick ? 'sad' : 'worried', 8000);
        if (!report?.vacation) return;
        const t = TEXT.away;
        const n = formatNumber;
        const rows = [
            { icon: '🥚', label: t.laid, value: n(report.laid) },
            { icon: '🧺', label: t.collected, value: report.collected ? n(report.collected) : t.none },
            report.sold && { icon: '💰', label: t.sold(n(report.sold)), value: `+${formatPesos(report.earned)}` },
            report.meat && { icon: '🍗', label: t.meat(n(report.meat)), value: `+${formatPesos(report.meatEarned)}` },
            report.almohadas && { icon: '🪶', label: t.almohadas(n(report.almohadas)), value: `+${formatPesos(report.almohadaEarned)}` },
            report.spent && { icon: '🧳', label: t.spent, value: `−${formatPesos(report.spent)}` },
            report.fines && { icon: '📋', label: t.fines, value: `−${formatPesos(report.fines)}`, bad: true },
            report.seized && { icon: '🚨', label: t.seized, value: `−${formatPesos(report.seized)}`, bad: true },
            report.vacuna && { icon: '🕶️', label: t.vacuna, value: `−${formatPesos(report.vacuna)}`, bad: true },
            report.muchachos && { icon: '🛻', label: t.muchachos, value: `−${formatPesos(report.muchachos)}`, bad: true },
            report.inspector && { icon: '🥼', label: t.inspector, value: `−${formatPesos(report.inspector)}`, bad: true },
            report.freed && { icon: '🪧', label: t.freed(report.freed), bad: true },
            report.stolen && { icon: '🥷', label: t.stolen, value: formatNumber(report.stolen), bad: true },
            report.sicarios && { icon: '🏍️', label: TEXT.sicarios.away(report.sicarios), bad: true },
            report.apagon && { icon: '🕯️', label: t.apagon, value: formatNumber(report.apagon), bad: true },
            report.diesel && { icon: '⛽', label: t.diesel, value: `−${formatPesos(report.diesel)}` },
            report.spoiled && { icon: '🤢', label: t.spoiled, value: n(report.spoiled), bad: true },
            report.hungry && { icon: '🌽', label: t.hungry, bad: true },
            report.killed && { icon: '🕯️', label: t.killed(report.killed), bad: true },
            report.sick && { icon: '🔥', label: t.sick(report.sick), bad: true },
            report.eaten && { icon: '🐀', label: t.eaten, value: n(report.eaten), bad: true },
            report.stopped && { icon: '🛡️', label: t.stopped, value: n(report.stopped) },
        ].filter(Boolean);
        const capped = report.away > report.seconds + 60;
        reporting = true;
        ui.report({
            mood: report.killed || report.sick ? 'sad' : report.hungry || report.fines || report.seized || report.eaten || report.inspector ? 'worried' : 'happy',
            title: t.title,
            intro: t.trip(formatDuration(report.away), pick(OFFLINE.trips), capped && formatDuration(report.seconds)),
            rows,
            net: report.net,
            netLabel: t.net,
            ok: t.ok,
        }, () => {
            reporting = false;
            goalsFrom = Math.max(goalsFrom, performance.now() + 3000); // a goal popup doesn't follow right on top of it
            // The report already says the feed ran out: no separate warning on top of it.
            if (report.hungry && state.feed <= 0 && S.feedBroke(state)) feedOut();
            else if (report.hungry) {
                warned.hungry = true;
                ui.highlight('feed');
            }
        });
    }

    // A background tab doesn't run the game loop: catch up the hidden time on return.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            hiddenAt = Date.now();
            persist();
        } else if (hiddenAt && frozen()) {
            hiddenAt = 0; // paused stays paused: nothing happened while the tab was hidden
        } else if (hiddenAt) {
            // The live world is still there: who's at the fence, the gate or on the road isn't sent again.
            const report = catchUp(state, (Date.now() - hiddenAt) / 1000, { threat: !!world.threat, vacuna: !!world.vacuna, chiva: !!world.chiva });
            // Hens the fox took while away: their entities go too (from the youngest end, like offline.js).
            world.hens.length = Math.min(world.hens.length, state.hens);
            reportAway(report);
            hiddenAt = 0;
        }
    });

    // La oficina's unanswered letter, or la ruleta rusa it led to, is still waiting after a reload.
    setTimeout(() => (state.oficina?.ruleta ? openRuletaRusa() : askLetter()), 1500);
    // So is los muchachos' offer at the gate, or the raid they were on.
    setTimeout(() => {
        if (soldOff(state)) confess();
        else if (state.muchachos?.letter === 'waiting') askPatron();
        else if (state.muchachos?.phase === 'toma') playToma();
        else askMuchachos();
    }, 2000);
    // A new farm after a sale: what la abuela's blessings do (a card the first time).
    if (state.bendiciones.n && state.stats.played < 5) {
        const t = TEXT.bendiciones;
        const pct = Math.round(state.bendiciones.n * BENDICIONES.each * 100);
        setTimeout(() => {
            if (!explainFirst('bendiciones', t.first(state.bendiciones.n, pct), 'idle')) ui.say(t.again(state.bendiciones.n, pct), 'happy', 9000);
        }, 3000);
    }

    // ?test: a handle for the browser tests (tools/egg-finca-e2e.mjs), so they
    // can skip ahead in game time, shoot, and read the farm. Not used in play.
    if (params.has('test')) {
        window.farm = {
            state,
            world,
            frozen,
            persist,
            /** Runs `seconds` of game time at once (as the loop would, events and all). */
            advance(seconds) {
                for (let i = 0; i < Math.round((seconds * 1000) / TICK_MS); i++) {
                    if (frozen()) break;
                    farmTime += TICK_MS; // as played: advice cards that wait (laterCard) see the time go by
                    stepWorld(world, TICK_MS / 1000);
                    handleEvents();
                }
            },
            /** La escopeta, aimed and fired at (x, y), as a tap while aiming. */
            shoot(x, y) {
                if (!canShoot(world) || state.shells <= 0) return null;
                return fire(world, x, y);
            },
            /** A tap on the farm at world (x, y), as with a finger. */
            tap(x, y) {
                onTap(x, y, 9);
            },
        };
    }

    if (params.has('nointro')) state.seenIntro = true;
    if (!state.seenIntro) {
        ui.intro(() => {
            state.seenIntro = true;
            persist();
        });
    } else {
        reportAway(away);
    }
}
