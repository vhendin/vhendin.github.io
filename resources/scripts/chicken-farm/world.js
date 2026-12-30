/*
 * David's Chicken Farm — the living farm: hens walking, sitting and laying, eggs
 * lying in the yard, workers picking them up and the neighbour coming to the
 * gate, the sales channels collecting, and boosts turning up in the yard. Runs on the fixed simulation tick from main.js.
 *
 * Hens and workers are runtime-only (rebuilt from state on load); ground eggs
 * and the neighbour's visit live in state so they survive a reload. Visitors
 * who want an answer (la vacuna, the police, the sister), what's still coming
 * after a refusal or a shot, and a threat in the yard are saved as
 * `state.pending` and come back on load (`pendingVisits`, `restoreVisits`).
 */

import { AREA_W, AREAS, BOOSTS, CHANNELS, COOP_LEVELS, EGG, ESCOPETA, HEN, INCUBATOR, NEIGHBOUR, TASER, THREATS, YARD } from './data.js';
import { pendingDisease, restoreDisease, stepDisease } from './disease.js';
import { stepFamily, stepPolice, stepWreck } from './escopeta.js';
import { stepGuard } from './guard.js';
import { stepPlanta } from './planta.js';
import { stepGallera } from './gallera.js';
import { pendingPotrero, picketing, restorePotrero, stepPotrero } from './potrero.js';
import { pendingSicarios, sendSicarios, stepSicarios } from './sicarios.js';
import { tickTaser } from './taser.js';
import { stepOficina } from './oficina.js';
import { stepMuchachos } from './muchachos.js';
import {
    addToBasket, ageBasket, powerOut, ageFlock, basketCap, boostDue, channelVisit, boostFactor, tickBoosts, useBoost, incubatorDef, pendingChicks, renewHens, seatsToRenew, takeEggs, buyerWants, coopGold, coopRest, coopSpots, deliverFeed, dyingHens, henDied, emptyTray, henFactor, housing, oldHens, trayCap, sellToBuyer, sellToChannel, recordPlay, workerCount, workerDef, workerStats,
} from './state.js';
import { facesBody, spawn, stepThreats, syncPets } from './threats.js';

export const WORLD_W = AREAS.length * AREA_W;

const rand = (min, max) => min + Math.random() * (max - min);

/** Right edge of the walkable farm: unlocked areas are always contiguous from the left. */
export const roamWidth = (state) => state.areas.length * AREA_W;

export function createWorld(state) {
    // `chiva`: the bus on the road while it comes to load ({ x, phase, wait }), else null.
    // `boost`: a boost lying in the yard ({ id, x, y, life }: real seconds left), else null.
    // `threat`, `corpses`, `pets`, `vacuna` and `revenge`: see threats.js. `disease`: see disease.js. `toPlanta`: see planta.js. `inspector`, `veganos`, `runaways`: see potrero.js. `mensajero`: see oficina.js.
    const world = { hens: [], workers: [], chicks: [], toPlanta: [], boost: null, chiva: null, threat: null, disease: null, corpses: [], pets: [], vacuna: null, revenge: null, police: null, policeLater: null, family: null, familyLater: null, inspector: null, inspectorLater: null, sicarios: null, mensajero: null, veganos: null, runaways: [], wrecks: [], visitSeen: {}, state, events: [] };
    syncHens(world);
    syncWorkers(world);
    syncPets(world);
    restoreVisits(world, state.pending);
    state.pending = null;
    return world;
}

/**
 * What a reload must not lose, as plain data for the save: anyone walking up
 * to the gate or waiting there (they come back from the road), what's still
 * coming (la vacuna's revenge, the police, the sister), and a threat at the
 * fence or in the yard (it comes back to the fence), the gallinazo
 * or an outbreak (disease.js), and la planta's visitors (potrero.js). Paid visitors walking
 * off, the chiva and the wreck are left out. Returns null if there's nothing.
 */
