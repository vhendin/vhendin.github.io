/*
 * David's Chicken Farm — la ruleta: a prize wheel with one free spin a day (the
 * spins and their price are in state.js). This module picks where the wheel
 * stops and does what the slice says to the farm. No DOM: main.js draws the
 * wheel (ui.js) and the sim spins it too.
 */

import { BOOSTS, RULETA, VACUNA, YARD } from './data.js';
import { giftHens, loseHen, ruletaIncome, useBoost } from './state.js';
import { roamWidth, syncHens } from './world.js';

const TOTAL = RULETA.slices.reduce((sum, s) => sum + s.weight, 0);

/** Where the wheel stops: a slice index, each slice as likely as its weight. */
export function rollSlice() {
    let r = Math.random() * TOTAL;
    for (let i = 0; i < RULETA.slices.length; i++) {
        r -= RULETA.slices[i].weight;
        if (r < 0) return i;
    }
    return RULETA.slices.length - 1;
}

/** Pesos worth `minutes` of income, rounded to 1.000. */
const prize = (state, minutes) => Math.round((ruletaIncome(state) * minutes) / 1_000) * 1_000;

/**
 * Do what slice `i` says. `nearX` is where the player is looking (golden eggs
 * drop around it). Returns what happened, for David to say: { id, … } with
 * `pesos`, `hens`, `boost`, `eggs`, `instead` ('zorro') or `spared`, and
 * `spots` (where hens died) as they apply.
 */
export function applySlice(world, i, nearX = 120) {
    const { state } = world;
    const slice = RULETA.slices[i];
    const rand = (min, max) => min + Math.random() * (max - min);
    switch (slice.id) {
        case 'premio':
        case 'plata': {
            const pesos = prize(state, slice.minutes);
            state.pesos += pesos;
            state.stats.earned += pesos;
            return { id: slice.id, pesos };
        }
        case 'gallinas': {
            const hens = Math.max(slice.min, Math.min(slice.max, Math.round(state.hens * slice.share)));
            giftHens(state, hens);
            syncHens(world, true);
            return { id: slice.id, hens };
        }
        case 'boost': {
            const def = BOOSTS.kinds[Math.floor(Math.random() * BOOSTS.kinds.length)];
            useBoost(state, def.id);
            return { id: slice.id, boost: def.id };
        }
        case 'otra':
            state.ruleta.extra += 1;
            return { id: slice.id };
        case 'oro': {
            const maxX = roamWidth(state) - 12;
            for (let k = 0; k < slice.eggs; k++) {
                const x = Math.round(Math.max(12, Math.min(maxX, nearX + rand(-60, 60))));
                state.groundEggs.push({ x, y: Math.round(rand(YARD.top + 10, YARD.bottom - 2)), gold: true, age: 0, born: performance.now() });
            }
            return { id: slice.id, eggs: slice.eggs };
        }
        case 'dian': {
            const pesos = Math.min(state.pesos, Math.round((state.pesos * slice.share) / 1_000) * 1_000);
            state.pesos -= pesos;
            return { id: slice.id, pesos };
        }
        case 'vacuna':
            // He only comes to a farm with VACUNA.minPesos in the cash, and never to la oficina's partner (vacunaDue); the others get the fox.
            if (!world.vacuna && state.pesos >= VACUNA.minPesos && !state.oficina?.deal) {
                state.vacunaTimer = 0;
                return { id: slice.id };
            }
            state.threatTimer = 0;
            return { id: slice.id, instead: 'zorro' };
        case 'gripe': {
            if (state.hens < slice.minHens) return { id: slice.id, spared: true };
            const spots = [];
            for (let k = Math.floor(state.hens * slice.share); k > 0 && world.hens.length; k--) {
                const at = Math.floor(Math.random() * world.hens.length);
                const [hen] = world.hens.splice(at, 1);
                loseHen(state, at, hen.x, false); // no field of crosses: it's one gripe
                spots.push({ x: hen.x, y: hen.y });
            }
            return { id: slice.id, hens: spots.length, spots };
        }
        default:
            return { id: slice.id };
    }
}
