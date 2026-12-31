#!/usr/bin/env node
/*
 * The Egg Finca — headless pacing simulator.
 *
 * Runs the real game modules (data, state, world, threats, goals, offline)
 * without a browser, in the game's own 50 ms steps, with a scripted player:
 * it taps eggs at a set rate, sells to the neighbour, chases off threats,
 * answers la vacuna, limes the coops under the gallinazo and culls sick hens
 * (as often as it chases off threats), takes la ruleta's free spins (one every 15 minutes of
 * game clock, time away included; it never buys one) and buys towards David's current goal. Every profile runs
 * over several seeds (in parallel) and the report shows milestone times,
 * income over time, losses, and the targets that were missed.
 *
 *   node tools/egg-finca-sim.mjs                      # both profiles, 20 seeds, 2 h
 *   node tools/egg-finca-sim.mjs --profile attentive --seeds 5 --minutes 60
 *   node tools/egg-finca-sim.mjs --set HEN.layEvery=12 --set CHANNELS.2.price=1500
 *   node tools/egg-finca-sim.mjs --seeds 1 --log      # one run, with every purchase and first-time card
 *   node tools/egg-finca-sim.mjs --from save.json --minutes 60   # an hour on from a real farm
 *   node tools/egg-finca-sim.mjs --blessings 10       # a farm after selling one: 10 Bendiciones de la Abuela
 *
 * Times are active play time: minutes on the farm, added up over the
 * sessions (time away is left out). See docs/CHICKEN-FARM.md ("Tuning with the sim").
 *
 * --from starts every run from a save copied out of the game (the pause
 * menu's Copy save): the clock starts at the minutes it was played, goals it
 * met before show the player's own minutes, and --minutes is how long the
 * bot plays on. The targets, made for a farm from scratch, are left out.
 */

import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const GAME = '../resources/scripts/chicken-farm/';

/* ---------- player profiles ---------- */

/**
 * `taps`: eggs picked by hand per real second while there are eggs.
 * `react`: real seconds before the player acts on something (a threat, the neighbour, la vacuna).
 * `shoo`: share of threats the player notices and taps in time.
 * `boosts`: share of the boosts that turn up the player taps in time.
 * `vacuna`: 'pay' (unless the hens he'd take are worth less than his demand) or 'refuse'.
 * `speed`: game speed (1, 2 or 4).
 * `session`/`away`: minutes on the farm, then minutes away (offline catch-up), repeated. 0 = always there.
 * Attentive plays in one sitting; Sessions plays 10 minutes, then leaves for 2 hours (the offline cap).
 */
const PROFILES = {
    attentive: { name: 'Attentive', taps: 1.5, react: 2, shoo: 0.8, boosts: 0.8, vacuna: 'pay', speed: 1, session: 0, away: 0 },
    sessions: { name: 'Sessions', taps: 1.5, react: 2, shoo: 0.8, boosts: 0.8, vacuna: 'pay', speed: 1, session: 10, away: 120 },
};

/* ---------- targets (from CHICKEN_FARM_PLAN.md, section 5) ---------- */

/**
 * Checked against the median over all seeds. `metric` names a value in the
 * summary (minutes for milestones, shares as 0–1); `min`/`max` bound it.
 * `profiles` limits a target to some profiles.
 */
const TARGETS = [
    { label: 'First automation (sobrino) ~5 min', metric: 'goal:Hire the sobrino', min: 3, max: 7 },
    // Nobody plays an hour in one go: tier 3 should come within about six 10-minute sessions.
    { label: 'First threat ~8 min', metric: 'firstThreat', min: 6, max: 10, profiles: ['attentive'] },
    { label: 'Tier 3 (Recogetrón 3000) by ~60 min', metric: 'goal:Buy the Recogetrón 3000', min: 40, max: 75 },
    { label: 'Threat losses unprotected ≤ 15% of income', metric: 'lossOpen', max: 0.15 },
    { label: 'Threat losses protected ~2% of income', metric: 'lossGuarded', max: 0.04 },
    // Idle keeps the farm afloat, no more: pesos about the same after time away.
    { label: 'Away about breaks even (net / live income)', metric: 'awayRatio', min: -0.15, max: 0.05, profiles: ['sessions'] },
];

/* ---------- command line ---------- */

function parseArgs(argv) {
    const opts = { profiles: Object.keys(PROFILES), seeds: 20, minutes: 120, seed: 1, set: [], log: false, from: null, blessings: 0 };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const next = () => argv[++i];
        if (arg === '--profile') opts.profiles = next() === 'all' ? Object.keys(PROFILES) : argv[i].split(',');
        else if (arg === '--seeds') opts.seeds = Number(next());
        else if (arg === '--minutes') opts.minutes = Number(next());
        else if (arg === '--seed') opts.seed = Number(next());
        else if (arg === '--set') opts.set.push(next());
        else if (arg === '--log') opts.log = true;
        else if (arg === '--from') opts.from = readFileSync(next(), 'utf8');
        else if (arg === '--blessings') opts.blessings = Number(next());
        else if (arg === '--help' || arg === '-h') {
            console.log('Usage: node tools/egg-finca-sim.mjs [--profile attentive,sessions|all] [--seeds 20] [--minutes 120] [--seed 1] [--set PATH=VALUE]... [--log] [--from SAVE.json] [--blessings N]');
            process.exit(0);
        } else throw new Error(`Unknown option ${arg}`);
    }
    for (const p of opts.profiles) if (!PROFILES[p]) throw new Error(`Unknown profile ${p} (have: ${Object.keys(PROFILES).join(', ')})`);
    if (opts.from) JSON.parse(opts.from); // a bad file fails here, not in every worker
    return opts;
}

/* ---------- one run (inside a worker thread) ---------- */

/** Small seeded PRNG (mulberry32), so a seed always plays the same game. */
function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Apply `--set A.b.0.c=value` to the live data.js objects (numbers, booleans and JSON are parsed). */
function applySets(D, sets) {
    for (const s of sets) {
        const eq = s.indexOf('=');
        if (eq < 0) throw new Error(`--set needs PATH=VALUE, got ${s}`);
        const path = s.slice(0, eq).split('.');
        let value = s.slice(eq + 1);
        try { value = JSON.parse(value); } catch { /* a plain string */ }
        let obj = D[path[0]];
        if (obj === undefined || typeof obj !== 'object') throw new Error(`--set: data.js has no object ${path[0]}`);
        for (const key of path.slice(1, -1)) {
            obj = obj[key];
            if (obj === undefined) throw new Error(`--set: no ${s.slice(0, eq)}`);
        }
        const last = path[path.length - 1];
        if (path.length > 1 && !(last in obj)) throw new Error(`--set: no ${s.slice(0, eq)}`);
        obj[last] = value;
    }
}

