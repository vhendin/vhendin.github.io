/*
 * David's Chicken Farm — la gallera on El Monte (no DOM): the gallos finos in
 * their cages, the rival galleros who come up the hill, the bets and the
 * fights. The rules and numbers are in data.js (GALLERA). Everything lives in
 * the save, so a reload keeps a rival waiting and a fight going:
 *
 * state.gallera = {
 *   level,
 *   espuelas: ids of the espuelas bought (the best one counts),
 *   gallos: [{ name, fuerza, wins, rest }], in their cages; `rest`: game
 *     seconds until he can fight again,
 *   rival: { gallero, name, fuerza, stays } waiting at the pit, or null,
 *   timer: game seconds until the next rival comes (while none is here),
 *   fight: { gallo, rival, bet, win, chance, t } in the pit, or null: `gallo`
 *     is his index in `gallos`; the outcome (`win`) is drawn when the bet is
 *     placed and shown when `t` (game seconds) runs out,
 *   named: how many gallos David has named (the next name in GALLERA.names),
 * }
 */

import { GALLERA } from './data.js';
import { addGallo, areaDef, hasArea, spend } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export const galleraDef = (state) => (state.gallera ? GALLERA.levels[state.gallera.level] : null);
export const nextGallera = (state) => GALLERA.levels[state.gallera ? state.gallera.level + 1 : 0] || null;

/** Why la gallera can't be built yet (empty string if it can). */
export const galleraBlock = (state) => (hasArea(state, GALLERA.needsArea) ? '' : `Needs ${areaDef(GALLERA.needsArea).name}`);

/** A gallo from the criadero at the gallera's level, with the next name. */
function newGallo(state, level) {
    const g = state.gallera;
    const name = GALLERA.names[g.named % GALLERA.names.length] + (g.named >= GALLERA.names.length ? ` ${Math.floor(g.named / GALLERA.names.length) + 1}` : '');
    g.named += 1;
    return { name, fuerza: randInt(...GALLERA.levels[level].gallo.fuerza), wins: 0, rest: 0 };
}

/** Build la gallera (with its first gallo), or its next level. */
export function buyGallera(state) {
    const next = nextGallera(state);
    if (!next || galleraBlock(state) || !spend(state, next.cost)) return false;
    if (state.gallera) {
        state.gallera.level += 1;
    } else {
        state.gallera = { level: 0, espuelas: [], gallos: [], rival: null, timer: rand(...GALLERA.first), fight: null, named: 0 };
        state.gallera.gallos.push(newGallo(state, 0));
    }
    return true;
}

export const galloCost = (state) => galleraDef(state)?.gallo.cost ?? 0;

/** Why no gallo can be bought now (empty string if one can). */
export const galloBlock = (state) => (!state.gallera ? 'Needs la gallera' : state.gallera.gallos.length >= galleraDef(state).cages ? 'Cages full' : '');

/** Buy a gallo fino for an empty cage. Returns him, or null. */
export function buyGallo(state) {
    if (galloBlock(state) || !spend(state, galloCost(state))) return null;
    const gallo = newGallo(state, state.gallera.level);
    state.gallera.gallos.push(gallo);
    return gallo;
}

export const espuelaDef = (id) => GALLERA.espuelas.find((e) => e.id === id);
export const hasEspuela = (state, id) => !!state.gallera?.espuelas.includes(id);

/** Why a pair of espuelas can't be bought yet ('' if it can). */
export const espuelaBlock = (state, def) => (def.needs && state.gallera.level < def.needs ? `Needs the ${GALLERA.levels[def.needs].name}` : '');

export function buyEspuela(state, id) {
    const def = espuelaDef(id);
    if (!state.gallera || hasEspuela(state, id) || espuelaBlock(state, def) || !spend(state, def.cost)) return false;
    state.gallera.espuelas.push(id);
    return true;
}

/** What the espuelas do in the pit: the best pair's multiplier on the fuerza (1 without). */
export const espuelaEdge = (state) => Math.max(1, ...(state.gallera?.espuelas || []).map((id) => espuelaDef(id).edge));

/** The gallo who'd fight now: the strongest one rested and not guarding the yard (his index), or -1. */
export function fighter(state) {
    const g = state.gallera;
    if (!g) return -1;
    let best = -1;
    g.gallos.forEach((gallo, i) => {
        if (gallo.rest <= 0 && !gallo.guard && (best < 0 || gallo.fuerza > g.gallos[best].fuerza)) best = i;
    });
    return best;
}

/* ---------- the gallo de patio: a campeón guarding the yard ---------- */

/** The gallo guarding the yard, or null. */
export const guardGallo = (state) => state.gallera?.gallos.find((gallo) => gallo.guard) || null;

/** The campeón who'd go out to guard: the strongest with enough wins, not in the pit (his index), or -1. */
function nextGuard(state) {
    const g = state.gallera;
    let best = -1;
    g.gallos.forEach((gallo, i) => {
        if (gallo.wins >= GALLERA.guard.wins && g.fight?.gallo !== i && (best < 0 || gallo.fuerza > g.gallos[best].fuerza)) best = i;
    });
    return best;
}

/** The campeón who'd go out to guard the yard, or null. */
export const guardCandidate = (state) => state.gallera?.gallos[nextGuard(state)] || null;

/** Can a campeón go out to guard the yard (or come back)? */
export const canGuard = (state) => !!state.gallera && (!!guardGallo(state) || nextGuard(state) >= 0);

