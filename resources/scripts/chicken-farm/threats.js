/*
 * David's Chicken Farm — threats on the live farm: el zorro (kills hens) and la
 * chucha (eats eggs). One threat at a time:
 *
 *   warn  – it lurks behind the back fence for THREATS.warn real seconds
 *           (a pet that stops it runs at it meanwhile, and the warning lasts
 *           until the pet gets there);
 *   hunt  – it's in the yard: the fox goes for the nearest hen outside a coop,
 *           the chucha for yard eggs, then a roll-out tray, then the basket;
 *   flee  – it runs back over the fence and is gone.
 *
 * Tapping it during warn or hunt chases it off. A fence that holds stops it
 * at the end of the warning. Killed hens leave a body and a cross by the
 * fence (state.memorials). Once the yard is clear, the nearest hens come to
 * peck at the body: it shrinks and counts as feed while they eat. The pets (Firulais, Michi) live by
 * the house and are runtime-only, like the hens.
 *
 * La vacuna runs on its own timer, next to the others: a man walks up the
 * road to the gate and waits for an answer (main.js asks the player). Refused,
 * he sends someone back a little later and some hens disappear (fewer on
 * the cámaras). With palanca, David can call the mayor instead (callMayor).
 */

import { AREA_W, CHUCHA, COOP_LEVELS, DEFENCES, FOX, GALLERA, GUARD, THREATS, VACUNA, YARD } from './data.js';
import { stepTaser, sulking } from './taser.js';
import { ageMemorials, chuchaEats, coopSpots, defenceDef, foxKills, hasDefence, loseHen, payMayor, payVacuna, rollStopper, stopperById, takeEggs, threatDue, vacunaDemand, vacunaDue, vacunaTakes } from './state.js';

/** Feet of a threat behind the back fence, and where it lands in the yard. */
export const FENCE_Y = YARD.top - 6;
const BASKET_SPOT = { x: 58, y: YARD.top + 4 }; // the basket, by the house door
const PET_HOMES = { dog: { x: 20, y: YARD.top + 14 }, cat: { x: 64, y: YARD.top + 1 }, gallo: { x: 116, y: YARD.top + 22 } };
const PET_SPEED = 70; // px per game second
// Where the eaters stand around a body, facing it: either side, in front, and one behind.
const EAT_SPOTS = [{ dx: -13, dy: 0 }, { dx: 13, dy: 0 }, { dx: -9, dy: 4 }, { dx: 10, dy: 4 }, { dx: 6, dy: -5 }];

const rand = (min, max) => min + Math.random() * (max - min);
const KINDS = { fox: FOX, chucha: CHUCHA };

/**
 * Add a pet entity for every bought pet defence; it trots out of the house.
 * La gallera's gallo de patio is one too, while a campeón guards the yard
 * (he walks down from El Monte, and goes back when he's called in).
 */
export function syncPets(world) {
    world.pets ??= [];
    for (const def of DEFENCES) {
        if (!def.pet || !hasDefence(world.state, def.id) || world.pets.some((p) => p.kind === def.pet)) continue;
        const home = PET_HOMES[def.pet];
        world.pets.push({ kind: def.pet, x: 40, y: YARD.top + 2, home, mode: 'home', flip: false });
    }
    const guard = world.state.gallera?.gallos.some((g) => g.guard);
    const gallo = world.pets.find((p) => p.kind === 'gallo');
    if (guard && !gallo) world.pets.push({ kind: 'gallo', x: GALLERA.cageAt.x, y: GALLERA.cageAt.y, home: PET_HOMES.gallo, mode: 'home', flip: true });
    if (!guard && gallo) world.pets.splice(world.pets.indexOf(gallo), 1);
}

/**
 * Advance the threat, the pets, the bodies and the memorials. `dt` is game
 * seconds; `real` is real seconds (the warning runs in real time, so a fast
 * game still gives the player time to react).
 */
