/*
 * David's Chicken Farm — los sicarios en moto (no DOM): somebody at la gallera
 * didn't take a loss well. The numbers are in data.js (SICARIOS), the
 * counters in DEFENCES (policías acostados, Ley del parrillero).
 *
 * state.sicarios = { timer } once David has won a fight in the pit: game
 * seconds to the next visit. The visit itself is runtime only, like la
 * vacuna (a reload brings them back along the road: pendingVisits):
 *
 * world.sicarios = { kind, x, y, phase, riders, shots, timer, hit, back, fired }
 *   phase: 'coming' (along the road from the right), 'shooting' (slow, over
 *     the yard), 'fleeing' (off to the left, fast);
 *   riders: 2 (driver and parrillero), 1 (the driver, fleeing);
 *   shots: rounds the parrillero has left for the hens; hit: hens he killed;
 *     people: rounds that went at a nephew or the neighbour;
 *   back: rounds he owes the tower (Don Efraín shot at them); fired: real ms
 *     stamp of his last round, for the scene's shooting frame.
 */

import { AREA_W, AREAS, DEFENCES, GUARD, ROAD_Y, SICARIOS, THREATS } from './data.js';
import { hasDefence, loseHen, loseWorker, ruletaIncome } from './state.js';
import { mournNephews } from './escopeta.js';
import { guarded } from './muchachos.js';

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const WORLD_W = AREAS.length * AREA_W;
const defence = (id) => DEFENCES.find((d) => d.id === id);

/** Their visits start after David's first win in the pit (gallera.js calls this). */
export function startSicarios(state) {
    if (!state.sicarios) state.sicarios = { timer: rand(...SICARIOS.first) };
}

/** How many hens the parrillero has rounds for: a share of the flock, within SICARIOS.kills. */
export function sicariosKills(state) {
    const { share, min, max } = SICARIOS.kills;
    return Math.max(min, Math.min(max, Math.round(state.hens * share)));
}

/** What a dead parrillero has in his jacket: SICARIOS.loot minutes of income, at least lootMin. */
export const sicarioLoot = (state) => Math.max(SICARIOS.lootMin, Math.round((ruletaIncome(state) * SICARIOS.loot) / 1_000) * 1_000);

/**
 * Count down to their visit (`dt` game seconds). Due, the Ley del
 * parrillero's checkpoint may stop them first, and los muchachos always do.
 * Returns 'coming', 'stopped', 'muchachos', or null (not yet, or no sicarios).
 */
export function sicariosDue(state, dt) {
    const s = state.sicarios;
    if (!s || (s.timer -= dt) > 0) return null;
    s.timer = rand(...SICARIOS.every);
    if (guarded(state)) return 'muchachos';
    if (hasDefence(state, 'parrillero') && Math.random() < defence('parrillero').stop) {
        state.stats.retenes += 1;
        return 'stopped';
    }
    return 'coming';
}

/**
 * They ride in from the right (`again`: back after a reload, not a new visit,
 * with the rounds left and the hens already hit: { shots, hit, people }).
 * Pushes 'sicariosComing' (with the gallero David beat last).
 */
export function sendSicarios(world, again = null) {
    const { state } = world;
    world.sicarios = { kind: 'sicarios', x: WORLD_W + 16, y: ROAD_Y, phase: 'coming', riders: 2, shots: sicariosKills(state), timer: 0, hit: 0, people: 0, back: 0, fired: 0 };
    if (again?.shots !== undefined) Object.assign(world.sicarios, { shots: Math.min(again.shots, world.sicarios.shots), hit: again.hit || 0, people: again.people || 0 });
    if (!again) state.stats.sicarios += 1;
    world.events.push({ type: 'sicariosComing', gallero: state.gallera?.beat || null });
}

/** The parrillero's pistol (world px): out over the driver's shoulder, the moto facing left. */
export const sicarioMuzzle = (m) => ({ x: m.x - 5, y: ROAD_Y - 21 });

