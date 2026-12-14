/*
 * The Egg Finca — David's goals: one at a time, in GOALS order. A goal is
 * announced when it comes up and pays its reward when it's met; one that's
 * already met when it comes up (an older save, or done early) is skipped
 * without a reward, so a farm is never showered with pesos at once.
 */

import { GOALS } from './data.js';
import { hasArea, hasRollout } from './state.js';

/** Is goal `g` met on this farm? */
export function goalMet(state, g) {
    switch (g.kind) {
        case 'hens': return state.hens >= g.n;
        case 'sold': return state.stats.sold >= g.n;
        case 'coop': return state.coops.some((c) => c.level >= g.n);
        case 'worker': return state.workers.includes(g.id);
        case 'channel': return !!state.channels[g.id];
        case 'area': return hasArea(state, g.id);
        case 'addon': return g.id === 'rollout' ? state.coops.some(hasRollout) : state.coops.some((c) => c.addons.includes(g.id));
        case 'defence': return state.defences.length > 0;
        case 'belt': return state.belt;
        case 'basket': return state.basket >= g.n;
        default: return false;
    }
}

export const currentGoal = (state) => GOALS[state.goal] || null;

/** [have, need] for goals that count something, else null. */
export function goalProgress(state, g) {
    if (g.kind === 'hens') return [state.hens, g.n];
    if (g.kind === 'sold') return [state.stats.sold, g.n];
    return null;
}

/** Skip goals that are already met, without a reward. */
function skipMet(state) {
    while (GOALS[state.goal] && goalMet(state, GOALS[state.goal])) state.goal += 1;
}

/**
 * Check the current goal. Returns what happened, for David to say:
 * { done, next } when a goal was met (its reward paid; `next` may be null
 * when none are left), { next } when a goal comes up, or null.
 */
export function stepGoals(state) {
    if (!state.goalOpen) {
        skipMet(state);
        const next = currentGoal(state);
        if (!next) return null;
        state.goalOpen = true;
        return { next };
    }
    const goal = currentGoal(state);
    if (!goal || !goalMet(state, goal)) return null;
    state.pesos += goal.reward;
    state.goal += 1;
    skipMet(state);
    const next = currentGoal(state);
    state.goalOpen = !!next;
    return { done: goal, next };
}
