/*
 * David's Chicken Farm — la torre del vigilante: Don Efraín in a watchtower by the
 * back fence. No DOM: scene.js draws him and his laser, main.js reacts to
 * his events.
 *
 * He's paid every GUARD.shift game seconds (state.js), and sleeps unpaid.
 * Awake, he aims at one target at a time, for his gun's `aim` game seconds
 * (game time, like the targets' walking, so ⏩ doesn't outrun him; with a
 * laser, the red dot shows), and fires at it, once or a burst (guardGun):
 *   - a zorro or a chucha, at the fence or in the yard;
 *   - a vacuna man walking off after a no (not while he's at the gate);
 *     with orders to shoot first (state.guard.mode), any vacuna man on the
 *     road, coming or at the gate, before David's answer.
 * A hit kills it as la escopeta would. A round that misses (the gun's
 * `miss`) lands GUARD.missBy px off and hits whatever is there. If the
 * whole burst missed, the zorro and the chucha get angry (threats.js), and
 * the vacuna man shoots his revenge himself, one hen at a time, then runs.
 *
 * world.aim = { target, timer, timerFull } while he aims, world.burst =
 * { target, left, timer } while he fires (runtime only).
 */

import { GUARD, ROAD_Y, THREATS } from './data.js';
import { shot } from './escopeta.js';
import { guardGun, guardMode, guardPayday, loseHen, vacunaTakes } from './state.js';
import { enrage } from './threats.js';
import { shotAtSicarios, sicariosInReach } from './sicarios.js';

const rand = (min, max) => min + Math.random() * (max - min);
const HORIZON = 72; // a stray bullet lands no higher than the far edge of the grass

/** Which way he faces when aiming at world x `tx`: -1 left, 1 right. */
export const facing = (tx) => (tx < GUARD.x ? -1 : 1);
/** Where his rifle's muzzle is, aiming at world x `tx`: out of the tower's window, on the side he faces. */
export const muzzle = (tx) => ({ x: GUARD.x + facing(tx) * 12, y: GUARD.y - 36 });

/** Where he aims at a target: a threat's body, or the vacuna man's back. */
export function aimPoint(world, target) {
    if (target === world.vacuna) return { x: target.x, y: ROAD_Y - 9 };
    // The sicarios: the parrillero first (behind the driver), then the driver.
    if (target === world.sicarios) return { x: target.x + (target.riders === 2 ? 4 : -3), y: ROAD_Y - 12 };
    return { x: target.x, y: target.y - 4 };
}

/** A vacuna man he may shoot: refused and walking off, or (orders to shoot first) coming or at the gate. On the road, in view. */
function fairGame(world, v) {
    if (v.x <= 0) return false;
    if (v.phase === 'leaving') return !!v.refused;
    return guardMode(world.state) === 'shoot' && (v.phase === 'coming' || v.phase === 'here');
}

/** What he'd aim at now: the sicarios (as often as it takes), then the threat, then a vacuna man (fairGame). Those only once. */
function pickTarget(world) {
    if (sicariosInReach(world)) return world.sicarios;
    const t = world.threat;
    if (t && (t.phase === 'warn' || t.phase === 'hunt') && !t.guardShot) return t;
    const v = world.vacuna;
    if (v && !v.guardShot && fairGame(world, v)) return v;
    return null;
}

/** Still worth aiming at: the same threat in the yard or at the fence, or the same man, still fair game. */
function stillThere(world, target) {
    if (target === world.sicarios) return sicariosInReach(world);
    if (target === world.threat) return target.phase === 'warn' || target.phase === 'hunt';
    if (target === world.vacuna) return fairGame(world, target);
    return false;
}

