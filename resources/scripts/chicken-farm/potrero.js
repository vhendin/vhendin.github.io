/*
 * David's Chicken Farm — la planta's threats on El Potrero (no DOM). The rules
 * and what's saved (the timers, the seal) are in state.js; this is who comes:
 *
 *   el inspector de sanidad – walks up the road to la planta and inspects it.
 *       Passed, he leaves. Failed, he waits for David's answer (main.js asks):
 *       the fine, a mordida (his jefe may come back for more), or the seal.
 *
 * Runtime only, like la vacuna: a reload brings a visitor back from the road
 * (pendingVisits in world.js).
 */

import { INSPECTOR } from './data.js';
import { inspectorDemand, inspectorFails, payInspector, plantaSealed, plantaThreatDue, sealPlanta, tickPlanta } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);

/** La planta's threats for `dt` game seconds (`real`: real seconds, for the waiting). */
export function stepPotrero(world, dt, real) {
    const { state } = world;
    if (!state.planta) return;
    if (tickPlanta(state, dt).reopened) world.events.push({ type: 'plantaReopened' });
    stepInspector(world, dt, real);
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

/* ---------- a reload ---------- */

/** What a reload must bring back (plain data for the save), or null: the inspector on his way or waiting, his jefe still to come. */
export function pendingPotrero(world) {
    const v = world.inspector;
    const pending = {};
    if (v && v.phase !== 'leaving') pending.inspector = { timer: 0, boss: v.boss };
    else if (world.inspectorLater) pending.inspector = { timer: world.inspectorLater.timer, boss: true };
    return Object.keys(pending).length ? pending : null;
}

/** Puts back what pendingPotrero saved: the inspector sets off from the road again. */
export function restorePotrero(world, pending) {
    const v = pending?.inspector;
    if (!v) return;
    if (v.timer > 0) world.inspectorLater = { timer: v.timer };
    else world.inspector = { x: -12, phase: 'coming', boss: v.boss, flip: false };
}