export function pendingVisits(world) {
    const { vacuna, revenge, police, policeLater, family, familyLater, threat } = world;
    const waiting = (v) => v && (v.phase === 'coming' || v.phase === 'here');
    const pending = {};
    if (waiting(vacuna)) pending.vacuna = true;
    if (revenge) pending.revenge = revenge.timer;
    if (waiting(police)) pending.police = { timer: 0, captain: police.captain, chiva: police.chiva, why: police.why };
    else if (policeLater) pending.police = { ...policeLater };
    if (waiting(family)) pending.family = { timer: 0, names: [...family.names, ...(familyLater?.names || [])], colecta: !!family.colecta && (!familyLater || !!familyLater.colecta) };
    else if (familyLater) pending.family = { timer: familyLater.timer, names: [...familyLater.names], colecta: !!familyLater.colecta };
    if (threat && threat.phase !== 'flee') pending.threat = { kind: threat.kind, stopper: threat.stopper?.id || null };
    const disease = pendingDisease(world);
    if (disease) pending.disease = disease;
    const potrero = pendingPotrero(world);
    if (potrero) pending.potrero = potrero;
    const sicarios = pendingSicarios(world);
    if (sicarios) pending.sicarios = sicarios;
    return Object.keys(pending).length ? pending : null;
}

/** Puts back what `pendingVisits` saved: visitors set off from the road again, the threat starts over at the fence. */
function restoreVisits(world, pending) {
    if (!pending) return;
    if (pending.vacuna) world.vacuna = { x: -12, phase: 'coming', demand: 0 };
    if (pending.revenge !== undefined) world.revenge = { timer: pending.revenge };
    if (pending.police) world.policeLater = { ...pending.police };
    if (pending.family?.names?.length) world.familyLater = { timer: pending.family.timer, names: [...pending.family.names], colecta: !!pending.family.colecta };
    if (pending.threat && world.hens.length) spawn(world, pending.threat.kind || pending.threat, pending.threat.kind ? pending.threat.stopper : undefined); // its threatWarn goes out with the first frame's events
    restoreDisease(world, pending.disease);
    restorePotrero(world, pending.potrero);
    if (pending.sicarios) sendSicarios(world, pending.sicarios); // an old save's `true`: a full magazine
}

/**
 * Add a worker entity for every hired worker; new ones walk out of the house door.
 * A worker hired more than once (the primos) gets the first name and sprite not in the yard.
 */
export function syncWorkers(world) {
    for (const id of new Set(world.state.workers)) {
        const def = workerDef(id);
        const hired = workerCount(world.state, id);
        for (let n = world.workers.filter((w) => w.id === id).length; n < hired; n++) {
            // The first name not walking about (a shot primo's place goes to the next one hired).
            const free = def.names ? def.names.findIndex((name) => !world.workers.some((w) => w.name === name)) : -1;
            const k = free < 0 ? n : free;
            world.workers.push({
                id,
                name: def.names?.[k] ?? def.name,
                sprite: def.sprites?.[k] ?? def.sprite,
                x: 40,
                y: YARD.top + 4,
                flip: false,
                mode: 'idle', // idle | walk | pick | phone
                timer: 0.5,
                work: def.work ? rand(...def.work) : Infinity, // seconds until the next phone break
                target: null, // the egg he's walking to
                tx: 0,
                ty: 0,
                anim: Math.random() * 3000,
            });
        }
    }
}

/** Add hen entities until they match state.hens; bought hens (`fromHouse`) walk out of the house door. */
export function syncHens(world, fromHouse = false) {
    const { state } = world;
    while (world.hens.length < state.hens) {
        world.hens.push({
            x: fromHouse ? 40 : rand(70, 180), // the house door is at x≈40
            y: fromHouse ? YARD.top + 2 : rand(YARD.top + 10, YARD.bottom),
            flip: false,
            mode: 'idle', // idle | walk | toNest | sit (on a box nest / homeless) | inside (a coop) | toFood | eat (a body, see threats.js)
            timer: rand(0.5, 2),
            layTimer: rand(1, HEN.layEvery * 1.4),
            tx: 0,
            ty: 0,
            anim: Math.random() * 3000, // animation offset so hens don't blink in sync
        });
    }
}

/** Coops were added or sold (their indices moved): helpers and the chucha drop any roll-out tray they were heading for. */
export function forgetTrays(world) {
    for (const w of world.workers) if (w.target?.tray !== undefined) w.target = null;
    if (world.threat?.target?.tray !== undefined) world.threat.target = null;
}

/** The first `count` hens (the oldest) leave the farm. Returns their entities. */
export function removeHens(world, count) {
    return world.hens.splice(0, count);
}

/**
 * Where each hen lays: her coop's door (or the box nest itself), the coop's
 * laying multiplier and golden-egg chance (and `coop`, its index). null = homeless hen.
 */
