#!/usr/bin/env node
/*
 * Browser tests for David's Chicken Farm: real runs of the game in headless
 * Chromium, for the late-game paths that take hours to reach by playing.
 *
 *   node tools/egg-finca-e2e.mjs                 every scenario
 *   node tools/egg-finca-e2e.mjs ruleta camioneta  the ones whose name contains a word
 *   node tools/egg-finca-e2e.mjs --list          the scenario names
 *   node tools/egg-finca-e2e.mjs --headed        watch it in a browser window
 *
 * How it works: each scenario builds its save here in Node with the game's
 * own modules (state.js, gallera.js, …), so the save always matches the
 * code. The script serves the repo itself, puts the save in localStorage and
 * opens chicken-farm.html?nointro&test. With ?test, main.js hands the page
 * a `window.farm` handle: the live state and world, advance(seconds) to run
 * game time at once, and shoot(x, y). Math.random is seeded, so a run plays
 * out the same way every time; a scenario can still force one roll.
 *
 * A scenario fails on a broken check or on any error in the page's console.
 * A failure leaves a screenshot in the system's temp folder (its path is
 * printed). The exit code is the number of failures.
 *
 * Playwright isn't a dependency of the repo. The script looks for it in
 * PLAYWRIGHT_PATH (a node_modules folder), then in npx's cache (any earlier
 * `npx playwright …` leaves one). Chromium: Playwright's own, else the newest
 * one in Playwright's browser cache, else CHROMIUM_PATH.
 */

import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'resources/scripts/chicken-farm');

// The game's modules read localStorage when they load; Node has none.
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const S = await import(join(GAME, 'state.js'));
const GA = await import(join(GAME, 'gallera.js'));
const { CHANNELS, GALLERA, OFICINA, PLANTA, ROAD_Y, SAVE_KEY, TEXT, YARD } = await import(join(GAME, 'data.js'));
const T = TEXT.oficina;

/* ---------- saves ---------- */

const ALL_TIPS = ['firstHen', 'sell', 'tapEgg', 'upgrade', 'coop', 'homeless', 'area', 'oldHens', 'oldAge', 'plantaAuto', 'plantaSell', 'incubator', 'ruleta', 'speed', 'basketRot', 'feedLow', 'sobrino', 'tienda', 'feedOrder', 'perks', 'rollout', 'belt', 'vacunacion', 'escopeta',
    ...Object.keys(TEXT.explainTitle)]; // the first-time cards too: this farm has seen it all

/**
 * A late-game farm: four areas, 150 hens in three big coops, la planta,
 * la gallera, la escopeta with shells, the tienda and the súper, 500
 * millones, and every threat's timer pushed far off (a scenario brings on
 * the one it tests). `oficina` is merged into la oficina's state.
 */
function endGame(oficina = {}) {
    const s = S.createState();
    Object.assign(s, {
        seenIntro: true, hens: 150, henAges: [{ n: 150, age: 0 }], pesos: 5e8, eggs: 2000, basketAges: [{ n: 2000, age: 0 }],
        areas: ['casa', 'gallinero', 'potrero', 'monte'], basket: 3, feed: 1e5, goal: 35,
        coops: [3, 4, 5].map((slot) => ({ level: 4, addons: [], slot })),
        threatTimer: 1e6, vacunaTimer: 1e6, diseaseTimer: 1e6, tips: ALL_TIPS,
    });
    for (let i = 0; i <= 4; i++) S.buyPlanta(s);
    s.planta.timers = { inspector: 1e6, veganos: 1e6, ladron: 1e6, apagon: 1e6 };
    GA.buyGallera(s);
    if (s.gallera.timers) for (const k of Object.keys(s.gallera.timers)) s.gallera.timers[k] = 1e6;
    S.buyEscopeta(s);
    s.shells = 20;
    S.buyChannel(s, 'tienda');
    S.buyChannel(s, 'super');
    s.pesos = 5e8;
    s.oficina = { dead: 0, level: 0, letter: null, deal: false, ruleta: false, ...oficina };
    return s;
}

/** The end game with el patrón's deal: no vacuna, and la oficina's camioneta under Sales. */
function withDeal() {
    const s = endGame();
    const def = CHANNELS.find((c) => c.oficina);
    s.oficina.deal = true;
    s.channels[def.id] = { on: true, timer: def.every };
    return s;
}

/* ---------- scenarios ---------- */

const LAVADO = CHANNELS.find((c) => c.oficina);
const dialog = '.dialog.ask';

/**
 * Each scenario: a name, the save (or none), and run(t) with the page
 * helpers below. Functions given to t.farm() run in the page: they see only
 * the farm and the one argument passed along, not this file's variables.
 */