export function stepThreats(world, dt, real) {
    const { state } = world;
    ageMemorials(state, dt);
    stepCorpses(world, dt);
    stepPets(world, dt);
    stepVacuna(world, dt, real);
    if (!world.threat) {
        if (threatDue(state, dt)) spawn(world);
        return;
    }
    const t = world.threat;
    if (t.phase === 'warn') stepWarn(world, t, real);
    else if (t.phase === 'hunt') (t.kind === 'fox' ? stepFox : stepChucha)(world, t, dt);
    else if (moveTo(t, t.x, FENCE_Y, KINDS[t.kind].flee * dt)) {
        world.threat = null;
        world.events.push({ type: 'threatGone', kind: t.kind, killed: t.killed, eaten: t.eaten, stopped: t.stopped, enraged: !!t.enraged });
    }
}

/**
 * Bodies shrink over THREATS.corpse game seconds. While nothing is hunting in
 * the yard, up to THREATS.eaters of the nearest free hens walk over (hen modes
 * toFood → eat, in world.js), and each one pecking adds her share of
 * THREATS.corpseFeed to the feed.
 */
function stepCorpses(world, dt) {
    const { state } = world;
    world.corpses = (world.corpses || []).filter((c) => (c.time -= dt) > 0);
    const clear = !world.threat || world.threat.phase === 'warn';
    for (const c of world.corpses) {
        const eaters = world.hens.filter((h) => h.food === c);
        const pecking = eaters.filter((h) => h.mode === 'eat').length;
        state.feed += (pecking * THREATS.corpseFeed * dt) / (THREATS.corpse * THREATS.eaters);
        if (!clear) continue;
        const free = world.hens.filter((h) => !h.food && !h.sick && (h.mode === 'idle' || h.mode === 'walk') && Math.hypot(h.x - c.x, h.y - c.y) < THREATS.eatReach);
        free.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
        const taken = new Set(eaters.map((h) => h.spot));
        for (const hen of free) {
            const spot = EAT_SPOTS.slice(0, THREATS.eaters).findIndex((_, i) => !taken.has(i));
            if (spot < 0) break;
            taken.add(spot);
            hen.food = c;
            hen.spot = spot;
            hen.mode = 'toFood';
            hen.tx = c.x + EAT_SPOTS[spot].dx;
            hen.ty = Math.max(YARD.top, Math.min(YARD.bottom, c.y + EAT_SPOTS[spot].dy));
        }
    }
}

/** Which way an eater faces: towards the body, from her spot. */
export const facesBody = (hen) => EAT_SPOTS[hen.spot].dx > 0;

/**
 * Something comes to the fence: the fox near a hen, the chucha near the eggs
 * (or `kind`, when a reload brings one back, with the `stopper` id it had
 * rolled, so a reload can't re-roll the defence).
 */
export function spawn(world, kind = null, stopper = undefined) {
    const { state } = world;
    const eggs = state.groundEggs.length + state.eggs + state.coops.reduce((sum, c) => sum + (c.tray || 0), 0);
    kind ||= eggs > 0 && Math.random() < 0.5 ? 'chucha' : 'fox';
    const near = kind === 'fox'
        ? world.hens[Math.floor(Math.random() * world.hens.length)]
        : state.groundEggs[Math.floor(Math.random() * state.groundEggs.length)] || BASKET_SPOT;
    // Somewhere along the fence near it, but not behind a coop (or the house), where nobody would see it.
    const maxX = state.areas.length * AREA_W - 12;
    const hidden = [{ x: 40, half: 34 }, ...(state.guard ? [{ x: GUARD.x, half: 10 }] : []), ...state.coops.map((coop, i) => ({ x: coopSpots(state)[i].x, half: COOP_LEVELS[coop.level].big ? 44 : 26 }))];
    let x = 0;
    for (let tries = 0; tries < 20; tries++) {
        x = Math.round(Math.max(12, Math.min(maxX, (near?.x ?? 120) + rand(-40 - tries * 10, 40 + tries * 10))));
        if (!hidden.some((h) => Math.abs(x - h.x) < h.half)) break;
    }
    world.threat = {
        kind,
        phase: 'warn',
        x,
        y: FENCE_Y,
        flip: false,
        timer: THREATS.warn,
        stopper: stopper === undefined ? rollStopper(state, kind) : stopperById(state, kind, stopper), // the defence that will stop it (null: it gets in)
        left: kind === 'fox' ? foxKills(state) : chuchaEats(state), // hens to kill / eggs to eat
        killed: 0,
        eaten: 0,
        stopped: null,
        target: null,
        pause: 0,
    };
    world.events.push({ type: 'threatWarn', kind, x });
}

