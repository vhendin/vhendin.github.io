/*
 * David's Chicken Farm — offline progress. Time away from the farm (a closed tab,
 * or a tab in the background where the game loop doesn't run) is caught up
 * in one go when the player comes back.
 *
 * It's a coarse simulation of the saved state in 1 s steps, with no hens or
 * workers walking about: hens lay at their usual rate, only helpers pick up
 * eggs from the yard (at their measured pick rate), roll-out trays are
 * emptied by the conveyor belt or by helpers, and only the automated sales happen
 * (the sales channels, and the sobrino at the gate if he has the perk).
 * Eggs nobody picks up go bad, and so do basket eggs left past their shelf life. Hens don't age while away (they only get old while the farm is played), but the old ones lay slower. Feed, the feed order, fiado and the
 * supermarket's fines follow the same rules as in the live game. Boosts
 * stand still: they neither turn up nor run out, and none of them helps.
 *
 * Threats come as live (the same timer and defences), but mildly: nobody
 * taps them, the fox takes at most THREATS.offlineHens hens per absence, and
 * the chucha eats from the roll-out trays and the basket. La vacuna comes on
 * its timer too, and the family pays him, once per absence at most.
 * Disease comes on its timer: nobody limes the coops or culls, and an
 * outbreak takes DISEASE.offline of the unvaccinated hens, once per absence;
 * the vet keeps up her rounds.
 * La planta works through the hens in its corral, and the meat buyers come
 * as usual; nobody sends it hens, and old hens don't come of age while away.
 * Its threats come on their timers, each at most once per absence: the
 * family pays a failed inspection's fine (a seal already on runs out), the
 * vegans free the corral, a meat thief takes his sack (unless the
 * Candado stops him), and the power goes out (the Planta eléctrica runs on
 * diesel; without it la planta stops and its cold room spoils, as live).
 * La abuela keeps sewing pillows (and the hens keep being plucked, if they are).
 * La gallera rests: its gallos heal, no rival comes, and one waiting goes
 * home once his time is up (galleraAway); a fight in the pit ends live.
 * Los muchachos guard the farm and take their cut on their clock; their jefe's
 * offer waits at the gate for David's return.
 *
 * An absence longer than OFFLINE.reportAfter is David's vacation: the
 * helpers slack (OFFLINE.work) and he spends whatever the farm made beyond
 * its costs on the trip (all but OFFLINE.keep), so a vacation about breaks
 * even. Part of the price of the hens lost while away (OFFLINE.rebuy) stays
 * in the cash first, as far as the surplus goes. Automation keeps the farm
 * afloat, and only being there makes it grow.
 */

import { AREA_W, CHANNELS, DISEASE, EGG, HEN, NEIGHBOUR, OFFLINE, THREATS } from './data.js';
import { galleraAway } from './gallera.js';
import { sicariosAway } from './sicarios.js';
import { stepMuchachos } from './muchachos.js';
import { TASER_MISS, tickTaser } from './taser.js';
import {
    candadoStops, carneUp, inspectorSaw, startApagon, diseaseDue, freeCorral, meatStolen, stealMeat, inspectorDemand, inspectorFails, loseSickHen, payInspector, plantaThreatDue, processPlanta, tickPlanta, stepDown, rebuyCost, vaccinatedHens, vetRound, ageBasket, ageMemorials, basketCap, chuchaEats, foxKills, loseHen, payVacuna, rollStopper, threatDue, vacunaDemand, vacunaDue, buyerWants, coopRest, deliverFeed, feedPerSecond, henFactor, henRate, housing, oldHens, putEggs, returnEggs, sellToBuyer, sellToChannel, takeEggs, trayCap, workerDef, workerStats,
} from './state.js';

/** Eggs per second the hired helpers pick up, phone breaks and perks included. */
export function pickRate(state) {
    return state.workers.reduce((sum, id) => {
        if (id === 'robot' && state.robotBroken) return sum; // shot, waiting for repair
        const def = workerDef(id);
        const stats = workerStats(state, id);
        // Faster walking helps less than it sounds: picking an egg up takes as long as ever.
        const speed = 1 + (stats.speed / def.speed - 1) / 2;
        let working = 1;
        if (def.phone) {
            const work = (def.work[0] + def.work[1]) / 2;
            working = work / (work + ((def.phone[0] + def.phone[1]) / 2) * stats.phone);
        }
        // Measured: about half a helper's time is the stop to pick up, and a balde about doubles a stop's haul.
        const pick = 1 / (1 - 0.5 * (1 - stats.pick));
        const scoop = stats.scoop ? 2 : 1;
        return sum + def.pickRate * speed * working * pick * scoop;
    }, 0);
}