async function runOne({ profile: profileId, seed, minutes, set, log, from, blessings }) {
    Math.random = seeded(seed * 7919 + profileId.length);
    const D = await import(`${GAME}data.js`);
    applySets(D, set);
    const S = await import(`${GAME}state.js`);
    const W = await import(`${GAME}world.js`);
    const T = await import(`${GAME}threats.js`);
    const G = await import(`${GAME}goals.js`);
    const O = await import(`${GAME}offline.js`);
    const R = await import(`${GAME}ruleta.js`);
    const X = await import(`${GAME}disease.js`);
    const PL = await import(`${GAME}planta.js`);
    const PO = await import(`${GAME}potrero.js`);
    const GA = await import(`${GAME}gallera.js`);
    const TP = await import(`${GAME}tips.js`);
    const B = await import(`${GAME}bendiciones.js`);
    const MU = await import(`${GAME}muchachos.js`);

    const P = PROFILES[profileId];
    const state = from ? S.parseSave(from) : S.createState();
    state.seenIntro = true;
    state.speed = P.speed;
    if (blessings) state.bendiciones.n = blessings;
    let world = W.createWorld(state);

    const dt = D.TICK_MS / 1000;
    let active = from ? state.stats.played : 0; // seconds on the farm (time away not counted); a save starts at its own
    const end = active + minutes * 60; // active seconds
    let t = 0;
    const lines = [];
    const note = (text) => { if (log) lines.push(`${clock(t)}  ${text}`); };
    // The first-time cards the game would put up over the paused farm (main.js explainFirst, and tips.js's card tips), for the log.
    // As in the game, a tip ('wait') or advice ('later') doesn't come within CARD_GAP of the last card: a tip is asked again, advice waits its turn.
    const CARD_GAP = 30; // real seconds
    let cardAt = -Infinity;
    const laterCards = [];
    const card = (id, hold = null) => {
        if (state.tips.includes(id) || laterCards.includes(id)) return false;
        if (hold && (t - cardAt) / P.speed < CARD_GAP) {
            if (hold === 'later') laterCards.push(id);
            return false;
        }
        state.tips.push(id);
        cardAt = t;
        note(`card: ${id}`);
        return true;
    };
    const laterCard = () => { if (laterCards.length && (t - cardAt) / P.speed >= CARD_GAP) card(laterCards.shift()); };
    const tips = log ? TP.createTips(state, { say() {}, unsay() {}, highlight() {} }, () => true, (id) => card(id, 'wait')) : null;

    // What we measure.
    const m = {
        goals: from ? { ...state.stats.goalsAt } : {}, // goal text → game minute it was first met (a save's own, for the goals it met)
        firstThreat: null,
        firstDefence: null,
        groundSpoiled: 0,
        offlineSpoiled: 0,
        fines: 0,
        rewards: 0,
        threats: 0,
        shooed: 0,
        stoppedByDefence: 0,
        // Fox kills and chucha eggs in pesos (hens at their replacement price), split by "any defence bought yet".
        loss: { open: 0, guarded: 0 },
        earnedOpen: 0, // income while no defence was bought (from the first threat on)
        earnedGuarded: 0,
        vacunaPaid: 0,
        vacunaRefused: 0,
        hensTaken: 0,
        boostsSeen: 0,
        boostsUsed: 0,
        spins: 0,
        gripe: 0, // hens la ruleta's gripe killed
        // Disease: outbreaks (gallinazos seen), limed ones it stopped, hens dead and culled (live and away), cal and vet pesos.
        disease: { omens: 0, stopped: 0, dead: 0, culled: 0, away: 0, cal: 0, vet: 0 },
        ruletaPesos: 0, // pesos won minus pesos the DIAN took
        churned: 0, // hens bought to go straight to la planta (nuggets)
        tramposos: 0, // rivals who went for the cages
        sicarioHens: 0, // hens the sicarios shot, live
        galloSpent: 0, // pesos on gallos for la gallera's cages
        galloStops: 0, // zorros and chuchas the gallo de patio stopped
        potrero: { inspector: 0, sealed: 0, veganos: 0, empanadas: 0, freed: 0, thieves: 0, stolen: 0, stolenPesos: 0, apagones: 0, lost: 0, lostPesos: 0, diesel: 0 }, // la planta's threats: pesos to the inspector, seals; vegan protests, pesos on empanadas, hens freed; meat thieves, pieces and pesos they got away with
        hungry: 0, // game seconds with no feed
        full: 0, // game seconds with the basket (nearly) full
        live: { seconds: 0, earned: 0 },
        away: { seconds: 0, net: 0, earned: 0, spent: 0 },
        samples: [], // every 10 game minutes
        buys: {},
    };

    // The player's pending reactions: { at: game time, run }.
    let todo = [];
    const later = (realSeconds, run) => todo.push({ at: t + realSeconds * P.speed, run });
    let tapBudget = 0;
    let earnedMark = { t: 0, earned: 0 };
    let incomeRate = 0; // pesos per game second, over the last couple of minutes
    let lastFull = -Infinity; // when the basket was last (nearly) full
    let lastSpoil = -Infinity; // when a yard egg last went bad
    let lastKill = -Infinity; // when the fox last killed a hen
    let lastSick = -Infinity; // when a hen last died of disease

    const buy = (label, ok) => {
        if (!ok) return false;
        m.buys[label] = (m.buys[label] || 0) + 1;
        note(`buy ${label}  (left ${Math.round(state.pesos).toLocaleString('es-CO')})`);
        return true;
    };

    /* --- what the player can buy: { label, cost, run } or null --- */

    const seatsFree = () => S.totalCapacity(state) - state.hens;
    /** A new hen walks out of the house, as in main.js. */
    const buyHen = () => { if (!S.buyHen(state)) return false; W.syncHens(world, true); return true; };

    /** The cheapest way to more seats: a new box nest or an upgrade, by price per seat. */
    function seatOption() {
        const options = [];
        if (S.coopRoom(state) > 0) options.push({ label: 'coop', cost: S.coopCost(state), seats: D.COOP_LEVELS[0].cap, run: () => S.buyCoop(state) });
        state.coops.forEach((coop, i) => {
            if (S.upgradeBlock(state, i)) return;
            const seats = D.COOP_LEVELS[coop.level + 1].cap - D.COOP_LEVELS[coop.level].cap;
            options.push({ label: `upgrade→${D.COOP_LEVELS[coop.level + 1].name}`, cost: S.upgradeCost(state, i), seats, run: () => S.upgradeCoop(state, i) });
        });
        if (!options.length) {
            const area = S.nextArea(state);
            return area ? { label: `area ${area.name}`, cost: area.cost, run: () => S.buyArea(state) } : null;
        }
        return options.sort((a, b) => a.cost / a.seats - b.cost / b.seats)[0];
    }

    const henOption = () => (seatsFree() > 0 ? { label: 'hen', cost: S.henCost(state), run: buyHen } : seatOption());
    const areaOption = () => {
        const area = S.nextArea(state);
        return area ? { label: `area ${area.name}`, cost: area.cost, run: () => S.buyArea(state) } : null;
    };

    /** A coop at level `n`: upgrade the closest one that can get there, else a new coop (or area) to upgrade. */
    function coopLevelOption(n) {
        const can = state.coops.map((c, i) => ({ c, i })).filter(({ c, i }) => c.level < n && !S.upgradeBlock(state, i));
        if (can.length) {
            const { c, i } = can.sort((a, b) => b.c.level - a.c.level)[0];
            return { label: `upgrade→${D.COOP_LEVELS[c.level + 1].name}`, cost: S.upgradeCost(state, i), run: () => S.upgradeCoop(state, i) };
        }
        if (S.coopRoom(state) > 0) return { label: 'coop', cost: S.coopCost(state), run: () => S.buyCoop(state) };
        return areaOption();
    }

    function workerOption(id) {
        const block = S.workerBlock(state, id);
        if (block === 'hired') return null;
        const def = S.workerDef(id);
        if (block && def.needsArea && !S.hasArea(state, def.needsArea)) return areaOption();
        if (block && def.needsWorker) return workerOption(def.needsWorker);
        return { label: id, cost: S.workerCost(state, id), run: () => { if (!S.hireWorker(state, id)) return false; W.syncWorkers(world); return true; } };
    }

    function channelOption(id) {
        if (state.channels[id]) return null;
        const def = S.channelDef(id);
        if (def.needsArea && !S.hasArea(state, def.needsArea)) return areaOption();
        if (def.needsBasket && state.basket < def.needsBasket) return basketOption();
        if (def.needsPlanta !== undefined && (state.planta?.level ?? -1) < def.needsPlanta) return plantaOption(def.needsPlanta);
        return { label: `channel ${id}`, cost: def.cost, run: () => S.buyChannel(state, id) };
    }

    /** La planta up to level `n` (El Potrero first). The player switches on the old hens going on their own as soon as it's built. */
    function plantaOption(n = Infinity) {
        if (S.plantaBlock(state)) return areaOption();
        const next = S.nextPlanta(state);
        if (!next || (state.planta?.level ?? -1) >= n) return null;
        return {
            label: `planta ${next.name}`,
            cost: next.cost,
            run: () => {
                if (!S.buyPlanta(state)) return false;
                state.planta.auto = true;
                return true;
            },
        };
    }

    /** La gallera up to level `n` (El Monte first). */
    function galleraOption(n = Infinity) {
        if (GA.galleraBlock(state)) return areaOption();
        const next = GA.nextGallera(state);
        if (!next || (state.gallera?.level ?? -1) >= n) return null;
        return { label: `gallera ${next.name}`, cost: next.cost, run: () => GA.buyGallera(state) };
    }

    /** A pair of espuelas (la gallera, or its level, first). */
    function espuelaOption(id) {
        const def = GA.espuelaDef(id);
        if (!state.gallera) return galleraOption(0);
        if (GA.espuelaBlock(state, def)) return galleraOption(def.needs);
        return GA.hasEspuela(state, id) ? null : { label: `espuelas ${id}`, cost: def.cost, run: () => GA.buyEspuela(state, id) };
    }

    /** La abuela's pillows (the desplumadora first). The player starts plucking the hens alive as soon as she sews. */
    function almohadasOption() {
        if (!S.almohadasOpen(state)) return plantaOption(D.PLANTA.almohadas.from);
        if (state.planta.almohadas) return null;
        return { label: 'almohadas', cost: D.PLANTA.almohadas.cost, run: () => S.buyAlmohadas(state) && S.toggleDesplume(state) };
    }

    function basketOption() {
        const next = S.nextBasket(state);
        return next ? { label: `basket ${next.name}`, cost: next.cost, run: () => S.buyBasket(state) } : null;
    }

    function addonOption(id, minLevel = 0) {
        const addon = S.addonDef(id);
        const coops = state.coops.map((c, i) => ({ c, i })).filter(({ c }) => !c.addons.includes(id) && c.level >= Math.max(minLevel, addon.minLevel || 0));
        if (!coops.length) return null;
        const { c, i } = coops.sort((a, b) => b.c.level - a.c.level)[0];
        return { label: `addon ${id}`, cost: S.addonCost(c, addon), run: () => S.buyAddon(state, i, id) };
    }

    function incubatorOption() {
        const next = S.nextIncubator(state);
        return next ? { label: `incubator ${next.name}`, cost: next.cost, run: () => S.buyIncubator(state) } : null;
    }

    function defenceOption(threat) {
        const open = D.DEFENCES.filter((d) => !S.defenceBlock(state, d) && (!threat || d.threat === threat));
        if (!open.length) return null;
        const def = open.sort((a, b) => a.cost - b.cost)[0];
        return { label: `defence ${def.id}`, cost: def.cost, run: () => { if (!S.buyDefence(state, def.id)) return false; T.syncPets(world); if (def.perHen) X.vaccinateAll(world); return true; } };
    }

    /** The purchase that moves David's current goal forward (null: nothing to buy, e.g. "sell 50 eggs"). */
    function goalOption(goal) {
        switch (goal.kind) {
            case 'hens': return henOption();
            case 'coop': return coopLevelOption(goal.n);
            case 'worker': return workerOption(goal.id);
            case 'channel': return channelOption(goal.id);
            case 'area': return areaOption();
            case 'addon': return addonOption(goal.id) || coopLevelOption(S.addonDef(goal.id).minLevel || 0);
            case 'defence': return defenceOption();
            case 'belt': return S.hasArea(state, D.BELT.needsArea) ? { label: 'belt', cost: D.BELT.cost, run: () => S.buyBelt(state) } : areaOption();
            case 'basket': return basketOption();
            case 'sancocho': return sancochoOption();
            case 'incubator': return incubatorOption();
            case 'planta': return plantaOption(goal.n);
            case 'almohadas': return almohadasOption();
            case 'gallera': return galleraOption(goal.n);
            case 'espuelas': return espuelaOption(goal.id);
            case 'ruanas': return state.planta?.almohadas ? { label: 'ruanas', cost: D.PLANTA.ruanas.cost, run: () => S.buyRuanas(state) } : almohadasOption();
            default: return null;
        }
    }

    /** The old hens into the pot (it pays a little; the hens are bought back as usual). Null without old hens. */
    function sancochoOption() {
        const k = S.leavingHens(state);
        if (!k) return null;
        return {
            label: `sancocho ${k} old hens`,
            cost: -S.sancochoPay(state),
            run: () => {
                W.removeHens(world, k);
                S.sancocho(state);
                return true;
            },
        };
    }

    /**
     * The best buy for laying, by extra eggs/s per peso: a hen (if a seat is
     * free), more seats (counting the hens to fill them), or a laying add-on
     * for a coop that has hens in it.
     */
    function productionOption() {
        const base = S.henRate(1);
        const options = [];
        const hen = S.henCost(state);
        if (seatsFree() > 0) options.push({ label: 'hen', cost: hen, value: base / hen, run: buyHen });
        else {
            const seat = seatOption();
            if (seat) options.push({ ...seat, value: seat.seats ? base / (seat.cost / seat.seats + hen) : 0 });
        }
        const homes = S.housing(state);
        state.coops.forEach((coop, i) => {
            const housed = homes.filter((h) => h === i).length;
            for (const addon of D.ADDONS) {
                if (!addon.rest || coop.addons.includes(addon.id) || coop.level < (addon.minLevel || 0)) continue;
                const cost = S.addonCost(coop, addon);
                options.push({ label: `addon ${addon.id}`, cost, value: (addon.rest * housed * base) / cost, run: () => S.buyAddon(state, i, addon.id) });
            }
        });
        return options.sort((a, b) => b.value - a.value)[0] || null;
    }

    /**
     * Old hens out, young ones in: when a third of the flock is old and the
     * pesos cover buying them all back, the old hens go (retired while that
     * still raises the pasture bonus, else sancocho, which pays a little) and
     * the hens are bought back at once. Old hens lay at 30% and keep their seats.
     */
    function renewOption() {
        if (state.planta?.auto) return null; // la planta takes them on its own
        const k = S.leavingHens(state);
        if (k < Math.max(2, state.hens / 3)) return null;
        const retire = S.pastureBonus(state) < D.OLD_HENS.maxBonus;
        let cost = retire ? 0 : -S.sancochoPay(state);
        for (let j = 0; j < k; j++) cost += S.henCost({ hens: state.hens - k + j });
        return {
            label: `${retire ? 'retire' : 'sancocho'} ${k} old hens and buy them back`,
            cost,
            anyPrice: true, // the flock's laying comes back at once
            run: () => {
                W.removeHens(world, k);
                if (retire) S.retireHens(state);
                else S.sancocho(state);
                for (let j = 0; j < k; j++) buyHen();
                return true;
            },
        };
    }

    /** Things a player buys between goals: fixes for what's going wrong (bought when affordable), then the best laying buy. */
    function fillers() {
        const list = [renewOption()];
        // Old hens (or their empty seats) piling up faster than the incubator renews them: its next level (at any price once a third is old).
        // Seats to renew: the old hens, and the seats of the old hens la planta took.
        const oldShare = S.seatsToRenew(state) / state.hens;
        if (oldShare > 0.15 && S.seatsToRenew(state) - S.pendingChicks(state) > (S.incubatorDef(state)?.cap || 0) * 2) {
            const inc = incubatorOption();
            if (inc) list.push({ ...inc, anyPrice: oldShare > 1 / 3 });
        }
        if (!state.feedOrder && state.hens >= 12) list.push({ label: 'feed order', cost: D.FEED_ORDER.cost, run: () => S.buyFeedOrder(state) });
        if (t - lastFull < 60) list.push(basketOption());
        // A basket that keeps filling up needs more buyers: the first sales channel that can be bought.
        if (t - lastFull < 60) {
            const channel = D.CHANNELS.map((c) => (state.channels[c.id] || S.channelBlock(state, c) ? null : channelOption(c.id))).find(Boolean);
            if (channel) list.push({ ...channel, anyPrice: true }); // more income straight away: worth it even while saving for a goal
        }
        if (state.workers.includes('sobrino') && t - lastSpoil < 60) list.push(workerOption('primo'));
        for (const perk of D.PERKS) {
            if (!S.hasPerk(state, perk.id) && state.workers.includes(perk.worker)) list.push({ label: `perk ${perk.id}`, cost: perk.cost, run: () => S.buyPerk(state, perk.id) });
        }
        if (state.workers.length || state.belt) list.push(addonOption('rollout'));
        // Hens lost to the fox lately: the next fox defence (cheapest first).
        if (t - lastKill < 300) list.push(defenceOption('fox'));
        // An outbreak killed hens lately: the vacunación.
        if (t - lastSick < 900) list.push(defenceOption('disease'));
        // La planta: its storage filling up wants meat buyers; hens piling up in the corral, its next level.
        if (state.planta) {
            if (state.planta.stock >= S.plantaDef(state).store * 0.8) {
                const meat = D.CHANNELS.filter((c) => c.meat).map((c) => (state.channels[c.id] || S.channelBlock(state, c) ? null : channelOption(c.id))).find(Boolean);
                if (meat) list.push({ ...meat, anyPrice: true });
            }
            if (S.plantaQueue(state) > 40) list.push(plantaOption());
            // An apagón spoiled meat: the Planta eléctrica.
            if (m.potrero.lost && !state.planta.generador && !S.generadorBlock(state)) list.push({ label: 'generador', cost: D.PLANTA.generador.cost, run: () => S.buyGenerador(state) });
            // The inspector took money: the carné.
            if (m.potrero.inspector && !state.planta.carne) list.push({ label: 'carne', cost: D.PLANTA.carne.cost, run: () => S.buyCarne(state) });
            // A thief got away with meat: the Candado.
            if (m.potrero.stolen && !state.planta.candado && !S.candadoBlock(state)) list.push({ label: 'candado', cost: D.PLANTA.candado.cost, run: () => S.buyCandado(state) });
        }
        // Sicarios came: the policías acostados, the palanca with the mayor, and his decree.
        if (state.stats.sicarios) {
            for (const id of ['policias', 'palanca', 'parrillero']) {
                const def = D.DEFENCES.find((d) => d.id === id);
                if (!S.defenceBlock(state, def)) list.push({ label: id, cost: def.cost, run: () => S.buyDefence(state, id) });
            }
        }
        // A tramposo poisoned a gallo: Brayan.
        if (state.gallera && state.stats.envenenados && !GA.cuidadorBlock(state)) list.push({ label: 'cuidador', cost: D.GALLERA.cuidador.cost, run: () => GA.buyCuidador(state) });
        // La gallera: a gallo for every empty cage.
        if (state.gallera && !GA.galloBlock(state)) {
            const cost = GA.galloCost(state);
            list.push({ label: 'gallo', cost, run: () => { if (!GA.buyGallo(state)) return false; m.galloSpent += cost; return true; } });
        }
        return list.filter(Boolean);
    }

    /**
     * A rival at la gallera and a gallo rested: the player bets when the
     * chance is at least even, the biggest bet that's at most a quarter of
     * the cash (the smallest, if that's at most half of it).
     */
    function bet() {
        if (GA.betBlock(state) || GA.winChance(state) < 0.5) return;
        const cash = state.pesos - feedReserve();
        const bets = GA.galleraDef(state).bets;
        const pick = [...bets].reverse().find((b) => b <= cash / 4) || (bets[0] <= cash / 2 ? bets[0] : 0);
        if (pick && GA.placeBet(state, pick)) note(`bet ${pick.toLocaleString('es-CO')} at ${Math.round(state.gallera.fight.chance * 100)}%`);
    }

    /** A campeón, and gallos enough left to fight: one goes out to guard the yard. */
    function guardYard() {
        if (!state.gallera || GA.guardGallo(state) || !GA.canGuard(state) || state.gallera.gallos.length < 3) return;
        const gallo = GA.toggleGuard(state);
        T.syncPets(world);
        note(`${gallo.name} guards the yard`);
    }

    /** Feed for the next few minutes: kept aside before anything else is bought. */
    const feedReserve = () => (state.feedOrder?.on ? S.deliveryCost(state) : state.feed < S.feedPerSecond(state) * 120 ? D.SHOP.feed.cost : 0);

    /**
     * Spend: feed first; then the goal if it's affordable. While the goal is
     * far off (more than `SAVE_FOR` seconds of income), fillers costing at
     * most `FILLER_SHARE` of the goal's price keep the farm growing: a fix
     * that's affordable, else the best laying buy (saved for if need be).
     */
    const SAVE_FOR = 90;
    const FILLER_SHARE = 0.25;
    function shop() {
        if (state.feed < S.feedPerSecond(state) * 60 && !state.feedOrder?.on && state.pesos >= D.SHOP.feed.cost) buy('feed', S.buyFeed(state));
        for (let k = 0; k < 20; k++) {
            const cash = state.pesos - feedReserve();
            const goal = G.currentGoal(state);
            const g = goal && !G.goalMet(state, goal) ? goalOption(goal) : null;
            if (g && cash >= g.cost) {
                if (buy(g.label, g.run())) continue;
                break;
            }
            const far = !g || (g.cost - cash) / Math.max(incomeRate, 1) > SAVE_FOR;
            if (!far) break;
            const cap = g ? g.cost * FILLER_SHARE : Infinity;
            const fix = fillers().find((o) => (o.anyPrice || o.cost <= cap) && o.cost <= cash);
            if (fix) {
                if (buy(fix.label, fix.run())) continue;
                break;
            }
            // With la planta built and the basket full, more laying only rots: the player saves instead.
            if (state.planta && t - lastFull < 60) break;
            const p = productionOption();
            if (!p || p.cost > cap || p.cost > cash || !buy(p.label, p.run())) break;
        }
    }

    /**
     * Nuggets: a piece sells for more than a broiler costs. While the corral
     * is nearly empty and the storage has room, the player buys a truckload.
     */
    function churn() {
        const def = S.plantaDef(state);
        if (!def || !S.engordeOpen(state) || def.price <= D.PLANTA.engorde.cost) return;
        if (S.plantaQueue(state) > 10 || state.planta.stock > def.store / 2) return;
        if (state.pesos - feedReserve() < S.engordeCost() * 2) return;
        m.churned += PL.buyBroilers(world);
    }

    /* --- the player's hands --- */

    function tap() {
        // Empty a roll-out tray (one tap) when one has filled up a bit, else pick the oldest yard egg.
        const i = state.coops.findIndex((c) => (c.tray || 0) >= 10);
        if (i >= 0 && S.emptyTray(state, i)) return;
        let oldest = null;
        for (const egg of state.groundEggs) if (!oldest || egg.age > oldest.age) oldest = egg;
        if (oldest && W.collectEgg(world, oldest) && S.boostOn(state, 'tinto')) W.scoopEggs(world, oldest, D.BOOSTS.kinds.find((b) => b.id === 'tinto').scoop);
    }

    /** Which first-time card an event would bring up in the game (main.js), if any. */
    function cardFor(e) {
        const sick = e.type === 'diseaseOver' && e.dead + e.culled > 0 && !S.hasDefence(state, 'vacunacion');
        const lost = e.type === 'threatGone' && !e.enraged && (e.killed || e.eaten) && !state.defences.length;
        if (sick || lost) return card(sick ? 'vacunacion' : 'defence', 'later');
        const id = { threatWarn: `threat-${e.kind}`, boostDrop: `boost-${e.id}`, diseaseOmen: 'disease', diseaseStart: 'sick', veganHere: 'veganos', ladronWarn: 'ladron', sicariosComing: 'sicarios', galleraRival: 'galleraFirst', galleraSneak: 'galleraSneak' }[e.type]
            || (e.type === 'apagonOut' && !e.generator && 'apagon');
        if (id) card(id);
    }

    function handleEvents() {
        for (const e of world.events) {
            if (log) cardFor(e);
            if (e.type === 'spoiled') {
                m.groundSpoiled += 1;
                lastSpoil = t;
            } else if (e.type === 'buyerHere') {
                later(P.react, () => { if (state.buyer.phase === 'here') S.sellToBuyer(state); });
            } else if (e.type === 'channelSold') {
                m.fines += e.fine || 0;
            } else if (e.type === 'threatWarn') {
                m.threats += 1;
                if (m.firstThreat === null) m.firstThreat = active / 60;
                note(`threat: ${e.kind}`);
                if (Math.random() < P.shoo) {
                    later(P.react * (0.5 + Math.random()), () => {
                        const th = world.threat;
                        if (th && th.phase !== 'flee' && T.shooThreat(world, th.x, th.y - 2, 10)) m.shooed += 1;
                    });
                }
            } else if (e.type === 'threatStopped' && e.by !== 'tap') {
                m.stoppedByDefence += 1;
                if (e.by === 'gallo') m.galloStops += 1;
            } else if (e.type === 'henKilled') {
                lastKill = t;
                addLoss(S.henCost(state));
            } else if (e.type === 'eggEaten') {
                addLoss(e.count * D.EGG.price);
            } else if (e.type === 'muchachosOffer') {
                // Los muchachos' offer: the bot takes their protection.
                later(P.react, () => {
                    if (!MU.answerMuchachos(state, true)) return;
                    m.muchachosAt ??= active / 60;
                    note('los muchachos: accepted');
                    if (log) card('muchachos');
                });
            } else if (e.type === 'muchachosLetter') {
                // El patrón's last letter: where a player sells the finca (the bot plays on, so the farm can be measured past it).
                m.letterAt ??= active / 60;
                note(`el patrón's letter (${e.why})`);
            } else if (e.type === 'muchachosCut') {
                note(`los muchachos: took ${e.pesos} (${Math.round(e.share * 100)}%)`);
            } else if (e.type === 'vacunaHere') {
                later(P.react, () => {
                    // 'pay': pay him, unless the hens he'd take after a no are worth less than what he asks.
                    const pay = P.vacuna === 'pay' && e.demand <= S.vacunaTakes(state) * S.henCost(state);
                    const paid = T.answerVacuna(world, pay);
                    if (paid === null) return;
                    if (paid) m.vacunaPaid += paid;
                    else m.vacunaRefused += 1;
                    note(`vacuna: ${paid ? `paid ${paid}` : 'refused'}`);
                });
            } else if (e.type === 'boostDrop') {
                m.boostsSeen += 1;
                if (Math.random() < P.boosts) {
                    later(P.react * (1 + Math.random()), () => {
                        if (world.boost?.id !== e.id) return;
                        W.takeBoost(world);
                        m.boostsUsed += 1;
                    });
                }
            } else if (e.type === 'hensTaken') {
                m.hensTaken += e.spots.length;
            } else if (e.type === 'diseaseOmen') {
                m.disease.omens += 1;
                note('gallinazo');
                if (Math.random() < P.shoo) {
                    later(P.react * (1 + Math.random()), () => {
                        const cal = S.calCost(state);
                        const r = X.limeCoops(world);
                        if (!r || r.broke) return;
                        m.disease.cal += cal;
                        if (r.stopped) m.disease.stopped += 1;
                    });
                }
            } else if (e.type === 'diseaseStart') {
                for (let k = 0; k < e.count; k++) if (Math.random() < P.shoo) later(P.react * (1 + Math.random()), () => cull(10));
            } else if (e.type === 'henSick') {
                if (Math.random() < P.shoo) later(P.react * (1 + Math.random()), () => cull(10));
            } else if (e.type === 'henDiedSick' || e.type === 'henCulled') {
                lastSick = t;
                m.disease[e.type === 'henCulled' ? 'culled' : 'dead'] += 1;
            } else if (e.type === 'inspectorComing') {
                // The fake carné: up for two visits, down for the third, and never up for his jefe.
                if (state.planta.carne) state.planta.carneUp = !e.boss && (state.planta.carneSeen || 0) < 2;
            } else if (e.type === 'inspectorHere') {
                // A mordida, the cheapest answer; his jefe takes none, so the fine.
                later(P.react, () => {
                    const r = PO.answerInspector(world, e.boss ? 'fine' : 'bribe');
                    if (r) m.potrero.inspector += r.paid;
                });
            } else if (e.type === 'inspectorIgnored') {
                m.potrero.sealed += 1;
            } else if (e.type === 'veganHere') {
                // The vegans at the corral: tapped (fed) as often as a threat is.
                m.potrero.veganos += 1;
                if (Math.random() < P.shoo) {
                    later(P.react * (0.5 + Math.random()), () => {
                        const v = world.veganos;
                        const pesos = v && PO.feedVeganos(world, v.x, D.ROAD_Y - 6, 10);
                        if (pesos) m.potrero.empanadas += pesos;
                    });
                }
            } else if (e.type === 'veganFreed') {
                m.potrero.freed += e.count;
            } else if (e.type === 'ladronWarn') {
                m.potrero.thieves += 1;
                if (Math.random() < P.shoo) {
                    later(P.react * (0.5 + Math.random()), () => {
                        const th = world.ladron;
                        if (th) PO.shooLadron(world, th.x, th.y - 2, 10);
                    });
                }
            } else if (e.type === 'sicariosGone') {
                m.sicarioHens += e.hens;
            } else if (e.type === 'galleraCaught') {
                m.tramposos += 1; // Brayan caught him at the cages
            } else if (e.type === 'galleraSneak') {
                // A tramposo off to the cages: caught as often as a threat is.
                m.tramposos += 1;
                if (Math.random() < P.shoo) later(P.react * (0.5 + Math.random()), () => GA.catchRival(state));
            } else if (e.type === 'apagonOut') {
                m.potrero.apagones += 1;
                m.potrero.diesel += e.diesel;
            } else if (e.type === 'apagonBack') {
                m.potrero.lost += e.lost;
                m.potrero.lostPesos += e.lostWorth;
            } else if (e.type === 'ladronGone') {
                m.potrero.stolen += e.count;
                m.potrero.stolenPesos += e.pesos;
            } else if (e.type === 'vetRound') {
                m.disease.vet += e.pesos;
            }
        }
        world.events.length = 0;
    }

    /** Tap a sick hen out in the yard; all of them inside a coop: try again in a second (`tries` times). */
    function cull(tries) {
        const hen = world.hens.find((h) => h.sick && h.mode !== 'inside');
        if (hen) X.cullHen(world, hen);
        else if (tries > 0 && world.hens.some((h) => h.sick)) later(1, () => cull(tries - 1));
    }

    function addLoss(pesos) {
        if (state.defences.length) m.loss.guarded += pesos;
        else m.loss.open += pesos;
    }

    function checkGoals() {
        for (const g of D.GOALS) if (!(g.text in m.goals) && G.goalMet(state, g)) m.goals[g.text] = active / 60;
        const r = G.stepGoals(state);
        if (r?.done) {
            m.rewards += r.done.reward;
            G.collectGoal(state);
            note(`goal done: ${r.done.text}`);
        }
    }

    /** La ruleta: every free spin there is, right away (the wall clock is the game clock, time away included). */
    function spinFree() {
        const now = t * 1000;
        while (S.ruletaOpen(state) && S.freeSpins(state, now) > 0) {
            S.paySpin(state, now);
            const r = R.applySlice(world, R.rollSlice(), 120);
            m.spins += 1;
            if (r.id === 'gripe') m.gripe += r.hens || 0;
            if (r.pesos) m.ruletaPesos += r.id === 'dian' ? -r.pesos : r.pesos;
            note(`ruleta: ${r.id}${r.pesos ? ` ${r.pesos}` : ''}${r.hens ? ` ${r.hens} hens` : ''}`);
        }
    }

    function sample() {
        m.samples.push({ min: Math.round(active / 60), hens: state.hens, pesos: Math.round(state.pesos), earned: state.stats.earned, laid: state.stats.laid, sold: state.stats.sold, eps: S.eggsPerSecond(state) });
    }

    /** Time away (sessions): the real offline catch-up, then the farm is rebuilt as on return. */
    function goAway(seconds) {
        const rottedBefore = state.stats.rotted;
        const earnedBefore = state.stats.earned;
        const report = O.catchUp(state, seconds);
        m.offlineSpoiled += report.spoiled - (state.stats.rotted - rottedBefore);
        m.away.seconds += report.seconds;
        m.away.net += report.net;
        m.away.earned += state.stats.earned - earnedBefore;
        if (state.defences.length) m.earnedGuarded += state.stats.earned - earnedBefore;
        else if (m.firstThreat !== null || state.threatTimer !== null) m.earnedOpen += state.stats.earned - earnedBefore;
        m.away.spent += report.spent;
        m.fines += report.fines;
        m.vacunaPaid += report.vacuna;
        m.potrero.inspector += report.inspector;
        m.potrero.freed += report.freed;
        m.potrero.stolen += report.stolen;
        m.potrero.lost += report.apagon;
        m.potrero.diesel += report.diesel;
        m.disease.away += report.sick;
        if (report.sick) lastSick = t + seconds;
        m.loss[state.defences.length ? 'guarded' : 'open'] += report.killed * S.henCost(state) + report.eaten * D.EGG.price;
        if (report.killed) lastKill = t + seconds; // back home to crosses by the fence
        note(`away ${Math.round(seconds / 60)} min: +${report.earned} sold, −${report.spent} trip, ${report.killed} killed, ${report.eaten} eaten`);
        t += seconds;
        todo = [];
        world = W.createWorld(state);
    }

    sample();
    let nextSample = Math.floor(active / 600) * 600 + 600;
    let nextDecide = 0;
    let sessionEnd = P.session ? active + P.session * 60 : Infinity; // in active seconds
    while (active < end) {
        if (active >= sessionEnd) {
            goAway(P.away * 60);
            sessionEnd = active + P.session * 60;
            continue;
        }
        const earnedBefore = state.stats.earned;
        W.stepWorld(world, dt);
        t += dt;
        active += dt;
        m.live.seconds += dt;
        m.live.earned += state.stats.earned - earnedBefore;
        if (state.defences.length) m.earnedGuarded += state.stats.earned - earnedBefore;
        else if (m.firstThreat !== null) m.earnedOpen += state.stats.earned - earnedBefore;
        if (state.feed <= 0) m.hungry += dt;
        if (state.eggs >= S.basketCap(state) * 0.9) {
            lastFull = t;
            m.full += dt;
        }
        handleEvents();
        tips?.(dt / P.speed); // real seconds, as in the game
        if (log) laterCard();

        tapBudget = Math.min(2, tapBudget + (P.taps / P.speed) * dt);
        while (tapBudget >= 1 && (state.groundEggs.length || state.coops.some((c) => (c.tray || 0) >= 10))) {
            tapBudget -= 1;
            tap();
        }
        const due = todo.filter((d) => d.at <= t);
        if (due.length) {
            todo = todo.filter((d) => d.at > t);
            for (const d of due) d.run();
        }
        if (t >= nextDecide) {
            nextDecide = t + 1;
            if (t - earnedMark.t >= 120) {
                incomeRate = (state.stats.earned - earnedMark.earned) / (t - earnedMark.t);
                earnedMark = { t, earned: state.stats.earned };
            } else if (t < 120) {
                incomeRate = state.stats.earned / Math.max(t, 1);
            }
            spinFree();
            checkGoals();
            shop();
            churn();
            bet();
            guardYard();
        }
        if (active >= nextSample) {
            nextSample += 600;
            sample();
        }
    }
    if (m.samples[m.samples.length - 1].min !== Math.round(active / 60)) sample();

    const s = state.stats;
    const threatEarned = m.earnedOpen + m.earnedGuarded;
    return {
        profile: profileId,
        seed,
        lines,
        goals: m.goals,
        firstThreat: m.firstThreat,
        samples: m.samples,
        final: { hens: state.hens, pesos: Math.round(state.pesos), earned: s.earned, sold: s.sold, laid: s.laid, coops: state.coops.map((c) => c.level), workers: state.workers.length, defences: [...state.defences], blessings: B.blessingsFor(state).earned, begged: B.blessingsFor(state).sins, muertos: B.sins(state) },
        spoiledShare: s.laid ? (m.groundSpoiled + m.offlineSpoiled + s.rotted) / s.laid : 0,
        eatenShare: s.laid ? s.eaten / s.laid : 0,
        hungryShare: m.hungry / Math.max(1, m.live.seconds),
        fullShare: m.full / Math.max(1, m.live.seconds),
        lossOpen: m.earnedOpen > 0 ? m.loss.open / m.earnedOpen : null,
        lossGuarded: m.earnedGuarded > 0 ? m.loss.guarded / m.earnedGuarded : null,
        lossAll: threatEarned > 0 ? (m.loss.open + m.loss.guarded) / threatEarned : null,
        vacunaShare: s.earned ? m.vacunaPaid / s.earned : 0,
        finesShare: s.earned ? m.fines / s.earned : 0,
        rewardsShare: s.earned ? m.rewards / (s.earned + m.rewards) : 0,
        oldShare: state.hens ? S.oldHens(state) / state.hens : 0,
        awayRatio: m.away.seconds && m.live.earned ? (m.away.net / m.away.seconds) / (m.live.earned / m.live.seconds) : null,
        threats: m.threats,
        shooed: m.shooed,
        stopped: m.stoppedByDefence,
        killed: s.killed,
        hensTaken: m.hensTaken,
        boostsSeen: m.boostsSeen,
        boostsUsed: m.boostsUsed,
        spins: m.spins,
        died: state.stats.died,
        gripe: m.gripe,
        disease: m.disease,
        // Disease's cost against all income: hens lost (at their replacement price at the end), the cal and the vet.
        planta: { sent: s.beneficiados, meat: s.meat, churned: m.churned, level: state.planta?.level ?? -1 },
        meatShare: s.earned ? s.meatEarned / s.earned : 0,
        potrero: m.potrero,
        inspectorShare: s.earned ? m.potrero.inspector / s.earned : 0,
        empanadaShare: s.earned ? m.potrero.empanadas / s.earned : 0,
        stolenShare: s.earned ? m.potrero.stolenPesos / s.earned : 0,
        apagonShare: s.earned ? (m.potrero.lostPesos + m.potrero.diesel) / s.earned : 0,
        gallera: { level: state.gallera?.level ?? -1, peleas: s.peleas, won: s.peleasWon, lost: s.gallosLost, net: s.galleraNet, stops: m.galloStops, tramposos: m.tramposos, poisoned: s.envenenados, caught: s.tramposos, cuidador: state.gallera?.cuidador ? 1 : 0 },
        galleraShare: s.earned ? s.galleraNet / s.earned : 0,
        sicarios: { visits: s.sicarios, hens: m.sicarioHens, stopped: s.retenes, policias: state.defences.includes('policias') ? 1 : 0, parrillero: state.defences.includes('parrillero') ? 1 : 0 },
        galloShare: s.earned ? m.galloSpent / s.earned : 0,
        almohadas: s.almohadas,
        almohadaShare: s.earned ? s.almohadaEarned / s.earned : 0,
        diseaseShare: s.earned ? ((m.disease.dead + m.disease.culled + m.disease.away) * S.henCost(state) + m.disease.cal + m.disease.vet) / s.earned : 0,
        ruletaShare: s.earned ? m.ruletaPesos / s.earned : 0,
        muchachosShare: s.earned ? (s.muchachos || 0) / s.earned : 0,
        muchachosAt: m.muchachosAt ?? null,
        letterAt: m.letterAt ?? null,
        brokenShare: state.stats.broken / Math.max(1, state.stats.sold + state.stats.broken),
        buys: m.buys,
    };
}

