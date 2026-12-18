/*
 * The Egg Finca — la escopeta: an aimed shot at anything on the farm, the
 * police when a shot goes into the neighbour, and the sister when it goes
 * into a nephew. No DOM: main.js puts the button up and turns a tap into fire().
 *
 * A shot lands up to ESCOPETA.spread px off the tap and hits every body within
 * ESCOPETA.radius px of where it lands (a body is a box over its feet): the
 * threat dies and the next one waits longer, a vacuna man on the road stops
 * being a problem, hens, pollitos, pets and nephews die, the robot breaks, the
 * chiva blows up (a fireball that hits everything near it, and the police come),
 * and the neighbour runs off and sends the police.
 */

import { ESCOPETA, ROAD_Y, THREATS, VACUNA } from './data.js';
import { familyDemand, loseChannel, loseChick, loseHen, losePet, loseWorker, payPolice, policeDemand, threatWait } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);

// Half-width and height of a body, over its feet.
const BOX = { hen: [4, 9], fox: [7, 9], chucha: [7, 6], person: [4, 16], robot: [6, 15], chick: [4, 8], dog: [7, 11], cat: [6, 8], chiva: [30, 34] };
// Where the police stand: next to la vacuna's spot at the gate. The sister stands on its other side.
const POLICE_X = VACUNA.gateX + 12;
const FAMILY_X = VACUNA.gateX - 12;
// The chiva's wheels, at the bottom of the scene.
const BUS_Y = ROAD_Y + 2;

/** True if a blast at (ix, iy) reaching `radius` px hits a body with its feet at (x, y). */
function hits(ix, iy, x, y, [halfW, h], radius = ESCOPETA.radius) {
    const dx = Math.max(0, Math.abs(ix - x) - halfW);
    const dy = iy > y ? iy - y : iy < y - h ? y - h - iy : 0;
    return Math.hypot(dx, dy) <= radius;
}

/** The shotgun button is up: whenever the gun is bought. */
export const canShoot = (world) => world.state.escopeta;

/**
 * Fire at (x, y) in world px (the caller checks there are shells). Uses a
 * shell and does what the pellets hit; a hit chiva blows up and its fireball
 * hits everything around it too. Returns { x, y, kill (the threat's kind, or
 * null), vacuna, hens, neighbour (her name, or null), nephews (their names),
 * robot, chicks, pets (their names), chiva (where it blew up, or null) }.
 */
export function fire(world, x, y) {
    const { state } = world;
    state.shells -= 1;
    state.stats.shots += 1;
    const angle = Math.random() * Math.PI * 2;
    const off = Math.sqrt(Math.random()) * ESCOPETA.spread;
    const result = shot(world, x + Math.cos(angle) * off, y + Math.sin(angle) * off, ESCOPETA.radius);
    world.events.push({ type: 'shot', ...result });
    return result;
}

/**
 * A shot landing at (ix, iy) that hits everything within `radius` px (la
 * escopeta's, or the vigilante's bullet): what it hits, the chiva's fireball,
 * and who comes to the gate about it (the sister, the police). Returns the
 * same result as fire(), without an event. With `vehicles: false` (Don
 * Efraín's bullets) it passes the chiva by: blowing one up is only ever the
 * player's own doing.
 */
export function shot(world, ix, iy, radius, { vehicles = true } = {}) {
    const result = { x: ix, y: iy, kill: null, vacuna: false, hens: 0, neighbour: null, nephews: [], robot: false, chicks: 0, pets: [], chiva: null };
    strike(world, ix, iy, radius, result, vehicles);
    if (result.chiva) strike(world, result.chiva.x, result.chiva.y, ESCOPETA.chiva.radius, result);
    if (result.nephews.length) {
        if (world.family?.phase === 'coming') world.family.names.push(...result.nephews);
        else if (world.familyLater) world.familyLater.names.push(...result.nephews);
        else world.familyLater = { timer: rand(...ESCOPETA.family.after), names: [...result.nephews] };
    }
    // The police come once, for the worst of it.
    if ((result.neighbour || result.chiva) && !world.police) {
        if (!world.policeLater) world.policeLater = { timer: rand(...ESCOPETA.police.after), captain: false };
        if (result.chiva) world.policeLater.chiva = true;
    }
    return result;
}

