globalThis.FL = globalThis.FL || {};

(function (FL) {
    'use strict';

    // The world is a fixed 960 x 640 field; the renderer scales (and on tall screens rotates) it to fit.
    FL.W = 960;
    FL.H = 640;
    FL.TPS = 60; // simulation ticks a second
    FL.DT = 1 / FL.TPS;

    // Small seeded random generator (mulberry32).
    FL.rng = function (seed) {
        let a = seed >>> 0;
        const next = () => {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        next.int = (n) => Math.floor(next() * n);
        next.pick = (list) => list[Math.floor(next() * list.length)];
        return next;
    };

    FL.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // localStorage can throw (private windows, blocked storage), so wrap it.
    FL.store = {
        get(key, fallback) {
            try {
                const v = localStorage.getItem('fenlight.' + key);
                return v === null ? fallback : JSON.parse(v);
            } catch (e) { return fallback; }
        },
        set(key, value) {
            try { localStorage.setItem('fenlight.' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
        },
    };
})(globalThis.FL);
