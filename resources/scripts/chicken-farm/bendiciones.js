/*
 * David's Chicken Farm — Vender la finca: the prestige. David sells the farm
 * and starts over on a new one, keeping only las Bendiciones de la Abuela
 * (data.js BENDICIONES), which make everything a farm sells pay more.
 *
 * state.bendiciones = { n, fincas, earned }:
 *   n      – blessings David has;
 *   fincas – farms he has sold;
 *   earned – pesos earned on the farms he sold (the curve's lifetime count).
 *
 * La ruleta rusa's bullet wipes the whole save, blessings and all.
 * No DOM here.
 */

import { BENDICIONES } from './data.js';
import { createState } from './state.js';

/** Blessings in all for `earned` lifetime pesos (the square-root curve, before sins). */
const curve = (earned) => Math.floor(Math.sqrt(Math.max(0, earned) / BENDICIONES.per));

/** People dead on this farm, for la abuela's tally: his shots and fireballs, and los sicarios. */
export const sins = (state) => (state.stats.muertos || 0) + (state.stats.sicariosKilled || 0);

/**
 * What selling this farm brings: { earned, sins, total }. `earned` is the
 * curve's blessings for this farm's pesos on top of the farms before,
 * `sins` the ones he begs for on top, `total` both.
 */
export function blessingsFor(state) {
    const b = state.bendiciones;
    const earned = curve(b.earned + state.stats.earned) - curve(b.earned);
    const begged = Math.floor(sins(state) / BENDICIONES.sins);
    return { earned, sins: begged, total: earned + begged };
}

/**
 * The finca is sold: a new farm from scratch, with the blessings it brought
 * added to his. He keeps the tips he's had (a new farm doesn't explain itself
 * twice), how often he's said his everyday lines, and the intro seen;
 * everything else starts over.
 * Returns the new state.
 */
export function sellFinca(state) {
    const gain = blessingsFor(state);
    const b = state.bendiciones;
    const next = createState();
    next.bendiciones = { n: b.n + gain.total, fincas: b.fincas + 1, earned: b.earned + state.stats.earned };
    next.tips = [...state.tips];
    next.said = { ...state.said };
    next.seenIntro = true;
    return next;
}
