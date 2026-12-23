/*
 * David's Chicken Farm — la planta de beneficio on the farm (no DOM). The
 * economy (the corral, the work, the storage) is in state.js; this is what
 * shows: hens walking from the flock to the corral, the old ones on their own
 * once `auto` is on, and from the salchichón up the bodies in the yard carted
 * off to la planta after a moment.
 *
 * `world.toPlanta`: hens on their way, [{ x, y, tx, ty, flip, anim, old, broiler }].
 * They already count in the corral (state.planta.queue), so la planta only
 * works on the hens that have arrived. Runtime only: after a reload they're
 * simply in the corral.
 */

import { PLANTA, ROAD_Y, THREATS } from './data.js';
import { addBody, buyEngorde, leavingHens, oldHens, plantaDef, plantaQueue, processPlanta, sendToPlanta, stepDown } from './state.js';

const WALK = 24; // px per second: the hens hurry along, they don't know where
const CART_AFTER = 4; // game seconds a body lies in the yard before it's carted off
const BODIES = new Set([undefined, 'fox', 'chucha', 'chick', 'gallo']); // corpse kinds that go in: hens, zorros, chuchas, pollitos, a shot gallo de patio (people and pets don't)

const rand = (min, max) => min + Math.random() * (max - min);

/**
 * `n` hens from the front of the flock walk to the corral (`auto`: the old
 * ones, on their own). Pushes 'plantaSent'. Returns how many went.
 */
export function sendHens(world, n, auto = false) {
    const { state } = world;
    const old = oldHens(state);
    const count = sendToPlanta(state, n, auto);
    if (!count) return 0;
    // The front of the flock is the front of world.hens.
    world.hens.splice(0, count).forEach((hen, i) => {
        world.toPlanta.push({
            x: hen.x,
            y: hen.y,
            tx: rand(...PLANTA.corral.x),
            ty: rand(...PLANTA.corral.y),
            flip: hen.x > PLANTA.corral.x[0],
            anim: hen.anim,
            old: i < old,
        });
    });
    world.events.push({ type: 'plantaSent', count, auto });
    return count;
}

/**
 * A truckload of broilers (pollos de engorde): dropped off on the road by
 * the corral, they waddle in. Pushes 'plantaEngorde'. Returns how many.
 */
export function buyBroilers(world) {
    const count = buyEngorde(world.state);
    for (let i = 0; i < count; i++) {
        world.toPlanta.push({
            x: PLANTA.corral.x[1] + 8 + rand(-6, 6),
            y: ROAD_Y - 6 + rand(-3, 3),
            tx: rand(...PLANTA.corral.x),
            ty: rand(...PLANTA.corral.y),
            flip: true,
            anim: Math.random() * 3000,
            broiler: true,
        });
    }
    if (count) world.events.push({ type: 'plantaEngorde', count });
    return count;
}

/**
 * La planta's step (`dt` game seconds): old hens leave on their own if
 * `auto` is on, hens on the way walk, bodies are carted off (from the
 * salchichón up), the hens in the corral are processed, and la abuela sews
 * the feathers into pillows. Pushes 'plantaSent', 'plantaMade',
 * 'plantaAlmohada' and 'bodyCarted'.
 */
export function stepPlanta(world, dt) {
    const { state } = world;
    const p = state.planta;
    if (!p) return;
    if (p.auto && leavingHens(state) > 0) sendHens(world, leavingHens(state), true);

    const step = WALK * dt;
    world.toPlanta = world.toPlanta.filter((hen) => {
        const dx = hen.tx - hen.x;
        const dy = hen.ty - hen.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= step) return false; // in the corral
        hen.x += (dx / dist) * step;
        hen.y += (dy / dist) * step;
        if (Math.abs(dx) > 0.5) hen.flip = dx < 0;
        return true;
    });

    if (plantaDef(state).dead) {
        for (const body of world.corpses.filter((c) => BODIES.has(c.kind) && c.time <= THREATS.corpse - CART_AFTER)) {
            if (!addBody(state)) break;
            world.corpses.splice(world.corpses.indexOf(body), 1);
            world.events.push({ type: 'bodyCarted', x: body.x, y: body.y });
        }
    }

    const made = processPlanta(state, dt, plantaQueue(state) - world.toPlanta.length);
    if (made) world.events.push({ type: 'plantaMade', count: made });
    const sold = stepDown(state, dt);
    if (sold.count) world.events.push({ type: 'plantaAlmohada', ...sold });
}

/** Hens standing in the corral (the ones still walking there not counted). */
export const corralHens = (world) => Math.max(0, plantaQueue(world.state) - world.toPlanta.length);
