/*
 * David's Chicken Farm — la escopeta: an aimed shot at anything on the farm, the
 * police when a shot goes into the neighbour, and the sister when it goes
 * into a nephew. No DOM: main.js puts the button up and turns a tap into fire().
 *
 * A shot lands up to ESCOPETA.spread px off the tap and hits every body within
 * ESCOPETA.radius px of where it lands (a body is a box over its feet): the
 * threat dies and the next one waits longer, a vacuna man on the road stops
 * being a problem, hens, pollitos, pets and nephews die, the robot breaks, a
 * vehicle on the road (the chiva, Don Chepe's tricycle, the súper's truck, the
 * plant's tanker) blows up (a fireball that hits everything near it, that
 * buyer is gone until bought again, and the police come), the neighbour
 * runs off and sends the police, and a shot inspector de sanidad brings the
 * police captain (so does a shot vegan, whose video costs la planta every
 * meat buyer), and a shot meat thief the police.
 */

import { CHANNELS, DISEASE, ESCOPETA, ROAD_Y, THREATS, VACUNA, YARD } from './data.js';
import { outbreak } from './disease.js';
import { familyDemand, loseChannel, returnMeat, loseChick, loseHen, losePet, loseWorker, payPolice, policeDemand, threatWait } from './state.js';
import { roadVisit } from './world.js';
import { rivalSpot as rivalSpotOf, shootRival } from './gallera.js';
import { hitSicarios } from './sicarios.js';
import { camionetaBlown, countDead, messengerShot } from './oficina.js';

const rand = (min, max) => min + Math.random() * (max - min);

// Half-width and height of a body, over its feet.
const BOX = { gallinazo: [8, 6], hen: [4, 9], fox: [7, 9], chucha: [7, 6], person: [4, 16], robot: [6, 15], chick: [4, 8], dog: [7, 11], cat: [6, 8], gallo: [5, 13], sicarios: [11, 20], chiva: [30, 34], tienda: [13, 23], super: [24, 27], liquido: [27, 27], carniceria: [15, 22], frigorifico: [25, 27], lavado: [21, 22] };
// Where the police stand: next to la vacuna's spot at the gate. The sister stands on its other side.
const POLICE_X = VACUNA.gateX + 12;
const FAMILY_X = VACUNA.gateX - 12;
// The vehicles' wheels, at the bottom of the scene.
const BUS_Y = ROAD_Y + 2;

/** True if a blast at (ix, iy) reaching `radius` px hits a body with its feet at (x, y). */
function hits(ix, iy, x, y, [halfW, h], radius = ESCOPETA.radius) {
    const dx = Math.max(0, Math.abs(ix - x) - halfW);
    const dy = iy > y ? iy - y : iy < y - h ? y - h - iy : 0;
    return Math.hypot(dx, dy) <= radius;
}

/** The shotgun button is up: whenever the gun is bought. */
export const canShoot = (world) => world.state.escopeta;

/**
 * Fire at (x, y) in world px (the caller checks there are shells). Uses a
 * shell and does what the pellets hit; a hit vehicle blows up and its fireball
 * hits everything around it too. Returns { x, y, kill (the threat's kind, or
 * null), vacuna, inspector, veganos (how many), viral (the meat buyers lost
 * over it), ladron, hens, neighbour (her name, or null), nephews (their names),
 * gallinazo ('clean': its omen is off, 'sick': the outbreak came anyway, or absent),
 * robot, chicks, pets (their names), vehicles (the ones that blew up: { kind,
 * x, y }, kind being the channel's id) }.
 */
export function fire(world, x, y) {
    const { state } = world;
    state.shells -= 1;
    state.stats.shots += 1;
    const angle = Math.random() * Math.PI * 2;
    const off = Math.sqrt(Math.random()) * ESCOPETA.spread;
    const result = shot(world, x + Math.cos(angle) * off, y + Math.sin(angle) * off, ESCOPETA.radius);
    world.events.push({ type: 'shot', ...result });
    return result;
}