/** Advance la torre: payday, the aim, the shot, and a missed vacuna man's revenge. `dt` game seconds. */
export function stepGuard(world, dt) {
    const { state } = world;
    stepShootBack(world, dt);
    const pay = guardPayday(state, dt);
    if (pay) world.events.push({ type: `guard${pay[0].toUpperCase()}${pay.slice(1)}` }); // guardPaid, guardAsleep, guardAwake
    if (!state.guard || state.guard.asleep) {
        world.aim = null;
        world.burst = null;
        return;
    }
    if (world.burst) {
        stepBurst(world, dt);
        return;
    }
    if (world.aim && !stillThere(world, world.aim.target)) world.aim = null;
    const gun = guardGun(state);
    if (!world.aim) {
        const target = pickTarget(world);
        if (!target) return;
        world.aim = { target, timer: gun.aim, timerFull: gun.aim };
        world.events.push({ type: 'guardAim', laser: !!gun.laser });
        return;
    }
    if ((world.aim.timer -= dt) > 0) return;
    const { target } = world.aim;
    world.aim = null;
    target.guardShot = true;
    world.burst = { target, left: gun.burst, timer: 0, hit: false };
    stepBurst(world, 0);
}

/** The rounds of a shot, `gap` game seconds apart, until one hits (the target is gone) or they're spent; then the target's answer if none hit. */
function stepBurst(world, dt) {
    const b = world.burst;
    if ((b.timer -= dt) > 0) return;
    // The target died between rounds (la escopeta, say): the rest stay in the magazine.
    if (!stillThere(world, b.target)) {
        world.burst = null;
        return;
    }
    const gun = guardGun(world.state);
    b.left -= 1;
    const event = fireRound(world, b.target, gun);
    if (event.hit) b.hit = true;
    if (b.left > 0 && stillThere(world, b.target)) {
        b.timer = gun.gap;
        return;
    }
    event.last = true;
    world.burst = null;
    if (!b.hit) answerMiss(world, b.target);
}

/** One round: on the target, or (the gun's `miss`) somewhere near it. Pushes 'guardShot' and returns it. */
function fireRound(world, target, gun) {
    const isVacuna = target === world.vacuna;
    const first = isVacuna && !target.refused; // shot before David said anything (orders to shoot first)
    const at = aimPoint(world, target);
    const hit = Math.random() >= gun.miss;
    let x = at.x;
    let y = at.y;
    if (!hit) {
        const a = Math.random() * Math.PI * 2;
        const d = rand(...GUARD.missBy);
        x += Math.cos(a) * d;
        y = Math.max(HORIZON, Math.min(ROAD_Y + 2, y + Math.sin(a) * d * 0.6));
    }
    const from = muzzle(at.x);
    // A hit goes into the target (as la escopeta would, but also at the gate); a miss into whatever is where it lands, never a vehicle.
    const opts = { vehicles: false, gate: true };
    const result = hit ? shot(world, target.x, isVacuna ? ROAD_Y : target.y, GUARD.radius, opts) : shot(world, x, y, GUARD.radius, opts);
    const kind = isVacuna ? 'vacuna' : target.kind;
    if (kind === 'sicarios') shotAtSicarios(world);
    const event = { type: 'guardShot', ...result, from, hit, target: kind, first, x, y, last: false };
    world.events.push(event);
    return event;
}

/** Every round missed: the target answers, if a stray bullet didn't get it anyway. */
function answerMiss(world, target) {
    if (target === world.vacuna) {
        target.phase = 'shooting';
        target.shots = vacunaTakes(world.state);
        target.timer = 0;
        target.hit = 0;
        world.revenge = null; // he does it himself, now
    } else if (world.threat === target) enrage(world, target);
}

/** A missed vacuna man stands on the road shooting hens in the open, one every GUARD.backEvery game seconds, then runs. */
function stepShootBack(world, dt) {
    const v = world.vacuna;
    if (v?.phase !== 'shooting') return;
    if ((v.timer -= dt) > 0) return;
    v.timer = GUARD.backEvery;
    const { state } = world;
    const open = state.hens > 1 && v.shots > 0 ? world.hens.filter((h) => h.mode !== 'inside') : [];
    if (!open.length) {
        v.phase = 'leaving';
        v.flip = true;
        v.run = true;
        world.events.push({ type: 'vacunaFled', hens: v.hit });
        return;
    }
    const hen = open[Math.floor(Math.random() * open.length)];
    const i = world.hens.indexOf(hen);
    world.hens.splice(i, 1);
    loseHen(state, i, hen.x);
    world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
    v.shots -= 1;
    v.hit += 1;
    world.events.push({ type: 'vacunaShot', from: { x: v.x + (hen.x < v.x ? -6 : 6), y: ROAD_Y - 9 }, x: hen.x, y: hen.y - 4 });
}
