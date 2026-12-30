/*
 * David's Chicken Farm — David's tips. Instead of explaining everything up front,
 * each tip shows once per farm, at the moment it becomes useful. Tips wait
 * their turn (one at a time, with a pause in between) and point at the thing
 * they talk about with a short highlight.
 */

import { BELT, CHANNELS, FEED_ORDER, INCUBATOR, PERKS, TEXT } from './data.js';
import { addonCost, addonDef, channelDef, freeSpins, hasArea, hasRollout, henCost, nearDeath, nextArea, oldHens, ruletaOpen, totalCapacity, upgradeBlock, upgradeCost, workerCost, workerDef } from './state.js';

const GAP = 8; // seconds of quiet between two tips
const SPEED_AFTER = 180; // seconds of play before the speed button is suggested

/**
 * In priority order. `when` decides if the tip is useful right now, `text`
 * is what David says and `target` names what gets highlighted (see ui.targets).
 * `card` tips explain how the farm works, not what to buy next: they come on
 * David's card over the paused farm (main.js explainFirst, titled in
 * TEXT.explainTitle), and the highlight follows when it's closed.
 */
const RULES = [
    { id: 'firstHen', when: (s) => s.hens === 1 && s.pesos >= henCost(s), target: 'hen' },
    { id: 'sell', when: (s) => s.buyer.phase === 'here' && s.eggs > 0, text: (s) => TEXT.tips.sell(s.buyer.name), target: 'sell' },
    { id: 'tapEgg', when: (s) => s.groundEggs.length > 0 && s.stats.collected === 0 },
    { id: 'homeless', when: (s) => s.hens > totalCapacity(s), target: 'coop', mood: 'worried', card: true },
    { id: 'oldHens', when: (s) => oldHens(s) > 0 && s.hens > 1, target: 'oldHens', card: true },
    { id: 'oldAge', when: (s) => nearDeath(s) && oldHens(s) > 0, target: 'oldHens', mood: 'worried', card: true },
    { id: 'incubator', when: (s) => oldHens(s) > 0 && !s.incubator && s.pesos >= INCUBATOR.levels[0].cost, target: 'incubator' },
    { id: 'basketRot', when: (s) => s.stats.rotted > 0, target: 'basket', mood: 'worried', card: true },
    { id: 'feedLow', when: (s) => s.feed > 0 && s.feed < 15, target: 'feed', mood: 'worried' },
    { id: 'upgrade', when: (s) => s.coops.some((c, i) => !upgradeBlock(s, i) && s.pesos >= upgradeCost(s, i)), target: 'coops' },
    { id: 'sobrino', when: (s) => !s.workers.includes('sobrino') && s.pesos >= workerDef('sobrino').cost, target: 'sobrino' },
    {
        // The sobrino's perks are in his panel now, not in the shop: say where, once one is affordable.
        id: 'perks',
        when: (s) => s.workers.includes('sobrino') && PERKS.some((p) => p.worker === 'sobrino' && !s.perks.includes(p.id) && s.pesos >= p.cost),
        target: 'sobrino',
    },
    {
        id: 'primo',
        when: (s) => s.workers.includes('sobrino') && !s.workers.includes('primo') && s.groundEggs.length >= 20 && s.pesos >= workerCost(s, 'primo'),
        target: 'primo',
    },
    { id: 'tienda', when: (s) => !s.channels.tienda && s.pesos >= channelDef('tienda').cost, target: 'tienda' },
    { id: 'feedOrder', when: (s) => !s.feedOrder && s.hens >= 12 && s.pesos >= FEED_ORDER.cost, target: 'feedOrder' },
    {
        id: 'rollout',
        when: (s) => s.coops.some((c) => c.level >= 2 && !hasRollout(c) && s.pesos >= addonCost(c, addonDef('rollout'))),
        target: 'coops',
    },
    { id: 'belt', when: (s) => !s.belt && hasArea(s, BELT.needsArea) && s.coops.some(hasRollout) && s.pesos >= BELT.cost / 2, target: 'belt' },
    { id: 'plantaAuto', when: (s) => s.planta && !s.planta.auto && oldHens(s) > 0, target: 'planta' },
    { id: 'plantaSell', when: (s) => s.planta && s.planta.stock >= 10 && !CHANNELS.some((c) => c.meat && s.channels[c.id]), target: 'carniceria' },
    { id: 'area', when: (s) => nextArea(s) && s.pesos >= nextArea(s).cost / 2, text: (s) => TEXT.tips.area(nextArea(s).name) },
    { id: 'ruleta', when: (s) => ruletaOpen(s) && freeSpins(s) > 0, target: 'ruleta', card: true },
    { id: 'speed', when: (s, played) => played > SPEED_AFTER && s.speed === 1, target: 'speed' },
];

/**
 * Returns `step(dt)`, to call every frame with real seconds. It shows at most
 * one tip, and only once the welcome is over (`ready()`). `explain(id, text,
 * mood, then)` puts a card tip on David's card (and saves its id).
 */
export function createTips(state, ui, ready, explain) {
    let quiet = 0; // the first tip may come right away
    let played = 0;
    let showing = null; // { rule, text } of the tip on screen
    return function step(dt) {
        if (!ready()) return;
        played += dt;
        quiet -= dt;
        // Done what the tip said (bought the hen, sold the eggs…)? Then it can go.
        if (showing && !showing.rule.when(state, played)) {
            ui.unsay(showing.text);
            showing = null;
        }
        if (quiet > 0) return;
        const rule = RULES.find((r) => !state.tips.includes(r.id) && r.when(state, played));
        if (!rule) return;
        quiet = GAP;
        const text = rule.text ? rule.text(state) : TEXT.tips[rule.id];
        if (rule.card) {
            explain(rule.id, text, rule.mood || 'happy', () => rule.target && ui.highlight(rule.target));
            return;
        }
        state.tips.push(rule.id);
        showing = { rule, text };
        ui.say(showing.text, rule.mood || 'happy', 8000);
        if (rule.target) ui.highlight(rule.target);
    };
}