/**
 * A shot landing at (ix, iy) that hits everything within `radius` px (la
 * escopeta's, or the vigilante's bullet): what it hits, the fireballs of the
 * vehicles it blows up (one can set off the next), and who comes to the gate
 * about it (the sister, the police). Returns the same result as fire(),
 * without an event. With `vehicles: false` (Don Efraín's bullets) it passes
 * the vehicles by: blowing one up is only ever the player's own doing. With
 * `gate: true` (his bullets too) it also hits a vacuna man at the gate.
 */
export function shot(world, ix, iy, radius, { vehicles = true, gate = false } = {}) {
    const { state } = world;
    const result = { x: ix, y: iy, kill: null, vacuna: false, mensajero: false, camioneta: false, inspector: false, veganos: 0, viral: [], ladron: false, gallero: null, sicarios: null, hens: 0, neighbour: null, nephews: [], robot: false, chicks: 0, pets: [], vehicles: [] };
    strike(world, ix, iy, radius, result, vehicles, gate);
    for (let i = 0; i < result.vehicles.length; i++) strike(world, result.vehicles[i].x, result.vehicles[i].y, ESCOPETA.chiva.radius, result);
    // People dead (la abuela's tally at confession, bendiciones.js): a driver in every vehicle blown up but los sicarios' moto (counted as sicariosKilled).
    const drivers = result.vehicles.filter((v) => v.kind !== 'sicarios').length;
    state.stats.muertos += Number(result.vacuna) + Number(!!result.mensajero) + Number(result.inspector) + result.veganos + Number(result.ladron) + Number(!!result.gallero) + Number(!!result.neighbour) + result.nephews.length + drivers;
    if (result.nephews.length) mournNephews(world, result.nephews);
    // The kid on the bicycle: his letter still arrives. La oficina's camioneta: el patrón wants a word.
    if (result.mensajero) messengerShot(world, result.mensajero === 'letter');
    if (result.vehicles.some((v) => v.kind === 'lavado')) {
        camionetaBlown(state);
        result.camioneta = true;
    }
    // A shot vegan is on every phone: the meat buyers drop la planta.
    if (result.veganos) {
        for (const def of CHANNELS) {
            if (!def.meat || !state.channels[def.id]) continue;
            loseChannel(state, def.id);
            result.viral.push(def.id);
        }
    }
    // The police come once, for the worst of it. A shot official or vegan brings the captain, who takes no mordida. Dead sicarios bring nobody: un ajuste de cuentas.
    const wrecked = result.vehicles.filter((v) => v.kind !== 'sicarios' && v.kind !== 'lavado'); // nobody calls the police about la oficina's camioneta either
    if ((result.neighbour || wrecked.length || result.inspector || result.veganos || result.ladron || result.gallero) && (!world.police || world.police.phase === 'leaving')) { // a policeLater waits for the ones walking off
        if (!world.policeLater) world.policeLater = { timer: rand(...ESCOPETA.police.after), captain: false };
        if (result.ladron) world.policeLater.why = 'ladron';
        if (result.gallero) world.policeLater.why = 'gallero';
        if (wrecked.length) world.policeLater.chiva = wrecked[0].kind; // which vehicle: their line, and the bigger fine
        if (result.inspector) Object.assign(world.policeLater, { captain: true, why: 'inspector' });
        if (result.veganos) Object.assign(world.policeLater, { captain: true, why: 'vegano' });
    }
    return result;
}

