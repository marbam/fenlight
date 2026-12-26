(function (FL) {
    'use strict';

    // Soft Web Audio effects. Nothing plays until the first click or tap, as browsers require.
    const S = FL.sound = { muted: FL.store.get('muted', false) };
    let ac = null, last = 0;
    const PENT = [0, 3, 5, 7, 10, 12, 15];

    S.unlock = function () {
        if (!ac) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) ac = new AC();
        }
        if (ac && ac.state === 'suspended') ac.resume();
    };

    function bell(freq, when, vol, dur) {
        if (!ac || S.muted) return;
        const t = ac.currentTime + when;
        const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o2.type = 'triangle';
        o.frequency.value = freq;
        o2.frequency.value = freq * 2.01;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); o2.connect(g); g.connect(ac.destination);
        o.start(t); o2.start(t);
        o.stop(t + dur); o2.stop(t + dur);
    }
    const note = (step) => 220 * Math.pow(2, step / 12);

    S.events = function (events, human) {
        if (!ac || S.muted) return;
        for (const e of events) {
            if (e.type === 'capture' && (e.to === human || e.from === human)) {
                const now = ac.currentTime;
                if (now - last < 0.06) continue;
                last = now;
                if (e.to === human) bell(note(12 + PENT[(e.node.id * 3) % PENT.length]), 0, 0.12, 0.9);
                else bell(note(3), 0, 0.12, 1.1);
            } else if (e.type === 'send' && e.owner === human) {
                bell(note(24 + PENT[e.n % PENT.length]), 0, 0.04, 0.25);
            }
        }
    };

    S.result = function (won) {
        const steps = won ? [12, 16, 19, 24] : [12, 10, 7, 3];
        steps.forEach((s, i) => bell(note(s), i * 0.18, 0.12, 1.4));
    };

    S.toggle = function () {
        S.muted = !S.muted;
        FL.store.set('muted', S.muted);
        return S.muted;
    };
})(globalThis.FL);