/** Everything a blast at (ix, iy) reaching `radius` px hits, added to `result`. */
function strike(world, ix, iy, radius, result, vehicles = true) {
    const { state } = world;
    const hit = (x, y, box) => hits(ix, iy, x, y, box, radius);

    const t = world.threat;
    if (t && hit(t.x, t.y, BOX[t.kind])) {
        world.corpses.push({ x: t.x, y: t.y, flip: t.flip, time: THREATS.corpse, kind: t.kind });
        world.threat = null;
        state.threatTimer = threatWait(state) * ESCOPETA.peace;
        result.kill = t.kind;
    }
    const v = world.vacuna;
    // Not while he's at the gate (David is busy answering him then).
    if (v && v.phase !== 'here' && hit(v.x, ROAD_Y, BOX.person)) {
        world.corpses.push({ x: v.x, y: ROAD_Y, flip: true, time: THREATS.corpse, kind: 'vacuna' });
        world.vacuna = null;
        world.revenge = null; // nobody left to send anyone back
        result.vacuna = true;
    }
    // From the end of the list, so the indices of the hens still to check (and their hen order) stay put.
    for (let i = world.hens.length - 1; i >= 0 && state.hens > 1; i--) {
        const hen = world.hens[i];
        if (hen.mode === 'inside' || !hit(hen.x, hen.y, BOX.hen)) continue;
        world.hens.splice(i, 1);
        loseHen(state, i, hen.x);
        world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
        result.hens += 1;
    }
    for (let i = world.chicks.length - 1; i >= 0; i--) {
        const chick = world.chicks[i];
        if (!hit(chick.x, chick.y, BOX.chick)) continue;
        world.chicks.splice(i, 1);
        loseChick(state);
        world.corpses.push({ x: chick.x, y: chick.y, flip: chick.flip, time: THREATS.corpse, kind: 'chick' });
        result.chicks += 1;
    }
    for (let i = world.pets.length - 1; i >= 0; i--) {
        const pet = world.pets[i];
        if (!hit(pet.x, pet.y, BOX[pet.kind])) continue;
        world.pets.splice(i, 1);
        result.pets.push(losePet(state, pet.kind));
        world.corpses.push({ x: pet.x, y: pet.y, flip: pet.flip, time: THREATS.corpse, kind: pet.kind });
    }
    const buyer = state.buyer;
    if (buyer.phase !== 'away' && !buyer.hurt && hit(buyer.x, ROAD_Y, BOX.person)) {
        buyer.phase = 'leaving';
        buyer.hurt = true; // she runs, and stays away (world.js)
        result.neighbour = buyer.name;
    }
    // Helpers: a nephew dies (and his mother will come), the robot breaks.
    for (let i = world.workers.length - 1; i >= 0; i--) {
        const w = world.workers[i];
        const robot = w.id === 'robot';
        if ((robot && state.robotBroken) || !hit(w.x, w.y, BOX[robot ? 'robot' : 'person'])) continue;
        if (robot) {
            state.robotBroken = true;
            w.mode = 'idle';
            w.target = null;
            result.robot = true;
            continue;
        }
        world.workers.splice(i, 1);
        loseWorker(state, w.id);
        world.corpses.push({ x: w.x, y: w.y, flip: w.flip, time: THREATS.corpse, kind: w.sprite });
        result.nephews.push(w.name);
    }
    // The chiva: it goes up, and leaves a burning wreck on the road.
    const bus = world.chiva;
    if (vehicles && bus && hit(bus.x, BUS_Y, BOX.chiva)) {
        world.chiva = null;
        loseChannel(state, 'chiva');
        world.wreck = { x: bus.x, time: ESCOPETA.chiva.wreck };
        result.chiva = { x: bus.x, y: BUS_Y - 14 };
    }
}