function homes(state) {
    const slots = coopSpots(state);
    const info = state.coops.map((coop, i) => {
        const level = COOP_LEVELS[coop.level];
        return { coop: i, x: slots[i].x + level.door, y: slots[i].y, inside: level.inside, rest: coopRest(coop), gold: coopGold(coop) };
    });
    return housing(state).map((i) => (i < 0 ? null : info[i]));
}

function walkTo(hen, x, y, mode = 'walk') {
    hen.mode = mode;
    hen.tx = x;
    hen.ty = y;
}

/**
 * Very old hens die: each hen past HEN.dieAfter has a dt / HEN.dieMean chance
 * per step, so hens of the same age go one by one over minutes. Never the
 * last hen, and not one inside a coop (her turn comes when she's out). She
 * leaves a body for the flock to peck at, but no cross. Pushes 'henDied'.
 */
function dieOfOldAge(world, dt) {
    const { state } = world;
    // The dying hens are the first in hen order; from the back, so removing one doesn't shift the rest.
    for (let i = dyingHens(state) - 1; i >= 0; i--) {
        if (state.hens <= 1) return;
        if (Math.random() >= dt / HEN.dieMean) continue;
        const hen = world.hens[i];
        if (!hen || hen.mode === 'inside') continue;
        world.hens.splice(i, 1);
        henDied(state, i);
        world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
        world.events.push({ type: 'henDied', x: hen.x, y: hen.y });
    }
}

/**
 * Advance every hen by dt seconds. Pushes 'egg', 'golden', 'hungry',
 * 'henDied' and 'yardFull' events.
 * Every hen eats all the time; only hens with a seat in a coop lay. Hens
 * without one wander until a seat opens (housing() fills seats in hen order).
 * Hens age as they go; old ones (the first in hen order) lay slower.
 */
