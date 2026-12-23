/*
 * David's Chicken Farm — la planta's threats on El Potrero (no DOM). The rules
 * and what's saved (the timers, the seal) are in state.js; this is who comes:
 *
 *   el inspector de sanidad – walks up the road to la planta and inspects it.
 *       Passed, he leaves. Failed, he waits for David's answer (main.js asks):
 *       the fine, a mordida (his jefe may come back for more), or the seal.
 *   los veganos – walk in from the right and protest in front of the corral
 *       (no meat buyer stops meanwhile). A tap feeds them and they leave;
 *       left alone, they open the corral and its hens run off into the monte.
 *
 * Runtime only, like la vacuna: a reload brings a visitor back from the road
 * (pendingVisits in world.js).
 */

import { AREA_W, AREAS, INSPECTOR, PLANTA, ROAD_Y, VEGANOS } from './data.js';
import { FENCE_Y } from './threats.js';
import { freeCorral, inspectorDemand, inspectorFails, payEmpanadas, payInspector, plantaSealed, plantaThreatDue, sealPlanta, tickPlanta } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);
const WORLD_W = AREAS.length * AREA_W;

/** La planta's threats for `dt` game seconds (`real`: real seconds, for the waiting). */
export function stepPotrero(world, dt, real) {
    const { state } = world;
    if (!state.planta) return;
    if (tickPlanta(state, dt).reopened) world.events.push({ type: 'plantaReopened' });
    stepInspector(world, dt, real);
    stepVeganos(world, dt, real);
    stepRunaways(world, dt);
}

/* ---------- el inspector de sanidad ---------- */

/** He sets off up the road (`boss`: his jefe, after a mordida, comes with him). */
export function sendInspector(world, boss = false) {
    world.inspector = { x: -12, phase: 'coming', boss, flip: false };
    world.events.push({ type: 'inspectorComing', boss });
}

function stepInspector(world, dt, real) {
    const { state } = world;
    const later = world.inspectorLater;
    if (later && !world.inspector && (later.timer -= dt) <= 0) {
        world.inspectorLater = null;
        sendInspector(world, true);
    }
    // His visit comes due on its timer; if he's still about, his jefe is on his way, or his seal is on, he skips it.
    if (plantaThreatDue(state, 'inspector', dt) && !world.inspector && !world.inspectorLater && !plantaSealed(state)) sendInspector(world);
    const v = world.inspector;
    if (!v) return;
    const step = INSPECTOR.speed * dt;
    if (v.phase === 'coming') {
        v.x += step;
        if (v.x < INSPECTOR.x) return;
        v.x = INSPECTOR.x;
        if (!inspectorFails(state, v.boss)) {
            v.phase = 'leaving';
            world.events.push({ type: 'inspectorPassed' });
            return;
        }
        v.phase = 'here';
        v.demand = inspectorDemand(state, v.boss);
        v.wait = v.waitFull = INSPECTOR.wait;
        world.events.push({ type: 'inspectorHere', boss: v.boss, level: state.planta.level, ...v.demand });
    } else if (v.phase === 'here') {
        if ((v.wait -= real) > 0) return;
        if (answerInspector(world, 'seal')) world.events.push({ type: 'inspectorIgnored' });
    } else {
        v.flip = true;
        v.x -= step;
        if (v.x <= -12) world.inspector = null;
    }
}

/**
 * David's answer to a failed inspection: 'fine', 'bribe' (his jefe takes
 * none: that's a fine) or 'seal'. Returns { paid } or { sealed: true }, or
 * null if nobody is waiting. A mordida may bring his jefe back later.
 */
export function answerInspector(world, how) {
    const v = world.inspector;
    if (v?.phase !== 'here') return null;
    const { state } = world;
    v.phase = 'leaving';
    if (how === 'seal') {
        sealPlanta(state);
        return { sealed: true };
    }
    if (how !== 'bribe' || v.boss) return { paid: payInspector(state, v.demand.fine) };
    if (Math.random() < INSPECTOR.comeback) world.inspectorLater = { timer: rand(...INSPECTOR.back) };
    return { paid: payInspector(state, v.demand.bribe) };
}

/* ---------- los veganos ---------- */

// The protesters' looks (sprites vegano0…2), in the order they walk.
const LOOKS = [0, 1, 2];