/** Seconds between two visits of the neighbour: the wait, the walk both ways and her stay. */
const VISIT = (NEIGHBOUR.every[0] + NEIGHBOUR.every[1]) / 2 + (2 * NEIGHBOUR.gateX) / NEIGHBOUR.walkSpeed;

/**
 * Run `seconds` of time away on `state` (only the first OFFLINE.maxHours count).
 * Returns what happened: { away, seconds, vacation, laid, collected, sold, earned, meat, meatEarned, almohadas, almohadaEarned, spent, spoiled, fines, seized, hungry, killed, eaten, stopped, vacuna, inspector, freed, stolen, sicarios, apagon, diesel, sick, muchachos, rebuy, net }
 * (`away` is the real absence, `seconds` the part that was simulated, `earned`
 * the pesos from egg sales, `meatEarned` from la planta's pieces (`meat`) and
 * `almohadaEarned` from la abuela's pillows (`almohadas`), `net`
 * the change in pesos from all of it: sales, the trip, fines, la vacuna, the inspector, feed deliveries).
 * `live` names what the live world already has under way (a hidden tab's
 * `threat`, `vacuna` and `chiva`, or a reload's waiting vacuna man): those
 * aren't sent again on top.
 */
export function catchUp(state, seconds, live = {}) {
    const total = Math.floor(Math.min(seconds, OFFLINE.maxHours * 3600));
    const vacation = seconds >= OFFLINE.reportAfter;
    const report = { away: seconds, seconds: total, vacation, laid: 0, collected: 0, sold: 0, earned: 0, meat: 0, meatEarned: 0, almohadas: 0, almohadaEarned: 0, spent: 0, spoiled: 0, fines: 0, seized: 0, hungry: false, killed: 0, eaten: 0, stopped: 0, vacuna: 0, inspector: 0, freed: 0, stolen: 0, sicarios: 0, apagon: 0, diesel: 0, sick: 0, muchachos: 0, rebuy: 0, net: 0 };
    const once = new Set(); // la planta's threats that came already: each comes once per absence
    if (total < 1) return report;
    state.stats.away += seconds; // for tuning: the time away, past the cap too
    // Boosts stand still while you're away: set aside, so no sale runs on aguardiente.
    const boosts = state.boosts.on;
    state.boosts.on = {};
    const pesosBefore = state.pesos;
    const earnedBefore = state.stats.earned;
    const soldBefore = state.stats.sold;
    const meatBefore = state.stats.meat;
    const meatEarnedBefore = state.stats.meatEarned;
    const lostBefore = state.stats.apagonLost;

    // Eggs already lying in the yard: whatever isn't picked up in time goes bad.
    for (const egg of state.groundEggs) egg.age = (egg.age || 0) + total;
    report.spoiled += state.groundEggs.filter((egg) => egg.age >= EGG.spoilAfter).length;
    state.groundEggs = state.groundEggs.filter((egg) => egg.age < EGG.spoilAfter);

    // Eggs per second into the yard, and into roll-out trays (worked out again when the fox changes the flock).
    let laying = 0;
    let rolling = 0;
    let old = -1;
    const layRates = () => {
        old = oldHens(state);
        const rests = state.coops.map(coopRest);
        laying = 0;
        rolling = 0;
        housing(state).forEach((home, i) => {
            if (home < 0) return;
            const rate = henRate(rests[home] * henFactor(state, i, old));
            if (trayCap(state.coops[home])) rolling += rate;
            else laying += rate;
        });
    };
    // Trays get emptied by the belt, or by helpers (a whole tray per trip).
    const trayRun = state.belt || state.workers.some((id) => id !== 'robot' || !state.robotBroken); // a shot Recogetrón stands still
    const picking = pickRate(state);
    const work = vacation ? OFFLINE.work : 1;
    const gateSeller = state.workers.some((id) => workerStats(state, id).sells);
    let laid = 0; // fractional eggs carry over between steps
    let rolled = 0;
    let picked = 0;
    let visit = VISIT;

    for (let t = 0; t < total; t++) {
        // Basket eggs past their shelf life are thrown out.
        report.spoiled += ageBasket(state, 1);
        ageMemorials(state, 1);
        if (!live.threat && threatDue(state, 1) && awayThreat(state, report)) old = -1;
        if (!live.vacuna && vacunaDue(state, 1) && !report.vacuna) report.vacuna = payVacuna(state, vacunaDemand(state));
        vetRound(state, 1);
        if (diseaseDue(state, 1) && !report.sick && awayDisease(state, report)) old = -1;
        if (oldHens(state) !== old) layRates();

        // Feed, with the agropecuaria's deliveries.
        state.feed = Math.max(0, state.feed - feedPerSecond(state));
        deliverFeed(state);
        if (state.feed <= 0) report.hungry = true;

        const fed = state.feed > 0 ? 1 : HEN.forageRate;
        laid += laying * fed;
        rolled += rolling * fed;
        let newEggs = Math.floor(laid);
        const rollEggs = Math.floor(rolled);
        laid -= newEggs;
        rolled -= rollEggs;
        report.laid += newEggs + rollEggs;

        // Roll-out eggs go into the trays; what doesn't fit rolls into the yard.
        newEggs += fillTrays(state, rollEggs);
        if (trayRun) emptyTrays(state, work, report);

        // Helpers pick up what they can (less while David is away), while there's room in the basket; the rest goes bad.
        picked = Math.min(picked + picking * work, newEggs * work + 1);
        const take = Math.min(Math.floor(picked), newEggs, basketCap(state) - state.eggs);
        picked -= take;
        putEggs(state, take);
        report.collected += take;
        report.spoiled += newEggs - take;

        // The sobrino sells to the neighbour when she comes by.
        if (gateSeller && --visit <= 0) {
            visit = VISIT;
            state.buyer.phase = 'here';
            state.buyer.want = buyerWants(state);
            holdBack(state, () => sellToBuyer(state));
        }

        if (state.planta) awayPlanta(state, report, once);
        if (state.sicarios) {
            const sicarios = sicariosAway(state, once);
            report.stopped += sicarios.stopped;
            report.sicarios += sicarios.killed;
            if (sicarios.killed) old = -1;
        }
        processPlanta(state, 1);
        const pillows = stepDown(state, 1);
        report.almohadas += pillows.count;
        report.almohadaEarned += pillows.pesos;
        stepChannels(state, report, live);
        tickTaser(state, 1); // a sulking pet comes out, a zapped Recogetrón breaks
        // Los muchachos come by for their cut while he's away too.
        const muchachos = stepMuchachos(state, 1);
        if (muchachos?.type === 'muchachosCut') report.muchachos += muchachos.pesos;
    }

    galleraAway(state, total);
    state.buyer.phase = 'away';
    state.buyer.timer = Math.min(state.buyer.timer, NEIGHBOUR.every[0]);
    state.buyer.x = -12;
    state.buyer.hurt = false; // a neighbour la escopeta hit has got over it
    state.stats.laid += report.laid;
    report.sold = state.stats.sold - soldBefore;
    report.meat = state.stats.meat - meatBefore;
    report.meatEarned = state.stats.meatEarned - meatEarnedBefore;
    report.apagon = state.stats.apagonLost - lostBefore;
    report.earned = state.stats.earned - earnedBefore - report.meatEarned - report.almohadaEarned;
    if (vacation) {
        // The surplus after feed, fines and la vacuna (nothing if the farm lost pesos): first part of the price
        // of the hens lost while away stays in the cash, then the rest goes on the trip, rounded down to 100.
        const surplus = Math.max(0, state.pesos - pesosBefore);
        report.rebuy = Math.min(surplus, Math.round(rebuyCost(state, report.killed + report.sick + report.sicarios) * OFFLINE.rebuy));
        report.spent = Math.max(0, Math.floor(((surplus - report.rebuy) * (1 - OFFLINE.keep)) / 100) * 100);
        state.pesos -= report.spent;
    }
    report.net = state.pesos - pesosBefore;
    state.boosts.on = boosts;
    return report;
}