export function stepWorld(world, dt) {
    const { state } = world;
    const maxX = roamWidth(state) - 8;
    const speed = HEN.walkSpeed * dt;
    let hungry = false;
    let full = false;
    const home = homes(state);
    recordPlay(state, dt);
    ageFlock(state, dt);
    dieOfOldAge(world, dt);
    const old = oldHens(state);
    const lay = boostFactor(state, 'lay');

    state.feed = Math.max(0, state.feed - (state.hens * dt) / HEN.eatEvery);
    const delivered = deliverFeed(state);
    if (delivered) world.events.push({ type: 'feedDelivered', raciones: delivered });
    if (state.feed <= 0) hungry = true;

    world.hens.forEach((hen, i) => {
        const nest = home[i];

        // The body she was eating is gone: back to foraging.
        if (hen.food && !world.corpses.includes(hen.food)) {
            hen.food = null;
            if (hen.mode === 'toFood' || hen.mode === 'eat') {
                hen.mode = 'idle';
                hen.timer = rand(...HEN.pause);
            }
        }

        // Laying clock: runs at the coop's speed, and not at all without a seat (or for a sick hen).
        // With no feed, hens scratch for bugs and lay slowly, so the farm can always recover.
        if (nest && !hen.sick && (hen.mode === 'idle' || hen.mode === 'walk')) {
            hen.layTimer -= dt * nest.rest * henFactor(state, i, old) * lay * (state.feed > 0 ? 1 : HEN.forageRate);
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

        if (hen.mode === 'walk' || hen.mode === 'toNest' || hen.mode === 'toFood') {
            const dx = hen.tx - hen.x;
            const dy = hen.ty - hen.y;
            const dist = Math.hypot(dx, dy);
            const step = hen.sick ? speed * 0.4 : speed; // sick hens drag themselves along
            if (dist <= step) {
                hen.x = hen.tx;
                hen.y = hen.ty;
                if (hen.mode === 'toFood') {
                    hen.mode = 'eat';
                    hen.flip = facesBody(hen);
                } else if (hen.mode === 'toNest') {
                    // Re-check: the coop may have been upgraded while she walked.
                    hen.mode = nest?.inside ? 'inside' : 'sit';
                    hen.timer = HEN.sitSeconds;
                } else {
                    hen.mode = 'idle';
                    hen.timer = rand(...HEN.pause);
                }
            } else {
                hen.x += (dx / dist) * step;
                hen.y += (dy / dist) * step;
                if (Math.abs(dx) > 0.5) hen.flip = dx < 0;
            }
        } else if (hen.mode === 'eat') {
            // Pecking at the body until it's gone (threats.js shrinks it and counts the feed).
        } else if (hen.mode === 'sit' || hen.mode === 'inside') {
            hen.timer -= dt;
            if (hen.timer <= 0) {
                layEgg(world, hen, nest);
                hen.layTimer = HEN.layEvery * rand(0.6, 1.4);
                // Off foraging: somewhere out in the yard, so the egg is visible and the flock spreads out.
                walkTo(hen, clamp(hen.x + rand(-HEN.roam, HEN.roam), 12, maxX), clamp(hen.y + rand(6, 40), YARD.top, YARD.bottom));
            }
        } else {
            hen.timer -= dt;
            if (hen.timer <= 0) {
                // Forage to a new spot, staying inside the unlocked farm. Hens with a
                // seat stay within `roam` of their coop; the rest drift anywhere.
                const x = nest ? nest.x + rand(-HEN.roam, HEN.roam) : hen.x + rand(-50, 50);
                const y = nest ? nest.y + rand(2, 50) : hen.y + rand(-20, 20);
                walkTo(hen, clamp(x, 12, maxX), clamp(y, YARD.top, YARD.bottom));
            }
        }
        // If an area is still locked, hens never stray into it.
        hen.x = Math.min(hen.x, maxX);
    });

    spoilEggs(world, dt);
    ageBasket(state, dt);

    if (hungry) world.events.push({ type: 'hungry' });
    if (full) world.events.push({ type: 'yardFull' });

    stepBelt(world, dt);
    stepWorkers(world, dt, maxX);
    stepBuyer(world, dt);
    stepChannels(world, dt);
    stepIncubator(world, dt);
    stepPlanta(world, dt);
    stepPotrero(world, dt, dt / state.speed);
    stepGallera(state, dt, world.events, dt / state.speed);
    stepBoosts(world, dt, dt / state.speed);
    stepThreats(world, dt, dt / state.speed);
    world.events.push(...tickTaser(state, dt));
    stepDisease(world, dt, dt / state.speed);
    stepSicarios(world, dt);
    stepOficina(world, dt);
    const muchachos = stepMuchachos(state, dt);
    if (muchachos) world.events.push(muchachos);
    stepGuard(world, dt);
    stepPolice(world, dt, dt / state.speed);
    stepFamily(world, dt, dt / state.speed);
    stepWreck(world, dt);
}

/* ---------- boosts: one turns up in the yard now and then; a tap uses it ---------- */

/**
 * Running boosts count down (game time); a boost lying in the yard waits
 * BOOSTS.lies real seconds, like a threat's warning. Pushes 'boostDrop',
 * 'boostMissed' and 'boostEnded' events.
 */
function stepBoosts(world, dt, realDt) {
    const { state } = world;
    for (const id of tickBoosts(state, dt)) world.events.push({ type: 'boostEnded', id });
    if (world.boost) {
        world.boost.life -= realDt;
        if (world.boost.life <= 0) {
            world.events.push({ type: 'boostMissed', id: world.boost.id });
            world.boost = null;
        }
        return;
    }
    if (!boostDue(state, dt)) return;
    const def = BOOSTS.kinds[Math.floor(Math.random() * BOOSTS.kinds.length)];
    world.boost = { id: def.id, x: Math.round(rand(24, roamWidth(state) - 24)), y: Math.round(rand(YARD.top + 12, YARD.bottom - 4)), life: BOOSTS.lies };
    world.events.push({ type: 'boostDrop', id: def.id, x: world.boost.x, y: world.boost.y });
}

/** The boost lying under a tap (world px) within `radius`, or null. */
export function boostAt(world, x, y, radius) {
    const b = world.boost;
    return b && Math.hypot(b.x - x, b.y - 5 - y) <= radius + 4 ? b : null;
}

/** Use the boost lying in the yard. Returns its id. */
export function takeBoost(world) {
    const { id } = world.boost;
    useBoost(world.state, id);
    world.boost = null;
    return id;
}

/* ---------- workers: walk to the nearest egg and put it in the basket ---------- */

const eggValue = (egg) => (egg.gold ? EGG.goldValue : 1);

function stepWorkers(world, dt, maxX) {
    const { state } = world;
    const work = boostFactor(state, 'work'); // a tinto: they walk and pick up faster
    for (const w of world.workers) {
        const wild = w.id === 'robot' && state.haywire > 0 ? TASER.haywireSpeed : 1; // zapped by a boy: it runs wild, then breaks
        if (w.id === 'robot' && state.robotBroken) continue; // shot: it stands where it was hit
        const def = workerDef(w.id);
        const stats = workerStats(state, w.id);

        // El taser de papá (taser.js): flat on the grass after zapping himself, or running at the fence.
        if (w.mode === 'zapped') {
            if ((w.timer -= dt) <= 0) {
                w.mode = 'idle';
                w.timer = 0.5;
            }
            continue;
        }
        if (w.mode === 'taser') {
            const t = world.threat;
            if (t?.phase === 'warn' && t.zapper === w) {
                moveTo(w, t.x, YARD.top + 2, stats.speed * TASER.run * dt);
                continue;
            }
            w.mode = 'idle'; // it's gone (tapped, shot): back to the eggs
        }

        if (w.mode === 'phone') {
            w.timer -= dt;
            if (w.timer <= 0) {
                w.mode = 'idle';
                w.timer = 0;
                w.work = rand(...def.work);
            }
            continue;
        }
        if (def.phone) {
            w.work -= dt;
            if (w.work <= 0 && w.mode !== 'pick') {
                w.mode = 'phone';
                w.target = null;
                w.timer = rand(...def.phone) * stats.phone;
                world.events.push({ type: 'phone', worker: w });
                continue;
            }
        }
        if (w.mode === 'pick') {
            w.timer -= dt;
            if (w.timer <= 0) w.mode = 'idle';
            continue;
        }

        // Drop a target that's gone (picked by hand, tray emptied) or no longer fits in the basket.
        const room = basketCap(state) - state.eggs;
        if (w.target && !targetValid(state, w.target, room)) w.target = null;
        if (!w.target) w.target = nearestTarget(world, w, room);

        if (w.target) {
            const egg = w.target;
            if (moveTo(w, egg.x - (egg.x < w.x ? -3 : 3), egg.y + 1, stats.speed * work * wild * dt)) {
                if (egg.tray !== undefined) {
                    // A roll-out tray: the whole tray in one trip.
                    const value = emptyTray(state, egg.tray);
                    if (value) world.events.push({ type: 'collected', egg, value });
                } else if (collectEgg(world, egg)) {
                    world.events.push({ type: 'collected', egg, value: eggValue(egg) });
                    if (stats.scoop) scoopEggs(world, egg, stats.scoop);
                }
                w.target = null;
                w.mode = 'pick';
                w.timer = (PICK_SECONDS * stats.pick) / work / wild;
            } else {
                w.mode = 'walk';
            }
            continue;
        }

        // Nothing to pick up: stroll about slowly.
        if (w.mode === 'walk') {
            if (moveTo(w, w.tx, w.ty, stats.speed * 0.5 * dt)) {
                w.mode = 'idle';
                w.timer = rand(1.5, 4);
            }
        } else {
            w.timer -= dt;
            if (w.timer <= 0) {
                w.mode = 'walk';
                w.tx = clamp(w.x + rand(-40, 40), 16, maxX);
                w.ty = clamp(w.y + rand(-15, 15), YARD.top, YARD.bottom);
            }
        }
    }
}

const TRAY_TRIP = 5; // a helper walks to a roll-out tray once it has this many eggs
const PICK_SECONDS = 0.35; // a helper's stop to pick something up

/** The balde (and a tap on tinto): pick up every other yard egg within `radius` px of `at` (while the basket has room). */
export function scoopEggs(world, at, radius) {
    for (const egg of [...world.state.groundEggs]) {
        if (Math.hypot(egg.x - at.x, egg.y - at.y) > radius) continue;
        if (collectEgg(world, egg)) world.events.push({ type: 'collected', egg, value: eggValue(egg) });
    }
}

/** A worker's target is either an egg in the yard or { tray: coop index, x, y }. */
function targetValid(state, target, room) {
    if (target.tray !== undefined) return room > 0 && (state.coops[target.tray]?.tray || 0) > 0;
    return state.groundEggs.includes(target) && eggValue(target) <= room;
}

/**
 * The best thing to fetch that fits in the basket and no other worker is
 * already going for: distance per egg, so a full tray a bit further away
 * beats a single egg close by.
 */
function nearestTarget(world, worker, room) {
    const { state } = world;
    const taken = (match) => world.workers.some((w) => w !== worker && w.target && match(w.target));
    let best = null;
    let bestScore = Infinity;
    const consider = (target, value) => {
        const score = Math.hypot(target.x - worker.x, target.y - worker.y) / Math.min(value, room);
        if (score < bestScore) {
            best = target;
            bestScore = score;
        }
    };
    for (const egg of state.groundEggs) {
        if (eggValue(egg) <= room && !taken((t) => t === egg)) consider(egg, eggValue(egg));
    }
    if (room > 0 && !state.belt) {
        const slots = coopSpots(state);
        state.coops.forEach((coop, i) => {
            if ((coop.tray || 0) < Math.min(TRAY_TRIP, trayCap(coop)) || taken((t) => t.tray === i)) return;
            consider({ tray: i, x: slots[i].x + COOP_LEVELS[coop.level].door, y: slots[i].y + 4 }, coop.tray);
        });
    }
    return best;
}

/** Step an entity towards (x, y); returns true on arrival. */
function moveTo(e, x, y, step) {
    const dx = x - e.x;
    const dy = y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= step) {
        e.x = x;
        e.y = y;
        return true;
    }
    e.x += (dx / dist) * step;
    e.y += (dy / dist) * step;
    if (Math.abs(dx) > 0.5) e.flip = dx < 0;
    return false;
}