function clock(seconds) {
    const mm = Math.floor(seconds / 60);
    const ss = Math.floor(seconds % 60);
    return `${String(mm).padStart(3)}:${String(ss).padStart(2, '0')}`;
}

/* ---------- report ---------- */

const quantile = (values, q) => {
    const v = values.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const pos = (v.length - 1) * q;
    const lo = Math.floor(pos);
    return v[lo] + (v[Math.min(lo + 1, v.length - 1)] - v[lo]) * (pos - lo);
};

const RED = (s) => (process.stdout.isTTY ? `\x1b[31m${s}\x1b[0m` : s);
const GREEN = (s) => (process.stdout.isTTY ? `\x1b[32m${s}\x1b[0m` : s);
const DIM = (s) => (process.stdout.isTTY ? `\x1b[2m${s}\x1b[0m` : s);

const fmtMin = (x) => (x === null ? '—' : x.toFixed(1));
const fmtPct = (x) => (x === null ? '—' : `${(x * 100).toFixed(1)}%`);
const fmtPesos = (x) => {
    if (x === null) return '—';
    if (Math.abs(x) >= 1e6) return `${(x / 1e6).toFixed(2).replace('.', ',')} M`;
    return Math.round(x).toLocaleString('es-CO');
};

/** "median [p10–p90]" over the runs, `n/total` when not every run got there. */
function spread(values, fmt, total) {
    const got = values.filter((x) => x !== null && x !== undefined);
    if (!got.length) return DIM('never');
    const text = `${fmt(quantile(got, 0.5))} ${DIM(`[${fmt(quantile(got, 0.1))}–${fmt(quantile(got, 0.9))}]`)}`;
    return got.length < total ? `${text} ${DIM(`(${got.length}/${total} runs)`)}` : text;
}