/** The chiva's wreck burns on the road, then is towed away. `dt` is game seconds. */
export function stepWreck(world, dt) {
    if (world.wreck && (world.wreck.time -= dt) <= 0) world.wreck = null;
}

/**
 * The sister, after a shot nephew: she walks up to the gate, wants money for
 * the funeral (main.js asks), and after ESCOPETA.family.wait real seconds
 * without an answer takes more herself. `dt` is game seconds, `real` real seconds.
 */
export function stepFamily(world, dt, real) {
    const later = world.familyLater;
    if (later && !world.family && (later.timer -= dt) <= 0) {
        world.familyLater = null;
        world.family = { x: -12, phase: 'coming', names: later.names, flip: false };
    }
    const f = world.family;
    if (!f) return;
    const step = VACUNA.walkSpeed * dt;
    if (f.phase === 'coming') {
        f.x += step;
        if (f.x < FAMILY_X) return;
        f.x = FAMILY_X;
        f.phase = 'here';
        f.demand = familyDemand(world.state, f.names.length);
        f.wait = f.waitFull = ESCOPETA.family.wait;
        world.events.push({ type: 'familyHere', names: f.names, demand: f.demand });
    } else if (f.phase === 'here') {
        if ((f.wait -= real) > 0) return;
        const took = answerFamily(world, false);
        if (took !== null) world.events.push({ type: 'familyTook', pesos: took });
    } else {
        f.flip = true;
        f.x -= step;
        if (f.x <= -12) world.family = null;
    }
}

/** Pay the funeral (true) or not (false: she takes `refuse` × as much). Returns the pesos gone, or null if she isn't waiting. */
export function answerFamily(world, pay) {
    const f = world.family;
    if (f?.phase !== 'here') return null;
    f.phase = 'leaving';
    const { state } = world;
    const paid = Math.min(state.pesos, pay ? f.demand : Math.round((f.demand * ESCOPETA.family.refuse) / 1_000) * 1_000);
    state.pesos -= paid;
    return paid;
}

/**
 * The police (after a shot neighbour, or a mordida that came back): they walk
 * up to the gate, wait ESCOPETA.police.wait real seconds for an answer (main.js
 * asks), then walk off. `dt` is game seconds, `real` real seconds.
 */
export function stepPolice(world, dt, real) {
    const { state } = world;
    const later = world.policeLater;
    if (later && !world.police && (later.timer -= dt) <= 0) {
        world.policeLater = null;
        world.police = { x: -12, phase: 'coming', captain: later.captain, chiva: !!later.chiva, flip: false };
    }
    const p = world.police;
    if (!p) return;
    const step = VACUNA.walkSpeed * dt;
    if (p.phase === 'coming') {
        p.x += step;
        if (p.x < POLICE_X) return;
        p.x = POLICE_X;
        p.phase = 'here';
        p.demand = policeDemand(state, p.captain, p.chiva ? ESCOPETA.chiva.fine : 1);
        p.wait = p.waitFull = ESCOPETA.police.wait;
        world.events.push({ type: 'policeHere', captain: p.captain, chiva: p.chiva, ...p.demand });
    } else if (p.phase === 'here') {
        if ((p.wait -= real) > 0) return;
        const paid = answerPolice(world, 'fine');
        if (paid !== null) world.events.push({ type: 'policeIgnored', paid });
    } else {
        p.flip = true;
        p.x -= step;
        if (p.x <= -12) world.police = null;
    }
}

/**
 * The player's answer to the police: 'fine' or 'bribe' (a captain takes no
 * mordida). Returns the pesos paid, or null if nobody is waiting. A mordida
 * may come back later, with the captain and a double fine.
 */
export function answerPolice(world, how) {
    const p = world.police;
    if (p?.phase !== 'here') return null;
    p.phase = 'leaving';
    if (how !== 'bribe' || p.captain) return payPolice(world.state, p.demand.fine);
    if (Math.random() < ESCOPETA.police.comeback) world.policeLater = { timer: rand(...ESCOPETA.police.back), captain: true };
    return payPolice(world.state, p.demand.bribe);
}