/* ---------- the neighbour: away → coming → here → leaving → away ---------- */

function stepBuyer(world, dt) {
    const { state } = world;
    const buyer = state.buyer;
    const step = NEIGHBOUR.walkSpeed * dt;
    if (buyer.phase === 'away') {
        buyer.timer -= dt;
        if (buyer.timer <= 0) {
            const others = NEIGHBOUR.names.filter((n) => n !== buyer.name);
            Object.assign(buyer, {
                phase: 'coming',
                x: -12,
                name: others[Math.floor(Math.random() * others.length)],
                want: buyerWants(state),
                bought: 0,
            });
        }
    } else if (buyer.phase === 'coming') {
        buyer.x += step;
        if (buyer.x >= NEIGHBOUR.gateX) {
            buyer.x = NEIGHBOUR.gateX;
            buyer.phase = 'here';
            buyer.timer = NEIGHBOUR.stay;
            world.events.push({ type: 'buyerHere' });
        }
    } else if (buyer.phase === 'here') {
        buyer.timer -= dt;
        // A worker who tends the gate sells once there's enough, or before she gives up.
        const seller = world.workers.find((w) => w.mode !== 'phone' && workerStats(state, w.id).sells);
        if (seller && state.eggs > 0 && (state.eggs >= buyer.want || buyer.timer < 5)) {
            const sale = sellToBuyer(state);
            world.events.push({ type: 'autoSold', ...sale, name: buyer.name });
        }
        if (buyer.phase === 'here' && buyer.timer <= 0) {
            buyer.phase = 'leaving';
            if (!buyer.bought) world.events.push({ type: 'buyerLeft', name: buyer.name });
        }
    } else {
        // Shot (la escopeta): she runs, and doesn't come back for a while.
        buyer.x -= step * (buyer.hurt ? 3 : 1);
        if (buyer.x <= -12) {
            buyer.phase = 'away';
            buyer.timer = buyer.hurt ? ESCOPETA.scared : rand(...NEIGHBOUR.every);
            buyer.hurt = false;
        }
    }
}