function report(profileId, runs, opts, GOALS) {
    const P = PROFILES[profileId];
    const n = runs.length;
    const out = [];
    const away = P.session ? `, ${P.session} min on / ${P.away} min away` : ', one sitting';
    out.push(`\n=== ${P.name} — ${n} seed${n > 1 ? 's' : ''}, ${opts.minutes} min, ×${P.speed}, taps ${P.taps}/s, shoos ${Math.round(P.shoo * 100)}%, vacuna: ${P.vacuna}${away} ===`);
    out.push(DIM('Active minutes (time on the farm), median [10th–90th percentile].'));

    out.push('\nGoals (minute first met)');
    for (const g of GOALS) out.push(`  ${g.text.padEnd(36)} ${spread(runs.map((r) => r.goals[g.text] ?? null), fmtMin, n)}`);
    out.push(`  ${'First threat'.padEnd(36)} ${spread(runs.map((r) => r.firstThreat), fmtMin, n)}`);
    out.push(`  ${'Los muchachos taken on'.padEnd(36)} ${spread(runs.map((r) => r.muchachosAt), fmtMin, n)}`);
    out.push(`  ${"El patrón's letter (the sale)".padEnd(36)} ${spread(runs.map((r) => r.letterAt), fmtMin, n)}`);

    out.push('\nOver time (medians)');
    out.push(`  ${'min'.padStart(5)} ${'hens'.padStart(6)} ${'eggs/s'.padStart(7)} ${'laid/min'.padStart(9)} ${'sold/min'.padStart(9)} ${'income/min'.padStart(12)} ${'cash'.padStart(12)}`);
    const rows = runs[0].samples.length;
    for (let i = 0; i < rows; i++) {
        const at = (k) => quantile(runs.map((r) => r.samples[i]?.[k] ?? null), 0.5);
        // Per minute since the row before.
        const rate = (k) => (i ? quantile(runs.map((r) => (r.samples[i] && r.samples[i - 1]
            ? (r.samples[i][k] - r.samples[i - 1][k]) / Math.max(1, r.samples[i].min - r.samples[i - 1].min) : null)), 0.5) : null);
        const count = (x) => (x === null ? '—' : String(Math.round(x)));
        out.push(`  ${String(runs[0].samples[i].min).padStart(5)} ${String(Math.round(at('hens'))).padStart(6)} ${at('eps').toFixed(1).padStart(7)} ${count(rate('laid')).padStart(9)} ${count(rate('sold')).padStart(9)} ${fmtPesos(rate('earned')).padStart(12)} ${fmtPesos(at('pesos')).padStart(12)}`);
    }

    out.push('\nLosses and leaks (share)');
    const line = (label, key, fmt = fmtPct) => out.push(`  ${label.padEnd(36)} ${spread(runs.map((r) => r[key]), fmt, n)}`);
    line('Eggs gone bad / laid', 'spoiledShare');
    line('Eggs eaten by la chucha / laid', 'eatenShare');
    line('Hens hungry (time share)', 'hungryShare');
    line('Basket full (time share)', 'fullShare');
    line('Threat losses / income, no defence', 'lossOpen');
    line('Threat losses / income, defended', 'lossGuarded');
    line('La vacuna paid / income', 'vacunaShare');
    line('Supermarket fines / income', 'finesShare');
    line('Goal rewards / all pesos in', 'rewardsShare');
    if (P.session) line('Away net pesos per s / live income per s', 'awayRatio', (x) => x.toFixed(2));
    if (P.session) line('Old hens / flock at the end', 'oldShare');
    const avg = (key) => runs.reduce((sum, r) => sum + r[key], 0) / n;
    line('Eggs broken on aguardiente / handed over', 'brokenShare');
    out.push(`  ${'Boosts per run'.padEnd(36)} ${avg('boostsSeen').toFixed(1)} ${DIM(`(used ${avg('boostsUsed').toFixed(1)})`)}`);
    out.push(`  ${'Hens dead of old age per run'.padEnd(36)} ${avg('died').toFixed(1)}`);
    out.push(`  ${"Los muchachos' cut / income".padEnd(36)} ${fmtPct(avg('muchachosShare'))}`);
    out.push(`  ${'Ruleta spins per run'.padEnd(36)} ${avg('spins').toFixed(1)} ${DIM(`(net pesos ${fmtPct(avg('ruletaShare'))} of income; gripe killed ${avg('gripe').toFixed(1)} hens a run)`)}`);
    const dz = (k) => runs.reduce((sum, r) => sum + r.disease[k], 0) / n;
    out.push(`  ${'Outbreaks per run'.padEnd(36)} ${dz('omens').toFixed(1)} ${DIM(`(cal stopped ${dz('stopped').toFixed(1)}; hens dead ${dz('dead').toFixed(1)}, culled ${dz('culled').toFixed(1)}, away ${dz('away').toFixed(1)}; cost ${fmtPct(avg('diseaseShare'))} of income)`)}`);
    const pl = (k) => runs.reduce((sum, r) => sum + r.planta[k], 0) / n;
    out.push(`  ${'La planta: hens sent per run'.padEnd(36)} ${pl('sent').toFixed(1)} ${DIM(`(broilers bought ${pl('churned').toFixed(1)}; pieces sold ${pl('meat').toFixed(1)}; meat ${fmtPct(avg('meatShare'))} of income; level at the end ${pl('level').toFixed(1)})`)}`);
    const po = (k) => runs.reduce((sum, r) => sum + r.potrero[k], 0) / n;
    out.push(`  ${'La planta\'s threats: inspector / income'.padEnd(36)} ${fmtPct(avg('inspectorShare'))} ${DIM(`(seals ${po('sealed').toFixed(1)} a run)`)}`);
    out.push(`  ${'  meat thieves per run'.padEnd(36)} ${po('thieves').toFixed(1)} ${DIM(`(pieces stolen ${po('stolen').toFixed(1)}, ${fmtPct(avg('stolenShare'))} of income live)`)}`);
    out.push(`  ${'  apagones per run'.padEnd(36)} ${po('apagones').toFixed(1)} ${DIM(`(pieces gone off ${po('lost').toFixed(1)}; lost and diesel ${fmtPct(avg('apagonShare'))} of income live)`)}`);
    out.push(`  ${'  vegan protests per run'.padEnd(36)} ${po('veganos').toFixed(1)} ${DIM(`(empanadas ${fmtPct(avg('empanadaShare'))} of income; hens freed ${po('freed').toFixed(1)})`)}`);
    out.push(`  ${'La abuela: pillows sold per run'.padEnd(36)} ${(runs.reduce((sum, r) => sum + r.almohadas, 0) / n).toFixed(1)} ${DIM(`(${fmtPct(avg('almohadaShare'))} of income)`)}`);
    const ga = (k) => runs.reduce((sum, r) => sum + r.gallera[k], 0) / n;
    const si = (k) => runs.reduce((sum, r) => sum + r.sicarios[k], 0) / n;
    out.push(`  ${'La gallera: fights per run'.padEnd(36)} ${ga('peleas').toFixed(1)} ${DIM(`(won ${ga('won').toFixed(1)}, gallos lost ${ga('lost').toFixed(1)}; net bets ${fmtPct(avg('galleraShare'))} of income, gallos bought ${fmtPct(avg('galloShare'))}; level at the end ${ga('level').toFixed(1)}; threats the gallo de patio stopped ${ga('stops').toFixed(1)}; tramposos at the cages ${ga('tramposos').toFixed(1)}, caught by Brayan or a tap ${ga('caught').toFixed(1)}, gallos poisoned ${ga('poisoned').toFixed(1)}, Brayan hired in ${fmtPct(ga('cuidador'))} of runs)`)}`);
    out.push(`  ${'Sicarios: visits per run'.padEnd(36)} ${si('visits').toFixed(1)} ${DIM(`(hens shot live ${si('hens').toFixed(1)}; stopped at the checkpoint ${si('stopped').toFixed(1)}; policías acostados in ${fmtPct(si('policias'))} of runs, the Ley del parrillero in ${fmtPct(si('parrillero'))})`)}`);
    out.push(`  ${'Threats per run'.padEnd(36)} ${avg('threats').toFixed(1)} ${DIM(`(tapped ${avg('shooed').toFixed(1)}, stopped by defences ${avg('stopped').toFixed(1)}; hens lost ${avg('killed').toFixed(1)}, of them to la vacuna ${avg('hensTaken').toFixed(1)})`)}`);

    out.push('\nAt the end (medians)');
    const fin = (k) => quantile(runs.map((r) => r.final[k]), 0.5);
    out.push(`  hens ${Math.round(fin('hens'))}, workers ${Math.round(fin('workers'))}, cash ${fmtPesos(fin('pesos'))} (unspent), earned ${fmtPesos(fin('earned'))}, eggs sold ${fmtPesos(fin('sold'))}`);
    out.push(`  selling the finca now: ${Math.round(fin('blessings'))} blessings for the pesos (as if a first farm), ${Math.round(fin('begged'))} begged for ${Math.round(fin('muertos'))} dead`);

    if (opts.from || opts.blessings) {
        out.push(DIM(`\nTargets left out: the runs started ${opts.from ? 'from a save' : 'with blessings'}.`));
        return out.join('\n');
    }
    out.push('\nTargets');
    for (const target of TARGETS) {
        if (target.profiles && !target.profiles.includes(profileId)) continue;
        const values = runs.map((r) => (target.metric.startsWith('goal:') ? r.goals[target.metric.slice(5)] ?? null : r[target.metric]));
        const med = quantile(values, 0.5);
        const isShare = !target.metric.startsWith('goal:') && target.metric !== 'firstThreat' && target.metric !== 'awayRatio';
        const shown = med === null ? 'never' : isShare ? fmtPct(med) : target.metric === 'awayRatio' ? med.toFixed(2) : `${med.toFixed(1)} min`;
        // A share with nothing to measure (no threats yet, no time away) is neither met nor missed.
        if (med === null && !target.metric.startsWith('goal:') && target.metric !== 'firstThreat') {
            out.push(`  ${DIM('·')} ${target.label.padEnd(46)} ${DIM('no data')}`);
            continue;
        }
        const ok = med !== null && (target.min === undefined || med >= target.min) && (target.max === undefined || med <= target.max);
        out.push(`  ${ok ? GREEN('✓') : RED('✗')} ${target.label.padEnd(46)} ${ok ? shown : RED(shown)}`);
    }
    return out.join('\n');
}