/** Everything a blast at (ix, iy) reaching `radius` px hits, added to `result`. */
function strike(world, ix, iy, radius, result, vehicles = true, gate = false) {
    const { state } = world;
    const hit = (x, y, box) => hits(ix, iy, x, y, box, radius);

    // The gallinazo circling over the farm (la escopeta's; Don Efraín doesn't shoot birds): it drops into the
    // yard, and with the cal's odds whatever it smelled goes with it; else the outbreak comes now. It already knew.
    const d = world.disease;
    if (vehicles && d?.phase === 'omen' && hit(d.x, d.y + 3, BOX.gallinazo)) {
        world.corpses.push({ x: Math.round(d.x), y: YARD.top + 14, flip: d.flip, time: THREATS.corpse, kind: 'gallinazo' });
        if (Math.random() < DISEASE.calStops) {
            world.disease = null;
            result.gallinazo = 'clean';
        } else {
            outbreak(world);
            result.gallinazo = 'sick';
        }
    }
    const t = world.threat;
    if (t && hit(t.x, t.y, BOX[t.kind])) {
        world.corpses.push({ x: t.x, y: t.y, flip: t.flip, time: THREATS.corpse, kind: t.kind });
        world.threat = null;
        state.threatTimer = threatWait(state) * ESCOPETA.peace;
        result.kill = t.kind;
    }
    const v = world.vacuna;
    // La escopeta not while he's at the gate (David is busy answering him then); Don Efraín's bullets (`gate`) do.
    if (v && (gate || v.phase !== 'here') && hit(v.x, ROAD_Y, BOX.person)) {
        world.corpses.push({ x: v.x, y: ROAD_Y, flip: true, time: THREATS.corpse, kind: 'vacuna' });
        world.vacuna = null;
        world.revenge = null; // nobody left to send anyone back
        result.vacuna = true;
        countDead(state); // la oficina keeps count (late in the game)
    }
    // La oficina's messenger on his bicycle.
    const kid = world.mensajero;
    if (kid && hit(kid.x, ROAD_Y, BOX.person)) {
        world.corpses.push({ x: kid.x, y: ROAD_Y, flip: kid.flip, time: THREATS.corpse, kind: 'mensajero' });
        world.mensajero = null;
        result.mensajero = kid.phase === 'coming' ? 'letter' : 'empty'; // on his way home he has already delivered
    }
    // El inspector de sanidad on the road (not while he waits for an answer, as with la vacuna).
    const insp = world.inspector;
    if (insp && (gate || insp.phase !== 'here') && hit(insp.x, ROAD_Y, BOX.person)) {
        world.corpses.push({ x: insp.x, y: ROAD_Y, flip: insp.flip, time: THREATS.corpse, kind: 'inspector' });
        world.inspector = null;
        world.inspectorLater = null; // nobody tells his jefe about the mordida now
        result.inspector = true;
    }
    // A meat thief: down where he was, and his sack back in the cold room.
    const thief = world.ladron;
    if (thief && hit(thief.x, thief.y, BOX.person)) {
        if (thief.sack?.count) returnMeat(state, thief.sack);
        world.corpses.push({ x: thief.x, y: thief.y, flip: thief.flip, time: THREATS.corpse, kind: 'ladron' });
        world.ladron = null;
        result.ladron = true;
    }
    // A rival gallero at la gallera, at the pit or on his way to the cages: dead where he stood, and he goes home no more.
    const spot = state.gallera?.rival && rivalSpotOf(state);
    if (spot && hit(spot.x, spot.y, BOX.person)) {
        const dead = shootRival(state);
        world.corpses.push({ x: dead.x, y: dead.y, flip: spot.phase === 'pour', time: THREATS.corpse, kind: 'gallero' });
        result.gallero = dead.gallero;
    }
    // Los sicarios' moto: a bullet kills a rider (the parrillero first); la escopeta (`vehicles`) hits the tank, and it goes up with both.
    const moto = world.sicarios;
    if (moto && hit(moto.x, ROAD_Y, BOX.sicarios)) {
        const mx = moto.x;
        result.sicarios = hitSicarios(world, vehicles);
        if (vehicles) result.vehicles.push({ kind: 'sicarios', x: mx, y: BUS_Y - 8 });
    }
    // The vegans at the corral: the one hit dies, the others run.
    const vg = world.veganos;
    if (vg) {
        for (const m of [...vg.members]) {
            const x = vg.x + m.dx;
            if (!hit(x, ROAD_Y, BOX.person)) continue;
            vg.members.splice(vg.members.indexOf(m), 1);
            world.corpses.push({ x, y: ROAD_Y, flip: vg.flip, time: THREATS.corpse, kind: `vegano${m.look}` });
            result.veganos += 1;
        }
        if (result.veganos) Object.assign(vg, { phase: 'leaving', run: true, flip: false });
        if (!vg.members.length) world.veganos = null;
    }
    // From the end of the list, so the indices of the hens still to check (and their hen order) stay put.
    for (let i = world.hens.length - 1; i >= 0 && state.hens > 1; i--) {
        const hen = world.hens[i];
        if (hen.mode === 'inside' || !hit(hen.x, hen.y, BOX.hen)) continue;
        world.hens.splice(i, 1);
        loseHen(state, i, hen.x);
        world.corpses.push({ x: hen.x, y: hen.y, flip: hen.flip, time: THREATS.corpse });
        result.hens += 1;
    }
    for (let i = world.chicks.length - 1; i >= 0; i--) {
        const chick = world.chicks[i];
        if (!hit(chick.x, chick.y, BOX.chick)) continue;
        world.chicks.splice(i, 1);
        loseChick(state);
        world.corpses.push({ x: chick.x, y: chick.y, flip: chick.flip, time: THREATS.corpse, kind: 'chick' });
        result.chicks += 1;
    }
    for (let i = world.pets.length - 1; i >= 0; i--) {
        const pet = world.pets[i];
        if (!hit(pet.x, pet.y, BOX[pet.kind])) continue;
        world.pets.splice(i, 1);
        result.pets.push(losePet(state, pet.kind));
        world.corpses.push({ x: pet.x, y: pet.y, flip: pet.flip, time: THREATS.corpse, kind: pet.kind });
    }
    const buyer = state.buyer;
    if (buyer.phase !== 'away' && !buyer.hurt && hit(buyer.x, ROAD_Y, BOX.person)) {
        buyer.phase = 'leaving';
        buyer.hurt = true; // she runs, and stays away (world.js)
        result.neighbour = buyer.name;
    }
    // Helpers: a nephew dies (and his mother will come), the robot breaks.
    for (let i = world.workers.length - 1; i >= 0; i--) {
        const w = world.workers[i];
        const robot = w.id === 'robot';
        if ((robot && state.robotBroken) || !hit(w.x, w.y, BOX[robot ? 'robot' : 'person'])) continue;
        if (robot) {
            state.robotBroken = true;
            w.mode = 'idle';
            w.target = null;
            result.robot = true;
            continue;
        }
        world.workers.splice(i, 1);
        loseWorker(state, w.id);
        world.corpses.push({ x: w.x, y: w.y, flip: w.flip, time: THREATS.corpse, kind: w.sprite });
        result.nephews.push(w.name);
    }
    if (!vehicles) return;
    // A vehicle on the road: it goes up, leaves a burning wreck, and that buyer is gone.
    const blowUp = (kind, x) => {
        loseChannel(state, kind);
        world.wrecks.push({ kind, x, time: ESCOPETA.chiva.wreck });
        result.vehicles.push({ kind, x, y: BUS_Y - Math.round(BOX[kind][1] * 0.4) });
    };
    const bus = world.chiva;
    if (bus && hit(bus.x, BUS_Y, BOX.chiva)) {
        world.chiva = null;
        blowUp('chiva', bus.x);
    }
    for (const def of CHANNELS) {
        const visit = def.visit && state.channels[def.id] && roadVisit(world, def);
        if (visit && hit(visit.x, BUS_Y, BOX[def.id])) blowUp(def.id, visit.x);
    }
}