const SCENARIOS = [
    {
        name: 'boot: an end-game farm loads and runs ten minutes',
        save: () => endGame(),
        async run(t) {
            await t.farm((f) => f.advance(600));
            t.check(await t.farm((f) => f.state.hens) > 0, 'the hens are still there');
            t.check(!(await t.visible(dialog)), 'no dialog came up');
        },
    },
    {
        name: 'first time: a new event gets a card over the still farm, then just a word',
        save: () => {
            const s = endGame();
            s.tips = s.tips.filter((id) => !['threat-fox', 'sick', 'boost-tinto'].includes(id));
            return s;
        },
        async run(t) {
            const card = '.dialog.explain';
            const spawnFox = (f) => import(new URL('resources/scripts/chicken-farm/threats.js', location.href)).then((T) => {
                f.world.threat = null;
                T.spawn(f.world, 'fox');
                f.advance(0.05);
            });
            await t.farm(spawnFox);
            t.check(await t.text('.explain-title') === TEXT.explainTitle['threat-fox'], 'the first zorro gets a card');
            t.check((await t.text(card)).includes(TEXT.threatFirst.fox), 'David explains it there');
            const timer = await t.farm((f) => f.world.threat.timer);
            await t.farm((f) => f.advance(5));
            t.check(await t.farm((f) => f.frozen()) && await t.farm((f) => f.world.threat.timer) === timer, 'the farm and the zorro wait for the card');
            await t.click(TEXT.explainOk);
            t.check(!(await t.visible(card)) && !(await t.farm((f) => f.frozen())), 'closed: the farm runs again');
            await t.farm(spawnFox);
            t.check(!(await t.visible(card)), 'the second zorro gets no card');
            t.check(TEXT.threatWarn.fox.includes(await t.text('.bubble')), 'just a word in the bubble');
            // Two new things at once: one card after the other.
            await t.farm((f) => {
                f.world.threat = null;
                f.world.events.push({ type: 'diseaseStart', count: 2 }, { type: 'boostDrop', id: 'tinto', x: 120, y: 120 });
                f.advance(0.05);
            });
            t.check(await t.text('.explain-title') === TEXT.explainTitle.sick, 'the plague first');
            await t.click(TEXT.explainOk);
            t.check(await t.text('.explain-title') === TEXT.explainTitle['boost-tinto'], 'then the tinto');
            await t.click(TEXT.explainOk);
            t.check(!(await t.visible(card)) && !(await t.farm((f) => f.frozen())), 'and then the farm');
            t.check(await t.farm((f) => ['threat-fox', 'sick', 'boost-tinto'].every((id) => f.state.tips.includes(id))), 'all three are remembered');
            // Advice right after a card waits: the line now, the card once the farm has been quiet a while.
            await t.farm((f) => {
                f.state.tips = f.state.tips.filter((id) => id !== 'vacunacion');
                f.state.defences = f.state.defences.filter((id) => id !== 'vacunacion');
                f.world.events.push({ type: 'diseaseOver', dead: 2, culled: 1 });
                f.advance(0.05);
            });
            t.check(!(await t.visible(card)) && (await t.text('.bubble')).includes('3 hens gone'), 'the plague is over: just the line, so soon after a card');
            await t.farm((f) => f.advance(31));
            await t.waitFor(card);
            t.check(await t.text('.explain-title') === TEXT.explainTitle.vacunacion && (await t.text(card)).includes(TEXT.disease.tip), 'half a minute later, the vacuna advice on its card');
            await t.click(TEXT.explainOk);
            // A tip about how the farm works comes on a card too (it also waits for a quiet farm).
            await t.farm((f) => {
                f.state.tips = f.state.tips.filter((id) => id !== 'basketRot');
                f.state.stats.rotted = 1;
                f.advance(31);
            });
            await t.waitFor(card);
            t.check(await t.text('.explain-title') === TEXT.explainTitle.basketRot, 'eggs gone bad in the basket: a card');
            await t.click(TEXT.explainOk);
            t.check(await t.farm((f) => !f.frozen() && f.state.tips.includes('basketRot')), 'closed, and remembered');
        },
    },
    {
        name: 'tip card: a tip with no mood of its own (la ruleta) opens its card, and the farm goes on after it',
        save: () => Object.assign(S.createState(), {
            seenIntro: true, pesos: 60000, threatTimer: 500,
            tips: ['firstHen', 'sell', 'tapEgg', 'homeless', 'oldHens', 'oldAge', 'incubator', 'basketRot', 'feedLow', 'upgrade', 'sobrino', 'perks', 'primo', 'tienda', 'feedOrder', 'rollout', 'belt', 'plantaAuto', 'plantaSell', 'area'],
        }),
        async run(t) {
            await t.waitFor('.dialog.explain', 15000);
            t.check(await t.farm((f) => f.frozen() && f.state.tips.includes('ruleta')), 'la ruleta\'s card, over the still farm');
            await t.click(TEXT.explainOk);
            t.check(await t.farm((f) => !f.frozen()), 'closed, the farm runs again');
        },
    },
    {
        name: 'taser: the boys zap a zorro at the fence, or themselves, a hen, Firulais or the Recogetrón',
        save: () => {
            const s = endGame();
            s.workers.push('sobrino', 'robot');
            s.perks.push('taser');
            s.defences.push('firulais');
            return s;
        },
        async run(t) {
            const T = TEXT.taser;
            // A zorro at the fence for the boys, the sobrino free and close; run until he's nearly there, then rig the zap's roll.
            const zorro = async (roll) => {
                await t.farm((f) => import(new URL('resources/scripts/chicken-farm/threats.js', location.href)).then((M) => {
                    f.world.threat = null;
                    for (const w of f.world.workers) if (w.id === 'sobrino') Object.assign(w, { mode: 'idle', work: 1e6, x: 150, y: 120 });
                    M.spawn(f.world, 'fox', 'taser');
                    f.world.threat.x = 160;
                }));
                for (let i = 0; i < 60 && !await t.farm((f, top) => f.world.threat?.zapper && Math.hypot(f.world.threat.zapper.x - f.world.threat.x, f.world.threat.zapper.y - top) < 12, YARD.top + 2); i++) await t.farm((f) => f.advance(0.05));
                t.check(await t.farm((f) => f.world.threat?.zapper?.mode === 'taser'), 'the sobrino runs at it, the warning holding');
                // Firulais and the Recogetrón come over to watch (further off, a mishap would be the boy's own).
                await t.farm((f) => {
                    const w = f.world.threat.zapper;
                    for (const e of [f.world.pets.find((p) => p.kind === 'dog'), f.world.workers.find((r) => r.id === 'robot')]) if (e) Object.assign(e, { x: w.x + 12, y: w.y + 6 });
                });
                await t.rig(roll);
                await t.farm((f) => f.advance(0.5));
                await t.rig(null);
            };
            await zorro(0.99);
            t.check(await t.farm((f) => f.world.threat?.stopped === 'taser' || (!f.world.threat && f.state.hens === 150)), 'a clean zap: the zorro runs');
            t.check(T.zapped.fox.map((line) => line('El sobrino')).includes(await t.text('.bubble')), 'and David says so');
            await zorro(0.01);
            t.check(await t.farm((f) => f.world.workers.find((w) => w.id === 'sobrino').mode === 'zapped' && f.world.threat?.phase === 'hunt'), 'he zapped himself: flat on the grass, the zorro in');
            t.check((await t.text('.bubble')).includes('zapped himself'), 'David: he says he\'s fine');
            const hens = await t.farm((f) => f.state.hens);
            await zorro(0.1);
            t.check(await t.farm((f, n) => f.state.hens < n, hens) && (await t.text('.bubble')).includes('Pollo a la brasa'), 'a hen instead: pollo a la brasa (and the zorro gets in)');
            await t.farm((f) => import(new URL('resources/scripts/chicken-farm/data.js', location.href)).then((D) => { D.TASER.fried = 0; }));
            const gold = await t.farm((f) => f.state.groundEggs.filter((e) => e.gold).length);
            await zorro(0.1);
            t.check(await t.farm((f, n) => f.state.groundEggs.filter((e) => e.gold).length > n, gold), 'or she lays a golden egg on the spot');
            await zorro(0.17);
            t.check(await t.farm((f) => f.state.sulk.dog > 0 && f.world.pets.find((p) => p.kind === 'dog').hidden), 'Firulais zapped: under the house');
            t.check(await t.farm(async (f) => (await import(new URL('resources/scripts/chicken-farm/state.js', location.href))).stopChance(f.state, 'fox') < 0.6), 'and stopping nothing');
            await zorro(0.22);
            t.check(await t.farm((f) => f.state.haywire > 0 && !f.state.robotBroken), 'the Recogetrón zapped: running wild');
            await t.farm((f) => { f.world.threat = null; f.advance(31); });
            t.check(await t.farm((f) => f.state.robotBroken), 'then broken');
            await t.farm((f) => f.advance(150));
            t.check(await t.farm((f) => !f.state.sulk.dog && !f.world.pets.find((p) => p.kind === 'dog').hidden), 'Firulais comes back out later');
            // On the phone, nobody notices: the warning runs out and it gets in.
            await t.farm((f) => import(new URL('resources/scripts/chicken-farm/threats.js', location.href)).then((M) => {
                for (const w of f.world.workers) if (w.id === 'sobrino') Object.assign(w, { mode: 'phone', timer: 1e6 });
                M.spawn(f.world, 'fox', 'taser');
                f.advance(6);
            }));
            t.check(await t.farm((f) => f.world.threat && !f.world.threat.zapper && (f.world.threat.phase === 'hunt' || f.world.threat.killed > 0)), 'the sobrino on his phone: the zorro gets in');
        },
    },
    {
        name: 'chatter: a tap on the goal shows where to buy it, and David tires of golden eggs',
        save: () => Object.assign(endGame(), { goal: 29, goalOpen: true }, { planta: { ...endGame().planta, level: 1 } }),
        async run(t) {
            await t.page.locator('.goal').click();
            const bubble = await t.text('.bubble');
            t.check(bubble.includes('Build the line with a cold room') && bubble.includes(TEXT.goalWhere.planta), 'the goal says it\'s in la planta\'s panel');
            t.check(await t.page.locator('.coop-chip.tip-glow').count() === 1, 'and la planta\'s button lights up');
            const said = [];
            for (let i = 0; i < 6; i++) {
                await t.farm((f) => { f.world.events.push({ type: 'golden', egg: { x: 100, y: 120 } }); f.advance(0.05); });
                said.push(await t.farm((f) => f.state.said.golden || 0));
            }
            t.check(said.join() === '1,2,2,2,2,2', `the golden egg: said twice, then not (${said.join()})`);
            await t.rig(0); // every 'now and then' roll comes up
            const paid = [];
            for (let i = 0; i < 4; i++) {
                await t.farm((f) => { f.world.events.push({ type: 'fiadoPaid', pesos: 5000 }); f.advance(0.05); });
                paid.push(await t.farm((f) => f.state.said.fiadoPaid || 0));
            }
            t.check(paid.join() === '1,2,2,2', `getting paid: said twice, then just the coin (${paid.join()})`);
            const spoiled = [];
            for (let i = 0; i < 3; i++) {
                await t.farm((f) => { f.world.events.push({ type: 'spoiled', egg: { x: 100, y: 120 } }); f.advance(0.05); });
                spoiled.push(await t.farm((f) => f.state.said.spoiled || 0));
            }
            t.check(spoiled.join() === '1,1,1', `an egg gone bad: said once (${spoiled.join()})`);
            const left = await t.farm((f) => { f.state.said.buyerLeft = 5; f.world.events.push({ type: 'buyerLeft', name: 'Doña Rosa' }); f.advance(0.05); return f.state.said.buyerLeft; });
            t.check(left === 5, 'an everyday line keeps quiet right after another line');
            await t.rig(null);
            await t.reloadKeepingState();
            t.check(await t.farm((f) => f.state.said.golden === 2), 'and it stays said');
        },
    },
    {
        name: 'inspector: the fake carné halves his odds, costs more each time he catches it, and goes in the drawer',
        save: () => endGame(),
        async run(t) {
            // He arrives, and rolls `roll`: 0.4 fails the nuggets without the carné, 0.2 with it.
            const visit = async (roll, boss = false) => {
                await t.farm((f, b) => import(new URL('resources/scripts/chicken-farm/potrero.js', location.href)).then((P) => { f.world.inspectorLater = null; P.sendInspector(f.world, b); f.world.inspector.x = 590; }), boss);
                await t.rig(roll);
                await t.farm((f) => { for (let i = 0; i < 20 && f.world.inspector?.phase === 'coming'; i++) f.advance(0.05); });
                await t.rig(null);
                return t.farm((f) => ({ phase: f.world.inspector.phase, fine: f.world.inspector.demand?.fine, seen: f.state.planta.carneSeen }));
            };
            const pay = () => t.click('Pagar la multa');
            const plain = await visit(0.3);
            t.check(plain.phase === 'here', 'without it, a 0.3 fails the nuggets');
            t.check((await t.text(dialog)).includes(TEXT.inspector.hintCarne), 'and the question points at the carné');
            await pay();
            const row = t.page.locator('.shop-item', { hasText: PLANTA.carne.name }).first();
            const panel = () => t.page.locator('.coop-chip', { hasText: 'Nuggets' }).click();
            await panel();
            await row.locator('button').click();
            await t.page.waitForTimeout(300); // the panel's next refresh
            t.check(await t.farm((f) => f.state.planta.carne && f.state.planta.carneUp), 'bought in the panel, and up on the wall');
            t.check((await row.textContent()).includes('×1,25'), 'the row says what a fake costs if he fails la planta');
            await t.page.keyboard.press('Escape');
            t.check((await visit(0.3)).phase === 'leaving' && await t.farm((f) => f.state.stats.carne === 1), 'the same 0.3 passes now, and it counts');
            const times = [];
            for (let i = 0; i < 4; i++) {
                const v = await visit(0.1);
                times.push(+(v.fine / plain.fine).toFixed(2));
                if (!i) {
                    const text = await t.text(dialog);
                    t.check(TEXT.inspector.caught.some((c) => text.includes(c)), 'a 0.1 still fails, and he saw the stamps');
                    await t.reloadKeepingState(); // while he waits: he walks up again, and hasn't seen it twice
                    t.check(await t.farm((f) => f.state.planta.carneSeen === 1), 'a reload while he waits doesn\'t count as a visit');
                    await visit(0.1);
                }
                await pay();
            }
            t.check(times.join() === '1.5,2,2.5,2.5', `the fine climbs every visit he sees it (×${times.join(', ×')})`);
            const up = await visit(0.99, true);
            t.check(up.fine / plain.fine === 5 && up.seen === 5, 'his jefe fails it whatever the roll, at double, fake and all');
            await pay();
            await panel();
            await row.locator('button').click();
            await t.page.waitForTimeout(300);
            t.check((await row.textContent()).includes(TEXT.inspector.off), 'into the drawer');
            await t.page.keyboard.press('Escape');
            const down = await visit(0.3);
            t.check(down.phase === 'here' && down.fine === plain.fine, 'in the drawer: the old odds, the old fine');
            await pay();
            t.check(await t.farm((f) => f.state.planta.carneSeen === 0), 'and he forgets about it');
        },
    },
    {
        name: 'inspector: every answer and his timer fit on a phone, upright or sideways',
        save: () => endGame(),
        async run(t) {
            for (const [width, height] of [[390, 664], [320, 568], [844, 390], [667, 331]]) {
                await t.page.setViewportSize({ width, height });
                await t.farm((f) => import(new URL('resources/scripts/chicken-farm/potrero.js', location.href)).then((P) => {
                    Object.assign(f.state.planta, { carne: true, carneUp: true, carneSeen: 0 });
                    f.world.inspectorLater = null;
                    P.sendInspector(f.world, false);
                    f.world.inspector.x = 590;
                }));
                await t.rig(0); // he fails it, and reads the stamps
                await t.farm((f) => { for (let i = 0; i < 20 && f.world.inspector?.phase === 'coming'; i++) f.advance(0.05); });
                await t.rig(null);
                await t.waitFor(dialog);
                await t.page.waitForTimeout(250); // the card's pop
                const cut = await t.page.evaluate((d) => {
                    const card = document.querySelector(d);
                    const parts = [...card.querySelectorAll('p, button, .ask-timer')];
                    const box = card.getBoundingClientRect();
                    return parts.filter((e) => {
                        const r = e.getBoundingClientRect();
                        return r.top < Math.max(0, box.top) || r.bottom > Math.min(innerHeight, box.bottom) || r.left < 0 || r.right > innerWidth;
                    }).map((e) => e.textContent.slice(0, 30) || e.className);
                }, dialog);
                t.check(!cut.length, `${width}×${height}: all of it on screen${cut.length ? `, but not: ${cut.join(' | ')}` : ''}`);
                await t.click('Pagar la multa');
            }
        },
    },
    {
        name: 'gallinazo: shot down, it falls in the yard and takes its omen along, or the outbreak comes anyway',
        save: () => endGame(),
        async run(t) {
            const circling = () => t.farm((f) => import(new URL('resources/scripts/chicken-farm/disease.js', location.href)).then((D) => {
                D.omen(f.world);
                f.advance(0.05); // David's line about the omen comes on the next step: before the shot's
                return { x: f.world.disease.x, y: f.world.disease.y };
            }));
            let at = await circling();
            await t.rig(0); // dead centre, and the cal's odds on our side
            await t.farm((f, [x, y]) => { f.shoot(x, y); f.advance(0.05); }, [at.x, at.y]);
            await t.rig(null);
            t.check(await t.farm((f) => !f.world.disease && f.world.corpses.some((c) => c.kind === 'gallinazo')), 'down in the yard, the omen gone');
            t.check(await t.text('.bubble') === TEXT.escopeta.gallinazo, 'like a wet umbrella');
            await t.farm((f) => import(new URL('resources/scripts/chicken-farm/data.js', location.href)).then((D) => { D.DISEASE.calStops = 0; }));
            at = await circling();
            await t.rig(0);
            await t.farm((f, [x, y]) => { f.shoot(x, y); f.advance(0.05); }, [at.x, at.y]);
            await t.rig(null);
            t.check(await t.farm((f) => f.world.disease?.phase === 'outbreak'), 'or it already knew: the outbreak comes now');
        },
    },
    {
        name: 'bendiciones: a farm after a sale shows its blessings and sells for more',
        save: () => Object.assign(endGame(), { bendiciones: { n: 12, fincas: 1, earned: 7.2e8 } }),
        async run(t) {
            const chip = t.page.locator('.stat', { hasText: '🙏' });
            t.check(await chip.isVisible(), 'the 🙏 shows in the top bar');
            t.check((await chip.locator('.value').textContent()) === '12', 'with the blessings');
            t.check((await chip.getAttribute('title')).includes('+120%'), 'and what they pay on its title');
            const sale = await t.farm(async (f) => {
                const S = await import('./resources/scripts/chicken-farm/state.js');
                f.state.boosts.on = {}; // no aguardiente in the price
                const { count, pesos } = S.sellToChannel(f.state, 'super');
                return { count, pesos, price: S.channelDef('super').price };
            });
            t.check(sale.count > 0 && sale.pesos === Math.round(sale.count * sale.price * 2.2), `the súper pays ×2,2 (${sale.pesos} for ${sale.count})`);
        },
    },
    {
        name: 'darkness: the farm drains of colour act by act, and the dead push it ahead',
        save: () => endGame(),
        async run(t) {
            const dark = () => t.page.locator('.scene-host').getAttribute('data-dark');
            const filter = () => t.page.locator('.scene canvas').evaluate((c) => getComputedStyle(c).filter);
            t.check(await dark() === '2', 'la planta and la gallera: two steps dark');
            await t.farm((f) => { f.state.gallera.level = 2; });
            await t.page.waitForFunction(() => document.querySelector('.scene-host').dataset.dark === '3');
            t.check(true, 'the Coliseo: three');
            await t.farm((f) => { f.state.stats.muertos = 25; });
            await t.page.waitForFunction(() => document.querySelector('.scene-host').dataset.dark === '4');
            t.check((await filter()).includes('saturate'), `25 dead: four, the colour draining (${await filter()})`);
        },
    },
    {
        name: 'muchachos: turned away, la toma (over a reload), the offer again, taken on: the zorro and their cut',
        save: () => {
            const s = endGame();
            s.gallera.level = 2; // the Coliseo
            s.muchachos = { phase: 'coming', timer: 1, cut: 0, since: 0 };
            s.tips = s.tips.filter((id) => id !== 'muchachos');
            return s;
        },
        async run(t) {
            const M = TEXT.muchachos;
            await t.farm((f) => f.advance(2));
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('Bonita finca'), 'their jefe at the gate makes the offer');
            await t.click(M.refuse);
            t.check(await t.farm((f) => f.state.muchachos.phase) === 'refused', 'turned away');
            const before = await t.farm((f) => ({ hens: f.state.hens, levels: f.state.coops.map((c) => c.level) }));
            await t.advanceUntil((f) => f.state.muchachos.phase === 'toma', 100);
            await t.page.waitForTimeout(5000); // night, the camioneta, the shooting
            const shot = await t.farm((f) => ({ hens: f.state.hens, frozen: f.frozen(), n: f.state.muchachos.toma?.shot }));
            t.check(shot.frozen, 'la toma: the farm stands still');
            t.check(shot.n > 0 && before.hens - shot.hens === shot.n, `they shot ${shot.n} hens`);
            await t.reloadKeepingState();
            await t.waitFor('.dialog.report', 16000);
            const after = await t.farm((f) => ({ hens: f.state.hens, levels: f.state.coops.map((c) => c.level), tomas: f.state.muchachos.tomas }));
            t.check(after.hens === shot.hens, 'a reload plays it again, without shooting the hens twice');
            t.check(after.levels.reduce((a, b) => a + b, 0) === before.levels.reduce((a, b) => a + b, 0) - 1, `the best coop burnt a level down (${before.levels} → ${after.levels})`);
            t.check(after.tomas === 1 && (await t.text('.dialog.report')).includes(M.toma.hens(shot.n)), 'a card of what was lost');
            await t.click(M.toma.ok);
            t.check(await t.farm((f) => f.world.threat?.kind === 'fox' && !f.world.threat.stopper), 'the zorro slips in behind them');
            await t.farm((f) => { f.world.threat = null; });
            await t.waitFor(dialog, 6000);
            t.check((await t.text(dialog)).includes('¿Ahora sí?'), 'and the jefe asks again');
            await t.click(M.accept);
            t.check(await t.text('.explain-title') === TEXT.explainTitle.muchachos, 'taken on: a card says what they do');
            await t.click(TEXT.explainOk);
            const hens = await t.farm((f) => f.state.hens);
            await t.farm((f) => import(new URL('resources/scripts/chicken-farm/threats.js', location.href)).then((T) => {
                f.world.threat = null;
                T.spawn(f.world, 'fox');
            }));
            await t.advanceUntil((f) => !f.world.threat, 20);
            t.check(await t.farm((f) => f.world.corpses.some((c) => c.kind === 'fox')), 'the zorro lies dead at the fence');
            t.check(await t.farm((f) => f.state.hens) === hens, 'and no hen was lost');
            t.check(M.shot.includes(await t.text('.bubble')), 'David says so');
            const cut = await t.farm((f) => {
                const before = { pesos: f.state.pesos, earned: f.state.stats.earned };
                f.advance(125);
                return { share: 0.05, taken: f.state.stats.muchachos, earned: f.state.stats.earned - before.earned, next: f.state.muchachos.cut, vacuna: f.state.vacunaTimer };
            });
            t.check(cut.taken > 0 && Math.abs(cut.taken - cut.earned * cut.share) < cut.earned * 0.01 + 1000, `two minutes on, their 5% (${cut.taken} of ${cut.earned})`);
            t.check(cut.next === 0.1, 'and the next cut is 10%');
            const sicarios = await t.farm(async (f) => {
                const SI = await import(new URL('resources/scripts/chicken-farm/sicarios.js', location.href));
                f.state.sicarios = { timer: 0.01 };
                f.advance(0.05);
                return { moto: !!f.world.sicarios, due: SI.sicariosDue(f.state, 1e6) };
            });
            t.check(!sicarios.moto && sicarios.due === 'muchachos', 'los sicarios turn around');
        },
    },
    {
        name: 'vender la finca: their cut at its top brings el patrón\'s letter, sold: la abuela counts the blessings, a new farm',
        save: () => {
            const s = endGame();
            s.gallera.level = 2;
            s.muchachos = { phase: 'on', timer: 1, cut: 0.4, since: 0, asked: true };
            Object.assign(s.stats, { earned: 6e8, muertos: 7, sicariosKilled: 2 });
            s.tips = s.tips.filter((id) => id !== 'bendiciones');
            return s;
        },
        async run(t) {
            const P = TEXT.muchachos.patron;
            const B = TEXT.bendiciones;
            await t.farm((f) => f.advance(2));
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('no son los míos'), 'their 40% reached el patrón: his letter');
            await t.reloadKeepingState();
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('Le compro la finca'), 'it waits over a reload');
            const gain = await t.farm(async (f) => (await import(new URL('resources/scripts/chicken-farm/bendiciones.js', location.href))).blessingsFor(f.state));
            await t.click(P.sell);
            await t.waitFor('.dialog.report');
            const card = await t.text('.dialog.report');
            t.check(card.includes(B.title) && card.includes(B.sins('9')), 'la abuela\'s confession, the dead counted');
            t.check(gain.sins === 3 && card.includes(`${gain.total} 🙏`), `${gain.earned} blessings for the pesos and ${gain.sins} begged for`);
            await t.click(B.ok);
            await t.page.waitForFunction(() => window.farm?.state.hens === 1, null, { timeout: 8000 });
            const next = await t.farm((f) => ({ b: f.state.bendiciones, pesos: f.state.pesos, muchachos: f.state.muchachos, tips: f.state.tips.length, coops: f.state.coops.length }));
            t.check(next.b.n === gain.total && next.b.fincas === 1 && next.b.earned >= 6e8, `a new farm with ${next.b.n} blessings`);
            t.check(next.muchachos === null && next.coops === 1 && next.tips > 10, 'from scratch, but nothing explained twice');
            t.check(await t.page.locator('.scene-host').getAttribute('data-dark') === '0', 'and bright again');
            await t.waitFor('.dialog.explain', 6000);
            t.check(await t.text('.explain-title') === TEXT.explainTitle.bendiciones, 'a card says what the blessings do');
            t.check((await t.page.locator('.stat', { hasText: '🙏' }).locator('.value').textContent()) === String(gain.total), 'and the 🙏 shows them');
        },
    },
    {
        name: 'vender la finca: after two tomas el patrón writes, a no means la ruleta rusa, and he gets the finca anyway',
        save: () => {
            const s = endGame();
            s.gallera.level = 2;
            s.muchachos = { phase: 'refused', timer: 1e6, cut: 0, since: 0, asked: true, tomas: 2, letter: 'due' };
            s.stats.earned = 3e8;
            return s;
        },
        async run(t) {
            const P = TEXT.muchachos.patron;
            await t.farm((f) => f.advance(0.1));
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('tiros todas las noches'), 'the war on his road: his letter');
            await t.click(P.refuse);
            await t.waitForText(T.spin, 8000);
            await t.click(T.spin);
            await t.rig(0.99); // the empty chamber
            await t.click(T.pull);
            await t.waitForText(T.goHome, 6000);
            await t.rig(null);
            t.check((await t.text('.dialog.rusa')).includes('Usted tiene suerte'), 'he lives, and el patrón takes the finca anyway');
            await t.click(T.goHome);
            await t.waitFor('.dialog.report');
            t.check((await t.text('.dialog.report')).includes('shaking hand'), 'the confession');
            await t.click(TEXT.bendiciones.ok);
            await t.page.waitForFunction(() => window.farm?.state.hens === 1, null, { timeout: 8000 });
            t.check(await t.farm((f) => f.state.bendiciones.fincas === 1 && f.state.bendiciones.n > 0), 'a new farm, the blessings kept');
        },
    },
    {
        name: 'copy save: the pause menu hands over the save, with time played and goals',
        save: () => endGame(),
        async run(t) {
            await t.farm((f) => f.advance(130));
            // No clipboard (as in some browsers): the JSON shows up to copy by hand.
            await t.page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
            await t.page.keyboard.press('p');
            await t.click(TEXT.pause.copy);
            const json = await t.page.locator('.pause-json').inputValue();
            const save = JSON.parse(json);
            t.check(save.stats.played >= 130, `time played is in it (${Math.round(save.stats.played)} s)`);
            t.check(save.history.length >= 3 && save.history.at(-1)[0] >= 120, `a sample a minute (${save.history.length})`);
            t.check(save.hens === (await t.farm((f) => f.state.hens)), 'and the farm itself');
        },
    },
    {
        name: 'oficina letter: the messenger rides up, the letter is paid',
        save: () => endGame({ dead: OFICINA.every }),
        async run(t) {
            await t.farm((f) => f.advance(2));
            t.check(await t.farm((f) => !!f.world.mensajero), 'the kid on the bicycle set off');
            await t.advanceUntil((f) => !!f.state.oficina.letter, 60);
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('Estimado don David'), 'the first letter is the polite one');
            const before = await t.farm((f) => ({ pesos: f.state.pesos, demand: f.state.oficina.letter.demand }));
            await t.click(T.pay(''));
            const after = await t.farm((f) => ({ pesos: f.state.pesos, letter: f.state.oficina.letter, level: f.state.oficina.level }));
            t.check(after.letter === null && after.level === 0, 'paid: the matter is closed');
            t.check(before.pesos - after.pesos === before.demand, `paid exactly the demand (${before.demand})`);
        },
    },
    {
        name: 'oficina letter: torn up twice, then the invitation is accepted',
        save: () => endGame({ letter: { level: 0, n: 3, demand: 1e8 } }),
        async run(t) {
            await t.waitFor(dialog);
            await t.click(T.ignore);
            t.check(await t.farm((f) => f.state.oficina.level) === 1, 'torn up: la oficina escalates to the sufragio');
            await t.farm((f) => { f.state.oficina.letter = { level: 1, n: 3, demand: 1e8 }; });
            await t.reloadKeepingState();
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('funeral card'), 'the second letter is the funeral card');
            await t.click(T.ignore);
            t.check(await t.farm((f) => f.state.oficina.level) === 2, 'torn up again: the vacuna doubles');
            await t.farm((f) => { f.state.oficina.letter = { level: 2, n: 3, demand: 0 }; });
            await t.reloadKeepingState();
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('El Patrón'), 'the third is el patrón\'s invitation');
            await t.click(T.accept);
            t.check(await t.farm((f) => f.state.oficina.deal && !!f.state.channels.lavado?.on), 'accepted: the deal, and the camioneta under Sales');
            const stats = await t.farm((f, every) => { f.advance(every * 2 + 5); return { sold: f.state.stats.lavado, vacuna: !!f.world.vacuna }; }, LAVADO.every);
            t.check(stats.sold > 0, `the camioneta bought eggs (${stats.sold} pesos)`);
            t.check(!stats.vacuna, 'no vacuna came');
        },
    },
    {
        name: 'oficina messenger: shot on the road, the letter comes out of his backpack',
        save: () => endGame({ dead: OFICINA.every - 1 }),
        async run(t) {
            // One more dead sends the kid now: in game time, not while the page loads in real time.
            await t.farm((f, n) => { f.state.oficina.dead = n; }, OFICINA.every);
            await t.advanceUntil((f) => f.world.mensajero?.x > 30, 30);
            const x = await t.farm((f) => f.world.mensajero.x);
            const shot = await t.farm((f, [x, y]) => f.shoot(x, y), [x, ROAD_Y - 6]);
            t.check(shot?.mensajero, 'the shot hit the kid');
            await t.waitFor(dialog);
            const o = await t.farm((f) => f.state.oficina);
            t.check(o.letter && o.dead === 1, 'the letter arrived, and he counts as one more dead');
            t.check(await t.farm((f) => f.world.corpses.some((c) => c.kind === 'mensajero')), 'his body lies on the road');
        },
    },
    {
        name: 'oficina messenger: shot on his way home, no second letter',
        save: () => endGame({ dead: OFICINA.every }),
        async run(t) {
            await t.advanceUntil((f) => !!f.state.oficina.letter, 60);
            await t.waitFor(dialog);
            await t.click(T.pay(''));
            // The click waits in real time and the kid may be home already: put him at the gate, riding off, as he was.
            const x = await t.farm((f, gateX) => { f.world.mensajero = { x: gateX - 20, phase: 'leaving', flip: true }; return gateX - 20; }, OFICINA.gateX);
            const shot = await t.farm((f, [x, y]) => f.shoot(x, y), [x, ROAD_Y - 6]);
            t.check(shot?.mensajero, 'the shot hit the kid');
            await t.page.waitForTimeout(1500);
            t.check(await t.farm((f) => f.state.oficina.letter) === null, 'no letter came out of his backpack');
            t.check(!(await t.visible(dialog)), 'no dialog came up');
            t.check((await t.text('.bubble')) === T.shotMessengerHome, 'David knows he had already delivered');
        },
    },
    {
        name: 'taps: David talks about the farm, plucked hens shiver, the dog wags',
        save: () => {
            const s = endGame();
            s.planta.desplume = true; // naked, no ruanas
            s.defences = ['firulais'];
            return s;
        },
        async run(t) {
            const Q = TEXT.quips;
            const lines = [];
            for (let i = 0; i < 8; i++) {
                await t.page.locator('.face').click();
                lines.push(await t.text('.bubble'));
                await t.page.locator('.face').click(); // closes the bubble
            }
            const topical = Object.values(Q.david).flat();
            t.check(lines.every((l) => topical.includes(l) || TEXT.davidTaps.includes(l)), 'every line is one of David\'s');
            t.check(lines.some((l) => topical.includes(l)), `some are about the farm (${lines.filter((l) => topical.includes(l)).length} of 8)`);
            t.check(lines.every((l, i) => i === 0 || l !== lines[i - 1]), 'never the same line twice running');
            const floater = async (fn) => {
                await t.farm(fn);
                return t.page.locator('.floater').last().textContent();
            };
            const hen = await floater((f) => { const h = f.world.hens.find((h) => h.mode !== 'inside'); f.tap(h.x, h.y - 6); });
            t.check(Q.hen.naked.includes(hen), `a plucked hen shivers ("${hen}")`);
            await t.farm((f) => f.advance(5)); // Firulais walks to his spot
            const dog = await floater((f) => { const p = f.world.pets.find((p) => p.kind === 'dog'); f.tap(p.x, p.y - 6); });
            t.check(Q.pet.dog.includes(dog), `Firulais answers ("${dog}")`);
        },
    },
    {
        name: 'oficina camioneta: blown up by la escopeta, la ruleta rusa follows',
        save: () => {
            const s = withDeal();
            s.channels.lavado.timer = LAVADO.visit.stay - 1; // parked at the gate
            return s;
        },
        async run(t) {
            await t.farm((f) => f.advance(0.1));
            const shot = await t.farm((f, [x, y]) => f.shoot(x, y), [LAVADO.visit.stopX, ROAD_Y - 4]);
            t.check(shot?.camioneta, 'the camioneta blew up');
            const o = await t.farm((f) => ({ ruleta: f.state.oficina.ruleta, deal: f.state.oficina.deal, channel: !!f.state.channels.lavado, police: !!f.world.policeLater }));
            t.check(o.ruleta && !o.deal && !o.channel, 'the deal is off and el patrón wants a word');
            t.check(!o.police, 'nobody calls the police about it');
            await t.waitForText(T.spin, 8000);
            t.check(await t.farm((f) => f.frozen()), 'the farm stands still under la ruleta rusa');
        },
    },
    {
        name: 'ruleta rusa: survived, el patrón keeps cash, a channel or nothing',
        save: () => endGame({ ruleta: true }),
        async run(t) {
            // pick(OFICINA.stings) draws once: low, middle and high rolls land on the three stings.
            const seen = new Set();
            for (const roll of [0.01, 0.6, 0.99]) {
                await t.reload(endGame({ ruleta: true }));
                await t.waitForText(T.spin);
                const before = await t.farm((f) => ({ pesos: f.state.pesos, channels: Object.keys(f.state.channels).length }));
                await t.click(T.spin);
                await t.rig(0.99); // the empty chamber
                await t.click(T.pull);
                await t.rig(roll); // what el patrón keeps
                await t.waitForText(T.goHome, 6000);
                await t.rig(null);
                const after = await t.farm((f) => ({ pesos: f.state.pesos, channels: Object.keys(f.state.channels).length, o: f.state.oficina }));
                const kind = after.pesos < before.pesos ? 'cash' : after.channels < before.channels ? 'channel' : 'nothing';
                seen.add(kind);
                t.check(!after.o.ruleta && after.o.level === 0 && after.o.dead === 0, `roll ${roll}: la oficina starts over (${kind})`);
                if (kind === 'cash') t.check(before.pesos - after.pesos === Math.round((before.pesos * OFICINA.cash) / 1000) * 1000, 'the cash sting takes 30%');
                await t.click(T.goHome);
                t.check(!(await t.farm((f) => f.frozen())), 'back home, the farm runs again');
            }
            t.check(seen.size === 3, `all three stings came up (${[...seen].join(', ')})`);
        },
    },
    {
        name: 'ruleta rusa: the bullet wipes the save, David lies dead on the title screen',
        save: () => endGame({ ruleta: true }),
        async run(t) {
            await t.waitForText(T.spin);
            await t.click(T.spin);
            await t.rig(0); // the bullet
            await t.click(T.pull);
            await t.rig(null);
            await t.waitForText(T.restart, 7000);
            t.check(await t.page.evaluate((key) => localStorage.getItem(key) === null, SAVE_KEY), 'the save is gone');
            await t.click(T.restart);
            await t.page.waitForSelector('.title-screen');
            t.check(!t.page.url().includes('nointro'), 'the reload shows the title screen');
            t.check((await t.text('.title-tagline')) === TEXT.title.ripTagline, 'the tagline mourns him');
            t.check((await t.page.locator('.title-btn').allTextContents()).join('|') === TEXT.title.newGame, 'only New game is offered');
            await t.page.locator('.title-btn').first().click();
            await t.page.waitForSelector('.title-screen', { state: 'detached' });
            t.check(await t.page.evaluate(() => localStorage.getItem('egg-finca-rip') === null), 'a new farm buries him');
        },
    },
    {
        name: 'gallera: a rival comes up the hill, a bet is won, and the sicarios are on their way',
        save: () => {
            const s = endGame();
            s.gallera.timer = 1;
            return s;
        },
        async run(t) {
            await t.advanceUntil((f) => !!f.state.gallera.rival, 10);
            await t.farm((f) => { f.state.gallera.rival.tramposo = false; }); // an honest one: he walks straight to the pit
            await t.advanceUntil((f) => f.state.gallera.rival && !f.state.gallera.rival.walk, 60);
            await t.farm((f, [x, y]) => f.tap(x, y), [GALLERA.x, GALLERA.y]);
            const bet = GALLERA.levels[0].bets[0];
            const before = await t.farm((f) => f.state.pesos);
            await t.page.waitForTimeout(700);
            await t.page.locator('button.price', { hasText: '💰' }).first().click();
            const fight = await t.farm((f) => f.state.gallera.fight);
            t.check(fight && fight.bet === bet, `the bet is placed (${bet}), the gallo is in the pit`);
            t.check(before - await t.farm((f) => f.state.pesos) === bet, 'and paid');
            t.check(!(await t.visible('.coop-panel')), 'the panel closed for the fight');
            await t.farm((f) => { f.state.gallera.fight.win = true; }); // drawn when the bet went in: this one wins
            const pesos = await t.farm((f) => f.state.pesos);
            await t.advanceUntil((f) => !f.state.gallera.fight, GALLERA.fight + 2);
            const g = await t.farm((f) => ({ pesos: f.state.pesos, wins: f.state.gallera.gallos[0].wins, beat: f.state.gallera.beat, sicarios: !!f.state.sicarios }));
            t.check(g.pesos - pesos >= bet + GA.winnings(bet), `won: the bet back and the winnings (${g.pesos - pesos})`);
            t.check(g.wins === 1, 'the gallo has a win');
            t.check(g.beat && g.sicarios, `${g.beat} won't take it well: the sicarios' timer runs`);
        },
    },
    {
        name: 'gallera tramposo: a rival stops at the cages to pour, a tap catches him',
        save: () => {
            const s = endGame();
            s.gallera.timer = 1;
            return s;
        },
        async run(t) {
            await t.advanceUntil((f) => !!f.state.gallera.rival, 10);
            await t.farm((f) => { f.state.gallera.rival.tramposo = true; });
            await t.advanceUntil((f) => f.state.gallera.rival?.walk?.phase === 'pour', 60);
            t.check(await t.farm((f) => !f.frozen()), 'the farm runs (this farm knows the tramposo: no card)');
            const spot = await t.farm((f) => ({ x: f.state.gallera.rival.walk.x, gallero: f.state.gallera.rival.gallero }));
            await t.farm((f, [x, y]) => f.tap(x, y), [spot.x, GALLERA.rival.y - 8]);
            const g = await t.farm((f) => ({ rival: f.state.gallera.rival, caught: f.state.stats.tramposos }));
            t.check(!g.rival && g.caught === 1, `caught: ${spot.gallero} goes down the hill`);
            t.check(await t.text('.bubble') === TEXT.gallera.caught(spot.gallero), 'David says so');
        },
    },
    {
        name: 'sicarios: they shoot hens, come back over a reload, and la escopeta takes the moto',
        save: () => {
            const s = endGame();
            s.gallera.beat = GALLERA.galleros[0];
            s.sicarios = { timer: 1 };
            return s;
        },
        async run(t) {
            const hens = await t.farm((f) => f.state.hens);
            await t.advanceUntil((f) => f.world.sicarios?.phase === 'shooting', 60);
            await t.advanceUntil((f) => f.world.sicarios?.hit >= 1, 20);
            const m = await t.farm((f) => ({ shots: f.world.sicarios.shots, hit: f.world.sicarios.hit }));
            t.check(await t.farm((f) => f.state.hens) <= hens - m.hit, `the parrillero shot ${m.hit} hen${m.hit > 1 ? 's' : ''}`);
            await t.reloadKeepingState();
            const back = await t.farm((f) => f.world.sicarios && { shots: f.world.sicarios.shots, hit: f.world.sicarios.hit, phase: f.world.sicarios.phase });
            t.check(back?.phase === 'coming', 'reloaded: they come back along the road');
            t.check(back?.shots === m.shots && back?.hit === m.hit, `with the rounds he had left (${back?.shots} of ${m.shots}), not a full magazine`);
            await t.farm((f) => f.advance(1));
            const before = await t.farm((f) => f.state.pesos);
            const x = await t.farm((f) => f.world.sicarios.x);
            const shot = await t.farm((f, [x, y]) => f.shoot(x, y), [x, ROAD_Y - 10]);
            t.check(shot?.sicarios?.killed === 2 && shot.sicarios.crashed, 'la escopeta hit the tank: both riders, and the moto is a wreck');
            t.check(shot?.sicarios?.loot > 0 && await t.farm((f) => f.state.pesos) - before >= shot.sicarios.loot, 'the parrillero\'s jacket paid');
            const after = await t.farm((f) => ({ moto: f.world.sicarios, bodies: f.world.corpses.filter((c) => c.kind === 'sicario').length, police: !!f.world.policeLater || !!f.world.police }));
            t.check(!after.moto && after.bodies === 2, 'two bodies on the road');
            t.check(!after.police, 'nobody calls the police: un ajuste de cuentas');
        },
    },
    {
        name: 'colecta: a nephew shot by the sicarios, his mother asks, a no costs nothing',
        save: () => endGame(),
        async run(t) {
            const F = TEXT.escopeta.family;
            const mourn = (f) => import(new URL('resources/scripts/chicken-farm/escopeta.js', location.href)).then((E) => {
                E.mournNephews(f.world, ['El sobrino'], true);
                f.world.familyLater.timer = 0.5;
            });
            await t.farm(mourn);
            await t.advanceUntil((f) => f.world.family?.phase === 'here', 60);
            await t.waitFor(dialog);
            t.check((await t.text(dialog)).includes('from a moto'), 'she knows it was the sicarios: a colecta, not a demand');
            let before = await t.farm((f) => f.state.pesos);
            await t.click(F.decline);
            t.check(await t.farm((f) => f.state.pesos) === before, 'declined: not a peso gone');
            t.check(await t.text('.bubble') === F.declined, 'she walks back down the road');
            // Again, and this time David gives.
            await t.reload(endGame());
            await t.farm(mourn);
            await t.advanceUntil((f) => f.world.family?.phase === 'here', 60);
            await t.waitFor(dialog);
            const demand = await t.farm((f) => f.world.family.demand);
            before = await t.farm((f) => f.state.pesos);
            await t.click(F.give(''));
            t.check(before - await t.farm((f) => f.state.pesos) === demand, `gave the colecta (${demand})`);
            t.check((await t.text('.bubble')).includes('for the colecta'), 'she hugs him');
        },
    },
    {
        name: 'title screen: a saved farm gets a tagline and Continuar',
        save: () => withDeal(),
        async run(t) {
            const url = new URL(t.page.url());
            url.search = ''; // no ?nointro: the title screen
            await t.page.goto(url.href);
            await t.page.waitForSelector('.title-screen');
            const all = Object.values(TEXT.quips.tagline).flat();
            const line = await t.text('.title-tagline');
            t.check(all.includes(line), `the tagline is one of them ("${line}")`);
            t.check((await t.page.locator('.title-btn').allTextContents()).some((b) => b.includes(TEXT.title.continue)), 'Continuar is offered');
            await t.page.locator('.title-btn', { hasText: TEXT.title.continue }).click();
            await t.page.waitForSelector('.title-screen', { state: 'detached' });
            t.check(true, 'the farm opens');
        },
    },
    {
        name: 'oficina away: the camioneta keeps buying, and the Fiscalía raids',
        save: () => {
            const s = withDeal();
            s.savedAt = Date.now() - 3 * 3600 * 1000; // three hours away: ~90 pickups
            s.channels.tienda.on = s.channels.super.on = false; // every egg goes to the camioneta (a raid needs eggs in the pickup)
            return s;
        },
        async run(t) {
            await t.waitFor('.dialog.report');
            const stats = await t.farm((f) => f.state.stats);
            t.check(stats.lavado > 0, `the camioneta bought while away (${stats.lavado} pesos)`);
            t.check(stats.incautado > 0, `the Fiscalía seized ${stats.incautado} while away`);
            const rows = await t.page.locator('.dialog.report .report-label').allTextContents();
            t.check(rows.some((r) => /fiscal|allanamiento|raid/i.test(r)), `the report has a row for the raids (rows: ${rows.join(', ')})`);
        },
    },
];