function stepWarn(world, t, real) {
    // A pet that will stop it runs at it: the warning holds until it gets there.
    if (t.stopper?.pet) {
        const pet = world.pets.find((p) => p.kind === t.stopper.pet);
        if (pet && Math.hypot(pet.x - t.x, pet.y - (YARD.top + 2)) < 8) return flee(world, t, t.stopper.id);
        if (pet) return;
    }
    // The boys with el taser de papá: one runs at it (the warning holds), then zaps it, or something else.
    if (t.stopper?.taser) {
        const zap = stepTaser(world, t);
        if (zap === 'running') return;
        if (zap === 'zapped') return flee(world, t, 'taser');
        if (zap === 'mishap') {
            t.stopper = null;
            t.timer = 0; // in it comes, while everyone stares
        }
    }
    t.timer -= real;
    if (t.timer > 0) return;
    if (t.stopper?.fence) return flee(world, t, t.stopper.id);
    t.phase = 'hunt';
    t.y = YARD.top + 2;
    world.events.push({ type: 'threatIn', kind: t.kind, x: t.x });
}

/** It runs off: stopped by a defence (`by` = its id) or a tap ('tap'), or done (null). Los muchachos shoot it dead at the fence instead. */
function flee(world, t, by) {
    if (by === 'muchachos') {
        world.corpses.push({ x: t.x, y: t.y, flip: t.flip, time: THREATS.corpse, kind: t.kind });
        world.threat = null;
        world.events.push({ type: 'threatStopped', kind: t.kind, by, x: t.x, y: t.y });
        return;
    }
    t.phase = 'flee';
    t.stopped = by;
    t.target = null;
    if (by) world.events.push({ type: 'threatStopped', kind: t.kind, by, x: t.x, y: t.y });
}

/** Tap on the farm: chase off the threat if it's under the tap. Returns true if it was. */
export function shooThreat(world, x, y, radius) {
    const t = world.threat;
    if (!t || t.phase === 'flee') return false;
    if (Math.abs(t.x - x) > radius + 8 || y > t.y + 4 || y < t.y - 20) return false;
    flee(world, t, 'tap');
    return true;
}

/** The fox: run to the nearest hen in the open, kill her, then the next. */
function stepFox(world, t, dt) {
    const { state } = world;
    if (t.left <= 0 || state.hens <= 1) return flee(world, t, null);
    if (!t.target || !world.hens.includes(t.target) || t.target.mode === 'inside') {
        t.target = nearest(world.hens.filter((h) => h.mode !== 'inside'), t);
        if (!t.target) return; // everyone's inside: it waits
    }
    const hen = t.target;
    if (moveTo(t, hen.x - (hen.x < t.x ? -6 : 6), hen.y, FOX.speed * dt)) killHen(world, t, hen);
}

/** The fox kills `hen`: a body in the yard, a cross by the fence. */
function killHen(world, t, hen) {
    const i = world.hens.indexOf(hen);
    world.hens.splice(i, 1);
    loseHen(world.state, i, hen.x);
    world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
    t.left -= 1;
    t.killed += 1;
    t.target = null;
    world.events.push({ type: 'henKilled', x: hen.x, y: hen.y });
}

/**
 * Shot at and missed (la torre): the threat gets angry. The zorro jumps in
 * (no fence or pet stops it now) and kills the nearest hen in the open on the
 * spot, then hunts on; the chucha eats everything she came for at once, from
 * wherever there are eggs, and runs.
 */