/**
 * The conveyor belt empties every roll-out tray into the basket.
 * `world.beltBusy` (seconds) stays up for a moment after each egg, so the
 * scene can show eggs riding the belt.
 */
function stepBelt(world, dt) {
    const { state } = world;
    if (!state.belt) return;
    let moved = 0;
    state.coops.forEach((coop, i) => { moved += emptyTray(state, i); });
    world.beltBusy = moved ? 2 : Math.max(0, (world.beltBusy || 0) - dt);
}

/** Eggs on the ground age, and go bad after EGG.spoilAfter game seconds. */
function spoilEggs(world, dt) {
    const { state } = world;
    for (const egg of state.groundEggs) egg.age = (egg.age || 0) + dt;
    const bad = state.groundEggs.filter((egg) => egg.age >= EGG.spoilAfter);
    if (!bad.length) return;
    state.groundEggs = state.groundEggs.filter((egg) => egg.age < EGG.spoilAfter);
    for (const egg of bad) world.events.push({ type: 'spoiled', egg });
}

function layEgg(world, hen, nest) {
    const { state } = world;
    const gold = Math.random() < (nest ? nest.gold : EGG.goldChance);
    // Roll-out nests: the egg goes into the coop's tray, unless it's full (or golden: too big).
    const coop = nest && state.coops[nest.coop];
    if (coop && !gold && trayCap(coop)) {
        if ((coop.tray || 0) < trayCap(coop)) {
            coop.tray = (coop.tray || 0) + 1;
            state.stats.laid += 1;
            return;
        }
        world.events.push({ type: 'trayFull', coop: nest.coop });
    }
    const egg = {
        x: Math.round(hen.x + (nest ? rand(-8, 8) : 0)),
        y: Math.round(nest ? hen.y + rand(4, 9) : hen.y),
        gold,
        age: 0,
        born: performance.now(),
    };
    state.groundEggs.push(egg);
    state.stats.laid += 1;
    world.events.push({ type: gold ? 'golden' : 'egg', egg });
}

