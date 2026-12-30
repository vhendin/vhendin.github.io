/*
 * David's Chicken Farm — sound effects and music, synthesised with the Web Audio API
 * (no audio files): square/triangle/saw blips and filtered noise in a
 * chiptune style.
 *
 * Browsers only allow sound after a user gesture, so the AudioContext starts
 * on the first tap or key press. Effects and music are on by default; the 🔊
 * and 🎵 toggles turn each off, and the choices are kept in localStorage
 * (apart from the save, so "New game" keeps them). Each effect has a minimum
 * gap between plays and only so many sounds play at once, so a busy farm
 * doesn't turn into noise.
 *
 * The music is a step sequencer: a 16-bar chiptune cumbia in A minor, looped,
 * quieter than the effects. When something attacks the farm (setMood('tense'))
 * it stops with a record scratch and a tense 2-bar loop plays until it's over;
 * then the cumbia picks up again at the bar where it stopped.
 *
 * As the darkness shows (setDarkness, darkness.js) the radio wears down:
 * the cumbia slows, goes muffled and out of tune, and loses its instruments
 * one by one (the güira's quick strokes, the güira, the tambora and the
 * accordion's chords) until a slow, lonely lead plays low over a bombo and
 * the crackle of the record.
 */

const MUTE_KEY = 'egg-finca-muted';
const VOLUME = 0.22;
const MAX_VOICES = 14;
const GAP = 0.05; // default seconds between two plays of one effect
const MUSIC_KEY = 'egg-finca-music-off';
const MUSIC_VOLUME = 0.1;
const STEP = 60 / 96 / 4; // a 16th note at 96 BPM: a bar is 2,5 s
const AHEAD = 0.12; // seconds of music scheduled ahead of the clock
// The cumbia per step of darkness (0–4): how much longer a 16th lasts (96 BPM → 73) and where the radio's lowpass sits.
const WORN = {
    tempo: [1, 1.05, 1.12, 1.2, 1.32],
    muffle: [18000, 7000, 4500, 3000, 2000],
};

/** A4 = 440 Hz; `s` semitones up (or down). */
const note = (s) => 440 * 2 ** (s / 12);
const C5 = 3;
const E5 = 7;
const G5 = 10;
const C6 = 15;

/*
 * The cumbia, in semitones from A4. Every bar has a chord; the bass plays its
 * root and fifth, the accordion stabs it on the off-beats. The lead is one
 * list of [semitone or null for a rest, length in 16ths] per bar (16 per bar).
 */
const CHORDS = { Am: [0, 3, 7], Dm: [5, 8, 12], E: [7, 11, 14], Bb: [1, 5, 8] };
const BASS = { Am: [-24, -17], Dm: [-19, -12], E: [-17, -10], Bb: [-23, -16] };
const CUMBIA = {
    chords: ['Am', 'Am', 'E', 'E', 'Am', 'Dm', 'E', 'Am', 'Dm', 'Am', 'E', 'Am', 'Dm', 'Am', 'E', 'Am'],
    lead: [
        [[7, 2], [12, 2], [12, 2], [11, 2], [12, 4], [7, 4]],
        [[8, 2], [7, 2], [5, 2], [3, 2], [5, 4], [null, 4]],
        [[11, 2], [11, 2], [8, 2], [11, 2], [14, 4], [11, 4]],
        [[12, 2], [11, 2], [8, 2], [7, 2], [5, 4], [null, 4]],
        [[7, 2], [12, 2], [12, 2], [11, 2], [12, 4], [15, 4]],
        [[17, 2], [15, 2], [14, 2], [12, 2], [14, 4], [8, 4]],
        [[7, 2], [8, 2], [11, 2], [14, 2], [12, 2], [11, 2], [8, 4]],
        [[12, 6], [null, 2], [7, 2], [11, 2], [12, 4]],
        [[17, 4], [17, 2], [15, 2], [17, 4], [20, 4]],
        [[19, 4], [15, 2], [12, 2], [15, 8]],
        [[14, 4], [14, 2], [11, 2], [14, 2], [17, 2], [14, 4]],
        [[12, 8], [null, 4], [7, 2], [8, 2]],
        [[8, 2], [12, 2], [17, 2], [12, 2], [20, 4], [17, 4]],
        [[19, 2], [17, 2], [15, 2], [12, 2], [15, 4], [12, 4]],
        [[11, 2], [14, 2], [17, 2], [20, 2], [19, 4], [17, 2], [14, 2]],
        [[12, 4], [null, 2], [7, 2], [12, 4], [null, 4]],
    ],
};
/** The attack loop: two bars, A minor and B flat, over and over. */
const TENSE = { chords: ['Am', 'Bb'] };

