/*
 * David's Chicken Farm — disease on the live farm: gripe aviar or Newcastle,
 * with the gallinazo as its omen. One outbreak at a time, in world.disease:
 *
 *   omen     – a gallinazo (black vulture) circles over a coop for
 *              DISEASE.omen real seconds. Tapped, David limes the coops (cal):
 *              mostly that stops it and the bird flies off (`leaving`);
 *   leaving  – the gallinazo flies off over the hills and is gone;
 *   outbreak – a few hens get sick. Every DISEASE.spread game seconds each
 *              sick hen may give it to the nearest healthy hen near her; the
 *              sick die after DISEASE.sickFor game seconds. A tap culls one.
 *              It ends when nobody is sick any more.
 *
 * Sick hens carry `sick` (game seconds left to live) on their entity, and
 * vaccinated ones `immune` (handed out when the outbreak starts, as many as
 * the vet vaccinated). The vet's rounds run here too. DOM-free.
 */

import { DISEASE, YARD } from './data.js';
import { calCost, diseaseDue, loseSickHen, payCal, vaccinatedHens, vetRound } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);
const ORBIT = { rx: 36, ry: 9, y: 34, speed: 1.1 }; // the gallinazo's circle: radii (px), centre height, radians per real second
const FLY_OFF = 60; // px per real second, leaving

/** Advance the outbreak, its gallinazo and the vet. `dt` is game seconds; `real` is real seconds (the omen waits in real time, like a threat's warning). */
export function stepDisease(world, dt, real) {
    const { state } = world;
    const vet = vetRound(state, dt);
    if (vet) world.events.push({ type: 'vetRound', ...vet });
    const d = world.disease;
    if (!d) {
        if (diseaseDue(state, dt) && world.hens.length) omen(world);
        return;
    }
    if (d.phase === 'omen') {
        circle(d, real);
        if ((d.time -= real) <= 0) outbreak(world);
    } else if (d.phase === 'leaving') {
        d.x += FLY_OFF * real;
        d.y -= FLY_OFF * 0.5 * real;
        d.flip = false;
        if (d.y < -60) world.disease = null;
    } else {
        stepOutbreak(world, d, dt);
    }
}

/** The gallinazo turns up, circling over one of the hens. */
export function omen(world) {
    const hen = world.hens[Math.floor(Math.random() * world.hens.length)];
    const cx = Math.round(hen?.x ?? 120);
    world.disease = { phase: 'omen', time: DISEASE.omen, cx, angle: Math.random() * Math.PI * 2, x: cx, y: ORBIT.y, flip: false };
    circle(world.disease, 0);
    world.events.push({ type: 'diseaseOmen', x: cx, cal: calCost(world.state) });
}

function circle(d, real) {
    d.angle += ORBIT.speed * real;
    d.x = d.cx + Math.cos(d.angle) * ORBIT.rx;
    d.y = ORBIT.y + Math.sin(d.angle) * ORBIT.ry;
    d.flip = Math.sin(d.angle) < 0; // flying left along the near half of the circle
}

/** The gallinazo under a tap (world px), while it circles. */
export function vultureAt(world, x, y, radius) {
    const d = world.disease;
    return d?.phase === 'omen' && Math.abs(d.x - x) < radius + 10 && Math.abs(d.y - y) < radius + 6;
}

/**
 * Lime the coops while the gallinazo circles. Returns null if it isn't
 * there, { broke: true } if the cash doesn't cover the cal, else
 * { stopped }: whether the outbreak is off (the bird flies away).
 */
export function limeCoops(world) {
    const d = world.disease;
    if (d?.phase !== 'omen' || d.limed) return null;
    if (!payCal(world.state)) return { broke: true };
    d.limed = true;
    const stopped = Math.random() < DISEASE.calStops;
    if (stopped) d.phase = 'leaving';
    return { stopped };
}

/**
 * The omen's time is up: the vet's hens are handed their immunity, and a few
 * of the rest get sick (none left: the outbreak fizzles). One outbreak makes
 * at most DISEASE.share of the flock sick, and leaves at least one hen.
 */