/** The wrecks burn on the road, then are towed away. `dt` is game seconds. */
export function stepWreck(world, dt) {
    for (const w of world.wrecks) w.time -= dt;
    world.wrecks = world.wrecks.filter((w) => w.time > 0);
}

/**
 * The sister, after a shot nephew: she walks up to the gate, wants money for
 * the funeral (main.js asks), and after ESCOPETA.family.wait real seconds
 * without an answer takes more herself. `dt` is game seconds, `real` real seconds.
 */
export function stepFamily(world, dt, real) {
    const later = world.familyLater;
    if (later && !world.family && (later.timer -= dt) <= 0) {
        world.familyLater = null;
        world.family = { x: -12, phase: 'coming', names: later.names, colecta: !!later.colecta, flip: false };
    }
    const f = world.family;
    if (!f) return;
    const step = VACUNA.walkSpeed * dt;
    if (f.phase === 'coming') {
        f.x += step;
        if (f.x < FAMILY_X) return;
        f.x = FAMILY_X;
        f.phase = 'here';
        f.demand = Math.ceil((familyDemand(world.state, f.names.length) * (f.colecta ? ESCOPETA.family.colecta : 1)) / 1_000) * 1_000;
        f.wait = f.waitFull = ESCOPETA.family.wait;
        world.events.push({ type: 'familyHere', names: f.names, demand: f.demand, colecta: f.colecta });
    } else if (f.phase === 'here') {
        if ((f.wait -= real) > 0) return;
        const took = answerFamily(world, false);
        if (took !== null) world.events.push({ type: 'familyTook', pesos: took, colecta: f.colecta });
    } else {
        f.flip = true;
        f.x -= step;
        if (f.x <= -12) world.family = null;
    }
}