/**
 * A threat while away: stopped by the defences, or the fox kills a few hens
 * (at most THREATS.offlineHens per absence, never the last one), or the
 * chucha eats from the trays and then the basket. Returns true if hens died.
 */
function awayThreat(state, report) {
    const trays = state.coops.reduce((sum, c) => sum + (c.tray || 0), 0);
    const kind = state.eggs + trays > 0 && Math.random() < 0.5 ? 'chucha' : 'fox';
    const stopper = rollStopper(state, kind);
    if (stopper && !(stopper.taser && Math.random() < TASER_MISS)) { // a boy's zap that went wrong lets it in
        report.stopped += 1;
        return false;
    }
    if (kind === 'fox') {
        const kills = Math.min(foxKills(state), THREATS.offlineHens - report.killed, state.hens - 1);
        for (let k = 0; k < kills; k++) loseHen(state, Math.floor(Math.random() * state.hens), 20 + Math.random() * (state.areas.length * AREA_W - 40));
        report.killed += Math.max(0, kills);
        return kills > 0;
    }
    const want = chuchaEats(state);
    let left = want;
    for (const coop of state.coops) {
        const ate = Math.min(coop.tray || 0, left);
        coop.tray = (coop.tray || 0) - ate;
        left -= ate;
    }
    left -= takeEggs(state, left).reduce((sum, b) => sum + b.n, 0);
    report.eaten += want - left;
    state.stats.eaten += want - left;
    return false;
}

