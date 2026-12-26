(function (FL) {
    'use strict';

    // Bots play by the player's rules: they can only send fireflies from their own lanterns.
    // They score every lantern they don't own the same way, so they don't gang up on the player.

    FL.brain = (sim, owner, kind) => ({ owner, b: FL.BRAINS[kind], timer: Math.floor(FL.TPS * (1 + sim.rng() * 1.5)) });

    /** Call once a tick for each bot. */
    FL.think = function (sim, br) {
        if (--br.timer > 0 || sim.over) return;
        br.timer = Math.round(FL.TPS * br.b.interval * (0.75 + 0.5 * sim.rng()));
        decide(sim, br);
    };

    /** Fireflies in flight towards each lantern, by owner. */
    function inbound(sim) {
        const t = new Map();
        for (const m of sim.motes) {
            let e = t.get(m.to.id);
            if (!e) { e = new Array(sim.owners + 1).fill(0); t.set(m.to.id, e); }
            e[m.owner]++;
        }
        return t;
    }

    function decide(sim, br) {
        const me = br.owner, b = br.b, rng = sim.rng;
        const mine = sim.nodes.filter((n) => n.owner === me);
        if (!mine.length) return;
        const inb = inbound(sim), none = new Array(sim.owners + 1).fill(0);
        const inOf = (n) => inb.get(n.id) || none;
        const hostileIn = (n) => inOf(n).reduce((s, v, o) => (o && o !== me ? s + v : s), 0);
        const spare = new Map();
        for (const n of mine) spare.set(n, Math.max(0, Math.floor(n.count - Math.max(b.keep, hostileIn(n) - inOf(n)[me] + 2))));
        const byDist = (t) => (a, c) => FL.dist(a, t) - FL.dist(c, t);

        // Help a lantern that's about to fall.
        if (b.defend) {
            for (const n of mine) {
                const proj = n.count + inOf(n)[me] - hostileIn(n);
                if (proj >= 1) continue;
                let need = Math.ceil(2 - proj);
                for (const h of mine.filter((h) => h !== n && spare.get(h) > 0).sort(byDist(n))) {
                    if (need <= 0) break;
                    const sent = FL.send(sim, h, n, Math.min(spare.get(h), need));
                    spare.set(h, spare.get(h) - sent);
                    need -= sent;
                }
            }
        }

        // Pick the best lantern to take: most growth for the fewest fireflies and shortest flight.
        const ready = mine.filter((n) => spare.get(n) > 0);
        let best = null;
        for (const t of sim.nodes) {
            if (t.owner === me || !ready.length) continue;
            const near = ready.slice().sort(byDist(t));
            const d = FL.dist(near[0], t), eta = d / FL.SPEED, e = inOf(t);
            let def = t.count - e[me];
            if (t.owner) {
                def += Math.max(0, Math.min(t.cap - t.count, t.grow * eta)) + e[t.owner];
                // Its owner's lanterns close enough to send help before ours land.
                for (const o of sim.nodes) if (o.owner === t.owner && o !== t && FL.dist(o, t) < d) def += o.count * b.caution;
            }
            const others = e.reduce((s, v, o) => (o && o !== me && o !== t.owner ? s + v : s), 0);
            def -= others * b.read;
            def *= 1 + (rng() * 2 - 1) * b.noise;
            const need = Math.max(1, Math.ceil(def + b.margin));
            let from;
            if (b.multi) {
                from = [];
                let got = 0;
                for (const n of near) { if (got >= need) break; from.push(n); got += spare.get(n); }
                if (got < need) continue;
            } else {
                const one = near.find((n) => spare.get(n) >= need);
                if (!one) continue;
                from = [one];
            }
            const score = t.grow * (t.owner ? 1.7 : 1) / (need + d * 0.06);
            if (!best || score > best.score) best = { t, need, from, score };
        }
        if (best) {
            // With its lanterns nearly full, growth is going to waste: commit far more than needed so the
            // target falls before help reaches it. Without this, two careful bots trade one for one for ever.
            const full = mine.reduce((s, n) => s + n.count, 0) / mine.reduce((s, n) => s + n.cap, 0);
            let left = best.need;
            if (b.multi && full > 0.8) left = Math.max(left, best.from.reduce((s, n) => s + spare.get(n), 0) * 0.85);
            for (const n of best.from) {
                const sent = FL.send(sim, n, best.t, Math.min(spare.get(n), left));
                spare.set(n, spare.get(n) - sent);
                left -= sent;
            }
        }

        // Move fireflies from full lanterns at the back to the lantern nearest the enemy.
        if (b.feed && mine.length > 1) {
            const foes = sim.nodes.filter((n) => n.owner && n.owner !== me);
            const targets = foes.length ? foes : sim.nodes.filter((n) => n.owner !== me);
            if (!targets.length) return;
            const gap = (n) => Math.min(...targets.map((t) => FL.dist(n, t)));
            const front = mine.reduce((a, c) => (gap(c) < gap(a) ? c : a));
            for (const n of mine) {
                if (n === front || n.count < n.cap * 0.9 || gap(n) < gap(front) + 60) continue;
                FL.send(sim, n, front, Math.floor(spare.get(n) * 0.7));
            }
        }
    }
})(globalThis.FL);