export function enrage(world, t) {
    const { state } = world;
    t.stopper = null;
    t.enraged = true; // Don Efraín's miss already told the story: no second word when it's gone
    if (t.phase === 'warn') {
        t.phase = 'hunt';
        t.y = YARD.top + 2;
        world.events.push({ type: 'threatIn', kind: t.kind, x: t.x });
    }
    if (t.kind === 'fox') {
        const hen = state.hens > 1 && nearest(world.hens.filter((h) => h.mode !== 'inside'), t);
        if (!hen) return;
        t.x = hen.x - (hen.x < t.x ? -6 : 6);
        t.y = hen.y;
        killHen(world, t, hen);
        return;
    }
    let ate = 0;
    while (t.left > ate) {
        const goal = chuchaTarget(world, t);
        if (!goal) break;
        let n = 0;
        if (goal.tray !== undefined) {
            const coop = state.coops[goal.tray];
            n = Math.min(coop.tray, t.left - ate);
            coop.tray -= n;
        } else if (goal.basket) {
            n = takeEggs(state, t.left - ate).reduce((sum, b) => sum + b.n, 0);
        } else {
            state.groundEggs.splice(state.groundEggs.indexOf(goal), 1);
            n = 1;
        }
        if (!n) break;
        ate += n;
    }
    t.left -= ate;
    t.eaten += ate;
    state.stats.eaten += ate;
    if (ate) world.events.push({ type: 'eggEaten', x: t.x, y: t.y, count: ate });
    flee(world, t, null);
}

/** The chucha: eat yard eggs one by one; with none left, a roll-out tray or the basket, in bites. */
function stepChucha(world, t, dt) {
    const { state } = world;
    if (t.pause > 0) {
        t.pause -= dt;
        return;
    }
    if (t.left <= 0) return flee(world, t, null);
    if (!validTarget(state, t.target)) t.target = chuchaTarget(world, t);
    if (!t.target) return flee(world, t, null);
    const goal = t.target;
    if (!moveTo(t, goal.x - (goal.x < t.x ? -5 : 5), goal.y, CHUCHA.speed * dt)) return;
    let ate = 0;
    if (goal.tray !== undefined) {
        const coop = state.coops[goal.tray];
        ate = Math.min(coop.tray || 0, Math.ceil(t.left / CHUCHA.bites));
        coop.tray -= ate;
    } else if (goal.basket) {
        ate = takeEggs(state, Math.ceil(t.left / CHUCHA.bites)).reduce((sum, b) => sum + b.n, 0);
    } else {
        state.groundEggs.splice(state.groundEggs.indexOf(goal), 1);
        ate = 1;
        t.target = null;
    }
    if (!ate) {
        t.target = null;
        return;
    }
    t.left -= ate;
    t.eaten += ate;
    state.stats.eaten += ate;
    t.pause = CHUCHA.bite;
    world.events.push({ type: 'eggEaten', x: t.x, y: t.y, count: ate });
}

function validTarget(state, target) {
    if (!target) return false;
    if (target.tray !== undefined) return (state.coops[target.tray]?.tray || 0) > 0;
    if (target.basket) return state.eggs > 0;
    return state.groundEggs.includes(target);
}

/** Yard eggs (the nearest), else the fullest roll-out tray, else the basket. */
function chuchaTarget(world, t) {
    const { state } = world;
    const egg = nearest(state.groundEggs.filter((e) => !e.gold), t);
    if (egg) return egg;
    const slots = coopSpots(state);
    let tray = null;
    state.coops.forEach((coop, i) => {
        if ((coop.tray || 0) > (tray ? state.coops[tray.tray].tray : 0)) {
            tray = { tray: i, x: slots[i].x + COOP_LEVELS[coop.level].door, y: slots[i].y + 4 };
        }
    });
    if (tray) return tray;
    return state.eggs > 0 ? { basket: true, ...BASKET_SPOT } : null;
}

/* ---------- la vacuna: walks up to the gate, waits for an answer, walks off ---------- */

