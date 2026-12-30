/*
 * David's Chicken Farm — the darkness shows (no DOM): how far gone a farm is,
 * from 0 (a bright new finca) to DARKNESS.max (Los Muchachos). One step per
 * act, and the dead on the farm can push it a step ahead of the story. A sold
 * finca starts again at 0. David's face, the colour of the scene and the radio
 * follow it (ui.js, main.js, audio.js).
 */

import { DARKNESS } from './data.js';
import { sins } from './bendiciones.js';

/** The acts the farm has reached: la planta, la gallera, la oficina's notice, Los Muchachos. */
function act(state) {
    if (state.muchachos && state.muchachos.phase !== 'coming') return 4; // they've driven up, not just heard of the Coliseo
    if (state.stats.cartas > 0 || state.stats.sicarios > 0 || (state.gallera?.level ?? -1) >= 2) return 3;
    if (state.gallera) return 2;
    if (state.planta) return 1;
    return 0;
}

/** How dark the farm is: its act, or one step further if enough people have died on it. */
export function darkness(state) {
    const story = act(state);
    const dead = sins(state);
    const blood = DARKNESS.sins.filter((n) => dead >= n).length;
    return Math.min(DARKNESS.max, Math.max(story, Math.min(story + 1, blood)));
}
