/*
 * David's Chicken Farm — la oficina (no DOM): whoever employs the vacuna men.
 * The numbers are in data.js (OFICINA), the camioneta in CHANNELS ('lavado').
 *
 * state.oficina = { dead, level, letter, deal, ruleta } once la gallera is
 * built (before that, the vacuna men die for free):
 *   dead   – vacuna men (and messengers) dead since the last letter;
 *   level  – the next letter: 0 polite, 1 the sufragio, 2 the invitation;
 *   letter – a delivered letter waiting for David's answer: { level, n, demand };
 *   deal   – David is in business with el patrón (no more vacuna, the camioneta);
 *   ruleta – David refused el patrón: la ruleta rusa waits (a reload brings it back).
 *
 * world.mensajero = { x, phase, flip } while the kid on the bicycle is on
 * the road: 'coming' to the gate, 'leaving' once the letter is dropped.
 */

import { CHANNELS, OFICINA } from './data.js';
import { loseChannel } from './state.js';

const pick = (weights) => {
    const entries = Object.entries(weights);
    let r = Math.random() * entries.reduce((sum, [, w]) => sum + w, 0);
    for (const [key, w] of entries) if ((r -= w) < 0) return key;
    return entries[0][0];
};
const fresh = () => ({ dead: 0, level: 0, letter: null, deal: false, ruleta: false });

/** La oficina keeps count from la gallera on: before that, nobody important dies. */
export function countDead(state, n = 1) {
    if (!state.gallera) return;
    state.oficina ??= fresh();
    if (!state.oficina.deal) state.oficina.dead += n;
}

/** A letter is owed: enough dead, nothing unanswered, no deal, no ruleta waiting. */
export const letterDue = (state) => {
    const o = state.oficina;
    return !!o && !o.deal && !o.letter && !o.ruleta && o.dead >= OFICINA.every;
};

/** What a letter asks for: its share of the cash, at least its minimum (the invitation asks nothing). */
export function letterDemand(state, level) {
    const def = OFICINA.letters[level];
    return def ? Math.max(def.min, Math.round((state.pesos * def.share) / 1_000) * 1_000) : 0;
}

/**
 * The kid on the bicycle for `dt` game seconds: out when a letter is owed,
 * up the road to the gate, the letter dropped ('oficinaLetter'), and back.
 */
export function stepOficina(world, dt) {
    const { state } = world;
    const m = world.mensajero;
    if (!m) {
        if (!letterDue(state)) return;
        world.mensajero = { x: -12, phase: 'coming', flip: false };
        world.events.push({ type: 'oficinaComing' });
        return;
    }
    const step = OFICINA.speed * dt;
    if (m.phase === 'coming') {
        m.x += step;
        if (m.x < OFICINA.gateX) return;
        m.x = OFICINA.gateX;
        m.phase = 'leaving';
        m.flip = true;
        deliver(world, false);
    } else {
        m.x -= step;
        if (m.x <= -12) world.mensajero = null;
    }
}

/** The letter arrives (`bloody`: from a shot messenger's backpack). Pushes 'oficinaLetter'. */
function deliver(world, bloody) {
    const { state } = world;
    const o = state.oficina;
    if (!o || o.letter || o.deal || o.ruleta) return;
    o.letter = { level: o.level, n: o.dead, demand: letterDemand(state, o.level) };
    o.dead = 0;
    state.stats.cartas += 1;
    world.events.push({ type: 'oficinaLetter', ...o.letter, bloody });
}

/** La escopeta (or a stray) got the kid: he counts as one more dead, and if he was still on his way (`letter`) the letter comes out of his backpack. */
export function messengerShot(world, letter) {
    world.mensajero = null;
    if (letter) deliver(world, true);
    countDead(world.state);
}

/**
 * David's answer to the waiting letter: 'pay' or 'ignore' (the first two),
 * 'accept' or 'refuse' (the invitation). Returns { paid } / { broke } /
 * { ignored, level } / { deal } / { ruleta }, or null with no letter.
 */
export function answerLetter(state, choice) {
    const o = state.oficina;
    const letter = o?.letter;
    if (!letter) return null;
    if (choice === 'pay') {
        if (state.pesos < letter.demand) return { broke: true };
        state.pesos -= letter.demand;
        o.letter = null;
        o.level = 0;
        return { paid: letter.demand };
    }
    o.letter = null;
    if (choice === 'ignore') {
        o.level = Math.min(2, o.level + 1);
        return { ignored: true, level: o.level };
    }
    if (choice === 'accept') {
        o.deal = true;
        o.level = 0;
        const def = CHANNELS.find((c) => c.oficina);
        state.channels[def.id] = { on: true, timer: def.every };
        return { deal: true };
    }
    o.ruleta = true;
    return { ruleta: true };
}

/** La oficina's camioneta blown up (escopeta.js already took the channel): the deal is off, and el patrón wants a word. */
export function camionetaBlown(state) {
    state.oficina ??= fresh();
    Object.assign(state.oficina, { deal: false, letter: null, ruleta: true });
}

/** One pull of the trigger: true if the chamber had the bullet. */
export const pullTrigger = () => Math.random() < 1 / OFICINA.chambers;

/**
 * David lived: fate has spoken, and everything with la oficina starts over.
 * El patrón keeps something: returns { kind: 'cash', pesos } / { kind:
 * 'channel', id } / { kind: 'nothing' }.
 */
export function survive(state) {
    state.oficina = fresh();
    let kind = pick(OFICINA.stings);
    const owned = CHANNELS.filter((c) => !c.oficina && state.channels[c.id]);
    if (kind === 'channel' && !owned.length) kind = 'cash';
    if (kind === 'cash') {
        const pesos = Math.round((state.pesos * OFICINA.cash) / 1_000) * 1_000;
        state.pesos -= pesos;
        return { kind, pesos };
    }
    if (kind === 'channel') {
        const def = owned[Math.floor(Math.random() * owned.length)];
        loseChannel(state, def.id);
        return { kind, id: def.id };
    }
    return { kind };
}
