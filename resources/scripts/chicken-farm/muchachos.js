/*
 * David's Chicken Farm — Los Muchachos: the protection that becomes the
 * extortion, and the way to the end of a farm (data.js MUCHACHOS). No DOM.
 *
 * state.muchachos = { phase, timer, cut, since } once the Coliseo is built:
 *   phase – 'coming' (`timer` game seconds until they drive up), 'offer'
 *           (their jefe at the gate waits for an answer: a reload asks
 *           again), 'on' (accepted: they guard the farm and take their cut),
 *           'refused' (la toma in `timer` game seconds) or 'toma' (the raid
 *           is on, the farm standing still: a reload plays it again);
 *   cut   – the share of the farm's earnings they take at the next
 *           collection (0 until accepted);
 *   since – stats.earned at the last collection (or when accepted);
 *   asked – their jefe has made the offer before;
 *   tomas – raids so far;
 *   toma  – the raid on now: { shot, burnt }, what it has done already (null:
 *           not yet), so a reload in the middle doesn't do it twice;
 *   letter – el patrón's last letter: 'due' (it comes at the next step),
 *           'waiting' (an answer is owed: a reload asks again) or null;
 *   sale   – David's answer to el patrón: 'sell' (the confession is next: a
 *           reload goes straight to it) or 'ruleta' (la ruleta rusa, through
 *           oficina.ruleta; if he lives, the finca is sold all the same).
 *
 * Their cut reaching its top, or the raids reaching MUCHACHOS.patron.tomas,
 * bring the letter; everything else waits while it does.
 *
 * While they're on: rollStopper and stopperById (state.js) hand every fox and
 * chucha to them, la vacuna doesn't come (vacunaDue), los sicarios turn back
 * (sicariosDue) and la planta's thieves and vegans stay away
 * (plantaThreatDue).
 */

import { COOP_LEVELS, MUCHACHOS } from './data.js';
import { loseHen, rebuyCost } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);

/** Los Muchachos guard the farm (and take their cut). */
export const guarded = (state) => state.muchachos?.phase === 'on';

/** Who stops a fox or a chucha while they guard the farm: a fence that always holds (rollStopper). */
export const MUCHACHOS_STOPPER = { id: 'muchachos', fence: true, stop: 1, name: 'Los Muchachos' };

/**
 * Their clock (`dt` game seconds). Returns an event for main.js, or null:
 * { type: 'muchachosOffer' } when the jefe gets to the gate the first time,
 * { type: 'muchachosToma' } when the raid comes after a no,
 * { type: 'muchachosLetter', why: 'paid' | 'war' } when el patrón writes,
 * { type: 'muchachosCut', pesos, share, next } at a collection (`share` what
 * they took this time, `next` the next one's).
 */
export function stepMuchachos(state, dt) {
    if (!state.muchachos) {
        if ((state.gallera?.level || 0) < 2) return null;
        state.muchachos = { phase: 'coming', timer: rand(...MUCHACHOS.after), cut: 0, since: 0 };
    }
    const m = state.muchachos;
    if (m.letter === 'due') {
        m.letter = 'waiting';
        return { type: 'muchachosLetter', why: m.phase === 'on' ? 'paid' : 'war' };
    }
    if (m.letter || m.sale || m.phase === 'offer' || m.phase === 'toma') return null;
    if ((m.timer -= dt) > 0) return null;
    if (m.phase === 'refused') {
        Object.assign(m, { phase: 'toma', toma: { shot: null, burnt: null } });
        return { type: 'muchachosToma' };
    }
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
    if (share >= MUCHACHOS.cut.max) m.letter = 'due'; // el patrón hears who David pays now
    return { type: 'muchachosCut', pesos, share, next: m.cut };
}

/** The answer at the gate: true takes their protection, false sends them off (la toma follows, sooner after every raid). */
export function answerMuchachos(state, yes) {
    const m = state.muchachos;
    if (m?.phase !== 'offer') return false;
    if (yes) Object.assign(m, { phase: 'on', timer: MUCHACHOS.every, cut: MUCHACHOS.cut.first, since: state.stats.earned });
    else Object.assign(m, { phase: 'refused', timer: rand(...MUCHACHOS.toma.after) * MUCHACHOS.toma.sooner ** (m.tomas || 0) });
    return true;
}