/**
 * The visit for `dt` game seconds: the timer, the ride along the road, the
 * parrillero's rounds (at the tower if he owes it some, else at a hen in the
 * open near the moto) and the getaway. Pushes 'sicariosStopped',
 * 'sicariosShot' ({ from, x, y, hen, tower }) and 'sicariosGone' ({ hens }).
 */
export function stepSicarios(world, dt) {
    const { state } = world;
    const due = sicariosDue(state, dt);
    if (due === 'stopped' || due === 'muchachos') world.events.push({ type: 'sicariosStopped', by: due });
    else if (due && !world.sicarios && state.hens > 1) sendSicarios(world);
    const m = world.sicarios;
    if (!m) return;
    if (m.phase === 'fleeing') {
        m.x -= SICARIOS.flee * dt;
        if (m.x < -30) world.sicarios = null;
        return;
    }
    const bumps = hasDefence(state, 'policias');
    const [x0, x1] = SICARIOS.zone;
    if (m.phase === 'coming' && m.x <= x1) m.phase = 'shooting';
    m.x -= (m.phase === 'shooting' ? SICARIOS.slow * (bumps ? defence('policias').slow : 1) : SICARIOS.speed) * dt;
    if (m.x <= x0 || (m.phase === 'shooting' && m.shots <= 0 && m.back <= 0)) {
        flee(world);
        return;
    }
    if ((m.timer -= dt) > 0) return;
    const from = sicarioMuzzle(m);
    if (m.back > 0) {
        // Shot at from the tower: he answers the tower.
        m.back -= 1;
        m.timer = SICARIOS.gap;
        m.fired = Date.now();
        world.events.push({ type: 'sicariosShot', from, x: GUARD.x + rand(-6, 6), y: GUARD.y - 34 + rand(-4, 4), tower: true, hen: false });
        return;
    }
    if (m.phase !== 'shooting' || m.shots <= 0) return;
    m.timer = SICARIOS.gap;
    m.shots -= 1;
    m.fired = Date.now();
    const bouncing = bumps && Math.random() < defence('policias').miss;
    if (Math.random() < SICARIOS.people && !bouncing && shootPerson(world, from)) return;
    const open = state.hens > 1 ? world.hens.filter((h) => h.mode !== 'inside' && Math.abs(h.x - m.x) < 100) : [];
    const hen = open.length ? pick(open) : null;
    // Over the policías acostados he bounces, and misses one in two.
    if (!hen || bouncing) {
        const x = hen ? hen.x + rand(-14, 14) : m.x + rand(-40, 40);
        const y = hen ? hen.y + rand(-6, 3) : rand(110, 150);
        world.events.push({ type: 'sicariosShot', from, x, y, tower: false, hen: false });
        return;
    }
    const i = world.hens.indexOf(hen);
    world.hens.splice(i, 1);
    loseHen(state, i, hen.x);
    world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
    m.hit += 1;
    world.events.push({ type: 'sicariosShot', from, x: hen.x, y: hen.y - 4, tower: false, hen: true });
}

/**
 * A round at a person near the moto: a nephew in the yard (he dies; his
 * mother comes for a colecta), or the neighbour on the road (she runs, and
 * stays away a while). Never the robot. Pushes 'sicariosShot' with `nephew`
 * or `neighbour`; returns false if nobody was in reach.
 */
function shootPerson(world, from) {
    const m = world.sicarios;
    const { state } = world;
    const near = (x) => Math.abs(x - m.x) < 100;
    const nephews = world.workers.filter((w) => w.id !== 'robot' && near(w.x));
    const buyer = state.buyer;
    const neighbour = buyer.phase !== 'away' && !buyer.hurt && near(buyer.x);
    if (!nephews.length && !neighbour) return false;
    m.people += 1;
    if (nephews.length && (!neighbour || Math.random() < 0.5)) {
        const w = pick(nephews);
        world.workers.splice(world.workers.indexOf(w), 1);
        loseWorker(state, w.id);
        world.corpses.push({ x: w.x, y: w.y, flip: w.flip, time: THREATS.corpse, kind: w.sprite });
        mournNephews(world, [w.name], true);
        world.events.push({ type: 'sicariosShot', from, x: w.x, y: w.y - 8, tower: false, hen: false, nephew: w.name });
        return true;
    }
    buyer.phase = 'leaving';
    buyer.hurt = true; // she runs, and stays away (world.js)
    world.events.push({ type: 'sicariosShot', from, x: buyer.x, y: ROAD_Y - 10, tower: false, hen: false, neighbour: buyer.name });
    return true;
}

