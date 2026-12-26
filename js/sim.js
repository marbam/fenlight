(function (FL) {
    'use strict';

    // The whole simulation, with no DOM, so it also runs in Node.
    // A match is { nodes, motes, events, over, winner, ... }. Nodes are lanterns; motes are fireflies in flight.

    /**
     * Build a match. opts: { seed, rivals (1-3), n (unlit lanterns per side), neutral (garrison multiplier),
     * centre (bool), human (owner id of the player, 0 for an all-bot match), limit (ticks, optional) }.
     * The map is made of one side's share repeated round the centre, so every side starts with the same
     * lanterns at the same distances (near enough: the field is an ellipse, not a circle).
     */
    FL.createMatch = function (opts) {
        const rng = FL.rng(opts.seed);
        const k = opts.rivals + 1;
        const nodes = [];
        const cx = FL.W / 2, cy = FL.H / 2, rx = FL.W / 2 - 52, ry = FL.H / 2 - 44;
        const a0 = k === 2 ? Math.PI : k === 3 ? Math.PI / 2 : Math.PI * 0.75; // the player's corner
        const at = (r, th) => ({ x: cx + rx * r * Math.cos(th), y: cy + ry * r * Math.sin(th) });
        const fits = (p, r, extra) => p.x - r > 14 && p.x + r < FL.W - 14 && p.y - r > 14 && p.y + r < FL.H - 14
            && nodes.concat(extra).every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= o.r + r + FL.GAP);
        const make = (p, size, owner, count) => {
            const s = FL.SIZES[size];
            return { id: nodes.length, x: p.x, y: p.y, size, r: s.r, grow: s.grow, cap: s.cap, owner, count };
        };
        /** Place one lantern per side, rotated round the centre. Returns false if any copy doesn't fit. */
        function place(size, r, dth, count, owned) {
            const copies = [];
            for (let i = 0; i < k; i++) {
                const p = at(r, a0 + i * Math.PI * 2 / k + dth);
                if (!fits(p, FL.SIZES[size].r, copies)) return false;
                copies.push(make(p, size, owned ? i + 1 : 0, count));
                copies[i].id = nodes.length + i;
            }
            nodes.push(...copies);
            return true;
        }

        place('l', 0.84, 0, FL.START, true);
        if (opts.centre) nodes.push(make({ x: cx, y: cy }, 'l', 0, Math.round(FL.SIZES.l.neutral * 1.8 * opts.neutral)));
        let placed = 0;
        for (let tries = 0; placed < opts.n && tries < 600; tries++) {
            const size = rng.pick(['s', 's', 'm', 'm', 'l']);
            const r = 0.18 + 0.8 * rng(), dth = (rng() * 2 - 1) * Math.PI / k * 0.96;
            const count = Math.max(1, Math.round(FL.SIZES[size].neutral * (0.5 + rng()) * opts.neutral));
            if (place(size, r, dth, count, false)) placed++;
        }

        return {
            nodes, motes: [], events: [], tick: 0, owners: k, human: opts.human === undefined ? 1 : opts.human,
            limit: opts.limit || 0, over: false, winner: -1, rng: FL.rng(opts.seed * 31 + 7),
        };
    };

    /** Send n fireflies from one lantern to another. Returns how many left. */
    FL.send = function (sim, from, to, n) {
        n = Math.min(Math.floor(n), Math.floor(from.count));
        if (n < 1 || from === to || sim.over) return 0;
        from.count -= n;
        const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d, px = -uy, py = ux;
        const perTick = FL.EMIT / FL.TPS;
        for (let i = 0; i < n; i++) {
            const off = (sim.rng() * 2 - 1) * from.r * 0.6;
            sim.motes.push({
                owner: from.owner, to, dead: false,
                x: from.x + ux * from.r * 0.7 + px * off, y: from.y + uy * from.r * 0.7 + py * off,
                tx: to.x + px * off * 0.4, ty: to.y + py * off * 0.4,
                wait: Math.floor(i / perTick), ph: sim.rng() * Math.PI * 2,
            });
        }
        sim.events.push({ type: 'send', from, to, n, owner: from.owner });
        return n;
    };

    /** Send a share (0-1) of each source lantern's fireflies to the target. Used by the player's input. */
    FL.sendShare = function (sim, sources, to, share) {
        let total = 0;
        for (const s of sources) if (s !== to) total += FL.send(sim, s, to, Math.max(1, Math.floor(s.count * share)));
        return total;
    };

    function arrive(sim, m) {
        const n = m.to;
        if (n.owner === m.owner) { n.count += 1; return; }
        n.count -= 1;
        if (n.count < 0) {
            const from = n.owner;
            n.owner = m.owner;
            n.count = -n.count;
            sim.events.push({ type: 'capture', node: n, from, to: m.owner });
        }
    }

    // Spatial hash for in-flight fights, reused between ticks.
    const CELL = 12;
    const grid = new Map();

    FL.step = function (sim) {
        if (sim.over) return;
        sim.tick++;
        const dt = FL.DT, stepLen = FL.SPEED * dt;

        for (const n of sim.nodes) {
            if (n.owner && n.count < n.cap) n.count = Math.min(n.cap, n.count + n.grow * dt);
        }

        // Fly. Fireflies still waiting their turn sit at the lantern's edge.
        let dead = 0;
        for (const m of sim.motes) {
            if (m.wait > 0) { m.wait--; continue; }
            const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
            if (d <= stepLen || Math.hypot(m.to.x - m.x, m.to.y - m.y) <= m.to.r) {
                arrive(sim, m); m.dead = true; dead++;
                continue;
            }
            m.x += dx / d * stepLen;
            m.y += dy / d * stepLen;
        }

        // Fight: rival fireflies that come close destroy each other, one for one.
        grid.clear();
        const hit2 = FL.HIT * FL.HIT;
        for (const m of sim.motes) {
            if (m.dead || m.wait > 0) continue;
            const gx = Math.floor(m.x / CELL), gy = Math.floor(m.y / CELL);
            let foe = null;
            for (let ox = -1; ox <= 1 && !foe; ox++) {
                for (let oy = -1; oy <= 1 && !foe; oy++) {
                    const list = grid.get((gx + ox) * 4096 + gy + oy);
                    if (!list) continue;
                    for (const o of list) {
                        if (!o.dead && o.owner !== m.owner && (o.x - m.x) ** 2 + (o.y - m.y) ** 2 < hit2) { foe = o; break; }
                    }
                }
            }
            if (foe) {
                foe.dead = m.dead = true; dead += 2;
                sim.events.push({ type: 'clash', x: (m.x + foe.x) / 2, y: (m.y + foe.y) / 2 });
                continue;
            }
            const key = gx * 4096 + gy;
            const list = grid.get(key);
            if (list) list.push(m); else grid.set(key, [m]);
        }
        if (dead) sim.motes = sim.motes.filter((m) => !m.dead);

        if (sim.tick % 15 === 0) checkOver(sim);
    };

    /** Fireflies an owner has, in lanterns and in flight. */
    FL.strength = function (sim) {
        const s = new Array(sim.owners + 1).fill(0);
        for (const n of sim.nodes) s[n.owner] += n.count;
        for (const m of sim.motes) s[m.owner] += 1;
        return s;
    };

    FL.alive = function (sim) {
        const alive = new Set();
        for (const n of sim.nodes) if (n.owner) alive.add(n.owner);
        for (const m of sim.motes) alive.add(m.owner);
        return alive;
    };

    function checkOver(sim) {
        const alive = FL.alive(sim);
        let winner = -1;
        if (sim.human && !alive.has(sim.human)) winner = 0; // the player is out: a loss, whoever finishes it
        else if (alive.size === 1) winner = [...alive][0];
        else if (sim.limit && sim.tick >= sim.limit) {
            const s = FL.strength(sim);
            winner = 1;
            for (let o = 2; o <= sim.owners; o++) if (s[o] > s[winner]) winner = o;
        }
        if (winner >= 0) {
            sim.over = true;
            sim.winner = winner;
            sim.events.push({ type: 'over', winner });
        }
    }
})(globalThis.FL);