/* ---------- main ---------- */

if (!isMainThread) {
    parentPort.on('message', async (job) => {
        try {
            parentPort.postMessage({ ok: true, result: await runOne(job) });
        } catch (err) {
            parentPort.postMessage({ ok: false, error: err.stack || String(err) });
        }
    });
} else {
    main().catch((err) => {
        console.error(`\n${err.message.split("\n").find((l) => /Error/.test(l)) || err.message}`);
        process.exit(1);
    });
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const jobs = opts.profiles.flatMap((profile) => Array.from({ length: opts.seeds }, (_, k) => ({ profile, seed: opts.seed + k, minutes: opts.minutes, set: opts.set, log: opts.log, from: opts.from, blessings: opts.blessings })));
    const started = Date.now();
    // Each job runs in a fresh worker, so every run starts from clean modules (and its own --set and seed).
    const pool = Math.max(1, Math.min(jobs.length, availableParallelism() - 1));
    const results = [];
    let next = 0;
    await Promise.all(Array.from({ length: pool }, async () => {
        while (next < jobs.length) {
            const job = jobs[next++];
            const result = await new Promise((resolve, reject) => {
                const w = new Worker(new URL(import.meta.url));
                w.once('message', (msg) => {
                    w.terminate();
                    if (msg.ok) resolve(msg.result);
                    else reject(new Error(msg.error));
                });
                w.once('error', reject);
                w.postMessage(job);
            });
            results.push(result);
            process.stderr.write(`\r${results.length}/${jobs.length} runs`);
        }
    }));
    process.stderr.write(`\r${jobs.length} runs in ${((Date.now() - started) / 1000).toFixed(1)} s\n`);

    const D = await import(`${GAME}data.js`);
    applySets(D, opts.set);
    if (opts.set.length) console.log(`Overrides: ${opts.set.join(', ')}`);
    if (opts.blessings) console.log(`Bendiciones de la Abuela: ${opts.blessings} (everything sells for ×${(1 + opts.blessings * D.BENDICIONES.each).toFixed(1)})`);
    if (opts.from) {
        const save = JSON.parse(opts.from);
        console.log(`From a save: ${Math.round((save.stats?.played || 0) / 60)} min played, ${save.hens} hens, ${D.GOALS[save.goal]?.text ? `goal: ${D.GOALS[save.goal].text}` : 'goals done'}${save.stats?.played === undefined ? ' (from before the game counted play time: its clock starts at 0)' : ''}`);
    }
    for (const profile of opts.profiles) {
        const runs = results.filter((r) => r.profile === profile).sort((a, b) => a.seed - b.seed);
        if (opts.log) for (const r of runs) console.log(`\n--- ${PROFILES[profile].name}, seed ${r.seed} ---\n${r.lines.join('\n')}`);
        console.log(report(profile, runs, opts, D.GOALS));
    }
}
