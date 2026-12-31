/*
 * David's Chicken Farm — DOM interface around the farm scene: top bar, David's
 * portrait dock with speech bubble, sell button, shop and the intro dialog.
 * The scene (canvas) is mounted into `sceneHost` by main.js.
 */

import { ADDONS, AREAS, BASKETS, BELT, BENDICIONES, BOOSTS, CHANNELS, COOP_LEVELS, DEFENCES, EGG, ESCOPETA, FEED_ORDER, GALLERA, GUARD, INCUBATOR, NEIGHBOUR, OLD_HENS, PERKS, PLANTA, RULETA, SHOP, TEXT, WORKERS } from './data.js';
import { darkness } from './darkness.js';
import { currentGoal, goalProgress } from './goals.js';
import { davidQuip } from './quips.js';
import { betBlock, canGuard, cuidadorBlock, guardCandidate, espuelaBlock, fighter, galleraBlock, galleraDef, galloBlock, galloCost, guardGallo, hasEspuela, nextGallera, restedIn, winChance, winnings } from './gallera.js';
import {
    addonCost, boostDef, boostOn, defenceBlock, vaccinatedHens, guardGun, guardWage, nextGun, stopChance, basketCap, basketLife, eggsRottingSoon, beltBlock, trayCap, channelBlock, coopCost, coopSellValue, sellBlock, guardMode, deliveryCost, feedCost, feedSacks, coopRest, coopRoom, eggsPerSecond, feedPerSecond, henCost, housedHens, housing,
    almohadasOpen, candadoBlock, carneCaught, carneUp, generadorBlock, powerOut, engordeCost, engordeOpen, hasArea, nextPlanta, pieceWorth, plantaBlock, plantaDef, plantaQueue, sendableHens,
    fiadoOwed, freeSpins, repairCost, shellCost, ruletaOpen, incubatorDef, leavingHens, nextIncubator, pendingChicks, nextArea, nextBasket, oldHens, pastureBonus, sancochoPay, totalCapacity, upgradeBlock, upgradeCost, workerBlock, workerCost, workerCount, workerTitle,
} from './state.js';

/* ---------- number formatting (Spanish long scale) ---------- */

const SCALES = [
    [1e21, 'mil trillones'],
    [1e18, 'trillones'],
    [1e15, 'mil billones'],
    [1e12, 'billones'],
    [1e9, 'mil millones'],
    [1e6, 'millones'],
];

/** 12500 → "12.500"; 2_500_000 → "2,5 millones"; 1e12 → "1 billón". */
export function formatNumber(n) {
    n = Math.floor(n);
    if (Math.abs(n) < 1e6) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    for (const [value, name] of SCALES) {
        if (Math.abs(n) < value) continue;
        const x = n / value;
        const digits = x < 10 ? 2 : x < 100 ? 1 : 0;
        const num = (Math.floor(x * 10 ** digits) / 10 ** digits).toString().replace('.', ',');
        // "1 millón", "1 billón" — the singular only exists for the plain scales.
        const unit = num === '1' && !name.startsWith('mil ') ? name.replace('ones', 'ón') : name;
        return `${num} ${unit}`;
    }
    return String(n);
}

export const formatPesos = (n) => `$${formatNumber(n)}`;

/** Short scale names for the top bar, where a phone has no room for "mil millones". */
const SHORT = [[1e21, 'mil T'], [1e18, 'T'], [1e15, 'mil B'], [1e12, 'B'], [1e9, 'mil M'], [1e6, 'M']];

/**
 * For the top bar: 123_456 → "123.456"; 12_345_678 → "12,3 M"; 1,2e9 → "1,2 mil M".
 * Below a million the full number is as short as any abbreviation ("999.999" vs "999 mil").
 */
export function formatShort(n) {
    n = Math.floor(n);
    if (Math.abs(n) < 1e6) return formatNumber(n);
    const [value, name] = SHORT.find(([v]) => Math.abs(n) >= v);
    const x = n / value;
    const digits = x < 10 ? 2 : x < 100 ? 1 : 0;
    return `${(Math.floor(x * 10 ** digits) / 10 ** digits).toString().replace('.', ',')} ${name}`;
}

/** Game seconds as a real-time countdown at the current game speed: 75 at ×1 → "1:15". */
function clock(seconds, speed = 1) {
    const t = Math.max(0, Math.ceil(seconds / speed));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/* ---------- helpers ---------- */

function el(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
}

/**
 * David's `frame` worn down to `wear` (darkness.js): 'idle' → 'idle3'. The
 * 'happy' mood (a bubble's, a tip's) is his idle face, and a frame he hasn't
 * got falls back to it too: a card that can't draw its face never opens, and
 * the farm would stay frozen behind it.
 */
function worn(sprites, frame, wear) {
    const face = frame === 'happy' ? 'idle' : frame;
    return sprites.david[`${face}${wear || ''}`] || sprites.david[face] || sprites.david[`idle${wear || ''}`];
}

/** Head-and-torso crop of a David frame (worn down to `wear`), drawn into `canvas`. */
function drawPortrait(canvas, sprites, frame, wear = 0) {
    const img = worn(sprites, frame, wear);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, img.width, canvas.height, 0, 0, img.width, canvas.height);
}

// La ruleta rusa's table, in pixels (scaled up by CSS).
const RUSA_W = 120;
const RUSA_H = 72;

function portraitCanvas() {
    const canvas = el('canvas', 'portrait');
    canvas.width = 32;
    canvas.height = 28;
    return canvas;
}

/* ---------- the interface ---------- */