/* ---------- the browser ---------- */

function findPlaywright() {
    const roots = [];
    if (process.env.PLAYWRIGHT_PATH) roots.push(process.env.PLAYWRIGHT_PATH);
    const npx = join(homedir(), '.npm/_npx');
    if (existsSync(npx)) {
        for (const d of readdirSync(npx)) {
            const nm = join(npx, d, 'node_modules');
            if (existsSync(join(nm, 'playwright/package.json'))) roots.push(nm);
        }
    }
    for (const nm of roots) {
        try {
            return createRequire(join(nm, 'x.js'))('playwright');
        } catch {
            // Try the next one.
        }
    }
    try {
        return createRequire(import.meta.url)('playwright');
    } catch {
        return null;
    }
}

/** The newest Chromium in Playwright's browser cache (headless shell first). */
function cachedChromium() {
    const cache = process.platform === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright') : join(homedir(), '.cache/ms-playwright');
    if (!existsSync(cache)) return null;
    const dirs = readdirSync(cache).filter((d) => /^chromium(_headless_shell)?-\d+$/.test(d))
        .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]) || (a.includes('headless') ? -1 : 1));
    for (const d of dirs) {
        const found = walk(join(cache, d), 4).find((p) => /(chrome-headless-shell|Chromium|chrome)$/.test(p) && statSync(p).isFile());
        if (found) return found;
    }
    return null;
}

