/*
 * The Egg Finca — la escopeta: one aimed shot per visit at whatever comes for
 * the farm, and the police when a shot goes into the neighbour. No DOM: main.js
 * puts the button up and turns a tap into fire().
 *
 * A shot lands up to ESCOPETA.spread px off the tap and hits every body within
 * ESCOPETA.radius px of where it lands (a body is a box over its feet): the
 * threat dies and the next one waits longer, a refused vacuna man stops being
 * a problem, hens die, and the neighbour runs off and sends the police.
 */

import { ESCOPETA, ROAD_Y, THREATS, VACUNA } from './data.js';
import { loseHen, payPolice, policeDemand, threatWait } from './state.js';

const rand = (min, max) => min + Math.random() * (max - min);

// Half-width and height of a body, over its feet.
const BOX = { hen: [4, 9], fox: [7, 9], chucha: [7, 6], person: [4, 16] };
// Where the police stand: next to la vacuna's spot at the gate.
const POLICE_X = VACUNA.gateX + 12;

/** True if a shot landing at (ix, iy) hits a body with its feet at (x, y). */
function hits(ix, iy, x, y, [halfW, h]) {
    const dx = Math.max(0, Math.abs(ix - x) - halfW);
    const dy = iy > y ? iy - y : iy < y - h ? y - h - iy : 0;
    return Math.hypot(dx, dy) <= ESCOPETA.radius;
}

/** What can be shot at right now, not shot at yet this visit: the threat, a refused vacuna man walking off. */
export function shotTargets(world) {
    const list = [];
    const t = world.threat;
    if (t && t.phase !== 'flee' && !t.shot) list.push(t);
    const v = world.vacuna;
    if (v && v.phase === 'leaving' && v.refused && !v.shot) list.push(v);
    return list;
}

/** The shotgun button is up: the gun is bought and there's something to shoot. */
export const canShoot = (world) => world.state.escopeta && shotTargets(world).length > 0;

/**
 * Fire at (x, y) in world px (the caller checks there are shells). Uses a shell,
 * spends this visit's shot, and does what the pellets hit. Returns
 * { x, y, kill (the threat's kind, or null), vacuna, hens, neighbour (her name, or null) }.
 */
export function fire(world, x, y) {
    const { state } = world;
    state.shells -= 1;
    state.stats.shots += 1;
    for (const target of shotTargets(world)) target.shot = true;
    const angle = Math.random() * Math.PI * 2;
    const off = Math.sqrt(Math.random()) * ESCOPETA.spread;
    const ix = x + Math.cos(angle) * off;
    const iy = y + Math.sin(angle) * off;
    const result = { x: ix, y: iy, kill: null, vacuna: false, hens: 0, neighbour: null };

    const t = world.threat;
    if (t && t.phase !== 'flee' && hits(ix, iy, t.x, t.y, BOX[t.kind])) {
        world.corpses.push({ x: t.x, y: t.y, flip: t.flip, time: THREATS.corpse, kind: t.kind });
        world.threat = null;
        state.threatTimer = threatWait(state) * ESCOPETA.peace;
        result.kill = t.kind;
    }
    const v = world.vacuna;
    if (v && v.phase === 'leaving' && v.refused && hits(ix, iy, v.x, ROAD_Y, BOX.person)) {
        world.corpses.push({ x: v.x, y: ROAD_Y, flip: true, time: THREATS.corpse, kind: 'vacuna' });
        world.vacuna = null;
        world.revenge = null; // nobody left to send anyone back
        result.vacuna = true;
    }
    // From the end of the list, so the indices of the hens still to check (and their hen order) stay put.
    for (let i = world.hens.length - 1; i >= 0 && state.hens > 1; i--) {
        const hen = world.hens[i];
        if (hen.mode === 'inside' || !hits(ix, iy, hen.x, hen.y, BOX.hen)) continue;
        world.hens.splice(i, 1);
        loseHen(state, i, hen.x);
        world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
        result.hens += 1;
    }
    const buyer = state.buyer;
    if (buyer.phase !== 'away' && !buyer.hurt && hits(ix, iy, buyer.x, ROAD_Y, BOX.person)) {
        buyer.phase = 'leaving';
        buyer.hurt = true; // she runs, and stays away (world.js)
        result.neighbour = buyer.name;
        if (!world.police && !world.policeLater) world.policeLater = { timer: rand(...ESCOPETA.police.after), captain: false };
    }
    world.events.push({ type: 'shot', ...result });
    return result;
}

/**
 * The police (after a shot neighbour, or a mordida that came back): they walk
 * up to the gate, wait ESCOPETA.police.wait real seconds for an answer (main.js
 * asks), then walk off. `dt` is game seconds, `real` real seconds.
 */
export function stepPolice(world, dt, real) {
    const { state } = world;
    const later = world.policeLater;
    if (later && !world.police && (later.timer -= dt) <= 0) {
        world.policeLater = null;
        world.police = { x: -12, phase: 'coming', captain: later.captain, flip: false };
    }
    const p = world.police;
    if (!p) return;
    const step = VACUNA.walkSpeed * dt;
    if (p.phase === 'coming') {
        p.x += step;
        if (p.x < POLICE_X) return;
        p.x = POLICE_X;
        p.phase = 'here';
        p.demand = policeDemand(state, p.captain);
        p.wait = p.waitFull = ESCOPETA.police.wait;
        world.events.push({ type: 'policeHere', captain: p.captain, ...p.demand });
    } else if (p.phase === 'here') {
        if ((p.wait -= real) > 0) return;
        const paid = answerPolice(world, 'fine');
        if (paid !== null) world.events.push({ type: 'policeIgnored', paid });
    } else {
        p.flip = true;
        p.x -= step;
        if (p.x <= -12) world.police = null;
    }
}

/**
 * The player's answer to the police: 'fine' or 'bribe' (a captain takes no
 * mordida). Returns the pesos paid, or null if nobody is waiting. A mordida
 * may come back later, with the captain and a double fine.
 */
export function answerPolice(world, how) {
    const p = world.police;
    if (p?.phase !== 'here') return null;
    p.phase = 'leaving';
    if (how !== 'bribe' || p.captain) return payPolice(world.state, p.demand.fine);
    if (Math.random() < ESCOPETA.police.comeback) world.policeLater = { timer: rand(...ESCOPETA.police.back), captain: true };
    return payPolice(world.state, p.demand.bribe);
}