/* ---------- la incubadora: eggs hatch, chicks grow, young hens take old hens' seats ---------- */

/**
 * One batch at a time: while there are seats to renew no chick is on its way
 * for (old hens, and the seats of the old hens la planta took on its own),
 * the incubator takes basket eggs, hatches them, and the chicks grow. A grown
 * chick takes the oldest hen's seat (she retires to the pasture), or an empty
 * one la planta left; chicks wait if there's none. Pushes 'hatched' and 'hensRenewed' events.
 */
function stepIncubator(world, dt) {
    const { state } = world;
    const inc = state.incubator;
    if (!inc) return;
    for (const group of inc.chicks) group.timer -= dt;
    for (const group of inc.chicks) {
        if (group.timer > 0) continue;
        const before = state.hens;
        const k = renewHens(state, group.n);
        if (!k) continue;
        group.n -= k;
        // The old hens are the first in hen order (the ones la planta's seats were for are gone already); the young ones walk out of the house.
        removeHens(world, k - (state.hens - before));
        syncHens(world, true);
        world.events.push({ type: 'hensRenewed', count: k });
    }
    inc.chicks = inc.chicks.filter((group) => group.n > 0);
    stepChicks(world, dt);

    if (inc.eggs > 0) {
        if (powerOut(state)) return; // no power, no heat: the eggs wait for the apagón to end
        inc.timer -= dt;
        if (inc.timer > 0) return;
        let hatched = 0;
        for (let i = 0; i < inc.eggs; i++) if (Math.random() < INCUBATOR.chance) hatched += 1;
        inc.eggs = 0;
        if (hatched) inc.chicks.push({ n: hatched, timer: INCUBATOR.grow });
        world.events.push({ type: 'hatched', count: hatched });
        return;
    }
    const need = seatsToRenew(state) - pendingChicks(state);
    if (need <= 0 || state.eggs <= 0) return;
    inc.eggs = Math.min(incubatorDef(state).cap, Math.ceil(need / INCUBATOR.chance), state.eggs);
    takeEggs(state, inc.eggs);
    inc.timer = INCUBATOR.hatch;
}

const CHICK_AREA = { x: [14, 76], y: [YARD.top + 14, YARD.top + 32] }; // in front of the house

/** The growing chicks peep about in front of the house (runtime only, one entity per chick). */
function stepChicks(world, dt) {
    const count = pendingChicks(world.state);
    while (world.chicks.length < count) {
        world.chicks.push({ x: rand(...CHICK_AREA.x), y: rand(...CHICK_AREA.y), tx: 0, ty: 0, moving: false, timer: rand(0.5, 2), flip: false, anim: Math.random() * 3000 });
    }
    world.chicks.length = count;
    for (const chick of world.chicks) {
        if (chick.moving) {
            if (moveTo(chick, chick.tx, chick.ty, 10 * dt)) {
                chick.moving = false;
                chick.timer = rand(0.8, 3);
            }
        } else if ((chick.timer -= dt) <= 0) {
            chick.moving = true;
            chick.tx = clamp(chick.x + rand(-12, 12), ...CHICK_AREA.x);
            chick.ty = clamp(chick.y + rand(-6, 6), ...CHICK_AREA.y);
        }
    }
}

/** The egg nearest to a tap (world px) within `radius`, or null. */
export function eggAt(world, x, y, radius) {
    let best = null;
    let bestDist = radius;
    for (const egg of world.state.groundEggs) {
        const d = Math.hypot(egg.x - x, egg.y - 4 - y);
        if (d <= bestDist) {
            best = egg;
            bestDist = d;
        }
    }
    return best;
}