/* ---------- la toma ---------- */

/** The share of the flock this raid shoots: more with every raid. */
export function tomaShare(state) {
    const { first, step, max } = MUCHACHOS.toma.hens;
    return Math.min(max, first + step * (state.muchachos?.tomas || 0));
}

/**
 * La toma's rounds: they shoot their share of the flock (never the last
 * hen), each leaving a body in the yard; the first few get a cross. Returns
 * where they fell ([{ x, y }]), once per raid (empty after a reload).
 */
export function tomaShoot(world) {
    const { state } = world;
    const t = state.muchachos?.toma;
    if (!t || t.shot !== null) return [];
    const n = Math.min(state.hens - 1, Math.max(1, Math.round(state.hens * tomaShare(state))));
    const spots = [];
    for (let k = 0; k < n; k++) {
        const i = Math.floor(Math.random() * state.hens);
        const hen = world.hens[i];
        const x = hen?.x ?? 40 + Math.random() * 200;
        const y = hen?.y ?? 120;
        if (hen) {
            world.hens.splice(i, 1);
            world.corpses.push({ x, y, flip: hen.flip, time: 60 });
        }
        loseHen(state, i, x, k < 5);
        spots.push({ x, y });
    }
    t.shot = n;
    return spots;
}

/** La toma's fire: the best coop (a Gallinerito or better) goes a level down. Returns its index (the same one again after a reload, burnt only once), or -1 (none). */
export function tomaBurn(state) {
    const t = state.muchachos?.toma;
    if (!t) return -1;
    if (t.burnt !== null) return t.burnt ? t.burnt.i : -1;
    let best = -1;
    state.coops.forEach((c, i) => { if (c.level > 0 && (best < 0 || c.level > state.coops[best].level)) best = i; });
    t.burnt = best >= 0 ? { i: best, from: state.coops[best].level } : false;
    if (best >= 0) state.coops[best].level -= 1;
    return best;
}

/**
 * La toma is over: the offer again at the gate. Returns what it did,
 * { hens, coop: { from, to } (level names) or null, pesos (what buying
 * the hens and the coop's level back costs), tomas }, or null if no raid
 * was on.
 */
export function endToma(state) {
    const m = state.muchachos;
    const t = m?.toma;
    if (!t) return null;
    m.tomas = (m.tomas || 0) + 1;
    state.stats.tomas = (state.stats.tomas || 0) + 1;
    Object.assign(m, { phase: 'offer', toma: null });
    // Enough shooting on his road: el patrón writes instead of the jefe asking again.
    if (m.tomas >= MUCHACHOS.patron.tomas) Object.assign(m, { phase: 'refused', letter: 'due' });
    const b = t.burnt || null;
    const pesos = rebuyCost(state, t.shot || 0) + (b ? COOP_LEVELS[b.from].cost : 0);
    return { hens: t.shot || 0, coop: b ? { from: COOP_LEVELS[b.from].name, to: COOP_LEVELS[b.from - 1].name } : null, pesos, tomas: m.tomas };
}

/* ---------- el patrón's last letter ---------- */

/**
 * The answer to el patrón: true sells him the finca (bendiciones.js does the
 * rest), false takes David to la ruleta rusa (oficina.ruleta), after which
 * the finca is his all the same. Returns false if no letter was waiting.
 */
export function answerPatron(state, sell) {
    const m = state.muchachos;
    if (m?.letter !== 'waiting') return false;
    m.letter = null;
    m.sale = sell ? 'sell' : 'ruleta';
    if (sell) return true;
    state.oficina = { dead: 0, level: 0, letter: null, deal: false, ...state.oficina, ruleta: true };
    return true;
}

/** The finca is el patrón's: David said yes, or lived through la ruleta rusa after a no. The confession and the new farm are next (main.js). */
export const soldOff = (state) => state.muchachos?.sale === 'sell' || (state.muchachos?.sale === 'ruleta' && !state.oficina?.ruleta);