export function outbreak(world, sick = 0) {
    const { state } = world;
    const hens = world.hens;
    for (const hen of hens) hen.immune = false;
    const shuffled = [...hens].sort(() => Math.random() - 0.5);
    shuffled.slice(0, vaccinatedHens(state)).forEach((hen) => { hen.immune = true; });
    const open = shuffled.filter((hen) => !hen.immune);
    const zero = Math.min(open.length, sick || DISEASE.zero + Math.floor(state.hens / DISEASE.zeroPer));
    const cases = Math.min(state.hens - 1, Math.max(zero, Math.min(DISEASE.max, Math.round(state.hens * DISEASE.share))));
    if (!zero || cases <= 0) {
        world.disease = { ...(world.disease || { x: 120, y: ORBIT.y }), phase: 'leaving' };
        world.events.push({ type: 'diseaseFizzled' });
        return;
    }
    world.disease = { phase: 'outbreak', cases: cases - zero, timer: DISEASE.spread, dead: 0, culled: 0 };
    for (const hen of open.slice(0, zero)) hen.sick = rand(...DISEASE.sickFor);
    world.events.push({ type: 'diseaseStart', count: zero, restored: !!sick });
}

function stepOutbreak(world, d, dt) {
    const { state } = world;
    // From the back, so a death doesn't shift the hens still to come.
    for (let i = world.hens.length - 1; i >= 0; i--) {
        const hen = world.hens[i];
        if (!hen.sick || (hen.sick -= dt) > 0) continue;
        if (state.hens <= 1) {
            hen.sick = 0; // the last hen pulls through
            continue;
        }
        world.hens.splice(i, 1);
        loseSickHen(state, i, hen.x);
        d.dead += 1;
        world.events.push({ type: 'henDiedSick', x: hen.x, y: hen.y });
    }
    if ((d.timer -= dt) <= 0) {
        d.timer = DISEASE.spread;
        for (const hen of world.hens.filter((h) => h.sick)) {
            if (d.cases <= 0 || Math.random() >= DISEASE.catch) continue;
            const next = nearestHealthy(world, hen);
            if (!next) continue;
            next.sick = rand(...DISEASE.sickFor);
            d.cases -= 1;
            world.events.push({ type: 'henSick', x: next.x, y: next.y });
        }
    }
    if (!world.hens.some((h) => h.sick)) {
        world.disease = null;
        world.events.push({ type: 'diseaseOver', dead: d.dead, culled: d.culled });
    }
}

function nearestHealthy(world, from) {
    let best = null;
    let bestDist = DISEASE.reach;
    for (const hen of world.hens) {
        if (hen.sick || hen.immune) continue;
        const dist = Math.hypot(hen.x - from.x, hen.y - from.y);
        if (dist <= bestDist) {
            best = hen;
            bestDist = dist;
        }
    }
    return best;
}

/** The vacunación was just bought: every hen that isn't sick already is immune. */
export function vaccinateAll(world) {
    for (const hen of world.hens) if (!hen.sick) hen.immune = true;
}

/** The sick hen under a tap (hens inside a coop can't be reached), or null. */
export function sickHenAt(world, x, y, radius) {
    return world.hens.find((hen) => hen.sick && hen.mode !== 'inside' && Math.abs(hen.x - x) < radius + 6 && y < hen.y + 2 && y > hen.y - 16) || null;
}

/** David culls a sick hen before she spreads it: a cross by the fence, and no body. Returns true if she was. */
export function cullHen(world, hen) {
    const i = world.hens.indexOf(hen);
    if (i < 0 || !hen.sick || world.state.hens <= 1) return false;
    world.hens.splice(i, 1);
    loseSickHen(world.state, i, hen.x, true);
    if (world.disease?.phase === 'outbreak') world.disease.culled += 1;
    world.events.push({ type: 'henCulled', x: hen.x, y: hen.y });
    return true;
}

/** What a reload must bring back (see pendingVisits in world.js): the omen, or how many hens are sick. */
export function pendingDisease(world) {
    const d = world.disease;
    if (d?.phase === 'omen') return { omen: true };
    if (d?.phase === 'outbreak') return { sick: world.hens.filter((h) => h.sick).length };
    return null;
}

/** Puts back what `pendingDisease` saved: the gallinazo circles again, or as many hens are sick again. */
export function restoreDisease(world, saved) {
    if (!saved || !world.hens.length) return;
    if (saved.omen) omen(world);
    else if (saved.sick) outbreak(world, saved.sick);
}

/** The ground under the gallinazo's circle, for the shadow (world px). */
export const SHADOW_Y = YARD.top + 30;