function walk(dir, depth) {
    if (depth < 0) return [];
    let out = [];
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) out = out.concat(walk(p, depth - 1));
        else out.push(p);
    }
    return out;
}

async function launch(chromium, headed) {
    try {
        return await chromium.launch({ headless: !headed });
    } catch (first) {
        const exe = process.env.CHROMIUM_PATH || cachedChromium();
        if (!exe) throw first;
        return chromium.launch({ headless: !headed, executablePath: exe });
    }
}

/* ---------- a static server for the repo ---------- */

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };

function serve() {
    const server = createServer((req, res) => {
        const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
        const file = join(ROOT, path || 'index.html');
        if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) {
            res.writeHead(404).end();
            return;
        }
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(readFileSync(file));
    });
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ---------- one scenario ---------- */

/**
 * Math.random, seeded (mulberry32), installed before the game loads. A
 * scenario can rig it: every draw returns `value` until it's rigged again
 * or reset with null.
 */
function seededRandom(seed) {
    let a = seed >>> 0;
    const next = () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let x = a;
        x = Math.imul(x ^ (x >>> 15), x | 1);
        x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    window.__rigged = null;
    Math.random = () => (window.__rigged ?? next());
}

async function runScenario(browser, base, scenario) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await context.addInitScript(seededRandom, 20261224);
    // The save goes in once per load that asks for it (window.name carries it across a reload).
    await context.addInitScript(([key]) => {
        if (window.name.startsWith('save:')) {
            localStorage.setItem(key, window.name.slice(5));
            window.name = '';
        }
    }, [SAVE_KEY]);

    const failures = [];
    const t = {
        page,
        check(ok, what) {
            if (!ok) failures.push(what);
            console.log(`    ${ok ? '✓' : '✗'} ${what}`);
        },
        /** Runs fn(window.farm, arg) in the page. */
        farm: (fn, arg) => page.evaluate(([src, a]) => new Function('f', 'a', `return (${src})(f, a)`)(window.farm, a), [fn.toString(), arg]),
        /** Game time in 1 s steps until cond(farm) holds, at most `seconds`. */
        async advanceUntil(cond, seconds) {
            for (let i = 0; i < seconds; i++) {
                if (await t.farm(cond)) return true;
                await t.farm((f) => f.advance(1));
            }
            t.check(await t.farm(cond), `reached in ${seconds} s of game time: ${cond.toString().slice(0, 60)}`);
            return false;
        },
        waitFor: (selector, timeout = 5000) => page.waitForSelector(selector, { timeout }),
        waitForText: (text, timeout = 5000) => page.locator('button', { hasText: text }).first().waitFor({ timeout }),
        visible: (selector) => page.locator(selector).first().isVisible(),
        text: (selector) => page.locator(selector).first().textContent(),
        /** Clicks the button whose label contains `label` (dialogs ignore taps in their first 600 ms). */
        async click(label) {
            await page.waitForTimeout(700);
            await page.locator('button', { hasText: label }).first().click();
            await page.waitForTimeout(150);
        },
        rig: (value) => page.evaluate((v) => { window.__rigged = v; }, value),
        /** Opens the game on `save` (a state object), or with no save at all. */
        async load(save) {
            await page.goto('about:blank');
            await page.evaluate(([s]) => { window.name = s ? `save:${s}` : ''; }, [save ? JSON.stringify(save) : '']);
            await page.goto(`${base}/chicken-farm.html?nointro&test`);
            await page.waitForFunction(() => window.farm, null, { timeout: 8000 });
        },
        reload: (save) => t.load(save),
        /** Saves the live farm (as a closing tab would) and opens it again. */
        async reloadKeepingState() {
            const save = await page.evaluate(() => { window.farm.persist(); return JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('egg-finca-save')))); });
            await t.load(save);
        },
    };

    const started = Date.now();
    let crash = null;
    try {
        await t.load(scenario.save?.());
        await scenario.run(t);
    } catch (e) {
        crash = e.message.split('\n')[0];
    }
    if (crash) failures.push(`crashed: ${crash}`);
    for (const e of errors) failures.push(`page error: ${e}`);
    let shot = null;
    if (failures.length) {
        shot = join(tmpdir(), `egg-finca-e2e-${scenario.name.split(':')[0].replace(/\W+/g, '-')}-${Date.now()}.png`);
        await page.screenshot({ path: shot }).catch(() => { shot = null; });
    }
    await context.close();
    return { failures, shot, ms: Date.now() - started, crash, errors };
}