/**
 * One second of la planta's threats while away, each once per absence at
 * most (`once`: the ones that came): the seal runs out, the family pays a
 * failed inspection, the vegans free the corral, a meat thief takes his
 * sack (the Candado may stop him: that counts as stopped), and the power goes.
 */
function awayPlanta(state, report, once) {
    tickPlanta(state, 1);
    const due = (kind) => plantaThreatDue(state, kind, 1) && !once.has(kind) && once.add(kind);
    if (due('inspector') && !state.planta.sealed) {
        if (inspectorFails(state)) report.inspector = payInspector(state, inspectorDemand(state).fine);
        inspectorSaw(state, carneUp(state));
    }
    if (due('veganos')) report.freed = freeCorral(state);
    if (due('apagon') && !(state.planta.apagon > 0)) report.diesel = startApagon(state).diesel;
    if (due('ladron')) {
        if (candadoStops(state)) {
            report.stopped += 1;
            return;
        }
        const sack = stealMeat(state);
        meatStolen(state, sack);
        report.stolen = sack.count;
    }
}

/** An outbreak while away: DISEASE.offline of the unvaccinated hens die (never the last one). Returns true if any did. */
function awayDisease(state, report) {
    const open = state.hens - vaccinatedHens(state);
    const dead = Math.min(state.hens - 1, Math.round(open * DISEASE.offline));
    for (let k = 0; k < dead; k++) loseSickHen(state, Math.floor(Math.random() * state.hens), 20 + Math.random() * (state.areas.length * AREA_W - 40));
    report.sick += Math.max(0, dead);
    return dead > 0;
}

/** Put `count` eggs into the roll-out trays, in coop order. Returns the eggs that didn't fit. */
function fillTrays(state, count) {
    for (const coop of state.coops) {
        const room = trayCap(coop) - (coop.tray || 0);
        if (room <= 0 || count <= 0) continue;
        const put = Math.min(room, count);
        coop.tray = (coop.tray || 0) + put;
        count -= put;
    }
    return count;
}

/** Empty the trays into the basket. Away, only `work` of the eggs make it: the rest get dropped. */
function emptyTrays(state, work, report) {
    for (const coop of state.coops) {
        if (!coop.tray) continue;
        const room = basketCap(state) - state.eggs;
        const taken = Math.min(coop.tray, Math.floor(room / work));
        const kept = Math.min(room, Math.round(taken * work));
        if (taken <= 0) break;
        coop.tray -= taken;
        putEggs(state, kept);
        report.collected += kept;
        report.spoiled += taken - kept;
    }
}

/** One second of the sales channels: pickups when due, and fiado coming due. */
function stepChannels(state, report, live) {
    for (const def of CHANNELS) {
        const channel = state.channels[def.id];
        if (!channel) continue;
        if (channel.owed) {
            for (const debt of channel.owed) {
                debt.timer -= 1;
                if (debt.timer <= 0 && !debt.bad) {
                    state.pesos += debt.pesos;
                    state.stats.earned += debt.pesos;
                }
            }
            channel.owed = channel.owed.filter((debt) => debt.timer > 0);
        }
        if (!channel.on || (def.id === 'chiva' && live.chiva)) continue; // the live bus on the road sells when it leaves
        channel.timer -= 1;
        if (channel.timer <= 0) {
            channel.timer += def.every;
            const sell = () => sellToChannel(state, def.id);
            // The plant keeps the other pickups aside on its own; everyone else leaves the contract's eggs (meat buyers take no eggs).
            const sale = def.penalty || def.surplus || def.meat ? sell() : holdBack(state, sell);
            // A Fiscalía raid on la oficina's camioneta gets its own row, apart from the súper's fines.
            if (sale.seized) report.seized += sale.seized;
            else report.fines += sale.fine;
        }
    }
}

/**
 * Run a sale with the supermarket's next order kept out of the basket. Away,
 * David can't pause the other buyers, so the family keeps the contract's eggs
 * aside and only sells what's left over.
 */
function holdBack(state, sell) {
    const contract = CHANNELS.find((def) => def.penalty && state.channels[def.id]?.on);
    const held = takeEggs(state, contract ? contract.take : 0);
    const result = sell();
    returnEggs(state, held);
    return result;
}
