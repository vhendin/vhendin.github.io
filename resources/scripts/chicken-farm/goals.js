/*
 * David's Chicken Farm — David's goals: one at a time, in GOALS order. A goal is
 * announced when it comes up; when it's met, David shows it and the reward is
 * paid when the player collects it (collectGoal). One that's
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
        case 'sancocho': return state.stats.sancocho >= g.n;
        case 'coop': return state.coops.some((c) => c.level >= g.n);
        case 'worker': return state.workers.includes(g.id);
        case 'channel': return !!state.channels[g.id];
        case 'area': return hasArea(state, g.id);
        case 'addon': return g.id === 'rollout' ? state.coops.some(hasRollout) : state.coops.some((c) => c.addons.includes(g.id));
        case 'defence': return state.defences.length > 0 || !!state.escopeta || !!state.guard; // anything from the Defence tab
        case 'belt': return state.belt;
        case 'basket': return state.basket >= g.n;
        case 'incubator': return !!state.incubator;
        case 'planta': return (state.planta?.level ?? -1) >= g.n;
        case 'almohadas': return !!state.planta?.almohadas;
        case 'ruanas': return !!state.planta?.ruanas;
        case 'gallera': return (state.gallera?.level ?? -1) >= g.n;
        case 'peleas': return state.stats.peleasWon >= g.n;
        case 'espuelas': return !!state.gallera?.espuelas.includes(g.id);
        default: return false;
    }
}

export const currentGoal = (state) => GOALS[state.goal] || null;

/** [have, need] for goals that count something, else null. */
export function goalProgress(state, g) {
    if (g.kind === 'hens') return [state.hens, g.n];
    if (g.kind === 'sold') return [state.stats.sold, g.n];
    if (g.kind === 'sancocho') return [state.stats.sancocho, g.n];
    if (g.kind === 'peleas' && g.n > 1) return [state.stats.peleasWon, g.n];
    return null;
}

/** The first goal from index `i` on that isn't met yet (met ones are skipped, without a reward). */
function firstOpen(state, i) {
    while (GOALS[i] && goalMet(state, GOALS[i])) i += 1;
    return i;
}

/** For tuning: the minute of play (stats.played) goal `i` was met or skipped, by its text, the first time. */
function noteGoal(state, i) {
    const at = state.stats.goalsAt;
    if (GOALS[i] && at[GOALS[i].text] === undefined) at[GOALS[i].text] = Math.round(state.stats.played / 6) / 10;
}

const skipMet = (state) => {
    const from = state.goal;
    state.goal = firstOpen(state, from);
    for (let i = from; i < state.goal; i++) noteGoal(state, i);
};

/**
 * Check the current goal. Returns what happened, for David to show:
 * { done, next } when a goal is met (nothing paid yet: collectGoal pays it;
 * `next` is the goal after it, or null when none are left), { next } when
 * a goal comes up, or null. A met goal is returned again until it's collected.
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
    return { done: goal, next: GOALS[firstOpen(state, state.goal + 1)] || null };
}

/** Pay the met current goal's reward and move on to the next open goal. Returns the next goal, or null. */
export function collectGoal(state) {
    const goal = currentGoal(state);
    if (!goal || !goalMet(state, goal)) return null;
    state.pesos += goal.reward;
    noteGoal(state, state.goal);
    state.goal += 1;
    skipMet(state);
    const next = currentGoal(state);
    state.goalOpen = !!next;
    return next;
}