/** They set off along the road from the right, one behind the other. */
export function sendVeganos(world) {
    world.veganos = { x: WORLD_W + 12, phase: 'coming', flip: true, timer: 0, members: LOOKS.slice(0, VEGANOS.count).map((look, i) => ({ look, dx: i * VEGANOS.gap })) };
}

/** Where each of them stands: [{ x, look }]. */
export const veganSpots = (v) => v.members.map((m) => ({ x: v.x + m.dx, look: m.look }));

function stepVeganos(world, dt, real) {
    const { state } = world;
    if (plantaThreatDue(state, 'veganos', dt) && !world.veganos) sendVeganos(world);
    const v = world.veganos;
    if (!v) return;
    const step = VEGANOS.speed * dt;
    if (v.phase === 'coming') {
        v.x -= step;
        if (v.x > VEGANOS.x) return;
        v.x = VEGANOS.x;
        v.phase = 'protest';
        v.flip = false; // facing the corral's gate, their backs to the road
        v.timer = v.timerFull = VEGANOS.protest;
        world.events.push({ type: 'veganHere', pesos: 0 });
    } else if (v.phase === 'protest') {
        if ((v.timer -= real) > 0) return;
        openCorral(world);
        v.phase = 'leaving';
        v.flip = false;
    } else {
        v.x += step * (v.run ? 2.5 : 1);
        if (v.x > WORLD_W + 12) world.veganos = null;
    }
}

/** No meat buyer stops while they protest. */
export const picketing = (world) => world.veganos?.phase === 'protest';

/**
 * They open the corral: the hens in it (and the ones still walking there) run
 * off past la planta and over the back fence into the monte, at most 12 of
 * them drawn. Pushes 'veganFreed'.
 */
function openCorral(world) {
    const count = freeCorral(world.state);
    const [x0, x1] = PLANTA.corral.x;
    const [y0, y1] = PLANTA.corral.y;
    for (let k = 0; k < Math.min(12, count); k++) {
        world.runaways.push({ x: x0 + 4 + ((k * 23) % (x1 - x0 - 8)), y: y0 + 8 + ((k * 7) % (y1 - y0 - 6)), tx: PLANTA.x + 44 + Math.random() * 36, anim: Math.random() * 3000, delay: k * 0.15 });
    }
    world.toPlanta = [];
    world.events.push({ type: 'veganFreed', count });
}

/** The freed hens run for the back fence and are gone over it. */
function stepRunaways(world, dt) {
    world.runaways = world.runaways.filter((hen) => {
        if ((hen.delay -= dt) > 0) return true;
        const dx = hen.tx - hen.x;
        const dy = FENCE_Y - hen.y;
        const dist = Math.hypot(dx, dy);
        const step = VEGANOS.run * dt;
        if (dist <= step) return false;
        hen.x += (dx / dist) * step;
        hen.y += (dy / dist) * step;
        return true;
    });
}

/** A tap on them, while they come or protest: David brings tinto and empanadas, and they leave. Returns the pesos paid, or null if the tap missed them. */
export function feedVeganos(world, x, y, radius) {
    const v = world.veganos;
    if (!v || v.phase === 'leaving' || !veganSpots(v).some((m) => Math.abs(m.x - x) < radius + 6 && y <= ROAD_Y + 4 && y >= ROAD_Y - 24)) return null;
    v.phase = 'leaving';
    v.flip = false;
    const pesos = payEmpanadas(world.state);
    world.events.push({ type: 'veganFed', pesos });
    return pesos;
}

/* ---------- a reload ---------- */

/** What a reload must bring back (plain data for the save), or null: the inspector on his way or waiting, his jefe still to come, the vegans. */
export function pendingPotrero(world) {
    const v = world.inspector;
    const pending = {};
    if (v && v.phase !== 'leaving') pending.inspector = { timer: 0, boss: v.boss };
    else if (world.inspectorLater) pending.inspector = { timer: world.inspectorLater.timer, boss: true };
    if (world.veganos && world.veganos.phase !== 'leaving') pending.veganos = true;
    return Object.keys(pending).length ? pending : null;
}

/** Puts back what pendingPotrero saved: the inspector and the vegans set off along the road again. */
export function restorePotrero(world, pending) {
    if (pending?.veganos) sendVeganos(world);
    const v = pending?.inspector;
    if (!v) return;
    if (v.timer > 0) world.inspectorLater = { timer: v.timer };
    else world.inspector = { x: -12, phase: 'coming', boss: v.boss, flip: false };
}