/** Move an egg from the yard into the basket; false (egg stays) if the basket is full. */
export function collectEgg(world, egg) {
    if (!addToBasket(world.state, eggValue(egg))) return false;
    const eggs = world.state.groundEggs;
    eggs.splice(eggs.indexOf(egg), 1);
    return true;
}

/** The worker under a tap (within `radius` world px of his sprite), for his panel. */
export function workerAt(world, x, y, radius) {
    const pad = Math.min(radius, 4) / 2;
    return world.workers.find((w) => Math.abs(w.x - x) < 6 + pad && y < w.y + pad && y > w.y - 19 - pad) || null;
}

/** The hen under a tap, for a cluck (hens inside a coop can't be poked). */
export function henAt(world, x, y) {
    return world.hens.find((hen) => hen.mode !== 'inside' && Math.abs(hen.x - x) < 8 && y < hen.y && y > hen.y - 15) || null;
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

/* ---------- sales channels: timers, the tienda's fiado and the chiva on the road ---------- */

function stepChannels(world, dt) {
    const { state } = world;
    for (const def of CHANNELS) {
        const channel = state.channels[def.id];
        if (!channel) continue;
        if (channel.owed) stepFiado(world, channel, dt);
        if (def.id === 'chiva') {
            stepChiva(world, def, channel, dt);
            continue;
        }
        roadVisit(world, def);
        if (!channel.on) continue;
        const before = channel.timer;
        channel.timer -= dt;
        // The supermarket warns once, 30 s ahead, if the basket can't fill the order.
        if (def.penalty && before > 30 && channel.timer <= 30 && state.eggs < def.take) {
            world.events.push({ type: 'channelSoon', id: def.id, have: state.eggs, need: def.take });
        }
        if (channel.timer <= 0) {
            channel.timer += def.every;
            // A meat buyer doesn't stop while the vegans picket the corral.
            const sale = def.meat && picketing(world) ? { count: 0, pesos: 0, fine: 0, broken: 0, picket: true } : sellToChannel(state, def.id);
            world.events.push({ type: 'channelSold', id: def.id, ...sale });
        }
    }
}

/**
 * A buyer's vehicle on the road (Don Chepe's tricycle, the súper's truck, the
 * plant's tanker) as { x, phase }, or null. It comes from the channel's timer
 * alone, so one that's leaving counts only if it was seen arriving: not right
 * after the channel is bought, or after a reload.
 */
export function roadVisit(world, def) {
    const visit = channelVisit(world.state, def);
    if (visit && visit.phase !== 'leaving') world.visitSeen[def.id] = true;
    if (!visit || (visit.phase === 'leaving' && !world.visitSeen[def.id])) {
        world.visitSeen[def.id] = false;
        return null;
    }
    return visit;
}

/** Fiado debts count down; then Don Chepe pays… or he doesn't. */
function stepFiado(world, channel, dt) {
    const { state } = world;
    for (const debt of channel.owed) debt.timer -= dt;
    for (const debt of channel.owed.filter((d) => d.timer <= 0)) {
        if (!debt.bad) {
            state.pesos += debt.pesos;
            state.stats.earned += debt.pesos;
        }
        world.events.push({ type: debt.bad ? 'fiadoLost' : 'fiadoPaid', pesos: debt.pesos });
    }
    channel.owed = channel.owed.filter((d) => d.timer > 0);
}

/**
 * The chiva's timer only runs while it's away. Then it drives in from the
 * left, stops at the gate to load, and drives off to the right.
 */
function stepChiva(world, def, channel, dt) {
    const bus = world.chiva;
    if (!bus) {
        if (!channel.on) return;
        channel.timer -= dt;
        if (channel.timer <= 0) world.chiva = { x: -40, phase: 'coming', wait: def.stopFor };
        return;
    }
    if (bus.phase === 'loading') {
        bus.wait -= dt;
        if (bus.wait > 0) return;
        bus.phase = 'leaving';
        channel.timer = def.every;
        world.events.push({ type: 'channelSold', id: def.id, ...sellToChannel(world.state, def.id) });
        return;
    }
    bus.x += def.speed * dt;
    if (bus.phase === 'coming' && bus.x >= def.stopX) {
        bus.x = def.stopX;
        bus.phase = 'loading';
        world.events.push({ type: 'chivaHonk' });
    } else if (bus.phase === 'leaving' && bus.x > WORLD_W + 40) {
        world.chiva = null;
    }
}