export function createAudio() {
    let ctx = null;
    let out = null;
    let noiseBuf = null;
    let muted = false;
    try {
        muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
        // No storage (private mode): sound on, not remembered.
    }
    let musicOut = null;
    let musicOn = true;
    let held = false; // the game is paused: the music waits with it
    try {
        musicOn = localStorage.getItem(MUSIC_KEY) !== '1';
    } catch {
        // No storage: music on, not remembered.
    }
    let voices = 0;
    const last = {};
    let wear = 0; // the darkness (0–4): see WORN
    let muffle = null; // the music's lowpass

    function start() {
        if (ctx) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        ctx = new Ctx();
        out = ctx.createGain();
        out.gain.value = muted ? 0 : VOLUME;
        out.connect(ctx.destination);
        musicOut = ctx.createGain();
        musicOut.gain.value = musicOn && !held ? MUSIC_VOLUME : 0;
        muffle = ctx.createBiquadFilter();
        muffle.type = 'lowpass';
        muffle.frequency.value = WORN.muffle[wear];
        musicOut.connect(muffle).connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        startMusic();
    }
    for (const type of ['pointerdown', 'keydown']) {
        document.addEventListener(type, () => {
            start();
            if (ctx?.state === 'suspended' && !document.hidden) ctx.resume();
        }, { capture: true });
    }
    // A hidden tab makes no sound (and the game loop stops anyway).
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend();
        else ctx.resume();
    });

    /** Effects count towards MAX_VOICES while they sound; music notes don't. */
    function count(node, dest) {
        if (dest !== out) return;
        voices += 1;
        node.onended = () => { voices -= 1; };
    }

    /** An oscillator note at time `t` (seconds from now): pitch `freq` (gliding to `to`), fading over `dur`. */
    function tone(t, { freq, to, dur, type = 'square', vol = 0.3, attack = 0.005, vibrato = 0, rate = 18, detune = 0, sustain = false, dest = out }) {
        const at = ctx.currentTime + t;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.detune.value = detune;
        o.frequency.setValueAtTime(freq, at);
        if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
        if (vibrato) {
            const lfo = ctx.createOscillator();
            const depth = ctx.createGain();
            lfo.frequency.value = rate;
            depth.gain.value = vibrato;
            lfo.connect(depth).connect(o.frequency);
            lfo.start(at);
            lfo.stop(at + dur + 0.05);
        }
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol, at + attack);
        // Sustained (music) notes hold their volume and let go at the end; the rest fade from the start.
        if (sustain) g.gain.setValueAtTime(vol, Math.max(at + attack, at + dur - 0.04));
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g).connect(dest);
        count(o, dest);
        o.start(at);
        o.stop(at + dur + 0.05);
    }

    /** Filtered white noise at time `t`: `filter` type at `freq` Hz (sweeping to `to`), fading over `dur`. */
    function noise(t, { dur, vol = 0.3, filter = 'lowpass', freq = 1200, to, q = 1, attack = 0.003, dest = out }) {
        const at = ctx.currentTime + t;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = filter;
        f.Q.value = q;
        f.frequency.setValueAtTime(freq, at);
        if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol, at + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        src.connect(f).connect(g).connect(dest);
        count(src, dest);
        src.start(at);
        src.stop(at + dur + 0.05);
    }

    /** Notes one after another: [semitone, seconds] pairs. */
    function tune(notes, { type = 'square', vol = 0.22, gap = 0 } = {}) {
        let t = 0;
        for (const [s, d] of notes) {
            if (s !== null) tone(t, { freq: note(s), dur: d * 1.1, type, vol });
            t += d + gap;
        }
    }

    /* ---------- the music ---------- */

    let mood = 'calm'; // 'calm': the cumbia; 'tense': the attack loop
    let timer = null; // the scheduler's interval while music plays
    let nextAt = 0; // clock time of the next 16th
    let step = 0; // 16ths since the current loop started
    let calmBar = 0; // the cumbia's bar to pick up at after an attack

    /** A music note at clock time `at`, `steps` 16ths long. */
    function m(at, opts) {
        tone(at - ctx.currentTime, { ...opts, dest: musicOut });
    }
    function hit(at, opts) {
        noise(at - ctx.currentTime, { ...opts, dest: musicOut });
    }

    /** One 16th of the cumbia: güira, bombo, tambora, bass, accordion chords and the lead, worn down by the darkness. */
    function cumbiaStep(i, at) {
        const bar = Math.floor(i / 16) % CUMBIA.chords.length;
        const pos = i % 16;
        const chord = CUMBIA.chords[bar];
        const [root, fifth] = BASS[chord];
        const len16 = STEP * WORN.tempo[wear];
        // Güira: a long scrape on the off-beat, short ones in between (chi-ki-chi-ki); worn, the quick ones go, then all of it.
        if (wear < 3) {
            if (pos % 4 === 2) hit(at, { dur: 0.1, vol: 0.11, filter: 'highpass', freq: 6000 });
            else if (wear < 2 && pos % 2 === 0) hit(at, { dur: 0.035, vol: 0.06, filter: 'highpass', freq: 6000 });
            else if (wear < 2 && pos % 4 === 3) hit(at, { dur: 0.02, vol: 0.035, filter: 'highpass', freq: 7000 });
        }
        // Bombo on 1 and 3 (by the end only on 1), the tambora on 2 and 4, with a pickup every other bar.
        if (pos === 0 || (pos === 8 && wear < 4)) m(at, { freq: 110, to: 45, dur: 0.16, type: 'sine', vol: 0.55 });
        if ((pos === 4 || pos === 12) && wear < 4) m(at, { freq: 230, to: 140, dur: 0.1, type: 'triangle', vol: wear >= 3 ? 0.15 : 0.3 });
        if (pos === 14 && bar % 2 && wear < 3) m(at, { freq: 270, to: 170, dur: 0.08, type: 'triangle', vol: 0.2 });
        // Bass: root, root, fifth, fifth, pushed a little ahead of the beat (by the end a long root and fifth).
        const bass = (wear >= 4 ? { 0: [root, 7], 8: [fifth, 7] } : { 0: [root, 3], 6: [root, 2], 8: [fifth, 3], 14: [fifth, 2] })[pos];
        if (bass) m(at, { freq: note(bass[0]), dur: bass[1] * len16 * 0.9, type: 'triangle', vol: 0.5, sustain: true });
        // Accordion chords on the off-beats (gone by the end).
        if (pos % 4 === 2 && wear < 4) for (const n of CHORDS[chord]) m(at, { freq: note(n), dur: len16 * 0.8, vol: 0.035, sustain: true });
        // The lead, a bar at a time: two squares a little out of tune with a slow wobble, like an accordion.
        // Worn, they drift further apart and wobble wider and slower; by the end one voice plays it an octave down.
        if (pos === 0) {
            let t = at;
            const spread = 7 + 3 * wear;
            const reeds = wear >= 4 ? [-spread] : [-spread, spread];
            for (const [n, len] of CUMBIA.lead[bar]) {
                if (n !== null) {
                    const freq = note(n - (wear >= 4 ? 12 : 0));
                    for (const detune of reeds) m(t, { freq, dur: len * len16 * 0.92, vol: wear >= 4 ? 0.1 : 0.07, detune, vibrato: freq * (0.006 + 0.002 * wear), rate: 5.5 - 0.5 * wear, attack: 0.01, sustain: true });
                }
                t += len * len16;
            }
        }
        // The record's crackle, from the oficina on.
        if (wear >= 3 && Math.random() < 0.25) hit(at + Math.random() * len16, { dur: 0.008, vol: 0.06, filter: 'highpass', freq: 2500 });
    }

    /** One 16th of the attack loop: a pulsing low saw, a kick on every beat, ticking and a high tremolo. */
    function tenseStep(i, at) {
        const bar = Math.floor(i / 16) % TENSE.chords.length;
        const pos = i % 16;
        const [root] = BASS[TENSE.chords[bar]];
        if (pos % 2 === 0) m(at, { freq: note(root + (pos % 4 ? 12 : 0)), dur: STEP * 1.6, type: 'sawtooth', vol: 0.22 });
        if (pos % 4 === 0) m(at, { freq: 120, to: 40, dur: 0.18, type: 'sine', vol: 0.6 });
        if (pos >= 13 && bar === 1) m(at, { freq: 200 + pos * 10, to: 120, dur: 0.08, type: 'triangle', vol: 0.25 });
        hit(at, { dur: 0.02, vol: pos % 4 === 2 ? 0.06 : 0.03, filter: 'highpass', freq: 8000 });
        if (pos % 2 === 1) m(at, { freq: note(19 + bar), dur: STEP * 0.7, type: 'triangle', vol: 0.05 });
    }

    /** Schedules the 16ths that fall within the next AHEAD seconds. */
    function schedule() {
        if (ctx.state !== 'running') return;
        // A throttled timer fell behind: skip ahead rather than play a pile of notes at once.
        if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
        while (nextAt < ctx.currentTime + AHEAD) {
            if (mood === 'calm') {
                cumbiaStep(step, nextAt);
                calmBar = Math.floor(step / 16) % CUMBIA.chords.length;
            } else tenseStep(step, nextAt);
            step += 1;
            nextAt += mood === 'calm' ? STEP * WORN.tempo[wear] : STEP;
        }
    }

    /** Starts the current loop (the cumbia at its bar, or the attack loop from the top), after `delay` seconds. */
    function startMusic(delay = 0.1) {
        if (timer || !ctx || !musicOn || held) return;
        step = mood === 'calm' ? calmBar * 16 : 0;
        nextAt = ctx.currentTime + delay;
        timer = setInterval(schedule, 25);
        schedule();
    }

    function stopMusic() {
        clearInterval(timer);
        timer = null;
    }

    /** The needle dragged across the record: what an attack sounds like to the cumbia. */
    function scratch() {
        hit(ctx.currentTime, { dur: 0.12, vol: 0.5, filter: 'bandpass', freq: 500, to: 2600, q: 4 });
        hit(ctx.currentTime + 0.12, { dur: 0.16, vol: 0.45, filter: 'bandpass', freq: 2600, to: 300, q: 4 });
        m(ctx.currentTime, { freq: 500, to: 70, dur: 0.3, type: 'sawtooth', vol: 0.25 });
    }

    /* ---------- the effects: name → [recipe, minimum gap in seconds] ---------- */

    const SOUNDS = {
        // Picking up an egg by hand: a quick rising pop.
        pick: [() => tone(0, { freq: 620, to: 1100, dur: 0.07, vol: 0.18 })],
        gold: [() => tune([[C6, 0.06], [C6 + 4, 0.06], [C6 + 7, 0.06], [C6 + 12, 0.16]], { vol: 0.16 }), 0.3],
        // Money in: the classic two-note coin.
        coin: [() => { tone(0, { freq: note(14), dur: 0.07, vol: 0.16 }); tone(0.07, { freq: note(19), dur: 0.22, vol: 0.16 }); }, 0.12],
        buy: [() => { tone(0, { freq: note(C5), to: note(G5), dur: 0.08, vol: 0.16 }); tone(0.07, { freq: note(C6), dur: 0.1, vol: 0.12 }); }],
        fanfare: [() => tune([[C5, 0.09], [E5, 0.09], [G5, 0.09], [C6, 0.3]], { vol: 0.2 }), 0.5],
        cluck: [() => { tone(0, { freq: 720, to: 480, dur: 0.06, vol: 0.12 }); tone(0.08, { freq: 820, to: 360, dur: 0.11, vol: 0.12 }); noise(0, { dur: 0.05, vol: 0.05, filter: 'bandpass', freq: 2500 }); }, 0.15],
        spoil: [() => noise(0, { dur: 0.25, vol: 0.12, freq: 700, to: 200 }), 0.4],
        nope: [() => { tone(0, { freq: 160, dur: 0.12, vol: 0.15, type: 'sawtooth' }); tone(0.13, { freq: 120, dur: 0.18, vol: 0.15, type: 'sawtooth' }); }, 0.4],
        // Threats: an alarm at the fence, a growl or a hiss when it gets in, a whoosh when it's chased off.
        warn: [() => { for (let i = 0; i < 3; i++) { tone(i * 0.16, { freq: 880, dur: 0.07, vol: 0.14 }); tone(i * 0.16 + 0.08, { freq: 660, dur: 0.07, vol: 0.14 }); } }, 1],
        growl: [() => tone(0, { freq: 95, to: 70, dur: 0.6, type: 'sawtooth', vol: 0.18, attack: 0.05, vibrato: 12 }), 1],
        hiss: [() => noise(0, { dur: 0.5, vol: 0.12, filter: 'highpass', freq: 3500, attack: 0.04 }), 1],
        shoo: [() => noise(0, { dur: 0.3, vol: 0.16, filter: 'bandpass', freq: 400, to: 3000, q: 2 }), 0.3],
        bark: [() => { tone(0, { freq: 420, to: 260, dur: 0.09, vol: 0.18, type: 'sawtooth' }); tone(0.14, { freq: 440, to: 250, dur: 0.1, vol: 0.18, type: 'sawtooth' }); }, 0.5],
        zap: [() => noise(0, { dur: 0.35, vol: 0.16, filter: 'bandpass', freq: 5000, q: 8 }), 0.5],
        // La gallera: a rooster's kikirikí (a rival at the pit), and the crowd roaring at a fight.
        crow: [() => { tone(0, { freq: 700, to: 900, dur: 0.12, type: 'sawtooth', vol: 0.1 }); tone(0.14, { freq: 950, to: 1100, dur: 0.14, type: 'sawtooth', vol: 0.1 }); tone(0.3, { freq: 1150, to: 700, dur: 0.5, type: 'sawtooth', vol: 0.1, vibrato: 30 }); }, 2],
        crowd: [() => { noise(0, { dur: 1.4, vol: 0.14, filter: 'bandpass', freq: 900, to: 1500, q: 0.7, attack: 0.25 }); noise(0.5, { dur: 0.9, vol: 0.1, filter: 'bandpass', freq: 1400, to: 700, q: 0.8, attack: 0.1 }); }, 1.5],
        // A hen killed: a thud and a cut-off squawk.
        kill: [() => { noise(0, { dur: 0.12, vol: 0.2, freq: 300 }); tone(0, { freq: 900, to: 300, dur: 0.15, vol: 0.12 }); }, 0.2],
        sad: [() => tune([[0, 0.3], [-4, 0.3], [-9, 0.7]], { type: 'triangle', vol: 0.28, gap: 0.04 }), 2],
        // La vacuna at the gate: two low, slow notes.
        ominous: [() => { tone(0, { freq: note(-24), dur: 0.5, type: 'triangle', vol: 0.3 }); tone(0.45, { freq: note(-23), dur: 0.9, type: 'triangle', vol: 0.3 }); }, 2],
        // Calling the mayor: a phone's double trill, twice.
        // The gallinazo: vultures can't call, they hiss and grunt. A sick hen: a wet little sneeze.
        croak: [() => { noise(0, { dur: 0.35, vol: 0.14, filter: 'bandpass', freq: 600, q: 3, attack: 0.03 }); tone(0.05, { freq: 110, to: 80, dur: 0.3, type: 'sawtooth', vol: 0.1, vibrato: 25 }); }, 1.5],
        sneeze: [() => { tone(0, { freq: 900, to: 1300, dur: 0.08, vol: 0.08 }); noise(0.09, { dur: 0.12, vol: 0.14, filter: 'highpass', freq: 2500, attack: 0.002 }); }, 0.4],
        // La planta: a machete coming down on the stump (a thunk and a wooden knock).
        chop: [() => { noise(0, { dur: 0.06, vol: 0.18, filter: 'lowpass', freq: 900, attack: 0.002 }); tone(0, { freq: 160, to: 70, dur: 0.12, vol: 0.14 }); }, 0.8],
        ring: [() => { for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) tone(i * 0.5 + j * 0.05, { freq: j % 2 ? 1300 : 1050, dur: 0.045, vol: 0.09 }); }, 1],
        horn: [() => { tone(0, { freq: 500, dur: 0.18, vol: 0.12 }); tone(0, { freq: 630, dur: 0.18, vol: 0.1 }); tone(0.26, { freq: 500, dur: 0.3, vol: 0.12 }); tone(0.26, { freq: 630, dur: 0.3, vol: 0.1 }); }, 1],
        // The agropecuaria's motorbike: an engine that rises as it comes and falls as it goes.
        moto: [() => { tone(0, { freq: 70, to: 140, dur: 0.6, type: 'sawtooth', vol: 0.1, attack: 0.15, vibrato: 6 }); tone(0.55, { freq: 140, to: 60, dur: 0.7, type: 'sawtooth', vol: 0.1, vibrato: 6 }); }, 2],
        // Boosts: a sparkle when one turns up, a rising run when it's taken.
        sparkle: [() => { for (let i = 0; i < 4; i++) tone(i * 0.05, { freq: note(C6 + i * 5), dur: 0.08, type: 'triangle', vol: 0.12 }); }, 0.5],
        powerup: [() => { for (let i = 0; i < 8; i++) tone(i * 0.035, { freq: note(C5 + i * 2), dur: 0.05, vol: 0.12 }); }, 0.3],
        // La ruleta: a click per slice past the pointer.
        tick: [() => tone(0, { freq: 1800, dur: 0.02, vol: 0.08 }), 0.02],
        // La escopeta: a blast and its echo; the police whistle; a neighbour's yelp.
        // The chiva going up: a long rumbling blast, a crack, and debris raining down.
        boom: [() => {
            noise(0, { dur: 2.2, vol: 0.6, freq: 1800, to: 60, attack: 0.002 });
            tone(0, { freq: 90, to: 25, dur: 1.2, type: 'triangle', vol: 0.5, attack: 0.002 });
            noise(0.05, { dur: 0.25, vol: 0.3, filter: 'highpass', freq: 2500 });
            for (let k = 0; k < 6; k++) noise(0.6 + k * 0.17, { dur: 0.08, vol: 0.08, filter: 'bandpass', freq: 1500 + k * 300, q: 3 });
        }, 2.5],
        bang: [() => { noise(0, { dur: 0.5, vol: 0.5, freq: 3000, to: 150, attack: 0.001 }); tone(0, { freq: 120, to: 40, dur: 0.25, type: 'triangle', vol: 0.4, attack: 0.001 }); noise(0.18, { dur: 0.4, vol: 0.08, freq: 800, to: 150 }); }, 0.2],
        crack: [() => { noise(0, { dur: 0.18, vol: 0.4, filter: 'highpass', freq: 1800, attack: 0.001 }); tone(0, { freq: 300, to: 60, dur: 0.1, type: 'triangle', vol: 0.3, attack: 0.001 }); noise(0.1, { dur: 0.6, vol: 0.05, freq: 900, to: 200 }); }, 0.1],
        laser: [() => tone(0, { freq: 2400, dur: 0.12, type: 'square', vol: 0.05 }), 0.3],
        whistle: [() => { tone(0, { freq: 2100, dur: 0.25, type: 'sine', vol: 0.12, vibrato: 60 }); tone(0.32, { freq: 2100, dur: 0.45, type: 'sine', vol: 0.12, vibrato: 60 }); }, 2],
        yelp: [() => tone(0, { freq: 500, to: 1400, dur: 0.2, type: 'sawtooth', vol: 0.12 }), 0.5],
        // La ruleta rusa: the cylinder spun (a run of clicks), the hammer on an empty chamber, a heartbeat.
        spin: [() => { for (let i = 0; i < 14; i++) noise(i * (0.03 + i * 0.004), { dur: 0.015, vol: 0.12, filter: 'highpass', freq: 3000, attack: 0.001 }); }, 0.5],
        click: [() => { noise(0, { dur: 0.03, vol: 0.3, filter: 'highpass', freq: 2500, attack: 0.001 }); tone(0, { freq: 1200, to: 600, dur: 0.04, type: 'square', vol: 0.08, attack: 0.001 }); }, 0.2],
        heart: [() => { tone(0, { freq: 60, to: 40, dur: 0.12, type: 'sine', vol: 0.5 }); tone(0.18, { freq: 55, to: 38, dur: 0.12, type: 'sine', vol: 0.4 }); }, 0.3],
        hatch: [() => { tone(0, { freq: 2200, to: 2600, dur: 0.06, type: 'sine', vol: 0.1 }); tone(0.1, { freq: 2300, to: 2800, dur: 0.07, type: 'sine', vol: 0.1 }); }, 0.5],
    };

    return {
        /** Play effect `name` now (if sound is on, started and not too busy). */
        play(name) {
            if (!ctx || muted || ctx.state !== 'running' || voices > MAX_VOICES) return;
            const [recipe, gap = GAP] = SOUNDS[name] || [];
            if (!recipe) return;
            const now = ctx.currentTime;
            if (now - (last[name] ?? -1) < gap) return;
            last[name] = now;
            recipe();
        },
        get muted() {
            return muted;
        },
        toggle() {
            muted = !muted;
            try {
                localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
            } catch {
                // Not remembered, but still muted for now.
            }
            if (out) out.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
            return muted;
        },
        get musicOn() {
            return musicOn;
        },
        /** Music on or off (remembered). Back on, the cumbia picks up where it stopped. */
        toggleMusic() {
            musicOn = !musicOn;
            try {
                localStorage.setItem(MUSIC_KEY, musicOn ? '0' : '1');
            } catch {
                // Not remembered.
            }
            if (!ctx) return musicOn;
            musicOut.gain.setTargetAtTime(musicOn && !held ? MUSIC_VOLUME : 0, ctx.currentTime, 0.02);
            if (musicOn) startMusic();
            else stopMusic();
            return musicOn;
        },
        /**
         * Pauses the music with the game (call it every frame; only a change
         * does anything). On resume it picks up at the bar where it stopped.
         */
        hold(on) {
            if (on === held) return;
            held = on;
            if (!ctx) return;
            musicOut.gain.setTargetAtTime(musicOn && !held ? MUSIC_VOLUME : 0, ctx.currentTime, 0.02);
            if (held) stopMusic();
            else startMusic();
        },
        /**
         * 'tense' while something attacks the farm, 'calm' otherwise (call it
         * every frame; only a change does anything). Going tense, the cumbia
         * stops with a scratch and the attack loop starts; going calm, the
         * cumbia comes back at the bar where it stopped.
         */
        /**
         * How far the darkness shows (0–4, darkness.js; call it every frame,
         * only a change does anything): the cumbia wears down from its next 16th,
         * the muffle closes in over a few seconds.
         */
        setDarkness(n) {
            if (n === wear) return;
            wear = n;
            if (muffle) muffle.frequency.setTargetAtTime(WORN.muffle[n], ctx.currentTime, 2);
        },
        setMood(next) {
            if (next === mood) return;
            mood = next;
            if (!timer) return;
            stopMusic();
            if (next === 'tense') scratch();
            startMusic(next === 'tense' ? 0.35 : 0.6);
        },
    };
}