/** The gallo de patio: send the strongest campeón out to the yard, or bring the one there back to his cage. Returns him, or null. */
export function toggleGuard(state) {
    if (!state.gallera) return null;
    const on = guardGallo(state);
    if (on) {
        delete on.guard;
        return on;
    }
    const i = nextGuard(state);
    if (i < 0) return null;
    state.gallera.gallos[i].guard = true;
    return state.gallera.gallos[i];
}

/** Game seconds until a gallo is rested (0 if one is, null without gallos). */
export function restedIn(state) {
    const gallos = state.gallera?.gallos || [];
    return gallos.length ? Math.max(0, Math.min(...gallos.map((g) => g.rest))) : null;
}

/** The chance gallo `i` beats the rival waiting at the pit (his espuelas count, the crowd doesn't see them). */
export function winChance(state, i = fighter(state)) {
    const g = state.gallera;
    if (!g?.rival || i < 0) return 0;
    const mine = g.gallos[i].fuerza * espuelaEdge(state);
    return mine / (mine + g.rival.fuerza);
}

/** What a win pays on top of the bet (the house keeps its cut). */
export const winnings = (bet) => Math.round(bet * (1 - GALLERA.cut));

/** Why no bet can be placed now ('' if one can): a fight on, no rival, nobody rested. */
export function betBlock(state) {
    const g = state.gallera;
    if (!g) return 'No gallera';
    if (g.fight) return 'fight';
    if (!g.rival) return 'rival';
    if (fighter(state) < 0) return g.gallos.length ? 'resting' : 'gallos';
    return '';
}

/**
 * Bet `bet` pesos (one of the level's bets) on the strongest rested gallo
 * against the rival: the fight starts, and its outcome is drawn now.
 * Returns the fight, or null.
 */
export function placeBet(state, bet) {
    const g = state.gallera;
    if (betBlock(state) || !galleraDef(state).bets.includes(bet) || !spend(state, bet)) return null;
    const i = fighter(state);
    const chance = winChance(state, i);
    g.fight = { gallo: i, rival: g.rival, bet, win: Math.random() < chance, chance, t: GALLERA.fight };
    g.rival = null;
    state.stats.peleas += 1;
    state.stats.apostado += bet;
    return g.fight;
}

/**
 * The fight is over: a win pays the bet back with the winnings, and the
 * winner grows and rests; the loser dies and goes to la planta if it's
 * built. The next rival comes `every` game seconds later. Returns what
 * happened: { won, name, rival, pesos, planta }.
 */
function endFight(state) {
    const g = state.gallera;
    const { gallo: i, rival, bet, win } = g.fight;
    const gallo = g.gallos[i];
    g.fight = null;
    g.timer = rand(...GALLERA.every);
    if (win) {
        const pesos = winnings(bet);
        state.pesos += bet + pesos;
        state.stats.peleasWon += 1;
        state.stats.galleraNet += pesos;
        gallo.wins += 1;
        gallo.fuerza = Math.min(GALLERA.maxFuerza, gallo.fuerza + GALLERA.grow);
        gallo.rest = GALLERA.rest;
        return { won: true, name: gallo.name, wins: gallo.wins, rival, pesos };
    }
    g.gallos.splice(i, 1);
    state.stats.galleraNet -= bet;
    state.stats.gallosLost += 1;
    return { won: false, name: gallo.name, wins: gallo.wins, rival, pesos: bet, planta: addGallo(state) };
}

/** A rival gallero comes up the hill, his gallo matched to the strongest gallo David could send in (or to the criadero's, without one). */
function rivalComes(state) {
    const g = state.gallera;
    const best = g.gallos.reduce((max, gallo) => (gallo.guard ? max : Math.max(max, gallo.fuerza)), 0) || randInt(...galleraDef(state).gallo.fuerza);
    g.rival = { gallero: pick(GALLERA.galleros), name: pick(GALLERA.rivals), fuerza: Math.max(1, best + randInt(-GALLERA.match, GALLERA.match)), stays: GALLERA.stays };
    return g.rival;
}

/**
 * La gallera's step (`dt` game seconds, live only): the gallos rest, a fight
 * runs out, a rival waits or goes home, and the next one comes. Pushes
 * 'galleraRival', 'galleraRivalLeft' and 'galleraFight' (with endFight's
 * result) to `events`.
 */
export function stepGallera(state, dt, events) {
    const g = state.gallera;
    if (!g) return;
    for (const gallo of g.gallos) gallo.rest = Math.max(0, gallo.rest - dt);
    if (g.fight) {
        g.fight.t -= dt;
        if (g.fight.t <= 0) events.push({ type: 'galleraFight', ...endFight(state) });
        return;
    }
    if (g.rival) {
        g.rival.stays -= dt;
        if (g.rival.stays <= 0) {
            events.push({ type: 'galleraRivalLeft', ...g.rival });
            g.rival = null;
            g.timer = rand(...GALLERA.every);
        }
        return;
    }
    g.timer -= dt;
    if (g.timer <= 0) events.push({ type: 'galleraRival', ...rivalComes(state) });
}

/**
 * Time away (`seconds`): the gallos rest, and a rival waits out his time
 * and goes home. No rival comes while David is away (the timer to the next
 * one stands still), and a fight in the pit plays out when he's back.
 */
export function galleraAway(state, seconds) {
    const g = state.gallera;
    if (!g) return;
    for (const gallo of g.gallos) gallo.rest = Math.max(0, gallo.rest - seconds);
    if (g.rival && (g.rival.stays -= seconds) <= 0) {
        g.rival = null;
        g.timer = rand(...GALLERA.first);
    }
}
