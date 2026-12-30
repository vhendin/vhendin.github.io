/*
 * David's Chicken Farm — Los Muchachos: the protection that becomes the
 * extortion, and the way to the end of a farm (data.js MUCHACHOS). No DOM.
 *
 * state.muchachos = { phase, timer, cut, since } once the Coliseo is built:
 *   phase – 'coming' (`timer` game seconds until they drive up), 'offer'
 *           (their jefe at the gate waits for an answer: a reload asks
 *           again), 'on' (accepted: they guard the farm and take their cut)
 *           or 'refused' (back with the offer in `timer` game seconds);
 *   cut   – the share of the farm's earnings they take at the next
 *           collection (0 until accepted);
 *   since – stats.earned at the last collection (or when accepted);
 *   asked – their jefe has made the offer before (main.js: "¿lo pensó?").
 *
 * While they're on: rollStopper and stopperById (state.js) hand every fox and
 * chucha to them, la vacuna doesn't come (vacunaDue), los sicarios turn back
 * (sicariosDue) and la planta's thieves and vegans stay away
 * (plantaThreatDue).
 */

import { MUCHACHOS } from './data.js';

const rand = (min, max) => min + Math.random() * (max - min);

/** Los Muchachos guard the farm (and take their cut). */
export const guarded = (state) => state.muchachos?.phase === 'on';

/** Who stops a fox or a chucha while they guard the farm: a fence that always holds (rollStopper). */
export const MUCHACHOS_STOPPER = { id: 'muchachos', fence: true, stop: 1, name: 'Los Muchachos' };

/**
 * Their clock (`dt` game seconds). Returns an event for main.js, or null:
 * { type: 'muchachosOffer' } when the jefe gets to the gate (first time or
 * back after a no), { type: 'muchachosCut', pesos, share, next } at a
 * collection (`share` what they took this time, `next` the next one's).
 */
export function stepMuchachos(state, dt) {
    if (!state.muchachos) {
        if ((state.gallera?.level || 0) < 2) return null;
        state.muchachos = { phase: 'coming', timer: rand(...MUCHACHOS.after), cut: 0, since: 0 };
    }
    const m = state.muchachos;
    if (m.phase === 'offer') return null;
    if ((m.timer -= dt) > 0) return null;
    if (m.phase !== 'on') {
        m.phase = 'offer';
        return { type: 'muchachosOffer' };
    }
    return collect(state, Math.floor(-m.timer / MUCHACHOS.every) + 1);
}

/**
 * Their cut of what the farm earned since the last time (as much as there is
 * in cash), after `times` collection periods (more than one after time away:
 * the share went up each time). Returns the 'muchachosCut' event.
 */
function collect(state, times) {
    const m = state.muchachos;
    const share = m.cut;
    const pesos = Math.min(state.pesos, Math.max(0, Math.round(((state.stats.earned - m.since) * share) / 1_000) * 1_000));
    state.pesos -= pesos;
    state.stats.muchachos = (state.stats.muchachos || 0) + pesos;
    m.since = state.stats.earned;
    m.cut = Math.min(MUCHACHOS.cut.max, m.cut + MUCHACHOS.cut.step * times);
    m.timer += MUCHACHOS.every * times;
    return { type: 'muchachosCut', pesos, share, next: m.cut };
}

/** The answer at the gate: true takes their protection, false sends them off (they'll be back). */
export function answerMuchachos(state, yes) {
    const m = state.muchachos;
    if (m?.phase !== 'offer') return false;
    if (yes) Object.assign(m, { phase: 'on', timer: MUCHACHOS.every, cut: MUCHACHOS.cut.first, since: state.stats.earned });
    else Object.assign(m, { phase: 'refused', timer: rand(...MUCHACHOS.again) });
    return true;
}
