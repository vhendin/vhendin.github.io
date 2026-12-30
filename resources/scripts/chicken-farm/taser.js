/*
 * David's Chicken Farm — el taser de papá (no DOM): the sobrino's perk, which
 * the primos share. The numbers are in data.js (TASER).
 *
 * The boys are a defence against el zorro and la chucha (TASER_STOPPER, in
 * state.js's guards): when they're the stopper a threat rolled, the nearest
 * boy off his phone runs at it during its warning (threats.js asks stepTaser),
 * and the warning holds while he runs. At the fence he zaps, and mostly it's
 * the threat that gets it; or he gets himself, a hen, the pet or the
 * Recogetrón, and the threat gets in while everyone stares.
 *
 * Runtime: a running boy has `mode: 'taser'`, a zapped one `mode: 'zapped'`
 * (world.js steps them); the threat keeps its boy in `zapper`.
 * Saved: state.sulk = { dog, cat } game seconds a zapped pet hides under the
 * house (it stops nothing meanwhile), state.haywire the seconds a zapped
 * Recogetrón has left before it breaks.
 */

import { DEFENCES, EGG, TASER, THREATS, YARD } from './data.js';
import { hasPerk, loseHen } from './state.js';

/** The boys as a defence (rollStopper): after the pets and the gallo, before the fence. */
export const TASER_STOPPER = { id: 'taser', taser: true, stop: TASER.stop, name: 'El taser de papá' };

/** The chance one of their zaps goes wrong, when everything it could go wrong on is there. */
export const TASER_MISS = Object.values(TASER.mishaps).reduce((sum, p) => sum + p, 0);

/** The boys have the taser: the perk, and the sobrino to hold it. */
export const armed = (state) => hasPerk(state, 'taser') && state.workers.includes('sobrino');

/** Is the pet of `kind` ('dog', 'cat') under the house after a zap? */
export const sulking = (state, kind) => (state.sulk?.[kind] || 0) > 0;

const isBoy = (w) => w.id === 'sobrino' || w.id === 'primo';
const petName = (kind) => DEFENCES.find((d) => d.pet === kind)?.name || 'the dog';

/**
 * The sulk and the haywire run down (game seconds; away too). Returns the
 * events of what ended: 'taserPetBack' { pet }, 'taserRobotDone'.
 */
export function tickTaser(state, dt) {
    const events = [];
    for (const kind of Object.keys(state.sulk || {})) {
        if (state.sulk[kind] <= 0) continue;
        state.sulk[kind] -= dt;
        if (state.sulk[kind] <= 0) {
            delete state.sulk[kind];
            events.push({ type: 'taserPetBack', pet: petName(kind) });
        }
    }
    if (state.haywire > 0 && (state.haywire -= dt) <= 0) {
        state.haywire = 0;
        state.robotBroken = true;
        events.push({ type: 'taserRobotDone' });
    }
    return events;
}

/**
 * During a warning the boys are to stop: send the nearest boy off his phone
 * (a boy already running keeps going) and zap when he's there. Returns
 * 'running' (the warning holds), 'zapped' (it's stopped: the caller sends it
 * off), 'mishap' (it gets in) or null (nobody free: the warning runs on).
 */
export function stepTaser(world, t) {
    if (t.zapper && (!world.workers.includes(t.zapper) || t.zapper.mode !== 'taser')) t.zapper = null;
    if (!t.zapper) {
        const free = world.workers.filter((w) => isBoy(w) && w.mode !== 'phone' && w.mode !== 'zapped');
        if (!free.length) return null;
        t.zapper = free.reduce((a, b) => (Math.abs(b.x - t.x) < Math.abs(a.x - t.x) ? b : a));
        t.zapper.mode = 'taser';
        t.zapper.target = null;
    }
    const w = t.zapper;
    if (Math.hypot(w.x - t.x, w.y - (YARD.top + 2)) > TASER.reach) return 'running';
    return zap(world, t, w);
}

/** Who a mishap of `outcome` can hit: the nearest open hen, the pet, the working Recogetrón (or null). */
function victim(world, outcome, w) {
    const { state } = world;
    const dist = (e) => Math.hypot(e.x - w.x, e.y - w.y);
    const nearest = (list) => (list.length ? list.reduce((a, b) => (dist(b) < dist(a) ? b : a)) : null);
    if (outcome === 'hen') return state.hens > 1 ? nearest(world.hens.filter((h) => h.mode !== 'inside')) : null;
    if (outcome === 'pet') return nearest(world.pets.filter((p) => p.kind !== 'gallo' && !sulking(state, p.kind)));
    if (outcome === 'robot') return !state.robotBroken && !(state.haywire > 0) ? world.workers.find((r) => r.id === 'robot') || null : null;
    return null;
}

/**
 * Roll what the zap hits: { outcome, target }. A mishap with nobody to happen
 * to is a clean zap; one whose victim is out of reach (TASER.near) is his own.
 */
function rollZap(world, w) {
    let r = Math.random();
    for (const [outcome, p] of Object.entries(TASER.mishaps)) {
        if ((r -= p) >= 0) continue;
        if (outcome === 'self') return { outcome };
        const target = victim(world, outcome, w);
        if (!target) return { outcome: 'zapped' };
        return Math.hypot(target.x - w.x, target.y - w.y) > TASER.near ? { outcome: 'self' } : { outcome, target };
    }
    return { outcome: 'zapped' };
}

/** The zap: what it hit, its event, and the boy back to work (or flat on the grass). */
function zap(world, t, w) {
    const { state } = world;
    const { outcome, target } = rollZap(world, w);
    const event = { type: 'taserZap', outcome, name: w.name, kind: t.kind, x: t.x, y: t.y, from: { x: w.x, y: w.y } };
    w.mode = 'idle';
    w.timer = 0.5;
    t.zapper = null;
    if (outcome === 'self') {
        w.mode = 'zapped';
        w.timer = TASER.stunned;
    } else if (outcome === 'hen') {
        const hen = target;
        event.at = { x: hen.x, y: hen.y };
        if (Math.random() < TASER.fried) {
            const i = world.hens.indexOf(hen);
            world.hens.splice(i, 1);
            loseHen(state, i, hen.x);
            world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
            event.fried = true;
        } else {
            state.groundEggs.push({ x: Math.round(hen.x), y: Math.round(hen.y + 2), gold: true, age: 0, born: performance.now() });
            state.stats.laid += 1;
            if (state.groundEggs.length > EGG.groundCap) state.groundEggs.shift();
        }
    } else if (outcome === 'pet') {
        const pet = target;
        state.sulk = { ...state.sulk, [pet.kind]: TASER.sulk };
        event.pet = petName(pet.kind);
        event.at = { x: pet.x, y: pet.y };
    } else if (outcome === 'robot') {
        state.haywire = TASER.haywire;
        event.at = { x: target.x, y: target.y };
    }
    world.events.push(event);
    return outcome === 'zapped' ? 'zapped' : 'mishap';
}