/** They gun it off to the left. Pushes 'sicariosGone' once. */
function flee(world) {
    const m = world.sicarios;
    if (m.phase === 'fleeing') return;
    m.phase = 'fleeing';
    world.events.push({ type: 'sicariosGone', hens: m.hit, riders: m.riders, people: m.people });
}

/** Is the moto where Don Efraín would shoot at it: on the road in reach of the tower, someone on it? */
export const sicariosInReach = (world) => {
    const m = world.sicarios;
    return !!m && m.riders > 0 && m.x > 0 && m.x < GUARD.x + 90;
};

/** Don Efraín fired at them: the parrillero turns his pistol on the tower (once a burst). */
export function shotAtSicarios(world) {
    const m = world.sicarios;
    if (m?.riders === 2 && m.phase !== 'fleeing' && m.back <= 0) m.back = SICARIOS.back;
}

/**
 * A bullet in the moto: one rider dies, the parrillero first (`blast`: la
 * escopeta's, the tank goes up and takes both). The parrillero dead, the
 * driver flees; the driver dead, the moto is a wreck on the road. A dead
 * parrillero's jacket pays (sicarioLoot). Returns { killed, loot, crashed }.
 */
export function hitSicarios(world, blast = false) {
    const m = world.sicarios;
    const { state } = world;
    const killed = blast ? m.riders : 1;
    const parrillero = m.riders === 2;
    const loot = parrillero ? sicarioLoot(state) : 0;
    state.pesos += loot;
    // Bodies on the road: the parrillero behind the driver (to the right, the moto facing left).
    for (let k = 0; k < killed; k++) world.corpses.push({ x: m.x + (m.riders - k === 2 ? 6 : -4), y: ROAD_Y, flip: k % 2 === 0, time: THREATS.corpse, kind: 'sicario' });
    m.riders -= killed;
    state.stats.sicariosKilled += killed;
    if (m.riders > 0) {
        flee(world);
        m.shots = 0;
        m.back = 0;
        return { killed, loot, crashed: false };
    }
    world.wrecks.push({ kind: 'sicarios', x: m.x, time: SICARIOS.wreck });
    if (m.phase !== 'fleeing') world.events.push({ type: 'sicariosGone', hens: m.hit, riders: 0 });
    world.sicarios = null;
    return { killed, loot, crashed: true };
}

/** A reload: if they were still on their way or shooting, what brings them back along the road (rounds left, hens hit), else null. */
export const pendingSicarios = (world) => {
    const m = world.sicarios;
    return m && m.phase !== 'fleeing' ? { shots: m.shots, hit: m.hit, people: m.people } : null;
};

/**
 * Away (one second): their visit comes on its timer, once per absence
 * (`once`); the checkpoint may stop them. The parrillero gets his share of
 * the flock (half, over the policías acostados). Returns { stopped, killed }.
 */
export function sicariosAway(state, once) {
    const due = sicariosDue(state, 1);
    if (!due || once.has('sicarios')) return { stopped: 0, killed: 0 };
    once.add('sicarios');
    if (due === 'stopped' || due === 'muchachos') return { stopped: 1, killed: 0 };
    const share = hasDefence(state, 'policias') ? 1 - defence('policias').miss : 1;
    const killed = Math.min(state.hens - 1, Math.round(sicariosKills(state) * share));
    for (let k = 0; k < killed; k++) loseHen(state, Math.floor(Math.random() * state.hens), 20 + Math.random() * (AREA_W - 40));
    state.stats.sicarios += 1;
    return { stopped: 0, killed: Math.max(0, killed) };
}
