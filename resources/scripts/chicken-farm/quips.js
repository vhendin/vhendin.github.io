/*
 * David's Chicken Farm — what David, a hen or a pet says when tapped, and the
 * title screen's tagline (no DOM). The lines are in TEXT.quips; this picks one
 * that fits the farm: David talks about what's going on (broke, rich, Don
 * Efraín, la planta, the deal with la oficina…) about half the time, and
 * otherwise says one of his everyday lines.
 */

import { TEXT } from './data.js';
import { naked } from './state.js';

const Q = TEXT.quips;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** David's topics that fit `state` right now (keys of TEXT.quips.david). */
function topics(state) {
    const { stats = {} } = state;
    const on = {
        broke: state.pesos < 5_000 && state.hens > 1,
        rich: state.pesos >= 50_000_000,
        hungry: state.feed <= 0,
        flock: state.hens >= 300,
        sobrino: state.workers?.includes('sobrino'),
        robot: state.robotBroken,
        fiado: state.channels?.tienda?.owed?.length > 0,
        escopeta: state.escopeta,
        guard: state.guard,
        shootFirst: state.guard?.mode === 'shoot',
        planta: state.planta,
        planted: stats.beneficiados >= 500,
        naked: naked(state),
        ruanas: state.planta?.desplume && state.planta.ruanas,
        gallera: state.gallera,
        police: stats.police >= 3,
        vacuna: stats.vacuna >= 3,
        shots: stats.shots >= 100,
        deal: state.oficina?.deal,
        lavado: stats.lavado > 0,
        incautado: stats.incautado > 0,
    };
    return Object.keys(on).filter((key) => on[key]);
}

let lastDavid = '';

/** A line for a tap on David: about the farm half the time (when something fits), never the same twice running. */
export function davidQuip(state) {
    const fits = topics(state);
    let line = lastDavid;
    for (let tries = 0; line === lastDavid && tries < 8; tries++) {
        line = fits.length && Math.random() < 0.5 ? pick(Q.david[pick(fits)]) : pick(TEXT.davidTaps);
    }
    lastDavid = line;
    return line;
}

/** A tapped hen's line: `old` and `broiler` describe her; plucked hens shiver, or show off their ruanas. */
export function henQuip(state, { old = false, broiler = false } = {}) {
    if (broiler) return pick(Q.hen.broiler);
    if (naked(state)) return pick(Q.hen.naked);
    if (state.planta?.desplume && Math.random() < 0.5) return pick(Q.hen.ruana);
    if (old && Math.random() < 0.6) return pick(Q.hen.old);
    return pick(TEXT.henTaps);
}

/** A tapped pet's line, by its kind ('dog', 'cat', 'gallo'). */
export const petQuip = (kind) => pick(Q.pet[kind] || TEXT.henTaps);

/** The title screen's tagline: an everyday one, or (as often) one about the saved farm. */
export function tagline(save) {
    const fits = [save?.planta && 'planta', save?.guard && 'guard', save?.oficina?.deal && 'deal'].filter(Boolean);
    return fits.length && Math.random() < 0.5 ? pick(Q.tagline[pick(fits)]) : pick(Q.tagline.any);
}