/**
 * A nephew died: his mother comes ESCOPETA.family.after game seconds later
 * (with the others, if she's already on her way). `colecta`: the sicarios
 * shot him, not David; she only asks for a colecta toward the funeral, and
 * leaves with nothing if he won't give. A death by David's own hand makes
 * it a demand again.
 */
export function mournNephews(world, names, colecta = false) {
    const visit = world.family?.phase === 'coming' ? world.family : world.familyLater;
    if (visit) {
        visit.names.push(...names);
        visit.colecta = !!visit.colecta && colecta;
    } else world.familyLater = { timer: rand(...ESCOPETA.family.after), names: [...names], colecta };
}

/** Pay the funeral (true) or not (false: she takes `refuse` × as much; for a colecta, nothing). Returns the pesos gone, or null if she isn't waiting. */
export function answerFamily(world, pay) {
    const f = world.family;
    if (f?.phase !== 'here') return null;
    f.phase = 'leaving';
    const { state } = world;
    if (!pay && f.colecta) return 0;
    const paid = Math.min(state.pesos, pay ? f.demand : Math.round((f.demand * ESCOPETA.family.refuse) / 1_000) * 1_000);
    state.pesos -= paid;
    return paid;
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
        world.police = { x: -12, phase: 'coming', captain: later.captain, chiva: later.chiva || false, why: later.why || null, flip: false }; // chiva: the blown-up vehicle's kind (true in older saves: the chiva); why: what was shot, for the police's line ('inspector', 'vegano', 'ladron')
    }
    const p = world.police;
    if (!p) return;
    const step = VACUNA.walkSpeed * dt;
    if (p.phase === 'coming') {
        p.x += step;
        if (p.x < POLICE_X) return;
        p.x = POLICE_X;
        p.phase = 'here';
        p.demand = policeDemand(state, p.captain, p.chiva ? ESCOPETA.chiva.fine : 1);
        p.wait = p.waitFull = ESCOPETA.police.wait;
        world.events.push({ type: 'policeHere', captain: p.captain, chiva: p.chiva, why: p.why, ...p.demand });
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
