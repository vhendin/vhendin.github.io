/*
 * The Egg Finca — the living farm: hens walking, sitting and laying, and eggs
 * lying in the yard. Runs on the fixed simulation tick from main.js.
 *
 * Hens are runtime-only (rebuilt from state.hens on load); ground eggs are
 * kept in state.groundEggs so they survive a reload.
 */

import { AREA_W, AREAS, EGG, HEN, YARD } from './data.js';
import { nestSlots } from './state.js';

export const WORLD_W = AREAS.length * AREA_W;

const rand = (min, max) => min + Math.random() * (max - min);

/** Right edge of the walkable farm: unlocked areas are always contiguous from the left. */
export const roamWidth = (state) => state.areas.length * AREA_W;

export function createWorld(state) {
    const world = { hens: [], state, events: [] };
    syncHens(world);
    return world;
}

/** Add hen entities until they match state.hens (new hens walk out of the house). */
export function syncHens(world) {
    const { state } = world;
    while (world.hens.length < state.hens) {
        const fresh = world.hens.length >= 2 && state.stats.laid > 0;
        world.hens.push({
            x: fresh ? 40 : rand(70, 180), // the house door is at x≈40
            y: fresh ? YARD.top + 2 : rand(YARD.top + 10, YARD.bottom),
            flip: false,
            mode: 'idle', // idle | walk | toNest | sit
            timer: rand(0.5, 2),
            layTimer: rand(1, HEN.layEvery),
            tx: 0,
            ty: 0,
            anim: Math.random() * 3000, // animation offset so hens don't blink in sync
        });
    }
}

/** World position of the nest a hen belongs to, or null if there is no room for her. */
function henNest(world, index) {
    const slot = Math.floor(index / HEN.perNest);
    if (slot >= world.state.nests) return null;
    const pos = nestSlots(world.state)[slot];
    return pos && [pos[0] + (index % HEN.perNest ? 3 : -3), pos[1] + 1];
}

function walkTo(hen, x, y, mode = 'walk') {
    hen.mode = mode;
    hen.tx = x;
    hen.ty = y;
}

/** Advance every hen by dt seconds. Pushes 'egg', 'golden', 'hungry', 'yardFull' events. */
export function stepWorld(world, dt) {
    const { state } = world;
    const maxX = roamWidth(state) - 8;
    const speed = HEN.walkSpeed * dt;
    let hungry = false;
    let full = false;

    world.hens.forEach((hen, i) => {
        const nest = henNest(world, i);

        // Laying clock: nested hens run at full speed, the rest at a fraction.
        if (hen.mode !== 'sit' && hen.mode !== 'toNest') {
            hen.layTimer -= dt / (nest ? 1 : HEN.noNestSlowdown);
            if (hen.layTimer <= 0) {
                if (state.feed <= 0) {
                    hungry = true;
                    hen.layTimer = 1;
                } else if (state.groundEggs.length >= EGG.groundCap) {
                    full = true;
                    hen.layTimer = 1;
                } else if (nest) {
                    walkTo(hen, nest[0], nest[1], 'toNest');
                } else {
                    hen.mode = 'sit';
                    hen.timer = HEN.sitSeconds;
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
                    hen.mode = 'sit';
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
        } else if (hen.mode === 'sit') {
            hen.timer -= dt;
            if (hen.timer <= 0) {
                layEgg(world, hen, !!nest);
                hen.layTimer = HEN.layEvery * rand(0.8, 1.2);
                // Step off the nest so the egg is visible.
                walkTo(hen, clamp(hen.x + rand(-24, 24), 12, maxX), clamp(hen.y + rand(6, 18), YARD.top, YARD.bottom));
            }
        } else {
            hen.timer -= dt;
            if (hen.timer <= 0) {
                // Wander a short way, staying inside the unlocked farm.
                walkTo(hen, clamp(hen.x + rand(-50, 50), 12, maxX), clamp(hen.y + rand(-20, 20), YARD.top, YARD.bottom));
            }
        }
        // If an area is still locked, hens never stray into it.
        hen.x = Math.min(hen.x, maxX);
    });

    if (hungry) world.events.push({ type: 'hungry' });
    if (full) world.events.push({ type: 'yardFull' });
}

function layEgg(world, hen, onNest) {
    const { state } = world;
    const gold = Math.random() < EGG.goldChance;
    const egg = {
        x: Math.round(hen.x + (onNest ? rand(-8, 8) : 0)),
        y: Math.round(onNest ? hen.y + rand(5, 9) : hen.y),
        gold,
        born: performance.now(),
    };
    state.groundEggs.push(egg);
    state.feed -= 1;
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

/** The hen under a tap, for a cluck. */
export function henAt(world, x, y) {
    return world.hens.find((hen) => Math.abs(hen.x - x) < 8 && y < hen.y && y > hen.y - 15) || null;
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}