export function createUI(root, state, sprites, actions) {
    // Top bar: money, basket, feed, hens / coop seats.
    const bar = el('header', 'topbar');
    const pesos = stat(bar, '💰', 'Colombian pesos', 'COP');
    const eggs = stat(bar, '🥚', 'Eggs in the basket / room in the basket');
    const feed = stat(bar, '🌽', 'Feed (raciones)');
    const hens = stat(bar, '🐔', 'Hens / seats in coops');
    // Las Bendiciones de la Abuela, from the second farm on (bendiciones.js).
    const blessings = stat(bar, '🙏', '');
    blessings.parentElement.hidden = true;
    const rate = el('div', 'rate');
    bar.append(rate);

    const layout = el('div', 'layout');
    const farm = el('div', 'farm');
    const sceneHost = el('div', 'scene-host');
    // Sell button: who's at the gate and what they want (the neighbour comes and goes).
    const sellBtn = el('button', 'btn btn-primary sell');
    sellBtn.type = 'button';
    const sellMain = el('span', 'sell-main');
    const sellSub = el('span', 'sell-sub');
    sellBtn.append(sellMain, sellSub);
    sellBtn.addEventListener('click', actions.sell);
    // Running boosts, then the next pickups: every active channel's countdown, soonest first.
    const pickups = el('ul', 'pickups');
    pickups.setAttribute('aria-label', 'Next pickups');
    // David's current goal (goals.js): tap it and he says it again, and where to buy it lights up (goalTarget).
    const goalBtn = el('button', 'goal');
    goalBtn.type = 'button';
    const goalText = el('span', 'goal-text');
    const goalMeta = el('span', 'goal-meta');
    goalBtn.append(el('span', 'goal-icon', '🎯'), goalText, goalMeta);
    goalBtn.addEventListener('click', () => {
        const goal = currentGoal(state);
        if (!goal) return;
        const where = goalTarget(goal);
        say(where?.text ? `${TEXT.goalNew(goal.text)} ${where.text}` : TEXT.goalNew(goal.text), 'happy', 7000);
        if (where?.node) highlight(where.node);
    });
    farm.append(sceneHost, sellBtn, pickups, goalBtn);

    // The shop: one tab per kind of purchase. Rows are built into their tab's panel.
    const shop = el('aside', 'shop card');
    const tabBar = el('div', 'shop-tabs');
    tabBar.setAttribute('role', 'tablist');
    shop.append(el('h2', '', 'The shop'), tabBar);
    const tabs = [
        { id: 'granja', label: 'Farm' },
        { id: 'ventas', label: 'Sales' },
        { id: 'ayudantes', label: 'Helpers' },
        { id: 'defensa', label: 'Defence' },
    ].map((tab) => {
        const btn = el('button', 'shop-tab', tab.label);
        btn.type = 'button';
        btn.id = `tab-${tab.id}`;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-controls', `panel-${tab.id}`);
        btn.addEventListener('click', () => {
            // Tabs stuck under the top bar (a phone, scrolled down the shop): show the new tab from its first row.
            const stuck = tabBar.getBoundingClientRect().top <= parseFloat(getComputedStyle(tabBar).top) + 1;
            selectTab(tab.id);
            if (stuck) window.scrollBy(0, panel.getBoundingClientRect().top - tabBar.getBoundingClientRect().bottom);
        });
        const panel = el('div', 'shop-panel');
        panel.id = `panel-${tab.id}`;
        panel.dataset.tab = tab.id;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', btn.id);
        tabBar.append(btn);
        shop.append(panel);
        return { ...tab, btn, panel, seen: null };
    });
    const tabPanel = (id) => tabs.find((tab) => tab.id === id).panel;
    let activeTab = 'granja';
    function selectTab(id) {
        activeTab = id;
        for (const tab of tabs) {
            const on = tab.id === id;
            tab.btn.classList.toggle('on', on);
            tab.btn.setAttribute('aria-selected', String(on));
            tab.panel.hidden = !on;
            if (on) tab.btn.classList.remove('new');
        }
    }
    selectTab(activeTab);
    const items = [
        {
            ...SHOP.hen,
            meta: () => {
                const waiting = state.hens - housedHens(state);
                const old = oldHens(state);
                return `${state.hens} hens${old ? ` (${old} old)` : ''} · ${waiting ? `${waiting} waiting for a seat` : 'all have a seat'}`;
            },
            price: () => henCost(state),
            buy: actions.buyHen,
        },
        {
            ...SHOP.coop,
            meta: () => {
                const coops = `${state.coops.length} ${state.coops.length === 1 ? 'coop' : 'coops'}`;
                if (coopRoom(state) > 0) return `${coops} · room for ${coopRoom(state)} more`;
                // Full: the next area with coop slots, if there's one left to buy.
                const area = AREAS.find((a) => a.slots.length && !a.soon && !hasArea(state, a.id));
                return `${coops} · ${area ? TEXT.coopNeeds.room(area.name) : TEXT.coopNeeds.full}`;
            },
            price: () => coopCost(state),
            blocked: () => (coopRoom(state) <= 0 ? 'Locked' : ''),
            buy: actions.buyCoop,
        },
        {
            ...SHOP.feed,
            meta: () => {
                const sacks = feedSacks(state);
                return `${formatNumber(state.feed)} raciones left · ${formatNumber(Math.ceil(feedPerSecond(state) * 60))} per minute · up to ${sacks} ${sacks === 1 ? 'sack' : 'sacks'}`;
            },
            // What a tap buys now: the full order, or as many sacks as the pesos cover (one sack at least).
            price: () => Math.min(feedCost(state), Math.max(1, Math.floor(state.pesos / SHOP.feed.cost)) * SHOP.feed.cost),
            buy: actions.buyFeed,
        },
        {
            ...FEED_ORDER,
            meta: () => {
                const order = state.feedOrder;
                if (!order) return 'Delivers when less than a minute of feed is left';
                return order.on ? `On · next delivery ${formatPesos(deliveryCost(state))}` : 'Paused';
            },
            price: () => FEED_ORDER.cost,
            label: () => (state.feedOrder ? (state.feedOrder.on ? 'Pause' : 'Resume') : ''),
            buy: () => (state.feedOrder ? actions.toggleFeedOrder() : actions.buyFeedOrder()),
        },
        {
            name: '',
            desc: '',
            dynamic: () => nextArea(state),
            meta: () => 'New area, to the right of the farm',
            price: () => nextArea(state)?.cost ?? 0,
            buy: actions.buyArea,
        },
        {
            // La planta de beneficio (shown once El Potrero is bought), until it's built: then its next levels are in its panel.
            name: '',
            desc: '',
            visible: () => hasArea(state, PLANTA.needsArea) && !state.planta,
            dynamic: () => nextPlanta(state),
            meta: () => plantaBlock(state),
            price: () => nextPlanta(state)?.cost ?? 0,
            buy: actions.buyPlanta,
        },
        {
            // La gallera (shown once El Monte is bought), until it's built: then its next levels are in its panel.
            name: '',
            desc: '',
            visible: () => hasArea(state, GALLERA.needsArea) && !state.gallera,
            dynamic: () => nextGallera(state),
            meta: () => galleraBlock(state),
            price: () => nextGallera(state)?.cost ?? 0,
            buy: actions.buyGallera,
        },
    ].map((item) => shopRow(tabPanel('granja'), item));

    // Sales channels: buy once, then pause/resume with the same button.
    const channelRows = CHANNELS.map((def) => shopRow(tabPanel('ventas'), {
        ...def,
        // The meat buyers show once El Potrero is bought; la oficina's camioneta only comes with the deal.
        visible: def.oficina ? () => !!state.channels[def.id] : def.meat ? () => hasArea(state, PLANTA.needsArea) || !!state.channels[def.id] : undefined,
        meta: () => {
            const channel = state.channels[def.id];
            const deal = def.meat ? `Up to ${formatNumber(def.take)} pieces, at what they're worth` : `${formatPesos(def.price)} per egg`;
            if (!channel) return [deal, channelBlock(state, def)].filter(Boolean).join(' · ');
            const owed = channel.owed?.length ? ` · ${formatPesos(fiadoOwed(state))} on fiado` : '';
            if (!channel.on) return `Paused${owed}`;
            const next = def.id === 'chiva' && channel.timer <= 0 ? 'on the road now' : `next pickup in ${clock(channel.timer, state.speed)}`;
            return `${deal} · ${next}${owed}`;
        },
        price: () => def.cost,
        blocked: () => (!state.channels[def.id] && channelBlock(state, def) ? 'Locked' : ''),
        label: () => (state.channels[def.id] ? (state.channels[def.id].on ? 'Pause' : 'Resume') : ''),
        buy: () => (state.channels[def.id] ? actions.toggleChannel(def.id) : actions.buyChannel(def.id)),
    }));
    items.push(...channelRows);

    // Helpers: hire workers. A hired worker with perks (the sobrino, the Recogetrón) gets a button
    // to his panel, where the perks are, as when he's tapped on the farm.
    // The primos can be hired up to `max` times; the sobrino's perks count for them too.
    const helpers = tabPanel('ayudantes');
    const workerRows = {};
    // A shot Recogetrón: his row (and his panel) offer the repair.
    const broken = (id) => id === 'robot' && state.robotBroken && state.workers.includes('robot');
    const helperRows = WORKERS.map((worker) => {
        const perks = PERKS.filter((perk) => perk.worker === worker.id);
        return (workerRows[worker.id] = shopRow(helpers, {
            ...worker,
            meta: () => {
                if (broken(worker.id)) return `${TEXT.escopeta.broken} ${TEXT.escopeta.repair}: ${formatPesos(repairCost())}`;
                const block = workerBlock(state, worker.id);
                if (block && block !== 'hired') return block;
                if (block === 'hired' && perks.length) return TEXT.perks.count(perks.filter((perk) => state.perks.includes(perk.id)).length, perks.length);
                const count = workerCount(state, worker.id);
                if (!worker.max || !count) return '';
                return count < worker.max ? `${count}/${worker.max} hired · next: ${worker.names[count]}` : `${count}/${worker.max} hired`;
            },
            price: () => (broken(worker.id) ? repairCost() : workerCost(state, worker.id)),
            blocked: () => {
                if (broken(worker.id)) return '';
                const block = workerBlock(state, worker.id);
                return block === 'hired' ? '✓ Hired' : block ? 'Locked' : '';
            },
            label: () => (perks.length && state.workers.includes(worker.id) && !broken(worker.id) ? TEXT.perks.open : null),
            buy: () => {
                if (broken(worker.id)) return actions.repairRobot();
                if (state.workers.includes(worker.id) && perks.length) return openWorker(worker.id);
                actions.hire(worker.id);
            },
        }));
    });
    const beltRow = shopRow(helpers, {
        ...BELT,
        meta: () => (state.belt ? 'Carrying every roll-out tray to the basket' : beltBlock(state) || 'For coops with Nidos de rodillo'),
        price: () => BELT.cost,
        blocked: () => (state.belt ? '✓ Installed' : beltBlock(state) ? 'Locked' : ''),
        buy: actions.buyBelt,
    });
    items.push(...helperRows, beltRow);

    // Defences: their tab shows once threats have started (the flock reached THREATS.minHens).
    const threatsOn = () => state.threatTimer !== null;
    const defenceRows = DEFENCES.map((def) => shopRow(tabPanel('defensa'), {
        ...def,
        // The ones against la vacuna show once he's been to the gate; the vacunación once the gallinazo has.
        visible: def.threat === 'vacuna' || def.threat === 'disease' || def.threat === 'sicarios' ? () => state.tips.includes(def.threat) || state.defences.includes(def.id) : undefined,
        meta: () => {
            const block = defenceBlock(state, def);
            const now = def.id === 'camaras' ? `After a no, ${Math.round(def.cut * 100)}% of the hens go`
                : def.id === 'palanca' ? `A call at the gate: ${Math.round(def.fee * 100)}% of his demand · he picks up ${Math.round((1 - def.miami) * 100)}% of the time`
                    : def.id === 'policias' ? `Over the yard they crawl, and the parrillero misses ${Math.round(def.miss * 10)} in 10`
                    : def.id === 'parrillero' ? `The checkpoint stops ${Math.round(def.stop * 10)} motos in 10${state.stats.retenes ? ` · stopped so far: ${state.stats.retenes}` : ''}`
                    : def.id === 'vacunacion' ? (state.defences.includes(def.id) ? `Vaccinated: ${vaccinatedHens(state)} of ${state.hens} hens · new ones ${formatPesos(def.perHen)} each` : `The whole flock now · new hens ${formatPesos(def.perHen)} each`)
                    : `${def.threat === 'fox' ? 'Foxes' : 'Chuchas'} stopped now: ${Math.round(stopChance(state, def.threat) * 100)}%`;
            return block && block !== 'owned' ? block : now;
        },
        price: () => def.cost,
        blocked: () => {
            const block = defenceBlock(state, def);
            return block === 'owned' ? '✓ Owned' : block ? 'Locked' : '';
        },
        buy: () => actions.buyDefence(def.id),
    }));
    items.push(...defenceRows);
    // La escopeta, then its shells once it's bought.
    items.push(shopRow(tabPanel('defensa'), {
        name: TEXT.escopeta.name,
        desc: TEXT.escopeta.desc,
        meta: () => (state.escopeta ? `Shells: ${state.shells}` : 'Aim it yourself: one shot per visit'),
        price: () => ESCOPETA.cost,
        blocked: () => (state.escopeta ? '✓ Owned' : ''),
        buy: actions.buyEscopeta,
    }), shopRow(tabPanel('defensa'), {
        name: '',
        desc: '',
        dynamic: () => (state.escopeta ? { name: TEXT.escopeta.shells(ESCOPETA.shells), desc: TEXT.escopeta.shellsDesc(state.shells) } : null),
        meta: () => '',
        price: () => shellCost(state),
        buy: actions.buyShells,
    }), shopRow(tabPanel('defensa'), {
        ...GUARD,
        meta: () => {
            const wage = formatPesos(guardWage(state));
            if (!state.guard) return TEXT.guard.meta(wage, gunLine(guardGun(state)));
            return `${state.guard.asleep ? TEXT.guard.asleep(wage) : TEXT.guard.meta(wage, gunLine(guardGun(state)))} · ${TEXT.guard.orders.meta(guardMode(state))}`;
        },
        price: () => GUARD.cost,
        // Hired: the button opens the tower's panel, for his orders.
        label: () => (state.guard ? TEXT.guard.ordersBtn : null),
        buy: () => (state.guard ? actions.openTower() : actions.buyGuard()),
    }));

    // Under the coop row, one button per thing on the farm with a panel (same as tapping it there):
    // every coop, la planta and la gallera once built (the basket and la incubadora have their own rows). Their upgrades are in the panels.
    const coopList = el('div', 'coop-list');
    const coopChips = el('div', 'coop-chips');
    const chip = (open) => {
        const btn = el('button', 'coop-chip');
        btn.type = 'button';
        btn.addEventListener('click', open);
        return btn;
    };
    const plantaChip = chip(() => openPlanta());
    const galleraChip = chip(() => openGallera());
    coopList.append(coopChips, plantaChip, galleraChip);
    items[1].row.after(coopList);

    // The basket (canasta → cuarto frío) on its own row under the coops: what it holds, and opens its panel.
    const basketRow = shopRow(tabPanel('granja'), {
        name: '',
        desc: '',
        dynamic: () => BASKETS[state.basket],
        meta: () => {
            const next = nextBasket(state);
            return [TEXT.basketInfo(formatNumber(Math.floor(state.eggs)), formatNumber(basketCap(state)), basketLife(state) / 60), next ? `Next: ${next.name}, ${formatPesos(next.cost)}` : ''].filter(Boolean).join(' · ');
        },
        price: () => 0,
        label: () => TEXT.panelOpen,
        buy: () => openBasket(),
    });
    items.push(basketRow);
    coopList.after(basketRow.row);
    let coopButtons = '';
    function updateCoopList() {
        plantaChip.hidden = !state.planta;
        if (state.planta) setText(plantaChip, `${plantaDef(state).name} ›`);
        galleraChip.hidden = !state.gallera;
        if (state.gallera) setText(galleraChip, `${galleraDef(state).name} ›`);
        const key = state.coops.map((c) => c.level).join();
        if (key === coopButtons) return;
        coopButtons = key;
        coopChips.replaceChildren(...state.coops.map((coop, i) => {
            const btn = chip(() => openCoop(i));
            btn.textContent = `${i + 1}. ${COOP_LEVELS[coop.level].name} ›`;
            return btn;
        }));
    }

    // Old hens, right under the hen row: retire them or make sancocho, all at once.
    const flockRow = el('div', 'shop-item flock');
    const flockText = el('div', 'shop-text');
    const flockMeta = el('p', 'meta');
    flockText.append(el('h3', '', OLD_HENS.name), el('p', 'desc', OLD_HENS.desc), flockMeta);
    const flockBtns = el('div', 'flock-btns');
    const retireBtn = el('button', 'btn price', 'Retire');
    const potBtn = el('button', 'btn price');
    for (const btn of [retireBtn, potBtn]) btn.type = 'button';
    // The row pops in when the first hen gets old and pushes the shop down: a
    // tap meant for the row below shouldn't land on these, so they wait a second.
    let flockShownAt = 0;
    const settled = () => performance.now() - flockShownAt > 1000;
    retireBtn.addEventListener('click', () => settled() && actions.retireHens());
    potBtn.addEventListener('click', () => settled() && actions.sancocho());
    flockBtns.append(retireBtn, potBtn);
    flockRow.append(flockText, flockBtns);
    items[0].row.after(flockRow);

    // La incubadora, under the old hens (shown once there are old hens): buys the first one, then
    // shows what it's doing and opens its panel, where its next levels are.
    const incubatorRow = shopRow(tabPanel('granja'), {
        name: '',
        desc: '',
        visible: () => !!(oldHens(state) || state.retired || state.incubator),
        dynamic: () => incubatorDef(state) || nextIncubator(state),
        meta: () => {
            if (!state.incubator) return 'Pollitos from basket eggs, for the old hens\' seats';
            const next = nextIncubator(state);
            return [incubatorInfo(), next ? `Next: ${next.name}, ${formatPesos(next.cost)}` : ''].filter(Boolean).join(' · ');
        },
        price: () => nextIncubator(state)?.cost ?? 0,
        label: () => (state.incubator ? TEXT.panelOpen : null),
        buy: () => (state.incubator ? openIncubator() : actions.buyIncubator()),
    });
    /** What la incubadora is doing, for its panel. */
    function incubatorInfo() {
        const inc = state.incubator;
        const old = oldHens(state);
        const chicks = pendingChicks(state);
        return [
            inc.eggs ? `${inc.eggs} eggs hatching (${clock(inc.timer, state.speed)})` : old > chicks ? 'Waiting for basket eggs' : 'Resting: no old hens to replace',
            chicks ? `${chicks} ${chicks === 1 ? 'pollito' : 'pollitos'} growing` : '',
            old ? `${old} old ${old === 1 ? 'hen' : 'hens'}` : '',
        ].filter(Boolean).join(' · ');
    }
    items.push(incubatorRow);
    flockRow.after(incubatorRow.row);
    function updateFlock() {
        const old = oldHens(state);
        const hidden = !old && !state.retired;
        if (flockRow.hidden && !hidden) flockShownAt = performance.now();
        flockRow.hidden = hidden;
        if (hidden) return;
        const leaving = leavingHens(state);
        const bonus = Math.round(pastureBonus(state) * 1000) / 10;
        setText(flockMeta, [
            old ? `${old} old ${old === 1 ? 'hen' : 'hens'}` : 'No old hens',
            old > leaving ? 'David keeps the last one' : '',
            state.retired ? `${formatNumber(state.retired)} in the pasture: +${String(bonus).replace('.', ',')}% laying` : '',
        ].filter(Boolean).join(' · '));
        retireBtn.disabled = !leaving;
        setText(potBtn, leaving ? `🍲 ${formatPesos(sancochoPay(state))}` : '🍲 Soup');
        potBtn.disabled = !leaving;
    }

    layout.append(farm, shop);

    const footer = el('footer', 'footer');
    footer.innerHTML = '<a href="?sprites">Sprites</a>';

    root.append(bar, layout, footer);
    // The top bar's and the farm's heights (the bar wraps on a narrow phone): on a phone held
    // upright the farm sticks under the bar, and the shop tabs stick under both.
    const rootStyle = document.documentElement.style;
    new ResizeObserver(() => rootStyle.setProperty('--bar-h', `${bar.offsetHeight}px`)).observe(bar);
    new ResizeObserver(() => rootStyle.setProperty('--scene-h', `${sceneHost.offsetHeight}px`)).observe(sceneHost);

    /* ---------- David's dock (portrait + speech bubble, top-left of the scene) ---------- */

    const dock = el('div', 'dock');
    const portrait = portraitCanvas();
    const bubble = el('div', 'bubble');
    bubble.hidden = true;
    const face = el('button', 'face');
    face.type = 'button';
    face.setAttribute('aria-label', 'Talk to David');
    face.append(portrait);
    dock.append(face, bubble);
    sceneHost.append(dock);

    // Game speed: ×1 → ×2 → ×4. Faster time also means eggs on the ground go bad faster.
    const speedBtn = el('button', 'speed');
    speedBtn.type = 'button';
    speedBtn.setAttribute('aria-label', 'Game speed');
    speedBtn.addEventListener('click', actions.cycleSpeed);
    // Pause: the farm freezes (no laying, no visitors, no threats, no timers) until resumed.
    const pauseBtn = el('button', 'pause');
    pauseBtn.type = 'button';
    pauseBtn.addEventListener('click', actions.togglePause);
    // La ruleta (from the first threat on): a dot on it while a free spin waits.
    const ruletaBtn = el('button', 'ruleta-btn', '🎡');
    ruletaBtn.type = 'button';
    ruletaBtn.setAttribute('aria-label', 'La ruleta');
    ruletaBtn.hidden = true;
    ruletaBtn.addEventListener('click', actions.openRuleta);
    // La escopeta, once bought: the gun and how many shells are left. Tap it, then tap where to shoot.
    const shootBtn = el('button', 'shoot-btn');
    shootBtn.type = 'button';
    shootBtn.hidden = true;
    const gun = el('canvas', 'shoot-gun');
    gun.width = sprites.shotgun.idle.width;
    gun.height = sprites.shotgun.idle.height;
    gun.getContext('2d').drawImage(sprites.shotgun.idle, 0, 0);
    const shootText = el('span', 'shoot-count');
    shootBtn.append(gun, shootText);
    shootBtn.addEventListener('click', actions.shoot);
    const timeBtns = el('div', 'time-btns');
    timeBtns.append(shootBtn, ruletaBtn, pauseBtn, speedBtn);
    sceneHost.append(timeBtns);
    const pauseMenu = createPauseMenu();

    let message = null; // { mood, until }
    let saidAt = -Infinity; // performance.now() David last spoke
    let baseMood = 'happy';
    let shownFrame = '';

    face.addEventListener('click', () => {
        if (!bubble.hidden) return hideBubble();
        say(davidQuip(state));
    });
    bubble.addEventListener('click', hideBubble);

    /** David says something; `mood` changes his face while the bubble is open. */
    function say(text, mood = 'happy', ms = 4500) {
        // Mourning isn't cut short by chatter: a sad message stays until it times out.
        if (message?.mood === 'sad' && mood !== 'sad' && performance.now() < message.until) return;
        bubble.textContent = text;
        bubble.hidden = false;
        message = { mood, until: performance.now() + ms };
        saidAt = performance.now();
    }

    /** Real milliseconds since David last said anything. */
    const sinceSaid = () => performance.now() - saidAt;

    /** Close the bubble if it still says `text` (and not something newer). */
    function unsay(text) {
        if (!bubble.hidden && bubble.textContent === text) hideBubble();
    }

    function hideBubble() {
        bubble.hidden = true;
        message = null;
    }

    function animateFace(time) {
        if (message && time > message.until) hideBubble();
        const mood = message?.mood ?? baseMood;
        // Happy David blinks now and then (worn right down, he stares); other moods hold their face.
        const wear = darkness(state);
        const frame = `${mood === 'happy' ? (time % 3200 < 140 ? 'blink' : 'idle') : mood}${wear || ''}`;
        if (frame !== shownFrame) {
            drawPortrait(portrait, sprites, frame);
            shownFrame = frame;
        }
    }

    /* ---------- per-frame refresh (cheap: only touches changed text) ---------- */

    function update(time, { worried, paused, shoot = 'off', muted = false, music = true }) {
        baseMood = worried ? 'worried' : 'happy';
        animateFace(time);
        setText(pesos, `$${formatShort(state.pesos)}`);
        setText(eggs, formatShort(state.eggs));
        setText(eggs.of, `/${formatShort(basketCap(state))}`);
        eggs.parentElement.classList.toggle('warn', state.eggs >= basketCap(state));
        const rotting = eggsRottingSoon(state);
        eggs.parentElement.classList.toggle('rotting', rotting > 0);
        const title = rotting ? `${formatNumber(rotting)} eggs in the basket go bad within a minute` : 'Eggs in the basket / room in the basket';
        if (eggs.parentElement.title !== title) eggs.parentElement.title = title;
        setText(feed, formatShort(state.feed));
        feed.parentElement.classList.toggle('warn', state.feed < 10);
        setText(hens, formatShort(state.hens));
        setText(hens.of, `/${formatShort(totalCapacity(state))}`);
        hens.parentElement.classList.toggle('warn', housedHens(state) < state.hens);
        setText(rate, `${eggsPerSecond(state).toFixed(2).replace('.', ',')} eggs/s`);
        const blessed = state.bendiciones.n;
        blessings.parentElement.hidden = !blessed;
        if (blessed) {
            setText(blessings, formatNumber(blessed));
            const title = TEXT.bendiciones.chip(blessed, Math.round(blessed * BENDICIONES.each * 100));
            if (blessings.parentElement.title !== title) blessings.parentElement.title = title;
        }
        updateSell();
        updatePickups();
        setText(pauseBtn, paused ? '▶' : '⏸');
        pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
        pauseBtn.classList.toggle('on', !!paused);
        pauseMenu.show(!!paused, muted, music);
        setText(speedBtn, `⏩ ×${state.speed}`);
        speedBtn.classList.toggle('fast', state.speed > 1);
        shootBtn.hidden = shoot === 'off' || paused;
        shootBtn.classList.toggle('aiming', shoot === 'aiming');
        setText(shootText, String(state.shells));
        shootBtn.setAttribute('aria-label', shoot === 'aiming' ? 'Aiming: tap the farm to shoot, or here to put the gun away' : `La escopeta, ${state.shells} shells`);
        ruletaBtn.hidden = !ruletaOpen(state);
        if (!ruletaBtn.hidden) ruletaBtn.classList.toggle('free', freeSpins(state) > 0);
        for (const row of items) row.update();
        updateFlock();
        updateTabs();
        updateGoal();
        updateCoopList();
        panel?.update();
    }

    /**
     * Show the Defence tab once threats start, and put a dot on a tab that got
     * a row the player hasn't seen (a perk after hiring, a new area, Defence
     * opening). Rows already there when the page loads count as seen.
     */
    function updateTabs() {
        const defensa = tabs[3];
        defensa.btn.hidden = !threatsOn();
        if (defensa.btn.hidden && activeTab === 'defensa') selectTab('granja');
        for (const tab of tabs) {
            const shown = [...tab.panel.children].filter((row) => row.classList.contains('shop-item') && !row.hidden && !tab.btn.hidden);
            if (!tab.seen) {
                tab.seen = new Set(shown);
                continue;
            }
            for (const row of shown) {
                if (tab.seen.has(row)) continue;
                tab.seen.add(row);
                if (tab.id !== activeTab) tab.btn.classList.add('new');
            }
        }
    }

    function updateGoal() {
        const goal = currentGoal(state);
        goalBtn.hidden = !goal || !state.goalOpen;
        if (goalBtn.hidden) return;
        const progress = goalProgress(state, goal);
        setText(goalText, goal.text);
        setText(goalMeta, `${progress ? `${formatNumber(Math.min(progress[0], progress[1]))}/${formatNumber(progress[1])} · ` : ''}+${formatPesos(goal.reward)}`);
    }

    function updateSell() {
        const { buyer } = state;
        let main;
        let sub;
        const here = buyer.phase === 'here';
        if (here) {
            const count = Math.min(state.eggs, buyer.want);
            main = count > 0
                ? `Sell ${formatNumber(count)} eggs · ${formatPesos(Math.round(count * EGG.price * (boostOn(state, 'aguardiente') ? boostDef('aguardiente').price : 1)))} COP`
                : `${buyer.name} wants eggs · basket empty`;
            sub = `${buyer.name} wants ${formatNumber(buyer.want)} · leaves in ${clock(buyer.timer, state.speed)}`;
        } else if (buyer.phase === 'coming') {
            main = `${buyer.name} is coming…`;
            sub = 'Up the road, with an empty bag';
        } else {
            main = 'Nobody at the gate';
            sub = buyer.phase === 'away'
                ? `A neighbour comes soon (~${clock(buyer.timer + NEIGHBOUR.gateX / NEIGHBOUR.walkSpeed, state.speed)})`
                : `${buyer.name} is walking home`;
        }
        setText(sellMain, main);
        setText(sellSub, sub);
        sellBtn.classList.toggle('empty', !here || state.eggs === 0);
        sellBtn.classList.toggle('ready', here && state.eggs > 0);
    }

    /**
     * One line per active channel: name, eggs it takes, countdown. The chiva's
     * countdown runs to when it drives off loaded. The supermarket
     * line turns red when the basket can't fill the order.
     */
    const pickupRows = new Map();
    function updatePickups() {
        const due = CHANNELS.filter((def) => state.channels[def.id]?.on).map((def) => {
            let seconds = state.channels[def.id].timer;
            if (def.id === 'chiva') seconds = Math.max(0, seconds) + (def.stopX + 40) / def.speed + def.stopFor; // drive in, load
            return { def, seconds };
        }).sort((a, b) => a.seconds - b.seconds);
        updateBoostRows();
        pickups.hidden = due.length === 0 && boostRows.size === 0;
        for (const [id, row] of pickupRows) if (!due.some((d) => d.def.id === id)) { row.li.remove(); pickupRows.delete(id); }
        for (const { def, seconds } of due) {
            let row = pickupRows.get(def.id);
            if (!row) {
                row = { li: el('li', 'pickup'), name: el('span', 'pickup-name', def.short), what: el('span', 'pickup-what'), time: el('span', 'pickup-time') };
                row.li.append(row.name, row.what, row.time);
                pickupRows.set(def.id, row);
            }
            pickups.append(row.li); // re-appending keeps the list in countdown order
            const short = def.penalty ? Math.max(0, def.take - state.eggs) : 0;
            setText(row.what, def.meat ? `up to ${formatNumber(def.take)} 🍗` : short
                ? `${formatNumber(def.take)} eggs · fine ${formatPesos(short * def.penalty)}`
                : def.penalty ? `${formatNumber(def.take)} eggs` : `up to ${formatNumber(def.take)} eggs`);
            // The chiva's timer stops at zero while the bus is on the road.
            setText(row.time, def.id === 'chiva' && state.channels.chiva.timer <= 0 ? 'on the road' : clock(seconds, state.speed));
            row.li.classList.toggle('short', short > 0);
        }
    }

    /** One yellow line per running boost, above the pickups: what it does and how long it has left. */
    const boostRows = new Map();
    const BOOST_WHAT = { tinto: 'helpers ×2', vallenato: 'laying ×2', aguardiente: 'prices ×1,5' };
    function updateBoostRows() {
        for (const [id, row] of boostRows) if (!boostOn(state, id)) { row.li.remove(); boostRows.delete(id); }
        for (const def of BOOSTS.kinds) {
            if (!boostOn(state, def.id)) continue;
            let row = boostRows.get(def.id);
            if (!row) {
                row = { li: el('li', 'pickup boost'), time: el('span', 'pickup-time') };
                row.li.append(el('span', 'pickup-name', `${def.icon} ${def.name}`), el('span', 'pickup-what', BOOST_WHAT[def.id]), row.time);
                boostRows.set(def.id, row);
                pickups.prepend(row.li);
            }
            setText(row.time, clock(state.boosts.on[def.id], state.speed));
        }
    }

    /** A top-bar stat. `value.of` is a small "/total" after the value (empty if unused). */
    function stat(parent, icon, title, unit = '') {
        const box = el('div', 'stat');
        box.title = title;
        box.append(el('span', 'icon', icon));
        const value = el('span', 'value', '0');
        value.of = el('span', 'of', '');
        box.append(value, value.of);
        if (unit) box.append(el('span', 'unit', unit));
        parent.append(box);
        return value;
    }

    function shopRow(parent, item) {
        const row = el('div', 'shop-item');
        const text = el('div', 'shop-text');
        const name = el('h3', '', item.name);
        const desc = el('p', 'desc', item.desc);
        const meta = el('p', 'meta');
        text.append(name, desc, meta);
        const btn = el('button', 'btn price');
        btn.type = 'button';
        btn.addEventListener('click', () => item.buy());
        // A row shrunk to one line (bought, nothing left to do): its name shows the description again.
        name.addEventListener('click', () => {
            if (row.classList.contains('done')) row.classList.toggle('open');
        });
        row.append(text, btn);
        parent.append(row);
        return {
            row,
            update() {
                if (item.visible) {
                    row.hidden = !item.visible();
                    if (row.hidden) return;
                }
                if (item.dynamic) {
                    const def = item.dynamic();
                    row.hidden = !def;
                    if (!def) return;
                    setText(name, def.name);
                    setText(desc, def.desc);
                }
                setText(meta, item.meta());
                meta.hidden = !meta.textContent;
                // An owned thing with its own button (pause/resume) instead of a price.
                const label = item.label?.();
                btn.classList.toggle('toggle', !!label);
                if (label) {
                    setText(btn, label);
                    btn.disabled = false;
                    row.classList.add('owned');
                    row.classList.remove('done');
                    return;
                }
                const blocked = item.blocked?.() || '';
                const price = item.price();
                setText(btn, blocked || formatPesos(price));
                btn.disabled = !!blocked || state.pesos < price;
                // Bought for good: shown as one short line (and, in the shop, below what's still for sale).
                const owned = blocked.startsWith('✓');
                row.classList.toggle('owned', owned);
                row.classList.toggle('done', owned);
            },
        };
    }

    /* ---------- panels: what a tap on the farm opens (a coop, the tower, la planta, a worker, la incubadora, the basket) ---------- */

    let panel = null; // the one open: { update, close }

    /** Draw `img` into a panel's picture, `scale`× its size. */
    function drawPic(pic, img, scale = 3) {
        pic.width = img.width;
        pic.height = img.height;
        pic.style.width = `${img.width * scale}px`;
        const ctx = pic.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        return ctx;
    }

    /**
     * A panel: ✕, a picture, a title and a line of info over `rows`, which go to
     * two columns where there's room once there are more than four of them.
     * `build({ pic, title, info, rows })` fills it and returns its update();
     * an update returning false closes the panel (the thing is gone).
     */
    function openPanel(build) {
        panel?.close();
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card coop-panel');
        const close = el('button', 'close', '✕');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close');
        const pic = el('canvas', 'coop-pic');
        const title = el('h2');
        const info = el('p', 'meta');
        const rows = el('div', 'panel-rows');
        card.append(close, pic, title, info, rows);
        const refresh = build({ pic, title, info, rows });

        backdrop.append(card);
        document.body.append(backdrop);
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) me.close(); });
        close.addEventListener('click', () => me.close());
        const onKey = (e) => { if (e.key !== 'Escape') return; e.stopPropagation(); me.close(); }; // only closes it: no pause behind it
        document.addEventListener('keydown', onKey);

        const me = {
            update() {
                if (refresh() === false) return me.close();
                const shown = [...rows.children].filter((row) => row.classList.contains('shop-item') && !row.hidden).length;
                card.classList.toggle('wide', shown > 4);
            },
            close() {
                document.removeEventListener('keydown', onKey);
                backdrop.remove();
                if (panel === me) panel = null;
            },
        };
        panel = me;
        me.update();
        close.focus();
    }

    /* A coop: its upgrade, its add-ons, and selling it. */
    function openCoop(i) {
        const coop = state.coops[i];
        openPanel(({ pic, title, info, rows }) => {
            const upgradeRow = shopRow(rows, {
                name: '',
                desc: '',
                // A galpón in a small slot: where the big slots are.
                meta: () => {
                    if (upgradeBlock(state, i) !== 'Needs a big slot') return '';
                    const area = AREAS.find((a) => a.slots.some((slot) => slot[2]));
                    return hasArea(state, area.id) ? TEXT.coopNeeds.bigSlotOwned(area.name) : TEXT.coopNeeds.bigSlot(area.name);
                },
                price: () => upgradeCost(state, i),
                blocked: () => {
                    const block = upgradeBlock(state, i);
                    return block === 'Needs a big slot' ? 'Locked' : block;
                },
                buy: () => actions.upgradeCoop(i),
            });
            upgradeRow.row.classList.add('lead');
            const upgradeName = upgradeRow.row.querySelector('h3');
            const upgradeDesc = upgradeRow.row.querySelector('.desc');
            rows.append(el('h3', 'addons-title', 'Add-ons'));
            const addonRows = ADDONS.map((addon) => shopRow(rows, {
                ...addon,
                meta: () => (coop.level < (addon.minLevel || 0) ? `Needs a better coop: upgrade to a ${COOP_LEVELS[addon.minLevel].name} first` : ''),
                price: () => addonCost(coop, addon),
                blocked: () => (coop.addons.includes(addon.id) ? '✓ Owned' : coop.level < (addon.minLevel || 0) ? 'Locked' : ''),
                buy: () => actions.buyAddon(i, addon.id),
            }));
            // Sell it: pays part of what it's worth, through David's question.
            const sellRow = el('div', 'shop-item coop-sell lead');
            const sellText = el('div', 'shop-text');
            const sellDesc = el('p', 'desc');
            sellText.append(el('h3', '', TEXT.sellCoop.name), sellDesc);
            const sellBtn = el('button', 'btn price');
            sellBtn.type = 'button';
            sellBtn.addEventListener('click', () => actions.sellCoop(i));
            sellRow.append(sellText, sellBtn);
            rows.append(sellRow);

            let drawnLevel = -1;
            return () => {
                if (state.coops[i] !== coop) return false;
                const level = COOP_LEVELS[coop.level];
                if (drawnLevel !== coop.level) {
                    drawnLevel = coop.level;
                    drawPic(pic, sprites[level.sprite].idle);
                }
                setText(title, `${level.name} · level ${coop.level + 1}`);
                const living = housing(state).filter((h) => h === i).length;
                const tray = trayCap(coop) ? ` · tray ${coop.tray || 0}/${trayCap(coop)}` : '';
                setText(info, `${living}/${level.cap} hens · laying ×${coopRest(coop).toFixed(2).replace('.', ',')}${tray}`);
                const next = COOP_LEVELS[coop.level + 1];
                setText(upgradeName, next ? `Upgrade: ${next.name}` : 'Fully upgraded');
                setText(upgradeDesc, next
                    ? `Holds ${next.cap} hens, laying ×${next.rest.toFixed(2).replace('.', ',')} before add-ons.${next.big ? ' Only fits a big slot.' : ''}`
                    : 'This is as fancy as a chicken house gets. For now.');
                upgradeRow.update();
                for (const row of addonRows) row.update();
                const sellBlocked = sellBlock(state);
                setText(sellDesc, sellBlocked ? TEXT.sellCoop.last : TEXT.sellCoop.desc(living));
                setText(sellBtn, sellBlocked ? '—' : `+${formatPesos(coopSellValue(state, i))}`);
                sellBtn.disabled = !!sellBlocked;
            };
        });
    }

    /** A gun of Don Efraín's for a meta line: its name, and how often it hits. */
    const gunLine = (gun) => TEXT.guard.gun(gun.name, Math.round((1 - gun.miss) * 10), gun.burst);

    /* The tower: Don Efraín's orders, and his next gun. */
    function openTower() {
        if (!state.guard) return;
        const t = TEXT.guard.orders;
        openPanel(({ pic, title, info, rows }) => {
            // The tower with him in it, as on the farm.
            const tower = sprites.tower.idle;
            const man = sprites.guard.idle;
            drawPic(pic, tower).drawImage(man, Math.round(tower.width / 2 + 4 - man.width / 2), tower.height - 30 - man.height);
            setText(title, GUARD.name);
            rows.append(el('h3', 'addons-title', t.title));
            const orders = ['wait', 'shoot'].map((mode) => ({
                mode,
                ...shopRow(rows, {
                    ...t[mode],
                    meta: () => '',
                    label: () => (guardMode(state) === mode ? t.on : t.pick),
                    buy: () => actions.guardOrders(mode),
                }),
            }));
            rows.append(el('h3', 'addons-title', TEXT.guard.gunsTitle));
            // The next gun, or the best one bought.
            const gunRow = shopRow(rows, {
                dynamic: () => nextGun(state) || guardGun(state),
                meta: () => (nextGun(state) ? TEXT.guard.gunNow(gunLine(guardGun(state))) : gunLine(guardGun(state))),
                price: () => nextGun(state)?.cost ?? 0,
                blocked: () => (nextGun(state) ? '' : '✓ Bought'),
                buy: actions.buyGun,
            });
            return () => {
                if (!state.guard) return false;
                const wage = formatPesos(guardWage(state));
                setText(info, state.guard.asleep ? TEXT.guard.asleep(wage) : TEXT.guard.meta(wage, gunLine(guardGun(state))));
                gunRow.update();
                for (const row of orders) {
                    row.update();
                    // The order he has is shown as owned (a green, dead button); the other one is the button to give.
                    const active = guardMode(state) === row.mode;
                    row.row.classList.toggle('owned', active);
                    row.row.querySelector('button').disabled = active;
                }
            };
        });
    }

    /* La planta: its next level, the old hens on their own, hens sent by hand, broilers and down. */
    function openPlanta() {
        if (!state.planta) return;
        openPanel(({ pic, title, info, rows }) => {
            const upgradeRow = shopRow(rows, {
                name: '',
                desc: '',
                dynamic: () => nextPlanta(state),
                meta: () => '',
                price: () => nextPlanta(state)?.cost ?? 0,
                buy: actions.buyPlanta,
            });
            upgradeRow.row.classList.add('lead');
            const autoRow = shopRow(rows, {
                name: PLANTA.autoName,
                desc: PLANTA.autoDesc,
                meta: () => '',
                label: () => (state.planta.auto ? `✓ ${TEXT.planta.on}` : TEXT.planta.off),
                buy: actions.togglePlantaAuto,
            });
            // Beneficiar: one button per batch size.
            const sendRow = el('div', 'shop-item flock');
            const sendText = el('div', 'shop-text');
            const sendMeta = el('p', 'meta');
            sendText.append(el('h3', '', PLANTA.sendName), el('p', 'desc', PLANTA.sendDesc), sendMeta);
            const sendBtns = el('div', 'flock-btns');
            const buttons = PLANTA.send.map((n) => {
                const btn = el('button', 'btn price', `🐔 ${n}`);
                btn.type = 'button';
                btn.addEventListener('click', () => actions.beneficiar(n));
                sendBtns.append(btn);
                return btn;
            });
            sendRow.append(sendText, sendBtns);
            rows.append(sendRow);
            // Broilers, from the nuggets on.
            const engordeRow = shopRow(rows, {
                ...PLANTA.engorde,
                visible: () => engordeOpen(state),
                meta: () => TEXT.planta.engordeMeta(formatPesos(plantaDef(state).price), formatPesos(PLANTA.engorde.cost)),
                price: engordeCost,
                buy: actions.buyEngorde,
            });
            // Down, from the desplumadora on: la abuela's pillows, live plucking, the ruanas.
            const plumas = () => TEXT.planta.plumas(Math.floor(state.planta.plumas || 0), PLANTA.plumasMax);
            const almohadasRow = shopRow(rows, {
                ...PLANTA.almohadas,
                visible: () => almohadasOpen(state),
                meta: () => (state.planta.almohadas
                    ? `${plumas()} · ${TEXT.planta.almohadasMeta(formatNumber(state.stats.almohadas), formatPesos(state.stats.almohadaEarned))}`
                    : TEXT.planta.plumasIdle(Math.floor(state.planta.plumas || 0), PLANTA.plumasMax)),
                blocked: () => (state.planta.almohadas ? '✓ Sewing' : ''),
                price: () => PLANTA.almohadas.cost,
                buy: actions.buyAlmohadas,
            });
            const desplumeRow = shopRow(rows, {
                ...PLANTA.desplume,
                visible: () => !!state.planta.almohadas,
                meta: () => '',
                label: () => (state.planta.desplume ? `✓ ${TEXT.planta.on}` : TEXT.planta.off),
                buy: actions.toggleDesplume,
            });
            const ruanasRow = shopRow(rows, {
                ...PLANTA.ruanas,
                visible: () => !!state.planta.almohadas,
                meta: () => '',
                blocked: () => (state.planta.ruanas ? '✓ Knitted' : ''),
                price: () => PLANTA.ruanas.cost,
                buy: actions.buyRuanas,
            });
            // Against el inspector de sanidad: once bought, on the wall or in the drawer.
            const carneMeta = () => {
                const t = TEXT.inspector;
                const seen = state.planta.carneSeen || 0;
                const mood = carneUp(state) ? t.metaUp(t.mood[Math.min(seen, t.mood.length - 1)], String(carneCaught(state)).replace('.', ',')) : t.metaDown(seen);
                return mood + (state.stats.carne ? t.metaSaved(state.stats.carne) : '');
            };
            const carneRow = shopRow(rows, {
                ...PLANTA.carne,
                meta: () => (state.planta.carne ? carneMeta() : ''),
                label: () => (!state.planta.carne ? '' : carneUp(state) ? TEXT.inspector.on : TEXT.inspector.off),
                price: () => PLANTA.carne.cost,
                buy: () => (state.planta.carne ? actions.toggleCarne() : actions.buyCarne()),
            });
            // Against the meat thieves, from the line up (shown locked before).
            const candadoRow = shopRow(rows, {
                ...PLANTA.candado,
                meta: () => candadoBlock(state) || (state.planta.candado ? TEXT.ladron.meta(state.stats.locked) : ''),
                blocked: () => (state.planta.candado ? '✓ Locked up' : candadoBlock(state) ? 'Locked' : ''),
                price: () => PLANTA.candado.cost,
                buy: actions.buyCandado,
            });
            // Against el apagón, from the line up.
            const generadorRow = shopRow(rows, {
                ...PLANTA.generador,
                meta: () => generadorBlock(state) || (state.planta.generador ? TEXT.apagon.meta(state.stats.generated) : ''),
                blocked: () => (state.planta.generador ? '✓ Running' : generadorBlock(state) ? 'Locked' : ''),
                price: () => PLANTA.generador.cost,
                buy: actions.buyGenerador,
            });

            let shownLevel = -1;
            return () => {
                if (!state.planta) return false;
                if (shownLevel !== state.planta.level) {
                    shownLevel = state.planta.level;
                    const img = sprites[`planta${shownLevel}`].idle;
                    drawPic(pic, img, img.width > 50 ? 2 : 3);
                }
                const def = plantaDef(state);
                setText(title, def.name);
                const sealed = (state.planta.sealed > 0 ? ` · ${TEXT.planta.sealed(clock(state.planta.sealed, state.speed))}` : '')
                    + (powerOut(state) ? ` · ${TEXT.apagon.info(clock(state.planta.apagon, state.speed))}` : '');
                setText(info, TEXT.planta.info(plantaQueue(state), state.planta.stock, def.store, def.product[1]) + sealed);
                upgradeRow.update();
                autoRow.update();
                autoRow.row.classList.toggle('owned', state.planta.auto);
                const spare = sendableHens(state);
                setText(sendMeta, spare ? TEXT.planta.each(formatPesos(pieceWorth(state))) : TEXT.planta.none);
                engordeRow.update();
                almohadasRow.update();
                desplumeRow.update();
                desplumeRow.row.classList.toggle('owned', !!state.planta.desplume);
                ruanasRow.update();
                carneRow.update();
                candadoRow.update();
                generadorRow.update();
                for (const btn of buttons) btn.disabled = spare < 1; // a big batch sends what there is
            };
        });
    }

    /* La gallera: its next level, the fight (the rival, the chance, the bets), the gallos in their cages, the espuelas. */
    function openGallera() {
        if (!state.gallera) return;
        const t = TEXT.gallera;
        openPanel(({ pic, title, info, rows }) => {
            const upgradeRow = shopRow(rows, {
                name: '',
                desc: '',
                dynamic: () => nextGallera(state),
                meta: () => '',
                price: () => nextGallera(state)?.cost ?? 0,
                buy: actions.buyGallera,
            });
            upgradeRow.row.classList.add('lead');
            // ¡Pelea!: who's in the pit, the chance, one button per bet.
            const fightRow = el('div', 'shop-item flock lead');
            const fightText = el('div', 'shop-text');
            const fightDesc = el('p', 'desc');
            const fightMeta = el('p', 'meta');
            fightText.append(el('h3', '', t.fightName), fightDesc, fightMeta);
            const betBtns = el('div', 'flock-btns');
            let bets = [];
            fightRow.append(fightText, betBtns);
            rows.append(fightRow);
            const galloRow = shopRow(rows, {
                name: t.galloName,
                desc: t.galloDesc,
                meta: () => state.gallera.gallos.map((x) => t.gallo(x.name, x.fuerza, x.wins, x.rest > 0 ? clock(x.rest, state.speed) : '', x.guard, state.gallera.rival?.poisoned === x.name)).join(' · ') || t.empty,
                price: () => galloCost(state),
                blocked: () => galloBlock(state),
                buy: actions.buyGallo,
            });
            // The gallo de patio: a campeón out guarding the yard (a toggle once there is one).
            const guardRow = shopRow(rows, {
                name: GALLERA.guard.name,
                desc: GALLERA.guard.desc,
                meta: () => (guardGallo(state) ? t.guardMeta(guardGallo(state).name) : canGuard(state) ? t.guardWho(guardCandidate(state).name) : t.guardNone(GALLERA.guard.wins)),
                label: () => (canGuard(state) ? (guardGallo(state) ? t.guardBack : t.guardSend) : ''),
                price: () => 0,
                blocked: () => 'Locked',
                buy: actions.toggleGuard,
            });
            const espuelaRows = GALLERA.espuelas.map((def) => shopRow(rows, {
                ...def,
                meta: () => espuelaBlock(state, def),
                price: () => def.cost,
                blocked: () => (hasEspuela(state, def.id) ? '✓ Tied on' : espuelaBlock(state, def) ? 'Locked' : ''),
                buy: () => actions.buyEspuela(def.id),
            }));
            // Brayan, against the tramposos.
            const cuidadorRow = shopRow(rows, {
                ...GALLERA.cuidador,
                meta: () => (state.gallera.cuidador ? t.cuidadorMeta(state.gallera.caught || 0) : ''),
                price: () => GALLERA.cuidador.cost,
                blocked: () => cuidadorBlock(state),
                buy: actions.buyCuidador,
            });

            let shownLevel = -1;
            return () => {
                const g = state.gallera;
                if (!g) return false;
                const def = galleraDef(state);
                if (shownLevel !== g.level) {
                    shownLevel = g.level;
                    const img = sprites[`gallera${g.level}`].idle;
                    drawPic(pic, img, img.width > 60 ? 2 : 3);
                    // The bet buttons, for this level's bets.
                    bets = def.bets.map((bet) => {
                        const btn = el('button', 'btn price', `💰 ${formatShort(bet)}`);
                        btn.type = 'button';
                        btn.addEventListener('click', () => actions.bet(bet));
                        return { bet, btn };
                    });
                    betBtns.replaceChildren(...bets.map((b) => b.btn));
                }
                setText(title, def.name);
                const net = state.stats.galleraNet;
                setText(info, t.info(g.gallos.length, def.cages, state.stats.peleasWon, state.stats.peleas, `${net < 0 ? '−' : '+'}${formatShort(Math.abs(net))}`));
                upgradeRow.update();
                const block = betBlock(state);
                if (g.fight) setText(fightDesc, t.fighting(g.gallos[g.fight.gallo].name, g.fight.rival.name, formatPesos(g.fight.bet)));
                else if (block === 'rival') setText(fightDesc, t.noRival);
                else if (block === 'gallos') setText(fightDesc, t.noGallos(g.rival));
                else if (block === 'sneak') setText(fightDesc, t.sneakBet(g.rival.gallero));
                else if (block === 'walking') setText(fightDesc, t.walking(g.rival.gallero, g.rival.name));
                else if (block === 'resting') setText(fightDesc, t.allResting(g.rival, clock(restedIn(state), state.speed)));
                else {
                    const mine = g.gallos[fighter(state)];
                    setText(fightDesc, t.matchup(g.rival, mine));
                }
                setText(fightMeta, block ? '' : t.chance(Math.round(winChance(state) * 100), Math.round((1 - GALLERA.cut) * 100), clock(g.rival.stays, state.speed)));
                fightMeta.hidden = !fightMeta.textContent;
                for (const { bet, btn } of bets) {
                    btn.disabled = !!block || state.pesos < bet;
                    btn.title = block ? '' : t.betTitle(formatPesos(bet), formatPesos(bet + winnings(bet)));
                }
                galloRow.update();
                guardRow.update();
                guardRow.row.classList.toggle('owned', !!guardGallo(state));
                for (const row of espuelaRows) row.update();
                cuidadorRow.update();
            };
        });
    }

    /*
     * A worker with perks: the sobrino (his perks count for the primos too, so
     * a tapped primo opens his panel) or the Recogetrón, with his repair once shot.
     */
    function openWorker(id) {
        const def = WORKERS.find((w) => w.id === id);
        const boss = def.family ? WORKERS.find((w) => w.id === def.family) : def;
        if (!state.workers.includes(boss.id)) return;
        openPanel(({ pic, title, info, rows }) => {
            drawPic(pic, sprites[boss.sprite].idle, 4);
            setText(title, boss.name);
            const repairRow = shopRow(rows, {
                name: TEXT.perks.repairName,
                desc: TEXT.escopeta.broken,
                visible: () => broken(boss.id),
                meta: () => '',
                price: repairCost,
                buy: actions.repairRobot,
            });
            repairRow.row.classList.add('lead');
            const perkRows = PERKS.filter((perk) => perk.worker === boss.id).map((perk) => shopRow(rows, {
                ...perk,
                meta: () => '',
                price: () => perk.cost,
                blocked: () => (state.perks.includes(perk.id) ? '✓ Owned' : ''),
                buy: () => actions.buyPerk(perk.id),
            }));
            return () => {
                if (!state.workers.includes(boss.id)) return false;
                const family = WORKERS.find((w) => w.family === boss.id && state.workers.includes(w.id));
                setText(info, family ? TEXT.perks.family(workerTitle(family), workerCount(state, family.id)) : boss.desc);
                repairRow.update();
                for (const row of perkRows) row.update();
            };
        });
    }

    /* La incubadora: what it's doing, and its next level. */
    function openIncubator() {
        if (!state.incubator) return;
        openPanel(({ pic, title, info, rows }) => {
            const nextRow = shopRow(rows, {
                name: '',
                desc: '',
                dynamic: () => nextIncubator(state) || { name: TEXT.biggest.name, desc: TEXT.biggest.incubator },
                meta: () => '',
                price: () => nextIncubator(state)?.cost ?? 0,
                blocked: () => (nextIncubator(state) ? '' : 'Max level'),
                buy: actions.buyIncubator,
            });
            nextRow.row.classList.add('lead');
            let shownLevel = -1;
            return () => {
                if (!state.incubator) return false;
                if (shownLevel !== state.incubator.level) {
                    shownLevel = state.incubator.level;
                    drawPic(pic, sprites[`incubator${Math.min(2, shownLevel)}`].idle);
                }
                setText(title, incubatorDef(state).name);
                setText(info, incubatorInfo());
                nextRow.update();
            };
        });
    }

    /* The basket (la canasta, then el huacal, the cuarto de huevos, the cuarto frío): how much it holds, and the next one. */
    function openBasket() {
        openPanel(({ pic, title, info, rows }) => {
            const nextRow = shopRow(rows, {
                name: '',
                desc: '',
                dynamic: () => nextBasket(state) || { name: TEXT.biggest.name, desc: TEXT.biggest.basket },
                meta: () => '',
                price: () => nextBasket(state)?.cost ?? 0,
                blocked: () => (nextBasket(state) ? '' : 'Max level'),
                buy: actions.buyBasket,
            });
            nextRow.row.classList.add('lead');
            let shown = -1;
            return () => {
                if (shown !== state.basket) {
                    shown = state.basket;
                    drawPic(pic, state.basket >= 3 ? sprites.coldroom.idle : state.basket === 2 ? sprites.storeroom.idle : sprites[state.basket ? 'huacal' : 'canasta'].full, state.basket >= 2 ? 3 : 4);
                }
                setText(title, BASKETS[state.basket].name);
                setText(info, TEXT.basketInfo(formatNumber(Math.floor(state.eggs)), formatNumber(basketCap(state)), basketLife(state) / 60));
                nextRow.update();
            };
        });
    }

    /* ---------- highlights: a tip points at the thing it talks about ---------- */

    const [henRow, coopRow, feedRow, feedOrderRow, areaRow, plantaRow, galleraRow] = items;
    const targets = {
        hen: henRow.row,
        coop: coopRow.row,
        feed: feedRow.row,
        feedOrder: feedOrderRow.row,
        basket: basketRow.row,
        area: areaRow.row,
        coops: coopList,
        oldHens: flockRow,
        incubator: incubatorRow.row,
        defence: defenceRows[0].row,
        sobrino: workerRows.sobrino.row,
        primo: workerRows.primo.row,
        belt: beltRow.row,
        tienda: channelRows[0].row,
        planta: plantaChip,
        gallera: galleraChip,
        carniceria: channelRows[CHANNELS.findIndex((c) => c.id === 'carniceria')].row,
        sell: sellBtn,
        speed: speedBtn,
        ruleta: ruletaBtn,
    };

    /**
     * Where goal `g` is bought: { node, text }: the shop row or panel button to
     * light up, and a line for David when it's inside a panel (la planta's,
     * la gallera's, a coop's). Null for goals with nothing to buy.
     */
    function goalTarget(g) {
        const W = TEXT.goalWhere;
        switch (g.kind) {
            case 'hens': return { node: henRow.row };
            case 'sold': return { node: sellBtn };
            case 'sancocho': return { node: flockRow };
            case 'coop': case 'addon': return { node: coopList, text: W.coop };
            case 'worker': return { node: workerRows[g.id]?.row };
            case 'channel': return { node: channelRows[CHANNELS.findIndex((c) => c.id === g.id)]?.row };
            case 'area': return { node: areaRow.row };
            case 'defence': return { node: defenceRows[0].row };
            case 'belt': return { node: beltRow.row };
            case 'basket': return { node: basketRow.row };
            case 'incubator': return { node: incubatorRow.row };
            case 'planta': return state.planta ? { node: plantaChip, text: W.planta } : { node: plantaRow.row };
            case 'almohadas': case 'ruanas': return { node: plantaChip, text: W.planta };
            case 'gallera': return state.gallera ? { node: galleraChip, text: W.gallera } : { node: galleraRow.row };
            case 'peleas': case 'espuelas': return { node: galleraChip, text: W.gallera };
            default: return null;
        }
    }

    /** Blink a dashed frame around a target (a name in `targets`, or a node) for a few seconds (or until it's tapped). */
    function highlight(name) {
        const node = typeof name === 'string' ? targets[name] : name;
        if (!node) return;
        const panel = node.closest('.shop-panel');
        if (panel) {
            // Open its tab, and scroll the tab to it where the tab scrolls (wide screens).
            selectTab(panel.dataset.tab);
            const box = panel.getBoundingClientRect();
            const at = node.getBoundingClientRect();
            if (at.top < box.top || at.bottom > box.bottom) panel.scrollTop += at.top - box.top - 8;
        }
        node.classList.remove('tip-glow');
        void node.offsetWidth; // restart the animation
        node.classList.add('tip-glow');
        const off = () => node.classList.remove('tip-glow');
        clearTimeout(node.tipGlowTimer); // a glow started again lasts its full time
        node.tipGlowTimer = setTimeout(off, 8000);
        node.addEventListener('click', off, { once: true });
    }

    /* ---------- a question from David: a choice that can't be missed ---------- */

    /**
     * A dialog with David's portrait, `text` and one button per choice
     * ({ label, primary, run }). The game keeps running behind it. Buttons
     * ignore taps for a moment, so a tap meant for something else can't answer.
     * `left`, if given, returns the share of time left (1 → 0), drawn as a
     * draining bar. Returns a function that closes the dialog unanswered.
     */
    function ask(text, choices, mood = 'worried', left = null) {
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card ask');
        const big = portraitCanvas();
        drawPortrait(big, sprites, mood, darkness(state));
        const buttons = el('div', 'ask-btns');
        const opened = performance.now();
        for (const choice of choices) {
            const btn = el('button', `btn${choice.primary ? ' btn-primary' : ''}`, choice.label);
            btn.type = 'button';
            btn.addEventListener('click', () => {
                if (performance.now() - opened < 600) return;
                backdrop.remove();
                choice.run?.();
            });
            buttons.append(btn);
        }
        card.append(big, el('p', '', text), buttons);
        if (left) {
            const bar = el('div', 'ask-timer');
            const fill = el('div', 'ask-timer-fill');
            bar.append(fill);
            card.append(bar);
            const tick = () => {
                if (!backdrop.isConnected) return;
                fill.style.width = `${Math.max(0, Math.min(1, left())) * 100}%`;
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        }
        backdrop.append(card);
        document.body.append(backdrop);
        // Focus moves into the question, so a key press can't reach the button that opened it again.
        buttons.querySelector('button')?.focus({ preventScroll: true });
        return () => backdrop.remove();
    }

    /**
     * Something new on the farm: David's face, a title and what it is and what
     * to do about it, with one button. The caller holds the farm still while
     * it's open; `onClose` runs when the button is tapped (which, like ask(),
     * ignores taps for a moment).
     */
    function explain(title, text, mood, onClose) {
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card ask explain');
        const big = portraitCanvas();
        drawPortrait(big, sprites, mood, darkness(state));
        const btn = el('button', 'btn btn-primary', TEXT.explainOk);
        btn.type = 'button';
        const opened = performance.now();
        btn.addEventListener('click', () => {
            if (performance.now() - opened < 600) return;
            backdrop.remove();
            onClose();
        });
        const buttons = el('div', 'ask-btns');
        buttons.append(btn);
        card.append(big, el('p', 'explain-kicker', TEXT.explainKicker), el('h2', 'explain-title', title), el('p', '', text), buttons);
        backdrop.append(card);
        document.body.append(backdrop);
        btn.focus({ preventScroll: true });
    }

    /* ---------- the vacation report ---------- */

    /**
     * David back from a trip: a card with his face (`mood`), a title, an
     * opening line, one row per thing that happened ({ icon, label, value,
     * bad }) and a total (`net`, in pesos, green or red). It stays until the
     * button is tapped (which ignores taps for a moment); then `onClose` runs.
     */
    function report({ mood, title, intro: opening, rows, net, netLabel, netText = null, ok }, onClose) {
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card report');
        const big = portraitCanvas();
        drawPortrait(big, sprites, mood, darkness(state));
        const list = el('ul', 'report-rows');
        for (const row of rows) {
            const li = el('li', row.bad ? 'bad' : '');
            li.append(el('span', 'report-icon', row.icon), el('span', 'report-label', row.label), el('span', 'report-value', row.value ?? ''));
            list.append(li);
        }
        const total = el('p', `report-net ${net < 0 ? 'down' : 'up'}`);
        total.append(el('span', '', netLabel), el('span', 'report-value', netText ?? `${net < 0 ? '−' : net > 0 ? '+' : ''}${formatPesos(Math.abs(net))}`));
        const btn = el('button', 'btn btn-primary', ok);
        btn.type = 'button';
        const opened = performance.now();
        btn.addEventListener('click', () => {
            if (performance.now() - opened < 600) return;
            backdrop.remove();
            onClose();
        });
        card.append(big, el('h2', 'report-title', title), el('p', 'report-intro', opening), list, total, btn);
        backdrop.append(card);
        document.body.append(backdrop);
        setTimeout(() => btn.focus(), 600);
    }

    /* ---------- la ruleta ---------- */

    /**
     * The prize wheel: every slice of RULETA as wide as its weight, a pointer
     * at the top, a line of text and the slices listed below. `spinLabel()`
     * gives the spin button { text, ok } (ok: it can be paid); `spin()` pays
     * and returns the slice the wheel stops on (null: not paid). The wheel
     * turns there, then `landed(i)` does it and returns David's line. Closing
     * runs `onClose`. Like ask(), the buttons ignore taps for a moment.
     */
    function ruleta({ spinLabel, spin, landed }, onClose) {
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card ruleta');
        const line = el('p', 'ruleta-line', TEXT.ruleta.intro);
        const wheel = el('div', 'ruleta-wheel');
        const canvas = wheelCanvas();
        wheel.append(canvas, el('div', 'ruleta-pointer'));
        const legend = el('ul', 'ruleta-legend');
        for (const slice of RULETA.slices) {
            const li = el('li', slice.bad ? 'bad' : '');
            li.append(el('span', '', slice.icon), el('span', '', slice.name));
            legend.append(li);
        }
        const spinBtn = el('button', 'btn btn-primary');
        spinBtn.type = 'button';
        const closeBtn = el('button', 'btn', TEXT.ruleta.close);
        closeBtn.type = 'button';
        const buttons = el('div', 'ask-btns');
        buttons.append(spinBtn, closeBtn);
        card.append(el('h2', 'ruleta-title', TEXT.ruleta.title), wheel, line, buttons, legend);
        backdrop.append(card);
        document.body.append(backdrop);

        const opened = performance.now();
        let turning = false;
        let angle = 0; // degrees the wheel has turned, in total
        const refresh = () => {
            const { text, ok } = spinLabel();
            if (!turning) setText(spinBtn, text); // the price of the next spin shows once this one has stopped
            spinBtn.disabled = turning || !ok;
            closeBtn.disabled = turning;
        };
        refresh();
        setTimeout(() => spinBtn.focus(), 600);

        spinBtn.addEventListener('click', () => {
            if (turning || performance.now() - opened < 600) return;
            const i = spin();
            if (i === null) return refresh();
            // Somewhere inside slice i (not on its edge) comes to rest under the pointer, after a few full turns.
            const total = RULETA.slices.reduce((sum, s) => sum + s.weight, 0);
            const start = RULETA.slices.slice(0, i).reduce((sum, s) => sum + s.weight, 0);
            const at = ((start + RULETA.slices[i].weight * (0.2 + Math.random() * 0.6)) / total) * 360;
            angle += 5 * 360 + ((((-at - angle) % 360) + 360) % 360);
            const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 4200;
            canvas.style.transition = `transform ${ms}ms cubic-bezier(0.12, 0.8, 0.2, 1)`;
            canvas.style.transform = `rotate(${angle}deg)`;
            turning = true;
            clickPast();
            line.classList.remove('pop');
            setText(line, TEXT.ruleta.spinning);
            refresh();
            setTimeout(() => {
                turning = false;
                setText(line, landed(i));
                line.classList.toggle('bad', !!RULETA.slices[i].bad);
                void line.offsetWidth; // restart the animation
                line.classList.add('pop');
                refresh();
            }, ms + 150);
        });
        closeBtn.addEventListener('click', () => {
            if (turning || performance.now() - opened < 600) return;
            backdrop.remove();
            onClose();
        });

        /** While it turns: a click each time a slice edge passes the pointer (read from the wheel's live rotation). */
        function clickPast() {
            const total = RULETA.slices.reduce((sum, s) => sum + s.weight, 0);
            const edges = [];
            RULETA.slices.reduce((sum, s) => (edges.push((sum / total) * 360), sum + s.weight), 0);
            const under = () => {
                const m = getComputedStyle(canvas).transform.match(/matrix\(([^,]+),\s*([^,]+)/);
                const turned = m ? (Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI : 0;
                const at = (((-turned) % 360) + 360) % 360; // the wheel's angle under the pointer
                return edges.filter((e) => e <= at).length;
            };
            let slice = under();
            const frame = () => {
                if (!turning || !backdrop.isConnected) return;
                const now = under();
                if (now !== slice) actions.sound?.('tick');
                slice = now;
                requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
        }
    }

    /* ---------- la ruleta rusa ---------- */

    /**
     * El patrón's table: David with the revolver at his head, el patrón across
     * the table, drawn in pixels (RUSA_W × RUSA_H, scaled up). Spin, then pull:
     * `pull()` returns true for the bullet (main.js has already ended the
     * game). A click: `survived()` returns the line on what el patrón kept,
     * and the button goes home. The bullet: David slumps over the table, and
     * the card becomes his obituary (`dead`: { hens, earned }); its button
     * starts over. Closing runs `onClose(dead)`.
     */
    function ruletaRusa({ pull, survived, dead: obituary }, onClose) {
        const t = TEXT.oficina;
        const backdrop = el('div', 'dialog-backdrop rusa-backdrop');
        const card = el('div', 'dialog card rusa');
        const title = el('h2', 'ruleta-title', t.rouletteTitle);
        const canvas = el('canvas', 'rusa-scene');
        canvas.width = RUSA_W;
        canvas.height = RUSA_H;
        const line = el('p', 'ruleta-line', t.rouletteIntro);
        const btn = el('button', 'btn btn-primary', t.spin);
        btn.type = 'button';
        const buttons = el('div', 'ask-btns');
        buttons.append(btn);
        card.append(title, canvas, line, buttons);
        backdrop.append(card);
        document.body.append(backdrop);
        const opened = performance.now();
        const say = (text, bad = false) => {
            line.classList.remove('pop');
            setText(line, text);
            line.classList.toggle('bad', bad);
            void line.offsetWidth; // restart the animation
            line.classList.add('pop');
        };

        // What the scene shows: 'wait' (still), 'tremble' (the pull coming), 'click', 'done' (the gun put down), 'dead' (since `deadAt`).
        let view = 'wait';
        let deadAt = 0;
        let step = 'spin';
        const draw = (now) => {
            if (!backdrop.isConnected) return;
            drawRusa(canvas, view, now, deadAt);
            requestAnimationFrame(draw);
        };
        requestAnimationFrame(draw);
        setTimeout(() => btn.focus(), 600);

        btn.addEventListener('click', () => {
            if (performance.now() - opened < 600 || btn.disabled) return;
            if (step === 'spin') {
                actions.sound?.('spin');
                say(t.spun);
                setText(btn, t.pull);
                step = 'pull';
            } else if (step === 'pull') {
                step = 'busy';
                btn.disabled = true;
                view = 'tremble';
                const bang = pull();
                // Three heartbeats, then the hammer falls.
                for (let i = 0; i < 3; i++) setTimeout(() => actions.sound?.('heart'), i * 700);
                setTimeout(() => (bang ? die() : live()), 2300);
            } else if (step === 'home') {
                backdrop.remove();
                onClose(false);
            } else if (step === 'over') {
                backdrop.remove();
                onClose(true);
            }
        });

        function live() {
            view = 'click';
            actions.sound?.('click');
            say(t.click);
            setTimeout(() => {
                view = 'done';
                say(`${t.survived}\n\n${survived()}`);
                setText(btn, t.goHome);
                btn.disabled = false;
                step = 'home';
            }, 1500);
        }

        function die() {
            view = 'dead';
            deadAt = performance.now();
            actions.sound?.('bang');
            card.classList.add('rusa-flash');
            say(t.bang, true);
            setTimeout(() => {
                setText(title, t.deadTitle);
                say(`${t.dead} ${t.deadStats(obituary.hens, obituary.earned)}`, true);
                setText(btn, t.restart);
                btn.disabled = false;
                step = 'over';
            }, 2500);
        }
    }

    /**
     * One frame of la ruleta rusa's table. A dark room, a bottle, el patrón on
     * the right; David on the left, the revolver at his temple (shaking in
     * 'tremble'). In 'dead' he lies across the table, the revolver dropped, the
     * blood spattered on the wall behind him and spreading over the table.
     */
    function drawRusa(canvas, view, now, deadAt) {
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        const tableY = 52;
        ctx.fillStyle = '#2A1A12';
        ctx.fillRect(0, 0, RUSA_W, RUSA_H);
        ctx.fillStyle = '#3B2618';
        ctx.fillRect(0, 0, RUSA_W, 6); // a beam
        // A bare bulb over the table, its light on the wall.
        ctx.fillStyle = '#4A3224';
        ctx.beginPath();
        ctx.ellipse(RUSA_W / 2, 20, 46, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6B6560';
        ctx.fillRect(RUSA_W / 2, 0, 1, 8);
        ctx.fillStyle = '#FFD84A';
        ctx.fillRect(RUSA_W / 2 - 1, 8, 3, 3);
        // El patrón, across the table.
        const pat = sprites.patron.idle;
        ctx.drawImage(pat, 82, tableY - pat.height + 4);
        const since = view === 'dead' ? now - deadAt : 0;
        // David: sitting up with the revolver, or (dead) fallen sideways onto the table.
        const face = view === 'click' ? 'surprised' : 'worried';
        const img = worn(sprites, face, darkness(state));
        if (view !== 'dead') {
            const shake = view === 'tremble' ? Math.round(Math.sin(now / 37) * 0.8) : 0;
            ctx.drawImage(img, 0, 0, img.width, 28, 14 + shake, tableY - 24, img.width, 28);
            if (view === 'tremble' && Math.floor(now / 300) % 2) {
                ctx.fillStyle = '#7CC6E6'; // a drop of sweat
                ctx.fillRect(16 + shake, tableY - 17, 1, 2);
            }
            const gun = sprites.revolver.idle;
            if (view === 'done') {
                ctx.drawImage(gun, 40, tableY - 4); // put down on the table
            } else {
                const gy = tableY - 17 + (view === 'tremble' ? Math.round(Math.sin(now / 23)) : 0);
                ctx.drawImage(gun, 34 + shake, gy);
                ctx.fillStyle = '#EDBE98'; // his hand on the grip
                ctx.fillRect(46 + shake, gy + 5, 3, 3);
            }
        } else {
            // The blood on the wall, on the far side of his head from the gun.
            ctx.fillStyle = '#8E1F28';
            for (let i = 0; i < 30; i++) {
                const a = Math.PI * (0.6 + ((i * 0.37) % 0.8)); // a fan to the left
                const d = 4 + ((i * 7) % 15);
                const size = i % 5 === 0 ? 2 : 1;
                ctx.fillRect(Math.round(22 + Math.cos(a) * d * 1.4), Math.round(tableY - 18 + Math.sin(a) * d * 0.9), size, size + (i % 7 === 0 ? 2 : 0));
            }
        }
        // The table, the bottle of aguardiente and the glasses.
        ctx.fillStyle = '#8A5A2B';
        ctx.fillRect(0, tableY, RUSA_W, RUSA_H - tableY);
        ctx.fillStyle = '#5E3A1C';
        ctx.fillRect(0, tableY, RUSA_W, 2);
        ctx.fillStyle = '#3F7A3A';
        ctx.fillRect(66, tableY - 12, 5, 12);
        ctx.fillRect(67, tableY - 16, 3, 4);
        ctx.fillStyle = '#F3ECDD';
        ctx.fillRect(66, tableY - 8, 5, 3);
        ctx.fillStyle = '#CFC0A0';
        ctx.fillRect(58, tableY - 4, 3, 4);
        ctx.fillRect(76, tableY - 4, 3, 4);
        if (view === 'dead') {
            const grow = Math.min(1, since / 1800);
            ctx.fillStyle = '#8E1F28';
            ctx.beginPath();
            ctx.ellipse(10, tableY + 4, 3 + grow * 22, 1 + grow * 5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#C8323A';
            ctx.beginPath();
            ctx.ellipse(8, tableY + 3, 2 + grow * 9, 1 + grow * 2, 0, 0, Math.PI * 2);
            ctx.fill();
            // He tips over to the left, his head coming down on the table, in the blood.
            const tip = -1.45 * Math.min(1, since / 350);
            ctx.save();
            ctx.translate(30, tableY + 4);
            ctx.rotate(tip);
            ctx.drawImage(img, 0, 0, img.width, 28, -16, -28, img.width, 28);
            ctx.restore();
            // The revolver where it fell.
            ctx.drawImage(sprites.revolver.idle, 38, tableY + 7);
            // The flash of the shot.
            if (since < 120) {
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, RUSA_W, RUSA_H);
            }
        }
    }

    /** The wheel's face, drawn once at the screen's resolution (it turns as a whole). */
    function wheelCanvas() {
        const size = 200;
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        const canvas = el('canvas', 'ruleta-face');
        canvas.width = canvas.height = size * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        const c = size / 2;
        const r = c - 3;
        const total = RULETA.slices.reduce((sum, s) => sum + s.weight, 0);
        let from = -Math.PI / 2; // the first slice starts at the top, the rest follow clockwise
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#2A1A12';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const slice of RULETA.slices) {
            const span = (slice.weight / total) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(c, c);
            ctx.arc(c, c, r, from, from + span);
            ctx.closePath();
            ctx.fillStyle = slice.color;
            ctx.fill();
            ctx.stroke();
            // The icon, upright as seen from the middle, smaller in a thin slice.
            const mid = from + span / 2;
            ctx.save();
            ctx.translate(c + Math.cos(mid) * r * 0.7, c + Math.sin(mid) * r * 0.7);
            ctx.rotate(mid + Math.PI / 2);
            ctx.font = `${Math.round(Math.min(24, 10 + span * 22))}px system-ui, sans-serif`;
            ctx.fillText(slice.icon, 0, 1);
            ctx.restore();
            from += span;
        }
        ctx.beginPath();
        ctx.arc(c, c, 14, 0, Math.PI * 2);
        ctx.fillStyle = '#F3ECDD';
        ctx.fill();
        ctx.stroke();
        return canvas;
    }

    /* ---------- a met goal: popup with confetti ---------- */

    /**
     * David shows the goal that was met, its reward and the next goal (`next`,
     * null after the last one), over falling confetti. The button collects:
     * `onCollect` runs and the popup closes. Like ask(), the button ignores
     * taps for a moment.
     */
    function celebrate(goal, next, onCollect) {
        const backdrop = el('div', 'dialog-backdrop celebrate');
        const card = el('div', 'dialog card goal-card');
        const big = portraitCanvas();
        drawPortrait(big, sprites, 'surprised', darkness(state));
        const btn = el('button', 'btn btn-primary', TEXT.goal.collect(formatPesos(goal.reward)));
        btn.type = 'button';
        const opened = performance.now();
        btn.addEventListener('click', () => {
            if (performance.now() - opened < 600) return;
            backdrop.remove();
            onCollect();
        });
        card.append(
            big,
            el('h2', 'goal-title', TEXT.goal.title),
            el('p', 'goal-done', goal.text),
            el('p', 'goal-reward-line', TEXT.goal.reward),
            el('p', 'goal-reward', `+${formatPesos(goal.reward)}`),
            el('p', 'goal-next', next ? TEXT.goal.next(next.text) : TEXT.goalsDone),
            btn,
        );
        backdrop.append(confetti(backdrop), card);
        document.body.append(backdrop);
        setTimeout(() => btn.focus(), 600);
    }

    /**
     * A full-screen canvas of pixel confetti falling for a few seconds, drawn
     * at a third of the screen's resolution so the pieces are chunky. Stops
     * when `host` leaves the page. Nothing falls with reduced motion on.
     */
    function confetti(host) {
        const canvas = el('canvas', 'confetti');
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return canvas;
        const px = 3;
        const w = (canvas.width = Math.ceil(innerWidth / px));
        const h = (canvas.height = Math.ceil(innerHeight / px));
        const ctx = canvas.getContext('2d');
        const colors = ['#F3C33C', '#C8323A', '#2F6FAE', '#5A9E4E', '#7CC6E6', '#F3ECDD'];
        const pieces = Array.from({ length: 140 }, () => ({
            x: Math.random() * w,
            y: -Math.random() * h * 0.8 - 4,
            vy: 25 + Math.random() * 30, // low-res pixels per second
            sway: Math.random() * Math.PI * 2,
            spin: 3 + Math.random() * 5,
            size: 2 + Math.floor(Math.random() * 2),
            color: colors[Math.floor(Math.random() * colors.length)],
        }));
        let last = performance.now();
        const tick = (now) => {
            if (!host.isConnected) return;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            ctx.clearRect(0, 0, w, h);
            let falling = 0;
            for (const p of pieces) {
                p.y += p.vy * dt;
                p.sway += p.spin * dt;
                if (p.y > h) continue;
                falling += 1;
                // A turning piece of paper: its width shrinks and grows as it spins.
                const pw = Math.max(1, Math.round(p.size * Math.abs(Math.cos(p.sway))));
                ctx.fillStyle = p.color;
                ctx.fillRect(Math.round(p.x + Math.sin(p.sway * 0.5) * 3), Math.round(p.y), pw, p.size);
            }
            if (falling) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return canvas;
    }

    /* ---------- the pause menu ---------- */

    /**
     * The card over the frozen farm while paused (⏸, P or Esc): Continuar,
     * How to play (the basics, one row each), sound and music on/off, back to
     * the title screen, a new game behind a "sure?", and a small link that
     * copies the save as JSON, for tuning (`actions.saveJson()`; where the
     * clipboard is refused, it shows the JSON to copy by hand). update() opens and
     * closes it with the pause, through `show(open, muted, music)`, which
     * also keeps the toggles' labels true. Tapping beside the card plays on.
     */
    function createPauseMenu() {
        const t = TEXT.pause;
        const backdrop = el('div', 'dialog-backdrop pause-backdrop');
        backdrop.hidden = true;
        const card = el('div', 'dialog card pause-menu');
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-label', t.title);
        const big = portraitCanvas();
        drawPortrait(big, sprites, 'idle', darkness(state));
        const button = (label, primary, run) => {
            const btn = el('button', `btn${primary ? ' btn-primary' : ''}`, label);
            btn.type = 'button';
            btn.addEventListener('click', run);
            return btn;
        };

        // Copy save: to the clipboard, or into a box to copy by hand.
        const copyBtn = el('button', 'linkish pause-copy', t.copy);
        copyBtn.type = 'button';
        copyBtn.addEventListener('click', () => {
            const json = actions.saveJson();
            const shown = () => {
                copyText.value = json;
                view(copied);
                copyText.select();
            };
            if (!navigator.clipboard?.writeText) return shown();
            navigator.clipboard.writeText(json).then(() => {
                copyBtn.textContent = t.copied;
                setTimeout(() => { copyBtn.textContent = t.copy; }, 2500);
            }, shown);
        });
        const copied = el('div', 'pause-view');
        const copyText = el('textarea', 'pause-json');
        copyText.readOnly = true;
        copyText.rows = 6;

        // The menu itself.
        const home = el('div', 'pause-view');
        const soundBtn = button('', false, actions.toggleSound);
        const musicBtn = button(t.music, false, actions.toggleMusic);
        soundBtn.classList.add('pause-toggle');
        musicBtn.classList.add('pause-toggle');
        const toggles = el('div', 'pause-toggles');
        toggles.append(soundBtn, musicBtn);
        home.append(
            el('h2', 'pause-title', `⏸ ${t.title}`),
            button(t.resume, true, actions.togglePause),
            button(t.howTo, false, () => view(rules)),
            toggles,
            button(t.menu, false, actions.mainMenu),
            button(t.newGame, false, () => view(sure)),
            copyBtn,
        );

        // Cómo jugar.
        const rules = el('div', 'pause-view');
        const list = el('ul', 'report-rows pause-rules');
        for (const [icon, text] of t.rules) {
            const li = el('li');
            li.append(el('span', 'report-icon', icon), el('span', 'report-label', text));
            list.append(li);
        }
        rules.append(el('h2', 'pause-title', t.howTo), list, button(t.back, true, () => view(home)));

        // Nuevo juego: sure?
        const sure = el('div', 'pause-view');
        const row = el('div', 'ask-btns');
        row.append(button(TEXT.title.wipeNo, true, () => view(home)), button(TEXT.title.wipeYes, false, actions.reset));
        sure.append(el('p', '', TEXT.title.wipeSure), row);

        copied.append(el('p', '', t.copyByHand), copyText, button(t.back, true, () => view(home)));

        const views = [home, rules, sure, copied];
        function view(which) {
            for (const v of views) v.hidden = v !== which;
            card.scrollTop = 0;
            which.querySelector('button').focus({ preventScroll: true });
        }

        card.append(big, ...views);
        backdrop.append(card);
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) actions.togglePause();
        });
        document.body.append(backdrop);

        return {
            show(open, muted, music) {
                if (open && backdrop.hidden) {
                    backdrop.hidden = false;
                    view(home);
                } else if (!open && !backdrop.hidden) {
                    backdrop.hidden = true;
                    if (backdrop.contains(document.activeElement)) document.activeElement.blur();
                }
                if (backdrop.hidden) return;
                setText(soundBtn, t.sound(!muted));
                soundBtn.setAttribute('aria-pressed', String(!muted));
                soundBtn.classList.toggle('off', muted);
                musicBtn.setAttribute('aria-pressed', String(music));
                musicBtn.classList.toggle('off', !music);
            },
        };
    }

    /* ---------- intro dialog (first visit) ---------- */

    function intro(onDone) {
        const backdrop = el('div', 'dialog-backdrop');
        const card = el('div', 'dialog card');
        const big = portraitCanvas();
        drawPortrait(big, sprites, 'idle', darkness(state));
        const line = el('p');
        const next = el('button', 'btn btn-primary');
        next.type = 'button';
        card.append(big, line, next);
        backdrop.append(card);
        document.body.append(backdrop);
        let i = 0;
        const show = () => {
            line.textContent = TEXT.intro[i];
            next.textContent = i < TEXT.intro.length - 1 ? 'Siga…' : '¡Hágale!';
        };
        next.addEventListener('click', () => {
            if (++i < TEXT.intro.length) return show();
            backdrop.remove();
            onDone();
        });
        show();
        next.focus();
    }

    return { sceneHost, update, say, sinceSaid, unsay, intro, ask, explain, celebrate, report, ruleta, ruletaRusa, openCoop, closePanel: () => panel?.close(), openTower, openPlanta, openGallera, openWorker, openIncubator, openBasket, highlight };
}