/* ---------- main ---------- */

const args = process.argv.slice(2);
if (args.includes('--list')) {
    for (const s of SCENARIOS) console.log(s.name);
    process.exit(0);
}
const words = args.filter((a) => !a.startsWith('--'));
const chosen = SCENARIOS.filter((s) => !words.length || words.some((w) => s.name.toLowerCase().includes(w.toLowerCase())));
if (!chosen.length) {
    console.error(`No scenario matches: ${words.join(' ')} (see --list)`);
    process.exit(1);
}

const playwright = findPlaywright();
if (!playwright) {
    console.error('Playwright not found. Run `npx playwright --version` once (it lands in npx\'s cache), or set PLAYWRIGHT_PATH to a node_modules folder that has it.');
    process.exit(1);
}
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch(playwright.chromium, args.includes('--headed'));

let failed = 0;
for (const scenario of chosen) {
    console.log(`\n${scenario.name}`);
    const r = await runScenario(browser, base, scenario);
    for (const f of r.failures.filter((f) => f.startsWith('crashed') || f.startsWith('page error'))) console.log(`    ✗ ${f}`);
    if (r.failures.length) failed++;
    console.log(`  ${r.failures.length ? '✗ FAIL' : '✓ pass'} (${(r.ms / 1000).toFixed(1)} s)${r.shot ? `  screenshot: ${r.shot}` : ''}`);
}
await browser.close();
server.close();
console.log(`\n${chosen.length - failed}/${chosen.length} passed`);
process.exit(failed);
