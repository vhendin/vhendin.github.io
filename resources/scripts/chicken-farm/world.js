/*
 * The Egg Finca — the living farm: hens walking, sitting and laying, and eggs
 * lying in the yard. Runs on the fixed simulation tick from main.js.
 *
 * Hens are runtime-only (rebuilt from state.hens on load); ground eggs are
 * kept in state.groundEggs so they survive a reload.
 */

import { AREA_W, AREAS, COOP_LEVELS, EGG, HEN, YARD } from './data.js';
import { coopGold, coopRest, coopSlots, housing } from './state.js';

export const WORLD_W = AREAS.length * AREA_W;

const rand = (min, max) => min + Math.random() * (max - min);

/** Right edge of the walkable farm: unlocked areas are always contiguous from the left. */
export const roamWidth = (state) => state.areas.length * AREA_W;

export function createWorld(state) {
    const world = { hens: [], state, events: [] };
    syncHens(world);
    return world;
}

/** Add hen entities until they match state.hens; bought hens (`fromHouse`) walk out of the house door. */
export function syncHens(world, fromHouse = false) {
    const { state } = world;
    while (world.hens.length < state.hens) {
        world.hens.push({
            x: fromHouse ? 40 : rand(70, 180), // the house door is at x≈40
            y: fromHouse ? YARD.top + 2 : rand(YARD.top + 10, YARD.bottom),
            flip: false,
            mode: 'idle', // idle | walk | toNest | sit (on a box nest / homeless) | inside (a coop)
            timer: rand(0.5, 2),
            layTimer: rand(1, HEN.layEvery),
            tx: 0,
            ty: 0,
            anim: Math.random() * 3000, // animation offset so hens don't blink in sync
        });
    }
}

/**
 * Where each hen lays: her coop's door (or the box nest itself), the coop's
 * laying multiplier and golden-egg chance. null = homeless hen.
 */
function homes(state) {
    const slots = coopSlots(state);
    const info = state.coops.map((coop, i) => {
        const level = COOP_LEVELS[coop.level];
        return { x: slots[i].x + level.door, y: slots[i].y, inside: level.inside, rest: coopRest(coop), gold: coopGold(coop) };
    });
    return housing(state).map((i) => (i < 0 ? null : info[i]));
}

function walkTo(hen, x, y, mode = 'walk') {
    hen.mode = mode;
    hen.tx = x;
    hen.ty = y;
}

/**
 * Advance every hen by dt seconds. Pushes 'egg', 'golden', 'hungry',
 * 'yardFull' and 'homeless' events.
 * Every hen eats all the time; only hens with a seat in a coop lay. Hens
 * without one wander until a seat opens (housing() fills seats in hen order).
 */
export function stepWorld(world, dt) {
    const { state } = world;
    const maxX = roamWidth(state) - 8;
    const speed = HEN.walkSpeed * dt;
    let hungry = false;
    let full = false;
    const home = homes(state);

    state.feed = Math.max(0, state.feed - (state.hens * dt) / HEN.eatEvery);
    if (state.feed <= 0) hungry = true;

    world.hens.forEach((hen, i) => {
        const nest = home[i];

        // Laying clock: runs at the coop's speed, and not at all without a seat.
        // With no feed, hens scratch for bugs and lay slowly, so the farm can always recover.
        if (nest && (hen.mode === 'idle' || hen.mode === 'walk')) {
            hen.layTimer -= dt * nest.rest * (state.feed > 0 ? 1 : HEN.forageRate);
            if (hen.layTimer <= 0) {
                if (state.groundEggs.length >= EGG.groundCap) {
                    full = true;
                    hen.layTimer = 1;
                } else {
                    // Two hens can share a box nest: nudge them apart a little.
                    walkTo(hen, nest.x + (nest.inside ? 0 : (i % 2 ? 3 : -3)), nest.y + (nest.inside ? 3 : 1), 'toNest');
                }
            }
        }

        if (hen.mode === 'walk' || hen.mode === 'toNest') {
            const dx = hen.tx - hen.x;
            const dy = hen.ty - hen.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= speed) {
                hen.x = hen.tx;
                hen.y = hen.ty;
                if (hen.mode === 'toNest') {
                    // Re-check: the coop may have been upgraded while she walked.
                    hen.mode = nest?.inside ? 'inside' : 'sit';
                    hen.timer = HEN.sitSeconds;
                } else {
                    hen.mode = 'idle';
                    hen.timer = rand(1, 3);
                }
            } else {
                hen.x += (dx / dist) * speed;
                hen.y += (dy / dist) * speed;
                if (Math.abs(dx) > 0.5) hen.flip = dx < 0;
            }
        } else if (hen.mode === 'sit' || hen.mode === 'inside') {
            hen.timer -= dt;
            if (hen.timer <= 0) {
                layEgg(world, hen, nest);
                hen.layTimer = HEN.layEvery * rand(0.8, 1.2);
                // Step off the nest so the egg is visible.
                walkTo(hen, clamp(hen.x + rand(-24, 24), 12, maxX), clamp(hen.y + rand(6, 18), YARD.top, YARD.bottom));
            }
        } else {
            hen.timer -= dt;
            if (hen.timer <= 0) {
                // Wander a short way, staying inside the unlocked farm. Hens with a
                // seat stay near their coop, so the walk back to lay is short.
                const x = nest ? nest.x + rand(-36, 36) : hen.x + rand(-50, 50);
                const y = nest ? nest.y + rand(2, 26) : hen.y + rand(-20, 20);
                walkTo(hen, clamp(x, 12, maxX), clamp(y, YARD.top, YARD.bottom));
            }
        }
        // If an area is still locked, hens never stray into it.
        hen.x = Math.min(hen.x, maxX);
    });

    if (hungry) world.events.push({ type: 'hungry' });
    if (home.includes(null)) world.events.push({ type: 'homeless' });
    if (full) world.events.push({ type: 'yardFull' });
}

function layEgg(world, hen, nest) {
    const { state } = world;
    const gold = Math.random() < (nest ? nest.gold : EGG.goldChance);
    const egg = {
        x: Math.round(hen.x + (nest ? rand(-8, 8) : 0)),
        y: Math.round(nest ? hen.y + rand(4, 9) : hen.y),
        gold,
        born: performance.now(),
    };
    state.groundEggs.push(egg);
    state.stats.laid += 1;
    world.events.push({ type: gold ? 'golden' : 'egg', egg });
}

/** The egg nearest to a tap (world px) within `radius`, removed from the yard. */
export function pickEgg(world, x, y, radius) {
    const eggs = world.state.groundEggs;
    let best = -1;
    let bestDist = radius;
    eggs.forEach((egg, i) => {
        const d = Math.hypot(egg.x - x, egg.y - 4 - y);
        if (d <= bestDist) {
            best = i;
            bestDist = d;
        }
    });
    return best < 0 ? null : eggs.splice(best, 1)[0];
}

/** The hen under a tap, for a cluck (hens inside a coop can't be poked). */
export function henAt(world, x, y) {
    return world.hens.find((hen) => hen.mode !== 'inside' && Math.abs(hen.x - x) < 8 && y < hen.y && y > hen.y - 15) || null;
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}