function stepVacuna(world, dt, real) {
    const { state } = world;
    if (world.revenge && (world.revenge.timer -= dt) <= 0) {
        world.revenge = null;
        takeHens(world);
    }
    const v = world.vacuna;
    if (!v) {
        if (vacunaDue(state, dt)) world.vacuna = { x: -12, phase: 'coming', demand: 0 };
        return;
    }
    const step = VACUNA.walkSpeed * dt;
    if (v.phase === 'coming') {
        v.x += step;
        if (v.x < VACUNA.gateX) return;
        v.x = VACUNA.gateX;
        v.phase = 'here';
        v.demand = vacunaDemand(state);
        v.wait = v.waitFull = state.tips.includes('vacuna') ? VACUNA.wait : VACUNA.firstWait;
        world.events.push({ type: 'vacunaHere', demand: v.demand });
    } else if (v.phase === 'here') {
        // He doesn't wait forever (or the farm would earn while the question sits open): silence is a no.
        if ((v.wait -= real) <= 0 && answerVacuna(world, false) !== null) world.events.push({ type: 'vacunaIgnored' });
    } else if (v.phase === 'leaving') {
        v.x -= step * (v.run ? GUARD.run : 1); // after shooting at the hens (guard.js), he runs
        if (v.x <= -12) world.vacuna = null;
    }
}

/** The player's answer to la vacuna at the gate. Returns the pesos paid (0 = refused), or null if he isn't there. */
export function answerVacuna(world, pay) {
    const v = world.vacuna;
    if (v?.phase !== 'here') return null;
    v.phase = 'leaving';
    if (pay) return payVacuna(world.state, v.demand);
    v.refused = true; // la escopeta can still change his mind, before he's off the road
    world.revenge = { timer: rand(...VACUNA.revenge) };
    return 0;
}

/**
 * Palanca con el alcalde: David calls the mayor instead of answering. Mostly
 * the man takes the call and leaves (not refused: nobody comes for the hens)
 * and the campaign is paid; with chance `miami` nobody picks up, and that's a
 * no. Returns { fee } or { miami: true }, or null if he isn't at the gate.
 */
export function callMayor(world) {
    const v = world.vacuna;
    if (v?.phase !== 'here' || !hasDefence(world.state, 'palanca')) return null;
    if (Math.random() < defenceDef('palanca').miami) {
        answerVacuna(world, false);
        return { miami: true };
    }
    v.phase = 'leaving';
    return { fee: payMayor(world.state, v.demand) };
}

/** Refused: some hens in the open vanish (they never come back), each leaving a cross by the fence. */
function takeHens(world) {
    const { state } = world;
    const spots = [];
    for (let k = vacunaTakes(state); k > 0; k--) {
        const open = world.hens.filter((h) => h.mode !== 'inside');
        const hen = open[Math.floor(Math.random() * open.length)];
        if (!hen) break;
        const i = world.hens.indexOf(hen);
        world.hens.splice(i, 1);
        loseHen(state, i, hen.x);
        spots.push({ x: hen.x, y: hen.y });
    }
    if (spots.length) world.events.push({ type: 'hensTaken', spots, filmed: hasDefence(state, 'camaras') });
}

/** Pets sit at home; the one that stops the lurking threat runs at it, then trots back. A zapped one sulks under the house. */
function stepPets(world, dt) {
    const t = world.threat;
    for (const pet of world.pets || []) {
        pet.hidden = sulking(world.state, pet.kind);
        if (pet.hidden) {
            pet.x = pet.home.x;
            pet.y = pet.home.y;
            continue;
        }
        const chasing = t && t.phase === 'warn' && t.stopper?.pet === pet.kind;
        const goal = chasing ? { x: t.x, y: YARD.top + 2 } : pet.home;
        const speed = PET_SPEED * (chasing ? 1 : 0.4) * dt;
        pet.mode = moveTo(pet, goal.x, goal.y, speed) ? (chasing ? 'bark' : 'home') : 'run';
    }
}

function nearest(list, from) {
    let best = null;
    let bestDist = Infinity;
    for (const item of list) {
        const d = Math.hypot(item.x - from.x, item.y - from.y);
        if (d < bestDist) {
            best = item;
            bestDist = d;
        }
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
