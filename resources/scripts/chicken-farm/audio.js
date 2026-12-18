/*
 * The Egg Finca — sound effects, synthesised with the Web Audio API (no audio
 * files): square/triangle/saw blips and filtered noise in a chiptune style.
 *
 * Browsers only allow sound after a user gesture, so the AudioContext starts
 * on the first tap or key press. Sound is on by default; the 🔊 toggle mutes
 * it and the choice is kept in localStorage (apart from the save, so "Start
 * over" keeps it). Each effect has a minimum gap between plays and only so
 * many sounds play at once, so a busy farm doesn't turn into noise.
 */

const MUTE_KEY = 'egg-finca-muted';
const VOLUME = 0.22;
const MAX_VOICES = 14;
const GAP = 0.05; // default seconds between two plays of one effect

/** A4 = 440 Hz; `s` semitones up (or down). */
const note = (s) => 440 * 2 ** (s / 12);
const C5 = 3;
const E5 = 7;
const G5 = 10;
const C6 = 15;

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
    let voices = 0;
    const last = {};

    function start() {
        if (ctx) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        ctx = new Ctx();
        out = ctx.createGain();
        out.gain.value = muted ? 0 : VOLUME;
        out.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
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

    /** An oscillator note at time `t` (seconds from now): pitch `freq` (gliding to `to`), fading over `dur`. */
    function tone(t, { freq, to, dur, type = 'square', vol = 0.3, attack = 0.005, vibrato = 0 }) {
        const at = ctx.currentTime + t;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, at);
        if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
        if (vibrato) {
            const lfo = ctx.createOscillator();
            const depth = ctx.createGain();
            lfo.frequency.value = 18;
            depth.gain.value = vibrato;
            lfo.connect(depth).connect(o.frequency);
            lfo.start(at);
            lfo.stop(at + dur + 0.05);
        }
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol, at + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g).connect(out);
        voices += 1;
        o.onended = () => { voices -= 1; };
        o.start(at);
        o.stop(at + dur + 0.05);
    }

    /** Filtered white noise at time `t`: `filter` type at `freq` Hz (sweeping to `to`), fading over `dur`. */
    function noise(t, { dur, vol = 0.3, filter = 'lowpass', freq = 1200, to, q = 1, attack = 0.003 }) {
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
        src.connect(f).connect(g).connect(out);
        voices += 1;
        src.onended = () => { voices -= 1; };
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
        // A hen killed: a thud and a cut-off squawk.
        kill: [() => { noise(0, { dur: 0.12, vol: 0.2, freq: 300 }); tone(0, { freq: 900, to: 300, dur: 0.15, vol: 0.12 }); }, 0.2],
        sad: [() => tune([[0, 0.3], [-4, 0.3], [-9, 0.7]], { type: 'triangle', vol: 0.28, gap: 0.04 }), 2],
        // La vacuna at the gate: two low, slow notes.
        ominous: [() => { tone(0, { freq: note(-24), dur: 0.5, type: 'triangle', vol: 0.3 }); tone(0.45, { freq: note(-23), dur: 0.9, type: 'triangle', vol: 0.3 }); }, 2],
        horn: [() => { tone(0, { freq: 500, dur: 0.18, vol: 0.12 }); tone(0, { freq: 630, dur: 0.18, vol: 0.1 }); tone(0.26, { freq: 500, dur: 0.3, vol: 0.12 }); tone(0.26, { freq: 630, dur: 0.3, vol: 0.1 }); }, 1],
        // The agropecuaria's motorbike: an engine that rises as it comes and falls as it goes.
        moto: [() => { tone(0, { freq: 70, to: 140, dur: 0.6, type: 'sawtooth', vol: 0.1, attack: 0.15, vibrato: 6 }); tone(0.55, { freq: 140, to: 60, dur: 0.7, type: 'sawtooth', vol: 0.1, vibrato: 6 }); }, 2],
        // Boosts: a sparkle when one turns up, a rising run when it's taken.
        sparkle: [() => { for (let i = 0; i < 4; i++) tone(i * 0.05, { freq: note(C6 + i * 5), dur: 0.08, type: 'triangle', vol: 0.12 }); }, 0.5],
        powerup: [() => { for (let i = 0; i < 8; i++) tone(i * 0.035, { freq: note(C5 + i * 2), dur: 0.05, vol: 0.12 }); }, 0.3],
        // La ruleta: a click per slice past the pointer.
        tick: [() => tone(0, { freq: 1800, dur: 0.02, vol: 0.08 }), 0.02],
        // La escopeta: a blast and its echo; the police whistle; a neighbour's yelp.
        bang: [() => { noise(0, { dur: 0.5, vol: 0.5, freq: 3000, to: 150, attack: 0.001 }); tone(0, { freq: 120, to: 40, dur: 0.25, type: 'triangle', vol: 0.4, attack: 0.001 }); noise(0.18, { dur: 0.4, vol: 0.08, freq: 800, to: 150 }); }, 0.2],
        whistle: [() => { tone(0, { freq: 2100, dur: 0.25, type: 'sine', vol: 0.12, vibrato: 60 }); tone(0.32, { freq: 2100, dur: 0.45, type: 'sine', vol: 0.12, vibrato: 60 }); }, 2],
        yelp: [() => tone(0, { freq: 500, to: 1400, dur: 0.2, type: 'sawtooth', vol: 0.12 }), 0.5],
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
    };
}
